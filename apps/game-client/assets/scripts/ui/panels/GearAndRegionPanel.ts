/**
 * FE-002-F Gear & Region Panel.
 *
 * Uses official `regions()`, `inventory()`, `equipmentCatalog()`, and `admission(selection)`.
 * - Allows selecting rod/line/bait and region/position
 * - Shows authentic admission status & reasons from backend `read.admission()`
 * - Never auto-substitutes an illegal target; submits CHANGE_SELECTION / CHANGE_REGION / UNLOCK_REGION / RESTORE_PREFERRED_BAIT
 */
import { Label, Node } from 'cc';
import type { Selection } from '@idle-fishing/contracts';
import { formatErrorCode } from '../../app/ErrorMessages';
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

export class GearAndRegionPanel implements GamePanel {
  readonly id = 'gear' as const;
  readonly node: Node;
  private readonly ctx: PanelHostContext;

  private readonly draftBody: Label;
  private readonly catalogBody: Label;
  private readonly btnCycleRod: ButtonHandle;
  private readonly btnCycleLine: ButtonHandle;
  private readonly btnCycleBait: ButtonHandle;
  private readonly btnCycleRegion: ButtonHandle;
  private readonly btnCyclePosition: ButtonHandle;
  private readonly btnApplySelection: ButtonHandle;
  private readonly btnUnlockRegion: ButtonHandle;
  private readonly btnRestoreBait: ButtonHandle;

  private draft: Selection | null = null;
  private lastState: ShellViewState | null = null;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.node = createUiNode('GearAndRegionPanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'GearCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      10,
      8,
      false
    );
    this.node.addChild(col);

    const draftCard = createTextCard('GearDraftCard', 676, 220, '装备与钓位选择（实时后端准入检查）', ctx.assets);
    this.draftBody = draftCard.bodyLabel;
    col.addChild(draftCard.card);

    const { node: row1, layout: r1 } = createLayoutContainer('GearRow1', 676, 50, 'HORIZONTAL', 8, 0, false);
    this.btnCycleRod = createButton('BtnCycleRod', '切换钓竿', 220, 46, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.cycleItem('ROD'), 17);
    this.btnCycleLine = createButton('BtnCycleLine', '切换鱼线', 220, 46, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.cycleItem('LINE'), 17);
    this.btnCycleBait = createButton('BtnCycleBait', '切换鱼饵', 220, 46, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.cycleItem('BAIT'), 17);
    row1.addChild(this.btnCycleRod.node);
    row1.addChild(this.btnCycleLine.node);
    row1.addChild(this.btnCycleBait.node);
    col.addChild(row1);

    const { node: row2, layout: r2 } = createLayoutContainer('GearRow2', 676, 50, 'HORIZONTAL', 8, 0, false);
    this.btnCycleRegion = createButton('BtnCycleRegion', '切换候选地区', 334, 46, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.cycleRegion(), 17);
    this.btnCyclePosition = createButton('BtnCyclePos', '切换候选钓位', 334, 46, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.cyclePosition(), 17);
    row2.addChild(this.btnCycleRegion.node);
    row2.addChild(this.btnCyclePosition.node);
    col.addChild(row2);

    const { node: row3, layout: r3 } = createLayoutContainer('GearRow3', 676, 52, 'HORIZONTAL', 8, 0, false);
    this.btnApplySelection = createButton(
      'BtnApplySelection',
      '确认应用配置',
      220,
      48,
      GAME_THEME.primaryBtn,
      ctx.assets.whiteFrame,
      () => this.applySelection(),
      17
    );
    this.btnUnlockRegion = createButton(
      'BtnUnlockRegion',
      '解锁选中地区',
      220,
      48,
      GAME_THEME.successBtn,
      ctx.assets.whiteFrame,
      () => this.unlockSelectedRegion(),
      17
    );
    this.btnRestoreBait = createButton(
      'BtnGearRestoreBait',
      '恢复首选鱼饵',
      220,
      48,
      GAME_THEME.warnBtn,
      ctx.assets.whiteFrame,
      () => {
        if (!this.btnRestoreBait.button.interactable) return;
        void this.ctx.controller.dispatchCommand({ type: 'RESTORE_PREFERRED_BAIT' });
      },
      17
    );
    row3.addChild(this.btnApplySelection.node);
    row3.addChild(this.btnUnlockRegion.node);
    row3.addChild(this.btnRestoreBait.node);
    col.addChild(row3);

