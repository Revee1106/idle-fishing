import type { CastSnapshot, CoreApi, GameState, ModelContext } from '@idle-fishing/contracts';
import { coreModels, sampleWeightG } from '../../../packages/game-core/dist/cocos/models/index.mjs';
type Methods = Pick<CoreApi, 'distribution' | 'individual' | 'combat' | 'capture'>;
const models: Methods = coreModels;
export function consume(cast: CastSnapshot, ctx: ModelContext, state: GameState) {
  const result = models.distribution(cast, ctx, state);
  const candidate = result.candidates[0];
  if (!candidate) return undefined;
  const fish = models.individual(candidate, { grade: 0, weight: 0, color: 0 }, 'fixture.fish', cast.startedAt, ctx);
  return { combat: models.combat(fish, ctx.config),
    work: models.capture(fish, cast, { strength: 0, hook: 0, error: 0, strengthAt: 0, hookAt: 0 }, ctx.config),
    sample: sampleWeightG(50, 199, 1, 0) };
}
