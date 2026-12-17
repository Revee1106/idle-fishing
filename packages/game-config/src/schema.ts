/**
 * Formal JSON Schema (Draft 2020-12 subset) declarations for the frozen
 * configuration contract, plus the runtime validators driven by them.
 *
 * There is exactly one structural source: these schemas. `ConfigApi` executes
 * them through `JsonSchemaValidator`; no parallel hand-written structure
 * validator exists.
 */
import type { ConfigIssue } from '@idle-fishing/contracts';
import { JsonSchemaValidator, type JsonSchema } from './json-schema.ts';
import { CONFIG_COLLECTION_KEYS } from './manifest.ts';

const ID_SOURCE = '^[A-Za-z0-9_.-]+$';
const KEY_SOURCE = '^(?!(?:__proto__|constructor|prototype)$)[A-Za-z0-9_.-]+$';
const NAT_SOURCE = '^(0|[1-9][0-9]*)$';
const SIGNED_SOURCE = '^(0|-?[1-9][0-9]*)$';
const SHA_SOURCE = '^[0-9a-f]{64}$';
const MS_MAX = Number.MAX_SAFE_INTEGER;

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

type OptionList = readonly string[];

const ref = (name: string): JsonSchema => ({ $ref: `#/$defs/${name}` });
const str = (extra: JsonSchema = {}): JsonSchema => ({ type: 'string', ...extra });
const id = (): JsonSchema => str({ pattern: ID_SOURCE, 'x-patternCode': 'ID_INVALID' });
const nat = (): JsonSchema => str({ pattern: NAT_SOURCE, 'x-patternCode': 'NAT_INVALID' });
const signed = (): JsonSchema => str({ pattern: SIGNED_SOURCE, 'x-patternCode': 'SIGNED_INVALID' });
const sha = (): JsonSchema => str({ pattern: SHA_SOURCE, 'x-patternCode': 'SHA256_INVALID' });
const enumStr = (values: readonly string[]): JsonSchema => ({ type: 'string', enum: [...values] });
const num = (extra: JsonSchema = {}): JsonSchema => ({ type: 'number', ...extra });
const gt0 = (): JsonSchema => ({ type: 'number', exclusiveMinimum: 0 });
const ge0 = (): JsonSchema => ({ type: 'number', minimum: 0 });
const ratio = (): JsonSchema => ({ type: 'number', minimum: 0, maximum: 1 });
const int = (extra: JsonSchema = {}): JsonSchema => ({ type: 'integer', ...extra });
const intNonNeg: JsonSchema = { type: 'integer', minimum: 0, maximum: MS_MAX };
const intPos: JsonSchema = { type: 'integer', minimum: 1, maximum: MS_MAX };
const safeNonNegInt: JsonSchema = intNonNeg;
const ms = (): JsonSchema => ({ type: 'integer', minimum: 0, maximum: MS_MAX });
const gram = (): JsonSchema => ({ type: 'integer', minimum: 1, maximum: MS_MAX });
const bool = (): JsonSchema => ({ type: 'boolean' });
const arr = (items: JsonSchema, extra: JsonSchema = {}): JsonSchema => ({ type: 'array', items, ...extra });
const tuple = (items: readonly JsonSchema[]): JsonSchema => ({
  type: 'array',
  prefixItems: [...items],
  minItems: items.length,
  maxItems: items.length,
  items: false,
});
const dict = (value: JsonSchema): JsonSchema => ({
  type: 'object',
  propertyNames: { pattern: KEY_SOURCE },
  additionalProperties: value,
  'x-idKeys': true,
});
const record = (keys: readonly string[], value: JsonSchema): JsonSchema => {
  const properties: Record<string, JsonSchema> = {};
  for (const key of keys) properties[key] = value;
  return { type: 'object', properties, required: [...keys], additionalProperties: false };
};
const partialRecord = (keys: readonly string[], value: JsonSchema): JsonSchema => {
  const properties: Record<string, JsonSchema> = {};
  for (const key of keys) properties[key] = value;
  return { type: 'object', properties, additionalProperties: false };
};
const obj = (properties: Record<string, JsonSchema>, optional: OptionList = []): JsonSchema => {
  const required = Object.keys(properties).filter((key) => !optional.includes(key));
  return { type: 'object', properties, ...(required.length > 0 ? { required } : {}), additionalProperties: false };
};
const tagged = (
  field: string,
  tag: string,
  properties: Record<string, JsonSchema> = {},
  optional: OptionList = []
): JsonSchema => obj({ [field]: { const: tag }, ...properties }, optional);
const taggedAll = (
  field: string,
  tags: readonly string[],
  properties: Record<string, JsonSchema> = {},
  optional: OptionList = []
): JsonSchema[] => tags.map((tag) => tagged(field, tag, properties, optional));

