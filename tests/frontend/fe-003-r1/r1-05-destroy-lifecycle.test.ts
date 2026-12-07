/**
 * FE-003-R1-05 Comprehensive Destroy Lifecycle Verification on Real BE-009 Runtime.
 *
 * Covers all 8 required destroy timing sequences:
 * 1. Destroy during initialize() BEFORE backend app.initialize() is invoked (0 backend calls, 0 disk changes).
 * 2. Destroy during initialize() AFTER backend app.initialize() entered (safe backend completion, no UI/controller reactivation).
 * 3. Destroy while recoverSave() is waiting for formal SaveDomainLock (CANCELLED_DESTROYED, 0 disk diff, 0 write/remove calls).
 * 4. Destroy during recoverSave() AFTER scan and BEFORE first persistent mutation (CANCELLED_DESTROYED, 0 disk diff).
 * 5. Destroy during recoverSave() AFTER first persistent mutation started (COMPLETED_AFTER_DESTROY, safe disk recovery, 0 late notifications).
 * 6. Destroy during normal commit() after entering backend dispatch (safe backend commit finish, 0 late notifications/UI renders).
 * 7. Late ApplicationUpdate / view notifications after destroy() never reactivate old controller or render old UI.
 * 8. Fresh instance takeover in the same storageDomain cleanly reads/recovers persisted state.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import type {
  ApplicationApi,
  ApplicationUpdate,
  ClockProvider,
  FilePort,
  Id,
  RecoveryOwner,
} from '@idle-fishing/contracts';
import {
  createPersistentGameApplication,
  createProductionFishingEngine,
  type SaveDomainLock,
} from '../../../apps/game-client/assets/scripts/app/BusinessRuntimeBridge';
import { FormalAppController } from '../../../apps/game-client/assets/scripts/app/FormalAppController';
import { assembleProductionApplication } from '../../../apps/game-client/assets/scripts/app/ProductionRuntimeAssembly';
import { buildValidatedDevConfigPack } from '../../../apps/game-client/assets/scripts/testing/DevConfigFixture';
import { RuntimeIdentityProvider } from '../../../apps/game-client/assets/scripts/platform/RuntimeIdentityProvider';

class SnapshotTrackedFilePort implements FilePort {
  writeCalls = 0;
  removeCalls = 0;
  readHook: ((relPath: Id) => Promise<void> | void) | null = null;
  writeHook: ((relPath: Id, text: string) => Promise<void> | void) | null = null;

  constructor(private readonly rootDir: string) {
    fs.mkdirSync(this.rootDir, { recursive: true });
  }

  snapshot(): Record<string, string> {
    const out: Record<string, string> = {};
    if (!fs.existsSync(this.rootDir)) return out;
    for (const name of fs.readdirSync(this.rootDir).sort()) {
      const full = path.join(this.rootDir, name);
      if (fs.statSync(full).isFile()) {
        out[name] = fs.readFileSync(full, 'utf8');
      }
    }
    return out;
  }

  resetOpCounts(): void {
    this.writeCalls = 0;
    this.removeCalls = 0;
  }

  async read(relPath: Id): Promise<string | null> {
    if (this.readHook) await this.readHook(relPath);
    const full = path.join(this.rootDir, relPath);
    try {
      return fs.readFileSync(full, 'utf8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return null;
      throw err;
    }
  }

  async write(relPath: Id, text: string): Promise<void> {
    this.writeCalls += 1;
    if (this.writeHook) await this.writeHook(relPath, text);
    fs.mkdirSync(this.rootDir, { recursive: true });
    fs.writeFileSync(path.join(this.rootDir, relPath), text, 'utf8');
  }

  async remove(relPath: Id): Promise<void> {
    this.removeCalls += 1;
    try {
      fs.unlinkSync(path.join(this.rootDir, relPath));
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return;
      throw err;
    }
  }

  async list(): Promise<Id[]> {
    if (!fs.existsSync(this.rootDir)) return [];
    return fs.readdirSync(this.rootDir).sort();
  }
}

function createGateableLock(): {
  lock: SaveDomainLock;
  holdLock: (domain?: string) => Promise<() => Promise<void>>;
} {
  const queues = new Map<string, Promise<unknown>>();
  const lock: SaveDomainLock = {
    async run(domain, task) {
      const prev = queues.get(domain) ?? Promise.resolve();
      let release!: () => void;
      const cur = new Promise<void>((r) => {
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
  const holdLock = async (domain = 'dev.fe003.r1.lifecycle') => {
    let releaseHold!: () => void;
    let markEntered!: () => void;
    const entered = new Promise<void>((r) => {
      markEntered = r;
    });
    const holdDone = lock.run(
      domain,
      () =>
        new Promise<void>((resolve) => {
          releaseHold = resolve;
          markEntered();
        })
    );
    await entered;
    return async () => {
      releaseHold();
      await holdDone;
    };
  };
  return { lock, holdLock };
}

function makeClock(start = 1_700_000_000_000): ClockProvider {
  let now = start;
  return {
    wallNowMs: () => now,
    monotonicNowMs: () => now - start + 1000,
  };
}

describe('FE-003-R1-05 Destroy Lifecycle Timing & Snapshot Verification', () => {
  it('1 & 2: Destroy during initialize() before backend call vs after backend call', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-r1-05-init-'));
    try {
      const { versions } = buildValidatedDevConfigPack();
      const identity = new RuntimeIdentityProvider();
      const clock = makeClock();
      const domain = 'dev.fe003.r1.init';

      // Case 1: Destroy synchronously during publishOperationStarted('INIT') BEFORE app.initialize()
      const files1 = new SnapshotTrackedFilePort(path.join(tmpRoot, 'c1'));
      const { lock: lock1 } = createGateableLock();
      let app1Destroyed = false;
      const app1 = createPersistentGameApplication({
        versions,
        engine: createProductionFishingEngine(),
        storage: { files: files1, lock: lock1 },
        clock,
        identity,
        storageDomain: domain,
        usage: 'RELEASE',
        recoveryOwner: { isDestroyed: () => app1Destroyed },
      });
      let backendInitCalls = 0;
      const spyApp1: ApplicationApi = {
        read: app1.read,
        initialize: () => {
          backendInitCalls += 1;
          return app1.initialize();
        },
        startNewGame: () => app1.startNewGame(),
        dispatch: (env) => app1.dispatch(env),
        tick: () => app1.tick(),
        onHide: () => app1.onHide(),
        onShow: () => app1.onShow(),
        subscribe: (fn) => app1.subscribe(fn),
        recoverSave: (opts) => app1.recoverSave(opts),
        requestDelete: () => app1.requestDelete(),
        confirmDelete: (t) => app1.confirmDelete(t),
      };
      const ctrl1 = new FormalAppController(spyApp1, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE', storageDomain: domain });
      const snapBefore1 = files1.snapshot();
      let viewUpdates1 = 0;
      ctrl1.subscribe((st) => {
        viewUpdates1 += 1;
        if (st.initInFlight) {
          app1Destroyed = true;
          ctrl1.destroy();
        }
      });
      const res1 = await ctrl1.initialize();
      assert.equal(res1.ok, false);
      if (!res1.ok) assert.equal(res1.error.detail, 'SHELL_DESTROYED');
      assert.equal(backendInitCalls, 0);
      assert.equal(files1.writeCalls, 0);
      assert.deepEqual(files1.snapshot(), snapBefore1);
      assert.equal(viewUpdates1, 1);

      // Case 2: Destroy AFTER app.initialize() entered backend transaction
      const files2 = new SnapshotTrackedFilePort(path.join(tmpRoot, 'c2'));
      const { lock: lock2 } = createGateableLock();
      const app2 = createPersistentGameApplication({
        versions,
        engine: createProductionFishingEngine(),
        storage: { files: files2, lock: lock2 },
        clock,
        identity,
        storageDomain: domain,
        usage: 'RELEASE',
      });
      const ctrl2 = new FormalAppController(app2, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE', storageDomain: domain });
      let releaseWriteWait!: () => void;
      let reachedBackendWrite!: () => void;
      const backendWriteEntered = new Promise<void>((r) => {
        reachedBackendWrite = r;
      });
      files2.writeHook = async (rel) => {
        if (rel === 'save_slot_0.json') {
          reachedBackendWrite();
          await new Promise<void>((r) => {
            releaseWriteWait = r;
          });
        }
      };
      let lateViewUpdates2 = 0;
      ctrl2.subscribe(() => {
        if (ctrl2.isDestroyed()) lateViewUpdates2 += 1;
      });

      const initPromise2 = ctrl2.initialize();
      await backendWriteEntered;
      // Destroy while BE-009 initialize() is mid-write (RecoveryOwner does NOT cancel initialize)
      ctrl2.destroy();
      releaseWriteWait();
      const res2 = await initPromise2;
      assert.equal(res2.ok, false);
      if (!res2.ok) assert.equal(res2.error.detail, 'SHELL_DESTROYED');
      assert.equal(ctrl2.getState().destroyed, true);
      assert.equal(lateViewUpdates2, 0);
      // Verify backend completed initial commit cleanly on disk and fresh instance takes over!
      const snap2 = files2.snapshot();
      assert.ok('save_generation.json' in snap2 && 'save_slot_0.json' in snap2 && 'save_history_meta.json' in snap2);
      assert.equal('save_tx_state.json' in snap2, false);

      files2.writeHook = null;
      const takeoverApp = createPersistentGameApplication({
        versions,
        engine: createProductionFishingEngine(),
        storage: { files: files2, lock: lock2 },
        clock,
        identity,
        storageDomain: domain,
        usage: 'RELEASE',
      });
      const takeoverCtrl = new FormalAppController(takeoverApp, {
        bindingMode: 'EXPLICIT_DEV_REAL_ENGINE',
        storageDomain: domain,
      });
      const tkInit = await takeoverCtrl.initialize();
      assert.equal(tkInit.ok, true);
      assert.equal(takeoverCtrl.getState().player?.gold, '300');
      takeoverCtrl.destroy();
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('3, 4 & 5: recoverSave destroy while waiting for lock, before first mutation, and after first mutation (with disk snapshots)', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-r1-05-rec-'));
    try {
      const { versions } = buildValidatedDevConfigPack();
      const identity = new RuntimeIdentityProvider();
      const clock = makeClock();
      const domain = 'dev.fe003.r1.lifecycle';

      const setupFrozenDir = async (sub: string) => {
        const files = new SnapshotTrackedFilePort(path.join(tmpRoot, sub));
        const { lock, holdLock } = createGateableLock();
        const seedApp = createPersistentGameApplication({
          versions,
          engine: createProductionFishingEngine(),
          storage: { files, lock },
          clock,
          identity,
          storageDomain: domain,
          usage: 'RELEASE',
        });
        await seedApp.initialize();
        // Inject a pending transaction state (pre-slot fail) to leave domain FROZEN (PENDING_RECOVERY_REQUIRED)
        files.writeHook = async (rel) => {
          if (rel.startsWith('save_slot_')) throw new Error('INJECTED_PRE_SLOT_FAIL');
        };
        const buyRes = await seedApp.dispatch({
          seq: '1',
          expectedRevision: '0',
          command: { type: 'BUY', offerId: 'offer.bait', quantity: '1' },
        });
        assert.equal(buyRes.ok, false);
        files.writeHook = null;
        files.resetOpCounts();
        return { files, lock, holdLock };
      };

      // Case 3: Destroy while recoverSave is waiting for formal SaveDomainLock
      {
        const { files, lock, holdLock } = await setupFrozenDir('wait-lock');
        let destroyed = false;
        const app = createPersistentGameApplication({
          versions,
          engine: createProductionFishingEngine(),
          storage: { files, lock },
          clock,
          identity,
          storageDomain: domain,
          usage: 'RELEASE',
          recoveryOwner: { isDestroyed: () => destroyed },
        });
        const ctrl = new FormalAppController(app, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE', storageDomain: domain });
        await ctrl.initialize();
        assert.equal(ctrl.getState().persistence.status, 'FROZEN');

        const snapBefore = files.snapshot();
        files.resetOpCounts();

        const releaseHeldLock = await holdLock(domain);
        const recPromise = ctrl.recoverStandard();
        destroyed = true;
        ctrl.destroy();
        await releaseHeldLock();

        const recRes = await recPromise;
        assert.equal(recRes.outcome, 'CANCELLED_DESTROYED');
        assert.equal(recRes.mutationStarted, false);
        assert.equal(files.writeCalls, 0);
        assert.equal(files.removeCalls, 0);
        assert.deepEqual(files.snapshot(), snapBefore);
      }

      // Case 4: Destroy after scan completes, BEFORE first persistent mutation
      {
        const { files, lock } = await setupFrozenDir('before-mutation');
        let destroyed = false;
        const app = createPersistentGameApplication({
          versions,
          engine: createProductionFishingEngine(),
          storage: { files, lock },
          clock,
          identity,
          storageDomain: domain,
          usage: 'RELEASE',
          recoveryOwner: { isDestroyed: () => destroyed },
        });
        const ctrl = new FormalAppController(app, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE', storageDomain: domain });
        await ctrl.initialize();

        const snapBefore = files.snapshot();
        files.resetOpCounts();
        let readsInRecover = 0;
        files.readHook = () => {
          readsInRecover += 1;
          // scan() reads generation, history, tx, slot0, slot1, slot2 (6 reads). Trigger destroy on the last slot read before mutate().
          if (readsInRecover === 6) {
            destroyed = true;
          }
        };
        const recRes = await ctrl.recoverStandard();
        ctrl.destroy();
        assert.equal(recRes.outcome, 'CANCELLED_DESTROYED');
        assert.equal(recRes.mutationStarted, false);
        assert.equal(files.writeCalls, 0);
        assert.equal(files.removeCalls, 0);
        assert.deepEqual(files.snapshot(), snapBefore);
      }

      // Case 4B (FE-003-R2 NEW-03): Real formal assembly RecoveryOwner binding + real ctrl.destroy()
      // invoked after scan completes and BEFORE first persistent mutation
      {
        const { files, lock } = await setupFrozenDir('before-mutation-real-controller');
        let bundle!: ReturnType<typeof assembleProductionApplication>;
        bundle = assembleProductionApplication({
          versions,
          files,
          lock,
          clock,
          identity,
          storageDomain: domain,
          recoveryOwner: { isDestroyed: () => bundle.controller.isDestroyed() },
        });
        assert.equal(bundle.bindingMode, 'PRODUCTION_REAL');
        const ctrl = bundle.controller;
        await ctrl.initialize();
        assert.equal(ctrl.getState().persistence.status, 'FROZEN');

        let subscriberCallsAfterDestroy = 0;
        let uiRenderCallsAfterDestroy = 0;
        let uiMounted = true;
        ctrl.subscribe((st) => {
          if (ctrl.isDestroyed() || !uiMounted) {
            subscriberCallsAfterDestroy += 1;
            uiRenderCallsAfterDestroy += 1;
          }
          assert.equal(st.destroyed, false);
        });

        const snapBefore = files.snapshot();
        files.resetOpCounts();
        let readsInRecover = 0;
        files.readHook = () => {
          readsInRecover += 1;
          // scan() reads generation, history, tx, slot0, slot1, slot2 (6 reads).
          // Call REAL controller destroy() right before BE-009 enters mutate().
          if (readsInRecover === 6) {
            uiMounted = false;
            ctrl.destroy();
          }
        };

        const recRes = await ctrl.recoverStandard();
        assert.equal(recRes.outcome, 'CANCELLED_DESTROYED');
        assert.equal(recRes.mutationStarted, false);
        assert.equal(ctrl.isDestroyed(), true);
        assert.equal(ctrl.getState().destroyed, true);
        assert.equal(files.writeCalls, 0);
        assert.equal(files.removeCalls, 0);
        assert.deepEqual(files.snapshot(), snapBefore);
        assert.equal(subscriberCallsAfterDestroy, 0);
        assert.equal(uiRenderCallsAfterDestroy, 0);

        // Fresh formal instance in the same storageDomain cleanly recovers & takes over
        files.readHook = null;
        let freshBundle!: ReturnType<typeof assembleProductionApplication>;
        freshBundle = assembleProductionApplication({
          versions,
          files,
          lock,
          clock,
          identity,
          storageDomain: domain,
          recoveryOwner: { isDestroyed: () => freshBundle.controller.isDestroyed() },
        });
        assert.equal(freshBundle.bindingMode, 'PRODUCTION_REAL');
        const initFresh = await freshBundle.controller.initialize();
        assert.equal(initFresh.ok, true);
        assert.equal(freshBundle.controller.getState().persistence.status, 'FROZEN');
        const recFresh = await freshBundle.controller.recoverStandard();
        assert.equal(recFresh.outcome, 'RECOVERED_VALID');
        if (recFresh.outcome === 'RECOVERED_VALID') {
          assert.equal(recFresh.save.kind, 'VALID');
        }
        assert.equal(freshBundle.controller.getState().persistence.status, 'READY');
        assert.equal(freshBundle.controller.getState().player?.gold, '300');
        const postTakeoverBuy = await freshBundle.controller.dispatchCommand({
          type: 'BUY',
          offerId: 'offer.bait',
          quantity: '1',
        });
        assert.equal(postTakeoverBuy.ok, true);
        assert.equal(freshBundle.controller.getState().player?.gold, '290');
        freshBundle.controller.destroy();
      }

      // Case 5: Destroy AFTER first persistent mutation started -> COMPLETED_AFTER_DESTROY + clean disk recovery + 0 late notifications
      {
        const { files, lock } = await setupFrozenDir('after-mutation');
        let destroyed = false;
        const app = createPersistentGameApplication({
          versions,
          engine: createProductionFishingEngine(),
          storage: { files, lock },
          clock,
          identity,
          storageDomain: domain,
          usage: 'RELEASE',
          recoveryOwner: { isDestroyed: () => destroyed },
        });
        const ctrl = new FormalAppController(app, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE', storageDomain: domain });
        await ctrl.initialize();

        let postDestroySubscriberNotifications = 0;
        ctrl.subscribe(() => {
          if (ctrl.isDestroyed()) postDestroySubscriberNotifications += 1;
        });

        files.resetOpCounts();
        files.writeHook = (rel) => {
          // mutate() ran synchronously right before writeMetadata('save_tx_state.json')!
          if (rel === 'save_tx_state.json') {
            destroyed = true;
            ctrl.destroy();
          }
        };
        const recRes = await ctrl.recoverStandard();
        assert.equal(recRes.outcome, 'COMPLETED_AFTER_DESTROY');
        if (recRes.outcome === 'COMPLETED_AFTER_DESTROY') {
          assert.equal(recRes.mutationStarted, true);
          assert.equal(recRes.result.kind, 'VALID');
        }
        assert.equal(postDestroySubscriberNotifications, 0);
        assert.ok(files.writeCalls >= 1);
        const snapAfter = files.snapshot();
        assert.equal('save_tx_state.json' in snapAfter, false);

        // New instance takes over cleanly in same domain
        files.writeHook = null;
        const appNext = createPersistentGameApplication({
          versions,
          engine: createProductionFishingEngine(),
          storage: { files, lock },
          clock,
          identity,
          storageDomain: domain,
          usage: 'RELEASE',
        });
        const ctrlNext = new FormalAppController(appNext, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE', storageDomain: domain });
        const initNext = await ctrlNext.initialize();
        assert.equal(initNext.ok, true);
        assert.equal(ctrlNext.getState().persistence.status, 'READY');
        assert.equal(ctrlNext.getState().player?.gold, '300');
        ctrlNext.destroy();
      }
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('6, 7 & 8: Destroy after normal commit enters backend, late notifications/UI renders blocked, and same-domain new instance takes over', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-r1-05-cmd-'));
    try {
      const { versions } = buildValidatedDevConfigPack();
      const identity = new RuntimeIdentityProvider();
      const clock = makeClock();
      const domain = 'dev.fe003.r1.cmd';
      const files = new SnapshotTrackedFilePort(tmpRoot);
      const { lock } = createGateableLock();

      let appDestroyed = false;
      const app = createPersistentGameApplication({
        versions,
        engine: createProductionFishingEngine(),
        storage: { files, lock },
        clock,
        identity,
        storageDomain: domain,
        usage: 'RELEASE',
        recoveryOwner: { isDestroyed: () => appDestroyed },
      });

      // Wrap subscribe so we can inject a late ApplicationUpdate even after controller unsubscribes to test controller guard
      let capturedListener: ((u: ApplicationUpdate) => void) | null = null;
      const wrappedApp: ApplicationApi = {
        read: app.read,
        initialize: () => app.initialize(),
        startNewGame: () => app.startNewGame(),
        dispatch: (env) => app.dispatch(env),
        tick: () => app.tick(),
        onHide: () => app.onHide(),
        onShow: () => app.onShow(),
        subscribe: (fn: (u: ApplicationUpdate) => void) => {
          capturedListener = fn;
          return app.subscribe(fn);
        },
        recoverSave: (opts) => app.recoverSave(opts),
        requestDelete: () => app.requestDelete(),
        confirmDelete: (t) => app.confirmDelete(t),
      };

      const ctrl = new FormalAppController(wrappedApp, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE', storageDomain: domain });
      await ctrl.initialize();

      let uiRenderCallsAfterDestroy = 0;
      let uiActive = true;
      ctrl.subscribe(() => {
        if (!uiActive || ctrl.isDestroyed()) {
          uiRenderCallsAfterDestroy += 1;
        }
      });

      let pauseCommitResolve!: () => void;
      let commitSlotReached!: () => void;
      const slotWait = new Promise<void>((r) => {
        commitSlotReached = r;
      });
      files.writeHook = async (rel) => {
        if (rel.startsWith('save_slot_')) {
          commitSlotReached();
          await new Promise<void>((r) => {
            pauseCommitResolve = r;
          });
        }
      };

      const buyPromise = ctrl.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
      await slotWait;

      // Destroy controller while normal commit() is already inside ThreeSlotSaveRepository
      uiActive = false;
      appDestroyed = true;
      ctrl.destroy();
      pauseCommitResolve();

      const buyRes = await buyPromise;
      assert.equal(buyRes.ok, false);
      if (!buyRes.ok) assert.equal(buyRes.error.detail, 'SHELL_DESTROYED');
      assert.equal(ctrl.getState().destroyed, true);
      assert.equal(uiRenderCallsAfterDestroy, 0);

      // Inject late update & attempt new business operations on destroyed controller -> 0 reactivation, 0 writes
      const snapAfterCommit = files.snapshot();
      files.resetOpCounts();
      const lateListener = capturedListener as ((u: ApplicationUpdate) => void) | null;
      lateListener?.({
        runState: 'RUNNING',
        revision: '99',
        persistence: { status: 'READY', identity: { generation: '1', epoch: 'fake' }, revision: '99' },
        reasons: ['STATE_CHANGED'],
        notices: [],
      });
      assert.equal(uiRenderCallsAfterDestroy, 0);
      assert.equal((await ctrl.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' })).ok, false);
      assert.equal((await ctrl.recoverStandard()).outcome, 'CANCELLED_DESTROYED');
      assert.equal((await ctrl.startNewGame()).ok, false);
      assert.equal(files.writeCalls, 0);
      assert.deepEqual(files.snapshot(), snapAfterCommit);

      // New instance in the same storage domain sees the cleanly completed commit (gold=290, bait=1)
      files.writeHook = null;
      const app2 = createPersistentGameApplication({
        versions,
        engine: createProductionFishingEngine(),
        storage: { files, lock },
        clock,
        identity,
        storageDomain: domain,
        usage: 'RELEASE',
      });
      const ctrl2 = new FormalAppController(app2, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE', storageDomain: domain });
      const init2 = await ctrl2.initialize();
      assert.equal(init2.ok, true);
      assert.equal(ctrl2.getState().persistence.status, 'READY');
      assert.equal(ctrl2.getState().player?.gold, '290');
      assert.equal(ctrl2.getState().inventory?.baitStock['bait.consumable'], '1');
      ctrl2.destroy();
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
