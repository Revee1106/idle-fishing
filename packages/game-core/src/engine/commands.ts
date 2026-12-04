/**
 * BE-008 IF-008: formal EngineApi.applyCommand.
 *
 * The engine performs pure business transformations only: no clock reads, no
 * persistence, no client sequence numbers and no UI. Every parameter is
 * validated at the runtime boundary (missing/extra fields, enums, canonical
 * Nat, duplicate batch identities, unsupported P1/P2 commands, undisclosed
 * content references). Error paths never mutate the input state; batch writes
 * validate fully before one candidate transaction.
 */
import type {
  AdTarget, BaitOverflowNotice, Command, CommandReply, ConfigSnapshot, DeepReadonly, EngineApi, ErrorCode,
  FishPredicate, GameState, GoldEntry, Id, Nat, Owner, Policies, Selection, Stats, VersionResolver,
} from '@idle-fishing/contracts';
import { projectEnvironment } from '../environment/index.ts';
import { CoreFault, invalidArgument } from '../faults.ts';
import { natFromBigInt, natToBigInt, isNat } from '../math/nat.ts';
import { coreModels, hasStructuralCandidate, tankSpaceForFish } from '../models/index.ts';
import { evaluatePersistentCondition } from '../models/conditions.ts';
import { configFault, own, requiredDef } from '../models/invariants.ts';
import {
  cancelCandidate, copyState, requireVersion, sameVersion, selectionDefinitions,
} from './state.ts';
import { baitReservation, quoteBaitPurchase, startOnCandidate } from './start.ts';
import { validateAssets } from './settlement-assets.ts';
import { validateFishing } from './stages.ts';
import { addNat, recordGold } from './gold.ts';
import { protectedFish, saleValue } from './ownership.ts';
import { RewardProcessor, type RewardContext } from './rewards.ts';

type Json = Record<string, unknown>;
const STAT_KEYS = ['strength', 'skill', 'agility', 'perception', 'luck'] as const;
const RARITIES = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'] as const;
const GRADES = ['TINY', 'SMALL', 'NORMAL', 'LARGE', 'GIANT', 'RECORD'] as const;
const PREDICATE_ID_TYPES = ['FIRST_SPECIES', 'FIRST_REGION', 'FIRST_COLOR', 'NEW_RECORD'] as const;

// ---------------------------------------------------------------------------
// Runtime input validation (doc 17 §1: TS types never replace runtime checks).
// ---------------------------------------------------------------------------

function plain(value: unknown, field: string): Json {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw invalidArgument(`${field} must be an object`);
  }
  return value as Json;
}

function exact(value: Json, keys: readonly string[], field: string): void {
  for (const key of Object.keys(value)) {
    if (!keys.includes(key)) throw invalidArgument(`${field} contains an undefined field: ${key}`);
  }
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) throw invalidArgument(`${field} is missing field: ${key}`);
  }
}

function idValue(value: unknown, field: string): Id {
  if (typeof value !== 'string' || value.length === 0 || value.length > 256 || /[\\/]/.test(value)) {
    throw invalidArgument(`${field} must be a non-empty identifier`);
  }
  return value;
}

function natValue(value: unknown, field: string): Nat {
  if (!isNat(value)) throw invalidArgument(`${field} must be a canonical Nat decimal string`);
  return value;
}

function integerValue(value: unknown, field: string): number {
  if (!Number.isSafeInteger(value)) throw invalidArgument(`${field} must be a safe integer`);
  return value as number;
}

function boolValue(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw invalidArgument(`${field} must be a boolean`);
  return value;
}

function enumValue<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    throw invalidArgument(`${field} must be one of ${allowed.join(', ')}`);
  }
  return value as T;
}

function idList(value: unknown, field: string, allowEmpty: boolean): Id[] {
  if (!Array.isArray(value)) throw invalidArgument(`${field} must be an array`);
  const ids = value.map((entry, index) => idValue(entry, `${field}[${index}]`));
  if (!allowEmpty && ids.length === 0) throw invalidArgument(`${field} must not be empty`);
  if (new Set(ids).size !== ids.length) throw invalidArgument(`${field} contains duplicate identifiers`);
  return ids;
}

function validateSelection(value: unknown, field: string): Selection {
  const selection = plain(value, field);
  exact(selection, ['regionId', 'positionId', 'rodId', 'lineId', 'baitId'], field);
  return {
    regionId: idValue(selection.regionId, `${field}.regionId`),
    positionId: idValue(selection.positionId, `${field}.positionId`),
    rodId: idValue(selection.rodId, `${field}.rodId`),
    lineId: idValue(selection.lineId, `${field}.lineId`),
    baitId: idValue(selection.baitId, `${field}.baitId`),
  };
}

function validateStats(value: unknown, field: string): Stats {
  const stats = plain(value, field);
  exact(stats, STAT_KEYS, field);
  return {
    strength: natValue(stats.strength, `${field}.strength`),
    skill: natValue(stats.skill, `${field}.skill`),
    agility: natValue(stats.agility, `${field}.agility`),
    perception: natValue(stats.perception, `${field}.perception`),
    luck: natValue(stats.luck, `${field}.luck`),
  };
}

