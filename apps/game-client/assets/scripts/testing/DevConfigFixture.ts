/**
 * FE-002-B Strictly Isolated Controlled Development Configuration Fixture.
 *
 * ISOLATION RULES:
 * - Lives exclusively under `assets/scripts/testing/`.
 * - NEVER imported by `FormalAppEntry.ts`, `FormalGameBootEntry.ts`, or production builds.
 * - NEVER copied into `config/rules/` or `config/content/`.
 * - Validated through the REAL BE-008 `@idle-fishing/game-config` `validateConfig(..., 'RELEASE')`
 *   so all formulas, semantic gates, admission rules, and projections run on genuine rules.
 */
import type {
  Condition,
  ConfigManifest,
  ConfigSnapshot,
  GameConfig,
  VersionResolver,
} from '@idle-fishing/contracts';
import {
  computeCollectionDigests,
  computeContentHash,
  validateConfig,
} from '../app/BusinessRuntimeBridge';

const ZERO_HASH = '0'.repeat(64);
const ALL: Condition = { type: 'ALL', children: [] };
const CURVE = { k: 100, maxEffect: 0.4 } as const;
const LUCK = { k: 100, maxMultiplier: 2 } as const;
const BOUNDS = { min: 0.5, max: 2 } as const;
const GRADE_ONE = { TINY: 1, SMALL: 1, NORMAL: 1, LARGE: 1, GIANT: 1, RECORD: 1 } as const;
const RARITY_LUCK = { COMMON: LUCK, UNCOMMON: LUCK, RARE: LUCK, EPIC: LUCK, LEGENDARY: LUCK } as const;
const GRADE_LUCK = { TINY: LUCK, SMALL: LUCK, NORMAL: LUCK, LARGE: LUCK, GIANT: LUCK, RECORD: LUCK } as const;

export const DEV_CONTENT_PACK_ID = 'pack.fe002.dev.isolated' as const;

export const DEV_DISPLAY_LABELS: Readonly<Record<string, string>> = {
  'name.rod.basic': '基础竹竿',
  'name.rod.plus': '进阶碳素竿',
  'name.rod.special': '秘境特制竿',
  'name.line.basic': '基础尼龙线',
  'name.line.plus': '高强编织线',
  'name.bait.free': '免费通用饵',
  'name.bait.consumable': '精制红虫饵',
  'name.bait.reusable': '金属亮片拟饵',
  'name.region.pond': '静水鱼塘',
  'name.region.river': '清溪河湾',
  'name.region.secret': '幽渊秘境',
  'name.species.carp': '池塘鲤鱼',
  'name.species.perch': '深水鲈鱼',
  'name.species.abyss': '渊影奇鱼',
  'name.species.hidden': '幻鳞秘鱼',
  'hint.carp.pond': '常见于静水浅滩，昼夜皆可垂钓',
  'hint.perch.deep': '栖息于较深水域，需要更长鱼线与深水竿',
  'hint.abyss.unknown': '传闻栖息于未知特殊水域',
  'name.achievement.catch1': '初尝鱼获（捕获 1 条）',
  'name.achievement.catch5': '熟能生巧（捕获 5 条）',
  'name.achievement.complex': '进阶钓手（复合条件）',
  'name.achievement.hidden': '隐藏大师成就',
  'log.discovery.secret': '发现隐秘深渊水域线索',
  'position.pond.shore': '鱼塘岸边（近/浅）',
  'position.pond.deep': '鱼塘深区（远/深）',
  'position.river.bank': '河湾浅滩（近/浅）',
  'position.secret.abyss': '秘境深渊',
  'tank.basic': '基础淡水缸',
  'tank.premium': '豪华淡水缸',
  'tank.salt': '海水观赏缸',
  'tank.deep': '深渊特殊缸',
  'warehouse.0': '初始鱼护（8格）',
  'warehouse.1': '扩充鱼箱（25格）',
  'warehouse.2': '大型冷库（60格）',
  'slot.0': '初始缸位（1槽）',
  'slot.1': '扩展缸位（2槽）',
  'slot.2': '展厅缸位（3槽）',
  normal: '普通体色',
  gold: '金色异色',
};

