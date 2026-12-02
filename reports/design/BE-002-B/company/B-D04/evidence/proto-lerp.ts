/**
 * B-D04 prototype -- stable piecewise-linear curve evaluation and static
 * maximum over a query interval.  Revision R1 after independent review.
 *
 * PROTOTYPE ONLY, not production code.
 *
 * Shared rules for the recommended candidate:
 *   - exact control-point hits (first, interior, last) return the stored y
 *     unchanged, including a stored -0;
 *   - both segment fractions are computed directly (never `1 - t`);
 *   - same-sign endpoints anchor at the smaller-magnitude endpoint (one product
 *     plus one addition), so the correction carries the dominant magnitude and
 *     no cancellation of two large terms can occur;
 *   - opposite-sign endpoints use the convex combination, whose two terms move
 *     in the same direction as t grows and which is exact on the review case
 *     (-1, 1+2^-52);
 *   - when the fraction underflows to 0 although x is strictly inside the
 *     segment, the linear correction is recovered as (dy*dx)/span (finite in
 *     exactly that region) instead of returning the anchor unchanged;
 *   - the result is clamped to the segment endpoint range, NaN is reported as a
 *     fault/null, and any computed zero is normalised to +0 (an exact hit keeps
 *     the stored -0).
 *
 * Candidate B (comparison only) is the universal convex combination without the
 * underflow guards; it is retained to show which review cases it fixes and
 * which it does not.
 *
 * Config twin: game-config may only depend on contracts, so the same arithmetic
 * must be duplicated there.  `piecewiseYAtConfig` is a deliberate second copy
 * with the same expressions; the golden vectors assert bit-identical results.
 */
import type { Piecewise } from '@idle-fishing/contracts';
import { invalidArgument, numericLimit } from '../../../../../../packages/game-core/src/faults.ts';

export type CurvePoint = { x: number; y: number };
type Geometry = { span: number; scaled: boolean; scale: number; denScaled: number };
type Fractions = { t: number; s: number; geometry: Geometry };

/** Same validation contract as production lerpCurve (numeric.ts:54-66). */
export function validateCurve(points: readonly CurvePoint[], x: number): void {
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
}

/**
 * Computes t = (x-a.x)/span and s = (b.x-x)/span directly.  Computing s from
 * `1 - t` loses its relative precision when t is close to 1 (review counter
 * L05: 140569 ulp vs 1 ulp).  When the span overflows, both differences are
 * formed after scaling by max|x|, which keeps both fractions finite.
 */
function fractions(a: CurvePoint, b: CurvePoint, x: number): Fractions | null {
  const den = b.x - a.x;
  const num = x - a.x;
  let t: number;
  let s: number;
  let geometry: Geometry;
  if (Number.isFinite(den) && den > 0 && Number.isFinite(num)) {
    t = num / den;
    s = (b.x - x) / den;
    geometry = { span: den, scaled: false, scale: 1, denScaled: 1 };
  } else {
    const scale = Math.max(Math.abs(a.x), Math.abs(b.x), Math.abs(x));
    const denScaled = b.x / scale - a.x / scale;
    if (!(scale > 0) || !Number.isFinite(scale) || !(denScaled > 0) || !Number.isFinite(denScaled)) {
      return null;
    }
    t = (x / scale - a.x / scale) / denScaled;
    s = (b.x / scale - x / scale) / denScaled;
    geometry = { span: Number.POSITIVE_INFINITY, scaled: true, scale, denScaled };
  }
  if (Number.isNaN(t) || Number.isNaN(s)) return null;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  if (s < 0) s = 0;
  else if (s > 1) s = 1;
  return { t, s, geometry };
}

/**
 * Correction of a fraction that underflowed to zero.
 *
 * The guard only runs when 0 < dx/span < 2^-1075, which implies
 * dx < span*2^-1075.  Then |dy*dx| <= DBL_MAX * span * 2^-1075 <= 2^975, so the
 * product is finite even when dy reaches DBL_MAX, and dividing by span (or, for
 * an overflowed span, by scale then denScaled) recovers a correction of
 * magnitude <= 2^-51.  A non-finite dy means both endpoints are opposite-signed
 * and larger than DBL_MAX/2, so the true correction is below 2^-50 and is
 * absorbed by rounding of the anchor; zero is exact there.
 */
function underflowCorrection(dy: number, dx: number, geometry: Geometry): number {
  if (!Number.isFinite(dy)) return 0;
  const product = dy * dx;
  if (!Number.isFinite(product)) return 0;
  if (!geometry.scaled) return product / geometry.span;
  return product / geometry.scale / geometry.denScaled;
}