const Curve = obj({ k: gt0(), maxEffect: ratio() });
const LuckCurve = obj({ k: gt0(), maxMultiplier: gt0() });
const Bounds = obj({ min: num(), max: num() });
const Piecewise = obj({ points: arr(obj({ x: num(), y: num() })) });
const DurationBounds = obj({ minRealMs: ms(), maxActiveMs: ms(), minWorkMs: ms(), maxWorkMs: ms() });
const Version = obj({ schemaVersion: intNonNeg, configVersion: id(), engineVersion: id() });

const ConditionBranch: JsonSchema = {
  oneOf: [
    ...taggedAll('type', ['ALL', 'ANY'], { children: arr(ref('Condition')) }),
    tagged('type', 'NOT', { child: ref('Condition') }),
    ...taggedAll(
      'type',
      ['REGION_UNLOCKED', 'POSITION_DISCOVERED', 'DISCOVERY', 'EQUIPMENT_OWNED', 'ACHIEVEMENT',
        'CURRENT_REGION', 'CURRENT_POSITION', 'CURRENT_BAIT', 'CURRENT_ROD', 'DAY_PHASE', 'WEATHER'],
      { id: id() }
    ),
    tagged('type', 'LEVEL', { min: nat() }),
    tagged('type', 'SPECIES_COUNT', { min: intNonNeg, regionId: id() }, ['regionId']),
    tagged('type', 'RECORD', { speciesId: id(), minG: gram(), regionId: id() }, ['regionId']),
    tagged('type', 'STAT', { key: enumStr(STAT_KEYS_ALL), cmp: enumStr(CMP), value: nat() }),
    tagged('type', 'ELIGIBLE_ATTEMPTS', { pityId: id(), min: nat() }),
    tagged('type', 'OUTCOME', { value: enumStr(OUTCOMES) }),
    ...taggedAll('type', ['FISH_SPECIES', 'FISH_COLOR'], { id: id() }),
    tagged('type', 'FISH_WEIGHT', { cmp: enumStr(CMP), weightG: gram() }),
  ],
};

const RewardBranch: JsonSchema = {
  oneOf: [
    ...taggedAll('type', ['GOLD', 'XP'], { amount: nat() }),
    tagged('type', 'BAIT', { baitId: id(), count: nat() }),
    tagged('type', 'EQUIPMENT', { equipmentId: id(), duplicateRewardId: id() }, ['duplicateRewardId']),
    tagged('type', 'DISCOVERY', { discoveryId: id() }),
    tagged('type', 'COSMETIC', { cosmeticId: id() }),
  ],
};

const AttributeRules = obj({
  initial: record(STAT_KEYS, nat()),
  pointsPerLevel: nat(),
  castAgility: Curve,
  reelAgility: Curve,
  prepareAgility: Curve,
  bitePerception: Curve,
  fightStrength: Curve,
});

const RodDef = obj({
  id: id(),
  nameKey: id(),
  type: id(),
  quality: id(),
  isSpecial: bool(),
  statBonus: record(STAT_KEYS, nat()),
  maxCastM: num(),
  maxDepthM: num(),
  capacityN: num(),
  control: num(),
  sensitivity: ratio(),
  reelEfficiency: num(),
  castBaseMs: ms(),
  castMsPerM: num(),
  useCondition: ref('Condition'),
});

const LineDef = obj({
  id: id(),
  nameKey: id(),
  material: id(),
  quality: id(),
  lengthM: num(),
  capacityN: num(),
  stealth: ratio(),
  burstBuffer: ratio(),
  signal: ratio(),
  useCondition: ref('Condition'),
});

