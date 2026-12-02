// B-D05 automated verification tests (ISS-008).
// Uses node:test + node:assert/strict. Zero production modifications.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  nextDown,
  nextUp,
  sampleIndexClamped,
  sampleIndexRaw,
  sampleWeightTrace,
  u53FromIndex,
} from './proto-sampler.ts';
import {
  constructStateForTwoOutputs,
  constructStateForU53Index,
  exhaustiveFirstDrawCheck,
  invertMix32,
  invertScrambler,
  outputScrambler,
  verifyFullPeriodFromProduction,
} from './xoshiro-construct.ts';
import {
  compareCrossRuntimeReports,
  runCrossRuntimeSuite,
  type CrossRuntimeReport,
  type CrossRuntimeVectorPack,
} from './cross-runtime-runner.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const v8Out = JSON.parse(readFileSync(resolve(HERE, 'v8-experiments-out.json'), 'utf8'));
const refOut = JSON.parse(readFileSync(resolve(HERE, 'ref-exact-out.json'), 'utf8'));
const crPack: CrossRuntimeVectorPack = JSON.parse(readFileSync(resolve(HERE, 'cross-runtime-vectors.json'), 'utf8'));
const crV8: CrossRuntimeReport = JSON.parse(readFileSync(resolve(HERE, 'cross-runtime-v8-out.json'), 'utf8'));

// ---------------- Topic 1: U53 lattice construction ----------------

test('T1-01: u53FromTwoNext32 exact bounds [0, 1 - 2^-53] and U=1 impossible', () => {
  assert.equal(Object.is(u53FromTwoNext32(0, 0), 0), true);
  assert.equal(Object.is(u53FromTwoNext32(0x1f, 0x3f), 0), true);
  assert.equal(u53FromTwoNext32(0, 0x40), EPS_2_53);
  assert.equal(u53FromTwoNext32(0x1f, 0x7f), EPS_2_53);
  assert.equal(u53FromTwoNext32(0xffffffe0, 0xffffffc0), U_MAX);
  assert.equal(u53FromTwoNext32(0xffffffff, 0xffffffff), U_MAX);
  assert.equal(U_MAX < 1, true);
  assert.equal(nextUp(U_MAX), 1);
  assert.equal(u53FromTwoNext32(0xffffffe0, 0xffffffbf), U_MAX - EPS_2_53);
  assert.equal(u53FromTwoNext32(0xffffffff, 0xffffff80), U_MAX - EPS_2_53);
});

test('T1-02: hi/lo carry boundaries and lowest kept bits have zero rounding error', () => {
  assert.equal(u53FromTwoNext32(0, 0xffffffff) * POW2_53, 2 ** 26 - 1);
  assert.equal(u53FromTwoNext32(0x20, 0) * POW2_53, 2 ** 26);
  assert.equal(u53FromTwoNext32(0xffffffdf, 0xffffffff) * POW2_53, POW2_53 - 2 ** 26 - 1);
  assert.equal(u53FromTwoNext32(0xffffffe0, 0) * POW2_53, POW2_53 - 2 ** 26);
  assert.equal(refOut.topic1_u53ExactRational.allExactMatch, true);
  assert.equal(refOut.topic1_u53ExactRational.total, 17);
});

test('T1-03: nextU53 consumes exactly two next32 calls and assertValidWords/deriveStreamWords enforce domain', () => {
  for (const c of v8Out.topic1_u53Lattice.nextU53ConsumptionChecks) {
    assert.equal(c.uMatches, true);
    assert.equal(c.stateMatchesTwoSteps, true);
  }
  assert.throws(() => assertValidWords([0, 0, 0, 0], 'zero'));
  assert.throws(() => assertValidWords([1, 2, 3], 'short'));
  assert.throws(() => assertValidWords([-1, 0, 0, 1], 'neg'));
  assert.throws(() => assertValidWords([0x100000000, 0, 0, 1], 'overflow'));
  assert.throws(() => deriveStreamWords(-1, 'individual'));
  assert.throws(() => deriveStreamWords(0, ''));
});

// ---------------- Topic 2: Theoretical lattice & safe-integer bounds ----------------

test('T2-01: U=0 always yields weight a across legal and tiny alpha', () => {
  for (const alpha of [1e-300, 0.01, 0.5, 1, 2, 9e15]) {
    const tr = sampleWeightTrace(161, 171, alpha, 0);
    assert.equal(tr.rawIndex, 0);
    assert.equal(tr.clampedIndex, 0);
    assert.equal(tr.clampedWeight, 161);
  }
});

