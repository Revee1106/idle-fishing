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
import {
  _decorator,
  Color,
  Component,
  EventMouse,
  EventTouch,
  Input,
  input,
  isValid,
  Label,
  Node,
  sys,
  UITransform,
  Vec2,
  Vec3,
  view,
} from 'cc';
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

type ConfirmGestureSource = 'MOUSE' | 'TOUCH';
type ConfirmGestureStatus = 'ARMED' | 'CANCELLED' | 'CONSUMED';

interface CorruptConfirmGesture {
  readonly gestureId: number;
  readonly viewInstanceId: number;
  readonly source: ConfirmGestureSource;
  touchId: number | null;
  sawTouchStart: boolean;
  sawMouseDown: boolean;
  readonly previewKey: string;
  confirmation: ControlledCorruptMarkerRecoveryConfirmation | null;
  status: ConfirmGestureStatus;
  cancelReason: string | null;
}

interface PendingDomTouchCompatState {
  readonly touchGestureId: number;
  active: boolean;
  invalidated: boolean;
  awaitingDerivedCompatMouse: boolean;
  consumingDerivedCompatMouse: boolean;
}

interface DomPointerLikeEvent {
  readonly pointerType?: string;
}

interface DomMouseLikeEvent {
  readonly sourceCapabilities?: { readonly firesTouchEvents?: boolean } | null;
}

export class FormalShellView {
  private static nextViewInstanceId = 0;

  readonly node: Node;
  private readonly viewInstanceId: number;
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
  private nextGestureId = 0;
  private nextDomTouchGestureId = 0;
  private activeConfirmGesture: CorruptConfirmGesture | null = null;
  private pendingDomTouchCompat: PendingDomTouchCompatState | null = null;
  private suppressCurrentDerivedCompatPress = false;
  private lastObservedCorruptPreviewKey: string | null = null;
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
    this.viewInstanceId = ++FormalShellView.nextViewInstanceId;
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
    const onNodeTouchStart = (event: EventTouch) => {
      this.handleConfirmTouchStart(event);
    };
    const onNodeTouchMove = (event: EventTouch) => {
      this.handleConfirmTouchMove(event);
    };
    const onNodeTouchCancel = (event: EventTouch) => {
      this.handleConfirmTouchCancel(event);
    };
    const onNodeMouseDown = (event: EventMouse) => {
      this.handleConfirmMouseDown(event);
    };
    const onNodeMouseMove = (event: EventMouse) => {
      this.handleConfirmMouseMove(event);
    };
    const onNodeMouseUp = (event: EventMouse) => {
      this.handleGlobalMouseUp(event);
    };
    const onNodeMouseLeave = () => {
      this.cancelActiveConfirmGesture('MOUSE_LEAVE');
    };
    const confirmNode = this.btnConfirmCorrupt.node;
    confirmNode.on(Node.EventType.TOUCH_START, onNodeTouchStart);
    confirmNode.on(Node.EventType.TOUCH_MOVE, onNodeTouchMove);
    confirmNode.on(Node.EventType.TOUCH_CANCEL, onNodeTouchCancel);
    confirmNode.on(Node.EventType.MOUSE_DOWN, onNodeMouseDown);
    confirmNode.on(Node.EventType.MOUSE_MOVE, onNodeMouseMove);
    confirmNode.on(Node.EventType.MOUSE_UP, onNodeMouseUp);
    confirmNode.on(Node.EventType.MOUSE_LEAVE, onNodeMouseLeave);

