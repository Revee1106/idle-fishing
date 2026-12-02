// B-D05 shadow analysis tool: algebraic inversion, state construction, first-draw
// exhaustive search, and GF(2)^128 transition-matrix extraction for production xoshiro128**.
// NOT production code. Imports production functions read-only.

import {
  assertValidWords,
  deriveStreamWords,
  fnv1a32,
  next32,
  nextU53,
  rotl32,
  u53FromTwoNext32,
  type MutableRngWords,
} from '../../../../../../packages/game-core/src/random/xoshiro.ts';

// Modular multiplicative inverses mod 2^32:
//   5 * 0xcccccccd = 0x400000001 === 1 (mod 2^32)
//   9 * 0x38e38e39 = 0x200000001 === 1 (mod 2^32)
//   0x85ebca6b * 0xa5cb9243 === 1 (mod 2^32)
//   0xc2b2ae35 * 0x7ed1b41d === 1 (mod 2^32)
export const INV_5_MOD32 = 0xcccccccd;
export const INV_9_MOD32 = 0x38e38e39;
export const MIX_C1 = 0x85ebca6b;
export const MIX_C2 = 0xc2b2ae35;
export const GOLDEN_GAMMA = 0x9e3779b9;

/** Extended Euclidean algorithm mod 2^32 for odd u32. */
export function modInv32(a: number): number {
  const ua = BigInt(a >>> 0);
  if ((ua & 1n) === 0n) throw new RangeError(`even input has no mod 2^32 inverse: ${a}`);
  const mod = 1n << 32n;
  let t = 0n;
  let newT = 1n;
  let r = mod;
  let newR = ua;
  while (newR !== 0n) {
    const q = r / newR;
    [t, newT] = [newT, t - q * newT];
    [r, newR] = [newR, r - q * newR];
  }
  if (r !== 1n) throw new Error('gcd != 1');
  if (t < 0n) t += mod;
  return Number(t) >>> 0;
}

export const INV_MIX_C1 = modInv32(MIX_C1);
export const INV_MIX_C2 = modInv32(MIX_C2);

/** Forward output scrambler F(s1) = rotl32((s1 * 5) mod 2^32, 7) * 9 mod 2^32. */
export function outputScrambler(s1: number): number {
  return Math.imul(rotl32(Math.imul(s1 >>> 0, 5) >>> 0, 7), 9) >>> 0;
}

/** Exact algebraic inverse F^{-1}(r). */
export function invertScrambler(r: number): number {
  const unmul9 = Math.imul(r >>> 0, INV_9_MOD32) >>> 0;
  const unrot = rotl32(unmul9, 25); // rotr32(x, 7) === rotl32(x, 25)
  return Math.imul(unrot, INV_5_MOD32) >>> 0;
}

/** Invert v -> v ^ (v >>> shift) for shift in [1, 31]. */
export function invertXorRightShift32(y: number, shift: number): number {
  let x = y >>> 0;
  for (let step = shift; step < 32; step *= 2) {
    x = (x ^ (x >>> step)) >>> 0;
  }
  return x >>> 0;
}

/** Exact algebraic inverse of mix32 in xoshiro.ts:30-36. */
export function invertMix32(y: number): number {
  let v = invertXorRightShift32(y >>> 0, 16);
  v = Math.imul(v, INV_MIX_C2) >>> 0;
  v = invertXorRightShift32(v, 13);
  v = Math.imul(v, INV_MIX_C1) >>> 0;
  v = invertXorRightShift32(v, 16);
  return v >>> 0;
}

/**
 * Construct a legal non-zero xoshiro128** state whose first two next32 outputs
 * are exactly (r1, r2). Free parameters s0, s3 default to (0, 1), which guarantees
 * non-zero state for every (r1, r2), including (0, 0).
 */
