import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { EventDef, GameConfig, Modifier } from '@idle-fishing/contracts';
import { advanceEnvironment, initializeEnvironment } from '../../../packages/game-core/src/environment/index.ts';
import { coreModels } from '../../../packages/game-core/src/models/index.ts';
import { cast, configFixture, context, draws, emptyRng, fault, release, seed, state, twoSpeciesConfig } from './fixtures.ts';
import { invalidPack, usages } from './release-validation.ts';

const { distribution, individual } = coreModels;
const carp = 'species.carp';
const normalWeightCode = 'CFG03_NORMAL_COLOR_WEIGHT';
const dayPath = '/config/environment/env.pond/byDay/phase.day/color/normal';

function withSpecialColor() {
  const config = configFixture();
  const colors = config.species[carp].colors;
  colors.push({ ...colors[0], id: 'gold' });
  config.probability.specialColorCap = 1;
  return config;
}

function setupModifier(config: GameConfig, modifier: Modifier, chance = 1) {
  const event = config.events['event.env'] as Extract<EventDef, { category: 'ENVIRONMENT' }>;
  event.modifiers = [modifier];
  event.chance = chance;
  event.checkEveryGameMs = 12;
  event.durationGameMs = 24;
}

function colorModifier(config: GameConfig, colorId: string, factor: number): Modifier {
  return { channel: 'COLOR_WEIGHT', regionId: config.initial.regionId,
    speciesId: carp, positionId: config.initial.positionId, colorId, factor };
}

function assertedNormalError(config: GameConfig, path: string, usage?: (typeof usages)[number]) {
  const issues = invalidPack(config, usage);
  assert.ok(issues.some((issue) => issue.path === path && issue.code === normalWeightCode && issue.severity === 'ERROR'),
    JSON.stringify(issues));
  return issues;
}

test('N01 the original day normal=0 pack is rejected by real RELEASE', () => {
  const config = configFixture();
  config.environment['env.pond'].byDay['phase.day'].color.normal = 0;
  const issues = assertedNormalError(config, dayPath);
  assert.equal(config.contentHash, 'c94fce5a0daf549225b9a67e9ceb99b10e611d1a31a7e9057accafff3152a16e');
  assert.equal(issues.length, 1);
});

test('N02 a zero weather normal modifier is rejected', () => {
  const config = configFixture();
  config.environment['env.pond'].byWeather.clear.color.normal = 0;
  assertedNormalError(config, '/config/environment/env.pond/byWeather/clear/color/normal');
});

test('N03 a zero normal multiplier on an otherwise valid ordinary population is rejected', () => {
  const config = twoSpeciesConfig();
  release(config);
  config.populations['population.pond.tench'].colorMultipliers.normal = 0;
  const issues = assertedNormalError(config, '/config/populations/population.pond.tench/colorMultipliers/normal');
  assert.equal(issues.length, 1);
});

test('N04 the temporary population normal multiplier is certified without duplicating a species', () => {
  const config = twoSpeciesConfig();
  const temporary = config.populations['population.pond.tench'];
  delete config.populations[temporary.id];
  setupModifier(config, { channel: 'TEMP_POPULATION', regionId: config.initial.regionId, population: temporary });
  release(config);
  temporary.colorMultipliers.normal = 0;
  const issues = assertedNormalError(config, '/config/events/event.env/modifiers/0/population/colorMultipliers/normal');
  assert.equal(issues.length, 1);
});

test('N05 an event cannot set its normal color factor to zero', () => {
  const config = configFixture();
  setupModifier(config, colorModifier(config, 'normal', 1));
  release(config);
  setupModifier(config, colorModifier(config, 'normal', 0));
  assertedNormalError(config, '/config/events/event.env/modifiers/0/factor');
});

