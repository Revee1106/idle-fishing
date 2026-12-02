// B-D05 portable cross-runtime deterministic verification runner (R1).
// Zero Node-specific dependencies inside core verification functions so it can be
// embedded directly in Node, Cocos Creator Web, and WeChat MiniGame (iOS JSC / Android V8).
// NOT production code.
//
// NOTE: `summaryDigestHex` is ONLY a quick visual fingerprint and MUST NOT replace
// per-vector structural + field-by-field comparison via `compareCrossRuntimeReports`.

import {
  deriveStreamWords,
  next32,
  nextU53,
  u53FromTwoNext32,
  type MutableRngWords,
} from '../../../../../../packages/game-core/src/random/xoshiro.ts';

export interface CrossRuntimeRngVector {
  id: string;
  kind: 'derive_and_draw' | 'constructed_state';
  rootSeed?: number;
  streamName?: string;
  steps?: number;
  initialWords?: [number, number, number, number];
}

export interface CrossRuntimeSampleVector {
  id: string;
  category: string;
  a: number;
  b: number;
  n: number;
  alpha: number;
  alphaBits: string;
  uBits: string;
  uJ: string;
  note: string;
}

export interface CrossRuntimeVectorPack {
  schema: 'b-d05-cross-runtime-v1';
  generatedBy: string;
  rngVectors: CrossRuntimeRngVector[];
  sampleVectors: CrossRuntimeSampleVector[];
}

export interface CrossRuntimeRngOutcome {
  id: string;
  initialWords: [number, number, number, number];
  finalWords: [number, number, number, number];
  firstU: number;
  firstUBits: string;
  lastU: number;
  lastUBits: string;
  checksumXor32: number;
}

export interface CrossRuntimeSampleOutcome {
  id: string;
  category: string;
  /** Diagnostic: raw binary64 pow(u, alpha) as computed by this runtime. */
  powBits: string;
  powIsOne: boolean;
  /** Diagnostic: raw binary64 n * pow(u, alpha). */
  scaledBits: string;
  rawIndex: number;
  clampedIndex: number;
  clampTriggered: boolean;
  /** Diagnostic: a + clampedIndex (the pre-freeze float expression). */
  weight: number;
  /**
   * FINAL frozen algorithm (option C): 'alpha1-bigint-exact' when alpha === 1,
   * otherwise 'float-pow-clamped'. 'alpha1-bigint-unavailable' is reported when
   * a runtime lacks BigInt; that is a production-hardware gate, not a pass.
   */
  selectedAlgorithm: 'alpha1-bigint-exact' | 'float-pow-clamped' | 'alpha1-bigint-unavailable';
  /** FINAL selected bucket index for the frozen algorithm. */
  selectedIndex: number;
  /** FINAL selected weight a + selectedIndex. */
  selectedWeight: number;
}

export interface CrossRuntimeReport {
  schema: 'b-d05-cross-runtime-report-v2';
  runtimeLabel: string;
  rngOutcomes: CrossRuntimeRngOutcome[];
  sampleOutcomes: CrossRuntimeSampleOutcome[];
  /** Quick visual fingerprint only; NEVER replaces per-vector comparison. */
  summaryDigestHex: string;
}

const POW2_53 = 9007199254740992; // 2^53

/**
 * Option C final selection, kept byte-for-byte portable (no Node APIs).
 * alpha === 1 uses exact integer arithmetic on the U53 lattice value
 * j = u * 2^53, so the bucket index is exact for every legal n.
 */
export function selectFrozenIndex(
  a: number,
  n: number,
  alpha: number,
  u: number,
  diagnosticClampedIndex: number,
): Pick<CrossRuntimeSampleOutcome, 'selectedAlgorithm' | 'selectedIndex' | 'selectedWeight'> {
  if (alpha === 1) {
    if (typeof BigInt !== 'function') {
      return { selectedAlgorithm: 'alpha1-bigint-unavailable', selectedIndex: -1, selectedWeight: Number.NaN };
    }
    const j = BigInt(u * POW2_53);
    const index = Number((BigInt(n) * j) >> 53n);
    return { selectedAlgorithm: 'alpha1-bigint-exact', selectedIndex: index, selectedWeight: a + index };
  }
  return { selectedAlgorithm: 'float-pow-clamped', selectedIndex: diagnosticClampedIndex, selectedWeight: a + diagnosticClampedIndex };
}

const F64_DV = new DataView(new ArrayBuffer(8));

function floatToHexBE(x: number): string {
  F64_DV.setFloat64(0, x, false);
  const hi = F64_DV.getUint32(0, false);
  const lo = F64_DV.getUint32(4, false);
  return '0x' + hi.toString(16).padStart(8, '0') + lo.toString(16).padStart(8, '0');
}

