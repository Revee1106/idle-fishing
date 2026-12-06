import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { GameState } from '@idle-fishing/contracts';
import { initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { recordGold, trimLedger } from '../../../packages/game-core/src/engine/gold.ts';
import { ThreeSlotSaveRepository, validateSaveState } from '../../../packages/game-application/src/index.ts';
import { commandConfig, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

function chainValid(state: GameState): boolean {
  for (let index = 1; index < state.ledger.length; index += 1) {
    const previous = state.ledger[index - 1];
    const entry = state.ledger[index];
    if (entry.at < previous.at || BigInt(previous.balanceAfter) + BigInt(entry.delta) !== BigInt(entry.balanceAfter)) return false;
  }
  return state.ledger.length === 0 || state.ledger[state.ledger.length - 1].balanceAfter === state.gold;
}

test('LEDGER-T01: same-millisecond entries trim as a continuous suffix', () => {
  const config = commandConfig(raw => { raw.inventory.maxLedgerEntries = 3; });
  const state = initializeState(config, {
    playerId: 'ledger.player', saveEpoch: 'ledger.epoch', at: config.world.anchorRealMs, rootSeed: 42,
  });
  for (let index = 0; index < 12; index += 1) {
    recordGold(state, { delta: 1n, reason: 'EVENT', config });
  }
  assert.equal(state.ledger.length, 3);
  assert.ok(chainValid(state), JSON.stringify(state.ledger));
  assert.deepEqual(state.ledger.map(entry => entry.id.slice(-2)), ['10', '11', '12']);
  assert.equal(state.ledger[2].balanceAfter, state.gold);
  assert.equal(validateSaveState(state, versionsFor(config)).ok, true);
  const tampered = structuredClone(state);
  tampered.ledger[1].balanceAfter = (BigInt(tampered.ledger[1].balanceAfter) + 1n).toString();
  assert.equal(validateSaveState(tampered, versionsFor(config)).ok, false);
});

test('LEDGER-T02: a retained tail that does not close at the current balance is rejected on commit', async t => {
  const config = commandConfig();
  const state = initializeState(config, {
    playerId: 'ledger.player', saveEpoch: 'ledger.epoch', at: config.world.anchorRealMs, rootSeed: 42,
  });
  recordGold(state, { delta: 100n, reason: 'EVENT', config });
  recordGold(state, { delta: -40n, reason: 'BAIT_BUY', config });
  assert.ok(chainValid(state));
  const candidate = structuredClone(state);
  candidate.ledger[candidate.ledger.length - 1].balanceAfter =
    (BigInt(candidate.gold) + 100n).toString();
  assert.equal(validateSaveState(candidate, versionsFor(config)).ok, false);
  const path = await mkdtemp(join(tmpdir(), 'be009-ledger-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const storage = await openNodeStore(path);
  const repo = () => new ThreeSlotSaveRepository({ ...storage, domain: 'ledger', versions: versionsFor(config), newId: randomUUID });
  const writer = repo();
  assert.equal((await writer.beginEpoch(state.saveEpoch)).ok, true);
  assert.equal((await writer.commit(state, null)).kind, 'COMMITTED');
  const loaded = await repo().load();
  assert.equal(loaded.kind, 'VALID');
  const before = await Promise.all([storage.files.read('save_slot_0.json'), storage.files.read('save_slot_1.json'), storage.files.read('save_slot_2.json')]);
  const rejected = await repo().commit(candidate, '1');
  assert.equal(rejected.kind, 'FAILED');
  const after = await Promise.all([storage.files.read('save_slot_0.json'), storage.files.read('save_slot_1.json'), storage.files.read('save_slot_2.json')]);
  assert.deepEqual(after, before);
  const intact = await repo().load();
  assert.equal(intact.kind, 'VALID');
  assert.deepEqual((intact.state as GameState).ledger, state.ledger);
});
