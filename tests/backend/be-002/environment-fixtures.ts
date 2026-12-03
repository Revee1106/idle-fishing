import type { EventDef, RngState } from '@idle-fishing/contracts';
import { makeConfig } from '../be-001/config-fixtures.ts';

type EnvironmentEvent = Extract<EventDef, { category: 'ENVIRONMENT' }>;

export function makeReleaseEnvironmentFixture() {
  const regionId = 'region.pond';
  const positionId = 'position.pond.shore';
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
  return { config, base, independent, population, visitor };
}

export function makePerformanceEnvironmentFixture() {
  const config = makeConfig();
  const originalRegion = config.regions['region.pond'];
  const regionIds = ['region.pond', 'region.delta', 'region.hidden'];
  const clear = { min: 900_000, max: 1_800_000 };
  config.weather[originalRegion.weatherProfileId] = {
    id: originalRegion.weatherProfileId,
    initial: { clear: 3, rain: 1 },
    transitions: { clear: { clear: 2, rain: 1 }, rain: { clear: 1, rain: 1 } },
    durationGameMs: { clear, rain: { min: 600_000, max: 1_200_000 } },
  };
  config.events = {};
  for (const regionId of regionIds) {
    const checks = [600_000, 840_000].map((period, index): EnvironmentEvent => ({
      id: `event.${regionId}.${index}`, category: 'ENVIRONMENT', regionId, stackGroup: 'group.weather',
      eligibility: index === 0 ? { type: 'ALL', children: [] } : { type: 'WEATHER', id: 'rain' },
      checkEveryGameMs: period, durationGameMs: 960_000, chance: index === 0 ? 0.35 : 0.55,
      modifiers: [{ channel: 'ACTIVITY', regionId, factor: 0.8 }],
    }));
    config.regions[regionId] = {
      ...originalRegion, id: regionId, hidden: regionId === 'region.hidden', eventIds: checks.map((event) => event.id),
    };
    for (const event of checks) config.events[event.id] = event;
  }
  const rootSeed = 1_314_159;
  const rng: RngState = { algorithm: 'XOSHIRO128SS_V1', streams: { species: [10, 20, 30, 40] } };
  return { config, regionIds, rootSeed, rng };
}
