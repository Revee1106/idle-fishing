import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '../../../..');
const pkgRoot = join(REPO_ROOT, 'packages/game-config');
const read = (name) => readFileSync(join(pkgRoot, name), 'utf8');

const indexJs = read('dist/index.js');
const indexDts = read('dist/index.d.ts');
const apiDts = read('dist/config-api.d.ts');
const packageJson = JSON.parse(read('package.json'));

assert.equal(indexJs.includes('runConfigValidation'), false, 'dist/index.js must not export the injected executor');
assert.equal(indexDts.includes('runConfigValidation'), false, 'dist/index.d.ts must not declare the injected executor');
assert.equal(apiDts.includes('runConfigValidation'), false, 'dist/config-api.d.ts must not export the injected executor');
assert.equal(apiDts.includes('ValidationOptions'), false, 'injection options must stay internal');
assert.equal(apiDts.includes('validateConfigForTesting'), true, 'isolated non-RELEASE test entry must remain available');
assert.deepEqual(Object.keys(packageJson.exports), ['.'], 'package must expose only the sealed root entry');

const mod = await import('file:///' + join(pkgRoot, 'dist/index.js').replace(/\\/g, '/'));
assert.equal(mod.runConfigValidation, undefined);
assert.equal(typeof mod.validateConfigForTesting, 'function');
assert.equal(typeof mod.validateConfig, 'function');
assert.equal(typeof mod.inspectConfig, 'function');
assert.equal(typeof mod.validateManifestConsistency, 'function');

console.log(JSON.stringify({
  status: 'PASS',
  indexJsNoInjectedExecutor: true,
  declarationsNoInjectedExecutor: true,
  packageExports: Object.keys(packageJson.exports),
  runtimeRunConfigValidation: typeof mod.runConfigValidation,
  isolatedTestEntry: typeof mod.validateConfigForTesting,
  diagnosticHelper: typeof mod.validateManifestConsistency,
}, null, 2));