function validatePredicate(value: unknown, field: string): FishPredicate {
  const predicate = plain(value, field);
  const type = predicate.type;
  if (typeof type !== 'string') throw invalidArgument(`${field}.type must be a string`);
  switch (type) {
    case 'SPECIES':
    case 'COLOR':
      exact(predicate, ['type', 'ids'], field);
      return { type, ids: idList(predicate.ids, `${field}.ids`, true) };
    case 'RARITY': {
      exact(predicate, ['type', 'values'], field);
      if (!Array.isArray(predicate.values)) throw invalidArgument(`${field}.values must be an array`);
      const values = predicate.values.map((entry, index) =>
        enumValue(entry, RARITIES, `${field}.values[${index}]`));
      if (new Set(values).size !== values.length) throw invalidArgument(`${field}.values contains duplicates`);
      return { type, values };
    }
    case 'GRADE': {
      exact(predicate, ['type', 'values'], field);
      if (!Array.isArray(predicate.values)) throw invalidArgument(`${field}.values must be an array`);
      const values = predicate.values.map((entry, index) =>
        enumValue(entry, GRADES, `${field}.values[${index}]`));
      if (new Set(values).size !== values.length) throw invalidArgument(`${field}.values contains duplicates`);
      return { type, values };
    }
    case 'WEIGHT': {
      const keys = Object.keys(predicate);
      for (const key of keys) {
        if (key !== 'type' && key !== 'minG' && key !== 'maxG') {
          throw invalidArgument(`${field} contains an undefined field: ${key}`);
        }
      }
      const hasMin = Object.prototype.hasOwnProperty.call(predicate, 'minG');
      const hasMax = Object.prototype.hasOwnProperty.call(predicate, 'maxG');
      if (!hasMin && !hasMax) throw invalidArgument(`${field} needs at least one weight bound`);
      const minG = hasMin ? integerValue(predicate.minG, `${field}.minG`) : undefined;
      const maxG = hasMax ? integerValue(predicate.maxG, `${field}.maxG`) : undefined;
      if ((minG !== undefined && minG < 1) || (maxG !== undefined && maxG < 1)) {
        throw invalidArgument(`${field} bounds must be positive gram integers`);
      }
      if (minG !== undefined && maxG !== undefined && minG > maxG) {
        throw invalidArgument(`${field}.minG must not exceed maxG`);
      }
      return {
        type, ...(minG === undefined ? {} : { minG }), ...(maxG === undefined ? {} : { maxG }),
      };
    }
    case 'FIRST_SPECIES':
    case 'FIRST_REGION':
    case 'FIRST_COLOR':
    case 'NEW_RECORD':
      exact(predicate, ['type'], field);
      return { type };
    default:
      // Doc 17 CMD07: complex AND/TopN style predicates are P1/P2.
      throw new CoreFault('UNSUPPORTED_FEATURE', `unsupported fish predicate: ${type}`);
  }
}

function validatePolicies(value: unknown, field: string): Policies {
  const policies = plain(value, field);
  exact(policies, ['retain', 'sell', 'overflow', 'replenish'], field);
  function rules(value: unknown, name: string) {
    if (!Array.isArray(value)) throw invalidArgument(`${field}.${name} must be an array`);
    const ids = new Set<string>();
    return value.map((entry, index) => {
      const rule = plain(entry, `${field}.${name}[${index}]`);
      exact(rule, ['id', 'enabled', 'predicate'], `${field}.${name}[${index}]`);
      const id = idValue(rule.id, `${field}.${name}[${index}].id`);
      if (ids.has(id)) throw invalidArgument(`${field}.${name} contains duplicate rule id: ${id}`);
      ids.add(id);
      return {
        id,
        enabled: boolValue(rule.enabled, `${field}.${name}[${index}].enabled`),
        predicate: validatePredicate(rule.predicate, `${field}.${name}[${index}].predicate`),
      };
    });
  }
  const replenish = plain(policies.replenish, `${field}.replenish`);
  exact(replenish, ['enabled', 'batch', 'reserveGold', 'onInsufficient'], `${field}.replenish`);
  return {
    retain: rules(policies.retain, 'retain'),
    sell: rules(policies.sell, 'sell'),
    overflow: enumValue(policies.overflow, ['STOP', 'SELL_NEW', 'SMART_SELL'] as const, `${field}.overflow`),
    replenish: {
      enabled: boolValue(replenish.enabled, `${field}.replenish.enabled`),
      batch: integerValue(replenish.batch, `${field}.replenish.batch`),
      reserveGold: natValue(replenish.reserveGold, `${field}.replenish.reserveGold`),
      onInsufficient: enumValue(replenish.onInsufficient, ['FREE', 'STOP'] as const, `${field}.replenish.onInsufficient`),
    },
  };
}

function validateOwner(value: unknown, field: string): Owner {
  const owner = plain(value, field);
  const kind = owner.kind;
  if (kind === 'WAREHOUSE' || kind === 'PENDING') {
    exact(owner, ['kind'], field);
    return { kind };
  }
  if (kind === 'TANK') {
    exact(owner, ['kind', 'tankId'], field);
    return { kind, tankId: idValue(owner.tankId, `${field}.tankId`) };
  }
  throw invalidArgument(`${field}.kind must be WAREHOUSE, PENDING or TANK`);
}

function validateAdTarget(value: unknown, field: string): AdTarget {
  const target = plain(value, field);
  const kind = target.kind;
  if (kind === 'GOLD') {
    exact(target, ['kind', 'reportId'], field);
    return { kind, reportId: idValue(target.reportId, `${field}.reportId`) };
  }
  if (kind === 'BAIT') {
    exact(target, ['kind', 'baitId'], field);
    return { kind, baitId: idValue(target.baitId, `${field}.baitId`) };
  }
  if (kind === 'SPEED' || kind === 'EXTENSION' || kind === 'RESET') {
    exact(target, ['kind'], field);
    return { kind };
  }
  throw invalidArgument(`${field}.kind must be SPEED, EXTENSION, RESET, GOLD or BAIT`);
}

