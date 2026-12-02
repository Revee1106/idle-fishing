/**
 * BE-002-B targeted performance re-measurement for the remediated primitives.
 * This is a spot micro-benchmark, NOT full business performance; the 24h and
 * single-slice targets stay NOT_RUN until the business modules exist.
 *
 * Usage: node tests/backend/be-002/tools/perf-be002b.mjs [outputDir]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerpCurve, ratio, roundMicro } from '../../../../packages/game-core/src/math/index.ts';
import { actionRateMicro, completionTimeMs, integrateWork } from '../../../../packages/game-core/src/time/index.ts';
import { certifySpan } from '../../../../packages/game-config/src/span.ts';
import { validateConfig } from '../../../../packages/game-config/src/index.ts';
import { makePack, rawParsed } from '../../../backend/be-001/config-fixtures.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.argv[2] ?? join(here, '../../../../reports/backend/BE-002-B/EVIDENCE');
mkdirSync(outputDir, { recursive: true });

const WARMUP = 2000;
const BATCHES = 41;
let sink = 0;

function bench(label, fn, iterations) {
  for (let i = 0; i < WARMUP; i += 1) sink ^= Number(fn()) || 0;
  const samples = [];
  for (let batch = 0; batch < BATCHES; batch += 1) {
    const start = process.hrtime.bigint();
    for (let i = 0; i < iterations; i += 1) sink ^= Number(fn()) || 0;
    const elapsed = Number(process.hrtime.bigint() - start);
    samples.push(elapsed / iterations);
  }
  samples.sort((a, b) => a - b);
  const median = samples[Math.floor(samples.length / 2)];
  const mean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
  return { label, iterations, warmup: WARMUP, batches: BATCHES, medianNs: Number(median.toFixed(3)), meanNs: Number(mean.toFixed(3)) };
}

const curve = { points: [{ x: 50, y: 5000 }, { x: 120, y: 53000 }, { x: 199, y: 20000 }] };
const scalingCurve = { points: [{ x: -6.452489555564349e307, y: -1 }, { x: 1.1689263966453524e308, y: 0.01 }] };
const pack = makePack({ experiment: false });
const raw = rawParsed(pack);

const results = [];
results.push(bench('ratio ordinary (A=100,K=100,D=1)', () => ratio('100', 100, 1), 200000));
results.push(bench('ratio tiny product (A=1,K=1e-300,D=1e-300)', () => ratio('1', 1e-300, 1e-300), 200000));
results.push(bench('ratio overflow fallback (A=1,K=1e308,D=2)', () => ratio('1', 1e308, 2), 20000));
results.push(bench('lerpCurve interior segment', () => lerpCurve(curve, 100), 200000));
results.push(bench('lerpCurve rescaled span (R09 branch)', () => lerpCurve(scalingCurve, -6.452489555564348e307), 200000));
results.push(bench('certifySpan typical (n=11, alpha=1)', () => certifySpan(161, 171, 1).verdict.length, 50000));
results.push(bench('certifySpan boundary (n=11, alpha=858477780502744)', () => certifySpan(161, 171, 858477780502744).verdict.length, 20000));
results.push(bench('certifySpan boundary n=2 (alpha=6243314768165359)', () => certifySpan(1, 2, 6243314768165359).verdict.length, 20000));
results.push(bench('full config RELEASE validate', () => validateConfig(rawParsed(pack), 'RELEASE').ok, 200));
results.push(bench('roundMicro', () => roundMicro(4e-7), 200000));
results.push(bench('actionRateMicro', () => actionRateMicro(2), 200000));
results.push(bench('integrateWork continuous 24h', () => integrateWork('0', '86400000000000', 0, 86400000, 1000000n).done.length, 20000));
results.push(bench('integrateWork 32 slices (24h)', () => {
  let done = '0';
  for (let slice = 0; slice < 32; slice += 1) {
    const result = integrateWork(done, '86400000000000', slice * 2700000, (slice + 1) * 2700000, 1000000n);
    done = result.done;
  }
  return done.length;
}, 2000));
results.push(bench('completionTimeMs', () => { const value = completionTimeMs('0', '1000000000', 0, 1000000n); return value === null ? 0 : value; }, 200000));

const output = {
  environment: {
    node: process.version,
    v8: process.versions.v8,
    platform: `${process.platform} ${process.arch}`,
    os: process.getSystemVersion?.() ?? 'unknown',
    cpus: (await import('node:os')).cpus().length,
  },
  note: 'Spot micro-benchmark only. Full 24h/single-slice business performance is NOT_RUN until M03/M06/FSM exist.',
  results,
};
writeFileSync(join(outputDir, 'perf-be002b.json'), JSON.stringify(output, null, 1) + '\n');
const lines = [
  'BE-002-B targeted performance spot-check',
  `node ${process.version} / V8 ${process.versions.v8} / ${process.platform} ${process.arch}`,
  '',
  ...results.map((row) => `${row.label.padEnd(52)} median ${String(row.medianNs).padStart(10)} ns/op  mean ${String(row.meanNs).padStart(10)} ns/op  (${row.iterations} ops x ${row.batches} batches, warmup ${row.warmup})`),
  '',
  'sink=' + sink,
  'Full 24h / single-slice business performance: NOT_RUN',
];
writeFileSync(join(outputDir, 'perf-be002b.txt'), lines.join('\n') + '\n');
console.log(lines.join('\n'));
