import type { AutoSaleOrigin, ConfigSnapshot, GameState, GoldEntry, Id, Nat, OfflineSession } from '@idle-fishing/contracts';
import { CoreFault } from '../faults.ts';
import { natFromBigInt, natToBigInt } from '../math/nat.ts';
import { configFault } from '../models/invariants.ts';

export function addNat(value: Nat, amount = 1n): Nat {
  return natFromBigInt(natToBigInt(value) + amount);
}

export interface GoldRecordOptions {
  readonly delta: bigint;
  readonly reason: GoldEntry['reason'];
  readonly config: ConfigSnapshot;
  readonly attemptId?: Id;
  readonly session?: OfflineSession;
  readonly autoSale?: { origin: AutoSaleOrigin; fishId: Id };
}

export function trimLedger(state: GameState, config: ConfigSnapshot): void {
  const limit = config.inventory.maxLedgerEntries;
  if (!Number.isSafeInteger(limit) || limit < 1) throw configFault('invalid ledger limit');
  if (state.ledger.length > limit) {
    // The ledger is append-only; a stable sort by timestamp keeps the real
    // creation order for same-millisecond entries, so the retained suffix
    // remains balance-continuous (FR-006).
    state.ledger.sort((a, b) => a.at - b.at);
    state.ledger.splice(0, state.ledger.length - limit);
  }
}

/**
 * Apply one signed gold change to the candidate and append a trimmed ledger
 * entry. Settlement only produces non-negative deltas today, but the helper
 * enforces invariant I01 for every caller.
 */
export function recordGold(state: GameState, options: GoldRecordOptions): GoldEntry {
  const { delta, reason, config, attemptId, session, autoSale } = options;
  const balance = natToBigInt(state.gold) + delta;
  if (balance < 0n) throw new CoreFault('INVARIANT_VIOLATION', 'gold balance would become negative');
  if (reason === 'AUTO_SALE' && !autoSale) throw configFault('automatic sale entry requires its fish origin');

  const maxEntries = config.inventory.maxLedgerEntries;
  if (!Number.isSafeInteger(maxEntries) || maxEntries < 1) throw configFault('invalid ledger limit');
  const base = {
    id: `${state.saveEpoch}:gold:${state.nextObjectSeq}`,
    at: state.cursorMs,
    delta: delta.toString(),
    balanceAfter: natFromBigInt(balance),
    configVersion: config.version.configVersion,
    ...(attemptId === undefined ? {} : { attemptId }),
    ...(session === undefined ? {} : { sessionId: session.id }),
  };
  const entry: GoldEntry = reason === 'AUTO_SALE'
    ? { ...base, reason, autoSale: autoSale! }
    : { ...base, reason };

  state.gold = base.balanceAfter;
  state.nextObjectSeq = addNat(state.nextObjectSeq);
  if (delta >= 0n) {
    state.stats.counts.goldIn = natFromBigInt(natToBigInt(state.stats.counts.goldIn) + delta);
  } else {
    state.stats.counts.goldOut = natFromBigInt(natToBigInt(state.stats.counts.goldOut) - delta);
  }
  if (session) {
    if (delta >= 0n) session.acc.goldIn = natFromBigInt(natToBigInt(session.acc.goldIn) + delta);
    else session.acc.goldOut = natFromBigInt(natToBigInt(session.acc.goldOut) - delta);
  }
  state.ledger.push(entry);
  trimLedger(state, config);
  return entry;
}
