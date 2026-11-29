/**
 * Runtime JSON Schema for the frozen configuration types (doc 16 §10.3).
 *
 * The frozen contract is TypeScript-only, so this module implements the
 * runtime counterpart explicitly: required fields, no unknown fields,
 * discriminated unions, dictionary key rules, units/ranges and canonical
 * Nat/Signed strings. It performs no defaulting.
 */
import type { ConfigIssue } from '@idle-fishing/contracts';
import {
  FORBIDDEN_KEYS,
  ID_PATTERN,
  isFiniteNumber,
  isNat,
  isPlainObject,
  isSafeNonNegativeInt,
  isSafePositiveInt,
  isSigned,
  makeIssue,
  pointer,
  SHA256_HEX_PATTERN,
} from './util.ts';
import { CONFIG_COLLECTION_KEYS } from './manifest.ts';

export type SchemaNode =
  | { k: 'string'; id?: boolean; nat?: boolean; signed?: boolean; sha256?: boolean; enum?: readonly string[] }
  | { k: 'number'; int?: boolean; safe?: boolean; min?: number; max?: number; gt?: number }
  | { k: 'boolean' }
  | { k: 'literal'; value: string | number | boolean }
  | { k: 'array'; items: SchemaNode; unique?: boolean }
  | { k: 'tuple'; items: readonly SchemaNode[] }
  | { k: 'dict'; value: SchemaNode }
  | { k: 'record'; keys: readonly string[]; value: SchemaNode }
  | { k: 'partialRecord'; keys: readonly string[]; value: SchemaNode }
  | { k: 'object'; fields: Record<string, SchemaNode>; optional?: readonly string[] }
  | { k: 'union'; field: string; variants: readonly { tags: readonly string[]; node: SchemaNode }[] }
  | { k: 'lazy'; get: () => SchemaNode };

const STAT_KEYS = ['strength', 'skill', 'agility', 'perception', 'luck'] as const;
const GRADES = ['TINY', 'SMALL', 'NORMAL', 'LARGE', 'GIANT', 'RECORD'] as const;
const RARITIES = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'] as const;
const OUTCOMES = ['SUCCESS', 'FAILURE', 'EMPTY', 'REPLACEMENT', 'CANCELLED'] as const;
const FAILURES = ['STRENGTH', 'HOOK', 'LINE_PHYSICAL', 'ROD_PHYSICAL', 'LINE_OPERATION', 'ROD_OPERATION'] as const;
const WATERS = ['FRESH', 'SALT', 'SPECIAL'] as const;
const BAIT_KINDS = ['FREE', 'CONSUMABLE', 'REUSABLE'] as const;
const CMP = ['EQ', 'GTE', 'LTE'] as const;
const STAT_KEYS_ALL = [
  'attempts', 'successes', 'failures', 'empty', 'cancelled', 'caughtWeightG', 'goldIn', 'goldOut', 'baitUsed', 'fishingMs', 'paidResets',
] as const;

const str = (options: Omit<Extract<SchemaNode, { k: 'string' }>, 'k'> = {}): SchemaNode => ({ k: 'string', ...options });
const idNode: SchemaNode = str({ id: true });
const natNode: SchemaNode = str({ nat: true });
const signedNode: SchemaNode = str({ signed: true });
const shaNode: SchemaNode = str({ sha256: true });
const enumNode = (values: readonly string[]): SchemaNode => str({ enum: values });
const numNode: SchemaNode = { k: 'number' };
const gt0 = (): SchemaNode => ({ k: 'number', gt: 0 });
const nonNeg = (): SchemaNode => ({ k: 'number', min: 0 });
const intNonNeg: SchemaNode = { k: 'number', int: true, safe: true, min: 0 };
const intPos: SchemaNode = { k: 'number', int: true, safe: true, min: 1 };
const ratioNode: SchemaNode = { k: 'number', min: 0, max: 1 };
const multNode: SchemaNode = { k: 'number', min: 0 };
const msNode = intNonNeg;
const gramNode = intPos;
const boolNode: SchemaNode = { k: 'boolean' };
const litNode = (value: string | number | boolean): SchemaNode => ({ k: 'literal', value });
const arrNode = (items: SchemaNode, unique = false): SchemaNode => ({ k: 'array', items, unique });
const tupleNode = (items: readonly SchemaNode[]): SchemaNode => ({ k: 'tuple', items });
const dictNode = (value: SchemaNode): SchemaNode => ({ k: 'dict', value });
const recordNode = (keys: readonly string[], value: SchemaNode): SchemaNode => ({ k: 'record', keys, value });
const partialRecordNode = (keys: readonly string[], value: SchemaNode): SchemaNode => ({ k: 'partialRecord', keys, value });
const objNode = (fields: Record<string, SchemaNode>, optional: readonly string[] = []): SchemaNode => ({
  k: 'object',
  fields,
  optional,
});
const unionNode = (
  field: string,
  variants: readonly { tags: readonly string[]; node: SchemaNode }[]
): SchemaNode => ({ k: 'union', field, variants });
const lazyNode = (get: () => SchemaNode): SchemaNode => ({ k: 'lazy', get });

