#!/usr/bin/env node
/**
 * IF-CONTENT-P1-CONFIG · CP2-A 配置可信性专项验收（A01–A10）。
 *
 * 唯一验证入口：固定锁版本 @idle-fishing/game-config 的真实导出
 * (validateConfig / inspectConfig / ConfigVersionResolver / canonicalStringify /
 *  computeCollectionDigests / computeContentHash / parseStrictJson)。
 * 本文件不实现第二套验证器、哈希规范或业务引擎；负向输入均从固定实验包
 * 深复制后仅在内存中构造；全部变体保持 experiment=true。
 *
 * 运行：node --test tests/content/if-content-p1/config/cp2-a/cp2-a.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  validateConfig,
  inspectConfig,
  ConfigVersionResolver,
  canonicalStringify,
  computeCollectionDigests,
  computeContentHash,
  parseStrictJson,
  SORTED_COLLECTION_KEYS,
} from '@idle-fishing/game-config';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..', '..', '..', '..');
const FIX_DIR = join(ROOT, 'config', 'scenarios', 'if-content-p1');
const DIAG_DIR = join(ROOT, 'reports', 'content', 'IF-CONTENT-P1-CONFIG', 'evidence', 'cp2-a', 'diags');
mkdirSync(DIAG_DIR, { recursive: true });

const FIXED = Object.freeze({
  configSha256: '7b81ee77a016adf051f2d2fa18ce0678ebbd97917e1c69b6ada2ee8cf974d2b3',
  manifestSha256: '327448fb4482cb93b13e1a28fab7f6d118d19a35238dffc44cebc60c75699c7d',
  contentHash: 'c0c27879ecc365633dbc1fe62927a82f2a9f74cf9d518b39114e5bf9d793b6ab',
  configVersion: 'ifp1.config.0.1.0',
  engineVersion: 'engine.v0.3',
  contentPackId: 'pack.ifp1.core',
});

const HASH_CODES = ['CONTENT_HASH_MISMATCH', 'COLLECTION_HASH_MISMATCH', 'COLLECTION_COUNT_MISMATCH'];

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const plain = (value) => JSON.parse(JSON.stringify(value));

function writeDiag(id, payload) {
  writeFileSync(join(DIAG_DIR, `${id}.json`), JSON.stringify(payload, null, 2) + '\n');
}

function readFixedRaw() {
  return {
    configJson: readFileSync(join(FIX_DIR, 'config.json'), 'utf8'),
    manifestJson: readFileSync(join(FIX_DIR, 'manifest.json'), 'utf8'),
  };
}

function strictParse(text, path) {
  const parsed = parseStrictJson(text, path);
  assert.equal(parsed.ok, true, `fixed ${path} must be strict JSON`);
  return parsed.value;
}

function basePack() {
  const { configJson, manifestJson } = readFixedRaw();
  return {
    config: strictParse(configJson, '/configJson'),
    manifest: strictParse(manifestJson, '/manifestJson'),
  };
}

function clonePack() {
  return structuredClone(basePack());
}

/** Recompute the manifest digests and total contentHash with the REAL package APIs. */
function seal(pack) {
  pack.manifest.collections = computeCollectionDigests(pack.config);
  const contentHash = computeContentHash({ manifest: pack.manifest, config: pack.config });
  pack.config.contentHash = contentHash;
  pack.manifest.contentHash = contentHash;
  return pack;
}

function runParsed(pack, usage = 'SIMULATOR') {
  return validateConfig({ format: 'PARSED_PACK', pack: { manifest: pack.manifest, config: pack.config } }, usage);
}

function runJsonText(manifestJson, configJson, usage = 'SIMULATOR') {
  return validateConfig({ format: 'JSON_TEXT', manifestJson, configJson }, usage);
}

function issuesOf(result) {
  return result.ok ? result.data.issues : result.error.issues;
}

function summarizeIssues(issues) {
  return issues.map((issue) => `${issue.severity}:${issue.code}@${issue.path}`);
}

function expectPositive(id, result, label) {
  const issues = issuesOf(result);
  writeDiag(id, { id, label, expected: 'ok=true, ERROR=0, only CFG_WARN_EXPERIMENT_PACK', ok: result.ok, issues });
  assert.equal(result.ok, true, `${label}: expected ok=true, issues=${JSON.stringify(summarizeIssues(issues))}`);
  const errors = issues.filter((issue) => issue.severity === 'ERROR');
  assert.equal(errors.length, 0, `${label}: unexpected ERROR ${JSON.stringify(summarizeIssues(errors))}`);
  const nonExperiment = issues.filter((issue) => issue.code !== 'CFG_WARN_EXPERIMENT_PACK');
  assert.equal(nonExperiment.length, 0, `${label}: unexpected non-experiment issue ${JSON.stringify(summarizeIssues(nonExperiment))}`);
}

function expectNegativePack(id, pack, { code, path }, { allowHash = [], noHashNoise = true } = {}) {
  const result = runParsed(pack);
  const issues = issuesOf(result);
  writeDiag(id, { id, expected: { code, path, noHashNoise }, ok: result.ok, issues });
  assert.equal(result.ok, false, `${id}: expected ok=false; issues=${JSON.stringify(summarizeIssues(issues))}`);
  assert.equal(Object.prototype.hasOwnProperty.call(result, 'data'), false, `${id}: failing validation must not return a snapshot`);
  const target = issues.find((issue) => issue.code === code && (path === undefined || issue.path === path));
  assert.ok(target, `${id}: expected ${code} at ${path}; got ${JSON.stringify(summarizeIssues(issues))}`);
  assert.equal(target.severity, 'ERROR');
  if (noHashNoise) {
    const noise = issues.filter((issue) => HASH_CODES.includes(issue.code) && !allowHash.includes(issue.code));
    assert.equal(noise.length, 0, `${id}: unexpected hash noise ${JSON.stringify(summarizeIssues(noise))}`);
  }
  return issues;
}

