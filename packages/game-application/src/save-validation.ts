import type { ConfigSnapshot, ConfigUsage, GameState, OfflineAccumulator, Result, Version, VersionResolver } from '@idle-fishing/contracts';
import { advanceEnvironment } from '@idle-fishing/game-core/environment';
import { businessDay, validateAssets, validateFishing, worldConfigs } from '@idle-fishing/game-core/engine';
import { coreModels, nextLevelXp, tankSpaceForFish } from '@idle-fishing/game-core/models';
import { isNat } from '@idle-fishing/game-core/math';
import { CoreFault } from '@idle-fishing/game-core/faults';
import { canonicalStringify } from '@idle-fishing/game-config';
import { fail } from './ports.ts';
import { archiveProtected } from './save-retention.ts';
import { check, checkSchemaOne, checkVersion, record } from './save-schema.ts';

const MAX_OFFLINE_MS = 86_400_000;
const own = <T>(dict: Readonly<Record<string, T>>, key: string): T | undefined =>
  Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : undefined;

export function saveVersion(raw: unknown): Version {
  check(record(raw), 'state');
  const { version } = raw;
  checkVersion(version);
  return version;
}

function validateAccumulator(state: GameState, acc: OfflineAccumulator, keepReferences: boolean): void {
  check(BigInt(acc.newFishAutoSaleGold) <= BigInt(acc.goldIn), 'acc.newFishAutoSaleGold');
  if (keepReferences) {
    check(acc.highlightArchiveIds.every(id => own(state.archives, id)), 'acc.highlightArchiveIds');
  }
  check(acc.discoveryIds.every(id => state.discoveries.includes(id)), 'acc.discoveryIds');
  check(acc.achievementIds.every(id => state.achievements.includes(id)), 'acc.achievementIds');
}

function checkDefinitions(state: GameState, config: ConfigSnapshot, get: (version: Version) => ConfigSnapshot): void {
  const selection = (value: GameState['fishing']['selection'], rules: ConfigSnapshot): boolean =>
    own(rules.positions, value.positionId)?.regionId === value.regionId && !!own(rules.regions, value.regionId) &&
    !!own(rules.rods, value.rodId) && !!own(rules.lines, value.lineId) && !!own(rules.baits, value.baitId);
  const current = state.fishing.selection;
  check(selection(current, config) && state.ownedRods.includes(current.rodId) &&
    state.ownedLines.includes(current.lineId) && state.unlockedRegions.includes(current.regionId), 'fishing.selection');
  check(!!own(config.baits, state.fishing.preferredBaitId), 'fishing.preferredBaitId');
  for (const [region, last] of Object.entries(state.fishing.lastSelectionByRegion)) {
    check(region === last.regionId && selection(last, config), 'fishing.lastSelectionByRegion');
  }
  check(state.unlockedRegions.every(id => own(config.regions, id)), 'unlockedRegions');
  check(state.discoveredPositions.every(id => own(config.positions, id)), 'discoveredPositions');
  check(state.discoveries.every(id => own(config.discoveries, id) && own(state.discoveryLog, id)), 'discoveries');
  check(state.achievements.every(id => own(config.achievements, id)), 'achievements');
  check(state.cosmetics.every(id => own(config.cosmetics, id)), 'cosmetics');

  const planned = (fish: NonNullable<NonNullable<GameState['fishing']['attempt']>['fish']>, rules: ConfigSnapshot) => {
    const species = own(rules.species, fish.speciesId);
    const band = species?.bands.find(definition => definition.grade === fish.grade);
    check(band && fish.weightG >= band.minG && fish.weightG <= band.maxG &&
      species?.colors.some(color => color.id === fish.colorId) &&
      own(rules.populations, fish.populationId)?.speciesId === fish.speciesId, 'plannedFish');
  };
  for (const phase of [state.fishing.attempt, state.fishing.prepare]) {
    if (!phase) continue;
    const locked = get(phase.cast.version);
    check(selection(phase.cast.selection, locked) && phase.cast.startedAt <= state.cursorMs &&
      BigInt(phase.cast.level) >= 1n && BigInt(phase.work.done) <= BigInt(phase.work.required), 'fishing.cast/work');
  }
  const attempt = state.fishing.attempt;
  if (attempt?.fish) {
    planned(attempt.fish, get(attempt.cast.version));
    check(attempt.fish.biteAt >= attempt.cast.startedAt && attempt.fish.biteAt <= state.cursorMs, 'attempt.fish.biteAt');
  }
  if (attempt?.fight) {
    const { baseWork, extraWork, totalWork } = attempt.fight;
    check(BigInt(baseWork) + BigInt(extraWork) === BigInt(totalWork), 'attempt.fight.totalWork');
  }
  for (const archive of Object.values(state.archives)) {
    const locked = get(archive.cast.version);
    check(selection(archive.cast.selection, locked) && archive.cast.startedAt <= archive.fish.biteAt, 'archive.cast');
    planned(archive.fish, locked);
    check(own(config.species, archive.fish.speciesId)?.colors.some(color => color.id === archive.fish.colorId), 'archive.compatibility');
  }
  const firstCatches = new Map(Object.values(state.archives).map(entry => [entry.fish.id, entry.catchAt]));
  for (const stats of [...Object.values(state.stats.bySpecies), ...Object.values(state.stats.byRegionSpecies)]) {
    check(firstCatches.get(stats.firstFishId) === stats.firstAt &&
      BigInt(stats.count) > 0n && stats.minG <= stats.maxG, 'stats.firstFishId');
  }
}

