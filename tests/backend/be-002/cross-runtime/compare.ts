/**
 * BE-002-B B-D05 v2 report comparison, structure validation and hard gates.
 *
 * Diagnostic layer (powBits/powIsOne/scaledBits/rawIndex/clampedIndex/
 * clampTriggered/weight) may differ across libms. The final layer
 * (selectedAlgorithm/selectedIndex/selectedWeight) is the acceptance criterion.
 * An S01 diagnostic jump alone must never be reported as a scheme-C failure,
 * and a matching legacy float expression must never be used to fake scheme C.
 */
import type {
  CrossRuntimeReport,
  CrossRuntimeRngOutcome,
  CrossRuntimeSampleOutcome,
  CrossRuntimeVectorPack,
} from './runner.ts';

export interface StructuralCheckResult {
  valid: boolean;
  countMatch: boolean;
  baselineDuplicates: string[];
  candidateDuplicates: string[];
  missingIds: string[];
  extraIds: string[];
  orderMismatchIds: Array<{ index: number; baselineId: string; candidateId: string }>;
}

function checkIdStructure<T extends { id: string }>(
  baseline: readonly T[],
  candidate: readonly T[]
): { check: StructuralCheckResult; baseMap: Map<string, T>; candMap: Map<string, T> } {
  const baseMap = new Map<string, T>();
  const candMap = new Map<string, T>();
  const baselineDuplicates: string[] = [];
  const candidateDuplicates: string[] = [];
  for (const item of baseline) {
    if (baseMap.has(item.id)) baselineDuplicates.push(item.id);
    else baseMap.set(item.id, item);
  }
  for (const item of candidate) {
    if (candMap.has(item.id)) candidateDuplicates.push(item.id);
    else candMap.set(item.id, item);
  }
  const missingIds: string[] = [];
  for (const id of baseMap.keys()) if (!candMap.has(id)) missingIds.push(id);
  const extraIds: string[] = [];
  for (const id of candMap.keys()) if (!baseMap.has(id)) extraIds.push(id);
  const countMatch = baseline.length === candidate.length;
  const orderMismatchIds: Array<{ index: number; baselineId: string; candidateId: string }> = [];
  const minLength = Math.min(baseline.length, candidate.length);
  for (let index = 0; index < minLength; index += 1) {
    if (baseline[index]!.id !== candidate[index]!.id) {
      orderMismatchIds.push({ index, baselineId: baseline[index]!.id, candidateId: candidate[index]!.id });
    }
  }
  const valid =
    countMatch &&
    baselineDuplicates.length === 0 &&
    candidateDuplicates.length === 0 &&
    missingIds.length === 0 &&
    extraIds.length === 0 &&
    orderMismatchIds.length === 0;
  return {
    check: { valid, countMatch, baselineDuplicates, candidateDuplicates, missingIds, extraIds, orderMismatchIds },
    baseMap,
    candMap,
  };
}

export interface CrossRuntimeComparison {
  structureValid: boolean;
  rngStructure: StructuralCheckResult;
  sampleStructure: StructuralCheckResult;
  rngExactMatch: boolean;
  rngDiffs: Array<{ id: string; baseline: CrossRuntimeRngOutcome; candidate: CrossRuntimeRngOutcome }>;
  sampleDiagnosticBitExactMatch: boolean;
  sampleRawIndexExactMatch: boolean;
  sampleClampedIndexExactMatch: boolean;
  samplePowBitDiffs: Array<{
    id: string;
    baselinePowBits: string;
    candidatePowBits: string;
    baselineRawIdx: number;
    candidateRawIdx: number;
    baselineClampedIdx: number;
    candidateClampedIdx: number;
  }>;
  sampleRawIndexDiffs: Array<{ id: string; baselineRawIdx: number; candidateRawIdx: number }>;
  sampleClampedIndexDiffs: Array<{ id: string; baselineClampedIdx: number; candidateClampedIdx: number }>;
  sampleSelectedExactMatch: boolean;
  sampleSelectedDiffs: Array<{
    id: string;
    baselineAlgorithm: string;
    candidateAlgorithm: string;
    baselineSelectedIdx: number;
    candidateSelectedIdx: number;
    baselineSelectedWeight: number;
    candidateSelectedWeight: number;
  }>;
  bigIntAvailableOnBothSides: boolean;
}

