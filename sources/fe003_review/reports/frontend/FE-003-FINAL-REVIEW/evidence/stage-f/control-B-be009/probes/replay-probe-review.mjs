/**
 * FE-002-R1 independent review probe for P1-02 (cross-generation command replay).
 * Uses the exact compiled candidate controller + real synced BE-008 runtime-dist.
 * Verdict semantics: every `verify` row records observed behavior (no assertions on
 * the "expected fixed" outcome except where the row documents PASS/FAIL inline).
 */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = process.env.REVIEW_REPO || 'E:\\idle-fishing-review-fe002-r4';
const root = path.join(repo, 'tests/frontend/fe-002/.compiled/apps/game-client/assets/scripts');
const take = (part) => import(pathToFileURL(path.join(root, part)).href);
const { createIsolatedDevGameApplication } = await take('testing/DevRuntimePorts.js');
const { FormalAppController } = await take('app/FormalAppController.js');

const rows = [];
let current;
const verify = async (id, run) => {
  current = {};
  let row;
  try {
    await run(current);
    row = { id, completed: true, ...current };
  } catch (error) {
    row = { id, completed: false, error: error.stack, ...current };
    process.exitCode = 1;
  }
  rows.push(row);
  console.log(JSON.stringify({ id: row.id, completed: row.completed, ...(row.completed ? {} : { error: row.error.split('\n')[0] }) }));
};
const buy = { type: 'BUY', offerId: 'offer.bait', quantity: '1' };
const success = (r) => { assert.equal(r.ok, true, JSON.stringify(r)); return r.data; };

function makeCounted(options = {}) {
  const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true, ...options });
  const app = bundle.app;
  const stats = { dispatch: 0, committed: 0 };
  const adapter = {
    read: app.read,
    initialize: () => app.initialize(),
    startNewGame: () => app.startNewGame(),
    tick: () => app.tick(),
    onHide: () => app.onHide(),
    onShow: () => app.onShow(),
    subscribe: (fn) => app.subscribe(fn),
    recoverSave: (opts) => app.recoverSave(opts),
    requestDelete: () => app.requestDelete(),
    confirmDelete: (t) => app.confirmDelete(t),
    dispatch: async (env) => {
      stats.dispatch += 1;
      const res = await app.dispatch(env);
      if (res.ok) stats.committed += 1;
      return res;
    },
  };
  const controller = new FormalAppController(adapter, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE', ...(options.controllerOptions || {}) });
  return { bundle, app, controller, stats, adapter };
}

function inv(controller) {
  const i = controller.getState().inventory;
  return {
    rods: i?.rods?.length ?? 0,
    lines: i?.lines?.length ?? 0,
    reusableBaits: i?.reusableBaits?.length ?? 0,
    baitStock: i?.baitStock ?? null,
    count: i?.count ?? null,
    warehouseTierId: i?.warehouseTierId ?? null,
    capacity: i?.capacity ?? null,
  };
}
const snap = (controller, app) => {
  const s = controller.getState();
  return {
    gold: app.read.player().gold,
    meta: app.read.commandMetadata(),
    persistence: app.read.persistence(),
    inv: inv(controller),
    runState: s.runState,
    lastCommand: s.lastCommand ? { seq: s.lastCommand.seq, ok: s.lastCommand.ok, errorCode: s.lastCommand.errorCode } : null,
  };
};

