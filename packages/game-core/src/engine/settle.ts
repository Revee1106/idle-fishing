import type {
  Attempt, AttemptSettlement, BaitOverflowNotice, CatchFlags, ConfigSnapshot, EngineApi, GameState, Id, Nat,
  VersionResolver,
} from '@idle-fishing/contracts';
import { CoreFault } from '../faults.ts';
import { invalid, terminalAttemptSeq, validateTerminal, type TerminalOutcome } from './terminal.ts';
import { natFromBigInt, natToBigInt } from '../math/nat.ts';
import { coreModels } from '../models/index.ts';
import { requiredDef } from '../models/invariants.ts';
import {
  applyEmptyFacts, applyFailureFacts, applySuccessFacts, captureFlags, catchEnvironment, makeArchive,
} from './catch-facts.ts';
import { addNat } from './gold.ts';
import { assignCatch } from './ownership.ts';
import { validateAssets, validateLevelRemainder, validateSettlementGold } from './settlement-assets.ts';
import { RewardProcessor, replacementEvent, selectExtraEvents, type DomainEventTrace, type RewardContext } from './rewards.ts';
import { copyState, requireVersion, sameVersion } from './state.ts';

function noFlags(): CatchFlags {
  return { firstSpecies: false, firstRegion: false, firstColor: false, newRecord: false };
}

function validPityAttempt(attempt: Attempt, outcome: TerminalOutcome): boolean {
  if (outcome === 'SUCCESS' || outcome === 'REPLACEMENT') return true;
  return outcome === 'FAILURE' && attempt.fight?.physicalPass === true;
}

export function trimSettlements(state: GameState, config: ConfigSnapshot): void {
  const limit = config.inventory.maxRecentSettlements;
  if (!Number.isSafeInteger(limit) || limit < 1) invalid('invalid settlement retention limit');
  if (state.recentSettlements.length > limit) {
    state.recentSettlements.sort((a, b) => a.at - b.at || (a.attemptId < b.attemptId ? -1 : a.attemptId > b.attemptId ? 1 : 0));
    state.recentSettlements.splice(0, state.recentSettlements.length - limit);
  }
}

function validateCandidate(input: Readonly<GameState>, candidate: GameState, attempt: Attempt, outcome: TerminalOutcome): void {
  if (candidate.fishing.attempt !== undefined || candidate.fishing.prepare === undefined ||
      candidate.fishing.lastTerminalAttemptSeq !== attempt.seq ||
      candidate.fishing.nextAttemptSeq !== input.fishing.nextAttemptSeq ||
      candidate.fishing.enabled !== input.fishing.enabled) {
    invalid('settlement did not produce the required preparation boundary');
  }
  if (outcome === 'SUCCESS' && candidate.fishing.prepare!.outcome !== 'SUCCESS') invalid('prepare outcome differs');
}

