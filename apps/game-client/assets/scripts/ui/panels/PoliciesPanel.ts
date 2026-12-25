/**
 * FE-UI-001 / FE-UI-002 B4 Healing Storybook Idle Policies Settings Panel.
 *
 * Strictly bound to `policies()` and full `SET_POLICIES` commands:
 * - Clearly distinguishes LIVE active backend policies from UNSAVED local draft edits.
 * - Toggling known UI rules (`rule.retain.newRecord`, `rule.sell.tiny`) preserves ALL
 *   untouched pre-existing custom `retain`/`sell` rules AND their exact relative order.
 * - B4 hardening: `localCommandInFlight` re-entrancy guard + `syncAfterCommandSettled()`
 *   prevents duplicate `SET_POLICIES` dispatch on rapid double-taps, never fakes success
 *   on rejection, and cleanly resets stale drafts on save identity/generation changes.
 * - Preserves 100% of existing node names and `getSummarySnapshot()` keys.
 */
import { HorizontalTextAlignment, Label, Node, Sprite } from 'cc';
import type { Overflow, Policies } from '@idle-fishing/contracts';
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
  type HealingButtonHandle,
} from './ui-kit/HealingComponents';
import { createB4Card, type B4CardHandle } from './b4/B4Components';
import { B4_COLORS } from './b4/B4LayoutSpec';

const OVERFLOW_ORDER: readonly Overflow[] = ['STOP', 'SELL_NEW', 'SMART_SELL'];
const OVERFLOW_LABELS: Readonly<Record<Overflow, string>> = {
  STOP: '满仓即暂停垂钓',
  SELL_NEW: '满仓后新鱼自动出售',
  SMART_SELL: '智能替换低价未锁鱼',
};
const BATCH_OPTIONS = [1, 5, 10] as const;
const RESERVE_OPTIONS = ['0', '50', '100'] as const;

const RETAIN_RULE_ID = 'rule.retain.newRecord';
const SELL_TINY_RULE_ID = 'rule.sell.tiny';

function clonePolicies(p: Policies): Policies {
  return JSON.parse(JSON.stringify(p)) as Policies;
}

function resolveIdentityKey(s: ShellViewState): string | null {
  if (s.persistence.status !== 'READY') return null;
  const { generation, epoch } = s.persistence.identity;
  return generation && epoch ? `${generation}:${epoch}` : null;
}

export class PoliciesPanel implements GamePanel {
  readonly id = 'policies' as const;
  readonly node: Node;
  private readonly ctx: PanelHostContext;
  private readonly artLoader: HealingArtLoader | null;

  private readonly statusCard: B4CardHandle;
  private readonly policyIconSprite: Sprite;
  private readonly statusStateLabel: Label;
  private readonly statusSummaryLabel: Label;

  private readonly catchCard: B4CardHandle;
  private readonly btnOverflow: HealingButtonHandle;
  private readonly btnRetainFirst: HealingButtonHandle;
  private readonly btnSellTiny: HealingButtonHandle;
  private readonly catchCustomNoteLabel: Label;

  private readonly replenishCard: B4CardHandle;
  private readonly baitIconSprite: Sprite;
  private readonly btnReplenishToggle: HealingButtonHandle;
  private readonly btnBatch: HealingButtonHandle;
  private readonly btnReserve: HealingButtonHandle;
  private readonly btnInsufficient: HealingButtonHandle;

  private readonly btnDiscard: HealingButtonHandle;
  private readonly btnSubmit: HealingButtonHandle;

  private readonly feedbackCard: B4CardHandle;
  private readonly feedbackLabel: Label;

  private draft: Policies | null = null;
  private lastLiveSignature: string | null = null;
  private lastIdentityKey: string | null = null;
  private localCommandInFlight = false;
  private lastState: ShellViewState | null = null;
  private unsubArt: (() => void) | null = null;
  private disposed = false;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.artLoader = ctx.artLoader ?? ctx.assets.artLoader ?? null;
    this.node = createUiNode('PoliciesPanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'PoliciesCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      8,
      4,
      false
    );
    this.node.addChild(col);

