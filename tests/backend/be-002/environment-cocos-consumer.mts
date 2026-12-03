import type { ConfigSnapshot, RngState } from '@idle-fishing/contracts';
import { advanceEnvironment, initializeEnvironment, projectEnvironment } from '../../../packages/game-core/dist/cocos/environment/index.mjs';

export function consume(config: ConfigSnapshot, rng: RngState, regionId: string) {
  const start = config.world.anchorRealMs;
  const state = initializeEnvironment([config], rng, 1, start);
  const result = advanceEnvironment([config], state, 1, start + 1, 10);
  return projectEnvironment(config, { cursorMs: result.state.cursorMs, environment: result.state.environment }, regionId);
}
