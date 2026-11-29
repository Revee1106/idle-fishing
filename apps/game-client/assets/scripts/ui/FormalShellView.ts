/**
 * FE-001 Code-First Minimal Formal Shell View (Cocos Creator 3.8.8).
 *
 * Pure presentation layer over FormalAppController, ShellRouter, ViewportSafeArea, and RuntimeLifecycleProvider:
 * - Zero direct save-slot access, zero business rule calculation, zero copied contract types.
 * - Renders status banner, route navigation (including Back & mandatory status preemption),
 *   strictly interactable-synced buttons, press-bound corrupt-marker preview & confirmation,
 *   same-page standard recovery button, automatic viewport resize + true safe-area node transform,
 *   platform HIDE/SHOW forwarding, and Cocos node onDestroy auto-detachment.
 */
import { _decorator, Color, Component, isValid, Label, Node, sys, UITransform, Vec3, view } from 'cc';
import type { ControlledCorruptMarkerRecoveryConfirmation } from '@idle-fishing/contracts';
import {
  computeCorruptPreviewKey,
  type FormalAppController,
  type ShellViewState,
} from '../app/FormalAppController';
import type { ShellPageId, ShellRouter, UnsubscribeFn } from '../app/ShellNavigation';
import {
  computeCanvasSafeTransform,
  computeViewportSafeAreaLayout,
  type SafeAreaInsets,
  type ViewportSafeAreaLayout,
} from '../app/ViewportSafeArea';
import { RuntimeLifecycleProvider } from '../platform/WeChatLifecycleProvider';
import {
  createButton,
  createLabel,
  createLayoutContainer,
  createPanel,
  createUiNode,
  SPIKE_PALETTE,
  type ButtonHandle,
  type UiAssets,
} from './CodeFirstFactory';

const { ccclass } = _decorator;

const SHELL_CONTENT_WIDTH = 720;
const SHELL_CONTENT_HEIGHT = 860;

@ccclass('FormalShellNodeLifecycle')
class FormalShellNodeLifecycle extends Component {
  onDestroyedCallback: (() => void) | null = null;

  protected onDestroy(): void {
    const cb = this.onDestroyedCallback;
    this.onDestroyedCallback = null;
    if (cb) {
      cb();
    }
  }
}

function shortDigest(value: string | null | undefined): string {
  if (!value) return 'none';
  return value.length <= 12 ? value : `${value.slice(0, 12)}..`;
}

