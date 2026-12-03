import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { EventDef, Modifier } from '@idle-fishing/contracts';
import { advanceEnvironment, initializeEnvironment } from '../../../packages/game-core/src/environment/index.ts';
import { coreModels } from '../../../packages/game-core/src/models/index.ts';
import { cast, configFixture, context, draws, emptyRng, fault, release, seed, state, twoSpeciesConfig } from './fixtures.ts';

type EnvEvent = Extract<EventDef, { category: 'ENVIRONMENT' }>;
const { distribution, individual, waitRate } = coreModels;

test('M04 current predicates read cast and environment; persistent facts read live state', () => {
  const raw = twoSpeciesConfig();
  raw.populations['population.pond.tench'].eligibility = { type: 'ALL', children: [
    { type: 'LEVEL', min: '5' }, { type: 'CURRENT_REGION', id: raw.initial.regionId },
    { type: 'CURRENT_POSITION', id: raw.initial.positionId }, { type: 'CURRENT_BAIT', id: raw.initial.freeBaitId },
    { type: 'CURRENT_ROD', id: raw.initial.rodId }, { type: 'DAY_PHASE', id: 'phase.day' },
    { type: 'WEATHER', id: 'clear' }, { type: 'EQUIPMENT_OWNED', id: 'rod.special' },
  ] };
  const config = release(raw);
  const original = cast(config);
  original.level = '5';
  const facts = state(config);
  facts.level = '1';
  facts.fishing.selection = { ...facts.fishing.selection, rodId: 'rod.special', baitId: 'bait.reusable' };
  facts.ownedRods.push('rod.special');
  const ctx = context(config);
  assert.equal(distribution(original, ctx, facts).candidates.length, 2);
  assert.equal(distribution({ ...original, level: '4' }, ctx, { ...facts, level: '99' }).candidates.length, 1);
  assert.equal(distribution(original, ctx, { ...facts, ownedRods: [raw.initial.rodId] }).candidates.length, 1);
  assert.throws(() => distribution(original, { ...ctx, environment: { ...ctx.environment, weatherId: '' } }, facts), fault('CONFIG_INVALID'));

  for (const forbidden of [{ type: 'ELIGIBLE_ATTEMPTS', pityId: 'pity.fixture', min: '1' }, { type: 'FISH_SPECIES', id: 'species.tench' }] as const) {
    const broken = structuredClone(raw);
    broken.populations['population.pond.tench'].eligibility = { type: 'NOT', child: forbidden };
    assert.throws(() => distribution(original, { ...ctx, config: broken }, facts), fault('CONFIG_INVALID'));
  }
  const invalid = structuredClone(raw);
  invalid.populations['population.pond.tench'].eligibility = { type: 'ALL', children: Array.from({ length: 1024 },
    () => ({ type: 'ALL', children: [] })) };
  assert.throws(() => distribution(original, { ...ctx, config: invalid }, facts), /exceeds 1024 nodes/);
});

