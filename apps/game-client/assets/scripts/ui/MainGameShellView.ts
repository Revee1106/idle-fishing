/**
 * FE-UI-001 Portrait Healing Storybook Main Game Shell View (Cocos Creator 3.8.8).
 *
 * Refactored from the 10-button dark debug shell to the approved UI-001
 * "清新治愈插画风" 5-tab single-row bottom navigation + capsule-safe top HUD +
 * top-right utility shortcuts, while preserving 100% of FE-003 controller,
 * ShellRouter, ViewportSafeArea, lifecycle, ticker, mandatory preemption, and
 * test snapshot invariants.
 */
import {
  _decorator,
  Button,
  Color,
  Component,
  HorizontalTextAlignment,
  isValid,
  Label,
  Node,
  Sprite,
  sys,
  Vec3,
  view,
} from 'cc';
import { RUN_STATE_TEXT } from '../app/ErrorMessages';
import type { FormalAppController, ShellViewState } from '../app/FormalAppController';
import { GameForegroundTicker } from '../app/GameForegroundTicker';
import type { ShellPageId, ShellRouter, UnsubscribeFn } from '../app/ShellNavigation';
import {
  computeCanvasSafeTransform,
  computeShellResponsiveMetrics,
  computeViewportSafeAreaLayout,
  readPlatformCapsuleRect,
  type MenuButtonCapsuleRect,
  type SafeAreaInsets,
  type ShellResponsiveMetrics,
  type ViewportSafeAreaLayout,
} from '../app/ViewportSafeArea';
import { RuntimeLifecycleProvider } from '../platform/WeChatLifecycleProvider';
import {
  createLabel,
  createLayoutContainer,
  createPanel,
  createUiNode,
  type UiAssets,
} from './CodeFirstFactory';
import { ConfirmDialog } from './ConfirmDialog';
import { GAME_THEME, HEALING_COLORS } from './GameTheme';
import { AdsPanel } from './panels/AdsPanel';
import { AquariumPanel } from './panels/AquariumPanel';
import { CollectionPanel } from './panels/CollectionPanel';
import { FishingMainPanel } from './panels/FishingMainPanel';
import { GearAndRegionPanel } from './panels/GearAndRegionPanel';
import { PANEL_HEIGHT, PANEL_WIDTH, type GamePanel, type PanelHostContext } from './panels/PanelTypes';
import { PoliciesPanel } from './panels/PoliciesPanel';
import { SaveAndReportsPanel } from './panels/SaveAndReportsPanel';
import { ShopPanel } from './panels/ShopPanel';
import { StatsPanel } from './panels/StatsPanel';
import { WarehousePanel } from './panels/WarehousePanel';
import { HealingArtLoader, type HealingArtKey } from './panels/ui-kit/HealingArtLoader';
import {
  applyHealingSprite,
  createHealingButton,
  createHealingCard,
  createNavTabButton,
  type HealingButtonHandle,
  type HealingCardHandle,
  type NavTabButtonHandle,
} from './panels/ui-kit/HealingComponents';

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

interface PrimaryNavSpec {
  readonly id: ShellPageId;
  readonly label: string;
  readonly iconKey: HealingArtKey;
}

const PRIMARY_NAV: readonly PrimaryNavSpec[] = [
  { id: 'home', label: '垂钓', iconKey: 'icon_nav_home' },
  { id: 'warehouse', label: '鱼护', iconKey: 'icon_nav_keep' },
  { id: 'gear', label: '钓具', iconKey: 'icon_nav_gear' },
  { id: 'shop', label: '商店', iconKey: 'icon_nav_shop' },
  { id: 'collection', label: '收藏', iconKey: 'icon_nav_collection' },
];

interface UtilityBtnSpec {
  readonly id: ShellPageId;
  readonly label: string;
  readonly iconKey: HealingArtKey;
}

const TOP_UTILITIES: readonly UtilityBtnSpec[] = [
  { id: 'reports', label: '简报', iconKey: 'icon_report' },
  { id: 'policies', label: '策略', iconKey: 'icon_policy' },
  { id: 'ads', label: '权益', iconKey: 'icon_settings' },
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
  readonly initialCapsuleRect?: Partial<MenuButtonCapsuleRect> | null;
}

