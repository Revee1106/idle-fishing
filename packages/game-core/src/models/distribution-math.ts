import type { Bounds, DeepReadonly, LuckCurve, Nat } from '@idle-fishing/contracts';
import { numericLimit } from '../faults.ts';
import { ratio } from '../math/numeric.ts';
import { configFault, finiteResult, nonnegative, positive } from './invariants.ts';

export function minMax(value: number, bounds: Readonly<Bounds>): number {
  if (nonnegative(bounds.min, 'lower bound') > nonnegative(bounds.max, 'upper bound')) {
    throw configFault('inverted model bounds');
  }
  return Math.max(bounds.min, Math.min(bounds.max, value));
}

export function product(factors: readonly number[], label: string): number {
  for (const factor of factors) nonnegative(factor, label);
  // An explicit zero wins even if the earlier positive factors would overflow.
  if (factors.includes(0)) return 0;
  const result = factors.reduce((acc, factor) => finiteResult(acc * factor, label), 1);
  if (result === 0) throw numericLimit(`${label} underflows binary64`);
  return result;
}

export function luckMultiplier(luck: Nat, curve: DeepReadonly<LuckCurve> | undefined): number {
  if (curve === undefined) throw configFault('missing luck curve');
  const max = positive(curve.maxMultiplier, 'luck maximum multiplier');
  return 1 + (max - 1) * ratio(luck, positive(curve.k, 'luck K'));
}

export const GRADES = ['TINY', 'SMALL', 'NORMAL', 'LARGE', 'GIANT', 'RECORD'] as const;

export function maxScaled(weights: readonly number[]): { scaled: number[]; total: number } {
  const max = weights.reduce((largest, weight) => Math.max(largest, weight), 0);
  const scaled = weights.map((weight) => max === 0 ? 0 : weight / max);
  return { scaled, total: scaled.reduce((sum, weight) => sum + weight, 0) };
}

export function probabilities(weights: readonly number[]): number[] {
  const sum = weights.reduce((total, weight) => total + weight, 0);
  if (Number.isFinite(sum)) return weights.map((weight) => weight / sum);
  const { scaled, total } = maxScaled(weights);
  return scaled.map((weight) => weight / total);
}
