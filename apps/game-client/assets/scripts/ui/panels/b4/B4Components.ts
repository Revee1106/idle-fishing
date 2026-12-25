/**
 * FE-UI-002 B4 Reusable Watercolor Presentation Components.
 *
 * Strictly presentational helpers for `SaveAndReportsPanel`, `PoliciesPanel`,
 * `AdsPanel`, and `ConfirmDialog`. Zero business state or timer logic.
 */
import { Color, HorizontalTextAlignment, Label, Node, Sprite } from 'cc';
import { createLabel, createPanel, createUiNode, type UiAssets } from '../../CodeFirstFactory';
import type { HealingArtKey, HealingArtLoader } from '../ui-kit/HealingArtLoader';
import { applyHealingSprite } from '../ui-kit/HealingComponents';
import { B4_COLORS } from './B4LayoutSpec';

export type B4CardSurface = 'POSTCARD' | 'CREAM' | 'DANGER' | 'PILL_WELL' | 'PILL_HIGHLIGHT' | 'DIALOG';

export interface B4CardHandle {
  readonly node: Node;
  readonly bgSprite: Sprite;
  refreshArt(loader?: HealingArtLoader | null, surfaceOverride?: B4CardSurface): void;
}

function surfaceToArtKey(surface: B4CardSurface): HealingArtKey {
  switch (surface) {
    case 'POSTCARD':
      return 'b4_postcard_frame';
    case 'DANGER':
      return 'b4_card_danger';
    case 'PILL_WELL':
      return 'b4_pill_well';
    case 'PILL_HIGHLIGHT':
      return 'b4_pill_highlight';
    case 'DIALOG':
      return 'b4_dialog_frame';
    case 'CREAM':
    default:
      return 'b4_card_cream';
  }
}

function surfaceToFallback(surface: B4CardSurface): Color {
  switch (surface) {
    case 'DANGER':
      return B4_COLORS.dangerSurface;
    case 'PILL_WELL':
      return B4_COLORS.pillWell;
    case 'PILL_HIGHLIGHT':
      return B4_COLORS.pillHighlight;
    case 'POSTCARD':
    case 'DIALOG':
    case 'CREAM':
    default:
      return B4_COLORS.postcardCream;
  }
}

export function createB4Card(
  name: string,
  width: number,
  height: number,
  assets: UiAssets,
  artLoader: HealingArtLoader | null,
  surface: B4CardSurface
): B4CardHandle {
  const node = createPanel(name, width, height, surfaceToFallback(surface), assets.whiteFrame);
  const bgSprite = node.getComponent(Sprite)!;
  let activeSurface = surface;
  const refreshArt = (loader?: HealingArtLoader | null, surfaceOverride?: B4CardSurface) => {
    if (surfaceOverride) activeSurface = surfaceOverride;
    const frame = loader?.getFrame(surfaceToArtKey(activeSurface)) ?? null;
    applyHealingSprite(bgSprite, frame, assets.whiteFrame, surfaceToFallback(activeSurface), true);
  };
  refreshArt(artLoader);
  return { node, bgSprite, refreshArt };
}

export interface B4IconBadgeHandle {
  readonly node: Node;
  readonly sprite: Sprite;
  refresh(loader: HealingArtLoader | null, key: HealingArtKey, fallbackColor: Color): void;
}

export function createB4Icon(
  name: string,
  size: number,
  assets: UiAssets,
  artLoader: HealingArtLoader | null,
  key: HealingArtKey,
  fallbackColor: Color
): B4IconBadgeHandle {
  const node = createUiNode(name, size, size);
  const sprite = node.addComponent(Sprite);
  sprite.type = Sprite.Type.SIMPLE;
  sprite.sizeMode = Sprite.SizeMode.CUSTOM;
  const refresh = (loader: HealingArtLoader | null, nextKey: HealingArtKey, nextFallback: Color) => {
    applyHealingSprite(sprite, loader?.getFrame(nextKey) ?? null, assets.whiteFrame, nextFallback, false);
  };
  refresh(artLoader, key, fallbackColor);
  return { node, sprite, refresh };
}

export function createB4StitchDivider(name: string, width: number, assets: UiAssets): Node {
  return createPanel(name, width, 2, B4_COLORS.stitchLine, assets.whiteFrame);
}

export function createB4PillTag(
  name: string,
  text: string,
  width: number,
  height: number,
  assets: UiAssets,
  artLoader: HealingArtLoader | null,
  surface: 'PILL_WELL' | 'PILL_HIGHLIGHT' | 'DANGER' = 'PILL_WELL',
  fontSize = 13
): { card: B4CardHandle; label: Label } {
  const card = createB4Card(name, width, height, assets, artLoader, surface);
  const { node: lNode, label } = createLabel(`${name}_Label`, text, {
    fontSize,
    width: width - 16,
    height: height - 4,
    hAlign: HorizontalTextAlignment.CENTER,
    color: surface === 'DANGER' ? B4_COLORS.dangerInk : B4_COLORS.espressoInk,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  card.node.addChild(lNode);
  return { card, label };
}
