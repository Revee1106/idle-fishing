import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { validateConfig } from '../../../packages/game-config/src/index.ts';
import { coreModels, sampleWeightG } from '../../../packages/game-core/src/models/index.ts';
import { rawJson, sealConfig } from '../be-001/config-fixtures.ts';
import { cast, configFixture, context, draws, fault, oneSampledBand, release, state } from './fixtures.ts';
import { compareProductionM05, runProductionM05 } from './production-m05.ts';

const { distribution, individual, combat } = coreModels;
const read = (file: string) => JSON.parse(readFileSync(new URL('../be-002/cross-runtime/' + file, import.meta.url), 'utf8'));
const inputs = { samples: read('cross-runtime-vectors.json').sampleVectors, goldens: read('golden-vectors-in.json').vectors };
const frozen = read('node-baseline-report.json').sampleOutcomes;
const exact = read('golden-exact-out.json').results;

test('M05 uses the production sampler for 52 frozen vectors and 12 independent Python goldens', () => {
  const result = runProductionM05(inputs, 'Node source / ' + process.version);
  assert.equal(result.samples.length, 52);
  assert.equal(result.goldens.length, 12);
  assert.deepEqual(compareProductionM05(inputs, frozen, exact, result), {
    status: 'PASS', problems: [], nonlinearDifferences: [], diagnosticDifferences: [],
  });
});

test('production M05 sidecar rejects malformed and invalid golden results and surfaces nonlinear differences', () => {
  const result = runProductionM05(inputs, 'Node source');
  const bad = structuredClone(result);
  bad.goldens[2].a++;
  assert.equal(compareProductionM05(inputs, frozen, exact, bad).status, 'FAIL');
  assert.equal(compareProductionM05(inputs, frozen, exact, { ...result, goldens: null }).status, 'FAIL');
  const nonlinear = result.samples.find(({ id }) => id === 'CR_SMP_049')!;
  nonlinear.weightG = nonlinear.weightG === nonlinear.a ? nonlinear.a + 1 : nonlinear.a;
  nonlinear.index = nonlinear.weightG - nonlinear.a;
  assert.equal(compareProductionM05(inputs, frozen, exact, result).status, 'REVIEW_REQUIRED');
});

test('CR_SMP_007/013 are diagnostic math inputs and rejected by real RELEASE span certification', () => {
  for (const id of ['CR_SMP_007', 'CR_SMP_013']) {
    const vector = inputs.samples.find((item: { id: string }) => item.id === id);
    const config = oneSampledBand(vector.a, vector.b, vector.alpha);
    const rejected = validateConfig(rawJson(sealConfig(config)), 'RELEASE');
    assert.equal(rejected.ok, false);
    assert.ok(rejected.error.issues.some(({ path, code }) => path.endsWith('/bands/0/shapeAlpha') && code === 'CFG03_RESOLUTION'));
  }
});

test('M05-02 selected band and U produce 125 g for two different lucky casts', () => {
  const config = release(oneSampledBand(100, 199, 2));
  const ctx = context(config);
  for (const luck of ['0', '1000']) {
    const snap = cast(config);
    snap.stats.luck = luck;
    const [candidate] = distribution(snap, ctx, state(config)).candidates;
    assert.equal(individual(candidate, { ...draws, weight: 0.5 }, 'fixture.fish', snap.startedAt, ctx).weightG, 125);
  }
  assert.equal(sampleWeightG(123, 123, 2, 1 - 2 ** -53), 123);
  assert.equal(sampleWeightG(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, 1, 0), Number.MAX_SAFE_INTEGER);
  for (const u of [-0.5, 2 ** -54, 1, NaN, Infinity]) {
    assert.throws(() => sampleWeightG(1, 2, 1, u), fault('INVALID_ARGUMENT'));
  }
});

test('M05-03 / M05-04 cap specials proportionally and keep combat identical across colors', () => {
  const raw = configFixture();
  const colors = raw.species['species.carp'].colors;
  colors[0].baseWeight = 90;
  colors.push(
    { ...colors[0], id: 'white', baseWeight: 2 }, { ...colors[0], id: 'gold', baseWeight: 8 },
    { ...colors[0], id: 'silver', baseWeight: 0 },
  );
  raw.probability.specialColorCap = 0.05;
  raw.probability.colorLuck.normal = { k: 1, maxMultiplier: 100 };
  const config = release(raw);
  const ctx = context(config);
  const snap = cast(config);
  const [candidate] = distribution(snap, ctx, state(config)).candidates;
  assert.deepEqual(candidate.colors, [
    { id: 'gold', probability: 0.04 }, { id: 'normal', probability: 0.95 },
    { id: 'silver', probability: 0 }, { id: 'white', probability: 0.01 },
  ]);
  const gold = individual(candidate, draws, 'fixture.fish.gold', snap.startedAt, ctx);
  const normal = individual(candidate, { ...draws, color: 0.5 }, 'fixture.fish.normal', snap.startedAt, ctx);
  const white = individual(candidate, { ...draws, color: 1 - 2 ** -53 }, 'fixture.fish.white', snap.startedAt, ctx);
  assert.deepEqual([gold.colorId, normal.colorId, white.colorId], ['gold', 'normal', 'white']);
  assert.deepEqual(combat(gold, config), combat(normal, config));
  assert.deepEqual(combat(normal, config), combat(white, config));
  assert.throws(() => individual({ ...candidate, populationId: 'missing' }, draws, 'fixture.invalid', 0, ctx), fault('CONFIG_INVALID'));
  assert.throws(() => individual({ ...candidate, colors: [{ id: 'invalid', probability: 1 }] }, draws, 'fixture.invalid', 0, ctx), fault('CONFIG_INVALID'));
  assert.throws(() => individual({ ...candidate, grades: [{ grade: 'TINY', weight: 0 }] }, draws, 'fixture.invalid', 0, ctx), fault('INVALID_ARGUMENT'));
  assert.throws(() => individual(candidate, { ...draws, color: 1 }, 'fixture.invalid', 0, ctx), fault('INVALID_ARGUMENT'));
});
