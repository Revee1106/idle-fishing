import type { Attempt, ConfigSnapshot, FightNode, GameState, Outcome } from '@idle-fishing/contracts';
import { worldTimeAt } from '../environment/index.ts';
import { CoreFault } from '../faults.ts';
import { natToBigInt } from '../math/nat.ts';
import { activeModifiers, referencedPopulation } from '../models/model-environment.ts';
import { validatePlan } from './stages.ts';
import { selectionDefinitions } from './state.ts';

export type TerminalOutcome = Exclude<Outcome, 'CANCELLED'>;

export function invalid(message: string): never {
  throw new CoreFault('INVARIANT_VIOLATION', message);
}

export function terminalAttemptSeq(saveEpoch: string, attemptId: string): bigint | undefined {
  const prefix = `${saveEpoch}:attempt:`;
  if (typeof attemptId !== 'string' || !attemptId.startsWith(prefix)) return undefined;
  const suffix = attemptId.slice(prefix.length);
  return /^[1-9][0-9]*$/.test(suffix) ? BigInt(suffix) : undefined;
}

function elapsed(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

function progressWork(total: bigint, fraction: number): bigint {
  return total * BigInt(Math.round(fraction * 1_000_000)) / 1_000_000n;
}

const nodeFailures: Record<FightNode['kind'], readonly string[]> = {
  SUSTAIN: ['LINE_PHYSICAL', 'ROD_PHYSICAL'], BURST: ['LINE_PHYSICAL', 'ROD_PHYSICAL'],
  OPERATION: ['LINE_OPERATION', 'ROD_OPERATION'], STRENGTH: ['STRENGTH'], HOOK: ['HOOK'], COMPLETE: [],
};

function checkFight(input: Readonly<GameState>, attempt: Attempt, outcome: 'SUCCESS' | 'FAILURE', config: ConfigSnapshot) {
  const { fish, fight, cast, work } = attempt;
  if (!fish || !fight || attempt.replacementEventId !== undefined ||
      fish.id !== `${input.saveEpoch}:fish:${attempt.seq}` || fish.environment?.regionId !== cast.selection.regionId ||
      !elapsed(fish.biteAt) || fish.biteAt < cast.startedAt || fish.biteAt > input.cursorMs ||
      fish.environment.gameMs !== worldTimeAt(config.world, fish.biteAt)) invalid('invalid locked fish identity or context');

  const population = referencedPopulation(config, fish.environment, activeModifiers(config, fish.environment), fish.populationId);
  const species = config.species[fish.speciesId];
  if (!species || population.speciesId !== fish.speciesId || population.positionId !== cast.selection.positionId ||
      !Number.isSafeInteger(fish.weightG) || !species.bands.some((band) =>
        band.grade === fish.grade && fish.weightG >= band.minG && fish.weightG <= band.maxG) ||
      !species.colors.some(({ id }) => id === fish.colorId)) invalid('invalid locked fish definition');

  validatePlan(fight);
  const total = natToBigInt(fight.totalWork);
  const { minWorkMs, maxWorkMs } = config.timing.fight;
  if (total < BigInt(minWorkMs) * 1_000_000n || total > BigInt(maxWorkMs) * 1_000_000n ||
      natToBigInt(fight.baseWork) + natToBigInt(fight.extraWork) !== total ||
      fight.totalWork !== work.required || work.emptyMs !== 0 ||
      typeof fight.physicalPass !== 'boolean' || !(fight.successProbability >= 0 && fight.successProbability <= 1)) {
    invalid('invalid terminal fight work');
  }
  const kinds = new Map<FightNode['kind'], FightNode>();
  let physical = true;
  for (const node of fight.nodes) {
    if (typeof node.id !== 'string' || node.id.length === 0 || kinds.has(node.kind) ||
        (node.loadN !== undefined && (!Number.isFinite(node.loadN) || node.loadN < 0)) ||
        (node.failure !== undefined && !nodeFailures[node.kind].includes(node.failure)) ||
        ((node.kind === 'HOOK' || node.kind === 'STRENGTH') && node.failure === undefined)) {
      invalid('invalid terminal node identity, load or failure');
    }
    if ((node.kind === 'SUSTAIN' || node.kind === 'BURST') && node.failure !== undefined) physical = false;
    kinds.set(node.kind, node);
  }
  const sustain = kinds.get('SUSTAIN');
  const burst = kinds.get('BURST');
  const { sustainProgress, burstProgress, strengthNodeRange, hookNodeRange } = config.capture;
  if (!sustain || !burst || !kinds.has('COMPLETE') ||
      natToBigInt(sustain.work) !== progressWork(total, sustainProgress) ||
      natToBigInt(burst.work) !== progressWork(total, burstProgress) ||
      (kinds.has('OPERATION') && kinds.get('OPERATION')!.work !== burst.work) ||
      fight.physicalPass !== physical || (!physical && fight.successProbability !== 0)) invalid('inconsistent mandatory fight facts');

  const { rod, line } = selectionDefinitions(config, cast.selection);
  for (const [kind, range] of [['STRENGTH', strengthNodeRange], ['HOOK', hookNodeRange]] as const) {
    const node = kinds.get(kind);
    if (node && (natToBigInt(node.work) < progressWork(total, range[0]) ||
        natToBigInt(node.work) > progressWork(total, range[1]))) invalid('risk node lies outside its locked interval');
  }
  for (const node of [sustain, burst, kinds.get('OPERATION')]) {
    if (!node) continue;
    const load = node.loadN;
    if (load === undefined || (node.kind === 'SUSTAIN' && load <= 0) ||
        (node.kind === 'BURST' && load < sustain.loadN!) ||
        (node.kind === 'OPERATION' && load < burst.loadN!)) invalid('invalid locked load progression');
    const overloaded = line.capacityN <= rod.capacityN
      ? (load > line.capacityN ? 'LINE' : undefined)
      : (load > rod.capacityN ? 'ROD' : undefined);
    const expected = overloaded && `${overloaded}_${node.kind === 'OPERATION' ? 'OPERATION' : 'PHYSICAL'}`;
    if (node.failure !== expected) invalid('locked load and failure do not agree');
  }

  const first = fight.nodes.findIndex(({ failure }) => failure !== undefined);
  if (outcome === 'SUCCESS') {
    if (attempt.failure !== undefined || !physical || first !== -1 || fight.cursor !== fight.nodes.length ||
        work.done !== work.required || work.activeMs < config.timing.fight.minRealMs) {
      invalid('successful attempt has incomplete fight facts');
    }
  } else if (first === -1 || fight.cursor !== first + 1 || attempt.failure !== fight.nodes[first].failure ||
      work.done !== fight.nodes[first].work) {
    invalid('terminal failure does not match the first executed failure node');
  }
}

export function validateTerminal(input: Readonly<GameState>, attempt: Attempt, config: ConfigSnapshot): TerminalOutcome {
  const { fishing } = input;
  const seq = natToBigInt(attempt.seq);
  const { outcome, cast, work } = attempt;
  if (outcome !== 'SUCCESS' && outcome !== 'FAILURE' && outcome !== 'REPLACEMENT' && outcome !== 'EMPTY') {
    invalid('settlement requires a legal terminal outcome');
  }
  if (terminalAttemptSeq(input.saveEpoch, attempt.id) !== seq || attempt.baitDebitKey !== JSON.stringify(['bait', attempt.id]) ||
      fishing.phase !== 'SETTLING' || attempt.phase !== 'SETTLING' || attempt.settled !== false ||
      fishing.prepare !== undefined || fishing.pausedFrom !== undefined || fishing.pauseReason !== undefined ||
      seq !== natToBigInt(fishing.lastTerminalAttemptSeq) + 1n || seq + 1n !== natToBigInt(fishing.nextAttemptSeq)) {
    invalid('terminal attempt facts are inconsistent');
  }
  if (!cast?.selection || natToBigInt(cast.level) < 1n || !elapsed(cast.startedAt) || !elapsed(input.cursorMs) || !elapsed(attempt.activeElapsedMs) ||
      !elapsed(work.activeMs) || !elapsed(work.emptyMs) || work.emptyMs > work.activeMs ||
      work.activeMs > attempt.activeElapsedMs || attempt.activeElapsedMs > input.cursorMs - cast.startedAt ||
      natToBigInt(work.done) > natToBigInt(work.required)) invalid('terminal time or work facts are inconsistent');
  const { region, position } = selectionDefinitions(config, cast.selection);
  if (position.regionId !== region.id || !position.enabled) invalid('cast position is invalid');
  const bounds = outcome === 'EMPTY' ? config.timing.wait : config.timing.fight;
  if (work.activeMs > bounds.maxActiveMs) invalid('terminal stage exceeded its time limit');

  if (outcome === 'SUCCESS' || outcome === 'FAILURE') {
    checkFight(input, attempt, outcome, config);
    return outcome;
  }
  if (attempt.fish !== undefined || attempt.fight !== undefined || attempt.failure !== undefined) {
    invalid('non-capture contains fish, plan or failure');
  }
  if (outcome === 'REPLACEMENT') {
    const event = attempt.replacementEventId && config.events[attempt.replacementEventId];
    if (!event || event.category !== 'REPLACEMENT' || event.id !== attempt.replacementEventId ||
        !elapsed(event.recoveryMs) || event.recoveryMs === 0 ||
        work.required !== (BigInt(event.recoveryMs) * 1_000_000n).toString() || work.done !== work.required ||
        work.activeMs < bounds.minRealMs || work.emptyMs !== 0 ||
        (event.claimKey !== undefined && input.claims.includes(JSON.stringify(['event', event.claimKey])))) {
      invalid('replacement lacks legal recovery or claim facts');
    }
  } else if (attempt.replacementEventId !== undefined || natToBigInt(work.required) === 0n ||
      (work.activeMs < bounds.maxActiveMs && work.emptyMs < config.timing.emptyTimeoutMs)) {
    invalid('empty attempt lacks a waiting timeout');
  }
  return outcome;
}