    const onGlobalTouchMove = (event: EventTouch) => {
      this.handleConfirmTouchMove(event);
    };
    const onGlobalTouchEnd = (event: EventTouch) => {
      this.handleGlobalTouchEnd(event);
    };
    const onGlobalTouchCancel = (event: EventTouch) => {
      this.handleConfirmTouchCancel(event);
    };
    const onGlobalMouseMove = (event: EventMouse) => {
      this.handleConfirmMouseMove(event);
    };
    const onGlobalMouseUp = (event: EventMouse) => {
      this.handleGlobalMouseUp(event);
    };
    input.on(Input.EventType.TOUCH_MOVE, onGlobalTouchMove);
    input.on(Input.EventType.TOUCH_END, onGlobalTouchEnd);
    input.on(Input.EventType.TOUCH_CANCEL, onGlobalTouchCancel);
    input.on(Input.EventType.MOUSE_MOVE, onGlobalMouseMove);
    input.on(Input.EventType.MOUSE_UP, onGlobalMouseUp);

    this.unsubscribers.push(() => {
      if (isValid(confirmNode, true)) {
        confirmNode.off(Node.EventType.TOUCH_START, onNodeTouchStart);
        confirmNode.off(Node.EventType.TOUCH_MOVE, onNodeTouchMove);
        confirmNode.off(Node.EventType.TOUCH_CANCEL, onNodeTouchCancel);
        confirmNode.off(Node.EventType.MOUSE_DOWN, onNodeMouseDown);
        confirmNode.off(Node.EventType.MOUSE_MOVE, onNodeMouseMove);
        confirmNode.off(Node.EventType.MOUSE_UP, onNodeMouseUp);
        confirmNode.off(Node.EventType.MOUSE_LEAVE, onNodeMouseLeave);
      }
      try {
        input.off(Input.EventType.TOUCH_MOVE, onGlobalTouchMove);
        input.off(Input.EventType.TOUCH_END, onGlobalTouchEnd);
        input.off(Input.EventType.TOUCH_CANCEL, onGlobalTouchCancel);
        input.off(Input.EventType.MOUSE_MOVE, onGlobalMouseMove);
        input.off(Input.EventType.MOUSE_UP, onGlobalMouseUp);
      } catch {
        // Ignore Cocos input teardown fault.
      }
    });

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

