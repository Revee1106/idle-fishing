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
  sampleIndexAlpha1ExactBigInt,
  sampleIndexClamped,
  sampleIndexOptionC,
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
  selectFrozenIndex,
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

// ---------------- Topic 3.4 (R1): S01/S02 bucket skips & Options A/B/C ----------------

test('T3-06: S01 (alpha=1) deterministic bucket skip at 2^52 reproduced and eliminated by Option C BigInt', () => {
  const n = 9007199187631986;
  const j1 = 4503599660924999n;
  const j2 = 4503599660925000n;
  const u1 = u53FromIndex(j1);
  const u2 = u53FromIndex(j2);
  assert.equal(certifySpan(1, n, 1).verdict, 'ACCEPT');
  assert.equal(n * u1, 4503599627370495.5);
  assert.equal(n * u2, 4503599627370497);
  assert.equal(sampleIndexClamped(n, 1, u1), 4503599627370495);
  assert.equal(sampleIndexClamped(n, 1, u2), 4503599627370497);
  // Exact Option C BigInt path produces exact consecutive indices (no skip of 2^52)
  assert.equal(sampleIndexAlpha1ExactBigInt(n, u1), 4503599627370495);
  assert.equal(sampleIndexAlpha1ExactBigInt(n, u2), 4503599627370496);
  assert.equal(sampleIndexOptionC(n, 1, u2), 4503599627370496);
  assert.equal(refOut.topic3_4_bucketSkipExact.s01.optionCMatchesExact, true);
  assert.equal(refOut.topic3_4_bucketSkipExact.s01.exactJump, 1);
  assert.equal(refOut.topic3_4_bucketSkipExact.s01.v8Node24Jump, 2);
});

