/**
 * FE-002-G Warehouse & Pending Fish Panel.
 *
 * Uses official `read.fish(req)`, `read.fishArchive(id)`, `inventory().pending`,
 * `SET_FISH_LOCK`, `SELL_FISH`, and `MOVE_FISH`:
 * - Preserves opaque pagination `nextCursor` verbatim; discards cursor & restarts page 1 on `STALE_REVISION`
 * - Supports owner filter, rarity filter, and TIME_DESC / WEIGHT_DESC / PRICE_DESC sort
 * - Requires explicit ConfirmDialog secondary confirmation before sending `SELL_FISH { confirmProtected: true }`
 * - Handles PENDING fish move to WAREHOUSE/TANK or sell cleanly; never locally deletes items before receipt
 */
import { Label } from 'cc';
import type { Id, Owner, PublicFish, Rarity } from '@idle-fishing/contracts';
import { formatErrorCode, GRADE_TEXT, RARITY_TEXT } from '../../app/ErrorMessages';
import type { ShellViewState } from '../../app/FormalAppController';
import {
  createButton,
  createLayoutContainer,
  createUiNode,
  type ButtonHandle,
} from '../CodeFirstFactory';
import { GAME_THEME, localizeKey } from '../GameTheme';
import {
  createTextCard,
  PANEL_HEIGHT,
  PANEL_WIDTH,
  setButtonVisualState,
  type GamePanel,
  type PanelHostContext,
} from './PanelTypes';

type SortMode = 'TIME_DESC' | 'WEIGHT_DESC' | 'PRICE_DESC';
type OwnerFilter = 'ALL' | 'WAREHOUSE' | 'TANK';

const SORTS: readonly SortMode[] = ['TIME_DESC', 'WEIGHT_DESC', 'PRICE_DESC'];
const OWNER_FILTERS: readonly OwnerFilter[] = ['ALL', 'WAREHOUSE', 'TANK'];
const RARITY_FILTERS: readonly (Rarity | null)[] = [null, 'COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'];

export class WarehousePanel implements GamePanel {
  readonly id = 'warehouse' as const;
  readonly node;
  private readonly ctx: PanelHostContext;

  private readonly pendingBody: Label;
  private readonly listBody: Label;
  private readonly btnFilterOwner: ButtonHandle;
  private readonly btnFilterRarity: ButtonHandle;
  private readonly btnSort: ButtonHandle;
  private readonly btnFirstPage: ButtonHandle;
  private readonly btnNextPage: ButtonHandle;
  private readonly btnPrevFish: ButtonHandle;
  private readonly btnNextFish: ButtonHandle;
  private readonly btnInspect: ButtonHandle;
  private readonly btnToggleLock: ButtonHandle;
  private readonly btnSellFish: ButtonHandle;
  private readonly btnMoveFish: ButtonHandle;
  private readonly btnPendingToWh: ButtonHandle;
  private readonly btnPendingSell: ButtonHandle;

  private ownerFilterIdx = 0;
  private rarityFilterIdx = 0;
  private sortIdx = 0;
  private pageLimit = 5;
  private currentCursor: Id | undefined = undefined;
  private nextCursor: Id | undefined = undefined;
  private pageItems: readonly PublicFish[] = [];
  private pageTotal = 0;
  private pageIndex = 1;
  private selectedIdx = 0;
  private staleResetCount = 0;
  private lastState: ShellViewState | null = null;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.node = createUiNode('WarehousePanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'WarehouseCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      8,
      6,
      false
    );
    this.node.addChild(col);

    // 1. Pending fish card
    const pendingCard = createTextCard('PendingCard', 676, 118, '待处理鱼获（PENDING）与仓库容量', ctx.assets);
    this.pendingBody = pendingCard.bodyLabel;
    col.addChild(pendingCard.card);