const statsSchema = recordNode(STAT_KEYS, natNode);
const curveSchema = objNode({ k: gt0(), maxEffect: ratioNode });
const luckCurveSchema = objNode({ k: gt0(), maxMultiplier: gt0() });
const boundsSchema = objNode({ min: numNode, max: numNode });
const durationSchema = objNode({ minRealMs: msNode, maxActiveMs: msNode, minWorkMs: msNode, maxWorkMs: msNode });
const piecewiseSchema = objNode({ points: arrNode(objNode({ x: numNode, y: numNode })) });
const versionSchema = objNode({ schemaVersion: intNonNeg, configVersion: idNode, engineVersion: idNode });

const conditionSchema: SchemaNode = lazyNode(() =>
  unionNode('type', [
    { tags: ['ALL', 'ANY'], node: objNode({ type: enumNode(['ALL', 'ANY']), children: arrNode(conditionSchema) }) },
    { tags: ['NOT'], node: objNode({ type: litNode('NOT'), child: conditionSchema }) },
    {
      tags: ['REGION_UNLOCKED', 'POSITION_DISCOVERED', 'DISCOVERY', 'EQUIPMENT_OWNED', 'ACHIEVEMENT',
        'CURRENT_REGION', 'CURRENT_POSITION', 'CURRENT_BAIT', 'CURRENT_ROD', 'DAY_PHASE', 'WEATHER'],
      node: objNode({
        type: enumNode(['REGION_UNLOCKED', 'POSITION_DISCOVERED', 'DISCOVERY', 'EQUIPMENT_OWNED', 'ACHIEVEMENT',
          'CURRENT_REGION', 'CURRENT_POSITION', 'CURRENT_BAIT', 'CURRENT_ROD', 'DAY_PHASE', 'WEATHER']),
        id: idNode,
      }),
    },
    { tags: ['LEVEL'], node: objNode({ type: litNode('LEVEL'), min: natNode }) },
    {
      tags: ['SPECIES_COUNT'],
      node: objNode({ type: litNode('SPECIES_COUNT'), min: intNonNeg, regionId: idNode }, ['regionId']),
    },
    {
      tags: ['RECORD'],
      node: objNode({ type: litNode('RECORD'), speciesId: idNode, minG: gramNode, regionId: idNode }, ['regionId']),
    },
    {
      tags: ['STAT'],
      node: objNode({ type: litNode('STAT'), key: enumNode(STAT_KEYS_ALL), cmp: enumNode(CMP), value: natNode }),
    },
    { tags: ['ELIGIBLE_ATTEMPTS'], node: objNode({ type: litNode('ELIGIBLE_ATTEMPTS'), pityId: idNode, min: natNode }) },
    { tags: ['OUTCOME'], node: objNode({ type: litNode('OUTCOME'), value: enumNode(OUTCOMES) }) },
    { tags: ['FISH_SPECIES', 'FISH_COLOR'], node: objNode({ type: enumNode(['FISH_SPECIES', 'FISH_COLOR']), id: idNode }) },
    { tags: ['FISH_WEIGHT'], node: objNode({ type: litNode('FISH_WEIGHT'), cmp: enumNode(CMP), weightG: gramNode }) },
  ])
);

