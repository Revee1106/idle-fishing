import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const readJson = (name) => JSON.parse(readFileSync(join(__dirname, name), 'utf8'));

const rows = readJson('delta-results.json');
assert.ok(Array.isArray(rows) && rows.length >= 30, 'delta results must contain the full probe set');
const mismatches = rows.filter((row) => row.expected !== row.actual);
assert.deepEqual(mismatches, [], `expected/actual mismatches: ${JSON.stringify(mismatches)}`);

const byName = new Map(rows.map((row) => [row.name, row]));
for (const name of ['mass-tail-below', 'mass-tail-075', 'mass-large', 'mass-small']) {
  const row = byName.get(name);
  assert.ok(row, name);
  assert.ok(row.issues.some(([code]) => code === 'CFG03_RESOLUTION'), `${name} must carry the real CFG03_RESOLUTION diagnostic`);
}
for (const name of ['mass-linear', 'mass-single', 'mass-half', 'mass-double', 'mass-1000', 'mass-tail-above', 'mass-safe-n']) {
  const row = byName.get(name);
  assert.ok(row, name);
  assert.deepEqual(row.issues, [], `${name} must stay accepted`);
  assert.equal(row.zeroUDraw, 0, `${name}: U=0 must select the first integer`);
}

assert.equal(byName.get('mass-single').maximumUDraw, 0);
assert.equal(byName.get('mass-linear').maximumUDraw, 10);
assert.equal(byName.get('mass-tail-above').maximumUDraw, 10);
// Exact decimal span for tail-below is < 2^-53, while the frozen double sampler
// still lands in bucket 10 at U=1-2^-53. Keep both facts explicit.
assert.equal(byName.get('mass-tail-below').maximumUDraw, 10);
assert.equal(byName.get('mass-tail-075').maximumUDraw, 9);

const schema = readJson('schema-inputs.json');
const caseMap = new Map(schema.cases.map((entry) => [entry.name, entry.actual]));
assert.deepEqual(caseMap.get('base'), []);
assert.equal(caseMap.get('extra').some(([code]) => code === 'SCHEMA_UNKNOWN_FIELD'), true);
assert.equal(caseMap.get('branch-field').some(([code, path]) => code === 'SCHEMA_UNKNOWN_FIELD' && path === '/config/initial/toLocaleString'), true);
assert.equal(caseMap.get('missing').filter(([code]) => code === 'SCHEMA_REQUIRED').length, 8);

const surface = readJson('mapping-surface.json');
assert.equal(surface.helperExport, 'undefined', 'runConfigValidation must not be a public export');
assert.equal(surface.declaredOptions, false);
assert.ok(surface.productionIssues.includes('LEGACY_RULESET_UNMAPPED'));

console.log(`delta gate PASS: ${rows.length} rows, 0 expected/actual mismatches, 25 standard schema cases verified separately`);
