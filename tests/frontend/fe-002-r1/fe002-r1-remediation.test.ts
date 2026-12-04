/**
 * FE-002-R1 Remediation Acceptance Tests (Node + REAL BE-008 ApplicationApi & Engine).
 *
 * Covers:
 * - P1-02 (R1-02-01..R1-02-10): Cross-generation command replay safety, unforgeable retry context,
 *   immutable envelope snapshots, cross-controller/app rejection, post-publish state drift,
 *   uncertain receipt same-generation retry, and late receipt isolation.
 * - P1-03 (R1-03-01..R1-03-08): Corrupt-marker drift reconfirmation under BE-008
 *   FROZEN/CONCURRENT_RECOVERY_STATE_CHANGED, double drift A->B->C, unconfirmable block,
 *   inconsistent preview guard, non-corrupt FROZEN isolation, and destroy/delete invalidation.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  ApplicationApi,
  CommandEnvelope,
  CorruptMarkerRecoveryPreview,
  PersistenceView,
  RecoveryResult,
  RunState,
} from '@idle-fishing/contracts';
import { FormalAppController } from '../../../apps/game-client/assets/scripts/app/FormalAppController';
import {
  createDevCorruptMarkerPreview,
  createIsolatedDevGameApplication,
  createPrebuiltDevValidLoad,
} from '../../../apps/game-client/assets/scripts/testing/DevRuntimePorts';
import { buildValidatedDevConfigPack } from '../../../apps/game-client/assets/scripts/testing/DevConfigFixture';

const BUY_BAIT = { type: 'BUY', offerId: 'offer.bait', quantity: '1' } as const;

function countDispatchSpy(app: ApplicationApi): { wrapped: ApplicationApi; getDispatchCalls: () => number; reset: () => void } {
  let calls = 0;
  const wrapped: ApplicationApi = {
    initialize: () => app.initialize(),
    startNewGame: () => app.startNewGame(),
    dispatch: (env) => {
      calls += 1;
      return app.dispatch(env);
    },
    tick: () => app.tick(),
    onHide: () => app.onHide(),
    onShow: () => app.onShow(),
    read: app.read,
    subscribe: (fn) => app.subscribe(fn),
    recoverSave: (req) => app.recoverSave(req),
    requestDelete: () => app.requestDelete(),
    confirmDelete: (token) => app.confirmDelete(token),
  };
  return { wrapped, getDispatchCalls: () => calls, reset: () => { calls = 0; } };
}

describe('FE-002-R1 P1-02 — Cross-Generation Command Replay Safety (Real BE-008)', () => {
  it('R1-02-01: Same-generation idempotent replay via original envelope and opaque retryHandle never double-charges', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();

    const r1 = await bundle.controller.dispatchCommand(BUY_BAIT);
    assert.equal(r1.ok, true);
    const goldAfterBuy = bundle.app.read.player().gold;
    assert.equal(goldAfterBuy, '290');

    const last = bundle.controller.getState().lastCommand!;
    assert.ok(last.envelope);
    assert.ok(last.retryHandle);

    const replayByEnv = await bundle.controller.dispatchCommandWithEnvelope(last.envelope);
    assert.equal(replayByEnv.ok, true);
    assert.equal(bundle.app.read.player().gold, '290');

    const replayByHandle = await bundle.controller.retryCommand(last.retryHandle);
    assert.equal(replayByHandle.ok, true);
    assert.equal(bundle.app.read.player().gold, '290');
    bundle.controller.destroy();
  });

  it('R1-02-02: Same-generation SAVE_UNCERTAIN -> FROZEN -> recoverStandard -> retryHandle replays safely', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();

    bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'SIMULATED_UNCERTAIN_RETRY' });
    const unc = await bundle.controller.dispatchCommand(BUY_BAIT);
    assert.equal(unc.ok, false);
    if (!unc.ok) assert.equal(unc.error.code, 'SAVE_UNCERTAIN');
    assert.equal(bundle.controller.getState().persistence.status, 'FROZEN');

    const handle = bundle.controller.getState().lastCommand?.retryHandle;
    assert.ok(handle);

    // Retrying while FROZEN must be rejected
    const whileFrozen = await bundle.controller.retryCommand(handle);
    assert.equal(whileFrozen.ok, false);
    if (!whileFrozen.ok) assert.equal(whileFrozen.error.code, 'NOT_RUNNING');

    // Standard recovery restores same generation READY -> retryHandle works and executes exactly once!
    const rec = await bundle.controller.recoverStandard();
    assert.equal(rec.outcome, 'RECOVERED_VALID');
    assert.equal(bundle.app.read.player().gold, '300');

    const retried = await bundle.controller.retryCommand(handle);
    assert.equal(retried.ok, true);
    assert.equal(bundle.app.read.player().gold, '290');

    // Second replay returns same receipt without deducting again
    const retriedAgain = await bundle.controller.retryCommand(handle);
    assert.equal(retriedAgain.ok, true);
    assert.equal(bundle.app.read.player().gold, '290');
    bundle.controller.destroy();
  });

  it('R1-02-03 & R1-02-04: Rejects old envelope & handle after delete + startNewGame even when seq/rev match and gold/capacity suffice (300 stays 300, 0 app.dispatch calls)', async () => {
    const base = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    const spy = countDispatchSpy(base.app);
    const controller = new FormalAppController(spy.wrapped, {
      bindingMode: 'EXPLICIT_DEV_REAL_ENGINE',
      storageDomain: base.save.domain,
    });
    await controller.initialize();

    const first = await controller.dispatchCommand(BUY_BAIT);
    assert.equal(first.ok, true);
    assert.equal(base.app.read.player().gold, '290');
    const oldEnvelope = controller.getState().lastCommand!.envelope!;
    const oldHandle = controller.getState().lastCommand!.retryHandle!;

    const delReq = await controller.requestDelete();
    assert.equal(delReq.ok, true);
    if (!delReq.ok) throw new Error('expected delete challenge');
    const delConf = await controller.confirmDelete(delReq.data.token);
    assert.equal(delConf.ok, true);
    const ng = await controller.startNewGame();
    assert.equal(ng.ok, true);

    // New generation has matching seq="1", revision="0", and gold="300" + free bait capacity
    const newMeta = base.app.read.commandMetadata();
    assert.equal(newMeta.nextSeq, oldEnvelope.seq);
    assert.equal(newMeta.revision, oldEnvelope.expectedRevision);
    assert.equal(base.app.read.player().gold, '300');
    const baitBefore = base.app.read.inventory().baitStock['bait.consumable'] ?? '0';
    const commitCountBefore = base.save.commitCount;
    spy.reset();

    const rejEnv = await controller.dispatchCommandWithEnvelope(oldEnvelope);
    assert.equal(rejEnv.ok, false);
    if (!rejEnv.ok) assert.equal(rejEnv.error.code, 'STALE_COMMAND');

    const rejHandle = await controller.retryCommand(oldHandle);
    assert.equal(rejHandle.ok, false);
    if (!rejHandle.ok) assert.equal(rejHandle.error.code, 'STALE_COMMAND');

    // Strict assertions: 0 app.dispatch calls, gold=300, inventory/rev/nextSeq/commits unchanged!
    assert.equal(spy.getDispatchCalls(), 0);
    assert.equal(base.app.read.player().gold, '300');
    assert.equal(base.app.read.inventory().baitStock['bait.consumable'] ?? '0', baitBefore);
    assert.equal(base.app.read.commandMetadata().revision, '0');
    assert.equal(base.app.read.commandMetadata().nextSeq, '1');
    assert.equal(base.save.commitCount, commitCountBefore);
    assert.equal(controller.getState().lastCommand, null);
    controller.destroy();
  });

  it('R1-02-05: Rejects unknown-origin naked envelopes and re-wrapped clones with 0 app.dispatch calls', async () => {
    const base = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    const spy = countDispatchSpy(base.app);
    const controller = new FormalAppController(spy.wrapped, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
    await controller.initialize();
    await controller.dispatchCommand(BUY_BAIT);
    const orig = controller.getState().lastCommand!.envelope!;
    spy.reset();

    const meta = base.app.read.commandMetadata();
    const nakedCurrent: CommandEnvelope = { seq: meta.nextSeq, expectedRevision: meta.revision, command: BUY_BAIT };
    const clonedOrig: CommandEnvelope = JSON.parse(JSON.stringify(orig));
    const rewrappedCurrent: CommandEnvelope = { ...orig, seq: meta.nextSeq, expectedRevision: meta.revision };

    for (const candidate of [nakedCurrent, clonedOrig, rewrappedCurrent]) {
      const res = await controller.dispatchCommandWithEnvelope(candidate);
      assert.equal(res.ok, false);
      if (!res.ok) assert.equal(res.error.code, 'INVALID_ARGUMENT');
    }
    assert.equal(spy.getDispatchCalls(), 0);
    assert.equal(base.app.read.player().gold, '290');
    controller.destroy();
  });

  it('R1-02-06: Saved envelope snapshot is deeply immutable against caller mutation', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    await bundle.controller.dispatchCommand(BUY_BAIT);
    const orig = bundle.controller.getState().lastCommand!.envelope!;

    assert.equal(Object.isFrozen(orig), true);
    assert.equal(Object.isFrozen(orig.command), true);
    assert.throws(() => {
      (orig as { seq: string }).seq = '999';
    }, TypeError);
    assert.throws(() => {
      (orig.command as { quantity: string }).quantity = '5';
    }, TypeError);
    assert.equal(orig.seq, '1');
    assert.equal((orig.command as { quantity: string }).quantity, '1');
    bundle.controller.destroy();
  });

  it('R1-02-07: Cross-controller and cross-application instance retry contexts are rejected with 0 dispatch calls', async () => {
    const b1 = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    const spy1 = countDispatchSpy(b1.app);
    const c1 = new FormalAppController(spy1.wrapped, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
    const c1Sibling = new FormalAppController(spy1.wrapped, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
    await c1.initialize();
    await c1Sibling.initialize();

    await c1.dispatchCommand(BUY_BAIT);
    const c1Env = c1.getState().lastCommand!.envelope!;
    const c1Handle = c1.getState().lastCommand!.retryHandle!;

    const b2 = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    const spy2 = countDispatchSpy(b2.app);
    const c2 = new FormalAppController(spy2.wrapped, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
    await c2.initialize();

    spy1.reset();
    spy2.reset();

    // Sibling controller on SAME app must reject c1's envelope & handle
    const sibEnv = await c1Sibling.dispatchCommandWithEnvelope(c1Env);
    const sibH = await c1Sibling.retryCommand(c1Handle);
    assert.equal(sibEnv.ok, false);
    assert.equal(sibH.ok, false);
    assert.equal(spy1.getDispatchCalls(), 0);

    // Different controller on DIFFERENT app must reject c1's envelope & handle
    const crossEnv = await c2.dispatchCommandWithEnvelope(c1Env);
    const crossH = await c2.retryCommand(c1Handle);
    assert.equal(crossEnv.ok, false);
    assert.equal(crossH.ok, false);
    assert.equal(spy2.getDispatchCalls(), 0);

    c1.destroy();
    c1Sibling.destroy();
    c2.destroy();
  });

  it('R1-02-08 & R1-02-09: Post-publish synchronous listener drift to ERROR or DELETED cancels retry with 0 app.dispatch calls', async () => {
    const base = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    let forcedRunState: RunState | null = null;
    let forcedPersistence: PersistenceView | null = null;
    let forwarded = 0;

    const customApp: ApplicationApi = {
      initialize: () => base.app.initialize(),
      startNewGame: () => base.app.startNewGame(),
      dispatch: async (env) => {
        forwarded += 1;
        return base.app.dispatch(env);
      },
      tick: () => base.app.tick(),
      onHide: () => base.app.onHide(),
      onShow: () => base.app.onShow(),
      subscribe: (fn) => base.app.subscribe(fn),
      recoverSave: (req) => base.app.recoverSave(req),
      requestDelete: () => base.app.requestDelete(),
      confirmDelete: (token) => base.app.confirmDelete(token),
      read: {
        ...base.app.read,
        commandMetadata: () => {
          const m = base.app.read.commandMetadata();
          return forcedRunState ? { ...m, runState: forcedRunState } : m;
        },
        persistence: () => forcedPersistence ?? base.app.read.persistence(),
      },
    };

    const controller = new FormalAppController(customApp, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
    await controller.initialize();
    await controller.dispatchCommand(BUY_BAIT);
    const handle = controller.getState().lastCommand!.retryHandle!;
    forwarded = 0;

    // 1. Sync listener flips runState to ERROR after publishOperationStarted
    let armDrift = true;
    const unsub = controller.subscribe((s) => {
      if (s.commandInFlight && armDrift) {
        armDrift = false;
        forcedRunState = 'ERROR';
      }
    });
    const resErr = await controller.retryCommand(handle);
    assert.equal(resErr.ok, false);
    if (!resErr.ok) assert.equal(resErr.error.code, 'NOT_RUNNING');
    assert.equal(forwarded, 0);
    unsub();

    // 2. Sync listener flips persistence identity to generation 2 after publishOperationStarted
    forcedRunState = null;
    let armGenDrift = true;
    controller.subscribe((s) => {
      if (s.commandInFlight && armGenDrift) {
        armGenDrift = false;
        forcedPersistence = { status: 'READY', identity: { generation: '2', epoch: 'epoch.new' }, revision: '1' };
      }
    });
    const resGen = await controller.retryCommand(handle);
    assert.equal(resGen.ok, false);
    if (!resGen.ok) assert.equal(resGen.error.code, 'STALE_COMMAND');
    assert.equal(forwarded, 0);
    controller.destroy();
  });

  it('R1-02-10: Destroy invalidates retry context and late dispatch response after generation change does not pollute new UI', async () => {
    const base = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await base.app.initialize();

    let resolvePending!: (val: Awaited<ReturnType<ApplicationApi['dispatch']>>) => void;
    let interceptDispatch = false;
    const customApp: ApplicationApi = {
      initialize: () => base.app.initialize(),
      startNewGame: () => base.app.startNewGame(),
      dispatch: (env) => {
        if (interceptDispatch) {
          interceptDispatch = false;
          return new Promise((resolve) => {
            resolvePending = resolve;
          });
        }
        return base.app.dispatch(env);
      },
      tick: () => base.app.tick(),
      onHide: () => base.app.onHide(),
      onShow: () => base.app.onShow(),
      subscribe: (fn) => base.app.subscribe(fn),
      recoverSave: (req) => base.app.recoverSave(req),
      requestDelete: () => base.app.requestDelete(),
      confirmDelete: (token) => base.app.confirmDelete(token),
      read: base.app.read,
    };

    const controller = new FormalAppController(customApp, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
    await controller.initialize();
    await controller.dispatchCommand(BUY_BAIT);
    const handle = controller.getState().lastCommand!.retryHandle!;

    // Start a retry that stays in-flight while underlying save deletes & starts new generation
    interceptDispatch = true;
    const inflightRetry = controller.retryCommand(handle);
    const del = await base.app.requestDelete();
    assert.equal(del.ok, true);
    if (del.ok) await base.app.confirmDelete(del.data.token);
    await base.app.startNewGame();

    resolvePending({
      ok: true,
      data: { changed: true, goldDelta: '-10', fishIds: [], objectIds: ['bait.consumable'], notices: [], revision: '1' },
    });
    await inflightRetry;

    // New generation UI must NOT display old generation's late lastCommand receipt!
    assert.equal(controller.getState().lastCommand, null);
    // And after destroy(), retryHandle is rejected
    controller.destroy();
    const afterDestroy = await controller.retryCommand(handle);
    assert.equal(afterDestroy.ok, false);
    if (!afterDestroy.ok) assert.equal(afterDestroy.error.code, 'NOT_RUNNING');
  });
});

describe('FE-002-R1 P1-03 — Corrupt Marker Drift Direct Reconfirmation (Real BE-008)', () => {
  it('R1-03-01..05: Drift A->B->C updates authoritative preview directly, blocks old confirmations & STANDARD, and completes on manual C', async () => {
    const { config } = buildValidatedDevConfigPack();
    const valid = createPrebuiltDevValidLoad(config);
    const domain = 'dev.r1.corrupt-drift';
    const mk = (token: string, markerChar: string, slotsChar: string): CorruptMarkerRecoveryPreview =>
      createDevCorruptMarkerPreview({
        domain,
        epoch: valid.epoch,
        validRevision: valid.revision,
        token,
        markerSha256: markerChar.repeat(64),
        slotsSnapshotSha256: slotsChar.repeat(64),
      });

    const pA = mk('tok-a', '1', '3');
    const pB = mk('tok-b', '2', '4');
    const pC = mk('tok-c', '5', '6');

    const bundle = createIsolatedDevGameApplication({
      explicitDevAssembly: true,
      storageDomain: domain,
      initialLoad: {
        kind: 'FROZEN',
        reason: 'TX_STATE_CORRUPT',
        confirmedFloor: valid.revision,
        backup: { epoch: valid.epoch, revision: valid.revision },
        corruptMarkerPreview: pA,
      },
    });
    bundle.save.installCorruptMarkerPreview(pA, valid.state as never);

    await bundle.controller.initialize();
    assert.equal(bundle.controller.getState().persistence.status, 'FROZEN');
    assert.equal(bundle.controller.getState().canConfirmCorruptMarker, true);
    assert.equal(bundle.controller.getState().canRecoverStandard, false);
    assert.equal(bundle.controller.getState().corruptMarkerPreview?.confirmation?.token, 'tok-a');

    // Drift A -> B before confirming A
    bundle.save.installCorruptMarkerPreview(pB, valid.state as never);
    if (!pA.canConfirmRecovery) throw new Error('expected A confirmable');
    const driftAB = await bundle.controller.confirmCorruptMarkerRecovery(pA.confirmation);
    assert.equal(driftAB.outcome, 'FAILED');
    if (driftAB.outcome === 'FAILED') assert.equal(driftAB.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');

    // Authoritative BE-008 PersistenceView now has reason='CONCURRENT_RECOVERY_STATE_CHANGED' and preview B!
    const stateAfterB = bundle.controller.getState();
    assert.equal(stateAfterB.persistence.status, 'FROZEN');
    if (stateAfterB.persistence.status === 'FROZEN') {
      assert.equal(stateAfterB.persistence.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');
    }
    assert.equal(stateAfterB.corruptMarkerPreview?.confirmation?.token, 'tok-b');
    assert.equal(stateAfterB.activeReconfirmationPrompt?.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');
    assert.equal(stateAfterB.lastRecovery?.requiresReconfirmation, true);
    assert.equal(stateAfterB.canConfirmCorruptMarker, true);
    assert.equal(stateAfterB.canRecoverStandard, false);

    // STANDARD recovery MUST stay blocked without calling save.recover!
    const recoverCountBeforeStd = bundle.save.recoverCount;
    const blockedStd = await bundle.controller.recoverStandard();
    assert.equal(blockedStd.outcome, 'FAILED');
    assert.equal(bundle.save.recoverCount, recoverCountBeforeStd);

    // Old confirmation A MUST be rejected locally without calling save.recover!
    const recoverCountBeforeOldA = bundle.save.recoverCount;
    const blockedOldA = await bundle.controller.confirmCorruptMarkerRecovery(pA.confirmation);
    assert.equal(blockedOldA.outcome, 'FAILED');
    if (blockedOldA.outcome === 'FAILED') assert.equal(blockedOldA.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');
    assert.equal(bundle.save.recoverCount, recoverCountBeforeOldA);

    // Second drift B -> C while confirming B
    bundle.save.installCorruptMarkerPreview(pC, valid.state as never);
    if (!pB.canConfirmRecovery) throw new Error('expected B confirmable');
    const driftBC = await bundle.controller.confirmCorruptMarkerRecovery(pB.confirmation);
    assert.equal(driftBC.outcome, 'FAILED');
    if (driftBC.outcome === 'FAILED') assert.equal(driftBC.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');

    const stateAfterC = bundle.controller.getState();
    assert.equal(stateAfterC.corruptMarkerPreview?.confirmation?.token, 'tok-c');
    assert.equal(stateAfterC.canConfirmCorruptMarker, true);
    assert.equal(stateAfterC.canRecoverStandard, false);
    assert.equal(stateAfterC.activeReconfirmationPrompt?.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');

    // Manual confirmation of C succeeds and opens READY / RUNNING
    if (!pC.canConfirmRecovery) throw new Error('expected C confirmable');
    const okC = await bundle.controller.confirmCorruptMarkerRecovery(pC.confirmation);
    assert.equal(okC.outcome, 'RECOVERED_VALID');
    assert.equal(bundle.controller.getState().persistence.status, 'READY');
    assert.equal(bundle.controller.getState().runState, 'RUNNING');
    assert.equal(bundle.controller.getState().activeReconfirmationPrompt, null);
    bundle.controller.destroy();
  });

  it('R1-03-06 & R1-03-07: Unconfirmable preview and non-corrupt FROZEN are safely gated', async () => {
    const { config } = buildValidatedDevConfigPack();
    const valid = createPrebuiltDevValidLoad(config);
    const domain = 'dev.r1.corrupt-unconfirmable';
    const pA = createDevCorruptMarkerPreview({
      domain,
      epoch: valid.epoch,
      validRevision: valid.revision,
      token: 'tok-a',
    });
    const pBad = createDevCorruptMarkerPreview({
      domain,
      epoch: valid.epoch,
      validRevision: valid.revision,
      token: 'unused',
      canConfirm: false,
    });

    const bundle = createIsolatedDevGameApplication({
      explicitDevAssembly: true,
      storageDomain: domain,
      initialLoad: {
        kind: 'FROZEN',
        reason: 'TX_STATE_CORRUPT',
        confirmedFloor: valid.revision,
        backup: { epoch: valid.epoch, revision: valid.revision },
        corruptMarkerPreview: pA,
      },
    });
    bundle.save.installCorruptMarkerPreview(pA, valid.state as never);
    await bundle.controller.initialize();

    // Drift to unconfirmable preview
    bundle.save.installCorruptMarkerPreview(pBad, valid.state as never);
    if (!pA.canConfirmRecovery) throw new Error('expected A');
    const res = await bundle.controller.confirmCorruptMarkerRecovery(pA.confirmation);
    assert.equal(res.outcome, 'FAILED');
    assert.equal(bundle.controller.getState().canConfirmCorruptMarker, false);
    assert.equal(bundle.controller.getState().canRecoverStandard, false);
    assert.equal(bundle.controller.getState().activeReconfirmationPrompt, null);
    bundle.controller.destroy();

    // Non-corrupt FROZEN (SAVE_UNCERTAIN) keeps canConfirmCorruptMarker=false and canRecoverStandard=true
    const uncBundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await uncBundle.controller.initialize();
    uncBundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'NON_CORRUPT_FREEZE' });
    await uncBundle.controller.dispatchCommand(BUY_BAIT);
    assert.equal(uncBundle.controller.getState().persistence.status, 'FROZEN');
    assert.equal(uncBundle.controller.getState().canConfirmCorruptMarker, false);
    assert.equal(uncBundle.controller.getState().canRecoverStandard, true);
    const blockedConfirm = await uncBundle.controller.confirmCorruptMarkerRecovery(pA.confirmation);
    assert.equal(blockedConfirm.outcome, 'FAILED');
    if (blockedConfirm.outcome === 'FAILED') assert.equal(blockedConfirm.reason, 'CORRUPT_MARKER_NO_VALID_SAVE');
    uncBundle.controller.destroy();
  });

  it('R1-03-08: Mismatched RecoveryResult preview vs authoritative ReadApi persistence never opens reconfirmation, and destroy invalidates', async () => {
    const { config } = buildValidatedDevConfigPack();
    const valid = createPrebuiltDevValidLoad(config);
    const domain = 'dev.r1.mismatch';
    const pA = createDevCorruptMarkerPreview({ domain, epoch: valid.epoch, validRevision: valid.revision, token: 'tok-a' });
    const pB = createDevCorruptMarkerPreview({ domain, epoch: valid.epoch, validRevision: valid.revision, token: 'tok-b', markerSha256: '2'.repeat(64) });

    let livePersistence: PersistenceView = {
      status: 'FROZEN',
      reason: 'TX_STATE_CORRUPT',
      confirmedFloor: valid.revision,
      corruptMarkerPreview: pA,
    };
    const listeners = new Set<(u: unknown) => void>();
    const fakeApp: ApplicationApi = {
      initialize: async () => ({ ok: true, data: { state: 'ERROR', revision: '0', reportIds: [] } }),
      startNewGame: async () => ({ ok: false, error: { code: 'SAVE_IO', retryable: false } }),
      dispatch: async () => ({ ok: false, error: { code: 'NOT_RUNNING', retryable: false } }),
      tick: async () => ({ ok: false, error: { code: 'NOT_RUNNING', retryable: false } }),
      onHide: async () => ({ ok: true, data: undefined }),
      onShow: async () => ({ ok: true, data: undefined }),
      subscribe: (fn) => {
        listeners.add(fn as (u: unknown) => void);
        return () => listeners.delete(fn as (u: unknown) => void);
      },
      recoverSave: async (): Promise<RecoveryResult> => ({
        outcome: 'FAILED',
        reason: 'CONCURRENT_RECOVERY_STATE_CHANGED',
        corruptMarkerPreview: pB, // returns B while ReadApi.persistence STILL returns A!
      }),
      requestDelete: async () => ({ ok: false, error: { code: 'SAVE_IO', retryable: false } }),
      confirmDelete: async () => ({ ok: false, error: { code: 'SAVE_IO', retryable: false } }),
      read: {
        ...createIsolatedDevGameApplication({ explicitDevAssembly: true }).app.read,
        commandMetadata: () => ({ revision: '0', nextSeq: '1', runState: 'ERROR' as RunState }),
        persistence: () => livePersistence,
      },
    };

    const controller = new FormalAppController(fakeApp, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
    await controller.initialize();
    if (!pA.canConfirmRecovery || !pB.canConfirmRecovery) throw new Error('expected confirmable');

    const res = await controller.confirmCorruptMarkerRecovery(pA.confirmation);
    assert.equal(res.outcome, 'FAILED');
    // Must NOT open reconfirmation prompt for pB because authoritative persistence still holds pA!
    assert.equal(controller.getState().activeReconfirmationPrompt, null);
    assert.equal(controller.getState().lastRecovery?.requiresReconfirmation, false);
    assert.equal(controller.getState().corruptMarkerPreview?.confirmation?.token, 'tok-a');

    // Attempting to confirm pB (unverified by ReadApi) MUST be rejected!
    const rejectB = await controller.confirmCorruptMarkerRecovery(pB.confirmation);
    assert.equal(rejectB.outcome, 'FAILED');
    if (rejectB.outcome === 'FAILED') assert.equal(rejectB.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');

    // After destroy, confirmation fails safely
    controller.destroy();
    const afterDestroy = await controller.confirmCorruptMarkerRecovery(pA.confirmation);
    assert.equal(afterDestroy.outcome, 'CANCELLED_DESTROYED');
  });
});
