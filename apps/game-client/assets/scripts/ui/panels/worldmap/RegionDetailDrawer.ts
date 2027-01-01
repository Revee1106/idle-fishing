/**
 * FE-UI-002 B5-B Region Detail & Safe Unlock / Spot-Switch Bottom Drawer.
 *
 * Strictly positioned ABOVE `MainBottomNav` (`navTopY`) so ordinary browsing
 * NEVER covers the 5 primary navigation buttons. Only `ConfirmDialog`
 * (full-screen `BlockInputEvents`) intercepts the whole screen during unlock
 * confirmation.
 *
 * Key guarantees:
 * - Water-layer cross-section ruler (`worldmap_water_ruler` + `Graphics` diagonal
 *   fishing line & submerged drop point) reads strictly from `queryAdmission()`.
 *   NEVER recomputes `Math.hypot` or backend admission formulas!
 * - Public species clues come strictly from `queryEncyclopedia({ regionId })`
 *   using only public `SpeciesView` fields (`id`, `nameKey`, `rarity`, `discovered`,
 *   `hintKeys`, `stats?`) — never infers hidden species or internal populations.
 * - Unlock button ALWAYS opens `ConfirmDialog` bound to `(saveIdentityKey, regionId,
 *   quotedCostGold)` with exact decimal `Nat` arithmetic; revalidates inside
 *   `onConfirm`, guards double-tap, never auto-switches region on unlock success.
 * - All player-facing copy is natural Chinese (zero engineering jargon).
 */
import {
  BlockInputEvents,
  Button,
  Color,
  Graphics,
  HorizontalTextAlignment,
  Label,
  Mask,
  Node,
  ScrollView,
  Sprite,
  UITransform,
} from 'cc';
import type {
  AdmissionResult,
  CommandReply,
  RegionView,
  Result,
  Selection,
  SpeciesView,
} from '@idle-fishing/contracts';
import { formatErrorCode } from '../../../app/ErrorMessages';
import type { ShellViewState } from '../../../app/FormalAppController';
import { createLabel, createPanel, createUiNode } from '../../CodeFirstFactory';
import { HEALING_COLORS, localizeKey } from '../../GameTheme';
import type { PanelHostContext } from '../PanelTypes';
import { applyHealingSprite, createHealingButton, type HealingButtonHandle } from '../ui-kit/HealingComponents';
import type { WorldMapArtLoader } from './WorldMapArtLoader';
import {
  revalidateUnlockQuote,
  resolveSaveIdentityKey,
  validateDraftTarget,
  type WorldMapDraftStore,
} from './WorldMapDraftStore';
import {
  computeWaterRulerLayout,
  formatAdmissionFailureLines,
  formatAdmissionLineM,
  resolveWorldMapRegionStatus,
  WORLDMAP_MIN_TOUCH_SIZE,
} from './WorldMapLayoutSpec';
import { subtractNat } from './WorldMapNat';

const MAX_SPOT_BUTTONS = 6;
const DRAWER_WIDTH = 704;
const DRAWER_BODY_WIDTH = DRAWER_WIDTH - 24;
const SPOT_WIDTH = 318;
const SPOT_HEIGHT = WORLDMAP_MIN_TOUCH_SIZE;
const SPOT_ROW_PITCH = 100;
const RULER_HEIGHT = 118;
const ADMIT_CARD_HEIGHT = 104;
const CLUES_CARD_HEIGHT = 92;
const EMPTY_SPOT_HEIGHT = 56;
const SECTION_GAP = 16;
const DRAWER_PILL_WIDTH = 164;
const DRAWER_PILL_HEIGHT = 34;
const COL_ESPRESSO = new Color(74, 52, 34, 255);
const COL_MID_INK = new Color(116, 94, 68, 255);
const COL_CREAM = new Color(252, 247, 234, 252);
const COL_WOOD_BORDER = new Color(196, 152, 102, 255);
const COL_MINT_BG = new Color(236, 248, 242, 255);
const COL_MINT_INK = new Color(40, 118, 88, 255);
const COL_CORAL_BG = new Color(254, 242, 238, 255);
const COL_CORAL_INK = new Color(176, 68, 48, 255);
const COL_SOFT_CARD = new Color(244, 239, 226, 255);

function drawDrawerRoundedPill(g: Graphics, width: number, height: number, fill: Color): void {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(hw, hh);
  g.clear();
  g.fillColor = fill;
  g.roundRect(-hw, -hh, width, height, r);
  g.fill();
  g.strokeColor = new Color(255, 252, 245, 220);
  g.lineWidth = 1.8;
  g.roundRect(-hw + 1, -hh + 1, width - 2, height - 2, Math.max(2, r - 1));
  g.stroke();
}

export interface RegionDetailDrawerCallbacks {
  readonly onClose: () => void;
  readonly onGoGearWithDraft: (draft: Selection) => void;
  readonly onRegionStateChanged: () => void;
}

export class RegionDetailDrawer {
  readonly node: Node;
  private readonly ctx: PanelHostContext;
  private readonly mapArt: WorldMapArtLoader;
  private readonly draftStore: WorldMapDraftStore;
  private readonly callbacks: RegionDetailDrawerCallbacks;

