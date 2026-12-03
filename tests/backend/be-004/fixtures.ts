import type { ConfigSnapshot, ModelContext, RngState } from '@idle-fishing/contracts';
import { initializeEnvironment, projectEnvironment, type EnvironmentState } from '../../../packages/game-core/src/environment/index.ts';
import { configFixture, release } from '../be-003/fixtures.ts';

export { cast, configFixture, fault, release, state, stats } from '../be-003/fixtures.ts';
export const seed = 89;
export const emptyRng: RngState = { algorithm: 'XOSHIRO128SS_V1', streams: {} };

export function context(config: ConfigSnapshot, regionId = config.initial.regionId, at?: EnvironmentState): ModelContext {
  const current = at ?? initializeEnvironment([config], emptyRng, seed, config.world.anchorRealMs);
  const projection = projectEnvironment(config, current, regionId);
  if (projection.configVersion !== config.version.configVersion) throw new Error('fixture projection version mismatch');
  return { config, environment: projection.snapshot, regionModifiers: projection.modifiers.map(({ modifier }) => modifier) };
}

export function twoSpeciesConfig() {
  const config = configFixture();
  const carp = config.species['species.carp'];
  const population = config.populations['population.pond.carp'];
  config.probability.activityBounds = { min: 0, max: 4 };
  population.baseWeight = 1;
  carp.baseActivity = 1;
  carp.rarity = 'RARE';
  carp.wariness = 0;
  config.probability.speciesLuck.COMMON = { k: 100, maxMultiplier: 1 };
  config.probability.speciesLuck.RARE = { k: 100, maxMultiplier: 3 };
  config.species['species.tench'] = { ...structuredClone(carp), id: 'species.tench', rarity: 'COMMON', baseActivity: 3 };
  config.populations['population.pond.tench'] = {
    ...structuredClone(population), id: 'population.pond.tench', speciesId: 'species.tench', baseWeight: 3,
  };
  return config;
}

export function combatConfig() {
  const config = configFixture();
  const combat = config.species['species.carp'].combat;
  combat.sustainN = 40;
  combat.burstExtraN = 30;
  combat.sustainExponent = combat.burstExponent = 0;
  combat.hookDifficulty = combat.errorDifficulty = { points: [{ x: 100, y: 1 }] };
  combat.errorExtraForceN = { points: [{ x: 100, y: 0 }] };
  config.rods[config.initial.rodId].capacityN = 80;
  config.lines[config.initial.lineId].capacityN = 70;
  config.lines[config.initial.lineId].burstBuffer = 0.3;
  config.capture.strengthMaxRisk = 0.1;
  config.capture.hookSkill.maxEffect = 0;
  config.capture.errorSkill.maxEffect = 0;
  combat.baseHookRisk = 0.2;
  combat.baseErrorRisk = 0.25;
  return config;
}

export const draws = { grade: 0, weight: 0, color: 0 };
export const risks = { strength: 0, hook: 0, error: 0, strengthAt: 0, hookAt: 0 };
export function oneSampledBand(minG: number, maxG: number, shapeAlpha: number) {
  const config = configFixture();
  const species = config.species['species.carp'];
  species.minWeightG = minG;
  species.maxWeightG = maxG + 5;
  for (const [i, band] of species.bands.entries()) {
    band.minG = i === 0 ? minG : maxG + i;
    band.maxG = i === 0 ? maxG : maxG + i;
    band.baseWeight = i === 0 ? 1 : 0;
    band.shapeAlpha = i === 0 ? shapeAlpha : 1;
  }
  return config;
}