const BaitDef = obj({
  id: id(),
  nameKey: id(),
  kind: enumStr(BAIT_KINDS),
  attraction: num(),
  speciesPreference: obj({
    default: num(),
    byDiet: dict(num()),
    bySpecies: dict(num()),
    byRegionSpecies: dict(dict(num())),
  }),
  weightPreference: obj({
    defaultByGrade: record(GRADES, num()),
    bySpeciesGrade: dict(partialRecord(GRADES, num())),
  }),
  useCondition: ref('Condition'),
  referenceGold: nat(),
  adSupplyTier: id(),
}, ['adSupplyTier']);

const RegionDef = obj({
  id: id(),
  nameKey: id(),
  waterType: enumStr(WATERS),
  hidden: bool(),
  unlockCondition: ref('Condition'),
  unlockCostGold: nat(),
  weatherProfileId: id(),
  eventIds: arr(id(), { uniqueItems: true }),
});

const PositionDef = obj({
  id: id(),
  regionId: id(),
  distanceBand: id(),
  depthBand: id(),
  distanceM: num(),
  depthM: num(),
  hidden: bool(),
  discoveryId: id(),
  enabled: bool(),
  biteBaseMs: ms(),
}, ['discoveryId']);

const PopulationDef = obj({
  id: id(),
  positionId: id(),
  speciesId: id(),
  baseWeight: num(),
  activityMultiplier: num(),
  gradeMultipliers: partialRecord(GRADES, num()),
  colorMultipliers: dict(num()),
  environmentProfileId: id(),
  eligibility: ref('Condition'),
});

const WeightBand = obj({ grade: enumStr(GRADES), minG: gram(), maxG: gram(), baseWeight: num(), shapeAlpha: num() });
const ColorDef = obj({ id: id(), baseWeight: num(), priceMultiplier: num(), xpBonusRate: ratio(), assetKey: id() });

const CombatProfile = obj({
  referenceG: gram(),
  sustainN: num(),
  burstExtraN: num(),
  sustainExponent: num(),
  burstExponent: num(),
  hookDifficulty: Piecewise,
  baseHookRisk: ratio(),
  errorDifficulty: Piecewise,
  baseErrorRisk: ratio(),
  errorExtraForceN: Piecewise,
  fightBaseMs: Piecewise,
}, ['referenceG']);

const XpProfile = obj({
  baseXp: nat(),
  referenceG: gram(),
  weightExponent: num(),
  weightMultiplier: Bounds,
  firstSpeciesXp: nat(),
  firstRegionXp: nat(),
  firstColorXp: dict(nat()),
  milestoneXp: partialRecord(GRADES, nat()),
}, ['referenceG']);

const SpeciesDef = obj({
  id: id(),
  nameKey: id(),
  rarity: enumStr(RARITIES),
  diet: id(),
  waterType: enumStr(WATERS),
  visibility: enumStr(['NORMAL', 'HIDDEN']),
  minWeightG: gram(),
  maxWeightG: gram(),
  referenceG: gram(),
  wariness: ratio(),
  baseActivity: num(),
  bands: arr(WeightBand),
  colors: arr(ColorDef),
  combat: CombatProfile,
  xp: XpProfile,
  price: obj({ baseGold: nat(), referenceG: gram(), weightExponent: num() }, ['referenceG']),
  aquariumSpace: Piecewise,
  compatibilityTags: arr(id()),
  habitHintKeys: arr(id()),
  publicRegionIds: arr(id()),
});

const DayPhase = obj({ id: id(), startMinute: intNonNeg, endMinute: intNonNeg });
const WeatherProfile = obj({
  id: id(),
  initial: dict(num()),
  transitions: dict(dict(num())),
  durationGameMs: dict(obj({ min: ms(), max: ms() })),
});
const EnvFactors = obj({
  activity: num(),
  speciesWeight: num(),
  grade: partialRecord(GRADES, num()),
  color: dict(num()),
  prohibited: bool(),
});
const EnvironmentProfile = obj({ id: id(), byDay: dict(EnvFactors), byWeather: dict(EnvFactors) });