  private readonly scrimNode: Node;
  private readonly cardNode: Node;
  private readonly titleLabel: Label;
  private readonly statusPillNode: Node;
  private readonly statusPillGfx: Graphics;
  private readonly statusPillLabel: Label;
  private readonly closeBtn: Node;
  private readonly bodyScrollNode: Node;
  private readonly bodyScrollView: ScrollView;
  private readonly bodyViewportNode: Node;
  private readonly bodyClipNode: Node;
  private readonly rulerWrapNode: Node;
  private readonly rulerBgSprite: Sprite;
  private readonly rulerGfx: Graphics;
  private readonly rulerOriginLabel: Label;
  private readonly rulerDistLabel: Label;
  private readonly rulerDepthLabel: Label;
  private readonly rulerReqLabel: Label;
  private readonly spotButtons: Array<{
    readonly node: Node;
    readonly bg: Sprite;
    readonly btn: Button;
    readonly title: Label;
    readonly sub: Label;
    positionId: string;
  }> = [];
  private readonly spotEmptyNode: Node;
  private readonly spotEmptyLabel: Label;
  private readonly admitCardNode: Node;
  private readonly admitBg: Sprite;
  private readonly admitTitleLabel: Label;
  private readonly admitDetailLabel: Label;
  private readonly cluesCardNode: Node;
  private readonly cluesTitleLabel: Label;
  private readonly cluesBodyLabel: Label;
  private readonly actionBarNode: Node;
  private readonly cancelBtn: HealingButtonHandle;
  private readonly primaryBtn: HealingButtonHandle;

  private openRegionId: string | null = null;
  private draftSelection: Selection | null = null;
  private lastState: ShellViewState | null = null;
  private localCommandInFlight = false;
  private disposed = false;
  private drawerMaxHeight = 640;
  private drawerBottomY = -520;
  private bodyViewportHeight = 440;
  private bodyContentHeight = 440;
  private activeSpotCount = 0;
  private drawerFeedback = '';

