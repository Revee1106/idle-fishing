import assert from 'node:assert/strict';
import type { ConfigUsage, GameConfig } from '@idle-fishing/contracts';
import { validateConfig } from '../../../packages/game-config/src/index.ts';
import { rawJson, sealConfig } from '../be-001/config-fixtures.ts';

export const usages = ['RELEASE', 'AUTOMATED_TEST', 'SIMULATOR', 'DEVELOPMENT'] as const;

export function validatePack(config: GameConfig, usage: ConfigUsage = 'RELEASE') {
  return validateConfig(rawJson(sealConfig(config)), usage);
}

export function invalidPack(config: GameConfig, usage?: ConfigUsage) {
  const result = validatePack(config, usage);
  assert.equal(result.ok, false, 'unsafe RELEASE configuration yielded a usable snapshot');
  assert.equal('data' in result, false);
  assert.equal(result.error.code, 'CONFIG_INVALID');
  return result.error.issues;
}
