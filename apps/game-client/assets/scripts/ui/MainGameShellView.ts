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
  Graphics,
  HorizontalTextAlignment,
  isValid,
  Label,
  Layout,
  Node,
  Sprite,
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
import { WorldMapDraftStore, resolveSaveIdentityKey, type WorldMapOrigin } from './panels/worldmap/WorldMapDraftStore';
import { WorldMapPanel } from './panels/worldmap/WorldMapPanel';
import {
  computeB5AShellLayout,
  makeRect,
  type B5AShellLayoutResult,
  type Rect2D,
} from './panels/b5a/FullscreenLayoutSpec';
import {
  resolveWelcomeSaveIdentityKey,
  WelcomeReportPromptTracker,
} from './panels/b4/B4ReportFormatters';
import { WelcomePostcardOverlay } from './panels/b4/WelcomePostcardOverlay';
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
  readonly homeV2IconKey: HealingArtKey;
}

const PRIMARY_NAV: readonly PrimaryNavSpec[] = [
  { id: 'home', label: '垂钓', iconKey: 'icon_nav_home', homeV2IconKey: 'home_v2_icon_nav_home' },
  { id: 'warehouse', label: '鱼护', iconKey: 'icon_nav_keep', homeV2IconKey: 'home_v2_icon_basket' },
  { id: 'gear', label: '钓具', iconKey: 'icon_nav_gear', homeV2IconKey: 'home_v2_icon_nav_gear' },
  { id: 'shop', label: '商店', iconKey: 'icon_nav_shop', homeV2IconKey: 'home_v2_icon_nav_shop' },
  { id: 'collection', label: '收藏', iconKey: 'icon_nav_collection', homeV2IconKey: 'home_v2_icon_nav_collection' },
];

interface UtilityBtnSpec {
  readonly id: ShellPageId;
  readonly label: string;
  readonly iconKey: HealingArtKey;
  readonly homeV2IconKey: HealingArtKey;
}