test('ENV-T01/T02 M04 consumes real mutually exclusive and coexisting events, with temporary expiry', () => {
  const raw = twoSpeciesConfig();
  raw.world.anchorRealMs = 0;
  const regionId = raw.initial.regionId;
  const positionId = raw.initial.positionId;
  const temp = raw.populations['population.pond.tench'];
  delete raw.populations[temp.id];
  const env = raw.environment['env.pond'];
  env.byDay['phase.day'].activity = 2;
  env.byDay['phase.day'].speciesWeight = 2;
  env.byWeather.clear.speciesWeight = 0.5;
  const carp = 'species.carp';
  const scoped = (factor: number): Modifier => ({ channel: 'SPECIES_WEIGHT', regionId, positionId, speciesId: carp, factor });
  const install = (id: string, stackGroup: string, modifiers: Modifier[]) => {
    const entry: EnvEvent = {
      id, category: 'ENVIRONMENT', regionId, eligibility: { type: 'ALL', children: [] },
      stackGroup, checkEveryGameMs: 60, durationGameMs: 24, chance: 1, modifiers,
    };
    raw.events[id] = entry;
  };
  raw.events = {};
  install('event.a', 'first', [{ channel: 'TEMP_POPULATION', regionId, population: temp }, scoped(2)]);
  install('event.b', 'first', [scoped(100)]);
  install('event.c', 'other', [scoped(0),
    { channel: 'COLOR_WEIGHT', regionId, positionId, speciesId: carp, colorId: 'normal', factor: 2 }]);
  raw.regions[regionId].eventIds = ['event.c', 'event.b', 'event.a'];
  raw.probability.speciesBounds = { min: 0.5, max: 5 };

  const config = release(raw);
  const initial = initializeEnvironment([config], emptyRng, seed, 0);
  const active = advanceEnvironment([config], initial, seed, 5, 100).state;
  const expired = advanceEnvironment([config], active, seed, 7, 100).state;
  const original = cast(config);
  const facts = state(config);
  const before = context(config, regionId, initial);
  assert.deepEqual(distribution(original, before, facts).candidates.map(({ speciesId }) => speciesId), [carp]);
  assert.equal(distribution(original, before, facts).activity, 2);

  const live = context(config, regionId, active);
  assert.deepEqual(live.environment.activeEvents, ['event.a', 'event.c']);
  const snapshot = structuredClone(live);
  const [candidate] = distribution(original, live, facts).candidates;
  assert.equal(candidate.populationId, temp.id);
  assert.equal(candidate.weight, 3);
  assert.equal(distribution(original, live, facts).activity, 4);
  const planned = individual(candidate, draws, 'fixture.fish.migratory', 5, live);
  const after = context(config, regionId, expired);
  assert.deepEqual(after.environment.activeEvents, []);
  assert.deepEqual(distribution(original, after, facts).candidates.map(({ speciesId }) => speciesId), [carp]);
  assert.throws(() => individual(candidate, draws, 'fixture.fish.invalid', 7, after), fault('CONFIG_INVALID'));
  assert.deepEqual(planned.environment, snapshot.environment);
  assert.deepEqual(live, snapshot);
  assert.throws(() => distribution(original, { ...live, regionModifiers: [] }, facts), fault('CONFIG_INVALID'));
});

test('M04-04 stealth changes H, without changing physical caps or activity', () => {
  const raw = configFixture();
  const line = raw.lines[raw.initial.lineId];
  raw.probability.stealthMaxLoss = 0.5;
  raw.species['species.carp'].wariness = 1;
  raw.probability.speciesLuck.COMMON.maxMultiplier = 1;
  const results = [0, 1].map((stealth) => {
    line.stealth = stealth;
    const config = release(raw);
    const snap = cast(config);
    const ctx = context(config);
    const dist = distribution(snap, ctx, state(config));
    return { weight: dist.candidates[0].weight, activity: dist.activity, lineCap: config.lines[line.id].capacityN };
  });
  assert.deepEqual(results.map(({ weight }) => weight), [0.5, 1]);
  assert.equal(results[0].activity, results[1].activity);
  assert.equal(results[0].lineCap, results[1].lineCap);
});

test('M04 scopes separate regions and ignores dictionary insertion order', () => {
  const raw = twoSpeciesConfig();
  const region = raw.regions[raw.initial.regionId];
  const position = raw.positions[raw.initial.positionId];
  raw.regions['region.second'] = { ...region, id: 'region.second', eventIds: [] };
  raw.positions['position.second'] = { ...position, id: 'position.second', regionId: 'region.second' };
  raw.populations['population.second'] = { ...raw.populations['population.pond.tench'], id: 'population.second', positionId: 'position.second' };
  raw.species['species.tench'].publicRegionIds.push('region.second');
  const config = release(raw);
  const snap = cast(config);
  const original = distribution(snap, context(config), state(config));
  const reversed = <T>(dict: Record<string, T>): Record<string, T> => Object.fromEntries(Object.entries(dict).reverse());
  raw.populations = reversed(raw.populations);
  raw.species = reversed(raw.species);
  const same = release(raw);
  assert.deepEqual(distribution(snap, context(same), state(same)), original);
  const remote = { ...snap, selection: { ...snap.selection, regionId: 'region.second', positionId: 'position.second' } };
  const remoteCtx = context(config, 'region.second');
  assert.deepEqual(distribution(remote, remoteCtx, state(config)).candidates.map(({ populationId }) => populationId), ['population.second']);
  assert.throws(() => distribution(snap, remoteCtx, state(config)), fault('CONFIG_INVALID'));
  assert.throws(() => distribution({ ...snap, version: { ...snap.version, configVersion: 'old' } }, context(config), state(config)), fault('VERSION_UNSUPPORTED'));
});

