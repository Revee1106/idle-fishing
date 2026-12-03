/**
 * BE-002-B R1 B-D05 cross-runtime acceptance assets (G1-04).
 *
 * The production RNG drives the 6 frozen RNG vectors. The 52 sampling vectors
 * keep the v2 diagnostic/final layering. The target report is v3 and carries
 * the 12 goldens that THIS runtime executed; the comparator consumes those
 * target outcomes and never re-runs the candidate algorithm itself.
 *
 * The suite pins the false-pass paths called out by review R1-01..R1-03:
 * missing target golden evidence, incomplete/duplicated/substituted golden
 * sets, tampered target results, malformed reports, illegal non-linear
 * results, diagnostic-only differences (still PASS) and non-linear final
 * differences (REVIEW_REQUIRED, never auto-accepted).
 *
 * The formal M05 weight sampler remains NOT_RUN (G2-01).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runCrossRuntimeSuite } from './cross-runtime/runner.ts';
import {
  checkGoldenVectors,
  evaluateD05Gates,
  validateReportShape,
} from './cross-runtime/compare.ts';
import type {
  CrossRuntimeGoldenOutcome,
  CrossRuntimeGoldenVector,
  CrossRuntimeReport,
  CrossRuntimeVectorPack,
} from './cross-runtime/runner.ts';

const readJson = (relative: string): unknown => JSON.parse(readFileSync(new URL(relative, import.meta.url), 'utf8'));

const vectors = readJson('./cross-runtime/cross-runtime-vectors.json') as CrossRuntimeVectorPack;
const goldensIn = readJson('./cross-runtime/golden-vectors-in.json') as {
  schema: string;
  count: number;
  vectors: CrossRuntimeGoldenVector[];
};
const goldensExact = readJson('./cross-runtime/golden-exact-out.json') as {
  schema: string;
  count: number;
  results: Array<{
    id: string;
    a: number;
    b: number;
    n: number;
    alphaBits: string;
    uBits: string;
    j: number;
    exactIndex: number;
    exactWeight: number;
  }>;
};
const baseline = readJson('./cross-runtime/node-baseline-report.json') as CrossRuntimeReport;

const runtimeLabel = `Node ${process.version} / V8 ${process.versions.v8} / ${process.platform}-${process.arch}`;

function runTarget(): CrossRuntimeReport {
  return runCrossRuntimeSuite(vectors, goldensIn.vectors, runtimeLabel);
}

function argsFor(candidate: unknown, baselineOverride: unknown = baseline) {
  return {
    pack: vectors,
    baseline: baselineOverride,
    candidate,
    goldens: goldensIn.vectors,
    goldenExpectations: goldensExact.results,
  };
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function candidateShape(report: unknown) {
  return validateReportShape(report, {
    pack: vectors,
    goldens: goldensIn.vectors,
    requireGoldenEvidence: true,
  });
}

function baselineShape(report: unknown) {
  return validateReportShape(report, {
    pack: vectors,
    goldens: goldensIn.vectors,
    requireGoldenEvidence: false,
  });
}

test('the production RNG reproduces the 6 frozen RNG vectors bit-for-bit', () => {
  const report = runTarget();
  assert.equal(report.schema, 'b-d05-cross-runtime-report-v3');
  assert.equal(report.rngOutcomes.length, 6);
  assert.deepEqual(report.rngOutcomes, baseline.rngOutcomes, 'RNG outputs and states must match the frozen V8 baseline');
});

test('the target report carries the 12 goldens executed by this runtime', () => {
  const report = runTarget();
  assert.ok(Array.isArray(report.goldenOutcomes), 'v3 target report must include goldenOutcomes');
  assert.equal(report.goldenOutcomes!.length, 12);
  assert.deepEqual(
    report.goldenOutcomes!.map((outcome) => outcome.id),
    goldensIn.vectors.map((golden) => golden.id),
    'golden IDs and order must match the frozen inputs'
  );
  for (const outcome of report.goldenOutcomes!) {
    assert.equal(outcome.selectedAlgorithm, 'alpha1-bigint-exact');
    assert.ok(Number.isSafeInteger(outcome.selectedIndex));
    assert.ok(Number.isSafeInteger(outcome.selectedWeight));
    assert.equal(outcome.selectedWeight, outcome.a + outcome.selectedIndex);
  }
  // Regression anchors prove the values came from executing the goldens:
  // G02 exact index is 2^52 while the legacy float expression yields 2^52+1.
  const byId = new Map(report.goldenOutcomes!.map((outcome) => [outcome.id, outcome]));
  assert.equal(byId.get('G02')!.selectedIndex, 4503599627370496);
  assert.equal(byId.get('G03')!.selectedIndex, 9);
});

test('the 12 goldens pass the exact comparison against the independent Python expectations', () => {
  const report = runTarget();
  const check = checkGoldenVectors(goldensIn.vectors, goldensExact.results, report.goldenOutcomes);
  assert.deepEqual(check.failures, []);
  assert.equal(check.checked, 12);
  assert.equal(check.valid, true);
});

test('both reports are structurally valid and the complete gate set passes on Node', () => {
  const report = runTarget();
  assert.deepEqual(candidateShape(report).issues, []);
  assert.deepEqual(baselineShape(baseline).issues, []);
  const gates = evaluateD05Gates(argsFor(report));
  assert.equal(gates.baselineValid, true);
  assert.equal(gates.schemaValid, true);
  assert.equal(gates.structureValid, true);
  assert.equal(gates.rngExactMatch, true);
  assert.equal(gates.alpha1Exact.valid, true);
  assert.equal(gates.baselineAlpha1Exact.valid, true);
  assert.equal(gates.goldens.valid, true);
  assert.equal(gates.bigIntAvailable, true);
  assert.equal(gates.sampleSelectedExactMatch, true);
  assert.equal(gates.hardGatesPassed, true);
  assert.equal(gates.overallStatus, 'PASS');
  assert.equal(report.summaryDigestHex, '907e22c4');
});

// ---------------------------------------------------------------------------
// R1-01: old reports without target golden evidence must fail
// ---------------------------------------------------------------------------
test('an old v2 report without target golden evidence fails the complete hard gates', () => {
  const report = runTarget();
  const old = clone(report) as unknown as Record<string, unknown>;
  old.schema = 'b-d05-cross-runtime-report-v2';
  delete old.goldenOutcomes;
  const shape = candidateShape(old);
  assert.equal(shape.valid, false);
  assert.ok(shape.issues.some((issue) => /golden/i.test(issue)), shape.issues.join('; '));
  const gates = evaluateD05Gates(argsFor(old));
  assert.equal(gates.hardGatesPassed, false);
  assert.equal(gates.overallStatus, 'FAIL');
  assert.equal(gates.goldens.valid, false);
  assert.equal(gates.goldens.checked, 0);
  assert.ok(gates.goldens.failures.some((failure) => /candidate.*golden/i.test(failure)));
});

const malformedGoldens = [
  { name: 'null block', replace: () => null, issue: /missing goldenOutcomes/ },
  { name: 'non-array object block', replace: () => ({}), issue: /missing goldenOutcomes/ },
  { name: 'null row', replace: (rows: CrossRuntimeGoldenOutcome[]) => [null, ...rows.slice(1)], issue: /golden\[0\] not an object/ },
  { name: 'non-object row', replace: (rows: CrossRuntimeGoldenOutcome[]) => [42, ...rows.slice(1)], issue: /golden\[0\] not an object/ },
  { name: 'wrong field type', replace: (rows: CrossRuntimeGoldenOutcome[]) => [{ ...rows[0], selectedIndex: '0' }, ...rows.slice(1)], issue: /golden G01 selectedIndex must be a safe integer/ },
];

for (const { name, replace, issue } of malformedGoldens) {
  test(`malformed golden evidence (${name}) fails safely on either side`, () => {
    const report = runTarget();
    const invalid = { ...report, goldenOutcomes: replace(report.goldenOutcomes!) };
    for (const side of ['candidate', 'baseline'] as const) {
      const args = side === 'candidate' ? argsFor(invalid) : argsFor(report, invalid);
      const gates = evaluateD05Gates(args);
      assert.equal(gates.overallStatus, 'FAIL', side);
      assert.equal(gates.hardGatesPassed, false, side);
      assert.equal(gates.goldens.valid, false, side);
      assert.equal(gates.goldens.checked, 0, side);
      assert.ok(gates.goldens.failures.some((failure) => failure.includes(side) && issue.test(failure)),
        gates.goldens.failures.join('; '));
    }
  });
}

// ---------------------------------------------------------------------------
// R1-02: golden-set completeness false-pass paths
// ---------------------------------------------------------------------------
test('incomplete, duplicated or substituted golden sets are blocked', () => {
  const report = runTarget();
  const outcomes = report.goldenOutcomes!;

  assert.equal(checkGoldenVectors(goldensIn.vectors, goldensExact.results, []).valid, false, 'empty set');
  assert.equal(checkGoldenVectors(goldensIn.vectors, goldensExact.results, outcomes.slice(0, 11)).valid, false, '11 rows');
  assert.equal(checkGoldenVectors(goldensIn.vectors, goldensExact.results, undefined).valid, false, 'missing block');

  const duplicated = clone(outcomes);
  duplicated[11] = { ...duplicated[0]! };
  assert.equal(checkGoldenVectors(goldensIn.vectors, goldensExact.results, duplicated).valid, false, 'duplicate id');

  const replaced = clone(outcomes);
  replaced[0] = { ...replaced[0]!, id: 'GXX' };
  assert.equal(checkGoldenVectors(goldensIn.vectors, goldensExact.results, replaced).valid, false, 'replaced id');

  const shifted = clone(outcomes);
  shifted[1] = { ...shifted[1]!, selectedIndex: shifted[1]!.selectedIndex + 1, selectedWeight: shifted[1]!.selectedWeight + 1 };
  assert.equal(checkGoldenVectors(goldensIn.vectors, goldensExact.results, shifted).valid, false, 'tampered index');

  const tamperedWeight = clone(outcomes);
  tamperedWeight[0] = { ...tamperedWeight[0]!, selectedWeight: tamperedWeight[0]!.selectedWeight + 1 };
  assert.equal(checkGoldenVectors(goldensIn.vectors, goldensExact.results, tamperedWeight).valid, false, 'tampered weight');

  // Substituting the frozen input identity in the report is rejected by the
  // structural check even when index/weight are left untouched.
  const identityShifted = clone(outcomes);
  identityShifted[2] = { ...identityShifted[2]!, alphaBits: '0x3ff0000000000001' };
  assert.equal(checkGoldenVectors(goldensIn.vectors, goldensExact.results, identityShifted).valid, false, 'identity');
  const shape = candidateShape({ ...report, goldenOutcomes: identityShifted });
  assert.equal(shape.valid, false, 'identity tampering must fail the report shape');
});

test('frozen golden inputs themselves must stay complete and consistent', () => {
  assert.equal(goldensIn.count, 12);
  assert.equal(goldensExact.count, 12);
  const report = runTarget();
  const elevenInputs = goldensIn.vectors.slice(0, 11);
  assert.equal(checkGoldenVectors(elevenInputs, goldensExact.results, report.goldenOutcomes).valid, false, '11 inputs');
  const modifiedInputs = clone(goldensIn.vectors);
  modifiedInputs[3] = { ...modifiedInputs[3]!, uBits: '0x3feffffffffffffe' };
  assert.equal(checkGoldenVectors(modifiedInputs, goldensExact.results, report.goldenOutcomes).valid, false, 'modified input');
  const duplicateInputs = clone(goldensIn.vectors);
  duplicateInputs[1] = { ...duplicateInputs[0]! };
  assert.equal(checkGoldenVectors(duplicateInputs, goldensExact.results, report.goldenOutcomes).valid, false, 'duplicate input');
});

const tamperedGoldenIdentity = {
  id: 'GXX',
  a: -1,
  b: -1,
  n: -1,
  alphaBits: '0x3ff0000000000001',
  uBits: '0x3feffffffffffffe',
  j: -1,
};

for (const [field, value] of Object.entries(tamperedGoldenIdentity)) {
  test(`tampering with Python golden expectation identity (${field}) fails`, () => {
    const report = runTarget();
    const expectations = clone(goldensExact.results);
    expectations[0] = { ...expectations[0]!, [field]: value };
    const gates = evaluateD05Gates({ ...argsFor(report), goldenExpectations: expectations });
    assert.equal(gates.baselineValid, true);
    assert.equal(gates.schemaValid, true);
    assert.equal(gates.goldens.valid, false);
    assert.match(gates.goldens.failures.join('; '), field === 'id' ? /expectation IDs\/order/ : /G01.*expectation.*identity/);
    assert.equal(gates.overallStatus, 'FAIL');
  });
}

// ---------------------------------------------------------------------------
// R1-03: integrated status and malformed-report handling
// ---------------------------------------------------------------------------
test('malformed baseline and candidate reports fail without throwing', () => {
  const report = runTarget();
  for (const malformed of [null, [], {}, { schema: 'x' }, 42, 'report']) {
    const gates = evaluateD05Gates(argsFor(malformed));
    assert.equal(gates.hardGatesPassed, false, String(malformed));
    assert.equal(gates.overallStatus, 'FAIL', String(malformed));
  }
  const missingArrays = { ...clone(report) } as unknown as Record<string, unknown>;
  delete missingArrays.rngOutcomes;
  delete missingArrays.sampleOutcomes;
  assert.equal(evaluateD05Gates(argsFor(missingArrays)).overallStatus, 'FAIL');

  const wrongTypes = clone(report) as unknown as Record<string, unknown>;
  (wrongTypes.rngOutcomes as unknown[])[0] = 'not-an-object';
  assert.equal(evaluateD05Gates(argsFor(wrongTypes)).overallStatus, 'FAIL');

  // Two identical but illegal reports must not pass.
  const illegal = clone(report) as unknown as Record<string, unknown>;
  (illegal.sampleOutcomes as Array<Record<string, unknown>>)[0]!.selectedAlgorithm = 'bogus';
  assert.equal(evaluateD05Gates(argsFor(illegal, illegal)).overallStatus, 'FAIL');

  const illegalBaseline = clone(baseline) as unknown as Record<string, unknown>;
  (illegalBaseline.sampleOutcomes as Array<Record<string, unknown>>)[0]!.selectedWeight = 1.5;
  assert.equal(evaluateD05Gates(argsFor(report, illegalBaseline)).overallStatus, 'FAIL');
});

test('illegal non-linear final results are rejected structurally', () => {
  const report = runTarget();
  const nonLinearId = 'CR_SMP_002'; // alpha = 1e-300, float-pow-clamped path
  const mutations: Array<(outcome: Record<string, unknown>) => void> = [
    (outcome) => { outcome.selectedIndex = 0.5; },
    (outcome) => { outcome.selectedIndex = -1; outcome.selectedWeight = 160; },
    (outcome) => { outcome.selectedIndex = 999; outcome.selectedWeight = 1160; },
    (outcome) => { outcome.selectedWeight = (outcome.selectedWeight as number) + 1; },
    (outcome) => { outcome.selectedAlgorithm = 'alpha1-bigint-exact'; },
    (outcome) => { outcome.selectedWeight = 2 ** 60; },
  ];
  for (const mutate of mutations) {
    const tampered = clone(report);
    const outcome = tampered.sampleOutcomes.find((entry) => entry.id === nonLinearId)! as unknown as Record<string, unknown>;
    mutate(outcome);
    const gates = evaluateD05Gates(argsFor(tampered));
    assert.equal(gates.hardGatesPassed, false);
    assert.equal(gates.overallStatus, 'FAIL');
  }
});

const invalidNonLinearRelations = [
  { name: 'selectedIndex differs', changes: { selectedIndex: 1, selectedWeight: 162 }, issue: /selectedIndex != clampedIndex/ },
  { name: 'selectedWeight differs', changes: { weight: 162 }, issue: /selectedWeight != weight/ },
  { name: 'unsafe clampedIndex', changes: { clampedIndex: 2 ** 53 }, issue: /clampedIndex must be a safe integer/ },
  { name: 'fractional clampedIndex', changes: { clampedIndex: 0.5 }, issue: /clampedIndex must be a safe integer/ },
  { name: 'negative clampedIndex', changes: { clampedIndex: -1 }, issue: /clampedIndex out of/ },
  { name: 'oversized clampedIndex', changes: { clampedIndex: 999 }, issue: /clampedIndex out of/ },
  { name: 'weight differs from a + clampedIndex', changes: { weight: 162, selectedWeight: 162 }, issue: /weight != a \+ clampedIndex/ },
];

for (const { name, changes, issue } of invalidNonLinearRelations) {
  test(`illegal non-linear relation (${name}) fails on either or both sides`, () => {
    const report = runTarget();
    const invalid = clone(report);
    Object.assign(invalid.sampleOutcomes.find((entry) => entry.id === 'CR_SMP_002')!, changes);

    const candidateInvalid = evaluateD05Gates(argsFor(invalid));
    assert.equal(candidateInvalid.overallStatus, 'FAIL');
    assert.match(candidateInvalid.candidateIssues.join('; '), issue);

    const baselineInvalid = evaluateD05Gates(argsFor(report, invalid));
    assert.equal(baselineInvalid.overallStatus, 'FAIL');
    assert.match(baselineInvalid.baselineIssues.join('; '), issue);

    const bothInvalid = evaluateD05Gates(argsFor(invalid, invalid));
    assert.equal(bothInvalid.overallStatus, 'FAIL');
    assert.match(bothInvalid.candidateIssues.join('; '), issue);
    assert.match(bothInvalid.baselineIssues.join('; '), issue);
  });
}

test('a non-linear final difference requires review instead of automatic pass', () => {
  const report = runTarget();
  const nonLinearId = 'CR_SMP_050';
  const vector = vectors.sampleVectors.find((entry) => entry.id === nonLinearId)!;
  const alteredBaseline = clone(baseline);
  const outcome = alteredBaseline.sampleOutcomes.find((entry) => entry.id === nonLinearId)!;
  // One ULP below the frozen pow gives the adjacent bucket for this vector.
  outcome.powBits = '0x3fe64f765fd8ada8';
  outcome.scaledBits = '0x43364f765fd8ada6';
  outcome.rawIndex -= 1;
  outcome.clampedIndex = outcome.rawIndex;
  outcome.weight = vector.a + outcome.clampedIndex;
  outcome.selectedIndex = outcome.clampedIndex;
  outcome.selectedWeight = outcome.weight;
  assert.deepEqual(baselineShape(alteredBaseline).issues, [], 'the altered baseline stays structurally valid');
  const gates = evaluateD05Gates(argsFor(report, alteredBaseline));
  assert.equal(gates.hardGatesPassed, true, gates.candidateIssues.concat(gates.baselineIssues).join('; '));
  assert.equal(gates.sampleSelectedExactMatch, false);
  assert.deepEqual(gates.sampleSelectedDiffs.map((diff) => diff.id), [nonLinearId]);
  assert.equal(gates.overallStatus, 'REVIEW_REQUIRED');
});

test('diagnostic-only differences do not fail or require review', () => {
  const report = runTarget();
  const nonLinearId = 'CR_SMP_002';
  const alteredBaseline = clone(baseline);
  const outcome = alteredBaseline.sampleOutcomes.find((entry) => entry.id === nonLinearId)!;
  outcome.powBits = '0x0000000000000001';
  outcome.scaledBits = '0x000000000000000b';
  const gates = evaluateD05Gates(argsFor(report, alteredBaseline));
  assert.equal(gates.hardGatesPassed, true);
  assert.deepEqual(gates.diagnosticDifferences.powBitDiffs.map((diff) => diff.id), [nonLinearId]);
  assert.equal(gates.sampleSelectedExactMatch, true);
  assert.equal(gates.overallStatus, 'PASS');
});

test('the frozen alpha=1 exact result can differ from the legacy float diagnostics', () => {
  const report = runTarget();
  for (const side of [baseline, report]) {
    const outcome = side.sampleOutcomes.find((entry) => entry.id === 'CR_SMP_048')!;
    assert.equal(outcome.selectedAlgorithm, 'alpha1-bigint-exact');
    assert.equal(outcome.selectedIndex, 4503599627370496);
    assert.equal(outcome.clampedIndex, 4503599627370497);
    assert.notEqual(outcome.selectedWeight, outcome.weight);
  }
  const gates = evaluateD05Gates(argsFor(report));
  assert.equal(gates.baselineAlpha1Exact.valid, true);
  assert.equal(gates.alpha1Exact.valid, true);
  assert.equal(gates.overallStatus, 'PASS');
});

test('tampering with an alpha=1 baseline result fails the baseline exact check', () => {
  const report = runTarget();
  const vector = vectors.sampleVectors.find((entry) => entry.id === 'CR_SMP_001')!;
  const alteredBaseline = clone(baseline);
  const outcome = alteredBaseline.sampleOutcomes.find((entry) => entry.id === 'CR_SMP_001')!;
  outcome.selectedIndex += 1;
  outcome.selectedWeight = vector.a + outcome.selectedIndex;
  assert.deepEqual(baselineShape(alteredBaseline).issues, []);
  const gates = evaluateD05Gates(argsFor(report, alteredBaseline));
  assert.equal(gates.baselineAlpha1Exact.valid, false);
  assert.equal(gates.hardGatesPassed, false);
  assert.equal(gates.overallStatus, 'FAIL');
});

test('BigInt-unavailable results fail the environment gate', () => {
  const report = runTarget();
  const tampered = clone(report);
  tampered.sampleOutcomes[0]!.selectedAlgorithm = 'alpha1-bigint-unavailable';
  const gates = evaluateD05Gates(argsFor(tampered));
  assert.equal(gates.bigIntAvailable, false);
  assert.equal(gates.hardGatesPassed, false);
  assert.equal(gates.overallStatus, 'FAIL');
});
