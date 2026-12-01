import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ClockProvider } from '@idle-fishing/contracts';
import { VirtualClock } from '../../../packages/game-core/src/time/index.ts';
import { expectFault } from './helpers.ts';

test('VirtualClock starts at the configured samples and satisfies ClockProvider', () => {
  const clock: ClockProvider = new VirtualClock(1000, 5);
  assert.equal(clock.wallNowMs(), 1000);
  assert.equal(clock.monotonicNowMs(), 5);
  const zero = new VirtualClock();
  assert.equal(zero.wallNowMs(), 0);
  assert.equal(zero.monotonicNowMs(), 0);
});

test('advance moves both clocks by the same real duration (normal progress)', () => {
  const clock = new VirtualClock(100, 10);
  clock.advance(250);
  assert.equal(clock.wallNowMs(), 350);
  assert.equal(clock.monotonicNowMs(), 260);
});

test('device wall clock rollback and forward jump are reproducible', () => {
  const clock = new VirtualClock(10_000, 10_000);
  clock.setWallMs(4_000); // rollback
  assert.equal(clock.wallNowMs(), 4_000);
  assert.equal(clock.monotonicNowMs(), 10_000);
  clock.setWallMs(50_000_000); // forward jump
  assert.equal(clock.wallNowMs(), 50_000_000);
  assert.equal(clock.monotonicNowMs(), 10_000);
});

test('monotonic reset and independent advances are supported', () => {
  const clock = new VirtualClock(1_000, 1_000);
  clock.resetMonotonic(0);
  assert.equal(clock.monotonicNowMs(), 0);
  assert.equal(clock.wallNowMs(), 1_000);
  clock.advanceWallMs(500);
  assert.equal(clock.wallNowMs(), 1_500);
  assert.equal(clock.monotonicNowMs(), 0);
  clock.advanceMonotonicMs(30);
  assert.equal(clock.monotonicNowMs(), 30);
});

test('illegal Ms inputs are rejected', () => {
  expectFault(() => new VirtualClock(-1, 0), 'INVALID_ARGUMENT');
  expectFault(() => new VirtualClock(0, Number.NaN), 'INVALID_ARGUMENT');
  const clock = new VirtualClock();
  expectFault(() => clock.setWallMs(-5), 'INVALID_ARGUMENT');
  expectFault(() => clock.setMonotonicMs(1.5), 'INVALID_ARGUMENT');
  expectFault(() => clock.advance(-1), 'INVALID_ARGUMENT');
  expectFault(() => clock.setWallMs(2 ** 53), 'INVALID_ARGUMENT');
});

test('clock reads no real Date.now / performance.now', () => {
  const realDateNow = Date.now;
  const perf = globalThis.performance as { now?: () => number } | undefined;
  const realPerfNow = perf?.now;
  let touched = false;
  Date.now = (): number => {
    touched = true;
    throw new Error('Date.now must not be used');
  };
  if (perf) {
    perf.now = (): number => {
      touched = true;
      throw new Error('performance.now must not be used');
    };
  }
  try {
    const clock = new VirtualClock(42, 7);
    clock.advance(3);
    assert.equal(clock.wallNowMs(), 45);
    assert.equal(clock.monotonicNowMs(), 10);
    assert.equal(touched, false);
  } finally {
    Date.now = realDateNow;
    if (perf && realPerfNow) perf.now = realPerfNow;
  }
});

test('deterministic: identical operation sequences yield identical samples', () => {
  const a = new VirtualClock(10, 1);
  const b = new VirtualClock(10, 1);
  for (const c of [a, b]) {
    c.advance(5);
    c.setWallMs(c.wallNowMs() + 100);
    c.resetMonotonic(0);
    c.advanceMonotonicMs(9);
  }
  assert.equal(a.wallNowMs(), b.wallNowMs());
  assert.equal(a.monotonicNowMs(), b.monotonicNowMs());
});
