// B-D05 master Node/V8 experiment runner (ISS-008).
// Reuses existing oracle-points.json and probe-out.json (does NOT rerun them).
// Imports production xoshiro.ts and B-D01 proto-span.ts read-only.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertValidWords,
  deriveStreamWords,
  next32,
  nextU53,
  u53FromTwoNext32,
} from '../../../../../../packages/game-core/src/random/xoshiro.ts';
import { certifyN, certifySpan } from '../../B-D01/evidence/proto-span.ts';
import {
  EPS_2_53,
  POW2_53,
  U_MAX,
  bitsOf,
  fromBits,
  hexBits,
  nextDown,
  nextUp,
  sampleIndexAlpha1ExactBigInt,
  sampleIndexClamped,
  sampleIndexOptionC,
  sampleIndexRaw,
  sampleWeightTrace,
  stepUlp,
  u53FromIndex,
  ulpDiff,
} from './proto-sampler.ts';
import {
  constructStateForTwoOutputs,
  constructStateForU53Index,
  exhaustiveFirstDrawCheck,
  extractTransitionColumnsFromProduction,
  invertMix32,
  invertScrambler,
  outputScrambler,
  verifyFullPeriodFromProduction,
} from './xoshiro-construct.ts';
import {
  runCrossRuntimeSuite,
  type CrossRuntimeRngVector,
  type CrossRuntimeSampleVector,
  type CrossRuntimeVectorPack,
} from './cross-runtime-runner.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '../../../../../..');

// ---------------- 0. Read reused historical evidence (read-only) ----------------
function readJsonAutoEncoding(path: string): any {
  const buf = readFileSync(path);
  const text =
    buf.length >= 2 && ((buf[0] === 0xff && buf[1] === 0xfe) || (buf[0] === 0xfe && buf[1] === 0xff))
      ? buf.toString('utf16le').replace(/^\uFEFF/, '')
      : buf.toString('utf8').replace(/^\uFEFF/, '');
  return JSON.parse(text);
}

const probeData = readJsonAutoEncoding(resolve(REPO_ROOT, 'reports/design/BE-002-B/EVIDENCE/04-probe/probe-out.json'));
const oracleData = readJsonAutoEncoding(resolve(REPO_ROOT, 'reports/design/BE-002-B/EVIDENCE/03-oracle/oracle-points.json'));

const reusedProbes = Object.fromEntries(
  probeData.results
    .filter((r: any) => ['P021', 'P022', 'P023', 'P024', 'P025', 'P026', 'P027', 'P028', 'P029', 'P030', 'P031', 'P032', 'P033', 'P034', 'P035', 'P036', 'P037'].includes(r.id))
    .map((r: any) => [r.id, r]),
);

// ---------------- 1. Topic 1: U53 lattice construction (production functions) ----------------
const u53BoundaryCases = [
  { id: 'U01_zero_min_words', first: 0x00000000, second: 0x00000000, expectedJ: 0n, note: 'zero lower edge' },
  { id: 'U02_zero_max_discarded', first: 0x0000001f, second: 0x0000003f, expectedJ: 0n, note: 'all discarded low bits set, still 0' },
  { id: 'U03_min_nonzero_exact', first: 0x00000000, second: 0x00000040, expectedJ: 1n, note: 'lowest kept bit of second (bit 6 = 0x40)' },
  { id: 'U04_min_nonzero_max_discarded', first: 0x0000001f, second: 0x0000007f, expectedJ: 1n, note: 'j=1 with all discarded bits set' },
  { id: 'U05_second_discard_edge', first: 0x00000000, second: 0x0000003f, expectedJ: 0n, note: 'second bit 5..0 ignored' },
  { id: 'U06_first_discard_edge', first: 0x0000001f, second: 0x00000000, expectedJ: 0n, note: 'first bit 4..0 ignored' },
  { id: 'U07_first_lowest_kept', first: 0x00000020, second: 0x00000000, expectedJ: 1n << 26n, note: 'lowest kept bit of first (bit 5 = 0x20) -> j=2^26' },
  { id: 'U08_hilo_carry_below', first: 0x00000000, second: 0xffffffff, expectedJ: (1n << 26n) - 1n, note: 'hi=0, lo=2^26-1 (immediately below hi/lo carry)' },
  { id: 'U09_hilo_carry_at', first: 0x00000020, second: 0x00000000, expectedJ: 1n << 26n, note: 'hi=1, lo=0 (immediately at hi/lo carry)' },
  { id: 'U10_half', first: 0x80000000, second: 0x00000000, expectedJ: 1n << 52n, note: 'exact 0.5' },
  { id: 'U11_high_carry_below', first: 0xffffffdf, second: 0xffffffff, expectedJ: (1n << 53n) - (1n << 26n) - 1n, note: 'hi=2^27-2, lo=2^26-1' },
  { id: 'U12_high_carry_at', first: 0xffffffe0, second: 0x00000000, expectedJ: (1n << 53n) - (1n << 26n), note: 'hi=2^27-1, lo=0' },
  { id: 'U13_umax_minus_2', first: 0xffffffe0, second: 0xffffff40, expectedJ: (1n << 53n) - 3n, note: '1 - 3*2^-53' },
  { id: 'U14_umax_minus_1_min', first: 0xffffffe0, second: 0xffffff80, expectedJ: (1n << 53n) - 2n, note: '1 - 2*2^-53 (min words)' },
  { id: 'U15_umax_minus_1_max', first: 0xffffffff, second: 0xffffffbf, expectedJ: (1n << 53n) - 2n, note: '1 - 2*2^-53 (max words)' },
  { id: 'U16_umax_min_words', first: 0xffffffe0, second: 0xffffffc0, expectedJ: (1n << 53n) - 1n, note: 'uMax = 1 - 2^-53 (min words)' },
  { id: 'U17_umax_max_words', first: 0xffffffff, second: 0xffffffff, expectedJ: (1n << 53n) - 1n, note: 'uMax = 1 - 2^-53 (max words)' },
];

