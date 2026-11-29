/**
 * BE-001 work package B fixtures: a minimal, internally consistent
 * experimental configuration used only by backend tests. It is NOT game
 * content and must never be copied into config/rules or config/content.
 */
import type { Condition, ConfigManifest, ConfigRawInput, GameConfig } from '@idle-fishing/contracts';
import {
  computeCollectionDigests,
  computeContentHash,
  type PackData,
} from '../../../packages/game-config/src/index.ts';

const ZERO_HASH = '0'.repeat(64);

function stats(luck = '10'): GameConfig['attributes']['initial'] {
  return { strength: '10', skill: '10', agility: '10', perception: '10', luck };
}

function all(): Condition {
  return { type: 'ALL', children: [] };
}
const CURVE = { k: 100, maxEffect: 0.5 } as const;
const LUCK = { k: 100, maxMultiplier: 2 } as const;
const BOUNDS = { min: 0.5, max: 2 } as const;

const GRADE_ONE = { TINY: 1, SMALL: 1, NORMAL: 1, LARGE: 1, GIANT: 1, RECORD: 1 } as const;
const RARITY_LUCK = { COMMON: LUCK, UNCOMMON: LUCK, RARE: LUCK, EPIC: LUCK, LEGENDARY: LUCK } as const;
const GRADE_LUCK = { TINY: LUCK, SMALL: LUCK, NORMAL: LUCK, LARGE: LUCK, GIANT: LUCK, RECORD: LUCK } as const;

function baseSpecies(): GameConfig['species'][string] {
  return {
    id: 'species.carp',
    nameKey: 'name.species.carp',
    rarity: 'COMMON',
    diet: 'omnivore',
    waterType: 'FRESH',
    visibility: 'NORMAL',
    minWeightG: 50,
    maxWeightG: 199,
    referenceG: 100,
    wariness: 0.5,
    baseActivity: 1,
    bands: [
      { grade: 'TINY', minG: 50, maxG: 60, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'SMALL', minG: 61, maxG: 80, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'NORMAL', minG: 81, maxG: 100, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'LARGE', minG: 101, maxG: 130, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'GIANT', minG: 131, maxG: 160, baseWeight: 1, shapeAlpha: 1 },
      { grade: 'RECORD', minG: 161, maxG: 199, baseWeight: 1, shapeAlpha: 1 },
    ],
    colors: [{ id: 'normal', baseWeight: 1, priceMultiplier: 1, xpBonusRate: 0, assetKey: 'asset.carp' }],
    combat: {
      sustainN: 20,
      burstExtraN: 5,
      sustainExponent: 1,
      burstExponent: 1,
      hookDifficulty: { points: [{ x: 50, y: 0.1 }, { x: 199, y: 0.5 }] },
      baseHookRisk: 0.1,
      errorDifficulty: { points: [{ x: 50, y: 0.1 }, { x: 199, y: 0.5 }] },
      baseErrorRisk: 0.05,
      errorExtraForceN: { points: [{ x: 50, y: 0 }, { x: 199, y: 20 }] },
      fightBaseMs: { points: [{ x: 50, y: 5000 }, { x: 199, y: 20000 }] },
    },
    xp: {
      baseXp: '10',
      weightExponent: 1,
      weightMultiplier: { min: 0.5, max: 2 },
      firstSpeciesXp: '5',
      firstRegionXp: '5',
      firstColorXp: {},
      milestoneXp: {},
    },
    price: { baseGold: '10', weightExponent: 1 },
    aquariumSpace: { points: [{ x: 50, y: 1 }, { x: 199, y: 5 }] },
    compatibilityTags: [],
    habitHintKeys: [],
    publicRegionIds: ['region.pond'],
  };
}

function basePreferences(): GameConfig['baits'][string]['speciesPreference'] {
  return { default: 1, byDiet: {}, bySpecies: {}, byRegionSpecies: {} };
}

function baseWeightPreference(): GameConfig['baits'][string]['weightPreference'] {
  return { defaultByGrade: { ...GRADE_ONE }, bySpeciesGrade: {} };
}

