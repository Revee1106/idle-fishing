import type { ConfigSnapshot, RngState } from '@idle-fishing/contracts';
import { advanceEnvironment, initializeEnvironment, projectEnvironment } from '../../../packages/game-core/dist/cocos/environment/index.mjs';
import { lerpCurve, natToBigInt, ratio } from '../../../packages/game-core/dist/cocos/math/index.mjs';
import { nextU53, deriveStreamWords, utf8Encode } from '../../../packages/game-core/dist/cocos/random/index.mjs';
import { actionRateMicro, integrateWork, workFromMs } from '../../../packages/game-core/dist/cocos/time/index.mjs';

export const formalProbe = {
  draw: nextU53(deriveStreamWords(1, '湖')),
  streamBytes: utf8Encode('湖'),
  ratio: ratio('1', 1),
  nat: natToBigInt('1'),
  curve: lerpCurve({ points: [{ x: 0, y: 1 }] }, 1),
  work: integrateWork('0', workFromMs(1), 0, 1, actionRateMicro(1)),
};

export function consume(config: ConfigSnapshot, rng: RngState, regionId: string) {
  const start = config.world.anchorRealMs;
  const state = initializeEnvironment([config], rng, 1, start);
  const result = advanceEnvironment([config], state, 1, start + 1, 10);
  return projectEnvironment(config, { cursorMs: result.state.cursorMs, environment: result.state.environment }, regionId);
}
