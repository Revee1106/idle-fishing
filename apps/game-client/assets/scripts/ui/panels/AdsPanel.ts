/**
 * FE-002-J Advertising Presentation Panel (5 Categories: SPEED / EXTENSION / RESET / GOLD / BAIT).
 *
 * Strictly bound to `adOptions()` and `adStatus()`:
 * - Never recalculates ad qualification on the frontend.
 * - Handles optional `rewardPreview` safely when absent (e.g. EXTENSION quota full).
 * - Triggers `BEGIN_AD` solely via formal `controller.dispatchCommand(...)`.
 * - Never calls ad SDK directly, never forges REWARDED status, never grants rewards locally.
 */
import { Label } from 'cc';
import type { AdTarget } from '@idle-fishing/contracts';
import { formatAdTargetLabel, formatErrorCode } from '../../app/ErrorMessages';
import type { ShellAdOptionItem, ShellViewState } from '../../app/FormalAppController';
import {
  createButton,
  createLayoutContainer,
  createUiNode,
  type ButtonHandle,
} from '../CodeFirstFactory';
import { GAME_THEME } from '../GameTheme';
import {
  createTextCard,
  PANEL_HEIGHT,
  PANEL_WIDTH,
  setButtonVisualState,
  type GamePanel,
  type PanelHostContext,
} from './PanelTypes';

export class AdsPanel implements GamePanel {
  readonly id = 'ads' as const;
  readonly node;
  private readonly ctx: PanelHostContext;

  private readonly statusBody: Label;
  private readonly listBody: Label;
  private readonly btnSpeed: ButtonHandle;
  private readonly btnExtension: ButtonHandle;
  private readonly btnReset: ButtonHandle;
  private readonly btnGold: ButtonHandle;
  private readonly btnBait: ButtonHandle;

  private lastState: ShellViewState | null = null;
  private goldTarget: AdTarget | null = null;
  private baitTarget: AdTarget | null = null;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.node = createUiNode('AdsPanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'AdsCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      10,
      8,
      false
    );
    this.node.addChild(col);

    const statusCard = createTextCard('AdStatusCard', 676, 190, '广告权益与请求状态（BE-010 未接入前不发奖）', ctx.assets);
    this.statusBody = statusCard.bodyLabel;
    col.addChild(statusCard.card);

    const { node: row1, layout: r1 } = createLayoutContainer('AdRow1', 676, 50, 'HORIZONTAL', 8, 0, false);
    this.btnSpeed = createButton('BtnAdSpeed', '垂钓加速 (SPEED)', 220, 46, GAME_THEME.primaryBtn, ctx.assets.whiteFrame, () => this.triggerAd({ kind: 'SPEED' }), 16);
    this.btnExtension = createButton('BtnAdExt', '离线延时 (EXT)', 220, 46, GAME_THEME.primaryBtn, ctx.assets.whiteFrame, () => this.triggerAd({ kind: 'EXTENSION' }), 16);
    this.btnReset = createButton('BtnAdReset', '属性重置 (RESET)', 220, 46, GAME_THEME.primaryBtn, ctx.assets.whiteFrame, () => this.triggerAd({ kind: 'RESET' }), 16);
    row1.addChild(this.btnSpeed.node);
    row1.addChild(this.btnExtension.node);
    row1.addChild(this.btnReset.node);
    col.addChild(row1);

    const { node: row2, layout: r2 } = createLayoutContainer('AdRow2', 676, 50, 'HORIZONTAL', 8, 0, false);
    this.btnGold = createButton('BtnAdGold', '离线金币加成 (GOLD)', 334, 46, GAME_THEME.warnBtn, ctx.assets.whiteFrame, () => {
      if (this.goldTarget) this.triggerAd(this.goldTarget);
    }, 16);
    this.btnBait = createButton('BtnAdBait', '鱼饵补给 (BAIT)', 334, 46, GAME_THEME.successBtn, ctx.assets.whiteFrame, () => {
      if (this.baitTarget) this.triggerAd(this.baitTarget);
    }, 16);
    row2.addChild(this.btnGold.node);
    row2.addChild(this.btnBait.node);
    col.addChild(row2);

    const listCard = createTextCard('AdOptionsCard', 676, 540, '五类广告公开资格明细（ReadApi.adOptions）', ctx.assets);
    this.listBody = listCard.bodyLabel;
    col.addChild(listCard.card);

