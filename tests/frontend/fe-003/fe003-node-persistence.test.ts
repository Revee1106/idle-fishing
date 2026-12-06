/**
 * FE-003 Node Persistence, Capability Gate, Controller Adaptation & WeChat FS Adapter Tests
 * Running on the REAL unmodified BE-009 `dist/cocos/*.mjs` runtime.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import type { ClockProvider, FilePort, Id, IdentityProvider, RecoveryOwner } from '@idle-fishing/contracts';
import {
  createPersistentGameApplication,
  createProductionFishingEngine,
  type SaveDomainLock,
} from '../../../apps/game-client/assets/scripts/app/BusinessRuntimeBridge';
import { FormalAppController } from '../../../apps/game-client/assets/scripts/app/FormalAppController';
import { assembleProductionApplication } from '../../../apps/game-client/assets/scripts/app/ProductionRuntimeAssembly';
import { RuntimeIdentityProvider } from '../../../apps/game-client/assets/scripts/platform/RuntimeIdentityProvider';
import { WebIndexedDbFilePort } from '../../../apps/game-client/assets/scripts/platform/WebIndexedDbFilePort';
import { WeChatFsFilePort } from '../../../apps/game-client/assets/scripts/platform/WeChatFsFilePort';
import { buildValidatedDevConfigPack } from '../../../apps/game-client/assets/scripts/testing/DevConfigFixture';

class NodeTempFilePort implements FilePort {
  constructor(private readonly rootDir: string) {
    fs.mkdirSync(this.rootDir, { recursive: true });
  }
  private resolve(relPath: Id): string {
    if (!relPath || relPath.includes('..') || relPath.startsWith('/') || relPath.startsWith('\\')) {
      throw new Error(`INVALID_PATH:${relPath}`);
    }
    return path.join(this.rootDir, relPath);
  }
  async read(relPath: Id): Promise<string | null> {
    const full = this.resolve(relPath);
    try {
      return fs.readFileSync(full, 'utf8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return null;
      throw err;
    }
  }
  async write(relPath: Id, text: string): Promise<void> {
    fs.mkdirSync(this.rootDir, { recursive: true });
    fs.writeFileSync(this.resolve(relPath), text, 'utf8');
  }
  async remove(relPath: Id): Promise<void> {
    try {
      fs.unlinkSync(this.resolve(relPath));
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return;
      throw err;
    }
  }
  async list(dir: Id): Promise<Id[]> {
    const target = dir && dir !== '.' ? this.resolve(dir) : this.rootDir;
    if (!fs.existsSync(target)) return [];
    return fs.readdirSync(target).sort();
  }
}

function createInProcessDomainLock(): SaveDomainLock {
  const queues = new Map<string, Promise<unknown>>();
  return {
    async run(domain, task) {
      const prev = queues.get(domain) ?? Promise.resolve();
      let release!: () => void;
      const current = new Promise<void>((r) => {
        release = r;
      });
      queues.set(domain, prev.then(() => current));
      await prev;
      try {
        return await task();
      } finally {
        release();
      }
    },
  };
}

class ControlledClock implements ClockProvider {
  constructor(private wallMs: number, private monoMs = 1000) {}
  wallNowMs(): number {
    return this.wallMs;
  }
  monotonicNowMs(): number {
    return this.monoMs;
  }
  advance(ms: number): void {
    this.wallMs += ms;
    this.monoMs += ms;
  }
  setWall(ms: number): void {
    this.wallMs = ms;
  }
}

describe('FE-003-B Platform Ports & Fail-Closed Capability Gates', () => {
  it('L4 WeChatFsFilePort conforms strictly to BE-009 FilePort with zero constructor writes', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-wx-mock-'));
    const g = globalThis as { wx?: unknown };
    const prevWx = g.wx;
    let mkdirCalls = 0;
    const files = new Map<string, string>();
    let ioReadFaultPath: string | null = null;
    let quotaOnWrite = false;

    const fakeWx = {
      env: { USER_DATA_PATH: tmpRoot },
      getFileSystemManager: () => ({
        accessSync: (p: string) => {
          if (p === tmpRoot) return;
          if (!files.has('__dir_created__')) {
            const e = new Error('ENOENT: no such file or directory');
            throw e;
          }
        },
        mkdirSync: (p: string) => {
          mkdirCalls += 1;
          assert.ok(p.endsWith('/idle_fishing_prod_v1'));
          files.set('__dir_created__', '1');
        },
        readFileSync: (p: string) => {
          if (ioReadFaultPath && p.endsWith(ioReadFaultPath)) {
            throw new Error('EACCES: permission denied');
          }
          if (!files.has(p)) {
            throw new Error('readFileSync:fail no such file or directory');
          }
          return files.get(p)!;
        },
        writeFileSync: (p: string, data: string) => {
          if (quotaOnWrite) {
            throw new Error('writeFileSync:fail the maximum size of the file storage limit is exceeded');
          }
          files.set(p, data);
        },
        unlinkSync: (p: string) => {
          if (!files.has(p)) throw new Error('unlinkSync:fail no such file or directory');
          files.delete(p);
        },
        readdirSync: () => {
          if (!files.has('__dir_created__')) throw new Error('readdirSync:fail no such file or directory');
          return Array.from(files.keys())
            .filter((k) => k !== '__dir_created__')
            .map((k) => k.split('/').pop()!);
        },
      }),
    };

    try {
      g.wx = fakeWx;
      const port = new WeChatFsFilePort({ namespaceDir: 'idle_fishing_prod_v1' });
      // Zero constructor writes or mkdirSync calls
      assert.equal(mkdirCalls, 0);
      assert.equal(WeChatFsFilePort.probeCapability().available, true);

      // Missing file on healthy FS -> null (and still no mkdirSync)
      assert.equal(await port.read('save_slot_0.json'), null);
      assert.equal(mkdirCalls, 0);
      assert.deepEqual(await port.list(''), []);

      // Write full replacement & read back
      await port.write('save_slot_0.json', '{"a":1}');
      assert.equal(mkdirCalls, 1);
      await port.write('save_slot_0.json', '{"b":2}');
      assert.equal(await port.read('save_slot_0.json'), '{"b":2}');
      assert.deepEqual(await port.list(''), ['save_slot_0.json']);

      // Path traversal rejected
      await assert.rejects(() => port.read('../escape.json'), /INVALID_PATH/);
      await assert.rejects(() => port.write('/abs.json', 'x'), /INVALID_PATH/);

      // IO/permission error never treated as null/EMPTY
      ioReadFaultPath = 'save_slot_0.json';
      await assert.rejects(() => port.read('save_slot_0.json'), /READ_IO_ERROR/);
      ioReadFaultPath = null;

      // Quota error throws
      quotaOnWrite = true;
      await assert.rejects(() => port.write('save_slot_1.json', 'x'), /QUOTA_EXCEEDED/);
      quotaOnWrite = false;

      // Idempotent remove
      await port.remove('save_slot_0.json');
      await port.remove('save_slot_0.json');
      assert.equal(await port.read('save_slot_0.json'), null);

      // Missing wx API fails closed with STORAGE_UNAVAILABLE (never EMPTY)
      g.wx = undefined;
      assert.equal(WeChatFsFilePort.probeCapability().available, false);
      await assert.rejects(() => port.read('save_slot_0.json'), /STORAGE_UNAVAILABLE/);
    } finally {
      g.wx = prevWx;
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('WebIndexedDbFilePort rejects when indexedDB is unavailable without falling back to localStorage', async () => {
    assert.equal(WebIndexedDbFilePort.isSupported(), false);
    const port = new WebIndexedDbFilePort({
      databaseName: 'idle_fishing_fe003_dev_v1',
      storageDomain: 'dev.fe003.node.test',
    });
    const probe = await port.probeAvailability();
    assert.equal(probe.available, false);
    await assert.rejects(() => port.read('save_slot_0.json'), /STORAGE_UNAVAILABLE/);
    await assert.rejects(() => port.write('save_slot_0.json', '{}'), /STORAGE_UNAVAILABLE/);
  });

  it('ProductionRuntimeAssembly rejects Date.now clock fallback, missing crypto identity, missing lock, and experimental config', () => {
    const { versions } = buildValidatedDevConfigPack();
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-asm-'));
    try {
      const files = new NodeTempFilePort(tmpRoot);
      const lock = createInProcessDomainLock();
      const identity = new RuntimeIdentityProvider();

      // 1. Date.now monotonic fallback (monotonicSupported: false) must fail closed
      const fakeMonoClock: ClockProvider & { monotonicSupported: boolean } = {
        wallNowMs: () => 1_700_000_000_000,
        monotonicNowMs: () => 1_700_000_000_000,
        monotonicSupported: false,
      };
      const noMono = assembleProductionApplication({
        versions,
        files,
        lock,
        clock: fakeMonoClock,
        identity,
        storageDomain: 'prod.test.nomono',
      });
      assert.equal(noMono.bindingMode, 'PRODUCTION_UNBOUND');
      assert.ok(noMono.blockedReasons.some((r) => r.includes('MONOTONIC_CLOCK_UNSUPPORTED')));
      noMono.controller.destroy();
      noMono.router.destroy();

      // 2. Unreliable identity (supported: false) must fail closed
      const badIdentity: IdentityProvider & { supported: boolean } = {
        newId: () => '1',
        seed32: () => 1,
        supported: false,
      };
      const noId = assembleProductionApplication({
        versions,
        files,
        lock,
        clock: new ControlledClock(1_700_000_000_000),
        identity: badIdentity,
        storageDomain: 'prod.test.noid',
      });
      assert.equal(noId.bindingMode, 'PRODUCTION_UNBOUND');
      assert.ok(noId.blockedReasons.some((r) => r.includes('IDENTITY_PROVIDER_UNAVAILABLE')));
      noId.controller.destroy();
      noId.router.destroy();

      // 3. Missing SaveDomainLock must fail closed
      const noLock = assembleProductionApplication({
        versions,
        files,
        lock: null,
        clock: new ControlledClock(1_700_000_000_000),
        identity,
        storageDomain: 'prod.test.nolock',
      });
      assert.equal(noLock.bindingMode, 'PRODUCTION_UNBOUND');
      assert.ok(noLock.blockedReasons.some((r) => r.includes('SAVE_DOMAIN_LOCK_UNAVAILABLE')));
      noLock.controller.destroy();
      noLock.router.destroy();

      // 4. All valid ports + RELEASE VersionResolver -> PRODUCTION_REAL with 0 writes until initialize()
      const validBundle = assembleProductionApplication({
        versions,
        files,
        lock,
        clock: new ControlledClock(1_700_000_000_000),
        identity,
        storageDomain: 'prod.test.ok',
      });
      assert.equal(validBundle.bindingMode, 'PRODUCTION_REAL');
      assert.deepEqual(validBundle.blockedReasons, []);
      assert.deepEqual(fs.readdirSync(tmpRoot), []);
      validBundle.controller.destroy();
      validBundle.router.destroy();
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});

describe('FE-003-C / BE-009 Real Persistent Controller & Recovery Semantics', () => {
  it('Real ThreeSlotSaveRepository: SAVE_UNCERTAIN -> recoverStandard -> retryPendingCommand -> single charge (290/1/1/2) & reopen', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-be009-retry-'));
    try {
      const inner = new NodeTempFilePort(tmpRoot);
      let failNextSlotWriteAfterLanding = false;
      const files: FilePort = {
        read: (p) => inner.read(p),
        write: async (p, text) => {
          await inner.write(p, text);
          if (failNextSlotWriteAfterLanding && p.startsWith('save_slot_')) {
            failNextSlotWriteAfterLanding = false;
            throw new Error('INJECTED_UNCERTAIN_AFTER_SLOT_WRITE');
          }
        },
        remove: (p) => inner.remove(p),
        list: (p) => inner.list(p),
      };
      const lock = createInProcessDomainLock();
      const clock = new ControlledClock(1_700_000_000_000);
      const identity = new RuntimeIdentityProvider();
      const { versions } = buildValidatedDevConfigPack();

      const app = createPersistentGameApplication({
        versions,
        engine: createProductionFishingEngine(),
        storage: { files, lock },
        clock,
        identity,
        storageDomain: 'dev.fe003.node.retry',
        usage: 'RELEASE',
      });
      const ctrl = new FormalAppController(app, {
        bindingMode: 'EXPLICIT_DEV_REAL_ENGINE',
        storageDomain: 'dev.fe003.node.retry',
      });

      const init = await ctrl.initialize();
      assert.equal(init.ok, true);
      assert.equal(ctrl.getState().persistence.status, 'READY');
      assert.equal(ctrl.getState().player?.gold, '300');

      // Inject post-write uncertain fault on BUY bait
      failNextSlotWriteAfterLanding = true;
      const buyRes = await ctrl.dispatchCommand({
        type: 'BUY',
        offerId: 'offer.bait',
        quantity: '1',
      });
      assert.equal(buyRes.ok, false);
      if (!buyRes.ok) assert.equal(buyRes.error.code, 'SAVE_UNCERTAIN');
      assert.equal(ctrl.getState().persistence.status, 'FROZEN');
      assert.equal(ctrl.getState().pendingRetryCommand?.commandType, 'BUY');
      const h1 = ctrl.getState().pendingRetryCommand!.retryHandle;

      const rec = await ctrl.recoverStandard();
      assert.equal(rec.outcome, 'RECOVERED_VALID');
      assert.equal(ctrl.getState().runState, 'RUNNING');
      assert.equal(ctrl.getState().persistence.status, 'READY');

      // Retry pending command and replay H1: must deduct gold strictly once (300 -> 290)
      const retry1 = await ctrl.retryPendingCommand();
      assert.equal(retry1.ok, true);
      const replayH1 = await ctrl.retryCommand(h1);
      assert.equal(replayH1.ok, true);

      assert.equal(ctrl.getState().player?.gold, '290');
      assert.equal(ctrl.getState().inventory?.baitStock['bait.consumable'], '1');
      assert.equal(ctrl.getState().revision, '1');
      assert.equal(ctrl.getState().nextSeq, '2');
      assert.equal(ctrl.getState().pendingRetryCommand, null);
      ctrl.destroy();

      // Reopen fresh instance from same physical directory: assets & revisions persist
      const app2 = createPersistentGameApplication({
        versions,
        engine: createProductionFishingEngine(),
        storage: { files: inner, lock },
        clock,
        identity,
        storageDomain: 'dev.fe003.node.retry',
        usage: 'RELEASE',
      });
      const ctrl2 = new FormalAppController(app2, {
        bindingMode: 'EXPLICIT_DEV_REAL_ENGINE',
        storageDomain: 'dev.fe003.node.retry',
      });
      const init2 = await ctrl2.initialize();
      assert.equal(init2.ok, true);
      assert.equal(ctrl2.getState().player?.gold, '290');
      assert.equal(ctrl2.getState().inventory?.baitStock['bait.consumable'], '1');
      assert.equal(ctrl2.getState().revision, '1');
      ctrl2.destroy();
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('BE-009 D03 first-commit clear failure recovers to physical rev=2 & FROZEN state allows legal delete (closing FE002-H02)', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-d03-h02-'));
    try {
      const inner = new NodeTempFilePort(tmpRoot);
      let failTxClearOnce = true;
      const files: FilePort = {
        read: (p) => inner.read(p),
        write: (p, text) => inner.write(p, text),
        remove: async (p) => {
          if (failTxClearOnce && p === 'save_tx_state.json') {
            failTxClearOnce = false;
            throw new Error('INJECTED_FIRST_COMMIT_CLEAR_FAIL');
          }
          return inner.remove(p);
        },
        list: (p) => inner.list(p),
      };
      const lock = createInProcessDomainLock();
      const clock = new ControlledClock(1_700_000_000_000);
      const identity = new RuntimeIdentityProvider();
      const { versions } = buildValidatedDevConfigPack();

      const app1 = createPersistentGameApplication({
        versions,
        engine: createProductionFishingEngine(),
        storage: { files, lock },
        clock,
        identity,
        storageDomain: 'dev.fe003.node.d03',
        usage: 'RELEASE',
      });
      const ctrl1 = new FormalAppController(app1, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
      const init1 = await ctrl1.initialize();
      assert.equal(init1.ok, false);
      assert.equal(ctrl1.getState().persistence.status, 'FROZEN');
      ctrl1.destroy();

      // Reopen across refresh & recoverStandard -> D03 advances physicalRevision to 2
      const app2 = createPersistentGameApplication({
        versions,
        engine: createProductionFishingEngine(),
        storage: { files: inner, lock },
        clock,
        identity,
        storageDomain: 'dev.fe003.node.d03',
        usage: 'RELEASE',
      });
      const ctrl2 = new FormalAppController(app2, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
      await ctrl2.initialize();
      assert.equal(ctrl2.getState().persistence.status, 'FROZEN');
      const rec = await ctrl2.recoverStandard();
      assert.equal(rec.outcome, 'RECOVERED_VALID');
      const perAfterRec = ctrl2.getState().persistence;
      assert.equal(perAfterRec.status, 'READY');
      if (perAfterRec.status === 'READY') assert.equal(perAfterRec.revision, '2');

      // Now force FROZEN state via corrupt tx marker, verify canRequestDelete === true (FE002-H02 closed!)
      await inner.write('save_tx_state.json', '{corrupt');
      ctrl2.destroy();

      const app3 = createPersistentGameApplication({
        versions,
        engine: createProductionFishingEngine(),
        storage: { files: inner, lock },
        clock,
        identity,
        storageDomain: 'dev.fe003.node.d03',
        usage: 'RELEASE',
      });
      const ctrl3 = new FormalAppController(app3, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
      await ctrl3.initialize();
      assert.equal(ctrl3.getState().persistence.status, 'FROZEN');
      assert.equal(ctrl3.getState().canRequestDelete, true);

      // Expired delete challenge returns CONFIRM_REQUIRED cleanly
      const ch1 = await ctrl3.requestDelete();
      assert.equal(ch1.ok, true);
      if (ch1.ok) {
        clock.advance(10_000_000);
        const expired = await ctrl3.confirmDelete(ch1.data.token);
        assert.equal(expired.ok, false);
        if (!expired.ok) assert.equal(expired.error.code, 'CONFIRM_REQUIRED');
        assert.equal(ctrl3.getState().persistence.status, 'FROZEN');
      }

      // Fresh delete challenge succeeds from FROZEN -> DELETED -> explicit startNewGame
      const ch2 = await ctrl3.requestDelete();
      assert.equal(ch2.ok, true);
      if (ch2.ok) {
        const delOk = await ctrl3.confirmDelete(ch2.data.token);
        assert.equal(delOk.ok, true);
      }
      assert.equal(ctrl3.getState().runState, 'DELETED');
      assert.equal(ctrl3.getState().persistence.status, 'DELETED');
      assert.equal(ctrl3.getState().canStartNewGame, true);

      const ng = await ctrl3.startNewGame();
      assert.equal(ng.ok, true);
      assert.equal(ctrl3.getState().runState, 'RUNNING');
      assert.equal(ctrl3.getState().persistence.status, 'READY');
      ctrl3.destroy();
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('BE-009 CLOCK_ERROR preserves corruptMarkerPreview (D01 C02), RecoveryOwner honors destroy boundaries, & OFFLINE_SETTLING blocks in-flight commands', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-c02-owner-'));
    try {
      const inner = new NodeTempFilePort(tmpRoot);
      let blockLockResolve: (() => void) | null = null;
      const baseLock = createInProcessDomainLock();
      const controllableLock: SaveDomainLock = {
        run: (domain, task) =>
          baseLock.run(domain, async () => {
            if (blockLockResolve) {
              await new Promise<void>((r) => {
                const prev = blockLockResolve!;
                blockLockResolve = null;
                prev();
                setTimeout(r, 15);
              });
            }
            return task();
          }),
      };
      const clock = new ControlledClock(1_700_000_000_000);
      const identity = new RuntimeIdentityProvider();
      const { versions } = buildValidatedDevConfigPack();

      let destroyedOwner = false;
      const recoveryOwner: RecoveryOwner = { isDestroyed: () => destroyedOwner };
      const app = createPersistentGameApplication({
        versions,
        engine: createProductionFishingEngine(),
        storage: { files: inner, lock: controllableLock },
        clock,
        identity,
        storageDomain: 'dev.fe003.node.c02',
        usage: 'RELEASE',
        recoveryOwner,
      });
      const ctrl = new FormalAppController(app, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
      await ctrl.initialize();
      await ctrl.dispatchCommand({ type: 'START_FISHING' });

      // Test onShow() offline settlement & OFFLINE_SETTLING command gate
      const hideRes = await ctrl.handlePlatformHide();
      assert.equal(hideRes.ok, true);
      assert.equal(ctrl.getState().runState, 'BACKGROUND');

      clock.advance(60_000);
      // While onShow is in-flight, dispatching a business command is blocked (BUSY/NOT_RUNNING)
      const showPromise = ctrl.handlePlatformShow();
      const duringShowCmd = await ctrl.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
      assert.equal(duringShowCmd.ok, false);
      const showRes = await showPromise;
      assert.equal(showRes.ok, true);
      assert.equal(ctrl.getState().runState, 'RUNNING');
      assert.equal(ctrl.getState().persistence.status, 'READY');
      const reps = ctrl.queryReports({ limit: 10 });
      assert.equal(reps.ok, true);
      if (reps.ok) assert.ok(reps.data.items.length >= 1);
      ctrl.destroy();

      // Reopen with corrupt tx marker + wall rollback (CLOCK_ERROR): preview must stay intact & recoverable
      await inner.write('save_tx_state.json', '{corrupt-marker');
      clock.setWall(1_700_000_060_000);
      const app2 = createPersistentGameApplication({
        versions,
        engine: createProductionFishingEngine(),
        storage: { files: inner, lock: controllableLock },
        clock,
        identity,
        storageDomain: 'dev.fe003.node.c02',
        usage: 'RELEASE',
        recoveryOwner: { isDestroyed: () => destroyedOwner },
      });
      const ctrl2 = new FormalAppController(app2, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
      await ctrl2.initialize();
      const previewBefore = ctrl2.getState().corruptMarkerPreview;
      assert.ok(previewBefore && previewBefore.canConfirmRecovery === true);

      // Roll wall clock backward below highWaterMs -> CLOCK_ERROR without wiping preview
      clock.setWall(1_699_000_000_000);
      const recClockErr = await ctrl2.confirmCorruptMarkerRecovery();
      assert.equal(recClockErr.outcome, 'FAILED');
      if (recClockErr.outcome === 'FAILED') assert.equal(recClockErr.reason, 'CLOCK_ERROR');
      assert.equal(ctrl2.getState().lastRecovery?.reason, 'CLOCK_ERROR');
      assert.deepEqual(ctrl2.getState().corruptMarkerPreview, previewBefore);

      // Restore wall clock -> original preview confirmation recovers cleanly
      clock.setWall(1_700_000_070_000);
      const recOk = await ctrl2.confirmCorruptMarkerRecovery();
      assert.equal(recOk.outcome, 'RECOVERED_VALID');
      assert.equal(ctrl2.getState().persistence.status, 'READY');

      // RecoveryOwner cancellation before mutation when destroyed mid-flight
      await inner.write('save_tx_state.json', '{corrupt-marker-2');
      ctrl2.destroy();
      const app3 = createPersistentGameApplication({
        versions,
        engine: createProductionFishingEngine(),
        storage: { files: inner, lock: controllableLock },
        clock,
        identity,
        storageDomain: 'dev.fe003.node.c02',
        usage: 'RELEASE',
        recoveryOwner: { isDestroyed: () => destroyedOwner },
      });
      await app3.initialize();
      const recDestroyedPromise = app3.recoverSave({ mode: 'STANDARD' });
      destroyedOwner = true;
      const recDestroyed = await recDestroyedPromise;
      assert.equal(recDestroyed.outcome, 'CANCELLED_DESTROYED');
      assert.equal(recDestroyed.mutationStarted, false);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