  constructor(
    parent: Node,
    ctx: PanelHostContext,
    mapArt: WorldMapArtLoader,
    draftStore: WorldMapDraftStore,
    callbacks: RegionDetailDrawerCallbacks
  ) {
    this.ctx = ctx;
    this.mapArt = mapArt;
    this.draftStore = draftStore;
    this.callbacks = callbacks;

    this.node = createUiNode('RegionDetailDrawerRoot', 720, 1280);
    this.node.active = false;

    // Gentle translucent backdrop strictly above bottom nav (does NOT block 5-tab bar!)
    this.scrimNode = createPanel(
      'DrawerBackdropScrim',
      720,
      900,
      new Color(46, 52, 44, 68),
      ctx.assets.whiteFrame
    );
    this.scrimNode.addComponent(BlockInputEvents);
    this.scrimNode.on('touch-end', () => this.close());
    this.node.addChild(this.scrimNode);

    this.cardNode = createPanel(
      'RegionDetailDrawerCard',
      DRAWER_WIDTH,
      this.drawerMaxHeight,
      COL_CREAM,
      ctx.assets.whiteFrame
    );
    this.cardNode.addComponent(BlockInputEvents);
    this.node.addChild(this.cardNode);

    const handle = createUiNode('DrawerDragHandle', 74, 6);
    const handleGfx = handle.addComponent(Graphics);
    handleGfx.fillColor = new Color(196, 178, 148, 255);
    handleGfx.roundRect(-37, -3, 74, 6, 3);
    handleGfx.fill();
    handle.setPosition(0, 0, 0);
    this.cardNode.addChild(handle);

    const { node: titleNode, label: titleLabel } = createLabel('DrawerRegionTitle', '水域详情', {
      fontSize: 26,
      width: 340,
      height: 40,
      hAlign: HorizontalTextAlignment.LEFT,
      color: COL_ESPRESSO,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    this.titleLabel = titleLabel;
    this.cardNode.addChild(titleNode);

    const pillNode = createUiNode('DrawerStatusPill', DRAWER_PILL_WIDTH, DRAWER_PILL_HEIGHT);
    const pillGfx = pillNode.addComponent(Graphics);
    drawDrawerRoundedPill(pillGfx, DRAWER_PILL_WIDTH, DRAWER_PILL_HEIGHT, HEALING_COLORS.mintDeep);
    this.statusPillNode = pillNode;
    this.statusPillGfx = pillGfx;
    const { node: spTxtNode, label: spTxt } = createLabel('DrawerStatusPill_Label', '', {
      fontSize: 16,
      width: 148,
      height: 28,
      hAlign: HorizontalTextAlignment.CENTER,
      color: Color.WHITE,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    this.statusPillLabel = spTxt;
    pillNode.addChild(spTxtNode);
    this.cardNode.addChild(pillNode);

    // Close button >= 88x88 logical touch target
    this.closeBtn = createUiNode('BtnDrawerClose', WORLDMAP_MIN_TOUCH_SIZE, WORLDMAP_MIN_TOUCH_SIZE);
    const closeVis = createUiNode('BtnDrawerClose_Bg', 48, 48);
    const closeGfx = closeVis.addComponent(Graphics);
    closeGfx.fillColor = COL_SOFT_CARD;
    closeGfx.circle(0, 0, 24);
    closeGfx.fill();
    closeGfx.strokeColor = new Color(214, 194, 162, 220);
    closeGfx.lineWidth = 1.5;
    closeGfx.circle(0, 0, 23);
    closeGfx.stroke();
    const { node: cxNode } = createLabel('BtnDrawerClose_Label', '×', {
      fontSize: 28,
      width: 44,
      height: 44,
      hAlign: HorizontalTextAlignment.CENTER,
      color: COL_MID_INK,
      isBold: true,
    });
    closeVis.addChild(cxNode);
    this.closeBtn.addChild(closeVis);
    const cb = this.closeBtn.addComponent(Button);
    cb.transition = Button.Transition.SCALE;
    cb.zoomScale = 0.94;
    cb.target = this.closeBtn;
    this.closeBtn.on(Button.EventType.CLICK, () => this.close());
    this.cardNode.addChild(this.closeBtn);

    // Scrollable body container (unscaled 1:1 logical hit targets with GRAPHICS_RECT clip)
    this.bodyScrollNode = createUiNode('DrawerBodyScroll', DRAWER_BODY_WIDTH, this.bodyViewportHeight);
    this.bodyScrollView = this.bodyScrollNode.addComponent(ScrollView);
    this.bodyScrollView.horizontal = false;
    this.bodyScrollView.vertical = true;
    this.bodyScrollView.inertia = true;
    this.bodyScrollView.brake = 0.75;
    this.bodyScrollView.elastic = true;
    this.bodyScrollView.bounceDuration = 0.23;
    this.cardNode.addChild(this.bodyScrollNode);

    this.bodyViewportNode = createUiNode('DrawerBodyViewport', DRAWER_BODY_WIDTH, this.bodyViewportHeight);
    const bodyMask = this.bodyViewportNode.addComponent(Mask);
    bodyMask.type = Mask.Type.GRAPHICS_RECT;
    this.bodyScrollNode.addChild(this.bodyViewportNode);

    this.bodyClipNode = createUiNode('DrawerBodyContent', DRAWER_BODY_WIDTH, this.bodyContentHeight);
    const bodyContentTf = this.bodyClipNode.getComponent(UITransform)!;
    bodyContentTf.setAnchorPoint(0.5, 1);
    this.bodyClipNode.setPosition(0, this.bodyViewportHeight / 2, 0);
    this.bodyClipNode.setScale(1, 1, 1);
    this.bodyViewportNode.addChild(this.bodyClipNode);
    this.bodyScrollView.content = this.bodyClipNode;

    // 1. Water-layer cross-section ruler + slant fishing line graphics
    const rulerWrap = createPanel(
      'DrawerWaterRuler',
      656,
      RULER_HEIGHT,
      new Color(214, 236, 234, 255),
      ctx.assets.whiteFrame
    );
    this.rulerWrapNode = rulerWrap;
    this.rulerBgSprite = rulerWrap.getComponent(Sprite)!;
    const gfxNode = createUiNode('DrawerWaterRulerGfx', 656, RULER_HEIGHT);
    this.rulerGfx = gfxNode.addComponent(Graphics);
    rulerWrap.addChild(gfxNode);

    const mkRulerLbl = (name: string, x: number, y: number, w: number, h: number, col: Color) => {
      const { node, label } = createLabel(name, '', {
        fontSize: 15,
        width: w,
        height: h,
        hAlign: HorizontalTextAlignment.CENTER,
        color: col,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      node.setPosition(x, y, 0);
      rulerWrap.addChild(node);
      return label;
    };
    const initRuler = computeWaterRulerLayout(3, 4);
    this.rulerOriginLabel = mkRulerLbl(
      'RulerOriginLabel',
      initRuler.originLabel.x,
      initRuler.originLabel.y,
      initRuler.originLabel.width,
      initRuler.originLabel.height,
      COL_ESPRESSO
    );
    this.rulerOriginLabel.string = '竿尖';
    this.rulerDistLabel = mkRulerLbl(
      'RulerDistLabel',
      initRuler.distLabel.x,
      initRuler.distLabel.y,
      initRuler.distLabel.width,
      initRuler.distLabel.height,
      COL_MINT_INK
    );
    this.rulerDepthLabel = mkRulerLbl(
      'RulerDepthLabel',
      initRuler.depthLabel.x,
      initRuler.depthLabel.y,
      initRuler.depthLabel.width,
      initRuler.depthLabel.height,
      COL_MINT_INK
    );
    this.rulerReqLabel = mkRulerLbl(
      'RulerReqLabel',
      initRuler.reqLabel.x,
      initRuler.reqLabel.y,
      initRuler.reqLabel.width,
      initRuler.reqLabel.height,
      COL_MINT_INK
    );
    this.bodyClipNode.addChild(rulerWrap);

    // 2. Dynamic Spot Selector Pills (>= 88x88 logical px, 1:1 unscaled)
    for (let i = 0; i < MAX_SPOT_BUTTONS; i += 1) {
      const sNode = createPanel(`BtnDrawerSpot_${i}`, SPOT_WIDTH, SPOT_HEIGHT, COL_MINT_BG, ctx.assets.whiteFrame);
      const sBg = sNode.getComponent(Sprite)!;
      const sBtn = sNode.addComponent(Button);
      sBtn.transition = Button.Transition.SCALE;
      sBtn.zoomScale = 0.97;
      sBtn.target = sNode;
      const { node: stN, label: stL } = createLabel(`BtnDrawerSpot_${i}_Title`, '', {
        fontSize: 18,
        width: 294,
        height: 28,
        hAlign: HorizontalTextAlignment.LEFT,
        color: COL_ESPRESSO,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      stN.setPosition(0, 16, 0);
      const { node: ssN, label: ssL } = createLabel(`BtnDrawerSpot_${i}_Sub`, '', {
        fontSize: 14,
        width: 294,
        height: 24,
        hAlign: HorizontalTextAlignment.LEFT,
        color: COL_MID_INK,
        overflow: Label.Overflow.SHRINK,
      });
      ssN.setPosition(0, -16, 0);
      sNode.addChild(stN);
      sNode.addChild(ssN);
      const entry = { node: sNode, bg: sBg, btn: sBtn, title: stL, sub: ssL, positionId: '' };
      sNode.on(Button.EventType.CLICK, () => {
        if (!entry.positionId || this.localCommandInFlight) return;
        this.selectSpot(entry.positionId);
      });
      sNode.active = false;
      this.spotButtons.push(entry);
      this.bodyClipNode.addChild(sNode);
    }

    const { node: emptyNode, label: emptyLabel } = createLabel(
      'DrawerSpotEmptyLabel',
      '该水域暂无可用钓位，请重新选择',
      {
        fontSize: 17,
        width: 632,
        height: EMPTY_SPOT_HEIGHT,
        hAlign: HorizontalTextAlignment.CENTER,
        color: COL_CORAL_INK,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      }
    );
    emptyNode.active = false;
    this.spotEmptyNode = emptyNode;
    this.spotEmptyLabel = emptyLabel;
    this.bodyClipNode.addChild(emptyNode);

    // 3. Admission Summary Card
    const admitCard = createPanel('DrawerAdmissionCard', 656, ADMIT_CARD_HEIGHT, COL_MINT_BG, ctx.assets.whiteFrame);
    this.admitCardNode = admitCard;
    this.admitBg = admitCard.getComponent(Sprite)!;
    const { node: atN, label: atL } = createLabel('DrawerAdmissionTitle', '', {
      fontSize: 19,
      width: 620,
      height: 28,
      hAlign: HorizontalTextAlignment.LEFT,
      color: COL_MINT_INK,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    atN.setPosition(0, 26, 0);
    const { node: adN, label: adL } = createLabel('DrawerAdmissionDetail', '', {
      fontSize: 15,
      lineHeight: 22,
      width: 620,
      height: 54,
      hAlign: HorizontalTextAlignment.LEFT,
      color: COL_MID_INK,
      overflow: Label.Overflow.SHRINK,
    });
    adL.verticalAlign = Label.VerticalAlign.TOP;
    adN.setPosition(0, -16, 0);
    this.admitTitleLabel = atL;
    this.admitDetailLabel = adL;
    admitCard.addChild(atN);
    admitCard.addChild(adN);
    this.bodyClipNode.addChild(admitCard);

    // 4. Public Species Clues Card (strictly from queryEncyclopedia filtered by publicRegionIds)
    const cluesCard = createPanel('DrawerSpeciesCluesCard', 656, CLUES_CARD_HEIGHT, COL_SOFT_CARD, ctx.assets.whiteFrame);
    this.cluesCardNode = cluesCard;
    const { node: ctN, label: ctL } = createLabel('DrawerCluesTitle', '可见鱼种线索', {
      fontSize: 16,
      width: 620,
      height: 24,
      hAlign: HorizontalTextAlignment.LEFT,
      color: COL_ESPRESSO,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    ctN.setPosition(0, 22, 0);
    const { node: cbN, label: cbL } = createLabel('DrawerCluesBody', '', {
      fontSize: 15,
      lineHeight: 22,
      width: 620,
      height: 48,
      hAlign: HorizontalTextAlignment.LEFT,
      color: COL_MID_INK,
      overflow: Label.Overflow.SHRINK,
    });
    cbN.setPosition(0, -14, 0);
    this.cluesTitleLabel = ctL;
    this.cluesBodyLabel = cbL;
    cluesCard.addChild(ctN);
    cluesCard.addChild(cbN);
    this.bodyClipNode.addChild(cluesCard);

    this.layoutBodySections(0);

    // 5. Fixed Bottom Action Bar (strictly above 5-tab bar, buttons >= 88 logical px height!)
    this.actionBarNode = createUiNode('DrawerActionBar', DRAWER_WIDTH - 24, 100);
    this.cancelBtn = createHealingButton(
      'BtnDrawerCancel',
      '取消',
      210,
      WORLDMAP_MIN_TOUCH_SIZE,
      'NEUTRAL',
      ctx.assets,
      () => this.close(),
      21,
      ctx.artLoader ?? null
    );
    this.cancelBtn.node.setPosition(-222, 0, 0);
    this.primaryBtn = createHealingButton(
      'BtnDrawerPrimary',
      '确认前往',
      430,
      WORLDMAP_MIN_TOUCH_SIZE,
      'MINT',
      ctx.assets,
      () => this.handlePrimaryAction(),
      21,
      ctx.artLoader ?? null
    );
    this.primaryBtn.node.setPosition(112, 0, 0);
    this.actionBarNode.addChild(this.cancelBtn.node);
    this.actionBarNode.addChild(this.primaryBtn.node);
    this.cardNode.addChild(this.actionBarNode);

    parent.addChild(this.node);
  }

  isOpen(): boolean {
    return this.node.active && this.openRegionId !== null;
  }

  getOpenRegionId(): string | null {
    return this.openRegionId;
  }

  getDraftSelection(): Selection | null {
    return this.draftSelection ? { ...this.draftSelection } : null;
  }

  private layoutBodySections(spotCount: number): void {
    const clampedCount = Math.max(0, Math.min(MAX_SPOT_BUTTONS, spotCount));
    this.activeSpotCount = clampedCount;

    let cursorY = -8;
    this.rulerWrapNode.setPosition(0, cursorY - RULER_HEIGHT / 2, 0);
    cursorY -= RULER_HEIGHT + SECTION_GAP;

    if (clampedCount === 0) {
      this.spotEmptyNode.setPosition(0, cursorY - EMPTY_SPOT_HEIGHT / 2, 0);
      cursorY -= EMPTY_SPOT_HEIGHT + SECTION_GAP;
    } else {
      const rows = Math.ceil(clampedCount / 2);
      for (let i = 0; i < clampedCount; i += 1) {
        const colIdx = i % 2;
        const rowIdx = Math.floor(i / 2);
        const y = cursorY - SPOT_HEIGHT / 2 - rowIdx * SPOT_ROW_PITCH;
        this.spotButtons[i].node.setPosition(colIdx === 0 ? -166 : 166, y, 0);
      }
      cursorY -= (rows - 1) * SPOT_ROW_PITCH + SPOT_HEIGHT + SECTION_GAP;
    }

    this.admitCardNode.setPosition(0, cursorY - ADMIT_CARD_HEIGHT / 2, 0);
    cursorY -= ADMIT_CARD_HEIGHT + 14;

    this.cluesCardNode.setPosition(0, cursorY - CLUES_CARD_HEIGHT / 2, 0);
    const cluesBottomY = cursorY - CLUES_CARD_HEIGHT;

    this.bodyContentHeight = Math.max(this.bodyViewportHeight, Math.ceil(Math.abs(cluesBottomY) + 16));
    this.bodyClipNode.getComponent(UITransform)?.setContentSize(DRAWER_BODY_WIDTH, this.bodyContentHeight);
    this.bodyClipNode.setScale(1, 1, 1);

    const topBound = this.bodyViewportHeight / 2;
    const minTopY = Math.max(topBound, this.bodyContentHeight - this.bodyViewportHeight / 2);
    const clampedY = Math.max(topBound, Math.min(minTopY, this.bodyClipNode.position.y));
    this.bodyClipNode.setPosition(0, clampedY, 0);
  }

  private resetScrollTop(): void {
    this.bodyClipNode.setPosition(0, this.bodyViewportHeight / 2, 0);
    this.bodyScrollView.scrollToTop(0);
  }

  applyGeometry(drawerMaxHeight: number, drawerBottomY: number, scrimHeight: number): void {
    this.drawerMaxHeight = Math.max(460, Math.floor(drawerMaxHeight / 2) * 2);
    this.drawerBottomY = drawerBottomY;
    this.cardNode.getComponent(UITransform)?.setContentSize(DRAWER_WIDTH, this.drawerMaxHeight);
    this.cardNode.setPosition(0, this.drawerBottomY + this.drawerMaxHeight / 2, 0);

    const safeScrimH = Math.max(400, scrimHeight);
    this.scrimNode.getComponent(UITransform)?.setContentSize(760, safeScrimH);
    this.scrimNode.setPosition(0, this.drawerBottomY + safeScrimH / 2, 0);

    const topY = this.drawerMaxHeight / 2;
    const handle = this.cardNode.getChildByName('DrawerDragHandle');
    handle?.setPosition(0, topY - 12, 0);
    this.titleLabel.node.setPosition(-DRAWER_WIDTH / 2 + 198, topY - 46, 0);
    this.statusPillNode.setPosition(120, topY - 46, 0);
    this.closeBtn.setPosition(DRAWER_WIDTH / 2 - 48, topY - 46, 0);

    this.actionBarNode.setPosition(0, -topY + 56, 0);

    const bodyTop = topY - 88;
    const bodyBottom = -topY + 112;
    this.bodyViewportHeight = Math.max(200, Math.floor(bodyTop - bodyBottom));
    const bodyCenterY = (bodyTop + bodyBottom) / 2;

    this.bodyScrollNode.getComponent(UITransform)?.setContentSize(DRAWER_BODY_WIDTH, this.bodyViewportHeight);
    this.bodyScrollNode.setPosition(0, bodyCenterY, 0);
    this.bodyViewportNode.getComponent(UITransform)?.setContentSize(DRAWER_BODY_WIDTH, this.bodyViewportHeight);
    this.bodyViewportNode.setPosition(0, 0, 0);

    this.layoutBodySections(this.activeSpotCount);
  }

  open(regionId: string, state: ShellViewState, carryDraft?: Selection | null): void {
    if (this.disposed) return;
    const region = state.regions.find((r) => r.id === regionId);
    if (!region) return;
    this.openRegionId = regionId;
    this.drawerFeedback = '';
    const live = state.fishing?.selection;
    const baseSel = carryDraft ?? live;
    if (baseSel) {
      const preferredPosId =
        carryDraft && carryDraft.regionId === regionId
          ? carryDraft.positionId
          : live && live.regionId === regionId
            ? live.positionId
            : '';
      const validPos =
        region.positions.find((p) => p.id === preferredPosId) ?? region.positions[0] ?? null;
      this.draftSelection = {
        regionId: region.id,
        positionId: validPos ? validPos.id : '',
        rodId: carryDraft?.rodId ?? baseSel.rodId,
        lineId: carryDraft?.lineId ?? baseSel.lineId,
        baitId: carryDraft?.baitId ?? baseSel.baitId,
      };
    } else {
      this.draftSelection = null;
    }
    this.node.active = true;
    this.render(state);
    this.resetScrollTop();
  }

  close(): void {
    this.openRegionId = null;
    this.draftSelection = null;
    this.drawerFeedback = '';
    this.node.active = false;
  }

  selectSpot(positionId: string): void {
    const s = this.lastState;
    if (!s || !this.openRegionId || !this.draftSelection) return;
    const region = s.regions.find((r) => r.id === this.openRegionId);
    if (!region || !region.positions.some((p) => p.id === positionId)) return;
    this.draftSelection = { ...this.draftSelection, regionId: region.id, positionId };
    this.drawerFeedback = '';
    this.render(s);
  }

  private drawRulerLine(
    distanceM: number,
    depthM: number,
    requiredLineM: number | null,
    allowed: boolean
  ): void {
    const g = this.rulerGfx;
    g.clear();
    const layout = computeWaterRulerLayout(distanceM, depthM);
    const ox = layout.originX;
    const oy = layout.originY;
    const sx = layout.landX;
    const sy = layout.landY;

    // Axis projection (cast distance horizontal + water depth vertical)
    const strokeCol = allowed
      ? new Color(34, 126, 94, 240)
      : new Color(192, 68, 48, 240);
    g.strokeColor = strokeCol;
    g.lineWidth = 2;
    g.moveTo(ox, oy);
    g.lineTo(sx, oy);
    g.lineTo(sx, sy);
    g.stroke();

    // Crisp white-backed diagonal fishing line
    g.strokeColor = new Color(255, 255, 255, 242);
    g.lineWidth = 5;
    g.moveTo(ox, oy);
    g.lineTo(sx, sy);
    g.stroke();

    g.strokeColor = strokeCol;
    g.lineWidth = 2.5;
    g.moveTo(ox, oy);
    g.lineTo(sx, sy);
    g.stroke();

    // Rod tip marker & submerged landing dot
    g.fillColor = new Color(244, 182, 68, 255);
    g.circle(ox, oy, layout.originRadius);
    g.fill();
    g.strokeColor = new Color(255, 252, 244, 235);
    g.lineWidth = 1.5;
    g.circle(ox, oy, layout.originRadius);
    g.stroke();

    g.fillColor = strokeCol;
    g.circle(sx, sy, layout.landRadius);
    g.fill();
    g.strokeColor = new Color(255, 252, 244, 235);
    g.lineWidth = 1.5;
    g.circle(sx, sy, layout.landRadius);
    g.stroke();

    // Subtle cream rounded pill backdrops strictly inside each label box for crisp legibility
    const drawBadge = (box: { readonly x: number; readonly y: number; readonly width: number; readonly height: number }) => {
      const r = box.height / 2;
      g.fillColor = new Color(253, 248, 236, 224);
      g.roundRect(box.x - box.width / 2, box.y - box.height / 2, box.width, box.height, r);
      g.fill();
      g.strokeColor = new Color(214, 196, 166, 190);
      g.lineWidth = 1;
      g.roundRect(box.x - box.width / 2, box.y - box.height / 2, box.width, box.height, r);
      g.stroke();
    };
    drawBadge(layout.originLabel);
    drawBadge(layout.distLabel);
    drawBadge(layout.depthLabel);
    drawBadge(layout.reqLabel);

    this.rulerOriginLabel.node.setPosition(layout.originLabel.x, layout.originLabel.y, 0);

    this.rulerDistLabel.node.setPosition(layout.distLabel.x, layout.distLabel.y, 0);
    this.rulerDistLabel.string = `抛距 ${distanceM}m`;
    this.rulerDistLabel.color = strokeCol.clone();

    this.rulerDepthLabel.node.setPosition(layout.depthLabel.x, layout.depthLabel.y, 0);
    this.rulerDepthLabel.string = `水深 ${depthM}m`;
    this.rulerDepthLabel.color = strokeCol.clone();

    this.rulerReqLabel.node.setPosition(layout.reqLabel.x, layout.reqLabel.y, 0);
    this.rulerReqLabel.string =
      requiredLineM !== null ? `需线 ${formatAdmissionLineM(requiredLineM)}` : '需线 -';
    this.rulerReqLabel.color = strokeCol.clone();
  }

  private queryPublicSpeciesClues(regionId: string): readonly SpeciesView[] {
    if (typeof this.ctx.controller.queryEncyclopedia !== 'function') return [];
    const res = this.ctx.controller.queryEncyclopedia({ regionId, limit: 50 });
    if (!res.ok) return [];
    return res.data.items;
  }

  private async dispatchGuarded(fn: () => Promise<Result<CommandReply>>): Promise<void> {
    if (this.localCommandInFlight || this.disposed) return;
    this.localCommandInFlight = true;
    if (this.lastState) this.render(this.lastState);
    try {
      const reply = await fn();
      if (reply.ok === false) {
        this.drawerFeedback = formatErrorCode(reply.error.code);
      } else {
        this.drawerFeedback = '';
      }
    } finally {
      this.localCommandInFlight = false;
      if (!this.disposed && this.lastState) {
        this.render(this.lastState);
        this.callbacks.onRegionStateChanged();
      }
    }
  }

  private requestUnlockRegion(region: RegionView, state: ShellViewState): void {
    if (this.localCommandInFlight || this.disposed) return;
    const status = resolveWorldMapRegionStatus(region, state.fishing?.selection.regionId, state.player?.gold);
    if (!status.canRequestUnlock) return;

    const saveKey = resolveSaveIdentityKey(state);
    const binding = this.draftStore.beginUnlockQuote(saveKey, region.id, region.cost);
    const curGold = state.player?.gold ?? '0';
    const remGold = subtractNat(curGold, region.cost) ?? '0';
    const rName = localizeKey(region.nameKey);

    this.ctx.dialog.showConfirm({
      title: `确认解锁「${rName}」？`,
      body: [
        `消耗金币：${region.cost} 金`,
        `当前余额：${curGold} 金`,
        `解锁后剩余：${remGold} 金`,
        '',
        '解锁后暂不自动切换当前钓场。',
      ].join('\n'),
      confirmLabel: `确认解锁 (${region.cost}金)`,
      cancelLabel: '取消',
      danger: false,
      isSafety: false,
      iconKey: 'b4_icon_coin',
      onCancel: () => {
        if (this.draftStore.getActiveUnlockToken() === binding.token) {
          this.draftStore.invalidateUnlockQuote();
        }
      },
      onConfirm: () => {
        if (this.disposed || this.localCommandInFlight) return;
        const liveState = this.lastState;
        if (!liveState) return;
        const check = revalidateUnlockQuote(binding, liveState, this.draftStore.getActiveUnlockToken());
        this.draftStore.invalidateUnlockQuote();
        if (check.valid === false) {
          this.drawerFeedback = check.reason;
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

  private handlePrimaryAction(): void {
    const s = this.lastState;
    if (!s || !this.openRegionId || this.localCommandInFlight || !this.primaryBtn.button.interactable) return;
    const region = s.regions.find((r) => r.id === this.openRegionId);
    if (!region) {
      this.drawerFeedback = '所选水域暂不可用，请重新选择';
      this.render(s);
      return;
    }

    if (!region.unlocked) {
      this.requestUnlockRegion(region, s);
      return;
    }

    const validation = validateDraftTarget(this.draftSelection, s.regions);
    if (validation.valid === false) {
      this.draftSelection = null;
      this.drawerFeedback = validation.message;
      this.render(s);
      return;
    }

    const admit: AdmissionResult = this.ctx.controller.queryAdmission(validation.selection);
    if (!admit.allowed) {
      // Carry full Selection draft to gear page (NO silent mutation!)
      const saveKey = resolveSaveIdentityKey(s);
      this.draftStore.setDraft(validation.selection, this.draftStore.getOrigin(), saveKey);
      this.callbacks.onGoGearWithDraft(validation.selection);
      return;
    }

    const live = s.fishing?.selection;
    if (!live || !s.canDispatchBusinessCommands) return;
    const sel = validation.selection;
    if (sel.regionId !== live.regionId) {
      void this.dispatchGuarded(() =>
        this.ctx.controller.dispatchCommand({
          type: 'CHANGE_REGION',
          regionId: sel.regionId,
          selection: sel,
        })
      );
    } else {
      void this.dispatchGuarded(() =>
        this.ctx.controller.dispatchCommand({
          type: 'CHANGE_SELECTION',
          selection: sel,
        })
      );
    }
  }

  render(state: ShellViewState): void {
    this.lastState = state;
    if (!this.openRegionId) return;

    const region = state.regions.find((r) => r.id === this.openRegionId);
    if (!region) {
      // Region disappeared (hidden / save switch): close cleanly without silent substitute
      this.draftStore.invalidateUnlockQuote();
      this.close();
      return;
    }

    applyHealingSprite(
      this.rulerBgSprite,
      this.mapArt.getFrame('worldmap_water_ruler'),
      this.ctx.assets.whiteFrame,
      new Color(214, 236, 234, 255),
      false
    );

    const liveSel = state.fishing?.selection ?? null;
    const status = resolveWorldMapRegionStatus(region, liveSel?.regionId, state.player?.gold);
    this.titleLabel.string = localizeKey(region.nameKey);
    this.statusPillLabel.string = status.pillText;
    const pillColor =
      status.kind === 'CURRENT'
        ? new Color(52, 168, 134, 255)
        : status.kind === 'UNLOCKED'
          ? new Color(126, 176, 105, 255)
          : status.kind === 'CAN_UNLOCK'
            ? new Color(229, 164, 54, 255)
            : status.kind === 'INSUFFICIENT_GOLD'
              ? new Color(212, 122, 100, 255)
              : new Color(154, 141, 123, 255);
    drawDrawerRoundedPill(this.statusPillGfx, DRAWER_PILL_WIDTH, DRAWER_PILL_HEIGHT, pillColor);

    // Validate active draft position (clear if invalid — NEVER silently substitute!)
    let selectedPos = this.draftSelection
      ? region.positions.find((p) => p.id === this.draftSelection!.positionId) ?? null
      : null;
    if (region.positions.length === 0) {
      selectedPos = null;
      if (this.draftSelection) this.draftSelection = { ...this.draftSelection, positionId: '' };
    }

    // Spot selector pills (dynamic vertical flow inside unscaled ScrollView content)
    this.spotEmptyNode.active = region.positions.length === 0;
    const count = Math.min(MAX_SPOT_BUTTONS, region.positions.length);
    for (let i = 0; i < MAX_SPOT_BUTTONS; i += 1) {
      const slot = this.spotButtons[i];
      if (i >= count) {
        slot.node.active = false;
        slot.positionId = '';
        continue;
      }
      const pos = region.positions[i];
      slot.node.active = true;
      slot.positionId = pos.id;
      const isLiveSpot = Boolean(
        liveSel && liveSel.regionId === region.id && liveSel.positionId === pos.id
      );
      const isPicked = Boolean(selectedPos && selectedPos.id === pos.id);
      slot.bg.color = (isPicked ? (pos.admitted ? COL_MINT_BG : COL_CORAL_BG) : COL_SOFT_CARD).clone();
      const marker = isLiveSpot ? '● ' : isPicked ? '★ ' : '';
      slot.title.string = `${marker}${localizeKey(pos.id)}`;
      slot.title.color = (isPicked && !pos.admitted ? COL_CORAL_INK : COL_ESPRESSO).clone();
      slot.sub.string = `抛距 ${pos.distanceM}m · 水深 ${pos.depthM}m${isLiveSpot ? '（当前生效）' : ''}`;
      slot.btn.interactable = !this.localCommandInFlight;
    }
    this.layoutBodySections(count);

    // Admission preview (strictly backend queryAdmission — zero frontend recalculation!)
    let admit: AdmissionResult | null = null;
    if (selectedPos && this.draftSelection) {
      admit = this.ctx.controller.queryAdmission({
        ...this.draftSelection,
        regionId: region.id,
        positionId: selectedPos.id,
      });
      this.drawRulerLine(selectedPos.distanceM, selectedPos.depthM, admit.requiredLineM, admit.allowed);
    } else {
      this.drawRulerLine(0, 0, null, false);
    }

    // Admission card text
    if (!region.unlocked) {
      this.admitBg.color = status.canRequestUnlock ? new Color(254, 246, 224, 255) : COL_SOFT_CARD;
      this.admitTitleLabel.string = this.drawerFeedback || status.detailHint;
      this.admitTitleLabel.color = status.canRequestUnlock ? new Color(166, 108, 28, 255) : COL_ESPRESSO;
      this.admitDetailLabel.string = selectedPos
        ? `预览钓位：抛距 ${selectedPos.distanceM}m · 水深 ${selectedPos.depthM}m · 解锁后可查看并切换`
        : '解锁后即可查看完整钓位并前往垂钓';
    } else if (!selectedPos || !this.draftSelection || !admit) {
      this.admitBg.color = COL_CORAL_BG;
      this.admitTitleLabel.string = this.drawerFeedback || '所选钓位暂不可用，请重新选择';
      this.admitTitleLabel.color = COL_CORAL_INK;
      this.admitDetailLabel.string = '请选择有效钓位后再确认切换。';
    } else if (admit.allowed) {
      this.admitBg.color = COL_MINT_BG;
      this.admitTitleLabel.string =
        this.drawerFeedback || `√ 当前装备可钓 · 需线 ${formatAdmissionLineM(admit.requiredLineM)}`;
      this.admitTitleLabel.color = COL_MINT_INK;
      this.admitDetailLabel.string = `可用线长 ${formatAdmissionLineM(admit.effectiveLineM)} · 确认切换后将重新抛竿`;
    } else {
      this.admitBg.color = COL_CORAL_BG;
      this.admitTitleLabel.string = this.drawerFeedback || '× 装备暂未达标，可前往换装';
      this.admitTitleLabel.color = COL_CORAL_INK;
      this.admitDetailLabel.string = formatAdmissionFailureLines(
        admit,
        selectedPos.distanceM,
        selectedPos.depthM
      ).join('  ');
    }

    // Species clues (public projection only)
    const clues = this.queryPublicSpeciesClues(region.id);
    if (clues.length > 0) {
      this.cluesTitleLabel.string = `可见鱼种线索（${clues.length} 种）`;
      this.cluesBodyLabel.string = clues
        .slice(0, 4)
        .map((c) => {
          const name = localizeKey(c.nameKey);
          if (c.discovered) return name;
          const hint = c.hintKeys.length > 0 ? localizeKey(c.hintKeys[0]) : '未发现';
          return `${name}（${hint}）`;
        })
        .join(' · ');
    } else {
      this.cluesTitleLabel.string = '可见鱼种线索';
      this.cluesBodyLabel.string = '当前暂无公开鱼种线索。';
    }

    // Fixed action buttons
    this.cancelBtn.setVariant(!this.localCommandInFlight, 'NEUTRAL', '取消');
    if (this.localCommandInFlight) {
      this.primaryBtn.setVariant(false, 'DISABLED', '处理中…');
    } else if (!region.unlocked) {
      if (status.canRequestUnlock && state.canDispatchBusinessCommands) {
        this.primaryBtn.setVariant(true, 'GOLD', `解锁地区 (${region.cost}金)`);
      } else {
        this.primaryBtn.setVariant(false, 'DISABLED', status.pillText);
      }
    } else if (!selectedPos || !this.draftSelection || !admit) {
      this.primaryBtn.setVariant(false, 'DISABLED', '请先选择钓位');
    } else if (!admit.allowed) {
      this.primaryBtn.setVariant(true, 'GOLD', '去换装 >');
    } else if (
      liveSel &&
      liveSel.regionId === region.id &&
      liveSel.positionId === selectedPos.id
    ) {
      this.primaryBtn.setVariant(false, 'DISABLED', '当前所在钓位');
    } else {
      const label =
        liveSel && liveSel.regionId === region.id ? '确认切换钓位' : '确认前往钓场';
      this.primaryBtn.setVariant(state.canDispatchBusinessCommands, 'MINT', label);
    }
  }

  getSnapshot(): Record<string, unknown> {
    return {
      open: this.isOpen(),
      openRegionId: this.openRegionId,
      draftSelection: this.draftSelection ? { ...this.draftSelection } : null,
      primaryLabel: this.primaryBtn.label.string,
      primaryEnabled: this.primaryBtn.button.interactable,
      admitTitle: this.admitTitleLabel.string,
      admitDetail: this.admitDetailLabel.string,
      cluesBody: this.cluesBodyLabel.string,
      feedback: this.drawerFeedback,
      localCommandInFlight: this.localCommandInFlight,
      drawerMaxHeight: this.drawerMaxHeight,
      drawerBottomY: this.drawerBottomY,
      bodyViewportHeight: this.bodyViewportHeight,
      bodyContentHeight: this.bodyContentHeight,
      scrollable: this.bodyContentHeight > this.bodyViewportHeight + 1,
      bodyScale: this.bodyClipNode.scale.y,
      spotCount: this.activeSpotCount,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.close();
  }
}
