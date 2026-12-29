/**
 * FE-UI-001 / FE-UI-002 B4 Reusable Confirmation & Detail Modal Dialog.
 *
 * Styled in stitched storybook cream paper (#FFFDF7) / soft danger parchment
 * (#FFF1EE) with warm espresso ink (#3E322B) and healing mint/coral buttons.
 *
 * B4 Hardening:
 * - Monotonic `dialogGeneration` + synchronous `actionSettled` guard prevent
 *   double-click duplicate callbacks and ensure replacement modals immediately
 *   invalidate prior callbacks without resurrection.
 * - `isSafety` marker lets `MainGameShellView` protect mandatory safety dialogs
 *   (delete / corrupt-marker recovery) from being dismissed by ordinary route
 *   transitions while preempting non-safety dialogs on safety routes.
 * - Preserves 100% of existing FE-002/FE-003/FE-UI-001 node names and APIs.
 */
import { BlockInputEvents, HorizontalTextAlignment, Label, Node, Sprite, Tween, UITransform, Vec3, tween } from 'cc';
import {
  createLabel,
  createPanel,
  createUiNode,
  type UiAssets,
} from './CodeFirstFactory';
import { GAME_THEME, HEALING_COLORS } from './GameTheme';
import { B4_COLORS, B4_LAYOUT } from './panels/b4/B4LayoutSpec';
import {
  computeB5AOverlayCardLayout,
  type B5AOverlayViewport,
} from './panels/b5a/FullscreenLayoutSpec';
import type { HealingArtKey, HealingArtLoader } from './panels/ui-kit/HealingArtLoader';
import {
  applyHealingSprite,
  createHealingButton,
  type HealingButtonHandle,
} from './panels/ui-kit/HealingComponents';

export interface ConfirmDialogOptions {
  readonly title: string;
  readonly body: string;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  readonly danger?: boolean;
  readonly isSafety?: boolean;
  readonly iconKey?: HealingArtKey;
  readonly onConfirm?: () => void;
  readonly onCancel?: () => void;
}

const BLOCKED_INPUT_EVENTS = [
  'touch-start',
  'touch-move',
  'touch-end',
  'touch-cancel',
  'mouse-down',
  'mouse-move',
  'mouse-up',
] as const;

export class ConfirmDialog {
  readonly overlay: Node;
  private readonly assets: UiAssets;
  private readonly artLoader: HealingArtLoader | null;
  private readonly scrimNode: Node;
  private readonly card: Node;
  private readonly cardSprite: Sprite;
  private readonly headerBadgeSprite: Sprite;
  private readonly headerDivider: Node;
  private readonly titleLabel: Label;
  private readonly bodyLabel: Label;
  private readonly confirmBtn: HealingButtonHandle;
  private readonly cancelBtn: HealingButtonHandle;

  private onConfirmCb: (() => void) | null = null;
  private onCancelCb: (() => void) | null = null;
  private currentTitle = '';
  private currentBody = '';
  private currentDanger = false;
  private currentIsSafety = false;
  private currentIconKey: HealingArtKey = 'b4_icon_tips';
  private dialogGeneration = 0;
  private actionSettled = false;
  private cardBaseScale = 1;
  private disposed = false;
  private unsubArt: (() => void) | null = null;
  private readonly swallowInput = (ev: unknown): void => {
    if (ev && typeof ev === 'object') {
      (ev as { propagationStopped?: boolean }).propagationStopped = true;
    }
  };

  private readonly dialogW: number;
  private readonly dialogH: number;

