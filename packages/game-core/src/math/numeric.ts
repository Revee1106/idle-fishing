/**
 * Formal numerical helpers per docs/interfaces/16 §1: ratio, piecewise linear
 * curve sampling, clamp and micro-work rounding.
 *
 * These operate on validated inputs and throw a typed CoreFault on violation of
 * preconditions instead of silently degrading. `clamp` never revives an explicit
 * zero-prohibition; that decision belongs to the business caller.
 */
import type { Nat, Piecewise } from '@idle-fishing/contracts';
import { invalidArgument, numericLimit } from '../faults.ts';
import { natFromBigInt, natToBigInt } from './nat.ts';

const scratch = new ArrayBuffer(8);
const scratchView = new DataView(scratch);

/** Exact binary decomposition x = m * 2^e for a finite positive binary64. */
function decomposeBinary64(x: number): { m: bigint; e: number } {
  scratchView.setFloat64(0, x);
  const hi = scratchView.getUint32(0);
  const lo = scratchView.getUint32(4);
  const expBits = (hi >>> 20) & 0x7ff;
  const frac = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  if (expBits === 0) return { m: frac, e: -1074 };
  return { m: frac | (1n << 52n), e: expBits - 1075 };
}

function bitLength(value: bigint): number {
  return value.toString(2).length;
}

/**
 * Correctly rounded binary64 value of the positive rational num/den,
 * halfway cases to even, subnormals on the fixed 2^-1074 grid.
 * Returns 0 when the exact value rounds to zero (underflow).
 */
function roundPositiveRational(num: bigint, den: bigint): number {
  const nb = bitLength(num);
  const db = bitLength(den);
  let e = nb - db;
  const atLeast = e >= 0 ? num >= den << BigInt(e) : num << BigInt(-e) >= den;
  if (!atLeast) e -= 1;
  const u = Math.max(e - 52, -1074);
  const scaledNum = u >= 0 ? num : num << BigInt(-u);
  const scaledDen = u >= 0 ? den << BigInt(u) : den;
  let q = scaledNum / scaledDen;
  const rem = scaledNum % scaledDen;
  if (rem !== 0n) {
    const twice = rem << 1n;
    if (twice > scaledDen || (twice === scaledDen && (q & 1n) === 1n)) q += 1n;
  }
  if (q === 0n) return 0;
  return Number(q) * 2 ** u;
}

/**
 * Exact fallback for K*D = +Inf. Treats the three binary64 inputs as exact
 * rationals, forms A/(A + K*D) with BigInt and rounds once (half to even).
 */
function ratioExactOverflowProduct(an: number, k: number, d: number): number {
  const a = decomposeBinary64(an);
  const kk = decomposeBinary64(k);
  const dd = decomposeBinary64(d);
  const productMantissa = kk.m * dd.m;
  const productExponent = kk.e + dd.e;
  const eMin = Math.min(a.e, productExponent);
  const numerator = a.m << BigInt(a.e - eMin);
  const denominator = numerator + (productMantissa << BigInt(productExponent - eMin));
  const value = roundPositiveRational(numerator, denominator);
  if (value === 0) throw numericLimit('ratio result underflows the representable double range');
  if (!Number.isFinite(value) || value <= 0 || value > 1) {
    throw numericLimit('ratio exact fallback produced an out-of-range result');
  }
  return value;
}

/**
 * ratio(A, K, D=1) = A / (A + K*D). A=0 returns 0.
 *
 * Frozen candidate A (BE-002-B B-D03): the ordinary path evaluates the product
 * and the quotient as written; only a product overflow takes the exact
 * binary-rational fallback with one round-half-even step. The former unified
 * max-scaling algorithm is retired because its intermediates could underflow
 * and forge 1. A Nat that is not finitely representable keeps the NUMERIC_LIMIT
 * gate; a genuinely positive ratio that rounds to 0 is NUMERIC_LIMIT, not 0.
 */
export function ratio(a: Nat, k: number, d: number = 1): number {
  if (!Number.isFinite(k) || k <= 0) throw invalidArgument(`ratio K must be finite positive: ${String(k)}`);
  if (!Number.isFinite(d) || d <= 0) throw invalidArgument(`ratio D must be finite positive: ${String(d)}`);
  if (natToBigInt(a) === 0n) return 0;
  const an = Number(a);
  if (!Number.isFinite(an)) throw numericLimit('ratio numerator is not finitely representable');

  const product = k * d;
  // p == 0 means the exact product is <= 2^-1075; with A >= 1 the ratio is
  // 1 - q with q <= 2^-1075, which correctly rounds to exactly 1.
  if (product === 0) return 1;
  if (product === Number.POSITIVE_INFINITY) return ratioExactOverflowProduct(an, k, d);

  const q = product / an; // finite: product <= DBL_MAX and A >= 1
  return 1 / (1 + q); // 1 + q can reach DBL_MAX but never overflows
}

const CURVE_INVALID = 'curve interpolation is not representable';

