import type { ConfigSnapshot, CoreApi, DeepReadonly, ErrorCode, Id, PopulationDef, Selection } from '@idle-fishing/contracts';
import { evaluatePersistentCondition, potentiallyEligible } from './conditions.ts';
import { configFault, finiteResult, lockedPosition, nonnegative, own, positive, proportion, requiredDef } from './invariants.ts';

function contains(values: readonly Id[], id: Id): boolean {
  if (!Array.isArray(values)) throw configFault('missing persisted admission facts');
  return values.includes(id);
}

export const admission: CoreApi['admission'] = (state, pick, config) => {
  const reasons = new Set<ErrorCode>();
  const region = own(config.regions, pick.regionId);
  if (!region) reasons.add('NOT_FOUND');
  else if (!contains(state.unlockedRegions, region.id)) reasons.add('LOCKED');

  const position = own(config.positions, pick.positionId);
  if (!position) reasons.add('NOT_FOUND');
  else {
    if (!position.enabled || position.regionId !== pick.regionId) reasons.add('INVALID_SELECTION');
    if (position.hidden && !contains(state.discoveredPositions, position.id)) reasons.add('LOCKED');
  }

  const rod = own(config.rods, pick.rodId);
  const line = own(config.lines, pick.lineId);
  const bait = own(config.baits, pick.baitId);
  if (!rod) reasons.add('NOT_FOUND');
  else if (!contains(state.ownedRods, rod.id)) reasons.add('NOT_OWNED');
  if (!line) reasons.add('NOT_FOUND');
  else if (!contains(state.ownedLines, line.id)) reasons.add('NOT_OWNED');
  if (!bait) reasons.add('NOT_FOUND');
  else if (bait.kind === 'REUSABLE' && !contains(state.ownedReusableBaits, bait.id)) reasons.add('NOT_OWNED');
  else if (bait.kind !== 'FREE' && bait.kind !== 'REUSABLE' && bait.kind !== 'CONSUMABLE') {
    throw configFault('invalid bait ownership category');
  }

  for (const gear of [rod, line, bait]) {
    if (gear && !evaluatePersistentCondition(gear.useCondition, state, config)) reasons.add('LOCKED');
  }

  let requiredLineM = 0;
  let effectiveLineM = 0;
  if (position) {
    const distance = nonnegative(position.distanceM, 'position distance');
    const depth = nonnegative(position.depthM, 'position depth');
    requiredLineM = finiteResult(Math.hypot(distance, depth), 'required line');
    if (rod && distance > positive(rod.maxCastM, 'rod maxCastM')) reasons.add('CAST_TOO_FAR');
    if (rod && depth > positive(rod.maxDepthM, 'rod maxDepthM')) reasons.add('DEPTH_TOO_DEEP');
  }
  if (line) {
    const reserve = proportion(config.admission.lineReserve, 'line reserve');
    if (reserve === 1) throw configFault('line reserve must be less than one');
    effectiveLineM = positive(line.lengthM, 'line length') * (1 - reserve);
  }
  if (position && line && requiredLineM > effectiveLineM) reasons.add('LINE_TOO_SHORT');
  return { allowed: reasons.size === 0, reasons: [...reasons], requiredLineM, effectiveLineM };
};

/** Structural bait compatibility for an already admitted selection. */
export function hasStructuralCandidate(pick: Selection, config: ConfigSnapshot): boolean {
  const position = lockedPosition(pick, config);
  const bait = requiredDef(config.baits, pick.baitId, 'bait');
  const region = requiredDef(config.regions, pick.regionId, 'region');
  const preferences = bait.speciesPreference;
  const regional = own(preferences.byRegionSpecies, pick.regionId);

  function candidate(population: DeepReadonly<PopulationDef>): boolean {
    if (population.positionId !== position.id || !potentiallyEligible(population.eligibility, pick, config)) return false;
    const species = requiredDef(config.species, population.speciesId, 'population species');
    if (species.waterType !== region.waterType) throw configFault('population water type differs from the region');
    if (nonnegative(population.baseWeight, 'population weight') === 0 ||
        nonnegative(population.activityMultiplier, 'population activity multiplier') === 0 ||
        nonnegative(species.baseActivity, 'species base activity') === 0) return false;
    const preference = (regional === undefined ? undefined : own(regional, species.id))
      ?? own(preferences.bySpecies, species.id)
      ?? own(preferences.byDiet, species.diet)
      ?? preferences.default;
    if (nonnegative(preference, 'bait species preference') === 0) return false;

    const gradeOverrides = own(bait.weightPreference.bySpeciesGrade, species.id);
    return species.bands.some((band) => {
      if (!Number.isSafeInteger(band.minG) || !Number.isSafeInteger(band.maxG) || band.minG <= 0 || band.maxG < band.minG) {
        throw configFault('invalid population weight band');
      }
      const preference = (gradeOverrides === undefined ? undefined : own(gradeOverrides, band.grade))
        ?? bait.weightPreference.defaultByGrade[band.grade];
      return nonnegative(band.baseWeight, 'weight band base weight') > 0 &&
        nonnegative(own(population.gradeMultipliers, band.grade) ?? 1, 'population weight band multiplier') > 0 &&
        nonnegative(preference, 'bait grade preference') > 0;
    });
  }

  if (Object.values(config.populations).some(candidate)) return true;
  for (const eventId of region.eventIds) {
    const event = requiredDef(config.events, eventId, 'environment event');
    if (event.category !== 'ENVIRONMENT' || event.regionId !== pick.regionId) throw configFault('invalid environment event association');
    if (proportion(event.chance, 'environment event chance') === 0) continue;
    for (const modifier of event.modifiers) {
      if (modifier.channel === 'TEMP_POPULATION' && modifier.population.positionId === position.id) {
        if (modifier.regionId !== region.id) throw configFault('temporary population scope mismatch');
        if (potentiallyEligible(event.eligibility, pick, config, true) && candidate(modifier.population)) return true;
      }
    }
  }
  return false;
}
