/**
 * FE-UI-001 Fresh Healing Illustration Collection, Encyclopedia, Records, Achievements & Career Panel
 * (Checkpoint C / C-V02).
 *
 * Strictly bound to public `ReadApi`:
 * - `encyclopedia(req)` (paginated 6/page, rarity filter, opaque cursor verbatim, STALE_REVISION reset)
 * - `records(req)` & `recordHistory(req)` (paginated 5/page, clickable rows + full history modal)
 * - `achievements()` & `discoveries()` (progress rendered ONLY when provided by backend)
 * - `statistics()` (readable career & failure summary)
 * - Zero hidden species/achievement leakage; strict UI-R03 Rarity vs Weight Grade vs Color separation.
 */
import { Button, Color, HorizontalTextAlignment, Label, Node, Sprite } from 'cc';
import type { Id, PublicRecordEntry, Rarity, SpeciesView } from '@idle-fishing/contracts';
import { formatDurationMs, formatErrorCode, RARITY_TEXT } from '../../app/ErrorMessages';
import type { ShellViewState } from '../../app/FormalAppController';
import {
  createLabel,
  createLayoutContainer,
  createUiNode,
} from '../CodeFirstFactory';
import { HEALING_COLORS, RARITY_TOKENS, localizeKey } from '../GameTheme';
import {
  PANEL_HEIGHT,
  PANEL_WIDTH,
  type GamePanel,
  type PanelHostContext,
} from './PanelTypes';
import { resolveSpeciesArtKey, type HealingArtLoader } from './ui-kit/HealingArtLoader';
import {
  applyHealingSprite,
  createHealingButton,
  createHealingCard,
  createHealingProgressBar,
  type HealingButtonHandle,
  type HealingCardHandle,
  type HealingProgressHandle,
} from './ui-kit/HealingComponents';

type SubTab = 'ENCYCLOPEDIA' | 'RECORDS' | 'ACHIEVEMENTS' | 'STATS';

const ENC_PAGE_LIMIT = 6;
const REC_PAGE_LIMIT = 5;
const RARITY_FILTERS: readonly (Rarity | null)[] = [null, 'COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'];

interface EncCardWidgets {
  readonly root: Node;
  readonly bgCard: HealingCardHandle;
  readonly sprite: Sprite;
  readonly rarityLabel: Label;
  readonly colorLabel: Label;
  readonly nameLabel: Label;
  readonly hintLabel: Label;
  boundSpecies: SpeciesView | null;
}

interface RecordRowWidgets {
  readonly root: Node;
  readonly bgCard: HealingCardHandle;
  readonly scopeLabel: Label;
  readonly valuesLabel: Label;
  boundRecord: PublicRecordEntry | null;
}

function formatRecordScopeLabel(scopeKey: string): string {
  const parts = scopeKey.split(':');
  if (parts.length >= 2) {
    const scopeKind = parts[0];
    if (scopeKind === 'global' || scopeKind === 'ALL') {
      return `全区 · ${localizeKey(`name.${parts.slice(1).join(':')}`)}`;
    }
    if (parts.length >= 3) {
      return `${localizeKey(`name.${parts[1]}`)} · ${localizeKey(`name.${parts[2]}`)}`;
    }
    return `${localizeKey(`name.${parts[0]}`)} · ${localizeKey(`name.${parts[1]}`)}`;
  }
  return localizeKey(scopeKey);
}

export class CollectionPanel implements GamePanel {
  readonly id = 'collection' as const;
  readonly node: Node;
  private readonly ctx: PanelHostContext;
  private readonly artLoader: HealingArtLoader | null;

  private readonly btnTabEnc: HealingButtonHandle;
  private readonly btnTabRec: HealingButtonHandle;
  private readonly btnTabAch: HealingButtonHandle;
  private readonly btnTabStats: HealingButtonHandle;
  private readonly btnFirst: HealingButtonHandle;
  private readonly btnNext: HealingButtonHandle;
  private readonly btnInspectRecHistory: HealingButtonHandle;

  // Sub-view 1: Encyclopedia (6 visual cards)
  private readonly encContainer: Node;
  private readonly encSummaryCard: HealingCardHandle;
  private readonly encSummaryLabel: Label;
  private readonly encProgressBar: HealingProgressHandle;
  private readonly btnEncRarity: HealingButtonHandle;
  private readonly encCards: EncCardWidgets[] = [];
  private readonly encEmptyLabel: Label;

  // Sub-view 2: Records (5 clickable rows)
  private readonly recContainer: Node;
  private readonly recSummaryCard: HealingCardHandle;
  private readonly recSummaryLabel: Label;
  private readonly recRows: RecordRowWidgets[] = [];
  private readonly recEmptyLabel: Label;

