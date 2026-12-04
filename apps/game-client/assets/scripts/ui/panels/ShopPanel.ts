/**
 * FE-002-F Shop & Capacity Expansion Panel.
 *
 * Uses official `offers()` and `inventory()` projections:
 * - Lists offers with price, ownership, eligibility, affordability from backend
 * - Purchases strictly via real BUY commands (never computes totals, caps, partial fills, or auto-equip)
 * - Supports warehouse expansion (`EXPAND_WAREHOUSE`) and tank slot expansion (`EXPAND_TANK_SLOTS`)
 */
import { Label } from 'cc';
import type { OfferView } from '@idle-fishing/contracts';
import { formatErrorCode } from '../../app/ErrorMessages';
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

const NEXT_WAREHOUSE_TIER: Readonly<Record<string, string>> = {
  'warehouse.0': 'warehouse.1',
  'warehouse.1': 'warehouse.2',
};

const NEXT_SLOT_TIER: Readonly<Record<string, string>> = {
  'slot.0': 'slot.1',
  'slot.1': 'slot.2',
};

export class ShopPanel implements GamePanel {
  readonly id = 'shop' as const;
  readonly node;
  private readonly ctx: PanelHostContext;

  private readonly selectedBody: Label;
  private readonly listBody: Label;
  private readonly btnPrevOffer: ButtonHandle;
  private readonly btnNextOffer: ButtonHandle;
  private readonly btnBuyOne: ButtonHandle;
  private readonly btnBuyFive: ButtonHandle;
  private readonly btnExpandWh: ButtonHandle;
  private readonly btnExpandSlot: ButtonHandle;

  private selectedOfferIdx = 0;
  private lastOffers: readonly OfferView[] = [];
  private lastState: ShellViewState | null = null;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.node = createUiNode('ShopPanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'ShopCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      10,
      8,
      false
    );
    this.node.addChild(col);

    const selCard = createTextCard('ShopSelectedCard', 676, 190, '商店精选商品（价格/资格/可负担均来自 ReadApi.offers）', ctx.assets);
    this.selectedBody = selCard.bodyLabel;
    col.addChild(selCard.card);

    const { node: row1, layout: r1 } = createLayoutContainer('ShopRow1', 676, 50, 'HORIZONTAL', 8, 0, false);
    this.btnPrevOffer = createButton('BtnPrevOffer', '上一商品', 162, 46, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.stepOffer(-1), 17);
    this.btnNextOffer = createButton('BtnNextOffer', '下一商品', 162, 46, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.stepOffer(1), 17);
    this.btnBuyOne = createButton('BtnBuyOne', '购买 x1', 162, 46, GAME_THEME.successBtn, ctx.assets.whiteFrame, () => this.buySelected('1'), 17);
    this.btnBuyFive = createButton('BtnBuyFive', '购买 x5', 162, 46, GAME_THEME.primaryBtn, ctx.assets.whiteFrame, () => this.buySelected('5'), 17);
    row1.addChild(this.btnPrevOffer.node);
    row1.addChild(this.btnNextOffer.node);
    row1.addChild(this.btnBuyOne.node);
    row1.addChild(this.btnBuyFive.node);
    col.addChild(row1);

    const { node: row2, layout: r2 } = createLayoutContainer('ShopRow2', 676, 50, 'HORIZONTAL', 8, 0, false);
    this.btnExpandWh = createButton('BtnExpandWh', '扩容仓库（下一档）', 334, 46, GAME_THEME.warnBtn, ctx.assets.whiteFrame, () => this.expandWarehouse(), 17);
    this.btnExpandSlot = createButton('BtnExpandSlot', '扩容鱼缸槽位（下一档）', 334, 46, GAME_THEME.warnBtn, ctx.assets.whiteFrame, () => this.expandTankSlots(), 17);
    row2.addChild(this.btnExpandWh.node);
    row2.addChild(this.btnExpandSlot.node);
    col.addChild(row2);

    const listCard = createTextCard('ShopListCard', 676, 540, '全部可购商品列表与交易回执', ctx.assets);
    this.listBody = listCard.bodyLabel;
    col.addChild(listCard.card);

