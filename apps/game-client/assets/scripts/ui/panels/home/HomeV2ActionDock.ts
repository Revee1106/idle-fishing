/**
 * FE-UI-002 Phase A Sleek V1 Lower Floating Action Dock.
 *
 * Matches UI-001 `01-fishing-home.png` 3-row floating dock:
 *   Row 1: Frosted phase status pill + slim mint progress bar
 *   Row 2: Cream 3-segment loadout pill (`[rod] | [line] | [bait]`, tappable -> `gear`)
 *   Row 3: Context-adaptive left primary CTA pill + stitched cream Fish Keep pill (`鱼护 N/M`)
 *   Contextual floating chip above Row 1 shown ONLY when paused/pending/fallback-bait.
 *
 * Preserves legacy button node names (`BtnStartFishing`, `BtnStopFishing`,
 * `BtnResumeFishing`, `BtnRestorePreferredBait`, `BtnGoWarehouseAlert`) and
 * strictly enforces UI-R01 ("停止垂钓", never "点击暂停").
 */
import { Button, Color, HorizontalTextAlignment, Label, Node, Sprite, Tween, UITransform, Vec3, tween } from 'cc';
import { createLabel, createPanel, createUiNode, type UiAssets } from '../../CodeFirstFactory';
import { HEALING_COLORS } from '../../GameTheme';
import type { HealingArtLoader } from '../ui-kit/HealingArtLoader';
import {
  applyHomeV2Sprite,
  createHomeV2Card,
  createHomeV2PillButton,
  createHomeV2ProgressBar,
  type HomeV2CardHandle,
  type HomeV2PillButtonHandle,
  type HomeV2ProgressHandle,
} from './HomeV2Components';
import type { HomeDockButtonState } from './HomeV2LayoutSpec';

export interface HomeV2DockCallbacks {
  readonly onStart: () => void;
  readonly onStop: () => void;
  readonly onResume: () => void;
  readonly onRestoreBait: () => void;
  readonly onGoWarehouse: () => void;
  readonly onGoGear: () => void;
}

export class HomeV2ActionDock {
  readonly node: Node;
  private readonly assets: UiAssets;
  private readonly artLoader: HealingArtLoader | null;

  private readonly statusCard: HomeV2CardHandle;
  readonly phaseLabel: Label;
  readonly progressBar: HomeV2ProgressHandle;

  private readonly loadoutCard: HomeV2CardHandle;
  private readonly rodIcon: Sprite;
  private readonly lineIcon: Sprite;
  private readonly baitIcon: Sprite;
  private readonly rodLabel: Label;
  private readonly lineLabel: Label;
  private readonly baitLabel: Label;

  readonly btnStart: HomeV2PillButtonHandle;
  readonly btnStop: HomeV2PillButtonHandle;
  readonly btnResume: HomeV2PillButtonHandle;
  readonly btnFullKeep: HomeV2PillButtonHandle;
  readonly btnRestoreBait: HomeV2PillButtonHandle;
  readonly btnGoWarehouse: HomeV2PillButtonHandle;
  private readonly keepBasketIcon: Sprite;

  private readonly alertCard: HomeV2CardHandle;
  readonly pauseAlertNode: Node;
  readonly pauseAlertLabel: Label;
  readonly noticeHintLabel: Label;

  private keepPulsing = false;
  private disposed = false;

