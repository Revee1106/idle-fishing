/**
 * FE-UI-001 Real Illustrated Waterside Fishing Stage (Cocos Creator 3.8.8).
 *
 * Renders the layered "清新治愈插画风" waterside backdrop, wooden dock,
 * straw-hat angler (posing by PublicFishing.phase), purely decorative sleepy cat,
 * woven basket, Bezier fishing line, floating bobber, water ripples, and reeds.
 *
 * Strict compliance:
 * - Static daytime presentation per region (GAP-01 deferred; no fake weather/day-night).
 * - Decorative cat has zero gameplay stats, currency, or rewards.
 * - Visual animations never affect backend timers, settlement, or state machine.
 */
import {
  Color,
  Graphics,
  Node,
  Sprite,
  Tween,
  UIOpacity,
  UITransform,
  Vec3,
  tween,
} from 'cc';
import type { Phase } from '@idle-fishing/contracts';
import { createUiNode, type UiAssets } from '../../CodeFirstFactory';
import { HEALING_COLORS } from '../../GameTheme';
import type { HealingArtKey, HealingArtLoader } from '../ui-kit/HealingArtLoader';

export class FishingSceneStage {
  readonly node: Node;
  private readonly assets: UiAssets;
  private readonly artLoader: HealingArtLoader | null;

  private readonly fallbackNode: Node;
  private readonly fallbackGraphics: Graphics;
  private readonly bgNode: Node;
  private readonly bgSprite: Sprite;
  private readonly lineGraphics: Graphics;
  private readonly rippleNodes: { node: Node; gfx: Graphics; op: UIOpacity }[] = [];
  private readonly bobberNode: Node;
  private readonly bobberSprite: Sprite;
  private readonly anglerNode: Node;
  private readonly anglerSprite: Sprite;
  private readonly catNode: Node;
  private readonly catSprite: Sprite;
  private readonly basketNode: Node;
  private readonly basketSprite: Sprite;
  private readonly reedsLeftNode: Node;
  private readonly reedsLeftSprite: Sprite;

  private currentRegionId = 'region.pond';
  private currentPhase: Phase = 'IDLE';
  private disposed = false;
  private rippleLoopActive = false;

