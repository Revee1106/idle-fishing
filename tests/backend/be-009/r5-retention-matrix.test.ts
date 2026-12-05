import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { ConfigSnapshot, GameState } from '@idle-fishing/contracts';
import { initializeState, createProductionFishingEngine } from '../../../packages/game-core/src/engine/index.ts';
import { recordGold } from '../../../packages/game-core/src/engine/gold.ts';
import {
  ThreeSlotSaveRepository, createPersistentGameApplication, validateSaveState,
} from '../../../packages/game-application/src/index.ts';
import { validateSaveTransition } from '../../../packages/game-application/src/save-validation.ts';
import { makeEnvelope, slots, transactionPath, writeMetadata, writeReadBack } from '../../../packages/game-application/src/save-format.ts';
import { canonicalStringify } from '../../../packages/game-config/src/index.ts';
import { focusedEventConfig, unwrap } from '../be-007/fixtures.ts';
import { commandConfig, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

/**
 * BE-009-R5 precise retention invariant. For one effective capacity C, B
 * confirmed entries and N gold entries allocated by the transaction, the
 * retained detail must be A = min(B + N, C): min(N, C) new entries and
 * min(B, max(0, C - N)) unchanged old entries (FR-006).
 */
const domain = 'r5-retention-matrix';

function cfgFor(capacity: number): ConfigSnapshot {
  return commandConfig(raw => { raw.inventory.maxLedgerEntries = capacity; });
}

function build(cfg: ConfigSnapshot, deltas: readonly bigint[]): GameState {
  const state = initializeState(cfg, { playerId: 'r5', saveEpoch: 'r5.ledger', rootSeed: 42, at: cfg.world.anchorRealMs });
  for (const delta of deltas) {
    recordGold(state, { config: cfg, reason: delta < 0n ? 'BAIT_BUY' : 'EVENT', delta });
  }
  return state;
}

function appended(before: GameState, cfg: ConfigSnapshot, deltas: readonly bigint[]): GameState {
  const state = structuredClone(before) as GameState;
  for (const delta of deltas) {
    recordGold(state, { config: cfg, reason: delta < 0n ? 'BAIT_BUY' : 'EVENT', delta });
  }
  return state;
}

interface Row {
  readonly capacity: number;
  readonly before: readonly bigint[];
  readonly added: readonly bigint[];
}

const positiveRows: readonly Row[] = [
  { capacity: 3, before: [], added: [] },
  { capacity: 3, before: [], added: [5n] },
  { capacity: 3, before: [], added: [5n, 11n, 13n] },
  { capacity: 3, before: [50n], added: [11n, 13n] },
  { capacity: 3, before: [50n, -30n], added: [] },
  { capacity: 3, before: [50n, -30n, 20n], added: [] },
  { capacity: 3, before: [50n, -30n], added: [13n] },
  { capacity: 3, before: [50n, -30n], added: [11n, 13n, 7n] },
  { capacity: 1, before: [], added: [5n, 11n] },
  { capacity: 1, before: [50n], added: [11n] },
  { capacity: 1, before: [50n, -30n], added: [7n, -2n] },
  { capacity: 2, before: [50n, -30n], added: [11n, 13n] },
  { capacity: 2, before: [50n, -30n], added: [11n] },
  { capacity: 10, before: [50n, -30n, 20n], added: [11n, 13n] },
];

for (const { capacity, before, added } of positiveRows) {
  test(`R5-LEDGER-POS C=${capacity} B=${before.length} N=${added.length}`, () => {
    const cfg = cfgFor(capacity);
    const confirmed = build(cfg, before);
    const candidate = appended(confirmed, cfg, added);
    const sequence = [...before, ...added];
    const expected = sequence.slice(Math.max(0, sequence.length - capacity));
    assert.deepEqual(candidate.ledger.map(entry => entry.delta), expected.map(String));
    assert.equal(validateSaveState(candidate, versionsFor(cfg)).ok, true);
    validateSaveTransition(confirmed, candidate, { ledgerCapacity: capacity });
    validateSaveTransition(confirmed, candidate);
  });
}

test('R5-LEDGER-NEG: dropping a legal old prefix with spare capacity is rejected', () => {
  const cfg = cfgFor(3);
  const before = build(cfg, [50n, -30n]);
  const candidate = structuredClone(before) as GameState;
  candidate.ledger.splice(0, 1);
  assert.equal(validateSaveState(candidate, versionsFor(cfg)).ok, true);
  assert.throws(() => validateSaveTransition(before, candidate, { ledgerCapacity: 3 }), /ledger retention count/);
});

test('R5-LEDGER-NEG: dropping an old prefix while appending with spare capacity is rejected', () => {
  const cfg = cfgFor(3);
  const before = build(cfg, [50n, -30n]);
  const candidate = appended(before, cfg, [13n]);
  candidate.ledger.splice(0, 1);
  assert.equal(validateSaveState(candidate, versionsFor(cfg)).ok, true);
  assert.throws(() => validateSaveTransition(before, candidate, { ledgerCapacity: 3 }), /ledger retention count/);
});

test('R5-LEDGER-NEG: omitting a new entry that fits is rejected', () => {
  const cfg = cfgFor(3);
  const before = build(cfg, []);
  const candidate = appended(before, cfg, [11n, 13n]);
  candidate.ledger.splice(0, 1);
  assert.equal(validateSaveState(candidate, versionsFor(cfg)).ok, true);
  assert.throws(() => validateSaveTransition(before, candidate, { ledgerCapacity: 3 }), /ledger retention count/);
});

test('R5-LEDGER-NEG: keeping a non-suffix of the new append sequence is rejected', () => {
  const cfg = cfgFor(3);
  const before = build(cfg, []);
  const candidate = appended(before, cfg, [5n, 11n, 13n]);
  candidate.ledger.splice(1, 1);
  assert.throws(() => validateSaveTransition(before, candidate, { ledgerCapacity: 3 }), /new ledger entry sequence/);
});

test('R5-LEDGER-NEG: over-trimming at a small capacity is rejected', () => {
  const cfg = cfgFor(1);
  const before = build(cfg, [50n, -30n]);
  const candidate = structuredClone(before) as GameState;
  candidate.ledger.splice(0);
  assert.equal(validateSaveState(candidate, versionsFor(cfg)).ok, true);
  assert.throws(() => validateSaveTransition(before, candidate, { ledgerCapacity: 1 }), /ledger retention count/);
});

test('R5-LEDGER-NEG: retaining an old entry beyond the post-transaction window is rejected', () => {
  const cfg = cfgFor(2);
  const before = build(cfg, [50n, -30n]);
  const candidate = appended(before, cfg, [0n, 0n]);
  assert.deepEqual(candidate.ledger.map(entry => [entry.delta, entry.balanceAfter]),
    [['0', '120'], ['0', '120']]);
  // Keep the last confirmed entry plus the last zero entry: continuous, closes
  // at the balance, but the old-entry share exceeds min(B, C - N).
  const forged = structuredClone(before) as GameState;
  forged.ledger.splice(0, 1);
  forged.ledger.push(structuredClone(candidate.ledger[1]));
  forged.nextObjectSeq = candidate.nextObjectSeq;
  forged.gold = candidate.gold;
  forged.stats = structuredClone(candidate.stats);
  assert.deepEqual(forged.ledger.map(entry => entry.id),
    [before.ledger[1].id, candidate.ledger[1].id]);
  assert.equal(validateSaveState(forged, versionsFor(cfg)).ok, true);
  assert.throws(() => validateSaveTransition(before, forged, { ledgerCapacity: 2 }), /ledger retention count/);
});

test('R5-LEDGER-NEG: an unverifiable sequence span is never explained as trimming', () => {
  const cfg = cfgFor(3);
  const before = build(cfg, [50n]);
  const candidate = appended(before, cfg, [11n]);
  candidate.nextObjectSeq = (BigInt(candidate.nextObjectSeq) + 1_000_001n).toString();
  assert.equal(validateSaveState(candidate, versionsFor(cfg)).ok, true);
  assert.throws(() => validateSaveTransition(before, candidate, { ledgerCapacity: 3 }), /ledger sequence range/);
});

test('R5-LEDGER-POS: a zero-reward checkpoint keeps the same ledger', () => {
  const cfg = cfgFor(3);
  const state = build(cfg, [50n, -30n]);
  validateSaveTransition(state, structuredClone(state), { ledgerCapacity: 3 });
});

async function fixture(t: test.TestContext) {
  const path = await mkdtemp(join(tmpdir(), 'be009-r5-ledger-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return { path, store: await openNodeStore(path) };
}

async function bytes(path: string): Promise<[string, string][]> {
  const names = (await readdir(path)).sort();
  return Promise.all(names.map(async (name): Promise<[string, string]> =>
    [name, createHash('sha256').update(await readFile(join(path, name))).digest('hex')]));
}

function repo(store: Awaited<ReturnType<typeof openNodeStore>>, cfg: ConfigSnapshot): ThreeSlotSaveRepository {
  return new ThreeSlotSaveRepository({
    ...store, domain, versions: versionsFor(cfg), newId: randomUUID,
  });
}

test('R5-LEDGER-FILE: the exact window commits at capacities 1, 2 and 3', async t => {
  for (const capacity of [1, 2, 3]) {
    const cfg = cfgFor(capacity);
    const { store } = await fixture(t);
    const before = build(cfg, [50n]);
    const initial = repo(store, cfg);
    unwrap(await initial.beginEpoch(before.saveEpoch));
    assert.equal((await initial.commit(before, null)).kind, 'COMMITTED');
    const candidate = appended(before, cfg, [11n, 13n]);
    assert.equal((await repo(store, cfg).commit(candidate, '1')).kind, 'COMMITTED');
    const loaded = await repo(store, cfg).load();
    assert.equal(loaded.kind, 'VALID');
    if (loaded.kind !== 'VALID') continue;
    const sequence = [50n, 11n, 13n];
    assert.deepEqual((loaded.state as GameState).ledger.map(entry => entry.delta),
      sequence.slice(Math.max(0, sequence.length - capacity)).map(String));
    assert.equal((loaded.state as GameState).gold, '174');
    assert.equal((loaded.state as GameState).stats.counts.goldIn, '74');
    assert.equal((loaded.state as GameState).stats.counts.goldOut, '0');
  }
});

test('R5-LEDGER-FILE: a zero-delta over-retention commits nowhere', async t => {
  const cfg = cfgFor(2);
  const { path, store } = await fixture(t);
  const before = build(cfg, [50n, -30n]);
  const initial = repo(store, cfg);
  unwrap(await initial.beginEpoch(before.saveEpoch));
  assert.equal((await initial.commit(before, null)).kind, 'COMMITTED');
  const legal = appended(before, cfg, [0n, 0n]);
  const forged = structuredClone(before) as GameState;
  forged.ledger.splice(0, 1);
  forged.ledger.push(structuredClone(legal.ledger[1]));
  forged.nextObjectSeq = legal.nextObjectSeq;
  forged.gold = legal.gold;
  forged.stats = structuredClone(legal.stats);
  assert.equal(validateSaveState(forged, versionsFor(cfg)).ok, true);
  const snapshot = await bytes(path);
  const result = await repo(store, cfg).commit(forged, '1');
  assert.equal(result.kind, 'FAILED');
  assert.equal((result as { detail?: string }).detail, 'ledger retention count');
  assert.deepEqual(await bytes(path), snapshot);
});

test('R5-LEDGER-FILE: a zero-reward checkpoint commits and reloads', async t => {
  const cfg = cfgFor(3);
  const { store } = await fixture(t);
  const state = build(cfg, [50n, -30n]);
  const initial = repo(store, cfg);
  unwrap(await initial.beginEpoch(state.saveEpoch));
  assert.equal((await initial.commit(state, null)).kind, 'COMMITTED');
  assert.equal((await repo(store, cfg).commit(state, '1')).kind, 'COMMITTED');
  const loaded = await repo(store, cfg).load();
  assert.equal(loaded.kind, 'VALID');
  if (loaded.kind === 'VALID') {
    assert.equal(loaded.revision, '2');
    assert.deepEqual((loaded.state as GameState).ledger, state.ledger);
  }
});

test('R5-LEDGER-FILE: an indeterminate span fails the commit without touching files', async t => {
  const cfg = cfgFor(3);
  const { path, store } = await fixture(t);
  const state = build(cfg, [50n]);
  const initial = repo(store, cfg);
  unwrap(await initial.beginEpoch(state.saveEpoch));
  assert.equal((await initial.commit(state, null)).kind, 'COMMITTED');
  const candidate = appended(state, cfg, [11n]);
  candidate.nextObjectSeq = (BigInt(candidate.nextObjectSeq) + 1_000_001n).toString();
  const snapshot = await bytes(path);
  const result = await repo(store, cfg).commit(candidate, '1');
  assert.equal(result.kind, 'FAILED');
  assert.equal((result as { detail?: string }).detail, 'ledger sequence range');
  assert.deepEqual(await bytes(path), snapshot);
});

test('R5-LEDGER-FILE: pending recovery adopts the same retention invariant', async t => {
  const cfg = cfgFor(3);
  const { path, store } = await fixture(t);
  const before = build(cfg, [50n, -30n]);
  const initial = repo(store, cfg);
  unwrap(await initial.beginEpoch(before.saveEpoch));
  assert.equal((await initial.commit(before, null)).kind, 'COMMITTED');
  const forged = structuredClone(before) as GameState;
  forged.ledger.splice(0, 1);
  assert.equal(validateSaveState(forged, versionsFor(cfg)).ok, true);
  const envelope = makeEnvelope(forged, '2');
  await writeReadBack(store.files, slots[1], canonicalStringify(envelope));
  await writeMetadata(store.files, domain, transactionPath, {
    generation: '1', epoch: forged.saveEpoch, expectedRevision: '1', targetRevision: '2',
    slot: 1, candidate: envelope.sha256, requiresWriteVerification: true,
  });
  const snapshot = await bytes(path);
  const pending = await repo(store, cfg).load();
  assert.equal(pending.kind === 'FROZEN' ? pending.reason : pending.kind, 'PENDING_RECOVERY_REQUIRED');
  const recovered = await repo(store, cfg).recover({ owner: { isDestroyed: () => false }, mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'FAILED');
  assert.deepEqual(await bytes(path), snapshot);
});

test('R5-LEDGER-APP: a tank allocation and a gold debit in one transaction commit together', async t => {
  const cfg = cfgFor(3);
  const { store } = await fixture(t);
  const app = createPersistentGameApplication({
    storageDomain: domain, versions: versionsFor(cfg), engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => cfg.world.anchorRealMs, monotonicNowMs: () => 0 },
    storage: store,
  });
  unwrap(await app.initialize());
  const meta = app.read.commandMetadata();
  unwrap(await app.dispatch({
    seq: meta.nextSeq, expectedRevision: meta.revision,
    command: { type: 'BUY_TANK', typeId: 'tank.basic', slot: 1 },
  }));
  const loaded = await repo(store, cfg).load();
  assert.equal(loaded.kind, 'VALID');
  if (loaded.kind !== 'VALID') return;
  const state = loaded.state as GameState;
  assert.equal(state.gold, '70');
  assert.deepEqual(state.ledger.map(entry => entry.delta), ['-30']);
  assert.equal(Object.keys(state.tanks).length, 1);
  assert.equal(state.nextObjectSeq, '3');
  assert.equal(state.stats.counts.goldOut, '30');
  assert.equal(validateSaveState(state, versionsFor(cfg)).ok, true);
});

function settlementConfig(capacity: number, version: string): ConfigSnapshot {
  return focusedEventConfig(['event.extra.gold'], raw => {
    raw.inventory.maxLedgerEntries = capacity;
    raw.probability.extraCap = 1;
    raw.rewards['reward.gold'].items = [{ type: 'GOLD', amount: '11' }, { type: 'GOLD', amount: '13' }];
    raw.version.configVersion = version;
  });
}

test('R5-LEDGER-APP: a capacity increase keeps the old entry and admits the new batch', async t => {
  const old = settlementConfig(1, 'r5.capacity.old');
  const current = settlementConfig(3, 'r5.capacity.new');
  const versions = versionsFor(current, old);
  const path = await mkdtemp(join(tmpdir(), 'be009-r5-grow-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const storage = await openNodeStore(path);
  const start = old.world.anchorRealMs;
  let wall = start;
  const make = (resolver: ReturnType<typeof versionsFor>) => createPersistentGameApplication({
    storageDomain: domain, storage, versions: resolver, engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => wall, monotonicNowMs: () => 0 },
  });
  const oldApp = make(versionsFor(old));
  unwrap(await oldApp.initialize());
  const buyMeta = oldApp.read.commandMetadata();
  unwrap(await oldApp.dispatch({
    seq: buyMeta.nextSeq, expectedRevision: buyMeta.revision,
    command: { type: 'BUY', offerId: 'offer.bait', quantity: '1' },
  }));
  const grown = make(versions);
  unwrap(await grown.initialize());
  const afterMigration = await new ThreeSlotSaveRepository({ ...storage, domain, versions, newId: randomUUID }).load();
  assert.equal(afterMigration.kind, 'VALID');
  if (afterMigration.kind !== 'VALID') return;
  assert.deepEqual((afterMigration.state as GameState).ledger.map(entry => entry.delta), ['-10']);
  assert.deepEqual((afterMigration.state as GameState).version, current.version);
  const meta = grown.read.commandMetadata();
  unwrap(await grown.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'START_FISHING' } }));
  unwrap(await grown.onHide());
  wall += 6000;
  const shown = await grown.onShow();
  assert.equal(shown.ok, true, JSON.stringify(shown));
  const saved = await new ThreeSlotSaveRepository({ ...storage, domain, versions, newId: randomUUID }).load();
  assert.equal(saved.kind, 'VALID');
  if (saved.kind !== 'VALID') return;
  const state = saved.state as GameState;
  assert.equal(state.gold, '114');
  assert.equal(state.stats.counts.goldIn, '24');
  assert.equal(state.stats.counts.goldOut, '10');
  assert.deepEqual(state.ledger.map(entry => entry.delta), ['-10', '11', '13']);
  assert.equal(state.ledger[state.ledger.length - 1].balanceAfter, '114');
  const reopened = make(versions);
  unwrap(await reopened.initialize());
  assert.equal(reopened.read.player().gold, '114');
});
