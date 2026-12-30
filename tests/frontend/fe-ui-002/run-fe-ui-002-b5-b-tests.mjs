/**
 * FE-UI-002 B5-B World Map & Fishing Spot Selection Test Runner.
 * Covers B5-B-01 through B5-B-08 (assets, isolation, Nat math, Cover/GAP-01 geometry,
 * lazy loading & degradation, safe unlock confirmation, draft carry & invalidation,
 * safety preemption, 4-viewport bounds, and unmodified BE-009 E2E).
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const compiledDir = path.join(__dirname, '.compiled-b5-b');
const tscBin = path.join(repoRoot, 'node_modules', 'typescript', 'bin', 'tsc');
const syncScript = path.join(repoRoot, 'apps', 'game-client', 'scripts', 'sync-be009-runtime.mjs');

const syncArgs = process.argv.includes('--no-build') ? [syncScript, '--no-build'] : [syncScript];
const syncRes = spawnSync(process.execPath, syncArgs, { cwd: repoRoot, stdio: 'inherit' });
if (syncRes.status !== 0) {
  process.exit(syncRes.status || 1);
}

fs.rmSync(compiledDir, { recursive: true, force: true });

try {
  const compile = spawnSync(
    process.execPath,
    [tscBin, '--project', path.join(__dirname, 'tsconfig.b5-b.json')],
    { cwd: repoRoot, encoding: 'utf8' }
  );
  if (compile.status !== 0) {
    console.error('[FE-UI-002 B5-B Tests] FAIL: TypeScript compile failed:\n', compile.stdout, compile.stderr);
    process.exit(compile.status || 1);
  }

  function patchRelativeJs(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) patchRelativeJs(full);
      else if (entry.name.endsWith('.js')) {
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

  const testFile = path.join(
    compiledDir,
    'tests',
    'frontend',
    'fe-ui-002',
    'fe-ui-002-b5-b-worldmap.test.js'
  );
  const loaderHref = pathToFileURL(path.join(__dirname, 'cc-test-loader-v2.mjs')).href;
  const run = spawnSync(process.execPath, ['--import', loaderHref, '--test', testFile], {
    cwd: repoRoot,
    stdio: 'inherit',
  });
  process.exitCode = run.status ?? 1;
} finally {
  fs.rmSync(compiledDir, { recursive: true, force: true });
}
