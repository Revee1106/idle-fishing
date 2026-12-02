/**
 * B-D03 test suite -- acceptance checks for the recommended ratio prototype.
 *
 * PROTOTYPE TEST.  Not part of tests/backend and not part of the production
 * suite.  Run with:  node --test proto-ratio.test.ts
 *
 * The numeric expectations come from ref-out.json, produced by ref_ratio.py
 * (exact Fraction arithmetic); this file does not re-derive them from the
 * algorithm under test.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ratioStable } from './proto-ratio.ts';

const here = dirname(fileURLToPath(import.meta.url));
const vectorsDoc = JSON.parse(readFileSync(join(here, 'vectors-in.json'), 'utf8')) as {
  vectors: { id: string; group: string; a: string; k: number; d: number }[];
};
const refDoc = JSON.parse(readFileSync(join(here, 'ref-out.json'), 'utf8')) as {
  decimalExpectations: Record<string, { exact: string; asFloat: number }>;
  results: { id: string; status: 'OK' | 'UNDERFLOW'; rounded: number | null }[];
};
const refById = new Map(refDoc.results.map((r) => [r.id, r]));

const bitsView = new DataView(new ArrayBuffer(8));
function bitsOf(x: number): bigint {
  bitsView.setFloat64(0, x);
  return bitsView.getBigUint64(0);
}
function ulpDelta(x: number, y: number): bigint {
  const a = bitsOf(x);
  const b = bitsOf(y);
  return a > b ? a - b : b - a;
}
function faultCode(fn: () => number): string | null {
  try {
    fn();
    return null;
  } catch (error) {
    return (error as { code?: string }).code ?? 'UNKNOWN';
  }
}
function close(actual: number, expected: number, relative: number, label: string): void {
  const delta = Math.abs(actual - expected);
  assert.ok(delta <= relative * Math.abs(expected), `${label}: ${actual} vs ${expected} (delta ${delta})`);
}

test('B-D03-01 required counterexamples no longer saturate to 1', () => {
  const c1 = ratioStable('1' + '0'.repeat(308), 1e308, 2);
  close(c1, 1 / 3, 1e-15, 'C1');

  const c2 = ratioStable('1', 1e-100, 1e308);
  close(c2, 1e-208, 1e-14, 'C2');
  assert.notEqual(c2, 1);

  const c3 = ratioStable('1', 1e-308, 1e308);
  close(c3, 0.5, 1e-15, 'C3');
  assert.notEqual(c3, 1);

  const c4 = ratioStable('1', 1e-300, 1e300);
  close(c4, 0.5, 1e-15, 'C4');
  assert.notEqual(c4, 1);
});

test('B-D03-02 legitimate roundings to 1 stay 1', () => {
  assert.equal(ratioStable('1', Number.MIN_VALUE, 1), 1);
  assert.equal(ratioStable('1', 1e-320, 1), 1);
  assert.equal(ratioStable('1', 1e-200, 1e-200), 1);
  assert.equal(ratioStable('1', 1e-17, 1), 1);
  assert.equal(ratioStable('1', 1e-300, 1e-300), 1);
});

test('B-D03-03 unrepresentable positive results are NUMERIC_LIMIT, never 0', () => {
  assert.equal(faultCode(() => ratioStable('1', 1e308, 1e308)), 'NUMERIC_LIMIT');
  assert.equal(faultCode(() => ratioStable('1', 1.7e308, 1.7e308)), 'NUMERIC_LIMIT');
  assert.equal(faultCode(() => ratioStable('1', Number.MAX_VALUE, Number.MAX_VALUE)), 'NUMERIC_LIMIT');
  // 1/(1+2^1075) = 2^-1075 - 2^-2150, just below half the smallest subnormal.
  assert.equal(faultCode(() => ratioStable('1', 2 ** 537, 2 ** 538)), 'NUMERIC_LIMIT');
  // Just above the tie: the smallest subnormal is representable and must survive.
  assert.equal(ratioStable('1', 2 ** 537, (2 ** 52 - 1) * 2 ** 486), Number.MIN_VALUE);
  // A representable subnormal ratio must not be confused with underflow.
  const subnormal = ratioStable('1', 1e155, 1e155);
  assert.ok(subnormal > 0 && subnormal < 1e-308, `subnormal=${subnormal}`);
});

test('B-D03-04 A = 0 returns 0, range is [0,1], invalid input codes kept', () => {
  assert.equal(ratioStable('0', 1e308, 1e308), 0);
  assert.equal(ratioStable('0', 1, 1), 0);
  assert.equal(ratioStable('100', 100, 1), 0.5);
  for (const [a, k, d] of [
    ['1', 1e-100, 1e308],
    ['1', 1e-308, 1e308],
    ['1', 1e155, 1e155],
    ['123456789', 0.5, 2.5],
  ] as const) {
    const value = ratioStable(a, k, d);
    assert.ok(value >= 0 && value <= 1, `${a},${k},${d} -> ${value}`);
  }
  assert.equal(faultCode(() => ratioStable('1', 0, 1)), 'INVALID_ARGUMENT');
  assert.equal(faultCode(() => ratioStable('1', 1, 0)), 'INVALID_ARGUMENT');
  assert.equal(faultCode(() => ratioStable('1', Number.NaN, 1)), 'INVALID_ARGUMENT');
  assert.equal(faultCode(() => ratioStable('1', 1, Number.POSITIVE_INFINITY)), 'INVALID_ARGUMENT');
  assert.equal(faultCode(() => ratioStable('01', 1, 1)), 'INVALID_ARGUMENT');
  assert.equal(faultCode(() => ratioStable('1' + '0'.repeat(309), 1, 1)), 'NUMERIC_LIMIT');
  assert.equal(faultCode(() => ratioStable('1' + '0'.repeat(400), 100, 1)), 'NUMERIC_LIMIT');
});

test('B-D03-05 all generated vectors agree with the independent exact reference', () => {
  let checked = 0;
  let maxUlp = 0;
  for (const v of vectorsDoc.vectors) {
    const ref = refById.get(v.id);
    assert.ok(ref, `missing reference for ${v.id}`);
    if (ref.status === 'UNDERFLOW') {
      assert.equal(faultCode(() => ratioStable(v.a, v.k, v.d)), 'NUMERIC_LIMIT', `${v.id} must be NUMERIC_LIMIT`);
    } else {
      const value = ratioStable(v.a, v.k, v.d);
      const ulp = Number(ulpDelta(value, ref.rounded as number));
      assert.ok(ulp <= 4, `${v.id}: ${value} vs ${ref.rounded} (${ulp} ulp)`);
      maxUlp = Math.max(maxUlp, ulp);
    }
    checked++;
  }
  assert.equal(checked, 368);
  assert.ok(maxUlp <= 2, `max ulp regression: ${maxUlp}`);
});

test('B-D03-06 monotonicity: non-decreasing in A, non-increasing in K and D', () => {
  const series = (group: string) =>
    vectorsDoc.vectors.filter((v) => v.group === group).map((v) => ratioStable(v.a, v.k, v.d));
  const aValues = series('monoA');
  for (let i = 1; i < aValues.length; i++) assert.ok(aValues[i] >= aValues[i - 1], `A grid ${i}`);
  for (const group of ['monoK', 'monoD']) {
    const values = series(group);
    for (let i = 1; i < values.length; i++) assert.ok(values[i] <= values[i - 1], `${group} grid ${i}`);
  }
});

test('B-D03-07 monotonicity at binary64 boundaries (the candidate-B defect)', () => {
  for (const p of [1, 2, 3, 5, 2.5]) {
    for (const e of [40n, 51n, 52n, 53n, 54n, 60n]) {
      const center = 1n << e;
      let previous = -Infinity;
      for (let delta = -8n; delta <= 8n; delta++) {
        const value = ratioStable((center + delta).toString(), p, 1);
        assert.ok(value >= previous, `p=${p} a=${(center + delta).toString()}: ${previous} -> ${value}`);
        previous = value;
      }
    }
  }
});

test('B-D03-08 decimal expectations and reference roundings for C1-C4', () => {
  for (const id of ['C1', 'C2', 'C3', 'C4']) {
    const ref = refById.get(id);
    assert.ok(ref && ref.status === 'OK');
    const decimal = refDoc.decimalExpectations[id];
    const value = ratioStable(
      vectorsDoc.vectors.find((v) => v.id === id)!.a,
      vectorsDoc.vectors.find((v) => v.id === id)!.k,
      vectorsDoc.vectors.find((v) => v.id === id)!.d
    );
    close(value, decimal.asFloat, 2e-16, `${id} vs decimal`);
    const ulp = Number(ulpDelta(value, ref.rounded as number));
    assert.ok(ulp <= 2, `${id} vs binary64 reference: ${ulp} ulp`);
  }
});
