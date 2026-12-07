import type { ConfigSnapshot, ConfigUsage, GameState, GoldEntry, OfflineAccumulator, Result, Version, VersionResolver } from '@idle-fishing/contracts';
import { advanceEnvironment } from '@idle-fishing/game-core/environment';
import { businessDay, validateAssets, validateFishing, worldConfigs } from '@idle-fishing/game-core/engine';
import { coreModels, nextLevelXp, tankSpaceForFish } from '@idle-fishing/game-core/models';
import { isNat } from '@idle-fishing/game-core/math';
import { CoreFault } from '@idle-fishing/game-core/faults';
import { canonicalStringify } from '@idle-fishing/game-config';
import { fail } from './ports.ts';
import { archiveProtected, archiveReferences } from './save-retention.ts';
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
      request.id === `${state.saveEpoch}:ad:${request.seq}` &&
      request.createdAt <= cursorMs && request.createdAt <= request.expiresAt &&
      (request.completedAt === undefined || request.completedAt >= request.createdAt && request.completedAt <= request.expiresAt) &&
      ((request.status !== 'COMPLETED' && request.status !== 'REWARDED') || request.completedAt !== undefined) &&
      (request.status !== 'FAILED' || request.failureCode !== undefined) &&
      (terminal || request.target.kind !== 'GOLD' || !!own(state.reports, request.target.reportId)), 'ads.request');
    if (!terminal) get({ ...state.version, configVersion: request.configVersion });
  } else {
    check(BigInt(ads.nextSeq) === BigInt(ads.lastTerminalSeq) + 1n, 'ads.watermark');
  }
}

/** Validates the current structure before resolving its rules or inspecting state relationships. */
export interface SaveValidationOptions {
  /** Structural mode used only to recognize a known legacy ledger defect; formal candidates stay strict. */
  readonly ledgerTail?: boolean;
}

function configResolver(versions: VersionResolver, usage: ConfigUsage): (key: Version) => ConfigSnapshot {
  return (key: Version): ConfigSnapshot => {
    const config = versions.get(key);
    if (!config || (usage === 'RELEASE' && config.experiment) ||
        config.version.configVersion !== key.configVersion || config.version.engineVersion !== key.engineVersion ||
        config.version.schemaVersion !== key.schemaVersion) {
      throw new CoreFault('VERSION_UNSUPPORTED', key.configVersion);
    }
    return config;
  };
}

