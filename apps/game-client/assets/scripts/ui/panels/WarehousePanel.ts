/**
 * FE-UI-002 B1 High-Fidelity Watercolor Fish Keep & Full-Keep Recovery Panel.
 *
 * Visually restored to UI-001 `concept/02-fish-keep-full-recovery.png` and harmonized
 * with the accepted Phase A Fishing Home page while preserving 100% of business logic,
 * `WarehouseBatchSellHelper.ts`, `ConfirmDialog.ts`, UI-R03 rarity vs grade separation,
 * opaque cursor pagination (`STALE_REVISION` reset), and strict asset safety rules:
 * - Protected single-fish sell confirms target ID, weight, quote & protection reason and
 *   re-verifies live state inside `onConfirm` before dispatching `confirmProtected: true`.
 * - Manual-confirmed batch common sell traverses ALL warehouse pages via `collectAllCommonWarehouseFish`.
 * - Local command re-entrancy guard prevents duplicate dispatches on rapid taps.
 * - Strict full-keep recovery gating: never resumes while `pending` exists or `count >= capacity`,
 *   and never auto-resumes without an explicit player tap on `继续垂钓`.
 */
import { Button, Color, HorizontalTextAlignment, Label, Node, Sprite, UITransform } from 'cc';
import type { Id, Owner, PublicFish, Rarity } from '@idle-fishing/contracts';
import { formatErrorCode, GRADE_TEXT, PAUSE_REASON_TEXT, RARITY_TEXT } from '../../app/ErrorMessages';
import type { ShellViewState } from '../../app/FormalAppController';
import {
  createLabel,
  createPanel,
  createUiNode,
} from '../CodeFirstFactory';
import { GRADE_TOKENS, HEALING_COLORS, RARITY_TOKENS, localizeKey } from '../GameTheme';
import {
  PANEL_HEIGHT,
  PANEL_WIDTH,
  type GamePanel,
  type PanelHostContext,
} from './PanelTypes';
import { resolveSpeciesArtKey, type HealingArtLoader } from './ui-kit/HealingArtLoader';
import { applyHealingSprite } from './ui-kit/HealingComponents';
import {
  collectAllCommonWarehouseFish,
  createConfirmedBatchSnapshot,
  formatBatchScanFailure,
  sumFishSaleGold,
  verifyBatchSelectionAgainstScan,
  verifyConfirmedBatchSnapshot,
} from './WarehouseBatchSellHelper';
import {
  createWhV2CapacityBar,
  createWhV2FishCard,
  createWhV2PillButton,
  type WhV2CapacityBarHandle,
  type WhV2FishCardWidgets,
  type WhV2PillButtonHandle,
} from './warehouse-v2/WarehouseV2Components';
import {
  resolveWarehouseBannerState,
  resolveWarehouseCardTheme,
  WH_V2_LAYOUT,
} from './warehouse-v2/WarehouseV2LayoutSpec';

type SortMode = 'TIME_DESC' | 'WEIGHT_DESC' | 'PRICE_DESC';
type OwnerFilter = 'ALL' | 'WAREHOUSE' | 'TANK';

const SORTS: readonly SortMode[] = ['TIME_DESC', 'WEIGHT_DESC', 'PRICE_DESC'];
const SORT_LABELS: Readonly<Record<SortMode, string>> = {
  TIME_DESC: '按时间',
  WEIGHT_DESC: '按重量',
  PRICE_DESC: '按售价',
};
const OWNER_FILTERS: readonly OwnerFilter[] = ['ALL', 'WAREHOUSE', 'TANK'];
const OWNER_LABELS: Readonly<Record<OwnerFilter, string>> = {
  ALL: '全部',
  WAREHOUSE: '鱼护中',
  TANK: '鱼缸中',
};
const RARITY_FILTERS: readonly (Rarity | null)[] = [null, 'COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'];
const CARDS_PER_PAGE = 4;

export class WarehousePanel implements GamePanel {
  readonly id = 'warehouse' as const;
  readonly node: Node;
  private readonly ctx: PanelHostContext;
  private readonly artLoader: HealingArtLoader | null;

  private readonly paperBgSprite: Sprite;
  private readonly headerWaterSprite: Sprite;
  private readonly headerBasketSprite: Sprite;
  private readonly capacityTitleLabel: Label;
  private readonly capacityBar: WhV2CapacityBarHandle;
  private readonly btnGoExpand: WhV2PillButtonHandle;

  private readonly bannerNode: Node;
  private readonly bannerBgSprite: Sprite;
  private readonly bannerWaveSprite: Sprite;
  private readonly pendingBody: Label;
  private readonly btnPendingToWh: WhV2PillButtonHandle;
  private readonly btnPendingSell: WhV2PillButtonHandle;
  private readonly btnResumeFishing: WhV2PillButtonHandle;

  private readonly btnOwnerAll: WhV2PillButtonHandle;
  private readonly btnOwnerWh: WhV2PillButtonHandle;
  private readonly btnOwnerTank: WhV2PillButtonHandle;
  private readonly btnFilterOwner: WhV2PillButtonHandle;
  private readonly btnFilterRarity: WhV2PillButtonHandle;
  private readonly btnSort: WhV2PillButtonHandle;

  private readonly fishCards: WhV2FishCardWidgets[] = [];
  private readonly emptyGroupNode: Node;
  private readonly emptyBasketSprite: Sprite;

  private readonly btnFirstPage: WhV2PillButtonHandle;
  private readonly btnPrevFish: WhV2PillButtonHandle;
  private readonly btnNextFish: WhV2PillButtonHandle;
  private readonly btnNextPage: WhV2PillButtonHandle;
  private readonly btnInspect: WhV2PillButtonHandle;
  private readonly btnToggleLock: WhV2PillButtonHandle;
  private readonly btnSellFish: WhV2PillButtonHandle;

  private readonly dockBgSprite: Sprite;
  private readonly btnBatchSelectCommon: WhV2PillButtonHandle;
  private readonly btnBatchSell: WhV2PillButtonHandle;
  private readonly btnMoveFish: WhV2PillButtonHandle;

  private readonly feedbackBgSprite: Sprite;
  private readonly pageSummaryLabel: Label;
  private readonly listBody: Label;

  private ownerFilterIdx = 0;
  private rarityFilterIdx = 0;
  private sortIdx = 0;
  private pageLimit = CARDS_PER_PAGE;
  private currentCursor: Id | undefined = undefined;
  private nextCursor: Id | undefined = undefined;
  private pageItems: readonly PublicFish[] = [];
  private pageTotal = 0;
  private pageIndex = 1;
  private selectedIdx = 0;
  private staleResetCount = 0;
  private localCommandInFlight = false;
  private readonly batchSelectedFish = new Map<Id, PublicFish>();
  private lastState: ShellViewState | null = null;
  private unsubArt: (() => void) | null = null;
  private disposed = false;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.artLoader = ctx.artLoader ?? ctx.assets.artLoader ?? null;
    this.node = createUiNode('WarehousePanel', PANEL_WIDTH, PANEL_HEIGHT);

    // 0. Full-bleed warm handmade cream paper backing
    const paperNode = createPanel('WhPaperBg', PANEL_WIDTH + 20, PANEL_HEIGHT + 40, new Color(250, 245, 232, 255), ctx.assets.whiteFrame);
    this.paperBgSprite = paperNode.getComponent(Sprite)!;
    applyHealingSprite(
      this.paperBgSprite,
      this.artLoader?.getFrame('wh_v2_panel_paper') ?? null,
      ctx.assets.whiteFrame,
      new Color(250, 245, 232, 255),
      false
    );
    this.node.addChild(paperNode);

