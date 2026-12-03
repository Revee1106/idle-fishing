import type { ConfigSnapshot, DeepReadonly, EventDef, Id, RegionEnvironment, RngState } from '@idle-fishing/contracts';
import { CoreFault, invalidArgument } from '../faults.ts';
import { assertValidWords, PRNG_ALGORITHM } from '../random/xoshiro.ts';
import { assertStreamKey, environmentStreamName, isContentId } from '../random/streams.ts';
import { configFault } from './world-time.ts';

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
    if (event.category !== 'ENVIRONMENT') continue;
    if (event.regionId !== regionId || !isContentId(event.stackGroup)) {
      throw configFault(`invalid environment event scope or stack group: ${id}`);
    }
    events.set(id, event);
  }
  const version = config.version.configVersion;
  return { regionId, profile, events, key: environmentKey(version, regionId), stream: environmentStreamName(version, regionId) };
}

export function invalidSavedState(message: string): CoreFault {
  return new CoreFault('INVARIANT_VIOLATION', message);
}
