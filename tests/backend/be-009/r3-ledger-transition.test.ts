import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { GameState } from '@idle-fishing/contracts';
import { initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { recordGold } from '../../../packages/game-core/src/engine/gold.ts';
import { ThreeSlotSaveRepository } from '../../../packages/game-application/src/index.ts';
import { trimSaveHistory } from '../../../packages/game-application/src/save-retention.ts';
import { validateSaveTransition } from '../../../packages/game-application/src/save-validation.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { focusedEventConfig, runSettlement, terminalState } from '../be-007/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const domain = 'ledger-transition-r3';
const start = commandConfig().world.anchorRealMs;

async function bytes(path: string): Promise<[string, string][]> {
  const names = (await readdir(path)).sort();
  return Promise.all(names.map(async name =>
    [name, createHash('sha256').update(await readFile(join(path, name))).digest('hex')] as [string, string]));
}

async function fixture(t: test.TestContext) {
  const path = await mkdtemp(join(tmpdir(), 'be009-ledger-r3-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return { path, store: await openNodeStore(path) };
}

test('FR-006-R3-01: rewriting or dropping already-confirmed ledger entries is rejected', async t => {
  const { path, store } = await fixture(t);
  const config = commandConfig(raw => { raw.inventory.maxLedgerEntries = 50; });
  const versions = versionsFor(config);
  const state = initializeState(config, { playerId: 'ledger', saveEpoch: 'ledger.r3', rootSeed: 42, at: start });
  recordGold(state, { config, reason: 'EVENT', delta: 50n });
  recordGold(state, { config, reason: 'BAIT_BUY', delta: -30n });
  const repo = new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID });
  unwrap(await repo.beginEpoch(state.saveEpoch));
  assert.equal((await repo.commit(state, null)).kind, 'COMMITTED');
  const before = await bytes(path);

  const rewritten = structuredClone(state);
  rewritten.ledger[0].delta = '60';
  rewritten.ledger[0].balanceAfter = (BigInt(rewritten.ledger[0].balanceAfter) + 10n).toString();
  rewritten.ledger[1].delta = '-40';
  assert.equal((await new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID })
    .commit(rewritten, '1')).kind, 'FAILED');

  const dropped = structuredClone(state);
  dropped.ledger.splice(1, 1);
  assert.equal((await new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID })
    .commit(dropped, '1')).kind, 'FAILED');
  assert.deepEqual(await bytes(path), before);

  const appended = structuredClone(state);
  const next = (BigInt(state.gold) + 10n).toString();
  appended.gold = next;
  appended.stats.counts.goldIn = (BigInt(state.stats.counts.goldIn) + 10n).toString();
  appended.nextObjectSeq = '4';
  appended.ledger.push({ ...state.ledger[1], id: `${state.saveEpoch}:gold:3`, delta: '10', balanceAfter: next });
  assert.equal((await new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID })
    .commit(appended, '1')).kind, 'COMMITTED');
});

test('FR-006-R3-02: a legal prefix trim plus append keeps the suffix identity', async t => {
  const { store } = await fixture(t);
  const config = commandConfig(raw => { raw.inventory.maxLedgerEntries = 2; });
  const versions = versionsFor(config);
  const state = initializeState(config, { playerId: 'ledger', saveEpoch: 'ledger.trim', rootSeed: 42, at: start });
  recordGold(state, { config, reason: 'EVENT', delta: 50n });
  recordGold(state, { config, reason: 'BAIT_BUY', delta: -30n });
  assert.equal(state.ledger.length, 2);
  const repo = new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID });
  unwrap(await repo.beginEpoch(state.saveEpoch));
  assert.equal((await repo.commit(state, null)).kind, 'COMMITTED');
  const candidate = structuredClone(state);
  const next = (BigInt(state.gold) + 10n).toString();
  candidate.gold = next;
  candidate.stats.counts.goldIn = (BigInt(state.stats.counts.goldIn) + 10n).toString();
  candidate.nextObjectSeq = '4';
  candidate.ledger.push({ ...state.ledger[1], id: `${state.saveEpoch}:gold:3`, delta: '10', balanceAfter: next });
  trimSaveHistory(candidate, config);
  assert.deepEqual(candidate.ledger.map(entry => entry.id), [`${state.saveEpoch}:gold:2`, `${state.saveEpoch}:gold:3`]);
  assert.equal((await new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID })
    .commit(candidate, '1')).kind, 'COMMITTED');
});

test('FR-008-R3-01: archive transition builds the retained reference set once', () => {
  const config = focusedEventConfig([], () => {});
  const first = runSettlement(terminalState(config, { outcome: 'SUCCESS', weightG: 100 }), config).state;
  const sample = structuredClone(Object.values(first.archives)[0]);
  sample.flags = { firstSpecies: false, firstRegion: false, firstColor: false, newRecord: false };
  const before = structuredClone(first) as GameState;
  for (let index = 0; index < 300; index += 1) {
    const archive = structuredClone(sample);
    archive.id = `historical.archive.${index}`;
    archive.fish.id = `historical.fish.${index}`;
    before.archives[archive.id] = archive;
  }
  const after = structuredClone(before);
  trimSaveHistory(after, config);
  const reports = after.reports;
  let builds = 0;
  Object.defineProperty(after, 'reports', {
    configurable: true, enumerable: true,
    get() { builds += 1; return reports; },
  });
  validateSaveTransition(before, after);
  Object.defineProperty(after, 'reports', { value: reports, enumerable: true });
  assert.equal(builds, 1, 'removed archives must share one reference snapshot');
});
