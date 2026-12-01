/**
 * Gate for the independent Python oracle report: 33 Draft 2020-12 schema cases
 * and 34 hundred-digit Decimal numeric cases must all agree. Exits non-zero on
 * any disagreement or unexpected case count.
 */
import { readFileSync } from 'node:fs';

const file = process.argv[2];
if (file === undefined) {
  console.error('usage: node r3-oracle-gate.mjs <r3-oracle-results.json>');
  process.exit(2);
}
const data = JSON.parse(readFileSync(file, 'utf8'));
const failures = [];
if (data.schemaTotal !== 33) failures.push(`expected 33 schema cases, got ${data.schemaTotal}`);
if (data.numericTotal !== 34) failures.push(`expected 34 numeric cases, got ${data.numericTotal}`);
if (data.schemaMismatches !== 0) {
  const names = (data.schemaRows ?? []).filter((row) => row.agree !== true).map((row) => row.name);
  failures.push(`${data.schemaMismatches} schema disagreement(s): ${names.join(', ')}`);
}
if (data.numericMismatches !== 0) {
  const names = (data.numericRows ?? []).filter((row) => row.agree !== true).map((row) => row.name);
  failures.push(`${data.numericMismatches} numeric disagreement(s): ${names.join(', ')}`);
}
if (failures.length > 0) {
  for (const failure of failures) console.error(`FAIL: ${failure}`);
  process.exit(1);
}
console.log(`PASS: schema ${data.schemaTotal}/${data.schemaTotal} agree; numeric ${data.numericTotal}/${data.numericTotal} agree`);