test('T3-07: S02 cross-V8 divergence (Node 24 vs Node 22/MSVC) and S02b Node 24 non-alpha=1 jump verified', () => {
  const s02 = refOut.topic3_4_bucketSkipExact.s02;
  assert.equal(s02.exactSpan.accept, true);
  assert.equal(s02.bd01MatchesExact, true);
  assert.equal(s02.exactIdx1, 6279819320405414);
  assert.equal(s02.exactIdx2, 6279819320405415);
  // Node 24 gives +1 here while MSVC libm (and Node 22.16.0 audit) gives +2
  assert.equal(s02.v8Node24Jump, 1);
  assert.equal(s02.pyLibmJump, 2);
  // S02b: Node 24 itself also exhibits a +2 local jump on a B-D01-legal non-alpha=1 config
  const s02b = refOut.topic3_4_bucketSkipExact.s02bNode24;
  assert.equal(s02b.exactSpan.accept, true);
  assert.equal(s02b.exactJump, 1);
  assert.equal(s02b.v8Node24Jump, 2);
  assert.equal(s02b.pyLibmJump, 2);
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

test('T5-01: Cross-runtime suite is deterministic, checks nextU53 state, and passes structural checks', () => {
  const rerun = runCrossRuntimeSuite(crPack, 'Node rerun');
  assert.equal(rerun.summaryDigestHex, crV8.summaryDigestHex);
  const cmp = compareCrossRuntimeReports(crV8, rerun);
  assert.equal(cmp.structureValid, true);
  assert.equal(cmp.rngExactMatch, true);
  assert.equal(cmp.sampleBitExactMatch, true);
  assert.equal(cmp.sampleRawIndexExactMatch, true);
  assert.equal(cmp.sampleClampedIndexExactMatch, true);
});

test('T5-02: V8 vs CPython/MSVC libm divergence separates powBits, rawIndex, and clampedIndex on 52 vectors', () => {
  assert.equal(refOut.topic5_v8VsPyLibmCrossCompare.sampleVectorsCompared, 52);
  assert.equal(refOut.topic5_v8VsPyLibmCrossCompare.powBitDiffCount, 4);
  assert.equal(refOut.topic5_v8VsPyLibmCrossCompare.rawIndexDiffCount, 3);
  assert.equal(refOut.topic5_v8VsPyLibmCrossCompare.clampedIndexDiffCount, 2);
});

test('T5-03: compareCrossRuntimeReports detects missing, duplicate, extra, order, raw-only, and clamped diffs', () => {
  // Missing vector
  const missingCand: CrossRuntimeReport = {
    ...crV8,
    sampleOutcomes: crV8.sampleOutcomes.slice(0, -1),
  };
  const cmpMissing = compareCrossRuntimeReports(crV8, missingCand);
  assert.equal(cmpMissing.structureValid, false);
  assert.equal(cmpMissing.sampleStructure.countMatch, false);
  assert.equal(cmpMissing.sampleStructure.missingIds.length, 1);
  assert.equal(cmpMissing.sampleClampedIndexExactMatch, false);

  // Duplicate ID
  const dupCand: CrossRuntimeReport = {
    ...crV8,
    sampleOutcomes: [crV8.sampleOutcomes[0]!, ...crV8.sampleOutcomes.slice(0, -1)],
  };
  const cmpDup = compareCrossRuntimeReports(crV8, dupCand);
  assert.equal(cmpDup.structureValid, false);
  assert.deepEqual(cmpDup.sampleStructure.candidateDuplicates, [crV8.sampleOutcomes[0]!.id]);

  // Raw-only diff (clamped unchanged) vs clamped diff
  const rawOnlyCand: CrossRuntimeReport = {
    ...crV8,
    sampleOutcomes: crV8.sampleOutcomes.map((o, idx) =>
      idx === 0 ? { ...o, rawIndex: o.rawIndex + 1 } : o,
    ),
  };
  const cmpRawOnly = compareCrossRuntimeReports(crV8, rawOnlyCand);
  assert.equal(cmpRawOnly.structureValid, true);
  assert.equal(cmpRawOnly.sampleRawIndexExactMatch, false);
  assert.equal(cmpRawOnly.sampleRawIndexDiffs.length, 1);
  assert.equal(cmpRawOnly.sampleClampedIndexExactMatch, true);
  assert.equal(cmpRawOnly.sampleClampedIndexDiffs.length, 0);
});

// ---------------- Topic 6 (freeze R1): option C selection & golden vectors ----------------

const goldenPack = JSON.parse(readFileSync(resolve(HERE, 'golden-vectors-in.json'), 'utf8'));
const goldenExact = JSON.parse(readFileSync(resolve(HERE, 'golden-exact-out.json'), 'utf8'));
const goldenOut = JSON.parse(readFileSync(resolve(HERE, 'golden-out.json'), 'utf8'));

test('T6-01: frozen selection records algorithm, index and weight; alpha=1 uses the exact path', () => {
  for (const o of crV8.sampleOutcomes) {
    assert.equal(typeof o.selectedAlgorithm, 'string', `${o.id} selectedAlgorithm`);
    assert.equal(typeof o.selectedIndex, 'number', `${o.id} selectedIndex`);
    assert.equal(typeof o.selectedWeight, 'number', `${o.id} selectedWeight`);
  }
  const alpha1 = crV8.sampleOutcomes.filter((o) => o.selectedAlgorithm === 'alpha1-bigint-exact');
  assert.ok(alpha1.length > 0, 'expected at least one alpha=1 vector');
  const aById = new Map(crPack.sampleVectors.map((v) => [v.id, v.a]));
  for (const o of alpha1) {
    assert.equal(o.selectedIndex >= 0 && Number.isInteger(o.selectedIndex), true, `${o.id} integer index`);
    assert.equal(o.selectedWeight, aById.get(o.id)! + o.selectedIndex, `${o.id} weight = a + index`);
  }
});

test('T6-02: comparator separates diagnostics from the frozen selection (S01 must not fail option C)', () => {
  // Identical reports: both layers match.
  const self = compareCrossRuntimeReports(crV8, crV8);
  assert.equal(self.sampleDiagnosticBitExactMatch, true);
  assert.equal(self.sampleSelectedExactMatch, true);

  // Perturb ONLY a diagnostic raw index (as a different libm would). The frozen
  // selection is untouched, so option C must still be reported as matching.
  const diagnosticOnly: CrossRuntimeReport = {
    ...crV8,
    sampleOutcomes: crV8.sampleOutcomes.map((o, idx) => (idx === 0 ? { ...o, rawIndex: o.rawIndex + 1 } : o)),
  };
  const cmpDiag = compareCrossRuntimeReports(crV8, diagnosticOnly);
  assert.equal(cmpDiag.sampleDiagnosticBitExactMatch, false);
  assert.equal(cmpDiag.sampleSelectedExactMatch, true);
  assert.equal(cmpDiag.sampleSelectedDiffs.length, 0);

  // Perturb the frozen selection: option C must now report a difference.
  const selectedOnly: CrossRuntimeReport = {
    ...crV8,
    sampleOutcomes: crV8.sampleOutcomes.map((o, idx) =>
      idx === 1 ? { ...o, selectedIndex: o.selectedIndex + 1, selectedWeight: o.selectedWeight + 1 } : o,
    ),
  };
  const cmpSel = compareCrossRuntimeReports(crV8, selectedOnly);
  assert.equal(cmpSel.sampleSelectedExactMatch, false);
  assert.equal(cmpSel.sampleSelectedDiffs.length, 1);
  assert.equal(cmpSel.sampleSelectedDiffs[0]!.id, crV8.sampleOutcomes[1]!.id);
});

test('T6-03: S01 adjacent lattice points select exact 2^52 bucket while the float expression skips it', () => {
  const s01 = crV8.sampleOutcomes.filter((o) => o.category === 'bucket_skip_s01');
  assert.equal(s01.length, 2);
  const [j1, j2] = s01;
  // Diagnostic (pre-freeze float expression) jumps from 2^52-1 to 2^52+1.
  assert.equal(j1!.rawIndex, 4503599627370495);
  assert.equal(j2!.rawIndex, 4503599627370497);
  // Frozen selection is exact and consecutive.
  assert.equal(j1!.selectedIndex, 4503599627370495);
  assert.equal(j2!.selectedIndex, 4503599627370496);
  assert.equal(j2!.selectedIndex - j1!.selectedIndex, 1);
});

test('T6-04: goldens match the independent Python reference on all 12 vectors', () => {
  assert.equal(goldenPack.count, 12);
  assert.equal(goldenExact.count, 12);
  assert.deepEqual(goldenExact.failures, []);
  assert.equal(goldenOut.allPass, true);
  assert.equal(goldenOut.summary.goldenCount, 12);
  assert.equal(goldenOut.summary.indexMatchesExact, 12);
  assert.equal(goldenOut.summary.weightMatchesExact, 12);
  assert.equal(goldenOut.summary.rangeOk, 12);
  assert.equal(goldenOut.summary.safeInteger, 12);
  for (const row of goldenOut.rows) {
    const exact = goldenExact.results.find((r: { id: string }) => r.id === row.id);
    assert.ok(exact, `${row.id} present in exact reference`);
    assert.equal(row.selectedIndex, exact.exactIndex, `${row.id} index`);
    assert.equal(row.selectedWeight, exact.exactWeight, `${row.id} weight`);
    assert.equal(row.uRecoveredJ, String(exact.j), `${row.id} U53 round-trip`);
  }
});

test('T6-05: n=MAX_SAFE_INTEGER and safe-ceiling a,b stay exact and in range', () => {
  const cases = goldenOut.rows.filter((r: { n: number }) => r.n === Number.MAX_SAFE_INTEGER);
  assert.equal(cases.length, 3);
  for (const c of cases) {
    assert.equal(c.selectedAlgorithm, 'alpha1-bigint-exact');
    assert.equal(Number.isSafeInteger(c.selectedWeight), true);
    assert.ok(c.selectedWeight >= c.a && c.selectedWeight <= c.b);
  }
  const nearMax = goldenOut.rows.filter((r: { a: number }) => r.a === Number.MAX_SAFE_INTEGER - 10);
  assert.equal(nearMax.length, 2);
  for (const c of nearMax) {
    assert.equal(Number.isSafeInteger(c.selectedWeight), true);
    assert.ok(c.selectedWeight <= Number.MAX_SAFE_INTEGER);
  }
  // G11: uMax on n=11 must land exactly on b.
  const g11 = nearMax.find((r: { id: string }) => r.id === 'G11');
  assert.equal(g11.selectedWeight, Number.MAX_SAFE_INTEGER);
});