/**
 * Direct segment fractions t = (x-a.x)/span and s = (b.x-x)/span (never 1 - t).
 * When the x-span overflows both differences are formed after scaling by
 * max|x|; a genuinely positive fraction can round to 0 there, which is an
 * accepted accuracy limit (R09/R10), not a control-flow signal.
 */
function curveFractions(
  a: { x: number; y: number },
  b: { x: number; y: number },
  x: number
): { t: number; s: number } | null {
  const den = b.x - a.x;
  const num = x - a.x;
  let t: number;
  let s: number;
  if (Number.isFinite(den) && den > 0 && Number.isFinite(num)) {
    t = num / den;
    s = (b.x - x) / den;
  } else {
    const scale = Math.max(Math.abs(a.x), Math.abs(b.x), Math.abs(x));
    const denScaled = b.x / scale - a.x / scale;
    if (!(scale > 0) || !Number.isFinite(scale) || !(denScaled > 0) || !Number.isFinite(denScaled)) {
      return null;
    }
    t = (x / scale - a.x / scale) / denScaled;
    s = (b.x / scale - x / scale) / denScaled;
  }
  if (Number.isNaN(t) || Number.isNaN(s)) return null;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  if (s < 0) s = 0;
  else if (s > 1) s = 1;
  return { t, s };
}

/** Clamp to the endpoint range; computed zeros are normalised to +0. */
function finishCurveValue(value: number, a: number, b: number): number | null {
  if (Number.isNaN(value)) return null;
  const lo = a < b ? a : b;
  const hi = a < b ? b : a;
  let clamped = value;
  if (clamped < lo) clamped = lo;
  else if (clamped > hi) clamped = hi;
  if (clamped === 0) return 0;
  return clamped;
}

/**
 * Frozen candidate A/R2 interpolation. Every branch is monotone on a closed
 * segment: t rises and s falls with x; a single anchored product with a
 * constant of fixed sign is monotone; the opposite-sign convex terms both rise
 * or both fall; the clamp only flattens; control points are returned exactly.
 */
function interpolateCurveSegment(
  a: { x: number; y: number },
  b: { x: number; y: number },
  t: number,
  s: number
): number | null {
  const oppositeSigns = a.y < 0 !== b.y < 0;
  let value: number;
  if (oppositeSigns) {
    value = a.y * s + b.y * t;
  } else if (Math.abs(a.y) >= Math.abs(b.y)) {
    value = b.y + (a.y - b.y) * s;
  } else {
    value = a.y + (b.y - a.y) * t;
  }
  return finishCurveValue(value, a.y, b.y);
}

/**
 * Piecewise-linear curve (frozen candidate A/R2). x below the first point or
 * above the last clamps to the stored endpoint y; an exact hit on any control
 * point returns its stored y (including -0); otherwise the segment is
 * interpolated with directly computed fractions. NaN interpolation results are
 * reported as NUMERIC_LIMIT. Points must be non-empty, finite and strictly
 * increasing in x.
 */
export function lerpCurve(curve: Readonly<Piecewise>, x: number): number {
  const points = curve.points;
  if (!Array.isArray(points) || points.length === 0) throw invalidArgument('curve must have at least one point');
  for (let i = 0; i < points.length; i++) {
    const point = points[i];
    if (point === null || typeof point !== 'object' || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      throw invalidArgument(`curve point ${i} must be finite`);
    }
    if (i > 0 && !(point.x > points[i - 1].x)) {
      throw invalidArgument('curve x values must be strictly increasing');
    }
  }
  if (!Number.isFinite(x)) throw invalidArgument(`curve input must be finite: ${String(x)}`);

  const first = points[0];
  const last = points[points.length - 1];
  if (x <= first.x) return first.y;
  if (x >= last.x) return last.y;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (x === b.x) return b.y;
    if (x <= b.x) {
      const fractions = curveFractions(a, b, x);
      if (fractions === null) throw numericLimit(CURVE_INVALID);
      const value = interpolateCurveSegment(a, b, fractions.t, fractions.s);
      if (value === null) throw numericLimit(CURVE_INVALID);
      return value;
    }
  }
  return last.y;
}

/** clamp(x, min, max) with min <= max; never revives a prohibited zero. */
export function clamp(x: number, min: number, max: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(min) || !Number.isFinite(max)) {
    throw invalidArgument('clamp arguments must be finite');
  }
  if (min > max) throw invalidArgument('clamp requires min <= max');
  return Math.max(min, Math.min(max, x));
}

/**
 * roundMicro(x) = round(x * 1e6) as a Nat. A strictly positive x that rounds to
 * zero becomes 1 micro-unit (the approved rounding channel). Non-finite or non
 * safe-integer results are reported as NUMERIC_LIMIT rather than truncated.
 */
export function roundMicro(x: number): Nat {
  if (!Number.isFinite(x) || x < 0) throw invalidArgument(`roundMicro input must be finite non-negative: ${String(x)}`);
  const scaled = Math.round(x * 1_000_000);
  if (!Number.isSafeInteger(scaled)) throw numericLimit('roundMicro exceeds safe integer range');
  if (scaled === 0 && x > 0) return natFromBigInt(1n);
  return natFromBigInt(BigInt(scaled));
}
