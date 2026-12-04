/**
 * BE-008 read-layer acceptance: Q-T01..Q-T04 plus the formal query surface.
 * Queries must be pure projections with hidden-content filtering, BigInt-safe
 * ordering and cursor pagination bound to revision and filters.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConfigSnapshot, GameState, ReadApi, OfflineReport } from '@idle-fishing/contracts';
import { createReadApi } from '../../../packages/game-application/src/index.ts';
import { natFromBigInt, natToBigInt } from '../../../packages/game-core/src/math/nat.ts';
import { settleAttempt } from '../../../packages/game-core/src/engine/index.ts';
import { nextLevelXp } from '../../../packages/game-core/src/models/index.ts';
import {
  advanceBy, commandConfig, expectCommand, fightingState, freshState, installFish, preparingState,
  selectionFor, waitingState, versionsFor, unwrap,
} from './fixtures.ts';
import { nextTerminal, terminalState } from '../be-007/fixtures.ts';

function deep<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function readFor(
  state: GameState, cfg: ConfigSnapshot, revisionForPersistence = '1',
  adCapability?: (target: import('@idle-fishing/contracts').AdTarget) => boolean,
): ReadApi {
  return createReadApi({
    state: () => state,
    config: () => cfg,
    runState: () => 'RUNNING',
    persistence: () => ({
      status: 'READY', identity: { generation: '1', epoch: state.saveEpoch }, revision: revisionForPersistence,
    }),
    nextSeq: () => natFromBigInt(natToBigInt(state.lastClientCommandSeq) + 1n),
    ...(adCapability === undefined ? {} : { adCapability }),
  });
}

function sampleState(cfg: ConfigSnapshot): GameState {
  const state = preparingState(cfg);
  installFish(state, cfg, { id: 'extra.a', weightG: 60, catchAt: state.cursorMs - 500 });
  installFish(state, cfg, { id: 'extra.b', weightG: 140, catchAt: state.cursorMs - 400 });
  return state;
}

// ---------------------------------------------------------------------------
// Q-T01: pure reads have no side effects
// ---------------------------------------------------------------------------

test('Q-T01 one hundred queries leave the authority state, revision and saves untouched', () => {
  const cfg = commandConfig();
  const state = sampleState(cfg);
  const before = deep(state);
  const read = readFor(state, cfg);
  for (let round = 0; round < 100; round += 1) {
    read.player();
    read.fishing();
    read.policies();
    read.inventory();
    assert.ok(read.fish({ limit: 2, sort: 'PRICE_DESC' }).ok);
    assert.ok(read.encyclopedia({ limit: 2 }).ok);
    read.regions();
    read.offers();
    read.achievements();
    read.discoveries();
    read.tanks();
    read.tankCatalog();
    read.statistics();
    read.adOptions();
    read.adStatus();
    read.admission(selectionFor(cfg));
    read.equipmentCatalog();
    read.commandMetadata();
    read.persistence();
  }
  assert.deepEqual(state, before, 'queries never mutated the authoritative state');
  assert.equal(state.stateRevision, before.stateRevision);

  const page = read.fish({ limit: 2, sort: 'TIME_DESC' });
  assert.ok(page.ok);
  page.data.items[0].weightG = 999_999;
  const again = read.fish({ limit: 2, sort: 'TIME_DESC' });
  assert.ok(again.ok);
  assert.notEqual(again.data.items[0].weightG, 999_999, 'returned objects are independent copies');
});

// ---------------------------------------------------------------------------
// Q-T02: hidden information never leaks
// ---------------------------------------------------------------------------

test('Q-T02 hidden species, locked giants and failed attempts stay undisclosed', () => {
  const cfg = commandConfig();

  const fighting = fightingState(cfg);
  const locked = fighting.fishing.attempt!;
  locked.fish = { ...locked.fish!, speciesId: 'species.hidden', weightG: 190, grade: 'RECORD' };
  const read = readFor(fighting, cfg);
  const fishing = JSON.stringify(read.fishing());
  assert.equal(fishing.includes('species.hidden'), false);
  assert.equal(fishing.includes('190'), false);
  assert.equal(fishing.includes('RECORD'), false);
  const encyclopedia = read.encyclopedia({ limit: 50 });
  assert.ok(encyclopedia.ok);
  assert.equal(encyclopedia.data.items.some((item) => item.id === 'species.hidden'), false);
  const hiddenView = encyclopedia.data.items.find((item) => item.id === 'species.abyss');
  assert.ok(hiddenView, 'normal-but-undiscovered species are listed without stats');
  assert.equal(hiddenView!.discovered, false);
  assert.equal(hiddenView!.stats, undefined);
  assert.deepEqual(hiddenView!.hintKeys, cfg.species['species.abyss'].habitHintKeys);
  const records = read.records({ limit: 10 });
  assert.ok(records.ok);
  assert.equal(records.data.total, 0, 'no record exists during an attempt');
  assert.equal(read.fish({ limit: 10, sort: 'TIME_DESC' }).ok, true);

  const failureTerminal = terminalState(cfg, { outcome: 'FAILURE', failure: 'HOOK' });
  const failed = unwrap(settleAttempt(failureTerminal, failureTerminal.fishing.attempt!.id, versionsFor(cfg))).state;
  const failedRead = readFor(failed, cfg);
  const failedEncyclopedia = failedRead.encyclopedia({ limit: 50 });
  assert.ok(failedEncyclopedia.ok);
  assert.equal(failedEncyclopedia.data.items.some((item) => item.id === 'species.hidden'), false);
  assert.equal(failedRead.statistics().counts.successes, '0');
});

test('Q-T02 settled success of the normal species reveals only that species', () => {
  const cfg = commandConfig();
  const settled = preparingState(cfg);
  const read = readFor(settled, cfg);
  const encyclopedia = read.encyclopedia({ limit: 50 });
  assert.ok(encyclopedia.ok);
  const carp = encyclopedia.data.items.find((item) => item.id === 'species.carp');
  assert.ok(carp);
  assert.equal(carp!.discovered, true);
  assert.ok(carp!.stats);
  assert.equal(encyclopedia.data.items.some((item) => item.id === 'species.hidden'), false);
});

// ---------------------------------------------------------------------------
// Q-T03: cursor pagination
// ---------------------------------------------------------------------------

function fishState(cfg: ConfigSnapshot): GameState {
  const state = freshState(cfg);
  installFish(state, cfg, { id: 'fish.d', weightG: 60, catchAt: state.cursorMs + 40 });
  installFish(state, cfg, { id: 'fish.c', weightG: 80, catchAt: state.cursorMs + 30 });
  installFish(state, cfg, { id: 'fish.b', weightG: 100, catchAt: state.cursorMs + 20 });
  installFish(state, cfg, { id: 'fish.a', weightG: 120, catchAt: state.cursorMs + 10 });
  installFish(state, cfg, { id: 'fish.e', weightG: 140, catchAt: state.cursorMs + 50 });
  return state;
}

test('Q-T03 limit=2 pages are stable without duplicates or omissions for every order', () => {
  const cfg = commandConfig();
  const state = fishState(cfg);
  const read = readFor(state, cfg);
  const expected = {
    TIME_DESC: ['fish.e', 'fish.d', 'fish.c', 'fish.b', 'fish.a'],
    WEIGHT_DESC: ['fish.e', 'fish.a', 'fish.b', 'fish.c', 'fish.d'],
    PRICE_DESC: ['fish.e', 'fish.a', 'fish.b', 'fish.c', 'fish.d'],
  } as const;
  for (const sort of ['TIME_DESC', 'WEIGHT_DESC', 'PRICE_DESC'] as const) {
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 5; page += 1) {
      const result = read.fish({ limit: 2, sort, ...(cursor === undefined ? {} : { cursor }) });
      assert.ok(result.ok, JSON.stringify(result));
      assert.equal(result.data.total, 5);
      seen.push(...result.data.items.map((item) => item.id));
      if (result.data.nextCursor === undefined) break;
      cursor = result.data.nextCursor;
    }
    assert.deepEqual(seen, expected[sort]);
  }
});

test('Q-T03 cursors reject tampering, filter changes, sort changes and stale revisions', () => {
  const cfg = commandConfig();
  const state = fishState(cfg);
  const read = readFor(state, cfg);
  const first = read.fish({ limit: 2, sort: 'TIME_DESC' });
  assert.ok(first.ok);
  const cursor = first.data.nextCursor!;

  assert.equal(read.fish({ limit: 2, sort: 'TIME_DESC', cursor: 'not-base64?' }).ok, false);
  const filterChanged = read.fish({ limit: 2, sort: 'TIME_DESC', cursor, speciesId: 'species.carp' });
  assert.equal(filterChanged.ok, false);
  if (!filterChanged.ok) assert.equal(filterChanged.error.code, 'INVALID_ARGUMENT');
  const sortChanged = read.fish({ limit: 2, sort: 'WEIGHT_DESC', cursor });
  assert.equal(sortChanged.ok, false);
  if (!sortChanged.ok) assert.equal(sortChanged.error.code, 'INVALID_ARGUMENT');
  assert.equal(read.fish({ limit: 0, sort: 'TIME_DESC' }).ok, false);
  assert.equal(read.fish({ limit: 999, sort: 'TIME_DESC' }).ok, false);

  state.stateRevision = natFromBigInt(natToBigInt(state.stateRevision) + 1n);
  const stale = read.fish({ limit: 2, sort: 'TIME_DESC', cursor });
  assert.equal(stale.ok, false);
  if (!stale.ok) assert.equal(stale.error.code, 'STALE_REVISION');
});

test('Q-T03 PRICE_DESC orders huge Nat prices as BigInt and breaks ties by time then ID', () => {
  const huge = commandConfig((raw) => {
    raw.species['species.carp'].price.baseGold = '100000000000000000000';
    raw.species['species.carp'].price.weightExponent = 1;
  });
  const state = fishState(huge);
  const read = readFor(state, huge);
  const page = read.fish({ limit: 10, sort: 'PRICE_DESC' });
  assert.ok(page.ok);
  const prices = page.data.items.map((item) => BigInt(item.saleGold));
  for (let index = 1; index < prices.length; index += 1) {
    assert.ok(prices[index - 1] >= prices[index], 'big-integer price order');
  }
  assert.ok(prices[0] > 9_007_199_254_740_992n, 'prices exceed the double-safe range');

  const tied = commandConfig((raw) => {
    raw.species['species.carp'].price.weightExponent = 0;
  });
  const tieState = freshState(tied);
  for (const id of ['fish.z', 'fish.a', 'fish.m']) {
    installFish(tieState, tied, { id, weightG: 60, catchAt: tieState.cursorMs + 10 });
  }
  const tieRead = readFor(tieState, tied);
  const tiedPage = tieRead.fish({ limit: 10, sort: 'PRICE_DESC' });
  assert.ok(tiedPage.ok);
  assert.deepEqual(tiedPage.data.items.map((item) => item.id), ['fish.a', 'fish.m', 'fish.z']);
});

// ---------------------------------------------------------------------------
// Q-T04: archives, sales and legal trimming boundaries
// ---------------------------------------------------------------------------

test('Q-T04 sold fish keep archives while referenced; a trimmed ordinary archive is NOT_FOUND', () => {
  const cfg = commandConfig();
  const state = preparingState(cfg);
  const read = readFor(state, cfg);
  const held = Object.values(state.fish)[0];
  const archive = read.fishArchive(held.archiveId);
  assert.ok(archive.ok);
  const viaFishId = read.fishArchive(held.id);
  assert.ok(viaFishId.ok);
  assert.deepEqual(viaFishId.data, archive.data);
  assert.deepEqual(Object.keys(archive.data).sort(), [
    'biteAt', 'catchAt', 'catchEnvironment', 'colorId', 'environment', 'fishId', 'flags', 'grade', 'id',
    'level', 'selection', 'speciesId', 'stats', 'version', 'weightG',
  ]);
  assert.equal(JSON.stringify(archive.data).includes('successProbability'), false);
  assert.equal(JSON.stringify(archive.data).includes('plannedFish'), false);

  const sold = expectCommand(state, cfg, { type: 'SELL_FISH', fishIds: [held.id], confirmProtected: false }).state;
  const afterSale = readFor(sold, cfg);
  assert.ok(afterSale.fishArchive(held.archiveId).ok, 'record/archive references keep the archive');

  const extra = deep(sold);
  installFish(extra, cfg, { id: 'fish.plain', weightG: 60, catchAt: extra.cursorMs });
  const extraArchiveId = extra.fish['fish.plain'].archiveId;
  const trimmed = expectCommand(extra, cfg, { type: 'SELL_FISH', fishIds: ['fish.plain'], confirmProtected: false }).state;
  delete trimmed.archives[extraArchiveId];
  const trimmedRead = readFor(trimmed, cfg);
  const gone = trimmedRead.fishArchive(extraArchiveId);
  assert.equal(gone.ok, false);
  if (!gone.ok) assert.equal(gone.error.code, 'NOT_FOUND');
  assert.ok(trimmedRead.fishArchive(held.archiveId).ok);
});

// ---------------------------------------------------------------------------
// Query surface details
// ---------------------------------------------------------------------------

test('player, policies and inventory expose whitelisted projections', () => {
  const cfg = commandConfig();
  const state = sampleState(cfg);
  const read = readFor(state, cfg);
  const player = read.player();
  assert.equal(player.revision, state.stateRevision);
  assert.equal(player.level, state.level);
  assert.equal(player.nextXp, nextLevelXp(state.level, cfg));
  assert.equal(player.gold, state.gold);
  assert.equal(player.offlineAllowanceMs, 28_800_000);
  assert.equal(player.paidResetCost, '1000');
  assert.equal(player.freeResetAvailable, true);
  assert.deepEqual(player.allocated, state.allocated);
  const rules = read.policies();
  rules.retain.push({ id: 'mutated', enabled: true, predicate: { type: 'SPECIES', ids: [] } });
  assert.deepEqual(read.policies().retain, [], 'policies are deep copies');
  const inventory = read.inventory();
  assert.equal(inventory.capacity, 20);
  assert.equal(inventory.warehouseTierId, state.warehouseTierId);
  assert.equal(inventory.count, Object.values(state.fish).filter((fish) => fish.owner.kind === 'WAREHOUSE').length);
});

test('regions and offers apply public filtering, eligibility and admission reasons', () => {
  const cfg = commandConfig();
  let state = freshState(cfg);
  const read = readFor(state, cfg);
  const regions = read.regions();
  assert.deepEqual(regions.map((region) => region.id), ['region.pond', 'region.river']);
  const river = regions.find((region) => region.id === 'region.river')!;
  assert.equal(river.unlocked, false);
  assert.equal(river.eligible, false);
  assert.equal(river.cost, '50');
  assert.deepEqual(river.positions.map((position) => position.id), ['position.river.bank']);
  const pond = regions.find((region) => region.id === 'region.pond')!;
  assert.equal(pond.unlocked, true);
  assert.equal(pond.positions[0].admitted, true);

  state = preparingState(cfg);
  const unlocked = readFor(state, cfg).regions().find((region) => region.id === 'region.river')!;
  assert.equal(unlocked.eligible, true, 'a satisfied condition marks the region eligible');
  assert.equal(unlocked.unlocked, false);

  const offers = read.offers();
  assert.deepEqual(offers.map((offer) => offer.id), ['offer.bait', 'offer.line.plus', 'offer.reusable', 'offer.rod.plus']);
  const rodOffer = offers.find((offer) => offer.id === 'offer.rod.plus')!;
  assert.equal(rodOffer.owned, false);
  assert.equal(rodOffer.eligible, true);
  assert.equal(rodOffer.canAfford, true);
  assert.equal(rodOffer.price, '80');
});

test('equipmentCatalog hides unowned special rods and reports bait stock semantics', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  state.baitStock['bait.consumable'] = '3';
  const read = readFor(state, cfg);
  const catalog = read.equipmentCatalog();
  const ids = catalog.map((item) => item.id);
  assert.equal(ids.includes('rod.special'), false, 'hidden special content is not exposed before ownership');
  assert.ok(ids.includes('rod.basic'));
  assert.ok(ids.includes('line.basic'));
  const free = catalog.find((item) => item.id === 'bait.free')!;
  assert.equal(Object.prototype.hasOwnProperty.call(free, 'stock'), false, 'free bait has no finite stock');
  const consumable = catalog.find((item) => item.id === 'bait.consumable')!;
  assert.equal(consumable.stock, '3');
  const reusable = catalog.find((item) => item.id === 'bait.reusable')!;
  assert.equal(reusable.owned, false);
  const kinds = catalog.map((item) => item.kind);
  assert.deepEqual(kinds, [...kinds].sort((a, b) => {
    const rank = { ROD: 0, LINE: 1, BAIT: 2 } as const;
    return rank[a] - rank[b];
  }));
});

test('admission collapses unknown and undisclosed references to the same NOT_FOUND answer', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  const read = readFor(state, cfg);
  const allowed = read.admission(selectionFor(cfg));
  assert.equal(allowed.allowed, true);
  const unknownRegion = read.admission({ ...selectionFor(cfg), regionId: 'region.unknown' });
  assert.equal(unknownRegion.allowed, false);
  assert.deepEqual(unknownRegion.reasons, ['NOT_FOUND']);
  const unknownPosition = read.admission({ ...selectionFor(cfg), positionId: 'position.unknown' });
  assert.deepEqual(unknownPosition.reasons, ['NOT_FOUND']);
  const lockedRegion = read.admission({
    ...selectionFor(cfg), regionId: 'region.river', positionId: 'position.river.bank',
  });
  assert.equal(lockedRegion.allowed, false);
  assert.ok(lockedRegion.reasons.includes('LOCKED'));
});

test('records, history, achievements, discoveries and statistics are whitelisted projections', () => {
  const cfg = commandConfig((raw) => {
    raw.achievements['achievement.level3'] = {
      id: 'achievement.level3', nameKey: 'name.achievement.level3', visibility: 'NORMAL',
      condition: { type: 'LEVEL', min: '3' }, rewardId: 'reward.missing',
    };
    raw.rewards['reward.missing'] = { id: 'reward.missing', items: [] };
    raw.achievements['achievement.hidden'] = {
      id: 'achievement.hidden', nameKey: 'name.achievement.hidden', visibility: 'HIDDEN',
      condition: { type: 'LEVEL', min: '99' }, rewardId: 'reward.missing',
    };
  });
  const state = preparingState(cfg);
  const read = readFor(state, cfg);
  const records = read.records({ limit: 50 });
  assert.ok(records.ok);
  assert.equal(records.data.total, 5, 'five record scopes were established');
  const entry = records.data.items[0];
  assert.equal(Object.prototype.hasOwnProperty.call(entry, 'rewardBaselineG'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(entry, 'milestones'), false);
  const scopeKey = JSON.stringify(['species', 'species.carp']);
  const history = read.recordHistory({ limit: 10, scopeKey });
  assert.ok(history.ok);
  assert.deepEqual(history.data.items.map((item) => item.kind), ['MIN', 'MAX']);
  const achievements = read.achievements();
  const level3 = achievements.find((item) => item.id === 'achievement.level3')!;
  assert.equal(level3.completed, false);
  assert.deepEqual(level3.progress, { current: state.level, target: '3' });
  assert.equal(achievements.some((item) => item.id === 'achievement.hidden'), false);
  assert.deepEqual(read.discoveries(), []);
  const stats = read.statistics();
  assert.deepEqual(stats, state.stats);
  (stats.counts as { successes: string }).successes = '999';
  assert.equal(read.statistics().counts.successes, '1');
});

test('tanks and tankCatalog derive the exact aquarium geometry', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  state.tanks['tank.one'] = { id: 'tank.one', typeId: 'tank.basic', slot: 2 };
  installFish(state, cfg, { id: 'fish.tank', weightG: 199, catchAt: state.cursorMs, owner: { kind: 'TANK', tankId: 'tank.one' } });
  const read = readFor(state, cfg);
  const tanks = read.tanks();
  assert.equal(tanks.length, 1);
  assert.deepEqual(tanks[0], { id: 'tank.one', typeId: 'tank.basic', slot: 2, usedSpace: '5', totalSpace: '5', fishCount: 1 });
  const catalog = read.tankCatalog();
  assert.deepEqual(catalog.map((entry) => entry.id), [...catalog.map((entry) => entry.id)].sort());
  const basic = catalog.find((entry) => entry.id === 'tank.basic')!;
  assert.equal(basic.eligible, true);
  assert.deepEqual(basic.upgradeFromIds, []);
});

test('ad previews expose eligibility without spending quota or assets', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  const noCapability = readFor(state, cfg).adOptions();
  assert.equal(noCapability.every((option) => option.available === false), true,
    'an unknown platform capability never reports an executable ad');
  const read = readFor(state, cfg, '1', () => true);
  const options = read.adOptions();
  const speed = options.find((option) => option.target.kind === 'SPEED')!;
  assert.equal(speed.available, true);
  const extension = options.find((option) => option.target.kind === 'EXTENSION')!;
  assert.equal(extension.available, true);
  assert.equal(extension.rewardPreview, '1800000');
  const reset = options.find((option) => option.target.kind === 'RESET')!;
  assert.equal(reset.available, false);
  assert.equal(reset.reason, 'AD_UNAVAILABLE');
  assert.equal(state.ads.usedByDay[state.ads.quotaDay], undefined, 'previewing never consumes quota');
  assert.equal(read.adStatus(), undefined);

  const withReport = deep(state) as GameState;
  const report: OfflineReport = {
    id: `${state.saveEpoch}:report:1`, sessionId: `${state.saveEpoch}:offline:1`,
    startedAt: state.cursorMs, endedAt: state.cursorMs + 1000, deadline: state.cursorMs + 2000,
    acc: {
      fishingMs: 1000, pausedMs: 0, lostMs: 0, attempts: '1', completedAttempts: '1', successes: '1',
      failures: { STRENGTH: '0', HOOK: '0', LINE_PHYSICAL: '0', ROD_PHYSICAL: '0', LINE_OPERATION: '0', ROD_OPERATION: '0' },
      empty: '0', replacement: '0', xp: '10', levels: '0', goldIn: '20', goldOut: '10',
      newFishAutoSaleGold: '20', consumedBaitReferenceGold: '10', fishValueGold: '20',
      baitUsed: {}, baitBought: {}, baitOverflow: {}, highlightArchiveIds: [], discoveryIds: [], achievementIds: [],
    },
    adEligibleGold: '10', adRewardGold: '5', claimExpiresAt: state.cursorMs + 90_000_000, adClaimed: false,
    configVersion: cfg.version.configVersion,
  };
  withReport.reports[report.id] = report;
  const goldOptions = readFor(withReport, cfg, '1', () => true).adOptions()
    .filter((option) => option.target.kind === 'GOLD');
  assert.equal(goldOptions.length, 1);
  assert.equal(goldOptions[0].rewardPreview, '5');

  const exhausted = deep(state) as GameState;
  exhausted.ads.usedByDay[exhausted.ads.quotaDay] = { SPEED: 6 };
  const limited = readFor(exhausted, cfg, '1', () => true).adOptions()
    .find((option) => option.target.kind === 'SPEED')!;
  assert.equal(limited.available, false);
  assert.equal(limited.reason, 'AD_LIMIT');
});

test('fishing progress is a real work ratio clamps to 0..1 and exposes only public encounter keys', () => {
  const cfg = commandConfig();
  const idle = readFor(freshState(cfg), cfg).fishing();
  assert.equal(idle.progress, 0);
  assert.equal(idle.phase, 'IDLE');
  const waiting = readFor(waitingState(cfg), cfg).fishing();
  assert.equal(waiting.phase, 'WAITING');
  assert.ok(waiting.progress >= 0 && waiting.progress <= 1);
  assert.equal(waiting.progress > 0, true);
  const preparing = readFor(preparingState(cfg), cfg).fishing();
  assert.equal(preparing.phase, 'PREPARING');
  assert.ok(preparing.progress > 0 && preparing.progress <= 1, 'preparation work is a real ratio');
});

test('commandMetadata and persistence are independent projections', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  state.lastClientCommandSeq = '7';
  const read = readFor(state, cfg, '3');
  const meta = read.commandMetadata();
  assert.equal(meta.revision, state.stateRevision);
  assert.equal(meta.nextSeq, '8');
  assert.equal(meta.runState, 'RUNNING');
  const persistence = read.persistence();
  assert.equal(persistence.status, 'READY');
  if (persistence.status === 'READY') {
    assert.equal(persistence.revision, '3');
    persistence.revision = '999';
  }
  const fresh = read.persistence();
  assert.equal(fresh.status === 'READY' ? fresh.revision : '', '3');
});