export function constructStateForTwoOutputs(
  r1: number,
  r2: number,
  s0 = 0,
  s3 = 1,
): MutableRngWords {
  const s1 = invertScrambler(r1 >>> 0);
  const n1 = invertScrambler(r2 >>> 0);
  const u0 = s0 >>> 0;
  const u3 = s3 >>> 0;
  const s2 = (u0 ^ s1 ^ n1) >>> 0;
  if (u0 === 0 && s1 === 0 && s2 === 0 && u3 === 0) {
    throw new RangeError('chosen (s0, s3) yields forbidden all-zero state for (r1=0, r2=0)');
  }
  const state: MutableRngWords = [u0, s1, s2, u3];
  assertValidWords(state, 'constructed');
  return state;
}

/**
 * Construct a legal non-zero xoshiro128** state whose immediate nextU53 call
 * returns exactly j / 2^53 (for any j in [0, 2^53 - 1]).
 * Optional low-bit noise low1 in [0, 31] and low2 in [0, 63] select among the 2048
 * equivalent (first, second) uint32 pairs.
 */
export function constructStateForU53Index(
  j: bigint,
  low1 = 0,
  low2 = 0,
  s0 = 0,
  s3 = 1,
): { state: MutableRngWords; r1: number; r2: number; expectedU: number } {
  if (j < 0n || j >= (1n << 53n)) {
    throw new RangeError(`j out of range [0, 2^53 - 1]: ${j}`);
  }
  if (!Number.isInteger(low1) || low1 < 0 || low1 > 31) throw new RangeError('low1 must be in [0, 31]');
  if (!Number.isInteger(low2) || low2 < 0 || low2 > 63) throw new RangeError('low2 must be in [0, 63]');
  const hi = Number(j >> 26n);
  const lo = Number(j & ((1n << 26n) - 1n));
  const r1 = (((hi << 5) >>> 0) | low1) >>> 0;
  const r2 = (((lo << 6) >>> 0) | low2) >>> 0;
  const state = constructStateForTwoOutputs(r1, r2, s0, s3);
  const expectedU = Number(j) / 9007199254740992;
  return { state, r1, r2, expectedU };
}

export interface FirstDrawSearchResult {
  targetName: string;
  targetJ: string;
  hi: number;
  lo: number;
  candidatesChecked: number;
  hitsFound: number;
  sampleStreamName: string;
  matches: Array<{
    z0: number;
    rootSeedForSampleStream: number;
    initialWords: MutableRngWords;
    first32: number;
    second32: number;
    u: number;
  }>;
  closestSecondHiLoGap: {
    z0: number;
    first32: number;
    second32: number;
    actualLo: number;
    targetLo: number;
    loDiff: number;
  };
}

/**
 * Exhaustively test ALL 2^32 possible z0 = (rootSeed ^ fnv1a32(streamName)) values
 * to determine whether ANY (rootSeed, streamName) produces target j on the very first
 * nextU53 call after deriveStreamWords.
 *
 * Why checking 32 candidates is 100% exhaustive over all 2^32 seeds and all streamNames:
 *   1. First draw requires first32 = F(w1) to have top 27 bits == hi => exactly 32 values of first32.
 *   2. F is a bijection => 32 unique values of w1.
 *   3. mix32 is a bijection => w1 = mix32(z0 + 2*GOLDEN_GAMMA) uniquely determines z0 (mod 2^32).
 *   4. All-zero guard in deriveStreamWords only triggers if w0=w1=w2=w3=0, which implies w1=0 =>
 *      first32 = F(0) = 0, already included in the hi=0 candidate set (and produces [1,0,0,0] instead,
 *      which is checked explicitly as well).
 */
