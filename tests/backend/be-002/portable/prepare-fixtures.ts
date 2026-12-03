/** Node-side provenance for the fixed input pack and its schedule oracle. */
import assert from 'node:assert/strict';
import type { ConfigSnapshot, EventDef, Modifier, RngState } from '@idle-fishing/contracts';
import { validateConfig } from '../../../../packages/game-config/src/index.ts';
import { drawU53 } from '../../../../packages/game-core/src/random/index.ts';
import { rawJson, sealConfig } from '../../be-001/config-fixtures.ts';
import { makePerformanceEnvironmentFixture, makeReleaseEnvironmentFixture } from '../environment-fixtures.ts';
import type { EnvironmentCase, Frame } from './environment.ts';
import type { PerformanceInput } from './performance.ts';

type EnvEvent = Extract<EventDef, { category: 'ENVIRONMENT' }>;
const rootSeed = 123_456;
const rng: RngState = { algorithm: 'XOSHIRO128SS_V1', streams: { capture: [10, 20, 30, 40] } };
const pond = 'region.pond';
const hidden = 'region.hidden';
const plans: EnvironmentCase['plans'] = [
  { id: 'fixed-ms', budgets: [100], stepMs: 1, restore: false },
  { id: 'node-one', budgets: [1], stepMs: null, restore: false },
  { id: 'alternating', budgets: [1, 7], stepMs: 2, restore: false },
  { id: 'json-restore', budgets: [2, 1], stepMs: 2, restore: true },
];
type Timing = [weather: string, nextWeather: number, draws: number, active: [id: string, start: number, end: number][]];

function sealedSnapshot(config: ReturnType<typeof makeReleaseEnvironmentFixture>['config']): ConfigSnapshot {
  const validated = validateConfig(rawJson(sealConfig(config)), 'RELEASE');
  assert.ok(validated.ok, JSON.stringify(validated));
  return validated.data.config;
}

function tiesSnapshot(version: string): ConfigSnapshot {
  const { config } = makeReleaseEnvironmentFixture();
  config.version.configVersion = version;
  config.regions[hidden] = {
    ...config.regions[pond], id: hidden, hidden: true, eventIds: [], unlockCondition: { type: 'ANY', children: [] },
  };
  config.weather['weather.pond'].transitions.rain = { clear: 1 };
  config.weather['weather.pond'].durationGameMs = { clear: { min: 12, max: 12 }, rain: { min: 13, max: 36 } };
  config.events = {};
  for (const regionId of [pond, hidden]) {
    const ids = ['a', 'b', 'c'].map((suffix) => `event.${regionId}.${suffix}`);
    config.regions[regionId].eventIds = [...ids].reverse();
    ids.forEach((id, index) => {
      const event: EnvEvent = {
        id, regionId, category: 'ENVIRONMENT', stackGroup: index === 2 ? 'independent' : 'shared',
        eligibility: { type: 'ALL', children: [
          { type: 'WEATHER', id: index === 0 ? 'rain' : 'clear' },
          { type: 'DAY_PHASE', id: index === 0 ? 'phase.day' : 'phase.night' },
        ] },
        chance: 1, checkEveryGameMs: 12, durationGameMs: index === 0 ? 24 : 12,
        modifiers: index === 2 ? [{ channel: 'PROHIBIT', regionId }] : [],
      };
      config.events[id] = event;
    });
  }
  return sealedSnapshot(config);
}

/** Manual lifecycle from the RELEASE R1 contract. Offsets are real milliseconds. */
function lifecycle(offset: number): Timing {
  if (offset < 3) return ['clear', 3, 2, []];
  return ['rain', 103, 6, offset < 5 ? [['event.a-migration', 3, 5], ['event.c-other-group', 3, 5]] : []];
}