const topic1U53 = u53BoundaryCases.map((c) => {
  const u = u53FromTwoNext32(c.first, c.second);
  const exactExpectedU = u53FromIndex(c.expectedJ);
  const scaledBack = u * POW2_53;
  return {
    id: c.id,
    firstHex: '0x' + c.first.toString(16).padStart(8, '0'),
    secondHex: '0x' + c.second.toString(16).padStart(8, '0'),
    hi: (c.first >>> 0) >>> 5,
    lo: (c.second >>> 0) >>> 6,
    expectedJ: c.expectedJ.toString(),
    u,
    uBits: hexBits(u),
    exactMatch: Object.is(u, exactExpectedU),
    isStrictlyLessThanOne: u < 1,
    isNonNegative: u >= 0,
    scaledBackIsExactJ: BigInt(scaledBack) === c.expectedJ,
    note: c.note,
  };
});

// Verify nextU53 consumes exactly two next32 calls
const nextU53ConsumptionChecks = [
  { rootSeed: 0, streamName: 'individual' },
  { rootSeed: 12345, streamName: 'capture' },
  { rootSeed: 0xffffffff, streamName: 'wait' },
].map(({ rootSeed, streamName }) => {
  const w0 = deriveStreamWords(rootSeed, streamName);
  assertValidWords(w0, streamName);
  const s1 = next32(w0);
  const s2 = next32(s1.state);
  const direct = nextU53(w0);
  return {
    rootSeed,
    streamName,
    initialWords: w0,
    next32First: s1.value,
    next32Second: s2.value,
    manualU: u53FromTwoNext32(s1.value, s2.value),
    nextU53U: direct.u,
    uMatches: Object.is(u53FromTwoNext32(s1.value, s2.value), direct.u),
    stateMatchesTwoSteps: JSON.stringify(s2.state) === JSON.stringify(direct.state),
  };
});

// ---------------- 2. Topic 2: Theoretical lattice & safe integer range ----------------
const topic2Cases = [
  { id: 'T2_n1_a1', a: 1, b: 1, alpha: 9e15, uJ: 0n },
  { id: 'T2_n1_umax', a: 1, b: 1, alpha: 9e15, uJ: (1n << 53n) - 1n },
  { id: 'T2_n1_maxsafe', a: Number.MAX_SAFE_INTEGER, b: Number.MAX_SAFE_INTEGER, alpha: 1, uJ: (1n << 53n) - 1n },
  { id: 'T2_n2_zero', a: 100, b: 101, alpha: 6243314768165358, uJ: 0n },
  { id: 'T2_n2_umax_ok', a: 100, b: 101, alpha: 6243314768165358, uJ: (1n << 53n) - 1n },
  { id: 'T2_n2_umax_rej', a: 100, b: 101, alpha: 6243314768165359, uJ: (1n << 53n) - 1n },
  { id: 'T2_n11_zero_tiny_alpha', a: 161, b: 171, alpha: 1e-300, uJ: 0n },
  { id: 'T2_n11_minU_tiny_alpha', a: 161, b: 171, alpha: 1e-300, uJ: 1n },
  { id: 'T2_n11_umax_ok', a: 161, b: 171, alpha: 858477780502744.8, uJ: (1n << 53n) - 1n },
  { id: 'T2_n100_umax_ok', a: 500, b: 599, alpha: 90525377609554.84, uJ: (1n << 53n) - 1n },
  { id: 'T2_n1000_umax_ok', a: 1000, b: 1999, alpha: 9011705859021.715, uJ: (1n << 53n) - 1n },
  { id: 'T2_n_r2n05_safeN_zero', a: 161, b: 161 + 9007199254740736 - 1, alpha: 1, uJ: 0n },
  { id: 'T2_n_r2n05_safeN_umax', a: 161, b: 161 + 9007199254740736 - 1, alpha: 1, uJ: (1n << 53n) - 1n },
  { id: 'T2_n_maxsafe_zero', a: 1, b: Number.MAX_SAFE_INTEGER, alpha: 1, uJ: 0n },
  { id: 'T2_n_maxsafe_j1', a: 1, b: Number.MAX_SAFE_INTEGER, alpha: 1, uJ: 1n },
  { id: 'T2_n_maxsafe_j2p52', a: 1, b: Number.MAX_SAFE_INTEGER, alpha: 1, uJ: 1n << 52n },
  { id: 'T2_n_maxsafe_umax', a: 1, b: Number.MAX_SAFE_INTEGER, alpha: 1, uJ: (1n << 53n) - 1n },
  { id: 'T2_n_maxsafe_nextUp1', a: 1, b: Number.MAX_SAFE_INTEGER, alpha: nextUp(1), uJ: (1n << 53n) - 1n },
  { id: 'T2_n_maxsafe_nextDown1', a: 1, b: Number.MAX_SAFE_INTEGER, alpha: nextDown(1), uJ: (1n << 53n) - 1n },
  { id: 'T2_high_a_b_maxsafe_small_alpha', a: Number.MAX_SAFE_INTEGER - 10, b: Number.MAX_SAFE_INTEGER, alpha: 0.3, uJ: (1n << 53n) - 1n },
].map((c) => {
  const u = u53FromIndex(c.uJ);
  const trace = sampleWeightTrace(c.a, c.b, c.alpha, u);
  const cert = certifySpan(c.a, c.b, c.alpha);
  return {
    id: c.id,
    uJ: c.uJ.toString(),
    bd01Verdict: cert.verdict,
    bd01Reason: cert.reason,
    ...trace,
  };
});

// ---------------- 3. Topic 3.1: ISS-008 counterexample & neighborhood ----------------
const iss008Cases = [
  { id: 'ISS008_n11_r2n05_accept', a: 161, b: 171, alpha: 858477780502743, note: 'R2-N05 accepted' },
  { id: 'ISS008_n11_exact_max_accept', a: 161, b: 171, alpha: 858477780502744.8, note: 'B-D01 max accepted binary64' },
  { id: 'ISS008_n11_exact_min_reject', a: 161, b: 171, alpha: 858477780502744.9, note: 'B-D01 min rejected binary64 (current double false-accept)' },
  { id: 'ISS008_n11_counterexample', a: 161, b: 171, alpha: 858477780502745, note: 'ISS-008 canonical counterexample (R2-N05 L458)' },
  { id: 'ISS008_n11_v8_last_top', a: 161, b: 171, alpha: 858477780502745.6, note: 'V8 last binary64 alpha reaching idx 10 (P030)' },
  { id: 'ISS008_n11_v8_first_drop', a: 161, b: 171, alpha: 858477780502745.8, note: 'V8 first binary64 alpha dropping to idx 9 (P030)' },
  { id: 'ISS007_n2_counterexample', a: 1, b: 2, alpha: 6243314768165359, note: 'ISS-007 counterexample (n=2): B-D01 REJECT, V8 reaches idx 1' },
  { id: 'ISS007_n2_next_drop', a: 1, b: 2, alpha: 6243314768165360, note: 'n=2 next binary64: V8 drops to idx 0' },
].map((c) => {
  const cert = certifySpan(c.a, c.b, c.alpha);
  const trace = sampleWeightTrace(c.a, c.b, c.alpha, U_MAX);
  return {
    id: c.id,
    note: c.note,
    bd01Verdict: cert.verdict,
    bd01Reason: cert.reason,
    bd01FirstOk: cert.first?.ok ?? null,
    bd01LastOk: cert.last?.ok ?? null,
    ...trace,
  };
});

