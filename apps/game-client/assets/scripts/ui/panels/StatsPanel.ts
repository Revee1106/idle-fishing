/**
 * FE-UI-001 Fresh Healing Illustration Attribute Growth & Reset Panel (Checkpoint C / C-V03).
 *
 * Uses strictly official `player()` and `adOptions()` projections:
 * - Level, XP progress bar, unspent points, allocated & public effective stats
 * - Real `ALLOCATE`, `RESET (FREE)`, and `RESET (GOLD)` (manual confirm via `ConfirmDialog`)
 * - Honest `BtnResetAd` reflecting `adOptions()` (`AD_UNAVAILABLE` while BE-010 paused; never faked)
 * - Zero frontend stat/tier recalculation; preserves all FE-002/FE-003 button names & snapshot keys.
 */
import { HorizontalTextAlignment, Label, Node, Sprite } from 'cc';
import type { Stat, Stats } from '@idle-fishing/contracts';
import { formatErrorCode } from '../../app/ErrorMessages';
import type { ShellViewState } from '../../app/FormalAppController';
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
import type { HealingArtLoader } from './ui-kit/HealingArtLoader';
import {
  applyHealingSprite,
  createHealingButton,
  createHealingCard,
  createHealingProgressBar,
  type HealingButtonHandle,
  type HealingCardHandle,
  type HealingProgressHandle,
} from './ui-kit/HealingComponents';

interface StatDisplaySpec {
  readonly key: Stat;
  readonly name: string;
  readonly btnLabel: string;
  readonly roleDesc: string;
}

const STAT_META: readonly StatDisplaySpec[] = [
  { key: 'strength', name: '力量', btnLabel: '力量 +1', roleDesc: '影响搏鱼对抗稳定性（具体规则由后端结算）' },
  { key: 'skill', name: '技巧', btnLabel: '技巧 +1', roleDesc: '影响作钓控线与上钩表现' },
  { key: 'agility', name: '敏捷', btnLabel: '敏捷 +1', roleDesc: '影响抛竿、收线与整备节奏' },
  { key: 'perception', name: '感知', btnLabel: '感知 +1', roleDesc: '影响等鱼咬钩灵敏反应' },
  { key: 'luck', name: '幸运', btnLabel: '幸运 +1', roleDesc: '关联垂钓遇鱼与稀有度表现' },
];

interface StatRowWidgets {
  readonly well: HealingCardHandle;
  readonly titleLabel: Label;
  readonly valuesLabel: Label;
  readonly btn: HealingButtonHandle;
}

export class StatsPanel implements GamePanel {
  readonly id = 'stats' as const;
  readonly node: Node;
  private readonly ctx: PanelHostContext;
  private readonly artLoader: HealingArtLoader | null;

  private readonly heroCard: HealingCardHandle;
  private readonly portraitFrame: HealingCardHandle;
  private readonly portraitSprite: Sprite;
  private readonly levelLabel: Label;
  private readonly xpLabel: Label;
  private readonly xpBar: HealingProgressHandle;
  private readonly pointsPillCard: HealingCardHandle;
  private readonly pointsLabel: Label;

  private readonly attrCard: HealingCardHandle;
  private readonly statRows = new Map<Stat, StatRowWidgets>();
  private readonly attrFooterLabel: Label;

  private readonly btnFreeReset: HealingButtonHandle;
  private readonly btnGoldReset: HealingButtonHandle;
  private readonly btnAdReset: HealingButtonHandle;

  private readonly resetCard: HealingCardHandle;
  private readonly resetBodyLabel: Label;

  private lastState: ShellViewState | null = null;
  private lastSnapshot: Record<string, unknown> = {};
  private unsubArt: (() => void) | null = null;
  private disposed = false;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.artLoader = ctx.artLoader ?? ctx.assets.artLoader ?? null;
    this.node = createUiNode('StatsPanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'StatsCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      10,
      4,
      false
    );
    this.node.addChild(col);

    // 1. Angler Growth Hero Card (164 px)
    this.heroCard = createHealingCard('StatsOverviewCard', 676, 164, ctx.assets, this.artLoader, 'CREAM');
    this.portraitFrame = createHealingCard('StatsPortraitWell', 118, 124, ctx.assets, this.artLoader, 'WELL');
    this.portraitFrame.node.setPosition(-254, 0, 0);
    const pNode = createUiNode('StatsPortraitArt', 102, 102);
    this.portraitSprite = pNode.addComponent(Sprite);
    this.portraitSprite.type = Sprite.Type.SIMPLE;
    this.portraitSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    applyHealingSprite(
      this.portraitSprite,
      this.artLoader?.getFrame('char_angler_idle') ?? null,
      ctx.assets.whiteFrame,
      HEALING_COLORS.mintPrimary,
      false
    );
    this.portraitFrame.node.addChild(pNode);
    this.heroCard.node.addChild(this.portraitFrame.node);