function makeZeroStats(val = '0') {
  return { strength: val, skill: val, agility: val, perception: val, luck: val };
}

function makeEnvFactors() {
  return { activity: 1, speciesWeight: 1, grade: {}, color: {}, prohibited: false };
}

function makeBaseSpecies(
  id: string,
  nameKey: string,
  overrides: Partial<GameConfig['species'][string]> = {}
): GameConfig['species'][string] {
  return {
    id,
    nameKey,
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
    colors: [
      { id: 'normal', baseWeight: 9, priceMultiplier: 1, xpBonusRate: 0, assetKey: `asset.${id}.normal` },
      { id: 'gold', baseWeight: 1, priceMultiplier: 3, xpBonusRate: 0.1, assetKey: `asset.${id}.gold` },
    ],
    combat: {
      sustainN: 20,
      burstExtraN: 5,
      sustainExponent: 1,
      burstExponent: 1,
      hookDifficulty: { points: [{ x: 50, y: 0.1 }, { x: 199, y: 0.5 }] },
      baseHookRisk: 0,
      errorDifficulty: { points: [{ x: 50, y: 0.1 }, { x: 199, y: 0.5 }] },
      baseErrorRisk: 0,
      errorExtraForceN: { points: [{ x: 50, y: 0 }, { x: 199, y: 20 }] },
      fightBaseMs: { points: [{ x: 50, y: 1000 }, { x: 199, y: 1000 }] },
    },
    xp: {
      baseXp: '60',
      referenceG: 100,
      weightExponent: 0.5,
      weightMultiplier: { min: 0.5, max: 2 },
      firstSpeciesXp: '25',
      firstRegionXp: '15',
      firstColorXp: { gold: '30' },
      milestoneXp: {},
    },
    price: { baseGold: '25', referenceG: 100, weightExponent: 1 },
    aquariumSpace: { points: [{ x: 50, y: 1 }, { x: 199, y: 4 }] },
    compatibilityTags: [],
    habitHintKeys: [],
    publicRegionIds: ['region.pond'],
    ...overrides,
  };
}

export interface DevConfigBuildOptions {
  readonly alter?: (raw: GameConfig) => void;
  readonly configVersion?: string;
}

