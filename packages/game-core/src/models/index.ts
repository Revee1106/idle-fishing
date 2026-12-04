import type { CoreApi } from '@idle-fishing/contracts';
import { admission } from './admission.ts';
import { capture, combat } from './capture.ts';
import { distribution } from './distribution.ts';
import { offlineGold, replenishQuote, resetCost, salePrice } from './economy.ts';
import { grantXp, xpNormal, xpSettlement } from './experience.ts';
import { individual } from './individual.ts';
import { effectiveStats } from './stats.ts';
import { castWork, prepareWork, waitDemand, waitRate } from './time.ts';

export { admission, hasStructuralCandidate } from './admission.ts';
export { aquariumSpaceFor, tankSpaceForFish } from './aquarium.ts';
export { capture, combat } from './capture.ts';
export { evaluatePersistentCondition, evaluatePersistentOnlyCondition } from './conditions.ts';
export { distribution } from './distribution.ts';
export { offlineGold, replenishQuote, resetCost, salePrice } from './economy.ts';
export { grantXp, nextLevelXp, xpClaimKey, xpNormal, xpSettlement } from './experience.ts';
export { individual, sampleWeightG } from './individual.ts';
export { effectiveStats } from './stats.ts';
export { castWork, prepareWork, waitDemand, waitRate } from './time.ts';

export const coreModels: CoreApi = {
  effectiveStats, admission, castWork, waitDemand, waitRate, prepareWork, distribution, individual, combat, capture,
  xpNormal, xpSettlement, grantXp,
  salePrice, resetCost, replenishQuote, offlineGold,
};
