/**
 * FE-001 Code-First Minimal Formal Shell View (Cocos Creator 3.8.8).
 *
 * Pure presentation layer over FormalAppController, ShellRouter, and ViewportSafeArea:
 * - Zero direct save-slot access, zero business rule calculation, zero copied contract types.
 * - Renders status banner, route navigation, formal command buttons, BAIT_REWARD_OVERFLOW notices,
 *   offline report overflow summary, controlled corrupt-marker preview/confirm, and DELETED startNewGame gate.
 */
import { Color, Label, Node, UITransform, Vec3, view } from 'cc';
import type { FormalAppController, ShellViewState } from '../app/FormalAppController';
import type { ShellPageId, ShellRouter, UnsubscribeFn } from '../app/ShellNavigation';
import {
  computeViewportSafeAreaLayout,
  type SafeAreaInsets,
  type ViewportSafeAreaLayout,
} from '../app/ViewportSafeArea';
import {
  createButton,
  createLabel,
  createLayoutContainer,
  createPanel,
  createUiNode,
  SPIKE_PALETTE,
  type ButtonHandle,
  type UiAssets,
} from './CodeFirstFactory';

export interface FormalShellViewSnapshot {
  readonly route: ShellPageId | null;
  readonly layout: ViewportSafeAreaLayout;
  readonly headerText: string;
  readonly statusText: string;
  readonly detailText: string;
  readonly noticeText: string;
  readonly startFishingEnabled: boolean;
  readonly confirmCorruptEnabled: boolean;
  readonly startNewGameEnabled: boolean;
  readonly destroyed: boolean;
}

export class FormalShellView {
  readonly node: Node;
  private readonly controller: FormalAppController;
  private readonly router: ShellRouter;
  private readonly headerLabel: Label;
  private readonly statusLabel: Label;
  private readonly detailLabel: Label;
  private readonly noticeLabel: Label;
  private readonly btnStartFishing: ButtonHandle;
  private readonly btnConfirmCorrupt: ButtonHandle;
  private readonly btnStartNewGame: ButtonHandle;
  private readonly btnReports: ButtonHandle;
  private readonly unsubscribers: UnsubscribeFn[] = [];
  private layout: ViewportSafeAreaLayout;
  private destroyed = false;

