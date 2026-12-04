import type {
  Attempt, CastSnapshot, ConfigSnapshot, Dict, EngineApi, GameState, GoldEntry, Id, Nat, OfflineSession,
  Selection, VersionResolver,
} from '@idle-fishing/contracts';
import { projectEnvironment } from '../environment/index.ts';
import { CoreFault, invalidArgument } from '../faults.ts';
import { isNat, natFromBigInt, natToBigInt } from '../math/nat.ts';
import { coreModels, evaluatePersistentCondition, hasStructuralCandidate } from '../models/index.ts';
import { configFault, own, requiredDef } from '../models/invariants.ts';
import { copyState, pauseCandidate, requireVersion, selectionDefinitions } from './state.ts';

function add(value: Nat, amount = 1n): Nat {
  return natFromBigInt(natToBigInt(value) + amount);
}

function addTo(values: Dict<Nat>, key: Id, amount = 1n): void {
  values[key] = add(own(values, key) ?? '0', amount);
}

function checkSelectionReferences(state: GameState, pick: Selection, config: ConfigSnapshot): void {
  const { region, position, rod } = selectionDefinitions(config, pick);
  if ((region.hidden && !state.unlockedRegions.includes(region.id)) ||
      (position.hidden && !state.discoveredPositions.includes(position.id)) ||
      (rod.isSpecial && !state.ownedRods.includes(rod.id))) {
    throw configFault('selection refers to unavailable hidden content');
  }
}

export function baitReservation(state: GameState, baitId: Id): bigint {
  const request = state.ads.request;
  if (request?.target.kind !== 'BAIT' || request.target.baitId !== baitId) return 0n;
  const pending = request.status === 'CREATED' || request.status === 'SHOWING';
  if (!pending && request.status !== 'COMPLETED') return 0n;
  if (pending && request.expiresAt < state.cursorMs) return 0n;
  if (natToBigInt(request.seq) <= natToBigInt(state.ads.lastTerminalSeq) ||
      natToBigInt(request.seq) >= natToBigInt(state.ads.nextSeq) ||
      request.createdAt > state.cursorMs || request.expiresAt <= request.createdAt) {
    throw new CoreFault('INVARIANT_VIOLATION', 'invalid active bait reservation');
  }
  if (request.status === 'COMPLETED' &&
      (request.completedAt === undefined || request.completedAt < request.createdAt || request.completedAt > request.expiresAt)) {
    throw new CoreFault('INVARIANT_VIOLATION', 'invalid completion of a bait reservation');
  }
  const reserved = request.reward === undefined ? 0n : natToBigInt(request.reward);
  if (reserved === 0n) throw new CoreFault('INVARIANT_VIOLATION', 'active bait reservation has no reward');
  return reserved;
}

/** Frozen replenishment quote for the selected consumable bait (shared with CMD06). */
export function quoteBaitPurchase(state: GameState, selection: Selection, referenceGold: Nat, config: ConfigSnapshot) {
  const { replenish } = state.fishing.policies;
  if (!Number.isSafeInteger(replenish.batch) || replenish.batch < 1 || replenish.batch > config.inventory.maxBatch) {
    throw invalidArgument('replenish batch is outside the configured limit');
  }
  const list = Object.entries(config.offers).filter(([, offer]) =>
    offer.enabled && offer.item.kind === 'BAIT' && offer.item.id === selection.baitId);
  if (list.length > 1) throw configFault('more than one enabled offer for selected bait');
  const match = list[0];
  if (!match) return undefined;
  const [id, offer] = match;
  if (offer.id !== id) throw configFault('invalid bait offer reference');
  if (!isNat(offer.priceGold) || offer.priceGold === '0' || offer.priceGold !== referenceGold) {
    throw configFault('invalid consumable bait offer price');
  }
  if (offer.scopeRegionId !== undefined) {
    requiredDef(config.regions, offer.scopeRegionId, 'offer region');
    if (offer.scopeRegionId !== selection.regionId) return undefined;
  }
  if (!evaluatePersistentCondition(offer.condition, state, config)) return undefined;
  const space = natToBigInt(config.inventory.baitStockLimit) - baitReservation(state, selection.baitId);
  const quote = coreModels.replenishQuote(state.gold, replenish.reserveGold, '0', offer.priceGold,
    replenish.batch, natFromBigInt(space > 0n ? space : 0n));
  return quote.quantity === '0' ? undefined : quote;
}

