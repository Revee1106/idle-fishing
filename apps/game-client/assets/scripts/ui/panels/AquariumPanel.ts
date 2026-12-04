/**
 * FE-002-G Aquarium Panel.
 *
 * Uses official `tanks()`, `tankCatalog()`, `BUY_TANK`, `UPGRADE_TANK`, `EXPAND_TANK_SLOTS`, and `MOVE_FISH`.
 * Never recalculates tank space formulas on the frontend.
 */
import { Label } from 'cc';
import { formatErrorCode, WATER_TEXT } from '../../app/ErrorMessages';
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

export class AquariumPanel implements GamePanel {
  readonly id = 'aquarium' as const;
  readonly node;
  private readonly ctx: PanelHostContext;

  private readonly ownedBody: Label;
  private readonly catalogBody: Label;
  private readonly btnPrevCatalog: ButtonHandle;
  private readonly btnNextCatalog: ButtonHandle;
  private readonly btnBuyTank: ButtonHandle;
  private readonly btnUpgradeTank: ButtonHandle;
  private readonly btnMoveFirstFishIn: ButtonHandle;

  private selectedCatalogIdx = 0;
  private lastState: ShellViewState | null = null;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.node = createUiNode('AquariumPanel', PANEL_WIDTH, PANEL_HEIGHT);

    const { node: col, layout: colLayout } = createLayoutContainer(
      'AquariumCol',
      PANEL_WIDTH - 16,
      PANEL_HEIGHT - 16,
      'VERTICAL',
      10,
      8,
      false
    );
    this.node.addChild(col);

    const ownedCard = createTextCard('AquariumOwnedCard', 676, 260, '已拥有鱼缸（空间占用来自 ReadApi.tanks）', ctx.assets);
    this.ownedBody = ownedCard.bodyLabel;
    col.addChild(ownedCard.card);

    const { node: row1, layout: r1 } = createLayoutContainer('AqRow1', 676, 48, 'HORIZONTAL', 8, 0, false);
    this.btnPrevCatalog = createButton('BtnPrevTankCat', '上一型号', 162, 44, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.stepCatalog(-1), 16);
    this.btnNextCatalog = createButton('BtnNextTankCat', '下一型号', 162, 44, GAME_THEME.neutralBtn, ctx.assets.whiteFrame, () => this.stepCatalog(1), 16);
    this.btnBuyTank = createButton('BtnBuyTank', '购买选中鱼缸', 162, 44, GAME_THEME.successBtn, ctx.assets.whiteFrame, () => this.buySelectedTank(), 16);
    this.btnUpgradeTank = createButton('BtnUpgradeTank', '升级1号缸', 162, 44, GAME_THEME.warnBtn, ctx.assets.whiteFrame, () => this.upgradeFirstTank(), 16);
    row1.addChild(this.btnPrevCatalog.node);
    row1.addChild(this.btnNextCatalog.node);
    row1.addChild(this.btnBuyTank.node);
    row1.addChild(this.btnUpgradeTank.node);
    col.addChild(row1);

    const { node: row2, layout: r2 } = createLayoutContainer('AqRow2', 676, 48, 'HORIZONTAL', 8, 0, false);
    this.btnMoveFirstFishIn = createButton(
      'BtnMoveWarehouseFishToTank',
      '将仓库首条鱼移入 1 号鱼缸',
      676,
      44,
      GAME_THEME.primaryBtn,
      ctx.assets.whiteFrame,
      () => this.moveWarehouseFishToFirstTank(),
      17
    );
    row2.addChild(this.btnMoveFirstFishIn.node);
    col.addChild(row2);

    const catCard = createTextCard('AquariumCatalogCard', 676, 480, '鱼缸目录与兼容说明（ReadApi.tankCatalog）', ctx.assets);
    this.catalogBody = catCard.bodyLabel;
    col.addChild(catCard.card);

