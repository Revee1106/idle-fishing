import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Condition, EventDef, GameConfig, RngState } from '@idle-fishing/contracts';
import { makeConfig, rawJson, sealConfig } from '../be-001/config-fixtures.ts';
import { drawU53, environmentStreamName, PRNG_ALGORITHM } from '../../../packages/game-core/src/random/index.ts';
import { validateConfig } from '../../../packages/game-config/src/index.ts';
import {
  advanceEnvironment,
  environmentKey,
  evaluateEnvironmentCondition,
  initializeEnvironment,
  nextDayPhaseAt,
  projectEnvironment,
  worldTimeAt,
} from '../../../packages/game-core/src/environment/index.ts';

type EnvEvent = Extract<EventDef, { category: 'ENVIRONMENT' }>;
const rootSeed = 594;
const rng: RngState = { algorithm: PRNG_ALGORITHM, streams: { wait: [1, 2, 3, 4], capture: [7, 8, 9, 10] } };
const region = 'region.pond';
const hidden = 'region.hidden';
const phaseDay = 'phase.day';
const phaseNight = 'phase.night';
const unconditional: Condition = { type: 'ALL', children: [] };
const max = Number.MAX_SAFE_INTEGER;

function event(id: string, fields: Partial<EnvEvent> = {}): EnvEvent {
  return {
    id, category: 'ENVIRONMENT', regionId: region, stackGroup: id,
    eligibility: unconditional, checkEveryGameMs: 12, durationGameMs: 12, chance: 1, modifiers: [],
    ...fields,
  };
}

function fixture(events: EnvEvent[] = [], version = 'cfg.environment', includeHidden = false): GameConfig {
  const cfg = makeConfig();
  cfg.version.configVersion = version;
  cfg.world = {
    anchorRealMs: 0, anchorGameMs: 59_989, speed: 12,
    dayPhases: [{ id: phaseDay, startMinute: 0, endMinute: 1 }, { id: phaseNight, startMinute: 1, endMinute: 1440 }],
  };
  const profileId = cfg.regions[region].weatherProfileId;
  cfg.weather[profileId] = {
    id: profileId, initial: { clear: 1, rain: 0 },
    transitions: { clear: { rain: 1 }, rain: { rain: 1 } },
    durationGameMs: { clear: { min: 12, max: 12 }, rain: { min: 24, max: 60 } },
  };
  cfg.events = Object.fromEntries(events.map((e) => [e.id, e]));
  cfg.regions[region].eventIds = events.filter((e) => e.regionId === region).map((e) => e.id);
  if (includeHidden) {
    cfg.regions[hidden] = {
      ...cfg.regions[region], id: hidden, hidden: true,
      unlockCondition: { type: 'ANY', children: [] },
      eventIds: events.filter((e) => e.regionId === hidden).map((e) => e.id),
    };
  }
  return cfg;
}

function boot(configs: GameConfig[], at = 0, initial = rng) {
  return initializeEnvironment(configs, initial, rootSeed, at);
}

function regionState(cfg: GameConfig, state: ReturnType<typeof boot>, id = region) {
  return state.environment[environmentKey(cfg.version.configVersion, id)];
}

function drawTimes(name: string, count: number, state = rng) {
  for (let i = 0; i < count; i++) state = drawU53(state, rootSeed, name).state;
  return state.streams[name];
}

function code(expected: string) {
  return { name: 'CoreFault', code: expected };
}