export function exhaustiveFirstDrawCheck(
  targetName: string,
  targetJ: bigint,
  sampleStreamName = 'individual',
): FirstDrawSearchResult {
  const hi = Number(targetJ >> 26n);
  const lo = Number(targetJ & ((1n << 26n) - 1n));
  const streamHash = fnv1a32(sampleStreamName);
  const matches: FirstDrawSearchResult['matches'] = [];
  let closest: FirstDrawSearchResult['closestSecondHiLoGap'] | null = null;

  for (let low1 = 0; low1 < 32; low1++) {
    const r1 = (((hi << 5) >>> 0) | low1) >>> 0;
    const w1 = invertScrambler(r1);
    const z2 = invertMix32(w1);
    const z0 = (z2 - Math.imul(2, GOLDEN_GAMMA)) >>> 0;
    const rootSeed = (z0 ^ streamHash) >>> 0;
    const initialWords = deriveStreamWords(rootSeed, sampleStreamName);
    const step1 = next32(initialWords);
    const step2 = next32(step1.state);
    const u = u53FromTwoNext32(step1.value, step2.value);
    const actualHi = step1.value >>> 5;
    const actualLo = step2.value >>> 6;
    if (actualHi !== hi) {
      // Could only happen if the all-zero guard fired and changed w1, which it doesn't (guard sets w0=1).
      throw new Error(`Unexpected hi mismatch at low1=${low1}: got ${actualHi}, expected ${hi}`);
    }
    const loDiff = Math.abs(actualLo - lo);
    if (!closest || loDiff < closest.loDiff) {
      closest = { z0, first32: step1.value, second32: step2.value, actualLo, targetLo: lo, loDiff };
    }
    if (actualLo === lo) {
      matches.push({
        z0,
        rootSeedForSampleStream: rootSeed,
        initialWords,
        first32: step1.value,
        second32: step2.value,
        u,
      });
    }
  }

  return {
    targetName,
    targetJ: targetJ.toString(),
    hi,
    lo,
    candidatesChecked: 32,
    hitsFound: matches.length,
    sampleStreamName,
    matches,
    closestSecondHiLoGap: closest!,
  };
}

// ---------- GF(2)^128 transition matrix extraction & full-period verification ----------

export function wordsToBits128(words: readonly [number, number, number, number]): bigint {
  return (
    BigInt(words[0] >>> 0) |
    (BigInt(words[1] >>> 0) << 32n) |
    (BigInt(words[2] >>> 0) << 64n) |
    (BigInt(words[3] >>> 0) << 96n)
  );
}

export function bits128ToWords(bits: bigint): MutableRngWords {
  const mask = 0xffffffffn;
  return [
    Number(bits & mask) >>> 0,
    Number((bits >> 32n) & mask) >>> 0,
    Number((bits >> 64n) & mask) >>> 0,
    Number((bits >> 96n) & mask) >>> 0,
  ];
}

/**
 * Extract the 128 column vectors of the GF(2)^128 state transition map T directly
 * by calling the production `next32` function on each of the 128 unit-bit states.
 * Column j is T(e_j) as a 128-bit BigInt.
 */
export function extractTransitionColumnsFromProduction(): bigint[] {
  const cols: bigint[] = [];
  for (let bit = 0; bit < 128; bit++) {
    const unitState = bits128ToWords(1n << BigInt(bit));
    const { state: next } = next32(unitState);
    cols.push(wordsToBits128(next));
  }
  return cols;
}

/** Apply 128x128 GF(2) matrix (represented by 128 column bitmasks) to a 128-bit vector. */
export function matVecMulGF2(cols: readonly bigint[], vec: bigint): bigint {
  let out = 0n;
  let v = vec;
  let i = 0;
  while (v !== 0n) {
    if ((v & 1n) !== 0n) out ^= cols[i]!;
    v >>= 1n;
    i++;
  }
  return out;
}

export function matMulGF2(A: readonly bigint[], B: readonly bigint[]): bigint[] {
  const C: bigint[] = new Array(128);
  for (let j = 0; j < 128; j++) {
    C[j] = matVecMulGF2(A, B[j]!);
  }
  return C;
}

export function matIdentityGF2(): bigint[] {
  const I: bigint[] = new Array(128);
  for (let j = 0; j < 128; j++) I[j] = 1n << BigInt(j);
  return I;
}

export function matEqualsGF2(A: readonly bigint[], B: readonly bigint[]): boolean {
  for (let j = 0; j < 128; j++) {
    if (A[j] !== B[j]) return false;
  }
  return true;
}

