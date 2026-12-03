import type { EngineApi } from '@idle-fishing/contracts';
import { createFishingEngine, initializeState, pauseFishing, resumeFishing, cancelAttempt } from '@idle-fishing/game-core/engine';
export function consume(port: EngineApi['settleAttempt']): Pick<EngineApi, 'tryStart' | 'advanceUntil'> {
  return createFishingEngine(port);
}
export const controls = { initializeState, pauseFishing, resumeFishing, cancelAttempt };