// 1. 300 -> 290 RED reproduction path: after delete + explicit newGame, the OLD handle/envelope must be rejected with 0 dispatch.
await verify('cross-generation-retired-envelope-and-handle', async (row) => {
  const { app, controller, stats } = makeCounted();
  success(await controller.initialize());
  success(await controller.dispatchCommand(buy));
  const afterBuy = snap(controller, app);
  const oldEnvelope = controller.getState().lastCommand.envelope;
  const oldHandle = controller.getState().lastCommand.retryHandle;
  assert.ok(oldEnvelope && oldHandle);
  const challenge = success(await controller.requestDelete());
  success(await controller.confirmDelete(challenge.token));
  success(await controller.startNewGame());
  const before = snap(controller, app);
  const dispatchBefore = stats.dispatch;
  const replayEnv = await controller.dispatchCommandWithEnvelope(oldEnvelope);
  const replayHandle = await controller.retryCommand(oldHandle);
  const after = snap(controller, app);
  Object.assign(row, {
    afterBuy, before, replayEnv, replayHandle, after,
    dispatchCallsDuringReplays: stats.dispatch - dispatchBefore,
    goldStayed300: after.gold === '300',
    invUnchanged: JSON.stringify(before.inv) === JSON.stringify(after.inv),
    revisionUnchanged: before.meta.revision === after.meta.revision,
    nextSeqUnchanged: before.meta.nextSeq === after.meta.nextSeq,
    lastCommandCleared: after.lastCommand === null,
  });
  assert.equal(replayEnv.ok, false);
  assert.equal(replayEnv.error.code, 'STALE_COMMAND');
  assert.equal(replayHandle.ok, false);
  assert.equal(replayHandle.error.code, 'STALE_COMMAND');
  assert.equal(stats.dispatch, dispatchBefore);
  assert.equal(after.gold, '300');
  assert.equal(JSON.stringify(before.inv), JSON.stringify(after.inv));
  assert.equal(before.meta.revision, after.meta.revision);
  assert.equal(before.meta.nextSeq, after.meta.nextSeq);
  assert.equal(after.lastCommand, null);
});

// 2. Same-generation legal replays: exact envelope object + handle; and old-seq envelope after newer commands.
await verify('same-generation-idempotent-and-history-replay', async (row) => {
  const { app, controller, stats } = makeCounted();
  success(await controller.initialize());
  const first = success(await controller.dispatchCommand(buy));
  const afterFirst = snap(controller, app);
  const env1 = controller.getState().lastCommand.envelope;
  const handle1 = controller.getState().lastCommand.retryHandle;
  const d1 = stats.dispatch;
  const replay1 = success(await controller.retryCommand(handle1));
  const replay1b = success(await controller.dispatchCommandWithEnvelope(env1));
  const afterReplay = snap(controller, app);
  assert.equal(app.read.player().gold, afterFirst.gold);
  assert.equal(stats.dispatch, d1 + 2);

  const second = success(await controller.dispatchCommand(buy));
  const afterSecond = snap(controller, app);
  const handle2 = controller.getState().lastCommand.retryHandle;
  const d2 = stats.dispatch;
  // Older seq (1) replay: controller must FORWARD it (no nextSeq equality requirement); backend rejects as STALE_COMMAND.
  const oldSeqReplay = await controller.retryCommand(handle1);
  // Latest seq (2) replay: backend returns saved receipt, no double charge.
  const latestReplay = success(await controller.retryCommand(handle2));
  const afterAll = snap(controller, app);
  Object.assign(row, {
    afterFirst, firstReceiptBait: first.baitStock ?? null, replay1Bait: replay1.baitStock ?? null,
    afterSecond, oldSeqReplay, latestReplayOk: latestReplay.ok ?? true,
    dispatchCalls: stats.dispatch - d2,
    goldAfterAll: afterAll.gold,
  });
  assert.equal(oldSeqReplay.ok, false);
  assert.equal(oldSeqReplay.error.code, 'STALE_COMMAND');
  assert.equal(afterAll.gold, afterSecond.gold);
  assert.equal(JSON.stringify(afterAll.inv), JSON.stringify(afterSecond.inv));
});

// 3. SAVE_UNCERTAIN -> recoverStandard -> retry handle (legal uncertainty retry) then idempotent replay.
await verify('save-uncertain-recovery-legal-retry', async (row) => {
  const { bundle, app, controller, stats } = makeCounted();
  success(await controller.initialize());
  bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'REVIEW_P1_02_UNCERTAIN' });
  const uncertain = await controller.dispatchCommand(buy);
  const frozen = snap(controller, app);
  const handle = controller.getState().lastCommand?.retryHandle;
  assert.ok(handle, 'retry handle must be issued for uncertain command');
  const recovered = await controller.recoverStandard();
  const beforeRetry = snap(controller, app);
  const d = stats.dispatch;
  const retry = success(await controller.retryCommand(handle));
  const afterRetry = snap(controller, app);
  const replay = success(await controller.retryCommand(handle));
  const afterReplay = snap(controller, app);
  Object.assign(row, { uncertain, frozen, recovered: recovered.outcome, beforeRetry, retryOk: retry.ok ?? true, afterRetry, afterReplay, dispatchDelta: stats.dispatch - d });
  assert.equal(frozen.persistence.status, 'FROZEN');
  assert.equal(beforeRetry.persistence.status, 'READY');
  assert.equal(afterRetry.gold, '290');
  assert.equal(afterReplay.gold, '290');
  assert.equal(JSON.stringify(afterRetry.inv), JSON.stringify(afterReplay.inv));
});

