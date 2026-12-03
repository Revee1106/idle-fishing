import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { EventDef, RngState } from '@idle-fishing/contracts';
import { validateConfig } from '../../../packages/game-config/src/index.ts';
import {
  advanceEnvironment, environmentKey, initializeEnvironment, projectEnvironment, type EnvironmentState,
} from '../../../packages/game-core/src/environment/index.ts';
import { drawU53, environmentStreamName } from '../../../packages/game-core/src/random/index.ts';
import { makeConfig, rawJson, sealConfig } from '../be-001/config-fixtures.ts';

const regionId = 'region.pond';
const positionId = 'position.pond.shore';
const seed = 123_456;
const rng: RngState = { algorithm: 'XOSHIRO128SS_V1', streams: { capture: [10, 20, 30, 40] } };
type EnvironmentEvent = Extract<EventDef, { category: 'ENVIRONMENT' }>;

test('C-R1-05 a validated RELEASE snapshot drives weather, event and temporary population lifecycle through restore', (t) => {
  const config = makeConfig({ experiment: false });
  config.world.anchorGameMs = 59_964;
  config.world.dayPhases[0].endMinute = 1;
  config.world.dayPhases[1].startMinute = 1;
  config.weather['weather.pond'] = {
    id: 'weather.pond', initial: { clear: 1 }, transitions: { clear: { rain: 1 }, rain: { rain: 1 } },
    durationGameMs: { clear: { min: 36, max: 36 }, rain: { min: 1200, max: 1200 } },
  };
  config.environment['env.pond'].byWeather.rain = structuredClone(config.environment['env.pond'].byWeather.clear);
  const visitor = structuredClone(config.species['species.carp']);
  visitor.id = 'species.visitor';
  visitor.nameKey = 'name.species.visitor';
  config.species[visitor.id] = visitor;
  const population = structuredClone(config.populations['population.pond.carp']);
  population.id = 'population.visitor';
  population.speciesId = visitor.id;
  population.eligibility = { type: 'LEVEL', min: '1' };
  const base: EnvironmentEvent = {
    id: 'event.a-migration', category: 'ENVIRONMENT', regionId, stackGroup: 'migration',
    checkEveryGameMs: 36, durationGameMs: 24, chance: 1,
    eligibility: { type: 'ALL', children: [{ type: 'WEATHER', id: 'rain' }, { type: 'DAY_PHASE', id: 'phase.night' }] },
    modifiers: [{ channel: 'TEMP_POPULATION', regionId, population }],
  };
  const blocked: EnvironmentEvent = {
    ...base, id: 'event.b-same-group',
    modifiers: [{ channel: 'ACTIVITY', regionId, positionId, speciesId: visitor.id, factor: 0.8 }],
  };
  const independent: EnvironmentEvent = {
    ...base, id: 'event.c-other-group', stackGroup: 'different',
    modifiers: [{ channel: 'SPECIES_WEIGHT', regionId, positionId, speciesId: 'species.carp', factor: 0 }],
  };
  config.events = { [independent.id]: independent, [blocked.id]: blocked, [base.id]: base };
  config.regions[regionId].eventIds = [blocked.id, independent.id, base.id];
  const released = validateConfig(rawJson(sealConfig(config)), 'RELEASE');
  assert.equal(released.ok, true, JSON.stringify(released));
  if (!released.ok) return;
  const snapshot = released.data.config;
  const at = snapshot.world.anchorRealMs;
  const key = environmentKey(snapshot.version.configVersion, regionId);
  const stream = environmentStreamName(snapshot.version.configVersion, regionId);
  const advance = (state: EnvironmentState, elapsed: number, budget = 100) =>
    advanceEnvironment([snapshot], state, seed, at + elapsed, budget);
  const view = (state: EnvironmentState) => projectEnvironment(snapshot, state, regionId);
  const initial = initializeEnvironment([snapshot], rng, seed, at);
  const original = structuredClone([snapshot, initial]);
  const first = view(initial);
  assert.equal(first.snapshot.gameMs, 59_964);
  assert.equal(first.snapshot.weatherId, 'clear');
  assert.equal(first.snapshot.dayPhaseId, 'phase.day');
  assert.deepEqual(first.temporaryPopulations, []);
  assert.equal(initial.environment[key].nextWeatherAt, at + 3);
  assert.ok(Object.values(initial.environment[key].nextChecks).every((next) => next === at + 3));
  const active = advance(initial, 4);
  assert.equal(active.metrics.weatherChanges, 1);
  assert.equal(active.metrics.eventChecks, 3);
  assert.equal(active.metrics.eventStarts, 2);
  assert.equal(active.state.environment[key].nextWeatherAt, at + 103);
  assert.deepEqual(active.state.environment[key].active, [base.id, independent.id].map((eventId) => ({
    eventId, startAt: at + 3, endAt: at + 5,
  })));
  assert.ok(Object.values(active.state.environment[key].nextChecks).every((next) => next === at + 6));
  const projected = view(active.state);
  assert.equal(projected.snapshot.dayPhaseId, 'phase.night');
  assert.equal(projected.snapshot.weatherId, 'rain');
  assert.deepEqual(projected.snapshot.activeEvents, [base.id, independent.id]);
  assert.deepEqual(projected.temporaryPopulations, [population]);
  assert.deepEqual(projected.modifiers.map((entry) => entry.modifier.channel), ['TEMP_POPULATION', 'SPECIES_WEIGHT']);
  assert.equal(Object.values(snapshot.populations).some((entry) => entry.speciesId === visitor.id), false);
  let expectedRng = rng;
  for (let i = 0; i < 6; i++) expectedRng = drawU53(expectedRng, seed, stream).state;
  assert.deepEqual(active.state.rng, expectedRng);
  const expiry = advance(initial, 5);
  assert.equal(expiry.metrics.eventExpirations, 2);
  assert.deepEqual(view(expiry.state).temporaryPopulations, []);
  assert.deepEqual(expiry.state.rng, expectedRng);
  for (const [label, intermediate] of [
    ['time slices', advance(advance(initial, 2).state, 3).state],
    ['node budget of 1', advance(initial, 4, 1).state],
    ['JSON restore', JSON.parse(JSON.stringify(advance(initial, 3).state)) as EnvironmentState],
  ] as const) {
    assert.equal(intermediate.cursorMs, at + 3, label);
    const through = advance(intermediate, 4, 1).state;
    const after = advance(through, 5, 1).state;
    assert.deepEqual(through, active.state, label);
    assert.deepEqual(view(through), projected, label);
    assert.deepEqual(after, expiry.state, label);
    assert.deepEqual(view(after), view(expiry.state), label);
  }
  assert.deepEqual([snapshot, initial], original);
  t.diagnostic(`RELEASE accepted configHash=${snapshot.contentHash}; at+3 rain/phase.night starts 2 events; at+5 expires both; complete RNG equals 6 official draws`);
});