  constructor(
    width: number,
    height: number,
    assets: UiAssets,
    artLoader?: HealingArtLoader | null
  ) {
    this.assets = assets;
    this.artLoader = artLoader ?? null;
    this.node = createUiNode('FishingSceneStage', width, height);

    // 1. Procedural watercolor fallback backdrop (visible when real PNG is loading or excluded)
    const fallbackNode = createUiNode('SceneWatercolorFallback', width, height);
    this.fallbackNode = fallbackNode;
    this.fallbackGraphics = fallbackNode.addComponent(Graphics);
    this.drawFallbackScenery(width, height);
    this.node.addChild(fallbackNode);

    // 2. Real illustrated region background layer (3:4 exact aspect 900x1200 to prevent stretch distortion)
    this.bgNode = createUiNode('SceneBgArt', 900, 1200);
    this.bgNode.setPosition(-18, 16, 0);
    this.bgSprite = this.bgNode.addComponent(Sprite);
    this.bgSprite.type = Sprite.Type.SIMPLE;
    this.bgSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.bgSprite.spriteFrame = assets.whiteFrame;
    this.bgSprite.color = Color.WHITE.clone();
    this.bgNode.active = false;
    this.node.addChild(this.bgNode);

    // 3. Expanding water ripple pool (anchored around bobber landing spot, above lower dock)
    const bobberPos = new Vec3(-158, -172, 0);
    for (let i = 0; i < 3; i += 1) {
      const rn = createUiNode(`WaterRipple_${i}`, 120, 48);
      rn.setPosition(bobberPos.x, bobberPos.y - 8, 0);
      const gfx = rn.addComponent(Graphics);
      gfx.strokeColor = new Color(255, 251, 242, 200);
      gfx.lineWidth = 2.5;
      gfx.ellipse(0, 0, 38, 13);
      gfx.stroke();
      const op = rn.addComponent(UIOpacity);
      op.opacity = 0;
      this.node.addChild(rn);
      this.rippleNodes.push({ node: rn, gfx, op });
    }

    // 4. Fishing line (Bezier curve drawn dynamically from rod tip to bobber)
    const lineNode = createUiNode('FishingLineOverlay', width, height);
    this.lineGraphics = lineNode.addComponent(Graphics);
    this.node.addChild(lineNode);

    // 5. Bobber sprite
    this.bobberNode = createUiNode('PropBobber', 40, 40);
    this.bobberNode.setPosition(bobberPos);
    this.bobberSprite = this.bobberNode.addComponent(Sprite);
    this.bobberSprite.type = Sprite.Type.SIMPLE;
    this.bobberSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.bobberSprite.spriteFrame = assets.whiteFrame;
    this.bobberSprite.color = new Color(232, 92, 74, 255);
    this.node.addChild(this.bobberNode);

    // 6. Decorative wicker basket on wooden dock
    this.basketNode = createUiNode('PropBasket', 78, 78);
    this.basketNode.setPosition(254, -124, 0);
    this.basketSprite = this.basketNode.addComponent(Sprite);
    this.basketSprite.type = Sprite.Type.SIMPLE;
    this.basketSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.basketSprite.spriteFrame = assets.whiteFrame;
    this.basketSprite.color = Color.WHITE.clone();
    this.basketNode.active = false;
    this.node.addChild(this.basketNode);

    // 7. Purely decorative sleepy calico cat (zero gameplay stats or rewards)
    this.catNode = createUiNode('DecorCatSleep', 90, 68);
    this.catNode.setPosition(242, -182, 0);
    this.catSprite = this.catNode.addComponent(Sprite);
    this.catSprite.type = Sprite.Type.SIMPLE;
    this.catSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.catSprite.spriteFrame = assets.whiteFrame;
    this.catSprite.color = Color.WHITE.clone();
    this.catNode.active = false;
    this.node.addChild(this.catNode);

    // 8. Straw-hat angler character (horizontally mirrored so rod points left toward open water)
    this.anglerNode = createUiNode('CharAngler', 232, 232);
    this.anglerNode.setPosition(88, -106, 0);
    this.anglerNode.setScale(new Vec3(-1, 1, 1));
    this.anglerSprite = this.anglerNode.addComponent(Sprite);
    this.anglerSprite.type = Sprite.Type.SIMPLE;
    this.anglerSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.anglerSprite.spriteFrame = assets.whiteFrame;
    this.anglerSprite.color = Color.WHITE.clone();
    this.anglerNode.active = false;
    this.node.addChild(this.anglerNode);

    // 9. Foreground reeds cluster (gentle ambient sway along left shoreline)
    this.reedsLeftNode = createUiNode('FgReedsLeft', 150, 176);
    const reedsTf = this.reedsLeftNode.getComponent(UITransform);
    reedsTf?.setAnchorPoint(0.5, 0);
    this.reedsLeftNode.setPosition(-width / 2 + 58, -246, 0);
    this.reedsLeftSprite = this.reedsLeftNode.addComponent(Sprite);
    this.reedsLeftSprite.type = Sprite.Type.SIMPLE;
    this.reedsLeftSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.reedsLeftSprite.spriteFrame = assets.whiteFrame;
    this.reedsLeftSprite.color = Color.WHITE.clone();
    this.reedsLeftNode.active = false;
    this.node.addChild(this.reedsLeftNode);

    this.startAmbientAnimations();
    this.refreshArt();
    this.redrawLine();
  }

