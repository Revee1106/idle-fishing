// B-D01 shadow prototype: certified inverse-CDF span classifier (ISS-007).
// NOT production code. No dependencies. Pure BigInt integer arithmetic; no Math.* in any decision path.
// Run with Node 24 (type stripping): node proto-span.ts is a library; see run-*.ts.
//
// Rule (doc 16:62, frozen): every bucket span of w = a + floor(n * U^alpha) must be >= 2^-53 (equality accepted).
//   first bucket ok <=> t*atanh(1/3) - atanh(z) >= 0,   t = 53*alpha - k, k = floor(log2 n), z = (n-2^k)/(n+2^k)
//   last  bucket ok <=> atanh(u) - alpha*atanh(v) >= 0,  u = 1/(2n-1), v = 1/(2^54-1)
// See ANALYSIS.md section 3 for the derivation, section 4 for the equality-impossibility proof.

export type Verdict = 'ACCEPT' | 'REJECT' | 'UNRESOLVED';

export interface SideResult {
  ok: boolean | null; // null = undecided within budget
  method: string; // how it was decided
  bits: number; // fixed-point precision at which it was decided (0 = no series needed)
  escalations: number; // number of precision doublings beyond the start level
}

export interface SpanCertificate {
  verdict: Verdict;
  reason: string;
  n: string;
  first: SideResult | null;
  last: SideResult | null;
}

export interface Budget {
  startBits: number;
  maxBits: number;
}

export const DEFAULT_BUDGET: Budget = { startBits: 128, maxBits: 4096 };

// ---------- exact binary64 import ----------

const DV = new DataView(new ArrayBuffer(8));

/** Exact decomposition of a finite positive binary64: x = m * 2^e, m odd (reduced dyadic). */
export function decodeBinary64(x: number): { m: bigint; e: number } {
  DV.setFloat64(0, x);
  const hi = DV.getUint32(0);
  const lo = DV.getUint32(4);
  const expBits = (hi >>> 20) & 0x7ff;
  let m = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  let e: number;
  if (expBits === 0) {
    e = -1074; // subnormal
  } else {
    m |= 1n << 52n;
    e = expBits - 1075;
  }
  if (m === 0n) throw new Error('decodeBinary64: zero');
  while ((m & 1n) === 0n) {
    m >>= 1n;
    e += 1;
  }
  return { m, e };
}

/** sign(m*2^e - P/Q) for P >= 0, Q > 0. Exact. */
function cmpDyadicRational(m: bigint, e: number, P: bigint, Q: bigint): number {
  let lhs: bigint;
  let rhs: bigint;
  if (e >= 0) {
    lhs = (m * Q) << BigInt(e);
    rhs = P;
  } else {
    lhs = m * Q;
    rhs = P << BigInt(-e);
  }
  return lhs < rhs ? -1 : lhs > rhs ? 1 : 0;
}

function bitLength(x: bigint): number {
  return x.toString(2).length;
}

function ceilDiv(a: bigint, b: bigint): bigint {
  // a >= 0, b > 0
  return (a + b - 1n) / b;
}

/** floor / ceil of (x * 2^sh) for x >= 0, sh may be negative. */
function shiftFloor(x: bigint, sh: number): bigint {
  return sh >= 0 ? x << BigInt(sh) : x >> BigInt(-sh);
}
function shiftCeil(x: bigint, sh: number): bigint {
  if (sh >= 0) return x << BigInt(sh);
  const d = 1n << BigInt(-sh);
  return ceilDiv(x, d);
}

// ---------- rigorous atanh enclosure ----------

/**
 * Integers [lo, hi] with lo <= 2^P * atanh(p/q) <= hi, for 0 <= p/q <= 1/3.
 * Series atanh x = sum x^(2j+1)/(2j+1). Lower bound: floor-rounded partial sum (all terms positive).
 * Upper bound: ceil-rounded partial sum + tail bound x^K/(K(1-x^2)) <= 9 x^K/(8K) (x <= 1/3).
 * Iterated floor (resp. ceil) of products/quotients of non-negative integers is a valid lower (upper) bound.
 */
