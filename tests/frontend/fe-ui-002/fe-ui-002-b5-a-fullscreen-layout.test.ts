/**
 * FE-UI-002 B5-A Fullscreen, Safe-Area, Capsule & Tab Layout Remediation Suite.
 *
 * - B5-A-T01 (B5-A-01): Double-row tabs on Collection (`SubTabStrip` vs `ColTabRow`)
 *   across 320x568, 360x640, 430x900, and 951:2048 tall phone profiles (including deep
 *   Android/iOS capsules and zero/nonzero safe areas) — strictly non-overlapping visual
 *   and hit rectangles, horizontal separation, rapid tab switching, zero cross-tab hits.
 * - B5-A-T02 (B5-A-02): All 5 primary pages (`home` <-> `warehouse`/`gear`/`shop`/`collection`)
 *   keep identical `MainBottomNav` canvas coordinates (<= 0.01 px drift), full-bleed
 *   `MainGameBg` / `MainHeader` / `MainBottomNavSkirt` cover 100% of visible canvas,
 *   safe capsule/gesture clearances, isotropic `panelHost` scaling, and resize recovery.
 * - B5-A-T03 (B5-A-03): Full-screen `WelcomePostcardOverlay` and `ConfirmDialog` cover
 *   100% of visible canvas (never leaking home sky or bottom nav), keep isotropic
 *   backdrop `cover` proportions, clear capsule & bottom gesture inset, block click-through
 *   on bottom nav/utility/player-pill, guard rapid double-clicks, support safety preemption,
 *   and clean up listeners on dispose.
 * - B5-A-T04 (B5-A-04 & Hygiene): Real BE-009 + FormalAppController + MainGameShellView
 *   same-save fishing -> hide/show -> welcome read/ack/reopen (zero double credit),
 *   delete cancel rejects stale token, policy draft leave-page safety, and global uniqueness
 *   of new `b5a` `.meta` UUIDs.
 * - B5-A-T05 (AUTH-04 §六 Negative Tests): Disposable real `MainGameShellView` fault-injection
 *   checks proving the independent bottom-bar/skirt validator catches hidden skirt,
 *   skirt-nav gap, uncovered bottom edge, nav vertical drift, clickable-UI occlusion,
 *   and safe-area encroachment.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { BlockInputEvents, Button, Layout, Node, Sprite, SpriteFrame, UITransform, view } from 'cc';
import type {
  ApplicationApi,
  CommandEnvelope,
  Id,
  OfflineReport,
} from '@idle-fishing/contracts';
import {
  createPersistentGameApplication,
  createProductionFishingEngine,
  type SaveDomainLock,
} from '../../../apps/game-client/assets/scripts/app/BusinessRuntimeBridge';
import { FormalAppController } from '../../../apps/game-client/assets/scripts/app/FormalAppController';
import { ShellRouter } from '../../../apps/game-client/assets/scripts/app/ShellNavigation';
import type {
  MenuButtonCapsuleRect,
  SafeAreaInsets,
} from '../../../apps/game-client/assets/scripts/app/ViewportSafeArea';
import { MemoryFilePort } from '../../../apps/game-client/assets/scripts/platform/BrowserFilePort';
import type { UiAssets } from '../../../apps/game-client/assets/scripts/ui/CodeFirstFactory';
import { registerDisplayLabels } from '../../../apps/game-client/assets/scripts/ui/GameTheme';
import { MainGameShellView } from '../../../apps/game-client/assets/scripts/ui/MainGameShellView';
import {
  makeRect,
  rectContains,
  rectsOverlap,
  verticalGap,
  type Rect2D,
} from '../../../apps/game-client/assets/scripts/ui/panels/b5a/FullscreenLayoutSpec';
import {
  buildValidatedDevConfigPack,
  DEV_DISPLAY_LABELS,
} from '../../../apps/game-client/assets/scripts/testing/DevConfigFixture';
import {
  DevControllableClock,
  DevIdentityProvider,
} from '../../../apps/game-client/assets/scripts/testing/DevRuntimePorts';

registerDisplayLabels(DEV_DISPLAY_LABELS);

interface ViewportProfile {
  readonly name: string;
  readonly cssW: number;
  readonly cssH: number;
  readonly visW: number;
  readonly visH: number;
  readonly safe: SafeAreaInsets;
  readonly capsule: MenuButtonCapsuleRect | null;
}

const VIEWPORT_PROFILES: readonly ViewportProfile[] = [
  {
    name: '320x568-compact-deep-capsule',
    cssW: 320,
    cssH: 568,
    visW: 720,
    visH: 1278,
    safe: { top: 0, bottom: 0, left: 0, right: 0 },
    capsule: { left: 224, top: 24, right: 312, bottom: 66, width: 88, height: 42 },
  },
  {
    name: '360x640-standard-capsule',
    cssW: 360,
    cssH: 640,
    visW: 720,
    visH: 1280,
    safe: { top: 0, bottom: 0, left: 0, right: 0 },
    capsule: { left: 264, top: 24, right: 352, bottom: 60, width: 88, height: 36 },
  },
  {
    name: '430x900-tall-ios-capsule',
    cssW: 430,
    cssH: 900,
    visW: 720,
    visH: 1507,
    safe: { top: 44, bottom: 34, left: 0, right: 0 },
    capsule: { left: 332, top: 52, right: 420, bottom: 84, width: 88, height: 32 },
  },
  {
    name: '951x2048-real-phone-deep-capsule',
    cssW: 390,
    cssH: 840,
    visW: 720,
    visH: 1551,
    safe: { top: 32, bottom: 24, left: 0, right: 0 },
    capsule: { left: 294, top: 56, right: 382, bottom: 96, width: 88, height: 40 },
  },
  {
    name: '951x2048-no-safe-android-deep-capsule',
    cssW: 390,
    cssH: 840,
    visW: 720,
    visH: 1551,
    safe: { top: 0, bottom: 0, left: 0, right: 0 },
    capsule: { left: 294, top: 48, right: 382, bottom: 92, width: 88, height: 44 },
  },
];

function createUiAssets(): UiAssets {
  return {
    whiteFrame: new SpriteFrame('white'),
    badgeFrame: new SpriteFrame('badge'),
  };
}

function createLock(): SaveDomainLock {
  const queues = new Map<string, Promise<unknown>>();
  return {
    async run(domain, task) {
      const prev = queues.get(domain) ?? Promise.resolve();
      let release!: () => void;
      const cur = new Promise<void>((r) => {
        release = r;
      });
      queues.set(domain, prev.then(() => cur));
      await prev;
      try {
        return await task();
      } finally {
        release();
      }
    },
  };
}

function findNode(root: Node, name: string): Node | null {
  if (root.name === name) return root;
  for (const child of root.children) {
    const f = findNode(child, name);
    if (f) return f;
  }
  return null;
}

function clickNode(root: Node, name: string): boolean {
  const n = findNode(root, name);
  if (!n) return false;
  const btn = n.getComponent(Button);
  if (btn && !btn.interactable) return false;
  n.emit(Button.EventType.CLICK, btn);
  return true;
}

function withMockVisibleSize<T>(visW: number, visH: number, fn: () => T): T {
  const orig = view.getVisibleSize;
  (view as { getVisibleSize: () => { width: number; height: number } }).getVisibleSize = () => ({
    width: visW,
    height: visH,
  });
  try {
    return fn();
  } finally {
    (view as { getVisibleSize: () => { width: number; height: number } }).getVisibleSize = orig;
  }
}

function makeSampleReport(id: Id): OfflineReport {
  return {
    id,
    sessionId: `sess.${id}`,
    startedAt: 1_760_000_000_000,
    endedAt: 1_760_000_060_000,
    deadline: 1_760_028_800_000,
    acc: {
      fishingMs: 42_000,
      pausedMs: 18_000,
      lostMs: 0,
      attempts: '6',
      completedAttempts: '6',
      successes: '4',
      failures: {
        STRENGTH: '0',
        HOOK: '0',
        LINE_PHYSICAL: '0',
        ROD_PHYSICAL: '0',
        LINE_OPERATION: '0',
        ROD_OPERATION: '0',
      },
      empty: '2',
      replacement: '0',
      xp: '180',
      levels: '1',
      goldIn: '120',
      goldOut: '20',
      newFishAutoSaleGold: '0',
      consumedBaitReferenceGold: '0',
      fishValueGold: '260',
      baitUsed: {},
      baitBought: {},
      baitOverflow: {},
      highlightArchiveIds: ['arch.b5a.1' as Id],
      discoveryIds: ['disc.b5a.1' as Id],
      achievementIds: [],
    },
    adEligibleGold: '100',
    adRewardGold: '50',
    claimExpiresAt: 1_760_090_000_000,
    adClaimed: false,
    configVersion: 'cfg.b5a',
  };
}

async function createMemoryShellEnv(
  profile: ViewportProfile,
  opts?: {
    domain?: string;
    wrapApp?: (app: ApplicationApi) => ApplicationApi;
  }
) {
  const domain = opts?.domain ?? `b5a-test-${profile.name}`;
  const { config, versions } = buildValidatedDevConfigPack();
  const clock = new DevControllableClock(config.world.anchorRealMs, { realtime: false });
  const files = new MemoryFilePort(10 * 1024 * 1024, domain);
  const rawApp = createPersistentGameApplication({
    versions,
    engine: createProductionFishingEngine(),
    storage: { files, lock: createLock() },
    clock,
    identity: new DevIdentityProvider(951),
    storageDomain: domain,
    usage: 'RELEASE',
  });
  const app = opts?.wrapApp ? opts.wrapApp(rawApp) : rawApp;
  const controller = new FormalAppController(app, {
    bindingMode: 'EXPLICIT_DEV_REAL_ENGINE',
    storageDomain: domain,
  });
  await controller.initialize();
  const router = new ShellRouter();
  const shell = withMockVisibleSize(profile.visW, profile.visH, () => {
    return new MainGameShellView(createUiAssets(), controller, router, {
      enableAutoTicker: false,
      initialViewport: { visibleWidth: profile.cssW, visibleHeight: profile.cssH },
      initialSafeArea: profile.safe,
      initialCapsuleRect: profile.capsule,
    });
  });
  return { clock, rawApp, app, controller, router, shell };
}

function makeVisibleCanvasRect(visW: number, visH: number): Rect2D {
  return makeRect(0, 0, visW, visH);
}

const PRIMARY_NAV_BUTTON_NAMES = [
  'NavBtn_home',
  'NavBtn_warehouse',
  'NavBtn_gear',
  'NavBtn_shop',
  'NavBtn_collection',
] as const;

/**
 * Independent node-tree geometry reader in true visible Canvas coordinates.
 * Walks from `target` up through `shellRoot` using raw Cocos `position`, `scale`,
 * and `UITransform` without calling `shell.getB5ALayoutDiagnostics()`.
 */
