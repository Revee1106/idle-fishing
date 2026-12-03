import type { ConfigSnapshot, DeepReadonly, Dict, Id, Ms, RegionEnvironment, RngState } from '@idle-fishing/contracts';
import { CoreFault, invalidArgument } from '../faults.ts';
import { probabilityDraw } from '../math/draw.ts';
import { randomApi } from '../random/random-api.ts';
import { isContentId } from '../random/streams.ts';
import { compileEnvironmentCondition, environmentReferences } from './condition.ts';
import {
  cloneEnvironmentRng, compareIds, invalidSavedState, isRecord, own, regionRules, type SavedRng,
} from './environment-data.ts';
import { drawWeather, validateWeather } from './weather.ts';
import {
  configFault, durationInRealMs, futureAt, isMs, MAX_MS, phaseAtGameTime, phaseBoundary, validateDayPhases, worldTimeAt,
} from './world-time.ts';

export interface EnvironmentState {
  cursorMs: Ms;
  environment: Dict<RegionEnvironment>;
  rng: RngState;
}

export interface EnvironmentMetrics {
  dayPhaseBoundaries: number;
  weatherChanges: number;
  eventChecks: number;
  eventStarts: number;
  eventExpirations: number;
}

export interface EnvironmentAdvance {
  state: EnvironmentState;
  reachedTarget: boolean;
  processedNodes: number;
  nextBoundaryAt: Ms | null;
  metrics: EnvironmentMetrics;
}

function prepare(configs: readonly ConfigSnapshot[], from: Ms, to: Ms) {
  const versions = new Map<Id, ConfigSnapshot>();
  const regions = [];
  for (const config of configs) {
    const version = config?.version?.configVersion;
    if (!isContentId(version) || versions.has(version)) throw configFault('invalid or duplicate environment config version');
    if (!isRecord(config.regions) || !isRecord(config.weather) || !isRecord(config.events)) {
      throw configFault('missing environment configuration dictionaries');
    }
    const previous = versions.values().next().value as ConfigSnapshot | undefined;
    worldTimeAt(config.world, from);
    worldTimeAt(config.world, to);
    if (previous && (config.world.anchorRealMs !== previous.world.anchorRealMs ||
        config.world.anchorGameMs !== previous.world.anchorGameMs)) {
      throw configFault('world anchors must agree across environment versions');
    }
    validateDayPhases(config.world.dayPhases);
    versions.set(version, config);
    const references = environmentReferences(config);
    const profiles = new Set<ConfigSnapshot['weather'][Id]>();
    for (const regionId of Object.keys(config.regions)) {
      const rules = regionRules(config, regionId);
      if (!profiles.has(rules.profile)) {
        validateWeather(rules.profile);
        profiles.add(rules.profile);
      }
      const checks = Array.from(rules.events.values(), (event) => {
        if (!Number.isFinite(event.chance) || event.chance < 0 || event.chance > 1) {
          throw configFault(`invalid environment event probability: ${event.id}`);
        }
        return {
          event,
          period: durationInRealMs(event.checkEveryGameMs),
          duration: durationInRealMs(event.durationGameMs),
          eligible: compileEnvironmentCondition(event.eligibility, references),
        };
      });
      checks.sort((a, b) => compareIds(a.event.id, b.event.id));
      regions.push({ ...rules, version, checks });
    }
  }
  regions.sort((a, b) => compareIds(a.regionId, b.regionId) || compareIds(a.version, b.version));
  return { versions, regions };
}

type Rules = ReturnType<typeof prepare>['regions'][number];