export function atanhBounds(p: bigint, q: bigint, P: number): [bigint, bigint] {
  if (p < 0n || q <= 0n || 3n * p > q) throw new Error('atanhBounds: x must be in [0, 1/3]');
  if (p === 0n) return [0n, 0n];
  const one = 1n << BigInt(P);
  const p2 = p * p;
  const q2 = q * q;
  let tLo = (one * p) / q;
  let tHi = ceilDiv(one * p, q);
  let sLo = 0n;
  let sHi = 0n;
  let k = 1n;
  for (;;) {
    sLo += tLo / k;
    sHi += ceilDiv(tHi, k);
    tLo = (tLo * p2) / q2;
    tHi = ceilDiv(tHi * p2, q2);
    k += 2n;
    if (tHi <= 1n) {
      sHi += ceilDiv(tHi * 9n, 8n * k);
      return [sLo, sHi];
    }
  }
}

// constant caches (n-independent): atanh(1/3) and atanh(1/(2^54-1)) per precision
const C_THIRD = new Map<number, [bigint, bigint]>();
const C_V = new Map<number, [bigint, bigint]>();
const TWO54M1 = (1n << 54n) - 1n;
function atanhThird(P: number): [bigint, bigint] {
  let r = C_THIRD.get(P);
  if (!r) C_THIRD.set(P, (r = atanhBounds(1n, 3n, P)));
  return r;
}
function atanhV(P: number): [bigint, bigint] {
  let r = C_V.get(P);
  if (!r) C_V.set(P, (r = atanhBounds(1n, TWO54M1, P)));
  return r;
}
export function clearConstantCache(): void {
  C_THIRD.clear();
  C_V.clear();
}

// ---------- the two sides ----------

function firstSide(n: bigint, m: bigint, e: number, budget: Budget): SideResult {
  const k = bitLength(n) - 1; // 2^k <= n < 2^(k+1)
  const K = BigInt(k);
  // alpha >= (k+1)/53  =>  t >= 1  =>  ok (ln r < ln 2)
  if (cmpDyadicRational(m, e, K + 1n, 53n) >= 0) return { ok: true, method: 'RATIONAL_T_GE_1', bits: 0, escalations: 0 };
  // alpha < k/53  =>  t < 0  =>  fail (ln r >= 0)
  if (cmpDyadicRational(m, e, K, 53n) < 0) return { ok: false, method: 'RATIONAL_T_LT_0', bits: 0, escalations: 0 };
  const pow = 1n << K;
  const zp = n - pow;
  const zq = n + pow;
  // n = 2^k: z = 0, G = t*atanh(1/3) with t >= 0 => ok. (t = 0 impossible: ANALYSIS 4.1.)
  if (zp === 0n) return { ok: true, method: 'POWER_OF_TWO_T_GE_0', bits: 0, escalations: 0 };
  // t = 53*m*2^e - k = tNum / 2^s, tNum >= 0
  let tNum: bigint;
  let s: number;
  if (e >= 0) {
    tNum = ((53n * m) << BigInt(e)) - K;
    s = 0;
  } else {
    tNum = 53n * m - (K << BigInt(-e));
    s = -e;
  }
  let esc = 0;
  for (let P = budget.startBits; P <= budget.maxBits; P *= 2, esc++) {
    const [aLo, aHi] = atanhThird(P);
    const [zLo, zHi] = atanhBounds(zp, zq, P);
    const gLo = shiftFloor(tNum * aLo, -s) - zHi;
    const gHi = shiftCeil(tNum * aHi, -s) - zLo;
    if (gLo >= 0n) return { ok: true, method: 'INTERVAL', bits: P, escalations: esc };
    if (gHi < 0n) return { ok: false, method: 'INTERVAL', bits: P, escalations: esc };
  }
  return { ok: null, method: 'BUDGET_EXHAUSTED', bits: budget.maxBits, escalations: esc - 1 };
}

