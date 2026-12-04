/**
 * FE-002-F Attribute Growth & Reset Panel.
 *
 * Uses official `player()` and `adOptions()` projections:
 * - Level, XP/nextXp, unspent points, allocated & effective stats (clearly marked next-cast effective)
 * - Dispatches real ALLOCATE and RESET (FREE / GOLD) commands
 * - Displays ad reset status strictly from `adOptions()`; never fakes ad reset when unavailable
 */
import { Label } from 'cc';
import type { Stat, Stats } from '@idle-fishing/contracts';
import { formatErrorCode } from '../../app/ErrorMessages';
import type { ShellViewState } from '../../app/FormalAppController';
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

const STAT_META: readonly { readonly key: Stat; readonly label: string }[] = [
  { key: 'strength', label: '力量 +1' },
  { key: 'skill', label: '技巧 +1' },
  { key: 'agility', label: '敏捷 +1' },
  { key: 'perception', label: '感知 +1' },
  { key: 'luck', label: '幸运 +1' },
];

export class StatsPanel implements GamePanel {
  readonly id = 'stats' as const;
  readonly node;
  private readonly ctx: PanelHostContext;

  private readonly statsBody: Label;
  private readonly resetBody: Label;
  private readonly statBtns = new Map<Stat, ButtonHandle>();
  private readonly btnFreeReset: ButtonHandle;
  private readonly btnGoldReset: ButtonHandle;
  private readonly btnAdReset: ButtonHandle;
  private lastSnapshot: Record<string, unknown> = {};

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.node = createUiNode('StatsPanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'StatsCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      12,
      8,
      false
    );
    this.node.addChild(col);

    const statsCard = createTextCard('StatsOverviewCard', 676, 300, '角色成长与属性面板', ctx.assets);
    this.statsBody = statsCard.bodyLabel;
    col.addChild(statsCard.card);

    // Allocate buttons row 1 (3 buttons) + row 2 (2 buttons)
    const { node: allocRow1, layout: ar1 } = createLayoutContainer('AllocRow1', 676, 52, 'HORIZONTAL', 10, 0, false);
    const { node: allocRow2, layout: ar2 } = createLayoutContainer('AllocRow2', 676, 52, 'HORIZONTAL', 10, 0, false);
    for (let i = 0; i < STAT_META.length; i += 1) {
      const meta = STAT_META[i];
      const btn = createButton(
        `BtnAlloc_${meta.key}`,
        meta.label,
        i < 3 ? 218 : 333,
        48,
        GAME_THEME.primaryBtn,
        ctx.assets.whiteFrame,
        () => this.allocateOne(meta.key),
        18
      );
      this.statBtns.set(meta.key, btn);
      if (i < 3) allocRow1.addChild(btn.node);
      else allocRow2.addChild(btn.node);
    }
    col.addChild(allocRow1);
    col.addChild(allocRow2);

    const { node: resetRow, layout: rr } = createLayoutContainer('ResetRow', 676, 54, 'HORIZONTAL', 8, 0, false);
    this.btnFreeReset = createButton(
      'BtnResetFree',
      '新手免费重置',
      220,
      50,
      GAME_THEME.successBtn,
      ctx.assets.whiteFrame,
      () => {
        if (!this.btnFreeReset.button.interactable) return;
        void this.ctx.controller.dispatchCommand({ type: 'RESET', method: 'FREE' });
      },
      17
    );
    this.btnGoldReset = createButton(
      'BtnResetGold',
      '金币重置',
      220,
      50,
      GAME_THEME.warnBtn,
      ctx.assets.whiteFrame,
      () => {
        if (!this.btnGoldReset.button.interactable) return;
        void this.ctx.controller.dispatchCommand({ type: 'RESET', method: 'GOLD' });
      },
      17
    );
    this.btnAdReset = createButton(
      'BtnResetAd',
      '广告重置（未就绪）',
      220,
      50,
      GAME_THEME.neutralBtn,
      ctx.assets.whiteFrame,
      () => {
        if (!this.btnAdReset.button.interactable) return;
        void this.ctx.controller.dispatchCommand({ type: 'BEGIN_AD', target: { kind: 'RESET' } });
      },
      16
    );
    resetRow.addChild(this.btnFreeReset.node);
    resetRow.addChild(this.btnGoldReset.node);
    resetRow.addChild(this.btnAdReset.node);
    col.addChild(resetRow);

    const resetCard = createTextCard('StatsResetCard', 676, 360, '重置规则与反馈（由后端计算报价与条件）', ctx.assets);
    this.resetBody = resetCard.bodyLabel;
    col.addChild(resetCard.card);

