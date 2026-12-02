/**
 * B-D03 prototype -- stable evaluation of ratio(A, K, D) = A / (A + K*D).
 *
 * PROTOTYPE ONLY.  Not production code, not imported by any package.  The file
 * exists so the proposed production change can be measured against an
 * independent exact reference before anyone edits packages/game-core.
 *
 * Frozen contract (doc 16 section 1):
 *   - A is a Nat; A = 0 returns 0;
 *   - K and D are finite positive numbers;
 *   - a Nat that is not finitely representable keeps the NUMERIC_LIMIT gate;
 *   - a genuinely positive ratio that rounds to 0.0 is NUMERIC_LIMIT, not 0.
 *
 * Recommended candidate A ("doc form + safe guards"):
 *   p = K*D;  if p == 0 -> 1;  if p == +Inf -> exact binary-rational fallback;
 *   otherwise q = p/A (finite because A >= 1) and return 1/(1+q).
 *
 * Candidate B ("sum form with an overflow branch") is kept for comparison:
 *   p = K*D;  if p == 0 -> 1;  if p == +Inf -> exact fallback;
 *   otherwise den = A + p; if den is finite return A/den, else 1/(1+p/A).
 */
import type { Nat } from '@idle-fishing/contracts';
import { invalidArgument, numericLimit } from '../../../../../../packages/game-core/src/faults.ts';
import { natToBigInt } from '../../../../../../packages/game-core/src/math/nat.ts';

const scratch = new ArrayBuffer(8);
const scratchView = new DataView(scratch);

/** Exact binary decomposition x = m * 2^e for a finite positive binary64. */
function decompose(x: number): { m: bigint; e: number } {
  scratchView.setFloat64(0, x);
  const hi = scratchView.getUint32(0);
  const lo = scratchView.getUint32(4);
  const expBits = (hi >>> 20) & 0x7ff;
  const frac = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  if (expBits === 0) return { m: frac, e: -1074 };
  return { m: frac | (1n << 52n), e: expBits - 1075 };
}

function bitLength(v: bigint): number {
  return v.toString(2).length;
}

/**
 * Correctly rounded binary64 value of the positive rational num/den.
 * Returns 0 when the exact value rounds to zero (underflow).
 */
function roundPositiveRational(num: bigint, den: bigint): number {
  const nb = bitLength(num);
  const db = bitLength(den);
  let e = nb - db; // candidate floor(log2(num/den))
  const atLeast = e >= 0 ? num >= den << BigInt(e) : num << BigInt(-e) >= den;
  if (!atLeast) e -= 1;

  // u is the exponent of the last retained bit: 52 fraction bits for normals,
  // the fixed 2^-1074 grid for subnormals.
  const u = Math.max(e - 52, -1074);
  const scaledNum = u >= 0 ? num : num << BigInt(-u);
  const scaledDen = u >= 0 ? den << BigInt(u) : den;
  let q = scaledNum / scaledDen;
  const rem = scaledNum % scaledDen;
  if (rem !== 0n) {
    const twice = rem << 1n;
    if (twice > scaledDen || (twice === scaledDen && (q & 1n) === 1n)) q += 1n;
  }
  if (q === 0n) return 0;
  return Number(q) * 2 ** u;
}

/**
 * Exact fallback for K*D = +Inf.  Treats the three binary64 inputs as exact
 * rationals, forms A/(A + K*D) with BigInt and rounds once.
 */
function ratioExactOverflowProduct(an: number, k: number, d: number): number {
  const a = decompose(an);
  const kk = decompose(k);
  const dd = decompose(d);
  const productMantissa = kk.m * dd.m; // <= 2^106
  const productExponent = kk.e + dd.e; // in [-2148, 1942]
  const eMin = Math.min(a.e, productExponent);
  const numerator = a.m << BigInt(a.e - eMin);
  const denominator = numerator + (productMantissa << BigInt(productExponent - eMin));
  const value = roundPositiveRational(numerator, denominator);
  if (value === 0) {
    throw numericLimit('ratio result underflows the representable double range');
  }
  if (!Number.isFinite(value) || value <= 0 || value > 1) {
    throw numericLimit('ratio exact fallback produced an out-of-range result');
  }
  return value;
}

function validate(k: number, d: number): void {
  if (!Number.isFinite(k) || k <= 0) throw invalidArgument(`ratio K must be finite positive: ${String(k)}`);
  if (!Number.isFinite(d) || d <= 0) throw invalidArgument(`ratio D must be finite positive: ${String(d)}`);
}

/** Candidate A -- recommended. */
export function ratioStable(a: Nat, k: number, d: number = 1): number {
  validate(k, d);
  if (natToBigInt(a) === 0n) return 0;
  const an = Number(a);
  if (!Number.isFinite(an)) throw numericLimit('ratio numerator is not finitely representable');

  const product = k * d;
  // p == 0 means the exact product is <= 2^-1075; with A >= 1 the ratio is
  // 1 - q with q <= 2^-1075, which rounds to exactly 1.
  if (product === 0) return 1;
  if (product === Number.POSITIVE_INFINITY) return ratioExactOverflowProduct(an, k, d);

  const q = product / an; // finite: product <= DBL_MAX and A >= 1
  return 1 / (1 + q); // 1 + q can reach DBL_MAX but never overflows
}

/** Candidate B -- sum form with an explicit A + p overflow branch. */
export function ratioCandidateB(a: Nat, k: number, d: number = 1): number {
  validate(k, d);
  if (natToBigInt(a) === 0n) return 0;
  const an = Number(a);
  if (!Number.isFinite(an)) throw numericLimit('ratio numerator is not finitely representable');

  const product = k * d;
  if (product === 0) return 1;
  if (product === Number.POSITIVE_INFINITY) return ratioExactOverflowProduct(an, k, d);

  const denominator = an + product;
  if (Number.isFinite(denominator)) return an / denominator;
  return 1 / (1 + product / an);
}

export const __internals = { decompose, roundPositiveRational };
