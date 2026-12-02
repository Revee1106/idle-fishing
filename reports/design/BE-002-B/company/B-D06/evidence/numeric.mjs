import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { roundMicro } from '../../../../../../packages/game-core/src/math/numeric.ts';
import { workFromMs, actionRateMicro, completionTimeMs, integrateWork } from '../../../../../../packages/game-core/src/time/work.ts';
import { assess, currentQuantize, currentStage, observed, save, upstream } from './shadow.mjs';

const vectors = JSON.parse(readFileSync(new URL('reference.json', import.meta.url)));
const bits = x => { const b = Buffer.alloc(8); b.writeDoubleBE(x); return b.toString('hex'); };
const decimal = x => Object.is(x, -0) ? '-0' : String(x);
const invalid = 'INVALID_ARGUMENT';
const limit = 'NUMERIC_LIMIT';
const wide = { minWorkMs: 0, maxWorkMs: Number.MAX_SAFE_INTEGER, maxActiveMs: Number.MAX_SAFE_INTEGER };
const quant = vectors.quant.map(v => {
  const input = Buffer.from(v.bits, 'hex').readDoubleBE();
  const product = input * 1e6;
  const rounded = Math.round(product);
  const runtime = observed(() => roundMicro(input));
  assert.equal(runtime, v.result, v.id);
  assert.equal(observed(() => workFromMs(input)), v.result, v.id);
  if (Number.isNaN(product)) assert.ok(Number.isNaN(Buffer.from(v.productBits, 'hex').readDoubleBE()));
  else assert.equal(bits(product), v.productBits, v.id);
  const refFormat = Number.isFinite(rounded) ? BigInt(rounded).toString() :
    String(rounded).toLowerCase().replace('infinity','inf');
  assert.equal(refFormat, v.round, v.id);
  assert.equal(Number.isSafeInteger(rounded), v.safe, v.id);
  const current = currentQuantize(input, wide);
  const decision = assess(upstream.maxCastBaseBound(input), wide);
  if (Number.isFinite(input) && input >= 0 && input <= wide.maxWorkMs) {
    assert.equal(decision.required?.toString() ?? limit, v.result, v.id);
    assert.equal(current?.toString(), v.round, v.id);
  }
  return { id: v.id, input: decimal(input), bits: v.bits, product: decimal(product), productBits: bits(product),
    rounded: decimal(rounded), roundedInteger: refFormat, safe: v.safe, exactRationalRound: v.B,
    runtime, workFromMs: v.result, currentWithWideBounds: current, certifiedDecision: decision };
});

const capRows = [
  [1e-7, undefined, '1'], [Number.MIN_VALUE, '1', '1'], [2, '2000000', '2000000'],
  [3, '2000000', '2000000'], [1, '7', '7'], [0, undefined, invalid],
  [-1, undefined, invalid], [NaN, undefined, invalid], [Infinity, undefined, invalid],
  [1e10, undefined, limit], [1e10, '1', limit], [1e10, '00', limit],
  [Number.MAX_VALUE, '1', limit], [1, '0', invalid], [1, '01', invalid], [1, '-1', invalid],
  [1, (2n**80n).toString(), '1000000']
];
for (const v of vectors.quant.filter(v => v.id.startsWith('half'))) {
  capRows.push([Buffer.from(v.bits, 'hex').readDoubleBE(), undefined, v.result]);
}
const rates = capRows.map(([speed, cap, expected]) => {
  const result = observed(() => actionRateMicro(speed, cap));
  assert.equal(result, expected);
  return { speed: decimal(speed), bits: bits(speed), cap: cap ?? null, expected, result };
});

