/**
 * BE-008 R2-01: the single synchronous, pure advertising business
 * qualification shared by ReadApi.adOptions and ApplicationApi.BEGIN_AD.
 *
 * Only business eligibility is decided here. Run state, platform capability
 * and the active-request boundary stay with the application gates (R1-03).
 * Nothing in this module reads a clock, consumes RNG, writes state/quota or
 * touches the SDK/network/save ports.
 */
import type { AdTarget, ConfigSnapshot, ErrorCode, GameState, Nat } from '@idle-fishing/contracts';
import { baitReservation } from '@idle-fishing/game-core/engine';
import { evaluatePersistentCondition } from '@idle-fishing/game-core/models';
import { isNat, natFromBigInt, natToBigInt } from '@idle-fishing/game-core/math';
import { fail, type Failure } from './ports.ts';

/** Offline allowance tier lookup shared with the player projection. */
export function offlineAllowanceMs(level: Nat, config: ConfigSnapshot): number {
  let result = 0;
  for (const tier of config.offline.tiers) {
    if (natToBigInt(tier.minLevel) <= natToBigInt(level)) {
      result = Math.max(result, tier.allowanceMs);
    }
  }
  if (!Number.isSafeInteger(result) || result < 0) return 0;
  return result;
}

/** Quota usage for the current business day and quota group (read-only). */
export function adQuotaUsed(state: GameState, group: string): number {
  const entries = state.ads.usedByDay[state.ads.quotaDay];
  if (!entries) return 0;
  const value = entries[group];
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

/**
 * Legal premium-bait qualification (doc 19 §8.1): the bait must be a premium
 * CONSUMABLE with configured supply, unlocked for the player and normally
 * obtainable through an enabled offer in scope. Stock capacity is reported
 * separately by `baitAdCapacity`.
 */
export function baitAdQualification(
  state: GameState, config: ConfigSnapshot, baitId: string,
): Failure | null {
  const bait = config.baits[baitId];
  if (!bait) return fail('NOT_FOUND', 'the bait does not exist');
  if (bait.kind !== 'CONSUMABLE' || bait.adSupplyTier === undefined) {
    return fail('AD_UNAVAILABLE', 'the bait has no premium advertising supply');
  }
  if (config.ads.baitSupply[baitId] === undefined) {
    return fail('AD_UNAVAILABLE', 'the bait advertising supply is not configured');
  }
  if (!evaluatePersistentCondition(bait.useCondition, state, config)) {
    return fail('AD_UNAVAILABLE', 'the bait is not unlocked');
  }
  const currentRegion = state.fishing.selection.regionId;
  const obtainable = Object.values(config.offers).some((offer) =>
    offer.enabled && offer.item.kind === 'BAIT' && offer.item.id === baitId &&
    (offer.scopeRegionId === undefined || offer.scopeRegionId === currentRegion) &&
    evaluatePersistentCondition(offer.condition, state, config));
  if (!obtainable) return fail('AD_UNAVAILABLE', 'the bait is not normally obtainable');
  return null;
}

export interface BaitAdCapacity {
  /** Free stock units after reservations; <= 0 means the reward cannot enter. */
  readonly space: bigint;
  /** Locked reward preview: min(configured count, free space). */
  readonly granted: Nat;
}

export function baitAdCapacity(state: GameState, config: ConfigSnapshot, baitId: string): BaitAdCapacity {
  const supply = config.ads.baitSupply[baitId];
  const limit = natToBigInt(config.inventory.baitStockLimit);
  const stock = natToBigInt(state.baitStock[baitId] ?? '0');
  const reserved = baitReservation(state, baitId);
  const space = limit - stock - reserved;
  if (space <= 0n) return { space, granted: '0' };
  const count = supply !== undefined && isNat(supply.count) ? natToBigInt(supply.count) : 0n;
  return { space, granted: natFromBigInt(count < space ? count : space) };
}

export interface AdBusinessQualification {
  readonly available: boolean;
  readonly reason?: ErrorCode;
  /** Legal public reward preview (bait count, report lock value, extension ms). */
  readonly rewardPreview?: Nat;
}

function allocatedTotal(state: GameState): bigint {
  let total = 0n;
  for (const value of Object.values(state.allocated)) total += natToBigInt(value);
  return total;
}

/**
 * Business eligibility for one advertising target (doc 19 §8.1). Callers add
 * the runnable, platform-capability and active-request gates on top.
 */
export function adBusinessQualification(
  state: GameState, config: ConfigSnapshot, target: AdTarget,
): AdBusinessQualification {
  const ads = config.ads;
  switch (target.kind) {
    case 'SPEED': {
      if (!(ads.speedMultiplier > 1)) return { available: false, reason: 'AD_UNAVAILABLE' };
      if (adQuotaUsed(state, 'SPEED') >= ads.speedDailyLimit) return { available: false, reason: 'AD_LIMIT' };
      return { available: true };
    }
    case 'EXTENSION': {
      const room = Math.max(0, config.offline.maxMs -
        offlineAllowanceMs(state.level, config) - state.ads.nextOfflineExtensionMs);
      if (room <= 0) return { available: false, reason: 'AD_UNAVAILABLE' };
      if (adQuotaUsed(state, 'EXTENSION') >= ads.extensionDailyLimit) {
        return { available: false, reason: 'AD_LIMIT' };
      }
      return { available: true, rewardPreview: String(Math.min(ads.extensionMs, room)) };
    }
    case 'RESET': {
      if (allocatedTotal(state) === 0n) return { available: false, reason: 'AD_UNAVAILABLE' };
      if (adQuotaUsed(state, 'RESET') >= ads.resetDailyLimit) return { available: false, reason: 'AD_LIMIT' };
      return { available: true };
    }
    case 'GOLD': {
      const report = state.reports[target.reportId];
      if (!report) return { available: false, reason: 'NOT_FOUND' };
      if (report.adClaimed) return { available: false, reason: 'ALREADY_CLAIMED' };
      if (report.claimExpiresAt <= state.cursorMs) return { available: false, reason: 'AD_EXPIRED' };
      if (!isNat(report.adRewardGold) || natToBigInt(report.adRewardGold) === 0n) {
        return { available: false, reason: 'AD_UNAVAILABLE' };
      }
      return { available: true, rewardPreview: report.adRewardGold };
    }
    case 'BAIT': {
      const qualification = baitAdQualification(state, config, target.baitId);
      const preview = config.ads.baitSupply[target.baitId] === undefined
        ? undefined : baitAdCapacity(state, config, target.baitId).granted;
      if (qualification) {
        return {
          available: false, reason: qualification.error.code,
          ...(preview === undefined ? {} : { rewardPreview: preview }),
        };
      }
      const capacity = baitAdCapacity(state, config, target.baitId);
      if (capacity.space <= 0n) {
        return { available: false, reason: 'STOCK_LIMIT', rewardPreview: capacity.granted };
      }
      const supply = config.ads.baitSupply[target.baitId]!;
      if (adQuotaUsed(state, supply.quotaGroup) >= supply.dailyLimit) {
        return { available: false, reason: 'AD_LIMIT', rewardPreview: capacity.granted };
      }
      return { available: true, rewardPreview: capacity.granted };
    }
    default:
      return { available: false, reason: 'INVALID_ARGUMENT' };
  }
}
