/**
 * Node-side CLI for the BE-002-B acceptance assets.
 *
 * The verification functions (runner.ts/compare.ts) are platform-neutral; this
 * file only performs Node file IO and report dumping. The same JSON input
 * contract can later run inside Cocos Web / WeChat MiniGame.
 *
 * Usage:
 *   node tests/backend/be-002/cross-runtime/run-node.mjs [outputDir]
 *
 * Writes:
 *   cross-runtime-node-report.json   (b-d05-cross-runtime-report-v2, current runtime)
 *   core-math-node-report.json       (be002-core-math-report-v1, D03/D04/D06 goldens)
 * Exits non-zero when any B-D05 hard gate fails.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCoreMathReport, runCrossRuntimeSuite, selectFrozenIndex } from './runner.ts';
import { evaluateD05Gates } from './compare.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.argv[2] ?? join(here, '../../../../reports/backend/BE-002-B/EVIDENCE');
mkdirSync(outputDir, { recursive: true });

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const vectors = readJson(join(here, 'cross-runtime-vectors.json'));
const goldensIn = readJson(join(here, 'golden-vectors-in.json'));
const goldensExact = readJson(join(here, 'golden-exact-out.json'));
const baseline = readJson(join(here, 'node-baseline-report.json'));
const ratioGolden = readJson(join(here, '../golden/ratio-golden.json'));
const curveGolden = readJson(join(here, '../../../fixtures/curve-golden.json'));
const d06Reference = readJson(join(here, '../golden/d06-reference.json'));

const runtimeLabel = `Node ${process.version} / V8 ${process.versions.v8} / ${process.platform}-${process.arch}`;
const report = runCrossRuntimeSuite(vectors, runtimeLabel);
writeFileSync(join(outputDir, 'cross-runtime-node-report.json'), JSON.stringify(report, null, 1) + '\n');

const goldens = goldensExact.results.map((row) => ({
  id: row.id,
  a: row.a,
  b: row.b,
  n: row.n,
  alphaBits: row.alphaBits,
  uBits: row.uBits,
  j: row.j,
  exactIndex: row.exactIndex,
  exactWeight: row.exactWeight,
}));
const gates = evaluateD05Gates({
  pack: vectors,
  baseline,
  candidate: report,
  goldens,
  selectIndex: (a, n, alpha, u) => selectFrozenIndex(a, n, alpha, u, 0).selectedIndex,
});

const coreMathInput = {
  schema: 'be002-core-math-golden-input-v1',
  ratio: ratioGolden.vectors.map((vector) => ({ id: vector.id, a: vector.a, kBits: vector.kBits, dBits: vector.dBits })),
  curveQueries: curveGolden.queries.map((vector) => ({ id: vector.id, points: vector.points, xBits: vector.xBits })),
  quant: d06Reference.quant.map((vector) => ({ id: vector.id, bits: vector.bits })),
  times: d06Reference.times.map((vector) => ({
    id: vector.id,
    done: vector.done,
    required: vector.required,
    start: vector.start,
    end: vector.end,
    rate: vector.rate,
  })),
  schedules: d06Reference.schedules.map((vector) => ({
    id: vector.id,
    done: vector.done,
    required: vector.required,
    start: vector.start,
    segments: vector.segments,
  })),
};
const coreReport = buildCoreMathReport(coreMathInput, runtimeLabel);
writeFileSync(join(outputDir, 'core-math-node-report.json'), JSON.stringify(coreReport, null, 1) + '\n');

const summary = {
  runtimeLabel,
  vectors: { rng: vectors.rngVectors.length, samples: vectors.sampleVectors.length, goldens: goldens.length },
  baselineDigest: baseline.summaryDigestHex,
  candidateDigest: report.summaryDigestHex,
  gates: {
    schemaValid: gates.schemaValid,
    structureValid: gates.structureValid,
    rngExactMatch: gates.rngExactMatch,
    alpha1Checked: gates.alpha1Exact.checked,
    alpha1Valid: gates.alpha1Exact.valid,
    goldensChecked: gates.goldens.checked,
    goldensValid: gates.goldens.valid,
    bigIntAvailable: gates.bigIntAvailable,
    sampleSelectedExactMatch: gates.sampleSelectedExactMatch,
    hardGatesPassed: gates.hardGatesPassed,
  },
  diagnosticDifferences: {
    powBitDiffs: gates.diagnosticDifferences.powBitDiffs.map((diff) => diff.id),
    rawIndexDiffs: gates.diagnosticDifferences.rawIndexDiffs.map((diff) => diff.id),
    clampedIndexDiffs: gates.diagnosticDifferences.clampedIndexDiffs.map((diff) => diff.id),
  },
  sampleSelectedDiffs: gates.sampleSelectedDiffs,
  note: 'Non-alpha=1 final differences are recorded, never auto-accepted. G2-01 (formal M05 sampler) is NOT_RUN.',
};
writeFileSync(join(outputDir, 'cross-runtime-gates.json'), JSON.stringify(summary, null, 1) + '\n');
console.log(JSON.stringify(summary, null, 1));
if (!gates.hardGatesPassed) process.exitCode = 1;