function expectNegativeJsonText(id, manifestJson, configJson, { code, path }) {
  const result = runJsonText(manifestJson, configJson);
  const issues = issuesOf(result);
  writeDiag(id, { id, expected: { code, path }, ok: result.ok, issues });
  assert.equal(result.ok, false, `${id}: expected ok=false`);
  assert.equal(result.error.code, 'CONFIG_INVALID');
  const target = issues.find((issue) => issue.code === code && (path === undefined || issue.path === path));
  assert.ok(target, `${id}: expected ${code} at ${path}; got ${JSON.stringify(summarizeIssues(issues))}`);
  return issues;
}

function mutate(edit) {
  const pack = clonePack();
  edit(pack);
  return seal(pack);
}

// ---------------------------------------------------------------------------
// A01 固定实验包真实正向
// ---------------------------------------------------------------------------
test('A01 fixed pack validates SIMULATOR ok=true with only the experiment warning', () => {
  const { configJson, manifestJson } = readFixedRaw();
  assert.equal(sha256(configJson), FIXED.configSha256, 'config.json bytes must equal CP1 fixed candidate');
  assert.equal(sha256(manifestJson), FIXED.manifestSha256, 'manifest.json bytes must equal CP1 fixed candidate');

  const inspectIssues = inspectConfig({ format: 'JSON_TEXT', manifestJson, configJson }, 'SIMULATOR');
  const result = runJsonText(manifestJson, configJson);
  assert.equal(result.ok, true);
  const issues = result.data.issues;
  assert.deepEqual(JSON.parse(JSON.stringify(inspectIssues)), JSON.parse(JSON.stringify(issues)), 'inspect and validate issues must be identical');
  assert.equal(issues.length, 1, 'exactly one issue expected');
  assert.equal(issues[0].severity, 'WARNING');
  assert.equal(issues[0].code, 'CFG_WARN_EXPERIMENT_PACK');
  assert.equal(issues[0].path, '/manifest/experiment');

  const data = result.data;
  assert.equal(Object.isFrozen(data), true);
  assert.equal(Object.isFrozen(data.config), true);
  assert.equal(Object.isFrozen(data.manifest), true);
  assert.equal(Object.isFrozen(data.config.timing.cast), true);
  assert.equal(Object.isFrozen(data.manifest.collections), true);
  assert.equal(Object.isFrozen(data.manifest.collections[0]), true);
  assert.throws(() => { data.config.experiment = false; }, TypeError);

  assert.deepEqual({ ...data.manifest.version }, { schemaVersion: 1, configVersion: FIXED.configVersion, engineVersion: FIXED.engineVersion });
  assert.deepEqual({ ...data.config.version }, { schemaVersion: 1, configVersion: FIXED.configVersion, engineVersion: FIXED.engineVersion });
  assert.equal(data.manifest.contentPackId, FIXED.contentPackId);
  assert.equal(data.manifest.experiment, true);
  assert.equal(data.config.experiment, true);
  assert.deepEqual([...data.manifest.enabledFeatures], []);
  assert.equal('legacyRulesetVersion' in data.manifest, false);
  assert.equal(data.manifest.contentHash, FIXED.contentHash);
  assert.equal(data.config.contentHash, FIXED.contentHash);

  const digests = computeCollectionDigests(data.config);
  assert.equal(digests.length, 22);
  assert.deepEqual(JSON.parse(JSON.stringify(digests)), JSON.parse(JSON.stringify(data.manifest.collections)));
  assert.deepEqual([...SORTED_COLLECTION_KEYS], data.manifest.collections.map((entry) => entry.collection));
  assert.equal(computeContentHash({ manifest: data.manifest, config: data.config }), FIXED.contentHash);

  const after = readFixedRaw();
  assert.equal(sha256(after.configJson), FIXED.configSha256, 'validation must not modify the input bytes');
  assert.equal(sha256(after.manifestJson), FIXED.manifestSha256);

  writeDiag('A01', {
    id: 'A01',
    expected: 'ok=true, 0 ERROR, only CFG_WARN_EXPERIMENT_PACK, frozen snapshot, identity/hash/digests correct',
    ok: true,
    issues,
    identity: data.manifest.version,
    contentHash: data.manifest.contentHash,
    collections: data.manifest.collections.map((entry) => ({ collection: entry.collection, count: entry.count, sha256: entry.sha256 })),
  });
});

// ---------------------------------------------------------------------------
// A02 RELEASE 隔离
// ---------------------------------------------------------------------------
test('A02 RELEASE rejects the experimental pack and default RELEASE resolver refuses it', () => {
  const { configJson, manifestJson } = readFixedRaw();
  const release = runJsonText(manifestJson, configJson, 'RELEASE');
  const issues = issuesOf(release);
  writeDiag('A02', { id: 'A02', expected: 'CONFIG_INVALID + CFG_RELEASE_EXPERIMENT, no snapshot; SIMULATOR control ok', releaseOk: release.ok, issues });
  assert.equal(release.ok, false);
  assert.equal(release.error.code, 'CONFIG_INVALID');
  assert.equal(Object.prototype.hasOwnProperty.call(release, 'data'), false);
  const target = issues.find((issue) => issue.code === 'CFG_RELEASE_EXPERIMENT');
  assert.ok(target, `expected CFG_RELEASE_EXPERIMENT; got ${JSON.stringify(summarizeIssues(issues))}`);
  assert.equal(target.severity, 'ERROR');
  assert.equal(target.path, '/manifest/experiment');

  const simulator = runJsonText(manifestJson, configJson);
  expectPositive('A02-control-simulator', simulator, 'SIMULATOR control');

  const resolver = new ConfigVersionResolver('RELEASE');
  const registered = resolver.register(simulator.data);
  assert.equal(registered.ok, false, 'RELEASE resolver must refuse an experiment=true snapshot');
  assert.equal(resolver.size(), 0);
  assert.throws(() => resolver.current());
});

