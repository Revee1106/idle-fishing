import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import type { FilePort, GameState, RecoveryResult } from '@idle-fishing/contracts';
import { createProductionFishingEngine, initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { createPersistentGameApplication, ThreeSlotSaveRepository } from '../../../packages/game-application/src/index.ts';
import { generationPath, historyPath, slots, transactionPath } from '../../../packages/game-application/src/save-format.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const config = commandConfig();
const versions = versionsFor(config);
const start = config.world.anchorRealMs;
const owner = { isDestroyed: () => false };
const domain = 'recovery-clock';
type NodeStore = Awaited<ReturnType<typeof openNodeStore>>;

function candidate(): GameState {
  return initializeState(config, { playerId: 'player', saveEpoch: 'clock.epoch', at: start, rootSeed: 42 });
}

function application(storage: NodeStore, clock: { wallNowMs(): number; monotonicNowMs(): number }, files: FilePort = storage.files, storageDomain = 'app-clock') {
  return createPersistentGameApplication({
    storageDomain, versions, engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 }, clock,
    storage: { ...storage, files },
  });
}

async function disk(t: TestContext, recoveryWall: () => number, storageDomain = domain) {
  const path = await mkdtemp(join(tmpdir(), 'idle-fishing-be009-clock-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const storage = await openNodeStore(path);
  const open = (files: FilePort = storage.files) => new ThreeSlotSaveRepository({
    domain: storageDomain, files, lock: storage.lock, versions, newId: randomUUID, recoveryWall,
  });
  return { path, files: storage.files, storage, open };
}

async function seed(t: TestContext, recoveryWall: () => number) {
  const store = await disk(t, recoveryWall);
  const repo = store.open();
  unwrap(await repo.beginEpoch(candidate().saveEpoch));
  assert.equal((await repo.commit(candidate(), null)).kind, 'COMMITTED');
  return { ...store, repo };
}

async function bytes(files: FilePort): Promise<(string | null)[]> {
  return Promise.all([...slots, generationPath, historyPath, transactionPath].map(path => files.read(path)));
}

test('CLOCK-R01: recovery one millisecond below highWater returns CLOCK_ERROR before any write and keeps the confirmation', async t => {
  let wall = start;
  const { files, repo } = await seed(t, () => wall);
  await files.write(transactionPath, 'bad-marker');
  const load = await repo.load();
  assert.equal(load.kind, 'FROZEN');
  const preview = load.corruptMarkerPreview;
  assert.equal(preview?.canConfirmRecovery, true);
  const confirmation = preview.confirmation;
  const before = await bytes(files);
  wall = start - 1;
  const rejected = await repo.recover({ owner, mode: 'CONFIRM_CORRUPT_MARKER', confirmation });
  assert.deepEqual(rejected, { outcome: 'FAILED', reason: 'CLOCK_ERROR' });
  assert.deepEqual(await bytes(files), before);
  wall = start;
  const recovered = await repo.recover({ owner, mode: 'CONFIRM_CORRUPT_MARKER', confirmation });
  assert.equal(recovered.outcome, 'RECOVERED_VALID');
  assert.equal(await files.read(transactionPath), null);
  const replay = await repo.recover({ owner, mode: 'CONFIRM_CORRUPT_MARKER', confirmation });
  assert.equal(replay.outcome, 'FAILED');
  assert.notEqual((replay as Extract<RecoveryResult, { outcome: 'FAILED' }>).reason, 'CLOCK_ERROR');
});

test('CLOCK-R01b: recovery at exactly highWater is legal', async t => {
  const { files, repo } = await seed(t, () => start);
  await files.write(transactionPath, 'bad-marker');
  const load = await repo.load();
  assert.equal(load.kind, 'FROZEN');
  const preview = load.corruptMarkerPreview;
  assert.equal(preview?.canConfirmRecovery, true);
  const recovered = await repo.recover({ owner, mode: 'CONFIRM_CORRUPT_MARKER', confirmation: preview.confirmation });
  assert.equal(recovered.outcome, 'RECOVERED_VALID');
});

test('CLOCK-R01c: invalid wall samples are structured CLOCK_ERROR with zero writes', async t => {
  for (const invalid of [Number.NaN, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    let wall = start;
    const { files, repo } = await seed(t, () => wall);
    await files.write(transactionPath, 'bad-marker');
    const before = await bytes(files);
    wall = invalid;
    assert.deepEqual(await repo.recover({ owner, mode: 'STANDARD' }), { outcome: 'FAILED', reason: 'CLOCK_ERROR' });
    assert.deepEqual(await bytes(files), before);
  }
});

test('CLOCK-R01d: the exact pending first candidate survives a clock rejection and recovers after correction', async t => {
  let wall = start;
  const store = await disk(t, () => wall, 'recovery-clock-pending');
  let failWrite = true;
  const port: FilePort = {
    ...store.storage.files,
    write: async (path, raw) => {
      if (failWrite && path === slots[0]) throw new Error('disk full');
      await store.storage.files.write(path, raw);
    },
  };
  const pending = store.open(port);
  const state = candidate();
  unwrap(await pending.beginEpoch(state.saveEpoch));
  assert.equal((await pending.commit(state, null)).kind, 'UNCERTAIN');
  const marker = await store.storage.files.read(transactionPath);
  assert.notEqual(marker, null);
  failWrite = false;
  wall = start - 1;
  const request = { owner, mode: 'STANDARD', initialCommitState: state } as const;
  assert.deepEqual(await pending.recover(request), { outcome: 'FAILED', reason: 'CLOCK_ERROR' });
  assert.equal(await store.storage.files.read(transactionPath), marker);
  assert.deepEqual(await store.open().load(), { kind: 'FROZEN', reason: 'PENDING_RECOVERY_REQUIRED', confirmedFloor: null });
  wall = start;
  const recovered = await pending.recover(request);
  assert.equal(recovered.outcome, 'RECOVERED_VALID');
  assert.equal(recovered.save.revision, '1');
  assert.deepEqual(recovered.save.state, state);
});

test('CLOCK-R02: application recovery preserves the original diagnosis, preview and files on CLOCK_ERROR', async t => {
  const path = await mkdtemp(join(tmpdir(), 'be009-app-clock-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const storage = await openNodeStore(path);
  let wall = start;
  const initial = application(storage, { wallNowMs: () => start, monotonicNowMs: () => 0 });
  unwrap(await initial.initialize());
  await storage.files.write(transactionPath, 'bad-marker');
  const app = application(storage, { wallNowMs: () => wall, monotonicNowMs: () => 0 });
  unwrap(await app.initialize());
  const frozen = app.read.persistence();
  assert.equal(frozen.status, 'FROZEN');
  assert.ok(frozen.corruptMarkerPreview?.canConfirmRecovery);
  const filesBefore = await bytes(storage.files);
  wall = start - 1;
  const rejected = await app.recoverSave({ mode: 'CONFIRM_CORRUPT_MARKER', confirmation: frozen.corruptMarkerPreview.confirmation });
  assert.deepEqual(rejected, { outcome: 'FAILED', reason: 'CLOCK_ERROR' });
  assert.deepEqual(app.read.persistence(), frozen);
  assert.equal(app.read.commandMetadata().runState, 'ERROR');
  assert.deepEqual(await bytes(storage.files), filesBefore);
  wall = start;
  const recovered = await app.recoverSave({ mode: 'CONFIRM_CORRUPT_MARKER', confirmation: frozen.corruptMarkerPreview.confirmation });
  assert.equal(recovered.outcome, 'RECOVERED_VALID');
  assert.equal(app.read.commandMetadata().runState, 'RUNNING');
  assert.equal(app.read.persistence().status, 'READY');
});

test('CLOCK-R03: a failed first commit keeps its pending candidate across a clock rejection', async t => {
  const path = await mkdtemp(join(tmpdir(), 'be009-app-pending-clock-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const storage = await openNodeStore(path);
  let wall = start;
  let failWrite = false;
  const app = application(storage, { wallNowMs: () => wall, monotonicNowMs: () => 0 }, {
    ...storage.files,
    write: async (name, text) => {
      if (failWrite && name === slots[0]) throw new Error('first write rejected');
      await storage.files.write(name, text);
    },
  }, 'app-pending-clock');
  unwrap(await app.initialize());
  unwrap(await app.confirmDelete(unwrap(await app.requestDelete()).token));
  failWrite = true;
  assert.equal((await app.startNewGame()).ok, false);
  failWrite = false;
  const frozen = app.read.persistence();
  assert.equal(frozen.status, 'FROZEN');
  const filesBefore = await bytes(storage.files);
  wall = start - 1;
  const rejected = await app.recoverSave({ mode: 'STANDARD' });
  assert.deepEqual(rejected, { outcome: 'FAILED', reason: 'CLOCK_ERROR' });
  assert.deepEqual(app.read.persistence(), frozen);
  assert.deepEqual(await bytes(storage.files), filesBefore);
  wall = start;
  const recovered = await app.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'RECOVERED_VALID');
  assert.equal(recovered.save.revision, '1');
  assert.equal(app.read.commandMetadata().runState, 'RUNNING');
  assert.equal(app.read.player().gold, config.initial.gold);
});

test('CLOCK-R04: a later clock sample keeps the real committed recovery and only gates business writes', async t => {
  const path = await mkdtemp(join(tmpdir(), 'be009-app-late-clock-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const storage = await openNodeStore(path);
  const initial = application(storage, { wallNowMs: () => start, monotonicNowMs: () => 0 }, storage.files, 'app-late-clock');
  unwrap(await initial.initialize());
  await storage.files.write(transactionPath, 'bad-marker');
  let mono = -1;
  const app = application(storage, { wallNowMs: () => start, monotonicNowMs: () => mono }, storage.files, 'app-late-clock');
  unwrap(await app.initialize());
  const persistence = app.read.persistence();
  assert.equal(persistence.status, 'FROZEN');
  const preview = persistence.corruptMarkerPreview;
  assert.ok(preview?.canConfirmRecovery);
  const result = await app.recoverSave({ mode: 'CONFIRM_CORRUPT_MARKER', confirmation: preview.confirmation });
  assert.deepEqual(result, { outcome: 'FAILED', reason: 'CLOCK_ERROR' });
  // The physical recovery really happened: the marker is gone and READY holds.
  assert.equal(await storage.files.read(transactionPath), null);
  assert.equal(app.read.persistence().status, 'READY');
  assert.equal(app.read.commandMetadata().runState, 'ERROR');
  const blocked = await app.dispatch({ seq: '1', expectedRevision: '0', command: { type: 'START_FISHING' } });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.equal(blocked.error.code, 'NOT_RUNNING');
  mono = 0;
  unwrap(await app.onShow());
  assert.equal(app.read.commandMetadata().runState, 'RUNNING');
  assert.equal(app.read.player().gold, config.initial.gold);
});
