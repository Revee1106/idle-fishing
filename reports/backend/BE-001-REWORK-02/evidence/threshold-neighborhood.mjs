// Independent probe of the discrete-resolution threshold neighbourhood.
// Reproduces ONLY the folded production formula (log/expm1 domain) so the
// double-precision decision can be compared with exact decimal arithmetic
// (threshold-neighborhood.py) on both sides of the 2^-53 boundary.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const n = 11;
const threshold = 2 ** -53;
const rows = [];
for (let alpha = 858477780502738; alpha <= 858477780502752; alpha += 1) {
  const first = Math.exp(-Math.log(n) / alpha);
  const last = -Math.expm1(Math.log1p(-1 / n) / alpha);
  const naiveLast = 1 - Math.pow((n - 1) / n, 1 / alpha);
  rows.push({
    alpha,
    first,
    last,
    naiveLast,
    mass: Math.min(first, last),
    accepted: Math.min(first, last) >= threshold,
  });
}

writeFileSync(
  join(__dirname, 'threshold-neighborhood-double.json'),
  JSON.stringify({ n, threshold, rows }, null, 2) + '\n'
);
console.log(JSON.stringify({ n, threshold, firstAccepted: rows.find((r) => r.accepted)?.alpha ?? null,
  firstRejected: rows.find((r) => !r.accepted)?.alpha ?? null, rows: rows.length }));
