/**
 * Runs the original independent OBS-05 lifecycle probe (`512f0f66...`) read-only from the review archive
 * against the current compiled frontend runtime inside an isolated temporary directory.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const ARCHIVE_SHA = '512f0f668af44583cada73cdbccfd70b05f81dfb';
const outJson = path.join(repoRoot, 'reports/frontend/FE-003-R3/evidence/green/obs05-lifecycle.json');

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-r3-obs05-'));
try {
  const compiledDir = path.join(tmpRoot, 'compiled');
  const probePath = path.join(tmpRoot, 'obs05-lifecycle.mjs');

  const probeSource = execFileSync(
    'git',
    ['-C', repoRoot, 'show', `${ARCHIVE_SHA}:reports/frontend/FE-003-FINAL-REVIEW/probes/obs05-lifecycle.mjs`],
    { encoding: 'utf8', maxBuffer: 5 * 1024 * 1024 }
  );
  fs.writeFileSync(probePath, probeSource, 'utf8');

  const tscBin = path.join(repoRoot, 'node_modules/typescript/bin/tsc');
  const tscRes = spawnSync(
    process.execPath,
    [tscBin, '-p', 'tests/frontend/fe-003-r1/tsconfig.json', '--outDir', compiledDir],
    { cwd: repoRoot, encoding: 'utf8' }
  );
  if (tscRes.status !== 0) {
    throw new Error(`tsc failed (${tscRes.status}): ${tscRes.stdout}\n${tscRes.stderr}`);
  }

  fs.cpSync(
    path.join(repoRoot, 'apps/game-client/assets/scripts/runtime-dist'),
    path.join(compiledDir, 'apps/game-client/assets/scripts/runtime-dist'),
    { recursive: true }
  );

  // Patch extensionless relative ESM imports inside compiledDir
  const patchDir = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) patchDir(full);
      else if (e.name.endsWith('.js')) {
        const before = fs.readFileSync(full, 'utf8');
        const after = before.replace(/(from\s+['"])(\.\.?\/[^'"]+?)(['"])/g, (m, p1, spec, p3) => {
          if (spec.endsWith('.js') || spec.endsWith('.mjs') || spec.endsWith('.json')) return m;
          return `${p1}${spec}.js${p3}`;
        });
        if (after !== before) fs.writeFileSync(full, after, 'utf8');
      }
    }
  };
  patchDir(compiledDir);

  const res = spawnSync(process.execPath, [probePath, `--compiled=${compiledDir}`, `--out=${outJson}`], {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: 'inherit',
  });
  if (res.status !== 0) {
    process.exit(res.status || 1);
  }
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
