/**
 * FE-UI-002 Phase A Illustrated Waterside Fishing Stage (Cocos Creator 3.8.8).
 *
 * Renders the V1-faithful "清新治愈插画风" layered waterside stage:
 *   1. Seamless sky extension + full-bleed pond/river background with empty pier
 *   2. Concentric water ripples + Bezier fishing line + floating bobber
 *   3. Pier props (woven basket, purely decorative sleeping calico cat)
 *   4. Unmirrored straw-hat angler posing by `PublicFishing.phase`
 *   5. Foreground left cattails and right reeds with gentle breeze sway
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
import {
  HOME_BG_HEIGHT,
  HOME_BG_WIDTH,
  HOME_BOBBER_POS,
  HOME_BOBBER_SIZE,
  HOME_BASKET_POS,
  HOME_BASKET_SIZE,
  HOME_CATTAILS_POS,
  HOME_CATTAILS_SIZE,
  HOME_CAT_POS,
  HOME_CAT_SIZE,
  HOME_REEDS_RIGHT_POS,
  HOME_REEDS_RIGHT_SIZE,
  HOME_SKY_EXTEND_HEIGHT,
  HOME_SKY_EXTEND_Y,
  resolveAnglerPoseLayout,
} from '../home/HomeV2LayoutSpec';

export class FishingSceneStage {
  readonly node: Node;
  private readonly assets: UiAssets;
  private readonly artLoader: HealingArtLoader | null;

  private readonly fallbackNode: Node;
  private readonly fallbackGraphics: Graphics;
  private readonly skyExtendNode: Node;
  private readonly skyExtendSprite: Sprite;
  private readonly bottomExtendNode: Node;
  private readonly bottomExtendSprite: Sprite;
  private readonly bgNode: Node;
  private readonly bgSprite: Sprite;
  private readonly lineGraphics: Graphics;
  private readonly rippleNodes: { node: Node; gfx: Graphics; op: UIOpacity }[] = [];
  private readonly bobberNode: Node;
  private readonly bobberSprite: Sprite;
  private readonly basketNode: Node;
  private readonly basketSprite: Sprite;
  private readonly catNode: Node;
  private readonly catSprite: Sprite;
  private readonly anglerNode: Node;
  private readonly anglerSprite: Sprite;
  private readonly reedsLeftNode: Node;
  private readonly reedsLeftSprite: Sprite;
  private readonly reedsRightNode: Node;
  private readonly reedsRightSprite: Sprite;

  private currentRegionId = 'region.pond';
  private currentPhase: Phase = 'IDLE';
  private disposed = false;

  constructor(
    width: number,
    height: number,
    assets: UiAssets,
    artLoader?: HealingArtLoader | null
  ) {
    this.assets = assets;
    this.artLoader = artLoader ?? null;
    this.node = createUiNode('FishingSceneStage', width, height);

    // 1. Procedural watercolor fallback backdrop (visible only before real PNGs finish loading)
    const fallbackNode = createUiNode('SceneWatercolorFallback', width, height);
    this.fallbackNode = fallbackNode;
    this.fallbackGraphics = fallbackNode.addComponent(Graphics);
    this.drawFallbackScenery(width, height);
    this.node.addChild(fallbackNode);

    // 2. Top seamless sky extension (covers tall screens like 430x900 behind WeChat capsule)
    this.skyExtendNode = createUiNode('SceneSkyExtend', HOME_BG_WIDTH, HOME_SKY_EXTEND_HEIGHT);
    this.skyExtendNode.setPosition(0, HOME_SKY_EXTEND_Y, 0);
    this.skyExtendSprite = this.skyExtendNode.addComponent(Sprite);
    this.skyExtendSprite.type = Sprite.Type.SIMPLE;
    this.skyExtendSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.skyExtendSprite.spriteFrame = assets.whiteFrame;
    this.skyExtendSprite.color = Color.WHITE.clone();
    this.skyExtendNode.active = false;
    this.node.addChild(this.skyExtendNode);

    // 2b. Bottom seamless waterside extension (covers tall screens like 430x900 behind lowered bottom dock/nav)
    this.bottomExtendNode = createUiNode('SceneBottomExtend', HOME_BG_WIDTH, HOME_BG_HEIGHT);
    this.bottomExtendNode.setPosition(0, -HOME_BG_HEIGHT, 0);
    this.bottomExtendNode.setScale(1, -1, 1);
    this.bottomExtendSprite = this.bottomExtendNode.addComponent(Sprite);
    this.bottomExtendSprite.type = Sprite.Type.SIMPLE;
    this.bottomExtendSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.bottomExtendSprite.spriteFrame = assets.whiteFrame;
    this.bottomExtendSprite.color = Color.WHITE.clone();
    this.bottomExtendNode.active = false;
    this.node.addChild(this.bottomExtendNode);

    // 3. Full-bleed V1 illustrated region background layer (9:16 exact aspect)
    this.bgNode = createUiNode('SceneBgArt', HOME_BG_WIDTH, HOME_BG_HEIGHT);
    this.bgNode.setPosition(0, 0, 0);
    this.bgSprite = this.bgNode.addComponent(Sprite);
    this.bgSprite.type = Sprite.Type.SIMPLE;
    this.bgSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.bgSprite.spriteFrame = assets.whiteFrame;
    this.bgSprite.color = Color.WHITE.clone();
    this.bgNode.active = false;
    this.node.addChild(this.bgNode);

    // 4. Expanding water ripple pool around bobber
    for (let i = 0; i < 3; i += 1) {
      const rn = createUiNode(`WaterRipple_${i}`, 110, 44);
      rn.setPosition(HOME_BOBBER_POS.x, HOME_BOBBER_POS.y - 10, 0);
      const gfx = rn.addComponent(Graphics);
      gfx.strokeColor = new Color(255, 253, 246, 215);
      gfx.lineWidth = 2.2;
      gfx.ellipse(0, 0, 36, 12);
      gfx.stroke();
      const op = rn.addComponent(UIOpacity);
      op.opacity = 0;
      this.node.addChild(rn);
      this.rippleNodes.push({ node: rn, gfx, op });
    }

    // 5. Fishing line (Bezier curve drawn dynamically from pose rod tip to bobber)
    const lineNode = createUiNode('FishingLineOverlay', HOME_BG_WIDTH, HOME_BG_HEIGHT);
    this.lineGraphics = lineNode.addComponent(Graphics);
    this.node.addChild(lineNode);

    // 6. Bobber sprite
    this.bobberNode = createUiNode('PropBobber', HOME_BOBBER_SIZE.width, HOME_BOBBER_SIZE.height);
    this.bobberNode.setPosition(HOME_BOBBER_POS.x, HOME_BOBBER_POS.y, 0);
    this.bobberSprite = this.bobberNode.addComponent(Sprite);
    this.bobberSprite.type = Sprite.Type.SIMPLE;
    this.bobberSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.bobberSprite.spriteFrame = assets.whiteFrame;
    this.bobberSprite.color = new Color(232, 92, 74, 255);
    this.node.addChild(this.bobberNode);

    // 7. Decorative wicker basket on wooden pier
    this.basketNode = createUiNode('PropBasket', HOME_BASKET_SIZE.width, HOME_BASKET_SIZE.height);
    this.basketNode.setPosition(HOME_BASKET_POS.x, HOME_BASKET_POS.y, 0);
    this.basketSprite = this.basketNode.addComponent(Sprite);
    this.basketSprite.type = Sprite.Type.SIMPLE;
    this.basketSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.basketSprite.spriteFrame = assets.whiteFrame;
    this.basketSprite.color = Color.WHITE.clone();
    this.basketNode.active = false;
    this.node.addChild(this.basketNode);

    // 8. Purely decorative sleepy calico cat on wooden pier (zero gameplay stats or rewards)
    this.catNode = createUiNode('DecorCatSleep', HOME_CAT_SIZE.width, HOME_CAT_SIZE.height);
    this.catNode.setPosition(HOME_CAT_POS.x, HOME_CAT_POS.y, 0);
    this.catSprite = this.catNode.addComponent(Sprite);
    this.catSprite.type = Sprite.Type.SIMPLE;
    this.catSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.catSprite.spriteFrame = assets.whiteFrame;
    this.catSprite.color = Color.WHITE.clone();
    this.catNode.active = false;
    this.node.addChild(this.catNode);

    // 9. Straw-hat angler character (already faces 3/4 left, unmirrored)
    const initPose = resolveAnglerPoseLayout('IDLE');
    this.anglerNode = createUiNode('CharAngler', initPose.size, initPose.size);
    this.anglerNode.setPosition(initPose.center.x, initPose.center.y, 0);
    this.anglerSprite = this.anglerNode.addComponent(Sprite);
    this.anglerSprite.type = Sprite.Type.SIMPLE;
    this.anglerSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.anglerSprite.spriteFrame = assets.whiteFrame;
    this.anglerSprite.color = Color.WHITE.clone();
    this.anglerNode.active = false;
    this.node.addChild(this.anglerNode);

    // 10. Foreground left cattails & right shoreline reeds
    this.reedsLeftNode = createUiNode('FgReedsLeft', HOME_CATTAILS_SIZE.width, HOME_CATTAILS_SIZE.height);
    this.reedsLeftNode.getComponent(UITransform)?.setAnchorPoint(0.5, 0);
    this.reedsLeftNode.setPosition(HOME_CATTAILS_POS.x, HOME_CATTAILS_POS.y, 0);
    this.reedsLeftSprite = this.reedsLeftNode.addComponent(Sprite);
    this.reedsLeftSprite.type = Sprite.Type.SIMPLE;
    this.reedsLeftSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.reedsLeftSprite.spriteFrame = assets.whiteFrame;
    this.reedsLeftSprite.color = Color.WHITE.clone();
    this.reedsLeftNode.active = false;
    this.node.addChild(this.reedsLeftNode);

    this.reedsRightNode = createUiNode('FgReedsRight', HOME_REEDS_RIGHT_SIZE.width, HOME_REEDS_RIGHT_SIZE.height);
    this.reedsRightNode.getComponent(UITransform)?.setAnchorPoint(0.5, 0);
    this.reedsRightNode.setPosition(HOME_REEDS_RIGHT_POS.x, HOME_REEDS_RIGHT_POS.y, 0);
    this.reedsRightSprite = this.reedsRightNode.addComponent(Sprite);
    this.reedsRightSprite.type = Sprite.Type.SIMPLE;
    this.reedsRightSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.reedsRightSprite.spriteFrame = assets.whiteFrame;
    this.reedsRightSprite.color = Color.WHITE.clone();
    this.reedsRightNode.active = false;
    this.node.addChild(this.reedsRightNode);

    this.startAmbientAnimations();
    this.refreshArt();
    this.redrawLine();
  }

  private drawFallbackScenery(width: number, height: number): void {
    const g = this.fallbackGraphics;
    g.clear();

    // Pastel sky extending above top edge for tall screens
    g.fillColor = HEALING_COLORS.skyPastel;
    g.rect(-width / 2, 0, width, height / 2 + 240);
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
    g.rect(-width / 2, -height / 2 - 120, width, height / 2 + 150);
    g.fill();
  }

  private startAmbientAnimations(): void {
    // Gentle cattails & reeds sway
    tween(this.reedsLeftNode)
      .repeatForever(
        tween()
          .to(2.6, { eulerAngles: new Vec3(0, 0, 1.8) }, { easing: 'sineInOut' })
          .to(2.6, { eulerAngles: new Vec3(0, 0, -1.4) }, { easing: 'sineInOut' })
      )
      .start();

    tween(this.reedsRightNode)
      .repeatForever(
        tween()
          .to(2.9, { eulerAngles: new Vec3(0, 0, -1.5) }, { easing: 'sineInOut' })
          .to(2.9, { eulerAngles: new Vec3(0, 0, 1.2) }, { easing: 'sineInOut' })
      )
      .start();

    // Gentle peaceful cat breathing (purely decorative)
    tween(this.catNode)
      .repeatForever(
        tween()
          .to(2.2, { scale: new Vec3(1.02, 0.985, 1) }, { easing: 'sineInOut' })
          .to(2.2, { scale: new Vec3(1, 1, 1) }, { easing: 'sineInOut' })
      )
      .start();

    this.restartBobberTween(false);
  }

  private restartBobberTween(isFighting: boolean): void {
    Tween.stopAllByTarget(this.bobberNode);
    this.bobberNode.setPosition(HOME_BOBBER_POS.x, HOME_BOBBER_POS.y, 0);
    const amp = isFighting ? 6 : 3.5;
    const dur = isFighting ? 0.35 : 1.3;
    tween(this.bobberNode)
      .repeatForever(
        tween()
          .to(dur, { position: new Vec3(HOME_BOBBER_POS.x, HOME_BOBBER_POS.y + amp, 0) }, { easing: 'sineInOut' })
          .to(dur, { position: new Vec3(HOME_BOBBER_POS.x, HOME_BOBBER_POS.y - amp, 0) }, { easing: 'sineInOut' })
      )
      .start();
  }

  private ensureRippleLoop(active: boolean, fast: boolean): void {
    if (this.disposed) return;
    if (!active) {
      for (const r of this.rippleNodes) {
        Tween.stopAllByTarget(r.node);
        Tween.stopAllByTarget(r.op);
        r.op.opacity = 0;
        r.node.active = false;
      }
      return;
    }
    const cycleSec = fast ? 0.95 : 1.9;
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
            .to(cycleSec, { scale: new Vec3(1.45, 1.45, 1) }, { easing: 'quadOut' })
        )
        .start();
      tween(r.op)
        .delay(delay)
        .repeatForever(
          tween()
            .call(() => {
              r.op.opacity = 185;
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

    const pose = resolveAnglerPoseLayout(this.currentPhase);
    const rodTip = pose.rodTipStage;
    const bobberEnd = new Vec3(HOME_BOBBER_POS.x, HOME_BOBBER_POS.y + 14, 0);
    const midX = (rodTip.x + bobberEnd.x) * 0.5;
    const sagY =
      this.currentPhase === 'FIGHTING'
        ? (rodTip.y + bobberEnd.y) * 0.5 + 12
        : (rodTip.y + bobberEnd.y) * 0.5 - 18;

    g.strokeColor = new Color(246, 242, 232, 215);
    g.lineWidth = 2;
    g.moveTo(rodTip.x, rodTip.y);
    g.quadraticCurveTo(midX, sagY, bobberEnd.x, bobberEnd.y);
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
      if (phaseChanged) {
        this.restartBobberTween(phase === 'FIGHTING');
      }
    }
  }

  /** Anchors foreground reeds with the lowered bottom nav on tall screens (keeps scene/pier/angler aligned). */
  setTallBottomShift(shift: number): void {
    const s = Math.max(0, Math.min(200, Math.round(shift)));
    this.reedsLeftNode.setPosition(HOME_CATTAILS_POS.x, HOME_CATTAILS_POS.y - s, 0);
    this.reedsRightNode.setPosition(HOME_REEDS_RIGHT_POS.x, HOME_REEDS_RIGHT_POS.y - s, 0);
  }

  refreshArt(): void {
    if (this.disposed || !this.artLoader) return;

    const skyFrame = this.artLoader.getFrame('home_v2_bg_sky_extend');
    if (skyFrame) {
      this.skyExtendNode.active = true;
      this.skyExtendSprite.spriteFrame = skyFrame;
      this.skyExtendSprite.color = Color.WHITE.clone();
    } else {
      this.skyExtendNode.active = false;
    }

    const bgKey: HealingArtKey = this.currentRegionId.includes('river')
      ? 'home_v2_bg_river'
      : 'home_v2_bg_pond';
    const bgFrame = this.artLoader.getFrame(bgKey);
    if (bgFrame) {
      this.bgNode.active = true;
      this.bgSprite.spriteFrame = bgFrame;
      this.bgSprite.color = Color.WHITE.clone();
      this.bottomExtendNode.active = true;
      this.bottomExtendSprite.spriteFrame = bgFrame;
      this.bottomExtendSprite.color = Color.WHITE.clone();
    } else {
      this.bgNode.active = false;
      this.bottomExtendNode.active = false;
    }

    const pose = resolveAnglerPoseLayout(this.currentPhase);
    this.anglerNode.setPosition(pose.center.x, pose.center.y, 0);
    this.anglerNode.getComponent(UITransform)?.setContentSize(pose.size, pose.size);
    const anglerFrame = this.artLoader.getFrame(pose.artKey);
    if (anglerFrame) {
      this.anglerNode.active = true;
      this.anglerSprite.spriteFrame = anglerFrame;
      this.anglerSprite.color = Color.WHITE.clone();
    } else {
      this.anglerNode.active = false;
    }
    this.fallbackNode.active = !(bgFrame && anglerFrame);

    const catFrame = this.artLoader.getFrame('home_v2_prop_cat');
    if (catFrame) {
      this.catNode.active = true;
      this.catSprite.spriteFrame = catFrame;
      this.catSprite.color = Color.WHITE.clone();
    } else {
      this.catNode.active = false;
    }

    const basketFrame = this.artLoader.getFrame('home_v2_prop_basket');
    if (basketFrame) {
      this.basketNode.active = true;
      this.basketSprite.spriteFrame = basketFrame;
      this.basketSprite.color = Color.WHITE.clone();
    } else {
      this.basketNode.active = false;
    }

    const bobberFrame = this.artLoader.getFrame('home_v2_prop_bobber');
    if (bobberFrame) {
      this.bobberSprite.spriteFrame = bobberFrame;
      this.bobberSprite.color = Color.WHITE.clone();
    }

    const cattailsFrame = this.artLoader.getFrame('home_v2_fg_cattails');
    if (cattailsFrame) {
      this.reedsLeftNode.active = true;
      this.reedsLeftSprite.spriteFrame = cattailsFrame;
      this.reedsLeftSprite.color = Color.WHITE.clone();
    } else {
      this.reedsLeftNode.active = false;
    }

    const reedsRightFrame = this.artLoader.getFrame('home_v2_fg_reeds_right');
    if (reedsRightFrame) {
      this.reedsRightNode.active = true;
      this.reedsRightSprite.spriteFrame = reedsRightFrame;
      this.reedsRightSprite.color = Color.WHITE.clone();
    } else {
      this.reedsRightNode.active = false;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    Tween.stopAllByTarget(this.reedsLeftNode);
    Tween.stopAllByTarget(this.reedsRightNode);
    Tween.stopAllByTarget(this.catNode);
    Tween.stopAllByTarget(this.bobberNode);
    for (const r of this.rippleNodes) {
      Tween.stopAllByTarget(r.node);
      Tween.stopAllByTarget(r.op);
    }
  }
}