    const catalogCard = createTextCard('GearCatalogCard', 676, 480, '已拥有装备与公开地区目录', ctx.assets);
    this.catalogBody = catalogCard.bodyLabel;
    col.addChild(catalogCard.card);

    r1.updateLayout();
    r2.updateLayout();
    r3.updateLayout();
    colLayout.updateLayout();
  }

  private ensureDraft(s: ShellViewState): Selection | null {
    if (!s.fishing) return null;
    if (!this.draft) {
      this.draft = { ...s.fishing.selection };
    }
    return this.draft;
  }

  private cycleItem(kind: 'ROD' | 'LINE' | 'BAIT'): void {
    const s = this.lastState;
    if (!s || !s.inventory) return;
    const draft = this.ensureDraft(s);
    if (!draft) return;

    const list =
      kind === 'ROD'
        ? [...s.inventory.rods]
        : kind === 'LINE'
          ? [...s.inventory.lines]
          : s.equipmentCatalog.filter((e) => e.kind === 'BAIT').map((e) => e.id);
    if (list.length === 0) return;

    const cur = kind === 'ROD' ? draft.rodId : kind === 'LINE' ? draft.lineId : draft.baitId;
    const idx = list.indexOf(cur);
    const next = list[(idx + 1) % list.length];
    this.draft = {
      ...draft,
      ...(kind === 'ROD' ? { rodId: next } : kind === 'LINE' ? { lineId: next } : { baitId: next }),
    };
    this.render(s);
  }

  private cycleRegion(): void {
    const s = this.lastState;
    if (!s || s.regions.length === 0) return;
    const draft = this.ensureDraft(s);
    if (!draft) return;
    const idx = s.regions.findIndex((r) => r.id === draft.regionId);
    const nextRegion = s.regions[(idx + 1) % s.regions.length];
    const nextPos = nextRegion.positions[0]?.id ?? draft.positionId;
    this.draft = { ...draft, regionId: nextRegion.id, positionId: nextPos };
    this.render(s);
  }

  private cyclePosition(): void {
    const s = this.lastState;
    if (!s) return;
    const draft = this.ensureDraft(s);
    if (!draft) return;
    const region = s.regions.find((r) => r.id === draft.regionId);
    if (!region || region.positions.length === 0) return;
    const idx = region.positions.findIndex((p) => p.id === draft.positionId);
    const nextPos = region.positions[(idx + 1) % region.positions.length];
    this.draft = { ...draft, positionId: nextPos.id };
    this.render(s);
  }

  private applySelection(): void {
    const s = this.lastState;
    if (!s || !s.fishing || !this.draft || !s.canDispatchBusinessCommands) return;
    const selection: Selection = { ...this.draft };
    if (selection.regionId !== s.fishing.selection.regionId) {
      void this.ctx.controller.dispatchCommand({
        type: 'CHANGE_REGION',
        regionId: selection.regionId,
        selection,
      });
    } else {
      void this.ctx.controller.dispatchCommand({
        type: 'CHANGE_SELECTION',
        selection,
      });
    }
  }

  private unlockSelectedRegion(): void {
    const s = this.lastState;
    if (!s || !this.draft || !s.canDispatchBusinessCommands) return;
    void this.ctx.controller.dispatchCommand({
      type: 'UNLOCK_REGION',
      regionId: this.draft.regionId,
    });
  }

  render(s: ShellViewState): void {
    this.lastState = s;
    const draft = this.ensureDraft(s);
    if (!s.fishing || !s.inventory || !draft) {
      this.draftBody.string = '尚未加载装备与地区数据。';
      this.catalogBody.string = '';
      return;
    }

    const adm = this.ctx.controller.queryAdmission(draft);
    const selectedRegion = s.regions.find((r) => r.id === draft.regionId);
    const reasonsText =
      adm.reasons.length > 0
        ? adm.reasons.map((r) => `${r}（${formatErrorCode(r)}）`).join('；')
        : '准入通过（无阻断）';

    this.draftBody.string = [
      `生效配置：${localizeKey(s.fishing.selection.regionId)} / ${localizeKey(s.fishing.selection.positionId)} | ${localizeKey(s.fishing.selection.rodId)} + ${localizeKey(s.fishing.selection.lineId)} + ${localizeKey(s.fishing.selection.baitId)}`,
      `当前草稿：${localizeKey(draft.regionId)} / ${localizeKey(draft.positionId)} | ${localizeKey(draft.rodId)} + ${localizeKey(draft.lineId)} + ${localizeKey(draft.baitId)}`,
      `准入结果：${adm.allowed ? '✅ 允许' : '❌ 拒绝'} | 需线长 ${adm.requiredLineM.toFixed(1)}m / 有效线长 ${adm.effectiveLineM.toFixed(1)}m`,
      `准入说明：${reasonsText}`,
    ].join('\n');

    const canCmd = s.canDispatchBusinessCommands;
    setButtonVisualState(this.btnApplySelection, canCmd, GAME_THEME.primaryBtn, adm.allowed ? '应用配置' : '提交配置（校验拒绝）');
    const canUnlock = Boolean(canCmd && selectedRegion && !selectedRegion.unlocked);
    setButtonVisualState(
      this.btnUnlockRegion,
      canUnlock,
      GAME_THEME.successBtn,
      selectedRegion && !selectedRegion.unlocked ? `解锁地区（${selectedRegion.cost}金）` : '地区已解锁'
    );
    const canRestore = canCmd && s.fishing.selection.baitId !== s.fishing.preferredBaitId;
    setButtonVisualState(this.btnRestoreBait, canRestore, GAME_THEME.warnBtn, '恢复首选鱼饵');

    const lines: string[] = ['【公开地区与钓位】'];
    for (const r of s.regions) {
      const posList = r.positions
        .map((p) => `${localizeKey(p.id)}(${p.distanceM}m/${p.depthM}m ${p.admitted ? '可钓' : p.reasons.join(',')})`)
        .join('；');
      lines.push(
        `• ${localizeKey(r.nameKey)} [${r.unlocked ? '已解锁' : r.eligible ? `可解锁 ${r.cost}金` : `未满足条件 ${r.cost}金`}]：${posList}`
      );
    }
    lines.push('', '【公开装备目录（隐藏未获特殊竿不展示）】');
    for (const eq of s.equipmentCatalog) {
      const ownTag = eq.kind === 'BAIT' && eq.baitKind === 'FREE' ? '免费' : eq.kind === 'BAIT' && eq.baitKind === 'CONSUMABLE' ? `库存 ${eq.stock ?? '0'}` : eq.owned ? '已拥有' : '未拥有';
      const spec =
        eq.kind === 'ROD'
          ? `抛投${eq.maxCastM}m/水深${eq.maxDepthM}m/承重${eq.capacityN}N`
          : eq.kind === 'LINE'
            ? `线长${eq.lengthM}m/承重${eq.capacityN}N`
            : `诱鱼${eq.attraction ?? 1}`;
      lines.push(`• [${eq.kind}] ${localizeKey(eq.nameKey)} (${ownTag}) ${spec}`);
    }
    this.catalogBody.string = lines.join('\n');
  }

  getSummarySnapshot(): Record<string, unknown> {
    return {
      draft: this.draft ? { ...this.draft } : null,
      visibleRegions: this.lastState?.regions.map((r) => r.id) ?? [],
      equipmentCount: this.lastState?.equipmentCatalog.length ?? 0,
    };
  }
}
