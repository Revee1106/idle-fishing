/**
 * FE-UI-002 B4-R1 Full-Screen Welcome Postcard Overlay.
 *
 * Faithful layered restoration of approved UI-001 first-edition
 * `06-offline-report.png` using strictly real `OfflineReport` data:
 * - Sunlit watercolor willow/pond lakeside vignette (`b4_welcome_backdrop`).
 * - Centered stitched cream postcard (`b4_postcard_frame`) with generous top
 *   WeChat capsule clearance and bottom safe-area clearance.
 * - Floating top-center sunrise/bobber botanical crest (`b4_report_crest`)
 *   straddling the top border.
 * - Bold `欢迎回来` headline + leaf-sprig flanked `离线垂钓简报` subtitle.
 * - 3 rounded parchment duration pills (`有效垂钓`, `暂停时长`, `超限弃置`) —
 *   strictly real backend values, zero fabricated `额度 8小时`.
 * - Inner stitched/dotted box (`b4_inner_dotted_box`) housing spacious 2x2
 *   watercolor yield tiles (`成功渔获`, `获得经验`, `实际入账` exact BigInt
 *   signed net gold, `鱼获估值` + bait consumption & auto-sale note).
 * - Leaf-flanked `本次亮点` section showing strictly real highlights from
 *   `discoveryIds` / `highlightArchiveIds` / `achievementIds` (or calm empty
 *   state), plus concise overflow notice when `baitOverflow` is non-empty.
 * - Prominent centered mint `收下简报` CTA (`BtnWelcomeAck`, purely read-only,
 *   double-click guarded, zero business commands) + honest footnote
 *   `收益已自动入账 · 激励视频加成暂未开放`.
 * - Discrete bottom secondary actions: `查看完整明细` (`BtnWelcomeDetail`, opens
 *   reconciled `ConfirmDialog` with full verbatim ID above overlay) and
 *   `历史简报与存档` (`BtnWelcomeHistory`, navigates cleanly to `reports`).
 */
import {
  BlockInputEvents,
  Color,
  HorizontalTextAlignment,
  Label,
  Node,
  Sprite,
  Tween,
  UITransform,
  Vec3,
  tween,
} from 'cc';
import type { Id, OfflineReport } from '@idle-fishing/contracts';
import { formatDurationMs } from '../../../app/ErrorMessages';
import type { ShellViewState } from '../../../app/FormalAppController';
import {
  createLabel,
  createPanel,
  createUiNode,
  type UiAssets,
} from '../../CodeFirstFactory';
import { HEALING_COLORS } from '../../GameTheme';
import {
  computeB5AOverlayCardLayout,
  type B5AOverlayViewport,
} from '../b5a/FullscreenLayoutSpec';
import type { HealingArtKey, HealingArtLoader } from '../ui-kit/HealingArtLoader';
import {
  applyHealingSprite,
  createHealingButton,
  type HealingButtonHandle,
} from '../ui-kit/HealingComponents';
import { createB4Card, createB4Icon, type B4CardHandle, type B4IconBadgeHandle } from './B4Components';
import { B4_COLORS } from './B4LayoutSpec';
import {
  buildReportDetailBody,
  computeSignedNetGold,
  formatBaitOverflowSummary,
  formatBaitUsedSummary,
} from './B4ReportFormatters';

export interface WelcomePostcardOverlayCallbacks {
  readonly onAcknowledge?: (identityKey: string | null, reportId: Id | null) => void;
  readonly onOpenDetail?: (title: string, body: string) => void;
  readonly onOpenHistory?: () => void;
}

const POSTCARD_W = 616;
const POSTCARD_H = 884;
const CREST_TOP_PROTRUSION = 92;
const BLOCKED_INPUT_EVENTS = [
  'touch-start',
  'touch-move',
  'touch-end',
  'touch-cancel',
  'mouse-down',
  'mouse-move',
  'mouse-up',
] as const;

export class WelcomePostcardOverlay {
  readonly overlay: Node;
  private readonly assets: UiAssets;
  private readonly artLoader: HealingArtLoader | null;
  private readonly callbacks: WelcomePostcardOverlayCallbacks;