export function compareCrossRuntimeReports(
  baseline: CrossRuntimeReport,
  candidate: CrossRuntimeReport
): CrossRuntimeComparison {
  const rngStructure = checkIdStructure(baseline.rngOutcomes, candidate.rngOutcomes);
  const sampleStructure = checkIdStructure(baseline.sampleOutcomes, candidate.sampleOutcomes);
  const structureValid = rngStructure.check.valid && sampleStructure.check.valid;

  const rngDiffs: CrossRuntimeComparison['rngDiffs'] = [];
  for (const [id, base] of rngStructure.baseMap.entries()) {
    const cand = rngStructure.candMap.get(id);
    if (!cand) continue;
    if (JSON.stringify(base) !== JSON.stringify(cand)) rngDiffs.push({ id, baseline: base, candidate: cand });
  }

  const samplePowBitDiffs: CrossRuntimeComparison['samplePowBitDiffs'] = [];
  const sampleRawIndexDiffs: CrossRuntimeComparison['sampleRawIndexDiffs'] = [];
  const sampleClampedIndexDiffs: CrossRuntimeComparison['sampleClampedIndexDiffs'] = [];
  const sampleSelectedDiffs: CrossRuntimeComparison['sampleSelectedDiffs'] = [];
  let bigIntAvailableOnBothSides = true;
  for (const [id, base] of sampleStructure.baseMap.entries()) {
    const cand = sampleStructure.candMap.get(id);
    if (!cand) continue;
    if (base.powBits !== cand.powBits || base.scaledBits !== cand.scaledBits) {
      samplePowBitDiffs.push({
        id,
        baselinePowBits: base.powBits,
        candidatePowBits: cand.powBits,
        baselineRawIdx: base.rawIndex,
        candidateRawIdx: cand.rawIndex,
        baselineClampedIdx: base.clampedIndex,
        candidateClampedIdx: cand.clampedIndex,
      });
    }
    if (base.rawIndex !== cand.rawIndex) {
      sampleRawIndexDiffs.push({ id, baselineRawIdx: base.rawIndex, candidateRawIdx: cand.rawIndex });
    }
    if (base.clampedIndex !== cand.clampedIndex || base.weight !== cand.weight) {
      sampleClampedIndexDiffs.push({ id, baselineClampedIdx: base.clampedIndex, candidateClampedIdx: cand.clampedIndex });
    }
    if (
      base.selectedAlgorithm !== cand.selectedAlgorithm ||
      base.selectedIndex !== cand.selectedIndex ||
      base.selectedWeight !== cand.selectedWeight
    ) {
      sampleSelectedDiffs.push({
        id,
        baselineAlgorithm: base.selectedAlgorithm,
        candidateAlgorithm: cand.selectedAlgorithm,
        baselineSelectedIdx: base.selectedIndex,
        candidateSelectedIdx: cand.selectedIndex,
        baselineSelectedWeight: base.selectedWeight,
        candidateSelectedWeight: cand.selectedWeight,
      });
    }
    if (base.selectedAlgorithm === 'alpha1-bigint-unavailable' || cand.selectedAlgorithm === 'alpha1-bigint-unavailable') {
      bigIntAvailableOnBothSides = false;
    }
  }

  const diagnosticMatch =
    samplePowBitDiffs.length === 0 && sampleRawIndexDiffs.length === 0 && sampleClampedIndexDiffs.length === 0;

  return {
    structureValid,
    rngStructure: rngStructure.check,
    sampleStructure: sampleStructure.check,
    rngExactMatch: rngStructure.check.valid && rngDiffs.length === 0,
    rngDiffs,
    sampleDiagnosticBitExactMatch: sampleStructure.check.valid && diagnosticMatch,
    sampleRawIndexExactMatch: sampleStructure.check.valid && sampleRawIndexDiffs.length === 0,
    sampleClampedIndexExactMatch: sampleStructure.check.valid && sampleClampedIndexDiffs.length === 0,
    samplePowBitDiffs,
    sampleRawIndexDiffs,
    sampleClampedIndexDiffs,
    sampleSelectedExactMatch: sampleStructure.check.valid && sampleSelectedDiffs.length === 0,
    sampleSelectedDiffs,
    bigIntAvailableOnBothSides,
  };
}

