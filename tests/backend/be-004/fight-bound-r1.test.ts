import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import type { ConfigSnapshot, EventDef, GameConfig } from '@idle-fishing/contracts';
import { configApi } from '../../../packages/game-config/src/index.ts';
import { advanceEnvironment, initializeEnvironment } from '../../../packages/game-core/src/environment/index.ts';
import { weightDraw } from '../../../packages/game-core/src/math/draw.ts';
import { coreModels, hasStructuralCandidate } from '../../../packages/game-core/src/models/index.ts';
import { randomApi } from '../../../packages/game-core/src/random/index.ts';
import { actionRateMicro, integrateWork, workFromMs } from '../../../packages/game-core/src/time/work.ts';
import { rawJson, sealConfig } from '../be-001/config-fixtures.ts';
import { cast, context, emptyRng, seed, state, stats, twoSpeciesConfig } from './fixtures.ts';

const tenchId = 'species.tench';
const populationId = 'population.pond.tench';
type EnvironmentCase = 'initial' | 'temporary' | 'inactive';
const expectedIssue = {
  code: 'CFG04_STAGE_WORK',
  path: '/config/timing/fight',
  severity: 'ERROR',
  message: 'fight work cannot complete within maxActiveMs at normal speed (over-time)',
};

function mixedPool(cause: 'species' | 'ordinary' | 'temporary', fightBaseMs = 60_001) {
  const config = twoSpeciesConfig();
  const tench = config.species[tenchId];
  const population = config.populations[populationId];
  config.timing.fight.maxActiveMs = 60_000;
  config.timing.fight.maxWorkMs = 60_001;
  tench.combat.fightBaseMs = { points: [{ x: tench.minWeightG, y: fightBaseMs }] };

  if (cause === 'species') tench.baseActivity = 0;
  else population.activityMultiplier = 0;

  if (cause === 'temporary') {
    delete config.populations[populationId];
    const event = config.events['event.env'] as Extract<EventDef, { category: 'ENVIRONMENT' }>;
    event.chance = 1;
    event.checkEveryGameMs = 12;
    event.durationGameMs = 24;
    event.modifiers = [{ channel: 'TEMP_POPULATION', regionId: config.initial.regionId, population }];
  }
  return config;
}

function runModels(config: ConfigSnapshot, environmentCase: EnvironmentCase) {
  const snap = cast(config);
  snap.stats = stats();
  const player = state(config);
  const admission = coreModels.admission(player, snap.selection, config);
  assert.equal(admission.allowed, true);
  const structuralCandidate = hasStructuralCandidate(snap.selection, config);
  assert.equal(structuralCandidate, true);
  snap.requiredLineM = admission.requiredLineM;

  const anchor = config.world.anchorRealMs;
  const initial = initializeEnvironment([config], emptyRng, seed, anchor);
  const biteAt = environmentCase === 'initial' ? anchor : anchor + 1;
  const scheduled = environmentCase === 'initial'
    ? undefined
    : advanceEnvironment([config], initial, seed, biteAt, 100);
  const ctx = context(config, config.initial.regionId, scheduled?.state);
  if (scheduled) assert.deepEqual(ctx.environment.activeEvents, ['event.env']);
  if (environmentCase === 'temporary') {
    const initialCtx = context(config, config.initial.regionId, initial);
    assert.deepEqual(initialCtx.environment.activeEvents, []);
    assert.ok(!coreModels.distribution(snap, initialCtx, player).candidates.some(({ speciesId }) => speciesId === tenchId));
    assert.ok(ctx.regionModifiers.some((modifier) =>
      modifier.channel === 'TEMP_POPULATION' && modifier.population.id === populationId));
  }

  // Drive the same model boundary as the existing joint chain, with fixed real RNG
  // streams and the documented positive-activity wait guard.
  let rng = emptyRng;
  const trace: { stream: string; step: string; u: number; words: readonly number[] }[] = [];
  function next(stream: string, step: string) {
    const draw = randomApi.next(rng, seed, stream);
    rng = draw.state;
    trace.push({ stream, step, u: draw.u, words: rng.streams[stream] });
    return draw.u;
  }

  const demand = coreModels.waitDemand(next('wait', 'demand'), config);
  const distribution = coreModels.distribution(snap, ctx, player);
  const waitRate = coreModels.waitRate(snap, distribution, config, 1);
  const evidence = {
    seed, admission, structuralCandidate, snap, environment: ctx.environment, regionModifiers: ctx.regionModifiers,
    scheduled, distribution, demand, waitRate, trace,
  };
  if (waitRate === '0') {
    const waitIntegration = integrateWork('0', demand, 0, config.timing.wait.maxActiveMs, BigInt(waitRate));
    return { ...evidence, plan: undefined, waitIntegration, finalRng: rng };
  }

  const selected = weightDraw(distribution.candidates.map((value) =>
    ({ id: value.populationId, weight: value.weight, value })), next('species', 'species'));
  assert.ok(selected);
  const fish = coreModels.individual(selected.value, {
    grade: next('individual', 'grade'), weight: next('individual', 'weight'), color: next('individual', 'color'),
  }, 'fixture.fish', biteAt, ctx);
  const plan = coreModels.capture(fish, snap, {
    strength: next('capture', 'strength'), hook: next('capture', 'hook'), error: next('capture', 'error'),
    strengthAt: next('capture', 'strengthAt'), hookAt: next('capture', 'hookAt'),
  }, config);
  const cap = config.timing.fight.maxActiveMs;
  const normalSpeedBudget = workFromMs(cap);
  const integration = integrateWork('0', plan.totalWork, 0, cap, actionRateMicro(1));
  return { ...evidence, selected, fish, plan, normalSpeedBudget, integration, finalRng: rng };
}

