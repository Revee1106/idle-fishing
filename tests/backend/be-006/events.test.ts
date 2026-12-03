import assert from 'node:assert/strict';
import test from 'node:test';
import type { Attempt, Condition, EventDef, GameConfig, RngState } from '@idle-fishing/contracts';
import { startFight } from '../../../packages/game-core/src/engine/bite.ts';
import { weightDraw } from '../../../packages/game-core/src/math/draw.ts';
import { capture } from '../../../packages/game-core/src/models/capture.ts';
import { evaluateEncounterCondition, evaluateReplacementCondition } from '../../../packages/game-core/src/models/conditions.ts';
import { distribution } from '../../../packages/game-core/src/models/distribution.ts';
import { individual } from '../../../packages/game-core/src/models/individual.ts';
import {
  randomApi, STREAM_CAPTURE, STREAM_INDIVIDUAL, STREAM_PERSONAL_EVENT, STREAM_SPECIES, STREAM_WAIT,
} from '../../../packages/game-core/src/random/index.ts';
import { cast, configFixture, context, fault, release, state, twoSpeciesConfig } from '../be-004/fixtures.ts';

type Replacement = Extract<EventDef, { category: 'REPLACEMENT' }>;
const always: Condition = { type: 'ALL', children: [] };
const rewardId = 'reward.recovery';
const pityId = 'pity.recovery';

function addReplacement(config: GameConfig, id: string, chance: number, options: Partial<Replacement> = {}) {
  config.rewards[rewardId] ??= { id: rewardId, items: [{ type: 'GOLD', amount: '10' }] };
  config.events[id] = {
    category: 'REPLACEMENT', trigger: 'BEFORE_DRAW', id, eligibility: always, chance,
    rewardId, recoveryMs: 200, ...options,
  };
}

function waiting(raw: GameConfig, rootSeed: number) {
  const config = release(raw);
  const player = state(config);
  player.rootSeed = rootSeed;
  player.rng = randomApi.next(player.rng, rootSeed, STREAM_WAIT).state;
  player.level = '5';
  player.fishing.phase = 'WAITING';
  const attempt: Attempt = {
    id: `${player.saveEpoch}:attempt:1`, seq: '1', cast: cast(config), activeElapsedMs: 300,
    phase: 'WAITING', baitDebitKey: JSON.stringify(['bait', `${player.saveEpoch}:attempt:1`]),
    work: { done: '100', required: '100', activeMs: 200, emptyMs: 17 }, settled: false,
  };
  player.fishing.attempt = attempt;
  const ctx = context(config);
  const dist = distribution(attempt.cast, ctx, player);
  assert.ok(!dist.empty && dist.activity > 0);
  return { player, attempt, ctx, dist };
}

function normalDraws(fixture: ReturnType<typeof waiting>, missReplacement = false) {
  const { player, attempt, ctx, dist } = fixture;
  let rng: RngState = player.rng;
  function draw(stream: string) {
    const result = randomApi.next(rng, player.rootSeed, stream);
    rng = result.state;
    return result.u;
  }
  if (missReplacement) draw(STREAM_PERSONAL_EVENT);
  const candidate = weightDraw(dist.candidates.map((value) => ({
    id: value.populationId, weight: value.weight, value,
  })), draw(STREAM_SPECIES));
  assert.ok(candidate);
  const fish = individual(candidate.value, {
    grade: draw(STREAM_INDIVIDUAL), weight: draw(STREAM_INDIVIDUAL), color: draw(STREAM_INDIVIDUAL),
  }, `${player.saveEpoch}:fish:${attempt.seq}`, player.cursorMs, ctx);
  const plan = capture(fish, attempt.cast, {
    strength: draw(STREAM_CAPTURE), hook: draw(STREAM_CAPTURE), error: draw(STREAM_CAPTURE),
    strengthAt: draw(STREAM_CAPTURE), hookAt: draw(STREAM_CAPTURE),
  }, ctx.config);
  return { fish, plan, rng };
}

test('normal bite locks the actual species/individual/capture trajectory and snapshot without an event draw', () => {
  const fixture = waiting(twoSpeciesConfig(), 3);
  const { player, attempt, ctx, dist } = fixture;
  const expected = normalDraws(fixture);
  startFight(player, attempt, ctx, dist);
  assert.equal(player.fishing.phase, 'FIGHTING');
  assert.equal(attempt.phase, 'FIGHTING');
  assert.deepEqual(attempt.fish, expected.fish);
  assert.notEqual(attempt.fish?.environment, ctx.environment);
  assert.notEqual(attempt.fish?.environment.activeEvents, ctx.environment.activeEvents);
  assert.deepEqual(attempt.fight, expected.plan);
  assert.deepEqual(attempt.work, { done: '0', required: expected.plan.totalWork, activeMs: 0, emptyMs: 0 });
  assert.equal(attempt.activeElapsedMs, 300);
  assert.deepEqual(player.rng, expected.rng);
  assert.equal(player.nextObjectSeq, '1');
  assert.deepEqual(player.fish, {});
});

