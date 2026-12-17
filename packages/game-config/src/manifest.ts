/**
 * ConfigManifest, 22 collection digests, canonical content hash and legacy
 * ruleset mapping (doc 16 §10.1–10.2), rework 01.
 *
 * Formal runtime constants are module-private frozen records queried through
 * pure functions; no mutable Map/Set is exported.
 */
import type {
  ConfigCollectionDigest,
  ConfigCollectionKey,
  ConfigIssue,
  ConfigManifest,
  GameConfig,
  Version,
} from '@idle-fishing/contracts';
import { canonicalStringify, sha256HexCanonical } from './canonical.ts';
import { compareUtf16, hasOwn, makeIssue, pointer } from './util.ts';

export const CONFIG_COLLECTION_KEYS: readonly ConfigCollectionKey[] = Object.freeze([
  'rules', 'rods', 'lines', 'baits', 'regions', 'positions',
  'populations', 'species', 'weather', 'environment', 'events',
  'pity', 'discoveries', 'achievements', 'rewards', 'offers',
  'warehouse', 'slots', 'tanks', 'cosmetics', 'world', 'initial',
] as ConfigCollectionKey[]);

/** Canonical UTF-16 order required by the manifest. */
export const SORTED_COLLECTION_KEYS: readonly ConfigCollectionKey[] = Object.freeze(
  [...CONFIG_COLLECTION_KEYS].sort(compareUtf16)
);

const RULES_SLICE_KEYS = [
  'attributes', 'admission', 'timing', 'probability', 'capture', 'growth',
  'economy', 'offline', 'ads', 'persistence', 'inventory',
] as const;

export const SUPPORTED_SCHEMA_VERSIONS: readonly number[] = Object.freeze([1, 2]);

/**
 * Stage 1 V2 identity (doc 24 §1). A schemaVersion 2 pack is accepted only
 * with this exact triple, pack id, feature set, experiment flag and limits.
 * Usage is dispatched separately by ConfigApi (DEVELOPMENT / AUTOMATED_TEST).
 */
export const V2_IDENTITY = Object.freeze({
  schemaVersion: 2,
  configVersion: 'if.filter.0.1.0',
  engineVersion: 'engine.filter.0.1',
  contentPackId: 'pack.if.filter.dev',
  enabledFeatures: Object.freeze(['catch-filter-v1']),
  catchFilterLimits: Object.freeze({ maxPresets: 6, maxRules: 8, maxBodyBytes: 4096 }),
});


/**
 * P0 feature whitelist. The v0.3 design defines no P0 feature IDs; until the
 * design publishes one, no feature flag may be active.
 */
const P0_ENABLED_FEATURES: readonly string[] = Object.freeze([]);

/**
 * Formal runtime legacy mapping. Until the design publishes approved historical
 * identifiers this table is intentionally empty; fixture mappings are injected
 * only through the isolated non-release testing entry point.
 */
const FORMAL_LEGACY_RULESETS: Readonly<Record<string, string>> = Object.freeze(Object.create(null) as Record<string, string>);

export function resolveFormalLegacyRuleset(legacyRulesetVersion: string): string | undefined {
  return hasOwn(FORMAL_LEGACY_RULESETS, legacyRulesetVersion) ? FORMAL_LEGACY_RULESETS[legacyRulesetVersion] : undefined;
}

export type LegacyRulesetLookup = (legacyRulesetVersion: string) => string | undefined;

export function isEnabledFeature(feature: string): boolean {
  return P0_ENABLED_FEATURES.includes(feature);
}

export function isSupportedSchemaVersion(schemaVersion: number): boolean {
  return SUPPORTED_SCHEMA_VERSIONS.includes(schemaVersion);
}

export interface CollectionSlice {
  readonly value: unknown;
  readonly count: number;
}

export function collectionSlice(config: GameConfig, key: ConfigCollectionKey): CollectionSlice {
  if (key === 'rules') {
    const slice: Record<string, unknown> = {};
    for (const ruleKey of RULES_SLICE_KEYS) slice[ruleKey] = (config as unknown as Record<string, unknown>)[ruleKey];
    return { value: slice, count: 1 };
  }
  if (key === 'world') return { value: config.world, count: 1 };
  if (key === 'initial') return { value: config.initial, count: 1 };
  const dict = (config as unknown as Record<string, unknown>)[key];
  const count = typeof dict === 'object' && dict !== null && !Array.isArray(dict) ? Object.keys(dict).length : 0;
  return { value: dict, count };
}

