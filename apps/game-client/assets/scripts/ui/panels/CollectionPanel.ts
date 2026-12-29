/**
 * FE-UI-002 B3 Fresh Healing Illustration Collection, Encyclopedia, Records, Achievements & Career Panel.
 *
 * Strictly bound to public `ReadApi`:
 * - `encyclopedia(req)` (paginated 6/page, rarity filter + public-only region filter, opaque cursor
 *   verbatim, STALE_REVISION reset, botanical header + misty `?` silhouette for undiscovered public species)
 * - `records(req)` & `recordHistory(req)` (paginated 5/page, clickable rows + full history modal;
 *   fixes OWNER-PREVIEW-01 / B3-06 JSON scopeKey rendering across all 5 real `catch-facts.ts` shapes
 *   in BOTH list rows and history modal while passing opaque `scopeKey` verbatim)
 * - `achievements()` & `discoveries()` (progress rendered ONLY when provided by backend; compatibility preserved)
 * - `statistics()` (readable career & failure summary; compatibility preserved)
 * - Zero hidden species/achievement leakage; zero `rewardBaselineG` exposure; strict UI-R03 separation.
 * - Preserves 100% of FE-UI-001 `C-T02` button names, dialog assertions, and `getSummarySnapshot()` keys.
 */
import { Button, Color, HorizontalTextAlignment, Label, Node, Sprite } from 'cc';
import type { Id, PublicRecordEntry, Rarity, SpeciesView } from '@idle-fishing/contracts';
import { formatDurationMs, formatErrorCode, RARITY_TEXT } from '../../app/ErrorMessages';
import type { ShellViewState } from '../../app/FormalAppController';
import {
  createLabel,
  createLayoutContainer,
  createPanel,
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
import {
  COL_V2_LAYOUT,
  formatRecordHistoryModalBody,
  formatRecordScopeInfo,
  formatRecordScopeLabel,
  type RecordScopeNameMaps,
} from './collection-v2/CollectionV2LayoutSpec';
import {
  createColV2EncCard,
  createColV2RecordRow,
  type ColV2EncCardWidgets,
  type ColV2RecordRowWidgets,
} from './collection-v2/CollectionV2Components';
import { computeB5ACollectionLayout } from './b5a/FullscreenLayoutSpec';

type SubTab = 'ENCYCLOPEDIA' | 'RECORDS' | 'ACHIEVEMENTS' | 'STATS';

const ENC_PAGE_LIMIT = 6;
const REC_PAGE_LIMIT = 5;
const RARITY_FILTERS: readonly (Rarity | null)[] = [null, 'COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'];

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

  // Sub-view 1: Encyclopedia (botanical header + 6 specimen cards + golden record banner)
  private readonly encContainer: Node;
  private readonly encHeaderBg: Sprite;
  private readonly encFishMarkSprite: Sprite;
  private readonly encSummaryLabel: Label;
  private readonly encCountLabel: Label;
  private readonly encProgressBar: HealingProgressHandle;
  private readonly btnEncRegion: HealingButtonHandle;
  private readonly btnEncRarity: HealingButtonHandle;
  private readonly encCards: ColV2EncCardWidgets[] = [];
  private readonly encEmptyLabel: Label;
  private readonly encRecordBannerNode: Node;
  private readonly encRecordBannerBg: Sprite;
  private readonly encRecordBannerTrophy: Sprite;
  private readonly encRecordBannerLabel: Label;

  // Sub-view 2: Records (journal header + 5 clickable rows)
  private readonly recContainer: Node;
  private readonly recHeaderBg: Sprite;
  private readonly recTrophySprite: Sprite;
  private readonly recSummaryLabel: Label;
  private readonly recRows: ColV2RecordRowWidgets[] = [];
  private readonly recEmptyLabel: Label;

  // Sub-view 3: Achievements & Discoveries (compatibility preserved)
  private readonly achContainer: Node;
  private readonly achCard: HealingCardHandle;
  private readonly achBodyLabel: Label;
  private readonly discCard: HealingCardHandle;
  private readonly discBodyLabel: Label;

  // Sub-view 4: Career Statistics (compatibility preserved)
  private readonly statsContainer: Node;
  private readonly statsCard: HealingCardHandle;
  private readonly statsBodyLabel: Label;
  private readonly statsFailCard: HealingCardHandle;
  private readonly statsFailLabel: Label;

  private activeTab: SubTab = 'ENCYCLOPEDIA';
  private encRarityIdx = 0;
  private encRegionIdx = 0;
  private encCursor: Id | undefined = undefined;
  private encNextCursor: Id | undefined = undefined;
  private encStaleResetCount = 0;
  private recCursor: Id | undefined = undefined;
  private recNextCursor: Id | undefined = undefined;
  private recStaleResetCount = 0;
  private selectedScopeKey: Id | null = null;
  private lastState: ShellViewState | null = null;
  private lastEncIds: string[] = [];
  private publicSpeciesNameCache = new Map<string, string>();
  private publicRegionNameCache = new Map<string, string>();
  private unsubArt: (() => void) | null = null;
  private unsubRouter: (() => void) | null = null;
  private disposed = false;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.artLoader = ctx.artLoader ?? ctx.assets.artLoader ?? null;
    this.node = createUiNode('CollectionPanel', PANEL_WIDTH, PANEL_HEIGHT);

    const colSpec = computeB5ACollectionLayout(PANEL_WIDTH, PANEL_HEIGHT);
    const { node: col, layout: colLayout } = createLayoutContainer(
      'CollectionCol',
      colSpec.colWidth,
      colSpec.colHeight,
      'VERTICAL',
      8,
      4,
      false
    );
    colLayout.enabled = false;
    this.node.addChild(col);

    // 1. Sub-Navigation Tabs Row (44 px, explicit deterministic coordinates shared with tests)
    const { node: tabRow, layout: tr } = createLayoutContainer(
      'ColTabRow',
      colSpec.tabRowWidth,
      colSpec.tabRowHeight,
      'HORIZONTAL',
      8,
      0,
      false
    );
    tr.enabled = false;
    tabRow.setPosition(0, colSpec.tabRowY, 0);
    this.btnTabEnc = createHealingButton('BtnColEnc', '自然图鉴', colSpec.tabButtonWidth, colSpec.tabButtonHeight, 'MINT', ctx.assets, () => this.switchTab('ENCYCLOPEDIA'), 16, this.artLoader);
    this.btnTabRec = createHealingButton('BtnColRec', '钓鱼纪录', colSpec.tabButtonWidth, colSpec.tabButtonHeight, 'NEUTRAL', ctx.assets, () => this.switchTab('RECORDS'), 16, this.artLoader);
    this.btnTabAch = createHealingButton('BtnColAch', '成就探索', colSpec.tabButtonWidth, colSpec.tabButtonHeight, 'NEUTRAL', ctx.assets, () => this.switchTab('ACHIEVEMENTS'), 16, this.artLoader);
    this.btnTabStats = createHealingButton('BtnColStats', '生涯统计', colSpec.tabButtonWidth, colSpec.tabButtonHeight, 'NEUTRAL', ctx.assets, () => this.switchTab('STATS'), 16, this.artLoader);
    this.btnTabEnc.node.setPosition(colSpec.tabButtonX[0], 0, 0);
    this.btnTabRec.node.setPosition(colSpec.tabButtonX[1], 0, 0);
    this.btnTabAch.node.setPosition(colSpec.tabButtonX[2], 0, 0);
    this.btnTabStats.node.setPosition(colSpec.tabButtonX[3], 0, 0);
    tabRow.addChild(this.btnTabEnc.node);
    tabRow.addChild(this.btnTabRec.node);
    tabRow.addChild(this.btnTabAch.node);
    tabRow.addChild(this.btnTabStats.node);
    col.addChild(tabRow);

    // 2. Central Visual Stage Host (764 px)
    const stageHost = createUiNode('ColStageHost', colSpec.stageHostWidth, colSpec.stageHostHeight);
    stageHost.setPosition(0, colSpec.stageHostY, 0);
    col.addChild(stageHost);

    // 2A. Encyclopedia Container
    this.encContainer = createUiNode('ColEncStage', 676, 764);

    // Botanical header card (676 x 136)
    const encHdrNode = createPanel('ColEncHeaderCard', 676, 136, new Color(255, 251, 242, 255), ctx.assets.whiteFrame);
    encHdrNode.setPosition(0, 312, 0);
    this.encHeaderBg = encHdrNode.getComponent(Sprite)!;
    applyHealingSprite(
      this.encHeaderBg,
      this.artLoader?.getFrame('col_v2_enc_header') ?? null,
      ctx.assets.whiteFrame,
      new Color(255, 251, 242, 255),
      false
    );

    const fmNode = createUiNode('ColEncFishMark', 38, 26);
    fmNode.setPosition(-252, 34, 0);
    this.encFishMarkSprite = fmNode.addComponent(Sprite);
    this.encFishMarkSprite.type = Sprite.Type.SIMPLE;
    this.encFishMarkSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    applyHealingSprite(
      this.encFishMarkSprite,
      this.artLoader?.getFrame('col_v2_icon_fish_mark') ?? null,
      ctx.assets.whiteFrame,
      HEALING_COLORS.mintPrimary,
      false
    );
    encHdrNode.addChild(fmNode);

    const { node: esNode, label: esLbl } = createLabel('ColEncSummary', '自然鱼类图鉴', {
      fontSize: 20,
      width: 280,
      height: 30,
      hAlign: HorizontalTextAlignment.LEFT,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    esNode.setPosition(-82, 34, 0);
    this.encSummaryLabel = esLbl;
    encHdrNode.addChild(esNode);

    const { node: ecNode, label: ecLbl } = createLabel('ColEncCount', '已发现 0/0', {
      fontSize: 16,
      width: 196,
      height: 26,
      hAlign: HorizontalTextAlignment.RIGHT,
      color: HEALING_COLORS.mintDeep,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    ecNode.setPosition(174, 34, 0);
    this.encCountLabel = ecLbl;
    encHdrNode.addChild(ecNode);

    this.encProgressBar = createHealingProgressBar('ColEncProgress', 540, 14, ctx.assets, this.artLoader);
    this.encProgressBar.root.setPosition(0, -2, 0);
    encHdrNode.addChild(this.encProgressBar.root);

    this.btnEncRegion = createHealingButton(
      'BtnColEncRegion',
      '水域:全部',
      174,
      34,
      'NEUTRAL',
      ctx.assets,
      () => {
        const publicRegions = this.getPublicRegions();
        const totalChoices = publicRegions.length + 1;
        this.encRegionIdx = (this.encRegionIdx + 1) % Math.max(1, totalChoices);
        this.encCursor = undefined;
        if (this.lastState) this.render(this.lastState);
      },
      14,
      this.artLoader
    );
    this.btnEncRegion.node.setPosition(-102, -38, 0);
    encHdrNode.addChild(this.btnEncRegion.node);

    this.btnEncRarity = createHealingButton(
      'BtnColEncRarity',
      '稀有:全部',
      174,
      34,
      'NEUTRAL',
      ctx.assets,
      () => {
        this.encRarityIdx = (this.encRarityIdx + 1) % RARITY_FILTERS.length;
        this.encCursor = undefined;
        if (this.lastState) this.render(this.lastState);
      },
      14,
      this.artLoader
    );
    this.btnEncRarity.node.setPosition(102, -38, 0);
    encHdrNode.addChild(this.btnEncRarity.node);
    this.encContainer.addChild(encHdrNode);

    // 3 columns x 2 rows of botanical specimen cards (218 x 256)
    const encCoords: readonly [number, number][] = [
      [-228, 102],
      [0, 102],
      [228, 102],
      [-228, -166],
      [0, -166],
      [228, -166],
    ];
    for (let i = 0; i < ENC_PAGE_LIMIT; i += 1) {
      const [cx, cy] = encCoords[i];
      const w = createColV2EncCard({
        index: i,
        assets: ctx.assets,
        artLoader: this.artLoader,
        onInspect: (sp) => this.inspectSpecies(sp),
      });
      w.root.setPosition(cx, cy, 0);
      this.encCards.push(w);
      this.encContainer.addChild(w.root);
    }

    const { node: encEmptyNode, label: encEmptyLbl } = createLabel('ColEncEmpty', '当前筛选下暂无公开鱼种', {
      fontSize: 18,
      width: 560,
      height: 40,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.mutedInk,
      overflow: Label.Overflow.SHRINK,
    });
    encEmptyNode.setPosition(0, -32, 0);
    encEmptyNode.active = false;
    this.encEmptyLabel = encEmptyLbl;
    this.encContainer.addChild(encEmptyNode);

    // Bottom golden global-record teaser banner (clicks straight to RECORDS tab)
    this.encRecordBannerNode = createPanel(
      'BtnColEncRecordBanner',
      676,
      58,
      new Color(255, 243, 210, 255),
      ctx.assets.whiteFrame
    );
    this.encRecordBannerNode.setPosition(0, -342, 0);
    this.encRecordBannerBg = this.encRecordBannerNode.getComponent(Sprite)!;
    applyHealingSprite(
      this.encRecordBannerBg,
      this.artLoader?.getFrame('col_v2_trophy_banner') ?? null,
      ctx.assets.whiteFrame,
      new Color(255, 243, 210, 255),
      true
    );
    const banBtn = this.encRecordBannerNode.addComponent(Button);
    banBtn.transition = Button.Transition.SCALE;
    banBtn.zoomScale = 0.98;
    banBtn.target = this.encRecordBannerNode;
    this.encRecordBannerNode.on(Button.EventType.CLICK, () => {
      this.switchTab('RECORDS');
    });

    const tNode = createUiNode('ColEncBannerTrophy', 36, 36);
    tNode.setPosition(-298, 0, 0);
    this.encRecordBannerTrophy = tNode.addComponent(Sprite);
    this.encRecordBannerTrophy.type = Sprite.Type.SIMPLE;
    this.encRecordBannerTrophy.sizeMode = Sprite.SizeMode.CUSTOM;
    applyHealingSprite(
      this.encRecordBannerTrophy,
      this.artLoader?.getFrame('col_v2_icon_trophy') ?? null,
      ctx.assets.whiteFrame,
      HEALING_COLORS.honeyGold,
      false
    );
    this.encRecordBannerNode.addChild(tNode);

    const { node: banLNode, label: banLbl } = createLabel(
      'ColEncRecordBannerLabel',
      '钓鱼纪录手账 · 点击查看历史最重/最轻纪录 ›',
      {
        fontSize: 16,
        width: 560,
        height: 30,
        hAlign: HorizontalTextAlignment.LEFT,
        color: new Color(102, 66, 18, 255),
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      }
    );
    banLNode.setPosition(18, 0, 0);
    this.encRecordBannerLabel = banLbl;
    this.encRecordBannerNode.addChild(banLNode);
    this.encContainer.addChild(this.encRecordBannerNode);
    stageHost.addChild(this.encContainer);

    // 2B. Records Container (journal header + 5 clickable rows)
    this.recContainer = createUiNode('ColRecStage', 676, 764);

    const recHdrNode = createPanel('ColRecHeaderCard', 676, 98, new Color(255, 249, 232, 255), ctx.assets.whiteFrame);
    recHdrNode.setPosition(0, 326, 0);
    this.recHeaderBg = recHdrNode.getComponent(Sprite)!;
    applyHealingSprite(
      this.recHeaderBg,
      this.artLoader?.getFrame('col_v2_rec_header') ?? null,
      ctx.assets.whiteFrame,
      new Color(255, 249, 232, 255),
      false
    );

    const rtNode = createUiNode('ColRecHeaderTrophy', 44, 44);
    rtNode.setPosition(-286, 0, 0);
    this.recTrophySprite = rtNode.addComponent(Sprite);
    this.recTrophySprite.type = Sprite.Type.SIMPLE;
    this.recTrophySprite.sizeMode = Sprite.SizeMode.CUSTOM;
    applyHealingSprite(
      this.recTrophySprite,
      this.artLoader?.getFrame('col_v2_icon_trophy') ?? null,
      ctx.assets.whiteFrame,
      HEALING_COLORS.honeyGold,
      false
    );
    recHdrNode.addChild(rtNode);

    const { node: recSumNode, label: recSumLbl } = createLabel('ColRecSummary', '钓鱼体重纪录手账', {
      fontSize: 16,
      lineHeight: 24,
      width: 560,
      height: 60,
      hAlign: HorizontalTextAlignment.LEFT,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    recSumNode.setPosition(28, 0, 0);
    this.recSummaryLabel = recSumLbl;
    recHdrNode.addChild(recSumNode);
    this.recContainer.addChild(recHdrNode);

    for (let i = 0; i < REC_PAGE_LIMIT; i += 1) {
      const row = createColV2RecordRow({
        index: i,
        assets: ctx.assets,
        artLoader: this.artLoader,
        onSelect: (rec) => {
          // ALWAYS keep the raw opaque scopeKey verbatim for queries!
          this.selectedScopeKey = rec.scopeKey;
          if (this.lastState) this.render(this.lastState);
        },
      });
      row.root.setPosition(0, 206 - i * 118, 0);
      this.recRows.push(row);
      this.recContainer.addChild(row.root);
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
    recEmptyNode.setPosition(0, -10, 0);
    recEmptyNode.active = false;
    this.recEmptyLabel = recEmptyLbl;
    this.recContainer.addChild(recEmptyNode);
    this.recContainer.active = false;
    stageHost.addChild(this.recContainer);

    // 2C. Achievements & Discoveries Container (compatibility preserved)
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

    // 2D. Career Statistics Container (compatibility preserved)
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

    // 3. Bottom Pagination & Record History Row (46 px, explicit deterministic coordinates)
    const { node: pageRow, layout: pr } = createLayoutContainer(
      'ColPageRow',
      colSpec.pageRowWidth,
      colSpec.pageRowHeight,
      'HORIZONTAL',
      8,
      0,
      false
    );
    pr.enabled = false;
    pageRow.setPosition(0, colSpec.pageRowY, 0);
    this.btnFirst = createHealingButton(
      'BtnColFirst',
      '刷新首页',
      colSpec.pageButtonWidths[0],
      colSpec.pageButtonHeight,
      'NEUTRAL',
      ctx.assets,
      () => {
        if (this.activeTab === 'ENCYCLOPEDIA') this.encCursor = undefined;
        else if (this.activeTab === 'RECORDS') this.recCursor = undefined;
        if (this.lastState) this.render(this.lastState);
      },
      16,
      this.artLoader
    );
    this.btnNext = createHealingButton(
      'BtnColNext',
      '下一页',
      colSpec.pageButtonWidths[1],
      colSpec.pageButtonHeight,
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
      colSpec.pageButtonWidths[2],
      colSpec.pageButtonHeight,
      'GOLD',
      ctx.assets,
      () => this.inspectRecordHistory(),
      16,
      this.artLoader
    );
    this.btnFirst.node.setPosition(colSpec.pageButtonX[0], 0, 0);
    this.btnNext.node.setPosition(colSpec.pageButtonX[1], 0, 0);
    this.btnInspectRecHistory.node.setPosition(colSpec.pageButtonX[2], 0, 0);
    pageRow.addChild(this.btnFirst.node);
    pageRow.addChild(this.btnNext.node);
    pageRow.addChild(this.btnInspectRecHistory.node);
    col.addChild(pageRow);

    if (this.artLoader) {
      this.unsubArt = this.artLoader.subscribe(() => {
        if (this.disposed || !this.lastState) return;
        this.render(this.lastState);
      });
    }

    if (typeof this.ctx.router?.subscribe === 'function') {
      this.unsubRouter = this.ctx.router.subscribe((ev) => {
        if (this.disposed) return;
        if (ev.to === 'collection' && this.lastState) {
          this.render(this.lastState);
        }
      });
    }
  }

  private getPublicRegions(): readonly { readonly id: Id; readonly nameKey: Id }[] {
    return this.lastState?.regions ?? [];
  }

  private refreshPublicNameCaches(): void {
    this.publicRegionNameCache.clear();
    for (const r of this.getPublicRegions()) {
      this.publicRegionNameCache.set(r.id, localizeKey(r.nameKey));
    }
    const encRes = this.ctx.controller.queryEncyclopedia({ limit: 50 });
    if (encRes.ok) {
      this.publicSpeciesNameCache.clear();
      for (const sp of encRes.data.items) {
        this.publicSpeciesNameCache.set(sp.id, localizeKey(sp.nameKey));
      }
    }
  }

  private getScopeNameMaps(): RecordScopeNameMaps {
    return {
      publicSpeciesNames: this.publicSpeciesNameCache,
      publicRegionNames: this.publicRegionNameCache,
    };
  }

  private switchTab(tab: SubTab): void {
    if (this.disposed || this.activeTab === tab) return;
    this.activeTab = tab;
    if (this.lastState) this.render(this.lastState);
  }

  private inspectSpecies(sp: SpeciesView): void {
    const rar = RARITY_TOKENS[sp.rarity];
    if (sp.discovered && sp.stats) {
      const colors = sp.stats.colors.map(localizeKey).join('、') || '普通体色';
      const regions = sp.stats.regions.map((id) => this.publicRegionNameCache.get(id) ?? localizeKey(`name.${id}`)).join('、') || '暂无';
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
    const rawKey = this.selectedScopeKey;
    const res = this.ctx.controller.queryRecordHistory({ limit: 10, scopeKey: rawKey });
    if (res.ok === false) {
      this.ctx.dialog.showInfo('纪录历史', formatErrorCode(res.error.code));
      return;
    }
    const body = formatRecordHistoryModalBody(
      rawKey,
      res.data.total,
      res.data.items,
      this.getScopeNameMaps()
    );
    this.ctx.dialog.showInfo('钓鱼纪录刷新历史（recordHistory）', body);
  }

  private countPublicDiscovered(): { discovered: number; publicTotal: number } {
    const allRes = this.ctx.controller.queryEncyclopedia({ limit: 50 });
    if (!allRes.ok) return { discovered: 0, publicTotal: 0 };
    const discovered = allRes.data.items.filter((i) => i.discovered).length;
    return { discovered, publicTotal: allRes.data.total };
  }

  private refreshEncRecordBanner(): void {
    if (typeof this.ctx.controller.queryRecords !== 'function') {
      this.encRecordBannerLabel.string = '钓鱼纪录手账 · 点击查看全部纪录 ›';
      return;
    }
    const rRes = this.ctx.controller.queryRecords({ limit: 5 });
    if (!rRes.ok || rRes.data.items.length === 0) {
      this.encRecordBannerLabel.string = '钓鱼纪录手账 · 捕获鱼获后自动载入史册 ›';
      return;
    }
    const maps = this.getScopeNameMaps();
    const globalRec = rRes.data.items.find((e) => formatRecordScopeInfo(e.scopeKey, maps).kind === 'GLOBAL') ?? rRes.data.items[0];
    const label = formatRecordScopeLabel(globalRec.scopeKey, maps);
    this.encRecordBannerLabel.string = `${label} · 最重 ${globalRec.maxG}g（查看纪录 ›）`;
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
      this.refreshPublicNameCaches();
      applyHealingSprite(
        this.encHeaderBg,
        this.artLoader?.getFrame('col_v2_enc_header') ?? null,
        this.ctx.assets.whiteFrame,
        new Color(255, 251, 242, 255),
        false
      );
      applyHealingSprite(
        this.encFishMarkSprite,
        this.artLoader?.getFrame('col_v2_icon_fish_mark') ?? null,
        this.ctx.assets.whiteFrame,
        HEALING_COLORS.mintPrimary,
        false
      );
      this.encFishMarkSprite.color = Color.WHITE.clone();
      applyHealingSprite(
        this.encRecordBannerBg,
        this.artLoader?.getFrame('col_v2_trophy_banner') ?? null,
        this.ctx.assets.whiteFrame,
        new Color(255, 243, 210, 255),
        true
      );
      applyHealingSprite(
        this.encRecordBannerTrophy,
        this.artLoader?.getFrame('col_v2_icon_trophy') ?? null,
        this.ctx.assets.whiteFrame,
        HEALING_COLORS.honeyGold,
        false
      );
      this.encRecordBannerTrophy.color = Color.WHITE.clone();
      this.encProgressBar.refreshArt(this.artLoader, this.ctx.assets.whiteFrame);

      const publicRegions = this.getPublicRegions();
      if (this.encRegionIdx > publicRegions.length) this.encRegionIdx = 0;
      const selectedRegion = this.encRegionIdx > 0 ? publicRegions[this.encRegionIdx - 1] : null;
      const rarityFilter = RARITY_FILTERS[this.encRarityIdx];

      this.btnEncRegion.setVariant(
        true,
        selectedRegion ? 'MINT' : 'NEUTRAL',
        `水域:${selectedRegion ? localizeKey(selectedRegion.nameKey) : '全部'}`
      );
      this.btnEncRarity.setVariant(
        true,
        rarityFilter ? 'MINT' : 'NEUTRAL',
        `稀有:${rarityFilter ? RARITY_TEXT[rarityFilter] : '全部'}`
      );

      const buildReq = (cursor?: Id) => ({
        limit: ENC_PAGE_LIMIT,
        ...(selectedRegion ? { regionId: selectedRegion.id } : {}),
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
      this.encSummaryLabel.string = '自然鱼类图鉴';
      this.encCountLabel.string = `已发现 ${totals.discovered}/${totals.publicTotal} 公开种`;
      this.encProgressBar.setProgress(pct);

      if (res.ok === false) {
        this.encNextCursor = undefined;
        this.lastEncIds = [];
        this.encEmptyLabel.node.active = true;
        this.encEmptyLabel.string = formatErrorCode(res.error.code);
        for (const c of this.encCards) {
          c.applySpecies(null, 'fish_carp', this.artLoader, this.ctx.assets.whiteFrame);
        }
      } else {
        this.encNextCursor = res.data.nextCursor;
        this.lastEncIds = res.data.items.map((i) => i.id);
        this.encEmptyLabel.node.active = res.data.items.length === 0;
        for (let i = 0; i < ENC_PAGE_LIMIT; i += 1) {
          const sp = res.data.items[i] ?? null;
          const artKey = sp ? resolveSpeciesArtKey(sp.id) : 'fish_carp';
          this.encCards[i].applySpecies(sp, artKey, this.artLoader, this.ctx.assets.whiteFrame);
        }
      }

      this.refreshEncRecordBanner();
      this.btnFirst.setVariant(Boolean(this.encCursor), 'NEUTRAL', '图鉴首页');
      this.btnNext.setVariant(Boolean(this.encNextCursor), 'MINT', this.encNextCursor ? '下一页' : '末页');
      this.btnInspectRecHistory.setVariant(false, 'DISABLED', '仅纪录页可查历史');
      return;
    }

    if (this.activeTab === 'RECORDS') {
      this.refreshPublicNameCaches();
      applyHealingSprite(
        this.recHeaderBg,
        this.artLoader?.getFrame('col_v2_rec_header') ?? null,
        this.ctx.assets.whiteFrame,
        new Color(255, 249, 232, 255),
        false
      );
      applyHealingSprite(
        this.recTrophySprite,
        this.artLoader?.getFrame('col_v2_icon_trophy') ?? null,
        this.ctx.assets.whiteFrame,
        HEALING_COLORS.honeyGold,
        false
      );
      this.recTrophySprite.color = Color.WHITE.clone();

      let res = this.ctx.controller.queryRecords({
        limit: REC_PAGE_LIMIT,
        ...(this.recCursor ? { cursor: this.recCursor } : {}),
      });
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
          r.applyRecord(null, false, this.getScopeNameMaps(), this.artLoader, this.ctx.assets.whiteFrame);
        }
      } else {
        this.recNextCursor = res.data.nextCursor;
        const items = res.data.items;
        if (!this.selectedScopeKey || !items.some((i) => i.scopeKey === this.selectedScopeKey)) {
          this.selectedScopeKey = items[0]?.scopeKey ?? null;
        }
        this.recSummaryLabel.string = `已建立公开纪录总数：${res.data.total} 条\n点击条目选中后，可点击右下查看真实刷新历史`;
        this.recEmptyLabel.node.active = items.length === 0;
        const maps = this.getScopeNameMaps();
        for (let i = 0; i < REC_PAGE_LIMIT; i += 1) {
          const rec = items[i] ?? null;
          const isSel = Boolean(rec && rec.scopeKey === this.selectedScopeKey);
          this.recRows[i].applyRecord(rec, isSel, maps, this.artLoader, this.ctx.assets.whiteFrame);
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
    this.unsubRouter?.();
    this.unsubRouter = null;
  }
}
