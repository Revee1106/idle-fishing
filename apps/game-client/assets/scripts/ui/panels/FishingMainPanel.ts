/**
 * FE-UI-001 Illustrated Main Fishing Panel (Checkpoint A Prototype).
 *
 * Replaces the dark FE-002 debug card view with the approved "清新治愈插画风"
 * waterside stage, straw-hat angler, decorative sleepy cat, confirmed catch toast,
 * friendly phase progress dock, and context-aware primary controls.
 *
 * Strict constraints:
 * - UI-R01: Stop button strictly labeled "停止垂钓" (dispatches STOP_FISHING), never "点击暂停".
 * - UI-R02: Catch toast renders strictly confirmed `PublicFish` + `PublicCatchArchive` data;
 *           never fabricates XP/gold or unprojected auto-sold/failed settlement details.
 * - UI-R03: Strictly distinguishes weight grade from rarity and never leaks `PlannedFish`/`FightPlan`.
 * - GAP-01 deferred: static daytime scenery per region; no fake weather/day-night.
 */
import { Button, Color, HorizontalTextAlignment, Label, Node, Sprite, Tween, UIOpacity, Vec3, tween } from 'cc';
import type { PublicCatchArchive, PublicFish } from '@idle-fishing/contracts';
import { formatErrorCode, PAUSE_REASON_TEXT, RUN_STATE_TEXT } from '../../app/ErrorMessages';
import type { ShellViewState } from '../../app/FormalAppController';
import {
  createLabel,
  createLayoutContainer,
  createUiNode,
  type ButtonHandle,
} from '../CodeFirstFactory';
import { GRADE_TOKENS, HEALING_COLORS, RARITY_TOKENS, localizeKey } from '../GameTheme';
import { PANEL_HEIGHT, PANEL_WIDTH, type GamePanel, type PanelHostContext } from './PanelTypes';
import { FishingSceneStage } from './scene/FishingSceneStage';
import { resolveSpeciesArtKey, type HealingArtLoader } from './ui-kit/HealingArtLoader';
import {
  applyHealingSprite,
  createHealingButton,
  createHealingCard,
  createHealingProgressBar,
  playToastPopIn,
  type HealingButtonHandle,
  type HealingCardHandle,
  type HealingProgressHandle,
} from './ui-kit/HealingComponents';

const STAGE_HEIGHT = 1168;
const TOAST_TTL_MS = 3200;

export class FishingMainPanel implements GamePanel {
  readonly id = 'home' as const;
  readonly node: Node;
  private readonly ctx: PanelHostContext;
  private readonly artLoader: HealingArtLoader | null;

  private readonly stage: FishingSceneStage;
  private readonly signpostCardHandle: HealingCardHandle;
  private readonly signpostBtn: ButtonHandle;
  private readonly toastCardHandle: HealingCardHandle;
  private readonly toastNode: Node;
  private readonly toastIcon: Sprite;
  private readonly toastTitle: Label;
  private readonly toastMeta: Label;
  private readonly toastBadge: Label;

  private readonly alertCardHandle: HealingCardHandle;
  private readonly statusCardHandle: HealingCardHandle;
  private readonly loadoutCardHandle: HealingCardHandle;
  private readonly phaseLabel: Label;
  private readonly progressBar: HealingProgressHandle;
  private readonly loadoutLabel: Label;
  private readonly pauseAlertNode: Node;
  private readonly pauseAlertLabel: Label;

  private readonly btnStart: HealingButtonHandle;
  private readonly btnStop: HealingButtonHandle;
  private readonly btnResume: HealingButtonHandle;
  private readonly btnRestoreBait: HealingButtonHandle;
  private readonly btnGoWarehouse: HealingButtonHandle;
  private readonly noticeHintLabel: Label;

  private lastSummary: Record<string, unknown> = {};
  private baselineFishInitialized = false;
  private lastSeenLatestFishId: string | null = null;
  private toastHideTimer: ReturnType<typeof setTimeout> | null = null;
  private unsubArt: (() => void) | null = null;
  private disposed = false;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.artLoader = ctx.artLoader ?? ctx.assets.artLoader ?? null;
    this.node = createUiNode('FishingMainPanel', PANEL_WIDTH, PANEL_HEIGHT);

