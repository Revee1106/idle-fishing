import type { GameState, Version } from '@idle-fishing/contracts';
import { isNat } from '@idle-fishing/game-core/math';

type Check = (value: unknown, path: string) => void;
type Shape<T> = { [K in keyof T]-?: Check };

export class SaveSchemaError extends Error {}

export const check: (condition: unknown, path: string) => asserts condition = (condition, path) => {
  if (!condition) throw new SaveSchemaError(path);
};

export function record(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

const own = Object.prototype.hasOwnProperty;
const optionalChecks = new WeakSet<Check>();
function optional(validate: Check): Check {
  const rule: Check = (value, path) => { if (value !== undefined) validate(value, path); };
  optionalChecks.add(rule);
  return rule;
}

function shape(fields: Record<string, Check>): Check {
  return (value, path) => {
    check(record(value), path);
    for (const key of Object.keys(value)) check(own.call(fields, key), `${path}.${key}`);
    for (const [key, validate] of Object.entries(fields)) {
      if (!own.call(value, key) && optionalChecks.has(validate)) continue;
      check(own.call(value, key) && value[key] !== undefined, `${path}.${key}`);
      validate(value[key], `${path}.${key}`);
    }
  };
}

function array(validate: Check): Check {
  return (value, path) => {
    check(Array.isArray(value), path);
    for (let i = 0; i < value.length; i++) validate(value[i], `${path}[${i}]`);
  };
}

function dictionary(validate: Check): Check {
  return (value, path) => {
    check(record(value), path);
    for (const [key, item] of Object.entries(value)) {
      check(key.length > 0 && !['__proto__', 'prototype', 'constructor'].includes(key), `${path}.${key}`);
      validate(item, `${path}.${key}`);
    }
  };
}

function oneOf(...values: (string | boolean)[]): Check {
  return (value, path) => check(values.some(candidate => value === candidate), path);
}

function byTag(key: string, variants: Record<string, Check>): Check {
  return (value, path) => {
    check(record(value) && typeof value[key] === 'string', path);
    const tag = value[key];
    check(own.call(variants, tag), `${path}.${key}`);
    variants[tag](value, path);
  };
}

const text: Check = (v, p) => check(typeof v === 'string', p);
const id: Check = (v, p) => check(typeof v === 'string' && v.length > 0, p);
const nat: Check = (v, p) => check(isNat(v), p);
const signed: Check = (v, p) => check(typeof v === 'string' && /^(?:0|-?[1-9][0-9]*)$/.test(v), p);
const bool: Check = (v, p) => check(typeof v === 'boolean', p);
const numberRange = (min: number, max: number, integer = false): Check => (v, p) => {
  check(typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max &&
    !Object.is(v, -0) && (!integer || Number.isSafeInteger(v)), p);
};
const ms = numberRange(0, Number.MAX_SAFE_INTEGER, true);
const positive = numberRange(1, Number.MAX_SAFE_INTEGER, true);
const nonnegative = numberRange(0, Number.MAX_SAFE_INTEGER);
const ratio = numberRange(0, 1);
const u32 = numberRange(0, 0xffffffff, true);
const ids = array(id);
const nats = dictionary(nat);
const grades = ['TINY', 'SMALL', 'NORMAL', 'LARGE', 'GIANT', 'RECORD'];
const grade = oneOf(...grades);
const rarity = oneOf('COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY');
const outcome = oneOf('SUCCESS', 'FAILURE', 'EMPTY', 'REPLACEMENT', 'CANCELLED');
const failures = ['STRENGTH', 'HOOK', 'LINE_PHYSICAL', 'ROD_PHYSICAL', 'LINE_OPERATION', 'ROD_OPERATION'];
const failure = oneOf(...failures);
const failCounts = shape(Object.fromEntries(failures.map(key => [key, nat])));
const stats = shape({ strength: nat, skill: nat, agility: nat, perception: nat, luck: nat });
const version = shape({ schemaVersion: ms, engineVersion: id, configVersion: id } satisfies Shape<Version>);
const selection = shape({ regionId: id, positionId: id, rodId: id, lineId: id, baitId: id });
const cast = shape({ selection, stats, level: nat, version, requiredLineM: nonnegative, baitReferenceGold: nat, startedAt: ms });
const environment = shape({ regionId: id, gameMs: ms, dayPhaseId: id, weatherId: id, activeEvents: ids });
const plannedFish = shape({ id, speciesId: id, populationId: id, weightG: positive, grade, colorId: id, biteAt: ms, environment });
const fight = shape({
  baseWork: nat, extraWork: nat, totalWork: nat, physicalPass: bool, successProbability: ratio, cursor: ms,
  nodes: array(shape({
    id, work: nat, kind: oneOf('SUSTAIN', 'BURST', 'OPERATION', 'STRENGTH', 'HOOK', 'COMPLETE'),
    failure: optional(failure), loadN: optional(nonnegative),
  })),
});
const work = shape({ done: nat, required: nat, activeMs: ms, emptyMs: ms });
const attemptPhases = ['CASTING', 'WAITING', 'FIGHTING', 'SETTLING'];
const resumePhases = ['IDLE', ...attemptPhases, 'PREPARING'];
const uniqueNonEmptyIds: Check = (value, path) => {
  array(id)(value, path);
  const list = value as string[];
  check(list.length > 0 && new Set(list).size === list.length, path);
};
const catchColor: Check = (value, path) => {
  byTag('kind', {
    NORMAL: shape({ kind: oneOf('NORMAL') }),
    SPECIAL: shape({ kind: oneOf('SPECIAL') }),
    ONLY: shape({ kind: oneOf('ONLY'), ids: uniqueNonEmptyIds }),
  })(value, path);
};
const keepRule: Check = (value, path) => {
  check(record(value), path);
  for (const key of Object.keys(value)) {
    check(['rarityAtLeast', 'minG', 'maxG', 'color', 'speciesIds'].includes(key), `${path}.${key}`);
  }
  check(Object.keys(value).length > 0, `${path}.empty`);
  if (value.rarityAtLeast !== undefined) rarity(value.rarityAtLeast, `${path}.rarityAtLeast`);
  if (value.minG !== undefined) positive(value.minG, `${path}.minG`);
  if (value.maxG !== undefined) positive(value.maxG, `${path}.maxG`);
  if (value.minG !== undefined && value.maxG !== undefined) {
    check((value.minG as number) <= (value.maxG as number), `${path}.range`);
  }
  if (value.color !== undefined) catchColor(value.color, `${path}.color`);
  if (value.speciesIds !== undefined) uniqueNonEmptyIds(value.speciesIds, `${path}.speciesIds`);
};
const filterBody: Check = (value, path) => shape({ protectSpecial: bool, rules: array(keepRule) })(value, path);
const savedFilter: Check = (value, path) => shape({ slot: positive, version: nat, body: filterBody })(value, path);
const appliedFilter: Check = (value, path) => byTag('mode', {
  OFF: shape({ mode: oneOf('OFF') }),
  KEEP: shape({ mode: oneOf('KEEP'), preset: savedFilter, confirmedEmpty: bool }),
})(value, path);
const catchFilterState: Check = (value, path) => shape({
  nextVersion: nat, presets: array(savedFilter), active: appliedFilter,
})(value, path);
const filterReceipt: Check = (value, path) => byTag('op', {
  SAVE: shape({ op: oneOf('SAVE'), slot: positive, version: nat, effect: oneOf('SAVED', 'NEXT_CAST') }),
  ACTIVATE: shape({ op: oneOf('ACTIVATE'), slot: positive, version: nat, effect: oneOf('NEXT_CAST') }),
  DISABLE: shape({ op: oneOf('DISABLE'), effect: oneOf('DISABLED') }),
  DELETE: shape({ op: oneOf('DELETE'), slot: positive, version: nat, effect: oneOf('DELETED') }),
})(value, path);
const attempt = shape({
  id, seq: nat, activeElapsedMs: ms, encounterKey: optional(id), cast, phase: oneOf(...attemptPhases),
  work, baitDebitKey: id, fish: optional(plannedFish), fight: optional(fight),
  replacementEventId: optional(id), outcome: optional(outcome), failure: optional(failure), settled: bool,
  filterAtCast: optional(appliedFilter),
});
const predicate = byTag('type', {
  SPECIES: shape({ type: oneOf('SPECIES'), ids }), COLOR: shape({ type: oneOf('COLOR'), ids }),
  RARITY: shape({ type: oneOf('RARITY'), values: array(rarity) }), GRADE: shape({ type: oneOf('GRADE'), values: array(grade) }),
  WEIGHT: shape({ type: oneOf('WEIGHT'), minG: optional(positive), maxG: optional(positive) }),
  ...Object.fromEntries(['FIRST_SPECIES', 'FIRST_REGION', 'FIRST_COLOR', 'NEW_RECORD'].map(type => [type, shape({ type: oneOf(type) })])),
});
const rules = array(shape({ id, enabled: bool, predicate }));
const fishing = shape({
  enabled: bool, phase: oneOf(...resumePhases, 'PAUSED'), pausedFrom: optional(oneOf(...resumePhases)),
  pauseReason: optional(oneOf('OFFLINE_LIMIT', 'WAREHOUSE_FULL', 'PENDING_FISH', 'NO_BAIT', 'INVALID_CONFIG', 'STORAGE_ERROR', 'CLOCK_ERROR')),
  attempt: optional(attempt), prepare: optional(shape({ work, cast, outcome, failure: optional(failure) })),
  selection, preferredBaitId: id, lastSelectionByRegion: dictionary(selection),
  policies: shape({
    retain: rules, sell: rules, overflow: oneOf('STOP', 'SELL_NEW', 'SMART_SELL'),
    replenish: shape({ enabled: bool, batch: positive, reserveGold: nat, onInsufficient: oneOf('FREE', 'STOP') }),
  }),
  nextAttemptSeq: nat, lastTerminalAttemptSeq: nat,
  catchFilter: optional(catchFilterState),
});
const flags = shape({ firstSpecies: bool, firstRegion: bool, firstColor: bool, newRecord: bool });
const owner = byTag('kind', {
  WAREHOUSE: shape({ kind: oneOf('WAREHOUSE') }), PENDING: shape({ kind: oneOf('PENDING') }),
  TANK: shape({ kind: oneOf('TANK'), tankId: id }),
});
const fish = shape({ id, rarityAtCatch: rarity, archiveId: id, speciesId: id, weightG: positive, grade, colorId: id, catchAt: ms, owner, manualLocked: bool, flags });
const archive = shape({
  id, rarityAtCatch: rarity, fish: plannedFish, cast, catchAt: ms, catchEnvironment: environment, flags,
  importantEventIds: optional(ids), acquiredSpecialRodIds: optional(ids),
});
const recordEntry = shape({
  scopeKey: id, maxG: positive, maxFishId: id, minG: positive, minFishId: id, maxTies: nat, minTies: nat,
  rewardBaselineG: optional(positive), milestones: array(grade),
});
const speciesStats = shape({
  count: nat, weightG: nat, firstFishId: id, firstAt: ms, minG: positive, maxG: positive,
  colors: ids, regions: ids, positions: ids, baits: ids, dayPhases: ids, weatherIds: ids,
});
const counts = shape(Object.fromEntries(
  ['attempts', 'successes', 'failures', 'empty', 'cancelled', 'caughtWeightG', 'goldIn', 'goldOut', 'baitUsed', 'fishingMs', 'paidResets']
    .map(key => [key, nat]),
));
const goldFields = { id, at: ms, delta: signed, balanceAfter: nat, attemptId: optional(id), sessionId: optional(id), configVersion: id };
const goldEntry = byTag('reason', {
  AUTO_SALE: shape({ ...goldFields, reason: oneOf('AUTO_SALE'), autoSale: shape({ origin: oneOf('NEW_CATCH', 'WAREHOUSE_CLEANUP'), fishId: id }) }),
  ...Object.fromEntries(
    ['SALE', 'EVENT', 'ACHIEVEMENT', 'AD', 'BAIT_BUY', 'EQUIPMENT_BUY', 'REGION_UNLOCK', 'WAREHOUSE', 'TANK', 'SLOT', 'RESET']
      .map(reason => [reason, shape({ ...goldFields, reason: oneOf(reason) })]),
  ),
});
const settlement = shape({
  attemptId: id, at: ms, activeElapsedMs: ms, outcome, failure: optional(failure), fishId: optional(id),
  xp: nat, goldDelta: signed, referenceBaitGold: nat, eventIds: ids, progress: ratio,
});
const overflow = shape({ granted: nat, overflow: nat });
const accumulator = shape({
  fishingMs: ms, pausedMs: ms, lostMs: ms, attempts: nat, completedAttempts: nat, successes: nat, failures: failCounts,
  empty: nat, replacement: nat, xp: nat, levels: nat, goldIn: nat, goldOut: nat, newFishAutoSaleGold: nat,
  consumedBaitReferenceGold: nat, fishValueGold: nat, baitUsed: nats, baitBought: nats,
  baitOverflow: dictionary(overflow), highlightArchiveIds: ids, discoveryIds: ids, achievementIds: ids,
});
const offline = shape({
  id, startedAt: ms, allowanceMs: ms, deadline: ms, settledUntil: ms, target: optional(ms), extensionMs: ms, acc: accumulator,
});
const report = shape({
  id, sessionId: id, startedAt: ms, endedAt: ms, deadline: ms, acc: accumulator,
  adEligibleGold: nat, adRewardGold: nat, claimExpiresAt: ms, adClaimed: bool, configVersion: id,
});
const adTarget = byTag('kind', {
  ...Object.fromEntries(['SPEED', 'EXTENSION', 'RESET'].map(kind => [kind, shape({ kind: oneOf(kind) })])),
  GOLD: shape({ kind: oneOf('GOLD'), reportId: id }), BAIT: shape({ kind: oneOf('BAIT'), baitId: id }),
});
const request = shape({
  id, seq: nat, expiresAt: ms, completedAt: optional(ms), target: adTarget,
  status: oneOf('CREATED', 'SHOWING', 'COMPLETED', 'REWARDED', 'CANCELLED', 'FAILED'),
  createdAt: ms, quotaDay: nat, quotaGroup: id, configVersion: id, reward: optional(nat),
  durationMs: optional(ms), failureCode: optional(id),
});
const reply = shape({
  changed: bool, revision: nat, goldDelta: signed, fishIds: ids, objectIds: ids, notices: ids, adRequestId: optional(id),
  baitOverflow: optional(array(shape({ code: oneOf('BAIT_REWARD_OVERFLOW'), baitId: id, granted: nat, overflow: nat }))),
  filter: optional(filterReceipt),
});
const errorCode = oneOf(
  'INVALID_ARGUMENT', 'NOT_FOUND', 'LOCKED', 'NOT_OWNED', 'ALREADY_OWNED', 'INSUFFICIENT_GOLD', 'INSUFFICIENT_POINTS',
  'INVALID_SELECTION', 'LINE_TOO_SHORT', 'CAST_TOO_FAR', 'DEPTH_TOO_DEEP', 'NO_BAIT', 'STOCK_LIMIT', 'WAREHOUSE_FULL',
  'FISH_PROTECTED', 'PENDING_FISH', 'TANK_INCOMPATIBLE', 'TANK_FULL', 'NO_TANK_SLOT', 'NOT_NEXT_TIER', 'NO_CHANGE',
  'NOT_RUNNING', 'BUSY', 'STALE_REVISION', 'STALE_COMMAND', 'COMMAND_CONFLICT', 'AD_UNAVAILABLE', 'AD_LIMIT', 'AD_EXPIRED',
  'AD_IN_PROGRESS', 'ALREADY_CLAIMED', 'CLOCK_ERROR', 'CONFIG_INVALID', 'VERSION_UNSUPPORTED', 'SAVE_CORRUPT', 'SAVE_IO',
  'SAVE_UNCERTAIN', 'MIGRATION_FAILED', 'NUMERIC_LIMIT', 'EVENT_LIMIT', 'INVARIANT_VIOLATION', 'CONFIRM_REQUIRED', 'UNSUPPORTED_FEATURE',
  'FILTER_VERSION_CONFLICT',
);
const result: Check = (value, path) => {
  check(record(value), path);
  const rule = value.ok === true
    ? shape({ ok: oneOf(true), data: reply })
    : shape({ ok: oneOf(false), error: shape({ code: errorCode, field: optional(text), detail: optional(text), retryable: bool }) });
  rule(value, path);
};
const stream: Check = (value, path) => {
  check(Array.isArray(value) && value.length === 4, path);
  array(u32)(value, path);
  check(value.some(word => word !== 0), path);
};
const schema = shape({
  version, rootSeed: u32, playerId: id, saveEpoch: id, cursorMs: ms, stateRevision: nat, level: nat,
  xpInLevel: nat, totalXp: nat, unspentPoints: nat, totalPointsGranted: nat, allocated: stats,
  paidResets: nat, freeResetsUsed: ms, gold: nat, ownedRods: ids, ownedLines: ids, ownedReusableBaits: ids,
  baitStock: nats, unlockedRegions: ids, discoveredPositions: ids, discoveries: ids,
  discoveryLog: dictionary(shape({ at: ms, sourceId: id, archiveId: optional(id) })),
  achievements: ids, cosmetics: ids, claims: ids, pity: nats, fishing, fish: dictionary(fish), archives: dictionary(archive),
  records: dictionary(recordEntry), recordHistory: array(shape({ scopeKey: id, kind: oneOf('MIN', 'MAX'), archiveId: id, at: ms })),
  warehouseTierId: id, slotTierId: id, tanks: dictionary(shape({ id, typeId: id, slot: positive })),
  stats: shape({ counts, failureCounts: failCounts, bySpecies: dictionary(speciesStats), byRegionSpecies: dictionary(speciesStats), dimensions: nats }),
  ledger: array(goldEntry), recentSettlements: array(settlement),
  environment: dictionary(shape({
    regionId: id, configVersion: id, weatherId: id, nextWeatherAt: ms,
    active: array(shape({ eventId: id, startAt: ms, endAt: ms })), nextChecks: dictionary(ms),
  })),
  rng: shape({ algorithm: oneOf('XOSHIRO128SS_V1'), streams: dictionary(stream) }),
  offline: optional(offline), reports: dictionary(report),
  ads: shape({
    speedUntil: ms, speedMultiplier: numberRange(1, Number.MAX_SAFE_INTEGER), nextOfflineExtensionMs: ms,
    quotaDay: nat, usedByDay: dictionary(dictionary(ms)), request: optional(request), lastTerminalSeq: nat, nextSeq: nat,
  }),
  clock: shape({ lastWallMs: ms, highWaterMs: ms }), nextObjectSeq: nat, lastClientCommandSeq: nat,
  lastCommandReceipt: optional(shape({
    seq: nat, requestHash: (v, p) => check(typeof v === 'string' && /^[0-9a-f]{64}$/.test(v), p), reply: result,
  })),
} satisfies Shape<GameState>);

export function checkVersion(value: unknown): asserts value is Version {
  version(value, 'version');
}

export function checkSchemaOne(raw: unknown): asserts raw is GameState {
  schema(raw, 'state');
}