/** Manual timeline. In stable region order the first rain durations are 24,20,14,28 game ms. */
function ties(configVersion: string, regionId: string, offset: number): Timing {
  const late = configVersion === 'cfg.final.b' && regionId === pond;
  const a = `event.${regionId}.a`;
  const bc: Timing[3] = ['b', 'c'].map((suffix) => [`event.${regionId}.${suffix}`, late ? 4 : 3, late ? 5 : 4]);
  if (offset === 0) return ['clear', 1, 2, []];
  if (offset < 3) return ['rain', late ? 4 : 3, 5, [[a, 1, 3]]];
  if (offset === 3) return late ? ['rain', 4, 5, []] : ['clear', 4, 9, bc];
  if (late) return ['clear', 5, 9, bc];
  // On the second rain draw, a/pond gets 25 game ms, the other two get 21 and 22.
  return ['rain', configVersion === 'cfg.final.a' && regionId === pond ? 7 : 6, 11, []];
}

function expectedFrame(input: EnvironmentCase, at: number): Frame {
  const offset = at - input.at;
  let expectedRng = input.rng;
  const result: Frame = { state: { cursorMs: at, environment: {}, rng: expectedRng }, nextPhases: [], projections: [] };
  for (const cfg of input.configs) {
    const configVersion = cfg.version.configVersion;
    result.nextPhases.push({ configVersion, at: input.at + (offset < 3 ? 3 : 7_195_003) });
    for (const regionId of Object.keys(cfg.regions).sort()) {
      const isLifecycle = input.id === 'ENV-RELEASE-LIFECYCLE';
      const [weatherId, weather, count, intervals] = isLifecycle
        ? lifecycle(offset) : ties(configVersion, regionId, offset);
      const next = isLifecycle ? (offset < 3 ? 3 : 6) : offset + 1;
      const stream = JSON.stringify(['environment', configVersion, regionId]);
      // Independent ledger: predict state from the annotated draw count by the frozen RandomApi.
      // Neither the environment scheduler nor its outputs are used to form expectations.
      for (let i = 0; i < count; i++) expectedRng = drawU53(expectedRng, rootSeed, stream).state;
      result.state.environment[JSON.stringify([configVersion, regionId])] = {
        regionId, configVersion, weatherId, nextWeatherAt: input.at + weather,
        active: intervals.map(([eventId, start, end]) => ({ eventId, startAt: input.at + start, endAt: input.at + end })),
        nextChecks: Object.fromEntries([...cfg.regions[regionId].eventIds].sort().map((id) => [id, input.at + next])),
      };
      const activeEvents = intervals.map(([id]) => id);
      const modifiers = activeEvents.flatMap((eventId) =>
        (cfg.events[eventId] as EnvEvent).modifiers.map((modifier: Modifier) => ({ eventId, modifier })));
      result.projections.push({
        configVersion, snapshot: { regionId, gameMs: 59_964 + offset * 12, dayPhaseId: offset < 3 ? 'phase.day' : 'phase.night',
          weatherId, activeEvents }, modifiers,
        temporaryPopulations: modifiers.flatMap(({ modifier }) => modifier.channel === 'TEMP_POPULATION' ? [modifier.population] : []),
      });
    }
  }
  result.state.rng = expectedRng;
  return result;
}

export function prepareFixtures() {
  const release = sealedSnapshot(makeReleaseEnvironmentFixture().config);
  const at = release.world.anchorRealMs;
  const cases: EnvironmentCase[] = [
    { id: 'ENV-RELEASE-LIFECYCLE', configs: [release], rootSeed, rng, plans, at,
      target: at + 5, checkpoints: [0, 2, 3, 4, 5].map((t) => at + t) },
    { id: 'ENV-MULTI-VERSION-TIES', configs: [tiesSnapshot('cfg.final.a'), tiesSnapshot('cfg.final.b')], rootSeed, rng, plans, at,
      target: at + 4, checkpoints: [0, 1, 2, 3, 4].map((t) => at + t) },
  ];
  const oracle = cases.map((input) => ({ id: input.id, frames: input.checkpoints.map((t) => expectedFrame(input, t)) }));
  const load = makePerformanceEnvironmentFixture();
  const perfAt = load.config.world.anchorRealMs;
  const performance: PerformanceInput = {
    ...load, at: perfAt, target: perfAt + 86_400_000, sliceBudget: 48, warmups: 2, samples: 5,
  };
  return { cases, performance, oracle };
}