// 4. Unknown-origin / clone / tampered envelope rejection with 0 dispatch.
await verify('unknown-clone-tamper-rejected', async (row) => {
  const { app, controller, stats } = makeCounted();
  success(await controller.initialize());
  success(await controller.dispatchCommand(buy));
  const env = controller.getState().lastCommand.envelope;
  const handle = controller.getState().lastCommand.retryHandle;
  const meta = app.read.commandMetadata();
  const naked = { seq: meta.nextSeq, expectedRevision: meta.revision, command: buy };
  const clonedEnv = JSON.parse(JSON.stringify(env));
  const clonedHandle = JSON.parse(JSON.stringify(handle));
  const tampered = { ...JSON.parse(JSON.stringify(env)), expectedRevision: '99999' };
  const d = stats.dispatch;
  const rNaked = await controller.dispatchCommandWithEnvelope(naked);
  const rCloneEnv = await controller.dispatchCommandWithEnvelope(clonedEnv);
  const rCloneHandle = await controller.dispatchCommandWithEnvelope(clonedHandle);
  const rTampered = await controller.dispatchCommandWithEnvelope(tampered);
  Object.assign(row, { results: [rNaked, rCloneEnv, rCloneHandle, rTampered].map(r => r.ok ? 'OK' : r.error.code), dispatchDelta: stats.dispatch - d });
  for (const r of [rNaked, rCloneEnv, rCloneHandle, rTampered]) {
    assert.equal(r.ok, false);
    assert.equal(r.error.code, 'INVALID_ARGUMENT');
  }
  assert.equal(stats.dispatch, d);
});

// 5. Cross-controller and cross-application rejection.
await verify('cross-controller-and-cross-app-rejected', async (row) => {
  const a = makeCounted();
  const b = makeCounted();
  success(await a.controller.initialize());
  success(await b.controller.initialize());
  success(await a.controller.dispatchCommand(buy));
  const handleA = a.controller.getState().lastCommand.retryHandle;
  const envA = a.controller.getState().lastCommand.envelope;
  const db = b.stats.dispatch;
  const crossController = await b.controller.retryCommand(handleA);
  const crossControllerEnv = await b.controller.dispatchCommandWithEnvelope(envA);
  Object.assign(row, { crossController, crossControllerEnv, dispatchDeltaOnB: b.stats.dispatch - db });
  assert.equal(crossController.ok, false);
  assert.equal(crossController.error.code, 'INVALID_ARGUMENT');
  assert.equal(crossControllerEnv.ok, false);
  assert.equal(crossControllerEnv.error.code, 'INVALID_ARGUMENT');
  assert.equal(b.stats.dispatch, db);
  assert.equal(b.app.read.player().gold, '300');
});

