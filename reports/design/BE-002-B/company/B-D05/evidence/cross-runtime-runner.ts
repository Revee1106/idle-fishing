// B-D05 portable cross-runtime deterministic verification runner.
// Zero Node-specific dependencies inside core verification functions so it can be
// embedded directly in Node, Cocos Creator Web, and WeChat MiniGame (iOS JSC / Android V8).
// NOT production code.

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
  powBits: string;
  powIsOne: boolean;
  scaledBits: string;
  rawIndex: number;
  clampedIndex: number;
  clampTriggered: boolean;
  weight: number;
}

export interface CrossRuntimeReport {
  schema: 'b-d05-cross-runtime-report-v1';
  runtimeLabel: string;
  rngOutcomes: CrossRuntimeRngOutcome[];
  sampleOutcomes: CrossRuntimeSampleOutcome[];
  summaryDigestHex: string;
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
      if (direct.u !== u) {
        throw new Error(`nextU53 mismatch on vector ${v.id} step ${i}`);
      }
      if (i === 0) firstU = u;
      lastU = u;
      xor32 = (xor32 ^ s1.value ^ s2.value) >>> 0;
      cur = s2.state;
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
    });
  }

  const digestInput = JSON.stringify({ rngOutcomes, sampleOutcomes });
  return {
    schema: 'b-d05-cross-runtime-report-v1',
    runtimeLabel,
    rngOutcomes,
    sampleOutcomes,
    summaryDigestHex: fnv1aAscii(digestInput),
  };
}

export function compareCrossRuntimeReports(
  baseline: CrossRuntimeReport,
  candidate: CrossRuntimeReport,
): {
  rngExactMatch: boolean;
  rngDiffs: Array<{ id: string; baseline: CrossRuntimeRngOutcome; candidate: CrossRuntimeRngOutcome }>;
  sampleBitExactMatch: boolean;
  sampleIndexExactMatch: boolean;
  samplePowBitDiffs: Array<{ id: string; baselinePowBits: string; candidatePowBits: string; baselineIdx: number; candidateIdx: number }>;
  sampleIndexDiffs: Array<{ id: string; baselineIdx: number; candidateIdx: number; baselineRaw: number; candidateRaw: number }>;
} {
  const rngDiffs: Array<{ id: string; baseline: CrossRuntimeRngOutcome; candidate: CrossRuntimeRngOutcome }> = [];
  for (let i = 0; i < baseline.rngOutcomes.length; i++) {
    const b = baseline.rngOutcomes[i]!;
    const c = candidate.rngOutcomes[i]!;
    if (JSON.stringify(b) !== JSON.stringify(c)) {
      rngDiffs.push({ id: b.id, baseline: b, candidate: c });
    }
  }
  const samplePowBitDiffs: Array<{ id: string; baselinePowBits: string; candidatePowBits: string; baselineIdx: number; candidateIdx: number }> = [];
  const sampleIndexDiffs: Array<{ id: string; baselineIdx: number; candidateIdx: number; baselineRaw: number; candidateRaw: number }> = [];
  for (let i = 0; i < baseline.sampleOutcomes.length; i++) {
    const b = baseline.sampleOutcomes[i]!;
    const c = candidate.sampleOutcomes[i]!;
    if (b.powBits !== c.powBits) {
      samplePowBitDiffs.push({
        id: b.id,
        baselinePowBits: b.powBits,
        candidatePowBits: c.powBits,
        baselineIdx: b.clampedIndex,
        candidateIdx: c.clampedIndex,
      });
    }
    if (b.clampedIndex !== c.clampedIndex || b.rawIndex !== c.rawIndex) {
      sampleIndexDiffs.push({
        id: b.id,
        baselineIdx: b.clampedIndex,
        candidateIdx: c.clampedIndex,
        baselineRaw: b.rawIndex,
        candidateRaw: c.rawIndex,
      });
    }
  }
  return {
    rngExactMatch: rngDiffs.length === 0,
    rngDiffs,
    sampleBitExactMatch: samplePowBitDiffs.length === 0 && sampleIndexDiffs.length === 0,
    sampleIndexExactMatch: sampleIndexDiffs.length === 0,
    samplePowBitDiffs,
    sampleIndexDiffs,
  };
}


