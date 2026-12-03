import type { CoreApi } from '@idle-fishing/contracts';
import { coreModels, hasStructuralCandidate, sampleWeightG, xpClaimKey } from '@idle-fishing/game-core/models';

export const models: CoreApi = coreModels;
export const helpers = { hasStructuralCandidate, sampleWeightG, xpClaimKey };
