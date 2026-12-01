/**
 * Formal integer time / work helpers (docs/interfaces/16 §4, E01).
 *
 * Business time is a non-negative safe-integer millisecond count. Action work
 * uses millionth micro-units accumulated with BigInt; the wait phase uses a
 * different dimensionless unit (handled by later M03), so it is not mixed here.
 *
 * This module provides only the base quantization and integration primitives.
 * It does NOT decide whether a phase truly ends: reaching the work threshold
 * (`reachedRequired`) is distinct from the business stage ending, which also
 * depends on minimum real time and valid-pool conditions (implemented later by
 * M03/IF-003/IF-006). It never settles EMPTY / SUCCESS / FAILURE.
 */
import type { Nat } from '@idle-fishing/contracts';
import { invalidArgument, numericLimit } from '../faults.ts';
import { natFromBigInt, natToBigInt } from '../math/nat.ts';
import { roundMicro } from '../math/numeric.ts';

/** Validate a millisecond value: non-negative safe integer. */
export function assertSafeMs(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw invalidArgument(`${label} must be a non-negative safe integer ms: ${String(value)}`);
  }
}

/** Add two millisecond values only when the sum is still a safe integer. */
export function safeAddMs(a: number, b: number, label = 'millisecond sum'): number {
  assertSafeMs(a, `${label} left operand`);
  assertSafeMs(b, `${label} right operand`);
  const sum = a + b;
  if (!Number.isSafeInteger(sum)) throw numericLimit(`${label} exceeds the safe millisecond range`);
  return sum;
}

/** Positive action work from a real duration: round(ms * 1e6) micro-units. */
export function workFromMs(ms: number): Nat {
  return roundMicro(ms);
}

/**
 * Action rate in micro-units per real millisecond, quantized exactly once from
 * the speed multiplier. The caller's `maxRateMicro` (a Nat cap, expected >= 1e6
 * by configuration) bounds the result. A positive but sub-micro rate is raised
 * to 1 micro/ms, never 0.
 */
export function actionRateMicro(speedMultiplier: number, maxRateMicro?: Nat): bigint {
  if (!Number.isFinite(speedMultiplier) || speedMultiplier <= 0) {
    throw invalidArgument(`speedMultiplier must be finite positive: ${String(speedMultiplier)}`);
  }
  const scaled = Math.round(speedMultiplier * 1_000_000);
  if (!Number.isSafeInteger(scaled)) throw numericLimit('speedMultiplier exceeds the micro quantization range');
  let rate = BigInt(scaled < 1 ? 1 : scaled);
  if (maxRateMicro !== undefined) {
    const cap = natToBigInt(maxRateMicro);
    if (cap <= 0n) throw invalidArgument('maxRateMicro must be positive');
    if (rate > cap) rate = cap;
  }
  return rate;
}

export interface WorkIntegration {
  /** Work after integration, clamped to `required` once the threshold is reached. */
  readonly done: Nat;
  /** Exact integer millisecond at which `required` was reached within the interval, or null. */
  readonly completedAtMs: number | null;
  /** Whether the work threshold was reached (NOT the same as the business stage ending). */
  readonly reachedRequired: boolean;
}

/**
 * Integrate `done += dt * rate` over [startMs, untilMs).
 *  - reaching `required` clamps `done` to `required`; surplus is discarded;
 *  - the earliest completion millisecond is derived with an exact BigInt ceil-div;
 *  - rate = 0 never divides and never fabricates a completion time;
 *  - dt = 0 is a no-op;
 *  - a required threshold of 0 is satisfied at `startMs`.
 */
export function integrateWork(
  done: Nat,
  required: Nat,
  startMs: number,
  untilMs: number,
  rate: bigint
): WorkIntegration {
  assertSafeMs(startMs, 'startMs');
  assertSafeMs(untilMs, 'untilMs');
  if (untilMs < startMs) throw invalidArgument('untilMs precedes startMs');
  if (rate < 0n) throw invalidArgument('rate must be non-negative');

  const doneBig = natToBigInt(done);
  const requiredBig = natToBigInt(required);
  const dt = untilMs - startMs;

  if (requiredBig <= 0n) return { done: required, completedAtMs: startMs, reachedRequired: true };
  if (doneBig >= requiredBig) return { done: required, completedAtMs: startMs, reachedRequired: true };
  if (rate === 0n) return { done: natFromBigInt(doneBig), completedAtMs: null, reachedRequired: false };

  const total = doneBig + BigInt(dt) * rate;
  if (total >= requiredBig) {
    const needed = requiredBig - doneBig;
    const elapsed = (needed + rate - 1n) / rate;
    const elapsedNumber = Number(elapsed);
    if (!Number.isSafeInteger(elapsedNumber) || elapsedNumber > dt) {
      throw numericLimit('completion time is not representable as a safe millisecond count');
    }
    return { done: required, completedAtMs: safeAddMs(startMs, elapsedNumber, 'completion time'), reachedRequired: true };
  }
  return { done: natFromBigInt(total), completedAtMs: null, reachedRequired: false };
}

/**
 * Earliest integer millisecond at which `done` reaches `required` at a constant
 * rate, or null when unreachable at that rate (rate 0) or not representable as a
 * safe millisecond count. Never loops over per-millisecond steps.
 */
export function completionTimeMs(done: Nat, required: Nat, startMs: number, rate: bigint): number | null {
  assertSafeMs(startMs, 'startMs');
  if (rate < 0n) throw invalidArgument('rate must be non-negative');
  const doneBig = natToBigInt(done);
  const requiredBig = natToBigInt(required);
  if (requiredBig <= 0n || doneBig >= requiredBig) return startMs;
  if (rate === 0n) return null;
  const elapsed = (requiredBig - doneBig + rate - 1n) / rate;
  const ms = Number(elapsed);
  if (!Number.isSafeInteger(ms)) return null;
  const result = startMs + ms;
  return Number.isSafeInteger(result) ? result : null;
}