test('N06 an unattached profile and a zero-chance event cannot bypass definition-level certification', () => {
  const config = configFixture();
  config.environment['env.inactive'] = { ...structuredClone(config.environment['env.pond']), id: 'env.inactive' };
  setupModifier(config, colorModifier(config, 'normal', 1), 0);
  release(config);
  config.environment['env.inactive'].byDay['phase.day'].color.normal = 0;
  setupModifier(config, colorModifier(config, 'normal', 0), 0);
  const issues = invalidPack(config);
  assert.deepEqual(issues.map(({ path, code }) => [path, code]), [
    ['/config/environment/env.inactive/byDay/phase.day/color/normal', normalWeightCode],
    ['/config/events/event.env/modifiers/0/factor', normalWeightCode],
  ]);
});

test('N07 absent and explicitly positive normal factors pass RELEASE', () => {
  const config = withSpecialColor();
  release(config);
  config.populations['population.pond.carp'].colorMultipliers.normal = 0.5;
  config.environment['env.pond'].byDay['phase.day'].color.normal = 1.5;
  config.environment['env.pond'].byWeather.clear.color.normal = 0.75;
  setupModifier(config, colorModifier(config, 'normal', 0.5));
  release(config);
});

test('N08 special-color zero weights in all four sources stay legal and unselectable', () => {
  const cases: Array<(config: GameConfig) => void> = [
    (config) => { config.species[carp].colors[1].baseWeight = 0; },
    (config) => { config.populations['population.pond.carp'].colorMultipliers.gold = 0; },
    (config) => { config.environment['env.pond'].byDay['phase.day'].color.gold = 0; },
    (config) => { setupModifier(config, colorModifier(config, 'gold', 0)); },
  ];
  for (const alter of cases) {
    const raw = withSpecialColor();
    alter(raw);
    const config = release(raw);
    const snap = cast(config);
    const ctx = activeContext(config);
    const [candidate] = distribution(snap, ctx, state(config)).candidates;
    assert.deepEqual(candidate.colors, [{ id: 'gold', probability: 0 }, { id: 'normal', probability: 1 }]);
    assert.equal(individual(candidate, { ...draws, color: 1 - 2 ** -53 }, 'fixture.fish', snap.startedAt, ctx).colorId, 'normal');
  }
});

function activeContext(config: ReturnType<typeof release>) {
  const anchor = config.world.anchorRealMs;
  const initial = initializeEnvironment([config], emptyRng, seed, anchor);
  return context(config, config.initial.regionId, advanceEnvironment([config], initial, seed, anchor + 1, 100).state);
}

test('N09 scoped PROHIBIT and speciesWeight=0 still remove whole species and allow a temporary empty pool', () => {
  for (const modifier of ['PROHIBIT', 'SPECIES_WEIGHT'] as const) {
    const raw = withSpecialColor();
    const scope = { regionId: raw.initial.regionId, speciesId: carp };
    setupModifier(raw, modifier === 'PROHIBIT' ? { ...scope, channel: modifier } : { ...scope, channel: modifier, factor: 0 });
    const config = release(raw);
    const snap = cast(config);
    assert.equal(distribution(snap, context(config), state(config)).candidates.length, 1);
    assert.deepEqual(distribution(snap, activeContext(config), state(config)), { empty: true, activity: 0, candidates: [] });
  }

  const raw = withSpecialColor();
  const weather = raw.weather['weather.pond'];
  weather.durationGameMs.clear = { min: 12, max: 12 };
  weather.durationGameMs.rain = { min: 120, max: 120 };
  weather.transitions.clear = { rain: 1 };
  weather.transitions.rain = { rain: 1 };
  raw.environment['env.pond'].byWeather.clear.speciesWeight = 0;
  const config = release(raw);
  const snap = cast(config);
  assert.equal(distribution(snap, context(config), state(config)).empty, true);
  const recovered = activeContext(config);
  assert.equal(recovered.environment.weatherId, 'rain');
  assert.equal(distribution(snap, recovered, state(config)).candidates.length, 1);
});