function envFactors(): GameConfig['environment'][string]['byWeather'][string] {
  return { activity: 1, speciesWeight: 1, grade: {}, color: {}, prohibited: false };
}

export interface ConfigFixtureOptions {
  readonly experiment?: boolean;
  readonly configVersion?: string;
  readonly engineVersion?: string;
}

export function makeConfig(options: ConfigFixtureOptions = {}): GameConfig {
  const config: GameConfig = {
    version: {
      schemaVersion: 1,
      configVersion: options.configVersion ?? 'cfg.v0.3.0',
      engineVersion: options.engineVersion ?? 'engine.v0.3',
    },
    cosmetics: {},
    contentHash: ZERO_HASH,
    experiment: options.experiment ?? true,
    initial: {
      regionId: 'region.pond',
      positionId: 'position.pond.shore',
      rodId: 'rod.basic',
      lineId: 'line.basic',
      freeBaitId: 'bait.free',
      warehouseTierId: 'warehouse.0',
      slotTierId: 'slot.0',
      gold: '100',
    },
    attributes: {
      initial: stats(),
      pointsPerLevel: '5',
      castAgility: { ...CURVE },
      reelAgility: { ...CURVE },
      prepareAgility: { ...CURVE },
      bitePerception: { ...CURVE },
      fightStrength: { ...CURVE },
    },
    admission: { lineReserve: 0.1 },
    timing: {
      cast: { minRealMs: 100, maxActiveMs: 5000, minWorkMs: 100_000, maxWorkMs: 5_000_000 },
      wait: { minRealMs: 100, maxActiveMs: 60_000, minWorkMs: 0, maxWorkMs: 0 },
      fight: { minRealMs: 100, maxActiveMs: 60_000, minWorkMs: 100_000, maxWorkMs: 100_000_000 },
      prepare: { minRealMs: 100, maxActiveMs: 5000, minWorkMs: 100_000, maxWorkMs: 5_000_000 },
      prepareMs: {
        SUCCESS: 2500,
        FAILURE: 2500,
        EMPTY: 2500,
        REPLACEMENT: 2500,
        CANCELLED: 2500,
        STRENGTH: 2500,
        HOOK: 2500,
        LINE_PHYSICAL: 2500,
        ROD_PHYSICAL: 2500,
        LINE_OPERATION: 2500,
        ROD_OPERATION: 2500,
      },
      reelOperationMs: 1000,
      reelBaseMps: 1,
      signalRodWeight: 0.5,
      signalMaxReduction: 0.5,
      triangle: { a: 0.3, mode: 0.8, b: 1.9 },
      activity: { min: 0.8, max: 1.2 },
      emptyTimeoutMs: 5000,
      maxRateMicro: '2000000',
    },
    probability: {
      stealthMaxLoss: 0.5,
      speciesLuck: { ...RARITY_LUCK },
      gradeLuck: { ...GRADE_LUCK },
      colorLuck: {},
      activityBounds: { min: 0.8, max: 1.2 },
      speciesBounds: { ...BOUNDS },
      gradeBounds: { ...BOUNDS },
      colorBounds: { ...BOUNDS },
      specialColorCap: 0.1,
      replacementCap: 0.2,
      extraCap: 0.2,
    },
    capture: {
      forceReferenceN: 50,
      strengthK: 100,
      strengthMaxRisk: 0.5,
      strengthGamma: 1,
      hookSkill: { ...CURVE },
      errorSkill: { ...CURVE },
      hookControlExponent: 0.5,
      sustainProgress: 0.5,
      burstProgress: 0.8,
      strengthNodeRange: [0.2, 0.6],
      hookNodeRange: [0.3, 0.7],
    },
    growth: {
      nextLevelA: 10,
      nextLevelB: 2,
      failRatio: 0.5,
      failXpCap: '100',
      capabilityExponent: 0.5,
      recordRelativeThreshold: 0.1,
      recordAbsoluteThresholdG: 10,
      recordRewardXp: '5',
      maxLevelUpsPerTransaction: 100,
    },
    economy: {
      minSaleGold: '1',
      resetInitialGold: '1000',
      resetMultiplier: 2,
      resetCapGold: '100000',
      freeResetCount: 1,
      freeResetMaxLevel: '10',
    },
    offline: {
      tiers: [
        { minLevel: '1', allowanceMs: 28_800_000 },
        { minLevel: '10', allowanceMs: 86_400_000 },
      ],
      maxMs: 86_400_000,
    },
    ads: {
      speedMultiplier: 2,
      speedDurationMs: 1_800_000,
      speedDailyLimit: 6,
      extensionMs: 1_800_000,
      extensionDailyLimit: 1,
      goldRate: 0.1,
      goldCap: '1000',
      goldClaimWindowMs: 86_400_000,
      requestTimeoutMs: 60_000,
      baitSupply: {},
      resetDailyLimit: 1,
      quotaTimezoneOffsetMinutes: 480,
    },
    persistence: {
      autoSaveIntervalMs: 30_000,
      checkpointMaxNodes: 500,
      deleteConfirmMs: 60_000,
      clockToleranceMs: 2000,
    },
    inventory: {
      baitStockLimit: '99',
      maxBatch: 10,
      maxPageSize: 50,
      maxEventSteps: 1000,
      maxLedgerEntries: 1000,
      maxRecentSettlements: 50,
      maxClosedReports: 20,
    },
    world: {
      anchorRealMs: 1_700_000_000_000,
      anchorGameMs: 0,
      speed: 12,
      dayPhases: [
        { id: 'phase.day', startMinute: 0, endMinute: 720 },
        { id: 'phase.night', startMinute: 720, endMinute: 1440 },
      ],
    },
    rods: {
      'rod.basic': {
        id: 'rod.basic',
        nameKey: 'name.rod.basic',
        type: 'basic',
        quality: 'common',
        isSpecial: false,
        statBonus: stats('0'),
        maxCastM: 10,
        maxDepthM: 10,
        capacityN: 100,
        control: 1,
        sensitivity: 0.5,
        reelEfficiency: 1,
        castBaseMs: 1000,
        castMsPerM: 100,
        useCondition: all(),
      },
      'rod.special': {
        id: 'rod.special',
        nameKey: 'name.rod.special',
        type: 'special',
        quality: 'special',
        isSpecial: true,
        statBonus: stats('1'),
        maxCastM: 15,
        maxDepthM: 15,
        capacityN: 150,
        control: 1.2,
        sensitivity: 0.6,
        reelEfficiency: 1.1,
        castBaseMs: 900,
        castMsPerM: 90,
        useCondition: all(),
      },
    },
    lines: {
      'line.basic': {
        id: 'line.basic',
        nameKey: 'name.line.basic',
        material: 'nylon',
        quality: 'common',
        lengthM: 10,
        capacityN: 100,
        stealth: 0.5,
        burstBuffer: 0.5,
        signal: 0.5,
        useCondition: all(),
      },
    },
    baits: {
      'bait.free': {
        id: 'bait.free',
        nameKey: 'name.bait.free',
        kind: 'FREE',
        attraction: 1,
        speciesPreference: basePreferences(),
        weightPreference: baseWeightPreference(),
        useCondition: all(),
        referenceGold: '0',
      },
      'bait.consumable': {
        id: 'bait.consumable',
        nameKey: 'name.bait.consumable',
        kind: 'CONSUMABLE',
        attraction: 1,
        speciesPreference: basePreferences(),
        weightPreference: baseWeightPreference(),
        useCondition: all(),
        referenceGold: '10',
      },
      'bait.reusable': {
        id: 'bait.reusable',
        nameKey: 'name.bait.reusable',
        kind: 'REUSABLE',
        attraction: 1,
        speciesPreference: basePreferences(),
        weightPreference: baseWeightPreference(),
        useCondition: all(),
        referenceGold: '0',
      },
    },
    regions: {
      'region.pond': {
        id: 'region.pond',
        nameKey: 'name.region.pond',
        waterType: 'FRESH',
        hidden: false,
        unlockCondition: all(),
        unlockCostGold: '0',
        weatherProfileId: 'weather.pond',
        eventIds: ['event.env'],
      },
    },
    positions: {
      'position.pond.shore': {
        id: 'position.pond.shore',
        regionId: 'region.pond',
        distanceBand: 'near',
        depthBand: 'shallow',
        distanceM: 3,
        depthM: 4,
        hidden: false,
        enabled: true,
        biteBaseMs: 5000,
      },
    },
    populations: {
      'population.pond.carp': {
        id: 'population.pond.carp',
        positionId: 'position.pond.shore',
        speciesId: 'species.carp',
        baseWeight: 1,
        activityMultiplier: 1,
        gradeMultipliers: {},
        colorMultipliers: {},
        environmentProfileId: 'env.pond',
        eligibility: all(),
      },
    },
    species: { 'species.carp': baseSpecies() },
    weather: {
      'weather.pond': {
        id: 'weather.pond',
        initial: { clear: 1 },
        transitions: { clear: { clear: 1 } },
        durationGameMs: { clear: { min: 1000, max: 2000 } },
      },
    },
    environment: {
      'env.pond': {
        id: 'env.pond',
        byDay: { 'phase.day': envFactors(), 'phase.night': envFactors() },
        byWeather: { clear: envFactors() },
      },
    },
    events: {
      'event.env': {
        id: 'event.env',
        category: 'ENVIRONMENT',
        regionId: 'region.pond',
        eligibility: all(),
        stackGroup: 'env',
        checkEveryGameMs: 60_000,
        durationGameMs: 60_000,
        chance: 0.5,
        modifiers: [],
      },
    },
    pity: {},
    discoveries: {},
    achievements: {},
    rewards: {},
    offers: {
      'offer.bait': {
        id: 'offer.bait',
        item: { kind: 'BAIT', id: 'bait.consumable' },
        priceGold: '10',
        condition: all(),
        enabled: true,
      },
    },
    warehouse: {
      'warehouse.0': { id: 'warehouse.0', capacity: 20, costGold: '0' },
      'warehouse.1': { id: 'warehouse.1', previousId: 'warehouse.0', capacity: 40, costGold: '100' },
    },
    slots: {
      'slot.0': { id: 'slot.0', capacity: 1, costGold: '0' },
      'slot.1': { id: 'slot.1', previousId: 'slot.0', capacity: 2, costGold: '100' },
    },
    tanks: {},
  };
  return config;
}