const ModifierBranch: JsonSchema = {
  oneOf: [
    ...taggedAll('channel', ['ACTIVITY', 'SPECIES_WEIGHT'], { factor: num(), regionId: id(), positionId: id(), speciesId: id() }, ['positionId', 'speciesId']),
    tagged('channel', 'GRADE_WEIGHT', { factor: num(), grade: enumStr(GRADES), regionId: id(), positionId: id(), speciesId: id() }, ['positionId', 'speciesId']),
    tagged('channel', 'COLOR_WEIGHT', { factor: num(), colorId: id(), regionId: id(), positionId: id(), speciesId: id() }, ['positionId', 'speciesId']),
    tagged('channel', 'TEMP_POPULATION', { population: ref('PopulationDef'), regionId: id() }),
    tagged('channel', 'PROHIBIT', { regionId: id(), positionId: id(), speciesId: id() }, ['positionId', 'speciesId']),
  ],
};

const PityDef = obj({
  id: id(),
  eligible: ref('Condition'),
  targetDiscoveryId: id(),
  targetEquipmentId: id(),
  curve: Piecewise,
  maxMultiplier: gt0(),
}, ['targetDiscoveryId', 'targetEquipmentId']);

const EventDefBranch: JsonSchema = {
  oneOf: [
    tagged('category', 'ENVIRONMENT', {
      id: id(), regionId: id(), eligibility: ref('Condition'), stackGroup: id(),
      checkEveryGameMs: ms(), durationGameMs: ms(), chance: ratio(), modifiers: arr(ModifierBranch),
    }),
    tagged('category', 'REPLACEMENT', {
      id: id(), trigger: { const: 'BEFORE_DRAW' }, eligibility: ref('Condition'),
      chance: ratio(), luck: LuckCurve, pityId: id(), rewardId: id(), claimKey: id(), recoveryMs: ms(),
    }, ['luck', 'pityId', 'claimKey']),
    ...taggedAll('category', ['EXTRA', 'DISCOVERY'], {
      id: id(), trigger: { const: 'AFTER_SETTLEMENT' }, eligibility: ref('Condition'),
      chance: ratio(), luck: LuckCurve, pityId: id(), rewardId: id(), claimKey: id(),
    }, ['luck', 'pityId', 'claimKey']),
    tagged('category', 'ENCOUNTER', { id: id(), eligibility: ref('Condition'), presentationKey: id() }),
  ],
};

const DiscoveryDef = obj({
  id: id(),
  hidden: bool(),
  condition: ref('Condition'),
  unlockRegionIds: arr(id(), { uniqueItems: true }),
  unlockPositionIds: arr(id(), { uniqueItems: true }),
  logKey: id(),
});

const AchievementDef = obj({
  id: id(),
  nameKey: id(),
  visibility: enumStr(['NORMAL', 'HIDDEN']),
  condition: ref('Condition'),
  rewardId: id(),
  stageGroup: id(),
  stageOrder: intNonNeg,
}, ['stageGroup', 'stageOrder']);

const ItemRefBranch: JsonSchema = {
  oneOf: taggedAll('kind', ['ROD', 'LINE', 'BAIT'], { id: id() }),
};

const ShopOffer = obj({
  id: id(),
  scopeRegionId: id(),
  item: ItemRefBranch,
  priceGold: nat(),
  condition: ref('Condition'),
  enabled: bool(),
}, ['scopeRegionId']);

const WarehouseTier = obj({ id: id(), previousId: id(), capacity: intPos, costGold: nat() }, ['previousId']);
const SlotTier = obj({ id: id(), previousId: id(), capacity: intPos, costGold: nat() }, ['previousId']);
const TankType = obj({
  id: id(),
  waterType: enumStr(WATERS),
  allowedTags: arr(id(), { uniqueItems: true }),
  maxWeightG: gram(),
  spaceUnits: nat(),
  priceGold: nat(),
  condition: ref('Condition'),
  upgradeFromIds: arr(id(), { uniqueItems: true }),
});

const TimingRules = obj({
  cast: DurationBounds,
  wait: DurationBounds,
  fight: DurationBounds,
  prepare: DurationBounds,
  prepareMs: record([...OUTCOMES, ...FAILURES], ms()),
  reelOperationMs: ms(),
  reelBaseMps: num(),
  signalRodWeight: ratio(),
  signalMaxReduction: ratio(),
  triangle: obj({ a: num(), mode: num(), b: num() }),
  activity: Bounds,
  emptyTimeoutMs: ms(),
  maxRateMicro: nat(),
});

