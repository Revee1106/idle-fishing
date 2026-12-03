import type { EngineApi } from '@idle-fishing/contracts';
import { invalidArgument } from '../faults.ts';
import { advanceWith } from './advance.ts';
import { tryStart } from './start.ts';

export { initializeState, pauseFishing, resumeFishing, cancelAttempt } from './state.ts';
export { tryStart } from './start.ts';

/** Bind the required IF-007 port; engine owns only start and temporal progression. */
export function createFishingEngine(settleAttempt: EngineApi['settleAttempt']): Pick<EngineApi, 'tryStart' | 'advanceUntil'> {
  if (typeof settleAttempt !== 'function') throw invalidArgument('a settlement dependency is required');
  return { tryStart, advanceUntil: advanceWith(settleAttempt) };
}