function recordPurchase(
  state: GameState, attempt: Attempt, purchase: { quantity: Nat; cost: Nat }, config: ConfigSnapshot, session?: OfflineSession,
): void {
  const cost = natToBigInt(purchase.cost);
  const balanceAfter = add(state.gold, -cost);
  const maxEntries = config.inventory.maxLedgerEntries;
  if (!Number.isSafeInteger(maxEntries) || maxEntries < 1) throw configFault('invalid ledger limit');
  const entry: GoldEntry = {
    id: `${state.saveEpoch}:gold:${state.nextObjectSeq}`,
    at: state.cursorMs, delta: (-cost).toString(), balanceAfter,
    reason: 'BAIT_BUY', configVersion: config.version.configVersion, attemptId: attempt.id,
    ...(session ? { sessionId: session.id } : {}),
  };
  state.gold = balanceAfter;
  state.nextObjectSeq = add(state.nextObjectSeq);
  state.stats.counts.goldOut = add(state.stats.counts.goldOut, cost);
  state.ledger.push(entry);
  if (state.ledger.length > maxEntries) {
    state.ledger.sort((a, b) => a.at - b.at || (a.id === b.id ? 0 : a.id < b.id ? -1 : 1));
    state.ledger.splice(0, state.ledger.length - maxEntries);
  }
  if (session) {
    session.acc.goldOut = add(session.acc.goldOut, cost);
    addTo(session.acc.baitBought, attempt.cast.selection.baitId, natToBigInt(purchase.quantity));
  }
}

function recordDebit(state: GameState, cast: CastSnapshot, config: ConfigSnapshot, stock: Nat, session?: OfflineSession): void {
  const { baitId, rodId, lineId, regionId, positionId } = cast.selection;
  const { dayPhaseId, weatherId } = projectEnvironment(config, state, regionId).snapshot;
  state.baitStock[baitId] = add(stock, -1n);
  state.stats.counts.baitUsed = add(state.stats.counts.baitUsed);
  for (const [dimension, id] of [
    ['bait', baitId], ['rod', rodId], ['line', lineId], ['region', regionId], ['position', positionId],
    ['dayPhase', dayPhaseId], ['weather', weatherId],
  ]) {
    addTo(state.stats.dimensions, JSON.stringify(['baitUsed', dimension, id]));
  }
  if (session) {
    addTo(session.acc.baitUsed, baitId);
    session.acc.consumedBaitReferenceGold = add(session.acc.consumedBaitReferenceGold, natToBigInt(cast.baitReferenceGold));
  }
}

function isStartPermitted(state: Readonly<GameState>, permit: boolean, recordOffline: boolean): boolean {
  const fishing = state.fishing;
  if (!permit || !fishing.enabled || fishing.phase !== 'IDLE' || fishing.attempt || fishing.prepare) return false;
  const session = recordOffline ? state.offline : undefined;
  return !session || (state.cursorMs < session.deadline && (session.target === undefined || state.cursorMs <= session.target));
}

