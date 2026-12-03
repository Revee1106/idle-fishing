import type {
  Attempt, AttemptSettlement, BaitOverflowNotice, CatchFlags, ConfigSnapshot, EngineApi, GameState, Nat, Outcome,
  VersionResolver,
} from '@idle-fishing/contracts';
import { CoreFault } from '../faults.ts';
import { natFromBigInt, natToBigInt } from '../math/nat.ts';
import { coreModels } from '../models/index.ts';
import { requiredDef } from '../models/invariants.ts';
import {
  applyEmptyFacts, applyFailureFacts, applySuccessFacts, archiveId, captureFlags, catchEnvironment, makeArchive,
} from './catch-facts.ts';
import { addNat } from './gold.ts';
import { assignCatch } from './ownership.ts';
import { RewardProcessor, replacementEvent, selectExtraEvents, type RewardContext } from './rewards.ts';
import { copyState, requireVersion, sameVersion } from './state.ts';

type TerminalOutcome = Exclude<Outcome, 'CANCELLED'>;

function noFlags(): CatchFlags {
  return { firstSpecies: false, firstRegion: false, firstColor: false, newRecord: false };
}

function invalid(message: string): never {
  throw new CoreFault('INVARIANT_VIOLATION', message);
}

function terminalAttemptId(saveEpoch: string, attemptId: string): bigint | undefined {
  const prefix = `${saveEpoch}:attempt:`;
  if (!attemptId.startsWith(prefix)) return undefined;
  const suffix = attemptId.slice(prefix.length);
  if (!/^(0|[1-9][0-9]*)$/.test(suffix)) return undefined;
  return BigInt(suffix);
}

function validateTerminal(input: Readonly<GameState>, attempt: Attempt, outcome: TerminalOutcome): void {
  const { fishing } = input;
  const seq = natToBigInt(attempt.seq);
  if (fishing.phase !== 'SETTLING' || attempt.phase !== 'SETTLING' || attempt.settled ||
      fishing.prepare !== undefined || seq !== natToBigInt(fishing.lastTerminalAttemptSeq) + 1n ||
      seq + 1n !== natToBigInt(fishing.nextAttemptSeq) || attempt.outcome !== outcome) {
    invalid('terminal attempt facts are inconsistent');
  }
  const cast = attempt.cast;
  if (!cast || !cast.selection) invalid('terminal attempt has no locked cast');
  if (outcome === 'SUCCESS') {
    const { fish, fight } = attempt;
    if (!fish || !fight || !fight.physicalPass || fight.cursor !== fight.nodes.length ||
        attempt.work.done !== attempt.work.required || attempt.work.required !== fight.totalWork) {
      invalid('successful attempt has incomplete fight facts');
    }
    if (fish.environment.regionId !== cast.selection.regionId) invalid('fish environment region differs from the cast');
  } else if (outcome === 'FAILURE') {
    const { fish, fight, failure } = attempt;
    if (!fish || !fight || !failure) invalid('failure attempt lacks fish, plan or failure');
    const first = fight.nodes.find((node) => node.failure !== undefined);
    if (first?.failure !== failure || attempt.work.done !== first.work || fight.totalWork !== attempt.work.required) {
      invalid('terminal failure does not match the first failure node');
    }
  } else if (outcome === 'REPLACEMENT') {
    if (!attempt.replacementEventId || attempt.fish || attempt.fight) invalid('replacement attempt has inconsistent facts');
  } else if (outcome === 'EMPTY') {
    if (attempt.fish || attempt.fight || attempt.replacementEventId) invalid('empty attempt has rewards facts');
  }
}

function validPityAttempt(attempt: Attempt, outcome: TerminalOutcome): boolean {
  if (outcome === 'SUCCESS' || outcome === 'REPLACEMENT') return true;
  return outcome === 'FAILURE' && attempt.fight?.physicalPass === true;
}

function trimSettlements(state: GameState, config: ConfigSnapshot): void {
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
  if (natToBigInt(candidate.gold) < 0n || natToBigInt(candidate.level) < 1n) invalid('settlement violated asset invariants');
  const claims = new Set(candidate.claims);
  if (claims.size !== candidate.claims.length) invalid('duplicate permanent claim key');
  const pending = Object.values(candidate.fish).filter(({ owner }) => owner.kind === 'PENDING').length;
  if (pending > 1) invalid('more than one pending fish');
  for (const record of Object.values(candidate.records)) {
    if (!Number.isSafeInteger(record.maxG) || !Number.isSafeInteger(record.minG) ||
        record.maxG <= 0 || record.minG <= 0 || record.minG > record.maxG ||
        natToBigInt(record.maxTies) < 1n || natToBigInt(record.minTies) < 1n) {
      invalid('record scope is inconsistent');
    }
  }
  for (const archive of Object.values(candidate.archives)) {
    if (archive.catchAt < 0 || archive.fish.id.length === 0) invalid('archive identity is inconsistent');
  }
  if (outcome === 'SUCCESS' && candidate.fishing.prepare!.outcome !== 'SUCCESS') invalid('prepare outcome differs');
}

