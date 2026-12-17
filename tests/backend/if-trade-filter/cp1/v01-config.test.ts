/**
 * V01 · V1 seven fingerprints unchanged, V2 reproducible package, and the
 * single-field identity/usage/feature/limit/digest matrix across the four
 * layers: config validation, version resolution, application init, save
 * adoption. Real committed packages only; every mutation re-seals the digest
 * to keep one single conceptual change per case.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import type { ConfigIssue, ConfigRawInput, ConfigUsage } from '@idle-fishing/contracts';
import {
  computeCollectionDigests, computeContentHash, ConfigVersionResolver, V2_IDENTITY, validateConfig,
} from '../../../../packages/game-config/src/index.ts';
import { createProductionFishingEngine, initializeState } from '../../../../packages/game-core/src/engine/index.ts';
import { createGameApplication, createPersistentGameApplication, ThreeSlotSaveRepository } from '../../../../packages/game-application/src/index.ts';
import {
  createFilterBoundPersistentApplication, resetFilterSaveBindingRegistry,
} from '../../../../packages/game-application/src/filter-save-binding.ts';
import {
  V1_PATHS, V2_PATHS, V2_VERSION, clockAt, identityProvider, makeBoundRepo, memoryLock, memoryStore, readJson, readText,
  unboundRepo, unwrap, v1Initial, v1Pack, v2Pack, versionsMixed, versionsV2, versionsV1,
} from './fixtures.ts';

const V1_FINGERPRINTS: ReadonlyArray<readonly [string, string]> = [
  [V1_PATHS.identity, '6e07f679c2e9435ca78f1d096f026b3f92ec4a01e7e93d995a86c89ec9569559'],
  [V1_PATHS.rules, 'ca1946f6c973701b9cd97bf84ef9c307f241464001e762d68cef468acb20793a'],
  [V1_PATHS.content, '426914218ae134a5cd700eb1cfc7cdc3ac85565e2081d981c8b9932a9e1f7706'],
  [V1_PATHS.tool, '1f20139f623f4218671405dceabcb73cb225d50e0f40ceec1b7d463853f60973'],
  [V1_PATHS.config, '7b81ee77a016adf051f2d2fa18ce0678ebbd97917e1c69b6ada2ee8cf974d2b3'],
  [V1_PATHS.manifest, '327448fb4482cb93b13e1a28fab7f6d118d19a35238dffc44cebc60c75699c7d'],
  [V1_PATHS.report, 'd15f62297798f4c023a5a352c1e20c76d887da2531794dab98092b9c67898567'],
];
const V1_CONTENT_HASH = 'c0c27879ecc365633dbc1fe62927a82f2a9f74cf9d518b39114e5bf9d793b6ab';

function issuesOf(result: ReturnType<typeof validateConfig>): readonly ConfigIssue[] {
  return result.ok ? result.data.issues : result.error.issues;
}

function hasIssue(result: ReturnType<typeof validateConfig>, code: string, severity: 'ERROR' | 'WARNING' = 'ERROR'): boolean {
  return issuesOf(result).some(issue => issue.code === code && issue.severity === severity);
}

function seal(
  mutate: (config: Record<string, unknown>, manifest: Record<string, unknown>) => void,
  paths: { config: string; manifest: string } = V2_PATHS,
): ConfigRawInput {
  const config = readJson<Record<string, unknown>>(paths.config);
  const manifest = readJson<Record<string, unknown>>(paths.manifest);
  mutate(config, manifest);
  const digests = computeCollectionDigests(config as never);
  manifest.collections = digests;
  manifest.version = { ...(config.version as Record<string, unknown>) };
  const hash = computeContentHash({ manifest: manifest as never, config: config as never });
  config.contentHash = hash;
  manifest.contentHash = hash;
  return { format: 'PARSED_PACK', pack: { manifest, config } };
}

test('V01-1: V1 seven fingerprints and declared contentHash are unchanged', () => {
  for (const [path, expected] of V1_FINGERPRINTS) {
    const actual = createHash('sha256').update(readText(path), 'utf8').digest('hex');
    assert.equal(actual, expected, `${path} fingerprint drifted`);
  }
  const manifest = readJson<{ contentHash: string }>(V1_PATHS.manifest);
  const config = readJson<{ contentHash: string }>(V1_PATHS.config);
  assert.equal(manifest.contentHash, V1_CONTENT_HASH);
  assert.equal(config.contentHash, V1_CONTENT_HASH);
});

test('V01-2: V2 package is self-consistent, reproducible and only differs by explainable fields', () => {
  const v2config = readJson<Record<string, unknown>>(V2_PATHS.config);
  const v2manifest = readJson<Record<string, unknown>>(V2_PATHS.manifest);
  const recomputed = computeContentHash({ manifest: v2manifest as never, config: v2config as never });
  assert.equal(v2manifest.contentHash, recomputed, 'manifest contentHash must reproduce');
  assert.equal(v2config.contentHash, recomputed, 'config contentHash must reproduce');
  assert.notEqual(recomputed, V1_CONTENT_HASH, 'V2 must not reuse the V1 hash');
  assert.deepEqual(v2config.version, { ...V2_VERSION });
  assert.equal(v2manifest.contentPackId, V2_IDENTITY.contentPackId);
  assert.deepEqual(v2manifest.enabledFeatures, [...V2_IDENTITY.enabledFeatures]);
  assert.equal(v2manifest.experiment, true);
  assert.equal(v2manifest.legacyRulesetVersion, undefined);
  const inventory = (v2config.inventory ?? {}) as Record<string, unknown>;
  assert.deepEqual(inventory.catchFilterLimits, { ...V2_IDENTITY.catchFilterLimits });

  // Content diff vs the accepted V1 pack: only version, contentHash and the
  // added catchFilterLimits may differ; every other value is copied exactly.
  const v1config = readJson<Record<string, unknown>>(V1_PATHS.config);
  const stripIdentity = (config: Record<string, unknown>) => {
    const copy = structuredClone(config);
    delete copy.version; delete copy.contentHash; delete copy.experiment;
    const copyInventory = copy.inventory as Record<string, unknown>;
    delete copyInventory.catchFilterLimits;
    return copy;
  };
  assert.equal(
    computeContentHash({ manifest: { contentPackId: 'x' } as never, config: stripIdentity(v2config) as never }),
    computeContentHash({ manifest: { contentPackId: 'x' } as never, config: stripIdentity(v1config) as never }),
    'content outside version/catchFilterLimits must match the V1 pack exactly',
  );
  assert.deepEqual(
    Object.keys(v2config).sort(), Object.keys(v1config).sort(),
    'V2 must not add or remove collections beyond the inventory limits',
  );
});

test('V01-3: config-validation layer — exact V2 identity accepted for DEVELOPMENT/AUTOMATED_TEST only', () => {
  for (const usage of ['DEVELOPMENT', 'AUTOMATED_TEST'] as ConfigUsage[]) {
    const result = validateConfig({ format: 'JSON_TEXT', manifestJson: readText(V2_PATHS.manifest), configJson: readText(V2_PATHS.config) }, usage);
    assert.equal(result.ok, true, `V2 pack must validate for ${usage}`);
    assert.equal(issuesOf(result).filter(issue => issue.severity === 'ERROR').length, 0);
  }
  for (const usage of ['SIMULATOR', 'RELEASE'] as ConfigUsage[]) {
    const result = validateConfig({ format: 'JSON_TEXT', manifestJson: readText(V2_PATHS.manifest), configJson: readText(V2_PATHS.config) }, usage);
    assert.equal(result.ok, false, `V2 pack must be rejected for ${usage}`);
    assert.equal(hasIssue(result, 'CFG_V2_USAGE_DENIED'), true, `${usage} must carry the V2 usage denial`);
  }
  const v1 = validateConfig({ format: 'JSON_TEXT', manifestJson: readText(V1_PATHS.manifest), configJson: readText(V1_PATHS.config) }, 'SIMULATOR');
  assert.equal(v1.ok, true, 'the V1 experiment pack must stay usable for SIMULATOR');
});

test('V01-4: config-validation layer — single identity/feature/limit/digest changes reject', () => {
  const cases: ReadonlyArray<readonly [string, (config: Record<string, unknown>, manifest: Record<string, unknown>) => void, string]> = [
    ['wrong configVersion', (config, manifest) => {
      (config.version as Record<string, unknown>).configVersion = 'if.filter.9.9.9';
    }, 'VERSION_UNSUPPORTED'],
    ['wrong engineVersion', (config) => {
      (config.version as Record<string, unknown>).engineVersion = 'engine.v0.3';
    }, 'VERSION_UNSUPPORTED'],
    ['wrong pack id', (_config, manifest) => { manifest.contentPackId = 'pack.ifp1.core'; }, 'CFG_V2_PACK_ID'],
    ['feature set changed', (_config, manifest) => { manifest.enabledFeatures = ['catch-filter-v2']; }, 'CFG_V2_FEATURES'],
    ['feature set extended', (_config, manifest) => { manifest.enabledFeatures = ['catch-filter-v1', 'extra']; }, 'CFG_V2_FEATURES'],
    ['experiment flag off', (config, manifest) => { config.experiment = false; manifest.experiment = false; }, 'CFG_V2_EXPERIMENT'],
    ['legacy ruleset registered', (_config, manifest) => { manifest.legacyRulesetVersion = 'legacy.x'; }, 'CFG_V2_LEGACY'],
    ['limits narrowed', (config) => {
      ((config.inventory as Record<string, unknown>).catchFilterLimits as Record<string, unknown>).maxPresets = 5;
    }, 'CFG_V2_LIMITS'],
    ['limits removed', (config) => { delete (config.inventory as Record<string, unknown>).catchFilterLimits; }, 'CFG_V2_LIMITS'],
  ];
  for (const [label, mutate, code] of cases) {
    const result = validateConfig(seal(mutate), 'AUTOMATED_TEST');
    assert.equal(result.ok, false, `${label} must reject`);
    assert.equal(hasIssue(result, code), true, `${label} must report ${code}`);
  }
  // Digest drift without re-sealing is detected by the collection and content hashes.
  const config = readJson<Record<string, unknown>>(V2_PATHS.config);
  const manifest = readJson<Record<string, unknown>>(V2_PATHS.manifest);
  (config.timing as Record<string, unknown>).reelOperationMs = 1;
  const drifted = validateConfig({ format: 'PARSED_PACK', pack: { manifest, config } }, 'AUTOMATED_TEST');
  assert.equal(drifted.ok, false, 'content drift must reject');
  assert.equal(hasIssue(drifted, 'CONTENT_HASH_MISMATCH') || hasIssue(drifted, 'COLLECTION_HASH_MISMATCH'), true);
  // V1 does not gain the limits field.
  const v1WithLimits = seal((config) => {
    const inventory = config.inventory as Record<string, unknown>;
    inventory.catchFilterLimits = { maxPresets: 6, maxRules: 8, maxBodyBytes: 4096 };
  }, V1_PATHS);
  const v1Result = validateConfig(v1WithLimits, 'SIMULATOR');
  assert.equal(v1Result.ok, false, 'V1 with catchFilterLimits must reject');
  assert.equal(hasIssue(v1Result, 'CFG_V1_FILTER_LIMITS'), true);
});

test('V01-5: resolver layer — V2 registers only under approved usage and exact triple', () => {
  for (const usage of ['DEVELOPMENT', 'AUTOMATED_TEST'] as ConfigUsage[]) {
    const resolver = new ConfigVersionResolver(usage);
    const registered = resolver.register(v2Pack(usage));
    assert.equal(registered.ok, true, `V2 must register for ${usage}`);
    const activated = resolver.activate({ ...V2_VERSION });
    assert.equal(activated.ok, true);
    assert.equal(resolver.has({ ...V2_VERSION }), true);
  }
  for (const usage of ['SIMULATOR', 'RELEASE'] as ConfigUsage[]) {
    const resolver = new ConfigVersionResolver(usage);
    const registered = resolver.register(v2Pack('AUTOMATED_TEST'));
    assert.equal(registered.ok, false, `usage ${usage} must reject V2 registration`);
    if (!registered.ok) assert.equal(registered.error.code, 'CONFIG_INVALID');
  }
  const resolver = new ConfigVersionResolver('AUTOMATED_TEST');
  assert.equal(resolver.activate({ ...V2_VERSION }).ok, false, 'activation before registration must fail');
  assert.equal(resolver.register(v2Pack()).ok, true);
  const frozen = v2Pack('AUTOMATED_TEST');
  const tampered = { manifest: frozen.manifest, config: { ...frozen.config, contentHash: '0'.repeat(64) } };
  assert.equal(resolver.register(tampered as never).ok, false,
    'same triple with different frozen content must not re-register');
});

test('V01-6: application layer — bound boot only; generic entries and usage swaps are refused', async () => {
  const pack = v2Pack('AUTOMATED_TEST');
  const created = createFilterBoundPersistentApplication({
    versions: versionsV2(),
    engine: createProductionFishingEngine(),
    storageDomain: 'cp1-app',
    usage: 'AUTOMATED_TEST',
    clock: clockAt(pack.config.world.anchorRealMs),
    identity: identityProvider,
    adapter: { physicalRoot: 'E:\\synthetic-host\\cp1-app', files: memoryStore().files, domain: 'cp1-app', lock: memoryLock() },
    controlled: { newRoot: 'E:\\synthetic-host\\cp1-app' },
    expectedVersion: { ...V2_VERSION },
  });
  assert.equal(created.ok, true);
  if (!created.ok) throw new Error(JSON.stringify(created.error));
  const initialized = await created.data.app.initialize();
  assert.equal(unwrap(initialized).state, 'RUNNING');
  const read = created.data.app.read.catchFilter();
  assert.equal(read.ok, true);
  if (read.ok) {
    assert.deepEqual(read.data.limits, { ...V2_IDENTITY.catchFilterLimits });
    assert.deepEqual(read.data.active, { mode: 'OFF' });
    assert.deepEqual(read.data.presets, []);
    assert.equal(read.data.revision, '0');
    assert.equal(read.data.reservedSlots, 0);
  }

  // The generic persistent entry refuses a V2 configuration outright.
  assert.throws(() => createPersistentGameApplication({
    versions: versionsV2(),
    engine: createProductionFishingEngine(),
    storage: { files: memoryStore().files, lock: memoryLock() },
    storageDomain: 'cp1-generic',
    usage: 'AUTOMATED_TEST',
    clock: clockAt(pack.config.world.anchorRealMs),
    identity: identityProvider,
  }), /bound filter assembly/, 'generic V2 boot must refuse');

  // A V2 save port that is not the bound repository is refused by the constructor.
  assert.throws(() => createGameApplication({
    versions: versionsV2(),
    engine: createProductionFishingEngine(),
    save: unboundRepo(memoryStore(), { domain: 'cp1-generic' }),
    storageDomain: 'cp1-generic',
    usage: 'AUTOMATED_TEST',
    clock: clockAt(pack.config.world.anchorRealMs),
    identity: identityProvider,
  }), /bound filter assembly/, 'unbound V2 save port must refuse');

  // A pack verified under AUTOMATED_TEST cannot be served by a RELEASE label.
  const releaseAttempt = createFilterBoundPersistentApplication({
    versions: versionsV2(),
    engine: createProductionFishingEngine(),
    storageDomain: 'cp1-rel',
    usage: 'RELEASE',
    clock: clockAt(pack.config.world.anchorRealMs),
    identity: identityProvider,
    adapter: { physicalRoot: 'E:\\synthetic-host\\cp1-rel', files: memoryStore().files, domain: 'cp1-rel', lock: memoryLock() },
    controlled: { newRoot: 'E:\\synthetic-host\\cp1-rel' },
    expectedVersion: { ...V2_VERSION },
  });
  assert.equal(releaseAttempt.ok, false, 'RELEASE usage never assembles a V2 domain');
  if (!releaseAttempt.ok) assert.equal(releaseAttempt.error.code, 'CONFIG_INVALID');

  // The legacy V1 SIMULATOR entry keeps working untouched.
  const v1pack = v1Pack('SIMULATOR');
  const v1app = createPersistentGameApplication({
    versions: versionsV1('SIMULATOR'),
    engine: createProductionFishingEngine(),
    storage: { files: memoryStore().files, lock: memoryLock() },
    storageDomain: 'cp1-v1-generic',
    usage: 'SIMULATOR',
    clock: clockAt(v1pack.config.world.anchorRealMs),
    identity: identityProvider,
  });
  assert.equal(unwrap(await v1app.initialize()).state, 'RUNNING', 'V1 SIMULATOR still boots generically');
  resetFilterSaveBindingRegistry();
});

test('V01-7: save adoption layer — bound V2 writes/loads; unbound, cross-version and mutated candidates are refused', async () => {
  const pack = v2Pack('AUTOMATED_TEST');
  const store = memoryStore();
  const writer = makeBoundRepo(store, { domain: 'cp1-adopt' });
  assert.deepEqual(await writer.load(), { kind: 'EMPTY' });
  assert.equal((await writer.beginEpoch('epoch.cp1')).ok, true);
  const state = initializeState(pack.config, {
    playerId: 'player.cp1', saveEpoch: 'epoch.cp1', rootSeed: 89, at: pack.config.world.anchorRealMs,
  });
  assert.deepEqual(state.fishing.catchFilter, { nextVersion: '1', presets: [], active: { mode: 'OFF' } },
    'V2 initialization must reserve the filter structure');
  assert.deepEqual(await writer.commit(state, null), { kind: 'COMMITTED', revision: '1' });
  const loaded = await makeBoundRepo(store, { domain: 'cp1-adopt' }).load();
  assert.equal(loaded.kind, 'VALID');
  if (loaded.kind === 'VALID') {
    const adopted = loaded.state as typeof state;
    assert.deepEqual(adopted.fishing.catchFilter, { nextVersion: '1', presets: [], active: { mode: 'OFF' } });
  }

  // An unbound repository can never write a V2 candidate (a bare parameter is
  // not a credential) and blocks on V2-bearing slots when reading.
  const emptyStore = memoryStore();
  const unboundWriter = unboundRepo(emptyStore, { domain: 'cp1-adopt-denied', versions: versionsMixed(), usage: 'AUTOMATED_TEST' });
  assert.equal((await unboundWriter.beginEpoch('epoch.cp1')).ok, true);
  const deniedWrite = await unboundWriter.commit(state, null);
  assert.equal(deniedWrite.kind, 'FAILED', 'unbound V2 commit must fail');
  if (deniedWrite.kind === 'FAILED') assert.match(deniedWrite.detail, /DOMAIN_BINDING_REQUIRED/);
  const unboundRead = await unboundRepo(store, { domain: 'cp1-adopt', versions: versionsV2(), usage: 'AUTOMATED_TEST' }).load();
  assert.equal(unboundRead.kind, 'UNSUPPORTED', 'a V2 slot blocks an unbound domain');

  // A V1 candidate can never enter a bound V2 domain.
  const v1State = v1Initial();
  const deniedV1 = await makeBoundRepo(store, { domain: 'cp1-adopt', versions: versionsMixed() }).commit(v1State, '1');
  assert.equal(deniedV1.kind, 'FAILED', 'V1 must not be written into a bound V2 domain');

  // A mutated single version field is refused at adoption.
  const mutated = structuredClone(state);
  (mutated.version as { engineVersion: string }).engineVersion = 'engine.filter.9.9';
  const mutatedCommit = await makeBoundRepo(store, { domain: 'cp1-adopt', versions: versionsMixed() }).commit(mutated, '1');
  assert.equal(mutatedCommit.kind, 'FAILED', 'mutated triple must not adopt');
});