test('replacement uses one capped event draw in ID order and keeps ordinary streams untouched', () => {
  const raw = configFixture();
  raw.probability.replacementCap = 0.6;
  addReplacement(raw, 'event.z', 0.5);
  addReplacement(raw, 'event.a', 0.5);
  // Equal-weight candidates occupy [0, 0.3), [0.3, 0.6), then NONE.
  for (const [seed, expectedId, lo, hi] of [[6, 'event.a', 0, 0.3], [3, 'event.z', 0.3, 0.6]] as const) {
    const { player, attempt, ctx, dist } = waiting(raw, seed);
    player.rng = randomApi.next(player.rng, seed, STREAM_SPECIES).state;
    const expected = randomApi.next(player.rng, seed, STREAM_PERSONAL_EVENT);
    assert.ok(expected.u >= lo && expected.u < hi);
    startFight(player, attempt, ctx, dist);
    assert.equal(attempt.replacementEventId, expectedId);
    assert.equal(player.fishing.phase, 'FIGHTING');
    assert.equal(attempt.phase, 'FIGHTING');
    assert.equal(attempt.fish, undefined);
    assert.equal(attempt.fight, undefined);
    assert.equal(attempt.encounterKey, undefined);
    assert.equal(attempt.outcome, undefined);
    assert.deepEqual(attempt.work, { done: '0', required: '200000000', activeMs: 0, emptyMs: 0 });
    assert.deepEqual(player.rng, expected.state);
    assert.deepEqual(player.claims, []);
    assert.deepEqual(player.pity, {});
    assert.equal(player.gold, '0');
  }
});

test('legal replacement candidates that miss draw once before the normal fish', () => {
  for (const chance of [0, 0.6]) {
    const raw = configFixture();
    raw.probability.replacementCap = 0.6;
    addReplacement(raw, 'event.a', chance);
    const fixture = waiting(raw, 2);
    const { player, attempt, ctx, dist } = fixture;
    assert.ok(randomApi.next(player.rng, player.rootSeed, STREAM_PERSONAL_EVENT).u >= chance);
    const expected = normalDraws(fixture, true);
    startFight(player, attempt, ctx, dist);
    assert.equal(attempt.replacementEventId, undefined);
    assert.deepEqual(attempt.fish, expected.fish);
    assert.deepEqual(attempt.fight, expected.plan);
    assert.deepEqual(player.rng, expected.rng);
  }
});

test('RELEASE replacement recovery retains exact Nat work beyond the safe Number range', () => {
  const raw = configFixture();
  const recoveryMs = 1_000_000_000_001;
  Object.assign(raw.timing.fight, { maxWorkMs: recoveryMs, maxActiveMs: recoveryMs });
  raw.probability.replacementCap = 1;
  addReplacement(raw, 'event.longRecovery', 1, { recoveryMs });
  const { player, attempt, ctx, dist } = waiting(raw, 0);
  startFight(player, attempt, ctx, dist);
  assert.equal(attempt.replacementEventId, 'event.longRecovery');
  assert.equal(attempt.work.required, '1000000000001000000');
});

test('a saturated replacement cap of one covers the largest U53 draw', () => {
  const raw = configFixture();
  raw.probability.replacementCap = 1;
  for (let index = 0; index < 10; index++) addReplacement(raw, `event.${index}`, 1);
  const { player, attempt, ctx, dist } = waiting(raw, 0);
  // These valid saved stream words yield the maximum U53 on the next draw.
  player.rng.streams[STREAM_PERSONAL_EVENT] = [0, 0x831c71c7, 0, 0];
  const expected = randomApi.next(player.rng, player.rootSeed, STREAM_PERSONAL_EVENT);
  assert.equal(expected.u, 1 - 2 ** -53);
  startFight(player, attempt, ctx, dist);
  assert.equal(attempt.replacementEventId, 'event.9');
  assert.deepEqual(player.rng, expected.state);
});

test('a permanent claim and ineligible cast level exclude candidates without drawing', () => {
  const raw = configFixture();
  raw.probability.replacementCap = 1;
  addReplacement(raw, 'event.a', 1, { claimKey: 'recovery.a' });
  addReplacement(raw, 'event.b', 1, { eligibility: { type: 'LEVEL', min: '2' } });
  const fixture = waiting(raw, 0);
  const { player, attempt, ctx, dist } = fixture;
  const eventClaim = JSON.stringify(['event', 'recovery.a']);
  player.claims.push(eventClaim);
  const expected = normalDraws(fixture);
  startFight(player, attempt, ctx, dist);
  assert.notEqual(player.level, attempt.cast.level);
  assert.deepEqual(attempt.fish, expected.fish);
  assert.deepEqual(player.rng, expected.rng);
  assert.deepEqual(player.claims, [eventClaim]);
});

