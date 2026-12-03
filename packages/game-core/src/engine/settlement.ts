import type { Attempt, BaitOverflowNotice, CastSnapshot, EngineApi, GameState, Outcome, VersionResolver } from '@idle-fishing/contracts';
import { CoreFault } from '../faults.ts';
import { natToBigInt } from '../math/nat.ts';
import { coreModels } from '../models/index.ts';
import { requireVersion, sameVersion } from './world.ts';

export class SettlementRejected extends Error {
  readonly result: Extract<ReturnType<EngineApi['settleAttempt']>, { ok: false }>;

  constructor(result: Extract<ReturnType<EngineApi['settleAttempt']>, { ok: false }>) {
    super('settlement rejected the terminal state');
    this.result = result;
  }
}

function sameCast(a: CastSnapshot, b: CastSnapshot): boolean {
  const { selection: x, stats: p } = a;
  const { selection: y, stats: q } = b;
  return sameVersion(a.version, b.version) && a.startedAt === b.startedAt && a.level === b.level &&
    a.baitReferenceGold === b.baitReferenceGold && a.requiredLineM === b.requiredLineM &&
    x.regionId === y.regionId && x.positionId === y.positionId && x.rodId === y.rodId &&
    x.lineId === y.lineId && x.baitId === y.baitId &&
    p.strength === q.strength && p.skill === q.skill && p.agility === q.agility &&
    p.perception === q.perception && p.luck === q.luck;
}

export function finishAttempt(state: GameState, attempt: Attempt, outcome: Exclude<Outcome, 'CANCELLED'>,
  settle: EngineApi['settleAttempt'], versions: VersionResolver): {
    state: GameState; mustCommit: boolean; baitOverflow?: readonly BaitOverflowNotice[];
  } {
  attempt.phase = 'SETTLING';
  attempt.outcome = outcome;
  state.fishing.phase = 'SETTLING';
  const { id, seq, cast, failure, activeElapsedMs } = attempt;
  const { enabled, nextAttemptSeq } = state.fishing;
  const { cursorMs, version } = state;
  const required = coreModels.prepareWork(cast, outcome, failure, requireVersion(versions, cast.version));
  const castBefore = { ...cast, version: { ...cast.version }, stats: { ...cast.stats }, selection: { ...cast.selection } };
  const versionBefore = { ...version };

  const result = settle(state, id, versions);
  if (!result.ok) throw new SettlementRejected(result);
  const candidate = result.data.state;
  const settled = result.data.settlement;
  const { fishing } = candidate;
  const prepare = fishing.prepare;
  const pending = Object.values(candidate.fish).some(({ owner }) => owner.kind === 'PENDING');
  const validPhase = pending
    ? fishing.phase === 'PAUSED' && fishing.pausedFrom === 'PREPARING' && fishing.pauseReason === 'PENDING_FISH'
    : fishing.phase === 'PREPARING' && fishing.pausedFrom === undefined && fishing.pauseReason === undefined;
  if (candidate.cursorMs !== cursorMs || !sameVersion(candidate.version, versionBefore) || !validPhase ||
      fishing.attempt || fishing.lastTerminalAttemptSeq !== seq || fishing.nextAttemptSeq !== nextAttemptSeq ||
      fishing.enabled !== enabled || natToBigInt(seq) >= natToBigInt(nextAttemptSeq) ||
      !prepare || prepare.outcome !== outcome || prepare.failure !== failure || !sameCast(prepare.cast, castBefore) ||
      prepare.work.done !== '0' || prepare.work.required !== required || prepare.work.activeMs !== 0 || prepare.work.emptyMs !== 0 ||
      settled.attemptId !== id || settled.at !== cursorMs || settled.outcome !== outcome || settled.failure !== failure ||
      settled.activeElapsedMs !== activeElapsedMs || settled.referenceBaitGold !== castBefore.baitReferenceGold ||
      typeof result.data.mustCommit !== 'boolean' || (pending && !result.data.mustCommit)) {
    throw new CoreFault('INVARIANT_VIOLATION', 'settlement returned inconsistent terminal facts or preparation');
  }
  return result.data;
}