/** Deep copy via JSON (fixtures are JSON-only). */
export function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export interface BuildOptions extends ConfigFixtureOptions {
  readonly contentPackId?: string;
  readonly enabledFeatures?: readonly string[];
  readonly legacyRulesetVersion?: string;
}

/** Seal a config: compute the 22 collection digests and the contentHash. */
export function sealConfig(
  config: GameConfig,
  options: BuildOptions = {}
): PackData {
  config.contentHash = ZERO_HASH;
  const manifest: ConfigManifest = {
    version: { ...config.version },
    ...(options.legacyRulesetVersion !== undefined ? { legacyRulesetVersion: options.legacyRulesetVersion } : {}),
    contentPackId: options.contentPackId ?? 'pack.be001.fixture',
    contentHash: ZERO_HASH,
    experiment: config.experiment,
    enabledFeatures: [...(options.enabledFeatures ?? [])],
    collections: computeCollectionDigests(config),
  };
  const contentHash = computeContentHash({ manifest, config });
  manifest.contentHash = contentHash;
  config.contentHash = contentHash;
  return { manifest, config };
}

export function makePack(options: BuildOptions = {}): PackData {
  return sealConfig(makeConfig(options), options);
}

export function mutatePack(
  mutate: (config: GameConfig) => void,
  options: BuildOptions = {}
): PackData {
  const config = makeConfig(options);
  mutate(config);
  return sealConfig(config, options);
}

export function rawParsed(pack: PackData): ConfigRawInput {
  return { format: 'PARSED_PACK', pack: cloneJson(pack) };
}

export function rawJson(pack: PackData): ConfigRawInput {
  return {
    format: 'JSON_TEXT',
    manifestJson: JSON.stringify(pack.manifest),
    configJson: JSON.stringify(pack.config),
  };
}
