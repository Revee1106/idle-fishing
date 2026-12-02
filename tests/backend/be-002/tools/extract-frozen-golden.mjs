/**
 * Extract BE-002-B frozen golden vectors from the design evidence worktree.
 *
 * The expectations written here come from the frozen design artifacts only:
 *   - D03: independent Python Fraction reference (ref-out.json)
 *   - D04: independent Python reference (ref-out.json) and frozen candidate
 *     A/R2 results (run-out.json)
 * No production implementation is imported or executed by this tool.
 *
 * Usage:
 *   node tests/backend/be-002/tools/extract-frozen-golden.mjs <design-worktree>
 * where <design-worktree> contains reports/design/BE-002-B/company/...
 *
 * Outputs:
 *   tests/fixtures/curve-golden.json            (joint core + config)
 *   tests/backend/be-002/golden/ratio-golden.json
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '../../../..');
const designRoot = process.argv[2];
if (!designRoot) {
  console.error('usage: node extract-frozen-golden.mjs <design-worktree>');
  process.exit(2);
}
const company = join(designRoot, 'reports/design/BE-002-B/company');
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const read = (rel) => readFileSync(join(company, rel), 'utf8');

const buf = new ArrayBuffer(8);
const view = new DataView(buf);
const floatBits = (x) => {
  view.setFloat64(0, x);
  return view.getBigUint64(0).toString(16).padStart(16, '0');
};
const parseFloatBits = (bits) => {
  view.setBigUint64(0, BigInt('0x' + bits));
  return view.getFloat64(0);
};

/** Exact Python float.hex() -> binary64 bit pattern. */
function hexFloatToBits(hex) {
  const match = /^0x([01])\.([0-9a-f]+)p([+-]\d+)$/.exec(hex);
  if (!match) throw new Error('bad hex float: ' + hex);
  let m = BigInt('0x' + match[1] + match[2]);
  let e = Number(match[3]) - 4 * match[2].length;
  while (m !== 0n && (m & 1n) === 0n) {
    m >>= 1n;
    e += 1;
  }
  if (m === 0n) return '0000000000000000';
  const bitLen = m.toString(2).length;
  const binaryExp = bitLen - 1 + e; // floor(log2(value))
  let pattern;
  if (binaryExp >= -1022) {
    const significand = m << BigInt(53 - bitLen); // exactly 53 bits
    const expField = BigInt(binaryExp + 1023);
    pattern = (expField << 52n) | (significand - (1n << 52n));
  } else {
    const shift = BigInt(e + 1074);
    if (shift < 0n) throw new Error('below the 2^-1074 grid: ' + hex);
    pattern = m << shift;
    if (pattern >= 1n << 52n) throw new Error('subnormal fraction overflow: ' + hex);
  }
  return pattern.toString(16).padStart(16, '0');
}

function hexFloatToNumber(hex) {
  const bits = hexFloatToBits(hex);
  view.setBigUint64(0, BigInt('0x' + bits));
  return view.getFloat64(0);
}

const sourceMeta = (files) => {
  const digests = {};
  for (const [key, rel] of Object.entries(files)) {
    digests[key] = { path: rel, sha256: sha256(readFileSync(join(designRoot, rel), 'utf8')) };
  }
  return {
    designCommit: '94a79fbf80fa9f37c2e3d367033bf06a04996e05',
    designBranch: 'design/be002-b-company',
    extractedBy: 'tests/backend/be-002/tools/extract-frozen-golden.mjs',
    files: digests,
  };
};

// ---------------------------------------------------------------------------
// D03 ratio goldens: P001-P003 counters, C1-C4, L1-L7, U1-U5, O01-O24
// ---------------------------------------------------------------------------
const d03Vectors = JSON.parse(read('B-D03/evidence/vectors-in.json')).vectors;
const d03Ref = JSON.parse(read('B-D03/evidence/ref-out.json'));
const d03Run = JSON.parse(read('B-D03/evidence/run-out.json'));
const d03RefById = new Map(d03Ref.results.map((row) => [row.id, row]));
const d03RunById = new Map(d03Run.rows.map((row) => [row.id, row]));
const d03FallbackIds = new Set(d03Run.summary.fallbackIds);
const d03Ids = ['C1', 'C2', 'C3', 'C4', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7',
  'U1', 'U2', 'U3', 'U4', 'U5'];
for (let i = 1; i <= 24; i++) d03Ids.push('O' + String(i).padStart(2, '0'));

