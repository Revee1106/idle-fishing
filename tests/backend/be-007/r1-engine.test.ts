import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AdvanceContext, ConfigSnapshot, GameConfig, GameState, GoldEntry } from '@idle-fishing/contracts';
import { createProductionFishingEngine, resumeFishing } from '../../../packages/game-core/src/engine/index.ts';
import { offlineSession } from '../be-006/fixtures.ts';
import { baitId, focusedEventConfig, gameState, scenarioConfig, speciesId, unwrap, versionsFor } from './fixtures.ts';

const hour = 3_600_000;
const engine = createProductionFishingEngine();
const isAutoSale = (entry: GoldEntry): entry is Extract<GoldEntry, { reason: 'AUTO_SALE' }> =>
  entry.reason === 'AUTO_SALE';

function start(cfg: ConfigSnapshot, initial = gameState(cfg), consumable = true) {
  initial.fishing.enabled = true;
  if (consumable) {
    initial.fishing.selection.baitId = initial.fishing.preferredBaitId = baitId;
    initial.baitStock[baitId] = '1';
  }
  return unwrap(engine.tryStart(initial, versionsFor(cfg), true));
}

function advance(cfg: ConfigSnapshot, input: GameState, targets: readonly number[], maxNodes = Number.MAX_SAFE_INTEGER,
  options: Partial<AdvanceContext> = {}, allowEndStart = false) {
  let state = input;
  let slices = 0;
  let commits = 0;
  const end = targets[targets.length - 1];
  for (const target of targets) {
    for (;;) {
      const step = unwrap(engine.advanceUntil(state, cfg.world.anchorRealMs + target, {
        mode: 'ONLINE', versions: versionsFor(cfg), maxNodes, allowStartAtTarget: target < end || allowEndStart, ...options,
      }));
      state = step.state;
      slices++;
      if (step.mustCommit) commits++;
      assert.ok(slices < 100_000);
      if (step.reachedTarget) break;
    }
  }
  return { state, slices, commits };
}

function sellFor100(raw: GameConfig) {
  raw.initial.gold = '0';
  const species = raw.species[speciesId];
  species.price = { baseGold: '100', referenceG: 100, weightExponent: 0 };
  for (const color of species.colors) color.priceMultiplier = 1;
  raw.baits[baitId].referenceGold = '20';
  for (const offer of Object.values(raw.offers)) if (offer.item.kind === 'BAIT' && offer.item.id === baitId) offer.priceGold = '20';
}

function enableSale(state: GameState) {
  state.fishing.policies.sell = [{ id: 'sell.all', enabled: true, predicate: { type: 'SPECIES', ids: [speciesId] } }];
  state.fishing.policies.replenish = { enabled: true, batch: 10, reserveGold: '20', onInsufficient: 'STOP' };
}

test('TX-T05/06 real settlement sells for 100, replenishes before next cast, and honors exact deadline', (t) => {
  const cfg = scenarioConfig(sellFor100);
  const initial = gameState(cfg);
  enableSale(initial);
  const started = start(cfg, initial);
  const online = advance(cfg, started, [2400]).state;
  assert.equal(online.gold, '20');
  assert.equal(online.baitStock[baitId], '3');
  assert.equal(online.fishing.attempt?.seq, '2');
  assert.deepEqual(online.ledger.map(({ reason, delta }) => [reason, delta]), [['AUTO_SALE', '100'], ['BAIT_BUY', '-80']]);

  const offline = structuredClone(started);
  const deadline = cfg.world.anchorRealMs + 2100;
  offline.offline = offlineSession(cfg.world.anchorRealMs, deadline);
  const sameTick = advance(cfg, offline, [2100], 1000, { mode: 'OFFLINE', deadline }, true).state;
  assert.equal(sameTick.recentSettlements[0].at, deadline);
  assert.equal(sameTick.gold, '100');
  assert.equal(sameTick.baitStock[baitId], '0');
  assert.equal(sameTick.fishing.attempt, undefined);
  assert.equal(sameTick.fishing.lastTerminalAttemptSeq, '1');
  assert.deepEqual(sameTick.ledger.map(({ reason, delta }) => [reason, delta]), [['AUTO_SALE', '100']]);
  t.diagnostic(JSON.stringify({ online: online.ledger, deadline: sameTick.ledger }));
});