const rewardSchema: SchemaNode = unionNode('type', [
  { tags: ['GOLD', 'XP'], node: objNode({ type: enumNode(['GOLD', 'XP']), amount: natNode }) },
  { tags: ['BAIT'], node: objNode({ type: litNode('BAIT'), baitId: idNode, count: natNode }) },
  {
    tags: ['EQUIPMENT'],
    node: objNode({ type: litNode('EQUIPMENT'), equipmentId: idNode, duplicateRewardId: idNode }, ['duplicateRewardId']),
  },
  { tags: ['DISCOVERY'], node: objNode({ type: litNode('DISCOVERY'), discoveryId: idNode }) },
  { tags: ['COSMETIC'], node: objNode({ type: litNode('COSMETIC'), cosmeticId: idNode }) },
]);

const attributeRulesSchema = objNode({
  initial: statsSchema,
  pointsPerLevel: natNode,
  castAgility: curveSchema,
  reelAgility: curveSchema,
  prepareAgility: curveSchema,
  bitePerception: curveSchema,
  fightStrength: curveSchema,
});

const rodDefSchema = objNode({
  id: idNode,
  nameKey: idNode,
  type: idNode,
  quality: idNode,
  isSpecial: boolNode,
  statBonus: statsSchema,
  maxCastM: numNode,
  maxDepthM: numNode,
  capacityN: numNode,
  control: numNode,
  sensitivity: ratioNode,
  reelEfficiency: numNode,
  castBaseMs: msNode,
  castMsPerM: numNode,
  useCondition: conditionSchema,
});

const lineDefSchema = objNode({
  id: idNode,
  nameKey: idNode,
  material: idNode,
  quality: idNode,
  lengthM: numNode,
  capacityN: numNode,
  stealth: ratioNode,
  burstBuffer: ratioNode,
  signal: ratioNode,
  useCondition: conditionSchema,
});

const baitDefSchema = objNode({
  id: idNode,
  nameKey: idNode,
  kind: enumNode(BAIT_KINDS),
  attraction: numNode,
  speciesPreference: objNode({
    default: numNode,
    byDiet: dictNode(numNode),
    bySpecies: dictNode(numNode),
    byRegionSpecies: dictNode(dictNode(numNode)),
  }),
  weightPreference: objNode({
    defaultByGrade: recordNode(GRADES, numNode),
    bySpeciesGrade: dictNode(partialRecordNode(GRADES, numNode)),
  }),
  useCondition: conditionSchema,
  referenceGold: natNode,
  adSupplyTier: idNode,
}, ['adSupplyTier']);

const regionDefSchema = objNode({
  id: idNode,
  nameKey: idNode,
  waterType: enumNode(WATERS),
  hidden: boolNode,
  unlockCondition: conditionSchema,
  unlockCostGold: natNode,
  weatherProfileId: idNode,
  eventIds: arrNode(idNode, true),
});

const positionDefSchema = objNode({
  id: idNode,
  regionId: idNode,
  distanceBand: idNode,
  depthBand: idNode,
  distanceM: numNode,
  depthM: numNode,
  hidden: boolNode,
  discoveryId: idNode,
  enabled: boolNode,
  biteBaseMs: msNode,
}, ['discoveryId']);

const populationDefSchema: SchemaNode = objNode({
  id: idNode,
  positionId: idNode,
  speciesId: idNode,
  baseWeight: numNode,
  activityMultiplier: numNode,
  gradeMultipliers: partialRecordNode(GRADES, numNode),
  colorMultipliers: dictNode(numNode),
  environmentProfileId: idNode,
  eligibility: conditionSchema,
});

const weightBandSchema = objNode({ grade: enumNode(GRADES), minG: gramNode, maxG: gramNode, baseWeight: numNode, shapeAlpha: numNode });
const colorDefSchema = objNode({ id: idNode, baseWeight: numNode, priceMultiplier: numNode, xpBonusRate: ratioNode, assetKey: idNode });

const combatProfileSchema = objNode({
  referenceG: gramNode,
  sustainN: numNode,
  burstExtraN: numNode,
  sustainExponent: numNode,
  burstExponent: numNode,
  hookDifficulty: piecewiseSchema,
  baseHookRisk: ratioNode,
  errorDifficulty: piecewiseSchema,
  baseErrorRisk: ratioNode,
  errorExtraForceN: piecewiseSchema,
  fightBaseMs: piecewiseSchema,
}, ['referenceG']);