// ---------------------------------------------------------------------------
// Hard gates
// ---------------------------------------------------------------------------

const HEX_BITS = /^0x[0-9a-f]{16}$/;
const ALGORITHMS = new Set(['alpha1-bigint-exact', 'float-pow-clamped', 'alpha1-bigint-unavailable']);

export interface ReportValidity {
  valid: boolean;
  issues: string[];
}

/**
 * Full structural validation of one v2 report against the vector pack:
 * schema version, counts, IDs, duplicates, order, required fields and types.
 */
export function validateCrossRuntimeReport(
  pack: CrossRuntimeVectorPack,
  report: CrossRuntimeReport
): ReportValidity {
  const issues: string[] = [];
  if (report.schema !== 'b-d05-cross-runtime-report-v2') issues.push(`schema ${String(report.schema)}`);
  if (typeof report.runtimeLabel !== 'string' || report.runtimeLabel.length === 0) issues.push('runtimeLabel');
  if (typeof report.summaryDigestHex !== 'string' || !/^[0-9a-f]{8}$/.test(report.summaryDigestHex)) issues.push('summaryDigestHex');
  if (!Array.isArray(report.rngOutcomes)) issues.push('rngOutcomes not an array');
  if (!Array.isArray(report.sampleOutcomes)) issues.push('sampleOutcomes not an array');
  if (issues.length > 0) return { valid: false, issues };

  if (report.rngOutcomes.length !== pack.rngVectors.length) {
    issues.push(`rng count ${report.rngOutcomes.length} != ${pack.rngVectors.length}`);
  }
  if (report.sampleOutcomes.length !== pack.sampleVectors.length) {
    issues.push(`sample count ${report.sampleOutcomes.length} != ${pack.sampleVectors.length}`);
  }

  const expectedRngIds = pack.rngVectors.map((vector) => vector.id);
  const seenRng = new Set<string>();
  report.rngOutcomes.forEach((outcome, index) => {
    if (typeof outcome.id !== 'string') issues.push(`rng[${index}].id`);
    if (seenRng.has(outcome.id)) issues.push(`rng duplicate ${outcome.id}`);
    seenRng.add(outcome.id);
    if (expectedRngIds[index] !== outcome.id) issues.push(`rng order at ${index}: ${outcome.id}`);
    const words = (value: unknown): boolean =>
      Array.isArray(value) && value.length === 4 && value.every((word) => Number.isInteger(word) && word >= 0 && word <= 0xffffffff);
    if (!words(outcome.initialWords)) issues.push(`rng ${outcome.id} initialWords`);
    if (!words(outcome.finalWords)) issues.push(`rng ${outcome.id} finalWords`);
    if (typeof outcome.firstU !== 'number' || !(outcome.firstU >= 0 && outcome.firstU < 1)) issues.push(`rng ${outcome.id} firstU`);
    if (typeof outcome.lastU !== 'number' || !(outcome.lastU >= 0 && outcome.lastU < 1)) issues.push(`rng ${outcome.id} lastU`);
    if (typeof outcome.firstUBits !== 'string' || !HEX_BITS.test(outcome.firstUBits)) issues.push(`rng ${outcome.id} firstUBits`);
    if (typeof outcome.lastUBits !== 'string' || !HEX_BITS.test(outcome.lastUBits)) issues.push(`rng ${outcome.id} lastUBits`);
    if (!Number.isInteger(outcome.checksumXor32) || outcome.checksumXor32 < 0 || outcome.checksumXor32 > 0xffffffff) {
      issues.push(`rng ${outcome.id} checksumXor32`);
    }
  });

  const expectedIds = pack.sampleVectors.map((vector) => vector.id);
  const seenSamples = new Set<string>();
  report.sampleOutcomes.forEach((outcome, index) => {
    if (typeof outcome.id !== 'string') issues.push(`sample[${index}].id`);
    if (seenSamples.has(outcome.id)) issues.push(`sample duplicate ${outcome.id}`);
    seenSamples.add(outcome.id);
    if (expectedIds[index] !== outcome.id) issues.push(`sample order at ${index}: ${outcome.id}`);
    if (typeof outcome.category !== 'string') issues.push(`sample ${outcome.id} category`);
    if (typeof outcome.powBits !== 'string' || !HEX_BITS.test(outcome.powBits)) issues.push(`sample ${outcome.id} powBits`);
    if (typeof outcome.scaledBits !== 'string' || !HEX_BITS.test(outcome.scaledBits)) issues.push(`sample ${outcome.id} scaledBits`);
    if (typeof outcome.powIsOne !== 'boolean') issues.push(`sample ${outcome.id} powIsOne`);
    if (!Number.isFinite(outcome.rawIndex)) issues.push(`sample ${outcome.id} rawIndex`);
    if (!Number.isFinite(outcome.clampedIndex)) issues.push(`sample ${outcome.id} clampedIndex`);
    if (typeof outcome.clampTriggered !== 'boolean') issues.push(`sample ${outcome.id} clampTriggered`);
    if (!Number.isFinite(outcome.weight)) issues.push(`sample ${outcome.id} weight`);
    if (!ALGORITHMS.has(outcome.selectedAlgorithm)) issues.push(`sample ${outcome.id} selectedAlgorithm`);
    if (!Number.isFinite(outcome.selectedIndex)) issues.push(`sample ${outcome.id} selectedIndex`);
    if (!Number.isFinite(outcome.selectedWeight)) issues.push(`sample ${outcome.id} selectedWeight`);
  });
  for (const vector of pack.sampleVectors) {
    if (!seenSamples.has(vector.id)) issues.push(`missing sample ${vector.id}`);
  }
  for (const vector of pack.rngVectors) {
    if (!seenRng.has(vector.id)) issues.push(`missing rng ${vector.id}`);
  }
  return { valid: issues.length === 0, issues };
}

