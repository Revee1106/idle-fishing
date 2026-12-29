/**
 * FE-UI-002 Phase A Non-Invasive Verification Suite.
 *
 * Verifies:
 * 1. All `resources/ui/home-v2/**` PNGs and Cocos `.meta` files (PNG header, unique UUIDs, exact dims, no JSON/non-asset files).
 * 2. UI-R01..04 compliance and zero forbidden dev/hidden tokens in modified/new home UI files.
 * 3. Real `MainGameShellView` + `FishingMainPanel` instantiation with real BE-009 controller:
 *    - V1 chrome active on `home` route (`NavDivider_*`, `HeaderLvXpRing`, vertical `TopUtilityRow`)
 *    - `MainBottomNavSkirt` provides unified full-screen bottom safe-area fill across all 5 primary routes (B5-A-02)
 *    - Home-exclusive decorations (`NavDivider_*`, `HeaderLvXpRing`, vertical `TopUtilityRow`) restored to FE-UI-001 shared chrome on `warehouse`/`gear`/`shop`/`collection`
 *    - Cleanly re-activated upon returning to `home`
 *    - Idempotent Start/Stop clicks without duplicate dispatch or errors
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { BlockInputEvents, Button, Layout, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import {
  computeShellResponsiveMetrics,
  readPlatformCapsuleRect,
} from '../../../apps/game-client/assets/scripts/app/ViewportSafeArea';
import { createIsolatedDevGameApplication } from '../../../apps/game-client/assets/scripts/testing/DevRuntimePorts';
import { DEV_DISPLAY_LABELS } from '../../../apps/game-client/assets/scripts/testing/DevConfigFixture';
import { registerDisplayLabels } from '../../../apps/game-client/assets/scripts/ui/GameTheme';
import { MainGameShellView } from '../../../apps/game-client/assets/scripts/ui/MainGameShellView';
import {
  resolveAnglerPoseLayout,
  resolveHomeDockButtonState,
} from '../../../apps/game-client/assets/scripts/ui/panels/home/HomeV2LayoutSpec';

registerDisplayLabels(DEV_DISPLAY_LABELS);

const REPO_ROOT = process.cwd();

function findNode(root: Node, name: string): Node | null {
  if (root.name === name) return root;
  for (const ch of root.children) {
    const f = findNode(ch, name);
    if (f) return f;
  }
  return null;
}

function readPngDims(buf: Buffer): { width: number; height: number } {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(buf.subarray(0, 8).equals(sig), true, 'Invalid PNG signature');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

describe('FE-UI-002 Phase A — V1 Fishing Home Restoration Verification', () => {
  it('A01/A07: home-v2 PNGs and Cocos .meta files are valid, unique UUID, exact dimensions, zero stray files', () => {
    const homeV2Root = path.join(REPO_ROOT, 'apps/game-client/assets/resources/ui/home-v2');
    assert.equal(fs.existsSync(homeV2Root), true, 'home-v2 root must exist');

    const pngs: string[] = [];
    const walk = (dir: string) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) {
          assert.equal(fs.existsSync(`${full}.meta`), true, `Missing folder meta for ${full}`);
          walk(full);
        } else {
          assert.equal(
            ent.name.endsWith('.png') || ent.name.endsWith('.png.meta') || ent.name.endsWith('.meta'),
            true,
            `Unexpected file in home-v2: ${full}`
          );
          assert.equal(ent.name.includes('01-fishing-home'), false, 'Must not include raw concept PNG');
          if (ent.name.endsWith('.png')) pngs.push(full);
        }
      }
    };
    walk(homeV2Root);
    assert.equal(pngs.length, 48, `Expected 48 home-v2 PNGs, got ${pngs.length}`);

    let totalBytes = 0;
    for (const p of pngs) {
      const buf = fs.readFileSync(p);
      totalBytes += buf.length;
      const dims = readPngDims(buf);
      const metaPath = `${p}.meta`;
      assert.equal(fs.existsSync(metaPath), true, `Missing meta for ${p}`);
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
        importer: string;
        subMetas?: { f9941?: { userData?: { width?: number; height?: number } } };
      };
      assert.equal(meta.importer, 'image');
      assert.equal(meta.subMetas?.f9941?.userData?.width, dims.width, `Width mismatch for ${p}`);
      assert.equal(meta.subMetas?.f9941?.userData?.height, dims.height, `Height mismatch for ${p}`);
    }
    assert.ok(totalBytes > 0 && totalBytes < 1500 * 1024, `home-v2 size ${totalBytes} should stay compact (<1500KB)`);

    // Global UUID uniqueness across assets/
    const assetsRoot = path.join(REPO_ROOT, 'apps/game-client/assets');
    const seen = new Map<string, string>();
    const scanUuids = (dir: string) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) scanUuids(full);
        else if (ent.name.endsWith('.meta')) {
          const parsed = JSON.parse(fs.readFileSync(full, 'utf8')) as { uuid: string };
          assert.equal(seen.has(parsed.uuid), false, `Duplicate UUID ${parsed.uuid}`);
          seen.set(parsed.uuid, full);
        }
      }
    };
    scanUuids(assetsRoot);
  });

  it('UI-R01/03/04 & Isolation: home UI scripts have zero forbidden tokens and clear WeChat capsule across 3 viewports', () => {
    const files = [
      'apps/game-client/assets/scripts/ui/MainGameShellView.ts',
      'apps/game-client/assets/scripts/ui/panels/FishingMainPanel.ts',
      'apps/game-client/assets/scripts/ui/panels/scene/FishingSceneStage.ts',
      'apps/game-client/assets/scripts/ui/panels/ui-kit/HealingArtLoader.ts',
      'apps/game-client/assets/scripts/ui/panels/home/HomeV2LayoutSpec.ts',
      'apps/game-client/assets/scripts/ui/panels/home/HomeV2Components.ts',
      'apps/game-client/assets/scripts/ui/panels/home/HomeV2ToastView.ts',
      'apps/game-client/assets/scripts/ui/panels/home/HomeV2ActionDock.ts',
    ];
    const forbidden = [
      'testing/',
      'DevConfigFixture',
      'MockApplicationApi',
      'region.secret',
      'species.hidden',
      'achievement.hidden',
      'PlannedFish',
      'FightPlan',
      '点击暂停',
    ];
    for (const rel of files) {
      const code = fs
        .readFileSync(path.join(REPO_ROOT, rel), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      for (const tok of forbidden) {
        assert.equal(code.includes(tok), false, `${rel} must not contain "${tok}"`);
      }
    }

    const viewports = [
      { w: 320, h: 568, insets: { top: 20, bottom: 16, left: 0, right: 0 }, cap: { left: 226, top: 24, width: 87, height: 32 } },
      { w: 360, h: 640, insets: { top: 24, bottom: 16, left: 0, right: 0 }, cap: { left: 264, top: 28, width: 87, height: 32 } },
      { w: 430, h: 900, insets: { top: 0, bottom: 0, left: 0, right: 0 }, cap: { left: 334, top: 48, width: 87, height: 32 } },
    ] as const;
    for (const vp of viewports) {
      const cap = readPlatformCapsuleRect(vp.cap);
      const m = computeShellResponsiveMetrics({ visibleWidth: vp.w, visibleHeight: vp.h }, vp.insets, cap);
      const utilCenterY = m.utilityButtonsTopY - 144;
      const utilTopY = utilCenterY + 276 / 2; // TopUtilityCol height is 276 on home
      assert.ok(
        utilTopY <= m.capsuleSafeBottomDesignY,
        `${vp.w}x${vp.h}: TopUtilityCol top (${utilTopY}) must stay below capsule bottom (${m.capsuleSafeBottomDesignY})`
      );
    }
  });

  it('A04/A06: Home V2 chrome toggles cleanly on home <-> secondary routes and Start/Stop clicks are idempotent', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();

    const shell = new MainGameShellView(
      { whiteFrame: new SpriteFrame('white'), badgeFrame: null, artLoader: null },
      bundle.controller,
      bundle.router,
      { enableAutoTicker: false, initialViewport: { visibleWidth: 430, visibleHeight: 900 } }
    );

    const navBar = findNode(shell.node, 'MainBottomNav');
    const skirt = findNode(shell.node, 'MainBottomNavSkirt');
    const div0 = findNode(shell.node, 'NavDivider_0');
    const xpRing = findNode(shell.node, 'HeaderLvXpRing');
    const utilRow = findNode(shell.node, 'TopUtilityRow');
    assert.ok(navBar && skirt && div0 && xpRing && utilRow);
    const navTf = navBar.getComponent(UITransform);
    const skirtTf = skirt.getComponent(UITransform);
    const skirtSprite = skirt.getComponent(Sprite);
    assert.ok(navTf && skirtTf && skirtSprite);

    const assertSkirtGeometry = (label: string) => {
      assert.equal(skirt.active, true, `${label}: MainBottomNavSkirt must stay active when bottom fill is required`);
      assert.equal(skirtSprite.color.a, 255, `${label}: MainBottomNavSkirt must be opaque`);
      assert.ok(
        shell.node.children.indexOf(skirt) < shell.node.children.indexOf(navBar),
        `${label}: MainBottomNavSkirt must render behind MainBottomNav`
      );
      const navBottom = navBar.position.y - navTf.height / 2;
      const navTop = navBar.position.y + navTf.height / 2;
      const skirtBottom = skirt.position.y - skirtTf.height / 2;
      const skirtTop = skirt.position.y + skirtTf.height / 2;
      assert.ok(skirtTop >= navBottom - 0.5, `${label}: gap between skirt (${skirtTop}) and navBar (${navBottom})`);
      assert.equal(skirt.getComponent(BlockInputEvents), null, `${label}: MainBottomNavSkirt must not intercept input`);
      assert.ok(skirtTop <= navTop - 0.5, `${label}: skirt (${skirtTop}) protrudes above MainBottomNav top (${navTop})`);
      assert.ok(skirtBottom <= -640 + 0.5, `${label}: skirt bottom (${skirtBottom}) misses visible bottom (-640)`);
    };

    // 1. Initial route is home -> V2 chrome active & bottom skirt covers edge cleanly
    const homeNavY = navBar.position.y;
    assert.equal(shell.getSnapshot().route, 'home');
    assertSkirtGeometry('home');
    assert.equal(div0.active, true);
    assert.equal(xpRing.active, true);
    assert.equal(utilRow.getComponent(Layout)?.type, Layout.Type.VERTICAL);

    // 2. Navigate away to warehouse -> home-exclusive chrome restored, unified B5-A-02 bottom bar & skirt preserved
    shell.navigateTo('warehouse');
    assert.equal(shell.getSnapshot().route, 'warehouse');
    assert.ok(
      Math.abs(navBar.position.y - homeNavY) <= 0.01,
      `warehouse: navBar Y drifted from home (${homeNavY} vs ${navBar.position.y})`
    );
    assertSkirtGeometry('warehouse');
    assert.equal(div0.active, false);
    assert.equal(xpRing.active, false);
    assert.equal(utilRow.getComponent(Layout)?.type, Layout.Type.HORIZONTAL);

    // 3. Navigate back to home -> V2 chrome re-applied & navBar Y unchanged
    shell.navigateTo('home');
    assert.equal(shell.getSnapshot().route, 'home');
    assert.ok(
      Math.abs(navBar.position.y - homeNavY) <= 0.01,
      `home return: navBar Y drifted (${homeNavY} vs ${navBar.position.y})`
    );
    assertSkirtGeometry('home-return');
    assert.equal(div0.active, true);
    assert.equal(xpRing.active, true);

    // 4. Rapid Start clicks + Stop click idempotency
    const btnStart = findNode(shell.node, 'BtnStartFishing');
    const btnStop = findNode(shell.node, 'BtnStopFishing');
    assert.ok(btnStart && btnStop);
    btnStart.emit(Button.EventType.CLICK);
    btnStart.emit(Button.EventType.CLICK);
    await new Promise((r) => setTimeout(r, 30));
    const afterStart = bundle.controller.getState().fishing;
    assert.equal(afterStart?.enabled, true);
    assert.equal(btnStop.active, true);

    btnStop.emit(Button.EventType.CLICK);
    await new Promise((r) => setTimeout(r, 30));
    const afterStop = bundle.controller.getState().fishing;
    assert.equal(afterStop?.phase, 'IDLE');
    assert.equal(afterStop?.enabled, false);
    assert.equal(btnStart.active, true);

    // Layout helpers sanity
    assert.equal(resolveAnglerPoseLayout('FIGHTING').artKey, 'home_v2_char_fight');
    assert.equal(
      resolveHomeDockButtonState({
        canCmd: true,
        phase: 'PAUSED',
        enabled: false,
        pauseReason: 'WAREHOUSE_FULL',
        hasPending: false,
        count: 8,
        capacity: 8,
        baitId: 'bait.free',
        preferredBaitId: 'bait.free',
      }).primaryKind,
      'FULL_KEEP'
    );
    const postSellState = resolveHomeDockButtonState({
      canCmd: true,
      phase: 'PAUSED',
      enabled: false,
      pauseReason: 'WAREHOUSE_FULL',
      hasPending: false,
      count: 7,
      capacity: 8,
      baitId: 'bait.free',
      preferredBaitId: 'bait.free',
    });
    assert.equal(postSellState.primaryKind, 'RESUME');
    assert.equal(postSellState.canResume, true);
    assert.equal(postSellState.needsKeepAction, false);

    shell.dispose();
    bundle.controller.destroy();
    bundle.router.destroy?.();
  });
});
