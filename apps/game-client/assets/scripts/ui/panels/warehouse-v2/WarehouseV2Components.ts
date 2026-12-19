/**
 * FE-UI-002 B1 Warehouse V2 Watercolor Component Builders (Cocos Creator 3.8.8).
 *
 * Strictly scoped to WarehousePanel.ts presentation layer:
 * - Pill buttons with optional leading hand-drawn watercolor icon & gentle breathing tween
 * - Wide V1 mint->sage->honey gradient capacity bar
 * - 2x2 illustrated fish specimen cards with intact 148x96 fish frames (240x156 source ratio),
 *   rarity-colored watercolor borders, variant aura, crown/shield/lock/tank/batch badges,
 *   weight+grade pill, special color pill, and coin+gold pill.
 */
import {
  Button,
  Color,
  HorizontalTextAlignment,
  Label,
  Node,
  Sprite,
  SpriteFrame,
  Tween,
  tween,
  UITransform,
  Vec3,
} from 'cc';
import {
  createLabel,
  createPanel,
  createUiNode,
  type UiAssets,
} from '../../CodeFirstFactory';
import { HEALING_COLORS } from '../../GameTheme';
import type { HealingArtKey, HealingArtLoader } from '../ui-kit/HealingArtLoader';
import { applyHealingSprite } from '../ui-kit/HealingComponents';
import {
  WH_V2_FISH_DISPLAY_HEIGHT,
  WH_V2_FISH_DISPLAY_WIDTH,
  WH_V2_LAYOUT,
} from './WarehouseV2LayoutSpec';

export type WhV2PillVariant = 'MINT' | 'CREAM' | 'GOLD' | 'CORAL' | 'DISABLED';

function pillArtKey(variant: WhV2PillVariant): HealingArtKey {
  switch (variant) {
    case 'MINT':
      return 'wh_v2_pill_mint';
    case 'GOLD':
      return 'wh_v2_pill_gold';
    case 'CORAL':
      return 'wh_v2_pill_coral';
    case 'DISABLED':
      return 'wh_v2_pill_disabled';
    case 'CREAM':
    default:
      return 'wh_v2_pill_cream';
  }
}

function pillFallbackColor(variant: WhV2PillVariant): Color {
  switch (variant) {
    case 'MINT':
      return new Color(62, 180, 137, 255);
    case 'GOLD':
      return new Color(242, 182, 72, 255);
    case 'CORAL':
      return new Color(228, 114, 88, 255);
    case 'DISABLED':
      return new Color(216, 208, 194, 255);
    case 'CREAM':
    default:
      return new Color(252, 247, 236, 255);
  }
}

function pillTextColor(variant: WhV2PillVariant, enabled: boolean): Color {
  if (!enabled) return new Color(118, 108, 96, 255);
  if (variant === 'CREAM') return HEALING_COLORS.espressoInk.clone();
  if (variant === 'GOLD') return new Color(74, 48, 20, 255);
  return HEALING_COLORS.buttonTextLight.clone();
}

export interface WhV2PillButtonHandle {
  readonly node: Node;
  readonly button: Button;
  readonly label: Label;
  readonly bgSprite: Sprite;
  readonly iconSprite: Sprite | null;
  setVariant(enabled: boolean, variant: WhV2PillVariant, text?: string, loader?: HealingArtLoader | null): void;
  setPulse(active: boolean): void;
  setIcon(key: HealingArtKey | null, loader?: HealingArtLoader | null): void;
  dispose(): void;
}