// ---------------------------------------------------------------------------
// A03 strict parsing 与完整性
// ---------------------------------------------------------------------------
test('A03 strict JSON duplicate keys and malformed text are rejected with exact diagnostics', () => {
  const { configJson, manifestJson } = readFixedRaw();

  const dupManifest = manifestJson.replace('"experiment":', '"experiment":true,"experiment":');
  expectNegativeJsonText('A03-duplicate-key', dupManifest, configJson, { code: 'JSON_DUPLICATE_KEY', path: '/manifestJson/experiment' });

  const broken = configJson.slice(0, configJson.length - 1);
  expectNegativeJsonText('A03-json-parse', manifestJson, broken, { code: 'JSON_PARSE', path: '/configJson' });
});

test('A03 content tamper without hash recompute is caught by CONTENT_HASH_MISMATCH', () => {
  const pack = clonePack();
  pack.config.initial.gold = '1';
  const issues = expectNegativePack('A03-content-tamper', pack, { code: 'CONTENT_HASH_MISMATCH' }, {
    allowHash: ['CONTENT_HASH_MISMATCH', 'COLLECTION_HASH_MISMATCH'],
    noHashNoise: false,
  });
  assert.ok(issues.some((issue) => issue.code === 'COLLECTION_HASH_MISMATCH' && issue.path.startsWith('/manifest/collections/')), 'initial collection digest must also mismatch');
});

test('A03 collection sha256 / count tamper is caught with exact collection paths', () => {
  const shaPack = clonePack();
  const originalSha = shaPack.manifest.collections[5].sha256;
  shaPack.manifest.collections[5].sha256 = originalSha.replace(/^./, originalSha[0] === 'a' ? 'b' : 'a');
  const shaIssues = expectNegativePack('A03-collection-sha', shaPack, { code: 'COLLECTION_HASH_MISMATCH', path: '/manifest/collections/5/sha256' }, {
    allowHash: ['CONTENT_HASH_MISMATCH'],
    noHashNoise: false,
  });
  assert.ok(shaIssues.some((issue) => issue.code === 'CONTENT_HASH_MISMATCH'));

  const countPack = clonePack();
  countPack.manifest.collections[0].count += 1;
  expectNegativePack('A03-collection-count', countPack, { code: 'COLLECTION_COUNT_MISMATCH', path: '/manifest/collections/0/count' }, {
    allowHash: ['CONTENT_HASH_MISMATCH'],
    noHashNoise: false,
  });
});

test('A03 total contentHash tamper, missing/duplicate-order collections and identity drift are rejected', () => {
  const hashPack = clonePack();
  hashPack.manifest.contentHash = 'f'.repeat(64);
  hashPack.config.contentHash = 'f'.repeat(64);
  const hashIssues = expectNegativePack('A03-total-hash', hashPack, { code: 'CONTENT_HASH_MISMATCH', path: '/manifest/contentHash' }, {
    allowHash: ['CONTENT_HASH_MISMATCH'],
    noHashNoise: false,
  });
  assert.ok(hashIssues.some((issue) => issue.code === 'CONTENT_HASH_MISMATCH' && issue.path === '/config/contentHash'));

  const missing = clonePack();
  missing.manifest.collections.splice(0, 1);
  expectNegativePack('A03-missing-collection', missing, { code: 'COLLECTION_MISSING', path: '/manifest/collections' }, {
    allowHash: ['CONTENT_HASH_MISMATCH'],
    noHashNoise: false,
  });

  const order = clonePack();
  const first = order.manifest.collections[0];
  order.manifest.collections[0] = order.manifest.collections[1];
  order.manifest.collections[1] = first;
  expectNegativePack('A03-collection-order', order, { code: 'COLLECTION_ORDER', path: '/manifest/collections/0/collection' }, {
    allowHash: ['CONTENT_HASH_MISMATCH'],
    noHashNoise: false,
  });

  expectNegativePack('A03-version-mismatch', mutate((pack) => { pack.manifest.version.configVersion = 'ifp1.config.0.1.1'; }), {
    code: 'MANIFEST_VERSION_MISMATCH',
    path: '/manifest/version/configVersion',
  });
  expectNegativePack('A03-schema-unsupported', mutate((pack) => {
    pack.config.version.schemaVersion = 2;
    pack.manifest.version.schemaVersion = 2;
  }), { code: 'VERSION_UNSUPPORTED', path: '/config/version/schemaVersion' });
  expectNegativePack('A03-feature-unsupported', mutate((pack) => { pack.manifest.enabledFeatures = ['feat.p1.preview']; }), {
    code: 'FEATURE_UNSUPPORTED',
    path: '/manifest/enabledFeatures/0',
  });
  expectNegativePack('A03-legacy-unmapped', mutate((pack) => { pack.manifest.legacyRulesetVersion = 'legacy.ifp1.v0'; }), {
    code: 'LEGACY_RULESET_UNMAPPED',
    path: '/manifest/legacyRulesetVersion',
  });
});

test('A03 fixed pack canonical text and UTF-16 collection order are stable', () => {
  const { configJson, manifestJson } = readFixedRaw();
  const pack = basePack();
  assert.equal(canonicalStringify(pack.config), configJson, 'config.json must be canonical package text');
  assert.equal(canonicalStringify(pack.manifest), manifestJson, 'manifest.json must be canonical package text');
  const keys = [...SORTED_COLLECTION_KEYS];
  const sortedByUtf16 = [...keys].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  assert.deepEqual(keys, sortedByUtf16);
  assert.deepEqual(pack.manifest.collections.map((entry) => entry.collection), keys);
  writeDiag('A03-canonical', { id: 'A03-canonical', expected: 'canonical text and UTF-16 order stable', canonicalConfigEqual: true, canonicalManifestEqual: true, order: keys });
});

// ---------------------------------------------------------------------------
// A04 字段与引用
// ---------------------------------------------------------------------------
test('A04 missing references, id/key drift, required/unknown fields and schema types are rejected', () => {
  expectNegativePack('A04-ref-missing-species', mutate((pack) => { pack.config.populations['pop.p1.maisui'].speciesId = 'sp.ghost'; }), {
    code: 'REF_MISSING',
    path: '/config/populations/pop.p1.maisui/speciesId',
  });
  expectNegativePack('A04-id-key-mismatch', mutate((pack) => { pack.config.rods['rod.bamboo'].id = 'rod.renamed'; }), {
    code: 'CFG01_ID_KEY_MISMATCH',
    path: '/config/rods/rod.bamboo/id',
  });
  expectNegativePack('A04-required-field', mutate((pack) => { delete pack.config.timing.cast; }), {
    code: 'SCHEMA_REQUIRED',
    path: '/config/timing/cast',
  });
  expectNegativePack('A04-unknown-field', mutate((pack) => { pack.config.rods['rod.bamboo'].extraField = 1; }), {
    code: 'SCHEMA_UNKNOWN_FIELD',
    path: '/config/rods/rod.bamboo/extraField',
  });
});

