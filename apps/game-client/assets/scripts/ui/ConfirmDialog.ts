/**
 * FE-UI-001 Reusable Confirmation & Detail Modal Dialog.
 *
 * Styled in warm cream paper (#FFFBF2) with espresso ink (#3E322B) and
 * healing mint/coral buttons while preserving 100% of existing FE-002/FE-003
 * node names (`Fe002ConfirmOverlay`, `BtnDialogConfirm`, `BtnDialogCancel`)
 * and test harness APIs.
 */
import { BlockInputEvents, Label, Node, Tween, Vec3, tween } from 'cc';
import {
  addFullStretchWidget,
  createLabel,
  createPanel,
  createUiNode,
  type UiAssets,
} from './CodeFirstFactory';
import { GAME_THEME, HEALING_COLORS } from './GameTheme';
import {
  createHealingButton,
  createHealingCard,
  type HealingButtonHandle,
  type HealingCardHandle,
} from './panels/ui-kit/HealingComponents';

export interface ConfirmDialogOptions {
  readonly title: string;
  readonly body: string;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  readonly danger?: boolean;
  readonly onConfirm?: () => void;
  readonly onCancel?: () => void;
}

export class ConfirmDialog {
  readonly overlay: Node;
  private readonly assets: UiAssets;
  private readonly cardHandle: HealingCardHandle;
  private readonly card: Node;
  private readonly titleLabel: Label;
  private readonly bodyLabel: Label;
  private readonly confirmBtn: HealingButtonHandle;
  private readonly cancelBtn: HealingButtonHandle;
  private onConfirmCb: (() => void) | null = null;
  private onCancelCb: (() => void) | null = null;
  private currentTitle = '';
  private currentBody = '';

  constructor(parent: Node, width: number, height: number, assets: UiAssets) {
    this.assets = assets;
    // Root overlay carries UITransform + BlockInputEvents ONLY (never a translucent Sprite whose alpha multiplies card opacity).
    this.overlay = createUiNode('Fe002ConfirmOverlay', width, height);
    this.overlay.addComponent(BlockInputEvents);
    addFullStretchWidget(this.overlay, 0);
    this.overlay.active = false;

    const scrim = createPanel(
      'Fe002ConfirmScrim',
      width,
      height,
      HEALING_COLORS.scrimOverlay,
      assets.whiteFrame
    );
    addFullStretchWidget(scrim, 0);
    this.overlay.addChild(scrim);

    const dialogW = Math.min(640, width - 40);
    const dialogH = 540;
    this.cardHandle = createHealingCard(
      'Fe002ConfirmCard',
      dialogW,
      dialogH,
      assets,
      assets.artLoader ?? null,
      'CREAM'
    );
    this.card = this.cardHandle.node;
    this.overlay.addChild(this.card);

    const { node: titleNode, label: titleLabel } = createLabel('ConfirmTitle', '提示', {
      fontSize: 26,
      width: dialogW - 44,
      height: 40,
      color: GAME_THEME.accentText,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    titleNode.setPosition(0, dialogH / 2 - 44, 0);
    this.titleLabel = titleLabel;
    this.card.addChild(titleNode);

    const { node: bodyNode, label: bodyLabel } = createLabel('ConfirmBody', '', {
      fontSize: 19,
      lineHeight: 27,
      width: dialogW - 48,
      height: dialogH - 180,
      color: GAME_THEME.primaryText,
      overflow: Label.Overflow.SHRINK,
    });
    bodyLabel.verticalAlign = Label.VerticalAlign.TOP;
    bodyNode.setPosition(0, 12, 0);
    this.bodyLabel = bodyLabel;
    this.card.addChild(bodyNode);

    this.cancelBtn = createHealingButton(
      'BtnDialogCancel',
      '取消',
      244,
      56,
      'NEUTRAL',
      assets,
      () => {
        const cb = this.onCancelCb;
        this.hide();
        cb?.();
      },
      20,
      assets.artLoader ?? null
    );
    this.cancelBtn.node.setPosition(-136, -dialogH / 2 + 50, 0);
    this.card.addChild(this.cancelBtn.node);

    this.confirmBtn = createHealingButton(
      'BtnDialogConfirm',
      '确认',
      244,
      56,
      'MINT',
      assets,
      () => {
        const cb = this.onConfirmCb;
        this.hide();
        cb?.();
      },
      20,
      assets.artLoader ?? null
    );
    this.confirmBtn.node.setPosition(136, -dialogH / 2 + 50, 0);
    this.card.addChild(this.confirmBtn.node);

    parent.addChild(this.overlay);
  }

  showConfirm(opts: ConfirmDialogOptions): void {
    this.currentTitle = opts.title;
    this.currentBody = opts.body;
    this.cardHandle.refreshArt(this.assets.artLoader);
    this.titleLabel.string = opts.title;
    this.titleLabel.color = (opts.danger ? GAME_THEME.dangerText : GAME_THEME.accentText).clone();
    this.bodyLabel.string = opts.body;
    this.cancelBtn.node.active = true;
    this.cancelBtn.setVariant(true, 'NEUTRAL', opts.cancelLabel ?? '取消');
    this.confirmBtn.node.setPosition(136, -220, 0);
    this.confirmBtn.setVariant(true, opts.danger ? 'CORAL' : 'MINT', opts.confirmLabel ?? '确认');
    this.onConfirmCb = opts.onConfirm ?? null;
    this.onCancelCb = opts.onCancel ?? null;
    this.present();
  }

  showInfo(title: string, body: string, closeLabel = '知道了'): void {
    this.currentTitle = title;
    this.currentBody = body;
    this.cardHandle.refreshArt(this.assets.artLoader);
    this.titleLabel.string = title;
    this.titleLabel.color = GAME_THEME.accentText.clone();
    this.bodyLabel.string = body;
    this.cancelBtn.node.active = false;
    this.confirmBtn.node.setPosition(0, -220, 0);
    this.confirmBtn.setVariant(true, 'MINT', closeLabel);
    this.onConfirmCb = null;
    this.onCancelCb = null;
    this.present();
  }

  private present(): void {
    this.overlay.active = true;
    Tween.stopAllByTarget(this.card);
    this.card.setScale(new Vec3(0.88, 0.88, 1));
    tween(this.card)
      .to(0.18, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
      .start();
  }

  hide(): void {
    Tween.stopAllByTarget(this.card);
    this.overlay.active = false;
    this.onConfirmCb = null;
    this.onCancelCb = null;
  }

  isVisible(): boolean {
    return this.overlay.active;
  }

  triggerConfirmForTest(): boolean {
    if (!this.overlay.active) return false;
    const cb = this.onConfirmCb;
    this.hide();
    cb?.();
    return true;
  }

  triggerCancelForTest(): boolean {
    if (!this.overlay.active) return false;
    const cb = this.onCancelCb;
    this.hide();
    cb?.();
    return true;
  }

  getSnapshot(): {
    visible: boolean;
    title: string;
    body: string;
    hasCancel: boolean;
  } {
    return {
      visible: this.overlay.active,
      title: this.currentTitle,
      body: this.currentBody,
      hasCancel: this.cancelBtn.node.active,
    };
  }
}
