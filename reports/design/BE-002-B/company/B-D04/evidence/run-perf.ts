/**
 * B-D04 performance probe -- current lerpCurve vs the two prototype candidates,
 * plus the static maximum helper.
 *
 * PROTOTYPE EVIDENCE, not a benchmark suite.  Small on purpose: one ordinary
 * four-point curve, one large-magnitude disparity curve, one static-max call.
 * Rows are rotated between rounds and the median over the rounds is reported.
 *
 * Usage:  node run-perf.ts
 */
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerpCurveA, lerpCurveB, maxPiecewiseYInRangeConfig, type CurvePoint } from './proto-lerp.ts';
import { currentMaxPiecewiseYInRange } from './current-config-baseline.ts';
import { lerpCurve as productionLerpCurve } from '../../../../../../packages/game-core/src/math/numeric.ts';

const here = dirname(fileURLToPath(import.meta.url));

const ordinaryCurve: CurvePoint[] = [
  { x: 0, y: 100 },
  { x: 50, y: 1000 },
  { x: 100, y: 500 },
  { x: 150, y: 2000 },
];
const disparityCurve: CurvePoint[] = [
  { x: 0, y: 1e308 },
  { x: 100, y: 1 },
];
const ordinaryXs = Array.from({ length: 1024 }, (_, i) => (i * 37) % 151);
const disparityXs = Array.from({ length: 1024 }, (_, i) => (i % 100) + 0.5);

type Case = { case: string; implementation: string; iterations: number; run: (i: number) => number };

const cases: Case[] = [
  { case: 'ordinary curve', implementation: 'production (current)', iterations: 1_000_000, run: (i) => productionLerpCurve({ points: ordinaryCurve }, ordinaryXs[i & 1023]) },
  { case: 'ordinary curve', implementation: 'candidate A', iterations: 1_000_000, run: (i) => lerpCurveA(ordinaryCurve, ordinaryXs[i & 1023]) },
  { case: 'ordinary curve', implementation: 'candidate B', iterations: 1_000_000, run: (i) => lerpCurveB(ordinaryCurve, ordinaryXs[i & 1023]) },
  { case: 'disparity curve', implementation: 'production (current)', iterations: 500_000, run: (i) => productionLerpCurve({ points: disparityCurve }, disparityXs[i & 1023]) },
  { case: 'disparity curve', implementation: 'candidate A', iterations: 500_000, run: (i) => lerpCurveA(disparityCurve, disparityXs[i & 1023]) },
  { case: 'disparity curve', implementation: 'candidate B', iterations: 500_000, run: (i) => lerpCurveB(disparityCurve, disparityXs[i & 1023]) },
  { case: 'static max', implementation: 'production (current)', iterations: 1_000_000, run: () => currentMaxPiecewiseYInRange(ordinaryCurve, 10, 90) },
  { case: 'static max', implementation: 'candidate A twin', iterations: 1_000_000, run: () => maxPiecewiseYInRangeConfig(ordinaryCurve, 10, 90) ?? Number.NaN },
];

const keyOf = (c: Case) => `${c.case} / ${c.implementation}`;
const samples = new Map<string, number[]>(cases.map((c) => [keyOf(c), []]));
const ROUNDS = 7;

for (const entry of cases) {
  let sink = 0;
  for (let i = 0; i < 20_000; i++) sink = Math.max(sink, entry.run(i));
  if (!Number.isFinite(sink)) throw new Error('unexpected sink');
}

for (let round = 0; round < ROUNDS; round++) {
  for (let offset = 0; offset < cases.length; offset++) {
    const entry = cases[(round + offset) % cases.length];
    let sink = 0;
    const start = process.hrtime.bigint();
    for (let i = 0; i < entry.iterations; i++) sink = Math.max(sink, entry.run(i));
    const elapsed = Number(process.hrtime.bigint() - start);
    if (!Number.isFinite(sink)) throw new Error('unexpected sink');
    samples.get(keyOf(entry))!.push(elapsed / entry.iterations);
  }
}

const statistics = cases.map((entry) => {
  const list = [...samples.get(keyOf(entry))!].sort((a, b) => a - b);
  const median = list[Math.floor(list.length / 2)];
  return {
    case: entry.case,
    implementation: entry.implementation,
    iterations: entry.iterations,
    rounds: ROUNDS,
    medianNsPerCall: median,
    minNsPerCall: list[0],
    maxNsPerCall: list[list.length - 1],
    millionCallsPerSecond: 1000 / median,
  };
});

const ratios: Record<string, number> = {};
for (const caseName of ['ordinary curve', 'disparity curve', 'static max']) {
  const group = statistics.filter((s) => s.case === caseName);
  const current = group.find((s) => s.implementation.startsWith('production'))!;
  for (const row of group) {
    if (row !== current) ratios[`${caseName} / ${row.implementation} vs production`] = row.medianNsPerCall / current.medianNsPerCall;
  }
}

const summary = {
  environment: {
    node: process.version,
    v8: process.versions.v8,
    platform: `${process.platform} ${process.arch}`,
    cpu: cpus()[0]?.model ?? 'unknown',
    cpuCount: cpus().length,
  },
  method: `interleaved rounds=${ROUNDS}, median reported`,
  statistics,
  ratios,
};
writeFileSync(join(here, 'perf-out.json'), JSON.stringify(summary, null, 1) + '\n', 'utf8');

const lines: string[] = [];
lines.push('B-D04 performance probe -- curve interpolation and static maximum');
lines.push(`node ${process.version} / V8 ${process.versions.v8} / ${process.platform} ${process.arch}`);
lines.push(`cpu: ${summary.environment.cpu} (${summary.environment.cpuCount} logical)`);
lines.push(`method: ${summary.method}`);
lines.push('');
lines.push('case               implementation            median ns/call   M calls/s');
for (const row of statistics) {
  lines.push(
    `${row.case.padEnd(18)} ${row.implementation.padEnd(26)} ${row.medianNsPerCall.toFixed(2).padStart(14)} ${row.millionCallsPerSecond.toFixed(1).padStart(11)}`
  );
}
lines.push('');
for (const [key, value] of Object.entries(ratios)) lines.push(`${key}: x${value.toFixed(2)}`);
writeFileSync(join(here, 'perf-out.txt'), lines.join('\n') + '\n', 'utf8');
console.log(lines.join('\n'));
