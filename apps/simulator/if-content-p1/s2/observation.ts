import assert from 'node:assert/strict';
import { createFishingEngine, createProductionFishingEngine } from '@idle-fishing/game-core/engine';
import type {
  AdvanceContext, AdvanceResult, AttemptSettlement, BaitOverflowNotice, CommitResult, EngineApi, GameState, GoldEntry, Nat,
  Result, VersionResolver,
} from '@idle-fishing/contracts';
import { canonicalHash } from './r1/cp1/hash.ts';

export type Evidence = (event: object) => void;

export interface MonitorOptions {
  /** CP1: include canonical full-state hashes on settlement candidates. */
  hashStates?: boolean;
  /** CP1: current outer engine-call id, used to bind settlements to their advance checkpoint. */
  callId?: () => number | undefined;
  /** CP1/R2: persist the immutable pre-settle input state so every settlement can be replayed alone. */
  captureSettleInput?: boolean;
  /** Test seam: replace the production settlement with a controlled stub (never used by real runs). */
  settle?: (input: Readonly<GameState>, attemptId: string, versions: VersionResolver) =>
    Result<{ state: GameState; settlement: AttemptSettlement; mustCommit: boolean; baitOverflow?: readonly BaitOverflowNotice[] }>;
  /**
   * Test seam: replace the whole advance machinery with a controlled stub that may call the
   * provided settlement hook directly. Real runs never pass this; the hook path itself is real.
   */
  advance?: (input: Readonly<GameState>, target: number, context: AdvanceContext,
    settle: (input: Readonly<GameState>, attemptId: string, versions: VersionResolver) =>
      Result<{ state: GameState; settlement: AttemptSettlement; mustCommit: boolean; baitOverflow?: readonly BaitOverflowNotice[] }>) => Result<AdvanceResult>;
}

export interface SettleInputFacts {
  attemptId: string;
  seq: string;
  cast: unknown;
  level: string;
  work: unknown;
  activeElapsedMs: number;
  cursorMs: number;
  /** Canonical JSON of the exact input state at the settlement boundary. */
  snapshotJson?: string;
}

function nat(value: string): bigint {
  assert.match(value, /^(0|[1-9][0-9]*)$/);
  return BigInt(value);
}

export function assets(state: Readonly<GameState>) {
  return {
    at: state.cursorMs, stateRevision: state.stateRevision, seq: state.lastClientCommandSeq,
    gold: state.gold, goldIn: state.stats.counts.goldIn, goldOut: state.stats.counts.goldOut,
    xp: state.totalXp, level: state.level, terminal: state.fishing.lastTerminalAttemptSeq,
    activeMs: state.stats.counts.fishingMs, attempts: state.stats.counts.attempts,
    baitUsed: state.stats.counts.baitUsed, baitStock: { ...state.baitStock },
    points: state.totalPointsGranted, unspent: state.unspentPoints, allocated: { ...state.allocated },
    claims: state.claims.length, fish: Object.keys(state.fish).length,
    warehouseTier: state.warehouseTierId, phase: state.fishing.phase, pause: state.fishing.pauseReason,
    selection: { ...state.fishing.selection },
  };
}

type Boundary = ReturnType<typeof assets> & { lastGold?: string };

function boundary(state: Readonly<GameState>): Boundary {
  return { ...assets(state), lastGold: state.ledger.at(-1)?.id };
}

export function cashBetween(from: Boundary, to: Readonly<GameState>): GoldEntry[] {
  const tail = to.ledger;
  // Each call covers one settlement, one command, or the interval between two production settlement callbacks.
  // Requiring the preceding boundary entry prevents silent truncation even when missing entries net to zero.
  const previous = from.lastGold === undefined ? -1 : tail.findLastIndex(entry => entry.id === from.lastGold);
  if (from.lastGold !== undefined) assert(previous >= 0, 'cash history crossed its observation boundary');
  const entries = tail.slice(previous + 1);
  let gold = nat(from.gold);
  let incoming = 0n;
  let outgoing = 0n;
  const ids = new Set<string>();
  for (const entry of entries) {
    assert(!ids.has(entry.id), 'duplicate cash entry');
    ids.add(entry.id);
    const delta = BigInt(entry.delta);
    gold += delta;
    assert.equal(gold, nat(entry.balanceAfter), entry.id);
    if (delta >= 0n) incoming += delta;
    else outgoing -= delta;
  }
  assert.equal(gold, nat(to.gold), 'cash balance');
  assert.equal(nat(from.goldIn) + incoming, nat(to.stats.counts.goldIn), 'incoming gold');
  assert.equal(nat(from.goldOut) + outgoing, nat(to.stats.counts.goldOut), 'outgoing gold');
  return entries;
}