/** Run the start transaction on the engine's private candidate, which is discarded on error. */
export function startOnCandidate(state: GameState, versions: VersionResolver, permit: boolean, recordOffline = true): boolean {
  if (!isStartPermitted(state, permit, recordOffline)) return false;
  const fishing = state.fishing;
  const fish = Object.values(state.fish);
  if (fish.some(({ owner }) => owner.kind === 'PENDING')) return pauseCandidate(state, 'PENDING_FISH');

  const config = requireVersion(versions, state.version);
  if (fishing.policies.overflow === 'STOP') {
    const tier = requiredDef(config.warehouse, state.warehouseTierId, 'warehouse tier');
    if (!Number.isSafeInteger(tier.capacity) || tier.capacity < 1) throw configFault('invalid warehouse capacity');
    if (fish.filter(({ owner }) => owner.kind === 'WAREHOUSE').length >= tier.capacity) return pauseCandidate(state, 'WAREHOUSE_FULL');
  }
  let selection = { ...fishing.selection };
  checkSelectionReferences(state, selection, config);
  let admission = coreModels.admission(state, selection, config);
  if (!admission.allowed) return pauseCandidate(state, 'INVALID_CONFIG');
  if (!hasStructuralCandidate(selection, config)) return pauseCandidate(state, 'NO_BAIT');

  let bait = requiredDef(config.baits, selection.baitId, 'selected bait');
  let stock: Nat = '0';
  let purchase: ReturnType<typeof quoteBaitPurchase>;
  if (bait.kind === 'CONSUMABLE') {
    if (!isNat(bait.referenceGold) || bait.referenceGold === '0') {
      throw configFault('consumable bait reference value must be positive');
    }
    stock = own(state.baitStock, selection.baitId) ?? '0';
    if (natToBigInt(stock) === 0n) {
      const { replenish } = fishing.policies;
      purchase = replenish.enabled ? quoteBaitPurchase(state, selection, bait.referenceGold, config) : undefined;
      if (purchase) {
        stock = purchase.quantity;
      } else {
        if (replenish.onInsufficient !== 'FREE') return pauseCandidate(state, 'NO_BAIT');
        selection = { ...selection, baitId: config.initial.freeBaitId };
        bait = requiredDef(config.baits, selection.baitId, 'free fallback bait');
        if (bait.kind !== 'FREE' || bait.id !== selection.baitId) throw configFault('invalid free fallback bait');
        admission = coreModels.admission(state, selection, config);
        if (!admission.allowed || !hasStructuralCandidate(selection, config)) return pauseCandidate(state, 'NO_BAIT');
      }
    }
  }
  const seq = fishing.nextAttemptSeq;
  if (natToBigInt(seq) !== natToBigInt(fishing.lastTerminalAttemptSeq) + 1n) {
    throw new CoreFault('INVARIANT_VIOLATION', 'starting an attempt requires the preceding attempt to be terminal');
  }
  if (!Number.isSafeInteger(state.cursorMs) || state.cursorMs < 0 || natToBigInt(state.level) === 0n) {
    throw new CoreFault('INVARIANT_VIOLATION', 'invalid cast time or player level');
  }
  const id = `${state.saveEpoch}:attempt:${seq}`;
  const rod = requiredDef(config.rods, selection.rodId, 'cast rod');
  const cast: CastSnapshot = {
    selection, version: { ...config.version }, stats: coreModels.effectiveStats(config.attributes.initial, state.allocated, rod.statBonus),
    level: state.level, requiredLineM: admission.requiredLineM, baitReferenceGold: bait.kind === 'CONSUMABLE' ? bait.referenceGold : '0',
    startedAt: state.cursorMs,
  };
  const attempt: Attempt = {
    id, seq, cast, phase: 'CASTING', baitDebitKey: JSON.stringify(['bait', id]), activeElapsedMs: 0, settled: false,
    work: { done: '0', required: coreModels.castWork(cast, config), activeMs: 0, emptyMs: 0 },
  };
  const session = recordOffline && state.offline && state.offline.startedAt <= state.cursorMs ? state.offline : undefined;
  if (purchase) recordPurchase(state, attempt, purchase, config, session);
  if (bait.kind === 'CONSUMABLE') recordDebit(state, cast, config, stock, session);
  fishing.selection = { ...selection };
  fishing.attempt = attempt;
  fishing.phase = 'CASTING';
  fishing.nextAttemptSeq = add(seq);
  state.stats.counts.attempts = add(state.stats.counts.attempts);
  if (session) session.acc.attempts = add(session.acc.attempts);
  return true;
}

export const tryStart: EngineApi['tryStart'] = (state, versions, permit) => {
  try {
    const candidate = copyState(state);
    if (startOnCandidate(candidate, versions, permit)) candidate.stateRevision = add(candidate.stateRevision);
    return { ok: true, data: candidate };
  } catch (error) {
    if (error instanceof CoreFault) {
      return { ok: false, error: { code: error.code, detail: error.detail ?? error.message, retryable: false } };
    }
    return { ok: false, error: { code: 'INVARIANT_VIOLATION', detail: 'tryStart failed to produce a safe candidate', retryable: false } };
  }
};
