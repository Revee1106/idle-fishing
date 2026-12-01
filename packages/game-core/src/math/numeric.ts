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

/**
 * ratio(A, K, D=1) = A / (A + K*D). A=0 returns 0.
 *
 * The frozen form 1/(1 + K*D/A) is preserved algebraically, but K*D can overflow
 * to Infinity and yield a forged 0. The result is therefore evaluated in the
 * equivalent form (A/M) / (A/M + (K/M)*D) with M = max(A, K, D), where every
 * intermediate stays finite: A/M and K/M are in (0,1] and (K/M)*D <= D, so no
 * multiplication, denominator or division overflows. Intermediate underflow in
 * (K/M)*D is harmless (it correctly makes the ratio approach 1).
 *
 * A numerator that is not finitely representable keeps the existing NUMERIC_LIMIT
 * gate. A genuinely nonzero ratio that underflows below the representable double
 * range is reported as NUMERIC_LIMIT instead of a false 0.
 */
export function ratio(a: Nat, k: number, d: number = 1): number {
  if (!Number.isFinite(k) || k <= 0) throw invalidArgument(`ratio K must be finite positive: ${String(k)}`);
  if (!Number.isFinite(d) || d <= 0) throw invalidArgument(`ratio D must be finite positive: ${String(d)}`);
  const numerator = natToBigInt(a);
  if (numerator === 0n) return 0;
  const an = Number(a);
  if (!Number.isFinite(an)) throw numericLimit('ratio numerator is not finitely representable');

  const m = Math.max(an, k, d);
  const aScaled = an / m; // (0, 1]
  const tScaled = (k / m) * d; // <= d, finite; avoids the K*D overflow
  const denominator = aScaled + tScaled;
  if (!Number.isFinite(denominator) || denominator <= 0) {
    throw numericLimit('ratio intermediate is not finitely representable');
  }
  const value = aScaled / denominator; // [0, 1]
  if (!Number.isFinite(value)) throw numericLimit('ratio result is not finite');
  if (value === 0) throw numericLimit('ratio result underflows the representable double range');
  return value;
}

/**
 * Piecewise-linear curve. x below the first point clamps to the first y, x above
 * the last clamps to the last y, otherwise linear interpolation. Points must be
 * non-empty, finite and strictly increasing in x.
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
  if (x < first.x) return first.y;
  if (x > last.x) return last.y;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (x <= b.x) {
      const den = b.x - a.x;
      const num = x - a.x;
      let t: number;
      if (Number.isFinite(den) && den > 0 && Number.isFinite(num)) {
        t = num / den;
      } else {
        // b.x - a.x (or x - a.x) overflowed; rescale so the span stays finite.
        const scale = Math.max(Math.abs(a.x), Math.abs(b.x), Math.abs(x));
        const denScaled = b.x / scale - a.x / scale;
        if (!(scale > 0) || !Number.isFinite(scale) || !(denScaled > 0) || !Number.isFinite(denScaled)) {
          throw numericLimit('curve interpolation span is not representable');
        }
        t = (x / scale - a.x / scale) / denScaled;
      }
      if (!Number.isFinite(t)) throw numericLimit('curve interpolation fraction is not finite');
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const dy = b.y - a.y;
      // Convex combination avoids a (b.y - a.y) overflow; both paths stay finite.
      const value = Number.isFinite(dy) ? a.y + dy * t : a.y * (1 - t) + b.y * t;
      if (!Number.isFinite(value)) throw numericLimit('curve interpolation is not finite');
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
