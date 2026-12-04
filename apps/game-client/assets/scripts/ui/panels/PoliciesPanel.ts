/**
 * FE-002-G Idle Policies Panel.
 *
 * Directly mirrors `read.policies()` and submits full `SET_POLICIES` commands.
 * Zero frontend auto-sell or auto-replenish timers; zero unapproved automation rules.
 */
import { Label } from 'cc';
import type { Overflow, Policies } from '@idle-fishing/contracts';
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

const OVERFLOW_ORDER: readonly Overflow[] = ['STOP', 'SELL_NEW', 'SMART_SELL'];
const BATCH_OPTIONS = [1, 5, 10] as const;
const RESERVE_OPTIONS = ['0', '50', '100'] as const;

export class PoliciesPanel implements GamePanel {
  readonly id = 'policies' as const;
  readonly node;
  private readonly ctx: PanelHostContext;

  private readonly summaryBody: Label;
  private readonly btnOverflow: ButtonHandle;
  private readonly btnReplenishToggle: ButtonHandle;
  private readonly btnBatch: ButtonHandle;
  private readonly btnReserve: ButtonHandle;
  private readonly btnInsufficient: ButtonHandle;
  private readonly btnRetainFirst: ButtonHandle;
  private readonly btnSellTiny: ButtonHandle;
  private readonly btnSubmit: ButtonHandle;

  private draft: Policies | null = null;
  private lastState: ShellViewState | null = null;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.node = createUiNode('PoliciesPanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'PoliciesCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      10,
      8,
      false
    );
    this.node.addChild(col);

    const card = createTextCard('PoliciesSummaryCard', 676, 360, '挂机处置与自动补货策略（严格对应 SET_POLICIES 契约）', ctx.assets);
    this.summaryBody = card.bodyLabel;
    col.addChild(card.card);

    const { node: row1, layout: r1 } = createLayoutContainer('PolRow1', 676, 50, 'HORIZONTAL', 8, 0, false);
    this.btnOverflow = createButton('BtnPolOverflow', '满仓策略', 334, 46, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.cycleOverflow(), 17);
    this.btnReplenishToggle = createButton('BtnPolReplenish', '自动补货开关', 334, 46, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.toggleReplenish(), 17);
    row1.addChild(this.btnOverflow.node);
    row1.addChild(this.btnReplenishToggle.node);
    col.addChild(row1);

    const { node: row2, layout: r2 } = createLayoutContainer('PolRow2', 676, 50, 'HORIZONTAL', 8, 0, false);
    this.btnBatch = createButton('BtnPolBatch', '补货批次', 220, 46, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.cycleBatch(), 17);
    this.btnReserve = createButton('BtnPolReserve', '保留金币', 220, 46, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.cycleReserve(), 17);
    this.btnInsufficient = createButton('BtnPolInsuff', '不足回退', 220, 46, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.toggleInsufficient(), 17);
    row2.addChild(this.btnBatch.node);
    row2.addChild(this.btnReserve.node);
    row2.addChild(this.btnInsufficient.node);
    col.addChild(row2);

    const { node: row3, layout: r3 } = createLayoutContainer('PolRow3', 676, 50, 'HORIZONTAL', 8, 0, false);
    this.btnRetainFirst = createButton('BtnPolRetain', '保留首次/纪录鱼', 334, 46, GAME_THEME.primaryBtn, ctx.assets.whiteFrame, () => this.toggleRetainNewRecord(), 17);
    this.btnSellTiny = createButton('BtnPolSell', '自动出售微小鱼', 334, 46, GAME_THEME.warnBtn, ctx.assets.whiteFrame, () => this.toggleSellTiny(), 17);
    row3.addChild(this.btnRetainFirst.node);
    row3.addChild(this.btnSellTiny.node);
    col.addChild(row3);

    const { node: row4, layout: r4 } = createLayoutContainer('PolRow4', 676, 54, 'HORIZONTAL', 8, 0, false);
    this.btnSubmit = createButton('BtnPolSubmit', '保存策略（发送 SET_POLICIES）', 676, 50, GAME_THEME.successBtn, ctx.assets.whiteFrame, () => this.submitPolicies(), 18);
    row4.addChild(this.btnSubmit.node);
    col.addChild(row4);