test('C1 world time uses exact signed anchor arithmetic and half-open daily phases', () => {
  const { world } = fixture();
  assert.equal(worldTimeAt(world, 0), 59_989);
  assert.equal(worldTimeAt(world, 1), 60_001);
  assert.equal(nextDayPhaseAt(world, 0), 1);
  assert.equal(nextDayPhaseAt(world, 1), 7_195_001);
  assert.equal(nextDayPhaseAt(world, 7_195_001), 7_200_001);
  const exact = { ...world, anchorGameMs: 59_988, anchorRealMs: 10 };
  assert.equal(worldTimeAt(exact, 9), 59_976);
  assert.equal(worldTimeAt(exact, 11), 60_000);
  assert.equal(nextDayPhaseAt(exact, 10), 11);
  assert.equal(worldTimeAt({ ...world, anchorRealMs: max, anchorGameMs: max }, max - 1), max - 12);
  assert.throws(() => worldTimeAt({ ...world, anchorGameMs: max }, 1), code('NUMERIC_LIMIT'));
  assert.throws(() => worldTimeAt({ ...world, anchorGameMs: 0, anchorRealMs: 1 }, 0), code('NUMERIC_LIMIT'));
  assert.throws(() => worldTimeAt(world, -1), code('INVALID_ARGUMENT'));
  assert.throws(() => nextDayPhaseAt({ ...world, dayPhases: [] }, 0), code('CONFIG_INVALID'));
});

test('C2 weather initializes hidden regions, executes every switch and preserves draw counts across same-weather draws', () => {
  const cfg = fixture([], 'cfg.weather', true);
  const version = cfg.version.configVersion;
  const name = environmentStreamName(version, region);
  const initial = boot([cfg]);
  assert.equal(regionState(cfg, initial).weatherId, 'clear');
  assert.equal(regionState(cfg, initial).nextWeatherAt, 1);
  assert.deepEqual(initial.rng.streams[name], drawTimes(name, 2));
  assert.deepEqual(initial.rng.streams[environmentStreamName(version, hidden)], drawTimes(environmentStreamName(version, hidden), 2));
  const switched = advanceEnvironment([cfg], initial, rootSeed, 1, 1);
  assert.equal(regionState(cfg, switched.state).weatherId, 'rain');
  assert.equal(switched.metrics.weatherChanges, 2);
  assert.deepEqual(switched.state.rng.streams[name], drawTimes(name, 4));
  const next = regionState(cfg, switched.state).nextWeatherAt;
  const renewed = advanceEnvironment([cfg], switched.state, rootSeed, next, 100);
  assert.equal(regionState(cfg, renewed.state).weatherId, 'rain');
  assert.ok(regionState(cfg, renewed.state).nextWeatherAt > next);
  assert.deepEqual(renewed.state.rng.streams[name], drawTimes(name, 6));
  const reordered = fixture([], version, true);
  const profile = reordered.weather[reordered.regions[region].weatherProfileId];
  profile.initial = { rain: 0, clear: 1 };
  assert.deepEqual(boot([reordered]), initial);
});

test('C2 positive weights use stable ID order and an extreme integer duration stays representable', () => {
  const cfg = fixture([], 'cfg.wide');
  const profile = cfg.weather[cfg.regions[region].weatherProfileId];
  profile.initial = { rain: 1, clear: 1 };
  for (const id of ['clear', 'rain']) profile.durationGameMs[id] = { min: 1, max };
  const version = cfg.version.configVersion;
  const name = environmentStreamName(version, region);
  const first = drawU53(rng, rootSeed, name);
  const second = drawU53(first.state, rootSeed, name);
  const expectedWeather = first.u < 0.5 ? 'clear' : 'rain';
  const expectedGameMs = 1n + (BigInt(second.u * 2 ** 53) * BigInt(max)) / (1n << 53n);
  const a = boot([cfg]);
  assert.equal(regionState(cfg, a).weatherId, expectedWeather);
  assert.equal(regionState(cfg, a).nextWeatherAt, Number((expectedGameMs + 11n) / 12n));
  const reversed = structuredClone(cfg);
  reversed.weather[reversed.regions[region].weatherProfileId].initial = { clear: 1, rain: 1 };
  assert.deepEqual(boot([reversed]), a);
});

