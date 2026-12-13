/**
 * FE-UI-001 Strict TypeScript & Node Test Runner (Checkpoints A, B, B-R1 & C).
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const compiledDir = path.join(__dirname, '.compiled');
const tscBin = path.join(repoRoot, 'node_modules', 'typescript', 'bin', 'tsc');
const syncScript = path.join(repoRoot, 'apps', 'game-client', 'scripts', 'sync-be009-runtime.mjs');

if (!fs.existsSync(tscBin)) {
  console.error('[FE-UI-001 Tests] FAIL: TypeScript compiler missing at', tscBin);
  process.exit(2);
}

const syncRes = spawnSync(process.execPath, [syncScript], { cwd: repoRoot, stdio: 'inherit' });
if (syncRes.status !== 0) {
  console.error('[FE-UI-001 Tests] FAIL: BE-009 runtime artifact sync failed');
  process.exit(syncRes.status || 1);
}

fs.rmSync(compiledDir, { recursive: true, force: true });

const compile = spawnSync(
  process.execPath,
  [tscBin, '--project', path.join(__dirname, 'tsconfig.json')],
  { cwd: repoRoot, encoding: 'utf8' }
);

if (compile.status !== 0) {
  console.error('[FE-UI-001 Tests] FAIL: TypeScript strict compile failed:\n', compile.stdout, compile.stderr);
  process.exit(compile.status || 1);
}

function patchRelativeJs(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      patchRelativeJs(full);
    } else if (entry.name.endsWith('.js')) {
      let text = fs.readFileSync(full, 'utf8');
      text = text.replace(/(from\s+['"])(\.\.?\/[^'"]+?)(['"])/g, (match, p1, spec, p3) =>
        spec.endsWith('.js') || spec.endsWith('.mjs') || spec.endsWith('.json')
          ? match
          : `${p1}${spec}.js${p3}`
      );
      fs.writeFileSync(full, text, 'utf8');
    }
  }
}
patchRelativeJs(compiledDir);

const srcRuntimeDist = path.join(repoRoot, 'apps', 'game-client', 'assets', 'scripts', 'runtime-dist');
const dstRuntimeDist = path.join(compiledDir, 'apps', 'game-client', 'assets', 'scripts', 'runtime-dist');
fs.cpSync(srcRuntimeDist, dstRuntimeDist, { recursive: true });

const compiledTests = [
  path.join(compiledDir, 'tests', 'frontend', 'fe-ui-001', 'fe-ui-001-checkpoint-a.test.js'),
  path.join(compiledDir, 'tests', 'frontend', 'fe-ui-001', 'fe-ui-001-checkpoint-b.test.js'),
  path.join(compiledDir, 'tests', 'frontend', 'fe-ui-001', 'fe-ui-001-checkpoint-b-r1.test.js'),
  path.join(compiledDir, 'tests', 'frontend', 'fe-ui-001', 'fe-ui-001-checkpoint-c.test.js'),
  path.join(compiledDir, 'tests', 'frontend', 'fe-ui-001', 'fe-ui-001-checkpoint-c-r1.test.js'),
];
for (const testFile of compiledTests) {
  if (!fs.existsSync(testFile)) {
    console.error('[FE-UI-001 Tests] FAIL: Compiled test missing:', testFile);
    process.exit(1);
  }
}

const loaderHref = pathToFileURL(path.join(__dirname, 'cc-test-loader.mjs')).href;
const run = spawnSync(process.execPath, ['--import', loaderHref, '--test', ...compiledTests], {
  cwd: repoRoot,
  stdio: 'inherit',
});

process.exit(run.status ?? 1);
