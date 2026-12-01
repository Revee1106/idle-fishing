import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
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
    return '[' + value.map((v) => indepCanonical(v)).join(',') + ']';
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
const clone = (v) => JSON.parse(JSON.stringify(v));

function makeBaseConfig() {
  return {
    version: { schemaVersion: 1, configVersion: 'cfg.v0.3.0', engineVersion: 'engine.v0.3' },
    cosmetics: {},
    contentHash: ZERO_HASH,
    experiment: false,
    initial: {
      regionId: 'region.pond', positionId: 'position.pond.shore', rodId: 'rod.basic',
      lineId: 'line.basic', freeBaitId: 'bait.free', warehouseTierId: 'warehouse.0',
      slotTierId: 'slot.0', gold: '100',
    },
    attributes: {
      initial: STATS(), pointsPerLevel: '5',
      castAgility: CURVE(), reelAgility: CURVE(), prepareAgility: CURVE(),
      bitePerception: CURVE(), fightStrength: CURVE(),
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
      reelOperationMs: 1000, reelBaseMps: 1, signalRodWeight: 0.5, signalMaxReduction: 0.5,
      triangle: { a: 0.3, mode: 0.8, b: 1.9 }, activity: { min: 0.8, max: 1.2 },
      emptyTimeoutMs: 5000, maxRateMicro: '2000000',
    },
    probability: {
      stealthMaxLoss: 0.5,
      speciesLuck: { COMMON: LUCK(), UNCOMMON: LUCK(), RARE: LUCK(), EPIC: LUCK(), LEGENDARY: LUCK() },
      gradeLuck: { TINY: LUCK(), SMALL: LUCK(), NORMAL: LUCK(), LARGE: LUCK(), GIANT: LUCK(), RECORD: LUCK() },
      colorLuck: {},
      activityBounds: { min: 0.8, max: 1.2 },
      speciesBounds: BOUNDS(), gradeBounds: BOUNDS(), colorBounds: BOUNDS(),
      specialColorCap: 0.1, replacementCap: 0.2, extraCap: 0.2,
    },
    capture: {
      forceReferenceN: 50, strengthK: 100, strengthMaxRisk: 0.5, strengthGamma: 1,
      hookSkill: CURVE(), errorSkill: CURVE(), hookControlExponent: 0.5,
      sustainProgress: 0.5, burstProgress: 0.8,
      strengthNodeRange: [0.2, 0.6], hookNodeRange: [0.3, 0.7],
    },
    growth: {
      nextLevelA: 10, nextLevelB: 2, failRatio: 0.5, failXpCap: '100', capabilityExponent: 0.5,
      recordRelativeThreshold: 0.1, recordAbsoluteThresholdG: 10, recordRewardXp: '5', maxLevelUpsPerTransaction: 100,
    },
    economy: {
      minSaleGold: '1', resetInitialGold: '1000', resetMultiplier: 2,
      resetCapGold: '100000', freeResetCount: 1, freeResetMaxLevel: '10',
    },
    offline: {
      tiers: [{ minLevel: '1', allowanceMs: 28800000 }, { minLevel: '10', allowanceMs: 86400000 }],
      maxMs: 86400000,
    },
    ads: {
      speedMultiplier: 2, speedDurationMs: 1800000, speedDailyLimit: 6,
      extensionMs: 1800000, extensionDailyLimit: 1, goldRate: 0.1, goldCap: '1000',
      goldClaimWindowMs: 86400000, requestTimeoutMs: 60000, baitSupply: {},
      resetDailyLimit: 1, quotaTimezoneOffsetMinutes: 480,
    },
    persistence: { autoSaveIntervalMs: 30000, checkpointMaxNodes: 500, deleteConfirmMs: 60000, clockToleranceMs: 2000 },
    inventory: {
      baitStockLimit: '99', maxBatch: 10, maxPageSize: 50, maxEventSteps: 1000,
      maxLedgerEntries: 1000, maxRecentSettlements: 50, maxClosedReports: 20,
    },
    world: {
      anchorRealMs: 1700000000000, anchorGameMs: 0, speed: 12,
      dayPhases: [{ id: 'phase.day', startMinute: 0, endMinute: 720 }, { id: 'phase.night', startMinute: 720, endMinute: 1440 }],
    },
    rods: {
      'rod.basic': {
        id: 'rod.basic', nameKey: 'name.rod.basic', type: 'basic', quality: 'common', isSpecial: false,
        statBonus: STATS('0'), maxCastM: 10, maxDepthM: 10, capacityN: 100, control: 1,
        sensitivity: 0.5, reelEfficiency: 1, castBaseMs: 1000, castMsPerM: 100, useCondition: ALL(),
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
    pity: {}, discoveries: {}, achievements: {},
    rewards: { 'reward.1': { id: 'reward.1', items: [{ type: 'GOLD', amount: '10' }] } },
    offers: {},
    warehouse: { 'warehouse.0': { id: 'warehouse.0', capacity: 20, costGold: '0' } },
    slots: { 'slot.0': { id: 'slot.0', capacity: 1, costGold: '0' } },
    tanks: {},
  };
}

function seal(cfg) {
  cfg.contentHash = ZERO_HASH;
  const sliceVal = (k) => {
    if (k === 'rules') {
      return {
        attributes: cfg.attributes, admission: cfg.admission, timing: cfg.timing,
        probability: cfg.probability, capture: cfg.capture, growth: cfg.growth,
        economy: cfg.economy, offline: cfg.offline, ads: cfg.ads,
        persistence: cfg.persistence, inventory: cfg.inventory,
      };
    }
    return cfg[k];
  };
  const collections = [...SORTED_COLLECTION_KEYS].map((k) => {
    const val = sliceVal(k);
    const count = (k === 'rules' || k === 'initial' || k === 'world') ? 1 : Object.keys(val).length;
    return { collection: k, count, sha256: indepSha256(indepCanonical(val)) };
  });
  const manifest = {
    version: { ...cfg.version }, contentPackId: 'pack.r4.targeted', contentHash: ZERO_HASH,
    experiment: false, enabledFeatures: [], collections,
  };
  const { contentHash: _mh, ...mNo } = manifest;
  const { contentHash: _ch, ...cNo } = cfg;
  const hash = indepSha256(indepCanonical({ manifest: mNo, config: cNo }));
  manifest.contentHash = hash;
  cfg.contentHash = hash;
  return { manifest, config: cfg };
}

function runRelease(mutator) {
  const cfg = makeBaseConfig();
  if (mutator) mutator(cfg);
  const res = validateConfig({ format: 'PARSED_PACK', pack: seal(cfg) }, 'RELEASE');
  const issues = res.ok ? res.data.issues : res.error.issues;
  return { ok: res.ok, issues: issues.map((i) => [i.code, i.path]) };
}

const checks = [];
function check(id, group, expectedOk, res, expectedCode, expectedPath) {
  let pass = res.ok === expectedOk;
  if (expectedCode !== undefined) {
    pass = pass && res.issues.some(([c, p]) => c === expectedCode && (expectedPath === undefined || p === expectedPath));
  }
  checks.push({ id, group, expectedOk, actualOk: res.ok, expectedCode: expectedCode ?? null, expectedPath: expectedPath ?? null, issues: res.issues, pass });
  assert.equal(pass, true, `FAIL ${id}: expectedOk=${expectedOk} code=${expectedCode}@${expectedPath}, got ok=${res.ok} issues=${JSON.stringify(res.issues)}`);
}

// --- R3-N01 targeted boundaries ---
const addSecondPos = (c, eligibility) => {
  c.positions['position.pond.deep'] = { ...clone(c.positions['position.pond.shore']), id: 'position.pond.deep' };
  c.populations['population.pond.deep'] = {
    ...clone(c.populations['population.pond.carp']),
    id: 'population.pond.deep', positionId: 'position.pond.deep', eligibility,
  };
};
check('N01-NOT-STAT-GTE-0-EMPTY', 'R3-N01', false, runRelease((c) => addSecondPos(c, { type: 'NOT', child: { type: 'STAT', key: 'attempts', cmp: 'GTE', value: '0' } })), 'CFG02_EMPTY_POOL', '/config/positions/position.pond.deep');
check('N01-STAT-GTE-0-OK', 'R3-N01', true, runRelease((c) => addSecondPos(c, { type: 'STAT', key: 'attempts', cmp: 'GTE', value: '0' })));
check('N01-NOT-STAT-LTE-5-OK', 'R3-N01', true, runRelease((c) => addSecondPos(c, { type: 'NOT', child: { type: 'STAT', key: 'attempts', cmp: 'LTE', value: '5' } })));
check('N01-NOT-STAT-EQ-0-OK', 'R3-N01', true, runRelease((c) => addSecondPos(c, { type: 'NOT', child: { type: 'STAT', key: 'attempts', cmp: 'EQ', value: '0' } })));
check('N01-INITIAL-NOT-STAT-LTE-0-REJECTED', 'R3-N01', false, runRelease((c) => {
  c.populations['population.pond.carp'].eligibility = { type: 'NOT', child: { type: 'STAT', key: 'attempts', cmp: 'LTE', value: '0' } };
}), 'CFG02_NO_CATCHABLE_FISH', '/config/initial/positionId');
check('N01-INITIAL-STAT-LTE-0-OK', 'R3-N01', true, runRelease((c) => {
  c.populations['population.pond.carp'].eligibility = { type: 'STAT', key: 'attempts', cmp: 'LTE', value: '0' };
}));

// --- R3-N02 targeted boundaries ---
// Required line for (3,4) is 5m -> basic = (1000 + 1000*5/1)/1 = 6000ms. Cap is 60000ms -> extra cap is 54000ms.
check('N02-EXACT-BOUNDARY-60000-OK', 'R3-N02', true, runRelease((c) => {
  c.timing.fight.maxWorkMs = 500000;
  c.species['species.carp'].combat.fightBaseMs = { points: [{ x: 1, y: 54000 }] };
}));
check('N02-OVER-BY-1MS-60001-FAIL', 'R3-N02', false, runRelease((c) => {
  c.timing.fight.maxWorkMs = 500000;
  c.species['species.carp'].combat.fightBaseMs = { points: [{ x: 1, y: 54001 }] };
}), 'CFG04_STAGE_WORK', '/config/timing/fight');
check('N02-INTERIOR-PEAK-FAIL', 'R3-N02', false, runRelease((c) => {
  c.timing.fight.maxWorkMs = 500000;
  c.species['species.carp'].combat.fightBaseMs = { points: [{ x: 50, y: 1000 }, { x: 120, y: 54001 }, { x: 199, y: 1000 }] };
}), 'CFG04_STAGE_WORK', '/config/timing/fight');
check('N02-INTERIOR-PEAK-OK', 'R3-N02', true, runRelease((c) => {
  c.timing.fight.maxWorkMs = 500000;
  c.species['species.carp'].combat.fightBaseMs = { points: [{ x: 50, y: 1000 }, { x: 120, y: 54000 }, { x: 199, y: 1000 }] };
}));
check('N02-CLAMPED-BY-MAXWORK-OK', 'R3-N02', true, runRelease((c) => {
  c.timing.fight.maxWorkMs = 60000;
  c.species['species.carp'].combat.fightBaseMs = { points: [{ x: 1, y: 500000 }] };
}));
check('N02-ZERO-EXTRA-OK', 'R3-N02', true, runRelease((c) => {
  c.species['species.carp'].combat.fightBaseMs = { points: [{ x: 1, y: 0 }] };
}));

// --- R3-N03 targeted boundaries (full release + schema cross-check export) ---
check('N03-ALL-FIVE-EVENTS-VALID', 'R3-N03', true, runRelease((c) => {
  c.events['event.rep'] = { id: 'event.rep', category: 'REPLACEMENT', trigger: 'BEFORE_DRAW', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1', recoveryMs: 2500 };
  c.events['event.extra'] = { id: 'event.extra', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1' };
  c.events['event.disc'] = { id: 'event.disc', category: 'DISCOVERY', trigger: 'AFTER_SETTLEMENT', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1' };
  c.events['event.enc'] = { id: 'event.enc', category: 'ENCOUNTER', eligibility: ALL(), presentationKey: 'pres.1' };
}));
check('N03-DISCOVERY-WRONG-TRIGGER-ONEOF', 'R3-N03', false, runRelease((c) => {
  c.events['event.disc'] = { id: 'event.disc', category: 'DISCOVERY', trigger: 'BEFORE_DRAW', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1' };
}), 'SCHEMA_ONEOF', '/config/events/event.disc');
check('N03-UNKNOWN-CATEGORY-TAG', 'R3-N03', false, runRelease((c) => {
  c.events['event.bad'] = { id: 'event.bad', category: 'NOPE', trigger: 'AFTER_SETTLEMENT', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1' };
}), 'SCHEMA_UNION_TAG', '/config/events/event.bad/category');
check('N03-DISCOVERY-CROSS-FIELD-UNKNOWN', 'R3-N03', false, runRelease((c) => {
  c.events['event.disc'] = { id: 'event.disc', category: 'DISCOVERY', trigger: 'AFTER_SETTLEMENT', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1', recoveryMs: 1000 };
}), 'SCHEMA_UNKNOWN_FIELD', '/config/events/event.disc/recoveryMs');

// --- R3-N04 targeted boundaries ---
for (const key of ['speciesBounds', 'gradeBounds', 'colorBounds']) {
  check(`N04-${key}-ZERO-ZERO-FAIL`, 'R3-N04', false, runRelease((c) => { c.probability[key] = { min: 0, max: 0 }; }), 'CFG03_BOUNDS', `/config/probability/${key}`);
  check(`N04-${key}-ZERO-POS-OK`, 'R3-N04', true, runRelease((c) => { c.probability[key] = { min: 0, max: 2 }; }));
  check(`N04-${key}-EQUAL-POS-OK`, 'R3-N04', true, runRelease((c) => { c.probability[key] = { min: 1.5, max: 1.5 }; }));
}
check('N04-EXPLICIT-ZERO-POP-BAND-EVENT-OK', 'R3-N04', true, runRelease((c) => {
  c.populations['population.pond.zero'] = { ...clone(c.populations['population.pond.carp']), id: 'population.pond.zero', baseWeight: 0 };
  c.species['species.carp'].bands[0].baseWeight = 0;
  c.events['event.env'].chance = 0;
}));

// --- Export focused R4 Schema cases for Python Draft202012Validator cross-check ---
const base = makeBaseConfig();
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
const addSchema = (name, mutator) => {
  const c = clone(base);
  if (mutator) mutator(c);
  const actual = validateGameConfigShape(c, '/config').map((i) => [i.code, i.path]);
  schemaCases.push({ name, value: c, actual });
};
addSchema('all-five-events', (c) => {
  c.events['event.rep'] = { id: 'event.rep', category: 'REPLACEMENT', trigger: 'BEFORE_DRAW', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1', recoveryMs: 2500 };
  c.events['event.extra'] = { id: 'event.extra', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1' };
  c.events['event.disc'] = { id: 'event.disc', category: 'DISCOVERY', trigger: 'AFTER_SETTLEMENT', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1' };
  c.events['event.enc'] = { id: 'event.enc', category: 'ENCOUNTER', eligibility: ALL(), presentationKey: 'pres.1' };
});
addSchema('discovery-null-proto', (c) => {
  c.events['event.disc'] = nullProto({ id: 'event.disc', category: 'DISCOVERY', trigger: 'AFTER_SETTLEMENT', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1' });
});
addSchema('discovery-wrong-trigger', (c) => {
  c.events['event.disc'] = { id: 'event.disc', category: 'DISCOVERY', trigger: 'BEFORE_DRAW', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1' };
});
addSchema('discovery-missing-trigger', (c) => {
  c.events['event.disc'] = { id: 'event.disc', category: 'DISCOVERY', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1' };
});
addSchema('extra-missing-category', (c) => {
  c.events['event.bad'] = { id: 'event.bad', trigger: 'AFTER_SETTLEMENT', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1' };
});
addSchema('event-unknown-category', (c) => {
  c.events['event.bad'] = { id: 'event.bad', category: 'NOPE', trigger: 'AFTER_SETTLEMENT', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1' };
});
addSchema('event-inherited-category-toString', (c) => {
  c.events['event.bad'] = { id: 'event.bad', category: 'toString', trigger: 'AFTER_SETTLEMENT', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1' };
});
addSchema('discovery-cross-recoveryMs', (c) => {
  c.events['event.disc'] = { id: 'event.disc', category: 'DISCOVERY', trigger: 'AFTER_SETTLEMENT', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1', recoveryMs: 100 };
});
addSchema('extra-cross-regionId', (c) => {
  c.events['event.extra'] = { id: 'event.extra', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1', regionId: 'region.pond' };
});
addSchema('encounter-cross-trigger', (c) => {
  c.events['event.enc'] = { id: 'event.enc', category: 'ENCOUNTER', trigger: 'AFTER_SETTLEMENT', eligibility: ALL(), presentationKey: 'pres.1' };
});
addSchema('discovery-inherited-extra-prop', (c) => {
  c.events['event.disc'] = { id: 'event.disc', category: 'DISCOVERY', trigger: 'AFTER_SETTLEMENT', eligibility: ALL(), chance: 0.1, rewardId: 'reward.1', toLocaleString: 'x' };
});
addSchema('condition-depth-32', (c) => {
  let n = ALL();
  for (let i = 1; i < 32; i += 1) n = { type: 'NOT', child: n };
  c.rods['rod.basic'].useCondition = n;
});

writeFileSync(join(__dirname, 'r4-targeted-results.json'), JSON.stringify({ total: checks.length, passed: checks.filter((x) => x.pass).length, checks }, null, 2) + '\n');
writeFileSync(join(__dirname, 'r4-targeted-schema.json'), JSON.stringify({ schema: GAME_CONFIG_SCHEMA, cases: schemaCases }, null, 2) + '\n');
console.log(`R4 targeted boundaries PASS: ${checks.length}/${checks.length}; exported ${schemaCases.length} targeted schema cases`);
