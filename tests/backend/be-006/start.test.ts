import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConfigSnapshot, FishInstance, GameConfig, GameState, OfflineAccumulator, VersionResolver } from '@idle-fishing/contracts';
import { environmentKey, initializeEnvironment, projectEnvironment } from '../../../packages/game-core/src/environment/index.ts';
import { businessDay, cancelAttempt, initializeState, pauseFishing, resumeFishing } from '../../../packages/game-core/src/engine/state.ts';
import { tryStart } from '../../../packages/game-core/src/engine/start.ts';
import { coreModels } from '../../../packages/game-core/src/models/index.ts';
import { configFixture, release } from '../be-003/fixtures.ts';

const consumed = 'bait.consumable';
const reusable = 'bait.reusable';
const seed = 89;

function resolver(config: ConfigSnapshot, newest = config): VersionResolver {
  return {
    get: (version) => version.configVersion === config.version.configVersion ? config : undefined,
    current: () => newest,
    getManifest: () => undefined,
  };
}

function initialize(config: ConfigSnapshot): GameState {
  return initializeState(config, { playerId: 'test.player', saveEpoch: 'test.epoch', rootSeed: seed, at: config.world.anchorRealMs });
}

function rawOfferedConfig(): GameConfig {
  const config = configFixture();
  config.offers['offer.bait'].priceGold = config.baits[consumed].referenceGold = '20';
  return config;
}

function offeredConfig(alter?: (config: GameConfig) => void): ConfigSnapshot {
  const config = rawOfferedConfig();
  alter?.(config);
  return release(config);
}

function addLake(raw: GameConfig): void {
  raw.regions['region.lake'] = {
    ...raw.regions[raw.initial.regionId], id: 'region.lake', nameKey: 'name.region.lake', eventIds: [],
    unlockCondition: { type: 'LEVEL', min: '2' },
  };
  raw.positions['position.lake.shore'] = {
    ...raw.positions[raw.initial.positionId], id: 'position.lake.shore', regionId: 'region.lake',
  };
  raw.populations['population.lake.carp'] = {
    ...raw.populations['population.pond.carp'], id: 'population.lake.carp', positionId: 'position.lake.shore',
  };
  raw.species['species.carp'].publicRegionIds.push('region.lake');
}

function consumableState(config: ConfigSnapshot): GameState {
  const state = initialize(config);
  state.gold = '100';
  state.fishing.enabled = true;
  state.fishing.selection.baitId = state.fishing.preferredBaitId = consumed;
  state.fishing.policies.replenish = { enabled: true, batch: 10, reserveGold: '20', onInsufficient: 'STOP' };
  return state;
}

function start(state: GameState, config: ConfigSnapshot, permit = true): GameState {
  const reply = tryStart(state, resolver(config), permit);
  assert.ok(reply.ok, JSON.stringify(reply));
  return reply.data;
}

function fish(id: string, owner: FishInstance['owner']): FishInstance {
  return {
    id, owner, archiveId: id, speciesId: 'species.carp', catchAt: 0, grade: 'NORMAL',
    colorId: 'normal', weightG: 1, rarityAtCatch: 'COMMON', manualLocked: false,
    flags: { firstSpecies: false, firstRegion: false, firstColor: false, newRecord: false },
  };
}

function attachOffline(state: GameState) {
  const acc: OfflineAccumulator = {
    fishingMs: 0, pausedMs: 0, lostMs: 0, attempts: '0', completedAttempts: '0', successes: '0',
    failures: { STRENGTH: '0', HOOK: '0', LINE_PHYSICAL: '0', ROD_PHYSICAL: '0', LINE_OPERATION: '0', ROD_OPERATION: '0' },
    empty: '0', replacement: '0', xp: '0', levels: '0', goldIn: '0', goldOut: '0',
    newFishAutoSaleGold: '0', consumedBaitReferenceGold: '0', fishValueGold: '0',
    baitUsed: {}, baitBought: {}, baitOverflow: {}, highlightArchiveIds: [], discoveryIds: [], achievementIds: [],
  };
  return state.offline = {
    id: 'test.epoch:offline:1', startedAt: state.cursorMs, allowanceMs: 100,
    deadline: state.cursorMs + 100, settledUntil: state.cursorMs, extensionMs: 0, acc,
  };
}

