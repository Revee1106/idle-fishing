/**
 * IF-WX-PLAYABLE-V1 WeChat DevTools first-catch development entry.
 *
 * Mounted (via the staged Fe003Dev.scene copy) on the existing Canvas boot component slot;
 * only the boot component binding is replaced — no node/layout/visual/interaction changes.
 *
 * Uses:
 * - REAL frozen BE-009 createPersistentGameApplication + createProductionFishingEngine
 * - Existing RELEASE-validated DevConfigFixture (ISS-005 formal content stays unbound)
 * - Existing FormalAppController + MainGameShellView UI
 * - Session-private in-memory FilePort + shared serial SessionLock
 * - SessionIdentity (unique session domain/IDs, normal random seed)
 * - SessionClock (real elapsed-time unit cross-check + monotonic guard, fails closed)
 *
 * Deliberately ABSENT: Web test entry, fault injection, clock offsets/controls, raw file
 * access, mock API, fake ads, settlement simulation, forced catches, fixed seeds, and any
 * access to wx storage/files or legacy/formal save domains.
 */
import { _decorator, Component, resources, SpriteFrame } from 'cc';
import type { Id } from '@idle-fishing/contracts';
import {
  createPersistentGameApplication,
  createProductionFishingEngine,
} from '../assets/scripts/app/BusinessRuntimeBridge';
import { FormalAppController } from '../assets/scripts/app/FormalAppController';
import { ShellRouter } from '../assets/scripts/app/ShellNavigation';
import { detectRuntimeEnv } from '../assets/scripts/platform/PlatformTypes';
import { MainGameShellView } from '../assets/scripts/ui/MainGameShellView';
import { registerDisplayLabels } from '../assets/scripts/ui/GameTheme';
import { buildValidatedDevConfigPack, DEV_DISPLAY_LABELS } from '../assets/scripts/testing/DevConfigFixture';
import { SessionClock } from './SessionClock';
import { SessionFilePort } from './SessionFilePort';
import { SessionIdentity } from './SessionIdentity';
import { SessionLock } from './SessionLock';

const { ccclass } = _decorator;

export const WX_V1_DEV_ENTRY_NAME = 'WxV1DevBootEntry';
export const WX_V1_DEV_BINDING_MODE = 'EXPLICIT_DEV_REAL_ENGINE';

interface JournalEntry {
  readonly atWallMs: number;
  readonly revision: string;
  readonly runState: string;
  readonly persistenceStatus: string;
  readonly phase: string | null;
  readonly fishingEnabled: boolean;
  readonly progress: number | null;
  readonly level: string | null;
  readonly xpInLevel: string | null;
  readonly nextXp: string | null;
  readonly gold: string | null;
  readonly baitStock: Record<string, string>;
  readonly warehouseCount: number | null;
  readonly warehouseCapacity: number | null;
  readonly fishCount: number | null;
  readonly successes: string | null;
}

function deepJsonCopy<T>(value: T): T | null {
  try {
    return JSON.parse(JSON.stringify(value)) as T;
  } catch {
    return null;
  }
}

@ccclass('WxV1DevBootEntry')
export class WxV1DevBootEntry extends Component {
  private controller: FormalAppController | null = null;
  private router: ShellRouter | null = null;
  private shellView: MainGameShellView | null = null;
  private filePort: SessionFilePort | null = null;
  private lock: SessionLock | null = null;
  private clock: SessionClock | null = null;
  private identity: SessionIdentity | null = null;
  private destroyedFlag = false;
  private componentDestroyed = false;
  private bootState = 'STARTING';
  private initResult: unknown = null;
  private unsubscribeState: (() => void) | null = null;
  private journal: JournalEntry[] = [];
  private lastJournalKey = '';
  private runtimeHost = 'UNKNOWN';

  start(): void {
    void this.bootstrap();
  }

