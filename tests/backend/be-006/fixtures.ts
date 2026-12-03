import assert from 'node:assert/strict';
import type {
  Attempt, AttemptSettlement, ConfigSnapshot, CoreApi, EngineApi, GameState, OfflineSession, Result, VersionResolver,
} from '@idle-fishing/contracts';

export function unwrap<T>(result: Result<T>): T {
  assert.ok(result.ok, JSON.stringify(result));
  return result.data;
}

export function versionsFor(current: ConfigSnapshot, ...older: ConfigSnapshot[]): VersionResolver {
  return {
    current: () => current,
    get: (requested) => [current, ...older].find(({ version }) =>
      version.configVersion === requested.configVersion && version.schemaVersion === requested.schemaVersion &&
      version.engineVersion === requested.engineVersion),
    getManifest: () => undefined,
  };
}

export function offlineSession(startedAt: number, deadline: number): OfflineSession {
  return {
    id: 'fixture.offline', startedAt, allowanceMs: deadline - startedAt, deadline, settledUntil: startedAt, extensionMs: 0,
    acc: {
      fishingMs: 0, pausedMs: 0, lostMs: 0, attempts: '0', completedAttempts: '0', successes: '0',
      failures: { STRENGTH: '0', HOOK: '0', LINE_PHYSICAL: '0', ROD_PHYSICAL: '0', LINE_OPERATION: '0', ROD_OPERATION: '0' },
      empty: '0', replacement: '0', xp: '0', levels: '0', goldIn: '0', goldOut: '0', newFishAutoSaleGold: '0',
      consumedBaitReferenceGold: '0', fishValueGold: '0', baitUsed: {}, baitBought: {}, baitOverflow: {},
      highlightArchiveIds: [], discoveryIds: [], achievementIds: [],
    },
  };
}

export type TerminalObservation = { at: number; attempt: Attempt };

/** Test-only IF-007 adapter. It records terminal facts and establishes prepare using the real pure model. */
export function settlementAdapter(
  prepareWork: CoreApi['prepareWork'],
  { mustCommit = false }: { mustCommit?: boolean } = {},
) {
  const terminal: TerminalObservation[] = [];
  const settle: EngineApi['settleAttempt'] = (state, attemptId, versions) => {
    const { attempt, ...fishing } = state.fishing;
    assert.ok(attempt);
    assert.equal(attempt.id, attemptId);
    assert.equal(attempt.phase, 'SETTLING');
    assert.equal(attempt.settled, false);
    assert.equal(fishing.prepare, undefined);
    assert.ok(BigInt(fishing.lastTerminalAttemptSeq) < BigInt(attempt.seq));
    const cfg = versions.get(attempt.cast.version);
    assert.ok(cfg);
    const { outcome, cast, failure, work } = attempt;
    assert.ok(outcome && outcome !== 'CANCELLED');
    let progress = Number(work.done) / Number(work.required);
    if (work.required === '0') progress = 1;
    const settlement: AttemptSettlement = {
      attemptId, at: state.cursorMs, activeElapsedMs: attempt.activeElapsedMs, outcome,
      ...(failure === undefined ? {} : { failure }),
      ...(outcome === 'SUCCESS' && attempt.fish ? { fishId: attempt.fish.id } : {}),
      xp: '0', goldDelta: '0', referenceBaitGold: cast.baitReferenceGold, eventIds: [], progress,
    };
    terminal.push({ at: state.cursorMs, attempt: structuredClone(attempt) });
    const next: GameState = {
      ...state,
      fishing: {
        ...fishing, phase: 'PREPARING', lastTerminalAttemptSeq: attempt.seq,
        prepare: {
          cast, outcome, ...(failure === undefined ? {} : { failure }),
          work: { done: '0', required: prepareWork(cast, outcome, failure, cfg), activeMs: 0, emptyMs: 0 },
        },
      },
    };
    return { ok: true, data: { state: next, settlement, mustCommit } };
  };
  return { settle, terminal };
}
