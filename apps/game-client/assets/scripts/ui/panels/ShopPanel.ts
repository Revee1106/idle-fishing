/**
 * FE-UI-002 B2 High-Fidelity Watercolor Shore Fishing Shop & Capacity Panel.
 *
 * Visually restored to UI-001 `concept/03-shop-bait-gear.png` and harmonized with
 * the accepted Phase A Fishing Home and Phase B1 Fish Keep pages.
 *
 * Preserves strictly official `offers()`, `equipmentCatalog()`, and `inventory()`
 * projections without inventing prices, discounts, stock limits, or ad rewards:
 * - Scalloped mint-and-cream awning + blank honey-oak wooden sign with live gold & capacity pills
 * - Clearly separates consumable bait inventory (`当前持有：N 个`) from permanent gear (`✓ 已拥有`)
 * - Dispatches real `BUY`, `EXPAND_WAREHOUSE`, and `EXPAND_TANK_SLOTS` commands with
 *   local re-entrancy guard & live `offerId` verification against mid-flight switches
 * - Preserves `BtnBuyOne`, `BtnBuyFive`, `BtnPrevOffer`, `BtnNextOffer`,
 *   `BtnExpandWh`, `BtnExpandSlot`, `免费基础饵永久可用`, and `getSummarySnapshot()`.
 */
import { Color, HorizontalTextAlignment, Label, Node, Sprite } from 'cc';
import type { OfferView } from '@idle-fishing/contracts';
import { formatErrorCode } from '../../app/ErrorMessages';
import type { ShellViewState } from '../../app/FormalAppController';
import {
  createLabel,
  createLayoutContainer,
  createPanel,
  createUiNode,
} from '../CodeFirstFactory';
import { HEALING_COLORS, localizeKey } from '../GameTheme';
import {
  PANEL_HEIGHT,
  PANEL_WIDTH,
  type GamePanel,
  type PanelHostContext,
} from './PanelTypes';
import type { HealingArtLoader } from './ui-kit/HealingArtLoader';
import {
  applyHealingSprite,
  createHealingButton,
  type HealingButtonHandle,
} from './ui-kit/HealingComponents';
import {
  createShopV2OfferCard,
  type ShopV2OfferCardWidgets,
} from './shop-v2/ShopV2Components';
import {
  describeShopOffer,
  filterShopOffers,
  isOfferConsumableBait,
  resolveNextSlotTier,
  resolveNextWarehouseTier,
  SHOP_V2_LAYOUT,
  type ShopCategory,
} from './shop-v2/ShopV2LayoutSpec';

export class ShopPanel implements GamePanel {
  readonly id = 'shop' as const;
  readonly node: Node;
  private readonly ctx: PanelHostContext;
  private readonly artLoader: HealingArtLoader | null;

  private readonly paperBgSprite: Sprite;
  private readonly awningSprite: Sprite;
  private readonly goldPillBg: Sprite;
  private readonly goldCoinSprite: Sprite;
  private readonly bannerGoldLabel: Label;
  private readonly bannerKeepLabel: Label;

  private readonly btnCatAll: HealingButtonHandle;
  private readonly btnCatBait: HealingButtonHandle;
  private readonly btnCatGear: HealingButtonHandle;

  private readonly offerCards: ShopV2OfferCardWidgets[] = [];
  private readonly emptyLabel: Label;

  private readonly btnPrevOffer: HealingButtonHandle;
  private readonly btnNextOffer: HealingButtonHandle;
  private readonly btnBuyOne: HealingButtonHandle;
  private readonly btnBuyFive: HealingButtonHandle;

  private readonly expandCardBg: Sprite;
  private readonly expandWhIcon: Sprite;
  private readonly expandSlotIcon: Sprite;
  private readonly btnExpandWh: HealingButtonHandle;
  private readonly btnExpandSlot: HealingButtonHandle;

  private readonly footerBg: Sprite;
  private readonly receiptLabel: Label;

  private category: ShopCategory = 'ALL';
  private selectedFilteredIdx = 0;
  private lastOffers: readonly OfferView[] = [];
  private lastFiltered: readonly OfferView[] = [];
  private lastState: ShellViewState | null = null;
  private confirmedSlotTierId: string | null = null;
  private localCommandInFlight = false;
  private unsubArt: (() => void) | null = null;
  private disposed = false;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.artLoader = ctx.artLoader ?? ctx.assets.artLoader ?? null;
    this.node = createUiNode('ShopPanel', PANEL_WIDTH, PANEL_HEIGHT);

