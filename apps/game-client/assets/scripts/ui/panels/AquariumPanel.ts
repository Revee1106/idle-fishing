/**
 * FE-UI-002 B3 Fresh Healing Illustration Aquarium Panel.
 *
 * Strictly bound to official public `tanks()`, `tankCatalog()`, `queryFish(...)`,
 * `BUY_TANK`, `UPGRADE_TANK`, `MOVE_FISH`, and navigation to `'shop'` for `EXPAND_TANK_SLOTS`:
 * - Expressive wooden-frame glass showcase (`aq_v2_tank_fresh/salt/special/empty`) with
 *   pure cosmetic rising bubbles and gentle sine swimming for up to 4 real in-tank fish
 *   (exact 240:156 source ratio, zero stretching, zero ornamental yields or breeding).
 * - Slot tabs (`BtnAqSlot_0..2`) honestly distinguishing built tanks from unexposed slot tier
 *   capacity (`GAP-03`), clickable fish specimen cards (`AqFishCard_0..2`) with lock/shield/
 *   special-color badges, warehouse move-in target preview & cycling, and compact catalog card.
 * - Full B3-03/04 concurrency & stale-target guards: `localCommandInFlight` re-entrancy lock,
 *   captured-target re-validation inside ConfirmDialog `onConfirm`, explicit `selectedTankFishId`
 *   guard refusing silent fallback, and route-leave tween cleanup.
 * - Preserves 100% of FE-UI-001 `C-T01` button names, dialog titles, `AqFeedbackBody`, and
 *   `getSummarySnapshot()` keys.
 */
import {
  Button,
  Color,
  HorizontalTextAlignment,
  Label,
  Node,
  Sprite,
  Tween,
  tween,
  Vec3,
} from 'cc';
import type { Id, PublicFish, TankView } from '@idle-fishing/contracts';
import { formatErrorCode, GRADE_TEXT, WATER_TEXT } from '../../app/ErrorMessages';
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
  AQ_V2_LAYOUT,
  buildTankSlotSummaryText,
  computeTankSpaceRatio,
  nextAvailableTankSlot,
  resolveSelectedFishGuard,
  resolveTankBackdropArtKey,
  resolveTankWaterIconKey,
  resolveUpgradeEligibility,
} from './aquarium-v2/AquariumV2LayoutSpec';
import {
  createAqV2FishCard,
  createAqV2SlotTab,
  startAqBubbleTweens,
  stopAqBubbleTweens,
  type AqV2FishCardWidgets,
  type AqV2SlotTabHandle,
} from './aquarium-v2/AquariumV2Components';

const MAX_SLOT_TABS = 3;
const MAX_STAGE_FISH = 4;
const MAX_FISH_CARDS = 3;
const MAX_BUBBLES = 5;

export class AquariumPanel implements GamePanel {
  readonly id = 'aquarium' as const;
  readonly node: Node;
  private readonly ctx: PanelHostContext;
  private readonly artLoader: HealingArtLoader | null;

  private readonly slotTabs: AqV2SlotTabHandle[] = [];
  private readonly slotCounterLabel: Label;

  private readonly stageCard: HealingCardHandle;
  private readonly tankBackdropSprite: Sprite;
  private readonly stageHeaderPill: HealingCardHandle;
  private readonly stageTitleLabel: Label;
  private readonly pureNoticeBg: Sprite;
  private readonly pureNoticeLabel: Label;
  private readonly stageProgress: HealingProgressHandle;
  private readonly stageEmptyLabel: Label;
  private readonly bubbleNodes: Node[] = [];
  private readonly bubbleSprites: Sprite[] = [];
  private readonly stageFishNodes: Node[] = [];
  private readonly stageFishSprites: Sprite[] = [];
  private readonly stageFishLabels: Label[] = [];

  private readonly fishCards: AqV2FishCardWidgets[] = [];

  private readonly btnPrevWhFish: HealingButtonHandle;
  private readonly btnMoveFirstFishIn: HealingButtonHandle;
  private readonly btnNextWhFish: HealingButtonHandle;
  private readonly btnMoveFishOut: HealingButtonHandle;
  private readonly btnGoExpandSlots: HealingButtonHandle;

  private readonly catalogCard: HealingCardHandle;
  private readonly catalogWaterIcon: Sprite;
  private readonly catalogTitleLabel: Label;
  private readonly catalogBodyLabel: Label;
  private readonly catalogStatusLabel: Label;

  private readonly btnPrevCatalog: HealingButtonHandle;
  private readonly btnNextCatalog: HealingButtonHandle;
  private readonly btnBuyTank: HealingButtonHandle;
  private readonly btnUpgradeTank: HealingButtonHandle;

  private readonly feedbackCard: HealingCardHandle;
  private readonly feedbackLabel: Label;

  private selectedTankIdx = 0;
  private selectedTankFishIdx = 0;
  private selectedTankFishId: Id | null = null;
  private explicitFishSelection = false;
  private selectedCatalogIdx = 0;
  private whCursorIdx = 0;
  private selectedWarehouseFishId: Id | null = null;
  private warehousePreviewList: readonly PublicFish[] = [];