  private readonly bgNode: Node;
  private readonly veilNode: Node;
  private readonly backdropSprite: Sprite;
  private readonly card: B4CardHandle;
  private readonly crestSprite: Sprite;
  private readonly leafSprigs: Sprite[] = [];
  private readonly durWells: B4CardHandle[] = [];
  private readonly durLabels: Label[] = [];
  private readonly innerBox: B4CardHandle;
  private readonly yieldIcons: B4IconBadgeHandle[] = [];
  private readonly yieldLabels: Label[] = [];
  private readonly hlLeftCard: B4CardHandle;
  private readonly hlLeftIcon: B4IconBadgeHandle;
  private readonly hlLeftLabel: Label;
  private readonly hlRightCard: B4CardHandle;
  private readonly hlRightIcon: B4IconBadgeHandle;
  private readonly hlRightLabel: Label;
  private readonly hlEmptyCard: B4CardHandle;
  private readonly hlEmptyLabel: Label;
  private readonly overflowNoteLabel: Label;
  private readonly btnAck: HealingButtonHandle;
  private readonly footnoteLabel: Label;
  private readonly btnDetail: HealingButtonHandle;
  private readonly btnHistory: HealingButtonHandle;

  private activeReport: OfflineReport | null = null;
  private activeIdentityKey: string | null = null;
  private latestGoldText = '-';
  private cardBaseScale = 1;
  private ackSettled = false;
  private disposed = false;
  private unsubArt: (() => void) | null = null;
  private readonly swallowInput = (ev: unknown): void => {
    if (ev && typeof ev === 'object') {
      (ev as { propagationStopped?: boolean }).propagationStopped = true;
    }
  };

