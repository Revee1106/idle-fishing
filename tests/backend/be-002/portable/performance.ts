import type { ConfigSnapshot, RngState } from '@idle-fishing/contracts';
import {
  advanceEnvironment, initializeEnvironment, projectEnvironment, type EnvironmentMetrics, type EnvironmentState,
} from '../../../../packages/game-core/src/environment/index.ts';
import { difference, identity } from './environment.ts';

export interface PerformanceInput {
  config: ConfigSnapshot;
  regionIds: string[];
  rootSeed: number;
  rng: RngState;
  at: number;
  target: number;
  sliceBudget: number;
  warmups: number;
  samples: number;
}

export function runEnvironmentPerformance(input: PerformanceInput, now: () => number, timer: string, runtimeLabel: string) {
  if (!timer.trim() || !runtimeLabel.trim()) throw new Error('timer and runtime label are required');
  const { config, rng, rootSeed, target, sliceBudget } = input;
  const initial = initializeEnvironment([config], rng, rootSeed, input.at);
  const views = (state: EnvironmentState) => input.regionIds.map((id) => projectEnvironment(config, state, id));
  const samples = [];
  const issues: string[] = [];
  for (let sample = -input.warmups; sample < input.samples; sample++) {
    const start = now();
    const continuous = advanceEnvironment([config], initial, rootSeed, target, Number.MAX_SAFE_INTEGER);
    const continuousMs = now() - start;
    let state = initial;
    let maxSliceMs = 0;
    let slices = 0;
    const metrics: EnvironmentMetrics = { dayPhaseBoundaries: 0, weatherChanges: 0, eventChecks: 0, eventStarts: 0, eventExpirations: 0 };
    const fields = Object.keys(metrics) as (keyof EnvironmentMetrics)[];
    const sliceStart = now();
    while (state.cursorMs < target) {
      const stepStart = now();
      const step = advanceEnvironment([config], state, rootSeed, target, sliceBudget);
      const elapsed = now() - stepStart;
      if (!Number.isFinite(elapsed) || elapsed < 0 || step.state.cursorMs <= state.cursorMs) throw new Error('invalid measurement or slice');
      maxSliceMs = Math.max(maxSliceMs, elapsed);
      state = step.state;
      for (const field of fields) metrics[field] += step.metrics[field];
      slices++;
    }
    const slicedTotalMs = now() - sliceStart;
    const one = { state: continuous.state, projections: views(continuous.state), metrics: continuous.metrics };
    const split = { state, projections: views(state), metrics };
    const mismatch = difference(one, split) ?? difference(rng.streams.species, state.rng.streams.species);
    if (!Number.isFinite(continuousMs) || continuousMs < 0 ||
        !Number.isFinite(slicedTotalMs) || slicedTotalMs < maxSliceMs) throw new Error('invalid performance measurement');
    if (!continuous.reachedTarget || mismatch) {
      issues.push(`run ${sample + input.warmups + 1}: ${mismatch ?? 'continuous run missed target'}`);
    }
    if (sample >= 0) samples.push({ continuousMs, slicedTotalMs, maxSliceMs, slices, one, split });
  }
  return {
    schema: 'be002-environment-performance-v1', runtimeLabel, timer, config: identity(config),
    regionIds: input.regionIds, rootSeed, initialRng: rng, initialAt: input.at, target, sliceBudget,
    warmups: input.warmups, samples, matchesContinuous: issues.length === 0, issues,
  };
}