  // Sub-view 3: Achievements & Discoveries
  private readonly achContainer: Node;
  private readonly achCard: HealingCardHandle;
  private readonly achBodyLabel: Label;
  private readonly discCard: HealingCardHandle;
  private readonly discBodyLabel: Label;

  // Sub-view 4: Career Statistics
  private readonly statsContainer: Node;
  private readonly statsCard: HealingCardHandle;
  private readonly statsBodyLabel: Label;
  private readonly statsFailCard: HealingCardHandle;
  private readonly statsFailLabel: Label;

  private activeTab: SubTab = 'ENCYCLOPEDIA';
  private encRarityIdx = 0;
  private encCursor: Id | undefined = undefined;
  private encNextCursor: Id | undefined = undefined;
  private encStaleResetCount = 0;
  private recCursor: Id | undefined = undefined;
  private recNextCursor: Id | undefined = undefined;
  private recStaleResetCount = 0;
  private selectedScopeKey: Id | null = null;
  private lastState: ShellViewState | null = null;
  private lastEncIds: string[] = [];
  private unsubArt: (() => void) | null = null;
  private disposed = false;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.artLoader = ctx.artLoader ?? ctx.assets.artLoader ?? null;
    this.node = createUiNode('CollectionPanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'CollectionCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      8,
      4,
      false
    );
    this.node.addChild(col);

    // 1. Sub-Navigation Tabs Row (44 px)
    const { node: tabRow, layout: tr } = createLayoutContainer('ColTabRow', 676, 44, 'HORIZONTAL', 8, 0, false);
    this.btnTabEnc = createHealingButton('BtnColEnc', '自然图鉴', 162, 42, 'MINT', ctx.assets, () => this.switchTab('ENCYCLOPEDIA'), 16, this.artLoader);
    this.btnTabRec = createHealingButton('BtnColRec', '钓鱼纪录', 162, 42, 'NEUTRAL', ctx.assets, () => this.switchTab('RECORDS'), 16, this.artLoader);
    this.btnTabAch = createHealingButton('BtnColAch', '成就探索', 162, 42, 'NEUTRAL', ctx.assets, () => this.switchTab('ACHIEVEMENTS'), 16, this.artLoader);
    this.btnTabStats = createHealingButton('BtnColStats', '生涯统计', 162, 42, 'NEUTRAL', ctx.assets, () => this.switchTab('STATS'), 16, this.artLoader);
    tabRow.addChild(this.btnTabEnc.node);
    tabRow.addChild(this.btnTabRec.node);
    tabRow.addChild(this.btnTabAch.node);
    tabRow.addChild(this.btnTabStats.node);
    col.addChild(tabRow);

    // 2. Central Visual Stage Host (764 px)
    const stageHost = createUiNode('ColStageHost', 676, 764);
    col.addChild(stageHost);

