import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { EventDef, RngState } from '@idle-fishing/contracts';
import { makeConfig } from '../be-001/config-fixtures.ts';
import {
  advanceEnvironment, environmentKey, initializeEnvironment, projectEnvironment, type EnvironmentState,
} from '../../../packages/game-core/src/environment/index.ts';

type EnvEvent = Extract<EventDef, { category: 'ENVIRONMENT' }>;
const region = 'region.pond';
const seed = 89;
const rng: RngState = { algorithm: 'XOSHIRO128SS_V1', streams: { wait: [1, 2, 3, 4] } };
const invariant = { name: 'CoreFault', code: 'INVARIANT_VIOLATION' };

function fixture() {
  const config = makeConfig();
  config.world.anchorRealMs = 0;
  config.weather['weather.pond'].durationGameMs.clear = { min: 120, max: 120 };
  const event = config.events['event.env'] as EnvEvent;
  event.chance = 1;
  event.checkEveryGameMs = 12;
  event.durationGameMs = 24;
  event.modifiers = [{ channel: 'SPECIES_WEIGHT', regionId: region, factor: 0 }];
  const other = { ...event, id: 'event.same-group', modifiers: [] };
  config.events[other.id] = other;
  config.regions[region].eventIds.push(other.id);
  const initial = initializeEnvironment([config], rng, seed, 0);
  const key = environmentKey(config.version.configVersion, region);
  const project = (state: EnvironmentState) => projectEnvironment(config, state, region);
  return { config, initial, key, project };
}

test('C-R1-04 refuses a projection when an event check or weather change is due', async (t) => {
  const { config, initial, key, project } = fixture();
  assert.equal(initial.cursorMs, 0);
  assert.equal(initial.environment[key].nextChecks['event.env'], 1);
  assert.equal(initial.environment[key].nextWeatherAt, 10);
  assert.equal(project(initial).snapshot.gameMs, 0);
  await t.test('unprocessed event check at t=1', (subtest) => {
    let observed = 'rejected';
    try {
      const result = project({ ...initial, cursorMs: 1 });
      observed = `accepted: ${JSON.stringify(result.snapshot)}`;
    } catch (error) {
      assert.match(String(error), /invalid/i);
    }
    subtest.diagnostic(`cursor=0, nextCheck=1, nextWeather=10, requested t=1: ${observed}`);
    assert.throws(() => project({ ...initial, cursorMs: 1 }), invariant);
  });
  await t.test('unprocessed weather boundary', () => {
    const state = advanceEnvironment([config], initial, seed, 9, 100).state;
    assert.equal(state.environment[key].nextWeatherAt, 10);
    assert.throws(() => project({ ...state, cursorMs: 10 }), invariant);
  });
  const next = advanceEnvironment([config], initial, seed, 1, 1);
  assert.equal(next.state.cursorMs, 1);
  assert.equal(next.state.environment[key].nextChecks['event.same-group'], 2);
  assert.deepEqual(project(next.state).snapshot.activeEvents, ['event.env']);
});

test('C-R1-04 rejects damaged candidate identities, checks and active events without mutation', async (t) => {
  const { config, initial, key, project } = fixture();
  const live = advanceEnvironment([config], initial, seed, 2, 100).state;
  const cases: [string, (state: EnvironmentState['environment'][string]) => void][] = [
    ['weather due', (s) => { s.nextWeatherAt = 2; }],
    ['check due', (s) => { s.nextChecks['event.env'] = 2; }],
    ['check missing', (s) => { delete s.nextChecks['event.env']; }],
    ['check with wrong ID', (s) => { delete s.nextChecks['event.env']; s.nextChecks['event.fake'] = 3; }],
    ['check beyond fixed period', (s) => { s.nextChecks['event.env'] = 6; }],
    ['wrong region', (s) => { s.regionId = 'region.other'; }],
    ['wrong version', (s) => { s.configVersion = 'cfg.other'; }],
    ['future active', (s) => { s.active[0].startAt = 3; s.active[0].endAt = 5; }],
    ['expired active', (s) => { s.active[0].startAt = 0; s.active[0].endAt = 2; }],
    ['invalid active duration', (s) => { s.active[0].endAt = 4; }],
    ['unknown active', (s) => { s.active[0].eventId = 'event.fake'; }],
    ['two active events in one group', (s) => { s.active.push({ ...s.active[0], eventId: 'event.same-group' }); }],
  ];
  for (const [name, damage] of cases) {
    await t.test(name, () => {
      const state = structuredClone(live);
      damage(state.environment[key]);
      const before = structuredClone([config, state]);
      assert.throws(() => project(state), invariant);
      assert.deepEqual([config, state], before);
    });
  }
  const before = structuredClone([config, live]);
  const read = project(live);
  read.snapshot.activeEvents.length = 0;
  read.modifiers[0].modifier.regionId = 'region.changed';
  assert.deepEqual([config, live], before);
  assert.deepEqual(project(live).snapshot.activeEvents, ['event.env']);
});
