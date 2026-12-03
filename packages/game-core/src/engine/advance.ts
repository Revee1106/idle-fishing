import type { AdvanceContext, AdvanceResult, BaitOverflowNotice, EngineApi, GameState, Ms } from '@idle-fishing/contracts';
import { advanceEnvironment } from '../environment/index.ts';
import { CoreFault, invalidArgument } from '../faults.ts';
import { natFromBigInt, natToBigInt } from '../math/nat.ts';
import { assertSafeMs, safeAddMs } from '../time/index.ts';
import { finishAttempt, SettlementRejected } from './settlement.ts';
import { activeStage, integrateStage, processStage, stageBoundaries, validateFishing } from './stages.ts';
import { startOnCandidate } from './start.ts';
import { copyState, pauseCandidate } from './state.ts';
import { expireRights, nextRightsAt, requireVersion, worldConfigs } from './world.ts';

const MAX_OFFLINE_MS = 86_400_000;

function deadlineFor(state: GameState, target: Ms, context: AdvanceContext): Ms | undefined {
  if (context.mode !== 'OFFLINE') return undefined;
  const session = state.offline;
  if (!session || context.deadline !== session.deadline) throw invalidArgument('offline context does not match the session deadline');
  assertSafeMs(session.startedAt, 'offline start');
  assertSafeMs(session.deadline, 'offline deadline');
  assertSafeMs(session.allowanceMs, 'offline allowance');
  if (session.allowanceMs > MAX_OFFLINE_MS || session.deadline - session.startedAt !== session.allowanceMs ||
      state.cursorMs < session.startedAt || session.settledUntil !== Math.min(state.cursorMs, session.deadline)) {
    throw invalidArgument('invalid offline session clock or progress');
  }
  if (session.target !== undefined) {
    assertSafeMs(session.target, 'locked offline target');
    if (session.target < session.startedAt || session.target > session.deadline ||
        (session.target < session.deadline && target > session.target)) {
      throw invalidArgument('advance exceeds the locked offline target');
    }
  }
  return session.deadline;
}

function accountTime(state: GameState, context: AdvanceContext, stage: ReturnType<typeof activeStage>, to: Ms): void {
  const from = state.cursorMs;
  const dt = to - from;
  if (stage) {
    integrateStage(stage, from, to);
    state.stats.counts.fishingMs = natFromBigInt(natToBigInt(state.stats.counts.fishingMs) + BigInt(dt));
  }
  const session = state.offline;
  if (!session || context.mode === 'ONLINE') return;

  if (context.mode === 'OFFLINE' && from < session.deadline) {
    const elapsed = Math.min(to, session.deadline) - from;
    const counter = stage ? 'fishingMs' : 'pausedMs';
    session.acc[counter] = safeAddMs(session.acc[counter], elapsed, 'offline accrued time');
    session.settledUntil = from + elapsed;
  }
  const lost = to - Math.max(from, session.deadline);
  if (lost > 0) session.acc.lostMs = safeAddMs(session.acc.lostMs, lost, 'offline lost time');
}

