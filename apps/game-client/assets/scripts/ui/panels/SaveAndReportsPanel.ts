/**
 * FE-002-I Save State, Controlled Recovery, Two-Step Deletion & Offline Reports Panel.
 *
 * Strictly bound to `persistence()`, `reports(req)`, `recoverSave`, `requestDelete`,
 * `confirmDelete`, and `startNewGame`:
 * - Displays authentic PersistenceView status (INITIALIZING / READY / FROZEN / DELETED)
 * - Never derives new business states from `error.detail`
 * - Never provides force-clear / bypass-freeze buttons
 * - Passes `corruptMarkerPreview.confirmation` verbatim ONLY when `canConfirmRecovery === true`
 * - Enforces irreversible delete two-step confirmation via ConfirmDialog
 * - Requires explicit user click for `startNewGame()` ONLY in DELETED + DELETED
 * - Displays read-only OfflineReport entries (viewing/closing NEVER modifies assets)
 */
import { Label } from 'cc';
import type { Id } from '@idle-fishing/contracts';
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
  createButton,
  createLayoutContainer,
  createUiNode,
  type ButtonHandle,
} from '../CodeFirstFactory';
import { GAME_THEME, localizeKey } from '../GameTheme';
import {
  createTextCard,
  PANEL_HEIGHT,
  PANEL_WIDTH,
  setButtonVisualState,
  type GamePanel,
  type PanelHostContext,
} from './PanelTypes';

function shortHash(v: string | null | undefined): string {
  if (!v) return '无';
  return v.length <= 16 ? v : `${v.slice(0, 16)}...`;
}

export class SaveAndReportsPanel implements GamePanel {
  readonly id = 'reports' as const;
  readonly node;
  private readonly ctx: PanelHostContext;

  private readonly persistenceBody: Label;
  private readonly reportsBody: Label;
  private readonly btnRecoverStd: ButtonHandle;
  private readonly btnConfirmCorrupt: ButtonHandle;
  private readonly btnDeleteSave: ButtonHandle;
  private readonly btnStartNewGame: ButtonHandle;
  private readonly btnReportsFirst: ButtonHandle;
  private readonly btnReportsNext: ButtonHandle;

  private reportCursor: Id | undefined = undefined;
  private reportNextCursor: Id | undefined = undefined;
  private lastState: ShellViewState | null = null;
  private activeCorruptDialogPreviewKey: string | null = null;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.node = createUiNode('SaveAndReportsPanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'SaveReportsCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      10,
      8,
      false
    );
    this.node.addChild(col);

    const persistCard = createTextCard('PersistenceCard', 676, 290, '存档状态、受控恢复与删除（BE-009 正式三槽协议）', ctx.assets);
    this.persistenceBody = persistCard.bodyLabel;
    col.addChild(persistCard.card);

    const { node: row1, layout: r1 } = createLayoutContainer('SaveRow1', 676, 50, 'HORIZONTAL', 8, 0, false);
    this.btnRecoverStd = createButton(
      'BtnSaveRecoverStd',
      '执行标准恢复',
      334,
      46,
      GAME_THEME.primaryBtn,
      ctx.assets.whiteFrame,
      () => {
        if (!this.btnRecoverStd.button.interactable) return;
        void this.ctx.controller.recoverStandard();
      },
      17
    );
    this.btnConfirmCorrupt = createButton(
      'BtnSaveConfirmCorrupt',
      '确认损坏标记受控恢复',
      334,
      46,
      GAME_THEME.warnBtn,
      ctx.assets.whiteFrame,
      () => this.promptCorruptMarkerRecovery(),
      16
    );
    row1.addChild(this.btnRecoverStd.node);
    row1.addChild(this.btnConfirmCorrupt.node);
    col.addChild(row1);

    const { node: row2, layout: r2 } = createLayoutContainer('SaveRow2', 676, 50, 'HORIZONTAL', 8, 0, false);
    this.btnDeleteSave = createButton(
      'BtnSaveRequestDelete',
      '删除当前存档（需二次确认）',
      334,
      46,
      GAME_THEME.dangerBtn,
      ctx.assets.whiteFrame,
      () => {
        void this.startDeleteFlow();
      },
      16
    );
    this.btnStartNewGame = createButton(
      'BtnSaveStartNewGame',
      '开始新游戏（仅 DELETED）',
      334,
      46,
      GAME_THEME.successBtn,
      ctx.assets.whiteFrame,
      () => {
        if (!this.btnStartNewGame.button.interactable) return;
        void this.ctx.controller.startNewGame();
      },
      16
    );
    row2.addChild(this.btnDeleteSave.node);
    row2.addChild(this.btnStartNewGame.node);
    col.addChild(row2);