test('luck and capped pity interpolate from locked attributes and the persistent eligible count', () => {
  const raw = configFixture();
  raw.probability.replacementCap = 1;
  raw.discoveries['discovery.recovery'] = {
    id: 'discovery.recovery', hidden: true, condition: always, unlockRegionIds: [],
    unlockPositionIds: [], logKey: 'log.recovery',
  };
  raw.pity[pityId] = {
    id: pityId, eligible: always, targetDiscoveryId: 'discovery.recovery',
    maxMultiplier: 2.5, curve: { points: [{ x: 0, y: 1 }, { x: 10, y: 3 }] },
  };
  addReplacement(raw, 'event.a', 0.1, {
    luck: { k: 100, maxMultiplier: 3 }, pityId,
    eligibility: { type: 'ELIGIBLE_ATTEMPTS', pityId, min: '5' },
  });
  const zero = waiting(raw, 3);
  const counter = { type: 'ELIGIBLE_ATTEMPTS', pityId, min: '0' } as const;
  assert.equal(evaluateReplacementCondition(counter, zero.attempt.cast, zero.ctx.environment, zero.player, zero.ctx.config), true);
  zero.player.pity[pityId] = '01';
  assert.throws(() => evaluateReplacementCondition({ type: 'NOT', child: counter }, zero.attempt.cast,
    zero.ctx.environment, zero.player, zero.ctx.config), fault('CONFIG_INVALID'));
  // Luck multiplies by 2. Count 5 interpolates to 2 (p=.4); 8 is capped at 2.5 (p=.5).
  for (const [count, seed, selected] of [
    ['5', 3, true], ['5', 8, false], ['8', 8, true], ['8', 2, false], ['9'.repeat(400), 8, true],
  ] as const) {
    const { player, attempt, ctx, dist } = waiting(raw, seed);
    player.pity[pityId] = count;
    assert.equal(attempt.cast.stats.luck, '100');
    startFight(player, attempt, ctx, dist);
    assert.equal(attempt.replacementEventId, selected ? 'event.a' : undefined);
    assert.equal(player.pity[pityId], count);
  }
});

test('encounter selects the first valid ID against the locked fish and costs no additional draws', () => {
  const raw = configFixture();
  raw.events['event.z'] = { category: 'ENCOUNTER', eligibility: always,
    id: 'event.z', presentationKey: 'later' };
  raw.events['event.a'] = { category: 'ENCOUNTER', id: 'event.a', presentationKey: 'selected',
    eligibility: { type: 'ALL', children: [
      { type: 'FISH_SPECIES', id: 'species.carp' }, { type: 'FISH_COLOR', id: 'normal' },
      { type: 'FISH_WEIGHT', cmp: 'GTE', weightG: 50 }, { type: 'LEVEL', min: '1' },
      { type: 'CURRENT_BAIT', id: raw.initial.freeBaitId },
    ] } };
  raw.events['event.0'] = { category: 'ENCOUNTER', id: 'event.0', presentationKey: 'tooHeavy',
    eligibility: { type: 'FISH_WEIGHT', cmp: 'GTE', weightG: 200 } };
  const fixture = waiting(raw, 3);
  const { player, attempt, ctx, dist } = fixture;
  const expected = normalDraws(fixture);
  startFight(player, attempt, ctx, dist);
  assert.equal(attempt.encounterKey, 'selected');
  assert.deepEqual(attempt.fish, expected.fish);
  assert.deepEqual(attempt.fight, expected.plan);
  assert.deepEqual(player.rng, expected.rng);
});

test('an invalid bite or planning failure preserves the waiting attempt and all RNG streams', () => {
  const raw = configFixture();
  addReplacement(raw, 'event.a', 0.6);
  const { player, attempt, ctx, dist } = waiting(raw, 2);
  const before = structuredClone(player);
  assert.throws(() => startFight(player, attempt, ctx, { ...dist, activity: 0 }), fault('INVARIANT_VIOLATION'));
  assert.deepEqual(player, before);
  const invalidProjection = { ...ctx, environment: { ...ctx.environment, weatherId: 'unknown' } };
  assert.throws(() => startFight(player, attempt, invalidProjection, dist), fault('CONFIG_INVALID'));
  assert.deepEqual(player, before);
});

test('runtime conditions reject hidden forbidden predicates and missing facts', () => {
  const fixture = waiting(configFixture(), 3);
  const { player, attempt, ctx } = fixture;
  const fish = normalDraws(fixture).fish;
  const replacement = {
    type: 'ANY', children: [always, { type: 'NOT', child: { type: 'FISH_SPECIES', id: fish.speciesId } }],
  } as const;
  assert.throws(() => evaluateReplacementCondition(replacement, attempt.cast, ctx.environment, player, ctx.config),
    fault('CONFIG_INVALID'));
  const encounter = { type: 'NOT', child: { type: 'ELIGIBLE_ATTEMPTS', pityId, min: '0' } } as const;
  assert.throws(() => evaluateEncounterCondition(encounter, attempt.cast, ctx.environment, player, ctx.config, fish),
    fault('CONFIG_INVALID'));
  const missingWeather = { ...ctx.environment, weatherId: '' };
  const badWeather = { type: 'NOT', child: { type: 'WEATHER', id: ctx.environment.weatherId } } as const;
  assert.throws(() => evaluateReplacementCondition(badWeather, attempt.cast, missingWeather, player, ctx.config),
    fault('CONFIG_INVALID'));
});
