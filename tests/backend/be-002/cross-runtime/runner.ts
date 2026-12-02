/**
 * BE-002-B portable cross-runtime deterministic verification runner.
 *
 * The verification functions below use only production game-core modules and
 * plain JSON in/out; they contain no Node, Cocos or WeChat APIs, so the same
 * code can later run in Cocos Creator Web and WeChat MiniGame with the same
 * vector files. Node-only file IO lives in run-node.mjs.
 *
 * NOTE: `summaryDigestHex` is only a quick visual fingerprint and never
 * replaces per-vector structural + field-by-field comparison.
 *
 * B-D05 scheme C sampling below (`selectFrozenIndex`) is a TEST-SIDE candidate
 * algorithm validation asset. The production M05 weight sampler does not exist
 * yet (IF-004/M05, G2-01 NOT_RUN); `weightDraw` is unrelated to this mapping.
 */
import type { Piecewise } from '@idle-fishing/contracts';
import { lerpCurve, ratio, roundMicro } from '../../../../packages/game-core/src/math/index.ts';
import { completionTimeMs, integrateWork } from '../../../../packages/game-core/src/time/index.ts';
import {
  deriveStreamWords,
  next32,
  nextU53,
  u53FromTwoNext32,
  type MutableRngWords,
} from '../../../../packages/game-core/src/random/xoshiro.ts';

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
  /** FINAL frozen scheme C result (acceptance criterion). */
  selectedAlgorithm: 'alpha1-bigint-exact' | 'float-pow-clamped' | 'alpha1-bigint-unavailable';
  selectedIndex: number;
  selectedWeight: number;
}

export interface CrossRuntimeReport {
  schema: 'b-d05-cross-runtime-report-v2';
  runtimeLabel: string;
  rngOutcomes: CrossRuntimeRngOutcome[];
  sampleOutcomes: CrossRuntimeSampleOutcome[];
  summaryDigestHex: string;
}

const POW2_53 = 9007199254740992;

