import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConfigUsage, ConfigValidation } from '@idle-fishing/contracts';
import { cloneJson, makePack, rawParsed, sealConfig } from './config-fixtures.ts';
import { ConfigVersionResolver, validateConfig } from '../../../packages/game-config/src/index.ts';

function hasIssue(result: ConfigValidation, code: string): boolean {
  const issues = result.ok ? result.data.issues : result.error.issues;
  return issues.some((issue) => issue.code === code);
}

function validatedPack(experiment: boolean, options: { legacyRulesetVersion?: string } = {}) {
  const pack = makePack({ experiment, ...options });
  const result = validateConfig(rawParsed(pack), experiment ? 'DEVELOPMENT' : 'RELEASE');
  assert.equal(result.ok, true, experiment ? 'experimental pack must validate for development' : 'formal pack must validate for release');
  if (!result.ok) throw new Error('unreachable');
  return result.data;
}

test('CFG-T11h experiment packs are allowed for non-release usages and rejected for RELEASE', () => {
  const pack = makePack();
  const usages: ConfigUsage[] = ['AUTOMATED_TEST', 'SIMULATOR', 'DEVELOPMENT'];
  for (const usage of usages) {
    const result = validateConfig(rawParsed(pack), usage);
    assert.equal(result.ok, true, usage);
    if (result.ok) {
      assert.equal(result.data.issues.some((issue) => issue.code === 'CFG_WARN_EXPERIMENT_PACK'), true);
    }
  }
  const release = validateConfig(rawParsed(pack), 'RELEASE');
  assert.equal(release.ok, false);
  assert.equal(hasIssue(release, 'CFG_RELEASE_EXPERIMENT'), true);
});

test('CFG-T11i formal packs pass every usage without an experiment warning', () => {
  const pack = makePack({ experiment: false });
  for (const usage of ['AUTOMATED_TEST', 'SIMULATOR', 'DEVELOPMENT', 'RELEASE'] as ConfigUsage[]) {
    const result = validateConfig(rawParsed(pack), usage);
    assert.equal(result.ok, true, usage);
    if (result.ok) assert.equal(result.data.issues.some((issue) => issue.code === 'CFG_WARN_EXPERIMENT_PACK'), false);
  }
});

test('CFG-T12a VersionResolver matches the exact triple and never falls back', () => {
  const pack = validatedPack(false);
  const resolver = new ConfigVersionResolver('RELEASE');
  const registered = resolver.register(pack);
  assert.equal(registered.ok, true);
  const exact = resolver.get(pack.manifest.version);
  assert.equal(exact, pack.config);
  const missing = resolver.get({ ...pack.manifest.version, engineVersion: 'engine.other' });
  assert.equal(missing, undefined);
  assert.equal(resolver.current(), pack.config);
  assert.equal(resolver.getManifest(), pack.manifest);
  assert.equal(resolver.getManifest({ ...pack.manifest.version, schemaVersion: 2 }), undefined);
});

test('CFG-T12b the same version triple cannot map to different content', () => {
  const first = validatedPack(false);
  const alternate = cloneJson(makePack({ experiment: false }));
  alternate.config.species['species.carp']!.baseActivity = 2;
  const resealed = sealConfig(alternate.config, { experiment: false });
  const secondResult = validateConfig(rawParsed(resealed), 'RELEASE');
  assert.equal(secondResult.ok, true);
  if (!secondResult.ok) return;
  assert.notEqual(first.manifest.contentHash, secondResult.data.manifest.contentHash);

  const resolver = new ConfigVersionResolver('RELEASE');
  assert.equal(resolver.register(first).ok, true);
  const conflict = resolver.register(secondResult.data);
  assert.equal(conflict.ok, false);
  if (!conflict.ok) assert.equal(conflict.error.code, 'CONFIG_INVALID');
  assert.equal(resolver.size(), 1);
});

test('CFG-T15a a RELEASE resolver refuses experimental packs including history', () => {
  const experimental = makePack({ experiment: true });
  const validated = validateConfig(rawParsed(experimental), 'DEVELOPMENT');
  assert.equal(validated.ok, true);
  if (!validated.ok) return;
  const releaseResolver = new ConfigVersionResolver('RELEASE');
  const rejected = releaseResolver.register(validated.data);
  assert.equal(rejected.ok, false);
  if (!rejected.ok) assert.equal(rejected.error.code, 'CONFIG_INVALID');
  assert.equal(releaseResolver.size(), 0);

  const devResolver = new ConfigVersionResolver('DEVELOPMENT');
  assert.equal(devResolver.register(validated.data).ok, true);
});

test('CFG-T15b legacy ruleset versions require an explicit exact mapping', () => {
  const mapped = makePack({ experiment: false, legacyRulesetVersion: 'legacy.ruleset.v0.2' });
  assert.equal(validateConfig(rawParsed(mapped), 'RELEASE').ok, true);

  const unmapped = makePack({ experiment: false, legacyRulesetVersion: 'legacy.ruleset.unknown' });
  const unmappedResult = validateConfig(rawParsed(unmapped), 'RELEASE');
  assert.equal(unmappedResult.ok, false);
  assert.equal(hasIssue(unmappedResult, 'LEGACY_RULESET_UNMAPPED'), true);

  const mismatched = makePack({ experiment: false, legacyRulesetVersion: 'legacy.ruleset.v0.2', engineVersion: 'engine.v0.4' });
  const mismatchedResult = validateConfig(rawParsed(mismatched), 'RELEASE');
  assert.equal(mismatchedResult.ok, false);
  assert.equal(hasIssue(mismatchedResult, 'LEGACY_RULESET_MISMATCH'), true);
});

test('CFG-T15c business day timezone is fixed to UTC+8 (480)', () => {
  const pack = cloneJson(makePack({ experiment: false }));
  pack.config.ads.quotaTimezoneOffsetMinutes = 0;
  const resealed = sealConfig(pack.config, { experiment: false });
  const result = validateConfig(rawParsed(resealed), 'RELEASE');
  assert.equal(result.ok, false);
  assert.equal(hasIssue(result, 'CFG08_TIMEZONE'), true);
});

test('CFG-T11j unknown schema versions are rejected and never resolved', () => {
  const pack = cloneJson(makePack({ experiment: false }));
  pack.config.version.schemaVersion = 2;
  const resealed = sealConfig(pack.config, { experiment: false });
  const result = validateConfig(rawParsed(resealed), 'RELEASE');
  assert.equal(result.ok, false);
  assert.equal(hasIssue(result, 'VERSION_UNSUPPORTED'), true);

  const resolver = new ConfigVersionResolver('RELEASE');
  assert.equal(resolver.get({ schemaVersion: 2, configVersion: 'cfg.v0.3.0', engineVersion: 'engine.v0.3' }), undefined);
});
