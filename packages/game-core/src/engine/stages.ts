import type { Attempt, ConfigSnapshot, Distribution, FightNode, FightPlan, GameState, ModelContext, Ms,
  Outcome, VersionResolver, WorkState } from '@idle-fishing/contracts';
import { projectEnvironment } from '../environment/index.ts';
import { CoreFault } from '../faults.ts';
import { natToBigInt } from '../math/nat.ts';
import { coreModels } from '../models/index.ts';
import { randomApi, STREAM_WAIT } from '../random/index.ts';
import { actionRateMicro, assertSafeMs, completionTimeMs, integrateWork, safeAddMs } from '../time/index.ts';
import { startFight } from './bite.ts';
import { requireVersion, speedAt } from './world.ts';

const nodeOrder: Record<FightNode['kind'], number> = { SUSTAIN: 0, BURST: 1, OPERATION: 2, STRENGTH: 3, HOOK: 4, COMPLETE: 5 };

function invariant(message: string): never {
  throw new CoreFault('INVARIANT_VIOLATION', message);
}

function compareNodes(a: FightNode, b: FightNode): number {
  const pa = natToBigInt(a.work);
  const pb = natToBigInt(b.work);
  if (pa !== pb) return pa < pb ? -1 : 1;
  const byKind = nodeOrder[a.kind] - nodeOrder[b.kind];
  return byKind || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function validatePlan(fight: FightPlan): void {
  if (!Number.isSafeInteger(fight.cursor) || fight.cursor < 0 || fight.cursor > fight.nodes.length) {
    invariant('invalid fight plan cursor');
  }
  let previous: FightNode | undefined;
  const total = natToBigInt(fight.totalWork);
  const ids = new Set<string>();
  for (const node of fight.nodes) {
    if (!Object.prototype.hasOwnProperty.call(nodeOrder, node.kind) ||
        natToBigInt(node.work) > total || ids.has(node.id) ||
        (previous && (compareNodes(previous, node) >= 0 || previous.kind === 'COMPLETE'))) {
      invariant('fight plan nodes violate frozen work order');
    }
    previous = node;
    ids.add(node.id);
  }
  if (previous?.kind !== 'COMPLETE' || previous.work !== fight.totalWork || previous.failure) {
    invariant('fight plan has no valid completion node');
  }
}

type Stage = {
  config: ConfigSnapshot; work: WorkState; rate: bigint; min: Ms; max: Ms;
} & (
  { phase: 'CASTING'; attempt: Attempt } |
  { phase: 'WAITING'; attempt: Attempt; context: ModelContext; distribution: Distribution } |
  { phase: 'FIGHTING'; attempt: Attempt } |
  { phase: 'PREPARING' }
);

export function validateFishing(state: GameState): void {
  const { fishing } = state;
  const phase = fishing.phase === 'PAUSED' ? fishing.pausedFrom : fishing.phase;
  const terminalSeq = natToBigInt(fishing.lastTerminalAttemptSeq);
  const nextSeq = natToBigInt(fishing.nextAttemptSeq);
  if (fishing.phase === 'PAUSED' ? !fishing.pauseReason || !phase : fishing.pausedFrom || fishing.pauseReason) {
    invariant('inconsistent pause state');
  }
  if (phase === 'CASTING' || phase === 'WAITING' || phase === 'FIGHTING') {
    const attempt = fishing.attempt;
    if (!attempt || fishing.prepare || attempt.phase !== phase || attempt.settled || attempt.outcome || attempt.failure ||
        natToBigInt(attempt.seq) !== terminalSeq + 1n || natToBigInt(attempt.seq) + 1n !== nextSeq) {
      invariant('inconsistent active attempt');
    }
    if (phase !== 'FIGHTING' && (attempt.fish || attempt.fight || attempt.replacementEventId)) {
      invariant('fish or replacement was locked before the bite');
    }
    if (phase === 'FIGHTING') {
      if (attempt.replacementEventId) {
        if (attempt.fish || attempt.fight) invariant('replacement contains fish facts');
      } else {
        if (!attempt.fish || !attempt.fight || attempt.fight.totalWork !== attempt.work.required) {
          invariant('inconsistent locked fish plan');
        }
        validatePlan(attempt.fight);
        const lastExecuted = attempt.fight.nodes[attempt.fight.cursor - 1];
        if (lastExecuted && (natToBigInt(lastExecuted.work) > natToBigInt(attempt.work.done) ||
            attempt.fight.nodes.slice(0, attempt.fight.cursor).some(({ failure }) => failure !== undefined))) {
          invariant('active fight contains an invalid executed node');
        }
      }
    }
  } else if (phase === 'PREPARING') {
    if (fishing.attempt || !fishing.prepare) invariant('inconsistent preparation');
  } else if (phase !== 'IDLE' || fishing.attempt || fishing.prepare) {
    invariant('invalid state machine boundary');
  }
  if (!fishing.attempt && nextSeq !== terminalSeq + 1n) invariant('invalid idle or preparation watermark');
}

export function activeStage(state: GameState, versions: VersionResolver): Stage | undefined {
  const { phase, attempt, prepare } = state.fishing;
  if (phase === 'IDLE' || phase === 'PAUSED') return undefined;
  if (phase === 'PREPARING') {
    if (!prepare) return invariant('missing prepare stage');
    const config = requireVersion(versions, prepare.cast.version);
    const { minRealMs: min, maxActiveMs: max } = config.timing.prepare;
    return { phase, config, min, max, work: prepare.work, rate: actionRateMicro(speedAt(state), config.timing.maxRateMicro) };
  }

  if (!attempt || phase === 'SETTLING') return invariant('missing active stage');
  const config = requireVersion(versions, attempt.cast.version);
  const work = attempt.work;
  const speed = speedAt(state);
  if (phase === 'WAITING') {
    const projection = projectEnvironment(config, state, attempt.cast.selection.regionId);
    const context: ModelContext = { config, environment: projection.snapshot,
      regionModifiers: projection.modifiers.map(({ modifier }) => modifier) };
    const distribution = coreModels.distribution(attempt.cast, context, state);
    const rate = natToBigInt(coreModels.waitRate(attempt.cast, distribution, config, speed));
    return { phase, config, work, attempt, context, distribution, rate,
      min: config.timing.wait.minRealMs, max: config.timing.wait.maxActiveMs };
  }
  const bounds = phase === 'CASTING' ? config.timing.cast : config.timing.fight;
  return { phase, config, work, attempt, min: bounds.minRealMs, max: bounds.maxActiveMs,
    rate: actionRateMicro(speed, config.timing.maxRateMicro) };
}

export function stageBoundaries(stage: Stage, at: Ms): Ms[] {
  const times: Ms[] = [];
  const { work } = stage;
  function elapsedBoundary(threshold: Ms, elapsed: Ms) {
    if (threshold <= elapsed) return;
    const boundary = at + (threshold - elapsed);
    if (Number.isSafeInteger(boundary)) times.push(boundary);
  }
  elapsedBoundary(stage.min, work.activeMs);
  elapsedBoundary(stage.max, work.activeMs);
  if (stage.phase === 'WAITING' && stage.rate === 0n) {
    elapsedBoundary(stage.config.timing.emptyTimeoutMs, work.emptyMs);
  }
  const nextNode = stage.phase === 'FIGHTING' && stage.attempt.fight
    ? stage.attempt.fight.nodes[stage.attempt.fight.cursor]
    : undefined;
  const completion = completionTimeMs(work.done, nextNode?.work ?? work.required, at, stage.rate);
  if (completion !== null && completion > at) times.push(completion);
  return times;
}

export function integrateStage(stage: Stage, from: Ms, to: Ms): void {
  const { work } = stage;
  assertSafeMs(work.activeMs, 'stage elapsed time');
  const dt = to - from;
  work.done = integrateWork(work.done, work.required, from, to, stage.rate).done;
  work.activeMs = safeAddMs(work.activeMs, dt, 'stage elapsed time');
  if (stage.phase === 'WAITING' && stage.rate === 0n) work.emptyMs = safeAddMs(work.emptyMs, dt, 'empty wait time');
  if (stage.phase !== 'PREPARING') {
    stage.attempt.activeElapsedMs = safeAddMs(stage.attempt.activeElapsedMs, dt, 'attempt elapsed time');
  }
}

export function processStage(state: GameState, stage: Stage): {
  processed: number; transitioned?: boolean; outcome?: Exclude<Outcome, 'CANCELLED'>;
} {
  const { work } = stage;
  const done = natToBigInt(work.done);
  const required = natToBigInt(work.required);
  if (done > required) return invariant('stage work exceeds its requirement');
  assertSafeMs(work.activeMs, 'stage elapsed time');
  assertSafeMs(work.emptyMs, 'stage empty time');
  if (work.activeMs > stage.max || work.emptyMs > work.activeMs) return invariant('invalid elapsed stage time');
  const complete = done === required && work.activeMs >= stage.min;
  if (stage.phase === 'CASTING' && complete) {
    const draw = randomApi.next(state.rng, state.rootSeed, STREAM_WAIT);
    state.rng = draw.state;
    stage.attempt.work = { done: '0', required: coreModels.waitDemand(draw.u, stage.config), activeMs: 0, emptyMs: 0 };
    stage.attempt.phase = 'WAITING';
    state.fishing.phase = 'WAITING';
    return { processed: 1, transitioned: true };
  }
  if (stage.phase === 'WAITING') {
    if (complete && stage.rate > 0n) {
      startFight(state, stage.attempt, stage.context, stage.distribution);
      return { processed: 1, transitioned: true };
    }
    if (work.activeMs >= stage.max || work.emptyMs >= stage.config.timing.emptyTimeoutMs) {
      return { processed: 1, outcome: 'EMPTY' };
    }
    return { processed: 0 };
  }
  if (stage.phase === 'PREPARING' && complete) {
    delete state.fishing.prepare;
    state.fishing.phase = 'IDLE';
    return { processed: 1, transitioned: true };
  }

  let processed = 0;
  if (stage.phase === 'FIGHTING') {
    const fight = stage.attempt.fight;
    if (fight) {
      while (fight.cursor < fight.nodes.length) {
        const node = fight.nodes[fight.cursor];
        if (natToBigInt(node.work) > done) break;
        fight.cursor++;
        processed++;
        if (node.failure) {
          work.done = node.work;
          stage.attempt.failure = node.failure;
          return { processed, outcome: 'FAILURE' };
        }
      }
      if (complete && fight.cursor === fight.nodes.length) {
        if (!fight.physicalPass) return invariant('physical failure plan completed without a failure');
        return { processed: processed + 1, outcome: 'SUCCESS' };
      }
    } else if (complete) {
      return { processed: 1, outcome: 'REPLACEMENT' };
    }
  }
  if (work.activeMs >= stage.max) return invariant(`${stage.phase} reached hard time limit without a legal outcome`);
  return { processed };
}
