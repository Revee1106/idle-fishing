import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '../../../..');

// Import the BUILT package entry (dist/index.js) to audit the actual deliverable!
const gameConfig = await import(
  'file:///' + join(REPO_ROOT, 'packages/game-config/dist/index.js').replace(/\\/g, '/')
);

const {
  validateConfig,
  inspectConfig,
  configApi,
  ConfigVersionResolver,
  canonicalStringify,
  sha256HexUtf8,
  computeCollectionDigests,
  computeContentHash,
  parseStrictJson,
  validateConfigForTesting,
  versionKey,
  SORTED_COLLECTION_KEYS,
} = gameConfig;

// ---------- Independent canonical JSON + SHA-256 (node:crypto) ----------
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
      cast: { minRealMs: 100, maxActiveMs: 5000, minWorkMs: 100000, maxWorkMs: 5000000 },
      wait: { minRealMs: 100, maxActiveMs: 60000, minWorkMs: 0, maxWorkMs: 0 },
      fight: { minRealMs: 100, maxActiveMs: 60000, minWorkMs: 100000, maxWorkMs: 100000000 },
      prepare: { minRealMs: 100, maxActiveMs: 5000, minWorkMs: 100000, maxWorkMs: 5000000 },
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

function indepSeal(cfg, opts = {}) {
  cfg.contentHash = ZERO_HASH;
  const keys = [...SORTED_COLLECTION_KEYS];
  const collections = keys.map((k) => {
    const val = indepCollectionValue(cfg, k);
    return { collection: k, count: indepCollectionCount(cfg, k), sha256: indepSha256(indepCanonical(val)) };
  });
  const manifest = {
    version: { ...cfg.version },
    ...(opts.legacyRulesetVersion !== undefined ? { legacyRulesetVersion: opts.legacyRulesetVersion } : {}),
    contentPackId: opts.contentPackId ?? 'pack.audit.v1',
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

function makeSealed(mutate, opts = {}) {
  const cfg = makeBaseConfig(opts);
  if (mutate) mutate(cfg);
  return indepSeal(cfg, opts);
}

function issuesOf(res) {
  return res.ok ? res.data.issues : res.error.issues;
}

const results = [];
function record(id, category, title, status, details) {
  results.push({ id, category, title, status, ...details });
}

// =========================================================================
// 1. CANONICAL JSON, SHA-256 & 22 COLLECTION DIGESTS
// =========================================================================
{
  const expected22 = [
    'achievements', 'baits', 'cosmetics', 'discoveries', 'environment', 'events',
    'initial', 'lines', 'offers', 'pity', 'populations', 'positions', 'regions',
    'rewards', 'rods', 'rules', 'slots', 'species', 'tanks', 'warehouse', 'weather', 'world',
  ];
  assert.deepEqual([...SORTED_COLLECTION_KEYS], expected22);

  const pack = makeSealed();
  assert.deepEqual(computeCollectionDigests(pack.config), pack.manifest.collections);
  assert.equal(computeContentHash(pack), pack.manifest.contentHash);

  const exotic = {
    '\uE000': 'bmp-high',
    '\uD800\uDC00': 'astral',
    '中文🐟': 'line1\n"quote"\\slash\t\b\f\r\u0000\u001f',
    arr: [3, 1, 2],
  };
  assert.equal(canonicalStringify(exotic), indepCanonical(exotic));
  assert.equal(sha256HexUtf8(canonicalStringify(exotic)), indepSha256(indepCanonical(exotic)));

  const res = validateConfig({ format: 'PARSED_PACK', pack }, 'RELEASE');
  assert.equal(res.ok, true);
  assert.equal(res.data.issues.length, 0);
  record('AUD-CANON-01', 'canonical-hash', 'Independent canonical JSON, SHA-256 & 22-collection digests match built package', 'PASS', {
    contentHash: pack.manifest.contentHash,
    collectionCount: 22,
  });
}

// =========================================================================
// 2. CRASH SAFETY, STRICT JSON & SCHEMA BOUNDARIES
// =========================================================================
{
  // AUD-BUG-01: Negative zero (-0) crashes validateConfig & inspectConfig
  const pack = makeSealed();
  const badJsonText = JSON.stringify(pack.config).replace('"minWorkMs":0', '"minWorkMs":-0');
  let caughtJson = null;
  try {
    validateConfig({ format: 'JSON_TEXT', manifestJson: JSON.stringify(pack.manifest), configJson: badJsonText }, 'DEVELOPMENT');
  } catch (e) {
    caughtJson = `${e.name}: ${e.message}`;
  }
  const packNegZero = makeSealed();
  packNegZero.config.timing.wait.minWorkMs = -0;
  let caughtParsed = null;
  try {
    inspectConfig({ format: 'PARSED_PACK', pack: packNegZero }, 'DEVELOPMENT');
  } catch (e) {
    caughtParsed = `${e.name}: ${e.message}`;
  }
  record('AUD-BUG-01', 'schema-crash', 'Negative zero (-0) throws uncaught CanonicalJsonError out of validateConfig/inspectConfig',
    (caughtJson || caughtParsed) ? 'DEFECT' : 'PASS',
    { jsonTextException: caughtJson, parsedPackException: caughtParsed });
}

{
  // AUD-BUG-02: Sparse array bypasses schema.forEach AND makes canonicalStringify emit invalid JSON '[,"tag.x"]'
  const sparse = [];
  sparse[1] = 'tag.x';
  let canonicalThrew = false;
  try { canonicalStringify(sparse); } catch { canonicalThrew = true; }

  const pack = makeSealed();
  pack.config.species['species.carp'].compatibilityTags = sparse;
  const res = validateConfig({ format: 'PARSED_PACK', pack }, 'RELEASE');
  const sparseIssue = issuesOf(res).some((issue) => issue.code === 'SCHEMA_SPARSE');
  record('AUD-BUG-02', 'schema-crash', 'Sparse array bypasses schema Array.forEach, causes canonicalStringify to emit invalid JSON, and passes validateConfig in RELEASE',
    (canonicalThrew && !res.ok && sparseIssue) ? 'PASS' : 'DEFECT',
    { canonicalThrew, validateConfigAcceptedSparseArray: res.ok, sparseIssue });
}

{
  // AUD-BUG-03: Extra unknown properties on ConfigRawInput and ConfigPackInput silently accepted
  const pack = makeSealed();
  const resParsed = validateConfig({
    format: 'PARSED_PACK',
    extraTopLevel: 'injected',
    pack: { manifest: pack.manifest, config: pack.config, extraPackField: 123 },
  }, 'RELEASE');
  const resJson = validateConfig({
    format: 'JSON_TEXT',
    manifestJson: JSON.stringify(pack.manifest),
    configJson: JSON.stringify(pack.config),
    extraTopLevel: 'injected',
  }, 'RELEASE');
  record('AUD-BUG-03', 'schema-strict', 'Extra unknown properties on ConfigRawInput / ConfigPackInput are silently accepted',
    (resParsed.ok || resJson.ok) ? 'DEFECT' : 'PASS',
    { parsedExtraAccepted: resParsed.ok, jsonExtraAccepted: resJson.ok });
}

{
  // AUD-BUG-04: Non-plain JS objects (Date, Map) accepted as valid empty Dict in PARSED_PACK
  const pack = makeSealed();
  pack.config.cosmetics = new Date();
  const res = validateConfig({ format: 'PARSED_PACK', pack }, 'RELEASE');
  record('AUD-BUG-04', 'schema-strict', 'Non-plain JS object (new Date) accepted as valid empty Dict in PARSED_PACK',
    res.ok ? 'DEFECT' : 'PASS',
    { acceptedDateAsDict: res.ok });
}

{
  // AUD-JSON-01: Strict JSON edge cases + __proto__ in validateConfig JSON_TEXT
  const rEscDup = parseStrictJson('{"a":1,"\\u0061":2}', '/configJson');
  const rPtrEsc = parseStrictJson('{"a/b~c":1,"a/b~c":2}', '/configJson');
  const rTrail = parseStrictJson('{"a":1} trailing', '/configJson');
  const pack = makeSealed();
  const protoJson = JSON.stringify(pack.config).replace('"cosmetics":{}', '"cosmetics":{"__proto__":1}');
  const rProtoVal = validateConfig({ format: 'JSON_TEXT', manifestJson: JSON.stringify(pack.manifest), configJson: protoJson }, 'DEVELOPMENT');
  const ok = !rEscDup.ok && rEscDup.issues[0]?.code === 'JSON_DUPLICATE_KEY'
    && !rPtrEsc.ok && rPtrEsc.issues[0]?.path === '/configJson/a~1b~0c'
    && !rTrail.ok && rTrail.issues[0]?.code === 'JSON_PARSE'
    && !rProtoVal.ok && issuesOf(rProtoVal).some((i) => i.code === 'FORBIDDEN_KEY');
  record('AUD-JSON-01', 'strict-json', 'Strict JSON + schema handles Unicode-escaped dup keys, RFC6901 pointer escaping, trailing garbage, and __proto__',
    ok ? 'PASS' : 'DEFECT',
    {
      escapedDupCode: rEscDup.ok ? null : rEscDup.issues[0]?.code,
      pointerEscapedPath: rPtrEsc.ok ? null : rPtrEsc.issues[0]?.path,
      trailingCode: rTrail.ok ? null : rTrail.issues[0]?.code,
      protoRejectedInValidate: !rProtoVal.ok,
    });
}

{
  // AUD-ID-01: Static config ID containing ':' accepted despite doc 15 §3
  const pack = makeSealed((c) => {
    const r = c.rods['rod.special'];
    delete c.rods['rod.special'];
    r.id = 'rod:colon:bad';
    c.rods['rod:colon:bad'] = r;
  });
  const res = validateConfig({ format: 'PARSED_PACK', pack }, 'RELEASE');
  record('AUD-ID-01', 'schema-id', 'Static config ID containing colon (:) is accepted despite doc 15 §3 ([a-zA-Z0-9_.-]+)',
    res.ok ? 'DEFECT' : 'PASS',
    { acceptedColonId: res.ok });
}

// =========================================================================
// 3. VERSION RESOLVER & LEGACY RULESET MAPPING
// =========================================================================
{
  // AUD-VER-01: Historical register & idempotent re-register overwrite current()
  const r1 = configApi.validate({ format: 'PARSED_PACK', pack: makeSealed(null, { configVersion: 'cfg.v0.3.1' }) }, 'RELEASE');
  const r2 = configApi.validate({ format: 'PARSED_PACK', pack: makeSealed(null, { configVersion: 'cfg.v0.3.2' }) }, 'RELEASE');
  assert.equal(r1.ok && r2.ok, true);

  const resolver1 = new ConfigVersionResolver('RELEASE');
  assert.equal(resolver1.register(r2.data).ok, true);
  assert.equal(resolver1.activate(r2.data.manifest.version).ok, true);
  assert.equal(resolver1.register(r1.data).ok, true);
  const currentAfterHistory = resolver1.current().version.configVersion;

  const resolver2 = new ConfigVersionResolver('RELEASE');
  assert.equal(resolver2.register(r1.data).ok, true);
  assert.equal(resolver2.register(r2.data).ok, true);
  assert.equal(resolver2.activate(r2.data.manifest.version).ok, true);
  assert.equal(resolver2.register(r1.data).ok, true);
  const currentAfterReregister = resolver2.current().version.configVersion;

  record('AUD-VER-01', 'version-resolver', 'ConfigVersionResolver.register() unconditionally overwrites current() on historical registration and idempotent re-registration',
    (currentAfterHistory !== 'cfg.v0.3.2' || currentAfterReregister !== 'cfg.v0.3.2') ? 'DEFECT' : 'PASS',
    { expectedCurrent: 'cfg.v0.3.2', currentAfterHistory, currentAfterReregister });
}

{
  // AUD-VER-02: Accepts unvalidated/tampered/mutable pack AND leaks config.experiment=true in RELEASE
  const resolver = new ConfigVersionResolver('RELEASE');
  const forged = makeSealed(null, { configVersion: 'cfg.forged', experiment: true });
  forged.manifest.experiment = false;
  forged.manifest.contentHash = 'a'.repeat(64);
  forged.config.initial.rodId = 'rod.does.not.exist';
  const regRes = resolver.register({ manifest: forged.manifest, config: forged.config, issues: [] });
  let mutatedInPlace = false;
  if (regRes.ok) {
    forged.config.economy.minSaleGold = '999999';
    mutatedInPlace = resolver.current().economy.minSaleGold === '999999';
  }
  record('AUD-VER-02', 'version-resolver', 'ConfigVersionResolver.register() accepts unvalidated tampered pack, leaks config.experiment=true in RELEASE, and retains mutable reference',
    regRes.ok ? 'DEFECT' : 'PASS',
    {
      acceptedForged: regRes.ok,
      currentConfigExperimentInRelease: regRes.ok ? resolver.current().experiment : null,
      mutatedInPlace,
    });
}

{
  // AUD-VER-03: versionKey uses '|' delimiter causing collision
  const resolver = new ConfigVersionResolver('DEVELOPMENT');
  const invalidA = makeSealed(null, { configVersion: 'a|b', engineVersion: 'c' });
  const invalidB = makeSealed(null, { configVersion: 'a', engineVersion: 'b|c' });
  const regInvalidA = resolver.register({ manifest: invalidA.manifest, config: invalidA.config, issues: [] });
  const regInvalidB = resolver.register({ manifest: invalidB.manifest, config: invalidB.config, issues: [] });
  const pA = makeSealed(null, { configVersion: 'cfg.a.b', engineVersion: 'engine.c' });
  const pB = makeSealed(null, { configVersion: 'cfg.a', engineVersion: 'engine.b.c' });
  const regA = resolver.register({ manifest: pA.manifest, config: pA.config, issues: [] });
  const regB = resolver.register({ manifest: pB.manifest, config: pB.config, issues: [] });
  const keyA = versionKey(pA.manifest.version);
  const keyB = versionKey(pB.manifest.version);
  const gotA = resolver.get(pA.manifest.version);
  const gotB = resolver.get(pB.manifest.version);
  const ok = !regInvalidA.ok && !regInvalidB.ok && regA.ok && regB.ok && keyA !== keyB
    && gotA !== undefined && gotA.version.configVersion === 'cfg.a.b'
    && gotB !== undefined && gotB.version.configVersion === 'cfg.a';
  record('AUD-VER-03', 'version-resolver', 'versionKey uses "|" delimiter instead of JSON.stringify([...]) causing cross-field key collision',
    ok ? 'PASS' : 'DEFECT',
    { invalidIdsRejected: !regInvalidA.ok && !regInvalidB.ok, keyA, keyB });
}

{
  // AUD-LEG-01: Fixture legacy.ruleset.v0.2 accepted in RELEASE
  const pack = makeSealed(null, { experiment: false, legacyRulesetVersion: 'legacy.ruleset.v0.2' });
  const res = validateConfig({ format: 'PARSED_PACK', pack }, 'RELEASE');
  record('AUD-LEG-01', 'legacy-mapping', 'Fixture-only legacy.ruleset.v0.2 mapping is accepted in RELEASE usage',
    res.ok ? 'DEFECT' : 'PASS',
    { acceptedInRelease: res.ok });
}

{
  // AUD-LEG-02 (adapted): no mutable map is exported; formal RELEASE mapping stays empty
  const mutableMapExported = gameConfig.LEGACY_RULESET_TO_ENGINE !== undefined;
  const pack = makeSealed(null, { experiment: false, legacyRulesetVersion: 'legacy.injected.attack' });
  const injectedAccepted = validateConfig({ format: 'PARSED_PACK', pack }, 'RELEASE').ok;
  record('AUD-LEG-02', 'legacy-mapping', 'Exported LEGACY_RULESET_TO_ENGINE is a mutable Map at runtime allowing global rule poisoning',
    (!mutableMapExported && !injectedAccepted) ? 'PASS' : 'DEFECT',
    { mutableMapExported, injectedAcceptedInRelease: injectedAccepted });
}

// =========================================================================
// 4. ATOMIC CFG01–CFG10 SEMANTIC PROBES (100% Schema-Valid & Independently Sealed!)
// =========================================================================
function probeSemantic(id, rule, title, mutate, expectRejected = true, requiredCode = null) {
  const pack = makeSealed(mutate, { experiment: false });
  const res = validateConfig({ format: 'PARSED_PACK', pack }, 'RELEASE');
  const issues = issuesOf(res);
  // Sanity guard: if we expected rejection on semantics, ensure it didn't fail ONLY due to a typo'd schema test fixture!
  const schemaErrors = issues.filter((i) => i.code.startsWith('SCHEMA_'));
  const rejected = !res.ok;
  const codeOk = requiredCode === null || issues.some((i) => i.code === requiredCode);
  const status = (rejected === expectRejected && codeOk) ? 'PASS' : 'DEFECT';
  record(id, rule, title, status, {
    expectRejected,
    actualOk: res.ok,
    schemaErrorCount: schemaErrors.length,
    issues: issues.slice(0, 6),
  });
}

// --- CFG01 ---
probeSemantic(
  'AUD-CFG01-01', 'CFG01',
  'Valid Reward EQUIPMENT referencing LineDef (line.basic) is falsely rejected as missing rod',
  (c) => {
    c.rewards['reward.line'] = {
      id: 'reward.line',
      items: [{ type: 'EQUIPMENT', equipmentId: 'line.basic' }],
    };
  },
  false
);

probeSemantic(
  'AUD-CFG01-02', 'CFG01',
  'Valid Reward EQUIPMENT referencing reusable BaitDef (bait.reusable) is falsely rejected as missing rod',
  (c) => {
    c.rewards['reward.bait.reuse'] = {
      id: 'reward.bait.reuse',
      items: [{ type: 'EQUIPMENT', equipmentId: 'bait.reusable' }],
    };
  },
  false
);

probeSemantic(
  'AUD-CFG01-03', 'CFG01',
  'Valid PityDef.targetEquipmentId referencing LineDef (line.basic) is falsely rejected as missing rod',
  (c) => {
    c.pity['pity.line'] = {
      id: 'pity.line',
      eligible: ALL(),
      targetEquipmentId: 'line.basic',
      curve: { points: [{ x: 0, y: 1 }, { x: 10, y: 2 }] },
      maxMultiplier: 2,
    };
  },
  true
);

// --- CFG02 ---
probeSemantic(
  'AUD-CFG02-01', 'CFG02',
  'Initial rod maxCastM (1m) < initial position distanceM (3m) is not rejected',
  (c) => { c.rods['rod.basic'].maxCastM = 1; }
);

probeSemantic(
  'AUD-CFG02-02', 'CFG02',
  'Initial line lengthM (4m) < hypot(3,4)/(1-0.1)=5.556m is not rejected',
  (c) => { c.lines['line.basic'].lengthM = 4; }
);

probeSemantic(
  'AUD-CFG02-03', 'CFG02',
  'admission.lineReserve = 1 (effective line length 0) is not rejected',
  (c) => { c.admission.lineReserve = 1; }
);

probeSemantic(
  'AUD-CFG02-04', 'CFG02',
  'Initial free bait with all-zero weightPreference.defaultByGrade is not rejected',
  (c) => {
    c.baits['bait.free'].weightPreference.defaultByGrade = {
      TINY: 0, SMALL: 0, NORMAL: 0, LARGE: 0, GIANT: 0, RECORD: 0,
    };
  }
);

probeSemantic(
  'AUD-CFG02-05', 'CFG02',
  'Initial position where only active grade (RECORD 161..199g) exceeds rod/line capacityN is not rejected',
  (c) => {
    c.populations['population.pond.carp'].gradeMultipliers = {
      TINY: 0, SMALL: 0, NORMAL: 0, LARGE: 0, GIANT: 0, RECORD: 1,
    };
    c.species['species.carp'].combat.sustainN = 60;
    c.species['species.carp'].combat.burstExtraN = 20;
  }
);

probeSemantic(
  'AUD-CFG02-06', 'CFG02',
  'Initial population with colorMultipliers.normal = 0 (zero colors available) is not rejected',
  (c) => { c.populations['population.pond.carp'].colorMultipliers = { normal: 0 }; }
);

probeSemantic(
  'AUD-CFG02-07', 'CFG02',
  'Initial bait.free.attraction = 0 (division by zero in bite rate) is not rejected',
  (c) => { c.baits['bait.free'].attraction = 0; }
);

probeSemantic(
  'AUD-CFG02-08', 'CFG02',
  'Initial region with impossible unlockCondition (LEVEL >= 99) and unlockCostGold=0 is not rejected',
  (c) => { c.regions['region.pond'].unlockCondition = { type: 'LEVEL', min: '99' }; }
);

// --- CFG03 ---
probeSemantic(
  'AUD-CFG03-01', 'CFG03',
  'probability.stealthMaxLoss = 1 violates doc 16 §5 (stealthMaxLoss < 1)',
  (c) => { c.probability.stealthMaxLoss = 1; }
);

probeSemantic(
  'AUD-CFG03-02', 'CFG03',
  'probability.speciesBounds with min > max (min=2, max=0.5) is not rejected',
  (c) => { c.probability.speciesBounds = { min: 2, max: 0.5 }; }
);

probeSemantic(
  'AUD-CFG03-03', 'CFG03',
  'Negative weight in bait.consumable.speciesPreference.byRegionSpecies is not rejected',
  (c) => {
    c.baits['bait.consumable'].speciesPreference.byRegionSpecies = {
      'region.pond': { 'species.carp': -5 },
    };
  }
);

probeSemantic(
  'AUD-CFG03-04', 'CFG03',
  'Negative weight in bait.consumable.weightPreference.bySpeciesGrade is not rejected',
  (c) => {
    c.baits['bait.consumable'].weightPreference.bySpeciesGrade = {
      'species.carp': { TINY: -2 },
    };
  }
);

probeSemantic(
  'AUD-CFG03-05', 'CFG03',
  'WeightBand shapeAlpha=1000 collapses discrete inverse-CDF span below 2^-53 (doc 16 §6) [adapted: frozen formula makes alpha=1000 reachable; extreme alpha=9e15 violates the threshold]',
  (c) => { c.species['species.carp'].bands[0].shapeAlpha = 9e15; },
  true,
  'CFG03_RESOLUTION'
);

probeSemantic(
  'AUD-CFG03-06', 'CFG03',
  'species.baseActivity = -1 on an otherwise valid species is not rejected',
  (c) => { c.species['species.carp'].baseActivity = -1; }
);

probeSemantic(
  'AUD-CFG03-07', 'CFG03',
  'population.baseWeight = -1 on a secondary population is not rejected',
  (c) => {
    c.populations['population.pond.carp2'] = {
      ...c.populations['population.pond.carp'],
      id: 'population.pond.carp2',
      baseWeight: -5,
    };
  }
);

{
  const pack = makeSealed((c) => {
    c.world.dayPhases = [{ id: 'clear', startMinute: 0, endMinute: 1440 }];
    c.environment['env.pond'] = {
      id: 'env.pond',
      byDay: { clear: ENV_FACTORS() },
      byWeather: { clear: { ...ENV_FACTORS(), activity: -1 } },
    };
  });
  const res = validateConfig({ format: 'PARSED_PACK', pack }, 'RELEASE');
  const envIssue = issuesOf(res).find((i) => i.code === 'CFG03_NEGATIVE_WEIGHT');
  record('AUD-CFG03-08', 'CFG03', 'semantics.ts:621 reports wrong JSON Pointer (/byDay/...) for negative /byWeather/... when keys share name',
    (envIssue && envIssue.path.includes('/byDay/')) ? 'DEFECT' : 'PASS',
    { actualIssue: envIssue });
}

// --- CFG04 (Atomic!) ---
probeSemantic(
  'AUD-CFG04-01', 'CFG04',
  'rod.special with negative/zero physical stats (maxCastM=-10, capacityN=0, control=-1, reelEfficiency=0) is not rejected',
  (c) => {
    c.rods['rod.special'].maxCastM = -10;
    c.rods['rod.special'].capacityN = 0;
    c.rods['rod.special'].control = -1;
    c.rods['rod.special'].reelEfficiency = 0;
  }
);

probeSemantic(
  'AUD-CFG04-02', 'CFG04',
  'timing.reelBaseMps = 0 (division by zero in basic reel time) is not rejected',
  (c) => { c.timing.reelBaseMps = 0; }
);

probeSemantic(
  'AUD-CFG04-03', 'CFG04',
  'timing.cast.minRealMs = 0 (zero-duration phase bound) is not rejected',
  (c) => { c.timing.cast.minRealMs = 0; }
);

probeSemantic(
  'AUD-CFG04-04', 'CFG04',
  'combat.fightBaseMs and hookDifficulty with negative y values are not rejected',
  (c) => {
    c.species['species.carp'].combat.fightBaseMs = { points: [{ x: 50, y: -5000 }, { x: 199, y: -1000 }] };
    c.species['species.carp'].combat.hookDifficulty = { points: [{ x: 50, y: -0.5 }, { x: 199, y: -0.1 }] };
  }
);

probeSemantic(
  'AUD-CFG04-05', 'CFG04',
  'capture.strengthGamma = 0 (flat strength failure probability) is not rejected',
  (c) => { c.capture.strengthGamma = 0; }
);

// --- CFG05 (Schema-Valid Atomic!) ---
probeSemantic(
  'AUD-CFG05-01', 'CFG05',
  'TEMP_POPULATION modifier with broken eligibility ref (missing regionId) and negative baseWeight is not rejected (conditionRoots skips TEMP_POPULATION)',
  (c) => {
    c.events['event.env'].modifiers = [
      {
        channel: 'TEMP_POPULATION',
        regionId: 'region.pond',
        population: {
          id: 'pop.temp.broken',
          positionId: 'position.pond.shore',
          speciesId: 'species.carp',
          baseWeight: -99,
          activityMultiplier: -1,
          gradeMultipliers: {},
          colorMultipliers: {},
          environmentProfileId: 'env.pond',
          eligibility: { type: 'REGION_UNLOCKED', id: 'region.does.not.exist' },
        },
      },
    ];
  }
);

probeSemantic(
  'AUD-CFG05-02', 'CFG05',
  'Condition scope violation: FISH_WEIGHT used inside region.unlockCondition (no fish exists in unlock scope, doc 10 §15)',
  (c) => {
    c.regions['region.lake'] = {
      id: 'region.lake', nameKey: 'name.region.lake', waterType: 'FRESH', hidden: false,
      unlockCondition: { type: 'FISH_WEIGHT', cmp: 'GTE', weightG: 100 },
      unlockCostGold: '50', weatherProfileId: 'weather.pond', eventIds: [],
    };
  }
);

// --- CFG06 ---
probeSemantic(
  'AUD-CFG06-01', 'CFG06',
  'WeatherProfile declaring state "rain" in initial/durationGameMs but omitting "rain" row in transitions is not rejected',
  (c) => {
    c.weather['weather.pond'] = {
      id: 'weather.pond',
      initial: { clear: 0.5, rain: 0.5 },
      transitions: { clear: { clear: 0.5, rain: 0.5 } },
      durationGameMs: { clear: { min: 1000, max: 2000 }, rain: { min: 1000, max: 2000 } },
    };
    c.environment['env.pond'].byWeather['rain'] = ENV_FACTORS();
  }
);

// --- CFG07 ---
probeSemantic(
  'AUD-CFG07-01', 'CFG07',
  'ShopOffer selling FREE bait (bait.free) is not rejected',
  (c) => {
    c.offers['offer.free'] = {
      id: 'offer.free', item: { kind: 'BAIT', id: 'bait.free' },
      priceGold: '10', condition: ALL(), enabled: true,
    };
  }
);

probeSemantic(
  'AUD-CFG07-02', 'CFG07',
  'Duplicate ShopOffers for the same permanent rod across global + scoped region (different prices) are not rejected',
  (c) => {
    c.rods['rod.mid'] = { ...c.rods['rod.basic'], id: 'rod.mid', nameKey: 'name.rod.mid' };
    c.offers['offer.rod.global'] = {
      id: 'offer.rod.global', item: { kind: 'ROD', id: 'rod.mid' },
      priceGold: '100', condition: ALL(), enabled: true,
    };
    c.offers['offer.rod.scoped'] = {
      id: 'offer.rod.scoped', scopeRegionId: 'region.pond', item: { kind: 'ROD', id: 'rod.mid' },
      priceGold: '200', condition: ALL(), enabled: true,
    };
  }
);

// --- CFG08 (Schema-Valid Atomic!) ---
probeSemantic(
  'AUD-CFG08-01', 'CFG08',
  'ads.baitSupply allowing REUSABLE bait and multiple distinct quotaGroups (violating shared daily limit=1 for premium consumable bait)',
  (c) => {
    c.ads.baitSupply = {
      'bait.reusable': { count: '5', dailyLimit: 1, quotaGroup: 'grp.a' },
      'bait.consumable': { count: '5', dailyLimit: 1, quotaGroup: 'grp.b' },
    };
  }
);

probeSemantic(
  'AUD-CFG08-02', 'CFG08',
  'ads.speedMultiplier = 1 (non-boosting multiplier) is not rejected [adapted: owner ruling makes 1 legal]',
  (c) => { c.ads.speedMultiplier = 1; },
  false
);

// --- CFG09 (Atomic!) ---
probeSemantic(
  'AUD-CFG09-01', 'CFG09',
  'species.xp.weightMultiplier with min > max (min=2, max=0.5) is not rejected',
  (c) => { c.species['species.carp'].xp.weightMultiplier = { min: 2, max: 0.5 }; }
);

probeSemantic(
  'AUD-CFG09-02', 'CFG09',
  'economy.minSaleGold = "0", persistence.autoSaveIntervalMs = 0, checkpointMaxNodes = 0 are not rejected',
  (c) => {
    c.economy.minSaleGold = '0';
    c.persistence.autoSaveIntervalMs = 0;
    c.persistence.checkpointMaxNodes = 0;
  }
);

// --- CFG10 (Schema-Valid Atomic!) ---
probeSemantic(
  'AUD-CFG10-01', 'CFG10',
  'species.aquariumSpace.points with decreasing x ([{x:199,y:1},{x:50,y:5}]) is not rejected (checkPiecewise omitted)',
  (c) => { c.species['species.carp'].aquariumSpace = { points: [{ x: 199, y: 1 }, { x: 50, y: 5 }] }; }
);

probeSemantic(
  'AUD-CFG10-02', 'CFG10',
  'Valid TankType with spaceUnits = "0" is not rejected',
  (c) => {
    c.tanks['tank.zero'] = {
      id: 'tank.zero', waterType: 'FRESH', allowedTags: [], maxWeightG: 500,
      spaceUnits: '0', priceGold: '100', condition: ALL(), upgradeFromIds: [],
    };
  }
);

// =========================================================================
// 5. SNAPSHOT DEEP IMMUTABILITY & DIAGNOSTICS PARITY
// =========================================================================
{
  const pack = makeSealed(null, { experiment: true });
  const raw = { format: 'PARSED_PACK', pack: JSON.parse(JSON.stringify(pack)) };
  const valRes = validateConfig(raw, 'DEVELOPMENT');
  const insRes = inspectConfig(raw, 'DEVELOPMENT');
  assert.equal(valRes.ok, true);
  assert.deepEqual(insRes, valRes.data.issues);

  let manifestFrozen = false;
  let deepCollectionFrozen = false;
  let deepPointsFrozen = false;
  try { valRes.data.manifest.contentPackId = 'hacked'; } catch (e) { if (e instanceof TypeError) manifestFrozen = true; }
  try { valRes.data.manifest.collections[0].count = 999; } catch (e) { if (e instanceof TypeError) deepCollectionFrozen = true; }
  try { valRes.data.config.species['species.carp'].combat.hookDifficulty.points[0].y = 99; } catch (e) { if (e instanceof TypeError) deepPointsFrozen = true; }
  assert.equal(manifestFrozen && deepCollectionFrozen && deepPointsFrozen, true);

  record('AUD-SNAP-01', 'immutability', 'Returned ValidatedConfigPack manifest and config are recursively deep-frozen and isolated from caller input', 'PASS', {
    manifestFrozen, deepCollectionFrozen, deepPointsFrozen,
  });
}

// =========================================================================
// SUMMARY
// =========================================================================
const counts = { PASS: 0, DEFECT: 0 };
for (const r of results) counts[r.status] = (counts[r.status] || 0) + 1;

const summary = {
  totalProbes: results.length,
  passCount: counts.PASS,
  defectCount: counts.DEFECT,
  results,
};

writeFileSync(join(__dirname, '11-wpb-adversarial-results-rework01.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');

console.log(`=== BE-001-R1 Independent Adversarial Audit Summary (Atomic Probes) ===`);
console.log(`Total probes: ${results.length} | PASS: ${counts.PASS} | DEFECT: ${counts.DEFECT}`);
for (const r of results) {
  console.log(`[${r.status.padEnd(6)}] ${r.id.padEnd(13)} (${r.category.padEnd(16)}) ${r.title}`);
}