    const { node: row3, layout: r3 } = createLayoutContainer('ReportPageRow', 676, 44, 'HORIZONTAL', 8, 0, false);
    this.btnReportsFirst = createButton('BtnRepFirst', '报告首页', 334, 40, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => {
      this.reportCursor = undefined;
      if (this.lastState) this.render(this.lastState);
    }, 16);
    this.btnReportsNext = createButton('BtnRepNext', '报告下一页', 334, 40, GAME_THEME.primaryBtn, ctx.assets.whiteFrame, () => {
      if (this.reportNextCursor) {
        this.reportCursor = this.reportNextCursor;
        if (this.lastState) this.render(this.lastState);
      }
    }, 16);
    row3.addChild(this.btnReportsFirst.node);
    row3.addChild(this.btnReportsNext.node);
    col.addChild(row3);

    const reportCard = createTextCard('OfflineReportsCard', 676, 400, '离线结算报告（只读展示，不二次发奖）', ctx.assets);
    this.reportsBody = reportCard.bodyLabel;
    col.addChild(reportCard.card);

    r1.updateLayout();
    r2.updateLayout();
    r3.updateLayout();
    colLayout.updateLayout();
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

  render(s: ShellViewState): void {
    this.lastState = s;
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
    const lines: string[] = [
      `运行态：${RUN_STATE_TEXT[s.runState]}（${s.runState}） | 逻辑版本：rev=${s.revision} | 绑定模式：${s.bindingMode}`,
    ];

    if (per.status === 'READY') {
      lines.push(`存档状态：正常（READY） | 世代=${per.identity.generation} | epoch=${per.identity.epoch} | 物理版本=${per.revision}`);
    } else if (per.status === 'INITIALIZING') {
      lines.push('存档状态：初始化中（INITIALIZING）');
    } else if (per.status === 'DELETED') {
      lines.push('存档状态：已删除（DELETED）— 需由玩家主动点击“开始新游戏”创建新世代。');
    } else if (per.status === 'FROZEN') {
      lines.push(`存档状态：已冻结（FROZEN） | 原因：${formatSaveFailure(per.reason)}`);
      lines.push(`已确认下限：${per.confirmedFloor ?? '无'} | 可读备份版本：${per.backupRevision ?? '无'}`);
      if (per.corruptMarkerPreview) {
        const cp = per.corruptMarkerPreview;
        lines.push(
          `损坏标记预览：canConfirm=${String(cp.canConfirmRecovery)} | rev=${cp.verifiedRevision ?? '无'} | marker=${shortHash(cp.corruptMarkerSha256)} | slots=${shortHash(cp.slotsSnapshotSha256)}`
        );
        lines.push(`警告：${cp.warning}`);
      }
      if (s.activeReconfirmationPrompt) {
        lines.push('⚠ 检测到并发状态漂移（CONCURRENT_RECOVERY_STATE_CHANGED），请重新核验最新预览后再确认。');
      }
      lines.push('提示：当前处于冻结态；如确认放弃恢复，可发起受控删除（由后端锁内权威证据核验是否允许）。');
    }

    if (s.lastError?.code === 'CONFIRM_REQUIRED') {
      lines.push('⚠ 删除确认凭证已过期、已消费或时钟异常，请重新点击“删除当前存档”获取新凭证。');
    }

    if (s.lastRecovery) {
      lines.push(
        `最近恢复：mode=${s.lastRecovery.mode} outcome=${s.lastRecovery.outcome}${s.lastRecovery.reason ? ` (${formatSaveFailure(s.lastRecovery.reason)})` : ''}`
      );
    }
    if (s.lastNewGame) {
      lines.push(
        s.lastNewGame.ok
          ? `最近新建存档成功：epoch=${s.lastNewGame.reply?.identity.epoch ?? ''} rev=${s.lastNewGame.reply?.revision ?? '0'}`
          : `最近新建存档拒绝：${s.lastNewGame.errorCode ? formatErrorCode(s.lastNewGame.errorCode) : ''}`
      );
    }
    if (s.bindingMode === 'EXPLICIT_DEV_REAL_ENGINE') {
      lines.push('开发隔离提示：当前为显式开发隔离环境，不代表微信真机运行态或正式发行内容已验收。');
    } else if (s.bindingMode === 'PRODUCTION_UNBOUND') {
      lines.push('正式模式阻断：正式内容包（ISS-005）或必要平台能力尚未就绪，已安全阻断且不回退测试夹具。');
    }

    this.persistenceBody.string = lines.join('\n');

    setButtonVisualState(this.btnRecoverStd, s.canRecoverStandard, GAME_THEME.primaryBtn);
    setButtonVisualState(this.btnConfirmCorrupt, s.canConfirmCorruptMarker, GAME_THEME.warnBtn);
    setButtonVisualState(this.btnDeleteSave, s.canRequestDelete, GAME_THEME.dangerBtn);
    setButtonVisualState(this.btnStartNewGame, s.canStartNewGame, GAME_THEME.successBtn);

    // Paginated offline reports via ReadApi.reports
    let repRes = this.ctx.controller.queryReports({ limit: 3, ...(this.reportCursor ? { cursor: this.reportCursor } : {}) });
    if (repRes.ok === false && repRes.error.code === 'STALE_REVISION' && this.reportCursor) {
      this.reportCursor = undefined;
      repRes = this.ctx.controller.queryReports({ limit: 3 });
    }
    if (repRes.ok === false) {
      this.reportNextCursor = undefined;
      this.reportsBody.string = `离线报告暂不可用（${formatErrorCode(repRes.error.code)}）`;
    } else {
      this.reportNextCursor = repRes.data.nextCursor;
      if (repRes.data.items.length === 0) {
        this.reportsBody.string = '当前暂无已完成离线报告。\n说明：离线报告仅在后端持久化确认后由 ReadApi 只读展示，绝不二次发奖。';
      } else {
        const repLines: string[] = [`已完成离线报告总数：${repRes.data.total}（查看/关闭不修改基础资产）`, ''];
        for (const r of repRes.data.items) {
          const ovEntries = Object.entries(r.acc.baitOverflow)
            .map(([bid, val]) => `${localizeKey(bid)}:实发${val.granted}/溢出${val.overflow}`)
            .join('，');
          repLines.push(
            `• 报告 ${r.id}（有效垂钓 ${formatDurationMs(r.acc.fishingMs)}，暂停 ${formatDurationMs(r.acc.pausedMs)}，超出 ${formatDurationMs(r.acc.lostMs)}）`,
            `  尝试 ${r.acc.attempts} | 成功 ${r.acc.successes} | 空竿 ${r.acc.empty} | XP +${r.acc.xp}（升级 +${r.acc.levels}）`,
            `  收入 ${r.acc.goldIn}金 | 支出 ${r.acc.goldOut}金 | 新鱼自动售 ${r.acc.newFishAutoSaleGold}金 | 鱼获估值 ${r.acc.fishValueGold}金`,
            `  广告奖励锁值 ${r.adRewardGold}金（基数 ${r.adEligibleGold}金，已领=${String(r.adClaimed)}）`,
            `  鱼饵溢出汇总：${ovEntries || '无'}`
          );
        }
        this.reportsBody.string = repLines.join('\n');
      }
    }

    setButtonVisualState(this.btnReportsFirst, Boolean(this.reportCursor), GAME_THEME.neutralBtn);
    setButtonVisualState(this.btnReportsNext, Boolean(this.reportNextCursor), GAME_THEME.primaryBtn);
  }

  getSummarySnapshot(): Record<string, unknown> {
    return {
      persistenceStatus: this.lastState?.persistence.status ?? null,
      canRecoverStandard: this.lastState?.canRecoverStandard ?? false,
      canConfirmCorruptMarker: this.lastState?.canConfirmCorruptMarker ?? false,
      canStartNewGame: this.lastState?.canStartNewGame ?? false,
      canRequestDelete: this.lastState?.canRequestDelete ?? false,
      reportCount: this.lastState?.reports.length ?? 0,
    };
  }
}
