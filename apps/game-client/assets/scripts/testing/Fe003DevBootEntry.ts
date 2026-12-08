/**
 * FE-003-D Isolated BE-009 Persistent Development & Integration Entry Component
 * (attached to Canvas in Fe003Dev.scene).
 *
 * STRICT ISOLATION RULES (DEC-04, DEC-06):
 * - Lives exclusively under `assets/scripts/testing/`.
 * - NEVER included in formal production scenes (`MainGame.scene`) or formal bundles.
 * - Mounts REAL BE-009 `createPersistentGameApplication` + `createProductionFishingEngine()`
 *   backed by REAL `WebIndexedDbFilePort` (`idle_fishing_fe003_dev_v1`) and REAL
 *   `createWebSaveDomainLock(navigator.locks)`.
 * - NEVER contains `DevMemorySaveRepository`, `MockApplicationApi`, or `DevFakeAdCoordinator`.
 * - Uses explicitly isolated `DevConfigFixture` (RELEASE-validated test pack, NOT formal ISS-005).
 */
import { _decorator, Component, resources, SpriteFrame } from 'cc';
import type { ClockProvider, Command, FilePort, Id } from '@idle-fishing/contracts';
import {
  createPersistentGameApplication,
  createProductionFishingEngine,
  createWebSaveDomainLock,
  type SaveDomainLock,
} from '../app/BusinessRuntimeBridge';
import { FormalAppController } from '../app/FormalAppController';
import { ShellRouter, type ShellPageId } from '../app/ShellNavigation';
import { RuntimeClockProvider } from '../platform/RuntimeClockProvider';
import { RuntimeIdentityProvider } from '../platform/RuntimeIdentityProvider';
import { WebIndexedDbFilePort } from '../platform/WebIndexedDbFilePort';
import { MainGameShellView } from '../ui/MainGameShellView';
import { buildValidatedDevConfigPack, DEV_DISPLAY_LABELS } from './DevConfigFixture';
import { registerDisplayLabels } from '../ui/GameTheme';

const { ccclass } = _decorator;

export const FE003_DEV_IDB_NAME = 'idle_fishing_fe003_dev_v1';
export const FE003_DEV_STORAGE_DOMAIN = 'dev.fe003.web.persistent';

type InjectedFaultRule = {
  readonly op: 'read' | 'write' | 'remove' | 'list';
  readonly pathPattern?: string;
  readonly mode: 'THROW' | 'WRITE_THEN_THROW_UNCERTAIN' | 'PAUSE_BEFORE' | 'PAUSE_AFTER';
  readonly message?: string;
};

type PausedOpInfo = {
  readonly op: InjectedFaultRule['op'];
  readonly path: string;
  readonly mode: 'PAUSE_BEFORE' | 'PAUSE_AFTER';
};

