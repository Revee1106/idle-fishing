/**
 * FE-UI-001 Fresh Healing Illustration Aquarium Panel (Checkpoint C / C-V01).
 *
 * Uses strictly official `tanks()`, `tankCatalog()`, `queryFish(...)`,
 * `BUY_TANK`, `UPGRADE_TANK`, `MOVE_FISH`, and navigation to `'shop'` for `EXPAND_TANK_SLOTS`:
 * - Expressive illustrated water showcase displaying up to 4 real in-tank specimens with
 *   gentle cosmetic swimming oscillation (never fabricating ornamental yields or breeding).
 * - Multi-slot tank selector (`BtnAqSlot_0..2`), clickable tank fish cards (`AqFishCard_0..2`),
 *   quick move-in from warehouse & move-out back to warehouse.
 * - Catalog preview with live water-type, space, max-weight, cost, and upgrade lineage;
 *   manual confirmation via `ConfirmDialog` before `BUY_TANK` / `UPGRADE_TANK`.
 * - Preserves all FE-002/FE-003 button names and `getSummarySnapshot()` keys.
 */
import { Button, Color, HorizontalTextAlignment, Label, Node, Sprite, Tween, tween, Vec3 } from 'cc';
import type { Id, PublicFish, TankView } from '@idle-fishing/contracts';
import { formatErrorCode, GRADE_TEXT, WATER_TEXT } from '../../app/ErrorMessages';
import type { ShellViewState } from '../../app/FormalAppController';
import {
  createLabel,
  createLayoutContainer,
  createPanel,
  createUiNode,
} from '../CodeFirstFactory';
import { GRADE_TOKENS, HEALING_COLORS, localizeKey } from '../GameTheme';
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

const MAX_SLOT_TABS = 3;
const MAX_STAGE_FISH = 4;
const MAX_FISH_CARDS = 3;

interface TankFishCardWidgets {
  readonly root: Node;
  readonly bgCard: HealingCardHandle;
  readonly sprite: Sprite;
  readonly nameLabel: Label;
  readonly metaLabel: Label;
  boundFish: PublicFish | null;
}

export class AquariumPanel implements GamePanel {
  readonly id = 'aquarium' as const;
  readonly node: Node;
  private readonly ctx: PanelHostContext;
  private readonly artLoader: HealingArtLoader | null;

  private readonly slotButtons: HealingButtonHandle[] = [];
  private readonly slotCounterLabel: Label;

  private readonly stageCard: HealingCardHandle;
  private readonly waterBackdrop: Sprite;
  private readonly reedLeftSprite: Sprite;
  private readonly reedRightSprite: Sprite;
  private readonly stageBadgeCard: HealingCardHandle;
  private readonly stageTitleLabel: Label;
  private readonly stageNoticeLabel: Label;
  private readonly stageProgress: HealingProgressHandle;
  private readonly stageEmptyLabel: Label;
  private readonly stageFishNodes: Node[] = [];
  private readonly stageFishSprites: Sprite[] = [];
  private readonly stageFishLabels: Label[] = [];

  private readonly fishCards: TankFishCardWidgets[] = [];
  private readonly btnMoveFirstFishIn: HealingButtonHandle;
  private readonly btnMoveFishOut: HealingButtonHandle;
  private readonly btnGoExpandSlots: HealingButtonHandle;

  private readonly catalogCard: HealingCardHandle;
  private readonly catalogTitleLabel: Label;
  private readonly catalogBodyLabel: Label;
  private readonly btnPrevCatalog: HealingButtonHandle;
  private readonly btnNextCatalog: HealingButtonHandle;
  private readonly btnBuyTank: HealingButtonHandle;
  private readonly btnUpgradeTank: HealingButtonHandle;

  private readonly feedbackCard: HealingCardHandle;
  private readonly feedbackLabel: Label;

  private selectedTankIdx = 0;
  private selectedTankFishIdx = 0;
  private selectedCatalogIdx = 0;
  private lastState: ShellViewState | null = null;
  private activeTankFish: readonly PublicFish[] = [];
  private unsubArt: (() => void) | null = null;
  private disposed = false;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.artLoader = ctx.artLoader ?? ctx.assets.artLoader ?? null;
    this.node = createUiNode('AquariumPanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'AquariumCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      8,
      4,
      false
    );
    this.node.addChild(col);

