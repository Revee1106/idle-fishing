import type { CastSnapshot, ConfigSnapshot, CoreApi, Distribution, GameState } from '@idle-fishing/contracts';
import { coreModels, hasStructuralCandidate } from '../../../packages/game-core/dist/cocos/models/index.mjs';

type Expected = Pick<CoreApi, 'effectiveStats' | 'admission' | 'castWork' | 'waitDemand' | 'waitRate' | 'prepareWork'>;
export const models: Expected = coreModels;

export function consume(state: GameState, cast: CastSnapshot, config: ConfigSnapshot, dist: Distribution) {
  return { admission: models.admission(state, cast.selection, config),
    compatible: hasStructuralCandidate(cast.selection, config),
    cast: models.castWork(cast, config), wait: models.waitRate(cast, dist, config, 1),
    prepare: models.prepareWork(cast, 'SUCCESS', undefined, config) };
}