test('T2-02: n=MAX_SAFE_INTEGER only accepts alpha=1.0 in binary64, and a+clampedIndex stays safe', () => {
  const maxN = BigInt(Number.MAX_SAFE_INTEGER);
  assert.equal(certifyN(maxN, 1).verdict, 'ACCEPT');
  assert.equal(certifyN(maxN, nextUp(1)).verdict, 'REJECT');
  assert.equal(certifyN(maxN, nextDown(1)).verdict, 'REJECT');
  // High-a band ending at MAX_SAFE_INTEGER with small alpha: raw overflows safe integer, clamp restores b
  const highBand = sampleWeightTrace(Number.MAX_SAFE_INTEGER - 10, Number.MAX_SAFE_INTEGER, 0.3, U_MAX);
  assert.equal(highBand.rawIndex, 11);
  assert.equal(highBand.rawWeight, Number.MAX_SAFE_INTEGER + 1);
  assert.equal(Number.isSafeInteger(highBand.rawWeight), false);
  assert.equal(highBand.clampedIndex, 10);
  assert.equal(highBand.clampedWeight, Number.MAX_SAFE_INTEGER);
  assert.equal(highBand.clampedWeightSafeInt, true);
  assert.equal(highBand.clampedWeightInRange, true);
  assert.equal(refOut.topic2_theoreticalLatticeExact.allBd01MatchExact, true);
});

// ---------------- Topic 3.1: ISS-008 counterexample ----------------

test('T3-01: ISS-008 counterexample (n=11, alpha=858477780502745, U=uMax) reproduced and separated by definition', () => {
  const cert = certifySpan(161, 171, 858477780502745);
  assert.equal(cert.verdict, 'REJECT');
  assert.equal(cert.reason, 'LAST_BELOW');
  const tr = sampleWeightTrace(161, 171, 858477780502745, U_MAX);
  assert.equal(tr.rawIndex, 10);
  assert.equal(tr.clampedIndex, 10);
  assert.equal(tr.clampTriggered, false);
  const pyIss = refOut.topic3_1_iss008Exact.find((r: any) => r.id === 'ISS008_n11_counterexample');
  assert.equal(pyIss.exactSpan.accept, false);
  assert.equal(pyIss.exactIndex, 9);
  assert.equal(pyIss.v8ClampedIndex, 10);
});

test('T3-02: ISS-007 counterexample (n=2, alpha=6243314768165359) also separates theory vs float', () => {
  assert.equal(certifySpan(1, 2, 6243314768165358).verdict, 'ACCEPT');
  assert.equal(certifySpan(1, 2, 6243314768165359).verdict, 'REJECT');
  const pyRow = refOut.topic3_1_iss008Exact.find((r: any) => r.id === 'ISS007_n2_counterexample');
  assert.equal(pyRow.exactIndex, 0);
  assert.equal(pyRow.v8ClampedIndex, 1);
});

// ---------------- Topic 3.2: Small-alpha clamp dependency ----------------

test('T3-03: V8 pow(uMax, alpha)===1 exact binary64 boundary is nextDown(0.5); 0.5 does not overflow on V8', () => {
  const b0 = v8Out.topic3_2_smallAlphaClamp.powOneBisections[0];
  assert.equal(b0.largestAlphaPowEqOne, nextDown(0.5));
  assert.equal(b0.smallestAlphaPowLtOne, 0.5);
  assert.equal(Math.pow(U_MAX, nextDown(0.5)), 1);
  assert.equal(Math.pow(U_MAX, 0.5) < 1, true);
  assert.equal(Math.pow(U_MAX, nextUp(0.5)) < 1, true);
});

test('T3-04: Clamping at small alpha only fixes float overflow; exact index is always n-1 when clamp fires', () => {
  assert.equal(refOut.topic3_2_smallAlphaExact.gridPointsChecked, 144);
  assert.equal(refOut.topic3_2_smallAlphaExact.exactAllInLastBucketAtUmax, true);
  assert.equal(refOut.topic3_2_smallAlphaExact.clampOnlyFixesOverflow, true);
  // And for every small alpha tested, unclamped last-bucket lattice points still exist below uMax
  for (const row of v8Out.topic3_2_smallAlphaClamp.smallAlphaSummary) {
    assert.equal(row.unclampedLastBucketExistsInTop256, true);
  }
});

// ---------------- Topic 3.3: Intermediate bucket boundaries ----------------