  private drawFallbackScenery(width: number, height: number): void {
    const g = this.fallbackGraphics;
    g.clear();

    // Pastel sky
    g.fillColor = HEALING_COLORS.skyPastel;
    g.rect(-width / 2, 20, width, height / 2 - 20);
    g.fill();

    // Soft clouds
    g.fillColor = new Color(255, 251, 242, 210);
    g.ellipse(-180, height / 2 - 140, 120, 42);
    g.ellipse(140, height / 2 - 180, 140, 48);
    g.fill();

    // Distant sage hills
    g.fillColor = new Color(168, 208, 148, 255);
    g.moveTo(-width / 2, 40);
    g.quadraticCurveTo(-160, 140, 40, 65);
    g.quadraticCurveTo(220, 10, width / 2, 95);
    g.lineTo(width / 2, 0);
    g.lineTo(-width / 2, 0);
    g.close();
    g.fill();

    // Turquoise water body
    g.fillColor = HEALING_COLORS.lakeTeal;
    g.rect(-width / 2, -height / 2, width, height / 2 + 30);
    g.fill();

    // Sunlit water shimmer band
    g.fillColor = new Color(180, 232, 238, 110);
    g.ellipse(-60, -90, 220, 60);
    g.fill();

    // Lush shoreline grass bank
    g.fillColor = HEALING_COLORS.willowGreen;
    g.ellipse(width / 2 - 80, -170, 220, 88);
    g.fill();

    // Rustic wooden dock
    g.fillColor = new Color(192, 152, 104, 255);
    g.rect(40, -190, 290, 66);
    g.fill();
    g.strokeColor = HEALING_COLORS.outlineBrown;
    g.lineWidth = 2;
    g.rect(40, -190, 290, 66);
    g.stroke();

    // Minimalist fallback angler silhouette on wooden dock (hidden once PNG sprites load)
    g.fillColor = new Color(96, 138, 122, 235);
    g.roundRect(148, -126, 46, 54, 16);
    g.fill();
    g.fillColor = new Color(242, 214, 184, 245);
    g.circle(171, -60, 15);
    g.fill();
    g.fillColor = new Color(235, 198, 126, 255);
    g.ellipse(171, -49, 26, 8);
    g.fill();

    // Purely decorative sleeping cat silhouette beside angler
    g.fillColor = new Color(230, 186, 132, 240);
    g.ellipse(246, -118, 18, 11);
    g.fill();
    g.circle(233, -112, 8);
    g.fill();
  }

  private startAmbientAnimations(): void {
    // Gentle reeds sway
    tween(this.reedsLeftNode)
      .repeatForever(
        tween()
          .to(2.4, { eulerAngles: new Vec3(0, 0, 2.2) }, { easing: 'sineInOut' })
          .to(2.4, { eulerAngles: new Vec3(0, 0, -1.8) }, { easing: 'sineInOut' })
      )
      .start();

    // Gentle bobber idle float
    tween(this.bobberNode)
      .repeatForever(
        tween()
          .to(1.2, { position: new Vec3(-158, -166, 0) }, { easing: 'sineInOut' })
          .to(1.2, { position: new Vec3(-158, -174, 0) }, { easing: 'sineInOut' })
      )
      .start();
  }

  private ensureRippleLoop(active: boolean, fast: boolean): void {
    if (this.disposed) return;
    if (!active) {
      this.rippleLoopActive = false;
      for (const r of this.rippleNodes) {
        Tween.stopAllByTarget(r.node);
        Tween.stopAllByTarget(r.op);
        r.op.opacity = 0;
        r.node.active = false;
      }
      return;
    }
    this.rippleLoopActive = true;
    const cycleSec = fast ? 0.9 : 1.8;
    for (let i = 0; i < this.rippleNodes.length; i += 1) {
      const r = this.rippleNodes[i];
      Tween.stopAllByTarget(r.node);
      Tween.stopAllByTarget(r.op);
      r.node.active = true;
      r.node.setScale(new Vec3(0.35, 0.35, 1));
      r.op.opacity = 0;
      const delay = (cycleSec / this.rippleNodes.length) * i;
      tween(r.node)
        .delay(delay)
        .repeatForever(
          tween()
            .call(() => r.node.setScale(new Vec3(0.35, 0.35, 1)))
            .to(cycleSec, { scale: new Vec3(1.5, 1.5, 1) }, { easing: 'quadOut' })
        )
        .start();
      tween(r.op)
        .delay(delay)
        .repeatForever(
          tween()
            .call(() => {
              r.op.opacity = 190;
            })
            .to(cycleSec, { opacity: 0 }, { easing: 'quadOut' })
        )
        .start();
    }
  }