test('A04 tanks spaceUnits: numeric 30 rejected (SCHEMA_TYPE) while Nat string "30" is legal', () => {
  const negative = mutate((pack) => { pack.config.tanks['tank.small'].spaceUnits = 30; });
  expectNegativePack('A04-spaceunits-number', negative, { code: 'SCHEMA_TYPE', path: '/config/tanks/tank.small/spaceUnits' }, { noHashNoise: false });

  const legal = mutate((pack) => { pack.config.tanks['tank.small'].spaceUnits = '30'; });
  expectPositive('A04-spaceunits-string-control', runParsed(legal), 'tanks spaceUnits as Nat string control');

  const fixed = basePack();
  for (const tankId of ['tank.small', 'tank.medium', 'tank.large', 'tank.xl']) {
    assert.equal(typeof fixed.config.tanks[tankId].spaceUnits, 'string', `${tankId}.spaceUnits must be a Nat string in the fixed pack`);
  }
});

// ---------------------------------------------------------------------------
// A05 容量与成就
// ---------------------------------------------------------------------------
test('A05 warehouse/slot chains and achievement stage orders reject structural drift', () => {
  expectNegativePack('A05-chain-root', mutate((pack) => { delete pack.config.warehouse['wh.60'].previousId; }), {
    code: 'CFG07_CHAIN_ROOT',
    path: '/config/initial/warehouseTierId',
  });
  expectNegativePack('A05-chain-fork', mutate((pack) => { pack.config.warehouse['wh.120'].previousId = 'wh.30'; }), {
    code: 'CFG07_CHAIN_FORK',
    path: '/config/initial/wh.30',
  });
  expectNegativePack('A05-chain-capacity', mutate((pack) => { pack.config.warehouse['wh.60'].capacity = 30; }), {
    code: 'CFG07_CHAIN_CAPACITY',
    path: '/config/initial/wh.60/capacity',
  });
  expectNegativePack('A05-slot-fork', mutate((pack) => { pack.config.slots['slot.3'].previousId = 'slot.1'; }), {
    code: 'CFG07_CHAIN_FORK',
    path: '/config/initial/slot.1',
  });
  expectNegativePack('A05-stage-gap', mutate((pack) => { pack.config.achievements['ach.catches.1000'].stageOrder = 3; }), {
    code: 'CFG10_ACHIEVEMENT_STAGE',
    path: '/config/achievements',
  });
  expectNegativePack('A05-stage-duplicate', mutate((pack) => { pack.config.achievements['ach.catches.1000'].stageOrder = 1; }), {
    code: 'CFG10_ACHIEVEMENT_STAGE',
    path: '/config/achievements',
  });
  expectNegativePack('A05-tank-zero-space', mutate((pack) => { pack.config.tanks['tank.small'].spaceUnits = '0'; }), {
    code: 'CFG10_TANK_SPACE',
    path: '/config/tanks/tank.small/spaceUnits',
  });
  expectNegativePack('A05-tank-upgrade-cycle', mutate((pack) => { pack.config.tanks['tank.medium'].upgradeFromIds = ['tank.large']; }), {
    code: 'CFG10_TANK_CYCLE',
    path: '/config/tanks',
  });
  expectNegativePack('A05-tank-downgrade', mutate((pack) => { pack.config.tanks['tank.medium'].spaceUnits = '20'; }), {
    code: 'CFG10_TANK_DOWNGRADE',
    path: '/config/tanks/tank.medium/upgradeFromIds',
  });
});

test('A05 fixed chains, tank bounds and achievement orders remain the legal positive baseline', () => {
  const { config } = basePack();
  const warehouse = Object.values(config.warehouse).map((tier) => tier.capacity).sort((a, b) => a - b);
  assert.deepEqual(warehouse, [30, 60, 120, 240]);
  const slots = Object.values(config.slots).map((tier) => tier.capacity).sort((a, b) => a - b);
  assert.deepEqual(slots, [1, 2, 3, 4]);
  const tankSpaces = Object.values(config.tanks).map((tank) => Number(tank.spaceUnits)).sort((a, b) => a - b);
  assert.deepEqual(tankSpaces, [30, 60, 120, 240]);
  const groups = {};
  for (const achievement of Object.values(config.achievements)) {
    if (achievement.stageGroup !== undefined) (groups[achievement.stageGroup] ??= []).push(achievement.stageOrder);
  }
  assert.deepEqual(Object.fromEntries(Object.entries(groups).map(([key, orders]) => [key, orders.sort((a, b) => a - b)])), {
    'ach.stage.successes': [0, 1, 2],
    'ach.stage.species': [0, 1],
  });
  writeDiag('A05-positive-baseline', { id: 'A05-positive-baseline', expected: 'fixed chains/tanks/stage orders legal', warehouse, slots, tankSpaces, groups });
});