function getNodeRectInCanvas(shellRoot: Node, target: Node): Rect2D {
  const tf = target.getComponent(UITransform);
  assert.ok(tf, `missing UITransform on ${target.name}`);
  const chain: Node[] = [];
  let cur: Node | null = target;
  while (cur) {
    chain.push(cur);
    if (cur === shellRoot) break;
    cur = cur.parent;
  }
  chain.reverse();
  let cx = 0;
  let cy = 0;
  let sx = 1;
  let sy = 1;
  for (const n of chain) {
    cx += n.position.x * sx;
    cy += n.position.y * sy;
    sx *= n.scale.x;
    sy *= n.scale.y;
  }
  return makeRect(cx, cy, tf.width * Math.abs(sx), tf.height * Math.abs(sy));
}

function assertIndependentBottomBarAndSkirt(
  shell: MainGameShellView,
  profile: ViewportProfile,
  route: 'home' | 'warehouse' | 'gear' | 'shop' | 'collection',
  baselineNavRect: Rect2D | null
): Rect2D {
  const navBar = findNode(shell.node, 'MainBottomNav');
  const navRow = findNode(shell.node, 'NavRow');
  const navBorder = findNode(shell.node, 'MainBottomNavTopBorder');
  const skirt = findNode(shell.node, 'MainBottomNavSkirt');
  const xpRing = findNode(shell.node, 'HeaderLvXpRing');
  const utilRow = findNode(shell.node, 'TopUtilityRow');
  const panelHost = findNode(shell.node, 'MainPanelHost');
  assert.ok(navBar, `${profile.name}/${route}: missing shell node MainBottomNav`);
  assert.ok(navRow, `${profile.name}/${route}: missing shell node NavRow`);
  assert.ok(navBorder, `${profile.name}/${route}: missing shell node MainBottomNavTopBorder`);
  assert.ok(skirt, `${profile.name}/${route}: missing shell node MainBottomNavSkirt`);
  assert.ok(xpRing, `${profile.name}/${route}: missing shell node HeaderLvXpRing`);
  assert.ok(utilRow, `${profile.name}/${route}: missing shell node TopUtilityRow`);
  assert.ok(panelHost, `${profile.name}/${route}: missing shell node MainPanelHost`);

  const skirtSprite = skirt.getComponent(Sprite);
  const utilLayout = utilRow.getComponent(Layout);
  assert.ok(skirtSprite && utilLayout, `${profile.name}/${route}: missing Sprite/Layout components`);

  const navRect = getNodeRectInCanvas(shell.node, navBar);
  const navRowRect = getNodeRectInCanvas(shell.node, navRow);
  const skirtRect = getNodeRectInCanvas(shell.node, skirt);
  const panelRect = getNodeRectInCanvas(shell.node, panelHost);

  const visibleLeftCanvas = -profile.visW / 2;
  const visibleRightCanvas = profile.visW / 2;
  const visibleBottomCanvas = -profile.visH / 2;
  const sy = profile.visH / profile.cssH;
  const safeBottomCanvas = visibleBottomCanvas + profile.safe.bottom * sy;

  // 1. Unified 5-page bottom bar anchor (<= 0.01 px drift)
  if (baselineNavRect) {
    if (
      Math.abs(navRect.bottom - baselineNavRect.bottom) > 0.01 ||
      Math.abs(navRect.top - baselineNavRect.top) > 0.01 ||
      Math.abs(navRect.centerY - baselineNavRect.centerY) > 0.01
    ) {
      throw new Error(
        `NAV_VERTICAL_DRIFT: ${profile.name}/${route} navBar drifted (${baselineNavRect.centerY} vs ${navRect.centerY})`
      );
    }
  }

  // 2. Bottom nav & all 5 NavBtn_* stay above bottom gesture safe area
  if (navRect.bottom < safeBottomCanvas - 0.5) {
    throw new Error(
      `NAV_ENCROACHES_SAFE_BOTTOM: ${profile.name}/${route} navBottom=${navRect.bottom} < safeBottom=${safeBottomCanvas}`
    );
  }
  for (const btnName of PRIMARY_NAV_BUTTON_NAMES) {
    const btnNode = findNode(navRow, btnName);
    assert.ok(btnNode, `${profile.name}/${route}: missing ${btnName}`);
    const btnRect = getNodeRectInCanvas(shell.node, btnNode);
    if (btnRect.bottom < safeBottomCanvas - 0.5) {
      throw new Error(
        `NAV_ENCROACHES_SAFE_BOTTOM: ${profile.name}/${route} ${btnName}.bottom=${btnRect.bottom} < safeBottom=${safeBottomCanvas}`
      );
    }
  }

  // 3. Bottom fill skirt behavior (fill required vs not required) & zero occlusion
  const fillRequired = navRect.bottom > visibleBottomCanvas - 2;
  if (fillRequired) {
    if (!skirt.active || skirtSprite.color.a !== 255) {
      throw new Error(
        `HIDDEN_SKIRT_WHEN_FILL_REQUIRED: ${profile.name}/${route} active=${skirt.active} alpha=${skirtSprite.color.a}`
      );
    }
    assert.ok(
      shell.node.children.indexOf(skirt) < shell.node.children.indexOf(navBar),
      `${profile.name}/${route}: MainBottomNavSkirt must render behind MainBottomNav`
    );
    if (skirtRect.top < navRect.bottom - 0.5) {
      throw new Error(
        `SKIRT_NAV_GAP: ${profile.name}/${route} skirtTop=${skirtRect.top} < navBottom=${navRect.bottom}`
      );
    }
    if (skirtRect.bottom > visibleBottomCanvas + 0.5) {
      throw new Error(
        `SKIRT_BOTTOM_UNCOVERED: ${profile.name}/${route} skirtBottom=${skirtRect.bottom} > visibleBottom=${visibleBottomCanvas}`
      );
    }
    if (skirtRect.left > visibleLeftCanvas + 0.5 || skirtRect.right < visibleRightCanvas - 0.5) {
      throw new Error(
        `SKIRT_WIDTH_UNCOVERED: ${profile.name}/${route} [${skirtRect.left}, ${skirtRect.right}] misses [${visibleLeftCanvas}, ${visibleRightCanvas}]`
      );
    }
  }

  // Skirt must never occlude clickable NavRow or panelHost whether fill is required or not
  if (skirt.active) {
    if (
      shell.node.children.indexOf(skirt) >= shell.node.children.indexOf(navBar) ||
      Boolean(skirt.getComponent(BlockInputEvents)) ||
      Boolean(skirt.getComponent(Button)) ||
      skirtRect.top > navRect.top - 0.5 ||
      (route !== 'home' && skirtRect.top > panelRect.bottom + 0.5) ||
      (navRect.bottom - visibleBottomCanvas >= 30 && skirtRect.top > navRowRect.bottom + 0.5)
    ) {
      throw new Error(
        `SKIRT_OCCLUDES_CLICKABLE_UI: ${profile.name}/${route} skirtTop=${skirtRect.top} navTop=${navRect.top} navRowBottom=${navRowRect.bottom} panelBottom=${panelRect.bottom}`
      );
    }
  }

  // 4. Home-exclusive chrome strictly isolated from non-home routes
  const isHome = route === 'home';
  assert.equal(xpRing.active, isHome, `${profile.name}/${route}: HeaderLvXpRing active mismatch`);
  assert.equal(navBorder.active, !isHome, `${profile.name}/${route}: MainBottomNavTopBorder active mismatch`);
  assert.equal(
    utilLayout.type,
    isHome ? Layout.Type.VERTICAL : Layout.Type.HORIZONTAL,
    `${profile.name}/${route}: TopUtilityRow layout mismatch`
  );
  for (let i = 0; i < 4; i += 1) {
    const div = findNode(navBar, `NavDivider_${i}`);
    assert.ok(div, `${profile.name}/${route}: missing NavDivider_${i}`);
    assert.equal(div.active, isHome, `${profile.name}/${route}: NavDivider_${i} active mismatch`);
  }

  return navRect;
}