    // 2A. Encyclopedia Container
    this.encContainer = createUiNode('ColEncStage', 676, 764);
    this.encSummaryCard = createHealingCard('ColEncHeaderCard', 676, 106, ctx.assets, this.artLoader, 'CREAM');
    this.encSummaryCard.node.setPosition(0, 326, 0);
    const { node: esNode, label: esLbl } = createLabel('ColEncSummary', '自然鱼类图鉴', {
      fontSize: 18,
      width: 416,
      height: 28,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    esNode.setPosition(-114, 24, 0);
    this.encSummaryLabel = esLbl;
    this.encSummaryCard.node.addChild(esNode);

    this.btnEncRarity = createHealingButton(
      'BtnColEncRarity',
      '稀有:全部',
      174,
      36,
      'NEUTRAL',
      ctx.assets,
      () => {
        this.encRarityIdx = (this.encRarityIdx + 1) % RARITY_FILTERS.length;
        this.encCursor = undefined;
        if (this.lastState) this.render(this.lastState);
      },
      15,
      this.artLoader
    );
    this.btnEncRarity.node.setPosition(230, 24, 0);
    this.encSummaryCard.node.addChild(this.btnEncRarity.node);

    this.encProgressBar = createHealingProgressBar('ColEncProgress', 636, 14, ctx.assets, this.artLoader);
    this.encProgressBar.root.setPosition(0, -18, 0);
    this.encSummaryCard.node.addChild(this.encProgressBar.root);
    this.encContainer.addChild(this.encSummaryCard.node);

    // 3 columns x 2 rows of specimen cards (each 218 x 308)
    const encCoords: readonly [number, number][] = [
      [-228, 102],
      [0, 102],
      [228, 102],
      [-228, -218],
      [0, -218],
      [228, -218],
    ];
    for (let i = 0; i < ENC_PAGE_LIMIT; i += 1) {
      const [cx, cy] = encCoords[i];
      const root = createUiNode(`ColEncCard_${i}`, 218, 306);
      root.setPosition(cx, cy, 0);
      const btn = root.addComponent(Button);
      btn.transition = Button.Transition.SCALE;
      btn.zoomScale = 0.98;
      btn.target = root;

      const bgCard = createHealingCard(`ColEncCardBg_${i}`, 218, 306, ctx.assets, this.artLoader, 'CREAM');
      root.addChild(bgCard.node);

      const { node: rNode, label: rarityLabel } = createLabel(`ColEncRarity_${i}`, '', {
        fontSize: 14,
        width: 110,
        height: 24,
        color: HEALING_COLORS.mintDeep,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      rNode.setPosition(-44, 128, 0);
      root.addChild(rNode);

      const { node: cNode, label: colorLabel } = createLabel(`ColEncColor_${i}`, '', {
        fontSize: 13,
        width: 96,
        height: 24,
        hAlign: HorizontalTextAlignment.RIGHT,
        color: HEALING_COLORS.honeyGold,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      cNode.setPosition(52, 128, 0);
      root.addChild(cNode);

      const spNode = createUiNode(`ColEncArt_${i}`, 132, 92);
      spNode.setPosition(0, 46, 0);
      const sp = spNode.addComponent(Sprite);
      sp.type = Sprite.Type.SIMPLE;
      sp.sizeMode = Sprite.SizeMode.CUSTOM;
      sp.spriteFrame = ctx.assets.whiteFrame;
      sp.color = HEALING_COLORS.mintPrimary.clone();
      root.addChild(spNode);

      const { node: nNode, label: nameLabel } = createLabel(`ColEncName_${i}`, '', {
        fontSize: 18,
        width: 196,
        height: 28,
        hAlign: HorizontalTextAlignment.CENTER,
        color: HEALING_COLORS.espressoInk,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      nNode.setPosition(0, -24, 0);
      root.addChild(nNode);

      const { node: hNode, label: hintLabel } = createLabel(`ColEncHint_${i}`, '', {
        fontSize: 14,
        lineHeight: 20,
        width: 194,
        height: 92,
        hAlign: HorizontalTextAlignment.CENTER,
        color: HEALING_COLORS.mutedInk,
        overflow: Label.Overflow.SHRINK,
      });
      hNode.setPosition(0, -90, 0);
      root.addChild(hNode);

      const w: EncCardWidgets = {
        root,
        bgCard,
        sprite: sp,
        rarityLabel,
        colorLabel,
        nameLabel,
        hintLabel,
        boundSpecies: null,
      };
      root.on(Button.EventType.CLICK, () => {
        if (!w.boundSpecies) return;
        this.inspectSpecies(w.boundSpecies);
      });
      this.encCards.push(w);
      this.encContainer.addChild(root);
    }

    const { node: encEmptyNode, label: encEmptyLbl } = createLabel('ColEncEmpty', '当前筛选下暂无公开鱼种', {
      fontSize: 19,
      width: 560,
      height: 40,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.mutedInk,
      overflow: Label.Overflow.SHRINK,
    });
    encEmptyNode.setPosition(0, -40, 0);
    encEmptyNode.active = false;
    this.encEmptyLabel = encEmptyLbl;
    this.encContainer.addChild(encEmptyNode);
    stageHost.addChild(this.encContainer);

    // 2B. Records Container (5 clickable rows)
    this.recContainer = createUiNode('ColRecStage', 676, 764);
    this.recSummaryCard = createHealingCard('ColRecHeaderCard', 676, 86, ctx.assets, this.artLoader, 'PILL');
    this.recSummaryCard.node.setPosition(0, 336, 0);
    const { node: recSumNode, label: recSumLbl } = createLabel('ColRecSummary', '钓鱼体重纪录榜', {
      fontSize: 17,
      lineHeight: 24,
      width: 636,
      height: 62,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    this.recSummaryLabel = recSumLbl;
    this.recSummaryCard.node.addChild(recSumNode);
    this.recContainer.addChild(this.recSummaryCard.node);

    for (let i = 0; i < REC_PAGE_LIMIT; i += 1) {
      const root = createUiNode(`ColRecRow_${i}`, 676, 118);
      root.setPosition(0, 212 - i * 128, 0);
      const btn = root.addComponent(Button);
      btn.transition = Button.Transition.SCALE;
      btn.zoomScale = 0.99;
      btn.target = root;

      const bgCard = createHealingCard(`ColRecRowBg_${i}`, 676, 118, ctx.assets, this.artLoader, 'CREAM');
      root.addChild(bgCard.node);

      const { node: sNode, label: sLbl } = createLabel(`ColRecScope_${i}`, '', {
        fontSize: 18,
        width: 636,
        height: 30,
        color: HEALING_COLORS.espressoInk,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      sNode.setPosition(0, 26, 0);
      root.addChild(sNode);

      const { node: vNode, label: vLbl } = createLabel(`ColRecValues_${i}`, '', {
        fontSize: 16,
        lineHeight: 22,
        width: 636,
        height: 48,
        color: HEALING_COLORS.mintDeep,
        overflow: Label.Overflow.SHRINK,
      });
      vNode.setPosition(0, -18, 0);
      root.addChild(vNode);

      const row: RecordRowWidgets = {
        root,
        bgCard,
        scopeLabel: sLbl,
        valuesLabel: vLbl,
        boundRecord: null,
      };
      root.on(Button.EventType.CLICK, () => {
        if (!row.boundRecord) return;
        this.selectedScopeKey = row.boundRecord.scopeKey;
        if (this.lastState) this.render(this.lastState);
      });
      this.recRows.push(row);
      this.recContainer.addChild(root);
    }
    const { node: recEmptyNode, label: recEmptyLbl } = createLabel(
      'ColRecEmpty',
      '暂无捕获纪录，首次成功捕获鱼获后将自动载入史册',
      {
        fontSize: 18,
        width: 580,
        height: 44,
        hAlign: HorizontalTextAlignment.CENTER,
        color: HEALING_COLORS.mutedInk,
        overflow: Label.Overflow.SHRINK,
      }
    );
    recEmptyNode.setPosition(0, 0, 0);
    recEmptyNode.active = false;
    this.recEmptyLabel = recEmptyLbl;
    this.recContainer.addChild(recEmptyNode);
    this.recContainer.active = false;
    stageHost.addChild(this.recContainer);

    // 2C. Achievements & Discoveries Container
    this.achContainer = createUiNode('ColAchStage', 676, 764);
    this.achCard = createHealingCard('ColAchCard', 676, 444, ctx.assets, this.artLoader, 'CREAM');
    this.achCard.node.setPosition(0, 156, 0);
    const { node: achTNode } = createLabel('ColAchTitle', '公开成就里程碑（达标自动解锁 · 无隐藏剧透）', {
      fontSize: 18,
      width: 644,
      height: 28,
      color: HEALING_COLORS.mintDeep,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    achTNode.setPosition(0, 198, 0);
    this.achCard.node.addChild(achTNode);

    const { node: achBNode, label: achBLbl } = createLabel('ColAchBody', '', {
      fontSize: 16,
      lineHeight: 24,
      width: 644,
      height: 376,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    achBLbl.verticalAlign = Label.VerticalAlign.TOP;
    achBNode.setPosition(0, -16, 0);
    this.achBodyLabel = achBLbl;
    this.achCard.node.addChild(achBNode);
    this.achContainer.addChild(this.achCard.node);

    this.discCard = createHealingCard('ColDiscCard', 676, 296, ctx.assets, this.artLoader, 'WELL');
    this.discCard.node.setPosition(0, -228, 0);
    const { node: discTNode } = createLabel('ColDiscTitle', '水域探索日志', {
      fontSize: 18,
      width: 644,
      height: 28,
      color: HEALING_COLORS.honeyGold,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    discTNode.setPosition(0, 122, 0);
    this.discCard.node.addChild(discTNode);

    const { node: discBNode, label: discBLbl } = createLabel('ColDiscBody', '', {
      fontSize: 16,
      lineHeight: 23,
      width: 644,
      height: 226,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    discBLbl.verticalAlign = Label.VerticalAlign.TOP;
    discBNode.setPosition(0, -16, 0);
    this.discBodyLabel = discBLbl;
    this.discCard.node.addChild(discBNode);
    this.achContainer.addChild(this.discCard.node);
    this.achContainer.active = false;
    stageHost.addChild(this.achContainer);

    // 2D. Career Statistics Container
    this.statsContainer = createUiNode('ColStatsStage', 676, 764);
    this.statsCard = createHealingCard('CollectionBodyCard', 676, 444, ctx.assets, this.artLoader, 'CREAM');
    this.statsCard.node.setPosition(0, 156, 0);
    const { node: stTNode } = createLabel('ColStatsTitle', '垂钓生涯总览', {
      fontSize: 19,
      width: 644,
      height: 28,
      color: HEALING_COLORS.mintDeep,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    stTNode.setPosition(0, 198, 0);
    this.statsCard.node.addChild(stTNode);

    const { node: stBNode, label: stBLbl } = createLabel('CollectionBodyCard_Body', '', {
      fontSize: 17,
      lineHeight: 28,
      width: 644,
      height: 374,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    stBLbl.verticalAlign = Label.VerticalAlign.TOP;
    stBNode.setPosition(0, -16, 0);
    this.statsBodyLabel = stBLbl;
    this.statsCard.node.addChild(stBNode);
    this.statsContainer.addChild(this.statsCard.node);

    this.statsFailCard = createHealingCard('ColStatsFailCard', 676, 296, ctx.assets, this.artLoader, 'WELL');
    this.statsFailCard.node.setPosition(0, -228, 0);
    const { node: sfTNode } = createLabel('ColStatsFailTitle', '脱钩与断线原因分析', {
      fontSize: 18,
      width: 644,
      height: 28,
      color: HEALING_COLORS.apricotCoral,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    sfTNode.setPosition(0, 122, 0);
    this.statsFailCard.node.addChild(sfTNode);

    const { node: sfBNode, label: sfBLbl } = createLabel('ColStatsFailBody', '', {
      fontSize: 16,
      lineHeight: 26,
      width: 644,
      height: 224,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    sfBLbl.verticalAlign = Label.VerticalAlign.TOP;
    sfBNode.setPosition(0, -16, 0);
    this.statsFailLabel = sfBLbl;
    this.statsFailCard.node.addChild(sfBNode);
    this.statsContainer.addChild(this.statsFailCard.node);
    this.statsContainer.active = false;
    stageHost.addChild(this.statsContainer);

    // 3. Bottom Pagination & Record History Row (46 px)
    const { node: pageRow, layout: pr } = createLayoutContainer('ColPageRow', 676, 46, 'HORIZONTAL', 8, 0, false);
    this.btnFirst = createHealingButton(
      'BtnColFirst',
      '刷新首页',
      218,
      44,
      'NEUTRAL',
      ctx.assets,
      () => {
        this.encCursor = undefined;
        this.recCursor = undefined;
        if (this.lastState) this.render(this.lastState);
      },
      16,
      this.artLoader
    );
    this.btnNext = createHealingButton(
      'BtnColNext',
      '下一页',
      218,
      44,
      'MINT',
      ctx.assets,
      () => {
        if (this.activeTab === 'ENCYCLOPEDIA' && this.encNextCursor) {
          this.encCursor = this.encNextCursor;
        } else if (this.activeTab === 'RECORDS' && this.recNextCursor) {
          this.recCursor = this.recNextCursor;
        }
        if (this.lastState) this.render(this.lastState);
      },
      16,
      this.artLoader
    );
    this.btnInspectRecHistory = createHealingButton(
      'BtnColRecHistory',
      '查看纪录历史',
      224,
      44,
      'GOLD',
      ctx.assets,
      () => this.inspectRecordHistory(),
      16,
      this.artLoader
    );
    pageRow.addChild(this.btnFirst.node);
    pageRow.addChild(this.btnNext.node);
    pageRow.addChild(this.btnInspectRecHistory.node);
    col.addChild(pageRow);

    tr.updateLayout();
    pr.updateLayout();
    colLayout.updateLayout();

    if (this.artLoader) {
      this.unsubArt = this.artLoader.subscribe(() => {
        if (this.disposed || !this.lastState) return;
        this.render(this.lastState);
      });
    }
  }

  private switchTab(tab: SubTab): void {
    this.activeTab = tab;
    if (this.lastState) this.render(this.lastState);
  }

  private inspectSpecies(sp: SpeciesView): void {
    const rar = RARITY_TOKENS[sp.rarity];
    if (sp.discovered && sp.stats) {
      const colors = sp.stats.colors.map(localizeKey).join('、') || '普通体色';
      const regions = sp.stats.regions.map((id) => localizeKey(`name.${id}`)).join('、') || '暂无';
      this.ctx.dialog.showInfo(
        `图鉴档案 · ${localizeKey(sp.nameKey)}`,
        [
          `物种稀有度：${rar.symbol} ${rar.label}（由物种配置决定，与重量档位无关）`,
          `累计捕获：${sp.stats.count} 条 | 累计总重：${sp.stats.weightG}g`,
          `体重范围：${sp.stats.minG}g ~ ${sp.stats.maxG}g`,
          `已解锁体色：${colors}`,
          `出没水域：${regions}`,
        ].join('\n')
      );
      return;
    }

    const hints = sp.hintKeys.length > 0 ? sp.hintKeys.map(localizeKey).join('\n• ') : '尚未掌握该鱼种的出没线索';
    this.ctx.dialog.showInfo(
      `未解锁剪影 · ${localizeKey(sp.nameKey)}`,
      [
        `物种稀有度：${rar.symbol} ${rar.label}`,
        `解锁状态：尚未捕获过该鱼种`,
        '',
        `习性线索：\n• ${hints}`,
      ].join('\n')
    );
  }

  private inspectRecordHistory(): void {
    if (!this.selectedScopeKey) return;
    const res = this.ctx.controller.queryRecordHistory({ limit: 10, scopeKey: this.selectedScopeKey });
    if (res.ok === false) {
      this.ctx.dialog.showInfo('纪录历史', formatErrorCode(res.error.code));
      return;
    }
    const lines = [
      `范围：${formatRecordScopeLabel(this.selectedScopeKey)}（共 ${res.data.total} 条真实刷新历史）`,
      '',
      ...res.data.items.map(
        (h) => `• [${h.kind === 'MAX' ? '最重纪录' : '最轻纪录'}] 档案=${h.archiveId} · 时间=${h.at}`
      ),
    ];
    this.ctx.dialog.showInfo('真实纪录刷新历史（recordHistory）', lines.join('\n'));
  }

  private countPublicDiscovered(): { discovered: number; publicTotal: number } {
    const allRes = this.ctx.controller.queryEncyclopedia({ limit: 50 });
    if (!allRes.ok) return { discovered: 0, publicTotal: 0 };
    const discovered = allRes.data.items.filter((i) => i.discovered).length;
    return { discovered, publicTotal: allRes.data.total };
  }

  render(s: ShellViewState): void {
    this.lastState = s;

    this.btnTabEnc.setVariant(true, this.activeTab === 'ENCYCLOPEDIA' ? 'MINT' : 'NEUTRAL', '自然图鉴');
    this.btnTabRec.setVariant(true, this.activeTab === 'RECORDS' ? 'MINT' : 'NEUTRAL', '钓鱼纪录');
    this.btnTabAch.setVariant(true, this.activeTab === 'ACHIEVEMENTS' ? 'MINT' : 'NEUTRAL', '成就探索');
    this.btnTabStats.setVariant(true, this.activeTab === 'STATS' ? 'MINT' : 'NEUTRAL', '生涯统计');

    this.encContainer.active = this.activeTab === 'ENCYCLOPEDIA';
    this.recContainer.active = this.activeTab === 'RECORDS';
    this.achContainer.active = this.activeTab === 'ACHIEVEMENTS';
    this.statsContainer.active = this.activeTab === 'STATS';

    if (this.activeTab === 'ENCYCLOPEDIA') {
      this.encSummaryCard.refreshArt(this.artLoader);
      this.encProgressBar.refreshArt(this.artLoader, this.ctx.assets.whiteFrame);
      const rarityFilter = RARITY_FILTERS[this.encRarityIdx];
      this.btnEncRarity.setVariant(true, 'NEUTRAL', `稀有:${rarityFilter ? RARITY_TEXT[rarityFilter] : '全部'}`);

      const buildReq = (cursor?: Id) => ({
        limit: ENC_PAGE_LIMIT,
        ...(rarityFilter ? { rarity: rarityFilter } : {}),
        ...(cursor ? { cursor } : {}),
      });
      let res = this.ctx.controller.queryEncyclopedia(buildReq(this.encCursor));
      if (res.ok === false && res.error.code === 'STALE_REVISION' && this.encCursor) {
        this.encCursor = undefined;
        this.encStaleResetCount += 1;
        res = this.ctx.controller.queryEncyclopedia(buildReq(undefined));
      }

      const totals = this.countPublicDiscovered();
      const pct = totals.publicTotal > 0 ? totals.discovered / totals.publicTotal : 0;
      this.encSummaryLabel.string = `自然鱼类图鉴 · 已发现 ${totals.discovered}/${totals.publicTotal} 公开种`;
      this.encProgressBar.setProgress(pct);

      if (res.ok === false) {
        this.encNextCursor = undefined;
        this.lastEncIds = [];
        this.encEmptyLabel.node.active = true;
        this.encEmptyLabel.string = formatErrorCode(res.error.code);
        for (const c of this.encCards) {
          c.boundSpecies = null;
          c.root.active = false;
        }
      } else {
        this.encNextCursor = res.data.nextCursor;
        this.lastEncIds = res.data.items.map((i) => i.id);
        this.encEmptyLabel.node.active = res.data.items.length === 0;
        for (let i = 0; i < ENC_PAGE_LIMIT; i += 1) {
          const card = this.encCards[i];
          const sp = res.data.items[i] ?? null;
          card.boundSpecies = sp;
          if (!sp) {
            card.root.active = false;
            continue;
          }
          card.root.active = true;
          card.bgCard.refreshArt(this.artLoader, sp.discovered ? null : HEALING_COLORS.linenWell);
          const rTok = RARITY_TOKENS[sp.rarity];
          card.rarityLabel.string = `${rTok.symbol} ${rTok.label}`;
          card.rarityLabel.color = rTok.color.clone();

          const artKey = resolveSpeciesArtKey(sp.id);
          const frame = this.artLoader?.getFrame(artKey) ?? null;
          applyHealingSprite(card.sprite, frame, this.ctx.assets.whiteFrame, HEALING_COLORS.mintPrimary, false);
          if (!sp.discovered) {
            card.sprite.color = new Color(150, 162, 168, 175);
          }

          if (sp.discovered && sp.stats) {
            const hasVariant = sp.stats.colors.some((c) => c !== 'normal');
            card.colorLabel.string = hasVariant ? '✦ 含异色' : '普通体色';
            card.colorLabel.color = (hasVariant ? HEALING_COLORS.honeyGold : HEALING_COLORS.mutedInk).clone();
            card.nameLabel.string = localizeKey(sp.nameKey);
            card.hintLabel.string = `最大 ${sp.stats.maxG}g · 最小 ${sp.stats.minG}g\n已捕获 ${sp.stats.count} 条 · 点击看详情`;
          } else {
            card.colorLabel.string = '未解锁';
            card.colorLabel.color = HEALING_COLORS.mutedInk.clone();
            card.nameLabel.string = `${localizeKey(sp.nameKey)} (?)`;
            const hintText = sp.hintKeys.length > 0 ? sp.hintKeys.map(localizeKey).join('；') : '暂无习性线索';
            card.hintLabel.string = `习性：${hintText}`;
          }
        }
      }

      this.btnFirst.setVariant(Boolean(this.encCursor), 'NEUTRAL', '图鉴首页');
      this.btnNext.setVariant(Boolean(this.encNextCursor), 'MINT', this.encNextCursor ? '下一页' : '末页');
      this.btnInspectRecHistory.setVariant(false, 'DISABLED', '仅纪录页可查历史');
      return;
    }

    if (this.activeTab === 'RECORDS') {
      this.recSummaryCard.refreshArt(this.artLoader);
      let res = this.ctx.controller.queryRecords({ limit: REC_PAGE_LIMIT, ...(this.recCursor ? { cursor: this.recCursor } : {}) });
      if (res.ok === false && res.error.code === 'STALE_REVISION' && this.recCursor) {
        this.recCursor = undefined;
        this.recStaleResetCount += 1;
        res = this.ctx.controller.queryRecords({ limit: REC_PAGE_LIMIT });
      }
      if (res.ok === false) {
        this.recNextCursor = undefined;
        this.selectedScopeKey = null;
        this.recSummaryLabel.string = formatErrorCode(res.error.code);
        this.recEmptyLabel.node.active = true;
        for (const r of this.recRows) {
          r.boundRecord = null;
          r.root.active = false;
        }
      } else {
        this.recNextCursor = res.data.nextCursor;
        const items = res.data.items;
        if (!this.selectedScopeKey || !items.some((i) => i.scopeKey === this.selectedScopeKey)) {
          this.selectedScopeKey = items[0]?.scopeKey ?? null;
        }
        this.recSummaryLabel.string = `已建立公开纪录总数：${res.data.total} 条（点击条目选中后可查刷新历史）`;
        this.recEmptyLabel.node.active = items.length === 0;
        for (let i = 0; i < REC_PAGE_LIMIT; i += 1) {
          const row = this.recRows[i];
          const rec = items[i] ?? null;
          row.boundRecord = rec;
          if (!rec) {
            row.root.active = false;
            continue;
          }
          row.root.active = true;
          const isSel = rec.scopeKey === this.selectedScopeKey;
          row.bgCard.refreshArt(this.artLoader, isSel ? HEALING_COLORS.mintTint : null);
          row.scopeLabel.string = `${isSel ? '▶ ' : ''}${formatRecordScopeLabel(rec.scopeKey)}`;
          row.valuesLabel.string = `最重纪录 ${rec.maxG}g（平手 ${rec.maxTies} 次） | 最轻纪录 ${rec.minG}g（平手 ${rec.minTies} 次）`;
        }
      }

      this.btnFirst.setVariant(Boolean(this.recCursor), 'NEUTRAL', '纪录首页');
      this.btnNext.setVariant(Boolean(this.recNextCursor), 'MINT', this.recNextCursor ? '下一页' : '末页');
      this.btnInspectRecHistory.setVariant(Boolean(this.selectedScopeKey), 'GOLD', '查看选中历史');
      return;
    }

    if (this.activeTab === 'ACHIEVEMENTS') {
      this.achCard.refreshArt(this.artLoader);
      this.discCard.refreshArt(this.artLoader);
      const achLines: string[] = [];
      if (s.achievements.length === 0) {
        achLines.push('当前暂无已公开成就。');
      } else {
        for (const a of s.achievements) {
          const status = a.completed
            ? '✓ 已完成'
            : a.progress
              ? `进度 ${a.progress.current} / ${a.progress.target}`
              : '进行中（复合条件 · 达成后自动解锁）';
          achLines.push(`• ${localizeKey(a.nameKey)} — ${status}`);
        }
      }
      this.achBodyLabel.string = achLines.join('\n');

      const discLines: string[] = [];
      if (s.discoveries.length === 0) {
        discLines.push('暂无探索发现日志。前往新海域或达成特定发现后将自动记入日志。');
      } else {
        for (const d of s.discoveries) {
          discLines.push(`✦ ${localizeKey(d.logKey)}（记录时间 ${d.at}）`);
        }
      }
      this.discBodyLabel.string = discLines.join('\n');

      this.btnFirst.setVariant(false, 'NEUTRAL', '已全部展示');
      this.btnNext.setVariant(false, 'DISABLED', '无分页');
      this.btnInspectRecHistory.setVariant(false, 'DISABLED', '仅纪录页可查历史');
      return;
    }

    // STATS
    this.statsCard.refreshArt(this.artLoader);
    this.statsFailCard.refreshArt(this.artLoader);
    const st = s.statistics;
    if (!st) {
      this.statsBodyLabel.string = '等待生涯统计投影…';
      this.statsFailLabel.string = '';
    } else {
      const c = st.counts;
      const fc = st.failureCounts;
      const avgWeight =
        BigInt(c.successes) > 0n
          ? `${(Number((BigInt(c.caughtWeightG) * 10n) / BigInt(c.successes)) / 10).toFixed(1)}g`
          : '暂无（需成功捕获 ≥ 1 条）';
      const successRate =
        BigInt(c.attempts) > 0n
          ? `${(Number((BigInt(c.successes) * 1000n) / BigInt(c.attempts)) / 10).toFixed(1)}%`
          : '0.0%';
      const durText = formatDurationMs(Number(c.fishingMs));

      this.statsBodyLabel.string = [
        `• 总抛竿次数：${c.attempts} 次 | 成功上钩：${c.successes} 条（成功率 ${successRate}）`,
        `• 空竿次数：${c.empty} | 主动收竿：${c.cancelled} | 搏鱼失利：${c.failures}`,
        `• 累计渔获重量：${c.caughtWeightG}g | 单条平均重量：${avgWeight}`,
        `• 累计金币收入：${c.goldIn} 金 | 累计花费：${c.goldOut} 金`,
        `• 累计消耗鱼饵：${c.baitUsed} 个 | 付费洗点：${c.paidResets} 次`,
        `• 累计垂钓时长：${durText}`,
      ].join('\n');

      this.statsFailLabel.string = [
        `力量不足失利：${fc.STRENGTH} 次   |   鱼儿脱钩跑掉：${fc.HOOK} 次`,
        `鱼线物理拉断：${fc.LINE_PHYSICAL} 次   |   鱼竿物理折损：${fc.ROD_PHYSICAL} 次`,
        `操作断线失误：${fc.LINE_OPERATION} 次   |   操作断竿失误：${fc.ROD_OPERATION} 次`,
      ].join('\n');
    }

    this.btnFirst.setVariant(false, 'NEUTRAL', '已实时汇总');
    this.btnNext.setVariant(false, 'DISABLED', '无分页');
    this.btnInspectRecHistory.setVariant(false, 'DISABLED', '仅纪录页可查历史');
  }

  getSummarySnapshot(): Record<string, unknown> {
    return {
      activeTab: this.activeTab,
      visibleEncyclopediaIds: [...this.lastEncIds],
      visibleAchievementIds: this.lastState?.achievements.map((a) => a.id) ?? [],
      discoveryCount: this.lastState?.discoveries.length ?? 0,
      encStaleResetCount: this.encStaleResetCount,
      recStaleResetCount: this.recStaleResetCount,
      selectedRecordScopeKey: this.selectedScopeKey,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubArt?.();
    this.unsubArt = null;
  }
}