    const { node: lvNode, label: lvLbl } = createLabel('StatsHeroLv', 'Lv.1 · 钓鱼达人成长', {
      fontSize: 23,
      width: 484,
      height: 32,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    lvNode.setPosition(64, 48, 0);
    this.levelLabel = lvLbl;
    this.heroCard.node.addChild(lvNode);

    const { node: xpNode, label: xpLbl } = createLabel('StatsHeroXp', '经验 0 / 0', {
      fontSize: 16,
      width: 484,
      height: 24,
      color: HEALING_COLORS.mutedInk,
      overflow: Label.Overflow.SHRINK,
    });
    xpNode.setPosition(64, 18, 0);
    this.xpLabel = xpLbl;
    this.heroCard.node.addChild(xpNode);

    this.xpBar = createHealingProgressBar('StatsXpBar', 484, 14, ctx.assets, this.artLoader);
    this.xpBar.root.setPosition(64, -6, 0);
    this.heroCard.node.addChild(this.xpBar.root);

    this.pointsPillCard = createHealingCard('StatsPointsPill', 484, 42, ctx.assets, this.artLoader, 'PILL');
    this.pointsPillCard.node.setPosition(64, -44, 0);
    const { node: ptNode, label: ptLbl } = createLabel('StatsOverviewCard_Body', '等待角色数据…', {
      fontSize: 18,
      width: 460,
      height: 28,
      color: HEALING_COLORS.mintDeep,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    this.pointsLabel = ptLbl;
    this.pointsPillCard.node.addChild(ptNode);
    this.heroCard.node.addChild(this.pointsPillCard.node);
    col.addChild(this.heroCard.node);

    // 2. Five Attribute Rows Card (372 px)
    this.attrCard = createHealingCard('StatsAttrCard', 676, 372, ctx.assets, this.artLoader, 'CREAM');
    const rowYPositions = [128, 66, 4, -58, -120];
    for (let i = 0; i < STAT_META.length; i += 1) {
      const meta = STAT_META[i];
      const well = createHealingCard(`StatsRow_${meta.key}`, 644, 56, ctx.assets, this.artLoader, 'WELL');
      well.node.setPosition(0, rowYPositions[i], 0);

      const { node: tNode, label: tLbl } = createLabel(`StatsAttrTitle_${meta.key}`, meta.name, {
        fontSize: 18,
        width: 288,
        height: 26,
        color: HEALING_COLORS.espressoInk,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      tNode.setPosition(-164, 11, 0);
      well.node.addChild(tNode);

      const { node: descNode } = createLabel(`StatsAttrDesc_${meta.key}`, meta.roleDesc, {
        fontSize: 13,
        width: 312,
        height: 20,
        color: HEALING_COLORS.mutedInk,
        overflow: Label.Overflow.SHRINK,
      });
      descNode.setPosition(-152, -13, 0);
      well.node.addChild(descNode);

      const { node: vNode, label: vLbl } = createLabel(`StatsAttrVal_${meta.key}`, '已分配 0 -> 有效 0', {
        fontSize: 16,
        width: 176,
        height: 28,
        hAlign: HorizontalTextAlignment.RIGHT,
        color: HEALING_COLORS.mintDeep,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      vNode.setPosition(88, 0, 0);
      well.node.addChild(vNode);

      const btn = createHealingButton(
        `BtnAlloc_${meta.key}`,
        meta.btnLabel,
        122,
        40,
        'MINT',
        ctx.assets,
        () => this.allocateOne(meta.key),
        16,
        this.artLoader
      );
      btn.node.setPosition(250, 0, 0);
      well.node.addChild(btn.node);

      this.statRows.set(meta.key, { well, titleLabel: tLbl, valuesLabel: vLbl, btn });
      this.attrCard.node.addChild(well.node);
    }

    const { node: footNode, label: footLbl } = createLabel(
      'StatsAttrFooter',
      '提示：有效属性已包含当前已装备钓竿加成，属性调整将于下次抛竿时正式生效',
      {
        fontSize: 14,
        width: 636,
        height: 22,
        hAlign: HorizontalTextAlignment.CENTER,
        color: HEALING_COLORS.mutedInk,
        overflow: Label.Overflow.SHRINK,
      }
    );
    footNode.setPosition(0, -166, 0);
    this.attrFooterLabel = footLbl;
    this.attrCard.node.addChild(footNode);
    col.addChild(this.attrCard.node);

    // 3. Reset Actions Row (48 px)
    const { node: resetRow, layout: rr } = createLayoutContainer('ResetRow', 676, 48, 'HORIZONTAL', 8, 0, false);
    this.btnFreeReset = createHealingButton(
      'BtnResetFree',
      '免费重置',
      214,
      46,
      'MINT',
      ctx.assets,
      () => {
        if (!this.btnFreeReset.button.interactable) return;
        void this.ctx.controller.dispatchCommand({ type: 'RESET', method: 'FREE' });
      },
      16,
      this.artLoader
    );
    this.btnGoldReset = createHealingButton(
      'BtnResetGold',
      '金币重置',
      224,
      46,
      'GOLD',
      ctx.assets,
      () => this.promptGoldReset(),
      16,
      this.artLoader
    );
    this.btnAdReset = createHealingButton(
      'BtnResetAd',
      '广告重置（未开放）',
      222,
      46,
      'NEUTRAL',
      ctx.assets,
      () => {
        if (!this.btnAdReset.button.interactable) return;
        void this.ctx.controller.dispatchCommand({ type: 'BEGIN_AD', target: { kind: 'RESET' } });
      },
      15,
      this.artLoader
    );
    resetRow.addChild(this.btnFreeReset.node);
    resetRow.addChild(this.btnGoldReset.node);
    resetRow.addChild(this.btnAdReset.node);
    col.addChild(resetRow);

    // 4. Reset Rules & Receipt Card (236 px)
    this.resetCard = createHealingCard('StatsResetCard', 676, 236, ctx.assets, this.artLoader, 'CREAM');
    const { node: rTitleNode } = createLabel('StatsResetCard_Title', '属性重置规则与交易回执', {
      fontSize: 18,
      width: 644,
      height: 28,
      color: HEALING_COLORS.mintDeep,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    rTitleNode.setPosition(0, 92, 0);
    this.resetCard.node.addChild(rTitleNode);

    const { node: rBodyNode, label: rBodyLbl } = createLabel('StatsResetCard_Body', '', {
      fontSize: 16,
      lineHeight: 24,
      width: 644,
      height: 176,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    rBodyLbl.verticalAlign = Label.VerticalAlign.TOP;
    rBodyNode.setPosition(0, -14, 0);
    this.resetBodyLabel = rBodyLbl;
    this.resetCard.node.addChild(rBodyNode);
    col.addChild(this.resetCard.node);

    rr.updateLayout();
    colLayout.updateLayout();

    if (this.artLoader) {
      this.unsubArt = this.artLoader.subscribe(() => {
        if (this.disposed || !this.lastState) return;
        this.render(this.lastState);
      });
    }
  }

  private allocateOne(stat: Stat): void {
    const s = this.ctx.controller.getState?.() ?? this.lastState;
    if (!s || !s.canDispatchBusinessCommands) return;
    const points: Stats = {
      strength: stat === 'strength' ? '1' : '0',
      skill: stat === 'skill' ? '1' : '0',
      agility: stat === 'agility' ? '1' : '0',
      perception: stat === 'perception' ? '1' : '0',
      luck: stat === 'luck' ? '1' : '0',
    };
    void this.ctx.controller.dispatchCommand({ type: 'ALLOCATE', points });
  }

  private promptGoldReset(): void {
    const s = this.ctx.controller.getState?.() ?? this.lastState;
    const p = s?.player;
    if (!s || !p || !s.canDispatchBusinessCommands || !this.btnGoldReset.button.interactable) return;

    this.ctx.dialog.showConfirm({
      title: '金币洗点重置确认',
      body: [
        `本次洗点费用（后端报价）：${p.paidResetCost} 金币`,
        `当前持有金币：${p.gold} 金币`,
        '',
        '确认后将返还全部已分配属性点供重新分配。实际扣费以后端回执为准。',
      ].join('\n'),
      confirmLabel: `确认花费 ${p.paidResetCost} 金`,
      danger: true,
      onConfirm: () => {
        void this.ctx.controller.dispatchCommand({ type: 'RESET', method: 'GOLD' });
      },
    });
  }

  render(s: ShellViewState): void {
    this.lastState = s;
    this.heroCard.refreshArt(this.artLoader);
    this.portraitFrame.refreshArt(this.artLoader);
    this.pointsPillCard.refreshArt(this.artLoader);
    this.xpBar.refreshArt(this.artLoader, this.ctx.assets.whiteFrame);
    this.attrCard.refreshArt(this.artLoader);
    this.resetCard.refreshArt(this.artLoader);
    applyHealingSprite(
      this.portraitSprite,
      this.artLoader?.getFrame('char_angler_idle') ?? null,
      this.ctx.assets.whiteFrame,
      HEALING_COLORS.mintPrimary,
      false
    );

    const p = s.player;
    if (!p) {
      this.levelLabel.string = '同步角色成长数据中…';
      this.xpLabel.string = '';
      this.xpBar.setProgress(0);
      this.pointsLabel.string = '等待公开数据';
      this.resetBodyLabel.string = '';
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

    const xpIn = BigInt(p.xpInLevel);
    const xpNext = BigInt(p.nextXp);
    const xpRatio = xpNext > 0n ? Number((xpIn * 1000n) / xpNext) / 1000 : 0;

    this.levelLabel.string = `Lv.${p.level} · 垂钓成长档案`;
    this.xpLabel.string = `当前经验：${p.xpInLevel} / ${p.nextXp}`;
    this.xpBar.setProgress(xpRatio);
    this.pointsLabel.string = hasUnspent
      ? `✦ 可分配属性点：${p.unspent} 点（已分配 ${allocatedSum.toString()} 点）`
      : `当前无待分配点数 · 已分配总计 ${allocatedSum.toString()} 点`;
    this.pointsLabel.color = (hasUnspent ? HEALING_COLORS.mintDeep : HEALING_COLORS.mutedInk).clone();

    const canCmd = s.canDispatchBusinessCommands;
    for (const meta of STAT_META) {
      const row = this.statRows.get(meta.key)!;
      row.well.refreshArt(this.artLoader);
      row.valuesLabel.string = `已投 ${p.allocated[meta.key]} → 有效 ${p.effectiveStats[meta.key]}`;
      row.btn.setVariant(canCmd && hasUnspent, 'MINT', meta.btnLabel);
    }

    const adResetOpt = s.adOptions.find((o) => o.target.kind === 'RESET');
    const canFreeReset = canCmd && hasAllocated && p.freeResetAvailable;
    const canGoldReset = canCmd && hasAllocated;
    const canAdReset = Boolean(canCmd && adResetOpt?.available);

    this.btnFreeReset.setVariant(
      canFreeReset,
      'MINT',
      p.freeResetAvailable ? '新手免费重置' : '免费重置（已用/不可用）'
    );
    this.btnGoldReset.setVariant(
      canGoldReset,
      'GOLD',
      `金币重置 (${p.paidResetCost}金)`
    );
    this.btnAdReset.setVariant(
      canAdReset,
      'NEUTRAL',
      adResetOpt?.available ? '广告重置交接' : '广告重置（暂未开放）'
    );

    const lines = [
      `• 新手免费重置：${p.freeResetAvailable ? '当前可用（优先节省金币；仍可自愿选金币洗点）' : '当前不可用（已超过免费次数或等级上限）'}`,
      `• 付费洗点报价：${p.paidResetCost} 金币（当前余额 ${p.gold} 金币；由后端按正式次数报价）`,
      `• 广告重置通道：${adResetOpt ? (adResetOpt.available ? '仅协议交接（真实发奖待 BE-010）' : formatErrorCode(adResetOpt.reason ?? 'AD_UNAVAILABLE')) : formatErrorCode('AD_UNAVAILABLE')}`,
    ];
    if (s.lastCommand && (s.lastCommand.commandType === 'ALLOCATE' || s.lastCommand.commandType === 'RESET')) {
      lines.push('');
      lines.push(
        s.lastCommand.ok
          ? `✓ 最近操作成功（${s.lastCommand.commandType}，金币变动 ${s.lastCommand.reply?.goldDelta ?? '0'}）`
          : `⚠ 最近操作未通过：${s.lastCommand.errorCode ? formatErrorCode(s.lastCommand.errorCode) : '操作失败'}`
      );
    }
    this.resetBodyLabel.string = lines.join('\n');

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

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubArt?.();
    this.unsubArt = null;
  }
}