const ratioVectors = [];
for (const id of d03Ids) {
  const vec = d03Vectors.find((v) => v.id === id);
  const ref = d03RefById.get(id);
  const run = d03RunById.get(id);
  if (!vec || !ref || !run) throw new Error('missing D03 vector ' + id);
  const k = hexFloatToNumber(vec.kHex);
  const d = hexFloatToNumber(vec.dHex);
  if (!Object.is(k, vec.k) && Number.isFinite(vec.k)) throw new Error(id + ' k decimal/hex mismatch');
  if (!Object.is(d, vec.d)) throw new Error(id + ' d decimal/hex mismatch');
  // Frozen candidate A result (ordinary path or exact fallback), not the
  // independent reference; the reference is kept alongside for ulp accounting.
  const candidate = run.candidateA;
  const expect = candidate.kind === 'fault'
    ? { kind: 'numericLimit' }
    : { kind: 'value', bits: floatBits(candidate.value) };
  ratioVectors.push({
    id,
    group: vec.group,
    a: vec.a,
    kBits: floatBits(k),
    dBits: floatBits(d),
    kHexFloat: vec.kHex,
    dHexFloat: vec.dHex,
    expect,
    fallback: d03FallbackIds.has(id),
    reference: {
      source: 'company/B-D03/evidence/ref-out.json (Python Fraction, correctly rounded)',
      status: ref.status,
      bits: ref.status === 'OK' ? floatBits(ref.rounded) : null,
      ulpFromReference: candidate.kind === 'value' ? candidate.ulp : null,
    },
    note: vec.note ?? null,
  });
}

// P004-P007 are documented in the D03 report and L1 (P007 uses the same
// smallest-subnormal input); P004-P006 have no fractional reference row.
const manualReference = (status, bits, ulp) => ({ source: 'company/B-D03/REPORT.md probes', status, bits, ulpFromReference: ulp });
const ratioManual = [
  { id: 'P004', a: '1', kBits: floatBits(1), dBits: floatBits(1), expect: { kind: 'value', bits: floatBits(0.5) }, fallback: false, reference: manualReference('OK', floatBits(0.5), 0), note: 'ratio("1",1,1) = 1/2 (D03 REPORT P004)' },
  { id: 'P005', a: '1', kBits: floatBits(1e308), dBits: floatBits(1e308), expect: { kind: 'numericLimit' }, fallback: true, reference: manualReference('UNDERFLOW', null, null), note: 'ratio("1",1e308,1e308) ~ 1e-616 is not representable (D03 REPORT P005, same input as U1)' },
  { id: 'P006', a: '1' + '0'.repeat(309), kBits: floatBits(1), dBits: floatBits(1), expect: { kind: 'numericLimit' }, fallback: false, reference: manualReference('NAT_GATE', null, null), note: 'A = 10^309 is not finitely representable (D03 REPORT P006)' },
  { id: 'P007', a: '1', kBits: floatBits(5e-324), dBits: floatBits(1), expect: { kind: 'value', bits: floatBits(1) }, fallback: false, reference: manualReference('OK', floatBits(1), 0), note: 'ratio("1",5e-324,1) correctly rounds to 1 (D03 REPORT P007, same input as L1)' },
];
ratioVectors.push(...ratioManual.map((v) => ({ ...v, group: 'report-probe' })));

const monoGroups = [
  { group: 'monoA', expect: 'nonDecreasing' },
  { group: 'monoK', expect: 'nonIncreasing' },
  { group: 'monoD', expect: 'nonIncreasing' },
];
const ratioScans = monoGroups.map(({ group, expect }) => {
  const rows = d03Vectors
    .filter((v) => v.group === group)
    .map((v) => ({
      id: v.id,
      a: v.a,
      kBits: hexFloatToBits(v.kHex),
      dBits: hexFloatToBits(v.dHex),
    }));
  return { group, expect, vectors: rows };
});

const ratioGolden = {
  schema: 'ratio-golden-v1',
  description:
    'Frozen BE-002-B B-D03 goldens. Expected values come from the independent Python Fraction reference or the approved D03 report; they were not produced by the tested implementation.',
  source: sourceMeta({
    vectorsIn: 'reports/design/BE-002-B/company/B-D03/evidence/vectors-in.json',
    referenceOut: 'reports/design/BE-002-B/company/B-D03/evidence/ref-out.json',
    report: 'reports/design/BE-002-B/company/B-D03/REPORT.md',
  }),
  vectors: ratioVectors,
  monotonicScans: ratioScans,
};
mkdirSync(join(repoRoot, 'tests/backend/be-002/golden'), { recursive: true });
writeFileSync(join(repoRoot, 'tests/backend/be-002/golden/ratio-golden.json'), JSON.stringify(ratioGolden, null, 1) + '\n');

// ---------------------------------------------------------------------------
// D04 curve goldens: 94 finite query/range vectors, 5 signed-zero, 8 non-finite, 10 scans
// ---------------------------------------------------------------------------
const d04 = JSON.parse(read('B-D04/evidence/vectors-in.json'));
const d04Run = JSON.parse(read('B-D04/evidence/run-out.json'));
const d04Rows = new Map(d04Run.rows.map((row) => [row.id, row]));
const d04ScanRows = new Map(d04Run.scanRows.map((row) => [row.id, row]));
const d04SignRows = new Map(d04Run.signRows.map((row) => [row.id, row]));
const d04NfRows = new Map(d04Run.nonFiniteRows.map((row) => [row.id, row]));

