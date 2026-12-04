import type { Attempt, ConfigSnapshot, CoreApi, Grade, Id, Nat } from '@idle-fishing/contracts';
import { CoreFault, invalidArgument, numericLimit } from '../faults.ts';
import { mulNatByMultiplier, natFromBigInt, natToBigInt } from '../math/nat.ts';
import { clamp } from '../math/numeric.ts';
import { finiteResult, lockedVersion, nonnegative, own, positive, proportion, requiredDef } from './invariants.ts';

const milestones = ['LARGE', 'GIANT', 'RECORD'] as const;
type Milestone = typeof milestones[number];

type XpClaim =
  | [kind: 'firstSpecies', speciesId: Id]
  | [kind: 'firstRegion', regionId: Id, speciesId: Id]
  | [kind: 'firstColor', speciesId: Id, colorId: Id]
  | [kind: 'milestone', speciesId: Id, grade: Milestone];

/** Stable keys shared with the future settlement transaction. */
export function xpClaimKey(...target: XpClaim): Id {
  return JSON.stringify(target);
}

export const xpNormal: CoreApi['xpNormal'] = (fish, config) => {
  if (!fish) throw invalidArgument('missing fish');
  const species = requiredDef(config.species, fish.speciesId, 'fish species');
  const weight = fish.weightG;
  if (!Number.isSafeInteger(weight) || weight <= 0 || weight < species.minWeightG || weight > species.maxWeightG) {
    throw invalidArgument('fish weight is outside the locked species range');
  }
  const xp = species.xp;
  const reference = positive(xp.referenceG ?? species.referenceG, 'XP reference weight');
  const exponent = finiteResult(xp.weightExponent, 'XP weight exponent');
  const relativeWeight = finiteResult(weight / reference, 'XP relative weight');
  const power = finiteResult(Math.pow(relativeWeight, exponent), 'XP weight power');
  const multiplier = clamp(power, xp.weightMultiplier.min, xp.weightMultiplier.max);
  const amount = mulNatByMultiplier(xp.baseXp, multiplier);
  return amount === '0' ? '1' : amount;
};

function failureXp(attempt: Attempt, config: ConfigSnapshot): Nat {
  const { fight, fish, failure } = attempt;
  if (!fight || !fish || !failure) throw invalidArgument('failure XP requires a fish, fight plan and terminal failure');
  // A terminal attempt cannot have executed any later failure node. Work may
  // already have advanced beyond the first failure within the same time slice.
  const node = fight.nodes.find((entry) => entry.failure !== undefined);
  if (node?.failure !== failure) throw invalidArgument('terminal failure does not match the first failure node');
  const total = natToBigInt(fight.totalWork);
  const at = natToBigInt(node.work);
  const done = natToBigInt(attempt.work.done);
  if (at > done || done > total || natToBigInt(attempt.work.required) !== total) {
    throw invalidArgument('invalid terminal fight progress');
  }
  if (!fight.physicalPass || at === 0n) return '0';

  const progress = finiteResult(Number(at), 'failure work') / finiteResult(Number(total), 'total fight work');
  const { failRatio, failXpCap, capabilityExponent } = config.growth;
  const probability = proportion(fight.successProbability, 'capture success probability');
  const capability = finiteResult(Math.pow(probability, nonnegative(capabilityExponent, 'capability exponent')), 'failure capability');
  const multiplier = proportion(failRatio, 'failure XP ratio') * progress * capability;
  const xp = natToBigInt(mulNatByMultiplier(xpNormal(fish, config), multiplier, 'floor'));
  const cap = natToBigInt(failXpCap);
  return natFromBigInt(xp < cap ? xp : cap);
}

function milestoneIndex(grade: Grade): number {
  return milestones.findIndex((milestone) => milestone === grade);
}