    r1.updateLayout();
    r2.updateLayout();
    colLayout.updateLayout();
  }

  private triggerAd(target: AdTarget): void {
    const s = this.lastState;
    if (!s || !s.canDispatchBusinessCommands) return;
    void this.ctx.controller.dispatchCommand({ type: 'BEGIN_AD', target });
  }

  private findOption(options: readonly ShellAdOptionItem[], kind: AdTarget['kind']): ShellAdOptionItem | undefined {
    return options.find((o) => o.target.kind === kind);
  }

  render(s: ShellViewState): void {
    this.lastState = s;
    const opts = s.adOptions;
    const speedOpt = this.findOption(opts, 'SPEED');
    const extOpt = this.findOption(opts, 'EXTENSION');
    const resetOpt = this.findOption(opts, 'RESET');
    const goldOpt = this.findOption(opts, 'GOLD');
    const baitOpt = this.findOption(opts, 'BAIT');

    this.goldTarget = goldOpt ? goldOpt.target : null;
    this.baitTarget = baitOpt ? baitOpt.target : null;

    const statusLines = [
      `当前广告请求状态（adStatus）：${s.adStatus ? `${s.adStatus.id} | ${formatAdTargetLabel(s.adStatus.target)} | 状态=${s.adStatus.status}` : '无进行中请求'}`,
      `当前模式：${s.bindingMode === 'EXPLICIT_DEV_REAL_ENGINE' ? '开发隔离装配（测试交接不发奖）' : '正式模式（BE-010 接入前保持不可用）'}`,
      `门禁说明：当前 BE-008 的 BEGIN_AD 仅完成协议交接，不伪造 REWARDED，不增加金币/鱼饵/属性/额度。`,
    ];
    if (s.lastCommand && s.lastCommand.commandType === 'BEGIN_AD') {
      statusLines.push(
        s.lastCommand.ok
          ? `最近交接回执：adRequestId=${s.lastCommand.reply?.adRequestId ?? 'none'}（仅交接，未发奖）`
          : `最近广告拒绝：${s.lastCommand.errorCode ? formatErrorCode(s.lastCommand.errorCode) : ''}`
      );
    }
    this.statusBody.string = statusLines.join('\n');

    const canCmd = s.canDispatchBusinessCommands;
    setButtonVisualState(
      this.btnSpeed,
      Boolean(canCmd && speedOpt?.available),
      GAME_THEME.primaryBtn,
      speedOpt?.available ? '加速交接 (SPEED)' : `加速 [${speedOpt?.reason ?? 'AD_UNAVAILABLE'}]`
    );
    setButtonVisualState(
      this.btnExtension,
      Boolean(canCmd && extOpt?.available),
      GAME_THEME.primaryBtn,
      extOpt?.available ? '延时交接 (EXT)' : `延时 [${extOpt?.reason ?? 'AD_UNAVAILABLE'}]`
    );
    setButtonVisualState(
      this.btnReset,
      Boolean(canCmd && resetOpt?.available),
      GAME_THEME.primaryBtn,
      resetOpt?.available ? '重置交接 (RESET)' : `重置 [${resetOpt?.reason ?? 'AD_UNAVAILABLE'}]`
    );
    setButtonVisualState(
      this.btnGold,
      Boolean(canCmd && goldOpt?.available),
      GAME_THEME.warnBtn,
      goldOpt?.available
        ? `金币加成交接 (${goldOpt.rewardPreview ?? '-'}金)`
        : `金币加成 [${goldOpt?.reason ?? '暂无可领报告'}]`
    );
    setButtonVisualState(
      this.btnBait,
      Boolean(canCmd && baitOpt?.available),
      GAME_THEME.successBtn,
      baitOpt?.available
        ? `鱼饵补给交接 (${baitOpt.rewardPreview ?? '-'}份)`
        : `鱼饵补给 [${baitOpt?.reason ?? 'AD_UNAVAILABLE'}]`
    );

    const lines: string[] = [];
    if (opts.length === 0) {
      lines.push('当前无可展示广告选项。');
    } else {
      for (const o of opts) {
        const previewStr = o.rewardPreview !== undefined ? `奖励预览=${o.rewardPreview}` : '无预览（可选字段缺省）';
        const reasonStr = o.available ? '✅ 可交接' : `❌ ${o.reason ?? 'AD_UNAVAILABLE'}（${formatErrorCode(o.reason ?? 'AD_UNAVAILABLE')}）`;
        lines.push(`• ${formatAdTargetLabel(o.target)}\n   ${reasonStr} | ${previewStr}`);
      }
    }
    if (!goldOpt) {
      lines.push('• 离线报告金币加成（GOLD）：当前无未领且未过期的正奖励离线报告。');
    }
    this.listBody.string = lines.join('\n');
  }

  getSummarySnapshot(): Record<string, unknown> {
    return {
      optionCount: this.lastState?.adOptions.length ?? 0,
      availableKinds: (this.lastState?.adOptions ?? []).filter((o) => o.available).map((o) => o.target.kind),
      adStatus: this.lastState?.adStatus ?? null,
    };
  }
}
