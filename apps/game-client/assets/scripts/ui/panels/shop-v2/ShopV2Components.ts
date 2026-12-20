/**
 * FE-UI-002 B2 Shop V2 Watercolor Component Builders (Cocos Creator 3.8.8).
 *
 * Strictly scoped to ShopPanel.ts presentation layer:
 * - V1 parchment offer card with recessed linen icon well, watercolor item sprite,
 *   stock/ownership pill (`当前持有：N 个` vs `✓ 已拥有`), coin + price, and
 *   inline quick-buy pills (`买 ×1` / `买 ×5` for consumables, `购买 · N金` / `✓ 已拥有` for permanent gear)
 * - Capacity expansion pill buttons with woven basket & mini aquarium icons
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
import { SHOP_V2_LAYOUT, type ShopOfferDescriptor } from './ShopV2LayoutSpec';

export interface ShopV2OfferCardWidgets {
  readonly root: Node;
  readonly bgSprite: Sprite;
  readonly wellSprite: Sprite;
  readonly iconSprite: Sprite;
  readonly titleLabel: Label;
  readonly specLabel: Label;
  readonly tagBg: Sprite;
  readonly tagLabel: Label;
  readonly coinSprite: Sprite;
  readonly priceLabel: Label;
  readonly btnQuickOneNode: Node;
  readonly btnQuickOne: Button;
  readonly btnQuickOneBg: Sprite;
  readonly btnQuickOneLabel: Label;
  readonly btnQuickFiveNode: Node;
  readonly btnQuickFive: Button;
  readonly btnQuickFiveBg: Sprite;
  readonly btnQuickFiveLabel: Label;
  boundOfferId: string | null;
  boundFilteredIdx: number;
  applyDescriptor(
    desc: ShopOfferDescriptor,
    offerPrice: string,
    selected: boolean,
    canDispatch: boolean,
    loader: HealingArtLoader | null,
    whiteFrame: UiAssets['whiteFrame']
  ): void;
}

export function createShopV2OfferCard(options: {
  readonly index: number;
  readonly assets: UiAssets;
  readonly artLoader: HealingArtLoader | null;
  readonly onSelect: (filteredIdx: number) => void;
  readonly onQuickBuy: (offerId: string, qty: '1' | '5', filteredIdx: number) => void;
}): ShopV2OfferCardWidgets {
  const { index, assets, artLoader, onSelect, onQuickBuy } = options;

  const root = createPanel(
    `ShopOfferCard_${index}`,
    SHOP_V2_LAYOUT.offerCardWidth,
    SHOP_V2_LAYOUT.offerCardHeight,
    new Color(255, 252, 244, 255),
    assets.whiteFrame
  );
  const bgSprite = root.getComponent(Sprite)!;
  applyHealingSprite(
    bgSprite,
    artLoader?.getFrame('shop_v2_offer_card') ?? null,
    assets.whiteFrame,
    new Color(255, 252, 244, 255),
    true
  );
  const cardBtn = root.addComponent(Button);
  cardBtn.transition = Button.Transition.SCALE;
  cardBtn.zoomScale = 0.99;
  cardBtn.target = root;

  // Recessed icon well
  const wellNode = createPanel(
    `ShopOfferWell_${index}`,
    SHOP_V2_LAYOUT.iconWellSize,
    SHOP_V2_LAYOUT.iconWellSize,
    new Color(243, 236, 222, 255),
    assets.whiteFrame
  );
  wellNode.setPosition(-290, 0, 0);
  const wellSprite = wellNode.getComponent(Sprite)!;
  applyHealingSprite(
    wellSprite,
    artLoader?.getFrame('gear_v2_icon_well') ?? null,
    assets.whiteFrame,
    new Color(243, 236, 222, 255),
    true
  );
  root.addChild(wellNode);

  const icNode = createUiNode(`ShopOfferIcon_${index}`, SHOP_V2_LAYOUT.iconSize, SHOP_V2_LAYOUT.iconSize);
  const iconSprite = icNode.addComponent(Sprite);
  iconSprite.type = Sprite.Type.SIMPLE;
  iconSprite.sizeMode = Sprite.SizeMode.CUSTOM;
  wellNode.addChild(icNode);

  // Title
  const { node: tNode, label: titleLabel } = createLabel(`ShopOfferTitle_${index}`, '', {
    fontSize: 21,
    width: 224,
    height: 28,
    hAlign: HorizontalTextAlignment.LEFT,
    color: HEALING_COLORS.espressoInk,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  tNode.setPosition(-134, 24, 0);
  root.addChild(tNode);

  // Spec line
  const { node: sNode, label: specLabel } = createLabel(`ShopOfferSpec_${index}`, '', {
    fontSize: 15,
    width: 256,
    height: 22,
    hAlign: HorizontalTextAlignment.LEFT,
    color: HEALING_COLORS.mutedInk,
    overflow: Label.Overflow.SHRINK,
  });
  sNode.setPosition(-118, 0, 0);
  root.addChild(sNode);

  // Stock / ownership pill
  const tagNode = createPanel(`ShopOfferTag_${index}`, 142, 24, new Color(218, 244, 230, 255), assets.whiteFrame);
  tagNode.setPosition(-175, -26, 0);
  const tagBg = tagNode.getComponent(Sprite)!;
  applyHealingSprite(
    tagBg,
    artLoader?.getFrame('shop_v2_tag_mint') ?? null,
    assets.whiteFrame,
    new Color(218, 244, 230, 255),
    true
  );
  const { node: tagLblNode, label: tagLabel } = createLabel(`ShopOfferStock_${index}`, '', {
    fontSize: 14,
    width: 132,
    height: 20,
    hAlign: HorizontalTextAlignment.CENTER,
    color: HEALING_COLORS.mintDeep,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  tagNode.addChild(tagLblNode);
  root.addChild(tagNode);

  // Coin + Price
  const coinNode = createUiNode(`ShopOfferCoin_${index}`, 20, 20);
  coinNode.setPosition(-84, -26, 0);
  const coinSprite = coinNode.addComponent(Sprite);
  coinSprite.type = Sprite.Type.SIMPLE;
  coinSprite.sizeMode = Sprite.SizeMode.CUSTOM;
  root.addChild(coinNode);

  const { node: pNode, label: priceLabel } = createLabel(`ShopOfferPrice_${index}`, '', {
    fontSize: 16,
    width: 112,
    height: 22,
    hAlign: HorizontalTextAlignment.LEFT,
    color: HEALING_COLORS.honeyGold,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  pNode.setPosition(-12, -26, 0);
  root.addChild(pNode);

  // Inline quick-buy buttons (right side of V1 card)
  const btnQuickOneNode = createPanel(`ShopQuickBuyOne_${index}`, 104, 42, new Color(62, 180, 137, 255), assets.whiteFrame);
  btnQuickOneNode.setPosition(158, 0, 0);
  const btnQuickOneBg = btnQuickOneNode.getComponent(Sprite)!;
  const btnQuickOne = btnQuickOneNode.addComponent(Button);
  btnQuickOne.transition = Button.Transition.SCALE;
  btnQuickOne.zoomScale = 0.95;
  btnQuickOne.target = btnQuickOneNode;
  const { node: q1LblNode, label: btnQuickOneLabel } = createLabel(`ShopQuickBuyOneLbl_${index}`, '买 ×1', {
    fontSize: 16,
    width: 96,
    height: 26,
    hAlign: HorizontalTextAlignment.CENTER,
    color: Color.WHITE,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  btnQuickOneNode.addChild(q1LblNode);
  root.addChild(btnQuickOneNode);

  const btnQuickFiveNode = createPanel(`ShopQuickBuyFive_${index}`, 96, 42, new Color(242, 182, 72, 255), assets.whiteFrame);
  btnQuickFiveNode.setPosition(266, 0, 0);
  const btnQuickFiveBg = btnQuickFiveNode.getComponent(Sprite)!;
  const btnQuickFive = btnQuickFiveNode.addComponent(Button);
  btnQuickFive.transition = Button.Transition.SCALE;
  btnQuickFive.zoomScale = 0.95;
  btnQuickFive.target = btnQuickFiveNode;
  const { node: q5LblNode, label: btnQuickFiveLabel } = createLabel(`ShopQuickBuyFiveLbl_${index}`, '买 ×5', {
    fontSize: 16,
    width: 88,
    height: 26,
    hAlign: HorizontalTextAlignment.CENTER,
    color: new Color(74, 48, 20, 255),
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  btnQuickFiveNode.addChild(q5LblNode);
  root.addChild(btnQuickFiveNode);

  const widget: ShopV2OfferCardWidgets = {
    root,
    bgSprite,
    wellSprite,
    iconSprite,
    titleLabel,
    specLabel,
    tagBg,
    tagLabel,
    coinSprite,
    priceLabel,
    btnQuickOneNode,
    btnQuickOne,
    btnQuickOneBg,
    btnQuickOneLabel,
    btnQuickFiveNode,
    btnQuickFive,
    btnQuickFiveBg,
    btnQuickFiveLabel,
    boundOfferId: null,
    boundFilteredIdx: -1,
    applyDescriptor(desc, offerPrice, selected, canDispatch, loader, whiteFrame) {
      const cardKey: HealingArtKey = selected ? 'shop_v2_offer_card_selected' : 'shop_v2_offer_card';
      const fallback = selected ? new Color(238, 250, 243, 255) : new Color(255, 252, 244, 255);
      applyHealingSprite(bgSprite, loader?.getFrame(cardKey) ?? null, whiteFrame, fallback, true);
      applyHealingSprite(wellSprite, loader?.getFrame('gear_v2_icon_well') ?? null, whiteFrame, new Color(243, 236, 222, 255), true);

      const icFrame = loader?.getFrame(desc.iconKey) ?? null;
      if (icFrame) {
        iconSprite.spriteFrame = icFrame;
        iconSprite.color = Color.WHITE.clone();
      } else {
        applyHealingSprite(iconSprite, null, whiteFrame, HEALING_COLORS.mintDeep, false);
      }

      const coinF = loader?.getFrame('home_v2_icon_coin') ?? loader?.getFrame('icon_coin') ?? null;
      if (coinF) {
        coinSprite.spriteFrame = coinF;
        coinSprite.color = Color.WHITE.clone();
        coinNode.active = true;
      } else {
        coinNode.active = false;
      }

      titleLabel.string = selected ? `▶ ${desc.title}` : desc.title;
      specLabel.string = desc.spec;
      tagLabel.string = desc.tagText;
      const tagKey: HealingArtKey =
        desc.tagTone === 'MINT'
          ? 'shop_v2_tag_mint'
          : desc.tagTone === 'CORAL'
            ? 'shop_v2_tag_coral'
            : 'shop_v2_tag_linen';
      const tagFb =
        desc.tagTone === 'MINT'
          ? new Color(218, 244, 230, 255)
          : desc.tagTone === 'CORAL'
            ? new Color(252, 226, 218, 255)
            : new Color(240, 232, 216, 255);
      applyHealingSprite(tagBg, loader?.getFrame(tagKey) ?? null, whiteFrame, tagFb, true);
      tagLabel.color = (
        desc.tagTone === 'MINT'
          ? new Color(34, 128, 92, 255)
          : desc.tagTone === 'CORAL'
            ? new Color(172, 68, 52, 255)
            : HEALING_COLORS.espressoInk
      ).clone();

      priceLabel.string = desc.priceText;
      priceLabel.color = (desc.tagTone === 'CORAL' ? new Color(172, 68, 52, 255) : HEALING_COLORS.honeyGold).clone();

      if (desc.isConsumableBait) {
        btnQuickOneNode.setPosition(158, 0, 0);
        btnQuickOneNode.getComponent(UITransform)?.setContentSize(96, 42);
        btnQuickOneLabel.string = '买 ×1';
        btnQuickOne.interactable = canDispatch;
        applyHealingSprite(
          btnQuickOneBg,
          loader?.getFrame(canDispatch ? 'wh_v2_pill_mint' : 'wh_v2_pill_disabled') ?? null,
          whiteFrame,
          canDispatch ? new Color(62, 180, 137, 255) : new Color(216, 208, 194, 255),
          true
        );
        btnQuickOneLabel.color = (canDispatch ? Color.WHITE : new Color(118, 108, 96, 255)).clone();

        btnQuickFiveNode.active = true;
        btnQuickFive.interactable = canDispatch;
        applyHealingSprite(
          btnQuickFiveBg,
          loader?.getFrame(canDispatch ? 'wh_v2_pill_gold' : 'wh_v2_pill_disabled') ?? null,
          whiteFrame,
          canDispatch ? new Color(242, 182, 72, 255) : new Color(216, 208, 194, 255),
          true
        );
        btnQuickFiveLabel.color = (canDispatch ? new Color(74, 48, 20, 255) : new Color(118, 108, 96, 255)).clone();
      } else {
        btnQuickFiveNode.active = false;
        btnQuickOneNode.setPosition(222, 0, 0);
        btnQuickOneNode.getComponent(UITransform)?.setContentSize(156, 42);
        if (!desc.canBuyOne) {
          btnQuickOne.interactable = false;
          btnQuickOneLabel.string = '✓ 已拥有';
          applyHealingSprite(
            btnQuickOneBg,
            loader?.getFrame('shop_v2_tag_mint') ?? null,
            whiteFrame,
            new Color(218, 244, 230, 255),
            true
          );
          btnQuickOneLabel.color = new Color(34, 128, 92, 255);
        } else {
          btnQuickOne.interactable = canDispatch;
          btnQuickOneLabel.string = `购买 · ${offerPrice}金`;
          applyHealingSprite(
            btnQuickOneBg,
            loader?.getFrame(canDispatch ? 'wh_v2_pill_gold' : 'wh_v2_pill_disabled') ?? null,
            whiteFrame,
            canDispatch ? new Color(242, 182, 72, 255) : new Color(216, 208, 194, 255),
            true
          );
          btnQuickOneLabel.color = (canDispatch ? new Color(74, 48, 20, 255) : new Color(118, 108, 96, 255)).clone();
        }
      }
    },
  };

  root.on(Button.EventType.CLICK, () => {
    if (widget.boundFilteredIdx >= 0) {
      onSelect(widget.boundFilteredIdx);
    }
  });
  btnQuickOneNode.on(Button.EventType.CLICK, () => {
    if (!widget.boundOfferId || !btnQuickOne.interactable) return;
    onQuickBuy(widget.boundOfferId, '1', widget.boundFilteredIdx);
  });
  btnQuickFiveNode.on(Button.EventType.CLICK, () => {
    if (!widget.boundOfferId || !btnQuickFive.interactable) return;
    onQuickBuy(widget.boundOfferId, '5', widget.boundFilteredIdx);
  });

  return widget;
}