function readDomCanvasRect(): { left: number; top: number; width: number; height: number } | null {
  const g = globalThis as unknown as {
    document?: { getElementById?: (id: string) => { getBoundingClientRect?: () => DOMRect } | null };
  };
  const el = g.document?.getElementById?.('GameCanvas');
  const rect = el?.getBoundingClientRect?.();
  if (!rect || !Number.isFinite(rect.width) || !Number.isFinite(rect.height) || rect.width <= 0 || rect.height <= 0) {
    return null;
  }
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

function readLiveCssViewport(): { visibleWidth: number; visibleHeight: number } {
  const g = globalThis as unknown as { window?: { innerWidth?: number; innerHeight?: number } };
  if (
    g.window &&
    Number.isFinite(g.window.innerWidth) &&
    Number.isFinite(g.window.innerHeight) &&
    (g.window.innerWidth ?? 0) > 0 &&
    (g.window.innerHeight ?? 0) > 0
  ) {
    return {
      visibleWidth: Math.round(g.window.innerWidth!),
      visibleHeight: Math.round(g.window.innerHeight!),
    };
  }
  const rect = readDomCanvasRect();
  if (rect) {
    return {
      visibleWidth: Math.round(rect.width),
      visibleHeight: Math.round(rect.height),
    };
  }
  const vis = view.getVisibleSize();
  return {
    visibleWidth: Math.max(1, Math.round(vis.width || 390)),
    visibleHeight: Math.max(1, Math.round(vis.height || 844)),
  };
}

function readPlatformSafeInsets(visibleWidth: number, visibleHeight: number): Partial<SafeAreaInsets> {
  try {
    if (typeof sys.getSafeAreaRect === 'function') {
      const safeRect = sys.getSafeAreaRect();
      const vis = view.getVisibleSize();
      if (safeRect && vis && vis.width > 0 && vis.height > 0) {
        const sx = visibleWidth / vis.width;
        const sy = visibleHeight / vis.height;
        const left = Math.max(0, Math.round(safeRect.x * sx));
        const bottom = Math.max(0, Math.round(safeRect.y * sy));
        const right = Math.max(0, Math.round((vis.width - (safeRect.x + safeRect.width)) * sx));
        const top = Math.max(0, Math.round((vis.height - (safeRect.y + safeRect.height)) * sy));
        return { top, bottom, left, right };
      }
    }
  } catch {
    // Fallback to zero insets when platform safe-area API is unavailable.
  }
  return {};
}

export interface FormalShellViewSnapshot {
  readonly route: ShellPageId | null;
  readonly layout: ViewportSafeAreaLayout;
  readonly headerText: string;
  readonly statusText: string;
  readonly detailText: string;
  readonly noticeText: string;
  readonly startFishingEnabled: boolean;
  readonly confirmCorruptEnabled: boolean;
  readonly recoverStandardEnabled: boolean;
  readonly startNewGameEnabled: boolean;
  readonly backEnabled: boolean;
  readonly destroyed: boolean;
}

export class FormalShellView {
  readonly node: Node;
  private readonly controller: FormalAppController;
  private readonly router: ShellRouter;
  private readonly headerLabel: Label;
  private readonly statusLabel: Label;
  private readonly detailLabel: Label;
  private readonly noticeLabel: Label;
  private readonly btnStartFishing: ButtonHandle;
  private readonly btnReports: ButtonHandle;
  private readonly btnConfirmCorrupt: ButtonHandle;
  private readonly btnStartNewGame: ButtonHandle;
  private readonly btnRecoverStandard: ButtonHandle;
  private readonly btnBack: ButtonHandle;
  private readonly platformLifecycle: RuntimeLifecycleProvider;
  private readonly unsubscribers: UnsubscribeFn[] = [];
  private readonly boundOnViewportResize: () => void;

  private layout: ViewportSafeAreaLayout;
  private destroyed = false;
  private armedCorruptConfirmation: ControlledCorruptMarkerRecoveryConfirmation | null = null;
  private armedCorruptPreviewKey: string | null = null;
  private gestureDriftNotice: string | null = null;

  private lastHeaderText = '';
  private lastStatusText = '';
  private lastDetailText = '';
  private lastNoticeText = '';
  private lastRoute: ShellPageId | null = null;

  constructor(
    assets: UiAssets,
    controller: FormalAppController,
    router: ShellRouter,
    initialViewport = { visibleWidth: 390, visibleHeight: 844 },
    initialSafeArea?: Partial<SafeAreaInsets>
  ) {
    this.controller = controller;
    this.router = router;
    this.layout = computeViewportSafeAreaLayout(initialViewport, initialSafeArea, 720, 1280);

    this.node = createUiNode('FormalShellViewRoot', SHELL_CONTENT_WIDTH, SHELL_CONTENT_HEIGHT);
    const lifecycleComp = this.node.addComponent(FormalShellNodeLifecycle);
    lifecycleComp.onDestroyedCallback = () => {
      this.dispose();
    };

    const bg = createPanel(
      'FormalShellBg',
      SHELL_CONTENT_WIDTH,
      SHELL_CONTENT_HEIGHT,
      SPIKE_PALETTE.bg,
      assets.whiteFrame
    );
    this.node.addChild(bg);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'FormalShellColumn',
      680,
      836,
      'VERTICAL',
      10,
      12,
      false
    );
    this.node.addChild(col);

    // 1. Header Banner (always kept inside safe area)
    const headerCard = createPanel('FormalHeaderCard', 680, 96, SPIKE_PALETTE.card, assets.whiteFrame);
    const { node: hCol, layout: hColLayout } = createLayoutContainer('FormalHeaderCol', 648, 84, 'VERTICAL', 4, 6, false);
    const { node: hNode, label: hLabel } = createLabel('FormalHeaderTitle', 'FE-001 Formal Application Shell', {
      fontSize: 22,
      width: 640,
      height: 32,
      color: SPIKE_PALETTE.accent,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    const { node: sNode, label: sLabel } = createLabel('FormalStatusLine', 'INITIALIZING | rev=0', {
      fontSize: 17,
      width: 640,
      height: 28,
      color: SPIKE_PALETTE.warn,
      overflow: Label.Overflow.SHRINK,
    });
    this.headerLabel = hLabel;
    this.statusLabel = sLabel;
    hCol.addChild(hNode);
    hCol.addChild(sNode);
    headerCard.addChild(hCol);
    col.addChild(headerCard);

    // 2. Action Toolbar Row 1 (Formal command + Reports)
    const { node: row1, layout: row1Layout } = createLayoutContainer('FormalActionRow1', 680, 52, 'HORIZONTAL', 12, 0, false);
    this.btnStartFishing = createButton(
      'BtnFormalStartFishing',
      'Start Fishing (CMD)',
      334,
      50,
      SPIKE_PALETTE.accentDark,
      assets.whiteFrame,
      () => {
        if (this.destroyed || !this.btnStartFishing.button.interactable) return;
        if (!this.controller.getState().canDispatchBusinessCommands) return;
        void this.controller.dispatchCommand({ type: 'START_FISHING' });
      },
      18
    );
    this.btnReports = createButton(
      'BtnFormalReports',
      'Offline Reports',
      334,
      50,
      new Color(30, 120, 96, 255),
      assets.whiteFrame,
      () => {
        if (this.destroyed || !this.btnReports.button.interactable) return;
        if (this.controller.getState().recommendedRoute !== 'home') return;
        this.router.navigate('reports');
      },
      18
    );
    row1.addChild(this.btnStartFishing.node);
    row1.addChild(this.btnReports.node);
    col.addChild(row1);

    // 3. Action Toolbar Row 2 (Corrupt-marker confirmation + DELETED startNewGame)
    const { node: row2, layout: row2Layout } = createLayoutContainer('FormalActionRow2', 680, 52, 'HORIZONTAL', 12, 0, false);
    this.btnConfirmCorrupt = createButton(
      'BtnFormalConfirmCorrupt',
      'Confirm Corrupt Marker',
      334,
      50,
      new Color(180, 108, 34, 255),
      assets.whiteFrame,
      () => {
        this.handleConfirmCorruptClick();
      },
      18
    );
    const armConfirmGesture = () => {
      this.armCorruptConfirmationOnPress();
    };
    const cancelConfirmGesture = () => {
      this.armedCorruptConfirmation = null;
      this.armedCorruptPreviewKey = null;
    };
    this.btnConfirmCorrupt.node.on(Node.EventType.TOUCH_START, armConfirmGesture);
    this.btnConfirmCorrupt.node.on(Node.EventType.MOUSE_DOWN, armConfirmGesture);
    this.btnConfirmCorrupt.node.on(Node.EventType.TOUCH_CANCEL, cancelConfirmGesture);

    this.btnStartNewGame = createButton(
      'BtnFormalStartNewGame',
      'Start New Game (DELETED)',
      334,
      50,
      new Color(96, 74, 158, 255),
      assets.whiteFrame,
      () => {
        if (this.destroyed || !this.btnStartNewGame.button.interactable) return;
        if (!this.controller.getState().canStartNewGame) return;
        void this.controller.startNewGame();
      },
      18
    );
    row2.addChild(this.btnConfirmCorrupt.node);
    row2.addChild(this.btnStartNewGame.node);
    col.addChild(row2);

    // 4. Action Toolbar Row 3 (Same-page Standard Recovery + Reports Back navigation)
    const { node: row3, layout: row3Layout } = createLayoutContainer('FormalActionRow3', 680, 52, 'HORIZONTAL', 12, 0, false);
    this.btnRecoverStandard = createButton(
      'BtnFormalRecoverStandard',
      'Recover Save',
      334,
      50,
      new Color(34, 128, 150, 255),
      assets.whiteFrame,
      () => {
        if (this.destroyed || !this.btnRecoverStandard.button.interactable) return;
        if (!this.controller.getState().canRecoverStandard) return;
        void this.controller.recoverStandard();
      },
      18
    );
    this.btnBack = createButton(
      'BtnFormalBack',
      '<- Back',
      334,
      50,
      new Color(72, 92, 114, 255),
      assets.whiteFrame,
      () => {
        if (this.destroyed || !this.btnBack.button.interactable) return;
        if (this.router.getCurrentId() !== 'reports' || this.controller.getState().recommendedRoute !== 'home') return;
        if (this.router.getStack().length <= 1) return;
        this.router.back();
      },
      18
    );
    row3.addChild(this.btnRecoverStandard.node);
    row3.addChild(this.btnBack.node);
    col.addChild(row3);

    // 5. Projection & Recovery Detail Card
    const detailCard = createPanel('FormalDetailCard', 680, 300, SPIKE_PALETTE.card, assets.whiteFrame);
    const { node: dNode, label: dLabel } = createLabel('FormalDetailText', 'Waiting for projection...', {
      fontSize: 16,
      lineHeight: 23,
      width: 644,
      height: 276,
      color: SPIKE_PALETTE.text,
      overflow: Label.Overflow.SHRINK,
    });
    dLabel.verticalAlign = Label.VerticalAlign.TOP;
    this.detailLabel = dLabel;
    detailCard.addChild(dNode);
    col.addChild(detailCard);

    // 6. Notice & Overflow Banner Card
    const noticeCard = createPanel('FormalNoticeCard', 680, 200, SPIKE_PALETTE.card, assets.whiteFrame);
    const { node: nNode, label: nLabel } = createLabel('FormalNoticeText', 'Notices: none', {
      fontSize: 15,
      lineHeight: 22,
      width: 644,
      height: 176,
      color: SPIKE_PALETTE.muted,
      overflow: Label.Overflow.SHRINK,
    });
    nLabel.verticalAlign = Label.VerticalAlign.TOP;
    this.noticeLabel = nLabel;
    noticeCard.addChild(nNode);
    col.addChild(noticeCard);

    // Ensure immediate layout geometry before first frame
    hColLayout.updateLayout();
    row1Layout.updateLayout();
    row2Layout.updateLayout();
    row3Layout.updateLayout();
    colLayout.updateLayout();

    // Register minimal stateless pages on router (never capturing view instances)
    const pageIds: ShellPageId[] = ['boot', 'home', 'recovery', 'deleted', 'reports'];
    for (const id of pageIds) {
      if (!this.router.hasPage(id)) {
        this.router.register({
          id,
          onEnter: () => {},
          onReenter: () => {},
        });
      }
    }

    this.unsubscribers.push(
      this.controller.subscribe((s) => {
        if (this.destroyed || !isValid(this.node, true)) return;

        // R1-02: Invalidate any in-progress confirmation gesture immediately when preview changes.
        const nextPreviewKey = computeCorruptPreviewKey(s.corruptMarkerPreview);
        if (this.armedCorruptPreviewKey !== null && this.armedCorruptPreviewKey !== nextPreviewKey) {
          this.armedCorruptConfirmation = null;
          this.armedCorruptPreviewKey = null;
          this.gestureDriftNotice = nextPreviewKey
            ? 'PREVIEW CHANGED: previous confirmation cancelled — review updated target and confirm again.'
            : null;
        } else if (nextPreviewKey === null) {
          this.gestureDriftNotice = null;
        }

        // R1-09: Mandatory status routes (boot/recovery/deleted) always preempt reports; normal home preserves reports.
        const currentRoute = this.router.getCurrentId();
        const isMandatoryStatusRoute =
          s.recommendedRoute === 'recovery' ||
          s.recommendedRoute === 'deleted' ||
          s.recommendedRoute === 'boot';
        if (isMandatoryStatusRoute) {
          if (currentRoute !== s.recommendedRoute) {
            this.router.replace(s.recommendedRoute);
          }
        } else if (currentRoute !== 'reports' && currentRoute !== s.recommendedRoute) {
          const stack = this.router.getStack();
          if (
            s.recommendedRoute === 'home' &&
            stack.length > 1 &&
            stack[stack.length - 2] === 'home'
          ) {
            this.router.back();
          } else {
            this.router.replace(s.recommendedRoute);
          }
        }

        this.render(s);
      })
    );

    this.unsubscribers.push(
      this.router.subscribe(() => {
        if (this.destroyed || !isValid(this.node, true)) return;
        this.render(this.controller.getState());
      })
    );

    // R1-06: Forward platform HIDE/SHOW lifecycle events through S0 RuntimeLifecycleProvider without tearing down shared controller.
    this.platformLifecycle = new RuntimeLifecycleProvider();
    const unsubLifecycle = this.platformLifecycle.subscribe((ev) => {
      if (this.destroyed || !isValid(this.node, true) || this.controller.isDestroyed()) return;
      if (ev === 'HIDE') {
        void this.controller.handlePlatformHide();
      } else if (ev === 'SHOW') {
        void this.controller.handlePlatformShow();
      }
    });
    this.unsubscribers.push(() => {
      unsubLifecycle();
      this.platformLifecycle.dispose();
    });

    // R1-10: Automatically refresh layout & safe-area placement when viewport resizes or rotates.
    this.boundOnViewportResize = () => {
      if (this.destroyed || !isValid(this.node, true)) return;
      const metrics = readLiveCssViewport();
      const platformSafe = readPlatformSafeInsets(metrics.visibleWidth, metrics.visibleHeight);
      this.applyViewport(metrics, platformSafe);
    };
    view.on('canvas-resize', this.boundOnViewportResize);
    const gWin = globalThis as unknown as {
      window?: {
        addEventListener?: (type: string, cb: () => void) => void;
        removeEventListener?: (type: string, cb: () => void) => void;
      };
    };
    if (gWin.window && typeof gWin.window.addEventListener === 'function') {
      gWin.window.addEventListener('resize', this.boundOnViewportResize);
    }
    this.unsubscribers.push(() => {
      try {
        view.off('canvas-resize', this.boundOnViewportResize);
      } catch {
        // Ignore view listener teardown fault.
      }
      if (gWin.window && typeof gWin.window.removeEventListener === 'function') {
        gWin.window.removeEventListener('resize', this.boundOnViewportResize);
      }
    });

    this.router.navigate(this.controller.getState().recommendedRoute);
    this.applyViewport(initialViewport, initialSafeArea);
    this.render(this.controller.getState());
  }

  applyViewport(
    metrics: { visibleWidth: number; visibleHeight: number },
    safeArea?: Partial<SafeAreaInsets>
  ): ViewportSafeAreaLayout {
    if (this.destroyed || !isValid(this.node, true)) {
      return this.layout;
    }
    this.layout = computeViewportSafeAreaLayout(metrics, safeArea, 720, 1280);

    const vis = view.getVisibleSize();
    const canvasW = Math.max(1, vis.width || 720);
    const canvasH = Math.max(1, vis.height || 1280);
    const domRect = readDomCanvasRect();

    const transform = computeCanvasSafeTransform({
      visibleCssWidth: this.layout.visibleWidth,
      visibleCssHeight: this.layout.visibleHeight,
      safeInsets: this.layout.safeInsets,
      canvasVisibleWidth: canvasW,
      canvasVisibleHeight: canvasH,
      contentWidth: SHELL_CONTENT_WIDTH,
      contentHeight: SHELL_CONTENT_HEIGHT,
      canvasRectLeft: domRect?.left,
      canvasRectTop: domRect?.top,
      canvasRectWidth: domRect?.width,
      canvasRectHeight: domRect?.height,
      marginRatio: 0.98,
    });

    const tf = this.node.getComponent(UITransform);
    if (tf) {
      tf.setContentSize(SHELL_CONTENT_WIDTH, SHELL_CONTENT_HEIGHT);
    }
    this.node.setScale(new Vec3(transform.scale, transform.scale, 1));
    this.node.setPosition(transform.offsetX, transform.offsetY, 0);
    this.render(this.controller.getState());
    return this.layout;
  }

  getSnapshot(): FormalShellViewSnapshot {
    const s = this.controller.getState();
    const currentRoute = this.destroyed ? this.lastRoute : this.router.getCurrentId();
    return {
      route: currentRoute,
      layout: this.layout,
      headerText: this.lastHeaderText,
      statusText: this.lastStatusText,
      detailText: this.lastDetailText,
      noticeText: this.lastNoticeText,
      startFishingEnabled: !this.destroyed && s.canDispatchBusinessCommands,
      confirmCorruptEnabled: !this.destroyed && s.canConfirmCorruptMarker,
      recoverStandardEnabled: !this.destroyed && s.canRecoverStandard,
      startNewGameEnabled: !this.destroyed && s.canStartNewGame,
      backEnabled:
        !this.destroyed &&
        currentRoute === 'reports' &&
        s.recommendedRoute === 'home' &&
        this.router.getStack().length > 1,
      destroyed: this.destroyed,
    };
  }

  dispose(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.armedCorruptConfirmation = null;
    this.armedCorruptPreviewKey = null;
    this.gestureDriftNotice = null;
    const list = this.unsubscribers.splice(0, this.unsubscribers.length);
    for (const unsub of list) {
      try {
        unsub();
      } catch {
        // Ignore teardown fault.
      }
    }
  }

  private armCorruptConfirmationOnPress(): void {
    if (this.destroyed || !isValid(this.node, true) || !this.btnConfirmCorrupt.button.interactable) {
      this.armedCorruptConfirmation = null;
      this.armedCorruptPreviewKey = null;
      return;
    }
    const s = this.controller.getState();
    const p = s.corruptMarkerPreview;
    if (!s.canConfirmCorruptMarker || !p || !p.canConfirmRecovery) {
      this.armedCorruptConfirmation = null;
      this.armedCorruptPreviewKey = null;
      return;
    }
    const key = computeCorruptPreviewKey(p);
    // Keep the exact preview reviewed at press start (idempotent across TOUCH_START + MOUSE_DOWN).
    if (this.armedCorruptPreviewKey === null) {
      this.armedCorruptConfirmation = p.confirmation;
      this.armedCorruptPreviewKey = key;
      this.gestureDriftNotice = null;
    }
  }

  private handleConfirmCorruptClick(): void {
    if (this.destroyed || !isValid(this.node, true) || !this.btnConfirmCorrupt.button.interactable) {
      return;
    }
    const s = this.controller.getState();
    const p = s.corruptMarkerPreview;
    const currentKey = computeCorruptPreviewKey(p);

    if (
      !s.canConfirmCorruptMarker ||
      !p ||
      !p.canConfirmRecovery ||
      !this.armedCorruptConfirmation ||
      this.armedCorruptPreviewKey !== currentKey
    ) {
      // Press target drifted or was never armed on this exact preview -> send zero recoverSave requests.
      this.armedCorruptConfirmation = null;
      this.armedCorruptPreviewKey = null;
      this.render(s);
      return;
    }

    const boundConfirmation = this.armedCorruptConfirmation;
    this.armedCorruptConfirmation = null;
    this.armedCorruptPreviewKey = null;
    this.gestureDriftNotice = null;
    void this.controller.confirmCorruptMarkerRecovery(boundConfirmation);
  }

  private render(s: ShellViewState): void {
    if (this.destroyed || !isValid(this.node, true)) return;
    const route = this.router.getCurrentId() ?? s.recommendedRoute;
    this.lastRoute = route;

    const headerText = `FE-001 Shell [${s.bindingMode}] | Route: ${route}`;
    const statusText = `runState=${s.runState} | rev=${s.revision} | persistence=${s.persistence.status} | updates=${s.updateCount}`;
    this.lastHeaderText = headerText;
    this.lastStatusText = statusText;
    this.headerLabel.string = headerText;
    this.statusLabel.string = statusText;

    const detailLines: string[] = [
      `Viewport: ${this.layout.visibleWidth}x${this.layout.visibleHeight} (${this.layout.orientation}, scale=${this.layout.scale})`,
      `SafeInsets: T=${this.layout.safeInsets.top} B=${this.layout.safeInsets.bottom} L=${this.layout.safeInsets.left} R=${this.layout.safeInsets.right}`,
      `Gates: cmd=${String(s.canDispatchBusinessCommands)} | recover=${String(s.canRecoverStandard)} | confirmCorrupt=${String(s.canConfirmCorruptMarker)} | startNewGame=${String(s.canStartNewGame)}`,
    ];

    if (s.player) {
      detailLines.push(`Player: Lv.${s.player.level} | Gold=${s.player.gold} | Phase=${s.fishing?.phase ?? 'N/A'}`);
    }
    if (s.persistence.status === 'FROZEN') {
      detailLines.push(
        `FROZEN: reason=${s.persistence.reason} | floor=${s.persistence.confirmedFloor ?? 'null'} | backupRev=${s.persistence.backupRevision ?? 'none'}`
      );
      if (s.corruptMarkerPreview) {
        const p = s.corruptMarkerPreview;
        const idText = p.identity ? `gen=${p.identity.generation}/${p.identity.epoch}` : 'identity=none';
        detailLines.push(
          `CorruptPreview: domain=${p.domain} | ${idText} | rev=${p.verifiedRevision ?? 'null'} | canConfirm=${String(p.canConfirmRecovery)}`
        );
        detailLines.push(
          `Digests: marker=${shortDigest(p.corruptMarkerSha256)} | slots=${shortDigest(p.slotsSnapshotSha256)}`
        );
        detailLines.push(`Warning: ${p.warning}`);
      }
    }
    if (this.gestureDriftNotice) {
      detailLines.push(this.gestureDriftNotice);
    }
    if (s.activeReconfirmationPrompt) {
      detailLines.push('RECOVERY DRIFT: CONCURRENT_RECOVERY_STATE_CHANGED — re-verify preview before confirming.');
    }
    if (s.lastCommand) {
      detailLines.push(
        `LastCmd: ${s.lastCommand.commandType} seq=${s.lastCommand.seq} ok=${String(s.lastCommand.ok)} ${s.lastCommand.errorCode ?? ''}`
      );
    }
    if (s.lastError) {
      detailLines.push(`LastErr: ${s.lastError.code} (${s.lastError.detail ?? ''})`);
    }
    const detailText = detailLines.join('\n');
    this.lastDetailText = detailText;
    this.detailLabel.string = detailText;

    const noticeLines: string[] = [];
    if (s.notices.length > 0) {
      noticeLines.push('Online / Command Notices:');
      for (const n of s.notices.slice(-4)) {
        if (n.kind === 'BAIT_OVERFLOW') {
          noticeLines.push(`- [${n.source}] BAIT_REWARD_OVERFLOW bait=${n.baitId} granted=${n.granted} overflow=${n.overflow}`);
        } else {
          noticeLines.push(`- [${n.source}] ${n.code} ${n.detail ?? ''}`);
        }
      }
    }
    if (s.offlineOverflowSummary.length > 0) {
      noticeLines.push('Offline Report Bait Overflow:');
      for (const ov of s.offlineOverflowSummary.slice(0, 4)) {
        noticeLines.push(`- report=${ov.reportId} bait=${ov.baitId} granted=${ov.granted} overflow=${ov.overflow}`);
      }
    }
    const noticeText = noticeLines.length > 0 ? noticeLines.join('\n') : 'Notices: none';
    this.lastNoticeText = noticeText;
    this.noticeLabel.string = noticeText;

    // R1-05, R1-07, R1-09: Synchronize both Button.interactable and visual labels strictly with controller/router gates.
    const reportsEnabled = s.recommendedRoute === 'home';
    const backEnabled =
      route === 'reports' && s.recommendedRoute === 'home' && this.router.getStack().length > 1;

    this.btnStartFishing.button.interactable = s.canDispatchBusinessCommands;
    this.btnStartFishing.label.string = s.canDispatchBusinessCommands
      ? 'Start Fishing (CMD)'
      : 'Start Fishing [LOCKED]';

    this.btnReports.button.interactable = reportsEnabled;
    this.btnReports.label.string = reportsEnabled
      ? `Offline Reports (${s.reports.length})`
      : 'Offline Reports [LOCKED]';

    this.btnConfirmCorrupt.button.interactable = s.canConfirmCorruptMarker;
    this.btnConfirmCorrupt.label.string = s.canConfirmCorruptMarker
      ? 'Confirm Corrupt Marker'
      : 'Confirm Corrupt [N/A]';

    this.btnStartNewGame.button.interactable = s.canStartNewGame;
    this.btnStartNewGame.label.string = s.canStartNewGame
      ? 'Start New Game'
      : 'Start New Game [LOCKED]';

    this.btnRecoverStandard.button.interactable = s.canRecoverStandard;
    this.btnRecoverStandard.label.string = s.canRecoverStandard
      ? 'Recover Save'
      : 'Recover Save [N/A]';

    this.btnBack.button.interactable = backEnabled;
    this.btnBack.label.string = backEnabled ? '<- Back' : 'Back [N/A]';
  }
}
