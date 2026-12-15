import assert from 'node:assert/strict';
import { createGameApplication } from '@idle-fishing/game-application';
import { createProductionFishingEngine } from '@idle-fishing/game-core/engine';
import type {
  ApplicationApi, AttemptSettlement, ClockProvider, Command, CommandEnvelope, CommitResult, EngineApi,
  GameState, GoldEntry, IdentityProvider, LoadResult, Nat, RecoveryResult, Result, SaveRepository,
} from '@idle-fishing/contracts';
import { unwrap } from './fixed.ts';

export type Seed = 89 | 1;
export type WriteEvent = (event: object) => void;
export const timeLimits = { naturalMs: 86_400_000, activeMs: 28_800_000, terminals: 2000, wallMs: 1_800_000 };
export const positionLimits = { naturalMs: 1_800_000, attempts: 20, wallMs: 300_000 };
export const stepMs = 1000;
export const openingMs = 600_000;

export class VirtualClock implements ClockProvider {
  now = 0;
  wallNowMs() { return this.now; }
  monotonicNowMs() { return this.now; }
  advance(ms: number) {
    assert(Number.isSafeInteger(ms) && ms >= 0 && Number.isSafeInteger(this.now + ms));
    this.now += ms;
  }
}

export class SimIdentity implements IdentityProvider {
  private count = 0;
  readonly seed: Seed;
  readonly prefix: string;
  constructor(seed: Seed, prefix = 's1.id') { this.seed = seed; this.prefix = prefix; }
  seed32() { return this.seed; }
  newId() { return this.prefix + '.' + ++this.count; }
}

type ValidMemorySave = Omit<Extract<LoadResult, { kind: 'VALID' }>, 'state'> & { state: GameState };

export class MemorySave implements SaveRepository {
  private epoch: string | undefined;
  private saved: ValidMemorySave | undefined;
  async beginEpoch(epoch: string): Promise<Result<void>> {
    assert(this.epoch === undefined || this.epoch === epoch);
    this.epoch = epoch;
    return { ok: true, data: undefined };
  }
  async load(): Promise<ValidMemorySave | { kind: 'EMPTY' }> {
    return this.saved ? structuredClone(this.saved) : { kind: 'EMPTY' };
  }
  async commit(state: Readonly<GameState>, expected: Nat | null): Promise<CommitResult> {
    assert.equal(state.saveEpoch, this.epoch);
    assert.equal(expected, this.saved?.revision ?? null);
    const revision = String(BigInt(expected ?? '0') + 1n);
    this.saved = {
      kind: 'VALID', epoch: state.saveEpoch, schemaVersion: 1, state: structuredClone(state),
      recovered: false, revision,
    };
    return { kind: 'COMMITTED', revision };
  }
  async recover(): Promise<RecoveryResult> {
    return { outcome: 'FAILED', reason: 'IO_UNAVAILABLE' };
  }
  async clear(): Promise<Result<void>> {
    return { ok: false, error: { code: 'UNSUPPORTED_FEATURE', retryable: false } };
  }
}

export function balances(state: Readonly<GameState>) {
  return {
    cursor: state.cursorMs, gold: state.gold, xp: state.totalXp, level: state.level,
    allocated: state.allocated, unspent: state.unspentPoints, pointsGranted: state.totalPointsGranted,
    baitStock: state.baitStock, claims: state.claims, counts: state.stats.counts,
    ownedRods: state.ownedRods, ownedLines: state.ownedLines, unlockedRegions: state.unlockedRegions,
    phase: state.fishing.phase, pause: state.fishing.pauseReason, selection: state.fishing.selection,
    terminal: state.fishing.lastTerminalAttemptSeq,
    fish: Object.keys(state.fish).length, activeMs: Number(state.stats.counts.fishingMs),
  };
}

export function observeEngine(write: WriteEvent) {
  const engine = createProductionFishingEngine();
  let latest: Readonly<GameState> | undefined;
  const settlements: AttemptSettlement[] = [];
  const ledger: GoldEntry[] = [];
  const trace = (kind: string, before: Readonly<GameState>, after: Readonly<GameState>, context: object) => {
    latest = after;
    const oldLedger = new Set(before.ledger.map(({ id }) => id));
    const entries = after.ledger.filter(({ id }) => !oldLedger.has(id));
    const oldTerminals = new Set(before.recentSettlements.map(({ attemptId }) => attemptId));
    const terminalEvents = after.recentSettlements.filter(({ attemptId }) => !oldTerminals.has(attemptId));
    ledger.push(...entries);
    settlements.push(...terminalEvents);
    const oldAttempt = before.fishing.attempt;
    const attempt = after.fishing.attempt;
    if (kind !== 'advance' || entries.length || terminalEvents.length ||
        before.fishing.lastTerminalAttemptSeq !== after.fishing.lastTerminalAttemptSeq ||
        before.fishing.phase !== after.fishing.phase || oldAttempt?.id !== attempt?.id) {
      const fish = terminalEvents.flatMap((item) => {
        const value = item.fishId && after.fish[item.fishId];
        const archive = value && after.archives[value.archiveId];
        return value && archive ? [{ value, archive }] : [];
      });
      write({
        kind, context, before: balances(before), after: balances(after), entries,
        settlements: terminalEvents, fish, attempt,
      });
    }
  };
  const observed: EngineApi = {
    ...engine,
    advanceUntil(state, target, context) {
      const result = engine.advanceUntil(state, target, context);
      if (result.ok) {
        const { processedNodes, reachedTarget, mustCommit } = result.data;
        trace('advance', state, result.data.state, {
          target, mode: context.mode, maxNodes: context.maxNodes, processedNodes, reachedTarget, mustCommit,
        });
      } else write({ kind: 'advance-error', cursor: state.cursorMs, target, error: result.error });
      return result;
    },
    applyCommand(state, command, versions) {
      const result = engine.applyCommand(state, command, versions);
      if (result.ok) trace('command-state', state, result.data.state, { command });
      return result;
    },
  };
  return { engine: observed, ledger, settlements, get state() { return latest; } };
}

export type Observer = ReturnType<typeof observeEngine>;

export function userControls(app: ApplicationApi, clock: VirtualClock, write: WriteEvent) {
  return {
    async dispatch(command: Command) {
      const metadata = app.read.commandMetadata();
      const envelope: CommandEnvelope = { seq: metadata.nextSeq, expectedRevision: metadata.revision, command };
      const reply = await app.dispatch(envelope);
      write({ kind: 'dispatch', at: clock.now, envelope, reply });
      return unwrap(reply, command.type);
    },
    async tick(delta: number) {
      clock.advance(delta);
      unwrap(await app.tick(), 'tick at ' + clock.now);
    },
  };
}

export async function newMemoryPlayer(
  versions: Parameters<typeof createGameApplication>[0]['versions'], seed: Seed, domain: string, write: WriteEvent,
) {
  const clock = new VirtualClock();
  const identity = new SimIdentity(seed);
  const observer = observeEngine(write);
  const save = new MemorySave();
  const app = createGameApplication({
    versions, save, clock, identity, engine: observer.engine, storageDomain: domain, usage: 'SIMULATOR',
  });
  const initialized = unwrap(await app.initialize(), 'initialize');
  assert.equal(initialized.state, 'RUNNING');
  const first = await save.load();
  assert(first.kind === 'VALID');
  return {
    app, clock, observer, initial: first.state, ...userControls(app, clock, write),
    get state() { return observer.state ?? first.state; },
  };
}
