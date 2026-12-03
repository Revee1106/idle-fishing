import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { cpus, totalmem } from 'node:os';
import {
  compareTargetAcceptance, exitCodeFor, performanceInput, runEnvironmentPerformance, runTargetAcceptance, targetInputs,
} from '../../../../packages/game-core/dist/cocos/acceptance/index.mjs';
import { environmentOracle } from '../../../../packages/game-core/dist/cocos/acceptance/oracle.mjs';

const [action, path, summaryPath] = process.argv.slice(2);
const label = `Node ${process.version} / V8 ${process.versions.v8} / ${process.platform}-${process.arch} / Cocos ESM artifacts`;
const save = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');
if (action === 'compare' && path) {
  try {
    const raw = JSON.parse(await readFile(path, 'utf8'));
    const result = compareTargetAcceptance(targetInputs, environmentOracle, raw);
    if (summaryPath) await save(summaryPath, result);
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = exitCodeFor(result.status);
  } catch (error) {
    console.error(JSON.stringify({ status: 'FAIL', issues: [String(error)] }));
    process.exitCode = 1;
  }
} else if (action === 'run' && path) {
  await mkdir(path, { recursive: true });
  const raw = runTargetAcceptance(targetInputs, label);
  const result = compareTargetAcceptance(targetInputs, environmentOracle, raw);
  await save(join(path, 'target-raw.json'), raw);
  await save(join(path, 'target-gates.json'), result);
  await save(join(path, 'runtime-metadata.json'), {
    label, node: process.version, v8: process.versions.v8, platform: process.platform, arch: process.arch,
    cpu: cpus()[0]?.model, logicalCpus: cpus().length, ramBytes: totalmem(),
  });
  let performanceIssues = [];
  if (result.status === 'PASS') {
    const load = runEnvironmentPerformance(performanceInput, () => performance.now(), 'node:perf_hooks performance.now', label);
    await save(join(path, 'environment-performance.json'), load);
    performanceIssues = load.issues;
  }
  const status = performanceIssues.length ? 'FAIL' : result.status;
  console.log(JSON.stringify({ status, environmentCases: result.environmentCases, issues: [...result.issues, ...performanceIssues] }, null, 2));
  process.exitCode = exitCodeFor(status);
} else {
  console.error('usage: run-node.mjs run <output-dir> | compare <target-raw.json> [gates.json]');
  process.exitCode = 1;
}
