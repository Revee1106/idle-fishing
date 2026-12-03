import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConfigUsage, GameConfig } from '@idle-fishing/contracts';
import { validateConfig, validateSemantics } from '../../../packages/game-config/src/index.ts';
import { waitRate } from '../../../packages/game-core/src/models/index.ts';
import { rawJson, sealConfig } from '../be-001/config-fixtures.ts';
import { cast, configFixture, distribution, fault, release } from './fixtures.ts';

function neutralConfig(attraction = 1): GameConfig {
  const config = configFixture();
  config.baits[config.initial.freeBaitId].attraction = attraction;
  config.probability.activityBounds.max = 1;
  config.ads.speedMultiplier = 1;
  config.timing.maxRateMicro = '1000000';
  return config;
}

function rejected(config: GameConfig, reason: string, usage: ConfigUsage = 'RELEASE') {
  const result = validateConfig(rawJson(sealConfig(config)), usage);
  assert.equal(result.ok, false, 'unsafe configuration yielded a usable snapshot');
  assert.equal('data' in result, false);
  assert.equal(result.error.code, 'CONFIG_INVALID');
  const issue = result.error.issues.find(({ path, code }) => path === '/config/timing/wait' && code === 'CFG04_RATE');
  assert.ok(issue, JSON.stringify(result.error.issues));
  assert.equal(issue.severity, 'ERROR');
  assert.ok(issue.message.startsWith(reason + ' '), issue.message);
  return { issue, issues: result.error.issues };
}

test('W01 original attraction=1e10 pack is rejected by RELEASE', () => {
  const config = configFixture();
  config.baits[config.initial.freeBaitId].attraction = 1e10;
  const { issue, issues } = rejected(config, 'WAIT_RATE_QUANTIZATION');
  assert.match(issue.message, /T_min=1000 .*B_max=10000000000 .*rateMax=24000000000000000/);
  assert.deepEqual(issues, [issue]);
});

test('W02 normal RELEASE supports zero minimum activity, a large Nat cap, and positive rounding to one', () => {
  const config = neutralConfig();
  config.probability.activityBounds.min = 0;
  config.timing.maxRateMicro = '1' + '0'.repeat(310);
  const pack = release(config);
  assert.equal(waitRate(cast(pack), distribution(), pack, 1), '1000000');
  assert.equal(waitRate(cast(pack), distribution(0), pack, 1), '0');
  assert.equal(waitRate(cast(pack), distribution(1e-9), pack, 1), '1');
});

test('W03 individually safe activity and bait exceed the quantization bound in combination', () => {
  const activityOnly = neutralConfig();
  activityOnly.probability.activityBounds.max = 2;
  release(activityOnly);
  const baitOnly = neutralConfig(6e9);
  release(baitOnly);

  baitOnly.probability.activityBounds.max = 2;
  rejected(baitOnly, 'WAIT_RATE_QUANTIZATION');
});

test('W04 an uncapped advertising multiplier makes a safe normal rate unquantizable', () => {
  const config = neutralConfig(6e9);
  config.timing.maxRateMicro = '2000000';
  release(config);
  config.ads.speedMultiplier = 2;
  assert.match(rejected(config, 'WAIT_RATE_QUANTIZATION').issue.message, /V_max=2 rateMax=12000000000000000/);
});

test('W05 the speed cap keeps the same advertising multiplier safe without capping the final rate', () => {
  const config = neutralConfig(6e9);
  config.ads.speedMultiplier = 2;
  const pack = release(config);
  assert.equal(waitRate(cast(pack), distribution(), pack, pack.ads.speedMultiplier), '6000000000000000');
});

test('W06 full perception reduction has a zero lower factor', () => {
  const config = neutralConfig();
  config.attributes.bitePerception.maxEffect = 1;
  assert.match(rejected(config, 'WAIT_RATE_PERCEPTION_FACTOR').issue.message, /P_min=0/);
});

test('W07 maximum signal includes a rod the initial player does not own', () => {
  const config = neutralConfig();
  config.rods['rod.special'].sensitivity = 1;
  config.lines[config.initial.lineId].signal = 1;
  config.timing.signalMaxReduction = 1;
  assert.match(rejected(config, 'WAIT_RATE_SIGNAL_FACTOR').issue.message, /S_max=1 S_min=0/);
});

test('W08 full signal-reduction coefficient is legal when the combined signal stays below one', () => {
  const config = neutralConfig();
  config.rods['rod.special'].sensitivity = 1;
  config.timing.signalMaxReduction = 1;
  const pack = release(config);
  assert.equal(waitRate(cast(pack), distribution(), pack, 1), '2000000');
});

test('W09 the M04 activity bound comes from probability, independently of timing.activity', () => {
  const config = neutralConfig(6e9);
  config.timing.activity.max = 1;
  config.probability.activityBounds.max = 2;
  assert.match(rejected(config, 'WAIT_RATE_QUANTIZATION').issue.message, /A_max=2 /);
  config.timing.activity.max = 2;
  config.probability.activityBounds.max = 1;
  release(config);
});