    // 1. Owned Tank Slot Switcher Row (44 px)
    const { node: slotRow, layout: sr } = createLayoutContainer('AqSlotRow', 676, 44, 'HORIZONTAL', 8, 0, false);
    for (let i = 0; i < MAX_SLOT_TABS; i += 1) {
      const slotBtn = createHealingButton(
        `BtnAqSlot_${i}`,
        `#${i + 1} 空缸位`,
        172,
        42,
        'NEUTRAL',
        ctx.assets,
        () => {
          this.selectedTankIdx = i;
          this.selectedTankFishIdx = 0;
          if (this.lastState) this.render(this.lastState);
        },
        15,
        this.artLoader
      );
      this.slotButtons.push(slotBtn);
      slotRow.addChild(slotBtn.node);
    }
    const { node: slotCountNode, label: slotCountLbl } = createLabel('AqSlotCounter', '已置 0 缸', {
      fontSize: 15,
      width: 136,
      height: 30,
      hAlign: HorizontalTextAlignment.RIGHT,
      color: HEALING_COLORS.mutedInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    this.slotCounterLabel = slotCountLbl;
    slotRow.addChild(slotCountNode);
    col.addChild(slotRow);

    // 2. Illustrated Aquarium Water Stage (254 px)
    this.stageCard = createHealingCard('AquariumOwnedCard', 676, 254, ctx.assets, this.artLoader, 'WOOD');
    const waterFrame = createPanel('AqWaterInterior', 648, 224, HEALING_COLORS.skyPastel, ctx.assets.whiteFrame);
    this.waterBackdrop = waterFrame.getComponent(Sprite)!;
    this.stageCard.node.addChild(waterFrame);

    const floorBand = createPanel('AqSandFloor', 648, 34, new Color(235, 219, 179, 255), ctx.assets.whiteFrame);
    floorBand.setPosition(0, -95, 0);
    waterFrame.addChild(floorBand);

    const reedLeftNode = createUiNode('AqReedLeft', 84, 108);
    reedLeftNode.setPosition(-276, -54, 0);
    this.reedLeftSprite = reedLeftNode.addComponent(Sprite);
    this.reedSpriteInit(this.reedLeftSprite, ctx);
    waterFrame.addChild(reedLeftNode);

    const reedRightNode = createUiNode('AqReedRight', 84, 108);
    reedRightNode.setPosition(276, -54, 0);
    reedRightNode.setScale(new Vec3(-1, 1, 1));
    this.reedRightSprite = reedRightNode.addComponent(Sprite);
    this.reedSpriteInit(this.reedRightSprite, ctx);
    waterFrame.addChild(reedRightNode);

    this.stageBadgeCard = createHealingCard('AqStageHeader', 628, 44, ctx.assets, this.artLoader, 'PILL');
    this.stageBadgeCard.node.setPosition(0, 82, 0);
    const { node: stTitleNode, label: stTitleLbl } = createLabel('AqStageTitle', '尚未拥有鱼缸', {
      fontSize: 17,
      width: 392,
      height: 28,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    stTitleNode.setPosition(-102, 0, 0);
    this.stageTitleLabel = stTitleLbl;
    this.stageBadgeCard.node.addChild(stTitleNode);

    const { node: stNoticeNode, label: stNoticeLbl } = createLabel('AqPureNotice', '纯观赏收藏 · 无产出', {
      fontSize: 14,
      width: 176,
      height: 24,
      hAlign: HorizontalTextAlignment.RIGHT,
      color: HEALING_COLORS.mintDeep,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    stNoticeNode.setPosition(208, 0, 0);
    this.stageNoticeLabel = stNoticeLbl;
    this.stageBadgeCard.node.addChild(stNoticeNode);
    waterFrame.addChild(this.stageBadgeCard.node);

    this.stageProgress = createHealingProgressBar('AqSpaceBar', 612, 12, ctx.assets, this.artLoader);
    this.stageProgress.root.setPosition(0, 50, 0);
    waterFrame.addChild(this.stageProgress.root);

    const swimPositions: readonly [number, number][] = [
      [-180, -4],
      [-55, 12],
      [75, -16],
      [195, 6],
    ];
    for (let i = 0; i < MAX_STAGE_FISH; i += 1) {
      const [fx, fy] = swimPositions[i];
      const fNode = createUiNode(`AqSwimFish_${i}`, 110, 88);
      fNode.setPosition(fx, fy, 0);
      const sp = fNode.addComponent(Sprite);
      sp.type = Sprite.Type.SIMPLE;
      sp.sizeMode = Sprite.SizeMode.CUSTOM;
      sp.spriteFrame = ctx.assets.whiteFrame;
      sp.color = HEALING_COLORS.mintPrimary.clone();
      const { node: flNode, label: flLbl } = createLabel(`AqSwimName_${i}`, '', {
        fontSize: 13,
        width: 112,
        height: 20,
        hAlign: HorizontalTextAlignment.CENTER,
        color: HEALING_COLORS.espressoInk,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      flNode.setPosition(0, -42, 0);
      fNode.addChild(flNode);
      fNode.active = false;
      waterFrame.addChild(fNode);
      this.stageFishNodes.push(fNode);
      this.stageFishSprites.push(sp);
      this.stageFishLabels.push(flLbl);
    }

    const { node: emptyNode, label: emptyLbl } = createLabel(
      'AqStageEmpty',
      '从下方选购第一个观赏鱼缸，放入心仪鱼获开启展示',
      {
        fontSize: 17,
        width: 560,
        height: 54,
        hAlign: HorizontalTextAlignment.CENTER,
        color: HEALING_COLORS.espressoInk,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      }
    );
    emptyNode.setPosition(0, -14, 0);
    this.stageEmptyLabel = emptyLbl;
    waterFrame.addChild(emptyNode);
    col.addChild(this.stageCard.node);

    // 3. Clickable Tank Specimen Cards Row (110 px)
    const { node: fishRow, layout: fr } = createLayoutContainer('AqTankFishRow', 676, 110, 'HORIZONTAL', 10, 0, false);
    for (let i = 0; i < MAX_FISH_CARDS; i += 1) {
      const root = createUiNode(`AqFishCard_${i}`, 218, 108);
      const btn = root.addComponent(Button);
      btn.transition = Button.Transition.SCALE;
      btn.zoomScale = 0.97;
      btn.target = root;

      const bgCard = createHealingCard(`AqFishCardBg_${i}`, 218, 108, ctx.assets, this.artLoader, 'CREAM');
      root.addChild(bgCard.node);

      const spNode = createUiNode(`AqFishArt_${i}`, 74, 50);
      spNode.setPosition(-64, 10, 0);
      const sp = spNode.addComponent(Sprite);
      sp.type = Sprite.Type.SIMPLE;
      sp.sizeMode = Sprite.SizeMode.CUSTOM;
      sp.spriteFrame = ctx.assets.whiteFrame;
      sp.color = HEALING_COLORS.mintPrimary.clone();
      root.addChild(spNode);

      const { node: nNode, label: nLbl } = createLabel(`AqFishName_${i}`, '', {
        fontSize: 16,
        width: 118,
        height: 24,
        color: HEALING_COLORS.espressoInk,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      nNode.setPosition(42, 22, 0);
      root.addChild(nNode);

      const { node: mNode, label: mLbl } = createLabel(`AqFishMeta_${i}`, '', {
        fontSize: 14,
        width: 196,
        height: 36,
        color: HEALING_COLORS.mutedInk,
        overflow: Label.Overflow.SHRINK,
      });
      mNode.setPosition(0, -30, 0);
      root.addChild(mNode);

      const widget: TankFishCardWidgets = {
        root,
        bgCard,
        sprite: sp,
        nameLabel: nLbl,
        metaLabel: mLbl,
        boundFish: null,
      };
      root.on(Button.EventType.CLICK, () => {
        if (!widget.boundFish) return;
        this.selectedTankFishIdx = i;
        if (this.lastState) this.render(this.lastState);
      });
      this.fishCards.push(widget);
      fishRow.addChild(root);
    }
    col.addChild(fishRow);

    // 4. Specimen Movement Actions Row (44 px)
    const { node: moveRow, layout: mr } = createLayoutContainer('AqRow2', 676, 44, 'HORIZONTAL', 8, 0, false);
    this.btnMoveFirstFishIn = createHealingButton(
      'BtnMoveWarehouseFishToTank',
      '从鱼护移入当前缸',
      250,
      42,
      'MINT',
      ctx.assets,
      () => this.moveWarehouseFishToSelectedTank(),
      16,
      this.artLoader
    );
    this.btnMoveFishOut = createHealingButton(
      'BtnMoveTankFishOut',
      '移回鱼护',
      206,
      42,
      'NEUTRAL',
      ctx.assets,
      () => this.moveSelectedTankFishToWarehouse(),
      16,
      this.artLoader
    );
    this.btnGoExpandSlots = createHealingButton(
      'BtnAqGoExpandSlots',
      '+ 扩充缸位',
      204,
      42,
      'GOLD',
      ctx.assets,
      () => this.ctx.router.navigate('shop'),
      16,
      this.artLoader
    );
    moveRow.addChild(this.btnMoveFirstFishIn.node);
    moveRow.addChild(this.btnMoveFishOut.node);
    moveRow.addChild(this.btnGoExpandSlots.node);
    col.addChild(moveRow);

    // 5. Tank Catalog Preview Card (260 px)
    this.catalogCard = createHealingCard('AquariumCatalogCard', 676, 260, ctx.assets, this.artLoader, 'CREAM');
    const { node: catTNode, label: catTLbl } = createLabel('AquariumCatalogCard_Title', '鱼缸图录与升级', {
      fontSize: 19,
      width: 644,
      height: 28,
      color: HEALING_COLORS.mintDeep,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    catTNode.setPosition(0, 108, 0);
    this.catalogTitleLabel = catTLbl;
    this.catalogCard.node.addChild(catTNode);

    const { node: catBNode, label: catBLbl } = createLabel('AquariumCatalogCard_Body', '', {
      fontSize: 16,
      lineHeight: 23,
      width: 644,
      height: 204,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    catBLbl.verticalAlign = Label.VerticalAlign.TOP;
    catBNode.setPosition(0, -14, 0);
    this.catalogBodyLabel = catBLbl;
    this.catalogCard.node.addChild(catBNode);
    col.addChild(this.catalogCard.node);

    // 6. Catalog Browse, Buy & Upgrade Buttons Row (46 px)
    const { node: catActRow, layout: cr } = createLayoutContainer('AqRow1', 676, 46, 'HORIZONTAL', 8, 0, false);
    this.btnPrevCatalog = createHealingButton(
      'BtnPrevTankCat',
      '‹ 上一型号',
      146,
      44,
      'NEUTRAL',
      ctx.assets,
      () => this.stepCatalog(-1),
      15,
      this.artLoader
    );
    this.btnNextCatalog = createHealingButton(
      'BtnNextTankCat',
      '下一型号 ›',
      146,
      44,
      'NEUTRAL',
      ctx.assets,
      () => this.stepCatalog(1),
      15,
      this.artLoader
    );
    this.btnBuyTank = createHealingButton(
      'BtnBuyTank',
      '购买鱼缸',
      184,
      44,
      'MINT',
      ctx.assets,
      () => this.promptBuySelectedTank(),
      16,
      this.artLoader
    );
    this.btnUpgradeTank = createHealingButton(
      'BtnUpgradeTank',
      '升级当前缸',
      176,
      44,
      'GOLD',
      ctx.assets,
      () => this.promptUpgradeSelectedTank(),
      16,
      this.artLoader
    );
    catActRow.addChild(this.btnPrevCatalog.node);
    catActRow.addChild(this.btnNextCatalog.node);
    catActRow.addChild(this.btnBuyTank.node);
    catActRow.addChild(this.btnUpgradeTank.node);
    col.addChild(catActRow);

    // 7. Feedback Pill (50 px)
    this.feedbackCard = createHealingCard('AqFeedbackCard', 676, 50, ctx.assets, this.artLoader, 'PILL');
    const { node: fbNode, label: fbLbl } = createLabel('AqFeedbackBody', '', {
      fontSize: 16,
      width: 644,
      height: 28,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.mintDeep,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    this.feedbackLabel = fbLbl;
    this.feedbackCard.node.addChild(fbNode);
    col.addChild(this.feedbackCard.node);

    sr.updateLayout();
    fr.updateLayout();
    mr.updateLayout();
    cr.updateLayout();
    colLayout.updateLayout();

    if (this.artLoader) {
      this.unsubArt = this.artLoader.subscribe(() => {
        if (this.disposed || !this.lastState) return;
        this.render(this.lastState);
      });
    }
  }

  private reedSpriteInit(sp: Sprite, ctx: PanelHostContext): void {
    sp.type = Sprite.Type.SIMPLE;
    sp.sizeMode = Sprite.SizeMode.CUSTOM;
    sp.spriteFrame = this.artLoader?.getFrame('fg_reeds') ?? ctx.assets.whiteFrame;
    sp.color = this.artLoader?.getFrame('fg_reeds')
      ? new Color(255, 255, 255, 225)
      : new Color(116, 178, 128, 180);
  }

  private stepCatalog(delta: number): void {
    const s = this.lastState;
    if (!s || s.tankCatalog.length === 0) return;
    this.selectedCatalogIdx = (this.selectedCatalogIdx + delta + s.tankCatalog.length) % s.tankCatalog.length;
    this.render(s);
  }

  private nextAvailableSlot(tanks: readonly TankView[]): number {
    const usedSlots = new Set(tanks.map((t) => t.slot));
    let slot = 1;
    while (usedSlots.has(slot)) slot += 1;
    return slot;
  }

  private promptBuySelectedTank(): void {
    const s = this.lastState;
    if (!s || !s.canDispatchBusinessCommands) return;
    const item = s.tankCatalog[this.selectedCatalogIdx];
    if (!item) return;
    const slot = this.nextAvailableSlot(s.tanks);

    this.ctx.dialog.showConfirm({
      title: '购买观赏鱼缸确认',
      body: [
        `型号：${localizeKey(item.id)}（将置于 #${slot} 缸位）`,
        `水域与容量：${WATER_TEXT[item.waterType]} · ${item.spaceUnits} 空间 · 单鱼承重上限 ${item.maxWeightG}g`,
        `价格：${item.priceGold} 金币（当前持有 ${s.player?.gold ?? '0'} 金币）`,
        `当前解锁资格：${item.eligible ? '满足条件' : '未满足条件（后端将按正式资格核验）'}`,
        '',
        '说明：鱼缸用于展示捕获的鱼获，不产生挂机金币或经验加成。',
      ].join('\n'),
      confirmLabel: `确认购买 (${item.priceGold}金)`,
      onConfirm: () => {
        void this.ctx.controller.dispatchCommand({ type: 'BUY_TANK', typeId: item.id, slot });
      },
    });
  }

  private promptUpgradeSelectedTank(): void {
    const s = this.lastState;
    const activeTank = s?.tanks[this.selectedTankIdx] ?? s?.tanks[0];
    const target = s?.tankCatalog[this.selectedCatalogIdx];
    if (!s || !s.canDispatchBusinessCommands || !activeTank || !target) return;

    this.ctx.dialog.showConfirm({
      title: '升级鱼缸确认',
      body: [
        `目标缸位：#${activeTank.slot} 槽位（当前 ${localizeKey(activeTank.typeId)}）`,
        `升级目标：${localizeKey(target.id)}`,
        `新容量与承重：${WATER_TEXT[target.waterType]} · ${target.spaceUnits} 空间 · 单鱼上限 ${target.maxWeightG}g`,
        `费用：${target.priceGold} 金币（当前持有 ${s.player?.gold ?? '0'} 金币）`,
      ].join('\n'),
      confirmLabel: `确认升级 (${target.priceGold}金)`,
      onConfirm: () => {
        void this.ctx.controller.dispatchCommand({
          type: 'UPGRADE_TANK',
          tankId: activeTank.id,
          typeId: target.id,
        });
      },
    });
  }

  private moveWarehouseFishToSelectedTank(): void {
    const s = this.lastState;
    const activeTank = s?.tanks[this.selectedTankIdx] ?? s?.tanks[0];
    if (!s || !s.canDispatchBusinessCommands || !activeTank) return;
    const page = this.ctx.controller.queryFish({ limit: 1, sort: 'TIME_DESC', owner: { kind: 'WAREHOUSE' } });
    if (!page.ok || page.data.items.length === 0) {
      this.ctx.dialog.showInfo('鱼护暂无可放入鱼获', '请先捕获鱼获或从「鱼护」页面挑选指定鱼获放入鱼缸。');
      return;
    }
    void this.ctx.controller.dispatchCommand({
      type: 'MOVE_FISH',
      fishId: page.data.items[0].id,
      destination: { kind: 'TANK', tankId: activeTank.id },
    });
  }

  private moveSelectedTankFishToWarehouse(): void {
    const s = this.lastState;
    if (!s || !s.canDispatchBusinessCommands) return;
    const fish = this.fishCards[this.selectedTankFishIdx]?.boundFish ?? this.activeTankFish[0];
    if (!fish) return;
    void this.ctx.controller.dispatchCommand({
      type: 'MOVE_FISH',
      fishId: fish.id,
      destination: { kind: 'WAREHOUSE' },
    });
  }

  private queryActiveTankFish(tankId: Id): readonly PublicFish[] {
    const out: PublicFish[] = [];
    let cursor: Id | undefined = undefined;
    for (let guard = 0; guard < 5; guard += 1) {
      const res = this.ctx.controller.queryFish({
        owner: { kind: 'TANK', tankId },
        limit: 20,
        sort: 'TIME_DESC',
        ...(cursor ? { cursor } : {}),
      });
      if (!res.ok) break;
      out.push(...res.data.items);
      if (!res.data.nextCursor || out.length >= 12) break;
      cursor = res.data.nextCursor;
    }
    return out;
  }

  private stopStageAnimations(): void {
    for (const n of this.stageFishNodes) {
      Tween.stopAllByTarget(n);
    }
  }

  render(s: ShellViewState): void {
    this.lastState = s;
    if (this.selectedCatalogIdx >= s.tankCatalog.length) {
      this.selectedCatalogIdx = 0;
    }
    if (this.selectedTankIdx >= s.tanks.length) {
      this.selectedTankIdx = 0;
    }

    this.stageCard.refreshArt(this.artLoader);
    this.stageBadgeCard.refreshArt(this.artLoader);
    this.stageProgress.refreshArt(this.artLoader, this.ctx.assets.whiteFrame);
    this.catalogCard.refreshArt(this.artLoader);
    this.feedbackCard.refreshArt(this.artLoader);

    const reedFrame = this.artLoader?.getFrame('fg_reeds') ?? null;
    applyHealingSprite(this.reedLeftSprite, reedFrame, this.ctx.assets.whiteFrame, new Color(116, 178, 128, 180), false);
    applyHealingSprite(this.reedRightSprite, reedFrame, this.ctx.assets.whiteFrame, new Color(116, 178, 128, 180), false);
    if (reedFrame) {
      this.reedLeftSprite.color = new Color(255, 255, 255, 225);
      this.reedRightSprite.color = new Color(255, 255, 255, 225);
    }

    // Slot tabs
    for (let i = 0; i < MAX_SLOT_TABS; i += 1) {
      const t = s.tanks[i];
      const btn = this.slotButtons[i];
      if (t) {
        const active = i === this.selectedTankIdx;
        btn.setVariant(true, active ? 'MINT' : 'NEUTRAL', `#${t.slot} ${localizeKey(t.typeId)}`);
      } else {
        btn.setVariant(false, 'DISABLED', `#${i + 1} 未购置`);
      }
    }
    this.slotCounterLabel.string = `已拥有 ${s.tanks.length} 缸`;

    const activeTank = s.tanks[this.selectedTankIdx] ?? null;
    this.activeTankFish = activeTank ? this.queryActiveTankFish(activeTank.id) : [];
    if (this.selectedTankFishIdx >= Math.min(MAX_FISH_CARDS, this.activeTankFish.length)) {
      this.selectedTankFishIdx = 0;
    }

    // Water showcase stage
    this.stopStageAnimations();
    if (!activeTank) {
      this.waterBackdrop.color = new Color(196, 226, 232, 255);
      this.stageTitleLabel.string = '尚未购置观赏鱼缸';
      this.stageNoticeLabel.string = '纯观赏收藏';
      this.stageProgress.setProgress(0);
      this.stageEmptyLabel.node.active = true;
      this.stageEmptyLabel.string = '尚未拥有鱼缸，请在下方浏览图录并购置您的第一座观赏鱼缸';
      for (const n of this.stageFishNodes) n.active = false;
    } else {
      const tankMeta = s.tankCatalog.find((c) => c.id === activeTank.typeId);
      this.waterBackdrop.color =
        tankMeta?.waterType === 'SALT'
          ? new Color(142, 206, 224, 255)
          : tankMeta?.waterType === 'SPECIAL'
            ? new Color(156, 184, 224, 255)
            : HEALING_COLORS.skyPastel.clone();
      const usedBig = BigInt(activeTank.usedSpace);
      const totalBig = BigInt(activeTank.totalSpace);
      const ratio = totalBig > 0n ? Number((usedBig * 1000n) / totalBig) / 1000 : 0;
      this.stageTitleLabel.string = `#${activeTank.slot} ${localizeKey(activeTank.typeId)} · 空间 ${activeTank.usedSpace}/${activeTank.totalSpace}`;
      this.stageNoticeLabel.string = `共 ${activeTank.fishCount} 条 · 纯观赏`;
      this.stageProgress.setProgress(ratio);

      if (this.activeTankFish.length === 0) {
        this.stageEmptyLabel.node.active = true;
        this.stageEmptyLabel.string = '水景清澈待客中 · 可点击「从鱼护移入当前缸」放入观赏鱼获';
        for (const n of this.stageFishNodes) n.active = false;
      } else {
        this.stageEmptyLabel.node.active = false;
        for (let i = 0; i < MAX_STAGE_FISH; i += 1) {
          const fish = this.activeTankFish[i];
          const fNode = this.stageFishNodes[i];
          if (!fish) {
            fNode.active = false;
            continue;
          }
          fNode.active = true;
          const artKey = resolveSpeciesArtKey(fish.speciesId);
          applyHealingSprite(
            this.stageFishSprites[i],
            this.artLoader?.getFrame(artKey) ?? null,
            this.ctx.assets.whiteFrame,
            HEALING_COLORS.mintPrimary,
            false
          );
          this.stageFishLabels[i].string = `${localizeKey(fish.nameKey)} ${fish.weightG}g`;
          const swimX = -180 + i * 120;
          const swimY = i % 2 === 0 ? -4 : 10;
          fNode.setPosition(swimX, swimY, 0);
          tween(fNode)
            .repeatForever(
              tween()
                .to(1.4 + i * 0.25, { position: new Vec3(swimX + (i % 2 === 0 ? 10 : -10), swimY + 7, 0) }, { easing: 'sineInOut' })
                .to(1.4 + i * 0.25, { position: new Vec3(swimX, swimY, 0) }, { easing: 'sineInOut' })
            )
            .start();
        }
      }
    }

    // Bottom 3 specimen detail cards
    for (let i = 0; i < MAX_FISH_CARDS; i += 1) {
      const card = this.fishCards[i];
      const fish = this.activeTankFish[i] ?? null;
      card.boundFish = fish;
      if (!fish) {
        card.root.active = true;
        card.bgCard.refreshArt(this.artLoader, HEALING_COLORS.linenWell);
        applyHealingSprite(
          card.sprite,
          this.artLoader?.getFrame('fish_carp') ?? null,
          this.ctx.assets.whiteFrame,
          new Color(218, 210, 194, 120),
          false
        );
        card.sprite.color = new Color(176, 168, 152, 85);
        card.nameLabel.string = i === 0 && !activeTank ? '需先购缸' : '展示空位';
        card.nameLabel.color = HEALING_COLORS.mutedInk.clone();
        card.metaLabel.string = activeTank ? '可从鱼护移入适配鱼获' : '购置鱼缸后开放展示';
        continue;
      }
      card.root.active = true;
      const isSelected = i === this.selectedTankFishIdx;
      card.bgCard.refreshArt(this.artLoader, isSelected ? HEALING_COLORS.mintTint : null);
      const artKey = resolveSpeciesArtKey(fish.speciesId);
      applyHealingSprite(
        card.sprite,
        this.artLoader?.getFrame(artKey) ?? null,
        this.ctx.assets.whiteFrame,
        HEALING_COLORS.mintPrimary,
        false
      );
      card.nameLabel.string = `${isSelected ? '▶ ' : ''}${localizeKey(fish.nameKey)}`;
      card.nameLabel.color = HEALING_COLORS.espressoInk.clone();
      const colorText = fish.colorId !== 'normal' ? ` · ${localizeKey(fish.colorId)}` : '';
      card.metaLabel.string = `${fish.weightG}g · ${GRADE_TOKENS[fish.grade].label}${colorText}`;
    }

    const canCmd = s.canDispatchBusinessCommands;
    const selected = s.tankCatalog[this.selectedCatalogIdx];
    const canUpgradeActive = Boolean(
      canCmd && activeTank && selected && selected.upgradeFromIds.includes(activeTank.typeId)
    );

    this.btnMoveFirstFishIn.setVariant(Boolean(canCmd && activeTank), 'MINT', '从鱼护移入当前缸');
    this.btnMoveFishOut.setVariant(Boolean(canCmd && activeTank && this.activeTankFish.length > 0), 'NEUTRAL', '移回鱼护');
    this.btnGoExpandSlots.setVariant(true, 'GOLD', '+ 扩充缸位');

    this.btnPrevCatalog.setVariant(s.tankCatalog.length > 1, 'NEUTRAL', '‹ 上一型号');
    this.btnNextCatalog.setVariant(s.tankCatalog.length > 1, 'NEUTRAL', '下一型号 ›');
    this.btnBuyTank.setVariant(
      Boolean(canCmd && selected),
      'MINT',
      selected ? `购买(${selected.priceGold}金)` : '购买鱼缸'
    );
    this.btnUpgradeTank.setVariant(
      canUpgradeActive,
      'GOLD',
      canUpgradeActive && selected ? `升级(${selected.priceGold}金)` : '升级当前缸'
    );

    if (selected) {
      this.catalogTitleLabel.string = `图录选中：${localizeKey(selected.id)}（${WATER_TEXT[selected.waterType]}）`;
    } else {
      this.catalogTitleLabel.string = '鱼缸图录';
    }

    const catLines: string[] = [];
    if (selected) {
      const upgDesc =
        selected.upgradeFromIds.length > 0
          ? `可由 ${selected.upgradeFromIds.map(localizeKey).join(' / ')} 升级`
          : '基础独立型号（可直接购入空缸位）';
      catLines.push(
        `• 空间 ${selected.spaceUnits} 格 | 单鱼承重上限 ${selected.maxWeightG}g | 价格 ${selected.priceGold} 金（${selected.eligible ? '已满足条件' : '未满足条件'}）`,
        `• 升级路线：${upgDesc}`,
        ''
      );
    }
    catLines.push('全型号一览（水域 / 空间 / 上限 / 价格）：');
    for (let i = 0; i < s.tankCatalog.length; i += 1) {
      const c = s.tankCatalog[i];
      const mark = i === this.selectedCatalogIdx ? '▶ ' : '  ';
      catLines.push(
        `${mark}${localizeKey(c.id)} · ${WATER_TEXT[c.waterType]} · ${c.spaceUnits}格 · ≤${c.maxWeightG}g · ${c.priceGold}金 · ${c.eligible ? '可购' : '锁定'}`
      );
    }
    this.catalogBodyLabel.string = catLines.join('\n');

    if (
      s.lastCommand &&
      (s.lastCommand.commandType === 'BUY_TANK' ||
        s.lastCommand.commandType === 'UPGRADE_TANK' ||
        s.lastCommand.commandType === 'MOVE_FISH')
    ) {
      if (s.lastCommand.ok) {
        const opText =
          s.lastCommand.commandType === 'BUY_TANK'
            ? '购买鱼缸成功'
            : s.lastCommand.commandType === 'UPGRADE_TANK'
              ? '升级鱼缸成功'
              : '鱼获移动成功';
        this.feedbackLabel.string = `✓ ${opText}（金币变动 ${s.lastCommand.reply?.goldDelta ?? '0'}）`;
        this.feedbackLabel.color = HEALING_COLORS.mintDeep.clone();
      } else {
        this.feedbackLabel.string = s.lastCommand.errorCode
          ? formatErrorCode(s.lastCommand.errorCode)
          : '水族馆操作未能完成';
        this.feedbackLabel.color = HEALING_COLORS.apricotCoral.clone();
      }
    } else {
      this.feedbackLabel.string = '空间、水域标签与承重校验均由后端裁决；单条鱼也可在「鱼护」挑选移入';
      this.feedbackLabel.color = HEALING_COLORS.mutedInk.clone();
    }
  }

  getSummarySnapshot(): Record<string, unknown> {
    const activeTank = this.lastState?.tanks[this.selectedTankIdx] ?? null;
    const selectedFish = this.fishCards[this.selectedTankFishIdx]?.boundFish ?? null;
    return {
      ownedTankCount: this.lastState?.tanks.length ?? 0,
      catalogCount: this.lastState?.tankCatalog.length ?? 0,
      selectedTypeId: this.lastState?.tankCatalog[this.selectedCatalogIdx]?.id ?? null,
      activeTankId: activeTank?.id ?? null,
      activeTankFishCount: this.activeTankFish.length,
      selectedTankFishId: selectedFish?.id ?? null,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopStageAnimations();
    this.unsubArt?.();
    this.unsubArt = null;
  }
}
