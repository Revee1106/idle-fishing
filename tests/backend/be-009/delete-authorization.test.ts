import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import type { FilePort, Id } from '@idle-fishing/contracts';
import { createProductionFishingEngine } from '../../../packages/game-core/src/engine/index.ts';
import {
  ThreeSlotSaveRepository, createPersistentGameApplication, type GameApplication,
} from '../../../packages/game-application/src/index.ts';
import { generationPath, historyPath, slots, transactionPath } from '../../../packages/game-application/src/save-format.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const config = commandConfig();
const versions = versionsFor(config);
const start = config.world.anchorRealMs;
const domain = 'delete-auth';
const evidencePaths = [...slots, generationPath, historyPath, transactionPath];

type Store = Awaited<ReturnType<typeof openNodeStore>>;

async function bytes(dir: string): Promise<[string, string][]> {
  const names = (await readdir(dir)).sort();
  return Promise.all(names.map(async name => [name, createHash('sha256').update(await readFile(join(dir, name))).digest('hex')] as [string, string]));
}

async function fixture(t: TestContext, files?: (store: Store) => FilePort) {
  const path = await mkdtemp(join(tmpdir(), 'be009-delete-auth-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const store = await openNodeStore(path);
  return { path, store, files: files?.(store) ?? store.files };
}

function application(store: Store, wall: () => number, files: FilePort = store.files): GameApplication {
  return createPersistentGameApplication({
    storageDomain: domain, versions, engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: wall, monotonicNowMs: () => 0 },
    storage: { ...store, files },
  });
}

async function liveApp(t: TestContext, wall: { value: number }, files?: (store: Store) => FilePort) {
  const { path, store } = await fixture(t, files);
  const app = application(store, () => wall.value, files ? files(store) : store.files);
  unwrap(await app.initialize());
  return { path, store, app };
}

test('DELETE-AUTH-T01: an ordinary confirmation still deletes and clears the generation', async t => {
  const wall = { value: start };
  const { store, app } = await liveApp(t, wall);
  const challenge = unwrap(await app.requestDelete());
  unwrap(await app.confirmDelete(challenge.token));
  assert.equal(app.read.commandMetadata().runState, 'DELETED');
  assert.deepEqual(await new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID }).load(), { kind: 'DELETED' });
  assert.equal((await app.confirmDelete(challenge.token)).ok, false);
});

test('DELETE-AUTH-T02: a token that expires while waiting for the storage lock cannot write a tombstone', async t => {
  const wall = { value: start };
  const { path, store } = await fixture(t);
  let observed!: () => void;
  const attempt = new Promise<void>(resolve => { observed = resolve; });
  let armed = false;
  const wrapped: Store = { ...store, lock: {
    run(lockDomain, task) {
      if (armed) observed();
      return store.lock.run(lockDomain, task);
    },
  } };
  const app = application(wrapped, () => wall.value, wrapped.files);
  unwrap(await app.initialize());
  const challenge = unwrap(await app.requestDelete());
  const before = await bytes(path);
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  let acquired!: () => void;
  const inside = new Promise<void>(resolve => { acquired = resolve; });
  const blocking = store.lock.run(domain, async () => { acquired(); await held; });
  await inside;
  armed = true;
  const confirmation = app.confirmDelete(challenge.token);
  await attempt;
  wall.value = challenge.expiresAt + 1;
  release();
  await blocking;
  const result = await confirmation;
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'CONFIRM_REQUIRED');
  assert.deepEqual(await bytes(path), before);
  assert.equal(app.read.commandMetadata().runState, 'RUNNING');
  const load = await new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID }).load();
  assert.equal(load.kind, 'VALID');
  assert.equal((await app.confirmDelete(challenge.token)).ok, false, 'the expired token cannot be reused');
});

test('DELETE-AUTH-T03: evidence scanning that crosses the deadline is rejected before the tombstone', async t => {
  const wall = { value: start };
  let armed = false;
  const { path, store, app } = await liveApp(t, wall, store => ({
    ...store.files,
    async read(name) {
      const value = await store.files.read(name);
      if (armed) {
        armed = false;
        wall.value = start + config.persistence.deleteConfirmMs + 1;
      }
      return value;
    },
  }));
  const challenge = unwrap(await app.requestDelete());
  const before = await bytes(path);
  armed = true;
  const result = await app.confirmDelete(challenge.token);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'CONFIRM_REQUIRED');
  assert.deepEqual(await bytes(path), before);
  assert.equal(app.read.commandMetadata().runState, 'RUNNING');
});

