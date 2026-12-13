/**
 * FE-UI-001 Fresh Healing Illustration Gear, Spot & Region Prep Panel (Checkpoint B).
 *
 * Uses strictly official `regions()`, `inventory()`, `equipmentCatalog()`, and
 * `admission(selection)` projections:
 * - Visual region & water-depth preview matching approved UI-001 design (`07-gear-spot-prep`)
 * - Authentic unlock status & live backend admission check without client rule duplication
 * - Never auto-substitutes an illegal target; submits `CHANGE_SELECTION`,
 *   `CHANGE_REGION`, `UNLOCK_REGION`, or `RESTORE_PREFERRED_BAIT`.
 * - Preserves `BtnCycleRod`, `BtnCycleLine`, `BtnCycleBait`, `BtnCycleRegion`,
 *   `BtnCyclePos`, `BtnApplySelection`, `BtnUnlockRegion`, `BtnGearRestoreBait`,
 *   and `getSummarySnapshot()` invariants.
 */
import { Color, HorizontalTextAlignment, Label, Node, Sprite } from 'cc';
import type { EquipmentView, Selection } from '@idle-fishing/contracts';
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

interface GearRowWidgets {
  readonly card: HealingCardHandle;
  readonly iconSprite: Sprite;
  readonly titleLabel: Label;
  readonly specLabel: Label;
  readonly btnCycle: HealingButtonHandle;
}

export class GearAndRegionPanel implements GamePanel {
  readonly id = 'gear' as const;
  readonly node: Node;
  private readonly ctx: PanelHostContext;
  private readonly artLoader: HealingArtLoader | null;

  private readonly regionCard: HealingCardHandle;
  private readonly regionTitleLabel: Label;
  private readonly regionStatusLabel: Label;
  private readonly regionThumbSprite: Sprite;
  private readonly spotWellCard: HealingCardHandle;
  private readonly spotTitleLabel: Label;
  private readonly spotSpecLabel: Label;
  private readonly admissionPill: HealingCardHandle;
  private readonly admissionLabel: Label;
  private readonly admissionReasonLabel: Label;

  private readonly btnCycleRegion: HealingButtonHandle;
  private readonly btnUnlockRegion: HealingButtonHandle;
  private readonly btnCyclePosition: HealingButtonHandle;

  private readonly rodRow: GearRowWidgets;
  private readonly lineRow: GearRowWidgets;
  private readonly baitRow: GearRowWidgets;

  private readonly btnApplySelection: HealingButtonHandle;
  private readonly btnRestoreBait: HealingButtonHandle;

  private readonly summaryCard: HealingCardHandle;
  private readonly summaryLiveLabel: Label;
  private readonly summaryHintLabel: Label;

  private draft: Selection | null = null;
  private lastLiveSelectionKey = '';
  private lastState: ShellViewState | null = null;
  private unsubArt: (() => void) | null = null;
  private disposed = false;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.artLoader = ctx.artLoader ?? ctx.assets.artLoader ?? null;
    this.node = createUiNode('GearAndRegionPanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'GearCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      9,
      6,
      false
    );
    this.node.addChild(col);