export function computeCollectionDigests(config: GameConfig): ConfigCollectionDigest[] {
  return SORTED_COLLECTION_KEYS.map((collection) => {
    const slice = collectionSlice(config, collection);
    return { collection, count: slice.count, sha256: sha256HexCanonical(slice.value) };
  });
}

function omitKey<T extends object>(value: T, key: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const entry of Object.keys(value)) {
    if (entry !== key) out[entry] = (value as Record<string, unknown>)[entry];
  }
  return out;
}

export interface PackData {
  readonly manifest: ConfigManifest;
  readonly config: GameConfig;
}

/** sha256(canonical({manifest w/o contentHash, config w/o contentHash})). */
export function computeContentHash(pack: PackData): string {
  return sha256HexCanonical({
    manifest: omitKey(pack.manifest, 'contentHash'),
    config: omitKey(pack.config, 'contentHash'),
  });
}

export function sameVersion(a: Version, b: Version): boolean {
  return (
    a.schemaVersion === b.schemaVersion &&
    a.configVersion === b.configVersion &&
    a.engineVersion === b.engineVersion
  );
}

/** Structured key: JSON.stringify of the triple (no delimiter collisions). */
export function versionKey(version: Version): string {
  return JSON.stringify([String(version.schemaVersion), version.configVersion, version.engineVersion]);
}

export function canonicalPackText(pack: PackData): string {
  return canonicalStringify({ manifest: omitKey(pack.manifest, 'contentHash'), config: omitKey(pack.config, 'contentHash') });
}

