import type { ConfigSnapshot, GameState, GoldEntry, VersionResolver } from '@idle-fishing/contracts';
import { isNat, natToBigInt } from '../math/nat.ts';
import { coreModels } from '../models/index.ts';
import { own } from '../models/invariants.ts';
import { recordScopeKeys } from './catch-facts.ts';
import { baitReservation } from './start.ts';
import { requireVersion, sameVersion } from './state.ts';
import { invalid } from './terminal.ts';

function amount(value: unknown): bigint {
  if (!isNat(value)) invalid('invalid settlement Nat');
  return natToBigInt(value);
}

const grammage = (value: number) => Number.isSafeInteger(value) && value > 0;
const unique = (ids: readonly string[]) =>
  ids.every((id) => typeof id === 'string' && id.length > 0) && new Set(ids).size === ids.length;

export interface AssetValidationOptions {
  /**
   * Internal historical-compatibility probe: keep every per-entry rule but skip
   * the retained-tail order/closure checks. Formal candidates always use the
   * default strict mode; only legacy-save recognition may call the structural mode.
   */
  readonly ledgerTail?: boolean;
}

export function validateAssets(
  state: GameState, current: ConfigSnapshot, locked: ConfigSnapshot, versions: VersionResolver,
  options: AssetValidationOptions = {},
): number {
  amount(state.gold);
  const ledgerIds = state.ledger.map(({ id }) => id);
  if (!unique(ledgerIds)) invalid('duplicate or invalid gold ledger identity');
  for (const entry of state.ledger) {
    if (typeof entry.delta !== 'string' || !/^(0|-?[1-9][0-9]*)$/.test(entry.delta) ||
        amount(entry.balanceAfter) - BigInt(entry.delta) < 0n ||
        !Number.isSafeInteger(entry.at) || entry.at < 0 || entry.at > state.cursorMs ||
        (entry.reason === 'AUTO_SALE' && !entry.autoSale?.fishId)) invalid('invalid retained gold ledger entry');
  }
  if (options.ledgerTail !== false) {
    for (let index = 1; index < state.ledger.length; index += 1) {
      const previous = state.ledger[index - 1];
      const entry = state.ledger[index];
      if (entry.at < previous.at ||
          BigInt(previous.balanceAfter) + BigInt(entry.delta) !== BigInt(entry.balanceAfter)) {
        invalid('inconsistent retained gold ledger sequence');
      }
    }
    if (state.ledger.length > 0 && state.ledger[state.ledger.length - 1].balanceAfter !== state.gold) {
      invalid('retained gold ledger does not close at the current balance');
    }
  }
  const level = amount(state.level);
  if (level < 1n || amount(state.xpInLevel) > amount(state.totalXp) ||
      amount(state.unspentPoints) + Object.values(state.allocated).reduce((sum, value) => sum + amount(value), 0n) !==
        amount(state.totalPointsGranted)) invalid('invalid experience or allocated-point balance');
  for (const value of [...Object.values(state.stats.counts), ...Object.values(state.stats.failureCounts), ...Object.values(state.pity)]) {
    amount(value);
  }
  if (!['STOP', 'SELL_NEW', 'SMART_SELL'].includes(state.fishing.policies.overflow)) invalid('invalid warehouse overflow policy');
  for (const ids of [state.claims, state.ownedRods, state.ownedLines, state.ownedReusableBaits,
    state.discoveries, state.achievements, state.cosmetics, state.unlockedRegions, state.discoveredPositions]) {
    if (!unique(ids)) invalid('duplicate or invalid permanent identity');
  }
  if (state.ownedRods.some((id) => !own(current.rods, id) && !own(locked.rods, id)) ||
      state.ownedLines.some((id) => !own(current.lines, id) && !own(locked.lines, id)) ||
      state.ownedReusableBaits.some((id) => (own(current.baits, id) ?? own(locked.baits, id))?.kind !== 'REUSABLE')) {
    invalid('missing owned equipment definition');
  }

  const stockLimit = amount(current.inventory.baitStockLimit);
  const baitIds = new Set(Object.keys(state.baitStock));
  const target = state.ads.request?.target;
  if (target?.kind === 'BAIT') baitIds.add(target.baitId);
  for (const id of baitIds) {
    if ((own(current.baits, id) ?? own(locked.baits, id))?.kind !== 'CONSUMABLE' ||
        amount(own(state.baitStock, id) ?? '0') + baitReservation(state, id) > stockLimit) invalid('invalid bait stock or reservation');
  }

  const fishArchives = new Map<string, GameState['archives'][string]>();
  const archiveVersions = new Set<string>();
  for (const [id, archive] of Object.entries(state.archives)) {
    if (archive.id !== id || fishArchives.has(archive.fish.id) || !archive.fish.id ||
        !grammage(archive.fish.weightG) || !Number.isSafeInteger(archive.catchAt) ||
        archive.catchAt < archive.fish.biteAt || archive.catchAt > state.cursorMs) invalid('invalid catch archive identity');
    if (archive.importantEventIds !== undefined && !unique(archive.importantEventIds)) {
      invalid('invalid important event association');
    }
    if (archive.acquiredSpecialRodIds !== undefined && !unique(archive.acquiredSpecialRodIds)) {
      invalid('invalid special rod association');
    }
    const key = JSON.stringify(archive.cast.version);
    if (!archiveVersions.has(key)) {
      requireVersion(versions, archive.cast.version);
      archiveVersions.add(key);
    }
    fishArchives.set(archive.fish.id, archive);
  }
  const tier = own(current.warehouse, state.warehouseTierId);
  if (!tier || !Number.isSafeInteger(tier.capacity) || tier.capacity < 1) invalid('invalid warehouse tier');
  let warehouse = 0;
  let pending = 0;
  for (const [id, fish] of Object.entries(state.fish)) {
    const archive = fishArchives.get(id);
    if (id !== fish.id || !archive || archive.id !== fish.archiveId || archive.fish.speciesId !== fish.speciesId ||
        archive.fish.grade !== fish.grade || archive.fish.colorId !== fish.colorId || archive.fish.weightG !== fish.weightG ||
        archive.rarityAtCatch !== fish.rarityAtCatch || archive.catchAt !== fish.catchAt) invalid('fish and catch archive do not agree');
    switch (fish.owner.kind) {
      case 'WAREHOUSE': warehouse++; break;
      case 'PENDING': pending++; break;
      case 'TANK': if (!own(state.tanks, fish.owner.tankId)) invalid('fish is assigned to a missing tank'); break;
      default: invalid('invalid fish owner');
    }
  }
  if (warehouse > tier.capacity || pending > 1) invalid('warehouse or pending fish capacity exceeded');

  function archiveInScope(fishId: string, weight: number, scope: string): boolean {
    const archive = fishArchives.get(fishId);
    return archive !== undefined && archive.fish.weightG === weight &&
      recordScopeKeys(archive.fish, archive.cast.selection.regionId).includes(scope);
  }
  for (const [scope, record] of Object.entries(state.records)) {
    if (scope !== record.scopeKey || !grammage(record.minG) || !grammage(record.maxG) || record.minG > record.maxG ||
        amount(record.maxTies) < 1n || amount(record.minTies) < 1n ||
        !archiveInScope(record.minFishId, record.minG, scope) || !archiveInScope(record.maxFishId, record.maxG, scope)) {
      invalid('invalid record or record archive reference');
    }
  }
  for (const entry of state.recordHistory) {
    const archive = own(state.archives, entry.archiveId);
    if (!archive || !own(state.records, entry.scopeKey) || archive.catchAt !== entry.at ||
        !recordScopeKeys(archive.fish, archive.cast.selection.regionId).includes(entry.scopeKey) ||
        (entry.kind !== 'MIN' && entry.kind !== 'MAX')) invalid('invalid record history reference');
  }
  for (const [id, entry] of Object.entries(state.discoveryLog)) {
    if (!state.discoveries.includes(id) || !entry.sourceId ||
        (entry.archiveId !== undefined && !own(state.archives, entry.archiveId))) invalid('invalid discovery archive reference');
  }
  return pending;
}

export function validateSettlementGold(input: Readonly<GameState>, result: GameState, entries: readonly GoldEntry[], expected: bigint) {
  let balance = amount(input.gold);
  let sum = 0n;
  for (const entry of entries) {
    const delta = amount(entry.delta);
    balance += delta;
    sum += delta;
    if (entry.balanceAfter !== balance.toString() || entry.at !== input.cursorMs ||
        entry.attemptId !== input.fishing.attempt?.id ||
        (entry.reason === 'AUTO_SALE' && !entry.autoSale.fishId)) invalid('invalid settlement gold entry');
  }
  if (sum !== expected || balance !== amount(result.gold) ||
      amount(result.stats.counts.goldIn) !== amount(input.stats.counts.goldIn) + sum ||
      result.stats.counts.goldOut !== input.stats.counts.goldOut) invalid('settlement gold and ledger do not reconcile');
}

export function validateLevelRemainder(state: GameState, locked: ConfigSnapshot, current: ConfigSnapshot, xpGranted: bigint) {
  if ((xpGranted > 0n || sameVersion(current.version, locked.version)) &&
      coreModels.grantXp(state, '0', locked).levels !== '0') invalid('unapplied experience level');
}
