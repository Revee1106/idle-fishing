/**
 * FE-003 Formal Production Game Entry Component (attached to Canvas in MainGame.scene).
 *
 * STRICT ISOLATION & FAIL-CLOSED RULES (DEC-03, DEC-04, DEC-05):
 * - ZERO imports from `testing/` (no DevConfigFixture, DevRuntimePorts, Fe002DevBootEntry,
 *   or Fe003DevBootEntry).
 * - Instantiates and verifies real platform capabilities per runtime host (Web vs WeChat)
 *   without creating formal save files, generations, tx markers, or write probes while
 *   ISS-005 (`versions`) or any required platform capability is missing.
 * - On Web: uses `WebIndexedDbFilePort` (`idle_fishing_prod_v1` / `prod.web.main`),
 *   `createWebSaveDomainLock(navigator.locks)`, `RuntimeClockProvider`, `RuntimeIdentityProvider`.
 * - On WeChat: `WeChatFsFilePort` (`idle_fishing_prod_v1` / `prod.wechat.main`), NO fake memory lock
 *   (`lock: null`, blocked until `FE-003-WX-SPIKE` / verified lock), and records unverified
 *   WeChat clock/identity gate honestly.
 * - While ISS-005 (`versions === null`) or any platform capability is absent, explicitly stays
 *   in `PRODUCTION_UNBOUND` without calling `initialize()` or writing any persistent data.
 */
import { _decorator, Component, resources, SpriteFrame } from 'cc';
import { createWebSaveDomainLock, type FilePort, type SaveDomainLock } from '../app/BusinessRuntimeBridge';
import { assembleProductionApplication } from '../app/ProductionRuntimeAssembly';
import { detectRuntimeEnv } from '../platform/PlatformTypes';
import { RuntimeClockProvider } from '../platform/RuntimeClockProvider';
import { RuntimeIdentityProvider } from '../platform/RuntimeIdentityProvider';
import {
  DEFAULT_FORMAL_WEB_IDB_NAME,
  WebIndexedDbFilePort,
} from '../platform/WebIndexedDbFilePort';
import {
  DEFAULT_FORMAL_WECHAT_SAVE_DIR,
  WeChatFsFilePort,
} from '../platform/WeChatFsFilePort';
import { MainGameShellView } from '../ui/MainGameShellView';

const { ccclass } = _decorator;

export const FORMAL_WEB_STORAGE_DOMAIN = 'prod.web.main';
export const FORMAL_WECHAT_STORAGE_DOMAIN = 'prod.wechat.main';

@ccclass('FormalGameBootEntry')
export class FormalGameBootEntry extends Component {
  private shellView: MainGameShellView | null = null;
  private controllerDestroy: (() => void) | null = null;
  private routerDestroy: (() => void) | null = null;
  private destroyedFlag = false;

  start(): void {
    void this.bootstrap();
  }

  onDestroy(): void {
    this.destroyedFlag = true;
    this.shellView?.dispose();
    this.shellView = null;
    this.controllerDestroy?.();
    this.controllerDestroy = null;
    this.routerDestroy?.();
    this.routerDestroy = null;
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
    const whiteFrame = await this.loadWhiteFrame();
    if (this.destroyedFlag || !this.isValid) return;

    const env = detectRuntimeEnv();
    const isWeChat = env === 'WECHAT_DEVICE' || env === 'WECHAT_DEVTOOLS' || env === 'WECHAT_MOCK';

    const clock = new RuntimeClockProvider();
    const identity = RuntimeIdentityProvider.isSupported() ? new RuntimeIdentityProvider() : null;
    const additionalBlockedReasons: string[] = [];

    let files: FilePort | null = null;
    let lock: SaveDomainLock | null = null;
    let storageDomain: string | null = null;

    if (isWeChat) {
      storageDomain = FORMAL_WECHAT_STORAGE_DOMAIN;
      const wxCap = WeChatFsFilePort.probeCapability();
      if (wxCap.available) {
        files = new WeChatFsFilePort({ namespaceDir: DEFAULT_FORMAL_WECHAT_SAVE_DIR });
      } else {
        additionalBlockedReasons.push(`WECHAT_FS_UNAVAILABLE: ${wxCap.reason ?? 'unknown'}`);
      }
      // DEC-03: WeChat lacks a verified cross-instance SaveDomainLock; never substitute a memory lock.
      lock = null;
      additionalBlockedReasons.push('WECHAT_RELIABLE_LOCK_UNSUPPORTED (FE-003-WX-SPIKE)');
      additionalBlockedReasons.push('WECHAT_CLOCK_UNIT_UNVERIFIED (ISS-003)');
    } else {
      storageDomain = FORMAL_WEB_STORAGE_DOMAIN;
      if (WebIndexedDbFilePort.isSupported()) {
        files = new WebIndexedDbFilePort({
          databaseName: DEFAULT_FORMAL_WEB_IDB_NAME,
          storageDomain: FORMAL_WEB_STORAGE_DOMAIN,
        });
      }
      const lockMgr = (globalThis as { navigator?: { locks?: unknown } }).navigator?.locks;
      lock =
        createWebSaveDomainLock(lockMgr as Parameters<typeof createWebSaveDomainLock>[0]) ?? null;
    }

    // Formal production assembly: ISS-005 formal content (`versions`) stays explicitly null until delivered.
    // Zero formal saves, generations, tx markers, or write probes are created while PRODUCTION_UNBOUND.
    const bundle = assembleProductionApplication({
      versions: null,
      files,
      lock,
      clock,
      identity,
      storageDomain,
      recoveryOwner: { isDestroyed: () => this.destroyedFlag || bundle.controller.isDestroyed() },
      additionalBlockedReasons,
    });
    this.controllerDestroy = () => bundle.controller.destroy();
    this.routerDestroy = () => bundle.router.destroy();

    const shellView = new MainGameShellView(
      { whiteFrame, badgeFrame: null },
      bundle.controller,
      bundle.router,
      {
        blockedReasons: bundle.blockedReasons,
        enableAutoTicker: false,
      }
    );
    this.shellView = shellView;
    this.node.addChild(shellView.node);

    // Read-only formal status mirror (zero write/bypass/mock methods exposed)
    (globalThis as Record<string, unknown>).__FORMAL_GAME_STATUS__ = {
      ready: true,
      entry: 'FormalGameBootEntry',
      bindingMode: bundle.bindingMode,
      blockedReasons: [...bundle.blockedReasons],
      runtimeHost: env,
      storageDomain,
      getSnapshot: () => (this.destroyedFlag ? { destroyed: true } : shellView.getSnapshot()),
    };
  }
}
