/**
 * FE-UI-002 B2 High-Fidelity Watercolor Gear, Spot & Region Prep Panel.
 *
 * Visually restored to UI-001 `concept/07-gear-spot-prep.png` and harmonized with
 * the accepted Phase A Fishing Home and Phase B1 Fish Keep pages.
 *
 * Preserves strictly official `regions()`, `inventory()`, `equipmentCatalog()`,
 * and `admission(selection)` projections without duplicating backend rules:
 * - Interactive isometric water-layer cutaway with clickable spot bobber pins
 * - Distinct "当前生效" vs "待应用" vs "未拥有" visual badges
 * - Region unlock states (`已解锁` / `可解锁` / `暂未满足`) & live `UNLOCK_REGION`
 * - Resets stale unapplied draft on leave/re-enter and live selection updates
 * - Local command re-entrancy guard prevents duplicate dispatches on rapid taps
 * - Preserves `BtnCycleRod`, `BtnCycleLine`, `BtnCycleBait`, `BtnCycleRegion`,
 *   `BtnCyclePos`, `BtnApplySelection`, `BtnUnlockRegion`, `BtnGearRestoreBait`,
 *   and `getSummarySnapshot()` invariants.
 */
import { Button, Color, HorizontalTextAlignment, Label, Node, Sprite } from 'cc';
import type { EquipmentView, Selection } from '@idle-fishing/contracts';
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
  resolveButtonArtKey,
  resolveButtonFallbackColor,
  type HealingBtnVariant,
  type HealingButtonHandle,
} from './ui-kit/HealingComponents';
import {
  createGearV2EquipRow,
  createGearV2SpotPin,
  type GearV2EquipRowWidgets,
  type GearV2SpotPinHandle,
} from './gear-v2/GearV2Components';
import {
  formatBaitStockLine,
  GEAR_V2_LAYOUT,
  isDraftDifferentFromLive,
  resolveCutawayArtKey,
  resolveGearArtKey,
  resolveRegionUnlockUiState,
  resolveSpotPinCoord,
  sanitizeDraftForRegions,
  selectionKey,
} from './gear-v2/GearV2LayoutSpec';
import {
  revalidateUnlockQuote,
  resolveSaveIdentityKey,
  validateDraftTarget,
  WorldMapDraftStore,
} from './worldmap/WorldMapDraftStore';
import { subtractNat } from './worldmap/WorldMapNat';

const MAX_SPOT_PINS = 4;

export class GearAndRegionPanel implements GamePanel {
  readonly id = 'gear' as const;
  readonly node: Node;
  private readonly ctx: PanelHostContext;
  private readonly artLoader: HealingArtLoader | null;

  private readonly paperBgSprite: Sprite;
  private readonly stageCardNode: Node;
  private readonly stageCardBg: Sprite;
  private readonly regionPinBg: Sprite;
  private readonly regionTitleLabel: Label;
  private readonly regionStatusLabel: Label;
  private readonly cutawaySprite: Sprite;
  private readonly spotPins: GearV2SpotPinHandle[] = [];
  private readonly admissionBg: Sprite;
  private readonly admissionLabel: Label;
  private readonly admissionReasonLabel: Label;

  private readonly btnCycleRegion: HealingButtonHandle;
  private readonly btnUnlockRegion: HealingButtonHandle;
  private readonly btnCyclePosition: HealingButtonHandle;

  private readonly rodRow: GearV2EquipRowWidgets;
  private readonly lineRow: GearV2EquipRowWidgets;
  private readonly baitRow: GearV2EquipRowWidgets;

  private readonly btnApplySelection: HealingButtonHandle;
  private readonly btnRestoreBait: HealingButtonHandle;

  private readonly summaryCardBg: Sprite;
  private readonly summaryLiveLabel: Label;
  private readonly summaryHintLabel: Label;

  private draft: Selection | null = null;
  private draftCameFromMap = false;
  private lastLiveSelectionKey = '';
  private lastState: ShellViewState | null = null;
  private localCommandInFlight = false;
  private readonly fallbackDraftStore = new WorldMapDraftStore();
  private unsubArt: (() => void) | null = null;
  private unsubRouter: (() => void) | null = null;
  private disposed = false;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.artLoader = ctx.artLoader ?? ctx.assets.artLoader ?? null;
    this.node = createUiNode('GearAndRegionPanel', PANEL_WIDTH, PANEL_HEIGHT);

    // 0. Full-bleed warm handmade cream paper backing (matches B1 Fish Keep)
    const paperNode = createPanel(
      'GearPaperBg',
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
      'GearCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      9,
      6,
      false
    );
    this.node.addChild(col);