export class MainGameShellView {
  readonly node: Node;
  readonly dialog: ConfirmDialog;
  readonly ticker: GameForegroundTicker;
  readonly platformLifecycle: RuntimeLifecycleProvider;

  private readonly assets: UiAssets;
  private readonly artLoader: HealingArtLoader;
  private readonly ownsArtLoader: boolean;
  private readonly controller: FormalAppController;
  private readonly router: ShellRouter;
  private readonly blockedReasons: readonly string[];

  private readonly headerBackdrop: Node;
  private readonly headerBackdropSprite: Sprite;
  private readonly playerPillCard: HealingCardHandle;
  private readonly playerPillNode: Node;
  private readonly lvBadgeSprite: Sprite;
  private readonly headerLevelLabel: Label;
  private readonly headerGoldLabel: Label;
  private readonly headerCoinSprite: Sprite;
  private readonly headerUnspentDot: Node;
  private readonly headerStatusLabel: Label;

  private readonly utilityCol: Node;
  private readonly utilityButtons = new Map<
    ShellPageId,
    { node: Node; card: HealingCardHandle; btn: Button; icon: Sprite; label: Label }
  >();
  private readonly subTabStrip: Node;
  private readonly subBtnLeft: HealingButtonHandle;
  private readonly subBtnRight: HealingButtonHandle;

  private readonly blockedCardHandle: HealingCardHandle;
  private readonly blockedBannerCard: Node;
  private readonly blockedBannerLabel: Label;
  private readonly panelHost: Node;
  private readonly panels = new Map<ShellPageId, GamePanel>();
  private readonly navButtons = new Map<ShellPageId, NavTabButtonHandle>();
  private readonly unsubscribers: UnsubscribeFn[] = [];
  private readonly boundOnResize: () => void;

  private layout: ViewportSafeAreaLayout;
  private responsiveMetrics: ShellResponsiveMetrics;
  private capsuleOverride: Partial<MenuButtonCapsuleRect> | null;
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
    this.capsuleOverride = options.initialCapsuleRect ?? null;

    if (assets.artLoader) {
      this.artLoader = assets.artLoader;
      this.ownsArtLoader = false;
    } else {
      this.artLoader = new HealingArtLoader();
      this.ownsArtLoader = true;
    }
    this.assets = { ...assets, artLoader: this.artLoader };
    this.artLoader.startLoadAll();

    const initVp = options.initialViewport ?? readLiveViewport();
    const capsule = readPlatformCapsuleRect(this.capsuleOverride);
    this.layout = computeViewportSafeAreaLayout(initVp, options.initialSafeArea, SHELL_WIDTH, SHELL_HEIGHT);
    this.responsiveMetrics = computeShellResponsiveMetrics(
      initVp,
      options.initialSafeArea,
      capsule,
      SHELL_WIDTH,
      SHELL_HEIGHT
    );

    this.node = createUiNode('MainGameShellRoot', SHELL_WIDTH, SHELL_HEIGHT);
    const lc = this.node.addComponent(MainGameShellLifecycle);
    lc.onDestroyedCallback = () => this.dispose();

    const bg = createPanel('MainGameBg', SHELL_WIDTH, SHELL_HEIGHT, GAME_THEME.bg, this.assets.whiteFrame);
    this.node.addChild(bg);

    // 1. Center Panel Host (mounted first so floating Top HUD & Bottom Nav layer cleanly above home scenery)
    this.panelHost = createUiNode('MainPanelHost', PANEL_WIDTH, PANEL_HEIGHT);
    this.panelHost.setPosition(0, -4, 0);
    this.node.addChild(this.panelHost);

