// B-D05 freeze evidence: regenerate the Node/V8 cross-runtime report for the
// FROZEN algorithm (option C) from the existing deterministic vector pack.
//
// This intentionally does not rerun the full experiment suite: the vector pack is
// unchanged, and rerunning the 2M-iteration benchmarks would perturb unrelated
// recorded timings.  Only the report consumed by the comparator is refreshed.
//
// Usage:  node run-cross-runtime.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  compareCrossRuntimeReports,
  runCrossRuntimeSuite,
  type CrossRuntimeReport,
  type CrossRuntimeVectorPack,
} from './cross-runtime-runner.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const packPath = resolve(HERE, 'cross-runtime-vectors.json');
const outPath = resolve(HERE, 'cross-runtime-v8-out.json');

const pack = JSON.parse(readFileSync(packPath, 'utf8')) as CrossRuntimeVectorPack;
const label = `Node ${process.version} / V8 ${process.versions.v8} / ${process.platform}-${process.arch}`;

const first = runCrossRuntimeSuite(pack, label);
const second = runCrossRuntimeSuite(pack, label);

const failures: string[] = [];
if (first.summaryDigestHex !== second.summaryDigestHex) {
  failures.push('run is not deterministic within one process');
}
if (first.schema !== 'b-d05-cross-runtime-report-v2') {
  failures.push(`unexpected schema ${first.schema}`);
}

const cmp = compareCrossRuntimeReports(first, second);
if (!cmp.structureValid) failures.push('structural comparison failed');
if (!cmp.rngExactMatch) failures.push('RNG outcomes differ between identical runs');
if (!cmp.sampleSelectedExactMatch) failures.push('selected results differ between identical runs');
if (!cmp.sampleDiagnosticBitExactMatch) failures.push('diagnostics differ between identical runs');
if (!cmp.bigIntAvailableOnBothSides) failures.push('BigInt path reported unavailable');

const alpha1Exact = first.sampleOutcomes.filter((o) => o.selectedAlgorithm === 'alpha1-bigint-exact').length;
const floatPath = first.sampleOutcomes.filter((o) => o.selectedAlgorithm === 'float-pow-clamped').length;

writeFileSync(outPath, JSON.stringify(first, null, 2) + '\n', 'utf8');

// Keep the experiment summary's fingerprint pointer in sync.  The full suite is
// deliberately not rerun (that would perturb recorded benchmark timings); only
// this single field refers to the cross-runtime report, so it is refreshed here.
const summaryPath = resolve(HERE, 'v8-experiments-out.json');
const summaryDoc = JSON.parse(readFileSync(summaryPath, 'utf8')) as {
  topic5_crossRuntime?: { v8SummaryDigestHex?: string };
};
const previousDigest = summaryDoc.topic5_crossRuntime?.v8SummaryDigestHex ?? '(none)';
if (summaryDoc.topic5_crossRuntime) {
  summaryDoc.topic5_crossRuntime.v8SummaryDigestHex = first.summaryDigestHex;
  writeFileSync(summaryPath, JSON.stringify(summaryDoc, null, 2) + '\n', 'utf8');
}

const lines: string[] = [];
lines.push('B-D05 cross-runtime report (frozen option C)');
lines.push(`runtime: ${label}`);
lines.push(`vectors: ${pack.rngVectors.length} RNG + ${pack.sampleVectors.length} sample`);
lines.push(`selection: ${alpha1Exact} alpha1-bigint-exact, ${floatPath} float-pow-clamped`);
lines.push(`digest: ${first.summaryDigestHex}`);
lines.push(`previous digest in v8-experiments-out.json: ${previousDigest}`);
lines.push(`deterministic rerun digest: ${second.summaryDigestHex}`);
lines.push(`selected exact match: ${cmp.sampleSelectedExactMatch}`);
lines.push(`diagnostic exact match: ${cmp.sampleDiagnosticBitExactMatch}`);
lines.push(`bigInt available on both sides: ${cmp.bigIntAvailableOnBothSides}`);
lines.push(`failures: ${failures.length}`);
for (const f of failures) lines.push(`  FAIL ${f}`);
lines.push(`ALL PASS: ${failures.length === 0}`);
writeFileSync(resolve(HERE, 'cross-runtime-out.txt'), lines.join('\n') + '\n', 'utf8');
console.log(lines.join('\n'));
if (failures.length > 0) process.exitCode = 1;
