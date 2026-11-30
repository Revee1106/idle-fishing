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

const NUMERIC=[{"name": "linear", "n": 11, "alpha": 1, "first": "0.09090909090909090909090909090909090909090909090909090909090909090909090909090909090909090909090909091", "last": "0.0909090909090909090909090909090909090909090909090909090909090909090909090909090909090909090909090909", "ok": true}, {"name": "single", "n": 1, "alpha": 9000000000000000.0, "first": "1.000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000", "last": "1", "ok": true}, {"name": "half", "n": 11, "alpha": 0.5, "first": "0.008264462809917355371900826446280991735537190082644628099173553719008264462809917355371900826446280992", "last": "0.1735537190082644628099173553719008264462809917355371900826446280991735537190082644628099173553719008", "ok": true}, {"name": "double", "n": 11, "alpha": 2, "first": "0.3015113445777636226468120669700624258115535041444866906416983769196804220553676224280766726480264228", "last": "0.0465374107544076845532240784727840013861164930168145592038583967454491586353630078005588282425505293", "ok": true}, {"name": "1000", "n": 11, "alpha": 1000, "first": "0.9976049773815044805848452140014203778242819472217687355029560600936872772916829217737798789207290363", "last": "0.0000953056379334343501462241514717445520322106802196196199279405458301175829036385649919961054333614", "ok": true}, {"name": "small", "n": 11, "alpha": 0.01, "first": "7.256571590148236351511493875814416162608736842324120230694948504976670806248092967650562268161022920E-105", "last": "0.9999274342840985179843081879234892351443856469393328399285758236015158032338322193053057039705443505", "ok": false}, {"name": "large", "n": 11, "alpha": 9000000000000000.0, "first": "0.9999999999999997335671919112921972641157710209818049805778867971755833639030006443058963482459119313", "last": "1.05900199782583177265870854612409708346978662466411262693198643982335922484264412683E-17", "ok": false}, {"name": "tail-below", "n": 11, "alpha": 858477780502745, "first": "0.9999999999999972068056654953810109474545207167271767027581157241914506487152295359564457549792105358", "last": "1.110223024625156253917916200427659853336522667384772949847381452061845498763514593387E-16", "ok": false}, {"name": "tail-above", "n": 11, "alpha": 858477780502743, "first": "0.9999999999999972068056654953745036285746567310098631563569958457944429044752756564550762515559266576", "last": "1.110223024625158840410076719680186482954574140589985382558837979259390836154998858389E-16", "ok": true}, {"name": "tail-075", "n": 11, "alpha": 1073097225628430, "first": "0.9999999999999977654445323963015816756444462838667234899416044140687298842354200289690285681028756388", "last": "8.88178419700126047591958483304599270612894418410822674883431804513720617028847973192E-17", "ok": false}, {"name": "safe-n", "n": 9007199254740736, "alpha": 1, "first": "1.110223024625188094859840509459867798810519726310951981523837473332080316978173530069312226189881281E-16", "last": "1.110223024625188094859840509459867798810519726310951981523837473332080316978173530069E-16", "ok": true}];
const out=[];
function check(name,c,expected,opts={}) {
  const pack=makeSealed(c,opts);
  assert.deepEqual(computeCollectionDigests(pack.config),pack.manifest.collections);
  assert.equal(computeContentHash(pack),pack.manifest.contentHash);
  const r=validateConfig({format:'PARSED_PACK',pack},'RELEASE');
  out.push({name,expected,actual:r.ok,issues:issuesOf(r).map(i=>[i.code,i.path])});
}
check('discovery-initial',c=>{c.rods[c.initial.rodId].useCondition={type:'POSITION_DISCOVERED',id:c.initial.positionId}},false);
check('never-eligible',c=>{Object.values(c.populations)[0].eligibility={type:'NOT',child:ALL()}},false);
check('negative-bounds',c=>{c.probability.activityBounds={min:-2,max:-1}},false);
check('cast-work',c=>{c.timing.cast.minWorkMs=5001;c.timing.cast.maxWorkMs=5001;c.timing.cast.maxActiveMs=5000},false);
check('temp-region',c=>{c.events['event.env'].modifiers=[{channel:'TEMP_POPULATION',regionId:'region.absent',population:{...Object.values(c.populations)[0],id:'pop.temp'}}]},false);
for(const count of [1024,1025])check('nodes-'+count,c=>{c.offers['offer.bait'].condition={type:'ALL',children:Array.from({length:count-1},ALL)}},count===1024);
for(const depth of [32,33])check('depth-'+depth,c=>{let v=ALL();for(let i=1;i<depth;i++)v={type:'NOT',child:v};c.offers['offer.bait'].condition=v},depth===32);
for (const row of NUMERIC) {
 check('mass-'+row.name,c=>{const s=c.species['species.carp'];const band=s.bands[5];band.shapeAlpha=row.alpha;band.maxG=band.minG+row.n-1;s.maxWeightG=band.maxG},row.ok);
 const entry=out.at(-1);entry.maximumUDraw=Math.min(row.n-1,Math.floor(row.n*((1-2**-53)**row.alpha)));entry.zeroUDraw=Math.floor(row.n*0**row.alpha);
}
const raw={format:'PARSED_PACK',pack:makeSealed(),'a~/b':1};
out.push({name:'raw-pointer',expected:'/a~0~1b',actual:inspectConfig(raw,'RELEASE')[0].path});
const v=new ConfigVersionResolver();const validated=validateConfig({format:'PARSED_PACK',pack:makeSealed()},'RELEASE').data;
const reg=v.register(validated);assert(reg.ok);assert(v.activate(validated.manifest.version).ok);
const other=validateConfig({format:'PARSED_PACK',pack:makeSealed(null,{configVersion:'cfg.other'})},'RELEASE').data;
try {reg.data.config=other.config;} catch {}
out.push({name:'registration-return-alias',expected:validated.config.version.configVersion,actual:v.current().version.configVersion});
const legacy=makeSealed(null,{legacyRulesetVersion:'legacy.test'});const mapped=validateConfigForTesting({format:'PARSED_PACK',pack:legacy},'DEVELOPMENT',{'legacy.test':legacy.config.version.engineVersion});
const standard=new ConfigVersionResolver();out.push({name:'test-mapping-release',expected:false,actual:mapped.ok && standard.register(mapped.data).ok});
const hist=validateConfig({format:'PARSED_PACK',pack:makeSealed(null,{configVersion:'history'})},'DEVELOPMENT');out.push({name:'ordinary-history',expected:true,actual:hist.ok && standard.register(hist.data).ok && !!standard.get(hist.data.manifest.version)});
const cfg=makeBaseConfig();const cases=[['base',cfg],['extra',{...cfg,title:'extra'}],['branch-field',{...cfg,initial:{...cfg.initial,toLocaleString:'label'}}],['missing',{...cfg,initial:{}}]];
writeFileSync(join(__dirname,'schema-inputs.json'),JSON.stringify({schema:gameConfig.GAME_CONFIG_SCHEMA,cases:cases.map(([name,value])=>({name,value,actual:gameConfig.validateGameConfigShape(value,'/config').map(i=>[i.code,i.path])}))})+'\n');
check('weights-not-normalized',c=>{c.weather['weather.pond'].transitions.clear.clear=7},true);
check('stack-shared',c=>{c.events['env.second']={...c.events['event.env'],id:'env.second'};c.regions['region.pond'].eventIds.push('env.second')},true);
check('nested-env',c=>{c.events['event.env'].eligibility={type:'ALL',children:[{type:'ANY',children:[{type:'NOT',child:{type:'CURRENT_ROD',id:'rod.basic'}}]}]}},false);
for(const orders of [[0,1],[0,0],[0,2],[1],[null]]){
 check('achievement-'+JSON.stringify(orders),c=>{
   c.rewards.reward={id:'reward',items:[{type:'GOLD',amount:'1'}]};
   for(const [i,k] of orders.entries()) c.achievements['a'+i]={id:'a'+i,nameKey:'name.a',visibility:'NORMAL',condition:ALL(),rewardId:'reward',stageGroup:'group',...(k===null?{}:{stageOrder:k})};
 },JSON.stringify(orders)==='[0,1]');
}
const flags=gameConfig.collectConditionContextRequirements({...makeBaseConfig(),achievements:{a:{condition:{type:'ALL',children:[{type:'FISH_SPECIES',id:'species.carp'},{type:'OUTCOME',value:'SUCCESS'},{type:'CURRENT_REGION',id:'region.pond'}]}}}});
out.push({name:'context-metadata',expected:true,actual:flags.length===1 && flags[0].usesCaptureContext && flags[0].usesOutcome && flags[0].usesCurrentContext});
const surface={helperExport:typeof gameConfig.runConfigValidation, productionIssues:inspectConfig({format:'PARSED_PACK',pack:legacy},'RELEASE').map(i=>i.code), declaredOptions:typeof gameConfig.runConfigValidation==='function'?gameConfig.runConfigValidation.toString().includes('legacyLookup'):false};writeFileSync(join(__dirname,'mapping-surface.json'),JSON.stringify(surface)+'\n');
writeFileSync(join(__dirname,'delta-results.json'),JSON.stringify(out,null,2)+'\n');
console.log(out.map(r=>[r.name,r.expected,r.actual,r.issues?.slice(0,1)]));