function checkTanks(state: GameState, config: ConfigSnapshot): void {
  const slots = own(config.slots, state.slotTierId);
  check(slots, 'slotTierId');
  const usedSlots = new Set<number>();
  const usedSpace = new Map<string, bigint>();
  for (const [id, tank] of Object.entries(state.tanks)) {
    check(id === tank.id && own(config.tanks, tank.typeId) && tank.slot <= slots.capacity && !usedSlots.has(tank.slot), 'tanks');
    usedSlots.add(tank.slot);
  }
  for (const fish of Object.values(state.fish)) {
    const archive = own(state.archives, fish.archiveId);
    check(archive && canonicalStringify(archive.flags) === canonicalStringify(fish.flags), 'fish.flags');
    if (fish.owner.kind !== 'TANK') continue;
    const tankId = fish.owner.tankId;
    const tank = own(state.tanks, tankId);
    const type = tank && own(config.tanks, tank.typeId);
    const species = own(config.species, fish.speciesId);
    check(type && species && species.waterType === type.waterType && fish.weightG <= type.maxWeightG &&
      (species.waterType !== 'SPECIAL' || species.compatibilityTags.some(tag => type.allowedTags.includes(tag))), 'fish.tank');
    const space = (usedSpace.get(tankId) ?? 0n) + tankSpaceForFish(config, fish);
    check(space <= BigInt(type.spaceUnits), 'tank.space');
    usedSpace.set(tankId, space);
  }
}

function checkTimeline(state: GameState, get: (version: Version) => ConfigSnapshot): void {
  const { clock, cursorMs, offline, lastClientCommandSeq, lastCommandReceipt, ads } = state;
  check(clock.lastWallMs <= clock.highWaterMs && cursorMs <= clock.highWaterMs, 'clock');
  check(ads.quotaDay === businessDay(cursorMs), 'ads.quotaDay');
  check(state.nextObjectSeq !== '0', 'nextObjectSeq');
  const sessionPrefix = `${state.saveEpoch}:offline:`;
  const sessionSeq = (id: string): string => {
    const seq = id.slice(sessionPrefix.length);
    check(id.startsWith(sessionPrefix) && isNat(seq) && seq !== '0' &&
      BigInt(seq) < BigInt(state.nextObjectSeq), 'offline.sessionId');
    return seq;
  };
  check(lastCommandReceipt === undefined
    ? lastClientCommandSeq === '0'
    : lastCommandReceipt.seq !== '0' && lastCommandReceipt.seq === lastClientCommandSeq &&
      (!lastCommandReceipt.reply.ok || BigInt(lastCommandReceipt.reply.data.revision) <= BigInt(state.stateRevision)),
  'lastCommandReceipt');
  if (offline) {
    sessionSeq(offline.id);
    const { startedAt, allowanceMs, deadline, settledUntil, target, extensionMs, acc } = offline;
    check(allowanceMs <= MAX_OFFLINE_MS && deadline - startedAt === allowanceMs && extensionMs <= allowanceMs &&
      startedAt <= settledUntil && settledUntil <= cursorMs && settledUntil <= deadline &&
      (target === undefined ? settledUntil === startedAt : target >= settledUntil && target <= deadline) &&
      BigInt(acc.fishingMs) + BigInt(acc.pausedMs) === BigInt(settledUntil - startedAt) &&
      acc.lostMs === Math.max(0, cursorMs - deadline), 'offline.timeline');
    validateAccumulator(state, acc, true);
  }
  const sessions = new Set<string>();
  for (const [id, report] of Object.entries(state.reports)) {
    check(id === `${state.saveEpoch}:report:${sessionSeq(report.sessionId)}`, 'offline.reportId');
    check(report.id === id && !sessions.has(report.sessionId) && report.sessionId !== offline?.id &&
      report.startedAt <= report.endedAt && report.endedAt <= cursorMs && report.deadline >= report.startedAt &&
      report.deadline - report.startedAt <= MAX_OFFLINE_MS && report.claimExpiresAt >= report.endedAt &&
      BigInt(report.adEligibleGold) <= BigInt(report.acc.newFishAutoSaleGold) &&
      (!report.adClaimed || report.adRewardGold !== '0'), 'report');
    const config = get({ ...state.version, configVersion: report.configVersion });
    const locked = coreModels.offlineGold(report.acc, config);
    check(locked.eligible === report.adEligibleGold && locked.reward === report.adRewardGold &&
      report.claimExpiresAt - report.endedAt === config.ads.goldClaimWindowMs, 'report.lockedReward');
    validateAccumulator(state, report.acc, !report.adClaimed && cursorMs < report.claimExpiresAt);
    sessions.add(report.sessionId);
  }
  check(BigInt(ads.nextSeq) > BigInt(ads.lastTerminalSeq) &&
    ads.nextOfflineExtensionMs <= MAX_OFFLINE_MS, 'ads.watermark');
  const request = ads.request;
  if (request) {
    const terminal = ['REWARDED', 'FAILED', 'CANCELLED'].includes(request.status);
    check(BigInt(request.seq) + 1n === BigInt(ads.nextSeq) &&
      (terminal ? request.seq === ads.lastTerminalSeq : BigInt(request.seq) === BigInt(ads.lastTerminalSeq) + 1n) &&
      request.createdAt <= cursorMs && request.createdAt <= request.expiresAt &&
      (request.completedAt === undefined || request.completedAt >= request.createdAt && request.completedAt <= request.expiresAt) &&
      (request.status !== 'COMPLETED' || request.completedAt !== undefined) &&
      (terminal || request.target.kind !== 'GOLD' || !!own(state.reports, request.target.reportId)), 'ads.request');
    if (!terminal) get({ ...state.version, configVersion: request.configVersion });
  } else {
    check(BigInt(ads.nextSeq) === BigInt(ads.lastTerminalSeq) + 1n, 'ads.watermark');
  }
}

