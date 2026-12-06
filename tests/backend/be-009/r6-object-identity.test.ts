/**
 * BE-009-R6-01: formal object identity for every object allocated from the
 * shared `nextObjectSeq` water line. Gold, tanks and offline sessions must be
 * explainable by one allocation sequence below the water line; trimmed history
 * may leave gaps, reports only reference their session, and initial presets do
 * not use the water line.
 */
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { ConfigSnapshot, GameState, GoldEntry } from '@idle-fishing/contracts';
import {
  ThreeSlotSaveRepository, createPersistentGameApplication, validateObjectIdentity, validateSaveStateWithIdentity,
} from '../../../packages/game-application/src/index.ts';
import {
  generationPath, historyPath, makeEnvelope, slots, writeMetadata, writeReadBack,
} from '../../../packages/game-application/src/save-format.ts';
import { validateSaveState } from '../../../packages/game-application/src/save-validation.ts';
import { canonicalStringify } from '../../../packages/game-config/src/index.ts';
import { createProductionFishingEngine, initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { recordGold } from '../../../packages/game-core/src/engine/gold.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const domain = 'r6-object-identity';
const epoch = 'r6.identity';
const start = commandConfig().world.anchorRealMs;

function config(limit = 3, alter?: Parameters<typeof commandConfig>[0]): ConfigSnapshot {
  return commandConfig(raw => {
    raw.inventory.maxLedgerEntries = limit;
    alter?.(raw);
  });
}

function stateFor(cfg: ConfigSnapshot): GameState {
  return initializeState(cfg, { playerId: 'r6', saveEpoch: epoch, rootSeed: 42, at: cfg.world.anchorRealMs });
}

function record(state: GameState, cfg: ConfigSnapshot, delta: bigint): GoldEntry {
  return recordGold(state, { config: cfg, reason: delta < 0n ? 'BAIT_BUY' : 'EVENT', delta });
}

/** Frozen R1 comparator: timestamp, then lexicographic entry id, keep the tail. */
function r1Trim(state: GameState, cfg: ConfigSnapshot): void {
  const limit = cfg.inventory.maxLedgerEntries;
  if (state.ledger.length > limit) {
    state.ledger.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    state.ledger.splice(0, state.ledger.length - limit);
  }
}

async function harness(t: test.TestContext, cfg: ConfigSnapshot) {
  const directory = await mkdtemp(join(tmpdir(), 'be009-r6-identity-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const store = await openNodeStore(directory);
  const versions = versionsFor(cfg);
  const repository = () => new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID });
  const hashes = async (): Promise<string> => JSON.stringify(await Promise.all(
    (await readdir(directory)).sort().map(async name =>
      [name, createHash("sha256").update(await readFile(join(directory, name))).digest("hex")])));
  const history = async () => JSON.parse((await store.files.read(historyPath)) ?? 'null').body;
  return { store, repository, versions, hashes, history };
}

async function writeConfirmed(store: Awaited<ReturnType<typeof openNodeStore>>, state: GameState, revision = '1'): Promise<void> {
  await writeMetadata(store.files, domain, generationPath, { generation: '1', epoch: state.saveEpoch, retired: [] });
  const envelope = makeEnvelope(state, revision);
  await writeReadBack(store.files, slots[0], canonicalStringify(envelope));
  await writeMetadata(store.files, domain, historyPath, {
    generation: '1', epoch: state.saveEpoch, revision, candidate: envelope.sha256,
  });
}

function tankId(seq: string): string {
  return `${epoch}:tank:${seq}`;
}

test('R6-ID-01: the D04 sample with gold id == nextObjectSeq freezes without writing', async t => {
  const cfg = config(2);
  const wide = config(30);
  const normal = stateFor(cfg);
  for (let index = 0; index < 8; index += 1) record(normal, wide, 5n).at -= 1;
  for (const value of [5n, 0n, 5n]) record(normal, wide, value);
  r1Trim(normal, cfg);
  assert.equal(normal.nextObjectSeq, '12');
  assert.deepEqual(normal.ledger.map(entry => entry.id), [`${epoch}:gold:11`, `${epoch}:gold:9`]);
  assert.equal(validateSaveState(normal, versionsFor(cfg)).ok, false, 'the stored R1 order fails strict');

  // Control: the legitimate watermark is still recognized as the D04 reorder.
  const good = await harness(t, cfg);
  await writeConfirmed(good.store, structuredClone(normal));
  const loaded = await good.repository().load();
  assert.equal(loaded.kind, 'VALID');
  if (loaded.kind === 'VALID') {
    assert.equal(loaded.revision, '2');
    assert.deepEqual((loaded.state as GameState).ledger.map(entry => entry.id), [`${epoch}:gold:9`, `${epoch}:gold:11`]);
  }

  // Only the allocation water line is damaged: gold:11 is already retained,
  // so the same object cannot be unallocated again.
  const bad = await harness(t, cfg);
  const damaged = structuredClone(normal);
  damaged.nextObjectSeq = '11';
  await writeConfirmed(bad.store, damaged);
  const before = await bad.hashes();
  assert.equal(validateSaveStateWithIdentity(damaged, bad.versions).ok, false);
  const result = await bad.repository().load();
  assert.equal(result.kind, 'CORRUPT');
  assert.equal((await bad.history()).revision, '1');
  assert.equal(await bad.hashes(), before, 'the illegal state is never written');
});

test('R6-ID-02: gold ids above the water line are rejected by the candidate validator', () => {
  const cfg = config(5);
  const state = stateFor(cfg);
  record(state, cfg, 5n);
  const above = structuredClone(state);
  above.ledger[0].id = `${epoch}:gold:${above.nextObjectSeq}`;
  assert.equal(validateSaveStateWithIdentity(above, versionsFor(cfg)).ok, false);
  assert.throws(() => validateObjectIdentity(above), /ledger\.identity/);

  const equal = structuredClone(state);
  equal.nextObjectSeq = equal.ledger[0].id.slice(`${epoch}:gold:`.length);
  assert.throws(() => validateObjectIdentity(equal), /ledger\.identity/);
});

test('R6-ID-03: wrong object category or epoch in the ledger is rejected', () => {
  const cfg = config(5);
  const state = stateFor(cfg);
  record(state, cfg, 5n);
  const wrongCategory = structuredClone(state);
  wrongCategory.ledger[0].id = `${epoch}:tank:1`;
  assert.throws(() => validateObjectIdentity(wrongCategory), /ledger\.identity/);
  const wrongEpoch = structuredClone(state);
  wrongEpoch.ledger[0].id = `another.epoch:gold:1`;
  assert.throws(() => validateObjectIdentity(wrongEpoch), /ledger\.identity/);
  const zero = structuredClone(state);
  zero.ledger[0].id = `${epoch}:gold:0`;
  assert.throws(() => validateObjectIdentity(zero), /ledger\.identity/);
});

test('R6-ID-04: a tank and a gold entry may not occupy the same sequence', () => {
  const cfg = config(5);
  const state = stateFor(cfg);
  record(state, cfg, 5n);
  state.tanks[tankId('1')] = { id: tankId('1'), typeId: 'tank.basic', slot: 1 };
  state.nextObjectSeq = '2';
  assert.throws(() => validateObjectIdentity(state), /identity\.conflict/);
  assert.equal(validateSaveStateWithIdentity(state, versionsFor(cfg)).ok, false);
});

test('R6-ID-05: an offline session and a gold entry may not occupy the same sequence', async t => {
  const cfg = config(5);
  const directory = await mkdtemp(join(tmpdir(), 'be009-r6-offline-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const store = await openNodeStore(directory);
  const versions = versionsFor(cfg);
  const app = createPersistentGameApplication({
    storage: store, storageDomain: domain, versions, engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => start, monotonicNowMs: () => 0 },
  });
  unwrap(await app.initialize());
  unwrap(await app.onHide());
  const loaded = await new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID }).load();
  assert.equal(loaded.kind, 'VALID');
  if (loaded.kind !== 'VALID') return;
  const session = (loaded.state as GameState).offline;
  assert.ok(session);
  const live = (loaded.state as GameState).saveEpoch;
  const seq = session.id.slice(`${live}:offline:`.length);
  const candidate = structuredClone(loaded.state) as GameState;
  candidate.ledger.push({
    id: `${live}:gold:${seq}`, at: candidate.cursorMs, delta: '0', balanceAfter: candidate.gold,
    reason: 'EVENT', configVersion: candidate.version.configVersion,
  });
  assert.throws(() => validateObjectIdentity(candidate as GameState), /identity\.conflict/);
  assert.equal(validateSaveStateWithIdentity(candidate, versions).ok, false);
});