  onDestroy(): void {
    this.componentDestroyed = true;
    this.destroyedFlag = true;
    this.bootState = 'DESTROYED';
    const g = globalThis as Record<string, unknown>;
    if (g.__WX_V1_DEV_STATUS__) {
      delete g.__WX_V1_DEV_STATUS__;
    }
    this.unsubscribeState?.();
    this.unsubscribeState = null;
    this.shellView?.dispose();
    this.shellView = null;
    this.controller?.destroy();
    this.controller = null;
    this.router?.destroy();
    this.router = null;
    this.lock?.dispose();
    this.lock = null;
    this.filePort?.dispose();
    this.filePort = null;
    this.clock = null;
    this.identity = null;
    this.journal = [];
  }

  private loadWhiteFrame(): Promise<SpriteFrame> {
    return new Promise((resolve, reject) => {
      resources.load('textures/white_pixel/spriteFrame', SpriteFrame, (err, asset) => {
        if (err || !asset) reject(err ?? new Error('Missing textures/white_pixel/spriteFrame'));
        else resolve(asset);
      });
    });
  }

  private snapshotJournalEntry(): JournalEntry | null {
    if (!this.controller || this.controller.isDestroyed()) return null;
    const s = this.controller.getState();
    if (!s.bound) return null;
    const p = s.player;
    const f = s.fishing;
    const inv = s.inventory;
    return {
      atWallMs: Date.now(),
      revision: String(s.revision),
      runState: String(s.runState),
      persistenceStatus: String(s.persistence?.status ?? ''),
      phase: f ? String(f.phase) : null,
      fishingEnabled: Boolean(f?.enabled),
      progress: f && Number.isFinite(Number(f.progress)) ? Number(Number(f.progress).toFixed(4)) : null,
      level: p ? String(p.level) : null,
      xpInLevel: p ? String(p.xpInLevel) : null,
      nextXp: p ? String(p.nextXp) : null,
      gold: p ? String(p.gold) : null,
      baitStock: inv ? { ...inv.baitStock } : {},
      warehouseCount: inv ? inv.count : null,
      warehouseCapacity: inv ? inv.capacity : null,
      fishCount: (() => {
        const res = this.controller!.queryFish({ limit: 200, sort: 'TIME_DESC' });
        return res.ok ? res.data.total : null;
      })(),
      successes: s.statistics ? String(s.statistics.counts?.successes ?? '0') : null,
    };
  }

  private recordJournal(): void {
    const entry = this.snapshotJournalEntry();
    if (!entry) return;
    const key = [
      entry.revision,
      entry.runState,
      entry.persistenceStatus,
      entry.phase,
      entry.fishingEnabled,
      entry.progress,
      entry.level,
      entry.xpInLevel,
      entry.gold,
      JSON.stringify(entry.baitStock),
      entry.warehouseCount,
      entry.fishCount,
      entry.successes,
    ].join('|');
    if (key === this.lastJournalKey) return;
    this.lastJournalKey = key;
    this.journal.push(entry);
    if (this.journal.length > 400) this.journal.shift();
  }

