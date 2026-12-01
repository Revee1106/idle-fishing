import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConfigRawInput, ConfigUsage, ConfigValidation, GameConfig } from '@idle-fishing/contracts';
import { cloneJson, makePack, rawJson } from './config-fixtures.ts';
import { validateConfig } from '../../../packages/game-config/src/index.ts';

function rawWith(mutate: (config: GameConfig) => void): ConfigRawInput {
  const pack = makePack();
  const config = cloneJson(pack.config);
  mutate(config);
  return { format: 'PARSED_PACK', pack: { manifest: pack.manifest, config } };
}

function issuesOf(result: ConfigValidation): readonly { path: string; code: string; severity: string }[] {
  return result.ok ? result.data.issues : result.error.issues;
}

function hasIssue(result: ConfigValidation, code: string, pathPrefix?: string): boolean {
  return issuesOf(result).some((issue) => issue.code === code && (pathPrefix === undefined || issue.path.startsWith(pathPrefix)));
}

test('CFG-T11a unknown fields are rejected with JSON Pointer paths', () => {
  const raw = rawWith((config) => {
    (config as unknown as Record<string, unknown>)['extraField'] = 1;
  });
  const result = validateConfig(raw, 'DEVELOPMENT');
  assert.equal(result.ok, false);
  assert.equal(hasIssue(result, 'SCHEMA_UNKNOWN_FIELD', '/config/extraField'), true);
});

test('CFG-T11b missing required fields are rejected without defaulting', () => {
  const raw = rawWith((config) => {
    delete (config.initial as unknown as Record<string, unknown>)['gold'];
  });
  const result = validateConfig(raw, 'DEVELOPMENT');
  assert.equal(result.ok, false);
  assert.equal(hasIssue(result, 'SCHEMA_REQUIRED', '/config/initial/gold'), true);
});

test('CFG-T11c discriminated unions reject mixed variants and unknown tags', () => {
  const mixed = rawWith((config) => {
    (config.rods['rod.basic'] as unknown as Record<string, unknown>)['useCondition'] = {
      type: 'LEVEL',
      min: '1',
      children: [],
    };
  });
  const mixedResult = validateConfig(mixed, 'DEVELOPMENT');
  assert.equal(mixedResult.ok, false);
  assert.equal(hasIssue(mixedResult, 'SCHEMA_UNKNOWN_FIELD'), true);

  const unknownTag = rawWith((config) => {
    (config.rods['rod.basic'] as unknown as Record<string, unknown>)['useCondition'] = { type: 'NOPE' };
  });
  const unknownResult = validateConfig(unknownTag, 'DEVELOPMENT');
  assert.equal(unknownResult.ok, false);
  assert.equal(hasIssue(unknownResult, 'SCHEMA_UNION_TAG'), true);
});

test('CFG-T11d non-canonical Nat, negative durations and unsafe numbers are rejected', () => {
  const natRaw = rawWith((config) => {
    (config.economy as unknown as Record<string, unknown>)['freeResetMaxLevel'] = '01';
  });
  const natResult = validateConfig(natRaw, 'DEVELOPMENT');
  assert.equal(natResult.ok, false);
  assert.equal(hasIssue(natResult, 'NAT_INVALID'), true);

  const negative = rawWith((config) => {
    (config.timing.cast as unknown as Record<string, unknown>)['maxActiveMs'] = -1;
  });
  const negativeResult = validateConfig(negative, 'DEVELOPMENT');
  assert.equal(negativeResult.ok, false);
  assert.equal(hasIssue(negativeResult, 'SCHEMA_NUMBER', '/config/timing/cast/maxActiveMs'), true);

  const unsafe = rawWith((config) => {
    (config.world as unknown as Record<string, unknown>)['anchorRealMs'] = Number.MAX_SAFE_INTEGER + 2;
  });
  const unsafeResult = validateConfig(unsafe, 'DEVELOPMENT');
  assert.equal(unsafeResult.ok, false);
  assert.equal(hasIssue(unsafeResult, 'SCHEMA_NUMBER', '/config/world/anchorRealMs'), true);
});

test('CFG-T11e forbidden dictionary keys are rejected', () => {
  const raw = rawWith((config) => {
    (config.baits as unknown as Record<string, unknown>)['constructor'] = cloneJson(config.baits['bait.free']);
  });
  const result = validateConfig(raw, 'DEVELOPMENT');
  assert.equal(result.ok, false);
  assert.equal(hasIssue(result, 'FORBIDDEN_KEY', '/config/baits/constructor'), true);
});

test('CFG-T11f malformed raw input, JSON errors and invalid usage are reported', () => {
  const malformed = validateConfig({ format: 'JSON_TEXT', manifestJson: '{"a":', configJson: '{}' }, 'DEVELOPMENT');
  assert.equal(malformed.ok, false);
  assert.equal(hasIssue(malformed, 'JSON_PARSE'), true);

  const unknownFormat = validateConfig({ format: 'OTHER' } as unknown as ConfigRawInput, 'DEVELOPMENT');
  assert.equal(unknownFormat.ok, false);
  assert.equal(hasIssue(unknownFormat, 'RAW_FORMAT'), true);

  const badUsage = validateConfig(rawJson(makePack()), 'PRODUCTION' as unknown as ConfigUsage);
  assert.equal(badUsage.ok, false);
  assert.equal(hasIssue(badUsage, 'USAGE_INVALID'), true);
});

test('CFG-T14a duplicate keys in JSON_TEXT are rejected before object construction', () => {
  const pack = makePack();
  const configJson = JSON.stringify(pack.config);
  const duplicated = configJson.replace('{', '{"experiment":true,');
  const result = validateConfig(
    { format: 'JSON_TEXT', manifestJson: JSON.stringify(pack.manifest), configJson: duplicated },
    'DEVELOPMENT'
  );
  assert.equal(result.ok, false);
  assert.equal(hasIssue(result, 'JSON_DUPLICATE_KEY', '/configJson/experiment'), true);
});

test('CFG-T14b PARSED_PACK cannot detect keys lost before parsing (documented boundary)', () => {
  const pack = makePack();
  const configJson = JSON.stringify(pack.config).replace('{', '{"experiment":true,');
  const collapsed = JSON.parse(configJson) as GameConfig;
  const result = validateConfig(
    { format: 'PARSED_PACK', pack: { manifest: cloneJson(pack.manifest), config: collapsed } },
    'DEVELOPMENT'
  );
  assert.equal(result.ok, true);
  assert.equal(hasIssue(result, 'JSON_DUPLICATE_KEY'), false);
});

test('CFG-T11g a complete valid experimental pack passes development usage', () => {
  const result = validateConfig(rawJson(makePack()), 'DEVELOPMENT');
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const warning = result.data.issues.find((issue) => issue.code === 'CFG_WARN_EXPERIMENT_PACK');
  assert.ok(warning !== undefined, 'experimental pack should carry a warning');
  assert.equal(warning!.severity, 'WARNING');
});
