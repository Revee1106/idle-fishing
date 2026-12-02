/**
 * B-D04 evidence runner -- compares the curve prototype candidates against the
 * independent Python/Fraction reference and against the current implementations,
 * reuses the recorded P008-P017 probe results, and checks that the config-side
 * static maximum really covers every sampled runtime value.
 *
 * Not production code.  Reads vectors-in.json / ref-out.json from this folder,
 * the live semantics.ts (only to prove the baseline copy is verbatim) and the
 * recorded probe JSON; writes run-out.json and run-out.txt.
 *
 * Usage:  node run-lerp.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  lerpCurveA,
  lerpCurveB,
  piecewiseYAtConfig,
  maxPiecewiseYInRangeConfig,
  type CurvePoint,
} from './proto-lerp.ts';
import {
  CURRENT_SOURCE_TEXT,
  currentPiecewiseYAt,
  currentMaxPiecewiseYInRange,
} from './current-config-baseline.ts';
import { lerpCurve as productionLerpCurve } from '../../../../../../packages/game-core/src/math/numeric.ts';

const here = dirname(fileURLToPath(import.meta.url));
const configSourcePath = join(here, '../../../../../../packages/game-config/src/semantics.ts');

type Vector = {
  id: string;
  group: string;
  points: CurvePoint[];
  query?: number;
  range?: [number, number];
  accepted?: number;
  note?: string;
};
type RefResult = { kind: 'query' | 'range'; rounded: number; exact: string; x?: number; minX?: number; maxX?: number };
type Scan = { id: string; direction: 'increasing' | 'decreasing' | 'none'; points: CurvePoint[]; xs: number[]; accepted?: boolean };
type NonFiniteVector = { id: string; group: string; points: unknown[][]; query?: unknown; range?: unknown[]; note?: string };

const vectorsDoc = JSON.parse(readFileSync(join(here, 'vectors-in.json'), 'utf8')) as {
  floatMax: number;
  vectors: Vector[];
  nonFinite: NonFiniteVector[];
  scans: Scan[];
  signVectors: { id: string; points: CurvePoint[]; query?: number; range?: [number, number]; expect: 'plus0' | 'minus0' }[];
};
const refDoc = JSON.parse(readFileSync(join(here, 'ref-out.json'), 'utf8')) as {
  vectorResults: Record<string, RefResult>;
  scanResults: Record<string, { rounded: number[] }>;
};

const bitsView = new DataView(new ArrayBuffer(8));
function bitsOf(x: number): bigint {
  bitsView.setFloat64(0, Math.abs(x));
  return bitsView.getBigUint64(0);
}
function ulpDelta(x: number, y: number): number {
  if (Object.is(x, y) || x === y) return 0;
  if (Number.isNaN(x) || Number.isNaN(y) || x === 0 || y === 0) return Number.POSITIVE_INFINITY;
  if (Math.sign(x) !== Math.sign(y)) return Number.POSITIVE_INFINITY;
  const a = bitsOf(x);
  const b = bitsOf(y);
  return Number(a > b ? a - b : b - a);
}
function closeEnough(x: number, y: number, limit = 4): boolean {
  return !Number.isNaN(x) && !Number.isNaN(y) && ulpDelta(x, y) <= limit;
}
function faultCode(fn: () => number): string | null {
  try {
    fn();
    return null;
  } catch (error) {
    return (error as { code?: string }).code ?? 'UNKNOWN';
  }
}
function linspace(min: number, max: number, count: number): number[] {
  const out: number[] = [];
  const span = max - min;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    let x: number;
    if (Number.isFinite(span)) x = min + span * t;
    else x = min * (1 - t) + max * t;
    out.push(x);
  }
  out[0] = min;
  out[count - 1] = max;
  return out;
}

// ---- baseline copy is a verbatim slice of the live source -----------------
const configSource = readFileSync(configSourcePath, 'utf8');
const sliceStart = configSource.indexOf('function piecewiseYAt(');
const sliceEnd = configSource.indexOf('/** Upper bound of cast work');
const normalizeSource = (text: string): string =>
  text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/, ''))
    .join('\n')
    .trim();
const baselineVerbatim =
  sliceStart >= 0 && sliceEnd > sliceStart && normalizeSource(configSource.slice(sliceStart, sliceEnd)) === normalizeSource(CURRENT_SOURCE_TEXT);

// ---- probe reuse: reproduce P008-P017 with the recorded inputs -------------
function readProbeRecords(): Map<string, { observed: unknown }> {
  const buffer = readFileSync(join(here, '../../../EVIDENCE/04-probe/probe-out.json'));
  let text: string;
  if (buffer.length > 1 && buffer[0] === 0xff && buffer[1] === 0xfe) text = buffer.toString('utf16le');
  else text = buffer.toString('utf8');
  text = text.replace(/^\uFEFF/, '');
  const doc = JSON.parse(text) as { results: { id: string; observed: unknown }[] };
  return new Map(doc.results.map((r) => [r.id, r]));
}

const probe = readProbeRecords();
const probeCurves: Record<string, number[][]> = {
  P008: [[0, 1e308], [1, 1]],
  P009: [[0, 1e308], [1, 1], [2, 5]],
  P010: [[0, 1.7e308], [1, -1.7e308]],
  P011: [[0, 0.1], [3, 0.7]],
  P012: [[0, 1e308], [1, 1], [2, 5]],
  P013: [[0, 1.7e308], [1, 0], [2, 0]],
  P014: [[0, 1.7e308], [1, 1.7e308]],
  P015: [[0, -1.7e308], [2, 1.7e308]],
  P016: [[0, -1.7e308], [2, 1.7e308]],
  P017: [[0, 1e308], [2, 1e308]],
};
const toPoints = (raw: number[][]): CurvePoint[] => raw.map(([x, y]) => ({ x: x as number, y: y as number }));

const probeRows: {
  id: string;
  recorded: unknown;
  reproduced: number;
  matchesRecording: boolean;
  newValue: number | string;
}[] = [];
function reproduceProbe(id: string): number {
  const points = toPoints(probeCurves[id]);
  switch (id) {
    case 'P014':
      return currentMaxPiecewiseYInRange(points, 0, 1);
    case 'P015':
      return currentMaxPiecewiseYInRange(points, 1, 2);
    case 'P017':
      return currentMaxPiecewiseYInRange(points, 0, 2);
    case 'P012':
    case 'P013':
    case 'P016':
      return currentPiecewiseYAt(points, id === 'P013' ? 0.5 : id === 'P016' ? 1 : 1);
    default:
      return productionLerpCurve({ points }, id === 'P010' ? 1 : id === 'P011' ? 3 : id === 'P009' ? 1 : id === 'P008' ? 1 : 1);
  }
}
function newProbeValue(id: string): number | string {
  const points = toPoints(probeCurves[id]);
  switch (id) {
    case 'P014':
      return maxPiecewiseYInRangeConfig(points, 0, 1) ?? 'NULL';
    case 'P015':
      return maxPiecewiseYInRangeConfig(points, 1, 2) ?? 'NULL';
    case 'P017':
      return maxPiecewiseYInRangeConfig(points, 0, 2) ?? 'NULL';
    case 'P012':
    case 'P013':
    case 'P016':
      return piecewiseYAtConfig(points, id === 'P013' ? 0.5 : 1) ?? 'NULL';
    default: {
      const x = id === 'P008' ? 1 : id === 'P009' ? 1 : id === 'P010' ? 1 : 3;
      return lerpCurveA(points, x);
    }
  }
}
for (const id of Object.keys(probeCurves)) {
  const recorded = probe.get(id)?.observed;
  const reproduced = reproduceProbe(id);
  let matches: boolean;
  if (typeof recorded === 'number') matches = reproduced === recorded;
  else if (typeof recorded === 'string' && recorded.startsWith('NUM:')) {
    matches = String(reproduced) === recorded.slice(4);
  } else matches = false;
  probeRows.push({ id, recorded, reproduced, matchesRecording: matches, newValue: newProbeValue(id) });
}

// ---- vector comparison ----------------------------------------------------
const rows: {
  id: string;
  group: string;
  kind: 'query' | 'range';
  reference: number;
  candidateA: number;
  candidateB: number | null;
  current: number | string;
  candidateAUlp: number;
  candidateBUlp: number | null;
  twinMatches: boolean;
  staticCoversSamples: boolean | null;
  denseMax: number | null;
}[] = [];
const failures: { id: string; detail: string }[] = [];
const bFailures: { id: string; detail: string }[] = [];
const maxUlp = { A: { ulp: 0, id: '' }, B: { ulp: 0, id: '' } };

for (const v of vectorsDoc.vectors) {
  const ref = refDoc.vectorResults[v.id];
  if (!ref) throw new Error(`missing reference for ${v.id}`);
  if (ref.kind === 'query') {
    const valueA = lerpCurveA(v.points, v.query!);
    const valueB = lerpCurveB(v.points, v.query!);
    const twin = piecewiseYAtConfig(v.points, v.query!);
    let current: number | string;
    try {
      current = productionLerpCurve({ points: v.points }, v.query!);
    } catch (error) {
      current = `THROW ${(error as { code?: string }).code ?? 'UNKNOWN'}`;
    }
    const ulpA = ulpDelta(valueA, ref.rounded);
    const ulpB = ulpDelta(valueB, ref.rounded);
    if (v.accepted !== undefined) {
      // R2 accepted precision limit: the documented anchor is returned, not the
      // exact tiny correction.  Verified bitwise and excluded from ulp failures.
      if (!Object.is(valueA, v.accepted)) {
        failures.push({ id: v.id, detail: `A ${valueA} != accepted limit ${v.accepted}` });
      }
      if (!Object.is(valueB, v.accepted)) {
        bFailures.push({ id: v.id, detail: `B ${valueB} != accepted limit ${v.accepted}` });
      }
      if (!Object.is(twin, valueA)) failures.push({ id: v.id, detail: `config twin ${String(twin)} != core ${valueA}` });
      rows.push({
        id: v.id,
        group: v.group,
        kind: 'query',
        reference: ref.rounded,
        candidateA: valueA,
        candidateB: valueB,
        current,
        candidateAUlp: ulpA,
        candidateBUlp: ulpB,
        twinMatches: Object.is(twin, valueA),
        staticCoversSamples: null,
        denseMax: null,
      });
      continue;
    }
    if (ulpA > maxUlp.A.ulp) maxUlp.A = { ulp: ulpA, id: v.id };
    if (ulpB > maxUlp.B.ulp) maxUlp.B = { ulp: ulpB, id: v.id };
    if (!closeEnough(valueA, ref.rounded)) failures.push({ id: v.id, detail: `A ${valueA} vs ref ${ref.rounded} (${ulpA} ulp)` });
    if (!closeEnough(valueB, ref.rounded)) bFailures.push({ id: v.id, detail: `B ${valueB} vs ref ${ref.rounded} (${ulpB} ulp)` });
    if (!Object.is(twin, valueA)) failures.push({ id: v.id, detail: `config twin ${String(twin)} != core ${valueA}` });
    rows.push({
      id: v.id,
      group: v.group,
      kind: 'query',
      reference: ref.rounded,
      candidateA: valueA,
      candidateB: valueB,
      current,
      candidateAUlp: ulpA,
      candidateBUlp: ulpB,
      twinMatches: Object.is(twin, valueA),
      staticCoversSamples: null,
      denseMax: null,
    });
  } else {
    const [minX, maxX] = v.range!;
    const maxA = maxPiecewiseYInRangeConfig(v.points, minX, maxX);
    if (maxA === null) {
      failures.push({ id: v.id, detail: 'static max returned null for finite curve' });
      continue;
    }
    const maxB = (() => {
      let best = Math.max(lerpCurveB(v.points, minX), lerpCurveB(v.points, maxX));
      for (const p of v.points) if (p.x > minX && p.x < maxX && p.y > best) best = p.y;
      return best;
    })();
    const current = currentMaxPiecewiseYInRange(v.points, minX, maxX);
    const ulpA = ulpDelta(maxA, ref.rounded);
    const ulpB = ulpDelta(maxB, ref.rounded);
    if (ulpA > maxUlp.A.ulp) maxUlp.A = { ulp: ulpA, id: v.id };
    if (ulpB > maxUlp.B.ulp) maxUlp.B = { ulp: ulpB, id: v.id };
    if (!closeEnough(maxA, ref.rounded)) failures.push({ id: v.id, detail: `A max ${maxA} vs ref ${ref.rounded} (${ulpA} ulp)` });
    if (!closeEnough(maxB, ref.rounded)) bFailures.push({ id: v.id, detail: `B max ${maxB} vs ref ${ref.rounded} (${ulpB} ulp)` });

    const samples = linspace(minX, maxX, 65);
    let denseMax = -Infinity;
    let covers = true;
    let twinOk = true;
    for (const x of samples) {
      const value = lerpCurveA(v.points, x);
      const twin = piecewiseYAtConfig(v.points, x);
      if (!Object.is(twin, value)) {
        twinOk = false;
        failures.push({ id: v.id, detail: `twin mismatch at x=${x}` });
        break;
      }
      if (value > denseMax) denseMax = value;
      if (!(value <= maxA)) {
        covers = false;
        failures.push({ id: v.id, detail: `static max ${maxA} below runtime ${value} at x=${x}` });
        break;
      }
    }
    if (!(maxA >= maxB) && maxB !== null) {
      // Candidate B's max may legitimately differ by rounding; only A is the recommendation.
    }
    const candidateSetMax = Math.max(lerpCurveA(v.points, minX), lerpCurveA(v.points, maxX), ...v.points.filter((p) => p.x > minX && p.x < maxX).map((p) => p.y), -Infinity);
    if (!Object.is(maxA, candidateSetMax)) failures.push({ id: v.id, detail: `maxA ${maxA} != candidate max ${candidateSetMax}` });
    rows.push({
      id: v.id,
      group: v.group,
      kind: 'range',
      reference: ref.rounded,
      candidateA: maxA,
      candidateB: maxB,
      current,
      candidateAUlp: ulpA,
      candidateBUlp: ulpB,
      twinMatches: twinOk,
      staticCoversSamples: covers,
      denseMax,
    });
  }
}

// ---- scans ----------------------------------------------------------------
const scanRows: {
  id: string;
  direction: string;
  points: number;
  maxUlp: number;
  monotone: boolean;
  twinMatches: boolean;
  staticMax: number;
  coversScan: boolean;
  accepted: boolean;
}[] = [];
for (const scan of vectorsDoc.scans) {
  const refValues = refDoc.scanResults[scan.id]!.rounded;
  let scanUlp = 0;
  let monotone = true;
  let twinOk = true;
  let previous: number | null = null;
  const values: number[] = [];
  for (let i = 0; i < scan.xs.length; i++) {
    const value = lerpCurveA(scan.points, scan.xs[i]);
    values.push(value);
    const twin = piecewiseYAtConfig(scan.points, scan.xs[i]);
    if (!Object.is(twin, value)) twinOk = false;
    const ulp = ulpDelta(value, refValues[i]);
    if (scan.accepted !== true) {
      if (ulp > scanUlp) scanUlp = ulp;
      if (ulp > 4) failures.push({ id: scan.id, detail: `scan x=${scan.xs[i]}: ${value} vs ref ${refValues[i]} (${ulp} ulp)` });
    }
    if (previous !== null) {
      if (scan.direction === 'increasing' && value < previous) monotone = false;
      if (scan.direction === 'decreasing' && value > previous) monotone = false;
    }
    previous = value;
  }
  if (!monotone) failures.push({ id: scan.id, detail: 'prototype is not monotone on the scan' });
  if (!twinOk) failures.push({ id: scan.id, detail: 'config twin differs from core on the scan' });
  const staticMax = maxPiecewiseYInRangeConfig(scan.points, scan.xs[0], scan.xs[scan.xs.length - 1]);
  if (staticMax === null) {
    failures.push({ id: scan.id, detail: 'static max null on scan' });
  } else {
    for (const value of values) {
      if (!(value <= staticMax)) {
        failures.push({ id: scan.id, detail: `static max ${staticMax} below scan value ${value}` });
        break;
      }
    }
  }
  scanRows.push({
    id: scan.id,
    direction: scan.direction,
    points: scan.xs.length,
    maxUlp: scanUlp,
    monotone,
    twinMatches: twinOk,
    staticMax: staticMax ?? Number.NaN,
    coversScan: staticMax !== null,
    accepted: scan.accepted === true,
  });
}

// ---- non-finite inputs ----------------------------------------------------
const decode = (value: unknown): number => {
  const s = String(value).trim().toUpperCase();
  if (s === 'INF' || s === '+INF' || s === 'INFINITY') return Number.POSITIVE_INFINITY;
  if (s === '-INF' || s === '-INFINITY') return Number.NEGATIVE_INFINITY;
  if (s === 'NAN') return Number.NaN;
  return Number(s);
};
const nonFiniteRows: {
  id: string;
  coreCode: string | null;
  configQuery: number | null | 'n/a';
  configMax: number | null | 'n/a';
  currentWouldReturn: number | 'n/a';
  ok: boolean;
}[] = [];
for (const v of vectorsDoc.nonFinite) {
  const points = v.points.map(([x, y]) => ({ x: decode(x), y: decode(y) }));
  let coreCode: string | null = null;
  let configQuery: number | null | 'n/a' = 'n/a';
  let configMax: number | null | 'n/a' = 'n/a';
  let currentWouldReturn: number | 'n/a' = 'n/a';
  if (v.query !== undefined) {
    const x = decode(v.query);
    coreCode = faultCode(() => lerpCurveA(points, x));
    configQuery = piecewiseYAtConfig(points, x);
    if (points.length > 0) currentWouldReturn = currentPiecewiseYAt(points, x);
  } else {
    const [minX, maxX] = (v.range as unknown[]).map(decode);
    configMax = maxPiecewiseYInRangeConfig(points, minX, maxX);
    currentWouldReturn = currentMaxPiecewiseYInRange(points, minX, maxX);
  }
  const ok = v.query !== undefined ? coreCode === 'INVALID_ARGUMENT' && configQuery === null : configMax === null;
  if (!ok) failures.push({ id: v.id, detail: `core=${String(coreCode)} config=${String(configQuery)}/${String(configMax)}` });
  nonFiniteRows.push({ id: v.id, coreCode, configQuery, configMax, currentWouldReturn, ok });
}

// ---- +0 / -0 policy vectors ----------------------------------------------
// Exact hits preserve a stored -0; every computed zero is normalised to +0.
const signRows: { id: string; expect: string; core: string; twin: string; staticMax: string; ok: boolean }[] = [];
const describeZero = (value: number | null): string => {
  if (value === null) return 'null';
  if (Object.is(value, -0)) return 'minus0';
  if (Object.is(value, 0)) return 'plus0';
  return String(value);
};
for (const v of vectorsDoc.signVectors) {
  let coreValue: number | null;
  let twinValue: number | null;
  let maxValue: number | null = null;
  if (v.query !== undefined) {
    coreValue = lerpCurveA(v.points, v.query);
    twinValue = piecewiseYAtConfig(v.points, v.query);
  } else {
    maxValue = maxPiecewiseYInRangeConfig(v.points, v.range![0], v.range![1]);
    coreValue = maxValue;
    twinValue = maxValue;
  }
  const expected = v.expect;
  const ok =
    describeZero(coreValue) === expected &&
    describeZero(twinValue) === expected &&
    (maxValue === null || describeZero(maxValue) === expected);
  if (!ok) failures.push({ id: v.id, detail: `zero sign: core=${describeZero(coreValue)} twin=${describeZero(twinValue)} expected=${expected}` });
  signRows.push({ id: v.id, expect: expected, core: describeZero(coreValue), twin: describeZero(twinValue), staticMax: describeZero(maxValue), ok });
}

// ---- summary and output ---------------------------------------------------
const currentWrong = rows.filter((r) => {
  const current = r.current;
  if (typeof current === 'string') return true;
  return !closeEnough(current, r.reference);
});
const legalRows = rows.filter((r) => r.group === 'legal' || r.group === 'probe' || r.group === 'static');
const summary = {
  environment: { node: process.version, v8: process.versions.v8, platform: `${process.platform} ${process.arch}` },
  vectors: vectorsDoc.vectors.length,
  scans: vectorsDoc.scans.length,
  nonFiniteVectors: vectorsDoc.nonFinite.length,
  baselineVerbatimMatch: baselineVerbatim,
  probeRecordsReused: probeRows.length,
  probeReproductionMatches: probeRows.filter((r) => r.matchesRecording).length,
  candidateA: { failures: failures.length, maxUlp: maxUlp.A.ulp, maxUlpVector: maxUlp.A.id },
  candidateB: { failures: bFailures.length, maxUlp: maxUlp.B.ulp, maxUlpVector: maxUlp.B.id, failureIds: bFailures.map((f) => f.id) },
  current: { wrongOrThrowing: currentWrong.length, ids: currentWrong.map((r) => r.id) },
  staticCoverage: { rangeVectors: rows.filter((r) => r.kind === 'range').length, allCovered: rows.filter((r) => r.kind === 'range').every((r) => r.staticCoversSamples === true) },
  twinIdentical: rows.every((r) => r.twinMatches) && scanRows.every((s) => s.twinMatches),
  zeroSignsPass: signRows.every((r) => r.ok),
  legalFailureCount: legalRows.filter((r) => !closeEnough(r.candidateA, r.reference)).length,
};
const allPass =
  failures.length === 0 &&
  baselineVerbatim &&
  probeRows.every((r) => r.matchesRecording) &&
  summary.legalFailureCount === 0 &&
  summary.zeroSignsPass;

writeFileSync(
  join(here, 'run-out.json'),
  JSON.stringify({ allPass, summary, probeRows, rows, scanRows, nonFiniteRows, signRows, bFailures, failures }, null, 1) + '\n',
  'utf8'
);

const lines: string[] = [];
const push = (s = '') => lines.push(s);
push('B-D04 curve prototype run');
push(`environment: node ${process.version} / V8 ${process.versions.v8} / ${process.platform} ${process.arch}`);
push(`vectors: ${vectorsDoc.vectors.length} finite, ${vectorsDoc.nonFinite.length} non-finite, ${vectorsDoc.scans.length} scans`);
push(`baseline copy verbatim vs live semantics.ts: ${baselineVerbatim}`);
push(`probe records reused: ${probeRows.length}, reproduced matches: ${probeRows.filter((r) => r.matchesRecording).length}`);
push('');
push('candidate                         failures  maxUlp  vector');
push(`A (anchored + sign branch)       ${summary.candidateA.failures}         ${summary.candidateA.maxUlp}       ${summary.candidateA.maxUlpVector}`);
push(`B (convex, no sign branch)       ${summary.candidateB.failures}         ${summary.candidateB.maxUlp}       ${summary.candidateB.maxUlpVector}  ${summary.candidateB.failureIds.join(',')}`);
push('');
push('P008-P017 reuse (recorded current -> new candidate A):');
for (const r of probeRows) {
  push(`  ${r.id}: recorded=${JSON.stringify(r.recorded)} reproduced=${JSON.stringify(r.reproduced)} match=${r.matchesRecording} new=${JSON.stringify(r.newValue)}`);
}
push('');
push('key legal/static vectors (current vs new vs reference):');
for (const r of rows.filter((x) => ['P008', 'P009', 'P012', 'P015', 'P016', 'L01', 'L02', 'L03', 'L04', 'L05'].includes(x.id))) {
  push(`  ${r.id}: current=${JSON.stringify(r.current)} new=${JSON.stringify(r.candidateA)} ref=${JSON.stringify(r.reference)} ulp=${r.candidateAUlp}`);
}
push('');
push('static maxima (range vectors):');
for (const r of rows.filter((x) => x.kind === 'range')) {
  push(`  ${r.id}: A=${JSON.stringify(r.candidateA)} ref=${JSON.stringify(r.reference)} current=${JSON.stringify(r.current)} samples=${String(r.staticCoversSamples)} coverCount=${r.kind === 'range' ? 'yes' : 'n/a'}`);
}
push('');
push('scans:');
for (const s of scanRows) {
  push(`  ${s.id} (${s.direction}, ${s.points} pts): maxUlp=${s.accepted ? 'accepted' : s.maxUlp} monotone=${s.monotone} twin=${s.twinMatches} staticMax=${s.staticMax}`);
}
push('');
push('+0/-0 golden vectors (exact hit keeps -0, computed zeros are +0):');
for (const r of signRows) {
  push(`  ${r.id}: expect=${r.expect} core=${r.core} twin=${r.twin} staticMax=${r.staticMax} ok=${r.ok}`);
}
push('');
push('non-finite inputs (core must fault, config must return null, never 0):');
for (const r of nonFiniteRows) {
  push(`  ${r.id}: core=${String(r.coreCode)} configQuery=${String(r.configQuery)} configMax=${String(r.configMax)} currentWouldReturn=${String(r.currentWouldReturn)}`);
}
push('');
push(`current implementation wrong/throwing on ${summary.current.wrongOrThrowing} of ${rows.length} vectors: ${summary.current.ids.join(',')}`);
push(`config twin identical to core on every vector and scan: ${summary.twinIdentical}`);
push(`static max covers every sampled runtime value: ${summary.staticCoverage.allCovered}`);
push(`failures: ${failures.length}`);
for (const f of failures.slice(0, 20)) push(`  FAIL ${f.id}: ${f.detail}`);
push(`ALL PASS: ${allPass}`);
writeFileSync(join(here, 'run-out.txt'), lines.join('\n') + '\n', 'utf8');
console.log(lines.join('\n'));
if (!allPass) process.exitCode = 1;