export function validateSaveState(
  raw: unknown, versions: VersionResolver, usage: ConfigUsage = 'RELEASE', options: SaveValidationOptions = {},
): Result<GameState> {
  try {
    const version = saveVersion(raw);
    if (version.schemaVersion !== 1) return fail('VERSION_UNSUPPORTED', `schemaVersion=${version.schemaVersion}`);
    checkSchemaOne(raw);
    const get = configResolver(versions, usage);
    const config = get(version);
    get(raw.fishing.attempt?.cast.version ?? raw.fishing.prepare?.cast.version ?? version);
    for (const archive of Object.values(raw.archives)) get(archive.cast.version);
    validateAssets(raw, config, config, versions, { ledgerTail: options.ledgerTail });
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

/**
 * Formal identity for every object created from the shared `nextObjectSeq`
 * water line (BE-009-R6). Gold entries, tanks and offline sessions form one
 * allocation sequence: each real object owns exactly one positive sequence
 * below the current water line. A report references the sequence of the
 * session it was derived from and is not a second allocation. Trimmed history
 * may leave gaps; a gap never authorizes a reused sequence.
 */
export function validateObjectIdentity(state: GameState): void {
  const next = BigInt(state.nextObjectSeq);
  check(next > 0n, 'nextObjectSeq');
  const owners = new Map<string, string>();
  const claim = (seq: bigint, owner: string, path: string): void => {
    check(!owners.has(seq.toString()), `${path}.conflict`);
    owners.set(seq.toString(), owner);
  };
  for (const entry of state.ledger) {
    const seq = allocationSequenceOf(entry.id, `${state.saveEpoch}:gold:`);
    check(seq !== null && seq < next, 'ledger.identity');
    claim(seq!, 'gold', 'ledger.identity');
  }
  for (const [id, tank] of Object.entries(state.tanks)) {
    check(tank.id === id, 'tanks.identity');
    const seq = allocationSequenceOf(id, `${state.saveEpoch}:tank:`);
    check(seq !== null && seq < next, 'tanks.identity');
    claim(seq!, 'tank', 'tanks.identity');
  }
  const sessions = state.offline === undefined ? [] : [state.offline.id];
  for (const report of Object.values(state.reports)) sessions.push(report.sessionId);
  for (const id of sessions) {
    const seq = allocationSequenceOf(id, `${state.saveEpoch}:offline:`);
    check(seq !== null && seq < next, 'offline.identity');
    claim(seq!, 'offline', 'offline.identity');
  }
}

/** Structural/domain validation plus the formal object identity rules. */
export function validateSaveStateWithIdentity(
  raw: unknown, versions: VersionResolver, usage: ConfigUsage = 'RELEASE', options: SaveValidationOptions = {},
): Result<GameState> {
  const state = validateSaveState(raw, versions, usage, options);
  if (!state.ok) return state;
  try {
    validateObjectIdentity(state.data);
  } catch (error) {
    return fail('SAVE_CORRUPT', error instanceof Error ? error.message : 'invalid object identity');
  }
  return state;
}

/** Known historical ledger defect recognized by the BE-009-D04 compatibility boundary. */
export interface LegacyLedgerAdjustment {
  readonly mode: 'REORDER' | 'CLEAR_PREFIX';
  readonly originalEntries: number;
  readonly retainedEntries: number;
  readonly removedEntries: number;
}

export type CompatValidation =
  | { ok: true; data: GameState; legacy?: LegacyLedgerAdjustment }
  | { ok: false };

const MAX_SEQUENCE_SCAN = 1_000_000n;

function goldSequenceOf(id: string, prefix: string): bigint | null {
  if (typeof id !== 'string' || !id.startsWith(prefix)) return null;
  const value = id.slice(prefix.length);
  return /^[1-9][0-9]*$/.test(value) ? BigInt(value) : null;
}

function allocationSequenceOf(id: string, prefix: string): bigint | null {
  if (typeof id !== 'string' || !id.startsWith(prefix)) return null;
  const value = id.slice(prefix.length);
  return /^[1-9][0-9]*$/.test(value) ? BigInt(value) : null;
}

function r1EntryCompare(a: GoldEntry, b: GoldEntry): number {
  return a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

function sameAtGroupReorder(stored: readonly GoldEntry[], numeric: readonly GoldEntry[]): boolean {
  const groups = new Map<number, { stored: string[]; numeric: string[] }>();
  const add = (entry: GoldEntry, key: 'stored' | 'numeric'): void => {
    const group = groups.get(entry.at) ?? { stored: [], numeric: [] };
    group[key].push(entry.id);
    groups.set(entry.at, group);
  };
  stored.forEach(entry => add(entry, 'stored'));
  numeric.forEach(entry => add(entry, 'numeric'));
  return [...groups.values()].some(group =>
    group.stored.length >= 2 && canonicalStringify(group.stored) !== canonicalStringify(group.numeric));
}

function prefixContinuous(entries: readonly GoldEntry[]): boolean {
  for (let index = 1; index < entries.length; index += 1) {
    const previous = entries[index - 1];
    const entry = entries[index];
    if (BigInt(previous.balanceAfter) + BigInt(entry.delta) !== BigInt(entry.balanceAfter)) return false;
  }
  return true;
}

/**
 * BE-009-D04: recognizes a save produced by the R1 same-millisecond ledger trim
 * (timestamp, then lexicographic entry id). The physical envelope, epoch,
 * revision, history and transaction binding are verified by the caller before
 * this analysis; only the retained ledger detail is adjusted.
 *
 * Recognition is limited to the observable R1 signature: the stored order is
 * exactly the R1 `(at, id)` order; the creation order has monotonic timestamps;
 * the retained prefix is internally balance-continuous; and for a destructive
 * cleanup the ledger is at the configured limit, the latest same-millisecond
 * group has at least two retained entries, the unaccounted sequence tail is
 * gold (non-gold allocations visible, no report trimming possible) and applying
 * the R1 comparator to the reconstructed set selects exactly the retained set.
 * Every visible anomaly must also be attributable at its own creation position:
 * an interior gap only explains the break between its neighbours, while a
 * retained detail that does not close at the current balance needs missing gold
 * identifiers created *after* the last retained one. The strict rules stay
 * authoritative for every newly produced candidate.
 */
export function validateSaveStateCompat(
  raw: unknown, versions: VersionResolver, usage: ConfigUsage = 'RELEASE',
): CompatValidation {
  const strict = validateSaveStateWithIdentity(raw, versions, usage);
  if (strict.ok) return { ok: true, data: strict.data };
  if (strict.error.code !== 'SAVE_CORRUPT') return { ok: false };
  const structure = validateSaveState(raw, versions, usage, { ledgerTail: false });
  if (!structure.ok) return { ok: false };
  const state = structure.data as GameState;
  // Compatibility only rewrites the recognized ledger defect; object identity,
  // the water line and the shared sequence are never relaxed (BE-009-R6).
  try {
    validateObjectIdentity(state);
  } catch {
    return { ok: false };
  }
  let limit: number;
  let maxReports: number;
  try {
    const config = configResolver(versions, usage)(saveVersion(state));
    limit = config.inventory.maxLedgerEntries;
    maxReports = config.inventory.maxClosedReports;
  } catch {
    return { ok: false };
  }
  if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(maxReports) || maxReports < 1) {
    return { ok: false };
  }
  const ledger = state.ledger;
  if (ledger.length === 0 || ledger.length > limit) return { ok: false };
  const prefix = `${state.saveEpoch}:gold:`;
  const sequences = ledger.map(entry => goldSequenceOf(entry.id, prefix));
  if (sequences.some(value => value === null)) return { ok: false };
  // The R1 writer persisted its `(at, id string)` sort order in place.
  if (canonicalStringify([...ledger].sort(r1EntryCompare)) !== canonicalStringify(ledger)) return { ok: false };
  const ordered = ledger
    .map((entry, index) => ({ entry, seq: sequences[index]! }))
    .sort((a, b) => (a.seq < b.seq ? -1 : a.seq > b.seq ? 1 : 0));
  // Creation order is the sequence order, and the R1 cursor is monotonic: a
  // pair whose timestamps run backwards has no known historical explanation.
  for (let index = 1; index < ordered.length; index += 1) {
    if (ordered[index].entry.at < ordered[index - 1].entry.at) return { ok: false };
  }
  let start = ordered.length;
  if (BigInt(ordered[ordered.length - 1].entry.balanceAfter) === BigInt(state.gold)) {
    start = ordered.length - 1;
    while (start > 0) {
      const previous = ordered[start - 1].entry;
      const entry = ordered[start].entry;
      if (BigInt(previous.balanceAfter) + BigInt(entry.delta) === BigInt(entry.balanceAfter)) start -= 1;
      else break;
    }
  }
  if (!prefixContinuous(ordered.slice(0, start).map(item => item.entry))) return { ok: false };
  if (start === 0) {
    const numeric = ordered.map(item => item.entry);
    if (canonicalStringify(numeric) === canonicalStringify(ledger)) return { ok: false };
    if (!sameAtGroupReorder(ledger, numeric)) return { ok: false };
    return finishLegacyLedger(state, numeric, {
      mode: 'REORDER', originalEntries: ledger.length, retainedEntries: ledger.length, removedEntries: 0,
    }, versions, usage);
  }
  if (ledger.length !== limit) return { ok: false };
  const maxAt = Math.max(...ledger.map(entry => entry.at));
  const latestGroup = ledger.filter(entry => entry.at === maxAt);
  if (latestGroup.length < 2) return { ok: false };
  // A trimmed report would hide a non-gold sequence allocation and make the
  // unaccounted tail ambiguous; stay conservative.
  if (Object.keys(state.reports).length >= maxReports) return { ok: false };
  const retainedSeqs = new Set(sequences as bigint[]);
  const nonGold = new Set<bigint>();
  const account = (id: string, kind: 'tank' | 'offline'): boolean => {
    const kindPrefix = `${state.saveEpoch}:${kind}:`;
    const seq = allocationSequenceOf(id, kindPrefix);
    if (seq !== null) {
      nonGold.add(seq);
      return true;
    }
    return !id.startsWith(kindPrefix);
  };
  for (const tankId of Object.keys(state.tanks)) if (!account(tankId, 'tank')) return { ok: false };
  if (state.offline !== undefined && !account(state.offline.id, 'offline')) return { ok: false };
  for (const report of Object.values(state.reports)) if (!account(report.sessionId, 'offline')) return { ok: false };
  let groupMin: bigint | null = null;
  for (const entry of latestGroup) {
    const seq = goldSequenceOf(entry.id, prefix)!;
    groupMin = groupMin === null || seq < groupMin ? seq : groupMin;
  }
  if (groupMin === null) return { ok: false };
  const next = BigInt(state.nextObjectSeq);
  if (next <= groupMin || next - groupMin > MAX_SEQUENCE_SCAN) return { ok: false };
  const missing: bigint[] = [];
  for (let seq = groupMin; seq < next; seq += 1n) {
    if (!retainedSeqs.has(seq) && !nonGold.has(seq)) missing.push(seq);
  }
  if (missing.length === 0) return { ok: false };
  const reconstructed = [
    ...ledger.map(entry => ({ id: entry.id, at: entry.at })),
    ...missing.map(seq => ({ id: `${prefix}${seq}`, at: maxAt })),
  ].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const retainedIds = new Set(ledger.map(entry => entry.id));
  const selectedIds = new Set(reconstructed.slice(-limit).map(item => item.id));
  if (selectedIds.size !== retainedIds.size || [...selectedIds].some(id => !retainedIds.has(id))) {
    return { ok: false };
  }
  // Attribute every visible anomaly to the R1 lexicographic trim. A missing
  // identifier only explains a break at its own creation position: an interior
  // gap cannot explain the difference between the last retained entry and the
  // current balance, and only entries created after the last retained one can.
  if (start === ordered.length) {
    const lastSeq = ordered[ordered.length - 1].seq;
    if (!missing.some(seq => seq > lastSeq)) return { ok: false };
  } else if (!missing.some(seq => seq > ordered[start - 1].seq && seq < ordered[start].seq)) {
    return { ok: false };
  }
  const kept = ordered.slice(start).map(item => item.entry);
  const dropped = ordered.slice(0, start).map(item => item.entry);
  const droppedIds = new Set(dropped.map(entry => entry.id));
  const droppedOriginal = ledger.filter(entry => droppedIds.has(entry.id));
  if (canonicalStringify(droppedOriginal) !== canonicalStringify([...droppedOriginal].sort(r1EntryCompare))) {
    return { ok: false };
  }
  const withoutDropped: GameState = { ...state, ledger: kept };
  const references = archiveReferences(withoutDropped);
  for (const entry of dropped) {
    if (entry.reason !== 'AUTO_SALE') continue;
    const fishId = entry.autoSale?.fishId;
    if (!fishId) return { ok: false };
    const archive = Object.values(state.archives).find(item => item.fish.id === fishId);
    if (archive && !archiveProtected(withoutDropped, archive, references)) return { ok: false };
  }
  return finishLegacyLedger(state, kept, {
    mode: 'CLEAR_PREFIX', originalEntries: ledger.length, retainedEntries: kept.length, removedEntries: dropped.length,
  }, versions, usage);
}

function finishLegacyLedger(
  state: GameState, ledger: readonly GoldEntry[], legacy: LegacyLedgerAdjustment,
  versions: VersionResolver, usage: ConfigUsage,
): CompatValidation {
  const candidate: GameState = { ...state, ledger: [...ledger] };
  const verified = validateSaveStateWithIdentity(candidate, versions, usage);
  if (!verified.ok) return { ok: false };
  return { ok: true, data: verified.data, legacy };
}

/** Checks persisted facts observable at two adjacent confirmed commits. */
export interface TransitionValidationOptions {
  /**
   * Retention capacity of the adopted candidate's version. When present, the
   * precise retention invariant `A = min(B + N, C)` is enforced in addition to
   * the aggregate reconciliation (FR-006 / BE-009-R5).
   */
  readonly ledgerCapacity?: number;
}

export function validateSaveTransition(
  before: GameState, after: GameState, options: TransitionValidationOptions = {},
): void {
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
  const reports = after.reports;
  checkArchiveTransition(before, after, reports);
  checkLedgerTransition(before, after,
    BigInt(after.stats.counts.goldIn) - BigInt(before.stats.counts.goldIn),
    BigInt(after.stats.counts.goldOut) - BigInt(before.stats.counts.goldOut),
    options.ledgerCapacity, reports);
  checkAdAdjacentTransition(before, after);
}

/**
 * Days the core `expireRights` day rollover is allowed to keep. Every other
 * day key in `usedByDay` is legal history the engine trims at a boundary, so a
 * later ordinary commit may observe its disappearance.
 */
function retainedQuotaDays(state: GameState): Set<string> {
  const current = BigInt(state.ads.quotaDay);
  const days = new Set<string>([state.ads.quotaDay, (current - 1n).toString()]);
  const request = state.ads.request;
  if (request !== undefined &&
      (request.status === 'CREATED' || request.status === 'SHOWING' || request.status === 'COMPLETED')) {
    days.add(request.quotaDay);
  }
  return days;
}

/**
 * Quota may only grow by the single confirmed reward increment. Any other
 * increase is illegal; a whole day key may disappear only through the formal
 * day-rollover trim, never for a day the engine would still retain.
 */
function checkQuotaTransition(
  before: GameState, after: GameState, increment: { day: string; group: string } | null,
): void {
  const beforeUsed = before.ads.usedByDay;
  const afterUsed = after.ads.usedByDay;
  const retained = retainedQuotaDays(after);
  const value = (used: GameState['ads']['usedByDay'], day: string, group: string): number => {
    if (!Object.prototype.hasOwnProperty.call(used, day)) return 0;
    const groups = used[day] as Readonly<Record<string, number>>;
    return Object.prototype.hasOwnProperty.call(groups, group) ? groups[group]! : 0;
  };
  for (const [day, groups] of Object.entries(beforeUsed)) {
    if (!Object.prototype.hasOwnProperty.call(afterUsed, day)) {
      check(!retained.has(day), 'ads.quota.trim');
      continue;
    }
    const next = afterUsed[day] as Readonly<Record<string, number>>;
    for (const group of Object.keys(groups)) {
      // A surviving day keeps every group it had; only whole days are trimmed.
      check(Object.prototype.hasOwnProperty.call(next, group), 'ads.quota.trim');
    }
  }
  for (const [day, groups] of Object.entries(afterUsed)) {
    for (const [group, next] of Object.entries(groups)) {
      check(Number.isSafeInteger(next) && next >= 0, 'ads.quota');
      const previous = value(beforeUsed, day, group);
      const rewarded = increment !== null && day === increment.day && group === increment.group;
      check(next === (rewarded ? previous + 1 : previous), 'ads.quota');
    }
  }
}

/**
 * BE-010 adjacent advertising transaction invariants (S-AD/T-AD).
 *
 * Only the real COMPLETED -> REWARDED transform pays a reward, consumes quota
 * and flips a GOLD report. A terminal REWARDED request persists across every
 * ordinary commit, so REWARDED -> REWARDED must keep the lock, the terminal
 * fields and the quota unchanged and must not re-claim the report. Completed
 * history trimming (day rollover, closed reports) stays legal, and the next
 * CREATED request may replace a terminal one without touching success quota.
 */
function checkAdAdjacentTransition(before: GameState, after: GameState): void {
  type Request = NonNullable<GameState['ads']['request']>;
  const terminal = (request: Request): boolean =>
    request.status === 'REWARDED' || request.status === 'FAILED' || request.status === 'CANCELLED';
  const beforeAd = before.ads.request;
  const afterAd = after.ads.request;
  check(BigInt(after.ads.nextSeq) >= BigInt(before.ads.nextSeq), 'ads.nextSeq');
  check(BigInt(after.ads.lastTerminalSeq) >= BigInt(before.ads.lastTerminalSeq), 'ads.lastTerminalSeq');
  if (beforeAd === undefined && afterAd === undefined) {
    checkQuotaTransition(before, after, null);
    return;
  }
  if (afterAd === undefined) throw new Error('ads.request disappeared');

  if (beforeAd === undefined || beforeAd.id !== afterAd.id) {
    if (beforeAd !== undefined) check(terminal(beforeAd), 'ads.activeReplacement');
    check(afterAd.status === 'CREATED', 'ads.newRequest');
    check(afterAd.seq === before.ads.nextSeq, 'ads.newRequest.seq');
    check(BigInt(after.ads.nextSeq) === BigInt(before.ads.nextSeq) + 1n, 'ads.newRequest.nextSeq');
    check(afterAd.id === `${after.saveEpoch}:ad:${afterAd.seq}`, 'ads.newRequest.id');
    check(after.ads.lastTerminalSeq === before.ads.lastTerminalSeq, 'ads.newRequest.terminal');
    // Opening a request never consumes or rewrites success quota.
    checkQuotaTransition(before, after, null);
    return;
  }

  const lock = (request: Request) => canonicalStringify({
    id: request.id, seq: request.seq, expiresAt: request.expiresAt, target: request.target,
    createdAt: request.createdAt, quotaDay: request.quotaDay, quotaGroup: request.quotaGroup,
    configVersion: request.configVersion,
    reward: request.reward ?? null, durationMs: request.durationMs ?? null,
  });
  check(lock(beforeAd) === lock(afterAd), 'ads.lock');
  const allowed: Record<string, readonly string[]> = {
    CREATED: ['CREATED', 'SHOWING', 'COMPLETED', 'FAILED', 'CANCELLED'],
    SHOWING: ['SHOWING', 'COMPLETED', 'FAILED', 'CANCELLED'],
    COMPLETED: ['COMPLETED', 'REWARDED'],
    REWARDED: ['REWARDED'],
    FAILED: ['FAILED'],
    CANCELLED: ['CANCELLED'],
  };
  check((allowed[beforeAd.status] ?? []).includes(afterAd.status), 'ads.status');
  check(after.ads.nextSeq === before.ads.nextSeq, 'ads.nextSeq');

  const beforeTerminal = terminal(beforeAd);
  if (terminal(afterAd) && !beforeTerminal) {
    check(BigInt(after.ads.lastTerminalSeq) === BigInt(before.ads.lastTerminalSeq) + 1n, 'ads.lastTerminalSeq');
    check(after.ads.lastTerminalSeq === afterAd.seq, 'ads.lastTerminalSeq');
  } else {
    check(after.ads.lastTerminalSeq === before.ads.lastTerminalSeq, 'ads.lastTerminalSeq');
  }

  // The one reward transition: a confirmed COMPLETED becoming REWARDED.
  const rewardedNow = beforeAd.status !== 'REWARDED' && afterAd.status === 'REWARDED';
  checkQuotaTransition(
    before, after,
    rewardedNow && afterAd.target.kind !== 'GOLD'
      ? { day: afterAd.quotaDay, group: afterAd.quotaGroup } : null,
  );

  if (afterAd.target.kind === 'GOLD') {
    const reportId = afterAd.target.reportId;
    const beforeReport = before.reports[reportId];
    const afterReport = after.reports[reportId];
    if (rewardedNow) {
      check(beforeReport !== undefined && beforeReport.adClaimed === false, 'ads.goldClaim');
      check(afterReport !== undefined && afterReport.adClaimed === true, 'ads.goldClaim');
    } else {
      // An active request keeps its report; a terminated one may leave a
      // closed report (claimed or expired) to the formal history trim.
      if (!terminal(afterAd)) check(afterReport !== undefined, 'ads.goldReport');
      if (afterReport !== undefined) {
        check((beforeReport?.adClaimed ?? false) === afterReport.adClaimed, 'ads.goldClaim');
      } else if (beforeReport !== undefined) {
        check(beforeReport.adClaimed || beforeReport.claimExpiresAt <= after.cursorMs, 'ads.goldClaim.trim');
      }
    }
  }

  // Terminal facts already confirmed stay continuous; a terminal request is
  // never rewritten behind the player's back.
  check(beforeAd.completedAt === undefined || afterAd.completedAt === beforeAd.completedAt, 'ads.completedAt');
  check(beforeAd.failureCode === undefined || afterAd.failureCode === beforeAd.failureCode, 'ads.failureCode');
  check(afterAd.status !== 'COMPLETED' || afterAd.completedAt !== undefined, 'ads.completedAt');
  check(afterAd.status !== 'REWARDED' || afterAd.completedAt !== undefined, 'ads.completedAt');
  check(afterAd.status !== 'FAILED' || afterAd.failureCode !== undefined, 'ads.failureCode');
  check(afterAd.status !== 'FAILED' || afterAd.completedAt === undefined, 'ads.completedAt');
  check(afterAd.status !== 'CANCELLED' || afterAd.completedAt === undefined, 'ads.completedAt');
  if (afterAd.target.kind === 'BAIT' &&
      (afterAd.status === 'CREATED' || afterAd.status === 'SHOWING' || afterAd.status === 'COMPLETED')) {
    check(BigInt(afterAd.reward ?? '0') > 0n, 'ads.baitReservation');
  }
}

/**
 * A confirmed ledger is append-only in detail: surviving entries must be an
 * unchanged suffix of the previous ledger, new entries are appended, and the
 * new detail must reconcile with the aggregate gold counters (FR-006).
 *
 * A single transaction may append more entries than the configured retention
 * capacity; the ledger then keeps only the latest suffix. For one effective
 * capacity `C`, with `B` previously confirmed entries and `N` gold entries
 * allocated by the transaction, the retained detail must be exactly
 * `A = min(B + N, C)`: `min(N, C)` new entries and `min(B, max(0, C - N))`
 * unchanged old entries. Entries are trimmed after every allocation, so the
 * final window over the true append sequence is this single suffix; capacity
 * changes are evaluated against the candidate's own version, which is the
 * configuration that produced the committed detail.
 *
 * Allocation attribution (BE-009-R6): the `nextObjectSeq` span must equal the
 * gold entries plus the tanks and the offline session the transaction really
 * created. Every new tank/session must carry its formal identity inside the
 * span and must not reuse another allocation; existing tanks cannot vanish or
 * be renamed; reports only reference the session they close. Only sequences
 * left after this exhaustive attribution may be explained as trimmed gold, and
 * a span that exceeds the verification scan cannot be treated as legal
 * trimming. The aggregate goldIn / goldOut deltas still describe the whole
 * transaction, so the visible new entries are checked as a suffix and the
 * uniquely recoverable trimmed net is verified through the first retained
 * pre-balance and the balance equation.
 */
function checkLedgerTransition(
  before: GameState, after: GameState, goldIn: bigint, goldOut: bigint, capacity: number | undefined,
  reports: GameState['reports'],
): void {
  const previous = before.ledger;
  const next = after.ledger;
  const index = new Map(previous.map((entry, position) => [entry.id, position]));
  let retained = 0;
  while (retained < next.length && index.has(next[retained].id)) retained += 1;
  const start = previous.length - retained;
  check(start >= 0, 'ledger retained suffix');
  for (let position = 0; position < retained; position += 1) {
    const old = previous[start + position];
    const entry = next[position];
    check(entry.id === old.id && canonicalStringify(entry) === canonicalStringify(old),
      'confirmed ledger entry was rewritten');
  }
  const prefix = `${after.saveEpoch}:gold:`;
  const goldSeq = (id: string): bigint | null => {
    if (typeof id !== 'string' || !id.startsWith(prefix)) return null;
    const value = id.slice(prefix.length);
    return /^[1-9][0-9]*$/.test(value) ? BigInt(value) : null;
  };
  const newEntries = next.slice(retained);
  let visibleIn = 0n;
  let visibleOut = 0n;
  let previousSeq: bigint | null = null;
  const visibleSeqs: bigint[] = [];
  for (const entry of newEntries) {
    check(!index.has(entry.id), 'confirmed ledger entry order changed');
    const seq = goldSeq(entry.id);
    check(seq !== null && seq >= BigInt(before.nextObjectSeq), 'new ledger entry identity');
    check(previousSeq === null || seq! > previousSeq, 'new ledger entry order');
    previousSeq = seq;
    visibleSeqs.push(seq!);
    const delta = BigInt(entry.delta);
    if (delta >= 0n) visibleIn += delta; else visibleOut -= delta;
  }
  if (newEntries.length === 0) {
    check(goldIn === 0n && goldOut === 0n, 'ledger aggregate mismatch');
  }
  const beforeNext = BigInt(before.nextObjectSeq);
  const afterNext = BigInt(after.nextObjectSeq);
  check(afterNext >= beforeNext, 'nextObjectSeq regressed');
  // Every sequence allocated in this transaction must be accounted for. An
  // unverifiable span can never be explained as legal trimming.
  check(afterNext - beforeNext <= MAX_SEQUENCE_SCAN, 'ledger sequence range');
  // Tanks and the offline session are the only non-gold consumers of
  // nextObjectSeq. Each newly observed object must be identifiable inside the
  // allocated span; anything unattributable is rejected instead of being
  // silently folded into trimmed gold (BE-009-R6).
  const claimed = new Map<bigint, 'tank' | 'offline'>();
  const claim = (seq: bigint, kind: 'tank' | 'offline', path: string): void => {
    check(seq >= beforeNext && seq < afterNext, path);
    check(!claimed.has(seq), 'new object allocation conflict');
    claimed.set(seq, kind);
  };
  for (const id of Object.keys(before.tanks)) {
    check(own(after.tanks, id) !== undefined, 'tank identity continuity');
  }
  for (const [id, tank] of Object.entries(before.tanks)) {
    const current = own(after.tanks, id)!;
    check(current.id === id && current.slot === tank.slot, 'tank identity continuity');
  }
  for (const [id, tank] of Object.entries(after.tanks)) {
    if (own(before.tanks, id) !== undefined) continue;
    check(tank.id === id, 'new tank identity');
    const seq = allocationSequenceOf(id, `${after.saveEpoch}:tank:`);
    check(seq !== null, 'new tank identity');
    claim(seq!, 'tank', 'new tank allocation range');
  }
  if (before.offline !== undefined && after.offline !== undefined) {
    check(before.offline.id === after.offline.id, 'offline identity continuity');
  } else if (before.offline === undefined && after.offline !== undefined) {
    const seq = allocationSequenceOf(after.offline.id, `${after.saveEpoch}:offline:`);
    check(seq !== null, 'new offline identity');
    claim(seq!, 'offline', 'new offline allocation range');
  }
  // A report is derived from the session it closes; it never allocates.
  for (const [id, report] of Object.entries(reports)) {
    if (own(before.reports, id) !== undefined) continue;
    check(before.offline !== undefined && report.sessionId === before.offline.id, 'report session allocation');
  }
  const allocated: bigint[] = [];
  for (let seq = beforeNext; seq < afterNext; seq += 1n) {
    if (!claimed.has(seq)) allocated.push(seq);
  }
  for (const seq of visibleSeqs) check(!claimed.has(seq), 'new ledger entry sequence');
  check(allocated.length >= visibleSeqs.length, 'new ledger entry sequence');
  const expected = allocated.slice(allocated.length - visibleSeqs.length);
  check(expected.length === visibleSeqs.length && expected.every((seq, index) => seq === visibleSeqs[index]),
    'new ledger entry sequence');
  if (capacity !== undefined) {
    check(Number.isSafeInteger(capacity) && capacity >= 1, 'ledger capacity');
    check(retained === Math.min(previous.length, Math.max(0, capacity - allocated.length)),
      'ledger retention count');
    check(newEntries.length === Math.min(allocated.length, capacity), 'ledger retention count');
  }
  if (newEntries.length === 0) return;
  if (visibleIn === goldIn && visibleOut === goldOut) return;
  // When every allocated entry is visible, no trimmed detail may explain an
  // aggregate mismatch.
  check(allocated.length - newEntries.length !== 0, 'ledger aggregate mismatch');
  const oldTail = retained > 0 ? BigInt(next[retained - 1].balanceAfter) : BigInt(before.gold);
  const first = next[retained];
  const firstPreBalance = BigInt(first.balanceAfter) - BigInt(first.delta);
  const trimmedNet = firstPreBalance - oldTail;
  const remainingIn = goldIn - visibleIn;
  const remainingOut = goldOut - visibleOut;
  check(remainingIn >= 0n && remainingOut >= 0n, 'ledger aggregate mismatch');
  check(remainingIn - remainingOut === trimmedNet, 'ledger aggregate mismatch');
}

/**
 * Permanent capture history is append-only and already-confirmed archives are
 * immutable. A candidate may only drop an archive that the resulting state no
 * longer references and that carries no permanent fact (D02/FR-002).
 */
function checkArchiveTransition(
  before: GameState, after: GameState, reports: GameState['reports'],
): void {
  const anyDropped = Object.keys(before.archives).some(id => own(after.archives, id) === undefined);
  // Every removed archive shares one reference snapshot (BE009-R2-F08).
  const references = anyDropped ? archiveReferences(after, reports) : null;
  for (const [id, archive] of Object.entries(before.archives)) {
    const next = own(after.archives, id);
    if (next === undefined) {
      check(!archiveProtected(after, archive, references ?? undefined), `archive.${id}.retention`);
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
