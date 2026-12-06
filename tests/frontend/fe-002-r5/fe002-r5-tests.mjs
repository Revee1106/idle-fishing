/**
 * FE-002-R5 Verification Suite (FE002-R4-F01 / NEW-03 Equivalent Handle Verification Closure).
 *
 * Exercises on the REAL BE-008 engine & ApplicationApi:
 * - Scenario A: Equivalent handles H1/H2 (both H2-first and H1-first orders), single charge, exact economy
 * - Scenario B: 20/20 & 100/100 all equivalent handles + all envelopes replayable, bounded=1, GC reclaimable
 * - Scenario C: Forged/cloned handles & envelopes rejected (0 dispatch), distinct-envelope revocation,
 *               cross-instance/cross-gen/destroy invalidation, historical replay non-eviction, 1200/3000 boundedness
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const compiledRoot = path.join(__dirname, '.compiled/apps/game-client/assets/scripts');

const take = (rel) => import(pathToFileURL(path.join(compiledRoot, rel)).href);
const { createIsolatedDevGameApplication } = await take('testing/DevRuntimePorts.js');
const { FormalAppController } = await take('app/FormalAppController.js');

const buyBait1 = { type: 'BUY', offerId: 'offer.bait', quantity: '1' };
const buyBait2 = { type: 'BUY', offerId: 'offer.bait', quantity: '2' };

function createInstrumentedController() {
  const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
  let dispatchCalls = 0;
  const adapter = {
    read: bundle.app.read,
    initialize: (...a) => bundle.app.initialize(...a),
    subscribe: (...a) => bundle.app.subscribe(...a),
    tick: (...a) => bundle.app.tick(...a),
    recoverSave: (...a) => bundle.app.recoverSave(...a),
    confirmCorruptMarkerRecovery: (...a) => bundle.app.confirmCorruptMarkerRecovery?.(...a),
    requestDelete: (...a) => bundle.app.requestDelete(...a),
    confirmDelete: (...a) => bundle.app.confirmDelete(...a),
    startNewGame: (...a) => bundle.app.startNewGame(...a),
    onHide: (...a) => bundle.app.onHide(...a),
    onShow: (...a) => bundle.app.onShow(...a),
    setSceneReady: (...a) => bundle.app.setSceneReady?.(...a),
    dispatch: (env) => {
      dispatchCalls += 1;
      return bundle.app.dispatch(env);
    },
  };
  const controller = new FormalAppController(adapter, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
  return { bundle, controller, getDispatchCalls: () => dispatchCalls };
}

test('R5-01: H2 commits first then H1 replays cleanly, and H1 commits first then H2 replays cleanly, with single charge', async () => {
  // Part A: H2 commits first, then H1 replays
  {
    const { bundle, controller, getDispatchCalls } = createInstrumentedController();
    assert.equal((await controller.initialize()).ok, true);

    bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'R5_A_R1' });
    assert.equal((await controller.dispatchCommand(buyBait1)).ok, false);
    const H1 = controller.getState().lastCommand.retryHandle;
    assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');

    bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'R5_A_R2' });
    assert.equal((await controller.dispatchCommand(buyBait1)).ok, false);
    const H2 = controller.getState().lastCommand.retryHandle;
    assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');
    assert.notEqual(H1, H2);
    assert.equal(controller.getRetainedRetryRecordCount(), 1);

    const beforeH2 = getDispatchCalls();
    const resH2 = await controller.retryCommand(H2);
    assert.equal(resH2.ok, true);
    assert.equal(getDispatchCalls(), beforeH2 + 1);
    assert.equal(bundle.app.read.player().gold, '290');
    assert.equal(bundle.app.read.inventory().baitStock['bait.consumable'], '1');
    assert.equal(bundle.app.read.commandMetadata().revision, '1');
    assert.equal(bundle.app.read.commandMetadata().nextSeq, '2');
    assert.equal(controller.getState().pendingRetryCommand, null);

    const resH1 = await controller.retryCommand(H1);
    assert.equal(resH1.ok, true);
    assert.equal(getDispatchCalls(), beforeH2 + 2);
    assert.equal(bundle.app.read.player().gold, '290');
    assert.equal(bundle.app.read.inventory().baitStock['bait.consumable'], '1');
    assert.equal(bundle.app.read.commandMetadata().revision, '1');
    assert.equal(bundle.app.read.commandMetadata().nextSeq, '2');
    controller.destroy();
  }

  // Part B: H1 commits first, then H2 replays
  {
    const { bundle, controller, getDispatchCalls } = createInstrumentedController();
    assert.equal((await controller.initialize()).ok, true);

    bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'R5_B_R1' });
    assert.equal((await controller.dispatchCommand(buyBait1)).ok, false);
    const H1 = controller.getState().lastCommand.retryHandle;
    assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');

    bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'R5_B_R2' });
    assert.equal((await controller.dispatchCommand(buyBait1)).ok, false);
    const H2 = controller.getState().lastCommand.retryHandle;
    assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');

    const beforeH1 = getDispatchCalls();
    const resH1 = await controller.retryCommand(H1);
    assert.equal(resH1.ok, true);
    assert.equal(getDispatchCalls(), beforeH1 + 1);
    assert.equal(bundle.app.read.player().gold, '290');

    const resH2 = await controller.retryCommand(H2);
    assert.equal(resH2.ok, true);
    assert.equal(getDispatchCalls(), beforeH1 + 2);
    assert.equal(bundle.app.read.player().gold, '290');
    assert.equal(bundle.app.read.inventory().baitStock['bait.consumable'], '1');
    assert.equal(bundle.app.read.commandMetadata().revision, '1');
    assert.equal(bundle.app.read.commandMetadata().nextSeq, '2');
    controller.destroy();
  }
});

test('R5-02: All 20/20 and 100/100 equivalent handles & envelopes replay validly with single deduction and GC reclamation', async () => {
  for (const N of [20, 100]) {
    const { bundle, controller, getDispatchCalls } = createInstrumentedController();
    assert.equal((await controller.initialize()).ok, true);

    let handles = [];
    let envelopes = [];
    const weakHandles = [];
    const weakEnvelopes = [];
    let maxRetained = 0;

    for (let i = 0; i < N; i += 1) {
      bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: `R5_ALL_${N}_${i}` });
      const res = await controller.dispatchCommand(buyBait1);
      assert.equal(res.ok, false);
      assert.equal(res.error.code, 'SAVE_UNCERTAIN');
      const last = controller.getState().lastCommand;
      assert.ok(last?.retryHandle && last?.envelope);
      handles.push(last.retryHandle);
      envelopes.push(last.envelope);
      if (i > 0) {
        weakHandles.push(new WeakRef(last.retryHandle));
        weakEnvelopes.push(new WeakRef(last.envelope));
      }
      assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');
      maxRetained = Math.max(maxRetained, controller.getRetainedRetryRecordCount());
    }

    assert.equal(maxRetained, 1);
    assert.equal(controller.getState().pendingRetryCommand?.seq, '1');

    // Commit using the final round handle H_N first
    const beforeCommit = getDispatchCalls();
    const firstCommit = await controller.retryCommand(handles[N - 1]);
    assert.equal(firstCommit.ok, true);
    assert.equal(getDispatchCalls(), beforeCommit + 1);
    assert.equal(bundle.app.read.player().gold, '290');
    assert.equal(bundle.app.read.inventory().baitStock['bait.consumable'], '1');
    assert.equal(bundle.app.read.commandMetadata().revision, '1');
    assert.equal(bundle.app.read.commandMetadata().nextSeq, '2');
    assert.equal(controller.getState().pendingRetryCommand, null);

    // Every single historical equivalent handle 1..N must replay idempotently without extra deductions
    let handleOk = 0;
    for (const h of handles) {
      const r = await controller.retryCommand(h);
      assert.equal(r.ok, true);
      handleOk += 1;
    }
    assert.equal(handleOk, N);

    // Every single registered equivalent envelope 1..N must also replay idempotently
    let envOk = 0;
    for (const e of envelopes) {
      const r = await controller.dispatchCommandWithEnvelope(e);
      assert.equal(r.ok, true);
      envOk += 1;
    }
    assert.equal(envOk, N);

    assert.equal(getDispatchCalls(), beforeCommit + 1 + 2 * N);
    assert.equal(bundle.app.read.player().gold, '290');
    assert.equal(bundle.app.read.inventory().baitStock['bait.consumable'], '1');
    assert.equal(controller.getRetainedRetryRecordCount(), 1);

    // Issue one fresh command so controller.lastCommand moves away from the seq-1 objects, then verify GC reclamation
    assert.equal((await controller.dispatchCommand(buyBait1)).ok, true);
    assert.equal(bundle.app.read.player().gold, '280');
    handles = [];
    envelopes = [];
    await delay(0);
    if (typeof global.gc === 'function') {
      global.gc();
      global.gc();
      const collectedHandles = weakHandles.filter((w) => w.deref() === undefined).length;
      const collectedEnvs = weakEnvelopes.filter((w) => w.deref() === undefined).length;
      assert.ok(
        collectedHandles >= Math.floor(weakHandles.length * 0.8),
        `N=${N}: expected WeakMap handle reclamation, got ${collectedHandles}/${weakHandles.length}`
      );
      assert.ok(
        collectedEnvs >= Math.floor(weakEnvelopes.length * 0.8),
        `N=${N}: expected WeakMap envelope reclamation, got ${collectedEnvs}/${weakEnvelopes.length}`
      );
    }

    controller.destroy();
  }
});

test('R5-03: Forged/cloned handles, distinct-envelope revocation, cross-instance, cross-gen, destroy, historical non-eviction, and 1200/3000 bounds', async () => {
  // 1. Forged/cloned/unregistered & cross-controller rejection (0 dispatch), plus distinct-envelope revocation & historical seq 1 non-eviction
  {
    const a = createInstrumentedController();
    const b = createInstrumentedController();
    assert.equal((await a.controller.initialize()).ok, true);
    assert.equal((await b.controller.initialize()).ok, true);

    assert.equal((await a.controller.dispatchCommand(buyBait1)).ok, true);
    const seq1Hist = a.controller.getState().lastCommand.retryHandle;

    // seq 2 equivalent handles H1, H2
    a.bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'R5_C_R1' });
    assert.equal((await a.controller.dispatchCommand(buyBait1)).ok, false);
    const H1 = a.controller.getState().lastCommand.retryHandle;
    const E1 = a.controller.getState().lastCommand.envelope;
    assert.equal((await a.controller.recoverStandard()).outcome, 'RECOVERED_VALID');

    a.bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'R5_C_R2' });
    assert.equal((await a.controller.dispatchCommand(buyBait1)).ok, false);
    const H2 = a.controller.getState().lastCommand.retryHandle;
    const E2 = a.controller.getState().lastCommand.envelope;
    assert.equal((await a.controller.recoverStandard()).outcome, 'RECOVERED_VALID');

    // Forged / cloned / naked / handle-vs-envelope type confusion must be rejected with 0 dispatch
    const clonedH1 = JSON.parse(JSON.stringify(H1));
    const clonedH2 = JSON.parse(JSON.stringify(H2));
    const clonedE1 = JSON.parse(JSON.stringify(E1));
    const nakedHandle = { kind: 'COMMAND_RETRY_HANDLE', seq: '2', expectedRevision: '1', commandType: 'BUY' };
    const beforeForged = a.getDispatchCalls();
    for (const fake of [clonedH1, clonedH2, nakedHandle]) {
      const r = await a.controller.retryCommand(fake);
      assert.equal(r.ok, false);
      assert.equal(r.error.code, 'INVALID_ARGUMENT');
      assert.equal(r.error.detail, 'UNTRUSTED_OR_UNKNOWN_RETRY_CONTEXT');
    }
    const rFakeEnv = await a.controller.dispatchCommandWithEnvelope(clonedE1);
    assert.equal(rFakeEnv.ok, false);
    assert.equal(rFakeEnv.error.code, 'INVALID_ARGUMENT');
    assert.equal(a.getDispatchCalls(), beforeForged);

    // Cross-instance rejection with 0 dispatch on target controller B
    const beforeB = b.getDispatchCalls();
    for (const foreign of [H1, H2, E1, E2]) {
      const r = await b.controller.dispatchCommandWithEnvelope(foreign);
      assert.equal(r.ok, false);
      assert.equal(r.error.code, 'INVALID_ARGUMENT');
    }
    assert.equal(b.getDispatchCalls(), beforeB);

    // Historical seq 1 replay leaves seq 2 pending and both H1/H2 valid
    assert.equal((await a.controller.retryCommand(seq1Hist)).ok, true);
    assert.equal(a.controller.getState().pendingRetryCommand?.seq, '2');

    // Distinct canonical envelope (buyBait2) at seq 2 revokes BOTH H1 and H2 cleanly without merging
    a.bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'R5_C_DISTINCT' });
    assert.equal((await a.controller.dispatchCommand(buyBait2)).ok, false);
    const H_B = a.controller.getState().lastCommand.retryHandle;
    assert.equal((await a.controller.recoverStandard()).outcome, 'RECOVERED_VALID');
    assert.equal(a.controller.getRetainedRetryRecordCount(), 1);

    const beforeRevokedCheck = a.getDispatchCalls();
    for (const old of [H1, H2, E1, E2]) {
      const r = await a.controller.dispatchCommandWithEnvelope(old);
      assert.equal(r.ok, false);
      assert.equal(r.error.code, 'STALE_COMMAND');
      assert.equal(r.error.detail, 'RETRY_CONTEXT_REVOKED');
    }
    assert.equal(a.getDispatchCalls(), beforeRevokedCheck);

    // H_B succeeds once (gold 290 -> 270, bait 1 -> 3)
    const rB = await a.controller.retryCommand(H_B);
    assert.equal(rB.ok, true);
    assert.equal(a.bundle.app.read.player().gold, '270');
    assert.equal(a.bundle.app.read.inventory().baitStock['bait.consumable'], '3');

    // Generation switch & destroy revoke all remaining handles
    const del = await a.controller.requestDelete();
    assert.equal(del.ok, true);
    await a.controller.confirmDelete(del.data.token);
    assert.equal((await a.controller.startNewGame()).ok, true);
    assert.equal(a.controller.getRetainedRetryRecordCount(), 0);
    const beforeGen = a.getDispatchCalls();
    const rPostGen = await a.controller.retryCommand(H_B);
    assert.equal(rPostGen.ok, false);
    assert.equal(rPostGen.error.code, 'STALE_COMMAND');
    assert.equal(a.getDispatchCalls(), beforeGen);

    a.controller.destroy();
    const rPostDestroy = await a.controller.retryCommand(H_B);
    assert.equal(rPostDestroy.ok, false);
    assert.equal(rPostDestroy.error.code, 'NOT_RUNNING');
    b.controller.destroy();
  }

  // 2. 1200 / 3000 continuous normal commands stay bounded at max=1
  for (const count of [1200, 3000]) {
    const { controller } = createInstrumentedController();
    assert.equal((await controller.initialize()).ok, true);
    let maxRetained = 0;
    for (let i = 0; i < count; i += 1) {
      await controller.dispatchCommand(buyBait1);
      maxRetained = Math.max(maxRetained, controller.getRetainedRetryRecordCount());
    }
    assert.equal(maxRetained, 1);
    assert.equal(controller.getState().pendingRetryCommand, null);
    controller.destroy();
  }
});
