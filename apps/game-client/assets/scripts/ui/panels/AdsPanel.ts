/**
 * FE-UI-001 / FE-UI-002 B4 Healing Storybook Ad Unavailability & Beginner Tips Panel.
 *
 * Strictly bound to `adOptions()` and `adStatus()`:
 * - BE-010 remains PAUSED: all currently unavailable entries stay explicitly disabled
 *   with authentic `ErrorCode` explanations.
 * - Never fabricates ad success, gold, bait, speed boost, offline extension, or reset.
 * - Adds `localCommandInFlight` re-entrancy guard on protocol handoff dispatches.
 * - Preserves 100% of existing node names and `getSummarySnapshot()` keys.
 */
import { HorizontalTextAlignment, Label, Node, Sprite } from 'cc';
import type { AdTarget } from '@idle-fishing/contracts';
import { formatAdTargetLabel, formatErrorCode, RUN_STATE_TEXT } from '../../app/ErrorMessages';
import type { ShellAdOptionItem, ShellViewState } from '../../app/FormalAppController';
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
import type { HealingArtKey, HealingArtLoader } from './ui-kit/HealingArtLoader';
import {
  applyHealingSprite,
  createHealingButton,
  type HealingButtonHandle,
} from './ui-kit/HealingComponents';
import { createB4Card, type B4CardHandle } from './b4/B4Components';
import { B4_COLORS } from './b4/B4LayoutSpec';

interface AdCardSpec {
  readonly kind: AdTarget['kind'];
  readonly btnName: string;
  readonly iconKey: HealingArtKey;
  readonly title: string;
  readonly unavailableText: string;
  readonly availablePrefix: string;
}

const AD_CARDS: readonly AdCardSpec[] = [
  {
    kind: 'SPEED',
    btnName: 'BtnAdSpeed',
    iconKey: 'b4_icon_clock',
    title: '垂钓节奏加速（SPEED）',
    unavailableText: '暂未开放（BE-010 暂停）',
    availablePrefix: '协议交接',
  },
  {
    kind: 'EXTENSION',
    btnName: 'BtnAdExt',
    iconKey: 'b4_icon_postcard',
    title: '离线挂机延长时间（EXTENSION）',
    unavailableText: '暂未开放（BE-010 暂停）',
    availablePrefix: '协议交接',
  },
  {
    kind: 'RESET',
    btnName: 'BtnAdReset',
    iconKey: 'b4_icon_sparkle',
    title: '广告洗点重置属性（RESET）',
    unavailableText: '暂未开放（可去成长页重置）',
    availablePrefix: '协议交接',
  },
  {
    kind: 'GOLD',
    btnName: 'BtnAdGold',
    iconKey: 'b4_icon_coin',
    title: '离线报告金币加成（GOLD）',
    unavailableText: '暂无可领 / 未开放',
    availablePrefix: '金币加成交接',
  },
  {
    kind: 'BAIT',
    btnName: 'BtnAdBait',
    iconKey: 'b4_icon_basket',
    title: '激励鱼饵补给（BAIT）',
    unavailableText: '暂未开放（基础饵永久可用）',
    availablePrefix: '鱼饵补给交接',
  },
];

interface AdRowWidgets {
  readonly card: B4CardHandle;
  readonly iconSprite: Sprite;
  readonly titleLabel: Label;
  readonly detailLabel: Label;
  readonly btn: HealingButtonHandle;
}

export class AdsPanel implements GamePanel {
  readonly id = 'ads' as const;
  readonly node: Node;
  private readonly ctx: PanelHostContext;
  private readonly artLoader: HealingArtLoader | null;

  private readonly heroCard: B4CardHandle;
  private readonly catSprite: Sprite;
  private readonly statusBodyLabel: Label;
  private readonly btnGuideTips: HealingButtonHandle;

  private readonly adRows = new Map<AdTarget['kind'], AdRowWidgets>();
  private readonly feedbackCard: B4CardHandle;
  private readonly listBodyLabel: Label;