    // 0. Full-bleed warm handmade cream paper backing (matches B1 Fish Keep & B2 Gear)
    const paperNode = createPanel(
      'ShopPaperBg',
      PANEL_WIDTH + 20,
      PANEL_HEIGHT + 40,
      new Color(250, 245, 232, 255),
      ctx.assets.whiteFrame
    );
    this.paperBgSprite = paperNode.getComponent(Sprite)!;
    applyHealingSprite(
      this.paperBgSprite,
      this.artLoader?.getFrame('wh_v2_panel_paper') ?? null,
      ctx.assets.whiteFrame,
      new Color(250, 245, 232, 255),
      false
    );
    this.node.addChild(paperNode);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'ShopCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      8,
      4,
      false
    );
    this.node.addChild(col);

    // 1. V1 Scalloped Mint Awning + Blank Honey-Oak Wooden Sign Header
    const bannerRoot = createUiNode(
      'ShopBannerCard',
      SHOP_V2_LAYOUT.awningWidth,
      SHOP_V2_LAYOUT.awningHeight
    );
    this.awningSprite = bannerRoot.addComponent(Sprite);
    this.awningSprite.type = Sprite.Type.SIMPLE;
    this.awningSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    applyHealingSprite(
      this.awningSprite,
      this.artLoader?.getFrame('shop_v2_awning_header') ?? null,
      ctx.assets.whiteFrame,
      new Color(224, 200, 160, 255),
      false
    );

    const { node: bTitleNode } = createLabel('ShopBannerTitle', '岸边渔具小铺', {
      fontSize: 28,
      width: 248,
      height: 38,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    bTitleNode.setPosition(-122, -26, 0);
    bannerRoot.addChild(bTitleNode);

    // Dynamic honey-gold coin balance pill on wood sign
    const goldPillNode = createPanel('ShopBannerGoldPill', 148, 38, new Color(250, 224, 148, 255), ctx.assets.whiteFrame);
    goldPillNode.setPosition(106, -26, 0);
    this.goldPillBg = goldPillNode.getComponent(Sprite)!;
    applyHealingSprite(
      this.goldPillBg,
      this.artLoader?.getFrame('shop_v2_gold_pill') ?? null,
      ctx.assets.whiteFrame,
      new Color(250, 224, 148, 255),
      true
    );
    const gcNode = createUiNode('ShopBannerCoin', 24, 24);
    gcNode.setPosition(-46, 0, 0);
    this.goldCoinSprite = gcNode.addComponent(Sprite);
    this.goldCoinSprite.type = Sprite.Type.SIMPLE;
    this.goldCoinSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    goldPillNode.addChild(gcNode);
    const { node: gLblNode, label: gLbl } = createLabel('ShopBannerMeta', '- 金', {
      fontSize: 18,
      width: 96,
      height: 26,
      hAlign: HorizontalTextAlignment.CENTER,
      color: new Color(74, 48, 20, 255),
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    gLblNode.setPosition(12, 0, 0);
    this.bannerGoldLabel = gLbl;
    goldPillNode.addChild(gLblNode);
    bannerRoot.addChild(goldPillNode);

    // Compact capacity pill beside gold pill
    const keepPillNode = createPanel('ShopBannerKeepPill', 112, 34, new Color(244, 236, 218, 255), ctx.assets.whiteFrame);
    keepPillNode.setPosition(244, -26, 0);
    applyHealingSprite(
      keepPillNode.getComponent(Sprite)!,
      this.artLoader?.getFrame('wh_v2_pill_cream') ?? null,
      ctx.assets.whiteFrame,
      new Color(244, 236, 218, 255),
      true
    );
    const { node: kLblNode, label: kLbl } = createLabel('ShopBannerKeep', '鱼护 -/-', {
      fontSize: 15,
      width: 102,
      height: 24,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    keepPillNode.addChild(kLblNode);
    this.bannerKeepLabel = kLbl;
    bannerRoot.addChild(keepPillNode);
    col.addChild(bannerRoot);

    // 2. Category Filter Pill Tabs
    const { node: filterRow, layout: frLayout } = createLayoutContainer('ShopFilterRow', 676, 44, 'HORIZONTAL', 10, 0, false);
    this.btnCatAll = createHealingButton('BtnShopCatAll', '全部商品', 218, 42, 'MINT', ctx.assets, () => this.setCategory('ALL'), 18, this.artLoader);
    this.btnCatBait = createHealingButton('BtnShopCatBait', '消耗鱼饵', 218, 42, 'NEUTRAL', ctx.assets, () => this.setCategory('BAIT'), 18, this.artLoader);
    this.btnCatGear = createHealingButton('BtnShopCatGear', '钓具与拟饵', 220, 42, 'NEUTRAL', ctx.assets, () => this.setCategory('GEAR'), 18, this.artLoader);
    filterRow.addChild(this.btnCatAll.node);
    filterRow.addChild(this.btnCatBait.node);
    filterRow.addChild(this.btnCatGear.node);
    col.addChild(filterRow);

    // 3. V1 Illustrated Offer Card Stack (4 slots visible cleanly at 320..430 widths)
    const cardStack = createUiNode('ShopOfferStack', 676, 408);
    const { node: stackCol, layout: stackLayout } = createLayoutContainer('ShopOfferStackCol', 676, 408, 'VERTICAL', 8, 0, false);
    for (let i = 0; i < SHOP_V2_LAYOUT.cardsPerPage; i += 1) {
      const widget = createShopV2OfferCard({
        index: i,
        assets: ctx.assets,
        artLoader: this.artLoader,
        onSelect: (idx) => {
          if (idx >= 0 && idx < this.lastFiltered.length) {
            this.selectedFilteredIdx = idx;
            if (this.lastState) this.render(this.lastState);
          }
        },
        onQuickBuy: (offerId, qty, idx) => {
          if (idx >= 0 && idx < this.lastFiltered.length) {
            this.selectedFilteredIdx = idx;
          }
          this.dispatchBuyByOfferId(offerId, qty);
        },
      });
      this.offerCards.push(widget);
      stackCol.addChild(widget.root);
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

    // 4. Bottom Selection & Purchase Action Row (preserves BtnPrevOffer, BtnNextOffer, BtnBuyOne, BtnBuyFive)
    const { node: row1, layout: r1 } = createLayoutContainer('ShopRow1', 676, 50, 'HORIZONTAL', 8, 0, false);
    this.btnPrevOffer = createHealingButton('BtnPrevOffer', '◀ 上项', 120, 46, 'NEUTRAL', ctx.assets, () => this.stepOffer(-1), 17, this.artLoader);
    this.btnNextOffer = createHealingButton('BtnNextOffer', '下项 ▶', 120, 46, 'NEUTRAL', ctx.assets, () => this.stepOffer(1), 17, this.artLoader);
    this.btnBuyOne = createHealingButton('BtnBuyOne', '购买 ×1', 220, 46, 'MINT', ctx.assets, () => this.buySelected('1'), 18, this.artLoader);
    this.btnBuyFive = createHealingButton('BtnBuyFive', '购买 ×5', 192, 46, 'GOLD', ctx.assets, () => this.buySelected('5'), 18, this.artLoader);
    row1.addChild(this.btnPrevOffer.node);
    row1.addChild(this.btnNextOffer.node);
    row1.addChild(this.btnBuyOne.node);
    row1.addChild(this.btnBuyFive.node);
    col.addChild(row1);

    // 5. Capacity Expansion Card with woven creel basket & mini aquarium icons
    const expandNode = createPanel('ShopExpandCard', 676, 108, new Color(243, 236, 222, 255), ctx.assets.whiteFrame);
    this.expandCardBg = expandNode.getComponent(Sprite)!;
    applyHealingSprite(
      this.expandCardBg,
      this.artLoader?.getFrame('gear_v2_icon_well') ?? null,
      ctx.assets.whiteFrame,
      new Color(243, 236, 222, 255),
      true
    );
    const { node: exTitleNode } = createLabel('ShopExpandTitle', '鱼护与水族馆扩容（按现有档位顺序升级）', {
      fontSize: 16,
      width: 644,
      height: 24,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    exTitleNode.setPosition(0, 32, 0);
    expandNode.addChild(exTitleNode);

    const whIcNode = createUiNode('ShopExpandWhIcon', 50, 50);
    whIcNode.setPosition(-298, -14, 0);
    this.expandWhIcon = whIcNode.addComponent(Sprite);
    this.expandWhIcon.type = Sprite.Type.SIMPLE;
    this.expandWhIcon.sizeMode = Sprite.SizeMode.CUSTOM;
    expandNode.addChild(whIcNode);

    this.btnExpandWh = createHealingButton('BtnExpandWh', '扩容鱼护', 262, 46, 'GOLD', ctx.assets, () => this.expandWarehouse(), 17, this.artLoader);
    this.btnExpandWh.node.setPosition(-136, -14, 0);
    expandNode.addChild(this.btnExpandWh.node);

    const slotIcNode = createUiNode('ShopExpandSlotIcon', 50, 50);
    slotIcNode.setPosition(34, -14, 0);
    this.expandSlotIcon = slotIcNode.addComponent(Sprite);
    this.expandSlotIcon.type = Sprite.Type.SIMPLE;
    this.expandSlotIcon.sizeMode = Sprite.SizeMode.CUSTOM;
    expandNode.addChild(slotIcNode);

    this.btnExpandSlot = createHealingButton('BtnExpandSlot', '扩容鱼缸槽位', 256, 46, 'GOLD', ctx.assets, () => this.expandTankSlots(), 17, this.artLoader);
    this.btnExpandSlot.node.setPosition(194, -14, 0);
    expandNode.addChild(this.btnExpandSlot.node);
    col.addChild(expandNode);

    // 6. Player Reassurance & Transaction Receipt Footer
    const footerNode = createPanel('ShopFooterCard', 676, 70, new Color(255, 252, 244, 255), ctx.assets.whiteFrame);
    this.footerBg = footerNode.getComponent(Sprite)!;
    applyHealingSprite(
      this.footerBg,
      this.artLoader?.getFrame('gear_v2_row_card') ?? null,
      ctx.assets.whiteFrame,
      new Color(255, 252, 244, 255),
      true
    );
    const { node: fhNode } = createLabel(
      'ShopFooterHint',
      '免费基础饵永久可用 · 购入装备存入装备库，不打断当前垂钓',
      {
        fontSize: 15,
        width: 648,
        height: 22,
        hAlign: HorizontalTextAlignment.CENTER,
        color: HEALING_COLORS.mutedInk,
        overflow: Label.Overflow.SHRINK,
      }
    );
    fhNode.setPosition(0, 14, 0);
    footerNode.addChild(fhNode);

    const { node: rcNode, label: rcLbl } = createLabel('ShopReceiptLabel', '', {
      fontSize: 17,
      width: 648,
      height: 24,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.mintDeep,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    rcNode.setPosition(0, -14, 0);
    this.receiptLabel = rcLbl;
    footerNode.addChild(rcNode);
    col.addChild(footerNode);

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

  private stepOffer(delta: number): void {
    if (this.lastFiltered.length === 0) return;
    this.selectedFilteredIdx =
      (this.selectedFilteredIdx + delta + this.lastFiltered.length) % this.lastFiltered.length;
    if (this.lastState) this.render(this.lastState);
  }

  private async dispatchGuarded(fn: () => Promise<unknown>): Promise<void> {
    if (this.localCommandInFlight || this.disposed) return;
    this.localCommandInFlight = true;
    if (this.lastState) this.render(this.lastState);
    try {
      await fn();
    } finally {
      this.localCommandInFlight = false;
      if (!this.disposed && this.lastState) this.render(this.lastState);
    }
  }

  private dispatchBuyByOfferId(offerId: string, quantity: '1' | '5'): void {
    const s = this.lastState;
    if (!s || !s.canDispatchBusinessCommands || this.localCommandInFlight || s.commandInFlight) return;
    // Live offer verification: never dispatch a stale or mismatched offerId after category/list changes
    const liveOffer = s.offers.find((o) => o.id === offerId);
    if (!liveOffer) return;
    const eq = s.equipmentCatalog.find((e) => e.id === liveOffer.item.id && e.kind === liveOffer.item.kind);
    if (quantity === '5' && !isOfferConsumableBait(liveOffer, eq)) return;
    if (liveOffer.owned && !isOfferConsumableBait(liveOffer, eq)) return;
    void this.dispatchGuarded(() =>
      this.ctx.controller.dispatchCommand({ type: 'BUY', offerId: liveOffer.id, quantity })
    );
  }

  private buySelected(quantity: '1' | '5'): void {
    const offer = this.lastFiltered[this.selectedFilteredIdx];
    if (!offer) return;
    this.dispatchBuyByOfferId(offer.id, quantity);
  }

  private expandWarehouse(): void {
    const s = this.lastState;
    if (!s || !s.inventory || !s.canDispatchBusinessCommands || this.localCommandInFlight || s.commandInFlight) return;
    const nextTier = resolveNextWarehouseTier(s.inventory.warehouseTierId);
    if (!nextTier) return;
    void this.dispatchGuarded(() =>
      this.ctx.controller.dispatchCommand({ type: 'EXPAND_WAREHOUSE', tierId: nextTier })
    );
  }

  private expandTankSlots(): void {
    const s = this.lastState;
    if (!s || !s.canDispatchBusinessCommands || this.localCommandInFlight || s.commandInFlight) return;
    const nextTier = resolveNextSlotTier(s.tanks.length, this.confirmedSlotTierId);
    if (!nextTier) return;
    void this.dispatchGuarded(async () => {
      const res = await this.ctx.controller.dispatchCommand({
        type: 'EXPAND_TANK_SLOTS',
        tierId: nextTier,
      });
      if (res.ok && res.data.objectIds.includes(nextTier)) {
        this.confirmedSlotTierId = nextTier;
      }
    });
  }

  render(s: ShellViewState): void {
    this.lastState = s;
    this.lastOffers = s.offers;

    // Refresh static art frames when async loader delivers sprites
    applyHealingSprite(
      this.paperBgSprite,
      this.artLoader?.getFrame('wh_v2_panel_paper') ?? null,
      this.ctx.assets.whiteFrame,
      new Color(250, 245, 232, 255),
      false
    );
    applyHealingSprite(
      this.awningSprite,
      this.artLoader?.getFrame('shop_v2_awning_header') ?? null,
      this.ctx.assets.whiteFrame,
      new Color(224, 200, 160, 255),
      false
    );
    applyHealingSprite(
      this.goldPillBg,
      this.artLoader?.getFrame('shop_v2_gold_pill') ?? null,
      this.ctx.assets.whiteFrame,
      new Color(250, 224, 148, 255),
      true
    );
    const coinF = this.artLoader?.getFrame('home_v2_icon_coin') ?? this.artLoader?.getFrame('icon_coin') ?? null;
    if (coinF) {
      this.goldCoinSprite.spriteFrame = coinF;
      this.goldCoinSprite.color = Color.WHITE.clone();
    }
    applyHealingSprite(
      this.expandCardBg,
      this.artLoader?.getFrame('gear_v2_icon_well') ?? null,
      this.ctx.assets.whiteFrame,
      new Color(243, 236, 222, 255),
      true
    );
    applyHealingSprite(
      this.footerBg,
      this.artLoader?.getFrame('gear_v2_row_card') ?? null,
      this.ctx.assets.whiteFrame,
      new Color(255, 252, 244, 255),
      true
    );
    const whF = this.artLoader?.getFrame('shop_v2_expand_basket') ?? null;
    if (whF) {
      this.expandWhIcon.spriteFrame = whF;
      this.expandWhIcon.color = Color.WHITE.clone();
    }
    const tankF = this.artLoader?.getFrame('shop_v2_expand_tank') ?? null;
    if (tankF) {
      this.expandSlotIcon.spriteFrame = tankF;
      this.expandSlotIcon.color = Color.WHITE.clone();
    }

    const p = s.player;
    const inv = s.inventory;
    if (!p || !inv) {
      this.bannerGoldLabel.string = '- 金';
      this.bannerKeepLabel.string = '鱼护 -/-';
      for (const w of this.offerCards) w.root.active = false;
      this.receiptLabel.string = '';
      return;
    }

    this.bannerGoldLabel.string = `${p.gold} 金`;
    this.bannerKeepLabel.string = `鱼护 ${inv.count}/${inv.capacity}`;

    this.btnCatAll.setVariant(true, this.category === 'ALL' ? 'MINT' : 'NEUTRAL', '全部商品');
    this.btnCatBait.setVariant(true, this.category === 'BAIT' ? 'MINT' : 'NEUTRAL', '消耗鱼饵');
    this.btnCatGear.setVariant(true, this.category === 'GEAR' ? 'MINT' : 'NEUTRAL', '钓具与拟饵');

    this.lastFiltered = filterShopOffers(this.lastOffers, s.equipmentCatalog, this.category);
    if (this.selectedFilteredIdx >= this.lastFiltered.length) {
      this.selectedFilteredIdx = 0;
    }

    const cur = this.lastFiltered[this.selectedFilteredIdx] ?? null;
    const curEq = cur ? s.equipmentCatalog.find((e) => e.id === cur.item.id && e.kind === cur.item.kind) : undefined;
    const busy = this.localCommandInFlight || s.commandInFlight;
    const canCmd = s.canDispatchBusinessCommands && !busy;

    this.emptyLabel.node.active = this.lastFiltered.length === 0;
    const pageStart = Math.floor(this.selectedFilteredIdx / SHOP_V2_LAYOUT.cardsPerPage) * SHOP_V2_LAYOUT.cardsPerPage;

    for (let i = 0; i < SHOP_V2_LAYOUT.cardsPerPage; i += 1) {
      const widget = this.offerCards[i];
      const idx = pageStart + i;
      const offer = this.lastFiltered[idx];
      if (!offer) {
        widget.boundOfferId = null;
        widget.boundFilteredIdx = -1;
        widget.root.active = false;
        continue;
      }
      widget.boundOfferId = offer.id;
      widget.boundFilteredIdx = idx;
      widget.root.active = true;
      const eq = s.equipmentCatalog.find((e) => e.id === offer.item.id && e.kind === offer.item.kind);
      const desc = describeShopOffer(offer, eq, inv.baitStock);
      widget.applyDescriptor(
        desc,
        offer.price,
        idx === this.selectedFilteredIdx,
        canCmd,
        this.artLoader,
        this.ctx.assets.whiteFrame
      );
    }

    const curConsumable = Boolean(cur && isOfferConsumableBait(cur, curEq));
    const curBuyable = Boolean(cur && (curConsumable || !cur.owned));
    this.btnPrevOffer.setVariant(this.lastFiltered.length > 1 && !busy, 'NEUTRAL', '◀ 上项');
    this.btnNextOffer.setVariant(this.lastFiltered.length > 1 && !busy, 'NEUTRAL', '下项 ▶');
    this.btnBuyOne.setVariant(
      canCmd && curBuyable,
      'MINT',
      cur ? (cur.owned && !curConsumable ? '✓ 已拥有' : `购买 ×1 (${cur.price}金)`) : '购买 ×1'
    );
    this.btnBuyFive.setVariant(canCmd && curConsumable, 'GOLD', '购买 ×5');

    const nextWh = resolveNextWarehouseTier(inv.warehouseTierId);
    this.btnExpandWh.setVariant(
      canCmd && Boolean(nextWh),
      'GOLD',
      nextWh ? `扩容鱼护 → ${localizeKey(nextWh)}` : '鱼护已达最高档'
    );
    const nextSlot = resolveNextSlotTier(s.tanks.length, this.confirmedSlotTierId);
    this.btnExpandSlot.setVariant(
      canCmd && Boolean(nextSlot),
      'GOLD',
      nextSlot ? `扩容缸位 → ${localizeKey(nextSlot)}` : '缸位已达最高档'
    );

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
      this.receiptLabel.string = `已选：${localizeKey(curEq.nameKey)} · 当前持有：${inv.baitStock[cur.item.id] ?? curEq.stock ?? '0'} 个`;
      this.receiptLabel.color = HEALING_COLORS.espressoInk.clone();
    } else if (cur && cur.owned && !curConsumable) {
      this.receiptLabel.string = `已选：${localizeKey(curEq?.nameKey ?? cur.item.id)} · 已在装备库`;
      this.receiptLabel.color = HEALING_COLORS.mintDeep.clone();
    } else {
      this.receiptLabel.string = '';
    }
  }

  getSummarySnapshot(): Record<string, unknown> {
    const selected = this.lastFiltered[this.selectedFilteredIdx] ?? this.lastOffers[0] ?? null;
    return {
      offerCount: this.lastOffers.length,
      filteredCount: this.lastFiltered.length,
      category: this.category,
      selectedOfferId: selected?.id ?? null,
      gold: this.lastState?.player?.gold ?? null,
      confirmedSlotTierId: this.confirmedSlotTierId,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubArt?.();
    this.unsubArt = null;
  }
}