        // R1-02 / R2-02 / R3-04: Invalidate any in-progress confirmation gesture immediately when preview or gate changes.
        const nextPreviewKey = computeCorruptPreviewKey(s.corruptMarkerPreview);
        const observedPreviewChanged =
          this.lastObservedCorruptPreviewKey !== null && this.lastObservedCorruptPreviewKey !== nextPreviewKey;
        this.lastObservedCorruptPreviewKey = nextPreviewKey;
        const gateInvalid =
          !s.canConfirmCorruptMarker ||
          !s.corruptMarkerPreview ||
          !s.corruptMarkerPreview.canConfirmRecovery;
        if (this.pendingDomTouchCompat?.active && (observedPreviewChanged || gateInvalid)) {
          this.pendingDomTouchCompat.invalidated = true;
        }
        const gesture = this.activeConfirmGesture;
        if (gesture !== null) {
          const previewChanged = gesture.previewKey !== nextPreviewKey;
          if (previewChanged || gateInvalid) {
            this.cancelActiveConfirmGesture(previewChanged ? 'PREVIEW_CHANGED' : 'GATE_INVALIDATED');
            if (previewChanged) {
              this.gestureDriftNotice = nextPreviewKey
                ? 'PREVIEW CHANGED: previous confirmation cancelled — review updated target and confirm again.'
                : null;
            }
          }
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
        this.cancelActiveConfirmGesture('PLATFORM_HIDE');
        void this.controller.handlePlatformHide();
      } else if (ev === 'SHOW') {
        void this.controller.handlePlatformShow();
      }
    });
    this.unsubscribers.push(() => {
      unsubLifecycle();
      this.platformLifecycle.dispose();
    });

    // R1-10 & R2-02: Refresh layout on resize/rotation and cancel active gestures on Web window blur / canvas leave / pointercancel.
    this.boundOnViewportResize = () => {
      if (this.destroyed || !isValid(this.node, true)) return;
      this.cancelActiveConfirmGesture('VIEWPORT_RESIZED');
      const metrics = readLiveCssViewport();
      const platformSafe = readPlatformSafeInsets(metrics.visibleWidth, metrics.visibleHeight);
      this.applyViewport(metrics, platformSafe);
    };
    const onWebWindowBlur = () => {
      this.cancelActiveConfirmGesture('WINDOW_BLUR');
    };
    const onWebPointerCancel = () => {
      this.cancelActiveConfirmGesture('POINTER_CANCEL');
    };
    const onWebCanvasLeave = () => {
      this.cancelActiveConfirmGesture('CANVAS_LEAVE');
    };
    // R3-04: Track Web DOM touch gestures & attribute derived compat mouse events precisely without swallowing independent mouse clicks.
    const onWebCanvasPointerDown = (ev: DomPointerLikeEvent) => {
      if (this.destroyed) return;
      if (ev && ev.pointerType && ev.pointerType !== 'touch') {
        // Real independent mouse/pen press: immediately clear any lingering touch-derived compat state.
        this.pendingDomTouchCompat = null;
        this.suppressCurrentDerivedCompatPress = false;
      }
    };
    const onWebCanvasTouchStart = () => {
      if (this.destroyed) return;
      this.suppressCurrentDerivedCompatPress = false;
      this.pendingDomTouchCompat = {
        touchGestureId: ++this.nextDomTouchGestureId,
        active: true,
        invalidated: false,
        awaitingDerivedCompatMouse: false,
        consumingDerivedCompatMouse: false,
      };
    };
    const onWebCanvasTouchEnd = () => {
      if (this.destroyed) return;
      const compat = this.pendingDomTouchCompat;
      if (!compat || !compat.active) return;
      compat.active = false;
      if (compat.invalidated) {
        compat.awaitingDerivedCompatMouse = true;
      } else {
        this.pendingDomTouchCompat = null;
      }
    };
    const onWebCanvasTouchCancel = () => {
      this.cancelActiveConfirmGesture('DOM_TOUCH_CANCEL');
      const compat = this.pendingDomTouchCompat;
      if (compat && compat.active) {
        compat.active = false;
        compat.invalidated = true;
        compat.awaitingDerivedCompatMouse = true;
      } else {
        this.pendingDomTouchCompat = null;
      }
      this.suppressCurrentDerivedCompatPress = false;
    };
    const onWebCanvasMouseDownCapture = (ev: DomMouseLikeEvent) => {
      if (this.destroyed) return;
      const compat = this.pendingDomTouchCompat;
      if (!compat || !compat.awaitingDerivedCompatMouse) {
        this.suppressCurrentDerivedCompatPress = false;
        return;
      }
      const firesTouch = ev?.sourceCapabilities?.firesTouchEvents;
      if (firesTouch === false) {
        // Explicitly an independent physical mouse event -> clear stale touch compat state and allow arming.
        this.pendingDomTouchCompat = null;
        this.suppressCurrentDerivedCompatPress = false;
        return;
      }
      // Either firesTouchEvents === true (Chromium derived compat mouse) or fallback with no prior pointerdown(mouse):
      // suppress ONLY this derived compat mouse press.
      compat.awaitingDerivedCompatMouse = false;
      compat.consumingDerivedCompatMouse = true;
      this.suppressCurrentDerivedCompatPress = true;
    };
    const onWebCanvasMouseUpCapture = () => {
      const compat = this.pendingDomTouchCompat;
      if (compat && compat.consumingDerivedCompatMouse) {
        this.pendingDomTouchCompat = null;
        this.suppressCurrentDerivedCompatPress = false;
      }
    };
    view.on('canvas-resize', this.boundOnViewportResize);
    const gDom = globalThis as unknown as {
      window?: {
        addEventListener?: (type: string, cb: (ev?: unknown) => void, options?: boolean) => void;
        removeEventListener?: (type: string, cb: (ev?: unknown) => void, options?: boolean) => void;
      };
      document?: {
        getElementById?: (id: string) => {
          addEventListener?: (type: string, cb: (ev?: unknown) => void, options?: boolean) => void;
          removeEventListener?: (type: string, cb: (ev?: unknown) => void, options?: boolean) => void;
        } | null;
      };
    };
    const gameCanvasEl = gDom.document?.getElementById?.('GameCanvas') ?? null;
    if (gDom.window && typeof gDom.window.addEventListener === 'function') {
      gDom.window.addEventListener('resize', this.boundOnViewportResize);
      gDom.window.addEventListener('blur', onWebWindowBlur);
      gDom.window.addEventListener('pointercancel', onWebPointerCancel);
      gDom.window.addEventListener('mouseup', onWebCanvasMouseUpCapture, true);
    }
    if (gameCanvasEl && typeof gameCanvasEl.addEventListener === 'function') {
      gameCanvasEl.addEventListener('mouseleave', onWebCanvasLeave);
      gameCanvasEl.addEventListener('pointerdown', onWebCanvasPointerDown as (ev?: unknown) => void, true);
      gameCanvasEl.addEventListener('touchstart', onWebCanvasTouchStart, true);
      gameCanvasEl.addEventListener('touchend', onWebCanvasTouchEnd, true);
      gameCanvasEl.addEventListener('touchcancel', onWebCanvasTouchCancel, true);
      gameCanvasEl.addEventListener('mousedown', onWebCanvasMouseDownCapture as (ev?: unknown) => void, true);
      gameCanvasEl.addEventListener('mouseup', onWebCanvasMouseUpCapture, true);
    }
    this.unsubscribers.push(() => {
      try {
        view.off('canvas-resize', this.boundOnViewportResize);
      } catch {
        // Ignore view listener teardown fault.
      }
      if (gDom.window && typeof gDom.window.removeEventListener === 'function') {
        gDom.window.removeEventListener('resize', this.boundOnViewportResize);
        gDom.window.removeEventListener('blur', onWebWindowBlur);
        gDom.window.removeEventListener('pointercancel', onWebPointerCancel);
        gDom.window.removeEventListener('mouseup', onWebCanvasMouseUpCapture, true);
      }
      if (gameCanvasEl && typeof gameCanvasEl.removeEventListener === 'function') {
        gameCanvasEl.removeEventListener('mouseleave', onWebCanvasLeave);
        gameCanvasEl.removeEventListener('pointerdown', onWebCanvasPointerDown as (ev?: unknown) => void, true);
        gameCanvasEl.removeEventListener('touchstart', onWebCanvasTouchStart, true);
        gameCanvasEl.removeEventListener('touchend', onWebCanvasTouchEnd, true);
        gameCanvasEl.removeEventListener('touchcancel', onWebCanvasTouchCancel, true);
        gameCanvasEl.removeEventListener('mousedown', onWebCanvasMouseDownCapture as (ev?: unknown) => void, true);
        gameCanvasEl.removeEventListener('mouseup', onWebCanvasMouseUpCapture, true);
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
    this.cancelActiveConfirmGesture('VIEW_DISPOSED');
    this.activeConfirmGesture = null;
    this.pendingDomTouchCompat = null;
    this.suppressCurrentDerivedCompatPress = false;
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

  private isPointInsideConfirmButton(location: Vec2 | null | undefined, windowId?: number): boolean {
    if (this.destroyed || !isValid(this.node, true) || !isValid(this.btnConfirmCorrupt.node, true)) {
      return false;
    }
    if (!location) return false;
    const tf = this.btnConfirmCorrupt.node.getComponent(UITransform);
    if (!tf) return false;
    return tf.hitTest(location, windowId);
  }

  private cancelActiveConfirmGesture(reason: string): void {
    if (this.pendingDomTouchCompat?.active) {
      this.pendingDomTouchCompat.invalidated = true;
    }
    const gesture = this.activeConfirmGesture;
    if (!gesture) return;
    if (gesture.status === 'ARMED') {
      gesture.status = 'CANCELLED';
      gesture.cancelReason = reason;
      gesture.confirmation = null;
    } else if (gesture.confirmation !== null) {
      gesture.confirmation = null;
    }
  }

  private handleConfirmTouchStart(event: EventTouch): void {
    if (this.suppressCurrentDerivedCompatPress) {
      return;
    }
    if (this.destroyed || !isValid(this.node, true) || !this.btnConfirmCorrupt.button.interactable) {
      this.cancelActiveConfirmGesture('GATE_DISABLED');
      return;
    }
    const touch = event.touch;
    if (touch && !this.isPointInsideConfirmButton(touch.getLocation(), event.windowId)) {
      return;
    }
    const incomingTouchId = touch ? touch.getID() : null;
    const existing = this.activeConfirmGesture;
    if (existing !== null) {
      // Paired simulated touch-start after mouse-down for the same physical press: never re-arm or resurrect.
      if (!existing.sawTouchStart) {
        existing.sawTouchStart = true;
        if (existing.touchId === null) {
          existing.touchId = incomingTouchId;
        }
        return;
      }
      // Second simultaneous touch finger while primary touch is active: cancel and refuse hijack.
      if (
        existing.source === 'TOUCH' &&
        existing.touchId !== null &&
        incomingTouchId !== null &&
        incomingTouchId !== existing.touchId
      ) {
        this.cancelActiveConfirmGesture('MULTI_TOUCH_CONFLICT');
        return;
      }
    }

    const s = this.controller.getState();
    const p = s.corruptMarkerPreview;
    const key = computeCorruptPreviewKey(p);
    if (!s.canConfirmCorruptMarker || !p || !p.canConfirmRecovery || !key) {
      this.cancelActiveConfirmGesture('NO_CONFIRMABLE_PREVIEW');
      return;
    }

    this.activeConfirmGesture = {
      gestureId: ++this.nextGestureId,
      viewInstanceId: this.viewInstanceId,
      source: 'TOUCH',
      touchId: incomingTouchId,
      sawTouchStart: true,
      sawMouseDown: false,
      previewKey: key,
      confirmation: p.confirmation,
      status: 'ARMED',
      cancelReason: null,
    };
    this.gestureDriftNotice = null;
  }

  private handleConfirmMouseDown(event: EventMouse): void {
    if (event.getButton() !== EventMouse.BUTTON_LEFT) {
      return;
    }
    if (this.suppressCurrentDerivedCompatPress) {
      return;
    }
    if (this.destroyed || !isValid(this.node, true) || !this.btnConfirmCorrupt.button.interactable) {
      this.cancelActiveConfirmGesture('GATE_DISABLED');
      return;
    }
    if (!this.isPointInsideConfirmButton(event.getLocation(), event.windowId)) {
      return;
    }

    const existing = this.activeConfirmGesture;
    if (existing !== null) {
      // In Cocos Web, mouse-down fires immediately after simulated touch-start for the same physical press.
      // Never re-arm or resurrect a cancelled gesture via the paired mouse-down compatibility event.
      if (!existing.sawMouseDown) {
        existing.sawMouseDown = true;
        return;
      }
    }

    const s = this.controller.getState();
    const p = s.corruptMarkerPreview;
    const key = computeCorruptPreviewKey(p);
    if (!s.canConfirmCorruptMarker || !p || !p.canConfirmRecovery || !key) {
      this.cancelActiveConfirmGesture('NO_CONFIRMABLE_PREVIEW');
      return;
    }

    this.activeConfirmGesture = {
      gestureId: ++this.nextGestureId,
      viewInstanceId: this.viewInstanceId,
      source: 'MOUSE',
      touchId: null,
      sawTouchStart: false,
      sawMouseDown: true,
      previewKey: key,
      confirmation: p.confirmation,
      status: 'ARMED',
      cancelReason: null,
    };
    this.gestureDriftNotice = null;
  }

  private handleConfirmTouchMove(event: EventTouch): void {
    if (this.destroyed || !isValid(this.node, true)) return;
    const gesture = this.activeConfirmGesture;
    if (!gesture || gesture.status !== 'ARMED') return;
    const touch = event.touch;
    if (!touch) return;
    if (gesture.touchId !== null && touch.getID() !== gesture.touchId) {
      return;
    }
    if (!this.isPointInsideConfirmButton(touch.getLocation(), event.windowId)) {
      this.cancelActiveConfirmGesture('TOUCH_MOVED_OUTSIDE');
    }
  }

  private handleConfirmMouseMove(event: EventMouse): void {
    if (this.destroyed || !isValid(this.node, true)) return;
    const gesture = this.activeConfirmGesture;
    if (!gesture || gesture.status !== 'ARMED') return;
    if (!this.isPointInsideConfirmButton(event.getLocation(), event.windowId)) {
      this.cancelActiveConfirmGesture('MOUSE_MOVED_OUTSIDE');
    }
  }

  private handleConfirmTouchCancel(event: EventTouch): void {
    const gesture = this.activeConfirmGesture;
    if (!gesture) return;
    const touchId = event.touch ? event.touch.getID() : null;
    if (gesture.touchId !== null && touchId !== null && touchId !== gesture.touchId) {
      return;
    }
    this.cancelActiveConfirmGesture('TOUCH_CANCEL');
    this.activeConfirmGesture = null;
  }

  private handleGlobalTouchEnd(event: EventTouch): void {
    const gesture = this.activeConfirmGesture;
    if (!gesture) return;
    const touchId = event.touch ? event.touch.getID() : null;
    if (gesture.touchId !== null && touchId !== null && touchId !== gesture.touchId) {
      return;
    }
    // Runs after Node/Button CLICK (priority 1 -> 0); clean up any unconsumed or cancelled gesture.
    this.cancelActiveConfirmGesture('TOUCH_END_WITHOUT_CLICK');
    this.activeConfirmGesture = null;
  }

  private handleGlobalMouseUp(event: EventMouse): void {
    const gesture = this.activeConfirmGesture;
    if (!gesture) return;
    if (event.getButton() !== EventMouse.BUTTON_LEFT && event.getButton() !== EventMouse.BUTTON_MISSING) {
      return;
    }
    if (gesture.sawMouseDown || gesture.source === 'MOUSE') {
      this.cancelActiveConfirmGesture('MOUSE_UP_WITHOUT_CLICK');
      this.activeConfirmGesture = null;
    }
  }

  private handleConfirmCorruptClick(): void {
    const gesture = this.activeConfirmGesture;
    this.activeConfirmGesture = null;

    if (this.destroyed || !isValid(this.node, true) || !this.btnConfirmCorrupt.button.interactable) {
      if (gesture) {
        gesture.status = 'CANCELLED';
        gesture.confirmation = null;
      }
      return;
    }
    const s = this.controller.getState();
    const p = s.corruptMarkerPreview;
    const currentKey = computeCorruptPreviewKey(p);

    if (
      !gesture ||
      gesture.status !== 'ARMED' ||
      gesture.viewInstanceId !== this.viewInstanceId ||
      !gesture.confirmation ||
      !s.canConfirmCorruptMarker ||
      !p ||
      !p.canConfirmRecovery ||
      gesture.previewKey !== currentKey
    ) {
      // Press gesture was cancelled (moved out, touch-cancelled, drifted, hidden, remounted) or never armed -> send 0 requests.
      if (gesture) {
        gesture.status = 'CANCELLED';
        gesture.confirmation = null;
      }
      this.render(s);
      return;
    }

    const boundConfirmation = gesture.confirmation;
    gesture.status = 'CONSUMED';
    gesture.confirmation = null;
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
