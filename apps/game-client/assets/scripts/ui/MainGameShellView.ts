/**
 * FE-002 Portrait Main Game Shell View (Cocos Creator 3.8.8 Code First).
 *
 * Clean thin coordinator over modular panels + FormalAppController + ShellRouter +
 * ViewportSafeArea + RuntimeLifecycleProvider + GameForegroundTicker:
 * - Portrait 720x1280 design canvas with automatic safe-area scaling
 * - Mandatory status preemption (FROZEN/ERROR/RECOVERING -> recovery, DELETED -> deleted,
 *   INITIALIZING/MIGRATING/OFFLINE_SETTLING -> boot)
 * - 10 functional tabs without interrupting or resetting active fishing on tab switches
 * - Stops foreground ticking on HIDE / non-RUNNING; detaches all subscriptions on dispose/destroy
 */
import {
  _decorator,
  Component,
  isValid,
  Label,
  Node,
  sys,
  UITransform,
  Vec3,
  view,
} from 'cc';
import { RUN_STATE_TEXT } from '../app/ErrorMessages';
import type { FormalAppController, ShellViewState } from '../app/FormalAppController';
import { GameForegroundTicker } from '../app/GameForegroundTicker';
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
  type ButtonHandle,
  type UiAssets,
} from './CodeFirstFactory';
import { ConfirmDialog } from './ConfirmDialog';
import { GAME_THEME } from './GameTheme';
import { AdsPanel } from './panels/AdsPanel';
import { AquariumPanel } from './panels/AquariumPanel';
import { CollectionPanel } from './panels/CollectionPanel';
import { FishingMainPanel } from './panels/FishingMainPanel';
import { GearAndRegionPanel } from './panels/GearAndRegionPanel';
import { PANEL_HEIGHT, PANEL_WIDTH, setButtonVisualState, type GamePanel, type PanelHostContext } from './panels/PanelTypes';
import { PoliciesPanel } from './panels/PoliciesPanel';
import { SaveAndReportsPanel } from './panels/SaveAndReportsPanel';
import { ShopPanel } from './panels/ShopPanel';
import { StatsPanel } from './panels/StatsPanel';
import { WarehousePanel } from './panels/WarehousePanel';

const { ccclass } = _decorator;

const SHELL_WIDTH = 720;
const SHELL_HEIGHT = 1280;

@ccclass('MainGameShellLifecycle')
class MainGameShellLifecycle extends Component {
  onDestroyedCallback: (() => void) | null = null;

  protected onDestroy(): void {
    const cb = this.onDestroyedCallback;
    this.onDestroyedCallback = null;
    cb?.();
  }
}

interface NavTabSpec {
  readonly id: ShellPageId;
  readonly label: string;
}

const NAV_ROW_1: readonly NavTabSpec[] = [
  { id: 'home', label: '垂钓' },
  { id: 'gear', label: '装备/地区' },
  { id: 'stats', label: '属性' },
  { id: 'shop', label: '商店' },
  { id: 'warehouse', label: '仓库' },
];

const NAV_ROW_2: readonly NavTabSpec[] = [
  { id: 'aquarium', label: '水族馆' },
  { id: 'policies', label: '策略' },
  { id: 'collection', label: '图鉴/纪录' },
  { id: 'ads', label: '广告' },
  { id: 'reports', label: '存档/报告' },
];

function readLiveViewport(): { visibleWidth: number; visibleHeight: number } {
  const g = globalThis as unknown as { window?: { innerWidth?: number; innerHeight?: number } };
  if (g.window && (g.window.innerWidth ?? 0) > 0 && (g.window.innerHeight ?? 0) > 0) {
    return {
      visibleWidth: Math.round(g.window.innerWidth!),
      visibleHeight: Math.round(g.window.innerHeight!),
    };
  }
  const vis = view.getVisibleSize();
  return {
    visibleWidth: Math.max(1, Math.round(vis.width || 390)),
    visibleHeight: Math.max(1, Math.round(vis.height || 844)),
  };
}

