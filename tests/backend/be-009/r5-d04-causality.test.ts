import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { ConfigSnapshot, GameState } from '@idle-fishing/contracts';
import { ThreeSlotSaveRepository } from '../../../packages/game-application/src/index.ts';
import {
  generationPath, historyPath, makeEnvelope, slots, writeMetadata, writeReadBack,
} from '../../../packages/game-application/src/save-format.ts';
import { validateSaveState } from '../../../packages/game-application/src/save-validation.ts';
import { canonicalStringify } from '../../../packages/game-config/src/index.ts';
import { initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { recordGold } from '../../../packages/game-core/src/engine/gold.ts';
import { commandConfig, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

/**
 * BE-009-R5 causal attribution for the BE-009-D04 legacy boundary. Every
 * observable anomaly must be explained by the frozen R1 trim
 * (7dbb21b13ec333242cce7400554e3ebe568b568b): same-millisecond sorting is
 * explained by the writer's `(at, id)` sort; an interior balance break only by
 * a dropped identifier created between its neighbours; a retained detail that
 * does not close at the current balance only by dropped identifiers created
 * after the last retained one. Combinations are accepted only when each part
 * is explainable.
 */
const domain = 'r5-d04-causality';

function config(limit: number): ConfigSnapshot {
  return commandConfig(raw => { raw.inventory.maxLedgerEntries = limit; });
}

function fresh(cfg: ConfigSnapshot, nextSeq?: string): GameState {
  const state = initializeState(cfg, { playerId: 'r5', saveEpoch: 'r5.epoch', rootSeed: 42, at: cfg.world.anchorRealMs });
  if (nextSeq !== undefined) state.nextObjectSeq = nextSeq;
  return state;
}

/** Frozen R1 comparator (7dbb21b): timestamp, then lexicographic entry id. */
function r1Value(cfg: ConfigSnapshot): ConfigSnapshot {
  return commandConfig(raw => { raw.inventory.maxLedgerEntries = 1000; });
}

function r1Trim(state: GameState, cfg: ConfigSnapshot): void {
  const limit = cfg.inventory.maxLedgerEntries;
  if (state.ledger.length > limit) {
    state.ledger.sort((a, b) => a.at - b.at || (a.id === b.id ? 0 : a.id < b.id ? -1 : 1));
    state.ledger.splice(0, state.ledger.length - limit);
  }
}

async function fixture(t: test.TestContext) {
  const path = await mkdtemp(join(tmpdir(), 'be009-r5-d04-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return { path, store: await openNodeStore(path) };
}

async function bytes(path: string): Promise<[string, string][]> {
  const names = (await readdir(path)).sort();
  return Promise.all(names.map(async (name): Promise<[string, string]> =>
    [name, createHash('sha256').update(await readFile(join(path, name))).digest('hex')]));
}

async function writeState(store: Awaited<ReturnType<typeof openNodeStore>>, state: GameState): Promise<void> {
  await writeMetadata(store.files, domain, generationPath, { generation: '1', epoch: state.saveEpoch, retired: [] });
  const envelope = makeEnvelope(state, '1');
  await writeReadBack(store.files, slots[0], canonicalStringify(envelope));
  await writeMetadata(store.files, domain, historyPath, {
    generation: '1', epoch: state.saveEpoch, revision: '1', candidate: envelope.sha256,
  });
}

function repository(store: Awaited<ReturnType<typeof openNodeStore>>, cfg: ConfigSnapshot): ThreeSlotSaveRepository {
  return new ThreeSlotSaveRepository({ ...store, domain, versions: versionsFor(cfg), newId: randomUUID });
}

/** The reviewer shape: eight older entries, three same-millisecond tail entries (5, 0, 5). */
function reorderSample(cfg: ConfigSnapshot): GameState {
  const generation = r1Value(cfg);
  const state = fresh(cfg);
  for (let index = 1; index <= 8; index += 1) {
    const entry = recordGold(state, { config: generation, reason: 'EVENT', delta: 5n });
    entry.at -= 1;
  }
  recordGold(state, { config: generation, reason: 'EVENT', delta: 5n });
  recordGold(state, { config: generation, reason: 'EVENT', delta: 0n });
  recordGold(state, { config: generation, reason: 'EVENT', delta: 5n });
  return state;
}

test('D04-R5-01: a same-millisecond order defect is rebuilt without dropping detail', async t => {
  const cfg = config(2);
  const state = reorderSample(cfg);
  r1Trim(state, cfg);
  assert.deepEqual(state.ledger.map(entry => entry.id),
    ['r5.epoch:gold:11', 'r5.epoch:gold:9']);
  assert.equal(state.gold, '150');
  assert.equal(validateSaveState(state, versionsFor(cfg)).ok, false, 'stored order must fail strict');
  const { path, store } = await fixture(t);
  await writeState(store, state);
  const loaded = await repository(store, cfg).load();
  assert.equal(loaded.kind, 'VALID');
  if (loaded.kind !== 'VALID') return;
  assert.equal(loaded.revision, '2');
  const adjusted = loaded.state as GameState;
  assert.deepEqual(adjusted.ledger.map(entry => entry.id),
    ['r5.epoch:gold:9', 'r5.epoch:gold:11']);
  assert.equal(adjusted.gold, '150');
  assert.equal(validateSaveState(adjusted, versionsFor(cfg)).ok, true);
  const stable = await bytes(path);
  assert.equal((await repository(store, cfg).load()).kind, 'VALID');
  assert.deepEqual(await bytes(path), stable, 'a recognized save is checkpointed exactly once');
});

test('D04-R5-02: an interior gap explains the junction break it created', async t => {
  const cfg = config(3);
  const generation = r1Value(cfg);
  const state = fresh(cfg, '8');
  recordGold(state, { config: generation, reason: 'EVENT', delta: 5n });
  recordGold(state, { config: generation, reason: 'EVENT', delta: 5n });
  recordGold(state, { config: generation, reason: 'BAIT_BUY', delta: -2n });
  recordGold(state, { config: generation, reason: 'EVENT', delta: 5n });
  r1Trim(state, cfg);
  // R1 keeps 11, 8, 9; the dropped 10 (delta -2) sits between 9 and 11.
  assert.deepEqual(state.ledger.map(entry => entry.id),
    ['r5.epoch:gold:11', 'r5.epoch:gold:8', 'r5.epoch:gold:9']);
  assert.equal(state.gold, '113');
  assert.equal(validateSaveState(state, versionsFor(cfg)).ok, false);
  const { path, store } = await fixture(t);
  await writeState(store, state);
  const loaded = await repository(store, cfg).load();
  assert.equal(loaded.kind, 'VALID');
  if (loaded.kind !== 'VALID') return;
  assert.equal(loaded.revision, '2');
  const adjusted = loaded.state as GameState;
  assert.deepEqual(adjusted.ledger.map(entry => entry.id), ['r5.epoch:gold:11']);
  assert.equal(adjusted.gold, '113');
  assert.equal(validateSaveState(adjusted, versionsFor(cfg)).ok, true);
  assert.ok((await bytes(path)).length > 0);
});

test('D04-R5-03: the same interior-gap shape freezes when the tail balance is wrong', async t => {
  const cfg = config(2);
  const state = reorderSample(cfg);
  r1Trim(state, cfg);
  state.gold = (BigInt(state.gold) + 1n).toString();
  assert.equal(validateSaveState(state, versionsFor(cfg)).ok, false);
  const { path, store } = await fixture(t);
  await writeState(store, state);
  const before = await bytes(path);
  const loaded = await repository(store, cfg).load();
  assert.equal(loaded.kind, 'CORRUPT');
  assert.deepEqual(await bytes(path), before, 'an unexplainable tail difference must not be written');
});

test('D04-R5-04: an interior zero-delta gap cannot excuse a wrong tail balance', async t => {
  const cfg = config(3);
  const generation = r1Value(cfg);
  const state = fresh(cfg, '8');
  recordGold(state, { config: generation, reason: 'EVENT', delta: 5n });
  recordGold(state, { config: generation, reason: 'EVENT', delta: 5n });
  recordGold(state, { config: generation, reason: 'EVENT', delta: 0n });
  recordGold(state, { config: generation, reason: 'EVENT', delta: 5n });
  r1Trim(state, cfg);
  // Retained 11, 8, 9 stays internally continuous; missing 10 is interior.
  assert.deepEqual(state.ledger.map(entry => entry.id),
    ['r5.epoch:gold:11', 'r5.epoch:gold:8', 'r5.epoch:gold:9']);
  const control = structuredClone(state);
  control.gold = (BigInt(control.gold) + 1n).toString();
  const { path, store } = await fixture(t);
  await writeState(store, control);
  const before = await bytes(path);
  const loaded = await repository(store, cfg).load();
  assert.equal(loaded.kind, 'CORRUPT');
  assert.deepEqual(await bytes(path), before);

  const accepted = await fixture(t);
  await writeState(accepted.store, state);
  const ok = await repository(accepted.store, cfg).load();
  assert.equal(ok.kind, 'VALID', 'the same shape at the correct balance is the known reorder defect');
});

test('D04-R5-05: no missing tail identifier means a wrong tail balance stays frozen', async t => {
  const cfg = config(3);
  const generation = r1Value(cfg);
  const state = fresh(cfg);
  for (let index = 0; index < 3; index += 1) {
    recordGold(state, { config: generation, reason: 'EVENT', delta: 5n });
  }
  state.gold = (BigInt(state.gold) + 1n).toString();
  assert.equal(state.nextObjectSeq, '4');
  const { path, store } = await fixture(t);
  await writeState(store, state);
  const before = await bytes(path);
  const loaded = await repository(store, cfg).load();
  assert.equal(loaded.kind, 'CORRUPT');
  assert.deepEqual(await bytes(path), before);
});

test('D04-R5-06: a genuine dropped tail (controlled) still upgrades and clears the fragment', async t => {
  const cfg = config(4);
  const generation = r1Value(cfg);
  const state = fresh(cfg);
  for (let index = 0; index < 12; index += 1) {
    recordGold(state, { config: generation, reason: 'EVENT', delta: 1n });
  }
  r1Trim(state, cfg);
  assert.deepEqual(state.ledger.map(entry => entry.id),
    ['r5.epoch:gold:6', 'r5.epoch:gold:7', 'r5.epoch:gold:8', 'r5.epoch:gold:9']);
  assert.equal(state.gold, '112');
  assert.equal(state.ledger[state.ledger.length - 1].balanceAfter, '109');
  const { path, store } = await fixture(t);
  await writeState(store, state);
  const loaded = await repository(store, cfg).load();
  assert.equal(loaded.kind, 'VALID');
  if (loaded.kind !== 'VALID') return;
  assert.equal(loaded.revision, '2');
  assert.deepEqual((loaded.state as GameState).ledger, []);
  assert.equal((loaded.state as GameState).gold, '112');
  assert.equal(validateSaveState(loaded.state as GameState, versionsFor(cfg)).ok, true);
  assert.ok((await bytes(path)).length > 0);
});

test('D04-R5-07: a genuine tail plus a manually reversed stored order is not the R1 shape', async t => {
  const cfg = config(4);
  const generation = r1Value(cfg);
  const state = fresh(cfg);
  for (let index = 0; index < 12; index += 1) {
    recordGold(state, { config: generation, reason: 'EVENT', delta: 1n });
  }
  r1Trim(state, cfg);
  state.ledger.reverse();
  const { path, store } = await fixture(t);
  await writeState(store, state);
  const before = await bytes(path);
  assert.equal((await repository(store, cfg).load()).kind, 'CORRUPT');
  assert.deepEqual(await bytes(path), before);
});

test('D04-R5-08: creation order with reversed timestamps has no historical explanation', async t => {
  const cfg = config(5);
  const generation = r1Value(cfg);
  const state = fresh(cfg);
  const anchor = cfg.world.anchorRealMs;
  state.cursorMs = anchor + 1;
  recordGold(state, { config: generation, reason: 'EVENT', delta: 5n });
  state.cursorMs = anchor;
  recordGold(state, { config: generation, reason: 'EVENT', delta: 5n });
  state.cursorMs = anchor + 1;
  // The R1 writer persists its `(at, id)` sort order; rebuilding that shape
  // leaves sequence 1 with a later timestamp than sequence 2.
  state.ledger.reverse();
  assert.deepEqual(state.ledger.map(entry => [entry.id, entry.at]),
    [['r5.epoch:gold:2', anchor], ['r5.epoch:gold:1', anchor + 1]]);
  assert.equal(validateSaveState(state, versionsFor(cfg)).ok, false);
  const { path, store } = await fixture(t);
  await writeState(store, state);
  const before = await bytes(path);
  assert.equal((await repository(store, cfg).load()).kind, 'CORRUPT');
  assert.deepEqual(await bytes(path), before);
});

test('D04-R5-09: a missing tail explains the balance but not an arbitrary rewrite of retained detail', async t => {
  const cfg = config(4);
  const generation = r1Value(cfg);
  const state = fresh(cfg);
  for (let index = 0; index < 12; index += 1) {
    recordGold(state, { config: generation, reason: 'EVENT', delta: 1n });
  }
  r1Trim(state, cfg);
  state.ledger[1].balanceAfter = '108';
  const { path, store } = await fixture(t);
  await writeState(store, state);
  const before = await bytes(path);
  assert.equal((await repository(store, cfg).load()).kind, 'CORRUPT');
  assert.deepEqual(await bytes(path), before);
});