/** Strict runtime validation; builds the typed command used by the handlers. */
export function validateCommand(value: unknown): Command {
  const command = plain(value, 'command');
  const type = command.type;
  if (typeof type !== 'string') throw invalidArgument('command.type must be a string');
  switch (type) {
    case 'START_FISHING':
    case 'STOP_FISHING':
    case 'RESUME_FISHING':
    case 'RESTORE_PREFERRED_BAIT':
      exact(command, ['type'], 'command');
      return { type };
    case 'CHANGE_SELECTION': {
      exact(command, ['type', 'selection'], 'command');
      return { type, selection: validateSelection(command.selection, 'command.selection') };
    }
    case 'CHANGE_REGION': {
      exact(command, ['type', 'regionId', 'selection'], 'command');
      const selection = validateSelection(command.selection, 'command.selection');
      const regionId = idValue(command.regionId, 'command.regionId');
      if (regionId !== selection.regionId) throw invalidArgument('CHANGE_REGION regionId must equal selection.regionId');
      return { type, regionId, selection };
    }
    case 'SET_POLICIES': {
      exact(command, ['type', 'policies'], 'command');
      return { type, policies: validatePolicies(command.policies, 'command.policies') };
    }
    case 'ALLOCATE': {
      exact(command, ['type', 'points'], 'command');
      return { type, points: validateStats(command.points, 'command.points') };
    }
    case 'RESET': {
      exact(command, ['type', 'method'], 'command');
      return { type, method: enumValue(command.method, ['FREE', 'GOLD'] as const, 'command.method') };
    }
    case 'BUY': {
      exact(command, ['type', 'offerId', 'quantity'], 'command');
      return {
        type,
        offerId: idValue(command.offerId, 'command.offerId'),
        quantity: natValue(command.quantity, 'command.quantity'),
      };
    }
    case 'UNLOCK_REGION': {
      exact(command, ['type', 'regionId'], 'command');
      return { type, regionId: idValue(command.regionId, 'command.regionId') };
    }
    case 'EXPAND_WAREHOUSE': {
      exact(command, ['type', 'tierId'], 'command');
      return { type, tierId: idValue(command.tierId, 'command.tierId') };
    }
    case 'EXPAND_TANK_SLOTS': {
      exact(command, ['type', 'tierId'], 'command');
      return { type, tierId: idValue(command.tierId, 'command.tierId') };
    }
    case 'SET_FISH_LOCK': {
      exact(command, ['type', 'fishId', 'locked'], 'command');
      return {
        type,
        fishId: idValue(command.fishId, 'command.fishId'),
        locked: boolValue(command.locked, 'command.locked'),
      };
    }
    case 'SELL_FISH': {
      exact(command, ['type', 'fishIds', 'confirmProtected'], 'command');
      const fishIds = idList(command.fishIds, 'command.fishIds', false);
      return { type, fishIds, confirmProtected: boolValue(command.confirmProtected, 'command.confirmProtected') };
    }
    case 'BUY_TANK': {
      exact(command, ['type', 'typeId', 'slot'], 'command');
      const slot = integerValue(command.slot, 'command.slot');
      if (slot < 1) throw invalidArgument('command.slot must be a positive integer');
      return { type, typeId: idValue(command.typeId, 'command.typeId'), slot };
    }
    case 'UPGRADE_TANK': {
      exact(command, ['type', 'tankId', 'typeId'], 'command');
      return {
        type,
        tankId: idValue(command.tankId, 'command.tankId'),
        typeId: idValue(command.typeId, 'command.typeId'),
      };
    }
    case 'MOVE_FISH': {
      exact(command, ['type', 'fishId', 'destination'], 'command');
      return {
        type,
        fishId: idValue(command.fishId, 'command.fishId'),
        destination: validateOwner(command.destination, 'command.destination'),
      };
    }
    case 'BEGIN_AD': {
      exact(command, ['type', 'target'], 'command');
      return { type, target: validateAdTarget(command.target, 'command.target') };
    }
    default:
      // Doc 17 §7: any undefined command is P1/P2 and must not be faked.
      throw new CoreFault('UNSUPPORTED_FEATURE', `unsupported command: ${type}`);
  }
}

// ---------------------------------------------------------------------------
// Shared command transaction helpers.
// ---------------------------------------------------------------------------

interface CommandTx {
  readonly state: GameState;
  readonly input: Readonly<GameState>;
  readonly config: ConfigSnapshot;
  readonly versions: VersionResolver;
  gold: bigint;
  readonly rewards: RewardProcessor;
  readonly fishIds: Set<Id>;
  readonly objectIds: Set<Id>;
  readonly notices: Set<Id>;
  readonly overflow: BaitOverflowNotice[];
  changed: boolean;
}

function commandFault(code: ErrorCode, message: string): CoreFault {
  return new CoreFault(code, message);
}

/**
 * Public disclosure rule (R1-02): undisclosed hidden content must look exactly
 * like a nonexistent id at every public write entry. The internal admission
 * model keeps its formal LOCKED/NOT_OWNED semantics for legal states.
 */
function contentNotAvailable(): CoreFault {
  return commandFault('NOT_FOUND', 'referenced content is not available');
}

function requireGold(tx: CommandTx, cost: bigint): void {
  if (natToBigInt(tx.state.gold) < cost) throw commandFault('INSUFFICIENT_GOLD', 'gold balance is insufficient');
}

function spend(tx: CommandTx, amount: bigint, reason: GoldEntry['reason']): void {
  if (amount === 0n) return;
  requireGold(tx, amount);
  const entry = recordGold(tx.state, { delta: -amount, reason, config: tx.config });
  tx.rewards.publish('GOLD_CHANGED', entry.id);
  tx.gold -= amount;
}

function gain(tx: CommandTx, amount: bigint, reason: GoldEntry['reason']): void {
  if (amount === 0n) return;
  const entry = recordGold(tx.state, { delta: amount, reason, config: tx.config });
  tx.rewards.publish('GOLD_CHANGED', entry.id);
  tx.gold += amount;
}

function intToNat(value: number): Nat {
  return natFromBigInt(BigInt(value));
}

const STAT_LIST: readonly (keyof Stats)[] = STAT_KEYS;

function allocatedTotal(state: Readonly<GameState>): bigint {
  return STAT_LIST.reduce((sum, key) => sum + natToBigInt(state.allocated[key]), 0n);
}

function pendingFishCount(state: Readonly<GameState>): number {
  return Object.values(state.fish).filter(({ owner }) => owner.kind === 'PENDING').length;
}

function warehouseCount(state: Readonly<GameState>): number {
  return Object.values(state.fish).filter(({ owner }) => owner.kind === 'WAREHOUSE').length;
}

function sameSelection(a: Selection, b: Selection): boolean {
  return a.regionId === b.regionId && a.positionId === b.positionId && a.rodId === b.rodId &&
    a.lineId === b.lineId && a.baitId === b.baitId;
}

function sameOwner(a: Owner, b: Owner): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'TANK' && b.kind === 'TANK') return a.tankId === b.tankId;
  return true;
}

function jsonEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((entry, index) => jsonEqual(entry, b[index]));
  }
  if (a !== null && b !== null && typeof a === 'object' && typeof b === 'object') {
    const left = a as Json;
    const right = b as Json;
    const keys = Object.keys(left);
    if (keys.length !== Object.keys(right).length) return false;
    return keys.every((key) => Object.prototype.hasOwnProperty.call(right, key) && jsonEqual(left[key], right[key]));
  }
  return false;
}

