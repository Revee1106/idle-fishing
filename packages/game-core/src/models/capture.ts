import type { ConfigSnapshot, CoreApi, DeepReadonly, Failure, FightNode, Nat, PlannedFish, SpeciesDef } from '@idle-fishing/contracts';
import { invalidArgument, numericLimit } from '../faults.ts';
import { probabilityDraw } from '../math/draw.ts';
import { natFromBigInt, natToBigInt } from '../math/nat.ts';
import { lerpCurve, ratio } from '../math/numeric.ts';
import { assertSafeMs, workFromMs } from '../time/work.ts';
import { activeModifiers, referencedPopulation } from './model-environment.ts';
import { configFault, finiteResult, lockedPosition, lockedVersion, nonnegative, positive, proportion, requiredDef } from './invariants.ts';
import { minMax } from './distribution-math.ts';

type Species = DeepReadonly<SpeciesDef>;
const MICRO = 1_000_000;
const ORDER: readonly FightNode['kind'][] = ['SUSTAIN', 'BURST', 'OPERATION', 'STRENGTH', 'HOOK', 'COMPLETE'];

function fishSpecies(fish: PlannedFish, config: ConfigSnapshot): Species {
  if (!fish) throw invalidArgument('missing fish');
  const species = requiredDef(config.species, fish.speciesId, 'fish species');
  if (!Number.isSafeInteger(fish.weightG) || fish.weightG <= 0 ||
      fish.weightG < species.minWeightG || fish.weightG > species.maxWeightG) {
    throw invalidArgument('fish weight is outside the species range');
  }
  return species;
}

function combatAt(weight: number, species: Species) {
  const profile = species.combat;
  const reference = positive(profile.referenceG ?? species.referenceG, 'combat reference weight');
  const w = weight / reference;
  const sustainBase = positive(profile.sustainN, 'sustain force');
  const power = finiteResult(Math.pow(w, nonnegative(profile.sustainExponent, 'sustain exponent')), 'sustain power');
  if (power <= 0) throw numericLimit('sustain power underflows binary64');
  const sustainN = finiteResult(sustainBase * power, 'sustain load');
  if (sustainN <= 0) throw numericLimit('sustain load underflows binary64');
  const burstExtraN = finiteResult(nonnegative(profile.burstExtraN, 'burst force') *
    Math.pow(w, nonnegative(profile.burstExponent, 'burst exponent')), 'burst load');
  return {
    sustainN, burstExtraN,
    hookDifficulty: positive(lerpCurve({ points: [...profile.hookDifficulty.points] }, weight), 'hook difficulty'),
    errorDifficulty: positive(lerpCurve({ points: [...profile.errorDifficulty.points] }, weight), 'error difficulty'),
  };
}

export const combat: CoreApi['combat'] = (fish, config) => combatAt(fish.weightG, fishSpecies(fish, config));

function splitBaseWork(total: bigint, baseMs: number, totalMs: number): bigint {
  // Compute the allocation from the two evaluated binary64 operands without a
  // second floating-point work quantization. Allocate the remaining units to extra.
  const data = new DataView(new ArrayBuffer(8));
  function binaryParts(value: number): { mantissa: bigint; exponent: number } {
    data.setFloat64(0, value);
    const bits = data.getBigUint64(0);
    return { mantissa: (bits & ((1n << 52n) - 1n)) | (1n << 52n), exponent: Number(bits >> 52n) };
  }
  const base = binaryParts(baseMs);
  const full = binaryParts(totalMs);
  const denominator = full.mantissa << BigInt(full.exponent - base.exponent);
  const numerator = total * base.mantissa;
  return (numerator + denominator / 2n) / denominator;
}

function overload(load: number, rod: number, line: number, operation = false): Failure | undefined {
  if (line <= rod && load > line) return operation ? 'LINE_OPERATION' : 'LINE_PHYSICAL';
  if (load > rod) return operation ? 'ROD_OPERATION' : 'ROD_PHYSICAL';
  return undefined;
}

function reduced(value: Nat, curve: ConfigSnapshot['attributes']['fightStrength'], difficulty = 1): number {
  return 1 - proportion(curve.maxEffect, 'attribute reduction') *
    ratio(value, positive(curve.k, 'attribute K'), difficulty);
}

function samplePosition(range: readonly [number, number], draw: number): number {
  const lo = proportion(range[0], 'node lower bound');
  const hi = proportion(range[1], 'node upper bound');
  if (lo > hi) throw configFault('node range is inverted');
  return lo + (hi - lo) * draw;
}