  constructor(
    assets: UiAssets,
    controller: FormalAppController,
    router: ShellRouter,
    initialViewport = { visibleWidth: 390, visibleHeight: 844 },
    initialSafeArea?: Partial<SafeAreaInsets>
  ) {
    this.controller = controller;
    this.router = router;
    this.layout = computeViewportSafeAreaLayout(initialViewport, initialSafeArea, 720, 1280);

    this.node = createUiNode('FormalShellViewRoot', this.layout.designWidth, this.layout.designHeight);
    const bg = createPanel(
      'FormalShellBg',
      this.layout.designWidth,
      this.layout.designHeight,
      SPIKE_PALETTE.bg,
      assets.whiteFrame
    );
    this.node.addChild(bg);

    const { node: col } = createLayoutContainer('FormalShellColumn', 680, 1180, 'VERTICAL', 12, 16, false);
    this.node.addChild(col);

    // 1. Header Banner (always kept inside safe area)
    const headerCard = createPanel('FormalHeaderCard', 680, 108, SPIKE_PALETTE.card, assets.whiteFrame);
    const { node: hCol } = createLayoutContainer('FormalHeaderCol', 648, 92, 'VERTICAL', 4, 8, false);
    const { node: hNode, label: hLabel } = createLabel('FormalHeaderTitle', 'FE-001 Formal Application Shell', {
      fontSize: 22,
      width: 640,
      height: 32,
      color: SPIKE_PALETTE.accent,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    const { node: sNode, label: sLabel } = createLabel('FormalStatusLine', 'INITIALIZING | rev=0', {
      fontSize: 17,
      width: 640,
      height: 28,
      color: SPIKE_PALETTE.warn,
      overflow: Label.Overflow.SHRINK,
    });
    this.headerLabel = hLabel;
    this.statusLabel = sLabel;
    hCol.addChild(hNode);
    hCol.addChild(sNode);
    headerCard.addChild(hCol);
    col.addChild(headerCard);

    // 2. Action Toolbar Row 1 (Formal command + Reports)
    const { node: row1 } = createLayoutContainer('FormalActionRow1', 680, 56, 'HORIZONTAL', 12, 0, false);
    this.btnStartFishing = createButton(
      'BtnFormalStartFishing',
      'Start Fishing (CMD)',
      334,
      54,
      SPIKE_PALETTE.accentDark,
      assets.whiteFrame,
      () => {
        void this.controller.dispatchCommand({ type: 'START_FISHING' });
      },
      19
    );
    this.btnReports = createButton(
      'BtnFormalReports',
      'Offline Reports',
      334,
      54,
      new Color(30, 120, 96, 255),
      assets.whiteFrame,
      () => {
        this.router.navigate('reports');
      },
      19
    );
    row1.addChild(this.btnStartFishing.node);
    row1.addChild(this.btnReports.node);
    col.addChild(row1);

    // 3. Action Toolbar Row 2 (Corrupt-marker confirmation + DELETED startNewGame)
    const { node: row2 } = createLayoutContainer('FormalActionRow2', 680, 56, 'HORIZONTAL', 12, 0, false);
    this.btnConfirmCorrupt = createButton(
      'BtnFormalConfirmCorrupt',
      'Confirm Corrupt Marker',
      334,
      54,
      new Color(180, 108, 34, 255),
      assets.whiteFrame,
      () => {
        void this.controller.confirmCorruptMarkerRecovery();
      },
      18
    );
    this.btnStartNewGame = createButton(
      'BtnFormalStartNewGame',
      'Start New Game (DELETED)',
      334,
      54,
      new Color(96, 74, 158, 255),
      assets.whiteFrame,
      () => {
        void this.controller.startNewGame();
      },
      18
    );
    row2.addChild(this.btnConfirmCorrupt.node);
    row2.addChild(this.btnStartNewGame.node);
    col.addChild(row2);

    // 4. Projection & Recovery Detail Card
    const detailCard = createPanel('FormalDetailCard', 680, 360, SPIKE_PALETTE.card, assets.whiteFrame);
    const { node: dNode, label: dLabel } = createLabel('FormalDetailText', 'Waiting for projection...', {
      fontSize: 17,
      lineHeight: 25,
      width: 644,
      height: 332,
      color: SPIKE_PALETTE.text,
      overflow: Label.Overflow.SHRINK,
    });
    dLabel.verticalAlign = Label.VerticalAlign.TOP;
    this.detailLabel = dLabel;
    detailCard.addChild(dNode);
    col.addChild(detailCard);

    // 5. Notice & Overflow Banner Card
    const noticeCard = createPanel('FormalNoticeCard', 680, 260, SPIKE_PALETTE.card, assets.whiteFrame);
    const { node: nNode, label: nLabel } = createLabel('FormalNoticeText', 'Notices: none', {
      fontSize: 16,
      lineHeight: 24,
      width: 644,
      height: 232,
      color: SPIKE_PALETTE.muted,
      overflow: Label.Overflow.SHRINK,
    });
    nLabel.verticalAlign = Label.VerticalAlign.TOP;
    this.noticeLabel = nLabel;
    noticeCard.addChild(nNode);
    col.addChild(noticeCard);

    // Register minimal pages on router
    const pageIds: ShellPageId[] = ['boot', 'home', 'recovery', 'deleted', 'reports'];
    for (const id of pageIds) {
      if (!this.router.hasPage(id)) {
        this.router.register({
          id,
          onEnter: () => this.render(this.controller.getState()),
          onReenter: () => this.render(this.controller.getState()),
        });
      }
    }

    this.unsubscribers.push(
      this.controller.subscribe((s) => {
        if (this.destroyed) return;
        if (this.router.getCurrentId() !== 'reports' && this.router.getCurrentId() !== s.recommendedRoute) {
          this.router.replace(s.recommendedRoute);
        }
        this.render(s);
      })
    );
    this.unsubscribers.push(
      this.router.subscribe(() => {
        if (this.destroyed) return;
        this.render(this.controller.getState());
      })
    );

    this.router.navigate(this.controller.getState().recommendedRoute);
    this.applyViewport(initialViewport, initialSafeArea);
    this.render(this.controller.getState());
  }

  applyViewport(
    metrics: { visibleWidth: number; visibleHeight: number },
    safeArea?: Partial<SafeAreaInsets>
  ): ViewportSafeAreaLayout {
    this.layout = computeViewportSafeAreaLayout(metrics, safeArea, 720, 1280);
    const vis = view.getVisibleSize();
    const canvasW = Math.max(1, vis.width || 720);
    const canvasH = Math.max(1, vis.height || 1280);
    // Fit the 720x1220 Code-First root inside Cocos visible canvas minus safe-area margin
    const fitScale = Math.min((canvasW * 0.94) / 720, (canvasH * 0.92) / 1220, 1.0);
    const tf = this.node.getComponent(UITransform);
    if (tf) {
      tf.setContentSize(720, 1220);
    }
    this.node.setScale(new Vec3(fitScale, fitScale, 1));
    this.render(this.controller.getState());
    return this.layout;
  }

  getSnapshot(): FormalShellViewSnapshot {
    const s = this.controller.getState();
    return {
      route: this.router.getCurrentId(),
      layout: this.layout,
      headerText: this.headerLabel.string,
      statusText: this.statusLabel.string,
      detailText: this.detailLabel.string,
      noticeText: this.noticeLabel.string,
      startFishingEnabled: s.canDispatchBusinessCommands,
      confirmCorruptEnabled: s.canConfirmCorruptMarker,
      startNewGameEnabled: s.canStartNewGame,
      destroyed: this.destroyed,
    };
  }

  dispose(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const unsub of this.unsubscribers) {
      try {
        unsub();
      } catch {
        // Ignore teardown fault.
      }
    }
    this.unsubscribers.length = 0;
  }

  private render(s: ShellViewState): void {
    if (this.destroyed) return;
    const route = this.router.getCurrentId() ?? s.recommendedRoute;
    this.headerLabel.string = `FE-001 Shell [${s.bindingMode}] | Route: ${route}`;
    this.statusLabel.string = `runState=${s.runState} | rev=${s.revision} | persistence=${s.persistence.status} | updates=${s.updateCount}`;

    const detailLines: string[] = [
      `Viewport: ${this.layout.visibleWidth}x${this.layout.visibleHeight} (${this.layout.orientation}, scale=${this.layout.scale})`,
      `SafeInsets: T=${this.layout.safeInsets.top} B=${this.layout.safeInsets.bottom} L=${this.layout.safeInsets.left} R=${this.layout.safeInsets.right}`,
      `Gates: cmd=${String(s.canDispatchBusinessCommands)} | startNewGame=${String(s.canStartNewGame)} | confirmCorrupt=${String(s.canConfirmCorruptMarker)}`,
    ];

    if (s.player) {
      detailLines.push(`Player: Lv.${s.player.level} | Gold=${s.player.gold} | Phase=${s.fishing?.phase ?? 'N/A'}`);
    }
    if (s.persistence.status === 'FROZEN') {
      detailLines.push(
        `FROZEN: reason=${s.persistence.reason} | floor=${s.persistence.confirmedFloor ?? 'null'} | backupRev=${s.persistence.backupRevision ?? 'none'}`
      );
      if (s.corruptMarkerPreview) {
        detailLines.push(
          `CorruptPreview: canConfirm=${String(s.corruptMarkerPreview.canConfirmRecovery)} | rev=${s.corruptMarkerPreview.verifiedRevision ?? 'null'}`
        );
      }
    }
    if (s.lastRecovery?.requiresReconfirmation) {
      detailLines.push('RECOVERY DRIFT: CONCURRENT_RECOVERY_STATE_CHANGED — re-verify preview before confirming.');
    }
    if (s.lastCommand) {
      detailLines.push(
        `LastCmd: ${s.lastCommand.commandType} seq=${s.lastCommand.seq} ok=${String(s.lastCommand.ok)} ${s.lastCommand.errorCode ?? ''}`
      );
    }
    if (s.lastError) {
      detailLines.push(`LastErr: ${s.lastError.code} (${s.lastError.detail ?? ''})`);
    }
    this.detailLabel.string = detailLines.join('\n');

    const noticeLines: string[] = [];
    if (s.notices.length > 0) {
      noticeLines.push('Online / Command Notices:');
      for (const n of s.notices.slice(-4)) {
        if (n.kind === 'BAIT_OVERFLOW') {
          noticeLines.push(`- [${n.source}] BAIT_REWARD_OVERFLOW bait=${n.baitId} granted=${n.granted} overflow=${n.overflow}`);
        } else {
          noticeLines.push(`- [${n.source}] ${n.code} ${n.detail ?? ''}`);
        }
      }
    }
    if (s.offlineOverflowSummary.length > 0) {
      noticeLines.push('Offline Report Bait Overflow:');
      for (const ov of s.offlineOverflowSummary.slice(0, 4)) {
        noticeLines.push(`- report=${ov.reportId} bait=${ov.baitId} granted=${ov.granted} overflow=${ov.overflow}`);
      }
    }
    this.noticeLabel.string = noticeLines.length > 0 ? noticeLines.join('\n') : 'Notices: none';

    // Reflect gate states visually on buttons
    this.btnStartFishing.label.string = s.canDispatchBusinessCommands
      ? 'Start Fishing (CMD)'
      : 'Start Fishing [LOCKED]';
    this.btnConfirmCorrupt.label.string = s.canConfirmCorruptMarker
      ? 'Confirm Corrupt Marker'
      : 'Confirm Corrupt [N/A]';
    this.btnStartNewGame.label.string = s.canStartNewGame
      ? 'Start New Game'
      : 'Start New Game [LOCKED]';
    this.btnReports.label.string = `Offline Reports (${s.reports.length})`;
  }
}
