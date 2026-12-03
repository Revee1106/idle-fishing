import type {
  Condition, ConfigSnapshot, DeepReadonly, EnvironmentSnapshot, Id, Modifier, PopulationDef,
} from '@idle-fishing/contracts';
import { compareIds, readSavedRegion, regionRules } from './environment-data.ts';
import type { EnvironmentState } from './scheduler.ts';
import { configFault, phaseAtGameTime, validateDayPhases, worldTimeAt } from './world-time.ts';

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

/** Pure projection of a region at the candidate's already advanced cursor. */
export function projectEnvironment(
  config: ConfigSnapshot, state: DeepReadonly<Pick<EnvironmentState, 'cursorMs' | 'environment'>>, regionId: Id,
): EnvironmentProjection {
  const at = state.cursorMs;
  const gameMs = worldTimeAt(config.world, at);
  validateDayPhases(config.world.dayPhases);
  const rules = regionRules(config, regionId);
  const region = readSavedRegion(state.environment, rules, at);
  const dayPhaseId = phaseAtGameTime(config.world.dayPhases, gameMs).id;
  const activeEvents: Id[] = [];
  const modifiers: EnvironmentProjection['modifiers'] = [];
  const temporaryPopulations: PopulationDef[] = [];
  for (const active of [...region.active].sort((a, b) => compareIds(a.eventId, b.eventId))) {
    const event = rules.events.get(active.eventId)!;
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
  return { configVersion: rules.configVersion, snapshot: { regionId, gameMs, dayPhaseId, weatherId: region.weatherId, activeEvents },
    modifiers, temporaryPopulations };
}
