import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConfigSnapshot, GameState } from '@idle-fishing/contracts';
import { settleAttempt } from '../../../packages/game-core/src/engine/index.ts';
import { randomApi } from '../../../packages/game-core/src/random/index.ts';
import {
  baitId, eventConfig, focusedEventConfig, nextTerminal, runSettlement, speciesId, terminalState, versionsFor,
} from './fixtures.ts';

function personalStream(state: GameState): { u: number; rng: GameState['rng'] } {
  const sample = randomApi.next(state.rng, state.rootSeed, 'personal-event');
  return { u: sample.u, rng: sample.state };
}

function withPersonalWords(state: GameState, words: [number, number, number, number]): GameState {
  state.rng = { algorithm: 'XOSHIRO128SS_V1', streams: { ...state.rng.streams, 'personal-event': words } };
  return state;
}

test('EVENT replacement grants its locked reward once and consumes no capture RNG', () => {
  const cfg = focusedEventConfig(['event.replacement'], (raw) => { raw.probability.extraCap = 1; });
  const state = terminalState(cfg, { outcome: 'REPLACEMENT', replacementEventId: 'event.replacement' });
  const rngBefore = structuredClone(state.rng);
  const data = runSettlement(state, cfg);
  assert.equal(data.state.gold, '125');
  assert.deepEqual(data.state.rng, rngBefore);
  assert.deepEqual(data.settlement.eventIds, ['event.replacement']);
  assert.ok(data.state.claims.includes(JSON.stringify(['event', 'claim.replacement'])));
  assert.equal(data.state.archives && Object.keys(data.state.archives).length, 0);
  assert.equal(data.state.stats.bySpecies[speciesId], undefined);

  const second = nextTerminal(cfg, data.state, { outcome: 'REPLACEMENT', replacementEventId: 'event.replacement' });
  const before = structuredClone(second);
  const rejected = runSettlementResult(second, cfg);
  assert.ok(!rejected.ok && rejected.error.code === 'INVARIANT_VIOLATION');
  assert.deepEqual(second, before);
  assert.equal(second.gold, '125', 'the permanent claim key blocks a second reward');
  assert.equal(second.claims.filter((key) => key === JSON.stringify(['event', 'claim.replacement'])).length, 1);
});

