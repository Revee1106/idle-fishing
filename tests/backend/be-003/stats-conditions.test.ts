import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Condition, Stats, SpeciesStats } from '@idle-fishing/contracts';
import { effectiveStats, evaluatePersistentCondition } from '../../../packages/game-core/src/models/index.ts';
import { ratio } from '../../../packages/game-core/src/math/index.ts';
import { configFixture, fault, release, state, stats } from './fixtures.ts';

test('M01-01 the RELEASE initial stats, allocated values and selected rod add exactly', () => {
  const initial = stats('10');
  const allocated = { ...stats(), strength: '15', luck: '5' };
  const rod = { ...stats(), strength: '3', skill: '2' };
  const fixture = configFixture();
  fixture.attributes.initial = initial;
  fixture.rods[fixture.initial.rodId].statBonus = rod;
  const cfg = release(fixture);
  const before = structuredClone([initial, allocated, rod]);
  const result = effectiveStats(cfg.attributes.initial, allocated, cfg.rods[cfg.initial.rodId].statBonus);
  assert.deepEqual(result, { strength: '28', skill: '12', agility: '10', perception: '10', luck: '15' });
  result.strength = '0';
  assert.deepEqual([initial, allocated, rod], before);
  assert.deepEqual(effectiveStats(cfg.attributes.initial, stats(), stats()), cfg.attributes.initial);
});

test('M01-02 ratio anchors and monotonicity use the existing formal function', () => {
  assert.equal(ratio('0', 100), 0);
  assert.equal(ratio('100', 100), 0.5);
  assert.equal(ratio('100', 100, 2), 1 / 3);
  assert.ok(ratio('200', 100) >= ratio('100', 100));
});

test('stats handle zero, one stat, and Nat beyond MAX_SAFE_INTEGER; faults preserve inputs', () => {
  assert.deepEqual(effectiveStats(stats(), stats(), stats()), stats());
  const allocated = { ...stats(), luck: '9007199254740993' };
  assert.deepEqual(effectiveStats(stats(), allocated, { ...stats(), luck: '9' }), { ...stats(), luck: '9007199254741002' });
  for (const invalid of ['01', '-1', 'NaN', undefined]) {
    const malformed = { ...stats(), strength: invalid } as Stats;
    const before = structuredClone(malformed);
    assert.throws(() => effectiveStats(malformed, stats(), stats()), fault('INVALID_ARGUMENT'));
    assert.deepEqual(malformed, before);
  }
});

test('A+B conditions read actual ownership, persistent unlocks, and large Nat stats', () => {
  const mutable = configFixture();
  mutable.discoveries['disc.test'] = { id: 'disc.test', logKey: 'log.test', hidden: false, condition: { type: 'ALL', children: [] },
    unlockRegionIds: [], unlockPositionIds: [] };
  mutable.achievements['achievement.test'] = { id: 'achievement.test', nameKey: 'name.test', visibility: 'NORMAL',
    condition: { type: 'ALL', children: [] }, rewardId: 'reward.none' };
  mutable.rewards['reward.none'] = { id: 'reward.none', items: [{ type: 'GOLD', amount: '1' }] };
  const player = state(mutable);
  player.level = '9007199254740993';
  player.stats.counts.goldIn = '9007199254740993';
  player.discoveries.push('disc.test');
  player.achievements.push('achievement.test');
  player.discoveredPositions.push(mutable.initial.positionId);
  const evaluate = (condition: Condition) => evaluatePersistentCondition(condition, player, mutable);
  assert.equal(evaluate({ type: 'ALL', children: [] }), true);
  assert.equal(evaluate({ type: 'ANY', children: [] }), false);
  assert.equal(evaluate({ type: 'ALL', children: [
    { type: 'LEVEL', min: '9007199254740993' }, { type: 'STAT', key: 'goldIn', cmp: 'EQ', value: '9007199254740993' },
    { type: 'REGION_UNLOCKED', id: mutable.initial.regionId }, { type: 'POSITION_DISCOVERED', id: mutable.initial.positionId },
    { type: 'DISCOVERY', id: 'disc.test' }, { type: 'ACHIEVEMENT', id: 'achievement.test' },
    { type: 'EQUIPMENT_OWNED', id: mutable.initial.lineId }, { type: 'EQUIPMENT_OWNED', id: mutable.initial.rodId },
    { type: 'NOT', child: { type: 'EQUIPMENT_OWNED', id: 'bait.reusable' } },
  ] }), true);
  assert.equal(evaluate({ type: 'STAT', key: 'goldIn', cmp: 'LTE', value: '9007199254740992' }), false);
  assert.equal(evaluate({ type: 'STAT', key: 'goldIn', cmp: 'GTE', value: '9007199254740994' }), false);
  assert.throws(() => evaluate({ type: 'EQUIPMENT_OWNED', id: 'bait.consumable' }), fault('CONFIG_INVALID'));
  assert.throws(() => evaluate({ type: 'EQUIPMENT_OWNED', id: mutable.initial.freeBaitId }), fault('CONFIG_INVALID'));
});

