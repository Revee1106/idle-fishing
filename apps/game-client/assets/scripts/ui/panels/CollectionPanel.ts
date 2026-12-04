/**
 * FE-002-H Collection, Encyclopedia, Records, Achievements, Discoveries & Statistics Panel.
 *
 * Uses strictly official ReadApi projections:
 * - `encyclopedia(req)` (paginated, opaque cursor preserved, STALE_REVISION resets to page 1)
 * - `records(req)` & `recordHistory(req)`
 * - `achievements()` (displays `progress` ONLY when provided by backend; never fabricates complex progress)
 * - `discoveries()` & `statistics()`
 * - Strictly respects hidden-content whitelist (zero config traversal, zero hidden leakage).
 */
import { Label } from 'cc';
import type { Id } from '@idle-fishing/contracts';
import { formatErrorCode, RARITY_TEXT } from '../../app/ErrorMessages';
import type { ShellViewState } from '../../app/FormalAppController';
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

type SubTab = 'ENCYCLOPEDIA' | 'RECORDS' | 'ACHIEVEMENTS' | 'STATS';

export class CollectionPanel implements GamePanel {
  readonly id = 'collection' as const;
  readonly node;
  private readonly ctx: PanelHostContext;

  private readonly contentBody: Label;
  private readonly btnTabEnc: ButtonHandle;
  private readonly btnTabRec: ButtonHandle;
  private readonly btnTabAch: ButtonHandle;
  private readonly btnTabStats: ButtonHandle;
  private readonly btnFirst: ButtonHandle;
  private readonly btnNext: ButtonHandle;
  private readonly btnInspectRecHistory: ButtonHandle;

  private activeTab: SubTab = 'ENCYCLOPEDIA';
  private encCursor: Id | undefined = undefined;
  private encNextCursor: Id | undefined = undefined;
  private recCursor: Id | undefined = undefined;
  private recNextCursor: Id | undefined = undefined;
  private firstScopeKey: Id | null = null;
  private lastState: ShellViewState | null = null;
  private lastEncIds: string[] = [];

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.node = createUiNode('CollectionPanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'CollectionCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      10,
      8,
      false
    );
    this.node.addChild(col);

    const { node: tabRow, layout: tr } = createLayoutContainer('ColTabRow', 676, 48, 'HORIZONTAL', 8, 0, false);
    this.btnTabEnc = createButton('BtnColEnc', '图鉴', 162, 44, GAME_THEME.primaryBtn, ctx.assets.whiteFrame, () => this.switchTab('ENCYCLOPEDIA'), 17);
    this.btnTabRec = createButton('BtnColRec', '纪录', 162, 44, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.switchTab('RECORDS'), 17);
    this.btnTabAch = createButton('BtnColAch', '成就/发现', 162, 44, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.switchTab('ACHIEVEMENTS'), 16);
    this.btnTabStats = createButton('BtnColStats', '生涯统计', 162, 44, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.switchTab('STATS'), 17);
    tabRow.addChild(this.btnTabEnc.node);
    tabRow.addChild(this.btnTabRec.node);
    tabRow.addChild(this.btnTabAch.node);
    tabRow.addChild(this.btnTabStats.node);
    col.addChild(tabRow);

    const { node: pageRow, layout: pr } = createLayoutContainer('ColPageRow', 676, 46, 'HORIZONTAL', 8, 0, false);
    this.btnFirst = createButton('BtnColFirst', '刷新首页', 220, 42, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => {
      this.encCursor = undefined;
      this.recCursor = undefined;
      if (this.lastState) this.render(this.lastState);
    }, 16);
    this.btnNext = createButton('BtnColNext', '下一页', 220, 42, GAME_THEME.primaryBtn, ctx.assets.whiteFrame, () => {
      if (this.activeTab === 'ENCYCLOPEDIA' && this.encNextCursor) {
        this.encCursor = this.encNextCursor;
      } else if (this.activeTab === 'RECORDS' && this.recNextCursor) {
        this.recCursor = this.recNextCursor;
      }
      if (this.lastState) this.render(this.lastState);
    }, 16);
    this.btnInspectRecHistory = createButton('BtnColRecHistory', '查看首条纪录历史', 220, 42, GAME_THEME.successBtn, ctx.assets.whiteFrame, () => this.inspectRecordHistory(), 16);
    pageRow.addChild(this.btnFirst.node);
    pageRow.addChild(this.btnNext.node);
    pageRow.addChild(this.btnInspectRecHistory.node);
    col.addChild(pageRow);

