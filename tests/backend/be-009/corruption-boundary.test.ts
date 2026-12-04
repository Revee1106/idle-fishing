import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { FilePort } from '@idle-fishing/contracts';
import { createProductionFishingEngine, initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { createPersistentGameApplication, ThreeSlotSaveRepository } from '../../../packages/game-application/src/index.ts';
import { generationPath, historyPath, slots, transactionPath } from '../../../packages/game-application/src/save-format.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const config = commandConfig();
const versions = versionsFor(config);
const start = config.world.anchorRealMs;
const owner = { isDestroyed: () => false };
const domain = 'corruption-boundary';
const evidencePaths = [...slots, generationPath, historyPath, transactionPath];

async function filesBytes(files: FilePort): Promise<(string | null)[]> {
  return Promise.all(evidencePaths.map(path => files.read(path)));
}

async function seed(t: { after(fn: () => Promise<void>): void }) {
  const path = await mkdtemp(join(tmpdir(), 'be009-corruption-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const storage = await openNodeStore(path);
  const repo = new ThreeSlotSaveRepository({ ...storage, domain, versions, newId: randomUUID });
  const state = initializeState(config, { playerId: 'player', saveEpoch: 'corrupt.epoch', at: start, rootSeed: 42 });
  unwrap(await repo.beginEpoch(state.saveEpoch));
  assert.equal((await repo.commit(state, null)).kind, 'COMMITTED');
  return { path, storage, state };
}

async function destroyAllAuthority(files: FilePort): Promise<void> {
  await files.write(generationPath, 'bad-generation');
  await files.write(historyPath, 'bad-history');
  await files.write(transactionPath, 'bad-transaction');
  for (const slot of slots) await files.write(slot, 'bad-slot');
}

test('C04-T01: with every authority corrupted, repository recovery, deletion and new generations all stay refused', async t => {
  const { storage } = await seed(t);
  await destroyAllAuthority(storage.files);
  const damaged = await filesBytes(storage.files);
  const repo = () => new ThreeSlotSaveRepository({ ...storage, domain, versions, newId: randomUUID });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    assert.deepEqual(await repo().load(), { kind: 'CORRUPT', detail: 'untrusted save generation or conflicting evidence' });
    const recovered = await repo().recover({ owner, mode: 'STANDARD' });
    assert.equal(recovered.outcome, 'FAILED');
    assert.notEqual(recovered.outcome, 'RECOVERED_VALID');
    assert.deepEqual(await filesBytes(storage.files), damaged);
  }
  assert.deepEqual(await repo().observe(), { ok: false, error: { code: 'SAVE_CORRUPT', retryable: false, detail: 'no verifiable generation to retire' } });
  const cleared = await repo().clear({ domain, identity: null, revision: null, evidenceHash: 'fabricated' });
  assert.equal(cleared.ok, false);
  if (!cleared.ok) assert.equal(cleared.error.code, 'CONFIRM_REQUIRED');
  const begun = await repo().beginEpoch('forged.epoch');
  assert.equal(begun.ok, false);
  if (!begun.ok) assert.equal(begun.error.code, 'SAVE_UNCERTAIN');
  assert.deepEqual(await filesBytes(storage.files), damaged);
});

test('C04-T02: application initialize, startNewGame, recoverSave and deletion never bypass the frozen diagnosis', async t => {
  const { path, storage } = await seed(t);
  await destroyAllAuthority(storage.files);
  const damaged = await filesBytes(storage.files);
  const app = createPersistentGameApplication({
    storageDomain: domain, versions, engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => start, monotonicNowMs: () => 0 }, storage,
  });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const init = unwrap(await app.initialize());
    assert.equal(init.state, 'ERROR');
    const persistence = app.read.persistence();
    assert.equal(persistence.status, 'FROZEN');
    if (persistence.status === 'FROZEN') assert.equal(persistence.reason, 'SAVE_CORRUPT');
    assert.deepEqual(await filesBytes(storage.files), damaged);
  }
  const newGame = await app.startNewGame();
  assert.equal(newGame.ok, false);
  if (!newGame.ok) assert.equal(newGame.error.code, 'SAVE_CORRUPT');
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const recovery = await app.recoverSave({ mode: 'STANDARD' });
    assert.equal(recovery.outcome, 'FAILED');
    const persistence = app.read.persistence();
    assert.equal(persistence.status, 'FROZEN');
    if (persistence.status === 'FROZEN') assert.equal(persistence.reason, 'SAVE_CORRUPT');
    assert.equal(app.read.commandMetadata().runState, 'ERROR');
  }
  const confirmation = await app.recoverSave({
    mode: 'CONFIRM_CORRUPT_MARKER',
    confirmation: { token: 'forged-token', binding: { domain, identity: { generation: '1', epoch: 'corrupt.epoch' },
      expectedCorruptMarkerSha256: '0'.repeat(64), expectedValidRevision: '1', expectedSlotsSnapshotSha256: '0'.repeat(64) } },
  });
  assert.equal(confirmation.outcome, 'FAILED');
  const challenge = await app.requestDelete();
  assert.equal(challenge.ok, false);
  if (!challenge.ok) assert.equal(challenge.error.code, 'SAVE_CORRUPT');
  const confirmed = await app.confirmDelete('forged-token');
  assert.equal(confirmed.ok, false);
  if (!confirmed.ok) assert.equal(confirmed.error.code, 'CONFIRM_REQUIRED');
  assert.equal(app.read.persistence().status, 'FROZEN');
  assert.deepEqual(await filesBytes(storage.files), damaged);
  void path;
});

