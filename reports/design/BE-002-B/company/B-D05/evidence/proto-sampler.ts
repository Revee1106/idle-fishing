// B-D05 shadow prototype: weight sampler & IEEE-754 inspection helpers (ISS-008).
// NOT production code. Read-only imports of production RNG and B-D01 span prototype.
// Frozen formula (doc 16 §6): w = a + floor((b - a + 1) * pow(U, alpha)), clamped to [a, b].

export const POW2_53 = 9007199254740992; // 2^53
export const EPS_2_53 = 2 ** -53;
export const U_MAX = 1 - EPS_2_53; // (2^53 - 1) / 2^53

const F64_BUF = new ArrayBuffer(8);
const F64_VIEW = new Float64Array(F64_BUF);
const U64_VIEW = new BigUint64Array(F64_BUF);

export function bitsOf(x: number): bigint {
  F64_VIEW[0] = x;
  return U64_VIEW[0]!;
}

export function fromBits(bits: bigint): number {
  U64_VIEW[0] = bits;
  return F64_VIEW[0]!;
}

export function hexBits(x: number): string {
  return '0x' + bitsOf(x).toString(16).padStart(16, '0');
}

export function nextUp(x: number): number {
  if (Number.isNaN(x) || x === Infinity) return x;
  if (x === 0) return fromBits(1n);
  const b = bitsOf(x);
  return fromBits(x > 0 ? b + 1n : b - 1n);
}

export function nextDown(x: number): number {
  if (Number.isNaN(x) || x === -Infinity) return x;
  if (x === 0) return fromBits((1n << 63n) | 1n);
  const b = bitsOf(x);
  return fromBits(x > 0 ? b - 1n : b + 1n);
}

export function stepUlp(x: number, steps: number): number {
  let v = x;
  const fn = steps >= 0 ? nextUp : nextDown;
  for (let i = 0; i < Math.abs(steps); i++) v = fn(v);
  return v;
}

export function ulpDiff(a: number, b: number): bigint {
  // Valid for non-negative finite numbers
  return bitsOf(a) - bitsOf(b);
}

export interface SampleTrace {
  a: number;
  b: number;
  n: number;
  alpha: number;
  alphaBits: string;
  u: number;
  uBits: string;
  powVal: number;
  powBits: string;
  powIsOne: boolean;
  scaledVal: number;
  scaledBits: string;
  rawIndex: number;
  clampedIndex: number;
  clampTriggered: boolean;
  rawWeight: number;
  clampedWeight: number;
  clampedWeightInRange: boolean;
  clampedWeightSafeInt: boolean;
}

/**
 * Evaluate the frozen binary64 weight-sampling expression and capture both
 * unclamped and clamped outcomes for diagnostic comparison.
 */
export function sampleWeightTrace(a: number, b: number, alpha: number, u: number): SampleTrace {
  const n = b - a + 1;
  const powVal = Math.pow(u, alpha);
  const scaledVal = n * powVal;
  const rawIndex = Math.floor(scaledVal);
  const clampedIndex = Math.min(n - 1, Math.max(0, rawIndex));
  const rawWeight = a + rawIndex;
  const clampedWeight = a + clampedIndex;
  return {
    a,
    b,
    n,
    alpha,
    alphaBits: hexBits(alpha),
    u,
    uBits: hexBits(u),
    powVal,
    powBits: hexBits(powVal),
    powIsOne: powVal === 1,
    scaledVal,
    scaledBits: hexBits(scaledVal),
    rawIndex,
    clampedIndex,
    clampTriggered: rawIndex !== clampedIndex,
    rawWeight,
    clampedWeight,
    clampedWeightInRange: clampedWeight >= a && clampedWeight <= b,
    clampedWeightSafeInt: Number.isSafeInteger(clampedWeight),
  };
}

export function sampleIndexRaw(n: number, alpha: number, u: number): number {
  return Math.floor(n * Math.pow(u, alpha));
}

export function sampleIndexClamped(n: number, alpha: number, u: number): number {
  return Math.min(n - 1, Math.max(0, Math.floor(n * Math.pow(u, alpha))));
}

/** Construct exact U53 lattice value j / 2^53 from integer j in [0, 2^53 - 1]. */
export function u53FromIndex(j: bigint): number {
  if (j < 0n || j >= (1n << 53n)) {
    throw new RangeError(`j out of U53 range: ${j}`);
  }
  return Number(j) / POW2_53;
}

/**
 * Option C shadow prototype for alpha === 1: exact BigInt integer arithmetic.
 * For any valid U53 value u = j / 2^53 (0 <= j <= 2^53 - 1) and safe integer n in [1, 2^53 - 1],
 * returns exact floor(n * j / 2^53) in [0, n - 1] with zero rounding, zero bucket skips,
 * and zero boundary shifts.
 */
export function sampleIndexAlpha1ExactBigInt(n: number, u: number): number {
  const j = BigInt(u * POW2_53);
  return Number((BigInt(n) * j) >> 53n);
}

/**
 * Option C combined shadow prototype: exact BigInt path when alpha === 1,
 * frozen binary64 + clamp path otherwise.
 */
export function sampleIndexOptionC(n: number, alpha: number, u: number): number {
  if (alpha === 1) {
    return sampleIndexAlpha1ExactBigInt(n, u);
  }
  return sampleIndexClamped(n, alpha, u);
}