export function createWhV2PillButton(options: {
  readonly name: string;
  readonly text: string;
  readonly width: number;
  readonly height: number;
  readonly variant: WhV2PillVariant;
  readonly assets: UiAssets;
  readonly artLoader?: HealingArtLoader | null;
  readonly fontSize?: number;
  readonly isBold?: boolean;
  readonly iconKey?: HealingArtKey;
  readonly iconSize?: number;
  readonly onClick: () => void;
}): WhV2PillButtonHandle {
  const {
    name,
    text,
    width,
    height,
    variant,
    assets,
    artLoader,
    fontSize = 17,
    isBold = true,
    iconKey,
    iconSize = Math.min(28, height - 14),
    onClick,
  } = options;

  const node = createPanel(name, width, height, pillFallbackColor(variant), assets.whiteFrame);
  const bgSprite = node.getComponent(Sprite)!;
  applyHealingSprite(
    bgSprite,
    artLoader?.getFrame(pillArtKey(variant)) ?? null,
    assets.whiteFrame,
    pillFallbackColor(variant),
    true
  );

  const button = node.addComponent(Button);
  button.transition = Button.Transition.SCALE;
  button.zoomScale = 0.96;
  button.target = node;

  let iconSprite: Sprite | null = null;
  let activeIconKey: HealingArtKey | null = iconKey ?? null;
  const hasIcon = Boolean(iconKey);
  const textShiftX = hasIcon ? Math.round((iconSize + 6) / 2) : 0;
  const textW = Math.max(24, width - (hasIcon ? iconSize + 24 : 18));

  if (hasIcon && iconKey) {
    const icNode = createUiNode(`${name}_Icon`, iconSize, iconSize);
    icNode.setPosition(-Math.round(width / 2 - iconSize / 2 - 16), 0, 0);
    iconSprite = icNode.addComponent(Sprite);
    iconSprite.type = Sprite.Type.SIMPLE;
    iconSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    const f = artLoader?.getFrame(iconKey) ?? null;
    if (f) {
      iconSprite.spriteFrame = f;
      iconSprite.color = Color.WHITE.clone();
    } else {
      iconSprite.spriteFrame = assets.whiteFrame;
      iconSprite.color = new Color(255, 255, 255, 0);
    }
    node.addChild(icNode);
  }

  const { node: lblNode, label } = createLabel(`${name}_Label`, text, {
    fontSize,
    width: textW,
    height: Math.max(20, height - 8),
    hAlign: HorizontalTextAlignment.CENTER,
    color: pillTextColor(variant, variant !== 'DISABLED'),
    overflow: Label.Overflow.SHRINK,
    isBold,
  });
  lblNode.setPosition(textShiftX, 0, 0);
  node.addChild(lblNode);
  node.on(Button.EventType.CLICK, onClick);

  let pulsing = false;
  const setPulse = (active: boolean) => {
    if (active === pulsing) return;
    pulsing = active;
    Tween.stopAllByTarget(node);
    node.setScale(new Vec3(1, 1, 1));
    if (active) {
      tween(node)
        .repeatForever(
          tween(node)
            .to(0.7, { scale: new Vec3(1.045, 1.045, 1) }, { easing: 'sineInOut' })
            .to(0.7, { scale: new Vec3(1, 1, 1) }, { easing: 'sineInOut' })
        )
        .start();
    }
  };

  const setIcon = (nextKey: HealingArtKey | null, loader?: HealingArtLoader | null) => {
    activeIconKey = nextKey;
    if (!iconSprite) return;
    if (!nextKey) {
      iconSprite.node.active = false;
      return;
    }
    iconSprite.node.active = true;
    const f = (loader ?? artLoader)?.getFrame(nextKey) ?? null;
    if (f) {
      iconSprite.spriteFrame = f;
      iconSprite.color = Color.WHITE.clone();
    } else {
      iconSprite.spriteFrame = assets.whiteFrame;
      iconSprite.color = new Color(255, 255, 255, 0);
    }
  };

  const setVariant = (
    enabled: boolean,
    nextVariant: WhV2PillVariant,
    nextText?: string,
    loader?: HealingArtLoader | null
  ) => {
    button.interactable = enabled;
    if (nextText !== undefined) {
      label.string = nextText;
    }
    const targetVariant: WhV2PillVariant = enabled ? nextVariant : 'DISABLED';
    const effectiveLoader = loader ?? artLoader ?? null;
    applyHealingSprite(
      bgSprite,
      effectiveLoader?.getFrame(pillArtKey(targetVariant)) ?? null,
      assets.whiteFrame,
      pillFallbackColor(targetVariant),
      true
    );
    label.color = pillTextColor(targetVariant, enabled);
    if (iconSprite && activeIconKey) {
      const icf = effectiveLoader?.getFrame(activeIconKey) ?? null;
      if (icf) {
        iconSprite.spriteFrame = icf;
        iconSprite.color = (enabled ? Color.WHITE : new Color(220, 215, 206, 175)).clone();
      }
    }
  };

  return {
    node,
    button,
    label,
    bgSprite,
    iconSprite,
    setVariant,
    setPulse,
    setIcon,
    dispose: () => {
      pulsing = false;
      Tween.stopAllByTarget(node);
    },
  };
}