function settle(input: Readonly<GameState>, attemptId: string, versions: VersionResolver):
  { state: GameState; settlement: AttemptSettlement; mustCommit: boolean; baitOverflow?: readonly BaitOverflowNotice[] } {
  const fishing = input.fishing;
  const attempt = fishing.attempt;
  if (!attempt) {
    const expired = terminalAttemptId(input.saveEpoch, attemptId);
    if (expired !== undefined && expired <= natToBigInt(fishing.lastTerminalAttemptSeq)) {
      throw new CoreFault('STALE_COMMAND', 'attempt was already settled at the terminal watermark');
    }
    throw new CoreFault('NOT_FOUND', 'no active attempt matches the settlement request');
  }
  if (attempt.id !== attemptId) throw new CoreFault('NOT_FOUND', 'settlement attempt id does not match the active attempt');
  const rawOutcome = attempt.outcome;
  if (rawOutcome === undefined || rawOutcome === 'CANCELLED') invalid('settlement requires a legal terminal outcome');
  const outcome: TerminalOutcome = rawOutcome;
  validateTerminal(input, attempt, outcome);

  const locked = requireVersion(versions, attempt.cast.version);
  const current = sameVersion(input.version, attempt.cast.version) ? locked : requireVersion(versions, input.version);
  const region = requiredDef(locked.regions, attempt.cast.selection.regionId, 'cast region');
  const position = requiredDef(locked.positions, attempt.cast.selection.positionId, 'cast position');
  if (position.regionId !== region.id) invalid('cast position belongs to another region');
  const environment = catchEnvironment(locked, input, attempt.cast.selection.regionId);

  const candidate = copyState(input);
  const cursor = candidate.cursorMs;
  const session = candidate.offline && candidate.cursorMs >= candidate.offline.startedAt &&
    candidate.cursorMs <= candidate.offline.deadline ? candidate.offline : undefined;
  const fish = outcome === 'SUCCESS' || outcome === 'FAILURE' ? attempt.fish : undefined;
  const flags: CatchFlags = outcome === 'SUCCESS' && fish !== undefined
    ? captureFlags(input, fish, attempt.cast.selection.regionId) : noFlags();

  let archiveIdValue: string | undefined;
  if (outcome === 'SUCCESS') {
    if (!fish) invalid('success has no fish');
    const archive = makeArchive(candidate, locked, attempt, flags, cursor);
    candidate.archives[archive.id] = archive;
    archiveIdValue = archive.id;
    applySuccessFacts(candidate, fish, attempt.cast, archive.id, cursor);
  } else if (outcome === 'FAILURE') {
    applyFailureFacts(candidate, attempt);
  } else if (outcome === 'EMPTY') {
    applyEmptyFacts(candidate, attempt.cast);
  }

  const claims = new Set(candidate.claims);
  let captureXp: Nat = '0';
  if (outcome === 'SUCCESS' && fish) {
    const speciesScope = JSON.stringify(['species', fish.speciesId]);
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
      const key = JSON.stringify(['milestone', fish.speciesId, grade]);
      if (claims.has(key) && !speciesRecord.milestones.includes(grade)) speciesRecord.milestones.push(grade);
    }
  } else if (outcome === 'FAILURE') {
    const xp = coreModels.xpSettlement(attempt, flags, undefined, input.claims, locked);
    captureXp = xp.total;
  }

  const validAttempt = validPityAttempt(attempt, outcome);
  let extraEvents: ReturnType<typeof selectExtraEvents>['events'] = [];
  if (validAttempt) {
    const selected = selectExtraEvents(locked, attempt.cast, environment, input, outcome, fish, candidate.rng);
    extraEvents = selected.events;
    candidate.rng = selected.rng;
  }

  const context: RewardContext = {
    state: candidate, snapshot: input, config: locked, current, cast: attempt.cast, environment,
    outcome, ...(fish === undefined ? {} : { fish }), attemptId: attempt.id,
    ...(session === undefined ? {} : { session }),
    notices: [], eventIds: [], claims, goldDelta: 0n, xpTotal: 0n, mustCommit: false,
  };
  const processor = new RewardProcessor(context);
  processor.queueXp(captureXp);
  if (outcome === 'REPLACEMENT') {
    const event = replacementEvent(locked, attempt);
    if (!event) invalid('replacement outcome has no locked event');
    processor.queueEventReward(event.id, event.rewardId, event.claimKey);
  }
  for (const event of extraEvents) processor.queueEventReward(event.id, event.rewardId, event.claimKey);
  processor.run();

  let pending = false;
  let ownershipGold = 0n;
  if (outcome === 'SUCCESS' && archiveIdValue !== undefined) {
    const archive = candidate.archives[archiveIdValue];
    const assigned = assignCatch({
      state: candidate, current, attemptId: attempt.id, ...(session === undefined ? {} : { session }),
    }, archive);
    pending = assigned.pending;
    ownershipGold = assigned.goldDelta;
    processor.run();
  }

  if (session) {
    session.acc.completedAttempts = addNat(session.acc.completedAttempts);
    if (outcome === 'SUCCESS' && fish && archiveIdValue !== undefined) {
      session.acc.successes = addNat(session.acc.successes);
      const price = coreModels.salePrice(fish, current);
      session.acc.fishValueGold = addNat(session.acc.fishValueGold, natToBigInt(price));
      if (flags.firstSpecies || flags.firstRegion || flags.firstColor || flags.newRecord || fish.colorId !== 'normal') {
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

  processor.updatePity(validAttempt);

  const prepareRequired = coreModels.prepareWork(attempt.cast, outcome, attempt.failure, locked);
  const nextFishing = candidate.fishing;
  delete nextFishing.attempt;
  nextFishing.lastTerminalAttemptSeq = attempt.seq;
  nextFishing.prepare = {
    cast: attempt.cast,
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
    ...(outcome === 'SUCCESS' && fish ? { fishId: fish.id } : {}),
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
    (fish !== undefined && fish.colorId !== 'normal');
  validateCandidate(input, candidate, attempt, outcome);

  const notices = [...context.notices];
  return {
    state: candidate, settlement, mustCommit,
    ...(notices.length === 0 ? {} : { baitOverflow: notices }),
  };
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