// ---------------------------------------------------------------------------
// A06 初始免费路径
// ---------------------------------------------------------------------------
test('A06 free bait identity, initial geometry and shop boundaries reject drift', () => {
  expectNegativePack('A06-free-price', mutate((pack) => { pack.config.baits['bait.free'].referenceGold = '1'; }), {
    code: 'CFG02_FREE_BAIT_PRICE',
    path: '/config/baits/bait.free/referenceGold',
  });
  expectNegativePack('A06-free-count', mutate((pack) => { pack.config.baits['bait.worm'].kind = 'FREE'; }), {
    code: 'CFG02_FREE_BAIT_COUNT',
    path: '/config/baits',
  });
  expectNegativePack('A06-rod-distance', mutate((pack) => { pack.config.rods['rod.bamboo'].maxCastM = 4; }), {
    code: 'CFG02_ROD_DISTANCE',
    path: '/config/initial/rodId',
  });
  expectNegativePack('A06-line-length', mutate((pack) => { pack.config.lines['line.nylon'].lengthM = 5; }), {
    code: 'CFG02_LINE_LENGTH',
    path: '/config/initial/lineId',
  });
  expectNegativePack('A06-position-disabled', mutate((pack) => { pack.config.positions['pos.p1'].enabled = false; }), {
    code: 'CFG02_INITIAL_DISABLED',
    path: '/config/initial/positionId',
  });
  expectNegativePack('A06-free-bait-offer', mutate((pack) => {
    pack.config.offers['offer.bait.free'] = {
      id: 'offer.bait.free',
      item: { kind: 'BAIT', id: 'bait.free' },
      priceGold: '1',
      condition: { type: 'ALL', children: [] },
      enabled: true,
    };
  }), { code: 'CFG07_FREE_BAIT_OFFER', path: '/config/offers/offer.bait.free/item/id' });
  expectNegativePack('A06-duplicate-offer', mutate((pack) => { pack.config.offers['offer.bait.corn'].item.id = 'bait.worm'; }), {
    code: 'CFG07_DUPLICATE_OFFER',
    path: '/config/offers/offer.bait.worm',
  });
  expectNegativePack('A06-consumable-price', mutate((pack) => { pack.config.offers['offer.bait.corn'].priceGold = '5'; }), {
    code: 'CFG07_REFERENCE_PRICE',
    path: '/config/offers/offer.bait.corn/priceGold',
  });
});

test('A06 fixed initial selection and free-bait path remain legal', () => {
  const { config } = basePack();
  assert.deepEqual(plain(config.initial), {
    regionId: 'region.pond',
    positionId: 'pos.p1',
    rodId: 'rod.bamboo',
    lineId: 'line.nylon',
    freeBaitId: 'bait.free',
    warehouseTierId: 'wh.30',
    slotTierId: 'slot.1',
    gold: '0',
  });
  const freeBaits = Object.values(config.baits).filter((bait) => bait.kind === 'FREE');
  assert.equal(freeBaits.length, 1);
  assert.equal(freeBaits[0].referenceGold, '0');
  assert.equal(Object.values(config.offers).some((offer) => offer.item.kind === 'BAIT' && offer.item.id === 'bait.free'), false);
  writeDiag('A06-positive-baseline', { id: 'A06-positive-baseline', expected: 'fixed initial selection and FREE bait legal', initial: config.initial });
});

// ---------------------------------------------------------------------------
// A07 鱼类、重量与资源键
// ---------------------------------------------------------------------------
test('A07 weight bands and normal-color rules reject structural drift', () => {
  expectNegativePack('A07-band-gap', mutate((pack) => { pack.config.species['sp.jiyu'].bands[1].minG = 32; }), {
    code: 'CFG03_BAND_GAP',
    path: '/config/species/sp.jiyu/bands/1/minG',
  });
  expectNegativePack('A07-band-order', mutate((pack) => { pack.config.species['sp.liyu'].bands[0].grade = 'SMALL'; }), {
    code: 'CFG03_BAND_ORDER',
    path: '/config/species/sp.liyu/bands/0/grade',
  });
  expectNegativePack('A07-normal-color-weight', mutate((pack) => { pack.config.species['sp.liyu'].colors[0].baseWeight = 0; }), {
    code: 'CFG03_NORMAL_COLOR_WEIGHT',
    path: '/config/species/sp.liyu/colors',
  });
  expectNegativePack('A07-normal-color-price', mutate((pack) => { pack.config.species['sp.maisui'].colors[0].priceMultiplier = 1.2; }), {
    code: 'CFG03_NORMAL_COLOR_PRICE',
    path: '/config/species/sp.maisui/colors',
  });
  expectNegativePack('A07-normal-color-xp', mutate((pack) => { pack.config.species['sp.qingyu'].colors[0].xpBonusRate = 0.1; }), {
    code: 'CFG03_NORMAL_COLOR_XP',
    path: '/config/species/sp.qingyu/colors',
  });
  expectNegativePack('A07-pop-normal-color-zero', mutate((pack) => { pack.config.populations['pop.p2.jiyu'].colorMultipliers.normal = 0; }), {
    code: 'CFG03_NORMAL_COLOR_WEIGHT',
    path: '/config/populations/pop.p2.jiyu/colorMultipliers/normal',
  });
  expectNegativePack('A07-shape-alpha', mutate((pack) => { pack.config.species['sp.pangpi'].bands[0].shapeAlpha = 0; }), {
    code: 'CFG03_SHAPE_ALPHA',
    path: '/config/species/sp.pangpi/bands/0/shapeAlpha',
  });
});