function hexBEToFloat(hex: string): number {
  const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
  const hi = parseInt(clean.slice(0, 8), 16) >>> 0;
  const lo = parseInt(clean.slice(8, 16), 16) >>> 0;
  F64_DV.setUint32(0, hi, false);
  F64_DV.setUint32(4, lo, false);
  return F64_DV.getFloat64(0, false);
}

/** Portable FNV-1a 32-bit digest over ASCII text (no crypto dependency). */
function fnv1aAscii(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h = (h ^ (text.charCodeAt(i) & 0xff)) >>> 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function wordsEqual(a: readonly number[], b: readonly number[]): boolean {
  return a.length === 4 && b.length === 4 && a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
}

export function runCrossRuntimeSuite(
  pack: CrossRuntimeVectorPack,
  runtimeLabel: string,
): CrossRuntimeReport {
  const rngOutcomes: CrossRuntimeRngOutcome[] = [];
  for (const v of pack.rngVectors) {
    let words: MutableRngWords;
    if (v.kind === 'derive_and_draw') {
      words = deriveStreamWords(v.rootSeed!, v.streamName!);
    } else {
      words = [...v.initialWords!] as MutableRngWords;
    }
    const initCopy: [number, number, number, number] = [words[0], words[1], words[2], words[3]];
    const steps = v.steps ?? 1;
    let firstU = 0;
    let lastU = 0;
    let xor32 = 0;
    let cur = words;
    for (let i = 0; i < steps; i++) {
      const s1 = next32(cur);
      const s2 = next32(s1.state);
      const u = u53FromTwoNext32(s1.value, s2.value);
      const direct = nextU53(cur);
      if (!Object.is(direct.u, u)) {
        throw new Error(`nextU53 u mismatch on vector ${v.id} step ${i}`);
      }
      if (!wordsEqual(direct.state, s2.state)) {
        throw new Error(
          `nextU53 final state mismatch on vector ${v.id} step ${i}: ` +
            `direct=${JSON.stringify(direct.state)} vs twoNext32=${JSON.stringify(s2.state)}`,
        );
      }
      if (i === 0) firstU = u;
      lastU = u;
      xor32 = (xor32 ^ s1.value ^ s2.value) >>> 0;
      cur = direct.state;
    }
    rngOutcomes.push({
      id: v.id,
      initialWords: initCopy,
      finalWords: [cur[0], cur[1], cur[2], cur[3]],
      firstU,
      firstUBits: floatToHexBE(firstU),
      lastU,
      lastUBits: floatToHexBE(lastU),
      checksumXor32: xor32,
    });
  }

  const sampleOutcomes: CrossRuntimeSampleOutcome[] = [];
  for (const s of pack.sampleVectors) {
    const alpha = hexBEToFloat(s.alphaBits);
    const u = hexBEToFloat(s.uBits);
    const powVal = Math.pow(u, alpha);
    const scaledVal = s.n * powVal;
    const rawIndex = Math.floor(scaledVal);
    const clampedIndex = Math.min(s.n - 1, Math.max(0, rawIndex));
    const selected = selectFrozenIndex(s.a, s.n, alpha, u, clampedIndex);
    sampleOutcomes.push({
      id: s.id,
      category: s.category,
      powBits: floatToHexBE(powVal),
      powIsOne: powVal === 1,
      scaledBits: floatToHexBE(scaledVal),
      rawIndex,
      clampedIndex,
      clampTriggered: rawIndex !== clampedIndex,
      weight: s.a + clampedIndex,
      selectedAlgorithm: selected.selectedAlgorithm,
      selectedIndex: selected.selectedIndex,
      selectedWeight: selected.selectedWeight,
    });
  }

  const digestInput = JSON.stringify({ rngOutcomes, sampleOutcomes });
  return {
    schema: 'b-d05-cross-runtime-report-v2',
    runtimeLabel,
    rngOutcomes,
    sampleOutcomes,
    summaryDigestHex: fnv1aAscii(digestInput),
  };
}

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
  candidate: readonly T[],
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
  for (const id of baseMap.keys()) {
    if (!candMap.has(id)) missingIds.push(id);
  }
  const extraIds: string[] = [];
  for (const id of candMap.keys()) {
    if (!baseMap.has(id)) extraIds.push(id);
  }

  const countMatch = baseline.length === candidate.length;
  const orderMismatchIds: Array<{ index: number; baselineId: string; candidateId: string }> = [];
  const minLen = Math.min(baseline.length, candidate.length);
  for (let i = 0; i < minLen; i++) {
    if (baseline[i]!.id !== candidate[i]!.id) {
      orderMismatchIds.push({ index: i, baselineId: baseline[i]!.id, candidateId: candidate[i]!.id });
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
  /** Diagnostics only (raw binary64 expression); libm differences are expected here. */
  sampleDiagnosticBitExactMatch: boolean;
  sampleBitExactMatch: boolean;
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
  /** FINAL frozen-algorithm results; these are the acceptance criterion. */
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
  /** True when neither runtime reported the BigInt path as unavailable. */
  bigIntAvailableOnBothSides: boolean;
}

/**
 * Per-vector comparison between baseline and candidate runtime reports.
 * Explicitly verifies vector counts, IDs, duplicates, missing/extra items, and separates
 * (a) raw float diagnostics, which MAY differ across libms, from
 * (b) the final frozen-algorithm selection, which is the acceptance criterion.
 * An S01 diagnostic jump alone must not be reported as an option-C failure.
 */
export function compareCrossRuntimeReports(
  baseline: CrossRuntimeReport,
  candidate: CrossRuntimeReport,
): CrossRuntimeComparison {
  const rngStruct = checkIdStructure(baseline.rngOutcomes, candidate.rngOutcomes);
  const smpStruct = checkIdStructure(baseline.sampleOutcomes, candidate.sampleOutcomes);
  const structureValid = rngStruct.check.valid && smpStruct.check.valid;

  const rngDiffs: CrossRuntimeComparison['rngDiffs'] = [];
  for (const [id, b] of rngStruct.baseMap.entries()) {
    const c = rngStruct.candMap.get(id);
    if (!c) continue;
    if (JSON.stringify(b) !== JSON.stringify(c)) {
      rngDiffs.push({ id, baseline: b, candidate: c });
    }
  }

  const samplePowBitDiffs: CrossRuntimeComparison['samplePowBitDiffs'] = [];
  const sampleRawIndexDiffs: CrossRuntimeComparison['sampleRawIndexDiffs'] = [];
  const sampleClampedIndexDiffs: CrossRuntimeComparison['sampleClampedIndexDiffs'] = [];
  const sampleSelectedDiffs: CrossRuntimeComparison['sampleSelectedDiffs'] = [];
  let bigIntAvailableOnBothSides = true;
  for (const [id, b] of smpStruct.baseMap.entries()) {
    const c = smpStruct.candMap.get(id);
    if (!c) continue;
    if (b.powBits !== c.powBits || b.scaledBits !== c.scaledBits) {
      samplePowBitDiffs.push({
        id,
        baselinePowBits: b.powBits,
        candidatePowBits: c.powBits,
        baselineRawIdx: b.rawIndex,
        candidateRawIdx: c.rawIndex,
        baselineClampedIdx: b.clampedIndex,
        candidateClampedIdx: c.clampedIndex,
      });
    }
    if (b.rawIndex !== c.rawIndex) {
      sampleRawIndexDiffs.push({ id, baselineRawIdx: b.rawIndex, candidateRawIdx: c.rawIndex });
    }
    if (b.clampedIndex !== c.clampedIndex || b.weight !== c.weight) {
      sampleClampedIndexDiffs.push({
        id,
        baselineClampedIdx: b.clampedIndex,
        candidateClampedIdx: c.clampedIndex,
      });
    }
    if (
      b.selectedAlgorithm !== c.selectedAlgorithm ||
      b.selectedIndex !== c.selectedIndex ||
      b.selectedWeight !== c.selectedWeight
    ) {
      sampleSelectedDiffs.push({
        id,
        baselineAlgorithm: b.selectedAlgorithm,
        candidateAlgorithm: c.selectedAlgorithm,
        baselineSelectedIdx: b.selectedIndex,
        candidateSelectedIdx: c.selectedIndex,
        baselineSelectedWeight: b.selectedWeight,
        candidateSelectedWeight: c.selectedWeight,
      });
    }
    if (b.selectedAlgorithm === 'alpha1-bigint-unavailable' || c.selectedAlgorithm === 'alpha1-bigint-unavailable') {
      bigIntAvailableOnBothSides = false;
    }
  }

  const diagnosticMatch =
    samplePowBitDiffs.length === 0 &&
    sampleRawIndexDiffs.length === 0 &&
    sampleClampedIndexDiffs.length === 0;

  return {
    structureValid,
    rngStructure: rngStruct.check,
    sampleStructure: smpStruct.check,
    rngExactMatch: rngStruct.check.valid && rngDiffs.length === 0,
    rngDiffs,
    sampleDiagnosticBitExactMatch: smpStruct.check.valid && diagnosticMatch,
    sampleBitExactMatch: smpStruct.check.valid && diagnosticMatch,
    sampleRawIndexExactMatch: smpStruct.check.valid && sampleRawIndexDiffs.length === 0,
    sampleClampedIndexExactMatch: smpStruct.check.valid && sampleClampedIndexDiffs.length === 0,
    samplePowBitDiffs,
    sampleRawIndexDiffs,
    sampleClampedIndexDiffs,
    sampleSelectedExactMatch: smpStruct.check.valid && sampleSelectedDiffs.length === 0,
    sampleSelectedDiffs,
    bigIntAvailableOnBothSides,
  };
}
