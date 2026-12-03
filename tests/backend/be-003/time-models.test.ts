import assert from 'node:assert/strict';
import { test } from 'node:test';
import { castWork, prepareWork, waitDemand, waitRate } from '../../../packages/game-core/src/models/index.ts';
import { integrateWork, completionTimeMs } from '../../../packages/game-core/src/time/index.ts';
import { cast, configFixture, distribution, fault, release, state } from './fixtures.ts';

test('M03-01 locked cast uses 3m, AGI 100, and verified RELEASE config for 1040000000 micro-work', () => {
  const cfg = release(), snapshot = cast(cfg), player = state(cfg);
  const prior = structuredClone(snapshot);
  player.level = '500';
  player.allocated.agility = '90071992547409930000';
  player.fishing.selection.rodId = 'rod.special';
  assert.equal(castWork(snapshot, cfg), '1040000000');
  assert.deepEqual(snapshot, prior);
});

test('cast and prepare respect work bounds, positive subunit round-up and version components', () => {
  const config = configFixture(), snap = cast(config);
  config.timing.cast.minWorkMs = 1500;
  assert.equal(castWork(snap, config), '1500000000');
  config.timing.cast.minWorkMs = 0;
  config.timing.cast.maxWorkMs = 150;
  assert.equal(castWork(snap, config), '150000000');
  config.rods[snap.selection.rodId].castBaseMs = 1;
  config.rods[snap.selection.rodId].castMsPerM = 0;
  config.attributes.castAgility.maxEffect = 1 - 2 ** -30;
  snap.stats.agility = '10000000000000000000000';
  assert.equal(castWork(snap, config), '1');
  for (const [field, value] of [['schemaVersion', 2], ['engineVersion', 'stale'], ['configVersion', 'stale']] as const) {
    const stale = { ...snap, version: { ...snap.version, [field]: value } };
    assert.throws(() => castWork(stale, config), fault('VERSION_UNSUPPORTED'));
    assert.throws(() => prepareWork(stale, 'SUCCESS', undefined, config), fault('VERSION_UNSUPPORTED'));
    assert.throws(() => waitRate(stale, distribution(), config, 1), fault('VERSION_UNSUPPORTED'));
  }
  snap.stats.agility = '01';
  assert.throws(() => castWork(snap, config), fault('INVALID_ARGUMENT'));
  assert.throws(() => prepareWork(snap, 'SUCCESS', undefined, config), fault('INVALID_ARGUMENT'));
});

test('non-finite cast intermediates and unsafe action quantization fail before any plausible return', () => {
  const cfg = configFixture(), snapshot = cast(cfg);
  cfg.rods[snapshot.selection.rodId].castMsPerM = Number.MAX_VALUE;
  cfg.timing.cast.maxWorkMs = 10_000;
  const before = structuredClone([cfg, snapshot]);
  assert.throws(() => castWork(snapshot, cfg), fault('NUMERIC_LIMIT'));
  assert.deepEqual([cfg, snapshot], before);
  cfg.rods[snapshot.selection.rodId].castBaseMs = 40_000_000_000;
  cfg.rods[snapshot.selection.rodId].castMsPerM = 0;
  cfg.timing.cast.maxWorkMs = 40_000_000_000;
  assert.throws(() => castWork(snapshot, cfg), fault('NUMERIC_LIMIT'));
});

test('M03-02 triangular inverse CDF uses nano-work and the fixed branch boundary', () => {
  const cfg = release();
  const c = (0.8 - 0.3) / (1.9 - 0.3);
  assert.equal(waitDemand(0, cfg), '300000000');
  assert.equal(waitDemand(1 - 2 ** -53, cfg), '1899999986');
  assert.equal(waitDemand(c, cfg), '800000000');
  assert.equal(waitDemand(c - 2 ** -52, cfg), '800000000');
  assert.equal(waitDemand(c + 2 ** -52, cfg), '800000000');
});

test('triangle handles both endpoint modes and the constant distribution, with typed invalid input', () => {
  const cfg = configFixture();
  cfg.timing.triangle = { a: 0.5, mode: 0.5, b: 2 };
  assert.equal(waitDemand(0, cfg), '500000000');
  cfg.timing.triangle = { a: 0.5, mode: 1.25, b: 1.25 };
  assert.equal(waitDemand(0, cfg), '500000000');
  assert.equal(waitDemand(1 - 2 ** -53, cfg), '1250000000');
  cfg.timing.triangle = { a: 1, mode: 1, b: 1 };
  const before = structuredClone(cfg);
  assert.equal(waitDemand(0.5, cfg), '1000000000');
  for (const u of [-1, 1, NaN, Infinity]) assert.throws(() => waitDemand(u, cfg), fault('INVALID_ARGUMENT'));
  assert.deepEqual(cfg, before);
  cfg.timing.triangle = { a: 1e-12, mode: 1, b: 2 - 1e-12 };
  assert.equal(waitDemand(0, cfg), '1');
  cfg.timing.triangle = { a: 2, mode: 2, b: 2 };
  assert.throws(() => waitDemand(0.5, cfg), fault('CONFIG_INVALID'));
});

