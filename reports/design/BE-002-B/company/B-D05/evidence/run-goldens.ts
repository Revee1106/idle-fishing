// B-D05 freeze evidence: verify option C (alpha === 1 exact path) against the
// independent Python golden reference.
//
// The expectations in golden-exact-out.json come from ref_golden.py (Python
// integers), never from this file or from the prototype under test.
//
// Checks per golden vector:
//   1. U53 contract: u is exactly j / 2^53 and BigInt(u * 2^53) recovers j;
//   2. option C selects the exact BigInt path for alpha === 1;
//   3. selectedIndex === exactIndex (independent reference);
//   4. selectedWeight = a + selectedIndex is in [a, b] and a safe integer;
//   5. the pre-freeze float expression is recorded, so a float/ exact split
//      (S01) is visible without being mistaken for an option-C failure.
//
// Usage:  node run-goldens.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sampleIndexAlpha1ExactBigInt, sampleIndexOptionC, u53FromIndex } from './proto-sampler.ts';
import { selectFrozenIndex } from './cross-runtime-runner.ts';

const HERE = dirname(fileURLToPath(import.meta.url));

interface GoldenVector {
  id: string;
  a: number;
  b: number;
  n: number;
  alphaBits: string;
  uBits: string;
  j: number | string;
  note: string;
}

interface GoldenExact {
  id: string;
  exactIndex: number;
  exactWeight: number;
  safeInteger: boolean;
  diagnosticFloatIndex: number;
}

const pack = JSON.parse(readFileSync(resolve(HERE, 'golden-vectors-in.json'), 'utf8')) as {
  schema: string;
  count: number;
  vectors: GoldenVector[];
};
const exactDoc = JSON.parse(readFileSync(resolve(HERE, 'golden-exact-out.json'), 'utf8')) as {
  schema: string;
  count: number;
  failures: string[];
  results: GoldenExact[];
};
const exactById = new Map(exactDoc.results.map((r) => [r.id, r]));

const POW2_53 = 9007199254740992;

function hexToF64(hex: string): number {
  const view = new DataView(new ArrayBuffer(8));
  const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
  view.setUint32(0, parseInt(clean.slice(0, 8), 16) >>> 0, false);
  view.setUint32(4, parseInt(clean.slice(8, 16), 16) >>> 0, false);
  return view.getFloat64(0, false);
}

const rows: {
  id: string;
  a: number;
  b: number;
  n: number;
  j: number | string;
  uRecoveredJ: string;
  u53Contract: boolean;
  selectedAlgorithm: string;
  selectedIndex: number;
  selectedWeight: number;
  exactIndex: number;
  exactWeight: number;
  indexMatchesExact: boolean;
  weightMatchesExact: boolean;
  protoMatchesRunner: boolean;
  rangeOk: boolean;
  safeInteger: boolean;
  floatIndex: number;
  floatDiffersFromExact: boolean;
  note: string;
}[] = [];
const failures: string[] = [];

if (pack.count !== exactDoc.count) {
  failures.push(`count mismatch: vectors=${pack.count} exact=${exactDoc.count}`);
}