// ---------------- 4. Topic 3.2: Small-alpha clamp dependency scan ----------------
// Exact binary64 bisection on V8: find largest binary64 alpha where Math.pow(u, alpha) === 1
function bisectPowEqOne(u: number): {
  u: number;
  uBits: string;
  largestAlphaPowEqOne: number;
  largestAlphaPowEqOneBits: string;
  smallestAlphaPowLtOne: number;
  smallestAlphaPowLtOneBits: string;
  ulpFromHalf: string;
  neighborhood: Array<{
    ulpOffsetFromHalf: number;
    alpha: number;
    alphaBits: string;
    powVal: number;
    powBits: string;
    powIsOne: boolean;
  }>;
} {
  let lo = bitsOf(1e-12);
  let hi = bitsOf(1.0);
  if (Math.pow(u, fromBits(lo)) !== 1 || Math.pow(u, fromBits(hi)) === 1) {
    throw new Error(`Bisection preconditions failed for u=${u}`);
  }
  while (hi - lo > 1n) {
    const mid = (lo + hi) / 2n;
    if (Math.pow(u, fromBits(mid)) === 1) lo = mid;
    else hi = mid;
  }
  const largest = fromBits(lo);
  const smallest = fromBits(hi);
  const neighborhood = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((offset) => {
    const al = stepUlp(0.5, offset);
    const pv = Math.pow(u, al);
    return {
      ulpOffsetFromHalf: offset,
      alpha: al,
      alphaBits: hexBits(al),
      powVal: pv,
      powBits: hexBits(pv),
      powIsOne: pv === 1,
    };
  });
  return {
    u,
    uBits: hexBits(u),
    largestAlphaPowEqOne: largest,
    largestAlphaPowEqOneBits: hexBits(largest),
    smallestAlphaPowLtOne: smallest,
    smallestAlphaPowLtOneBits: hexBits(smallest),
    ulpFromHalf: ulpDiff(largest, 0.5).toString(),
    neighborhood,
  };
}

const powOneBisections = [0, 1, 2, 3].map((k) => {
  const j = (1n << 53n) - 1n - BigInt(k);
  const u = u53FromIndex(j);
  return {
    offsetFromUmax: k,
    j: j.toString(),
    ...bisectPowEqOne(u),
  };
});

// Explicit scan table over required alphas x ns x nearby lattice points
const smallAlphaList: Array<{ label: string; alpha: number }> = [
  { label: '0.01', alpha: 0.01 },
  { label: '0.1', alpha: 0.1 },
  { label: '0.3', alpha: 0.3 },
  { label: '0.49', alpha: 0.49 },
  { label: 'nextDown(nextDown(0.5))', alpha: stepUlp(0.5, -2) },
  { label: 'nextDown(0.5)', alpha: nextDown(0.5) },
  { label: '0.5', alpha: 0.5 },
  { label: 'nextUp(0.5)', alpha: nextUp(0.5) },
  { label: 'nextUp(nextUp(0.5))', alpha: stepUlp(0.5, 2) },
];

const smallAlphaNs = [2, 11, 100, 1000];
const smallAlphaUOffsets = [0, 1, 2, 3]; // uMax - k * 2^-53

const smallAlphaGrid: any[] = [];
for (const n of smallAlphaNs) {
  for (const { label, alpha } of smallAlphaList) {
    const cert = certifyN(BigInt(n), alpha);
    for (const k of smallAlphaUOffsets) {
      const j = (1n << 53n) - 1n - BigInt(k);
      const u = u53FromIndex(j);
      const trace = sampleWeightTrace(1, n, alpha, u);
      smallAlphaGrid.push({
        n,
        alphaLabel: label,
        uOffsetFromUmax: k,
        uJ: j.toString(),
        bd01Verdict: cert.verdict,
        bd01Reason: cert.reason,
        ...trace,
      });
    }
  }
}

// Check for each (n, alpha) in smallAlphaList whether n-1 is STILL reachable at uMax - 2^-53 or only via clamp!
const smallAlphaSummary = smallAlphaNs.flatMap((n) =>
  smallAlphaList.map(({ label, alpha }) => {
    const cert = certifyN(BigInt(n), alpha);
    // Find largest j where rawIndex === n - 1 (without clamp), scanning down from uMax
    let rawHitOffset: number | null = null;
    for (let k = 0; k <= 256; k++) {
      const j = (1n << 53n) - 1n - BigInt(k);
      const u = u53FromIndex(j);
      const raw = sampleIndexRaw(n, alpha, u);
      if (raw === n - 1) {
        rawHitOffset = k;
        break;
      }
    }
    const atUmax = sampleWeightTrace(1, n, alpha, U_MAX);
    return {
      n,
      alphaLabel: label,
      alpha,
      alphaBits: hexBits(alpha),
      bd01Verdict: cert.verdict,
      bd01Reason: cert.reason,
      powAtUmaxIsOne: atUmax.powIsOne,
      rawIndexAtUmax: atUmax.rawIndex,
      clampedIndexAtUmax: atUmax.clampedIndex,
      clampTriggeredAtUmax: atUmax.clampTriggered,
      firstUnclampedLastBucketOffsetFromUmax: rawHitOffset,
      unclampedLastBucketExistsInTop256: rawHitOffset !== null,
    };
  }),
);

// ---------------- 5. Topic 3.3: Intermediate bucket boundaries & bucket-skipping check ----------------
// Representative (n, alpha) spanning alpha < 1, alpha = 1, alpha > 1, including B-D01 boundary cases.
interface MidBucketSpec {
  id: string;
  n: number;
  alpha: number;
  buckets: number[]; // boundary i between bucket i-1 and bucket i (U* = (i/n)^(1/alpha))
  note: string;
}

