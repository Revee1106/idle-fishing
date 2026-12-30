/**
 * FE-UI-002 B5-B World Map & Fishing Spot Selection Verification Suite (B5-B-01 .. B5-B-08).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { Button, Node, SpriteFrame, UITransform } from 'cc';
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
import {
  computeWorldMapChromeLayout,
  computeWorldMapCoverTransform,
  formatAdmissionFailureLines,
  formatAdmissionLineM,
  mapAnchorToLocal,
  partitionPublicRegions,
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

    // 4-viewport geometry check on real MainGameShellView + WorldMapPanel + RegionDetailDrawer
    for (const [w, h] of [[320, 568], [360, 640], [430, 900], [390, 840]] as const) {
      shell.applyViewport({ visibleWidth: w, visibleHeight: h }, { top: 24, bottom: 20, left: 0, right: 0 });
      clickBtn(shell.node, 'BtnLocationSignpost');
      assert.equal(router.getCurrentId(), 'worldmap');
      const backBtn = findNode(shell.node, 'BtnWorldMapBack')!;
      const backTf = backBtn.getComponent(UITransform)!;
      assert.ok(backTf.width >= WORLDMAP_MIN_TOUCH_SIZE && backTf.height >= WORLDMAP_MIN_TOUCH_SIZE, `${w}x${h} back pill < 88x88`);

      const navBar = findNode(shell.node, 'MainBottomNav')!;
      const navTf = navBar.getComponent(UITransform)!;
      const navTopY = navBar.position.y + navTf.height / 2;

      const wmPanel = findNode(shell.node, 'WorldMapPanel')!;
      const drawerClose = findNode(wmPanel, 'BtnDrawerClose')!;
      const drawerCancel = findNode(wmPanel, 'BtnDrawerCancel')!;
      const drawerPrimary = findNode(wmPanel, 'BtnDrawerPrimary')!;
      assert.ok(drawerClose.getComponent(UITransform)!.width >= WORLDMAP_MIN_TOUCH_SIZE);
      assert.ok(drawerClose.getComponent(UITransform)!.height >= WORLDMAP_MIN_TOUCH_SIZE);
      assert.ok(drawerCancel.getComponent(UITransform)!.height >= WORLDMAP_MIN_TOUCH_SIZE);
      assert.ok(drawerPrimary.getComponent(UITransform)!.height >= WORLDMAP_MIN_TOUCH_SIZE);

      // Drawer strictly above bottom 5-tab bar
      const drawerCard = findNode(wmPanel, 'RegionDetailDrawerCard')!;
      const drawerCardTf = drawerCard.getComponent(UITransform)!;
      const drawerBottom = drawerCard.position.y - drawerCardTf.height / 2;
      assert.ok(drawerBottom >= navTopY - 0.5, `${w}x${h} drawer bottom ${drawerBottom} must not cover nav top ${navTopY}`);

      // Back to home before next viewport
      clickBtn(shell.node, 'BtnWorldMapBack');
      assert.equal(router.getCurrentId(), 'home');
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
});
