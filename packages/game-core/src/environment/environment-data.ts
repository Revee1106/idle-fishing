import type { ConfigSnapshot, DeepReadonly, Dict, EventDef, Id, Ms, RegionEnvironment, RngState } from '@idle-fishing/contracts';
import { CoreFault, invalidArgument } from '../faults.ts';
import { assertValidWords, PRNG_ALGORITHM } from '../random/xoshiro.ts';
import { assertStreamKey, environmentStreamName, isContentId } from '../random/streams.ts';
import { configFault, durationInRealMs, isMs } from './world-time.ts';

export type EnvironmentEvent = DeepReadonly<Extract<EventDef, { category: 'ENVIRONMENT' }>>;
export type SavedRng = DeepReadonly<RngState>;
export type SavedRegion = DeepReadonly<RegionEnvironment>;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function own<T>(dict: Readonly<Record<Id, T>>, key: Id): T | undefined {
  return Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : undefined;
}

export function compareIds(a: Id, b: Id): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Environment dictionary key. RNG uses the separate formal environment stream key. */
export function environmentKey(configVersion: Id, regionId: Id): Id {
  if (!isContentId(configVersion) || !isContentId(regionId)) {
    throw invalidArgument('invalid environment dictionary key identity');
  }
  return JSON.stringify([configVersion, regionId]);
}

export function cloneEnvironmentRng(state: SavedRng, rootSeed: number): RngState {
  if (!Number.isInteger(rootSeed) || rootSeed < 0 || rootSeed > 0xffffffff) {
    throw invalidArgument('environment root seed must be a uint32');
  }
  if (!isRecord(state) || state.algorithm !== PRNG_ALGORITHM || !isRecord(state.streams)) {
    throw invalidArgument('invalid environment RNG state');
  }
  const streams: RngState['streams'] = {};
  for (const [name, words] of Object.entries(state.streams)) {
    assertStreamKey(name);
    assertValidWords(words, name);
    streams[name] = [words[0], words[1], words[2], words[3]];
  }
  return { algorithm: PRNG_ALGORITHM, streams };
}

export function regionRules(config: ConfigSnapshot, regionId: Id) {
  const region = own(config.regions, regionId);
  if (!region || region.id !== regionId) throw configFault(`missing region ${regionId}`);
  const profile = own(config.weather, region.weatherProfileId);
  if (!profile || profile.id !== region.weatherProfileId) throw configFault(`missing weather profile for ${regionId}`);
  const events = new Map<Id, EnvironmentEvent>();
  const seen = new Set<Id>();
  if (!Array.isArray(region.eventIds)) throw configFault(`missing event associations for ${regionId}`);
  for (const id of region.eventIds) {
    if (!isContentId(id) || seen.has(id)) throw configFault(`invalid event association for ${regionId}: ${id}`);
    seen.add(id);
    const event = own(config.events, id);
    if (!event || event.id !== id) throw configFault(`missing event ${id} for ${regionId}`);
    if (event.category !== 'ENVIRONMENT' || event.regionId !== regionId || !isContentId(event.stackGroup)) {
      throw configFault(`invalid environment event scope or stack group: ${id}`);
    }
    events.set(id, event);
  }
  const configVersion = config.version.configVersion;
  return {
    regionId, configVersion, profile, events,
    key: environmentKey(configVersion, regionId), stream: environmentStreamName(configVersion, regionId),
  };
}

/** Validate the region as of a cursor after its entire same-time group has been processed. */
export function readSavedRegion(
  environment: Readonly<Dict<SavedRegion>>, rules: ReturnType<typeof regionRules>, at: Ms,
): SavedRegion {
  if (!isRecord(environment)) throw invalidSavedState('invalid environment dictionary');
  const input = own(environment, rules.key);
  if (!isRecord(input) || input.regionId !== rules.regionId || input.configVersion !== rules.configVersion ||
      !isContentId(input.weatherId) || !own(rules.profile.durationGameMs, input.weatherId) ||
      !isMs(input.nextWeatherAt) || input.nextWeatherAt <= at ||
      !Array.isArray(input.active) || !isRecord(input.nextChecks)) {
    throw invalidSavedState(`invalid saved environment region: ${rules.key}`);
  }
  const maxWeatherDuration = durationInRealMs(rules.profile.durationGameMs[input.weatherId].max);
  if (input.nextWeatherAt - at > maxWeatherDuration) throw invalidSavedState('saved weather boundary exceeds its maximum duration');
  if (Object.keys(input.nextChecks).length !== rules.events.size) throw invalidSavedState('saved event check set differs from config');
  for (const [id, event] of rules.events) {
    const next = own(input.nextChecks, id);
    if (!isMs(next) || next <= at || next - at > durationInRealMs(event.checkEveryGameMs)) {
      throw invalidSavedState(`invalid next check for ${id}`);
    }
  }
  const groups = new Set<Id>();
  for (const entry of input.active) {
    const event = entry && rules.events.get(entry.eventId);
    if (!event || groups.has(event.stackGroup) || !isMs(entry.startAt) || entry.startAt > at ||
        !isMs(entry.endAt) || entry.endAt <= at ||
        entry.endAt - entry.startAt !== durationInRealMs(event.durationGameMs)) {
      throw invalidSavedState(`invalid active environment event: ${rules.key}`);
    }
    groups.add(event.stackGroup);
  }
  return input;
}

export function invalidSavedState(message: string): CoreFault {
  return new CoreFault('INVARIANT_VIOLATION', message);
}
