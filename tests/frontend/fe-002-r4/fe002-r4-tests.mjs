/**
 * FE-002-R4 Verification Suite (R4-01 Same-Seq Pending Boundedness + R4-02 Valid Target Config-Missing Closure).
 *
 * Exercises:
 * - Real BE-008 engine & ApplicationApi (createIsolatedDevGameApplication)
 * - Repeated same-seq identical & distinct canonical envelope uncertainty boundaries (20 & 100 rounds)
 * - Valid target missing buildConfig_web-mobile.json invalidation vs invalid target non-destructive rejection
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const compiledRoot = path.join(__dirname, '.compiled/apps/game-client/assets/scripts');

const take = (rel) => import(pathToFileURL(path.join(compiledRoot, rel)).href);
const { createIsolatedDevGameApplication } = await take('testing/DevRuntimePorts.js');
const { FormalAppController } = await take('app/FormalAppController.js');

const buyBait1 = { type: 'BUY', offerId: 'offer.bait', quantity: '1' };
const buyBait2 = { type: 'BUY', offerId: 'offer.bait', quantity: '2' };

function wrapDispatchSpy(app) {
  let dispatchCalls = 0;
  const wrapped = {
    read: app.read,
    initialize: (...a) => app.initialize(...a),
    subscribe: (...a) => app.subscribe(...a),
    tick: (...a) => app.tick(...a),
    recoverSave: (...a) => app.recoverSave(...a),
    confirmCorruptMarkerRecovery: (...a) => app.confirmCorruptMarkerRecovery(...a),
    requestDelete: (...a) => app.requestDelete(...a),
    confirmDelete: (...a) => app.confirmDelete(...a),
    startNewGame: (...a) => app.startNewGame(...a),
    onHide: (...a) => app.onHide(...a),
    onShow: (...a) => app.onShow(...a),
    setSceneReady: (...a) => app.setSceneReady(...a),
    dispatch: (env) => {
      dispatchCalls += 1;
      return app.dispatch(env);
    },
  };
  return { wrapped, getDispatchCalls: () => dispatchCalls };
}

test('R4-01-01: Same logical command repeated 20 rounds SAVE_UNCERTAIN -> recoverStandard stays bounded at 1 and settles cleanly', async () => {
  const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
  const spy = wrapDispatchSpy(bundle.app);
  const controller = new FormalAppController(spy.wrapped, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
  assert.equal((await controller.initialize()).ok, true);

  assert.equal((await controller.dispatchCommand(buyBait1)).ok, true);
  const seq1Handle = controller.getState().lastCommand.retryHandle;
  const initialBaitStock = BigInt(bundle.app.read.inventory().baitStock['bait.consumable'] ?? '0');
  assert.equal(initialBaitStock, 1n);
  assert.equal(bundle.app.read.player().gold, '290');

  let firstRoundPendingHandle = null;
  for (let cycle = 0; cycle < 20; cycle += 1) {
    bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: `R4_20_${cycle}` });
    const unc = await controller.dispatchCommand(buyBait1);
    assert.equal(unc.ok, false);
    assert.equal(unc.error.code, 'SAVE_UNCERTAIN');
    if (cycle === 0) {
      firstRoundPendingHandle = controller.getState().pendingRetryCommand?.retryHandle;
    }
    const rec = await controller.recoverStandard();
    assert.equal(rec.outcome, 'RECOVERED_VALID');
    assert.equal(controller.getRetainedRetryRecordCount(), 1, `cycle ${cycle} must keep retained=1`);
    const activePending = Array.from(controller.activeRetryRecords).filter((r) => r.pendingUncertain);
    assert.equal(activePending.length, 1);
    assert.equal(controller.getState().pendingRetryCommand?.seq, '2');
  }

  // Historical seq 1 replay still does not disturb the authoritative pending record on seq 2.
  assert.equal((await controller.retryCommand(seq1Handle)).ok, true);
  assert.equal(controller.getState().pendingRetryCommand?.seq, '2');
  assert.equal(controller.getRetainedRetryRecordCount(), 2);

  // Original cycle-0 handle remains valid (mapped to canonical record) and no external handle ref is required for retryPendingCommand.
  assert.ok(firstRoundPendingHandle);
  const dispatchesBeforeRetry = spy.getDispatchCalls();
  const resolved = await controller.retryPendingCommand();
  assert.equal(resolved.ok, true);
  assert.equal(spy.getDispatchCalls(), dispatchesBeforeRetry + 1);
  assert.equal(bundle.app.read.player().gold, '280');
  assert.equal(BigInt(bundle.app.read.inventory().baitStock['bait.consumable'] ?? '0'), initialBaitStock + 1n);
  assert.equal(bundle.app.read.commandMetadata().revision, '2');
  assert.equal(bundle.app.read.commandMetadata().nextSeq, '3');
  assert.equal(controller.getState().pendingRetryCommand, null);
  assert.equal(controller.getRetainedRetryRecordCount(), 1);
  assert.equal(Array.from(controller.activeRetryRecords).some((r) => r.pendingUncertain), false);

  // Replaying round-0 handle after resolution produces idempotent receipt without double deduction.
  const idempotent = await controller.retryCommand(firstRoundPendingHandle);
  assert.equal(idempotent.ok, true);
  assert.equal(bundle.app.read.player().gold, '280');

  controller.destroy();
});

test('R4-01-02: Same logical command extended to 100 rounds remains strictly bounded at 1 and intermediate handles GC cleanly', async () => {
  const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
  const spy = wrapDispatchSpy(bundle.app);
  const controller = new FormalAppController(spy.wrapped, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
  assert.equal((await controller.initialize()).ok, true);

  const refs = [];
  let maxRetained = 0;
  for (let cycle = 0; cycle < 100; cycle += 1) {
    bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: `R4_100_${cycle}` });
    const res = await controller.dispatchCommand(buyBait1);
    assert.equal(res.ok, false);
    assert.equal(res.error.code, 'SAVE_UNCERTAIN');
    const last = controller.getState().lastCommand;
    if (cycle > 0 && last?.retryHandle && last?.envelope) {
      refs.push(new WeakRef(last.retryHandle), new WeakRef(last.envelope));
    }
    const rec = await controller.recoverStandard();
    assert.equal(rec.outcome, 'RECOVERED_VALID');
    maxRetained = Math.max(maxRetained, controller.getRetainedRetryRecordCount());
  }

  assert.equal(maxRetained, 1);
  assert.equal(controller.getState().pendingRetryCommand?.seq, '1');
  const beforeRetry = spy.getDispatchCalls();
  const committed = await controller.retryPendingCommand();
  assert.equal(committed.ok, true);
  assert.equal(spy.getDispatchCalls(), beforeRetry + 1);
  assert.equal(bundle.app.read.player().gold, '290');
  assert.equal(BigInt(bundle.app.read.inventory().baitStock['bait.consumable'] ?? '0'), 1n);
  assert.equal(bundle.app.read.commandMetadata().revision, '1');
  assert.equal(bundle.app.read.commandMetadata().nextSeq, '2');
  assert.equal(controller.getState().pendingRetryCommand, null);
  assert.equal(controller.getRetainedRetryRecordCount(), 1);

  await delay(0);
  if (typeof global.gc === 'function') {
    global.gc();
    global.gc();
    const collected = refs.filter((r) => r.deref() === undefined).length;
    assert.ok(collected >= Math.floor(refs.length * 0.8), `expected GC reclamation of intermediate keys, got ${collected}/${refs.length}`);
  }

  controller.destroy();
});

test('R4-01-03: Distinct canonical envelopes on same seq never falsely merge, stay bounded, and revoke superseded handle', async () => {
  const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
  const spy = wrapDispatchSpy(bundle.app);
  const controller = new FormalAppController(spy.wrapped, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
  assert.equal((await controller.initialize()).ok, true);

  assert.equal((await controller.dispatchCommand(buyBait1)).ok, true);
  const seq1Hist = controller.getState().lastCommand.retryHandle;
  const stockAfterSeq1 = BigInt(bundle.app.read.inventory().baitStock['bait.consumable'] ?? '0');
  assert.equal(stockAfterSeq1, 1n);

  // Step A: command A (quantity='1') on seq 2 becomes uncertain.
  bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'R4_DISTINCT_A' });
  assert.equal((await controller.dispatchCommand(buyBait1)).ok, false);
  const handleA = controller.getState().pendingRetryCommand.retryHandle;
  const envA = controller.getState().pendingRetryCommand.envelope;
  assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');

  // Step B: Cycle 20+ distinct canonical commands (varying quantity) on the same seq 2 hitting SAVE_UNCERTAIN.
  for (let qty = 2; qty <= 25; qty += 1) {
    bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: `R4_DISTINCT_QTY_${qty}` });
    const res = await controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: String(qty) });
    assert.equal(res.ok, false);
    assert.equal(res.error.code, 'SAVE_UNCERTAIN');
    assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');
    assert.equal(controller.getRetainedRetryRecordCount(), 1);
  }

  // Final distinct command (quantity='2') supersedes prior ones cleanly.
  bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'R4_DISTINCT_FINAL_B' });
  assert.equal((await controller.dispatchCommand(buyBait2)).ok, false);
  assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');
  assert.equal(controller.getRetainedRetryRecordCount(), 1);

  // Old command A handle & envelope were authoritatively revoked (0 dispatch) and never merged with B.
  const dispatchesBeforeOldA = spy.getDispatchCalls();
  const rOldAHandle = await controller.retryCommand(handleA);
  const rOldAEnv = await controller.dispatchCommandWithEnvelope(envA);
  assert.equal(rOldAHandle.ok, false);
  assert.equal(rOldAHandle.error.code, 'STALE_COMMAND');
  assert.equal(rOldAEnv.ok, false);
  assert.equal(rOldAEnv.error.code, 'STALE_COMMAND');
  assert.equal(spy.getDispatchCalls(), dispatchesBeforeOldA);

  // Historical seq 1 replay does NOT erase the active authoritative pending command B on seq 2.
  assert.equal((await controller.retryCommand(seq1Hist)).ok, true);
  assert.equal(controller.getState().pendingRetryCommand?.seq, '2');
  assert.equal(controller.getState().pendingRetryCommand?.envelope.command.type, 'BUY');
  if (controller.getState().pendingRetryCommand?.envelope.command.type === 'BUY') {
    assert.equal(controller.getState().pendingRetryCommand.envelope.command.quantity, '2');
  }

  // retryPendingCommand commits command B (quantity='2') once: gold 290 -> 270, stock +2.
  const beforeCommitB = spy.getDispatchCalls();
  const commitB = await controller.retryPendingCommand();
  assert.equal(commitB.ok, true);
  assert.equal(spy.getDispatchCalls(), beforeCommitB + 1);
  assert.equal(bundle.app.read.player().gold, '270');
  assert.equal(BigInt(bundle.app.read.inventory().baitStock['bait.consumable'] ?? '0'), stockAfterSeq1 + 2n);
  assert.equal(bundle.app.read.commandMetadata().revision, '2');
  assert.equal(bundle.app.read.commandMetadata().nextSeq, '3');
  assert.equal(controller.getState().pendingRetryCommand, null);
  assert.equal(controller.getRetainedRetryRecordCount(), 1);

  controller.destroy();
});

test('R4-01-04: Legal generation switch revokes repeated same-seq pending context with zero dispatch', async () => {
  const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
  const spy = wrapDispatchSpy(bundle.app);
  const controller = new FormalAppController(spy.wrapped, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
  assert.equal((await controller.initialize()).ok, true);

  const collectedHandles = [];
  for (let i = 0; i < 5; i += 1) {
    bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: `R4_GEN_${i}` });
    assert.equal((await controller.dispatchCommand(buyBait1)).ok, false);
    collectedHandles.push(controller.getState().lastCommand.retryHandle);
    assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');
  }
  const canonicalPendingHandle = controller.getState().pendingRetryCommand.retryHandle;

  const del = await controller.requestDelete();
  assert.equal(del.ok, true);
  await controller.confirmDelete(del.data.token);
  assert.equal((await controller.startNewGame()).ok, true);

  assert.equal(controller.getState().pendingRetryCommand, null);
  assert.equal(controller.getRetainedRetryRecordCount(), 0);
  const beforeCalls = spy.getDispatchCalls();
  for (const oldHandle of [...collectedHandles, canonicalPendingHandle]) {
    const r = await controller.retryCommand(oldHandle);
    assert.equal(r.ok, false);
    assert.equal(r.error.code, 'STALE_COMMAND');
  }
  assert.equal(spy.getDispatchCalls(), beforeCalls);
  assert.equal(bundle.app.read.player().gold, '300');

  controller.destroy();
});

test('R4-02-01: Missing config for valid formal target invalidates stale output so standalone audit fails, while invalid target keeps outputs intact', () => {
  const realBuild = path.join(repoRoot, 'apps/game-client/build/web-mobile');
  const realAudit = path.join(repoRoot, 'tests/frontend/fe-002-r1/audit-build-isolation.mjs');
  assert.ok(fs.existsSync(path.join(realBuild, 'assets/main/index.js')), `Missing prerequisite build at ${realBuild}`);
  assert.ok(fs.existsSync(realAudit));

  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'fe002-r4-config-fault-'));
  try {
    const setupWorkspace = (name, removeConfig) => {
      const root = path.join(scratch, name);
      const client = path.join(root, 'apps/game-client');
      for (const item of ['assets', 'scripts/build-cocos.mjs', 'scripts/prepare-cc-declarations.mjs', 'build-configs', 'package.json', 'tsconfig.json', 'settings', '.creator']) {
        const src = path.join(repoRoot, 'apps/game-client', item);
        if (fs.existsSync(src)) fs.cpSync(src, path.join(client, item), { recursive: true });
      }
      fs.writeFileSync(path.join(client, 'scripts/sync-be009-runtime.mjs'), 'process.exit(0);\n', 'utf8');
      const dstAudit = path.join(root, 'tests/frontend/fe-002-r1/audit-build-isolation.mjs');
      fs.mkdirSync(path.dirname(dstAudit), { recursive: true });
      fs.copyFileSync(realAudit, dstAudit);

      const buildParent = path.join(client, 'build');
      const outDir = path.join(buildParent, 'web-mobile');
      fs.cpSync(realBuild, outDir, { recursive: true });
      const siblingFile = path.join(buildParent, 'wechatgame/sibling-sentinel.txt');
      fs.mkdirSync(path.dirname(siblingFile), { recursive: true });
      fs.writeFileSync(siblingFile, 'keep-me', 'utf8');

      if (removeConfig) {
        fs.unlinkSync(path.join(client, 'build-configs', 'buildConfig_web-mobile.json'));
      }
      return { root, client, buildParent, outDir, siblingFile };
    };

    // 1. Valid target with missing build config -> non-zero exit (2), stale formal bundle removed, standalone audit fails, sibling intact.
    const cfgCtx = setupWorkspace('config-missing', true);
    const cfgRes = spawnSync(process.execPath, [path.join(cfgCtx.client, 'scripts/build-cocos.mjs'), 'web-mobile'], {
      cwd: cfgCtx.root,
      encoding: 'utf8',
    });
    assert.equal(cfgRes.status, 2);
    assert.equal(fs.existsSync(cfgCtx.outDir), false, 'stale web-mobile output must be invalidated when valid target config is missing');
    assert.equal(fs.existsSync(path.join(cfgCtx.client, '.build-staging/web-mobile')), false);
    assert.equal(fs.existsSync(cfgCtx.siblingFile), true, 'sibling build targets must remain untouched');

    const auditRes = spawnSync(
      process.execPath,
      [realAudit, '--targets=web-mobile', `--build-root=${cfgCtx.buildParent}`],
      { cwd: repoRoot, encoding: 'utf8' }
    );
    assert.notEqual(auditRes.status, 0, 'standalone isolation audit must fail after config-missing invalidated stale bundle');

    // 2. Invalid target -> rejected BEFORE any destructive cleanup (old valid web-mobile & sibling remain).
    const invCtx = setupWorkspace('invalid-target', false);
    const invRes = spawnSync(process.execPath, [path.join(invCtx.client, 'scripts/build-cocos.mjs'), '../escape'], {
      cwd: invCtx.root,
      encoding: 'utf8',
    });
    assert.equal(invRes.status, 2);
    assert.equal(fs.existsSync(invCtx.outDir), true);
    assert.equal(fs.existsSync(invCtx.siblingFile), true);
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});
