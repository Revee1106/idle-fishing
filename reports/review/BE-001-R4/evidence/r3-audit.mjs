import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const VERIFY_ROOT = 'E:\\idle-fishing-r4-verify-be001';
const PKG_ROOT = join(VERIFY_ROOT, 'packages/game-config');

const gameConfig = await import(
  'file:///' + join(PKG_ROOT, 'dist/index.js').replace(/\\/g, '/')
);

const {
  validateConfig,
  inspectConfig,
  validateConfigForTesting,
  ConfigVersionResolver,
  GAME_CONFIG_SCHEMA,
  validateGameConfigShape,
  SORTED_COLLECTION_KEYS,
} = gameConfig;

function indepCanonical(value) {
  if (value === null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('non-finite');
    if (Object.is(value, -0)) throw new Error('-0');
    return JSON.stringify(value);
  }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) {
    const out = [];
    for (let i = 0; i < value.length; i += 1) {
      if (!(i in value)) throw new Error(`sparse array hole at ${i}`);
      out.push(indepCanonical(value[i]));
    }
    return '[' + out.join(',') + ']';
  }
  const keys = Object.keys(value).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + indepCanonical(value[k])).join(',') + '}';
}

function indepSha256(str) {
  return createHash('sha256').update(Buffer.from(str, 'utf8')).digest('hex');
}

const ZERO_HASH = '0'.repeat(64);
const ALL = () => ({ type: 'ALL', children: [] });
const CURVE = () => ({ k: 100, maxEffect: 0.5 });
const LUCK = () => ({ k: 100, maxMultiplier: 2 });
const BOUNDS = () => ({ min: 0.5, max: 2 });
const STATS = (luck = '10') => ({ strength: '10', skill: '10', agility: '10', perception: '10', luck });
const GRADE_ONE = () => ({ TINY: 1, SMALL: 1, NORMAL: 1, LARGE: 1, GIANT: 1, RECORD: 1 });
const ENV_FACTORS = () => ({ activity: 1, speciesWeight: 1, grade: {}, color: {}, prohibited: false });