test('DELETE-AUTH-T04: the exact expiry boundary is valid and one millisecond later is not', async t => {
  const wall = { value: start };
  const { app } = await liveApp(t, wall);
  const first = unwrap(await app.requestDelete());
  wall.value = first.expiresAt;
  unwrap(await app.confirmDelete(first.token));
  assert.equal(app.read.commandMetadata().runState, 'DELETED');

  const secondWall = { value: start };
  const second = await liveApp(t, secondWall);
  const challenge = unwrap(await second.app.requestDelete());
  secondWall.value = challenge.expiresAt + 1;
  const rejected = await second.app.confirmDelete(challenge.token);
  assert.equal(rejected.ok, false);
  if (!rejected.ok) assert.equal(rejected.error.code, 'CONFIRM_REQUIRED');
  assert.equal(second.app.read.commandMetadata().runState, 'RUNNING');
});

test('DELETE-AUTH-T05: invalid and rolled-back clocks cannot extend or revive a token', async t => {
  const wall = { value: start };
  const { path, store, app } = await liveApp(t, wall);
  const challenge = unwrap(await app.requestDelete());
  const before = await bytes(path);
  wall.value = start + config.persistence.deleteConfirmMs + 1;
  const expired = await app.confirmDelete(challenge.token);
  assert.equal(expired.ok, false);
  assert.equal(app.read.commandMetadata().runState, 'RUNNING');
  wall.value = start;
  const rolledBack = await app.confirmDelete(challenge.token);
  assert.equal(rolledBack.ok, false);
  if (!rolledBack.ok) assert.equal(rolledBack.error.code, 'CONFIRM_REQUIRED');
  assert.deepEqual(await bytes(path), before);

  const freshWall = { value: start };
  const fresh = await liveApp(t, freshWall);
  const second = unwrap(await fresh.app.requestDelete());
  freshWall.value = Number.NaN;
  const invalid = await fresh.app.confirmDelete(second.token);
  assert.equal(invalid.ok, false);
  if (!invalid.ok) assert.equal(invalid.error.code, 'CONFIRM_REQUIRED');
  assert.equal(fresh.app.read.commandMetadata().runState, 'RUNNING');

  const direct = new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID });
  const observation = unwrap(await direct.observe());
  const rejected = await direct.clearAuthorized(
    { domain, ...observation },
    { token: 'forged', issuedAt: start + 10, expiresAt: start + 20, now: () => start },
  );
  assert.equal(rejected.ok, false);
  if (!rejected.ok) assert.equal(rejected.error.code, 'CONFIRM_REQUIRED');
});

test('DELETE-AUTH-T06: after an expired rejection a fresh challenge deletes normally', async t => {
  const wall = { value: start };
  const { store, app } = await liveApp(t, wall);
  const first = unwrap(await app.requestDelete());
  wall.value = first.expiresAt + 1;
  assert.equal((await app.confirmDelete(first.token)).ok, false);
  const second = unwrap(await app.requestDelete());
  assert.notEqual(second.token, first.token);
  unwrap(await app.confirmDelete(second.token));
  assert.equal(app.read.commandMetadata().runState, 'DELETED');
  assert.equal((await new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID }).load()).kind, 'DELETED');
});

test('DELETE-AUTH-T07: a tombstone write that starts before expiry completes safely after it', async t => {
  const wall = { value: start };
  let armed = false;
  const { path, store, app } = await liveApp(t, wall, store => ({
    ...store.files,
    async write(name, text) {
      await store.files.write(name, text);
      if (armed && name === generationPath) {
        armed = false;
        wall.value = start + config.persistence.deleteConfirmMs + 5;
      }
    },
  }));
  const challenge = unwrap(await app.requestDelete());
  armed = true;
  unwrap(await app.confirmDelete(challenge.token));
  assert.equal(app.read.commandMetadata().runState, 'DELETED');
  assert.deepEqual(await new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID }).load(), { kind: 'DELETED' });
  void path;
});

test('DELETE-AUTH-T08: verifiable FROZEN evidence keeps controlled deletion; unverifiable identity still refuses', async t => {
  const wall = { value: start };
  const { store, app } = await liveApp(t, wall);
  await store.files.write(generationPath, 'bad-generation');
  const frozen = application(store, () => wall.value);
  assert.equal(unwrap(await frozen.initialize()).state, 'ERROR');
  const challenge = unwrap(await frozen.requestDelete());
  unwrap(await frozen.confirmDelete(challenge.token));
  assert.equal(frozen.read.commandMetadata().runState, 'DELETED');

  const other = await fixture(t);
  await other.store.files.write(generationPath, 'bad-generation');
  await other.store.files.write(historyPath, 'bad-history');
  await other.store.files.write(transactionPath, 'bad-transaction');
  for (const slot of slots) await other.store.files.write(slot, 'bad-slot');
  const damaged = await bytes(other.path);
  const blocked = application(other.store, () => wall.value);
  assert.equal(unwrap(await blocked.initialize()).state, 'ERROR');
  const denied = await blocked.requestDelete();
  assert.equal(denied.ok, false);
  if (!denied.ok) assert.equal(denied.error.code, 'SAVE_CORRUPT');
  assert.deepEqual(await bytes(other.path), damaged);
});