  constructor(assets: UiAssets, artLoader: HealingArtLoader | null, callbacks: HomeV2DockCallbacks) {
    this.assets = assets;
    this.artLoader = artLoader;

    // Dock center at y = -396 in FishingMainPanel (bottom edge ~ -508, cleanly above MainBottomNav -524)
    this.node = createUiNode('FishingActionDock', 688, 232);
    this.node.setPosition(0, -396, 0);

    // 1. Contextual Alert Banner & Restore Preferred Bait Chip (floats above Row 1 ONLY when needed)
    this.alertCard = createHomeV2Card(
      'PauseAlertBanner',
      600,
      42,
      'home_v2_ui_loadout_pill',
      HEALING_COLORS.coralTint,
      assets,
      artLoader,
      true
    );
    this.pauseAlertNode = this.alertCard.node;
    this.pauseAlertNode.setPosition(0, 126, 0);
    const alertBtn = this.pauseAlertNode.addComponent(Button);
    alertBtn.transition = Button.Transition.SCALE;
    alertBtn.zoomScale = 0.98;
    alertBtn.target = this.pauseAlertNode;
    this.pauseAlertNode.on(Button.EventType.CLICK, callbacks.onGoWarehouse);
    const { node: pAlertNode, label: pAlertLbl } = createLabel('PauseAlertLabel', '', {
      fontSize: 18,
      width: 564,
      height: 30,
      hAlign: HorizontalTextAlignment.CENTER,
      color: new Color(172, 56, 46, 255),
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    this.pauseAlertLabel = pAlertLbl;
    this.pauseAlertNode.addChild(pAlertNode);
    this.pauseAlertNode.active = false;
    this.node.addChild(this.pauseAlertNode);

    this.btnRestoreBait = createHomeV2PillButton(
      'BtnRestorePreferredBait',
      '换回首选鱼饵',
      216,
      42,
      'GOLD',
      assets,
      callbacks.onRestoreBait,
      18,
      artLoader
    );
    this.btnRestoreBait.node.setPosition(0, 126, 0);
    this.btnRestoreBait.node.active = false;
    this.node.addChild(this.btnRestoreBait.node);

    // 2. Row 1: Frosted Phase Status Pill (`448 x 66`, centered at y = +64)
    this.statusCard = createHomeV2Card(
      'PhaseStatusPill',
      448,
      66,
      'home_v2_ui_progress_pill',
      new Color(250, 252, 251, 220),
      assets,
      artLoader,
      true
    );
    this.statusCard.node.setPosition(0, 64, 0);
    const { node: phNode, label: phLbl } = createLabel('PhaseText', '微风正好，准备抛竿吧', {
      fontSize: 22,
      width: 408,
      height: 28,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    phNode.setPosition(0, 12, 0);
    this.phaseLabel = phLbl;
    this.statusCard.node.addChild(phNode);

    this.progressBar = createHomeV2ProgressBar('FishingProgressBar', 352, 12, assets, artLoader);
    this.progressBar.root.setPosition(0, -14, 0);
    this.statusCard.node.addChild(this.progressBar.root);
    this.node.addChild(this.statusCard.node);

    // 3. Row 2: 3-Segment Cream Loadout Pill (`648 x 54`, centered at y = -2)
    this.loadoutCard = createHomeV2Card(
      'LoadoutStripCard',
      648,
      54,
      'home_v2_ui_loadout_pill',
      HEALING_COLORS.creamPaper,
      assets,
      artLoader,
      true
    );
    this.loadoutCard.node.setPosition(0, -2, 0);
    const loBtn = this.loadoutCard.node.addComponent(Button);
    loBtn.transition = Button.Transition.SCALE;
    loBtn.zoomScale = 0.985;
    loBtn.target = this.loadoutCard.node;
    this.loadoutCard.node.on(Button.EventType.CLICK, callbacks.onGoGear);

    const div1 = createPanel('LoadoutDiv1', 2, 26, new Color(216, 204, 186, 220), assets.whiteFrame);
    div1.setPosition(-108, 0, 0);
    const div2 = createPanel('LoadoutDiv2', 2, 26, new Color(216, 204, 186, 220), assets.whiteFrame);
    div2.setPosition(108, 0, 0);
    this.loadoutCard.node.addChild(div1);
    this.loadoutCard.node.addChild(div2);

    const makeLoadoutSlot = (slotName: string, centerX: number): { icon: Sprite; label: Label } => {
      const icNode = createUiNode(`${slotName}_Icon`, 28, 28);
      icNode.setPosition(centerX - 80, 0, 0);
      const icon = icNode.addComponent(Sprite);
      icon.type = Sprite.Type.SIMPLE;
      icon.sizeMode = Sprite.SizeMode.CUSTOM;
      icon.spriteFrame = assets.whiteFrame;
      this.loadoutCard.node.addChild(icNode);

      const { node: lblNode, label } = createLabel(`${slotName}_Label`, '-', {
        fontSize: 19,
        width: 144,
        height: 30,
        hAlign: HorizontalTextAlignment.LEFT,
        color: HEALING_COLORS.espressoInk,
        overflow: Label.Overflow.SHRINK,
        isBold: false,
      });
      lblNode.setPosition(centerX + 16, 0, 0);
      this.loadoutCard.node.addChild(lblNode);
      return { icon, label };
    };

    const sRod = makeLoadoutSlot('LoadoutRod', -210);
    const sLine = makeLoadoutSlot('LoadoutLine', 0);
    const sBait = makeLoadoutSlot('LoadoutBait', 210);
    this.rodIcon = sRod.icon;
    this.rodLabel = sRod.label;
    this.lineIcon = sLine.icon;
    this.lineLabel = sLine.label;
    this.baitIcon = sBait.icon;
    this.baitLabel = sBait.label;
    this.node.addChild(this.loadoutCard.node);

    // 4. Row 3: Primary CTA Slot (Left `430 x 78`) + Fish Keep Stitched Pill (Right `220 x 78`), y = -76
    const ctaX = -114;
    const ctaY = -76;

    this.btnStart = createHomeV2PillButton(
      'BtnStartFishing',
      '开始垂钓',
      430,
      78,
      'MINT',
      assets,
      callbacks.onStart,
      28,
      artLoader
    );
    this.btnStart.node.setPosition(ctaX, ctaY, 0);
    this.node.addChild(this.btnStart.node);

    // UI-R01: Stop button strictly includes "停止垂钓", never "点击暂停"
    this.btnStop = createHomeV2PillButton(
      'BtnStopFishing',
      '垂钓中 · 停止垂钓',
      430,
      78,
      'MINT',
      assets,
      callbacks.onStop,
      26,
      artLoader
    );
    this.btnStop.node.setPosition(ctaX, ctaY, 0);
    this.node.addChild(this.btnStop.node);

    this.btnResume = createHomeV2PillButton(
      'BtnResumeFishing',
      '继续垂钓',
      430,
      78,
      'GOLD',
      assets,
      callbacks.onResume,
      28,
      artLoader
    );
    this.btnResume.node.setPosition(ctaX, ctaY, 0);
    this.node.addChild(this.btnResume.node);

    this.btnFullKeep = createHomeV2PillButton(
      'BtnFullKeepAction',
      '鱼护已满 · 前往整理',
      430,
      78,
      'CORAL',
      assets,
      callbacks.onGoWarehouse,
      25,
      artLoader
    );
    this.btnFullKeep.node.setPosition(ctaX, ctaY, 0);
    this.node.addChild(this.btnFullKeep.node);

    // Right Fish Keep Pill (`BtnGoWarehouseAlert`)
    this.btnGoWarehouse = createHomeV2PillButton(
      'BtnGoWarehouseAlert',
      '鱼护 0/8',
      220,
      78,
      'KEEP',
      assets,
      callbacks.onGoWarehouse,
      24,
      artLoader
    );
    this.btnGoWarehouse.node.setPosition(221, ctaY, 0);
    this.btnGoWarehouse.label.node.setPosition(20, 0, 0);
    this.btnGoWarehouse.label.node.getComponent(UITransform)?.setContentSize(124, 44);
    const keepIcNode = createUiNode('BtnGoWarehouseAlert_Icon', 38, 38);
    keepIcNode.setPosition(-64, 0, 0);
    this.keepBasketIcon = keepIcNode.addComponent(Sprite);
    this.keepBasketIcon.type = Sprite.Type.SIMPLE;
    this.keepBasketIcon.sizeMode = Sprite.SizeMode.CUSTOM;
    this.keepBasketIcon.spriteFrame = assets.whiteFrame;
    this.btnGoWarehouse.node.addChild(keepIcNode);
    this.node.addChild(this.btnGoWarehouse.node);

    // 5. Gentle Status/Error Hint Line (hidden unless non-empty)
    const { node: hintNode, label: hintLbl } = createLabel('NoticeHintLabel', '', {
      fontSize: 17,
      width: 640,
      height: 22,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    hintNode.setPosition(0, 120, 0);
    hintNode.active = false;
    this.noticeHintLabel = hintLbl;
    this.node.addChild(hintNode);

    this.refreshArt();
  }

  refreshArt(): void {
    if (this.disposed) return;
    this.alertCard.refreshArt(this.artLoader, HEALING_COLORS.coralTint);
    this.statusCard.refreshArt(this.artLoader);
    this.loadoutCard.refreshArt(this.artLoader);
    this.progressBar.refreshArt(this.artLoader);
    this.btnStart.refreshArt(this.artLoader);
    this.btnStop.refreshArt(this.artLoader);
    this.btnResume.refreshArt(this.artLoader);
    this.btnFullKeep.refreshArt(this.artLoader);
    this.btnRestoreBait.refreshArt(this.artLoader);
    this.btnGoWarehouse.refreshArt(this.artLoader);

    applyHomeV2Sprite(
      this.rodIcon,
      this.artLoader?.getFrame('home_v2_icon_rod') ?? null,
      this.assets.whiteFrame,
      HEALING_COLORS.espressoInk,
      false
    );
    applyHomeV2Sprite(
      this.lineIcon,
      this.artLoader?.getFrame('home_v2_icon_line') ?? null,
      this.assets.whiteFrame,
      HEALING_COLORS.espressoInk,
      false
    );
    applyHomeV2Sprite(
      this.baitIcon,
      this.artLoader?.getFrame('home_v2_icon_bait') ?? null,
      this.assets.whiteFrame,
      HEALING_COLORS.espressoInk,
      false
    );
    applyHomeV2Sprite(
      this.keepBasketIcon,
      this.artLoader?.getFrame('home_v2_icon_basket') ?? null,
      this.assets.whiteFrame,
      HEALING_COLORS.espressoInk,
      false
    );
  }

  updateView(params: {
    readonly phaseSentence: string;
    readonly progress: number;
    readonly rodName: string;
    readonly lineName: string;
    readonly baitText: string;
    readonly count: number;
    readonly capacity: number;
    readonly alertText: string;
    readonly noticeHint: string;
    readonly stopButtonLabel: string;
    readonly buttons: HomeDockButtonState;
  }): void {
    this.phaseLabel.string = params.phaseSentence;
    this.progressBar.setProgress(params.progress);

    this.rodLabel.string = params.rodName;
    this.lineLabel.string = params.lineName;
    this.baitLabel.string = params.baitText;

    const b = params.buttons;
    this.btnStart.node.active = b.primaryKind === 'START';
    this.btnStop.node.active = b.primaryKind === 'STOP';
    this.btnResume.node.active = b.primaryKind === 'RESUME';
    this.btnFullKeep.node.active = b.primaryKind === 'FULL_KEEP';

    this.btnStart.setPillStyle(b.canStart, 'MINT', '开始垂钓');
    this.btnStop.setPillStyle(b.canStop, 'MINT', params.stopButtonLabel);
    this.btnResume.setPillStyle(b.canResume, 'GOLD', '继续垂钓');
    this.btnFullKeep.setPillStyle(true, 'CORAL', '鱼护已满 · 前往整理');

    const hasAlert = params.alertText.length > 0;
    this.pauseAlertNode.active = hasAlert;
    this.pauseAlertLabel.string = params.alertText;

    this.btnRestoreBait.node.active = !hasAlert && b.canRestoreBait;
    this.btnRestoreBait.setPillStyle(b.canRestoreBait, 'GOLD', '换回首选鱼饵');

    this.btnGoWarehouse.setPillStyle(
      true,
      b.needsKeepAction ? 'KEEP_FULL' : 'KEEP',
      `鱼护 ${params.count}/${params.capacity}`
    );
    this.setKeepPulse(b.needsKeepAction);

    this.noticeHintLabel.string = params.noticeHint;
    this.noticeHintLabel.node.setPosition(0, hasAlert ? 162 : 120, 0);
    this.noticeHintLabel.node.active = params.noticeHint.length > 0;
  }

  private setKeepPulse(active: boolean): void {
    if (this.keepPulsing === active) return;
    this.keepPulsing = active;
    Tween.stopAllByTarget(this.btnGoWarehouse.node);
    this.btnGoWarehouse.node.setScale(new Vec3(1, 1, 1));
    if (active) {
      tween(this.btnGoWarehouse.node)
        .repeatForever(
          tween()
            .to(0.75, { scale: new Vec3(1.035, 1.035, 1) })
            .to(0.75, { scale: new Vec3(1, 1, 1) })
        )
        .start();
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    Tween.stopAllByTarget(this.btnGoWarehouse.node);
  }
}
