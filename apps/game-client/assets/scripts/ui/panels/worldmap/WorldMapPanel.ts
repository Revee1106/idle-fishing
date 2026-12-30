/**
 * FE-UI-002 B5-B World Map Panel (Phase 1: R1 `01-map-2-public.png` visual target).
 *
 * Key guarantees:
 * - Full-bleed 5-region watershed watercolor backdrop (`worldmap_valley_base.png`)
 *   loaded lazily via `WorldMapArtLoader` with isotropic Cover scaling (`GAP-01` errata).
 * - Dynamic light-wood signposts + separate lower status pills generated STRICTLY
 *   from public `state.regions` (zero hardcoded 2-region limit, zero unlaunched leaks,
 *   zero hidden region leaks before discovery).
 * - Any public region returned by `regions()` without a dedicated map anchor
 *   automatically renders in `WorldMapFallbackBar` right above the 5-tab bar so it
 *   always remains reachable.
 * - Loading failure / slow network degrades cleanly to a playable warm-paper region
 *   card list + `重试加载地图` button (never white-screens or blocks core play).
 * - Preserves 5-tab bottom navigation (`MainBottomNav` anchored identically to home)
 *   and clear top-left two-row cream pills (`← 返回垂钓` / `← 返回钓具`, `Lv.X  Y金`).
 */
