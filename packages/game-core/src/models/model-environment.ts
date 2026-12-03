import type {
  ConfigSnapshot, DeepReadonly, EnvironmentSnapshot, Modifier, ModelContext, PopulationDef,
} from '@idle-fishing/contracts';
import { phaseAtGameTime } from '../environment/world-time.ts';
import { configFault, own, requiredDef } from './invariants.ts';

export type ResolvedModifier = DeepReadonly<Modifier>;
type Population = DeepReadonly<PopulationDef>;

export function activeModifiers(config: ConfigSnapshot, snapshot: EnvironmentSnapshot): ResolvedModifier[] {
  if (!snapshot || !Number.isSafeInteger(snapshot.gameMs) || snapshot.gameMs < 0 || !Array.isArray(snapshot.activeEvents)) {
    throw configFault('missing or invalid model environment');
  }
  const region = requiredDef(config.regions, snapshot.regionId, 'environment region');
  const weather = requiredDef(config.weather, region.weatherProfileId, 'regional weather profile');
  if (!own(weather.durationGameMs, snapshot.weatherId)) throw configFault('weather is outside the regional profile');
  if (phaseAtGameTime(config.world.dayPhases, snapshot.gameMs).id !== snapshot.dayPhaseId) {
    throw configFault('day phase does not match the environment time');
  }
  const groups = new Set<string>();
  const modifiers: ResolvedModifier[] = [];
  for (const eventId of [...snapshot.activeEvents].sort()) {
    const event = requiredDef(config.events, eventId, 'active environment event');
    if (event.category !== 'ENVIRONMENT' || event.regionId !== region.id ||
        !region.eventIds.includes(eventId) || groups.has(event.stackGroup) || event.chance <= 0) {
      throw configFault(`invalid active environment event: ${eventId}`);
    }
    groups.add(event.stackGroup);
    for (const modifier of event.modifiers) {
      if (modifier.regionId !== region.id) throw configFault(`modifier region mismatch: ${eventId}`);
      modifiers.push(modifier);
    }
  }
  return modifiers;
}

// Compare the supplied BE-002-C projection against the locked definitions. Its flat
// modifier list retains projection order (eventId then order in the event definition).
function sameProjectionValue(expected: unknown, actual: unknown): boolean {
  if (Object.is(expected, actual)) return true;
  if (!expected || !actual || typeof expected !== 'object' || typeof actual !== 'object' ||
      Array.isArray(expected) !== Array.isArray(actual)) return false;
  const a = expected as Record<string, unknown>;
  const b = actual as Record<string, unknown>;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) =>
    Object.prototype.hasOwnProperty.call(b, key) && sameProjectionValue(a[key], b[key]));
}

export function modelModifiers(ctx: ModelContext): ResolvedModifier[] {
  const modifiers = activeModifiers(ctx.config, ctx.environment);
  if (!sameProjectionValue(modifiers, ctx.regionModifiers)) {
    throw configFault('modifiers do not match the active environment projection');
  }
  return modifiers;
}

export function populationsAt(config: ConfigSnapshot, positionId: string, modifiers: readonly ResolvedModifier[]): Population[] {
  const populations = Object.values(config.populations).filter((pop) => pop.positionId === positionId);
  for (const modifier of modifiers) {
    if (modifier.channel === 'TEMP_POPULATION' && modifier.population.positionId === positionId) populations.push(modifier.population);
  }
  populations.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const ids = new Set<string>();
  const species = new Set<string>();
  for (const pop of populations) {
    if (ids.has(pop.id) || species.has(pop.speciesId)) throw configFault(`duplicate population or species at ${positionId}: ${pop.id}`);
    ids.add(pop.id);
    species.add(pop.speciesId);
  }
  return populations;
}

export function referencedPopulation(
  config: ConfigSnapshot, snapshot: EnvironmentSnapshot, modifiers: readonly ResolvedModifier[], populationId: string,
): Population {
  const matches = [
    ...Object.values(config.populations).filter((pop) => pop.id === populationId),
    ...modifiers.flatMap((modifier) =>
      modifier.channel === 'TEMP_POPULATION' && modifier.population.id === populationId ? [modifier.population] : []),
  ];
  if (matches.length !== 1) throw configFault(`missing or ambiguous population: ${populationId}`);
  const [match] = matches;
  const position = requiredDef(config.positions, match.positionId, 'population position');
  if (!position.enabled || position.regionId !== snapshot.regionId ||
      !populationsAt(config, position.id, modifiers).some((pop) => pop === match)) {
    throw configFault(`population does not belong to the environment: ${populationId}`);
  }
  return match;
}