test('C3 resolves only environment predicates and rejects missing contexts, references, and over-budget trees', () => {
  const cfg = fixture();
  const context = { regionId: region, dayPhaseId: phaseNight, weatherId: 'rain' };
  const evaluate = (condition: Condition) => evaluateEnvironmentCondition(cfg, condition, context);
  assert.equal(evaluate(unconditional), true);
  assert.equal(evaluate({ type: 'ANY', children: [] }), false);
  assert.equal(evaluate({ type: 'ALL', children: [
    { type: 'CURRENT_REGION', id: region }, { type: 'DAY_PHASE', id: phaseNight },
    { type: 'NOT', child: { type: 'WEATHER', id: 'clear' } },
  ] }), true);
  assert.throws(() => evaluateEnvironmentCondition(cfg, { type: 'NOT', child: { type: 'WEATHER', id: 'clear' } }, {}), code('CONFIG_INVALID'));
  assert.throws(() => evaluate({ type: 'ANY', children: [unconditional, { type: 'LEVEL', min: '1' }] }), code('CONFIG_INVALID'));
  assert.throws(() => evaluate({ type: 'DAY_PHASE', id: 'missing' }), code('CONFIG_INVALID'));
  const depth = (size: number): Condition => size === 1 ? unconditional : { type: 'NOT', child: depth(size - 1) };
  assert.equal(evaluate(depth(32)), false);
  assert.throws(() => evaluate(depth(33)), code('CONFIG_INVALID'));
  assert.equal(evaluate({ type: 'ALL', children: Array(1023).fill(unconditional) }), true);
  assert.throws(() => evaluate({ type: 'ALL', children: Array(1024).fill(unconditional) }), code('CONFIG_INVALID'));
});

test('C4 ties remove expired events before weather and check in ID order against the new weather and day phase', () => {
  const events = [
    event('z-blocked', { stackGroup: 'shared' }),
    event('d-no-condition', { eligibility: { type: 'WEATHER', id: 'clear' } }),
    event('c-no-chance', { chance: 0 }),
    event('b-independent'),
    event('a-winner', { stackGroup: 'shared', eligibility: { type: 'ALL', children: [
      { type: 'DAY_PHASE', id: phaseNight }, { type: 'WEATHER', id: 'rain' },
    ] } }),
  ];
  const cfg = fixture(events);
  const name = environmentStreamName(cfg.version.configVersion, region);
  const initial = boot([cfg]);
  assert.deepEqual(regionState(cfg, initial).active, []);
  const first = advanceEnvironment([cfg], initial, rootSeed, 10, 1);
  assert.equal(first.state.cursorMs, 1);
  assert.equal(first.reachedTarget, false);
  assert.ok(first.processedNodes > 1);
  assert.deepEqual(regionState(cfg, first.state).active, [
    { eventId: 'a-winner', startAt: 1, endAt: 2 }, { eventId: 'b-independent', startAt: 1, endAt: 2 },
  ]);
  assert.deepEqual(first.state.rng.streams[name], drawTimes(name, 7));
  assert.equal(regionState(cfg, first.state).nextChecks['z-blocked'], 2);
  const second = advanceEnvironment([cfg], first.state, rootSeed, 2, 1);
  assert.deepEqual(regionState(cfg, second.state).active, [
    { eventId: 'a-winner', startAt: 2, endAt: 3 }, { eventId: 'b-independent', startAt: 2, endAt: 3 },
  ]);
  assert.deepEqual(second.state.rng.streams[name], drawTimes(name, 10));
  assert.deepEqual(advanceEnvironment([cfg], second.state, rootSeed, 2, 10).state, second.state);
});

