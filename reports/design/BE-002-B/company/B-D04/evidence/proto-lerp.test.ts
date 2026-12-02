/**
 * B-D04 test suite -- acceptance checks for the recommended curve prototype.
 *
 * PROTOTYPE TEST.  Not part of tests/backend and not part of the production
 * suite.  Run with:  node --test proto-lerp.test.ts
 *
 * Numeric expectations that are not self-evident (e.g. 1e308 scale) come from
 * ref-out.json, produced by ref_lerp.py with exact Fraction arithmetic.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  lerpCurveA,
  lerpCurveB,
  piecewiseYAtConfig,
  maxPiecewiseYInRangeConfig,
  type CurvePoint,
} from './proto-lerp.ts';

const here = dirname(fileURLToPath(import.meta.url));
const vectorsDoc = JSON.parse(readFileSync(join(here, 'vectors-in.json'), 'utf8')) as {
  vectors: { id: string; group: string; points: CurvePoint[]; query?: number; range?: [number, number] }[];
  scans: { id: string; direction: string; points: CurvePoint[]; xs: number[] }[];
};
const refDoc = JSON.parse(readFileSync(join(here, 'ref-out.json'), 'utf8')) as {
  vectorResults: Record<string, { kind: string; rounded: number }>;
  scanResults: Record<string, { rounded: number[] }>;
};
const P = (raw: number[][]): CurvePoint[] => raw.map(([x, y]) => ({ x: x as number, y: y as number }));

const bitsView = new DataView(new ArrayBuffer(8));
function ulpDelta(x: number, y: number): number {
  if (x === y) return 0;
  if (Number.isNaN(x) || Number.isNaN(y) || x === 0 || y === 0 || Math.sign(x) !== Math.sign(y)) {
    return Number.POSITIVE_INFINITY;
  }
  bitsView.setFloat64(0, Math.abs(x));
  const a = bitsView.getBigUint64(0);
  bitsView.setFloat64(0, Math.abs(y));
  const b = bitsView.getBigUint64(0);
  return Number(a > b ? a - b : b - a);
}
function faultCode(fn: () => number): string | null {
  try {
    fn();
    return null;
  } catch (error) {
    return (error as { code?: string }).code ?? 'UNKNOWN';
  }
}
function linspace(min: number, max: number, count: number): number[] {
  const out: number[] = [];
  const span = max - min;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    out.push(Number.isFinite(span) ? min + span * t : min * (1 - t) + max * t);
  }
  out[0] = min;
  out[count - 1] = max;
  return out;
}

test('B-D04-01 exact first/middle/last control-point hits return the original y', () => {
  const curve = P([[0, 10], [50, 15], [100, 20]]);
  assert.equal(lerpCurveA(curve, 0), 10);
  assert.equal(lerpCurveA(curve, 50), 15);
  assert.equal(lerpCurveA(curve, 100), 20);
  assert.equal(piecewiseYAtConfig(curve, 50), 15);

  // P008/P009/P012: cancellation previously produced 0 instead of 1.
  assert.equal(lerpCurveA(P([[0, 1e308], [1, 1]]), 1), 1);
  assert.equal(lerpCurveA(P([[0, 1e308], [1, 1], [2, 5]]), 1), 1);
  assert.equal(piecewiseYAtConfig(P([[0, 1e308], [1, 1], [2, 5]]), 1), 1);
  assert.equal(lerpCurveB(P([[0, 1e308], [1, 1]]), 1), 1);
});

test('B-D04-02 single-point curves and out-of-domain clamping', () => {
  const single = P([[5, 7]]);
  assert.equal(lerpCurveA(single, 4), 7);
  assert.equal(lerpCurveA(single, 5), 7);
  assert.equal(lerpCurveA(single, 6), 7);
  assert.equal(lerpCurveA(P([[5, 1e308]]), 5), 1e308);

  const curve = P([[0, 10], [100, 20]]);
  assert.equal(lerpCurveA(curve, -5), 10);
  assert.equal(lerpCurveA(curve, 150), 20);
  assert.equal(lerpCurveA(P([[0, 1e308], [10, 1]]), -20), 1e308);
  assert.equal(lerpCurveA(P([[0, 1e308], [10, 1]]), 20), 1);
});

test('B-D04-03 ordinary linear interpolation', () => {
  assert.equal(lerpCurveA(P([[0, 10], [100, 20]]), 50), 15);
  assert.equal(lerpCurveA(P([[0, 10], [100, 20]]), 25), 12.5);
  assert.equal(lerpCurveA(P([[0, -1], [10, 1]]), 2.5), -0.5);
  assert.equal(lerpCurveA(P([[0, 0.1], [3, 0.7]]), 3), 0.7);
});

test('B-D04-04 A-F03 x-span overflow keeps interpolating', () => {
  const curve = P([[-Number.MAX_VALUE, 0], [Number.MAX_VALUE, 1]]);
  assert.equal(lerpCurveA(curve, 0), 0.5);
  assert.equal(lerpCurveA(curve, -Number.MAX_VALUE / 2), 0.25);
  assert.equal(lerpCurveA(curve, Number.MAX_VALUE / 2), 0.75);
  assert.equal(lerpCurveA(curve, -Number.MAX_VALUE), 0);
  assert.equal(lerpCurveA(curve, Number.MAX_VALUE), 1);
});

test('B-D04-05 y-difference overflow stays finite and exact at the endpoints', () => {
  const curve = P([[0, 1.7e308], [1, -1.7e308]]);
  assert.equal(lerpCurveA(curve, 0.5), 0);
  assert.equal(ulpDelta(lerpCurveA(curve, 0.75), -8.5e307) <= 1, true);
  assert.equal(lerpCurveA(curve, 1), -1.7e308);
  assert.equal(lerpCurveA(P([[0, -1.7e308], [2, 1.7e308]]), 1), 0);
});

test('B-D04-06 extreme constants and magnitude disparity', () => {
  const constant = P([[0, 1.7e308], [10, 1.7e308]]);
  assert.equal(lerpCurveA(constant, 5), 1.7e308);

  const disparity = P([[0, 1e308], [1, 1]]);
  assert.equal(lerpCurveA(disparity, 0.5), 5e307);
  assert.equal(lerpCurveA(disparity, 0.75), 2.5e307);
  // One ulp below the exact hit: exact is 2^-53*1e308 + (1-2^-53)*1.
  const near = lerpCurveA(disparity, 1 - 2 ** -53);
  assert.equal(ulpDelta(near, 1.1102230246251566e292) <= 1, true, `near=${near}`);
  const reverse = lerpCurveA(P([[0, 1], [1, 1e308]]), 2 ** -53);
  assert.equal(ulpDelta(reverse, 1.1102230246251566e292) <= 1, true, `reverse=${reverse}`);
});

test('B-D04-07 static maximum covers endpoints, interior peaks and clamped ends', () => {
  assert.equal(maxPiecewiseYInRangeConfig(P([[0, 0], [100, 1000]]), 10, 90), 900);
  assert.equal(maxPiecewiseYInRangeConfig(P([[0, 1000], [100, 0]]), 10, 90), 900);
  assert.equal(maxPiecewiseYInRangeConfig(P([[0, 0], [50, 1000], [100, 0]]), 10, 90), 1000);
  assert.equal(maxPiecewiseYInRangeConfig(P([[0, 1000], [100, 0]]), 100, 200), 0);
  assert.equal(maxPiecewiseYInRangeConfig(P([[0, 5], [10, 10]]), 20, 30), 10);
  assert.equal(maxPiecewiseYInRangeConfig(P([[0, 5], [10, 10]]), -30, -20), 5);
  assert.equal(maxPiecewiseYInRangeConfig(P([[0, 1.7e308], [1, 1.7e308]]), 0, 1), 1.7e308);
  // P015: current implementation returned 0 because the endpoint evaluation was Infinity.
  assert.equal(maxPiecewiseYInRangeConfig(P([[0, -1.7e308], [2, 1.7e308]]), 1, 2), 1.7e308);
});

test('B-D04-08 schema-legal positive-y curves with real reachable defects', () => {
  // L01/L02: dy*dx overflows in the old config formula, silently maximising to 0.
  assert.equal(maxPiecewiseYInRangeConfig(P([[1, 0], [11, 1e308]]), 1, 10), 9e307);
  assert.equal(ulpDelta(maxPiecewiseYInRangeConfig(P([[1, 1e308], [11, 0]]), 10, 11) as number, 1e307) <= 1, true);
  // L03/L04: exact hits inside the formal weight domain.
  assert.equal(lerpCurveA(P([[1, 1e308], [2, 1]]), 2), 1);
  assert.equal(lerpCurveA(P([[1, 1e308], [2, 1], [3, 5]]), 2), 1);
  assert.equal(piecewiseYAtConfig(P([[1, 1e308], [2, 1]]), 2), 1);
  // L05: one gram before the far endpoint.
  assert.equal(ulpDelta(lerpCurveA(P([[1, 1e308], [1000001, 1]]), 999999), 2e302) <= 1, true);
});

test('B-D04-09 uncomputable curves report null, never 0', () => {
  assert.equal(maxPiecewiseYInRangeConfig(P([[0, Number.POSITIVE_INFINITY], [1, 1]]), 0, 1), null);
  assert.equal(maxPiecewiseYInRangeConfig(P([[0, Number.NaN], [1, 1]]), 0, 1), null);
  assert.equal(maxPiecewiseYInRangeConfig([], 0, 1), null);
  assert.equal(maxPiecewiseYInRangeConfig(P([[10, 1], [0, 2]]), 0, 10), null);
  assert.equal(maxPiecewiseYInRangeConfig(P([[0, 1], [10, 2]]), 5, 4), null);
  assert.equal(piecewiseYAtConfig(P([[0, 1], [10, 2]]), Number.POSITIVE_INFINITY), null);
  assert.equal(faultCode(() => lerpCurveA(P([[0, Number.NaN]]), 0)), 'INVALID_ARGUMENT');
  // A finite curve that used to return Infinity (P016) is now finite.
  assert.equal(lerpCurveA(P([[0, -1.7e308], [2, 1.7e308]]), 1), 0);
});

test('B-D04-10 every generated vector matches the exact reference within 4 ulp', () => {
  let checked = 0;
  for (const v of vectorsDoc.vectors) {
    const ref = refDoc.vectorResults[v.id]!.rounded;
    if (v.query !== undefined) {
      assert.ok(ulpDelta(lerpCurveA(v.points, v.query), ref) <= 4, `${v.id} query`);
    } else {
      const max = maxPiecewiseYInRangeConfig(v.points, v.range![0], v.range![1]);
      assert.notEqual(max, null, `${v.id} static max`);
      assert.ok(ulpDelta(max as number, ref) <= 4, `${v.id} max ${String(max)} vs ${ref}`);
    }
    checked++;
  }
  assert.equal(checked, 88);
});

test('B-D04-11 static maximum never falls below a sampled runtime value', () => {
  for (const v of vectorsDoc.vectors) {
    if (v.range === undefined) continue;
    const max = maxPiecewiseYInRangeConfig(v.points, v.range[0], v.range[1]);
    assert.notEqual(max, null);
    for (const x of linspace(v.range[0], v.range[1], 65)) {
      assert.ok(lerpCurveA(v.points, x) <= (max as number), `${v.id} at x=${x}`);
    }
  }
});

test('B-D04-12 config twin is bit-identical to the core candidate', () => {
  for (const v of vectorsDoc.vectors) {
    const xs = v.query !== undefined ? [v.query] : linspace(v.range![0], v.range![1], 9);
    for (const x of xs) {
      assert.ok(Object.is(piecewiseYAtConfig(v.points, x), lerpCurveA(v.points, x)), `${v.id} at x=${x}`);
    }
  }
  for (const scan of vectorsDoc.scans) {
    for (const x of scan.xs) {
      assert.ok(Object.is(piecewiseYAtConfig(scan.points, x), lerpCurveA(scan.points, x)), `${scan.id} at x=${x}`);
    }
  }
});

test('B-D04-13 dense scans match the reference and keep their direction', () => {
  for (const scan of vectorsDoc.scans) {
    const refValues = refDoc.scanResults[scan.id]!.rounded;
    let previous: number | null = null;
    for (let i = 0; i < scan.xs.length; i++) {
      const value = lerpCurveA(scan.points, scan.xs[i]);
      assert.ok(ulpDelta(value, refValues[i]) <= 4, `${scan.id} at x=${scan.xs[i]}`);
      if (previous !== null) {
        if (scan.direction === 'increasing') assert.ok(value >= previous, `${scan.id} x=${scan.xs[i]}`);
        if (scan.direction === 'decreasing') assert.ok(value <= previous, `${scan.id} x=${scan.xs[i]}`);
      }
      previous = value;
    }
  }
});

test('B-D04-14 independent-review counterexamples are fixed', () => {
  const nearA = lerpCurveA(P([[0, 0], [2, 1e308]]), Number.MIN_VALUE);
  assert.equal(ulpDelta(nearA, 2.4703282292062327e-16) <= 1, true, `R01 ${nearA}`);
  const nearB = lerpCurveA(P([[0, -1], [1, 1.0000000000000002]]), 0.5);
  assert.equal(ulpDelta(nearB, 1.1102230246251565e-16) <= 1, true, `R02 ${nearB}`);
  const negative = lerpCurveA(P([[0, 0], [2, -1e308]]), Number.MIN_VALUE);
  assert.equal(ulpDelta(negative, -2.4703282292062327e-16) <= 1, true, `R03 ${negative}`);
  const sSide = lerpCurveA(P([[-Number.MAX_VALUE, 1e308], [2, 0]]), 1.9999999999999998);
  assert.equal(ulpDelta(sSide, 1.2351641146031166e-16) <= 1, true, `R04 ${sSide}`);
  // The rejected candidate B (no underflow guard) still returns 0 on R01/R03/R04.
  assert.equal(lerpCurveB(P([[0, 0], [2, 1e308]]), Number.MIN_VALUE), 0);
});

test('B-D04-15 +0/-0 policy: an exact hit keeps -0, computed zeros are +0', () => {
  const zeros = P([[0, -0], [10, -0]]);
  assert.ok(Object.is(lerpCurveA(zeros, 0), -0));
  assert.ok(Object.is(piecewiseYAtConfig(zeros, 0), -0));
  assert.ok(Object.is(lerpCurveA(zeros, 5), 0));
  assert.ok(Object.is(piecewiseYAtConfig(zeros, 5), 0));
  assert.ok(Object.is(maxPiecewiseYInRangeConfig(zeros, 2, 8), 0));
  assert.ok(Object.is(lerpCurveA(P([[0, -1], [10, 1]]), 5), 0));
  assert.ok(Object.is(lerpCurveA(P([[0, -0], [10, 0]]), 0), -0));
});