function cloneRegion(input: DeepReadonly<RegionEnvironment>, rules: Rules, at: Ms): RegionEnvironment {
  if (!isRecord(input) || input.regionId !== rules.regionId || input.configVersion !== rules.version ||
      !isContentId(input.weatherId) || !own(rules.profile.durationGameMs, input.weatherId) ||
      !isMs(input.nextWeatherAt) || input.nextWeatherAt <= at ||
      !Array.isArray(input.active) || !isRecord(input.nextChecks)) {
    throw invalidSavedState(`invalid saved environment region: ${rules.key}`);
  }
  const maxWeatherDuration = durationInRealMs(rules.profile.durationGameMs[input.weatherId].max);
  if (input.nextWeatherAt - at > maxWeatherDuration) throw invalidSavedState('saved weather boundary exceeds its maximum duration');
  const nextChecks: Dict<Ms> = {};
  if (Object.keys(input.nextChecks).length !== rules.checks.length) throw invalidSavedState('saved event check set differs from config');
  for (const { event, period } of rules.checks) {
    const next = own(input.nextChecks, event.id);
    if (!isMs(next) || next <= at || next - at > period) throw invalidSavedState(`invalid next check for ${event.id}`);
    nextChecks[event.id] = next;
  }
  const groups = new Set<Id>();
  const active: RegionEnvironment['active'] = [];
  for (const entry of input.active) {
    const event = entry && rules.events.get(entry.eventId);
    if (!event || groups.has(event.stackGroup) || !isMs(entry.startAt) || entry.startAt > at ||
        !isMs(entry.endAt) || entry.endAt <= at ||
        entry.endAt - entry.startAt !== durationInRealMs(event.durationGameMs)) {
      throw invalidSavedState(`invalid active environment event: ${rules.key}`);
    }
    groups.add(event.stackGroup);
    active.push({ eventId: entry.eventId, startAt: entry.startAt, endAt: entry.endAt });
  }
  active.sort((a, b) => compareIds(a.eventId, b.eventId));
  return { regionId: rules.regionId, configVersion: rules.version, weatherId: input.weatherId,
    nextWeatherAt: input.nextWeatherAt, active, nextChecks };
}

/** Initialize every published region in the explicitly supplied effective versions. */
export function initializeEnvironment(
  configs: readonly ConfigSnapshot[], initialRng: SavedRng, rootSeed: number, at: Ms,
): EnvironmentState {
  if (!isMs(at)) throw invalidArgument('invalid environment initialization time');
  const { regions } = prepare(configs, at, at);
  let rng = cloneEnvironmentRng(initialRng, rootSeed);
  const environment: EnvironmentState['environment'] = {};
  for (const rules of regions) {
    const nextChecks = Object.fromEntries(rules.checks.map(({ event, period }) => [
      event.id, futureAt(at, period, 'initial environment event check'),
    ]));
    const weather = drawWeather(rules.profile, undefined, at, rules.stream, rng, rootSeed);
    rng = weather.rng;
    environment[rules.key] = {
      regionId: rules.regionId, configVersion: rules.version, weatherId: weather.weatherId,
      nextWeatherAt: weather.nextWeatherAt, active: [], nextChecks,
    };
  }
  return { cursorMs: at, environment, rng };
}

