/**
 * Node-side CLI for the BE-002-B acceptance assets.
 *
 * The verification functions (runner/compare/assemble/harness) are
 * platform-neutral; this file only performs Node file IO and report dumping.
 * The same JSON input contract can later run inside Cocos Web / WeChat
 * MiniGame.
 *
 * Usage:
 *   node tests/backend/be-002/cross-runtime/run-node.mjs [outputDir]
 *
 * Writes:
 *   cross-runtime-node-report.json   (b-d05-cross-runtime-report-v3, includes
 *                                    the 12 goldens executed by this runtime)
 *   core-math-node-report.json       (be002-core-math-report-v2)
 *   cross-runtime-gates.json         (gate summary + overall status)
 *
 * Exit codes: PASS 0, REVIEW_REQUIRED 2, FAIL 1. The CLI verifies the reports
 * (structure, golden completeness, exact results); it does not merely dump
 * JSON. REVIEW_REQUIRED and FAIL are never plain successes.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runAcceptance, exitCodeFor } from './harness.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.argv[2] ?? join(here, '../../../../reports/backend/BE-002-B/EVIDENCE');
mkdirSync(outputDir, { recursive: true });

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const data = {
  vectors: readJson(join(here, 'cross-runtime-vectors.json')),
  goldensIn: readJson(join(here, 'golden-vectors-in.json')),
  goldensExact: readJson(join(here, 'golden-exact-out.json')),
  baseline: readJson(join(here, 'node-baseline-report.json')),
  ratioGolden: readJson(join(here, '../golden/ratio-golden.json')),
  curveGolden: readJson(join(here, '../../../fixtures/curve-golden.json')),
  d06Reference: readJson(join(here, '../golden/d06-reference.json')),
  coreMathCases: readJson(join(here, '../golden/core-math-cases.json')),
  runtimeLabel: `Node ${process.version} / V8 ${process.versions.v8} / ${process.platform}-${process.arch}`,
};

const result = runAcceptance(data);
writeFileSync(join(outputDir, 'cross-runtime-node-report.json'), JSON.stringify(result.report, null, 1) + '\n');
writeFileSync(join(outputDir, 'core-math-node-report.json'), JSON.stringify(result.coreReport, null, 1) + '\n');

const summary = {
  runtimeLabel: data.runtimeLabel,
  vectors: {
    rng: data.vectors.rngVectors.length,
    samples: data.vectors.sampleVectors.length,
    goldens: data.goldensIn.vectors.length,
  },
  baselineDigest: data.baseline.summaryDigestHex,
  candidateDigest: result.report.summaryDigestHex,
  gates: {
    candidateSchemaValid: result.gates.schemaValid,
    baselineValid: result.gates.baselineValid,
    candidateIssues: result.gates.candidateIssues,
    baselineIssues: result.gates.baselineIssues,
    structureValid: result.gates.structureValid,
    rngExactMatch: result.gates.rngExactMatch,
    alpha1Checked: result.gates.alpha1Exact.checked,
    alpha1Valid: result.gates.alpha1Exact.valid,
    baselineAlpha1Valid: result.gates.baselineAlpha1Exact.valid,
    goldensChecked: result.gates.goldens.checked,
    goldensValid: result.gates.goldens.valid,
    bigIntAvailable: result.gates.bigIntAvailable,
    sampleSelectedExactMatch: result.gates.sampleSelectedExactMatch,
    hardGatesPassed: result.gates.hardGatesPassed,
    overallStatus: result.gates.overallStatus,
  },
  diagnosticDifferences: {
    powBitDiffs: result.gates.diagnosticDifferences.powBitDiffs.map((diff) => diff.id),
    rawIndexDiffs: result.gates.diagnosticDifferences.rawIndexDiffs.map((diff) => diff.id),
    clampedIndexDiffs: result.gates.diagnosticDifferences.clampedIndexDiffs.map((diff) => diff.id),
  },
  sampleSelectedDiffs: result.gates.sampleSelectedDiffs,
  coreMath: {
    valid: result.coreMath.valid,
    checked: result.coreMath.checked,
    issues: result.coreMath.issues,
  },
  overall: result.overall,
  note: 'Non-alpha=1 final differences are recorded, never auto-accepted. G2-01 (formal M05 sampler) is NOT_RUN.',
};
writeFileSync(join(outputDir, 'cross-runtime-gates.json'), JSON.stringify(summary, null, 1) + '\n');
console.log(JSON.stringify(summary, null, 1));
process.exitCode = exitCodeFor(result.overall);