  private lastState: ShellViewState | null = null;
  private goldTarget: AdTarget | null = null;
  private baitTarget: AdTarget | null = null;
  private localCommandInFlight = false;
  private unsubArt: (() => void) | null = null;
  private disposed = false;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.artLoader = ctx.artLoader ?? ctx.assets.artLoader ?? null;
    this.node = createUiNode('AdsPanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'AdsCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      8,
      4,
      false
    );
    this.node.addChild(col);

    // 1. Calm Hero Notice Card (170 px)
    this.heroCard = createB4Card('AdStatusCard', 676, 170, ctx.assets, this.artLoader, 'POSTCARD');
    const catNode = createUiNode('AdsHeroCat', 98, 76);
    catNode.setPosition(-262, 16, 0);
    this.catSprite = catNode.addComponent(Sprite);
    this.catSprite.type = Sprite.Type.SIMPLE;
    this.catSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    applyHealingSprite(
      this.catSprite,
      this.artLoader?.getFrame('char_cat_sleep') ?? null,
      ctx.assets.whiteFrame,
      HEALING_COLORS.honeyGold,
      false
    );
    this.heroCard.node.addChild(catNode);

    const { node: heroTitleNode } = createLabel('AdStatusCard_Title', '休闲权益与游戏状态说明（无强制广告）', {
      fontSize: 18,
      width: 492,
      height: 28,
      hAlign: HorizontalTextAlignment.LEFT,
      color: B4_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    heroTitleNode.setPosition(56, 52, 0);
    this.heroCard.node.addChild(heroTitleNode);

    const { node: stBodyNode, label: stBodyLbl } = createLabel('AdStatusCard_Body', '同步运行态与权益状态中…', {
      fontSize: 13,
      lineHeight: 20,
      width: 492,
      height: 70,
      hAlign: HorizontalTextAlignment.LEFT,
      color: B4_COLORS.sepiaInk,
      overflow: Label.Overflow.SHRINK,
    });
    stBodyLbl.verticalAlign = Label.VerticalAlign.TOP;
    stBodyNode.setPosition(56, 2, 0);
    this.statusBodyLabel = stBodyLbl;
    this.heroCard.node.addChild(stBodyNode);

    this.btnGuideTips = createHealingButton(
      'BtnGuideTips',
      '查看新手垂钓小贴士（只读帮助）',
      636,
      36,
      'MINT',
      ctx.assets,
      () => this.showBeginnerTips(),
      14,
      this.artLoader
    );
    this.btnGuideTips.node.setPosition(0, -56, 0);
    this.heroCard.node.addChild(this.btnGuideTips.node);
    col.addChild(this.heroCard.node);

    // 2. Five Authentic Ad Option Cards
    for (const spec of AD_CARDS) {
      const card = createB4Card(`AdCard_${spec.kind}`, 676, 114, ctx.assets, this.artLoader, 'PILL_WELL');
      const iconBox = createUiNode(`AdIcon_${spec.kind}`, 44, 44);
      iconBox.setPosition(-294, 12, 0);
      const sp = iconBox.addComponent(Sprite);
      sp.type = Sprite.Type.SIMPLE;
      sp.sizeMode = Sprite.SizeMode.CUSTOM;
      applyHealingSprite(
        sp,
        this.artLoader?.getFrame(spec.iconKey) ?? null,
        ctx.assets.whiteFrame,
        HEALING_COLORS.mintDeep,
        false
      );
      card.node.addChild(iconBox);

      const { node: tNode, label: tLbl } = createLabel(`AdTitle_${spec.kind}`, spec.title, {
        fontSize: 16,
        width: 344,
        height: 26,
        hAlign: HorizontalTextAlignment.LEFT,
        color: B4_COLORS.espressoInk,
        overflow: Label.Overflow.SHRINK,
        isBold: true,
      });
      tNode.setPosition(-86, 26, 0);
      card.node.addChild(tNode);

      const { node: dNode, label: dLbl } = createLabel(`AdDetail_${spec.kind}`, '', {
        fontSize: 13,
        lineHeight: 19,
        width: 344,
        height: 44,
        hAlign: HorizontalTextAlignment.LEFT,
        color: B4_COLORS.sepiaInk,
        overflow: Label.Overflow.SHRINK,
      });
      dNode.setPosition(-86, -16, 0);
      card.node.addChild(dNode);

      const btn = createHealingButton(
        spec.btnName,
        spec.unavailableText,
        214,
        46,
        'NEUTRAL',
        ctx.assets,
        () => {
          if (spec.kind === 'GOLD') {
            if (this.goldTarget) this.triggerAd(this.goldTarget);
          } else if (spec.kind === 'BAIT') {
            if (this.baitTarget) this.triggerAd(this.baitTarget);
          } else {
            this.triggerAd({ kind: spec.kind });
          }
        },
        13,
        this.artLoader
      );
      btn.node.setPosition(216, 0, 0);
      card.node.addChild(btn.node);

      this.adRows.set(spec.kind, { card, iconSprite: sp, titleLabel: tLbl, detailLabel: dLbl, btn });
      col.addChild(card.node);
    }

    // 3. Footer Key Status & Protocol Note Pill (76 px)
    this.feedbackCard = createB4Card('AdOptionsCard', 676, 76, ctx.assets, this.artLoader, 'PILL_HIGHLIGHT');
    const { node: listBNode, label: listBLbl } = createLabel('AdOptionsCard_Body', '', {
      fontSize: 13,
      lineHeight: 19,
      width: 636,
      height: 56,
      hAlign: HorizontalTextAlignment.CENTER,
      color: B4_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    this.listBodyLabel = listBLbl;
    this.feedbackCard.node.addChild(listBNode);
    col.addChild(this.feedbackCard.node);

    colLayout.updateLayout();

    if (this.artLoader) {
      this.unsubArt = this.artLoader.subscribe(() => {
        if (this.disposed || !this.lastState) return;
        this.render(this.lastState);
      });
    }
  }

  private showBeginnerTips(): void {
    this.ctx.dialog.showInfo(
      '垂钓小贴士（只读引导）',
      [
        '1. 免费基础饵永久可用，即使耗尽付费鱼饵也不会卡死垂钓流程。',
        '2. 鱼护满仓时，可点击主页横幅进入「鱼护」，单条/全选普通未锁鱼获出售、移入鱼缸，或去「商店」扩充容量，清理出空位后点击「继续垂钓」即可恢复挂机。',
        '3. 前往更深水域前，请先在「钓具与钓场」查看实时线长与钓竿准入提示；升级可逐步解锁更多点位。',
        '4. 若有重要鱼获，建议在「鱼护」手动锁定或到「策略」开启保护，避免误售。',
      ].join('\n'),
      '知道了',
      'b4_icon_tips'
    );
  }

  private triggerAd(target: AdTarget): void {
    const s = this.ctx.controller.getState?.() ?? this.lastState;
    if (!s || !s.canDispatchBusinessCommands || this.localCommandInFlight || s.commandInFlight) return;
    this.localCommandInFlight = true;
    this.render(s);
    void Promise.resolve(this.ctx.controller.dispatchCommand({ type: 'BEGIN_AD', target })).finally(() => {
      this.localCommandInFlight = false;
      if (!this.disposed) {
        const latest = this.ctx.controller.getState?.() ?? this.lastState;
        if (latest) this.render(latest);
      }
    });
  }

  private findOption(options: readonly ShellAdOptionItem[], kind: AdTarget['kind']): ShellAdOptionItem | undefined {
    return options.find((o) => o.target.kind === kind);
  }

  render(s: ShellViewState): void {
    this.lastState = s;
    this.heroCard.refreshArt(this.artLoader);
    this.feedbackCard.refreshArt(this.artLoader);
    applyHealingSprite(
      this.catSprite,
      this.artLoader?.getFrame('char_cat_sleep') ?? null,
      this.ctx.assets.whiteFrame,
      HEALING_COLORS.honeyGold,
      false
    );

    const opts = s.adOptions;
    this.goldTarget = this.findOption(opts, 'GOLD')?.target ?? null;
    this.baitTarget = this.findOption(opts, 'BAIT')?.target ?? null;

    const runnableText = s.canDispatchBusinessCommands
      ? '当前可正常作钓，激励广告能力（BE-010）尚未接入'
      : `当前处于 ${RUN_STATE_TEXT[s.runState]}（${s.persistence.status}），业务指令暂不可调度`;

    this.statusBodyLabel.string = [
      `• 广告模块：${s.bindingMode === 'EXPLICIT_DEV_REAL_ENGINE' ? '开发隔离态（仅测协议交接，绝不发奖）' : 'BE-010 暂停 · 本版本所有激励广告保持不可用'}`,
      `• 进行中请求：${s.adStatus ? `${s.adStatus.id} · ${formatAdTargetLabel(s.adStatus.target)} (${s.adStatus.status})` : '无进行中请求'}`,
      `• 运行态说明：${runnableText}`,
    ].join('\n');

    const canCmd = s.canDispatchBusinessCommands && !this.localCommandInFlight && !s.commandInFlight;
    for (const spec of AD_CARDS) {
      const row = this.adRows.get(spec.kind)!;
      const opt = this.findOption(opts, spec.kind);
      const isAvail = Boolean(opt?.available);
      row.card.refreshArt(this.artLoader, isAvail ? 'CREAM' : 'PILL_WELL');
      const iconKey: HealingArtKey = isAvail ? spec.iconKey : 'b4_icon_ad_locked';
      applyHealingSprite(
        row.iconSprite,
        this.artLoader?.getFrame(iconKey) ?? null,
        this.ctx.assets.whiteFrame,
        isAvail ? HEALING_COLORS.mintDeep : HEALING_COLORS.mutedInk,
        false
      );

      const previewStr =
        opt?.rewardPreview !== undefined ? `预览收益：${opt.rewardPreview}` : '无奖励预览';
      if (isAvail) {
        row.detailLabel.string = `✓ 协议通道可测试交接（仅交接，不会在前端伪造发奖） | ${previewStr}`;
        row.detailLabel.color = B4_COLORS.mintInk.clone();
        row.btn.setVariant(canCmd, 'MINT', `${spec.availablePrefix}${opt?.rewardPreview !== undefined ? ` (${opt.rewardPreview})` : ''}`);
      } else {
        const reasonCode = opt?.reason ?? (spec.kind === 'GOLD' ? 'NOT_FOUND' : 'AD_UNAVAILABLE');
        const reasonDesc =
          opt === undefined && spec.kind === 'GOLD'
            ? '当前暂无未领取且未过期的正收益离线报告'
            : formatErrorCode(reasonCode);
        row.detailLabel.string = `• 不可用原因：${reasonDesc}`;
        row.detailLabel.color = B4_COLORS.mutedInk.clone();
        row.btn.setVariant(false, 'DISABLED', spec.unavailableText);
      }
    }

    if (s.lastCommand && s.lastCommand.commandType === 'BEGIN_AD') {
      this.listBodyLabel.string = s.lastCommand.ok
        ? `✓ 最近交接回执：adRequestId=${s.lastCommand.reply?.adRequestId ?? 'none'}（仅协议交接，金币/鱼饵均未变更）`
        : `⚠ 最近广告请求拒绝：${s.lastCommand.errorCode ? formatErrorCode(s.lastCommand.errorCode) : '不可用'}`;
      this.listBodyLabel.color = (s.lastCommand.ok ? B4_COLORS.mintInk : B4_COLORS.dangerInk).clone();
    } else if (opts.length === 0) {
      this.listBodyLabel.string = '当前无可展示广告选项（无强制广告，游戏核心垂钓与收集完全可正常体验）。';
      this.listBodyLabel.color = B4_COLORS.sepiaInk.clone();
    } else {
      this.listBodyLabel.string = '安全承诺：未接入 BE-010 广告发奖服务前，所有未开放通道绝不伪造成功、金币、加速、延时或洗点。';
      this.listBodyLabel.color = B4_COLORS.sepiaInk.clone();
    }
  }

  getSummarySnapshot(): Record<string, unknown> {
    return {
      optionCount: this.lastState?.adOptions.length ?? 0,
      availableKinds: (this.lastState?.adOptions ?? []).filter((o) => o.available).map((o) => o.target.kind),
      adStatus: this.lastState?.adStatus ?? null,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubArt?.();
    this.unsubArt = null;
  }
}