test('M03-03 and M03-04 normal and accelerated wait rates integrate to exact threshold times', () => {
  const cfg = release(), snapshot = cast(cfg), pool = distribution();
  const normal = waitRate(snapshot, pool, cfg, 1);
  assert.equal(normal, '1000000');
  assert.equal(completionTimeMs('0', '1000000000', 0, BigInt(normal)), 1000);
  const segment = integrateWork('0', '1000000000', 0, 400, BigInt(normal));
  assert.equal(segment.done, '400000000');
  assert.equal(waitRate(snapshot, pool, cfg, 2), '2000000');
  const accelerated = integrateWork(segment.done, '1000000000', 400, 700, BigInt(waitRate(snapshot, pool, cfg, 2)));
  assert.equal(accelerated.done, '1000000000');
  assert.equal(accelerated.completedAtMs, 700);
});

test('M03-05 empty and zero activity preserve completed work, with no simulated FSM', () => {
  const raw = configFixture();
  raw.timing.emptyTimeoutMs = 500;
  raw.timing.wait.maxActiveMs = 2000;
  const cfg = release(raw), snapshot = cast(cfg);
  assert.equal(waitRate(snapshot, { empty: true, activity: 0, candidates: [] }, cfg, 1), '0');
  const rate = waitRate(snapshot, distribution(0), cfg, 2);
  assert.equal(rate, '0');
  assert.deepEqual(integrateWork('400000000', '1000000000', 0, 500, BigInt(rate)),
    { done: '400000000', completedAtMs: null, reachedRequired: false });
});

test('wait rate uses locked perception, rod and line signal; weights, agility and luck are irrelevant', () => {
  const raw = configFixture(), snap = cast(raw), pool = distribution();
  raw.attributes.bitePerception = { k: 100, maxEffect: 0.4 };
  raw.rods[snap.selection.rodId].sensitivity = 1;
  raw.lines[snap.selection.lineId].signal = 0;
  raw.timing.signalMaxReduction = 0.5;
  raw.timing.signalRodWeight = 1;
  assert.equal(waitRate(snap, pool, raw, 1), '2500000');
  raw.timing.signalRodWeight = 0;
  assert.equal(waitRate(snap, pool, raw, 1), '1250000');
  assert.equal(waitRate(snap, pool, raw, 30), '2500000');
  snap.stats.perception = '0';
  assert.equal(waitRate(snap, pool, raw, 1), '1000000');
  pool.candidates[0].weight = 999999;
  snap.stats.agility = snap.stats.luck = '9007199254740993';
  assert.equal(waitRate(snap, pool, raw, 1), '1000000');
});

test('wait rate fails invalid activity, speed and unrepresentable positive work rate', () => {
  const cfg = configFixture(), snap = cast(cfg);
  for (const activity of [-1, Infinity, NaN]) assert.throws(() => waitRate(snap, distribution(activity), cfg, 1), fault('INVALID_ARGUMENT'));
  for (const speed of [0, -1, Infinity, NaN]) assert.throws(() => waitRate(snap, distribution(), cfg, speed), fault('INVALID_ARGUMENT'));
  cfg.baits[snap.selection.baitId].attraction = 1e10;
  assert.throws(() => waitRate(snap, distribution(), cfg, 1), fault('NUMERIC_LIMIT'));
});

test('prepare selects locked failure or outcome data and rejects incompatible and missing data', () => {
  const raw = configFixture();
  raw.timing.prepareMs.HOOK = 900;
  raw.timing.prepareMs.REPLACEMENT = 1200;
  const cfg = release(raw);
  const snap = cast(cfg);
  const before = structuredClone([cfg, snap]);
  assert.equal(prepareWork(snap, 'SUCCESS', undefined, cfg), '2000000000');
  assert.equal(prepareWork(snap, 'FAILURE', 'HOOK', cfg), '720000000');
  assert.equal(prepareWork(snap, 'REPLACEMENT', undefined, cfg), '960000000');
  assert.throws(() => prepareWork(snap, 'SUCCESS', 'HOOK', cfg), fault('INVALID_ARGUMENT'));
  assert.throws(() => prepareWork(snap, 'FAILURE', undefined, cfg), fault('INVALID_ARGUMENT'));
  assert.deepEqual([cfg, snap], before);
  delete (raw.timing.prepareMs as Partial<typeof raw.timing.prepareMs>).HOOK;
  assert.throws(() => prepareWork(snap, 'FAILURE', 'HOOK', raw), fault('CONFIG_INVALID'));
});

test('each configured ordinary prepare outcome and failure uses its own value and work bounds', () => {
  const raw = configFixture(), snap = cast(raw);
  snap.stats.agility = '0';
  for (const [i, outcome] of (['SUCCESS', 'EMPTY', 'REPLACEMENT', 'CANCELLED'] as const).entries()) {
    raw.timing.prepareMs[outcome] = 500 + i;
    assert.equal(prepareWork(snap, outcome, undefined, raw), String((500 + i) * 1_000_000));
  }
  for (const [i, failure] of (['STRENGTH', 'HOOK', 'LINE_PHYSICAL', 'ROD_PHYSICAL', 'LINE_OPERATION', 'ROD_OPERATION'] as const).entries()) {
    raw.timing.prepareMs[failure] = 700 + i;
    assert.equal(prepareWork(snap, 'FAILURE', failure, raw), String((700 + i) * 1_000_000));
  }
  raw.timing.prepare.minWorkMs = 800;
  assert.equal(prepareWork(snap, 'FAILURE', 'HOOK', raw), '800000000');
  raw.timing.prepare.minWorkMs = 100;
  raw.timing.prepare.maxWorkMs = 400;
  assert.equal(prepareWork(snap, 'FAILURE', 'HOOK', raw), '400000000');
});
