import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Piecewise } from '@idle-fishing/contracts';
import {
  ceilDiv,
  clamp,
  lerpCurve,
  mulNatByMultiplier,
  probabilityDraw,
  ratio,
  roundMicro,
  weightDraw,
} from '../../../packages/game-core/src/math/index.ts';
import { expectFault } from './helpers.ts';

const approx = (actual: number, expected: number): void => {
  assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);
};

test('ratio matches M01-02 and stays in [0,1) for finite positive inputs', () => {
  assert.equal(ratio('0', 100, 1), 0);
  approx(ratio('100', 100, 1), 0.5);
  approx(ratio('100', 100, 2), 1 / 3);
  assert.ok(ratio('100', 100, 1) <= ratio('200', 100, 1));
  assert.ok(ratio('100', 7, 1) < 1);
});

test('ratio reports NUMERIC_LIMIT for a non-representable numerator and rejects bad K/D', () => {
  expectFault(() => ratio('1' + '0'.repeat(400), 100, 1), 'NUMERIC_LIMIT');
  expectFault(() => ratio('10', 0, 1), 'INVALID_ARGUMENT');
  expectFault(() => ratio('10', 100, 0), 'INVALID_ARGUMENT');
  expectFault(() => ratio('10', Number.NaN, 1), 'INVALID_ARGUMENT');
});

test('A-F01 ratio avoids intermediate multiplication overflow and forged zero', () => {
  // K*D overflows to Infinity in the naive form; the correct value is ~1/3.
  approx(ratio('1' + '0'.repeat(308), 1e308, 2), 1 / 3);
  // Intermediate product underflow (K*D -> 0) must give ~1, not an error.
  const nearOne = ratio('1', 1e-300, 1e-300);
  assert.ok(nearOne > 0.999999 && nearOne <= 1, `nearOne=${nearOne}`);
  // A representable extremely small ratio is returned, not collapsed to 0.
  const tiny = ratio('1', 1e155, 1e155);
  assert.ok(tiny > 0 && tiny < 1e-300, `tiny=${tiny}`);
  // A genuinely unrepresentable (underflowed) ratio is NUMERIC_LIMIT, not a false 0.
  expectFault(() => ratio('1', 1.7e308, 1.7e308), 'NUMERIC_LIMIT');
});

test('lerpCurve clamps endpoints and interpolates linearly', () => {
  const curve: Piecewise = { points: [{ x: 0, y: 10 }, { x: 100, y: 20 }] };
  assert.equal(lerpCurve(curve, -5), 10);
  assert.equal(lerpCurve(curve, 0), 10);
  assert.equal(lerpCurve(curve, 50), 15);
  assert.equal(lerpCurve(curve, 100), 20);
  assert.equal(lerpCurve(curve, 150), 20);
});

test('lerpCurve rejects empty, duplicate-x, descending, non-finite input', () => {
  expectFault(() => lerpCurve({ points: [] }, 0), 'INVALID_ARGUMENT');
  expectFault(() => lerpCurve({ points: [{ x: 0, y: 1 }, { x: 0, y: 2 }] }, 0), 'INVALID_ARGUMENT');
  expectFault(() => lerpCurve({ points: [{ x: 10, y: 1 }, { x: 0, y: 2 }] }, 0), 'INVALID_ARGUMENT');
  expectFault(() => lerpCurve({ points: [{ x: Number.NaN, y: 1 }] }, 0), 'INVALID_ARGUMENT');
  expectFault(() => lerpCurve({ points: [{ x: 0, y: 1 }] }, Number.POSITIVE_INFINITY), 'INVALID_ARGUMENT');
});

test('A-F03 lerpCurve interpolates correctly when the x-span overflows', () => {
  const curve: Piecewise = { points: [{ x: -Number.MAX_VALUE, y: 0 }, { x: Number.MAX_VALUE, y: 1 }] };
  approx(lerpCurve(curve, 0), 0.5);
  approx(lerpCurve(curve, -Number.MAX_VALUE / 2), 0.25);
  approx(lerpCurve(curve, Number.MAX_VALUE / 2), 0.75);
  // Out-of-range endpoints still clamp to the endpoint y values.
  assert.equal(lerpCurve(curve, -Number.MAX_VALUE), 0);
  assert.equal(lerpCurve(curve, Number.MAX_VALUE), 1);
});

test('clamp bounds and validates but never revives a zero prohibition', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(11, 0, 10), 10);
  assert.equal(clamp(0, 0, 10), 0); // plain clamp of zero stays zero
  expectFault(() => clamp(1, 10, 0), 'INVALID_ARGUMENT');
  expectFault(() => clamp(Number.NaN, 0, 10), 'INVALID_ARGUMENT');
});

test('roundMicro rounds, promotes sub-micro positives to 1, rejects negatives', () => {
  assert.equal(roundMicro(0), '0');
  assert.equal(roundMicro(1.5), '1500000');
  assert.equal(roundMicro(1e-7), '1');
  assert.equal(roundMicro(1.0000004), '1000000');
  expectFault(() => roundMicro(-1), 'INVALID_ARGUMENT');
  expectFault(() => roundMicro(Number.NaN), 'INVALID_ARGUMENT');
});

test('ceilDiv computes the exact ceiling with a positive divisor', () => {
  assert.equal(ceilDiv('10', '3'), '4');
  assert.equal(ceilDiv('9', '3'), '3');
  assert.equal(ceilDiv('0', '5'), '0');
  expectFault(() => ceilDiv('1', '0'), 'INVALID_ARGUMENT');
  expectFault(() => ceilDiv('01', '3'), 'INVALID_ARGUMENT');
});

