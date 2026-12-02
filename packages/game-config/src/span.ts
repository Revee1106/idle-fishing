/**
 * BE-002-B B-D01: certified inverse-CDF span classifier (ISS-007).
 *
 * Every bucket span of w = a + floor(n * U^alpha) must be >= 2^-53 (equality
 * accepted). The first and last buckets are the narrowest ones, so they decide
 * the classification:
 *   first bucket ok <=> t*atanh(1/3) - atanh(z) >= 0, t = 53*alpha - k,
 *                       k = floor(log2 n), z = (n - 2^k)/(n + 2^k)
 *   last  bucket ok <=> atanh(u) - alpha*atanh(v) >= 0,
 *                       u = 1/(2n-1), v = 1/(2^54-1)
 *
 * The decision path uses exact binary64 decoding, integer cross-products and
 * BigInt fixed-point interval enclosures of atanh with directed rounding.
 * No epsilon, no libm shortcut, no double-precision fast path. The production
 * budget is fixed at 128..4096 bits; a budget exhaustion is UNRESOLVED and is
 * fail-closed by the caller. This module is package-private; it is not
 * re-exported from the package index.
 */

export type SpanVerdict = 'ACCEPT' | 'REJECT' | 'UNRESOLVED';

export interface SpanSideResult {
  /** true = proven at/above the threshold, false = proven below, null = undecided. */
  readonly ok: boolean | null;
  readonly method: string;
  readonly bits: number;
  readonly escalations: number;
}

export interface SpanCertificate {
  readonly verdict: SpanVerdict;
  readonly reason: string;
  readonly n: string;
  readonly first: SpanSideResult | null;
  readonly last: SpanSideResult | null;
}

export interface SpanBudget {
  readonly startBits: number;
  readonly maxBits: number;
}

export const SPAN_BUDGET: SpanBudget = { startBits: 128, maxBits: 4096 };

const BINARY64_VIEW = new DataView(new ArrayBuffer(8));

/** Exact decomposition of a finite positive binary64: x = m * 2^e, m odd. */
function decodeBinary64(x: number): { m: bigint; e: number } {
  BINARY64_VIEW.setFloat64(0, x);
  const hi = BINARY64_VIEW.getUint32(0);
  const lo = BINARY64_VIEW.getUint32(4);
  const expBits = (hi >>> 20) & 0x7ff;
  let m = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  let e: number;
  if (expBits === 0) {
    e = -1074;
  } else {
    m |= 1n << 52n;
    e = expBits - 1075;
  }
  if (m === 0n) throw new Error('decodeBinary64: zero is outside the certification domain');
  while ((m & 1n) === 0n) {
    m >>= 1n;
    e += 1;
  }
  return { m, e };
}

/** sign(m * 2^e - P/Q) for P >= 0, Q > 0. Exact. */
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
  return (a + b - 1n) / b;
}

function shiftFloor(x: bigint, sh: number): bigint {
  return sh >= 0 ? x << BigInt(sh) : x >> BigInt(-sh);
}

function shiftCeil(x: bigint, sh: number): bigint {
  if (sh >= 0) return x << BigInt(sh);
  return ceilDiv(x, 1n << BigInt(-sh));
}

/**
 * Integers [lo, hi] enclosing 2^P * atanh(p/q) for 0 <= p/q <= 1/3.
 * Partial sums are floor/ceil rounded; the positive tail is bounded by
 * x^K/(K(1-x^2)) <= 9 x^K/(8K).
 */