    // 1. V1 Isometric Water-Layer Cutaway Stage Card (region pin + bobbers + admission pill)
    this.stageCardNode = createPanel(
      'GearRegionCard',
      GEAR_V2_LAYOUT.stageCardWidth,
      GEAR_V2_LAYOUT.stageCardHeight,
      new Color(253, 249, 239, 255),
      ctx.assets.whiteFrame
    );
    this.stageCardBg = this.stageCardNode.getComponent(Sprite)!;
    applyHealingSprite(
      this.stageCardBg,
      this.artLoader?.getFrame('gear_v2_stage_card') ?? null,
      ctx.assets.whiteFrame,
      new Color(253, 249, 239, 255),
      true
    );

    // Pinned paper region plaque (top-left, V1 `清溪河湾` pin style)
    const pinNode = createPanel('GearRegionPin', 236, 46, new Color(244, 235, 214, 255), ctx.assets.whiteFrame);
    pinNode.setPosition(-198, 152, 0);
    this.regionPinBg = pinNode.getComponent(Sprite)!;
    applyHealingSprite(
      this.regionPinBg,
      this.artLoader?.getFrame('gear_v2_region_pin') ?? null,
      ctx.assets.whiteFrame,
      new Color(244, 235, 214, 255),
      true
    );
    const { node: rTitleNode, label: rTitle } = createLabel('GearRegionTitle', '钓场准备', {
      fontSize: 22,
      width: 214,
      height: 32,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    pinNode.addChild(rTitleNode);
    this.regionTitleLabel = rTitle;
    this.stageCardNode.addChild(pinNode);

    const { node: rStatNode, label: rStat } = createLabel('GearRegionStatus', '', {
      fontSize: 15,
      width: 236,
      height: 22,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.mintDeep,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    rStatNode.setPosition(-198, 118, 0);
    this.regionStatusLabel = rStat;
    this.stageCardNode.addChild(rStatNode);

    // Centered Isometric Water Cutaway Diorama (350 x 200, exact 7:4 ratio, clear of header & admission pill)
    const cutawayNode = createUiNode(
      'GearRegionCutaway',
      GEAR_V2_LAYOUT.cutawayWidth,
      GEAR_V2_LAYOUT.cutawayHeight
    );
    cutawayNode.setPosition(0, GEAR_V2_LAYOUT.cutawayCenterY, 0);
    this.cutawaySprite = cutawayNode.addComponent(Sprite);
    this.cutawaySprite.type = Sprite.Type.SIMPLE;
    this.cutawaySprite.sizeMode = Sprite.SizeMode.CUSTOM;
    applyHealingSprite(
      this.cutawaySprite,
      this.artLoader?.getFrame('gear_v2_cutaway_pond') ?? null,
      ctx.assets.whiteFrame,
      new Color(220, 238, 240, 255),
      false
    );
    this.stageCardNode.addChild(cutawayNode);

    // Clickable interactive bobber pins overlaid on the water surface
    for (let i = 0; i < MAX_SPOT_PINS; i += 1) {
      const pin = createGearV2SpotPin(`GearSpotPin_${i}`, ctx.assets, this.artLoader, () => {
        this.selectPositionByIndex(i);
      });
      pin.node.active = false;
      this.spotPins.push(pin);
      cutawayNode.addChild(pin.node);
    }

    // World Map Entry Button: >= 88x88 logical touch target (146x92) separated from 140x44 visual pill
    const mapBtnNode = createUiNode('BtnCycleRegion', 146, 92);
    const mapBtnVis = createPanel(
      'BtnCycleRegion_Bg',
      140,
      44,
      resolveButtonFallbackColor('NEUTRAL'),
      ctx.assets.whiteFrame
    );
    mapBtnVis.setPosition(0, 11, 0);
    const mapBtnBg = mapBtnVis.getComponent(Sprite)!;
    applyHealingSprite(
      mapBtnBg,
      this.artLoader?.getFrame(resolveButtonArtKey('NEUTRAL')) ?? null,
      ctx.assets.whiteFrame,
      resolveButtonFallbackColor('NEUTRAL'),
      true
    );
    const { node: mapBtnLblNode, label: mapBtnLabel } = createLabel('BtnCycleRegion_Label', '世界地图 >', {
      fontSize: 16,
      width: 120,
      height: 34,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.buttonTextLight,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    mapBtnVis.addChild(mapBtnLblNode);
    mapBtnNode.addChild(mapBtnVis);
    const mapBtnComp = mapBtnNode.addComponent(Button);
    mapBtnComp.transition = Button.Transition.SCALE;
    mapBtnComp.zoomScale = 0.96;
    mapBtnComp.target = mapBtnVis;
    const onMapBtnClick = () => this.openWorldMapFromGear();
    mapBtnNode.on(Button.EventType.CLICK, onMapBtnClick);
    const setMapBtnVariant = (enabled: boolean, activeVariant: HealingBtnVariant, nextText?: string) => {
      mapBtnComp.interactable = enabled;
      if (nextText !== undefined) {
        mapBtnLabel.string = nextText;
      }
      const targetVariant: HealingBtnVariant = enabled ? activeVariant : 'DISABLED';
      applyHealingSprite(
        mapBtnBg,
        this.artLoader?.getFrame(resolveButtonArtKey(targetVariant)) ?? null,
        ctx.assets.whiteFrame,
        resolveButtonFallbackColor(targetVariant),
        true
      );
      mapBtnLabel.color = (enabled ? HEALING_COLORS.buttonTextLight : HEALING_COLORS.espressoInk).clone();
    };
    this.btnCycleRegion = {
      node: mapBtnNode,
      label: mapBtnLabel,
      button: mapBtnComp,
      trigger: onMapBtnClick,
      bgSprite: mapBtnBg,
      setVariant: setMapBtnVariant,
    };
    this.btnCycleRegion.node.setPosition(48, 141, 0);
    this.stageCardNode.addChild(this.btnCycleRegion.node);

    this.btnUnlockRegion = createHealingButton(
      'BtnUnlockRegion',
      '已解锁',
      142,
      44,
      'MINT',
      ctx.assets,
      () => this.unlockSelectedRegion(),
      16,
      this.artLoader
    );
    this.btnUnlockRegion.node.setPosition(206, 152, 0);
    this.stageCardNode.addChild(this.btnUnlockRegion.node);

    this.btnCyclePosition = createHealingButton(
      'BtnCyclePos',
      '切换钓位 ▸',
      118,
      44,
      'NEUTRAL',
      ctx.assets,
      () => this.cyclePosition(),
      15,
      this.artLoader
    );
    this.btnCyclePosition.node.setPosition(264, 102, 0);
    this.stageCardNode.addChild(this.btnCyclePosition.node);

    // Live Backend Admission Strip (bottom of stage card)
    const admitNode = createPanel('GearAdmissionPill', 636, 62, new Color(223, 245, 234, 255), ctx.assets.whiteFrame);
    admitNode.setPosition(0, -148, 0);
    this.admissionBg = admitNode.getComponent(Sprite)!;
    applyHealingSprite(
      this.admissionBg,
      this.artLoader?.getFrame('gear_v2_admit_ok') ?? null,
      ctx.assets.whiteFrame,
      new Color(223, 245, 234, 255),
      true
    );
    const { node: adTitleNode, label: adTitle } = createLabel('GearAdmissionTitle', '准入检查中…', {
      fontSize: 18,
      width: 604,
      height: 26,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.mintDeep,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    adTitleNode.setPosition(0, 13, 0);
    this.admissionLabel = adTitle;
    admitNode.addChild(adTitleNode);

    const { node: adReasonNode, label: adReason } = createLabel('GearAdmissionReason', '', {
      fontSize: 15,
      width: 604,
      height: 22,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    adReasonNode.setPosition(0, -13, 0);
    this.admissionReasonLabel = adReason;
    admitNode.addChild(adReasonNode);
    this.stageCardNode.addChild(admitNode);

    col.addChild(this.stageCardNode);

    // 2. Three Watercolor Equipment Rows (Rod, Line, Bait)
    this.rodRow = createGearV2EquipRow({
      cardName: 'GearRodCard',
      btnName: 'BtnCycleRod',
      btnLabel: '更换 ▸',
      initialIconKey: 'gear_v2_rod_basic',
      assets: ctx.assets,
      artLoader: this.artLoader,
      onCycle: () => this.cycleItem('ROD'),
    });
    this.lineRow = createGearV2EquipRow({
      cardName: 'GearLineCard',
      btnName: 'BtnCycleLine',
      btnLabel: '更换 ▸',
      initialIconKey: 'gear_v2_line_basic',
      assets: ctx.assets,
      artLoader: this.artLoader,
      onCycle: () => this.cycleItem('LINE'),
    });
    this.baitRow = createGearV2EquipRow({
      cardName: 'GearBaitCard',
      btnName: 'BtnCycleBait',
      btnLabel: '更换 ▸',
      initialIconKey: 'gear_v2_bait_free',
      assets: ctx.assets,
      artLoader: this.artLoader,
      onCycle: () => this.cycleItem('BAIT'),
    });
    col.addChild(this.rodRow.cardNode);
    col.addChild(this.lineRow.cardNode);
    col.addChild(this.baitRow.cardNode);

    // 3. Apply & Restore Action Row (V1 wide mint primary + honey gold restore)
    const { node: row3, layout: r3 } = createLayoutContainer('GearRow3', 676, 56, 'HORIZONTAL', 12, 0, false);
    this.btnApplySelection = createHealingButton(
      'BtnApplySelection',
      '应用当前配置',
      432,
      54,
      'MINT',
      ctx.assets,
      () => this.applySelection(),
      21,
      this.artLoader
    );
    this.btnRestoreBait = createHealingButton(
      'BtnGearRestoreBait',
      '恢复首选鱼饵',
      232,
      54,
      'GOLD',
      ctx.assets,
      () => this.restorePreferredBait(),
      18,
      this.artLoader
    );
    row3.addChild(this.btnApplySelection.node);
    row3.addChild(this.btnRestoreBait.node);
    r3.updateLayout();
    col.addChild(row3);

    // 4. Compact Live Summary & Command Feedback Card
    const summaryNode = createPanel('GearCatalogCard', 676, 94, new Color(243, 236, 222, 255), ctx.assets.whiteFrame);
    this.summaryCardBg = summaryNode.getComponent(Sprite)!;
    applyHealingSprite(
      this.summaryCardBg,
      this.artLoader?.getFrame('gear_v2_icon_well') ?? null,
      ctx.assets.whiteFrame,
      new Color(243, 236, 222, 255),
      true
    );
    const { node: sLiveNode, label: sLive } = createLabel('GearSummaryLive', '', {
      fontSize: 16,
      lineHeight: 23,
      width: 644,
      height: 50,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    sLiveNode.setPosition(0, 16, 0);
    this.summaryLiveLabel = sLive;
    summaryNode.addChild(sLiveNode);

    const { node: sHintNode, label: sHint } = createLabel('GearSummaryHint', '切换配置将重新抛竿', {
      fontSize: 15,
      width: 644,
      height: 24,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.mutedInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    sHintNode.setPosition(0, -24, 0);
    this.summaryHintLabel = sHint;
    summaryNode.addChild(sHintNode);
    col.addChild(summaryNode);

    colLayout.updateLayout();

    // Reposition cycle buttons cleanly inside stage header row
    this.btnCycleRegion.node.setPosition(48, 141, 0);
    this.btnUnlockRegion.node.setPosition(206, 152, 0);
    this.btnCyclePosition.node.setPosition(264, 102, 0);

    if (this.artLoader) {
      this.unsubArt = this.artLoader.subscribe(() => {
        if (this.disposed || !this.lastState) return;
        this.render(this.lastState);
      });
    }
    if (typeof this.ctx.router?.subscribe === 'function') {
      this.unsubRouter = this.ctx.router.subscribe((ev) => {
        if (this.disposed) return;
        if (ev.to === 'gear' && ev.from === 'worldmap') {
          this.adoptMapDraftIfPresent();
          return;
        }
        if (ev.to !== 'gear') {
          this.resetDraftToLive();
          if (ev.to !== 'worldmap') {
            this.getDraftStore().clearDraft();
          }
        }
      });
    }
  }

  private getDraftStore(): WorldMapDraftStore {
    return this.ctx.worldMapDraftStore ?? this.fallbackDraftStore;
  }

  private adoptMapDraftIfPresent(): void {
    const s = this.lastState;
    const saveKey = s ? resolveSaveIdentityKey(s) : undefined;
    const carried = this.getDraftStore().getDraft(saveKey);
    if (carried) {
      this.draft = { ...carried.selection };
      this.draftCameFromMap = true;
      if (s?.fishing) {
        this.lastLiveSelectionKey = selectionKey(s.fishing.selection);
      }
    }
  }

  private ensureDraft(s: ShellViewState): Selection | null {
    if (!s.fishing) return null;
    const saveKey = resolveSaveIdentityKey(s);
    const store = this.getDraftStore();
    if (store.syncSaveIdentity(saveKey)) {
      this.draft = null;
      this.draftCameFromMap = false;
    }
    const carried = store.getDraft(saveKey);
    const liveKey = selectionKey(s.fishing.selection);
    if (carried) {
      this.draft = { ...carried.selection };
      this.draftCameFromMap = true;
      this.lastLiveSelectionKey = liveKey;
      store.clearDraft();
      return this.draft;
    }
    if (!this.draft || liveKey !== this.lastLiveSelectionKey) {
      this.draft = { ...s.fishing.selection };
      this.draftCameFromMap = false;
      this.lastLiveSelectionKey = liveKey;
    }
    const check = validateDraftTarget(this.draft, s.regions);
    if (!check.valid) {
      return this.draft;
    }
    this.draft = check.selection;
    return this.draft;
  }

  /** Resets unapplied draft when navigating away & back so stale drafts never mislead. */
  resetDraftToLive(): void {
    this.draftCameFromMap = false;
    this.getDraftStore().invalidateUnlockQuote();
    const live = this.lastState?.fishing?.selection;
    if (live) {
      this.draft = { ...live };
      this.lastLiveSelectionKey = selectionKey(live);
    } else {
      this.draft = null;
      this.lastLiveSelectionKey = '';
    }
  }

  private openWorldMapFromGear(): void {
    const s = this.lastState;
    if (s && this.draft) {
      this.getDraftStore().setDraft(this.draft, 'gear', resolveSaveIdentityKey(s));
    }
    if (this.ctx.openWorldMap) {
      this.ctx.openWorldMap('gear');
    } else {
      this.ctx.router.navigate('worldmap');
    }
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

  private selectPositionByIndex(idx: number): void {
    const s = this.lastState;
    if (!s) return;
    const draft = this.ensureDraft(s);
    if (!draft) return;
    const region = s.regions.find((r) => r.id === draft.regionId);
    const pos = region?.positions[idx];
    if (!pos) return;
    this.draft = { ...draft, positionId: pos.id };
    this.render(s);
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

  private applySelection(): void {
    const s = this.lastState;
    if (!s || !s.fishing || !this.draft || !s.canDispatchBusinessCommands || this.localCommandInFlight) return;
    const validated = validateDraftTarget(this.draft, s.regions);
    if (validated.valid === false) {
      this.summaryHintLabel.string = validated.message;
      this.summaryHintLabel.color = HEALING_COLORS.apricotCoral.clone();
      this.draft = null;
      this.draftCameFromMap = false;
      this.render(s);
      return;
    }
    const selection: Selection = { ...validated.selection };
    const liveAdmit = this.ctx.controller.queryAdmission(selection);
    if (!liveAdmit.allowed) {
      this.render(s);
      this.summaryHintLabel.string = '当前装备未满足该钓位准入要求，请先调整装备';
      this.summaryHintLabel.color = HEALING_COLORS.apricotCoral.clone();
      return;
    }
    if (selection.regionId !== s.fishing.selection.regionId) {
      void this.dispatchGuarded(() =>
        this.ctx.controller.dispatchCommand({
          type: 'CHANGE_REGION',
          regionId: selection.regionId,
          selection,
        })
      );
    } else {
      void this.dispatchGuarded(() =>
        this.ctx.controller.dispatchCommand({
          type: 'CHANGE_SELECTION',
          selection,
        })
      );
    }
  }

  private unlockSelectedRegion(): void {
    const s = this.lastState;
    if (!s || !this.draft || !s.canDispatchBusinessCommands || this.localCommandInFlight) return;
    const targetRegion = s.regions.find((r) => r.id === this.draft?.regionId);
    if (!targetRegion || targetRegion.unlocked) return;
    const uiState = resolveRegionUnlockUiState(targetRegion, s.canDispatchBusinessCommands, s.player?.gold);
    if (!uiState.buttonEnabled) return;

    const store = this.getDraftStore();
    const saveKey = resolveSaveIdentityKey(s);
    const binding = store.beginUnlockQuote(saveKey, targetRegion.id, targetRegion.cost);
    const curGold = s.player?.gold ?? '0';
    const remGold = subtractNat(curGold, targetRegion.cost) ?? '0';
    const rName = localizeKey(targetRegion.nameKey);

    this.ctx.dialog.showConfirm({
      title: `确认解锁「${rName}」？`,
      body: [
        `消耗金币：${targetRegion.cost} 金`,
        `当前余额：${curGold} 金`,
        `解锁后剩余：${remGold} 金`,
        '',
        '解锁后暂不自动切换当前钓场。',
      ].join('\n'),
      confirmLabel: `确认解锁 (${targetRegion.cost}金)`,
      cancelLabel: '取消',
      danger: false,
      isSafety: false,
      iconKey: 'b4_icon_coin',
      onCancel: () => {
        if (store.getActiveUnlockToken() === binding.token) {
          store.invalidateUnlockQuote();
        }
      },
      onConfirm: () => {
        if (this.disposed || this.localCommandInFlight) return;
        const liveState = this.lastState;
        if (!liveState) return;
        const check = revalidateUnlockQuote(binding, liveState, store.getActiveUnlockToken());
        store.invalidateUnlockQuote();
        if (check.valid === false) {
          this.summaryHintLabel.string = check.reason;
          this.summaryHintLabel.color = HEALING_COLORS.apricotCoral.clone();
          this.render(liveState);
          return;
        }
        void this.dispatchGuarded(() =>
          this.ctx.controller.dispatchCommand({
            type: 'UNLOCK_REGION',
            regionId: check.region.id,
          })
        );
      },
    });
  }

  private restorePreferredBait(): void {
    const s = this.lastState;
    if (!s || !s.fishing || !s.canDispatchBusinessCommands || this.localCommandInFlight) return;
    if (!this.btnRestoreBait.button.interactable) return;
    if (s.fishing.selection.baitId === s.fishing.preferredBaitId) return;
    void this.dispatchGuarded(() =>
      this.ctx.controller.dispatchCommand({ type: 'RESTORE_PREFERRED_BAIT' })
    );
  }

  private formatEquipName(catalog: readonly EquipmentView[], id: string): string {
    const eq = catalog.find((e) => e.id === id);
    return localizeKey(eq?.nameKey ?? id);
  }

  render(s: ShellViewState): void {
    this.lastState = s;

    // Refresh paper & stage art frames when async sprites finish loading
    applyHealingSprite(
      this.paperBgSprite,
      this.artLoader?.getFrame('wh_v2_panel_paper') ?? null,
      this.ctx.assets.whiteFrame,
      new Color(250, 245, 232, 255),
      false
    );
    applyHealingSprite(
      this.stageCardBg,
      this.artLoader?.getFrame('gear_v2_stage_card') ?? null,
      this.ctx.assets.whiteFrame,
      new Color(253, 249, 239, 255),
      true
    );
    applyHealingSprite(
      this.regionPinBg,
      this.artLoader?.getFrame('gear_v2_region_pin') ?? null,
      this.ctx.assets.whiteFrame,
      new Color(244, 235, 214, 255),
      true
    );
    applyHealingSprite(
      this.summaryCardBg,
      this.artLoader?.getFrame('gear_v2_icon_well') ?? null,
      this.ctx.assets.whiteFrame,
      new Color(243, 236, 222, 255),
      true
    );

    const draft = this.ensureDraft(s);
    if (!s.fishing || !s.inventory || !draft) {
      this.regionTitleLabel.string = '同步钓场中…';
      this.admissionLabel.string = '等待公开数据';
      this.summaryLiveLabel.string = '';
      for (const pin of this.spotPins) pin.node.active = false;
      return;
    }

    const live = s.fishing.selection;
    const busy = this.localCommandInFlight || s.commandInFlight;
    const canCmd = s.canDispatchBusinessCommands && !busy;
    const adm = this.ctx.controller.queryAdmission(draft);
    const selectedRegion = s.regions.find((r) => r.id === draft.regionId);
    const draftValid = validateDraftTarget(draft, s.regions);
    const unlockState = resolveRegionUnlockUiState(selectedRegion, canCmd, s.player?.gold);

    // 1. Region Plaque, Cutaway Diorama & Unlock Button
    this.regionTitleLabel.string = localizeKey(selectedRegion?.nameKey ?? draft.regionId);
    this.regionStatusLabel.string = unlockState.statusText;
    this.regionStatusLabel.color = (
      unlockState.tone === 'UNLOCKED'
        ? HEALING_COLORS.mintDeep
        : unlockState.tone === 'ELIGIBLE'
          ? HEALING_COLORS.honeyGold
          : HEALING_COLORS.apricotCoral
    ).clone();

    const cutawayKey = resolveCutawayArtKey(draft.regionId);
    const cutFrame = this.artLoader?.getFrame(cutawayKey) ?? null;
    if (cutFrame) {
      this.cutawaySprite.spriteFrame = cutFrame;
      this.cutawaySprite.color = Color.WHITE.clone();
    } else {
      applyHealingSprite(
        this.cutawaySprite,
        this.artLoader?.getFrame(draft.regionId.includes('river') ? 'bg_river_scene' : 'bg_pond_scene') ?? null,
        this.ctx.assets.whiteFrame,
        HEALING_COLORS.skyPastel,
        false
      );
    }

    // Interactive Spot Bobber Pins on the cutaway water surface
    const positions = selectedRegion?.positions ?? [];
    for (let i = 0; i < MAX_SPOT_PINS; i += 1) {
      const pin = this.spotPins[i];
      const pos = positions[i];
      if (!pos) {
        pin.node.active = false;
        continue;
      }
      pin.node.active = true;
      const coord = resolveSpotPinCoord(draft.regionId, pos, i, positions.length);
      const isSelected = pos.id === draft.positionId;
      const shortLabel = `${localizeKey(pos.id)} · ${pos.distanceM}m`;
      pin.updateState(
        shortLabel,
        isSelected,
        pos.admitted,
        coord.x,
        coord.y,
        coord.pillOffsetY,
        this.artLoader,
        this.ctx.assets.whiteFrame
      );
    }

    this.btnCycleRegion.setVariant(s.regions.length > 0 && !busy, 'NEUTRAL', '世界地图 >');
    this.btnCyclePosition.setVariant(positions.length > 1 && !busy, 'NEUTRAL', '切换钓位 ▸');
    this.btnUnlockRegion.setVariant(
      unlockState.buttonEnabled,
      unlockState.buttonVariant === 'DISABLED' ? 'NEUTRAL' : unlockState.buttonVariant,
      unlockState.buttonText
    );

    // Live Backend Admission Pill
    applyHealingSprite(
      this.admissionBg,
      this.artLoader?.getFrame(adm.allowed ? 'gear_v2_admit_ok' : 'gear_v2_admit_fail') ?? null,
      this.ctx.assets.whiteFrame,
      adm.allowed ? new Color(223, 245, 234, 255) : new Color(252, 228, 220, 255),
      true
    );
    this.admissionLabel.string = `${adm.allowed ? '✓ 准入通过' : '✗ 准入未通过'} · 需线 ${adm.requiredLineM.toFixed(1)}m / 有效线长 ${adm.effectiveLineM.toFixed(1)}m`;
    this.admissionLabel.color = (adm.allowed ? HEALING_COLORS.mintDeep : new Color(172, 56, 46, 255)).clone();
    const hasDraftDiff = isDraftDifferentFromLive(draft, live);
    this.admissionReasonLabel.string =
      adm.reasons.length > 0
        ? adm.reasons.map((r) => formatErrorCode(r)).join('；')
        : hasDraftDiff
          ? '拟选配置符合准入要求，点击「应用当前配置」生效'
          : '与当前正在使用的钓场及装备一致';

    // 2. Equipment Rows (Rod, Line, Bait)
    const rodEq = s.equipmentCatalog.find((e) => e.id === draft.rodId && e.kind === 'ROD');
    const lineEq = s.equipmentCatalog.find((e) => e.id === draft.lineId && e.kind === 'LINE');
    const baitEq = s.equipmentCatalog.find((e) => e.id === draft.baitId && e.kind === 'BAIT');

    this.rodRow.setIcon(resolveGearArtKey('ROD', draft.rodId), this.artLoader, this.ctx.assets.whiteFrame);
    this.rodRow.titleLabel.string = `钓竿：${this.formatEquipName(s.equipmentCatalog, draft.rodId)}`;
    this.rodRow.specLabel.string = rodEq
      ? `抛投 ${rodEq.maxCastM ?? '-'}m · 水深 ${rodEq.maxDepthM ?? '-'}m · 承重 ${rodEq.capacityN ?? '-'}N`
      : '钓竿属性同步中';
    this.rodRow.setDraftHighlight(
      draft.rodId !== live.rodId,
      rodEq ? rodEq.owned : s.inventory.rods.includes(draft.rodId),
      this.artLoader,
      this.ctx.assets.whiteFrame
    );
    this.rodRow.btnCycle.interactable = s.inventory.rods.length > 1 && !busy;

    this.lineRow.setIcon(resolveGearArtKey('LINE', draft.lineId), this.artLoader, this.ctx.assets.whiteFrame);
    this.lineRow.titleLabel.string = `鱼线：${this.formatEquipName(s.equipmentCatalog, draft.lineId)}`;
    this.lineRow.specLabel.string = lineEq
      ? `线长 ${lineEq.lengthM ?? '-'}m · 承重 ${lineEq.capacityN ?? '-'}N`
      : '鱼线属性同步中';
    this.lineRow.setDraftHighlight(
      draft.lineId !== live.lineId,
      lineEq ? lineEq.owned : s.inventory.lines.includes(draft.lineId),
      this.artLoader,
      this.ctx.assets.whiteFrame
    );
    this.lineRow.btnCycle.interactable = s.inventory.lines.length > 1 && !busy;

    const baitOwned =
      baitEq?.baitKind === 'FREE'
        ? true
        : baitEq?.baitKind === 'REUSABLE'
          ? Boolean(baitEq.owned || s.inventory.reusableBaits.includes(draft.baitId))
          : true;
    this.baitRow.setIcon(
      resolveGearArtKey('BAIT', draft.baitId, baitEq?.baitKind),
      this.artLoader,
      this.ctx.assets.whiteFrame
    );
    this.baitRow.titleLabel.string = `鱼饵：${this.formatEquipName(s.equipmentCatalog, draft.baitId)}`;
    this.baitRow.specLabel.string = formatBaitStockLine(baitEq, s.inventory.baitStock, draft.baitId);
    this.baitRow.setDraftHighlight(
      draft.baitId !== live.baitId,
      baitOwned,
      this.artLoader,
      this.ctx.assets.whiteFrame
    );
    this.baitRow.btnCycle.interactable =
      s.equipmentCatalog.filter((e) => e.kind === 'BAIT').length > 1 && !busy;

    // Refresh pill button text tint for interactable state
    for (const row of [this.rodRow, this.lineRow, this.baitRow]) {
      const enabled = row.btnCycle.interactable;
      applyHealingSprite(
        row.btnCycleBg,
        this.artLoader?.getFrame(enabled ? 'wh_v2_pill_cream' : 'wh_v2_pill_disabled') ?? null,
        this.ctx.assets.whiteFrame,
        enabled ? new Color(252, 247, 236, 255) : new Color(216, 208, 194, 255),
        true
      );
      row.btnCycleLabel.color = (enabled ? HEALING_COLORS.espressoInk : new Color(118, 108, 96, 255)).clone();
    }

    // 3. Apply & Restore
    const isRegionChange = draft.regionId !== live.regionId;
    this.btnApplySelection.setVariant(
      canCmd && hasDraftDiff && draftValid.valid && adm.allowed,
      !draftValid.valid || !hasDraftDiff
        ? 'NEUTRAL'
        : adm.allowed
          ? 'MINT'
          : 'DISABLED',
      !draftValid.valid
        ? '请先选择有效钓位'
        : !hasDraftDiff
          ? '当前配置已生效'
          : adm.allowed
            ? isRegionChange
              ? '确认切换并应用'
              : '应用当前配置'
            : '去调整装备'
    );
    const canRestore = canCmd && live.baitId !== s.fishing.preferredBaitId;
    this.btnRestoreBait.setVariant(canRestore, 'GOLD', '恢复首选鱼饵');

    // 4. Live Summary & Receipt
    const liveRegion = s.regions.find((r) => r.id === live.regionId);
    const unlockedCount = s.regions.filter((r) => r.unlocked).length;
    this.summaryLiveLabel.string = [
      `生效中：${localizeKey(liveRegion?.nameKey ?? live.regionId)} · ${localizeKey(live.positionId)} | ${this.formatEquipName(s.equipmentCatalog, live.rodId)} · ${this.formatEquipName(s.equipmentCatalog, live.baitId)}`,
      `已解锁地区 ${unlockedCount}/${s.regions.length} · 持有钓竿 ${s.inventory.rods.length} · 鱼线 ${s.inventory.lines.length}`,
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
            : '✓ 垂钓配置已更新并生效（重新抛竿）';
        this.summaryHintLabel.color = HEALING_COLORS.mintDeep.clone();
      } else {
        this.summaryHintLabel.string = s.lastCommand.errorCode
          ? formatErrorCode(s.lastCommand.errorCode)
          : '配置变更未通过校验';
        this.summaryHintLabel.color = HEALING_COLORS.apricotCoral.clone();
      }
    } else if (draftValid.valid === false) {
      this.summaryHintLabel.string = draftValid.message;
      this.summaryHintLabel.color = HEALING_COLORS.apricotCoral.clone();
    } else if (hasDraftDiff && !adm.allowed) {
      this.summaryHintLabel.string = '当前装备未满足该钓位准入要求，请先调整装备';
      this.summaryHintLabel.color = HEALING_COLORS.apricotCoral.clone();
    } else {
      this.summaryHintLabel.string = hasDraftDiff
        ? this.draftCameFromMap
          ? '拟选钓位未应用 · 离开后将放弃未应用的更改'
          : '离开后将放弃未应用的更改'
        : '切换配置将重新抛竿';
      this.summaryHintLabel.color = (
        hasDraftDiff ? HEALING_COLORS.honeyGold : HEALING_COLORS.mutedInk
      ).clone();
    }
  }

  getSummarySnapshot(): Record<string, unknown> {
    return {
      draft: this.draft ? { ...this.draft } : null,
      live: this.lastState?.fishing?.selection ? { ...this.lastState.fishing.selection } : null,
      visibleRegions: this.lastState?.regions.map((r) => r.id) ?? [],
      equipmentCount: this.lastState?.equipmentCatalog.length ?? 0,
      hasUnappliedDraft:
        this.draft && this.lastState?.fishing?.selection
          ? isDraftDifferentFromLive(this.draft, this.lastState.fishing.selection)
          : false,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubArt?.();
    this.unsubArt = null;
    this.unsubRouter?.();
    this.unsubRouter = null;
  }
}
