/**
 * B-D03 evidence runner -- compares the prototype candidates against the
 * independent Python/Fraction reference and the current production ratio.
 *
 * Not production code.  Reads vectors-in.json / ref-out.json from this folder,
 * writes run-out.json and run-out.txt.
 *
 * Usage:  node run-ratio.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ratioStable, ratioCandidateB } from './proto-ratio.ts';
import { ratio as ratioProduction } from '../../../../../../packages/game-core/src/math/numeric.ts';

type Vector = {
  id: string;
  group: string;
  a: string;
  k: number;
  d: number;
  kHex: string;
  dHex: string;
  note: string;
};

type RefResult = {
  id: string;
  group: string;
  status: 'OK' | 'UNDERFLOW';
  rounded: number | null;
  roundedExactNat: number | null;
  ulpFromExactNat: number | null;
};

const here = dirname(fileURLToPath(import.meta.url));
const vectorsDoc = JSON.parse(readFileSync(join(here, 'vectors-in.json'), 'utf8')) as {
  floatMax: number;
  maxNat: string;
  count: number;
  vectors: Vector[];
};
const refDoc = JSON.parse(readFileSync(join(here, 'ref-out.json'), 'utf8')) as {
  summary: Record<string, unknown>;
  decimalExpectations: Record<string, { exact: string; asFloat: number }>;
  results: RefResult[];
};
const refById = new Map(refDoc.results.map((r) => [r.id, r]));

const bitsView = new DataView(new ArrayBuffer(8));
function bitsOf(x: number): bigint {
  bitsView.setFloat64(0, x);
  return bitsView.getBigUint64(0);
}
function ulpDelta(x: number, y: number): bigint {
  const a = bitsOf(x);
  const b = bitsOf(y);
  return a > b ? a - b : b - a;
}

type CallResult =
  | { kind: 'value'; value: number; ulp: number | null }
  | { kind: 'fault'; code: string };

function runCandidate(fn: () => number, ref: RefResult): CallResult {
  let value: number;
  try {
    value = fn();
  } catch (error) {
    return { kind: 'fault', code: (error as { code?: string }).code ?? 'UNKNOWN' };
  }
  if (ref.status === 'UNDERFLOW') return { kind: 'value', value, ulp: null };
  return { kind: 'value', value, ulp: Number(ulpDelta(value, ref.rounded as number)) };
}

function matchesRef(result: CallResult, ref: RefResult): boolean {
  if (ref.status === 'UNDERFLOW') {
    return result.kind === 'fault' ? result.code === 'NUMERIC_LIMIT' : false;
  }
  return result.kind === 'value' && result.ulp !== null && result.ulp <= 4;
}

type Row = {
  id: string;
  group: string;
  a: string;
  kHex: string;
  dHex: string;
  refStatus: 'OK' | 'UNDERFLOW';
  refRounded: number | null;
  refExactNat: number | null;
  candidateA: CallResult;
  candidateB: CallResult;
  production: CallResult;
  productionClass: string;
};

const rows: Row[] = [];
const toleranceFailures: { candidate: string; id: string; detail: string }[] = [];
const maxUlp = { A: { ulp: 0, id: '' }, B: { ulp: 0, id: '' } };
const baseline = {
  exact: 0,
  within4: 0,
  wrongValue: 0,
  forgedOne: 0,
  forgedZero: 0,
  wrongThrow: 0,
  unrepresentableOk: 0,
  unrepresentableBad: 0,
  unrepresentableReturnedZero: 0,
};
const baselineExamples: unknown[] = [];

for (const v of vectorsDoc.vectors) {
  const ref = refById.get(v.id);
  if (!ref) throw new Error(`missing reference for ${v.id}`);
  const a = runCandidate(() => ratioStable(v.a, v.k, v.d), ref);
  const b = runCandidate(() => ratioCandidateB(v.a, v.k, v.d), ref);
  const prod = runCandidate(() => ratioProduction(v.a, v.k, v.d), ref);

  for (const [name, result] of [['A', a], ['B', b]] as const) {
    if (!matchesRef(result, ref)) {
      toleranceFailures.push({
        candidate: name,
        id: v.id,
        detail: result.kind === 'fault' ? `fault ${result.code}` : `value ${String(result.value)} ulp=${String(result.ulp)}`,
      });
    }
    if (result.kind === 'value' && result.ulp !== null && result.ulp > maxUlp[name].ulp) {
      maxUlp[name] = { ulp: result.ulp, id: v.id };
    }
  }

  let classification = '';
  if (ref.status === 'UNDERFLOW') {
    if (prod.kind === 'fault' && prod.code === 'NUMERIC_LIMIT') {
      baseline.unrepresentableOk++;
      classification = 'LIMIT_OK';
    } else if (prod.kind === 'value' && prod.value === 0) {
      baseline.unrepresentableReturnedZero++;
      baseline.unrepresentableBad++;
      classification = 'LIMIT_RETURNED_ZERO';
    } else {
      baseline.unrepresentableBad++;
      classification = 'LIMIT_WRONG';
    }
  } else if (prod.kind === 'fault') {
    baseline.wrongThrow++;
    classification = `WRONG_THROW(${prod.code})`;
  } else if (prod.ulp === 0) {
    baseline.exact++;
    baseline.within4++;
    classification = 'EXACT';
  } else if (prod.ulp !== null && prod.ulp <= 4) {
    baseline.within4++;
    classification = `WITHIN4(${prod.ulp})`;
  } else if (prod.value === 1) {
    baseline.forgedOne++;
    baseline.wrongValue++;
    classification = 'FORGED_ONE';
  } else if (prod.value === 0) {
    baseline.forgedZero++;
    baseline.wrongValue++;
    classification = 'FORGED_ZERO';
  } else {
    baseline.wrongValue++;
    classification = `WRONG(${String(prod.value)})`;
  }
  if (
    baselineExamples.length < 40 &&
    (classification === 'FORGED_ONE' ||
      classification === 'FORGED_ZERO' ||
      classification === 'LIMIT_RETURNED_ZERO' ||
      classification === 'LIMIT_WRONG' ||
      classification.startsWith('WRONG(') ||
      classification.startsWith('WRONG_THROW'))
  ) {
    baselineExamples.push({
      id: v.id,
      group: v.group,
      a: v.a,
      kHex: v.kHex,
      dHex: v.dHex,
      ref: ref.status === 'OK' ? ref.rounded : 'NUMERIC_LIMIT',
      production: prod.kind === 'fault' ? `THROW ${prod.code}` : prod.value,
      classification,
    });
  }

  rows.push({
    id: v.id,
    group: v.group,
    a: v.a,
    kHex: v.kHex,
    dHex: v.dHex,
    refStatus: ref.status,
    refRounded: ref.rounded,
    refExactNat: ref.roundedExactNat,
    candidateA: a,
    candidateB: b,
    production: prod,
    productionClass: classification,
  });
}

// ---- monotonicity ---------------------------------------------------------
type GridCheck = { group: string; direction: 'increasing' | 'decreasing'; points: number; referenceMonotone: boolean; refSteps: number; aMonotone: boolean; bMonotone: boolean; aSteps: number; violations: string[] };

function checkGrid(group: string, direction: 'increasing' | 'decreasing'): GridCheck {
  const items = rows.filter((r) => r.group === group);
  const values = (pick: (r: Row) => CallResult) =>
    items.map((r) => {
      const out = pick(r);
      if (out.kind !== 'value') throw new Error(`monotonicity grid ${group} hit a fault`);
      return out.value;
    });
  const refValues = items.map((r) => {
    if (r.refStatus !== 'OK') throw new Error(`monotonicity grid ${group} reference underflow`);
    return r.refRounded as number;
  });
  const aValues = values((r) => r.candidateA);
  const bValues = values((r) => r.candidateB);
  const violations: string[] = [];
  const ok = (arr: number[]) => {
    let steps = 0;
    let monotone = true;
    for (let i = 1; i < arr.length; i++) {
      const good = direction === 'increasing' ? arr[i] >= arr[i - 1] : arr[i] <= arr[i - 1];
      if (!good) {
        monotone = false;
        violations.push(`${items[i].id}: ${arr[i - 1]} -> ${arr[i]}`);
      }
      if (arr[i] !== arr[i - 1]) steps++;
    }
    return { ok: monotone, steps };
  };
  const aOut = ok(aValues);
  const bOut = ok(bValues);
  let referenceMonotone = true;
  let refSteps = 0;
  for (let i = 1; i < refValues.length; i++) {
    const good = direction === 'increasing' ? refValues[i] >= refValues[i - 1] : refValues[i] <= refValues[i - 1];
    if (!good) referenceMonotone = false;
    if (refValues[i] !== refValues[i - 1]) refSteps++;
  }
  return {
    group,
    direction,
    points: items.length,
    referenceMonotone,
    refSteps,
    aMonotone: aOut.ok,
    bMonotone: bOut.ok,
    aSteps: aOut.steps,
    violations,
  };
}

const grids = [checkGrid('monoA', 'increasing'), checkGrid('monoK', 'decreasing'), checkGrid('monoD', 'decreasing')];

// ---- fine-grained monotonicity at binary64 boundaries ---------------------
// Candidate B evaluates A/(A+p) so both numerator and denominator move with A;
// the A-direction is therefore not monotone by construction.  This sweep looks
// for the smallest violating pair around powers of two.
type EdgeCheck = {
  candidate: 'A' | 'B';
  kind: 'A' | 'D';
  label: string;
  points: number;
  monotone: boolean;
  firstViolation: string | null;
};

function checkEdgeSeries(candidate: 'A' | 'B', kind: 'A' | 'D', p: number, center: bigint): EdgeCheck {
  const points: { label: string; value: number }[] = [];
  for (let delta = -8n; delta <= 8n; delta++) {
    const aNat = kind === 'A' ? (center + delta).toString() : '42';
    const k = kind === 'A' ? p : 1;
    const d = kind === 'A' ? 1 : Number(center + delta);
    const value = candidate === 'A' ? ratioStable(aNat, k, d) : ratioCandidateB(aNat, k, d);
    points.push({ label: kind === 'A' ? `a=${aNat}` : `d=${String(d)}`, value });
  }
  let monotone = true;
  let firstViolation: string | null = null;
  for (let i = 1; i < points.length; i++) {
    const good = kind === 'A' ? points[i].value >= points[i - 1].value : points[i].value <= points[i - 1].value;
    if (!good) {
      monotone = false;
      if (firstViolation === null) {
        firstViolation = `${points[i - 1].label} -> ${points[i].label}: ${points[i - 1].value} -> ${points[i].value}`;
      }
    }
  }
  return { candidate, kind, label: `${kind} p=${String(p)} @2^${center.toString(2).length - 1}`, points: points.length, monotone, firstViolation };
}

const edgeChecks: EdgeCheck[] = [];
for (const candidate of ['A', 'B'] as const) {
  for (const p of [1, 2, 3, 5, 2.5]) {
    for (const e of [40n, 51n, 52n, 53n, 54n, 60n]) {
      edgeChecks.push(checkEdgeSeries(candidate, 'A', p, 1n << e));
    }
  }
  for (const e of [40n, 52n, 53n, 54n, 60n]) {
    edgeChecks.push(checkEdgeSeries(candidate, 'D', 1, 1n << e));
  }
}
const edgeViolations = edgeChecks.filter((c) => !c.monotone);
const candidateAEdgeViolations = edgeViolations.filter((c) => c.candidate === 'A').length;
const candidateBEdgeViolations = edgeViolations.filter((c) => c.candidate === 'B').length;

// ---- monotonicity across the K*D overflow branch --------------------------
// The finite path and the exact fallback are different code, so monotonicity
// across the switching point is not implied by either path alone.
type ThresholdCheck = { candidate: 'A' | 'B'; a: string; points: number; monotone: boolean; firstViolation: string | null };

const bitsScratch = new DataView(new ArrayBuffer(8));
const bitsOf64 = (x: number): bigint => {
  bitsScratch.setFloat64(0, x);
  return bitsScratch.getBigUint64(0);
};
const fromBits64 = (x: bigint): number => {
  bitsScratch.setBigUint64(0, x);
  return bitsScratch.getFloat64(0);
};
const nextUp64 = (x: number): number => (x === 0 ? Number.MIN_VALUE : fromBits64(bitsOf64(x) + 1n));
const nextDown64 = (x: number): number => fromBits64(bitsOf64(x) - 1n);

const thresholdChecks: ThresholdCheck[] = [];
for (const candidate of ['A', 'B'] as const) {
  for (const aNat of ['1', '1' + '0'.repeat(308)]) {
    const dValue = 1e308;
    let kValue = Number.MAX_VALUE / dValue;
    for (let i = 0; i < 4; i++) kValue = nextDown64(kValue);
    let previous = Number.POSITIVE_INFINITY;
    let monotone = true;
    let firstViolation: string | null = null;
    for (let i = 0; i < 12; i++) {
      const value = candidate === 'A' ? ratioStable(aNat, kValue, dValue) : ratioCandidateB(aNat, kValue, dValue);
      if (value > previous) {
        monotone = false;
        if (firstViolation === null) firstViolation = `k=${String(kValue)}: ${previous} -> ${value}`;
      }
      previous = value;
      kValue = nextUp64(kValue);
    }
    thresholdChecks.push({ candidate, a: aNat.length > 6 ? '10^308' : aNat, points: 12, monotone, firstViolation });
  }
}
const thresholdViolations = thresholdChecks.filter((c) => !c.monotone);

// ---- required counterexample table ---------------------------------------
const counterexamples = ['C1', 'C2', 'C3', 'C4'].map((id) => {
  const row = rows.find((r) => r.id === id)!;
  const decimal = refDoc.decimalExpectations[id];
  const value = row.candidateA.kind === 'value' ? row.candidateA.value : null;
  const relative = value === null ? null : Math.abs(value - decimal.asFloat) / decimal.asFloat;
  const productionValue = row.production.kind === 'value' ? row.production.value : `THROW ${row.production.code}`;
  return { id, decimalExact: decimal.exact, decimalFloat: decimal.asFloat, referenceRounded: row.refRounded, candidateA: value, candidateB: row.candidateB, production: productionValue, relativeError: relative, note: vectorsDoc.vectors.find((v) => v.id === id)?.note };
});

// ---- invalid input table --------------------------------------------------
const invalidCases: { id: string; a: unknown; k: unknown; d: unknown; expected: string }[] = [
  { id: 'I01', a: '1', k: 0, d: 1, expected: 'INVALID_ARGUMENT' },
  { id: 'I02', a: '1', k: -1, d: 1, expected: 'INVALID_ARGUMENT' },
  { id: 'I03', a: '1', k: Number.NaN, d: 1, expected: 'INVALID_ARGUMENT' },
  { id: 'I04', a: '1', k: Number.POSITIVE_INFINITY, d: 1, expected: 'INVALID_ARGUMENT' },
  { id: 'I05', a: '1', k: 1, d: 0, expected: 'INVALID_ARGUMENT' },
  { id: 'I06', a: '1', k: 1, d: -1, expected: 'INVALID_ARGUMENT' },
  { id: 'I07', a: '1', k: 1, d: Number.NaN, expected: 'INVALID_ARGUMENT' },
  { id: 'I08', a: '1', k: 1, d: Number.NEGATIVE_INFINITY, expected: 'INVALID_ARGUMENT' },
  { id: 'I09', a: '01', k: 1, d: 1, expected: 'INVALID_ARGUMENT' },
  { id: 'I10', a: '-1', k: 1, d: 1, expected: 'INVALID_ARGUMENT' },
  { id: 'I11', a: '1.5', k: 1, d: 1, expected: 'INVALID_ARGUMENT' },
  { id: 'I12', a: '', k: 1, d: 1, expected: 'INVALID_ARGUMENT' },
  { id: 'I13', a: null, k: 1, d: 1, expected: 'INVALID_ARGUMENT' },
  { id: 'I14', a: '1' + '0'.repeat(309), k: 1, d: 1, expected: 'NUMERIC_LIMIT' },
  { id: 'I15', a: '1' + '0'.repeat(400), k: 100, d: 1, expected: 'NUMERIC_LIMIT' },
  { id: 'I16', a: '0', k: 0, d: 1, expected: 'INVALID_ARGUMENT' },
];
const invalidResults = invalidCases.map((c) => {
  const observe = (fn: () => number) => {
    try {
      return { returned: fn(), code: null as string | null };
    } catch (error) {
      return { returned: null as number | null, code: (error as { code?: string }).code ?? 'UNKNOWN' };
    }
  };
  const aOut = observe(() => ratioStable(c.a as string, c.k as number, c.d as number));
  const prodOut = observe(() => ratioProduction(c.a as string, c.k as number, c.d as number));
  const verdictOf = (o: { returned: number | null; code: string | null }) => (o.code === c.expected ? 'PASS' : o.code ? `FAIL(${o.code})` : `FAIL(returned ${String(o.returned)})`);
  return { id: c.id, expected: c.expected, candidateA: aOut, production: prodOut, candidateAVerdict: verdictOf(aOut), productionVerdict: verdictOf(prodOut) };
});

const ulpHistogram = (pick: (r: Row) => CallResult) => {
  const hist: Record<string, number> = { '0': 0, '1': 0, '2': 0, '3+': 0, fault: 0 };
  for (const r of rows) {
    const v = pick(r);
    if (v.kind === 'fault') {
      hist.fault++;
    } else if (v.ulp === null) {
      hist.fault++; // unrepresentable vectors must throw; counted separately
    } else if (v.ulp === 0) {
      hist['0']++;
    } else if (v.ulp === 1) {
      hist['1']++;
    } else if (v.ulp === 2) {
      hist['2']++;
    } else {
      hist['3+']++;
    }
  }
  return hist;
};

const fallbackTriggered = vectorsDoc.vectors.filter((v) => v.k * v.d === Number.POSITIVE_INFINITY).map((v) => v.id);
const zeroProduct = vectorsDoc.vectors.filter((v) => v.k * v.d === 0).map((v) => v.id);

const summary = {
  environment: { node: process.version, v8: process.versions.v8, platform: `${process.platform} ${process.arch}` },
  vectors: rows.length,
  fallbackVectors: fallbackTriggered.length,
  fallbackIds: fallbackTriggered,
  zeroProductVectors: zeroProduct.length,
  zeroProductIds: zeroProduct,
  reference: refDoc.summary,
  candidateA: { failures: toleranceFailures.filter((f) => f.candidate === 'A').length, maxUlp: maxUlp.A.ulp, maxUlpVector: maxUlp.A.id, ulpHistogram: ulpHistogram((r) => r.candidateA), edgeViolations: candidateAEdgeViolations, edgeExamples: edgeViolations.filter((c) => c.candidate === 'A').slice(0, 4) },
  candidateB: { failures: toleranceFailures.filter((f) => f.candidate === 'B').length, maxUlp: maxUlp.B.ulp, maxUlpVector: maxUlp.B.id, ulpHistogram: ulpHistogram((r) => r.candidateB), edgeViolations: candidateBEdgeViolations, edgeExamples: edgeViolations.filter((c) => c.candidate === 'B').slice(0, 4) },
  production: baseline,
  grids,
  thresholdChecks,
  invalidFailures: invalidResults.filter((r) => r.candidateAVerdict !== 'PASS').length,
};
const allPass =
  summary.candidateA.failures === 0 &&
  summary.candidateA.edgeViolations === 0 &&
  thresholdViolations.length === 0 &&
  grids.every((g) => g.aMonotone && g.referenceMonotone) &&
  summary.invalidFailures === 0 &&
  counterexamples.every((c) => c.relativeError !== null && c.relativeError < 1e-14);

writeFileSync(join(here, 'run-out.json'), JSON.stringify({ allPass, summary, counterexamples, grids, edgeChecks, invalidResults, toleranceFailures, baselineExamples, rows }, null, 1) + '\n', 'utf8');

const lines: string[] = [];
const push = (s = '') => lines.push(s);
push('B-D03 prototype run -- ratio stability');
push(`environment: node ${process.version} / V8 ${process.versions.v8} / ${process.platform} ${process.arch}`);
push(`vectors: ${rows.length} (exact-fallback triggers: ${fallbackTriggered.length}, K*D underflow-to-zero: ${zeroProduct.length})`);
push('');
push('candidate            failures  maxUlp  vector');
push(`A (doc form)         ${summary.candidateA.failures}         ${summary.candidateA.maxUlp}       ${summary.candidateA.maxUlpVector}`);
push(`B (sum form)         ${summary.candidateB.failures}         ${summary.candidateB.maxUlp}       ${summary.candidateB.maxUlpVector}`);
push('');
push('production ratio (current numeric.ts) vs reference:');
push(`  exact matches: ${baseline.exact} / ${rows.length}`);
push(`  within 4 ulp: ${baseline.within4} / ${rows.length}`);
push(`  wrong values: ${baseline.wrongValue} (forged 1: ${baseline.forgedOne}, forged 0: ${baseline.forgedZero})`);
push(`  wrong throws: ${baseline.wrongThrow}`);
push(`  unrepresentable: ${baseline.unrepresentableOk} correctly NUMERIC_LIMIT, ${baseline.unrepresentableBad} wrong`);
push('');
push('required counterexamples (decimal-exact expectation / reference binary64 / candidate A / production):');
for (const c of counterexamples) {
  push(`  ${c.id}: decimal=${c.decimalExact.slice(0, 40)}${c.decimalExact.length > 40 ? '...' : ''} ref=${String(c.referenceRounded)} A=${String(c.candidateA)} prod=${String(c.production)} relErr=${c.relativeError === null ? 'n/a' : c.relativeError.toExponential(3)}`);
}
push('');
push('monotonicity grids:');
for (const g of grids) {
  push(`  ${g.group} (${g.direction}, ${g.points} points): reference=${g.referenceMonotone}(steps ${g.refSteps}) A=${g.aMonotone} B=${g.bMonotone} steps=${g.aSteps}${g.violations.length ? ' violations=' + g.violations.join('; ') : ''}`);
}
push('');
push('boundary monotonicity sweep (A around 2^40..2^60, D likewise, 17 points each):');
for (const c of ['A', 'B'] as const) {
  const all = edgeChecks.filter((x) => x.candidate === c);
  const bad = all.filter((x) => !x.monotone);
  push(`  candidate ${c}: ${all.length - bad.length}/${all.length} monotone, violations=${bad.length}`);
  for (const v of bad.slice(0, 4)) push(`    ${v.label}: ${v.firstViolation}`);
}
push('');
push('K*D overflow-branch switching sweep (12 adjacent doubles around DBL_MAX/d):');
for (const c of thresholdChecks) {
  push(`  candidate ${c.candidate} a=${c.a}: monotone=${c.monotone}${c.firstViolation ? ' ' + c.firstViolation : ''}`);
}
push('');
push('invalid/precondition table:');
for (const r of invalidResults) {
  push(`  ${r.id} expected=${r.expected} A=${r.candidateAVerdict} production=${r.productionVerdict}`);
}
push('');
push(`ALL PASS: ${allPass}`);
writeFileSync(join(here, 'run-out.txt'), lines.join('\n') + '\n', 'utf8');
console.log(lines.join('\n'));
if (!allPass) process.exitCode = 1;