    // Pending quick actions
    const { node: pendRow, layout: pr } = createLayoutContainer('PendingRow', 676, 44, 'HORIZONTAL', 8, 0, false);
    this.btnPendingToWh = createButton(
      'BtnPendingToWh',
      '待处理鱼 -> 移入仓库',
      334,
      42,
      GAME_THEME.primaryBtn,
      ctx.assets.whiteFrame,
      () => this.movePendingToWarehouse(),
      16
    );
    this.btnPendingSell = createButton(
      'BtnPendingSell',
      '出售待处理鱼',
      334,
      42,
      GAME_THEME.warnBtn,
      ctx.assets.whiteFrame,
      () => {
        const pending = this.lastState?.inventory?.pending;
        if (pending) this.requestSellFish(pending);
      },
      16
    );
    pendRow.addChild(this.btnPendingToWh.node);
    pendRow.addChild(this.btnPendingSell.node);
    col.addChild(pendRow);

    // Filter & sort row
    const { node: filterRow, layout: fr } = createLayoutContainer('WhFilterRow', 676, 44, 'HORIZONTAL', 8, 0, false);
    this.btnFilterOwner = createButton('BtnWhOwner', '归属:全部', 220, 42, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => {
      this.ownerFilterIdx = (this.ownerFilterIdx + 1) % OWNER_FILTERS.length;
      this.resetToFirstPage();
    }, 16);
    this.btnFilterRarity = createButton('BtnWhRarity', '稀有:全部', 220, 42, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => {
      this.rarityFilterIdx = (this.rarityFilterIdx + 1) % RARITY_FILTERS.length;
      this.resetToFirstPage();
    }, 16);
    this.btnSort = createButton('BtnWhSort', '排序:时间', 220, 42, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => {
      this.sortIdx = (this.sortIdx + 1) % SORTS.length;
      this.resetToFirstPage();
    }, 16);
    filterRow.addChild(this.btnFilterOwner.node);
    filterRow.addChild(this.btnFilterRarity.node);
    filterRow.addChild(this.btnSort.node);
    col.addChild(filterRow);

    // Pagination & selection row
    const { node: pageRow, layout: pgr } = createLayoutContainer('WhPageRow', 676, 44, 'HORIZONTAL', 8, 0, false);
    this.btnFirstPage = createButton('BtnWhFirst', '首页', 162, 42, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.resetToFirstPage(), 16);
    this.btnNextPage = createButton('BtnWhNext', '下一页', 162, 42, GAME_THEME.primaryBtn, ctx.assets.whiteFrame, () => this.goNextPage(), 16);
    this.btnPrevFish = createButton('BtnWhPrevFish', '上一条', 162, 42, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.stepSelected(-1), 16);
    this.btnNextFish = createButton('BtnWhNextFish', '下一条', 162, 42, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.stepSelected(1), 16);
    pageRow.addChild(this.btnFirstPage.node);
    pageRow.addChild(this.btnNextPage.node);
    pageRow.addChild(this.btnPrevFish.node);
    pageRow.addChild(this.btnNextFish.node);
    col.addChild(pageRow);

    // Fish item actions row
    const { node: actRow, layout: ar } = createLayoutContainer('WhActRow', 676, 46, 'HORIZONTAL', 8, 0, false);
    this.btnInspect = createButton('BtnWhInspect', '详情档案', 162, 44, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.inspectSelected(), 16);
    this.btnToggleLock = createButton('BtnWhLock', '锁定/解锁', 162, 44, GAME_THEME.primaryBtn, ctx.assets.whiteFrame, () => this.toggleLockSelected(), 16);
    this.btnSellFish = createButton('BtnWhSell', '出售选中', 162, 44, GAME_THEME.dangerBtn, ctx.assets.whiteFrame, () => {
      const fish = this.pageItems[this.selectedIdx];
      if (fish) this.requestSellFish(fish);
    }, 16);
    this.btnMoveFish = createButton('BtnWhMove', '移至鱼缸/回仓', 162, 44, GAME_THEME.successBtn, ctx.assets.whiteFrame, () => this.moveSelectedFish(), 16);
    actRow.addChild(this.btnInspect.node);
    actRow.addChild(this.btnToggleLock.node);
    actRow.addChild(this.btnSellFish.node);
    actRow.addChild(this.btnMoveFish.node);
    col.addChild(actRow);