    // Blocked Production Overlay Card inside panelHost (only active when PRODUCTION_UNBOUND)
    this.blockedCardHandle = createHealingCard(
      'ProductionBlockedCard',
      676,
      480,
      this.assets,
      this.artLoader,
      'CREAM'
    );
    this.blockedBannerCard = this.blockedCardHandle.node;
    const { node: bTitle } = createLabel('BlockedTitle', '正式版本暂未就绪 — 已安全保护', {
      fontSize: 25,
      width: 636,
      height: 38,
      color: GAME_THEME.warnText,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    bTitle.setPosition(0, 192, 0);
    const { node: bBodyNode, label: bBody } = createLabel('BlockedBody', '', {
      fontSize: 18,
      lineHeight: 27,
      width: 636,
      height: 350,
      color: GAME_THEME.primaryText,
      overflow: Label.Overflow.SHRINK,
    });
    bBody.verticalAlign = Label.VerticalAlign.TOP;
    bBodyNode.setPosition(0, -24, 0);
    this.blockedBannerLabel = bBody;
    this.blockedBannerCard.addChild(bTitle);
    this.blockedBannerCard.addChild(bBodyNode);
    this.blockedBannerCard.active = false;

    // 2. Top Header Backdrop (opaque warm cream on secondary panels, hidden on home)
    this.headerBackdrop = createPanel('MainHeader', SHELL_WIDTH, 184, GAME_THEME.headerBg, this.assets.whiteFrame);
    this.headerBackdrop.setPosition(0, SHELL_HEIGHT / 2 - 92, 0);
    this.headerBackdropSprite = this.headerBackdrop.getComponent(Sprite)!;
    this.node.addChild(this.headerBackdrop);

    // 2a. Top-Left Frosted Player Pill (Lv + Gold + Unspent Point Dot) -> navigates to Stats
    this.playerPillCard = createHealingCard('HeaderPlayerPill', 308, 66, this.assets, this.artLoader, 'PILL');
    this.playerPillNode = this.playerPillCard.node;
    this.playerPillNode.setPosition(-SHELL_WIDTH / 2 + 168, SHELL_HEIGHT / 2 - 66, 0);
    const pillBtn = this.playerPillNode.addComponent(Button);
    pillBtn.transition = Button.Transition.SCALE;
    pillBtn.zoomScale = 0.97;
    pillBtn.target = this.playerPillNode;
    this.playerPillNode.on(Button.EventType.CLICK, () => {
      if (this.destroyed) return;
      const s = this.controller.getState();
      if (this.isMandatoryStatusRoute(s.recommendedRoute)) return;
      this.router.navigate('stats');
    });
    this.node.addChild(this.playerPillNode);

    const lvBadge = createPanel('HeaderLvCircle', 68, 44, HEALING_COLORS.mintDeep, this.assets.whiteFrame);
    this.lvBadgeSprite = lvBadge.getComponent(Sprite)!;
    applyHealingSprite(
      this.lvBadgeSprite,
      this.artLoader.getFrame('ui_btn_mint'),
      this.assets.whiteFrame,
      HEALING_COLORS.mintDeep,
      true
    );
    lvBadge.setPosition(-106, 0, 0);
    const { node: lvNode, label: lvLabel } = createLabel('MainHeaderLv', 'Lv.-', {
      fontSize: 20,
      width: 64,
      height: 32,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.buttonTextLight,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    this.headerLevelLabel = lvLabel;
    lvBadge.addChild(lvNode);
    this.playerPillNode.addChild(lvBadge);

    this.headerUnspentDot = createPanel('HeaderUnspentDot', 14, 14, HEALING_COLORS.apricotCoral, this.assets.whiteFrame);
    this.headerUnspentDot.setPosition(-76, 18, 0);
    this.headerUnspentDot.active = false;
    this.playerPillNode.addChild(this.headerUnspentDot);

    const coinNode = createUiNode('HeaderCoinIcon', 32, 32);
    coinNode.setPosition(-42, 0, 0);
    this.headerCoinSprite = coinNode.addComponent(Sprite);
    this.headerCoinSprite.type = Sprite.Type.SIMPLE;
    this.headerCoinSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.headerCoinSprite.spriteFrame = this.assets.whiteFrame;
    this.headerCoinSprite.color = HEALING_COLORS.honeyGold.clone();
    this.playerPillNode.addChild(coinNode);

    const { node: goldNode, label: goldLabel } = createLabel('MainHeaderTitle', '- 金', {
      fontSize: 24,
      width: 120,
      height: 34,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    goldNode.setPosition(42, 0, 0);
    this.headerGoldLabel = goldLabel;
    this.playerPillNode.addChild(goldNode);

    const { node: statusNode, label: statusLabel } = createLabel('MainHeaderMeta', '', {
      fontSize: 16,
      width: 308,
      height: 24,
      color: GAME_THEME.warnText,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    statusNode.setPosition(-SHELL_WIDTH / 2 + 168, SHELL_HEIGHT / 2 - 110, 0);
    this.headerStatusLabel = statusLabel;
    this.node.addChild(statusNode);

    // 2b. Top-Right Utility Shortcuts (strictly placed BELOW WeChat menu capsule rect)
    this.utilityCol = createUiNode('TopUtilityCol', 274, 56);
    this.utilityCol.setPosition(SHELL_WIDTH / 2 - 152, this.responsiveMetrics.utilityButtonsTopY - 22, 0);
    this.node.addChild(this.utilityCol);

    const { node: utilRow, layout: utilRowLayout } = createLayoutContainer(
      'TopUtilityRow',
      274,
      54,
      'HORIZONTAL',
      8,
      0,
      false
    );
    this.utilityCol.addChild(utilRow);

    for (const spec of TOP_UTILITIES) {
      const card = createHealingCard(`NavBtn_${spec.id}`, 86, 52, this.assets, this.artLoader, 'PILL');
      const btn = card.node.addComponent(Button);
      btn.transition = Button.Transition.SCALE;
      btn.zoomScale = 0.95;
      btn.target = card.node;

      const icNode = createUiNode(`NavBtn_${spec.id}_Icon`, 22, 22);
      icNode.setPosition(-23, 0, 0);
      const icSprite = icNode.addComponent(Sprite);
      icSprite.type = Sprite.Type.SIMPLE;
      icSprite.sizeMode = Sprite.SizeMode.CUSTOM;
      icSprite.spriteFrame = this.assets.whiteFrame;
      icSprite.color = HEALING_COLORS.mintDeep.clone();
      card.node.addChild(icNode);

      const { node: lblNode, label: lbl } = createLabel(`NavBtn_${spec.id}_Label`, spec.label, {
        fontSize: 18,
        width: 46,
        height: 28,
        hAlign: HorizontalTextAlignment.CENTER,
        color: HEALING_COLORS.espressoInk,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      lblNode.setPosition(15, 0, 0);
      card.node.addChild(lblNode);

      card.node.on(Button.EventType.CLICK, () => {
        if (this.destroyed) return;
        const s = this.controller.getState();
        if (this.isMandatoryStatusRoute(s.recommendedRoute) && spec.id !== 'reports') return;
        this.router.navigate(spec.id);
      });

      this.utilityButtons.set(spec.id, { node: card.node, card, btn, icon: icSprite, label: lbl });
      utilRow.addChild(card.node);
    }
    utilRowLayout.updateLayout();

    // 2c. Contextual Sub-Tab Strip (strictly placed BELOW TopUtilityCol with zero vertical overlap)
    this.subTabStrip = createUiNode('SubTabStrip', 676, 48);
    this.subTabStrip.setPosition(
      0,
      Math.min(SHELL_HEIGHT / 2 - 208, this.responsiveMetrics.utilityButtonsTopY - 82),
      0
    );
    this.subTabStrip.active = false;
    this.node.addChild(this.subTabStrip);

    const { node: subRow, layout: subLayout } = createLayoutContainer('SubTabRow', 676, 48, 'HORIZONTAL', 12, 0, false);
    this.subBtnLeft = createHealingButton(
      'SubTabLeftBtn',
      '装备与钓场',
      332,
      44,
      'MINT',
      this.assets,
      () => {
        const cur = this.router.getCurrentId();
        if (cur === 'gear' || cur === 'stats') this.router.navigate('gear');
        else if (cur === 'collection' || cur === 'aquarium') this.router.navigate('collection');
      },
      19,
      this.artLoader
    );
    this.subBtnRight = createHealingButton(
      'SubTabRightBtn',
      '角色成长',
      332,
      44,
      'NEUTRAL',
      this.assets,
      () => {
        const cur = this.router.getCurrentId();
        if (cur === 'gear' || cur === 'stats') this.router.navigate('stats');
        else if (cur === 'collection' || cur === 'aquarium') this.router.navigate('aquarium');
      },
      19,
      this.artLoader
    );
    subRow.addChild(this.subBtnLeft.node);
    subRow.addChild(this.subBtnRight.node);
    subLayout.updateLayout();
    this.subTabStrip.addChild(subRow);

    // 3. Single-Row 5-Tab Bottom Navigation Bar (height 112)
    const navBar = createPanel('MainBottomNav', SHELL_WIDTH, 112, GAME_THEME.navBg, this.assets.whiteFrame);
    navBar.setPosition(0, -SHELL_HEIGHT / 2 + 56, 0);
    const navBorder = createPanel('MainBottomNavTopBorder', SHELL_WIDTH, 2, new Color(74, 59, 50, 50), this.assets.whiteFrame);
    navBorder.setPosition(0, 55, 0);
    navBar.addChild(navBorder);

    const { node: navRow, layout: navRowLayout } = createLayoutContainer('NavRow', 704, 102, 'HORIZONTAL', 8, 4, false);
    for (const spec of PRIMARY_NAV) {
      const navHandle = createNavTabButton(
        `NavBtn_${spec.id}`,
        spec.label,
        spec.iconKey,
        133,
        96,
        this.assets,
        () => {
          if (this.destroyed) return;
          const s = this.controller.getState();
          if (this.isMandatoryStatusRoute(s.recommendedRoute)) return;
          this.router.navigate(spec.id);
        },
        this.artLoader
      );
      this.navButtons.set(spec.id, navHandle);
      navRow.addChild(navHandle.node);
    }
    navRowLayout.updateLayout();
    navBar.addChild(navRow);
    this.node.addChild(navBar);

    // 4. Shared Confirm & Detail Dialog
    this.dialog = new ConfirmDialog(this.node, SHELL_WIDTH, SHELL_HEIGHT, this.assets);

    // 5. Instantiate Modular Panels
    const panelCtx: PanelHostContext = {
      assets: this.assets,
      artLoader: this.artLoader,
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

    // 8. Controller, Router & Art Loader subscriptions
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
    this.unsubscribers.push(
      this.artLoader.subscribe(() => {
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
    const capsule = readPlatformCapsuleRect(this.capsuleOverride);
    this.layout = computeViewportSafeAreaLayout(metrics, safeArea, SHELL_WIDTH, SHELL_HEIGHT);
    this.responsiveMetrics = computeShellResponsiveMetrics(
      metrics,
      safeArea,
      capsule,
      SHELL_WIDTH,
      SHELL_HEIGHT
    );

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

    this.utilityCol.setPosition(
      SHELL_WIDTH / 2 - 152,
      this.responsiveMetrics.utilityButtonsTopY - 22,
      0
    );
    this.subTabStrip.setPosition(
      0,
      Math.min(SHELL_HEIGHT / 2 - 208, this.responsiveMetrics.utilityButtonsTopY - 82),
      0
    );
    return this.layout;
  }

  navigateTo(route: ShellPageId): boolean {
    if (this.destroyed) return false;
    return this.router.navigate(route);
  }

  private render(s: ShellViewState): void {
    if (this.destroyed || !isValid(this.node, true)) return;
    const route = this.router.getCurrentId() ?? s.recommendedRoute;

    // Update top coin icon & frosted cards from art loader when ready
    this.playerPillCard.refreshArt(this.artLoader);
    this.blockedCardHandle.refreshArt(this.artLoader);
    applyHealingSprite(
      this.lvBadgeSprite,
      this.artLoader.getFrame('ui_btn_mint'),
      this.assets.whiteFrame,
      HEALING_COLORS.mintDeep,
      true
    );
    const coinFrame = this.artLoader.getFrame('icon_coin');
    if (coinFrame) {
      this.headerCoinSprite.spriteFrame = coinFrame;
      this.headerCoinSprite.color = Color.WHITE.clone();
    }

    const lv = s.player ? `Lv.${s.player.level}` : 'Lv.-';
    const gold = s.player ? `${s.player.gold} 金` : '- 金';
    this.headerLevelLabel.string = lv;
    this.headerGoldLabel.string = gold;
    this.headerUnspentDot.active = Boolean(s.player && BigInt(s.player.unspent) > 0n);

    // Show status badge ONLY when state requires attention (no debug telemetry on normal RUNNING)
    if (s.runState !== 'RUNNING' || s.persistence.status !== 'READY') {
      this.headerStatusLabel.string = `${RUN_STATE_TEXT[s.runState]} · ${s.persistence.status}`;
    } else {
      this.headerStatusLabel.string = '';
    }

    // Hide header backdrop on home so sky shows through cleanly; solid cream on secondary pages
    const isHomeView = route === 'home' && s.bindingMode !== 'PRODUCTION_UNBOUND';
    this.headerBackdrop.active = !isHomeView;
    this.headerBackdropSprite.color = GAME_THEME.headerBg.clone();

    // Update top-right utility shortcuts
    for (const spec of TOP_UTILITIES) {
      const entry = this.utilityButtons.get(spec.id);
      if (!entry) continue;
      const frame = this.artLoader.getFrame(spec.iconKey);
      if (frame) {
        entry.icon.spriteFrame = frame;
        entry.icon.color = Color.WHITE.clone();
      }
      const mandatory = this.isMandatoryStatusRoute(s.recommendedRoute);
      const enabled = s.bindingMode !== 'PRODUCTION_UNBOUND' && (!mandatory || spec.id === 'reports');
      entry.btn.interactable = enabled;
      const isSelected = route === spec.id || (mandatory && spec.id === 'reports');
      entry.card.refreshArt(
        this.artLoader,
        !enabled ? GAME_THEME.disabledBtn : isSelected ? new Color(216, 245, 234, 255) : null
      );
      entry.label.color = (
        !enabled
          ? HEALING_COLORS.mutedInk
          : isSelected
            ? HEALING_COLORS.mintDeep
            : HEALING_COLORS.espressoInk
      ).clone();
    }

    // Handle PRODUCTION_UNBOUND fail-closed overlay explicitly
    if (s.bindingMode === 'PRODUCTION_UNBOUND') {
      for (const panel of Array.from(this.panels.values())) {
        panel.node.active = false;
      }
      this.subTabStrip.active = false;
      this.blockedBannerCard.active = true;
      this.blockedBannerLabel.string = [
        '当前构建为正式版本入口，未检测到正式内容配置与真实持久化实现，已按安全基线保护：',
        '',
        ...this.blockedReasons.map((r) => `• ${r}`),
        '',
        '安全约束：正式发行入口绝不自动回退到测试存档或假数据夹具。',
      ].join('\n');
      for (const btn of Array.from(this.navButtons.values())) {
        btn.setActiveVisual(false, false, false, this.artLoader);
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

    // Contextual sub-tab strip & panelHost Y offset (guarantees clearance below TopUtilityCol & SubTabStrip)
    if (route === 'gear' || route === 'stats') {
      this.subTabStrip.active = true;
      this.subBtnLeft.setVariant(true, route === 'gear' ? 'MINT' : 'NEUTRAL', '装备与钓场');
      this.subBtnRight.setVariant(true, route === 'stats' ? 'MINT' : 'NEUTRAL', '角色成长');
      this.panelHost.setPosition(0, -62, 0);
    } else if (route === 'collection' || route === 'aquarium') {
      this.subTabStrip.active = true;
      this.subBtnLeft.setVariant(true, route === 'collection' ? 'MINT' : 'NEUTRAL', '图鉴与纪录');
      this.subBtnRight.setVariant(true, route === 'aquarium' ? 'MINT' : 'NEUTRAL', '水族馆');
      this.panelHost.setPosition(0, -62, 0);
    } else if (route === 'home') {
      this.subTabStrip.active = false;
      this.panelHost.setPosition(0, -4, 0);
    } else {
      this.subTabStrip.active = false;
      this.panelHost.setPosition(0, -32, 0);
    }

    const mandatory = this.isMandatoryStatusRoute(s.recommendedRoute);
    const activePrimary: ShellPageId =
      route === 'stats'
        ? 'gear'
        : route === 'aquarium'
          ? 'collection'
          : route;

    const inv = s.inventory;
    const keepBadge = Boolean(inv && (inv.pending || inv.count >= inv.capacity));
    const gearBadge = Boolean(s.player && BigInt(s.player.unspent) > 0n);

    for (const [id, btn] of Array.from(this.navButtons.entries())) {
      const isSelected = !mandatory && id === activePrimary;
      const enabled = !mandatory;
      const showBadge = (id === 'warehouse' && keepBadge) || (id === 'gear' && gearBadge);
      btn.setActiveVisual(isSelected, enabled, showBadge, this.artLoader);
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
      responsiveMetrics: this.responsiveMetrics,
      artLoadedCount: this.artLoader.getLoadedCount(),
      panels: panelSnapshots,
    };
  }

  dispose(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.ticker.dispose();
    this.dialog.hide();
    if (this.ownsArtLoader) {
      this.artLoader.dispose();
    }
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