  constructor(
    parent: Node,
    width: number,
    height: number,
    assets: UiAssets,
    artLoader: HealingArtLoader | null,
    callbacks: WelcomePostcardOverlayCallbacks = {}
  ) {
    this.assets = assets;
    this.artLoader = artLoader ?? assets.artLoader ?? null;
    this.callbacks = callbacks;

    this.overlay = createUiNode('Fe002WelcomeOverlay', width, height);
    this.overlay.addComponent(BlockInputEvents);
    for (const evType of BLOCKED_INPUT_EVENTS) {
      this.overlay.on(evType, this.swallowInput);
    }
    this.overlay.active = false;

    // 1. Sunlit watercolor lakeside vignette backdrop (sized isotropically via applyViewport)
    const bgNode = createUiNode('WelcomeBackdrop', width, height);
    this.bgNode = bgNode;
    this.backdropSprite = bgNode.addComponent(Sprite);
    this.backdropSprite.type = Sprite.Type.SIMPLE;
    this.backdropSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.overlay.addChild(bgNode);

    // Gentle sunlit mist veil covering the full visible viewport
    const veil = createPanel('WelcomeMistVeil', width, height, new Color(246, 243, 232, 86), assets.whiteFrame);
    this.veilNode = veil;
    this.overlay.addChild(veil);

    // 2. Centered stitched cream postcard (positioned slightly low to clear WeChat capsule cleanly)
    this.card = createB4Card('WelcomePostcardCard', POSTCARD_W, POSTCARD_H, assets, this.artLoader, 'POSTCARD');
    this.card.node.setPosition(0, -48, 0);
    this.overlay.addChild(this.card.node);

    // 3. Floating sunrise-bobber botanical crest straddling top postcard border
    const crestNode = createUiNode('WelcomeHeaderCrest', 216, 136);
    crestNode.setPosition(0, POSTCARD_H / 2 + 24, 0);
    this.crestSprite = crestNode.addComponent(Sprite);
    this.crestSprite.type = Sprite.Type.SIMPLE;
    this.crestSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.card.node.addChild(crestNode);

    // 4. Bold "欢迎回来" headline + leaf-flanked "离线垂钓简报" subtitle
    const { node: hNode } = createLabel('WelcomeHeadline', '欢迎回来', {
      fontSize: 40,
      width: 440,
      height: 52,
      hAlign: HorizontalTextAlignment.CENTER,
      color: B4_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    hNode.setPosition(0, 326, 0);
    this.card.node.addChild(hNode);

    const { node: subNode } = createLabel('WelcomeSubtitle', '离线垂钓简报', {
      fontSize: 22,
      width: 210,
      height: 32,
      hAlign: HorizontalTextAlignment.CENTER,
      color: B4_COLORS.sepiaInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    subNode.setPosition(0, 276, 0);
    this.card.node.addChild(subNode);

    this.addLeafPair('WelcomeSubLeaf', 112, 276);

    // 5. Three centered rounded parchment duration pills (real data only — no fabricated 8h quota)
    const durX = [-180, 0, 180];
    for (let i = 0; i < 3; i += 1) {
      const well = createB4Card(
        `WelcomeDurPill_${i}`,
        168,
        74,
        assets,
        this.artLoader,
        i === 0 ? 'PILL_HIGHLIGHT' : 'PILL_WELL'
      );
      well.node.setPosition(durX[i], 204, 0);
      const { node: lNode, label } = createLabel(`WelcomeDurLbl_${i}`, '', {
        fontSize: 16,
        lineHeight: 24,
        width: 152,
        height: 62,
        hAlign: HorizontalTextAlignment.CENTER,
        color: B4_COLORS.espressoInk,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      well.node.addChild(lNode);
      this.durWells.push(well);
      this.durLabels.push(label);
      this.card.node.addChild(well.node);
    }

    // 6. Inner stitched/dotted box with spacious 2x2 watercolor yield grid
    this.innerBox = createB4Card('WelcomeYieldBox', 536, 232, assets, this.artLoader, 'CREAM');
    this.innerBox.node.setPosition(0, 24, 0);
    this.card.node.addChild(this.innerBox.node);

    const tileCoords: readonly {
      x: number;
      y: number;
      icon: HealingArtKey;
      fallback: Color;
    }[] = [
      { x: -128, y: 54, icon: 'b4_icon_fish', fallback: HEALING_COLORS.mintPrimary },
      { x: 132, y: 54, icon: 'b4_icon_star', fallback: HEALING_COLORS.honeyGold },
      { x: -128, y: -54, icon: 'b4_icon_coin', fallback: HEALING_COLORS.honeyGold },
      { x: 132, y: -54, icon: 'b4_icon_basket', fallback: HEALING_COLORS.apricotCoral },
    ];
    for (let i = 0; i < 4; i += 1) {
      const spec = tileCoords[i];
      const tile = createUiNode(`WelcomeYieldTile_${i}`, 250, 92);
      tile.setPosition(spec.x, spec.y, 0);
      const ic = createB4Icon(`WelcomeYieldIcon_${i}`, 54, assets, this.artLoader, spec.icon, spec.fallback);
      ic.node.setPosition(-92, 0, 0);
      tile.addChild(ic.node);

      const { node: yNode, label: yLbl } = createLabel(`WelcomeYieldLbl_${i}`, '', {
        fontSize: 16,
        lineHeight: 23,
        width: 186,
        height: 82,
        hAlign: HorizontalTextAlignment.LEFT,
        color: B4_COLORS.espressoInk,
        overflow: Label.Overflow.SHRINK,
      });
      yLbl.verticalAlign = Label.VerticalAlign.CENTER;
      yNode.setPosition(28, 0, 0);
      tile.addChild(yNode);

      this.yieldIcons.push(ic);
      this.yieldLabels.push(yLbl);
      this.innerBox.node.addChild(tile);
    }

    // 7. Leaf-flanked "本次亮点" header + strictly real highlight pills
    const { node: hlTitleNode } = createLabel('WelcomeHighlightsTitle', '本次亮点', {
      fontSize: 21,
      width: 140,
      height: 30,
      hAlign: HorizontalTextAlignment.CENTER,
      color: B4_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    hlTitleNode.setPosition(0, -126, 0);
    this.card.node.addChild(hlTitleNode);
    this.addLeafPair('WelcomeHlLeaf', 96, -126);

    this.hlLeftCard = createB4Card('WelcomeHlPill_0', 256, 70, assets, this.artLoader, 'PILL_WELL');
    this.hlLeftCard.node.setPosition(-138, -184, 0);
    this.hlLeftIcon = createB4Icon('WelcomeHlIcon_0', 40, assets, this.artLoader, 'b4_icon_sparkle', HEALING_COLORS.honeyGold);
    this.hlLeftIcon.node.setPosition(-96, 0, 0);
    this.hlLeftCard.node.addChild(this.hlLeftIcon.node);
    const { node: hl0Node, label: hl0Lbl } = createLabel('WelcomeHlLbl_0', '', {
      fontSize: 15,
      lineHeight: 21,
      width: 176,
      height: 58,
      hAlign: HorizontalTextAlignment.LEFT,
      color: B4_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    hl0Lbl.verticalAlign = Label.VerticalAlign.CENTER;
    hl0Node.setPosition(24, 0, 0);
    this.hlLeftLabel = hl0Lbl;
    this.hlLeftCard.node.addChild(hl0Node);
    this.card.node.addChild(this.hlLeftCard.node);

    this.hlRightCard = createB4Card('WelcomeHlPill_1', 256, 70, assets, this.artLoader, 'PILL_WELL');
    this.hlRightCard.node.setPosition(138, -184, 0);
    this.hlRightIcon = createB4Icon('WelcomeHlIcon_1', 40, assets, this.artLoader, 'b4_icon_star', HEALING_COLORS.honeyGold);
    this.hlRightIcon.node.setPosition(-96, 0, 0);
    this.hlRightCard.node.addChild(this.hlRightIcon.node);
    const { node: hl1Node, label: hl1Lbl } = createLabel('WelcomeHlLbl_1', '', {
      fontSize: 15,
      lineHeight: 21,
      width: 176,
      height: 58,
      hAlign: HorizontalTextAlignment.LEFT,
      color: B4_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    hl1Lbl.verticalAlign = Label.VerticalAlign.CENTER;
    hl1Node.setPosition(24, 0, 0);
    this.hlRightLabel = hl1Lbl;
    this.hlRightCard.node.addChild(hl1Node);
    this.card.node.addChild(this.hlRightCard.node);

    this.hlEmptyCard = createB4Card('WelcomeHlEmptyPill', 532, 62, assets, this.artLoader, 'PILL_WELL');
    this.hlEmptyCard.node.setPosition(0, -184, 0);
    const { node: hleNode, label: hleLbl } = createLabel('WelcomeHlEmptyLbl', '', {
      fontSize: 15,
      width: 496,
      height: 46,
      hAlign: HorizontalTextAlignment.CENTER,
      color: B4_COLORS.sepiaInk,
      overflow: Label.Overflow.SHRINK,
    });
    this.hlEmptyLabel = hleLbl;
    this.hlEmptyCard.node.addChild(hleNode);
    this.card.node.addChild(this.hlEmptyCard.node);

    const { node: ovNode, label: ovLbl } = createLabel('WelcomeOverflowNote', '', {
      fontSize: 13,
      width: 520,
      height: 24,
      hAlign: HorizontalTextAlignment.CENTER,
      color: B4_COLORS.sepiaInk,
      overflow: Label.Overflow.SHRINK,
    });
    ovNode.setPosition(0, -236, 0);
    this.overflowNoteLabel = ovLbl;
    this.card.node.addChild(ovNode);

    // 8. Prominent centered mint "收下简报" primary CTA (read-only, zero commands)
    this.btnAck = createHealingButton(
      'BtnWelcomeAck',
      '收下简报',
      336,
      64,
      'MINT',
      assets,
      () => this.handleAckClick(),
      24,
      this.artLoader
    );
    this.btnAck.node.setPosition(0, -296, 0);
    this.card.node.addChild(this.btnAck.node);

    // 9. Honest auto-credited / ad-unavailable footnote
    const { node: footNode, label: footLbl } = createLabel(
      'WelcomeFootnote',
      '收益已自动入账 · 激励视频加成暂未开放',
      {
        fontSize: 15,
        width: 520,
        height: 26,
        hAlign: HorizontalTextAlignment.CENTER,
        color: B4_COLORS.sepiaInk,
        overflow: Label.Overflow.SHRINK,
      }
    );
    footNode.setPosition(0, -352, 0);
    this.footnoteLabel = footLbl;
    this.card.node.addChild(footNode);

    // 10. Discrete bottom secondary links row (detail dialog + history/settings route)
    this.btnDetail = createHealingButton(
      'BtnWelcomeDetail',
      '查看完整明细',
      220,
      40,
      'NEUTRAL',
      assets,
      () => this.handleDetailClick(),
      14,
      this.artLoader
    );
    this.btnDetail.node.setPosition(-122, -402, 0);
    this.card.node.addChild(this.btnDetail.node);

    this.btnHistory = createHealingButton(
      'BtnWelcomeHistory',
      '历史简报与存档',
      220,
      40,
      'NEUTRAL',
      assets,
      () => this.handleHistoryClick(),
      14,
      this.artLoader
    );
    this.btnHistory.node.setPosition(122, -402, 0);
    this.card.node.addChild(this.btnHistory.node);

    this.refreshArt();
    if (this.artLoader) {
      this.unsubArt = this.artLoader.subscribe(() => {
        if (this.disposed) return;
        this.refreshArt();
      });
    }

    parent.addChild(this.overlay);
  }

  private addLeafPair(baseName: string, offsetX: number, y: number): void {
    const leftNode = createUiNode(`${baseName}_L`, 54, 18);
    leftNode.setPosition(-offsetX, y, 0);
    leftNode.setScale(new Vec3(-1, 1, 1));
    const ls = leftNode.addComponent(Sprite);
    ls.type = Sprite.Type.SIMPLE;
    ls.sizeMode = Sprite.SizeMode.CUSTOM;
    this.card.node.addChild(leftNode);
    this.leafSprigs.push(ls);

    const rightNode = createUiNode(`${baseName}_R`, 54, 18);
    rightNode.setPosition(offsetX, y, 0);
    const rs = rightNode.addComponent(Sprite);
    rs.type = Sprite.Type.SIMPLE;
    rs.sizeMode = Sprite.SizeMode.CUSTOM;
    this.card.node.addChild(rightNode);
    this.leafSprigs.push(rs);
  }

  private refreshArt(): void {
    applyHealingSprite(
      this.backdropSprite,
      this.artLoader?.getFrame('b4_welcome_backdrop') ?? null,
      this.assets.whiteFrame,
      new Color(224, 238, 232, 255),
      false
    );
    this.card.refreshArt(this.artLoader, 'POSTCARD');
    applyHealingSprite(
      this.crestSprite,
      this.artLoader?.getFrame('b4_report_crest') ?? null,
      this.assets.whiteFrame,
      HEALING_COLORS.mintPrimary,
      false
    );
    const leafFrame = this.artLoader?.getFrame('b4_leaf_sprig') ?? null;
    for (const ls of this.leafSprigs) {
      applyHealingSprite(ls, leafFrame, this.assets.whiteFrame, new Color(164, 192, 146, 200), false);
    }
    for (const w of this.durWells) w.refreshArt(this.artLoader);
    // Use the dedicated dotted inner stitched box for the 2x2 yield grid
    applyHealingSprite(
      this.innerBox.bgSprite,
      this.artLoader?.getFrame('b4_inner_dotted_box') ?? this.artLoader?.getFrame('b4_card_cream') ?? null,
      this.assets.whiteFrame,
      B4_COLORS.postcardCream,
      true
    );
    const yieldKeys: readonly HealingArtKey[] = ['b4_icon_fish', 'b4_icon_star', 'b4_icon_coin', 'b4_icon_basket'];
    const yieldFb = [HEALING_COLORS.mintPrimary, HEALING_COLORS.honeyGold, HEALING_COLORS.honeyGold, HEALING_COLORS.apricotCoral];
    for (let i = 0; i < 4; i += 1) {
      this.yieldIcons[i].refresh(this.artLoader, yieldKeys[i], yieldFb[i]);
    }
    this.hlLeftCard.refreshArt(this.artLoader);
    this.hlRightCard.refreshArt(this.artLoader);
    this.hlEmptyCard.refreshArt(this.artLoader);
    this.hlLeftIcon.refresh(this.artLoader, 'b4_icon_sparkle', HEALING_COLORS.honeyGold);
    this.hlRightIcon.refresh(this.artLoader, 'b4_icon_star', HEALING_COLORS.honeyGold);
  }

  private renderContent(r: OfflineReport): void {
    const net = computeSignedNetGold(r.acc.goldIn, r.acc.goldOut);
    const baitSummary = formatBaitUsedSummary(r.acc.baitUsed);
    const ovSummary = formatBaitOverflowSummary(r.acc.baitOverflow);

    this.durLabels[0].string = `有效垂钓\n${formatDurationMs(r.acc.fishingMs)}`;
    this.durLabels[1].string = `暂停时长\n${formatDurationMs(r.acc.pausedMs)}`;
    this.durLabels[2].string = `超限弃置\n${formatDurationMs(r.acc.lostMs)}`;

    this.yieldLabels[0].string = `成功渔获：\n${r.acc.successes} 条（尝试${r.acc.attempts}）`;
    this.yieldLabels[1].string = `获得经验：\n+${r.acc.xp}（+${r.acc.levels}级）`;
    const netNote = net.isNegative
      ? `收入+${r.acc.goldIn}/支出-${r.acc.goldOut}`
      : r.acc.goldOut !== '0'
        ? `入+${r.acc.goldIn}/出-${r.acc.goldOut}`
        : `当前余额 ${this.latestGoldText}`;
    this.yieldLabels[2].string = `实际入账：\n${net.signedText} 金\n${netNote}`;
    this.yieldLabels[3].string = `鱼获估值：\n${r.acc.fishValueGold} 金\n耗饵：${baitSummary}`;

    // Strictly real highlights only (zero fabricated species/trophies!)
    const realHlItems: { icon: HealingArtKey; text: string }[] = [];
    if (r.acc.discoveryIds.length > 0) {
      realHlItems.push({
        icon: 'b4_icon_sparkle',
        text: `新发现 ·\n${r.acc.discoveryIds.length} 项图鉴线索`,
      });
    }
    if (r.acc.highlightArchiveIds.length > 0) {
      realHlItems.push({
        icon: 'b4_icon_star',
        text: `亮点鱼获 ·\n${r.acc.highlightArchiveIds.length} 条精彩记录`,
      });
    }
    if (r.acc.achievementIds.length > 0) {
      realHlItems.push({
        icon: 'b4_icon_sparkle',
        text: `新成就 ·\n${r.acc.achievementIds.length} 项已达成`,
      });
    }

    if (realHlItems.length === 0) {
      this.hlLeftCard.node.active = false;
      this.hlRightCard.node.active = false;
      this.hlEmptyCard.node.active = true;
      this.hlEmptyLabel.string = '无新增图鉴、纪录或成就亮点（按真实结算显示）';
    } else if (realHlItems.length === 1) {
      this.hlLeftCard.node.active = false;
      this.hlRightCard.node.active = false;
      this.hlEmptyCard.node.active = true;
      this.hlEmptyLabel.string = realHlItems[0].text.replace('\n', ' ');
    } else {
      this.hlEmptyCard.node.active = false;
      this.hlLeftCard.node.active = true;
      this.hlRightCard.node.active = true;
      this.hlLeftIcon.refresh(this.artLoader, realHlItems[0].icon, HEALING_COLORS.honeyGold);
      this.hlLeftLabel.string = realHlItems[0].text;
      this.hlRightIcon.refresh(this.artLoader, realHlItems[1].icon, HEALING_COLORS.honeyGold);
      this.hlRightLabel.string = realHlItems[1].text;
    }

    const overflowBits: string[] = [];
    if (r.acc.newFishAutoSaleGold !== '0') {
      overflowBits.push(`含自动售鱼 ${r.acc.newFishAutoSaleGold} 金（不重复计入）`);
    }
    if (Object.keys(r.acc.baitOverflow).length > 0) {
      overflowBits.push(`鱼饵溢出：${ovSummary}`);
    }
    if (realHlItems.length > 2) {
      overflowBits.push(`另含${realHlItems[2].text.replace('\n', ' ')}`);
    }
    this.overflowNoteLabel.string = overflowBits.join(' · ');

    this.footnoteLabel.string = '收益已自动入账 · 激励视频加成暂未开放';
  }

  private handleAckClick(): void {
    if (this.disposed || !this.overlay.active || this.ackSettled) return;
    this.ackSettled = true;
    const idKey = this.activeIdentityKey;
    const repId = this.activeReport?.id ?? null;
    this.hide();
    // Purely read-only acknowledgement: zero business commands.
    this.callbacks.onAcknowledge?.(idKey, repId);
  }

  private handleDetailClick(): void {
    if (this.disposed || !this.overlay.active || !this.activeReport) return;
    const r = this.activeReport;
    const title = `离线垂钓简报明细 · ${r.id}`;
    const body = buildReportDetailBody(r, this.latestGoldText);
    this.callbacks.onOpenDetail?.(title, body);
  }

  /** Covers the entire visible Canvas (never exposing home sky/nav) while keeping postcard proportions. */
  applyViewport(vp: B5AOverlayViewport): void {
    if (this.disposed) return;
    this.overlay.getComponent(UITransform)?.setContentSize(vp.coverWidth, vp.coverHeight);
    this.overlay.setPosition(vp.coverCenterX, vp.coverCenterY, 0);

    const cardFit = computeB5AOverlayCardLayout(
      vp,
      POSTCARD_W,
      POSTCARD_H,
      CREST_TOP_PROTRUSION,
      720,
      1280
    );
    this.bgNode.getComponent(UITransform)?.setContentSize(cardFit.backdropWidth, cardFit.backdropHeight);
    this.bgNode.setPosition(0, 0, 0);

    this.veilNode.getComponent(UITransform)?.setContentSize(vp.coverWidth, vp.coverHeight);
    this.veilNode.setPosition(0, 0, 0);

    this.cardBaseScale = cardFit.cardScale;
    const localCardX = cardFit.cardLocalX - vp.coverCenterX;
    const localCardY = cardFit.cardLocalY - vp.coverCenterY;
    this.card.node.setPosition(localCardX, localCardY, 0);
    this.card.node.setScale(new Vec3(this.cardBaseScale, this.cardBaseScale, 1));
  }

  private handleHistoryClick(): void {
    if (this.disposed || !this.overlay.active || this.ackSettled) return;
    this.ackSettled = true;
    this.hide();
    this.callbacks.onOpenHistory?.();
  }

  show(report: OfflineReport, state: ShellViewState, identityKey: string | null): void {
    if (this.disposed) return;
    this.activeReport = report;
    this.activeIdentityKey = identityKey;
    this.latestGoldText = state.player?.gold ?? '-';
    this.ackSettled = false;
    this.refreshArt();
    this.renderContent(report);
    this.overlay.active = true;
    Tween.stopAllByTarget(this.card.node);
    this.card.node.setScale(new Vec3(0.94 * this.cardBaseScale, 0.94 * this.cardBaseScale, 1));
    tween(this.card.node)
      .to(0.18, { scale: new Vec3(this.cardBaseScale, this.cardBaseScale, 1) }, { easing: 'backOut' })
      .start();
  }

  updateLiveState(state: ShellViewState): void {
    if (this.disposed || !this.overlay.active || !this.activeReport) return;
    const nextGold = state.player?.gold ?? '-';
    if (nextGold !== this.latestGoldText) {
      this.latestGoldText = nextGold;
      this.renderContent(this.activeReport);
    }
  }

  hide(): void {
    this.ackSettled = true;
    Tween.stopAllByTarget(this.card.node);
    this.card.node.setScale(new Vec3(this.cardBaseScale, this.cardBaseScale, 1));
    this.overlay.active = false;
  }

  isVisible(): boolean {
    return this.overlay.active;
  }

  triggerAckForTest(): boolean {
    if (this.disposed || !this.overlay.active || this.ackSettled) return false;
    this.handleAckClick();
    return true;
  }

  getSnapshot(): {
    visible: boolean;
    reportId: Id | null;
    identityKey: string | null;
    headline: string;
    footnote: string;
    hasOverflowNote: boolean;
  } {
    return {
      visible: this.overlay.active,
      reportId: this.overlay.active ? (this.activeReport?.id ?? null) : null,
      identityKey: this.overlay.active ? this.activeIdentityKey : null,
      headline: '欢迎回来',
      footnote: this.footnoteLabel.string,
      hasOverflowNote: this.overflowNoteLabel.string.length > 0,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const evType of BLOCKED_INPUT_EVENTS) {
      this.overlay.off(evType, this.swallowInput);
    }
    this.unsubArt?.();
    this.unsubArt = null;
    this.activeReport = null;
    this.activeIdentityKey = null;
    this.hide();
  }
}