export const xpSettlement: CoreApi['xpSettlement'] = (attempt, flags, recordBefore, claims, config) => {
  const { outcome, fish } = attempt;
  if (outcome === 'CANCELLED' || outcome === 'EMPTY' || outcome === 'REPLACEMENT') {
    return { total: '0', parts: {}, newClaimKeys: [] };
  }
  if (attempt.phase !== 'SETTLING' || (outcome !== 'SUCCESS' && outcome !== 'FAILURE')) {
    throw invalidArgument('XP settlement requires a terminal outcome');
  }
  lockedVersion(attempt.cast, config);
  if (outcome === 'FAILURE') {
    const amount = failureXp(attempt, config);
    return { total: amount, parts: { failure: amount }, newClaimKeys: [] };
  }

  if (!fish) throw invalidArgument('success XP requires a fish');
  const species = requiredDef(config.species, fish.speciesId, 'fish species');
  const color = species.colors.find(({ id }) => id === fish.colorId);
  if (!color) throw new CoreFault('CONFIG_INVALID', `missing fish color: ${fish.colorId}`);

  const { speciesId, weightG, colorId, grade } = fish;
  const baseline = recordBefore?.rewardBaselineG;
  if (recordBefore && (recordBefore.scopeKey !== JSON.stringify(['species', speciesId]) ||
      !Number.isSafeInteger(recordBefore.maxG) || baseline === undefined ||
      !Number.isSafeInteger(baseline) || baseline <= 0 || baseline > recordBefore.maxG)) {
    throw new CoreFault('INVARIANT_VIOLATION', 'invalid pre-settlement species record or reward baseline');
  }

  const xp = species.xp;
  const normal = xpNormal(fish, config);
  const parts: Record<string, Nat> = { normal };
  const newClaimKeys: Id[] = [];
  const claimed = new Set(claims);
  let total = natToBigInt(normal);
  let recordBaselineG: number | undefined;
  function add(part: string, amount: Nat) {
    total += natToBigInt(amount);
    parts[part] = amount;
  }
  function addOnce(part: string, key: Id, amount: Nat | undefined) {
    if (claimed.has(key) || amount === undefined) return;
    add(part, amount);
    claimed.add(key);
    newClaimKeys.push(key);
  }

  if (colorId !== 'normal') add('color', mulNatByMultiplier(normal, proportion(color.xpBonusRate, 'color XP rate')));
  if (flags.firstSpecies) addOnce('firstSpecies', xpClaimKey('firstSpecies', speciesId), xp.firstSpeciesXp);
  if (flags.firstRegion) {
    addOnce('firstRegion', xpClaimKey('firstRegion', attempt.cast.selection.regionId, speciesId), xp.firstRegionXp);
  }
  if (flags.firstColor && colorId !== 'normal') {
    addOnce('firstColor', xpClaimKey('firstColor', speciesId, colorId), own(xp.firstColorXp, colorId));
  }

  if (!recordBefore) {
    recordBaselineG = weightG;
  } else if (baseline !== undefined && weightG > recordBefore.maxG) {
    const rules = config.growth;
    const relative = proportion(rules.recordRelativeThreshold, 'record relative threshold');
    const threshold = Math.max(rules.recordAbsoluteThresholdG, Math.ceil(baseline * relative));
    if (!Number.isSafeInteger(threshold) || threshold < 0) throw numericLimit('invalid record threshold');
    if (weightG - baseline >= threshold && natToBigInt(rules.recordRewardXp) > 0n) {
      add('record', rules.recordRewardXp);
      recordBaselineG = weightG;
    }
  }

  const reached = milestoneIndex(grade);
  for (let index = 0; index <= reached; index++) {
    const milestone = milestones[index];
    if (recordBefore?.milestones.includes(milestone)) continue;
    addOnce(`milestone${milestone}`, xpClaimKey('milestone', speciesId, milestone), xp.milestoneXp[milestone]);
  }

  return { total: natFromBigInt(total), parts, newClaimKeys,
    ...(recordBaselineG === undefined ? {} : { recordBaselineG }) };
};

/** ceil(A * level^B) >= 1 with the frozen finite-range guards (doc 16 M07). */
export function nextLevelXp(level: Nat, config: ConfigSnapshot): Nat {
  const value = natToBigInt(level);
  if (value < 1n) throw invalidArgument('level must be positive');
  const formulaLevel = Number(value);
  if (!Number.isSafeInteger(formulaLevel)) throw numericLimit('level exceeds the safe continuous formula range');
  const a = positive(config.growth.nextLevelA, 'next-level base');
  const b = positive(config.growth.nextLevelB, 'next-level exponent');
  const next = finiteResult(a * Math.pow(formulaLevel, b), 'next-level XP');
  return natFromBigInt(BigInt(Math.max(1, Math.ceil(next))));
}

export const grantXp: CoreApi['grantXp'] = (state, amount, config) => {
  let level = natToBigInt(state.level);
  if (level < 1n) throw invalidArgument('level must be positive');
  const grant = natToBigInt(amount);
  let remaining = natToBigInt(state.xpInLevel) + grant;
  const total = natToBigInt(state.totalXp) + grant;
  const unspent = natToBigInt(state.unspentPoints);
  const granted = natToBigInt(state.totalPointsGranted);
  const pointsPerLevel = natToBigInt(config.attributes.pointsPerLevel);
  const { maxLevelUpsPerTransaction } = config.growth;
  if (!Number.isSafeInteger(maxLevelUpsPerTransaction) || maxLevelUpsPerTransaction < 1) {
    throw new CoreFault('CONFIG_INVALID', 'invalid level-up transaction limit');
  }
  const limit = BigInt(maxLevelUpsPerTransaction);
  let levels = 0n;

  for (;;) {
    const required = BigInt(nextLevelXp(natFromBigInt(level), config));
    if (remaining < required) break;
    if (levels === limit) throw numericLimit('level-up transaction limit exceeded');
    remaining -= required;
    level++;
    levels++;
  }

  const earned = levels * pointsPerLevel;
  return { level: natFromBigInt(level), xpInLevel: natFromBigInt(remaining), totalXp: natFromBigInt(total),
    unspent: natFromBigInt(unspent + earned), totalPointsGranted: natFromBigInt(granted + earned), levels: natFromBigInt(levels) };
};
