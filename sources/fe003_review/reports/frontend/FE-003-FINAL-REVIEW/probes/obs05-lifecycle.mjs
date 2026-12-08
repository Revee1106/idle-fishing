/**
 * OBS-05 (reviewer-owned, independent): controller lifecycle combinations against the REAL BE-009 formal
 * assembly, with a controllable transaction window and physical save-file assertions.
 *
 *  S1 destroy while recoverSave is waiting for the formal SaveDomainLock
 *  S2 destroy after the recovery scan and before the first persistent mutation (real assembly + real ctrl.destroy())
 *  S3 destroy after the first persistent mutation started (safe completion, zero late notifications)
 *  S4 old retry identity: uncertain command handle -> destroy -> new instance on the same domain -> stale handle rejected
 *  S5 old retry identity vs NEW save generation (delete + startNewGame), then a later normal BUY
 *  S6 post-destroy isolation: every entry point rejected, zero writes, zero notifications
 *
 * Usage: node obs05-lifecycle.mjs --compiled=<dir> --out=<json>
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function arg(prefix, fallback = null) {
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}
const compiledRoot = path.resolve(arg('--compiled='));
const outPath = path.resolve(arg('--out='));

const load = (rel) => import(new URL(`file:///${path.join(compiledRoot, rel).replace(/\\/g, '/')}`).href);

const { assembleProductionApplication } = await load('apps/game-client/assets/scripts/app/ProductionRuntimeAssembly.js');
const { FormalAppController } = await load('apps/game-client/assets/scripts/app/FormalAppController.js');
const { buildValidatedDevConfigPack } = await load('apps/game-client/assets/scripts/testing/DevConfigFixture.js');
const { RuntimeIdentityProvider } = await load('apps/game-client/assets/scripts/platform/RuntimeIdentityProvider.js');

class HookedFilePort {
  constructor(rootDir) {
    this.rootDir = rootDir;
    this.writeCalls = 0;
    this.removeCalls = 0;
    this.readCalls = 0;
    this.readHook = null;
    this.writeHook = null;
    fs.mkdirSync(rootDir, { recursive: true });
  }
  snapshot() {
    const out = {};
    for (const name of fs.readdirSync(this.rootDir).sort()) {
      const full = path.join(this.rootDir, name);
      if (fs.statSync(full).isFile()) out[name] = fs.readFileSync(full, 'utf8');
    }
    return out;
  }
  reset() {
    this.writeCalls = 0;
    this.removeCalls = 0;
    this.readCalls = 0;
  }
  async read(relPath) {
    this.readCalls += 1;
    if (this.readHook) await this.readHook(relPath, this.readCalls);
    try {
      return fs.readFileSync(path.join(this.rootDir, relPath), 'utf8');
    } catch (err) {
      if (err && err.code === 'ENOENT') return null;
      throw err;
    }
  }
  async write(relPath, text) {
    this.writeCalls += 1;
    if (this.writeHook) await this.writeHook(relPath, text);
    fs.writeFileSync(path.join(this.rootDir, relPath), text, 'utf8');
  }
  async remove(relPath) {
    this.removeCalls += 1;
    try {
      fs.unlinkSync(path.join(this.rootDir, relPath));
    } catch (err) {
      if (err && err.code === 'ENOENT') return;
      throw err;
    }
  }
  async list() {
    return fs.readdirSync(this.rootDir).sort();
  }
}

function gateableLock() {
  const queues = new Map();
  const lock = {
    async run(domain, task) {
      const prev = queues.get(domain) ?? Promise.resolve();
      let release;
      const cur = new Promise((r) => {
        release = r;
      });
      queues.set(domain, prev.then(() => cur));
      await prev;
      try {
        return await task();
      } finally {
        release();
      }
    },
  };
  const hold = async (domain) => {
    let releaseHold;
    let entered;
    const enteredP = new Promise((r) => {
      entered = r;
    });
    const done = lock.run(
      domain,
      () =>
        new Promise((resolve) => {
          releaseHold = resolve;
          entered();
        })
    );
    await enteredP;
    return async () => {
      releaseHold();
      await done;
    };
  };
  return { lock, hold };
}

function makeClock(start = 1_700_000_000_000) {
  let offset = 0;
  return {
    wallNowMs: () => start + offset,
    monotonicNowMs: () => start + offset + 500,
    advance(ms) {
      offset += ms;
    },
  };
}

const { versions } = buildValidatedDevConfigPack();
const identity = new RuntimeIdentityProvider();
const clock = makeClock();
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-review-obs05-'));
const out = { scenarios: {}, tmpRoot };
const near = (a, b, tol = 0.35) => Math.abs(a - b) <= tol;

async function assemble({ files, lock, domain, onNotify }) {
  let bundle;
  bundle = assembleProductionApplication({
    versions,
    files,
    lock,
    clock,
    identity,
    storageDomain: domain,
    recoveryOwner: { isDestroyed: () => bundle.controller.isDestroyed() },
  });
  if (onNotify) {
    out.scenarios.__notifySeen = out.scenarios.__notifySeen || {};
    bundle.controller.subscribe((st) => onNotify(st, bundle.controller));
  }
  return bundle;
}

/** Leaves the domain FROZEN with a pending transaction by failing before the slot write. */
async function seedFrozen(sub) {
  const files = new HookedFilePort(path.join(tmpRoot, sub));
  const { lock, hold } = gateableLock();
  const domain = `review.obs05.${sub}`;
  const bundle = await assemble({ files, lock, domain });
  const init = await bundle.controller.initialize();
  files.writeHook = async (rel) => {
    if (rel.startsWith('save_slot_')) throw new Error('OBS05_INJECTED_PRE_SLOT_FAIL');
  };
  const buy = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
  files.writeHook = null;
  const frozenStatus = bundle.controller.getState().persistence.status;
  bundle.controller.destroy();
  files.reset();
  return { files, lock, hold, domain, initOk: init.ok, buyOk: buy.ok, frozenStatus };
}