function observe(t: TestContext, raw: GameConfig, environmentCase: EnvironmentCase = 'initial') {
  const pack = sealConfig(raw);
  const verdict = configApi.validate(rawJson(pack), 'RELEASE');
  const result = verdict.ok ? runModels(verdict.data.config, environmentCase) : undefined;
  t.diagnostic(JSON.stringify({
    fixture: t.name,
    manifest: pack.manifest,
    inputs: {
      timing: raw.timing.fight,
      populations: raw.populations,
      event: raw.events['event.env'],
      tench: raw.species[tenchId],
    },
    release: verdict.ok ? { ok: true, issues: verdict.data.issues } : verdict,
    hasSnapshot: 'data' in verdict,
    models: result,
  }));
  return { verdict, result };
}

function assertFightRejection(verdict: ReturnType<typeof configApi.validate>) {
  assert.equal(verdict.ok, false, 'over-budget RELEASE pack yielded a usable snapshot');
  assert.equal('data' in verdict, false);
  assert.equal(verdict.error.code, 'CONFIG_INVALID');
  assert.deepEqual(verdict.error.issues, [expectedIssue]);
}

for (const [id, cause] of [['A', 'species'], ['B', 'ordinary'], ['C', 'temporary']] as const) {
  test(`R1-01${id} RELEASE rejects an over-budget ${cause} zero-activity population`, (t) => {
    const { verdict, result } = observe(t, mixedPool(cause), cause === 'temporary' ? cause : 'initial');
    if (result) {
      assert.ok(result.distribution.activity > 0);
      assert.ok(BigInt(result.waitRate) > 0n);
      const tench = result.distribution.candidates.find(({ speciesId }) => speciesId === tenchId);
      assert.ok(tench && tench.weight > 0);
      assert.ok(result.plan);
      assert.equal(result.fish.speciesId, tenchId);
      assert.equal(result.plan.totalWork, '60001000000');
      assert.equal(result.normalSpeedBudget, '60000000000');
      assert.equal(result.integration.reachedRequired, false);
    }
    assertFightRejection(verdict);
  });
}

test('R1-01D legal zero-activity candidates retain their production sampling and fight plans', (t) => {
  for (const cause of ['species', 'ordinary', 'temporary'] as const) {
    const { result, verdict } = observe(t, mixedPool(cause, 1_000), cause === 'temporary' ? cause : 'initial');
    assert.ok(verdict.ok && result?.plan);
    assert.equal(result.distribution.activity, 0.25);
    assert.ok(BigInt(result.waitRate) > 0n);
    assert.ok(result.selected.weight > 0);
    assert.equal(result.fish.speciesId, tenchId);
    assert.equal(result.plan.totalWork, '7000000000');
    assert.equal(result.integration.reachedRequired, true);
    assert.deepEqual(result.trace.map(({ stream }) => stream), [
      'wait', 'species', 'individual', 'individual', 'individual',
      'capture', 'capture', 'capture', 'capture', 'capture',
    ]);
  }
});

