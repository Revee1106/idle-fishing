import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { compareTargetAcceptance, exitCodeFor, runTargetAcceptance, type TargetInputs } from './portable/index.ts';
import { prepareFixtures } from './portable/prepare-fixtures.ts';

const json = (rel: string) => JSON.parse(readFileSync(new URL(rel, import.meta.url), 'utf8'));
const fixed = json('./portable/environment-fixtures.json') as ReturnType<typeof prepareFixtures>;
const inputs: TargetInputs = {
  d05: {
    vectors: json('./cross-runtime/cross-runtime-vectors.json'),
    goldensIn: json('./cross-runtime/golden-vectors-in.json'),
    goldensExact: json('./cross-runtime/golden-exact-out.json'),
    baseline: json('./cross-runtime/node-baseline-report.json'),
    ratioGolden: json('./golden/ratio-golden.json'),
    curveGolden: json('../../fixtures/curve-golden.json'),
    d06Reference: json('./golden/d06-reference.json'),
    coreMathCases: json('./golden/core-math-cases.json'),
  },
  environment: fixed.cases,
};
const raw = () => runTargetAcceptance(inputs, 'test Node');
const compare = (candidate: unknown) => compareTargetAcceptance(inputs, fixed.oracle, candidate);

test('fixed fixtures reproduce the real RELEASE packs, manual oracle, and original 24h load', () => {
  assert.deepEqual(fixed, JSON.parse(JSON.stringify(prepareFixtures())));
  const previous = json('../../../reports/backend/BE-002-C/evidence-r1/environment-performance.json');
  assert.equal(fixed.performance.rootSeed, previous.fixture.rootSeed);
  assert.equal(fixed.performance.target, previous.fixture.target);
  assert.equal(fixed.performance.at, previous.fixture.fixtureStart);
  assert.equal(fixed.performance.sliceBudget, previous.sliceBudget);
  assert.deepEqual(fixed.performance.regionIds, previous.fixture.regionIds);
  assert.deepEqual(fixed.performance.config.weather, previous.fixture.weather);
  assert.deepEqual(fixed.performance.config.events, previous.fixture.events);
});

test('both portable environment cases and the frozen suites pass from raw JSON', () => {
  const candidate = JSON.parse(JSON.stringify(raw()));
  const result = compare(candidate);
  assert.equal(result.status, 'PASS', JSON.stringify(result));
  assert.equal(result.environmentCases, 2);
  assert.equal(result.d05?.goldens.checked, 12);
  assert.equal(exitCodeFor(result.status), 0);
});

test('malformed reports, duplicate or reordered IDs, and wrong config identity fail', () => {
  for (const invalid of [null, [], {}, { ...raw(), environment: null }]) assert.equal(compare(invalid).status, 'FAIL');
  const duplicate = raw();
  duplicate.environment.cases[1].id = duplicate.environment.cases[0].id;
  assert.equal(compare(duplicate).status, 'FAIL');
  const order = raw();
  order.environment.cases.reverse();
  assert.equal(compare(order).status, 'FAIL');
  const wrongConfig = raw();
  wrongConfig.environment.cases[0].configs[0].contentHash = 'changed';
  assert.equal(compare(wrongConfig).status, 'FAIL');
});

test('mutating all trajectories identically still fails the manual timeline', () => {
  const candidate = raw();
  const environment = candidate.environment.cases[0];
  const states = [environment.continuous, ...environment.alternatives.map(({ frames }) => frames)];
  for (const trajectory of states) {
    trajectory[0].state.environment[Object.keys(trajectory[0].state.environment)[0]].nextWeatherAt++;
  }
  assert.match(compare(candidate).issues[0], /nextWeatherAt/);
  assert.equal(compare(candidate).status, 'FAIL');
});

test('malformed slice, mixed runtime labels, and missing target goldens fail', () => {
  for (const mutate of [
    (report: ReturnType<typeof raw>) => { report.environment.cases[0].alternatives[0].terminal.state.rng.streams.capture[0]++; },
    (report: ReturnType<typeof raw>) => { report.coreMath.runtimeLabel = 'other runtime'; },
    (report: ReturnType<typeof raw>) => { delete report.d05.goldenOutcomes; },
    (report: ReturnType<typeof raw>) => { report.foundation.rng02.restored[0] = 0; },
  ]) {
    const candidate = structuredClone(raw());
    mutate(candidate);
    const result = compare(candidate);
    assert.equal(result.status, 'FAIL');
    assert.equal(exitCodeFor(result.status), 1);
  }
});

test('a self-consistent non-linear selection difference still requires review', () => {
  const candidate = raw();
  const row = candidate.d05.sampleOutcomes.find(({ id }) => id === 'CR_SMP_050')!;
  Object.assign(row, { powBits: '0x3fe64f765fd8ada8', scaledBits: '0x43364f765fd8ada6',
    rawIndex: row.rawIndex - 1, clampedIndex: row.clampedIndex - 1, weight: row.weight - 1,
    selectedIndex: row.selectedIndex - 1, selectedWeight: row.selectedWeight - 1 });
  const result = compare(candidate);
  assert.equal(result.status, 'REVIEW_REQUIRED', JSON.stringify(result));
  assert.equal(exitCodeFor(result.status), 2);
});
