/**
 * BE-002 FINAL-02 Official Comparator Wrapper + Supplementary Exact Cross-Runtime State Comparison.
 *
 * Does NOT modify backend comparator, goldens, or expectations.
 * Usage:
 *   node tests/frontend/be-002-final/compare-supplementary.mjs <target-evidence-dir>
 *
 * Expects in <target-evidence-dir>:
 *   - target-raw.json (required)
 *   - environment-performance.json (optional; if present, verified against frozen Node perf baseline)
 *
 * Writes into <target-evidence-dir>:
 *   - target-gates.json (produced verbatim by tests/backend/be-002/portable/run-node.mjs compare)
 *   - official-compare.log (stdout/stderr + real exit code of backend comparator)
 *   - supplementary-comparison.json (exact RNG-02/RNG-03 sequence + 24h perf full-state comparison vs FINAL-01 Node baseline)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');

const evidenceDirArg = process.argv[2];
if (!evidenceDirArg) {
  console.error('Usage: node tests/frontend/be-002-final/compare-supplementary.mjs <target-evidence-dir>');
  process.exit(2);
}

const evidenceDir = path.resolve(evidenceDirArg);
const targetRawPath = path.join(evidenceDir, 'target-raw.json');
const targetGatesPath = path.join(evidenceDir, 'target-gates.json');
const targetPerfPath = path.join(evidenceDir, 'environment-performance.json');
const officialCompareLogPath = path.join(evidenceDir, 'official-compare.log');
const suppOutPath = path.join(evidenceDir, 'supplementary-comparison.json');

const nodeRawBaselinePath = path.join(repoRoot, 'reports/backend/BE-002-FINAL/evidence/portable-node/target-raw.json');
const nodePerfBaselinePath = path.join(repoRoot, 'reports/backend/BE-002-FINAL/evidence/portable-node/environment-performance.json');
const backendComparatorScript = path.join(repoRoot, 'tests/backend/be-002/portable/run-node.mjs');

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function deepExactDiff(expected, actual, at = '$', diffs = [], limit = 50) {
  if (diffs.length >= limit) return diffs;
  if (Object.is(expected, actual)) return diffs;
  if (typeof expected !== typeof actual || expected === null || actual === null) {
    diffs.push({ path: at, expected, actual });
    return diffs;
  }
  if (Array.isArray(expected) || Array.isArray(actual)) {
    if (!Array.isArray(expected) || !Array.isArray(actual)) {
      diffs.push({ path: at, expectedType: Array.isArray(expected) ? 'array' : typeof expected, actualType: Array.isArray(actual) ? 'array' : typeof actual });
      return diffs;
    }
    if (expected.length !== actual.length) {
      diffs.push({ path: `${at}.length`, expected: expected.length, actual: actual.length });
    }
    const n = Math.min(expected.length, actual.length);
    for (let i = 0; i < n; i++) {
      deepExactDiff(expected[i], actual[i], `${at}[${i}]`, diffs, limit);
      if (diffs.length >= limit) break;
    }
    return diffs;
  }
  if (typeof expected === 'object') {
    const expKeys = Object.keys(expected).sort();
    const actKeys = Object.keys(actual).sort();
    if (expKeys.length !== actKeys.length || expKeys.some((k, i) => k !== actKeys[i])) {
      diffs.push({ path: `${at}.__keys__`, expected: expKeys, actual: actKeys });
      return diffs;
    }
    for (const k of expKeys) {
      deepExactDiff(expected[k], actual[k], `${at}.${k}`, diffs, limit);
      if (diffs.length >= limit) break;
    }
    return diffs;
  }
  diffs.push({ path: at, expected, actual });
  return diffs;
}

if (!fs.existsSync(targetRawPath)) {
  console.error(`[BE002 Compare] Missing target-raw.json at ${targetRawPath}`);
  process.exit(1);
}

// 1. Run official frozen backend comparator verbatim
const compareArgs = [backendComparatorScript, 'compare', targetRawPath, targetGatesPath];
const compareCmd = `node ${compareArgs.map((a) => path.relative(repoRoot, a).replace(/\\/g, '/')).join(' ')}`;
const comp = spawnSync(process.execPath, compareArgs, {
  cwd: repoRoot,
  encoding: 'utf8',
  maxBuffer: 20 * 1024 * 1024,
});

const officialLog = [
  `Command: ${compareCmd}`,
  `ExitCode: ${comp.status}`,
  `TargetRawSHA256: ${sha256File(targetRawPath)}`,
  `TargetGatesExists: ${fs.existsSync(targetGatesPath)}`,
  ``,
  `=== STDOUT ===`,
  comp.stdout || '',
  ``,
  `=== STDERR ===`,
  comp.stderr || '',
].join('\n');
fs.writeFileSync(officialCompareLogPath, officialLog, 'utf8');

let officialGates = null;
if (fs.existsSync(targetGatesPath)) {
  try {
    officialGates = JSON.parse(fs.readFileSync(targetGatesPath, 'utf8'));
  } catch {
    officialGates = null;
  }
}

// 2. Supplementary comparison #1: foundation.rng02 & foundation.rng03 exact sequence vs FINAL-01 frozen Node baseline
const nodeRaw = JSON.parse(fs.readFileSync(nodeRawBaselinePath, 'utf8'));
const targetRaw = JSON.parse(fs.readFileSync(targetRawPath, 'utf8'));

const rng02Diffs = deepExactDiff(nodeRaw.foundation?.rng02, targetRaw.foundation?.rng02, '$.foundation.rng02');
const rng03Diffs = deepExactDiff(nodeRaw.foundation?.rng03, targetRaw.foundation?.rng03, '$.foundation.rng03');

const rngComparison = {
  baselineFile: path.relative(repoRoot, nodeRawBaselinePath).replace(/\\/g, '/'),
  baselineSha256: sha256File(nodeRawBaselinePath),
  targetSha256: sha256File(targetRawPath),
  targetRuntimeLabel: targetRaw.runtimeLabel ?? null,
  rng02: {
    status: rng02Diffs.length === 0 ? 'EXACT_MATCH' : 'DIFF',
    continuousLength: Array.isArray(targetRaw.foundation?.rng02?.continuous) ? targetRaw.foundation.rng02.continuous.length : null,
    restoredLength: Array.isArray(targetRaw.foundation?.rng02?.restored) ? targetRaw.foundation.rng02.restored.length : null,
    diffCount: rng02Diffs.length,
    diffs: rng02Diffs,
  },
  rng03: {
    status: rng03Diffs.length === 0 ? 'EXACT_MATCH' : 'DIFF',
    withoutEnvironmentLength: Array.isArray(targetRaw.foundation?.rng03?.withoutEnvironment) ? targetRaw.foundation.rng03.withoutEnvironment.length : null,
    withEnvironmentLength: Array.isArray(targetRaw.foundation?.rng03?.withEnvironment) ? targetRaw.foundation.rng03.withEnvironment.length : null,
    diffCount: rng03Diffs.length,
    diffs: rng03Diffs,
  },
};

// 3. Supplementary comparison #2: 24h environment performance full business state vs FINAL-01 frozen Node perf baseline
let perfComparison = { status: 'NOT_PRESENT', reason: 'environment-performance.json not found in evidence directory' };
if (fs.existsSync(targetPerfPath)) {
  const nodePerf = JSON.parse(fs.readFileSync(nodePerfBaselinePath, 'utf8'));
  const targetPerf = JSON.parse(fs.readFileSync(targetPerfPath, 'utf8'));

  const stripPerfNonBusiness = (perfDoc) => ({
    schema: perfDoc.schema,
    config: perfDoc.config,
    regionIds: perfDoc.regionIds,
    rootSeed: perfDoc.rootSeed,
    initialRng: perfDoc.initialRng,
    initialAt: perfDoc.initialAt,
    target: perfDoc.target,
    sliceBudget: perfDoc.sliceBudget,
    warmups: perfDoc.warmups,
    matchesContinuous: perfDoc.matchesContinuous,
    issues: perfDoc.issues,
    samples: Array.isArray(perfDoc.samples)
      ? perfDoc.samples.map((s) => ({
          slices: s.slices,
          one: s.one,
          split: s.split,
        }))
      : perfDoc.samples,
  });

  const nodeBusiness = stripPerfNonBusiness(nodePerf);
  const targetBusiness = stripPerfNonBusiness(targetPerf);
  const perfDiffs = deepExactDiff(nodeBusiness, targetBusiness, '$.environmentPerformance');

  const timingStats = Array.isArray(targetPerf.samples)
    ? {
        sampleCount: targetPerf.samples.length,
        continuousMs: targetPerf.samples.map((s) => s.continuousMs),
        slicedTotalMs: targetPerf.samples.map((s) => s.slicedTotalMs),
        maxSliceMs: targetPerf.samples.map((s) => s.maxSliceMs),
        slices: targetPerf.samples.map((s) => s.slices),
        minContinuousMs: Math.min(...targetPerf.samples.map((s) => s.continuousMs)),
        maxContinuousMs: Math.max(...targetPerf.samples.map((s) => s.continuousMs)),
        minSlicedTotalMs: Math.min(...targetPerf.samples.map((s) => s.slicedTotalMs)),
        maxSlicedTotalMs: Math.max(...targetPerf.samples.map((s) => s.slicedTotalMs)),
        overallMaxSliceMs: Math.max(...targetPerf.samples.map((s) => s.maxSliceMs)),
      }
    : null;

  perfComparison = {
    status: perfDiffs.length === 0 ? 'EXACT_MATCH' : 'DIFF',
    baselineFile: path.relative(repoRoot, nodePerfBaselinePath).replace(/\\/g, '/'),
    baselineSha256: sha256File(nodePerfBaselinePath),
    targetSha256: sha256File(targetPerfPath),
    targetRuntimeLabel: targetPerf.runtimeLabel ?? null,
    targetTimer: targetPerf.timer ?? null,
    excludedFields: ['runtimeLabel', 'timer', 'samples[*].continuousMs', 'samples[*].slicedTotalMs', 'samples[*].maxSliceMs'],
    matchesContinuous: targetPerf.matchesContinuous,
    timingStats,
    diffCount: perfDiffs.length,
    diffs: perfDiffs,
  };
}

// 4. Extract any REVIEW_REQUIRED or diagnostic differences from officialGates for transparent reporting
const d05Summary = officialGates?.d05
  ? {
      overallStatus: officialGates.d05.overallStatus,
      hardGatesPassed: officialGates.d05.hardGatesPassed,
      rngExactMatch: officialGates.d05.rngExactMatch,
      alpha1Checked: officialGates.d05.alpha1Exact?.checked ?? null,
      alpha1Failures: officialGates.d05.alpha1Exact?.failures ?? [],
      goldensChecked: officialGates.d05.goldens?.checked ?? null,
      goldenFailures: officialGates.d05.goldens?.failures ?? [],
      bigIntAvailable: officialGates.d05.bigIntAvailable ?? null,
      sampleSelectedExactMatch: officialGates.d05.sampleSelectedExactMatch ?? null,
      sampleSelectedDiffCount: officialGates.d05.sampleSelectedDiffs?.length ?? 0,
      sampleSelectedDiffs: officialGates.d05.sampleSelectedDiffs ?? [],
      diagnosticDifferences: officialGates.d05.diagnosticDifferences ?? null,
    }
  : null;

const supplementaryOk =
  rngComparison.rng02.status === 'EXACT_MATCH' &&
  rngComparison.rng03.status === 'EXACT_MATCH' &&
  (perfComparison.status === 'EXACT_MATCH' || perfComparison.status === 'NOT_PRESENT');

const report = {
  schema: 'be002-final-supplementary-comparison-v1',
  comparedAtUtc: new Date().toISOString(),
  officialComparator: {
    command: compareCmd,
    exitCode: comp.status,
    status: officialGates?.status ?? 'UNKNOWN',
    issues: officialGates?.issues ?? [],
    coreMathValid: officialGates?.coreMath?.valid ?? null,
    environmentCases: officialGates?.environmentCases ?? null,
    d05Summary,
  },
  supplementaryFoundationRng: rngComparison,
  supplementaryEnvironmentPerformance: perfComparison,
  supplementaryExactMatch: supplementaryOk,
};

fs.writeFileSync(suppOutPath, JSON.stringify(report, null, 2) + '\n', 'utf8');

console.log(JSON.stringify({
  officialExitCode: comp.status,
  officialStatus: officialGates?.status ?? 'UNKNOWN',
  rng02: rngComparison.rng02.status,
  rng03: rngComparison.rng03.status,
  perfState: perfComparison.status,
  supplementaryExactMatch: supplementaryOk,
}, null, 2));

if (!supplementaryOk) {
  process.exit(1);
}
process.exit(comp.status ?? 1);
