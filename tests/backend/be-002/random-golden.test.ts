import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RngState } from '@idle-fishing/contracts';
import {
  PRNG_ALGORITHM,
  drawU53,
  deriveStreamWords,
  environmentStreamName,
  fnv1a32,
  next32,
  nextU53,
  u53FromTwoNext32,
} from '../../../packages/game-core/src/random/index.ts';
import { emptyRng, rngWith } from './helpers.ts';

// Independent goldens: RNG-01 is frozen in docs/interfaces/20; the derivation
// and U53 values below were produced by an independent Python reference
// implementation (scripts in reports/backend/BE-002-A/evidence), never by the
// functions under test.
const U_FISH = '\u9493\u9c7c'; // 钓鱼
const U_FISH_E = 'fish\u00e9'; // fishé
const U_MIX = '\u73af\u5883\u00b7\u6d4b\u8bd5'; // 环境·测试

test('RNG-01 xoshiro128** from state [1,2,3,4] matches the frozen vector', () => {
  let words: [number, number, number, number] = [1, 2, 3, 4];
  const values: number[] = [];
  for (let i = 0; i < 5; i++) {
    const step = next32(words);
    values.push(step.value);
    words = step.state;
  }
  assert.deepEqual(values, [11520, 0, 5927040, 70819200, 2031721883]);
  assert.deepEqual(words, [15224335, 29364750, 272377353, 1125134346]);
});

test('RNG-02 serialize/restore after 1000 draws equals the continuous 2000-draw tail', () => {
  const rootSeed = 0x87654321;
  const stream = 'wait';
  let state: RngState = emptyRng();
  for (let i = 0; i < 1000; i++) state = drawU53(state, rootSeed, stream).state;
  const serialized = JSON.stringify(state);

  const nextContinuous: number[] = [];
  let cont = state;
  for (let i = 0; i < 1000; i++) {
    const r = drawU53(cont, rootSeed, stream);
    nextContinuous.push(r.u);
    cont = r.state;
  }

  const restored: RngState = JSON.parse(serialized) as RngState;
  const nextRestored: number[] = [];
  let rest = restored;
  for (let i = 0; i < 1000; i++) {
    const r = drawU53(rest, rootSeed, stream);
    nextRestored.push(r.u);
    rest = r.state;
  }

  assert.deepEqual(nextRestored, nextContinuous);
  for (const u of nextContinuous) assert.ok(u >= 0 && u < 1);
});

test('RNG-03 advancing the environment stream 100 times leaves the wait stream unchanged', () => {
  const rootSeed = 0x11223344;
  const env = environmentStreamName('v0.3', 'region.alpha');

  let base = emptyRng();
  for (let i = 0; i < 5; i++) base = drawU53(base, rootSeed, 'wait').state;

  const waitPathA: number[] = [];
  let a = base;
  for (let i = 0; i < 5; i++) {
    const r = drawU53(a, rootSeed, 'wait');
    waitPathA.push(r.u);
    a = r.state;
  }

  let envPath = base;
  for (let i = 0; i < 100; i++) envPath = drawU53(envPath, rootSeed, env).state;
  assert.deepEqual(envPath.streams['wait'], base.streams['wait']);

  const waitPathC: number[] = [];
  let c = envPath;
  for (let i = 0; i < 5; i++) {
    const r = drawU53(c, rootSeed, 'wait');
    waitPathC.push(r.u);
    c = r.state;
  }
  assert.deepEqual(waitPathC, waitPathA);
});

test('UTF-8 stream-name derivation matches independent Python goldens', () => {
  assert.equal(fnv1a32('wait'), 2301512864);
  assert.equal(fnv1a32(U_FISH_E), 4261594347);
  assert.deepEqual(deriveStreamWords(0x12345678, U_FISH), [3530888657, 125498695, 449111065, 604845404]);
  assert.deepEqual(deriveStreamWords(0xffffffff, U_FISH_E), [1048388903, 2648088329, 2202125275, 61122040]);
  assert.deepEqual(deriveStreamWords(0, U_MIX), [847822783, 273256558, 777739310, 2719267004]);
});

test('RandomApi.next U53 sequence matches independent Python goldens', () => {
  let state: RngState = emptyRng();
  const us: number[] = [];
  for (let i = 0; i < 3; i++) {
    const r = drawU53(state, 12345, 'capture');
    us.push(r.u);
    state = r.state;
  }
  assert.deepEqual(us, [0.2927978067003967, 0.5925688651420709, 0.01341735305652858]);
  assert.deepEqual(state.streams['capture'], [1054823151, 2749720605, 3720802927, 2246309307]);
});

test('U53 formula boundaries: 0 and the maximum representable value (1 - 2^-53)', () => {
  assert.equal(u53FromTwoNext32(0, 0), 0);
  const max = u53FromTwoNext32(0xffffffff, 0xffffffff);
  assert.equal(max, 1 - Math.pow(2, -53));
  assert.ok(max < 1);
});

test('rootSeed boundaries 0 and 0xffffffff both produce valid draws', () => {
  for (const seed of [0, 0xffffffff]) {
    const r = drawU53(emptyRng(), seed, 'wait');
    assert.ok(r.u >= 0 && r.u < 1);
    const words = r.state.streams['wait'];
    assert.equal(words.length, 4);
    assert.ok(!words.every((w) => w === 0));
    for (const w of words) assert.ok(Number.isInteger(w) && w >= 0 && w <= 0xffffffff);
  }
  assert.notDeepEqual(deriveStreamWords(0, 'wait'), deriveStreamWords(0xffffffff, 'wait'));
});

test('an invalid rootSeed is rejected even when the stream already exists', () => {
  const state = drawU53(emptyRng(), 7, 'wait').state; // wait now exists
  assert.throws(() => drawU53(state, -1, 'wait'));
  assert.throws(() => drawU53(state, 0x100000000, 'wait'));
  assert.throws(() => drawU53(state, 1.5, 'wait'));
  assert.throws(() => drawU53(state, Number.NaN, 'wait'));
});

test('each logical sample consumes exactly two next32 calls', () => {
  const words: [number, number, number, number] = [123, 456, 789, 1011];
  const expected = nextU53(words);
  const got = drawU53(rngWith('wait', words), 0, 'wait');
  assert.equal(got.u, expected.u);
  assert.deepEqual(got.state.streams['wait'], expected.state);
});

test('environment stream names are the JSON combo array and validate each Id', () => {
  const name = environmentStreamName('v0.3', 'region.alpha');
  assert.equal(name, JSON.stringify(['environment', 'v0.3', 'region.alpha']));
  assert.notEqual(environmentStreamName('v0.3', 'region.alpha'), environmentStreamName('v0.3', 'region.beta'));
  assert.notEqual(environmentStreamName('v0.3', 'region.alpha'), environmentStreamName('v0.4', 'region.alpha'));
  assert.throws(() => environmentStreamName('has space', 'r'));
  assert.throws(() => environmentStreamName('ok', 'bad/slash'));
  assert.throws(() => environmentStreamName('__proto__', 'r'));
});

test('different valid environment combo keys derive different stream state', () => {
  const a = deriveStreamWords(99, environmentStreamName('v1', 'r.one'));
  const b = deriveStreamWords(99, environmentStreamName('v1', 'r.two'));
  assert.notDeepEqual(a, b);
});

test('algorithm id constant is the frozen value', () => {
  assert.equal(PRNG_ALGORITHM, 'XOSHIRO128SS_V1');
});