const midBucketSpecs: MidBucketSpec[] = [
  { id: 'MID_n11_a0.1', n: 11, alpha: 0.1, buckets: [1, 2, 5, 9, 10], note: 'small alpha passing B-D01 (B*(11)~0.06527)' },
  { id: 'MID_n11_a0.3', n: 11, alpha: 0.3, buckets: [1, 5, 10], note: 'moderate alpha < 1' },
  { id: 'MID_n11_a0.5', n: 11, alpha: 0.5, buckets: [1, 5, 10], note: 'sqrt curve alpha=0.5' },
  { id: 'MID_n11_a1', n: 11, alpha: 1, buckets: [1, 5, 10], note: 'uniform alpha=1' },
  { id: 'MID_n11_a2', n: 11, alpha: 2, buckets: [1, 5, 10], note: 'moderate alpha > 1' },
  { id: 'MID_n11_aBmin', n: 11, alpha: 0.06527229469126977, buckets: [1, 2, 5, 10], note: 'B-D01 min accepted alpha for n=11' },
  { id: 'MID_n11_aAmax', n: 11, alpha: 858477780502744.8, buckets: [1, 5, 8, 9, 10], note: 'B-D01 max accepted alpha for n=11' },
  { id: 'MID_n100_aBmin', n: 100, alpha: 0.12535577716556084, buckets: [1, 2, 50, 99], note: 'B-D01 min accepted alpha for n=100' },
  { id: 'MID_n100_aAmax', n: 100, alpha: 90525377609554.84, buckets: [1, 50, 97, 98, 99], note: 'B-D01 max accepted alpha for n=100' },
  { id: 'MID_n1000_aAmax', n: 1000, alpha: 9011705859021.715, buckets: [1, 500, 997, 998, 999], note: 'B-D01 max accepted alpha for n=1000' },
  { id: 'MID_n3p51_a1', n: 3 * 2 ** 51, alpha: 1, buckets: [1, 2 ** 51, 2 ** 52, 2 ** 52 + 1, 3 * 2 ** 51 - 1], note: 'large n = 3*2^51, alpha=1 (binary64 mul rounding in [2^52,2^53))' },
  { id: 'MID_nMaxSafe_a1', n: Number.MAX_SAFE_INTEGER, alpha: 1, buckets: [1, 2 ** 52 - 1, 2 ** 52, 2 ** 52 + 1, Number.MAX_SAFE_INTEGER - 1], note: 'n = MAX_SAFE_INTEGER, alpha=1' },
];

// Locate approximate j* via binary search on V8 (exact j* will be verified independently in Python!)
function findTransitionJInV8(n: number, alpha: number, bucketBoundary: number): bigint {
  let lo = 0n;
  let hi = (1n << 53n) - 1n;
  while (lo < hi) {
    const mid = (lo + hi) / 2n;
    const idx = sampleIndexClamped(n, alpha, u53FromIndex(mid));
    if (idx < bucketBoundary) lo = mid + 1n;
    else hi = mid;
  }
  return lo;
}

const midBucketProbePoints: any[] = [];
for (const spec of midBucketSpecs) {
  const cert = certifyN(BigInt(spec.n), spec.alpha);
  for (const bIdx of spec.buckets) {
    const jTrans = findTransitionJInV8(spec.n, spec.alpha, bIdx);
    const window: any[] = [];
    let monotone = true;
    let prevIdx = -1;
    for (let d = -3n; d <= 3n; d++) {
      const j = jTrans + d;
      if (j < 0n || j >= 1n << 53n) continue;
      const u = u53FromIndex(j);
      const tr = sampleWeightTrace(1, spec.n, spec.alpha, u);
      if (prevIdx !== -1 && tr.clampedIndex < prevIdx) monotone = false;
      prevIdx = tr.clampedIndex;
      window.push({
        j: j.toString(),
        uBits: tr.uBits,
        powBits: tr.powBits,
        scaledBits: tr.scaledBits,
        rawIndex: tr.rawIndex,
        clampedIndex: tr.clampedIndex,
        clampTriggered: tr.clampTriggered,
      });
    }
    midBucketProbePoints.push({
      specId: spec.id,
      n: spec.n,
      alpha: spec.alpha,
      alphaBits: hexBits(spec.alpha),
      bd01Verdict: cert.verdict,
      boundaryBucket: bIdx,
      v8TransitionJ: jTrans.toString(),
      monotoneInWindow: monotone,
      window,
      note: spec.note,
    });
  }
}

// Tail & head dense lattice scans for B-D01 extreme accepted configs to check if ANY bucket is skipped in V8!
const extremeTailScans = [
  { id: 'TAIL_n11_aAmax', n: 11, alpha: 858477780502744.8, count: 25 },
  { id: 'TAIL_n100_aAmax', n: 100, alpha: 90525377609554.84, count: 25 },
  { id: 'TAIL_n1000_aAmax', n: 1000, alpha: 9011705859021.715, count: 25 },
].map((cfg) => {
  const cert = certifyN(BigInt(cfg.n), cfg.alpha);
  const rows = [];
  const seenBuckets = new Set<number>();
  let monotone = true;
  let prev = -1;
  for (let k = cfg.count - 1; k >= 0; k--) {
    const j = (1n << 53n) - 1n - BigInt(k);
    const u = u53FromIndex(j);
    const tr = sampleWeightTrace(1, cfg.n, cfg.alpha, u);
    if (prev !== -1 && tr.clampedIndex < prev) monotone = false;
    prev = tr.clampedIndex;
    seenBuckets.add(tr.clampedIndex);
    rows.push({
      offsetFromUmax: k,
      j: j.toString(),
      uBits: tr.uBits,
      powBits: tr.powBits,
      rawIndex: tr.rawIndex,
      clampedIndex: tr.clampedIndex,
    });
  }
  const minSeen = Math.min(...seenBuckets);
  const maxSeen = Math.max(...seenBuckets);
  const skippedInSpan: number[] = [];
  for (let b = minSeen; b <= maxSeen; b++) {
    if (!seenBuckets.has(b)) skippedInSpan.push(b);
  }
  return {
    id: cfg.id,
    n: cfg.n,
    alpha: cfg.alpha,
    alphaBits: hexBits(cfg.alpha),
    bd01Verdict: cert.verdict,
    monotone,
    minSeenBucket: minSeen,
    maxSeenBucket: maxSeen,
    skippedBucketsInV8TailScan: skippedInSpan,
    rows,
  };
});