const ProbabilityRules = obj({
  stealthMaxLoss: ratio(),
  speciesLuck: record(RARITIES, LuckCurve),
  gradeLuck: record(GRADES, LuckCurve),
  colorLuck: dict(LuckCurve),
  activityBounds: Bounds,
  speciesBounds: Bounds,
  gradeBounds: Bounds,
  colorBounds: Bounds,
  specialColorCap: ratio(),
  replacementCap: ratio(),
  extraCap: ratio(),
});

const CaptureRules = obj({
  forceReferenceN: num(),
  strengthK: num(),
  strengthMaxRisk: ratio(),
  strengthGamma: num(),
  hookSkill: Curve,
  errorSkill: Curve,
  hookControlExponent: num(),
  sustainProgress: ratio(),
  burstProgress: ratio(),
  strengthNodeRange: tuple([ratio(), ratio()]),
  hookNodeRange: tuple([ratio(), ratio()]),
});

const GrowthRules = obj({
  nextLevelA: num(),
  nextLevelB: num(),
  failRatio: ratio(),
  failXpCap: nat(),
  capabilityExponent: num(),
  recordRelativeThreshold: ratio(),
  recordAbsoluteThresholdG: gram(),
  recordRewardXp: nat(),
  maxLevelUpsPerTransaction: intPos,
});

const EconomyRules = obj({
  minSaleGold: nat(),
  resetInitialGold: nat(),
  resetMultiplier: intPos,
  resetCapGold: nat(),
  freeResetCount: intNonNeg,
  freeResetMaxLevel: nat(),
});

const OfflineRules = obj({ tiers: arr(obj({ minLevel: nat(), allowanceMs: ms() })), maxMs: ms() });

const AdsRules = obj({
  speedMultiplier: num(),
  speedDurationMs: ms(),
  speedDailyLimit: intNonNeg,
  extensionMs: ms(),
  extensionDailyLimit: intNonNeg,
  goldRate: ratio(),
  goldCap: nat(),
  goldClaimWindowMs: ms(),
  requestTimeoutMs: ms(),
  baitSupply: dict(obj({ count: nat(), quotaGroup: id(), dailyLimit: intPos })),
  resetDailyLimit: intNonNeg,
  quotaTimezoneOffsetMinutes: intNonNeg,
});

const PersistenceRules = obj({
  autoSaveIntervalMs: ms(),
  checkpointMaxNodes: intNonNeg,
  deleteConfirmMs: ms(),
  clockToleranceMs: ms(),
});

const CatchFilterLimits = obj({ maxPresets: intPos, maxRules: intPos, maxBodyBytes: intPos });

const InventoryRules = obj({
  baitStockLimit: nat(),
  maxBatch: intNonNeg,
  maxPageSize: intPos,
  maxEventSteps: intPos,
  maxLedgerEntries: intPos,
  maxRecentSettlements: intNonNeg,
  maxClosedReports: intNonNeg,
  catchFilterLimits: CatchFilterLimits,
}, ['catchFilterLimits']);

const WorldRules = obj({ anchorRealMs: ms(), anchorGameMs: ms(), speed: { const: 12 }, dayPhases: arr(DayPhase) });
const Cosmetic = obj({ id: id(), kind: enumStr(['TITLE', 'AVATAR_FRAME', 'DECOR']), nameKey: id() });

const GameConfig = obj({
  version: Version,
  cosmetics: dict(Cosmetic),
  contentHash: sha(),
  experiment: bool(),
  initial: obj({
    regionId: id(),
    positionId: id(),
    rodId: id(),
    lineId: id(),
    freeBaitId: id(),
    warehouseTierId: id(),
    slotTierId: id(),
    gold: nat(),
  }),
  attributes: AttributeRules,
  admission: obj({ lineReserve: ratio() }),
  timing: TimingRules,
  probability: ProbabilityRules,
  capture: CaptureRules,
  growth: GrowthRules,
  economy: EconomyRules,
  offline: OfflineRules,
  ads: AdsRules,
  persistence: PersistenceRules,
  inventory: InventoryRules,
  world: WorldRules,
  rods: dict(RodDef),
  lines: dict(LineDef),
  baits: dict(BaitDef),
  regions: dict(RegionDef),
  positions: dict(PositionDef),
  populations: dict(PopulationDef),
  species: dict(SpeciesDef),
  weather: dict(WeatherProfile),
  environment: dict(EnvironmentProfile),
  events: dict(EventDefBranch),
  pity: dict(PityDef),
  discoveries: dict(DiscoveryDef),
  achievements: dict(AchievementDef),
  rewards: dict(obj({ id: id(), items: arr(RewardBranch) })),
  offers: dict(ShopOffer),
  warehouse: dict(WarehouseTier),
  slots: dict(SlotTier),
  tanks: dict(TankType),
});

