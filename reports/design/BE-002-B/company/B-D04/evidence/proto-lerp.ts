/**
 * B-D04 prototype -- stable piecewise-linear curve evaluation and static
 * maximum over a query interval.
 *
 * PROTOTYPE ONLY, not production code.  It exists so the proposed change to
 * `game-core/src/math/numeric.ts` (lerpCurve) and
 * `game-config/src/semantics.ts` (piecewiseYAt / maxPiecewiseYInRange) can be
 * validated against an independent exact reference first.
 *
 * Both candidates share:
 *   - exact control-point hits (first, interior, last) returning the original y;
 *   - both segment fractions computed directly (never `1 - t`, which loses
 *     relative precision when the fraction is small);
 *   - clamp to the segment endpoint range and an explicit NaN report.
 *
 * Candidate A (recommended) anchors each segment at the larger-magnitude y
 * endpoint, so the correction term is one product whose constant is the
 * dominant magnitude; `b.y-a.y` is only formed when it is finite, otherwise the
 * endpoints have opposite signs and the convex combination is used (both of its
 * terms then move in the same direction).  This makes every closed segment
 * monotone, which is what the static-maximum proof needs.
 *
 * Candidate B (comparison) always uses the convex combination `a*s + b*t`.
 *
 * Config twin: game-config may only depend on contracts, so the same arithmetic
 * must be duplicated there.  `piecewiseYAtConfig` is a deliberate second copy
 * with the same expressions; the golden vectors assert bit-identical results.
 * It never throws: an uncertifiable evaluation returns null and the caller must
 * raise a CFG04 issue instead of substituting 0.
 */
import type { Piecewise } from '@idle-fishing/contracts';
import { invalidArgument, numericLimit } from '../../../../../../packages/game-core/src/faults.ts';

export type CurvePoint = { x: number; y: number };
type Fractions = { t: number; s: number };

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
 * Both interpolation fractions of the segment: t = (x-a.x)/(b.x-a.x) and
 * s = (b.x-x)/(b.x-a.x) = 1-t.  Computing s directly keeps its relative error at
 * 2^-53 even when t is close to 1; `1 - t` would inherit t's absolute error and
 * lose every significant digit of s.  When the x-span overflows, both fractions
 * are formed after scaling by max|x|, which preserves monotonicity.
 */
function fractions(a: CurvePoint, b: CurvePoint, x: number): Fractions | null {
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

function clampToSegment(value: number, a: number, b: number): number | null {
  if (Number.isNaN(value)) return null;
  const lo = a < b ? a : b;
  const hi = a < b ? b : a;
  if (value < lo) return lo;
  if (value > hi) return hi;
  return value;
}

/**
 * Candidate A segment expression.  Same-sign endpoints use a single anchored
 * product, which is monotone by construction; opposite-sign endpoints whose
 * difference overflows use the convex combination, whose two terms then move in
 * the same direction as t increases.
 */
function interpolateAnchored(a: number, b: number, t: number, s: number): number | null {
  const dy = b - a;
  let value: number;
  if (Number.isFinite(dy)) {
    value = Math.abs(a) >= Math.abs(b) ? b + (a - b) * s : a + (b - a) * t;
  } else {
    value = a * s + b * t;
  }
  return clampToSegment(value, a, b);
}

/** Candidate B segment expression: universal convex combination. */
function interpolateConvex(a: number, b: number, t: number, s: number): number | null {
  return clampToSegment(a * s + b * t, a, b);
}

export function lerpCurveA(points: readonly CurvePoint[], x: number): number {
  validateCurve(points, x);
  return evaluateOrThrow(points, x, interpolateAnchored);
}

export function lerpCurveB(points: readonly CurvePoint[], x: number): number {
  validateCurve(points, x);
  return evaluateOrThrow(points, x, interpolateConvex);
}

function evaluateOrThrow(
  points: readonly CurvePoint[],
  x: number,
  combine: (a: number, b: number, t: number, s: number) => number | null
): number {
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (x <= first.x) return first.y; // includes the exact first point
  if (x >= last.x) return last.y; // includes the exact last point
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    if (x === b.x) return b.y; // exact interior control point
    if (x <= b.x) {
      const fractionsOfSegment = fractions(a, b, x);
      if (fractionsOfSegment === null) throw numericLimit('curve interpolation fraction is not representable');
      const value = combine(a.y, b.y, fractionsOfSegment.t, fractionsOfSegment.s);
      if (value === null) throw numericLimit('curve interpolation is not representable');
      return value;
    }
  }
  return last.y; // unreachable: x < last.x and x > first.x always matches a segment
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

/** Same segment walk as the core candidate; assumes validated finite points. */
function yAtUnchecked(points: ReadonlyArray<CurvePoint>, x: number): number | null {
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (x <= first.x) return first.y;
  if (x >= last.x) return last.y;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    if (x === b.x) return b.y;
    if (x <= b.x) {
      const fractionsOfSegment = fractions(a, b, x);
      if (fractionsOfSegment === null) return null;
      return interpolateAnchored(a.y, b.y, fractionsOfSegment.t, fractionsOfSegment.s);
    }
  }
  return last.y;
}

/**
 * Config twin of the recommended candidate.  Identical arithmetic, but an
 * uncertifiable value yields null instead of a fault.
 */
export function piecewiseYAtConfig(points: ReadonlyArray<CurvePoint>, x: number): number | null {
  if (!Number.isFinite(x) || !configCurveIsValid(points)) return null;
  return yAtUnchecked(points, x);
}

/**
 * Static maximum of the config implementation over [minX, maxX].
 *
 * Candidates: both clamped range endpoints, and every control point strictly
 * inside the range.  Every closed segment of piecewiseYAtConfig is monotone
 * (the anchored product is monotone; the convex fallback is monotone because its
 * terms share a direction), so the maximum over the interval is attained at one
 * of those points.  The returned value is therefore bit-equal to
 * max_{x in [minX,maxX]} piecewiseYAtConfig(x), with no epsilon and no silent
 * substitution when the curve cannot be certified.
 */
export function maxPiecewiseYInRangeConfig(
  points: ReadonlyArray<CurvePoint>,
  minX: number,
  maxX: number
): number | null {
  if (!configCurveIsValid(points)) return null;
  if (!Number.isFinite(minX) || !Number.isFinite(maxX) || minX > maxX) return null;
  const left = yAtUnchecked(points, minX);
  if (left === null) return null;
  const right = yAtUnchecked(points, maxX);
  if (right === null) return null;
  let best = left > right ? left : right;
  for (const point of points) {
    if (point.x > minX && point.x < maxX && point.y > best) best = point.y;
  }
  return best;
}

export type { Piecewise };
