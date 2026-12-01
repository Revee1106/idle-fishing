import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  actionRateMicro,
  assertSafeMs,
  completionTimeMs,
  integrateWork,
  safeAddMs,
  workFromMs,
} from '../../../packages/game-core/src/time/index.ts';
import { expectFault } from './helpers.ts';

const REQUIRED = '1000000000';
const RATE_1 = 1000000n;

test('workFromMs converts action ms to micro-work with the positive->1 rule', () => {
  assert.equal(workFromMs(1040), '1040000000'); // M03-01 cast work magnitude
  assert.equal(workFromMs(0), '0');
  assert.equal(workFromMs(1e-7), '1');
  expectFault(() => workFromMs(-1), 'INVALID_ARGUMENT');
});

test('actionRateMicro quantizes once and honors the maxRateMicro cap', () => {
  assert.equal(actionRateMicro(1), 1000000n);
  assert.equal(actionRateMicro(2), 2000000n);
  assert.equal(actionRateMicro(0.5), 500000n);
  assert.equal(actionRateMicro(2, '1500000'), 1500000n);
  expectFault(() => actionRateMicro(0), 'INVALID_ARGUMENT');
  expectFault(() => actionRateMicro(-1), 'INVALID_ARGUMENT');
});

test('integrateWork completes at the exact millisecond and clamps to required', () => {
  const r = integrateWork('0', REQUIRED, 0, 1000, RATE_1);
  assert.equal(r.done, REQUIRED);
  assert.equal(r.completedAtMs, 1000);
  assert.equal(r.reachedRequired, true);
});

test('integrateWork partial interval keeps exact BigInt work and no completion', () => {
  const r = integrateWork('0', REQUIRED, 0, 400, RATE_1);
  assert.equal(r.done, '400000000');
  assert.equal(r.completedAtMs, null);
  assert.equal(r.reachedRequired, false);
});

test('rate switch: old rate integrates only up to the boundary (M03-04, 700ms)', () => {
  const seg1 = integrateWork('0', REQUIRED, 0, 400, RATE_1);
  assert.equal(seg1.done, '400000000');
  const seg2 = integrateWork(seg1.done, REQUIRED, 400, 1000, 2000000n);
  assert.equal(seg2.done, REQUIRED);
  assert.equal(seg2.completedAtMs, 700);
  // Applying the new rate from the start would complete earlier (500ms); it must not.
  const wrong = integrateWork('0', REQUIRED, 0, 1000, 2000000n);
  assert.equal(wrong.completedAtMs, 500);
  assert.notEqual(seg2.completedAtMs, wrong.completedAtMs);
});

test('zero rate never divides and never fabricates a completion time', () => {
  const r = integrateWork('0', '1000', 0, 100, 0n);
  assert.equal(r.done, '0');
  assert.equal(r.completedAtMs, null);
  assert.equal(r.reachedRequired, false);
});

test('dt=0 is a no-op; already-satisfied work reports completion at the start', () => {
  const noop = integrateWork('100', '1000', 500, 500, RATE_1);
  assert.equal(noop.done, '100');
  assert.equal(noop.completedAtMs, null);
  const satisfied = integrateWork('1000', '1000', 500, 900, RATE_1);
  assert.equal(satisfied.completedAtMs, 500);
  assert.equal(satisfied.reachedRequired, true);
  assert.equal(satisfied.done, '1000');
});

test('zero work threshold is satisfied at the interval start', () => {
  const r = integrateWork('0', '0', 250, 900, RATE_1);
  assert.equal(r.reachedRequired, true);
  assert.equal(r.completedAtMs, 250);
  assert.equal(r.done, '0');
});

test('integrateWork: work beyond 2^53 uses BigInt exactly', () => {
  const bigRequired = '9223372036854775808'; // 2^63
  const r = integrateWork('0', bigRequired, 0, 10000000000000, RATE_1);
  assert.equal(r.done, bigRequired);
  assert.equal(r.reachedRequired, true);
  assert.equal(r.completedAtMs, 9223372036855); // ceil(2^63 / 1e6)
});

test('integrateWork rejects time reversal, negative rate and illegal Nat', () => {
  expectFault(() => integrateWork('0', REQUIRED, 1000, 0, RATE_1), 'INVALID_ARGUMENT');
  expectFault(() => integrateWork('0', REQUIRED, 0, 100, -1n), 'INVALID_ARGUMENT');
  expectFault(() => integrateWork('01', REQUIRED, 0, 100, RATE_1), 'INVALID_ARGUMENT');
  expectFault(() => integrateWork('0', '1.0', 0, 100, RATE_1), 'INVALID_ARGUMENT');
});

test('completionTimeMs returns the first integer ms or null when unreachable/unsafe', () => {
  assert.equal(completionTimeMs('0', REQUIRED, 5000, RATE_1), 6000);
  assert.equal(completionTimeMs('0', REQUIRED, 5000, 0n), null);
  assert.equal(completionTimeMs('1000', '1000', 5000, RATE_1), 5000);
  assert.equal(completionTimeMs('0', '0', 5000, RATE_1), 5000);
  // 2^63 work at rate 1 is not representable as a safe ms count.
  assert.equal(completionTimeMs('0', '9223372036854775808', 0, 1n), null);
});

test('safe ms helpers reject non-safe values', () => {
  assert.equal(safeAddMs(1, 2), 3);
  expectFault(() => safeAddMs(Number.MAX_SAFE_INTEGER, 1), 'NUMERIC_LIMIT');
  expectFault(() => assertSafeMs(-1, 'x'), 'INVALID_ARGUMENT');
  expectFault(() => assertSafeMs(1.5, 'x'), 'INVALID_ARGUMENT');
  expectFault(() => assertSafeMs(2 ** 53, 'x'), 'INVALID_ARGUMENT');
});

function runSharded(required: string, rate: bigint, bounds: number[]): { done: string; firstCompletedMs: number | null } {
  let done = '0';
  let firstCompletedMs: number | null = null;
  for (let i = 0; i < bounds.length - 1; i++) {
    const r = integrateWork(done, required, bounds[i], bounds[i + 1], rate);
    done = r.done;
    if (r.completedAtMs !== null && firstCompletedMs === null) firstCompletedMs = r.completedAtMs;
  }
  return { done, firstCompletedMs };
}

test('continuous and sharded integration agree at the same terminal boundary', () => {
  const continuous = integrateWork('0', REQUIRED, 0, 1500, RATE_1);
  const shardSets: number[][] = [
    [0, 300, 600, 900, 1000, 1200, 1500],
    [0, 300, 300, 600, 600, 900, 1000, 1500], // zero-length shards
    [0, 7, 7, 450, 1000, 1000, 1500], // irregular + zero-length
    [0, 1, 999, 1000, 1001, 1500],
  ];
  for (const bounds of shardSets) {
    const sharded = runSharded(REQUIRED, RATE_1, bounds);
    assert.equal(sharded.done, continuous.done, `done for ${bounds.join(',')}`);
    assert.equal(sharded.firstCompletedMs, continuous.completedAtMs, `completion for ${bounds.join(',')}`);
  }
});