    // 1. Region, Spot Preview & Live Admission Card
    this.regionCard = createHealingCard('GearRegionCard', 676, 310, ctx.assets, this.artLoader, 'CREAM');
    const { node: rTitleNode, label: rTitle } = createLabel('GearRegionTitle', '钓场准备', {
      fontSize: 23,
      width: 240,
      height: 32,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    rTitleNode.setPosition(-202, 122, 0);
    this.regionTitleLabel = rTitle;
    this.regionCard.node.addChild(rTitleNode);

    const { node: rStatNode, label: rStat } = createLabel('GearRegionStatus', '', {
      fontSize: 16,
      width: 240,
      height: 24,
      color: HEALING_COLORS.mintDeep,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    rStatNode.setPosition(-202, 94, 0);
    this.regionStatusLabel = rStat;
    this.regionCard.node.addChild(rStatNode);

    this.btnCycleRegion = createHealingButton(
      'BtnCycleRegion',
      '切换地区 ▸',
      146,
      46,
      'NEUTRAL',
      ctx.assets,
      () => this.cycleRegion(),
      17,
      this.artLoader
    );
    this.btnCycleRegion.node.setPosition(86, 112, 0);
    this.regionCard.node.addChild(this.btnCycleRegion.node);

    this.btnUnlockRegion = createHealingButton(
      'BtnUnlockRegion',
      '已解锁',
      154,
      46,
      'MINT',
      ctx.assets,
      () => this.unlockSelectedRegion(),
      17,
      this.artLoader
    );
    this.btnUnlockRegion.node.setPosition(244, 112, 0);
    this.regionCard.node.addChild(this.btnUnlockRegion.node);

    // Illustrated Region Thumbnail + Spot Card
    const thumbNode = createUiNode('GearRegionThumb', 194, 112);
    thumbNode.setPosition(-224, 12, 0);
    this.regionThumbSprite = thumbNode.addComponent(Sprite);
    this.regionThumbSprite.type = Sprite.Type.SIMPLE;
    this.regionThumbSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    applyHealingSprite(
      this.regionThumbSprite,
      this.artLoader?.getFrame('bg_pond_scene') ?? null,
      ctx.assets.whiteFrame,
      HEALING_COLORS.skyPastel,
      false
    );
    this.regionCard.node.addChild(thumbNode);

    this.spotWellCard = createHealingCard('GearSpotWellCard', 436, 112, ctx.assets, this.artLoader, 'WELL');
    this.spotWellCard.node.setPosition(104, 12, 0);
    const { node: spTitleNode, label: spTitle } = createLabel('GearSpotTitle', '钓位：-', {
      fontSize: 20,
      width: 248,
      height: 30,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    spTitleNode.setPosition(-78, 22, 0);
    this.spotTitleLabel = spTitle;
    this.spotWellCard.node.addChild(spTitleNode);

    const { node: spSpecNode, label: spSpec } = createLabel('GearSpotSpec', '-', {
      fontSize: 16,
      width: 248,
      height: 44,
      color: HEALING_COLORS.mutedInk,
      overflow: Label.Overflow.SHRINK,
    });
    spSpecNode.setPosition(-78, -20, 0);
    this.spotSpecLabel = spSpec;
    this.spotWellCard.node.addChild(spSpecNode);

    this.btnCyclePosition = createHealingButton(
      'BtnCyclePos',
      '切换钓位 ▸',
      152,
      46,
      'NEUTRAL',
      ctx.assets,
      () => this.cyclePosition(),
      17,
      this.artLoader
    );
    this.btnCyclePosition.node.setPosition(128, 0, 0);
    this.spotWellCard.node.addChild(this.btnCyclePosition.node);
    this.regionCard.node.addChild(this.spotWellCard.node);

    // Live Backend Admission Strip
    this.admissionPill = createHealingCard('GearAdmissionPill', 644, 78, ctx.assets, this.artLoader, 'PILL');
    this.admissionPill.node.setPosition(0, -100, 0);
    const { node: adTitleNode, label: adTitle } = createLabel('GearAdmissionTitle', '准入检查中…', {
      fontSize: 18,
      width: 616,
      height: 28,
      color: HEALING_COLORS.mintDeep,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    adTitleNode.setPosition(0, 16, 0);
    this.admissionLabel = adTitle;
    this.admissionPill.node.addChild(adTitleNode);

    const { node: adReasonNode, label: adReason } = createLabel('GearAdmissionReason', '', {
      fontSize: 16,
      width: 616,
      height: 28,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    adReasonNode.setPosition(0, -14, 0);
    this.admissionReasonLabel = adReason;
    this.admissionPill.node.addChild(adReasonNode);
    this.regionCard.node.addChild(this.admissionPill.node);
    col.addChild(this.regionCard.node);

    // 2. Three Equipment Cards (Rod, Line, Bait)
    this.rodRow = this.createEquipmentRow('GearRodCard', 'BtnCycleRod', '更换钓竿 ▸', 'icon_nav_home', () => this.cycleItem('ROD'));
    this.lineRow = this.createEquipmentRow('GearLineCard', 'BtnCycleLine', '更换鱼线 ▸', 'icon_nav_gear', () => this.cycleItem('LINE'));
    this.baitRow = this.createEquipmentRow('GearBaitCard', 'BtnCycleBait', '更换鱼饵 ▸', 'icon_bait', () => this.cycleItem('BAIT'));
    col.addChild(this.rodRow.card.node);
    col.addChild(this.lineRow.card.node);
    col.addChild(this.baitRow.card.node);

    // 3. Apply & Restore Row
    const { node: row3, layout: r3 } = createLayoutContainer('GearRow3', 676, 56, 'HORIZONTAL', 12, 0, false);
    this.btnApplySelection = createHealingButton(
      'BtnApplySelection',
      '应用当前配置',
      426,
      52,
      'MINT',
      ctx.assets,
      () => this.applySelection(),
      20,
      this.artLoader
    );
    this.btnRestoreBait = createHealingButton(
      'BtnGearRestoreBait',
      '恢复首选鱼饵',
      238,
      52,
      'GOLD',
      ctx.assets,
      () => {
        if (!this.btnRestoreBait.button.interactable) return;
        void this.ctx.controller.dispatchCommand({ type: 'RESTORE_PREFERRED_BAIT' });
      },
      18,
      this.artLoader
    );
    row3.addChild(this.btnApplySelection.node);
    row3.addChild(this.btnRestoreBait.node);
    r3.updateLayout();
    col.addChild(row3);

    // 4. Active Loadout Summary & Feedback Well
    this.summaryCard = createHealingCard('GearCatalogCard', 676, 108, ctx.assets, this.artLoader, 'WELL');
    const { node: sLiveNode, label: sLive } = createLabel('GearSummaryLive', '', {
      fontSize: 17,
      lineHeight: 25,
      width: 644,
      height: 54,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    sLiveNode.setPosition(0, 18, 0);
    this.summaryLiveLabel = sLive;
    this.summaryCard.node.addChild(sLiveNode);

    const { node: sHintNode, label: sHint } = createLabel('GearSummaryHint', '', {
      fontSize: 16,
      width: 644,
      height: 26,
      color: HEALING_COLORS.mintDeep,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    sHintNode.setPosition(0, -28, 0);
    this.summaryHintLabel = sHint;
    this.summaryCard.node.addChild(sHintNode);
    col.addChild(this.summaryCard.node);

    colLayout.updateLayout();

    if (this.artLoader) {
      this.unsubArt = this.artLoader.subscribe(() => {
        if (this.disposed || !this.lastState) return;
        this.render(this.lastState);
      });
    }
  }

  private createEquipmentRow(
    cardName: string,
    btnName: string,
    btnLabel: string,
    iconKey: HealingArtKey,
    onClick: () => void
  ): GearRowWidgets {
    const card = createHealingCard(cardName, 676, 94, this.ctx.assets, this.artLoader, 'CREAM');
    const icNode = createUiNode(`${cardName}_Icon`, 54, 54);
    icNode.setPosition(-294, 0, 0);
    const iconSprite = icNode.addComponent(Sprite);
    iconSprite.type = Sprite.Type.SIMPLE;
    iconSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    applyHealingSprite(iconSprite, this.artLoader?.getFrame(iconKey) ?? null, this.ctx.assets.whiteFrame, HEALING_COLORS.mintDeep, false);
    card.node.addChild(icNode);

    const { node: tNode, label: titleLabel } = createLabel(`${cardName}_Title`, '', {
      fontSize: 20,
      width: 390,
      height: 28,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    tNode.setPosition(-54, 16, 0);
    card.node.addChild(tNode);

    const { node: sNode, label: specLabel } = createLabel(`${cardName}_Spec`, '', {
      fontSize: 16,
      width: 390,
      height: 24,
      color: HEALING_COLORS.mutedInk,
      overflow: Label.Overflow.SHRINK,
    });
    sNode.setPosition(-54, -18, 0);
    card.node.addChild(sNode);

    const btnCycle = createHealingButton(btnName, btnLabel, 152, 48, 'NEUTRAL', this.ctx.assets, onClick, 17, this.artLoader);
    btnCycle.node.setPosition(244, 0, 0);
    card.node.addChild(btnCycle.node);

    return { card, iconSprite, titleLabel, specLabel, btnCycle };
  }

  private selectionKey(sel: Selection): string {
    return `${sel.regionId}|${sel.positionId}|${sel.rodId}|${sel.lineId}|${sel.baitId}`;
  }

  private ensureDraft(s: ShellViewState): Selection | null {
    if (!s.fishing) return null;
    const liveKey = this.selectionKey(s.fishing.selection);
    if (!this.draft) {
      this.draft = { ...s.fishing.selection };
      this.lastLiveSelectionKey = liveKey;
    } else if (liveKey !== this.lastLiveSelectionKey) {
      // Live selection changed via backend command; sync draft if user didn't branch off
      this.draft = { ...s.fishing.selection };
      this.lastLiveSelectionKey = liveKey;
    }
    return this.draft;
  }

  private cycleItem(kind: 'ROD' | 'LINE' | 'BAIT'): void {
    const s = this.lastState;
    if (!s || !s.inventory) return;
    const draft = this.ensureDraft(s);
    if (!draft) return;

    const list =
      kind === 'ROD'
        ? [...s.inventory.rods]
        : kind === 'LINE'
          ? [...s.inventory.lines]
          : s.equipmentCatalog.filter((e) => e.kind === 'BAIT').map((e) => e.id);
    if (list.length === 0) return;

    const cur = kind === 'ROD' ? draft.rodId : kind === 'LINE' ? draft.lineId : draft.baitId;
    const idx = list.indexOf(cur);
    const next = list[(idx + 1) % list.length];
    this.draft = {
      ...draft,
      ...(kind === 'ROD' ? { rodId: next } : kind === 'LINE' ? { lineId: next } : { baitId: next }),
    };
    this.render(s);
  }

  private cycleRegion(): void {
    const s = this.lastState;
    if (!s || s.regions.length === 0) return;
    const draft = this.ensureDraft(s);
    if (!draft) return;
    const idx = s.regions.findIndex((r) => r.id === draft.regionId);
    const nextRegion = s.regions[(idx + 1) % s.regions.length];
    const nextPos = nextRegion.positions[0]?.id ?? draft.positionId;
    this.draft = { ...draft, regionId: nextRegion.id, positionId: nextPos };
    this.render(s);
  }

  private cyclePosition(): void {
    const s = this.lastState;
    if (!s) return;
    const draft = this.ensureDraft(s);
    if (!draft) return;
    const region = s.regions.find((r) => r.id === draft.regionId);
    if (!region || region.positions.length === 0) return;
    const idx = region.positions.findIndex((p) => p.id === draft.positionId);
    const nextPos = region.positions[(idx + 1) % region.positions.length];
    this.draft = { ...draft, positionId: nextPos.id };
    this.render(s);
  }

  private applySelection(): void {
    const s = this.lastState;
    if (!s || !s.fishing || !this.draft || !s.canDispatchBusinessCommands) return;
    const selection: Selection = { ...this.draft };
    if (selection.regionId !== s.fishing.selection.regionId) {
      void this.ctx.controller.dispatchCommand({
        type: 'CHANGE_REGION',
        regionId: selection.regionId,
        selection,
      });
    } else {
      void this.ctx.controller.dispatchCommand({
        type: 'CHANGE_SELECTION',
        selection,
      });
    }
  }

  private unlockSelectedRegion(): void {
    const s = this.lastState;
    if (!s || !this.draft || !s.canDispatchBusinessCommands) return;
    void this.ctx.controller.dispatchCommand({
      type: 'UNLOCK_REGION',
      regionId: this.draft.regionId,
    });
  }

  private formatEquipName(catalog: readonly EquipmentView[], id: string): string {
    const eq = catalog.find((e) => e.id === id);
    return localizeKey(eq?.nameKey ?? id);
  }

  render(s: ShellViewState): void {
    this.lastState = s;

    this.regionCard.refreshArt(this.artLoader);
    this.spotWellCard.refreshArt(this.artLoader);
    this.rodRow.card.refreshArt(this.artLoader);
    this.lineRow.card.refreshArt(this.artLoader);
    this.baitRow.card.refreshArt(this.artLoader);
    this.summaryCard.refreshArt(this.artLoader);

    const draft = this.ensureDraft(s);
    if (!s.fishing || !s.inventory || !draft) {
      this.regionTitleLabel.string = '同步钓场中…';
      this.admissionLabel.string = '等待公开数据';
      this.summaryLiveLabel.string = '';
      return;
    }

    const adm = this.ctx.controller.queryAdmission(draft);
    const selectedRegion = s.regions.find((r) => r.id === draft.regionId);
    const selectedPos = selectedRegion?.positions.find((p) => p.id === draft.positionId);

    // 1. Region & Thumbnail
    this.regionTitleLabel.string = localizeKey(selectedRegion?.nameKey ?? draft.regionId);
    if (selectedRegion?.unlocked) {
      this.regionStatusLabel.string = '✓ 地区已解锁';
      this.regionStatusLabel.color = HEALING_COLORS.mintDeep.clone();
    } else if (selectedRegion?.eligible) {
      this.regionStatusLabel.string = `可解锁 · 需 ${selectedRegion.cost} 金`;
      this.regionStatusLabel.color = HEALING_COLORS.honeyGold.clone();
    } else {
      this.regionStatusLabel.string = `暂未满足解锁条件 (${selectedRegion?.cost ?? 0} 金)`;
      this.regionStatusLabel.color = HEALING_COLORS.apricotCoral.clone();
    }

    const bgKey: HealingArtKey = draft.regionId.includes('river') ? 'bg_river_scene' : 'bg_pond_scene';
    applyHealingSprite(
      this.regionThumbSprite,
      this.artLoader?.getFrame(bgKey) ?? null,
      this.ctx.assets.whiteFrame,
      HEALING_COLORS.skyPastel,
      false
    );

    this.spotTitleLabel.string = `钓位：${localizeKey(draft.positionId)}`;
    this.spotSpecLabel.string = selectedPos
      ? `距岸 ${selectedPos.distanceM}m · 水深 ${selectedPos.depthM}m · ${selectedPos.admitted ? '当前可钓' : '需调整配置'}`
      : '请选择可用钓位';

    const canCmd = s.canDispatchBusinessCommands;
    const canUnlock = Boolean(canCmd && selectedRegion && !selectedRegion.unlocked);
    this.btnCycleRegion.setVariant(s.regions.length > 1, 'NEUTRAL', '切换地区 ▸');
    this.btnCyclePosition.setVariant((selectedRegion?.positions.length ?? 0) > 1, 'NEUTRAL', '切换钓位 ▸');
    this.btnUnlockRegion.setVariant(
      canUnlock,
      canUnlock && selectedRegion?.eligible ? 'GOLD' : 'MINT',
      selectedRegion && !selectedRegion.unlocked ? `解锁 (${selectedRegion.cost}金)` : '已解锁'
    );

    // Live Backend Admission Banner
    this.admissionPill.refreshArt(this.artLoader, adm.allowed ? HEALING_COLORS.mintTint : HEALING_COLORS.coralTint);
    this.admissionLabel.string = `${adm.allowed ? '✓ 准入通过' : '✗ 准入未通过'} · 需线 ${adm.requiredLineM.toFixed(1)}m / 有效线长 ${adm.effectiveLineM.toFixed(1)}m`;
    this.admissionLabel.color = (adm.allowed ? HEALING_COLORS.mintDeep : new Color(172, 56, 46, 255)).clone();
    this.admissionReasonLabel.string =
      adm.reasons.length > 0
        ? adm.reasons.map((r) => formatErrorCode(r)).join('；')
        : this.selectionKey(draft) === this.selectionKey(s.fishing.selection)
          ? '与当前正在使用的钓场及装备一致'
          : '配置符合准入要求，点击「应用当前配置」立即切换';

    // 2. Rod, Line, Bait Cards
    const rodEq = s.equipmentCatalog.find((e) => e.id === draft.rodId && e.kind === 'ROD');
    const lineEq = s.equipmentCatalog.find((e) => e.id === draft.lineId && e.kind === 'LINE');
    const baitEq = s.equipmentCatalog.find((e) => e.id === draft.baitId && e.kind === 'BAIT');

    applyHealingSprite(this.rodRow.iconSprite, this.artLoader?.getFrame('icon_nav_home') ?? null, this.ctx.assets.whiteFrame, HEALING_COLORS.mintDeep, false);
    this.rodRow.titleLabel.string = `钓竿：${this.formatEquipName(s.equipmentCatalog, draft.rodId)}`;
    this.rodRow.specLabel.string = rodEq
      ? `抛投 ${rodEq.maxCastM ?? '-'}m · 水深 ${rodEq.maxDepthM ?? '-'}m · 承重 ${rodEq.capacityN ?? '-'}N`
      : '钓竿属性同步中';
    this.rodRow.btnCycle.setVariant(s.inventory.rods.length > 1, 'NEUTRAL', '更换钓竿 ▸');

    applyHealingSprite(this.lineRow.iconSprite, this.artLoader?.getFrame('icon_nav_gear') ?? null, this.ctx.assets.whiteFrame, HEALING_COLORS.mintDeep, false);
    this.lineRow.titleLabel.string = `鱼线：${this.formatEquipName(s.equipmentCatalog, draft.lineId)}`;
    this.lineRow.specLabel.string = lineEq
      ? `线长 ${lineEq.lengthM ?? '-'}m · 承重 ${lineEq.capacityN ?? '-'}N`
      : '鱼线属性同步中';
    this.lineRow.btnCycle.setVariant(s.inventory.lines.length > 1, 'NEUTRAL', '更换鱼线 ▸');

    applyHealingSprite(this.baitRow.iconSprite, this.artLoader?.getFrame('icon_bait') ?? null, this.ctx.assets.whiteFrame, HEALING_COLORS.mintDeep, false);
    this.baitRow.titleLabel.string = `鱼饵：${this.formatEquipName(s.equipmentCatalog, draft.baitId)}`;
    const baitStock = s.inventory.baitStock[draft.baitId];
    const baitKindText =
      baitEq?.baitKind === 'FREE'
        ? '免费无限可用'
        : baitEq?.baitKind === 'REUSABLE'
          ? baitEq.owned ? '永久拟饵 (已拥有)' : '永久拟饵 (未拥有)'
          : `当前持有：${baitStock ?? baitEq?.stock ?? '0'} 个`;
    this.baitRow.specLabel.string = `${baitKindText} · 诱鱼 ${baitEq?.attraction ?? 1}x`;
    this.baitRow.btnCycle.setVariant(
      s.equipmentCatalog.filter((e) => e.kind === 'BAIT').length > 1,
      'NEUTRAL',
      '更换鱼饵 ▸'
    );

    // 3. Apply & Restore
    const isRegionChange = draft.regionId !== s.fishing.selection.regionId;
    this.btnApplySelection.setVariant(
      canCmd,
      adm.allowed ? 'MINT' : 'GOLD',
      adm.allowed ? (isRegionChange ? '切换钓场并应用' : '应用当前配置') : '提交配置（校验提示）'
    );
    const canRestore = canCmd && s.fishing.selection.baitId !== s.fishing.preferredBaitId;
    this.btnRestoreBait.setVariant(canRestore, 'GOLD', '恢复首选鱼饵');

    // 4. Live Summary & Feedback
    const live = s.fishing.selection;
    const liveRegion = s.regions.find((r) => r.id === live.regionId);
    const unlockedCount = s.regions.filter((r) => r.unlocked).length;
    this.summaryLiveLabel.string = [
      `生效中：${localizeKey(liveRegion?.nameKey ?? live.regionId)} · ${localizeKey(live.positionId)} | ${this.formatEquipName(s.equipmentCatalog, live.rodId)} · ${this.formatEquipName(s.equipmentCatalog, live.baitId)}`,
      `已解锁地区 ${unlockedCount}/${s.regions.length} · 持有钓竿 ${s.inventory.rods.length} · 鱼线 ${s.inventory.lines.length}（切换配置将重新抛竿）`,
    ].join('\n');

    if (
      s.lastCommand &&
      (s.lastCommand.commandType === 'CHANGE_SELECTION' ||
        s.lastCommand.commandType === 'CHANGE_REGION' ||
        s.lastCommand.commandType === 'UNLOCK_REGION' ||
        s.lastCommand.commandType === 'RESTORE_PREFERRED_BAIT')
    ) {
      if (s.lastCommand.ok) {
        this.summaryHintLabel.string =
          s.lastCommand.commandType === 'UNLOCK_REGION'
            ? '✓ 新地区已解锁！可切换钓位并应用配置'
            : '✓ 垂钓配置已更新并生效';
        this.summaryHintLabel.color = HEALING_COLORS.mintDeep.clone();
      } else {
        this.summaryHintLabel.string = s.lastCommand.errorCode
          ? formatErrorCode(s.lastCommand.errorCode)
          : '配置变更未通过校验';
        this.summaryHintLabel.color = HEALING_COLORS.apricotCoral.clone();
      }
    } else {
      this.summaryHintLabel.string = '';
    }
  }

  getSummarySnapshot(): Record<string, unknown> {
    return {
      draft: this.draft ? { ...this.draft } : null,
      visibleRegions: this.lastState?.regions.map((r) => r.id) ?? [],
      equipmentCount: this.lastState?.equipmentCatalog.length ?? 0,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubArt?.();
    this.unsubArt = null;
  }
}