test('A07 fixed bands/zero-bans/resource keys match the approved design (design assertions)', () => {
  const { config } = basePack();
  const DESIGN_BANDS = {
    'sp.maisui': [[1, 1], [2, 3], [4, 5], [6, 8], [9, 11], [12, 14]],
    'sp.jiyu': [[10, 30], [31, 80], [81, 200], [201, 450], [451, 900], [901, 1600]],
    'sp.liyu': [[50, 200], [201, 500], [501, 2000], [2001, 5000], [5001, 15000], [15001, 40100]],
    'sp.caoyu': [[100, 300], [301, 1000], [1001, 3000], [3001, 6000], [6001, 18000], [18001, 45000]],
    'sp.huangsang': [[5, 10], [11, 30], [31, 80], [81, 150], [151, 220], [221, 300]],
    'sp.pangpi': [[1, 1], [2, 2], [3, 3], [4, 4], [5, 6], [7, 8]],
    'sp.wulie': [[50, 150], [151, 500], [501, 1500], [1501, 3000], [3001, 6000], [6001, 9500]],
    'sp.lianyu': [[100, 300], [301, 1000], [1001, 3000], [3001, 6000], [6001, 20000], [20001, 50000]],
    'sp.qiaozui': [[20, 50], [51, 150], [151, 500], [501, 1200], [1201, 2500], [2501, 3800]],
    'sp.qingyu': [[100, 500], [501, 1500], [1501, 4000], [4001, 10000], [10001, 30000], [30001, 73500]],
    'sp.guiyu': [[30, 80], [81, 250], [251, 800], [801, 2000], [2001, 4000], [4001, 8000]],
    'sp.ganyu': [[200, 500], [501, 1500], [1501, 5000], [5001, 12000], [12001, 25000], [25001, 40000]],
  };
  assert.equal(Object.keys(config.species).length, 12);
  for (const [speciesId, bands] of Object.entries(DESIGN_BANDS)) {
    const actual = config.species[speciesId].bands.map((band) => [band.minG, band.maxG]);
    assert.deepEqual(actual, bands, `${speciesId} bands must match the approved design table`);
  }
  let zeroMetrics = 0;
  for (const population of Object.values(config.populations)) {
    for (const value of Object.values(population.gradeMultipliers)) if (value === 0) zeroMetrics += 1;
  }
  assert.equal(zeroMetrics, 31, 'fixed pack must keep exactly 31 explicit zero grade multipliers');
  assert.equal(config.populations['pop.p4.qingyu'].gradeMultipliers.GIANT, 0);
  assert.equal(config.populations['pop.p4.qingyu'].gradeMultipliers.RECORD, 0);
  assert.equal(config.species['sp.qingyu'].bands[3].maxG, 10000, 'pond qingyu top complete band is LARGE ending 10000g');
  assert.equal(config.populations['pop.r5.qingyu'].gradeMultipliers.RECORD, 0, 'R5 qingyu RECORD must be banned');
  assert.equal(config.populations['pop.r4.qingyu'].gradeMultipliers.RECORD, 0.1, 'R4 qingyu RECORD must stay positive');
  assert.equal(Object.keys(config.populations).length, 65);
  const combos = new Set();
  for (const population of Object.values(config.populations)) combos.add(`${config.positions[population.positionId].regionId}|${population.speciesId}`);
  assert.equal(combos.size, 19);
  const SHORTS = ['maisui', 'jiyu', 'liyu', 'caoyu', 'huangsang', 'pangpi', 'wulie', 'lianyu', 'qiaozui', 'qingyu', 'guiyu', 'ganyu'];
  for (const short of SHORTS) {
    const normal = config.species[`sp.${short}`].colors.find((color) => color.id === 'normal');
    assert.equal(normal.assetKey, `asset.color.${short}.normal`);
  }
  const special = {
    'gold.crucian': 'asset.color.crucian.gold',
    'pale.catfish': 'asset.color.catfish.pale',
    'albino.snakehead': 'asset.color.snakehead.albino',
    'gold.snakehead': 'asset.color.snakehead.gold',
  };
  for (const species of Object.values(config.species)) {
    for (const color of species.colors) {
      if (color.id !== 'normal') assert.equal(color.assetKey, special[color.id]);
    }
  }
  writeDiag('A07-design-assertions', { id: 'A07-design-assertions', expected: 'design bands/zero bans/asset keys conform', zeroMetrics, combos: combos.size });
});

test('A07 controlled counter-example: restoring a banned grade is API-legal but violates the design value', () => {
  const restored = mutate((pack) => { pack.config.populations['pop.r5.qingyu'].gradeMultipliers.RECORD = 0.1; });
  const result = runParsed(restored);
  writeDiag('A07-zero-restore-counterexample', {
    id: 'A07-zero-restore-counterexample',
    expected: 'generic ConfigApi accepts the positive weight (design deviation only, not validator rejection)',
    ok: result.ok,
    issues: issuesOf(result),
  });
  assert.equal(result.ok, true, 'generic schema/semantics must not reject a legal positive grade weight');
  const fixed = basePack();
  assert.equal(fixed.config.populations['pop.r5.qingyu'].gradeMultipliers.RECORD, 0, 'design requires RECORD=0 at R5 for qingyu');
});

// ---------------------------------------------------------------------------
// A08 事件、条件与保底
// ---------------------------------------------------------------------------
test('A08 condition scope, reward cycles, event scope and pity targets reject drift', () => {
  expectNegativePack('A08-condition-scope', mutate((pack) => {
    pack.config.regions['region.pond'].unlockCondition = {
      type: 'ALL',
      children: [{ type: 'FISH_COLOR', id: 'gold.crucian' }],
    };
  }), { code: 'CFG05_CONDITION_SCOPE', path: '/config/regions/region.pond/unlockCondition/children/0' });
  expectNegativePack('A08-reward-cycle', mutate((pack) => {
    pack.config.rewards['reward.dup.sunkrod'].items = [{ type: 'EQUIPMENT', equipmentId: 'rod.sunk', duplicateRewardId: 'reward.event.sunkrod' }];
  }), { code: 'CFG05_REWARD_CYCLE', path: '/config/rewards' });
  expectNegativePack('A08-event-mount-scope', mutate((pack) => { pack.config.regions['region.pond'].eventIds.push('event.loot.bag'); }), {
    code: 'CFG01_EVENT_SCOPE',
    path: '/config/regions/region.pond/eventIds/1',
  });
  expectNegativePack('A08-modifier-region', mutate((pack) => { pack.config.events['event.pond.school'].modifiers[0].regionId = 'region.reservoir'; }), {
    code: 'CFG01_EVENT_SCOPE',
    path: '/config/events/event.pond.school/modifiers/0/regionId',
  });
  expectNegativePack('A08-pity-normal-rod', mutate((pack) => { pack.config.pity['pity.sunk.rod'].targetEquipmentId = 'rod.bamboo'; }), {
    code: 'CFG10_PITY_TARGET',
    path: '/config/pity/pity.sunk.rod/targetEquipmentId',
  });
  expectNegativePack('A08-pity-decreasing', mutate((pack) => {
    pack.config.pity['pity.sunk.rod'].curve.points = [
      { x: 0, y: 1 },
      { x: 300, y: 1 },
      { x: 800, y: 3 },
      { x: 1600, y: 0.5 },
    ];
  }), { code: 'CFG10_PITY_CURVE', path: '/config/pity/pity.sunk.rod/curve/points/3/y' });
});

