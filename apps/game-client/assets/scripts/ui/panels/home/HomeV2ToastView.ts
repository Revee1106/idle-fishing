/**
 * FE-UI-002 Phase A Ornate V1 Confirmed Catch Parchment Toast.
 *
 * Strictly complies with:
 * - UI-R02: Only renders confirmed real `PublicFish` + `PublicCatchArchive` results.
 * - UI-R03: Distinguishes species rarity vs weight grade and never leaks hidden fields.
 */
import {
  Color,
  HorizontalTextAlignment,
  Label,
  Node,
  Sprite,
  Tween,
  UIOpacity,
  Vec3,
  tween,
} from 'cc';
import type { PublicCatchArchive, PublicFish, Rarity } from '@idle-fishing/contracts';
import { createLabel, createPanel, createUiNode, type UiAssets } from '../../CodeFirstFactory';
import { GRADE_TOKENS, HEALING_COLORS, RARITY_TOKENS, localizeKey } from '../../GameTheme';
import { resolveSpeciesArtKey, type HealingArtLoader } from '../ui-kit/HealingArtLoader';
import { applyHomeV2Sprite, createHomeV2Card, type HomeV2CardHandle } from './HomeV2Components';

const TOAST_TTL_MS = 3400;

export class HomeV2ToastView {
  readonly node: Node;
  private readonly assets: UiAssets;
  private readonly artLoader: HealingArtLoader | null;
  private readonly cardHandle: HomeV2CardHandle;
  private readonly fishSprite: Sprite;
  private readonly titleLabel: Label;
  private readonly medalNode: Node;
  private readonly medalSprite: Sprite;
  private readonly awardPillNode: Node;
  private readonly awardLabel: Label;
  private readonly metaLabel: Label;
  private readonly keepBadgeNode: Node;
  private readonly keepBadgeLabel: Label;

  private hideTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;