const extremeHeadScans = [
  { id: 'HEAD_n11_aBmin', n: 11, alpha: 0.06527229469126977, count: 25 },
  { id: 'HEAD_n100_aBmin', n: 100, alpha: 0.12535577716556084, count: 25 },
  { id: 'HEAD_n1000_aBmin', n: 1000, alpha: 0.18803366574834127, count: 25 },
].map((cfg) => {
  const cert = certifyN(BigInt(cfg.n), cfg.alpha);
  const rows = [];
  const seenBuckets = new Set<number>();
  let monotone = true;
  let prev = -1;
  for (let jNum = 0; jNum < cfg.count; jNum++) {
    const j = BigInt(jNum);
    const u = u53FromIndex(j);
    const tr = sampleWeightTrace(1, cfg.n, cfg.alpha, u);
    if (prev !== -1 && tr.clampedIndex < prev) monotone = false;
    prev = tr.clampedIndex;
    seenBuckets.add(tr.clampedIndex);
    rows.push({
      j: j.toString(),
      uBits: tr.uBits,
      powBits: tr.powBits,
      rawIndex: tr.rawIndex,
      clampedIndex: tr.clampedIndex,
    });
  }
  const minSeen = Math.min(...seenBuckets);
  const maxSeen = Math.max(...seenBuckets);
  const skippedInSpan: number[] = [];
  for (let b = minSeen; b <= maxSeen; b++) {
    if (!seenBuckets.has(b)) skippedInSpan.push(b);
  }
  return {
    id: cfg.id,
    n: cfg.n,
    alpha: cfg.alpha,
    alphaBits: hexBits(cfg.alpha),
    bd01Verdict: cert.verdict,
    monotone,
    minSeenBucket: minSeen,
    maxSeenBucket: maxSeen,
    skippedBucketsInV8HeadScan: skippedInSpan,
    rows,
  };
});

// ---------------- 5b. Topic 3.4 (R1): S01/S02 bucket skips, Options A/B/C & perf ----------------
function evalPairSkip(
  id: string,
  a: number,
  b: number,
  alpha: number,
  j1: bigint,
  j2: bigint,
  note: string,
) {
  const n = b - a + 1;
  const cert = certifySpan(a, b, alpha);
  const u1 = u53FromIndex(j1);
  const u2 = u53FromIndex(j2);
  const t1 = sampleWeightTrace(a, b, alpha, u1);
  const t2 = sampleWeightTrace(a, b, alpha, u2);
  const optC1 = sampleIndexOptionC(n, alpha, u1);
  const optC2 = sampleIndexOptionC(n, alpha, u2);
  return {
    id,
    note,
    a,
    b,
    n,
    alpha,
    alphaBits: hexBits(alpha),
    bd01Verdict: cert.verdict,
    bd01Reason: cert.reason,
    j1: j1.toString(),
    j2: j2.toString(),
    floatPair: {
      scaled1: t1.scaledVal,
      scaled1Bits: t1.scaledBits,
      raw1: t1.rawIndex,
      clamped1: t1.clampedIndex,
      scaled2: t2.scaledVal,
      scaled2Bits: t2.scaledBits,
      raw2: t2.rawIndex,
      clamped2: t2.clampedIndex,
      clampedJump: t2.clampedIndex - t1.clampedIndex,
      skippedBucketInCurrentNode: t2.clampedIndex - t1.clampedIndex >= 2 ? t1.clampedIndex + 1 : null,
    },
    optionCPair: {
      idx1: optC1,
      idx2: optC2,
      jump: optC2 - optC1,
      skippedBucket: optC2 - optC1 >= 2 ? optC1 + 1 : null,
    },
  };
}

const s01Record = evalPairSkip(
  'S01_alpha1_skip_at_2p52',
  1,
  9007199187631986,
  1,
  4503599660924999n,
  4503599660925000n,
  'Audit S01: alpha=1 deterministic bucket skip at 2^52 exponent boundary (n > 3*2^51)',
);

const s02Record = evalPairSkip(
  'S02_non_alpha1_node22_jump',
  1,
  9007199254740989,
  1.0000000000000002,
  6279819320405417n,
  6279819320405418n,
  'Audit S02: Node 22.16.0 & MSVC libm jump +2 (skip 6279819320405415); Node 24.20.0 gives +1 (cross-V8 divergence)',
);

const s02bNode24Record = evalPairSkip(
  'S02b_non_alpha1_node24_jump',
  1,
  9007199187631986,
  1.0000000000000002,
  4503599660925000n,
  4503599660925001n,
  'Node 24.20.0 B-D01-legal non-alpha=1 local jump +2 across 2^52 boundary',
);

// Option C alpha=1 BigInt performance microbenchmark (2,000,000 iterations per n)
function benchmarkSamplingPaths() {
  const N_ITERS = 2_000_000;
  const benchNs = [11, 1000, 9007199187631986];
  const rows = [];
  for (const n of benchNs) {
    const us = new Float64Array(1024);
    for (let i = 0; i < 1024; i++) {
      us[i] = (4503599660924500 + i) / POW2_53;
    }
    let sink = 0;
    for (let i = 0; i < 50_000; i++) {
      const u = us[i & 1023]!;
      sink += sampleIndexClamped(n, 1, u);
      sink += sampleIndexAlpha1ExactBigInt(n, u);
    }
    const t0 = performance.now();
    for (let i = 0; i < N_ITERS; i++) {
      const u = us[i & 1023]!;
      sink += Math.min(n - 1, Math.floor(n * Math.pow(u, 1)));
    }
    const t1 = performance.now();
    for (let i = 0; i < N_ITERS; i++) {
      const u = us[i & 1023]!;
      sink += Math.min(n - 1, Math.floor(n * u));
    }
    const t2 = performance.now();
    for (let i = 0; i < N_ITERS; i++) {
      const u = us[i & 1023]!;
      sink += sampleIndexAlpha1ExactBigInt(n, u);
    }
    const t3 = performance.now();
    rows.push({
      n,
      iters: N_ITERS,
      powFloatMs: Number((t1 - t0).toFixed(2)),
      powFloatNsPerOp: Number((((t1 - t0) * 1e6) / N_ITERS).toFixed(2)),
      mulFloatMs: Number((t2 - t1).toFixed(2)),
      mulFloatNsPerOp: Number((((t2 - t1) * 1e6) / N_ITERS).toFixed(2)),
      bigintAlpha1Ms: Number((t3 - t2).toFixed(2)),
      bigintAlpha1NsPerOp: Number((((t3 - t2) * 1e6) / N_ITERS).toFixed(2)),
      estMsPer50kDrawsBigInt: Number(((((t3 - t2) * 1e6) / N_ITERS) * 50_000 / 1e6).toFixed(2)),
      sinkNonZero: sink > 0,
    });
  }
  return rows;
}

