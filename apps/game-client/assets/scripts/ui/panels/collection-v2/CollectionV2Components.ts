/**
 * FE-UI-002 B3 Collection V2 Watercolor Component Builders (Cocos Creator 3.8.8).
 *
 * Strictly scoped to CollectionPanel.ts presentation layer:
 * - Botanical 3x2 encyclopedia specimen cards (`136x88` exact 240:156 ratio fish art
 *   for discovered species, misty-blue `?` silhouette for public undiscovered species)
 * - Journal-style fishing record rows with category scope icon badge, clean Chinese scope
 *   title (zero raw JSON), and clear max/min weight + tie counts
 */
import {
  Button,
  Color,
  HorizontalTextAlignment,
  Label,
  Node,
  Sprite,
} from 'cc';
import type { PublicRecordEntry, SpeciesView } from '@idle-fishing/contracts';
import {
  createLabel,
  createPanel,
  createUiNode,
  type UiAssets,
} from '../../CodeFirstFactory';
import { HEALING_COLORS, RARITY_TOKENS } from '../../GameTheme';
import type { HealingArtKey, HealingArtLoader } from '../ui-kit/HealingArtLoader';
import { applyHealingSprite } from '../ui-kit/HealingComponents';
import {
  COL_V2_LAYOUT,
  formatRecordScopeInfo,
  resolveEncyclopediaCardPresentation,
  type RecordScopeNameMaps,
} from './CollectionV2LayoutSpec';

export interface ColV2EncCardWidgets {
  readonly root: Node;
  readonly bgSprite: Sprite;
  readonly sprite: Sprite;
  readonly rarityLabel: Label;
  readonly colorLabel: Label;
  readonly nameLabel: Label;
  readonly hintLabel: Label;
  boundSpecies: SpeciesView | null;
  applySpecies(
    sp: SpeciesView | null,
    artKey: HealingArtKey,
    loader: HealingArtLoader | null,
    whiteFrame: UiAssets['whiteFrame']
  ): void;
}

