import type {
  CatchArchive, ConfigSnapshot, FishInstance, FishPredicate, FishRule, GameState, GoldEntry, Id, Nat,
  OfflineSession, Policies,
} from '@idle-fishing/contracts';
import { CoreFault } from '../faults.ts';
import { natToBigInt } from '../math/nat.ts';
import { coreModels } from '../models/index.ts';
import { configFault, requiredDef } from '../models/invariants.ts';
import { fishInstance } from './catch-facts.ts';
import { addNat, recordGold } from './gold.ts';

export function matchesPredicate(predicate: FishPredicate, fish: FishInstance): boolean {
  switch (predicate.type) {
    case 'SPECIES': return predicate.ids.includes(fish.speciesId);
    case 'COLOR': return predicate.ids.includes(fish.colorId);
    case 'RARITY': return predicate.values.includes(fish.rarityAtCatch);
    case 'GRADE': return predicate.values.includes(fish.grade);
    case 'WEIGHT':
      return (predicate.minG === undefined || fish.weightG >= predicate.minG) &&
        (predicate.maxG === undefined || fish.weightG <= predicate.maxG);
    case 'FIRST_SPECIES': return fish.flags.firstSpecies;
    case 'FIRST_REGION': return fish.flags.firstRegion;
    case 'FIRST_COLOR': return fish.flags.firstColor;
    case 'NEW_RECORD': return fish.flags.newRecord;
    default: throw configFault('unknown fish predicate');
  }
}

function matchesAny(rules: readonly FishRule[], fish: FishInstance): boolean {
  return rules.some((rule) => rule.enabled && matchesPredicate(rule.predicate, fish));
}

/** manualLocked or retain wins over every sell rule in the current policies. */
export function protectedFish(fish: FishInstance, policies: Policies): boolean {
  return fish.manualLocked || matchesAny(policies.retain, fish);
}

export function saleValue(fish: Pick<FishInstance, 'speciesId' | 'weightG' | 'colorId'>, config: ConfigSnapshot): Nat {
  return coreModels.salePrice(fish, config);
}

function compareCandidates(a: FishInstance, b: FishInstance, priceOf: (fish: FishInstance) => Nat): number {
  const pa = natToBigInt(priceOf(a));
  const pb = natToBigInt(priceOf(b));
  if (pa !== pb) return pa < pb ? -1 : 1;
  if (a.catchAt !== b.catchAt) return a.catchAt < b.catchAt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export interface OwnershipContext {
  readonly state: GameState;
  readonly current: ConfigSnapshot;
  readonly attemptId: Id;
  readonly session?: OfflineSession;
  readonly onSale?: (entry: GoldEntry) => void;
}

export interface OwnershipResult {
  readonly pending: boolean;
  readonly goldDelta: bigint;
}

function sell(ctx: OwnershipContext, fish: FishInstance, origin: 'NEW_CATCH' | 'WAREHOUSE_CLEANUP'): bigint {
  const price = saleValue(fish, ctx.current);
  const entry = recordGold(ctx.state, {
    delta: natToBigInt(price), reason: 'AUTO_SALE', config: ctx.current,
    attemptId: ctx.attemptId, session: ctx.session,
    autoSale: { origin, fishId: fish.id },
  });
  ctx.onSale?.(entry);
  if (ctx.session && origin === 'NEW_CATCH') {
    ctx.session.acc.newFishAutoSaleGold = addNat(ctx.session.acc.newFishAutoSaleGold, natToBigInt(price));
  }
  return natToBigInt(price);
}

/**
 * Doc 18 §7 ownership decision. The new catch joins warehouse overflow only
 * after retain/sell classification and is compared against legal old fish with
 * the current pricing configuration.
 */
export function assignCatch(ctx: OwnershipContext, archive: CatchArchive): OwnershipResult {
  const { state, current } = ctx;
  const policies = state.fishing.policies;
  const tier = requiredDef(current.warehouse, state.warehouseTierId, 'warehouse tier');
  if (!Number.isSafeInteger(tier.capacity) || tier.capacity < 1) throw configFault('invalid warehouse capacity');

  const incoming = fishInstance(archive, { kind: 'WAREHOUSE' });
  const candidates = Object.values(state.fish).filter(({ owner }) => owner.kind === 'WAREHOUSE');
  const capacity = tier.capacity;
  const protectedCatch = protectedFish(incoming, policies);

  if (!protectedCatch && matchesAny(policies.sell, incoming)) {
    return { pending: false, goldDelta: sell(ctx, incoming, 'NEW_CATCH') };
  }
  if (candidates.length < capacity) {
    state.fish[incoming.id] = incoming;
    return { pending: false, goldDelta: 0n };
  }

  function warehouseCatch(): OwnershipResult {
    state.fish[incoming.id] = incoming;
    return { pending: false, goldDelta: 0n };
  }
  function pendingCatch(): OwnershipResult {
    if (Object.values(state.fish).some(({ owner }) => owner.kind === 'PENDING')) {
      throw new CoreFault('INVARIANT_VIOLATION', 'more than one pending fish');
    }
    incoming.owner = { kind: 'PENDING' };
    state.fish[incoming.id] = incoming;
    return { pending: true, goldDelta: 0n };
  }

  if (policies.overflow === 'STOP') return pendingCatch();
  if (policies.overflow === 'SELL_NEW') {
    if (protectedCatch) return pendingCatch();
    return { pending: false, goldDelta: sell(ctx, incoming, 'NEW_CATCH') };
  }

  const legalOld = candidates.filter((fish) => !protectedFish(fish, policies));
  if (protectedCatch) {
    if (legalOld.length === 0) return pendingCatch();
    const victim = legalOld.reduce((best, fish) => compareCandidates(best, fish, (item) => saleValue(item, current)) <= 0 ? best : fish);
    const gold = sell(ctx, victim, 'WAREHOUSE_CLEANUP');
    delete state.fish[victim.id];
    return { ...warehouseCatch(), goldDelta: gold };
  }

  const pool = [...legalOld, incoming];
  const victim = pool.reduce((best, fish) => compareCandidates(best, fish, (item) => saleValue(item, current)) <= 0 ? best : fish);
  if (victim.id === incoming.id) {
    return { pending: false, goldDelta: sell(ctx, incoming, 'NEW_CATCH') };
  }
  const gold = sell(ctx, victim, 'WAREHOUSE_CLEANUP');
  delete state.fish[victim.id];
  return { ...warehouseCatch(), goldDelta: gold };
}