  constructor(assets: UiAssets, artLoader: HealingArtLoader | null) {
    this.assets = assets;
    this.artLoader = artLoader;

    this.cardHandle = createHomeV2Card(
      'ConfirmedCatchToast',
      468,
      132,
      'home_v2_ui_toast',
      HEALING_COLORS.creamPaper,
      assets,
      artLoader,
      true
    );
    this.node = this.cardHandle.node;
    this.node.setPosition(-12, 248, 0);
    this.node.active = false;

    // Left: Watercolor Fish Specimen
    const fishNode = createUiNode('ToastFishIcon', 132, 86);
    fishNode.setPosition(-144, 0, 0);
    this.fishSprite = fishNode.addComponent(Sprite);
    this.fishSprite.type = Sprite.Type.SIMPLE;
    this.fishSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.fishSprite.spriteFrame = assets.whiteFrame;
    this.node.addChild(fishNode);

    // Top-Right: Bold Species + Weight ("池塘鲤鱼 162g")
    const { node: titleNode, label: titleLbl } = createLabel('ToastTitle', '', {
      fontSize: 26,
      width: 278,
      height: 34,
      hAlign: HorizontalTextAlignment.LEFT,
      color: HEALING_COLORS.espressoInk,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    titleNode.setPosition(70, 23, 0);
    this.titleLabel = titleLbl;
    this.node.addChild(titleNode);

    // Bottom-Right Row: Optional Ribbon Medal + Highlight Pill / Meta + Mint "+1 入护" Badge
    this.medalNode = createUiNode('ToastMedalIcon', 30, 34);
    this.medalNode.setPosition(-54, -22, 0);
    this.medalSprite = this.medalNode.addComponent(Sprite);
    this.medalSprite.type = Sprite.Type.SIMPLE;
    this.medalSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.medalSprite.spriteFrame = assets.whiteFrame;
    this.medalSprite.color = HEALING_COLORS.honeyGold.clone();
    this.node.addChild(this.medalNode);

    this.awardPillNode = createPanel('ToastAwardPill', 110, 32, new Color(252, 232, 178, 255), assets.whiteFrame);
    this.awardPillNode.setPosition(18, -22, 0);
    const { node: awLblNode, label: awLbl } = createLabel('ToastAwardLabel', '', {
      fontSize: 18,
      width: 102,
      height: 26,
      hAlign: HorizontalTextAlignment.CENTER,
      color: new Color(156, 94, 18, 255),
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    this.awardLabel = awLbl;
    this.awardPillNode.addChild(awLblNode);
    this.node.addChild(this.awardPillNode);

    const { node: metaNode, label: metaLbl } = createLabel('ToastMeta', '', {
      fontSize: 17,
      width: 178,
      height: 26,
      hAlign: HorizontalTextAlignment.LEFT,
      color: HEALING_COLORS.mutedInk,
      overflow: Label.Overflow.SHRINK,
    });
    metaNode.setPosition(18, -22, 0);
    this.metaLabel = metaLbl;
    this.node.addChild(metaNode);

    this.keepBadgeNode = createPanel('ToastKeepBadge', 92, 32, HEALING_COLORS.mintPrimary, assets.whiteFrame);
    this.keepBadgeNode.setPosition(160, -22, 0);
    const { node: kbLblNode, label: kbLbl } = createLabel('ToastKeepBadgeLabel', '+1 入护', {
      fontSize: 19,
      width: 92,
      height: 28,
      hAlign: HorizontalTextAlignment.CENTER,
      color: HEALING_COLORS.buttonTextLight,
      overflow: Label.Overflow.SHRINK,
      isBold: true,
    });
    this.keepBadgeLabel = kbLbl;
    this.keepBadgeNode.addChild(kbLblNode);
    this.node.addChild(this.keepBadgeNode);

    this.refreshArt();
  }

  refreshArt(): void {
    if (this.disposed) return;
    this.cardHandle.refreshArt(this.artLoader);
    const medalFrame = this.artLoader?.getFrame('home_v2_icon_medal') ?? null;
    applyHomeV2Sprite(
      this.medalSprite,
      medalFrame,
      this.assets.whiteFrame,
      HEALING_COLORS.honeyGold,
      false
    );
    const btnMint = this.artLoader?.getFrame('home_v2_ui_btn_mint') ?? null;
    if (btnMint) {
      const sp = this.keepBadgeNode.getComponent(Sprite);
      if (sp) {
        applyHomeV2Sprite(sp, btnMint, this.assets.whiteFrame, HEALING_COLORS.mintPrimary, true);
      }
    }
  }

  showConfirmedCatch(
    fish: PublicFish,
    archive: PublicCatchArchive | null,
    rarity: Rarity | null
  ): void {
    if (this.disposed) return;
    const artKey = resolveSpeciesArtKey(fish.speciesId);
    const fishFrame = this.artLoader?.getFrame(artKey) ?? null;
    applyHomeV2Sprite(
      this.fishSprite,
      fishFrame,
      this.assets.whiteFrame,
      fishFrame ? Color.WHITE : HEALING_COLORS.mintPrimary,
      false
    );

    const speciesName = localizeKey(fish.nameKey);
    this.titleLabel.string = `${speciesName} ${fish.weightG}g`;

    const flags = archive?.flags;
    const gradeLabel = GRADE_TOKENS[fish.grade].label;
    const colorSuffix = fish.colorId && fish.colorId !== 'normal' ? ` · ${localizeKey(fish.colorId)}` : '';
    const rarityStr = rarity ? `${RARITY_TOKENS[rarity].symbol}${RARITY_TOKENS[rarity].label} · ` : '';

    if (flags?.newRecord || flags?.firstSpecies || flags?.firstColor) {
      this.medalNode.active = true;
      this.awardPillNode.active = true;
      this.metaLabel.node.active = false;
      this.awardLabel.string = flags.newRecord
        ? '新纪录!'
        : flags.firstSpecies
          ? '首次发现!'
          : '新体色!';
    } else {
      this.medalNode.active = false;
      this.awardPillNode.active = false;
      this.metaLabel.node.active = true;
      this.metaLabel.string = `${rarityStr}${gradeLabel}${colorSuffix}`;
    }

    this.keepBadgeLabel.string = '+1 入护';
    this.node.active = true;
    this.playPopIn();

    if (this.hideTimer) clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => {
      if (this.disposed) return;
      this.node.active = false;
    }, TOAST_TTL_MS);
  }

  private playPopIn(): void {
    let op = this.node.getComponent(UIOpacity);
    if (!op) op = this.node.addComponent(UIOpacity);
    op.opacity = 0;
    this.node.setScale(new Vec3(0.9, 0.9, 1));
    tween(op).stop().to(0.22, { opacity: 255 }).start();
    tween(this.node).stop().to(0.26, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.hideTimer) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    Tween.stopAllByTarget(this.node);
    const op = this.node.getComponent(UIOpacity);
    if (op) Tween.stopAllByTarget(op);
  }
}