    r1.updateLayout();
    r2.updateLayout();
    colLayout.updateLayout();
  }

  private stepCatalog(delta: number): void {
    const s = this.lastState;
    if (!s || s.tankCatalog.length === 0) return;
    this.selectedCatalogIdx = (this.selectedCatalogIdx + delta + s.tankCatalog.length) % s.tankCatalog.length;
    this.render(s);
  }

  private buySelectedTank(): void {
    const s = this.lastState;
    if (!s || !s.canDispatchBusinessCommands) return;
    const item = s.tankCatalog[this.selectedCatalogIdx];
    if (!item) return;
    const usedSlots = new Set(s.tanks.map((t) => t.slot));
    let slot = 1;
    while (usedSlots.has(slot)) slot += 1;
    void this.ctx.controller.dispatchCommand({ type: 'BUY_TANK', typeId: item.id, slot });
  }

  private upgradeFirstTank(): void {
    const s = this.lastState;
    if (!s || !s.canDispatchBusinessCommands || s.tanks.length === 0) return;
    const target = s.tankCatalog[this.selectedCatalogIdx];
    if (!target) return;
    void this.ctx.controller.dispatchCommand({
      type: 'UPGRADE_TANK',
      tankId: s.tanks[0].id,
      typeId: target.id,
    });
  }

  private moveWarehouseFishToFirstTank(): void {
    const s = this.lastState;
    if (!s || !s.canDispatchBusinessCommands || s.tanks.length === 0) return;
    const page = this.ctx.controller.queryFish({ limit: 1, sort: 'TIME_DESC', owner: { kind: 'WAREHOUSE' } });
    if (!page.ok || page.data.items.length === 0) {
      this.ctx.dialog.showInfo('仓库暂无鱼获', '请先捕获鱼获放入仓库后再移入鱼缸。');
      return;
    }
    void this.ctx.controller.dispatchCommand({
      type: 'MOVE_FISH',
      fishId: page.data.items[0].id,
      destination: { kind: 'TANK', tankId: s.tanks[0].id },
    });
  }

  render(s: ShellViewState): void {
    this.lastState = s;
    if (this.selectedCatalogIdx >= s.tankCatalog.length) {
      this.selectedCatalogIdx = 0;
    }

    const ownedLines: string[] = [];
    if (s.tanks.length === 0) {
      ownedLines.push('尚未拥有鱼缸。请从下方目录购买鱼缸。');
    } else {
      for (const t of s.tanks) {
        ownedLines.push(
          `• 槽位#${t.slot} | ${localizeKey(t.typeId)} (${t.id}) | 空间 ${t.usedSpace}/${t.totalSpace} | 鱼数 ${t.fishCount}`
        );
      }
    }
    ownedLines.push('');
    ownedLines.push('说明：鱼缸空间、水域与承重校验完全由后端裁决，鱼缸不自动产出或繁殖。');
    this.ownedBody.string = ownedLines.join('\n');

    const canCmd = s.canDispatchBusinessCommands;
    const selected = s.tankCatalog[this.selectedCatalogIdx];
    const firstTank = s.tanks[0];
    const canUpgradeFirst = Boolean(
      canCmd && firstTank && selected && selected.upgradeFromIds.includes(firstTank.typeId)
    );

    setButtonVisualState(this.btnPrevCatalog, s.tankCatalog.length > 1, GAME_THEME.neutralBtn);
    setButtonVisualState(this.btnNextCatalog, s.tankCatalog.length > 1, GAME_THEME.neutralBtn);
    setButtonVisualState(
      this.btnBuyTank,
      Boolean(canCmd && selected),
      GAME_THEME.successBtn,
      selected ? `购买(${selected.priceGold}金)` : '购买鱼缸'
    );
    setButtonVisualState(
      this.btnUpgradeTank,
      canUpgradeFirst,
      GAME_THEME.warnBtn,
      canUpgradeFirst && selected ? `升级(${selected.priceGold}金)` : '升级1号缸'
    );
    setButtonVisualState(this.btnMoveFirstFishIn, Boolean(canCmd && firstTank), GAME_THEME.primaryBtn);

    const catLines: string[] = [];
    for (let i = 0; i < s.tankCatalog.length; i += 1) {
      const c = s.tankCatalog[i];
      const mark = i === this.selectedCatalogIdx ? '▶ ' : '  ';
      const upg = c.upgradeFromIds.length > 0 ? `可由[${c.upgradeFromIds.join(',')}]升级` : '基础型';
      catLines.push(
        `${mark}${localizeKey(c.id)} | ${WATER_TEXT[c.waterType]} | 空间 ${c.spaceUnits} | 上限 ${c.maxWeightG}g | ${c.priceGold}金 | ${c.eligible ? '可购' : '锁定'} | ${upg}`
      );
    }
    if (
      s.lastCommand &&
      (s.lastCommand.commandType === 'BUY_TANK' ||
        s.lastCommand.commandType === 'UPGRADE_TANK' ||
        s.lastCommand.commandType === 'MOVE_FISH')
    ) {
      catLines.push('');
      catLines.push(
        s.lastCommand.ok
          ? `最近水族馆操作：${s.lastCommand.commandType} 成功（金币变动 ${s.lastCommand.reply?.goldDelta ?? '0'}）`
          : `最近水族馆操作拒绝：${s.lastCommand.errorCode ? formatErrorCode(s.lastCommand.errorCode) : ''}`
      );
    }
    this.catalogBody.string = catLines.join('\n');
  }

  getSummarySnapshot(): Record<string, unknown> {
    return {
      ownedTankCount: this.lastState?.tanks.length ?? 0,
      catalogCount: this.lastState?.tankCatalog.length ?? 0,
      selectedTypeId: this.lastState?.tankCatalog[this.selectedCatalogIdx]?.id ?? null,
    };
  }
}
