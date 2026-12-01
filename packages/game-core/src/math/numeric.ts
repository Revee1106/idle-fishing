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
 * ratio(A, K, D=1) = A / (A + K*D) computed as 1 / (1 + K*D/A) to avoid an
 * avoidable intermediate sum overflow. A=0 returns 0. A number that is not
 * finitely representable is reported as NUMERIC_LIMIT (current numeric gate);
 * it is never silently coerced to the maximum value.
 */
export function ratio(a: Nat, k: number, d: number = 1): number {
  if (!Number.isFinite(k) || k <= 0) throw invalidArgument(`ratio K must be finite positive: ${String(k)}`);
  if (!Number.isFinite(d) || d <= 0) throw invalidArgument(`ratio D must be finite positive: ${String(d)}`);
  const numerator = natToBigInt(a);
  if (numerator === 0n) return 0;
  const an = Number(a);
  if (!Number.isFinite(an)) throw numericLimit('ratio numerator is not finitely representable');
  const value = 1 / (1 + (k * d) / an);
  if (!Number.isFinite(value)) throw numericLimit('ratio result is not finite');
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
      const t = (x - a.x) / (b.x - a.x);
      const value = a.y + (b.y - a.y) * t;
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