/** Validate a target selection against the complete formal admission rules. */
function requireSelectable(
  tx: CommandTx, selection: Selection, options: { structural: boolean },
): void {
  const { regionId, positionId, rodId, lineId, baitId } = selection;
  const region = own(tx.config.regions, regionId);
  if (!region) throw contentNotAvailable();
  const position = own(tx.config.positions, positionId);
  if (!position) throw contentNotAvailable();
  const rod = own(tx.config.rods, rodId);
  if (!rod) throw contentNotAvailable();
  if (!own(tx.config.lines, lineId)) throw contentNotAvailable();
  if (!own(tx.config.baits, baitId)) throw contentNotAvailable();
  if (region.hidden && !tx.state.unlockedRegions.includes(region.id)) {
    throw contentNotAvailable();
  }
  if (position.hidden && !tx.state.discoveredPositions.includes(position.id)) {
    throw contentNotAvailable();
  }
  if (rod.isSpecial && !tx.state.ownedRods.includes(rod.id)) {
    // Unowned special rods are hidden content until a legitimate reward grants them.
    throw contentNotAvailable();
  }
  if (position.regionId !== region.id || !position.enabled) {
    throw commandFault('INVALID_SELECTION', 'position does not belong to the selected region');
  }
  const admission = coreModels.admission(tx.state, selection, tx.config);
  if (!admission.allowed) throw commandFault(admission.reasons[0], 'selection is not admitted');
  if (options.structural && !hasStructuralCandidate(selection, tx.config)) {
    throw commandFault('NO_BAIT', 'bait has no structural candidate at this position');
  }
}

function warehouseHasSpace(tx: CommandTx): boolean {
  const tier = requiredDef(tx.config.warehouse, tx.state.warehouseTierId, 'warehouse tier');
  if (!Number.isSafeInteger(tier.capacity) || tier.capacity < 1) throw configFault('invalid warehouse capacity');
  return tx.state.fishing.policies.overflow !== 'STOP' || warehouseCount(tx.state) < tier.capacity;
}

function baitUsableNow(tx: CommandTx, selection: Selection): boolean {
  const bait = requiredDef(tx.config.baits, selection.baitId, 'selected bait');
  if (bait.kind !== 'CONSUMABLE') return true;
  if (natToBigInt(own(tx.state.baitStock, selection.baitId) ?? '0') > 0n) return true;
  const { replenish } = tx.state.fishing.policies;
  if (replenish.enabled && quoteBaitPurchase(tx.state, selection, bait.referenceGold, tx.config) !== undefined) {
    return true;
  }
  if (replenish.onInsufficient === 'FREE') {
    const free = { ...selection, baitId: tx.config.initial.freeBaitId };
    return coreModels.admission(tx.state, free, tx.config).allowed && hasStructuralCandidate(free, tx.config);
  }
  return false;
}

/** A legal start is currently possible for the stored selection (resume checks). */
function startableNow(tx: CommandTx): boolean {
  if (pendingFishCount(tx.state) > 0) return false;
  if (!warehouseHasSpace(tx)) return false;
  const selection = { ...tx.state.fishing.selection };
  return coreModels.admission(tx.state, selection, tx.config).allowed &&
    hasStructuralCandidate(selection, tx.config) && baitUsableNow(tx, selection);
}

function notePause(tx: CommandTx): void {
  const { phase, pauseReason } = tx.state.fishing;
  if (phase === 'PAUSED' && pauseReason !== undefined) tx.notices.add(`PAUSED:${pauseReason}`);
}

function tryStartNow(tx: CommandTx): void {
  const goldBefore = natToBigInt(tx.state.gold);
  const started = startOnCandidate(tx.state, tx.versions, true);
  // Automatic replenishment inside the start transaction is a direct effect of
  // this command, so its gold change belongs to the reply delta.
  const delta = natToBigInt(tx.state.gold) - goldBefore;
  if (delta !== 0n) tx.rewards.publish('GOLD_CHANGED', tx.state.ledger[tx.state.ledger.length - 1].id);
  tx.gold += delta;
  if (started && tx.state.fishing.attempt) tx.objectIds.add(tx.state.fishing.attempt.id);
  notePause(tx);
}

// ---------------------------------------------------------------------------
// CMD01-07: fishing and policies.
// ---------------------------------------------------------------------------

function cmdStartFishing(tx: CommandTx): void {
  const { fishing } = tx.state;
  if (fishing.phase !== 'IDLE' || fishing.enabled) {
    throw commandFault('NO_CHANGE', 'fishing is already enabled, paused or busy');
  }
  fishing.enabled = true;
  tx.changed = true;
  tryStartNow(tx);
}

function cmdStopFishing(tx: CommandTx): void {
  const { fishing } = tx.state;
  if (!fishing.enabled && fishing.phase === 'IDLE' && !fishing.attempt && !fishing.prepare) {
    throw commandFault('NO_CHANGE', 'fishing is already stopped');
  }
  if (fishing.phase === 'SETTLING') {
    throw commandFault('INVARIANT_VIOLATION', 'a settlement cannot be discarded by stopping');
  }
  cancelCandidate(tx.state);
  fishing.enabled = false;
  tx.changed = true;
}

function cmdResumeFishing(tx: CommandTx): void {
  const { fishing } = tx.state;
  if (fishing.phase !== 'PAUSED' || fishing.pauseReason === undefined) {
    throw commandFault('NO_CHANGE', 'fishing is not paused');
  }
  const reason = fishing.pauseReason;
  if (reason === 'STORAGE_ERROR') {
    throw commandFault('LOCKED', 'a storage failure can only be cleared by the recovery flow');
  }
  if (reason === 'CLOCK_ERROR') {
    throw commandFault('CLOCK_ERROR', 'a clock failure can only be cleared by the recovery flow');
  }
  if (reason === 'PENDING_FISH' && pendingFishCount(tx.state) > 0) {
    throw commandFault('PENDING_FISH', 'a pending fish still blocks fishing');
  }
  if (reason === 'WAREHOUSE_FULL' && !warehouseHasSpace(tx)) {
    throw commandFault('WAREHOUSE_FULL', 'the warehouse is still full');
  }
  if ((reason === 'NO_BAIT' || reason === 'INVALID_CONFIG') && !startableNow(tx)) {
    throw commandFault(reason === 'NO_BAIT' ? 'NO_BAIT' : 'INVALID_SELECTION', 'the pause cause is still present');
  }

  const attempt = fishing.attempt;
  const prepare = fishing.prepare;
  const previous = attempt?.phase ?? (prepare ? 'PREPARING' : 'IDLE');
  if (previous === 'SETTLING' || (attempt && prepare) ||
      (fishing.pausedFrom !== undefined && fishing.pausedFrom !== previous)) {
    throw commandFault('INVARIANT_VIOLATION', 'paused stage does not match saved fishing work');
  }
  const cast = attempt?.cast ?? prepare?.cast;
  if (cast) {
    const locked = sameVersion(tx.config.version, cast.version) ? tx.config : requireVersion(tx.versions, cast.version);
    const { region, position } = selectionDefinitions(locked, cast.selection);
    if (position.regionId !== region.id || !position.enabled) throw configFault('invalid saved cast position');
    projectEnvironment(locked, tx.state, region.id);
  }
  fishing.phase = previous;
  delete fishing.pausedFrom;
  delete fishing.pauseReason;
  tx.changed = true;
  if (previous === 'IDLE') tryStartNow(tx);
}

