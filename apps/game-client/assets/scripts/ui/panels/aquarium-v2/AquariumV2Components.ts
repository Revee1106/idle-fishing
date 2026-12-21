/**
 * FE-UI-002 B3 Aquarium V2 Watercolor Component Builders (Cocos Creator 3.8.8).
 *
 * Strictly scoped to AquariumPanel.ts presentation layer:
 * - Watercolor pill tank slot tabs (active honey-gold, idle cream, dashed unowned)
 * - Oak/coastal/abyssal wood-framed glass tank showcase stage with pure cosmetic
 *   rising bubble particles and gentle sine swimming for up to 4 real in-tank fish
 *   (intact 240:156 aspect ratio, zero baked fish/text, zero ornamental yields).
 * - 3 illustrated fish specimen cards with lock/shield/special-color badges.
 */
import {
  Button,
  Color,
  HorizontalTextAlignment,
  Label,
  Node,
  Sprite,
  Tween,
  tween,
  Vec3,
} from 'cc';
import type { PublicFish } from '@idle-fishing/contracts';
import {
  createLabel,
  createPanel,
  createUiNode,
  type UiAssets,
} from '../../CodeFirstFactory';
import { GRADE_TOKENS, HEALING_COLORS, localizeKey } from '../../GameTheme';
import type { HealingArtKey, HealingArtLoader } from '../ui-kit/HealingArtLoader';
import { applyHealingSprite } from '../ui-kit/HealingComponents';
import { AQ_V2_LAYOUT, formatFishProtectionTag } from './AquariumV2LayoutSpec';

export type AqTabVisual = 'ACTIVE' | 'IDLE' | 'DASHED';

export interface AqV2SlotTabHandle {
  readonly node: Node;
  readonly button: Button;
  readonly bgSprite: Sprite;
  readonly iconSprite: Sprite;
  readonly label: Label;
  setState(
    visual: AqTabVisual,
    enabled: boolean,
    text: string,
    iconKey: HealingArtKey | null,
    loader: HealingArtLoader | null,
    whiteFrame: UiAssets['whiteFrame']
  ): void;
}

