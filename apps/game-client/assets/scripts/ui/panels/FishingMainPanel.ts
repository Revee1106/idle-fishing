/**
 * FE-002-E Portrait Main Fishing Panel.
 *
 * Renders strictly from ReadApi projections (player, fishing, inventory, policies, adOptions, notices):
 * - Player level, XP/nextXp, gold, offline allowance & temporary extension, speed boost status
 * - Current region/position, rod/line/bait, bait stock & auto-replenish summary
 * - Current phase, public progress ratio bar (visual only, decoupled from business truth), public encounterKey
 * - Legal pauseReason banner & warehouse/pending fish alert
 * - Real START_FISHING / STOP_FISHING / RESUME_FISHING / RESTORE_PREFERRED_BAIT commands
 * - Zero leakage of PlannedFish, FightPlan, hidden weight/color, probability, or hidden pity.
 */
import { Label, Node, UITransform } from 'cc';
import {
  formatDurationMs,
  formatErrorCode,
  PAUSE_REASON_TEXT,
  PHASE_TEXT,
  RUN_STATE_TEXT,
} from '../../app/ErrorMessages';
import type { ShellViewState } from '../../app/FormalAppController';
import {
  createButton,
  createLabel,
  createLayoutContainer,
  createPanel,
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

const PROGRESS_BAR_WIDTH = 640;

export class FishingMainPanel implements GamePanel {
  readonly id = 'home' as const;
  readonly node: Node;
  private readonly ctx: PanelHostContext;

  private readonly playerBody: Label;
  private readonly gearBody: Label;
  private readonly phaseLabel: Label;
  private readonly progressFill: Node;
  private readonly progressText: Label;
  private readonly pauseBanner: Label;
  private readonly noticeBody: Label;

  private readonly btnStart: ButtonHandle;
  private readonly btnStop: ButtonHandle;
  private readonly btnResume: ButtonHandle;
  private readonly btnRestoreBait: ButtonHandle;
  private readonly btnGoWarehouse: ButtonHandle;

  private lastSummary: Record<string, unknown> = {};

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.node = createUiNode('FishingMainPanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'FishingMainCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      10,
      8,
      false
    );
    this.node.addChild(col);

    // 1. Player & Economy Card
    const playerCard = createTextCard('PlayerSummaryCard', 676, 134, '角色状态与权益', ctx.assets);
    this.playerBody = playerCard.bodyLabel;
    col.addChild(playerCard.card);

    // 2. Current Region & Gear Card
    const gearCard = createTextCard('GearSummaryCard', 676, 140, '当前钓场与装备配置', ctx.assets);
    this.gearBody = gearCard.bodyLabel;
    col.addChild(gearCard.card);

    // 3. Fishing Stage & Public Progress Card
    const stageCard = createPanel('FishingStageCard', 676, 186, GAME_THEME.cardBg, ctx.assets.whiteFrame);
    const { node: sTitle } = createLabel('StageTitle', '垂钓状态机（后端权威）', {
      fontSize: 19,
      width: 648,
      height: 28,
      color: GAME_THEME.accentText,
      isBold: true,
    });
    sTitle.setPosition(0, 68, 0);
    stageCard.addChild(sTitle);

    const { node: phNode, label: phLabel } = createLabel('PhaseText', '阶段：空闲待命', {
      fontSize: 20,
      width: 648,
      height: 30,
      color: GAME_THEME.primaryText,
      isBold: true,
    });
    phNode.setPosition(0, 34, 0);
    this.phaseLabel = phLabel;
    stageCard.addChild(phNode);

    const track = createPanel('ProgressTrack', PROGRESS_BAR_WIDTH, 22, GAME_THEME.progressTrack, ctx.assets.whiteFrame);
    track.setPosition(0, -2, 0);
    this.progressFill = createPanel('ProgressFill', 2, 22, GAME_THEME.progressFill, ctx.assets.whiteFrame);
    const fillTf = this.progressFill.getComponent(UITransform)!;
    fillTf.setAnchorPoint(0, 0.5);
    this.progressFill.setPosition(-PROGRESS_BAR_WIDTH / 2, 0, 0);
    track.addChild(this.progressFill);
    stageCard.addChild(track);

    const { node: pTextNode, label: pText } = createLabel('ProgressText', '进度：0%', {
      fontSize: 15,
      width: 648,
      height: 24,
      color: GAME_THEME.mutedText,
    });
    pTextNode.setPosition(0, -30, 0);
    this.progressText = pText;
    stageCard.addChild(pTextNode);

    const { node: pauseNode, label: pauseLbl } = createLabel('PauseBanner', '', {
      fontSize: 15,
      width: 648,
      height: 32,
      color: GAME_THEME.warnText,
      overflow: Label.Overflow.SHRINK,
    });
    pauseNode.setPosition(0, -64, 0);
    this.pauseBanner = pauseLbl;
    stageCard.addChild(pauseNode);
    col.addChild(stageCard);

    // 4. Primary Action Buttons Row 1
    const { node: row1, layout: row1Layout } = createLayoutContainer('FishingRow1', 676, 54, 'HORIZONTAL', 10, 0, false);
    this.btnStart = createButton(
      'BtnStartFishing',
      '开始垂钓',
      218,
      50,
      GAME_THEME.successBtn,
      ctx.assets.whiteFrame,
      () => {
        if (!this.btnStart.button.interactable) return;
        void this.ctx.controller.dispatchCommand({ type: 'START_FISHING' });
      },
      19
    );
    this.btnStop = createButton(
      'BtnStopFishing',
      '停止垂钓',
      218,
      50,
      GAME_THEME.dangerBtn,
      ctx.assets.whiteFrame,
      () => {
        if (!this.btnStop.button.interactable) return;
        void this.ctx.controller.dispatchCommand({ type: 'STOP_FISHING' });
      },
      19
    );
    this.btnResume = createButton(
      'BtnResumeFishing',
      '继续垂钓',
      218,
      50,
      GAME_THEME.primaryBtn,
      ctx.assets.whiteFrame,
      () => {
        if (!this.btnResume.button.interactable) return;
        void this.ctx.controller.dispatchCommand({ type: 'RESUME_FISHING' });
      },
      19
    );
    row1.addChild(this.btnStart.node);
    row1.addChild(this.btnStop.node);
    row1.addChild(this.btnResume.node);
    col.addChild(row1);

    // 5. Secondary Action Buttons Row 2
    const { node: row2, layout: row2Layout } = createLayoutContainer('FishingRow2', 676, 50, 'HORIZONTAL', 10, 0, false);
    this.btnRestoreBait = createButton(
      'BtnRestorePreferredBait',
      '恢复首选鱼饵',
      332,
      46,
      GAME_THEME.warnBtn,
      ctx.assets.whiteFrame,
      () => {
        if (!this.btnRestoreBait.button.interactable) return;
        void this.ctx.controller.dispatchCommand({ type: 'RESTORE_PREFERRED_BAIT' });
      },
      17
    );
    this.btnGoWarehouse = createButton(
      'BtnGoWarehouseAlert',
      '查看仓库 / 待处理鱼获',
      332,
      46,
      GAME_THEME.neutralBtn,
      ctx.assets.whiteFrame,
      () => {
        this.ctx.router.navigate('warehouse');
      },
      17
    );
    row2.addChild(this.btnRestoreBait.node);
    row2.addChild(this.btnGoWarehouse.node);
    col.addChild(row2);

    // 6. Recent Notices & Command Result Card
    const noticeCard = createTextCard('FishingNoticeCard', 676, 280, '最近结果与公开通知', ctx.assets);
    this.noticeBody = noticeCard.bodyLabel;
    col.addChild(noticeCard.card);

    row1Layout.updateLayout();
    row2Layout.updateLayout();
    colLayout.updateLayout();
  }

  render(s: ShellViewState): void {
    const p = s.player;
    const f = s.fishing;
    const inv = s.inventory;
    const pol = s.policies;

    if (!p || !f || !inv) {
      this.playerBody.string = `运行态：${RUN_STATE_TEXT[s.runState]} | 存储：${s.persistence.status}`;
      this.gearBody.string = '等待正式业务投影加载...';
      this.phaseLabel.string = '阶段：未就绪';
      this.progressText.string = '进度：0%';
      this.pauseBanner.string = s.lastError ? formatErrorCode(s.lastError.code) : '';
      this.noticeBody.string = '暂无通知。';
      setButtonVisualState(this.btnStart, false, GAME_THEME.successBtn);
      setButtonVisualState(this.btnStop, false, GAME_THEME.dangerBtn);
      setButtonVisualState(this.btnResume, false, GAME_THEME.primaryBtn);
      setButtonVisualState(this.btnRestoreBait, false, GAME_THEME.warnBtn);
      return;
    }

    const availableAds = s.adOptions.filter((o) => o.available).length;
    const speedLine = p.speedUntil > 0 ? `加速有效期截止 ${p.speedUntil}` : '当前无加速权益';
    const extLine = p.nextOfflineExtensionMs > 0 ? `+临时延时 ${formatDurationMs(p.nextOfflineExtensionMs)}` : '';
    this.playerBody.string = [
      `等级：Lv.${p.level}  |  经验：${p.xpInLevel} / ${p.nextXp}  |  未分配点：${p.unspent}`,
      `金币：${p.gold}  |  离线额度：${formatDurationMs(p.offlineAllowanceMs)} ${extLine}`,
      `加速：${speedLine}  |  广告可用项：${availableAds}/${s.adOptions.length}（${s.adStatus ? `请求=${s.adStatus.status}` : '无进行中请求'}）`,
    ].join('\n');

    const baitStockVal = inv.baitStock[f.selection.baitId];
    const baitStockText = baitStockVal !== undefined ? `库存 ${baitStockVal}` : '免费/拟饵';
    const fallbackNote =
      f.selection.baitId !== f.preferredBaitId
        ? `（已回退，首选：${localizeKey(f.preferredBaitId)}）`
        : '';
    const replenishText = pol?.replenish.enabled
      ? `自动补货：开（每批 ${pol.replenish.batch}，保留金币 ${pol.replenish.reserveGold}，不足时 ${pol.replenish.onInsufficient}）`
      : '自动补货：关';
    this.gearBody.string = [
      `地区 / 钓位：${localizeKey(f.selection.regionId)} / ${localizeKey(f.selection.positionId)}`,
      `装备：竿=${localizeKey(f.selection.rodId)} | 线=${localizeKey(f.selection.lineId)} | 饵=${localizeKey(f.selection.baitId)}（${baitStockText}）${fallbackNote}`,
      `仓库：${inv.count}/${inv.capacity}（${localizeKey(inv.warehouseTierId)}）${inv.pending ? '  ⚠ 存在待处理鱼获！' : ''}  |  ${replenishText}`,
    ].join('\n');

    const encounterLine = f.encounterKey ? `  |  遭遇提示：${f.encounterKey}` : '';
    this.phaseLabel.string = `阶段：${PHASE_TEXT[f.phase]}（${f.phase}） | 自动挂机：${f.enabled ? '已开启' : '未开启'}${encounterLine}`;

    const clampedProgress = Math.max(0, Math.min(1, Number.isFinite(f.progress) ? f.progress : 0));
    const fillTf = this.progressFill.getComponent(UITransform);
    if (fillTf) {
      fillTf.setContentSize(Math.max(2, Math.round(PROGRESS_BAR_WIDTH * clampedProgress)), 22);
    }
    this.progressText.string = `公开阶段进度：${Math.round(clampedProgress * 100)}%（仅视觉展示，结算由后端驱动）`;

    const pauseText = f.pauseReason
      ? `暂停原因：${PAUSE_REASON_TEXT[f.pauseReason]}（来自 ${f.pausedFrom ? PHASE_TEXT[f.pausedFrom] : '-'}）`
      : inv.pending
        ? `⚠ 待处理鱼获：${localizeKey(inv.pending.nameKey)} ${inv.pending.weightG}g（请前往仓库处置）`
        : inv.count >= inv.capacity
          ? '⚠ 仓库已满，请注意清理或调整挂机策略'
          : '状态正常，可随时切换页面而不中断挂机。';
    this.pauseBanner.string = pauseText;

    const canCmd = s.canDispatchBusinessCommands;
    const canStart = canCmd && f.phase === 'IDLE' && !f.enabled;
    const canStop = canCmd && (f.enabled || f.phase !== 'IDLE');
    const canResume = canCmd && f.phase === 'PAUSED';
    const canRestoreBait = canCmd && f.selection.baitId !== f.preferredBaitId;

    setButtonVisualState(this.btnStart, canStart, GAME_THEME.successBtn, canStart ? '开始垂钓' : '开始垂钓');
    setButtonVisualState(this.btnStop, canStop, GAME_THEME.dangerBtn, '停止垂钓');
    setButtonVisualState(this.btnResume, canResume, GAME_THEME.primaryBtn, '继续垂钓');
    setButtonVisualState(this.btnRestoreBait, canRestoreBait, GAME_THEME.warnBtn, '恢复首选鱼饵');
    setButtonVisualState(
      this.btnGoWarehouse,
      true,
      inv.pending ? GAME_THEME.warnBtn : GAME_THEME.neutralBtn,
      inv.pending ? '⚠ 立即处理待处理鱼获' : `查看仓库 (${inv.count}/${inv.capacity})`
    );

    const lines: string[] = [];
    if (s.statistics) {
      const c = s.statistics.counts;
      lines.push(
        `生涯累计：抛竿 ${c.attempts} | 成功 ${c.successes} | 失败 ${c.failures} | 空竿 ${c.empty} | 取消 ${c.cancelled} | 总重 ${c.caughtWeightG}g`
      );
    }
    if (s.lastCommand) {
      const lc = s.lastCommand;
      if (lc.ok && lc.reply) {
        lines.push(
          `最近指令：${lc.commandType} (seq=${lc.seq}) 成功 | 金币变动 ${lc.reply.goldDelta} | 鱼获ID ${lc.reply.fishIds.length}条`
        );
      } else {
        lines.push(
          `最近指令：${lc.commandType} (seq=${lc.seq}) 拒绝 -> ${lc.errorCode ? formatErrorCode(lc.errorCode) : '失败'}`
        );
      }
    }
    if (s.lastError) {
      lines.push(`当前提示：${formatErrorCode(s.lastError.code)}`);
    }
    if (s.notices.length > 0) {
      lines.push('公开通知：');
      for (const n of s.notices.slice(-5)) {
        if (n.kind === 'BAIT_OVERFLOW') {
          lines.push(`• [${n.source}] 鱼饵溢出 ${localizeKey(n.baitId ?? '')}：实发 ${n.granted}，溢出 ${n.overflow}`);
        } else {
          lines.push(`• [${n.source}] ${n.code}${n.detail ? ` (${n.detail})` : ''}`);
        }
      }
    } else {
      lines.push('暂无新增业务通知。');
    }
    this.noticeBody.string = lines.join('\n');

    this.lastSummary = {
      level: p.level,
      gold: p.gold,
      phase: f.phase,
      enabled: f.enabled,
      progress: clampedProgress,
      pauseReason: f.pauseReason ?? null,
      encounterKey: f.encounterKey ?? null,
      warehouseCount: inv.count,
      warehouseCapacity: inv.capacity,
      hasPending: Boolean(inv.pending),
      canStart,
      canStop,
      canResume,
      canRestoreBait,
      successes: s.statistics?.counts.successes ?? '0',
    };
  }

  getSummarySnapshot(): Record<string, unknown> {
    return { ...this.lastSummary };
  }
}
