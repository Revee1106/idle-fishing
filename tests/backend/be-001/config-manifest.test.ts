import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConfigValidation } from '@idle-fishing/contracts';
import { cloneJson, makePack, rawJson, rawParsed } from './config-fixtures.ts';
import {
  canonicalStringify,
  computeContentHash,
  SORTED_COLLECTION_KEYS,
  validateConfig,
} from '../../../packages/game-config/src/index.ts';

function issuesOf(result: ConfigValidation): readonly { path: string; code: string }[] {
  return result.ok ? result.data.issues : result.error.issues;
}

function hasIssue(result: ConfigValidation, code: string, pathPrefix?: string): boolean {
  return issuesOf(result).some((issue) => issue.code === code && (pathPrefix === undefined || issue.path.startsWith(pathPrefix)));
}

function reverseObjectKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reverseObjectKeys);
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(record).reverse()) out[key] = reverseObjectKeys(record[key]);
    return out;
  }
  return value;
}

test('CFG-T13a a complete pack covers the 22 sorted collections with matching hashes', () => {
  const pack = makePack();
  assert.equal(pack.manifest.collections.length, 22);
  assert.deepEqual(pack.manifest.collections.map((entry) => entry.collection), [...SORTED_COLLECTION_KEYS]);
  assert.equal(pack.manifest.contentHash, pack.config.contentHash);
  const result = validateConfig(rawParsed(pack), 'DEVELOPMENT');
  assert.equal(result.ok, true);
});

test('CFG-T13b tampered collection content fails digest and content hash checks', () => {
  const pack = makePack();
  pack.config.species['species.carp']!.baseActivity = 2;
  const result = validateConfig(rawParsed(pack), 'DEVELOPMENT');
  assert.equal(result.ok, false);
  assert.equal(hasIssue(result, 'COLLECTION_HASH_MISMATCH', '/manifest/collections'), true);
  assert.equal(hasIssue(result, 'CONTENT_HASH_MISMATCH', '/manifest/contentHash'), true);
  assert.equal(hasIssue(result, 'CONTENT_HASH_MISMATCH', '/config/contentHash'), true);
});

test('CFG-T13c collection count and completeness are enforced', () => {
  const countPack = makePack();
  countPack.manifest.collections = countPack.manifest.collections.map((entry, index) =>
    index === 0 ? { ...entry, count: 2 } : entry
  );
  const countResult = validateConfig(rawParsed(countPack), 'DEVELOPMENT');
  assert.equal(hasIssue(countResult, 'COLLECTION_COUNT_MISMATCH'), true);

  const missingPack = makePack();
  missingPack.manifest.collections = missingPack.manifest.collections.slice(0, 21);
  const missingResult = validateConfig(rawParsed(missingPack), 'DEVELOPMENT');
  assert.equal(hasIssue(missingResult, 'COLLECTION_MISSING'), true);
  assert.equal(hasIssue(missingResult, 'COLLECTION_COUNT'), true);

  const dupPack = makePack();
  dupPack.manifest.collections = dupPack.manifest.collections.map((entry, index) =>
    index === 1 ? { ...dupPack.manifest.collections[0]! } : entry
  );
  const dupResult = validateConfig(rawParsed(dupPack), 'DEVELOPMENT');
  assert.equal(hasIssue(dupResult, 'COLLECTION_DUPLICATE'), true);
  assert.equal(hasIssue(dupResult, 'COLLECTION_ORDER'), true);
});

test('CFG-T13d manifest/config version, experiment and contentHash consistency are enforced', () => {
  const versionPack = makePack();
  versionPack.manifest.version.configVersion = 'cfg.other';
  assert.equal(hasIssue(validateConfig(rawParsed(versionPack), 'DEVELOPMENT'), 'MANIFEST_VERSION_MISMATCH'), true);

  const experimentPack = makePack();
  experimentPack.manifest.experiment = false;
  assert.equal(hasIssue(validateConfig(rawParsed(experimentPack), 'DEVELOPMENT'), 'MANIFEST_EXPERIMENT_MISMATCH'), true);

  const hashPack = makePack();
  hashPack.manifest.contentHash = 'f'.repeat(64);
  const hashResult = validateConfig(rawParsed(hashPack), 'DEVELOPMENT');
  assert.equal(hasIssue(hashResult, 'CONTENT_HASH_MISMATCH', '/manifest/contentHash'), true);
  assert.equal(hasIssue(hashResult, 'CONTENT_HASH_MISMATCH', '/config/contentHash'), false);
});

test('CFG-T13e unsupported feature flags are rejected', () => {
  const pack = makePack({ enabledFeatures: ['P1_CLOUD_SYNC'] });
  const result = validateConfig(rawParsed(pack), 'DEVELOPMENT');
  assert.equal(result.ok, false);
  assert.equal(hasIssue(result, 'FEATURE_UNSUPPORTED', '/manifest/enabledFeatures'), true);
});

test('CFG-T14c object key order does not change the content hash; array order does', () => {
  const pack = makePack();
  const reorderedConfig = reverseObjectKeys(pack.config);
  const reorderedManifest = reverseObjectKeys(pack.manifest);
  const raw = {
    format: 'JSON_TEXT' as const,
    manifestJson: JSON.stringify(reorderedManifest),
    configJson: JSON.stringify(reorderedConfig),
  };
  const result = validateConfig(raw, 'DEVELOPMENT');
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(canonicalStringify(result.data.config), canonicalStringify(pack.config));

  const swapped = cloneJson(pack.manifest);
  swapped.collections = [swapped.collections[1]!, swapped.collections[0]!, ...swapped.collections.slice(2)];
  assert.notEqual(
    computeContentHash({ manifest: pack.manifest, config: pack.config }),
    computeContentHash({ manifest: swapped, config: pack.config })
  );
  assert.equal(hasIssue(validateConfig(rawParsed({ manifest: swapped, config: pack.config }), 'DEVELOPMENT'), 'COLLECTION_ORDER'), true);
});

test('CFG-T14d JSON_TEXT and PARSED_PACK agree on the same pack', () => {
  const pack = makePack();
  const fromJson = validateConfig(rawJson(pack), 'DEVELOPMENT');
  const fromParsed = validateConfig(rawParsed(pack), 'DEVELOPMENT');
  assert.equal(fromJson.ok, true);
  assert.equal(fromParsed.ok, true);
  if (!fromJson.ok || !fromParsed.ok) return;
  assert.equal(canonicalStringify(fromJson.data.config), canonicalStringify(fromParsed.data.config));
  assert.equal(canonicalStringify(fromJson.data.manifest), canonicalStringify(fromParsed.data.manifest));
});
