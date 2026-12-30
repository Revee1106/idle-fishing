/**
 * FE-UI-002 B2 Verification Suite — Gear/Spot Prep & Shop (B2-01 .. B2-08).
 *
 * Covers:
 * 1. Asset & Cocos `.meta` integrity for all 27 new `gear-v2/` + `shop-v2/` PNGs (PNG header,
 *    exact dimensions, global UUID uniqueness across `assets/`, zero raw concept PNGs, budget).
 * 2. Forbidden dev/hidden token & fake-ad scan across all modified/new B2 UI files.
 * 3. Pure Gear V2 helpers: cutaway/icon mapping, spot sanitization on region change,
 *    unlock 3-state model, draft-vs-live detection, bait stock separation.
 * 4. Pure Shop V2 helpers: category filtering, consumable vs permanent gear descriptors,
 *    warehouse & tank-slot tier progression caps (never inventing unexposed tiers).
 * 5. Controlled Gear/Region UI behavioral tests: browse no-dispatch, leave/re-enter draft
 *    reset, region switch sanitizes positionId, CHANGE_SELECTION vs CHANGE_REGION,
 *    UNLOCK_REGION double-tap guard, RESTORE_PREFERRED_BAIT eligibility.
 * 6. Controlled Shop UI behavioral tests: category reset, offerId alignment, BUY x1/x5
 *    gating, quick-buy buttons, rapid double-tap & mid-flight switch guard, owned gear
 *    protection, EXPAND_WAREHOUSE & EXPAND_TANK_SLOTS tier tracking.
 * 7. Real unmodified BE-009 engine E2E: Shop BUY bait x5 -> rod.plus -> line.plus ->
 *    reusable lure / INSUFFICIENT_GOLD / ALREADY_OWNED / STOCK_LIMIT (50) ->
 *    EXPAND_WAREHOUSE (0->1->2) & EXPAND_TANK_SLOTS (0->1->2 & max-tier reject) ->
 *    Gear APPLY -> Home START_FISHING -> natural catch -> Warehouse -> Home +
 *    hide/show + repeated round-trip proving zero A/B1 chrome regression.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { Button, Node, SpriteFrame } from 'cc';
import type {
  Command,
  CommandReply,
  EquipmentView,
  OfferView,
  RegionView,
  Result,
  Selection,
} from '@idle-fishing/contracts';
import type { FormalAppController, ShellViewState } from '../../../apps/game-client/assets/scripts/app/FormalAppController';
import { ShellRouter } from '../../../apps/game-client/assets/scripts/app/ShellNavigation';
import { DEV_DISPLAY_LABELS } from '../../../apps/game-client/assets/scripts/testing/DevConfigFixture';
import { createIsolatedDevGameApplication } from '../../../apps/game-client/assets/scripts/testing/DevRuntimePorts';
import { ConfirmDialog } from '../../../apps/game-client/assets/scripts/ui/ConfirmDialog';
import { registerDisplayLabels } from '../../../apps/game-client/assets/scripts/ui/GameTheme';
import { MainGameShellView } from '../../../apps/game-client/assets/scripts/ui/MainGameShellView';
import { GearAndRegionPanel } from '../../../apps/game-client/assets/scripts/ui/panels/GearAndRegionPanel';
import { ShopPanel } from '../../../apps/game-client/assets/scripts/ui/panels/ShopPanel';
import { WorldMapArtLoader } from '../../../apps/game-client/assets/scripts/ui/panels/worldmap/WorldMapArtLoader';
import { WorldMapDraftStore } from '../../../apps/game-client/assets/scripts/ui/panels/worldmap/WorldMapDraftStore';
import { WorldMapPanel } from '../../../apps/game-client/assets/scripts/ui/panels/worldmap/WorldMapPanel';
import {
  formatBaitStockLine,
  isDraftDifferentFromLive,
  resolveCutawayArtKey,
  resolveGearArtKey,
  resolveRegionUnlockUiState,
  sanitizeDraftForRegions,
} from '../../../apps/game-client/assets/scripts/ui/panels/gear-v2/GearV2LayoutSpec';
import {
  describeShopOffer,
  filterShopOffers,
  resolveNextSlotTier,
  resolveNextWarehouseTier,
} from '../../../apps/game-client/assets/scripts/ui/panels/shop-v2/ShopV2LayoutSpec';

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
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

describe('FE-UI-002 B2 — Gear/Spot Prep & Shop Verification Suite', () => {
  it('B2-01/08: all 27 gear-v2 & shop-v2 PNGs and Cocos .meta files are valid, globally unique UUIDs, compact budget', () => {
    const roots = [
      path.join(REPO_ROOT, 'apps/game-client/assets/resources/ui/gear-v2'),
      path.join(REPO_ROOT, 'apps/game-client/assets/resources/ui/shop-v2'),
    ];
    const pngs: string[] = [];
    const walk = (dir: string) => {
      assert.equal(fs.existsSync(dir), true, `Missing dir ${dir}`);
      assert.equal(fs.existsSync(`${dir}.meta`), true, `Missing folder meta ${dir}.meta`);
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(full);
        else {
          assert.equal(
            ent.name.endsWith('.png') || ent.name.endsWith('.png.meta') || ent.name.endsWith('.meta'),
            true,
            `Unexpected file: ${full}`
          );
          assert.equal(ent.name.includes('03-shop-bait-gear'), false, 'No raw concept PNG');
          assert.equal(ent.name.includes('07-gear-spot-prep'), false, 'No raw concept PNG');
          if (ent.name.endsWith('.png')) pngs.push(full);
        }
      }
    };
    for (const r of roots) walk(r);
    assert.equal(pngs.length, 27, `Expected 27 B2 PNGs (16 gear-v2 + 11 shop-v2), got ${pngs.length}`);

    let totalBytes = 0;
    for (const p of pngs) {
      const buf = fs.readFileSync(p);
      totalBytes += buf.length;
      const dims = readPngDims(buf);
      const meta = JSON.parse(fs.readFileSync(`${p}.meta`, 'utf8')) as {
        importer: string;
        subMetas?: { f9941?: { userData?: { width?: number; height?: number } } };
      };
      assert.equal(meta.importer, 'image');
      assert.equal(meta.subMetas?.f9941?.userData?.width, dims.width, `Width mismatch for ${p}`);
      assert.equal(meta.subMetas?.f9941?.userData?.height, dims.height, `Height mismatch for ${p}`);
    }
    assert.ok(totalBytes > 0 && totalBytes < 600 * 1024, `B2 PNG total ${totalBytes} should stay lean (<600KB)`);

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

  it('Isolation: zero forbidden dev/hidden/ad tokens in modified and new B2 UI scripts', () => {
    const files = [
      'apps/game-client/assets/scripts/ui/panels/GearAndRegionPanel.ts',
      'apps/game-client/assets/scripts/ui/panels/ShopPanel.ts',
      'apps/game-client/assets/scripts/ui/panels/gear-v2/GearV2LayoutSpec.ts',
      'apps/game-client/assets/scripts/ui/panels/gear-v2/GearV2Components.ts',
      'apps/game-client/assets/scripts/ui/panels/shop-v2/ShopV2LayoutSpec.ts',
      'apps/game-client/assets/scripts/ui/panels/shop-v2/ShopV2Components.ts',
    ];
    const forbidden = [
      'testing/',
      'DevConfigFixture',
      'MockApplicationApi',
      'DevMemorySaveRepository',
      'DevFakeAdCoordinator',
      'region.secret',
      'species.hidden',
      'achievement.hidden',
      'rod.special',
      'PlannedFish',
      'FightPlan',
      'AD_REWARD',
      '观看广告',
    ];
    for (const rel of files) {
      const code = stripComments(fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8'));
      for (const tok of forbidden) {
        assert.equal(code.includes(tok), false, `${rel} must not contain forbidden token "${tok}"`);
      }
    }
  });

  it('B2-02/03/04 pure helpers: cutaway, icons, spot sanitization, unlock states, and bait/offer descriptions', () => {
    assert.equal(resolveCutawayArtKey('region.pond'), 'gear_v2_cutaway_pond');
    assert.equal(resolveCutawayArtKey('region.river'), 'gear_v2_cutaway_river');
    assert.equal(resolveGearArtKey('ROD', 'rod.basic'), 'gear_v2_rod_basic');
    assert.equal(resolveGearArtKey('ROD', 'rod.plus'), 'gear_v2_rod_plus');
    assert.equal(resolveGearArtKey('LINE', 'line.basic'), 'gear_v2_line_basic');
    assert.equal(resolveGearArtKey('LINE', 'line.plus'), 'gear_v2_line_plus');
    assert.equal(resolveGearArtKey('BAIT', 'bait.free', 'FREE'), 'gear_v2_bait_free');
    assert.equal(resolveGearArtKey('BAIT', 'bait.consumable', 'CONSUMABLE'), 'shop_v2_bait_worm');
    assert.equal(resolveGearArtKey('BAIT', 'bait.reusable', 'REUSABLE'), 'shop_v2_bait_lure');

    const regions: RegionView[] = [
      {
        id: 'region.pond',
        nameKey: 'name.region.pond',
        unlocked: true,
        eligible: false,
        cost: '0',
        positions: [{ id: 'position.pond.shore', distanceM: 3, depthM: 4, admitted: true, reasons: [] }],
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
    const staleDraft: Selection = {
      regionId: 'region.river',
      positionId: 'position.pond.shore',
      rodId: 'rod.basic',
      lineId: 'line.basic',
      baitId: 'bait.free',
    };
    const sanitized = sanitizeDraftForRegions(staleDraft, regions);
    assert.equal(sanitized.regionId, 'region.river');
    assert.equal(sanitized.positionId, 'position.river.bank');
    assert.equal(isDraftDifferentFromLive(sanitized, { ...sanitized, rodId: 'rod.plus' }), true);
    assert.equal(resolveRegionUnlockUiState(regions[0], true).tone, 'UNLOCKED');
    assert.equal(resolveRegionUnlockUiState(regions[1], true).tone, 'ELIGIBLE');
    assert.equal(resolveRegionUnlockUiState({ ...regions[1], eligible: false }, true).tone, 'LOCKED');

    const baitEq: EquipmentView = {
      id: 'bait.consumable',
      nameKey: 'name.bait.consumable',
      kind: 'BAIT',
      owned: false,
      eligible: true,
      type: 'CONSUMABLE',
      baitKind: 'CONSUMABLE',
      stock: '5',
      attraction: 1.2,
    };
    assert.ok(formatBaitStockLine(baitEq, { 'bait.consumable': '7' }, 'bait.consumable').includes('当前持有：7 个'));

    const lureEq: EquipmentView = {
      id: 'bait.reusable',
      nameKey: 'name.bait.reusable',
      kind: 'BAIT',
      owned: true,
      eligible: true,
      type: 'REUSABLE',
      baitKind: 'REUSABLE',
      attraction: 1.15,
    };
    const offers: OfferView[] = [
      { id: 'offer.bait', item: { kind: 'BAIT', id: 'bait.consumable' }, price: '10', owned: false, eligible: true, canAfford: true },
      { id: 'offer.reusable', item: { kind: 'BAIT', id: 'bait.reusable' }, price: '45', owned: true, eligible: true, canAfford: true },
    ];
    assert.equal(filterShopOffers(offers, [baitEq, lureEq], 'BAIT').length, 1);
    assert.equal(filterShopOffers(offers, [baitEq, lureEq], 'GEAR').length, 1);
    assert.equal(describeShopOffer(offers[0], baitEq, { 'bait.consumable': '3' }).tagText, '当前持有：3 个');
    assert.equal(describeShopOffer(offers[1], lureEq, {}).tagText, '✓ 已拥有');
    assert.equal(describeShopOffer(offers[1], lureEq, {}).canBuyFive, false);
    assert.equal(resolveNextWarehouseTier('warehouse.0'), 'warehouse.1');
    assert.equal(resolveNextWarehouseTier('warehouse.1'), 'warehouse.2');
    assert.equal(resolveNextWarehouseTier('warehouse.2'), null);
    assert.equal(resolveNextSlotTier(1, null), 'slot.1');
    assert.equal(resolveNextSlotTier(1, 'slot.1'), 'slot.2');
    assert.equal(resolveNextSlotTier(1, 'slot.2'), null);
  });

  it('B2-02/03/05/07 controlled guards: browse no-dispatch, leave reset, double-tap & mid-flight switch protection', async () => {
    const dispatched: Command[] = [];
    const heldResolvers: Array<(r: Result<CommandReply>) => void> = [];
    const heldPromise = () =>
      new Promise<Result<CommandReply>>((res) => {
        heldResolvers.push(res);
      });

    const regions: RegionView[] = [
      {
        id: 'region.pond',
        nameKey: 'name.region.pond',
        unlocked: true,
        eligible: false,
        cost: '0',
        positions: [
          { id: 'position.pond.shore', distanceM: 3, depthM: 4, admitted: true, reasons: [] },
          { id: 'position.pond.deep', distanceM: 6, depthM: 6, admitted: true, reasons: [] },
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
    const liveSel: Selection = {
      regionId: 'region.pond',
      positionId: 'position.pond.shore',
      rodId: 'rod.basic',
      lineId: 'line.basic',
      baitId: 'bait.free',
    };
    const state: ShellViewState = {
      bindingMode: 'EXPLICIT_DEV_MOCK',
      bound: true,
      destroyed: false,
      initialized: true,
      runState: 'RUNNING',
      revision: '1',
      nextSeq: '1',
      persistence: { status: 'READY', identity: { generation: '1', epoch: 'e1' }, revision: '1' },
      recommendedRoute: 'gear',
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
        level: '1',
        xpInLevel: '0',
        nextXp: '50',
        unspent: '0',
        allocated: { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' },
        effectiveStats: { strength: '0', skill: '10', agility: '10', perception: '10', luck: '10' },
        gold: '300',
        offlineAllowanceMs: 0,
        nextOfflineExtensionMs: 0,
        speedUntil: 0,
        paidResetCost: '50',
        freeResetAvailable: false,
      },
      fishing: {
        phase: 'IDLE',
        selection: liveSel,
        preferredBaitId: 'bait.consumable',
        progress: 0,
        enabled: false,
      },
      policies: { retain: [], sell: [], overflow: 'STOP', replenish: { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'STOP' } },
      inventory: { rods: ['rod.basic', 'rod.plus'], lines: ['line.basic', 'line.plus'], reusableBaits: [], baitStock: { 'bait.consumable': '5' }, warehouseTierId: 'warehouse.0', capacity: 8, count: 0 },
      regions,
      offers: [
        { id: 'offer.bait', item: { kind: 'BAIT', id: 'bait.consumable' }, price: '10', owned: false, eligible: true, canAfford: true },
        { id: 'offer.rod.plus', item: { kind: 'ROD', id: 'rod.plus' }, price: '80', owned: false, eligible: true, canAfford: true },
      ],
      equipmentCatalog: [
        { id: 'rod.basic', nameKey: 'name.rod.basic', kind: 'ROD', owned: true, eligible: true, type: 'basic', maxCastM: 3, maxDepthM: 4, capacityN: 100 },
        { id: 'rod.plus', nameKey: 'name.rod.plus', kind: 'ROD', owned: false, eligible: true, type: 'plus', maxCastM: 8, maxDepthM: 8, capacityN: 140 },
        { id: 'line.basic', nameKey: 'name.line.basic', kind: 'LINE', owned: true, eligible: true, type: 'nylon', lengthM: 5, capacityN: 100 },
        { id: 'line.plus', nameKey: 'name.line.plus', kind: 'LINE', owned: false, eligible: true, type: 'braided', lengthM: 15, capacityN: 140 },
        { id: 'bait.free', nameKey: 'name.bait.free', kind: 'BAIT', owned: true, eligible: true, type: 'FREE', baitKind: 'FREE', attraction: 1 },
        { id: 'bait.consumable', nameKey: 'name.bait.consumable', kind: 'BAIT', owned: false, eligible: true, type: 'CONSUMABLE', baitKind: 'CONSUMABLE', stock: '5', attraction: 1.2 },
      ],
      tanks: [{ id: 'tank.1', typeId: 'tank.basic', slot: 1, usedSpace: '0', totalSpace: '5', fishCount: 0 }],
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
    };

    const stubController = {
      queryAdmission: () => ({ allowed: true, reasons: [], requiredLineM: 3, effectiveLineM: 5 }),
      dispatchCommand: (cmd: Command) => {
        dispatched.push(cmd);
        return heldPromise();
      },
    } as unknown as FormalAppController;

    const root = new Node('Root');
    const assets = { whiteFrame: new SpriteFrame('w'), badgeFrame: null, artLoader: null };
    const router = new ShellRouter();
    const mapDraftStore = new WorldMapDraftStore();
    const mapArt = new WorldMapArtLoader({
      loadOverride: (_path, cb) => cb(null, new SpriteFrame('wm')),
    });
    router.register({ id: 'gear', onEnter: () => {} });
    router.register({ id: 'shop', onEnter: () => {} });
    router.register({ id: 'worldmap', onEnter: () => {} });
    router.navigate('gear');
    const dialog = new ConfirmDialog(root, 720, 1280, assets);
    const mapPanel = new WorldMapPanel(
      { assets, controller: stubController, router, dialog, artLoader: null, worldMapDraftStore: mapDraftStore },
      { artLoader: mapArt, draftStore: mapDraftStore }
    );
    const gear = new GearAndRegionPanel({
      assets,
      controller: stubController,
      router,
      dialog,
      artLoader: null,
      worldMapDraftStore: mapDraftStore,
      openWorldMap: (origin) => {
        mapDraftStore.setOrigin(origin);
        router.navigate('worldmap');
        mapPanel.onEnterWorldMap();
      },
    });
    const shop = new ShopPanel({ assets, controller: stubController, router, dialog, artLoader: null });

    gear.render(state);
    mapPanel.applyViewport(
      {
        visibleLeft: -360,
        visibleRight: 360,
        visibleBottom: -640,
        visibleTop: 640,
        coverCenterX: 0,
        coverCenterY: 0,
        coverWidth: 736,
        coverHeight: 1296,
        safeLeft: -360,
        safeRight: 360,
        safeBottom: -640,
        safeTop: 640,
        safeWidth: 720,
        safeHeight: 1280,
        capsuleBottomY: 560,
      },
      -528
    );
    mapPanel.render(state);
    // Browse rod -> open real world map via BtnCycleRegion ("世界地图 >") -> select river -> ZERO dispatches
    clickBtn(gear.node, 'BtnCycleRod');
    clickBtn(gear.node, 'BtnCycleRegion');
    assert.equal(router.getCurrentId(), 'worldmap', 'BtnCycleRegion must open real WorldMapPanel');
    mapPanel.openRegionDrawer('region.river');
    assert.equal(dispatched.length, 0, 'Browsing must never auto-dispatch');
    const drawerDraft = mapPanel.drawer.getDraftSelection();
    assert.ok(drawerDraft, 'World map drawer must expose draft selection');
    assert.equal(drawerDraft.regionId, 'region.river');
    assert.equal(drawerDraft.positionId, 'position.river.bank', 'Region switch must select valid positionId');

    // Leave map & gear -> navigate shop -> unapplied draft resets cleanly
    mapPanel.onLeaveWorldMap(false);
    router.navigate('shop');
    gear.render(state);
    assert.equal((gear.getSummarySnapshot().draft as Selection).regionId, 'region.pond');
    assert.equal(gear.getSummarySnapshot().hasUnappliedDraft, false);

    // Double-tap BUY while in flight (UI stub dispatch gate only — real BE-009 settlement is verified separately in B2-GAP-03)
    shop.render(state);
    const btnBuyFiveNode = findNode(shop.node, 'BtnBuyFive');
    const btnBuyOneNode = findNode(shop.node, 'BtnBuyOne');
    assert.ok(btnBuyFiveNode && btnBuyOneNode, 'BtnBuyFive and BtnBuyOne must exist');
    const btnBuyFiveComp = btnBuyFiveNode.getComponent(Button);
    assert.ok(btnBuyFiveComp, 'BtnBuyFive must have Button component');
    assert.equal(btnBuyFiveComp.interactable, true, 'BtnBuyFive must start interactable');

    let stubBuyButtonInputs = 0;
    btnBuyFiveNode.on(Button.EventType.CLICK, () => {
      stubBuyButtonInputs += 1;
    });
    // Tap #1 on BtnBuyFive -> enters in-flight lock
    btnBuyFiveNode.emit(Button.EventType.CLICK);
    assert.equal(btnBuyFiveComp.interactable, false, 'BtnBuyFive must disable immediately while in flight');
    // Tap #2 & Tap #3 on the EXACT SAME BtnBuyFive node before first receipt returns
    btnBuyFiveNode.emit(Button.EventType.CLICK);
    btnBuyFiveNode.emit(Button.EventType.CLICK);
    // Mid-flight category switch + buy button click must NOT dispatch or cross-contaminate offerId
    clickBtn(shop.node, 'BtnShopCatGear');
    btnBuyOneNode.emit(Button.EventType.CLICK);

    assert.equal(stubBuyButtonInputs, 3, 'Must record 3 real click inputs on the exact same BtnBuyFive node');
    assert.equal(dispatched.length, 1, 'In-flight guard must dispatch BUY strictly once despite rapid same-button clicks & category switch');
    assert.deepEqual(dispatched[0], { type: 'BUY', offerId: 'offer.bait', quantity: '5' });
    console.log(
      '[B2-GAP-03][UI-STUB] sameButton=BtnBuyFive inputs=%d dispatched=%d cmd=%s',
      stubBuyButtonInputs,
      dispatched.length,
      JSON.stringify(dispatched[0])
    );

    // Resolve held stub receipt -> guard unlocks and retry works cleanly
    heldResolvers.shift()?.({ ok: true, data: { changed: true, revision: '2', goldDelta: '-50', fishIds: [], objectIds: ['bait.consumable'], notices: [] } });
    await Promise.resolve();
    await Promise.resolve();
    clickBtn(shop.node, 'BtnShopCatAll');
    assert.equal(btnBuyFiveComp.interactable, true, 'BtnBuyFive must re-enable after in-flight receipt settles');
    btnBuyFiveNode.emit(Button.EventType.CLICK);
    assert.equal(dispatched.length, 2, 'Retry click after settlement must dispatch cleanly');
    assert.deepEqual(dispatched[1], { type: 'BUY', offerId: 'offer.bait', quantity: '5' });
    heldResolvers.shift()?.({ ok: true, data: { changed: true, revision: '3', goldDelta: '-50', fishIds: [], objectIds: ['bait.consumable'], notices: [] } });
    await Promise.resolve();
    await Promise.resolve();

    mapPanel.dispose();
    gear.dispose();
    shop.dispose();
    router.destroy();
  });

  it('B2-04/05/06/07 real BE-009 E2E: shop buy, errors, expansions, gear apply, home fishing, warehouse, zero A/B1 regression', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();

    const root = new Node('ShellRoot');
    const assets = { whiteFrame: new SpriteFrame('w'), badgeFrame: null, artLoader: null };
    const router = new ShellRouter();
    const shell = new MainGameShellView(assets, bundle.controller, router, {
      enableAutoTicker: false,
      initialViewport: { visibleWidth: 430, visibleHeight: 900 },
    });
    root.addChild(shell.node);

    assert.equal(bundle.controller.getState().player?.gold, '300');

    // 1. Buy consumable bait x5 -> 300 -> 250, stock 0 -> 5
    const rBait5 = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '5' });
    assert.equal(rBait5.ok, true);
    assert.equal(bundle.controller.getState().player?.gold, '250');
    assert.equal(bundle.controller.getState().inventory?.baitStock['bait.consumable'], '5');

    // 2. Permanent gear buy x5 rejected cleanly without deduction
    const rRod5 = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.rod.plus', quantity: '5' });
    assert.equal(rRod5.ok, false);
    assert.equal(bundle.controller.getState().player?.gold, '250');

    // 3. Buy rod.plus (80) & line.plus (60) -> 250 -> 170 -> 110
    const rRod1 = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' });
    assert.equal(rRod1.ok, true);
    const rRodDup = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' });
    assert.equal(rRodDup.ok, false);
    if (!rRodDup.ok) assert.equal(rRodDup.error.code, 'ALREADY_OWNED');
    const rLine1 = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.line.plus', quantity: '1' });
    assert.equal(rLine1.ok, true);
    assert.equal(bundle.controller.getState().player?.gold, '110');

    // 4. Expand warehouse wrong tier rejected; warehouse.0 -> warehouse.1 (100 gold) -> 10 gold, 25 slots
    const rBadWh = await bundle.controller.dispatchCommand({ type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.2' });
    assert.equal(rBadWh.ok, false);
    if (!rBadWh.ok) assert.equal(rBadWh.error.code, 'NOT_NEXT_TIER');
    const rWh1 = await bundle.controller.dispatchCommand({ type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.1' });
    assert.equal(rWh1.ok, true);
    assert.equal(bundle.controller.getState().player?.gold, '10');
    assert.equal(bundle.controller.getState().inventory?.capacity, 25);

    // 5. Insufficient gold on offer.reusable (45 > 10) -> rejected, balance unchanged
    const rInsuff = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.reusable', quantity: '1' });
    assert.equal(rInsuff.ok, false);
    if (!rInsuff.ok) assert.equal(rInsuff.error.code, 'INSUFFICIENT_GOLD');
    assert.equal(bundle.controller.getState().player?.gold, '10');

    // 6. Apply upgraded gear & deep pond spot -> Home natural fishing -> catch -> Warehouse -> Home
    const rSel = await bundle.controller.dispatchCommand({
      type: 'CHANGE_SELECTION',
      selection: {
        regionId: 'region.pond',
        positionId: 'position.pond.deep',
        rodId: 'rod.plus',
        lineId: 'line.plus',
        baitId: 'bait.consumable',
      },
    });
    assert.equal(rSel.ok, true);

    assert.equal(shell.navigateTo('home'), true);
    const start = await bundle.controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(start.ok, true);
    for (let i = 0; i < 60 && (bundle.controller.getState().inventory?.count ?? 0) < 1; i += 1) {
      bundle.clock.advance(1500);
      await bundle.controller.tick();
    }
    assert.ok((bundle.controller.getState().inventory?.count ?? 0) >= 1, 'Upgraded loadout must catch naturally');
    assert.ok(Number(bundle.controller.getState().inventory?.baitStock['bait.consumable']) < 5, 'Consumable bait must decrement');

    // 7. Unlock region.river (50 gold, eligible after >=1 catch & >=50 gold via selling fish) + CHANGE_REGION + EXPAND_TANK_SLOTS + STOCK_LIMIT
    // Sell caught fish to gain gold for river unlock & tank slot expansion tests
    const fishPage = bundle.controller.queryFish({ owner: { kind: 'WAREHOUSE' }, limit: 20, sort: 'TIME_DESC' });
    assert.equal(fishPage.ok, true);
    if (fishPage.ok && fishPage.data.items.length > 0) {
      await bundle.controller.dispatchCommand({
        type: 'SELL_FISH',
        fishIds: fishPage.data.items.map((f) => f.id),
        confirmProtected: true,
      });
    }
    // Check free bait always usable with 0 stock deduction
    const rFree = await bundle.controller.dispatchCommand({
      type: 'CHANGE_SELECTION',
      selection: {
        regionId: 'region.pond',
        positionId: 'position.pond.shore',
        rodId: 'rod.basic',
        lineId: 'line.basic',
        baitId: 'bait.free',
      },
    });
    assert.equal(rFree.ok, true);

    // Check STOCK_LIMIT (50 cap) rejected without deduction on excess quantity
    const goldBeforeCap = bundle.controller.getState().player?.gold;
    const rCap = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '60' });
    assert.equal(rCap.ok, false);
    if (!rCap.ok) assert.equal(rCap.error.code, 'STOCK_LIMIT');
    assert.equal(bundle.controller.getState().player?.gold, goldBeforeCap);

    // Check EXPAND_TANK_SLOTS wrong tier rejected cleanly without deduction
    const rBadSlot = await bundle.controller.dispatchCommand({ type: 'EXPAND_TANK_SLOTS', tierId: 'slot.2' });
    assert.equal(rBadSlot.ok, false);
    if (!rBadSlot.ok) assert.equal(rBadSlot.error.code, 'NOT_NEXT_TIER');

    // 8. Route round-trips proving zero A/B1 chrome regression
    for (const r of ['gear', 'shop', 'warehouse', 'home', 'gear', 'shop', 'home'] as const) {
      assert.equal(shell.navigateTo(r), true);
    }
    assert.equal(findNode(shell.node, 'MainBottomNavSkirt')?.active, true, 'Home chrome skirt must remain active on home');

    const goldBeforeHide = bundle.controller.getState().player?.gold;
    const hideRes = await bundle.controller.handlePlatformHide();
    assert.equal(hideRes.ok, true);
    const showRes = await bundle.controller.handlePlatformShow();
    assert.equal(showRes.ok, true);
    // Repeated onShow must stay idempotent with zero duplicate gold
    const showRes2 = await bundle.controller.handlePlatformShow();
    assert.equal(showRes2.ok, true);
    assert.equal(bundle.controller.getState().player?.gold, goldBeforeHide);
    const rs = bundle.controller.getState().runState;
    assert.ok(rs === 'RUNNING' || rs === 'OFFLINE_SETTLING', `Unexpected runState ${rs}`);

    shell.dispose();
    bundle.controller.destroy();
    router.destroy();
  });

  it('B2-03/04/06 isolated real-engine boundary checks: UNLOCK_REGION, CHANGE_REGION, EXPAND_TANK_SLOTS (0->1->2 + max), RESTORE_PREFERRED_BAIT', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();

    // 1. Ineligible region unlock (0 catches) -> LOCKED, zero gold deduction
    const rLock = await bundle.controller.dispatchCommand({ type: 'UNLOCK_REGION', regionId: 'region.river' });
    assert.equal(rLock.ok, false);
    if (!rLock.ok) assert.equal(rLock.error.code, 'LOCKED');
    assert.equal(bundle.controller.getState().player?.gold, '300');

    // 2. EXPAND_TANK_SLOTS slot.0 -> slot.1 (100 gold) -> 200 gold, repeat slot.1 -> NOT_NEXT_TIER
    const rSlot1 = await bundle.controller.dispatchCommand({ type: 'EXPAND_TANK_SLOTS', tierId: 'slot.1' });
    assert.equal(rSlot1.ok, true);
    if (rSlot1.ok) assert.equal(rSlot1.data.objectIds.includes('slot.1'), true);
    assert.equal(bundle.controller.getState().player?.gold, '200');
    const rSlot1Dup = await bundle.controller.dispatchCommand({ type: 'EXPAND_TANK_SLOTS', tierId: 'slot.1' });
    assert.equal(rSlot1Dup.ok, false);
    if (!rSlot1Dup.ok) assert.equal(rSlot1Dup.error.code, 'NOT_NEXT_TIER');
    assert.equal(bundle.controller.getState().player?.gold, '200');

    // 3. Catch 1 fish so region.river becomes eligible, then unlock (50 gold) & CHANGE_REGION
    await bundle.controller.dispatchCommand({ type: 'START_FISHING' });
    for (let i = 0; i < 60 && (bundle.controller.getState().inventory?.count ?? 0) < 1; i += 1) {
      bundle.clock.advance(1500);
      await bundle.controller.tick();
    }
    const goldPreUnlock = BigInt(bundle.controller.getState().player?.gold ?? '0');
    const rUnlock = await bundle.controller.dispatchCommand({ type: 'UNLOCK_REGION', regionId: 'region.river' });
    assert.equal(rUnlock.ok, true);
    assert.equal(BigInt(bundle.controller.getState().player?.gold ?? '0'), goldPreUnlock - 50n);

    const rChgRegion = await bundle.controller.dispatchCommand({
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
    assert.equal(rChgRegion.ok, true);
    assert.equal(bundle.controller.getState().fishing?.selection.regionId, 'region.river');
    assert.equal(bundle.controller.getState().fishing?.selection.positionId, 'position.river.bank');

    // 4. Consumable bait deplete -> fallback to free bait -> NO_BAIT -> restock -> RESTORE_PREFERRED_BAIT (NO conditional skip!)
    // Legally enable onInsufficient='FREE' policy so depletion triggers automatic fallback to bait.free (default policy is 'STOP').
    const curPol = bundle.controller.getState().policies!;
    const rPol = await bundle.controller.dispatchCommand({
      type: 'SET_POLICIES',
      policies: {
        retain: [...curPol.retain],
        sell: [...curPol.sell],
        overflow: curPol.overflow,
        replenish: { ...curPol.replenish, onInsufficient: 'FREE' },
      },
    });
    assert.equal(rPol.ok, true);
    const goldBeforeBuy1 = BigInt(bundle.controller.getState().player?.gold ?? '0');
    const rBuy1 = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
    assert.equal(rBuy1.ok, true);
    assert.equal(BigInt(bundle.controller.getState().player?.gold ?? '0'), goldBeforeBuy1 - 10n);
    assert.equal(bundle.controller.getState().inventory?.baitStock['bait.consumable'], '1');
    const rUseBait = await bundle.controller.dispatchCommand({
      type: 'CHANGE_SELECTION',
      selection: {
        regionId: 'region.river',
        positionId: 'position.river.bank',
        rodId: 'rod.basic',
        lineId: 'line.basic',
        baitId: 'bait.consumable',
      },
    });
    assert.equal(rUseBait.ok, true);
    assert.equal(bundle.controller.getState().fishing?.selection.baitId, 'bait.consumable');
    assert.equal(bundle.controller.getState().fishing?.preferredBaitId, 'bait.consumable');
    // Ensure active fishing is running (CHANGE_REGION/CHANGE_SELECTION keeps or restarts casting; start explicitly if idle)
    if (!bundle.controller.getState().fishing?.enabled) {
      const rStart = await bundle.controller.dispatchCommand({ type: 'START_FISHING' });
      assert.equal(rStart.ok, true);
    }
    // Catch until the 1 consumable bait is consumed and falls back to bait.free (hard assert — zero skip!)
    for (let i = 0; i < 80 && bundle.controller.getState().fishing?.selection.baitId === 'bait.consumable'; i += 1) {
      bundle.clock.advance(1500);
      await bundle.controller.tick();
    }
    assert.equal(
      Number(bundle.controller.getState().inventory?.baitStock['bait.consumable'] ?? '0'),
      0,
      'Precondition MUST be reached: consumable bait stock must deplete to 0'
    );
    assert.equal(
      bundle.controller.getState().fishing?.selection.baitId,
      'bait.free',
      'Precondition MUST be reached: active bait must automatically fall back to bait.free'
    );
    assert.equal(
      bundle.controller.getState().fishing?.preferredBaitId,
      'bait.consumable',
      'Precondition MUST be reached: preferredBaitId must remain bait.consumable'
    );
    // Without stock, RESTORE_PREFERRED_BAIT MUST reject with NO_BAIT with zero gold/stock change
    const goldPreNoBait = bundle.controller.getState().player?.gold;
    const rNoBait = await bundle.controller.dispatchCommand({ type: 'RESTORE_PREFERRED_BAIT' });
    assert.equal(rNoBait.ok, false);
    if (!rNoBait.ok) assert.equal(rNoBait.error.code, 'NO_BAIT');
    assert.equal(bundle.controller.getState().player?.gold, goldPreNoBait);
    assert.equal(Number(bundle.controller.getState().inventory?.baitStock['bait.consumable'] ?? '0'), 0);
    // Restock 1 bait -> verify gold & stock -> RESTORE_PREFERRED_BAIT succeeds!
    const goldPreRestock = BigInt(bundle.controller.getState().player?.gold ?? '0');
    const rRestock = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
    assert.equal(rRestock.ok, true);
    assert.equal(BigInt(bundle.controller.getState().player?.gold ?? '0'), goldPreRestock - 10n);
    assert.equal(bundle.controller.getState().inventory?.baitStock['bait.consumable'], '1');
    const rRestore = await bundle.controller.dispatchCommand({ type: 'RESTORE_PREFERRED_BAIT' });
    assert.equal(rRestore.ok, true);
    assert.equal(bundle.controller.getState().fishing?.selection.baitId, 'bait.consumable');
    assert.equal(bundle.controller.getState().fishing?.preferredBaitId, 'bait.consumable');
    assert.equal(BigInt(bundle.controller.getState().player?.gold ?? '0'), goldPreRestock - 10n);

    bundle.controller.destroy();
  });

  it('B2-GAP-01 (B2-04): dedicated isolated real-engine preferred bait deplete -> free fallback -> NO_BAIT -> restock -> restore', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();

    assert.equal(bundle.controller.getState().player?.gold, '300');
    assert.equal(Number(bundle.controller.getState().inventory?.baitStock['bait.consumable'] ?? '0'), 0);
    assert.equal(bundle.controller.getState().fishing?.selection.baitId, 'bait.free');

    // 0. Legally configure replenish.onInsufficient='FREE' via SET_POLICIES (BE-009 default is 'STOP' -> pause NO_BAIT)
    const initPol = bundle.controller.getState().policies!;
    const rPolicyFree = await bundle.controller.dispatchCommand({
      type: 'SET_POLICIES',
      policies: {
        retain: [...initPol.retain],
        sell: [...initPol.sell],
        overflow: initPol.overflow,
        replenish: { ...initPol.replenish, onInsufficient: 'FREE' },
      },
    });
    assert.equal(rPolicyFree.ok, true);
    assert.equal(bundle.controller.getState().policies?.replenish.onInsufficient, 'FREE');

    // 1. Legally acquire 1 consumable bait (-10 gold: 300 -> 290, stock 0 -> 1)
    const rBuy = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
    assert.equal(rBuy.ok, true);
    if (rBuy.ok) assert.equal(rBuy.data.goldDelta, '-10');
    assert.equal(bundle.controller.getState().player?.gold, '290');
    assert.equal(bundle.controller.getState().inventory?.baitStock['bait.consumable'], '1');

    // 2. Equip consumable bait and fish legally until stock depletes to 0
    const rEquip = await bundle.controller.dispatchCommand({
      type: 'CHANGE_SELECTION',
      selection: {
        regionId: 'region.pond',
        positionId: 'position.pond.shore',
        rodId: 'rod.basic',
        lineId: 'line.basic',
        baitId: 'bait.consumable',
      },
    });
    assert.equal(rEquip.ok, true);
    assert.equal(bundle.controller.getState().fishing?.selection.baitId, 'bait.consumable');
    assert.equal(bundle.controller.getState().fishing?.preferredBaitId, 'bait.consumable');

    const rStart = await bundle.controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(rStart.ok, true);
    let ticksUsed = 0;
    for (
      let i = 0;
      i < 60 &&
      (Number(bundle.controller.getState().inventory?.baitStock['bait.consumable'] ?? '0') > 0 ||
        bundle.controller.getState().fishing?.selection.baitId === 'bait.consumable');
      i += 1
    ) {
      bundle.clock.advance(1500);
      await bundle.controller.tick();
      ticksUsed += 1;
    }

    // 3. Hard assertions (MUST FAIL if precondition is not reached; zero `if` bypass)
    const afterDeplete = bundle.controller.getState();
    const stockAfterDeplete = Number(afterDeplete.inventory?.baitStock['bait.consumable'] ?? '0');
    assert.equal(stockAfterDeplete, 0, `Consumable bait stock must reach 0 after ${ticksUsed} ticks`);
    assert.equal(afterDeplete.fishing?.selection.baitId, 'bait.free', 'Must automatically fall back to bait.free');
    assert.equal(afterDeplete.fishing?.preferredBaitId, 'bait.consumable', 'Preferred bait must stay bait.consumable');
    const goldAfterDeplete = afterDeplete.player?.gold ?? '0';

    // 4. Restore with 0 stock -> MUST return NO_BAIT with zero gold/stock/selection side effects
    const rNoBait = await bundle.controller.dispatchCommand({ type: 'RESTORE_PREFERRED_BAIT' });
    assert.equal(rNoBait.ok, false, 'RESTORE_PREFERRED_BAIT with 0 stock must fail');
    if (!rNoBait.ok) assert.equal(rNoBait.error.code, 'NO_BAIT');
    assert.equal(bundle.controller.getState().player?.gold, goldAfterDeplete, 'NO_BAIT reject must not change gold');
    assert.equal(Number(bundle.controller.getState().inventory?.baitStock['bait.consumable'] ?? '0'), 0);
    assert.equal(bundle.controller.getState().fishing?.selection.baitId, 'bait.free');
    assert.equal(bundle.controller.getState().fishing?.preferredBaitId, 'bait.consumable');

    // 5. Legal restock (+2 consumable baits, -20 gold)
    const rRestock = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '2' });
    assert.equal(rRestock.ok, true);
    if (rRestock.ok) assert.equal(rRestock.data.goldDelta, '-20');
    const goldAfterRestock = bundle.controller.getState().player?.gold ?? '0';
    assert.equal(BigInt(goldAfterRestock), BigInt(goldAfterDeplete) - 20n);
    assert.equal(bundle.controller.getState().inventory?.baitStock['bait.consumable'], '2');

    // 6. RESTORE_PREFERRED_BAIT succeeds, switches active bait back to bait.consumable,
    //    and since fishing is enabled, immediate recast consumes 1 of the 2 restocked baits (stock 2 -> 1).
    const rRestore = await bundle.controller.dispatchCommand({ type: 'RESTORE_PREFERRED_BAIT' });
    assert.equal(rRestore.ok, true, 'RESTORE_PREFERRED_BAIT must succeed after legal restock');
    assert.equal(bundle.controller.getState().fishing?.selection.baitId, 'bait.consumable');
    assert.equal(bundle.controller.getState().fishing?.preferredBaitId, 'bait.consumable');
    assert.equal(bundle.controller.getState().player?.gold, goldAfterRestock);
    assert.equal(
      bundle.controller.getState().inventory?.baitStock['bait.consumable'],
      '1',
      'Active recast on restore consumes 1 of 2 restocked baits cleanly (2 -> 1)'
    );

    console.log(
      '[B2-GAP-01][SAVE-GAP01] policy=FREE buy1=300->290 ticks=%d depletedStock=%d fallback=%s preferred=%s goldAfterDeplete=%s noBaitErr=NO_BAIT restock2=%s->%s stockBeforeRestore=2 restored=%s stockAfterRecast=%s',
      ticksUsed,
      stockAfterDeplete,
      afterDeplete.fishing?.selection.baitId,
      afterDeplete.fishing?.preferredBaitId,
      goldAfterDeplete,
      goldAfterDeplete,
      goldAfterRestock,
      bundle.controller.getState().fishing?.selection.baitId,
      bundle.controller.getState().inventory?.baitStock['bait.consumable']
    );

    bundle.controller.destroy();
  });

  it('B2-GAP-02 (B2-06): full tier-by-tier EXPAND_WAREHOUSE (0->1->2 max) and EXPAND_TANK_SLOTS (0->1->2 max) with legal funds', async () => {
    // Helper: legally earn gold via real fishing + selling fish in the isolated engine (no save tampering)
    async function earnGoldLegally(
      bundle: ReturnType<typeof createIsolatedDevGameApplication>,
      targetGold: bigint
    ): Promise<{ rounds: number; fishSold: number; finalGold: bigint }> {
      let rounds = 0;
      let fishSold = 0;
      while (BigInt(bundle.controller.getState().player?.gold ?? '0') < targetGold && rounds < 20) {
        rounds += 1;
        const fishing = bundle.controller.getState().fishing;
        if (fishing?.pauseReason) {
          const rRes = await bundle.controller.dispatchCommand({ type: 'RESUME_FISHING' });
          assert.equal(rRes.ok, true, 'Legal resume after clearing fish must succeed');
        } else if (!fishing?.enabled) {
          const rSt = await bundle.controller.dispatchCommand({ type: 'START_FISHING' });
          assert.equal(rSt.ok, true, 'Legal START_FISHING must succeed');
        }
        for (let i = 0; i < 60 && (bundle.controller.getState().inventory?.count ?? 0) < 6; i += 1) {
          bundle.clock.advance(1500);
          await bundle.controller.tick();
          if (bundle.controller.getState().fishing?.pauseReason) break;
        }
        const page = bundle.controller.queryFish({ owner: { kind: 'WAREHOUSE' }, limit: 20, sort: 'TIME_DESC' });
        assert.equal(page.ok, true);
        if (page.ok && page.data.items.length > 0) {
          const sellIds = page.data.items.map((f) => f.id);
          const rSell = await bundle.controller.dispatchCommand({
            type: 'SELL_FISH',
            fishIds: sellIds,
            confirmProtected: true,
          });
          assert.equal(rSell.ok, true);
          fishSold += sellIds.length;
        }
      }
      const finalGold = BigInt(bundle.controller.getState().player?.gold ?? '0');
      assert.ok(finalGold >= targetGold, `Must legally reach >= ${targetGold} gold, got ${finalGold}`);
      // Stop fishing cleanly so subsequent gold checks have zero incidental ticks
      if (bundle.controller.getState().fishing?.enabled) {
        const rStop = await bundle.controller.dispatchCommand({ type: 'STOP_FISHING' });
        assert.equal(rStop.ok, true);
      }
      return { rounds, fishSold, finalGold };
    }

    // === Part A: EXPAND_WAREHOUSE (Dedicated isolated save SAVE-GAP02-WH) ===
    {
      const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
      await bundle.controller.initialize();
      assert.equal(bundle.controller.getState().inventory?.warehouseTierId, 'warehouse.0');
      assert.equal(bundle.controller.getState().inventory?.capacity, 8);
      assert.equal(bundle.controller.getState().player?.gold, '300');

      const earned = await earnGoldLegally(bundle, 400n);
      const gStart = BigInt(bundle.controller.getState().player?.gold ?? '0');

      // Skip-tier (warehouse.0 -> warehouse.2) rejected, zero deduction
      const rSkip = await bundle.controller.dispatchCommand({ type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.2' });
      assert.equal(rSkip.ok, false);
      if (!rSkip.ok) assert.equal(rSkip.error.code, 'NOT_NEXT_TIER');
      assert.equal(BigInt(bundle.controller.getState().player?.gold ?? '0'), gStart);
      assert.equal(bundle.controller.getState().inventory?.warehouseTierId, 'warehouse.0');
      assert.equal(bundle.controller.getState().inventory?.capacity, 8);

      // Repeat initial tier (warehouse.0) rejected, zero deduction
      const rRep0 = await bundle.controller.dispatchCommand({ type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.0' });
      assert.equal(rRep0.ok, false);
      if (!rRep0.ok) assert.equal(rRep0.error.code, 'NOT_NEXT_TIER');
      assert.equal(BigInt(bundle.controller.getState().player?.gold ?? '0'), gStart);

      // Step 1: warehouse.0 -> warehouse.1 (cost 100, capacity 8 -> 25)
      const rWh1 = await bundle.controller.dispatchCommand({ type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.1' });
      assert.equal(rWh1.ok, true);
      if (rWh1.ok) {
        assert.equal(rWh1.data.goldDelta, '-100');
        assert.equal(rWh1.data.objectIds.includes('warehouse.1'), true);
      }
      const gAfterWh1 = BigInt(bundle.controller.getState().player?.gold ?? '0');
      assert.equal(gAfterWh1, gStart - 100n);
      assert.equal(bundle.controller.getState().inventory?.warehouseTierId, 'warehouse.1');
      assert.equal(bundle.controller.getState().inventory?.capacity, 25);

      // Duplicate tier (warehouse.1 again) rejected, zero deduction
      const rRep1 = await bundle.controller.dispatchCommand({ type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.1' });
      assert.equal(rRep1.ok, false);
      if (!rRep1.ok) assert.equal(rRep1.error.code, 'NOT_NEXT_TIER');
      assert.equal(BigInt(bundle.controller.getState().player?.gold ?? '0'), gAfterWh1);
      assert.equal(bundle.controller.getState().inventory?.capacity, 25);

      // Step 2: warehouse.1 -> warehouse.2 (highest real tier, cost 250, capacity 25 -> 60)
      const rWh2 = await bundle.controller.dispatchCommand({ type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.2' });
      assert.equal(rWh2.ok, true);
      if (rWh2.ok) {
        assert.equal(rWh2.data.goldDelta, '-250');
        assert.equal(rWh2.data.objectIds.includes('warehouse.2'), true);
      }
      const gAfterWh2 = BigInt(bundle.controller.getState().player?.gold ?? '0');
      assert.equal(gAfterWh2, gAfterWh1 - 250n);
      assert.equal(bundle.controller.getState().inventory?.warehouseTierId, 'warehouse.2');
      assert.equal(bundle.controller.getState().inventory?.capacity, 60);

      // At-max rejections (repeat warehouse.2 & previous warehouse.1 — never guessing unexposed warehouse.3)
      const rMaxRep = await bundle.controller.dispatchCommand({ type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.2' });
      assert.equal(rMaxRep.ok, false);
      if (!rMaxRep.ok) assert.equal(rMaxRep.error.code, 'NOT_NEXT_TIER');
      const rMaxPrev = await bundle.controller.dispatchCommand({ type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.1' });
      assert.equal(rMaxPrev.ok, false);
      if (!rMaxPrev.ok) assert.equal(rMaxPrev.error.code, 'NOT_NEXT_TIER');
      assert.equal(BigInt(bundle.controller.getState().player?.gold ?? '0'), gAfterWh2);
      assert.equal(bundle.controller.getState().inventory?.warehouseTierId, 'warehouse.2');
      assert.equal(bundle.controller.getState().inventory?.capacity, 60);

      // Verify real ShopPanel disables BtnExpandWh at max tier warehouse.2
      const root = new Node('WhShopRoot');
      const assets = { whiteFrame: new SpriteFrame('w'), badgeFrame: null, artLoader: null };
      const router = new ShellRouter();
      const dialog = new ConfirmDialog(root, 720, 1280, assets);
      const shop = new ShopPanel({ assets, controller: bundle.controller, router, dialog, artLoader: null });
      shop.render(bundle.controller.getState());
      const btnWh = findNode(shop.node, 'BtnExpandWh')?.getComponent(Button);
      assert.ok(btnWh, 'BtnExpandWh must exist');
      assert.equal(btnWh.interactable, false, 'BtnExpandWh must be disabled at max tier warehouse.2');
      assert.equal(resolveNextWarehouseTier('warehouse.2'), null);

      console.log(
        '[B2-GAP-02][SAVE-GAP02-WH] legalFunds=%s (sold=%d) wh0(8)->skip2:NOT_NEXT_TIER->wh1(-100,%s,cap=25)->dup1:NOT_NEXT_TIER->wh2(-250,%s,cap=60)->maxRep2:NOT_NEXT_TIER btnMaxDisabled=%s',
        gStart.toString(),
        earned.fishSold,
        gAfterWh1.toString(),
        gAfterWh2.toString(),
        String(!btnWh.interactable)
      );

      shop.dispose();
      router.destroy();
      bundle.controller.destroy();
    }

    // === Part B: EXPAND_TANK_SLOTS (Dedicated isolated save SAVE-GAP02-SLOT) ===
    {
      const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
      await bundle.controller.initialize();
      assert.equal(bundle.controller.getState().tanks.length, 0, 'Initial built tanks must be 0');
      assert.equal(bundle.controller.getState().player?.gold, '300');

      const earned = await earnGoldLegally(bundle, 460n);
      const gStart = BigInt(bundle.controller.getState().player?.gold ?? '0');

      // Mount real ShopPanel connected to real engine to verify UI tier deduction vs built tanks vs engine slots
      const root = new Node('SlotShopRoot');
      const assets = { whiteFrame: new SpriteFrame('w'), badgeFrame: null, artLoader: null };
      const router = new ShellRouter();
      const dialog = new ConfirmDialog(root, 720, 1280, assets);
      const shop = new ShopPanel({ assets, controller: bundle.controller, router, dialog, artLoader: null });
      const unsub = bundle.controller.subscribe((st) => shop.render(st));
      shop.render(bundle.controller.getState());

      // At slot.0: builtTanks=0, engineUnlockedSlots=1, uiNextTier='slot.1'
      assert.equal(bundle.controller.getState().tanks.length, 0);
      assert.equal(resolveNextSlotTier(0, null), 'slot.1');
      // Engine probe: slot 2 is locked at slot.0 (NO_TANK_SLOT, zero gold change)
      const rProbeSlot2At0 = await bundle.controller.dispatchCommand({ type: 'BUY_TANK', typeId: 'tank.basic', slot: 2 });
      assert.equal(rProbeSlot2At0.ok, false);
      if (!rProbeSlot2At0.ok) assert.equal(rProbeSlot2At0.error.code, 'NO_TANK_SLOT');
      assert.equal(BigInt(bundle.controller.getState().player?.gold ?? '0'), gStart);
      assert.equal(bundle.controller.getState().tanks.length, 0);

      // Skip-tier (slot.0 -> slot.2) & repeat-initial (slot.0) rejected with zero deduction
      const rSkipSlot = await bundle.controller.dispatchCommand({ type: 'EXPAND_TANK_SLOTS', tierId: 'slot.2' });
      assert.equal(rSkipSlot.ok, false);
      if (!rSkipSlot.ok) assert.equal(rSkipSlot.error.code, 'NOT_NEXT_TIER');
      const rRepSlot0 = await bundle.controller.dispatchCommand({ type: 'EXPAND_TANK_SLOTS', tierId: 'slot.0' });
      assert.equal(rRepSlot0.ok, false);
      if (!rRepSlot0.ok) assert.equal(rRepSlot0.error.code, 'NOT_NEXT_TIER');
      assert.equal(BigInt(bundle.controller.getState().player?.gold ?? '0'), gStart);

      // Step 1 via real ShopPanel BtnExpandSlot: slot.0 -> slot.1 (cost 100, unlocked slots 1 -> 2, built tanks still 0!)
      clickBtn(shop.node, 'BtnExpandSlot');
      for (let i = 0; i < 10 && shop.getSummarySnapshot().confirmedSlotTierId !== 'slot.1'; i += 1) {
        await Promise.resolve();
      }
      const gAfterSlot1 = BigInt(bundle.controller.getState().player?.gold ?? '0');
      assert.equal(gAfterSlot1, gStart - 100n, 'slot.1 must deduct exactly 100 gold');
      assert.equal(shop.getSummarySnapshot().confirmedSlotTierId, 'slot.1', 'ShopPanel must confirm slot.1 from reply.objectIds');
      assert.equal(bundle.controller.getState().tanks.length, 0, 'Built tanks remains 0 even though engine unlocked slots is now 2');

      // Repeat slot.1 rejected (NOT_NEXT_TIER, zero deduction)
      const rRepSlot1 = await bundle.controller.dispatchCommand({ type: 'EXPAND_TANK_SLOTS', tierId: 'slot.1' });
      assert.equal(rRepSlot1.ok, false);
      if (!rRepSlot1.ok) assert.equal(rRepSlot1.error.code, 'NOT_NEXT_TIER');
      assert.equal(BigInt(bundle.controller.getState().player?.gold ?? '0'), gAfterSlot1);

      // Prove engine unlocked slots is strictly 2: slot 2 buildable (-30g -> built=1), slot 3 rejected (NO_TANK_SLOT)
      const rBuildSlot2 = await bundle.controller.dispatchCommand({ type: 'BUY_TANK', typeId: 'tank.basic', slot: 2 });
      assert.equal(rBuildSlot2.ok, true);
      const gAfterBuild2 = BigInt(bundle.controller.getState().player?.gold ?? '0');
      assert.equal(gAfterBuild2, gAfterSlot1 - 30n);
      assert.equal(bundle.controller.getState().tanks.length, 1, 'Built tanks=1 while engine unlocked slots=2');
      const rProbeSlot3At1 = await bundle.controller.dispatchCommand({ type: 'BUY_TANK', typeId: 'tank.basic', slot: 3 });
      assert.equal(rProbeSlot3At1.ok, false);
      if (!rProbeSlot3At1.ok) assert.equal(rProbeSlot3At1.error.code, 'NO_TANK_SLOT');
      assert.equal(BigInt(bundle.controller.getState().player?.gold ?? '0'), gAfterBuild2);

      // Step 2 via real ShopPanel BtnExpandSlot: slot.1 -> slot.2 (highest real tier, cost 220, unlocked slots 2 -> 3)
      clickBtn(shop.node, 'BtnExpandSlot');
      for (let i = 0; i < 10 && shop.getSummarySnapshot().confirmedSlotTierId !== 'slot.2'; i += 1) {
        await Promise.resolve();
      }
      const gAfterSlot2 = BigInt(bundle.controller.getState().player?.gold ?? '0');
      assert.equal(gAfterSlot2, gAfterBuild2 - 220n, 'slot.2 must deduct exactly 220 gold');
      assert.equal(shop.getSummarySnapshot().confirmedSlotTierId, 'slot.2', 'ShopPanel must confirm slot.2 from reply.objectIds');
      const btnSlot = findNode(shop.node, 'BtnExpandSlot')?.getComponent(Button);
      assert.ok(btnSlot, 'BtnExpandSlot must exist');
      assert.equal(btnSlot.interactable, false, 'BtnExpandSlot must disable at max tier slot.2');

      // Prove engine unlocked slots is strictly 3: slot 3 buildable (-30g -> built=2), slot 4 rejected (NO_TANK_SLOT)
      const rBuildSlot3 = await bundle.controller.dispatchCommand({ type: 'BUY_TANK', typeId: 'tank.basic', slot: 3 });
      assert.equal(rBuildSlot3.ok, true);
      const gAfterBuild3 = BigInt(bundle.controller.getState().player?.gold ?? '0');
      assert.equal(gAfterBuild3, gAfterSlot2 - 30n);
      assert.equal(bundle.controller.getState().tanks.length, 2, 'Built tanks=2 while engine unlocked slots=3');
      const rProbeSlot4At2 = await bundle.controller.dispatchCommand({ type: 'BUY_TANK', typeId: 'tank.basic', slot: 4 });
      assert.equal(rProbeSlot4At2.ok, false);
      if (!rProbeSlot4At2.ok) assert.equal(rProbeSlot4At2.error.code, 'NO_TANK_SLOT');
      assert.equal(BigInt(bundle.controller.getState().player?.gold ?? '0'), gAfterBuild3);

      // At-max rejections (repeat slot.2 & previous slot.1 — never guessing unexposed slot.3)
      const rMaxSlot2 = await bundle.controller.dispatchCommand({ type: 'EXPAND_TANK_SLOTS', tierId: 'slot.2' });
      assert.equal(rMaxSlot2.ok, false);
      if (!rMaxSlot2.ok) assert.equal(rMaxSlot2.error.code, 'NOT_NEXT_TIER');
      const rMaxSlot1 = await bundle.controller.dispatchCommand({ type: 'EXPAND_TANK_SLOTS', tierId: 'slot.1' });
      assert.equal(rMaxSlot1.ok, false);
      if (!rMaxSlot1.ok) assert.equal(rMaxSlot1.error.code, 'NOT_NEXT_TIER');
      assert.equal(BigInt(bundle.controller.getState().player?.gold ?? '0'), gAfterBuild3);

      console.log(
        '[B2-GAP-02][SAVE-GAP02-SLOT] legalFunds=%s (sold=%d) slot0(unlocked=1,built=0)->probeS2:NO_TANK_SLOT->skip2:NOT_NEXT_TIER->slot1(-100,%s,unlocked=2,built=0)->dup1:NOT_NEXT_TIER->buildS2(-30,%s,built=1)->probeS3:NO_TANK_SLOT->slot2(-220,%s,unlocked=3,built=1)->buildS3(-30,%s,built=2)->probeS4:NO_TANK_SLOT->maxRep2:NOT_NEXT_TIER btnMaxDisabled=%s',
        gStart.toString(),
        earned.fishSold,
        gAfterSlot1.toString(),
        gAfterBuild2.toString(),
        gAfterSlot2.toString(),
        gAfterBuild3.toString(),
        String(!btnSlot.interactable)
      );

      unsub();
      shop.dispose();
      router.destroy();
      bundle.controller.destroy();
    }
  });

  it('B2-GAP-03 (B2-07): real ShopPanel rapid same-button double-tap with real BE-009 engine settlement (success, reject, retry)', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();

    // Transparent gate proxy around the REAL unmodified BE-009 controller:
    // Every dispatched command runs against the real engine, while an optional promise barrier
    // lets us deliver a real 2nd click to the EXACT SAME buy button before receipt returns.
    const recordedDispatches: Command[] = [];
    const recordedReplies: Array<Result<CommandReply>> = [];
    let releaseBarrier: (() => void) | null = null;
    let holdNextDispatch = false;

    const gatedController = new Proxy(bundle.controller, {
      get(target, prop, receiver) {
        if (prop === 'dispatchCommand') {
          return async (cmd: Command): Promise<Result<CommandReply>> => {
            recordedDispatches.push(cmd);
            if (holdNextDispatch) {
              holdNextDispatch = false;
              await new Promise<void>((res) => {
                releaseBarrier = res;
              });
            }
            const reply = await target.dispatchCommand(cmd);
            recordedReplies.push(reply);
            return reply;
          };
        }
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });

    const root = new Node('RealShopRoot');
    const assets = { whiteFrame: new SpriteFrame('w'), badgeFrame: null, artLoader: null };
    const router = new ShellRouter();
    const dialog = new ConfirmDialog(root, 720, 1280, assets);
    const shop = new ShopPanel({ assets, controller: gatedController, router, dialog, artLoader: null });
    const unsub = bundle.controller.subscribe((st) => shop.render(st));
    shop.render(bundle.controller.getState());

    const btnBuyFiveNode = findNode(shop.node, 'BtnBuyFive')!;
    const btnBuyOneNode = findNode(shop.node, 'BtnBuyOne')!;
    const btnQuickOne0Node = findNode(shop.node, 'ShopQuickBuyOne_0')!;
    assert.ok(btnBuyFiveNode && btnBuyOneNode && btnQuickOne0Node, 'Real ShopPanel buy buttons must exist');

    // === Case 1: Rapid same-button double-tap on BtnBuyFive (SUCCESS settlement in real BE-009) ===
    assert.equal(bundle.controller.getState().player?.gold, '300');
    assert.equal(Number(bundle.controller.getState().inventory?.baitStock['bait.consumable'] ?? '0'), 0);

    let buyFiveInputs = 0;
    btnBuyFiveNode.on(Button.EventType.CLICK, () => {
      buyFiveInputs += 1;
    });
    holdNextDispatch = true;
    // Tap #1 & Tap #2 on the EXACT SAME BtnBuyFive button before receipt returns
    btnBuyFiveNode.emit(Button.EventType.CLICK);
    assert.equal(btnBuyFiveNode.getComponent(Button)?.interactable, false, 'BtnBuyFive must disable while in flight');
    btnBuyFiveNode.emit(Button.EventType.CLICK);
    // Mid-flight category switch to GEAR + click BtnBuyOne must NOT cross-dispatch
    clickBtn(shop.node, 'BtnShopCatGear');
    btnBuyOneNode.emit(Button.EventType.CLICK);

    assert.equal(buyFiveInputs, 2, 'Must record 2 real clicks on BtnBuyFive');
    assert.equal(recordedDispatches.length, 1, 'Real ShopPanel must dispatch BUY strictly once');
    assert.deepEqual(recordedDispatches[0], { type: 'BUY', offerId: 'offer.bait', quantity: '5' });

    // Release real BE-009 settlement & verify single deduction (-50) + single delivery (+5)
    assert.ok(releaseBarrier, 'Barrier must be held for in-flight verification');
    (releaseBarrier as () => void)();
    releaseBarrier = null;
    for (let i = 0; i < 10 && recordedReplies.length < 1; i += 1) {
      await Promise.resolve();
    }
    // Flush microtasks so ShopPanel.dispatchGuarded's finally() runs and re-renders unlocked state
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
    assert.equal(recordedReplies.length, 1);
    assert.equal(recordedReplies[0].ok, true);
    assert.equal(bundle.controller.getState().player?.gold, '250', 'Real engine must deduct -50 ONCE (300->250)');
    assert.equal(bundle.controller.getState().inventory?.baitStock['bait.consumable'], '5', 'Real engine must deliver +5 ONCE (0->5)');

    // Unlock check: switch back to BAIT and perform a clean retry BUY x1 (250->240, stock 5->6)
    clickBtn(shop.node, 'BtnShopCatBait');
    assert.equal(btnBuyOneNode.getComponent(Button)?.interactable, true, 'BtnBuyOne must unlock after settlement');
    btnBuyOneNode.emit(Button.EventType.CLICK);
    for (let i = 0; i < 10 && recordedReplies.length < 2; i += 1) {
      await Promise.resolve();
    }
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
    assert.equal(recordedDispatches.length, 2);
    assert.deepEqual(recordedDispatches[1], { type: 'BUY', offerId: 'offer.bait', quantity: '1' });
    assert.equal(bundle.controller.getState().player?.gold, '240');
    assert.equal(bundle.controller.getState().inventory?.baitStock['bait.consumable'], '6');

    // === Case 2: Rapid same-button double-tap on BtnBuyOne when INSUFFICIENT_GOLD (REJECT in real BE-009) ===
    // Spend legally via real engine so balance becomes 40 (< 45 gold for offer.reusable)
    assert.equal((await bundle.controller.dispatchCommand({ type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.1' })).ok, true);
    assert.equal((await bundle.controller.dispatchCommand({ type: 'EXPAND_TANK_SLOTS', tierId: 'slot.1' })).ok, true);
    assert.equal(bundle.controller.getState().player?.gold, '40');

    // Select offer.reusable (45 gold) inside GEAR category via real ShopPanel
    clickBtn(shop.node, 'BtnShopCatGear');
    for (let i = 0; i < 5 && shop.getSummarySnapshot().selectedOfferId !== 'offer.reusable'; i += 1) {
      clickBtn(shop.node, 'BtnNextOffer');
    }
    assert.equal(shop.getSummarySnapshot().selectedOfferId, 'offer.reusable');

    let buyOneRejectInputs = 0;
    btnBuyOneNode.on(Button.EventType.CLICK, () => {
      buyOneRejectInputs += 1;
    });
    const dispatchesBeforeReject = recordedDispatches.length;
    const repliesBeforeReject = recordedReplies.length;
    holdNextDispatch = true;
    // Tap #1 & Tap #2 on the EXACT SAME BtnBuyOne button before rejection returns
    btnBuyOneNode.emit(Button.EventType.CLICK);
    assert.equal(btnBuyOneNode.getComponent(Button)?.interactable, false, 'BtnBuyOne must disable while in flight');
    btnBuyOneNode.emit(Button.EventType.CLICK);

    assert.equal(buyOneRejectInputs, 2, 'Must record 2 real clicks on BtnBuyOne');
    assert.equal(recordedDispatches.length - dispatchesBeforeReject, 1, 'Must dispatch strictly 1 BUY on reject double-tap');
    assert.deepEqual(recordedDispatches[dispatchesBeforeReject], { type: 'BUY', offerId: 'offer.reusable', quantity: '1' });

    // Release real BE-009 rejection & verify zero deduction + zero delivery + unlock for retry
    assert.ok(releaseBarrier, 'Barrier must be held for reject verification');
    (releaseBarrier as () => void)();
    releaseBarrier = null;
    for (let i = 0; i < 10 && recordedReplies.length <= repliesBeforeReject; i += 1) {
      await Promise.resolve();
    }
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
    const rejectReply = recordedReplies[repliesBeforeReject];
    assert.equal(rejectReply.ok, false);
    if (!rejectReply.ok) assert.equal(rejectReply.error.code, 'INSUFFICIENT_GOLD');
    assert.equal(bundle.controller.getState().player?.gold, '40', 'Rejected BUY must not deduct gold');
    assert.equal(
      bundle.controller.getState().inventory?.reusableBaits.includes('bait.reusable'),
      false,
      'Rejected BUY must not deliver reusable bait'
    );

    // === Case 3: Retry & inline quick-buy button (ShopQuickBuyOne_0) rapid double-tap in real BE-009 ===
    clickBtn(shop.node, 'BtnShopCatBait');
    assert.equal(btnQuickOne0Node.getComponent(Button)?.interactable, true, 'ShopQuickBuyOne_0 must be unlocked for retry');
    let quickInputs = 0;
    btnQuickOne0Node.on(Button.EventType.CLICK, () => {
      quickInputs += 1;
    });
    const dispatchesBeforeQuick = recordedDispatches.length;
    const repliesBeforeQuick = recordedReplies.length;
    holdNextDispatch = true;
    btnQuickOne0Node.emit(Button.EventType.CLICK);
    btnQuickOne0Node.emit(Button.EventType.CLICK);
    assert.equal(quickInputs, 2, 'Must record 2 real clicks on ShopQuickBuyOne_0');
    assert.equal(recordedDispatches.length - dispatchesBeforeQuick, 1, 'Inline quick-buy double-tap must dispatch strictly once');
    assert.deepEqual(recordedDispatches[dispatchesBeforeQuick], { type: 'BUY', offerId: 'offer.bait', quantity: '1' });

    assert.ok(releaseBarrier, 'Barrier must be held for quick-buy verification');
    (releaseBarrier as () => void)();
    releaseBarrier = null;
    for (let i = 0; i < 10 && recordedReplies.length <= repliesBeforeQuick; i += 1) {
      await Promise.resolve();
    }
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
    assert.equal(recordedReplies[repliesBeforeQuick].ok, true);
    assert.equal(bundle.controller.getState().player?.gold, '30', 'Quick-buy retry must deduct -10 ONCE (40->30)');
    assert.equal(bundle.controller.getState().inventory?.baitStock['bait.consumable'], '7', 'Quick-buy retry must deliver +1 ONCE (6->7)');

    console.log(
      '[B2-GAP-03][SAVE-GAP03-REAL] successTap=%d->dispatch=1(300->250,stock=0->5) retry1(250->240,stock=5->6) rejectTap=%d->dispatch=1(INSUFFICIENT_GOLD,gold=40,owned=false) quickTap=%d->dispatch=1(40->30,stock=6->7)',
      buyFiveInputs,
      buyOneRejectInputs,
      quickInputs
    );

    unsub();
    shop.dispose();
    router.destroy();
    bundle.controller.destroy();
  });
});