function finish(value: number, a: number, b: number): number | null {
  if (Number.isNaN(value)) return null;
  const lo = a < b ? a : b;
  const hi = a < b ? b : a;
  let clamped = value;
  if (clamped < lo) clamped = lo;
  else if (clamped > hi) clamped = hi;
  if (clamped === 0) return 0; // computed zeros are normalised to +0
  return clamped;
}

function evaluateAt(points: readonly CurvePoint[], x: number): number | null {
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (x <= first.x) return first.y;
  if (x >= last.x) return last.y;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    if (x === b.x) return b.y;
    if (x <= b.x) {
      const fr = fractions(a, b, x);
      if (fr === null) return null;
      const { t, s, geometry } = fr;
      const dy = b.y - a.y;

      // Fraction underflow near a: recover a.y + dy*(x-a.x)/span.
      if (t === 0 && x > a.x) {
        return finish(a.y + underflowCorrection(dy, x - a.x, geometry), a.y, b.y);
      }
      // Fraction underflow near b: recover b.y - dy*(b.x-x)/span.
      if (s === 0 && x < b.x) {
        return finish(b.y - underflowCorrection(dy, b.x - x, geometry), a.y, b.y);
      }

      const oppositeSigns = a.y < 0 !== b.y < 0;
      let value: number;
      if (oppositeSigns) {
        value = a.y * s + b.y * t;
      } else if (Math.abs(a.y) >= Math.abs(b.y)) {
        value = b.y + (a.y - b.y) * s;
      } else {
        value = a.y + (b.y - a.y) * t;
      }
      return finish(value, a.y, b.y);
    }
  }
  return last.y;
}

export function lerpCurveA(points: readonly CurvePoint[], x: number): number {
  validateCurve(points, x);
  const value = evaluateAt(points, x);
  if (value === null) throw numericLimit('curve interpolation is not representable');
  return value;
}

/** Candidate B: universal convex combination, no underflow guards. */
export function lerpCurveB(points: readonly CurvePoint[], x: number): number {
  validateCurve(points, x);
  const value = evaluateConvex(points, x);
  if (value === null) throw numericLimit('curve interpolation is not representable');
  return value;
}

function evaluateConvex(points: readonly CurvePoint[], x: number): number | null {
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (x <= first.x) return first.y;
  if (x >= last.x) return last.y;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    if (x === b.x) return b.y;
    if (x <= b.x) {
      const fr = fractions(a, b, x);
      if (fr === null) return null;
      return finish(a.y * fr.s + b.y * fr.t, a.y, b.y);
    }
  }
  return last.y;
}

/** True when the curve points are finite and strictly increasing in x. */
function configCurveIsValid(points: ReadonlyArray<CurvePoint>): boolean {
  if (!Array.isArray(points) || points.length === 0) return false;
  for (let i = 0; i < points.length; i++) {
    const point = points[i]!;
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
    if (i > 0 && !(point.x > points[i - 1]!.x)) return false;
  }
  return true;
}

/**
 * Config twin of the recommended candidate.  Identical arithmetic, but an
 * uncertifiable value yields null instead of a fault.
 */
export function piecewiseYAtConfig(points: ReadonlyArray<CurvePoint>, x: number): number | null {
  if (!Number.isFinite(x) || !configCurveIsValid(points)) return null;
  return evaluateAt(points, x);
}

/**
 * Static maximum of the config implementation over [minX, maxX].
 *
 * Candidates: both clamped range endpoints, and every control point strictly
 * inside the range.  Every closed segment of piecewiseYAtConfig is monotone
 * (same-sign anchored product is monotone; opposite-sign convex terms move in
 * the same direction; the underflow guard is a monotone linear correction whose
 * value lies between the anchor and the first normal fraction; the clamp only
 * flattens), so the maximum over the interval is attained at a candidate and the
 * returned value is bit-equal to max_{x in [minX,maxX]} piecewiseYAtConfig(x).
 */
export function maxPiecewiseYInRangeConfig(
  points: ReadonlyArray<CurvePoint>,
  minX: number,
  maxX: number
): number | null {
  if (!configCurveIsValid(points)) return null;
  if (!Number.isFinite(minX) || !Number.isFinite(maxX) || minX > maxX) return null;
  const left = evaluateAt(points, minX);
  if (left === null) return null;
  const right = evaluateAt(points, maxX);
  if (right === null) return null;
  let best = left > right ? left : right;
  for (const point of points) {
    if (point.x > minX && point.x < maxX && point.y > best) best = point.y;
  }
  return best === 0 ? 0 : best;
}

export type { Piecewise };