test('EVENT-T01 eligible extra events each draw one U, honor the cap and never repeat claimed rewards', () => {
  const cfg = focusedEventConfig([], (raw) => {
    raw.probability.extraCap = 0.5;
    raw.events['event.extra.a'] = {
      id: 'event.extra.a', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
      eligibility: { type: 'ALL', children: [] }, chance: 1, rewardId: 'reward.gold', claimKey: 'claim.a',
    };
    raw.events['event.extra.b'] = {
      id: 'event.extra.b', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
      eligibility: { type: 'ALL', children: [] }, chance: 1, rewardId: 'reward.gold', claimKey: 'claim.b',
    };
  });
  const state = withPersonalWords(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), [1, 2, 3, 4]);
  const first = personalStream(state);
  const second = personalStream({ ...state, rng: first.rng });
  const expectedHits = [first.u < 0.25 ? 'event.extra.a' : undefined, second.u < 0.25 ? 'event.extra.b' : undefined]
    .filter((id): id is string => id !== undefined);
  const data = runSettlement(state, cfg);
  assert.deepEqual(data.settlement.eventIds, expectedHits);
  assert.equal(data.state.gold, (100n + 25n * BigInt(expectedHits.length)).toString());
  assert.deepEqual(data.state.rng.streams['personal-event'], second.rng.streams['personal-event']);

  const next = runSettlement(nextTerminal(cfg, data.state, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  assert.equal(next.settlement.eventIds.length, 0, 'claimed events are no longer candidates');
  assert.equal(next.state.gold, data.state.gold);
  assert.deepEqual(next.state.rng.streams['personal-event'], data.state.rng.streams['personal-event']);
});

test('all reward item types apply in FIFO order and consume their event claim', () => {
  const cfg = focusedEventConfig([], (raw) => {
    raw.probability.extraCap = 1;
    raw.events['event.extra.mixed'] = {
      id: 'event.extra.mixed', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
      eligibility: { type: 'ALL', children: [] }, chance: 1, rewardId: 'reward.mixed', claimKey: 'claim.mixed',
    };
  });
  const data = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  assert.equal(data.state.gold, '107');
  assert.equal(data.state.baitStock[baitId], '5');
  assert.deepEqual(data.state.cosmetics, ['cosmetic.title']);
  assert.equal(data.state.level, '2');
  assert.equal(data.state.xpInLevel, '164');
  assert.ok(data.state.claims.includes(JSON.stringify(['event', 'claim.mixed'])));
  assert.equal(data.mustCommit, true);
});

test('TX-T19 bait rewards respect stock limit and ad reservation, report overflow and still consume the claim', () => {
  const cfg = focusedEventConfig(['event.extra.bait'], (raw) => {
    raw.probability.extraCap = 1;
    raw.inventory.baitStockLimit = '10';
  });
  const reserve = (state: GameState) => {
    state.baitStock[baitId] = '7';
    state.ads.request = {
      id: 'test.epoch:ad:1', seq: '1', expiresAt: state.cursorMs + 60_000,
      target: { kind: 'BAIT', baitId }, status: 'CREATED', createdAt: state.cursorMs,
      quotaDay: 'test.day', quotaGroup: 'bait', configVersion: cfg.version.configVersion, reward: '2',
    };
    state.ads.nextSeq = '2';
    state.ads.lastTerminalSeq = '0';
  };
  const state = terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 });
  reserve(state);
  const data = runSettlement(state, cfg);
  assert.equal(data.state.baitStock[baitId], '8');
  assert.ok(data.baitOverflow && data.baitOverflow.length === 1);
  assert.deepEqual(data.baitOverflow![0], {
    code: 'BAIT_REWARD_OVERFLOW', baitId, granted: '1', overflow: '4',
  });
  assert.ok(data.state.claims.includes(JSON.stringify(['event', 'claim.extra.bait'])));

  const full = terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 });
  full.baitStock[baitId] = '8';
  full.ads.request = structuredClone(state.ads.request);
  full.ads.nextSeq = '2';
  const empty = runSettlement(full, cfg);
  assert.equal(empty.state.baitStock[baitId], '8');
  assert.deepEqual(empty.baitOverflow![0], {
    code: 'BAIT_REWARD_OVERFLOW', baitId, granted: '0', overflow: '5',
  });
  assert.ok(empty.state.claims.includes(JSON.stringify(['event', 'claim.extra.bait'])));
});

