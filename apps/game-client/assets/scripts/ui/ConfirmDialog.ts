/**
 * FE-002 Reusable Code-First Confirmation & Detail Modal Dialog.
 *
 * Used for:
 * - Protected fish sale confirmation (`confirmProtected: true`)
 * - Irreversible save deletion confirmation (`confirmDelete(token)`)
 * - Fish catch archive details & record history details
 * - General diagnostic/status alerts
 */
import { Color, Label, Node, Vec3, tween } from 'cc';
import {
  addFullStretchWidget,
  createButton,
  createLabel,
  createPanel,
  type ButtonHandle,
  type UiAssets,
} from './CodeFirstFactory';
import { GAME_THEME } from './GameTheme';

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
  private readonly card: Node;
  private readonly titleLabel: Label;
  private readonly bodyLabel: Label;
  private readonly confirmBtn: ButtonHandle;
  private readonly cancelBtn: ButtonHandle;
  private onConfirmCb: (() => void) | null = null;
  private onCancelCb: (() => void) | null = null;
  private currentTitle = '';
  private currentBody = '';

  constructor(parent: Node, width: number, height: number, assets: UiAssets) {
    this.overlay = createPanel('Fe002ConfirmOverlay', width, height, new Color(4, 10, 18, 214), assets.whiteFrame);
    addFullStretchWidget(this.overlay, 0);
    this.overlay.active = false;

    const dialogW = Math.min(640, width - 40);
    const dialogH = 520;
    this.card = createPanel('Fe002ConfirmCard', dialogW, dialogH, GAME_THEME.cardBg, assets.whiteFrame);
    this.overlay.addChild(this.card);

    const { node: titleNode, label: titleLabel } = createLabel('ConfirmTitle', '提示', {
      fontSize: 24,
      width: dialogW - 40,
      height: 36,
      color: GAME_THEME.accentText,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    titleNode.setPosition(0, dialogH / 2 - 42, 0);
    this.titleLabel = titleLabel;
    this.card.addChild(titleNode);

    const { node: bodyNode, label: bodyLabel } = createLabel('ConfirmBody', '', {
      fontSize: 17,
      lineHeight: 25,
      width: dialogW - 44,
      height: dialogH - 170,
      color: GAME_THEME.primaryText,
      overflow: Label.Overflow.SHRINK,
    });
    bodyLabel.verticalAlign = Label.VerticalAlign.TOP;
    bodyNode.setPosition(0, 14, 0);
    this.bodyLabel = bodyLabel;
    this.card.addChild(bodyNode);

    this.cancelBtn = createButton(
      'BtnDialogCancel',
      '取消',
      250,
      50,
      GAME_THEME.neutralBtn,
      assets.whiteFrame,
      () => {
        const cb = this.onCancelCb;
        this.hide();
        cb?.();
      },
      19
    );
    this.cancelBtn.node.setPosition(-140, -dialogH / 2 + 46, 0);
    this.card.addChild(this.cancelBtn.node);

    this.confirmBtn = createButton(
      'BtnDialogConfirm',
      '确认',
      250,
      50,
      GAME_THEME.primaryBtn,
      assets.whiteFrame,
      () => {
        const cb = this.onConfirmCb;
        this.hide();
        cb?.();
      },
      19
    );
    this.confirmBtn.node.setPosition(140, -dialogH / 2 + 46, 0);
    this.card.addChild(this.confirmBtn.node);

    parent.addChild(this.overlay);
  }

  showConfirm(opts: ConfirmDialogOptions): void {
    this.currentTitle = opts.title;
    this.currentBody = opts.body;
    this.titleLabel.string = opts.title;
    this.titleLabel.color = (opts.danger ? GAME_THEME.warnText : GAME_THEME.accentText).clone();
    this.bodyLabel.string = opts.body;
    this.confirmBtn.label.string = opts.confirmLabel ?? '确认';
    this.cancelBtn.label.string = opts.cancelLabel ?? '取消';
    this.confirmBtn.node.active = true;
    this.cancelBtn.node.setPosition(-140, -214, 0);
    this.onConfirmCb = opts.onConfirm ?? null;
    this.onCancelCb = opts.onCancel ?? null;
    this.present();
  }

  showInfo(title: string, body: string): void {
    this.currentTitle = title;
    this.currentBody = body;
    this.titleLabel.string = title;
    this.titleLabel.color = GAME_THEME.accentText.clone();
    this.bodyLabel.string = body;
    this.confirmBtn.node.active = false;
    this.cancelBtn.label.string = '关闭';
    this.cancelBtn.node.setPosition(0, -214, 0);
    this.onConfirmCb = null;
    this.onCancelCb = null;
    this.present();
  }

  triggerConfirmForTest(): boolean {
    if (!this.overlay.active || !this.confirmBtn.node.active) return false;
    this.confirmBtn.trigger();
    return true;
  }

  triggerCancelForTest(): boolean {
    if (!this.overlay.active) return false;
    this.cancelBtn.trigger();
    return true;
  }

  hide(): void {
    this.overlay.active = false;
    this.onConfirmCb = null;
    this.onCancelCb = null;
  }

  isVisible(): boolean {
    return this.overlay.active;
  }

  getSnapshot(): { visible: boolean; title: string; body: string; confirmVisible: boolean } {
    return {
      visible: this.overlay.active,
      title: this.currentTitle,
      body: this.currentBody,
      confirmVisible: this.overlay.active && this.confirmBtn.node.active,
    };
  }

  private present(): void {
    this.overlay.active = true;
    this.card.setScale(new Vec3(0.9, 0.9, 1));
    tween(this.card).stop().to(0.14, { scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' }).start();
  }
}