/** Validates the current structure before resolving its rules or inspecting state relationships. */
export function validateSaveState(raw: unknown, versions: VersionResolver, usage: ConfigUsage = 'RELEASE'): Result<GameState> {
  try {
    const version = saveVersion(raw);
    if (version.schemaVersion !== 1) return fail('VERSION_UNSUPPORTED', `schemaVersion=${version.schemaVersion}`);
    checkSchemaOne(raw);
    const get = (key: Version): ConfigSnapshot => {
      const config = versions.get(key);
      if (!config || (usage === 'RELEASE' && config.experiment) ||
          config.version.configVersion !== key.configVersion || config.version.engineVersion !== key.engineVersion ||
          config.version.schemaVersion !== key.schemaVersion) {
        throw new CoreFault('VERSION_UNSUPPORTED', key.configVersion);
      }
      return config;
    };
    const config = get(version);
    get(raw.fishing.attempt?.cast.version ?? raw.fishing.prepare?.cast.version ?? version);
    for (const archive of Object.values(raw.archives)) get(archive.cast.version);
    validateAssets(raw, config, config, versions);
    validateFishing(raw);
    const environmental = worldConfigs(raw, versions);
    for (const cfg of environmental) get(cfg.version);
    advanceEnvironment(environmental, raw, raw.rootSeed, raw.cursorMs, 1);
    const xpRules = raw.fishing.prepare ? get(raw.fishing.prepare.cast.version) : config;
    check(BigInt(raw.xpInLevel) < BigInt(nextLevelXp(raw.level, xpRules)), 'xpInLevel');
    checkDefinitions(raw, config, get);
    checkTanks(raw, config);
    checkTimeline(raw, get);
    return { ok: true, data: raw };
  } catch (error) {
    const code = error instanceof CoreFault && error.code === 'VERSION_UNSUPPORTED' ? 'VERSION_UNSUPPORTED' : 'SAVE_CORRUPT';
    return fail(code, error instanceof Error ? error.message : 'invalid save state');
  }
}

