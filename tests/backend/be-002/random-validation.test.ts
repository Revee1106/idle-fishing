import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RngState } from '@idle-fishing/contracts';
import { drawU53 } from '../../../packages/game-core/src/random/index.ts';
import { deepFreeze, emptyRng, expectFault, rngWith } from './helpers.ts';

function corrupt(value: unknown): RngState {
  return value as RngState;
}

test('rejects a wrong algorithm id', () => {
  expectFault(() => drawU53(corrupt({ algorithm: 'OTHER', streams: {} }), 1, 'wait'), 'INVALID_ARGUMENT');
});

test('rejects a null/array streams container', () => {
  expectFault(() => drawU53(corrupt({ algorithm: 'XOSHIRO128SS_V1', streams: null }), 1, 'wait'), 'INVALID_ARGUMENT');
  expectFault(() => drawU53(corrupt({ algorithm: 'XOSHIRO128SS_V1', streams: [] }), 1, 'wait'), 'INVALID_ARGUMENT');
});

test('rejects damaged four-word state: wrong length, non-uint32, all-zero, sparse', () => {
  const words = (w: unknown): RngState => corrupt({ algorithm: 'XOSHIRO128SS_V1', streams: { wait: w } });
  expectFault(() => drawU53(words([1, 2, 3]), 1, 'wait'), 'INVALID_ARGUMENT');
  expectFault(() => drawU53(words([1, 2, 3, 4, 5]), 1, 'wait'), 'INVALID_ARGUMENT');
  expectFault(() => drawU53(words([1.5, 2, 3, 4]), 1, 'wait'), 'INVALID_ARGUMENT');
  expectFault(() => drawU53(words([-1, 2, 3, 4]), 1, 'wait'), 'INVALID_ARGUMENT');
  expectFault(() => drawU53(words([0x100000000, 2, 3, 4]), 1, 'wait'), 'INVALID_ARGUMENT');
  expectFault(() => drawU53(words([0, 0, 0, 0]), 1, 'wait'), 'INVALID_ARGUMENT');
  // eslint-disable-next-line no-sparse-arrays
  expectFault(() => drawU53(words([1, , 3, 4]), 1, 'wait'), 'INVALID_ARGUMENT');
});

test('rejects dangerous dictionary keys among stored streams', () => {
  const streams = JSON.parse('{"__proto__":[1,2,3,4]}') as Record<string, unknown>;
  expectFault(() => drawU53(corrupt({ algorithm: 'XOSHIRO128SS_V1', streams }), 1, 'wait'), 'INVALID_ARGUMENT');
});

test('rejects empty and dangerous stream parameter names', () => {
  expectFault(() => drawU53(emptyRng(), 1, ''), 'INVALID_ARGUMENT');
  expectFault(() => drawU53(emptyRng(), 1, '__proto__'), 'INVALID_ARGUMENT');
  expectFault(() => drawU53(emptyRng(), 1, 'constructor'), 'INVALID_ARGUMENT');
});

test('an inherited stream property is not treated as an existing stream', () => {
  const inherited = Object.create({ wait: [9, 9, 9, 9] }) as Record<string, unknown>;
  const state = corrupt({ algorithm: 'XOSHIRO128SS_V1', streams: inherited });
  const result = drawU53(state, 42, 'wait');
  assert.ok(Object.prototype.hasOwnProperty.call(result.state.streams, 'wait'));
  assert.notDeepEqual(result.state.streams['wait'], [9, 9, 9, 9]);
  // The inherited array must not appear as an own key of the output.
  assert.deepEqual(Object.keys(result.state.streams), ['wait']);
});

test('input state is not mutated and can be deep-frozen (pure function)', () => {
  const state = deepFreeze(rngWith('wait', [5, 6, 7, 8]));
  const before = JSON.stringify(state);
  const result = drawU53(state, 1, 'wait');
  assert.equal(JSON.stringify(state), before);
  assert.notEqual(result.state, state);
});

test('output candidate is independent and never shares mutable arrays with input', () => {
  let state: RngState = emptyRng();
  state = drawU53(state, 1, 'wait').state;
  state = drawU53(state, 1, 'species').state;
  const waitBefore = state.streams['wait'];
  const speciesBefore = state.streams['species'];
  const result = drawU53(state, 1, 'wait');
  const out = result.state.streams;
  assert.notEqual(out['wait'], waitBefore);
  assert.notEqual(out['species'], speciesBefore);
  assert.notEqual(out['wait'], out['species']);
  // Untouched sibling stream keeps byte-identical words.
  assert.deepEqual(out['species'], speciesBefore);
});

test('lazy initialization consumes no other stream', () => {
  const state = rngWith('wait', [11, 22, 33, 44]);
  const result = drawU53(state, 1, 'species'); // species absent -> derived
  assert.deepEqual(result.state.streams['wait'], [11, 22, 33, 44]);
  assert.ok(Object.prototype.hasOwnProperty.call(result.state.streams, 'species'));
});

test('a failed draw does not pollute the input state', () => {
  const state = rngWith('wait', [1, 2, 3, 4]);
  const snapshot = JSON.stringify(state);
  assert.throws(() => drawU53(state, -1, 'wait'));
  assert.equal(JSON.stringify(state), snapshot);
});