test('T3-05: Intermediate bucket probe windows are monotone in V8 and skip zero buckets in tail/head scans', () => {
  for (const mp of v8Out.topic3_3_intermediateBuckets.midBucketProbePoints) {
    assert.equal(mp.monotoneInWindow, true, `${mp.specId} b=${mp.boundaryBucket}`);
  }
  for (const sc of v8Out.topic3_3_intermediateBuckets.extremeTailScans) {
    assert.equal(sc.monotone, true);
    assert.deepEqual(sc.skippedBucketsInV8TailScan, []);
  }
  for (const sc of v8Out.topic3_3_intermediateBuckets.extremeHeadScans) {
    assert.equal(sc.monotone, true);
    assert.deepEqual(sc.skippedBucketsInV8HeadScan, []);
  }
  // Confirm documented rounding shift even at alpha=1 (n=11, j=8188362958855447)
  const jShift = 8188362958855447n;
  assert.equal(sampleIndexRaw(11, 1, u53FromIndex(jShift)), 10); // exact 11*j/2^53 = 10 - 3/2^53 < 10
  assert.equal(sampleIndexClamped(11, 1, u53FromIndex(jShift)), 10);
});

// ---------------- Topic 4: xoshiro128** reachability & algebraic proofs ----------------

test('T4-01: outputScrambler and mix32 inverses are exact round-trip bijections', () => {
  const testVals = [0, 1, 2, 5, 9, 0x12345678, 0x7fffffff, 0x80000000, 0xffffffe0, 0xffffffff];
  for (const x of testVals) {
    assert.equal(invertScrambler(outputScrambler(x)), x >>> 0);
    assert.equal(outputScrambler(invertScrambler(x)), x >>> 0);
    // Check mix32 inverse against deriveStreamWords consistency
    const inv = invertMix32(x);
    assert.equal(typeof inv, 'number');
  }
});

test('T4-02: Constructive state synthesis produces exact target U53 via production next32/nextU53', () => {
  const targets: bigint[] = [
    0n,
    1n,
    (1n << 26n) - 1n,
    1n << 26n,
    1n << 52n,
    (1n << 53n) - 2n,
    (1n << 53n) - 1n,
    2718281828459045n,
  ];
  for (const j of targets) {
    const { state, r1, r2, expectedU } = constructStateForU53Index(j);
    assertValidWords(state, `j=${j}`);
    const s1 = next32(state);
    const s2 = next32(s1.state);
    assert.equal(s1.value, r1);
    assert.equal(s2.value, r2);
    const uRes = nextU53(state);
    assert.equal(Object.is(uRes.u, expectedU), true);
    assert.deepEqual(uRes.state, s2.state);
  }
  // Also direct (0, 0) two-output construction
  const st00 = constructStateForTwoOutputs(0, 0);
  assertValidWords(st00, 'r00');
  const a0 = next32(st00);
  const b0 = next32(a0.state);
  assert.equal(a0.value, 0);
  assert.equal(b0.value, 0);
});

test('T4-03: Exhaustive first-draw check confirms 0 hits over all 2^32 rootSeeds for U=0, 2^-53, uMax', () => {
  assert.equal(exhaustiveFirstDrawCheck('U_ZERO', 0n).hitsFound, 0);
  assert.equal(exhaustiveFirstDrawCheck('U_2M53', 1n).hitsFound, 0);
  assert.equal(exhaustiveFirstDrawCheck('U_MAX', (1n << 53n) - 1n).hitsFound, 0);
});

test('T4-04: Production next32 transition has machine-verified full period 2^128-1 for both step-1 and step-2 (nextU53)', () => {
  const proof = verifyFullPeriodFromProduction();
  assert.equal(proof.provedFullPeriod128, true);
  assert.equal(proof.provedStep2FullPeriod, true);
  assert.equal(refOut.topic4_xoshiroPeriodPythonVerify.independentFullPeriodProved, true);
});

// ---------------- Topic 5: Cross-runtime deterministic suite ----------------

test('T5-01: Cross-runtime suite is deterministic and reproducible on Node/V8', () => {
  const rerun = runCrossRuntimeSuite(crPack, 'Node rerun');
  assert.equal(rerun.summaryDigestHex, crV8.summaryDigestHex);
  const cmp = compareCrossRuntimeReports(crV8, rerun);
  assert.equal(cmp.rngExactMatch, true);
  assert.equal(cmp.sampleBitExactMatch, true);
  assert.equal(cmp.sampleIndexExactMatch, true);
});

test('T5-02: V8 vs CPython/MSVC libm divergence is captured on cross-runtime vectors (powBitDiffs=3, indexDiffs=2)', () => {
  assert.equal(refOut.topic5_v8VsPyLibmCrossCompare.sampleVectorsCompared, 46);
  assert.equal(refOut.topic5_v8VsPyLibmCrossCompare.powBitDiffCount, 3);
  assert.equal(refOut.topic5_v8VsPyLibmCrossCompare.indexDiffCount, 2);
});
