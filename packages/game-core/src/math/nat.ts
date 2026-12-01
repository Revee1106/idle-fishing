/**
 * Canonical unsigned-decimal integer (Nat) helpers and Nat-by-multiplier math
 * for the formal base modules.
 *
 * Per doc 15 §3: business integers use BigInt internally and serialize as Nat
 * strings; a positive Nat times a finite float multiplier is quantized once to
 * a millionth integer `q = round(m*1e6)` then computed with BigInt.
 */
import type { Nat } from '@idle-fishing/contracts';
import { invalidArgument, numericLimit } from '../faults.ts';

const NAT_PATTERN = /^(0|[1-9][0-9]*)$/;

export function isNat(value: unknown): value is Nat {
  return typeof value === 'string' && NAT_PATTERN.test(value);
}

export function natFromBigInt(value: bigint): Nat {
  if (value < 0n) throw invalidArgument('Nat cannot be negative');
  return value.toString(10);
}

export function natToBigInt(value: Nat): bigint {
  if (!isNat(value)) throw invalidArgument(`invalid Nat: ${String(value)}`);
  return BigInt(value);
}

export type RoundMode = 'round' | 'floor' | 'ceil';

/** ceilDiv(a, b) = (a + b - 1) / b using BigInt; b must be positive. */
export function ceilDiv(a: Nat, b: Nat): Nat {
  const divisor = natToBigInt(b);
  if (divisor <= 0n) throw invalidArgument('ceilDiv divisor must be positive');
  return natFromBigInt((natToBigInt(a) + divisor - 1n) / divisor);
}

/**
 * value * multiplier with a single millionth quantization of the multiplier.
 * round: (v*q + 500000) / 1000000; floor/ceil use their BigInt forms.
 */
export function mulNatByMultiplier(value: Nat, multiplier: number, mode: RoundMode = 'round'): Nat {
  if (!Number.isFinite(multiplier) || multiplier < 0) {
    throw invalidArgument(`invalid multiplier: ${String(multiplier)}`);
  }
  const scaled = Math.round(multiplier * 1_000_000);
  if (!Number.isSafeInteger(scaled)) {
    throw numericLimit('multiplier exceeds the millionth quantization range');
  }
  const q = BigInt(scaled);
  const product = natToBigInt(value) * q;
  if (mode === 'floor') return natFromBigInt(product / 1_000_000n);
  if (mode === 'ceil') return natFromBigInt((product + 999_999n) / 1_000_000n);
  return natFromBigInt((product + 500_000n) / 1_000_000n);
}