export function createColV2EncCard(options: {
  readonly index: number;
  readonly assets: UiAssets;
  readonly artLoader: HealingArtLoader | null;
  readonly onInspect: (sp: SpeciesView) => void;
}): ColV2EncCardWidgets {
  const { index, assets, artLoader, onInspect } = options;

  const root = createPanel(
    `ColEncCard_${index}`,
    COL_V2_LAYOUT.encCardWidth,
    COL_V2_LAYOUT.encCardHeight,
    new Color(255, 251, 242, 255),
    assets.whiteFrame
  );
  const bgSprite = root.getComponent(Sprite)!;
  applyHealingSprite(
    bgSprite,
    artLoader?.getFrame('col_v2_spec_card') ?? null,
    assets.whiteFrame,
    new Color(255, 251, 242, 255),
    true
  );

  const btn = root.addComponent(Button);
  btn.transition = Button.Transition.SCALE;
  btn.zoomScale = 0.97;
  btn.target = root;

  const { node: rNode, label: rarityLabel } = createLabel(`ColEncRarity_${index}`, '', {
    fontSize: 13,
    width: 102,
    height: 22,
    hAlign: HorizontalTextAlignment.LEFT,
    color: HEALING_COLORS.mintDeep,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  rNode.setPosition(-48, 108, 0);
  root.addChild(rNode);

  const { node: cNode, label: colorLabel } = createLabel(`ColEncColor_${index}`, '', {
    fontSize: 12,
    width: 96,
    height: 22,
    hAlign: HorizontalTextAlignment.RIGHT,
    color: HEALING_COLORS.honeyGold,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  cNode.setPosition(48, 108, 0);
  root.addChild(cNode);

  // Exact 1.54:1 fish or silhouette art (136x88)
  const spNode = createUiNode(`ColEncArt_${index}`, COL_V2_LAYOUT.encFishWidth, COL_V2_LAYOUT.encFishHeight);
  spNode.setPosition(0, 38, 0);
  const sprite = spNode.addComponent(Sprite);
  sprite.type = Sprite.Type.SIMPLE;
  sprite.sizeMode = Sprite.SizeMode.CUSTOM;
  sprite.spriteFrame = assets.whiteFrame;
  root.addChild(spNode);

  const { node: nNode, label: nameLabel } = createLabel(`ColEncName_${index}`, '', {
    fontSize: 17,
    width: 196,
    height: 26,
    hAlign: HorizontalTextAlignment.CENTER,
    color: HEALING_COLORS.espressoInk,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  nNode.setPosition(0, -28, 0);
  root.addChild(nNode);

  const { node: hNode, label: hintLabel } = createLabel(`ColEncHint_${index}`, '', {
    fontSize: 13,
    lineHeight: 19,
    width: 194,
    height: 62,
    hAlign: HorizontalTextAlignment.CENTER,
    color: HEALING_COLORS.mutedInk,
    overflow: Label.Overflow.SHRINK,
  });
  hNode.setPosition(0, -76, 0);
  root.addChild(hNode);

  const w: ColV2EncCardWidgets = {
    root,
    bgSprite,
    sprite,
    rarityLabel,
    colorLabel,
    nameLabel,
    hintLabel,
    boundSpecies: null,
    applySpecies(sp, artKey, loader, whiteFrame) {
      w.boundSpecies = sp;
      if (!sp) {
        root.active = false;
        return;
      }
      root.active = true;
      const pres = resolveEncyclopediaCardPresentation(sp);
      const cardArt: HealingArtKey = pres.isDiscovered ? 'col_v2_spec_card' : 'col_v2_spec_card_undisc';
      applyHealingSprite(
        bgSprite,
        loader?.getFrame(cardArt) ?? null,
        whiteFrame,
        pres.isDiscovered ? new Color(255, 251, 242, 255) : HEALING_COLORS.linenWell,
        true
      );
      const rTok = RARITY_TOKENS[sp.rarity];
      rarityLabel.string = `${rTok.symbol} ${rTok.label}`;
      rarityLabel.color = rTok.color.clone();

      colorLabel.string = pres.colorBadgeText;
      colorLabel.color = (pres.hasVariantColor ? HEALING_COLORS.honeyGold : HEALING_COLORS.mutedInk).clone();

      if (pres.artMode === 'SPECIES') {
        applyHealingSprite(sprite, loader?.getFrame(artKey) ?? null, whiteFrame, HEALING_COLORS.mintPrimary, false);
        sprite.color = Color.WHITE.clone();
      } else {
        const silFrame = loader?.getFrame('col_v2_silhouette_fish') ?? null;
        if (silFrame) {
          sprite.spriteFrame = silFrame;
          sprite.color = Color.WHITE.clone();
        } else {
          applyHealingSprite(sprite, null, whiteFrame, new Color(162, 184, 194, 165), false);
        }
      }

      nameLabel.string = pres.displayName;
      nameLabel.color = (pres.isDiscovered ? HEALING_COLORS.espressoInk : HEALING_COLORS.mutedInk).clone();
      hintLabel.string = pres.hintLine;
    },
  };

  root.on(Button.EventType.CLICK, () => {
    if (!w.boundSpecies) return;
    onInspect(w.boundSpecies);
  });
  return w;
}

export interface ColV2RecordRowWidgets {
  readonly root: Node;
  readonly bgSprite: Sprite;
  readonly iconSprite: Sprite;
  readonly badgeBg: Sprite;
  readonly badgeLabel: Label;
  readonly scopeLabel: Label;
  readonly valuesLabel: Label;
  boundRecord: PublicRecordEntry | null;
  applyRecord(
    rec: PublicRecordEntry | null,
    selected: boolean,
    maps: RecordScopeNameMaps,
    loader: HealingArtLoader | null,
    whiteFrame: UiAssets['whiteFrame']
  ): void;
}

export function createColV2RecordRow(options: {
  readonly index: number;
  readonly assets: UiAssets;
  readonly artLoader: HealingArtLoader | null;
  readonly onSelect: (rec: PublicRecordEntry) => void;
}): ColV2RecordRowWidgets {
  const { index, assets, artLoader, onSelect } = options;

  const root = createPanel(
    `ColRecRow_${index}`,
    COL_V2_LAYOUT.recRowWidth,
    COL_V2_LAYOUT.recRowHeight,
    new Color(255, 251, 242, 255),
    assets.whiteFrame
  );
  const bgSprite = root.getComponent(Sprite)!;
  applyHealingSprite(
    bgSprite,
    artLoader?.getFrame('col_v2_rec_row') ?? null,
    assets.whiteFrame,
    new Color(255, 251, 242, 255),
    true
  );

  const btn = root.addComponent(Button);
  btn.transition = Button.Transition.SCALE;
  btn.zoomScale = 0.99;
  btn.target = root;

  // Scope icon medallion on left
  const iconNode = createUiNode(`ColRecIcon_${index}`, 46, 46);
  iconNode.setPosition(-294, 0, 0);
  const iconSprite = iconNode.addComponent(Sprite);
  iconSprite.type = Sprite.Type.SIMPLE;
  iconSprite.sizeMode = Sprite.SizeMode.CUSTOM;
  root.addChild(iconNode);

  // Scope category pill badge (top-right)
  const bNode = createPanel(`ColRecBadgeBg_${index}`, 96, 26, new Color(242, 234, 218, 255), assets.whiteFrame);
  bNode.setPosition(272, 22, 0);
  const badgeBg = bNode.getComponent(Sprite)!;
  const { node: blNode, label: badgeLabel } = createLabel(`ColRecBadge_${index}`, '', {
    fontSize: 12,
    width: 88,
    height: 20,
    hAlign: HorizontalTextAlignment.CENTER,
    color: HEALING_COLORS.espressoInk,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  bNode.addChild(blNode);
  root.addChild(bNode);

  const { node: sNode, label: scopeLabel } = createLabel(`ColRecScope_${index}`, '', {
    fontSize: 18,
    width: 472,
    height: 30,
    hAlign: HorizontalTextAlignment.LEFT,
    color: HEALING_COLORS.espressoInk,
    overflow: Label.Overflow.SHRINK,
    isBold: true,
  });
  sNode.setPosition(-20, 22, 0);
  root.addChild(sNode);

  const { node: vNode, label: valuesLabel } = createLabel(`ColRecValues_${index}`, '', {
    fontSize: 15,
    lineHeight: 22,
    width: 560,
    height: 36,
    hAlign: HorizontalTextAlignment.LEFT,
    color: HEALING_COLORS.mintDeep,
    overflow: Label.Overflow.SHRINK,
  });
  vNode.setPosition(24, -18, 0);
  root.addChild(vNode);

  const row: ColV2RecordRowWidgets = {
    root,
    bgSprite,
    iconSprite,
    badgeBg,
    badgeLabel,
    scopeLabel,
    valuesLabel,
    boundRecord: null,
    applyRecord(rec, selected, maps, loader, whiteFrame) {
      row.boundRecord = rec;
      if (!rec) {
        root.active = false;
        return;
      }
      root.active = true;
      const info = formatRecordScopeInfo(rec.scopeKey, maps);
      const rowArt: HealingArtKey = selected ? 'col_v2_rec_row_sel' : 'col_v2_rec_row';
      applyHealingSprite(
        bgSprite,
        loader?.getFrame(rowArt) ?? null,
        whiteFrame,
        selected ? HEALING_COLORS.mintTint : new Color(255, 251, 242, 255),
        true
      );
      applyHealingSprite(iconSprite, loader?.getFrame(info.artKey) ?? null, whiteFrame, HEALING_COLORS.skyPastel, false);
      iconSprite.color = Color.WHITE.clone();

      badgeLabel.string = info.badge;
      badgeBg.color =
        info.kind === 'GLOBAL'
          ? new Color(254, 241, 206, 255)
          : info.kind === 'COLOR'
            ? new Color(249, 232, 244, 255)
            : info.kind === 'REGION' || info.kind === 'REGION_SPECIES'
              ? new Color(224, 243, 248, 255)
              : new Color(230, 246, 236, 255);

      scopeLabel.string = `${selected ? '▶ ' : ''}${info.label}`;
      valuesLabel.string = `最重纪录 ${rec.maxG}g（平局 ${rec.maxTies} 次） | 最轻纪录 ${rec.minG}g（平局 ${rec.minTies} 次）`;
    },
  };

  root.on(Button.EventType.CLICK, () => {
    if (!row.boundRecord) return;
    onSelect(row.boundRecord);
  });
  return row;
}
