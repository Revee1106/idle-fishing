/**
 * FE-002 Isolated Development & QA Entry Component (attached to Canvas in Fe002Dev.scene).
 *
 * STRICT ISOLATION RULES (FE-002-B §5):
 * - Lives exclusively under `assets/scripts/testing/`.
 * - NEVER included in formal production scene list (`MainGame.scene`).
 * - Mounts the REAL BE-008 `createGameApplication` + REAL `createProductionFishingEngine()`
 *   using isolated `DevRuntimePorts` + RELEASE-validated `DevConfigFixture` + controlled
 *   `OfflineReport` fixture (for FE-002-I UI verification).
 * - Default `ad` is `undefined` (authentic `AD_UNAVAILABLE`); optional isolated
 *   `DevFakeAdCoordinator` can be enabled strictly for protocol handoff inspection without
 *   forging REWARDED or granting rewards.
 */
import { _decorator, Component, resources, SpriteFrame } from 'cc';
import type { Command } from '@idle-fishing/contracts';
import type { ShellPageId } from '../app/ShellNavigation';
import { MainGameShellView } from '../ui/MainGameShellView';
import { registerDisplayLabels } from '../ui/GameTheme';
import { DEV_DISPLAY_LABELS } from './DevConfigFixture';
import {
  createDevCorruptMarkerPreview,
  createIsolatedDevGameApplication,
  type IsolatedDevAppBundle,
} from './DevRuntimePorts';

const { ccclass } = _decorator;

@ccclass('Fe002DevBootEntry')
export class Fe002DevBootEntry extends Component {
  private bundle: IsolatedDevAppBundle | null = null;
  private shellView: MainGameShellView | null = null;
  private destroyedFlag = false;

  start(): void {
    void this.bootstrap();
  }

  onDestroy(): void {
    this.destroyedFlag = true;
    this.shellView?.dispose();
    this.shellView = null;
    this.bundle?.controller.destroy();
    this.bundle?.router.destroy();
    this.bundle = null;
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

    const bundle = createIsolatedDevGameApplication({
      explicitDevAssembly: true,
      realtimeClock: true,
      includeControlledReportFixture: true,
      enableFakeAdCoordinator: false,
      storageDomain: 'dev.fe002.web.isolated',
    });
    this.bundle = bundle;

    const shellView = new MainGameShellView(
      { whiteFrame, badgeFrame: null },
      bundle.controller,
      bundle.router,
      {
        tickIntervalMs: 250,
        enableAutoTicker: true,
      }
    );
    this.shellView = shellView;
    this.node.addChild(shellView.node);

    await bundle.controller.initialize();
    if (this.destroyedFlag || !this.isValid) return;

    // Isolated dev/QA harness strictly confined to Fe002Dev.scene
    (globalThis as Record<string, unknown>).__FE002_DEV_HARNESS__ = {
      ready: true,
      entry: 'Fe002DevBootEntry',
      bindingMode: bundle.bindingMode,
      getSnapshot: () => (this.destroyedFlag ? { destroyed: true } : shellView.getSnapshot()),
      getControllerState: () => bundle.controller.getState(),
      navigateTo: (route: ShellPageId) => shellView.navigateTo(route),
      dispatchCommand: (cmd: Command) => bundle.controller.dispatchCommand(cmd),
      advanceClockAndTick: async (ms: number) => {
        bundle.clock.advance(ms);
        return bundle.controller.tick();
      },
      triggerPlatformHide: () => bundle.controller.handlePlatformHide(),
      triggerPlatformShow: () => bundle.controller.handlePlatformShow(),
      injectCommitUncertainAndDispatch: async (cmd: Command) => {
        bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'DEV_INJECTED_UNCERTAIN' });
        return bundle.controller.dispatchCommand(cmd);
      },
      recoverStandard: () => bundle.controller.recoverStandard(),
      requestDelete: () => bundle.controller.requestDelete(),
      confirmDelete: (token: string) => bundle.controller.confirmDelete(token),
      startNewGame: () => bundle.controller.startNewGame(),
      confirmDialog: () => shellView.dialog.triggerConfirmForTest(),
      cancelDialog: () => shellView.dialog.triggerCancelForTest(),
      queryFish: (req: Parameters<typeof bundle.controller.queryFish>[0]) => bundle.controller.queryFish(req),
      queryEncyclopedia: (req: Parameters<typeof bundle.controller.queryEncyclopedia>[0]) =>
        bundle.controller.queryEncyclopedia(req),
      queryRecords: (req: Parameters<typeof bundle.controller.queryRecords>[0]) => bundle.controller.queryRecords(req),
      queryReports: (req: Parameters<typeof bundle.controller.queryReports>[0]) => bundle.controller.queryReports(req),
      createCorruptPreviewSample: (token: string) =>
        createDevCorruptMarkerPreview({
          domain: bundle.save.domain,
          validRevision: '1',
          token,
        }),
    };
  }
}
