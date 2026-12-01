/**
 * Gate for r3-audit results: every probe must match its expectation and the
 * N01/N10 surface checks must hold. Exits non-zero on any mismatch.
 */
import { readFileSync } from 'node:fs';

const file = process.argv[2];
if (file === undefined) {
  console.error('usage: node r3-audit-gate.mjs <r3-audit-results.json>');
  process.exit(2);
}
const data = JSON.parse(readFileSync(file, 'utf8'));
const probes = data.probes ?? [];
for (const probe of probes) {
  console.log(`[${probe.match === true ? 'MATCH   ' : 'MISMATCH'}] ${probe.id}: expected=${probe.expectedOk} actual=${probe.actualOk}`);
}
const failures = [];
const bad = probes.filter((probe) => probe.match !== true);
if (bad.length > 0) failures.push(`${bad.length} probe mismatch(es): ${bad.map((probe) => probe.id).join(', ')}`);
if (probes.length === 0) failures.push('no probes collected');

const n01 = data.n01Checks ?? {};
for (const [key, value] of Object.entries(n01)) {
  if (value !== true) failures.push(`n01Checks.${key} expected true, got ${String(value)}`);
}
const n10 = data.n10Checks ?? {};
if (n10.runtimeRunConfigValidation !== 'undefined') failures.push('runConfigValidation must not be exported at runtime');
if (n10.runtimeValidateConfigForTesting !== 'function') failures.push('validateConfigForTesting must stay available for tests');
if (n10.distIndexJsHasRunConfigValidation !== false) failures.push('dist/index.js must not contain runConfigValidation');
if (n10.distIndexDtsHasRunConfigValidation !== false) failures.push('dist/index.d.ts must not contain runConfigValidation');
if (n10.distConfigApiDtsHasRunConfigValidation !== false) failures.push('dist/config-api.d.ts must not contain runConfigValidation');
if (n10.distConfigApiDtsHasValidationOptions !== false) failures.push('dist/config-api.d.ts must not contain ValidationOptions');
const exportsList = Array.isArray(n10.packageExports) ? n10.packageExports : [];
if (exportsList.length !== 1 || exportsList[0] !== '.') failures.push(`package exports must be ["."], got ${JSON.stringify(exportsList)}`);

if (failures.length > 0) {
  for (const failure of failures) console.error(`FAIL: ${failure}`);
  process.exit(1);
}
console.log(`PASS: ${probes.length} probes match; N01/N10 surface checks hold`);