  private lastState: ShellViewState | null = null;
  private activeTankFish: readonly PublicFish[] = [];
  private localNotice: { readonly text: string; readonly color: Color } | null = null;
  private localCommandInFlight = false;
  private isRouteActive = true;
  private unsubArt: (() => void) | null = null;
  private unsubRouter: (() => void) | null = null;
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
      7,
      4,
      false
    );
    this.node.addChild(col);

    // 1. Watercolor Tank Slot Tabs Row (44 px)
    const { node: slotRow, layout: sr } = createLayoutContainer(
      'AqSlotRow',
      AQ_V2_LAYOUT.contentWidth,
      44,
      'HORIZONTAL',
      7,
      0,
      false
    );
    for (let i = 0; i < MAX_SLOT_TABS; i += 1) {
      const tab = createAqV2SlotTab({
        name: `BtnAqSlot_${i}`,
        text: `#${i + 1} 空位`,
        width: 162,
        height: 42,
        assets: ctx.assets,
        artLoader: this.artLoader,
        onClick: () => {
          this.selectedTankIdx = i;
          this.selectedTankFishIdx = 0;
          this.selectedTankFishId = null;
          this.explicitFishSelection = false;
          this.localNotice = null;
          if (this.lastState) this.render(this.lastState);
        },
      });
      this.slotTabs.push(tab);
      slotRow.addChild(tab.node);
    }
    const { node: slotCountNode, label: slotCountLbl } = createLabel('AqSlotCounter', '已建 0 缸', {
      fontSize: 13,
      width: 168,
      height: 30,
      hAlign: HorizontalTextAlignment.RIGHT,
      color: HEALING_COLORS.mutedInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    this.slotCounterLabel = slotCountLbl;
    slotRow.addChild(slotCountNode);
    col.addChild(slotRow);

    // 2. Hero Wooden-Frame Glass Aquarium Stage (318 px)
    this.stageCard = createHealingCard(
      'AquariumOwnedCard',
      AQ_V2_LAYOUT.contentWidth,
      318,
      ctx.assets,
      this.artLoader,
      'CREAM'
    );
    const tankFrameNode = createUiNode('AqTankDiorama', 640, 300);
    tankFrameNode.setPosition(0, -4, 0);
    this.tankBackdropSprite = tankFrameNode.addComponent(Sprite);
    this.tankBackdropSprite.type = Sprite.Type.SIMPLE;
    this.tankBackdropSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    applyHealingSprite(
      this.tankBackdropSprite,
      this.artLoader?.getFrame('aq_v2_tank_empty') ?? null,
      ctx.assets.whiteFrame,
      new Color(208, 232, 236, 255),
      false
    );
    this.stageCard.node.addChild(tankFrameNode);

    // Cosmetic rising bubbles
    for (let i = 0; i < MAX_BUBBLES; i += 1) {
      const bNode = createUiNode(`AqBubble_${i}`, 20, 20);
      const bSp = bNode.addComponent(Sprite);
      bSp.type = Sprite.Type.SIMPLE;
      bSp.sizeMode = Sprite.SizeMode.CUSTOM;
      applyHealingSprite(
        bSp,
        this.artLoader?.getFrame('aq_v2_bubble') ?? null,
        ctx.assets.whiteFrame,
        new Color(255, 255, 255, 160),
        false
      );
      bNode.active = false;
      tankFrameNode.addChild(bNode);
      this.bubbleNodes.push(bNode);
      this.bubbleSprites.push(bSp);
    }

    // Swimming real in-tank fish (up to 4, exact 116x75 aspect ratio)
    for (let i = 0; i < MAX_STAGE_FISH; i += 1) {
      const fNode = createUiNode(`AqSwimFish_${i}`, AQ_V2_LAYOUT.stageFishWidth, AQ_V2_LAYOUT.stageFishHeight);
      const sp = fNode.addComponent(Sprite);
      sp.type = Sprite.Type.SIMPLE;
      sp.sizeMode = Sprite.SizeMode.CUSTOM;
      sp.spriteFrame = ctx.assets.whiteFrame;
      sp.color = HEALING_COLORS.mintPrimary.clone();
      const { node: flNode, label: flLbl } = createLabel(`AqSwimName_${i}`, '', {
        fontSize: 12,
        width: 126,
        height: 18,
        hAlign: HorizontalTextAlignment.CENTER,
        color: new Color(255, 252, 245, 255),
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      // Subtle pill backing behind fish label so it stays crisp over bright & dark tanks
      const lblBg = createPanel(`AqSwimPill_${i}`, 128, 20, new Color(52, 42, 34, 150), ctx.assets.whiteFrame);
      lblBg.setPosition(0, -44, 0);
      lblBg.addChild(flNode);
      fNode.addChild(lblBg);
      fNode.active = false;
      tankFrameNode.addChild(fNode);
      this.stageFishNodes.push(fNode);
      this.stageFishSprites.push(sp);
      this.stageFishLabels.push(flLbl);
    }

    // Frosted stage overlay header inside top rim of glass tank
    this.stageHeaderPill = createHealingCard('AqStageHeader', 456, 36, ctx.assets, this.artLoader, 'PILL');
    this.stageHeaderPill.node.setPosition(-82, 114, 0);
    const { node: stTitleNode, label: stTitleLbl } = createLabel('AqStageTitle', '尚未购置观赏鱼缸', {
      fontSize: 15,
      width: 432,
      height: 26,
      hAlign: HorizontalTextAlignment.LEFT,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    this.stageTitleLabel = stTitleLbl;
    this.stageHeaderPill.node.addChild(stTitleNode);
    tankFrameNode.addChild(this.stageHeaderPill.node);

    // Pure ornamental honey-gold pill (top-right inside tank rim)
    const pureNode = createPanel('AqPureNoticePill', 142, 32, new Color(254, 239, 200, 245), ctx.assets.whiteFrame);
    pureNode.setPosition(230, 114, 0);
    this.pureNoticeBg = pureNode.getComponent(Sprite)!;
    applyHealingSprite(
      this.pureNoticeBg,
      this.artLoader?.getFrame('aq_v2_pure_pill') ?? null,
      ctx.assets.whiteFrame,
      new Color(254, 239, 200, 245),
      true
    );
    const { node: stNoticeNode, label: stNoticeLbl } = createLabel('AqPureNotice', '纯观赏收藏', {
      fontSize: 13,
      width: 130,
      height: 22,
      hAlign: HorizontalTextAlignment.CENTER,
      color: new Color(138, 92, 22, 255),
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    this.pureNoticeLabel = stNoticeLbl;
    pureNode.addChild(stNoticeNode);
    tankFrameNode.addChild(pureNode);

    // Compact space progress bar under header
    this.stageProgress = createHealingProgressBar('AqSpaceBar', 580, 10, ctx.assets, this.artLoader);
    this.stageProgress.root.setPosition(0, 86, 0);
    tankFrameNode.addChild(this.stageProgress.root);

    // Centered empty tank / no-tank prompt with soft cream backing
    const { node: emptyNode, label: emptyLbl } = createLabel(
      'AqStageEmpty',
      '尚未拥有鱼缸，请在下方浏览图录并购置您的第一座观赏鱼缸',
      {
        fontSize: 16,
        lineHeight: 22,
        width: 520,
        height: 48,
        hAlign: HorizontalTextAlignment.CENTER,
        color: HEALING_COLORS.espressoInk,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      }
    );
    emptyNode.setPosition(0, -4, 0);
    this.stageEmptyLabel = emptyLbl;
    tankFrameNode.addChild(emptyNode);

    col.addChild(this.stageCard.node);

    // 3. Three Illustrated Tank Specimen Cards Row (132 px)
    const { node: fishRow, layout: fr } = createLayoutContainer(
      'AqTankFishRow',
      AQ_V2_LAYOUT.contentWidth,
      AQ_V2_LAYOUT.cardHeight,
      'HORIZONTAL',
      11,
      0,
      false
    );
    for (let i = 0; i < MAX_FISH_CARDS; i += 1) {
      const card = createAqV2FishCard({
        index: i,
        assets: ctx.assets,
        artLoader: this.artLoader,
        onSelect: (idx) => {
          const bound = this.fishCards[idx]?.boundFish ?? null;
          if (!bound) return;
          this.selectedTankFishIdx = idx;
          this.selectedTankFishId = bound.id;
          this.explicitFishSelection = true;
          this.localNotice = null;
          if (this.lastState) this.render(this.lastState);
        },
      });
      this.fishCards.push(card);
      fishRow.addChild(card.root);
    }
    col.addChild(fishRow);

    // 4. Move-In / Move-Out / Expand Slots Actions Row (44 px)
    const { node: moveRow, layout: mr } = createLayoutContainer(
      'AqRow2',
      AQ_V2_LAYOUT.contentWidth,
      44,
      'HORIZONTAL',
      6,
      0,
      false
    );
    this.btnPrevWhFish = createHealingButton(
      'BtnAqPrevWhFish',
      '‹',
      38,
      42,
      'NEUTRAL',
      ctx.assets,
      () => this.stepWarehouseTarget(-1),
      18,
      this.artLoader
    );
    this.btnMoveFirstFishIn = createHealingButton(
      'BtnMoveWarehouseFishToTank',
      '从鱼护移入当前缸',
      250,
      42,
      'MINT',
      ctx.assets,
      () => this.moveWarehouseFishToSelectedTank(),
      15,
      this.artLoader
    );
    this.btnNextWhFish = createHealingButton(
      'BtnAqNextWhFish',
      '›',
      38,
      42,
      'NEUTRAL',
      ctx.assets,
      () => this.stepWarehouseTarget(1),
      18,
      this.artLoader
    );
    this.btnMoveFishOut = createHealingButton(
      'BtnMoveTankFishOut',
      '移回鱼护',
      152,
      42,
      'NEUTRAL',
      ctx.assets,
      () => this.moveSelectedTankFishToWarehouse(),
      15,
      this.artLoader
    );
    this.btnGoExpandSlots = createHealingButton(
      'BtnAqGoExpandSlots',
      '+ 扩充缸位',
      174,
      42,
      'GOLD',
      ctx.assets,
      () => this.ctx.router.navigate('shop'),
      15,
      this.artLoader
    );
    moveRow.addChild(this.btnPrevWhFish.node);
    moveRow.addChild(this.btnMoveFirstFishIn.node);
    moveRow.addChild(this.btnNextWhFish.node);
    moveRow.addChild(this.btnMoveFishOut.node);
    moveRow.addChild(this.btnGoExpandSlots.node);
    col.addChild(moveRow);

    // 5. Compact Tank Catalog & Upgrade Card (174 px)
    this.catalogCard = createHealingCard(
      'AquariumCatalogCard',
      AQ_V2_LAYOUT.contentWidth,
      AQ_V2_LAYOUT.catalogCardHeight,
      ctx.assets,
      this.artLoader,
      'CREAM'
    );
    const catIconNode = createUiNode('AqCatWaterIcon', 34, 34);
    catIconNode.setPosition(-308, 62, 0);
    this.catalogWaterIcon = catIconNode.addComponent(Sprite);
    this.catalogWaterIcon.type = Sprite.Type.SIMPLE;
    this.catalogWaterIcon.sizeMode = Sprite.SizeMode.CUSTOM;
    applyHealingSprite(
      this.catalogWaterIcon,
      this.artLoader?.getFrame('aq_v2_icon_water_fresh') ?? null,
      ctx.assets.whiteFrame,
      HEALING_COLORS.skyPastel,
      false
    );
    this.catalogCard.node.addChild(catIconNode);

    const { node: catTNode, label: catTLbl } = createLabel('AquariumCatalogCard_Title', '鱼缸图录与升级', {
      fontSize: 18,
      width: 400,
      height: 28,
      color: HEALING_COLORS.mintDeep,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    catTNode.setPosition(-82, 62, 0);
    this.catalogTitleLabel = catTLbl;
    this.catalogCard.node.addChild(catTNode);

    const { node: catSNode, label: catSLbl } = createLabel('AquariumCatalogCard_Status', '', {
      fontSize: 14,
      width: 204,
      height: 24,
      hAlign: HorizontalTextAlignment.RIGHT,
      color: HEALING_COLORS.mutedInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    catSNode.setPosition(222, 62, 0);
    this.catalogStatusLabel = catSLbl;
    this.catalogCard.node.addChild(catSNode);

    const { node: catBNode, label: catBLbl } = createLabel('AquariumCatalogCard_Body', '', {
      fontSize: 15,
      lineHeight: 22,
      width: 636,
      height: 118,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    catBLbl.verticalAlign = Label.VerticalAlign.TOP;
    catBNode.setPosition(0, -18, 0);
    this.catalogBodyLabel = catBLbl;
    this.catalogCard.node.addChild(catBNode);
    col.addChild(this.catalogCard.node);

    // 6. Catalog Browse, Buy & Upgrade Buttons Row (44 px)
    const { node: catActRow, layout: cr } = createLayoutContainer(
      'AqRow1',
      AQ_V2_LAYOUT.contentWidth,
      44,
      'HORIZONTAL',
      8,
      0,
      false
    );
    this.btnPrevCatalog = createHealingButton(
      'BtnPrevTankCat',
      '‹ 上一型号',
      146,
      42,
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
      42,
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
      42,
      'MINT',
      ctx.assets,
      () => this.promptBuySelectedTank(),
      15,
      this.artLoader
    );
    this.btnUpgradeTank = createHealingButton(
      'BtnUpgradeTank',
      '升级当前缸',
      176,
      42,
      'GOLD',
      ctx.assets,
      () => this.promptUpgradeSelectedTank(),
      15,
      this.artLoader
    );
    catActRow.addChild(this.btnPrevCatalog.node);
    catActRow.addChild(this.btnNextCatalog.node);
    catActRow.addChild(this.btnBuyTank.node);
    catActRow.addChild(this.btnUpgradeTank.node);
    col.addChild(catActRow);

    // 7. Honest Feedback Pill (46 px)
    this.feedbackCard = createHealingCard('AqFeedbackCard', AQ_V2_LAYOUT.contentWidth, 46, ctx.assets, this.artLoader, 'PILL');
    const { node: fbNode, label: fbLbl } = createLabel('AqFeedbackBody', '', {
      fontSize: 15,
      width: 636,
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

    if (typeof this.ctx.router?.subscribe === 'function') {
      this.unsubRouter = this.ctx.router.subscribe((ev) => {
        if (this.disposed) return;
        const activeNow = ev.to === 'aquarium';
        if (activeNow === this.isRouteActive) return;
        this.isRouteActive = activeNow;
        if (!activeNow) {
          this.stopStageAnimations();
          this.localNotice = null;
        } else {
          const latest = this.ctx.controller.getState?.() ?? this.lastState;
          if (latest) this.render(latest);
        }
      });
    }
  }

  private stepCatalog(delta: number): void {
    const s = this.lastState;
    if (!s || s.tankCatalog.length === 0) return;
    this.selectedCatalogIdx = (this.selectedCatalogIdx + delta + s.tankCatalog.length) % s.tankCatalog.length;
    this.localNotice = null;
    this.render(s);
  }

  private stepWarehouseTarget(delta: number): void {
    const s = this.lastState;
    if (!s || this.warehousePreviewList.length === 0) return;
    this.whCursorIdx =
      (this.whCursorIdx + delta + this.warehousePreviewList.length) % this.warehousePreviewList.length;
    this.selectedWarehouseFishId = this.warehousePreviewList[this.whCursorIdx]?.id ?? null;
    this.localNotice = null;
    this.render(s);
  }

  private syncAfterCommandSettled(): void {
    if (this.disposed) return;
    if (!this.isRouteActive || !this.node.active) return;
    const latest = this.ctx.controller.getState?.() ?? this.lastState;
    if (latest) {
      this.render(latest);
    }
  }

  private runGuardedCommand(cmd: Parameters<PanelHostContext['controller']['dispatchCommand']>[0]): void {
    if (this.disposed || this.localCommandInFlight) return;
    const live = this.ctx.controller.getState?.() ?? this.lastState;
    if (!live || !live.canDispatchBusinessCommands || live.commandInFlight) return;

    this.localCommandInFlight = true;
    this.localNotice = null;
    let p: Promise<unknown> | void;
    try {
      p = this.ctx.controller.dispatchCommand(cmd);
    } catch (err) {
      this.localCommandInFlight = false;
      this.syncAfterCommandSettled();
      throw err;
    }
    if (p && typeof (p as Promise<unknown>).finally === 'function') {
      void (p as Promise<unknown>).finally(() => {
        this.localCommandInFlight = false;
        this.syncAfterCommandSettled();
      });
    } else {
      this.localCommandInFlight = false;
      this.syncAfterCommandSettled();
    }
  }

  private promptBuySelectedTank(): void {
    const s = this.lastState;
    if (!s || !s.canDispatchBusinessCommands || this.localCommandInFlight) return;
    const item = s.tankCatalog[this.selectedCatalogIdx];
    if (!item) return;

    // Capture exact target at prompt open time so mid-confirm switches cannot buy the wrong tank/slot
    const capturedTypeId = item.id;
    const capturedSlot = nextAvailableTankSlot(s.tanks);

    this.ctx.dialog.showConfirm({
      title: '购买观赏鱼缸确认',
      body: [
        `型号：${localizeKey(capturedTypeId)}（将置于 #${capturedSlot} 缸位）`,
        `水域与容量：${WATER_TEXT[item.waterType]} · ${item.spaceUnits} 空间 · 单鱼承重上限 ${item.maxWeightG}g`,
        `价格：${item.priceGold} 金币（当前持有 ${s.player?.gold ?? '0'} 金币）`,
        `当前解锁资格：${item.eligible ? '满足条件' : '未满足条件（后端将按正式资格核验）'}`,
        '',
        '说明：鱼缸用于纯观赏展示捕获的鱼获，不产生金币、经验或繁殖加成。',
      ].join('\n'),
      confirmLabel: `确认购买 (${item.priceGold}金)`,
      onConfirm: () => {
        const live = this.lastState;
        if (this.disposed || !live || !live.canDispatchBusinessCommands || this.localCommandInFlight) return;
        const stillInCatalog = live.tankCatalog.find((c) => c.id === capturedTypeId);
        if (!stillInCatalog) {
          this.setLocalNotice('目标鱼缸型号已变动，请重新确认', HEALING_COLORS.apricotCoral);
          return;
        }
        this.runGuardedCommand({ type: 'BUY_TANK', typeId: capturedTypeId, slot: capturedSlot });
      },
    });
  }

  private promptUpgradeSelectedTank(): void {
    const s = this.lastState;
    const activeTank = s?.tanks[this.selectedTankIdx] ?? s?.tanks[0];
    const target = s?.tankCatalog[this.selectedCatalogIdx];
    if (!s || !s.canDispatchBusinessCommands || !activeTank || !target || this.localCommandInFlight) return;

    // Capture exact tank & target lineage at prompt open time
    const capturedTankId = activeTank.id;
    const capturedTankSlot = activeTank.slot;
    const capturedFromTypeId = activeTank.typeId;
    const capturedTargetTypeId = target.id;

    this.ctx.dialog.showConfirm({
      title: '升级鱼缸确认',
      body: [
        `目标缸位：#${capturedTankSlot} 槽位（当前 ${localizeKey(capturedFromTypeId)}）`,
        `升级目标：${localizeKey(capturedTargetTypeId)}`,
        `新容量与承重：${WATER_TEXT[target.waterType]} · ${target.spaceUnits} 空间 · 单鱼上限 ${target.maxWeightG}g`,
        `费用：${target.priceGold} 金币（当前持有 ${s.player?.gold ?? '0'} 金币）`,
        '',
        '升级后原有在缸鱼获会保留在当前鱼缸内。',
      ].join('\n'),
      confirmLabel: `确认升级 (${target.priceGold}金)`,
      onConfirm: () => {
        const live = this.lastState;
        if (this.disposed || !live || !live.canDispatchBusinessCommands || this.localCommandInFlight) return;
        const liveTank = live.tanks.find((t) => t.id === capturedTankId);
        if (!liveTank || liveTank.typeId !== capturedFromTypeId) {
          this.setLocalNotice('当前鱼缸状态已变更，升级已取消，请重新选择', HEALING_COLORS.apricotCoral);
          return;
        }
        this.runGuardedCommand({
          type: 'UPGRADE_TANK',
          tankId: capturedTankId,
          typeId: capturedTargetTypeId,
        });
      },
    });
  }

  private moveWarehouseFishToSelectedTank(): void {
    const s = this.lastState;
    const activeTank = s?.tanks[this.selectedTankIdx] ?? null;
    if (!s || !s.canDispatchBusinessCommands || !activeTank || this.localCommandInFlight) return;

    const liveWh = this.queryWarehousePreview();
    if (liveWh.length === 0) {
      this.ctx.dialog.showInfo('鱼护暂无可放入鱼获', '请先捕获鱼获或从「鱼护」页面挑选指定鱼获放入鱼缸。');
      return;
    }

    // Refuse silent fallback if player cycled to a specific fish that disappeared before clicking move
    let targetFish: PublicFish | undefined;
    if (this.selectedWarehouseFishId) {
      targetFish = liveWh.find((f) => f.id === this.selectedWarehouseFishId);
      if (!targetFish) {
        this.selectedWarehouseFishId = liveWh[0].id;
        this.whCursorIdx = 0;
        this.setLocalNotice('原待移入鱼获已不在鱼护中，已刷新目标，请确认后再移入', HEALING_COLORS.apricotCoral);
        return;
      }
    } else {
      targetFish = liveWh[0];
    }

    this.runGuardedCommand({
      type: 'MOVE_FISH',
      fishId: targetFish.id,
      destination: { kind: 'TANK', tankId: activeTank.id },
    });
  }

  private moveSelectedTankFishToWarehouse(): void {
    const s = this.lastState;
    if (!s || !s.canDispatchBusinessCommands || this.localCommandInFlight) return;
    const activeTank = s.tanks[this.selectedTankIdx] ?? null;
    if (!activeTank) return;

    const liveTankFish = this.queryActiveTankFish(activeTank.id);
    const guard = resolveSelectedFishGuard(liveTankFish, this.selectedTankFishId, this.explicitFishSelection);
    if (guard.stale) {
      this.selectedTankFishId = null;
      this.explicitFishSelection = false;
      this.selectedTankFishIdx = 0;
      this.setLocalNotice('原选中鱼获已不在当前鱼缸内，已取消移回，请重新点选', HEALING_COLORS.apricotCoral);
      return;
    }
    if (!guard.fish) return;

    this.runGuardedCommand({
      type: 'MOVE_FISH',
      fishId: guard.fish.id,
      destination: { kind: 'WAREHOUSE' },
    });
  }

  private setLocalNotice(text: string, color: Color): void {
    this.localNotice = { text, color: color.clone() };
    this.feedbackLabel.string = text;
    this.feedbackLabel.color = color.clone();
  }

  private queryWarehousePreview(): readonly PublicFish[] {
    const res = this.ctx.controller.queryFish({
      limit: 20,
      sort: 'TIME_DESC',
      owner: { kind: 'WAREHOUSE' },
    });
    if (!res.ok) return [];
    return res.data.items;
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
    stopAqBubbleTweens(this.bubbleNodes);
  }

  render(s: ShellViewState): void {
    this.lastState = s;
    if (this.selectedCatalogIdx >= s.tankCatalog.length) {
      this.selectedCatalogIdx = 0;
    }
    if (this.selectedTankIdx >= s.tanks.length) {
      this.selectedTankIdx = 0;
      this.selectedTankFishIdx = 0;
      this.selectedTankFishId = null;
      this.explicitFishSelection = false;
    }

    this.stageCard.refreshArt(this.artLoader);
    this.stageHeaderPill.refreshArt(this.artLoader);
    this.stageProgress.refreshArt(this.artLoader, this.ctx.assets.whiteFrame);
    this.catalogCard.refreshArt(this.artLoader);
    this.feedbackCard.refreshArt(this.artLoader);
    applyHealingSprite(
      this.pureNoticeBg,
      this.artLoader?.getFrame('aq_v2_pure_pill') ?? null,
      this.ctx.assets.whiteFrame,
      new Color(254, 239, 200, 245),
      true
    );

    // Slot tabs & honest built-vs-slot summary (never fabricates unexposed slotTierId count)
    for (let i = 0; i < MAX_SLOT_TABS; i += 1) {
      const t = s.tanks[i];
      const tab = this.slotTabs[i];
      if (t) {
        const meta = s.tankCatalog.find((c) => c.id === t.typeId);
        const active = i === this.selectedTankIdx;
        tab.setState(
          active ? 'ACTIVE' : 'IDLE',
          true,
          `#${t.slot} ${localizeKey(t.typeId)}`,
          resolveTankWaterIconKey(meta?.waterType),
          this.artLoader,
          this.ctx.assets.whiteFrame
        );
      } else {
        tab.setState(
          'DASHED',
          false,
          `#${i + 1} 未购置`,
          null,
          this.artLoader,
          this.ctx.assets.whiteFrame
        );
      }
    }
    const lastSlotRejected = Boolean(
      s.lastCommand && !s.lastCommand.ok && s.lastCommand.errorCode === 'NO_TANK_SLOT'
    );
    this.slotCounterLabel.string = buildTankSlotSummaryText(s.tanks, lastSlotRejected);

    const activeTank: TankView | null = s.tanks[this.selectedTankIdx] ?? null;
    this.activeTankFish = activeTank ? this.queryActiveTankFish(activeTank.id) : [];

    // Reconcile explicit fish selection without silent substitution
    const fishGuard = resolveSelectedFishGuard(
      this.activeTankFish,
      this.selectedTankFishId,
      this.explicitFishSelection
    );
    const highlightedFish = fishGuard.fish;
    if (highlightedFish) {
      const cardIdx = this.activeTankFish.findIndex((f) => f.id === highlightedFish.id);
      this.selectedTankFishIdx = cardIdx >= 0 && cardIdx < MAX_FISH_CARDS ? cardIdx : 0;
      if (!this.explicitFishSelection) {
        this.selectedTankFishId = highlightedFish.id;
      }
    } else if (!this.explicitFishSelection) {
      this.selectedTankFishIdx = 0;
      this.selectedTankFishId = null;
    }

    // Warehouse target preview
    this.warehousePreviewList = this.queryWarehousePreview();
    if (this.warehousePreviewList.length === 0) {
      this.whCursorIdx = 0;
      this.selectedWarehouseFishId = null;
    } else {
      const idx = this.selectedWarehouseFishId
        ? this.warehousePreviewList.findIndex((f) => f.id === this.selectedWarehouseFishId)
        : -1;
      if (idx >= 0) {
        this.whCursorIdx = idx;
      } else {
        this.whCursorIdx = 0;
        this.selectedWarehouseFishId = this.warehousePreviewList[0].id;
      }
    }

    // Tank diorama stage
    this.stopStageAnimations();
    const tankMeta = activeTank ? s.tankCatalog.find((c) => c.id === activeTank.typeId) : undefined;
    const backdropKey = resolveTankBackdropArtKey(activeTank ? tankMeta?.waterType : null);
    applyHealingSprite(
      this.tankBackdropSprite,
      this.artLoader?.getFrame(backdropKey) ?? null,
      this.ctx.assets.whiteFrame,
      activeTank ? HEALING_COLORS.skyPastel : new Color(214, 228, 232, 255),
      false
    );
    this.tankBackdropSprite.color = Color.WHITE.clone();

    const bubbleFrame = this.artLoader?.getFrame('aq_v2_bubble') ?? null;
    for (let i = 0; i < this.bubbleNodes.length; i += 1) {
      this.bubbleNodes[i].active = Boolean(activeTank && bubbleFrame);
      if (bubbleFrame) {
        this.bubbleSprites[i].spriteFrame = bubbleFrame;
        this.bubbleSprites[i].color = new Color(255, 255, 255, 195);
      }
    }
    if (activeTank && bubbleFrame && this.isRouteActive && !this.disposed) {
      startAqBubbleTweens(this.bubbleNodes);
    }

    if (!activeTank) {
      this.stageTitleLabel.string = '尚未购置观赏鱼缸';
      this.pureNoticeLabel.string = '纯观赏收藏';
      this.stageProgress.setProgress(0);
      this.stageEmptyLabel.node.active = true;
      this.stageEmptyLabel.string = '尚未拥有鱼缸，请在下方浏览图录并购置您的第一座观赏鱼缸';
      for (const n of this.stageFishNodes) n.active = false;
    } else {
      const wText = tankMeta ? WATER_TEXT[tankMeta.waterType] : '观赏';
      const wLimit = tankMeta ? ` · ≤${tankMeta.maxWeightG}g` : '';
      this.stageTitleLabel.string = `#${activeTank.slot} ${localizeKey(activeTank.typeId)} · ${wText} · ${activeTank.usedSpace}/${activeTank.totalSpace}${wLimit}`;
      this.pureNoticeLabel.string = `共${activeTank.fishCount}条 · 纯观赏`;
      this.stageProgress.setProgress(computeTankSpaceRatio(activeTank.usedSpace, activeTank.totalSpace));

      if (this.activeTankFish.length === 0) {
        this.stageEmptyLabel.node.active = true;
        this.stageEmptyLabel.string = '水景清澈待客中 · 点击下方「移入」放入心仪鱼获';
        for (const n of this.stageFishNodes) n.active = false;
      } else {
        this.stageEmptyLabel.node.active = false;
        const swimCoords: readonly [number, number][] = [
          [-168, -6],
          [116, 16],
          [-26, -38],
          [156, -42],
        ];
        for (let i = 0; i < MAX_STAGE_FISH; i += 1) {
          const fish = this.activeTankFish[i];
          const fNode = this.stageFishNodes[i];
          if (!fish) {
            fNode.active = false;
            continue;
          }
          fNode.active = true;
          const artKey = resolveSpeciesArtKey(fish.speciesId);
          const fSp = this.stageFishSprites[i];
          applyHealingSprite(
            fSp,
            this.artLoader?.getFrame(artKey) ?? null,
            this.ctx.assets.whiteFrame,
            HEALING_COLORS.mintPrimary,
            false
          );
          fSp.color = Color.WHITE.clone();
          // Face fish gently toward center
          const dirX = i % 2 === 0 ? -1 : 1;
          fNode.setScale(dirX, 1, 1);
          const lblNode = fNode.children[0];
          if (lblNode) lblNode.setScale(dirX, 1, 1);
          const colorSuffix = fish.colorId !== 'normal' ? `✦` : '';
          this.stageFishLabels[i].string = `${colorSuffix}${localizeKey(fish.nameKey)} ${fish.weightG}g`;

          const [sx, sy] = swimCoords[i];
          fNode.setPosition(sx, sy, 0);
          if (this.isRouteActive && !this.disposed) {
            tween(fNode)
              .repeatForever(
                tween()
                  .to(
                    1.9 + i * 0.3,
                    { position: new Vec3(sx + (i % 2 === 0 ? 16 : -16), sy + 8, 0) },
                    { easing: 'sineInOut' }
                  )
                  .to(1.9 + i * 0.3, { position: new Vec3(sx, sy, 0) }, { easing: 'sineInOut' })
              )
              .start();
          }
        }
      }
    }

    // 3 illustrated specimen detail cards
    for (let i = 0; i < MAX_FISH_CARDS; i += 1) {
      const fish = this.activeTankFish[i] ?? null;
      const isSelected = Boolean(fish && highlightedFish && fish.id === highlightedFish.id);
      const artKey = fish ? resolveSpeciesArtKey(fish.speciesId) : 'fish_carp';
      this.fishCards[i].applyFish(
        fish,
        isSelected,
        Boolean(activeTank),
        i === 0,
        artKey,
        this.artLoader,
        this.ctx.assets.whiteFrame
      );
    }

    // Movement buttons
    const canCmd = s.canDispatchBusinessCommands && !this.localCommandInFlight;
    const targetWhFish = this.warehousePreviewList[this.whCursorIdx] ?? null;
    const whBtnText = targetWhFish
      ? `移入:${localizeKey(targetWhFish.nameKey)} ${targetWhFish.weightG}g`
      : '从鱼护移入当前缸';

    this.btnPrevWhFish.setVariant(this.warehousePreviewList.length > 1, 'NEUTRAL', '‹');
    this.btnNextWhFish.setVariant(this.warehousePreviewList.length > 1, 'NEUTRAL', '›');
    this.btnMoveFirstFishIn.setVariant(Boolean(canCmd && activeTank), 'MINT', whBtnText);
    this.btnMoveFishOut.setVariant(Boolean(canCmd && activeTank && (highlightedFish || fishGuard.stale)), 'NEUTRAL', '移回鱼护');
    this.btnGoExpandSlots.setVariant(true, 'GOLD', '+ 扩充缸位');

    // Catalog & upgrade section
    const selected = s.tankCatalog[this.selectedCatalogIdx];
    const upgEval = resolveUpgradeEligibility(activeTank, selected, canCmd);
    this.btnPrevCatalog.setVariant(s.tankCatalog.length > 1, 'NEUTRAL', '‹ 上一型号');
    this.btnNextCatalog.setVariant(s.tankCatalog.length > 1, 'NEUTRAL', '下一型号 ›');
    this.btnBuyTank.setVariant(
      Boolean(canCmd && selected),
      'MINT',
      selected ? `购买(${selected.priceGold}金)` : '购买鱼缸'
    );
    this.btnUpgradeTank.setVariant(
      upgEval.canAttempt,
      'GOLD',
      upgEval.canAttempt && selected ? `升级(${selected.priceGold}金)` : '升级当前缸'
    );

    if (selected) {
      applyHealingSprite(
        this.catalogWaterIcon,
        this.artLoader?.getFrame(resolveTankWaterIconKey(selected.waterType)) ?? null,
        this.ctx.assets.whiteFrame,
        HEALING_COLORS.skyPastel,
        false
      );
      this.catalogWaterIcon.color = Color.WHITE.clone();
      this.catalogTitleLabel.string = `图录：${localizeKey(selected.id)}（${WATER_TEXT[selected.waterType]}）`;
      this.catalogStatusLabel.string = selected.eligible ? '✓ 满足购置条件' : '暂未满足条件';
      this.catalogStatusLabel.color = (
        selected.eligible ? HEALING_COLORS.mintDeep : HEALING_COLORS.apricotCoral
      ).clone();
    } else {
      this.catalogTitleLabel.string = '鱼缸图录';
      this.catalogStatusLabel.string = '';
    }

    const catLines: string[] = [];
    if (selected) {
      const upgDesc =
        selected.upgradeFromIds.length > 0
          ? `可由 ${selected.upgradeFromIds.map(localizeKey).join(' / ')} 升级`
          : '基础型号（可直接购入空缸位）';
      catLines.push(
        `• 空间 ${selected.spaceUnits} 格 · 单鱼≤${selected.maxWeightG}g · 价格 ${selected.priceGold} 金`,
        `• ${upgDesc}（${upgEval.reasonText}）`
      );
    }
    const overview = s.tankCatalog.map((c, idx) => {
      const mark = idx === this.selectedCatalogIdx ? '▶' : '·';
      return `${mark}${localizeKey(c.id)}(${WATER_TEXT[c.waterType]}/${c.spaceUnits}格/${c.priceGold}金)`;
    });
    if (overview.length > 0) {
      catLines.push(`全部型号：${overview.join('  ')}`);
    }
    this.catalogBodyLabel.string = catLines.join('\n');

    // Feedback bar priority: local guard notice > last command result > helpful guidance
    if (this.localNotice) {
      this.feedbackLabel.string = this.localNotice.text;
      this.feedbackLabel.color = this.localNotice.color.clone();
      return;
    }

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
              ? '升级鱼缸成功（原鱼保留）'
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
      this.feedbackLabel.string = '纯观赏收藏无产出；水域/空间/承重由规则校验，单条鱼也可在「鱼护」移入';
      this.feedbackLabel.color = HEALING_COLORS.mutedInk.clone();
    }
  }

  getSummarySnapshot(): Record<string, unknown> {
    const activeTank = this.lastState?.tanks[this.selectedTankIdx] ?? null;
    const guard = resolveSelectedFishGuard(
      this.activeTankFish,
      this.selectedTankFishId,
      this.explicitFishSelection
    );
    return {
      ownedTankCount: this.lastState?.tanks.length ?? 0,
      catalogCount: this.lastState?.tankCatalog.length ?? 0,
      selectedTypeId: this.lastState?.tankCatalog[this.selectedCatalogIdx]?.id ?? null,
      activeTankId: activeTank?.id ?? null,
      activeTankFishCount: this.activeTankFish.length,
      selectedTankFishId: guard.fish?.id ?? null,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopStageAnimations();
    this.unsubArt?.();
    this.unsubArt = null;
    this.unsubRouter?.();
    this.unsubRouter = null;
  }
}