import {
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
import type { RegionView, Selection } from '@idle-fishing/contracts';
import type { ShellViewState } from '../../../app/FormalAppController';
import { createLabel, createPanel, createUiNode } from '../../CodeFirstFactory';
import { HEALING_COLORS, localizeKey } from '../../GameTheme';
import { PANEL_HEIGHT, PANEL_WIDTH, type GamePanel, type PanelHostContext } from '../PanelTypes';
import { applyHealingSprite, createHealingButton, type HealingButtonHandle } from '../ui-kit/HealingComponents';
import type { B5AOverlayViewport } from '../b5a/FullscreenLayoutSpec';
import { RegionDetailDrawer } from './RegionDetailDrawer';
import { WorldMapArtLoader } from './WorldMapArtLoader';
import { resolveSaveIdentityKey, WorldMapDraftStore } from './WorldMapDraftStore';
import {
  computeWorldMapChromeLayout,
  computeWorldMapCoverTransform,
  mapAnchorToLocal,
  partitionPublicRegions,
  resolveWorldMapRegionStatus,
  WORLDMAP_MIN_TOUCH_SIZE,
  type WorldMapAnchor,
  type WorldMapCoverTransform,
} from './WorldMapLayoutSpec';

const MAX_MAP_MARKERS = 8;
const MAX_FALLBACK_LIST_ITEMS = 6;
const DEGRADE_CARD_WIDTH = 656;
const DEGRADE_ROW_WIDTH = 580;
const DEGRADE_ROW_HEIGHT = WORLDMAP_MIN_TOUCH_SIZE;
const DEGRADE_ROW_PITCH = 100;
const DEGRADE_CONTENT_WIDTH = 612;
const COL_CREAM = new Color(252, 247, 234, 252);
const COL_WOOD_FRAME = new Color(196, 152, 102, 255);
const COL_WOOD_INNER = new Color(250, 242, 224, 255);
const COL_ESPRESSO = new Color(74, 52, 34, 255);

interface MapMarkerWidgets {
  readonly root: Node;
  readonly btn: Button;
  readonly titleLabel: Label;
  readonly pillBg: Sprite;
  readonly pillLabel: Label;
  regionId: string;
}

export interface WorldMapPanelOptions {
  readonly artLoader?: WorldMapArtLoader;
  readonly draftStore?: WorldMapDraftStore;
  readonly extraAnchors?: Readonly<Record<string, WorldMapAnchor>>;
  readonly onNavigateBack?: () => void;
  readonly onGoGearWithDraft?: (draft: Selection) => void;
}

export class WorldMapPanel implements GamePanel {
  readonly id = 'worldmap' as const;
  readonly node: Node;
  readonly artLoader: WorldMapArtLoader;
  readonly draftStore: WorldMapDraftStore;
  readonly drawer: RegionDetailDrawer;

  private readonly ctx: PanelHostContext;
  private readonly ownsArtLoader: boolean;
  private readonly ownsDraftStore: boolean;
  private readonly extraAnchors?: Readonly<Record<string, WorldMapAnchor>>;
  private readonly onNavigateBack?: () => void;
  private readonly onGoGearWithDraft?: (draft: Selection) => void;

  private readonly mapBgNode: Node;
  private readonly mapBgSprite: Sprite;
  private readonly rippleNode: Node;
  private readonly rippleGfx: Graphics;
  private readonly bobberNode: Node;
  private readonly bobberSprite: Sprite;

  private readonly backBtnNode: Node;
  private readonly backBtnLabel: Label;
  private readonly statPillNode: Node;
  private readonly statLevelLabel: Label;
  private readonly statCoinSprite: Sprite;
  private readonly statGoldLabel: Label;

  private readonly markers: MapMarkerWidgets[] = [];
  private readonly fallbackBarNode: Node;
  private readonly fallbackBarBtn: Button;
  private readonly fallbackBarLabel: Label;
  private fallbackTargetRegionId: string | null = null;

  private readonly degradeOverlayNode: Node;
  private readonly degradeStatusLabel: Label;
  private readonly degradeScrollNode: Node;
  private readonly degradeScrollView: ScrollView;
  private readonly degradeViewportNode: Node;
  private readonly degradeContentNode: Node;
  private readonly retryBtn: HealingButtonHandle;
  private readonly degradeListRows: Array<{
    readonly node: Node;
    readonly btn: Button;
    readonly label: Label;
    regionId: string;
  }> = [];
  private degradeCardHeight = 580;
  private degradeViewportHeight = 360;
  private degradeActiveRowCount = 0;

  private lastState: ShellViewState | null = null;
  private lastViewport: B5AOverlayViewport | null = null;
  private lastNavTopY = -528;
  private lastCover: WorldMapCoverTransform | null = null;
  private unsubArt: (() => void) | null = null;
  private unsubKit: (() => void) | null = null;
  private disposed = false;

  constructor(ctx: PanelHostContext, options: WorldMapPanelOptions = {}) {
    this.ctx = ctx;
    if (options.artLoader) {
      this.artLoader = options.artLoader;
      this.ownsArtLoader = false;
    } else {
      this.artLoader = new WorldMapArtLoader();
      this.ownsArtLoader = true;
    }
    if (options.draftStore) {
      this.draftStore = options.draftStore;
      this.ownsDraftStore = false;
    } else if (ctx.worldMapDraftStore) {
      this.draftStore = ctx.worldMapDraftStore;
      this.ownsDraftStore = false;
    } else {
      this.draftStore = new WorldMapDraftStore();
      this.ownsDraftStore = true;
    }
    this.extraAnchors = options.extraAnchors;
    this.onNavigateBack = options.onNavigateBack;
    this.onGoGearWithDraft = options.onGoGearWithDraft;

    this.node = createUiNode('WorldMapPanel', PANEL_WIDTH, PANEL_HEIGHT);

    // 1. Full-bleed cover-scaled base map sprite (warm paper backing until loaded)
    this.mapBgNode = createPanel(
      'WorldMapBaseBg',
      760,
      1600,
      new Color(238, 244, 236, 255),
      ctx.assets.whiteFrame
    );
    this.mapBgSprite = this.mapBgNode.getComponent(Sprite)!;
    this.node.addChild(this.mapBgNode);

    // 2. Natural water-surface ripples + floating bobber for current mapped region
    this.rippleNode = createUiNode('WorldMapPondRipples', 140, 64);
    this.rippleGfx = this.rippleNode.addComponent(Graphics);
    this.rippleNode.active = false;
    this.node.addChild(this.rippleNode);

    this.bobberNode = createUiNode('WorldMapCurrentBobber', 28, 36);
    this.bobberSprite = this.bobberNode.addComponent(Sprite);
    this.bobberSprite.type = Sprite.Type.SIMPLE;
    this.bobberSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.bobberNode.active = false;
    this.node.addChild(this.bobberNode);

    // 3. Dynamic wood-frame region signposts + separate lower status pills
    for (let i = 0; i < MAX_MAP_MARKERS; i += 1) {
      const root = createUiNode(`WorldMapMarker_${i}`, 184, 108);
      const btn = root.addComponent(Button);
      btn.transition = Button.Transition.SCALE;
      btn.zoomScale = 0.96;
      btn.target = root;

      const post = createPanel(`WorldMapMarker_${i}_Post`, 10, 62, COL_WOOD_FRAME, ctx.assets.whiteFrame);
      post.setPosition(0, -4, 0);
      root.addChild(post);

      const frame = createPanel(`WorldMapMarker_${i}_Frame`, 164, 52, COL_WOOD_FRAME, ctx.assets.whiteFrame);
      frame.setPosition(0, 18, 0);
      const inner = createPanel(`WorldMapMarker_${i}_Inner`, 152, 40, COL_WOOD_INNER, ctx.assets.whiteFrame);
      frame.addChild(inner);
      const { node: titleNode, label: titleLabel } = createLabel(`WorldMapMarker_${i}_Title`, '', {
        fontSize: 22,
        width: 144,
        height: 34,
        hAlign: HorizontalTextAlignment.CENTER,
        color: COL_ESPRESSO,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      inner.addChild(titleNode);
      root.addChild(frame);

      const pill = createPanel(`WorldMapMarker_${i}_Pill`, 156, 32, new Color(52, 168, 134, 255), ctx.assets.whiteFrame);
      pill.setPosition(0, -28, 0);
      const pillBg = pill.getComponent(Sprite)!;
      const { node: pTxtN, label: pillLabel } = createLabel(`WorldMapMarker_${i}_PillLabel`, '', {
        fontSize: 16,
        width: 144,
        height: 26,
        hAlign: HorizontalTextAlignment.CENTER,
        color: Color.WHITE,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      pill.addChild(pTxtN);
      root.addChild(pill);

      const entry: MapMarkerWidgets = {
        root,
        btn,
        titleLabel,
        pillBg,
        pillLabel,
        regionId: '',
      };
      root.on(Button.EventType.CLICK, () => {
        if (!entry.regionId || !this.lastState) return;
        this.openRegionDrawer(entry.regionId);
      });
      root.active = false;
      this.markers.push(entry);
      this.node.addChild(root);
    }

    // 4. Playable Warm-Paper Fallback Overlay (shown ONLY while LOADING / FAILED)
    this.degradeOverlayNode = createPanel(
      'WorldMapDegradeCard',
      DEGRADE_CARD_WIDTH,
      this.degradeCardHeight,
      COL_CREAM,
      ctx.assets.whiteFrame
    );
    const { node: dgTitleN, label: dgTitleL } = createLabel('WorldMapDegradeStatus', '正在展开水彩地图…', {
      fontSize: 22,
      width: 600,
      height: 36,
      hAlign: HorizontalTextAlignment.CENTER,
      color: COL_ESPRESSO,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    this.degradeStatusLabel = dgTitleL;
    this.degradeOverlayNode.addChild(dgTitleN);

    this.degradeScrollNode = createUiNode('WorldMapDegradeScroll', DEGRADE_CONTENT_WIDTH, this.degradeViewportHeight);
    this.degradeScrollView = this.degradeScrollNode.addComponent(ScrollView);
    this.degradeScrollView.horizontal = false;
    this.degradeScrollView.vertical = true;
    this.degradeScrollView.inertia = true;
    this.degradeScrollView.brake = 0.75;
    this.degradeScrollView.elastic = true;
    this.degradeScrollView.bounceDuration = 0.23;
    this.degradeOverlayNode.addChild(this.degradeScrollNode);

    this.degradeViewportNode = createUiNode('WorldMapDegradeViewport', DEGRADE_CONTENT_WIDTH, this.degradeViewportHeight);
    const degradeMask = this.degradeViewportNode.addComponent(Mask);
    degradeMask.type = Mask.Type.GRAPHICS_RECT;
    this.degradeScrollNode.addChild(this.degradeViewportNode);

    this.degradeContentNode = createUiNode('WorldMapDegradeContent', DEGRADE_CONTENT_WIDTH, this.degradeViewportHeight);
    this.degradeContentNode.getComponent(UITransform)!.setAnchorPoint(0.5, 1);
    this.degradeContentNode.setPosition(0, this.degradeViewportHeight / 2, 0);
    this.degradeContentNode.setScale(1, 1, 1);
    this.degradeViewportNode.addChild(this.degradeContentNode);
    this.degradeScrollView.content = this.degradeContentNode;

    for (let i = 0; i < MAX_FALLBACK_LIST_ITEMS; i += 1) {
      const row = createPanel(
        `WorldMapDegradeRow_${i}`,
        DEGRADE_ROW_WIDTH,
        DEGRADE_ROW_HEIGHT,
        new Color(244, 239, 226, 255),
        ctx.assets.whiteFrame
      );
      row.setPosition(0, -8 - DEGRADE_ROW_HEIGHT / 2 - i * DEGRADE_ROW_PITCH, 0);
      const rBtn = row.addComponent(Button);
      rBtn.transition = Button.Transition.SCALE;
      rBtn.zoomScale = 0.98;
      rBtn.target = row;
      const { node: rlN, label: rlL } = createLabel(`WorldMapDegradeRow_${i}_Label`, '', {
        fontSize: 19,
        width: 540,
        height: 52,
        hAlign: HorizontalTextAlignment.LEFT,
        color: COL_ESPRESSO,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      row.addChild(rlN);
      const rEntry = { node: row, btn: rBtn, label: rlL, regionId: '' };
      row.on(Button.EventType.CLICK, () => {
        if (rEntry.regionId) this.openRegionDrawer(rEntry.regionId);
      });
      row.active = false;
      this.degradeListRows.push(rEntry);
      this.degradeContentNode.addChild(row);
    }

    this.retryBtn = createHealingButton(
      'BtnWorldMapRetry',
      '重试加载地图',
      280,
      WORLDMAP_MIN_TOUCH_SIZE,
      'GOLD',
      ctx.assets,
      () => this.artLoader.retry(),
      20,
      ctx.artLoader ?? null
    );
    this.degradeOverlayNode.addChild(this.retryBtn.node);
    this.degradeOverlayNode.active = false;
    this.node.addChild(this.degradeOverlayNode);
    this.layoutDegradeCard();

    // 5. Accessible Fallback Entry Bar for discovered/unmapped public regions
    this.fallbackBarNode = createPanel(
      'WorldMapFallbackBar',
      660,
      WORLDMAP_MIN_TOUCH_SIZE,
      COL_CREAM,
      ctx.assets.whiteFrame
    );
    this.fallbackBarBtn = this.fallbackBarNode.addComponent(Button);
    this.fallbackBarBtn.transition = Button.Transition.SCALE;
    this.fallbackBarBtn.zoomScale = 0.98;
    this.fallbackBarBtn.target = this.fallbackBarNode;
    const { node: fbLblN, label: fbLbl } = createLabel('WorldMapFallbackBar_Label', '', {
      fontSize: 20,
      width: 620,
      height: 44,
      hAlign: HorizontalTextAlignment.CENTER,
      color: new Color(66, 52, 92, 255),
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    this.fallbackBarLabel = fbLbl;
    this.fallbackBarNode.addChild(fbLblN);
    this.fallbackBarNode.on(Button.EventType.CLICK, () => {
      if (this.fallbackTargetRegionId) {
        this.openRegionDrawer(this.fallbackTargetRegionId);
      }
    });
    this.fallbackBarNode.active = false;
    this.node.addChild(this.fallbackBarNode);

    // 6. Faithful scheme-a-04 two-row top-left cream pills (clear of WeChat capsule!)
    this.backBtnNode = createPanel('BtnWorldMapBack', 216, WORLDMAP_MIN_TOUCH_SIZE, COL_CREAM, ctx.assets.whiteFrame);
    const backBtn = this.backBtnNode.addComponent(Button);
    backBtn.transition = Button.Transition.SCALE;
    backBtn.zoomScale = 0.96;
    backBtn.target = this.backBtnNode;
    const { node: bTxtN, label: bTxt } = createLabel('BtnWorldMapBack_Label', '← 返回垂钓', {
      fontSize: 23,
      width: 192,
      height: 44,
      hAlign: HorizontalTextAlignment.CENTER,
      color: COL_ESPRESSO,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    this.backBtnLabel = bTxt;
    this.backBtnNode.addChild(bTxtN);
    this.backBtnNode.on(Button.EventType.CLICK, () => {
      if (this.drawer.isOpen()) {
        this.drawer.close();
        return;
      }
      this.handleBackNavigation();
    });
    this.node.addChild(this.backBtnNode);

    this.statPillNode = createPanel('WorldMapStatPill', 248, 52, COL_CREAM, ctx.assets.whiteFrame);
    const { node: lvN, label: lvL } = createLabel('WorldMapStatLv', 'Lv.-', {
      fontSize: 21,
      width: 72,
      height: 36,
      hAlign: HorizontalTextAlignment.CENTER,
      color: COL_ESPRESSO,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    lvN.setPosition(-78, 0, 0);
    const coinN = createUiNode('WorldMapStatCoin', 28, 28);
    coinN.setPosition(-28, 0, 0);
    this.statCoinSprite = coinN.addComponent(Sprite);
    this.statCoinSprite.type = Sprite.Type.SIMPLE;
    this.statCoinSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    const { node: gN, label: gL } = createLabel('WorldMapStatGold', '- 金', {
      fontSize: 21,
      width: 120,
      height: 36,
      hAlign: HorizontalTextAlignment.LEFT,
      color: COL_ESPRESSO,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    gN.setPosition(52, 0, 0);
    this.statLevelLabel = lvL;
    this.statGoldLabel = gL;
    this.statPillNode.addChild(lvN);
    this.statPillNode.addChild(coinN);
    this.statPillNode.addChild(gN);
    this.node.addChild(this.statPillNode);

    // 7. Embedded Region Detail Drawer (strictly above bottom 5-tab nav!)
    this.drawer = new RegionDetailDrawer(this.node, ctx, this.artLoader, this.draftStore, {
      onClose: () => {
        if (this.lastState) this.render(this.lastState);
      },
      onGoGearWithDraft: (draft) => {
        this.drawer.close();
        if (this.onGoGearWithDraft) {
          this.onGoGearWithDraft(draft);
        } else {
          this.ctx.router.navigate('gear');
        }
      },
      onRegionStateChanged: () => {
        if (this.lastState) this.render(this.lastState);
      },
    });

    this.unsubArt = this.artLoader.subscribe(() => {
      if (this.disposed || !this.lastState) return;
      this.render(this.lastState);
    });
    if (ctx.artLoader) {
      this.unsubKit = ctx.artLoader.subscribe(() => {
        if (this.disposed || !this.lastState) return;
        this.render(this.lastState);
      });
    }
  }

  onEnterWorldMap(): void {
    this.artLoader.ensureLoaded();
    if (this.lastState) this.render(this.lastState);
  }

  onLeaveWorldMap(preserveDraft: boolean): void {
    this.drawer.close();
    this.draftStore.invalidateUnlockQuote();
    if (!preserveDraft) {
      this.draftStore.clearDraft();
    }
  }

  handleBackNavigation(): void {
    this.drawer.close();
    this.draftStore.invalidateUnlockQuote();
    if (this.onNavigateBack) {
      this.onNavigateBack();
      return;
    }
    const origin = this.draftStore.getOrigin();
    this.ctx.router.navigate(origin === 'gear' ? 'gear' : 'home');
  }

  private layoutDegradeCard(): void {
    const topY = this.degradeCardHeight / 2;
    this.degradeOverlayNode.getComponent(UITransform)?.setContentSize(DEGRADE_CARD_WIDTH, this.degradeCardHeight);
    this.degradeStatusLabel.node.setPosition(0, topY - 34, 0);
    this.retryBtn.node.setPosition(0, -topY + 56, 0);

    const listTop = topY - 68;
    const listBottom = -topY + 112;
    this.degradeViewportHeight = Math.max(120, Math.floor(listTop - listBottom));
    const listCenterY = (listTop + listBottom) / 2;

    this.degradeScrollNode.getComponent(UITransform)?.setContentSize(DEGRADE_CONTENT_WIDTH, this.degradeViewportHeight);
    this.degradeScrollNode.setPosition(0, listCenterY, 0);
    this.degradeViewportNode.getComponent(UITransform)?.setContentSize(DEGRADE_CONTENT_WIDTH, this.degradeViewportHeight);
    this.degradeViewportNode.setPosition(0, 0, 0);

    const contentH = Math.max(
      this.degradeViewportHeight,
      this.degradeActiveRowCount * DEGRADE_ROW_PITCH + 8
    );
    this.degradeContentNode.getComponent(UITransform)?.setContentSize(DEGRADE_CONTENT_WIDTH, contentH);
    this.degradeContentNode.setScale(1, 1, 1);

    const topBound = this.degradeViewportHeight / 2;
    const minTopY = Math.max(topBound, contentH - this.degradeViewportHeight / 2);
    const clampedY = Math.max(topBound, Math.min(minTopY, this.degradeContentNode.position.y));
    this.degradeContentNode.setPosition(0, clampedY, 0);
  }

  openRegionDrawer(regionId: string): void {
    const s = this.lastState;
    if (!s) return;
    const carry = this.draftStore.getDraft(resolveSaveIdentityKey(s))?.selection ?? null;
    this.drawer.open(regionId, s, carry);
    this.degradeOverlayNode.active = false;
    this.positionMarkers(s);
  }

  applyViewport(vp: B5AOverlayViewport, navTopY: number): void {
    this.lastViewport = vp;
    this.lastNavTopY = navTopY;

    const cover = computeWorldMapCoverTransform(vp);
    this.lastCover = cover;
    this.mapBgNode.getComponent(UITransform)?.setContentSize(cover.drawnWidth, cover.drawnHeight);
    this.mapBgNode.setPosition(cover.centerX, cover.centerY, 0);

    const chrome = computeWorldMapChromeLayout(vp, navTopY);
    this.backBtnNode.setPosition(chrome.backPillX, chrome.backPillY, 0);
    this.statPillNode.setPosition(chrome.statPillX, chrome.statPillY, 0);
    this.fallbackBarNode.getComponent(UITransform)?.setContentSize(
      chrome.fallbackBarWidth,
      chrome.fallbackBarHeight
    );
    this.fallbackBarNode.setPosition(vp.coverCenterX, chrome.fallbackBarY, 0);

    const statPillBottom = chrome.statPillY - chrome.statPillHeight / 2;
    const degradeMaxTop = statPillBottom - 12;
    const degradeMinBottom = navTopY + 12;
    const availDegradeH = Math.max(320, degradeMaxTop - degradeMinBottom);
    this.degradeCardHeight = Math.floor(Math.min(640, availDegradeH) / 2) * 2;
    this.degradeOverlayNode.setPosition(vp.coverCenterX, (degradeMaxTop + degradeMinBottom) / 2, 0);
    this.layoutDegradeCard();

    const scrimH = Math.max(400, vp.visibleTop - navTopY);
    this.drawer.applyGeometry(chrome.drawerMaxHeight, chrome.drawerBottomY, scrimH);

    if (this.lastState) this.positionMarkers(this.lastState);
  }

  private drawSoftRipples(): void {
    const g = this.rippleGfx;
    g.clear();
    const rings: readonly [number, number, number][] = [
      [18, 7, 175],
      [34, 13, 120],
      [52, 20, 70],
    ];
    for (const [rx, ry, alpha] of rings) {
      g.strokeColor = new Color(248, 253, 252, alpha);
      g.lineWidth = 2;
      g.ellipse(0, 0, rx, ry);
      g.stroke();
    }
  }

  private positionMarkers(s: ShellViewState): void {
    const cover = this.lastCover;
    const vp = this.lastViewport;
    const liveRegionId = s.fishing?.selection.regionId ?? null;
    const { mapped, unmapped } = partitionPublicRegions(s.regions, this.extraAnchors);
    const chrome = vp ? computeWorldMapChromeLayout(vp, this.lastNavTopY) : null;
    const clampBounds = chrome
      ? {
          minX: chrome.safeMinX,
          maxX: chrome.safeMaxX,
          minY: chrome.safeMinSignY,
          maxY: chrome.safeMaxSignY,
        }
      : undefined;

    let showRipples = false;
    for (let i = 0; i < MAX_MAP_MARKERS; i += 1) {
      const m = this.markers[i];
      if (i >= mapped.length) {
        m.root.active = false;
        m.regionId = '';
        continue;
      }
      const { region, anchor } = mapped[i];
      const status = resolveWorldMapRegionStatus(region, liveRegionId, s.player?.gold);
      m.root.active = this.artLoader.getStatus() === 'READY';
      m.regionId = region.id;
      m.titleLabel.string = localizeKey(region.nameKey);
      m.pillLabel.string = status.pillText;
      m.pillBg.color =
        status.kind === 'CURRENT'
          ? new Color(52, 168, 134, 255)
          : status.kind === 'UNLOCKED'
            ? new Color(136, 178, 114, 255)
            : status.kind === 'CAN_UNLOCK'
              ? new Color(238, 174, 56, 255)
              : status.kind === 'INSUFFICIENT_GOLD'
                ? new Color(212, 128, 108, 255)
                : new Color(156, 144, 126, 255);

      if (cover) {
        const pt = mapAnchorToLocal(cover, anchor.u, anchor.v, clampBounds);
        m.root.setPosition(pt.x, pt.y, 0);
        if (status.kind === 'CURRENT' && anchor.rippleU !== undefined && anchor.rippleV !== undefined) {
          const rp = mapAnchorToLocal(cover, anchor.rippleU, anchor.rippleV);
          this.rippleNode.setPosition(rp.x, rp.y, 0);
          this.bobberNode.setPosition(rp.x, rp.y + 10, 0);
          showRipples = this.artLoader.getStatus() === 'READY';
        }
      }
    }

    this.rippleNode.active = showRipples;
    this.bobberNode.active = showRipples;
    if (showRipples) this.drawSoftRipples();

    // Unmapped / discovered hidden public region guaranteed reachable entry!
    if (unmapped.length > 0 && !this.drawer.isOpen()) {
      const first: RegionView = unmapped[0];
      this.fallbackTargetRegionId = first.id;
      this.fallbackBarLabel.string =
        unmapped.length === 1
          ? `已发现水域：${localizeKey(first.nameKey)}  >`
          : `已发现水域：${localizeKey(first.nameKey)} 等 ${unmapped.length} 处  >`;
      this.fallbackBarNode.active = true;
    } else {
      this.fallbackTargetRegionId = null;
      this.fallbackBarNode.active = false;
    }
  }

  render(s: ShellViewState): void {
    this.lastState = s;
    const saveKey = resolveSaveIdentityKey(s);
    const saveChanged = this.draftStore.syncSaveIdentity(saveKey);
    if (saveChanged && this.drawer.isOpen()) {
      this.drawer.close();
    }

    // Update top-left return label strictly matching entry origin
    this.backBtnLabel.string =
      this.draftStore.getOrigin() === 'gear' ? '← 返回钓具' : '← 返回垂钓';
    this.statLevelLabel.string = s.player ? `Lv.${s.player.level}` : 'Lv.-';
    this.statGoldLabel.string = s.player ? `${s.player.gold} 金` : '- 金';

    const coinFrame =
      this.ctx.artLoader?.getFrame('home_v2_icon_coin') ??
      this.ctx.artLoader?.getFrame('icon_coin') ??
      this.ctx.assets.whiteFrame;
    this.statCoinSprite.spriteFrame = coinFrame;
    this.statCoinSprite.color = Color.WHITE.clone();

    const bobberFrame =
      this.ctx.artLoader?.getFrame('home_v2_prop_bobber') ??
      this.ctx.artLoader?.getFrame('prop_bobber');
    if (bobberFrame) {
      this.bobberSprite.spriteFrame = bobberFrame;
      this.bobberSprite.color = Color.WHITE.clone();
    }

    const baseFrame = this.artLoader.getFrame('worldmap_valley_base');
    const loadStatus = this.artLoader.getStatus();
    applyHealingSprite(
      this.mapBgSprite,
      loadStatus === 'READY' ? baseFrame : null,
      this.ctx.assets.whiteFrame,
      new Color(238, 244, 236, 255),
      false
    );

    // Loading / Failure warm-paper playable fallback list
    const degraded = loadStatus === 'LOADING' || loadStatus === 'FAILED';
    this.degradeOverlayNode.active = degraded && !this.drawer.isOpen();
    if (degraded) {
      this.degradeStatusLabel.string =
        loadStatus === 'FAILED'
          ? '地图画面加载失败，仍可从下方选择水域'
          : '正在展开水彩地图…';
      this.retryBtn.node.active = loadStatus === 'FAILED';
      let activeRows = 0;
      for (let i = 0; i < MAX_FALLBACK_LIST_ITEMS; i += 1) {
        const row = this.degradeListRows[i];
        if (i >= s.regions.length) {
          row.node.active = false;
          row.regionId = '';
          continue;
        }
        const reg = s.regions[i];
        const st = resolveWorldMapRegionStatus(reg, s.fishing?.selection.regionId, s.player?.gold);
        row.node.active = true;
        row.regionId = reg.id;
        row.label.string = `${localizeKey(reg.nameKey)}  ·  ${st.pillText}  >`;
        activeRows += 1;
      }
      this.degradeActiveRowCount = activeRows;
      this.layoutDegradeCard();
    }

    this.positionMarkers(s);
    if (this.drawer.isOpen()) {
      this.drawer.render(s);
    }
  }

  getWorldMapDiagnostics(): Record<string, unknown> {
    const activeMarkers = this.markers
      .filter((m) => m.root.active)
      .map((m) => {
        const tf = m.root.getComponent(UITransform);
        return {
          regionId: m.regionId,
          title: m.titleLabel.string,
          pill: m.pillLabel.string,
          x: m.root.position.x,
          y: m.root.position.y,
          w: tf?.width ?? 0,
          h: tf?.height ?? 0,
        };
      });
    return {
      artStatus: this.artLoader.getStatus(),
      origin: this.draftStore.getOrigin(),
      cover: this.lastCover,
      activeMarkers,
      fallbackBarVisible: this.fallbackBarNode.active,
      fallbackTargetRegionId: this.fallbackTargetRegionId,
      degradeVisible: this.degradeOverlayNode.active,
      drawer: this.drawer.getSnapshot(),
      backLabel: this.backBtnLabel.string,
    };
  }

  getSummarySnapshot(): Record<string, unknown> {
    return {
      artStatus: this.artLoader.getStatus(),
      origin: this.draftStore.getOrigin(),
      visibleRegionCount: this.lastState?.regions.length ?? 0,
      mappedMarkerCount: this.markers.filter((m) => m.root.active).length,
      fallbackBarVisible: this.fallbackBarNode.active,
      fallbackTargetRegionId: this.fallbackTargetRegionId,
      drawerOpen: this.drawer.isOpen(),
      drawerRegionId: this.drawer.getOpenRegionId(),
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubArt?.();
    this.unsubArt = null;
    this.unsubKit?.();
    this.unsubKit = null;
    this.drawer.dispose();
    if (this.ownsArtLoader) this.artLoader.dispose();
    if (this.ownsDraftStore) this.draftStore.clearAll();
  }
}