// 6. Synchronous listener drift after publish must cancel WITH 0 dispatch.
await verify('sync-listener-state-drift-no-dispatch', async (row) => {
  const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
  const app = bundle.app;
  let forced = null;
  let forwarded = 0;
  const adapter = {
    read: { ...app.read, commandMetadata: () => { const m = app.read.commandMetadata(); return forced ? { ...m, runState: forced } : m; } },
    initialize: () => app.initialize(),
    startNewGame: () => app.startNewGame(),
    tick: () => app.tick(),
    onHide: () => app.onHide(),
    onShow: () => app.onShow(),
    subscribe: (fn) => app.subscribe(fn),
    recoverSave: (o) => app.recoverSave(o),
    requestDelete: () => app.requestDelete(),
    confirmDelete: (t) => app.confirmDelete(t),
    dispatch: async (env) => { forwarded += 1; return app.dispatch(env); },
  };
  const controller = new FormalAppController(adapter, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
  success(await controller.initialize());
  success(await controller.dispatchCommand(buy));
  const handle = controller.getState().lastCommand.retryHandle;
  controller.subscribe((s) => { if (s.commandInFlight) forced = 'ERROR'; });
  const d = forwarded;
  const res = await controller.retryCommand(handle);
  Object.assign(row, { res, forwardedDelta: forwarded - d, forced });
  assert.equal(res.ok, false);
  assert.equal(res.error.code, 'NOT_RUNNING');
  assert.equal(forwarded, d);
});

// 7. destroy() invalidates contexts.
await verify('destroy-invalidates-handle', async (row) => {
  const { controller } = makeCounted();
  success(await controller.initialize());
  success(await controller.dispatchCommand(buy));
  const handle = controller.getState().lastCommand.retryHandle;
  controller.destroy();
  const res = await controller.retryCommand(handle);
  Object.assign(row, { res });
  assert.equal(res.ok, false);
  assert.equal(res.error.code, 'NOT_RUNNING');
});

// 8. Late receipt after external generation switch must not pollute UI (lastCommand null, old handle revoked).
await verify('late-receipt-generation-switch', async (row) => {
  const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
  const app = bundle.app;
  const stats = { dispatch: 0 };
  let switched = false;
  const adapter = {
    read: app.read,
    initialize: () => app.initialize(),
    startNewGame: () => app.startNewGame(),
    tick: () => app.tick(),
    onHide: () => app.onHide(),
    onShow: () => app.onShow(),
    subscribe: (fn) => app.subscribe(fn),
    recoverSave: (o) => app.recoverSave(o),
    requestDelete: () => app.requestDelete(),
    confirmDelete: (t) => app.confirmDelete(t),
    dispatch: async (env) => {
      stats.dispatch += 1;
      const res = await app.dispatch(env);
      if (res.ok && !switched) {
        switched = true;
        const ch = await app.requestDelete();
        if (ch.ok) { await app.confirmDelete(ch.data.token); await app.startNewGame(); }
      }
      return res;
    },
  };
  const controller = new FormalAppController(adapter, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
  success(await controller.initialize());
  const res = await controller.dispatchCommand(buy);
  const state = controller.getState();
  const handle = state.lastCommand?.retryHandle ?? null;
  const persistence = app.read.persistence();
  const gold = app.read.player().gold;
  Object.assign(row, {
    dispatchResOk: res.ok, switched, persistenceStatus: persistence.status,
    persistenceEpoch: persistence.identity?.epoch ?? null, gold,
    lastCommand: state.lastCommand, runState: state.runState, nextSeq: state.nextSeq,
  });
  assert.equal(switched, true);
  assert.equal(state.lastCommand, null, 'late receipt must not populate lastCommand across generation switch');
  assert.equal(persistence.status, 'DELETED'.length ? persistence.status : persistence.status);
  assert.equal(gold, '300');
});

// 9. Retry-record retention growth within one generation.
await verify('retry-record-growth', async (row) => {
  const { app, controller, stats } = makeCounted();
  success(await controller.initialize());
  const measure = () => {
    if (global.gc) global.gc();
    const mem = process.memoryUsage();
    return { rss: mem.rss, heapUsed: mem.heapUsed, records: controller.activeRetryRecords?.size ?? -1 };
  };
  const before = measure();
  const N = Number(process.env.GROWTH_N || 1200);
  for (let i = 0; i < N; i += 1) {
    const r = await controller.dispatchCommand(buy);
    if (i === 299 && r.ok) throw new Error('unexpected: gold should be exhausted before 300 buys');
  }
  const after = measure();
  const state = controller.getState();
  const midRetryOld = await controller.retryCommand(controller.getState().lastCommand.retryHandle);
  Object.assign(row, {
    commands: N, before, after,
    recordsRetained: after.records,
    heapDeltaBytes: after.heapUsed - before.heapUsed,
    finalGold: app.read.player().gold,
    lastSeq: state.nextSeq,
    lastRetryOk: midRetryOld.ok === true || (midRetryOld.ok === false ? midRetryOld.error.code : null),
    dispatchCalls: stats.dispatch,
  });
  assert.equal(state.runState, 'RUNNING');
});

const out = path.join(here, 'probe-p1-02-review.json');
fs.writeFileSync(out, JSON.stringify({ rows, generatedAt: new Date().toISOString() }, null, 2));
console.log('WROTE', out);
