import type { CoreApi } from '@idle-fishing/contracts';
import { admission } from './admission.ts';
import { effectiveStats } from './stats.ts';
import { castWork, prepareWork, waitDemand, waitRate } from './time.ts';

export { admission, hasStructuralCandidate } from './admission.ts';
export { evaluatePersistentCondition } from './conditions.ts';
export { effectiveStats } from './stats.ts';
export { castWork, prepareWork, waitDemand, waitRate } from './time.ts';

export const coreModels: Pick<CoreApi, 'effectiveStats' | 'admission' | 'castWork' | 'waitDemand' | 'waitRate' | 'prepareWork'> = {
  effectiveStats, admission, castWork, waitDemand, waitRate, prepareWork,
};
