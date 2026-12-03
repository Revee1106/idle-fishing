import type {
  Condition, ConfigSnapshot, DeepReadonly, Dict, EnvironmentSnapshot, Id, Modifier, Ms, PopulationDef,
} from '@idle-fishing/contracts';
import { compareIds, invalidSavedState, own, regionRules, type SavedRegion } from './environment-data.ts';
import { configFault, isMs, phaseAtGameTime, validateDayPhases, worldTimeAt } from './world-time.ts';

export interface EnvironmentProjection {
  configVersion: Id;
  snapshot: EnvironmentSnapshot;
  modifiers: { eventId: Id; modifier: Modifier }[];
  temporaryPopulations: PopulationDef[];
}

function copyCondition(condition: DeepReadonly<Condition>): Condition {
  switch (condition.type) {
    case 'ALL':
    case 'ANY':
      return { type: condition.type, children: condition.children.map(copyCondition) };
    case 'NOT':
      return { type: 'NOT', child: copyCondition(condition.child) };
    default:
      return { ...condition };
  }
}

function copyPopulation(population: DeepReadonly<PopulationDef>): PopulationDef {
  return {
    ...population,
    gradeMultipliers: { ...population.gradeMultipliers },
    colorMultipliers: { ...population.colorMultipliers },
    eligibility: copyCondition(population.eligibility),
  };
}

/** Pure projection of a region at the supplied, already advanced logical time. */
export function projectEnvironment(
  config: ConfigSnapshot, environment: Readonly<Dict<SavedRegion>>, regionId: Id, at: Ms,
): EnvironmentProjection {
  const gameMs = worldTimeAt(config.world, at);
  validateDayPhases(config.world.dayPhases);
  const { key, profile, events } = regionRules(config, regionId);
  const region = own(environment, key);
  const configVersion = config.version.configVersion;
  if (!region || region.regionId !== regionId || region.configVersion !== configVersion ||
      !own(profile.durationGameMs, region.weatherId) || !isMs(region.nextWeatherAt) || region.nextWeatherAt <= at ||
      !Array.isArray(region.active)) {
    throw invalidSavedState(`missing, mismatched or stale environment projection source: ${key}`);
  }
  const dayPhaseId = phaseAtGameTime(config.world.dayPhases, gameMs).id;
  const activeEvents: Id[] = [];
  const modifiers: EnvironmentProjection['modifiers'] = [];
  const temporaryPopulations: PopulationDef[] = [];
  const groups = new Set<Id>();
  for (const active of [...region.active].sort((a, b) => compareIds(a?.eventId, b?.eventId))) {
    if (!active || !isMs(active.startAt) || !isMs(active.endAt) || active.endAt <= active.startAt) {
      throw invalidSavedState('invalid event interval in environment projection');
    }
    if (at < active.startAt || at >= active.endAt) continue;
    const event = events.get(active.eventId);
    if (!event || groups.has(event.stackGroup)) throw invalidSavedState(`invalid active event: ${active.eventId}`);
    groups.add(event.stackGroup);
    activeEvents.push(active.eventId);
    for (const modifier of event.modifiers) {
      if (modifier.regionId !== regionId) throw configFault(`invalid modifier scope: ${event.id}`);
      if (modifier.channel === 'TEMP_POPULATION') {
        modifiers.push({ eventId: event.id, modifier: { ...modifier, population: copyPopulation(modifier.population) } });
        temporaryPopulations.push(copyPopulation(modifier.population));
      } else {
        modifiers.push({ eventId: event.id, modifier: { ...modifier } });
      }
    }
  }
  return { configVersion, snapshot: { regionId, gameMs, dayPhaseId, weatherId: region.weatherId, activeEvents },
    modifiers, temporaryPopulations };
}