function applySelectionChange(tx: CommandTx, next: Selection): void {
  const { fishing } = tx.state;
  requireSelectable(tx, next, { structural: true });
  if (sameSelection(fishing.selection, next)) throw commandFault('NO_CHANGE', 'the selection is unchanged');
  if (fishing.pauseReason === 'STORAGE_ERROR') throw commandFault('LOCKED', 'storage recovery is required');
  if (fishing.pauseReason === 'CLOCK_ERROR') throw commandFault('CLOCK_ERROR', 'clock recovery is required');
  const wasEnabled = fishing.enabled;
  fishing.lastSelectionByRegion[fishing.selection.regionId] = { ...fishing.selection };
  cancelCandidate(tx.state);
  fishing.selection = { ...next };
  fishing.preferredBaitId = next.baitId;
  tx.changed = true;
  if (wasEnabled) tryStartNow(tx);
}

function cmdChangeSelection(tx: CommandTx, selection: Selection): void {
  applySelectionChange(tx, selection);
}

function cmdRestorePreferredBait(tx: CommandTx): void {
  const { fishing } = tx.state;
  const preferred = fishing.preferredBaitId;
  if (fishing.selection.baitId === preferred) {
    throw commandFault('NO_CHANGE', 'the preferred bait is already effective');
  }
  const next: Selection = { ...fishing.selection, baitId: preferred };
  requireSelectable(tx, next, { structural: true });
  const bait = requiredDef(tx.config.baits, preferred, 'preferred bait');
  if (bait.kind === 'CONSUMABLE') {
    const stock = natToBigInt(own(tx.state.baitStock, preferred) ?? '0');
    let restorable = stock > 0n;
    if (!restorable && fishing.enabled && fishing.policies.replenish.enabled) {
      restorable = quoteBaitPurchase(tx.state, next, bait.referenceGold, tx.config) !== undefined;
    }
    if (!restorable) throw commandFault('NO_BAIT', 'the preferred bait cannot be restored right now');
  }
  applySelectionChange(tx, next);
}

function validateRuleReferences(policies: Policies, tx: CommandTx): void {
  const visibleSpecies = Object.values(tx.config.species).filter((species) =>
    species.visibility !== 'HIDDEN' || natToBigInt(own(tx.state.stats.bySpecies, species.id)?.count ?? '0') > 0n);
  const speciesIds = new Set(visibleSpecies.map(({ id }) => id));
  const colorIds = new Set(visibleSpecies.flatMap(({ colors }) => colors.map(({ id }) => id)));
  for (const rule of [...policies.retain, ...policies.sell]) {
    const predicate: DeepReadonly<FishPredicate> = rule.predicate;
    if (predicate.type === 'SPECIES' && predicate.ids.some((id) => !speciesIds.has(id))) {
      throw commandFault('NOT_FOUND', 'species is not available');
    }
    if (predicate.type === 'COLOR' && predicate.ids.some((id) => !colorIds.has(id))) {
      throw commandFault('NOT_FOUND', 'color is not available');
    }
  }
  const { batch } = policies.replenish;
  const maxBatch = tx.config.inventory.maxBatch;
  if (!Number.isSafeInteger(maxBatch) || maxBatch < 1) throw configFault('invalid maxBatch');
  if (batch < 1 || batch > maxBatch) throw commandFault('INVALID_ARGUMENT', 'replenish batch is outside the configured range');
}

function cmdSetPolicies(tx: CommandTx, policies: Policies): void {
  validateRuleReferences(policies, tx);
  if (jsonEqual(tx.state.fishing.policies, policies)) {
    throw commandFault('NO_CHANGE', 'the policies are unchanged');
  }
  tx.state.fishing.policies = JSON.parse(JSON.stringify(policies)) as Policies;
  tx.changed = true;
}

// ---------------------------------------------------------------------------
// CMD08-13: growth and economy.
// ---------------------------------------------------------------------------

function cmdAllocate(tx: CommandTx, points: Stats): void {
  const total = STAT_LIST.reduce((sum, key) => sum + natToBigInt(points[key]), 0n);
  if (total === 0n) throw commandFault('NO_CHANGE', 'no points were allocated');
  const unspent = natToBigInt(tx.state.unspentPoints);
  if (total > unspent) throw commandFault('INSUFFICIENT_POINTS', 'unspent points are insufficient');
  for (const key of STAT_LIST) {
    tx.state.allocated[key] = addNat(tx.state.allocated[key], natToBigInt(points[key]));
  }
  tx.state.unspentPoints = natFromBigInt(unspent - total);
  tx.changed = true;
}

function cmdReset(tx: CommandTx, method: 'FREE' | 'GOLD'): void {
  const total = allocatedTotal(tx.state);
  if (total === 0n) throw commandFault('NO_CHANGE', 'no allocated points to reset');
  if (method === 'FREE') {
    const level = natToBigInt(tx.state.level);
    const maxLevel = natToBigInt(tx.config.economy.freeResetMaxLevel);
    const count = tx.config.economy.freeResetCount;
    if (!Number.isSafeInteger(count) || count < 0) throw configFault('invalid free reset count');
    if (level > maxLevel || tx.state.freeResetsUsed >= count) {
      throw commandFault('LOCKED', 'the free reset entitlement is exhausted');
    }
    for (const key of STAT_LIST) tx.state.allocated[key] = '0';
    tx.state.unspentPoints = natFromBigInt(natToBigInt(tx.state.unspentPoints) + total);
    tx.state.freeResetsUsed += 1;
  } else {
    const cost = natToBigInt(coreModels.resetCost(tx.state.paidResets, tx.config));
    requireGold(tx, cost);
    if (cost > 0n) spend(tx, cost, 'RESET');
    for (const key of STAT_LIST) tx.state.allocated[key] = '0';
    tx.state.unspentPoints = natFromBigInt(natToBigInt(tx.state.unspentPoints) + total);
    tx.state.paidResets = addNat(tx.state.paidResets);
    tx.state.stats.counts.paidResets = addNat(tx.state.stats.counts.paidResets);
  }
  tx.changed = true;
}