test('TX-T13 real offline settlement distinguishes new catch, same-session cleanup and pre-session debit', (t) => {
  const cfg = scenarioConfig((raw) => { raw.warehouse['warehouse.0'].capacity = 1; });
  const initial = gameState(cfg);
  initial.fishing.policies.overflow = 'SMART_SELL';
  initial.fishing.policies.sell = [{ id: 'sell.gold', enabled: true, predicate: { type: 'COLOR', ids: ['gold'] } }];
  initial.fishing.selection.baitId = initial.fishing.preferredBaitId = baitId;
  initial.baitStock[baitId] = '3';
  const preSession = advance(cfg, start(cfg, initial, false), [1]).state;
  assert.equal(preSession.baitStock[baitId], '2');
  const deadline = cfg.world.anchorRealMs + 6700;
  preSession.offline = offlineSession(preSession.cursorMs, deadline);
  const result = advance(cfg, preSession, [6700], 1000, { mode: 'OFFLINE', deadline }).state;
  const { acc } = result.offline!;
  const sales = result.ledger.filter(isAutoSale);
  assert.deepEqual(sales.map(({ autoSale: { origin, fishId } }) => [origin, fishId]), [
    ['NEW_CATCH', 'test.epoch:fish:1'], ['WAREHOUSE_CLEANUP', 'test.epoch:fish:2'],
  ]);
  assert.deepEqual(acc.baitUsed, { [baitId]: '2' });
  assert.ok(BigInt(acc.consumedBaitReferenceGold) > 0n);
  assert.equal(acc.consumedBaitReferenceGold, (2n * BigInt(cfg.baits[baitId].referenceGold)).toString());
  assert.equal(acc.successes, '3');
  assert.equal(acc.newFishAutoSaleGold, sales[0].delta);
  assert.equal(acc.goldIn, sales.reduce((sum, { delta }) => sum + BigInt(delta), 0n).toString());
  assert.equal(result.gold, (BigInt(cfg.initial.gold) + BigInt(acc.goldIn)).toString());
  assert.ok(result.archives['test.epoch:archive:2'].catchAt > preSession.offline.startedAt);
  t.diagnostic(JSON.stringify({ sales, acc }));
});

function longTiming(raw: GameConfig, castMs: number, waitMs: number) {
  raw.timing.cast = { minRealMs: 1, maxActiveMs: castMs, minWorkMs: castMs, maxWorkMs: castMs };
  raw.timing.wait.maxActiveMs = waitMs * 2;
  raw.positions[raw.initial.positionId].biteBaseMs = waitMs;
}

test('TX-T14 actual level-up at hour 6 changes the permanent tier and preserves the 8h session deadline', (t) => {
  const cfg = scenarioConfig((raw) => {
    longTiming(raw, 1_599_000, 20_000_000);
    raw.offline.tiers = [{ minLevel: '1', allowanceMs: 8 * hour },
      { minLevel: '2', allowanceMs: 12 * hour }, { minLevel: '100000', allowanceMs: 24 * hour }];
  });
  const zero = cfg.world.anchorRealMs;
  const initial = gameState(cfg);
  const deadline = zero + 8 * hour;
  initial.offline = offlineSession(zero, deadline);
  const result = advance(cfg, start(cfg, initial, false), [8 * hour], 1000, { mode: 'OFFLINE', deadline }).state;
  assert.equal(result.recentSettlements[0].at, zero + 6 * hour);
  assert.ok(BigInt(result.level) >= 2n);
  assert.equal(cfg.offline.tiers.filter(({ minLevel }) => BigInt(minLevel) <= BigInt(result.level))[1].allowanceMs, 12 * hour);
  assert.equal(result.offline!.deadline, deadline);
  assert.equal(result.offline!.allowanceMs, 8 * hour);
  assert.equal(result.offline!.acc.successes, '1');
  t.diagnostic(JSON.stringify({ level: result.level, at: result.recentSettlements[0].at - zero, allowanceMs: result.offline!.allowanceMs }));
});