test('C5 projection keeps raw modifiers, zero and prohibit and detaches temporary personal eligibility', () => {
  const population = {
    ...Object.values(makeConfig().populations)[0], id: 'population.temporary',
    eligibility: { type: 'LEVEL', min: '3' } as Condition,
  };
  const cfg = fixture([
    event('z-blocked', { stackGroup: 'shared', checkEveryGameMs: 24, modifiers: [{ channel: 'ACTIVITY', regionId: region, factor: 2 }] }),
    event('b-other', { modifiers: [{ channel: 'PROHIBIT', regionId: region }] }),
    event('a-temp', { stackGroup: 'shared', checkEveryGameMs: 24, modifiers: [
      { channel: 'TEMP_POPULATION', regionId: region, population },
      { channel: 'SPECIES_WEIGHT', regionId: region, factor: 0 },
    ] }),
  ]);
  const view = (state: ReturnType<typeof boot>) =>
    projectEnvironment(cfg, state.environment, region, state.cursorMs);
  const initial = boot([cfg]);
  assert.deepEqual(view(initial).temporaryPopulations, []);
  const live = advanceEnvironment([cfg], initial, rootSeed, 2, 100).state;
  const before = JSON.stringify([cfg, live]);
  const projected = view(live);
  assert.deepEqual(projected.snapshot.activeEvents, ['a-temp', 'b-other']);
  assert.equal(projected.snapshot.dayPhaseId, phaseNight);
  assert.equal(projected.snapshot.weatherId, 'rain');
  assert.equal(projected.configVersion, cfg.version.configVersion);
  assert.deepEqual(projected.modifiers.map((entry) => [entry.eventId, entry.modifier.channel]), [
    ['a-temp', 'TEMP_POPULATION'], ['a-temp', 'SPECIES_WEIGHT'], ['b-other', 'PROHIBIT'],
  ]);
  assert.deepEqual(projected.temporaryPopulations, [population]);
  projected.temporaryPopulations[0].eligibility = unconditional;
  projected.snapshot.activeEvents.length = 0;
  assert.equal(JSON.stringify([cfg, live]), before);
  assert.deepEqual(view(live).temporaryPopulations, [population]);
  const expired = advanceEnvironment([cfg], live, rootSeed, 3, 100).state;
  assert.deepEqual(view(expired).temporaryPopulations, []);
});

test('C6/C7 complete candidate and RNG agree across time slices, node budgets, exact boundaries and JSON recovery', () => {
  const population = { ...Object.values(makeConfig().populations)[0], id: 'population.restore' };
  const events = [
    event('x', { checkEveryGameMs: 37, durationGameMs: 81, chance: 0.5 }),
    event('y', { checkEveryGameMs: 61, durationGameMs: 35, stackGroup: 'x' }),
    event('z', { regionId: hidden, checkEveryGameMs: 35, durationGameMs: 42, stackGroup: 'x' }),
    event('migration', { checkEveryGameMs: 149 * 12, durationGameMs: 11 * 12,
      modifiers: [{ channel: 'TEMP_POPULATION', regionId: region, population }] }),
  ];
  const configs = [fixture(events, 'cfg.b', true), fixture(events, 'cfg.a', true)];
  const initial = boot(configs);
  const target = 300;
  const complete = advanceEnvironment(configs, initial, rootSeed, target, 100_000).state;
  assert.deepEqual(projectEnvironment(configs[0], complete.environment, region, target).temporaryPopulations, [population]);
  assert.deepEqual(projectEnvironment(configs[0], complete.environment, hidden, target).temporaryPopulations, []);
  assert.deepEqual(boot([...configs].reverse()), initial);
  assert.deepEqual(complete.rng.streams.wait, rng.streams.wait);
  assert.deepEqual(complete.rng.streams.capture, rng.streams.capture);
  assert.notDeepEqual(complete.rng.streams[environmentStreamName('cfg.a', region)],
    complete.rng.streams[environmentStreamName('cfg.b', region)]);
  assert.notDeepEqual(complete.rng.streams[environmentStreamName('cfg.a', region)],
    complete.rng.streams[environmentStreamName('cfg.a', hidden)]);
  for (const [mode, budget] of [['fixed', 1000], ['random', 1000], ['single-node', 1], ['alternate', 3], ['restore', 4], ['boundary', 2]] as const) {
    let state = initial;
    let scheduleSeed = 18;
    let index = 0;
    while (state.cursorMs < target) {
      assert.ok(index++ < 1000);
      scheduleSeed = (Math.imul(scheduleSeed, 1664525) + 1013904223) >>> 0;
      const stop = mode === 'fixed' ? state.cursorMs + 9 : mode === 'random' ? state.cursorMs + 1 + scheduleSeed % 19
        : mode === 'boundary' && index === 1 ? 1 : target;
      const cap = mode === 'alternate' ? (index % 2 ? budget : 9) : budget;
      const next = advanceEnvironment(configs, state, rootSeed, Math.min(stop, target), cap).state;
      assert.ok(next.cursorMs > state.cursorMs);
      state = mode === 'restore' ? JSON.parse(JSON.stringify(next)) : next;
    }
    assert.deepEqual(state, complete, mode);
    for (const config of configs) {
      for (const id of [region, hidden]) {
        const project = (candidate: typeof state) => projectEnvironment(config, candidate.environment, id, candidate.cursorMs);
        assert.deepEqual(project(state), project(complete), mode);
      }
    }
  }
  assert.deepEqual(initial, boot(configs));
});

