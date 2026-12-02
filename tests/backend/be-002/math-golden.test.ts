/**
 * BE-002-B P1 independent golden tests for the core numerical primitives.
 *
 * Expectations are loaded from frozen design artifacts:
 *  - ratio-golden.json: independent Python Fraction reference and the approved
 *    B-D03 report probes; never produced by the tested implementation.
 *  - curve-golden.json: frozen candidate A/R2 results plus the independent
 *    Python reference (the two differ only on the accepted-limit vectors).
 *
 * Signed zero is compared through IEEE-754 bit patterns.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Piecewise } from '@idle-fishing/contracts';
import { lerpCurve, ratio } from '../../../packages/game-core/src/math/index.ts';
import { expectFault } from './helpers.ts';

type RatioExpect = { kind: 'value'; bits: string } | { kind: 'numericLimit' };
interface RatioVector {
  id: string;
  group: string;
  a: string;
  kBits: string;
  dBits: string;
  expect: RatioExpect;
  fallback: boolean;
  reference: { status: string; bits: string | null; ulpFromReference: number | null };
  note: string | null;
}
interface RatioScan {
  group: string;
  expect: 'nonDecreasing' | 'nonIncreasing';
  vectors: Array<{ id: string; a: string; kBits: string; dBits: string }>;
}

type CurveExpect = { kind: 'value'; bits: string };
interface CurvePointBits {
  xBits: string;
  yBits: string;
}
interface CurveQuery {
  id: string;
  group: string;
  points: CurvePointBits[];
  xBits: string;
  frozenExpect: CurveExpect;
  independentReference: { kind: 'value'; bits: string };
  acceptedLimit: boolean;
  note: string | null;
}
interface CurveRange {
  id: string;
  group: string;
  points: CurvePointBits[];
  minXBits: string;
  maxXBits: string;
  frozenExpect: CurveExpect;
  acceptedLimit: boolean;
}
interface CurveNonFinite {
  id: string;
  points: Array<{ xBits: string; yBits: string }>;
  xBits?: string;
  coreExpect: string | null;
}
interface CurveSignZero {
  id: string;
  points: CurvePointBits[];
  xBits?: string;
  minXBits?: string;
  maxXBits?: string;
  expect: 'minus0' | 'plus0';
  frozenExpect: { core: string; twin: string; staticMax: string };
}
interface CurveScan {
  id: string;
  points: CurvePointBits[];
  xsBits: string[];
  direction: 'increasing' | 'decreasing' | 'none';
  staticMaxBits: string;
  acceptsBelowReference: boolean;
}
interface CurveGolden {
  schema: string;
  queries: CurveQuery[];
  ranges: CurveRange[];
  nonFinite: CurveNonFinite[];
  signZero: CurveSignZero[];
  scans: CurveScan[];
}

const ratioGolden = JSON.parse(
  readFileSync(new URL('./golden/ratio-golden.json', import.meta.url), 'utf8')
) as { schema: string; vectors: RatioVector[]; monotonicScans: RatioScan[] };
const curveGolden = JSON.parse(
  readFileSync(new URL('../../fixtures/curve-golden.json', import.meta.url), 'utf8')
) as CurveGolden;

const bitsBuffer = new ArrayBuffer(8);
const bitsView = new DataView(bitsBuffer);

function parseBits(bits: string): number {
  bitsView.setBigUint64(0, BigInt('0x' + bits));
  return bitsView.getFloat64(0);
}

function floatBits(value: number): string {
  bitsView.setFloat64(0, value);
  return bitsView.getBigUint64(0).toString(16).padStart(16, '0');
}

function nextUp(x: number): number {
  if (Number.isNaN(x)) return x;
  if (x === Number.POSITIVE_INFINITY) return x;
  if (x === 0) return Number.MIN_VALUE;
  const bits = BigInt('0x' + floatBits(x));
  return parseBits((x > 0 ? bits + 1n : bits - 1n).toString(16).padStart(16, '0'));
}

function toCurve(points: CurvePointBits[]): Piecewise {
  return { points: points.map((p) => ({ x: parseBits(p.xBits), y: parseBits(p.yBits) })) };
}

// ---------------------------------------------------------------------------
// ratio: frozen candidate A
// ---------------------------------------------------------------------------
test('ratio golden vectors match the frozen candidate exactly; fallback matches the reference', () => {
  assert.equal(ratioGolden.schema, 'ratio-golden-v1');
  assert.ok(ratioGolden.vectors.length >= 44);
  for (const vector of ratioGolden.vectors) {
    const k = parseBits(vector.kBits);
    const d = parseBits(vector.dBits);
    if (vector.expect.kind === 'numericLimit') {
      expectFault(() => ratio(vector.a, k, d), 'NUMERIC_LIMIT');
      continue;
    }
    const actual = ratio(vector.a, k, d);
    assert.equal(
      floatBits(actual),
      vector.expect.bits,
      `${vector.id} ${vector.note ?? ''}: got ${actual}`
    );
    if (vector.fallback) {
      // X03: the exact overflow fallback must be bit-identical to the
      // independent correctly-rounded reference.
      assert.equal(floatBits(actual), vector.reference.bits, `${vector.id} fallback must be bit-exact`);
    } else if (vector.reference.bits !== null) {
      // Ordinary path: frozen tolerance observation, not a global bound.
      const ulp = BigInt('0x' + floatBits(actual)) - BigInt('0x' + vector.reference.bits);
      const distance = ulp < 0n ? -ulp : ulp;
      assert.equal(Number(distance), vector.reference.ulpFromReference, `${vector.id} ulp vs reference`);
    }
  }
  assert.ok(ratioGolden.vectors.some((vector) => vector.fallback), 'fixture must cover the overflow fallback');
});

test('ratio keeps validation priority: K, then D, then the Nat, then finiteness', () => {
  expectFault(() => ratio('0', 0, 1), 'INVALID_ARGUMENT');
  expectFault(() => ratio('01', 0, 1), 'INVALID_ARGUMENT'); // K is checked first
  expectFault(() => ratio('01', 1, 0), 'INVALID_ARGUMENT'); // D is checked before the Nat
  expectFault(() => ratio('01', 1, 1), 'INVALID_ARGUMENT');
  expectFault(() => ratio('1.5', 1, 1), 'INVALID_ARGUMENT');
  expectFault(() => ratio('-1', 1, 1), 'INVALID_ARGUMENT');
  expectFault(() => ratio('1', Number.NaN, 1), 'INVALID_ARGUMENT');
  expectFault(() => ratio('1', Number.POSITIVE_INFINITY, 1), 'INVALID_ARGUMENT');
  expectFault(() => ratio('1', 1, Number.NaN), 'INVALID_ARGUMENT');
  expectFault(() => ratio('1', 1, -1), 'INVALID_ARGUMENT');
  expectFault(() => ratio('1' + '0'.repeat(400), 1, 1), 'NUMERIC_LIMIT');
  assert.equal(ratio('0', 100, 1), 0);
  assert.equal(ratio('0', Number.MIN_VALUE, 1), 0);
  assert.equal(ratio('100', 100), 0.5); // default D = 1
});

test('ratio monotonic scans from the frozen evidence stay ordered', () => {
  for (const scan of ratioGolden.monotonicScans) {
    let previous: number | null = null;
    for (const vector of scan.vectors) {
      const value = ratio(vector.a, parseBits(vector.kBits), parseBits(vector.dBits));
      if (previous !== null) {
        if (scan.expect === 'nonDecreasing') {
          assert.ok(value >= previous, `${scan.group}/${vector.id}: ${value} < ${previous}`);
        } else {
          assert.ok(value <= previous, `${scan.group}/${vector.id}: ${value} > ${previous}`);
        }
      }
      previous = value;
    }
  }
});

test('ratio stays monotone across the finite-product to overflow-fallback boundary', () => {
  const scenarios: Array<{ a: string; k: number; ds: number[] }> = [
    { a: '1', k: 1, ds: [Number.MAX_VALUE / 2, nextUp(Number.MAX_VALUE / 2)] },
    { a: '1', k: nextUp(1), ds: [Number.MAX_VALUE / 2, Number.MAX_VALUE] },
    { a: '1', k: 1e154, ds: [1e154, 1e155] },
    { a: '1' + '0'.repeat(308), k: 1e308, ds: [2, 3, Number.MAX_VALUE] },
  ];
  for (const scenario of scenarios) {
    const values = scenario.ds.map((d) => ratio(scenario.a, scenario.k, d));
    for (let i = 1; i < values.length; i++) {
      assert.ok(values[i]! <= values[i - 1]!, `non-monotone around overflow: ${values.join(',')}`);
    }
  }
  // Adjacent doubles that straddle the K*D overflow threshold stay ordered:
  // k = 1 keeps the ordinary product path, k = nextUp(1) overflows into the
  // exact fallback.
  let previous = ratio('1', 1, Number.MAX_VALUE);
  let k = 1;
  for (let i = 0; i < 8; i++) {
    k = nextUp(k);
    const value = ratio('1', k, Number.MAX_VALUE);
    assert.ok(value <= previous, `overflow-boundary scan at k=${k}`);
    previous = value;
  }
});

// ---------------------------------------------------------------------------
// lerpCurve: frozen candidate A/R2
// ---------------------------------------------------------------------------
test('lerpCurve golden queries match the frozen candidate A/R2 results bit-for-bit', () => {
  for (const vector of curveGolden.queries) {
    const actual = lerpCurve(toCurve(vector.points), parseBits(vector.xBits));
    assert.equal(
      floatBits(actual),
      vector.frozenExpect.bits,
      `${vector.id} ${vector.note ?? ''}: got ${actual}`
    );
    if (vector.acceptedLimit) {
      // The independent reference differs here; the anchor value is the
      // documented, accepted limitation (R01/R03/R04). Never "fix" this.
      assert.notEqual(floatBits(actual), vector.independentReference.bits, `${vector.id} accepted-limit drift`);
    }
  }
});

test('lerpCurve preserves stored negative zero on exact hits and outside the domain', () => {
  for (const vector of curveGolden.signZero) {
    if (vector.xBits === undefined) continue; // static-max cases are config-only
    const actual = lerpCurve(toCurve(vector.points), parseBits(vector.xBits));
    const expectedBits = vector.expect === 'minus0' ? '8000000000000000' : '0000000000000000';
    assert.equal(floatBits(actual), expectedBits, `${vector.id} (${vector.expect})`);
  }
});

test('lerpCurve rejects non-finite control points and queries with INVALID_ARGUMENT', () => {
  const expand = (bits: string): number => (bits === 'INF' ? Number.POSITIVE_INFINITY : bits === '-INF' ? Number.NEGATIVE_INFINITY : parseBits(bits));
  for (const vector of curveGolden.nonFinite) {
    if (vector.xBits === undefined) continue; // range-only vectors have no core entry
    const curve = { points: vector.points.map((p) => ({ x: expand(p.xBits), y: expand(p.yBits) })) };
    expectFault(() => lerpCurve(curve, expand(vector.xBits!)), 'INVALID_ARGUMENT');
  }
});

test('lerpCurve monotonic scans stay ordered and never produce NaN', () => {
  for (const scan of curveGolden.scans) {
    const curve = toCurve(scan.points);
    const values = scan.xsBits.map((bits) => lerpCurve(curve, parseBits(bits)));
    for (const value of values) assert.ok(!Number.isNaN(value), `${scan.id} produced NaN`);
    for (let i = 1; i < values.length; i++) {
      if (scan.direction === 'increasing') {
        assert.ok(values[i]! >= values[i - 1]!, `${scan.id} decreasing at ${i}: ${values[i - 1]} -> ${values[i]}`);
      } else if (scan.direction === 'decreasing') {
        assert.ok(values[i]! <= values[i - 1]!, `${scan.id} increasing at ${i}: ${values[i - 1]} -> ${values[i]}`);
      }
    }
  }
});

test('lerpCurve validation keeps the frozen error surface', () => {
  expectFault(() => lerpCurve({ points: [] }, 0), 'INVALID_ARGUMENT');
  expectFault(() => lerpCurve({ points: [{ x: 0, y: 1 }, { x: 0, y: 2 }] }, 0), 'INVALID_ARGUMENT');
  expectFault(() => lerpCurve({ points: [{ x: 10, y: 1 }, { x: 0, y: 2 }] }, 0), 'INVALID_ARGUMENT');
  expectFault(() => lerpCurve({ points: [{ x: Number.NaN, y: 1 }] }, 0), 'INVALID_ARGUMENT');
  expectFault(() => lerpCurve({ points: [{ x: 0, y: Number.POSITIVE_INFINITY }] }, 0), 'INVALID_ARGUMENT');
  expectFault(() => lerpCurve({ points: [{ x: 0, y: 1 }] }, Number.POSITIVE_INFINITY), 'INVALID_ARGUMENT');
  expectFault(() => lerpCurve({ points: [{ x: 0, y: 1 }] }, Number.NaN), 'INVALID_ARGUMENT');
});

test('accepted-limit vectors keep their frozen anchor exactly (R01/R03/R04)', () => {
  const anchors = curveGolden.queries.filter((vector) => vector.acceptedLimit);
  assert.deepEqual(anchors.map((vector) => vector.id).sort(), ['R01', 'R03', 'R04']);
  for (const vector of anchors) {
    const actual = lerpCurve(toCurve(vector.points), parseBits(vector.xBits));
    assert.ok(Object.is(actual, 0), `${vector.id} must stay at the accepted anchor +0`);
  }
});