function settle(input: Readonly<GameState>, attemptId: string, versions: VersionResolver, trace?: DomainEventTrace[]):
  { state: GameState; settlement: AttemptSettlement; mustCommit: boolean; baitOverflow?: readonly BaitOverflowNotice[] } {
  const fishing = input.fishing;
  const requested = terminalAttemptSeq(input.saveEpoch, attemptId);
  if (requested !== undefined && requested <= natToBigInt(fishing.lastTerminalAttemptSeq)) {
    throw new CoreFault('STALE_COMMAND', 'attempt was already settled at the terminal watermark');
  }
  const attempt = fishing.attempt;
  if (!attempt || attempt.id !== attemptId) throw new CoreFault('NOT_FOUND', 'settlement attempt id does not match the active attempt');
  if (!attempt.cast?.version) invalid('terminal attempt has no locked cast version');
  const locked = requireVersion(versions, attempt.cast.version);
  const outcome = validateTerminal(input, attempt, locked);
  const current = sameVersion(input.version, attempt.cast.version) ? locked : requireVersion(versions, input.version);
  const region = requiredDef(locked.regions, attempt.cast.selection.regionId, 'cast region');
  const position = requiredDef(locked.positions, attempt.cast.selection.positionId, 'cast position');
  if (position.regionId !== region.id) invalid('cast position belongs to another region');
  const environment = catchEnvironment(locked, input, attempt.cast.selection.regionId);

  const candidate = copyState(input);
  if (validateAssets(candidate, current, locked, versions) !== 0) invalid('active attempt has a pending fish');
  const cursor = candidate.cursorMs;
  const session = candidate.offline && candidate.cursorMs >= candidate.offline.startedAt &&
    candidate.cursorMs <= candidate.offline.deadline ? candidate.offline : undefined;
  const caughtFish = outcome === 'SUCCESS' ? attempt.fish : undefined;
  const historyStart = candidate.recordHistory.length;
  const flags: CatchFlags = outcome === 'SUCCESS' && caughtFish !== undefined
    ? captureFlags(input, caughtFish, attempt.cast.selection.regionId) : noFlags();

  let archiveIdValue: string | undefined;
  if (outcome === 'SUCCESS') {
    if (!caughtFish) invalid('success has no captured fish');
    const archive = makeArchive(candidate, locked, attempt, flags, cursor);
    candidate.archives[archive.id] = archive;
    archiveIdValue = archive.id;
    applySuccessFacts(candidate, caughtFish, attempt.cast, archive.id, cursor);
  } else if (outcome === 'FAILURE') {
    applyFailureFacts(candidate, attempt);
  } else if (outcome === 'EMPTY') {
    applyEmptyFacts(candidate, attempt.cast);
  }

  const claims = new Set(candidate.claims);
  let captureXp: Nat = '0';
  if (outcome === 'SUCCESS' && caughtFish) {
    const speciesScope = JSON.stringify(['species', caughtFish.speciesId]);
    const recordBefore = input.records[speciesScope];
    const xp = coreModels.xpSettlement(attempt, flags, recordBefore, input.claims, locked);
    captureXp = xp.total;
    for (const key of xp.newClaimKeys) {
      if (!claims.has(key)) {
        candidate.claims.push(key);
        claims.add(key);
      }
    }
    const speciesRecord = candidate.records[speciesScope];
    if (!speciesRecord) invalid('successful capture did not establish the species record');
    if (xp.recordBaselineG !== undefined) speciesRecord.rewardBaselineG = xp.recordBaselineG;
    for (const grade of ['LARGE', 'GIANT', 'RECORD'] as const) {
      const key = JSON.stringify(['milestone', caughtFish.speciesId, grade]);
      if (claims.has(key) && !speciesRecord.milestones.includes(grade)) speciesRecord.milestones.push(grade);
    }
  } else if (outcome === 'FAILURE') {
    const xp = coreModels.xpSettlement(attempt, flags, undefined, input.claims, locked);
    captureXp = xp.total;
  }

  const validAttempt = validPityAttempt(attempt, outcome);
  let extraEvents: ReturnType<typeof selectExtraEvents>['events'] = [];
  if (validAttempt) {
    const selected = selectExtraEvents(locked, attempt.cast, environment, input, outcome, caughtFish, candidate.rng);
    extraEvents = selected.events;
    candidate.rng = selected.rng;
  }

  const importantEvents = new Set<Id>();
  const acquiredSpecialRods = new Set<Id>();
  const context: RewardContext = {
    state: candidate, snapshot: input, config: locked, current, cast: attempt.cast, environment,
    outcome, ...(caughtFish === undefined ? {} : { caughtFish }), attemptId: attempt.id,
    ...(archiveIdValue === undefined ? {} : { archiveId: archiveIdValue }),
    ...(trace === undefined ? {} : { trace }),
    ...(session === undefined ? {} : { session }),
    importantEvents,
    acquiredSpecialRods,
    notices: [], eventIds: [], goldEntries: [], claims, goldDelta: 0n, xpTotal: 0n, mustCommit: false,
  };
  const processor = new RewardProcessor(context);
  if (caughtFish) {
    processor.publish('FISH_CAUGHT', caughtFish.id);
    const changed = [...new Set(candidate.recordHistory.slice(historyStart).map(({ scopeKey }) => scopeKey))].sort();
    for (const scope of changed) processor.publish('RECORD_CHANGED', scope);
  } else {
    processor.publish('ATTEMPT_SETTLED', attempt.id);
  }
  processor.queueXp(captureXp);
  if (outcome === 'REPLACEMENT') {
    const event = replacementEvent(locked, attempt);
    if (!event) invalid('replacement outcome has no locked event');
    processor.queueEventReward(event.id, event.rewardId, event.claimKey);
  }
  for (const event of extraEvents) processor.queueEventReward(event.id, event.rewardId, event.claimKey);
  processor.runDirectRewards();
  processor.updatePity(validAttempt);

  let pending = false;
  let ownershipGold = 0n;
  if (outcome === 'SUCCESS' && archiveIdValue !== undefined) {
    const archive = candidate.archives[archiveIdValue];
    const assigned = assignCatch({
      state: candidate, current, attemptId: attempt.id, ...(session === undefined ? {} : { session }),
      onSale: (entry) => {
        context.goldEntries.push(entry);
        processor.publish('GOLD_CHANGED', entry.id);
      },
    }, archive);
    pending = assigned.pending;
    ownershipGold = assigned.goldDelta;
    if (candidate.fish[archive.fish.id] !== undefined) processor.publish('INVENTORY_CHANGED', archive.fish.id);
  }

  processor.runCascade();

  // The durable associations belong to the same candidate transaction and are
  // final before recentSettlements trimming can drop their evidence (C03/D02).
  if (outcome === 'SUCCESS' && archiveIdValue !== undefined) {
    candidate.archives[archiveIdValue].importantEventIds = [...importantEvents].sort();
    candidate.archives[archiveIdValue].acquiredSpecialRodIds = [...acquiredSpecialRods].sort();
  }

  if (session) {
    session.acc.completedAttempts = addNat(session.acc.completedAttempts);
    if (outcome === 'SUCCESS' && caughtFish && archiveIdValue !== undefined) {
      session.acc.successes = addNat(session.acc.successes);
      const price = coreModels.salePrice(caughtFish, current);
      session.acc.fishValueGold = addNat(session.acc.fishValueGold, natToBigInt(price));
      if (flags.firstSpecies || flags.firstRegion || flags.firstColor || flags.newRecord || caughtFish.colorId !== 'normal') {
        if (!session.acc.highlightArchiveIds.includes(archiveIdValue)) session.acc.highlightArchiveIds.push(archiveIdValue);
      }
    } else if (outcome === 'FAILURE' && attempt.failure) {
      session.acc.failures[attempt.failure] = addNat(session.acc.failures[attempt.failure]);
    } else if (outcome === 'EMPTY') {
      session.acc.empty = addNat(session.acc.empty);
    } else if (outcome === 'REPLACEMENT') {
      session.acc.replacement = addNat(session.acc.replacement);
    }
  }

  processor.closePityTargets();

  const prepareRequired = coreModels.prepareWork(attempt.cast, outcome, attempt.failure, locked);
  const nextFishing = candidate.fishing;
  const prepareCast = nextFishing.attempt!.cast;
  delete nextFishing.attempt;
  nextFishing.lastTerminalAttemptSeq = attempt.seq;
  nextFishing.prepare = {
    cast: prepareCast,
    outcome,
    ...(attempt.failure === undefined ? {} : { failure: attempt.failure }),
    work: { done: '0', required: prepareRequired, activeMs: 0, emptyMs: 0 },
  };
  if (pending) {
    nextFishing.phase = 'PAUSED';
    nextFishing.pausedFrom = 'PREPARING';
    nextFishing.pauseReason = 'PENDING_FISH';
  } else {
    nextFishing.phase = 'PREPARING';
    delete nextFishing.pausedFrom;
    delete nextFishing.pauseReason;
  }

  const progress = attempt.work.required === '0' ? 1
    : Math.min(1, Number(natToBigInt(attempt.work.done)) / Number(natToBigInt(attempt.work.required)));
  const settlement: AttemptSettlement = {
    attemptId: attempt.id,
    at: cursor,
    activeElapsedMs: attempt.activeElapsedMs,
    outcome,
    ...(attempt.failure === undefined ? {} : { failure: attempt.failure }),
    ...(outcome === 'SUCCESS' && caughtFish ? { fishId: caughtFish.id } : {}),
    xp: natFromBigInt(context.xpTotal),
    goldDelta: (context.goldDelta + ownershipGold).toString(),
    referenceBaitGold: attempt.cast.baitReferenceGold,
    eventIds: [...context.eventIds],
    progress,
  };
  candidate.recentSettlements.push(settlement);
  trimSettlements(candidate, locked);

  const gainedClaims = candidate.claims.length > input.claims.length;
  const mustCommit = context.mustCommit || gainedClaims || pending ||
    flags.firstSpecies || flags.firstRegion || flags.firstColor || flags.newRecord ||
    (caughtFish !== undefined && caughtFish.colorId !== 'normal');
  validateCandidate(input, candidate, attempt, outcome);
  const pendingCount = validateAssets(candidate, current, locked, versions);
  if (pending !== (pendingCount === 1) || candidate.fishing.phase !== (pending ? 'PAUSED' : 'PREPARING')) {
    invalid('prepared phase does not match pending ownership');
  }
  validateLevelRemainder(candidate, locked, current, context.xpTotal);
  validateSettlementGold(input, candidate, context.goldEntries, context.goldDelta + ownershipGold);

  const notices = [...context.notices];
  return {
    state: candidate, settlement, mustCommit,
    ...(notices.length === 0 ? {} : { baitOverflow: notices }),
  };
}

/** Internal audit entry. The public settlement contract is unchanged. */
export function settleWithTrace(state: Readonly<GameState>, attemptId: string, versions: VersionResolver) {
  const trace: DomainEventTrace[] = [];
  return { ...settle(state, attemptId, versions, trace), trace };
}

export const settleAttempt: EngineApi['settleAttempt'] = (state, attemptId, versions) => {
  try {
    return { ok: true, data: settle(state, attemptId, versions) };
  } catch (error) {
    if (error instanceof CoreFault) {
      return { ok: false, error: { code: error.code, detail: error.detail ?? error.message, retryable: false } };
    }
    return { ok: false, error: { code: 'INVARIANT_VIOLATION', detail: 'settlement failed to produce a safe candidate', retryable: false } };
  }
};
