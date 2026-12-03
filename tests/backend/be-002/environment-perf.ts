import assert from 'node:assert/strict';
import { cpus, totalmem } from 'node:os';
import { performance } from 'node:perf_hooks';
import { makePerformanceEnvironmentFixture } from './environment-fixtures.ts';
import {
  advanceEnvironment, initializeEnvironment, projectEnvironment, type EnvironmentMetrics, type EnvironmentState,
} from '../../../packages/game-core/src/environment/index.ts';

const { config, regionIds, rootSeed, rng } = makePerformanceEnvironmentFixture();
const initial = initializeEnvironment([config], rng, rootSeed, config.world.anchorRealMs);
const target = initial.cursorMs + 86_400_000;
const sliceBudget = 48;

function runSliced() {
  let state = initial;
  let slices = 0;
  let maxSliceMs = 0;
  const metrics: EnvironmentMetrics = { dayPhaseBoundaries: 0, weatherChanges: 0, eventChecks: 0, eventStarts: 0, eventExpirations: 0 };
  const fields = Object.keys(metrics) as (keyof typeof metrics)[];
  const start = performance.now();
  while (state.cursorMs < target) {
    const t = performance.now();
    const slice = advanceEnvironment([config], state, rootSeed, target, sliceBudget);
    maxSliceMs = Math.max(maxSliceMs, performance.now() - t);
    assert.ok(slice.state.cursorMs > state.cursorMs);
    state = slice.state;
    for (const field of fields) metrics[field] += slice.metrics[field];
    slices++;
  }
  return { state, metrics, slices, maxSliceMs, durationMs: performance.now() - start };
}

const views = (state: EnvironmentState) =>
  regionIds.map((id) => projectEnvironment(config, state, id));
const warmups = 2;
const samples = 5;
const durations = [];
let metrics: EnvironmentMetrics | undefined;
for (let sample = -warmups; sample < samples; sample++) {
  const t = performance.now();
  const continuous = advanceEnvironment([config], initial, rootSeed, target, Number.MAX_SAFE_INTEGER);
  const continuousMs = performance.now() - t;
  const sliced = runSliced();
  assert.equal(continuous.reachedTarget, true);
  assert.deepEqual(sliced.state, continuous.state);
  assert.deepEqual(views(sliced.state), views(continuous.state));
  assert.deepEqual(sliced.metrics, continuous.metrics);
  assert.deepEqual(sliced.state.rng.streams.species, rng.streams.species);
  metrics = sliced.metrics;
  if (sample >= 0) durations.push({ continuousMs, slicedTotalMs: sliced.durationMs,
    maxSliceMs: sliced.maxSliceMs, slices: sliced.slices });
}
console.log(JSON.stringify({
  scope: 'environment only; 24h of accepted logical real time',
  fixture: { source: 'BE-001 makeConfig with synthetic multi-region environment overlay defined in this file',
    regionIds, configVersion: config.version.configVersion, rootSeed, fixtureStart: initial.cursorMs,
    target, weather: config.weather, events: config.events },
  environment: { node: process.version, v8: process.versions.v8, platform: process.platform, arch: process.arch,
    cpu: cpus()[0]?.model, logicalCpus: cpus().length, ramBytes: totalmem() },
  warmups, samples, sliceBudget, metrics, durations,
  equality: { stateIncludingRng: true, snapshotsAndProjections: true, operationCounts: true, nonEnvironmentStream: true },
}, null, 2));