function cmdBuy(tx: CommandTx, command: Extract<Command, { type: 'BUY' }>): void {
  const offer = own(tx.config.offers, command.offerId);
  if (!offer) throw commandFault('NOT_FOUND', `missing offer: ${command.offerId}`);
  if (!offer.enabled) throw commandFault('LOCKED', 'the offer is not enabled');
  const currentRegion = tx.state.fishing.selection.regionId;
  if (offer.scopeRegionId !== undefined) {
    requiredDef(tx.config.regions, offer.scopeRegionId, 'offer region');
    if (offer.scopeRegionId !== currentRegion) throw commandFault('LOCKED', 'the offer belongs to another region');
  }
  if (!evaluatePersistentCondition(offer.condition, tx.state, tx.config)) {
    throw commandFault('LOCKED', 'the offer conditions are not met');
  }
  const quantity = natToBigInt(command.quantity);
  if (quantity === 0n) throw commandFault('INVALID_ARGUMENT', 'quantity must be positive');
  if (!isNat(offer.priceGold)) throw configFault('invalid offer price');
  const unit = natToBigInt(offer.priceGold);
  const item = offer.item;

  if (item.kind === 'ROD') {
    const rod = own(tx.config.rods, item.id);
    if (!rod) throw commandFault('NOT_FOUND', `missing rod: ${item.id}`);
    if (rod.isSpecial) throw commandFault('LOCKED', 'special rods are not sold');
    if (quantity !== 1n) throw commandFault('INVALID_ARGUMENT', 'permanent equipment quantity must be exactly 1');
    if (tx.state.ownedRods.includes(item.id)) throw commandFault('ALREADY_OWNED', 'the rod is already owned');
    spend(tx, unit, 'EQUIPMENT_BUY');
    tx.state.ownedRods.push(item.id);
    tx.objectIds.add(item.id);
  } else if (item.kind === 'LINE') {
    if (!own(tx.config.lines, item.id)) throw commandFault('NOT_FOUND', `missing line: ${item.id}`);
    if (quantity !== 1n) throw commandFault('INVALID_ARGUMENT', 'permanent equipment quantity must be exactly 1');
    if (tx.state.ownedLines.includes(item.id)) throw commandFault('ALREADY_OWNED', 'the line is already owned');
    spend(tx, unit, 'EQUIPMENT_BUY');
    tx.state.ownedLines.push(item.id);
    tx.objectIds.add(item.id);
  } else if (item.kind === 'BAIT') {
    const bait = own(tx.config.baits, item.id);
    if (!bait) throw commandFault('NOT_FOUND', `missing bait: ${item.id}`);
    if (bait.kind === 'FREE') throw commandFault('LOCKED', 'free bait cannot be purchased');
    if (bait.kind === 'REUSABLE') {
      if (quantity !== 1n) throw commandFault('INVALID_ARGUMENT', 'reusable bait quantity must be exactly 1');
      if (tx.state.ownedReusableBaits.includes(item.id)) throw commandFault('ALREADY_OWNED', 'the bait is already owned');
      spend(tx, unit, 'EQUIPMENT_BUY');
      tx.state.ownedReusableBaits.push(item.id);
      tx.objectIds.add(item.id);
    } else {
      if (!isNat(bait.referenceGold) || bait.referenceGold === '0') {
        throw configFault('consumable bait reference value must be positive');
      }
      if (offer.priceGold !== bait.referenceGold) throw configFault('consumable offer price must equal its reference value');
      const stock = natToBigInt(own(tx.state.baitStock, item.id) ?? '0');
      const limit = natToBigInt(tx.config.inventory.baitStockLimit);
      const reserved = baitReservation(tx.state, item.id);
      const space = limit - stock - reserved;
      if (space < 0n) throw commandFault('INVARIANT_VIOLATION', 'bait reservation exceeds the stock limit');
      if (quantity > space) throw commandFault('STOCK_LIMIT', 'the purchase exceeds the available bait capacity');
      spend(tx, unit * quantity, 'BAIT_BUY');
      tx.state.baitStock[item.id] = natFromBigInt(stock + quantity);
      tx.objectIds.add(item.id);
    }
  } else {
    throw invalidArgument('unsupported offer item kind');
  }
  tx.changed = true;
}

function cmdUnlockRegion(tx: CommandTx, command: Extract<Command, { type: 'UNLOCK_REGION' }>): void {
  const region = own(tx.config.regions, command.regionId);
  if (!region) throw contentNotAvailable();
  if (region.hidden) throw contentNotAvailable();
  if (tx.state.unlockedRegions.includes(region.id)) throw commandFault('ALREADY_OWNED', 'the region is already unlocked');
  if (!evaluatePersistentCondition(region.unlockCondition, tx.state, tx.config)) {
    throw commandFault('LOCKED', 'the unlock conditions are not met');
  }
  if (!isNat(region.unlockCostGold)) throw configFault('invalid region unlock cost');
  const cost = natToBigInt(region.unlockCostGold);
  requireGold(tx, cost);
  if (cost > 0n) spend(tx, cost, 'REGION_UNLOCK');
  tx.state.unlockedRegions.push(region.id);
  tx.objectIds.add(region.id);
  tx.changed = true;
}

function cmdExpandWarehouse(tx: CommandTx, command: Extract<Command, { type: 'EXPAND_WAREHOUSE' }>): void {
  const tier = own(tx.config.warehouse, command.tierId);
  if (!tier) throw commandFault('NOT_FOUND', `missing warehouse tier: ${command.tierId}`);
  if (tier.previousId !== tx.state.warehouseTierId) throw commandFault('NOT_NEXT_TIER', 'only the next warehouse tier can be purchased');
  if (!isNat(tier.costGold)) throw configFault('invalid warehouse tier cost');
  const cost = natToBigInt(tier.costGold);
  requireGold(tx, cost);
  if (cost > 0n) spend(tx, cost, 'WAREHOUSE');
  tx.state.warehouseTierId = tier.id;
  tx.objectIds.add(tier.id);
  tx.changed = true;
}