test('mulNatByMultiplier quantizes once and supports round/floor/ceil beyond 2^53', () => {
  assert.equal(mulNatByMultiplier('100', 2.5), '250');
  assert.equal(mulNatByMultiplier('1', 0.5, 'round'), '1');
  assert.equal(mulNatByMultiplier('1', 0.5, 'floor'), '0');
  assert.equal(mulNatByMultiplier('1', 0.5, 'ceil'), '1');
  const big = '9007199254740993'; // 2^53 + 1
  assert.equal(mulNatByMultiplier(big, 1), big);
  assert.equal(mulNatByMultiplier(big, 2), '18014398509481986');
});

test('weightDraw: M04-01 strict-greater selection, U=0, U near 1', () => {
  const items = [
    { id: 'A', weight: 2, value: 'A' },
    { id: 'B', weight: 3, value: 'B' },
  ];
  assert.equal(weightDraw(items, 0.4)?.id, 'B'); // strict > boundary at 0.4 selects B
  assert.equal(weightDraw(items, 0)?.id, 'A');
  assert.equal(weightDraw(items, 0.999999)?.id, 'B');
});

test('weightDraw: U=1 rejected, zero weights excluded, all-zero -> null', () => {
  const items = [
    { id: 'A', weight: 0, value: 'A' },
    { id: 'B', weight: 5, value: 'B' },
  ];
  assert.equal(weightDraw(items, 0)?.id, 'B');
  assert.equal(weightDraw([{ id: 'z', weight: 0, value: 0 }], 0.5), null);
  assert.equal(weightDraw([], 0.5), null);
  expectFault(() => weightDraw(items, 1), 'INVALID_ARGUMENT');
  expectFault(() => weightDraw(items, -0.1), 'INVALID_ARGUMENT');
});

test('weightDraw: exact cumulative boundary lands on the next item', () => {
  const items = [
    { id: 'a', weight: 1, value: 'a' },
    { id: 'b', weight: 1, value: 'b' },
  ];
  assert.equal(weightDraw(items, 0.5)?.id, 'b'); // cum a == target -> not strictly greater
});

test('weightDraw: extremely large finite weights do not overflow', () => {
  const items = [
    { id: 'big', weight: Number.MAX_VALUE, value: 'big' },
    { id: 'tiny', weight: 1, value: 'tiny' },
  ];
  assert.equal(weightDraw(items, 0.5)?.id, 'big');
  const equal = [
    { id: 'x', weight: Number.MAX_VALUE, value: 'x' },
    { id: 'y', weight: Number.MAX_VALUE, value: 'y' },
  ];
  assert.equal(weightDraw(equal, 0.5)?.id, 'y');
});

test('A-F02 weightDraw U=0 selects the first positive-weight item despite subnormal underflow', () => {
  const items = [
    { id: 'a', weight: Number.MIN_VALUE, value: 'a' },
    { id: 'b', weight: Number.MAX_VALUE, value: 'b' },
  ];
  assert.equal(weightDraw(items, 0)?.id, 'a');
  assert.equal(weightDraw([...items].reverse(), 0)?.id, 'a'); // BY_ID stable order
  // GIVEN order is honored for U=0 as well.
  const given = [
    { id: 'b', weight: Number.MIN_VALUE, value: 'b' },
    { id: 'a', weight: Number.MAX_VALUE, value: 'a' },
  ];
  assert.equal(weightDraw(given, 0, 'GIVEN')?.id, 'b');
  // A true zero weight is still never selected.
  const withZero = [
    { id: 'a', weight: 0, value: 'a' },
    { id: 'b', weight: Number.MIN_VALUE, value: 'b' },
  ];
  assert.equal(weightDraw(withZero, 0)?.id, 'b');
});

test('weightDraw: BY_ID sorting is order-independent; GIVEN honors the supplied order', () => {
  const forward = [
    { id: 'a', weight: 1, value: 'a' },
    { id: 'b', weight: 1, value: 'b' },
  ];
  const reversed = [
    { id: 'b', weight: 1, value: 'b' },
    { id: 'a', weight: 1, value: 'a' },
  ];
  assert.equal(weightDraw(forward, 0)?.id, 'a');
  assert.equal(weightDraw(reversed, 0)?.id, 'a');
  assert.equal(weightDraw(reversed, 0, 'GIVEN')?.id, 'b');
});

test('weightDraw: invalid weights and duplicate ids are rejected', () => {
  expectFault(() => weightDraw([{ id: 'a', weight: -1, value: 0 }], 0), 'INVALID_ARGUMENT');
  expectFault(() => weightDraw([{ id: 'a', weight: Number.NaN, value: 0 }], 0), 'INVALID_ARGUMENT');
  expectFault(
    () =>
      weightDraw(
        [
          { id: 'a', weight: 1, value: 0 },
          { id: 'a', weight: 1, value: 1 },
        ],
        0
      ),
    'INVALID_ARGUMENT'
  );
});

test('probabilityDraw is strict U<p: p=0 never, p=1 always', () => {
  assert.equal(probabilityDraw(0, 0), false);
  assert.equal(probabilityDraw(0, 0.999), false);
  assert.equal(probabilityDraw(1, 0), true);
  assert.equal(probabilityDraw(1, 0.999), true);
  assert.equal(probabilityDraw(0.5, 0.4999), true);
  assert.equal(probabilityDraw(0.5, 0.5), false);
  assert.equal(probabilityDraw(0.5, 0.5001), false);
  expectFault(() => probabilityDraw(1.5, 0), 'INVALID_ARGUMENT');
  expectFault(() => probabilityDraw(-0.1, 0), 'INVALID_ARGUMENT');
  expectFault(() => probabilityDraw(0.5, 1), 'INVALID_ARGUMENT');
});