const ConfigCollectionDigest = obj({ collection: enumStr(CONFIG_COLLECTION_KEYS as unknown as string[]), count: intNonNeg, sha256: sha() });
const ConfigManifest = obj({
  version: Version,
  legacyRulesetVersion: id(),
  contentPackId: id(),
  contentHash: sha(),
  experiment: bool(),
  enabledFeatures: arr(id(), { uniqueItems: true }),
  collections: arr(ConfigCollectionDigest),
}, ['legacyRulesetVersion']);

const ConfigPackInput = obj({ manifest: ConfigManifest, config: GameConfig });
const JsonTextRawInput = obj({ format: { const: 'JSON_TEXT' }, manifestJson: { type: 'string' }, configJson: { type: 'string' } });
const ParsedPackRawInput = obj({ format: { const: 'PARSED_PACK' }, pack: ConfigPackInput });

const DEFS: Record<string, JsonSchema> = {
  Version,
  Condition: ConditionBranch,
  Reward: RewardBranch,
  Modifier: ModifierBranch,
  EventDef: EventDefBranch,
  ItemRef: ItemRefBranch,
  AttributeRules,
  RodDef,
  LineDef,
  BaitDef,
  RegionDef,
  PositionDef,
  PopulationDef,
  WeightBand,
  ColorDef,
  CombatProfile,
  XpProfile,
  SpeciesDef,
  DayPhase,
  WeatherProfile,
  EnvFactors,
  EnvironmentProfile,
  PityDef,
  DiscoveryDef,
  AchievementDef,
  ShopOffer,
  WarehouseTier,
  SlotTier,
  TankType,
  TimingRules,
  ProbabilityRules,
  CaptureRules,
  GrowthRules,
  EconomyRules,
  OfflineRules,
  AdsRules,
  PersistenceRules,
  InventoryRules,
  WorldRules,
  Cosmetic,
  GameConfig,
  ConfigCollectionDigest,
  ConfigManifest,
  ConfigPackInput,
  JsonTextRawInput,
  ParsedPackRawInput,
};

const SCHEMA_ID = 'https://json-schema.org/draft/2020-12/schema';

export const JSON_SCHEMA_DEFS: Readonly<Record<string, JsonSchema>> = Object.freeze(DEFS);

export const GAME_CONFIG_SCHEMA: JsonSchema = Object.freeze({
  $schema: SCHEMA_ID,
  $defs: DEFS,
  $ref: '#/$defs/GameConfig',
});

export const CONFIG_MANIFEST_SCHEMA: JsonSchema = Object.freeze({
  $schema: SCHEMA_ID,
  $defs: DEFS,
  $ref: '#/$defs/ConfigManifest',
});

export const CONFIG_PACK_INPUT_SCHEMA: JsonSchema = Object.freeze({
  $schema: SCHEMA_ID,
  $defs: DEFS,
  $ref: '#/$defs/ConfigPackInput',
});

export const CONFIG_RAW_INPUT_SCHEMA: JsonSchema = Object.freeze({
  $schema: SCHEMA_ID,
  $defs: DEFS,
  oneOf: [ref('JsonTextRawInput'), ref('ParsedPackRawInput')],
});

const validator = new JsonSchemaValidator(DEFS);

export function validateGameConfigShape(value: unknown, path: string): ConfigIssue[] {
  return validator.validate(GAME_CONFIG_SCHEMA, value, path);
}

export function validateManifestShape(value: unknown, path: string): ConfigIssue[] {
  return validator.validate(CONFIG_MANIFEST_SCHEMA, value, path);
}

export function validatePackShape(value: unknown, path: string): ConfigIssue[] {
  return validator.validate(CONFIG_PACK_INPUT_SCHEMA, value, path);
}

export function validateRawShape(value: unknown, path: string): ConfigIssue[] {
  return validator.validate(CONFIG_RAW_INPUT_SCHEMA, value, path);
}

export { CONFIG_COLLECTION_KEYS };