    // 1. Top Header Vignette Zone (V1 `鱼护` + woven basket + lakeside watercolor + capacity bar + `+ 扩容`)
    const headerWaterNode = createUiNode('WhHeaderWaterBg', 440, 144);
    headerWaterNode.setPosition(130, 388, 0);
    this.headerWaterSprite = headerWaterNode.addComponent(Sprite);
    this.headerWaterSprite.type = Sprite.Type.SIMPLE;
    this.headerWaterSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    const hwFrame = this.artLoader?.getFrame('wh_v2_header_water') ?? null;
    if (hwFrame) {
      this.headerWaterSprite.spriteFrame = hwFrame;
    } else {
      this.headerWaterSprite.spriteFrame = ctx.assets.whiteFrame;
      this.headerWaterSprite.color = new Color(255, 255, 255, 0);
    }
    this.node.addChild(headerWaterNode);

    const { node: titleNode } = createLabel('WhPageTitle', '鱼护', {
      fontSize: 40,
      width: 112,
      height: 52,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    titleNode.setPosition(-286, 412, 0);
    this.node.addChild(titleNode);

    const basketNode = createUiNode('WhHeaderBasketIcon', 46, 46);
    basketNode.setPosition(-212, 414, 0);
    this.headerBasketSprite = basketNode.addComponent(Sprite);
    this.headerBasketSprite.type = Sprite.Type.SIMPLE;
    this.headerBasketSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    const hbFrame = this.artLoader?.getFrame('home_v2_icon_basket') ?? this.artLoader?.getFrame('icon_nav_keep') ?? null;
    if (hbFrame) {
      this.headerBasketSprite.spriteFrame = hbFrame;
    } else {
      this.headerBasketSprite.spriteFrame = ctx.assets.whiteFrame;
      this.headerBasketSprite.color = new Color(255, 255, 255, 0);
    }
    this.node.addChild(basketNode);

    const { node: capNode, label: capLbl } = createLabel('WhCapacityLabel', '0 / 8 · 初始鱼护', {
      fontSize: 20,
      width: 440,
      height: 28,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    capNode.setPosition(-118, 376, 0);
    this.capacityTitleLabel = capLbl;
    this.node.addChild(capNode);

    this.capacityBar = createWhV2CapacityBar('WhCapacityBar', 506, 28, ctx.assets, this.artLoader);
    this.capacityBar.root.setPosition(-84, 349, 0);
    this.node.addChild(this.capacityBar.root);

    this.btnGoExpand = createWhV2PillButton({
      name: 'BtnWhGoExpand',
      text: '+ 扩容',
      width: 146,
      height: 44,
      variant: 'GOLD',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 19,
      onClick: () => this.ctx.router.navigate('shop'),
    });
    this.btnGoExpand.node.setPosition(262, 352, 0);
    this.node.addChild(this.btnGoExpand.node);

    // 2. Wavy Recovery / Pending / Full-Keep Status Banner
    this.bannerNode = createPanel('PendingCard', 676, 76, new Color(238, 248, 244, 255), ctx.assets.whiteFrame);
    this.bannerNode.setPosition(0, WH_V2_LAYOUT.bannerY, 0);
    this.bannerBgSprite = this.bannerNode.getComponent(Sprite)!;
    applyHealingSprite(
      this.bannerBgSprite,
      this.artLoader?.getFrame('wh_v2_banner_recovery') ?? null,
      ctx.assets.whiteFrame,
      new Color(238, 248, 244, 255),
      true
    );

    const waveNode = createUiNode('WhBannerWaveIcon', 46, 46);
    waveNode.setPosition(-300, 0, 0);
    this.bannerWaveSprite = waveNode.addComponent(Sprite);
    this.bannerWaveSprite.type = Sprite.Type.SIMPLE;
    this.bannerWaveSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    const wvFrame = this.artLoader?.getFrame('wh_v2_icon_wave') ?? null;
    if (wvFrame) {
      this.bannerWaveSprite.spriteFrame = wvFrame;
    } else {
      this.bannerWaveSprite.spriteFrame = ctx.assets.whiteFrame;
      this.bannerWaveSprite.color = new Color(255, 255, 255, 0);
    }
    this.bannerNode.addChild(waveNode);

    const { node: pBodyNode, label: pBodyLbl } = createLabel('PendingCard_Body', '等待鱼护数据…', {
      fontSize: 18,
      width: 416,
      height: 50,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    pBodyNode.setPosition(-54, 0, 0);
    this.pendingBody = pBodyLbl;
    this.bannerNode.addChild(pBodyNode);

    this.btnPendingToWh = createWhV2PillButton({
      name: 'BtnPendingToWh',
      text: '待处理入护',
      width: 118,
      height: 40,
      variant: 'MINT',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 15,
      onClick: () => this.movePendingToWarehouse(),
    });
    this.btnPendingToWh.node.setPosition(34, 0, 0);
    this.btnPendingToWh.node.active = false;
    this.bannerNode.addChild(this.btnPendingToWh.node);

    this.btnPendingSell = createWhV2PillButton({
      name: 'BtnPendingSell',
      text: '出售待处理',
      width: 118,
      height: 40,
      variant: 'GOLD',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 15,
      onClick: () => {
        const pending = this.lastState?.inventory?.pending;
        if (pending) this.requestSellFish(pending);
      },
    });
    this.btnPendingSell.node.setPosition(158, 0, 0);
    this.btnPendingSell.node.active = false;
    this.bannerNode.addChild(this.btnPendingSell.node);

    this.btnResumeFishing = createWhV2PillButton({
      name: 'BtnWhResumeFishing',
      text: '返回垂钓',
      width: 152,
      height: 48,
      variant: 'CREAM',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 19,
      onClick: () => this.resumeOrReturnFishing(),
    });
    this.btnResumeFishing.node.setPosition(244, 0, 0);
    this.bannerNode.addChild(this.btnResumeFishing.node);
    this.node.addChild(this.bannerNode);

    // 3. Filter & Sort Pill Strip (3 V1 owner pills + hidden compat BtnWhOwner cycler + rarity + sort)
    const filterRow = createUiNode('WhFilterRow', 676, 42);
    filterRow.setPosition(0, WH_V2_LAYOUT.filterY, 0);

    this.btnOwnerAll = createWhV2PillButton({
      name: 'BtnWhOwnerAll',
      text: '全部',
      width: 86,
      height: 38,
      variant: 'MINT',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 16,
      onClick: () => {
        this.ownerFilterIdx = 0;
        this.resetToFirstPage();
      },
    });
    this.btnOwnerAll.node.setPosition(-295, 0, 0);
    filterRow.addChild(this.btnOwnerAll.node);

    this.btnOwnerWh = createWhV2PillButton({
      name: 'BtnWhOwnerWh',
      text: '鱼护中',
      width: 100,
      height: 38,
      variant: 'CREAM',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 16,
      onClick: () => {
        this.ownerFilterIdx = 1;
        this.resetToFirstPage();
      },
    });
    this.btnOwnerWh.node.setPosition(-194, 0, 0);
    filterRow.addChild(this.btnOwnerWh.node);

    this.btnOwnerTank = createWhV2PillButton({
      name: 'BtnWhOwnerTank',
      text: '鱼缸中',
      width: 100,
      height: 38,
      variant: 'CREAM',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 16,
      onClick: () => {
        this.ownerFilterIdx = 2;
        this.resetToFirstPage();
      },
    });
    this.btnOwnerTank.node.setPosition(-86, 0, 0);
    filterRow.addChild(this.btnOwnerTank.node);

    // Zero-size hidden compatibility cycler preserving existing FE-UI-001 automated test harness
    this.btnFilterOwner = createWhV2PillButton({
      name: 'BtnWhOwner',
      text: '归属:全部',
      width: 24,
      height: 24,
      variant: 'CREAM',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 12,
      onClick: () => {
        this.ownerFilterIdx = (this.ownerFilterIdx + 1) % OWNER_FILTERS.length;
        this.resetToFirstPage();
      },
    });
    this.btnFilterOwner.node.setScale(0.001, 0.001, 1);
    this.btnFilterOwner.node.setPosition(-330, -18, 0);
    filterRow.addChild(this.btnFilterOwner.node);

    this.btnFilterRarity = createWhV2PillButton({
      name: 'BtnWhRarity',
      text: '稀有:全部 ▾',
      width: 148,
      height: 38,
      variant: 'CREAM',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 15,
      onClick: () => {
        this.rarityFilterIdx = (this.rarityFilterIdx + 1) % RARITY_FILTERS.length;
        this.resetToFirstPage();
      },
    });
    this.btnFilterRarity.node.setPosition(132, 0, 0);
    filterRow.addChild(this.btnFilterRarity.node);

    this.btnSort = createWhV2PillButton({
      name: 'BtnWhSort',
      text: '按时间 ▾',
      width: 122,
      height: 38,
      variant: 'CREAM',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 15,
      onClick: () => {
        this.sortIdx = (this.sortIdx + 1) % SORTS.length;
        this.resetToFirstPage();
      },
    });
    this.btnSort.node.setPosition(276, 0, 0);
    filterRow.addChild(this.btnSort.node);
    this.node.addChild(filterRow);

    // 4. 2x2 Illustrated Fish Specimen Grid (exact intact 148x96 fish frames!)
    const gridContainer = createUiNode('WhFishGrid', 676, 392);
    gridContainer.setPosition(0, WH_V2_LAYOUT.gridCenterY, 0);
    for (let i = 0; i < CARDS_PER_PAGE; i += 1) {
      const card = createWhV2FishCard(i, ctx.assets, this.artLoader, (idx) => {
        if (idx >= 0 && idx < this.pageItems.length) {
          this.selectedIdx = idx;
          if (this.lastState) this.render(this.lastState);
        }
      });
      this.fishCards.push(card);
      gridContainer.addChild(card.root);
    }

    // Illustrated Empty State
    this.emptyGroupNode = createUiNode('WhEmptyGroup', 460, 200);
    const ebNode = createUiNode('WhEmptyBasketIcon', 82, 82);
    ebNode.setPosition(0, 38, 0);
    this.emptyBasketSprite = ebNode.addComponent(Sprite);
    this.emptyBasketSprite.type = Sprite.Type.SIMPLE;
    this.emptyBasketSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    const ebFrame = this.artLoader?.getFrame('home_v2_icon_basket') ?? this.artLoader?.getFrame('icon_nav_keep') ?? null;
    if (ebFrame) {
      this.emptyBasketSprite.spriteFrame = ebFrame;
    } else {
      this.emptyBasketSprite.spriteFrame = ctx.assets.whiteFrame;
      this.emptyBasketSprite.color = new Color(255, 255, 255, 0);
    }
    this.emptyGroupNode.addChild(ebNode);

    const { node: emptyNode } = createLabel('WhEmptyLabel', '当前筛选条件下暂无鱼获', {
      fontSize: 22,
      width: 440,
      height: 36,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    emptyNode.setPosition(0, -24, 0);
    this.emptyGroupNode.addChild(emptyNode);

    const { node: emptySub } = createLabel('WhEmptySubLabel', '回到水岸抛出鱼竿，钓上的鱼儿会收进这里', {
      fontSize: 16,
      width: 440,
      height: 28,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.mutedInk,
      overflow: Label.Overflow.SHRINK,
    });
    emptySub.setPosition(0, -56, 0);
    this.emptyGroupNode.addChild(emptySub);
    this.emptyGroupNode.active = false;
    gridContainer.addChild(this.emptyGroupNode);
    this.node.addChild(gridContainer);

    // 5. Compact Pagination & Single-Fish Toolbar
    const pageToolbar = createUiNode('WhPageToolbar', 676, 44);
    pageToolbar.setPosition(0, WH_V2_LAYOUT.pageToolbarY, 0);

    this.btnFirstPage = createWhV2PillButton({
      name: 'BtnWhFirst',
      text: '首页',
      width: 112,
      height: 38,
      variant: 'CREAM',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 14,
      onClick: () => this.resetToFirstPage(),
    });
    this.btnFirstPage.node.setPosition(-282, 0, 0);
    pageToolbar.addChild(this.btnFirstPage.node);

    this.btnPrevFish = createWhV2PillButton({
      name: 'BtnWhPrevFish',
      text: '‹',
      width: 42,
      height: 38,
      variant: 'CREAM',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 22,
      onClick: () => this.stepSelected(-1),
    });
    this.btnPrevFish.node.setPosition(-199, 0, 0);
    pageToolbar.addChild(this.btnPrevFish.node);

    this.btnNextFish = createWhV2PillButton({
      name: 'BtnWhNextFish',
      text: '›',
      width: 42,
      height: 38,
      variant: 'CREAM',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 22,
      onClick: () => this.stepSelected(1),
    });
    this.btnNextFish.node.setPosition(-151, 0, 0);
    pageToolbar.addChild(this.btnNextFish.node);

    this.btnNextPage = createWhV2PillButton({
      name: 'BtnWhNext',
      text: '下一页',
      width: 90,
      height: 38,
      variant: 'MINT',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 14,
      onClick: () => this.goNextPage(),
    });
    this.btnNextPage.node.setPosition(-79, 0, 0);
    pageToolbar.addChild(this.btnNextPage.node);

    this.btnInspect = createWhV2PillButton({
      name: 'BtnWhInspect',
      text: '详情',
      width: 88,
      height: 38,
      variant: 'CREAM',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 15,
      onClick: () => this.inspectSelected(),
    });
    this.btnInspect.node.setPosition(34, 0, 0);
    pageToolbar.addChild(this.btnInspect.node);

    this.btnToggleLock = createWhV2PillButton({
      name: 'BtnWhLock',
      text: '手动锁定',
      width: 102,
      height: 38,
      variant: 'CREAM',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 15,
      onClick: () => this.toggleLockSelected(),
    });
    this.btnToggleLock.node.setPosition(136, 0, 0);
    pageToolbar.addChild(this.btnToggleLock.node);

    this.btnSellFish = createWhV2PillButton({
      name: 'BtnWhSell',
      text: '出售选中',
      width: 142,
      height: 38,
      variant: 'CORAL',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 15,
      onClick: () => {
        const fish = this.pageItems[this.selectedIdx];
        if (fish) this.requestSellFish(fish);
      },
    });
    this.btnSellFish.node.setPosition(266, 0, 0);
    pageToolbar.addChild(this.btnSellFish.node);
    this.node.addChild(pageToolbar);

    // 6. V1 Floating Bottom Action Dock (Select Common / Batch Sell / Move to Tank)
    const dockNode = createPanel('WhBottomDock', 676, 80, new Color(255, 252, 244, 255), ctx.assets.whiteFrame);
    dockNode.setPosition(0, WH_V2_LAYOUT.dockY, 0);
    this.dockBgSprite = dockNode.getComponent(Sprite)!;
    applyHealingSprite(
      this.dockBgSprite,
      this.artLoader?.getFrame('wh_v2_bottom_dock') ?? null,
      ctx.assets.whiteFrame,
      new Color(255, 252, 244, 255),
      true
    );

    this.btnBatchSelectCommon = createWhV2PillButton({
      name: 'BtnWhBatchSelectCommon',
      text: '全选普通鱼',
      width: 184,
      height: 54,
      variant: 'CREAM',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 17,
      onClick: () => this.toggleBatchSelectCommon(),
    });
    this.btnBatchSelectCommon.node.setPosition(-232, 0, 0);
    dockNode.addChild(this.btnBatchSelectCommon.node);

    this.btnBatchSell = createWhV2PillButton({
      name: 'BtnWhBatchSell',
      text: '批量出售 (0)',
      width: 228,
      height: 54,
      variant: 'GOLD',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 18,
      iconKey: 'home_v2_icon_coin',
      iconSize: 28,
      onClick: () => this.requestBatchSell(),
    });
    this.btnBatchSell.node.setPosition(-14, 0, 0);
    dockNode.addChild(this.btnBatchSell.node);

    this.btnMoveFish = createWhV2PillButton({
      name: 'BtnWhMove',
      text: '放入鱼缸',
      width: 214,
      height: 54,
      variant: 'MINT',
      assets: ctx.assets,
      artLoader: this.artLoader,
      fontSize: 18,
      iconKey: 'wh_v2_icon_tank',
      iconSize: 30,
      onClick: () => this.moveSelectedFish(),
    });
    this.btnMoveFish.node.setPosition(218, 0, 0);
    dockNode.addChild(this.btnMoveFish.node);
    this.node.addChild(dockNode);

    // 7. Page Summary & Clean Player Feedback Pill
    const fbCard = createPanel('WhListCard', 676, 54, new Color(252, 248, 238, 255), ctx.assets.whiteFrame);
    fbCard.setPosition(0, WH_V2_LAYOUT.feedbackY, 0);
    this.feedbackBgSprite = fbCard.getComponent(Sprite)!;
    applyHealingSprite(
      this.feedbackBgSprite,
      this.artLoader?.getFrame('wh_v2_pill_cream') ?? null,
      ctx.assets.whiteFrame,
      new Color(252, 248, 238, 255),
      true
    );

    const { node: pgSumNode, label: pgSumLbl } = createLabel('WhPageSummary', '', {
      fontSize: 14,
      width: 636,
      height: 20,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.mutedInk,
      overflow: Label.Overflow.SHRINK,
    });
    pgSumNode.setPosition(0, 12, 0);
    this.pageSummaryLabel = pgSumLbl;
    fbCard.addChild(pgSumNode);

    const { node: fbNode, label: fbLbl } = createLabel('WhFeedbackBody', '', {
      fontSize: 15,
      width: 636,
      height: 22,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.mintDeep,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    fbNode.setPosition(0, -10, 0);
    this.listBody = fbLbl;
    fbCard.addChild(fbNode);
    this.node.addChild(fbCard);

    if (this.artLoader) {
      this.unsubArt = this.artLoader.subscribe(() => {
        if (this.disposed || !this.lastState) return;
        this.render(this.lastState);
      });
    }
  }

  private resolvePublicRarityMap(): Map<Id, Rarity> {
    const map = new Map<Id, Rarity>();
    let cursor: Id | undefined = undefined;
    for (let guard = 0; guard < 10; guard += 1) {
      const res = this.ctx.controller.queryEncyclopedia({ limit: 50, ...(cursor ? { cursor } : {}) });
      if (!res.ok) break;
      for (const sp of res.data.items) {
        map.set(sp.id, sp.rarity);
      }
      if (!res.data.nextCursor) break;
      cursor = res.data.nextCursor;
    }
    return map;
  }

  private resetToFirstPage(): void {
    this.currentCursor = undefined;
    this.pageIndex = 1;
    this.selectedIdx = 0;
    if (this.lastState) this.render(this.lastState);
  }

  private goNextPage(): void {
    if (!this.nextCursor) return;
    // Pass opaque cursor verbatim without parsing or splicing
    this.currentCursor = this.nextCursor;
    this.pageIndex += 1;
    this.selectedIdx = 0;
    if (this.lastState) this.render(this.lastState);
  }

  private stepSelected(delta: number): void {
    if (this.pageItems.length === 0) return;
    this.selectedIdx = (this.selectedIdx + delta + this.pageItems.length) % this.pageItems.length;
    if (this.lastState) this.render(this.lastState);
  }

  private runGuardedCommand(fn: () => Promise<unknown>): void {
    if (this.disposed || this.localCommandInFlight) return;
    this.localCommandInFlight = true;
    void fn().finally(() => {
      this.localCommandInFlight = false;
      if (!this.disposed) {
        const latest = this.ctx.controller.getState?.() ?? this.lastState;
        if (latest) this.render(latest);
      }
    });
  }

  private movePendingToWarehouse(): void {
    const s = this.ctx.controller.getState?.() ?? this.lastState;
    const pending = s?.inventory?.pending;
    if (!s || !pending || !s.canDispatchBusinessCommands || this.localCommandInFlight) return;
    this.runGuardedCommand(() =>
      this.ctx.controller.dispatchCommand({
        type: 'MOVE_FISH',
        fishId: pending.id,
        destination: { kind: 'WAREHOUSE' },
      })
    );
  }

  private resumeOrReturnFishing(): void {
    const s = this.ctx.controller.getState?.() ?? this.lastState;
    if (!s) {
      this.ctx.router.navigate('home');
      return;
    }
    const inv = s.inventory;
    const isPaused = s.fishing?.phase === 'PAUSED';
    if (isPaused) {
      // B1-06: strictly forbid premature resume while pending exists or warehouse is still full
      if (!inv || inv.pending || inv.count >= inv.capacity || !s.canDispatchBusinessCommands || this.localCommandInFlight) {
        return;
      }
      this.runGuardedCommand(async () => {
        const res = await this.ctx.controller.dispatchCommand({ type: 'RESUME_FISHING' });
        if (!this.disposed && res && (res as { ok?: boolean }).ok === true) {
          this.ctx.router.navigate('home');
        }
      });
      return;
    }
    this.ctx.router.navigate('home');
  }

  private inspectSelected(): void {
    const fish = this.pageItems[this.selectedIdx];
    if (!fish) return;
    const res = this.ctx.controller.queryFishArchive(fish.id);
    if (res.ok === false) {
      this.ctx.dialog.showInfo('鱼获档案', formatErrorCode(res.error.code));
      return;
    }
    const a = res.data;
    const regionEntry = this.lastState?.regions.find((r) => r.id === a.selection.regionId);
    const rodEntry = this.lastState?.equipmentCatalog.find((e) => e.id === a.selection.rodId && e.kind === 'ROD');
    const lineEntry = this.lastState?.equipmentCatalog.find((e) => e.id === a.selection.lineId && e.kind === 'LINE');
    const baitEntry = this.lastState?.equipmentCatalog.find((e) => e.id === a.selection.baitId && e.kind === 'BAIT');
    const flags: string[] = [];
    if (a.flags.newRecord) flags.push('★ 新纪录');
    if (a.flags.firstSpecies) flags.push('✦ 首次发现鱼种');
    if (a.flags.firstRegion) flags.push('✦ 首次在该区捕获');
    if (a.flags.firstColor) flags.push('✦ 首次解锁体色');

    this.ctx.dialog.showInfo(
      `鱼获档案 · ${localizeKey(fish.nameKey)}`,
      [
        `鱼种：${localizeKey(`name.${a.speciesId}`)} · 体色：${localizeKey(a.colorId)}`,
        `重量与体型：${a.weightG}g（${GRADE_TEXT[a.grade]}） · 捕获等级 Lv.${a.level}`,
        `当前估值：${fish.saleGold} 金币 · 状态：${fish.manualLocked ? '已手动锁定' : fish.protected ? '受保留策略保护' : '可自由出售'}`,
        `捕获钓点：${localizeKey(regionEntry?.nameKey ?? a.selection.regionId)} · ${localizeKey(a.selection.positionId)}`,
        `当时钓组：${localizeKey(rodEntry?.nameKey ?? a.selection.rodId)} · ${localizeKey(lineEntry?.nameKey ?? a.selection.lineId)} · ${localizeKey(baitEntry?.nameKey ?? a.selection.baitId)}`,
        `纪念徽记：${flags.length > 0 ? flags.join(' / ') : '常规捕获'}`,
      ].join('\n')
    );
  }

  private toggleLockSelected(): void {
    const s = this.ctx.controller.getState?.() ?? this.lastState;
    const fish = this.pageItems[this.selectedIdx];
    if (!s || !fish || !s.canDispatchBusinessCommands || this.localCommandInFlight) return;
    this.runGuardedCommand(() =>
      this.ctx.controller.dispatchCommand({
        type: 'SET_FISH_LOCK',
        fishId: fish.id,
        locked: !fish.manualLocked,
      })
    );
  }

  private findLiveFishById(fishId: Id, ownerHint: Owner): PublicFish | null | 'QUERY_FAILED' {
    const live = this.ctx.controller.getState?.() ?? this.lastState;
    if (live?.inventory?.pending?.id === fishId) return live.inventory.pending;
    let cursor: Id | undefined = undefined;
    for (let guard = 0; guard < 20; guard += 1) {
      const res = this.ctx.controller.queryFish({
        owner: ownerHint,
        limit: 20,
        sort: 'TIME_DESC',
        ...(cursor ? { cursor } : {}),
      });
      if (res.ok === false) return 'QUERY_FAILED';
      const found = res.data.items.find((i) => i.id === fishId);
      if (found) return found;
      if (!res.data.nextCursor) return null;
      cursor = res.data.nextCursor;
    }
    return null;
  }

  private requestSellFish(fish: PublicFish): void {
    const s = this.ctx.controller.getState?.() ?? this.lastState;
    if (!s || !s.canDispatchBusinessCommands || this.localCommandInFlight) return;
    if (fish.protected) {
      const capturedPrice = fish.saleGold;
      const capturedOwner = fish.owner;
      this.ctx.dialog.showConfirm({
        title: '出售受保护鱼获确认',
        body: [
          `鱼获：${localizeKey(fish.nameKey)} (${fish.weightG}g / ${GRADE_TEXT[fish.grade]})`,
          `当前后端报价：${fish.saleGold} 金币`,
          `保护状态：${fish.manualLocked ? '已手动锁定' : '命中保留策略'}`,
          '',
          '该鱼获受保护，确认后将执行正式出售（confirmProtected=true）。',
        ].join('\n'),
        confirmLabel: '确认出售受保护鱼',
        danger: true,
        onConfirm: () => {
          const liveState = this.ctx.controller.getState?.() ?? this.lastState;
          if (!liveState || liveState.destroyed || !liveState.canDispatchBusinessCommands || this.localCommandInFlight) {
            this.ctx.dialog.showInfo('暂不可执行出售', '当前状态暂不可派发出售指令，请稍后再试。');
            return;
          }
          const liveFish = this.findLiveFishById(fish.id, capturedOwner);
          if (liveFish === 'QUERY_FAILED') {
            this.ctx.dialog.showInfo('出售前复核失败', '暂时无法确认该鱼获最新状态，本次出售已安全取消。');
            return;
          }
          if (!liveFish) {
            this.ctx.dialog.showInfo('出售对象已变化', '该鱼获已不在原位置或已出售，本次出售已安全取消。');
            return;
          }
          if (liveFish.saleGold !== capturedPrice) {
            this.ctx.dialog.showInfo('报价已变化', `该鱼获最新报价为 ${liveFish.saleGold} 金币，请重新确认后再出售。`);
            return;
          }
          this.batchSelectedFish.delete(fish.id);
          this.runGuardedCommand(() =>
            this.ctx.controller.dispatchCommand({
              type: 'SELL_FISH',
              fishIds: [fish.id],
              confirmProtected: true,
            })
          );
        },
      });
      return;
    }
    this.batchSelectedFish.delete(fish.id);
    this.runGuardedCommand(() =>
      this.ctx.controller.dispatchCommand({
        type: 'SELL_FISH',
        fishIds: [fish.id],
        confirmProtected: false,
      })
    );
  }

  private isBatchEligibleFish(f: PublicFish): boolean {
    return f.owner.kind === 'WAREHOUSE' && !f.manualLocked && !f.protected && f.colorId === 'normal';
  }

  private toggleBatchSelectCommon(): void {
    const s = this.lastState;
    if (!s) return;
    if (this.batchSelectedFish.size > 0) {
      this.batchSelectedFish.clear();
      this.render(s);
      return;
    }

    const scan = collectAllCommonWarehouseFish((req) => this.ctx.controller.queryFish(req));
    if (scan.ok === false) {
      this.ctx.dialog.showInfo('暂无法筛选普通鱼', formatBatchScanFailure(scan));
      return;
    }

    // Strict public-field filter: warehouse only, unlocked, unprotected, normal color only
    const eligible = scan.eligibleList.filter((f) => this.isBatchEligibleFish(f));
    if (eligible.length === 0) {
      this.batchSelectedFish.clear();
      this.render(s);
      this.ctx.dialog.showInfo(
        '暂无可批售普通鱼',
        '当前鱼护中没有同时满足「普通稀有度、普通体色、未锁定且未受保留策略保护」的鱼获。'
      );
      return;
    }

    this.batchSelectedFish.clear();
    for (const f of eligible) {
      this.batchSelectedFish.set(f.id, f);
    }
    this.render(s);
  }

  private requestBatchSell(): void {
    const s = this.ctx.controller.getState?.() ?? this.lastState;
    if (!s || !s.canDispatchBusinessCommands || this.batchSelectedFish.size === 0 || this.localCommandInFlight) return;

    // Re-verify live projection across ALL warehouse pages so locked/protected/moved fish are never included
    // and later-page IDs are never truncated; never auto-adds newly caught fish.
    const preScan = collectAllCommonWarehouseFish((req) => this.ctx.controller.queryFish(req));
    if (preScan.ok === false) {
      this.ctx.dialog.showInfo('批量出售校验失败', formatBatchScanFailure(preScan));
      return;
    }

    const preCheck = verifyBatchSelectionAgainstScan(Array.from(this.batchSelectedFish.keys()), preScan);
    if (preCheck.verified.length === 0) {
      this.batchSelectedFish.clear();
      this.render(s);
      this.ctx.dialog.showInfo('没有可出售的已选鱼获', '所选鱼获状态已变化或受保护，已安全清空批选。');
      return;
    }

    this.batchSelectedFish.clear();
    for (const f of preCheck.verified) {
      this.batchSelectedFish.set(f.id, f);
    }
    if (preCheck.removedCount > 0) {
      this.render(s);
    }

    const changeNote =
      preCheck.removedCount > 0
        ? `提示：已有 ${preCheck.removedCount} 条已选鱼获因锁定、保护或移出而自动剔除（不会纳入新增鱼获）。`
        : undefined;
    this.openBatchSellConfirmDialog(preCheck.verified, false, changeNote);
  }

  private openBatchSellConfirmDialog(
    verified: readonly PublicFish[],
    isReconfirm: boolean,
    changeNote?: string
  ): void {
    const snapshot = createConfirmedBatchSnapshot(verified);
    const totalGoldText = sumFishSaleGold(verified);
    const bodyLines = [
      `即将出售 ${verified.length} 条普通未锁定鱼获`,
      `当前后端单鱼报价合计：${totalGoldText} 金币`,
      ...(changeNote ? ['', changeNote] : []),
      '',
      '安全保证：已自动排除所有手动锁定、保留策略保护、异色及鱼缸中鱼获；确认期间新增鱼获不会并入本次批售。实际成交以后端回执为准。',
    ];

    this.ctx.dialog.showConfirm({
      title: isReconfirm ? '批售内容已变化，请重新确认' : '批量出售普通鱼确认',
      body: bodyLines.join('\n'),
      confirmLabel: `确认出售 (${verified.length}条)`,
      danger: true,
      onConfirm: () => {
        const liveState = this.ctx.controller.getState?.() ?? this.lastState;
        if (!liveState || liveState.destroyed || !liveState.canDispatchBusinessCommands || this.localCommandInFlight) {
          this.ctx.dialog.showInfo('暂不可执行批量出售', '当前状态暂不可派发出售指令，请稍后再试。');
          return;
        }

        const finalScan = collectAllCommonWarehouseFish((req) => this.ctx.controller.queryFish(req));
        if (finalScan.ok === false) {
          this.ctx.dialog.showInfo('确认前复核失败', formatBatchScanFailure(finalScan));
          return;
        }

        const check = verifyConfirmedBatchSnapshot(snapshot, finalScan);
        if (check.status === 'CHANGED') {
          this.batchSelectedFish.clear();
          for (const f of check.remainingEligible) {
            this.batchSelectedFish.set(f.id, f);
          }
          this.render(liveState);

          if (check.remainingEligible.length === 0) {
            this.ctx.dialog.showInfo(
              '批量出售已取消',
              '确认期间所选鱼获已全部锁定、受保护或移出鱼护，已安全阻止本次出售。'
            );
            return;
          }

          const notes: string[] = [];
          if (check.removedCount > 0) {
            notes.push(`已有 ${check.removedCount} 条鱼获因锁定、保护、移出或已出售而不再符合条件`);
          }
          if (check.priceChangedCount > 0) {
            notes.push(`有 ${check.priceChangedCount} 条鱼获报价发生变动`);
          }
          this.openBatchSellConfirmDialog(
            check.remainingEligible,
            true,
            `${notes.join('，')}，请核对最新数量与报价后重新确认。`
          );
          return;
        }

        this.localCommandInFlight = true;
        void this.ctx.controller
          .dispatchCommand({
            type: 'SELL_FISH',
            fishIds: [...check.fishIds],
            confirmProtected: false,
          })
          .then((res) => {
            if (this.disposed) return;
            if (res.ok === true) {
              for (const soldId of res.data.fishIds) {
                this.batchSelectedFish.delete(soldId);
              }
            }
          })
          .finally(() => {
            this.localCommandInFlight = false;
            if (this.disposed) return;
            const latest = this.ctx.controller.getState?.() ?? this.lastState;
            if (latest) this.render(latest);
          });
      },
    });
  }

  private moveSelectedFish(): void {
    const s = this.ctx.controller.getState?.() ?? this.lastState;
    const fish = this.pageItems[this.selectedIdx];
    if (!s || !fish || !s.canDispatchBusinessCommands || this.localCommandInFlight) return;
    if (fish.owner.kind === 'TANK') {
      this.runGuardedCommand(() =>
        this.ctx.controller.dispatchCommand({
          type: 'MOVE_FISH',
          fishId: fish.id,
          destination: { kind: 'WAREHOUSE' },
        })
      );
      return;
    }
    const firstTank = s.tanks[0];
    if (!firstTank) {
      this.ctx.dialog.showInfo('暂无可用鱼缸', '请先在「收藏 → 水族馆」页面购买鱼缸后再放入鱼获。');
      return;
    }
    this.runGuardedCommand(() =>
      this.ctx.controller.dispatchCommand({
        type: 'MOVE_FISH',
        fishId: fish.id,
        destination: { kind: 'TANK', tankId: firstTank.id },
      })
    );
  }

  private refreshStaticArt(): void {
    applyHealingSprite(
      this.paperBgSprite,
      this.artLoader?.getFrame('wh_v2_panel_paper') ?? null,
      this.ctx.assets.whiteFrame,
      new Color(250, 245, 232, 255),
      false
    );
    const hw = this.artLoader?.getFrame('wh_v2_header_water') ?? null;
    if (hw) {
      this.headerWaterSprite.spriteFrame = hw;
      this.headerWaterSprite.color = Color.WHITE.clone();
    }
    const hb = this.artLoader?.getFrame('home_v2_icon_basket') ?? this.artLoader?.getFrame('icon_nav_keep') ?? null;
    if (hb) {
      this.headerBasketSprite.spriteFrame = hb;
      this.headerBasketSprite.color = Color.WHITE.clone();
      this.emptyBasketSprite.spriteFrame = hb;
      this.emptyBasketSprite.color = Color.WHITE.clone();
    }
    const wv = this.artLoader?.getFrame('wh_v2_icon_wave') ?? null;
    if (wv) {
      this.bannerWaveSprite.spriteFrame = wv;
      this.bannerWaveSprite.color = Color.WHITE.clone();
    }
    applyHealingSprite(
      this.dockBgSprite,
      this.artLoader?.getFrame('wh_v2_bottom_dock') ?? null,
      this.ctx.assets.whiteFrame,
      new Color(255, 252, 244, 255),
      true
    );
    applyHealingSprite(
      this.feedbackBgSprite,
      this.artLoader?.getFrame('wh_v2_pill_cream') ?? null,
      this.ctx.assets.whiteFrame,
      new Color(252, 248, 238, 255),
      true
    );
  }

  render(s: ShellViewState): void {
    this.lastState = s;
    this.refreshStaticArt();
    this.capacityBar.refreshArt(this.artLoader, this.ctx.assets.whiteFrame);

    const inv = s.inventory;
    if (!inv) {
      this.capacityTitleLabel.string = '同步鱼护中…';
      this.pendingBody.string = '等待公开数据';
      this.listBody.string = '';
      this.btnResumeFishing.setPulse(false);
      for (const w of this.fishCards) w.root.active = false;
      return;
    }

    const pending = inv.pending;
    const ratio = inv.capacity > 0 ? inv.count / inv.capacity : 0;
    this.capacityTitleLabel.string = `${inv.count} / ${inv.capacity} · ${localizeKey(inv.warehouseTierId)}`;
    this.capacityBar.setProgress(ratio);

    const isPaused = s.fishing?.phase === 'PAUSED';
    const canCmd = s.canDispatchBusinessCommands && !this.localCommandInFlight;
    const banner = resolveWarehouseBannerState({
      isPaused,
      pauseReason: s.fishing?.pauseReason,
      count: inv.count,
      capacity: inv.capacity,
      hasPending: Boolean(pending),
      canDispatch: canCmd,
    });

    const bannerArtKey = banner.tone === 'ALERT' ? 'wh_v2_banner_alert' : 'wh_v2_banner_recovery';
    const bannerFallback = banner.tone === 'ALERT' ? new Color(254, 238, 228, 255) : new Color(236, 248, 243, 255);
    applyHealingSprite(this.bannerBgSprite, this.artLoader?.getFrame(bannerArtKey) ?? null, this.ctx.assets.whiteFrame, bannerFallback, true);

    if (pending) {
      this.pendingBody.string = `待处理：${localizeKey(pending.nameKey)} ${pending.weightG}g · ${pending.saleGold}金`;
      this.pendingBody.color = new Color(162, 54, 44, 255);
      this.pendingBody.node.setPosition(-138, 0, 0);
      this.pendingBody.node.getComponent(UITransform)?.setContentSize(268, 50);
      this.btnPendingToWh.node.active = true;
      this.btnPendingSell.node.active = true;
      this.btnPendingToWh.setVariant(Boolean(canCmd && inv.count < inv.capacity), 'MINT', '入护', this.artLoader);
      this.btnPendingSell.setVariant(Boolean(canCmd), 'GOLD', '出售', this.artLoader);
      this.btnPendingToWh.node.setPosition(62, 0, 0);
      this.btnPendingSell.node.setPosition(160, 0, 0);
      this.btnResumeFishing.node.setPosition(266, 0, 0);
    } else {
      this.pendingBody.node.setPosition(-54, 0, 0);
      this.pendingBody.node.getComponent(UITransform)?.setContentSize(416, 50);
      this.btnPendingToWh.node.active = false;
      this.btnPendingSell.node.active = false;
      this.btnResumeFishing.node.setPosition(244, 0, 0);

      if (isPaused) {
        if (inv.count < inv.capacity && (s.fishing?.pauseReason === 'WAREHOUSE_FULL' || s.fishing?.pauseReason === 'PENDING_FISH')) {
          this.pendingBody.string = '鱼护曾满已暂停 · 空位已腾出！';
          this.pendingBody.color = HEALING_COLORS.espressoInk.clone();
        } else {
          const reasonText = s.fishing?.pauseReason ? PAUSE_REASON_TEXT[s.fishing.pauseReason] : '垂钓已暂停';
          this.pendingBody.string = `${reasonText} · 整理后再继续`;
          this.pendingBody.color = new Color(156, 68, 46, 255);
        }
      } else if (inv.count >= inv.capacity) {
        this.pendingBody.string = '鱼护已满 · 可批售普通鱼、入缸或扩容';
        this.pendingBody.color = new Color(148, 86, 22, 255);
      } else {
        this.pendingBody.string = '点选鱼卡可查档案、锁定保护或出售';
        this.pendingBody.color = HEALING_COLORS.espressoInk.clone();
      }
    }

    this.btnGoExpand.setVariant(true, 'GOLD', '+ 扩容', this.artLoader);
    this.btnResumeFishing.setVariant(
      banner.resumeButtonEnabled,
      banner.canResumePaused ? 'MINT' : 'CREAM',
      banner.resumeButtonLabel,
      this.artLoader
    );
    this.btnResumeFishing.setPulse(banner.pulseResumeButton);

    const ownerFilter = OWNER_FILTERS[this.ownerFilterIdx];
    const rarityFilter = RARITY_FILTERS[this.rarityFilterIdx];
    const sortMode = SORTS[this.sortIdx];

    let ownerParam: Owner | undefined;
    if (ownerFilter === 'WAREHOUSE') ownerParam = { kind: 'WAREHOUSE' };
    else if (ownerFilter === 'TANK' && s.tanks[0]) ownerParam = { kind: 'TANK', tankId: s.tanks[0].id };

    const buildReq = (cursor?: Id) => ({
      limit: this.pageLimit,
      sort: sortMode,
      ...(cursor ? { cursor } : {}),
      ...(ownerParam ? { owner: ownerParam } : {}),
      ...(rarityFilter ? { rarity: rarityFilter } : {}),
    });

    let pageRes = this.ctx.controller.queryFish(buildReq(this.currentCursor));
    if (pageRes.ok === false && pageRes.error.code === 'STALE_REVISION' && this.currentCursor !== undefined) {
      // Strictly discard stale cursor and reload page 1 per FE-002 §11
      this.currentCursor = undefined;
      this.pageIndex = 1;
      this.selectedIdx = 0;
      this.staleResetCount += 1;
      pageRes = this.ctx.controller.queryFish(buildReq(undefined));
    }

    if (pageRes.ok === true) {
      this.pageItems = pageRes.data.items;
      this.nextCursor = pageRes.data.nextCursor;
      this.pageTotal = pageRes.data.total;
      if (this.selectedIdx >= this.pageItems.length) this.selectedIdx = 0;
    } else {
      this.pageItems = [];
      this.nextCursor = undefined;
      this.pageTotal = 0;
    }

    if (s.lastCommand?.ok && s.lastCommand.commandType === 'SELL_FISH' && s.lastCommand.reply) {
      for (const soldId of s.lastCommand.reply.fishIds) {
        this.batchSelectedFish.delete(soldId);
      }
    }

    // Keep batch selection synced against current visible/protected state
    for (const f of this.pageItems) {
      if (this.batchSelectedFish.has(f.id)) {
        if (!this.isBatchEligibleFish(f)) {
          this.batchSelectedFish.delete(f.id);
        } else {
          this.batchSelectedFish.set(f.id, f);
        }
      }
    }

    this.btnOwnerAll.setVariant(true, ownerFilter === 'ALL' ? 'MINT' : 'CREAM', '全部', this.artLoader);
    this.btnOwnerWh.setVariant(true, ownerFilter === 'WAREHOUSE' ? 'MINT' : 'CREAM', '鱼护中', this.artLoader);
    this.btnOwnerTank.setVariant(true, ownerFilter === 'TANK' ? 'MINT' : 'CREAM', '鱼缸中', this.artLoader);
    this.btnFilterOwner.setVariant(true, 'CREAM', `归属:${OWNER_LABELS[ownerFilter]}`, this.artLoader);
    this.btnFilterRarity.setVariant(true, rarityFilter ? 'GOLD' : 'CREAM', `稀有:${rarityFilter ? RARITY_TEXT[rarityFilter] : '全部'} ▾`, this.artLoader);
    this.btnSort.setVariant(true, 'CREAM', `${SORT_LABELS[sortMode]} ▾`, this.artLoader);

    const rarityMap = this.resolvePublicRarityMap();
    this.emptyGroupNode.active = this.pageItems.length === 0;

    const crownFrame = this.artLoader?.getFrame('wh_v2_icon_crown') ?? null;
    const shieldFrame = this.artLoader?.getFrame('wh_v2_icon_shield') ?? null;
    const lockFrame = this.artLoader?.getFrame('wh_v2_icon_lock') ?? null;
    const sparkleFrame = this.artLoader?.getFrame('wh_v2_icon_sparkle') ?? null;
    const coinFrame = this.artLoader?.getFrame('home_v2_icon_coin') ?? this.artLoader?.getFrame('icon_coin') ?? null;
    const auraFrame = this.artLoader?.getFrame('wh_v2_aura_variant') ?? null;

    for (let i = 0; i < CARDS_PER_PAGE; i += 1) {
      const widget = this.fishCards[i];
      const f = this.pageItems[i];
      if (!f) {
        widget.boundPageIdx = -1;
        widget.root.active = false;
        continue;
      }
      widget.boundPageIdx = i;
      widget.root.active = true;

      const isSelected = i === this.selectedIdx;
      const isBatch = this.batchSelectedFish.has(f.id);
      const speciesRarity = rarityMap.get(f.speciesId);
      const theme = resolveWarehouseCardTheme({
        speciesRarity,
        grade: f.grade,
        colorId: f.colorId,
        isBatchSelected: isBatch,
      });

      widget.selectRing.active = isSelected;
      applyHealingSprite(
        widget.bgSprite,
        this.artLoader?.getFrame(theme.frameKey) ?? null,
        this.ctx.assets.whiteFrame,
        HEALING_COLORS.creamPaper,
        true
      );

      widget.auraSprite.node.active = theme.showVariantAura && Boolean(auraFrame);
      if (auraFrame) widget.auraSprite.spriteFrame = auraFrame;

      // Top-left: authentic rarity badge + optional crown / shield icons
      widget.crownIcon.node.active = theme.showRecordCrown && Boolean(crownFrame);
      if (crownFrame) widget.crownIcon.spriteFrame = crownFrame;

      widget.shieldIcon.node.active = f.protected && !f.manualLocked && Boolean(shieldFrame);
      if (shieldFrame) widget.shieldIcon.spriteFrame = shieldFrame;
      widget.shieldIcon.node.setPosition(widget.crownIcon.node.active ? -114 : -140, 72, 0);

      if (speciesRarity) {
        const tok = RARITY_TOKENS[speciesRarity];
        widget.rarityLabel.string = `${tok.symbol} ${tok.label}`;
        widget.rarityLabel.color = tok.color.clone();
      } else {
        widget.rarityLabel.string = '● 鱼获';
        widget.rarityLabel.color = HEALING_COLORS.mutedInk.clone();
      }
      const rOffset = (widget.crownIcon.node.active ? 28 : 0) + (widget.shieldIcon.node.active ? 24 : 0);
      widget.rarityLabel.node.setPosition(-96 + rOffset, 72, 0);

      // Top-right: lock icon / status text
      widget.lockIcon.node.active = f.manualLocked && Boolean(lockFrame);
      if (lockFrame) widget.lockIcon.spriteFrame = lockFrame;

      if (isBatch) {
        widget.statusLabel.string = '☑ 待批售';
        widget.statusLabel.color = new Color(172, 108, 22, 255);
      } else if (f.manualLocked) {
        widget.statusLabel.string = '已锁定';
        widget.statusLabel.color = HEALING_COLORS.apricotCoral.clone();
      } else if (f.protected) {
        widget.statusLabel.string = '策略保护';
        widget.statusLabel.color = new Color(96, 118, 146, 255);
      } else if (f.owner.kind === 'TANK') {
        widget.statusLabel.string = '鱼缸中';
        widget.statusLabel.color = HEALING_COLORS.mintDeep.clone();
      } else {
        widget.statusLabel.string = '可出售';
        widget.statusLabel.color = HEALING_COLORS.mutedInk.clone();
      }
      widget.statusLabel.node.setPosition(widget.lockIcon.node.active ? 72 : 92, 72, 0);

      // Intact 148x96 fish specimen (Phase A uncut 240x156 source)
      const artKey = resolveSpeciesArtKey(f.speciesId);
      applyHealingSprite(
        widget.fishSprite,
        this.artLoader?.getFrame(artKey) ?? null,
        this.ctx.assets.whiteFrame,
        HEALING_COLORS.mintPrimary,
        false
      );

      widget.nameLabel.string = `${isSelected ? '▶ ' : ''}${localizeKey(f.nameKey)}`;

      // Bottom-left tinted weight + weight-grade pill (UI-R03 separation)
      const gradeTok = GRADE_TOKENS[f.grade];
      widget.gradePillBg.color = new Color(theme.badgeBgHex[0], theme.badgeBgHex[1], theme.badgeBgHex[2], 255);
      widget.gradeLabel.string = `${f.weightG}g · ${gradeTok.label}`;
      widget.gradeLabel.color = new Color(theme.badgeInkHex[0], theme.badgeInkHex[1], theme.badgeInkHex[2], 255);

      // Bottom-right special variant color pill with sparkle icon
      const isVariant = f.colorId !== 'normal';
      widget.colorPillNode.active = isVariant;
      if (isVariant) {
        widget.colorLabel.string = localizeKey(f.colorId);
        widget.colorSparkleIcon.node.active = Boolean(sparkleFrame);
        if (sparkleFrame) widget.colorSparkleIcon.spriteFrame = sparkleFrame;
      }

      // Bottom-right coin + gold pill
      widget.goldCoinIcon.node.active = Boolean(coinFrame);
      if (coinFrame) widget.goldCoinIcon.spriteFrame = coinFrame;
      widget.goldLabel.string = `${f.saleGold}金`;
    }

    // Pagination & single-fish actions
    this.btnFirstPage.setVariant(this.pageIndex > 1, 'CREAM', `首页(第${this.pageIndex}页)`, this.artLoader);
    this.btnNextPage.setVariant(Boolean(this.nextCursor), 'MINT', this.nextCursor ? '下一页' : '末页', this.artLoader);
    this.btnPrevFish.setVariant(this.pageItems.length > 1, 'CREAM', '‹', this.artLoader);
    this.btnNextFish.setVariant(this.pageItems.length > 1, 'CREAM', '›', this.artLoader);

    const sel = this.pageItems[this.selectedIdx];
    this.btnInspect.setVariant(Boolean(sel), 'CREAM', '详情', this.artLoader);
    this.btnToggleLock.setVariant(Boolean(canCmd && sel), sel?.manualLocked ? 'MINT' : 'CREAM', sel?.manualLocked ? '解除锁定' : '手动锁定', this.artLoader);
    this.btnSellFish.setVariant(Boolean(canCmd && sel), 'CORAL', sel?.protected ? '出售(需确认)' : '出售选中', this.artLoader);
    this.btnMoveFish.setVariant(
      Boolean(canCmd && sel),
      'MINT',
      sel?.owner.kind === 'TANK' ? '移回鱼护' : '放入鱼缸',
      this.artLoader
    );

    const batchCount = this.batchSelectedFish.size;
    this.btnBatchSelectCommon.setVariant(
      true,
      batchCount > 0 ? 'GOLD' : 'CREAM',
      batchCount > 0 ? `取消批选 (${batchCount})` : '全选普通鱼',
      this.artLoader
    );
    this.btnBatchSell.setVariant(
      Boolean(canCmd && batchCount > 0),
      'GOLD',
      `批量出售 (${batchCount})`,
      this.artLoader
    );

    this.pageSummaryLabel.string = `筛选共 ${this.pageTotal} 条 · 第 ${this.pageIndex} 页（本页 ${this.pageItems.length} 条）`;

    if (
      s.lastCommand &&
      (s.lastCommand.commandType === 'SELL_FISH' ||
        s.lastCommand.commandType === 'SET_FISH_LOCK' ||
        s.lastCommand.commandType === 'MOVE_FISH' ||
        s.lastCommand.commandType === 'RESUME_FISHING')
    ) {
      if (s.lastCommand.ok) {
        if (s.lastCommand.commandType === 'SELL_FISH') {
          this.listBody.string = `✓ 出售成功（获得 ${s.lastCommand.reply?.goldDelta ?? '0'} 金）`;
        } else if (s.lastCommand.commandType === 'SET_FISH_LOCK') {
          this.listBody.string = '✓ 鱼获锁定状态已更新';
        } else if (s.lastCommand.commandType === 'MOVE_FISH') {
          this.listBody.string = '✓ 鱼获位置已更新';
        } else {
          this.listBody.string = '✓ 已恢复自动垂钓';
        }
        this.listBody.color = HEALING_COLORS.mintDeep.clone();
      } else {
        this.listBody.string = s.lastCommand.errorCode
          ? formatErrorCode(s.lastCommand.errorCode)
          : '操作未成功';
        this.listBody.color = HEALING_COLORS.apricotCoral.clone();
      }
    } else if (batchCount > 0) {
      let sum = 0n;
      for (const f of Array.from(this.batchSelectedFish.values())) sum += BigInt(f.saleGold);
      this.listBody.string = `已选 ${batchCount} 条普通未锁鱼 · 当前报价合计 ${sum.toString()} 金`;
      this.listBody.color = new Color(168, 102, 22, 255);
    } else {
      this.listBody.string = '';
    }
    this.pageSummaryLabel.node.setPosition(0, this.listBody.string.length > 0 ? 12 : 0, 0);
  }

  getSummarySnapshot(): Record<string, unknown> {
    return {
      pageIndex: this.pageIndex,
      pageTotal: this.pageTotal,
      pageItemCount: this.pageItems.length,
      hasNextCursor: Boolean(this.nextCursor),
      staleResetCount: this.staleResetCount,
      selectedFishId: this.pageItems[this.selectedIdx]?.id ?? null,
      batchSelectedCount: this.batchSelectedFish.size,
      batchSelectedIds: Array.from(this.batchSelectedFish.keys()),
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.btnResumeFishing.dispose();
    this.btnGoExpand.dispose();
    this.btnPendingToWh.dispose();
    this.btnPendingSell.dispose();
    this.btnOwnerAll.dispose();
    this.btnOwnerWh.dispose();
    this.btnOwnerTank.dispose();
    this.btnFilterOwner.dispose();
    this.btnFilterRarity.dispose();
    this.btnSort.dispose();
    this.btnFirstPage.dispose();
    this.btnPrevFish.dispose();
    this.btnNextFish.dispose();
    this.btnNextPage.dispose();
    this.btnInspect.dispose();
    this.btnToggleLock.dispose();
    this.btnSellFish.dispose();
    this.btnBatchSelectCommon.dispose();
    this.btnBatchSell.dispose();
    this.btnMoveFish.dispose();
    this.unsubArt?.();
    this.unsubArt = null;
  }
}
