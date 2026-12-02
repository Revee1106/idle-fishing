/**
 * BE-002-B P3 B-D05 cross-runtime acceptance assets (G1-04).
 *
 * The production RNG (game-core) drives the 6 frozen RNG vectors; the 52
 * sampling vectors and the 12 exact goldens are checked against the frozen
 * scheme-C rules and the independent Python expectations. The v2 comparator
 * separates diagnostics from the final layer and its hard gates must reject
 * malformed or tampered reports. The formal M05 weight sampler remains
 * NOT_RUN (G2-01).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildCoreMathReport, runCrossRuntimeSuite, selectFrozenIndex } from './cross-runtime/runner.ts';
import {
  checkAlpha1Exact,
  checkGoldenVectors,
  evaluateD05Gates,
  validateCrossRuntimeReport,
} from './cross-runtime/compare.ts';
import type { CrossRuntimeReport, CrossRuntimeVectorPack } from './cross-runtime/runner.ts';

const readJson = (relative: string): unknown => JSON.parse(readFileSync(new URL(relative, import.meta.url), 'utf8'));

const vectors = readJson('./cross-runtime/cross-runtime-vectors.json') as CrossRuntimeVectorPack;
const goldensIn = readJson('./cross-runtime/golden-vectors-in.json') as { count: number; vectors: unknown[] };
const goldensExact = readJson('./cross-runtime/golden-exact-out.json') as {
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
const ratioGolden = readJson('./golden/ratio-golden.json') as {
  vectors: Array<{
    id: string;
    a: string;
    kBits: string;
    dBits: string;
    expect: { kind: 'value'; bits: string } | { kind: 'numericLimit' };
  }>;
};
const curveGolden = readJson('../../fixtures/curve-golden.json') as {
  queries: Array<{ id: string; points: Array<{ xBits: string; yBits: string }>; xBits: string; frozenExpect: { bits: string } }>;
};
const d06Reference = readJson('./golden/d06-reference.json') as {
  quant: Array<{ id: string; bits: string; result: string }>;
  times: Array<{
    id: string;
    done: string;
    required: string;
    start: number;
    end: number;
    rate: string;
    candidate: number | null | string;
    integration: unknown;
  }>;
  schedules: Array<{ id: string; done: string; required: string; start: number; segments: Array<[number, string]>; expected: { done: string; first: number | null } }>;
};

const runtimeLabel = `Node ${process.version} / V8 ${process.versions.v8} / ${process.platform}-${process.arch}`;

test('the production RNG reproduces the 6 frozen RNG vectors bit-for-bit', () => {
  const report = runCrossRuntimeSuite(vectors, runtimeLabel);
  const validity = validateCrossRuntimeReport(vectors, report);
  assert.deepEqual(validity.issues, []);
  assert.equal(report.rngOutcomes.length, 6);
  assert.deepEqual(report.rngOutcomes, baseline.rngOutcomes, 'RNG outputs and states must match the frozen V8 baseline');
});

test('all 52 sampling vectors keep the v2 structure and diagnostics layer', () => {
  const report = runCrossRuntimeSuite(vectors, runtimeLabel);
  assert.equal(report.sampleOutcomes.length, 52);
  const ids = report.sampleOutcomes.map((outcome) => outcome.id);
  assert.deepEqual(ids, vectors.sampleVectors.map((vector) => vector.id), 'IDs and order are preserved');
  for (const outcome of report.sampleOutcomes) {
    assert.match(outcome.powBits, /^0x[0-9a-f]{16}$/);
    assert.match(outcome.scaledBits, /^0x[0-9a-f]{16}$/);
    assert.equal(typeof outcome.powIsOne, 'boolean');
    assert.equal(typeof outcome.clampTriggered, 'boolean');
    // S01 jump diagnostics remain observable and are never gate failures.
    assert.ok(Number.isFinite(outcome.rawIndex));
  }
  assert.equal(report.schema, 'b-d05-cross-runtime-report-v2');
});

test('every alpha === 1 vector uses the exact integer path and matches the independent reference', () => {
  const report = runCrossRuntimeSuite(vectors, runtimeLabel);
  const check = checkAlpha1Exact(vectors, report);
  assert.deepEqual(check.failures, []);
  assert.equal(check.checked, 7);
  assert.equal(check.valid, true);
});

test('all 12 independent exact goldens pass the scheme-C acceptance asset', () => {
  assert.equal(goldensIn.count, 12);
  assert.equal(goldensExact.count, 12);
  const check = checkGoldenVectors(goldensExact.results, (a, n, alpha, u) => selectFrozenIndex(a, n, alpha, u, 0).selectedIndex);
  assert.deepEqual(check.failures, []);
  assert.equal(check.checked, 12);
  assert.equal(check.valid, true);
  // Regression anchors: the three vectors where the legacy float expression
  // differs from the exact integer index must not silently match it.
  const byId = new Map(goldensExact.results.map((row) => [row.id, row]));
  assert.equal(byId.get('G02')!.exactIndex, 4503599627370496);
  assert.equal(byId.get('G03')!.exactIndex, 9);
});

test('the v2 gate evaluation passes on the current Node runtime', () => {
  const report = runCrossRuntimeSuite(vectors, runtimeLabel);
  const gates = evaluateD05Gates({
    pack: vectors,
    baseline,
    candidate: report,
    goldens: goldensExact.results,
    selectIndex: (a, n, alpha, u) => selectFrozenIndex(a, n, alpha, u, 0).selectedIndex,
  });
  assert.equal(gates.schemaValid, true);
  assert.equal(gates.structureValid, true);
  assert.equal(gates.rngExactMatch, true);
  assert.equal(gates.alpha1Exact.valid, true);
  assert.equal(gates.goldens.valid, true);
  assert.equal(gates.bigIntAvailable, true);
  assert.equal(gates.sampleSelectedExactMatch, true);
  assert.equal(gates.hardGatesPassed, true);
  assert.equal(report.summaryDigestHex, '907e22c4');
});

test('the comparator rejects malformed or tampered reports instead of passing them', () => {
  const good = runCrossRuntimeSuite(vectors, runtimeLabel);
  const clone = (): CrossRuntimeReport => JSON.parse(JSON.stringify(good)) as CrossRuntimeReport;

  const duplicate = clone();
  duplicate.sampleOutcomes.push({ ...duplicate.sampleOutcomes[0]! });
  assert.equal(validateCrossRuntimeReport(vectors, duplicate).valid, false);

  const missing = clone();
  missing.sampleOutcomes.pop();
  assert.equal(validateCrossRuntimeReport(vectors, missing).valid, false);

  const extra = clone();
  extra.rngOutcomes.push({ ...extra.rngOutcomes[0]!, id: 'CR_RNG_EXTRA' });
  assert.equal(validateCrossRuntimeReport(vectors, extra).valid, false);

  const reordered = clone();
  [reordered.sampleOutcomes[0], reordered.sampleOutcomes[1]] = [reordered.sampleOutcomes[1]!, reordered.sampleOutcomes[0]!];
  assert.equal(validateCrossRuntimeReport(vectors, reordered).valid, false);

  const badSchema = clone();
  (badSchema as { schema: string }).schema = 'b-d05-cross-runtime-report-v1';
  assert.equal(validateCrossRuntimeReport(vectors, badSchema).valid, false);

  const badField = clone();
  (badField.sampleOutcomes[0] as unknown as { powBits: number }).powBits = 42;
  assert.equal(validateCrossRuntimeReport(vectors, badField).valid, false);

  const bigIntMissing = clone();
  bigIntMissing.sampleOutcomes[0]!.selectedAlgorithm = 'alpha1-bigint-unavailable';
  assert.equal(validateCrossRuntimeReport(vectors, bigIntMissing).valid, true, 'enum stays structurally valid');
  const bigIntGates = evaluateD05Gates({
    pack: vectors,
    baseline,
    candidate: bigIntMissing,
    goldens: goldensExact.results,
    selectIndex: (a, n, alpha, u) => selectFrozenIndex(a, n, alpha, u, 0).selectedIndex,
  });
  assert.equal(bigIntGates.bigIntAvailable, false);
  assert.equal(bigIntGates.hardGatesPassed, false);

  const alpha1Tampered = clone();
  alpha1Tampered.sampleOutcomes[0]!.selectedIndex += 1;
  const alpha1Gates = evaluateD05Gates({
    pack: vectors,
    baseline,
    candidate: alpha1Tampered,
    goldens: goldensExact.results,
    selectIndex: (a, n, alpha, u) => selectFrozenIndex(a, n, alpha, u, 0).selectedIndex,
  });
  assert.equal(alpha1Gates.alpha1Exact.valid, false);
  assert.equal(alpha1Gates.hardGatesPassed, false);

  const tamperedGoldens = goldensExact.results.map((row) =>
    row.id === 'G01' ? { ...row, exactWeight: row.exactWeight + 1 } : row
  );
  assert.equal(
    checkGoldenVectors(tamperedGoldens, (a, n, alpha, u) => selectFrozenIndex(a, n, alpha, u, 0).selectedIndex).valid,
    false
  );
});

test('the portable core math report covers the D03/D04/D06 goldens', () => {
  const report = buildCoreMathReport(
    {
      schema: 'be002-core-math-golden-input-v1',
      ratio: ratioGolden.vectors.map((vector) => ({ id: vector.id, a: vector.a, kBits: vector.kBits, dBits: vector.dBits })),
      curveQueries: curveGolden.queries.map((vector) => ({ id: vector.id, points: vector.points, xBits: vector.xBits })),
      quant: d06Reference.quant.map((vector) => ({ id: vector.id, bits: vector.bits })),
      times: d06Reference.times.map((vector) => ({
        id: vector.id,
        done: vector.done,
        required: vector.required,
        start: vector.start,
        end: vector.end,
        rate: vector.rate,
      })),
      schedules: d06Reference.schedules.map((vector) => ({
        id: vector.id,
        done: vector.done,
        required: vector.required,
        start: vector.start,
        segments: vector.segments,
      })),
    },
    runtimeLabel
  );
  assert.equal(report.schema, 'be002-core-math-report-v1');
  const bareBits = (value: string): string => (value.startsWith('0x') ? value.slice(2) : value);

  const ratioById = new Map(report.ratio.map((outcome) => [outcome.id, outcome]));
  for (const vector of ratioGolden.vectors) {
    const outcome = ratioById.get(vector.id)!;
    if (vector.expect.kind === 'numericLimit') {
      assert.equal(outcome.kind, 'fault', vector.id);
      assert.equal(outcome.kind === 'fault' ? outcome.code : '', 'NUMERIC_LIMIT', vector.id);
    } else {
      assert.equal(outcome.kind, 'value', vector.id);
      assert.equal(outcome.kind === 'value' ? bareBits(outcome.bits) : '', vector.expect.bits, vector.id);
    }
  }

  const curveById = new Map(report.curve.map((outcome) => [outcome.id, outcome]));
  for (const vector of curveGolden.queries) {
    const outcome = curveById.get(vector.id)!;
    assert.equal(outcome.kind, 'value', vector.id);
    assert.equal(outcome.kind === 'value' ? bareBits(outcome.bits) : '', vector.frozenExpect.bits, vector.id);
  }

  const quantById = new Map(report.quant.map((outcome) => [outcome.id, outcome]));
  for (const vector of d06Reference.quant) {
    const outcome = quantById.get(vector.id)!;
    if (vector.result === 'INVALID_ARGUMENT' || vector.result === 'NUMERIC_LIMIT') {
      assert.equal(outcome.kind, 'fault', vector.id);
      assert.equal(outcome.kind === 'fault' ? outcome.code : '', vector.result, vector.id);
    } else {
      assert.equal(outcome.kind, 'value', vector.id);
      assert.equal(outcome.kind === 'value' ? outcome.text : '', vector.result, vector.id);
    }
  }

  const timeById = new Map(report.times.map((outcome) => [outcome.id, outcome]));
  for (const vector of d06Reference.times) {
    const outcome = timeById.get(vector.id)!;
    assert.deepEqual(outcome.candidate, vector.candidate, `candidate ${vector.id}`);
    assert.deepEqual(outcome.integration, vector.integration, `integration ${vector.id}`);
  }

  const scheduleById = new Map(report.schedules.map((outcome) => [outcome.id, outcome]));
  for (const vector of d06Reference.schedules) {
    const outcome = scheduleById.get(vector.id)!;
    assert.equal(outcome.done, vector.expected.done, `done ${vector.id}`);
    assert.equal(outcome.first, vector.expected.first, `first ${vector.id}`);
  }
});