const xpProfileSchema = objNode({
  baseXp: natNode,
  referenceG: gramNode,
  weightExponent: numNode,
  weightMultiplier: boundsSchema,
  firstSpeciesXp: natNode,
  firstRegionXp: natNode,
  firstColorXp: dictNode(natNode),
  milestoneXp: partialRecordNode(GRADES, natNode),
}, ['referenceG']);

const speciesDefSchema = objNode({
  id: idNode,
  nameKey: idNode,
  rarity: enumNode(RARITIES),
  diet: idNode,
  waterType: enumNode(WATERS),
  visibility: enumNode(['NORMAL', 'HIDDEN']),
  minWeightG: gramNode,
  maxWeightG: gramNode,
  referenceG: gramNode,
  wariness: ratioNode,
  baseActivity: numNode,
  bands: arrNode(weightBandSchema),
  colors: arrNode(colorDefSchema),
  combat: combatProfileSchema,
  xp: xpProfileSchema,
  price: objNode({ baseGold: natNode, referenceG: gramNode, weightExponent: numNode }, ['referenceG']),
  aquariumSpace: piecewiseSchema,
  compatibilityTags: arrNode(idNode),
  habitHintKeys: arrNode(idNode),
  publicRegionIds: arrNode(idNode),
});

const dayPhaseSchema = objNode({ id: idNode, startMinute: intNonNeg, endMinute: intNonNeg });

const weatherProfileSchema = objNode({
  id: idNode,
  initial: dictNode(numNode),
  transitions: dictNode(dictNode(numNode)),
  durationGameMs: dictNode(objNode({ min: msNode, max: msNode })),
});

const envFactorsSchema = objNode({
  activity: numNode,
  speciesWeight: numNode,
  grade: partialRecordNode(GRADES, numNode),
  color: dictNode(numNode),
  prohibited: boolNode,
});

const environmentProfileSchema = objNode({ id: idNode, byDay: dictNode(envFactorsSchema), byWeather: dictNode(envFactorsSchema) });

const modifierSchema: SchemaNode = unionNode('channel', [
  {
    tags: ['ACTIVITY', 'SPECIES_WEIGHT'],
    node: objNode({
      channel: enumNode(['ACTIVITY', 'SPECIES_WEIGHT']), factor: multNode, regionId: idNode, positionId: idNode, speciesId: idNode,
    }, ['positionId', 'speciesId']),
  },
  {
    tags: ['GRADE_WEIGHT'],
    node: objNode({
      channel: litNode('GRADE_WEIGHT'), factor: multNode, grade: enumNode(GRADES), regionId: idNode, positionId: idNode, speciesId: idNode,
    }, ['positionId', 'speciesId']),
  },
  {
    tags: ['COLOR_WEIGHT'],
    node: objNode({
      channel: litNode('COLOR_WEIGHT'), factor: multNode, colorId: idNode, regionId: idNode, positionId: idNode, speciesId: idNode,
    }, ['positionId', 'speciesId']),
  },
  { tags: ['TEMP_POPULATION'], node: objNode({ channel: litNode('TEMP_POPULATION'), population: populationDefSchema, regionId: idNode }) },
  {
    tags: ['PROHIBIT'],
    node: objNode({ channel: litNode('PROHIBIT'), regionId: idNode, positionId: idNode, speciesId: idNode }, ['positionId', 'speciesId']),
  },
]);

const pityDefSchema = objNode({
  id: idNode,
  eligible: conditionSchema,
  targetDiscoveryId: idNode,
  targetEquipmentId: idNode,
  curve: piecewiseSchema,
  maxMultiplier: gt0(),
}, ['targetDiscoveryId', 'targetEquipmentId']);

