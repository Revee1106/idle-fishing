/**
 * FE-UI-001 Fresh Healing Illustration Shop & Capacity Panel (Checkpoint B).
 *
 * Uses strictly official `offers()`, `equipmentCatalog()`, and `inventory()` projections:
 * - Clearly separates consumable bait inventory (`当前持有：N 个`, never "已拥有")
 *   from permanent gear ownership (`✓ 已拥有` vs `未拥有` / `未解锁`).
 * - Dispatches real `BUY`, `EXPAND_WAREHOUSE`, and `EXPAND_TANK_SLOTS` commands without
 *   local price/total/partial-fill math, auto-equipping, or fake ad rewards.
 * - Preserves `BtnBuyOne`, `BtnBuyFive`, `BtnPrevOffer`, `BtnNextOffer`,
 *   `BtnExpandWh`, `BtnExpandSlot`, and `getSummarySnapshot()` invariants.
 */
import { Button, Color, HorizontalTextAlignment, Label, Node, Sprite } from 'cc';
import type { EquipmentView, OfferView } from '@idle-fishing/contracts';
import { formatErrorCode } from '../../app/ErrorMessages';
import type { ShellViewState } from '../../app/FormalAppController';
import {
  createLabel,
  createLayoutContainer,
  createUiNode,
} from '../CodeFirstFactory';
import { HEALING_COLORS, localizeKey } from '../GameTheme';
import {
  PANEL_HEIGHT,
  PANEL_WIDTH,
  type GamePanel,
  type PanelHostContext,
} from './PanelTypes';
import type { HealingArtKey, HealingArtLoader } from './ui-kit/HealingArtLoader';
import {
  applyHealingSprite,
  createHealingButton,
  createHealingCard,
  type HealingButtonHandle,
  type HealingCardHandle,
} from './ui-kit/HealingComponents';

type ShopCategory = 'ALL' | 'BAIT' | 'GEAR';

const NEXT_WAREHOUSE_TIER: Readonly<Record<string, string>> = {
  'warehouse.0': 'warehouse.1',
  'warehouse.1': 'warehouse.2',
};

const NEXT_SLOT_TIER: Readonly<Record<string, string>> = {
  'slot.0': 'slot.1',
  'slot.1': 'slot.2',
};

const CARDS_PER_PAGE = 4;

interface OfferCardWidgets {
  readonly root: Node;
  readonly bgCard: HealingCardHandle;
  readonly iconSprite: Sprite;
  readonly titleLabel: Label;
  readonly specLabel: Label;
  readonly stockLabel: Label;
  readonly priceLabel: Label;
  boundFilteredIdx: number;
}

export class ShopPanel implements GamePanel {
  readonly id = 'shop' as const;
  readonly node: Node;
  private readonly ctx: PanelHostContext;
  private readonly artLoader: HealingArtLoader | null;

  private readonly bannerCard: HealingCardHandle;
  private readonly bannerTitle: Label;
  private readonly bannerMeta: Label;

  private readonly btnCatAll: HealingButtonHandle;
  private readonly btnCatBait: HealingButtonHandle;
  private readonly btnCatGear: HealingButtonHandle;

  private readonly offerCards: OfferCardWidgets[] = [];
  private readonly emptyLabel: Label;

  private readonly btnPrevOffer: HealingButtonHandle;
  private readonly btnNextOffer: HealingButtonHandle;
  private readonly btnBuyOne: HealingButtonHandle;
  private readonly btnBuyFive: HealingButtonHandle;

  private readonly expandCard: HealingCardHandle;
  private readonly expandTitle: Label;
  private readonly btnExpandWh: HealingButtonHandle;
  private readonly btnExpandSlot: HealingButtonHandle;

  private readonly footerCard: HealingCardHandle;
  private readonly footerHintLabel: Label;
  private readonly receiptLabel: Label;

  private category: ShopCategory = 'ALL';
  private selectedFilteredIdx = 0;
  private lastOffers: readonly OfferView[] = [];
  private lastFiltered: readonly OfferView[] = [];
  private lastState: ShellViewState | null = null;
  private unsubArt: (() => void) | null = null;
  private disposed = false;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.artLoader = ctx.artLoader ?? ctx.assets.artLoader ?? null;
    this.node = createUiNode('ShopPanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'ShopCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      9,
      6,
      false
    );
    this.node.addChild(col);