const perfBenchRows = benchmarkSamplingPaths();

// ---------------- 6. Topic 4: xoshiro128** reachability & algebraic proofs ----------------
// 6.1 Bijection spot verification for outputScrambler & mix32
const scramblerSpotInputs = [0, 1, 2, 5, 9, 0x7fffffff, 0x80000000, 0xffffffe0, 0xffffffff, 0x12345678, 0xdeadbeef];
const scramblerBijectionChecks = scramblerSpotInputs.map((x) => {
  const fx = outputScrambler(x);
  const invFx = invertScrambler(fx);
  const fInvX = outputScrambler(invertScrambler(x));
  return { x, fx, roundTripForward: invFx === (x >>> 0), roundTripInverse: fInvX === (x >>> 0) };
});

// 6.2 State constructions verified with ACTUAL production next32 / nextU53 / assertValidWords
const targetU53Constructions = [
  { id: 'X01_u_zero_min', j: 0n, low1: 0, low2: 0, s0: 0, s3: 1, note: 'U = 0 with r1=0, r2=0 (non-zero via s3=1)' },
  { id: 'X02_u_zero_max_noise', j: 0n, low1: 31, low2: 63, s0: 0x12345678, s3: 0x9abcdef0, note: 'U = 0 with max discarded low bits' },
  { id: 'X03_u_min_nonzero', j: 1n, low1: 0, low2: 0, s0: 0, s3: 1, note: 'U = 2^-53' },
  { id: 'X04_u_half', j: 1n << 52n, low1: 17, low2: 42, s0: 0xfeedface, s3: 0x0badc0de, note: 'U = 0.5' },
  { id: 'X05_u_umax_minus_1', j: (1n << 53n) - 2n, low1: 0, low2: 0, s0: 0, s3: 1, note: 'U = 1 - 2*2^-53' },
  { id: 'X06_u_umax_min_words', j: (1n << 53n) - 1n, low1: 0, low2: 0, s0: 0, s3: 1, note: 'U = uMax via (0xffffffe0, 0xffffffc0)' },
  { id: 'X07_u_umax_max_words', j: (1n << 53n) - 1n, low1: 31, low2: 63, s0: 0, s3: 1, note: 'U = uMax via (0xffffffff, 0xffffffff)' },
  { id: 'X08_u_arbitrary_mid', j: 3141592653589793n, low1: 13, low2: 29, s0: 0x13579bdf, s3: 0x2468ace0, note: 'Arbitrary interior U53 lattice point' },
].map((c) => {
  const { state, r1, r2, expectedU } = constructStateForU53Index(c.j, c.low1, c.low2, c.s0, c.s3);
  assertValidWords(state, c.id);
  const step1 = next32(state);
  const step2 = next32(step1.state);
  const prodU53 = nextU53(state);
  return {
    id: c.id,
    j: c.j.toString(),
    note: c.note,
    constructedState: state,
    targetR1Hex: '0x' + r1.toString(16).padStart(8, '0'),
    targetR2Hex: '0x' + r2.toString(16).padStart(8, '0'),
    prodNext32FirstHex: '0x' + step1.value.toString(16).padStart(8, '0'),
    prodNext32SecondHex: '0x' + step2.value.toString(16).padStart(8, '0'),
    r1Match: step1.value === r1,
    r2Match: step2.value === r2,
    expectedU,
    prodNextU53: prodU53.u,
    uBits: hexBits(prodU53.u),
    uExactMatch: Object.is(prodU53.u, expectedU),
    stateAfterTwoStepsMatches: JSON.stringify(step2.state) === JSON.stringify(prodU53.state),
  };
});

// Verify two-output construction directly for (0,0) and (0xffffffff, 0xffffffff)
const twoOutputDirectChecks = [
  { r1: 0, r2: 0 },
  { r1: 0xffffffff, r2: 0xffffffff },
  { r1: 0xffffffe0, r2: 0xffffffc0 },
].map(({ r1, r2 }) => {
  const st = constructStateForTwoOutputs(r1, r2);
  const a = next32(st);
  const b = next32(a.state);
  return { r1, r2, state: st, gotR1: a.value, gotR2: b.value, exactMatch: a.value === r1 && b.value === r2 };
});

// 6.3 Exhaustive first-draw check over ALL 2^32 z0 values (= all rootSeeds x all streamNames)
const firstDrawZero = exhaustiveFirstDrawCheck('U_ZERO', 0n, 'individual');
const firstDrawMinNonZero = exhaustiveFirstDrawCheck('U_2M53', 1n, 'individual');
const firstDrawUmax = exhaustiveFirstDrawCheck('U_MAX', (1n << 53n) - 1n, 'individual');

// 6.4 Full-period 2^128 - 1 and step-2 full-period proof directly from production next32
const periodProof = verifyFullPeriodFromProduction();
const transitionColsHex = extractTransitionColumnsFromProduction().map((c) => '0x' + c.toString(16).padStart(32, '0'));

// ---------------- 7. Topic 5: Cross-runtime deterministic vector pack & Node/V8 baseline run ----------------
const rngVectors: CrossRuntimeRngVector[] = [
  { id: 'CR_RNG_01_individual_10', kind: 'derive_and_draw', rootSeed: 12345, streamName: 'individual', steps: 10 },
  { id: 'CR_RNG_02_capture_100', kind: 'derive_and_draw', rootSeed: 0, streamName: 'capture', steps: 100 },
  { id: 'CR_RNG_03_env_10', kind: 'derive_and_draw', rootSeed: 0xffffffff, streamName: '["environment","v1","region.pond"]', steps: 10 },
  { id: 'CR_RNG_04_constructed_zero', kind: 'constructed_state', initialWords: targetU53Constructions[0]!.constructedState, steps: 1 },
  { id: 'CR_RNG_05_constructed_umax_min', kind: 'constructed_state', initialWords: targetU53Constructions[5]!.constructedState, steps: 1 },
  { id: 'CR_RNG_06_constructed_umax_max', kind: 'constructed_state', initialWords: targetU53Constructions[6]!.constructedState, steps: 1 },
];