test('species counts use successful distinct species and record reads the exact maximum scope', () => {
  const cfg = release(), player = state(cfg);
  const entry: SpeciesStats = {
    count: '23', weightG: '1200', firstFishId: 'fish.1', firstAt: 0, minG: 50, maxG: 199,
    colors: ['normal'], regions: [cfg.initial.regionId], positions: [cfg.initial.positionId],
    baits: [], dayPhases: [], weatherIds: [],
  };
  player.stats.bySpecies['species.carp'] = entry;
  const key = JSON.stringify(['regionSpecies', cfg.initial.regionId, 'species.carp']);
  player.stats.byRegionSpecies[key] = entry;
  const evaluate = (condition: Condition) => evaluatePersistentCondition(condition, player, cfg);
  assert.deepEqual(player.fish, {});
  assert.equal(evaluate({ type: 'SPECIES_COUNT', min: 1 }), true);
  assert.equal(evaluate({ type: 'SPECIES_COUNT', regionId: cfg.initial.regionId, min: 2 }), false);
  player.records[key] = { scopeKey: key, maxG: 199, maxFishId: 'fish.2', minG: 50, minFishId: 'fish.1',
    maxTies: '2', minTies: '1', milestones: [] };
  assert.equal(evaluate({ type: 'RECORD', speciesId: 'species.carp', regionId: cfg.initial.regionId, minG: 199 }), true);
  assert.equal(evaluate({ type: 'RECORD', speciesId: 'species.carp', minG: 199 }), false);
  player.records[key].maxG = 0;
  assert.throws(() => evaluate({ type: 'NOT', child: { type: 'RECORD', speciesId: 'species.carp',
    regionId: cfg.initial.regionId, minG: 199 } }), fault('CONFIG_INVALID'));
});

test('missing context, invalid references and unsupported predicates cannot hide under NOT or short circuit', () => {
  const cfg = release(), player = state(cfg);
  const evaluate = (condition: Condition) => evaluatePersistentCondition(condition, player, cfg);
  const yes: Condition = { type: 'ALL', children: [] };
  assert.throws(() => evaluate({ type: 'ANY', children: [yes, { type: 'WEATHER', id: 'clear' }] }), fault('CONFIG_INVALID'));
  assert.throws(() => evaluate({ type: 'NOT', child: { type: 'REGION_UNLOCKED', id: 'missing' } }), fault('CONFIG_INVALID'));
  assert.throws(() => evaluatePersistentCondition({ type: 'NOT', child: { type: 'LEVEL', min: '1' } },
    { ...player, level: undefined } as unknown as typeof player, cfg), fault('CONFIG_INVALID'));
  let nested: Condition = yes;
  for (let i = 1; i < 32; i++) nested = { type: 'NOT', child: nested };
  assert.equal(evaluate(nested), false);
  assert.throws(() => evaluate({ type: 'NOT', child: nested }), fault('CONFIG_INVALID'));
  assert.equal(evaluate({ type: 'ALL', children: Array(1023).fill(yes) }), true);
  assert.throws(() => evaluate({ type: 'ALL', children: Array(1024).fill(yes) }), fault('CONFIG_INVALID'));
});