test('A08 day-phase gaps, weather weights and event durations reject drift (CFG06)', () => {
  expectNegativePack('A08-day-phase-gap', mutate((pack) => { pack.config.world.dayPhases[1].startMinute = 301; }), {
    code: 'CFG06_DAY_PHASE_GAP',
    path: '/config/world/dayPhases/1/startMinute',
  });
  expectNegativePack('A08-weather-weight', mutate((pack) => { pack.config.weather['weather.main'].initial.sunny = 0; }), {
    code: 'CFG06_WEATHER_WEIGHT',
    path: '/config/weather/weather.main/initial/sunny',
  });
  expectNegativePack('A08-event-duration', mutate((pack) => { pack.config.events['event.pond.school'].durationGameMs = 0; }), {
    code: 'CFG06_EVENT_DURATION',
    path: '/config/events/event.pond.school/durationGameMs',
  });
});

test('A08 fixed events/pity/rewards structure matches the approved design (design assertions)', () => {
  const { config } = basePack();
  const expectedEligibility = {
    type: 'ALL',
    children: [
      { type: 'CURRENT_REGION', id: 'region.reservoir' },
      { type: 'OUTCOME', value: 'SUCCESS' },
      { type: 'NOT', child: { type: 'EQUIPMENT_OWNED', id: 'rod.sunk' } },
    ],
  };
  assert.deepEqual(plain(config.pity['pity.sunk.rod'].eligible), expectedEligibility);
  assert.deepEqual(plain(config.events['event.loot.rod'].eligibility), expectedEligibility);
  assert.equal(config.events['event.loot.rod'].claimKey, 'loot.sunkrod.v1');
  assert.equal(config.events['event.loot.bag'].recoveryMs, 4000);
  assert.deepEqual(plain(config.rewards['reward.dup.sunkrod'].items), [{ type: 'GOLD', amount: '50' }]);
  assert.deepEqual(plain(config.rewards['reward.event.sunkrod'].items), [
    { type: 'EQUIPMENT', equipmentId: 'rod.sunk', duplicateRewardId: 'reward.dup.sunkrod' },
  ]);
  assert.equal('duplicateRewardId' in config.rewards['reward.ach.heritage'].items[0], false, 'heritage rod reward must not declare duplicateRewardId');
  assert.deepEqual(plain(config.achievements['ach.special.color'].condition), {
    type: 'ALL',
    children: [
      { type: 'OUTCOME', value: 'SUCCESS' },
      {
        type: 'ANY',
        children: [
          { type: 'FISH_COLOR', id: 'gold.crucian' },
          { type: 'FISH_COLOR', id: 'pale.catfish' },
          { type: 'FISH_COLOR', id: 'albino.snakehead' },
          { type: 'FISH_COLOR', id: 'gold.snakehead' },
        ],
      },
    ],
  });
  assert.deepEqual(plain(config.achievements['ach.bamboo.challenge'].condition), {
    type: 'ALL',
    children: [
      { type: 'OUTCOME', value: 'SUCCESS' },
      { type: 'CURRENT_ROD', id: 'rod.bamboo' },
      { type: 'FISH_SPECIES', id: 'sp.liyu' },
      { type: 'FISH_WEIGHT', cmp: 'GTE', weightG: 1000 },
    ],
  });
  assert.equal(Object.keys(config.events).length, 3);
  assert.equal(Object.keys(config.rewards).length, 13);
  assert.equal(Object.keys(config.weather).length, 1);
  assert.equal(config.regions['region.pond'].weatherProfileId, 'weather.main');
  assert.equal(config.regions['region.reservoir'].weatherProfileId, 'weather.main');
  writeDiag('A08-design-assertions', { id: 'A08-design-assertions', expected: 'events/pity/rewards structure conforms to design' });
});

// ---------------------------------------------------------------------------
// A09 全局参数边界
// ---------------------------------------------------------------------------
test('A09 dormant ads, offline tiers, persistence and inventory boundaries reject drift', () => {
  const { config } = basePack();
  assert.deepEqual(plain(config.ads), {
    speedMultiplier: 1,
    speedDurationMs: 1800000,
    speedDailyLimit: 0,
    extensionMs: 1800000,
    extensionDailyLimit: 0,
    goldRate: 0,
    goldCap: '0',
    goldClaimWindowMs: 86400000,
    requestTimeoutMs: 60000,
    baitSupply: {},
    resetDailyLimit: 0,
    quotaTimezoneOffsetMinutes: 480,
  });
  assert.equal(config.inventory.baitStockLimit, '1000');
  assert.equal(config.persistence.autoSaveIntervalMs, 30000);

  expectNegativePack('A09-timezone', mutate((pack) => { pack.config.ads.quotaTimezoneOffsetMinutes = 0; }), {
    code: 'CFG08_TIMEZONE',
    path: '/config/ads/quotaTimezoneOffsetMinutes',
  });
  expectNegativePack('A09-ad-duration', mutate((pack) => { pack.config.ads.speedDurationMs = 0; }), {
    code: 'CFG08_AD_DURATION',
    path: '/config/ads/speedDurationMs',
  });
  expectNegativePack('A09-ad-extension-cap', mutate((pack) => { pack.config.ads.extensionMs = 57600001; }), {
    code: 'CFG08_AD_EXTENSION_CAP',
    path: '/config/ads/extensionMs',
  });
  expectNegativePack('A09-offline-start', mutate((pack) => { pack.config.offline.tiers[0].allowanceMs = 28800001; }), {
    code: 'CFG08_OFFLINE_START',
    path: '/config/offline/tiers/0/allowanceMs',
  });
  expectNegativePack('A09-offline-max', mutate((pack) => { pack.config.offline.tiers[4].allowanceMs = 72000000; }), {
    code: 'CFG08_OFFLINE_MAX',
    path: '/config/offline/tiers/4/allowanceMs',
  });
  expectNegativePack('A09-autosave-zero', mutate((pack) => { pack.config.persistence.autoSaveIntervalMs = 0; }), {
    code: 'CFG09_PERSISTENCE',
    path: '/config/persistence/autoSaveIntervalMs',
  });
  expectNegativePack('A09-stock-zero', mutate((pack) => { pack.config.inventory.baitStockLimit = '0'; }), {
    code: 'CFG09_STOCK',
    path: '/config/inventory/baitStockLimit',
  });
});

