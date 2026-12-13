/**
 * FE-UI-001 Fresh Healing Illustration Offline Reports & Save Safety Panel (Checkpoint C / C-V05 & C-V06).
 *
 * Strictly bound to `persistence()`, `reports(req)`, `recoverSave`, `requestDelete`,
 * `confirmDelete`, `clearDeleteChallenge`, and `startNewGame`:
 * - Top card (`OfflineReportsCard`): illustrated read-only Offline Fishing Report with duration breakdown,
 *   yields, report gold vs real-time player gold, bait overflow, empty state, and pagination (`limit: 3`).
 *   Viewing or closing NEVER recalculates or double-grants rewards.
 * - Bottom card (`PersistenceCard`): authentic PersistenceView & RunState guidance with zero loss of real
 *   risk semantics; preserves `recoverStandard`, verbatim `corruptMarkerPreview.confirmation` + drift
 *   reconfirmation/auto-hide, strict 2-step `requestDelete`/`confirmDelete`/`clearDeleteChallenge`, and
 *   explicit `DELETED + DELETED` `startNewGame()`.
 * - Preserves 100% of FE-002/FE-003 button names and `getSummarySnapshot()` keys.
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
import { HEALING_COLORS, localizeKey } from '../GameTheme';
import {
  PANEL_HEIGHT,
  PANEL_WIDTH,
  type GamePanel,
  type PanelHostContext,
} from './PanelTypes';
import type { HealingArtLoader } from './ui-kit/HealingArtLoader';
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
  applyHealingSprite,
  createHealingButton,
  createHealingCard,
  type HealingButtonHandle,
  type HealingCardHandle,
} from './ui-kit/HealingComponents';

function shortHash(v: string | null | undefined): string {
  if (!v) return '无';
  return v.length <= 16 ? v : `${v.slice(0, 16)}...`;
}

export class SaveAndReportsPanel implements GamePanel {
  readonly id = 'reports' as const;
  readonly node: Node;
  private readonly ctx: PanelHostContext;
  private readonly artLoader: HealingArtLoader | null;

  // Top Section: Offline Reports (C-V05)
  private readonly reportCard: HealingCardHandle;
  private readonly reportIconSprite: Sprite;
  private readonly reportTitleLabel: Label;
  private readonly btnReportsFirst: HealingButtonHandle;
  private readonly btnReportsNext: HealingButtonHandle;
  private readonly reportSubLabel: Label;
  private readonly btnPrevItem: HealingButtonHandle;
  private readonly btnNextItem: HealingButtonHandle;
  private readonly btnInspectDetail: HealingButtonHandle;

  private readonly reportContentNode: Node;
  private readonly durWells: HealingCardHandle[] = [];
  private readonly durLabels: Label[] = [];
  private readonly yieldWells: HealingCardHandle[] = [];
  private readonly yieldSprites: Sprite[] = [];
  private readonly yieldLabels: Label[] = [];
  private readonly reportOverflowLabel: Label;
  private readonly reportFooterLabel: Label;

  private readonly reportEmptyNode: Node;
  private readonly emptyBobberSprite: Sprite;
  private readonly reportEmptyLabel: Label;

  // Bottom Section: Save State, Controlled Recovery, Delete & New Game (C-V06)
  private readonly persistenceCard: HealingCardHandle;
  private readonly settingsIconSprite: Sprite;
  private readonly persistStatusBadge: HealingCardHandle;
  private readonly persistStatusBadgeLabel: Label;
  private readonly persistDetailWell: HealingCardHandle;
  private readonly persistenceBody: Label;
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
  private unsubArt: (() => void) | null = null;
  private disposed = false;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.artLoader = ctx.artLoader ?? ctx.assets.artLoader ?? null;
    this.node = createUiNode('SaveAndReportsPanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'SaveReportsCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      8,
      4,
      false
    );
    this.node.addChild(col);

    // =========================================================================
    // 1. Offline Fishing Reports Card (426 px)
    // =========================================================================
    this.reportCard = createHealingCard('OfflineReportsCard', 676, 426, ctx.assets, this.artLoader, 'CREAM');

    const rIconNode = createUiNode('RepHeaderIcon', 32, 32);
    rIconNode.setPosition(-306, 186, 0);
    this.reportIconSprite = rIconNode.addComponent(Sprite);
    this.reportIconSprite.type = Sprite.Type.SIMPLE;
    this.reportIconSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    applyHealingSprite(
      this.reportIconSprite,
      this.artLoader?.getFrame('icon_report') ?? null,
      ctx.assets.whiteFrame,
      HEALING_COLORS.mintDeep,
      false
    );
    this.reportCard.node.addChild(rIconNode);

    const { node: rTitleNode, label: rTitleLbl } = createLabel('OfflineReportsCard_Title', '离线垂钓简报', {
      fontSize: 19,
      width: 344,
      height: 28,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    rTitleNode.setPosition(-112, 186, 0);
    this.reportTitleLabel = rTitleLbl;
    this.reportCard.node.addChild(rTitleNode);

    this.btnReportsFirst = createHealingButton(
      'BtnRepFirst',
      '最新首页',
      116,
      34,
      'NEUTRAL',
      ctx.assets,
      () => this.handleFirstOrRetryClick(),
      14,
      this.artLoader
    );
    this.btnReportsFirst.node.setPosition(136, 186, 0);
    this.reportCard.node.addChild(this.btnReportsFirst.node);

    this.btnReportsNext = createHealingButton(
      'BtnRepNext',
      '更早一页',
      116,
      34,
      'MINT',
      ctx.assets,
      () => this.handleNextPageClick(),
      14,
      this.artLoader
    );
    this.btnReportsNext.node.setPosition(262, 186, 0);
    this.reportCard.node.addChild(this.btnReportsNext.node);

    // Sub-header row for active report index & inspection
    const { node: subNode, label: subLbl } = createLabel('RepSubSummary', '等待离线简报…', {
      fontSize: 14,
      width: 368,
      height: 24,
      color: HEALING_COLORS.mutedInk,
      overflow: Label.Overflow.SHRINK,
    });
    subNode.setPosition(-136, 148, 0);
    this.reportSubLabel = subLbl;
    this.reportCard.node.addChild(subNode);

    this.btnPrevItem = createHealingButton(
      'BtnRepPrevItem',
      '上一份',
      84,
      28,
      'NEUTRAL',
      ctx.assets,
      () => this.stepReportItem(-1),
      13,
      this.artLoader
    );
    this.btnPrevItem.node.setPosition(98, 148, 0);
    this.reportCard.node.addChild(this.btnPrevItem.node);

    this.btnNextItem = createHealingButton(
      'BtnRepNextItem',
      '下一份',
      84,
      28,
      'NEUTRAL',
      ctx.assets,
      () => this.stepReportItem(1),
      13,
      this.artLoader
    );
    this.btnNextItem.node.setPosition(188, 148, 0);
    this.reportCard.node.addChild(this.btnNextItem.node);

    this.btnInspectDetail = createHealingButton(
      'BtnRepInspectDetail',
      '完整明细',
      92,
      28,
      'GOLD',
      ctx.assets,
      () => this.inspectActiveReport(),
      13,
      this.artLoader
    );
    this.btnInspectDetail.node.setPosition(282, 148, 0);
    this.reportCard.node.addChild(this.btnInspectDetail.node);

    // Report populated body group
    this.reportContentNode = createUiNode('RepContentGroup', 652, 326);
    this.reportContentNode.setPosition(0, -34, 0);

    // 3 Duration pills
    const durX = [-214, 0, 214];
    for (let i = 0; i < 3; i += 1) {
      const well = createHealingCard(`RepDurWell_${i}`, 206, 54, ctx.assets, this.artLoader, 'WELL');
      well.node.setPosition(durX[i], 132, 0);
      const { node: dLblNode, label: dLbl } = createLabel(`RepDurLbl_${i}`, '', {
        fontSize: 14,
        lineHeight: 19,
        width: 192,
        height: 44,
        hAlign: HorizontalTextAlignment.CENTER,
        color: HEALING_COLORS.espressoInk,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      well.node.addChild(dLblNode);
      this.durWells.push(well);
      this.durLabels.push(dLbl);
      this.reportContentNode.addChild(well.node);
    }

    // 2x2 Yield Grid
    const yieldSpecs: readonly { x: number; y: number; color: ReturnType<typeof HEALING_COLORS.mintDeep.clone> }[] = [
      { x: -162, y: 66, color: HEALING_COLORS.mintPrimary },
      { x: 162, y: 66, color: HEALING_COLORS.honeyGold },
      { x: -162, y: 0, color: HEALING_COLORS.honeyGold },
      { x: 162, y: 0, color: HEALING_COLORS.apricotCoral },
    ];
    for (let i = 0; i < 4; i += 1) {
      const spec = yieldSpecs[i];
      const well = createHealingCard(`RepYieldWell_${i}`, 314, 58, ctx.assets, this.artLoader, 'WELL');
      well.node.setPosition(spec.x, spec.y, 0);
      const iconN = createUiNode(`RepYieldIcon_${i}`, 38, 38);
      iconN.setPosition(-126, 0, 0);
      const sp = iconN.addComponent(Sprite);
      sp.type = Sprite.Type.SIMPLE;
      sp.sizeMode = Sprite.SizeMode.CUSTOM;
      sp.spriteFrame = ctx.assets.whiteFrame;
      sp.color = spec.color.clone();
      well.node.addChild(iconN);

      const { node: yLblNode, label: yLbl } = createLabel(`RepYieldLbl_${i}`, '', {
        fontSize: 14,
        lineHeight: 20,
        width: 244,
        height: 46,
        color: HEALING_COLORS.espressoInk,
        overflow: Label.Overflow.SHRINK,
      });
      yLblNode.setPosition(22, 0, 0);
      well.node.addChild(yLblNode);

      this.yieldWells.push(well);
      this.yieldSprites.push(sp);
      this.yieldLabels.push(yLbl);
      this.reportContentNode.addChild(well.node);
    }

    const { node: ovNode, label: ovLbl } = createLabel('OfflineReportsCard_Body', '', {
      fontSize: 14,
      lineHeight: 21,
      width: 640,
      height: 76,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    ovNode.setPosition(0, -84, 0);
    this.reportOverflowLabel = ovLbl;
    this.reportContentNode.addChild(ovNode);

    const { node: rFootNode, label: rFootLbl } = createLabel(
      'RepReadOnlyFooter',
      '说明：离线收益已在返航结算时入账 · 本页仅作只读展示，反复打开或翻页绝不重复发奖',
      {
        fontSize: 13,
        width: 640,
        height: 24,
        hAlign: HorizontalTextAlignment.CENTER,
        color: HEALING_COLORS.mintDeep,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      }
    );
    rFootNode.setPosition(0, -144, 0);
    this.reportFooterLabel = rFootLbl;
    this.reportContentNode.addChild(rFootNode);
    this.reportCard.node.addChild(this.reportContentNode);

    // Calm empty state container
    this.reportEmptyNode = createUiNode('RepEmptyGroup', 640, 290);
    this.reportEmptyNode.setPosition(0, -40, 0);
    const ebNode = createUiNode('RepEmptyArt', 84, 84);
    ebNode.setPosition(0, 56, 0);
    this.emptyBobberSprite = ebNode.addComponent(Sprite);
    this.emptyBobberSprite.type = Sprite.Type.SIMPLE;
    this.emptyBobberSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    applyHealingSprite(
      this.emptyBobberSprite,
      this.artLoader?.getFrame('prop_bobber') ?? null,
      ctx.assets.whiteFrame,
      HEALING_COLORS.mintPrimary,
      false
    );
    this.reportEmptyNode.addChild(ebNode);

    const { node: eTxtNode, label: eTxtLbl } = createLabel(
      'RepEmptyText',
      '暂无已完成离线简报\n离开游戏切入后台或关闭重开后，系统将按真实离线时长结算并生成只读报告（绝不二次发奖）。',
      {
        fontSize: 16,
        lineHeight: 24,
        width: 580,
        height: 110,
        hAlign: HorizontalTextAlignment.CENTER,
        color: HEALING_COLORS.mutedInk,
        overflow: Label.Overflow.SHRINK,
      }
    );
    eTxtNode.setPosition(0, -42, 0);
    this.reportEmptyLabel = eTxtLbl;
    this.reportEmptyNode.addChild(eTxtNode);
    this.reportEmptyNode.active = false;
    this.reportCard.node.addChild(this.reportEmptyNode);
    col.addChild(this.reportCard.node);

    // =========================================================================
    // 2. Save Security, Controlled Recovery & Deletion Card (438 px)
    // =========================================================================
    this.persistenceCard = createHealingCard('PersistenceCard', 676, 438, ctx.assets, this.artLoader, 'CREAM');

    const sIconNode = createUiNode('SaveSettingsIcon', 32, 32);
    sIconNode.setPosition(-306, 192, 0);
    this.settingsIconSprite = sIconNode.addComponent(Sprite);
    this.settingsIconSprite.type = Sprite.Type.SIMPLE;
    this.settingsIconSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    applyHealingSprite(
      this.settingsIconSprite,
      this.artLoader?.getFrame('icon_settings') ?? null,
      ctx.assets.whiteFrame,
      HEALING_COLORS.espressoInk,
      false
    );
    this.persistenceCard.node.addChild(sIconNode);

    const { node: pTitleNode } = createLabel('PersistenceCard_Title', '设置与存档安全（正式三槽防覆盖协议）', {
      fontSize: 18,
      width: 400,
      height: 28,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    pTitleNode.setPosition(-84, 192, 0);
    this.persistenceCard.node.addChild(pTitleNode);

    this.persistStatusBadge = createHealingCard('PersistBadgePill', 184, 34, ctx.assets, this.artLoader, 'PILL');
    this.persistStatusBadge.node.setPosition(226, 192, 0);
    const { node: pbLblNode, label: pbLbl } = createLabel('PersistBadgeLabel', '同步中', {
      fontSize: 14,
      width: 172,
      height: 24,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.mintDeep,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    this.persistStatusBadgeLabel = pbLbl;
    this.persistStatusBadge.node.addChild(pbLblNode);
    this.persistenceCard.node.addChild(this.persistStatusBadge.node);

    this.persistDetailWell = createHealingCard('PersistDetailWell', 644, 214, ctx.assets, this.artLoader, 'WELL');
    this.persistDetailWell.node.setPosition(0, 62, 0);
    const { node: pBodyNode, label: pBodyLbl } = createLabel('PersistenceCard_Body', '等待存档投影…', {
      fontSize: 15,
      lineHeight: 22,
      width: 620,
      height: 194,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    pBodyLbl.verticalAlign = Label.VerticalAlign.TOP;
    this.persistenceBody = pBodyLbl;
    this.persistDetailWell.node.addChild(pBodyNode);
    this.persistenceCard.node.addChild(this.persistDetailWell.node);

    const { node: sWarnNode } = createLabel(
      'PersistSafetyNote',
      '安全保护：永久删档需两次独立确认；若触发异常冻结，需按受控预览恢复，绝不静默清档。',
      {
        fontSize: 13,
        width: 644,
        height: 22,
        hAlign: HorizontalTextAlignment.CENTER,
        color: HEALING_COLORS.mutedInk,
        overflow: Label.Overflow.SHRINK,
      }
    );
    sWarnNode.setPosition(0, -60, 0);
    this.persistenceCard.node.addChild(sWarnNode);

    this.btnRecoverStd = createHealingButton(
      'BtnSaveRecoverStd',
      '执行标准恢复',
      314,
      46,
      'MINT',
      ctx.assets,
      () => {
        if (!this.btnRecoverStd.button.interactable) return;
        void this.ctx.controller.recoverStandard();
      },
      16,
      this.artLoader
    );
    this.btnRecoverStd.node.setPosition(-165, -104, 0);
    this.persistenceCard.node.addChild(this.btnRecoverStd.node);

    this.btnConfirmCorrupt = createHealingButton(
      'BtnSaveConfirmCorrupt',
      '确认损坏标记受控恢复',
      314,
      46,
      'GOLD',
      ctx.assets,
      () => this.promptCorruptMarkerRecovery(),
      15,
      this.artLoader
    );
    this.btnConfirmCorrupt.node.setPosition(165, -104, 0);
    this.persistenceCard.node.addChild(this.btnConfirmCorrupt.node);

    this.btnDeleteSave = createHealingButton(
      'BtnSaveRequestDelete',
      '删除当前存档（需二次确认）',
      314,
      46,
      'CORAL',
      ctx.assets,
      () => {
        void this.startDeleteFlow();
      },
      15,
      this.artLoader
    );
    this.btnDeleteSave.node.setPosition(-165, -162, 0);
    this.persistenceCard.node.addChild(this.btnDeleteSave.node);

    this.btnStartNewGame = createHealingButton(
      'BtnSaveStartNewGame',
      '开始新游戏（仅已删档可用）',
      314,
      46,
      'MINT',
      ctx.assets,
      () => {
        if (!this.btnStartNewGame.button.interactable) return;
        void this.ctx.controller.startNewGame();
      },
      15,
      this.artLoader
    );
    this.btnStartNewGame.node.setPosition(165, -162, 0);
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

  private refreshArtVisuals(): void {
    this.reportCard.refreshArt(this.artLoader);
    this.persistenceCard.refreshArt(this.artLoader);
    this.persistStatusBadge.refreshArt(this.artLoader);
    this.persistDetailWell.refreshArt(this.artLoader);

    applyHealingSprite(
      this.reportIconSprite,
      this.artLoader?.getFrame('icon_report') ?? null,
      this.ctx.assets.whiteFrame,
      HEALING_COLORS.mintDeep,
      false
    );
    applyHealingSprite(
      this.settingsIconSprite,
      this.artLoader?.getFrame('icon_settings') ?? null,
      this.ctx.assets.whiteFrame,
      HEALING_COLORS.espressoInk,
      false
    );
    applyHealingSprite(
      this.emptyBobberSprite,
      this.artLoader?.getFrame('prop_bobber') ?? null,
      this.ctx.assets.whiteFrame,
      HEALING_COLORS.mintPrimary,
      false
    );

    const yieldArtKeys = ['fish_carp', 'prop_bobber', 'icon_coin', 'icon_bait'] as const;
    const yieldFallback = [
      HEALING_COLORS.mintPrimary,
      HEALING_COLORS.honeyGold,
      HEALING_COLORS.honeyGold,
      HEALING_COLORS.apricotCoral,
    ];
    for (let i = 0; i < 4; i += 1) {
      this.yieldWells[i].refreshArt(this.artLoader);
      applyHealingSprite(
        this.yieldSprites[i],
        this.artLoader?.getFrame(yieldArtKeys[i]) ?? null,
        this.ctx.assets.whiteFrame,
        yieldFallback[i],
        false
      );
    }
    for (const w of this.durWells) w.refreshArt(this.artLoader);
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

  private formatReportDetailTitle(r: OfflineReport): string {
    return `离线垂钓简报明细 · ${r.id}`;
  }

  private formatReportDetailBody(r: OfflineReport, s: ShellViewState | null): string {
    const ovEntries = Object.entries(r.acc.baitOverflow)
      .map(([bid, val]) => `${localizeKey(bid)}：实发 ${val.granted} 个 / 溢出 ${val.overflow} 个`)
      .join('\n  ');
    const usedEntries = Object.entries(r.acc.baitUsed)
      .map(([bid, cnt]) => `${localizeKey(bid)} ×${cnt}`)
      .join('、');

    return [
      `有效垂钓：${formatDurationMs(r.acc.fishingMs)} | 暂停：${formatDurationMs(r.acc.pausedMs)} | 超上限：${formatDurationMs(r.acc.lostMs)}`,
      `抛竿尝试：${r.acc.attempts} 次 | 成功上钩：${r.acc.successes} 条 | 空竿：${r.acc.empty} 次`,
      `获得经验：+${r.acc.xp} XP（升级 +${r.acc.levels}）`,
      `报告金币收入：+${r.acc.goldIn} 金 | 支出：-${r.acc.goldOut} 金（其中自动售鱼 ${r.acc.newFishAutoSaleGold} 金）`,
      `报告期鱼获估值：${r.acc.fishValueGold} 金 | 当前实时余额：${s?.player?.gold ?? '-'} 金`,
      `消耗鱼饵：${usedEntries || '仅免费饵或无消耗'}`,
      `鱼饵溢出记录：${ovEntries || '无溢出'}`,
      `广告奖励锁值：${r.adRewardGold} 金（基数 ${r.adEligibleGold} 金，已领=${String(r.adClaimed)}；BE-010 暂停暂不开放领取）`,
    ].join('\n');
  }

  private inspectActiveReport(): void {
    const r = this.currentPageReports[this.reportItemIdx];
    if (!r) return;
    const title = this.formatReportDetailTitle(r);
    const body = this.formatReportDetailBody(r, this.lastState);
    this.activeReportDetailDialogId = r.id;
    this.activeReportDetailDialogTitle = title;
    this.activeReportDetailReportFp = fingerprintReportList([r]);
    this.ctx.dialog.showInfo(title, body);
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
      // Another modal (e.g. delete / corrupt recovery) is currently displayed; never touch it.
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
      this.ctx.dialog.showInfo(this.activeReportDetailDialogTitle, this.formatReportDetailBody(live, s));
    }
  }

  private promptCorruptMarkerRecovery(): void {
    const s = this.lastState;
    const p = s?.corruptMarkerPreview;
    if (!s || !s.canConfirmCorruptMarker || !p || !p.canConfirmRecovery) return;
    // Capture an immutable verbatim copy of the displayed confirmation object and track preview key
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
      onConfirm: () => {
        this.activeCorruptDialogPreviewKey = null;
        void this.ctx.controller.confirmCorruptMarkerRecovery(boundConfirmation);
      },
      onCancel: () => {
        this.activeCorruptDialogPreviewKey = null;
      },
    });
  }

  private async startDeleteFlow(): Promise<void> {
    const s = this.lastState;
    if (!s || !s.canRequestDelete) return;
    const req = await this.ctx.controller.requestDelete();
    if (req.ok === false) {
      this.ctx.dialog.showInfo('无法发起删除', formatErrorCode(req.error.code));
      return;
    }
    const ch = req.data;
    this.ctx.dialog.showConfirm({
      title: '⚠ 危险操作：确认永久删除存档',
      body: [
        '删除存档后当前所有金币、鱼获、装备、图鉴与纪录将不可逆清空！',
        `存储域：${ch.binding.domain}`,
        `世代 / 版本：${ch.binding.identity ? `${ch.binding.identity.generation}/${ch.binding.identity.epoch}` : '无'} | rev=${ch.binding.revision ?? '无'}`,
        `证据指纹：${shortHash(ch.binding.evidenceHash)}`,
        `确认截止时间戳：${ch.expiresAt}`,
        '',
        '删除完成后将进入 DELETED 态，不会自动建档，需手动点击“开始新游戏”。',
      ].join('\n'),
      confirmLabel: '确认永久删除',
      cancelLabel: '取消删除',
      danger: true,
      onConfirm: () => {
        void this.ctx.controller.confirmDelete(ch.token);
      },
      onCancel: () => {
        this.ctx.controller.clearDeleteChallenge();
      },
    });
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
      this.btnInspectDetail.setVariant(false, 'GOLD', '完整明细');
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
      this.btnInspectDetail.setVariant(false, 'GOLD', '完整明细');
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
          : '当前暂无已完成离线报告。\n说明：离开游戏切入后台或关闭重开后，满足离线条件时由后端只读结算并记录，绝不二次发奖。';
    } else {
      const r = view.selectedReport;
      this.reportContentNode.active = true;
      this.reportEmptyNode.active = false;
      this.reportTitleLabel.string = this.reportSnapshotStale
        ? `离线垂钓简报（共 ${this.reportSnapshot.total} 份 · 非最新）`
        : `离线垂钓简报（共 ${this.reportSnapshot.total} 份）`;
      this.reportSubLabel.string = `第 ${view.pageIndex + 1}/${view.totalPages} 页 · 本页 ${view.itemInPageIndex + 1}/${view.pageItems.length} · ${r.id}`;

      this.durLabels[0].string = `有效垂钓时长\n${formatDurationMs(r.acc.fishingMs)}`;
      this.durLabels[1].string = `满仓/缺饵暂停\n${formatDurationMs(r.acc.pausedMs)}`;
      this.durLabels[2].string = `超出上限弃置\n${formatDurationMs(r.acc.lostMs)}`;

      this.yieldLabels[0].string = `成功渔获：${r.acc.successes} 条\n抛竿 ${r.acc.attempts} 次 · 空竿 ${r.acc.empty}`;
      this.yieldLabels[1].string = `获得经验：+${r.acc.xp}\n离线提升：+${r.acc.levels} 级`;
      this.yieldLabels[2].string = `报告入账：+${r.acc.goldIn} / 支出 -${r.acc.goldOut} 金\n当前实时余额：${s.player?.gold ?? '-'} 金`;
      const baitUsedCount = Object.values(r.acc.baitUsed).reduce((acc, v) => acc + BigInt(v), 0n);
      this.yieldLabels[3].string = `鱼获估值：${r.acc.fishValueGold} 金（自动售 ${r.acc.newFishAutoSaleGold} 金）\n累计耗饵：${baitUsedCount.toString()} 个`;

      const ovEntries = Object.entries(r.acc.baitOverflow)
        .map(([bid, val]) => `${localizeKey(bid)}:实发${val.granted}/溢出${val.overflow}`)
        .join('，');
      this.reportOverflowLabel.string = [
        `• 鱼饵溢出明细：${ovEntries || '无'}`,
        `• 激励视频加成（BE-010 未开放）：报告锁值 ${r.adRewardGold} 金（基数 ${r.adEligibleGold} 金，已领=${String(r.adClaimed)}）`,
      ].join('\n');
      this.reportFooterLabel.string =
        this.reportSnapshotStale && this.lastReportScanFailure
          ? `⚠ 非最新（刷新失败）：${formatReportScanFailure(this.lastReportScanFailure)}`
          : '只读历史简报 · 查看与翻页不修改资产，不重新计算离线规则';
    }

    const canFirstOrRetry = this.reportSnapshotStale || view.pageIndex > 0;
    const firstLabel = this.reportSnapshotStale ? '刷新最新' : '最新首页';
    const hasOlderPage = view.pageIndex < view.totalPages - 1;
    this.btnReportsFirst.setVariant(canFirstOrRetry, 'NEUTRAL', firstLabel);
    this.btnReportsNext.setVariant(hasOlderPage, 'MINT', hasOlderPage ? '更早一页' : '已到末页');
    this.btnPrevItem.setVariant(view.pageItems.length > 1, 'NEUTRAL', '上一份');
    this.btnNextItem.setVariant(view.pageItems.length > 1, 'NEUTRAL', '下一份');
    this.btnInspectDetail.setVariant(view.selectedReport !== null, 'GOLD', '完整明细');
  }

  render(s: ShellViewState): void {
    this.lastState = s;
    this.refreshArtVisuals();

    // -------------------------------------------------------------------------
    // Top: Identity-Bound Consistent Read-Only Offline Reports Snapshot (CR1-01..08)
    // -------------------------------------------------------------------------
    const readability = resolveReadableSaveIdentity(s);
    if (!readability.readable) {
      this.resetReportState(null);
      this.renderReportSection(s, readability);
    } else {
      this.syncReportSnapshotForState(s, readability);
      this.renderReportSection(s, readability);
      this.syncActiveReportDetailDialog(s);
    }

    // -------------------------------------------------------------------------
    // Bottom: Save State, Recovery & Deletion (Preserve Drift & Confirmation Guards)
    // -------------------------------------------------------------------------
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
    if (per.status === 'READY') {
      this.persistStatusBadgeLabel.string = '✓ 存档状态正常';
      this.persistStatusBadgeLabel.color = HEALING_COLORS.mintDeep.clone();
    } else if (per.status === 'FROZEN') {
      this.persistStatusBadgeLabel.string = '⚠ 已冻结保护';
      this.persistStatusBadgeLabel.color = HEALING_COLORS.apricotCoral.clone();
    } else if (per.status === 'DELETED') {
      this.persistStatusBadgeLabel.string = '存档已清空';
      this.persistStatusBadgeLabel.color = HEALING_COLORS.mutedInk.clone();
    } else {
      this.persistStatusBadgeLabel.string = '⏳ 初始化中';
      this.persistStatusBadgeLabel.color = HEALING_COLORS.honeyGold.clone();
    }

    const lines: string[] = [
      `• 运行态：${RUN_STATE_TEXT[s.runState]}（${s.runState}） | 逻辑版本 rev=${s.revision} | 模式：${s.bindingMode}`,
    ];

    if (per.status === 'READY') {
      lines.push(
        `• 存档正常（READY）：世代 ${per.identity.generation} / ${per.identity.epoch} | 物理版本 rev=${per.revision}`
      );
    } else if (per.status === 'INITIALIZING') {
      lines.push('• 存档状态：初始化中（INITIALIZING），请稍候完成三槽核验。');
    } else if (per.status === 'DELETED') {
      lines.push('• 存档已删除（DELETED）：不会自动建档，请手动点击「开始新游戏」创建新世代。');
    } else if (per.status === 'FROZEN') {
      lines.push(`• 存档冻结保护（FROZEN）：${formatSaveFailure(per.reason)}`);
      lines.push(`• 已确认安全下限：${per.confirmedFloor ?? '无'} | 可读备份版本：${per.backupRevision ?? '无'}`);
      if (per.corruptMarkerPreview) {
        const cp = per.corruptMarkerPreview;
        lines.push(
          `• 损坏标记预览：canConfirm=${String(cp.canConfirmRecovery)} | rev=${cp.verifiedRevision ?? '无'} | marker=${shortHash(cp.corruptMarkerSha256)} | slots=${shortHash(cp.slotsSnapshotSha256)}`
        );
        lines.push(`  警告：${cp.warning}`);
      }
      if (s.activeReconfirmationPrompt) {
        lines.push('• ⚠ 检测到并发状态漂移（CONCURRENT_RECOVERY_STATE_CHANGED），请重新核验预览后再确认。');
      }
      lines.push('• 提示：冻结态禁止盲目覆盖；如确认放弃恢复，可发起受控删除由锁内证据裁决。');
    }

    if (s.lastError?.code === 'CONFIRM_REQUIRED') {
      lines.push('• ⚠ 删除确认凭证已过期或时钟异常，请重新点击「删除当前存档」获取新凭证。');
    }
    if (s.lastRecovery) {
      lines.push(
        `• 最近恢复：${s.lastRecovery.mode} -> ${s.lastRecovery.outcome}${s.lastRecovery.reason ? ` (${formatSaveFailure(s.lastRecovery.reason)})` : ''}`
      );
    }
    if (s.lastNewGame) {
      lines.push(
        s.lastNewGame.ok
          ? `• 最近新建存档成功：epoch=${s.lastNewGame.reply?.identity.epoch ?? ''} rev=${s.lastNewGame.reply?.revision ?? '0'}`
          : `• 最近新建存档拒绝：${s.lastNewGame.errorCode ? formatErrorCode(s.lastNewGame.errorCode) : ''}`
      );
    }
    if (s.bindingMode === 'EXPLICIT_DEV_REAL_ENGINE') {
      lines.push('• 环境说明：当前为显式开发隔离环境，不代表微信真机或正式发行包已通过。');
    } else if (s.bindingMode === 'PRODUCTION_UNBOUND') {
      lines.push('• 正式门禁提示：正式内容包未绑定，已安全阻断，不回退测试夹具。');
    }

    this.persistenceBody.string = lines.join('\n');

    this.btnRecoverStd.setVariant(s.canRecoverStandard, 'MINT', '执行标准恢复');
    this.btnConfirmCorrupt.setVariant(s.canConfirmCorruptMarker, 'GOLD', '确认损坏标记受控恢复');
    this.btnDeleteSave.setVariant(s.canRequestDelete, 'CORAL', '删除当前存档（需二次确认）');
    this.btnStartNewGame.setVariant(s.canStartNewGame, 'MINT', '开始新游戏（仅 DELETED）');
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