const sampleVectors: CrossRuntimeSampleVector[] = [];
let svId = 0;
function pushSV(category: string, a: number, b: number, alpha: number, uJ: bigint, note: string) {
  svId++;
  const u = u53FromIndex(uJ);
  sampleVectors.push({
    id: `CR_SMP_${String(svId).padStart(3, '0')}`,
    category,
    a,
    b,
    n: b - a + 1,
    alpha,
    alphaBits: hexBits(alpha),
    uBits: hexBits(u),
    uJ: uJ.toString(),
    note,
  });
}

// Endpoint & ISS-007 / ISS-008 vectors
pushSV('endpoint', 161, 171, 1, 0n, 'U=0 -> a');
pushSV('endpoint', 161, 171, 1e-300, 0n, 'U=0 tiny alpha -> a');
pushSV('endpoint', 161, 171, 1, (1n << 53n) - 1n, 'uniform uMax -> b');
pushSV('iss008', 161, 171, 858477780502744.8, (1n << 53n) - 1n, 'n=11 B-D01 max accept @ uMax');
pushSV('iss008', 161, 171, 858477780502744.9, (1n << 53n) - 1n, 'n=11 B-D01 min reject @ uMax');
pushSV('iss008', 161, 171, 858477780502745, (1n << 53n) - 1n, 'ISS-008 canonical counterexample @ uMax');
pushSV('iss008', 161, 171, 858477780502745.6, (1n << 53n) - 1n, 'n=11 V8 last top reach @ uMax');
pushSV('iss008', 161, 171, 858477780502745.8, (1n << 53n) - 1n, 'n=11 V8 first drop to 9 @ uMax');
pushSV('iss007', 1, 2, 6243314768165358, (1n << 53n) - 1n, 'n=2 B-D01 max accept @ uMax');
pushSV('iss007', 1, 2, 6243314768165359, (1n << 53n) - 1n, 'ISS-007 counterexample @ uMax');
pushSV('iss007', 1, 2, 6243314768165360, (1n << 53n) - 1n, 'n=2 V8 first drop @ uMax');
pushSV('cross_libm_diff', 1, 100, 90525377609555.42, (1n << 53n) - 1n, 'n=100 V8 last top reach (differs from MSVC libm .44)');
pushSV('cross_libm_diff', 1, 100, 90525377609555.44, (1n << 53n) - 1n, 'n=100 MSVC libm last top reach (V8 gives 98, libm gives 99)');
pushSV('cross_libm_diff', 1, 1000, 9011705859022.223, (1n << 53n) - 1n, 'n=1000 V8/libm last top reach');

// Small-alpha clamp vectors around 0.5
for (const al of [0.01, 0.1, 0.3, 0.49, nextDown(0.5), 0.5, nextUp(0.5)]) {
  pushSV('small_alpha_clamp', 1, 11, al, (1n << 53n) - 1n, `n=11 alpha=${al} @ uMax`);
  pushSV('small_alpha_clamp', 1, 11, al, (1n << 53n) - 2n, `n=11 alpha=${al} @ uMax-2^-53`);
}

// First-bucket threshold vectors (B*(n))
pushSV('first_bucket_B', 1, 2, 0.01886792452830189, 1n, 'n=2 B-D01 min accept @ U=2^-53');
pushSV('first_bucket_B', 1, 11, 0.06527229469126977, 1n, 'n=11 B-D01 min accept @ U=2^-53');
pushSV('first_bucket_B', 1, 100, 0.12535577716556084, 1n, 'n=100 B-D01 min accept @ U=2^-53');
pushSV('first_bucket_B', 1, 1000, 0.18803366574834127, 1n, 'n=1000 B-D01 min accept @ U=2^-53');

// Intermediate-bucket boundary vectors (take central transition +/- 1 from key specs)
for (const mp of midBucketProbePoints) {
  if (
    (mp.specId === 'MID_n11_a0.3' && mp.boundaryBucket === 5) ||
    (mp.specId === 'MID_n11_a2' && mp.boundaryBucket === 5) ||
    (mp.specId === 'MID_n11_aAmax' && (mp.boundaryBucket === 9 || mp.boundaryBucket === 10)) ||
    (mp.specId === 'MID_n100_aAmax' && mp.boundaryBucket === 98) ||
    (mp.specId === 'MID_nMaxSafe_a1' && mp.boundaryBucket === 2 ** 52)
  ) {
    const jt = BigInt(mp.v8TransitionJ);
    if (jt > 0n) pushSV('mid_bucket', 1, mp.n, mp.alpha, jt - 1n, `${mp.specId} b=${mp.boundaryBucket} j*-1`);
    pushSV('mid_bucket', 1, mp.n, mp.alpha, jt, `${mp.specId} b=${mp.boundaryBucket} j*`);
  }
}

// Large-n & high-a safe-integer vectors
pushSV('safe_int', Number.MAX_SAFE_INTEGER - 10, Number.MAX_SAFE_INTEGER, 0.3, (1n << 53n) - 1n, 'high-a clamp keeps weight<=MAX_SAFE_INTEGER');
pushSV('safe_int', 1, Number.MAX_SAFE_INTEGER, 1, (1n << 53n) - 1n, 'n=MAX_SAFE_INTEGER alpha=1 @ uMax');

// Audit R1 bucket-skip golden vectors: S01, S02, and Node 24 non-alpha=1 jump (S02b)
pushSV('bucket_skip_s01', 1, 9007199187631986, 1, 4503599660924999n, 'S01 j1: alpha=1 exact=4503599627370495, float=4503599627370495');
pushSV('bucket_skip_s01', 1, 9007199187631986, 1, 4503599660925000n, 'S01 j2: alpha=1 exact=4503599627370496, float=4503599627370497 (skips 2^52)');
pushSV('bucket_skip_s02', 1, 9007199254740989, 1.0000000000000002, 6279819320405417n, 'S02 j1: exact=6279819320405414');
pushSV('bucket_skip_s02', 1, 9007199254740989, 1.0000000000000002, 6279819320405418n, 'S02 j2: exact=6279819320405415, Node22/MSVC=6279819320405416, Node24=6279819320405415');
pushSV('bucket_skip_s02b', 1, 9007199187631986, 1.0000000000000002, 4503599660925000n, 'S02b j1: Node 24 legal non-alpha=1 pre-jump across 2^52');
pushSV('bucket_skip_s02b', 1, 9007199187631986, 1.0000000000000002, 4503599660925001n, 'S02b j2: Node 24 legal non-alpha=1 jumps +2 across 2^52');

