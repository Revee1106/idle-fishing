/**
 * BE-002-A Node ESM build-artifact consumer. Run after `npm run build`.
 * Imports through the package export map (Node ESM, not TS source) and checks a
 * few values against the frozen RNG-01 vector and independent Python goldens.
 * Exits non-zero on any mismatch.
 */
import assert from 'node:assert/strict';
import { drawU53, deriveStreamWords, fnv1a32, next32 } from '@idle-fishing/game-core/random';
import { ratio } from '@idle-fishing/game-core/math';
import { actionRateMicro, integrateWork, VirtualClock } from '@idle-fishing/game-core/time';
import * as environment from '@idle-fishing/game-core/environment';

let words = [1, 2, 3, 4];
const seq = [];
for (let i = 0; i < 5; i++) {
  const step = next32(words);
  seq.push(step.value);
  words = step.state;
}
assert.deepEqual(seq, [11520, 0, 5927040, 70819200, 2031721883]);
assert.deepEqual(words, [15224335, 29364750, 272377353, 1125134346]);

assert.equal(fnv1a32('fish\u00e9'), 4261594347);
assert.deepEqual(deriveStreamWords(0x12345678, '\u9493\u9c7c'), [3530888657, 125498695, 449111065, 604845404]);

let rng = { algorithm: 'XOSHIRO128SS_V1', streams: {} };
const us = [];
for (let i = 0; i < 3; i++) {
  const r = drawU53(rng, 12345, 'capture');
  us.push(r.u);
  rng = r.state;
}
assert.deepEqual(us, [0.2927978067003967, 0.5925688651420709, 0.01341735305652858]);

assert.equal(ratio('100', 100, 1), 0.5);

const integrated = integrateWork('0', '1000000000', 0, 1000, actionRateMicro(1));
assert.equal(integrated.done, '1000000000');
assert.equal(integrated.completedAtMs, 1000);
assert.equal(integrated.reachedRequired, true);

const clock = new VirtualClock(10, 0);
clock.advance(5);
assert.equal(clock.wallNowMs(), 15);
assert.equal(clock.monotonicNowMs(), 5);

function verifyEnvironment(api) {
  const cfg = {
    version: { configVersion: 'cfg.dist' },
    world: { anchorRealMs: 0, anchorGameMs: 0, speed: 12, dayPhases: [{ id: 'phase.all', startMinute: 0, endMinute: 1440 }] },
    regions: { pond: { id: 'pond', weatherProfileId: 'weather.pond', eventIds: [] } },
    weather: { 'weather.pond': { id: 'weather.pond', initial: { clear: 1 }, transitions: { clear: { clear: 1 } },
      durationGameMs: { clear: { min: 12, max: 12 } } } },
    events: {},
  };
  const initial = api.initializeEnvironment([cfg], rng, 8, 0);
  const result = api.advanceEnvironment([cfg], initial, 8, 2, 2);
  assert.equal(result.metrics.weatherChanges, 2);
  assert.equal(result.reachedTarget, true);
  assert.deepEqual(api.projectEnvironment(cfg, result.state.environment, 'pond', 2).snapshot,
    { regionId: 'pond', gameMs: 24, dayPhaseId: 'phase.all', weatherId: 'clear', activeEvents: [] });
  return result;
}
const environmentResult = verifyEnvironment(environment);
if (process.argv.includes('--cocos-artifact')) {
  const cocos = await import('../../../packages/game-core/dist/cocos/environment/index.mjs');
  assert.deepEqual(verifyEnvironment(cocos), environmentResult);
  console.log('BE-002 Cocos ESM artifact matches the Node package under Node');
}

console.log('BE-002 dist consumer OK');