try {
  // ---------------- S1: destroy while waiting for the real lock ----------------
  {
    const seeded = await seedFrozen('s1');
    const files = seeded.files;
    const domain = seeded.domain;
    const bundle = await assemble({ files, lock: seeded.lock, domain });
    const init = await bundle.controller.initialize();
    const snapBefore = files.snapshot();
    files.reset();
    let notificationsAfterDestroy = 0;
    bundle.controller.subscribe(() => {
      if (bundle.controller.isDestroyed()) notificationsAfterDestroy += 1;
    });
    const release = await seeded.hold(domain);
    const recPromise = bundle.controller.recoverStandard();
    bundle.controller.destroy();
    await release();
    const rec = await recPromise;
    out.scenarios.s1 = {
      initOk: init.ok,
      frozenBefore: seeded.frozenStatus,
      outcome: rec.outcome,
      mutationStarted: rec.mutationStarted,
      writeCalls: files.writeCalls,
      removeCalls: files.removeCalls,
      diskUnchanged: JSON.stringify(files.snapshot()) === JSON.stringify(snapBefore),
      notificationsAfterDestroy,
      destroyed: bundle.controller.isDestroyed(),
      stateDestroyed: bundle.controller.getState().destroyed,
    };
  }

  // ---------------- S2: destroy before the first persistent mutation ----------------
  {
    const seeded = await seedFrozen('s2');
    const files = seeded.files;
    const domain = seeded.domain;
    let notificationsAfterDestroy = 0;
    let sawDestroyedState = false;
    const bundle = await assemble({
      files,
      lock: seeded.lock,
      domain,
      onNotify: (st, ctrl) => {
        if (ctrl.isDestroyed()) notificationsAfterDestroy += 1;
        if (st.destroyed === true) sawDestroyedState = true;
      },
    });
    const init = await bundle.controller.initialize();
    const snapBefore = files.snapshot();
    files.reset();
    let destroyedAtRead = -1;
    files.readHook = (rel, n) => {
      if (n === 6 && !bundle.controller.isDestroyed()) {
        destroyedAtRead = n;
        bundle.controller.destroy();
      }
    };
    const rec = await bundle.controller.recoverStandard();
    files.readHook = null;
    const snapshotAfter = files.snapshot();
    out.scenarios.s2 = {
      initOk: init.ok,
      outcome: rec.outcome,
      mutationStarted: rec.mutationStarted,
      destroyedAtRead,
      writeCalls: files.writeCalls,
      removeCalls: files.removeCalls,
      diskUnchanged: JSON.stringify(snapshotAfter) === JSON.stringify(snapBefore),
      notificationsAfterDestroy,
      sawDestroyedState,
      controllerDestroyed: bundle.controller.isDestroyed(),
      ownerPredicateTrue: bundle.controller.isDestroyed() === true,
    };
    // Takeover in the same domain after the cancelled recovery
    files.reset();
    const bundle2 = await assemble({ files, lock: seeded.lock, domain });
    const init2 = await bundle2.controller.initialize();
    const rec2 = await bundle2.controller.recoverStandard();
    out.scenarios.s2.takeover = {
      initOk: init2.ok,
      outcome: rec2.outcome,
      persistence: bundle2.controller.getState().persistence.status,
      gold: bundle2.controller.getState().player?.gold,
    };
    bundle2.controller.destroy();
  }

  // ---------------- S3: destroy after the first persistent mutation ----------------
  {
    const seeded = await seedFrozen('s3');
    const files = seeded.files;
    const domain = seeded.domain;
    const bundle = await assemble({ files, lock: seeded.lock, domain });
    const init = await bundle.controller.initialize();
    let notificationsAfterDestroy = 0;
    bundle.controller.subscribe(() => {
      if (bundle.controller.isDestroyed()) notificationsAfterDestroy += 1;
    });
    files.reset();
    files.writeHook = (rel) => {
      if (rel === 'save_tx_state.json') bundle.controller.destroy();
    };
    const rec = await bundle.controller.recoverStandard();
    files.writeHook = null;
    const snap = files.snapshot();
    out.scenarios.s3 = {
      initOk: init.ok,
      outcome: rec.outcome,
      mutationStarted: rec.mutationStarted,
      resultKind: rec.result?.kind ?? null,
      notificationsAfterDestroy,
      writeCalls: files.writeCalls,
      txStateCleared: Object.prototype.hasOwnProperty.call(snap, 'save_tx_state.json') === false,
      slotFiles: Object.keys(snap).filter((n) => n.startsWith('save_slot_')).sort(),
      controllerDestroyed: bundle.controller.isDestroyed(),
    };
    files.reset();
    const bundleNext = await assemble({ files, lock: seeded.lock, domain });
    const initNext = await bundleNext.controller.initialize();
    out.scenarios.s3.takeover = {
      initOk: initNext.ok,
      persistence: bundleNext.controller.getState().persistence.status,
      gold: bundleNext.controller.getState().player?.gold,
      identity: bundleNext.controller.getState().persistence.identity ?? null,
    };
    bundleNext.controller.destroy();
  }

  // ---------------- S4/S5/S6: retry identity, new generation, post-destroy isolation ----------------
  {
    const files = new HookedFilePort(path.join(tmpRoot, 's4'));
    const { lock } = gateableLock();
    const domain = 'review.obs05.s4';
    const bundleA = await assemble({ files, lock, domain });
    const initA = await bundleA.controller.initialize();
    const identityA = bundleA.controller.getState().persistence.identity ?? null;

    // Uncertain command: the slot payload is written and THEN the port throws.
    files.writeHook = (rel, text) => {
      if (rel === 'save_slot_0.json' || rel.startsWith('save_slot_')) {
        fs.writeFileSync(path.join(files.rootDir, rel), text, 'utf8');
        throw new Error('OBS05_INJECTED_WRITE_THEN_THROW');
      }
    };
    const uncertain = await bundleA.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
    files.writeHook = null;
    const handleA = bundleA.controller.getState().lastCommand?.retryHandle ?? null;
    const stateAAfterUncertain = {
      ok: uncertain.ok,
      code: uncertain.ok ? null : uncertain.error.code,
      detail: uncertain.ok ? null : uncertain.error.detail,
      persistence: bundleA.controller.getState().persistence.status,
      hasHandle: Boolean(handleA),
    };

    let notificationsA = 0;
    bundleA.controller.subscribe(() => {
      if (bundleA.controller.isDestroyed()) notificationsA += 1;
    });
    const snapBeforeDestroy = files.snapshot();
    files.reset();
    bundleA.controller.destroy();

    const postDestroy = {
      dispatch: await bundleA.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' }),
      recover: await bundleA.controller.recoverStandard(),
      startNewGame: await bundleA.controller.startNewGame(),
      requestDelete: await bundleA.controller.requestDelete(),
      retryOldHandle: handleA ? await bundleA.controller.retryCommand(handleA) : null,
      writeCalls: files.writeCalls,
      removeCalls: files.removeCalls,
      diskUnchanged: JSON.stringify(files.snapshot()) === JSON.stringify(snapBeforeDestroy),
      notificationsAfterDestroy: notificationsA,
    };

    // New instance in the same domain
    const bundleB = await assemble({ files, lock, domain });
    const initB = await bundleB.controller.initialize();
    const recB = await bundleB.controller.recoverStandard();
    const recoveredGold = bundleB.controller.getState().player?.gold;
    const recoveredPersistence = bundleB.controller.getState().persistence.status;
    const identityRecovered = bundleB.controller.getState().persistence.identity ?? null;
    files.reset();
    const crossInstanceRetry = handleA ? await bundleB.controller.retryCommand(handleA) : null;
    const crossInstanceWrites = files.writeCalls;
    const pendingOnB = await bundleB.controller.retryPendingCommand();

    // A legitimate later normal BUY on the new instance
    files.reset();
    const buyB = await bundleB.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
    const goldAfterBuy = bundleB.controller.getState().player?.gold;

    // Physical persistence check with a third instance
    const bundleC = await assemble({ files, lock, domain });
    const initC = await bundleC.controller.initialize();
    const goldOnDisk = bundleC.controller.getState().player?.gold;
    const identityCA = bundleC.controller.getState().persistence.identity ?? null;
    bundleC.controller.destroy();

    // S5: new save generation via delete + startNewGame, then an old handle must be stale
    const handleB = bundleB.controller.getState().lastCommand?.retryHandle ?? null;
    const del = await bundleB.controller.requestDelete();
    const deleteToken = del.ok ? del.data?.token ?? del.data?.challenge?.token ?? null : null;
    const delState = bundleB.controller.getState().activeDeleteChallenge ?? null;
    const token = deleteToken ?? delState?.token ?? null;
    const confirm = token ? await bundleB.controller.confirmDelete(token) : { ok: false, error: { detail: 'NO_TOKEN' } };
    const newGame = await bundleB.controller.startNewGame();
    const identityAfterNewGame = bundleB.controller.getState().persistence.identity ?? null;
    files.reset();
    const retryAfterNewGeneration = handleB ? await bundleB.controller.retryCommand(handleB) : null;
    const writesAfterNewGenerationRetry = files.writeCalls;

    out.scenarios.s4 = {
      initAOk: initA.ok,
      identityA,
      uncertain: stateAAfterUncertain,
      handleA: handleA ? { seq: handleA.seq, expectedRevision: handleA.expectedRevision, commandType: handleA.commandType } : null,
      postDestroy: {
        dispatchDetail: postDestroy.dispatch.ok ? 'OK' : postDestroy.dispatch.error.detail,
        recoverOutcome: postDestroy.recover.outcome,
        recoverMutationStarted: postDestroy.recover.mutationStarted,
        startNewGameOk: postDestroy.startNewGame.ok,
        requestDeleteOk: postDestroy.requestDelete.ok,
        retryOldHandle: postDestroy.retryOldHandle
          ? postDestroy.retryOldHandle.ok
            ? 'OK'
            : `${postDestroy.retryOldHandle.error.code}:${postDestroy.retryOldHandle.error.detail}`
          : null,
        writeCalls: postDestroy.writeCalls,
        removeCalls: postDestroy.removeCalls,
        diskUnchanged: postDestroy.diskUnchanged,
        notificationsAfterDestroy: postDestroy.notificationsAfterDestroy,
      },
      newInstance: {
        initOk: initB.ok,
        identity: identityRecovered,
        recoveryOutcome: recB.outcome,
        recoveredGold,
        recoveredPersistence,
        crossInstanceRetry: crossInstanceRetry
          ? crossInstanceRetry.ok
            ? 'OK'
            : `${crossInstanceRetry.error.code}:${crossInstanceRetry.error.detail}`
          : null,
        crossInstanceWrites,
        retryPending: pendingOnB.ok ? 'OK' : `${pendingOnB.error.code}:${pendingOnB.error.detail}`,
        normalBuyOk: buyB.ok,
        goldAfterBuy,
        goldOnDiskAfterThirdInstance: goldOnDisk,
        identityAfterThirdInstance: identityCA,
      },
      newGeneration: {
        handleB: handleB ? { seq: handleB.seq, expectedRevision: handleB.expectedRevision } : null,
        requestDeleteOk: del.ok,
        tokenFound: Boolean(token),
        confirmDeleteOk: confirm.ok,
        startNewGameOk: newGame.ok,
        identityAfterNewGame,
        retryAfterNewGeneration: retryAfterNewGeneration
          ? retryAfterNewGeneration.ok
            ? 'OK'
            : `${retryAfterNewGeneration.error.code}:${retryAfterNewGeneration.error.detail}`
          : null,
        writesAfterNewGenerationRetry,
      },
    };
    bundleB.controller.destroy();
  }
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}