export interface WhV2CapacityBarHandle {
  readonly root: Node;
  setProgress(ratio: number): void;
  refreshArt(artLoader?: HealingArtLoader | null, whiteFrame?: SpriteFrame): void;
}

export function createWhV2CapacityBar(
  name: string,
  width: number,
  height: number,
  assets: UiAssets,
  artLoader?: HealingArtLoader | null
): WhV2CapacityBarHandle {
  const root = createPanel(name, width, height, new Color(248, 242, 228, 255), assets.whiteFrame);
  const trackSprite = root.getComponent(Sprite)!;
  applyHealingSprite(
    trackSprite,
    artLoader?.getFrame('wh_v2_cap_track') ?? null,
    assets.whiteFrame,
    new Color(228, 218, 200, 255),
    true
  );

  const padX = 5;
  const padY = 4;
  const fillH = Math.max(6, height - padY * 2);
  const maxFillW = Math.max(8, width - padX * 2);
  const fillNode = createPanel(`${name}_Fill`, 8, fillH, new Color(112, 198, 174, 255), assets.whiteFrame);
  const fillTf = fillNode.getComponent(UITransform)!;
  fillTf.setAnchorPoint(0, 0.5);
  fillNode.setPosition(-maxFillW / 2, 0, 0);
  const fillSprite = fillNode.getComponent(Sprite)!;
  applyHealingSprite(
    fillSprite,
    artLoader?.getFrame('wh_v2_cap_fill') ?? null,
    assets.whiteFrame,
    new Color(112, 198, 174, 255),
    false
  );
  root.addChild(fillNode);

  return {
    root,
    setProgress: (ratio: number) => {
      const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
      const w = clamped <= 0.001 ? 0 : Math.max(fillH, Math.round(maxFillW * clamped));
      fillNode.active = w > 0;
      fillTf.setContentSize(Math.max(8, w), fillH);
    },
    refreshArt: (loader, wf) => {
      const fallback = wf ?? assets.whiteFrame;
      applyHealingSprite(
        trackSprite,
        loader?.getFrame('wh_v2_cap_track') ?? null,
        fallback,
        new Color(228, 218, 200, 255),
        true
      );
      applyHealingSprite(
        fillSprite,
        loader?.getFrame('wh_v2_cap_fill') ?? null,
        fallback,
        new Color(112, 198, 174, 255),
        false
      );
    },
  };
}

export interface WhV2FishCardWidgets {
  readonly root: Node;
  readonly bgSprite: Sprite;
  readonly selectRing: Node;
  readonly auraSprite: Sprite;
  readonly fishSprite: Sprite;
  readonly crownIcon: Sprite;
  readonly shieldIcon: Sprite;
  readonly lockIcon: Sprite;
  readonly rarityLabel: Label;
  readonly statusLabel: Label;
  readonly nameLabel: Label;
  readonly gradePillBg: Sprite;
  readonly gradeLabel: Label;
  readonly colorPillNode: Node;
  readonly colorSparkleIcon: Sprite;
  readonly colorLabel: Label;
  readonly goldCoinIcon: Sprite;
  readonly goldLabel: Label;
  boundPageIdx: number;
}

