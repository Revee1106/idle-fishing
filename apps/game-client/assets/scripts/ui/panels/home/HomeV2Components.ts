/**
 * FE-UI-002 Phase A V2 Home UI Component Builders.
 *
 * Kept strictly isolated under `panels/home/` so shared `HealingComponents.ts`
 * and secondary panels remain untouched during Phase A.
 */
import {
  Button,
  Color,
  HorizontalTextAlignment,
  Label,
  Node,
  Sprite,
  SpriteFrame,
  UITransform,
} from 'cc';
import { createLabel, createPanel, createUiNode, type ButtonHandle, type UiAssets } from '../../CodeFirstFactory';
import { GAME_THEME, HEALING_COLORS } from '../../GameTheme';
import type { HealingArtKey, HealingArtLoader } from '../ui-kit/HealingArtLoader';

export function applyHomeV2Sprite(
  sprite: Sprite,
  frame: SpriteFrame | null,
  fallbackFrame: SpriteFrame,
  fallbackTint: Color,
  sliced = true
): void {
  if (frame) {
    sprite.spriteFrame = frame;
    sprite.type = sliced ? Sprite.Type.SLICED : Sprite.Type.SIMPLE;
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    sprite.color = Color.WHITE.clone();
  } else {
    sprite.spriteFrame = fallbackFrame;
    sprite.type = Sprite.Type.SIMPLE;
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    sprite.color = fallbackTint.clone();
  }
}

export interface HomeV2CardHandle {
  readonly node: Node;
  readonly bgSprite: Sprite;
  refreshArt(artLoader?: HealingArtLoader | null, tintOverride?: Color | null): void;
}

export function createHomeV2Card(
  name: string,
  width: number,
  height: number,
  artKey: HealingArtKey,
  fallbackColor: Color,
  assets: UiAssets,
  artLoader?: HealingArtLoader | null,
  sliced = true
): HomeV2CardHandle {
  const node = createPanel(name, width, height, fallbackColor, assets.whiteFrame);
  const bgSprite = node.getComponent(Sprite)!;
  const refreshArt = (loader?: HealingArtLoader | null, tintOverride?: Color | null) => {
    const frame = loader?.getFrame(artKey) ?? null;
    applyHomeV2Sprite(bgSprite, frame, assets.whiteFrame, tintOverride ?? fallbackColor, sliced);
    if (frame && tintOverride) {
      bgSprite.color = tintOverride.clone();
    }
  };
  refreshArt(artLoader);
  return { node, bgSprite, refreshArt };
}

export type HomeV2PillVariant = 'MINT' | 'GOLD' | 'CORAL' | 'KEEP' | 'KEEP_FULL';

function resolvePillArtKey(variant: HomeV2PillVariant): HealingArtKey {
  switch (variant) {
    case 'GOLD':
      return 'home_v2_ui_btn_gold';
    case 'CORAL':
      return 'home_v2_ui_btn_coral';
    case 'KEEP':
      return 'home_v2_ui_btn_keep';
    case 'KEEP_FULL':
      return 'home_v2_ui_btn_keep_full';
    case 'MINT':
    default:
      return 'home_v2_ui_btn_mint';
  }
}

function resolvePillFallbackColor(variant: HomeV2PillVariant): Color {
  switch (variant) {
    case 'GOLD':
      return GAME_THEME.warnBtn;
    case 'CORAL':
      return GAME_THEME.dangerBtn;
    case 'KEEP':
      return HEALING_COLORS.woodSignpost;
    case 'KEEP_FULL':
      return HEALING_COLORS.coralTint;
    case 'MINT':
    default:
      return HEALING_COLORS.mintPrimary;
  }
}

export interface HomeV2PillButtonHandle extends ButtonHandle {
  readonly bgSprite: Sprite;
  setPillStyle(enabled: boolean, variant: HomeV2PillVariant, text?: string): void;
  refreshArt(artLoader?: HealingArtLoader | null): void;
}