export interface Alpha1ExactCheck {
  valid: boolean;
  checked: number;
  failures: string[];
}

function u53ToJ(u: number): bigint {
  return BigInt(u * 9007199254740992);
}

/**
 * Every alpha === 1 vector must use the exact integer path and match the
 * independent integer reference (the U53 lattice value is checked against the
 * frozen uJ as well). All vectors and the 12 goldens are hard gates.
 */
export function checkAlpha1Exact(
  pack: CrossRuntimeVectorPack,
  report: CrossRuntimeReport
): Alpha1ExactCheck {
  const failures: string[] = [];
  let checked = 0;
  const byId = new Map(report.sampleOutcomes.map((outcome) => [outcome.id, outcome]));
  for (const vector of pack.sampleVectors) {
    const alpha = hexFloatBitsToNumber(vector.alphaBits);
    if (alpha !== 1) continue;
    checked += 1;
    const outcome = byId.get(vector.id);
    if (!outcome) {
      failures.push(`${vector.id}: missing outcome`);
      continue;
    }
    const u = hexFloatBitsToNumber(vector.uBits);
    const j = u53ToJ(u);
    if (j !== BigInt(vector.uJ)) failures.push(`${vector.id}: U53 contract j=${j} != ${vector.uJ}`);
    const expectedIndex = Number((BigInt(vector.n) * BigInt(vector.uJ)) >> 53n);
    const expectedWeight = vector.a + expectedIndex;
    if (!(expectedIndex >= 0 && expectedIndex <= vector.n - 1)) failures.push(`${vector.id}: expected index out of range`);
    if (outcome.selectedAlgorithm !== 'alpha1-bigint-exact') failures.push(`${vector.id}: algorithm ${outcome.selectedAlgorithm}`);
    if (outcome.selectedIndex !== expectedIndex) failures.push(`${vector.id}: index ${outcome.selectedIndex} != ${expectedIndex}`);
    if (outcome.selectedWeight !== expectedWeight) failures.push(`${vector.id}: weight ${outcome.selectedWeight} != ${expectedWeight}`);
    if (!Number.isSafeInteger(outcome.selectedWeight)) failures.push(`${vector.id}: unsafe weight`);
    if (outcome.selectedWeight < vector.a || outcome.selectedWeight > vector.b) failures.push(`${vector.id}: weight outside [a,b]`);
  }
  return { valid: failures.length === 0, checked, failures };
}

export interface GoldenVectorInput {
  id: string;
  a: number;
  b: number;
  n: number;
  alphaBits: string;
  uBits: string;
  j: number;
  exactIndex: number;
  exactWeight: number;
}