test('invalid inputs and failed candidates leave state, RNG and configuration intact', () => {
  const cfg = fixture([event('event.one')]);
  const state = boot([cfg]);
  const snapshot = structuredClone([cfg, state]);
  assert.throws(() => advanceEnvironment([cfg], state, rootSeed, -1, 1), code('INVALID_ARGUMENT'));
  assert.throws(() => advanceEnvironment([cfg], state, rootSeed, 1, 0), code('INVALID_ARGUMENT'));
  assert.throws(() => advanceEnvironment([], state, rootSeed, 1, 1), code('VERSION_UNSUPPORTED'));
  assert.throws(() => advanceEnvironment([cfg], { ...state, rng: { ...rng, streams: { wait: [0, 0, 0, 0] } } }, rootSeed, 0, 1), code('INVALID_ARGUMENT'));
  assert.throws(() => projectEnvironment(cfg, state.environment, 'missing', 0), code('CONFIG_INVALID'));
  const bad = structuredClone(state);
  regionState(cfg, bad).nextWeatherAt = 0;
  assert.throws(() => advanceEnvironment([cfg], bad, rootSeed, 1, 1), code('INVARIANT_VIOLATION'));
  assert.deepEqual([cfg, state], snapshot);

  const almost = fixture([event('event.one', { durationGameMs: 1_200 })]);
  almost.world.anchorRealMs = max - 1;
  const input = boot([almost], max - 1);
  const original = structuredClone([almost, input]);
  assert.throws(() => advanceEnvironment([almost], input, rootSeed, max, 100), code('NUMERIC_LIMIT'));
  assert.deepEqual([almost, input], original);
});

test('separate out-of-range weather, event check and expiry calculations fail atomically', () => {
  const atMax = fixture();
  atMax.world.anchorRealMs = max;
  assert.throws(() => boot([atMax], max), (err) => {
    assert.match(String(err), /next weather boundary/);
    return (err as { code: string }).code === 'NUMERIC_LIMIT';
  });
  for (const [name, start, period, duration, expected] of [
    ['first check', max - 1, 24, 12, /initial environment event check/],
    ['repeated check', max - 4, 36, 12, /next environment event check/],
    ['expiry', max - 3, 12, 48, /environment event expiry/],
  ] as const) {
    const cfg = fixture([event('event.boundary', { checkEveryGameMs: period, durationGameMs: duration })]);
    cfg.world.anchorRealMs = start;
    cfg.weather[cfg.regions[region].weatherProfileId].durationGameMs.clear = { min: 120, max: 120 };
    const expectedFault = (err: unknown) => {
      assert.match(String(err), expected, name);
      return (err as { code: string }).code === 'NUMERIC_LIMIT';
    };
    if (name === 'first check') {
      assert.throws(() => boot([cfg], start), expectedFault);
      continue;
    }
    cfg.weather[cfg.regions[region].weatherProfileId].durationGameMs.clear = { min: 12 * (max - start), max: 12 * (max - start) };
    const state = boot([cfg], start);
    const before = structuredClone([state, cfg]);
    assert.throws(() => advanceEnvironment([cfg], state, rootSeed, max - 1, 100), expectedFault);
    assert.deepEqual([state, cfg], before);
  }
});

