/**
 * B-D04-R1 tests -- fail-closed propagation of an uncertifiable work bound.
 *
 * PROTOTYPE TEST.  Run with:  node --test fail-closed.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  requiredWorkMicro,
  checkStageWorkCurrent,
  checkStageWorkFixed,
  maxFightBaseBound,
  maxCastBaseBound,
  type WorkBound,
} from './fail-closed.ts';

const bounds = (maxWorkMs: number, maxActiveMs: number) => ({
  minWorkMs: 1,
  maxWorkMs,
  minRealMs: 1,
  maxActiveMs,
});
const accepted = (issues: { code: string }[]): boolean => issues.length === 0;

test('B-D04-F1 clamp happens before the finiteness check (documented hazard)', () => {
  assert.equal(requiredWorkMicro(Number.POSITIVE_INFINITY, bounds(500000, 500000)), 500000n * 1_000_000n);
  assert.equal(accepted(checkStageWorkCurrent(Number.POSITIVE_INFINITY, bounds(500000, 500000), 'fight')), true);
});

test('B-D04-F2 uncertifiable bounds are rejected before clamping', () => {
  const curveNull = maxFightBaseBound(null, 6000);
  assert.equal(curveNull.certified, false);
  assert.equal(accepted(checkStageWorkFixed(curveNull, bounds(500000, 500000), 'fight')), false);

  const overflow = maxFightBaseBound(1e308, 1e308);
  assert.equal(overflow.certified, false);
  assert.equal(accepted(checkStageWorkFixed(overflow, bounds(500000, 500000), 'fight')), false);

  const nan = maxFightBaseBound(Number.NaN, 6000);
  assert.equal(nan.certified, false);
  const infiniteBasic = maxFightBaseBound(0, Number.POSITIVE_INFINITY);
  assert.equal(infiniteBasic.certified, false);
  assert.equal(accepted(checkStageWorkFixed(infiniteBasic, bounds(500000, 500000), 'fight')), false);

  const castOverflow = maxCastBaseBound(Number.POSITIVE_INFINITY);
  assert.equal(castOverflow.certified, false);
  assert.equal(accepted(checkStageWorkFixed(castOverflow, bounds(500000, 500000), 'cast')), false);
});

test('B-D04-F3 a finite huge bound keeps the normal clamp semantics', () => {
  const huge = maxFightBaseBound(1e9, 6000);
  assert.equal(huge.certified, true);
  assert.equal(accepted(checkStageWorkFixed(huge, bounds(500000, 500000), 'fight')), true);
  assert.equal((huge as Extract<WorkBound, { certified: true }>).baseMs, 1e9 + 6000);
});

test('B-D04-F4 R3-N02 equality boundary is unchanged', () => {
  const atLimit = maxFightBaseBound(54000, 6000);
  assert.equal(accepted(checkStageWorkFixed(atLimit, bounds(100000, 60000), 'fight')), true);
  const over = maxFightBaseBound(54001, 6000);
  assert.equal(accepted(checkStageWorkFixed(over, bounds(100000, 60000), 'fight')), false);
});

test('B-D04-F5 maxWorkMs above maxActiveMs still rejects a certified bound', () => {
  const bound = maxFightBaseBound(1e100, 1e100);
  assert.equal(bound.certified, true);
  assert.equal(accepted(checkStageWorkFixed(bound, bounds(500000, 400000), 'fight')), false);
});

test('B-D04-F6 uncertifiable stays rejected at every maxWorkMs/maxActiveMs pair', () => {
  for (const maxWorkMs of [1000, 100000, 500000, 1000000]) {
    for (const maxActiveMs of [maxWorkMs, maxWorkMs * 2, 1000000]) {
      if (maxWorkMs > maxActiveMs) continue;
      const bound = maxFightBaseBound(null, 0);
      assert.equal(
        accepted(checkStageWorkFixed(bound, bounds(maxWorkMs, maxActiveMs), 'fight')),
        false,
        `maxWorkMs=${maxWorkMs} maxActiveMs=${maxActiveMs}`
      );
    }
  }
});