const eventDefSchema: SchemaNode = unionNode('category', [
  {
    tags: ['ENVIRONMENT'],
    node: objNode({
      id: idNode, category: litNode('ENVIRONMENT'), regionId: idNode, eligibility: conditionSchema, stackGroup: idNode,
      checkEveryGameMs: msNode, durationGameMs: msNode, chance: ratioNode, modifiers: arrNode(modifierSchema),
    }),
  },
  {
    tags: ['REPLACEMENT'],
    node: objNode({
      id: idNode, category: litNode('REPLACEMENT'), trigger: litNode('BEFORE_DRAW'), eligibility: conditionSchema,
      chance: ratioNode, luck: luckCurveSchema, pityId: idNode, rewardId: idNode, claimKey: idNode, recoveryMs: msNode,
    }, ['luck', 'pityId', 'claimKey']),
  },
  {
    tags: ['EXTRA', 'DISCOVERY'],
    node: objNode({
      id: idNode, category: enumNode(['EXTRA', 'DISCOVERY']), trigger: litNode('AFTER_SETTLEMENT'), eligibility: conditionSchema,
      chance: ratioNode, luck: luckCurveSchema, pityId: idNode, rewardId: idNode, claimKey: idNode,
    }, ['luck', 'pityId', 'claimKey']),
  },
  { tags: ['ENCOUNTER'], node: objNode({ id: idNode, category: litNode('ENCOUNTER'), eligibility: conditionSchema, presentationKey: idNode }) },
]);

const discoveryDefSchema = objNode({
  id: idNode,
  hidden: boolNode,
  condition: conditionSchema,
  unlockRegionIds: arrNode(idNode, true),
  unlockPositionIds: arrNode(idNode, true),
  logKey: idNode,
});

const achievementDefSchema = objNode({
  id: idNode,
  nameKey: idNode,
  visibility: enumNode(['NORMAL', 'HIDDEN']),
  condition: conditionSchema,
  rewardId: idNode,
  stageGroup: idNode,
  stageOrder: intNonNeg,
}, ['stageGroup', 'stageOrder']);

const itemRefSchema: SchemaNode = unionNode('kind', [
  { tags: ['ROD', 'LINE', 'BAIT'], node: objNode({ kind: enumNode(['ROD', 'LINE', 'BAIT']), id: idNode }) },
]);

const shopOfferSchema = objNode({
  id: idNode,
  scopeRegionId: idNode,
  item: itemRefSchema,
  priceGold: natNode,
  condition: conditionSchema,
  enabled: boolNode,
}, ['scopeRegionId']);

const warehouseTierSchema = objNode({ id: idNode, previousId: idNode, capacity: intPos, costGold: natNode }, ['previousId']);
const slotTierSchema = objNode({ id: idNode, previousId: idNode, capacity: intPos, costGold: natNode }, ['previousId']);

const tankTypeSchema = objNode({
  id: idNode,
  waterType: enumNode(WATERS),
  allowedTags: arrNode(idNode, true),
  maxWeightG: gramNode,
  spaceUnits: natNode,
  priceGold: natNode,
  condition: conditionSchema,
  upgradeFromIds: arrNode(idNode, true),
});

const timingRulesSchema = objNode({
  cast: durationSchema,
  wait: durationSchema,
  fight: durationSchema,
  prepare: durationSchema,
  prepareMs: recordNode([...OUTCOMES, ...FAILURES], msNode),
  reelOperationMs: msNode,
  reelBaseMps: numNode,
  signalRodWeight: ratioNode,
  signalMaxReduction: ratioNode,
  triangle: objNode({ a: numNode, mode: numNode, b: numNode }),
  activity: boundsSchema,
  emptyTimeoutMs: msNode,
  maxRateMicro: natNode,
});

const probabilityRulesSchema = objNode({
  stealthMaxLoss: ratioNode,
  speciesLuck: recordNode(RARITIES, luckCurveSchema),
  gradeLuck: recordNode(GRADES, luckCurveSchema),
  colorLuck: dictNode(luckCurveSchema),
  activityBounds: boundsSchema,
  speciesBounds: boundsSchema,
  gradeBounds: boundsSchema,
  colorBounds: boundsSchema,
  specialColorCap: ratioNode,
  replacementCap: ratioNode,
  extraCap: ratioNode,
});

