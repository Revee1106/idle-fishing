/**
 * BE-008 R1-03: internal advertising policy shared by the read projection and
 * the BEGIN_AD entry. Pure reads only: no clock, SDK, network, RNG, save or
 * quota side effects. The platform capability itself is projected by the
 * injected AdCoordinator.isAvailable (IF-010 provides the real one).
 */
import type { ConfigSnapshot, GameState, Nat } from '@idle-fishing/contracts';
import { baitReservation } from '@idle-fishing/game-core/engine';
import { evaluatePersistentCondition } from '@idle-fishing/game-core/models';
import { isNat, natFromBigInt, natToBigInt } from '@idle-fishing/game-core/math';
import { fail, type Failure } from './ports.ts';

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
