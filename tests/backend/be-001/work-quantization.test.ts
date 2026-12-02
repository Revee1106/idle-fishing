/**
 * BE-002-B R1-05: configuration/runtime quantization consistency.
 *
 * The frozen bit patterns from the B-D06 independent reference drive BOTH the
 * package-private configuration quantizer (packages/game-config/src/work-quantization.ts)
 * and the production core roundMicro. Every legal input must quantize exactly
 * the same; unquantizable inputs keep their own frozen error semantics
 * (core NUMERIC_LIMIT vs configuration `unquantizable` -> null).
 *
 * The positive-minimum-1 assertion is deliberately direct: deleting the
 * promotion in the configuration quantizer must fail this suite.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { quantizeCertifiedWork } from '../../../packages/game-config/src/work-quantization.ts';
import { roundMicro } from '../../../packages/game-core/src/math/index.ts';
import { expectFault } from '../be-002/helpers.ts';

const view = new DataView(new ArrayBuffer(8));
const parseBits = (bits: string): number => {
  view.setBigUint64(0, BigInt('0x' + bits));
  return view.getFloat64(0);
};

const reference = JSON.parse(
  readFileSync(new URL('../be-002/golden/d06-reference.json', import.meta.url), 'utf8')
) as { quant: Array<{ id: string; bits: string; result: string }> };

/** Bounds that cover the reference inputs so clamping never hides the value. */
const WIDE = { minWorkMs: 0, maxWorkMs: Number.MAX_SAFE_INTEGER };

function coreOutcome(x: number): { kind: 'value'; text: string } | { kind: 'fault'; code: string } {
  try {
    return { kind: 'value', text: roundMicro(x) };
  } catch (error) {
    return { kind: 'fault', code: (error as { code?: string }).code ?? String(error) };
  }
}

test('legal reference bit patterns quantize identically in config and core', () => {
  const legalIds = new Set([
    'zero', 'negativeZero', 'tiny', 'minSubnormal',
    'halfDown', 'half', 'halfUp',
    'half1Down', 'half1', 'half1Up',
    'half2Down', 'half2', 'half2Up',
    'half4Down', 'half4', 'half4Up',
    'safeEdgeDown',
  ]);
  let checked = 0;
  for (const vector of reference.quant) {
    if (!legalIds.has(vector.id)) continue;
    const x = parseBits(vector.bits);
    const core = coreOutcome(x);
    const config = quantizeCertifiedWork(x, WIDE);
    assert.equal(core.kind, 'value', `${vector.id} must be legal for core`);
    assert.notEqual(config, null, `${vector.id} must be quantizable in config`);
    assert.equal(core.kind === 'value' ? core.text : '', String(config), `${vector.id} must agree exactly`);
    assert.equal(String(config), vector.result, `${vector.id} must match the frozen reference`);
    checked += 1;
  }
  assert.equal(checked, 17);
});

test('unquantizable reference inputs keep their own frozen error semantics', () => {
  const faultIds = new Set(['large', 'literal991', 'literal993', 'productOverflow', 'safeEdge', 'safeEdgeUp']);
  let checked = 0;
  for (const vector of reference.quant) {
    if (!faultIds.has(vector.id)) continue;
    const x = parseBits(vector.bits);
    expectFault(() => roundMicro(x), 'NUMERIC_LIMIT');
    assert.equal(quantizeCertifiedWork(x, WIDE), null, `${vector.id} must be unquantizable in config`);
    checked += 1;
  }
  assert.equal(checked, 6);

  // Negative and non-finite values are never certified WorkBound inputs; the
  // core keeps its own fault semantics. NaN and +Infinity also stay
  // unquantizable after the configuration clamp; negative values can never
  // reach this function because the stage gate rejects uncertified bounds
  // first, so only the core fault semantics is asserted for them.
  for (const id of ['negative', 'negativeSubnormal', 'nan', 'inf', 'negativeInf']) {
    const vector = reference.quant.find((row) => row.id === id)!;
    const x = parseBits(vector.bits);
    expectFault(() => roundMicro(x), 'INVALID_ARGUMENT');
  }
  assert.equal(quantizeCertifiedWork(Number.NaN, WIDE), null);
  assert.equal(quantizeCertifiedWork(Number.POSITIVE_INFINITY, WIDE), null);
});

test('the positive minimum 1 micro promotion is a direct, deletion-sensitive contract', () => {
  // 4e-7 ms: clamped stays 4e-7, product rounds to 0, promotion must yield 1.
  assert.equal(quantizeCertifiedWork(4e-7, { minWorkMs: 0, maxWorkMs: 1 }), 1n);
  assert.equal(quantizeCertifiedWork(1e-9, { minWorkMs: 0, maxWorkMs: 1 }), 1n);
  // Exact zero and negative zero stay zero.
  assert.equal(quantizeCertifiedWork(0, WIDE), 0n);
  assert.equal(quantizeCertifiedWork(-0, WIDE), 0n);
  // The runtime channel agrees.
  assert.equal(roundMicro(4e-7), '1');
  assert.equal(roundMicro(-0), '0');
});

test('the two-step binary64 multiply + Math.round path is preserved', () => {
  // True predecessor of 2.5e-6: JS path yields 3, direct rational rounding 2.
  const predecessor = parseBits('3ec4f8b588e368f0');
  assert.equal(quantizeCertifiedWork(predecessor, WIDE), 3n);
  assert.equal(roundMicro(predecessor), '3');
  // 0.5e-6: product 0.5 rounds up to 1 on both sides.
  const halfMicro = parseBits('3ea0c6f7a0b5ed8d');
  assert.equal(quantizeCertifiedWork(halfMicro, WIDE), 1n);
  assert.equal(roundMicro(halfMicro), '1');
});

test('legal clamping and unquantizable overflow stay aligned with the frozen gate', () => {
  // A certified finite huge bound is legally clamped before quantization.
  assert.equal(quantizeCertifiedWork(5e304, { minWorkMs: 0, maxWorkMs: 60000 }), 60000000000n);
  assert.equal(roundMicro(60000), '60000000000');
  // minWorkMs clamping applies the same way.
  assert.equal(quantizeCertifiedWork(0, { minWorkMs: 100, maxWorkMs: 500 }), 100000000n);
  // Clamped values whose micro product exceeds the safe range are rejected.
  assert.equal(quantizeCertifiedWork(1e12, { minWorkMs: 0, maxWorkMs: 1e12 }), null);
  expectFault(() => roundMicro(1e12), 'NUMERIC_LIMIT');
});