    // 1. Full-bleed illustrated waterside scene stage (extends cleanly behind top HUD)
    this.stage = new FishingSceneStage(720, STAGE_HEIGHT, ctx.assets, this.artLoader);
    this.stage.node.setPosition(0, 60, 0);
    this.node.addChild(this.stage.node);

    // 2. Top-Left Wooden Location Signpost (root Button node carries NO alpha=0 Sprite so child label always renders)
    const signpostNode = createUiNode('BtnLocationSignpost', 326, 54);
    signpostNode.setPosition(-PANEL_WIDTH / 2 + 174, 474, 0);
    const spButton = signpostNode.addComponent(Button);
    spButton.transition = Button.Transition.SCALE;
    spButton.zoomScale = 0.97;
    spButton.target = signpostNode;
    const spClick = () => this.ctx.router.navigate('gear');
    signpostNode.on(Button.EventType.CLICK, spClick);

    this.signpostCardHandle = createHealingCard(
      'LocationSignpostBg',
      326,
      54,
      ctx.assets,
      this.artLoader,
      'WOOD'
    );
    signpostNode.addChild(this.signpostCardHandle.node);

    const { node: spLabelNode, label: spLabel } = createLabel('BtnLocationSignpost_Label', '准备钓位 ▾', {
      fontSize: 19,
      width: 298,
      height: 34,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    signpostNode.addChild(spLabelNode);
    this.node.addChild(signpostNode);
    this.signpostBtn = { node: signpostNode, label: spLabel, button: spButton, trigger: spClick };

    // 3. Confirmed Catch Toast (UI-R02 / UI-R03: hidden until real new catch arrives)
    this.toastCardHandle = createHealingCard('ConfirmedCatchToast', 470, 108, ctx.assets, this.artLoader, 'CREAM');
    this.toastNode = this.toastCardHandle.node;
    this.toastNode.setPosition(0, 246, 0);
    this.toastNode.active = false;
    this.node.addChild(this.toastNode);

    const tIconNode = createUiNode('ToastFishIcon', 82, 82);
    tIconNode.setPosition(-174, 0, 0);
    this.toastIcon = tIconNode.addComponent(Sprite);
    this.toastIcon.type = Sprite.Type.SIMPLE;
    this.toastIcon.sizeMode = Sprite.SizeMode.CUSTOM;
    this.toastIcon.spriteFrame = ctx.assets.whiteFrame;
    this.toastNode.addChild(tIconNode);

    const { node: tTitleNode, label: tTitle } = createLabel('ToastTitle', '', {
      fontSize: 23,
      width: 240,
      height: 32,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    tTitleNode.setPosition(-2, 18, 0);
    this.toastTitle = tTitle;
    this.toastNode.addChild(tTitleNode);

    const { node: tMetaNode, label: tMeta } = createLabel('ToastMeta', '', {
      fontSize: 18,
      width: 240,
      height: 26,
      color: HEALING_COLORS.mutedInk,
      overflow: Label.Overflow.SHRINK,
    });
    tMetaNode.setPosition(-2, -18, 0);
    this.toastMeta = tMeta;
    this.toastNode.addChild(tMetaNode);

    const { node: tBadgeNode, label: tBadge } = createLabel('ToastBadge', '', {
      fontSize: 18,
      width: 108,
      height: 30,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.honeyGold,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    tBadgeNode.setPosition(168, 0, 0);
    this.toastBadge = tBadge;
    this.toastNode.addChild(tBadgeNode);

    // 4. Lower Floating Action Dock (anchored right above bottom nav)
    const dock = createUiNode('FishingActionDock', PANEL_WIDTH - 20, 316);
    dock.setPosition(0, -356, 0);
    this.node.addChild(dock);

    const { node: dockCol, layout: dockLayout } = createLayoutContainer(
      'FishingDockCol',
      PANEL_WIDTH - 24,
      316,
      'VERTICAL',
      8,
      0,
      false
    );
    dock.addChild(dockCol);

    // 4a. Pause / Full Alert Banner (tappable shortcut directly into Fish Keep recovery)
    this.alertCardHandle = createHealingCard('PauseAlertBanner', 672, 46, ctx.assets, this.artLoader, 'PILL');
    this.pauseAlertNode = this.alertCardHandle.node;
    this.alertCardHandle.bgSprite.color = HEALING_COLORS.coralTint.clone();
    const alertBtn = this.pauseAlertNode.addComponent(Button);
    alertBtn.transition = Button.Transition.SCALE;
    alertBtn.zoomScale = 0.98;
    alertBtn.target = this.pauseAlertNode;
    this.pauseAlertNode.on(Button.EventType.CLICK, () => this.ctx.router.navigate('warehouse'));
    const { node: pAlertNode, label: pAlertLbl } = createLabel('PauseAlertLabel', '', {
      fontSize: 18,
      width: 644,
      height: 34,
      hAlign: HorizontalTextAlignment.CENTER,
      color: new Color(172, 56, 46, 255),
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    this.pauseAlertLabel = pAlertLbl;
    this.pauseAlertNode.addChild(pAlertNode);
    this.pauseAlertNode.active = false;
    dockCol.addChild(this.pauseAlertNode);

    // 4b. Phase Status & Visual Progress Pill
    this.statusCardHandle = createHealingCard('PhaseStatusPill', 672, 68, ctx.assets, this.artLoader, 'PILL');
    const { node: phNode, label: phLbl } = createLabel('PhaseText', '微风正好，准备抛竿吧', {
      fontSize: 21,
      width: 636,
      height: 28,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    phNode.setPosition(0, 14, 0);
    this.phaseLabel = phLbl;
    this.statusCardHandle.node.addChild(phNode);

    this.progressBar = createHealingProgressBar('FishingProgressBar', 580, 16, ctx.assets, this.artLoader);
    this.progressBar.root.setPosition(0, -14, 0);
    this.statusCardHandle.node.addChild(this.progressBar.root);
    dockCol.addChild(this.statusCardHandle.node);

    // 4c. Loadout Strip + Restore Preferred Bait
    this.loadoutCardHandle = createHealingCard('LoadoutStripCard', 672, 48, ctx.assets, this.artLoader, 'PILL');
    const { node: loNode, label: loLbl } = createLabel('LoadoutLabel', '装备加载中…', {
      fontSize: 18,
      width: 640,
      height: 32,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    this.loadoutLabel = loLbl;
    this.loadoutCardHandle.node.addChild(loNode);
    dockCol.addChild(this.loadoutCardHandle.node);

    // 4d. Primary Actions Row (UI-R01: BtnStopFishing strictly labeled "停止垂钓")
    const { node: row1, layout: r1Layout } = createLayoutContainer('FishingRow1', 672, 64, 'HORIZONTAL', 10, 0, false);
    this.btnStart = createHealingButton(
      'BtnStartFishing',
      '开始垂钓',
      214,
      60,
      'MINT',
      ctx.assets,
      () => {
        if (!this.btnStart.button.interactable) return;
        void this.ctx.controller.dispatchCommand({ type: 'START_FISHING' });
      },
      22,
      this.artLoader
    );
    this.btnStop = createHealingButton(
      'BtnStopFishing',
      '停止垂钓',
      214,
      60,
      'CORAL',
      ctx.assets,
      () => {
        if (!this.btnStop.button.interactable) return;
        void this.ctx.controller.dispatchCommand({ type: 'STOP_FISHING' });
      },
      22,
      this.artLoader
    );
    this.btnResume = createHealingButton(
      'BtnResumeFishing',
      '继续垂钓',
      214,
      60,
      'GOLD',
      ctx.assets,
      () => {
        if (!this.btnResume.button.interactable) return;
        void this.ctx.controller.dispatchCommand({ type: 'RESUME_FISHING' });
      },
      22,
      this.artLoader
    );
    row1.addChild(this.btnStart.node);
    row1.addChild(this.btnStop.node);
    row1.addChild(this.btnResume.node);
    dockCol.addChild(row1);

    // 4e. Secondary Quick Row (Restore Bait + Fish Keep)
    const { node: row2, layout: r2Layout } = createLayoutContainer('FishingRow2', 672, 52, 'HORIZONTAL', 10, 0, false);
    this.btnRestoreBait = createHealingButton(
      'BtnRestorePreferredBait',
      '恢复首选鱼饵',
      330,
      48,
      'GOLD',
      ctx.assets,
      () => {
        if (!this.btnRestoreBait.button.interactable) return;
        void this.ctx.controller.dispatchCommand({ type: 'RESTORE_PREFERRED_BAIT' });
      },
      19,
      this.artLoader
    );
    this.btnGoWarehouse = createHealingButton(
      'BtnGoWarehouseAlert',
      '鱼护 (0/8)',
      330,
      48,
      'NEUTRAL',
      ctx.assets,
      () => this.ctx.router.navigate('warehouse'),
      19,
      this.artLoader
    );
    row2.addChild(this.btnRestoreBait.node);
    row2.addChild(this.btnGoWarehouse.node);
    dockCol.addChild(row2);

    // 4f. Gentle Status/Error Hint Line (no raw rev/seq/debug dumps)
    const { node: hintNode, label: hintLbl } = createLabel('NoticeHintLabel', '', {
      fontSize: 17,
      width: 660,
      height: 24,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    this.noticeHintLabel = hintLbl;
    dockCol.addChild(hintNode);

    r1Layout.updateLayout();
    r2Layout.updateLayout();
    dockLayout.updateLayout();

    if (this.artLoader) {
      this.unsubArt = this.artLoader.subscribe(() => {
        if (this.disposed) return;
        this.stage.refreshArt();
        this.signpostCardHandle.refreshArt(this.artLoader);
        this.toastCardHandle.refreshArt(this.artLoader);
        this.alertCardHandle.refreshArt(this.artLoader, HEALING_COLORS.coralTint);
        this.statusCardHandle.refreshArt(this.artLoader);
        this.loadoutCardHandle.refreshArt(this.artLoader);
        this.progressBar.refreshArt(this.artLoader, ctx.assets.whiteFrame);
      });
    }
  }

  private formatPhaseSentence(phase: string, encounterKey?: string): string {
    const encounterSuffix = encounterKey ? ' · 水面有大动静！' : '';
    switch (phase) {
      case 'IDLE':
        return '微风正好，准备抛竿吧';
      case 'CASTING':
        return '扬竿抛线入水中…';
      case 'WAITING':
        return `静候鱼儿咬钩…${encounterSuffix}`;
      case 'FIGHTING':
        return `鱼儿上钩啦！稳住收线中…${encounterSuffix}`;
      case 'SETTLING':
        return '正在收拢渔获…';
      case 'PREPARING':
        return '整理钓组，准备下一竿…';
      case 'PAUSED':
        return '垂钓已暂停';
      default:
        return '准备中…';
    }
  }

  private pollConfirmedCatchToast(): void {
    const res = this.ctx.controller.queryFish({ limit: 1, sort: 'TIME_DESC' });
    if (res.ok === false) return;
    const latest: PublicFish | undefined = res.data.items[0];
    if (!this.baselineFishInitialized) {
      this.baselineFishInitialized = true;
      this.lastSeenLatestFishId = latest?.id ?? null;
      return;
    }
    if (!latest || latest.id === this.lastSeenLatestFishId) return;
    this.lastSeenLatestFishId = latest.id;

    // UI-R02: Only render verified real PublicFish + PublicCatchArchive info
    const archiveRes = this.ctx.controller.queryFishArchive(latest.id);
    const archive: PublicCatchArchive | null = archiveRes.ok ? archiveRes.data : null;
    this.showConfirmedCatchToast(latest, archive);
  }

  private showConfirmedCatchToast(fish: PublicFish, archive: PublicCatchArchive | null): void {
    const artKey = resolveSpeciesArtKey(fish.speciesId);
    const fishFrame = this.artLoader?.getFrame(artKey) ?? null;
    applyHealingSprite(
      this.toastIcon,
      fishFrame,
      this.ctx.assets.whiteFrame,
      fishFrame ? Color.WHITE : HEALING_COLORS.mintPrimary,
      false
    );

    const speciesName = localizeKey(fish.nameKey);
    const gradeLabel = GRADE_TOKENS[fish.grade].label;
    const colorSuffix = fish.colorId && fish.colorId !== 'normal' ? ` · ${localizeKey(fish.colorId)}` : '';
    let rarityPrefix = '';
    const encRes = this.ctx.controller.queryEncyclopedia({ limit: 50 });
    if (encRes.ok) {
      const sp = encRes.data.items.find((entry) => entry.id === fish.speciesId);
      if (sp) {
        const tok = RARITY_TOKENS[sp.rarity];
        rarityPrefix = `${tok.symbol} ${tok.label} · `;
      }
    }
    this.toastTitle.string = `${speciesName}  ${fish.weightG}g`;
    this.toastMeta.string = `${rarityPrefix}${gradeLabel}${colorSuffix} · 已入鱼护`;

    const flags = archive?.flags;
    if (flags?.newRecord) {
      this.toastBadge.string = '★ 新纪录';
      this.toastBadge.color = HEALING_COLORS.honeyGold.clone();
    } else if (flags?.firstSpecies) {
      this.toastBadge.string = '✦ 首次发现';
      this.toastBadge.color = HEALING_COLORS.mintDeep.clone();
    } else if (flags?.firstColor) {
      this.toastBadge.string = '✦ 新体色';
      this.toastBadge.color = HEALING_COLORS.apricotCoral.clone();
    } else {
      this.toastBadge.string = '+1 入护';
      this.toastBadge.color = HEALING_COLORS.mintDeep.clone();
    }

    this.toastNode.active = true;
    playToastPopIn(this.toastNode);

    if (this.toastHideTimer) clearTimeout(this.toastHideTimer);
    this.toastHideTimer = setTimeout(() => {
      this.toastHideTimer = null;
      if (this.disposed) return;
      const op = this.toastNode.getComponent(UIOpacity);
      if (op) {
        tween(op)
          .stop()
          .to(0.25, { opacity: 0 })
          .call(() => {
            if (!this.disposed) this.toastNode.active = false;
          })
          .start();
      } else {
        this.toastNode.active = false;
      }
    }, TOAST_TTL_MS);
  }

  render(s: ShellViewState): void {
    const p = s.player;
    const f = s.fishing;
    const inv = s.inventory;

    if (!p || !f || !inv) {
      this.signpostBtn.label.string = `${RUN_STATE_TEXT[s.runState]}`;
      this.phaseLabel.string = '正在准备您的水岸钓位…';
      this.progressBar.setProgress(0);
      this.loadoutLabel.string = '等待游戏数据同步…';
      this.pauseAlertNode.active = Boolean(s.lastError);
      this.pauseAlertLabel.string = s.lastError ? formatErrorCode(s.lastError.code) : '';
      this.noticeHintLabel.string = '';
      this.btnStart.setVariant(false, 'MINT', '开始垂钓');
      this.btnStop.setVariant(false, 'CORAL', '停止垂钓');
      this.btnResume.setVariant(false, 'GOLD', '继续垂钓');
      this.btnRestoreBait.setVariant(false, 'GOLD', '恢复首选鱼饵');
      return;
    }

    // 1. Update real illustrated scene stage (region + phase)
    this.stage.updateState(f.selection.regionId, f.phase);
    this.pollConfirmedCatchToast();

    // 2. Signpost & Loadout (resolved via ReadApi nameKey; zero hardcoded display names)
    const activeRegion = s.regions.find((r) => r.id === f.selection.regionId);
    const regionLabel = localizeKey(activeRegion?.nameKey ?? f.selection.regionId);
    this.signpostBtn.label.string = `${regionLabel} · ${localizeKey(f.selection.positionId)} ▾`;

    const rodEntry = s.equipmentCatalog.find((e) => e.kind === 'ROD' && e.id === f.selection.rodId);
    const lineEntry = s.equipmentCatalog.find((e) => e.kind === 'LINE' && e.id === f.selection.lineId);
    const baitEntry = s.equipmentCatalog.find((e) => e.kind === 'BAIT' && e.id === f.selection.baitId);
    const prefBaitEntry = s.equipmentCatalog.find((e) => e.kind === 'BAIT' && e.id === f.preferredBaitId);
    const rodName = localizeKey(rodEntry?.nameKey ?? f.selection.rodId);
    const lineName = localizeKey(lineEntry?.nameKey ?? f.selection.lineId);
    const baitName = localizeKey(baitEntry?.nameKey ?? f.selection.baitId);
    const prefBaitName = localizeKey(prefBaitEntry?.nameKey ?? f.preferredBaitId);

    const baitStockVal = inv.baitStock[f.selection.baitId];
    const baitStockText = baitStockVal !== undefined ? `余${baitStockVal}` : '无限/拟饵';
    const fallbackNote =
      f.selection.baitId !== f.preferredBaitId ? `（已切换，原首选:${prefBaitName}）` : '';
    this.loadoutLabel.string = `${rodName} · ${lineName} · ${baitName}(${baitStockText})${fallbackNote}`;

    // 3. Phase & Progress
    this.phaseLabel.string = this.formatPhaseSentence(f.phase, f.encounterKey);
    const clampedProgress = Math.max(0, Math.min(1, Number.isFinite(f.progress) ? f.progress : 0));
    this.progressBar.setProgress(clampedProgress);

    // 4. Pause & Full-Warehouse Alert Banner
    const alertText = f.pauseReason
      ? `${PAUSE_REASON_TEXT[f.pauseReason]} — 请前往「鱼护」整理后恢复`
      : inv.pending
        ? `有待处理鱼获：${localizeKey(inv.pending.nameKey)} ${inv.pending.weightG}g，请前往鱼护`
        : inv.count >= inv.capacity
          ? '鱼护已满，可前往鱼护出售或放入水族馆'
          : '';
    this.pauseAlertNode.active = alertText.length > 0;
    this.pauseAlertLabel.string = alertText;

    // 5. Primary Actions (UI-R01 strictly enforces "停止垂钓")
    const canCmd = s.canDispatchBusinessCommands;
    const canStart = canCmd && f.phase === 'IDLE' && !f.enabled;
    const canStop = canCmd && (f.enabled || f.phase !== 'IDLE');
    const canResume = canCmd && f.phase === 'PAUSED';
    const canRestoreBait = canCmd && f.selection.baitId !== f.preferredBaitId;

    this.btnStart.setVariant(canStart, 'MINT', '开始垂钓');
    this.btnStop.setVariant(canStop, 'CORAL', '停止垂钓');
    this.btnResume.setVariant(canResume, 'GOLD', '继续垂钓');
    this.btnRestoreBait.setVariant(canRestoreBait, 'GOLD', '恢复首选鱼饵');
    const needsKeepAction = Boolean(
      inv.pending ||
        inv.count >= inv.capacity ||
        f.pauseReason === 'WAREHOUSE_FULL' ||
        f.pauseReason === 'PENDING_FISH'
    );
    this.btnGoWarehouse.setVariant(
      true,
      needsKeepAction ? 'CORAL' : 'NEUTRAL',
      needsKeepAction ? `⚠ 前往鱼护 (${inv.count}/${inv.capacity})` : `鱼护 (${inv.count}/${inv.capacity})`
    );

    // 6. Clean Player-Readable Feedback Line (zero raw command seq/rev)
    let hint = '';
    if (s.lastError) {
      hint = formatErrorCode(s.lastError.code);
    } else if (s.lastCommand && !s.lastCommand.ok && s.lastCommand.errorCode) {
      hint = formatErrorCode(s.lastCommand.errorCode);
    } else if (s.notices.length > 0) {
      const latestNotice = s.notices[s.notices.length - 1];
      if (latestNotice.kind === 'BAIT_OVERFLOW') {
        hint = `鱼饵 ${localizeKey(latestNotice.baitId ?? '')} 实发 ${latestNotice.granted}，溢出 ${latestNotice.overflow}`;
      }
    }
    this.noticeHintLabel.string = hint;

    this.lastSummary = {
      level: p.level,
      gold: p.gold,
      phase: f.phase,
      enabled: f.enabled,
      progress: clampedProgress,
      pauseReason: f.pauseReason ?? null,
      encounterKey: f.encounterKey ?? null,
      warehouseCount: inv.count,
      warehouseCapacity: inv.capacity,
      hasPending: Boolean(inv.pending),
      canStart,
      canStop,
      canResume,
      canRestoreBait,
      successes: s.statistics?.counts.successes ?? '0',
    };
  }

  getSummarySnapshot(): Record<string, unknown> {
    return { ...this.lastSummary };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.toastHideTimer) {
      clearTimeout(this.toastHideTimer);
      this.toastHideTimer = null;
    }
    this.unsubArt?.();
    this.unsubArt = null;
    Tween.stopAllByTarget(this.toastNode);
    const op = this.toastNode.getComponent(UIOpacity);
    if (op) Tween.stopAllByTarget(op);
    this.stage.dispose();
  }
}