function lastSide(n: bigint, m: bigint, e: number, budget: Budget): SideResult {
  const D = 2n * n - 1n; // u = 1/D
  // x <= atanh x <= x/(1-x^2) gives  L <= A*(n) <= R  (ANALYSIS 3.3)
  //   L = u(1-v^2)/v = (2^54-2)*2^54 / ((2^54-1)*D)
  //   R = u/((1-u^2)v) = (2^54-1)*D / (4n(n-1))
  const LP = (TWO54M1 - 1n) * (1n << 54n);
  const LQ = TWO54M1 * D;
  if (cmpDyadicRational(m, e, LP, LQ) <= 0) return { ok: true, method: 'RATIONAL_LE_L', bits: 0, escalations: 0 };
  const RP = TWO54M1 * D;
  const RQ = 4n * n * (n - 1n);
  if (cmpDyadicRational(m, e, RP, RQ) > 0) return { ok: false, method: 'RATIONAL_GT_R', bits: 0, escalations: 0 };
  let esc = 0;
  for (let P = budget.startBits; P <= budget.maxBits; P *= 2, esc++) {
    const [uLo, uHi] = atanhBounds(1n, D, P);
    const [vLo, vHi] = atanhV(P);
    const avLo = shiftFloor(m * vLo, e);
    const avHi = shiftCeil(m * vHi, e);
    const hLo = uLo - avHi;
    const hHi = uHi - avLo;
    if (hLo >= 0n) return { ok: true, method: 'INTERVAL', bits: P, escalations: esc };
    if (hHi < 0n) return { ok: false, method: 'INTERVAL', bits: P, escalations: esc };
  }
  return { ok: null, method: 'BUDGET_EXHAUSTED', bits: budget.maxBits, escalations: esc - 1 };
}

/**
 * Certified classifier. Same domain/ordering as production inverseCdfMinMass + `mass >= 2^-53`:
 *   n = maxG - minG + 1 <= 1  -> ACCEPT (degenerate; CFG03_BAND_RANGE is reported elsewhere when minG > maxG)
 *   alpha not finite positive -> REJECT (CFG03_SHAPE_ALPHA reported elsewhere)
 * Inputs outside the schema domain (non-safe-integer grams) -> REJECT 'OUT_OF_DOMAIN' (decision D4).
 * UNRESOLVED is a prototype-only outcome and must never be silently mapped (decision D2).
 */
export function certifySpan(minG: number, maxG: number, alpha: number, budget: Budget = DEFAULT_BUDGET): SpanCertificate {
  if (!Number.isSafeInteger(minG) || !Number.isSafeInteger(maxG)) {
    return { verdict: 'REJECT', reason: 'OUT_OF_DOMAIN', n: 'NaN', first: null, last: null };
  }
  const n = BigInt(maxG) - BigInt(minG) + 1n;
  if (n <= 1n) return { verdict: 'ACCEPT', reason: 'DEGENERATE_N', n: n.toString(), first: null, last: null };
  if (typeof alpha !== 'number' || !(alpha > 0) || !Number.isFinite(alpha)) {
    return { verdict: 'REJECT', reason: 'ALPHA_NOT_POSITIVE_FINITE', n: n.toString(), first: null, last: null };
  }
  return certifyN(n, alpha, budget);
}

/** Core on n >= 2 (bigint) and finite positive alpha. Both sides are always evaluated (evidence mode). */
export function certifyN(n: bigint, alpha: number, budget: Budget = DEFAULT_BUDGET): SpanCertificate {
  const { m, e } = decodeBinary64(alpha);
  const first = firstSide(n, m, e, budget);
  const last = lastSide(n, m, e, budget);
  let verdict: Verdict;
  let reason: string;
  if (first.ok === false || last.ok === false) {
    verdict = 'REJECT';
    reason = first.ok === false && last.ok === false ? 'BOTH_BELOW' : first.ok === false ? 'FIRST_BELOW' : 'LAST_BELOW';
  } else if (first.ok === true && last.ok === true) {
    verdict = 'ACCEPT';
    reason = 'CERTIFIED';
  } else {
    verdict = 'UNRESOLVED';
    reason = 'BUDGET_EXHAUSTED';
  }
  return { verdict, reason, n: n.toString(), first, last };
}