function createPassThroughFaultFilePort(inner: FilePort): {
  readonly port: FilePort;
  armFault: (rule: InjectedFaultRule | null) => void;
  waitForPausedOp: () => Promise<PausedOpInfo>;
  resumePausedOp: () => void;
  getPausedOp: () => PausedOpInfo | null;
  getIoCounts: () => { read: number; write: number; remove: number; list: number };
} {
  let nextRule: InjectedFaultRule | null = null;
  let pausedInfo: PausedOpInfo | null = null;
  let pausedResume: (() => void) | null = null;
  let pauseNotifyWaiters: Array<(info: PausedOpInfo) => void> = [];
  const ioCounts = { read: 0, write: 0, remove: 0, list: 0 };

  const matches = (op: InjectedFaultRule['op'], p: string): InjectedFaultRule | null => {
    if (!nextRule || nextRule.op !== op) return null;
    if (nextRule.pathPattern && !p.includes(nextRule.pathPattern)) return null;
    const rule = nextRule;
    nextRule = null;
    return rule;
  };

  const enterPause = (op: InjectedFaultRule['op'], p: string, mode: 'PAUSE_BEFORE' | 'PAUSE_AFTER'): Promise<void> => {
    pausedInfo = { op, path: p, mode };
    const waiters = pauseNotifyWaiters;
    pauseNotifyWaiters = [];
    for (const w of waiters) w(pausedInfo);
    return new Promise<void>((resolve) => {
      pausedResume = resolve;
    });
  };

  return {
    armFault: (rule) => {
      nextRule = rule;
    },
    waitForPausedOp: () => {
      if (pausedInfo) return Promise.resolve(pausedInfo);
      return new Promise<PausedOpInfo>((resolve) => {
        pauseNotifyWaiters.push(resolve);
      });
    },
    resumePausedOp: () => {
      pausedInfo = null;
      const fn = pausedResume;
      pausedResume = null;
      fn?.();
    },
    getPausedOp: () => pausedInfo,
    getIoCounts: () => ({ ...ioCounts }),
    port: {
      read: async (p) => {
        ioCounts.read += 1;
        const rule = matches('read', p);
        if (rule?.mode === 'PAUSE_BEFORE') await enterPause('read', p, 'PAUSE_BEFORE');
        if (rule?.mode === 'THROW') throw new Error(rule.message ?? `INJECTED_READ_FAULT:${p}`);
        const res = await inner.read(p);
        if (rule?.mode === 'PAUSE_AFTER') await enterPause('read', p, 'PAUSE_AFTER');
        return res;
      },
      write: async (p, text) => {
        ioCounts.write += 1;
        const rule = matches('write', p);
        if (rule?.mode === 'PAUSE_BEFORE') await enterPause('write', p, 'PAUSE_BEFORE');
        if (rule?.mode === 'THROW') {
          throw new Error(rule.message ?? `INJECTED_WRITE_FAULT:${p}`);
        }
        await inner.write(p, text);
        if (rule?.mode === 'PAUSE_AFTER') await enterPause('write', p, 'PAUSE_AFTER');
        if (rule?.mode === 'WRITE_THEN_THROW_UNCERTAIN') {
          throw new Error(rule.message ?? `INJECTED_UNCERTAIN_AFTER_WRITE:${p}`);
        }
      },
      remove: async (p) => {
        ioCounts.remove += 1;
        const rule = matches('remove', p);
        if (rule?.mode === 'PAUSE_BEFORE') await enterPause('remove', p, 'PAUSE_BEFORE');
        if (rule?.mode === 'THROW') throw new Error(rule.message ?? `INJECTED_REMOVE_FAULT:${p}`);
        const res = await inner.remove(p);
        if (rule?.mode === 'PAUSE_AFTER') await enterPause('remove', p, 'PAUSE_AFTER');
        return res;
      },
      list: async (p) => {
        ioCounts.list += 1;
        const rule = matches('list', p);
        if (rule?.mode === 'PAUSE_BEFORE') await enterPause('list', p, 'PAUSE_BEFORE');
        if (rule?.mode === 'THROW') throw new Error(rule.message ?? `INJECTED_LIST_FAULT:${p}`);
        const res = await inner.list(p);
        if (rule?.mode === 'PAUSE_AFTER') await enterPause('list', p, 'PAUSE_AFTER');
        return res;
      },
    },
  };
}

function readQueryParams(): URLSearchParams {
  const search = (globalThis as { location?: { search?: string } }).location?.search ?? '';
  return new URLSearchParams(search);
}

@ccclass('Fe003DevBootEntry')
export class Fe003DevBootEntry extends Component {
  private controller: FormalAppController | null = null;
  private router: ShellRouter | null = null;
  private shellView: MainGameShellView | null = null;
  private secondaryControllers: FormalAppController[] = [];
  private destroyedFlag = false;
  private componentDestroyed = false;

  start(): void {
    void this.bootstrap();
  }

  onDestroy(): void {
    this.componentDestroyed = true;
    this.destroyedFlag = true;
    for (const c of this.secondaryControllers) {
      c.destroy();
    }
    this.secondaryControllers = [];
    this.shellView?.dispose();
    this.shellView = null;
    this.controller?.destroy();
    this.controller = null;
    this.router?.destroy();
    this.router = null;
  }