test('duplicate special equipment converts through duplicateRewardId without duplicating ownership', () => {
  const cfg = focusedEventConfig(['event.extra.dup'], (raw) => { raw.probability.extraCap = 1; });
  const first = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  assert.deepEqual(first.state.ownedRods, ['rod.basic', 'rod.special']);
  assert.equal(first.state.gold, '100');
  assert.equal(first.settlement.eventIds.includes('event.extra.dup'), true);

  const second = runSettlement(nextTerminal(cfg, first.state, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  assert.deepEqual(second.state.ownedRods, ['rod.basic', 'rod.special']);
  assert.equal(second.state.gold, '125', 'the duplicate reward converted to gold');
});

test('a DISCOVERY event reward unlocks the discovery, log and positions exactly once', () => {
  const cfg = focusedEventConfig(['event.extra.discovery'], (raw) => { raw.probability.extraCap = 1; });
  const data = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  assert.deepEqual(data.state.discoveries, ['discovery.first']);
  assert.equal(data.state.discoveryLog['discovery.first'].sourceId, 'event.extra.discovery');
  assert.deepEqual(data.state.discoveredPositions, ['position.pond.shore']);
  assert.ok(data.state.claims.includes(JSON.stringify(['discovery', 'discovery.first'])));
});

test('achievements run FIFO after capture facts, do not skip stages and auto-evaluate discoveries', () => {
  const cfg = eventConfig((raw) => {
    for (const key of Object.keys(raw.events)) {
      if (key.startsWith('event.extra') || key.startsWith('event.replacement')) delete raw.events[key];
    }
    raw.pity = {};
  });
  const first = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  assert.deepEqual(first.state.achievements, ['achievement.catch1', 'achievement.level2']);
  assert.equal(first.state.gold, '125');
  assert.deepEqual(first.state.discoveries, ['discovery.first']);
  assert.equal(first.state.discoveryLog['discovery.first'].sourceId, 'settlement');
  assert.ok(first.state.claims.includes(JSON.stringify(['achievement', 'achievement.catch1'])));
  assert.ok(first.state.claims.includes(JSON.stringify(['achievement', 'achievement.level2'])));

  const second = runSettlement(nextTerminal(cfg, first.state, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  assert.deepEqual(second.state.achievements, [
    'achievement.catch1', 'achievement.level2', 'achievement.stage0', 'achievement.stage1',
  ]);
  assert.equal(second.state.gold, '150');
});

test('EVENT-T02 pity accumulates only on valid attempts and resets when its target is owned', () => {
  const cfg = eventConfig((raw) => {
    for (const key of Object.keys(raw.events)) {
      if (key.startsWith('event.extra') && key !== 'event.extra.pity') delete raw.events[key];
      if (key.startsWith('event.replacement')) delete raw.events[key];
    }
    raw.achievements = {};
    for (const discovery of Object.values(raw.discoveries)) {
      discovery.condition = { type: 'STAT', key: 'successes', cmp: 'GTE', value: '999' };
    }
  });
  const first = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  assert.equal(first.state.pity['pity.discovery'], '1');
  const second = runSettlement(nextTerminal(cfg, first.state, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  assert.equal(second.state.pity['pity.discovery'], '2');

  const owned = nextTerminal(cfg, second.state, { outcome: 'SUCCESS', weightG: 100 });
  owned.discoveries.push('discovery.pity');
  const reset = runSettlement(owned, cfg);
  assert.equal(reset.state.pity['pity.discovery'], '0');

  const fail = nextTerminal(cfg, reset.state, {
    outcome: 'FAILURE', failure: 'HOOK', weightG: 100,
    fight: {
      totalWork: '1000000000', baseWork: '1000000000', extraWork: '0', physicalPass: false, successProbability: 0, cursor: 1,
      nodes: [{ id: 'hook', kind: 'HOOK', work: '400000000', failure: 'HOOK' },
        { id: 'sustain', kind: 'SUSTAIN', work: '500000000', loadN: 20 },
        { id: 'burst', kind: 'BURST', work: '800000000', failure: 'LINE_PHYSICAL', loadN: 150 },
        { id: 'complete', kind: 'COMPLETE', work: '1000000000' }],
    },
  });
  const failed = runSettlement(fail, cfg);
  assert.equal(failed.state.pity['pity.discovery'], '0', 'physically impossible failures do not accumulate pity');
});

test('maxEventSteps overrun fails the whole settlement and leaves the input untouched', () => {
  const cfg = focusedEventConfig([], (raw) => {
    raw.probability.extraCap = 1;
    raw.inventory.maxEventSteps = 1;
    raw.rewards['reward.multi'] = {
      id: 'reward.multi', items: [{ type: 'GOLD', amount: '5' }, { type: 'GOLD', amount: '5' }],
    };
    raw.events['event.extra.multi'] = {
      id: 'event.extra.multi', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
      eligibility: { type: 'ALL', children: [] }, chance: 1, rewardId: 'reward.multi', claimKey: 'claim.multi',
    };
  });
  const state = terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 });
  const before = structuredClone(state);
  const result = runSettlementResult(state, cfg);
  assert.equal(result.ok, false);
  assert.equal(result.ok ? '' : result.error.code, 'EVENT_LIMIT');
  assert.deepEqual(state, before);
});

function runSettlementResult(state: GameState, cfg: ConfigSnapshot) {
  return settleAttempt(state, state.fishing.attempt!.id, versionsFor(cfg));
}
