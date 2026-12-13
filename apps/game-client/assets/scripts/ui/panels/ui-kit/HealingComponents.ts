/**
 * FE-UI-001 Reusable Healing Storybook UI Component Builders (Cocos Creator 3.8.8).
 *
 * Lightweight 2D node factories supporting both 9-slice real PNG SpriteFrames
 * (via `HealingArtLoader`) and crisp rounded `Sprite` fallback styling.
 */
import {
  Button,
  Color,
  HorizontalTextAlignment,
  Label,
  Node,
  Sprite,
  SpriteFrame,
  UIOpacity,
  UITransform,
  Vec3,
  tween,
} from 'cc';
import {
  createLabel,
  createPanel,
  createUiNode,
  type ButtonHandle,
  type UiAssets,
} from '../../CodeFirstFactory';
import { GAME_THEME, HEALING_COLORS } from '../../GameTheme';
import type { HealingArtKey, HealingArtLoader } from './HealingArtLoader';

export function applyHealingSprite(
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

export interface HealingCardHandle {
  readonly node: Node;
  readonly bgSprite: Sprite;
  readonly borderNode: Node | null;
  refreshArt(artLoader?: HealingArtLoader | null, tintOverride?: Color | null): void;
}

export function createHealingCard(
  name: string,
  width: number,
  height: number,
  assets: UiAssets,
  artLoader?: HealingArtLoader | null,
  variant: 'CREAM' | 'WELL' | 'PILL' | 'WOOD' = 'CREAM'
): HealingCardHandle {
  const artKey: HealingArtKey =
    variant === 'WELL'
      ? 'ui_well_linen'
      : variant === 'PILL'
        ? 'ui_pill_frosted'
        : variant === 'WOOD'
          ? 'ui_signpost_wood'
          : 'ui_card_cream';
  const fallbackColor =
    variant === 'WELL'
      ? GAME_THEME.cardAltBg
      : variant === 'PILL'
        ? GAME_THEME.headerBg
        : variant === 'WOOD'
          ? HEALING_COLORS.woodSignpost
          : HEALING_COLORS.creamPaper;

  const node = createPanel(name, width, height, fallbackColor, assets.whiteFrame);
  const bgSprite = node.getComponent(Sprite)!;
  const refreshArt = (loader?: HealingArtLoader | null, tintOverride?: Color | null) => {
    const frame = loader?.getFrame(artKey) ?? null;
    applyHealingSprite(bgSprite, frame, assets.whiteFrame, tintOverride ?? fallbackColor, true);
    if (frame && tintOverride) {
      bgSprite.color = tintOverride.clone();
    }
  };
  refreshArt(artLoader);

  return { node, bgSprite, borderNode: null, refreshArt };
}

export type HealingBtnVariant = 'MINT' | 'GOLD' | 'CORAL' | 'NEUTRAL' | 'DISABLED';

export function resolveButtonArtKey(variant: HealingBtnVariant): HealingArtKey {
  switch (variant) {
    case 'MINT':
      return 'ui_btn_mint';
    case 'GOLD':
      return 'ui_btn_gold';
    case 'CORAL':
      return 'ui_btn_coral';
    case 'DISABLED':
      return 'ui_btn_disabled';
    case 'NEUTRAL':
    default:
      return 'ui_btn_neutral';
  }
}

export function resolveButtonFallbackColor(variant: HealingBtnVariant): Color {
  switch (variant) {
    case 'MINT':
      return GAME_THEME.primaryBtn;
    case 'GOLD':
      return GAME_THEME.warnBtn;
    case 'CORAL':
      return GAME_THEME.dangerBtn;
    case 'DISABLED':
      return GAME_THEME.disabledBtn;
    case 'NEUTRAL':
    default:
      return GAME_THEME.neutralBtn;
  }
}

export interface HealingButtonHandle extends ButtonHandle {
  readonly bgSprite: Sprite;
  setVariant(enabled: boolean, activeVariant: HealingBtnVariant, text?: string): void;
}

export function createHealingButton(
  name: string,
  text: string,
  width: number,
  height: number,
  variant: HealingBtnVariant,
  assets: UiAssets,
  onClick: () => void,
  fontSize = 22,
  artLoader?: HealingArtLoader | null
): HealingButtonHandle {
  const node = createPanel(name, width, height, resolveButtonFallbackColor(variant), assets.whiteFrame);
  const bgSprite = node.getComponent(Sprite)!;
  const frame = artLoader?.getFrame(resolveButtonArtKey(variant)) ?? null;
  applyHealingSprite(bgSprite, frame, assets.whiteFrame, resolveButtonFallbackColor(variant), true);

  const btn = node.addComponent(Button);
  btn.transition = Button.Transition.SCALE;
  btn.zoomScale = 0.96;
  btn.target = node;

  const { node: lblNode, label } = createLabel(`${name}_Label`, text, {
    fontSize,
    width: Math.max(40, width - 20),
    height: Math.max(24, height - 10),
    hAlign: HorizontalTextAlignment.CENTER,
    color: variant === 'DISABLED' ? HEALING_COLORS.espressoInk : HEALING_COLORS.buttonTextLight,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  node.addChild(lblNode);
  node.on(Button.EventType.CLICK, onClick);

  const setVariant = (enabled: boolean, activeVariant: HealingBtnVariant, nextText?: string) => {
    btn.interactable = enabled;
    if (nextText !== undefined) {
      label.string = nextText;
    }
    const targetVariant: HealingBtnVariant = enabled ? activeVariant : 'DISABLED';
    const nextFrame = artLoader?.getFrame(resolveButtonArtKey(targetVariant)) ?? null;
    applyHealingSprite(bgSprite, nextFrame, assets.whiteFrame, resolveButtonFallbackColor(targetVariant), true);
    label.color = (enabled ? HEALING_COLORS.buttonTextLight : HEALING_COLORS.espressoInk).clone();
  };

  return { node, label, button: btn, trigger: onClick, bgSprite, setVariant };
}

export interface HealingProgressHandle {
  readonly root: Node;
  readonly fillNode: Node;
  readonly trackWidth: number;
  readonly trackHeight: number;
  setProgress(ratio: number): void;
  refreshArt(artLoader?: HealingArtLoader | null, whiteFrame?: SpriteFrame): void;
}

export function createHealingProgressBar(
  name: string,
  width: number,
  height: number,
  assets: UiAssets,
  artLoader?: HealingArtLoader | null
): HealingProgressHandle {
  const root = createPanel(name, width, height, GAME_THEME.progressTrack, assets.whiteFrame);
  const trackSprite = root.getComponent(Sprite)!;
  applyHealingSprite(
    trackSprite,
    artLoader?.getFrame('ui_progress_track') ?? null,
    assets.whiteFrame,
    GAME_THEME.progressTrack,
    true
  );

  const fillPad = 3;
  const fillH = Math.max(4, height - fillPad * 2);
  const fillNode = createPanel(`${name}_Fill`, 4, fillH, GAME_THEME.progressFill, assets.whiteFrame);
  const fillTf = fillNode.getComponent(UITransform)!;
  fillTf.setAnchorPoint(0, 0.5);
  fillNode.setPosition(-(width - fillPad * 2) / 2, 0, 0);
  const fillSprite = fillNode.getComponent(Sprite)!;
  applyHealingSprite(
    fillSprite,
    artLoader?.getFrame('ui_progress_fill') ?? null,
    assets.whiteFrame,
    GAME_THEME.progressFill,
    true
  );
  root.addChild(fillNode);

  const maxFillW = Math.max(4, width - fillPad * 2);

  return {
    root,
    fillNode,
    trackWidth: width,
    trackHeight: height,
    setProgress: (ratio: number) => {
      const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
      const w = clamped <= 0.001 ? 0 : Math.max(fillH, Math.round(maxFillW * clamped));
      fillNode.active = w > 0;
      fillTf.setContentSize(Math.max(4, w), fillH);
    },
    refreshArt: (loader, wf) => {
      const fallback = wf ?? assets.whiteFrame;
      applyHealingSprite(
        trackSprite,
        loader?.getFrame('ui_progress_track') ?? null,
        fallback,
        GAME_THEME.progressTrack,
        true
      );
      applyHealingSprite(
        fillSprite,
        loader?.getFrame('ui_progress_fill') ?? null,
        fallback,
        GAME_THEME.progressFill,
        true
      );
    },
  };
}

export interface NavTabButtonHandle extends ButtonHandle {
  readonly bgNode: Node;
  readonly bgSprite: Sprite;
  readonly iconSprite: Sprite;
  readonly badgeNode: Node;
  setActiveVisual(active: boolean, enabled: boolean, showBadge: boolean, artLoader?: HealingArtLoader | null): void;
}

export function createNavTabButton(
  nodeName: string,
  labelText: string,
  iconKey: HealingArtKey,
  width: number,
  height: number,
  assets: UiAssets,
  onClick: () => void,
  artLoader?: HealingArtLoader | null
): NavTabButtonHandle {
  // Root node carries UITransform + Button ONLY (no UIRenderer/Sprite whose alpha=0 would multiply child opacity to 0 in Cocos).
  const node = createUiNode(nodeName, width, height);
  const btn = node.addComponent(Button);
  btn.transition = Button.Transition.SCALE;
  btn.zoomScale = 0.95;
  btn.target = node;

  const bgNode = createPanel(`${nodeName}_Bg`, Math.max(24, width - 8), Math.max(24, height - 8), HEALING_COLORS.mintTint, assets.whiteFrame);
  const bgSprite = bgNode.getComponent(Sprite)!;
  bgNode.active = false;
  node.addChild(bgNode);

  const iconSize = Math.min(44, Math.round(height * 0.42));
  const iconNode = createUiNode(`${nodeName}_Icon`, iconSize, iconSize);
  const iconSprite = iconNode.addComponent(Sprite);
  iconSprite.type = Sprite.Type.SIMPLE;
  iconSprite.sizeMode = Sprite.SizeMode.CUSTOM;
  const initIcon = artLoader?.getFrame(iconKey) ?? null;
  iconSprite.spriteFrame = initIcon ?? assets.whiteFrame;
  iconSprite.color = initIcon ? Color.WHITE.clone() : HEALING_COLORS.espressoInk.clone();
  iconNode.setPosition(0, Math.round(height * 0.16), 0);
  node.addChild(iconNode);

  const { node: lblNode, label } = createLabel(`${nodeName}_Label`, labelText, {
    fontSize: 20,
    width: width - 8,
    height: 28,
    hAlign: HorizontalTextAlignment.CENTER,
    color: HEALING_COLORS.espressoInk,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  lblNode.setPosition(0, -Math.round(height * 0.24), 0);
  node.addChild(lblNode);

  const badgeNode = createPanel(`${nodeName}_Badge`, 14, 14, HEALING_COLORS.apricotCoral, assets.whiteFrame);
  badgeNode.setPosition(Math.round(width * 0.25), Math.round(height * 0.28), 0);
  badgeNode.active = false;
  node.addChild(badgeNode);

  node.on(Button.EventType.CLICK, onClick);

  const setActiveVisual = (
    active: boolean,
    enabled: boolean,
    showBadge: boolean,
    loader?: HealingArtLoader | null
  ) => {
    btn.interactable = enabled;
    badgeNode.active = showBadge;
    const iconFrame = loader?.getFrame(iconKey) ?? null;
    if (iconFrame) {
      iconSprite.spriteFrame = iconFrame;
      iconSprite.color = (enabled ? Color.WHITE : new Color(175, 168, 160, 195)).clone();
    } else {
      iconSprite.spriteFrame = assets.whiteFrame;
      iconSprite.color = (!enabled
        ? HEALING_COLORS.mutedInk
        : active
          ? HEALING_COLORS.mintDeep
          : HEALING_COLORS.espressoInk
      ).clone();
    }

    if (!enabled) {
      bgNode.active = true;
      applyHealingSprite(
        bgSprite,
        loader?.getFrame('ui_btn_disabled') ?? null,
        assets.whiteFrame,
        GAME_THEME.disabledBtn,
        true
      );
      label.color = HEALING_COLORS.mutedInk.clone();
      return;
    }

    if (active) {
      bgNode.active = true;
      const pillFrame = loader?.getFrame('ui_pill_frosted') ?? null;
      applyHealingSprite(
        bgSprite,
        pillFrame,
        assets.whiteFrame,
        HEALING_COLORS.mintTint,
        true
      );
      if (pillFrame) {
        bgSprite.color = new Color(216, 245, 234, 255);
      }
      label.color = HEALING_COLORS.mintDeep.clone();
    } else {
      bgNode.active = false;
      label.color = HEALING_COLORS.espressoInk.clone();
    }
  };

  return { node, label, button: btn, trigger: onClick, bgNode, bgSprite, iconSprite, badgeNode, setActiveVisual };
}

export function playToastPopIn(node: Node): void {
  let op = node.getComponent(UIOpacity);
  if (!op) op = node.addComponent(UIOpacity);
  op.opacity = 0;
  node.setScale(new Vec3(0.9, 0.9, 1));
  tween(op).stop().to(0.22, { opacity: 255 }).start();
  tween(node).stop().to(0.26, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
}