const TOP_UTILITIES: readonly UtilityBtnSpec[] = [
  { id: 'reports', label: '简报', iconKey: 'icon_report', homeV2IconKey: 'home_v2_icon_report' },
  { id: 'policies', label: '策略', iconKey: 'icon_policy', homeV2IconKey: 'home_v2_icon_policy' },
  { id: 'ads', label: '权益', iconKey: 'icon_settings', homeV2IconKey: 'home_v2_icon_settings' },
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
  readonly welcomePostcard: WelcomePostcardOverlay;
  readonly ticker: GameForegroundTicker;
  readonly platformLifecycle: RuntimeLifecycleProvider;

  private readonly assets: UiAssets;
  private readonly artLoader: HealingArtLoader;
  private readonly ownsArtLoader: boolean;
  private readonly controller: FormalAppController;
  private readonly router: ShellRouter;
  private readonly blockedReasons: readonly string[];

  private readonly mainBgNode: Node;
  private readonly headerBackdrop: Node;
  private readonly headerBackdropSprite: Sprite;
  private readonly playerPillCard: HealingCardHandle;
  private readonly playerPillNode: Node;
  private readonly lvBadgeNode: Node;
  private readonly lvBadgeSprite: Sprite;
  private readonly lvXpRingNode: Node;
  private readonly lvXpRingGfx: Graphics;
  private readonly headerLevelLabel: Label;
  private readonly headerGoldLabel: Label;
  private readonly headerCoinNode: Node;
  private readonly headerCoinSprite: Sprite;
  private readonly headerUnspentDot: Node;
  private readonly headerStatusLabel: Label;

  private readonly utilityCol: Node;
  private readonly utilityRowNode: Node;
  private readonly utilityRowLayout: Layout;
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
  private readonly worldMapDraftStore = new WorldMapDraftStore();
  private readonly worldMapPanel: WorldMapPanel;
  private readonly saveReportsPanel: SaveAndReportsPanel;
  private leavingWorldMapToGear = false;
  private readonly welcomeTracker = new WelcomeReportPromptTracker();
  private pendingShowPromptCheck = false;
  private readonly navBarNode: Node;
  private readonly navBarSprite: Sprite;
  private readonly navBorderNode: Node;
  private readonly navBottomSkirt: Node;
  private readonly navDividers: Node[] = [];
  private readonly navButtons = new Map<ShellPageId, NavTabButtonHandle>();
  private readonly unsubscribers: UnsubscribeFn[] = [];
  private readonly boundOnResize: () => void;

  private layout: ViewportSafeAreaLayout;
  private responsiveMetrics: ShellResponsiveMetrics;
  private capsuleOverride: Partial<MenuButtonCapsuleRect> | null;
  private b5aLayout: B5AShellLayoutResult | null = null;
  private lastShellScale = 1;
  private lastShellOffsetX = 0;
  private lastShellOffsetY = 0;
  private lastCanvasVisW = SHELL_WIDTH;
  private lastCanvasVisH = SHELL_HEIGHT;
  private homeTallBottomShift = 0;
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
    this.mainBgNode = bg;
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
      if (this.destroyed || this.welcomePostcard.isVisible() || this.dialog.isVisible()) return;
      const s = this.controller.getState();
      if (this.isMandatoryStatusRoute(s.recommendedRoute)) return;
      this.router.navigate('stats');
    });
    this.node.addChild(this.playerPillNode);

    const lvBadge = createPanel('HeaderLvCircle', 68, 44, HEALING_COLORS.mintDeep, this.assets.whiteFrame);
    this.lvBadgeNode = lvBadge;
    this.lvBadgeSprite = lvBadge.getComponent(Sprite)!;
    applyHealingSprite(
      this.lvBadgeSprite,
      this.artLoader.getFrame('ui_btn_mint'),
      this.assets.whiteFrame,
      HEALING_COLORS.mintDeep,
      true
    );
    lvBadge.setPosition(-106, 0, 0);
    const lvXpNode = createUiNode('HeaderLvXpRing', 92, 92);
    this.lvXpRingNode = lvXpNode;
    this.lvXpRingGfx = lvXpNode.addComponent(Graphics);
    this.lvXpRingNode.active = false;
    lvBadge.addChild(lvXpNode);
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
    this.headerCoinNode = coinNode;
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
    this.utilityRowNode = utilRow;
    this.utilityRowLayout = utilRowLayout;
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
        if (this.destroyed || this.welcomePostcard.isVisible() || this.dialog.isVisible()) return;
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
    this.subBtnLeft.node.setPosition(-172, 0, 0);
    this.subBtnRight.node.setPosition(172, 0, 0);
    subLayout.enabled = false;
    this.subTabStrip.addChild(subRow);

    // 3. Single-Row 5-Tab Bottom Navigation Bar (height 112)
    const navBottomSkirt = createPanel('MainBottomNavSkirt', SHELL_WIDTH, 200, HEALING_COLORS.creamPaper, this.assets.whiteFrame);
    navBottomSkirt.setPosition(0, -SHELL_HEIGHT / 2 - 96, 0);
    navBottomSkirt.active = false;
    this.navBottomSkirt = navBottomSkirt;
    this.node.addChild(navBottomSkirt);

    const navBar = createPanel('MainBottomNav', SHELL_WIDTH, 112, GAME_THEME.navBg, this.assets.whiteFrame);
    this.navBarNode = navBar;
    this.navBarSprite = navBar.getComponent(Sprite)!;
    navBar.setPosition(0, -SHELL_HEIGHT / 2 + 56, 0);
    const navBorder = createPanel('MainBottomNavTopBorder', SHELL_WIDTH, 2, new Color(74, 59, 50, 50), this.assets.whiteFrame);
    this.navBorderNode = navBorder;
    navBorder.setPosition(0, 55, 0);
    navBar.addChild(navBorder);

    for (let i = 0; i < 4; i += 1) {
      const div = createPanel(`NavDivider_${i}`, 2, 46, new Color(218, 206, 188, 200), this.assets.whiteFrame);
      div.setPosition(-211 + i * 141, 0, 0);
      div.active = false;
      this.navDividers.push(div);
      navBar.addChild(div);
    }

    const { node: navRow, layout: navRowLayout } = createLayoutContainer('NavRow', 704, 102, 'HORIZONTAL', 8, 4, false);
    for (let i = 0; i < PRIMARY_NAV.length; i += 1) {
      const spec = PRIMARY_NAV[i];
      const navHandle = createNavTabButton(
        `NavBtn_${spec.id}`,
        spec.label,
        spec.iconKey,
        133,
        96,
        this.assets,
        () => {
          if (this.destroyed || this.welcomePostcard.isVisible() || this.dialog.isVisible()) return;
          const s = this.controller.getState();
          if (this.isMandatoryStatusRoute(s.recommendedRoute)) return;
          this.router.navigate(spec.id);
        },
        this.artLoader
      );
      navHandle.node.setPosition((i - 2) * 141, 0, 0);
      this.navButtons.set(spec.id, navHandle);
      navRow.addChild(navHandle.node);
    }
    navRowLayout.enabled = false;
    navBar.addChild(navRow);
    this.node.addChild(navBar);

    // 4. Full-screen UI-001 06 Welcome Postcard Overlay (below ConfirmDialog so details/safety always sit on top)
    this.welcomePostcard = new WelcomePostcardOverlay(
      this.node,
      SHELL_WIDTH,
      SHELL_HEIGHT,
      this.assets,
      this.artLoader,
      {
        onAcknowledge: (identityKey, reportId) => {
          if (identityKey && reportId) {
            this.welcomeTracker.markPrompted(identityKey, reportId);
          }
          // Purely read-only dismiss: zero business commands.
        },
        onOpenDetail: (title, body) => {
          this.dialog.showInfo(title, body, '收起明细', 'b4_icon_postcard');
        },
        onOpenHistory: () => {
          const st = this.controller.getState();
          if (!this.destroyed && !this.isMandatoryStatusRoute(st.recommendedRoute)) {
            this.router.navigate('reports');
          }
        },
      }
    );

    // 4b. Shared Confirm & Detail Dialog (strictly above WelcomePostcardOverlay)
    this.dialog = new ConfirmDialog(this.node, SHELL_WIDTH, SHELL_HEIGHT, this.assets, this.artLoader);

    // 5. Instantiate Modular Panels
    const openWorldMap = (origin: WorldMapOrigin) => {
      if (this.destroyed || this.welcomePostcard.isVisible() || this.dialog.isVisible()) return;
      const st = this.controller.getState();
      if (this.isMandatoryStatusRoute(st.recommendedRoute)) return;
      this.worldMapDraftStore.setOrigin(origin);
      this.router.navigate('worldmap');
      this.worldMapPanel.onEnterWorldMap();
    };
    const panelCtx: PanelHostContext = {
      assets: this.assets,
      artLoader: this.artLoader,
      controller: this.controller,
      router: this.router,
      dialog: this.dialog,
      worldMapDraftStore: this.worldMapDraftStore,
      openWorldMap,
    };
    this.worldMapPanel = new WorldMapPanel(panelCtx, {
      draftStore: this.worldMapDraftStore,
      onNavigateBack: () => {
        const origin = this.worldMapDraftStore.getOrigin();
        if (origin === 'gear') {
          this.leavingWorldMapToGear = true;
          this.worldMapPanel.onLeaveWorldMap(true);
          this.router.navigate('gear');
          this.leavingWorldMapToGear = false;
          return;
        }
        this.worldMapPanel.onLeaveWorldMap(false);
        this.router.navigate('home');
      },
      onGoGearWithDraft: () => {
        this.leavingWorldMapToGear = true;
        this.worldMapPanel.onLeaveWorldMap(true);
        this.router.navigate('gear');
        this.leavingWorldMapToGear = false;
      },
    });
    this.saveReportsPanel = new SaveAndReportsPanel(panelCtx, {
      onAcknowledgeReport: (identityKey, reportId) => {
        if (identityKey && reportId) {
          this.welcomeTracker.markPrompted(identityKey, reportId);
        }
        // Purely read-only acknowledgement: navigate back to home if not in mandatory safety route.
        const st = this.controller.getState();
        if (
          !this.destroyed &&
          !this.isMandatoryStatusRoute(st.recommendedRoute) &&
          this.router.getCurrentId() === 'reports'
        ) {
          this.router.navigate('home');
        }
      },
      onOpenWelcomePostcard: (report, identityKey) => {
        const st = this.controller.getState();
        if (
          !this.destroyed &&
          st.bindingMode !== 'PRODUCTION_UNBOUND' &&
          !this.isMandatoryStatusRoute(st.recommendedRoute)
        ) {
          this.welcomePostcard.show(report, st, identityKey);
        }
      },
    });
    const panelList: GamePanel[] = [
      new FishingMainPanel(panelCtx),
      this.worldMapPanel,
      new GearAndRegionPanel(panelCtx),
      new StatsPanel(panelCtx),
      new ShopPanel(panelCtx),
      new WarehousePanel(panelCtx),
      new AquariumPanel(panelCtx),
      new PoliciesPanel(panelCtx),
      new CollectionPanel(panelCtx),
      new AdsPanel(panelCtx),
      this.saveReportsPanel,
    ];
    for (const panel of panelList) {
      this.panels.set(panel.id, panel);
      panel.node.active = false;
      this.panelHost.addChild(panel.node);
    }
    this.panelHost.addChild(this.blockedBannerCard);

    // Register all ShellPageIds on router
    const allRoutes: ShellPageId[] = [
      'boot', 'home', 'worldmap', 'gear', 'stats', 'shop', 'warehouse',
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
        this.pendingShowPromptCheck = true;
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
      this.router.subscribe((ev) => {
        if (this.destroyed || !isValid(this.node, true)) return;
        if (ev.from === 'worldmap' && ev.to !== 'worldmap') {
          this.worldMapPanel.onLeaveWorldMap(this.leavingWorldMapToGear && ev.to === 'gear');
        }
        if (ev.to === 'worldmap') {
          this.worldMapPanel.onEnterWorldMap();
        }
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

    // Seed existing reports at mount so pre-existing unacknowledged reports NEVER false-prompt
    const mountState = this.controller.getState();
    const mountIdKey = resolveWelcomeSaveIdentityKey(mountState);
    if (mountIdKey) {
      this.welcomeTracker.seed(
        mountIdKey,
        mountState.reports.map((r) => r.id)
      );
    }

    this.router.navigate(mountState.recommendedRoute);
    this.applyViewport(initVp, options.initialSafeArea);
    this.render(mountState);
    if (options.enableAutoTicker !== false) {
      this.ticker.start();
    }
  }

  private isMandatoryStatusRoute(route: ShellPageId): boolean {
    return route === 'recovery' || route === 'deleted' || route === 'boot';
  }

  private syncRouteForState(s: ShellViewState): void {
    const cur = this.router.getCurrentId();
    const saveKey = resolveSaveIdentityKey(s);
    if (this.worldMapDraftStore.syncSaveIdentity(saveKey)) {
      if (this.dialog.isVisible() && !this.dialog.isSafetyDialog()) {
        this.dialog.hide();
      }
      this.worldMapPanel.drawer.close();
    }
    if (s.bindingMode === 'PRODUCTION_UNBOUND' || this.isMandatoryStatusRoute(s.recommendedRoute)) {
      // B4-04 / B4-VIS-01: Mandatory safety routes preempt WelcomePostcardOverlay, non-safety dialogs, and worldmap draft.
      this.worldMapDraftStore.clearAll();
      this.worldMapPanel.drawer.close();
      if (this.welcomePostcard.isVisible()) {
        this.welcomePostcard.hide();
      }
      if (this.dialog.isVisible() && !this.dialog.isSafetyDialog()) {
        this.dialog.hide();
      }
      if (this.isMandatoryStatusRoute(s.recommendedRoute) && cur !== s.recommendedRoute) {
        this.router.replace(s.recommendedRoute);
      }
      return;
    }
    if (cur === null || this.isMandatoryStatusRoute(cur)) {
      this.router.replace('home');
      return;
    }
    // B4-DEFECT-01 / B4-VIS-01: Once-per-save-per-report full-screen Welcome Postcard ONLY for strictly NEW report IDs.
    const identityKey = resolveWelcomeSaveIdentityKey(s);
    const reportIds = s.reports.map((r) => r.id);
    const topReportId = reportIds.length > 0 ? reportIds[0] : null;
    const shouldCheckAfterShow = this.pendingShowPromptCheck;
    if (shouldCheckAfterShow && s.runState === 'RUNNING' && s.persistence.status === 'READY') {
      this.pendingShowPromptCheck = false;
    }
    const isReadingOlder = this.saveReportsPanel.isReadingOlderReport();
    const shouldPrompt = this.welcomeTracker.evaluate({
      identityKey,
      topReportId,
      reportIds,
      allowInitialPrompt: false,
      isAfterShowReturn: shouldCheckAfterShow,
    });
    if (
      shouldPrompt &&
      identityKey &&
      topReportId &&
      !this.dialog.isVisible() &&
      !this.welcomePostcard.isVisible() &&
      !isReadingOlder
    ) {
      this.worldMapDraftStore.clearAll();
      this.worldMapPanel.drawer.close();
      this.welcomeTracker.markPrompted(identityKey, topReportId);
      this.welcomePostcard.show(s.reports[0], s, identityKey);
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
    const canvasVisW = Math.max(1, vis.width || SHELL_WIDTH);
    const canvasVisH = Math.max(1, vis.height || SHELL_HEIGHT);
    const domRect = readDomCanvasRect();
    const tr = computeCanvasSafeTransform({
      visibleCssWidth: this.layout.visibleWidth,
      visibleCssHeight: this.layout.visibleHeight,
      safeInsets: this.layout.safeInsets,
      canvasVisibleWidth: canvasVisW,
      canvasVisibleHeight: canvasVisH,
      contentWidth: SHELL_WIDTH,
      contentHeight: SHELL_HEIGHT,
      canvasRectLeft: domRect?.left,
      canvasRectTop: domRect?.top,
      canvasRectWidth: domRect?.width,
      canvasRectHeight: domRect?.height,
      marginRatio: 1.0,
    });
    this.lastShellScale = tr.scale;
    this.lastShellOffsetX = tr.offsetX;
    this.lastShellOffsetY = tr.offsetY;
    this.lastCanvasVisW = canvasVisW;
    this.lastCanvasVisH = canvasVisH;
    this.node.setScale(new Vec3(tr.scale, tr.scale, 1));
    this.node.setPosition(tr.offsetX, tr.offsetY, 0);

    const b5a = computeB5AShellLayout({
      shellWidth: SHELL_WIDTH,
      shellHeight: SHELL_HEIGHT,
      canvasVisibleWidth: canvasVisW,
      canvasVisibleHeight: canvasVisH,
      transform: tr,
      visibleCssHeight: this.layout.visibleHeight,
      canvasRectTop: domRect?.top,
      canvasRectHeight: domRect?.height,
      capsuleRect: capsule,
      panelHeight: PANEL_HEIGHT,
    });
    this.b5aLayout = b5a;
    this.homeTallBottomShift = b5a.homeBottomShift;

    // B5-A-02: Full-bleed background & extended top header backdrop covering entire visible canvas.
    this.mainBgNode
      .getComponent(UITransform)
      ?.setContentSize(b5a.overlayViewport.coverWidth, b5a.overlayViewport.coverHeight);
    this.mainBgNode.setPosition(b5a.overlayViewport.coverCenterX, b5a.overlayViewport.coverCenterY, 0);

    this.headerBackdrop
      .getComponent(UITransform)
      ?.setContentSize(b5a.overlayViewport.coverWidth, b5a.headerBackdropHeight);
    this.headerBackdrop.setPosition(b5a.overlayViewport.coverCenterX, b5a.headerBackdropCenterY, 0);

    const curRoute = this.router.getCurrentId() ?? this.controller.getState().recommendedRoute;
    const isHomeNow = curRoute === 'home' && this.controller.getState().bindingMode !== 'PRODUCTION_UNBOUND';
    this.positionUtilityCol(isHomeNow);
    this.applyUnifiedBottomAnchoring(isHomeNow);
    this.subTabStrip.setPosition(0, b5a.subTabCenterY, 0);
    this.applyPanelHostPlacement(curRoute);

    // B5-B: Sync full-visible-canvas Cover geometry & capsule-safe chrome to WorldMapPanel.
    this.worldMapPanel.applyViewport(b5a.overlayViewport, b5a.navTopY);

    // B5-A-03: Sync full-visible-canvas coverage & capsule-safe card layout to overlays.
    this.welcomePostcard.applyViewport(b5a.overlayViewport);
    this.dialog.applyViewport(b5a.overlayViewport);
    return this.layout;
  }

  private applyUnifiedBottomAnchoring(isHome: boolean): void {
    const b5a = this.b5aLayout;
    const navX = b5a ? b5a.overlayViewport.coverCenterX : 0;
    const navY = b5a ? b5a.navCenterY : -SHELL_HEIGHT / 2 + 56 - this.homeTallBottomShift;
    const navW = b5a ? b5a.navWidth : SHELL_WIDTH;

    // Identical Y anchor across ALL 5 primary pages (zero jump on tab switch).
    this.navBarNode.getComponent(UITransform)?.setContentSize(navW, b5a ? b5a.navHeight : 112);
    this.navBarNode.setPosition(navX, navY, 0);
    this.navBorderNode.getComponent(UITransform)?.setContentSize(navW, 2);

    this.navBottomSkirt
      .getComponent(UITransform)
      ?.setContentSize(navW, b5a ? b5a.navSkirtHeight : 200);
    this.navBottomSkirt.setPosition(
      navX,
      b5a ? b5a.navSkirtCenterY : -SHELL_HEIGHT / 2 - 96 - this.homeTallBottomShift,
      0
    );
    this.navBottomSkirt.active = b5a ? b5a.navSkirtActive : false;

    const homePanel = this.panels.get('home');
    if (homePanel && 'setTallScreenBottomShift' in homePanel) {
      (homePanel as { setTallScreenBottomShift(s: number): void }).setTallScreenBottomShift(
        isHome ? this.homeTallBottomShift : 0
      );
    }
  }

  private applyPanelHostPlacement(route: ShellPageId): void {
    const b5a = this.b5aLayout;
    if (route === 'home') {
      this.panelHost.setPosition(0, -4, 0);
      this.panelHost.setScale(new Vec3(1, 1, 1));
    } else if (route === 'worldmap') {
      this.panelHost.setPosition(0, 0, 0);
      this.panelHost.setScale(new Vec3(1, 1, 1));
    } else if (route === 'gear' || route === 'stats' || route === 'collection' || route === 'aquarium') {
      const py = b5a ? b5a.subTabPanelY : -62;
      const ps = b5a ? b5a.subTabPanelScale : 1;
      this.panelHost.setPosition(0, py, 0);
      this.panelHost.setScale(new Vec3(ps, ps, 1));
    } else {
      const py = b5a ? b5a.plainPanelY : -32;
      const ps = b5a ? b5a.plainPanelScale : 1;
      this.panelHost.setPosition(0, py, 0);
      this.panelHost.setScale(new Vec3(ps, ps, 1));
    }
  }

  private positionUtilityCol(isHome: boolean): void {
    const b5a = this.b5aLayout;
    if (isHome) {
      this.utilityCol.getComponent(UITransform)?.setContentSize(88, 276);
      this.utilityCol.setPosition(
        SHELL_WIDTH / 2 - 58,
        b5a ? b5a.homeUtilCenterY : this.responsiveMetrics.utilityButtonsTopY - 144,
        0
      );
    } else {
      this.utilityCol.getComponent(UITransform)?.setContentSize(274, 56);
      this.utilityCol.setPosition(
        SHELL_WIDTH / 2 - 152,
        b5a ? b5a.nonHomeUtilCenterY : this.responsiveMetrics.utilityButtonsTopY - 22,
        0
      );
    }
  }

  private drawLvXpRing(ratio: number): void {
    const g = this.lvXpRingGfx;
    g.clear();
    const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
    if (clamped <= 0.005) return;
    const radius = 36;
    const startAngle = Math.PI / 2;
    const sweep = clamped * Math.PI * 2;
    const steps = Math.max(8, Math.round(36 * clamped));
    g.strokeColor = HEALING_COLORS.mintPrimary.clone();
    g.lineWidth = 5;
    for (let i = 0; i <= steps; i += 1) {
      const a = startAngle - (sweep * i) / steps;
      const x = Math.cos(a) * radius;
      const y = Math.sin(a) * radius;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }

  private applyRouteChromeStyle(isHome: boolean, s: ShellViewState): void {
    this.positionUtilityCol(isHome);
    this.applyUnifiedBottomAnchoring(isHome);
    if (isHome) {
      // Top-left V1 circular Lv medallion + compact gold pill (sized to clear WeChat's 更多游戏 pill on 320x568)
      this.playerPillNode.getComponent(UITransform)?.setContentSize(228, 64);
      this.playerPillNode.setPosition(-SHELL_WIDTH / 2 + 158, SHELL_HEIGHT / 2 - 64, 0);
      this.headerStatusLabel.node.setPosition(-SHELL_WIDTH / 2 + 168, SHELL_HEIGHT / 2 - 110, 0);
      const pillV2 = this.artLoader.getFrame('home_v2_ui_player_pill');
      applyHealingSprite(this.playerPillCard.bgSprite, pillV2, this.assets.whiteFrame, HEALING_COLORS.creamPaper, true);

      this.lvBadgeNode.getComponent(UITransform)?.setContentSize(92, 92);
      this.lvBadgeNode.setPosition(-88, 0, 0);
      const lvCircleFrame = this.artLoader.getFrame('home_v2_ui_lv_circle');
      applyHealingSprite(this.lvBadgeSprite, lvCircleFrame, this.assets.whiteFrame, HEALING_COLORS.creamPaper, false);
      this.lvXpRingNode.active = true;
      const xpRatio = s.player
        ? Number(BigInt(s.player.xpInLevel)) / Math.max(1, Number(BigInt(s.player.nextXp)))
        : 0;
      this.drawLvXpRing(xpRatio);
      this.headerLevelLabel.fontSize = 23;
      this.headerLevelLabel.color = HEALING_COLORS.mintDeep.clone();
      this.headerUnspentDot.setPosition(-50, 30, 0);

      this.headerCoinNode.getComponent(UITransform)?.setContentSize(38, 38);
      this.headerCoinNode.setPosition(-12, 0, 0);
      const v2Coin = this.artLoader.getFrame('home_v2_icon_coin') ?? this.artLoader.getFrame('icon_coin');
      if (v2Coin) {
        this.headerCoinSprite.spriteFrame = v2Coin;
        this.headerCoinSprite.color = Color.WHITE.clone();
      }
      this.headerGoldLabel.node.getComponent(UITransform)?.setContentSize(104, 34);
      this.headerGoldLabel.node.setPosition(56, 0, 0);
      this.headerGoldLabel.fontSize = 30;
      this.headerGoldLabel.string = s.player ? `${s.player.gold}` : '-';

      // Top-right vertical column of 3 frosted circular utility medallions (explicit coords, no Layout race)
      this.utilityRowLayout.enabled = false;
      this.utilityRowLayout.type = Layout.Type.VERTICAL;
      this.utilityRowNode.getComponent(UITransform)?.setContentSize(88, 276);
      this.utilityRowNode.setPosition(0, 0, 0);

      const vPosY: Record<string, number> = { reports: 94, policies: 0, ads: -94 };
      for (const spec of TOP_UTILITIES) {
        const entry = this.utilityButtons.get(spec.id);
        if (!entry) continue;
        entry.node.getComponent(UITransform)?.setContentSize(84, 84);
        entry.node.setPosition(0, vPosY[spec.id] ?? 0, 0);
        entry.icon.node.getComponent(UITransform)?.setContentSize(38, 38);
        entry.icon.node.setPosition(0, 11, 0);
        entry.label.node.setPosition(0, -24, 0);
        entry.label.node.getComponent(UITransform)?.setContentSize(64, 24);
        entry.label.fontSize = 17;
        const v2Util = this.artLoader.getFrame('home_v2_ui_util_circle');
        applyHealingSprite(entry.card.bgSprite, v2Util, this.assets.whiteFrame, HEALING_COLORS.creamPaper, false);
        const v2Icon = this.artLoader.getFrame(spec.homeV2IconKey) ?? this.artLoader.getFrame(spec.iconKey);
        if (v2Icon) {
          entry.icon.spriteFrame = v2Icon;
          entry.icon.color = Color.WHITE.clone();
        }
      }

      // Bottom Nav rounded-top cream card + dividers + V2 icons
      const navV2Bar = this.artLoader.getFrame('home_v2_ui_nav_bar');
      applyHealingSprite(this.navBarSprite, navV2Bar, this.assets.whiteFrame, GAME_THEME.navBg, true);
      this.navBorderNode.active = false;
      this.navBottomSkirt.active = this.b5aLayout ? this.b5aLayout.navSkirtActive : true;
      for (const d of this.navDividers) d.active = true;
      return;
    }

    // Restore original FE-UI-001 chrome when leaving home, aligned inside safe top band.
    const nhPillY = this.b5aLayout ? this.b5aLayout.nonHomePlayerPillY : SHELL_HEIGHT / 2 - 66;
    const nhStatusY = this.b5aLayout ? this.b5aLayout.nonHomeStatusY : SHELL_HEIGHT / 2 - 110;
    this.playerPillNode.getComponent(UITransform)?.setContentSize(308, 66);
    this.playerPillNode.setPosition(-SHELL_WIDTH / 2 + 168, nhPillY, 0);
    this.headerStatusLabel.node.setPosition(-SHELL_WIDTH / 2 + 168, nhStatusY, 0);
    this.playerPillCard.refreshArt(this.artLoader);

    this.lvBadgeNode.getComponent(UITransform)?.setContentSize(68, 44);
    this.lvBadgeNode.setPosition(-106, 0, 0);
    applyHealingSprite(
      this.lvBadgeSprite,
      this.artLoader.getFrame('ui_btn_mint'),
      this.assets.whiteFrame,
      HEALING_COLORS.mintDeep,
      true
    );
    this.lvXpRingNode.active = false;
    this.headerLevelLabel.fontSize = 20;
    this.headerLevelLabel.color = HEALING_COLORS.buttonTextLight.clone();
    this.headerUnspentDot.setPosition(-76, 18, 0);

    this.headerCoinNode.getComponent(UITransform)?.setContentSize(32, 32);
    this.headerCoinNode.setPosition(-42, 0, 0);
    const coinFrame = this.artLoader.getFrame('icon_coin');
    if (coinFrame) {
      this.headerCoinSprite.spriteFrame = coinFrame;
      this.headerCoinSprite.color = Color.WHITE.clone();
    }
    this.headerGoldLabel.node.getComponent(UITransform)?.setContentSize(120, 34);
    this.headerGoldLabel.node.setPosition(42, 0, 0);
    this.headerGoldLabel.fontSize = 24;
    this.headerGoldLabel.string = s.player ? `${s.player.gold} 金` : '- 金';

    this.utilityRowLayout.enabled = true;
    this.utilityRowNode.getComponent(UITransform)?.setContentSize(274, 54);
    this.utilityRowNode.setPosition(0, 0, 0);
    this.utilityRowLayout.type = Layout.Type.HORIZONTAL;
    this.utilityRowLayout.spacingX = 8;
    this.utilityRowLayout.spacingY = 0;
    const hPosX: Record<string, number> = { reports: -94, policies: 0, ads: 94 };
    for (const spec of TOP_UTILITIES) {
      const entry = this.utilityButtons.get(spec.id);
      if (!entry) continue;
      entry.node.getComponent(UITransform)?.setContentSize(86, 52);
      entry.node.setPosition(hPosX[spec.id] ?? 0, 0, 0);
      entry.icon.node.getComponent(UITransform)?.setContentSize(22, 22);
      entry.icon.node.setPosition(-23, 0, 0);
      entry.label.node.setPosition(15, 0, 0);
      entry.label.node.getComponent(UITransform)?.setContentSize(46, 28);
      entry.label.fontSize = 18;
    }
    this.utilityRowLayout.updateLayout();

    applyHealingSprite(this.navBarSprite, null, this.assets.whiteFrame, GAME_THEME.navBg, false);
    this.navBorderNode.active = true;
    this.navBottomSkirt.active = this.b5aLayout ? this.b5aLayout.navSkirtActive : false;
    for (const d of this.navDividers) d.active = false;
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

    // Hide header backdrop on home & worldmap so sky/watershed shows through cleanly; solid cream on secondary pages
    const isHomeView = route === 'home' && s.bindingMode !== 'PRODUCTION_UNBOUND';
    const isWorldMapView = route === 'worldmap' && s.bindingMode !== 'PRODUCTION_UNBOUND';
    this.headerBackdrop.active = !isHomeView && !isWorldMapView;
    this.headerBackdropSprite.color = GAME_THEME.headerBg.clone();
    this.playerPillNode.active = !isWorldMapView;
    this.headerStatusLabel.node.active = !isWorldMapView;
    this.utilityCol.active = !isWorldMapView;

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

    this.applyRouteChromeStyle(isHomeView, s);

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

    this.welcomePostcard.updateLiveState(s);

    // Contextual sub-tab strip & dynamically cleared panelHost placement (B5-A-01)
    if (route === 'gear' || route === 'stats') {
      this.subTabStrip.active = true;
      this.subBtnLeft.setVariant(true, route === 'gear' ? 'MINT' : 'NEUTRAL', '装备与钓场');
      this.subBtnRight.setVariant(true, route === 'stats' ? 'MINT' : 'NEUTRAL', '角色成长');
    } else if (route === 'collection' || route === 'aquarium') {
      this.subTabStrip.active = true;
      this.subBtnLeft.setVariant(true, route === 'collection' ? 'MINT' : 'NEUTRAL', '图鉴与纪录');
      this.subBtnRight.setVariant(true, route === 'aquarium' ? 'MINT' : 'NEUTRAL', '水族馆');
    } else {
      this.subTabStrip.active = false;
    }
    this.applyPanelHostPlacement(route);

    const mandatory = this.isMandatoryStatusRoute(s.recommendedRoute);
    const activePrimary: ShellPageId =
      route === 'worldmap'
        ? this.worldMapDraftStore.getOrigin() === 'gear'
          ? 'gear'
          : 'home'
        : route === 'stats'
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
      if (isHomeView) {
        const spec = PRIMARY_NAV.find((n) => n.id === id);
        const v2NavIcon = spec ? this.artLoader.getFrame(spec.homeV2IconKey) : null;
        if (v2NavIcon) {
          btn.iconSprite.spriteFrame = v2NavIcon;
          btn.iconSprite.color = (enabled ? Color.WHITE : new Color(175, 168, 160, 195)).clone();
        }
        btn.iconSprite.node.getComponent(UITransform)?.setContentSize(46, 46);
        btn.iconSprite.node.setPosition(0, 15, 0);
        if (enabled && isSelected) {
          const v2Active = this.artLoader.getFrame('home_v2_ui_nav_active');
          if (v2Active) {
            btn.bgSprite.spriteFrame = v2Active;
            btn.bgSprite.type = Sprite.Type.SLICED;
            btn.bgSprite.color = Color.WHITE.clone();
          }
        }
      } else {
        btn.iconSprite.node.getComponent(UITransform)?.setContentSize(40, 40);
        btn.iconSprite.node.setPosition(0, 14, 0);
      }
    }
  }

  /**
   * Read-only sanitized geometry diagnostics for B5-A layout verification tests
   * and simulator checks (does not alter `getSnapshot()` shape).
   */
  getB5ALayoutDiagnostics(): {
    readonly route: ShellPageId | null;
    readonly canvasVisibleWidth: number;
    readonly canvasVisibleHeight: number;
    readonly shellScale: number;
    readonly shellOffsetX: number;
    readonly shellOffsetY: number;
    readonly b5aLayout: B5AShellLayoutResult | null;
    readonly welcomeVisible: boolean;
    readonly dialogVisible: boolean;
    readonly rectsInCanvas: Record<string, Rect2D>;
  } {
    const findChildDeep = (root: Node, targetName: string): Node | null => {
      if (root.name === targetName) return root;
      for (const ch of root.children) {
        const hit = findChildDeep(ch, targetName);
        if (hit) return hit;
      }
      return null;
    };
    const toCanvasRect = (target: Node | null): Rect2D | null => {
      if (!target) return null;
      const tf = target.getComponent(UITransform);
      if (!tf) return null;
      const chain: Node[] = [];
      let cur: Node | null = target;
      while (cur) {
        chain.push(cur);
        if (cur === this.node) break;
        cur = cur.parent;
      }
      chain.reverse();
      let cx = 0;
      let cy = 0;
      let sx = 1;
      let sy = 1;
      for (const n of chain) {
        cx += n.position.x * sx;
        cy += n.position.y * sy;
        sx *= n.scale.x;
        sy *= n.scale.y;
      }
      const w = tf.width * Math.abs(sx);
      const h = tf.height * Math.abs(sy);
      return makeRect(
        Number(cx.toFixed(2)),
        Number(cy.toFixed(2)),
        Number(w.toFixed(2)),
        Number(h.toFixed(2))
      );
    };
    const tracked: Record<string, Node | null> = {
      shellRoot: this.node,
      mainBg: this.mainBgNode,
      headerBackdrop: this.headerBackdrop,
      playerPill: this.playerPillNode,
      utilityCol: this.utilityCol,
      subTabStrip: this.subTabStrip,
      subBtnLeft: this.subBtnLeft.node,
      subBtnRight: this.subBtnRight.node,
      panelHost: this.panelHost,
      navBar: this.navBarNode,
      navBottomSkirt: this.navBottomSkirt,
      welcomeOverlay: this.welcomePostcard.overlay,
      welcomeBackdrop: findChildDeep(this.welcomePostcard.overlay, 'WelcomeBackdrop'),
      welcomeVeil: findChildDeep(this.welcomePostcard.overlay, 'WelcomeMistVeil'),
      welcomeCard: findChildDeep(this.welcomePostcard.overlay, 'WelcomePostcardCard'),
      welcomeCrest: findChildDeep(this.welcomePostcard.overlay, 'WelcomeHeaderCrest'),
      confirmOverlay: this.dialog.overlay,
      confirmScrim: findChildDeep(this.dialog.overlay, 'Fe002ConfirmScrim'),
      confirmCard: findChildDeep(this.dialog.overlay, 'Fe002ConfirmCard'),
    };
    const colPanel = this.panels.get('collection');
    if (colPanel) {
      tracked.colTabRow = findChildDeep(colPanel.node, 'ColTabRow');
      tracked.btnColEnc = findChildDeep(colPanel.node, 'BtnColEnc');
      tracked.btnColRec = findChildDeep(colPanel.node, 'BtnColRec');
      tracked.btnColAch = findChildDeep(colPanel.node, 'BtnColAch');
      tracked.btnColStats = findChildDeep(colPanel.node, 'BtnColStats');
      tracked.colPageRow = findChildDeep(colPanel.node, 'ColPageRow');
      tracked.btnColFirst = findChildDeep(colPanel.node, 'BtnColFirst');
      tracked.btnColNext = findChildDeep(colPanel.node, 'BtnColNext');
      tracked.btnColRecHistory = findChildDeep(colPanel.node, 'BtnColRecHistory');
    }
    const rectsInCanvas: Record<string, Rect2D> = {};
    for (const [k, n] of Object.entries(tracked)) {
      const r = toCanvasRect(n);
      if (r) rectsInCanvas[k] = r;
    }
    return {
      route: this.destroyed ? null : this.router.getCurrentId(),
      canvasVisibleWidth: this.lastCanvasVisW,
      canvasVisibleHeight: this.lastCanvasVisH,
      shellScale: this.lastShellScale,
      shellOffsetX: this.lastShellOffsetX,
      shellOffsetY: this.lastShellOffsetY,
      b5aLayout: this.b5aLayout,
      welcomeVisible: this.welcomePostcard.isVisible(),
      dialogVisible: this.dialog.isVisible(),
      rectsInCanvas,
    };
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
      welcomePostcard: this.welcomePostcard.getSnapshot(),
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
    this.worldMapDraftStore.clearAll();
    this.welcomeTracker.clear();
    this.welcomePostcard.dispose();
    this.dialog.dispose();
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
