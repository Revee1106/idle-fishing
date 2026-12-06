/**
 * FE-002 Strict TypeScript & Node Test Runner (Category A Unit + Category B Real BE-008 Engine E2E).
 *
 * 1. Ensures BE-008 formal dist/cocos runtime artifacts are freshly synced & audited.
 * 2. Compiles tests/frontend/fe-002/tsconfig.json under strict: true.
 * 3. Preserves `.mjs` specifiers verbatim and links synced `runtime-dist/` into `.compiled/`
 *    so Node executes the exact unmodified BE-008 `dist/cocos/*.mjs` artifacts.
 * 4. Runs all FE-002 test suites via `node --test` and exits non-zero on any failure.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const compiledDir = path.join(__dirname, '.compiled');
const tscBin = path.join(repoRoot, 'node_modules', 'typescript', 'bin', 'tsc');
const syncScript = path.join(repoRoot, 'apps', 'game-client', 'scripts', 'sync-be009-runtime.mjs');

if (!fs.existsSync(tscBin)) {
  console.error('[FE-002 Tests] FAIL: TypeScript compiler missing at', tscBin);
  process.exit(2);
}

// 1. Sync & audit BE-009 formal dist/cocos artifacts
const syncRes = spawnSync(process.execPath, [syncScript], { cwd: repoRoot, stdio: 'inherit' });
if (syncRes.status !== 0) {
  console.error('[FE-002 Tests] FAIL: BE-009 runtime artifact sync failed');
  process.exit(syncRes.status || 1);
}

// 2. Clean & compile strictly
fs.rmSync(compiledDir, { recursive: true, force: true });
const compile = spawnSync(
  process.execPath,
  [tscBin, '--project', path.join(__dirname, 'tsconfig.json')],
  { cwd: repoRoot, encoding: 'utf8' }
);
if (compile.status !== 0) {
  console.error('[FE-002 Tests] FAIL: TypeScript strict compile failed:\n', compile.stdout, compile.stderr);
  process.exit(compile.status || 1);
}

// 3. Patch extensionless relative TS imports -> .js (preserving .mjs/.js/.json untouched)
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

// 4. Mirror unmodified synced runtime-dist into .compiled so relative ../runtime-dist/**/*.mjs resolve identically
const srcRuntimeDist = path.join(repoRoot, 'apps', 'game-client', 'assets', 'scripts', 'runtime-dist');
const dstRuntimeDist = path.join(compiledDir, 'apps', 'game-client', 'assets', 'scripts', 'runtime-dist');
fs.cpSync(srcRuntimeDist, dstRuntimeDist, { recursive: true });

const testFiles = [
  path.join(compiledDir, 'tests', 'frontend', 'fe-002', 'fe002-controller-unit.test.js'),
  path.join(compiledDir, 'tests', 'frontend', 'fe-002', 'fe002-real-engine-e2e.test.js'),
];
for (const tf of testFiles) {
  if (!fs.existsSync(tf)) {
    console.error('[FE-002 Tests] FAIL: Compiled test missing:', tf);
    process.exit(1);
  }
}

const run = spawnSync(process.execPath, ['--test', ...testFiles], {
  cwd: repoRoot,
  stdio: 'inherit',
});
process.exit(run.status ?? 1);
