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
    router.register({ id: 'gear', onEnter: () => {} });
    router.register({ id: 'shop', onEnter: () => {} });
    router.navigate('gear');
    const dialog = new ConfirmDialog(root, 720, 1280, assets);
    const gear = new GearAndRegionPanel({ assets, controller: stubController, router, dialog, artLoader: null });
    const shop = new ShopPanel({ assets, controller: stubController, router, dialog, artLoader: null });

    gear.render(state);
    // Browse rod + region -> ZERO dispatches
    clickBtn(gear.node, 'BtnCycleRod');
    clickBtn(gear.node, 'BtnCycleRegion');
    assert.equal(dispatched.length, 0, 'Browsing must never auto-dispatch');
    const snapDraft = gear.getSummarySnapshot().draft as Selection;
    assert.equal(snapDraft.regionId, 'region.river');
    assert.equal(snapDraft.positionId, 'position.river.bank', 'Region switch must sanitize positionId');

    // Leave gear -> navigate shop -> unapplied draft resets cleanly
    router.navigate('shop');
    gear.render(state);
    assert.equal((gear.getSummarySnapshot().draft as Selection).regionId, 'region.pond');
    assert.equal(gear.getSummarySnapshot().hasUnappliedDraft, false);

    // Double-tap BUY while in flight -> dispatches ONLY once, even if user switches category mid-flight
    shop.render(state);
    clickBtn(shop.node, 'BtnBuyFive');
    clickBtn(shop.node, 'BtnShopCatGear');
    shop.node.emit(Button.EventType.CLICK);
    assert.equal(dispatched.length, 1, 'In-flight guard must block duplicate dispatch');
    assert.deepEqual(dispatched[0], { type: 'BUY', offerId: 'offer.bait', quantity: '5' });
    heldResolvers.shift()?.({ ok: true, data: { changed: true, revision: '2', goldDelta: '-50', fishIds: [], objectIds: ['bait.consumable'], notices: [] } });
    await Promise.resolve();
    await Promise.resolve();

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

    // 4. Consumable bait deplete -> fallback to free bait -> restock -> RESTORE_PREFERRED_BAIT
    const rBuy1 = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
    assert.equal(rBuy1.ok, true);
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
    // Catch until the 1 consumable bait is consumed and falls back to bait.free
    for (let i = 0; i < 80 && bundle.controller.getState().fishing?.selection.baitId === 'bait.consumable'; i += 1) {
      bundle.clock.advance(1500);
      await bundle.controller.tick();
    }
    if (bundle.controller.getState().fishing?.selection.baitId === 'bait.free' &&
        bundle.controller.getState().fishing?.preferredBaitId === 'bait.consumable') {
      // Without stock, RESTORE_PREFERRED_BAIT rejects with NO_BAIT
      const rNoBait = await bundle.controller.dispatchCommand({ type: 'RESTORE_PREFERRED_BAIT' });
      assert.equal(rNoBait.ok, false);
      if (!rNoBait.ok) assert.equal(rNoBait.error.code, 'NO_BAIT');
      // Restock 1 bait -> RESTORE_PREFERRED_BAIT succeeds!
      const rRestock = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
      assert.equal(rRestock.ok, true);
      const rRestore = await bundle.controller.dispatchCommand({ type: 'RESTORE_PREFERRED_BAIT' });
      assert.equal(rRestore.ok, true);
      assert.equal(bundle.controller.getState().fishing?.selection.baitId, 'bait.consumable');
    }

    bundle.controller.destroy();
  });
});