test('A09 timing order, curve order and certification negatives reject drift (CFG04)', () => {
  expectNegativePack('A09-duration-order', mutate((pack) => { pack.config.timing.cast.minRealMs = 16000; }), {
    code: 'CFG04_DURATION_ORDER',
    path: '/config/timing/cast/minRealMs',
  });
  expectNegativePack('A09-triangle-mean', mutate((pack) => { pack.config.timing.triangle.b = 1.66; }), {
    code: 'CFG04_TRIANGLE_MEAN',
    path: '/config/timing/triangle',
  });
  expectNegativePack('A09-curve-order', mutate((pack) => { pack.config.species['sp.liyu'].combat.hookDifficulty.points[1].x = 40; }), {
    code: 'CFG04_CURVE_ORDER',
    path: '/config/species/sp.liyu/combat/hookDifficulty/points/1/x',
  });
  expectNegativePack('A09-stage-work', mutate((pack) => {
    pack.config.timing.prepare.minWorkMs = 9100000000;
    pack.config.timing.prepare.maxWorkMs = 9200000000;
  }), { code: 'CFG04_STAGE_WORK', path: '/config/timing/prepare' });
  expectNegativePack('A09-wait-rate', mutate((pack) => { pack.config.probability.activityBounds.max = 100000000000; }), {
    code: 'CFG04_RATE',
    path: '/config/timing/wait',
  });
  expectNegativePack('A09-sustain-certification', mutate((pack) => { pack.config.species['sp.qingyu'].combat.sustainExponent = 5000; }), {
    code: 'CFG04_PHYSICAL',
    path: '/config/species/sp.qingyu/combat/sustainExponent',
  });
});

// ---------------------------------------------------------------------------
// A10 ConfigVersionResolver
// ---------------------------------------------------------------------------
test('A10 resolver lifecycle, idempotency and same-version different-hash rejection', () => {
  const { manifestJson, configJson } = readFixedRaw();
  const sim = runJsonText(manifestJson, configJson);
  assert.equal(sim.ok, true);
  const snapshot = sim.data;
  const version = { ...snapshot.manifest.version };

  const resolver = new ConfigVersionResolver('SIMULATOR');
  assert.throws(() => resolver.current(), /no configuration has been activated/);

  const first = resolver.register(snapshot);
  assert.equal(first.ok, true);
  assert.throws(() => resolver.current(), 'register must not auto-activate');
  assert.equal(resolver.size(), 1);

  const activated = resolver.activate(version);
  assert.equal(activated.ok, true);
  assert.equal(resolver.current().contentHash, FIXED.contentHash);
  assert.equal(resolver.get(version).contentHash, FIXED.contentHash);
  assert.equal(resolver.getManifest(version).contentHash, FIXED.contentHash);

  const again = resolver.register(snapshot);
  assert.equal(again.ok, true);
  assert.equal(again.data, first.data, 'same version and hash must be idempotent');
  assert.equal(resolver.size(), 1);

  const variant = mutate((pack) => { pack.config.initial.gold = '1'; });
  const variantResult = runParsed(variant);
  assert.equal(variantResult.ok, true, 'the same-version variant must itself be genuinely valid');
  const rejected = resolver.register(variantResult.data);
  assert.equal(rejected.ok, false, 'same version triple with a different contentHash must be rejected');
  assert.equal(resolver.size(), 1);
  assert.equal(resolver.current().contentHash, FIXED.contentHash, 'failed register must not disturb the active snapshot');

  const ghostVersion = { schemaVersion: 1, configVersion: 'ifp1.config.9.9.9', engineVersion: 'engine.v0.3' };
  assert.equal(resolver.get(ghostVersion), undefined);
  assert.equal(resolver.getManifest(ghostVersion), undefined);
  assert.equal(resolver.has(ghostVersion), false);
  const ghostActivate = resolver.activate(ghostVersion);
  assert.equal(ghostActivate.ok, false);
  assert.equal(ghostActivate.error.code, 'VERSION_UNSUPPORTED');
  assert.equal(resolver.current().contentHash, FIXED.contentHash, 'failed activate must leave current() unchanged');

  writeDiag('A10-resolver', {
    id: 'A10-resolver',
    expected: 'lifecycle/idempotency/rejection as specified',
    contentHash: FIXED.contentHash,
    sizeAfterAll: resolver.size(),
    ghostActivateCode: ghostActivate.error.code,
  });
});

test('A10 legal multi-version switching works in-memory without persisting new packs', () => {
  const { manifestJson, configJson } = readFixedRaw();
  const sim = runJsonText(manifestJson, configJson);
  const nextVersionPack = mutate((pack) => {
    pack.config.version.configVersion = 'ifp1.config.0.1.1-test';
    pack.manifest.version.configVersion = 'ifp1.config.0.1.1-test';
  });
  const nextResult = runParsed(nextVersionPack);
  assert.equal(nextResult.ok, true, 'in-memory next-version variant must validate');

  const resolver = new ConfigVersionResolver('SIMULATOR');
  assert.equal(resolver.register(sim.data).ok, true);
  assert.equal(resolver.register(nextResult.data).ok, true);
  assert.equal(resolver.size(), 2);

  const v1 = { ...sim.data.manifest.version };
  const v2 = { ...nextResult.data.manifest.version };
  assert.equal(resolver.activate(v1).ok, true);
  assert.equal(resolver.current().version.configVersion, FIXED.configVersion);
  assert.equal(resolver.activate(v2).ok, true);
  assert.equal(resolver.current().version.configVersion, 'ifp1.config.0.1.1-test');
  writeDiag('A10-multi-version', { id: 'A10-multi-version', expected: 'legal explicit switching in memory', versions: [v1, v2] });
});
