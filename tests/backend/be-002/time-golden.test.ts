/**
 * BE-002-B P3 B-D06 time/quantization regressions (G1-04).
 *
 * The expectations are the archived independent Python integer reference
 * (company/B-D06/evidence/reference.json): half-micro neighbors, safe-integer
 * neighbors, completion candidates, large Nat work and rate schedules. The
 * runtime primitives themselves are unchanged; these tests pin their behaviour.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  actionRateMicro,
  completionTimeMs,
  integrateWork,
  workFromMs,
} from '../../../packages/game-core/src/time/index.ts';
import { roundMicro } from '../../../packages/game-core/src/math/index.ts';
import { replaySchedule } from './cross-runtime/runner.ts';
import { expectFault } from './helpers.ts';


interface D06Reference {
  quant: Array<{ id: string; bits: string; result: string }>;
  times: Array<{
    id: string;
    done: string;
    required: string;
    start: number;
    end: number;
    rate: string;
    candidate: number | null | string;
    integration: unknown;
  }>;
  schedules: Array<{ id: string; done: string; required: string; start: number; segments: Array<[number, string]>; expected: { done: string; first: number | null } }>;
}

const reference = JSON.parse(
  readFileSync(new URL('./golden/d06-reference.json', import.meta.url), 'utf8')
) as D06Reference;

const view = new DataView(new ArrayBuffer(8));
const parseBits = (bits: string): number => {
  view.setBigUint64(0, BigInt('0x' + bits));
  return view.getFloat64(0);
};

test('roundMicro reproduces the independent quantization reference', () => {
  for (const vector of reference.quant) {
    const value = parseBits(vector.bits);
    if (vector.result === 'INVALID_ARGUMENT' || vector.result === 'NUMERIC_LIMIT') {
      expectFault(() => roundMicro(value), vector.result);
    } else {
      assert.equal(roundMicro(value), vector.result, vector.id);
    }
  }
  // The two-step binary64 multiply + Math.round path is contractual: the true
  // predecessor of 2.5e-6 yields 3, while direct rational rounding would say 2.
  assert.equal(roundMicro(parseBits('3ec4f8b588e368f0')), '3');
  assert.equal(roundMicro(parseBits('3ea0c6f7a0b5ed8d')), '1');
  // The 2^53 product boundary stays NUMERIC_LIMIT (also covered above).
  expectFault(() => roundMicro(parseBits('4200c6f7a0b5ed8d')), 'NUMERIC_LIMIT');
});

test('actionRateMicro keeps the pre-cap safety gate and error priority', () => {
  assert.equal(actionRateMicro(1), 1_000_000n);
  assert.equal(actionRateMicro(2.5), 2_500_000n);
  assert.equal(actionRateMicro(1e-9), 1n); // positive sub-micro promotion
  assert.equal(actionRateMicro(2, '1500000'), 1_500_000n);
  // The multiplier is validated before the cap.
  expectFault(() => actionRateMicro(0, '0'), 'INVALID_ARGUMENT');
  expectFault(() => actionRateMicro(-1), 'INVALID_ARGUMENT');
  expectFault(() => actionRateMicro(Number.NaN), 'INVALID_ARGUMENT');
  expectFault(() => actionRateMicro(Number.POSITIVE_INFINITY), 'INVALID_ARGUMENT');
  // The micro quantization gate fires before cap checking: a huge multiplier
  // is NUMERIC_LIMIT even when the cap itself is illegal.
  expectFault(() => actionRateMicro(1e10), 'NUMERIC_LIMIT');
  expectFault(() => actionRateMicro(1e10, '0'), 'NUMERIC_LIMIT');
  // A legal multiplier with an illegal cap fails after the scale gate.
  expectFault(() => actionRateMicro(1, '0'), 'INVALID_ARGUMENT');
});

test('completionTimeMs keeps both null semantics and the safe-integer boundary', () => {
  // null 1: unreachable at zero rate.
  assert.equal(completionTimeMs('0', '1000', 0, 0n), null);
  // null 2: the prediction is not representable as a safe millisecond count.
  assert.equal(completionTimeMs('0', '9223372036854775808', 0, 1n), null);
  assert.equal(completionTimeMs('0', '9007199254740992', 0, 1n), null);
  // Already satisfied stays startMs even at zero rate.
  assert.equal(completionTimeMs('5', '5', 42, 0n), 42);
  assert.equal(completionTimeMs('0', '0', 42, 0n), 42);
  // Exactly MAX_SAFE is representable; startMs + elapsed above it is not.
  assert.equal(completionTimeMs('0', '9007199254740991', 0, 1n), 9007199254740991);
  assert.equal(completionTimeMs('0', '1', Number.MAX_SAFE_INTEGER, 1n), null);
});

test('zero-length integration at or above the threshold reports the segment start', () => {
  const zeroRequired = integrateWork('0', '0', 250, 250, 0n);
  assert.equal(zeroRequired.done, '0');
  assert.equal(zeroRequired.completedAtMs, 250);
  assert.equal(zeroRequired.reachedRequired, true);

  const already = integrateWork('1000', '1000', 500, 500, 0n);
  assert.equal(already.done, '1000');
  assert.equal(already.completedAtMs, 500);
  assert.equal(already.reachedRequired, true);

  const pending = integrateWork('100', '1000', 500, 500, 1_000_000n);
  assert.equal(pending.done, '100');
  assert.equal(pending.completedAtMs, null);
  assert.equal(pending.reachedRequired, false);
});

test('large Nat work (2^53 / 2^63 / 2^200 neighborhoods) integrates exactly', () => {
  const power200 = 2n ** 200n;
  for (const delta of [-1n, 0n, 1n]) {
    const done = power200 - 2n + delta; // two units short; rate 2 over 1 ms
    const required = power200 + delta;
    const result = integrateWork(String(done), String(required), 5, 7, 2n);
    assert.equal(result.reachedRequired, true, `delta=${delta}`);
    const needed = required - done;
    const expectedElapsed = (needed + 1n) / 2n;
    assert.equal(result.completedAtMs, Number(5n + expectedElapsed), `delta=${delta}`);
    assert.equal(result.done, String(required));
  }
  const notReached = integrateWork('0', String(2n ** 63n), 0, 9007199254740991, 1n);
  assert.equal(notReached.done, '9007199254740991');
  assert.equal(notReached.completedAtMs, null);
  const completed = integrateWork('0', String(2n ** 63n), 0, 10000000000000, 1_000_000n);
  assert.equal(completed.completedAtMs, 9223372036855);
  assert.equal(completed.done, String(2n ** 63n));
});

test('reference completion candidates and integrations match the archived expectations', () => {
  for (const vector of reference.times) {
    let candidate: number | null | string;
    try {
      candidate = completionTimeMs(vector.done, vector.required, vector.start, BigInt(vector.rate));
    } catch (error) {
      candidate = (error as { code?: string }).code ?? String(error);
    }
    assert.deepEqual(candidate, vector.candidate, `candidate ${vector.id}`);
    try {
      const integration = integrateWork(vector.done, vector.required, vector.start, vector.end, BigInt(vector.rate));
      assert.deepEqual({ ...integration }, vector.integration, `integration ${vector.id}`);
    } catch (error) {
      assert.equal((error as { code?: string }).code, vector.integration, `integration fault ${vector.id}`);
    }
  }
});

test('rate schedules latch the first completion and stay slice-independent', () => {
  for (const schedule of reference.schedules) {
    const replayed = replaySchedule(
      schedule.done,
      schedule.required,
      schedule.start,
      schedule.segments.map(([end, rate]) => [end, BigInt(rate)] as const)
    );
    assert.equal(replayed.done, schedule.expected.done, schedule.id);
    assert.equal(replayed.first, schedule.expected.first, schedule.id);
  }

  // Continuous versus multi-slice replay of the reference switch schedule.
  const segments: Array<readonly [number, bigint]> = [[4, 2n], [5, 0n], [9, 3n], [11, 8n]];
  const continuous = replaySchedule('0', '16', 0, segments);
  const extraSlices: Array<readonly [number, bigint]> = [
    [2, 2n], [4, 2n], [4, 0n], [5, 0n], [7, 3n], [9, 3n], [9, 8n], [11, 8n],
  ];
  const sliced = replaySchedule('0', '16', 0, extraSlices);
  assert.deepEqual(sliced, continuous, 'extra zero-length slices must not change done or the first completion');

  // Already-completed replay: later segments report their own start, so the
  // caller-facing latch above is what preserves the historical first time.
  const already = replaySchedule('12', '10', 1, [[5, 0n], [20, 1n]]);
  assert.deepEqual(already, { done: '10', first: 1 });
});

test('workFromMs stays the roundMicro wrapper', () => {
  assert.equal(workFromMs(1e-7), '1');
  assert.equal(workFromMs(0), '0');
  assert.equal(workFromMs(1040), '1040000000');
  expectFault(() => workFromMs(-1), 'INVALID_ARGUMENT');
});