export function createWhV2FishCard(
  index: number,
  assets: UiAssets,
  artLoader: HealingArtLoader | null,
  onSelect: (boundPageIdx: number) => void
): WhV2FishCardWidgets {
  const w = WH_V2_LAYOUT.cardWidth;
  const h = WH_V2_LAYOUT.cardHeight;
  const [cx, cy] = WH_V2_LAYOUT.cardOffsets[index];

  const root = createUiNode(`WhFishCard_${index}`, w, h);
  root.setPosition(cx, cy, 0);
  const btn = root.addComponent(Button);
  btn.transition = Button.Transition.SCALE;
  btn.zoomScale = 0.98;
  btn.target = root;

  // Soft selection halo behind card border
  const selectRing = createPanel(`WhFishSelRing_${index}`, w + 6, h + 6, new Color(62, 180, 137, 130), assets.whiteFrame);
  selectRing.active = false;
  root.addChild(selectRing);

  const bgNode = createPanel(`WhFishCardBg_${index}`, w, h, HEALING_COLORS.creamPaper, assets.whiteFrame);
  const bgSprite = bgNode.getComponent(Sprite)!;
  applyHealingSprite(
    bgSprite,
    artLoader?.getFrame('wh_v2_card_common') ?? null,
    assets.whiteFrame,
    HEALING_COLORS.creamPaper,
    true
  );
  root.addChild(bgNode);

  // Variant iridescent watercolor aura behind fish
  const auraNode = createUiNode(`WhFishAura_${index}`, 186, 118);
  auraNode.setPosition(0, 14, 0);
  const auraSprite = auraNode.addComponent(Sprite);
  auraSprite.type = Sprite.Type.SIMPLE;
  auraSprite.sizeMode = Sprite.SizeMode.CUSTOM;
  const auraFrame = artLoader?.getFrame('wh_v2_aura_variant') ?? null;
  if (auraFrame) auraSprite.spriteFrame = auraFrame;
  auraNode.active = false;
  root.addChild(auraNode);

  // Intact fish specimen sprite (exact 148x96 matching 240x156 source ratio — zero crop/stretch!)
  const spNode = createUiNode(`WhFishArt_${index}`, WH_V2_FISH_DISPLAY_WIDTH, WH_V2_FISH_DISPLAY_HEIGHT);
  spNode.setPosition(0, 14, 0);
  const fishSprite = spNode.addComponent(Sprite);
  fishSprite.type = Sprite.Type.SIMPLE;
  fishSprite.sizeMode = Sprite.SizeMode.CUSTOM;
  fishSprite.spriteFrame = assets.whiteFrame;
  fishSprite.color = HEALING_COLORS.mintPrimary.clone();
  root.addChild(spNode);

  // Top-left: optional crown/shield icons + UI-R03 rarity text
  const crownNode = createUiNode(`WhFishCrown_${index}`, 26, 26);
  crownNode.setPosition(-140, 72, 0);
  const crownIcon = crownNode.addComponent(Sprite);
  crownIcon.type = Sprite.Type.SIMPLE;
  crownIcon.sizeMode = Sprite.SizeMode.CUSTOM;
  crownNode.active = false;
  root.addChild(crownNode);

  const shieldNode = createUiNode(`WhFishShield_${index}`, 24, 24);
  shieldNode.setPosition(-114, 72, 0);
  const shieldIcon = shieldNode.addComponent(Sprite);
  shieldIcon.type = Sprite.Type.SIMPLE;
  shieldIcon.sizeMode = Sprite.SizeMode.CUSTOM;
  shieldNode.active = false;
  root.addChild(shieldNode);

  const { node: rNode, label: rarityLabel } = createLabel(`WhFishRarity_${index}`, '', {
    fontSize: 14,
    width: 112,
    height: 22,
    color: HEALING_COLORS.mintDeep,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  rNode.setPosition(-68, 72, 0);
  root.addChild(rNode);

  // Top-right: status label + optional lock icon
  const { node: stNode, label: statusLabel } = createLabel(`WhFishStatus_${index}`, '', {
    fontSize: 13,
    width: 112,
    height: 22,
    hAlign: HorizontalTextAlignment.RIGHT,
    color: HEALING_COLORS.mutedInk,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  stNode.setPosition(86, 72, 0);
  root.addChild(stNode);

  const lockNode = createUiNode(`WhFishLock_${index}`, 22, 22);
  lockNode.setPosition(142, 72, 0);
  const lockIcon = lockNode.addComponent(Sprite);
  lockIcon.type = Sprite.Type.SIMPLE;
  lockIcon.sizeMode = Sprite.SizeMode.CUSTOM;
  lockNode.active = false;
  root.addChild(lockNode);

  // Bottom-left: Species name
  const { node: nNode, label: nameLabel } = createLabel(`WhFishName_${index}`, '', {
    fontSize: 20,
    width: 186,
    height: 26,
    color: HEALING_COLORS.espressoInk,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  nNode.setPosition(-58, -42, 0);
  root.addChild(nNode);

  // Bottom-left pill: Weight + Weight Grade (kept strictly distinct from species rarity per UI-R03)
  const gradePillNode = createPanel(`WhFishGradePill_${index}`, 166, 26, new Color(236, 246, 232, 255), assets.whiteFrame);
  gradePillNode.setPosition(-68, -70, 0);
  const gradePillBg = gradePillNode.getComponent(Sprite)!;
  const { node: gNode, label: gradeLabel } = createLabel(`WhFishGrade_${index}`, '', {
    fontSize: 14,
    width: 158,
    height: 22,
    hAlign: HorizontalTextAlignment.CENTER,
    color: HEALING_COLORS.espressoInk,
    overflow: Label.Overflow.SHRINK,
  });
  gradePillNode.addChild(gNode);
  root.addChild(gradePillNode);

  // Bottom-right top: Optional special variant color pill with sparkle icon
  const colorPillNode = createPanel(`WhFishColorPill_${index}`, 114, 24, new Color(252, 244, 224, 255), assets.whiteFrame);
  colorPillNode.setPosition(94, -40, 0);
  const colorSparkleNode = createUiNode(`WhFishSparkle_${index}`, 18, 18);
  colorSparkleNode.setPosition(-44, 0, 0);
  const colorSparkleIcon = colorSparkleNode.addComponent(Sprite);
  colorSparkleIcon.type = Sprite.Type.SIMPLE;
  colorSparkleIcon.sizeMode = Sprite.SizeMode.CUSTOM;
  colorPillNode.addChild(colorSparkleNode);
  const { node: cNode, label: colorLabel } = createLabel(`WhFishColorText_${index}`, '', {
    fontSize: 13,
    width: 82,
    height: 20,
    hAlign: HorizontalTextAlignment.CENTER,
    color: new Color(152, 102, 28, 255),
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  cNode.setPosition(8, 0, 0);
  colorPillNode.addChild(cNode);
  colorPillNode.active = false;
  root.addChild(colorPillNode);

  // Bottom-right: Gold pill with coin icon
  const goldPillNode = createPanel(`WhFishGoldPill_${index}`, 116, 28, new Color(252, 240, 206, 255), assets.whiteFrame);
  goldPillNode.setPosition(94, -70, 0);
  const coinNode = createUiNode(`WhFishCoin_${index}`, 20, 20);
  coinNode.setPosition(-42, 0, 0);
  const goldCoinIcon = coinNode.addComponent(Sprite);
  goldCoinIcon.type = Sprite.Type.SIMPLE;
  goldCoinIcon.sizeMode = Sprite.SizeMode.CUSTOM;
  goldPillNode.addChild(coinNode);

  const { node: goNode, label: goldLabel } = createLabel(`WhFishGold_${index}`, '', {
    fontSize: 16,
    width: 78,
    height: 24,
    hAlign: HorizontalTextAlignment.CENTER,
    color: new Color(96, 62, 18, 255),
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  goNode.setPosition(10, 0, 0);
  goldPillNode.addChild(goNode);
  root.addChild(goldPillNode);

  const widget: WhV2FishCardWidgets = {
    root,
    bgSprite,
    selectRing,
    auraSprite,
    fishSprite,
    crownIcon,
    shieldIcon,
    lockIcon,
    rarityLabel,
    statusLabel,
    nameLabel,
    gradePillBg,
    gradeLabel,
    colorPillNode,
    colorSparkleIcon,
    colorLabel,
    goldCoinIcon,
    goldLabel,
    boundPageIdx: -1,
  };

  root.on(Button.EventType.CLICK, () => {
    if (widget.boundPageIdx >= 0) {
      onSelect(widget.boundPageIdx);
    }
  });

  return widget;
}