test('R6-ID-06: a report references its closed session without a false conflict', async t => {
  const cfg = config(5);
  const directory = await mkdtemp(join(tmpdir(), 'be009-r6-report-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const store = await openNodeStore(directory);
  const versions = versionsFor(cfg);
  let wall = start;
  const repository = () => new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID });
  const app = createPersistentGameApplication({
    storage: store, storageDomain: domain, versions, engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => wall, monotonicNowMs: () => 0 },
  });
  unwrap(await app.initialize());
  unwrap(await app.onHide());
  wall += 6000;
  unwrap(await app.onShow());
  const loaded = await repository().load();
  assert.equal(loaded.kind, 'VALID');
  if (loaded.kind !== 'VALID') return;
  const state = loaded.state as GameState;
  assert.equal(state.offline, undefined);
  assert.ok(Object.keys(state.reports).length > 0);
  const live = state.saveEpoch;
  for (const report of Object.values(state.reports)) {
    const seq = report.sessionId.slice(`${live}:offline:`.length);
    assert.ok(BigInt(seq) < BigInt(state.nextObjectSeq));
  }
  validateObjectIdentity(state);
  assert.equal(validateSaveStateWithIdentity(state, versions).ok, true);
});

test('R6-ID-07: the initial preset state has no allocated objects and commits', async t => {
  const cfg = config(3);
  const directory = await mkdtemp(join(tmpdir(), 'be009-r6-initial-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const store = await openNodeStore(directory);
  const versions = versionsFor(cfg);
  const state = stateFor(cfg);
  assert.deepEqual(state.ledger, []);
  assert.deepEqual(state.tanks, {});
  assert.equal(state.offline, undefined);
  validateObjectIdentity(state);
  const repo = new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID });
  unwrap(await repo.beginEpoch(state.saveEpoch));
  assert.equal((await repo.commit(state, null)).kind, 'COMMITTED');
});