export function selectFrozenIndex(
  a: number,
  n: number,
  alpha: number,
  u: number,
  diagnosticClampedIndex: number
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

const F64_VIEW = new DataView(new ArrayBuffer(8));

export function floatToHexBE(x: number): string {
  F64_VIEW.setFloat64(0, x, false);
  const hi = F64_VIEW.getUint32(0, false);
  const lo = F64_VIEW.getUint32(4, false);
  return '0x' + hi.toString(16).padStart(8, '0') + lo.toString(16).padStart(8, '0');
}

export function hexBEToFloat(hex: string): number {
  const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
  const hi = parseInt(clean.slice(0, 8), 16) >>> 0;
  const lo = parseInt(clean.slice(8, 16), 16) >>> 0;
  F64_VIEW.setUint32(0, hi, false);
  F64_VIEW.setUint32(4, lo, false);
  return F64_VIEW.getFloat64(0, false);
}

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

export function runCrossRuntimeSuite(pack: CrossRuntimeVectorPack, runtimeLabel: string): CrossRuntimeReport {
  const rngOutcomes: CrossRuntimeRngOutcome[] = [];
  for (const vector of pack.rngVectors) {
    let words: MutableRngWords;
    if (vector.kind === 'derive_and_draw') {
      words = deriveStreamWords(vector.rootSeed!, vector.streamName!);
    } else {
      words = [...vector.initialWords!] as MutableRngWords;
    }
    const initialCopy: [number, number, number, number] = [words[0], words[1], words[2], words[3]];
    const steps = vector.steps ?? 1;
    let firstU = 0;
    let lastU = 0;
    let checksum = 0;
    let current = words;
    for (let step = 0; step < steps; step += 1) {
      const first = next32(current);
      const second = next32(first.state);
      const u = u53FromTwoNext32(first.value, second.value);
      const direct = nextU53(current);
      if (!Object.is(direct.u, u)) throw new Error(`nextU53 u mismatch on ${vector.id} step ${step}`);
      if (!wordsEqual(direct.state, second.state)) throw new Error(`nextU53 state mismatch on ${vector.id} step ${step}`);
      if (step === 0) firstU = u;
      lastU = u;
      checksum = (checksum ^ first.value ^ second.value) >>> 0;
      current = direct.state;
    }
    rngOutcomes.push({
      id: vector.id,
      initialWords: initialCopy,
      finalWords: [current[0], current[1], current[2], current[3]],
      firstU,
      firstUBits: floatToHexBE(firstU),
      lastU,
      lastUBits: floatToHexBE(lastU),
      checksumXor32: checksum,
    });
  }

  const sampleOutcomes: CrossRuntimeSampleOutcome[] = [];
  for (const vector of pack.sampleVectors) {
    const alpha = hexBEToFloat(vector.alphaBits);
    const u = hexBEToFloat(vector.uBits);
    const powValue = Math.pow(u, alpha);
    const scaledValue = vector.n * powValue;
    const rawIndex = Math.floor(scaledValue);
    const clampedIndex = Math.min(vector.n - 1, Math.max(0, rawIndex));
    const selected = selectFrozenIndex(vector.a, vector.n, alpha, u, clampedIndex);
    sampleOutcomes.push({
      id: vector.id,
      category: vector.category,
      powBits: floatToHexBE(powValue),
      powIsOne: powValue === 1,
      scaledBits: floatToHexBE(scaledValue),
      rawIndex,
      clampedIndex,
      clampTriggered: rawIndex !== clampedIndex,
      weight: vector.a + clampedIndex,
      ...selected,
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

// ---------------------------------------------------------------------------
// Portable core math golden report: ratio (D03), curve (D04), quantization and
// BigInt time integration (D06). The D01 configuration certifier is excluded
// because it is only verified in its deployment (config build/load) environment.
// ---------------------------------------------------------------------------

export interface CoreMathRatioInput {
  id: string;
  a: string;
  kBits: string;
  dBits: string;
}
export interface CoreMathCurveInput {
  id: string;
  points: Array<{ xBits: string; yBits: string }>;
  xBits: string;
}
export interface CoreMathQuantInput {
  id: string;
  bits: string;
}
export interface CoreMathTimeInput {
  id: string;
  done: string;
  required: string;
  start: number;
  end: number;
  rate: string;
}
export interface CoreMathScheduleInput {
  id: string;
  done: string;
  required: string;
  start: number;
  segments: Array<[number, string]>;
}
export interface CoreMathGoldenInput {
  schema: 'be002-core-math-golden-input-v1';
  ratio: CoreMathRatioInput[];
  curveQueries: CoreMathCurveInput[];
  quant: CoreMathQuantInput[];
  times: CoreMathTimeInput[];
  schedules: CoreMathScheduleInput[];
}

export type ValueOrFault = { id: string } & ({ kind: 'value'; bits: string } | { kind: 'fault'; code: string });
export type TextOrFault = { id: string } & ({ kind: 'value'; text: string } | { kind: 'fault'; code: string });
export interface CoreMathTimeResult {
  id: string;
  candidate: number | null | 'INVALID_ARGUMENT' | 'NUMERIC_LIMIT';
  integration:
    | { done: string; completedAtMs: number | null; reachedRequired: boolean }
    | 'INVALID_ARGUMENT'
    | 'NUMERIC_LIMIT';
}
export interface CoreMathScheduleResult {
  id: string;
  done: string;
  first: number | null;
}
export interface CoreMathReport {
  schema: 'be002-core-math-report-v1';
  runtimeLabel: string;
  ratio: ValueOrFault[];
  curve: ValueOrFault[];
  quant: TextOrFault[];
  times: CoreMathTimeResult[];
  schedules: CoreMathScheduleResult[];
}

function faultCode(error: unknown): string {
  if (error instanceof Error) {
    const code = (error as unknown as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return String(error);
}

function evaluateValueOrFault(id: string, fn: () => number): ValueOrFault {
  try {
    return { id, kind: 'value', bits: floatToHexBE(fn()) };
  } catch (error) {
    return { id, kind: 'fault', code: faultCode(error) };
  }
}

/**
 * Replay a rate schedule with the production integrateWork primitive. The
 * first completion time is latched: later segments that see an already
 * satisfied threshold must not overwrite it.
 */
export function replaySchedule(
  done: string,
  required: string,
  startMs: number,
  segments: ReadonlyArray<readonly [number, bigint]>
): { done: string; first: number | null } {
  let currentDone = done;
  let cursor = startMs;
  let first: number | null = null;
  for (const [end, rate] of segments) {
    const step = integrateWork(currentDone, required, cursor, end, rate);
    currentDone = step.done;
    if (step.completedAtMs !== null && first === null) first = step.completedAtMs;
    cursor = end;
  }
  return { done: currentDone, first };
}

function curveFromBits(points: Array<{ xBits: string; yBits: string }>): Piecewise {
  return { points: points.map((point) => ({ x: hexBEToFloat(point.xBits), y: hexBEToFloat(point.yBits) })) };
}

export function buildCoreMathReport(input: CoreMathGoldenInput, runtimeLabel: string): CoreMathReport {
  if (input.schema !== 'be002-core-math-golden-input-v1') {
    throw new Error('unexpected core math golden schema: ' + String(input.schema));
  }
  const ratioResults: ValueOrFault[] = input.ratio.map((vector) =>
    evaluateValueOrFault(vector.id, () => ratio(vector.a, hexBEToFloat(vector.kBits), hexBEToFloat(vector.dBits)))
  );
  const curveResults: ValueOrFault[] = input.curveQueries.map((vector) =>
    evaluateValueOrFault(vector.id, () => lerpCurve(curveFromBits(vector.points), hexBEToFloat(vector.xBits)))
  );
  const quantResults: TextOrFault[] = input.quant.map((vector) => {
    try {
      return { id: vector.id, kind: 'value', text: roundMicro(hexBEToFloat(vector.bits)) };
    } catch (error) {
      return { id: vector.id, kind: 'fault', code: faultCode(error) };
    }
  });
  const timeResults: CoreMathTimeResult[] = input.times.map((vector) => {
    let candidate: CoreMathTimeResult['candidate'];
    try {
      candidate = completionTimeMs(vector.done, vector.required, vector.start, BigInt(vector.rate));
    } catch (error) {
      candidate = faultCode(error) as 'INVALID_ARGUMENT' | 'NUMERIC_LIMIT';
    }
    try {
      const integration = integrateWork(vector.done, vector.required, vector.start, vector.end, BigInt(vector.rate));
      return { id: vector.id, candidate, integration: { ...integration } };
    } catch (error) {
      return { id: vector.id, candidate, integration: faultCode(error) as 'INVALID_ARGUMENT' | 'NUMERIC_LIMIT' };
    }
  });
  const scheduleResults: CoreMathScheduleResult[] = input.schedules.map((vector) => {
    const result = replaySchedule(
      vector.done,
      vector.required,
      vector.start,
      vector.segments.map(([end, rate]) => [end, BigInt(rate)] as const)
    );
    return { id: vector.id, done: result.done, first: result.first };
  });
  return {
    schema: 'be002-core-math-report-v1',
    runtimeLabel,
    ratio: ratioResults,
    curve: curveResults,
    quant: quantResults,
    times: timeResults,
    schedules: scheduleResults,
  };
}