function cmdExpandTankSlots(tx: CommandTx, command: Extract<Command, { type: 'EXPAND_TANK_SLOTS' }>): void {
  const tier = own(tx.config.slots, command.tierId);
  if (!tier) throw commandFault('NOT_FOUND', `missing slot tier: ${command.tierId}`);
  if (tier.previousId !== tx.state.slotTierId) throw commandFault('NOT_NEXT_TIER', 'only the next slot tier can be purchased');
  if (!isNat(tier.costGold)) throw configFault('invalid slot tier cost');
  const cost = natToBigInt(tier.costGold);
  requireGold(tx, cost);
  if (cost > 0n) spend(tx, cost, 'SLOT');
  tx.state.slotTierId = tier.id;
  tx.objectIds.add(tier.id);
  tx.changed = true;
}

// ---------------------------------------------------------------------------
// CMD14-18: catches and aquarium.
// ---------------------------------------------------------------------------

function cmdSetFishLock(tx: CommandTx, command: Extract<Command, { type: 'SET_FISH_LOCK' }>): void {
  const fish = own(tx.state.fish, command.fishId);
  if (!fish) throw commandFault('NOT_FOUND', `fish is not held: ${command.fishId}`);
  if (fish.manualLocked === command.locked) throw commandFault('NO_CHANGE', 'the lock state is unchanged');
  fish.manualLocked = command.locked;
  tx.objectIds.add(fish.id);
  tx.changed = true;
}

function cmdSellFish(tx: CommandTx, command: Extract<Command, { type: 'SELL_FISH' }>): void {
  const ids = [...command.fishIds].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const priced: { id: Id; price: Nat }[] = [];
  for (const id of ids) {
    const fish = own(tx.state.fish, id);
    if (!fish) throw commandFault('NOT_FOUND', `fish is not held: ${id}`);
    priced.push({ id, price: saleValue(fish, tx.config) });
  }
  const policies = tx.state.fishing.policies;
  const protectedIds = ids.filter((id) => protectedFish(tx.state.fish[id], policies));
  if (protectedIds.length > 0 && !command.confirmProtected) {
    throw commandFault('FISH_PROTECTED', 'the batch contains protected fish; resend with an explicit confirmation');
  }
  for (const { id, price } of priced) {
    gain(tx, natToBigInt(price), 'SALE');
    delete tx.state.fish[id];
    tx.fishIds.add(id);
  }
  tx.changed = true;
}

function tankTypeFor(tx: CommandTx, tankId: Id) {
  const tank = own(tx.state.tanks, tankId);
  if (!tank) throw commandFault('NOT_FOUND', `missing tank: ${tankId}`);
  const type = own(tx.config.tanks, tank.typeId);
  if (!type) throw configFault(`missing tank type: ${tank.typeId}`);
  return { tank, type };
}

function fishTankCompatibility(
  tx: CommandTx, speciesId: Id, weightG: number, type: DeepReadonly<ConfigSnapshot['tanks'][string]>,
): ErrorCode | undefined {
  const species = requiredDef(tx.config.species, speciesId, 'aquarium species');
  if (species.waterType !== type.waterType) return 'TANK_INCOMPATIBLE';
  if (species.waterType === 'SPECIAL') {
    const allowed = new Set(type.allowedTags);
    if (!species.compatibilityTags.some((tag) => allowed.has(tag))) return 'TANK_INCOMPATIBLE';
  }
  if (weightG > type.maxWeightG) return 'TANK_INCOMPATIBLE';
  return undefined;
}

function tankUsedSpace(tx: CommandTx, tankId: Id, excludeFishId?: Id): bigint {
  let used = 0n;
  for (const fish of Object.values(tx.state.fish)) {
    if (fish.owner.kind !== 'TANK' || fish.owner.tankId !== tankId || fish.id === excludeFishId) continue;
    used += tankSpaceForFish(tx.config, fish);
  }
  return used;
}

function cmdBuyTank(tx: CommandTx, command: Extract<Command, { type: 'BUY_TANK' }>): void {
  const type = own(tx.config.tanks, command.typeId);
  if (!type) throw commandFault('NOT_FOUND', `missing tank type: ${command.typeId}`);
  if (!evaluatePersistentCondition(type.condition, tx.state, tx.config)) {
    throw commandFault('LOCKED', 'the tank type conditions are not met');
  }
  const slotTier = requiredDef(tx.config.slots, tx.state.slotTierId, 'slot tier');
  if (!Number.isSafeInteger(slotTier.capacity) || slotTier.capacity < 1) throw configFault('invalid slot capacity');
  if (command.slot > slotTier.capacity) throw commandFault('NO_TANK_SLOT', 'the slot exceeds the current slot capacity');
  if (Object.values(tx.state.tanks).some((tank) => tank.slot === command.slot)) {
    throw commandFault('NO_TANK_SLOT', 'the target slot is occupied');
  }
  if (!isNat(type.priceGold)) throw configFault('invalid tank price');
  const cost = natToBigInt(type.priceGold);
  requireGold(tx, cost);
  if (cost > 0n) spend(tx, cost, 'TANK');
  const tankId = `${tx.state.saveEpoch}:tank:${tx.state.nextObjectSeq}`;
  tx.state.nextObjectSeq = addNat(tx.state.nextObjectSeq);
  tx.state.tanks[tankId] = { id: tankId, typeId: type.id, slot: command.slot };
  tx.objectIds.add(tankId);
  tx.changed = true;
}

function cmdUpgradeTank(tx: CommandTx, command: Extract<Command, { type: 'UPGRADE_TANK' }>): void {
  const { tank, type: currentType } = tankTypeFor(tx, command.tankId);
  const target = own(tx.config.tanks, command.typeId);
  if (!target) throw commandFault('NOT_FOUND', `missing tank type: ${command.typeId}`);
  if (!target.upgradeFromIds.includes(currentType.id)) {
    throw commandFault('LOCKED', 'the target type cannot be upgraded from the current type');
  }
  if (!evaluatePersistentCondition(target.condition, tx.state, tx.config)) {
    throw commandFault('LOCKED', 'the tank type conditions are not met');
  }
  const occupants = Object.values(tx.state.fish).filter(
    (fish) => fish.owner.kind === 'TANK' && fish.owner.tankId === tank.id);
  let used = 0n;
  for (const fish of occupants) {
    if (fishTankCompatibility(tx, fish.speciesId, fish.weightG, target) !== undefined) {
      throw commandFault('TANK_INCOMPATIBLE', 'an existing fish is not compatible with the target tank');
    }
    used += tankSpaceForFish(tx.config, fish);
  }
  if (used > natToBigInt(target.spaceUnits)) {
    throw commandFault('TANK_FULL', 'the existing fish exceed the target tank space');
  }
  if (!isNat(target.priceGold)) throw configFault('invalid tank price');
  const cost = natToBigInt(target.priceGold);
  requireGold(tx, cost);
  if (cost > 0n) spend(tx, cost, 'TANK');
  tank.typeId = target.id;
  tx.objectIds.add(tank.id);
  tx.changed = true;
}