function atanhBounds(p: bigint, q: bigint, P: number): [bigint, bigint] {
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

const ATANH_THIRD_CACHE = new Map<number, [bigint, bigint]>();
const ATANH_V_CACHE = new Map<number, [bigint, bigint]>();
const TWO54M1 = (1n << 54n) - 1n;

function atanhThird(P: number): [bigint, bigint] {
  let cached = ATANH_THIRD_CACHE.get(P);
  if (cached === undefined) ATANH_THIRD_CACHE.set(P, (cached = atanhBounds(1n, 3n, P)));
  return cached;
}

function atanhV(P: number): [bigint, bigint] {
  let cached = ATANH_V_CACHE.get(P);
  if (cached === undefined) ATANH_V_CACHE.set(P, (cached = atanhBounds(1n, TWO54M1, P)));
  return cached;
}

function firstSide(n: bigint, m: bigint, e: number, budget: SpanBudget): SpanSideResult {
  const k = bitLength(n) - 1;
  const K = BigInt(k);
  if (cmpDyadicRational(m, e, K + 1n, 53n) >= 0) return { ok: true, method: 'RATIONAL_T_GE_1', bits: 0, escalations: 0 };
  if (cmpDyadicRational(m, e, K, 53n) < 0) return { ok: false, method: 'RATIONAL_T_LT_0', bits: 0, escalations: 0 };
  const pow = 1n << K;
  const zp = n - pow;
  const zq = n + pow;
  if (zp === 0n) return { ok: true, method: 'POWER_OF_TWO_T_GE_0', bits: 0, escalations: 0 };
  let tNum: bigint;
  let s: number;
  if (e >= 0) {
    tNum = (53n * m) << BigInt(e);
    tNum -= K;
    s = 0;
  } else {
    tNum = 53n * m - (K << BigInt(-e));
    s = -e;
  }
  let escalations = 0;
  for (let P = budget.startBits; P <= budget.maxBits; P *= 2, escalations += 1) {
    const [aLo, aHi] = atanhThird(P);
    const [zLo, zHi] = atanhBounds(zp, zq, P);
    const gLo = shiftFloor(tNum * aLo, -s) - zHi;
    const gHi = shiftCeil(tNum * aHi, -s) - zLo;
    if (gLo >= 0n) return { ok: true, method: 'INTERVAL', bits: P, escalations };
    if (gHi < 0n) return { ok: false, method: 'INTERVAL', bits: P, escalations };
  }
  return { ok: null, method: 'BUDGET_EXHAUSTED', bits: budget.maxBits, escalations: escalations - 1 };
}

function lastSide(n: bigint, m: bigint, e: number, budget: SpanBudget): SpanSideResult {
  const D = 2n * n - 1n;
  // u(1-v^2)/v <= A(n) <= u/((1-u^2)v) with u = 1/D, v = 1/(2^54-1).
  const LP = (TWO54M1 - 1n) * (1n << 54n);
  const LQ = TWO54M1 * D;
  if (cmpDyadicRational(m, e, LP, LQ) <= 0) return { ok: true, method: 'RATIONAL_LE_L', bits: 0, escalations: 0 };
  const RP = TWO54M1 * D;
  const RQ = 4n * n * (n - 1n);
  if (cmpDyadicRational(m, e, RP, RQ) > 0) return { ok: false, method: 'RATIONAL_GT_R', bits: 0, escalations: 0 };
  let escalations = 0;
  for (let P = budget.startBits; P <= budget.maxBits; P *= 2, escalations += 1) {
    const [uLo, uHi] = atanhBounds(1n, D, P);
    const [vLo, vHi] = atanhV(P);
    const avLo = shiftFloor(m * vLo, e);
    const avHi = shiftCeil(m * vHi, e);
    const hLo = uLo - avHi;
    const hHi = uHi - avLo;
    if (hLo >= 0n) return { ok: true, method: 'INTERVAL', bits: P, escalations };
    if (hHi < 0n) return { ok: false, method: 'INTERVAL', bits: P, escalations };
  }
  return { ok: null, method: 'BUDGET_EXHAUSTED', bits: budget.maxBits, escalations: escalations - 1 };
}

/** Core certification for n >= 2 and a finite positive alpha. */
function certifyN(n: bigint, alpha: number, budget: SpanBudget): SpanCertificate {
  const { m, e } = decodeBinary64(alpha);
  const first = firstSide(n, m, e, budget);
  const last = lastSide(n, m, e, budget);
  let verdict: SpanVerdict;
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

/**
 * Certified classifier with the same domain/ordering as the production span
 * rule. Weight endpoints must be positive safe integers (schema `gram()`
 * already enforces this; the check here is defence in depth so an illegal
 * domain can never enter the certification pipeline). n <= 1 is the degenerate
 * accept (band range errors are reported by their own field checks);
 * out-of-domain or non-positive-finite alpha is a defensive reject handled by
 * the field validators.
 */
export function certifySpan(
  minG: number,
  maxG: number,
  alpha: number,
  budget: SpanBudget = SPAN_BUDGET
): SpanCertificate {
  if (
    !Number.isSafeInteger(minG) ||
    !Number.isSafeInteger(maxG) ||
    minG < 1 ||
    maxG < 1
  ) {
    return { verdict: 'REJECT', reason: 'OUT_OF_DOMAIN', n: 'NaN', first: null, last: null };
  }
  const n = BigInt(maxG) - BigInt(minG) + 1n;
  if (n <= 1n) return { verdict: 'ACCEPT', reason: 'DEGENERATE_N', n: n.toString(), first: null, last: null };
  if (typeof alpha !== 'number' || !(alpha > 0) || !Number.isFinite(alpha)) {
    return { verdict: 'REJECT', reason: 'ALPHA_NOT_POSITIVE_FINITE', n: n.toString(), first: null, last: null };
  }
  return certifyN(n, alpha, budget);
}

/**
 * Stable external diagnostic for a non-accepted certificate:
 * FIRST_BELOW / LAST_BELOW / BUDGET_EXHAUSTED (plus defensive identifiers that
 * are unreachable through schema-valid configuration). Returns null for an
 * accepted certificate.
 */
export function spanRejectionReason(cert: SpanCertificate): string | null {
  if (cert.verdict === 'ACCEPT') return null;
  if (cert.verdict === 'UNRESOLVED') return 'BUDGET_EXHAUSTED';
  if (cert.reason === 'BOTH_BELOW') return 'FIRST_BELOW+LAST_BELOW';
  return cert.reason;
}