const times = vectors.times.map(v => {
  const rate = BigInt(v.rate);
  const candidate = observed(() => completionTimeMs(v.done, v.required, v.start, rate));
  const integration = observed(() => integrateWork(v.done, v.required, v.start, v.end, rate));
  assert.deepEqual(candidate, v.candidate, v.id);
  assert.deepEqual(integration, v.integration, v.id);
  return { id: v.id, candidate, integration };
});
const schedules = [];
for (const v of vectors.schedules) {
  for (const mode of ['whole', 'midpoints', 'thirds+empty']) {
    let start = v.start, done = v.done, first = null;
    const steps = [];
    for (const [end, speed] of v.segments) {
      const len = end - start;
      const cuts = mode === 'whole' ? [end] : mode === 'midpoints' ? [start + Math.floor(len/2), end] :
        [start, start + Math.floor(len/3), start + Math.floor(2*len/3), end, end];
      for (const cut of cuts) {
        const r = integrateWork(done, v.required, start, cut, BigInt(speed));
        first ??= r.completedAtMs;
        steps.push({ start, cut, speed, ...r });
        done = r.done;
        start = cut;
      }
    }
    assert.deepEqual({ done, first }, v.expected);
    schedules.push({ id: v.id, mode, done, first, steps });
  }
}

const b = { minWorkMs: 0, maxWorkMs: 2000, maxActiveMs: 1000 };
const fight = upstream.maxFightBasePaths;
const wb = [
  ['equal', upstream.maxCastBaseBound(1000), b, 'ok', '1000000000'],
  ['plusMicro', upstream.maxCastBaseBound(1000.000001), b, 'over-time', '1000000001'],
  ['uncertified', upstream.maxCastBaseBound(Infinity), { ...b, maxWorkMs: 1 }, 'uncertified', null],
  ['finiteClamp', upstream.maxCastBaseBound(Number.MAX_VALUE), { ...b, maxWorkMs: 1000 }, 'ok', '1000000000'],
  ['unsafeAfterClamp', upstream.maxCastBaseBound(1e100), { ...wide, maxWorkMs: 1e12 }, 'unquantizable', null],
  ['mixed', fight([1000, null], 6000), wide, 'uncertified', null],
  ['reversed', fight([null, 1000], 6000), wide, 'uncertified', null],
  ['mixedStages', upstream.aggregateBounds([upstream.maxCastBaseBound(7), upstream.prepareBound([NaN])]), b, 'uncertified', null],
  ['emptyFish', fight([], 6000), wide, 'ok', '6000000000'],
  ['zeroCurve', fight([0], 6000), wide, 'ok', '6000000000'],
  ['sumOverflow', fight([1e308], 1e308), b, 'uncertified', null],
  ['emptyPrepare', upstream.prepareBound([]), wide, 'ok', '0'],
  ['tiny', upstream.maxCastBaseBound(4e-7), wide, 'ok','1'],
  ['minClamp', upstream.maxCastBaseBound(4e-7), { ...b, minWorkMs: 2 }, 'ok','2000000']
].map(([id, bound, bounds, reason, required]) => {
  const result = assess(bound, bounds);
  assert.equal(result.reason, reason, id);
  assert.equal(result.required?.toString() ?? null, required, id);
  return { id, bound, bounds, result };
});
const historical = [
  ['P062', Infinity, 0, 10, 10, '10000000', 0, 'uncertified'],
  ['P063', 100, 5000, 1000, 1000, '100000000', 0, 'ok'],
  ['P064', 1000, 0, 1000, 2000, '1000000000', 0, 'ok'],
  ['P065', 1000.0000005, 0, 1000, 2000, '1000000001', 1, 'over-time'],
  ['P066', Infinity, 0, 1000, 2000, '2000000000', 1, 'uncertified']
].map(([id, base, minRealMs, maxActiveMs, maxWorkMs, expected, count, reason]) => {
  const bounds = { minRealMs, maxActiveMs, maxWorkMs, minWorkMs: 0 };
  const issues = [];
  currentStage(base, bounds, 'probe', '/probe', issues);
  const previous = currentQuantize(base, bounds);
  assert.equal(String(previous), expected, id);
  assert.equal(issues.length, count, id);
  const result = assess(upstream.maxCastBaseBound(base), bounds);
  assert.equal(result.reason, reason, id);
  return { id, base: decimal(base), bounds, previous, issues, result };
});
const summary = { quant: quant.length, rates: rates.length, times: times.length,
  schedules: schedules.length, workBounds: wb.length, historical: historical.length };
save('numeric-out.json', { summary, quant, rates, times, schedules, wb, historical });
console.log(summary);
