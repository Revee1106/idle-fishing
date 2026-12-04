/**
 * FE-002 Formal Production Game Entry Component (attached to Canvas in MainGame.scene).
 *
 * STRICT ISOLATION RULES (FE-002-B §5):
 * - ZERO imports from `testing/` (no MockApplicationApi, DevMemorySaveRepository,
 *   DevFakeAdCoordinator, or DevConfigFixture).
 * - Uses ONLY `assembleProductionApplication` (`ProductionRuntimeAssembly.ts`) with
 *   real platform clock (`RuntimeClockProvider`).
 * - While formal content packs (ISS-005) and real BE-009 SaveRepository are not yet
 *   integrated, explicitly stays in `PRODUCTION_UNBOUND` fail-closed mode and renders
 *   the clear blocked diagnostic inside `MainGameShellView` without any silent fallback.
 */
import { _decorator, Component, resources, SpriteFrame } from 'cc';
import { assembleProductionApplication } from '../app/ProductionRuntimeAssembly';
import { RuntimeClockProvider } from '../platform/RuntimeClockProvider';
import { MainGameShellView } from '../ui/MainGameShellView';

const { ccclass } = _decorator;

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

    const clock = new RuntimeClockProvider();

    // Formal production assembly: formal content (ISS-005) and real persistence (BE-009)
    // are explicitly null until delivered and audited — NEVER substitute dev fixtures!
    const bundle = assembleProductionApplication({
      versions: null,
      save: null,
      clock,
      identity: null,
      storageDomain: null,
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
      getSnapshot: () => (this.destroyedFlag ? { destroyed: true } : shellView.getSnapshot()),
    };
  }
}