const captureRulesSchema = objNode({
  forceReferenceN: gt0(),
  strengthK: gt0(),
  strengthMaxRisk: ratioNode,
  strengthGamma: multNode,
  hookSkill: curveSchema,
  errorSkill: curveSchema,
  hookControlExponent: multNode,
  sustainProgress: ratioNode,
  burstProgress: ratioNode,
  strengthNodeRange: tupleNode([ratioNode, ratioNode]),
  hookNodeRange: tupleNode([ratioNode, ratioNode]),
});

const growthRulesSchema = objNode({
  nextLevelA: gt0(),
  nextLevelB: gt0(),
  failRatio: ratioNode,
  failXpCap: natNode,
  capabilityExponent: multNode,
  recordRelativeThreshold: ratioNode,
  recordAbsoluteThresholdG: gramNode,
  recordRewardXp: natNode,
  maxLevelUpsPerTransaction: intPos,
});

const economyRulesSchema = objNode({
  minSaleGold: natNode,
  resetInitialGold: natNode,
  resetMultiplier: intPos,
  resetCapGold: natNode,
  freeResetCount: intNonNeg,
  freeResetMaxLevel: natNode,
});

const offlineRulesSchema = objNode({ tiers: arrNode(objNode({ minLevel: natNode, allowanceMs: msNode })), maxMs: msNode });

const adsRulesSchema = objNode({
  speedMultiplier: gt0(),
  speedDurationMs: msNode,
  speedDailyLimit: intNonNeg,
  extensionMs: msNode,
  extensionDailyLimit: intNonNeg,
  goldRate: ratioNode,
  goldCap: natNode,
  goldClaimWindowMs: msNode,
  requestTimeoutMs: msNode,
  baitSupply: dictNode(objNode({ count: natNode, quotaGroup: idNode, dailyLimit: intPos })),
  resetDailyLimit: intNonNeg,
  quotaTimezoneOffsetMinutes: intNonNeg,
});

const persistenceSchema = objNode({
  autoSaveIntervalMs: msNode,
  checkpointMaxNodes: intNonNeg,
  deleteConfirmMs: msNode,
  clockToleranceMs: msNode,
});

const inventorySchema = objNode({
  baitStockLimit: natNode,
  maxBatch: intNonNeg,
  maxPageSize: intPos,
  maxEventSteps: intPos,
  maxLedgerEntries: intPos,
  maxRecentSettlements: intNonNeg,
  maxClosedReports: intNonNeg,
});

const worldSchema = objNode({ anchorRealMs: msNode, anchorGameMs: msNode, speed: litNode(12), dayPhases: arrNode(dayPhaseSchema) });
const cosmeticSchema = objNode({ id: idNode, kind: enumNode(['TITLE', 'AVATAR_FRAME', 'DECOR']), nameKey: idNode });

export const gameConfigSchema: SchemaNode = objNode({
  version: versionSchema,
  cosmetics: dictNode(cosmeticSchema),
  contentHash: shaNode,
  experiment: boolNode,
  initial: objNode({
    regionId: idNode,
    positionId: idNode,
    rodId: idNode,
    lineId: idNode,
    freeBaitId: idNode,
    warehouseTierId: idNode,
    slotTierId: idNode,
    gold: natNode,
  }),
  attributes: attributeRulesSchema,
  admission: objNode({ lineReserve: ratioNode }),
  timing: timingRulesSchema,
  probability: probabilityRulesSchema,
  capture: captureRulesSchema,
  growth: growthRulesSchema,
  economy: economyRulesSchema,
  offline: offlineRulesSchema,
  ads: adsRulesSchema,
  persistence: persistenceSchema,
  inventory: inventorySchema,
  world: worldSchema,
  rods: dictNode(rodDefSchema),
  lines: dictNode(lineDefSchema),
  baits: dictNode(baitDefSchema),
  regions: dictNode(regionDefSchema),
  positions: dictNode(positionDefSchema),
  populations: dictNode(populationDefSchema),
  species: dictNode(speciesDefSchema),
  weather: dictNode(weatherProfileSchema),
  environment: dictNode(environmentProfileSchema),
  events: dictNode(eventDefSchema),
  pity: dictNode(pityDefSchema),
  discoveries: dictNode(discoveryDefSchema),
  achievements: dictNode(achievementDefSchema),
  rewards: dictNode(objNode({ id: idNode, items: arrNode(rewardSchema) })),
  offers: dictNode(shopOfferSchema),
  warehouse: dictNode(warehouseTierSchema),
  slots: dictNode(slotTierSchema),
  tanks: dictNode(tankTypeSchema),
});

