import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConfigRawInput, ConfigValidation } from '@idle-fishing/contracts';
import { cloneJson, makePack } from './config-fixtures.ts';
import { inspectConfig, validateConfig } from '../../../packages/game-config/src/index.ts';

function issuesOf(result: ConfigValidation): readonly { path: string; code: string; severity: string }[] {
  return result.ok ? result.data.issues : result.error.issues;
}

test('CFG-T11k inspect and validate share one pipeline and return identical issues', () => {
  const pack = makePack();
  const raw: ConfigRawInput = { format: 'PARSED_PACK', pack };
  const validation = validateConfig(raw, 'DEVELOPMENT');
  const inspection = inspectConfig(raw, 'DEVELOPMENT');
  assert.deepEqual(inspection, issuesOf(validation));

  const broken = cloneJson(pack);
  broken.config.rods['rod.basic']!.statBonus.luck = '1';
  const brokenRaw: ConfigRawInput = { format: 'PARSED_PACK', pack: broken };
  assert.deepEqual(inspectConfig(brokenRaw, 'DEVELOPMENT'), issuesOf(validateConfig(brokenRaw, 'DEVELOPMENT')));
});

test('CFG-T11l warning-only packs return an immutable snapshot independent of the raw input', () => {
  const pack = makePack();
  const raw: ConfigRawInput = { format: 'PARSED_PACK', pack };
  const result = validateConfig(raw, 'DEVELOPMENT');
  assert.equal(result.ok, true);
  if (!result.ok) return;

  const snapshot = result.data.config;
  assert.equal(Object.isFrozen(snapshot), true);
  assert.equal(Object.isFrozen(snapshot.species), true);
  assert.throws(() => {
    (snapshot.economy as unknown as { minSaleGold: string }).minSaleGold = '2';
  }, TypeError);

  pack.config.economy.minSaleGold = '99';
  pack.config.rods['rod.basic']!.maxCastM = 999;
  assert.equal(result.data.config.economy.minSaleGold, '1');
  assert.equal(result.data.config.rods['rod.basic']!.maxCastM, 10);
});

test('CFG-T11m multiple errors are reported deterministically in path/code order', () => {
  const pack = makePack();
  pack.config.rods['rod.basic']!.statBonus.luck = '1';
  pack.config.offers['offer.special'] = {
    id: 'offer.special',
    item: { kind: 'ROD', id: 'rod.special' },
    priceGold: '10',
    condition: { type: 'ALL', children: [] },
    enabled: true,
  };
  const raw: ConfigRawInput = { format: 'PARSED_PACK', pack };
  const first = validateConfig(raw, 'DEVELOPMENT');
  const second = validateConfig(raw, 'DEVELOPMENT');
  assert.equal(first.ok, false);
  assert.deepEqual(issuesOf(first), issuesOf(second));

  const issues = issuesOf(first);
  for (let index = 1; index < issues.length; index += 1) {
    const previous = issues[index - 1]!;
    const current = issues[index]!;
    const ordered = previous.path < current.path || (previous.path === current.path && previous.code <= current.code);
    assert.equal(ordered, true, `issues must be sorted at index ${index}`);
  }
});

test('CFG-T11n failed validation never exposes a partial snapshot', () => {
  const pack = makePack();
  pack.config.initial.rodId = 'rod.missing';
  const result = validateConfig({ format: 'PARSED_PACK', pack }, 'DEVELOPMENT');
  assert.equal(result.ok, false);
  assert.equal('data' in result, false);
  if (result.ok) return;
  assert.equal(result.error.code, 'CONFIG_INVALID');
  assert.equal(result.error.retryable, false);
  assert.ok(result.error.issues.length > 0);
});
