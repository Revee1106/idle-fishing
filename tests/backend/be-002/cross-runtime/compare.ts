/**
 * BE-002-B B-D05 v2/v3 report comparison, structure validation and hard gates.
 *
 * Diagnostic layer (powBits/powIsOne/scaledBits/rawIndex/clampedIndex/
 * clampTriggered/weight) may differ across libms. The final layer
 * (selectedAlgorithm/selectedIndex/selectedWeight) is the acceptance criterion.
 *
 * R1 revision:
 *  - the candidate report must be v3 and carry the 12 golden outcomes that the
 *    TARGET runtime actually executed; a v2 report is an old report and fails
 *    the complete hard gates;
 *  - the baseline and the candidate are both structurally verified;
 *  - the golden set is checked for exact count, IDs, order, duplicates,
 *    missing/extra rows, field types, input identity and index/weight range;
 *  - the gate reports PASS / REVIEW_REQUIRED / FAIL. REVIEW_REQUIRED means the
 *    hard gates passed but non-alpha=1 final results differ from the baseline;
 *    it is never auto-accepted. Diagnostic-only differences do not fail.
 */
import type {
  CrossRuntimeGoldenOutcome,
  CrossRuntimeGoldenVector,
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
// Structural validation (baseline and candidate)
// ---------------------------------------------------------------------------

const HEX_BITS = /^0x[0-9a-f]{16}$/;
const ALGORITHMS = new Set(['alpha1-bigint-exact', 'float-pow-clamped', 'alpha1-bigint-unavailable']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUint32(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 0xffffffff;
}

function isSafeUnit(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

function isWords(value: unknown): value is [number, number, number, number] {
  return Array.isArray(value) && value.length === 4 && value.every(isUint32);
}

function hexFloatBitsToNumber(bits: string): number {
  const view = new DataView(new ArrayBuffer(8));
  const clean = bits.startsWith('0x') ? bits.slice(2) : bits;
  view.setBigUint64(0, BigInt('0x' + clean));
  return view.getFloat64(0);
}

export interface ReportValidity {
  valid: boolean;
  issues: string[];
  hasGoldenEvidence: boolean;
  schema: string | null;
}

export interface ReportShapeOptions {
  readonly pack: CrossRuntimeVectorPack;
  readonly goldens: readonly CrossRuntimeGoldenVector[];
  /** Candidate reports must be v3 with a complete golden block. */
  readonly requireGoldenEvidence: boolean;
}

/**
 * Full structural validation of one report against the vector pack and the
 * frozen golden inputs: schema version, counts, IDs, duplicates, order,
 * required fields and types, algorithm identifiers, safe-integer and range
 * invariants for the final layer. Handles null/arrays/missing fields/wrong
 * types without throwing.
 */
export function validateReportShape(report: unknown, options: ReportShapeOptions): ReportValidity {
  const issues: string[] = [];
  if (!isRecord(report)) {
    return { valid: false, issues: ['report must be a plain object'], hasGoldenEvidence: false, schema: null };
  }
  const schema = typeof report.schema === 'string' ? report.schema : null;
  if (schema !== 'b-d05-cross-runtime-report-v2' && schema !== 'b-d05-cross-runtime-report-v3') {
    issues.push(`schema ${String(report.schema)}`);
  }
  if (options.requireGoldenEvidence && schema !== 'b-d05-cross-runtime-report-v3') {
    issues.push('candidate report must be v3 with target golden evidence');
  }
  if (typeof report.runtimeLabel !== 'string' || report.runtimeLabel.length === 0) issues.push('runtimeLabel');
  if (typeof report.summaryDigestHex !== 'string' || !/^[0-9a-f]{8}$/.test(report.summaryDigestHex)) {
    issues.push('summaryDigestHex');
  }
  const rng = report.rngOutcomes;
  const samples = report.sampleOutcomes;
  if (!Array.isArray(rng)) issues.push('rngOutcomes not an array');
  if (!Array.isArray(samples)) issues.push('sampleOutcomes not an array');
  const goldenOutcomes = report.goldenOutcomes;
  const hasGoldenEvidence = Array.isArray(goldenOutcomes);
  if (schema === 'b-d05-cross-runtime-report-v3' && !hasGoldenEvidence) {
    issues.push('v3 report is missing goldenOutcomes');
  }
  if (options.requireGoldenEvidence && !hasGoldenEvidence) {
    issues.push('target golden evidence is missing');
  }
  if (issues.length > 0) return { valid: false, issues, hasGoldenEvidence, schema };

  const rngList = rng as unknown[];
  const sampleList = samples as unknown[];
  if (rngList.length !== options.pack.rngVectors.length) {
    issues.push(`rng count ${rngList.length} != ${options.pack.rngVectors.length}`);
  }
  if (sampleList.length !== options.pack.sampleVectors.length) {
    issues.push(`sample count ${sampleList.length} != ${options.pack.sampleVectors.length}`);
  }

  const expectedRngIds = options.pack.rngVectors.map((vector) => vector.id);
  const seenRng = new Set<string>();
  rngList.forEach((item, index) => {
    if (!isRecord(item)) {
      issues.push(`rng[${index}] not an object`);
      return;
    }
    const id = item.id;
    if (typeof id !== 'string') issues.push(`rng[${index}].id`);
    else {
      if (seenRng.has(id)) issues.push(`rng duplicate ${id}`);
      seenRng.add(id);
      if (expectedRngIds[index] !== id) issues.push(`rng order at ${index}: ${id}`);
    }
    if (!isWords(item.initialWords)) issues.push(`rng ${String(id)} initialWords`);
    if (!isWords(item.finalWords)) issues.push(`rng ${String(id)} finalWords`);
    if (typeof item.firstU !== 'number' || !(item.firstU >= 0 && item.firstU < 1)) issues.push(`rng ${String(id)} firstU`);
    if (typeof item.lastU !== 'number' || !(item.lastU >= 0 && item.lastU < 1)) issues.push(`rng ${String(id)} lastU`);
    if (typeof item.firstUBits !== 'string' || !HEX_BITS.test(item.firstUBits)) issues.push(`rng ${String(id)} firstUBits`);
    if (typeof item.lastUBits !== 'string' || !HEX_BITS.test(item.lastUBits)) issues.push(`rng ${String(id)} lastUBits`);
    if (!isUint32(item.checksumXor32)) issues.push(`rng ${String(id)} checksumXor32`);
  });
  for (const vector of options.pack.rngVectors) {
    if (!seenRng.has(vector.id)) issues.push(`missing rng ${vector.id}`);
  }

  const sampleById = new Map(options.pack.sampleVectors.map((vector) => [vector.id, vector]));
  const expectedSampleIds = options.pack.sampleVectors.map((vector) => vector.id);
  const seenSamples = new Set<string>();
  sampleList.forEach((item, index) => {
    if (!isRecord(item)) {
      issues.push(`sample[${index}] not an object`);
      return;
    }
    const id = item.id;
    if (typeof id !== 'string') {
      issues.push(`sample[${index}].id`);
      return;
    }
    if (seenSamples.has(id)) issues.push(`sample duplicate ${id}`);
    seenSamples.add(id);
    if (expectedSampleIds[index] !== id) issues.push(`sample order at ${index}: ${id}`);
    const vector = sampleById.get(id);
    if (!vector) {
      issues.push(`sample extra ${id}`);
      return;
    }
    if (typeof item.category !== 'string') issues.push(`sample ${id} category`);
    if (typeof item.powBits !== 'string' || !HEX_BITS.test(item.powBits)) issues.push(`sample ${id} powBits`);
    if (typeof item.scaledBits !== 'string' || !HEX_BITS.test(item.scaledBits)) issues.push(`sample ${id} scaledBits`);
    if (typeof item.powIsOne !== 'boolean') issues.push(`sample ${id} powIsOne`);
    if (typeof item.rawIndex !== 'number' || !Number.isFinite(item.rawIndex)) issues.push(`sample ${id} rawIndex`);
    if (typeof item.clampedIndex !== 'number' || !Number.isFinite(item.clampedIndex)) issues.push(`sample ${id} clampedIndex`);
    if (typeof item.clampTriggered !== 'boolean') issues.push(`sample ${id} clampTriggered`);
    if (typeof item.weight !== 'number' || !Number.isFinite(item.weight)) issues.push(`sample ${id} weight`);
    if (typeof item.selectedAlgorithm !== 'string' || !ALGORITHMS.has(item.selectedAlgorithm)) {
      issues.push(`sample ${id} selectedAlgorithm`);
    }
    if (!isSafeUnit(item.selectedIndex)) {
      issues.push(`sample ${id} selectedIndex must be a safe integer`);
    } else if (item.selectedIndex < 0 || item.selectedIndex > vector.n - 1) {
      issues.push(`sample ${id} selectedIndex out of [0, n-1]`);
    }
    if (!isSafeUnit(item.selectedWeight)) {
      issues.push(`sample ${id} selectedWeight must be a safe integer`);
    } else {
      if (item.selectedWeight < vector.a || item.selectedWeight > vector.b) issues.push(`sample ${id} selectedWeight out of [a, b]`);
      if (isSafeUnit(item.selectedIndex) && item.selectedWeight !== vector.a + item.selectedIndex) {
        issues.push(`sample ${id} selectedWeight != a + selectedIndex`);
      }
    }
    const alpha = hexFloatBitsToNumber(vector.alphaBits);
    if (alpha === 1) {
      if (item.selectedAlgorithm !== 'alpha1-bigint-exact' && item.selectedAlgorithm !== 'alpha1-bigint-unavailable') {
        issues.push(`sample ${id} alpha=1 must use the exact algorithm identifier`);
      }
    } else {
      if (item.selectedAlgorithm !== 'float-pow-clamped') {
        issues.push(`sample ${id} non-alpha=1 must use the float-pow-clamped identifier`);
      }
      if (!isSafeUnit(item.clampedIndex)) {
        issues.push(`sample ${id} clampedIndex must be a safe integer`);
      } else {
        if (item.clampedIndex < 0 || item.clampedIndex > vector.n - 1) {
          issues.push(`sample ${id} clampedIndex out of [0, n-1]`);
        }
        if (item.weight !== vector.a + item.clampedIndex) {
          issues.push(`sample ${id} weight != a + clampedIndex`);
        }
      }
      if (item.selectedIndex !== item.clampedIndex) issues.push(`sample ${id} selectedIndex != clampedIndex`);
      if (item.selectedWeight !== item.weight) issues.push(`sample ${id} selectedWeight != weight`);
    }
  });
  for (const vector of options.pack.sampleVectors) {
    if (!seenSamples.has(vector.id)) issues.push(`missing sample ${vector.id}`);
  }

  if (options.goldens.length !== 12) issues.push(`golden input count ${options.goldens.length} != 12`);
  const expectedGoldenIds = options.goldens.map((golden) => golden.id);
  if (new Set(expectedGoldenIds).size !== expectedGoldenIds.length) issues.push('golden input IDs contain duplicates');
  if (hasGoldenEvidence) {
    const goldenList = goldenOutcomes as unknown[];
    if (options.requireGoldenEvidence || schema === 'b-d05-cross-runtime-report-v3') {
      if (goldenList.length !== options.goldens.length) {
        issues.push(`golden count ${goldenList.length} != ${options.goldens.length}`);
      }
      const goldenById = new Map(options.goldens.map((golden) => [golden.id, golden]));
      const seenGoldens = new Set<string>();
      goldenList.forEach((item, index) => {
        if (!isRecord(item)) {
          issues.push(`golden[${index}] not an object`);
          return;
        }
        const id = item.id;
        if (typeof id !== 'string') {
          issues.push(`golden[${index}].id`);
          return;
        }
        if (seenGoldens.has(id)) issues.push(`golden duplicate ${id}`);
        seenGoldens.add(id);
        if (expectedGoldenIds[index] !== id) issues.push(`golden order at ${index}: ${id}`);
        const input = goldenById.get(id);
        if (!input) {
          issues.push(`golden extra ${id}`);
          return;
        }
        if (item.a !== input.a || item.b !== input.b || item.n !== input.n) issues.push(`golden ${id} input identity`);
        if (item.alphaBits !== input.alphaBits || item.uBits !== input.uBits) issues.push(`golden ${id} bit identity`);
        if (item.j !== input.j) issues.push(`golden ${id} U53 identity`);
        if (item.selectedAlgorithm !== 'alpha1-bigint-exact') issues.push(`golden ${id} algorithm`);
        if (!isSafeUnit(item.selectedIndex)) {
          issues.push(`golden ${id} selectedIndex must be a safe integer`);
        } else if (item.selectedIndex < 0 || item.selectedIndex > input.n - 1) {
          issues.push(`golden ${id} selectedIndex out of [0, n-1]`);
        }
        if (!isSafeUnit(item.selectedWeight)) {
          issues.push(`golden ${id} selectedWeight must be a safe integer`);
        } else {
          if (item.selectedWeight < input.a || item.selectedWeight > input.b) issues.push(`golden ${id} selectedWeight out of [a, b]`);
          if (isSafeUnit(item.selectedIndex) && item.selectedWeight !== input.a + item.selectedIndex) {
            issues.push(`golden ${id} selectedWeight != a + selectedIndex`);
          }
        }
      });
      for (const golden of options.goldens) {
        if (!seenGoldens.has(golden.id)) issues.push(`missing golden ${golden.id}`);
      }
    }
  }
  return {
    valid: issues.length === 0,
    issues,
    hasGoldenEvidence,
    schema,
  };
}

// ---------------------------------------------------------------------------
// Golden completeness and exact comparison (consumes TARGET outcomes only)
// ---------------------------------------------------------------------------

export interface GoldenExpectation {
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

function u53ToJ(u: number): bigint {
  return BigInt(u * 9007199254740992);
}

/**
 * Complete 12-golden gate. The target outcomes must come from the target
 * runtime report; the comparator never re-runs the candidate algorithm in its
 * own environment. Requires exactly 12 frozen IDs in order and compares the
 * recorded algorithm/index/weight with the independent Python expectations.
 */
export function checkGoldenVectors(
  goldenInputs: readonly CrossRuntimeGoldenVector[],
  goldenExpectations: readonly GoldenExpectation[],
  targetOutcomes: readonly CrossRuntimeGoldenOutcome[] | undefined
): GoldenExactCheck {
  const failures: string[] = [];
  if (goldenInputs.length !== 12) failures.push(`golden input count ${goldenInputs.length} != 12`);
  if (goldenExpectations.length !== 12) failures.push(`golden expectation count ${goldenExpectations.length} != 12`);
  const inputIds = goldenInputs.map((golden) => golden.id);
  const expectationIds = goldenExpectations.map((expectation) => expectation.id);
  if (new Set(inputIds).size !== inputIds.length) failures.push('duplicate golden input IDs');
  if (new Set(expectationIds).size !== expectationIds.length) failures.push('duplicate golden expectation IDs');
  if (inputIds.length === expectationIds.length && inputIds.some((id, index) => expectationIds[index] !== id)) {
    failures.push('golden expectation IDs/order differ from the frozen inputs');
  }
  for (const id of inputIds) if (!expectationIds.includes(id)) failures.push(`missing expectation ${id}`);
  for (const id of expectationIds) if (!inputIds.includes(id)) failures.push(`extra expectation ${id}`);
  if (targetOutcomes === undefined) {
    failures.push('target golden evidence is missing');
    return { valid: false, checked: 0, failures };
  }
  if (targetOutcomes.length !== goldenInputs.length) {
    failures.push(`target golden count ${targetOutcomes.length} != ${goldenInputs.length}`);
  }
  const byId = new Map<string, CrossRuntimeGoldenOutcome>();
  for (const outcome of targetOutcomes) {
    if (byId.has(outcome.id)) failures.push(`target golden duplicate ${outcome.id}`);
    else byId.set(outcome.id, outcome);
  }
  const expectationById = new Map(goldenExpectations.map((expectation) => [expectation.id, expectation]));
  let checked = 0;
  goldenInputs.forEach((input, index) => {
    const outcome = byId.get(input.id);
    if (!outcome) {
      failures.push(`${input.id}: missing target outcome`);
      return;
    }
    if (targetOutcomes[index]?.id !== input.id) failures.push(`${input.id}: target order mismatch`);
    const expectation = expectationById.get(input.id);
    if (!expectation) {
      failures.push(`${input.id}: missing expectation`);
      return;
    }
    checked += 1;
    if (expectation.a !== input.a || expectation.b !== input.b || expectation.n !== input.n) {
      failures.push(`${input.id}: golden expectation a/b/n identity differs from the frozen input`);
    }
    if (expectation.alphaBits !== input.alphaBits || expectation.uBits !== input.uBits) {
      failures.push(`${input.id}: golden expectation alphaBits/uBits identity differs from the frozen input`);
    }
    if (expectation.j !== input.j) {
      failures.push(`${input.id}: golden expectation j identity differs from the frozen input`);
    }
    if (outcome.a !== input.a || outcome.b !== input.b || outcome.n !== input.n) failures.push(`${input.id}: input identity`);
    if (outcome.alphaBits !== input.alphaBits || outcome.uBits !== input.uBits) failures.push(`${input.id}: bit identity`);
    if (outcome.j !== input.j) failures.push(`${input.id}: U53 identity`);
    const alpha = hexFloatBitsToNumber(input.alphaBits);
    const u = hexFloatBitsToNumber(input.uBits);
    if (alpha !== 1) failures.push(`${input.id}: golden alpha must be exactly 1`);
    if (u53ToJ(u) !== BigInt(input.j)) failures.push(`${input.id}: U53 contract`);
    if (outcome.selectedAlgorithm !== 'alpha1-bigint-exact') failures.push(`${input.id}: algorithm ${outcome.selectedAlgorithm}`);
    if (outcome.selectedIndex !== expectation.exactIndex) {
      failures.push(`${input.id}: index ${outcome.selectedIndex} != ${expectation.exactIndex}`);
    }
    if (outcome.selectedWeight !== expectation.exactWeight) {
      failures.push(`${input.id}: weight ${outcome.selectedWeight} != ${expectation.exactWeight}`);
    }
    if (!Number.isSafeInteger(outcome.selectedIndex)) failures.push(`${input.id}: unsafe index`);
    if (!Number.isSafeInteger(outcome.selectedWeight)) failures.push(`${input.id}: unsafe weight`);
    if (outcome.selectedIndex < 0 || outcome.selectedIndex > input.n - 1) failures.push(`${input.id}: index range`);
    if (outcome.selectedWeight < input.a || outcome.selectedWeight > input.b) failures.push(`${input.id}: weight range`);
    if (outcome.selectedWeight !== input.a + outcome.selectedIndex) failures.push(`${input.id}: weight != a + index`);
  });
  for (const outcome of targetOutcomes) {
    if (!inputIds.includes(outcome.id)) failures.push(`target golden extra ${outcome.id}`);
  }
  return { valid: failures.length === 0, checked, failures };
}

// ---------------------------------------------------------------------------
// alpha=1 sample-vector exactness
// ---------------------------------------------------------------------------

export interface Alpha1ExactCheck {
  valid: boolean;
  checked: number;
  failures: string[];
}

/** Every alpha === 1 sample vector must use the exact integer path and match the reference. */
export function checkAlpha1Exact(pack: CrossRuntimeVectorPack, report: CrossRuntimeReport): Alpha1ExactCheck {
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

// ---------------------------------------------------------------------------
// Gate evaluation
// ---------------------------------------------------------------------------

export type OverallStatus = 'PASS' | 'REVIEW_REQUIRED' | 'FAIL';

export interface D05GateResult {
  /** Candidate report structurally valid (v3 + golden evidence). */
  schemaValid: boolean;
  /** Baseline report structurally valid (v2 reference or v3). */
  baselineValid: boolean;
  candidateIssues: string[];
  baselineIssues: string[];
  structureValid: boolean;
  rngExactMatch: boolean;
  alpha1Exact: Alpha1ExactCheck;
  baselineAlpha1Exact: Alpha1ExactCheck;
  goldens: GoldenExactCheck;
  bigIntAvailable: boolean;
  sampleSelectedExactMatch: boolean;
  sampleSelectedDiffs: CrossRuntimeComparison['sampleSelectedDiffs'];
  diagnosticDifferences: {
    powBitDiffs: CrossRuntimeComparison['samplePowBitDiffs'];
    rawIndexDiffs: CrossRuntimeComparison['sampleRawIndexDiffs'];
    clampedIndexDiffs: CrossRuntimeComparison['sampleClampedIndexDiffs'];
  };
  hardGatesPassed: boolean;
  /**
   * PASS: hard gates passed and the final layer matches the baseline.
   * REVIEW_REQUIRED: hard gates passed but non-alpha=1 final results differ
   * (each difference must be adjudicated; never auto-accepted).
   * FAIL: any hard gate failed.
   */
  overallStatus: OverallStatus;
}

function emptyComparison(): CrossRuntimeComparison {
  const emptyStructure: StructuralCheckResult = {
    valid: false,
    countMatch: false,
    baselineDuplicates: [],
    candidateDuplicates: [],
    missingIds: [],
    extraIds: [],
    orderMismatchIds: [],
  };
  return {
    structureValid: false,
    rngStructure: emptyStructure,
    sampleStructure: emptyStructure,
    rngExactMatch: false,
    rngDiffs: [],
    sampleDiagnosticBitExactMatch: false,
    sampleRawIndexExactMatch: false,
    sampleClampedIndexExactMatch: false,
    samplePowBitDiffs: [],
    sampleRawIndexDiffs: [],
    sampleClampedIndexDiffs: [],
    sampleSelectedExactMatch: false,
    sampleSelectedDiffs: [],
    bigIntAvailableOnBothSides: false,
  };
}

export function evaluateD05Gates(args: {
  pack: CrossRuntimeVectorPack;
  baseline: unknown;
  candidate: unknown;
  goldens: readonly CrossRuntimeGoldenVector[];
  goldenExpectations: readonly GoldenExpectation[];
}): D05GateResult {
  const baselineValidity = validateReportShape(args.baseline, {
    pack: args.pack,
    goldens: args.goldens,
    requireGoldenEvidence: false,
  });
  const candidateValidity = validateReportShape(args.candidate, {
    pack: args.pack,
    goldens: args.goldens,
    requireGoldenEvidence: true,
  });
  const base = args.baseline as CrossRuntimeReport | null;
  const cand = args.candidate as CrossRuntimeReport | null;
  const canCompare = baselineValidity.valid && candidateValidity.valid && base !== null && cand !== null;
  const comparison = canCompare ? compareCrossRuntimeReports(base, cand) : emptyComparison();
  const alpha1Exact = canCompare && cand !== null
    ? checkAlpha1Exact(args.pack, cand)
    : { valid: false, checked: 0, failures: ['candidate report is not structurally valid'] };
  const baselineAlpha1Exact = canCompare && base !== null
    ? checkAlpha1Exact(args.pack, base)
    : { valid: false, checked: 0, failures: ['baseline report is not structurally valid'] };
  const goldens: GoldenExactCheck = canCompare
    ? checkGoldenVectors(args.goldens, args.goldenExpectations, cand.goldenOutcomes)
    : {
        valid: false,
        checked: 0,
        failures: [
          ...baselineValidity.issues.map((issue) => `baseline report structure: ${issue}`),
          ...candidateValidity.issues.map((issue) => `candidate report structure: ${issue}`),
        ],
      };
  const hardGatesPassed =
    baselineValidity.valid &&
    candidateValidity.valid &&
    comparison.structureValid &&
    comparison.rngExactMatch &&
    alpha1Exact.valid &&
    baselineAlpha1Exact.valid &&
    goldens.valid &&
    comparison.bigIntAvailableOnBothSides;
  const overallStatus: OverallStatus = !hardGatesPassed
    ? 'FAIL'
    : comparison.sampleSelectedExactMatch
      ? 'PASS'
      : 'REVIEW_REQUIRED';
  return {
    schemaValid: candidateValidity.valid,
    baselineValid: baselineValidity.valid,
    candidateIssues: candidateValidity.issues,
    baselineIssues: baselineValidity.issues,
    structureValid: comparison.structureValid,
    rngExactMatch: comparison.rngExactMatch,
    alpha1Exact,
    baselineAlpha1Exact,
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
    overallStatus,
  };
}

// ---------------------------------------------------------------------------
// Portable core math report comparison (R1-04)
// ---------------------------------------------------------------------------

import type { CoreMathGoldenInput, MathExpectation, TextExpectation } from './runner.ts';

export interface CoreMathComparison {
  valid: boolean;
  issues: string[];
  checked: {
    ratio: number;
    ratioInvalid: number;
    curve: number;
    curveInvalid: number;
    quant: number;
    work: number;
    actionRate: number;
    completion: number;
    integrations: number;
    schedules: number;
    scheduleSlices: number;
  };
}

const NAT_TEXT = /^(0|[1-9][0-9]*)$/;

function normBits(value: string): string {
  return value.startsWith('0x') ? value.slice(2) : value;
}

function sectionOf(report: Record<string, unknown>, key: string, issues: string[]): unknown[] | null {
  const value = report[key];
  if (!Array.isArray(value)) {
    issues.push(`${key} is not an array`);
    return null;
  }
  return value;
}

function checkIds<T extends { id: string }>(
  section: string,
  outcomes: readonly unknown[],
  inputs: readonly T[],
  issues: string[]
): Map<string, Record<string, unknown>> {
  const byId = new Map<string, Record<string, unknown>>();
  if (outcomes.length !== inputs.length) issues.push(`${section} count ${outcomes.length} != ${inputs.length}`);
  outcomes.forEach((item, index) => {
    if (!isRecord(item)) {
      issues.push(`${section}[${index}] not an object`);
      return;
    }
    const id = item.id;
    if (typeof id !== 'string') {
      issues.push(`${section}[${index}].id`);
      return;
    }
    if (byId.has(id)) issues.push(`${section} duplicate ${id}`);
    byId.set(id, item);
    if (inputs[index]?.id !== id) issues.push(`${section} order at ${index}: ${id}`);
  });
  for (const input of inputs) {
    if (!byId.has(input.id)) issues.push(`${section} missing ${input.id}`);
  }
  return byId;
}

export function compareCoreMathReport(report: unknown, input: CoreMathGoldenInput): CoreMathComparison {
  const issues: string[] = [];
  const checked = {
    ratio: 0,
    ratioInvalid: 0,
    curve: 0,
    curveInvalid: 0,
    quant: 0,
    work: 0,
    actionRate: 0,
    completion: 0,
    integrations: 0,
    schedules: 0,
    scheduleSlices: 0,
  };
  if (!isRecord(report)) {
    return { valid: false, issues: ['report must be a plain object'], checked };
  }
  if (report.schema !== 'be002-core-math-report-v2') issues.push(`schema ${String(report.schema)}`);
  if (typeof report.runtimeLabel !== 'string' || report.runtimeLabel.length === 0) issues.push('runtimeLabel');
  if (input.schema !== 'be002-core-math-golden-input-v2') issues.push(`input schema ${String(input.schema)}`);
  if (issues.length > 0) return { valid: false, issues, checked };

  const checkValueOrFault = (
    section: string,
    outcomes: readonly unknown[],
    inputs: ReadonlyArray<{ id: string; expect: MathExpectation }>,
    counter: 'ratio' | 'ratioInvalid' | 'curve' | 'curveInvalid'
  ): void => {
    const byId = checkIds(section, outcomes, inputs, issues);
    for (const vector of inputs) {
      const outcome = byId.get(vector.id);
      if (!outcome) continue;
      checked[counter] += 1;
      if (vector.expect.kind === 'value') {
        if (outcome.kind !== 'value') issues.push(`${section} ${vector.id} expected a value`);
        else if (outcome.kind === 'value' && (typeof outcome.bits !== 'string' || normBits(outcome.bits) !== normBits(vector.expect.bits))) {
          issues.push(`${section} ${vector.id} bits ${String(outcome.bits)} != ${vector.expect.bits}`);
        }
      } else {
        if (outcome.kind !== 'fault') issues.push(`${section} ${vector.id} expected a fault`);
        else if (outcome.kind === 'fault' && outcome.code !== vector.expect.code) {
          issues.push(`${section} ${vector.id} fault ${String(outcome.code)} != ${vector.expect.code}`);
        }
      }
    }
  };

  const checkTextOrFault = (
    section: string,
    outcomes: readonly unknown[],
    inputs: ReadonlyArray<{ id: string; expect: TextExpectation }>,
    counter: 'quant' | 'work' | 'actionRate'
  ): void => {
    const byId = checkIds(section, outcomes, inputs, issues);
    for (const vector of inputs) {
      const outcome = byId.get(vector.id);
      if (!outcome) continue;
      checked[counter] += 1;
      if (vector.expect.kind === 'value') {
        if (outcome.kind !== 'value') issues.push(`${section} ${vector.id} expected a value`);
        else if (outcome.kind === 'value' && (typeof outcome.text !== 'string' || outcome.text !== vector.expect.text)) {
          issues.push(`${section} ${vector.id} text ${String(outcome.text)} != ${vector.expect.text}`);
        }
        if (outcome.kind === 'value' && (typeof outcome.text !== 'string' || !NAT_TEXT.test(outcome.text))) {
          issues.push(`${section} ${vector.id} text is not a canonical Nat`);
        }
      } else {
        if (outcome.kind !== 'fault') issues.push(`${section} ${vector.id} expected a fault`);
        else if (outcome.kind === 'fault' && outcome.code !== vector.expect.code) {
          issues.push(`${section} ${vector.id} fault ${String(outcome.code)} != ${vector.expect.code}`);
        }
      }
    }
  };

  const ratioSection = sectionOf(report, 'ratio', issues);
  if (ratioSection) checkValueOrFault('ratio', ratioSection, input.ratio, 'ratio');
  const ratioInvalidSection = sectionOf(report, 'ratioInvalid', issues);
  if (ratioInvalidSection) checkValueOrFault('ratioInvalid', ratioInvalidSection, input.ratioInvalid, 'ratioInvalid');
  const curveSection = sectionOf(report, 'curve', issues);
  if (curveSection) checkValueOrFault('curve', curveSection, input.curveQueries, 'curve');
  const curveInvalidSection = sectionOf(report, 'curveInvalid', issues);
  if (curveInvalidSection) checkValueOrFault('curveInvalid', curveInvalidSection, input.curveInvalid, 'curveInvalid');
  const quantSection = sectionOf(report, 'quant', issues);
  if (quantSection) checkTextOrFault('quant', quantSection, input.quant, 'quant');
  const workSection = sectionOf(report, 'work', issues);
  if (workSection) checkTextOrFault('work', workSection, input.work, 'work');
  const actionRateSection = sectionOf(report, 'actionRate', issues);
  if (actionRateSection) {
    const byId = checkIds('actionRate', actionRateSection, input.actionRate, issues);
    for (const vector of input.actionRate) {
      const outcome = byId.get(vector.id);
      if (!outcome) continue;
      checked.actionRate += 1;
      if (vector.expect.kind === 'value') {
        if (outcome.kind !== 'value') issues.push(`actionRate ${vector.id} expected a value`);
        else if (outcome.kind === 'value' && (typeof outcome.text !== 'string' || outcome.text !== vector.expect.text)) {
          issues.push(`actionRate ${vector.id} text ${String(outcome.text)} != ${vector.expect.text}`);
        }
      } else {
        if (outcome.kind !== 'fault') issues.push(`actionRate ${vector.id} expected a fault`);
        else if (outcome.kind === 'fault' && outcome.code !== vector.expect.code) {
          issues.push(`actionRate ${vector.id} fault ${String(outcome.code)} != ${vector.expect.code}`);
        }
      }
    }
  }

  const completionSection = sectionOf(report, 'completion', issues);
  if (completionSection) {
    const byId = checkIds('completion', completionSection, input.completion, issues);
    for (const vector of input.completion) {
      const outcome = byId.get(vector.id);
      if (!outcome) continue;
      checked.completion += 1;
      if (vector.expect.kind === 'value') {
        if (outcome.kind !== 'value') issues.push(`completion ${vector.id} expected a value`);
        else if (outcome.kind === 'value') {
          const value = outcome.value;
          if (value !== null && (typeof value !== 'number' || !Number.isSafeInteger(value))) {
            issues.push(`completion ${vector.id} value must be null or a safe integer`);
          } else if (value !== vector.expect.value) {
            issues.push(`completion ${vector.id} value ${String(value)} != ${String(vector.expect.value)}`);
          }
        }
      } else {
        if (outcome.kind !== 'fault') issues.push(`completion ${vector.id} expected a fault`);
        else if (outcome.kind === 'fault' && outcome.code !== vector.expect.code) {
          issues.push(`completion ${vector.id} fault ${String(outcome.code)} != ${vector.expect.code}`);
        }
      }
    }
  }

  const integrationSection = sectionOf(report, 'integrations', issues);
  if (integrationSection) {
    const byId = checkIds('integrations', integrationSection, input.integrations, issues);
    for (const vector of input.integrations) {
      const outcome = byId.get(vector.id);
      if (!outcome) continue;
      checked.integrations += 1;
      if (vector.expect.kind === 'value') {
        if (outcome.kind !== 'value') issues.push(`integrations ${vector.id} expected a value`);
        else if (outcome.kind === 'value') {
          if (typeof outcome.done !== 'string' || !NAT_TEXT.test(outcome.done)) issues.push(`integrations ${vector.id} done is not a Nat`);
          if (outcome.done !== vector.expect.done) issues.push(`integrations ${vector.id} done ${String(outcome.done)} != ${vector.expect.done}`);
          if (outcome.completedAtMs !== null && (typeof outcome.completedAtMs !== 'number' || !Number.isSafeInteger(outcome.completedAtMs))) {
            issues.push(`integrations ${vector.id} completedAtMs must be null or a safe integer`);
          } else if (outcome.completedAtMs !== vector.expect.completedAtMs) {
            issues.push(`integrations ${vector.id} completedAtMs ${String(outcome.completedAtMs)} != ${String(vector.expect.completedAtMs)}`);
          }
          if (typeof outcome.reachedRequired !== 'boolean') issues.push(`integrations ${vector.id} reachedRequired type`);
          else if (outcome.reachedRequired !== vector.expect.reachedRequired) {
            issues.push(`integrations ${vector.id} reachedRequired ${String(outcome.reachedRequired)} != ${String(vector.expect.reachedRequired)}`);
          }
        }
      } else {
        if (outcome.kind !== 'fault') issues.push(`integrations ${vector.id} expected a fault`);
        else if (outcome.kind === 'fault' && outcome.code !== vector.expect.code) {
          issues.push(`integrations ${vector.id} fault ${String(outcome.code)} != ${vector.expect.code}`);
        }
      }
    }
  }

  const checkSchedules = (
    section: 'schedules' | 'scheduleSlices',
    outcomes: readonly unknown[],
    inputs: CoreMathGoldenInput['schedules']
  ): void => {
    const byId = checkIds(section, outcomes, inputs, issues);
    for (const vector of inputs) {
      const outcome = byId.get(vector.id);
      if (!outcome) continue;
      checked[section] += 1;
      if (typeof outcome.done !== 'string' || !NAT_TEXT.test(outcome.done)) issues.push(`${section} ${vector.id} done is not a Nat`);
      if (outcome.done !== vector.expect.done) issues.push(`${section} ${vector.id} done ${String(outcome.done)} != ${vector.expect.done}`);
      if (outcome.first !== null && (typeof outcome.first !== 'number' || !Number.isSafeInteger(outcome.first))) {
        issues.push(`${section} ${vector.id} first must be null or a safe integer`);
      } else if (outcome.first !== vector.expect.first) {
        issues.push(`${section} ${vector.id} first ${String(outcome.first)} != ${String(vector.expect.first)}`);
      }
    }
  };
  const scheduleSection = sectionOf(report, 'schedules', issues);
  if (scheduleSection) checkSchedules('schedules', scheduleSection, input.schedules);
  const sliceSection = sectionOf(report, 'scheduleSlices', issues);
  if (sliceSection) checkSchedules('scheduleSlices', sliceSection, input.scheduleSlices);

  return { valid: issues.length === 0, issues, checked };
}
