/**
 * Shared aquarium geometry (doc 17 CMD18 / Q13): one fish occupies
 * max(1, ceil(lerp(species.aquariumSpace, weightG))) space units, accumulated
 * with BigInt so that very large configured curves stay exact.
 */
import type { ConfigSnapshot, DeepReadonly, Id } from '@idle-fishing/contracts';
import { lerpCurve } from '../math/numeric.ts';
import { configFault, requiredDef } from './invariants.ts';

export function aquariumSpaceFor(
  species: DeepReadonly<ConfigSnapshot['species'][string]>, weightG: number,
): bigint {
  if (!Number.isSafeInteger(weightG) || weightG <= 0) throw configFault('invalid aquarium fish weight');
  const value = lerpCurve({ points: [...species.aquariumSpace.points] }, weightG);
  if (!Number.isFinite(value)) throw configFault('aquarium space curve is not finite');
  const units = Math.max(1, Math.ceil(value));
  if (!Number.isSafeInteger(units)) throw configFault('aquarium space exceeds the safe integer range');
  return BigInt(units);
}

export function tankSpaceForFish(
  config: ConfigSnapshot, fish: { readonly speciesId: Id; readonly weightG: number },
): bigint {
  const species = requiredDef(config.species, fish.speciesId, 'aquarium species');
  return aquariumSpaceFor(species, fish.weightG);
}