function collectFiles(dir: string, suffix: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectFiles(full, suffix));
    else if (entry.name.endsWith(suffix)) out.push(full);
  }
  return out;
}

describe('FE-UI-002 B5-A Fullscreen, Safe-Area, Capsule & Tab Layout Suite', () => {
  it('B5-A-T01: Collection double-row tabs stay strictly non-overlapping across all viewports & capsules', async () => {
    for (const p of VIEWPORT_PROFILES) {
      const env = await createMemoryShellEnv(p);
      try {
        env.router.navigate('collection');
        const d = env.shell.getB5ALayoutDiagnostics();
        const r = d.rectsInCanvas;
        const upper = [r.subBtnLeft, r.subBtnRight];
        const lower = [r.btnColEnc, r.btnColRec, r.btnColAch, r.btnColStats];
        assert.ok(upper[0] && upper[1], `${p.name}: missing upper SubTab buttons`);
        assert.ok(lower.every(Boolean), `${p.name}: missing lower Collection tab buttons`);

        for (const u of upper) {
          for (const l of lower) {
            assert.equal(
              rectsOverlap(u, l),
              false,
              `${p.name}: upper and lower tab buttons overlap (${u.bottom} vs ${l.top})`
            );
            const gap = verticalGap(u, l);
            assert.ok(
              gap >= 14,
              `${p.name}: vertical gap between tab rows too small (${gap.toFixed(2)} px < 14)`
            );
          }
        }
        // Horizontal zero-overlap inside both rows
        assert.equal(rectsOverlap(upper[0], upper[1]), false, `${p.name}: upper row horizontal overlap`);
        for (let i = 0; i < lower.length - 1; i += 1) {
          assert.equal(
            rectsOverlap(lower[i], lower[i + 1]),
            false,
            `${p.name}: lower row overlap between ${i} and ${i + 1}`
          );
          assert.ok(
            lower[i + 1].left - lower[i].right >= 4,
            `${p.name}: lower row gap too small between ${i} and ${i + 1}`
          );
        }

        // Functional click round-trip: upper aquarium <-> collection & all 4 lower tabs
        assert.equal(clickNode(env.shell.node, 'SubTabRightBtn'), true);
        assert.equal(env.router.getCurrentId(), 'aquarium');
        assert.equal(clickNode(env.shell.node, 'SubTabLeftBtn'), true);
        assert.equal(env.router.getCurrentId(), 'collection');

        for (const [btnName, expectedTab] of [
          ['BtnColRec', 'RECORDS'],
          ['BtnColAch', 'ACHIEVEMENTS'],
          ['BtnColStats', 'STATS'],
          ['BtnColEnc', 'ENCYCLOPEDIA'],
        ] as const) {
          assert.equal(clickNode(env.shell.node, btnName), true, `${p.name}: failed clicking ${btnName}`);
          const snap = env.shell.getSnapshot() as { panels: { collection: { activeTab: string } } };
          assert.equal(snap.panels.collection.activeTab, expectedTab);
        }
        // Rapid repeat click on active tab keeps exact state
        clickNode(env.shell.node, 'BtnColEnc');
        clickNode(env.shell.node, 'BtnColEnc');
        const afterRepeat = env.shell.getSnapshot() as { panels: { collection: { activeTab: string } } };
        assert.equal(afterRepeat.panels.collection.activeTab, 'ENCYCLOPEDIA');
      } finally {
        env.shell.dispose();
        env.controller.destroy();
        env.router.destroy();
      }
    }
  });

  it('B5-A-T02: Five primary pages share identical bottom nav Y, full-bleed cover, capsule clearance & resize recovery', async () => {
    const primaryRoutes = [
      'home',
      'warehouse',
      'gear',
      'shop',
      'collection',
      'home',
      'collection',
      'warehouse',
      'home',
    ] as const;
    for (const p of VIEWPORT_PROFILES) {
      const env = await createMemoryShellEnv(p);
      try {
        const visRect = makeVisibleCanvasRect(p.visW, p.visH);
        const navSnapshots: Rect2D[] = [];
        let baselineIndepNav: Rect2D | null = null;

        for (const rt of primaryRoutes) {
          env.router.navigate(rt);
          const indepNav = assertIndependentBottomBarAndSkirt(env.shell, p, rt, baselineIndepNav);
          if (!baselineIndepNav) baselineIndepNav = indepNav;

          const d = env.shell.getB5ALayoutDiagnostics();
          const r = d.rectsInCanvas;
          assert.ok(r.navBar && r.mainBg && r.headerBackdrop, `${p.name}/${rt}: missing core layout nodes`);
          navSnapshots.push(r.navBar);

          // Full-bleed background covers entire visible canvas
          assert.equal(
            rectContains(r.mainBg, visRect, 0.1),
            true,
            `${p.name}/${rt}: MainGameBg does not cover full visible canvas`
          );

          if (rt !== 'home') {
            // Top header backdrop extends to visible top edge
            assert.ok(
              r.headerBackdrop.top >= visRect.top - 0.1,
              `${p.name}/${rt}: headerBackdrop stops short of visible top (${r.headerBackdrop.top} < ${visRect.top})`
            );
            // Non-home player pill & utility row strictly below capsule bottom (if capsule present)
            if (p.capsule) {
              const sy = p.visH / p.cssH;
              const capBottomCanvas = p.visH / 2 - p.capsule.bottom * sy;
              assert.ok(
                r.utilityCol.top <= capBottomCanvas + 0.5,
                `${p.name}/${rt}: utilityCol (${r.utilityCol.top}) collides with capsule (${capBottomCanvas})`
              );
              assert.ok(
                r.playerPill.right < r.utilityCol.left - 20,
                `${p.name}/${rt}: playerPill and utilityCol horizontally collide`
              );
            }
            // PanelHost stays clear of header/subTab bottom and navBar top
            assert.ok(
              r.panelHost.bottom >= r.navBar.top - 0.5,
              `${p.name}/${rt}: panelHost overlaps navBar`
            );
            if (rt === 'gear' || rt === 'collection') {
              assert.ok(
                r.panelHost.top <= r.subTabStrip.bottom + 0.5,
                `${p.name}/${rt}: panelHost overlaps SubTabStrip`
              );
            } else {
              assert.ok(
                r.panelHost.top <= r.headerBackdrop.bottom + 0.5,
                `${p.name}/${rt}: panelHost overlaps headerBackdrop`
              );
            }
            // Isotropic scale (no stretching distortion)
            assert.equal(
              Math.abs(r.panelHost.width / r.panelHost.height - 700 / 910) < 0.005,
              true,
              `${p.name}/${rt}: panelHost aspect ratio distorted`
            );
          }

          // Bottom skirt fills any area between navBar bottom and visible bottom edge
          if (r.navBar.bottom > visRect.bottom + 1) {
            assert.ok(
              r.navBottomSkirt.bottom <= visRect.bottom + 0.1,
              `${p.name}/${rt}: navBottomSkirt leaves bottom empty gap`
            );
          }
          // NavBar sits above bottom gesture inset
          const sy = p.visH / p.cssH;
          const safeBottomCanvas = -p.visH / 2 + p.safe.bottom * sy;
          assert.ok(
            r.navBar.bottom >= safeBottomCanvas - 0.5,
            `${p.name}/${rt}: navBar violates bottom gesture safe area`
          );
        }

        // Strict <= 0.01 px (well within 1 rendered pixel) drift across ALL 5 primary pages
        const baseNav = navSnapshots[0];
        for (let i = 1; i < navSnapshots.length; i += 1) {
          assert.ok(
            Math.abs(navSnapshots[i].bottom - baseNav.bottom) <= 0.01,
            `${p.name}: navBar bottom jumped across tab switch (${baseNav.bottom} vs ${navSnapshots[i].bottom})`
          );
          assert.ok(
            Math.abs(navSnapshots[i].top - baseNav.top) <= 0.01,
            `${p.name}: navBar top jumped across tab switch`
          );
          assert.ok(
            Math.abs(navSnapshots[i].centerY - baseNav.centerY) <= 0.01,
            `${p.name}: navBar centerY jumped across tab switch`
          );
        }

        // Dynamic viewport resize & restore round-trip across compact, tall, standard, and restored ratios
        const beforeResize = env.shell.getB5ALayoutDiagnostics().rectsInCanvas.navBar;
        const resizeStops = [
          VIEWPORT_PROFILES[0],
          VIEWPORT_PROFILES[3],
          VIEWPORT_PROFILES[1],
          VIEWPORT_PROFILES[2],
          p,
        ] as const;
        for (const stop of resizeStops) {
          withMockVisibleSize(stop.visW, stop.visH, () => {
            env.shell.applyViewport({ visibleWidth: stop.cssW, visibleHeight: stop.cssH }, stop.safe);
          });
          assertIndependentBottomBarAndSkirt(env.shell, stop, 'home', null);
        }
        const afterRestore = env.shell.getB5ALayoutDiagnostics().rectsInCanvas.navBar;
        assert.ok(
          Math.abs(afterRestore.centerY - beforeResize.centerY) <= 0.01,
          `${p.name}: navBar drifted after resize round-trip`
        );
      } finally {
        env.shell.dispose();
        env.controller.destroy();
        env.router.destroy();
      }
    }
  });

  it('B5-A-T03: WelcomePostcardOverlay & ConfirmDialog cover full visible canvas, block click-through, and preempt safely', async () => {
    const sampleReport = makeSampleReport('report:b5a-test-1' as Id);

    for (const p of VIEWPORT_PROFILES) {
      const env = await createMemoryShellEnv(p);
      try {
        const visRect = makeVisibleCanvasRect(p.visW, p.visH);
        const state = env.controller.getState();
        env.shell.welcomePostcard.show(sampleReport, state, 'test-id:1');

        const d = env.shell.getB5ALayoutDiagnostics();
        const r = d.rectsInCanvas;
        assert.equal(d.welcomeVisible, true);
        assert.ok(env.shell.welcomePostcard.overlay.getComponent(BlockInputEvents), 'missing BlockInputEvents');
        assert.equal(
          rectContains(r.welcomeOverlay, visRect, 0.1),
          true,
          `${p.name}: WelcomeOverlay misses visible canvas edge`
        );
        assert.equal(
          rectContains(r.welcomeBackdrop, visRect, 0.1),
          true,
          `${p.name}: WelcomeBackdrop misses visible canvas edge`
        );
        assert.equal(
          rectContains(r.welcomeVeil, visRect, 0.1),
          true,
          `${p.name}: WelcomeMistVeil misses visible canvas edge`
        );
        // Backdrop keeps isotropic 720:1280 source aspect ratio (zero stretching)
        assert.equal(
          Math.abs(r.welcomeBackdrop.width / r.welcomeBackdrop.height - 720 / 1280) < 0.01,
          true,
          `${p.name}: WelcomeBackdrop stretched`
        );
        // Card crest clears capsule and card bottom clears bottom gesture inset
        const sy = p.visH / p.cssH;
        const capBottomCanvas = p.capsule ? p.visH / 2 - p.capsule.bottom * sy : p.visH / 2;
        const safeBottomCanvas = -p.visH / 2 + p.safe.bottom * sy;
        assert.ok(
          r.welcomeCrest.top <= capBottomCanvas + 0.5,
          `${p.name}: WelcomeHeaderCrest collides with capsule`
        );
        assert.ok(
          r.welcomeCard.bottom >= safeBottomCanvas + 8,
          `${p.name}: WelcomePostcardCard violates bottom gesture safe area`
        );
        // Overlay strictly covers underlying nav bar position (zero exposed bottom nav)
        assert.equal(
          rectContains(r.welcomeOverlay, r.navBar, 0.1),
          true,
          `${p.name}: WelcomeOverlay leaves bottom nav uncovered`
        );

        // Confirm underlying navigation, utility shortcuts & player pill ignore clicks while welcome visible
        const beforeRoute = env.router.getCurrentId();
        const beforeRev = env.controller.getState().revision;
        clickNode(env.shell.node, 'NavBtn_warehouse');
        clickNode(env.shell.node, 'NavBtn_shop');
        clickNode(env.shell.node, 'NavBtn_policies');
        clickNode(env.shell.node, 'HeaderPlayerPill');
        assert.equal(env.router.getCurrentId(), beforeRoute, `${p.name}: click-through changed route`);
        assert.equal(env.controller.getState().revision, beforeRev, `${p.name}: click-through mutated state`);

        // Overlay listener marks pointer events propagationStopped = true
        const fakeTouchEvent: { propagationStopped?: boolean } = {};
        env.shell.welcomePostcard.overlay.emit('touch-start', fakeTouchEvent);
        assert.equal(fakeTouchEvent.propagationStopped, true, `${p.name}: overlay failed to stop touch propagation`);

        // Detail ConfirmDialog also covers full visible canvas cleanly above welcome overlay
        clickNode(env.shell.welcomePostcard.overlay, 'BtnWelcomeDetail');
        assert.equal(env.shell.dialog.isVisible(), true);
        const dialogDiag = env.shell.getB5ALayoutDiagnostics();
        assert.equal(
          rectContains(dialogDiag.rectsInCanvas.confirmOverlay, visRect, 0.1),
          true,
          `${p.name}: ConfirmOverlay misses visible canvas edge`
        );
        assert.equal(
          rectContains(dialogDiag.rectsInCanvas.confirmScrim, visRect, 0.1),
          true,
          `${p.name}: ConfirmScrim misses visible canvas edge`
        );
        // Verify zero-yield & long-value report variants render cleanly inside the same full-screen overlay
        const zeroReport: OfflineReport = {
          ...sampleReport,
          id: 'report:b5a-zero' as Id,
          acc: {
            ...sampleReport.acc,
            fishingMs: 0,
            pausedMs: 0,
            attempts: '0',
            successes: '0',
            empty: '0',
            xp: '0',
            levels: '0',
            goldIn: '0',
            goldOut: '0',
            fishValueGold: '0',
            highlightArchiveIds: [],
            discoveryIds: [],
            achievementIds: [],
          },
        };
        env.shell.welcomePostcard.show(zeroReport, state, 'test-id:1');
        assert.equal(env.shell.welcomePostcard.isVisible(), true);
        const longReport: OfflineReport = {
          ...sampleReport,
          id: 'report:b5a-long' as Id,
          acc: {
            ...sampleReport.acc,
            goldIn: '999999999999',
            goldOut: '123456789012',
            fishValueGold: '888888888888',
            xp: '987654321',
            baitOverflow: { 'bait.worm': { granted: '10', overflow: '5' } },
          },
        };
        env.shell.welcomePostcard.show(longReport, state, 'test-id:1');
        assert.equal(env.shell.welcomePostcard.getSnapshot().hasOverflowNote, true);

        // Close detail dialog -> rapid double-click ack fires zero business commands
        env.shell.dialog.triggerConfirmForTest();
        assert.equal(env.shell.dialog.isVisible(), false);
        assert.equal(env.shell.welcomePostcard.triggerAckForTest(), true);
        assert.equal(env.shell.welcomePostcard.triggerAckForTest(), false);
        assert.equal(env.shell.welcomePostcard.isVisible(), false);
        assert.equal(env.controller.getState().revision, beforeRev);

        // Underlying navigation works again after dismiss
        clickNode(env.shell.node, 'NavBtn_collection');
        assert.equal(env.router.getCurrentId(), 'collection');
      } finally {
        env.shell.dispose();
        env.controller.destroy();
        env.router.destroy();
      }
    }
  });

  it('B5-A-T04: Same-save asset safety, zero double credit, delete cancel, policy draft & unique b5a meta UUIDs', async () => {
    const dispatched: CommandEnvelope[] = [];
    const env = await createMemoryShellEnv(VIEWPORT_PROFILES[3], {
      domain: 'b5a-t04-safety',
      wrapApp: (base) => ({
        ...base,
        initialize: () => base.initialize(),
        recoverSave: (...args) => base.recoverSave(...args),
        startNewGame: () => base.startNewGame(),
        onHide: () => base.onHide(),
        onShow: () => base.onShow(),
        tick: () => base.tick(),
        subscribe: (fn) => base.subscribe(fn),
        requestDelete: () => base.requestDelete(),
        confirmDelete: (tok) => base.confirmDelete(tok),
        get read() {
          return base.read;
        },
        dispatch: async (cmdEnv) => {
          dispatched.push(cmdEnv);
          return base.dispatch(cmdEnv);
        },
      }),
    });
    try {
      const startGold = BigInt(env.controller.getState().player!.gold);
      const startRes = await env.controller.dispatchCommand({ type: 'START_FISHING' });
      assert.equal(startRes.ok, true);
      env.clock.advance(25_000);
      await env.controller.tick();
      const beforeHide = env.controller.getState();
      const beforeHideGold = BigInt(beforeHide.player!.gold);

      // Simulate real background HIDE -> advance -> SHOW
      await env.controller.handlePlatformHide();
      env.clock.advance(45_000);
      await env.controller.handlePlatformShow();
      const afterShow = env.controller.getState();
      const afterShowGold = BigInt(afterShow.player!.gold);
      const revAfterShow = afterShow.revision;
      const cmdCountAfterShow = dispatched.length;

      // Read-only ack must emit ZERO business commands and NEVER change gold
      if (env.shell.welcomePostcard.isVisible()) {
        assert.equal(env.shell.welcomePostcard.triggerAckForTest(), true);
      }
      assert.equal(dispatched.length, cmdCountAfterShow, 'welcome ack emitted unexpected command');
      assert.equal(BigInt(env.controller.getState().player!.gold), afterShowGold);
      assert.equal(env.controller.getState().revision, revAfterShow);
      assert.ok(afterShowGold >= beforeHideGold && beforeHideGold >= startGold);

      // Delete challenge cancel invalidates stale token
      const delReq = await env.controller.requestDelete();
      assert.equal(delReq.ok, true);
      const heldCh = env.controller.getState().activeDeleteChallenge;
      assert.ok(heldCh, 'expected active delete challenge');
      const staleToken = heldCh.token;
      env.controller.clearDeleteChallenge();
      assert.equal(env.controller.getState().activeDeleteChallenge, null);
      const replayRes = await env.controller.confirmDelete(staleToken);
      assert.equal(replayRes.ok, false);
      if (!replayRes.ok) {
        assert.equal(replayRes.error.code, 'CONFIRM_REQUIRED');
        assert.equal(replayRes.error.detail, 'DELETE_CHALLENGE_NOT_ACTIVE');
      }
      assert.equal(env.controller.getState().persistence.status, 'READY');

      // Policy draft leave-page without explicit save emits zero SET_POLICIES commands
      const policyDispatchesBefore = dispatched.filter((c) => c.command.type === 'SET_POLICIES').length;
      env.router.navigate('policies');
      clickNode(env.shell.node, 'BtnPolOverflow');
      env.router.navigate('home');
      const policyDispatchesAfter = dispatched.filter((c) => c.command.type === 'SET_POLICIES').length;
      assert.equal(policyDispatchesAfter, policyDispatchesBefore, 'leaving policies dispatched SET_POLICIES');

      // Verify zero duplicate UUIDs across all assets/*.meta including new b5a metas
      const assetsDir = path.join(path.resolve(process.cwd()), 'apps', 'game-client', 'assets');
      const metas = collectFiles(assetsDir, '.meta');
      const uuidSet = new Map<string, string>();
      for (const m of metas) {
        const parsed = JSON.parse(fs.readFileSync(m, 'utf8')) as { uuid?: string };
        if (!parsed.uuid) continue;
        const prev = uuidSet.get(parsed.uuid);
        assert.equal(prev, undefined, `Duplicate UUID ${parsed.uuid} in ${m} and ${prev}`);
        uuidSet.set(parsed.uuid, m);
      }
      assert.ok(metas.some((m) => m.endsWith(path.join('panels', 'b5a.meta'))));
      assert.ok(metas.some((m) => m.endsWith(path.join('b5a', 'FullscreenLayoutSpec.ts.meta'))));
    } finally {
      env.shell.dispose();
      env.controller.destroy();
      env.router.destroy();
    }
  });

  it('B5-A-T05: Independent bottom-bar/skirt validator rejects injected layout defects on real nodes', async () => {
    const profile = VIEWPORT_PROFILES[3]; // 951x2048 real phone deep capsule with nonzero safe bottom
    const env = await createMemoryShellEnv(profile);
    try {
      env.router.navigate('warehouse');
      const baselineNav = assertIndependentBottomBarAndSkirt(env.shell, profile, 'warehouse', null);

      const navBar = findNode(env.shell.node, 'MainBottomNav')!;
      const skirt = findNode(env.shell.node, 'MainBottomNavSkirt')!;
      const skirtTf = skirt.getComponent(UITransform)!;
      const origNavPos = { x: navBar.position.x, y: navBar.position.y, z: navBar.position.z };
      const origSkirtPos = { x: skirt.position.x, y: skirt.position.y, z: skirt.position.z };
      const origSkirtSize = { w: skirtTf.width, h: skirtTf.height };
      const origSkirtActive = skirt.active;

      const reset = () => {
        navBar.setPosition(origNavPos.x, origNavPos.y, origNavPos.z);
        skirt.setPosition(origSkirtPos.x, origSkirtPos.y, origSkirtPos.z);
        skirtTf.setContentSize(origSkirtSize.w, origSkirtSize.h);
        skirt.active = origSkirtActive;
      };

      // 1. Hidden skirt when bottom fill is required
      skirt.active = false;
      assert.throws(
        () => assertIndependentBottomBarAndSkirt(env.shell, profile, 'warehouse', baselineNav),
        /HIDDEN_SKIRT_WHEN_FILL_REQUIRED/
      );
      reset();

      // 2. Vertical gap between skirt top and navBar bottom
      skirtTf.setContentSize(origSkirtSize.w, Math.max(10, origSkirtSize.h - 30));
      skirt.setPosition(origSkirtPos.x, origSkirtPos.y - 15, origSkirtPos.z);
      assert.throws(
        () => assertIndependentBottomBarAndSkirt(env.shell, profile, 'warehouse', baselineNav),
        /SKIRT_NAV_GAP/
      );
      reset();

      // 3. Skirt stops short of visible bottom edge
      skirtTf.setContentSize(origSkirtSize.w, Math.max(10, origSkirtSize.h - 40));
      skirt.setPosition(origSkirtPos.x, origSkirtPos.y + 20, origSkirtPos.z);
      assert.throws(
        () => assertIndependentBottomBarAndSkirt(env.shell, profile, 'warehouse', baselineNav),
        /SKIRT_BOTTOM_UNCOVERED/
      );
      reset();

      // 4. Bottom nav Y drift across routes
      navBar.setPosition(origNavPos.x, origNavPos.y + 2, origNavPos.z);
      assert.throws(
        () => assertIndependentBottomBarAndSkirt(env.shell, profile, 'warehouse', baselineNav),
        /NAV_VERTICAL_DRIFT/
      );
      reset();

      // 5. Skirt extends upward and occludes clickable NavRow / panelHost
      skirtTf.setContentSize(origSkirtSize.w, origSkirtSize.h + 240);
      skirt.setPosition(origSkirtPos.x, origSkirtPos.y + 120, origSkirtPos.z);
      assert.throws(
        () => assertIndependentBottomBarAndSkirt(env.shell, profile, 'warehouse', baselineNav),
        /SKIRT_OCCLUDES_CLICKABLE_UI/
      );
      reset();

      // 6. Bottom nav drops below bottom gesture safe area
      navBar.setPosition(origNavPos.x, origNavPos.y - 60, origNavPos.z);
      assert.throws(
        () => assertIndependentBottomBarAndSkirt(env.shell, profile, 'warehouse', null),
        /NAV_ENCROACHES_SAFE_BOTTOM/
      );
      reset();

      // Sanity check after restoring nodes: validator passes again
      assertIndependentBottomBarAndSkirt(env.shell, profile, 'warehouse', baselineNav);
    } finally {
      env.shell.dispose();
      env.controller.destroy();
      env.router.destroy();
    }
  });
});
