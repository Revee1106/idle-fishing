import type { CoreApi, Curve, Nat, DurationBounds, Outcome, Failure } from '@idle-fishing/contracts';
import { invalidArgument, numericLimit } from '../faults.ts';
import { clamp, ratio } from '../math/numeric.ts';
import { natFromBigInt, natToBigInt } from '../math/nat.ts';
import { workFromMs } from '../time/work.ts';
import { configFault, finiteResult, lockedPosition, lockedVersion, nonnegative, own, positive, proportion, requiredDef } from './invariants.ts';

const OUTCOMES: readonly Outcome[] = ['SUCCESS', 'FAILURE', 'EMPTY', 'REPLACEMENT', 'CANCELLED'];
const FAILURES: readonly Failure[] = ['STRENGTH', 'HOOK', 'LINE_PHYSICAL', 'ROD_PHYSICAL', 'LINE_OPERATION', 'ROD_OPERATION'];
const NANO_WORK = 1_000_000_000;

function reduction(attribute: Nat, curve: Readonly<Curve>): number {
  const maxEffect = proportion(curve.maxEffect, 'attribute reduction');
  return 1 - maxEffect * ratio(attribute, positive(curve.k, 'attribute K'));
}

function positiveMs(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value <= 0) throw configFault(`${label} must be a positive safe integer`);
  return value;
}

function actionWork(base: number, bounds: Readonly<DurationBounds>): Nat {
  finiteResult(base, 'unclamped action work');
  const { minWorkMs, maxWorkMs } = bounds;
  if (!Number.isSafeInteger(minWorkMs) || !Number.isSafeInteger(maxWorkMs) || minWorkMs < 0 || maxWorkMs < minWorkMs) {
    throw configFault('action work bounds are invalid');
  }
  return workFromMs(clamp(base, minWorkMs, maxWorkMs));
}

function quantizeNano(value: number, label: string): Nat {
  const rounded = Math.round(value);
  if (!Number.isSafeInteger(rounded)) throw numericLimit(`${label} cannot be represented as safe integer work`);
  return natFromBigInt(BigInt(Math.max(1, rounded)));
}

export const castWork: CoreApi['castWork'] = (cast, config) => {
  lockedVersion(cast, config);
  const position = lockedPosition(cast.selection, config);
  const rod = requiredDef(config.rods, cast.selection.rodId, 'cast rod');
  const distance = nonnegative(position.distanceM, 'cast distance');
  const initial = finiteResult(positiveMs(rod.castBaseMs, 'rod castBaseMs') +
    nonnegative(rod.castMsPerM, 'rod castMsPerM') * distance, 'cast base work');
  return actionWork(initial * reduction(cast.stats.agility, config.attributes.castAgility), config.timing.cast);
};

export const waitDemand: CoreApi['waitDemand'] = (u, config) => {
  if (!Number.isFinite(u) || u < 0 || u >= 1) throw invalidArgument('wait U must be in [0,1)');
  const { a, mode, b } = config.timing.triangle;
  if (!Number.isFinite(b) || !(a > 0 && a <= mode && mode <= b) || Math.abs((a + mode + b) / 3 - 1) > 1e-9) {
    throw configFault('invalid wait triangle or mean');
  }
  if (a === b) return quantizeNano(a * NANO_WORK, 'wait demand');
  const span = b - a;
  const pivot = (mode - a) / span;
  const q = u < pivot ? a + Math.sqrt(u * span * (mode - a))
    : b - Math.sqrt((1 - u) * span * (b - mode));
  return quantizeNano(q * NANO_WORK, 'wait demand');
};

export const waitRate: CoreApi['waitRate'] = (cast, dist, config, speedMultiplier) => {
  lockedVersion(cast, config);
  if (!Number.isFinite(speedMultiplier) || speedMultiplier <= 0) throw invalidArgument('wait speed must be finite and positive');
  if (!Number.isFinite(dist.activity) || dist.activity < 0) throw invalidArgument('wait activity must be finite and nonnegative');
  if (dist.empty || dist.activity === 0) return '0';

  const position = lockedPosition(cast.selection, config);
  const rod = requiredDef(config.rods, cast.selection.rodId, 'cast rod');
  const line = requiredDef(config.lines, cast.selection.lineId, 'cast line');
  const bait = requiredDef(config.baits, cast.selection.baitId, 'cast bait');
  const w = proportion(config.timing.signalRodWeight, 'rod signal weight');
  const signal = proportion(rod.sensitivity, 'rod sensitivity') * w + proportion(line.signal, 'line signal') * (1 - w);
  const signalFactor = 1 - proportion(config.timing.signalMaxReduction, 'signal reduction') * signal;
  const perceptionFactor = reduction(cast.stats.perception, config.attributes.bitePerception);
  const activity = finiteResult(dist.activity * positive(bait.attraction, 'bait attraction'), 'wait activity product');
  const meanMs = finiteResult(positiveMs(position.biteBaseMs, 'position biteBaseMs') / activity * perceptionFactor * signalFactor, 'wait mean');
  if (meanMs <= 0) throw numericLimit('wait mean must be strictly positive and representable');
  const cap = natToBigInt(config.timing.maxRateMicro);
  if (cap < 1_000_000n) throw configFault('maxRateMicro must be at least 1000000');
  const capNumber = Number(cap);
  const capMultiplier = Number.isFinite(capNumber) ? capNumber / 1_000_000 : Number(`${cap}e-6`);
  const speed = Math.min(speedMultiplier, capMultiplier);
  return quantizeNano(NANO_WORK / meanMs * speed, 'wait rate');
};

export const prepareWork: CoreApi['prepareWork'] = (cast, outcome, failure, config) => {
  lockedVersion(cast, config);
  if (!OUTCOMES.includes(outcome) || (failure !== undefined && !FAILURES.includes(failure)) ||
      (outcome === 'FAILURE') !== (failure !== undefined)) {
    throw invalidArgument('incompatible prepare outcome and failure');
  }
  const key = failure ?? outcome;
  const ms = own(config.timing.prepareMs, key);
  if (ms === undefined) throw configFault(`missing prepare time for ${key}`);
  const base = positiveMs(ms, 'prepare time') * reduction(cast.stats.agility, config.attributes.prepareAgility);
  return actionWork(base, config.timing.prepare);
};
