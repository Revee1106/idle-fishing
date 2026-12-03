import type { CoreApi } from '@idle-fishing/contracts';
import { coreModels, hasStructuralCandidate, sampleWeightG, xpClaimKey } from '../../../packages/game-core/dist/cocos/models/index.mjs';

export const models: CoreApi = coreModels;
export const helpers = { hasStructuralCandidate, sampleWeightG, xpClaimKey };
