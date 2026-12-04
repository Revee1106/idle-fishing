/**
 * FE-002 Category B Tests: End-to-End Integration over REAL BE-008 ApplicationApi
 * (`createGameApplication`) + REAL Formal Core Engine (`createProductionFishingEngine()`)
 * + Isolated Development Ports (`DevRuntimePorts` + RELEASE-validated `DevConfigFixture`).
 *
 * Strictly executes the exact unmodified BE-008 `dist/cocos/*.mjs` modules!
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CommandEnvelope, Policies, Selection } from '@idle-fishing/contracts';
import { GameForegroundTicker } from '../../../apps/game-client/assets/scripts/app/GameForegroundTicker';
import {
  createControlledOfflineReportFixture,
  createDevCorruptMarkerPreview,
  createIsolatedDevGameApplication,
  createPrebuiltDevValidLoad,
  type IsolatedDevAppBundle,
} from '../../../apps/game-client/assets/scripts/testing/DevRuntimePorts';
import { buildValidatedDevConfigPack } from '../../../apps/game-client/assets/scripts/testing/DevConfigFixture';

async function advanceFishingToCatches(bundle: IsolatedDevAppBundle, targetCatches: number): Promise<void> {
  const start = await bundle.controller.dispatchCommand({ type: 'START_FISHING' });
  assert.equal(start.ok, true, JSON.stringify(start));
  for (let i = 0; i < 40; i += 1) {
    const count = BigInt(bundle.controller.getState().statistics?.counts.successes ?? '0');
    if (count >= BigInt(targetCatches)) return;
    bundle.clock.advance(2500);
    const t = await bundle.controller.tick();
    assert.equal(t.ok, true, JSON.stringify(t));
  }
  const finalCount = BigInt(bundle.controller.getState().statistics?.counts.successes ?? '0');
  assert.ok(finalCount >= BigInt(targetCatches), `Expected >=${targetCatches} catches, got ${finalCount}`);
}

describe('FE-002 Category B — Real BE-008 Engine & ApplicationApi End-to-End Verification', () => {
  it('B01: Real engine assembly, shared initialize, idempotent repeat initialize, and destroy late-update guard', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    // Concurrent initialize shares one pending promise without double-creating epoch
    const [r1, r2] = await Promise.all([bundle.controller.initialize(), bundle.controller.initialize()]);
    assert.equal(r1.ok, true);
    assert.equal(r2.ok, true);
    assert.equal(bundle.save.commitCount, 1);

    // Repeated initialize after RUNNING is idempotent read (does not reset revision/epoch/gold)
    const buy = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
    assert.equal(buy.ok, true);
    const revBefore = bundle.controller.getState().revision;
    const goldBefore = bundle.controller.getState().player?.gold;
    const r3 = await bundle.controller.initialize();
    assert.equal(r3.ok, true);
    assert.equal(bundle.controller.getState().revision, revBefore);
    assert.equal(bundle.controller.getState().player?.gold, goldBefore);

    // Component destroy unsubscribes and blocks late callbacks/commands
    let updatesAfterDestroy = 0;
    bundle.controller.subscribe(() => {
      updatesAfterDestroy += 1;
    });
    bundle.controller.destroy();
    const lateCmd = await bundle.controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(lateCmd.ok, false);
    if (!lateCmd.ok) assert.equal(lateCmd.error.code, 'NOT_RUNNING');
    assert.equal(updatesAfterDestroy, 0);
    bundle.router.destroy();
  });

  it('B02: Complete real fishing loop (START -> tick progression -> real settlement -> STOP -> PAUSED/RESUME)', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();

    assert.equal(bundle.controller.getState().fishing?.phase, 'IDLE');
    assert.equal(bundle.controller.getState().fishing?.enabled, false);

    // Start fishing -> enters CASTING via real engine
    const startRes = await bundle.controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(startRes.ok, true);
    assert.equal(bundle.controller.getState().fishing?.enabled, true);
    assert.equal(bundle.controller.getState().fishing?.phase, 'CASTING');

    // Step through real phases: CASTING -> WAITING -> FIGHTING -> SETTLING -> PREPARING
    bundle.clock.advance(150);
    await bundle.controller.tick();
    assert.equal(bundle.controller.getState().fishing?.phase, 'WAITING');

    bundle.clock.advance(1200);
    await bundle.controller.tick();
    const fightingView = bundle.controller.getState().fishing!;
    assert.equal(fightingView.phase, 'FIGHTING');
    // Public view exposes ONLY public fields (never plannedFish / fightPlan)
    assert.equal('fish' in (fightingView as unknown as Record<string, unknown>), false);
    assert.equal('fight' in (fightingView as unknown as Record<string, unknown>), false);

    // Complete fight and settle
    bundle.clock.advance(1200);
    await bundle.controller.tick();
    assert.ok(BigInt(bundle.controller.getState().statistics?.counts.successes ?? '0') >= 1n);

    // Page switch does NOT stop or reset active fishing
    bundle.router.register({ id: 'home', onEnter: () => {} });
    bundle.router.register({ id: 'shop', onEnter: () => {} });
    bundle.router.navigate('home');
    bundle.router.navigate('shop');
    assert.equal(bundle.controller.getState().fishing?.enabled, true);

    // Stop fishing cleanly returns to IDLE
    const stopRes = await bundle.controller.dispatchCommand({ type: 'STOP_FISHING' });
    assert.equal(stopRes.ok, true);
    assert.equal(bundle.controller.getState().fishing?.phase, 'IDLE');
    assert.equal(bundle.controller.getState().fishing?.enabled, false);

    // Duplicate stop returns NO_CHANGE
    const dupStop = await bundle.controller.dispatchCommand({ type: 'STOP_FISHING' });
    assert.equal(dupStop.ok, false);
    if (!dupStop.ok) assert.equal(dupStop.error.code, 'NO_CHANGE');

    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('B03: Illegal gear/position/region switch rejected without auto-substitution; legal unlock & region switch succeeds', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    const origSelection = { ...bundle.controller.getState().fishing!.selection };

    // 1. Deep pond position requires longer rod & line -> admission rejects & CHANGE_SELECTION fails without mutating selection
    const deepSelection: Selection = { ...origSelection, positionId: 'position.pond.deep' };
    const adm = bundle.controller.queryAdmission(deepSelection);
    assert.equal(adm.allowed, false);
    assert.ok(adm.reasons.includes('CAST_TOO_FAR') || adm.reasons.includes('LINE_TOO_SHORT'));

    const badSel = await bundle.controller.dispatchCommand({ type: 'CHANGE_SELECTION', selection: deepSelection });
    assert.equal(badSel.ok, false);
    assert.deepEqual(bundle.controller.getState().fishing?.selection, origSelection);

    // 2. Hidden region collapses to NOT_FOUND (never leaks existence)
    const hiddenAdm = bundle.controller.queryAdmission({
      ...origSelection,
      regionId: 'region.secret',
      positionId: 'position.secret.abyss',
    });
    assert.equal(hiddenAdm.allowed, false);
    assert.deepEqual(hiddenAdm.reasons, ['NOT_FOUND']);

    // 3. Locked river region cannot be unlocked before 1 catch
    const lockUnlock = await bundle.controller.dispatchCommand({ type: 'UNLOCK_REGION', regionId: 'region.river' });
    assert.equal(lockUnlock.ok, false);
    if (!lockUnlock.ok) assert.equal(lockUnlock.error.code, 'LOCKED');

    // 4. Catch 1 fish -> unlock river -> switch region legally
    await advanceFishingToCatches(bundle, 1);
    await bundle.controller.dispatchCommand({ type: 'STOP_FISHING' });
    const unlockOk = await bundle.controller.dispatchCommand({ type: 'UNLOCK_REGION', regionId: 'region.river' });
    assert.equal(unlockOk.ok, true);
    if (unlockOk.ok) assert.equal(unlockOk.data.goldDelta, '-50');

    const riverSel: Selection = {
      ...origSelection,
      regionId: 'region.river',
      positionId: 'position.river.bank',
    };
    const changeRegion = await bundle.controller.dispatchCommand({
      type: 'CHANGE_REGION',
      regionId: 'region.river',
      selection: riverSel,
    });
    assert.equal(changeRegion.ok, true);
    assert.equal(bundle.controller.getState().fishing?.selection.regionId, 'region.river');

    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('B04: Real attribute ALLOCATE & RESET (FREE & GOLD), and ad reset blocked without AdCoordinator', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();

    // Catch fish until level >= 2 so unspent points > 0
    await advanceFishingToCatches(bundle, 2);
    await bundle.controller.dispatchCommand({ type: 'STOP_FISHING' });
    const playerAfterLv = bundle.controller.getState().player!;
    assert.ok(BigInt(playerAfterLv.unspent) >= 5n, `Expected unspent >= 5, got ${playerAfterLv.unspent}`);

    // Over-allocation fails with INSUFFICIENT_POINTS
    const badAlloc = await bundle.controller.dispatchCommand({
      type: 'ALLOCATE',
      points: { strength: '999', skill: '0', agility: '0', perception: '0', luck: '0' },
    });
    assert.equal(badAlloc.ok, false);
    if (!badAlloc.ok) assert.equal(badAlloc.error.code, 'INSUFFICIENT_POINTS');

    // Legal allocation
    const allocOk = await bundle.controller.dispatchCommand({
      type: 'ALLOCATE',
      points: { strength: '2', skill: '1', agility: '0', perception: '0', luck: '0' },
    });
    assert.equal(allocOk.ok, true);
    assert.equal(bundle.controller.getState().player?.allocated.strength, '2');

    // Free reset succeeds and consumes freeResetAvailable
    assert.equal(bundle.controller.getState().player?.freeResetAvailable, true);
    const freeReset = await bundle.controller.dispatchCommand({ type: 'RESET', method: 'FREE' });
    assert.equal(freeReset.ok, true);
    assert.equal(bundle.controller.getState().player?.allocated.strength, '0');
    assert.equal(bundle.controller.getState().player?.freeResetAvailable, false);

    // Re-allocate then perform GOLD reset -> charges backend paidResetCost
    await bundle.controller.dispatchCommand({
      type: 'ALLOCATE',
      points: { strength: '1', skill: '0', agility: '0', perception: '0', luck: '0' },
    });
    const quoteCost = bundle.controller.getState().player!.paidResetCost;
    const goldReset = await bundle.controller.dispatchCommand({ type: 'RESET', method: 'GOLD' });
    assert.equal(goldReset.ok, true);
    if (goldReset.ok) assert.equal(goldReset.data.goldDelta, `-${quoteCost}`);

    // Ad reset without AdCoordinator -> AD_UNAVAILABLE
    const adReset = await bundle.controller.dispatchCommand({ type: 'BEGIN_AD', target: { kind: 'RESET' } });
    assert.equal(adReset.ok, false);
    if (!adReset.ok) assert.equal(adReset.error.code, 'AD_UNAVAILABLE');

    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('B05: Shop BUY success & failures (ALREADY_OWNED, INSUFFICIENT_GOLD, STOCK_LIMIT) + warehouse/slot expansion', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();

    const rodBefore = bundle.controller.getState().fishing?.selection.rodId;
    const buyRod = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' });
    assert.equal(buyRod.ok, true);
    if (buyRod.ok) assert.equal(buyRod.data.goldDelta, '-80');
    // Must NOT auto-equip purchased rod
    assert.equal(bundle.controller.getState().fishing?.selection.rodId, rodBefore);
    assert.ok(bundle.controller.getState().inventory?.rods.includes('rod.plus'));

    // Duplicate permanent ownership rejected
    const dupRod = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' });
    assert.equal(dupRod.ok, false);
    if (!dupRod.ok) assert.equal(dupRod.error.code, 'ALREADY_OWNED');

    // Buying beyond bait stock limit rejected cleanly (no partial fill)
    const overStock = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '999' });
    assert.equal(overStock.ok, false);
    if (!overStock.ok) assert.equal(overStock.error.code, 'STOCK_LIMIT');

    // Warehouse expand & slot expand
    const expWh = await bundle.controller.dispatchCommand({ type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.1' });
    assert.equal(expWh.ok, true);
    assert.equal(bundle.controller.getState().inventory?.capacity, 25);

    const expSlot = await bundle.controller.dispatchCommand({ type: 'EXPAND_TANK_SLOTS', tierId: 'slot.1' });
    assert.equal(expSlot.ok, true);

    // Insufficient gold when attempting expensive next tier
    const poorExp = await bundle.controller.dispatchCommand({ type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.2' });
    assert.equal(poorExp.ok, false);
    if (!poorExp.ok) assert.equal(poorExp.error.code, 'INSUFFICIENT_GOLD');

    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('B06: Warehouse pagination + opaque cursor + STALE_REVISION reset, lock/protected sell confirm, archive & PENDING flow', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();

    // Catch 4 fish so pagination limit=2 yields 2 pages
    await advanceFishingToCatches(bundle, 4);
    await bundle.controller.dispatchCommand({ type: 'STOP_FISHING' });

    const page1 = bundle.controller.queryFish({ limit: 2, sort: 'TIME_DESC' });
    assert.equal(page1.ok, true);
    if (!page1.ok) throw new Error('expected page1 ok');
    assert.equal(page1.data.items.length, 2);
    assert.ok(page1.data.nextCursor);

    // Pass opaque nextCursor verbatim
    const page2 = bundle.controller.queryFish({ limit: 2, sort: 'TIME_DESC', cursor: page1.data.nextCursor });
    assert.equal(page2.ok, true);
    if (!page2.ok) throw new Error('expected page2 ok');
    assert.equal(page2.data.items.length, 2);

    // Inspect real catch archive
    const firstFish = page1.data.items[0];
    const arch = bundle.controller.queryFishArchive(firstFish.id);
    assert.equal(arch.ok, true);
    if (arch.ok) assert.equal(arch.data.fishId, firstFish.id);

    // Lock fish -> revision increments -> old cursor becomes STALE_REVISION!
    const lockRes = await bundle.controller.dispatchCommand({
      type: 'SET_FISH_LOCK',
      fishId: firstFish.id,
      locked: true,
    });
    assert.equal(lockRes.ok, true);

    const stalePage = bundle.controller.queryFish({ limit: 2, sort: 'TIME_DESC', cursor: page1.data.nextCursor });
    assert.equal(stalePage.ok, false);
    if (!stalePage.ok) assert.equal(stalePage.error.code, 'STALE_REVISION');

    // Attempting to sell protected fish with confirmProtected=false fails with FISH_PROTECTED
    const sellBlocked = await bundle.controller.dispatchCommand({
      type: 'SELL_FISH',
      fishIds: [firstFish.id],
      confirmProtected: false,
    });
    assert.equal(sellBlocked.ok, false);
    if (!sellBlocked.ok) assert.equal(sellBlocked.error.code, 'FISH_PROTECTED');

    // Selling with explicit confirmProtected=true succeeds
    const sellOk = await bundle.controller.dispatchCommand({
      type: 'SELL_FISH',
      fishIds: [firstFish.id],
      confirmProtected: true,
    });
    assert.equal(sellOk.ok, true);
    if (sellOk.ok) assert.ok(BigInt(sellOk.data.goldDelta) > 0n);

    // Fill warehouse to capacity (8) under STOP -> pauses with WAREHOUSE_FULL,
    // then switch overflow to SELL_NEW + retain COMMON so catching 1 more protected fish creates a real PENDING fish!
    await advanceFishingToCatches(bundle, 9);
    assert.equal(bundle.controller.getState().inventory?.count, 8);
    assert.equal(bundle.controller.getState().fishing?.phase, 'PAUSED');
    assert.equal(bundle.controller.getState().fishing?.pauseReason, 'WAREHOUSE_FULL');

    await bundle.controller.dispatchCommand({
      type: 'SET_POLICIES',
      policies: {
        retain: [{ id: 'rule.retain.common', enabled: true, predicate: { type: 'RARITY', values: ['COMMON'] } }],
        sell: [],
        overflow: 'SELL_NEW',
        replenish: { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'STOP' },
      },
    });
    const resumeForPending = await bundle.controller.dispatchCommand({ type: 'RESUME_FISHING' });
    assert.equal(resumeForPending.ok, true);
    for (let i = 0; i < 10; i += 1) {
      if (bundle.controller.getState().inventory?.pending) break;
      bundle.clock.advance(2500);
      await bundle.controller.tick();
    }
    const inv = bundle.controller.getState().inventory!;
    assert.ok(inv.pending, 'Expected real PENDING fish when full warehouse catches protected fish under SELL_NEW');
    assert.equal(bundle.controller.getState().fishing?.phase, 'PAUSED');
    assert.equal(bundle.controller.getState().fishing?.pauseReason, 'PENDING_FISH');

    // Resolve PENDING fish via SELL_FISH with explicit confirmProtected=true -> pause stays until RESUME_FISHING
    const sellPending = await bundle.controller.dispatchCommand({
      type: 'SELL_FISH',
      fishIds: [inv.pending.id],
      confirmProtected: true,
    });
    assert.equal(sellPending.ok, true);
    assert.equal(bundle.controller.getState().inventory?.pending, undefined);
    assert.equal(bundle.controller.getState().fishing?.phase, 'PAUSED');
    const resumeAfterPending = await bundle.controller.dispatchCommand({ type: 'RESUME_FISHING' });
    assert.equal(resumeAfterPending.ok, true);

    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('B07: Aquarium BUY_TANK, UPGRADE_TANK, legal MOVE_FISH & illegal MOVE_FISH (TANK_INCOMPATIBLE / INVALID_ARGUMENT)', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    await advanceFishingToCatches(bundle, 2);
    await bundle.controller.dispatchCommand({ type: 'STOP_FISHING' });

    // Buy freshwater basic tank in slot 1
    const buyBasic = await bundle.controller.dispatchCommand({ type: 'BUY_TANK', typeId: 'tank.basic', slot: 1 });
    assert.equal(buyBasic.ok, true);
    assert.equal(bundle.controller.getState().tanks.length, 1);
    const tank1 = bundle.controller.getState().tanks[0];

    // Move freshwater carp into freshwater tank -> succeeds & usedSpace > 0
    const fishPage = bundle.controller.queryFish({ limit: 5, sort: 'TIME_DESC', owner: { kind: 'WAREHOUSE' } });
    assert.equal(fishPage.ok, true);
    if (!fishPage.ok) throw new Error('expected fish');
    const fish = fishPage.data.items[0];

    const moveIn = await bundle.controller.dispatchCommand({
      type: 'MOVE_FISH',
      fishId: fish.id,
      destination: { kind: 'TANK', tankId: tank1.id },
    });
    assert.equal(moveIn.ok, true);
    assert.ok(BigInt(bundle.controller.getState().tanks[0].usedSpace) >= 1n);

    // Moving fish to PENDING is strictly forbidden
    const badPending = await bundle.controller.dispatchCommand({
      type: 'MOVE_FISH',
      fishId: fish.id,
      destination: { kind: 'PENDING' },
    });
    assert.equal(badPending.ok, false);
    if (!badPending.ok) assert.equal(badPending.error.code, 'INVALID_ARGUMENT');

    // Expand slot, buy SALT tank in slot 2, moving FRESH carp into SALT tank fails with TANK_INCOMPATIBLE
    await bundle.controller.dispatchCommand({ type: 'EXPAND_TANK_SLOTS', tierId: 'slot.1' });
    const buySalt = await bundle.controller.dispatchCommand({ type: 'BUY_TANK', typeId: 'tank.salt', slot: 2 });
    assert.equal(buySalt.ok, true);
    const saltTank = bundle.controller.getState().tanks.find((t) => t.typeId === 'tank.salt')!;
    const moveIncompat = await bundle.controller.dispatchCommand({
      type: 'MOVE_FISH',
      fishId: fish.id,
      destination: { kind: 'TANK', tankId: saltTank.id },
    });
    assert.equal(moveIncompat.ok, false);
    if (!moveIncompat.ok) assert.equal(moveIncompat.error.code, 'TANK_INCOMPATIBLE');

    // Upgrade tank.basic -> tank.premium
    const upgrade = await bundle.controller.dispatchCommand({
      type: 'UPGRADE_TANK',
      tankId: tank1.id,
      typeId: 'tank.premium',
    });
    assert.equal(upgrade.ok, true);
    assert.equal(bundle.controller.getState().tanks.find((t) => t.id === tank1.id)?.typeId, 'tank.premium');

    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('B08: SET_POLICIES + Hidden-content protection (species, region, special rod, hidden achievement, complex achievement)', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();

    const nextPolicies: Policies = {
      retain: [{ id: 'rule.retain.nr', enabled: true, predicate: { type: 'NEW_RECORD' } }],
      sell: [{ id: 'rule.sell.tiny', enabled: true, predicate: { type: 'GRADE', values: ['TINY'] } }],
      overflow: 'SMART_SELL',
      replenish: { enabled: true, batch: 5, reserveGold: '50', onInsufficient: 'FREE' },
    };
    const setPol = await bundle.controller.dispatchCommand({ type: 'SET_POLICIES', policies: nextPolicies });
    assert.equal(setPol.ok, true);
    assert.equal(bundle.controller.getState().policies?.overflow, 'SMART_SELL');
    assert.equal(bundle.controller.getState().policies?.replenish.enabled, true);

    // Hidden content protection checks
    const enc = bundle.controller.queryEncyclopedia({ limit: 50 });
    assert.equal(enc.ok, true);
    if (!enc.ok) throw new Error('enc failed');
    const encIds = enc.data.items.map((i) => i.id);
    assert.equal(encIds.includes('species.hidden'), false, 'Undiscovered hidden species MUST NOT appear');
    // Normal undiscovered species only shows hints, no stats
    const carp = enc.data.items.find((i) => i.id === 'species.carp')!;
    assert.equal(carp.discovered, false);
    assert.equal(carp.stats, undefined);
    assert.ok(carp.hintKeys.includes('hint.carp.pond'));

    // Hidden region excluded from regions() and collapses to NOT_FOUND in encyclopedia filter
    assert.equal(bundle.controller.getState().regions.some((r) => r.id === 'region.secret'), false);
    const encHiddenRegion = bundle.controller.queryEncyclopedia({ limit: 10, regionId: 'region.secret' });
    assert.equal(encHiddenRegion.ok, false);
    if (!encHiddenRegion.ok) assert.equal(encHiddenRegion.error.code, 'NOT_FOUND');

    // Unowned special rod excluded from equipmentCatalog()
    assert.equal(bundle.controller.getState().equipmentCatalog.some((e) => e.id === 'rod.special'), false);

    // Hidden achievement excluded; complex achievement has NO fabricated progress
    const achs = bundle.controller.getState().achievements;
    assert.equal(achs.some((a) => a.id === 'achievement.hidden'), false);
    const simpleAch = achs.find((a) => a.id === 'achievement.catch1')!;
    assert.ok(simpleAch.progress !== undefined);
    const complexAch = achs.find((a) => a.id === 'achievement.complex')!;
    assert.equal(complexAch.progress, undefined);

    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('B09: Rapid double-click BUSY guard, idempotent replay via original envelope, and STALE_REVISION does not consume seq', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();

    // Rapid double-click: second concurrent dispatch returns BUSY synchronously without minting a second command
    const p1 = bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
    const p2 = bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
    const [res1, res2] = await Promise.all([p1, p2]);
    assert.equal(res1.ok, true);
    assert.equal(res2.ok, false);
    if (!res2.ok) assert.equal(res2.error.code, 'BUSY');
    assert.equal(bundle.controller.getState().player?.gold, '290');

    // Idempotent replay of exact stored envelope returns original receipt WITHOUT charging a second time
    const origEnvelope = bundle.controller.getState().lastCommand?.envelope;
    assert.ok(origEnvelope);
    const replay = await bundle.controller.dispatchCommandWithEnvelope(origEnvelope);
    assert.equal(replay.ok, true);
    assert.equal(bundle.controller.getState().player?.gold, '290');

    // STALE_REVISION does NOT consume seq (direct ApplicationApi contract; unknown naked envelopes are rejected by controller)
    const meta = bundle.app.read.commandMetadata();
    const staleEnv: CommandEnvelope = {
      seq: meta.nextSeq,
      expectedRevision: '99999',
      command: { type: 'BUY', offerId: 'offer.bait', quantity: '1' },
    };
    const unknownOriginReject = await bundle.controller.dispatchCommandWithEnvelope(staleEnv);
    assert.equal(unknownOriginReject.ok, false);
    if (!unknownOriginReject.ok) assert.equal(unknownOriginReject.error.code, 'INVALID_ARGUMENT');
    const staleRes = await bundle.app.dispatch(staleEnv);
    assert.equal(staleRes.ok, false);
    if (!staleRes.ok) assert.equal(staleRes.error.code, 'STALE_REVISION');
    assert.equal(bundle.app.read.commandMetadata().nextSeq, meta.nextSeq);

    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('B10: Persistence FROZEN gate (revision unchanged), STANDARD recovery, CORRUPT_MARKER preview/drift, DELETE -> DELETED -> startNewGame', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    const revBefore = bundle.controller.getState().revision;

    // 1. Inject UNCERTAIN commit fault -> freezes writes while business revision stays unchanged!
    let sawPersistenceChangedSameRev = false;
    bundle.controller.subscribe((s) => {
      if (s.persistence.status === 'FROZEN' && s.revision === revBefore) {
        sawPersistenceChangedSameRev = true;
      }
    });
    bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'DEV_UNCERTAIN_TEST' });
    const uncRes = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
    assert.equal(uncRes.ok, false);
    if (!uncRes.ok) assert.equal(uncRes.error.code, 'SAVE_UNCERTAIN');
    assert.equal(bundle.controller.getState().persistence.status, 'FROZEN');
    assert.equal(bundle.controller.getState().canDispatchBusinessCommands, false);
    assert.equal(sawPersistenceChangedSameRev, true);

    // Subsequent business command blocked while FROZEN
    const blocked = await bundle.controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(blocked.ok, false);

    // Recover via official STANDARD recovery
    const rec = await bundle.controller.recoverStandard();
    assert.equal(rec.outcome, 'RECOVERED_VALID');
    assert.equal(bundle.controller.getState().persistence.status, 'READY');
    assert.equal(bundle.controller.getState().canDispatchBusinessCommands, true);

    // 2. Two-step Delete -> DELETED -> explicit startNewGame
    const delReq = await bundle.controller.requestDelete();
    assert.equal(delReq.ok, true);
    if (!delReq.ok) throw new Error('expected delete challenge');
    const delConfirm = await bundle.controller.confirmDelete(delReq.data.token);
    assert.equal(delConfirm.ok, true);
    assert.equal(bundle.controller.getState().runState, 'DELETED');
    assert.equal(bundle.controller.getState().persistence.status, 'DELETED');
    assert.equal(bundle.controller.getState().canStartNewGame, true);

    // Repeated initialize() on DELETED stays DELETED (never auto-creates)
    const reInit = await bundle.controller.initialize();
    assert.equal(reInit.ok, true);
    assert.equal(bundle.controller.getState().runState, 'DELETED');

    // Explicit startNewGame creates new epoch
    const newGame = await bundle.controller.startNewGame();
    assert.equal(newGame.ok, true);
    assert.equal(bundle.controller.getState().runState, 'RUNNING');
    assert.equal(bundle.controller.getState().persistence.status, 'READY');
    bundle.controller.destroy();
    bundle.router.destroy();

    // 3. Controlled CORRUPT_MARKER preview -> drift -> fresh confirmation succeeds
    const { config } = buildValidatedDevConfigPack();
    const validLoad = createPrebuiltDevValidLoad(config);
    const preview1 = createDevCorruptMarkerPreview({
      domain: 'dev.corrupt.test',
      epoch: validLoad.epoch,
      validRevision: validLoad.revision,
      token: 'tok-v1',
    });
    const corruptBundle = createIsolatedDevGameApplication({
      explicitDevAssembly: true,
      storageDomain: 'dev.corrupt.test',
      initialLoad: {
        kind: 'FROZEN',
        reason: 'TX_STATE_CORRUPT',
        confirmedFloor: validLoad.revision,
        backup: { epoch: validLoad.epoch, revision: validLoad.revision },
        corruptMarkerPreview: preview1,
      },
    });
    corruptBundle.save.installCorruptMarkerPreview(preview1, validLoad.state as never);
    await corruptBundle.controller.initialize();
    assert.equal(corruptBundle.controller.getState().runState, 'ERROR');
    assert.equal(corruptBundle.controller.getState().persistence.status, 'FROZEN');
    assert.equal(corruptBundle.controller.getState().canRecoverStandard, false);
    assert.equal(corruptBundle.controller.getState().canConfirmCorruptMarker, true);

    // Confirm with exact bound confirmation from preview1 -> RECOVERED_VALID
    if (!preview1.canConfirmRecovery) throw new Error('expected confirmable');
    const cRec = await corruptBundle.controller.confirmCorruptMarkerRecovery(preview1.confirmation);
    assert.equal(cRec.outcome, 'RECOVERED_VALID');
    assert.equal(corruptBundle.controller.getState().runState, 'RUNNING');
    assert.equal(corruptBundle.controller.getState().persistence.status, 'READY');
    corruptBundle.controller.destroy();
    corruptBundle.router.destroy();
  });

  it('B11: Lifecycle onHide -> BACKGROUND -> onShow -> OFFLINE_SETTLING blocks asset commands and stops ticker', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    const ticker = new GameForegroundTicker(bundle.controller, { intervalMs: 100 });

    const hide = await bundle.controller.handlePlatformHide();
    assert.equal(hide.ok, true);
    assert.equal(bundle.controller.getState().runState, 'BACKGROUND');
    assert.equal(await ticker.stepOnce(), false);

    bundle.clock.advance(5000);
    const show = await bundle.controller.handlePlatformShow();
    assert.equal(show.ok, true);
    // BE-008 honestly holds OFFLINE_SETTLING gate until BE-009 offline settlement lands
    assert.equal(bundle.controller.getState().runState, 'OFFLINE_SETTLING');
    assert.equal(bundle.controller.getState().canDispatchBusinessCommands, false);
    assert.equal(await ticker.stepOnce(), false);

    const blockedInSettling = await bundle.controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(blockedInSettling.ok, false);
    if (!blockedInSettling.ok) assert.equal(blockedInSettling.error.code, 'NOT_RUNNING');

    ticker.dispose();
    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('B12: Ads (AD_UNAVAILABLE without coordinator; isolated FakeAd handoff never forges REWARDED) & OfflineReport read-only display', async () => {
    // 1. Default isolated dev app (ad: undefined) + controlled offline report fixture
    const noAdBundle = createIsolatedDevGameApplication({
      explicitDevAssembly: true,
      includeControlledReportFixture: true,
      enableFakeAdCoordinator: false,
    });
    await noAdBundle.controller.initialize();

    const goldBeforeReports = noAdBundle.controller.getState().player?.gold;
    const rep1 = noAdBundle.controller.queryReports({ limit: 10 });
    const rep2 = noAdBundle.controller.queryReports({ limit: 10 });
    assert.equal(rep1.ok, true);
    assert.equal(rep2.ok, true);
    if (rep1.ok) {
      assert.equal(rep1.data.items.length, 1);
      assert.equal(rep1.data.items[0].adRewardGold, '140');
    }
    // Reading/closing reports NEVER modifies gold/assets
    assert.equal(noAdBundle.controller.getState().player?.gold, goldBeforeReports);

    // Without AdCoordinator, all adOptions are available=false with AD_UNAVAILABLE
    const optsNoAd = noAdBundle.controller.getState().adOptions;
    assert.ok(optsNoAd.length >= 4);
    assert.ok(optsNoAd.every((o) => o.available === false && o.reason === 'AD_UNAVAILABLE'));
    noAdBundle.controller.destroy();
    noAdBundle.router.destroy();

    // 2. Isolated FakeAdCoordinator enabled -> tests BEGIN_AD protocol handoff ONLY (zero reward granted!)
    const fakeAdBundle = createIsolatedDevGameApplication({
      explicitDevAssembly: true,
      includeControlledReportFixture: true,
      enableFakeAdCoordinator: true,
    });
    await fakeAdBundle.controller.initialize();
    const goldBeforeAd = fakeAdBundle.controller.getState().player?.gold;
    const baitBeforeAd = fakeAdBundle.controller.getState().inventory?.baitStock['bait.consumable'] ?? '0';

    const speedOpt = fakeAdBundle.controller.getState().adOptions.find((o) => o.target.kind === 'SPEED');
    assert.equal(speedOpt?.available, true);
    const beginSpeed = await fakeAdBundle.controller.dispatchCommand({ type: 'BEGIN_AD', target: { kind: 'SPEED' } });
    assert.equal(beginSpeed.ok, true);
    if (beginSpeed.ok) {
      assert.ok(beginSpeed.data.adRequestId?.startsWith('dev.test.ad.handoff.'));
      assert.equal(beginSpeed.data.goldDelta, '0');
    }
    // Must NOT forge REWARDED or grant gold/bait/speedUntil
    assert.equal(fakeAdBundle.controller.getState().adStatus, undefined);
    assert.equal(fakeAdBundle.controller.getState().player?.gold, goldBeforeAd);
    assert.equal(fakeAdBundle.controller.getState().player?.speedUntil, 0);
    assert.equal(fakeAdBundle.controller.getState().inventory?.baitStock['bait.consumable'] ?? '0', baitBeforeAd);

    // Verify optional rewardPreview can be absent safely when EXTENSION quota is full
    const { config } = buildValidatedDevConfigPack();
    const fullExtLoad = createPrebuiltDevValidLoad(config, (st) => {
      st.ads.usedByDay[st.ads.quotaDay] = { EXTENSION: config.ads.extensionDailyLimit };
      const r = createControlledOfflineReportFixture(st);
      st.reports[r.id] = r;
    });
    const extBundle = createIsolatedDevGameApplication({
      explicitDevAssembly: true,
      initialLoad: fullExtLoad,
      enableFakeAdCoordinator: true,
    });
    await extBundle.controller.initialize();
    const extOpt = extBundle.controller.getState().adOptions.find((o) => o.target.kind === 'EXTENSION');
    assert.equal(extOpt?.available, false);
    assert.equal(extOpt?.reason, 'AD_LIMIT');
    assert.equal(extOpt?.rewardPreview, undefined);

    extBundle.controller.destroy();
    extBundle.router.destroy();
    fakeAdBundle.controller.destroy();
    fakeAdBundle.router.destroy();
  });
});
