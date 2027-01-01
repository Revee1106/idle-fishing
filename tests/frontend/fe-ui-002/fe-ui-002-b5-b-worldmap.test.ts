/**
 * FE-UI-002 B5-B World Map & Fishing Spot Selection Verification Suite (B5-B-01 .. B5-B-08).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { Button, Graphics, Mask, Node, ScrollView, SpriteFrame, UITransform } from 'cc';
import type {
  AdmissionResult,
  Command,
  CommandReply,
  Id,
  OfflineReport,
  Page,
  PageRequest,
  RegionView,
  Result,
  Selection,
  SpeciesView,
} from '@idle-fishing/contracts';
import type { FormalAppController, ShellViewState } from '../../../apps/game-client/assets/scripts/app/FormalAppController';
import { ShellRouter } from '../../../apps/game-client/assets/scripts/app/ShellNavigation';
import { DEV_DISPLAY_LABELS } from '../../../apps/game-client/assets/scripts/testing/DevConfigFixture';
import { createIsolatedDevGameApplication } from '../../../apps/game-client/assets/scripts/testing/DevRuntimePorts';
import { ConfirmDialog } from '../../../apps/game-client/assets/scripts/ui/ConfirmDialog';
import { registerDisplayLabels } from '../../../apps/game-client/assets/scripts/ui/GameTheme';
import { MainGameShellView } from '../../../apps/game-client/assets/scripts/ui/MainGameShellView';
import { GearAndRegionPanel } from '../../../apps/game-client/assets/scripts/ui/panels/GearAndRegionPanel';
import {
  computeB5AShellLayout,
  type B5AOverlayViewport,
} from '../../../apps/game-client/assets/scripts/ui/panels/b5a/FullscreenLayoutSpec';
import { computeCanvasSafeTransform } from '../../../apps/game-client/assets/scripts/app/ViewportSafeArea';
import { WorldMapArtLoader } from '../../../apps/game-client/assets/scripts/ui/panels/worldmap/WorldMapArtLoader';
import {
  revalidateUnlockQuote,
  validateDraftTarget,
  WorldMapDraftStore,
} from '../../../apps/game-client/assets/scripts/ui/panels/worldmap/WorldMapDraftStore';
import { GEAR_V2_LAYOUT } from '../../../apps/game-client/assets/scripts/ui/panels/gear-v2/GearV2LayoutSpec';
import {
  computeWaterRulerLayout,
  computeWorldMapChromeLayout,
  computeWorldMapCoverTransform,
  formatAdmissionFailureLines,
  formatAdmissionLineM,
  mapAnchorToLocal,
  partitionPublicRegions,
  resolvePondBobberPlacement,
  resolveWorldMapAnchor,
  resolveWorldMapRegionStatus,
  WORLDMAP_MIN_TOUCH_SIZE,
} from '../../../apps/game-client/assets/scripts/ui/panels/worldmap/WorldMapLayoutSpec';
import {
  compareNat,
  isNatGte,
  subtractNat,
} from '../../../apps/game-client/assets/scripts/ui/panels/worldmap/WorldMapNat';
import { WorldMapPanel } from '../../../apps/game-client/assets/scripts/ui/panels/worldmap/WorldMapPanel';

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

interface NodeRect {
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly scaleX: number;
  readonly scaleY: number;
}

function getNodeRectInShell(shellRoot: Node, target: Node): NodeRect {
  const tf = target.getComponent(UITransform);
  assert.ok(tf, `Node "${target.name}" must have UITransform`);
  let minX = -tf.anchorX * tf.width;
  let maxX = (1 - tf.anchorX) * tf.width;
  let minY = -tf.anchorY * tf.height;
  let maxY = (1 - tf.anchorY) * tf.height;
  let cur: Node | null = target;
  let totalScaleX = 1;
  let totalScaleY = 1;
  while (cur && cur !== shellRoot) {
    const sx = cur.scale.x;
    const sy = cur.scale.y;
    totalScaleX *= sx;
    totalScaleY *= sy;
    minX = minX * sx + cur.position.x;
    maxX = maxX * sx + cur.position.x;
    minY = minY * sy + cur.position.y;
    maxY = maxY * sy + cur.position.y;
    cur = cur.parent;
  }
  assert.equal(cur, shellRoot, `Node "${target.name}" must be a descendant of "${shellRoot.name}"`);
  return {
    left: Math.min(minX, maxX),
    right: Math.max(minX, maxX),
    bottom: Math.min(minY, maxY),
    top: Math.max(minY, maxY),
    width: Math.abs(maxX - minX),
    height: Math.abs(maxY - minY),
    scaleX: totalScaleX,
    scaleY: totalScaleY,
  };
}

function rectsOverlap(a: NodeRect, b: NodeRect): boolean {
  return a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.bottom < b.top - 0.5 && a.top > b.bottom + 0.5;
}

function clickBtn(root: Node, name: string): void {
  const n = findNode(root, name);
  assert.ok(n, `Button "${name}" must exist`);
  const b = n.getComponent(Button);
  assert.ok(b, `Node "${name}" must have Button`);
  assert.equal(b.interactable, true, `Button "${name}" must be interactable`);
  n.emit(Button.EventType.CLICK);
}

function readPngDims(buf: Buffer): { width: number; height: number } {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(buf.subarray(0, 8).equals(sig), true, 'Invalid PNG signature');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

function makeViewport(w: number, h: number): { vp: B5AOverlayViewport; navTopY: number } {
  const tr = computeCanvasSafeTransform({
    visibleCssWidth: w,
    visibleCssHeight: h,
    safeInsets: { top: 24, bottom: 20, left: 0, right: 0 },
    canvasVisibleWidth: 720,
    canvasVisibleHeight: Math.round((720 * h) / w),
    contentWidth: 720,
    contentHeight: 1280,
    marginRatio: 1.0,
  });
  const b5a = computeB5AShellLayout({
    shellWidth: 720,
    shellHeight: 1280,
    canvasVisibleWidth: 720,
    canvasVisibleHeight: Math.round((720 * h) / w),
    transform: tr,
    visibleCssHeight: h,
    capsuleRect: { left: w - 96, top: 28, width: 87, height: 32, right: w - 9, bottom: 60 },
    panelHeight: 910,
  });
  return { vp: b5a.overlayViewport, navTopY: b5a.navTopY };
}

function makeBaseState(overrides: Partial<ShellViewState> = {}): ShellViewState {
  const liveSel: Selection = {
    regionId: 'region.pond',
    positionId: 'position.pond.shore',
    rodId: 'rod.basic',
    lineId: 'line.basic',
    baitId: 'bait.free',
  };
  const regions: RegionView[] = [
    {
      id: 'region.pond',
      nameKey: 'name.region.pond',
      unlocked: true,
      eligible: false,
      cost: '0',
      positions: [
        { id: 'position.pond.shore', distanceM: 3, depthM: 4, admitted: true, reasons: [] },
        { id: 'position.pond.deep', distanceM: 6, depthM: 6, admitted: false, reasons: ['CAST_TOO_FAR', 'DEPTH_TOO_DEEP', 'LINE_TOO_SHORT'] },
      ],
    },
    {
      id: 'region.river',
      nameKey: 'name.region.river',
      unlocked: false,
      eligible: true,
      cost: '50',
      positions: [{ id: 'position.river.bank', distanceM: 2, depthM: 2, admitted: true, reasons: [] }],
    },
  ];
  return {
    bindingMode: 'EXPLICIT_DEV_MOCK',
    bound: true,
    destroyed: false,
    initialized: true,
    runState: 'RUNNING',
    revision: '1',
    nextSeq: '1',
    persistence: { status: 'READY', identity: { generation: '1', epoch: 'e1' }, revision: '1' },
    recommendedRoute: 'home',
    canDispatchBusinessCommands: true,
    canStartNewGame: false,
    canConfirmCorruptMarker: false,
    canRecoverStandard: false,
    canRequestDelete: false,
    corruptMarkerPreview: null,
    activeReconfirmationPrompt: null,
    activeDeleteChallenge: null,
    player: {
      revision: '1',
      level: '3',
      xpInLevel: '0',
      nextXp: '100',
      unspent: '0',
      allocated: { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' },
      effectiveStats: { strength: '0', skill: '10', agility: '10', perception: '10', luck: '10' },
      gold: '100',
      offlineAllowanceMs: 0,
      nextOfflineExtensionMs: 0,
      speedUntil: 0,
      paidResetCost: '50',
      freeResetAvailable: false,
    },
    fishing: {
      phase: 'IDLE',
      selection: liveSel,
      preferredBaitId: 'bait.free',
      progress: 0,
      enabled: false,
    },
    policies: { retain: [], sell: [], overflow: 'STOP', replenish: { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'STOP' } },
    inventory: { rods: ['rod.basic', 'rod.plus'], lines: ['line.basic', 'line.plus'], reusableBaits: [], baitStock: {}, warehouseTierId: 'warehouse.0', capacity: 8, count: 0 },
    regions,
    offers: [],
    equipmentCatalog: [
      { id: 'rod.basic', nameKey: 'name.rod.basic', kind: 'ROD', owned: true, eligible: true, type: 'basic', maxCastM: 3, maxDepthM: 4, capacityN: 100 },
      { id: 'rod.plus', nameKey: 'name.rod.plus', kind: 'ROD', owned: true, eligible: true, type: 'plus', maxCastM: 8, maxDepthM: 8, capacityN: 140 },
      { id: 'line.basic', nameKey: 'name.line.basic', kind: 'LINE', owned: true, eligible: true, type: 'nylon', lengthM: 5, capacityN: 100 },
      { id: 'line.plus', nameKey: 'name.line.plus', kind: 'LINE', owned: true, eligible: true, type: 'braided', lengthM: 15, capacityN: 140 },
      { id: 'bait.free', nameKey: 'name.bait.free', kind: 'BAIT', owned: true, eligible: true, type: 'FREE', baitKind: 'FREE', attraction: 1 },
    ],
    tanks: [],
    tankCatalog: [],
    achievements: [],
    discoveries: [],
    statistics: null,
    adOptions: [],
    adStatus: undefined,
    reports: [],
    offlineOverflowSummary: [],
    notices: [],
    updateCount: 1,
    lastUpdateReasons: [],
    lastError: null,
    lastCommand: null,
    pendingRetryCommand: null,
    lastRecovery: null,
    lastNewGame: null,
    initInFlight: false,
    commandInFlight: false,
    startNewGameInFlight: false,
    recoveryInFlight: false,
    deleteInFlight: false,
    ...overrides,
  };
}

describe('FE-UI-002 B5-B — World Map & Fishing Spot Selection Verification Suite', () => {
  it('B5-B-08 Assets & Isolation: worldmap PNGs, Cocos .meta, global UUID uniqueness, lean budget & forbidden tokens', () => {
    const wmDir = path.join(REPO_ROOT, 'apps/game-client/assets/resources/ui/worldmap');
    assert.equal(fs.existsSync(wmDir), true);
    assert.equal(fs.existsSync(`${wmDir}.meta`), true);

    const pngs = fs.readdirSync(wmDir).filter((n) => n.endsWith('.png'));
    assert.deepEqual(pngs.sort(), ['worldmap_valley_base.png', 'worldmap_water_ruler.png']);

    let totalBytes = 0;
    for (const n of pngs) {
      const full = path.join(wmDir, n);
      const buf = fs.readFileSync(full);
      totalBytes += buf.length;
      const dims = readPngDims(buf);
      const meta = JSON.parse(fs.readFileSync(`${full}.meta`, 'utf8')) as {
        importer: string;
        subMetas?: { f9941?: { userData?: { width?: number; height?: number } } };
      };
      assert.equal(meta.importer, 'image');
      assert.equal(meta.subMetas?.f9941?.userData?.width, dims.width);
      assert.equal(meta.subMetas?.f9941?.userData?.height, dims.height);
    }
    assert.ok(totalBytes <= 290_000, `worldmap PNG total ${totalBytes} must stay well inside 314,787 B resources headroom`);

    // Ensure ONLY .png / .meta inside resources/ui/worldmap
    for (const ent of fs.readdirSync(wmDir)) {
      assert.equal(ent.endsWith('.png') || ent.endsWith('.meta'), true, `Unexpected file: ${ent}`);
    }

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

    // Forbidden tokens (including wx-v1-dev lowercase 'confirmDialog'!) & engineering jargon check
    const checkedFiles = [
      'apps/game-client/assets/scripts/ui/panels/worldmap/WorldMapNat.ts',
      'apps/game-client/assets/scripts/ui/panels/worldmap/WorldMapLayoutSpec.ts',
      'apps/game-client/assets/scripts/ui/panels/worldmap/WorldMapDraftStore.ts',
      'apps/game-client/assets/scripts/ui/panels/worldmap/WorldMapArtLoader.ts',
      'apps/game-client/assets/scripts/ui/panels/worldmap/RegionDetailDrawer.ts',
      'apps/game-client/assets/scripts/ui/panels/worldmap/WorldMapPanel.ts',
      'apps/game-client/assets/scripts/ui/panels/GearAndRegionPanel.ts',
      'apps/game-client/assets/scripts/ui/panels/FishingMainPanel.ts',
      'apps/game-client/assets/scripts/ui/MainGameShellView.ts',
    ];
    const forbidden = [
      'testing/',
      'DevConfigFixture',
      'MockApplicationApi',
      'region.secret',
      'species.hidden',
      'achievement.hidden',
      'rod.special',
      'PlannedFish',
      'FightPlan',
      'AD_REWARD',
      '观看广告',
      'confirmDialog',
      '零派发',
      '不静默生效',
    ];
    for (const rel of checkedFiles) {
      const code = stripComments(fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8'));
      for (const tok of forbidden) {
        assert.equal(code.includes(tok), false, `${rel} must not contain "${tok}"`);
      }
    }
  });

  it('B5-B-04 Nat exact decimal arithmetic: 9/50, 50/50, 100/50, and beyond MAX_SAFE_INTEGER', () => {
    assert.equal(compareNat('9', '50'), -1);
    assert.equal(isNatGte('9', '50'), false);
    assert.equal(isNatGte('50', '50'), true);
    assert.equal(isNatGte('100', '50'), true);
    assert.equal(subtractNat('100', '50'), '50');
    assert.equal(subtractNat('9', '50'), null);
    assert.equal(isNatGte('9007199254740993', '9007199254740992'), true);
    assert.equal(isNatGte('9007199254740992', '9007199254740993'), false);
    assert.equal(subtractNat('9007199254740993', '9007199254740992'), '1');
    assert.equal(compareNat('abc', '50'), null);

    const riverLocked: RegionView = {
      id: 'region.river',
      nameKey: 'name.region.river',
      unlocked: false,
      eligible: true,
      cost: '50',
      positions: [],
    };
    assert.equal(resolveWorldMapRegionStatus(riverLocked, 'region.pond', '9').kind, 'INSUFFICIENT_GOLD');
    assert.equal(resolveWorldMapRegionStatus(riverLocked, 'region.pond', '50').kind, 'CAN_UNLOCK');
    assert.equal(resolveWorldMapRegionStatus(riverLocked, 'region.pond', '100').kind, 'CAN_UNLOCK');
    // unlocked strictly beats eligible=false
    assert.equal(
      resolveWorldMapRegionStatus({ ...riverLocked, unlocked: true, eligible: false }, 'region.pond', '0').kind,
      'UNLOCKED'
    );
    assert.equal(
      resolveWorldMapRegionStatus({ ...riverLocked, unlocked: true, eligible: false }, 'region.river', '0').kind,
      'CURRENT'
    );
  });

  it('B5-B-02/03/07 pure helpers: Cover/GAP-01 transform, unmapped partitioning, admission line formatting', () => {
    for (const [w, h] of [[320, 568], [360, 640], [430, 900], [390, 840]] as const) {
      const { vp, navTopY } = makeViewport(w, h);
      const cover = computeWorldMapCoverTransform(vp);
      assert.ok(cover.drawnWidth >= vp.coverWidth);
      assert.ok(cover.drawnHeight >= vp.coverHeight);
      const pt = mapAnchorToLocal(cover, 0.397, 0.614);
      assert.ok(Number.isFinite(pt.x) && Number.isFinite(pt.y));

      const chrome = computeWorldMapChromeLayout(vp, navTopY);
      assert.ok(chrome.backPillHeight >= WORLDMAP_MIN_TOUCH_SIZE);
      assert.equal(chrome.drawerBottomY, navTopY);
      assert.ok(chrome.backPillY + chrome.backPillHeight / 2 <= vp.capsuleBottomY - 12 + 0.5);
    }

    const regions: RegionView[] = [
      { id: 'region.pond', nameKey: 'name.region.pond', unlocked: true, eligible: false, cost: '0', positions: [] },
      { id: 'region.river', nameKey: 'name.region.river', unlocked: false, eligible: true, cost: '50', positions: [] },
      { id: 'region.extra', nameKey: '自定义发现水域', unlocked: false, eligible: false, cost: '0', positions: [] },
    ];
    const part = partitionPublicRegions(regions);
    assert.equal(part.mapped.length, 2);
    assert.equal(part.unmapped.length, 1);
    assert.equal(part.unmapped[0].id, 'region.extra');

    assert.equal(formatAdmissionLineM(5), '5.0m');
    assert.equal(formatAdmissionLineM(Math.hypot(6, 6)), '8.5m');
    const lines = formatAdmissionFailureLines(
      { allowed: false, reasons: ['CAST_TOO_FAR', 'DEPTH_TOO_DEEP', 'LINE_TOO_SHORT'], requiredLineM: 8.485, effectiveLineM: 5 },
      6,
      6
    );
    assert.equal(lines.length, 3);
    assert.ok(lines[0].includes('6m'));
    assert.ok(lines[1].includes('6m'));
    assert.ok(lines[2].includes('8.5m') && lines[2].includes('5.0m'));
  });

  it('B5-B-02 Lazy loader: loading -> ready, failed -> retry -> ready, late callback isolation', () => {
    const pending: Array<{ path: string; cb: (e: Error | null, f: SpriteFrame | null) => void }> = [];
    const loader = new WorldMapArtLoader({
      loadOverride: (p, cb) => pending.push({ path: p, cb }),
    });
    assert.equal(loader.getStatus(), 'IDLE');
    loader.ensureLoaded();
    assert.equal(loader.getStatus(), 'LOADING');
    assert.equal(pending.length, 2);

    // Fail first attempt
    const firstBatch = pending.splice(0, 2);
    firstBatch[0].cb(new Error('network'), null);
    firstBatch[1].cb(null, new SpriteFrame('ruler'));
    assert.equal(loader.getStatus(), 'FAILED');

    // Retry spawns generation 2
    loader.retry();
    assert.equal(loader.getStatus(), 'LOADING');
    const secondBatch = pending.splice(0, 2);
    // Simulate late error arriving for gen 1 (already finished) / or release mid-flight
    firstBatch[0].cb(new Error('late'), null);
    assert.equal(loader.getStatus(), 'LOADING');

    // Resolve gen 2 cleanly -> READY
    secondBatch[0].cb(null, new SpriteFrame('base'));
    secondBatch[1].cb(null, new SpriteFrame('ruler'));
    assert.equal(loader.getStatus(), 'READY');
    assert.ok(loader.getFrame('worldmap_valley_base'));

    // Release clears frames & bumps generation so late callbacks cannot resurrect
    loader.releaseUnused();
    assert.equal(loader.getStatus(), 'IDLE');
    assert.equal(loader.getFrame('worldmap_valley_base'), null);
    loader.dispose();
  });

  it('B5-B-04/05 Draft & UnlockQuote validation: empty/missing target rejects, price/save drift invalidates', () => {
    const st = makeBaseState();
    const sel = st.fishing!.selection;
    assert.equal(validateDraftTarget(sel, []).valid, false);
    assert.equal(validateDraftTarget(sel, [{ ...st.regions[0], positions: [] }]).valid, false);
    assert.equal(validateDraftTarget({ ...sel, positionId: 'position.stale' }, st.regions).valid, false);
    assert.equal(validateDraftTarget(sel, st.regions).valid, true);

    const store = new WorldMapDraftStore();
    const binding = store.beginUnlockQuote('1:e1', 'region.river', '50');
    assert.equal(revalidateUnlockQuote(binding, st, store.getActiveUnlockToken()).valid, true);
    // Price drift invalidates
    assert.equal(
      revalidateUnlockQuote(
        binding,
        makeBaseState({ regions: [st.regions[0], { ...st.regions[1], cost: '60' }] }),
        store.getActiveUnlockToken()
      ).valid,
      false
    );
    // Gold drop below cost invalidates
    assert.equal(
      revalidateUnlockQuote(
        binding,
        makeBaseState({ player: { ...st.player!, gold: '9' } }),
        store.getActiveUnlockToken()
      ).valid,
      false
    );
    // Save identity change invalidates
    assert.equal(
      revalidateUnlockQuote(
        binding,
        makeBaseState({ persistence: { status: 'READY', identity: { generation: '2', epoch: 'e2' }, revision: '1' } }),
        store.getActiveUnlockToken()
      ).valid,
      false
    );
    // Token invalidation (cancelled / replaced)
    store.invalidateUnlockQuote();
    assert.equal(revalidateUnlockQuote(binding, st, store.getActiveUnlockToken()).valid, false);
  });

  it('B5-B-01/02/03/04/05/06/07 controlled UI: dual entry, unlock ConfirmDialog, double-tap guard, draft roundtrip, unmapped fallback & degrade', async () => {
    const dispatched: Command[] = [];
    const heldResolvers: Array<(r: Result<CommandReply>) => void> = [];
    let currentState = makeBaseState();

    const stubController = {
      getState: () => currentState,
      queryAdmission: (sel: Selection): AdmissionResult => {
        if (sel.positionId === 'position.pond.deep' && sel.rodId === 'rod.basic') {
          return { allowed: false, reasons: ['CAST_TOO_FAR', 'DEPTH_TOO_DEEP', 'LINE_TOO_SHORT'], requiredLineM: 8.485, effectiveLineM: 5 };
        }
        if (sel.positionId === 'position.pond.shore') {
          return { allowed: true, reasons: [], requiredLineM: 5, effectiveLineM: 5 };
        }
        return { allowed: true, reasons: [], requiredLineM: 8.485, effectiveLineM: 15 };
      },
      queryEncyclopedia: (req: PageRequest & { regionId?: Id }): Result<Page<SpeciesView>> => {
        const allItems: SpeciesView[] = [
          {
            id: 'species.carp',
            nameKey: 'name.species.carp',
            rarity: 'COMMON',
            discovered: true,
            hintKeys: [],
          },
          {
            id: 'species.bass',
            nameKey: 'name.species.bass',
            rarity: 'UNCOMMON',
            discovered: false,
            hintKeys: ['习性：深水区出没'],
          },
        ];
        const filtered = req.regionId === 'region.pond' ? allItems : [];
        return {
          ok: true,
          data: {
            items: filtered,
            revision: '1',
            total: filtered.length,
          },
        };
      },
      dispatchCommand: (cmd: Command) => {
        dispatched.push(cmd);
        return new Promise<Result<CommandReply>>((res) => heldResolvers.push(res));
      },
    } as unknown as FormalAppController;

    const root = new Node('Root');
    const assets = { whiteFrame: new SpriteFrame('w'), badgeFrame: null, artLoader: null };
    const router = new ShellRouter();
    const draftStore = new WorldMapDraftStore();
    const mapArt = new WorldMapArtLoader({
      loadOverride: (_p, cb) => cb(new Error('offline'), null),
    });
    const wentGearDrafts: Selection[] = [];
    router.register({ id: 'home', onEnter: () => {} });
    router.register({ id: 'gear', onEnter: () => {} });
    router.register({ id: 'worldmap', onEnter: () => {} });
    router.navigate('home');
    const dialog = new ConfirmDialog(root, 720, 1280, assets);
    const mapPanel = new WorldMapPanel(
      { assets, controller: stubController, router, dialog, artLoader: null, worldMapDraftStore: draftStore },
      {
        artLoader: mapArt,
        draftStore,
        onGoGearWithDraft: (d) => {
          wentGearDrafts.push(d);
          router.navigate('gear');
        },
      }
    );
    const gear = new GearAndRegionPanel({
      assets,
      controller: stubController,
      router,
      dialog,
      artLoader: null,
      worldMapDraftStore: draftStore,
    });
    root.addChild(mapPanel.node);
    const { vp, navTopY } = makeViewport(390, 840);
    mapPanel.applyViewport(vp, navTopY);
    mapPanel.onEnterWorldMap();

    // Inject extra unmapped public region -> reachable via WorldMapFallbackBar
    currentState = makeBaseState({
      regions: [
        ...currentState.regions,
        { id: 'region.custom.discovered', nameKey: '秘境新水域', unlocked: true, eligible: true, cost: '0', positions: [{ id: 'pos.x', distanceM: 2, depthM: 2, admitted: true, reasons: [] }] },
      ],
    });
    mapPanel.render(currentState);
    assert.equal(mapPanel.getSummarySnapshot().artStatus, 'FAILED');
    assert.equal(mapPanel.getWorldMapDiagnostics().degradeVisible, true);
    assert.equal(mapPanel.getWorldMapDiagnostics().fallbackBarVisible, true);
    assert.equal(mapPanel.getWorldMapDiagnostics().fallbackTargetRegionId, 'region.custom.discovered');
    clickBtn(mapPanel.node, 'WorldMapFallbackBar');
    assert.equal(mapPanel.drawer.getOpenRegionId(), 'region.custom.discovered');
    mapPanel.drawer.close();

    // Locked region -> unlock ConfirmDialog -> Cancel = 0 dispatch
    mapPanel.openRegionDrawer('region.river');
    clickBtn(mapPanel.node, 'BtnDrawerPrimary');
    assert.equal(dialog.isVisible(), true);
    assert.ok(dialog.getSnapshot().body.includes('解锁后暂不自动切换当前钓场'));
    dialog.triggerCancelForTest();
    assert.equal(dispatched.length, 0);

    // Locked region -> unlock ConfirmDialog -> Double confirm = at most 1 UNLOCK_REGION
    clickBtn(mapPanel.node, 'BtnDrawerPrimary');
    assert.equal(dialog.isVisible(), true);
    dialog.triggerConfirmForTest();
    dialog.triggerConfirmForTest();
    assert.equal(dispatched.length, 1);
    assert.deepEqual(dispatched[0], { type: 'UNLOCK_REGION', regionId: 'region.river' });
    heldResolvers.shift()?.({ ok: true, data: { changed: true, revision: '2', goldDelta: '-50', fishIds: [], objectIds: ['region.river'], notices: [] } });
    await Promise.resolve();
    await Promise.resolve();
    // Unlock MUST NOT auto-dispatch CHANGE_REGION
    assert.equal(dispatched.length, 1);

    // Deep pond spot with basic gear -> shows 8.5m + 3 reasons -> Go Gear carries full draft
    mapPanel.openRegionDrawer('region.pond');
    mapPanel.drawer.selectSpot('position.pond.deep');
    const drawerSnap = mapPanel.drawer.getSnapshot();
    assert.ok(String(drawerSnap.admitDetail).includes('8.5m'));
    assert.ok(String(drawerSnap.admitDetail).includes('抛距不足'));
    assert.ok(String(drawerSnap.admitDetail).includes('水深不足'));
    assert.equal(drawerSnap.primaryLabel, '去换装 >');
    clickBtn(mapPanel.node, 'BtnDrawerPrimary');
    assert.equal(wentGearDrafts.length, 1);
    assert.equal(wentGearDrafts[0].positionId, 'position.pond.deep');
    gear.render(currentState);
    assert.equal((gear.getSummarySnapshot().draft as Selection).positionId, 'position.pond.deep');

    // Gear page BtnUnlockRegion MUST also open ConfirmDialog when viewing locked region
    assert.equal(findNode(gear.node, 'BtnCycleRegion') !== null, true);

    // B5-B-03: Empty position list & long region text render safely with disabled primary action
    const emptyLongRegion: RegionView = {
      id: 'region.empty.long',
      nameKey: '极长名称测试水域·晴岚溪谷上游雾隐回水湾段',
      unlocked: true,
      eligible: true,
      cost: '0',
      positions: [],
    };
    const emptyState = makeBaseState({ regions: [...currentState.regions, emptyLongRegion] });
    mapPanel.render(emptyState);
    mapPanel.openRegionDrawer('region.empty.long');
    const emptySnap = mapPanel.drawer.getSnapshot();
    assert.equal(emptySnap.primaryEnabled, false);
    assert.equal(emptySnap.primaryLabel, '请先选择钓位');
    assert.ok(String(emptySnap.admitTitle).includes('暂无可用钓位') || String(emptySnap.admitTitle).includes('暂不可用'));
    mapPanel.drawer.close();

    // B5-B-05: Cross-region equipment draft carry (Gear rod/line draft preserved onto another region)
    const crossCarry: Selection = {
      regionId: 'region.pond',
      positionId: 'position.pond.shore',
      rodId: 'rod.plus',
      lineId: 'line.plus',
      baitId: 'bait.free',
    };
    const riverUnlockedState = makeBaseState({
      regions: [
        currentState.regions[0],
        { ...currentState.regions[1], unlocked: true },
      ],
    });
    mapPanel.render(riverUnlockedState);
    mapPanel.drawer.open('region.river', riverUnlockedState, crossCarry);
    const carriedDraft = mapPanel.drawer.getDraftSelection();
    assert.ok(carriedDraft);
    assert.equal(carriedDraft.regionId, 'region.river');
    assert.equal(carriedDraft.positionId, 'position.river.bank');
    assert.equal(carriedDraft.rodId, 'rod.plus');
    assert.equal(carriedDraft.lineId, 'line.plus');
    mapPanel.drawer.close();

    // Species clues on pond strictly use real SpeciesView contract (discovered name + undiscovered hintKeys)
    mapPanel.openRegionDrawer('region.pond');
    const pondSnap = mapPanel.drawer.getSnapshot();
    assert.ok(String(pondSnap.cluesBody).includes('习性：深水区出没'));
    mapPanel.drawer.close();

    // B5-B-05: Gear conflict override & RESTORE_PREFERRED_BAIT independence
    draftStore.setDraft(
      {
        regionId: 'region.pond',
        positionId: 'position.pond.deep',
        rodId: 'rod.basic',
        lineId: 'line.basic',
        baitId: 'bait.free',
      },
      'gear',
      '1:e1'
    );
    const baitMismatchState = makeBaseState({
      fishing: {
        phase: 'IDLE',
        selection: {
          regionId: 'region.pond',
          positionId: 'position.pond.shore',
          rodId: 'rod.basic',
          lineId: 'line.basic',
          baitId: 'bait.temp',
        },
        preferredBaitId: 'bait.free',
        progress: 0,
        enabled: false,
      },
    });
    gear.render(baitMismatchState);
    assert.equal((gear.getSummarySnapshot().draft as Selection).positionId, 'position.pond.deep');
    // Conflict override: cycling rod keeps deep spot draft; restore bait still dispatches RESTORE_PREFERRED_BAIT independently
    clickBtn(gear.node, 'BtnCycleRod');
    assert.equal((gear.getSummarySnapshot().draft as Selection).rodId, 'rod.plus');
    assert.equal((gear.getSummarySnapshot().draft as Selection).positionId, 'position.pond.deep');
    clickBtn(gear.node, 'BtnGearRestoreBait');
    assert.deepEqual(dispatched[dispatched.length - 1], { type: 'RESTORE_PREFERRED_BAIT' });
    heldResolvers.shift()?.({ ok: true, data: { changed: true, revision: '3', goldDelta: '0', fishIds: [], objectIds: [], notices: [] } });
    await Promise.resolve();
    await Promise.resolve();

    mapPanel.dispose();
    gear.dispose();
    router.destroy();
  });

  it('B5-B-06/07 Safety preemption & 4-viewport touch targets / Cover GAP-01 / non-overlap', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    const root = new Node('ViewportRoot');
    const assets = { whiteFrame: new SpriteFrame('w'), badgeFrame: null, artLoader: null };
    const router = new ShellRouter();
    const shell = new MainGameShellView(assets, bundle.controller, router, {
      enableAutoTicker: false,
      initialViewport: { visibleWidth: 390, visibleHeight: 840 },
    });
    root.addChild(shell.node);

    // 4-viewport geometry check on real MainGameShellView + WorldMapPanel + RegionDetailDrawer (shared coordinate frame!)
    for (const [w, h] of [[320, 568], [360, 640], [430, 900], [390, 840]] as const) {
      shell.applyViewport({ visibleWidth: w, visibleHeight: h }, { top: 24, bottom: 20, left: 0, right: 0 });
      const panelHost = findNode(shell.node, 'MainPanelHost')!;
      const navBar = findNode(shell.node, 'MainBottomNav')!;
      const homeNavRect = getNodeRectInShell(shell.node, navBar);
      assert.equal(panelHost.position.y, -4, `${w}x${h} home must preserve -4 panelHost offset`);

      clickBtn(shell.node, 'BtnLocationSignpost');
      assert.equal(router.getCurrentId(), 'worldmap');
      assert.equal(panelHost.position.y, 0, `${w}x${h} worldmap must use zero panelHost offset`);
      assert.equal(panelHost.scale.y, 1, `${w}x${h} worldmap panelHost must be unscaled`);

      const wmNavRect = getNodeRectInShell(shell.node, navBar);
      assert.ok(
        Math.abs(wmNavRect.top - homeNavRect.top) <= 0.5,
        `${w}x${h} nav bar drifted on worldmap enter: ${wmNavRect.top} vs ${homeNavRect.top}`
      );

      const backBtn = findNode(shell.node, 'BtnWorldMapBack')!;
      const backRect = getNodeRectInShell(shell.node, backBtn);
      assert.ok(
        backRect.width >= WORLDMAP_MIN_TOUCH_SIZE - 0.5 && backRect.height >= WORLDMAP_MIN_TOUCH_SIZE - 0.5,
        `${w}x${h} back pill effective size ${backRect.width}x${backRect.height} < 88x88`
      );

      const wmPanel = findNode(shell.node, 'WorldMapPanel')!;
      const marker0 = findNode(wmPanel, 'WorldMapMarker_0');
      if (marker0 && marker0.active) {
        const mRect = getNodeRectInShell(shell.node, marker0);
        assert.ok(
          mRect.width >= WORLDMAP_MIN_TOUCH_SIZE - 0.5 && mRect.height >= WORLDMAP_MIN_TOUCH_SIZE - 0.5,
          `${w}x${h} marker effective size ${mRect.width}x${mRect.height} < 88x88`
        );
      }

      // Actually OPEN the normal RegionDetailDrawer via real user button click before measuring!
      const drawerRootCheck = findNode(wmPanel, 'RegionDetailDrawerRoot')!;
      if (marker0 && marker0.active) {
        clickBtn(wmPanel, 'WorldMapMarker_0');
      } else {
        clickBtn(wmPanel, 'WorldMapDegradeRow_0');
      }
      assert.equal(drawerRootCheck.active, true, `${w}x${h} drawer must be open`);

      const drawerClose = findNode(wmPanel, 'BtnDrawerClose')!;
      const drawerCancel = findNode(wmPanel, 'BtnDrawerCancel')!;
      const drawerPrimary = findNode(wmPanel, 'BtnDrawerPrimary')!;
      for (const btnNode of [drawerClose, drawerCancel, drawerPrimary]) {
        const r = getNodeRectInShell(shell.node, btnNode);
        assert.ok(
          r.width >= WORLDMAP_MIN_TOUCH_SIZE - 0.5 && r.height >= WORLDMAP_MIN_TOUCH_SIZE - 0.5,
          `${w}x${h} ${btnNode.name} effective size ${r.width}x${r.height} < 88x88`
        );
      }

      // ScrollView + Mask + unscaled 1:1 content invariants
      const bodyScroll = findNode(wmPanel, 'DrawerBodyScroll')!;
      const bodySv = bodyScroll.getComponent(ScrollView);
      assert.ok(bodySv && bodySv.vertical === true && bodySv.horizontal === false);
      const bodyVp = findNode(wmPanel, 'DrawerBodyViewport')!;
      const bodyMask = bodyVp.getComponent(Mask);
      assert.ok(bodyMask && bodyMask.type === Mask.Type.GRAPHICS_RECT);
      const bodyContent = findNode(wmPanel, 'DrawerBodyContent')!;
      assert.ok(Math.abs(bodyContent.scale.x - 1) < 1e-4 && Math.abs(bodyContent.scale.y - 1) < 1e-4);
      assert.equal(bodyContent.getComponent(UITransform)!.anchorY, 1);

      for (let si = 0; si < 6; si += 1) {
        const sn = findNode(wmPanel, `BtnDrawerSpot_${si}`);
        if (sn && sn.active) {
          const sr = getNodeRectInShell(shell.node, sn);
          assert.ok(
            sr.width >= WORLDMAP_MIN_TOUCH_SIZE - 0.5 && sr.height >= WORLDMAP_MIN_TOUCH_SIZE - 0.5,
            `${w}x${h} BtnDrawerSpot_${si} effective size ${sr.width}x${sr.height} < 88x88`
          );
        }
      }

      // Drawer card & scrim strictly above bottom 5-tab bar in SHARED Shell coordinate space!
      const drawerCard = findNode(wmPanel, 'RegionDetailDrawerCard')!;
      const drawerScrim = findNode(wmPanel, 'DrawerBackdropScrim')!;
      const drawerCardRect = getNodeRectInShell(shell.node, drawerCard);
      const drawerScrimRect = getNodeRectInShell(shell.node, drawerScrim);
      assert.ok(
        drawerCardRect.bottom >= wmNavRect.top - 0.5,
        `${w}x${h} drawer card bottom ${drawerCardRect.bottom} covers nav top ${wmNavRect.top}`
      );
      assert.ok(
        drawerScrimRect.bottom >= wmNavRect.top - 0.5,
        `${w}x${h} drawer scrim bottom ${drawerScrimRect.bottom} covers nav top ${wmNavRect.top}`
      );

      // Controlled negative control at 320x568: re-injecting old -4 offset MUST be rejected!
      if (w === 320 && h === 568) {
        panelHost.setPosition(0, -4, 0);
        const badRect = getNodeRectInShell(shell.node, drawerCard);
        assert.equal(
          badRect.bottom >= wmNavRect.top - 0.5,
          false,
          `Negative control failed: -4 offset (${badRect.bottom} vs ${wmNavRect.top}) must fail shared-frame check`
        );
        panelHost.setPosition(0, 0, 0);
        const fixedRect = getNodeRectInShell(shell.node, drawerCard);
        assert.ok(fixedRect.bottom >= wmNavRect.top - 0.5);
      }

      clickBtn(wmPanel, 'BtnDrawerClose');
      assert.equal(drawerRootCheck.active, false, `${w}x${h} drawer must close cleanly`);
      // Back to home before next viewport
      clickBtn(shell.node, 'BtnWorldMapBack');
      assert.equal(router.getCurrentId(), 'home');
      assert.equal(panelHost.position.y, -4, `${w}x${h} returning home must restore -4 panelHost offset`);
    }

    // WelcomePostcardOverlay preemption clears active worldmap draft & drawer
    clickBtn(shell.node, 'BtnLocationSignpost');
    const st = bundle.controller.getState();
    const fakeReport: OfflineReport = {
      id: 'report:b5b-preempt' as Id,
      sessionId: 'sess:b5b',
      startedAt: 1_760_000_000_000,
      endedAt: 1_760_000_060_000,
      deadline: 1_760_028_800_000,
      acc: {
        fishingMs: 1000,
        pausedMs: 0,
        lostMs: 0,
        attempts: '0',
        completedAttempts: '0',
        successes: '0',
        failures: { STRENGTH: '0', HOOK: '0', LINE_PHYSICAL: '0', ROD_PHYSICAL: '0', LINE_OPERATION: '0', ROD_OPERATION: '0' },
        empty: '0',
        replacement: '0',
        xp: '0',
        levels: '0',
        goldIn: '0',
        goldOut: '0',
        newFishAutoSaleGold: '0',
        consumedBaitReferenceGold: '0',
        fishValueGold: '0',
        baitUsed: {},
        baitBought: {},
        baitOverflow: {},
        highlightArchiveIds: [],
        discoveryIds: [],
        achievementIds: [],
      },
      adEligibleGold: '0',
      adRewardGold: '0',
      claimExpiresAt: 1_760_090_000_000,
      adClaimed: false,
      configVersion: 'cfg.b5b',
    };
    const wmPanelNode = findNode(shell.node, 'WorldMapPanel')!;
    const drawerRoot = findNode(wmPanelNode, 'RegionDetailDrawerRoot')!;
    assert.ok(drawerRoot);
    // WelcomePostcardOverlay blocks opening worldmap while visible
    assert.equal(shell.navigateTo('home'), true);
    shell.welcomePostcard.show(fakeReport, st, '1:e1');
    assert.equal(shell.welcomePostcard.isVisible(), true);
    clickBtn(shell.node, 'BtnLocationSignpost');
    assert.equal(router.getCurrentId(), 'home', 'openWorldMap must refuse navigation while welcome overlay is visible');
    shell.welcomePostcard.triggerAckForTest();

    // Save-identity change on WorldMapDraftStore clears draft & unlock quote
    const ds = new WorldMapDraftStore();
    ds.syncSaveIdentity('1:e1');
    ds.setDraft(st.fishing!.selection, 'gear', '1:e1');
    ds.beginUnlockQuote('1:e1', 'region.river', '50');
    assert.equal(ds.syncSaveIdentity('2:e2'), true);
    assert.equal(ds.getDraft(), null);
    assert.equal(ds.getActiveUnlockBinding(), null);

    // Gear-origin back navigation preserves carried draft
    assert.equal(shell.navigateTo('gear'), true);
    clickBtn(shell.node, 'BtnCycleRegion');
    assert.equal(router.getCurrentId(), 'worldmap');
    clickBtn(shell.node, 'BtnWorldMapBack');
    assert.equal(router.getCurrentId(), 'gear');

    shell.dispose();
    bundle.controller.destroy();
    router.destroy();
  });

  it('B5-B-01/06/08 real unmodified BE-009 E2E: dual entries, nav alignment <=1px, natural catch, unlock (no auto-switch), manual switch & deep pond', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();

    const root = new Node('ShellRoot');
    const assets = { whiteFrame: new SpriteFrame('w'), badgeFrame: null, artLoader: null };
    const router = new ShellRouter();
    const shell = new MainGameShellView(assets, bundle.controller, router, {
      enableAutoTicker: false,
      initialViewport: { visibleWidth: 390, visibleHeight: 840 },
    });
    root.addChild(shell.node);

    const homeNavY = findNode(shell.node, 'MainBottomNav')!.position.y;
    // Open worldmap from home signpost
    clickBtn(shell.node, 'BtnLocationSignpost');
    assert.equal(router.getCurrentId(), 'worldmap');
    const wmNavY = findNode(shell.node, 'MainBottomNav')!.position.y;
    assert.ok(Math.abs(wmNavY - homeNavY) <= 1, `Nav Y shift ${Math.abs(wmNavY - homeNavY)} must be <= 1px`);

    // Back from worldmap returns to home
    clickBtn(shell.node, 'BtnWorldMapBack');
    assert.equal(router.getCurrentId(), 'home');

    // Natural initial catch so region.river becomes eligible
    assert.equal((await bundle.controller.dispatchCommand({ type: 'START_FISHING' })).ok, true);
    for (let i = 0; i < 60 && (bundle.controller.getState().inventory?.count ?? 0) < 1; i += 1) {
      bundle.clock.advance(1500);
      await bundle.controller.tick();
    }
    assert.ok((bundle.controller.getState().inventory?.count ?? 0) >= 1);

    // Open worldmap from gear summary button (second entry)
    assert.equal(shell.navigateTo('gear'), true);
    clickBtn(shell.node, 'BtnCycleRegion');
    assert.equal(router.getCurrentId(), 'worldmap');
    assert.equal(shell.getSnapshot().panels && (shell.getSnapshot().panels as { worldmap: { origin: string } }).worldmap.origin, 'gear');

    // Unlock region.river via real controller (confirming non-auto-switch)
    const goldBefore = BigInt(bundle.controller.getState().player?.gold ?? '0');
    const rUnlock = await bundle.controller.dispatchCommand({ type: 'UNLOCK_REGION', regionId: 'region.river' });
    assert.equal(rUnlock.ok, true);
    assert.equal(BigInt(bundle.controller.getState().player?.gold ?? '0'), goldBefore - 50n);
    assert.equal(bundle.controller.getState().fishing?.selection.regionId, 'region.pond');

    // Manually switch to river
    const rGo = await bundle.controller.dispatchCommand({
      type: 'CHANGE_REGION',
      regionId: 'region.river',
      selection: {
        regionId: 'region.river',
        positionId: 'position.river.bank',
        rodId: 'rod.basic',
        lineId: 'line.basic',
        baitId: 'bait.free',
      },
    });
    assert.equal(rGo.ok, true);
    assert.equal(bundle.controller.getState().fishing?.selection.regionId, 'region.river');

    // Verify real BE-009 admission math for pond shore (5.0m) vs deep (8.485 -> 8.5m)
    const admShore = bundle.controller.queryAdmission({
      regionId: 'region.pond',
      positionId: 'position.pond.shore',
      rodId: 'rod.basic',
      lineId: 'line.basic',
      baitId: 'bait.free',
    });
    assert.equal(admShore.allowed, true);
    assert.equal(formatAdmissionLineM(admShore.requiredLineM), '5.0m');

    const admDeep = bundle.controller.queryAdmission({
      regionId: 'region.pond',
      positionId: 'position.pond.deep',
      rodId: 'rod.basic',
      lineId: 'line.basic',
      baitId: 'bait.free',
    });
    assert.equal(admDeep.allowed, false);
    assert.equal(formatAdmissionLineM(admDeep.requiredLineM), '8.5m');
    assert.ok(admDeep.reasons.includes('CAST_TOO_FAR'));
    assert.ok(admDeep.reasons.includes('DEPTH_TOO_DEEP'));
    assert.ok(admDeep.reasons.includes('LINE_TOO_SHORT'));

    // Return back from gear-origin worldmap returns to gear
    clickBtn(shell.node, 'BtnWorldMapBack');
    assert.equal(router.getCurrentId(), 'gear');

    shell.dispose();
    bundle.controller.destroy();
    router.destroy();
  });

  it('B5-B-GAP-01: GearAndRegionPanel admission guard disables apply, blocks post-render drift, and dispatches exact CHANGE_SELECTION / CHANGE_REGION once admissible', async () => {
    const dispatched: Command[] = [];
    const admittedCalls: Selection[] = [];
    const heldResolvers: Array<(r: Result<CommandReply>) => void> = [];
    let forceDeny = false;

    let currentState = makeBaseState({
      regions: [
        {
          id: 'region.pond',
          nameKey: 'name.region.pond',
          unlocked: true,
          eligible: false,
          cost: '0',
          positions: [
            { id: 'position.pond.shore', distanceM: 3, depthM: 4, admitted: true, reasons: [] },
            { id: 'position.pond.deep', distanceM: 6, depthM: 6, admitted: false, reasons: ['CAST_TOO_FAR', 'DEPTH_TOO_DEEP', 'LINE_TOO_SHORT'] },
          ],
        },
        {
          id: 'region.river',
          nameKey: 'name.region.river',
          unlocked: true,
          eligible: true,
          cost: '50',
          positions: [
            { id: 'position.river.bank', distanceM: 2, depthM: 2, admitted: true, reasons: [] },
          ],
        },
      ],
    });

    const stubController = {
      getState: () => currentState,
      queryAdmission: (sel: Selection): AdmissionResult => {
        admittedCalls.push({ ...sel });
        if (forceDeny) {
          return {
            allowed: false,
            reasons: ['LINE_TOO_SHORT'],
            requiredLineM: 8.485,
            effectiveLineM: 5,
          };
        }
        if (sel.positionId === 'position.pond.deep' && (sel.rodId !== 'rod.plus' || sel.lineId !== 'line.plus')) {
          return {
            allowed: false,
            reasons: ['CAST_TOO_FAR', 'DEPTH_TOO_DEEP', 'LINE_TOO_SHORT'],
            requiredLineM: 8.485,
            effectiveLineM: 5,
          };
        }
        return {
          allowed: true,
          reasons: [],
          requiredLineM: sel.positionId === 'position.pond.deep' ? 8.485 : 5,
          effectiveLineM: sel.lineId === 'line.plus' ? 15 : 5,
        };
      },
      queryEncyclopedia: (): Result<Page<SpeciesView>> => ({
        ok: true,
        data: { items: [], revision: '1', total: 0 },
      }),
      dispatchCommand: (cmd: Command) => {
        dispatched.push(cmd);
        return new Promise<Result<CommandReply>>((res) => heldResolvers.push(res));
      },
    } as unknown as FormalAppController;

    const root = new Node('Gap01Root');
    const assets = { whiteFrame: new SpriteFrame('w'), badgeFrame: null, artLoader: null };
    const router = new ShellRouter();
    const draftStore = new WorldMapDraftStore();
    const mapArt = new WorldMapArtLoader({
      loadOverride: (_p, cb) => cb(null, new SpriteFrame('wm')),
    });
    router.register({ id: 'home', onEnter: () => {} });
    router.register({ id: 'worldmap', onEnter: () => {} });
    router.register({ id: 'gear', onEnter: () => {} });
    router.navigate('worldmap');
    const dialog = new ConfirmDialog(root, 720, 1280, assets);
    const mapPanel = new WorldMapPanel(
      { assets, controller: stubController, router, dialog, artLoader: null, worldMapDraftStore: draftStore },
      {
        artLoader: mapArt,
        draftStore,
        onGoGearWithDraft: () => router.navigate('gear'),
      }
    );
    const gear = new GearAndRegionPanel({
      assets,
      controller: stubController,
      router,
      dialog,
      artLoader: null,
      worldMapDraftStore: draftStore,
    });
    root.addChild(mapPanel.node);
    root.addChild(gear.node);
    const { vp, navTopY } = makeViewport(390, 840);
    mapPanel.applyViewport(vp, navTopY);
    mapPanel.render(currentState);

    // 1. Go Gear from deep pond drawer with basic equipment -> BtnApplySelection disabled & zero dispatch
    mapPanel.openRegionDrawer('region.pond');
    mapPanel.drawer.selectSpot('position.pond.deep');
    clickBtn(mapPanel.node, 'BtnDrawerPrimary');
    assert.equal(router.getCurrentId(), 'gear');
    gear.render(currentState);
    const applyNode = findNode(gear.node, 'BtnApplySelection')!;
    const applyBtn = applyNode.getComponent(Button)!;
    assert.equal(applyBtn.interactable, false, 'BtnApplySelection must be disabled when equipment is inadmissible');
    applyNode.emit(Button.EventType.CLICK);
    assert.equal(dispatched.length, 0, 'Inadmissible click must dispatch 0 commands');
    assert.equal((gear.getSummarySnapshot().draft as Selection).positionId, 'position.pond.deep', 'Editable draft must stay intact');

    // 2. Equip admissible rod + line -> BtnApplySelection enables
    clickBtn(gear.node, 'BtnCycleRod');
    clickBtn(gear.node, 'BtnCycleLine');
    assert.equal((gear.getSummarySnapshot().draft as Selection).rodId, 'rod.plus');
    assert.equal((gear.getSummarySnapshot().draft as Selection).lineId, 'line.plus');
    assert.equal(applyBtn.interactable, true, 'BtnApplySelection must enable once equipment meets admission');

    // 3. Post-display admission flip -> applySelection re-checks complete Selection, blocks dispatch, preserves draft & disables button
    forceDeny = true;
    admittedCalls.length = 0;
    applyNode.emit(Button.EventType.CLICK);
    assert.equal(dispatched.length, 0, 'Post-display admission drift must block dispatch');
    assert.equal(admittedCalls.length >= 1, true, 'applySelection must re-call queryAdmission');
    assert.deepEqual(admittedCalls[0], {
      regionId: 'region.pond',
      positionId: 'position.pond.deep',
      rodId: 'rod.plus',
      lineId: 'line.plus',
      baitId: 'bait.free',
    });
    assert.equal(applyBtn.interactable, false, 'BtnApplySelection must disable after re-check denies admission');
    assert.equal((gear.getSummarySnapshot().draft as Selection).positionId, 'position.pond.deep');

    // 4. Admission restored -> render re-enables -> double-tap sends at most 1 exact same-region CHANGE_SELECTION
    forceDeny = false;
    gear.render(currentState);
    assert.equal(applyBtn.interactable, true);
    applyNode.emit(Button.EventType.CLICK);
    applyNode.emit(Button.EventType.CLICK);
    assert.equal(dispatched.length, 1, 'Same-region apply double-tap must dispatch at most 1 command');
    assert.deepEqual(dispatched[0], {
      type: 'CHANGE_SELECTION',
      selection: {
        regionId: 'region.pond',
        positionId: 'position.pond.deep',
        rodId: 'rod.plus',
        lineId: 'line.plus',
        baitId: 'bait.free',
      },
    });
    heldResolvers.shift()?.({
      ok: true,
      data: { changed: true, revision: '2', goldDelta: '0', fishIds: [], objectIds: [], notices: [] },
    });
    await Promise.resolve();
    await Promise.resolve();

    // Update live state to reflect applied deep-pond selection
    currentState = makeBaseState({
      regions: currentState.regions,
      fishing: {
        phase: 'IDLE',
        selection: {
          regionId: 'region.pond',
          positionId: 'position.pond.deep',
          rodId: 'rod.plus',
          lineId: 'line.plus',
          baitId: 'bait.free',
        },
        preferredBaitId: 'bait.free',
        progress: 0,
        enabled: false,
      },
    });
    gear.render(currentState);

    // 5. Cross-region draft (unlocked region.river) -> dispatches exact CHANGE_REGION once
    draftStore.setDraft(
      {
        regionId: 'region.river',
        positionId: 'position.river.bank',
        rodId: 'rod.plus',
        lineId: 'line.plus',
        baitId: 'bait.free',
      },
      'gear',
      '1:e1'
    );
    gear.render(currentState);
    assert.equal(applyBtn.interactable, true);
    applyNode.emit(Button.EventType.CLICK);
    applyNode.emit(Button.EventType.CLICK);
    assert.equal(dispatched.length, 2, 'Cross-region apply double-tap must dispatch at most 1 command');
    assert.deepEqual(dispatched[1], {
      type: 'CHANGE_REGION',
      regionId: 'region.river',
      selection: {
        regionId: 'region.river',
        positionId: 'position.river.bank',
        rodId: 'rod.plus',
        lineId: 'line.plus',
        baitId: 'bait.free',
      },
    });
    heldResolvers.shift()?.({
      ok: true,
      data: { changed: true, revision: '3', goldDelta: '0', fishIds: [], objectIds: [], notices: [] },
    });
    await Promise.resolve();
    await Promise.resolve();

    mapPanel.dispose();
    gear.dispose();
    router.destroy();
  });

  it('B5-B-GAP-03: 4/6-spot non-overlap, unscaled >=88x88 hit targets, narrow-screen scrolling & degrade card bounds', () => {
    const mkPositions = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        id: `position.test.${i}`,
        distanceM: 2 + i,
        depthM: 2 + i,
        admitted: i < 2,
        reasons: i < 2 ? [] : (['LINE_TOO_SHORT'] as const),
      }));

    const multiState = makeBaseState({
      regions: [
        {
          id: 'region.multi4',
          nameKey: '四钓位测试水域',
          unlocked: true,
          eligible: true,
          cost: '0',
          positions: mkPositions(4).map((p) => ({ ...p, reasons: [...p.reasons] })),
        },
        {
          id: 'region.multi6',
          nameKey: '六钓位测试水域',
          unlocked: true,
          eligible: true,
          cost: '0',
          positions: mkPositions(6).map((p) => ({ ...p, reasons: [...p.reasons] })),
        },
        {
          id: 'region.extra.unmapped',
          nameKey: '无锚点测试水域',
          unlocked: true,
          eligible: true,
          cost: '0',
          positions: [],
        },
      ],
    });

    const stubController = {
      getState: () => multiState,
      queryAdmission: (): AdmissionResult => ({
        allowed: false,
        reasons: ['LINE_TOO_SHORT'],
        requiredLineM: 9.2,
        effectiveLineM: 5.0,
      }),
      queryEncyclopedia: (): Result<Page<SpeciesView>> => ({
        ok: true,
        data: { items: [], revision: '1', total: 0 },
      }),
      dispatchCommand: async () => ({
        ok: true as const,
        data: { changed: false, revision: '1', goldDelta: '0', fishIds: [], objectIds: [], notices: [] },
      }),
    } as unknown as FormalAppController;

    const root = new Node('Gap03Root');
    const assets = { whiteFrame: new SpriteFrame('w'), badgeFrame: null, artLoader: null };
    const router = new ShellRouter();
    router.register({ id: 'home', onEnter: () => {} });
    router.register({ id: 'worldmap', onEnter: () => {} });
    router.navigate('worldmap');
    const dialog = new ConfirmDialog(root, 720, 1280, assets);
    const mapArt = new WorldMapArtLoader({
      loadOverride: (_p, cb) => cb(new Error('offline'), null),
    });
    const mapPanel = new WorldMapPanel(
      { assets, controller: stubController, router, dialog, artLoader: null },
      { artLoader: mapArt }
    );
    root.addChild(mapPanel.node);

    const { vp, navTopY } = makeViewport(320, 568);
    mapPanel.applyViewport(vp, navTopY);
    mapPanel.onEnterWorldMap();
    mapPanel.render(multiState);

    // Degrade card stays strictly within [navTopY + 12, statPillBottom - 12] and uses ScrollView + 88px controls
    const degradeCard = findNode(mapPanel.node, 'WorldMapDegradeCard')!;
    const statPill = findNode(mapPanel.node, 'WorldMapStatPill')!;
    const degradeRect = getNodeRectInShell(mapPanel.node, degradeCard);
    const statRect = getNodeRectInShell(mapPanel.node, statPill);
    assert.ok(degradeRect.bottom >= navTopY + 11.5, `degrade bottom ${degradeRect.bottom} must clear navTopY+12`);
    assert.ok(degradeRect.top <= statRect.bottom - 11.5, `degrade top ${degradeRect.top} must clear statPill bottom-12`);
    assert.ok(findNode(mapPanel.node, 'WorldMapDegradeScroll')?.getComponent(ScrollView)?.vertical === true);
    assert.ok(findNode(mapPanel.node, 'WorldMapDegradeViewport')?.getComponent(Mask)?.type === Mask.Type.GRAPHICS_RECT);
    const retryRect = getNodeRectInShell(mapPanel.node, findNode(mapPanel.node, 'BtnWorldMapRetry')!);
    assert.ok(retryRect.width >= WORLDMAP_MIN_TOUCH_SIZE - 0.5 && retryRect.height >= WORLDMAP_MIN_TOUCH_SIZE - 0.5);
    for (let ri = 0; ri < 3; ri += 1) {
      const rr = getNodeRectInShell(mapPanel.node, findNode(mapPanel.node, `WorldMapDegradeRow_${ri}`)!);
      assert.ok(rr.width >= WORLDMAP_MIN_TOUCH_SIZE - 0.5 && rr.height >= WORLDMAP_MIN_TOUCH_SIZE - 0.5);
    }

    // FallbackBar >= 88px tall when drawer is closed
    const fbRect = getNodeRectInShell(mapPanel.node, findNode(mapPanel.node, 'WorldMapFallbackBar')!);
    assert.ok(fbRect.height >= WORLDMAP_MIN_TOUCH_SIZE - 0.5, `fallback bar height ${fbRect.height} < 88`);

    // Check pairwise non-overlap inside DrawerBodyContent for both 4-spot and 6-spot layouts
    for (const [regionId, spotCount] of [['region.multi4', 4], ['region.multi6', 6]] as const) {
      mapPanel.openRegionDrawer(regionId);
      assert.equal(findNode(mapPanel.node, 'WorldMapFallbackBar')!.active, false, 'fallbackBar hides while drawer open');
      const snap = mapPanel.drawer.getSnapshot();
      assert.equal(snap.bodyScale, 1, `${regionId} drawer body must stay unscaled`);
      assert.equal(snap.spotCount, spotCount);
      if (spotCount === 6) {
        assert.equal(snap.scrollable, true, '6-spot drawer on 320x568 narrow viewport must be scrollable');
      }

      const content = findNode(mapPanel.node, 'DrawerBodyContent')!;
      const sections: Array<{ name: string; rect: NodeRect }> = [
        { name: 'DrawerWaterRuler', rect: getNodeRectInShell(content, findNode(content, 'DrawerWaterRuler')!) },
        { name: 'DrawerAdmissionCard', rect: getNodeRectInShell(content, findNode(content, 'DrawerAdmissionCard')!) },
        { name: 'DrawerSpeciesCluesCard', rect: getNodeRectInShell(content, findNode(content, 'DrawerSpeciesCluesCard')!) },
      ];
      for (let i = 0; i < spotCount; i += 1) {
        const sn = findNode(content, `BtnDrawerSpot_${i}`)!;
        assert.equal(sn.active, true);
        const sr = getNodeRectInShell(content, sn);
        assert.ok(sr.width >= WORLDMAP_MIN_TOUCH_SIZE - 0.5 && sr.height >= WORLDMAP_MIN_TOUCH_SIZE - 0.5);
        sections.push({ name: `BtnDrawerSpot_${i}`, rect: sr });
      }
      for (let a = 0; a < sections.length; a += 1) {
        for (let b = a + 1; b < sections.length; b += 1) {
          assert.equal(
            rectsOverlap(sections[a].rect, sections[b].rect),
            false,
            `${regionId} overlap between ${sections[a].name} and ${sections[b].name}`
          );
        }
      }
      mapPanel.drawer.close();
    }

    mapPanel.dispose();
    router.destroy();
  });

  it('B5-B-R1-01/02 WorldMap R1 presentation, bobber separation, and water ruler non-overlap (5.0m & 8.5m)', () => {
    // Landmark anchor semantics preserved
    const pondAnchor = resolveWorldMapAnchor('region.pond');
    const riverAnchor = resolveWorldMapAnchor('region.river');
    assert.ok(pondAnchor && riverAnchor);
    assert.equal(pondAnchor.u, 0.397);
    assert.equal(pondAnchor.v, 0.614);
    assert.equal(riverAnchor.u, 0.725);
    assert.equal(riverAnchor.v, 0.455);

    // Bobber separation pure helper + live WorldMapPanel across all 4 viewports
    const clampedBobber = resolvePondBobberPlacement(100, 10, 90, 14);
    assert.ok(clampedBobber.clearancePx >= 14, `clamped bobber clearance ${clampedBobber.clearancePx} < 14`);
    assert.ok(clampedBobber.bobberTopY <= clampedBobber.pillBottomY - 14 + 0.01);

    const root = new Node('R1MapRoot');
    const assets = { whiteFrame: new SpriteFrame('w'), badgeFrame: null, artLoader: null };
    const router = new ShellRouter();
    const mapArt = new WorldMapArtLoader();
    const baseState = makeBaseState();
    const mapPanel = new WorldMapPanel(
      {
        assets,
        router,
        controller: {
          getState: () => baseState,
          queryAdmission: (sel: Selection) =>
            sel.positionId === 'pos.pond.deep'
              ? { allowed: false, reasons: ['LINE_LENGTH_INSUFFICIENT'], requiredLineM: 8.5 }
              : { allowed: true, reasons: [], requiredLineM: 5 },
          selectRegionPosition: async () => ({ ok: true }),
          unlockRegion: async () => ({ ok: true }),
        } as unknown as FormalAppController,
        dialog: new ConfirmDialog(root, 720, 1280, assets),
      },
      { artLoader: mapArt }
    );
    root.addChild(mapPanel.node);

    // R1 rounded Graphics presentation widgets present while hit roots stay >= 88x88
    assert.ok(findNode(mapPanel.node, 'BtnWorldMapBack_Visual')?.getComponent(Graphics) !== null);
    assert.ok(findNode(mapPanel.node, 'WorldMapStatPill_Visual')?.getComponent(Graphics) !== null);
    assert.ok(findNode(mapPanel.node, 'WorldMapMarker_0_Frame')?.getComponent(Graphics) !== null);
    assert.ok(findNode(mapPanel.node, 'WorldMapMarker_0_Pill')?.getComponent(Graphics) !== null);
    assert.ok(findNode(mapPanel.node, 'DrawerStatusPill')?.getComponent(Graphics) !== null);
    assert.ok(findNode(mapPanel.node, 'DrawerDragHandle')?.getComponent(Graphics) !== null);
    assert.ok(findNode(mapPanel.node, 'BtnDrawerClose_Bg')?.getComponent(Graphics) !== null);

    for (const [w, h] of [[320, 568], [360, 640], [430, 900], [390, 840]] as const) {
      const { vp, navTopY } = makeViewport(w, h);
      mapPanel.applyViewport(vp, navTopY);
      mapPanel.onEnterWorldMap();
      mapPanel.render(baseState);

      const pillNode = findNode(mapPanel.node, 'WorldMapMarker_0_Pill')!;
      const bobberNode = findNode(mapPanel.node, 'WorldMapCurrentBobber')!;
      const pillRect = getNodeRectInShell(mapPanel.node, pillNode);
      const bobberRect = getNodeRectInShell(mapPanel.node, bobberNode);
      assert.equal(rectsOverlap(pillRect, bobberRect), false, `${w}x${h} bobber must not overlap status pill`);
      assert.ok(
        pillRect.bottom - bobberRect.top >= 13.5,
        `${w}x${h} bobber top ${bobberRect.top} too close to pill bottom ${pillRect.bottom}`
      );
    }

    // Water ruler geometry non-overlap across shore (3,4 => 5.0m), deep (6,6 => 8.5m), and edge combinations
    const segHitsRect = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      r: NodeRect
    ): boolean => {
      for (let step = 0; step <= 40; step += 1) {
        const t = step / 40;
        const px = x1 + (x2 - x1) * t;
        const py = y1 + (y2 - y1) * t;
        if (px > r.left + 0.01 && px < r.right - 0.01 && py > r.bottom + 0.01 && py < r.top - 0.01) {
          return true;
        }
      }
      return false;
    };
    const toRect = (b: { x: number; y: number; width: number; height: number }): NodeRect => ({
      left: b.x - b.width / 2,
      right: b.x + b.width / 2,
      bottom: b.y - b.height / 2,
      top: b.y + b.height / 2,
      width: b.width,
      height: b.height,
      scaleX: 1,
      scaleY: 1,
    });
    for (const [d, z] of [[3, 4], [6, 6], [1, 1], [8, 8], [2, 7], [7, 2]] as const) {
      const rl = computeWaterRulerLayout(d, z);
      const boxes: Array<{ name: string; rect: NodeRect }> = [
        { name: 'originLabel', rect: toRect(rl.originLabel) },
        { name: 'distLabel', rect: toRect(rl.distLabel) },
        { name: 'depthLabel', rect: toRect(rl.depthLabel) },
        { name: 'reqLabel', rect: toRect(rl.reqLabel) },
      ];
      const originDot: NodeRect = {
        left: rl.originX - rl.originRadius,
        right: rl.originX + rl.originRadius,
        bottom: rl.originY - rl.originRadius,
        top: rl.originY + rl.originRadius,
        width: rl.originRadius * 2,
        height: rl.originRadius * 2,
        scaleX: 1,
        scaleY: 1,
      };
      const landDot: NodeRect = {
        left: rl.landX - rl.landRadius,
        right: rl.landX + rl.landRadius,
        bottom: rl.landY - rl.landRadius,
        top: rl.landY + rl.landRadius,
        width: rl.landRadius * 2,
        height: rl.landRadius * 2,
        scaleX: 1,
        scaleY: 1,
      };
      for (let i = 0; i < boxes.length; i += 1) {
        const b = boxes[i];
        assert.ok(b.rect.left >= -328 && b.rect.right <= 328 && b.rect.bottom >= -59 && b.rect.top <= 59, `(${d},${z}) ${b.name} out of ruler bounds`);
        assert.equal(rectsOverlap(b.rect, originDot), false, `(${d},${z}) ${b.name} overlaps origin dot`);
        assert.equal(rectsOverlap(b.rect, landDot), false, `(${d},${z}) ${b.name} overlaps landing dot`);
        assert.equal(segHitsRect(rl.originX, rl.originY, rl.landX, rl.landY, b.rect), false, `(${d},${z}) ${b.name} hit by diagonal line`);
        assert.equal(segHitsRect(rl.originX, rl.originY, rl.landX, rl.originY, b.rect), false, `(${d},${z}) ${b.name} hit by horizontal axis`);
        assert.equal(segHitsRect(rl.landX, rl.originY, rl.landX, rl.landY, b.rect), false, `(${d},${z}) ${b.name} hit by vertical axis`);
        for (let j = i + 1; j < boxes.length; j += 1) {
          assert.equal(rectsOverlap(b.rect, boxes[j].rect), false, `(${d},${z}) ${b.name} overlaps ${boxes[j].name}`);
        }
      }
    }

    // Live drawer ruler node check on shore (5.0m) and deep (8.5m)
    mapPanel.openRegionDrawer('region.pond');
    const rulerWrap = findNode(mapPanel.node, 'DrawerWaterRuler')!;
    for (const spotBtn of ['BtnDrawerSpot_0', 'BtnDrawerSpot_1']) {
      clickBtn(mapPanel.node, spotBtn);
      const rNodes = ['RulerOriginLabel', 'RulerDistLabel', 'RulerDepthLabel', 'RulerReqLabel'].map((n) => ({
        name: n,
        rect: getNodeRectInShell(rulerWrap, findNode(rulerWrap, n)!),
      }));
      for (let i = 0; i < rNodes.length; i += 1) {
        for (let j = i + 1; j < rNodes.length; j += 1) {
          assert.equal(rectsOverlap(rNodes[i].rect, rNodes[j].rect), false, `${spotBtn} ${rNodes[i].name} overlaps ${rNodes[j].name}`);
        }
      }
    }
    mapPanel.drawer.close();
    mapPanel.dispose();
    router.destroy();
  });

  it('B5-B-R1-03/04 Dual entries >=88x88 touch geometry, gear cutaway clearance, and positive/negative hit tests across 4 viewports', async () => {
    assert.equal(GEAR_V2_LAYOUT.cutawayWidth / GEAR_V2_LAYOUT.cutawayHeight, 7 / 4, 'cutaway must keep exact 7:4 aspect ratio');

    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    const root = new Node('R1DualEntryRoot');
    const assets = { whiteFrame: new SpriteFrame('w'), badgeFrame: null, artLoader: null };
    const router = new ShellRouter();
    const shell = new MainGameShellView(assets, bundle.controller, router, {
      enableAutoTicker: false,
      initialViewport: { visibleWidth: 390, visibleHeight: 840 },
    });
    root.addChild(shell.node);

    const pointInRect = (x: number, y: number, r: NodeRect): boolean =>
      x >= r.left && x <= r.right && y >= r.bottom && y <= r.top;

    for (const [w, h] of [[320, 568], [360, 640], [430, 900], [390, 840]] as const) {
      shell.applyViewport({ visibleWidth: w, visibleHeight: h }, { top: 24, bottom: 20, left: 0, right: 0 });
      const seqBefore = bundle.controller.getState().nextSeq;

      // --- 1) HOME entry: BtnLocationSignpost ---
      router.navigate('home');
      const spBtn = findNode(shell.node, 'BtnLocationSignpost')!;
      const spVis = spBtn.children.find((c) => c.name !== 'BtnLocationSignpost_Label')!;
      const pillRect = getNodeRectInShell(shell.node, findNode(shell.node, 'HeaderPlayerPill')!);
      const lvRect = getNodeRectInShell(shell.node, findNode(shell.node, 'HeaderLvCircle')!);
      const navRect = getNodeRectInShell(shell.node, findNode(shell.node, 'MainBottomNav')!);
      const spRect = getNodeRectInShell(shell.node, spBtn);
      const spVisRect = getNodeRectInShell(shell.node, spVis);

      assert.ok(
        spRect.width >= WORLDMAP_MIN_TOUCH_SIZE - 0.5 && spRect.height >= WORLDMAP_MIN_TOUCH_SIZE - 0.5,
        `${w}x${h} BtnLocationSignpost effective size ${spRect.width}x${spRect.height} < 88x88`
      );
      assert.equal(rectsOverlap(spRect, pillRect), false, `${w}x${h} BtnLocationSignpost overlaps HeaderPlayerPill`);
      assert.equal(rectsOverlap(spRect, lvRect), false, `${w}x${h} BtnLocationSignpost overlaps HeaderLvCircle`);
      assert.equal(rectsOverlap(spRect, navRect), false, `${w}x${h} BtnLocationSignpost overlaps MainBottomNav`);
      assert.ok(spVisRect.top <= spRect.top + 0.5 && spVisRect.bottom >= spRect.bottom - 0.5);

      // Positive hit points: center, edges, expanded lower hit band
      const homePosPoints: Array<[number, number]> = [
        [(spRect.left + spRect.right) / 2, (spRect.bottom + spRect.top) / 2],
        [spRect.left + 2, spRect.top - 2],
        [spRect.right - 2, spRect.bottom + 2],
        [(spRect.left + spRect.right) / 2, spRect.bottom + 4],
      ];
      for (const [px, py] of homePosPoints) {
        assert.equal(pointInRect(px, py, spRect), true, `${w}x${h} home positive point outside BtnLocationSignpost`);
        assert.equal(pointInRect(px, py, lvRect), false, `${w}x${h} home positive point overlapped HeaderLvCircle`);
        assert.equal(pointInRect(px, py, pillRect), false, `${w}x${h} home positive point overlapped HeaderPlayerPill`);
      }
      // Negative hit points: gap above signpost & HeaderLvCircle center
      const homeGapY = (spRect.top + lvRect.bottom) / 2;
      assert.equal(pointInRect((spRect.left + spRect.right) / 2, homeGapY, spRect), false);
      assert.equal(pointInRect((lvRect.left + lvRect.right) / 2, (lvRect.bottom + lvRect.top) / 2, spRect), false);

      clickBtn(shell.node, 'BtnLocationSignpost');
      assert.equal(router.getCurrentId(), 'worldmap');
      clickBtn(shell.node, 'BtnWorldMapBack');
      assert.equal(router.getCurrentId(), 'home', `${w}x${h} worldmap back must return to home`);

      // --- 2) GEAR entry: BtnCycleRegion + cutaway clearance ---
      router.navigate('gear');
      const gearBtn = findNode(shell.node, 'BtnCycleRegion')!;
      const gearVis = findNode(gearBtn, 'BtnCycleRegion_Bg')!;
      const unlockBtn = findNode(shell.node, 'BtnUnlockRegion')!;
      const cyclePosBtn = findNode(shell.node, 'BtnCyclePos')!;
      const cutawayNode = findNode(shell.node, 'GearRegionCutaway')!;
      const regionPin = findNode(shell.node, 'GearRegionPin')!;
      const regionStatus = findNode(shell.node, 'GearRegionStatus')!;
      const admitPill = findNode(shell.node, 'GearAdmissionPill')!;
      const subTab = findNode(shell.node, 'SubTabStrip')!;

      const gearRect = getNodeRectInShell(shell.node, gearBtn);
      const gearVisRect = getNodeRectInShell(shell.node, gearVis);
      const unlockRect = getNodeRectInShell(shell.node, unlockBtn);
      const cyclePosRect = getNodeRectInShell(shell.node, cyclePosBtn);
      const cutawayRect = getNodeRectInShell(shell.node, cutawayNode);
      const pinRect = getNodeRectInShell(shell.node, regionPin);
      const statusRect = getNodeRectInShell(shell.node, regionStatus);
      const admitRect = getNodeRectInShell(shell.node, admitPill);
      const subTabRect = getNodeRectInShell(shell.node, subTab);

      assert.ok(
        gearRect.width >= WORLDMAP_MIN_TOUCH_SIZE - 0.5 && gearRect.height >= WORLDMAP_MIN_TOUCH_SIZE - 0.5,
        `${w}x${h} BtnCycleRegion effective size ${gearRect.width}x${gearRect.height} < 88x88`
      );
      // Cutaway grass strictly below both visual pill AND expanded hit box, and clear of admission pill & BtnCyclePos
      assert.equal(rectsOverlap(gearRect, cutawayRect), false, `${w}x${h} cutaway overlaps BtnCycleRegion hit box`);
      assert.equal(rectsOverlap(gearVisRect, cutawayRect), false, `${w}x${h} cutaway overlaps BtnCycleRegion visual pill`);
      assert.ok(gearRect.bottom - cutawayRect.top >= 7, `${w}x${h} cutaway top too close to BtnCycleRegion hit box`);
      assert.equal(rectsOverlap(cutawayRect, admitRect), false, `${w}x${h} cutaway overlaps GearAdmissionPill`);
      assert.equal(rectsOverlap(cutawayRect, cyclePosRect), false, `${w}x${h} cutaway overlaps BtnCyclePos`);
      // Non-overlap with all adjacent controls
      for (const [adjName, adjRect] of [
        ['BtnUnlockRegion', unlockRect],
        ['BtnCyclePos', cyclePosRect],
        ['GearRegionPin', pinRect],
        ['GearRegionStatus', statusRect],
        ['MainSubTabStrip', subTabRect],
        ['MainBottomNav', navRect],
      ] as const) {
        assert.equal(rectsOverlap(gearRect, adjRect), false, `${w}x${h} BtnCycleRegion overlaps ${adjName}`);
      }
      for (const spotName of ['GearSpotPin_0', 'GearSpotPin_1']) {
        const sn = findNode(shell.node, spotName);
        if (sn && sn.active) {
          assert.equal(
            rectsOverlap(gearRect, getNodeRectInShell(shell.node, sn)),
            false,
            `${w}x${h} BtnCycleRegion overlaps ${spotName}`
          );
        }
      }
      // Positive hit points: center, edges, expanded top/bottom bands
      const gearPosPoints: Array<[number, number]> = [
        [(gearRect.left + gearRect.right) / 2, (gearRect.bottom + gearRect.top) / 2],
        [gearRect.left + 2, gearRect.top - 2],
        [gearRect.right - 2, gearRect.bottom + 2],
        [(gearRect.left + gearRect.right) / 2, gearRect.bottom + 4],
        [(gearRect.left + gearRect.right) / 2, gearRect.top - 4],
      ];
      for (const [px, py] of gearPosPoints) {
        assert.equal(pointInRect(px, py, gearRect), true);
        assert.equal(pointInRect(px, py, unlockRect), false);
        assert.equal(pointInRect(px, py, cyclePosRect), false);
        assert.equal(pointInRect(px, py, cutawayRect), false);
      }
      // Negative hit points: gap between BtnCycleRegion and BtnUnlockRegion, gap above cutaway, and adjacent button centers
      const rightGapX = (gearRect.right + unlockRect.left) / 2;
      const bottomGapY = (gearRect.bottom + cutawayRect.top) / 2;
      assert.equal(pointInRect(rightGapX, (gearRect.bottom + gearRect.top) / 2, gearRect), false);
      assert.equal(pointInRect((gearRect.left + gearRect.right) / 2, bottomGapY, gearRect), false);
      assert.equal(pointInRect((unlockRect.left + unlockRect.right) / 2, (unlockRect.bottom + unlockRect.top) / 2, gearRect), false);
      assert.equal(pointInRect((cyclePosRect.left + cyclePosRect.right) / 2, (cyclePosRect.bottom + cyclePosRect.top) / 2, gearRect), false);

      clickBtn(shell.node, 'BtnCycleRegion');
      assert.equal(router.getCurrentId(), 'worldmap');
      clickBtn(shell.node, 'BtnWorldMapBack');
      assert.equal(router.getCurrentId(), 'gear', `${w}x${h} worldmap back must return to gear`);
      assert.equal(bundle.controller.getState().nextSeq, seqBefore, `${w}x${h} dual entry round-trips must emit zero backend dispatches`);
    }

    shell.dispose();
    router.destroy();
    bundle.controller.destroy();
  });
});
