/**
 * BE-002-B B-D04: configuration-side piecewise-linear curve evaluation.
 *
 * game-config may only depend on contracts, so this is an independent
 * implementation of the frozen candidate A/R2 arithmetic; it deliberately
 * shares no code with game-core. The two packages must agree bit-for-bit on
 * the shared golden vectors (tests/fixtures/curve-golden.json).
 *
 * Contract:
 *  - outside the control-point domain and on any exact control point the
 *    stored y is returned unchanged (including a stored -0);
 *  - inside a segment both fractions are computed directly (never 1 - t);
 *    an overflowing x-span is rescaled by max|x|;
 *  - same-sign endpoints anchor at the smaller-magnitude endpoint, opposite
 *    signs use the convex combination; the result is clamped to the endpoint
 *    range and computed zeros are normalised to +0;
 *  - uncertifiable curve data or inputs return null (never 0).
 *
 * This module is package-private; it is not re-exported from the package index.
 */

export interface CurvePointLike {
  readonly x: number;
  readonly y: number;
}

function curvePointsAreValid(points: ReadonlyArray<CurvePointLike>): boolean {
  if (!Array.isArray(points) || points.length === 0) return false;
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index]!;
    if (point === null || typeof point !== 'object') return false;
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
    if (index > 0 && !(point.x > points[index - 1]!.x)) return false;
  }
  return true;
}

function segmentFractions(
  a: CurvePointLike,
  b: CurvePointLike,
  x: number
): { t: number; s: number } | null {
  const span = b.x - a.x;
  const fromLeft = x - a.x;
  let t: number;
  let s: number;
  if (Number.isFinite(span) && span > 0 && Number.isFinite(fromLeft)) {
    t = fromLeft / span;
    s = (b.x - x) / span;
  } else {
    const scale = Math.max(Math.abs(a.x), Math.abs(b.x), Math.abs(x));
    if (!(scale > 0) || !Number.isFinite(scale)) return null;
    const scaledSpan = b.x / scale - a.x / scale;
    if (!(scaledSpan > 0) || !Number.isFinite(scaledSpan)) return null;
    t = (x / scale - a.x / scale) / scaledSpan;
    s = (b.x / scale - x / scale) / scaledSpan;
  }
  if (Number.isNaN(t) || Number.isNaN(s)) return null;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  if (s < 0) s = 0;
  else if (s > 1) s = 1;
  return { t, s };
}

function clampToEndpoints(value: number, a: number, b: number): number | null {
  if (Number.isNaN(value)) return null;
  const low = a < b ? a : b;
  const high = a < b ? b : a;
  let result = value;
  if (result < low) result = low;
  else if (result > high) result = high;
  if (result === 0) return 0;
  return result;
}

function interpolate(
  a: CurvePointLike,
  b: CurvePointLike,
  t: number,
  s: number
): number | null {
  const signsDiffer = a.y < 0 !== b.y < 0;
  let value: number;
  if (signsDiffer) {
    value = a.y * s + b.y * t;
  } else if (Math.abs(a.y) >= Math.abs(b.y)) {
    value = b.y + (a.y - b.y) * s;
  } else {
    value = a.y + (b.y - a.y) * t;
  }
  return clampToEndpoints(value, a.y, b.y);
}

function evaluateCurve(points: ReadonlyArray<CurvePointLike>, x: number): number | null {
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (x <= first.x) return first.y;
  if (x >= last.x) return last.y;
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1]!;
    const b = points[index]!;
    if (x === b.x) return b.y;
    if (x <= b.x) {
      const fractions = segmentFractions(a, b, x);
      if (fractions === null) return null;
      return interpolate(a, b, fractions.t, fractions.s);
    }
  }
  return last.y;
}

/** Curve value at x, or null when the curve or the query cannot be certified. */
export function piecewiseYAtConfig(points: ReadonlyArray<CurvePointLike>, x: number): number | null {
  if (!Number.isFinite(x) || !curvePointsAreValid(points)) return null;
  return evaluateCurve(points, x);
}

/**
 * Static maximum over [minX, maxX]: both range endpoints and every control
 * point strictly inside the range. Every closed segment is monotone, so this
 * is bit-equal to the runtime implementation's numeric maximum over the
 * interval after zero normalisation (an all -0 curve yields a defined +0).
 */
export function maxPiecewiseYInRangeConfig(
  points: ReadonlyArray<CurvePointLike>,
  minX: number,
  maxX: number
): number | null {
  if (!curvePointsAreValid(points)) return null;
  if (!Number.isFinite(minX) || !Number.isFinite(maxX) || minX > maxX) return null;
  const left = evaluateCurve(points, minX);
  if (left === null) return null;
  const right = evaluateCurve(points, maxX);
  if (right === null) return null;
  let best = left > right ? left : right;
  for (const point of points) {
    if (point.x > minX && point.x < maxX && point.y > best) best = point.y;
  }
  return best === 0 ? 0 : best;
}