export function matPowGF2(base: readonly bigint[], exp: bigint): bigint[] {
  let result = matIdentityGF2();
  let cur = base.slice();
  let e = exp;
  while (e > 0n) {
    if ((e & 1n) !== 0n) result = matMulGF2(result, cur);
    e >>= 1n;
    if (e > 0n) cur = matMulGF2(cur, cur);
  }
  return result;
}

// Complete prime factorization of 2^128 - 1 (verified in code below).
export const PRIMES_2_128_MINUS_1: readonly bigint[] = [
  3n,
  5n,
  17n,
  257n,
  641n,
  65537n,
  274177n,
  6700417n,
  67280421310721n,
];

export interface PeriodProofResult {
  linearityChecksPassed: number;
  productEquals2Pow128Minus1: boolean;
  tPowFullIsIdentity: boolean;
  properDivisorChecks: Array<{ prime: string; isIdentity: boolean }>;
  allProperDivisorsNonIdentity: boolean;
  gcdStep2WithPeriodIsOne: boolean;
  t2PowFullIsIdentity: boolean;
  t2AllProperDivisorsNonIdentity: boolean;
  provedFullPeriod128: boolean;
  provedStep2FullPeriod: boolean;
}

export function verifyFullPeriodFromProduction(): PeriodProofResult {
  const cols = extractTransitionColumnsFromProduction();
  const I = matIdentityGF2();
  const P = (1n << 128n) - 1n;

  // 1. Verify factorization product == 2^128 - 1
  const prod = PRIMES_2_128_MINUS_1.reduce((acc, q) => acc * q, 1n);
  const productEquals2Pow128Minus1 = prod === P;

  // 2. Verify production next32 agrees with GF(2) linear map on 64 diverse states
  let linearityChecksPassed = 0;
  for (let seed = 0; seed < 64; seed++) {
    const w = deriveStreamWords(seed * 2654435761 >>> 0, `linearity-check-${seed}`);
    const prodNext = wordsToBits128(next32(w).state);
    const matNext = matVecMulGF2(cols, wordsToBits128(w));
    if (prodNext === matNext) linearityChecksPassed++;
  }

  // 3. Check M_T^(2^128 - 1) == I and M_T^((2^128 - 1)/q) != I for every prime q | (2^128 - 1)
  const tPowFullIsIdentity = matEqualsGF2(matPowGF2(cols, P), I);
  const properDivisorChecks = PRIMES_2_128_MINUS_1.map((q) => ({
    prime: q.toString(),
    isIdentity: matEqualsGF2(matPowGF2(cols, P / q), I),
  }));
  const allProperDivisorsNonIdentity = properDivisorChecks.every((c) => !c.isIdentity);

  // 4. Directly verify step-2 operator T^2 (used by nextU53) also has full order 2^128 - 1
  const cols2 = matMulGF2(cols, cols);
  const t2PowFullIsIdentity = matEqualsGF2(matPowGF2(cols2, P), I);
  const t2AllProperDivisorsNonIdentity = PRIMES_2_128_MINUS_1.every(
    (q) => !matEqualsGF2(matPowGF2(cols2, P / q), I),
  );
  const gcdStep2WithPeriodIsOne = (P & 1n) === 1n;

  const provedFullPeriod128 =
    productEquals2Pow128Minus1 &&
    linearityChecksPassed === 64 &&
    tPowFullIsIdentity &&
    allProperDivisorsNonIdentity;

  const provedStep2FullPeriod =
    provedFullPeriod128 &&
    gcdStep2WithPeriodIsOne &&
    t2PowFullIsIdentity &&
    t2AllProperDivisorsNonIdentity;

  return {
    linearityChecksPassed,
    productEquals2Pow128Minus1,
    tPowFullIsIdentity,
    properDivisorChecks,
    allProperDivisorsNonIdentity,
    gcdStep2WithPeriodIsOne,
    t2PowFullIsIdentity,
    t2AllProperDivisorsNonIdentity,
    provedFullPeriod128,
    provedStep2FullPeriod,
  };
}
