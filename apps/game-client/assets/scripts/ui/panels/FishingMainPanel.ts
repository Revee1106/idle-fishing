/**
 * FE-UI-002 Phase A V1-Restored Fishing Main Panel (Cocos Creator 3.8.8).
 *
 * Orchestrates the V1 `01-fishing-home.png` composition on the home route while
 * preserving 100% of existing business commands, ReadApi bindings, and UI-R01..04:
 * - UI-R01: Stop button strictly labeled "停止垂钓" (dispatches STOP_FISHING), never "点击暂停".
 * - UI-R02: Catch toast renders strictly confirmed `PublicFish` + `PublicCatchArchive` data.
 * - UI-R03: Strictly distinguishes weight grade from rarity and never leaks internal plans.
 * - GAP-01 deferred: static daytime scenery per region; no fake weather/day-night.
 */
import { Button, HorizontalTextAlignment, Label, Node } from 'cc';
import type { PublicCatchArchive, PublicFish, Rarity } from '@idle-fishing/contracts';
import { formatErrorCode, PAUSE_REASON_TEXT, RUN_STATE_TEXT } from '../../app/ErrorMessages';
import type { ShellViewState } from '../../app/FormalAppController';
import { createLabel, createUiNode, type ButtonHandle } from '../CodeFirstFactory';
import { HEALING_COLORS, localizeKey } from '../GameTheme';
import { PANEL_HEIGHT, PANEL_WIDTH, type GamePanel, type PanelHostContext } from './PanelTypes';
import { FishingSceneStage } from './scene/FishingSceneStage';
import type { HealingArtLoader } from './ui-kit/HealingArtLoader';
import { createHomeV2Card, type HomeV2CardHandle } from './home/HomeV2Components';
import { HomeV2ActionDock } from './home/HomeV2ActionDock';
import { HOME_STAGE_OFFSET_Y, resolveHomeDockButtonState } from './home/HomeV2LayoutSpec';
import { HomeV2ToastView } from './home/HomeV2ToastView';

const STOP_FISHING_CORE_LABEL = '停止垂钓';

export class FishingMainPanel implements GamePanel {
  readonly id = 'home' as const;
  readonly node: Node;
  private readonly ctx: PanelHostContext;
  private readonly artLoader: HealingArtLoader | null;

  private readonly stage: FishingSceneStage;
  private readonly signpostCardHandle: HomeV2CardHandle;
  private readonly signpostBtn: ButtonHandle;
  private readonly toastView: HomeV2ToastView;
  private readonly actionDock: HomeV2ActionDock;

  private lastSummary: Record<string, unknown> = {};
  private baselineFishInitialized = false;
  private lastSeenLatestFishId: string | null = null;
  private unsubArt: (() => void) | null = null;
  private disposed = false;