/** Checks persisted facts observable at two adjacent confirmed commits. */
export function validateSaveTransition(before: GameState, after: GameState): void {
  check(before.saveEpoch === after.saveEpoch && before.playerId === after.playerId && before.rootSeed === after.rootSeed, 'identity');
  const watermarks = (state: GameState) => [
    state.stateRevision, state.level, state.totalXp, state.totalPointsGranted, state.paidResets, state.nextObjectSeq,
    state.fishing.lastTerminalAttemptSeq, state.fishing.nextAttemptSeq, state.ads.lastTerminalSeq, state.ads.nextSeq,
    state.lastClientCommandSeq,
  ];
  const old = watermarks(before);
  check(watermarks(after).every((value, index) => BigInt(value) >= BigInt(old[index])), 'business watermarks');
  const change = (key: keyof GameState['stats']['counts']) => BigInt(after.stats.counts[key]) - BigInt(before.stats.counts[key]);
  for (const key of Object.keys(before.stats.counts) as (keyof GameState['stats']['counts'])[]) {
    check(change(key) >= 0n, `stats.counts.${key}`);
  }
  check(BigInt(after.gold) - BigInt(before.gold) === change('goldIn') - change('goldOut'), 'gold transaction balance');
  check(BigInt(after.lastClientCommandSeq) <= BigInt(before.lastClientCommandSeq) + 1n, 'command sequence continuity');
  check(Object.keys(before.rng.streams).every(key => own(after.rng.streams, key)), 'rng stream continuity');
  check(before.cursorMs <= after.cursorMs && before.clock.highWaterMs <= after.clock.highWaterMs &&
    before.clock.lastWallMs <= after.clock.lastWallMs && BigInt(before.ads.quotaDay) <= BigInt(after.ads.quotaDay), 'clock watermarks');
  for (const field of ['claims', 'achievements', 'discoveries', 'ownedRods', 'ownedLines', 'ownedReusableBaits', 'unlockedRegions', 'discoveredPositions', 'cosmetics'] as const) {
    const next = new Set(after[field]);
    check(before[field].every(id => next.has(id)), field);
  }
  if (before.lastClientCommandSeq === after.lastClientCommandSeq && before.lastCommandReceipt) {
    check(canonicalStringify(before.lastCommandReceipt) === canonicalStringify(after.lastCommandReceipt), 'command replay');
  }
  const a = before.offline;
  const b = after.offline;
  if (a && b) {
    check(a.id === b.id && a.startedAt === b.startedAt && a.allowanceMs === b.allowanceMs &&
      a.deadline === b.deadline && a.extensionMs === b.extensionMs &&
      a.settledUntil <= b.settledUntil && (a.target === undefined || a.target === b.target), 'offline lock');
  }
  if (before.fishing.attempt && before.fishing.attempt.id === after.fishing.attempt?.id) {
    check(canonicalStringify(before.fishing.attempt.cast) === canonicalStringify(after.fishing.attempt.cast), 'locked cast');
    const oldAttempt = before.fishing.attempt;
    const newAttempt = after.fishing.attempt;
    if (oldAttempt.fish) {
      check(canonicalStringify(oldAttempt.fish) === canonicalStringify(newAttempt.fish), 'locked fish');
    }
    if (oldAttempt.fight) {
      check(newAttempt.fight && oldAttempt.fight.cursor <= newAttempt.fight.cursor &&
        canonicalStringify({ ...oldAttempt.fight, cursor: 0 }) ===
        canonicalStringify({ ...newAttempt.fight, cursor: 0 }), 'locked fight plan');
    }
  }
  checkArchiveTransition(before, after);
}

/**
 * Permanent capture history is append-only and already-confirmed archives are
 * immutable. A candidate may only drop an archive that the resulting state no
 * longer references and that carries no permanent fact (D02/FR-002).
 */
function checkArchiveTransition(before: GameState, after: GameState): void {
  for (const [id, archive] of Object.entries(before.archives)) {
    const next = own(after.archives, id);
    if (next === undefined) {
      check(!archiveProtected(after, archive), `archive.${id}.retention`);
    } else {
      check(canonicalStringify(archive) === canonicalStringify(next), `archive.${id}.immutable`);
    }
  }
  for (const [id, archive] of Object.entries(after.archives)) {
    if (own(before.archives, id) !== undefined) continue;
    check(archive.importantEventIds !== undefined && archive.acquiredSpecialRodIds !== undefined,
      `archive.${id}.associations`);
  }
  check(after.recordHistory.length >= before.recordHistory.length, 'recordHistory.length');
  before.recordHistory.forEach((entry, index) => {
    check(canonicalStringify(entry) === canonicalStringify(after.recordHistory[index]), `recordHistory[${index}]`);
  });
  for (const [id, entry] of Object.entries(before.discoveryLog)) {
    check(canonicalStringify(entry) === canonicalStringify(own(after.discoveryLog, id)), `discoveryLog.${id}`);
  }
  for (const key of Object.keys(before.records)) {
    check(own(after.records, key) !== undefined, `records.${key}`);
  }
  for (const [key, stats] of Object.entries(before.stats.bySpecies)) {
    const next = own(after.stats.bySpecies, key);
    check(next !== undefined && next.firstFishId === stats.firstFishId && next.firstAt === stats.firstAt,
      `stats.bySpecies.${key}.first`);
  }
  for (const [key, stats] of Object.entries(before.stats.byRegionSpecies)) {
    const next = own(after.stats.byRegionSpecies, key);
    check(next !== undefined && next.firstFishId === stats.firstFishId && next.firstAt === stats.firstAt,
      `stats.byRegionSpecies.${key}.first`);
  }
}