export function monitor(write: Evidence, options: MonitorOptions = {}) {
  const production = createProductionFishingEngine();
  let event = 0;
  let confirmedEvent = 0;
  let settledEvent = 0;
  let confirmed: ReturnType<typeof assets> | undefined;
  let confirmedRevision: Nat | undefined;
  let latest: Readonly<GameState> | undefined;
  let terminals = 0;
  let totalAdvanced = 0;
  let maxEngineSliceTerminals = 0;
  let frontBoundary: number | undefined;
  let active: { boundary: Boundary; mode: string; settlements: number } | undefined;

  function observe(from: Boundary, state: Readonly<GameState>, origin: string, settlement?: AttemptSettlement,
    settleInput?: SettleInputFacts, beforeHash?: string, afterHash?: string,
    commit?: { mustCommit: boolean; baitOverflow?: unknown }) {
    const entries = cashBetween(from, state);
    const to = assets(state);
    const delta = nat(to.terminal) - nat(from.terminal);
    const xp = nat(to.xp) - nat(from.xp);
    const commandCancellation = ['STOP_FISHING', 'CHANGE_SELECTION', 'CHANGE_REGION'].includes(origin);
    assert.equal(delta, settlement || (commandCancellation && delta === 1n) ? 1n : 0n, 'terminal sequence');
    assert.equal(xp, nat(settlement?.xp ?? '0'), 'settlement XP');
    if (settlement) {
      assert.equal(BigInt(settlement.goldDelta), nat(to.gold) - nat(from.gold), 'settlement cash');
      assert.equal(settlement.at, state.cursorMs);
      assert(settleInput, 'settlement observation needs its input attempt facts');
      assert.equal(settleInput.attemptId, settlement.attemptId, 'settlement input identity');
    }
    assert.equal(Object.values(to.allocated).reduce((sum, points) => sum + nat(points), nat(to.unspent)), nat(to.points));
    assert(nat(to.points) >= nat(from.points));
    const archive = settlement?.fishId
      ? Object.values(state.archives).find(item => item.fish.id === settlement.fishId)
      : undefined;
    const fish = settlement?.fishId ? state.fish[settlement.fishId] : undefined;
    terminals += Number(delta);
    if (entries.length || delta > 0n || to.phase !== from.phase || to.pause !== from.pause ||
        to.attempts !== from.attempts || to.activeMs !== from.activeMs || !['ONLINE', 'OFFLINE', 'WORLD_ONLY'].includes(origin)) {
      const callId = options.callId?.();
      write({ kind: 'candidate', event: ++event, origin, before: from, after: to, entries,
        settlement, archive, fish, attempt: state.fishing.attempt, sessionId: state.offline?.id,
        epoch: state.saveEpoch,
        ...(callId === undefined ? {} : { engineCallId: callId }),
        ...(commit === undefined ? {} : { mustCommit: commit.mustCommit,
          ...(commit.baitOverflow === undefined ? {} : { baitOverflow: commit.baitOverflow }) }),
        ...(settleInput === undefined ? {} : { settleInput }),
        ...(beforeHash === undefined ? {} : { beforeStateSha256: beforeHash }),
        ...(afterHash === undefined ? {} : { afterStateSha256: afterHash }) });
    }
  }

  const settleHook = (input: Readonly<GameState>, attemptId: string, versions: VersionResolver) => {
    const slice = active;
    assert(slice, 'settlement outside an advance');
    observe(slice.boundary, input, slice.mode);
    const before = boundary(input);
    const attempt = input.fishing.attempt;
    const settleInput: SettleInputFacts | undefined = attempt === undefined ? undefined : {
      attemptId: attempt.id, seq: attempt.seq, cast: attempt.cast, level: attempt.cast.level,
      work: attempt.work, activeElapsedMs: attempt.activeElapsedMs, cursorMs: input.cursorMs,
      ...(options.captureSettleInput ? { snapshotJson: JSON.stringify(input) } : {}),
    };
    const beforeHash = options.hashStates ? canonicalHash(input) : undefined;
    const result = (options.settle ?? production.settleAttempt)(input, attemptId, versions);
    if (result.ok) {
      observe(before, result.data.state, 'SETTLEMENT', result.data.settlement, settleInput,
        beforeHash, options.hashStates ? canonicalHash(result.data.state) : undefined,
        { mustCommit: result.data.mustCommit, baitOverflow: result.data.baitOverflow });
      slice.boundary = boundary(result.data.state);
      slice.settlements++;
    }
    return result;
  };
  const advancing = createFishingEngine(settleHook);

  const engine: EngineApi = {
    ...production,
    tryStart(input, versions, permit) {
      const result = production.tryStart(input, versions, permit);
      if (result.ok) {
        latest = result.data;
        observe(boundary(input), result.data, 'TRY_START');
      }
      return result;
    },
    applyCommand(input, command, versions) {
      const from = boundary(input);
      const result = production.applyCommand(input, command, versions);
      if (result.ok) {
        latest = result.data.state;
        observe(from, latest, command.type);
        assert.equal(BigInt(result.data.reply.goldDelta), nat(latest.gold) - nat(from.gold));
      }
      return result;
    },
    advanceUntil(input, target, context) {
      assert(!active, 'reentrant advancement');
      const slice = { boundary: boundary(input), mode: context.mode, settlements: 0 };
      active = slice;
      try {
        const result = options.advance === undefined
          ? advancing.advanceUntil(input, target, context)
          : options.advance(input, target, context, settleHook);
        if (result.ok) {
          const { state, processedNodes, reachedTarget, mustCommit } = result.data;
          observe(slice.boundary, state, context.mode);
          latest = state;
          if (frontBoundary === target && reachedTarget && context.mode === 'ONLINE' && !context.allowStartAtTarget) {
            write({ kind: 'foreground-boundary', naturalAt: target, confirmedAt: confirmed?.at,
              latest: assets(state), lastConfirmed: confirmed });
            frontBoundary = undefined;
          }
          totalAdvanced++;
          maxEngineSliceTerminals = Math.max(maxEngineSliceTerminals, slice.settlements);
          if (context.mode !== 'ONLINE' || slice.settlements || mustCommit || !reachedTarget) {
            const priorTerminals = new Set(input.recentSettlements.map(item => item.attemptId));
            const priorLedger = new Set(input.ledger.map(item => item.id));
            write({ kind: 'advance', mode: context.mode, from: input.cursorMs, to: state.cursorMs, target,
              maxNodes: context.maxNodes, processedNodes, reachedTarget, mustCommit, settlements: slice.settlements,
              retainedNewTerminals: state.recentSettlements.filter(item => !priorTerminals.has(item.attemptId)).length,
              retainedNewCash: state.ledger.filter(item => !priorLedger.has(item.id)).length, session: state.offline });
          }
        } else {
          write({ kind: 'advance-error', mode: context.mode, from: input.cursorMs, target, error: result.error });
        }
        return result;
      } finally {
        active = undefined;
      }
    },
  };

  return {
    engine,
    beforeHide(at: number) { frontBoundary = at; },
    get latest() { return latest; },
    get confirmed() { return confirmed; },
    get revision() { return confirmedRevision; },
    get totals() { return { terminals, totalAdvanced, maxEngineSliceTerminals, candidateEvents: event, confirmedEvent }; },
    committed(state: Readonly<GameState>, expected: Nat | null, result: CommitResult) {
      if (result.kind !== 'COMMITTED') {
        write({ kind: 'unconfirmed', afterEvent: settledEvent, through: event, expected, epoch: state.saveEpoch,
          commitId: state.saveEpoch + ':rejected:' + String(expected ?? 'null') + ':' + event, result, candidate: assets(state) });
        settledEvent = event;
        return;
      }
      if (confirmedRevision !== undefined) assert.equal(expected, confirmedRevision, 'physical predecessor');
      const to = assets(state);
      assert.equal(nat(result.revision), nat(expected ?? '0') + 1n, 'physical revision');
      if (confirmed) {
        assert(nat(to.stateRevision) >= nat(confirmed.stateRevision), 'logical revision');
        assert(nat(to.xp) >= nat(confirmed.xp), 'confirmed XP');
        assert(nat(to.terminal) >= nat(confirmed.terminal), 'confirmed terminal');
        assert.equal(nat(confirmed.gold) + nat(to.goldIn) - nat(confirmed.goldIn) -
          (nat(to.goldOut) - nat(confirmed.goldOut)), nat(to.gold), 'confirmed cash continuity');
      }
      assert.equal(new Set(state.claims).size, state.claims.length, 'duplicate claims');
      assert(Object.values(state.fish).filter(item => item.owner.kind === 'PENDING').length <= 1, 'multiple pending fish');
      write({ kind: 'confirmed', afterEvent: settledEvent, through: event, epoch: state.saveEpoch,
        commitId: state.saveEpoch + ':commit:' + result.revision,
        expected, revision: result.revision, assets: to });
      confirmed = to;
      confirmedRevision = result.revision;
      confirmedEvent = event;
      settledEvent = event;
    },
  };
}