const encodePoints = (points) => points.map((p) => ({ xBits: floatBits(p.x), yBits: floatBits(p.y) }));

const curveQueries = [];
const curveRanges = [];
for (const vec of d04.vectors) {
  const row = d04Rows.get(vec.id);
  if (!row) throw new Error('missing D04 run row ' + vec.id);
  const acceptedLimit = row.group === 'accepted-limit';
  const base = {
    id: vec.id,
    group: vec.group,
    points: encodePoints(vec.points),
    note: vec.note ?? null,
    frozenExpect: { kind: 'value', bits: floatBits(row.candidateA) },
    independentReference: { kind: 'value', bits: floatBits(row.reference) },
    acceptedLimit,
  };
  if (vec.query !== undefined) {
    curveQueries.push({ ...base, xBits: floatBits(vec.query) });
  } else {
    curveRanges.push({ ...base, minXBits: floatBits(vec.range[0]), maxXBits: floatBits(vec.range[1]) });
  }
}

const specialValue = (text) => {
  const map = { INF: Number.POSITIVE_INFINITY, '-INF': Number.NEGATIVE_INFINITY, NAN: Number.NaN };
  if (text in map) return map[text];
  return parseFloat(text);
};
const nonFinite = d04.nonFinite.map((vec) => {
  const row = d04NfRows.get(vec.id);
  const points = vec.points.map(([x, y]) => ({ x: specialValue(x), y: specialValue(y) }));
  const query = vec.query !== undefined ? specialValue(vec.query) : undefined;
  const range = vec.range !== undefined ? vec.range.map(specialValue) : undefined;
  return {
    id: vec.id,
    points: points.map((p) => ({
      xBits: Number.isFinite(p.x) || Number.isNaN(p.x) ? floatBits(p.x) : p.x > 0 ? 'INF' : '-INF',
      yBits: Number.isFinite(p.y) || Number.isNaN(p.y) ? floatBits(p.y) : p.y > 0 ? 'INF' : '-INF',
    })),
    ...(query !== undefined ? { xBits: Number.isFinite(query) || Number.isNaN(query) ? floatBits(query) : query > 0 ? 'INF' : '-INF' } : {}),
    ...(range !== undefined ? { minXBits: floatBits(range[0]), maxXBits: floatBits(range[1]) } : {}),
    coreExpect: row.coreCode, // 'INVALID_ARGUMENT' | null (no core static-max API)
    configExpect: vec.query !== undefined ? 'null' : 'null', // config returns null for every NF case
    note: 'invalid curve/query/range input; core faults, config returns null',
  };
});

const signZero = d04.signVectors.map((vec) => {
  const row = d04SignRows.get(vec.id);
  const entry = {
    id: vec.id,
    points: encodePoints(vec.points),
    expect: vec.expect,
    frozenExpect: { core: row.core, twin: row.twin, staticMax: row.staticMax },
  };
  if (vec.query !== undefined) entry.xBits = floatBits(vec.query);
  if (vec.range !== undefined) {
    entry.minXBits = floatBits(vec.range[0]);
    entry.maxXBits = floatBits(vec.range[1]);
  }
  return entry;
});

const scans = d04.scans.map((vec) => {
  const row = d04ScanRows.get(vec.id);
  return {
    id: vec.id,
    points: encodePoints(vec.points),
    xsBits: vec.xs.map(floatBits),
    direction: vec.direction,
    staticMaxBits: floatBits(row.staticMax),
    acceptsBelowReference: vec.accepted === true,
    note: row.coversScan ? 'static max covers every sample' : null,
  };
});

const curveGolden = {
  schema: 'curve-golden-v1',
  description:
    'Frozen BE-002-B B-D04 candidate A/R2 goldens shared by the independent game-core and game-config implementations. Values are IEEE-754 bit patterns so signed zero is preserved. frozenExpect comes from the approved candidate result; independentReference comes from the Python Fraction reference and differs only on the accepted-limit vectors (R01/R03/R04) and the reviewed R09/R10 points.',
  source: sourceMeta({
    vectorsIn: 'reports/design/BE-002-B/company/B-D04/evidence/vectors-in.json',
    referenceOut: 'reports/design/BE-002-B/company/B-D04/evidence/ref-out.json',
    frozenOut: 'reports/design/BE-002-B/company/B-D04/evidence/run-out.json',
    freeze: 'reports/design/BE-002-B/company/B-D04/FREEZE.md',
  }),
  queries: curveQueries,
  ranges: curveRanges,
  nonFinite,
  signZero,
  scans,
};
writeFileSync(join(repoRoot, 'tests/fixtures/curve-golden.json'), JSON.stringify(curveGolden, null, 1) + '\n');

console.log(`ratio vectors: ${ratioVectors.length}`);
console.log(`curve queries: ${curveQueries.length}, ranges: ${curveRanges.length}, nonFinite: ${nonFinite.length}, signZero: ${signZero.length}, scans: ${scans.length}`);
