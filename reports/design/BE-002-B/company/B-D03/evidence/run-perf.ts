/**
 * B-D03 performance probe -- current production ratio vs the proposed forms.
 *
 * PROTOTYPE EVIDENCE, not a benchmark suite.  Kept small on purpose.  All rows
 * share one driver loop, the order of the rows is rotated between rounds to
 * decorrelate the CPU/GC state, and the median over the rounds is reported.
 * A "validation only" row (Nat parse + Number conversion, the work every
 * implementation must do) makes the ratio-specific cost visible.
 *
 * Usage:  node run-perf.ts
 */
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ratioStable, ratioCandidateB } from './proto-ratio.ts';
import { ratio as ratioProduction } from '../../../../../../packages/game-core/src/math/numeric.ts';
import { natToBigInt } from '../../../../../../packages/game-core/src/math/nat.ts';

const here = dirname(fileURLToPath(import.meta.url));

type Triple = readonly [string, number, number];
type Call = (a: string, k: number, d: number) => number;

function makeOrdinary(count: number): Triple[] {
  const out: Triple[] = [];
  for (let i = 0; i < count; i++) {
    const a = String(1 + ((i * 2654435761) % 1_000_000_000));
    const k = 0.001 * (1 + (i % 97));
    const d = 0.5 * (1 + (i % 53));
    out.push([a, k, d] as const);
  }
  return out;
}

function makeOverflow(count: number): Triple[] {
  const a = '1' + '0'.repeat(308); // 10^308, finite as a binary64
  const out: Triple[] = [];
  for (let i = 0; i < count; i++) {
    out.push([a, 1e300 * (1 + i * 0.001), 1e300] as const);
  }
  return out;
}

const validationOnly: Call = (a) => {
  // Same Nat validation / conversion work the real implementations perform.
  // Mask keeps the running sink finite while still forcing the BigInt parse.
  return Number(natToBigInt(a) & 1023n);
};

type Case = { case: string; implementation: string; inputs: Triple[]; call: Call; iterations: number };

const ordinary = makeOrdinary(1024);
const overflow = makeOverflow(1024);

const cases: Case[] = [
  { case: 'ordinary', implementation: 'validation only', inputs: ordinary, call: validationOnly, iterations: 500_000 },
  { case: 'ordinary', implementation: 'production (current)', inputs: ordinary, call: ratioProduction, iterations: 500_000 },
  { case: 'ordinary', implementation: 'candidate A', inputs: ordinary, call: ratioStable, iterations: 500_000 },
  { case: 'ordinary', implementation: 'candidate B', inputs: ordinary, call: ratioCandidateB, iterations: 500_000 },
  { case: 'overflow fallback', implementation: 'validation only', inputs: overflow, call: validationOnly, iterations: 100_000 },
  { case: 'overflow fallback', implementation: 'production (current)', inputs: overflow, call: ratioProduction, iterations: 100_000 },
  { case: 'overflow fallback', implementation: 'candidate A', inputs: overflow, call: ratioStable, iterations: 100_000 },
  { case: 'overflow fallback', implementation: 'candidate B', inputs: overflow, call: ratioCandidateB, iterations: 100_000 },
];

const keyOf = (c: Case) => `${c.case} / ${c.implementation}`;
const samples = new Map<string, number[]>(cases.map((c) => [keyOf(c), []]));
const ROUNDS = 7;

function measure(entry: Case): number {
  const mask = entry.inputs.length - 1;
  let sink = 0;
  const start = process.hrtime.bigint();
  for (let i = 0; i < entry.iterations; i++) {
    const c = entry.inputs[i & mask];
    sink += entry.call(c[0], c[1], c[2]);
  }
  const elapsed = Number(process.hrtime.bigint() - start);
  if (!Number.isFinite(sink)) throw new Error('unexpected non-finite sink');
  return elapsed / entry.iterations;
}

// Warm every path once so the first round is not measuring compilation.
for (const entry of cases) {
  const mask = entry.inputs.length - 1;
  let sink = 0;
  for (let i = 0; i < 20_000; i++) {
    const c = entry.inputs[i & mask];
    sink += entry.call(c[0], c[1], c[2]);
  }
}

for (let round = 0; round < ROUNDS; round++) {
  for (let offset = 0; offset < cases.length; offset++) {
    const entry = cases[(round + offset) % cases.length];
    samples.get(keyOf(entry))!.push(measure(entry));
  }
}

const statistics = cases.map((entry) => {
  const list = [...samples.get(keyOf(entry))!].sort((x, y) => x - y);
  return {
    case: entry.case,
    implementation: entry.implementation,
    iterations: entry.iterations,
    rounds: ROUNDS,
    medianNsPerCall: list[Math.floor(list.length / 2)],
    minNsPerCall: list[0],
    maxNsPerCall: list[list.length - 1],
    millionCallsPerSecond: 1000 / list[Math.floor(list.length / 2)],
  };
});

const ratios: Record<string, number> = {};
for (const caseName of ['ordinary', 'overflow fallback']) {
  const group = statistics.filter((s) => s.case === caseName);
  const validation = group.find((s) => s.implementation === 'validation only')!;
  const production = group.find((s) => s.implementation === 'production (current)')!;
  for (const row of group) {
    if (row.implementation !== 'production (current)') {
      ratios[`${caseName} / ${row.implementation} vs production`] = row.medianNsPerCall / production.medianNsPerCall;
    }
  }
  for (const row of group) {
    ratios[`${caseName} / ${row.implementation} minus validation (ns)`] =
      row.medianNsPerCall - validation.medianNsPerCall;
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
  method: `interleaved rounds=${ROUNDS}, median reported, shared driver loop, validation-only baseline row`,
  statistics,
  ratios,
};
writeFileSync(join(here, 'perf-out.json'), JSON.stringify(summary, null, 1) + '\n', 'utf8');

const lines: string[] = [];
lines.push('B-D03 performance probe -- ratio');
lines.push(`node ${process.version} / V8 ${process.versions.v8} / ${process.platform} ${process.arch}`);
lines.push(`cpu: ${summary.environment.cpu} (${summary.environment.cpuCount} logical)`);
lines.push(`method: ${summary.method}`);
lines.push('');
lines.push('case                implementation              median ns/call   M calls/s');
for (const row of statistics) {
  lines.push(
    `${row.case.padEnd(19)} ${row.implementation.padEnd(27)} ${row.medianNsPerCall.toFixed(2).padStart(14)} ${row.millionCallsPerSecond.toFixed(1).padStart(11)}`
  );
}
lines.push('');
lines.push('ratios and net cost over validation:');
for (const [key, value] of Object.entries(ratios)) {
  lines.push(`  ${key}: ${key.includes('minus') ? value.toFixed(1) : 'x' + value.toFixed(2)}`);
}
writeFileSync(join(here, 'perf-out.txt'), lines.join('\n') + '\n', 'utf8');
console.log(lines.join('\n'));
