import type { EngineApi } from '@idle-fishing/contracts';
import { invalidArgument } from '../faults.ts';
import { advanceWith } from './advance.ts';
import { applyCommand } from './commands.ts';
import { settleAttempt as productionSettle } from './settle.ts';
import { tryStart } from './start.ts';

export { initializeState, pauseFishing, resumeFishing, cancelAttempt } from './state.ts';
export { tryStart, baitReservation } from './start.ts';
export { settleAttempt } from './settle.ts';
export { applyCommand, validateCommand } from './commands.ts';
export { protectedFish } from './ownership.ts';
export { validateFishing } from './stages.ts';
export { validateAssets } from './settlement-assets.ts';
export { recordGold, trimLedger } from './gold.ts';
export { RewardProcessor } from './rewards.ts';
export type { RewardContext } from './rewards.ts';
export { trimSettlements } from './settle.ts';
export { awardMigrationAchievements } from './rewards.ts';
export { businessDay, sameVersion } from './state.ts';
export { worldConfigs } from './world.ts';

/** Bind the required IF-007 port; engine owns only start and temporal progression. */
export function createFishingEngine(settleAttempt: EngineApi['settleAttempt']): Pick<EngineApi, 'tryStart' | 'advanceUntil'> {
  if (typeof settleAttempt !== 'function') throw invalidArgument('a settlement dependency is required');
  return { tryStart, advanceUntil: advanceWith(settleAttempt) };
}

/** Production wiring: the real IF-007 settlement and IF-008 commands are the only ones used here. */
export function createProductionFishingEngine():
  Pick<EngineApi, 'tryStart' | 'advanceUntil' | 'settleAttempt' | 'applyCommand'> {
  return { tryStart, advanceUntil: advanceWith(productionSettle), settleAttempt: productionSettle, applyCommand };
}