  private loadWhiteFrame(): Promise<SpriteFrame> {
    return new Promise((resolve, reject) => {
      resources.load('textures/white_pixel/spriteFrame', SpriteFrame, (err, asset) => {
        if (err || !asset) reject(err ?? new Error('Missing textures/white_pixel/spriteFrame'));
        else resolve(asset);
      });
    });
  }

  private async bootstrap(): Promise<void> {
    registerDisplayLabels(DEV_DISPLAY_LABELS);
    const whiteFrame = await this.loadWhiteFrame();
    if (this.destroyedFlag || !this.isValid) return;

    const params = readQueryParams();
    const rawDomain = params.get('domain');
    const storageDomain: Id = rawDomain !== null && rawDomain.length > 0 ? rawDomain : FE003_DEV_STORAGE_DOMAIN;
    const autoTick = params.get('autoTick') !== '0';
    const deferInit = params.get('deferInit') === '1';

    const realClock = new RuntimeClockProvider();
    const initialWallOffset = Number(params.get('wallOffsetMs') ?? '0');
    const initialMonoOffset = Number(params.get('monoOffsetMs') ?? '0');
    let wallOffsetMs = Number.isFinite(initialWallOffset) && initialWallOffset > 0 ? Math.trunc(initialWallOffset) : 0;
    let monoOffsetMs = Number.isFinite(initialMonoOffset) && initialMonoOffset > 0 ? Math.trunc(initialMonoOffset) : 0;
    const controllableClock: ClockProvider = {
      wallNowMs: () => Math.max(0, realClock.wallNowMs() + wallOffsetMs),
      monotonicNowMs: () => Math.max(0, realClock.monotonicNowMs() + monoOffsetMs),
    };

    const identity = new RuntimeIdentityProvider();
    const rawFilePort = new WebIndexedDbFilePort({
      databaseName: FE003_DEV_IDB_NAME,
      storageDomain,
    });
    const faultWrapped = createPassThroughFaultFilePort(rawFilePort);
    const lockMgr = (globalThis as { navigator?: { locks?: unknown } }).navigator?.locks;
    const lock: SaveDomainLock | undefined = createWebSaveDomainLock(
      lockMgr as Parameters<typeof createWebSaveDomainLock>[0]
    );

    const { versions } = buildValidatedDevConfigPack();

    const createBoundController = (isPrimary = false) => {
      let ctrl!: FormalAppController;
      const app = createPersistentGameApplication({
        versions,
        engine: createProductionFishingEngine(),
        storage: { files: faultWrapped.port, lock },
        clock: controllableClock,
        identity,
        storageDomain,
        usage: 'RELEASE',
        recoveryOwner: {
          isDestroyed: () =>
            this.componentDestroyed || (isPrimary && this.destroyedFlag) || ctrl.isDestroyed(),
        },
      });
      ctrl = new FormalAppController(app, {
        bindingMode: 'EXPLICIT_DEV_REAL_ENGINE',
        storageDomain,
      });
      return { app, ctrl };
    };

    const primary = createBoundController(true);
    this.controller = primary.ctrl;
    this.router = new ShellRouter();

    const shellView = new MainGameShellView(
      { whiteFrame, badgeFrame: null },
      primary.ctrl,
      this.router,
      {
        tickIntervalMs: 250,
        enableAutoTicker: autoTick,
      }
    );
    this.shellView = shellView;
    this.node.addChild(shellView.node);

    let initResult: Awaited<ReturnType<FormalAppController['initialize']>> | null = null;
    if (!deferInit) {
      initResult = await primary.ctrl.initialize();
      if (this.destroyedFlag || !this.isValid) return;
    }

    (globalThis as Record<string, unknown>).__FE003_DEV_HARNESS__ = {
      ready: true,
      entry: 'Fe003DevBootEntry',
      backendBaseline: 'BE-009',
      databaseName: FE003_DEV_IDB_NAME,
      storageDomain,
      lockAvailable: Boolean(lock),
      getInitResult: () => initResult,
      initialize: async () => {
        initResult = await primary.ctrl.initialize();
        return initResult;
      },
      getSnapshot: () => (this.destroyedFlag ? { destroyed: true } : shellView.getSnapshot()),
      getControllerState: () => primary.ctrl.getState(),
      navigateTo: (route: ShellPageId) => shellView.navigateTo(route),
      dispatchCommand: (cmd: Command) => primary.ctrl.dispatchCommand(cmd),
      retryPendingCommand: () => primary.ctrl.retryPendingCommand(),
      retryCommand: (handle: Parameters<FormalAppController['retryCommand']>[0]) =>
        primary.ctrl.retryCommand(handle),
      recoverStandard: () => primary.ctrl.recoverStandard(),
      confirmCorruptMarkerRecovery: (
        conf?: Parameters<FormalAppController['confirmCorruptMarkerRecovery']>[0]
      ) => primary.ctrl.confirmCorruptMarkerRecovery(conf),
      requestDelete: () => primary.ctrl.requestDelete(),
      confirmDelete: (token: Id) => primary.ctrl.confirmDelete(token),
      startNewGame: () => primary.ctrl.startNewGame(),
      triggerPlatformHide: () => primary.ctrl.handlePlatformHide(),
      triggerPlatformShow: () => primary.ctrl.handlePlatformShow(),
      tickOnce: () => primary.ctrl.tick(),
      confirmDialog: () => shellView.dialog.triggerConfirmForTest(),
      cancelDialog: () => shellView.dialog.triggerCancelForTest(),
      armNextFileFault: (rule: InjectedFaultRule | null) => {
        faultWrapped.armFault(rule);
      },
      waitForPausedFileOp: () => faultWrapped.waitForPausedOp(),
      resumePausedFileOp: () => faultWrapped.resumePausedOp(),
      getPausedFileOp: () => faultWrapped.getPausedOp(),
      getFileIoCounts: () => faultWrapped.getIoCounts(),
      isComponentAlive: () => !this.componentDestroyed && this.isValid,
      isPrimaryControllerDestroyed: () => primary.ctrl.isDestroyed(),
      destroyPrimaryControllerOnly: () => {
        primary.ctrl.destroy();
      },
      subscribePrimary: (listener: (state: ReturnType<FormalAppController['getState']>) => void) =>
        primary.ctrl.subscribe(listener),
      setClockOffsets: (wallMs: number, monoMs: number) => {
        wallOffsetMs = wallMs;
        monoOffsetMs = monoMs;
      },
      inspectDomainFiles: async () => {
        const names = await rawFilePort.list('');
        const entries: Record<string, string | null> = {};
        for (const n of names) {
          entries[n] = await rawFilePort.read(n);
        }
        return entries;
      },
      writeRawDomainFile: (relPath: Id, text: string) => rawFilePort.write(relPath, text),
      removeRawDomainFile: (relPath: Id) => rawFilePort.remove(relPath),
      createSecondaryInstance: async () => {
        const sec = createBoundController(false);
        this.secondaryControllers.push(sec.ctrl);
        const secInit = await sec.ctrl.initialize();
        return {
          init: secInit,
          getState: () => sec.ctrl.getState(),
          subscribe: (listener: (state: ReturnType<FormalAppController['getState']>) => void) =>
            sec.ctrl.subscribe(listener),
          dispatchCommand: (cmd: Command) => sec.ctrl.dispatchCommand(cmd),
          recoverStandard: () => sec.ctrl.recoverStandard(),
          confirmCorruptMarkerRecovery: (
            conf?: Parameters<FormalAppController['confirmCorruptMarkerRecovery']>[0]
          ) => sec.ctrl.confirmCorruptMarkerRecovery(conf),
          destroy: () => sec.ctrl.destroy(),
        };
      },
      destroyPrimaryEntry: () => {
        this.destroyedFlag = true;
        primary.ctrl.destroy();
        shellView.dispose();
      },
    };
  }
}