    ar1.updateLayout();
    ar2.updateLayout();
    rr.updateLayout();
    colLayout.updateLayout();
  }

  private allocateOne(stat: Stat): void {
    const s = this.ctx.controller.getState();
    if (!s.canDispatchBusinessCommands) return;
    const points: Stats = {
      strength: stat === 'strength' ? '1' : '0',
      skill: stat === 'skill' ? '1' : '0',
      agility: stat === 'agility' ? '1' : '0',
      perception: stat === 'perception' ? '1' : '0',
      luck: stat === 'luck' ? '1' : '0',
    };
    void this.ctx.controller.dispatchCommand({ type: 'ALLOCATE', points });
  }

  render(s: ShellViewState): void {
    const p = s.player;
    if (!p) {
      this.statsBody.string = '等待角色投影...';
      this.resetBody.string = '';
      return;
    }

    const allocatedSum =
      BigInt(p.allocated.strength) +
      BigInt(p.allocated.skill) +
      BigInt(p.allocated.agility) +
      BigInt(p.allocated.perception) +
      BigInt(p.allocated.luck);
    const hasUnspent = BigInt(p.unspent) > 0n;
    const hasAllocated = allocatedSum > 0n;

    this.statsBody.string = [
      `等级：Lv.${p.level}  |  当前经验：${p.xpInLevel} / ${p.nextXp}`,
      `未分配属性点：${p.unspent}  |  已分配总点：${allocatedSum.toString()}`,
      `力量：已分配 ${p.allocated.strength} -> 有效 ${p.effectiveStats.strength}`,
      `技巧：已分配 ${p.allocated.skill} -> 有效 ${p.effectiveStats.skill}`,
      `敏捷：已分配 ${p.allocated.agility} -> 有效 ${p.effectiveStats.agility}`,
      `感知：已分配 ${p.allocated.perception} -> 有效 ${p.effectiveStats.perception}`,
      `幸运：已分配 ${p.allocated.luck} -> 有效 ${p.effectiveStats.luck}`,
      `提示：有效属性包含当前钓竿加成，属性变更将在下次抛竿时生效。`,
    ].join('\n');

    const canCmd = s.canDispatchBusinessCommands;
    for (const meta of STAT_META) {
      const btn = this.statBtns.get(meta.key)!;
      setButtonVisualState(btn, canCmd && hasUnspent, GAME_THEME.primaryBtn, meta.label);
    }

    const adResetOpt = s.adOptions.find((o) => o.target.kind === 'RESET');
    setButtonVisualState(
      this.btnFreeReset,
      canCmd && hasAllocated && p.freeResetAvailable,
      GAME_THEME.successBtn,
      p.freeResetAvailable ? '免费重置' : '免费重置（不可用）'
    );
    setButtonVisualState(
      this.btnGoldReset,
      canCmd && hasAllocated,
      GAME_THEME.warnBtn,
      `金币重置 (${p.paidResetCost}金)`
    );
    setButtonVisualState(
      this.btnAdReset,
      Boolean(canCmd && adResetOpt?.available),
      GAME_THEME.neutralBtn,
      adResetOpt?.available ? '广告重置交接' : `广告重置(${adResetOpt?.reason ?? 'AD_UNAVAILABLE'})`
    );

    const lines = [
      `新手免费重置：${p.freeResetAvailable ? '可用（提示：如有免费次数仍可主动选金币重置）' : '不可用'}`,
      `当前金币重置报价：${p.paidResetCost} 金币（当前持有 ${p.gold} 金币）`,
      `广告重置状态：${adResetOpt ? (adResetOpt.available ? '仅协议交接（真实发奖待 BE-010）' : formatErrorCode(adResetOpt.reason ?? 'AD_UNAVAILABLE')) : 'AD_UNAVAILABLE'}`,
    ];
    if (s.lastCommand && (s.lastCommand.commandType === 'ALLOCATE' || s.lastCommand.commandType === 'RESET')) {
      lines.push(
        s.lastCommand.ok
          ? `最近属性操作：${s.lastCommand.commandType} 成功（金币变动 ${s.lastCommand.reply?.goldDelta ?? '0'}）`
          : `最近属性操作拒绝：${s.lastCommand.errorCode ? formatErrorCode(s.lastCommand.errorCode) : ''}`
      );
    }
    this.resetBody.string = lines.join('\n');

    this.lastSnapshot = {
      level: p.level,
      unspent: p.unspent,
      allocated: { ...p.allocated },
      effectiveStats: { ...p.effectiveStats },
      freeResetAvailable: p.freeResetAvailable,
      paidResetCost: p.paidResetCost,
      adResetAvailable: Boolean(adResetOpt?.available),
    };
  }

  getSummarySnapshot(): Record<string, unknown> {
    return { ...this.lastSnapshot };
  }
}
