/**
 * FE-UI-001 / FE-UI-002 B4 Healing Postcard Offline Reports & Save Safety Panel.
 *
 * Strictly bound to `persistence()`, `reports(req)`, `recoverStandard`,
 * `confirmCorruptMarkerRecovery`, `requestDelete`, `confirmDelete`,
 * `clearDeleteChallenge`, and `startNewGame`:
 * - Top card (`OfflineReportsCard`): UI-001 `06-offline-report.png` stitched cream
 *   postcard with sunrise-bobber botanical crest, 3 duration pills, 2x2 illustrated
 *   yield grid with exact BigInt signed net gold (zero double-counting of auto-sale
 *   or fish reference valuation), real-only highlights, read-only "收下简报" dismiss,
 *   honest BE-010 paused footer, and full C-R1 pagination/anchoring/identity isolation
 *   via unmodified `OfflineReportPaginationHelper.ts`.
 * - Bottom card (`PersistenceCard`): authentic save status (`READY`/`INITIALIZING`/
 *   `FROZEN`/`DELETED`/`PRODUCTION_UNBOUND`), explicit WeChat temporary-save notice,
 *   always-visible risk warnings on abnormal states, collapsible technical diagnostics
 *   (collapsed by default), `localSafetyActionInFlight` double-click guards,
 *   `isSafety: true` danger confirmations, verbatim `corruptMarkerPreview.confirmation`,
 *   drift auto-hide, and 2-step delete token lifecycle.
 * - Zero forbidden dev/hidden tokens; preserves 100% of existing node names & snapshot keys.
 */
import { HorizontalTextAlignment, Label, Node, Sprite } from 'cc';
import type { Id, OfflineReport } from '@idle-fishing/contracts';
import {
  formatDurationMs,
  formatErrorCode,
  formatSaveFailure,
  RUN_STATE_TEXT,
} from '../../app/ErrorMessages';
import {
  computeCorruptPreviewKey,
  type ShellViewState,
} from '../../app/FormalAppController';
import {
  createLabel,
  createLayoutContainer,
  createUiNode,
} from '../CodeFirstFactory';
import { HEALING_COLORS } from '../GameTheme';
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
  type HealingButtonHandle,
} from './ui-kit/HealingComponents';
import {
  collectAllOfflineReports,
  DEFAULT_REPORT_DISPLAY_PAGE_SIZE,
  DEFAULT_REPORT_MAX_STALE_RETRIES,
  DEFAULT_REPORT_QUERY_PAGE_LIMIT,
  fingerprintReportList,
  formatReportScanFailure,
  resolveReadableSaveIdentity,
  resolveReportReadingView,
  type ReportReadability,
  type ReportScanFailure,
} from './OfflineReportPaginationHelper';
import {
  createB4Card,
  createB4Icon,
  createB4StitchDivider,
  type B4CardHandle,
  type B4IconBadgeHandle,
} from './b4/B4Components';
import { B4_COLORS, B4_LAYOUT } from './b4/B4LayoutSpec';
import {
  buildRealHighlightsSummary,
  buildReportDetailBody,
  computeSignedNetGold,
  formatBaitOverflowSummary,
  formatBaitUsedSummary,
  formatShortReportId,
} from './b4/B4ReportFormatters';

function shortHash(v: string | null | undefined): string {
  if (!v) return '无';
  return v.length <= 16 ? v : `${v.slice(0, 16)}...`;
}

export interface SaveAndReportsPanelOptions {
  /** Read-only callback invoked when user clicks "收下简报" (zero business commands). */
  readonly onAcknowledgeReport?: (identityKey: string | null, reportId: Id | null) => void;
  /** Read-only callback invoked when user clicks "明信片" to re-open UI-001 06 postcard. */
  readonly onOpenWelcomePostcard?: (report: OfflineReport, identityKey: string | null) => void;
}

export class SaveAndReportsPanel implements GamePanel {
  readonly id = 'reports' as const;
  readonly node: Node;
  private readonly ctx: PanelHostContext;
  private readonly artLoader: HealingArtLoader | null;
  private readonly onAcknowledgeReport: ((identityKey: string | null, reportId: Id | null) => void) | null;
  private readonly onOpenWelcomePostcard: ((report: OfflineReport, identityKey: string | null) => void) | null;

  // Top Section: UI-001 Stitched Postcard Offline Reports
  private readonly reportCard: B4CardHandle;
  private readonly reportCrestSprite: Sprite;
  private readonly reportTitleLabel: Label;
  private readonly btnReportsFirst: HealingButtonHandle;
  private readonly btnReportsNext: HealingButtonHandle;
  private readonly reportSubLabel: Label;
  private readonly btnPrevItem: HealingButtonHandle;
  private readonly btnNextItem: HealingButtonHandle;
  private readonly btnOpenPostcard: HealingButtonHandle;
  private readonly btnInspectDetail: HealingButtonHandle;

  private readonly reportContentNode: Node;
  private readonly durWells: B4CardHandle[] = [];
  private readonly durLabels: Label[] = [];
  private readonly yieldWells: B4CardHandle[] = [];
  private readonly yieldIcons: B4IconBadgeHandle[] = [];
  private readonly yieldLabels: Label[] = [];
  private readonly reportOverflowLabel: Label;
  private readonly btnAcknowledge: HealingButtonHandle;
  private readonly reportFooterLabel: Label;

  private readonly reportEmptyNode: Node;
  private readonly emptyArtIcon: B4IconBadgeHandle;
  private readonly reportEmptyLabel: Label;

  // Bottom Section: Save State, Risk Warnings, Collapsible Diagnostics & Safe Actions
  private readonly persistenceCard: B4CardHandle;
  private readonly settingsIcon: B4IconBadgeHandle;
  private readonly persistStatusBadge: B4CardHandle;
  private readonly persistStatusBadgeLabel: Label;
  private readonly btnToggleDiag: HealingButtonHandle;
  private readonly persistDetailWell: B4CardHandle;
  private readonly persistenceBody: Label;
  private readonly persistRiskBanner: B4CardHandle;
  private readonly persistRiskLabel: Label;
  private readonly btnRecoverStd: HealingButtonHandle;
  private readonly btnConfirmCorrupt: HealingButtonHandle;
  private readonly btnDeleteSave: HealingButtonHandle;
  private readonly btnStartNewGame: HealingButtonHandle;

  private activeIdentityKey: string | null = null;
  private reportSnapshot: {
    readonly identityKey: string;
    readonly revision: string;
    readonly total: number;
    readonly items: readonly OfflineReport[];
    readonly firstPageFingerprint: string;
    readonly shellReportsFingerprint: string;
    readonly stateRevisionSynced: string;
  } | null = null;
  private reportSnapshotStale = false;
  private lastReportScanFailure: ReportScanFailure | null = null;
  private selectedReportId: Id | null = null;
  private lastSelectedReportIndex = 0;
  private currentPageReports: readonly OfflineReport[] = [];
  private currentPageIndex = 0;
  private totalReportPages = 1;
  private reportItemIdx = 0;
  private reportStaleResetCount = 0;
  private reportStaleRetryCount = 0;
  private reportScanCount = 0;
  private reportSnapshotStatus: 'UNREADABLE' | 'ERROR' | 'READY' | 'STALE_FALLBACK' = 'UNREADABLE';
  private activeReportDetailDialogId: Id | null = null;
  private activeReportDetailDialogTitle: string | null = null;
  private activeReportDetailReportFp: string | null = null;
  private lastState: ShellViewState | null = null;
  private activeCorruptDialogPreviewKey: string | null = null;