function cmdMoveFish(tx: CommandTx, command: Extract<Command, { type: 'MOVE_FISH' }>): void {
  const fish = own(tx.state.fish, command.fishId);
  if (!fish) throw commandFault('NOT_FOUND', `fish is not held: ${command.fishId}`);
  const destination = command.destination;
  if (destination.kind === 'PENDING') throw commandFault('INVALID_ARGUMENT', 'fish cannot be moved to PENDING by the player');
  if (sameOwner(fish.owner, destination)) throw commandFault('NO_CHANGE', 'the fish already has this owner');
  if (destination.kind === 'WAREHOUSE') {
    const tier = requiredDef(tx.config.warehouse, tx.state.warehouseTierId, 'warehouse tier');
    if (!Number.isSafeInteger(tier.capacity) || tier.capacity < 1) throw configFault('invalid warehouse capacity');
    if (warehouseCount(tx.state) + 1 > tier.capacity) throw commandFault('WAREHOUSE_FULL', 'the warehouse is full');
    fish.owner = { kind: 'WAREHOUSE' };
  } else {
    const { type } = tankTypeFor(tx, destination.tankId);
    if (fishTankCompatibility(tx, fish.speciesId, fish.weightG, type) !== undefined) {
      throw commandFault('TANK_INCOMPATIBLE', 'the fish is not compatible with the tank');
    }
    const used = tankUsedSpace(tx, destination.tankId, fish.id);
    if (used + tankSpaceForFish(tx.config, fish) > natToBigInt(type.spaceUnits)) {
      throw commandFault('TANK_FULL', 'the tank has no space for the fish');
    }
    fish.owner = { kind: 'TANK', tankId: destination.tankId };
  }
  tx.fishIds.add(fish.id);
  tx.changed = true;
}

// ---------------------------------------------------------------------------
// CMD19 and the reward cascade.
// ---------------------------------------------------------------------------

function cmdBeginAd(): never {
  // Advertising request creation, reward locking and callbacks belong to IF-010.
  // Core never fabricates an ad request; the application layer intercepts this
  // command through its injected advertising coordinator.
  throw commandFault('AD_UNAVAILABLE', 'advertising is coordinated by the application layer');
}

/** Dispatches one validated command on a fresh candidate; failures discard it. */
function apply(input: Readonly<GameState>, command: Command, versions: VersionResolver):
  { state: GameState; reply: Omit<CommandReply, 'revision'>; mustCommit: boolean } {
  const candidate = copyState(input);
  const config = requireVersion(versions, candidate.version);
  const operationId = `${candidate.saveEpoch}:command:${input.stateRevision}`;
  const rewardContext: RewardContext = {
    state: candidate, snapshot: input, config, current: config,
    operationId, persistentOnly: true,
    notices: [], eventIds: [], goldEntries: [], claims: new Set(candidate.claims),
    goldDelta: 0n, xpTotal: 0n, mustCommit: false,
  };
  const rewards = new RewardProcessor(rewardContext);
  const tx: CommandTx = {
    state: candidate, input, config, versions, gold: 0n, rewards,
    fishIds: new Set(), objectIds: new Set(), notices: new Set(), overflow: [],
    changed: false,
  };

  switch (command.type) {
    case 'START_FISHING': cmdStartFishing(tx); break;
    case 'STOP_FISHING': cmdStopFishing(tx); break;
    case 'RESUME_FISHING': cmdResumeFishing(tx); break;
    case 'CHANGE_SELECTION': cmdChangeSelection(tx, command.selection); break;
    case 'CHANGE_REGION': cmdChangeSelection(tx, command.selection); break;
    case 'RESTORE_PREFERRED_BAIT': cmdRestorePreferredBait(tx); break;
    case 'SET_POLICIES': cmdSetPolicies(tx, command.policies); break;
    case 'ALLOCATE': cmdAllocate(tx, command.points); break;
    case 'RESET': cmdReset(tx, command.method); break;
    case 'BUY': cmdBuy(tx, command); break;
    case 'UNLOCK_REGION': cmdUnlockRegion(tx, command); break;
    case 'EXPAND_WAREHOUSE': cmdExpandWarehouse(tx, command); break;
    case 'EXPAND_TANK_SLOTS': cmdExpandTankSlots(tx, command); break;
    case 'SET_FISH_LOCK': cmdSetFishLock(tx, command); break;
    case 'SELL_FISH': cmdSellFish(tx, command); break;
    case 'BUY_TANK': cmdBuyTank(tx, command); break;
    case 'UPGRADE_TANK': cmdUpgradeTank(tx, command); break;
    case 'MOVE_FISH': cmdMoveFish(tx, command); break;
    case 'BEGIN_AD': cmdBeginAd(); break;
  }

  if (!tx.changed) throw commandFault('NO_CHANGE', 'the command has no effect');
  rewards.publish('INVENTORY_CHANGED', operationId);
  rewards.runDirectRewards();
  rewards.runCascade();
  rewards.closePityTargets();
  tx.gold += rewardContext.goldDelta;
  tx.overflow.push(...rewardContext.notices);
  validateFishing(candidate);
  validateAssets(candidate, config, config, versions);

  tx.state.stateRevision = addNat(tx.input.stateRevision);
  const reply: Omit<CommandReply, 'revision'> = {
    changed: true,
    goldDelta: tx.gold.toString(),
    fishIds: [...tx.fishIds].sort(),
    objectIds: [...tx.objectIds].sort(),
    notices: [...tx.notices].sort(),
    ...(tx.overflow.length === 0 ? {} : { baitOverflow: tx.overflow.map((notice) => ({ ...notice })) }),
  };
  return { state: candidate, reply, mustCommit: true };
}

export const applyCommand: EngineApi['applyCommand'] = (state, command, versions) => {
  try {
    const validated = validateCommand(command);
    return { ok: true, data: apply(state, validated, versions) };
  } catch (error) {
    if (error instanceof CoreFault) {
      return { ok: false, error: { code: error.code, detail: error.detail ?? error.message, retryable: false } };
    }
    return {
      ok: false,
      error: { code: 'INVARIANT_VIOLATION', detail: 'command failed to produce a safe candidate', retryable: false },
    };
  }
};