function makeBaseConfig(opts = {}) {
  return {
    version: {
      schemaVersion: opts.schemaVersion ?? 1,
      configVersion: opts.configVersion ?? 'cfg.v0.3.0',
      engineVersion: opts.engineVersion ?? 'engine.v0.3',
    },
    cosmetics: {},
    contentHash: ZERO_HASH,
    experiment: opts.experiment ?? false,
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
      initial: STATS(),
      pointsPerLevel: '5',
      castAgility: CURVE(),
      reelAgility: CURVE(),
      prepareAgility: CURVE(),
      bitePerception: CURVE(),
      fightStrength: CURVE(),
    },
    admission: { lineReserve: 0.1 },
    timing: {
      cast: { minRealMs: 100, maxActiveMs: 5000, minWorkMs: 100, maxWorkMs: 5000 },
      wait: { minRealMs: 100, maxActiveMs: 60000, minWorkMs: 0, maxWorkMs: 0 },
      fight: { minRealMs: 100, maxActiveMs: 60000, minWorkMs: 1, maxWorkMs: 60000 },
      prepare: { minRealMs: 100, maxActiveMs: 5000, minWorkMs: 100, maxWorkMs: 5000 },
      prepareMs: {
        SUCCESS: 2500, FAILURE: 2500, EMPTY: 2500, REPLACEMENT: 2500, CANCELLED: 2500,
        STRENGTH: 2500, HOOK: 2500, LINE_PHYSICAL: 2500, ROD_PHYSICAL: 2500,
        LINE_OPERATION: 2500, ROD_OPERATION: 2500,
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
      speciesLuck: { COMMON: LUCK(), UNCOMMON: LUCK(), RARE: LUCK(), EPIC: LUCK(), LEGENDARY: LUCK() },
      gradeLuck: { TINY: LUCK(), SMALL: LUCK(), NORMAL: LUCK(), LARGE: LUCK(), GIANT: LUCK(), RECORD: LUCK() },
      colorLuck: {},
      activityBounds: { min: 0.8, max: 1.2 },
      speciesBounds: BOUNDS(),
      gradeBounds: BOUNDS(),
      colorBounds: BOUNDS(),
      specialColorCap: 0.1,
      replacementCap: 0.2,
      extraCap: 0.2,
    },
    capture: {
      forceReferenceN: 50,
      strengthK: 100,
      strengthMaxRisk: 0.5,
      strengthGamma: 1,
      hookSkill: CURVE(),
      errorSkill: CURVE(),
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
        { minLevel: '1', allowanceMs: 28800000 },
        { minLevel: '10', allowanceMs: 86400000 },
      ],
      maxMs: 86400000,
    },
    ads: {
      speedMultiplier: 2,
      speedDurationMs: 1800000,
      speedDailyLimit: 6,
      extensionMs: 1800000,
      extensionDailyLimit: 1,
      goldRate: 0.1,
      goldCap: '1000',
      goldClaimWindowMs: 86400000,
      requestTimeoutMs: 60000,
      baitSupply: {},
      resetDailyLimit: 1,
      quotaTimezoneOffsetMinutes: 480,
    },
    persistence: {
      autoSaveIntervalMs: 30000,
      checkpointMaxNodes: 500,
      deleteConfirmMs: 60000,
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
      anchorRealMs: 1700000000000,
      anchorGameMs: 0,
      speed: 12,
      dayPhases: [
        { id: 'phase.day', startMinute: 0, endMinute: 720 },
        { id: 'phase.night', startMinute: 720, endMinute: 1440 },
      ],
    },
    rods: {
      'rod.basic': {
        id: 'rod.basic', nameKey: 'name.rod.basic', type: 'basic', quality: 'common', isSpecial: false,
        statBonus: STATS('0'), maxCastM: 10, maxDepthM: 10, capacityN: 100, control: 1,
        sensitivity: 0.5, reelEfficiency: 1, castBaseMs: 1000, castMsPerM: 100, useCondition: ALL(),
      },
      'rod.special': {
        id: 'rod.special', nameKey: 'name.rod.special', type: 'special', quality: 'special', isSpecial: true,
        statBonus: STATS('1'), maxCastM: 15, maxDepthM: 15, capacityN: 150, control: 1.2,
        sensitivity: 0.6, reelEfficiency: 1.1, castBaseMs: 900, castMsPerM: 90, useCondition: ALL(),
      },
    },
    lines: {
      'line.basic': {
        id: 'line.basic', nameKey: 'name.line.basic', material: 'nylon', quality: 'common',
        lengthM: 10, capacityN: 100, stealth: 0.5, burstBuffer: 0.5, signal: 0.5, useCondition: ALL(),
      },
    },
    baits: {
      'bait.free': {
        id: 'bait.free', nameKey: 'name.bait.free', kind: 'FREE', attraction: 1,
        speciesPreference: { default: 1, byDiet: {}, bySpecies: {}, byRegionSpecies: {} },
        weightPreference: { defaultByGrade: GRADE_ONE(), bySpeciesGrade: {} },
        useCondition: ALL(), referenceGold: '0',
      },
      'bait.consumable': {
        id: 'bait.consumable', nameKey: 'name.bait.consumable', kind: 'CONSUMABLE', attraction: 1,
        speciesPreference: { default: 1, byDiet: {}, bySpecies: {}, byRegionSpecies: {} },
        weightPreference: { defaultByGrade: GRADE_ONE(), bySpeciesGrade: {} },
        useCondition: ALL(), referenceGold: '10',
      },
      'bait.reusable': {
        id: 'bait.reusable', nameKey: 'name.bait.reusable', kind: 'REUSABLE', attraction: 1,
        speciesPreference: { default: 1, byDiet: {}, bySpecies: {}, byRegionSpecies: {} },
        weightPreference: { defaultByGrade: GRADE_ONE(), bySpeciesGrade: {} },
        useCondition: ALL(), referenceGold: '0',
      },
    },
    regions: {
      'region.pond': {
        id: 'region.pond', nameKey: 'name.region.pond', waterType: 'FRESH', hidden: false,
        unlockCondition: ALL(), unlockCostGold: '0', weatherProfileId: 'weather.pond', eventIds: ['event.env'],
      },
    },
    positions: {
      'position.pond.shore': {
        id: 'position.pond.shore', regionId: 'region.pond', distanceBand: 'near', depthBand: 'shallow',
        distanceM: 3, depthM: 4, hidden: false, enabled: true, biteBaseMs: 5000,
      },
    },
    populations: {
      'population.pond.carp': {
        id: 'population.pond.carp', positionId: 'position.pond.shore', speciesId: 'species.carp',
        baseWeight: 1, activityMultiplier: 1, gradeMultipliers: {}, colorMultipliers: {},
        environmentProfileId: 'env.pond', eligibility: ALL(),
      },
    },
    species: {
      'species.carp': {
        id: 'species.carp', nameKey: 'name.species.carp', rarity: 'COMMON', diet: 'omnivore',
        waterType: 'FRESH', visibility: 'NORMAL', minWeightG: 50, maxWeightG: 199, referenceG: 100,
        wariness: 0.5, baseActivity: 1,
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
          sustainN: 20, burstExtraN: 5, sustainExponent: 1, burstExponent: 1,
          hookDifficulty: { points: [{ x: 50, y: 0.1 }, { x: 199, y: 0.5 }] },
          baseHookRisk: 0.1,
          errorDifficulty: { points: [{ x: 50, y: 0.1 }, { x: 199, y: 0.5 }] },
          baseErrorRisk: 0.05,
          errorExtraForceN: { points: [{ x: 50, y: 0 }, { x: 199, y: 20 }] },
          fightBaseMs: { points: [{ x: 50, y: 5000 }, { x: 199, y: 20000 }] },
        },
        xp: {
          baseXp: '10', weightExponent: 1, weightMultiplier: { min: 0.5, max: 2 },
          firstSpeciesXp: '5', firstRegionXp: '5', firstColorXp: {}, milestoneXp: {},
        },
        price: { baseGold: '10', weightExponent: 1 },
        aquariumSpace: { points: [{ x: 50, y: 1 }, { x: 199, y: 5 }] },
        compatibilityTags: [], habitHintKeys: [], publicRegionIds: ['region.pond'],
      },
    },
    weather: {
      'weather.pond': {
        id: 'weather.pond', initial: { clear: 1 }, transitions: { clear: { clear: 1 } },
        durationGameMs: { clear: { min: 1000, max: 2000 } },
      },
    },
    environment: {
      'env.pond': {
        id: 'env.pond',
        byDay: { 'phase.day': ENV_FACTORS(), 'phase.night': ENV_FACTORS() },
        byWeather: { clear: ENV_FACTORS() },
      },
    },
    events: {
      'event.env': {
        id: 'event.env', category: 'ENVIRONMENT', regionId: 'region.pond', eligibility: ALL(),
        stackGroup: 'env', checkEveryGameMs: 60000, durationGameMs: 60000, chance: 0.5, modifiers: [],
      },
    },
    pity: {}, discoveries: {}, achievements: {}, rewards: {},
    offers: {
      'offer.bait': {
        id: 'offer.bait', item: { kind: 'BAIT', id: 'bait.consumable' },
        priceGold: '10', condition: ALL(), enabled: true,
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
}

function indepCollectionValue(cfg, key) {
  if (key === 'rules') {
    return {
      attributes: cfg.attributes, admission: cfg.admission,
      timing: cfg.timing, probability: cfg.probability, capture: cfg.capture,
      growth: cfg.growth, economy: cfg.economy, offline: cfg.offline,
      ads: cfg.ads, persistence: cfg.persistence, inventory: cfg.inventory,
    };
  }
  if (key === 'initial') return cfg.initial;
  if (key === 'world') return cfg.world;
  return cfg[key];
}

function indepCollectionCount(cfg, key) {
  if (key === 'rules' || key === 'initial' || key === 'world') return 1;
  return Object.keys(cfg[key]).length;
}

function seal(cfg, opts = {}) {
  cfg.contentHash = ZERO_HASH;
  const collections = [...SORTED_COLLECTION_KEYS].map((k) => {
    const val = indepCollectionValue(cfg, k);
    return { collection: k, count: indepCollectionCount(cfg, k), sha256: indepSha256(indepCanonical(val)) };
  });
  const manifest = {
    version: { ...cfg.version },
    ...(opts.legacyRulesetVersion !== undefined ? { legacyRulesetVersion: opts.legacyRulesetVersion } : {}),
    contentPackId: opts.contentPackId ?? 'pack.r3.audit',
    contentHash: ZERO_HASH,
    experiment: cfg.experiment,
    enabledFeatures: [...(opts.enabledFeatures ?? [])],
    collections,
  };
  const { contentHash: _mh, ...manifestNoHash } = manifest;
  const { contentHash: _ch, ...configNoHash } = cfg;
  const contentHash = indepSha256(indepCanonical({ manifest: manifestNoHash, config: configNoHash }));
  manifest.contentHash = contentHash;
  cfg.contentHash = contentHash;
  return { manifest, config: cfg };
}

function runPack(mutator, opts = {}, usage = 'RELEASE') {
  const cfg = makeBaseConfig(opts);
  if (mutator) mutator(cfg);
  const pack = seal(cfg, opts);
  const res = validateConfig({ format: 'PARSED_PACK', pack }, usage);
  const issues = res.ok ? res.data.issues : res.error.issues;
  return { ok: res.ok, issues: issues.map((i) => [i.severity, i.code, i.path, i.message]) };
}

const clone = (v) => JSON.parse(JSON.stringify(v));
const defineOwn = (target, key, value) => {
  Object.defineProperty(target, key, { value, enumerable: true, configurable: true, writable: true });
};

// =========================================================================
// 1. Targeted R3 adversarial & invariant probes
// =========================================================================
const probes = [];
const record = (id, group, expectedOk, res, note) => {
  probes.push({ id, group, expectedOk, actualOk: res.ok, match: expectedOk === res.ok, issues: res.issues, note });
};

// Base sanity
record('R3-BASE', 'SANITY', true, runPack(null), 'Baseline valid formal config');

// R3-NEW-01: evalPotentialAtom STAT LTE bug
record('R3-STAT-LTE-NOT-EMPTY-POOL', 'N03-N04', true, runPack((c) => {
  c.regions['region.lake'] = { ...clone(c.regions['region.pond']), id: 'region.lake', nameKey: 'name.region.lake', eventIds: [] };
  c.positions['position.lake.dock'] = { ...clone(c.positions['position.pond.shore']), id: 'position.lake.dock', regionId: 'region.lake' };
  c.populations['population.lake.carp'] = {
    ...clone(c.populations['population.pond.carp']),
    id: 'population.lake.carp',
    positionId: 'position.lake.dock',
    eligibility: { type: 'NOT', child: { type: 'STAT', key: 'attempts', cmp: 'LTE', value: '5' } },
  };
}), 'Valid non-initial position gated by attempts > 5 (NOT(STAT LTE 5)) must NOT be rejected as CFG02_EMPTY_POOL');

record('R3-STAT-LTE-NOT-ZERO-EMPTY-POOL', 'N03-N04', true, runPack((c) => {
  c.regions['region.lake'] = { ...clone(c.regions['region.pond']), id: 'region.lake', nameKey: 'name.region.lake', eventIds: [] };
  c.positions['position.lake.dock'] = { ...clone(c.positions['position.pond.shore']), id: 'position.lake.dock', regionId: 'region.lake' };
  c.populations['population.lake.carp'] = {
    ...clone(c.populations['population.pond.carp']),
    id: 'population.lake.carp',
    positionId: 'position.lake.dock',
    eligibility: { type: 'NOT', child: { type: 'STAT', key: 'attempts', cmp: 'LTE', value: '0' } },
  };
}), 'Valid non-initial position gated by attempts > 0 (NOT(STAT LTE 0)) must NOT be rejected as CFG02_EMPTY_POOL');

record('R3-STAT-LTE-FIGHT-BYPASS', 'N03-N04-N07', false, runPack((c) => {
  c.timing.fight.maxWorkMs = 500000;
  c.species['species.heavy'] = {
    ...clone(c.species['species.carp']),
    id: 'species.heavy',
    nameKey: 'name.species.heavy',
    combat: { ...clone(c.species['species.carp'].combat), fightBaseMs: { points: [{ x: 50, y: 500000 }, { x: 199, y: 500000 }] } },
  };
  c.populations['population.pond.heavy'] = {
    ...clone(c.populations['population.pond.carp']),
    id: 'population.pond.heavy',
    speciesId: 'species.heavy',
    eligibility: { type: 'NOT', child: { type: 'STAT', key: 'attempts', cmp: 'LTE', value: '0' } },
  };
}), 'Reachable population (attempts > 0) with 500s fightBaseMs vs 60s maxActiveMs MUST be rejected with CFG04_STAGE_WORK');

// R3-NEW-02: maxPiecewiseYInRange clamped endpoint bug
record('R3-FIGHT-CURVE-BELOW-MINX', 'N07', false, runPack((c) => {
  c.timing.fight.maxWorkMs = 500000;
  c.species['species.carp'].combat.fightBaseMs = { points: [{ x: 1, y: 500000 }] };
}), 'Single-point constant fightBaseMs curve below minWeightG (x=1, y=500000ms > 60000ms) MUST be rejected with CFG04_STAGE_WORK');

record('R3-FIGHT-CURVE-ABOVE-MAXX', 'N07', false, runPack((c) => {
  c.timing.fight.maxWorkMs = 500000;
  c.species['species.carp'].combat.fightBaseMs = { points: [{ x: 500, y: 500000 }] };
}), 'Single-point constant fightBaseMs curve above maxWeightG (x=500, y=500000ms > 60000ms) MUST be rejected with CFG04_STAGE_WORK');

// R3-NEW-03: DISCOVERY event rejected by selectBranchByConst
record('R3-EVENT-DISCOVERY-VALID', 'N02', true, runPack((c) => {
  c.rewards['reward.disc'] = { id: 'reward.disc', items: [{ type: 'GOLD', amount: '10' }] };
  c.events['event.disc'] = {
    id: 'event.disc',
    category: 'DISCOVERY',
    trigger: 'AFTER_SETTLEMENT',
    eligibility: ALL(),
    chance: 0.1,
    rewardId: 'reward.disc',
  };
}), 'Valid DISCOVERY event (trigger=AFTER_SETTLEMENT) MUST be accepted by validateGameConfigShape and validateConfig');

record('R3-EVENT-EXTRA-VALID', 'N02', true, runPack((c) => {
  c.rewards['reward.extra'] = { id: 'reward.extra', items: [{ type: 'GOLD', amount: '10' }] };
  c.events['event.extra'] = {
    id: 'event.extra',
    category: 'EXTRA',
    trigger: 'AFTER_SETTLEMENT',
    eligibility: ALL(),
    chance: 0.1,
    rewardId: 'reward.extra',
  };
}), 'Control: valid EXTRA event (trigger=AFTER_SETTLEMENT)');

// Additional exploratory probes (bounds {0,0}, overloaded fight work, dynamic initial eligibility, etc.)
record('R3-PROBE-SPECIES-BOUNDS-ZERO', 'N06-PROBE', false, runPack((c) => {
  c.probability.speciesBounds = { min: 0, max: 0 };
}), 'Probe: speciesBounds={min:0,max:0} clamps all speciesWeight to 0 (permanent empty pool)');

record('R3-PROBE-GRADE-BOUNDS-ZERO', 'N06-PROBE', false, runPack((c) => {
  c.probability.gradeBounds = { min: 0, max: 0 };
}), 'Probe: gradeBounds={min:0,max:0} clamps all gradeEnv to 0');

record('R3-PROBE-COLOR-BOUNDS-ZERO', 'N06-PROBE', false, runPack((c) => {
  c.probability.colorBounds = { min: 0, max: 0 };
}), 'Probe: colorBounds={min:0,max:0} clamps normal color weight to 0');

record('R3-PROBE-ACTIVITY-BOUNDS-ZERO', 'N06', false, runPack((c) => {
  c.probability.activityBounds = { min: 0, max: 0 };
}), 'activityBounds={min:0,max:0} must be rejected');

record('R3-PROBE-TIMING-ACTIVITY-ZERO', 'N06', false, runPack((c) => {
  c.timing.activity = { min: 0, max: 0 };
}), 'timing.activity={min:0,max:0} must be rejected');

record('R3-PROBE-INITIAL-ELIGIBLE-ATTEMPTS-0', 'N03', true, runPack((c) => {
  c.discoveries['disc.1'] = { id: 'disc.1', hidden: false, condition: ALL(), unlockRegionIds: [], unlockPositionIds: [], logKey: 'log.1' };
  c.pity['pity.1'] = { id: 'pity.1', eligible: ALL(), targetDiscoveryId: 'disc.1', curve: { points: [{ x: 0, y: 1 }] }, maxMultiplier: 2 };
  c.rewards['reward.1'] = { id: 'reward.1', items: [{ type: 'GOLD', amount: '1' }] };
  c.events['event.rep'] = { id: 'event.rep', category: 'REPLACEMENT', trigger: 'BEFORE_DRAW', eligibility: { type: 'ELIGIBLE_ATTEMPTS', pityId: 'pity.1', min: '0' }, chance: 0.1, pityId: 'pity.1', rewardId: 'reward.1', recoveryMs: 1000 };
}), 'ELIGIBLE_ATTEMPTS min=0 valid in replacement event');

record('R3-PROBE-REPLACEMENT-RECOVERY-BELOW-MIN', 'N07', false, runPack((c) => {
  c.timing.fight.minWorkMs = 500;
  c.rewards['reward.1'] = { id: 'reward.1', items: [{ type: 'GOLD', amount: '1' }] };
  c.events['event.rep'] = { id: 'event.rep', category: 'REPLACEMENT', trigger: 'BEFORE_DRAW', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1', recoveryMs: 499 };
}), 'recoveryMs < fight.minWorkMs must be rejected');

record('R3-PROBE-REPLACEMENT-RECOVERY-ABOVE-MAXWORK', 'N07', false, runPack((c) => {
  c.timing.fight.maxWorkMs = 10000;
  c.rewards['reward.1'] = { id: 'reward.1', items: [{ type: 'GOLD', amount: '1' }] };
  c.events['event.rep'] = { id: 'event.rep', category: 'REPLACEMENT', trigger: 'BEFORE_DRAW', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1', recoveryMs: 10001 };
}), 'recoveryMs > fight.maxWorkMs must be rejected');

// =========================================================================
// 2. Extended Schema cases (25 REWORK-02 + discriminating R3 cases)
// =========================================================================
const baseCfg = makeBaseConfig();
const nullProto = (v) => {
  if (Array.isArray(v)) return v.map(nullProto);
  if (v !== null && typeof v === 'object') {
    const out = Object.create(null);
    for (const k of Object.keys(v)) out[k] = nullProto(v[k]);
    return out;
  }
  return v;
};

const schemaCases = [];
const addSchema = (name, value) => {
  const actual = validateGameConfigShape(value, '/config').map((i) => [i.code, i.path, i.message]);
  schemaCases.push({ name, value, actual });
};

addSchema('base', clone(baseCfg));
addSchema('extra', { ...clone(baseCfg), title: 'extra' });
addSchema('branch-field', { ...clone(baseCfg), initial: { ...clone(baseCfg.initial), toLocaleString: 'label' } });
addSchema('missing', { ...clone(baseCfg), initial: {} });
for (const name of ['toLocaleString', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', 'propertyIsEnumerable']) {
  addSchema(`fixed-${name}`, { ...clone(baseCfg), initial: { ...clone(baseCfg.initial), [name]: 'label' } });
  addSchema(`dict-legal-${name}`, { ...clone(baseCfg), cosmetics: { [name]: { id: name, kind: 'TITLE', nameKey: 'name.x' } } });
}
for (const name of ['__proto__', 'constructor', 'prototype']) {
  const f = clone(baseCfg); defineOwn(f.initial, name, 'label'); addSchema(`fixed-${name}`, f);
  const d = clone(baseCfg); defineOwn(d.cosmetics, name, { id: name, kind: 'TITLE', nameKey: 'name.x' }); addSchema(`dict-forbidden-${name}`, d);
}
addSchema('dict-illegal-a~slashes', { ...clone(baseCfg), cosmetics: { 'a~/b': { id: 'a~/b', kind: 'TITLE', nameKey: 'name.x' } } });
addSchema('dict-legal-normal', { ...clone(baseCfg), cosmetics: { 'cosmetic.title': { id: 'cosmetic.title', kind: 'TITLE', nameKey: 'name.x' } } });
addSchema('null-proto-base', nullProto(clone(baseCfg)));

// Discriminating R3 Schema cases:
{
  const c = clone(baseCfg);
  c.events['event.disc'] = { id: 'event.disc', category: 'DISCOVERY', trigger: 'AFTER_SETTLEMENT', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1' };
  addSchema('r3-event-discovery-valid', c);
}
{
  const c = clone(baseCfg);
  c.events['event.extra'] = { id: 'event.extra', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1' };
  addSchema('r3-event-extra-valid', c);
}
{
  const c = clone(baseCfg);
  c.events['event.rep'] = { id: 'event.rep', category: 'REPLACEMENT', trigger: 'BEFORE_DRAW', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1', recoveryMs: 2500 };
  addSchema('r3-event-replacement-valid', c);
}
{
  const c = clone(baseCfg);
  c.events['event.enc'] = { id: 'event.enc', category: 'ENCOUNTER', eligibility: ALL(), presentationKey: 'pres.1' };
  addSchema('r3-event-encounter-valid', c);
}
{
  const c = clone(baseCfg);
  c.events['event.disc.bad'] = { id: 'event.disc.bad', category: 'DISCOVERY', trigger: 'BEFORE_DRAW', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1' };
  addSchema('r3-event-discovery-wrong-trigger', c);
}
{
  const c = clone(baseCfg);
  c.events['event.env'].toLocaleString = 'bad';
  addSchema('r3-oneof-inherited-extra', c);
}
{
  const c = clone(baseCfg);
  c.populations['population.pond.carp'].gradeMultipliers.toString = 1;
  addSchema('r3-partial-record-inherited', c);
}
{
  const c = clone(baseCfg);
  c.rods['rod.basic'].useCondition = { type: 'toString' };
  addSchema('r3-condition-inherited-tag', c);
}

writeFileSync(join(__dirname, 'r3-schema-cases.json'), JSON.stringify({ schema: GAME_CONFIG_SCHEMA, cases: schemaCases }, null, 2) + '\n');

// =========================================================================
// 3. Direct validateConfig numerical precision cases (for Python Decimal oracle)
// =========================================================================
const numericTargets = [
  // R2 oracle cases
  { name: 'linear', n: 11, alpha: 1 },
  { name: 'single', n: 1, alpha: 9e15 },
  { name: 'half', n: 11, alpha: 0.5 },
  { name: 'double', n: 11, alpha: 2 },
  { name: '1000', n: 11, alpha: 1000 },
  { name: 'small', n: 11, alpha: 0.01 },
  { name: 'tiny-pos', n: 11, alpha: 1e-300 },
  { name: 'large', n: 11, alpha: 9e15 },
  { name: 'tail-075', n: 11, alpha: 1073097225628430 },
  { name: 'safe-n', n: 9007199254740736, alpha: 1 },
  // Exact MAX_SAFE_INTEGER range: minG=161, maxG=Number.MAX_SAFE_INTEGER -> n = MAX_SAFE_INTEGER - 160
  { name: 'max-safe-g-alpha1', n: Number.MAX_SAFE_INTEGER - 160, alpha: 1 },
  // n=11 large-alpha threshold neighborhood (858477780502738..858477780502752)
  ...Array.from({ length: 15 }, (_, i) => ({ name: `n11-hi-${858477780502738 + i}`, n: 11, alpha: 858477780502738 + i })),
  // n=11 small-alpha threshold neighborhood around ln(11)/(53*ln(2)) = 0.06524510968452383
  { name: 'n11-lo-below', n: 11, alpha: 0.0652451096845238 },
  { name: 'n11-lo-above', n: 11, alpha: 0.0652451096845239 },
  // n=2 threshold around ln(2)/(53*ln(2)) = 1/53 and -ln(1/2)/2^-53 = 6.243314768165359e15
  { name: 'n2-lo-below', n: 2, alpha: 0.0188679245283018 },
  { name: 'n2-lo-above', n: 2, alpha: 0.0188679245283020 },
  { name: 'n2-hi-below', n: 2, alpha: 6243314768165358 },
  { name: 'n2-hi-above', n: 2, alpha: 6243314768165360 },
  // n=1000 threshold around -ln(999/1000)/2^-53 = 9011705107943.76
  { name: 'n1000-hi-below', n: 1000, alpha: 9011705107942 },
  { name: 'n1000-hi-above', n: 1000, alpha: 9011705107945 },
];

const numericResults = numericTargets.map((row) => {
  const res = runPack((c) => {
    const s = c.species['species.carp'];
    s.bands[5].minG = 161;
    s.bands[5].maxG = 161 + row.n - 1;
    s.bands[5].shapeAlpha = row.alpha;
    s.maxWeightG = 161 + row.n - 1;
  });
  const uMax = 1 - 2 ** -53;
  return {
    ...row,
    accepted: res.ok,
    errorCodes: res.issues.filter((i) => i[0] === 'ERROR').map((i) => i[1]),
    zeroUDraw: Math.min(row.n - 1, Math.floor(row.n * Math.pow(0, row.alpha))),
    maxUDraw: Math.min(row.n - 1, Math.floor(row.n * Math.pow(uMax, row.alpha))),
  };
});

writeFileSync(join(__dirname, 'r3-numeric-results.json'), JSON.stringify(numericResults, null, 2) + '\n');

// =========================================================================
// 4. N01 immutability + N10 surface checks (direct dist verification)
// =========================================================================
const n01Checks = {};
{
  const packA = seal(makeBaseConfig({ configVersion: 'cfg.a' }));
  const packB = seal(makeBaseConfig({ configVersion: 'cfg.b' }));
  const resolver = new ConfigVersionResolver('RELEASE');
  const reg1 = resolver.register(packA);
  assert.equal(reg1.ok, true);
  assert.equal(resolver.activate(packA.manifest.version).ok, true);
  let threwConfig = false, threwManifest = false, threwIssues = false, threwNested = false, threwArray = false;
  try { reg1.data.config = packB.config; } catch { threwConfig = true; }
  try { reg1.data.manifest = packB.manifest; } catch { threwManifest = true; }
  try { reg1.data.issues = []; } catch { threwIssues = true; }
  try { reg1.data.config.economy.minSaleGold = '999'; } catch { threwNested = true; }
  try { reg1.data.config.offline.tiers.push({ minLevel: '20', allowanceMs: 86400000 }); } catch { threwArray = true; }
  const reg2 = resolver.register(packA);
  let threwIdemConfig = false;
  try { reg2.data.config = packB.config; } catch { threwIdemConfig = true; }
  n01Checks.allFrozen = threwConfig && threwManifest && threwIssues && threwNested && threwArray && threwIdemConfig;
  n01Checks.currentStillA = resolver.current().version.configVersion === 'cfg.a';
  n01Checks.getStillA = resolver.get(packA.manifest.version).version.configVersion === 'cfg.a';
  n01Checks.manifestStillA = resolver.getManifest().contentHash === packA.manifest.contentHash;
  n01Checks.unregisteredB = resolver.get(packB.manifest.version) === undefined;
}

const n10Checks = {
  runtimeRunConfigValidation: typeof gameConfig.runConfigValidation,
  runtimeValidateConfigForTesting: typeof gameConfig.validateConfigForTesting,
  distIndexJsHasRunConfigValidation: readFileSync(join(PKG_ROOT, 'dist/index.js'), 'utf8').includes('runConfigValidation'),
  distIndexDtsHasRunConfigValidation: readFileSync(join(PKG_ROOT, 'dist/index.d.ts'), 'utf8').includes('runConfigValidation'),
  distConfigApiDtsHasRunConfigValidation: readFileSync(join(PKG_ROOT, 'dist/config-api.d.ts'), 'utf8').includes('runConfigValidation'),
  distConfigApiDtsHasValidationOptions: readFileSync(join(PKG_ROOT, 'dist/config-api.d.ts'), 'utf8').includes('ValidationOptions'),
  packageExports: Object.keys(JSON.parse(readFileSync(join(PKG_ROOT, 'package.json'), 'utf8')).exports),
};

const summary = { probes, n01Checks, n10Checks };
writeFileSync(join(__dirname, 'r3-audit-results.json'), JSON.stringify(summary, null, 2) + '\n');

for (const p of probes) {
  console.log(`[${p.match ? 'MATCH   ' : 'MISMATCH'}] ${p.id} (${p.group}): expected=${p.expectedOk} actual=${p.actualOk} issues=${JSON.stringify(p.issues.map((i) => i[1] + '@' + i[2]))}`);
}
console.log('N01:', JSON.stringify(n01Checks));
console.log('N10:', JSON.stringify(n10Checks));