test('M04 → M03 reaches the DI-01 activity cap and separately preserves zero activity', () => {
  const raw = configFixture();
  raw.probability.activityBounds = { min: 0.75, max: 2 };
  raw.timing.activity.max = 1;
  raw.baits[raw.initial.freeBaitId].attraction = 2e9;
  raw.species['species.carp'].baseActivity = 4;
  const config = release(raw);
  const snap = cast(config);
  const ctx = context(config);
  const capped = distribution(snap, ctx, state(config));
  assert.equal(capped.activity, 2);
  assert.equal(waitRate(snap, capped, config, config.ads.speedMultiplier), '8000000000000000');
  raw.environment['env.pond'].byDay['phase.day'].activity = 0;
  const zero = release(raw);
  const inactive = distribution(snap, context(zero), state(zero));
  assert.equal(inactive.candidates.length, 1);
  assert.equal(inactive.activity, 0);
  assert.equal(waitRate(snap, inactive, zero, 1), '0');
});

test('M04 applies scoped grade/color modifiers together with actual day and weather boundaries', () => {
  const raw = twoSpeciesConfig();
  const regionId = raw.initial.regionId;
  const positionId = raw.initial.positionId;
  const speciesId = 'species.carp';
  const carp = raw.species[speciesId];
  carp.colors.push({ ...carp.colors[0], id: 'gold' }, { ...carp.colors[0], id: 'white' });
  raw.probability.specialColorCap = 1;
  raw.world.anchorRealMs = 0;
  raw.world.anchorGameMs = 43_199_988;
  const weather = raw.weather[raw.regions[regionId].weatherProfileId];
  weather.durationGameMs.clear = { min: 12, max: 12 };
  weather.durationGameMs.rain = { min: 100, max: 100 };
  weather.transitions.clear = { rain: 1 };
  weather.transitions.rain = { rain: 1 };
  raw.environment['env.pond'].byDay['phase.night'].grade.TINY = 2;
  raw.environment['env.pond'].byWeather.rain = {
    activity: 1, speciesWeight: 1, prohibited: false, grade: { TINY: 0.5 }, color: { white: 0 },
  };
  const event = raw.events['event.env'] as EnvEvent;
  event.chance = 1;
  event.checkEveryGameMs = 12;
  event.durationGameMs = 24;
  event.modifiers = [
    { channel: 'GRADE_WEIGHT', regionId, positionId, speciesId, grade: 'TINY', factor: 2 },
    { channel: 'COLOR_WEIGHT', regionId, positionId, speciesId, colorId: 'gold', factor: 2 },
  ];
  const config = release(raw);
  const start = initializeEnvironment([config], emptyRng, seed, 0);
  const night = advanceEnvironment([config], start, seed, 1, 100).state;
  const snap = cast(config);
  const facts = state(config);
  const dayCtx = context(config, regionId, start);
  const nightCtx = context(config, regionId, night);
  assert.equal(dayCtx.environment.dayPhaseId, 'phase.day');
  assert.equal(nightCtx.environment.dayPhaseId, 'phase.night');
  assert.equal(nightCtx.environment.weatherId, 'rain');
  assert.deepEqual(nightCtx.environment.activeEvents, ['event.env']);
  const day = distribution(snap, dayCtx, facts);
  const changed = distribution(snap, nightCtx, facts);
  assert.equal(day.candidates[0].grades[0].weight, 1);
  assert.equal(changed.candidates[0].grades[0].weight, 2);
  assert.equal(changed.candidates[1].grades[0].weight, 1);
  assert.deepEqual(changed.candidates[0].colors, [
    { id: 'gold', probability: 2 / 3 }, { id: 'normal', probability: 1 / 3 }, { id: 'white', probability: 0 },
  ]);
});