    const contentCard = createTextCard('CollectionBodyCard', 676, 750, '收藏与公开纪录（严格遵守隐藏信息白名单）', ctx.assets);
    this.contentBody = contentCard.bodyLabel;
    col.addChild(contentCard.card);

    tr.updateLayout();
    pr.updateLayout();
    colLayout.updateLayout();
  }

  private switchTab(tab: SubTab): void {
    this.activeTab = tab;
    if (this.lastState) this.render(this.lastState);
  }

  private inspectRecordHistory(): void {
    if (!this.firstScopeKey) return;
    const res = this.ctx.controller.queryRecordHistory({ limit: 10, scopeKey: this.firstScopeKey });
    if (res.ok === false) {
      this.ctx.dialog.showInfo('纪录历史', formatErrorCode(res.error.code));
      return;
    }
    const lines = [
      `范围键：${this.firstScopeKey}（共 ${res.data.total} 条真实刷新历史）`,
      '',
      ...res.data.items.map((h) => `• [${h.kind}] 档案=${h.archiveId} 时间=${h.at}`),
    ];
    this.ctx.dialog.showInfo('真实纪录历史（recordHistory）', lines.join('\n'));
  }

  render(s: ShellViewState): void {
    this.lastState = s;
    setButtonVisualState(this.btnTabEnc, true, this.activeTab === 'ENCYCLOPEDIA' ? GAME_THEME.navBtnActive : GAME_THEME.neutralBtn);
    setButtonVisualState(this.btnTabRec, true, this.activeTab === 'RECORDS' ? GAME_THEME.navBtnActive : GAME_THEME.neutralBtn);
    setButtonVisualState(this.btnTabAch, true, this.activeTab === 'ACHIEVEMENTS' ? GAME_THEME.navBtnActive : GAME_THEME.neutralBtn);
    setButtonVisualState(this.btnTabStats, true, this.activeTab === 'STATS' ? GAME_THEME.navBtnActive : GAME_THEME.neutralBtn);

    if (this.activeTab === 'ENCYCLOPEDIA') {
      let res = this.ctx.controller.queryEncyclopedia({ limit: 10, ...(this.encCursor ? { cursor: this.encCursor } : {}) });
      if (res.ok === false && res.error.code === 'STALE_REVISION' && this.encCursor) {
        this.encCursor = undefined;
        res = this.ctx.controller.queryEncyclopedia({ limit: 10 });
      }
      if (res.ok === false) {
        this.contentBody.string = formatErrorCode(res.error.code);
        this.encNextCursor = undefined;
        this.lastEncIds = [];
      } else {
        this.encNextCursor = res.data.nextCursor;
        this.lastEncIds = res.data.items.map((i) => i.id);
        const lines = [`图鉴公开鱼种总数：${res.data.total}（隐藏未发现鱼不展示）`, ''];
        for (const sp of res.data.items) {
          if (sp.discovered && sp.stats) {
            lines.push(
              `• [已发现/${RARITY_TEXT[sp.rarity]}] ${localizeKey(sp.nameKey)} | 捕获 ${sp.stats.count}条 | 范围 ${sp.stats.minG}g~${sp.stats.maxG}g | 体色 ${sp.stats.colors.join(',')}`
            );
          } else {
            const hints = sp.hintKeys.length > 0 ? sp.hintKeys.map(localizeKey).join('；') : '暂无习性提示';
            lines.push(`• [未发现/${RARITY_TEXT[sp.rarity]}] ${localizeKey(sp.nameKey)}（剪影）| 习性：${hints}`);
          }
        }
        this.contentBody.string = lines.join('\n');
      }
      setButtonVisualState(this.btnNext, Boolean(this.encNextCursor), GAME_THEME.primaryBtn);
      setButtonVisualState(this.btnInspectRecHistory, false, GAME_THEME.successBtn);
      return;
    }

    if (this.activeTab === 'RECORDS') {
      let res = this.ctx.controller.queryRecords({ limit: 10, ...(this.recCursor ? { cursor: this.recCursor } : {}) });
      if (res.ok === false && res.error.code === 'STALE_REVISION' && this.recCursor) {
        this.recCursor = undefined;
        res = this.ctx.controller.queryRecords({ limit: 10 });
      }
      if (res.ok === false) {
        this.contentBody.string = formatErrorCode(res.error.code);
        this.recNextCursor = undefined;
        this.firstScopeKey = null;
      } else {
        this.recNextCursor = res.data.nextCursor;
        this.firstScopeKey = res.data.items[0]?.scopeKey ?? null;
        const lines = [`已建立公开纪录总数：${res.data.total}（不公开 rewardBaselineG / 未达里程碑）`, ''];
        if (res.data.items.length === 0) {
          lines.push('暂无捕获纪录。完成首次成功捕鱼后将自动建立纪录。');
        } else {
          for (const r of res.data.items) {
            lines.push(`• ${r.scopeKey} | 最大 ${r.maxG}g (平${r.maxTies}) | 最小 ${r.minG}g (平${r.minTies})`);
          }
        }
        this.contentBody.string = lines.join('\n');
      }
      setButtonVisualState(this.btnNext, Boolean(this.recNextCursor), GAME_THEME.primaryBtn);
      setButtonVisualState(this.btnInspectRecHistory, Boolean(this.firstScopeKey), GAME_THEME.successBtn);
      return;
    }

    if (this.activeTab === 'ACHIEVEMENTS') {
      const lines = ['【公开成就列表（未完成隐藏成就绝不展示，复杂条件不虚构进度）】'];
      for (const a of s.achievements) {
        const prog = a.completed
          ? '✅ 已完成'
          : a.progress
            ? `进度 ${a.progress.current} / ${a.progress.target}`
            : '进行中（复合条件无简单进度）';
        lines.push(`• ${localizeKey(a.nameKey)} (${a.id}) — ${prog}`);
      }
      lines.push('', '【已获得探索发现日志】');
      if (s.discoveries.length === 0) {
        lines.push('暂无探索发现记录。');
      } else {
        for (const d of s.discoveries) {
          lines.push(`• ${d.id} | ${localizeKey(d.logKey)} | 时间 ${d.at}`);
        }
      }
      this.contentBody.string = lines.join('\n');
      setButtonVisualState(this.btnNext, false, GAME_THEME.primaryBtn);
      setButtonVisualState(this.btnInspectRecHistory, false, GAME_THEME.successBtn);
      return;
    }

    // STATS
    const st = s.statistics;
    if (!st) {
      this.contentBody.string = '暂无生涯统计数据。';
    } else {
      const c = st.counts;
      const fc = st.failureCounts;
      const avgWeight =
        BigInt(c.successes) > 0n
          ? `${(Number(BigInt(c.caughtWeightG) * 10n / BigInt(c.successes)) / 10).toFixed(1)}g`
          : '暂无（需成功捕获≥1）';
      this.contentBody.string = [
        '【生涯聚合统计（ReadApi.statistics）】',
        `总抛竿：${c.attempts} | 成功：${c.successes} | 失败：${c.failures} | 空竿：${c.empty} | 取消：${c.cancelled}`,
        `总渔获重：${c.caughtWeightG}g | 均重：${avgWeight}`,
        `累计金币收入：${c.goldIn} | 累计支出：${c.goldOut} | 消耗鱼饵：${c.baitUsed}`,
        `累计垂钓时长：${c.fishingMs} ms | 付费重置次数：${c.paidResets}`,
        '',
        '【失败原因统计】',
        `力量=${fc.STRENGTH} 脱钩=${fc.HOOK} 断线(物理)=${fc.LINE_PHYSICAL} 断竿(物理)=${fc.ROD_PHYSICAL} 断线(操作)=${fc.LINE_OPERATION} 断竿(操作)=${fc.ROD_OPERATION}`,
      ].join('\n');
    }
    setButtonVisualState(this.btnNext, false, GAME_THEME.primaryBtn);
    setButtonVisualState(this.btnInspectRecHistory, false, GAME_THEME.successBtn);
  }

  getSummarySnapshot(): Record<string, unknown> {
    return {
      activeTab: this.activeTab,
      visibleEncyclopediaIds: [...this.lastEncIds],
      visibleAchievementIds: this.lastState?.achievements.map((a) => a.id) ?? [],
      discoveryCount: this.lastState?.discoveries.length ?? 0,
    };
  }
}
