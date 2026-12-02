import assert from 'node:assert/strict';
import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { roundMicro } from '../../../../../../packages/game-core/src/math/numeric.ts';
import { workFromMs, actionRateMicro, completionTimeMs, integrateWork } from '../../../../../../packages/game-core/src/time/work.ts';
import { currentQuantize, quantizeCertified, save } from './shadow.mjs';

const inputs = [1, 1.25, 15, 999.123456, 5000, 6000, 300.0000004, 65000];
const bounds = { minWorkMs: 1, maxWorkMs: 60000 };
for (const x of inputs) assert.equal(currentQuantize(x, bounds), quantizeCertified(x, bounds));
const wide = (2n**200n).toString();
const wideTarget = (2n**200n + 87n).toString();
function sliced(start) {
  let done = wide;
  let first = null;
  for (let i = start; i < start + 32; i++) {
    const r = integrateWork(done, wideTarget, i, i+1, 3n);
    done = r.done;
    first ??= r.completedAtMs;
  }
  return { done, first };
}
const unit = (f, n = 8000) => ({ f, n });
const ops = {
  roundMicro: unit(i => roundMicro(inputs[i & 7])),
  workFromMs: unit(i => workFromMs(inputs[i & 7])),
  requiredCurrent: unit(i => currentQuantize(inputs[i & 7], bounds)),
  requiredProposed: unit(i => quantizeCertified(inputs[i & 7], bounds)),
  actionRateMicro: unit(i => actionRateMicro(inputs[i & 7], '2000000')),
  completionTimeMs: unit(i => completionTimeMs('1', '10000000', i, 1000000n)),
  integrateWork: unit(i => integrateWork('1', '10000000', i, i+32, 1000000n)),
  largeContinuous: unit(i => integrateWork(wide, wideTarget, i, i+32, 3n)),
  large32Slices: unit(i => sliced(i), 256)
};
for (const i of [0, 1, 37]) {
  const r = ops.largeContinuous.f(i);
  assert.deepEqual(sliced(i), { done: r.done, first: r.completedAtMs });
}
const warm = 8, measured = 41;
const rows = Object.entries(ops).map(([name, { n }]) => ({ name, n, batchNsPerOp: [] }));
let sink;
for (let b = -warm; b < measured; b++) {
  // Rotate order deterministically across batches to distribute thermal/JIT drift.
  for (let j = 0; j < rows.length; j++) {
    const row = rows[(j+b+warm) % rows.length];
    const f = ops[row.name].f;
    const start = performance.now();
    for (let i = 0; i < row.n; i++) sink = f(i);
    const ns = (performance.now()-start) * 1e6/row.n;
    if (b >= 0) row.batchNsPerOp.push(ns);
  }
}
assert.notEqual(sink, undefined);
for (const row of rows) {
  const sorted = [...row.batchNsPerOp].sort((a,b) => a-b);
  row.mean = sorted.reduce((sum,x) => sum+x,0)/measured;
  row.p50 = sorted[Math.ceil(measured*.5)-1];
  row.p95 = sorted[Math.ceil(measured*.95)-1];
}
save('perf-out.json', { env: { node: process.version, v8: process.versions.v8, cpu: os.cpus()[0].model,
  platform: os.platform(), release: os.release(), arch: os.arch() }, unit: 'ns per operation, batch means',
  warm, measured, inputs, bounds, rows });
console.table(rows.map(({ name, n, mean, p50, p95 }) => ({ name,n,mean: mean.toFixed(1),
  p50: p50.toFixed(1), p95: p95.toFixed(1) })));