  constructor(
    parent: Node,
    width: number,
    height: number,
    assets: UiAssets,
    artLoader?: HealingArtLoader | null
  ) {
    this.assets = assets;
    this.artLoader = artLoader ?? assets.artLoader ?? null;

    // Root overlay carries UITransform + BlockInputEvents ONLY (covers full visible canvas via applyViewport).
    this.overlay = createUiNode('Fe002ConfirmOverlay', width, height);
    this.overlay.addComponent(BlockInputEvents);
    for (const evType of BLOCKED_INPUT_EVENTS) {
      this.overlay.on(evType, this.swallowInput);
    }
    this.overlay.active = false;

    const scrim = createPanel(
      'Fe002ConfirmScrim',
      width,
      height,
      B4_COLORS.scrimWarm,
      assets.whiteFrame
    );
    this.scrimNode = scrim;
    this.overlay.addChild(scrim);

    this.dialogW = Math.min(B4_LAYOUT.dialogMaxWidth, width - 36);
    this.dialogH = B4_LAYOUT.dialogHeight;

    this.card = createPanel(
      'Fe002ConfirmCard',
      this.dialogW,
      this.dialogH,
      B4_COLORS.postcardCream,
      assets.whiteFrame
    );
    this.cardSprite = this.card.getComponent(Sprite)!;
    this.overlay.addChild(this.card);

    // Header icon badge (sits cleanly left of title)
    const badgeNode = createUiNode('ConfirmHeaderBadge', 40, 40);
    badgeNode.setPosition(-this.dialogW / 2 + 44, this.dialogH / 2 - 48, 0);
    this.headerBadgeSprite = badgeNode.addComponent(Sprite);
    this.headerBadgeSprite.type = Sprite.Type.SIMPLE;
    this.headerBadgeSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.card.addChild(badgeNode);

    const { node: titleNode, label: titleLabel } = createLabel('ConfirmTitle', '提示', {
      fontSize: 24,
      width: this.dialogW - 116,
      height: 44,
      hAlign: HorizontalTextAlignment.LEFT,
      color: GAME_THEME.accentText,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    titleNode.setPosition(20, this.dialogH / 2 - 48, 0);
    this.titleLabel = titleLabel;
    this.card.addChild(titleNode);

    this.headerDivider = createPanel(
      'ConfirmHeaderDivider',
      this.dialogW - 56,
      2,
      B4_COLORS.stitchLine,
      assets.whiteFrame
    );
    this.headerDivider.setPosition(0, this.dialogH / 2 - 80, 0);
    this.card.addChild(this.headerDivider);

    const { node: bodyNode, label: bodyLabel } = createLabel('ConfirmBody', '', {
      fontSize: 18,
      lineHeight: 26,
      width: this.dialogW - 52,
      height: this.dialogH - 196,
      color: B4_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
    });
    bodyLabel.verticalAlign = Label.VerticalAlign.TOP;
    bodyNode.setPosition(0, 2, 0);
    this.bodyLabel = bodyLabel;
    this.card.addChild(bodyNode);

    const btnY = -this.dialogH / 2 + 52;
    this.cancelBtn = createHealingButton(
      'BtnDialogCancel',
      '取消',
      248,
      56,
      'NEUTRAL',
      assets,
      () => this.dispatchAction('CANCEL'),
      19,
      this.artLoader
    );
    this.cancelBtn.node.setPosition(-136, btnY, 0);
    this.card.addChild(this.cancelBtn.node);

    this.confirmBtn = createHealingButton(
      'BtnDialogConfirm',
      '确认',
      248,
      56,
      'MINT',
      assets,
      () => this.dispatchAction('CONFIRM'),
      19,
      this.artLoader
    );
    this.confirmBtn.node.setPosition(136, btnY, 0);
    this.card.addChild(this.confirmBtn.node);

    this.refreshSurfaceArt();
    if (this.artLoader) {
      this.unsubArt = this.artLoader.subscribe(() => {
        if (this.disposed) return;
        this.refreshSurfaceArt();
      });
    }

    parent.addChild(this.overlay);
  }

  private refreshSurfaceArt(): void {
    const frameKey: HealingArtKey = this.currentDanger ? 'b4_card_danger' : 'b4_dialog_frame';
    const fallbackBg = this.currentDanger ? B4_COLORS.dangerSurface : B4_COLORS.postcardCream;
    applyHealingSprite(
      this.cardSprite,
      this.artLoader?.getFrame(frameKey) ?? null,
      this.assets.whiteFrame,
      fallbackBg,
      true
    );
    const badgeFallback = this.currentDanger ? HEALING_COLORS.apricotCoral : HEALING_COLORS.mintDeep;
    applyHealingSprite(
      this.headerBadgeSprite,
      this.artLoader?.getFrame(this.currentIconKey) ?? null,
      this.assets.whiteFrame,
      badgeFallback,
      false
    );
  }

  private dispatchAction(kind: 'CONFIRM' | 'CANCEL'): boolean {
    if (this.disposed || !this.overlay.active || this.actionSettled) {
      return false;
    }
    this.actionSettled = true;
    const expectedGen = this.dialogGeneration;
    const cb = kind === 'CONFIRM' ? this.onConfirmCb : this.onCancelCb;
    // Clear callbacks & hide BEFORE executing caller callback so replacement modals
    // opened inside cb() keep their own generation and old callbacks never resurrect.
    this.hide();
    if (cb && this.dialogGeneration === expectedGen + 1 && !this.disposed) {
      cb();
    }
    return true;
  }

  showConfirm(opts: ConfirmDialogOptions): void {
    if (this.disposed) return;
    this.dialogGeneration += 1;
    this.actionSettled = false;
    this.currentTitle = opts.title;
    this.currentBody = opts.body;
    this.currentDanger = Boolean(opts.danger);
    this.currentIsSafety = Boolean(opts.isSafety);
    this.currentIconKey = opts.iconKey ?? (this.currentDanger ? 'b4_icon_danger' : 'b4_icon_postcard');

    this.refreshSurfaceArt();
    this.titleLabel.string = opts.title;
    this.titleLabel.color = (this.currentDanger ? B4_COLORS.dangerInk : B4_COLORS.espressoInk).clone();
    this.bodyLabel.string = opts.body;

    const btnY = -this.dialogH / 2 + 52;
    this.cancelBtn.node.active = true;
    this.cancelBtn.node.setPosition(-136, btnY, 0);
    this.cancelBtn.setVariant(true, 'NEUTRAL', opts.cancelLabel ?? '取消');
    this.confirmBtn.node.setPosition(136, btnY, 0);
    this.confirmBtn.setVariant(true, this.currentDanger ? 'CORAL' : 'MINT', opts.confirmLabel ?? '确认');

    this.onConfirmCb = opts.onConfirm ?? null;
    this.onCancelCb = opts.onCancel ?? null;
    this.present();
  }

  showInfo(title: string, body: string, closeLabel = '知道了', iconKey?: HealingArtKey): void {
    if (this.disposed) return;
    this.dialogGeneration += 1;
    this.actionSettled = false;
    this.currentTitle = title;
    this.currentBody = body;
    this.currentDanger = false;
    this.currentIsSafety = false;
    this.currentIconKey = iconKey ?? 'b4_icon_tips';

    this.refreshSurfaceArt();
    this.titleLabel.string = title;
    this.titleLabel.color = B4_COLORS.espressoInk.clone();
    this.bodyLabel.string = body;

    const btnY = -this.dialogH / 2 + 52;
    this.cancelBtn.node.active = false;
    this.confirmBtn.node.setPosition(0, btnY, 0);
    this.confirmBtn.setVariant(true, 'MINT', closeLabel);

    this.onConfirmCb = null;
    this.onCancelCb = null;
    this.present();
  }

  /** Covers the entire visible Canvas with scrim & input blocker while keeping the card safely centered. */
  applyViewport(vp: B5AOverlayViewport): void {
    if (this.disposed) return;
    this.overlay.getComponent(UITransform)?.setContentSize(vp.coverWidth, vp.coverHeight);
    this.overlay.setPosition(vp.coverCenterX, vp.coverCenterY, 0);

    this.scrimNode.getComponent(UITransform)?.setContentSize(vp.coverWidth, vp.coverHeight);
    this.scrimNode.setPosition(0, 0, 0);

    const cardFit = computeB5AOverlayCardLayout(vp, this.dialogW, this.dialogH, 0, 720, 1280);
    this.cardBaseScale = cardFit.cardScale;
    this.card.setPosition(cardFit.cardLocalX - vp.coverCenterX, cardFit.cardLocalY - vp.coverCenterY, 0);
    this.card.setScale(new Vec3(this.cardBaseScale, this.cardBaseScale, 1));
  }

  private present(): void {
    this.overlay.active = true;
    Tween.stopAllByTarget(this.card);
    this.card.setScale(new Vec3(0.92 * this.cardBaseScale, 0.92 * this.cardBaseScale, 1));
    tween(this.card)
      .to(0.16, { scale: new Vec3(this.cardBaseScale, this.cardBaseScale, 1) }, { easing: 'backOut' })
      .start();
  }

  hide(): void {
    this.dialogGeneration += 1;
    this.actionSettled = true;
    Tween.stopAllByTarget(this.card);
    this.card.setScale(new Vec3(this.cardBaseScale, this.cardBaseScale, 1));
    this.overlay.active = false;
    this.onConfirmCb = null;
    this.onCancelCb = null;
    this.currentDanger = false;
    this.currentIsSafety = false;
  }

  isVisible(): boolean {
    return this.overlay.active;
  }

  isSafetyDialog(): boolean {
    return this.overlay.active && this.currentIsSafety;
  }

  triggerConfirmForTest(): boolean {
    return this.dispatchAction('CONFIRM');
  }

  triggerCancelForTest(): boolean {
    return this.dispatchAction('CANCEL');
  }

  getSnapshot(): {
    visible: boolean;
    title: string;
    body: string;
    hasCancel: boolean;
    danger?: boolean;
    isSafety?: boolean;
  } {
    return {
      visible: this.overlay.active,
      title: this.currentTitle,
      body: this.currentBody,
      hasCancel: this.cancelBtn.node.active,
      danger: this.currentDanger,
      isSafety: this.currentIsSafety,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const evType of BLOCKED_INPUT_EVENTS) {
      this.overlay.off(evType, this.swallowInput);
    }
    this.unsubArt?.();
    this.unsubArt = null;
    this.hide();
  }
}