    r1.updateLayout();
    r2.updateLayout();
    colLayout.updateLayout();
  }

  private stepOffer(delta: number): void {
    if (this.lastOffers.length === 0) return;
    this.selectedOfferIdx = (this.selectedOfferIdx + delta + this.lastOffers.length) % this.lastOffers.length;
    if (this.lastState) this.render(this.lastState);
  }

  private buySelected(quantity: '1' | '5'): void {
    const s = this.lastState;
    if (!s || !s.canDispatchBusinessCommands) return;
    const offer = this.lastOffers[this.selectedOfferIdx];
    if (!offer) return;
    void this.ctx.controller.dispatchCommand({ type: 'BUY', offerId: offer.id, quantity });
  }

  private expandWarehouse(): void {
    const s = this.lastState;
    if (!s || !s.inventory || !s.canDispatchBusinessCommands) return;
    const nextTier = NEXT_WAREHOUSE_TIER[s.inventory.warehouseTierId];
    if (!nextTier) return;
    void this.ctx.controller.dispatchCommand({ type: 'EXPAND_WAREHOUSE', tierId: nextTier });
  }

  private expandTankSlots(): void {
    const s = this.lastState;
    if (!s || !s.canDispatchBusinessCommands) return;
    // Let backend enforce NOT_NEXT_TIER / INSUFFICIENT_GOLD accurately
    const curSlotCount = s.tanks.length;
    const guessTier = curSlotCount >= 2 ? 'slot.2' : 'slot.1';
    const nextTier = NEXT_SLOT_TIER['slot.0'] === guessTier ? 'slot.1' : 'slot.2';
    void this.ctx.controller.dispatchCommand({ type: 'EXPAND_TANK_SLOTS', tierId: nextTier });
  }

  render(s: ShellViewState): void {
    this.lastState = s;
    this.lastOffers = s.offers;
    if (this.selectedOfferIdx >= this.lastOffers.length) {
      this.selectedOfferIdx = 0;
    }

    const p = s.player;
    const inv = s.inventory;
    const cur = this.lastOffers[this.selectedOfferIdx];
    if (!p || !inv) {
      this.selectedBody.string = '等待商店投影...';
      this.listBody.string = '';
      return;
    }

    if (cur) {
      this.selectedBody.string = [
        `当前金币：${p.gold}  |  仓库：${inv.count}/${inv.capacity}（${localizeKey(inv.warehouseTierId)}）`,
        `选中商品：${cur.id} -> [${cur.item.kind}] ${localizeKey(cur.item.id)}`,
        `单价：${cur.price} 金币 | 所有权：${cur.owned ? '已拥有' : '未拥有'} | 资格：${cur.eligible ? '满足' : '未解锁'} | 余额：${cur.canAfford ? '充足' : '不足'}`,
        `说明：购买不会自动装备，也不做前端部分成交，成交结果完全以后端回执为准。`,
      ].join('\n');
    } else {
      this.selectedBody.string = `当前金币：${p.gold}\n暂无可用商店商品。`;
    }

    const canCmd = s.canDispatchBusinessCommands;
    setButtonVisualState(this.btnPrevOffer, this.lastOffers.length > 1, GAME_THEME.neutralBtn);
    setButtonVisualState(this.btnNextOffer, this.lastOffers.length > 1, GAME_THEME.neutralBtn);
    setButtonVisualState(this.btnBuyOne, canCmd && Boolean(cur), GAME_THEME.successBtn, cur ? `购买 x1 (${cur.price}金)` : '购买 x1');
    setButtonVisualState(this.btnBuyFive, canCmd && Boolean(cur && cur.item.kind === 'BAIT'), GAME_THEME.primaryBtn, '购买 x5');

    const nextWh = NEXT_WAREHOUSE_TIER[inv.warehouseTierId];
    setButtonVisualState(
      this.btnExpandWh,
      canCmd && Boolean(nextWh),
      GAME_THEME.warnBtn,
      nextWh ? `扩容仓库 -> ${localizeKey(nextWh)}` : '仓库已达当前最高档'
    );
    setButtonVisualState(this.btnExpandSlot, canCmd, GAME_THEME.warnBtn, '扩容鱼缸槽位');

    const lines: string[] = [];
    for (let i = 0; i < this.lastOffers.length; i += 1) {
      const o = this.lastOffers[i];
      const mark = i === this.selectedOfferIdx ? '▶ ' : '  ';
      lines.push(
        `${mark}${o.id} | [${o.item.kind}] ${localizeKey(o.item.id)} | ${o.price}金 | ${o.owned ? '已拥有' : '未拥有'} | ${o.eligible ? '可购' : '锁定'} | ${o.canAfford ? '可负担' : '金币不足'}`
      );
    }
    if (s.lastCommand && (s.lastCommand.commandType === 'BUY' || s.lastCommand.commandType === 'EXPAND_WAREHOUSE' || s.lastCommand.commandType === 'EXPAND_TANK_SLOTS')) {
      lines.push('');
      lines.push(
        s.lastCommand.ok
          ? `最近交易成功：${s.lastCommand.commandType} | 金币净变 ${s.lastCommand.reply?.goldDelta ?? '0'}`
          : `最近交易拒绝：${s.lastCommand.errorCode ? formatErrorCode(s.lastCommand.errorCode) : ''}`
      );
    }
    this.listBody.string = lines.join('\n');
  }

  getSummarySnapshot(): Record<string, unknown> {
    return {
      offerCount: this.lastOffers.length,
      selectedOfferId: this.lastOffers[this.selectedOfferIdx]?.id ?? null,
      gold: this.lastState?.player?.gold ?? null,
    };
  }
}
