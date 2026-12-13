/**
 * FE-UI-001 Fresh Healing Illustration Warehouse & Full-Keep Recovery Panel (Checkpoint B).
 *
 * Uses strictly official `read.fish(req)`, `read.fishArchive(id)`, `read.encyclopedia(req)`,
 * `inventory()`, `SET_FISH_LOCK`, `SELL_FISH`, `MOVE_FISH`, and `RESUME_FISHING`:
 * - 2x2 illustrated fish keep grid with strict UI-R03 Rarity (from public encyclopedia) vs
 *   Weight Grade dual-encoded visual separation.
 * - Preserves opaque pagination `nextCursor` verbatim; discards cursor & restarts page 1 on `STALE_REVISION`.
 * - Intuitive full-keep / pending-fish recovery banner + one-tap `BtnWhResumeFishing` back to home.
 * - Protected-fish secondary confirmation (`confirmProtected: true`) & safe manual-confirmed batch sell
 *   for unlocked, unprotected, normal-color common warehouse fish (`confirmProtected: false`).
 * - Preserves all FE-002/FE-003 button names and `getSummarySnapshot()` keys.
 */
import { Button, Color, HorizontalTextAlignment, Label, Node, Sprite } from 'cc';
import type { Id, Owner, PublicFish, Rarity } from '@idle-fishing/contracts';
import { formatErrorCode, GRADE_TEXT, PAUSE_REASON_TEXT, RARITY_TEXT } from '../../app/ErrorMessages';
import type { ShellViewState } from '../../app/FormalAppController';
import {
  createLabel,
  createLayoutContainer,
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
import {
  applyHealingSprite,
  createHealingButton,
  createHealingCard,
  createHealingProgressBar,
  type HealingButtonHandle,
  type HealingCardHandle,
  type HealingProgressHandle,
} from './ui-kit/HealingComponents';
import {
  collectAllCommonWarehouseFish,
  createConfirmedBatchSnapshot,
  formatBatchScanFailure,
  sumFishSaleGold,
  verifyBatchSelectionAgainstScan,
  verifyConfirmedBatchSnapshot,
} from './WarehouseBatchSellHelper';

type SortMode = 'TIME_DESC' | 'WEIGHT_DESC' | 'PRICE_DESC';
type OwnerFilter = 'ALL' | 'WAREHOUSE' | 'TANK';

const SORTS: readonly SortMode[] = ['TIME_DESC', 'WEIGHT_DESC', 'PRICE_DESC'];
const OWNER_FILTERS: readonly OwnerFilter[] = ['ALL', 'WAREHOUSE', 'TANK'];
const OWNER_LABELS: Readonly<Record<OwnerFilter, string>> = {
  ALL: '全部',
  WAREHOUSE: '鱼护中',
  TANK: '鱼缸中',
};
const RARITY_FILTERS: readonly (Rarity | null)[] = [null, 'COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'];
const CARDS_PER_PAGE = 4;

interface FishCardWidgets {
  readonly root: Node;
  readonly bgCard: HealingCardHandle;
  readonly fishSprite: Sprite;
  readonly rarityLabel: Label;
  readonly statusLabel: Label;
  readonly nameLabel: Label;
  readonly gradeLabel: Label;
  readonly goldLabel: Label;
  boundPageIdx: number;
}

export class WarehousePanel implements GamePanel {
  readonly id = 'warehouse' as const;
  readonly node: Node;
  private readonly ctx: PanelHostContext;
  private readonly artLoader: HealingArtLoader | null;

  private readonly pendingCard: HealingCardHandle;
  private readonly capacityTitleLabel: Label;
  private readonly capacityBar: HealingProgressHandle;
  private readonly btnGoExpand: HealingButtonHandle;
  private readonly pendingBody: Label;

  private readonly btnPendingToWh: HealingButtonHandle;
  private readonly btnPendingSell: HealingButtonHandle;
  private readonly btnResumeFishing: HealingButtonHandle;

  private readonly btnFilterOwner: HealingButtonHandle;
  private readonly btnFilterRarity: HealingButtonHandle;
  private readonly btnSort: HealingButtonHandle;

  private readonly fishCards: FishCardWidgets[] = [];
  private readonly emptyLabel: Label;

  private readonly btnFirstPage: HealingButtonHandle;
  private readonly btnNextPage: HealingButtonHandle;
  private readonly btnPrevFish: HealingButtonHandle;
  private readonly btnNextFish: HealingButtonHandle;

  private readonly btnInspect: HealingButtonHandle;
  private readonly btnToggleLock: HealingButtonHandle;
  private readonly btnSellFish: HealingButtonHandle;
  private readonly btnMoveFish: HealingButtonHandle;

  private readonly btnBatchSelectCommon: HealingButtonHandle;
  private readonly btnBatchSell: HealingButtonHandle;

  private readonly feedbackCard: HealingCardHandle;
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
  private readonly batchSelectedFish = new Map<Id, PublicFish>();
  private lastState: ShellViewState | null = null;
  private unsubArt: (() => void) | null = null;
  private disposed = false;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.artLoader = ctx.artLoader ?? ctx.assets.artLoader ?? null;
    this.node = createUiNode('WarehousePanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'WarehouseCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      7,
      4,
      false
    );
    this.node.addChild(col);

    // 1. Capacity & Full-Keep / Pending Status Card
    this.pendingCard = createHealingCard('PendingCard', 676, 112, ctx.assets, this.artLoader, 'CREAM');
    const { node: capNode, label: capLbl } = createLabel('WhCapacityLabel', '鱼护 0 / 8', {
      fontSize: 19,
      width: 266,
      height: 28,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    capNode.setPosition(-190, 28, 0);
    this.capacityTitleLabel = capLbl;
    this.pendingCard.node.addChild(capNode);

    this.capacityBar = createHealingProgressBar('WhCapacityBar', 256, 16, ctx.assets, this.artLoader);
    this.capacityBar.root.setPosition(82, 28, 0);
    this.pendingCard.node.addChild(this.capacityBar.root);

    this.btnGoExpand = createHealingButton(
      'BtnWhGoExpand',
      '+ 扩容',
      104,
      36,
      'GOLD',
      ctx.assets,
      () => this.ctx.router.navigate('shop'),
      16,
      this.artLoader
    );
    this.btnGoExpand.node.setPosition(272, 28, 0);
    this.pendingCard.node.addChild(this.btnGoExpand.node);

    const { node: pBodyNode, label: pBodyLbl } = createLabel('PendingCard_Body', '等待鱼护数据…', {
      fontSize: 16,
      width: 644,
      height: 44,
      color: HEALING_COLORS.mutedInk,
      overflow: Label.Overflow.SHRINK,
    });
    pBodyNode.setPosition(0, -20, 0);
    this.pendingBody = pBodyLbl;
    this.pendingCard.node.addChild(pBodyNode);
    col.addChild(this.pendingCard.node);

    // 2. Pending & Full-Recovery Quick Actions Row
    const { node: pendRow, layout: pr } = createLayoutContainer('PendingRow', 676, 44, 'HORIZONTAL', 8, 0, false);
    this.btnPendingToWh = createHealingButton('BtnPendingToWh', '待处理入护', 218, 42, 'MINT', ctx.assets, () => this.movePendingToWarehouse(), 17, this.artLoader);
    this.btnPendingSell = createHealingButton(
      'BtnPendingSell',
      '出售待处理',
      218,
      42,
      'GOLD',
      ctx.assets,
      () => {
        const pending = this.lastState?.inventory?.pending;
        if (pending) this.requestSellFish(pending);
      },
      17,
      this.artLoader
    );
    this.btnResumeFishing = createHealingButton(
      'BtnWhResumeFishing',
      '返回垂钓',
      224,
      42,
      'NEUTRAL',
      ctx.assets,
      () => this.resumeOrReturnFishing(),
      17,
      this.artLoader
    );
    pendRow.addChild(this.btnPendingToWh.node);
    pendRow.addChild(this.btnPendingSell.node);
    pendRow.addChild(this.btnResumeFishing.node);
    col.addChild(pendRow);

    // 3. Filter & Sort Row
    const { node: filterRow, layout: fr } = createLayoutContainer('WhFilterRow', 676, 42, 'HORIZONTAL', 8, 0, false);
    this.btnFilterOwner = createHealingButton(
      'BtnWhOwner',
      '归属:全部',
      220,
      40,
      'NEUTRAL',
      ctx.assets,
      () => {
        this.ownerFilterIdx = (this.ownerFilterIdx + 1) % OWNER_FILTERS.length;
        this.resetToFirstPage();
      },
      16,
      this.artLoader
    );
    this.btnFilterRarity = createHealingButton(
      'BtnWhRarity',
      '稀有:全部',
      220,
      40,
      'NEUTRAL',
      ctx.assets,
      () => {
        this.rarityFilterIdx = (this.rarityFilterIdx + 1) % RARITY_FILTERS.length;
        this.resetToFirstPage();
      },
      16,
      this.artLoader
    );
    this.btnSort = createHealingButton(
      'BtnWhSort',
      '排序:时间',
      220,
      40,
      'NEUTRAL',
      ctx.assets,
      () => {
        this.sortIdx = (this.sortIdx + 1) % SORTS.length;
        this.resetToFirstPage();
      },
      16,
      this.artLoader
    );
    filterRow.addChild(this.btnFilterOwner.node);
    filterRow.addChild(this.btnFilterRarity.node);
    filterRow.addChild(this.btnSort.node);
    col.addChild(filterRow);

    // 4. 2x2 Illustrated Fish Cards Grid
    const gridContainer = createUiNode('WhFishGrid', 676, 372);
    const cardOffsets: readonly [number, number][] = [
      [-172, 95],
      [172, 95],
      [-172, -95],
      [172, -95],
    ];
    for (let i = 0; i < CARDS_PER_PAGE; i += 1) {
      const [cx, cy] = cardOffsets[i];
      const root = createUiNode(`WhFishCard_${i}`, 332, 180);
      root.setPosition(cx, cy, 0);
      const btn = root.addComponent(Button);
      btn.transition = Button.Transition.SCALE;
      btn.zoomScale = 0.98;
      btn.target = root;

      const bgCard = createHealingCard(`WhFishCardBg_${i}`, 332, 180, ctx.assets, this.artLoader, 'CREAM');
      root.addChild(bgCard.node);

      const { node: rNode, label: rarityLabel } = createLabel(`WhFishRarity_${i}`, '', {
        fontSize: 15,
        width: 120,
        height: 24,
        color: HEALING_COLORS.mintDeep,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      rNode.setPosition(-92, 68, 0);
      root.addChild(rNode);

      const { node: stNode, label: statusLabel } = createLabel(`WhFishStatus_${i}`, '', {
        fontSize: 15,
        width: 146,
        height: 24,
        hAlign: HorizontalTextAlignment.RIGHT,
        color: HEALING_COLORS.mutedInk,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      stNode.setPosition(78, 68, 0);
      root.addChild(stNode);

      const spNode = createUiNode(`WhFishArt_${i}`, 114, 74);
      spNode.setPosition(0, 14, 0);
      const fishSprite = spNode.addComponent(Sprite);
      fishSprite.type = Sprite.Type.SIMPLE;
      fishSprite.sizeMode = Sprite.SizeMode.CUSTOM;
      fishSprite.spriteFrame = ctx.assets.whiteFrame;
      fishSprite.color = HEALING_COLORS.mintPrimary.clone();
      root.addChild(spNode);

      const { node: nNode, label: nameLabel } = createLabel(`WhFishName_${i}`, '', {
        fontSize: 19,
        width: 196,
        height: 26,
        color: HEALING_COLORS.espressoInk,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      nNode.setPosition(-54, -40, 0);
      root.addChild(nNode);

      const { node: gNode, label: gradeLabel } = createLabel(`WhFishGrade_${i}`, '', {
        fontSize: 15,
        width: 204,
        height: 24,
        color: HEALING_COLORS.mutedInk,
        overflow: Label.Overflow.SHRINK,
      });
      gNode.setPosition(-50, -66, 0);
      root.addChild(gNode);

      const { node: goNode, label: goldLabel } = createLabel(`WhFishGold_${i}`, '', {
        fontSize: 18,
        width: 108,
        height: 26,
        hAlign: HorizontalTextAlignment.RIGHT,
        color: HEALING_COLORS.honeyGold,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      goNode.setPosition(98, -56, 0);
      root.addChild(goNode);

      const widget: FishCardWidgets = {
        root,
        bgCard,
        fishSprite,
        rarityLabel,
        statusLabel,
        nameLabel,
        gradeLabel,
        goldLabel,
        boundPageIdx: -1,
      };
      root.on(Button.EventType.CLICK, () => {
        if (widget.boundPageIdx >= 0 && widget.boundPageIdx < this.pageItems.length) {
          this.selectedIdx = widget.boundPageIdx;
          if (this.lastState) this.render(this.lastState);
        }
      });
      this.fishCards.push(widget);
      gridContainer.addChild(root);
    }

    const { node: emptyNode, label: emptyLbl } = createLabel('WhEmptyLabel', '当前筛选条件下暂无鱼获', {
      fontSize: 20,
      width: 580,
      height: 40,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.mutedInk,
      overflow: Label.Overflow.SHRINK,
    });
    emptyNode.active = false;
    this.emptyLabel = emptyLbl;
    gridContainer.addChild(emptyNode);
    col.addChild(gridContainer);

    // 5. Pagination & Selection Row
    const { node: pageRow, layout: pgr } = createLayoutContainer('WhPageRow', 676, 42, 'HORIZONTAL', 8, 0, false);
    this.btnFirstPage = createHealingButton('BtnWhFirst', '首页', 163, 40, 'NEUTRAL', ctx.assets, () => this.resetToFirstPage(), 16, this.artLoader);
    this.btnNextPage = createHealingButton('BtnWhNext', '下一页', 163, 40, 'MINT', ctx.assets, () => this.goNextPage(), 16, this.artLoader);
    this.btnPrevFish = createHealingButton('BtnWhPrevFish', '上一条', 163, 40, 'NEUTRAL', ctx.assets, () => this.stepSelected(-1), 16, this.artLoader);
    this.btnNextFish = createHealingButton('BtnWhNextFish', '下一条', 163, 40, 'NEUTRAL', ctx.assets, () => this.stepSelected(1), 16, this.artLoader);
    pageRow.addChild(this.btnFirstPage.node);
    pageRow.addChild(this.btnNextPage.node);
    pageRow.addChild(this.btnPrevFish.node);
    pageRow.addChild(this.btnNextFish.node);
    col.addChild(pageRow);

    // 6. Single-Fish Actions Row
    const { node: actRow, layout: ar } = createLayoutContainer('WhActRow', 676, 46, 'HORIZONTAL', 8, 0, false);
    this.btnInspect = createHealingButton('BtnWhInspect', '详情档案', 163, 44, 'NEUTRAL', ctx.assets, () => this.inspectSelected(), 16, this.artLoader);
    this.btnToggleLock = createHealingButton('BtnWhLock', '手动锁定', 163, 44, 'MINT', ctx.assets, () => this.toggleLockSelected(), 16, this.artLoader);
    this.btnSellFish = createHealingButton(
      'BtnWhSell',
      '出售选中',
      163,
      44,
      'CORAL',
      ctx.assets,
      () => {
        const fish = this.pageItems[this.selectedIdx];
        if (fish) this.requestSellFish(fish);
      },
      16,
      this.artLoader
    );
    this.btnMoveFish = createHealingButton('BtnWhMove', '放入鱼缸', 163, 44, 'GOLD', ctx.assets, () => this.moveSelectedFish(), 16, this.artLoader);
    actRow.addChild(this.btnInspect.node);
    actRow.addChild(this.btnToggleLock.node);
    actRow.addChild(this.btnSellFish.node);
    actRow.addChild(this.btnMoveFish.node);
    col.addChild(actRow);

    // 7. Safe Batch Sell Row (strictly unlocked, unprotected, normal-color common warehouse fish + ConfirmDialog)
    const { node: batchRow, layout: br } = createLayoutContainer('WhBatchRow', 676, 48, 'HORIZONTAL', 10, 0, false);
    this.btnBatchSelectCommon = createHealingButton(
      'BtnWhBatchSelectCommon',
      '全选普通未锁鱼',
      333,
      46,
      'GOLD',
      ctx.assets,
      () => this.toggleBatchSelectCommon(),
      17,
      this.artLoader
    );
    this.btnBatchSell = createHealingButton(
      'BtnWhBatchSell',
      '批量出售 (0条)',
      333,
      46,
      'CORAL',
      ctx.assets,
      () => this.requestBatchSell(),
      17,
      this.artLoader
    );
    batchRow.addChild(this.btnBatchSelectCommon.node);
    batchRow.addChild(this.btnBatchSell.node);
    col.addChild(batchRow);

    // 8. Page Summary & Clean Player Feedback Pill
    this.feedbackCard = createHealingCard('WhListCard', 676, 56, ctx.assets, this.artLoader, 'PILL');
    const { node: pgSumNode, label: pgSumLbl } = createLabel('WhPageSummary', '', {
      fontSize: 15,
      width: 644,
      height: 22,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.mutedInk,
      overflow: Label.Overflow.SHRINK,
    });
    pgSumNode.setPosition(0, 12, 0);
    this.pageSummaryLabel = pgSumLbl;
    this.feedbackCard.node.addChild(pgSumNode);

    const { node: fbNode, label: fbLbl } = createLabel('WhFeedbackBody', '', {
      fontSize: 16,
      width: 644,
      height: 24,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.mintDeep,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    fbNode.setPosition(0, -11, 0);
    this.listBody = fbLbl;
    this.feedbackCard.node.addChild(fbNode);
    col.addChild(this.feedbackCard.node);

    pr.updateLayout();
    fr.updateLayout();
    pgr.updateLayout();
    ar.updateLayout();
    br.updateLayout();
    colLayout.updateLayout();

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

  private movePendingToWarehouse(): void {
    const s = this.lastState;
    const pending = s?.inventory?.pending;
    if (!s || !pending || !s.canDispatchBusinessCommands) return;
    void this.ctx.controller.dispatchCommand({
      type: 'MOVE_FISH',
      fishId: pending.id,
      destination: { kind: 'WAREHOUSE' },
    });
  }

  private resumeOrReturnFishing(): void {
    const s = this.lastState;
    if (!s) {
      this.ctx.router.navigate('home');
      return;
    }
    if (s.fishing?.phase === 'PAUSED' && !s.inventory?.pending && s.canDispatchBusinessCommands) {
      void this.ctx.controller.dispatchCommand({ type: 'RESUME_FISHING' });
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
    const s = this.lastState;
    const fish = this.pageItems[this.selectedIdx];
    if (!s || !fish || !s.canDispatchBusinessCommands) return;
    void this.ctx.controller.dispatchCommand({
      type: 'SET_FISH_LOCK',
      fishId: fish.id,
      locked: !fish.manualLocked,
    });
  }

  private requestSellFish(fish: PublicFish): void {
    const s = this.lastState;
    if (!s || !s.canDispatchBusinessCommands) return;
    if (fish.protected) {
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
          this.batchSelectedFish.delete(fish.id);
          void this.ctx.controller.dispatchCommand({
            type: 'SELL_FISH',
            fishIds: [fish.id],
            confirmProtected: true,
          });
        },
      });
      return;
    }
    this.batchSelectedFish.delete(fish.id);
    void this.ctx.controller.dispatchCommand({
      type: 'SELL_FISH',
      fishIds: [fish.id],
      confirmProtected: false,
    });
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
    if (!s || !s.canDispatchBusinessCommands || this.batchSelectedFish.size === 0) return;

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
        if (!liveState || liveState.destroyed || !liveState.canDispatchBusinessCommands) {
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
            const latest = this.ctx.controller.getState?.() ?? this.lastState;
            if (latest) this.render(latest);
          });
      },
    });
  }

  private moveSelectedFish(): void {
    const s = this.lastState;
    const fish = this.pageItems[this.selectedIdx];
    if (!s || !fish || !s.canDispatchBusinessCommands) return;
    if (fish.owner.kind === 'TANK') {
      void this.ctx.controller.dispatchCommand({
        type: 'MOVE_FISH',
        fishId: fish.id,
        destination: { kind: 'WAREHOUSE' },
      });
      return;
    }
    const firstTank = s.tanks[0];
    if (!firstTank) {
      this.ctx.dialog.showInfo('暂无可用鱼缸', '请先在「收藏 → 水族馆」页面购买鱼缸后再放入鱼获。');
      return;
    }
    void this.ctx.controller.dispatchCommand({
      type: 'MOVE_FISH',
      fishId: fish.id,
      destination: { kind: 'TANK', tankId: firstTank.id },
    });
  }

  render(s: ShellViewState): void {
    this.lastState = s;

    this.pendingCard.refreshArt(this.artLoader);
    this.capacityBar.refreshArt(this.artLoader, this.ctx.assets.whiteFrame);
    this.feedbackCard.refreshArt(this.artLoader);

    const inv = s.inventory;
    if (!inv) {
      this.capacityTitleLabel.string = '同步鱼护中…';
      this.pendingBody.string = '等待公开数据';
      this.listBody.string = '';
      for (const w of this.fishCards) w.root.active = false;
      return;
    }

    const pending = inv.pending;
    const ratio = inv.capacity > 0 ? inv.count / inv.capacity : 0;
    this.capacityTitleLabel.string = `鱼护 ${inv.count}/${inv.capacity} · ${localizeKey(inv.warehouseTierId)}`;
    this.capacityBar.setProgress(ratio);

    const isPaused = s.fishing?.phase === 'PAUSED';
    if (pending) {
      this.pendingBody.string = `⚠ 待处理鱼获：${localizeKey(pending.nameKey)} ${pending.weightG}g（${GRADE_TOKENS[pending.grade].label} · 报价 ${pending.saleGold}金）`;
      this.pendingBody.color = new Color(172, 56, 46, 255);
    } else if (isPaused) {
      if (inv.count < inv.capacity && (s.fishing?.pauseReason === 'WAREHOUSE_FULL' || s.fishing?.pauseReason === 'PENDING_FISH')) {
        this.pendingBody.string = '✓ 鱼护已腾出空位！点击右侧「继续垂钓」即可恢复挂机';
        this.pendingBody.color = HEALING_COLORS.mintDeep.clone();
      } else {
        const reasonText = s.fishing?.pauseReason ? PAUSE_REASON_TEXT[s.fishing.pauseReason] : '垂钓已暂停';
        this.pendingBody.string = `${reasonText} · 整理后可点击恢复`;
        this.pendingBody.color = HEALING_COLORS.apricotCoral.clone();
      }
    } else if (inv.count >= inv.capacity) {
      this.pendingBody.string = '鱼护已满，可批量出售普通未锁鱼、放入鱼缸或点击「+ 扩容」';
      this.pendingBody.color = HEALING_COLORS.honeyGold.clone();
    } else {
      this.pendingBody.string = '点击鱼卡选中查看档案、手动锁定保护或单条/批量出售';
      this.pendingBody.color = HEALING_COLORS.mutedInk.clone();
    }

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

    const canCmd = s.canDispatchBusinessCommands;
    this.btnGoExpand.setVariant(true, 'GOLD', '+ 扩容');
    this.btnPendingToWh.setVariant(Boolean(canCmd && pending), 'MINT', '待处理入护');
    this.btnPendingSell.setVariant(Boolean(canCmd && pending), 'GOLD', '出售待处理');
    const canResumePaused = Boolean(isPaused && !pending && canCmd);
    this.btnResumeFishing.setVariant(
      isPaused ? canResumePaused : true,
      canResumePaused ? 'MINT' : 'NEUTRAL',
      isPaused ? '继续垂钓' : '返回垂钓'
    );

    this.btnFilterOwner.setVariant(true, 'NEUTRAL', `归属:${OWNER_LABELS[ownerFilter]}`);
    this.btnFilterRarity.setVariant(true, 'NEUTRAL', `稀有:${rarityFilter ? RARITY_TEXT[rarityFilter] : '全部'}`);
    this.btnSort.setVariant(true, 'NEUTRAL', `排序:${sortMode === 'TIME_DESC' ? '时间' : sortMode === 'WEIGHT_DESC' ? '重量' : '售价'}`);

    const rarityMap = this.resolvePublicRarityMap();
    this.emptyLabel.node.active = this.pageItems.length === 0;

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
      widget.bgCard.refreshArt(
        this.artLoader,
        isSelected ? HEALING_COLORS.mintTint : isBatch ? HEALING_COLORS.goldTint : null
      );

      const speciesRarity = rarityMap.get(f.speciesId);
      if (speciesRarity) {
        const tok = RARITY_TOKENS[speciesRarity];
        widget.rarityLabel.string = `${tok.symbol} ${tok.label}`;
        widget.rarityLabel.color = tok.color.clone();
      } else {
        widget.rarityLabel.string = '● 鱼获';
        widget.rarityLabel.color = HEALING_COLORS.mutedInk.clone();
      }

      if (isBatch) {
        widget.statusLabel.string = '☑ 待批售';
        widget.statusLabel.color = HEALING_COLORS.honeyGold.clone();
      } else if (f.manualLocked) {
        widget.statusLabel.string = '🔒 已锁定';
        widget.statusLabel.color = HEALING_COLORS.apricotCoral.clone();
      } else if (f.protected) {
        widget.statusLabel.string = '🛡 策略保护';
        widget.statusLabel.color = HEALING_COLORS.mutedInk.clone();
      } else if (f.owner.kind === 'TANK') {
        widget.statusLabel.string = '🐟 鱼缸中';
        widget.statusLabel.color = HEALING_COLORS.mintDeep.clone();
      } else {
        widget.statusLabel.string = '可出售';
        widget.statusLabel.color = HEALING_COLORS.mutedInk.clone();
      }

      const artKey = resolveSpeciesArtKey(f.speciesId);
      applyHealingSprite(
        widget.fishSprite,
        this.artLoader?.getFrame(artKey) ?? null,
        this.ctx.assets.whiteFrame,
        HEALING_COLORS.mintPrimary,
        false
      );

      widget.nameLabel.string = `${isSelected ? '▶ ' : ''}${localizeKey(f.nameKey)}`;
      const gradeTok = GRADE_TOKENS[f.grade];
      const colorTag = f.colorId !== 'normal' ? ` · ${localizeKey(f.colorId)}` : '';
      widget.gradeLabel.string = `${f.weightG}g · ${gradeTok.label}${colorTag}`;
      widget.gradeLabel.color = gradeTok.color.clone();
      widget.goldLabel.string = `${f.saleGold} 金`;
    }

    this.btnFirstPage.setVariant(this.pageIndex > 1, 'NEUTRAL', `首页(第${this.pageIndex}页)`);
    this.btnNextPage.setVariant(Boolean(this.nextCursor), 'MINT', this.nextCursor ? '下一页' : '末页');
    this.btnPrevFish.setVariant(this.pageItems.length > 1, 'NEUTRAL', '上一条');
    this.btnNextFish.setVariant(this.pageItems.length > 1, 'NEUTRAL', '下一条');

    const sel = this.pageItems[this.selectedIdx];
    this.btnInspect.setVariant(Boolean(sel), 'NEUTRAL', '详情档案');
    this.btnToggleLock.setVariant(Boolean(canCmd && sel), 'MINT', sel?.manualLocked ? '解除锁定' : '手动锁定');
    this.btnSellFish.setVariant(Boolean(canCmd && sel), 'CORAL', sel?.protected ? '出售(需确认)' : '出售选中');
    this.btnMoveFish.setVariant(
      Boolean(canCmd && sel),
      'GOLD',
      sel?.owner.kind === 'TANK' ? '移回鱼护' : '放入鱼缸'
    );

    const batchCount = this.batchSelectedFish.size;
    this.btnBatchSelectCommon.setVariant(
      true,
      'GOLD',
      batchCount > 0 ? `取消批选 (${batchCount}条)` : '全选普通未锁鱼'
    );
    this.btnBatchSell.setVariant(
      Boolean(canCmd && batchCount > 0),
      'CORAL',
      `批量出售 (${batchCount}条)`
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
      this.listBody.color = HEALING_COLORS.honeyGold.clone();
    } else {
      this.listBody.string = '';
    }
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
    this.unsubArt?.();
    this.unsubArt = null;
  }
}