export interface GoldenExactCheck {
  valid: boolean;
  checked: number;
  failures: string[];
}

/**
 * The 12 frozen alpha=1 goldens against the independent Python exact results.
 * selectIndex is recomputed from the production scheme-C expression, never
 * from the legacy float `n * Math.pow(u, alpha)` value.
 */
export function checkGoldenVectors(
  goldens: readonly GoldenVectorInput[],
  selectIndex: (a: number, n: number, alpha: number, u: number) => number
): GoldenExactCheck {
  const failures: string[] = [];
  for (const golden of goldens) {
    const alpha = hexFloatBitsToNumber(golden.alphaBits);
    const u = hexFloatBitsToNumber(golden.uBits);
    if (alpha !== 1) {
      failures.push(`${golden.id}: golden alpha must be exactly 1`);
      continue;
    }
    if (u53ToJ(u) !== BigInt(golden.j)) failures.push(`${golden.id}: U53 contract`);
    const index = selectIndex(golden.a, golden.n, alpha, u);
    if (index !== golden.exactIndex) failures.push(`${golden.id}: index ${index} != ${golden.exactIndex}`);
    const weight = golden.a + index;
    if (weight !== golden.exactWeight) failures.push(`${golden.id}: weight ${weight} != ${golden.exactWeight}`);
    if (!(weight >= golden.a && weight <= golden.b && Number.isSafeInteger(weight))) failures.push(`${golden.id}: weight range/safety`);
  }
  return { valid: failures.length === 0, checked: goldens.length, failures };
}

function hexFloatBitsToNumber(bits: string): number {
  const view = new DataView(new ArrayBuffer(8));
  const clean = bits.startsWith('0x') ? bits.slice(2) : bits;
  view.setBigUint64(0, BigInt('0x' + clean));
  return view.getFloat64(0);
}

export interface D05GateResult {
  schemaValid: boolean;
  structureValid: boolean;
  rngExactMatch: boolean;
  alpha1Exact: Alpha1ExactCheck;
  goldens: GoldenExactCheck;
  bigIntAvailable: boolean;
  sampleSelectedExactMatch: boolean;
  sampleSelectedDiffs: CrossRuntimeComparison['sampleSelectedDiffs'];
  diagnosticDifferences: {
    powBitDiffs: CrossRuntimeComparison['samplePowBitDiffs'];
    rawIndexDiffs: CrossRuntimeComparison['sampleRawIndexDiffs'];
    clampedIndexDiffs: CrossRuntimeComparison['sampleClampedIndexDiffs'];
  };
  /** True only when every hard gate passed; non-alpha=1 selected diffs are recorded, never auto-accepted. */
  hardGatesPassed: boolean;
}

export function evaluateD05Gates(args: {
  pack: CrossRuntimeVectorPack;
  baseline: CrossRuntimeReport;
  candidate: CrossRuntimeReport;
  goldens: readonly GoldenVectorInput[];
  selectIndex: (a: number, n: number, alpha: number, u: number) => number;
}): D05GateResult {
  const validity = validateCrossRuntimeReport(args.pack, args.candidate);
  const comparison = compareCrossRuntimeReports(args.baseline, args.candidate);
  const alpha1 = checkAlpha1Exact(args.pack, args.candidate);
  const goldens = checkGoldenVectors(args.goldens, args.selectIndex);
  const hardGatesPassed =
    validity.valid &&
    comparison.structureValid &&
    comparison.rngExactMatch &&
    alpha1.valid &&
    goldens.valid &&
    comparison.bigIntAvailableOnBothSides;
  return {
    schemaValid: validity.valid,
    structureValid: comparison.structureValid,
    rngExactMatch: comparison.rngExactMatch,
    alpha1Exact: alpha1,
    goldens,
    bigIntAvailable: comparison.bigIntAvailableOnBothSides,
    sampleSelectedExactMatch: comparison.sampleSelectedExactMatch,
    sampleSelectedDiffs: comparison.sampleSelectedDiffs,
    diagnosticDifferences: {
      powBitDiffs: comparison.samplePowBitDiffs,
      rawIndexDiffs: comparison.sampleRawIndexDiffs,
      clampedIndexDiffs: comparison.sampleClampedIndexDiffs,
    },
    hardGatesPassed,
  };
}