export function buildRawDevConfig(options: DevConfigBuildOptions = {}): GameConfig {
  const cfg: GameConfig = {
    version: {
      schemaVersion: 1,
      configVersion: options.configVersion ?? 'cfg.fe002.dev.1',
      engineVersion: 'engine.v0.3',
    },
    cosmetics: {
      'cosmetic.dev.title': { id: 'cosmetic.dev.title', kind: 'TITLE', nameKey: 'name.cosmetic.dev.title' },
    },
    contentHash: ZERO_HASH,
    experiment: false,
    initial: {
      regionId: 'region.pond',
      positionId: 'position.pond.shore',
      rodId: 'rod.basic',
      lineId: 'line.basic',
      freeBaitId: 'bait.free',
      warehouseTierId: 'warehouse.0',
      slotTierId: 'slot.0',
      gold: '300',
    },
    attributes: {
      initial: { strength: '0', skill: '10', agility: '10', perception: '10', luck: '10' },
      pointsPerLevel: '5',
      castAgility: { ...CURVE },
      reelAgility: { ...CURVE },
      prepareAgility: { ...CURVE },
      bitePerception: { k: 100, maxEffect: 0 },
      fightStrength: { ...CURVE },
    },
    admission: { lineReserve: 0 },
    timing: {
      cast: { minRealMs: 100, maxActiveMs: 5000, minWorkMs: 100, maxWorkMs: 100 },
      wait: { minRealMs: 100, maxActiveMs: 60_000, minWorkMs: 0, maxWorkMs: 0 },
      fight: { minRealMs: 100, maxActiveMs: 60_000, minWorkMs: 1000, maxWorkMs: 1000 },
      prepare: { minRealMs: 100, maxActiveMs: 5000, minWorkMs: 200, maxWorkMs: 200 },
      prepareMs: {
        SUCCESS: 200,
        FAILURE: 200,
        EMPTY: 200,
        REPLACEMENT: 200,
        CANCELLED: 200,
        STRENGTH: 200,
        HOOK: 200,
        LINE_PHYSICAL: 200,
        ROD_PHYSICAL: 200,
        LINE_OPERATION: 200,
        ROD_OPERATION: 200,
      },
      reelOperationMs: 1000,
      reelBaseMps: 1,
      signalRodWeight: 0.5,
      signalMaxReduction: 0,
      triangle: { a: 1, mode: 1, b: 1 },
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
      strengthMaxRisk: 0,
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
      nextLevelA: 50,
      nextLevelB: 1,
      failRatio: 0.2,
      failXpCap: '20',
      capabilityExponent: 0.5,
      recordRelativeThreshold: 0.05,
      recordAbsoluteThresholdG: 5,
      recordRewardXp: '15',
      maxLevelUpsPerTransaction: 100,
    },
    economy: {
      minSaleGold: '1',
      resetInitialGold: '50',
      resetMultiplier: 2,
      resetCapGold: '10000',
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
      goldRate: 0.5,
      goldCap: '1000',
      goldClaimWindowMs: 86_400_000,
      requestTimeoutMs: 60_000,
      baitSupply: {
        'bait.consumable': { count: '5', quotaGroup: 'ad.bait.premium', dailyLimit: 1 },
      },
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
      baitStockLimit: '50',
      maxBatch: 20,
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
        statBonus: makeZeroStats('0'),
        maxCastM: 3,
        maxDepthM: 4,
        capacityN: 100,
        control: 1,
        sensitivity: 0.5,
        reelEfficiency: 1,
        castBaseMs: 1000,
        castMsPerM: 100,
        useCondition: ALL,
      },
      'rod.plus': {
        id: 'rod.plus',
        nameKey: 'name.rod.plus',
        type: 'plus',
        quality: 'uncommon',
        isSpecial: false,
        statBonus: { strength: '2', skill: '1', agility: '0', perception: '0', luck: '0' },
        maxCastM: 8,
        maxDepthM: 8,
        capacityN: 140,
        control: 1.15,
        sensitivity: 0.6,
        reelEfficiency: 1.05,
        castBaseMs: 900,
        castMsPerM: 90,
        useCondition: ALL,
      },
      'rod.special': {
        id: 'rod.special',
        nameKey: 'name.rod.special',
        type: 'special',
        quality: 'special',
        isSpecial: true,
        statBonus: makeZeroStats('2'),
        maxCastM: 15,
        maxDepthM: 15,
        capacityN: 180,
        control: 1.25,
        sensitivity: 0.65,
        reelEfficiency: 1.1,
        castBaseMs: 850,
        castMsPerM: 80,
        useCondition: ALL,
      },
    },
    lines: {
      'line.basic': {
        id: 'line.basic',
        nameKey: 'name.line.basic',
        material: 'nylon',
        quality: 'common',
        lengthM: 5,
        capacityN: 100,
        stealth: 0.5,
        burstBuffer: 0.5,
        signal: 0.5,
        useCondition: ALL,
      },
      'line.plus': {
        id: 'line.plus',
        nameKey: 'name.line.plus',
        material: 'braided',
        quality: 'uncommon',
        lengthM: 15,
        capacityN: 140,
        stealth: 0.6,
        burstBuffer: 0.6,
        signal: 0.6,
        useCondition: ALL,
      },
    },
    baits: {
      'bait.free': {
        id: 'bait.free',
        nameKey: 'name.bait.free',
        kind: 'FREE',
        attraction: 1,
        speciesPreference: { default: 1, byDiet: {}, bySpecies: {}, byRegionSpecies: {} },
        weightPreference: { defaultByGrade: { ...GRADE_ONE }, bySpeciesGrade: {} },
        useCondition: ALL,
        referenceGold: '0',
      },
      'bait.consumable': {
        id: 'bait.consumable',
        nameKey: 'name.bait.consumable',
        kind: 'CONSUMABLE',
        attraction: 1.2,
        speciesPreference: { default: 1, byDiet: {}, bySpecies: {}, byRegionSpecies: {} },
        weightPreference: { defaultByGrade: { ...GRADE_ONE }, bySpeciesGrade: {} },
        useCondition: ALL,
        referenceGold: '10',
        adSupplyTier: 'tier.premium',
      },
      'bait.reusable': {
        id: 'bait.reusable',
        nameKey: 'name.bait.reusable',
        kind: 'REUSABLE',
        attraction: 1.15,
        speciesPreference: { default: 1, byDiet: {}, bySpecies: {}, byRegionSpecies: {} },
        weightPreference: { defaultByGrade: { ...GRADE_ONE }, bySpeciesGrade: {} },
        useCondition: ALL,
        referenceGold: '0',
      },
    },
    regions: {
      'region.pond': {
        id: 'region.pond',
        nameKey: 'name.region.pond',
        waterType: 'FRESH',
        hidden: false,
        unlockCondition: ALL,
        unlockCostGold: '0',
        weatherProfileId: 'weather.pond',
        eventIds: ['event.env'],
      },
      'region.river': {
        id: 'region.river',
        nameKey: 'name.region.river',
        waterType: 'FRESH',
        hidden: false,
        unlockCondition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '1' },
        unlockCostGold: '50',
        weatherProfileId: 'weather.pond',
        eventIds: [],
      },
      'region.secret': {
        id: 'region.secret',
        nameKey: 'name.region.secret',
        waterType: 'SPECIAL',
        hidden: true,
        unlockCondition: { type: 'DISCOVERY', id: 'discovery.secret' },
        unlockCostGold: '0',
        weatherProfileId: 'weather.pond',
        eventIds: [],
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
        biteBaseMs: 1000,
      },
      'position.pond.deep': {
        id: 'position.pond.deep',
        regionId: 'region.pond',
        distanceBand: 'far',
        depthBand: 'deep',
        distanceM: 6,
        depthM: 6,
        hidden: false,
        enabled: true,
        biteBaseMs: 1000,
      },
      'position.river.bank': {
        id: 'position.river.bank',
        regionId: 'region.river',
        distanceBand: 'near',
        depthBand: 'shallow',
        distanceM: 2,
        depthM: 2,
        hidden: false,
        enabled: true,
        biteBaseMs: 1000,
      },
      'position.secret.abyss': {
        id: 'position.secret.abyss',
        regionId: 'region.secret',
        distanceBand: 'far',
        depthBand: 'deep',
        distanceM: 4,
        depthM: 4,
        hidden: false,
        enabled: true,
        biteBaseMs: 1000,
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
        eligibility: ALL,
      },
      'population.pond.deep.perch': {
        id: 'population.pond.deep.perch',
        positionId: 'position.pond.deep',
        speciesId: 'species.perch',
        baseWeight: 1,
        activityMultiplier: 1,
        gradeMultipliers: {},
        colorMultipliers: {},
        environmentProfileId: 'env.pond',
        eligibility: ALL,
      },
      'population.river.carp': {
        id: 'population.river.carp',
        positionId: 'position.river.bank',
        speciesId: 'species.carp',
        baseWeight: 1,
        activityMultiplier: 1,
        gradeMultipliers: {},
        colorMultipliers: {},
        environmentProfileId: 'env.pond',
        eligibility: ALL,
      },
      'population.secret.abyss': {
        id: 'population.secret.abyss',
        positionId: 'position.secret.abyss',
        speciesId: 'species.abyss',
        baseWeight: 1,
        activityMultiplier: 1,
        gradeMultipliers: {},
        colorMultipliers: {},
        environmentProfileId: 'env.pond',
        eligibility: ALL,
      },
    },
    species: {
      'species.carp': makeBaseSpecies('species.carp', 'name.species.carp', {
        rarity: 'COMMON',
        habitHintKeys: ['hint.carp.pond'],
        publicRegionIds: ['region.pond', 'region.river'],
      }),
      'species.perch': makeBaseSpecies('species.perch', 'name.species.perch', {
        rarity: 'UNCOMMON',
        habitHintKeys: ['hint.perch.deep'],
        publicRegionIds: ['region.pond'],
      }),
      'species.abyss': makeBaseSpecies('species.abyss', 'name.species.abyss', {
        rarity: 'RARE',
        waterType: 'SPECIAL',
        compatibilityTags: ['deep'],
        habitHintKeys: ['hint.abyss.unknown'],
        publicRegionIds: [],
      }),
      'species.hidden': makeBaseSpecies('species.hidden', 'name.species.hidden', {
        rarity: 'EPIC',
        visibility: 'HIDDEN',
        habitHintKeys: [],
        publicRegionIds: ['region.pond'],
      }),
    },
    weather: {
      'weather.pond': {
        id: 'weather.pond',
        initial: { clear: 1 },
        transitions: { clear: { clear: 1 } },
        durationGameMs: { clear: { min: 720_000, max: 720_000 } },
      },
    },
    environment: {
      'env.pond': {
        id: 'env.pond',
        byDay: { 'phase.day': makeEnvFactors(), 'phase.night': makeEnvFactors() },
        byWeather: { clear: makeEnvFactors() },
      },
    },
    events: {
      'event.env': {
        id: 'event.env',
        category: 'ENVIRONMENT',
        regionId: 'region.pond',
        eligibility: ALL,
        stackGroup: 'env',
        checkEveryGameMs: 60_000,
        durationGameMs: 60_000,
        chance: 0.5,
        modifiers: [],
      },
    },
    pity: {},
    discoveries: {
      'discovery.secret': {
        id: 'discovery.secret',
        hidden: true,
        condition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '9999' },
        unlockRegionIds: ['region.secret'],
        unlockPositionIds: [],
        logKey: 'log.discovery.secret',
      },
    },
    achievements: {
      'achievement.catch1': {
        id: 'achievement.catch1',
        nameKey: 'name.achievement.catch1',
        visibility: 'NORMAL',
        condition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '1' },
        rewardId: 'reward.ach.gold',
        stageGroup: 'catch',
        stageOrder: 0,
      },
      'achievement.catch5': {
        id: 'achievement.catch5',
        nameKey: 'name.achievement.catch5',
        visibility: 'NORMAL',
        condition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '5' },
        rewardId: 'reward.ach.bait',
        stageGroup: 'catch',
        stageOrder: 1,
      },
      'achievement.complex': {
        id: 'achievement.complex',
        nameKey: 'name.achievement.complex',
        visibility: 'NORMAL',
        condition: {
          type: 'ALL',
          children: [
            { type: 'LEVEL', min: '3' },
            { type: 'STAT', key: 'successes', cmp: 'GTE', value: '3' },
          ],
        },
        rewardId: 'reward.ach.gold',
      },
      'achievement.hidden': {
        id: 'achievement.hidden',
        nameKey: 'name.achievement.hidden',
        visibility: 'HIDDEN',
        condition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '999' },
        rewardId: 'reward.ach.gold',
      },
    },
    rewards: {
      'reward.ach.gold': { id: 'reward.ach.gold', items: [{ type: 'GOLD', amount: '50' }] },
      'reward.ach.bait': { id: 'reward.ach.bait', items: [{ type: 'BAIT', baitId: 'bait.consumable', count: '5' }] },
    },
    offers: {
      'offer.bait': {
        id: 'offer.bait',
        item: { kind: 'BAIT', id: 'bait.consumable' },
        priceGold: '10',
        condition: ALL,
        enabled: true,
      },
      'offer.rod.plus': {
        id: 'offer.rod.plus',
        item: { kind: 'ROD', id: 'rod.plus' },
        priceGold: '80',
        condition: ALL,
        enabled: true,
      },
      'offer.line.plus': {
        id: 'offer.line.plus',
        item: { kind: 'LINE', id: 'line.plus' },
        priceGold: '60',
        condition: ALL,
        enabled: true,
      },
      'offer.reusable': {
        id: 'offer.reusable',
        item: { kind: 'BAIT', id: 'bait.reusable' },
        priceGold: '45',
        condition: ALL,
        enabled: true,
      },
    },
    warehouse: {
      'warehouse.0': { id: 'warehouse.0', capacity: 8, costGold: '0' },
      'warehouse.1': { id: 'warehouse.1', previousId: 'warehouse.0', capacity: 25, costGold: '100' },
      'warehouse.2': { id: 'warehouse.2', previousId: 'warehouse.1', capacity: 60, costGold: '250' },
    },
    slots: {
      'slot.0': { id: 'slot.0', capacity: 1, costGold: '0' },
      'slot.1': { id: 'slot.1', previousId: 'slot.0', capacity: 2, costGold: '100' },
      'slot.2': { id: 'slot.2', previousId: 'slot.1', capacity: 3, costGold: '220' },
    },
    tanks: {
      'tank.basic': {
        id: 'tank.basic',
        waterType: 'FRESH',
        allowedTags: [],
        maxWeightG: 250,
        spaceUnits: '5',
        priceGold: '30',
        condition: ALL,
        upgradeFromIds: [],
      },
      'tank.premium': {
        id: 'tank.premium',
        waterType: 'FRESH',
        allowedTags: ['special'],
        maxWeightG: 250,
        spaceUnits: '20',
        priceGold: '100',
        condition: ALL,
        upgradeFromIds: ['tank.basic'],
      },
      'tank.salt': {
        id: 'tank.salt',
        waterType: 'SALT',
        allowedTags: [],
        maxWeightG: 250,
        spaceUnits: '10',
        priceGold: '40',
        condition: ALL,
        upgradeFromIds: [],
      },
      'tank.deep': {
        id: 'tank.deep',
        waterType: 'SPECIAL',
        allowedTags: ['deep'],
        maxWeightG: 300,
        spaceUnits: '10',
        priceGold: '50',
        condition: ALL,
        upgradeFromIds: [],
      },
    },
  };

  options.alter?.(cfg);
  return cfg;
}

