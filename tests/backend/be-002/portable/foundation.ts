import type { RngState } from '@idle-fishing/contracts';
import { isNat, natFromBigInt, natToBigInt } from '../../../../packages/game-core/src/math/index.ts';
import { deriveStreamWords, drawU53, environmentStreamName, fnv1a32, next32, u53FromTwoNext32 } from '../../../../packages/game-core/src/random/index.ts';
import { difference } from './environment.ts';

function empty(): RngState {
  return { algorithm: 'XOSHIRO128SS_V1', streams: {} };
}

function draws(initial: RngState, seed: number, stream: string, count: number) {
  let state = initial;
  const values = [];
  for (let i = 0; i < count; i++) {
    const next = drawU53(state, seed, stream);
    values.push(next.u);
    state = next.state;
  }
  return { values, words: state.streams[stream], state };
}

export function runFoundation() {
  let words: [number, number, number, number] = [1, 2, 3, 4];
  const values = Array.from({ length: 5 }, () => {
    const next = next32(words);
    words = next.state;
    return next.value;
  });
  const seed = 0x87654321;
  const prefix = draws(empty(), seed, 'wait', 1000);
  const continuous = draws(prefix.state, seed, 'wait', 1000);
  const restored = draws(JSON.parse(JSON.stringify(prefix.state)), seed, 'wait', 1000);
  const isolationSeed = 0x11223344;
  const stream = environmentStreamName('v0.3', 'region.alpha');
  const initial = draws(empty(), isolationSeed, 'wait', 5);
  const afterEnvironment = draws(initial.state, isolationSeed, stream, 100);
  return {
    rng01: { values, words },
    rng02: { continuous: continuous.values, restored: restored.values,
      continuousWords: continuous.words, restoredWords: restored.words },
    rng03: { stream, initialWait: initial.words, observedWait: afterEnvironment.state.streams.wait,
      withoutEnvironment: draws(initial.state, isolationSeed, 'wait', 5).values,
      withEnvironment: draws(afterEnvironment.state, isolationSeed, 'wait', 5).values,
    },
    utf8: { hash: fnv1a32('fishé'), words: deriveStreamWords(0x12345678, '钓鱼') },
    u53: [u53FromTwoNext32(0, 0), u53FromTwoNext32(0xffffffff, 0xffffffff)],
    nat: { text: natFromBigInt(natToBigInt('9007199254740993')), acceptsLeadingZero: isNat('01') },
  };
}

// Fixed RNG-01/UTF-8 values come from the existing docs/independent BE-002-A
// Python goldens. RNG-02 terminal and RNG-03 prefix words pin the fixed seeds
// and draw ordinals in the reviewed Node reference.
const expectedExact = {
  rng01: { values: [11520, 0, 5927040, 70819200, 2031721883], words: [15224335, 29364750, 272377353, 1125134346] },
  utf8: { hash: 4261594347, words: [3530888657, 125498695, 449111065, 604845404] },
  u53: [0, 1 - 2 ** -53],
  nat: { text: '9007199254740993', acceptsLeadingZero: false },
};
const restoredEnd = [795481295, 2244469732, 2964981708, 2198302655];
const isolatedPrefix = [3973981387, 925372373, 3172166852, 2674372894];

function validU53Tail(value: unknown, count: number): value is number[] {
  return Array.isArray(value) && value.length === count &&
    Array.from(value).every((u) => typeof u === 'number' && u >= 0 && u < 1 && Number.isInteger(u * 2 ** 53));
}

export function compareFoundation(raw: unknown): string | null {
  const value = raw as ReturnType<typeof runFoundation> | null;
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 6) return 'invalid foundation evidence';
  const { rng01, rng02, rng03, utf8, u53, nat } = value;
  const exact = difference(expectedExact, { rng01, utf8, u53, nat }, '$/foundation');
  if (exact) return exact;
  if (!rng02 || !validU53Tail(rng02.continuous, 1000) || !validU53Tail(rng02.restored, 1000)) return 'invalid RNG-02 transcript';
  const restore = difference({
    continuous: rng02.continuous, restored: rng02.continuous, continuousWords: restoredEnd, restoredWords: restoredEnd,
  }, rng02, '$/foundation/rng02');
  if (restore) return restore;
  if (!rng03 || !validU53Tail(rng03.withoutEnvironment, 5) || !validU53Tail(rng03.withEnvironment, 5)) return 'invalid RNG-03 transcript';
  return difference({
    stream: '["environment","v0.3","region.alpha"]', initialWait: isolatedPrefix, observedWait: isolatedPrefix,
    withoutEnvironment: rng03.withoutEnvironment, withEnvironment: rng03.withoutEnvironment,
  }, rng03, '$/foundation/rng03');
}