  private diagnosticsExpanded = false;
  private localSafetyActionInFlight = false;
  private acknowledgedKey: string | null = null;
  private unsubArt: (() => void) | null = null;
  private disposed = false;

  constructor(ctx: PanelHostContext, options: SaveAndReportsPanelOptions = {}) {
    this.ctx = ctx;
    this.artLoader = ctx.artLoader ?? ctx.assets.artLoader ?? null;
    this.onAcknowledgeReport = options.onAcknowledgeReport ?? null;
    this.onOpenWelcomePostcard = options.onOpenWelcomePostcard ?? null;
    this.node = createUiNode('SaveAndReportsPanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'SaveReportsCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 12,
      'VERTICAL',
      8,
      4,
      false
    );
    this.node.addChild(col);

    // =========================================================================
    // 1. Offline Fishing Reports Stitched Postcard (472 px)
    // =========================================================================
    this.reportCard = createB4Card(
      'OfflineReportsCard',
      B4_LAYOUT.cardWidth,
      472,
      ctx.assets,
      this.artLoader,
      'POSTCARD'
    );

    // Sunrise + bobber + botanical wreath crest medallion (06-offline-report.png)
    const crestNode = createUiNode('RepHeaderCrest', 112, 70);
    crestNode.setPosition(-258, 190, 0);
    this.reportCrestSprite = crestNode.addComponent(Sprite);
    this.reportCrestSprite.type = Sprite.Type.SIMPLE;
    this.reportCrestSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    applyHealingSprite(
      this.reportCrestSprite,
      this.artLoader?.getFrame('b4_report_crest') ?? null,
      ctx.assets.whiteFrame,
      HEALING_COLORS.mintPrimary,
      false
    );
    this.reportCard.node.addChild(crestNode);

    const { node: rTitleNode, label: rTitleLbl } = createLabel('OfflineReportsCard_Title', '离线垂钓简报', {
      fontSize: 19,
      width: 298,
      height: 28,
      hAlign: HorizontalTextAlignment.LEFT,
      color: B4_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    rTitleNode.setPosition(-44, 202, 0);
    this.reportTitleLabel = rTitleLbl;
    this.reportCard.node.addChild(rTitleNode);

    this.btnReportsFirst = createHealingButton(
      'BtnRepFirst',
      '最新首页',
      104,
      32,
      'NEUTRAL',
      ctx.assets,
      () => this.handleFirstOrRetryClick(),
      13,
      this.artLoader
    );
    this.btnReportsFirst.node.setPosition(158, 202, 0);
    this.reportCard.node.addChild(this.btnReportsFirst.node);

    this.btnReportsNext = createHealingButton(
      'BtnRepNext',
      '更早一页',
      104,
      32,
      'MINT',
      ctx.assets,
      () => this.handleNextPageClick(),
      13,
      this.artLoader
    );
    this.btnReportsNext.node.setPosition(268, 202, 0);
    this.reportCard.node.addChild(this.btnReportsNext.node);

    // Sub-header row for report pagination, postcard preview & detail inspection
    const { node: subNode, label: subLbl } = createLabel('RepSubSummary', '等待离线简报…', {
      fontSize: 13,
      width: 222,
      height: 24,
      hAlign: HorizontalTextAlignment.LEFT,
      color: B4_COLORS.sepiaInk,
      overflow: Label.Overflow.SHRINK,
    });
    subNode.setPosition(-80, 168, 0);
    this.reportSubLabel = subLbl;
    this.reportCard.node.addChild(subNode);

    this.btnPrevItem = createHealingButton(
      'BtnRepPrevItem',
      '上一份',
      64,
      28,
      'NEUTRAL',
      ctx.assets,
      () => this.stepReportItem(-1),
      12,
      this.artLoader
    );
    this.btnPrevItem.node.setPosition(72, 168, 0);
    this.reportCard.node.addChild(this.btnPrevItem.node);

    this.btnNextItem = createHealingButton(
      'BtnRepNextItem',
      '下一份',
      64,
      28,
      'NEUTRAL',
      ctx.assets,
      () => this.stepReportItem(1),
      12,
      this.artLoader
    );
    this.btnNextItem.node.setPosition(142, 168, 0);
    this.reportCard.node.addChild(this.btnNextItem.node);

    this.btnOpenPostcard = createHealingButton(
      'BtnRepOpenPostcard',
      '明信片',
      66,
      28,
      'MINT',
      ctx.assets,
      () => this.openActiveReportPostcard(),
      12,
      this.artLoader
    );
    this.btnOpenPostcard.node.setPosition(212, 168, 0);
    this.reportCard.node.addChild(this.btnOpenPostcard.node);

    this.btnInspectDetail = createHealingButton(
      'BtnRepInspectDetail',
      '完整明细',
      74,
      28,
      'GOLD',
      ctx.assets,
      () => this.inspectActiveReport(),
      12,
      this.artLoader
    );
    this.btnInspectDetail.node.setPosition(288, 168, 0);
    this.reportCard.node.addChild(this.btnInspectDetail.node);

    const topDivider = createB4StitchDivider('RepTopDivider', 636, ctx.assets);
    topDivider.setPosition(0, 148, 0);
    this.reportCard.node.addChild(topDivider);

    // Populated Report Content Group
    this.reportContentNode = createUiNode('RepContentGroup', 652, 366);
    this.reportContentNode.setPosition(0, -40, 0);

    // 3 Duration pills (06-offline-report.png: effective / paused / over-cap)
    const durX = [-212, 0, 212];
    for (let i = 0; i < 3; i += 1) {
      const surface = i === 0 ? 'PILL_HIGHLIGHT' : 'PILL_WELL';
      const well = createB4Card(`RepDurWell_${i}`, 204, 52, ctx.assets, this.artLoader, surface);
      well.node.setPosition(durX[i], 150, 0);
      const { node: dLblNode, label: dLbl } = createLabel(`RepDurLbl_${i}`, '', {
        fontSize: 13,
        lineHeight: 18,
        width: 188,
        height: 44,
        hAlign: HorizontalTextAlignment.CENTER,
        color: B4_COLORS.espressoInk,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      well.node.addChild(dLblNode);
      this.durWells.push(well);
      this.durLabels.push(dLbl);
      this.reportContentNode.addChild(well.node);
    }

    // 2x2 Framed Watercolor Yield Tiles
    const yieldSpecs: readonly {
      x: number;
      y: number;
      icon: HealingArtKey;
      color: ReturnType<typeof HEALING_COLORS.mintDeep.clone>;
    }[] = [
      { x: -161, y: 80, icon: 'b4_icon_fish', color: HEALING_COLORS.mintPrimary },
      { x: 161, y: 80, icon: 'b4_icon_star', color: HEALING_COLORS.honeyGold },
      { x: -161, y: 6, icon: 'b4_icon_coin', color: HEALING_COLORS.honeyGold },
      { x: 161, y: 6, icon: 'b4_icon_basket', color: HEALING_COLORS.apricotCoral },
    ];
    for (let i = 0; i < 4; i += 1) {
      const spec = yieldSpecs[i];
      const well = createB4Card(`RepYieldWell_${i}`, 312, 66, ctx.assets, this.artLoader, 'PILL_WELL');
      well.node.setPosition(spec.x, spec.y, 0);
      const ic = createB4Icon(`RepYieldIcon_${i}`, 40, ctx.assets, this.artLoader, spec.icon, spec.color);
      ic.node.setPosition(-126, 0, 0);
      well.node.addChild(ic.node);

      const { node: yLblNode, label: yLbl } = createLabel(`RepYieldLbl_${i}`, '', {
        fontSize: 13,
        lineHeight: 19,
        width: 242,
        height: 54,
        hAlign: HorizontalTextAlignment.LEFT,
        color: B4_COLORS.espressoInk,
        overflow: Label.Overflow.SHRINK,
      });
      yLblNode.setPosition(23, 0, 0);
      well.node.addChild(yLblNode);

      this.yieldWells.push(well);
      this.yieldIcons.push(ic);
      this.yieldLabels.push(yLbl);
      this.reportContentNode.addChild(well.node);
    }

    // Real-only highlights + bait overflow + locked ad status summary
    const hlBox = createB4Card('RepSummaryStrip', 636, 76, ctx.assets, this.artLoader, 'CREAM');
    hlBox.node.setPosition(0, -76, 0);
    const { node: ovNode, label: ovLbl } = createLabel('OfflineReportsCard_Body', '', {
      fontSize: 13,
      lineHeight: 19,
      width: 616,
      height: 66,
      hAlign: HorizontalTextAlignment.LEFT,
      color: B4_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    ovLbl.verticalAlign = Label.VerticalAlign.CENTER;
    this.reportOverflowLabel = ovLbl;
    hlBox.node.addChild(ovNode);
    this.reportContentNode.addChild(hlBox.node);

    // Prominent read-only "收下简报" CTA (zero business commands) + honest footer
    this.btnAcknowledge = createHealingButton(
      'BtnRepAcknowledge',
      '收下简报（只读）',
      210,
      36,
      'MINT',
      ctx.assets,
      () => this.handleAcknowledgeClick(),
      14,
      this.artLoader
    );
    this.btnAcknowledge.node.setPosition(212, -142, 0);
    this.reportContentNode.addChild(this.btnAcknowledge.node);

    const { node: rFootNode, label: rFootLbl } = createLabel(
      'RepReadOnlyFooter',
      '收益已自动入账 · 激励视频加成暂未开放（只读绝不重发奖）',
      {
        fontSize: 12,
        width: 416,
        height: 30,
        hAlign: HorizontalTextAlignment.LEFT,
        color: B4_COLORS.mintInk,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      }
    );
    rFootNode.setPosition(-108, -142, 0);
    this.reportFooterLabel = rFootLbl;
    this.reportContentNode.addChild(rFootNode);
    this.reportCard.node.addChild(this.reportContentNode);

    // Calm empty / error state container
    this.reportEmptyNode = createUiNode('RepEmptyGroup', 636, 310);
    this.reportEmptyNode.setPosition(0, -34, 0);
    this.emptyArtIcon = createB4Icon(
      'RepEmptyArt',
      84,
      ctx.assets,
      this.artLoader,
      'b4_icon_postcard',
      HEALING_COLORS.mintPrimary
    );
    this.emptyArtIcon.node.setPosition(0, 62, 0);
    this.reportEmptyNode.addChild(this.emptyArtIcon.node);

    const { node: eTxtNode, label: eTxtLbl } = createLabel(
      'RepEmptyText',
      '暂无已完成离线报告\n离开游戏切入后台或关闭重开后，系统将按真实离线时长结算并生成只读报告（绝不二次发奖）。',
      {
        fontSize: 15,
        lineHeight: 23,
        width: 580,
        height: 120,
        hAlign: HorizontalTextAlignment.CENTER,
        color: B4_COLORS.sepiaInk,
        overflow: Label.Overflow.SHRINK,
      }
    );
    eTxtNode.setPosition(0, -38, 0);
    this.reportEmptyLabel = eTxtLbl;
    this.reportEmptyNode.addChild(eTxtNode);
    this.reportEmptyNode.active = false;
    this.reportCard.node.addChild(this.reportEmptyNode);
    col.addChild(this.reportCard.node);

    // =========================================================================
    // 2. Save Security, Controlled Recovery, Collapsible Diagnostics (416 px)
    // =========================================================================
    this.persistenceCard = createB4Card(
      'PersistenceCard',
      B4_LAYOUT.cardWidth,
      416,
      ctx.assets,
      this.artLoader,
      'CREAM'
    );

    this.settingsIcon = createB4Icon(
      'SaveSettingsIcon',
      32,
      ctx.assets,
      this.artLoader,
      'b4_icon_shield_ok',
      HEALING_COLORS.mintDeep
    );
    this.settingsIcon.node.setPosition(-306, 178, 0);
    this.persistenceCard.node.addChild(this.settingsIcon.node);

    const { node: pTitleNode } = createLabel('PersistenceCard_Title', '设置与存档安全', {
      fontSize: 18,
      width: 240,
      height: 28,
      hAlign: HorizontalTextAlignment.LEFT,
      color: B4_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    pTitleNode.setPosition(-160, 178, 0);
    this.persistenceCard.node.addChild(pTitleNode);

    this.persistStatusBadge = createB4Card(
      'PersistBadgePill',
      174,
      32,
      ctx.assets,
      this.artLoader,
      'PILL_WELL'
    );
    this.persistStatusBadge.node.setPosition(98, 178, 0);
    const { node: pbLblNode, label: pbLbl } = createLabel('PersistBadgeLabel', '同步中', {
      fontSize: 13,
      width: 162,
      height: 24,
      hAlign: HorizontalTextAlignment.CENTER,
      color: B4_COLORS.mintInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    this.persistStatusBadgeLabel = pbLbl;
    this.persistStatusBadge.node.addChild(pbLblNode);
    this.persistenceCard.node.addChild(this.persistStatusBadge.node);

    this.btnToggleDiag = createHealingButton(
      'BtnSaveToggleDiag',
      '展开诊断',
      118,
      32,
      'NEUTRAL',
      ctx.assets,
      () => {
        this.diagnosticsExpanded = !this.diagnosticsExpanded;
        if (this.lastState) this.renderPersistenceSection(this.lastState);
      },
      13,
      this.artLoader
    );
    this.btnToggleDiag.node.setPosition(258, 178, 0);
    this.persistenceCard.node.addChild(this.btnToggleDiag.node);

    // Friendly status / expandable technical diagnostics well
    this.persistDetailWell = createB4Card(
      'PersistDetailWell',
      636,
      176,
      ctx.assets,
      this.artLoader,
      'PILL_WELL'
    );
    this.persistDetailWell.node.setPosition(0, 62, 0);
    const { node: pBodyNode, label: pBodyLbl } = createLabel('PersistenceCard_Body', '等待存档投影…', {
      fontSize: 13,
      lineHeight: 20,
      width: 612,
      height: 158,
      hAlign: HorizontalTextAlignment.LEFT,
      color: B4_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    pBodyLbl.verticalAlign = Label.VerticalAlign.TOP;
    this.persistenceBody = pBodyLbl;
    this.persistDetailWell.node.addChild(pBodyNode);
    this.persistenceCard.node.addChild(this.persistDetailWell.node);

    // Always-visible risk / WeChat temporary-save warning banner
    this.persistRiskBanner = createB4Card(
      'PersistRiskBanner',
      636,
      40,
      ctx.assets,
      this.artLoader,
      'PILL_HIGHLIGHT'
    );
    this.persistRiskBanner.node.setPosition(0, -54, 0);
    const { node: sWarnNode, label: sWarnLbl } = createLabel(
      'PersistSafetyNote',
      '提示：永久删档需两次独立确认；微信开发试玩使用临时档，重开不保证永久保留。',
      {
        fontSize: 12,
        width: 616,
        height: 30,
        hAlign: HorizontalTextAlignment.CENTER,
        color: B4_COLORS.amberInk,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      }
    );
    this.persistRiskLabel = sWarnLbl;
    this.persistRiskBanner.node.addChild(sWarnNode);
    this.persistenceCard.node.addChild(this.persistRiskBanner.node);

    // 2x2 Action buttons with localSafetyActionInFlight guards
    this.btnRecoverStd = createHealingButton(
      'BtnSaveRecoverStd',
      '执行标准恢复',
      310,
      44,
      'MINT',
      ctx.assets,
      () => {
        void this.handleRecoverStandard();
      },
      15,
      this.artLoader
    );
    this.btnRecoverStd.node.setPosition(-162, -106, 0);
    this.persistenceCard.node.addChild(this.btnRecoverStd.node);

    this.btnConfirmCorrupt = createHealingButton(
      'BtnSaveConfirmCorrupt',
      '确认损坏标记受控恢复',
      310,
      44,
      'GOLD',
      ctx.assets,
      () => this.promptCorruptMarkerRecovery(),
      14,
      this.artLoader
    );
    this.btnConfirmCorrupt.node.setPosition(162, -106, 0);
    this.persistenceCard.node.addChild(this.btnConfirmCorrupt.node);

    this.btnDeleteSave = createHealingButton(
      'BtnSaveRequestDelete',
      '删除当前存档（需二次确认）',
      310,
      44,
      'CORAL',
      ctx.assets,
      () => {
        void this.startDeleteFlow();
      },
      14,
      this.artLoader
    );
    this.btnDeleteSave.node.setPosition(-162, -162, 0);
    this.persistenceCard.node.addChild(this.btnDeleteSave.node);

    this.btnStartNewGame = createHealingButton(
      'BtnSaveStartNewGame',
      '开始新游戏（仅已删档可用）',
      310,
      44,
      'MINT',
      ctx.assets,
      () => {
        void this.handleStartNewGame();
      },
      14,
      this.artLoader
    );
    this.btnStartNewGame.node.setPosition(162, -162, 0);
    this.persistenceCard.node.addChild(this.btnStartNewGame.node);
    col.addChild(this.persistenceCard.node);

    colLayout.updateLayout();

    if (this.artLoader) {
      this.unsubArt = this.artLoader.subscribe(() => {
        if (this.disposed) return;
        this.refreshArtVisuals();
      });
    }
  }

  /**
   * Read-only signal used by `MainGameShellView` so welcome prompts never
   * interrupt a user actively browsing an older report or reading report details.
   */
  isReadingOlderReport(): boolean {
    if (this.currentPageIndex > 0 || this.reportItemIdx > 0) return true;
    if (this.activeReportDetailDialogId !== null && this.ctx.dialog.isVisible()) return true;
    return false;
  }

  /**
   * Returns the latest confirmed report ID (index 0) and save identity key
   * purely from already-loaded read-only snapshots.
   */
  getLatestReadableReportRef(): { identityKey: string; reportId: Id } | null {
    if (!this.reportSnapshot || this.reportSnapshot.items.length === 0) return null;
    return {
      identityKey: this.reportSnapshot.identityKey,
      reportId: this.reportSnapshot.items[0].id,
    };
  }

  private refreshArtVisuals(): void {
    this.reportCard.refreshArt(this.artLoader);
    this.emptyArtIcon.refresh(this.artLoader, 'b4_icon_postcard', HEALING_COLORS.mintPrimary);

    applyHealingSprite(
      this.reportCrestSprite,
      this.artLoader?.getFrame('b4_report_crest') ?? null,
      this.ctx.assets.whiteFrame,
      HEALING_COLORS.mintPrimary,
      false
    );

    const yieldArtKeys: readonly HealingArtKey[] = [
      'b4_icon_fish',
      'b4_icon_star',
      'b4_icon_coin',
      'b4_icon_basket',
    ];
    const yieldFallback = [
      HEALING_COLORS.mintPrimary,
      HEALING_COLORS.honeyGold,
      HEALING_COLORS.honeyGold,
      HEALING_COLORS.apricotCoral,
    ];
    for (let i = 0; i < 4; i += 1) {
      this.yieldWells[i].refreshArt(this.artLoader);
      this.yieldIcons[i].refresh(this.artLoader, yieldArtKeys[i], yieldFallback[i]);
    }
    for (const w of this.durWells) w.refreshArt(this.artLoader);

    const per = this.lastState?.persistence;
    const isAbnormal = per?.status === 'FROZEN' || per?.status === 'DELETED';
    this.persistenceCard.refreshArt(this.artLoader, isAbnormal ? 'DANGER' : 'CREAM');
    this.persistStatusBadge.refreshArt(this.artLoader);
    this.persistDetailWell.refreshArt(this.artLoader);
    this.persistRiskBanner.refreshArt(this.artLoader, isAbnormal ? 'DANGER' : 'PILL_HIGHLIGHT');
    this.settingsIcon.refresh(
      this.artLoader,
      per?.status === 'READY'
        ? 'b4_icon_shield_ok'
        : per?.status === 'FROZEN'
          ? 'b4_icon_danger'
          : 'b4_icon_shield_warn',
      per?.status === 'READY' ? HEALING_COLORS.mintDeep : HEALING_COLORS.apricotCoral
    );
  }

  private closeActiveReportDetailDialog(): void {
    if (this.activeReportDetailDialogTitle !== null && this.ctx.dialog.isVisible()) {
      const snap = this.ctx.dialog.getSnapshot();
      if (!snap.hasCancel && snap.title === this.activeReportDetailDialogTitle) {
        this.ctx.dialog.hide();
      }
    }
    this.activeReportDetailDialogId = null;
    this.activeReportDetailDialogTitle = null;
    this.activeReportDetailReportFp = null;
  }

  private resetReportState(newIdentityKey: string | null): void {
    this.activeIdentityKey = newIdentityKey;
    this.reportSnapshot = null;
    this.reportSnapshotStale = false;
    this.lastReportScanFailure = null;
    this.selectedReportId = null;
    this.lastSelectedReportIndex = 0;
    this.currentPageReports = [];
    this.currentPageIndex = 0;
    this.totalReportPages = 1;
    this.reportItemIdx = 0;
    this.acknowledgedKey = null;
    this.closeActiveReportDetailDialog();
  }

  private performFullReportScan(
    s: ShellViewState,
    identityKey: string,
    shellReportsFp: string
  ): boolean {
    this.reportScanCount += 1;
    const scan = collectAllOfflineReports((req) => this.ctx.controller.queryReports(req), {
      pageLimit: DEFAULT_REPORT_QUERY_PAGE_LIMIT,
      maxStaleRetries: DEFAULT_REPORT_MAX_STALE_RETRIES,
    });
    this.reportStaleRetryCount += scan.staleRetries;

    if (scan.ok === false) {
      this.lastReportScanFailure = scan;
      if (this.reportSnapshot && this.reportSnapshot.identityKey === identityKey) {
        this.reportSnapshotStale = true;
      } else {
        this.reportSnapshot = null;
        this.reportSnapshotStale = false;
        this.selectedReportId = null;
        this.lastSelectedReportIndex = 0;
        this.currentPageReports = [];
        this.currentPageIndex = 0;
        this.totalReportPages = 1;
        this.reportItemIdx = 0;
        this.closeActiveReportDetailDialog();
      }
      return false;
    }

    this.reportSnapshot = {
      identityKey,
      revision: scan.revision,
      total: scan.total,
      items: scan.items,
      firstPageFingerprint: fingerprintReportList(scan.items.slice(0, DEFAULT_REPORT_QUERY_PAGE_LIMIT)),
      shellReportsFingerprint: shellReportsFp,
      stateRevisionSynced: s.revision,
    };
    this.reportSnapshotStale = false;
    this.lastReportScanFailure = null;
    return true;
  }

  private syncReportSnapshotForState(
    s: ShellViewState,
    readability: Extract<ReportReadability, { readonly readable: true }>
  ): void {
    if (this.activeIdentityKey !== readability.identityKey) {
      this.resetReportState(readability.identityKey);
    }

    const shellReportsFp = fingerprintReportList(s.reports);

    if (this.reportSnapshot === null) {
      this.performFullReportScan(s, readability.identityKey, shellReportsFp);
      return;
    }

    const needsSync =
      s.revision !== this.reportSnapshot.stateRevisionSynced ||
      shellReportsFp !== this.reportSnapshot.shellReportsFingerprint ||
      this.reportSnapshotStale;

    if (!needsSync) {
      return;
    }

    this.performFullReportScan(s, readability.identityKey, shellReportsFp);
  }

  private handleFirstOrRetryClick(): void {
    if (!this.lastState) return;
    const readability = resolveReadableSaveIdentity(this.lastState);
    if (!readability.readable) {
      this.render(this.lastState);
      return;
    }
    if (this.activeIdentityKey !== readability.identityKey) {
      this.resetReportState(readability.identityKey);
    }
    const shellReportsFp = fingerprintReportList(this.lastState.reports);
    const ok = this.performFullReportScan(this.lastState, readability.identityKey, shellReportsFp);
    if (ok && this.reportSnapshot && this.reportSnapshot.items.length > 0) {
      this.selectedReportId = this.reportSnapshot.items[0].id;
      this.lastSelectedReportIndex = 0;
    }
    this.renderReportSection(this.lastState, readability);
  }

  private handleNextPageClick(): void {
    if (!this.lastState || !this.reportSnapshot) return;
    const readability = resolveReadableSaveIdentity(this.lastState);
    if (!readability.readable || readability.identityKey !== this.reportSnapshot.identityKey) {
      this.render(this.lastState);
      return;
    }
    const view = resolveReportReadingView(
      this.reportSnapshot.items,
      this.selectedReportId,
      this.lastSelectedReportIndex,
      DEFAULT_REPORT_DISPLAY_PAGE_SIZE
    );
    if (view.pageIndex >= view.totalPages - 1) return;
    const nextStart = (view.pageIndex + 1) * DEFAULT_REPORT_DISPLAY_PAGE_SIZE;
    const nextTarget = this.reportSnapshot.items[nextStart];
    if (!nextTarget) return;
    this.selectedReportId = nextTarget.id;
    this.lastSelectedReportIndex = nextStart;
    this.renderReportSection(this.lastState, readability);
  }

  private stepReportItem(delta: number): void {
    if (!this.lastState || !this.reportSnapshot || this.currentPageReports.length <= 1) return;
    const readability = resolveReadableSaveIdentity(this.lastState);
    if (!readability.readable || readability.identityKey !== this.reportSnapshot.identityKey) {
      this.render(this.lastState);
      return;
    }
    const nextInPage = (this.reportItemIdx + delta + this.currentPageReports.length) % this.currentPageReports.length;
    const nextReport = this.currentPageReports[nextInPage];
    if (!nextReport) return;
    this.selectedReportId = nextReport.id;
    this.lastSelectedReportIndex = this.currentPageIndex * DEFAULT_REPORT_DISPLAY_PAGE_SIZE + nextInPage;
    this.renderReportSection(this.lastState, readability);
  }

  private handleAcknowledgeClick(): void {
    const r = this.currentPageReports[this.reportItemIdx] ?? null;
    if (this.activeIdentityKey && r) {
      this.acknowledgedKey = `${this.activeIdentityKey}::${r.id}`;
    }
    // Purely read-only acknowledgement: ZERO business command dispatched.
    this.onAcknowledgeReport?.(this.activeIdentityKey, r?.id ?? null);
    if (this.lastState) {
      const readability = resolveReadableSaveIdentity(this.lastState);
      this.renderReportSection(this.lastState, readability);
    }
  }

  private formatReportDetailTitle(r: OfflineReport): string {
    return `离线垂钓简报明细 · ${r.id}`;
  }

  private openActiveReportPostcard(): void {
    const r = this.currentPageReports[this.reportItemIdx];
    if (!r) return;
    this.onOpenWelcomePostcard?.(r, this.activeIdentityKey);
  }

  private inspectActiveReport(): void {
    const r = this.currentPageReports[this.reportItemIdx];
    if (!r) return;
    const title = this.formatReportDetailTitle(r);
    const body = buildReportDetailBody(r, this.lastState?.player?.gold);
    this.activeReportDetailDialogId = r.id;
    this.activeReportDetailDialogTitle = title;
    this.activeReportDetailReportFp = fingerprintReportList([r]);
    this.ctx.dialog.showInfo(title, body, '收起明细', 'b4_icon_postcard');
  }

  private syncActiveReportDetailDialog(s: ShellViewState): void {
    if (this.activeReportDetailDialogId === null || this.activeReportDetailDialogTitle === null) {
      return;
    }
    if (!this.ctx.dialog.isVisible()) {
      this.activeReportDetailDialogId = null;
      this.activeReportDetailDialogTitle = null;
      this.activeReportDetailReportFp = null;
      return;
    }
    const snap = this.ctx.dialog.getSnapshot();
    if (snap.hasCancel || snap.title !== this.activeReportDetailDialogTitle) {
      this.activeReportDetailDialogId = null;
      this.activeReportDetailDialogTitle = null;
      this.activeReportDetailReportFp = null;
      return;
    }
    const live = this.reportSnapshot?.items.find((r) => r.id === this.activeReportDetailDialogId) ?? null;
    if (!live) {
      this.closeActiveReportDetailDialog();
      return;
    }
    const nextFp = fingerprintReportList([live]);
    if (nextFp !== this.activeReportDetailReportFp) {
      this.activeReportDetailReportFp = nextFp;
      this.ctx.dialog.showInfo(
        this.activeReportDetailDialogTitle,
        buildReportDetailBody(live, s.player?.gold),
        '收起明细',
        'b4_icon_postcard'
      );
    }
  }

  private isSafetyBusy(s: ShellViewState): boolean {
    return (
      this.localSafetyActionInFlight ||
      Boolean(s.recoveryInFlight) ||
      Boolean(s.deleteInFlight) ||
      Boolean(s.startNewGameInFlight)
    );
  }

  private async handleRecoverStandard(): Promise<void> {
    const s = this.ctx.controller.getState?.() ?? this.lastState;
    if (!s || !s.canRecoverStandard || this.isSafetyBusy(s)) return;
    this.localSafetyActionInFlight = true;
    this.renderPersistenceSection(s);
    try {
      await this.ctx.controller.recoverStandard();
    } finally {
      this.localSafetyActionInFlight = false;
      if (!this.disposed) {
        const latest = this.ctx.controller.getState?.() ?? this.lastState;
        if (latest) this.renderPersistenceSection(latest);
      }
    }
  }

  private async handleStartNewGame(): Promise<void> {
    const s = this.ctx.controller.getState?.() ?? this.lastState;
    if (!s || !s.canStartNewGame || this.isSafetyBusy(s)) return;
    this.localSafetyActionInFlight = true;
    this.renderPersistenceSection(s);
    try {
      await this.ctx.controller.startNewGame();
    } finally {
      this.localSafetyActionInFlight = false;
      if (!this.disposed) {
        const latest = this.ctx.controller.getState?.() ?? this.lastState;
        if (latest) this.renderPersistenceSection(latest);
      }
    }
  }

  private promptCorruptMarkerRecovery(): void {
    const s = this.lastState;
    const p = s?.corruptMarkerPreview;
    if (!s || !s.canConfirmCorruptMarker || !p || !p.canConfirmRecovery || this.isSafetyBusy(s)) return;
    const boundConfirmation = JSON.parse(JSON.stringify(p.confirmation)) as typeof p.confirmation;
    const dialogPreviewKey = computeCorruptPreviewKey(p);
    this.activeCorruptDialogPreviewKey = dialogPreviewKey;
    const isReconfirm = s.activeReconfirmationPrompt !== null;
    this.ctx.dialog.showConfirm({
      title: isReconfirm ? '状态漂移：请重新核验损坏标记确认' : '损坏事务标记受控恢复确认',
      body: [
        ...(isReconfirm
          ? ['⚠ 检测到并发恢复状态已变化，旧确认已失效，请核对最新预览信息：', '']
          : []),
        `存储域：${p.domain}`,
        `备份身份：世代 ${p.identity.generation} / ${p.identity.epoch}`,
        `已核验物理版本：rev=${p.verifiedRevision}`,
        `损坏标记摘要：${shortHash(p.corruptMarkerSha256)}`,
        `槽位快照摘要：${shortHash(p.slotsSnapshotSha256)}`,
        '',
        `警告：${p.warning}`,
      ].join('\n'),
      confirmLabel: '确认放弃损坏标记并恢复',
      danger: true,
      isSafety: true,
      iconKey: 'b4_icon_danger',
      onConfirm: () => {
        this.activeCorruptDialogPreviewKey = null;
        if (this.localSafetyActionInFlight) return;
        this.localSafetyActionInFlight = true;
        void Promise.resolve(this.ctx.controller.confirmCorruptMarkerRecovery(boundConfirmation)).finally(() => {
          this.localSafetyActionInFlight = false;
          if (!this.disposed) {
            const latest = this.ctx.controller.getState?.() ?? this.lastState;
            if (latest) this.renderPersistenceSection(latest);
          }
        });
      },
      onCancel: () => {
        this.activeCorruptDialogPreviewKey = null;
      },
    });
  }

  private async startDeleteFlow(): Promise<void> {
    const s = this.lastState;
    if (!s || !s.canRequestDelete || this.isSafetyBusy(s)) return;
    this.localSafetyActionInFlight = true;
    this.renderPersistenceSection(s);
    try {
      const req = await this.ctx.controller.requestDelete();
      if (this.disposed) return;
      if (req.ok === false) {
        this.ctx.dialog.showInfo('无法发起删除', formatErrorCode(req.error.code), '知道了', 'b4_icon_shield_warn');
        return;
      }
      const ch = req.data;
      this.ctx.dialog.showConfirm({
        title: '⚠ 危险操作：确认永久删除存档',
        body: [
          '删除存档后当前所有金币、鱼获、装备、图鉴与纪录将不可逆清空！',
          `目标范围：存储域 ${ch.binding.domain}`,
          `世代 / 版本：${ch.binding.identity ? `${ch.binding.identity.generation}/${ch.binding.identity.epoch}` : '无'} | rev=${ch.binding.revision ?? '无'}`,
          `证据指纹：${shortHash(ch.binding.evidenceHash)}`,
          `确认凭证有效期截止时间戳：${ch.expiresAt}`,
          '',
          '删除完成后将进入 DELETED 态，不会自动建档，需手动点击“开始新游戏”。',
        ].join('\n'),
        confirmLabel: '确认永久删除',
        cancelLabel: '取消删除',
        danger: true,
        isSafety: true,
        iconKey: 'b4_icon_danger',
        onConfirm: () => {
          if (this.localSafetyActionInFlight) return;
          this.localSafetyActionInFlight = true;
          void Promise.resolve(this.ctx.controller.confirmDelete(ch.token)).finally(() => {
            this.localSafetyActionInFlight = false;
            if (!this.disposed) {
              const latest = this.ctx.controller.getState?.() ?? this.lastState;
              if (latest) this.renderPersistenceSection(latest);
            }
          });
        },
        onCancel: () => {
          this.ctx.controller.clearDeleteChallenge();
        },
      });
    } finally {
      this.localSafetyActionInFlight = false;
      if (!this.disposed) {
        const latest = this.ctx.controller.getState?.() ?? this.lastState;
        if (latest) this.renderPersistenceSection(latest);
      }
    }
  }

  private renderReportSection(s: ShellViewState, readability: ReportReadability): void {
    if (readability.readable === false) {
      this.reportSnapshotStatus = 'UNREADABLE';
      this.currentPageReports = [];
      this.currentPageIndex = 0;
      this.totalReportPages = 1;
      this.reportItemIdx = 0;
      this.reportContentNode.active = false;
      this.reportEmptyNode.active = true;
      this.reportTitleLabel.string = '离线垂钓简报（已安全停显）';
      this.reportSubLabel.string = '当前存档不可读取';
      this.reportEmptyLabel.string = 'message' in readability ? readability.message : '当前存档不可读取。';
      this.btnReportsFirst.setVariant(false, 'NEUTRAL', '最新首页');
      this.btnReportsNext.setVariant(false, 'MINT', '更早一页');
      this.btnPrevItem.setVariant(false, 'NEUTRAL', '上一份');
      this.btnNextItem.setVariant(false, 'NEUTRAL', '下一份');
      this.btnOpenPostcard.setVariant(false, 'MINT', '明信片');
      this.btnInspectDetail.setVariant(false, 'GOLD', '完整明细');
      this.btnAcknowledge.setVariant(false, 'NEUTRAL', '收下简报');
      return;
    }

    if (this.reportSnapshot === null) {
      this.reportSnapshotStatus = 'ERROR';
      this.currentPageReports = [];
      this.currentPageIndex = 0;
      this.totalReportPages = 1;
      this.reportItemIdx = 0;
      this.reportContentNode.active = false;
      this.reportEmptyNode.active = true;
      const failMsg = this.lastReportScanFailure
        ? formatReportScanFailure(this.lastReportScanFailure)
        : '暂无法读取完整离线报告。';
      this.reportTitleLabel.string = '离线垂钓简报（暂不可用）';
      this.reportSubLabel.string = this.lastReportScanFailure?.errorCode
        ? formatErrorCode(this.lastReportScanFailure.errorCode)
        : '读取失败，未显示部分结果';
      this.reportEmptyLabel.string = `${failMsg}\n（已拒绝残缺分页结果；请点击「重试读取」重新获取完整记录）`;
      this.btnReportsFirst.setVariant(true, 'NEUTRAL', '重试读取');
      this.btnReportsNext.setVariant(false, 'MINT', '更早一页');
      this.btnPrevItem.setVariant(false, 'NEUTRAL', '上一份');
      this.btnNextItem.setVariant(false, 'NEUTRAL', '下一份');
      this.btnOpenPostcard.setVariant(false, 'MINT', '明信片');
      this.btnInspectDetail.setVariant(false, 'GOLD', '完整明细');
      this.btnAcknowledge.setVariant(false, 'NEUTRAL', '收下简报');
      return;
    }

    this.reportSnapshotStatus = this.reportSnapshotStale ? 'STALE_FALLBACK' : 'READY';
    const view = resolveReportReadingView(
      this.reportSnapshot.items,
      this.selectedReportId,
      this.lastSelectedReportIndex,
      DEFAULT_REPORT_DISPLAY_PAGE_SIZE
    );
    this.selectedReportId = view.selectedReportId;
    this.lastSelectedReportIndex = view.globalIndex >= 0 ? view.globalIndex : 0;
    this.currentPageReports = view.pageItems;
    this.currentPageIndex = view.pageIndex;
    this.totalReportPages = view.totalPages;
    this.reportItemIdx = view.itemInPageIndex;

    if (view.selectedReport === null) {
      this.reportContentNode.active = false;
      this.reportEmptyNode.active = true;
      this.reportTitleLabel.string = this.reportSnapshotStale
        ? '离线垂钓简报（共 0 份 · 非最新）'
        : '离线垂钓简报（共 0 份）';
      this.reportSubLabel.string = this.reportSnapshotStale ? '刷新失败 · 展示上次记录' : '暂无已完成离线结算记录';
      this.reportEmptyLabel.string =
        this.reportSnapshotStale && this.lastReportScanFailure
          ? `当前展示上次完整只读快照（非最新）：${formatReportScanFailure(this.lastReportScanFailure)}`
          : '暂无已完成离线报告。\n说明：离开游戏切入后台或关闭重开后，满足离线条件时由后端只读结算并记录，绝不二次发奖。';
      this.btnAcknowledge.setVariant(false, 'NEUTRAL', '收下简报');
    } else {
      const r = view.selectedReport;
      const net = computeSignedNetGold(r.acc.goldIn, r.acc.goldOut);
      const hl = buildRealHighlightsSummary(r.acc);
      const baitSummary = formatBaitUsedSummary(r.acc.baitUsed);
      const ovSummary = formatBaitOverflowSummary(r.acc.baitOverflow);

      this.reportContentNode.active = true;
      this.reportEmptyNode.active = false;
      this.reportTitleLabel.string = this.reportSnapshotStale
        ? `离线垂钓简报（共 ${this.reportSnapshot.total} 份 · 非最新）`
        : `离线垂钓简报（共 ${this.reportSnapshot.total} 份）`;
      this.reportSubLabel.string = `第 ${view.pageIndex + 1}/${view.totalPages} 页 · 本页 ${view.itemInPageIndex + 1}/${view.pageItems.length} · ${formatShortReportId(r.id)}`;

      this.durLabels[0].string = `有效垂钓\n${formatDurationMs(r.acc.fishingMs)}`;
      this.durLabels[1].string = `满仓/缺饵暂停\n${formatDurationMs(r.acc.pausedMs)}`;
      this.durLabels[2].string = `超限弃置\n${formatDurationMs(r.acc.lostMs)}`;

      this.yieldLabels[0].string = `成功渔获：${r.acc.successes} 条\n尝试 ${r.acc.attempts} · 空竿 ${r.acc.empty} · 替换 ${r.acc.replacement}`;
      this.yieldLabels[1].string = `获得经验：+${r.acc.xp} XP\n离线提升：+${r.acc.levels} 级`;
      this.yieldLabels[2].string = `净入账：${net.signedText} 金（+${r.acc.goldIn}/-${r.acc.goldOut}）\n当前实时余额：${s.player?.gold ?? '-'} 金`;
      this.yieldLabels[3].string = `鱼获参考估值：${r.acc.fishValueGold} 金（含自售 ${r.acc.newFishAutoSaleGold} 金）\n耗饵：${baitSummary}`;

      this.reportOverflowLabel.string = [
        hl.text,
        `鱼饵溢出：${ovSummary} · 激励视频锁值 ${r.adRewardGold} 金（基数 ${r.adEligibleGold}，已领=${String(r.adClaimed)}）`,
      ].join('\n');

      const isAcked = this.acknowledgedKey === `${readability.identityKey}::${r.id}`;
      // Delivery errata alignment: button remains truthfully interactive (read-only return-to-home, zero business commands).
      this.btnAcknowledge.setVariant(
        true,
        isAcked ? 'NEUTRAL' : 'MINT',
        isAcked ? '已收下简报 · 返回垂钓' : '收下简报'
      );

      this.reportFooterLabel.string =
        this.reportSnapshotStale && this.lastReportScanFailure
          ? `⚠ 非最新（刷新失败）：${formatReportScanFailure(this.lastReportScanFailure)}`
          : '收益已自动入账 · 激励视频加成暂未开放（只读绝不重发奖）';
      this.reportFooterLabel.color = (
        this.reportSnapshotStale ? B4_COLORS.dangerInk : B4_COLORS.mintInk
      ).clone();
    }

    const canFirstOrRetry = this.reportSnapshotStale || view.pageIndex > 0;
    const firstLabel = this.reportSnapshotStale ? '刷新最新' : '最新首页';
    const hasOlderPage = view.pageIndex < view.totalPages - 1;
    this.btnReportsFirst.setVariant(canFirstOrRetry, 'NEUTRAL', firstLabel);
    this.btnReportsNext.setVariant(hasOlderPage, 'MINT', hasOlderPage ? '更早一页' : '已到末页');
    this.btnPrevItem.setVariant(view.pageItems.length > 1, 'NEUTRAL', '上一份');
    this.btnNextItem.setVariant(view.pageItems.length > 1, 'NEUTRAL', '下一份');
    this.btnOpenPostcard.setVariant(view.selectedReport !== null, 'MINT', '明信片');
    this.btnInspectDetail.setVariant(view.selectedReport !== null, 'GOLD', '完整明细');
  }

  private renderPersistenceSection(s: ShellViewState): void {
    const currentPreviewKey = computeCorruptPreviewKey(s.corruptMarkerPreview);
    if (
      this.activeCorruptDialogPreviewKey !== null &&
      (!s.canConfirmCorruptMarker || currentPreviewKey !== this.activeCorruptDialogPreviewKey)
    ) {
      this.activeCorruptDialogPreviewKey = null;
      if (this.ctx.dialog.isVisible()) {
        this.ctx.dialog.hide();
      }
    }

    const per = s.persistence;
    const isAbnormal = per.status === 'FROZEN' || per.status === 'DELETED';
    this.persistenceCard.refreshArt(this.artLoader, isAbnormal ? 'DANGER' : 'CREAM');
    this.persistRiskBanner.refreshArt(this.artLoader, isAbnormal ? 'DANGER' : 'PILL_HIGHLIGHT');
    this.settingsIcon.refresh(
      this.artLoader,
      per.status === 'READY'
        ? 'b4_icon_shield_ok'
        : per.status === 'FROZEN'
          ? 'b4_icon_danger'
          : 'b4_icon_shield_warn',
      per.status === 'READY' ? HEALING_COLORS.mintDeep : HEALING_COLORS.apricotCoral
    );

    if (s.bindingMode === 'PRODUCTION_UNBOUND') {
      this.persistStatusBadgeLabel.string = '⛔ 正式未绑定';
      this.persistStatusBadgeLabel.color = B4_COLORS.dangerInk.clone();
    } else if (per.status === 'READY') {
      this.persistStatusBadgeLabel.string = '✓ 存档状态正常';
      this.persistStatusBadgeLabel.color = B4_COLORS.mintInk.clone();
    } else if (per.status === 'FROZEN') {
      this.persistStatusBadgeLabel.string = '⚠ 已冻结保护';
      this.persistStatusBadgeLabel.color = B4_COLORS.dangerInk.clone();
    } else if (per.status === 'DELETED') {
      this.persistStatusBadgeLabel.string = '存档已清空';
      this.persistStatusBadgeLabel.color = B4_COLORS.sepiaInk.clone();
    } else {
      this.persistStatusBadgeLabel.string = '⏳ 初始化中';
      this.persistStatusBadgeLabel.color = B4_COLORS.amberInk.clone();
    }

    this.btnToggleDiag.setVariant(true, 'NEUTRAL', this.diagnosticsExpanded ? '收起诊断' : '展开诊断');

    // User-friendly summary lines (default) + collapsible technical diagnostics
    const lines: string[] = [];
    if (per.status === 'READY') {
      lines.push(`• 存档正常（READY）：运行态「${RUN_STATE_TEXT[s.runState]}」`);
      lines.push('• 自动保存使用底层三槽防覆盖保护（非玩家多档槽位）。');
    } else if (per.status === 'INITIALIZING') {
      lines.push('• 存档状态：初始化核验中（INITIALIZING），请稍候。');
    } else if (per.status === 'DELETED') {
      lines.push('• 存档已删除（DELETED）：不会自动建档，请手动点击「开始新游戏」创建新世代。');
    } else if (per.status === 'FROZEN') {
      lines.push(`• ⚠ 存档冻结保护（FROZEN）：${formatSaveFailure(per.reason)}`);
      lines.push('• 冻结态禁止盲目覆盖；如需继续，请先核对恢复或受控删除选项。');
      if (per.corruptMarkerPreview) {
        const cp = per.corruptMarkerPreview;
        lines.push(`• 损坏标记预览：可确认恢复=${String(cp.canConfirmRecovery)} | 警告：${cp.warning}`);
      }
      if (s.activeReconfirmationPrompt) {
        lines.push('• ⚠ 检测到并发状态漂移（CONCURRENT_RECOVERY_STATE_CHANGED），请重新核验预览后再确认。');
      }
    }

    if (s.lastError?.code === 'CONFIRM_REQUIRED') {
      lines.push('• ⚠ 删除确认凭证已过期或时钟异常，请重新点击「删除当前存档」获取新凭证。');
    }
    if (s.bindingMode === 'EXPLICIT_DEV_REAL_ENGINE') {
      lines.push('• 环境说明：当前为显式开发隔离环境，不代表微信真机或正式发行包已通过。');
    } else if (s.bindingMode === 'PRODUCTION_UNBOUND') {
      lines.push('• 正式门禁提示：正式内容包未绑定，已安全阻断，不回退测试夹具。');
    }

    if (this.diagnosticsExpanded) {
      lines.push(`• [诊断] rev=${s.revision} | 模式=${s.bindingMode} | 世代=${per.status === 'READY' ? `${per.identity.generation}/${per.identity.epoch} (物理rev=${per.revision})` : '-'}`);
      if (per.status === 'FROZEN') {
        lines.push(`• [诊断] 安全下限=${per.confirmedFloor ?? '无'} | 备份版本=${per.backupRevision ?? '无'}`);
        if (per.corruptMarkerPreview) {
          const cp = per.corruptMarkerPreview;
          lines.push(`• [诊断] marker=${shortHash(cp.corruptMarkerSha256)} | slots=${shortHash(cp.slotsSnapshotSha256)}`);
        }
      }
      if (s.lastRecovery) {
        lines.push(
          `• [诊断] 最近恢复：${s.lastRecovery.mode} -> ${s.lastRecovery.outcome}${s.lastRecovery.reason ? ` (${formatSaveFailure(s.lastRecovery.reason)})` : ''}`
        );
      }
      if (s.lastNewGame) {
        lines.push(
          s.lastNewGame.ok
            ? `• [诊断] 最近新建：epoch=${s.lastNewGame.reply?.identity.epoch ?? ''} rev=${s.lastNewGame.reply?.revision ?? '0'}`
            : `• [诊断] 最近新建拒绝：${s.lastNewGame.errorCode ? formatErrorCode(s.lastNewGame.errorCode) : ''}`
        );
      }
    } else {
      lines.push('• 技术诊断信息已收起（点击右上角「展开诊断」可查看版本/摘要详情）。');
    }

    this.persistenceBody.string = lines.join('\n');

    // Always-visible risk banner
    if (per.status === 'FROZEN') {
      this.persistRiskLabel.string = '⚠ 高风险保护中：存档已冻结，请仔细核对警告与备份信息后再执行恢复或删除。';
      this.persistRiskLabel.color = B4_COLORS.dangerInk.clone();
    } else if (per.status === 'DELETED') {
      this.persistRiskLabel.string = '⚠ 存档已永久清空：不会自动建档，请手动点击「开始新游戏」。';
      this.persistRiskLabel.color = B4_COLORS.dangerInk.clone();
    } else if (s.bindingMode === 'PRODUCTION_UNBOUND') {
      this.persistRiskLabel.string = '⛔ 正式版本未绑定：已安全阻断，不回退测试夹具或模拟存档。';
      this.persistRiskLabel.color = B4_COLORS.dangerInk.clone();
    } else {
      this.persistRiskLabel.string = '提示：永久删档需两次独立确认；微信开发试玩使用临时档，重开不保证永久保留。';
      this.persistRiskLabel.color = B4_COLORS.amberInk.clone();
    }

    const busy = this.isSafetyBusy(s);
    this.btnRecoverStd.setVariant(s.canRecoverStandard && !busy, 'MINT', '执行标准恢复');
    this.btnConfirmCorrupt.setVariant(s.canConfirmCorruptMarker && !busy, 'GOLD', '确认损坏标记受控恢复');
    this.btnDeleteSave.setVariant(s.canRequestDelete && !busy, 'CORAL', '删除当前存档（需二次确认）');
    this.btnStartNewGame.setVariant(s.canStartNewGame && !busy, 'MINT', '开始新游戏（仅 DELETED）');
  }

  render(s: ShellViewState): void {
    this.lastState = s;
    this.refreshArtVisuals();

    const readability = resolveReadableSaveIdentity(s);
    if (!readability.readable) {
      this.resetReportState(null);
      this.renderReportSection(s, readability);
    } else {
      this.syncReportSnapshotForState(s, readability);
      this.renderReportSection(s, readability);
      this.syncActiveReportDetailDialog(s);
    }

    this.renderPersistenceSection(s);
  }

  getSummarySnapshot(): Record<string, unknown> {
    return {
      persistenceStatus: this.lastState?.persistence.status ?? null,
      canRecoverStandard: this.lastState?.canRecoverStandard ?? false,
      canConfirmCorruptMarker: this.lastState?.canConfirmCorruptMarker ?? false,
      canStartNewGame: this.lastState?.canStartNewGame ?? false,
      canRequestDelete: this.lastState?.canRequestDelete ?? false,
      reportCount: this.reportSnapshot?.total ?? 0,
      reportStaleResetCount: this.reportStaleResetCount,
      selectedReportId: this.selectedReportId,
      reportPageIndex: this.currentPageIndex,
      reportTotalPages: this.totalReportPages,
      reportSnapshotRevision: this.reportSnapshot?.revision ?? null,
      reportSnapshotIdentityKey: this.reportSnapshot?.identityKey ?? null,
      reportSnapshotStatus: this.reportSnapshotStatus,
      reportSnapshotIsStale: this.reportSnapshotStale,
      reportStaleRetryCount: this.reportStaleRetryCount,
      reportScanCount: this.reportScanCount,
      lastReportScanFailureReason: this.lastReportScanFailure?.reason ?? null,
      lastReportScanErrorCode: this.lastReportScanFailure?.errorCode ?? null,
      isDiagnosticsExpanded: this.diagnosticsExpanded,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubArt?.();
    this.unsubArt = null;
    this.resetReportState(null);
  }
}