test('RELEASE fixtures wire directly into the environment entry and reject invalid CFG06 durations at ingress', () => {
  const cfg = makeConfig({ experiment: false });
  const validated = validateConfig(rawJson(sealConfig(cfg)), 'RELEASE');
  assert.equal(validated.ok, true);
  if (!validated.ok) return;
  const { config } = validated.data;
  const at = config.world.anchorRealMs;
  const state = initializeEnvironment([config], rng, rootSeed, at);
  const result = advanceEnvironment([config], state, rootSeed, at + 60_000, 20_000);
  assert.equal(result.reachedTarget, true);
  assert.equal(projectEnvironment(config, result.state.environment, region, at + 60_000).snapshot.gameMs, 720_000);
  for (const target of ['weather', 'period', 'expiry'] as const) {
    const invalid = structuredClone(cfg);
    const profile = invalid.weather[invalid.regions[region].weatherProfileId];
    const env = invalid.events['event.env'] as EnvEvent;
    if (target === 'weather') profile.durationGameMs.clear.min = 0;
    if (target === 'period') env.checkEveryGameMs = 0;
    if (target === 'expiry') env.durationGameMs = 0;
    const ingress = validateConfig(rawJson(sealConfig(invalid)), 'RELEASE');
    assert.equal(ingress.ok, false);
    if (!ingress.ok) assert.ok(ingress.error.issues.some(({ code }) => code.startsWith('CFG06_')));
    assert.throws(() => boot([invalid], at), code('CONFIG_INVALID'));
  }
  const missingProfile = structuredClone(cfg);
  delete missingProfile.weather[missingProfile.regions[region].weatherProfileId];
  assert.throws(() => boot([missingProfile], at), code('CONFIG_INVALID'));
});

test('restored state cannot lose expected streams or schedule keys, and time cannot move backwards', () => {
  const cfg = fixture([event('event.one')]);
  const first = advanceEnvironment([cfg], boot([cfg]), rootSeed, 1, 100).state;
  assert.throws(() => advanceEnvironment([cfg], first, rootSeed, 0, 1), code('INVALID_ARGUMENT'));
  for (const budget of [NaN, 1.5, -2, max + 1]) {
    assert.throws(() => advanceEnvironment([cfg], first, rootSeed, 1, budget), code('INVALID_ARGUMENT'));
  }
  const key = environmentKey(cfg.version.configVersion, region);
  assert.equal(key, JSON.stringify([cfg.version.configVersion, region]));
  const missing = structuredClone(first);
  delete missing.rng.streams[environmentStreamName(cfg.version.configVersion, region)];
  assert.throws(() => advanceEnvironment([cfg], missing, rootSeed, 1, 1), code('INVARIANT_VIOLATION'));
  const lostCheck = structuredClone(first);
  delete lostCheck.environment[key].nextChecks['event.one'];
  assert.throws(() => advanceEnvironment([cfg], lostCheck, rootSeed, 1, 1), code('INVARIANT_VIOLATION'));
  const repeated = structuredClone(first);
  repeated.environment[key].active.push({ ...repeated.environment[key].active[0] });
  assert.throws(() => advanceEnvironment([cfg], repeated, rootSeed, 1, 1), code('INVARIANT_VIOLATION'));
  const copy = advanceEnvironment([cfg], first, rootSeed, 1, 1).state;
  assert.deepEqual(copy, first);
  copy.rng.streams.wait[0] = 100;
  copy.environment[key].active[0].startAt = 0;
  assert.deepEqual(first.rng.streams.wait, rng.streams.wait);
  assert.equal(first.environment[key].active[0].startAt, 1);
});