const vectorPack: CrossRuntimeVectorPack = {
  schema: 'b-d05-cross-runtime-v1',
  generatedBy: `Node ${process.version} / V8 ${process.versions.v8}`,
  rngVectors,
  sampleVectors,
};

const crossRuntimeV8Out = runCrossRuntimeSuite(
  vectorPack,
  `Node ${process.version} / V8 ${process.versions.v8} / ${process.platform}-${process.arch}`,
);

const output = {
  meta: {
    task: 'B-D05',
    issue: 'ISS-008',
    nodeVersion: process.version,
    v8Version: process.versions.v8,
    platform: `${process.platform}-${process.arch}`,
    uMax: U_MAX,
    uMaxBits: hexBits(U_MAX),
    eps2m53: EPS_2_53,
    eps2m53Bits: hexBits(EPS_2_53),
  },
  reusedProbeSummary: {
    P030: reusedProbes['P030']?.observed,
    P031: reusedProbes['P031']?.observed,
    P026_iss008: reusedProbes['P026']?.observed,
    P037_empirical2M: reusedProbes['P037']?.observed,
    oracleSummary: oracleData.summary,
  },
  topic1_u53Lattice: {
    boundaryCases: topic1U53,
    nextU53ConsumptionChecks,
  },
  topic2_theoreticalLattice: topic2Cases,
  topic3_1_iss008: iss008Cases,
  topic3_2_smallAlphaClamp: {
    powOneBisections,
    smallAlphaSummary,
    smallAlphaGrid,
  },
  topic3_3_intermediateBuckets: {
    midBucketProbePoints,
    extremeTailScans,
    extremeHeadScans,
  },
  topic3_4_bucketSkipAndOptionsABC: {
    s01: s01Record,
    s02: s02Record,
    s02bNode24: s02bNode24Record,
    alpha1SkipThresholdExact: (3n * (1n << 51n)).toString(),
    perfBenchmark: perfBenchRows,
  },
  topic4_xoshiroReachability: {
    scramblerBijectionChecks,
    twoOutputDirectChecks,
    targetU53Constructions,
    firstDrawExhaustive: {
      zero: firstDrawZero,
      minNonZero: firstDrawMinNonZero,
      uMax: firstDrawUmax,
    },
    periodProof,
    transitionColsHex,
  },
  topic5_crossRuntime: {
    vectorPackCounts: {
      rngVectors: rngVectors.length,
      sampleVectors: sampleVectors.length,
    },
    v8SummaryDigestHex: crossRuntimeV8Out.summaryDigestHex,
    environments: {
      'Node/V8': `MEASURED (${process.version}, V8 ${process.versions.v8})`,
      'Cocos Creator Web': 'NOT_RUN',
      'WeChat MiniGame Android': 'NOT_RUN',
      'WeChat MiniGame iOS JSC': 'NOT_RUN',
      'Android Multi-Device': 'NOT_RUN',
    },
  },
};

writeFileSync(resolve(HERE, 'v8-experiments-out.json'), JSON.stringify(output, null, 2) + '\n', 'utf8');
writeFileSync(resolve(HERE, 'cross-runtime-vectors.json'), JSON.stringify(vectorPack, null, 2) + '\n', 'utf8');
writeFileSync(resolve(HERE, 'cross-runtime-v8-out.json'), JSON.stringify(crossRuntimeV8Out, null, 2) + '\n', 'utf8');

console.log('=== B-D05 Node/V8 experiments complete ===');
console.log(`Topic 1 U53 boundaries: ${topic1U53.filter((c) => c.exactMatch).length}/${topic1U53.length} exact`);
console.log(`Topic 3.1 ISS-008 n=11 a=858477780502745: B-D01=${iss008Cases[3]!.bd01Verdict}, pow=${iss008Cases[3]!.powVal}, rawIdx=${iss008Cases[3]!.rawIndex}, clampedIdx=${iss008Cases[3]!.clampedIndex}`);
console.log(`Topic 3.2 pow(uMax, alpha)===1 boundary: largest=${powOneBisections[0]!.largestAlphaPowEqOne} (${powOneBisections[0]!.largestAlphaPowEqOneBits}), ulpFromHalf=${powOneBisections[0]!.ulpFromHalf}`);
console.log(`Topic 3.3 tail skipped buckets: ${extremeTailScans.map((s) => `${s.id}:${JSON.stringify(s.skippedBucketsInV8TailScan)}`).join(', ')}`);
console.log(`Topic 3.3 head skipped buckets: ${extremeHeadScans.map((s) => `${s.id}:${JSON.stringify(s.skippedBucketsInV8HeadScan)}`).join(', ')}`);
console.log(`Topic 3.4 S01 floatJump=${s01Record.floatPair.clampedJump} (skipped=${s01Record.floatPair.skippedBucketInCurrentNode}), optCJump=${s01Record.optionCPair.jump}`);
console.log(`Topic 3.4 S02 Node24Jump=${s02Record.floatPair.clampedJump} (Node22/MSVC=2), S02b Node24Jump=${s02bNode24Record.floatPair.clampedJump} (skipped=${s02bNode24Record.floatPair.skippedBucketInCurrentNode})`);
console.log(`Topic 4 constructions verified: ${targetU53Constructions.filter((c) => c.uExactMatch && c.r1Match && c.r2Match).length}/${targetU53Constructions.length}`);
console.log(`Topic 4 first-draw exhaustive hits: zero=${firstDrawZero.hitsFound}, 2^-53=${firstDrawMinNonZero.hitsFound}, uMax=${firstDrawUmax.hitsFound}`);
console.log(`Topic 4 period proof: full128=${periodProof.provedFullPeriod128}, step2=${periodProof.provedStep2FullPeriod}`);
console.log(`Topic 5 cross-runtime vectors: ${rngVectors.length} RNG + ${sampleVectors.length} sample, V8 digest=${crossRuntimeV8Out.summaryDigestHex}`);