function runAdvance(input: Readonly<GameState>, target: Ms, context: AdvanceContext, settle: EngineApi['settleAttempt']): AdvanceResult {
  assertSafeMs(input.cursorMs, 'initial cursor');
  assertSafeMs(target, 'advance target');
  assertSafeMs(context.maxNodes, 'event node budget');
  if (target < input.cursorMs || context.maxNodes === 0 ||
      (context.mode !== 'ONLINE' && context.mode !== 'OFFLINE' && context.mode !== 'WORLD_ONLY')) {
    throw invalidArgument('invalid advance inputs');
  }

  let state = copyState(input);
  validateFishing(state);
  const deadline = deadlineFor(state, target, context);
  const configs = worldConfigs(state, context.versions);
  // Validate even when the caller reserves the current cursor without advancing.
  advanceEnvironment(configs, state, state.rootSeed, state.cursorMs, 1);

  const baitOverflow: BaitOverflowNotice[] = [];
  let processedNodes = 0;
  let mustCommit = false;

  for (;;) {
    const rights = expireRights(state);
    processedNodes += rights.processed;
    mustCommit ||= rights.mustCommit;

    const at = state.cursorMs;
    if (context.mode !== 'WORLD_ONLY' && (deadline === undefined || at <= deadline)) {
      // Drain the complete same-millisecond group, including zero-work fight nodes.
      for (;;) {
        const stage = activeStage(state, context.versions);
        if (!stage) break;
        const change = processStage(state, stage);
        processedNodes += change.processed;
        if (change.outcome) {
          const attempt = state.fishing.attempt;
          if (!attempt) throw new CoreFault('INVARIANT_VIOLATION', 'terminal stage has no attempt');
          const settled = finishAttempt(state, attempt, change.outcome, settle, context.versions);
          state = settled.state;
          validateFishing(state);
          mustCommit ||= settled.mustCommit;
          if (settled.baitOverflow) baitOverflow.push(...settled.baitOverflow);
        } else if (!change.transitioned) {
          break;
        }
      }
    }

    if (deadline !== undefined && at >= deadline) {
      if ((state.fishing.enabled || state.fishing.attempt || state.fishing.prepare) && pauseCandidate(state, 'OFFLINE_LIMIT')) {
        processedNodes++;
      }
    } else if (context.mode !== 'WORLD_ONLY' && (at < target || context.allowStartAtTarget) &&
        startOnCandidate(state, context.versions, true, context.mode === 'OFFLINE')) {
      processedNodes++;
      if (state.fishing.attempt) {
        const cfg = requireVersion(context.versions, state.fishing.attempt.cast.version);
        if (state.fishing.attempt.work.required === '0' && cfg.timing.cast.minRealMs === 0) {
          throw new CoreFault('INVARIANT_VIOLATION', 'zero-time casting cycle');
        }
      }
    }

    if (at === target || mustCommit || processedNodes >= context.maxNodes) break;

    const stage = context.mode === 'WORLD_ONLY' || (deadline !== undefined && at >= deadline)
      ? undefined
      : activeStage(state, context.versions);
    const boundaries = [target, ...nextRightsAt(state)];
    if (deadline !== undefined && deadline > at) boundaries.push(deadline);
    if (stage) boundaries.push(...stageBoundaries(stage, at));
    const horizon = Math.min(...boundaries);

    // The existing scheduler stops at the first full environment group. Compute
    // fishing rate before advancing it, then integrate only to its returned cursor.
    const env = advanceEnvironment(configs, state, state.rootSeed, horizon, 1);
    const to = env.state.cursorMs;
    if (to <= at) throw new CoreFault('INVARIANT_VIOLATION', 'event scheduler made no time progress');
    accountTime(state, context, stage, to);
    state.cursorMs = to;
    state.environment = env.state.environment;
    state.rng = env.state.rng;
    processedNodes += env.processedNodes;
  }

  if (processedNodes > 0 || state.cursorMs !== input.cursorMs) {
    const currentRevision = natToBigInt(state.stateRevision);
    const previous = natToBigInt(input.stateRevision);
    if (currentRevision < previous) throw new CoreFault('INVARIANT_VIOLATION', 'advance revision moved backwards');
    if (currentRevision === previous) state.stateRevision = natFromBigInt(previous + 1n);
  }
  return { state, reachedTarget: state.cursorMs === target, processedNodes, mustCommit, notices: [],
    ...(baitOverflow.length === 0 ? {} : { baitOverflow }) };
}

export function advanceWith(settleAttempt: EngineApi['settleAttempt']): EngineApi['advanceUntil'] {
  return (input, target, context) => {
    try {
      return { ok: true, data: runAdvance(input, target, context, settleAttempt) };
    } catch (error) {
      if (error instanceof SettlementRejected) return error.result;
      if (error instanceof CoreFault) {
        return { ok: false, error: { code: error.code, detail: error.detail ?? error.message, retryable: false } };
      }
      return { ok: false, error: { code: 'INVARIANT_VIOLATION', detail: 'advance failed to produce a safe candidate', retryable: false } };
    }
  };
}
