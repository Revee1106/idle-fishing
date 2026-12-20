/**
 * FE-UI-002 B2 Gear & Region V2 Watercolor Component Builders (Cocos Creator 3.8.8).
 *
 * Strictly scoped to GearAndRegionPanel.ts presentation layer:
 * - Hand-crafted isometric spot bobber pin & floating mint/cream pill
 * - Recessed linen icon well + crisp watercolor rod/line/bait equipment row card
 *   with clear "当前生效" vs "待应用" badge separation
 * - Clean storybook pill buttons reusing B1 watercolor 9-slice pill textures
 */
import {
  Button,
  Color,
  HorizontalTextAlignment,
  Label,
  Node,
  Sprite,
  UITransform,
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
import { GEAR_V2_LAYOUT } from './GearV2LayoutSpec';

export interface GearV2EquipRowWidgets {
  readonly cardNode: Node;
  readonly cardBg: Sprite;
  readonly iconWellSprite: Sprite;
  readonly iconSprite: Sprite;
  readonly titleLabel: Label;
  readonly specLabel: Label;
  readonly badgeBg: Sprite;
  readonly badgeLabel: Label;
  readonly btnCycleNode: Node;
  readonly btnCycle: Button;
  readonly btnCycleBg: Sprite;
  readonly btnCycleLabel: Label;
  setDraftHighlight(isDraft: boolean, isOwned: boolean, loader: HealingArtLoader | null, whiteFrame: UiAssets['whiteFrame']): void;
  setIcon(key: HealingArtKey, loader: HealingArtLoader | null, whiteFrame: UiAssets['whiteFrame']): void;
}

export function createGearV2EquipRow(options: {
  readonly cardName: string;
  readonly btnName: string;
  readonly btnLabel: string;
  readonly initialIconKey: HealingArtKey;
  readonly assets: UiAssets;
  readonly artLoader: HealingArtLoader | null;
  readonly onCycle: () => void;
}): GearV2EquipRowWidgets {
  const { cardName, btnName, btnLabel, initialIconKey, assets, artLoader, onCycle } = options;

  const cardNode = createPanel(
    cardName,
    GEAR_V2_LAYOUT.rowCardWidth,
    GEAR_V2_LAYOUT.rowCardHeight,
    new Color(255, 252, 244, 255),
    assets.whiteFrame
  );
  const cardBg = cardNode.getComponent(Sprite)!;
  applyHealingSprite(
    cardBg,
    artLoader?.getFrame('gear_v2_row_card') ?? null,
    assets.whiteFrame,
    new Color(255, 252, 244, 255),
    true
  );

  // Recessed warm linen icon well
  const wellNode = createPanel(
    `${cardName}_Well`,
    GEAR_V2_LAYOUT.iconWellSize,
    GEAR_V2_LAYOUT.iconWellSize,
    new Color(243, 236, 222, 255),
    assets.whiteFrame
  );
  wellNode.setPosition(-290, 0, 0);
  const iconWellSprite = wellNode.getComponent(Sprite)!;
  applyHealingSprite(
    iconWellSprite,
    artLoader?.getFrame('gear_v2_icon_well') ?? null,
    assets.whiteFrame,
    new Color(243, 236, 222, 255),
    true
  );
  cardNode.addChild(wellNode);

  // Watercolor equipment icon (1:1 aspect ratio)
  const icNode = createUiNode(`${cardName}_Icon`, GEAR_V2_LAYOUT.iconSize, GEAR_V2_LAYOUT.iconSize);
  const iconSprite = icNode.addComponent(Sprite);
  iconSprite.type = Sprite.Type.SIMPLE;
  iconSprite.sizeMode = Sprite.SizeMode.CUSTOM;
  applyHealingSprite(
    iconSprite,
    artLoader?.getFrame(initialIconKey) ?? null,
    assets.whiteFrame,
    HEALING_COLORS.mintDeep,
    false
  );
  wellNode.addChild(iconSprite.node);

  // Title label
  const { node: tNode, label: titleLabel } = createLabel(`${cardName}_Title`, '', {
    fontSize: 21,
    width: 300,
    height: 30,
    hAlign: HorizontalTextAlignment.LEFT,
    color: HEALING_COLORS.espressoInk,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  tNode.setPosition(-96, 17, 0);
  cardNode.addChild(tNode);

  // Live vs Draft pill badge next to title
  const badgeNode = createPanel(`${cardName}_Badge`, 88, 26, new Color(218, 244, 230, 255), assets.whiteFrame);
  badgeNode.setPosition(104, 17, 0);
  const badgeBg = badgeNode.getComponent(Sprite)!;
  applyHealingSprite(
    badgeBg,
    artLoader?.getFrame('shop_v2_tag_mint') ?? null,
    assets.whiteFrame,
    new Color(218, 244, 230, 255),
    true
  );
  const { node: bLblNode, label: badgeLabel } = createLabel(`${cardName}_BadgeLbl`, '当前生效', {
    fontSize: 13,
    width: 82,
    height: 22,
    hAlign: HorizontalTextAlignment.CENTER,
    color: HEALING_COLORS.mintDeep,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  badgeNode.addChild(bLblNode);
  cardNode.addChild(badgeNode);

  // Spec line
  const { node: sNode, label: specLabel } = createLabel(`${cardName}_Spec`, '', {
    fontSize: 16,
    width: 396,
    height: 26,
    hAlign: HorizontalTextAlignment.LEFT,
    color: HEALING_COLORS.mutedInk,
    overflow: Label.Overflow.SHRINK,
  });
  sNode.setPosition(-48, -17, 0);
  cardNode.addChild(sNode);

  // Right cream pill button (更换 ▸)
  const btnCycleNode = createPanel(btnName, 146, 48, new Color(252, 247, 236, 255), assets.whiteFrame);
  btnCycleNode.setPosition(244, 0, 0);
  const btnCycleBg = btnCycleNode.getComponent(Sprite)!;
  applyHealingSprite(
    btnCycleBg,
    artLoader?.getFrame('wh_v2_pill_cream') ?? null,
    assets.whiteFrame,
    new Color(252, 247, 236, 255),
    true
  );
  const btnCycle = btnCycleNode.addComponent(Button);
  btnCycle.transition = Button.Transition.SCALE;
  btnCycle.zoomScale = 0.96;
  btnCycle.target = btnCycleNode;
  btnCycleNode.on(Button.EventType.CLICK, () => {
    if (!btnCycle.interactable) return;
    onCycle();
  });
  const { node: cLblNode, label: btnCycleLabel } = createLabel(`${btnName}_Label`, btnLabel, {
    fontSize: 17,
    width: 130,
    height: 28,
    hAlign: HorizontalTextAlignment.CENTER,
    color: HEALING_COLORS.espressoInk,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  btnCycleNode.addChild(cLblNode);
  cardNode.addChild(btnCycleNode);

  return {
    cardNode,
    cardBg,
    iconWellSprite,
    iconSprite,
    titleLabel,
    specLabel,
    badgeBg,
    badgeLabel,
    btnCycleNode,
    btnCycle,
    btnCycleBg,
    btnCycleLabel,
    setDraftHighlight(isDraft, isOwned, loader, whiteFrame) {
      const cardKey: HealingArtKey = isDraft ? 'gear_v2_row_card_draft' : 'gear_v2_row_card';
      const fallback = isDraft ? new Color(236, 249, 241, 255) : new Color(255, 252, 244, 255);
      applyHealingSprite(cardBg, loader?.getFrame(cardKey) ?? null, whiteFrame, fallback, true);
      applyHealingSprite(
        iconWellSprite,
        loader?.getFrame('gear_v2_icon_well') ?? null,
        whiteFrame,
        new Color(243, 236, 222, 255),
        true
      );
      if (!isOwned) {
        applyHealingSprite(badgeBg, loader?.getFrame('shop_v2_tag_coral') ?? null, whiteFrame, new Color(252, 226, 218, 255), true);
        badgeLabel.string = '未拥有';
        badgeLabel.color = new Color(172, 68, 52, 255);
      } else if (isDraft) {
        applyHealingSprite(badgeBg, loader?.getFrame('shop_v2_tag_mint') ?? null, whiteFrame, new Color(218, 244, 230, 255), true);
        badgeLabel.string = '待应用';
        badgeLabel.color = new Color(34, 128, 92, 255);
      } else {
        applyHealingSprite(badgeBg, loader?.getFrame('shop_v2_tag_linen') ?? null, whiteFrame, new Color(240, 232, 216, 255), true);
        badgeLabel.string = '当前生效';
        badgeLabel.color = HEALING_COLORS.mutedInk.clone();
      }
    },
    setIcon(key, loader, whiteFrame) {
      const f = loader?.getFrame(key) ?? null;
      if (f) {
        iconSprite.spriteFrame = f;
        iconSprite.color = Color.WHITE.clone();
      } else {
        applyHealingSprite(iconSprite, null, whiteFrame, HEALING_COLORS.mintDeep, false);
      }
    },
  };
}

export interface GearV2SpotPinHandle {
  readonly node: Node;
  readonly button: Button;
  readonly bobberSprite: Sprite;
  readonly pillNode: Node;
  readonly pillBg: Sprite;
  readonly pillLabel: Label;
  updateState(
    label: string,
    selected: boolean,
    admitted: boolean,
    x: number,
    y: number,
    pillOffsetY: number,
    loader: HealingArtLoader | null,
    whiteFrame: UiAssets['whiteFrame']
  ): void;
}

export function createGearV2SpotPin(
  name: string,
  assets: UiAssets,
  artLoader: HealingArtLoader | null,
  onClick: () => void
): GearV2SpotPinHandle {
  const node = createUiNode(name, 200, 96);
  const button = node.addComponent(Button);
  button.transition = Button.Transition.SCALE;
  button.zoomScale = 0.96;
  button.target = node;
  node.on(Button.EventType.CLICK, onClick);

  const bobNode = createUiNode(`${name}_Bobber`, 36, 44);
  const bobberSprite = bobNode.addComponent(Sprite);
  bobberSprite.type = Sprite.Type.SIMPLE;
  bobberSprite.sizeMode = Sprite.SizeMode.CUSTOM;
  const bobFrame = artLoader?.getFrame('home_v2_prop_bobber') ?? artLoader?.getFrame('prop_bobber') ?? null;
  if (bobFrame) {
    bobberSprite.spriteFrame = bobFrame;
    bobberSprite.color = Color.WHITE.clone();
  } else {
    applyHealingSprite(bobberSprite, null, assets.whiteFrame, HEALING_COLORS.apricotCoral, false);
  }
  node.addChild(bobNode);

  const pillNode = createPanel(`${name}_Pill`, 196, 34, new Color(62, 180, 137, 255), assets.whiteFrame);
  pillNode.setPosition(0, -38, 0);
  const pillBg = pillNode.getComponent(Sprite)!;
  applyHealingSprite(
    pillBg,
    artLoader?.getFrame('gear_v2_spot_pill_active') ?? null,
    assets.whiteFrame,
    new Color(62, 180, 137, 255),
    true
  );
  const { node: lblNode, label: pillLabel } = createLabel(`${name}_Label`, '', {
    fontSize: 14,
    width: 184,
    height: 24,
    hAlign: HorizontalTextAlignment.CENTER,
    color: Color.WHITE,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  pillNode.addChild(lblNode);
  node.addChild(pillNode);

  return {
    node,
    button,
    bobberSprite,
    pillNode,
    pillBg,
    pillLabel,
    updateState(label, selected, admitted, x, y, pillOffsetY, loader, whiteFrame) {
      node.setPosition(x, y, 0);
      pillNode.setPosition(0, pillOffsetY, 0);
      pillLabel.string = label;
      const bf = loader?.getFrame('home_v2_prop_bobber') ?? loader?.getFrame('prop_bobber') ?? null;
      if (bf) {
        bobberSprite.spriteFrame = bf;
        bobberSprite.color = selected ? Color.WHITE.clone() : new Color(235, 228, 214, 215);
      }
      bobNode.getComponent(UITransform)?.setContentSize(selected ? 40 : 30, selected ? 48 : 36);
      const pillKey: HealingArtKey = selected ? 'gear_v2_spot_pill_active' : 'gear_v2_spot_pill_idle';
      const fallback = selected ? new Color(62, 180, 137, 255) : new Color(252, 247, 235, 246);
      applyHealingSprite(pillBg, loader?.getFrame(pillKey) ?? null, whiteFrame, fallback, true);
      pillLabel.color = selected
        ? Color.WHITE.clone()
        : admitted
          ? HEALING_COLORS.espressoInk.clone()
          : new Color(172, 68, 52, 255);
    },
  };
}