export const capture: CoreApi['capture'] = (fish, cast, draws, config) => {
  lockedVersion(cast, config);
  const position = lockedPosition(cast.selection, config);
  const rod = requiredDef(config.rods, cast.selection.rodId, 'cast rod');
  const line = requiredDef(config.lines, cast.selection.lineId, 'cast line');
  requiredDef(config.baits, cast.selection.baitId, 'cast bait');
  const species = fishSpecies(fish, config);
  const modifiers = activeModifiers(config, fish.environment);
  const population = referencedPopulation(config, fish.environment, modifiers, fish.populationId);
  const band = species.bands.find(({ grade }) => grade === fish.grade);
  if (population.speciesId !== species.id || population.positionId !== position.id ||
      !species.colors.some(({ id }) => id === fish.colorId) || band === undefined ||
      fish.weightG < band.minG || fish.weightG > band.maxG) throw configFault('fish does not match its locked cast');
  assertSafeMs(fish.biteAt, 'bite time');
  assertSafeMs(cast.startedAt, 'cast start');
  if (fish.biteAt < cast.startedAt) throw invalidArgument('bite precedes cast');
  if (!draws) throw invalidArgument('missing capture draws');
  // Validate all five fixed draws before using any, including unused node coordinates.
  for (const draw of [draws.strength, draws.hook, draws.error, draws.strengthAt, draws.hookAt]) probabilityDraw(0, draw);

  const { sustainN, burstExtraN, hookDifficulty, errorDifficulty } = combatAt(fish.weightG, species);
  const profile = species.combat;
  const rules = config.capture;
  const control = positive(rod.control, 'rod control');
  const ds = finiteResult((sustainN / positive(rules.forceReferenceN, 'force reference')) / control, 'strength difficulty');
  if (ds === 0) throw numericLimit('strength difficulty underflows binary64');
  const fStr = ratio(cast.stats.strength, positive(rules.strengthK, 'strength K'), ds);
  const pStrength = finiteResult(proportion(rules.strengthMaxRisk, 'strength maximum risk') *
    Math.pow(1 - fStr, positive(rules.strengthGamma, 'strength gamma')), 'strength risk');
  const controlHook = finiteResult(Math.pow(control, -nonnegative(rules.hookControlExponent, 'hook control exponent')), 'hook control factor');
  const pHook = Math.min(1, finiteResult(proportion(profile.baseHookRisk, 'hook base risk') *
    reduced(cast.stats.skill, rules.hookSkill, hookDifficulty) * controlHook, 'hook risk'));
  const pError = proportion(profile.baseErrorRisk, 'error base risk') * reduced(cast.stats.skill, rules.errorSkill, errorDifficulty);

  const peak = finiteResult(sustainN + burstExtraN * (1 - proportion(line.burstBuffer, 'line burst buffer')), 'peak load');
  const force = nonnegative(lerpCurve({ points: [...profile.errorExtraForceN.points] }, fish.weightG), 'operation extra force');
  const actual = finiteResult(peak + force, 'operation load');
  const rodCap = positive(rod.capacityN, 'rod capacity');
  const lineCap = positive(line.capacityN, 'line capacity');
  const sustain = overload(sustainN, rodCap, lineCap);
  const burst = overload(peak, rodCap, lineCap);
  const operation = overload(actual, rodCap, lineCap, true);
  const physicalPass = sustain === undefined && burst === undefined;
  const successProbability = physicalPass ? (1 - pStrength) * (1 - pHook) * (1 - (operation === undefined ? 0 : pError)) : 0;

  const timing = config.timing;
  const reel = finiteResult(positive(timing.reelOperationMs, 'reel operation time') +
    1000 * nonnegative(cast.requiredLineM, 'cast line length') / positive(timing.reelBaseMps, 'reel base speed'), 'unscaled reel time');
  const baseMs = Math.max(1, finiteResult(reel * reduced(cast.stats.agility, config.attributes.reelAgility) /
    positive(rod.reelEfficiency, 'rod reel efficiency'), 'base reel time'));
  const extraMs = nonnegative(lerpCurve({ points: [...profile.fightBaseMs.points] }, fish.weightG), 'base fight time') *
    reduced(cast.stats.strength, config.attributes.fightStrength, ds);
  const totalMs = finiteResult(baseMs + extraMs, 'unclamped fight time');
  const { minWorkMs, maxWorkMs } = timing.fight;
  assertSafeMs(minWorkMs, 'minimum fight work');
  assertSafeMs(maxWorkMs, 'maximum fight work');
  const totalWork = workFromMs(minMax(totalMs, { min: minWorkMs, max: maxWorkMs }));
  const total = natToBigInt(totalWork);
  const base = splitBaseWork(total, baseMs, totalMs);

  const mandatorySustain = proportion(rules.sustainProgress, 'sustain progress');
  const mandatoryBurst = proportion(rules.burstProgress, 'burst progress');
  if (mandatorySustain > mandatoryBurst) throw configFault('sustain follows burst');
  const strengthAt = samplePosition(rules.strengthNodeRange, draws.strengthAt);
  const hookAt = samplePosition(rules.hookNodeRange, draws.hookAt);
  const nodes: { position: bigint; node: FightNode }[] = [];
  function add(kind: FightNode['kind'], progress: number, failure?: Failure, loadN?: number) {
    const position = total * BigInt(Math.round(progress * MICRO)) / BigInt(MICRO);
    nodes.push({
      position,
      node: { id: kind.toLowerCase(), kind, work: natFromBigInt(position),
        ...(failure === undefined ? {} : { failure }), ...(loadN === undefined ? {} : { loadN }) },
    });
  }
  add('SUSTAIN', mandatorySustain, sustain, sustainN);
  add('BURST', mandatoryBurst, burst, peak);
  if (probabilityDraw(pError, draws.error)) add('OPERATION', mandatoryBurst, operation, actual);
  if (probabilityDraw(pStrength, draws.strength)) add('STRENGTH', strengthAt, 'STRENGTH');
  if (probabilityDraw(pHook, draws.hook)) add('HOOK', hookAt, 'HOOK');
  add('COMPLETE', 1);
  nodes.sort((a, b) => a.position < b.position ? -1 : a.position > b.position ? 1 :
    ORDER.indexOf(a.node.kind) - ORDER.indexOf(b.node.kind));
  return {
    baseWork: natFromBigInt(base), extraWork: natFromBigInt(total - base), totalWork,
    physicalPass, successProbability, nodes: nodes.map(({ node }) => node), cursor: 0,
  };
};