test('R1-01E zero base weight and permanently false eligibility exclude ordinary and temporary populations', (t) => {
  for (const cause of ['ordinary', 'temporary'] as const) {
    for (const exclusion of ['weight', 'eligibility'] as const) {
      const raw = mixedPool(cause);
      const event = raw.events['event.env'] as Extract<EventDef, { category: 'ENVIRONMENT' }>;
      const modifier = event.modifiers[0];
      const population = modifier?.channel === 'TEMP_POPULATION' ? modifier.population : raw.populations[populationId];
      population.activityMultiplier = 1;
      if (exclusion === 'weight') population.baseWeight = 0;
      else population.eligibility = { type: 'NOT', child: { type: 'ALL', children: [] } };
      const { verdict, result } = observe(t, raw, cause === 'temporary' ? cause : 'initial');
      assert.ok(verdict.ok && result, JSON.stringify(verdict));
      assert.deepEqual(result.distribution.candidates.map(({ speciesId }) => speciesId), ['species.carp']);
    }
  }
});

test('R1-01F a nonempty zero-activity pool waits without species, individual or capture draws', (t) => {
  const raw = mixedPool('species', 1_000);
  const activeEvent = raw.events['event.env'] as Extract<EventDef, { category: 'ENVIRONMENT' }>;
  activeEvent.chance = 1;
  activeEvent.checkEveryGameMs = 12;
  activeEvent.durationGameMs = 24;
  activeEvent.modifiers = [{ channel: 'ACTIVITY', factor: 0, regionId: raw.initial.regionId }];
  const { verdict, result } = observe(t, raw, 'inactive');
  assert.ok(verdict.ok && result, JSON.stringify(verdict));
  assert.deepEqual(result.environment.activeEvents, ['event.env']);
  assert.equal(result.distribution.empty, false);
  assert.equal(result.distribution.activity, 0);
  assert.ok(result.distribution.candidates.some(({ speciesId, weight }) => speciesId === tenchId && weight > 0));
  assert.equal(result.waitRate, '0');
  assert.deepEqual(result.trace.map(({ stream }) => stream), ['wait']);
  assert.deepEqual(Object.keys(result.finalRng.streams), ['wait']);
  assert.equal(result.plan, undefined);
  assert.deepEqual(result.waitIntegration, { done: '0', completedAtMs: null, reachedRequired: false });
});

test('R1-01G exact normal-speed budget passes and one additional millisecond is rejected', (t) => {
  const equal = observe(t, mixedPool('species', 54_000));
  assert.ok(equal.verdict.ok && equal.result?.plan);
  assert.equal(equal.result.plan.totalWork, equal.result.normalSpeedBudget);
  assert.equal(equal.result.integration.completedAtMs, 60_000);
  assertFightRejection(observe(t, mixedPool('species', 54_001)).verdict);
});

test('R1-01H a physically losing fish needs full certification with finite clamping', (t) => {
  const raw = mixedPool('ordinary');
  raw.species[tenchId].combat.sustainN = 10_000;
  const over = observe(t, raw);
  raw.timing.fight.maxWorkMs = 60_000;
  const clamped = observe(t, raw);
  assert.ok(clamped.verdict.ok && clamped.result?.plan);
  const { plan, normalSpeedBudget } = clamped.result;
  assert.equal(plan.physicalPass, false);
  assert.equal(plan.successProbability, 0);
  assert.ok(plan.nodes.some(({ kind, failure }) => kind === 'SUSTAIN' && failure === 'LINE_PHYSICAL'));
  assert.equal(plan.nodes[plan.nodes.length - 1].work, normalSpeedBudget);
  assert.equal(plan.totalWork, normalSpeedBudget);
  assertFightRejection(over.verdict);
});