const configCollectionKeyNode = enumNode(CONFIG_COLLECTION_KEYS);

export const manifestSchema: SchemaNode = objNode({
  version: versionSchema,
  legacyRulesetVersion: idNode,
  contentPackId: idNode,
  contentHash: shaNode,
  experiment: boolNode,
  enabledFeatures: arrNode(idNode, true),
  collections: arrNode(objNode({ collection: configCollectionKeyNode, count: intNonNeg, sha256: shaNode })),
}, ['legacyRulesetVersion']);

export function validateNode(
  node: SchemaNode,
  value: unknown,
  path: string,
  issues: ConfigIssue[]
): void {
  switch (node.k) {
    case 'string': {
      if (typeof value !== 'string') {
        issues.push(makeIssue(path, 'SCHEMA_TYPE', 'expected string'));
        return;
      }
      if (node.id === true && !ID_PATTERN.test(value)) {
        issues.push(makeIssue(path, 'ID_INVALID', `invalid id ${JSON.stringify(value)}`));
      }
      if (node.nat === true && !isNat(value)) {
        issues.push(makeIssue(path, 'NAT_INVALID', `invalid Nat ${JSON.stringify(value)}`));
      }
      if (node.signed === true && !isSigned(value)) {
        issues.push(makeIssue(path, 'SIGNED_INVALID', `invalid Signed ${JSON.stringify(value)}`));
      }
      if (node.sha256 === true && !SHA256_HEX_PATTERN.test(value)) {
        issues.push(makeIssue(path, 'SHA256_INVALID', 'expected lowercase 64-hex SHA-256'));
      }
      if (node.enum !== undefined && !node.enum.includes(value)) {
        issues.push(makeIssue(path, 'SCHEMA_ENUM', `expected one of ${node.enum.join(', ')}`));
      }
      return;
    }
    case 'number': {
      if (typeof value !== 'number' || !isFiniteNumber(value)) {
        issues.push(makeIssue(path, 'SCHEMA_TYPE', 'expected finite number'));
        return;
      }
      if ((node.int === true || node.safe === true) && !Number.isInteger(value)) {
        issues.push(makeIssue(path, 'SCHEMA_NUMBER', 'expected integer'));
        return;
      }
      if (node.safe === true && !Number.isSafeInteger(value)) {
        issues.push(makeIssue(path, 'SCHEMA_NUMBER', 'expected safe integer'));
      }
      if (node.min !== undefined && value < node.min) {
        issues.push(makeIssue(path, 'SCHEMA_NUMBER', `must be >= ${node.min}`));
      }
      if (node.max !== undefined && value > node.max) {
        issues.push(makeIssue(path, 'SCHEMA_NUMBER', `must be <= ${node.max}`));
      }
      if (node.gt !== undefined && !(value > node.gt)) {
        issues.push(makeIssue(path, 'SCHEMA_NUMBER', `must be > ${node.gt}`));
      }
      return;
    }
    case 'boolean': {
      if (typeof value !== 'boolean') issues.push(makeIssue(path, 'SCHEMA_TYPE', 'expected boolean'));
      return;
    }
    case 'literal': {
      if (value !== node.value) issues.push(makeIssue(path, 'SCHEMA_LITERAL', `expected ${String(node.value)}`));
      return;
    }
    case 'array': {
      if (!Array.isArray(value)) {
        issues.push(makeIssue(path, 'SCHEMA_TYPE', 'expected array'));
        return;
      }
      value.forEach((item, index) => validateNode(node.items, item, pointer(path, index), issues));
      if (node.unique === true) {
        const seen = new Set<string>();
        value.forEach((item, index) => {
          if (typeof item === 'string') {
            if (seen.has(item)) issues.push(makeIssue(pointer(path, index), 'SCHEMA_DUPLICATE', `duplicate value ${JSON.stringify(item)}`));
            seen.add(item);
          }
        });
      }
      return;
    }
    case 'tuple': {
      if (!Array.isArray(value)) {
        issues.push(makeIssue(path, 'SCHEMA_TYPE', 'expected array'));
        return;
      }
      if (value.length !== node.items.length) {
        issues.push(makeIssue(path, 'SCHEMA_TYPE', `expected tuple of length ${node.items.length}`));
        return;
      }
      node.items.forEach((item, index) => validateNode(item, value[index], pointer(path, index), issues));
      return;
    }
    case 'dict': {
      if (!isPlainObject(value)) {
        issues.push(makeIssue(path, 'SCHEMA_TYPE', 'expected object dictionary'));
        return;
      }
      for (const key of Object.keys(value)) {
        const keyPath = pointer(path, key);
        if (FORBIDDEN_KEYS.has(key)) issues.push(makeIssue(keyPath, 'FORBIDDEN_KEY', `forbidden key ${key}`));
        else if (!ID_PATTERN.test(key)) issues.push(makeIssue(keyPath, 'ID_INVALID', `invalid dictionary key ${JSON.stringify(key)}`));
        validateNode(node.value, value[key], keyPath, issues);
      }
      return;
    }
    case 'record': {
      if (!isPlainObject(value)) {
        issues.push(makeIssue(path, 'SCHEMA_TYPE', 'expected object record'));
        return;
      }
      const allowed = new Set(node.keys);
      for (const key of Object.keys(value)) {
        if (!allowed.has(key)) issues.push(makeIssue(pointer(path, key), 'SCHEMA_UNKNOWN_FIELD', `unknown field ${key}`));
      }
      for (const key of node.keys) {
        if (!Object.prototype.hasOwnProperty.call(value, key)) {
          issues.push(makeIssue(pointer(path, key), 'SCHEMA_REQUIRED', `missing required field ${key}`));
        } else {
          validateNode(node.value, value[key], pointer(path, key), issues);
        }
      }
      return;
    }
    case 'partialRecord': {
      if (!isPlainObject(value)) {
        issues.push(makeIssue(path, 'SCHEMA_TYPE', 'expected object record'));
        return;
      }
      const allowed = new Set(node.keys);
      for (const key of Object.keys(value)) {
        if (!allowed.has(key)) issues.push(makeIssue(pointer(path, key), 'SCHEMA_UNKNOWN_FIELD', `unknown field ${key}`));
        else validateNode(node.value, value[key], pointer(path, key), issues);
      }
      return;
    }
    case 'object': {
      if (!isPlainObject(value)) {
        issues.push(makeIssue(path, 'SCHEMA_TYPE', 'expected object'));
        return;
      }
      const optional = new Set(node.optional ?? []);
      for (const key of Object.keys(value)) {
        if (!Object.prototype.hasOwnProperty.call(node.fields, key)) {
          issues.push(makeIssue(pointer(path, key), 'SCHEMA_UNKNOWN_FIELD', `unknown field ${key}`));
        }
      }
      for (const [key, child] of Object.entries(node.fields)) {
        if (!Object.prototype.hasOwnProperty.call(value, key)) {
          if (!optional.has(key)) issues.push(makeIssue(pointer(path, key), 'SCHEMA_REQUIRED', `missing required field ${key}`));
          continue;
        }
        validateNode(child, value[key], pointer(path, key), issues);
      }
      return;
    }
    case 'union': {
      if (!isPlainObject(value)) {
        issues.push(makeIssue(path, 'SCHEMA_TYPE', 'expected discriminated union object'));
        return;
      }
      const tag = value[node.field];
      if (typeof tag !== 'string') {
        issues.push(makeIssue(pointer(path, node.field), 'SCHEMA_UNION_TAG', `missing union discriminator ${node.field}`));
        return;
      }
      const variant = node.variants.find((entry) => entry.tags.includes(tag));
      if (variant === undefined) {
        issues.push(makeIssue(pointer(path, node.field), 'SCHEMA_UNION_TAG', `unknown union tag ${JSON.stringify(tag)}`));
        return;
      }
      validateNode(variant.node, value, path, issues);
      return;
    }
    case 'lazy':
      validateNode(node.get(), value, path, issues);
      return;
  }
}
