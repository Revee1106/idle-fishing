/**
 * BE-002-B R1-04: portable core-math acceptance assets.
 *
 * The portable report covers ratio (D03) including error priority, lerpCurve
 * (D04) including independent signed zero and invalid/non-finite inputs,
 * roundMicro/workFromMs and actionRateMicro (D06), completionTimeMs, BigInt
 * integrateWork and the four frozen schedules plus equal-split replays.
 *
 * The comparison entry validates structure, IDs, counts, field types, order
 * and the actual results. The harness below is the exact decision path the
 * Node CLI runs, so tampering with any data file makes the CLI fail.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runAcceptance, exitCodeFor } from './cross-runtime/harness.ts';
import type { AcceptanceData } from './cross-runtime/assemble.ts';
import { compareCoreMathReport } from './cross-runtime/compare.ts';
import { buildCoreMathReport } from './cross-runtime/runner.ts';

const readJson = (relative: string): unknown => JSON.parse(readFileSync(new URL(relative, import.meta.url), 'utf8'));

function loadData(): AcceptanceData {
  return {
    vectors: readJson('./cross-runtime/cross-runtime-vectors.json'),
    goldensIn: readJson('./cross-runtime/golden-vectors-in.json'),
    goldensExact: readJson('./cross-runtime/golden-exact-out.json'),
    baseline: readJson('./cross-runtime/node-baseline-report.json'),
    ratioGolden: readJson('./golden/ratio-golden.json'),
    curveGolden: readJson('../../fixtures/curve-golden.json'),
    d06Reference: readJson('./golden/d06-reference.json'),
    coreMathCases: readJson('./golden/core-math-cases.json'),
    runtimeLabel: 'node-test',
  } as unknown as AcceptanceData;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

test('the portable core-math report passes the frozen expectations', () => {
  const data = loadData();
  const result = runAcceptance(data);
  assert.equal(result.overall, 'PASS', result.coreMath.issues.join('; '));
  assert.equal(result.coreMath.valid, true, result.coreMath.issues.join('; '));
  assert.deepEqual(result.coreMath.checked, {
    ratio: 44,
    ratioInvalid: 6,
    curve: 66,
    curveInvalid: 4,
    quant: 28,
    work: 4,
    actionRate: 10,
    completion: 29,
    integrations: 29,
    schedules: 4,
    scheduleSlices: 4,
  });
  assert.equal(result.report.schema, 'b-d05-cross-runtime-report-v3');
  assert.equal(result.coreReport.schema, 'be002-core-math-report-v2');
});

test('ratio error priority and the unquantizable faults are recorded exactly', () => {
  const data = loadData();
  const result = runAcceptance(data);
  const byId = new Map(result.coreReport.ratioInvalid.map((outcome) => [outcome.id, outcome]));
  for (const id of ['RI-01', 'RI-02', 'RI-03', 'RI-06']) {
    const outcome = byId.get(id)!;
    assert.equal(outcome.kind, 'fault', id);
    assert.equal(outcome.kind === 'fault' ? outcome.code : '', 'INVALID_ARGUMENT', id);
  }
  for (const id of ['RI-04', 'RI-05']) {
    const outcome = byId.get(id)!;
    assert.equal(outcome.kind, 'fault', id);
    assert.equal(outcome.kind === 'fault' ? outcome.code : '', 'NUMERIC_LIMIT', id);
  }
});

test('curve signed zero and invalid inputs are covered independently', () => {
  const data = loadData();
  const result = runAcceptance(data);
  const curveById = new Map(result.coreReport.curve.map((outcome) => [outcome.id, outcome]));
  const z01 = curveById.get('Z01')!;
  assert.equal(z01.kind === 'value' ? z01.bits : '', '0x8000000000000000');
  const z02 = curveById.get('Z02')!;
  assert.equal(z02.kind === 'value' ? z02.bits : '', '0x0000000000000000');
  for (const outcome of result.coreReport.curveInvalid) {
    assert.equal(outcome.kind, 'fault', outcome.id);
    assert.equal(outcome.kind === 'fault' ? outcome.code : '', 'INVALID_ARGUMENT', outcome.id);
  }
});

test('quantization, work and action-rate keep their frozen semantics', () => {
  const data = loadData();
  const result = runAcceptance(data);
  const workById = new Map(result.coreReport.work.map((outcome) => [outcome.id, outcome]));
  assert.equal(workById.get('W-01')!.kind === 'value' ? (workById.get('W-01') as { text: string }).text : '', '1');
  assert.equal(workById.get('W-04')!.kind, 'fault');
  const rateById = new Map(result.coreReport.actionRate.map((outcome) => [outcome.id, outcome]));
  const text = (id: string): string => {
    const outcome = rateById.get(id)!;
    return outcome.kind === 'value' ? outcome.text : outcome.code;
  };
  assert.equal(text('AR-01'), '1500000');
  assert.equal(text('AR-04'), '1');
  assert.equal(text('AR-05'), 'NUMERIC_LIMIT');
  assert.equal(text('AR-06'), 'NUMERIC_LIMIT');
  assert.equal(text('AR-07'), 'INVALID_ARGUMENT');
  assert.equal(text('AR-08'), 'INVALID_ARGUMENT');
  assert.equal(text('AR-09'), 'INVALID_ARGUMENT');
  assert.equal(text('AR-10'), 'INVALID_ARGUMENT');
});

test('completion and integration keep both nulls, safe bounds and big Nat exactness', () => {
  const data = loadData();
  const result = runAcceptance(data);
  const completionById = new Map(result.coreReport.completion.map((outcome) => [outcome.id, outcome]));
  const stalled = completionById.get('stalled')!;
  assert.equal(stalled.kind, 'value');
  assert.equal(stalled.kind === 'value' ? stalled.value : undefined, null, 'zero-rate null');
  const span = completionById.get('span')!;
  assert.equal(span.kind === 'value' ? span.value : undefined, null, 'unsafe prediction null');
  const equal = completionById.get('equal')!;
  assert.equal(equal.kind === 'value' ? equal.value : undefined, 7);
  assert.equal(completionById.get('exactMax')!.kind === 'value' ? (completionById.get('exactMax') as { value: number }).value : undefined, Number.MAX_SAFE_INTEGER);
  assert.equal(completionById.get('badDone')!.kind, 'fault');

  const integrationById = new Map(result.coreReport.integrations.map((outcome) => [outcome.id, outcome]));
  const power200 = integrationById.get('power200_1')!;
  assert.equal(power200.kind, 'value');
  assert.equal(power200.kind === 'value' ? power200.done : '', String(2n ** 200n + 1n));
  const empty = integrationById.get('empty')!;
  assert.equal(empty.kind === 'value' && empty.completedAtMs, null, 'zero-length integration has no completion');
  const exactMax = integrationById.get('exactMax')!;
  assert.equal(exactMax.kind === 'value' ? exactMax.completedAtMs : undefined, Number.MAX_SAFE_INTEGER);
});

test('the four frozen schedules and their equal-split replays agree', () => {
  const data = loadData();
  const result = runAcceptance(data);
  const byId = new Map(result.coreReport.schedules.map((outcome) => [outcome.id, outcome]));
  assert.deepEqual({ done: byId.get('switch')!.done, first: byId.get('switch')!.first }, { done: '16', first: 8 });
  assert.deepEqual({ done: byId.get('already')!.done, first: byId.get('already')!.first }, { done: '10', first: 1 });
  const slicesById = new Map(result.coreReport.scheduleSlices.map((outcome) => [outcome.id, outcome]));
  const pairs: Array<[string, string]> = [
    ['switch', 'SL-01-switch'],
    ['flat', 'SL-02-flat'],
    ['never', 'SL-03-never'],
    ['already', 'SL-04-already'],
  ];
  for (const [origin, slice] of pairs) {
    assert.deepEqual(
      { done: slicesById.get(slice)!.done, first: slicesById.get(slice)!.first },
      { done: byId.get(origin)!.done, first: byId.get(origin)!.first },
      slice
    );
  }
});

test('core-math structure and result tampering is rejected', () => {
  const data = loadData();
  const baselineResult = runAcceptance(data);
  const report = baselineResult.coreReport as unknown as Record<string, unknown>;

  const cases: Array<[string, (copy: Record<string, unknown>) => void]> = [
    ['missing section', (copy) => { delete copy.quant; }],
    ['wrong section type', (copy) => { copy.work = 'nope'; }],
    ['reordered ids', (copy) => {
      const ratio = copy.ratio as Array<{ id: string }>;
      [ratio[0], ratio[1]] = [ratio[1]!, ratio[0]!];
    }],
    ['duplicate id', (copy) => {
      const ratio = copy.ratio as Array<Record<string, unknown>>;
      ratio[1] = { ...ratio[0]! };
    }],
    ['tampered ratio bits', (copy) => {
      const ratio = copy.ratio as Array<Record<string, unknown>>;
      ratio[0]!.bits = '0x0000000000000000';
    }],
    ['tampered curve signed zero', (copy) => {
      const curve = copy.curve as Array<Record<string, unknown>>;
      const z01 = curve.find((outcome) => outcome.id === 'Z01')!;
      z01.bits = '0x0000000000000000';
    }],
    ['tampered quant text', (copy) => {
      const quant = copy.quant as Array<Record<string, unknown>>;
      quant[0]!.text = '999';
    }],
    ['tampered action rate', (copy) => {
      const rates = copy.actionRate as Array<Record<string, unknown>>;
      rates[4]!.kind = 'value';
      rates[4]!.text = '1';
    }],
    ['tampered completion', (copy) => {
      const completion = copy.completion as Array<Record<string, unknown>>;
      const stalled = completion.find((outcome) => outcome.id === 'stalled')!;
      stalled.value = 1;
    }],
    ['tampered integration', (copy) => {
      const integrations = copy.integrations as Array<Record<string, unknown>>;
      const exact = integrations.find((outcome) => outcome.id === 'exactMax')!;
      exact.completedAtMs = 1;
    }],
    ['tampered schedule', (copy) => {
      const schedules = copy.schedules as Array<Record<string, unknown>>;
      const first = schedules.find((outcome) => outcome.id === 'switch')!;
      first.first = 9;
    }],
    ['wrong value type', (copy) => {
      const ratio = copy.ratio as Array<Record<string, unknown>>;
      ratio[0]!.bits = 42;
    }],
  ];
  for (const [label, mutate] of cases) {
    const copy = clone(report);
    mutate(copy);
    const comparison = compareCoreMathReport(copy, baselineResult.coreMathInput);
    assert.equal(comparison.valid, false, label);
  }
});

test('null, arrays and empty objects are rejected without throwing', () => {
  const baselineResult = runAcceptance(loadData());
  for (const malformed of [null, [], {}, { schema: 'x' }]) {
    const comparison = compareCoreMathReport(malformed, baselineResult.coreMathInput);
    assert.equal(comparison.valid, false, String(malformed));
  }
  const empty = buildCoreMathReport(
    {
      ...baselineResult.coreMathInput,
      ratio: [],
      curveQueries: [],
      curveInvalid: [],
      quant: [],
      work: [],
      actionRate: [],
      completion: [],
      integrations: [],
      schedules: [],
      scheduleSlices: [],
    },
    'node-test'
  );
  assert.equal(compareCoreMathReport(empty, baselineResult.coreMathInput).valid, false);
});

test('the overall status maps to the contractual CLI exit codes', () => {
  assert.equal(exitCodeFor('PASS'), 0);
  assert.equal(exitCodeFor('REVIEW_REQUIRED'), 2);
  assert.equal(exitCodeFor('FAIL'), 1);
});

test('tampered data makes the CLI decision path (harness) fail', () => {
  const positive = runAcceptance(loadData());
  assert.equal(positive.overall, 'PASS');

  const tamperedRatio = loadData();
  tamperedRatio.ratioGolden = clone(tamperedRatio.ratioGolden);
  tamperedRatio.ratioGolden.vectors[0]!.expect = { kind: 'value', bits: '0000000000000000' };
  assert.equal(runAcceptance(tamperedRatio).overall, 'FAIL');

  const tamperedWork = loadData();
  tamperedWork.coreMathCases = clone(tamperedWork.coreMathCases);
  tamperedWork.coreMathCases.work[0]!.expect = { kind: 'value', text: '2' };
  assert.equal(runAcceptance(tamperedWork).overall, 'FAIL');

  const tamperedGoldenInput = loadData();
  tamperedGoldenInput.goldensIn = clone(tamperedGoldenInput.goldensIn);
  tamperedGoldenInput.goldensIn.vectors[3]!.uBits = '0x3feffffffffffffe';
  assert.equal(runAcceptance(tamperedGoldenInput).overall, 'FAIL');

  const tamperedBaseline = loadData();
  tamperedBaseline.baseline = clone(tamperedBaseline.baseline) as Record<string, unknown>;
  const vector = tamperedBaseline.vectors.sampleVectors.find((entry) => entry.id === 'CR_SMP_050')!;
  const baselineOutcomes = (tamperedBaseline.baseline as Record<string, unknown>).sampleOutcomes as Array<{
    id: string;
    powBits: string;
    scaledBits: string;
    rawIndex: number;
    clampedIndex: number;
    weight: number;
    selectedIndex: number;
    selectedWeight: number;
  }>;
  const baselineOutcome = baselineOutcomes.find((entry) => entry.id === vector.id)!;
  baselineOutcome.powBits = '0x3fe64f765fd8ada8';
  baselineOutcome.scaledBits = '0x43364f765fd8ada6';
  baselineOutcome.rawIndex -= 1;
  baselineOutcome.clampedIndex = baselineOutcome.rawIndex;
  baselineOutcome.weight = vector.a + baselineOutcome.clampedIndex;
  baselineOutcome.selectedIndex = baselineOutcome.clampedIndex;
  baselineOutcome.selectedWeight = baselineOutcome.weight;
  assert.equal(runAcceptance(tamperedBaseline).overall, 'REVIEW_REQUIRED');
});
