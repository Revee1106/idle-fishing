import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConfigValidation, EventDef, GameConfig, Modifier, RngState } from '@idle-fishing/contracts';
import { validateConfig } from '../../../packages/game-config/src/index.ts';
import { advanceEnvironment, initializeEnvironment, projectEnvironment } from '../../../packages/game-core/src/environment/index.ts';
import { makeConfig, rawJson, sealConfig } from './config-fixtures.ts';

type EnvironmentEvent = Extract<EventDef, { category: 'ENVIRONMENT' }>;
type OrdinaryModifier = Exclude<Modifier, { channel: 'TEMP_POPULATION' }>;
const region = 'region.pond';
const other = 'region.other';
const eventId = 'event.env';
const eventPath = '/config/events/event.env';
const modifierPath = eventPath + '/modifiers/0';
const rng: RngState = { algorithm: 'XOSHIRO128SS_V1', streams: {} };

function release(config: GameConfig): ConfigValidation {
  return validateConfig(rawJson(sealConfig(config)), 'RELEASE');
}

function expectError(result: ConfigValidation, code: string, path: string): void {
  assert.equal(result.ok, false, `RELEASE accepted invalid input; expected ${code} at ${path}`);
  if (result.ok) return;
  assert.ok(result.error.issues.some((issue) => issue.code === code && issue.path === path && issue.severity === 'ERROR'),
    JSON.stringify(result.error.issues));
}

function addOtherRegion(config: GameConfig): void {
  config.regions[other] = { ...config.regions[region], id: other, hidden: true, eventIds: [] };
}

function runtimeFault(run: () => unknown): string {
  try {
    run();
    return 'accepted';
  } catch (error) {
    assert.ok(error instanceof Error && 'code' in error);
    return String(error.code);
  }
}

test('C-R1-01 RELEASE rejects repeated day phase IDs at the duplicate id field', (t) => {
  const config = makeConfig({ experiment: false });
  const good = release(config);
  assert.equal(good.ok, true);
  const at = config.world.anchorRealMs;
  if (good.ok) assert.doesNotThrow(() => initializeEnvironment([good.data.config], rng, 108, at));

  config.world.dayPhases[1].id = config.world.dayPhases[0].id;
  delete config.environment['env.pond'].byDay['phase.night'];
  const result = release(config);
  const core = runtimeFault(() => initializeEnvironment([result.ok ? result.data.config : config], rng, 108, at));
  t.diagnostic(`duplicate phases: RELEASE=${result.ok ? 'ACCEPTED' : 'REJECTED'}; initialization=${core}`);
  assert.equal(core, 'CONFIG_INVALID');
  expectError(result, 'CFG01_DUPLICATE_ID', '/config/world/dayPhases/1/id');
});

const modifiers: OrdinaryModifier[] = [
  { channel: 'ACTIVITY', regionId: region, factor: 1 },
  { channel: 'SPECIES_WEIGHT', regionId: region, factor: 0 },
  { channel: 'GRADE_WEIGHT', regionId: region, factor: 1, grade: 'NORMAL' },
  { channel: 'COLOR_WEIGHT', regionId: region, factor: 1, colorId: 'normal' },
  { channel: 'PROHIBIT', regionId: region },
];

for (const modifier of modifiers) {
  test(`C-R1-02 ${modifier.channel} accepts legal scope and rejects region mismatch and every missing reference`, async (t) => {
    const makeScoped = (scope: Partial<Pick<OrdinaryModifier, 'regionId' | 'positionId' | 'speciesId'>> = {}) => {
      const config = makeConfig({ experiment: false });
      addOtherRegion(config);
      config.positions['position.other.closed'] = {
        ...config.positions['position.pond.shore'], id: 'position.other.closed', regionId: other, enabled: false,
      };
      const event = config.events[eventId] as EnvironmentEvent;
      event.chance = 1;
      event.modifiers = [{ ...modifier, positionId: 'position.pond.shore', speciesId: 'species.carp', ...scope }];
      return config;
    };
    const good = release(makeScoped());
    assert.equal(good.ok, true, JSON.stringify(good));
    await t.test('mismatched region', (subtest) => {
      const config = makeScoped({ regionId: other, positionId: 'position.other.closed' });
      const result = release(config);
      const snapshot = result.ok ? result.data.config : config;
      const at = snapshot.world.anchorRealMs;
      const initial = initializeEnvironment([snapshot], rng, 108, at);
      const live = advanceEnvironment([snapshot], initial, 108, at + 5000, 200).state;
      assert.equal(live.cursorMs, at + 5000);
      const core = runtimeFault(() => projectEnvironment(snapshot, live, region));
      subtest.diagnostic(`${modifier.channel}: RELEASE=${result.ok ? 'ACCEPTED' : 'REJECTED'}; projection=${core}`);
      assert.equal(core, 'CONFIG_INVALID');
      expectError(result, 'CFG01_EVENT_SCOPE', modifierPath + '/regionId');
    });
    for (const field of ['regionId', 'positionId', 'speciesId'] as const) {
      await t.test(`missing ${field}`, () => {
        expectError(release(makeScoped({ [field]: 'missing' })), 'REF_MISSING', modifierPath + '/' + field);
      });
    }
    await t.test('position in another region', () => {
      expectError(release(makeScoped({ positionId: 'position.other.closed' })), 'CFG01_EVENT_SCOPE', modifierPath + '/positionId');
    });
  });
}

test('C-R1-03 RELEASE accepts correct association and rejects unmounted, cross-region, duplicate and personal associations', async (t) => {
  const good = makeConfig({ experiment: false });
  assert.equal(release(good).ok, true);
  await t.test('unmounted environment event', (subtest) => {
    const config = structuredClone(good);
    config.regions[region].eventIds = [];
    const result = release(config);
    subtest.diagnostic(`unmounted event: RELEASE=${result.ok ? 'ACCEPTED' : 'REJECTED'}`);
    expectError(result, 'CFG01_EVENT_SCOPE', eventPath + '/regionId');
  });
  await t.test('wrong region', () => {
    const config = structuredClone(good);
    addOtherRegion(config);
    config.regions[other].eventIds = [eventId];
    expectError(release(config), 'CFG01_EVENT_SCOPE', '/config/regions/region.other/eventIds/0');
  });
  await t.test('duplicate ID', () => {
    const config = structuredClone(good);
    config.regions[region].eventIds.push(eventId);
    expectError(release(config), 'SCHEMA_UNIQUE', '/config/regions/region.pond/eventIds/1');
  });
  await t.test('personal event in environment list', () => {
    const config = structuredClone(good);
    config.events['event.personal'] = {
      id: 'event.personal', category: 'ENCOUNTER', presentationKey: 'name.encounter',
      eligibility: { type: 'ALL', children: [] },
    };
    config.regions[region].eventIds.push('event.personal');
    const at = config.world.anchorRealMs;
    expectError(release(config), 'CFG01_EVENT_SCOPE', '/config/regions/region.pond/eventIds/1');
    assert.equal(runtimeFault(() => initializeEnvironment([config], rng, 108, at)), 'CONFIG_INVALID');
  });
});