/** Structural checks that require both manifest and config shapes to be valid. */
export function validateManifestConsistency(
  pack: PackData,
  issues: ConfigIssue[],
  legacyLookup: LegacyRulesetLookup = resolveFormalLegacyRuleset
): void {
  const { manifest, config } = pack;

  if (!isSupportedSchemaVersion(config.version.schemaVersion)) {
    issues.push(
      makeIssue(
        pointer('/config', 'version', 'schemaVersion'),
        'VERSION_UNSUPPORTED',
        `schemaVersion ${config.version.schemaVersion} is not supported`
      )
    );
  }
  for (const field of ['schemaVersion', 'configVersion', 'engineVersion'] as const) {
    if (manifest.version[field] !== config.version[field]) {
      issues.push(
        makeIssue(
          pointer('/manifest', 'version', field),
          'MANIFEST_VERSION_MISMATCH',
          `manifest.version.${field} must equal config.version.${field}`
        )
      );
    }
  }
  if (manifest.experiment !== config.experiment) {
    issues.push(makeIssue('/manifest/experiment', 'MANIFEST_EXPERIMENT_MISMATCH', 'manifest.experiment must equal config.experiment'));
  }

  const schemaVersion = config.version.schemaVersion;
  if (schemaVersion === 2) {
    // Stage 1: the V2 triple, pack id, experiment flag, feature set, absence
    // of a legacy mapping and the exact filter limits are fixed as one identity.
    if (config.version.configVersion !== V2_IDENTITY.configVersion) {
      issues.push(makeIssue(pointer('/config', 'version', 'configVersion'), 'VERSION_UNSUPPORTED',
        `schemaVersion 2 requires configVersion ${V2_IDENTITY.configVersion}`));
    }
    if (config.version.engineVersion !== V2_IDENTITY.engineVersion) {
      issues.push(makeIssue(pointer('/config', 'version', 'engineVersion'), 'VERSION_UNSUPPORTED',
        `schemaVersion 2 requires engineVersion ${V2_IDENTITY.engineVersion}`));
    }
    if (manifest.contentPackId !== V2_IDENTITY.contentPackId) {
      issues.push(makeIssue('/manifest/contentPackId', 'CFG_V2_PACK_ID',
        `schemaVersion 2 requires contentPackId ${V2_IDENTITY.contentPackId}`));
    }
    if (manifest.experiment !== true || config.experiment !== true) {
      issues.push(makeIssue('/manifest/experiment', 'CFG_V2_EXPERIMENT', 'schemaVersion 2 requires experiment=true'));
    }
    if (manifest.enabledFeatures.length !== V2_IDENTITY.enabledFeatures.length ||
        manifest.enabledFeatures.some((feature, index) => feature !== V2_IDENTITY.enabledFeatures[index])) {
      issues.push(makeIssue('/manifest/enabledFeatures', 'CFG_V2_FEATURES',
        `schemaVersion 2 requires enabledFeatures [${V2_IDENTITY.enabledFeatures.join(',')}]`));
    }
    const limits = config.inventory.catchFilterLimits;
    const expected = V2_IDENTITY.catchFilterLimits;
    if (limits === undefined) {
      issues.push(makeIssue(pointer('/config', 'inventory', 'catchFilterLimits'), 'CFG_V2_LIMITS',
        'schemaVersion 2 requires inventory.catchFilterLimits'));
    } else if (limits.maxPresets !== expected.maxPresets || limits.maxRules !== expected.maxRules ||
        limits.maxBodyBytes !== expected.maxBodyBytes) {
      issues.push(makeIssue(pointer('/config', 'inventory', 'catchFilterLimits'), 'CFG_V2_LIMITS',
        `catchFilterLimits must be {${expected.maxPresets},${expected.maxRules},${expected.maxBodyBytes}}`));
    }
  } else {
    for (let index = 0; index < manifest.enabledFeatures.length; index += 1) {
      const feature = manifest.enabledFeatures[index]!;
      if (!isEnabledFeature(feature)) {
        issues.push(
          makeIssue(pointer('/manifest', 'enabledFeatures', index), 'FEATURE_UNSUPPORTED', `feature ${feature} is not enabled in P0`)
        );
      }
    }
    if (config.inventory.catchFilterLimits !== undefined) {
      issues.push(makeIssue(pointer('/config', 'inventory', 'catchFilterLimits'), 'CFG_V1_FILTER_LIMITS',
        'V1 configuration must not declare catchFilterLimits'));
    }
  }


  if (manifest.legacyRulesetVersion !== undefined) {
    if (schemaVersion === 2) {
      issues.push(makeIssue('/manifest/legacyRulesetVersion', 'CFG_V2_LEGACY',
        'schemaVersion 2 never registers legacyRulesetVersion'));
    } else {
      const mapped = legacyLookup(manifest.legacyRulesetVersion);
      if (mapped === undefined) {
        issues.push(
          makeIssue('/manifest/legacyRulesetVersion', 'LEGACY_RULESET_UNMAPPED', `no explicit mapping for ${manifest.legacyRulesetVersion}`)
        );
      } else if (mapped !== config.version.engineVersion) {
        issues.push(
          makeIssue(
            '/manifest/legacyRulesetVersion',
            'LEGACY_RULESET_MISMATCH',
            `legacy ruleset maps to ${mapped}, not ${config.version.engineVersion}`
          )
        );
      }
    }
  }

  const expected = computeCollectionDigests(config);
  const actual = manifest.collections;
  const seen = new Set<string>();
  for (let index = 0; index < actual.length; index += 1) {
    const entry = actual[index]!;
    const key = entry.collection;
    if (seen.has(key)) {
      issues.push(makeIssue(pointer('/manifest', 'collections', index, 'collection'), 'COLLECTION_DUPLICATE', `duplicate collection ${key}`));
    }
    seen.add(key);
    if (index < SORTED_COLLECTION_KEYS.length && key !== SORTED_COLLECTION_KEYS[index]) {
      issues.push(
        makeIssue(pointer('/manifest', 'collections', index, 'collection'), 'COLLECTION_ORDER', `expected ${SORTED_COLLECTION_KEYS[index]} at index ${index}`)
      );
    }
  }
  for (const key of SORTED_COLLECTION_KEYS) {
    if (!seen.has(key)) issues.push(makeIssue('/manifest/collections', 'COLLECTION_MISSING', `missing collection ${key}`));
  }
  if (actual.length !== SORTED_COLLECTION_KEYS.length) {
    issues.push(
      makeIssue('/manifest/collections', 'COLLECTION_COUNT', `expected ${SORTED_COLLECTION_KEYS.length} collections, got ${actual.length}`)
    );
  }

  const expectedByKey = new Map(expected.map((entry) => [entry.collection, entry] as const));
  for (let index = 0; index < actual.length; index += 1) {
    const entry = actual[index]!;
    const target = expectedByKey.get(entry.collection);
    if (target === undefined) continue;
    if (entry.count !== target.count) {
      issues.push(
        makeIssue(pointer('/manifest', 'collections', index, 'count'), 'COLLECTION_COUNT_MISMATCH', `expected count ${target.count}`)
      );
    }
    if (entry.sha256 !== target.sha256) {
      issues.push(
        makeIssue(pointer('/manifest', 'collections', index, 'sha256'), 'COLLECTION_HASH_MISMATCH', 'collection digest mismatch')
      );
    }
  }

  const computed = computeContentHash(pack);
  if (manifest.contentHash !== computed) {
    issues.push(makeIssue('/manifest/contentHash', 'CONTENT_HASH_MISMATCH', 'manifest.contentHash does not match computed contentHash'));
  }
  if (config.contentHash !== computed) {
    issues.push(makeIssue('/config/contentHash', 'CONTENT_HASH_MISMATCH', 'config.contentHash does not match computed contentHash'));
  }
}