  private redrawLine(): void {
    const g = this.lineGraphics;
    g.clear();
    const isLineOut =
      this.currentPhase === 'CASTING' ||
      this.currentPhase === 'WAITING' ||
      this.currentPhase === 'FIGHTING' ||
      this.currentPhase === 'SETTLING';
    this.bobberNode.active = isLineOut;
    if (!isLineOut) return;

    const rodTip =
      this.currentPhase === 'FIGHTING'
        ? new Vec3(-2, -16, 0)
        : this.currentPhase === 'CASTING'
          ? new Vec3(-12, -34, 0)
          : new Vec3(-18, -56, 0);
    const bobberPos = this.bobberNode.position;
    const midX = (rodTip.x + bobberPos.x) * 0.5;
    const sagY = this.currentPhase === 'FIGHTING' ? (rodTip.y + bobberPos.y) * 0.5 + 14 : Math.min(rodTip.y, bobberPos.y) - 24;

    g.strokeColor = new Color(74, 59, 50, 175);
    g.lineWidth = 2;
    g.moveTo(rodTip.x, rodTip.y);
    g.quadraticCurveTo(midX, sagY, bobberPos.x, bobberPos.y + 8);
    g.stroke();
  }

  updateState(regionId: string, phase: Phase): void {
    if (this.disposed) return;
    const regionChanged = this.currentRegionId !== regionId;
    const phaseChanged = this.currentPhase !== phase;
    this.currentRegionId = regionId;
    this.currentPhase = phase;

    if (regionChanged || phaseChanged) {
      this.refreshArt();
      this.redrawLine();
      const ripplesOn = phase === 'WAITING' || phase === 'FIGHTING' || phase === 'CASTING';
      this.ensureRippleLoop(ripplesOn, phase === 'FIGHTING');
    }
  }

  refreshArt(): void {
    if (this.disposed || !this.artLoader) return;

    const bgKey: HealingArtKey = this.currentRegionId.includes('river')
      ? 'bg_river_scene'
      : 'bg_pond_scene';
    const bgFrame = this.artLoader.getFrame(bgKey);
    if (bgFrame) {
      this.bgNode.active = true;
      this.bgSprite.spriteFrame = bgFrame;
      this.bgSprite.color = Color.WHITE.clone();
    } else {
      this.bgNode.active = false;
    }

    const poseKey: HealingArtKey =
      this.currentPhase === 'CASTING'
        ? 'char_angler_cast'
        : this.currentPhase === 'FIGHTING'
          ? 'char_angler_fight'
          : this.currentPhase === 'PAUSED'
            ? 'char_angler_rest'
            : 'char_angler_idle';
    const anglerFrame = this.artLoader.getFrame(poseKey);
    if (anglerFrame) {
      this.anglerNode.active = true;
      this.anglerSprite.spriteFrame = anglerFrame;
      this.anglerSprite.color = Color.WHITE.clone();
    } else {
      this.anglerNode.active = false;
    }
    this.fallbackNode.active = !(bgFrame && anglerFrame);

    const catFrame = this.artLoader.getFrame('char_cat_sleep');
    if (catFrame) {
      this.catNode.active = true;
      this.catSprite.spriteFrame = catFrame;
      this.catSprite.color = Color.WHITE.clone();
    } else {
      this.catNode.active = false;
    }

    const basketFrame = this.artLoader.getFrame('prop_basket');
    if (basketFrame) {
      this.basketNode.active = true;
      this.basketSprite.spriteFrame = basketFrame;
      this.basketSprite.color = Color.WHITE.clone();
    } else {
      this.basketNode.active = false;
    }

    const bobberFrame = this.artLoader.getFrame('prop_bobber');
    if (bobberFrame) {
      this.bobberSprite.spriteFrame = bobberFrame;
      this.bobberSprite.color = Color.WHITE.clone();
    }

    const reedsFrame = this.artLoader.getFrame('fg_reeds');
    if (reedsFrame) {
      this.reedsLeftNode.active = true;
      this.reedsLeftSprite.spriteFrame = reedsFrame;
      this.reedsLeftSprite.color = Color.WHITE.clone();
    } else {
      this.reedsLeftNode.active = false;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    Tween.stopAllByTarget(this.reedsLeftNode);
    Tween.stopAllByTarget(this.bobberNode);
    for (const r of this.rippleNodes) {
      Tween.stopAllByTarget(r.node);
      Tween.stopAllByTarget(r.op);
    }
  }
}