test('initializes a complete disabled candidate with world streams for every release region', () => {
  const config = offeredConfig(addLake);
  const state = initialize(config);
  const initial = config.initial;
  const at = config.world.anchorRealMs;
  const world = initializeEnvironment([config], { algorithm: 'XOSHIRO128SS_V1', streams: {} }, seed, at);
  assert.equal(state.cursorMs, at);
  assert.deepEqual(state.clock, { lastWallMs: at, highWaterMs: at });
  assert.equal(state.playerId, 'test.player');
  assert.equal(state.saveEpoch, 'test.epoch');
  assert.equal(state.rootSeed, seed);
  assert.deepEqual(state.version, config.version);
  assert.deepEqual([state.level, state.xpInLevel, state.totalXp, state.unspentPoints, state.totalPointsGranted, state.paidResets],
    ['1', '0', '0', '0', '0', '0']);
  assert.equal(state.freeResetsUsed, 0);
  assert.deepEqual(state.allocated, { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' });
  assert.deepEqual(state.ownedRods, [initial.rodId]);
  assert.deepEqual(state.ownedLines, [initial.lineId]);
  assert.deepEqual(state.ownedReusableBaits, []);
  assert.deepEqual(state.unlockedRegions, [initial.regionId]);
  assert.deepEqual(state.discoveredPositions, []);
  assert.deepEqual(state.fishing, {
    enabled: false, phase: 'IDLE', preferredBaitId: initial.freeBaitId,
    selection: { regionId: initial.regionId, positionId: initial.positionId, rodId: initial.rodId, lineId: initial.lineId, baitId: initial.freeBaitId },
    lastSelectionByRegion: {}, nextAttemptSeq: '1', lastTerminalAttemptSeq: '0',
    policies: { retain: [], sell: [], overflow: 'STOP', replenish: { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'STOP' } },
  });
  assert.deepEqual(state.rng, world.rng);
  assert.deepEqual(state.environment, world.environment);
  assert.ok(state.environment[environmentKey(config.version.configVersion, 'region.lake')]);
  assert.equal(state.gold, initial.gold);
  assert.equal(state.warehouseTierId, initial.warehouseTierId);
  assert.equal(state.slotTierId, initial.slotTierId);
  for (const empty of [state.baitStock, state.fish, state.tanks, state.reports, state.archives, state.records, state.discoveryLog,
    state.pity, state.stats.bySpecies, state.stats.byRegionSpecies, state.stats.dimensions]) assert.deepEqual(empty, {});
  for (const empty of [state.ledger, state.recentSettlements, state.discoveries, state.achievements, state.claims, state.cosmetics,
    state.recordHistory]) assert.deepEqual(empty, []);
  assert.equal(Object.values(state.stats.counts).length, 11);
  assert.equal(Object.values(state.stats.failureCounts).length, 6);
  assert.ok([...Object.values(state.stats.counts), ...Object.values(state.stats.failureCounts)].every((n) => n === '0'));
  assert.deepEqual([state.stateRevision, state.nextObjectSeq, state.lastClientCommandSeq], ['0', '1', '0']);
  assert.equal(state.offline, undefined);
  assert.equal(state.lastCommandReceipt, undefined);
  assert.deepEqual(state.ads, {
    speedUntil: 0, speedMultiplier: 1, nextOfflineExtensionMs: 0, quotaDay: businessDay(at),
    usedByDay: {}, lastTerminalSeq: '0', nextSeq: '1',
  });
  assert.deepEqual(start(state, config), state);
});

test('business day is a decimal ID with UTC+8 midnight rollover and safe integer inputs', () => {
  assert.equal(businessDay(0), '0');
  assert.equal(businessDay(57_599_999), '0');
  assert.equal(businessDay(57_600_000), '1');
  assert.equal(businessDay(Number.MAX_SAFE_INTEGER), ((BigInt(Number.MAX_SAFE_INTEGER) + 28_800_000n) / 86_400_000n).toString());
  assert.throws(() => businessDay(-1), { code: 'INVALID_ARGUMENT' });
});

test('permit, existing attempt, prepare and pause suppress consumption and resolver calls', () => {
  const config = offeredConfig();
  const base = consumableState(config);
  const unusedResolver: VersionResolver = {
    get: () => assert.fail('looked up inactive version'),
    current: () => assert.fail('looked up inactive version'),
    getManifest: () => assert.fail('looked up inactive manifest'),
  };
  const started = start(base, config);
  const attempt = started.fishing.attempt;
  assert.ok(attempt);
  const preparing = initialize(config);
  preparing.fishing.enabled = true;
  preparing.fishing.prepare = { cast: attempt.cast, work: attempt.work, outcome: 'EMPTY' };
  for (const [state, permit] of [[base, false], [started, true], [preparing, true], [pauseFishing(base, 'NO_BAIT'), true]] as const) {
    const before = structuredClone(state);
    const reply = tryStart(state, unusedResolver, permit);
    assert.ok(reply.ok);
    assert.deepEqual(reply.data, before);
    assert.deepEqual(state, before);
  }
});

test('existing consumable stock debits once, snapshots the active version, and preserves RNG and input', () => {
  const config = offeredConfig();
  const newer = offeredConfig((raw) => { raw.version.configVersion = 'cfg.newer'; });
  const state = consumableState(config);
  state.baitStock[consumed] = '2';
  const before = structuredClone(state);
  const reply = tryStart(state, resolver(config, newer), true);
  assert.ok(reply.ok, JSON.stringify(reply));
  const next = reply.data;
  const attempt = next.fishing.attempt;
  assert.ok(attempt);
  assert.equal(next.fishing.phase, 'CASTING');
  assert.equal(next.fishing.nextAttemptSeq, '2');
  assert.equal(next.fishing.lastTerminalAttemptSeq, '0');
  assert.equal(attempt.id, 'test.epoch:attempt:1');
  assert.equal(attempt.seq, '1');
  assert.equal(attempt.baitDebitKey, JSON.stringify(['bait', attempt.id]));
  assert.equal(attempt.phase, 'CASTING');
  assert.equal(attempt.activeElapsedMs, 0);
  assert.equal(attempt.settled, false);
  assert.deepEqual(attempt.cast, {
    version: config.version, selection: state.fishing.selection, startedAt: state.cursorMs, level: state.level,
    stats: coreModels.effectiveStats(config.attributes.initial, state.allocated, config.rods[config.initial.rodId].statBonus),
    requiredLineM: 5, baitReferenceGold: '20',
  });
  assert.deepEqual(attempt.work, { done: '0', required: coreModels.castWork(attempt.cast, config), activeMs: 0, emptyMs: 0 });
  assert.deepEqual([attempt.fish, attempt.fight, attempt.outcome], [undefined, undefined, undefined]);
  assert.equal(next.baitStock[consumed], '1');
  assert.equal(next.stats.counts.baitUsed, '1');
  assert.equal(next.stats.counts.attempts, '1');
  assert.equal(next.stats.dimensions[JSON.stringify(['baitUsed', 'bait', consumed])], '1');
  assert.equal(next.gold, state.gold);
  assert.deepEqual(next.ledger, []);
  assert.deepEqual(next.rng, state.rng);
  assert.deepEqual(state, before);
  next.fishing.selection.baitId = config.initial.freeBaitId;
  assert.equal(attempt.cast.selection.baitId, consumed);
  assert.deepEqual(state, before);
});

test('TX-T05 and TX-T06 buy a partial batch, debit one, and account to the active session only before deadline', () => {
  const config = offeredConfig();
  const state = consumableState(config);
  const offline = attachOffline(state);
  const before = structuredClone(state);
  const next = start(state, config);
  assert.equal(next.gold, '20');
  assert.equal(next.baitStock[consumed], '3');
  assert.equal(next.stats.counts.goldOut, '80');
  assert.equal(next.ledger.length, 1);
  assert.deepEqual(next.ledger[0], {
    id: 'test.epoch:gold:1', at: state.cursorMs, delta: '-80', balanceAfter: '20', reason: 'BAIT_BUY',
    configVersion: config.version.configVersion, attemptId: 'test.epoch:attempt:1', sessionId: offline.id,
  });
  assert.deepEqual(next.offline?.acc, {
    ...offline.acc, goldOut: '80', attempts: '1', consumedBaitReferenceGold: '20', baitBought: { [consumed]: '4' },
    baitUsed: { [consumed]: '1' },
  });
  assert.deepEqual(state, before);
  for (const cursorMs of [offline.deadline, offline.deadline + 1]) {
    const frozen = { ...state, cursorMs };
    assert.deepEqual(start(frozen, config), frozen);
  }
});

test('BUY checks the offer scope and persistent condition and subtracts the active same-bait ad reservation', () => {
  const config = offeredConfig((raw) => {
    raw.inventory.baitStockLimit = '4';
    raw.baits[consumed].adSupplyTier = 'advanced';
    raw.ads.baitSupply[consumed] = { count: '2', quotaGroup: 'bait', dailyLimit: 1 };
  });
  const state = consumableState(config);
  state.ads.nextSeq = '2';
  state.ads.request = {
    id: 'test.epoch:ad:1', seq: '1', status: 'SHOWING', target: { kind: 'BAIT', baitId: consumed },
    createdAt: state.cursorMs, expiresAt: state.cursorMs + 10, quotaDay: state.ads.quotaDay, quotaGroup: 'bait',
    configVersion: config.version.configVersion, reward: '2',
  };
  assert.equal(start(state, config).baitStock[consumed], '1');
  assert.equal(start({ ...state, cursorMs: state.ads.request.expiresAt }, config).baitStock[consumed], '1');
  // BE-010 D-18: CREATED/SHOWING/COMPLETED keep the reservation until a
  // terminal state; expiry no longer releases a pending reservation.
  assert.equal(start({ ...state, cursorMs: state.ads.request.expiresAt + 1 }, config).baitStock[consumed], '1');
  state.ads.request.status = 'COMPLETED';
  state.ads.request.completedAt = state.ads.request.expiresAt;
  assert.equal(start({ ...state, cursorMs: state.ads.request.expiresAt + 1 }, config).baitStock[consumed], '1');
  state.ads.request.status = 'FAILED';
  state.ads.lastTerminalSeq = '1';
  assert.equal(start(state, config).baitStock[consumed], '3');
  const filtered = offeredConfig((raw) => {
    raw.offers['offer.bait'].condition = { type: 'LEVEL', min: '2' };
  });
  const unavailable = consumableState(filtered);
  const paused = start(unavailable, filtered);
  assert.equal(paused.fishing.pauseReason, 'NO_BAIT');
  assert.equal(paused.gold, unavailable.gold);
  const outOfScope = offeredConfig((raw) => {
    addLake(raw);
    raw.offers['offer.bait'].scopeRegionId = 'region.lake';
  });
  assert.equal(start(consumableState(outOfScope), outOfScope).fishing.pauseReason, 'NO_BAIT');
});

test('TX-T07 and TX-T08 fall back only when the free bait is admissible and compatible, preserving preferred', () => {
  const config = offeredConfig();
  const state = consumableState(config);
  state.fishing.policies.replenish = { enabled: false, batch: 10, reserveGold: '20', onInsufficient: 'FREE' };
  const fallback = start(state, config);
  assert.equal(fallback.fishing.selection.baitId, config.initial.freeBaitId);
  assert.equal(fallback.fishing.preferredBaitId, consumed);
  assert.equal(fallback.fishing.attempt?.cast.baitReferenceGold, '0');
  assert.deepEqual(fallback.baitStock, {});
  assert.equal(fallback.stats.counts.baitUsed, '0');
  assert.equal(fallback.gold, '100');
  const restarted = cancelAttempt(fallback);
  restarted.gold = '10000';
  restarted.baitStock[consumed] = '2';
  assert.equal(start(restarted, config).fishing.attempt?.cast.selection.baitId, config.initial.freeBaitId);
  // Inject incompatibility into an established state to exercise the fallback guard.
  const incompatible = rawOfferedConfig();
  incompatible.baits[config.initial.freeBaitId].speciesPreference.default = 0;
  const blocked = start(state, incompatible);
  assert.equal(blocked.fishing.pauseReason, 'NO_BAIT');
  assert.deepEqual(blocked.fishing.selection, state.fishing.selection);
  assert.equal(blocked.fishing.nextAttemptSeq, '1');
  assert.equal(blocked.gold, state.gold);
});

test('reusable bait starts without stock, cost, or reference value', () => {
  const config = offeredConfig();
  const state = consumableState(config);
  state.fishing.selection.baitId = state.fishing.preferredBaitId = reusable;
  state.ownedReusableBaits = [reusable];
  const next = start(state, config);
  assert.equal(next.fishing.attempt?.cast.baitReferenceGold, '0');
  assert.deepEqual(next.baitStock, {});
  assert.equal(next.stats.counts.baitUsed, '0');
  assert.equal(next.gold, state.gold);
  assert.deepEqual(next.ledger, []);
});

test('a release-valid site with a temporarily empty weather pool still starts', () => {
  const config = offeredConfig((raw) => {
    const weather = raw.weather['weather.pond'];
    weather.durationGameMs.rain = { ...weather.durationGameMs.clear };
    weather.transitions.clear = { rain: 1 };
    weather.transitions.rain = { clear: 1 };
    raw.environment['env.pond'].byWeather.rain = { ...raw.environment['env.pond'].byWeather.clear };
    raw.populations['population.pond.carp'].eligibility = { type: 'WEATHER', id: 'rain' };
  });
  const state = consumableState(config);
  const next = start(state, config);
  const cast = next.fishing.attempt?.cast;
  assert.ok(cast);
  const view = projectEnvironment(config, next, cast.selection.regionId);
  assert.equal(view.snapshot.weatherId, 'clear');
  assert.equal(coreModels.distribution(cast, { config, environment: view.snapshot, regionModifiers: [] }, next).empty, true);
  assert.equal(next.fishing.phase, 'CASTING');
});

test('pending precedes warehouse and admission, while full selling policies preserve held fish', () => {
  const config = offeredConfig();
  const state = consumableState(config);
  for (let i = 0; i < config.warehouse[state.warehouseTierId].capacity; i++) {
    state.fish[i] = fish(String(i), { kind: 'WAREHOUSE' });
  }
  const full = start(state, config);
  assert.equal(full.fishing.pauseReason, 'WAREHOUSE_FULL');
  assert.equal(full.gold, '100');
  state.fish.pending = fish('pending', { kind: 'PENDING' });
  assert.equal(start(state, config).fishing.pauseReason, 'PENDING_FISH');
  delete state.fish.pending;
  for (const policy of ['SELL_NEW', 'SMART_SELL'] as const) {
    state.fishing.policies.overflow = policy;
    const result = start(state, config);
    assert.equal(result.fishing.phase, 'CASTING');
    assert.deepEqual(result.fish, state.fish);
    assert.deepEqual(result.ledger.map(({ reason }) => reason), ['BAIT_BUY']);
  }
});

test('invalid hidden selection, missing version, duplicate offer, and post-quote cast fault leave input untouched', () => {
  const config = offeredConfig();
  const state = consumableState(config);
  const duplicate = rawOfferedConfig();
  duplicate.offers['offer.duplicate'] = { ...duplicate.offers['offer.bait'], id: 'offer.duplicate' };
  const failedCast = rawOfferedConfig();
  failedCast.rods[config.initial.rodId].castBaseMs = 0;
  const hidden = rawOfferedConfig();
  hidden.positions[config.initial.positionId].hidden = true;
  const mismatchedPrice = rawOfferedConfig();
  mismatchedPrice.offers['offer.bait'].priceGold = '22';
  const before = structuredClone(state);
  const replies = [tryStart(state, { ...resolver(config), get: () => undefined }, true),
    ...[duplicate, failedCast, hidden, mismatchedPrice].map((bad) => tryStart(state, resolver(bad), true))];
  for (const [i, reply] of replies.entries()) {
    assert.ok(!reply.ok);
    assert.equal(reply.error.code, i === 0 ? 'VERSION_UNSUPPORTED' : 'CONFIG_INVALID');
  }
  assert.deepEqual(state, before);
  state.environment = {};
  const beforeDebit = structuredClone(state);
  const lateFault = tryStart(state, resolver(config), true);
  assert.ok(!lateFault.ok);
  assert.equal(lateFault.error.code, 'INVARIANT_VIOLATION');
  assert.deepEqual(state, beforeDebit);
});

test('pause and restore keep stage facts and RNG, and cancellation is terminal without a refund or rewards', () => {
  const config = offeredConfig();
  const state = start(consumableState(config), config);
  const attempt = state.fishing.attempt;
  assert.ok(attempt);
  state.fishing.phase = attempt.phase = 'WAITING';
  attempt.work = { done: '99', required: '999', activeMs: 99, emptyMs: 1 };
  const paused = pauseFishing(state, 'OFFLINE_LIMIT');
  assert.equal(paused.fishing.phase, 'PAUSED');
  assert.equal(paused.fishing.pausedFrom, 'WAITING');
  assert.equal(paused.fishing.pauseReason, 'OFFLINE_LIMIT');
  assert.deepEqual(paused.fishing.attempt, attempt);
  assert.deepEqual(resumeFishing(paused, false, resolver(config)), paused);
  assert.throws(() => resumeFishing(paused, true, { ...resolver(config), get: () => undefined }), { code: 'VERSION_UNSUPPORTED' });
  const restored = resumeFishing(paused, true, resolver(config));
  assert.equal(restored.fishing.phase, 'WAITING');
  assert.equal(restored.fishing.pausedFrom, undefined);
  assert.equal(restored.fishing.pauseReason, undefined);
  assert.deepEqual(restored.fishing.attempt, attempt);
  assert.deepEqual(restored.rng, state.rng);
  assert.deepEqual(restored.baitStock, state.baitStock);
  const cancelled = cancelAttempt(paused);
  assert.equal(cancelled.fishing.phase, 'IDLE');
  assert.equal(cancelled.fishing.attempt, undefined);
  assert.equal(cancelled.fishing.prepare, undefined);
  assert.equal(cancelled.fishing.lastTerminalAttemptSeq, attempt.seq);
  assert.equal(cancelled.stats.counts.cancelled, '1');
  assert.deepEqual(cancelled.baitStock, state.baitStock);
  assert.equal(cancelled.gold, state.gold);
  assert.equal(cancelled.totalXp, state.totalXp);
  assert.deepEqual(cancelled.rng, state.rng);
  assert.deepEqual(cancelled.claims, state.claims);
  assert.deepEqual(cancelled.pity, state.pity);
  assert.deepEqual(cancelAttempt(cancelled), cancelled);
});