export function buildValidatedDevConfigPack(options: DevConfigBuildOptions = {}): {
  readonly manifest: ConfigManifest;
  readonly config: ConfigSnapshot;
  readonly versions: VersionResolver;
} {
  const raw = buildRawDevConfig(options);
  raw.contentHash = ZERO_HASH;
  const manifest: ConfigManifest = {
    version: { ...raw.version },
    contentPackId: DEV_CONTENT_PACK_ID,
    contentHash: ZERO_HASH,
    experiment: raw.experiment,
    enabledFeatures: [],
    collections: computeCollectionDigests(raw),
  };
  const contentHash = computeContentHash({ manifest, config: raw });
  manifest.contentHash = contentHash;
  raw.contentHash = contentHash;

  const validated = validateConfig(
    {
      format: 'JSON_TEXT',
      manifestJson: JSON.stringify(manifest),
      configJson: JSON.stringify(raw),
    },
    'RELEASE'
  );
  if (validated.ok === false) {
    throw new Error(`DevConfigFixture failed RELEASE validation: ${JSON.stringify(validated.error.issues)}`);
  }

  const snap = validated.data.config;
  const manifestSnap = validated.data.manifest;
  const versions: VersionResolver = {
    current: () => snap,
    get: (requested) =>
      requested.configVersion === snap.version.configVersion &&
      requested.schemaVersion === snap.version.schemaVersion &&
      requested.engineVersion === snap.version.engineVersion
        ? snap
        : undefined,
    getManifest: () => manifestSnap,
  };

  return { manifest: manifestSnap, config: snap, versions };
}