export function createAqV2SlotTab(options: {
  readonly name: string;
  readonly text: string;
  readonly width: number;
  readonly height: number;
  readonly assets: UiAssets;
  readonly artLoader: HealingArtLoader | null;
  readonly onClick: () => void;
}): AqV2SlotTabHandle {
  const { name, text, width, height, assets, artLoader, onClick } = options;
  const node = createPanel(name, width, height, new Color(255, 251, 242, 255), assets.whiteFrame);
  const bgSprite = node.getComponent(Sprite)!;
  applyHealingSprite(bgSprite, artLoader?.getFrame('aq_v2_tab_idle') ?? null, assets.whiteFrame, new Color(255, 251, 242, 255), true);

  const button = node.addComponent(Button);
  button.transition = Button.Transition.SCALE;
  button.zoomScale = 0.96;
  button.target = node;
  node.on(Button.EventType.CLICK, () => {
    if (!button.interactable) return;
    onClick();
  });

  const icNode = createUiNode(`${name}_Icon`, 22, 22);
  icNode.setPosition(-Math.round(width / 2 - 18), 0, 0);
  const iconSprite = icNode.addComponent(Sprite);
  iconSprite.type = Sprite.Type.SIMPLE;
  iconSprite.sizeMode = Sprite.SizeMode.CUSTOM;
  icNode.active = false;
  node.addChild(icNode);

  const { node: lNode, label } = createLabel(`${name}_Label`, text, {
    fontSize: 15,
    width: width - 38,
    height: 26,
    hAlign: HorizontalTextAlignment.CENTER,
    color: HEALING_COLORS.espressoInk,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  lNode.setPosition(6, 0, 0);
  node.addChild(lNode);

  return {
    node,
    button,
    bgSprite,
    iconSprite,
    label,
    setState(visual, enabled, nextText, iconKey, loader, whiteFrame) {
      button.interactable = enabled;
      const artKey: HealingArtKey =
        visual === 'ACTIVE' ? 'aq_v2_tab_active' : visual === 'DASHED' ? 'aq_v2_tab_dashed' : 'aq_v2_tab_idle';
      const fallback =
        visual === 'ACTIVE'
          ? new Color(254, 244, 214, 255)
          : visual === 'DASHED'
            ? new Color(244, 238, 226, 225)
            : new Color(255, 251, 242, 255);
      applyHealingSprite(bgSprite, loader?.getFrame(artKey) ?? null, whiteFrame, fallback, true);
      label.string = nextText;
      label.color =
        visual === 'ACTIVE'
          ? new Color(92, 60, 18, 255)
          : visual === 'DASHED'
            ? HEALING_COLORS.mutedInk.clone()
            : HEALING_COLORS.espressoInk.clone();
      const icFrame = iconKey ? loader?.getFrame(iconKey) ?? null : null;
      if (icFrame) {
        iconSprite.node.active = true;
        iconSprite.spriteFrame = icFrame;
        iconSprite.color = Color.WHITE.clone();
        lNode.setPosition(10, 0, 0);
      } else {
        iconSprite.node.active = false;
        lNode.setPosition(0, 0, 0);
      }
    },
  };
}

export interface AqV2FishCardWidgets {
  readonly root: Node;
  readonly bgSprite: Sprite;
  readonly wellSprite: Sprite;
  readonly sprite: Sprite;
  readonly nameLabel: Label;
  readonly metaLabel: Label;
  readonly badgeLabel: Label;
  readonly lockSprite: Sprite;
  readonly shieldSprite: Sprite;
  readonly auraSprite: Sprite;
  boundFish: PublicFish | null;
  applyFish(
    fish: PublicFish | null,
    selected: boolean,
    hasActiveTank: boolean,
    isFirstSlot: boolean,
    artKey: HealingArtKey,
    loader: HealingArtLoader | null,
    whiteFrame: UiAssets['whiteFrame']
  ): void;
}

export function createAqV2FishCard(options: {
  readonly index: number;
  readonly assets: UiAssets;
  readonly artLoader: HealingArtLoader | null;
  readonly onSelect: (index: number) => void;
}): AqV2FishCardWidgets {
  const { index, assets, artLoader, onSelect } = options;
  const root = createPanel(
    `AqFishCard_${index}`,
    AQ_V2_LAYOUT.cardWidth,
    AQ_V2_LAYOUT.cardHeight,
    new Color(255, 251, 242, 255),
    assets.whiteFrame
  );
  const bgSprite = root.getComponent(Sprite)!;
  applyHealingSprite(bgSprite, artLoader?.getFrame('aq_v2_fish_card') ?? null, assets.whiteFrame, new Color(255, 251, 242, 255), true);

  const btn = root.addComponent(Button);
  btn.transition = Button.Transition.SCALE;
  btn.zoomScale = 0.96;
  btn.target = root;

  // Soft circular-ish recessed backing well matching UI-001 04-aquarium.png
  const wellNode = createPanel(`AqFishWell_${index}`, 116, 68, new Color(243, 236, 222, 255), assets.whiteFrame);
  wellNode.setPosition(0, 22, 0);
  const wellSprite = wellNode.getComponent(Sprite)!;
  applyHealingSprite(wellSprite, artLoader?.getFrame('gear_v2_icon_well') ?? null, assets.whiteFrame, new Color(243, 236, 222, 255), true);
  root.addChild(wellNode);

  // Variant sparkle aura
  const auraNode = createUiNode(`AqFishAura_${index}`, 110, 68);
  auraNode.setPosition(0, 22, 0);
  const auraSprite = auraNode.addComponent(Sprite);
  auraSprite.type = Sprite.Type.SIMPLE;
  auraSprite.sizeMode = Sprite.SizeMode.CUSTOM;
  auraNode.active = false;
  root.addChild(auraNode);

  // Exact 1.54:1 intact fish sprite (96x62)
  const spNode = createUiNode(`AqFishArt_${index}`, AQ_V2_LAYOUT.cardFishWidth, AQ_V2_LAYOUT.cardFishHeight);
  spNode.setPosition(0, 22, 0);
  const sprite = spNode.addComponent(Sprite);
  sprite.type = Sprite.Type.SIMPLE;
  sprite.sizeMode = Sprite.SizeMode.CUSTOM;
  sprite.spriteFrame = assets.whiteFrame;
  root.addChild(spNode);

  // Lock & shield icons (top-right corner)
  const lockNode = createUiNode(`AqFishLock_${index}`, 22, 22);
  lockNode.setPosition(86, 46, 0);
  const lockSprite = lockNode.addComponent(Sprite);
  lockSprite.type = Sprite.Type.SIMPLE;
  lockSprite.sizeMode = Sprite.SizeMode.CUSTOM;
  lockNode.active = false;
  root.addChild(lockNode);

  const shieldNode = createUiNode(`AqFishShield_${index}`, 22, 22);
  shieldNode.setPosition(62, 46, 0);
  const shieldSprite = shieldNode.addComponent(Sprite);
  shieldSprite.type = Sprite.Type.SIMPLE;
  shieldSprite.sizeMode = Sprite.SizeMode.CUSTOM;
  shieldNode.active = false;
  root.addChild(shieldNode);

  // Protection/variant mini tag (top-left corner)
  const { node: bNode, label: badgeLabel } = createLabel(`AqFishBadge_${index}`, '', {
    fontSize: 12,
    width: 94,
    height: 18,
    hAlign: HorizontalTextAlignment.LEFT,
    color: new Color(184, 108, 22, 255),
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  bNode.setPosition(-50, 48, 0);
  root.addChild(bNode);

  const { node: nNode, label: nameLabel } = createLabel(`AqFishName_${index}`, '', {
    fontSize: 16,
    width: 196,
    height: 24,
    hAlign: HorizontalTextAlignment.CENTER,
    color: HEALING_COLORS.espressoInk,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  nNode.setPosition(0, -24, 0);
  root.addChild(nNode);

  const { node: mNode, label: metaLabel } = createLabel(`AqFishMeta_${index}`, '', {
    fontSize: 13,
    width: 196,
    height: 22,
    hAlign: HorizontalTextAlignment.CENTER,
    color: HEALING_COLORS.mutedInk,
    overflow: Label.Overflow.SHRINK,
  });
  mNode.setPosition(0, -48, 0);
  root.addChild(mNode);

  const widget: AqV2FishCardWidgets = {
    root,
    bgSprite,
    wellSprite,
    sprite,
    nameLabel,
    metaLabel,
    badgeLabel,
    lockSprite,
    shieldSprite,
    auraSprite,
    boundFish: null,
    applyFish(fish, selected, hasActiveTank, isFirstSlot, artKey, loader, whiteFrame) {
      widget.boundFish = fish;
      applyHealingSprite(wellSprite, loader?.getFrame('gear_v2_icon_well') ?? null, whiteFrame, new Color(243, 236, 222, 255), true);
      if (!fish) {
        applyHealingSprite(bgSprite, loader?.getFrame('aq_v2_fish_card') ?? null, whiteFrame, new Color(245, 240, 230, 255), true);
        applyHealingSprite(sprite, loader?.getFrame('col_v2_silhouette_fish') ?? loader?.getFrame('fish_carp') ?? null, whiteFrame, new Color(190, 184, 174, 110), false);
        sprite.color = new Color(196, 190, 180, 95);
        auraSprite.node.active = false;
        lockSprite.node.active = false;
        shieldSprite.node.active = false;
        badgeLabel.string = '';
        nameLabel.string = isFirstSlot && !hasActiveTank ? '需先购缸' : '展示空位';
        nameLabel.color = HEALING_COLORS.mutedInk.clone();
        metaLabel.string = hasActiveTank ? '可从鱼护移入适配鱼' : '购置鱼缸后开放展示';
        return;
      }
      const cardArt: HealingArtKey = selected ? 'aq_v2_fish_card_sel' : 'aq_v2_fish_card';
      applyHealingSprite(bgSprite, loader?.getFrame(cardArt) ?? null, whiteFrame, selected ? HEALING_COLORS.mintTint : new Color(255, 251, 242, 255), true);
      applyHealingSprite(sprite, loader?.getFrame(artKey) ?? null, whiteFrame, HEALING_COLORS.mintPrimary, false);
      sprite.color = Color.WHITE.clone();

      const isVariant = fish.colorId !== 'normal';
      const auraFrame = isVariant ? loader?.getFrame('wh_v2_aura_variant') ?? null : null;
      if (auraFrame) {
        auraSprite.node.active = true;
        auraSprite.spriteFrame = auraFrame;
        auraSprite.color = new Color(255, 255, 255, 210);
      } else {
        auraSprite.node.active = false;
      }

      const lockFrame = fish.manualLocked ? loader?.getFrame('wh_v2_icon_lock') ?? null : null;
      lockSprite.node.active = Boolean(lockFrame);
      if (lockFrame) {
        lockSprite.spriteFrame = lockFrame;
        lockSprite.color = Color.WHITE.clone();
      }
      const shieldFrame = fish.protected ? loader?.getFrame('wh_v2_icon_shield') ?? null : null;
      shieldSprite.node.active = Boolean(shieldFrame);
      if (shieldFrame) {
        shieldSprite.spriteFrame = shieldFrame;
        shieldSprite.color = Color.WHITE.clone();
      }

      const protTag = formatFishProtectionTag(fish);
      const colorBadge = isVariant ? `✦${localizeKey(fish.colorId)}` : '';
      badgeLabel.string = [colorBadge, protTag].filter(Boolean).join(' ');
      badgeLabel.color = isVariant ? new Color(192, 112, 18, 255) : new Color(46, 134, 102, 255);

      nameLabel.string = `${selected ? '▶ ' : ''}${localizeKey(fish.nameKey)}`;
      nameLabel.color = HEALING_COLORS.espressoInk.clone();
      metaLabel.string = `${fish.weightG}g · ${GRADE_TOKENS[fish.grade].label}`;
    },
  };

  root.on(Button.EventType.CLICK, () => {
    if (!widget.boundFish) return;
    onSelect(index);
  });
  return widget;
}

/**
 * Pure cosmetic gentle rising bubble animation inside the glass aquarium.
 * Always cleaned up via `stopAqBubbleTweens`.
 */
export function startAqBubbleTweens(bubbles: readonly Node[]): void {
  const baseX = [-210, -82, 48, 178, 240];
  const durations = [3.6, 4.3, 3.9, 4.6, 3.4];
  for (let i = 0; i < bubbles.length; i += 1) {
    const b = bubbles[i];
    Tween.stopAllByTarget(b);
    const x = baseX[i % baseX.length];
    const d = durations[i % durations.length];
    const startY = -96 + (i % 3) * 20;
    const endY = 92;
    b.setPosition(x, startY, 0);
    b.setScale(0.75 + (i % 3) * 0.16, 0.75 + (i % 3) * 0.16, 1);
    tween(b)
      .repeatForever(
        tween()
          .to(0.02, { position: new Vec3(x, startY, 0) })
          .to(d * 0.5, { position: new Vec3(x + (i % 2 === 0 ? 8 : -8), (startY + endY) * 0.5, 0) }, { easing: 'sineInOut' })
          .to(d * 0.5, { position: new Vec3(x + (i % 2 === 0 ? -4 : 4), endY, 0) }, { easing: 'sineInOut' })
          .to(0.25 + (i % 2) * 0.35, { position: new Vec3(x, endY + 4, 0) })
      )
      .start();
  }
}

export function stopAqBubbleTweens(bubbles: readonly Node[]): void {
  for (const b of bubbles) {
    Tween.stopAllByTarget(b);
  }
}
