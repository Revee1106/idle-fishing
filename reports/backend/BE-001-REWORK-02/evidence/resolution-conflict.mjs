import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const oracle = JSON.parse(readFileSync(join(__dirname, 'decimal-oracle.json'), 'utf8'));
const delta = JSON.parse(readFileSync(join(__dirname, 'delta-results.json'), 'utf8'));
const byName = new Map(delta.map((row) => [row.name, row]));
const threshold = 2 ** -53;

const cases = ['tail-above', 'tail-below', 'tail-075'].map((name) => {
  const exact = oracle.find((row) => row.name === name);
  const observed = byName.get(`mass-${name}`);
  assert.ok(exact && observed, name);
  return {
    name,
    n: exact.n,
    alpha: exact.alpha,
    exactFirst: exact.first,
    exactLast: exact.last,
    exactSpanAtLeast2Pow53: exact.ok,
    doubleSamplerMaxUIndex: observed.maximumUDraw,
    validatorAccepted: observed.actual,
  };
});

const below = cases.find((row) => row.name === 'tail-below');
assert.equal(below.exactSpanAtLeast2Pow53, false);
assert.equal(below.validatorAccepted, false);
assert.equal(below.doubleSamplerMaxUIndex, 10);

writeFileSync(join(__dirname, 'resolution-conflict.json'), JSON.stringify({
  threshold,
  note: 'Exact decimal span decides acceptance. The frozen double sampler can still land in the last bucket for tail-below; the sampling formula is not changed.',
  cases,
}, null, 2) + '\n');
console.log('resolution conflict evidence written');