    // 1. Live vs Draft Status Banner Card (144 px)
    this.statusCard = createB4Card('PoliciesSummaryCard', 676, 144, ctx.assets, this.artLoader, 'CREAM');
    const iconNode = createUiNode('PolHeaderIcon', 40, 40);
    iconNode.setPosition(-302, 42, 0);
    this.policyIconSprite = iconNode.addComponent(Sprite);
    this.policyIconSprite.type = Sprite.Type.SIMPLE;
    this.policyIconSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    applyHealingSprite(
      this.policyIconSprite,
      this.artLoader?.getFrame('icon_policy') ?? null,
      ctx.assets.whiteFrame,
      HEALING_COLORS.mintDeep,
      false
    );
    this.statusCard.node.addChild(iconNode);

    const { node: stLblNode, label: stLbl } = createLabel('PolDraftStateLabel', '挂机策略设置', {
      fontSize: 18,
      width: 586,
      height: 28,
      hAlign: HorizontalTextAlignment.LEFT,
      color: B4_COLORS.mintInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    stLblNode.setPosition(26, 42, 0);
    this.statusStateLabel = stLbl;
    this.statusCard.node.addChild(stLblNode);

    const { node: sumBodyNode, label: sumBodyLbl } = createLabel('PoliciesSummaryCard_Body', '等待策略数据…', {
      fontSize: 14,
      lineHeight: 22,
      width: 636,
      height: 76,
      hAlign: HorizontalTextAlignment.LEFT,
      color: B4_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    sumBodyLbl.verticalAlign = Label.VerticalAlign.TOP;
    sumBodyNode.setPosition(0, -22, 0);
    this.statusSummaryLabel = sumBodyLbl;
    this.statusCard.node.addChild(sumBodyNode);
    col.addChild(this.statusCard.node);

    // 2. Fish Keep & Overflow Policies Card (252 px)
    this.catchCard = createB4Card('PolCatchCard', 676, 252, ctx.assets, this.artLoader, 'CREAM');
    const { node: cTitleNode } = createLabel('PolCatchTitle', '鱼护满仓处置与捕获规则（仅影响新捕获自动结算）', {
      fontSize: 17,
      width: 640,
      height: 28,
      color: B4_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    cTitleNode.setPosition(0, 98, 0);
    this.catchCard.node.addChild(cTitleNode);

    this.btnOverflow = createHealingButton(
      'BtnPolOverflow',
      '满仓策略：暂停垂钓',
      636,
      46,
      'GOLD',
      ctx.assets,
      () => this.cycleOverflow(),
      16,
      this.artLoader
    );
    this.btnOverflow.node.setPosition(0, 48, 0);
    this.catchCard.node.addChild(this.btnOverflow.node);

    this.btnRetainFirst = createHealingButton(
      'BtnPolRetain',
      '保护新纪录鱼：关',
      310,
      48,
      'MINT',
      ctx.assets,
      () => this.toggleRetainNewRecord(),
      15,
      this.artLoader
    );
    this.btnRetainFirst.node.setPosition(-163, -14, 0);
    this.catchCard.node.addChild(this.btnRetainFirst.node);

    this.btnSellTiny = createHealingButton(
      'BtnPolSell',
      '自动出售微小鱼：关',
      310,
      48,
      'CORAL',
      ctx.assets,
      () => this.toggleSellTiny(),
      15,
      this.artLoader
    );
    this.btnSellTiny.node.setPosition(163, -14, 0);
    this.catchCard.node.addChild(this.btnSellTiny.node);

    const { node: customNoteNode, label: customNoteLbl } = createLabel('PolCatchCustomNote', '', {
      fontSize: 13,
      lineHeight: 20,
      width: 636,
      height: 52,
      color: B4_COLORS.sepiaInk,
      overflow: Label.Overflow.SHRINK,
    });
    customNoteNode.setPosition(0, -82, 0);
    this.catchCustomNoteLabel = customNoteLbl;
    this.catchCard.node.addChild(customNoteNode);
    col.addChild(this.catchCard.node);

    // 3. Auto Bait Replenishment Card (244 px)
    this.replenishCard = createB4Card('PolReplenishCard', 676, 244, ctx.assets, this.artLoader, 'PILL_WELL');
    const bIconNode = createUiNode('PolBaitIcon', 34, 34);
    bIconNode.setPosition(-302, 92, 0);
    this.baitIconSprite = bIconNode.addComponent(Sprite);
    this.baitIconSprite.type = Sprite.Type.SIMPLE;
    this.baitIconSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    applyHealingSprite(
      this.baitIconSprite,
      this.artLoader?.getFrame('icon_bait') ?? null,
      ctx.assets.whiteFrame,
      HEALING_COLORS.honeyGold,
      false
    );
    this.replenishCard.node.addChild(bIconNode);

    const { node: rTitleNode } = createLabel('PolReplenishTitle', '消耗鱼饵自动补充设置（由后端在作钓间隙合法执行）', {
      fontSize: 16,
      width: 586,
      height: 28,
      hAlign: HorizontalTextAlignment.LEFT,
      color: B4_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    rTitleNode.setPosition(24, 92, 0);
    this.replenishCard.node.addChild(rTitleNode);

    this.btnReplenishToggle = createHealingButton(
      'BtnPolReplenish',
      '自动补饵：关',
      310,
      46,
      'MINT',
      ctx.assets,
      () => this.toggleReplenish(),
      15,
      this.artLoader
    );
    this.btnReplenishToggle.node.setPosition(-163, 36, 0);
    this.replenishCard.node.addChild(this.btnReplenishToggle.node);

    this.btnBatch = createHealingButton(
      'BtnPolBatch',
      '每次补货：1 个',
      310,
      46,
      'NEUTRAL',
      ctx.assets,
      () => this.cycleBatch(),
      15,
      this.artLoader
    );
    this.btnBatch.node.setPosition(163, 36, 0);
    this.replenishCard.node.addChild(this.btnBatch.node);

    this.btnReserve = createHealingButton(
      'BtnPolReserve',
      '保留金币：0 金',
      310,
      46,
      'GOLD',
      ctx.assets,
      () => this.cycleReserve(),
      15,
      this.artLoader
    );
    this.btnReserve.node.setPosition(-163, -24, 0);
    this.replenishCard.node.addChild(this.btnReserve.node);

    this.btnInsufficient = createHealingButton(
      'BtnPolInsuff',
      '金币/库存不足：暂停',
      310,
      46,
      'NEUTRAL',
      ctx.assets,
      () => this.toggleInsufficient(),
      14,
      this.artLoader
    );
    this.btnInsufficient.node.setPosition(163, -24, 0);
    this.replenishCard.node.addChild(this.btnInsufficient.node);

    const { node: repHintNode } = createLabel(
      'PolReplenishHint',
      '提示：选择「不足时回退免费饵」可确保持续挂机不中断；补饵均按商店真实单价扣费',
      {
        fontSize: 13,
        width: 636,
        height: 30,
        color: B4_COLORS.sepiaInk,
        overflow: Label.Overflow.SHRINK,
      }
    );
    repHintNode.setPosition(0, -82, 0);
    this.replenishCard.node.addChild(repHintNode);
    col.addChild(this.replenishCard.node);

    // 4. Draft Actions Row (48 px)
    const { node: actRow, layout: ar } = createLayoutContainer('PolRow4', 676, 48, 'HORIZONTAL', 10, 0, false);
    this.btnDiscard = createHealingButton(
      'BtnPolDiscard',
      '撤销未保存草稿',
      240,
      46,
      'NEUTRAL',
      ctx.assets,
      () => this.discardDraft(),
      15,
      this.artLoader
    );
    this.btnSubmit = createHealingButton(
      'BtnPolSubmit',
      '保存并应用策略',
      426,
      46,
      'MINT',
      ctx.assets,
      () => this.submitPolicies(),
      16,
      this.artLoader
    );
    actRow.addChild(this.btnDiscard.node);
    actRow.addChild(this.btnSubmit.node);
    col.addChild(actRow);

    // 5. Feedback Pill Card (116 px)
    this.feedbackCard = createB4Card('PolFeedbackCard', 676, 116, ctx.assets, this.artLoader, 'PILL_HIGHLIGHT');
    const { node: fbNode, label: fbLbl } = createLabel('PolFeedbackBody', '', {
      fontSize: 14,
      lineHeight: 21,
      width: 636,
      height: 86,
      hAlign: HorizontalTextAlignment.CENTER,
      color: B4_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    fbLbl.verticalAlign = Label.VerticalAlign.CENTER;
    this.feedbackLabel = fbLbl;
    this.feedbackCard.node.addChild(fbNode);
    col.addChild(this.feedbackCard.node);

    ar.updateLayout();
    colLayout.updateLayout();

    if (this.artLoader) {
      this.unsubArt = this.artLoader.subscribe(() => {
        if (this.disposed || !this.lastState) return;
        this.render(this.lastState);
      });
    }
  }

  private isBusy(s: ShellViewState): boolean {
    return this.localCommandInFlight || Boolean(s.commandInFlight);
  }

  private ensureDraft(s: ShellViewState): Policies | null {
    const idKey = resolveIdentityKey(s);
    if (idKey !== this.lastIdentityKey) {
      this.lastIdentityKey = idKey;
      this.draft = null;
      this.lastLiveSignature = null;
    }
    if (!s.policies) return null;
    const liveSig = JSON.stringify(s.policies);
    if (!this.draft) {
      this.draft = clonePolicies(s.policies);
      this.lastLiveSignature = liveSig;
    } else if (this.lastLiveSignature !== liveSig && !this.hasUnsavedDraft(s.policies)) {
      this.draft = clonePolicies(s.policies);
      this.lastLiveSignature = liveSig;
    } else {
      this.lastLiveSignature = liveSig;
    }
    return this.draft;
  }

  private hasUnsavedDraft(live: Policies | null): boolean {
    if (!live || !this.draft) return false;
    return JSON.stringify(live) !== JSON.stringify(this.draft);
  }

  private discardDraft(): void {
    const s = this.lastState;
    if (!s?.policies || this.isBusy(s)) return;
    this.draft = clonePolicies(s.policies);
    this.lastLiveSignature = JSON.stringify(s.policies);
    this.render(s);
  }

  private cycleOverflow(): void {
    const s = this.lastState;
    const d = s ? this.ensureDraft(s) : null;
    if (!s || !d || this.isBusy(s)) return;
    const idx = OVERFLOW_ORDER.indexOf(d.overflow);
    this.draft = { ...d, overflow: OVERFLOW_ORDER[(idx + 1) % OVERFLOW_ORDER.length] };
    this.render(s);
  }

  private toggleReplenish(): void {
    const s = this.lastState;
    const d = s ? this.ensureDraft(s) : null;
    if (!s || !d || this.isBusy(s)) return;
    this.draft = { ...d, replenish: { ...d.replenish, enabled: !d.replenish.enabled } };
    this.render(s);
  }

  private cycleBatch(): void {
    const s = this.lastState;
    const d = s ? this.ensureDraft(s) : null;
    if (!s || !d || this.isBusy(s)) return;
    const idx = BATCH_OPTIONS.indexOf(d.replenish.batch as 1 | 5 | 10);
    const next = BATCH_OPTIONS[(idx + 1) % BATCH_OPTIONS.length];
    this.draft = { ...d, replenish: { ...d.replenish, batch: next } };
    this.render(s);
  }

  private cycleReserve(): void {
    const s = this.lastState;
    const d = s ? this.ensureDraft(s) : null;
    if (!s || !d || this.isBusy(s)) return;
    const idx = RESERVE_OPTIONS.indexOf(d.replenish.reserveGold as '0' | '50' | '100');
    const next = RESERVE_OPTIONS[(idx + 1) % RESERVE_OPTIONS.length];
    this.draft = { ...d, replenish: { ...d.replenish, reserveGold: next } };
    this.render(s);
  }

  private toggleInsufficient(): void {
    const s = this.lastState;
    const d = s ? this.ensureDraft(s) : null;
    if (!s || !d || this.isBusy(s)) return;
    this.draft = {
      ...d,
      replenish: { ...d.replenish, onInsufficient: d.replenish.onInsufficient === 'FREE' ? 'STOP' : 'FREE' },
    };
    this.render(s);
  }

  private toggleRetainNewRecord(): void {
    const s = this.lastState;
    const d = s ? this.ensureDraft(s) : null;
    if (!s || !d || this.isBusy(s)) return;
    const exists = d.retain.some((r) => r.id === RETAIN_RULE_ID);
    const nextRetain = exists
      ? d.retain.filter((r) => r.id !== RETAIN_RULE_ID)
      : [...d.retain, { id: RETAIN_RULE_ID, enabled: true, predicate: { type: 'NEW_RECORD' as const } }];
    this.draft = { ...d, retain: nextRetain };
    this.render(s);
  }

  private toggleSellTiny(): void {
    const s = this.lastState;
    const d = s ? this.ensureDraft(s) : null;
    if (!s || !d || this.isBusy(s)) return;
    const exists = d.sell.some((r) => r.id === SELL_TINY_RULE_ID);
    const nextSell = exists
      ? d.sell.filter((r) => r.id !== SELL_TINY_RULE_ID)
      : [...d.sell, { id: SELL_TINY_RULE_ID, enabled: true, predicate: { type: 'GRADE' as const, values: ['TINY' as const] } }];
    this.draft = { ...d, sell: nextSell };
    this.render(s);
  }

  private syncAfterCommandSettled(): void {
    if (this.disposed) return;
    const latest = this.ctx.controller.getState?.() ?? this.lastState;
    if (latest) this.render(latest);
  }

  private submitPolicies(): void {
    const s = this.ctx.controller.getState?.() ?? this.lastState;
    if (!s || !this.draft || !s.canDispatchBusinessCommands || this.isBusy(s)) return;
    const submittedIdentity = resolveIdentityKey(s);
    const payload = clonePolicies(this.draft);
    this.localCommandInFlight = true;
    this.render(s);
    void Promise.resolve(
      this.ctx.controller.dispatchCommand({ type: 'SET_POLICIES', policies: payload })
    )
      .then((res) => {
        if (this.disposed) return;
        const latest = this.ctx.controller.getState?.() ?? this.lastState;
        const latestIdentity = latest ? resolveIdentityKey(latest) : null;
        if (res.ok === true && latest?.policies && latestIdentity === submittedIdentity) {
          this.draft = clonePolicies(latest.policies);
          this.lastLiveSignature = JSON.stringify(latest.policies);
        }
      })
      .finally(() => {
        this.localCommandInFlight = false;
        this.syncAfterCommandSettled();
      });
  }

  render(s: ShellViewState): void {
    this.lastState = s;
    const live = s.policies;
    const d = this.ensureDraft(s);
    const dirty = Boolean(live && this.hasUnsavedDraft(live));
    const busy = this.isBusy(s);

    this.statusCard.refreshArt(this.artLoader, dirty ? 'PILL_HIGHLIGHT' : 'CREAM');
    this.catchCard.refreshArt(this.artLoader);
    this.replenishCard.refreshArt(this.artLoader);
    this.feedbackCard.refreshArt(this.artLoader, dirty ? 'PILL_HIGHLIGHT' : 'PILL_WELL');

    applyHealingSprite(
      this.policyIconSprite,
      this.artLoader?.getFrame('icon_policy') ?? null,
      this.ctx.assets.whiteFrame,
      HEALING_COLORS.mintDeep,
      false
    );
    applyHealingSprite(
      this.baitIconSprite,
      this.artLoader?.getFrame('icon_bait') ?? null,
      this.ctx.assets.whiteFrame,
      HEALING_COLORS.honeyGold,
      false
    );

    if (!live || !d) {
      this.statusStateLabel.string = '同步挂机策略中…';
      this.statusSummaryLabel.string = '等待公开数据';
      this.btnDiscard.setVariant(false, 'NEUTRAL', '草稿无修改');
      this.btnSubmit.setVariant(false, 'NEUTRAL', '等待同步');
      return;
    }

    this.statusStateLabel.string = dirty
      ? '● 草稿已修改（尚未保存，不生效；可撤销或保存）'
      : '✓ 当前显示与后端已生效策略完全一致';
    this.statusStateLabel.color = (dirty ? B4_COLORS.amberInk : B4_COLORS.mintInk).clone();

    const liveRep = live.replenish.enabled
      ? `开启（每批${live.replenish.batch}个 · 留${live.replenish.reserveGold}金 · 不足${live.replenish.onInsufficient === 'FREE' ? '换免费饵' : '暂停'}）`
      : '关闭';
    const draftRep = d.replenish.enabled
      ? `开启（每批${d.replenish.batch}个 · 留${d.replenish.reserveGold}金 · 不足${d.replenish.onInsufficient === 'FREE' ? '换免费饵' : '暂停'}）`
      : '关闭';

    this.statusSummaryLabel.string = [
      `已生效：${OVERFLOW_LABELS[live.overflow]} | 保留 ${live.retain.length} 条 · 自售 ${live.sell.length} 条 | 补饵：${liveRep}`,
      `编辑中：${OVERFLOW_LABELS[d.overflow]} | 保留 ${d.retain.length} 条 · 自售 ${d.sell.length} 条 | 补饵：${draftRep}`,
    ].join('\n');

    const retainOn = d.retain.some((r) => r.id === RETAIN_RULE_ID && r.enabled);
    const sellTinyOn = d.sell.some((r) => r.id === SELL_TINY_RULE_ID && r.enabled);
    const otherRetainCount = d.retain.filter((r) => r.id !== RETAIN_RULE_ID).length;
    const otherSellCount = d.sell.filter((r) => r.id !== SELL_TINY_RULE_ID).length;

    const editable = !busy;
    this.btnOverflow.setVariant(editable, 'GOLD', `满仓时：${OVERFLOW_LABELS[d.overflow]}`);
    this.btnRetainFirst.setVariant(
      editable,
      retainOn ? 'MINT' : 'NEUTRAL',
      `保护新纪录鱼：${retainOn ? '开启' : '关闭'}`
    );
    this.btnSellTiny.setVariant(
      editable,
      sellTinyOn ? 'CORAL' : 'NEUTRAL',
      `自动售微小鱼：${sellTinyOn ? '开启' : '关闭'}`
    );
    this.catchCustomNoteLabel.string =
      otherRetainCount > 0 || otherSellCount > 0
        ? `已保留其余既有规则：保留规则 ${otherRetainCount} 条、自动出售规则 ${otherSellCount} 条（编辑以上开关保留原顺序且不误删）`
        : '说明：自动出售仅作用于新捕获且未受保留规则保护的鱼获，与「鱼护」手动批量出售互不混淆';

    this.btnReplenishToggle.setVariant(
      editable,
      d.replenish.enabled ? 'MINT' : 'NEUTRAL',
      `自动补饵：${d.replenish.enabled ? '开启' : '关闭'}`
    );
    this.btnBatch.setVariant(editable, 'NEUTRAL', `每次补货：${d.replenish.batch} 个`);
    this.btnReserve.setVariant(editable, 'GOLD', `保留底金：${d.replenish.reserveGold} 金`);
    this.btnInsufficient.setVariant(
      editable,
      'NEUTRAL',
      `不足时：${d.replenish.onInsufficient === 'FREE' ? '改用免费基础饵' : '暂停垂钓'}`
    );

    this.btnDiscard.setVariant(dirty && editable, 'NEUTRAL', dirty ? '撤销草稿更改' : '草稿无修改');
    this.btnSubmit.setVariant(
      s.canDispatchBusinessCommands && !busy,
      dirty ? 'MINT' : 'NEUTRAL',
      busy ? '正在保存策略…' : dirty ? '保存并应用策略（SET_POLICIES）' : '保存当前策略'
    );

    if (s.lastCommand && s.lastCommand.commandType === 'SET_POLICIES') {
      if (s.lastCommand.ok) {
        this.feedbackLabel.string = '✓ 挂机策略已保存并同步生效（切换页面或重开存档后保持有效）。';
        this.feedbackLabel.color = B4_COLORS.mintInk.clone();
      } else {
        this.feedbackLabel.string = `⚠ 策略保存未通过：${s.lastCommand.errorCode ? formatErrorCode(s.lastCommand.errorCode) : '提交失败'}（草稿未丢失，可继续调整）`;
        this.feedbackLabel.color = B4_COLORS.dangerInk.clone();
      }
    } else {
      this.feedbackLabel.string = dirty
        ? '您有尚未提交的策略修改；请点击「保存并应用策略」生效，或点击「撤销草稿更改」恢复原样。'
        : '前端仅按官方规则提交策略配置，不额外运行私自定时售鱼或自动补货脚本。';
      this.feedbackLabel.color = (dirty ? B4_COLORS.amberInk : B4_COLORS.sepiaInk).clone();
    }
  }

  getSummarySnapshot(): Record<string, unknown> {
    return {
      livePolicies: this.lastState?.policies ?? null,
      draftPolicies: this.draft,
      hasUnsavedChanges: this.hasUnsavedDraft(this.lastState?.policies ?? null),
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubArt?.();
    this.unsubArt = null;
  }
}