test('R6-ID-08: a legal trimmed-history gap stays valid and is not rewritten', async t => {
  const cfg = config(2);
  const wide = config(30);
  const state = stateFor(cfg);
  for (let index = 0; index < 8; index += 1) record(state, wide, 5n).at -= 1;
  for (const value of [5n, 0n, 5n]) record(state, wide, value);
  r1Trim(state, cfg);
  const adjusted = structuredClone(state);
  adjusted.ledger.reverse();
  // Retained 9 then 11: sequences 1-8 and 10 are trimmed gaps, not reuse.
  assert.deepEqual(adjusted.ledger.map(entry => entry.id), [`${epoch}:gold:9`, `${epoch}:gold:11`]);
  assert.equal(validateSaveStateWithIdentity(adjusted, versionsFor(cfg)).ok, true);
  const h = await harness(t, cfg);
  await writeConfirmed(h.store, adjusted);
  const before = await h.hashes();
  const loaded = await h.repository().load();
  assert.equal(loaded.kind, 'VALID');
  if (loaded.kind === 'VALID') assert.equal(loaded.revision, '1');
  assert.equal(await h.hashes(), before, 'a strict save with a history gap is not rewritten');
});

test('R6-ID-09/10: the real R1 save is checkpointed once and continues real business', async t => {
  const update = (raw: any) => {
    raw.initial.gold = '10000';
    raw.inventory.maxLedgerEntries = 3;
    raw.inventory.baitStockLimit = '100';
  };
  const cfg = commandConfig(update);
  const versions = versionsFor(cfg);
  const fixtureDir = fileURLToPath(new URL('./fixtures/r1-real-12-buy/', import.meta.url));
  const files = ['save_generation.json', 'save_history_meta.json', ...slots];
  const directory = await mkdtemp(join(tmpdir(), 'be009-r6-r1-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  for (const name of files) await writeFile(join(directory, name), await readFile(join(fixtureDir, name)));
  const store = await openNodeStore(directory);
  // The real fixture metadata is bound to the domain recorded by its writer.
  const fixtureDomain = 'review-domain';
  const repository = () => new ThreeSlotSaveRepository({ ...store, domain: fixtureDomain, versions, newId: randomUUID });
  const hashes = async (): Promise<string> => JSON.stringify(await Promise.all(
    (await readdir(directory)).sort().map(async name =>
      [name, createHash("sha256").update(await readFile(join(directory, name))).digest("hex")])));

  const first = await repository().load();
  assert.equal(first.kind, 'VALID');
  if (first.kind !== 'VALID') return;
  const fixtureState = first.state as GameState;
  assert.equal(first.revision, '14');
  assert.equal(fixtureState.gold, '9880');
  assert.equal(fixtureState.lastClientCommandSeq, '12');
  assert.equal(fixtureState.nextObjectSeq, '13');
  assert.deepEqual(fixtureState.ledger, []);
  assert.equal(await store.files.read(generationPath), await readFile(join(fixtureDir, 'save_generation.json'), 'utf8'));
  const checkpoint = await hashes();
  assert.equal((await repository().load()).kind, 'VALID');
  assert.equal(await hashes(), checkpoint, 'a repeated load must not write again');

  let wall = start;
  const app = createPersistentGameApplication({
    storage: store, storageDomain: fixtureDomain, versions, engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => wall, monotonicNowMs: () => 0 },
  });
  assert.equal(unwrap(await app.initialize()).state, 'RUNNING');
  const meta = app.read.commandMetadata();
  assert.equal(meta.nextSeq, '13');
  const bought = unwrap(await app.dispatch({
    seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'BUY', offerId: 'offer.bait', quantity: '1' },
  }));
  assert.equal(bought.goldDelta, '-10');
  const afterBuy = await repository().load();
  assert.equal(afterBuy.kind, 'VALID');
  if (afterBuy.kind === 'VALID') {
    const boughtState = afterBuy.state as GameState;
    assert.equal(afterBuy.revision, '15');
    assert.equal(boughtState.gold, '9870');
    assert.equal(boughtState.lastClientCommandSeq, '13');
    assert.equal(boughtState.nextObjectSeq, '14');
    assert.deepEqual(boughtState.ledger.map(entry => entry.id), [`2e5b3241-2ce1-4f26-abf3-fb207fd9273c:gold:13`]);
  }
  const fishing = app.read.commandMetadata();
  unwrap(await app.dispatch({
    seq: fishing.nextSeq, expectedRevision: fishing.revision, command: { type: 'START_FISHING' },
  }));
  unwrap(await app.onHide());
  wall += 6000;
  unwrap(await app.onShow());
  const settled = await repository().load();
  assert.equal(settled.kind, 'VALID');
  if (settled.kind === 'VALID') {
    const settledState = settled.state as GameState;
    assert.ok(Object.keys(settledState.reports).length > 0);
    assert.ok(BigInt(settledState.stats.counts.attempts) > 0n);
  }
});