    // 1. Wooden Store Sign Header
    this.bannerCard = createHealingCard('ShopBannerCard', 676, 66, ctx.assets, this.artLoader, 'WOOD');
    const { node: bTitleNode, label: bTitle } = createLabel('ShopBannerTitle', '岸边渔具小铺', {
      fontSize: 25,
      width: 300,
      height: 36,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    bTitleNode.setPosition(-170, 0, 0);
    this.bannerTitle = bTitle;
    this.bannerCard.node.addChild(bTitleNode);

    const { node: bMetaNode, label: bMeta } = createLabel('ShopBannerMeta', '金币 - · 鱼护 -/-', {
      fontSize: 19,
      width: 320,
      height: 32,
      hAlign: HorizontalTextAlignment.RIGHT,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    bMetaNode.setPosition(162, 0, 0);
    this.bannerMeta = bMeta;
    this.bannerCard.node.addChild(bMetaNode);
    col.addChild(this.bannerCard.node);

    // 2. Category Filter Tabs
    const { node: filterRow, layout: frLayout } = createLayoutContainer('ShopFilterRow', 676, 44, 'HORIZONTAL', 10, 0, false);
    this.btnCatAll = createHealingButton('BtnShopCatAll', '全部商品', 218, 42, 'MINT', ctx.assets, () => this.setCategory('ALL'), 18, this.artLoader);
    this.btnCatBait = createHealingButton('BtnShopCatBait', '消耗鱼饵', 218, 42, 'NEUTRAL', ctx.assets, () => this.setCategory('BAIT'), 18, this.artLoader);
    this.btnCatGear = createHealingButton('BtnShopCatGear', '钓具与拟饵', 220, 42, 'NEUTRAL', ctx.assets, () => this.setCategory('GEAR'), 18, this.artLoader);
    filterRow.addChild(this.btnCatAll.node);
    filterRow.addChild(this.btnCatBait.node);
    filterRow.addChild(this.btnCatGear.node);
    col.addChild(filterRow);

    // 3. Illustrated Offer Card Stack (4 slots visible cleanly at 320..430 widths)
    const cardStack = createUiNode('ShopOfferStack', 676, 404);
    const { node: stackCol, layout: stackLayout } = createLayoutContainer('ShopOfferStackCol', 676, 404, 'VERTICAL', 8, 0, false);
    for (let i = 0; i < CARDS_PER_PAGE; i += 1) {
      const cardRoot = createUiNode(`ShopOfferCard_${i}`, 676, 94);
      const btn = cardRoot.addComponent(Button);
      btn.transition = Button.Transition.SCALE;
      btn.zoomScale = 0.985;
      btn.target = cardRoot;

      const bgCard = createHealingCard(`ShopOfferCardBg_${i}`, 676, 94, ctx.assets, this.artLoader, 'CREAM');
      cardRoot.addChild(bgCard.node);

      const icNode = createUiNode(`ShopOfferIcon_${i}`, 56, 56);
      icNode.setPosition(-294, 0, 0);
      const icSprite = icNode.addComponent(Sprite);
      icSprite.type = Sprite.Type.SIMPLE;
      icSprite.sizeMode = Sprite.SizeMode.CUSTOM;
      icSprite.spriteFrame = ctx.assets.whiteFrame;
      icSprite.color = HEALING_COLORS.mintDeep.clone();
      cardRoot.addChild(icNode);

      const { node: tNode, label: titleLabel } = createLabel(`ShopOfferTitle_${i}`, '', {
        fontSize: 21,
        width: 310,
        height: 28,
        color: HEALING_COLORS.espressoInk,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      tNode.setPosition(-96, 18, 0);
      cardRoot.addChild(tNode);

      const { node: sNode, label: specLabel } = createLabel(`ShopOfferSpec_${i}`, '', {
        fontSize: 16,
        width: 320,
        height: 24,
        color: HEALING_COLORS.mutedInk,
        overflow: Label.Overflow.SHRINK,
      });
      sNode.setPosition(-91, -18, 0);
      cardRoot.addChild(sNode);

      const { node: stNode, label: stockLabel } = createLabel(`ShopOfferStock_${i}`, '', {
        fontSize: 17,
        width: 230,
        height: 26,
        hAlign: HorizontalTextAlignment.RIGHT,
        color: HEALING_COLORS.mintDeep,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      stNode.setPosition(200, 18, 0);
      cardRoot.addChild(stNode);

      const { node: pNode, label: priceLabel } = createLabel(`ShopOfferPrice_${i}`, '', {
        fontSize: 18,
        width: 230,
        height: 26,
        hAlign: HorizontalTextAlignment.RIGHT,
        color: HEALING_COLORS.honeyGold,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      pNode.setPosition(200, -18, 0);
      cardRoot.addChild(pNode);

      const widget: OfferCardWidgets = {
        root: cardRoot,
        bgCard,
        iconSprite: icSprite,
        titleLabel,
        specLabel,
        stockLabel,
        priceLabel,
        boundFilteredIdx: -1,
      };
      cardRoot.on(Button.EventType.CLICK, () => {
        if (widget.boundFilteredIdx >= 0 && widget.boundFilteredIdx < this.lastFiltered.length) {
          this.selectedFilteredIdx = widget.boundFilteredIdx;
          if (this.lastState) this.render(this.lastState);
        }
      });
      this.offerCards.push(widget);
      stackCol.addChild(cardRoot);
    }
    stackLayout.updateLayout();
    cardStack.addChild(stackCol);

    const { node: emptyNode, label: emptyLbl } = createLabel('ShopEmptyLabel', '当前分类暂无可购商品', {
      fontSize: 20,
      width: 600,
      height: 40,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.mutedInk,
      overflow: Label.Overflow.SHRINK,
    });
    emptyNode.active = false;
    this.emptyLabel = emptyLbl;
    cardStack.addChild(emptyNode);
    col.addChild(cardStack);

    // 4. Purchase Actions Row (preserving BtnPrevOffer, BtnNextOffer, BtnBuyOne, BtnBuyFive)
    const { node: row1, layout: r1 } = createLayoutContainer('ShopRow1', 676, 52, 'HORIZONTAL', 8, 0, false);
    this.btnPrevOffer = createHealingButton('BtnPrevOffer', '◀ 上项', 122, 48, 'NEUTRAL', ctx.assets, () => this.stepOffer(-1), 18, this.artLoader);
    this.btnNextOffer = createHealingButton('BtnNextOffer', '下项 ▶', 122, 48, 'NEUTRAL', ctx.assets, () => this.stepOffer(1), 18, this.artLoader);
    this.btnBuyOne = createHealingButton('BtnBuyOne', '购买 ×1', 216, 48, 'MINT', ctx.assets, () => this.buySelected('1'), 19, this.artLoader);
    this.btnBuyFive = createHealingButton('BtnBuyFive', '购买 ×5', 192, 48, 'GOLD', ctx.assets, () => this.buySelected('5'), 19, this.artLoader);
    row1.addChild(this.btnPrevOffer.node);
    row1.addChild(this.btnNextOffer.node);
    row1.addChild(this.btnBuyOne.node);
    row1.addChild(this.btnBuyFive.node);
    col.addChild(row1);

    // 5. Capacity Expansion Well Card (GAP-03 strict existing commands)
    this.expandCard = createHealingCard('ShopExpandCard', 676, 102, ctx.assets, this.artLoader, 'WELL');
    const { node: exTitleNode, label: exTitle } = createLabel('ShopExpandTitle', '鱼护与水族馆扩容（按现有档位顺序升级）', {
      fontSize: 17,
      width: 644,
      height: 26,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    exTitleNode.setPosition(0, 28, 0);
    this.expandTitle = exTitle;
    this.expandCard.node.addChild(exTitleNode);

    const { node: row2, layout: r2 } = createLayoutContainer('ShopRow2', 652, 50, 'HORIZONTAL', 10, 0, false);
    row2.setPosition(0, -16, 0);
    this.btnExpandWh = createHealingButton('BtnExpandWh', '扩容鱼护', 321, 46, 'GOLD', ctx.assets, () => this.expandWarehouse(), 18, this.artLoader);
    this.btnExpandSlot = createHealingButton('BtnExpandSlot', '扩容鱼缸槽位', 321, 46, 'GOLD', ctx.assets, () => this.expandTankSlots(), 18, this.artLoader);
    row2.addChild(this.btnExpandWh.node);
    row2.addChild(this.btnExpandSlot.node);
    r2.updateLayout();
    this.expandCard.node.addChild(row2);
    col.addChild(this.expandCard.node);

    // 6. Player Reassurance & Receipt Pill
    this.footerCard = createHealingCard('ShopFooterCard', 676, 74, ctx.assets, this.artLoader, 'PILL');
    const { node: fhNode, label: fhLbl } = createLabel(
      'ShopFooterHint',
      '免费基础饵永久可用 · 购入装备存入装备库，不打断当前垂钓',
      {
        fontSize: 16,
        width: 648,
        height: 24,
        hAlign: HorizontalTextAlignment.CENTER,
        color: HEALING_COLORS.mutedInk,
        overflow: Label.Overflow.SHRINK,
      }
    );
    fhNode.setPosition(0, 15, 0);
    this.footerHintLabel = fhLbl;
    this.footerCard.node.addChild(fhNode);

    const { node: rcNode, label: rcLbl } = createLabel('ShopReceiptLabel', '', {
      fontSize: 18,
      width: 648,
      height: 26,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.mintDeep,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    rcNode.setPosition(0, -15, 0);
    this.receiptLabel = rcLbl;
    this.footerCard.node.addChild(rcNode);
    col.addChild(this.footerCard.node);

    frLayout.updateLayout();
    r1.updateLayout();
    colLayout.updateLayout();

    if (this.artLoader) {
      this.unsubArt = this.artLoader.subscribe(() => {
        if (this.disposed || !this.lastState) return;
        this.render(this.lastState);
      });
    }
  }

  private setCategory(next: ShopCategory): void {
    if (this.category === next) return;
    this.category = next;
    this.selectedFilteredIdx = 0;
    if (this.lastState) this.render(this.lastState);
  }

  private filterOffers(offers: readonly OfferView[], catalog: readonly EquipmentView[]): OfferView[] {
    if (this.category === 'ALL') return [...offers];
    return offers.filter((o) => {
      const eq = catalog.find((e) => e.id === o.item.id && e.kind === o.item.kind);
      const isConsumableBait = o.item.kind === 'BAIT' && eq?.baitKind !== 'REUSABLE';
      return this.category === 'BAIT' ? isConsumableBait : !isConsumableBait;
    });
  }

  private stepOffer(delta: number): void {
    if (this.lastFiltered.length === 0) return;
    this.selectedFilteredIdx =
      (this.selectedFilteredIdx + delta + this.lastFiltered.length) % this.lastFiltered.length;
    if (this.lastState) this.render(this.lastState);
  }

  private buySelected(quantity: '1' | '5'): void {
    const s = this.lastState;
    if (!s || !s.canDispatchBusinessCommands) return;
    const offer = this.lastFiltered[this.selectedFilteredIdx];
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
    const curSlotCount = s.tanks.length;
    const guessTier = curSlotCount >= 2 ? 'slot.2' : 'slot.1';
    const nextTier = NEXT_SLOT_TIER['slot.0'] === guessTier ? 'slot.1' : 'slot.2';
    void this.ctx.controller.dispatchCommand({ type: 'EXPAND_TANK_SLOTS', tierId: nextTier });
  }

  private describeOffer(
    offer: OfferView,
    eq: EquipmentView | undefined,
    baitStock: Readonly<Record<string, string>>
  ): {
    readonly iconKey: HealingArtKey;
    readonly title: string;
    readonly spec: string;
    readonly stockText: string;
    readonly stockColor: Color;
    readonly priceText: string;
    readonly isConsumableBait: boolean;
  } {
    const displayName = localizeKey(eq?.nameKey ?? `name.${offer.item.id}`);
    const title = displayName === `name.${offer.item.id}` ? localizeKey(offer.item.id) : displayName;

    if (offer.item.kind === 'BAIT') {
      if (eq?.baitKind === 'REUSABLE') {
        const status = offer.owned ? '✓ 已拥有' : !offer.eligible ? '尚未解锁' : !offer.canAfford ? '金币不足' : '永久拟饵 · 可购';
        return {
          iconKey: 'icon_bait',
          title,
          spec: `永久拟饵 · 诱鱼效果 ${eq.attraction ?? 1}x`,
          stockText: status,
          stockColor: offer.owned ? HEALING_COLORS.mintDeep : offer.eligible && offer.canAfford ? HEALING_COLORS.espressoInk : HEALING_COLORS.apricotCoral,
          priceText: `${offer.price} 金`,
          isConsumableBait: false,
        };
      }
      const stockStr = baitStock[offer.item.id] ?? eq?.stock ?? '0';
      const stockNum = Number(stockStr);
      const attrText = eq?.attraction ? `诱鱼 ${eq.attraction}x` : '消耗型鱼饵';
      return {
        iconKey: 'icon_bait',
        title,
        spec: `消耗型鱼饵 · ${attrText}`,
        stockText: `当前持有：${stockStr} 个`,
        stockColor: stockNum > 0 ? HEALING_COLORS.mintDeep : HEALING_COLORS.mutedInk,
        priceText: `${offer.price} 金/个`,
        isConsumableBait: true,
      };
    }

    if (offer.item.kind === 'ROD') {
      const status = offer.owned ? '✓ 已拥有' : !offer.eligible ? '尚未解锁' : !offer.canAfford ? '金币不足' : '可购买';
      const spec = eq
        ? `抛投 ${eq.maxCastM ?? '-'}m · 水深 ${eq.maxDepthM ?? '-'}m · ${eq.capacityN ?? '-'}N`
        : '钓竿装备';
      return {
        iconKey: 'icon_nav_home',
        title,
        spec,
        stockText: status,
        stockColor: offer.owned ? HEALING_COLORS.mintDeep : offer.eligible && offer.canAfford ? HEALING_COLORS.espressoInk : HEALING_COLORS.apricotCoral,
        priceText: offer.owned ? '已在装备库' : `${offer.price} 金`,
        isConsumableBait: false,
      };
    }

    const status = offer.owned ? '✓ 已拥有' : !offer.eligible ? '尚未解锁' : !offer.canAfford ? '金币不足' : '可购买';
    const spec = eq ? `线长 ${eq.lengthM ?? '-'}m · 承重 ${eq.capacityN ?? '-'}N` : '鱼线装备';
    return {
      iconKey: 'icon_nav_gear',
      title,
      spec,
      stockText: status,
      stockColor: offer.owned ? HEALING_COLORS.mintDeep : offer.eligible && offer.canAfford ? HEALING_COLORS.espressoInk : HEALING_COLORS.apricotCoral,
      priceText: offer.owned ? '已在装备库' : `${offer.price} 金`,
      isConsumableBait: false,
    };
  }

  render(s: ShellViewState): void {
    this.lastState = s;
    this.lastOffers = s.offers;

    this.bannerCard.refreshArt(this.artLoader);
    this.expandCard.refreshArt(this.artLoader);
    this.footerCard.refreshArt(this.artLoader);

    const p = s.player;
    const inv = s.inventory;
    if (!p || !inv) {
      this.bannerMeta.string = '同步商店中…';
      for (const w of this.offerCards) w.root.active = false;
      this.receiptLabel.string = '';
      return;
    }

    this.bannerMeta.string = `${p.gold} 金 · 鱼护 ${inv.count}/${inv.capacity}`;

    this.btnCatAll.setVariant(true, this.category === 'ALL' ? 'MINT' : 'NEUTRAL', '全部商品');
    this.btnCatBait.setVariant(true, this.category === 'BAIT' ? 'MINT' : 'NEUTRAL', '消耗鱼饵');
    this.btnCatGear.setVariant(true, this.category === 'GEAR' ? 'MINT' : 'NEUTRAL', '钓具与拟饵');

    this.lastFiltered = this.filterOffers(this.lastOffers, s.equipmentCatalog);
    if (this.selectedFilteredIdx >= this.lastFiltered.length) {
      this.selectedFilteredIdx = 0;
    }

    const cur = this.lastFiltered[this.selectedFilteredIdx] ?? null;
    const curEq = cur ? s.equipmentCatalog.find((e) => e.id === cur.item.id && e.kind === cur.item.kind) : undefined;

    this.emptyLabel.node.active = this.lastFiltered.length === 0;
    const pageStart = Math.floor(this.selectedFilteredIdx / CARDS_PER_PAGE) * CARDS_PER_PAGE;

    for (let i = 0; i < CARDS_PER_PAGE; i += 1) {
      const widget = this.offerCards[i];
      const idx = pageStart + i;
      const offer = this.lastFiltered[idx];
      if (!offer) {
        widget.boundFilteredIdx = -1;
        widget.root.active = false;
        continue;
      }
      widget.boundFilteredIdx = idx;
      widget.root.active = true;
      const eq = s.equipmentCatalog.find((e) => e.id === offer.item.id && e.kind === offer.item.kind);
      const desc = this.describeOffer(offer, eq, inv.baitStock);
      const isSelected = idx === this.selectedFilteredIdx;
      widget.bgCard.refreshArt(this.artLoader, isSelected ? HEALING_COLORS.mintTint : null);
      applyHealingSprite(
        widget.iconSprite,
        this.artLoader?.getFrame(desc.iconKey) ?? null,
        this.ctx.assets.whiteFrame,
        HEALING_COLORS.mintDeep,
        false
      );
      widget.titleLabel.string = isSelected ? `▶ ${desc.title}` : desc.title;
      widget.specLabel.string = desc.spec;
      widget.stockLabel.string = desc.stockText;
      widget.stockLabel.color = desc.stockColor.clone();
      widget.priceLabel.string = desc.priceText;
      widget.priceLabel.color = (offer.canAfford || offer.owned ? HEALING_COLORS.honeyGold : HEALING_COLORS.apricotCoral).clone();
    }

    const canCmd = s.canDispatchBusinessCommands;
    this.btnPrevOffer.setVariant(this.lastFiltered.length > 1, 'NEUTRAL', '◀ 上项');
    this.btnNextOffer.setVariant(this.lastFiltered.length > 1, 'NEUTRAL', '下项 ▶');
    this.btnBuyOne.setVariant(
      canCmd && Boolean(cur),
      'MINT',
      cur ? `购买 ×1 (${cur.price}金)` : '购买 ×1'
    );
    const canBuyFive = Boolean(canCmd && cur && cur.item.kind === 'BAIT' && curEq?.baitKind !== 'REUSABLE');
    this.btnBuyFive.setVariant(canBuyFive, 'GOLD', '购买 ×5');

    const nextWh = NEXT_WAREHOUSE_TIER[inv.warehouseTierId];
    this.btnExpandWh.setVariant(
      canCmd && Boolean(nextWh),
      'GOLD',
      nextWh ? `扩容鱼护 → ${localizeKey(nextWh)}` : '鱼护已达最高档'
    );
    this.btnExpandSlot.setVariant(canCmd, 'GOLD', '扩容鱼缸槽位');

    if (
      s.lastCommand &&
      (s.lastCommand.commandType === 'BUY' ||
        s.lastCommand.commandType === 'EXPAND_WAREHOUSE' ||
        s.lastCommand.commandType === 'EXPAND_TANK_SLOTS')
    ) {
      if (s.lastCommand.ok) {
        const delta = s.lastCommand.reply?.goldDelta ?? '0';
        this.receiptLabel.string = `✓ 交易完成（金币变动 ${delta}）`;
        this.receiptLabel.color = HEALING_COLORS.mintDeep.clone();
      } else {
        this.receiptLabel.string = s.lastCommand.errorCode
          ? formatErrorCode(s.lastCommand.errorCode)
          : '购买未能完成';
        this.receiptLabel.color = HEALING_COLORS.apricotCoral.clone();
      }
    } else if (cur && curEq?.baitKind === 'CONSUMABLE') {
      this.receiptLabel.string = `已选：${localizeKey(curEq.nameKey)} · 持有 ${inv.baitStock[cur.item.id] ?? curEq.stock ?? '0'} 个`;
      this.receiptLabel.color = HEALING_COLORS.espressoInk.clone();
    } else {
      this.receiptLabel.string = '';
    }
  }

  getSummarySnapshot(): Record<string, unknown> {
    const selected = this.lastFiltered[this.selectedFilteredIdx] ?? this.lastOffers[0] ?? null;
    return {
      offerCount: this.lastOffers.length,
      selectedOfferId: selected?.id ?? null,
      gold: this.lastState?.player?.gold ?? null,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubArt?.();
    this.unsubArt = null;
  }
}
