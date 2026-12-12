/**
 * FE-UI-001 Checkpoint A Strict TypeScript & Node Test Runner.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const compiledDir = path.join(__dirname, '.compiled');
const tscBin = path.join(repoRoot, 'node_modules', 'typescript', 'bin', 'tsc');

if (!fs.existsSync(tscBin)) {
  console.error('[FE-UI-001 Tests] FAIL: TypeScript compiler missing at', tscBin);
  process.exit(2);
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
        spec.endsWith('.js') || spec.endsWith('.json') ? match : `${p1}${spec}.js${p3}`
      );
      fs.writeFileSync(full, text, 'utf8');
    }
  }
}
patchRelativeJs(compiledDir);

const compiledTest = path.join(compiledDir, 'tests', 'frontend', 'fe-ui-001', 'fe-ui-001-checkpoint-a.test.js');
if (!fs.existsSync(compiledTest)) {
  console.error('[FE-UI-001 Tests] FAIL: Compiled test missing:', compiledTest);
  process.exit(1);
}

const run = spawnSync(process.execPath, ['--test', compiledTest], {
  cwd: repoRoot,
  stdio: 'inherit',
});

process.exit(run.status ?? 1);