const s = out.scenarios;
const assertions = {
  's1_destroy_while_waiting_for_lock_is_cancelled':
    s.s1?.outcome === 'CANCELLED_DESTROYED' && s.s1?.mutationStarted === false,
  's1_zero_writes_and_identical_disk':
    s.s1?.writeCalls === 0 && s.s1?.removeCalls === 0 && s.s1?.diskUnchanged === true,
  's1_zero_late_notifications': s.s1?.notificationsAfterDestroy === 0,
  's2_destroy_before_first_mutation_cancels_with_zero_writes':
    s.s2?.outcome === 'CANCELLED_DESTROYED' &&
    s.s2?.mutationStarted === false &&
    s.s2?.writeCalls === 0 &&
    s.s2?.removeCalls === 0 &&
    s.s2?.diskUnchanged === true,
  's2_zero_late_notifications_and_destroyed_projection':
    s.s2?.notificationsAfterDestroy === 0 && s.s2?.controllerDestroyed === true,
  's2_new_instance_takes_over_after_cancel':
    s.s2?.takeover?.initOk === true && ['RECOVERED_VALID', 'FAILED'].includes(s.s2?.takeover?.outcome),
  's3_destroy_after_first_mutation_completes_safely':
    s.s3?.outcome === 'COMPLETED_AFTER_DESTROY' && s.s3?.mutationStarted === true,
  's3_zero_late_notifications_and_clean_tx_state':
    s.s3?.notificationsAfterDestroy === 0 && s.s3?.txStateCleared === true,
  's3_takeover_reads_ready_state': s.s3?.takeover?.initOk === true && s.s3?.takeover?.persistence === 'READY',
  's4_uncertain_command_exposes_retry_handle':
    s.s4?.uncertain.ok === false && s.s4?.uncertain.hasHandle === true,
  's4_post_destroy_every_entry_point_rejected_without_writes':
    s.s4?.postDestroy.dispatchDetail === 'SHELL_DESTROYED' &&
    s.s4?.postDestroy.recoverOutcome === 'CANCELLED_DESTROYED' &&
    s.s4?.postDestroy.startNewGameOk === false &&
    s.s4?.postDestroy.requestDeleteOk === false &&
    String(s.s4?.postDestroy.retryOldHandle || '').startsWith('NOT_RUNNING:SHELL_DESTROYED') &&
    s.s4?.postDestroy.writeCalls === 0 &&
    s.s4?.postDestroy.removeCalls === 0 &&
    s.s4?.postDestroy.diskUnchanged === true,
  's4_zero_notifications_after_destroy': s.s4?.postDestroy.notificationsAfterDestroy === 0,
  's4_cross_instance_old_handle_rejected_without_backend_write':
    String(s.s4?.newInstance.crossInstanceRetry || '').includes('UNTRUSTED_OR_UNKNOWN_RETRY_CONTEXT') &&
    s.s4?.newInstance.crossInstanceWrites === 0,
  's4_no_pending_retry_on_new_instance':
    String(s.s4?.newInstance.retryPending || '').includes('NO_PENDING_RETRY_COMMAND'),
  's4_uncertain_command_recovers_with_exactly_one_deduction':
    s.s4?.newInstance.recoveryOutcome === 'RECOVERED_VALID' &&
    s.s4?.newInstance.recoveredPersistence === 'READY' &&
    s.s4?.newInstance.recoveredGold === '290',
  's4_later_normal_buy_applies_exactly_once_and_persists':
    s.s4?.newInstance.normalBuyOk === true &&
    s.s4?.newInstance.goldAfterBuy === '280' &&
    s.s4?.newInstance.goldOnDiskAfterThirdInstance === '280',
  's5_delete_and_new_game_create_new_generation':
    s.s4?.newGeneration.requestDeleteOk === true &&
    s.s4?.newGeneration.confirmDeleteOk === true &&
    s.s4?.newGeneration.startNewGameOk === true &&
    s.s4?.newGeneration.identityAfterNewGame?.generation !== s.s4?.newInstance.identity?.generation,
  's5_old_handle_rejected_after_new_generation':
    String(s.s4?.newGeneration.retryAfterNewGeneration || '').startsWith('STALE_COMMAND') &&
    s.s4?.newGeneration.writesAfterNewGenerationRetry === 0,
};

const failed = Object.entries(assertions).filter(([, v]) => !v).map(([k]) => k);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(
  outPath,
  JSON.stringify(
    {
      schema: 'fe003-review-obs05-lifecycle-v1',
      executedAtUtc: new Date().toISOString(),
      compiledRoot,
      assertions,
      failed,
      raw: out,
    },
    null,
    2
  ) + '\n',
  'utf8'
);
console.log(`[review-probe] obs05 -> ${outPath}`);
for (const [k, v] of Object.entries(assertions)) console.log(`  ${v ? 'PASS' : 'FAIL'} ${k}`);
if (failed.length > 0) {
  console.log(`failed=${failed.length}`);
  process.exitCode = 1;
}
void near;
