import type { EngineApi } from '@idle-fishing/contracts';
import {
  createFishingEngine, createProductionFishingEngine, initializeState, settleAttempt,
} from '@idle-fishing/game-core/engine';

export function consume(port: EngineApi['settleAttempt']): Pick<EngineApi, 'tryStart' | 'advanceUntil' | 'settleAttempt'> {
  void createFishingEngine(port);
  const settlement: EngineApi['settleAttempt'] = settleAttempt;
  return { ...createProductionFishingEngine(), settleAttempt: settlement };
}

export const controls = { initializeState };