test('TX-T15 real full-warehouse settlement splits 14h into 3h work, 5h paused, and 6h lost', (t) => {
  const cfg = scenarioConfig((raw) => {
    longTiming(raw, 398_900, 5_000_000);
    raw.warehouse['warehouse.0'].capacity = 1;
  });
  const zero = cfg.world.anchorRealMs;
  const initial = gameState(cfg);
  initial.fishing.policies.overflow = 'SMART_SELL';
  initial.fishing.policies.retain = [{ id: 'retain.all', enabled: true, predicate: { type: 'SPECIES', ids: [speciesId] } }];
  const deadline = zero + 8 * hour;
  initial.offline = offlineSession(zero, deadline);
  const result = advance(cfg, start(cfg, initial, false), [14 * hour], 1000, { mode: 'OFFLINE', deadline }).state;
  assert.equal(result.recentSettlements[1].at, zero + 3 * hour);
  assert.equal(result.fishing.pauseReason, 'PENDING_FISH');
  assert.equal(Object.values(result.fish).filter(({ owner }) => owner.kind === 'PENDING').length, 1);
  const { acc } = result.offline!;
  assert.deepEqual([acc.fishingMs, acc.pausedMs, acc.lostMs], [3 * hour, 5 * hour, 6 * hour]);
  assert.equal(acc.successes, '2');
  assert.equal(result.offline!.settledUntil, deadline);
  t.diagnostic(JSON.stringify({ fishingMs: acc.fishingMs, pausedMs: acc.pausedMs, lostMs: acc.lostMs }));
});

function richConfig() {
  return focusedEventConfig([], (raw) => {
    raw.initial.gold = '200';
    raw.positions[raw.initial.positionId].biteBaseMs = 240_000;
    raw.timing.wait.maxActiveMs = 420_000;
    raw.inventory.maxLedgerEntries = 2048;
    raw.warehouse['warehouse.0'].capacity = 2;
    raw.probability.specialColorCap = 0.45;
    raw.species[speciesId].colors[1].baseWeight = 1;
    raw.probability.extraCap = 1;
    raw.rewards['reward.initial'] = { id: 'reward.initial', items: [
      { type: 'GOLD', amount: '20' }, { type: 'BAIT', baitId, count: '2' },
    ] };
    raw.rewards['reward.pity'] = { id: 'reward.pity', items: [{ type: 'EQUIPMENT', equipmentId: 'rod.special' }] };
    raw.rewards['reward.chain.xp'] = { id: 'reward.chain.xp', items: [{ type: 'XP', amount: '100' }] };
    raw.rewards['reward.chain.gold'] = { id: 'reward.chain.gold', items: [{ type: 'GOLD', amount: '13' }] };
    raw.pity['pity.r1'] = { id: 'pity.r1', eligible: { type: 'ALL', children: [] }, targetEquipmentId: 'rod.special',
      maxMultiplier: 1, curve: { points: [{ x: 0, y: 1 }] } };
    raw.events['event.initial'] = { id: 'event.initial', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT', chance: 1,
      eligibility: { type: 'OUTCOME', value: 'SUCCESS' }, rewardId: 'reward.initial', claimKey: 'initial' };
    raw.events['event.pity'] = { id: 'event.pity', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT', chance: 1,
      eligibility: { type: 'ELIGIBLE_ATTEMPTS', pityId: 'pity.r1', min: '2' }, pityId: 'pity.r1',
      rewardId: 'reward.pity', claimKey: 'pity' };
    raw.achievements['achievement.start'] = { id: 'achievement.start', nameKey: 'name.start', visibility: 'NORMAL',
      condition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '1' }, rewardId: 'reward.chain.xp' };
    raw.achievements['achievement.after'] = { id: 'achievement.after', nameKey: 'name.after', visibility: 'NORMAL',
      condition: { type: 'ALL', children: [
        { type: 'ACHIEVEMENT', id: 'achievement.start' }, { type: 'LEVEL', min: '2' },
      ] }, rewardId: 'reward.chain.gold' };
  });
}

