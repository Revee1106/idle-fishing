import type { CoreApi } from '@idle-fishing/contracts';
import { admission } from './admission.ts';
import { capture, combat } from './capture.ts';
import { distribution } from './distribution.ts';
import { individual } from './individual.ts';
import { effectiveStats } from './stats.ts';
import { castWork, prepareWork, waitDemand, waitRate } from './time.ts';

export { admission, hasStructuralCandidate } from './admission.ts';
export { capture, combat } from './capture.ts';
export { evaluatePersistentCondition } from './conditions.ts';
export { distribution } from './distribution.ts';
export { individual, sampleWeightG } from './individual.ts';
export { effectiveStats } from './stats.ts';
export { castWork, prepareWork, waitDemand, waitRate } from './time.ts';

export const coreModels: Pick<CoreApi,
  'effectiveStats' | 'admission' | 'castWork' | 'waitDemand' | 'waitRate' | 'prepareWork' |
  'distribution' | 'individual' | 'combat' | 'capture'
> = { effectiveStats, admission, castWork, waitDemand, waitRate, prepareWork, distribution, individual, combat, capture };