    // Fish list card
    const listCard = createTextCard('WhListCard', 676, 550, '持有鱼获分页列表（不透明游标原样传递）', ctx.assets);
    this.listBody = listCard.bodyLabel;
    col.addChild(listCard.card);

    pr.updateLayout();
    fr.updateLayout();
    pgr.updateLayout();
    ar.updateLayout();
    colLayout.updateLayout();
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

  private inspectSelected(): void {
    const fish = this.pageItems[this.selectedIdx];
    if (!fish) return;
    const res = this.ctx.controller.queryFishArchive(fish.id);
    if (res.ok === false) {
      this.ctx.dialog.showInfo('鱼获档案', formatErrorCode(res.error.code));
      return;
    }
    const a = res.data;
    this.ctx.dialog.showInfo(
      `鱼获档案：${localizeKey(fish.nameKey)}`,
      [
        `档案 ID：${a.id}`,
        `鱼获 ID：${a.fishId}`,
        `鱼种：${localizeKey(`name.${a.speciesId}`)} | 体色：${localizeKey(a.colorId)}`,
        `重量：${a.weightG}g（${GRADE_TEXT[a.grade]}） | 捕获等级：Lv.${a.level}`,
        `钓场：${localizeKey(a.selection.regionId)} / ${localizeKey(a.selection.positionId)}`,
        `装备：${localizeKey(a.selection.rodId)} + ${localizeKey(a.selection.lineId)} + ${localizeKey(a.selection.baitId)}`,
        `捕获环境：昼夜=${a.catchEnvironment.dayPhaseId} 天气=${a.catchEnvironment.weatherId}`,
        `首次标志：新鱼种=${String(a.flags.firstSpecies)} 新地区=${String(a.flags.firstRegion)} 新体色=${String(a.flags.firstColor)} 新纪录=${String(a.flags.newRecord)}`,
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
          `状态：${fish.manualLocked ? '已手动锁定' : '命中保留策略'}`,
          '',
          '该鱼获受保护，确认后将发送 confirmProtected=true 执行正式出售。',
        ].join('\n'),
        confirmLabel: '确认出售受保护鱼',
        danger: true,
        onConfirm: () => {
          void this.ctx.controller.dispatchCommand({
            type: 'SELL_FISH',
            fishIds: [fish.id],
            confirmProtected: true,
          });
        },
      });
      return;
    }
    void this.ctx.controller.dispatchCommand({
      type: 'SELL_FISH',
      fishIds: [fish.id],
      confirmProtected: false,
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
      this.ctx.dialog.showInfo('暂无鱼缸', '请先在水族馆页面购买鱼缸后再移入鱼获。');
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
    const inv = s.inventory;
    if (!inv) {
      this.pendingBody.string = '等待仓库投影...';
      this.listBody.string = '';
      return;
    }

    const pending = inv.pending;
    this.pendingBody.string = pending
      ? `仓库：${inv.count}/${inv.capacity} | ⚠ 待处理鱼：${localizeKey(pending.nameKey)} ${pending.weightG}g（${GRADE_TEXT[pending.grade]}，报价 ${pending.saleGold}金，保护=${String(pending.protected)}）`
      : `仓库：${inv.count}/${inv.capacity}（${localizeKey(inv.warehouseTierId)}）| 当前无待处理鱼获。`;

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

    const canCmd = s.canDispatchBusinessCommands;
    setButtonVisualState(this.btnPendingToWh, Boolean(canCmd && pending), GAME_THEME.primaryBtn);
    setButtonVisualState(this.btnPendingSell, Boolean(canCmd && pending), GAME_THEME.warnBtn);
    setButtonVisualState(this.btnFilterOwner, true, GAME_THEME.neutralBtn, `归属:${ownerFilter}`);
    setButtonVisualState(this.btnFilterRarity, true, GAME_THEME.neutralBtn, `稀有:${rarityFilter ? RARITY_TEXT[rarityFilter] : '全部'}`);
    setButtonVisualState(this.btnSort, true, GAME_THEME.neutralBtn, `排序:${sortMode === 'TIME_DESC' ? '时间' : sortMode === 'WEIGHT_DESC' ? '重量' : '售价'}`);
    setButtonVisualState(this.btnFirstPage, this.pageIndex > 1, GAME_THEME.neutralBtn, `首页(第${this.pageIndex}页)`);
    setButtonVisualState(this.btnNextPage, Boolean(this.nextCursor), GAME_THEME.primaryBtn, this.nextCursor ? '下一页' : '末页');
    setButtonVisualState(this.btnPrevFish, this.pageItems.length > 1, GAME_THEME.neutralBtn);
    setButtonVisualState(this.btnNextFish, this.pageItems.length > 1, GAME_THEME.neutralBtn);

    const sel = this.pageItems[this.selectedIdx];
    setButtonVisualState(this.btnInspect, Boolean(sel), GAME_THEME.neutralBtn);
    setButtonVisualState(this.btnToggleLock, Boolean(canCmd && sel), GAME_THEME.primaryBtn, sel?.manualLocked ? '解除锁定' : '手动锁定');
    setButtonVisualState(this.btnSellFish, Boolean(canCmd && sel), GAME_THEME.dangerBtn, sel?.protected ? '出售(需确认)' : '出售选中');
    setButtonVisualState(
      this.btnMoveFish,
      Boolean(canCmd && sel),
      GAME_THEME.successBtn,
      sel?.owner.kind === 'TANK' ? '移回仓库' : '移入鱼缸'
    );

    const lines: string[] = [
      `筛选总数：${this.pageTotal} 条 | 当前第 ${this.pageIndex} 页（本页 ${this.pageItems.length} 条） | 游标过期回首页次数：${this.staleResetCount}`,
      '',
    ];
    if (this.pageItems.length === 0) {
      lines.push('当前筛选条件下暂无鱼获。');
    } else {
      for (let i = 0; i < this.pageItems.length; i += 1) {
        const f = this.pageItems[i];
        const mark = i === this.selectedIdx ? '▶ ' : '  ';
        const ownerTag = f.owner.kind === 'WAREHOUSE' ? '仓库' : f.owner.kind === 'PENDING' ? '待处理' : `鱼缸:${f.owner.tankId}`;
        lines.push(
          `${mark}${localizeKey(f.nameKey)} ${f.weightG}g [${GRADE_TEXT[f.grade]}/${localizeKey(f.colorId)}] | ${f.saleGold}金 | ${ownerTag} | ${f.manualLocked ? '🔒手锁' : f.protected ? '🛡策略保护' : '可售'}`
        );
      }
    }
    if (s.lastCommand && (s.lastCommand.commandType === 'SELL_FISH' || s.lastCommand.commandType === 'SET_FISH_LOCK' || s.lastCommand.commandType === 'MOVE_FISH')) {
      lines.push('');
      lines.push(
        s.lastCommand.ok
          ? `最近仓库操作：${s.lastCommand.commandType} 成功 | 金币变动 ${s.lastCommand.reply?.goldDelta ?? '0'}`
          : `最近仓库操作拒绝：${s.lastCommand.errorCode ? formatErrorCode(s.lastCommand.errorCode) : ''}`
      );
    }
    this.listBody.string = lines.join('\n');
  }

  getSummarySnapshot(): Record<string, unknown> {
    return {
      pageIndex: this.pageIndex,
      pageTotal: this.pageTotal,
      pageItemCount: this.pageItems.length,
      hasNextCursor: Boolean(this.nextCursor),
      staleResetCount: this.staleResetCount,
      selectedFishId: this.pageItems[this.selectedIdx]?.id ?? null,
    };
  }
}