  constructor(ctx: PanelHostContext) {
    this.ctx = ctx;
    this.artLoader = ctx.artLoader ?? ctx.assets.artLoader ?? null;
    this.node = createUiNode('FishingMainPanel', PANEL_WIDTH, PANEL_HEIGHT);

    // 1. Full-bleed V1 illustrated waterside stage
    this.stage = new FishingSceneStage(720, PANEL_HEIGHT, ctx.assets, this.artLoader);
    this.stage.node.setPosition(0, HOME_STAGE_OFFSET_Y, 0);
    this.node.addChild(this.stage.node);

    // 2. Hanging Wooden Location Signpost directly beneath top-left player pill
    //    (root Button node carries >= 88x88 logical touch area [336x90] clear of HeaderPlayerPill
    //    and HeaderLvCircle, with visual 336x74 wood board aligned at top + lower hit band)
    const signpostNode = createUiNode('BtnLocationSignpost', 336, 90);
    signpostNode.setPosition(-PANEL_WIDTH / 2 + 184, 486, 0);
    const spButton = signpostNode.addComponent(Button);
    spButton.transition = Button.Transition.SCALE;
    spButton.zoomScale = 0.97;
    const spClick = () => {
      if (this.ctx.openWorldMap) {
        this.ctx.openWorldMap('home');
      } else {
        this.ctx.router.navigate('worldmap');
      }
    };
    signpostNode.on(Button.EventType.CLICK, spClick);

    this.signpostCardHandle = createHomeV2Card(
      'LocationSignpostBg',
      336,
      74,
      'home_v2_ui_signpost',
      HEALING_COLORS.woodSignpost,
      ctx.assets,
      this.artLoader,
      false
    );
    this.signpostCardHandle.node.setPosition(0, 8, 0);
    spButton.target = this.signpostCardHandle.node;
    signpostNode.addChild(this.signpostCardHandle.node);

    const { node: spLabelNode, label: spLabel } = createLabel('BtnLocationSignpost_Label', '准备钓位 ▾', {
      fontSize: 21,
      width: 300,
      height: 36,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    spLabelNode.setPosition(0, 0, 0);
    signpostNode.addChild(spLabelNode);
    this.node.addChild(signpostNode);
    this.signpostBtn = { node: signpostNode, label: spLabel, button: spButton, trigger: spClick };

    // 3. Ornate V1 Confirmed Catch Parchment Toast (UI-R02 / UI-R03)
    this.toastView = new HomeV2ToastView(ctx.assets, this.artLoader);
    this.node.addChild(this.toastView.node);

    // 4. Sleek 3-Row Floating Action Dock (anchored right above MainBottomNav)
    this.actionDock = new HomeV2ActionDock(ctx.assets, this.artLoader, {
      onStart: () => {
        if (!this.actionDock.btnStart.button.interactable) return;
        void this.ctx.controller.dispatchCommand({ type: 'START_FISHING' });
      },
      onStop: () => {
        if (!this.actionDock.btnStop.button.interactable) return;
        void this.ctx.controller.dispatchCommand({ type: 'STOP_FISHING' });
      },
      onResume: () => {
        if (!this.actionDock.btnResume.button.interactable) return;
        void this.ctx.controller.dispatchCommand({ type: 'RESUME_FISHING' });
      },
      onRestoreBait: () => {
        if (!this.actionDock.btnRestoreBait.button.interactable) return;
        void this.ctx.controller.dispatchCommand({ type: 'RESTORE_PREFERRED_BAIT' });
      },
      onGoWarehouse: () => this.ctx.router.navigate('warehouse'),
      onGoGear: () => this.ctx.router.navigate('gear'),
    });
    this.node.addChild(this.actionDock.node);

    if (this.artLoader) {
      this.unsubArt = this.artLoader.subscribe(() => {
        if (this.disposed) return;
        this.stage.refreshArt();
        this.signpostCardHandle.refreshArt(this.artLoader);
        this.toastView.refreshArt();
        this.actionDock.refreshArt();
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
        return `静候鱼儿咬钩...${encounterSuffix}`;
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
    let rarity: Rarity | null = null;
    const encRes = this.ctx.controller.queryEncyclopedia({ limit: 50 });
    if (encRes.ok) {
      const sp = encRes.data.items.find((entry) => entry.id === latest.speciesId);
      if (sp) rarity = sp.rarity;
    }
    this.toastView.showConfirmedCatch(latest, archive, rarity);
  }

  render(s: ShellViewState): void {
    const p = s.player;
    const f = s.fishing;
    const inv = s.inventory;

    if (!p || !f || !inv) {
      this.signpostBtn.label.string = `${RUN_STATE_TEXT[s.runState]}`;
      this.actionDock.updateView({
        phaseSentence: '正在准备您的水岸钓位…',
        progress: 0,
        rodName: '-',
        lineName: '-',
        baitText: '-',
        count: 0,
        capacity: 8,
        alertText: s.lastError ? formatErrorCode(s.lastError.code) : '',
        noticeHint: '',
        stopButtonLabel: `垂钓中 · ${STOP_FISHING_CORE_LABEL}`,
        buttons: {
          primaryKind: 'START',
          canStart: false,
          canStop: false,
          canResume: false,
          needsKeepAction: false,
          canRestoreBait: false,
        },
      });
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
    const rodName = localizeKey(rodEntry?.nameKey ?? f.selection.rodId);
    const lineName = localizeKey(lineEntry?.nameKey ?? f.selection.lineId);
    const baitName = localizeKey(baitEntry?.nameKey ?? f.selection.baitId);

    const baitStockVal = inv.baitStock[f.selection.baitId];
    const baitText = baitStockVal !== undefined ? `${baitName}×${baitStockVal}` : baitName;

    // 3. Phase & Progress
    const clampedProgress = Math.max(0, Math.min(1, Number.isFinite(f.progress) ? f.progress : 0));

    // 4. Pause & Full-Warehouse Alert Banner
    const stillBlockedByKeep = Boolean(inv.pending || inv.count >= inv.capacity);
    const alertText =
      f.phase === 'PAUSED' && !stillBlockedByKeep
        ? '鱼护已腾出空位，点击下方「继续垂钓」即可恢复'
        : f.pauseReason
          ? `${PAUSE_REASON_TEXT[f.pauseReason]} — 请前往「鱼护」整理后恢复`
          : inv.pending
            ? `有待处理鱼获：${localizeKey(inv.pending.nameKey)} ${inv.pending.weightG}g，请前往鱼护`
            : inv.count >= inv.capacity
              ? '鱼护已满，可前往鱼护出售或放入水族馆'
              : '';

    // 5. Primary Actions (UI-R01 strictly enforces "停止垂钓")
    const buttons = resolveHomeDockButtonState({
      canCmd: s.canDispatchBusinessCommands,
      phase: f.phase,
      enabled: f.enabled,
      pauseReason: f.pauseReason,
      hasPending: Boolean(inv.pending),
      count: inv.count,
      capacity: inv.capacity,
      baitId: f.selection.baitId,
      preferredBaitId: f.preferredBaitId,
    });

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

    this.actionDock.updateView({
      phaseSentence: this.formatPhaseSentence(f.phase, f.encounterKey),
      progress: clampedProgress,
      rodName,
      lineName,
      baitText,
      count: inv.count,
      capacity: inv.capacity,
      alertText,
      noticeHint: hint,
      stopButtonLabel: `垂钓中 · ${STOP_FISHING_CORE_LABEL}`,
      buttons,
    });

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
      canStart: buttons.canStart,
      canStop: buttons.canStop,
      canResume: buttons.canResume,
      canRestoreBait: buttons.canRestoreBait,
      successes: s.statistics?.counts.successes ?? '0',
    };
  }

  /** Shifts the floating action dock and foreground reeds downward on tall screens so bottom chrome sits flush. */
  setTallScreenBottomShift(shift: number): void {
    const s = Math.max(0, Math.min(200, Math.round(shift)));
    this.actionDock.node.setPosition(0, -396 - s, 0);
    this.stage.setTallBottomShift(s);
  }

  getSummarySnapshot(): Record<string, unknown> {
    return { ...this.lastSummary };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubArt?.();
    this.unsubArt = null;
    this.toastView.dispose();
    this.actionDock.dispose();
    this.stage.dispose();
  }
}