test('N10 normal combines actual day, weather and active event factors without a luck multiplier', () => {
  const raw = withSpecialColor();
  raw.environment['env.pond'].byDay['phase.day'].color.normal = 0.5;
  raw.environment['env.pond'].byWeather.clear.color.normal = 2;
  raw.probability.colorLuck.normal = { k: 1, maxMultiplier: 100 };
  setupModifier(raw, colorModifier(raw, 'normal', 2));
  const config = release(raw);
  const snap = cast(config);
  const facts = state(config);
  const [before] = distribution(snap, context(config), facts).candidates;
  const ctx = activeContext(config);
  assert.deepEqual(ctx.environment.activeEvents, ['event.env']);
  const [after] = distribution(snap, ctx, facts).candidates;
  assert.deepEqual(before.colors, [{ id: 'gold', probability: 1 / 2 }, { id: 'normal', probability: 1 / 2 }]);
  assert.deepEqual(after.colors, [{ id: 'gold', probability: 1 / 3 }, { id: 'normal', probability: 2 / 3 }]);
  assert.equal(individual(after, { ...draws, color: 0.5 }, 'fixture.fish', snap.startedAt + 1, ctx).colorId, 'normal');
});

test('N11 all four ConfigApi uses enforce the same normal-weight hard error', () => {
  const config = configFixture();
  config.environment['env.pond'].byDay['phase.day'].color.normal = 0;
  const expected = assertedNormalError(config, dayPath);
  for (const usage of usages) assert.deepEqual(assertedNormalError(config, dayPath, usage), expected);
});

test('N12 injected invalid, underflowed, overflowed and unrepresentable normal probabilities fail without mutation', () => {
  const legal = release(withSpecialColor());
  const snap = cast(legal);
  const facts = state(legal);
  const cases: [string, (config: GameConfig) => void][] = [
    ['CONFIG_INVALID', (config) => { config.environment['env.pond'].byDay['phase.day'].color.normal = 0; }],
    ['NUMERIC_LIMIT', (config) => {
      config.species[carp].colors[0].baseWeight = Number.MIN_VALUE;
      config.populations['population.pond.carp'].colorMultipliers.normal = 0.5;
    }],
    ['NUMERIC_LIMIT', (config) => {
      config.species[carp].colors[0].baseWeight = 1e308;
      config.populations['population.pond.carp'].colorMultipliers.normal = 2;
    }],
    ['NUMERIC_LIMIT', (config) => {
      config.species[carp].colors[0].baseWeight = Number.MIN_VALUE;
      config.species[carp].colors[1].baseWeight = 2;
    }],
    ['NUMERIC_LIMIT', (config) => {
      config.species[carp].colors[0].baseWeight = Number.MIN_VALUE;
      config.species[carp].colors[1].baseWeight = 2;
      config.probability.specialColorCap = 0.05;
    }],
    ['NUMERIC_LIMIT', (config) => {
      config.species[carp].colors[0].baseWeight = Number.MIN_VALUE;
      config.species[carp].colors[1].baseWeight = 1e308;
      config.species[carp].colors.push({ ...config.species[carp].colors[1], id: 'white' });
    }],
    ['NUMERIC_LIMIT', (config) => {
      // The first normalization leaves a positive normal share. Summing the
      // three special shares rounds above one and the cap would then zero normal.
      assert.ok(1e-20 / 30 > 0 && 6 / 30 + 23 / 30 + 1 / 30 > 1);
      const colors = config.species[carp].colors;
      colors[0].baseWeight = 1e-20;
      colors[1].baseWeight = 6;
      colors.push({ ...colors[1], id: 'silver', baseWeight: 23 }, { ...colors[1], id: 'white', baseWeight: 1 });
    }],
  ];
  for (const [code, alter] of cases) {
    const config = withSpecialColor();
    alter(config);
    const ctx = { ...context(legal), config };
    const inputs = [snap, ctx, facts];
    const before = structuredClone(inputs);
    assert.throws(() => distribution(snap, ctx, facts), fault(code));
    assert.deepEqual(inputs, before);
  }
});