test('W10 overflow endpoints are blocked by RELEASE canonicalization and the CFG04 guard', () => {
  const config = neutralConfig();
  const sealed = sealConfig(config);
  config.baits[config.initial.freeBaitId].attraction = 1e200;
  config.probability.activityBounds.max = 1e200;
  assert.throws(() => sealConfig(structuredClone(config)), /unsafe integer must be encoded as Nat/);
  const result = validateConfig(rawJson(sealed), 'RELEASE');
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'CONFIG_INVALID');
  assert.equal('data' in result, false);
  assert.deepEqual(result.error.issues.map(({ path, code }) => ({ path, code })), [
    { path: '/config/baits/bait.free/attraction', code: 'SCHEMA_NUMBER' },
    { path: '/config/probability/activityBounds/max', code: 'SCHEMA_NUMBER' },
  ]);
  // Canonical JSON cannot seal these endpoints; exercise the semantic defense directly as well.
  const issue = validateSemantics(config).find(({ path, code }) => path === '/config/timing/wait' && code === 'CFG04_RATE');
  assert.match(issue?.message ?? '', /^WAIT_RATE_ACTIVITY_PRODUCT .*activityProductMax=Infinity/);
});

test('W11 adjacent binary64 attractions straddle the last safe integer rate', () => {
  const bits = new DataView(new ArrayBuffer(8));
  const boundary = 0x4179c511dc3a41den;
  const biteBaseMs = 3;
  const config = neutralConfig();
  config.positions[config.initial.positionId].biteBaseMs = biteBaseMs;
  bits.setBigUint64(0, boundary);
  const safeAttraction = bits.getFloat64(0);
  bits.setBigUint64(0, boundary + 1n);
  const unsafeAttraction = bits.getFloat64(0);
  const safeMean = biteBaseMs / safeAttraction;
  const unsafeMean = biteBaseMs / unsafeAttraction;
  assert.ok(Number.isFinite(safeMean) && safeMean > 0);
  assert.ok(Number.isFinite(unsafeMean) && unsafeMean > 0);
  assert.equal(Math.round(1e9 / safeMean), Number.MAX_SAFE_INTEGER);
  assert.equal(Math.round(1e9 / unsafeMean), Number.MAX_SAFE_INTEGER + 1);

  config.baits[config.initial.freeBaitId].attraction = safeAttraction;
  const pack = release(config);
  assert.equal(waitRate(cast(pack), distribution(), pack, 1), '9007199254740991');
  config.baits[config.initial.freeBaitId].attraction = unsafeAttraction;
  assert.match(rejected(config, 'WAIT_RATE_QUANTIZATION').issue.message, /rateMax=9007199254740992/);
});

test('W12 injected invalid or unquantizable wait inputs still fail without mutating inputs', () => {
  const pack = release(neutralConfig());
  const snapshot = cast(pack);
  const valid = distribution();
  const invalid = distribution(-1);
  const baitId = pack.initial.freeBaitId;
  const unsafePack = { ...pack, baits: { ...pack.baits, [baitId]: { ...pack.baits[baitId], attraction: 1e10 } } };
  const inputs = { snapshot, pack, unsafePack, valid, invalid };
  const before = structuredClone(inputs);
  assert.throws(() => waitRate(snapshot, invalid, pack, 1), fault('INVALID_ARGUMENT'));
  assert.throws(() => waitRate(snapshot, valid, pack, NaN), fault('INVALID_ARGUMENT'));
  assert.throws(() => waitRate(snapshot, valid, unsafePack, 1), fault('NUMERIC_LIMIT'));
  assert.deepEqual(inputs, before);
});

test('W13 all four ConfigApi purposes enforce the same wait-rate hard error', () => {
  const config = neutralConfig(1e10);
  const releaseResult = rejected(config, 'WAIT_RATE_QUANTIZATION');
  for (const usage of ['AUTOMATED_TEST', 'SIMULATOR', 'DEVELOPMENT'] as const) {
    assert.deepEqual(rejected(config, 'WAIT_RATE_QUANTIZATION', usage), releaseResult);
  }
});

test('W14 dictionary insertion order preserves the bound and the order of multiple diagnostics', () => {
  const config = neutralConfig(1e10);
  config.baits['bait.reusable'].attraction = 2e10;
  config.timing.wait.minWorkMs = 1;
  config.timing.wait.maxWorkMs = 1;
  const baseline = rejected(config, 'WAIT_RATE_QUANTIZATION');
  assert.ok(baseline.issues.some(({ code }) => code === 'CFG04_WAIT_WORK'));
  assert.match(baseline.issue.message, /B_max=20000000000 /);
  const contentHash = config.contentHash;
  const reversed = <T>(dictionary: Record<string, T>): Record<string, T> =>
    Object.fromEntries(Object.entries(dictionary).reverse());
  config.rods = reversed(config.rods);
  config.lines = reversed(config.lines);
  config.baits = reversed(config.baits);
  config.positions = reversed(config.positions);
  assert.deepEqual(rejected(config, 'WAIT_RATE_QUANTIZATION'), baseline);
  assert.equal(config.contentHash, contentHash);
});

test('W15 the gate rejects an unrepresentable mean, including zero in the semantic guard', () => {
  const config = neutralConfig();
  for (const bait of Object.values(config.baits)) bait.attraction = Number.MIN_VALUE;
  assert.match(rejected(config, 'WAIT_RATE_MEAN').issue.message, /meanMin=Infinity/);

  config.baits[config.initial.freeBaitId].attraction = 1e308;
  config.positions[config.initial.positionId].biteBaseMs = 1;
  config.attributes.bitePerception.maxEffect = 1 - 2 ** -53;
  const issue = validateSemantics(config).find(({ path, code }) => path === '/config/timing/wait' && code === 'CFG04_RATE');
  assert.match(issue?.message ?? '', /^WAIT_RATE_MEAN .*meanMin=0/);
});

test('W16 a disabled position does not lower the wait bound', () => {
  const config = neutralConfig(6e9);
  const initial = config.positions[config.initial.positionId];
  config.positions['position.pond.closed'] = {
    ...initial, id: 'position.pond.closed', biteBaseMs: 1, enabled: false,
  };
  release(config);
});
