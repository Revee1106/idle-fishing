import type { ConfigSnapshot, RngState } from '@idle-fishing/contracts';
import {
  advanceEnvironment, initializeEnvironment, nextDayPhaseAt, projectEnvironment, type EnvironmentState,
} from '../../../../packages/game-core/src/environment/index.ts';

export interface Plan {
  id: string;
  budgets: number[];
  stepMs: number | null;
  restore: boolean;
}

export interface EnvironmentCase {
  id: string;
  configs: ConfigSnapshot[];
  rootSeed: number;
  rng: RngState;
  at: number;
  target: number;
  checkpoints: number[];
  plans: Plan[];
}

export function difference(expected: unknown, actual: unknown, path = '$'): string | null {
  if (Object.is(expected, actual)) return null;
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual) || actual.length !== expected.length) return path + ' array or length differs';
    for (let i = 0; i < expected.length; i++) {
      const diff = difference(expected[i], actual[i], path + '/' + i);
      if (diff) return diff;
    }
    return null;
  }
  if (expected === null || typeof expected !== 'object' || actual === null ||
      typeof actual !== 'object' || Array.isArray(actual)) return path + ' value or type differs';
  const reference = expected as Record<string, unknown>;
  const record = actual as Record<string, unknown>;
  if (Object.keys(reference).length !== Object.keys(record).length) return path + ' field count differs';
  for (const key of Object.keys(reference)) {
    if (!Object.prototype.hasOwnProperty.call(record, key)) return path + '/' + key + ' missing';
    const diff = difference(reference[key], record[key], path + '/' + key);
    if (diff) return diff;
  }
  return null;
}

export function identity(config: ConfigSnapshot) {
  return { version: config.version, contentHash: config.contentHash };
}

export function frame(configs: readonly ConfigSnapshot[], state: EnvironmentState) {
  return {
    state,
    nextPhases: configs.map((config) => ({
      configVersion: config.version.configVersion, at: nextDayPhaseAt(config.world, state.cursorMs),
    })),
    projections: configs.flatMap((config) => Object.keys(config.regions).sort().map((region) =>
      projectEnvironment(config, state, region))),
  };
}

export type Frame = ReturnType<typeof frame>;
export type EnvironmentOracle = { id: string; frames: Frame[] }[];

function runCase(input: EnvironmentCase) {
  const { configs, rng, rootSeed, at } = input;
  const initial = initializeEnvironment(configs, rng, rootSeed, at);
  const continuous = input.checkpoints.map((checkpoint) => {
    const result = advanceEnvironment(configs, initial, rootSeed, checkpoint, Number.MAX_SAFE_INTEGER);
    if (!result.reachedTarget || result.state.cursorMs !== checkpoint) throw new Error('continuous run missed checkpoint');
    return frame(configs, result.state);
  });
  const alternatives = input.plans.map((plan) => {
    let state = initial;
    let step = 0;
    function advanceTo(checkpoint: number) {
      while (state.cursorMs < checkpoint) {
        const target = plan.stepMs === null
          ? checkpoint : state.cursorMs + Math.min(plan.stepMs, checkpoint - state.cursorMs);
        const result = advanceEnvironment(configs, state, rootSeed, target, plan.budgets[step++ % plan.budgets.length]);
        if (result.state.cursorMs <= state.cursorMs || result.state.cursorMs > target) throw new Error('invalid slice cursor');
        state = plan.restore ? JSON.parse(JSON.stringify(result.state)) as EnvironmentState : result.state;
      }
      return frame(configs, state);
    }
    const frames = input.checkpoints.map(advanceTo);
    // Also resume a full target run without imposing the report checkpoints
    // as slice targets. Small budgets can yield before its requested target.
    state = initial;
    step = 0;
    const terminal = advanceTo(input.target);
    const matchesContinuous = difference(continuous, frames) === null &&
      difference(continuous[continuous.length - 1], terminal) === null;
    return { id: plan.id, frames, terminal, matchesContinuous };
  });
  return { ...caseIdentity(input), continuous, alternatives };
}

function caseIdentity(input: EnvironmentCase) {
  return {
    id: input.id, configs: input.configs.map(identity), initialAt: input.at, target: input.target,
    rootSeed: input.rootSeed, initialRng: input.rng, checkpoints: input.checkpoints, plans: input.plans,
  };
}

export const ENVIRONMENT_SCHEMA = 'be002-environment-report-v1';

export function runEnvironment(cases: EnvironmentCase[], runtimeLabel: string) {
  return { schema: ENVIRONMENT_SCHEMA, runtimeLabel, cases: cases.map(runCase) };
}

/** Compare raw target JSON against the fixed, independently specified timeline and RNG ledger. */
export function compareEnvironment(raw: unknown, inputs: EnvironmentCase[], oracle: EnvironmentOracle, runtimeLabel: string) {
  if (oracle.length !== inputs.length) throw new Error('environment oracle is incomplete');
  const expected = inputs.map((input, i) => {
    const row = oracle[i];
    if (row.id !== input.id || row.frames.length !== input.checkpoints.length) throw new Error('environment oracle identity differs');
    return {
      ...caseIdentity(input), continuous: row.frames,
      alternatives: input.plans.map(({ id }) => ({
        id, frames: row.frames, terminal: row.frames[row.frames.length - 1], matchesContinuous: true,
      })),
    };
  });
  return difference({ schema: ENVIRONMENT_SCHEMA, runtimeLabel, cases: expected }, raw, '$/environment');
}