export function createHomeV2PillButton(
  name: string,
  text: string,
  width: number,
  height: number,
  initialVariant: HomeV2PillVariant,
  assets: UiAssets,
  onClick: () => void,
  fontSize = 26,
  artLoader?: HealingArtLoader | null
): HomeV2PillButtonHandle {
  let currentVariant: HomeV2PillVariant = initialVariant;
  let currentEnabled = true;

  const node = createPanel(name, width, height, resolvePillFallbackColor(initialVariant), assets.whiteFrame);
  const bgSprite = node.getComponent(Sprite)!;

  const btn = node.addComponent(Button);
  btn.transition = Button.Transition.SCALE;
  btn.zoomScale = 0.96;
  btn.target = node;

  const isLightText = (v: HomeV2PillVariant) => v === 'MINT' || v === 'GOLD' || v === 'CORAL';

  const { node: lblNode, label } = createLabel(`${name}_Label`, text, {
    fontSize,
    width: Math.max(40, width - 32),
    height: Math.max(24, height - 16),
    hAlign: HorizontalTextAlignment.CENTER,
    color: isLightText(initialVariant) ? HEALING_COLORS.buttonTextLight : HEALING_COLORS.espressoInk,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  node.addChild(lblNode);
  node.on(Button.EventType.CLICK, onClick);

  const applyVisual = (loader?: HealingArtLoader | null) => {
    const frame = loader?.getFrame(resolvePillArtKey(currentVariant)) ?? null;
    const fallback = currentEnabled ? resolvePillFallbackColor(currentVariant) : GAME_THEME.disabledBtn;
    applyHomeV2Sprite(bgSprite, frame, assets.whiteFrame, fallback, true);
    if (!currentEnabled && frame) {
      bgSprite.color = new Color(210, 202, 194, 235);
    }
    label.color = (
      !currentEnabled
        ? HEALING_COLORS.mutedInk
        : isLightText(currentVariant)
          ? HEALING_COLORS.buttonTextLight
          : HEALING_COLORS.espressoInk
    ).clone();
  };

  applyVisual(artLoader);

  const setPillStyle = (enabled: boolean, variant: HomeV2PillVariant, nextText?: string) => {
    currentEnabled = enabled;
    currentVariant = variant;
    btn.interactable = enabled;
    if (nextText !== undefined) {
      label.string = nextText;
    }
    applyVisual(artLoader);
  };

  const refreshArt = (loader?: HealingArtLoader | null) => applyVisual(loader ?? artLoader);

  return { node, label, button: btn, trigger: onClick, bgSprite, setPillStyle, refreshArt };
}

export interface HomeV2ProgressHandle {
  readonly root: Node;
  readonly trackSprite: Sprite;
  readonly fillSprite: Sprite;
  readonly fillNode: Node;
  setProgress(ratio: number): void;
  refreshArt(artLoader?: HealingArtLoader | null): void;
}

export function createHomeV2ProgressBar(
  name: string,
  width: number,
  height: number,
  assets: UiAssets,
  artLoader?: HealingArtLoader | null
): HomeV2ProgressHandle {
  const root = createPanel(name, width, height, new Color(214, 210, 198, 220), assets.whiteFrame);
  const trackSprite = root.getComponent(Sprite)!;

  const fillNode = createPanel(`${name}_Fill`, Math.max(8, width - 4), Math.max(4, height - 4), HEALING_COLORS.mintPrimary, assets.whiteFrame);
  const tf = fillNode.getComponent(UITransform);
  tf?.setAnchorPoint(0, 0.5);
  fillNode.setPosition(-width / 2 + 2, 0, 0);
  const fillSprite = fillNode.getComponent(Sprite)!;
  root.addChild(fillNode);

  const maxFillW = Math.max(8, width - 4);
  const fillH = Math.max(4, height - 4);

  const refreshArt = (loader?: HealingArtLoader | null) => {
    applyHomeV2Sprite(
      trackSprite,
      loader?.getFrame('home_v2_ui_progress_track') ?? null,
      assets.whiteFrame,
      new Color(214, 210, 198, 220),
      true
    );
    applyHomeV2Sprite(
      fillSprite,
      loader?.getFrame('home_v2_ui_progress_fill') ?? null,
      assets.whiteFrame,
      HEALING_COLORS.mintPrimary,
      true
    );
  };
  refreshArt(artLoader);

  const setProgress = (ratio: number) => {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
    const w = clamped <= 0.002 ? 0 : Math.max(fillH, Math.round(maxFillW * clamped));
    fillNode.active = w > 0;
    fillNode.getComponent(UITransform)?.setContentSize(w, fillH);
  };
  setProgress(0);

  return { root, trackSprite, fillSprite, fillNode, setProgress, refreshArt };
}