test('R1 CONS real RELEASE events, pity, rewards and SMART sales are invariant over all 8h partition shapes', (t) => {
  const cfg = richConfig();
  const zero = cfg.world.anchorRealMs;
  const end = 8 * hour;
  const setup = (offline = false) => {
    const init = gameState(cfg);
    init.fishing.policies.overflow = 'SMART_SELL';
    init.fishing.policies.replenish = { enabled: true, batch: 4, reserveGold: '0', onInsufficient: 'STOP' };
    if (offline) init.offline = offlineSession(zero, zero + end);
    return start(cfg, init);
  };
  const run = (targets: number[], budget?: number) => advance(cfg, setup(), targets, budget);
  const baseline = run([end]);
  const minutes = Array.from({ length: end / 60_000 }, (_, i) => (i + 1) * 60_000);
  const randomCuts: number[] = [];
  for (let n = 0; n < end;) {
    n = Math.min(end, n + 10_000 + ((n * 2654435761 + 97) >>> 0) % 170_000);
    randomCuts.push(n);
  }
  const replicas = [run(minutes, 1000), run(randomCuts, 7), run([end], 1)];
  function business(s: GameState) {
    const { stateRevision: _, ...rest } = s;
    return rest;
  }
  for (const replica of replicas) assert.deepEqual(business(replica.state), business(baseline.state));
  assert.ok(baseline.commits >= 3, 'mustCommit partitions were actually taken');
  const off = advance(cfg, setup(true), [end], 71, { mode: 'OFFLINE', deadline: zero + end });
  const session = off.state.offline!;
  assert.equal(session.settledUntil, session.deadline);
  assert.ok(BigInt(session.acc.newFishAutoSaleGold) > 0n && BigInt(session.acc.baitBought[baitId] ?? '0') > 0n);
  assert.ok(BigInt(session.acc.levels) > 0n && BigInt(session.acc.successes) > 2n);
  assert.equal(session.acc.goldIn, baseline.state.stats.counts.goldIn);
  const online = resumeFishing(off.state, true, versionsFor(cfg));
  delete online.offline;
  online.ledger = online.ledger.map(({ sessionId, ...entry }) => {
    assert.equal(sessionId, session.id);
    return entry;
  });
  assert.deepEqual(business(online), business(baseline.state));
  const state = baseline.state;
  const sales = state.ledger.filter(isAutoSale);
  const bought = BigInt(session.acc.baitBought[baitId] ?? '0');
  const grantedBait = BigInt(state.baitStock[baitId] ?? '0') + BigInt(state.stats.counts.baitUsed) - 1n - bought;
  const first = advance(cfg, setup(), [242_000]).state;
  const second = advance(cfg, first, [485_000]).state;
  assert.equal(first.pity['pity.r1'], '1');
  assert.equal(second.pity['pity.r1'], '2');
  assert.equal(grantedBait, 2n);
  const observed = {
    catches: state.stats.counts.successes,
    specialColors: Object.values(state.archives).filter(({ fish }) => fish.colorId !== 'normal').length,
    newSales: sales.filter(({ autoSale }) => autoSale.origin === 'NEW_CATCH').length,
    cleanupSales: sales.filter(({ autoSale }) => autoSale.origin === 'WAREHOUSE_CLEANUP').length,
    replenishments: state.ledger.filter(({ reason }) => reason === 'BAIT_BUY').length,
    baitBought: bought.toString(),
    baitReward: grantedBait.toString(),
    pityCounts: [first.pity['pity.r1'], second.pity['pity.r1'], state.pity['pity.r1']],
    eventClaims: state.claims.filter((claim) => claim.startsWith('["event",')),
    goldAndXpAchievement: state.achievements,
    pity: state.pity['pity.r1'],
    commits: [baseline.commits, ...replicas.map((result) => result.commits), off.commits],
  };
  assert.ok(observed.specialColors > 0 && observed.newSales > 0 && observed.cleanupSales > 0 && observed.replenishments > 0);
  assert.deepEqual(observed.eventClaims, ['["event","initial"]', '["event","pity"]']);
  assert.deepEqual(observed.goldAndXpAchievement, ['achievement.start', 'achievement.after']);
  assert.equal(observed.pity, '0');
  assert.ok(state.ownedRods.includes('rod.special'));
  t.diagnostic(JSON.stringify(observed));
});