function readDomCanvasRect(): { left: number; top: number; width: number; height: number } | null {
  const g = globalThis as unknown as {
    document?: { getElementById?: (id: string) => { getBoundingClientRect?: () => DOMRect } | null };
  };
  const rect = g.document?.getElementById?.('GameCanvas')?.getBoundingClientRect?.();
  if (!rect || rect.width <= 0 || rect.height <= 0) return null;
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

function readPlatformSafeInsets(visibleWidth: number, visibleHeight: number): Partial<SafeAreaInsets> {
  try {
    if (typeof sys.getSafeAreaRect === 'function') {
      const safeRect = sys.getSafeAreaRect();
      const vis = view.getVisibleSize();
      if (safeRect && vis && vis.width > 0 && vis.height > 0) {
        const sx = visibleWidth / vis.width;
        const sy = visibleHeight / vis.height;
        return {
          left: Math.max(0, Math.round(safeRect.x * sx)),
          bottom: Math.max(0, Math.round(safeRect.y * sy)),
          right: Math.max(0, Math.round((vis.width - (safeRect.x + safeRect.width)) * sx)),
          top: Math.max(0, Math.round((vis.height - (safeRect.y + safeRect.height)) * sy)),
        };
      }
    }
  } catch {
    // Fallback to zero insets
  }
  return {};
}

export interface MainGameShellViewOptions {
  readonly blockedReasons?: readonly string[];
  readonly tickIntervalMs?: number;
  readonly enableAutoTicker?: boolean;
  readonly initialViewport?: { readonly visibleWidth: number; readonly visibleHeight: number };
  readonly initialSafeArea?: Partial<SafeAreaInsets>;
}

export class MainGameShellView {
  readonly node: Node;
  readonly dialog: ConfirmDialog;
  readonly ticker: GameForegroundTicker;
  readonly platformLifecycle: RuntimeLifecycleProvider;

  private readonly controller: FormalAppController;
  private readonly router: ShellRouter;
  private readonly blockedReasons: readonly string[];

  private readonly headerTitleLabel: Label;
  private readonly headerMetaLabel: Label;
  private readonly blockedBannerCard: Node;
  private readonly blockedBannerLabel: Label;
  private readonly panelHost: Node;
  private readonly panels = new Map<ShellPageId, GamePanel>();
  private readonly navButtons = new Map<ShellPageId, ButtonHandle>();
  private readonly unsubscribers: UnsubscribeFn[] = [];
  private readonly boundOnResize: () => void;

  private layout: ViewportSafeAreaLayout;
  private destroyed = false;

  constructor(
    assets: UiAssets,
    controller: FormalAppController,
    router: ShellRouter,
    options: MainGameShellViewOptions = {}
  ) {
    this.controller = controller;
    this.router = router;
    this.blockedReasons = options.blockedReasons ?? [];
    const initVp = options.initialViewport ?? readLiveViewport();
    this.layout = computeViewportSafeAreaLayout(initVp, options.initialSafeArea, SHELL_WIDTH, SHELL_HEIGHT);

    this.node = createUiNode('MainGameShellRoot', SHELL_WIDTH, SHELL_HEIGHT);
    const lc = this.node.addComponent(MainGameShellLifecycle);
    lc.onDestroyedCallback = () => this.dispose();

    const bg = createPanel('MainGameBg', SHELL_WIDTH, SHELL_HEIGHT, GAME_THEME.bg, assets.whiteFrame);
    this.node.addChild(bg);

    // 1. Top Status Header (height 118)
    const header = createPanel('MainHeader', SHELL_WIDTH, 118, GAME_THEME.headerBg, assets.whiteFrame);
    header.setPosition(0, SHELL_HEIGHT / 2 - 59, 0);
    const { node: hTitleNode, label: hTitle } = createLabel('MainHeaderTitle', '休闲挂机钓鱼', {
      fontSize: 22,
      width: 684,
      height: 32,
      color: GAME_THEME.accentText,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    hTitleNode.setPosition(0, 22, 0);
    const { node: hMetaNode, label: hMeta } = createLabel('MainHeaderMeta', '初始化中...', {
      fontSize: 15,
      lineHeight: 22,
      width: 684,
      height: 48,
      color: GAME_THEME.primaryText,
      overflow: Label.Overflow.SHRINK,
    });
    hMetaNode.setPosition(0, -22, 0);
    this.headerTitleLabel = hTitle;
    this.headerMetaLabel = hMeta;
    header.addChild(hTitleNode);
    header.addChild(hMetaNode);
    this.node.addChild(header);

    // 2. Center Panel Host (height 920)
    this.panelHost = createUiNode('MainPanelHost', PANEL_WIDTH, PANEL_HEIGHT);
    this.panelHost.setPosition(0, 14, 0);
    this.node.addChild(this.panelHost);

    // Blocked Production Overlay Card inside panelHost (only active when PRODUCTION_UNBOUND)
    this.blockedBannerCard = createPanel('ProductionBlockedCard', 676, 460, GAME_THEME.cardBg, assets.whiteFrame);
    const { node: bTitle } = createLabel('BlockedTitle', '正式发行模式 — 业务装配已安全阻断', {
      fontSize: 23,
      width: 640,
      height: 36,
      color: GAME_THEME.warnText,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    bTitle.setPosition(0, 180, 0);
    const { node: bBodyNode, label: bBody } = createLabel('BlockedBody', '', {
      fontSize: 16,
      lineHeight: 25,
      width: 640,
      height: 340,
      color: GAME_THEME.primaryText,
      overflow: Label.Overflow.SHRINK,
    });
    bBody.verticalAlign = Label.VerticalAlign.TOP;
    bBodyNode.setPosition(0, -24, 0);
    this.blockedBannerLabel = bBody;
    this.blockedBannerCard.addChild(bTitle);
    this.blockedBannerCard.addChild(bBodyNode);
    this.blockedBannerCard.active = false;

    // 3. Bottom Navigation Bar (height 126, 2 compact rows)
    const navBar = createPanel('MainBottomNav', SHELL_WIDTH, 126, GAME_THEME.navBg, assets.whiteFrame);
    navBar.setPosition(0, -SHELL_HEIGHT / 2 + 63, 0);
    const { node: navCol, layout: navColLayout } = createLayoutContainer('NavCol', 704, 114, 'VERTICAL', 8, 6, false);
    const buildNavRow = (name: string, specs: readonly NavTabSpec[]) => {
      const { node: row, layout: rowLayout } = createLayoutContainer(name, 700, 48, 'HORIZONTAL', 6, 0, false);
      for (const spec of specs) {
        const btn = createButton(
          `NavBtn_${spec.id}`,
          spec.label,
          135,
          46,
          GAME_THEME.navBtn,
          assets.whiteFrame,
          () => {
            if (this.destroyed) return;
            const s = this.controller.getState();
            if (this.isMandatoryStatusRoute(s.recommendedRoute) && spec.id !== 'reports') return;
            this.router.navigate(spec.id);
          },
          16
        );
        this.navButtons.set(spec.id, btn);
        row.addChild(btn.node);
      }
      rowLayout.updateLayout();
      return row;
    };
    navCol.addChild(buildNavRow('NavRow1', NAV_ROW_1));
    navCol.addChild(buildNavRow('NavRow2', NAV_ROW_2));
    navColLayout.updateLayout();
    navBar.addChild(navCol);
    this.node.addChild(navBar);

    // 4. Shared Confirm & Detail Dialog
    this.dialog = new ConfirmDialog(this.node, SHELL_WIDTH, SHELL_HEIGHT, assets);

    // 5. Instantiate Modular Panels
    const panelCtx: PanelHostContext = {
      assets,
      controller: this.controller,
      router: this.router,
      dialog: this.dialog,
    };
    const panelList: GamePanel[] = [
      new FishingMainPanel(panelCtx),
      new GearAndRegionPanel(panelCtx),
      new StatsPanel(panelCtx),
      new ShopPanel(panelCtx),
      new WarehousePanel(panelCtx),
      new AquariumPanel(panelCtx),
      new PoliciesPanel(panelCtx),
      new CollectionPanel(panelCtx),
      new AdsPanel(panelCtx),
      new SaveAndReportsPanel(panelCtx),
    ];
    for (const panel of panelList) {
      this.panels.set(panel.id, panel);
      panel.node.active = false;
      this.panelHost.addChild(panel.node);
    }
    this.panelHost.addChild(this.blockedBannerCard);

    // Register all ShellPageIds on router
    const allRoutes: ShellPageId[] = [
      'boot', 'home', 'gear', 'stats', 'shop', 'warehouse',
      'aquarium', 'policies', 'collection', 'ads', 'reports', 'recovery', 'deleted',
    ];
    for (const r of allRoutes) {
      if (!this.router.hasPage(r)) {
        this.router.register({ id: r, onEnter: () => {}, onReenter: () => {} });
      }
    }

    // 6. Single Foreground Ticker (never stops on tab change; stops on HIDE/non-RUNNING/destroy)
    this.ticker = new GameForegroundTicker(this.controller, { intervalMs: options.tickIntervalMs ?? 250 });

    // 7. Single Platform Lifecycle Provider
    this.platformLifecycle = new RuntimeLifecycleProvider();
    const unsubLc = this.platformLifecycle.subscribe((ev) => {
      if (this.destroyed || this.controller.isDestroyed()) return;
      if (ev === 'HIDE') {
        this.ticker.setForeground(false);
        void this.controller.handlePlatformHide();
      } else if (ev === 'SHOW') {
        this.ticker.setForeground(true);
        void this.controller.handlePlatformShow();
      }
    });
    this.unsubscribers.push(() => {
      unsubLc();
      this.platformLifecycle.dispose();
    });

    // 8. Controller & Router subscriptions
    this.unsubscribers.push(
      this.controller.subscribe((s) => {
        if (this.destroyed || !isValid(this.node, true)) return;
        this.syncRouteForState(s);
        this.render(s);
      })
    );
    this.unsubscribers.push(
      this.router.subscribe(() => {
        if (this.destroyed || !isValid(this.node, true)) return;
        this.render(this.controller.getState());
      })
    );

    // 9. Viewport & safe-area listener
    this.boundOnResize = () => {
      if (this.destroyed || !isValid(this.node, true)) return;
      const vp = readLiveViewport();
      this.applyViewport(vp, readPlatformSafeInsets(vp.visibleWidth, vp.visibleHeight));
    };
    view.on('canvas-resize', this.boundOnResize);
    const gWin = (globalThis as unknown as { window?: Window }).window;
    gWin?.addEventListener?.('resize', this.boundOnResize);
    this.unsubscribers.push(() => {
      try {
        view.off('canvas-resize', this.boundOnResize);
      } catch {
        // ignore
      }
      gWin?.removeEventListener?.('resize', this.boundOnResize);
    });

    this.router.navigate(this.controller.getState().recommendedRoute);
    this.applyViewport(initVp, options.initialSafeArea);
    this.render(this.controller.getState());
    if (options.enableAutoTicker !== false) {
      this.ticker.start();
    }
  }

  private isMandatoryStatusRoute(route: ShellPageId): boolean {
    return route === 'recovery' || route === 'deleted' || route === 'boot';
  }

  private syncRouteForState(s: ShellViewState): void {
    const cur = this.router.getCurrentId();
    if (this.isMandatoryStatusRoute(s.recommendedRoute)) {
      if (cur !== s.recommendedRoute) {
        this.router.replace(s.recommendedRoute);
      }
      return;
    }
    if (cur === null || this.isMandatoryStatusRoute(cur)) {
      this.router.replace('home');
    }
  }

  private resolvePanelForRoute(route: ShellPageId): GamePanel | undefined {
    if (route === 'recovery' || route === 'deleted' || route === 'boot') {
      return this.panels.get('reports');
    }
    return this.panels.get(route) ?? this.panels.get('home');
  }

  applyViewport(
    metrics: { visibleWidth: number; visibleHeight: number },
    safeArea?: Partial<SafeAreaInsets>
  ): ViewportSafeAreaLayout {
    if (this.destroyed || !isValid(this.node, true)) return this.layout;
    this.layout = computeViewportSafeAreaLayout(metrics, safeArea, SHELL_WIDTH, SHELL_HEIGHT);
    const vis = view.getVisibleSize();
    const domRect = readDomCanvasRect();
    const tr = computeCanvasSafeTransform({
      visibleCssWidth: this.layout.visibleWidth,
      visibleCssHeight: this.layout.visibleHeight,
      safeInsets: this.layout.safeInsets,
      canvasVisibleWidth: Math.max(1, vis.width || SHELL_WIDTH),
      canvasVisibleHeight: Math.max(1, vis.height || SHELL_HEIGHT),
      contentWidth: SHELL_WIDTH,
      contentHeight: SHELL_HEIGHT,
      canvasRectLeft: domRect?.left,
      canvasRectTop: domRect?.top,
      canvasRectWidth: domRect?.width,
      canvasRectHeight: domRect?.height,
      marginRatio: 0.99,
    });
    this.node.setScale(new Vec3(tr.scale, tr.scale, 1));
    this.node.setPosition(tr.offsetX, tr.offsetY, 0);
    return this.layout;
  }

  navigateTo(route: ShellPageId): boolean {
    if (this.destroyed) return false;
    return this.router.navigate(route);
  }

  private render(s: ShellViewState): void {
    if (this.destroyed || !isValid(this.node, true)) return;
    const route = this.router.getCurrentId() ?? s.recommendedRoute;

    const modeBadge =
      s.bindingMode === 'EXPLICIT_DEV_REAL_ENGINE'
        ? '[DEV 隔离装配 · 真引擎]'
        : s.bindingMode === 'PRODUCTION_REAL'
          ? '[正式模式]'
          : '[正式模式 · 已阻断]';
    this.headerTitleLabel.string = `休闲挂机钓鱼  ${modeBadge}`;

    const lv = s.player ? `Lv.${s.player.level}` : 'Lv.-';
    const gold = s.player ? `${s.player.gold}金` : '-金';
    this.headerMetaLabel.string = [
      `${lv} | ${gold} | 运行态:${RUN_STATE_TEXT[s.runState]} | 存储:${s.persistence.status}`,
      `逻辑版本:rev=${s.revision} | 下一序号:${s.nextSeq} | 路由:${route} | 订阅更新:${s.updateCount}`,
    ].join('\n');

    // Handle PRODUCTION_UNBOUND fail-closed overlay explicitly
    if (s.bindingMode === 'PRODUCTION_UNBOUND') {
      for (const panel of Array.from(this.panels.values())) {
        panel.node.active = false;
      }
      this.blockedBannerCard.active = true;
      this.blockedBannerLabel.string = [
        '当前构建为正式游戏入口，未检测到经批准的正式内容配置与真实持久化实现，已按安全基线阻断运行：',
        '',
        ...this.blockedReasons.map((r) => `• ${r}`),
        '',
        '安全约束：正式发行入口绝不自动回退到 MemorySave、FakeAdCoordinator 或开发测试夹具。',
        '如需执行内部功能联调，请使用独立隔离的开发验证入口（Fe002Dev）。',
      ].join('\n');
      for (const btn of Array.from(this.navButtons.values())) {
        setButtonVisualState(btn, false, GAME_THEME.navBtn);
      }
      return;
    }

    this.blockedBannerCard.active = false;
    const activePanel = this.resolvePanelForRoute(route);
    for (const panel of Array.from(this.panels.values())) {
      const isActive = panel === activePanel;
      panel.node.active = isActive;
      if (isActive) {
        panel.render(s);
      }
    }

    const mandatory = this.isMandatoryStatusRoute(s.recommendedRoute);
    for (const [id, btn] of Array.from(this.navButtons.entries())) {
      const isSelected = id === route || (mandatory && id === 'reports');
      const enabled = !mandatory || id === 'reports';
      setButtonVisualState(
        btn,
        enabled,
        isSelected ? GAME_THEME.navBtnActive : GAME_THEME.navBtn
      );
    }
  }

  getSnapshot(): Record<string, unknown> {
    const s = this.controller.getState();
    const route = this.destroyed ? null : this.router.getCurrentId();
    const panelSnapshots: Record<string, unknown> = {};
    for (const [id, p] of Array.from(this.panels.entries())) {
      if (p.getSummarySnapshot) {
        panelSnapshots[id] = p.getSummarySnapshot();
      }
    }
    return {
      destroyed: this.destroyed,
      bindingMode: s.bindingMode,
      bound: s.bound,
      route,
      recommendedRoute: s.recommendedRoute,
      runState: s.runState,
      revision: s.revision,
      nextSeq: s.nextSeq,
      persistenceStatus: s.persistence.status,
      canDispatchBusinessCommands: s.canDispatchBusinessCommands,
      canStartNewGame: s.canStartNewGame,
      canConfirmCorruptMarker: s.canConfirmCorruptMarker,
      canRecoverStandard: s.canRecoverStandard,
      canRequestDelete: s.canRequestDelete,
      blockedReasons: [...this.blockedReasons],
      tickerRunning: this.ticker.isRunning(),
      tickCount: this.ticker.getTickCount(),
      dialog: this.dialog.getSnapshot(),
      layout: this.layout,
      panels: panelSnapshots,
    };
  }

  dispose(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.ticker.dispose();
    this.dialog.hide();
    const list = this.unsubscribers.splice(0, this.unsubscribers.length);
    for (const fn of list) {
      try {
        fn();
      } catch {
        // isolate cleanup error
      }
    }
    for (const p of Array.from(this.panels.values())) {
      try {
        p.dispose?.();
      } catch {
        // isolate panel dispose error
      }
    }
  }
}
