/**
 * FE-002 Shared Modular Panel Interface & Compact Layout Helpers.
 */
import { Color, Label, Node, Sprite } from 'cc';
import type { FormalAppController, ShellViewState } from '../../app/FormalAppController';
import type { ShellPageId, ShellRouter } from '../../app/ShellNavigation';
import {
  createLabel,
  createPanel,
  type ButtonHandle,
  type UiAssets,
} from '../CodeFirstFactory';
import type { ConfirmDialog } from '../ConfirmDialog';
import { GAME_THEME } from '../GameTheme';
import type { WorldMapDraftStore, WorldMapOrigin } from './worldmap/WorldMapDraftStore';

export const PANEL_WIDTH = 700;
export const PANEL_HEIGHT = 910;

export interface PanelHostContext {
  readonly assets: UiAssets;
  readonly controller: FormalAppController;
  readonly router: ShellRouter;
  readonly dialog: ConfirmDialog;
  readonly artLoader?: UiAssets['artLoader'];
  readonly worldMapDraftStore?: WorldMapDraftStore;
  readonly openWorldMap?: (origin: WorldMapOrigin) => void;
}

export interface GamePanel {
  readonly id: ShellPageId;
  readonly node: Node;
  render(state: ShellViewState): void;
  getSummarySnapshot?(): Record<string, unknown>;
  dispose?(): void;
}

export function setButtonVisualState(
  handle: ButtonHandle,
  enabled: boolean,
  activeColor: Color,
  text?: string
): void {
  handle.button.interactable = enabled;
  if (text !== undefined) {
    handle.label.string = text;
  }
  const sp = handle.node.getComponent(Sprite);
  if (sp) {
    sp.color = (enabled ? activeColor : GAME_THEME.disabledBtn).clone();
  }
}

export function createTextCard(
  name: string,
  width: number,
  height: number,
  title: string,
  assets: UiAssets
): { card: Node; titleLabel: Label; bodyLabel: Label } {
  const card = createPanel(name, width, height, GAME_THEME.cardBg, assets.whiteFrame);
  const { node: tNode, label: titleLabel } = createLabel(`${name}_Title`, title, {
    fontSize: 19,
    width: width - 24,
    height: 28,
    color: GAME_THEME.accentText,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  tNode.setPosition(0, height / 2 - 22, 0);
  card.addChild(tNode);

  const { node: bNode, label: bodyLabel } = createLabel(`${name}_Body`, '', {
    fontSize: 15,
    lineHeight: 22,
    width: width - 24,
    height: height - 46,
    color: GAME_THEME.primaryText,
    overflow: Label.Overflow.SHRINK,
  });
  bodyLabel.verticalAlign = Label.VerticalAlign.TOP;
  bNode.setPosition(0, -14, 0);
  card.addChild(bNode);

  return { card, titleLabel, bodyLabel };
}