    r1.updateLayout();
    r2.updateLayout();
    r3.updateLayout();
    r4.updateLayout();
    colLayout.updateLayout();
  }

  private ensureDraft(s: ShellViewState): Policies | null {
    if (!s.policies) return null;
    if (!this.draft) {
      this.draft = JSON.parse(JSON.stringify(s.policies)) as Policies;
    }
    return this.draft;
  }

  private cycleOverflow(): void {
    const s = this.lastState;
    const d = s ? this.ensureDraft(s) : null;
    if (!s || !d) return;
    const idx = OVERFLOW_ORDER.indexOf(d.overflow);
    this.draft = { ...d, overflow: OVERFLOW_ORDER[(idx + 1) % OVERFLOW_ORDER.length] };
    this.render(s);
  }

  private toggleReplenish(): void {
    const s = this.lastState;
    const d = s ? this.ensureDraft(s) : null;
    if (!s || !d) return;
    this.draft = { ...d, replenish: { ...d.replenish, enabled: !d.replenish.enabled } };
    this.render(s);
  }

  private cycleBatch(): void {
    const s = this.lastState;
    const d = s ? this.ensureDraft(s) : null;
    if (!s || !d) return;
    const idx = BATCH_OPTIONS.indexOf(d.replenish.batch as 1 | 5 | 10);
    const next = BATCH_OPTIONS[(idx + 1) % BATCH_OPTIONS.length];
    this.draft = { ...d, replenish: { ...d.replenish, batch: next } };
    this.render(s);
  }

  private cycleReserve(): void {
    const s = this.lastState;
    const d = s ? this.ensureDraft(s) : null;
    if (!s || !d) return;
    const idx = RESERVE_OPTIONS.indexOf(d.replenish.reserveGold as '0' | '50' | '100');
    const next = RESERVE_OPTIONS[(idx + 1) % RESERVE_OPTIONS.length];
    this.draft = { ...d, replenish: { ...d.replenish, reserveGold: next } };
    this.render(s);
  }

  private toggleInsufficient(): void {
    const s = this.lastState;
    const d = s ? this.ensureDraft(s) : null;
    if (!s || !d) return;
    this.draft = {
      ...d,
      replenish: { ...d.replenish, onInsufficient: d.replenish.onInsufficient === 'FREE' ? 'STOP' : 'FREE' },
    };
    this.render(s);
  }

  private toggleRetainNewRecord(): void {
    const s = this.lastState;
    const d = s ? this.ensureDraft(s) : null;
    if (!s || !d) return;
    const exists = d.retain.some((r) => r.id === 'rule.retain.newRecord');
    const nextRetain = exists
      ? d.retain.filter((r) => r.id !== 'rule.retain.newRecord')
      : [...d.retain, { id: 'rule.retain.newRecord', enabled: true, predicate: { type: 'NEW_RECORD' as const } }];
    this.draft = { ...d, retain: nextRetain };
    this.render(s);
  }

  private toggleSellTiny(): void {
    const s = this.lastState;
    const d = s ? this.ensureDraft(s) : null;
    if (!s || !d) return;
    const exists = d.sell.some((r) => r.id === 'rule.sell.tiny');
    const nextSell = exists
      ? d.sell.filter((r) => r.id !== 'rule.sell.tiny')
      : [...d.sell, { id: 'rule.sell.tiny', enabled: true, predicate: { type: 'GRADE' as const, values: ['TINY' as const] } }];
    this.draft = { ...d, sell: nextSell };
    this.render(s);
  }

  private submitPolicies(): void {
    const s = this.lastState;
    if (!s || !this.draft || !s.canDispatchBusinessCommands) return;
    const payload = JSON.parse(JSON.stringify(this.draft)) as Policies;
    void this.ctx.controller.dispatchCommand({ type: 'SET_POLICIES', policies: payload });
  }

  render(s: ShellViewState): void {
    this.lastState = s;
    const live = s.policies;
    const d = this.ensureDraft(s);
    if (!live || !d) {
      this.summaryBody.string = '等待策略投影...';
      return;
    }

    const retainOn = d.retain.some((r) => r.id === 'rule.retain.newRecord' && r.enabled);
    const sellTinyOn = d.sell.some((r) => r.id === 'rule.sell.tiny' && r.enabled);

    const lines = [
      `【已生效策略（后端权威）】`,
      `满仓处置：${live.overflow} | 保留规则：${live.retain.length} 条 | 自动出售规则：${live.sell.length} 条`,
      `自动补货：${live.replenish.enabled ? '开' : '关'} | 批次=${live.replenish.batch} | 保留金币=${live.replenish.reserveGold} | 不足策略=${live.replenish.onInsufficient}`,
      '',
      `【当前编辑草稿】`,
      `满仓处置：${d.overflow} | 保留新纪录鱼：${retainOn ? '开' : '关'} | 自动出售微小鱼：${sellTinyOn ? '开' : '关'}`,
      `自动补货：${d.replenish.enabled ? '开' : '关'} | 批次=${d.replenish.batch} | 保留金币=${d.replenish.reserveGold} | 不足策略=${d.replenish.onInsufficient}`,
      '',
      '说明：前端仅提交策略配置，不运行任何自动出售或自动补货定时器。',
    ];
    if (s.lastCommand && s.lastCommand.commandType === 'SET_POLICIES') {
      lines.push(
        s.lastCommand.ok
          ? '最近策略提交成功！'
          : `最近策略提交拒绝：${s.lastCommand.errorCode ? formatErrorCode(s.lastCommand.errorCode) : ''}`
      );
    }
    this.summaryBody.string = lines.join('\n');

    setButtonVisualState(this.btnOverflow, true, GAME_THEME.neutralBtn, `满仓:${d.overflow}`);
    setButtonVisualState(this.btnReplenishToggle, true, GAME_THEME.neutralBtn, `自动补货:${d.replenish.enabled ? '开' : '关'}`);
    setButtonVisualState(this.btnBatch, true, GAME_THEME.neutralBtn, `批次:${d.replenish.batch}`);
    setButtonVisualState(this.btnReserve, true, GAME_THEME.neutralBtn, `保留金:${d.replenish.reserveGold}`);
    setButtonVisualState(this.btnInsufficient, true, GAME_THEME.neutralBtn, `不足:${d.replenish.onInsufficient}`);
    setButtonVisualState(this.btnRetainFirst, true, retainOn ? GAME_THEME.successBtn : GAME_THEME.neutralBtn, `保留新纪录:${retainOn ? '开' : '关'}`);
    setButtonVisualState(this.btnSellTiny, true, sellTinyOn ? GAME_THEME.warnBtn : GAME_THEME.neutralBtn, `自动售微小:${sellTinyOn ? '开' : '关'}`);
    setButtonVisualState(this.btnSubmit, s.canDispatchBusinessCommands, GAME_THEME.successBtn);
  }

  getSummarySnapshot(): Record<string, unknown> {
    return {
      livePolicies: this.lastState?.policies ?? null,
      draftPolicies: this.draft,
    };
  }
}