test('C04-T03: an old corrupt-marker confirmation cannot authorize a later fully damaged scan', async t => {
  const { storage } = await seed(t);
  await storage.files.write(transactionPath, 'bad-marker');
  const repo = new ThreeSlotSaveRepository({ ...storage, domain, versions, newId: randomUUID });
  const load = await repo.load();
  assert.equal(load.kind, 'FROZEN');
  const preview = load.corruptMarkerPreview;
  assert.equal(preview?.canConfirmRecovery, true);
  const confirmation = preview.confirmation;
  await storage.files.write(generationPath, 'bad-generation');
  await storage.files.write(historyPath, 'bad-history');
  for (const slot of slots) await storage.files.write(slot, 'bad-slot');
  const damaged = await filesBytes(storage.files);
  const replay = await repo.recover({ owner, mode: 'CONFIRM_CORRUPT_MARKER', confirmation });
  assert.equal(replay.outcome, 'FAILED');
  assert.notEqual(replay.outcome, 'RECOVERED_VALID');
  assert.deepEqual(await filesBytes(storage.files), damaged);

  const app = createPersistentGameApplication({
    storageDomain: domain, versions, engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => start, monotonicNowMs: () => 0 }, storage,
  });
  unwrap(await app.initialize());
  const old = await app.recoverSave({ mode: 'CONFIRM_CORRUPT_MARKER', confirmation });
  assert.equal(old.outcome, 'FAILED');
  assert.equal(app.read.persistence().status, 'FROZEN');
  assert.deepEqual(await filesBytes(storage.files), damaged);
});

test('C04-T04: controllable deletion still works for a damaged generation with trustworthy history', async t => {
  const { storage } = await seed(t);
  await storage.files.write(generationPath, 'bad-generation');
  const app = createPersistentGameApplication({
    storageDomain: domain, versions, engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => start, monotonicNowMs: () => 0 }, storage,
  });
  assert.equal(unwrap(await app.initialize()).state, 'ERROR');
  const challenge = unwrap(await app.requestDelete());
  unwrap(await app.confirmDelete(challenge.token));
  assert.equal(app.read.commandMetadata().runState, 'DELETED');
  const created = unwrap(await app.startNewGame());
  assert.equal(created.physicalRevision, '1');
  assert.equal(created.identity.generation, '3');
  assert.equal(app.read.commandMetadata().runState, 'RUNNING');
  assert.equal(app.read.player().gold, config.initial.gold);
});