/** Advance the entire environment at each selected millisecond before yielding to the caller. */
export function advanceEnvironment(
  configs: readonly ConfigSnapshot[], input: DeepReadonly<EnvironmentState>,
  rootSeed: number, target: Ms, maxNodes: number,
): EnvironmentAdvance {
  if (!isMs(input?.cursorMs) || !isMs(target) || target < input.cursorMs) {
    throw invalidArgument('target must be a safe logical time at or after the environment cursor');
  }
  if (!isMs(maxNodes) || maxNodes === 0) throw invalidArgument('environment node budget must be a positive safe integer');
  let cursor = input.cursorMs;
  const { versions, regions } = prepare(configs, cursor, target);
  let rng = cloneEnvironmentRng(input.rng, rootSeed);
  if (!isRecord(input.environment)) throw invalidSavedState('invalid environment dictionary');
  for (const saved of Object.values(input.environment)) {
    if (!isRecord(saved) || !isContentId(saved.configVersion)) throw invalidSavedState('invalid saved environment version identity');
    if (!versions.has(saved.configVersion)) {
      throw new CoreFault('VERSION_UNSUPPORTED', `missing environment version: ${saved.configVersion}`);
    }
  }
  if (Object.keys(input.environment).length !== regions.length) throw invalidSavedState('saved environment region set differs from config');
  const environment: EnvironmentState['environment'] = {};
  for (const rules of regions) {
    const saved = own(input.environment, rules.key);
    if (!saved || !own(rng.streams, rules.stream)) throw invalidSavedState(`missing environment region or RNG stream: ${rules.key}`);
    environment[rules.key] = cloneRegion(saved, rules, cursor);
  }
  const metrics: EnvironmentMetrics = { dayPhaseBoundaries: 0, weatherChanges: 0, eventChecks: 0, eventStarts: 0, eventExpirations: 0 };
  const phases = Array.from(versions, ([version, { world }]) => ({ version, world, next: phaseBoundary(world, cursor),
    dayPhaseId: phaseAtGameTime(world.dayPhases, worldTimeAt(world, cursor)).id }));
  const phasesByVersion = new Map(phases.map((phase) => [phase.version, phase]));
  const checks = regions.flatMap((rules) => rules.checks.map((check) => ({ rules, ...check })));
  checks.sort((a, b) => compareIds(a.rules.regionId, b.rules.regionId) ||
    compareIds(a.event.id, b.event.id) || compareIds(a.rules.version, b.rules.version));

  function nextBoundary(): Ms | null {
    let min = Infinity;
    for (const phase of phases) if (phase.next <= MAX_MS) min = Math.min(min, Number(phase.next));
    for (const region of Object.values(environment)) {
      min = Math.min(min, region.nextWeatherAt);
      for (const { endAt } of region.active) min = Math.min(min, endAt);
      for (const next of Object.values(region.nextChecks)) min = Math.min(min, next);
    }
    return min === Infinity ? null : min;
  }

  let processedNodes = 0;
  let next = nextBoundary();
  while (cursor < target && processedNodes < maxNodes) {
    if (next === null || next > target) {
      cursor = target;
      break;
    }
    if (next <= cursor) throw invalidSavedState('environment boundary cannot advance the cursor');
    const at = next;
    const occupied = new Map<Id, Set<Id>>();
    for (const rules of regions) {
      const region = environment[rules.key];
      const groups = new Set<Id>();
      region.active = region.active.filter(({ endAt, eventId }) => {
        if (endAt === at) {
          metrics.eventExpirations++;
          processedNodes++;
          return false;
        }
        groups.add(rules.events.get(eventId)!.stackGroup);
        return true;
      });
      occupied.set(rules.key, groups);
    }
    for (const rules of regions) {
      const region = environment[rules.key];
      if (region.nextWeatherAt !== at) continue;
      const weather = drawWeather(rules.profile, region.weatherId, at, rules.stream, rng, rootSeed);
      rng = weather.rng;
      region.weatherId = weather.weatherId;
      region.nextWeatherAt = weather.nextWeatherAt;
      metrics.weatherChanges++;
      processedNodes++;
    }
    // Resolve the day at this millisecond before eligibility reads. The public
    // projection is derived from the resulting candidate after all checks.
    for (const phase of phases) {
      if (phase.next !== BigInt(at)) continue;
      phase.dayPhaseId = phaseAtGameTime(phase.world.dayPhases, worldTimeAt(phase.world, at)).id;
      phase.next = phaseBoundary(phase.world, at);
      metrics.dayPhaseBoundaries++;
      processedNodes++;
    }
    for (const { rules, event, period, duration, eligible } of checks) {
      const region = environment[rules.key];
      if (region.nextChecks[event.id] !== at) continue;
      region.nextChecks[event.id] = futureAt(at, period, 'next environment event check');
      metrics.eventChecks++;
      processedNodes++;
      const groups = occupied.get(rules.key)!;
      if (groups.has(event.stackGroup) || !eligible({
        regionId: rules.regionId, weatherId: region.weatherId, dayPhaseId: phasesByVersion.get(rules.version)!.dayPhaseId,
      })) continue;
      const draw = randomApi.next(rng, rootSeed, rules.stream);
      rng = draw.state;
      if (!probabilityDraw(event.chance, draw.u)) continue;
      region.active.push({ eventId: event.id, startAt: at, endAt: futureAt(at, duration, 'environment event expiry') });
      groups.add(event.stackGroup);
      metrics.eventStarts++;
    }
    cursor = at;
    next = nextBoundary();
  }
  for (const region of Object.values(environment)) region.active.sort((a, b) => compareIds(a.eventId, b.eventId));
  return { state: { cursorMs: cursor, environment, rng }, reachedTarget: cursor === target,
    processedNodes, nextBoundaryAt: next, metrics };
}