for (const v of pack.vectors) {
  const exact = exactById.get(v.id);
  if (!exact) {
    failures.push(`${v.id}: missing exact reference`);
    continue;
  }
  const alpha = hexToF64(v.alphaBits);
  const u = hexToF64(v.uBits);
  const jDeclared = BigInt(String(v.j));

  // 1. U53 contract.
  const uRecoveredJ = BigInt(u * POW2_53);
  const u53Contract = uRecoveredJ === jDeclared && u53FromIndex(jDeclared) === u;
  if (!u53Contract) failures.push(`${v.id}: U53 contract violated (j=${uRecoveredJ})`);

  // 2. Option C selection via the cross-runtime runner helper.
  const diagnosticFloatIndex = Math.floor(v.n * Math.pow(u, alpha));
  const selected = selectFrozenIndex(v.a, v.n, alpha, u, diagnosticFloatIndex);
  const protoIndex = sampleIndexOptionC(v.n, alpha, u);

  // 3./4. Exactness, range, safe integer.
  const indexMatchesExact = selected.selectedIndex === exact.exactIndex;
  const weightMatchesExact = selected.selectedWeight === exact.exactWeight;
  const rangeOk = selected.selectedWeight >= v.a && selected.selectedWeight <= v.b;
  const safeInteger = Number.isSafeInteger(selected.selectedWeight) && selected.selectedWeight >= 0;
  if (alpha === 1 && selected.selectedAlgorithm !== 'alpha1-bigint-exact') {
    failures.push(`${v.id}: alpha=1 must select the exact BigInt path, got ${selected.selectedAlgorithm}`);
  }
  if (!indexMatchesExact) {
    failures.push(`${v.id}: selectedIndex ${selected.selectedIndex} != exact ${exact.exactIndex}`);
  }
  if (!weightMatchesExact) {
    failures.push(`${v.id}: selectedWeight ${selected.selectedWeight} != exact ${exact.exactWeight}`);
  }
  if (!rangeOk) failures.push(`${v.id}: selectedWeight outside [a, b]`);
  if (!safeInteger) failures.push(`${v.id}: selectedWeight is not a safe integer`);
  if (protoIndex !== selected.selectedIndex) {
    failures.push(`${v.id}: proto sampleIndexOptionC ${protoIndex} != runner selection ${selected.selectedIndex}`);
  }
  if (alpha === 1 && sampleIndexAlpha1ExactBigInt(v.n, u) !== exact.exactIndex) {
    failures.push(`${v.id}: standalone BigInt helper disagrees with the exact reference`);
  }

  rows.push({
    id: v.id,
    a: v.a,
    b: v.b,
    n: v.n,
    j: jDeclared.toString(),
    uRecoveredJ: uRecoveredJ.toString(),
    u53Contract,
    selectedAlgorithm: selected.selectedAlgorithm,
    selectedIndex: selected.selectedIndex,
    selectedWeight: selected.selectedWeight,
    exactIndex: exact.exactIndex,
    exactWeight: exact.exactWeight,
    indexMatchesExact,
    weightMatchesExact,
    protoMatchesRunner: protoIndex === selected.selectedIndex,
    rangeOk,
    safeInteger,
    floatIndex: exact.diagnosticFloatIndex,
    floatDiffersFromExact: exact.diagnosticFloatIndex !== exact.exactIndex,
    note: v.note,
  });
}

const floatSplitIds = rows.filter((r) => r.floatDiffersFromExact).map((r) => r.id);
const summary = {
  environment: { node: process.version, v8: process.versions.v8, platform: `${process.platform} ${process.arch}` },
  goldenCount: rows.length,
  exactReference: 'ref_golden.py (Python int arithmetic, independent of BigInt)',
  algorithmSelections: {
    'alpha1-bigint-exact': rows.filter((r) => r.selectedAlgorithm === 'alpha1-bigint-exact').length,
  },
  indexMatchesExact: rows.filter((r) => r.indexMatchesExact).length,
  weightMatchesExact: rows.filter((r) => r.weightMatchesExact).length,
  rangeOk: rows.filter((r) => r.rangeOk).length,
  safeInteger: rows.filter((r) => r.safeInteger).length,
  floatSplitIds,
  floatSplitCount: floatSplitIds.length,
  failures,
};
const allPass = failures.length === 0 && rows.every((r) => r.u53Contract);

writeFileSync(resolve(HERE, 'golden-out.json'), JSON.stringify({ allPass, summary, rows }, null, 2) + '\n', 'utf8');

const lines: string[] = [];
lines.push('B-D05 golden vectors -- option C (alpha === 1 exact BigInt path)');
lines.push(`node ${process.version} / V8 ${process.versions.v8} / ${process.platform} ${process.arch}`);
lines.push(`golden vectors: ${rows.length}; exact reference: ref_golden.py (independent)`);
lines.push('');
lines.push('id   n                     j                  selected exactIndex  weight          exactWeight     floatIdx  alg');
for (const r of rows) {
  lines.push(
    `${r.id}  ${String(r.n).padEnd(21)} ${r.j.padEnd(18)} ${String(r.selectedIndex).padEnd(9)} ${String(r.exactIndex).padEnd(11)} ${String(r.selectedWeight).padEnd(15)} ${String(r.exactWeight).padEnd(15)} ${String(r.floatIndex).padEnd(9)} ${r.selectedAlgorithm}`,
  );
}
lines.push('');
lines.push(`U53 contract held: ${rows.filter((r) => r.u53Contract).length}/${rows.length}`);
lines.push(`index == exact: ${summary.indexMatchesExact}/${rows.length}`);
lines.push(`weight == exact: ${summary.weightMatchesExact}/${rows.length}`);
lines.push(`range and safe integer: ${summary.rangeOk}/${rows.length}, ${summary.safeInteger}/${rows.length}`);
lines.push(`pre-freeze float expression differs from exact on: ${floatSplitIds.join(', ') || '(none)'}`);
lines.push(`failures: ${failures.length}`);
for (const f of failures) lines.push(`  FAIL ${f}`);
lines.push(`ALL PASS: ${allPass}`);
writeFileSync(resolve(HERE, 'golden-out.txt'), lines.join('\n') + '\n', 'utf8');
console.log(lines.join('\n'));
if (!allPass) process.exitCode = 1;
