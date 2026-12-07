/**
 * FE-003-R1 Node Test Runner (R1-01 Provenance + R1-03 WeChat/Path + R1-05 Destroy Lifecycle).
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

const syncRes = spawnSync(process.execPath, [syncScript], { cwd: repoRoot, stdio: 'inherit' });
if (syncRes.status !== 0) {
  console.error('[FE-003-R1 Tests] FAIL: sync-be009-runtime failed');
  process.exit(syncRes.status || 1);
}

fs.rmSync(compiledDir, { recursive: true, force: true });
const compile = spawnSync(
  process.execPath,
  [tscBin, '--project', path.join(__dirname, 'tsconfig.json')],
  { cwd: repoRoot, encoding: 'utf8' }
);
if (compile.status !== 0) {
  console.error('[FE-003-R1 Tests] FAIL: tsc compile failed:\n', compile.stdout, compile.stderr);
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

const testFiles = [
  path.join(__dirname, 'r1-01-provenance.test.mjs'),
  path.join(compiledDir, 'tests', 'frontend', 'fe-003-r1', 'r1-03-wechat-and-paths.test.js'),
  path.join(compiledDir, 'tests', 'frontend', 'fe-003-r1', 'r1-05-destroy-lifecycle.test.js'),
];

const run = spawnSync(process.execPath, ['--test', ...testFiles], {
  cwd: repoRoot,
  stdio: 'inherit',
});
process.exit(run.status ?? 1);