  private async bootstrap(): Promise<void> {
    registerDisplayLabels(DEV_DISPLAY_LABELS);
    this.runtimeHost = detectRuntimeEnv();
    this.bootState = 'LOADING_ASSETS';
    const whiteFrame = await this.loadWhiteFrame();
    if (this.destroyedFlag || !this.isValid) return;

    this.bootState = 'CALIBRATING_CLOCK';
    let clock: SessionClock;
    try {
      clock = await SessionClock.calibrate();
    } catch (err) {
      this.bootState = 'CLOCK_CALIBRATION_FAILED';
      console.error(`[WX-V1] BOOT_STOP reason=CLOCK_CALIBRATION_THREW detail=${err instanceof Error ? err.message : String(err)}`);
      return;
    }
    if (this.destroyedFlag || !this.isValid) return;
    const calibration = clock.getCalibrationReport();
    if (!calibration.ok || !clock.monotonicSupported) {
      this.bootState = 'CLOCK_CALIBRATION_FAILED';
      console.error(
        `[WX-V1] BOOT_STOP reason=CLOCK_CALIBRATION_FAILED status=${calibration.status} detail=${calibration.reason ?? ''}`
      );
      return;
    }
    this.clock = clock;
    console.log(
      `[WX-V1] CLOCK_CALIBRATED source=${calibration.source} unit=${calibration.unit} divider=${calibration.divider} ` +
        `samples=${calibration.samples} wallElapsedMs=${calibration.elapsedWallMs} perfRawDelta=${calibration.elapsedPerfRaw} ` +
        `normalizedMs=${calibration.elapsedPerfNormalizedMs.toFixed(1)}`
    );

    this.bootState = 'ASSEMBLING';
    const identity = new SessionIdentity();
    const sessionId = identity.sessionId;
    const storageDomain: Id = identity.sessionDomain;
    const filePort = new SessionFilePort({ sessionId });
    const lock = new SessionLock({ sessionId });
    this.identity = identity;
    this.filePort = filePort;
    this.lock = lock;

    console.log(
      `[WX-V1] SESSION_CREATED domain=${storageDomain} sessionId=${sessionId} entropy=${identity.entropySource} host=${this.runtimeHost}`
    );

    const { versions } = buildValidatedDevConfigPack();

    let ctrl!: FormalAppController;
    const app = createPersistentGameApplication({
      versions,
      engine: createProductionFishingEngine(),
      storage: { files: filePort, lock },
      clock,
      identity,
      storageDomain,
      usage: 'RELEASE',
      recoveryOwner: {
        isDestroyed: () =>
          this.componentDestroyed || this.destroyedFlag || ctrl.isDestroyed(),
      },
    });
    ctrl = new FormalAppController(app, {
      bindingMode: WX_V1_DEV_BINDING_MODE,
      storageDomain,
    });
    this.controller = ctrl;
    this.router = new ShellRouter();

    const shellView = new MainGameShellView(
      { whiteFrame, badgeFrame: null },
      ctrl,
      this.router,
      {
        tickIntervalMs: 250,
        enableAutoTicker: true,
      }
    );
    this.shellView = shellView;
    this.node.addChild(shellView.node);

    this.unsubscribeState = ctrl.subscribe(() => {
      if (this.destroyedFlag) return;
      this.recordJournal();
    });

    this.bootState = 'INITIALIZING';
    const initResult = await ctrl.initialize();
    this.initResult = deepJsonCopy(initResult);
    if (this.destroyedFlag || !this.isValid) return;
    this.recordJournal();
    const st = ctrl.getState();
    this.bootState = 'READY';
    console.log(
      `[WX-V1] INITIALIZED ok=${initResult && (initResult as { ok?: boolean }).ok === true ? 'true' : 'false'} ` +
        `runState=${String(st.runState)} persistence=${String(st.persistence?.status ?? '')} revision=${String(st.revision)} ` +
        `level=${st.player ? String(st.player.level) : '-'} gold=${st.player ? String(st.player.gold) : '-'} ` +
        `bait=${st.inventory ? JSON.stringify(st.inventory.baitStock) : '-'} warehouse=${st.inventory ? `${st.inventory.count}/${st.inventory.capacity}` : '-'} ` +
        `fishTotal=${(() => {
          const r = ctrl.queryFish({ limit: 200, sort: 'TIME_DESC' });
          return r.ok ? String(r.data.total) : 'err';
        })()}`
    );

    // Read-only diagnostics mirror only. NO mutation/control methods are exposed.
    const status = {
      entry: WX_V1_DEV_ENTRY_NAME,
      bindingMode: WX_V1_DEV_BINDING_MODE,
      runtimeHost: this.runtimeHost,
      storageDomain,
      sessionId,
      getBootState: () => this.bootState,
      isComponentAlive: () => !this.componentDestroyed && this.isValid,
      getInitResult: () => deepJsonCopy(this.initResult),
      getSnapshot: () => (this.destroyedFlag || !this.shellView ? { destroyed: true } : deepJsonCopy(this.shellView.getSnapshot())),
      getPlayer: () => deepJsonCopy(this.controller?.getState().player ?? null),
      getFishing: () => deepJsonCopy(this.controller?.getState().fishing ?? null),
      getInventory: () => deepJsonCopy(this.controller?.getState().inventory ?? null),
      getStatistics: () => deepJsonCopy(this.controller?.getState().statistics ?? null),
      getEquipmentCatalog: () => deepJsonCopy(this.controller?.getState().equipmentCatalog ?? []),
      getRegions: () => deepJsonCopy(this.controller?.getState().regions ?? []),
      queryFish: (req: Parameters<FormalAppController['queryFish']>[0]) =>
        this.destroyedFlag || !this.controller ? null : deepJsonCopy(this.controller.queryFish(req)),
      queryFishArchive: (id: string) =>
        this.destroyedFlag || !this.controller ? null : deepJsonCopy(this.controller.queryFishArchive(id)),
      getClockReport: () => {
        const clk = this.clock;
        if (!clk) return null;
        return {
          calibration: clk.getCalibrationReport(),
          anomalies: clk.getRuntimeAnomalies(),
          monotonicSupported: clk.monotonicSupported,
          monotonicSource: clk.monotonicSource,
          wallNowMs: (() => {
            try {
              return clk.wallNowMs();
            } catch {
              return null;
            }
          })(),
          monotonicNowMs: (() => {
            try {
              return clk.monotonicNowMs();
            } catch {
              return null;
            }
          })(),
        };
      },
      getSessionInfo: () => ({
        sessionId: this.identity?.sessionId ?? null,
        storageDomain: this.identity?.sessionDomain ?? null,
        entropySource: this.identity?.entropySource ?? null,
        runtimeHost: this.runtimeHost,
      }),
      getFilePortStats: () => (this.filePort ? { ...this.filePort.getStats() } : null),
      getLockStats: () => (this.lock ? deepJsonCopy(this.lock.getStats()) : null),
      getJournal: () => deepJsonCopy(this.journal) ?? [],
      getDiagnostics: () => {
        const s = this.controller?.getState() ?? null;
        const fishRes = this.controller ? this.controller.queryFish({ limit: 200, sort: 'TIME_DESC' }) : null;
        const fishes = fishRes && fishRes.ok ? fishRes.data : null;
        const archives =
          fishes && this.controller
            ? fishes.items.map((f) => ({ fish: f, archive: deepJsonCopy(this.controller!.queryFishArchive(f.id)) }))
            : [];
        const eq = s?.equipmentCatalog?.map((e) => ({
          id: e.id,
          nameKey: e.nameKey,
          kind: e.kind,
          owned: e.owned,
          eligible: e.eligible,
          stock: e.stock ?? null,
          baitKind: e.baitKind ?? null,
        }));
        return {
          atWallMs: Date.now(),
          entry: WX_V1_DEV_ENTRY_NAME,
          bootState: this.bootState,
          runtimeHost: this.runtimeHost,
          initResult: deepJsonCopy(this.initResult),
          session: {
            sessionId: this.identity?.sessionId ?? null,
            storageDomain: this.identity?.sessionDomain ?? null,
            entropySource: this.identity?.entropySource ?? null,
          },
          clock: this.clock
            ? {
                calibration: this.clock.getCalibrationReport(),
                anomalies: this.clock.getRuntimeAnomalies(),
                monotonicSupported: this.clock.monotonicSupported,
                monotonicSource: this.clock.monotonicSource,
              }
            : null,
          storage: {
            filePort: this.filePort ? { ...this.filePort.getStats() } : null,
            lock: this.lock ? this.lock.getStats() : null,
          },
          shell: this.shellView ? deepJsonCopy(this.shellView.getSnapshot()) : null,
          player: deepJsonCopy(s?.player ?? null),
          fishing: deepJsonCopy(s?.fishing ?? null),
          inventory: deepJsonCopy(s?.inventory ?? null),
          statistics: deepJsonCopy(s?.statistics ?? null),
          equipment: eq ?? null,
          regions: deepJsonCopy(s?.regions ?? null),
          fishList: fishes,
          fishArchives: archives,
          journal: deepJsonCopy(this.journal) ?? [],
        };
      },
    };
    (globalThis as Record<string, unknown>).__WX_V1_DEV_STATUS__ = status;
    console.log(`[WX-V1] STATUS_READY entry=${WX_V1_DEV_ENTRY_NAME} bootState=${this.bootState}`);
  }
}
