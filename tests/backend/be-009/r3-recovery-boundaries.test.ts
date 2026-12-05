import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { FilePort, GameState } from '@idle-fishing/contracts';
import { canonicalStringify } from '@idle-fishing/game-config';
import { createProductionFishingEngine, initializeState } from '../../../packages/game-core/src/engine/index.ts';
import {
  ThreeSlotSaveRepository, createPersistentGameApplication,
} from '../../../packages/game-application/src/index.ts';
import { makeEnvelope, slots, transactionPath } from '../../../packages/game-application/src/save-format.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const config = commandConfig();
const versions = versionsFor(config);
const start = config.world.anchorRealMs;
const domain = 'recovery-r3';
type Store = Awaited<ReturnType<typeof openNodeStore>>;

async function fixture(t: test.TestContext) {
  const path = await mkdtemp(join(tmpdir(), 'be009-recovery-r3-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return { path, store: await openNodeStore(path) };
}

function bytes(path: string): Promise<[string, string][]> {
  return readdir(path).then(async names => {
    const sorted = [...names].sort();
    return Promise.all(sorted.map(async name =>
      [name, createHash('sha256').update(await readFile(join(path, name))).digest('hex')] as [string, string]));
  });
}

function repo(store: Store, wall: () => number = () => start) {
  return new ThreeSlotSaveRepository({
    ...store, domain, versions, newId: randomUUID, recoveryWall: wall,
  });
}

function app(store: Store, wall: () => number = () => start, files: FilePort = store.files) {
  return createPersistentGameApplication({
    storageDomain: domain, versions, engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: wall, monotonicNowMs: () => 0 },
    storage: { ...store, files },
  });
}

async function seeded(t: test.TestContext) {
  const { path, store } = await fixture(t);
  const initial = initializeState(config, { playerId: 'player', saveEpoch: 'recovery-r3.epoch', at: start, rootSeed: 42 });
  const writer = repo(store);
  unwrap(await writer.beginEpoch(initial.saveEpoch));
  assert.equal((await writer.commit(initial, null)).kind, 'COMMITTED');
  return { path, store, initial };
}

test('FR-004-R3-01: an unbound same-epoch high slot cannot decide a clock diagnosis', async t => {
  const { path, store } = await seeded(t);
  const loaded = await repo(store).load();
  assert.equal(loaded.kind, 'VALID');
  if (loaded.kind !== 'VALID') return;
  const orphan = structuredClone(loaded.state) as GameState;
  orphan.clock.highWaterMs += 10_000;
  await store.files.write(slots[1], canonicalStringify(makeEnvelope(orphan, '2')));
  const before = await bytes(path);
  const current = app(store);
  await current.initialize();
  const view = current.read.persistence();
  assert.equal(view.status, 'FROZEN');
  assert.equal(view.status === 'FROZEN' ? view.reason : null, 'REVISION_REGRESSION_PENDING_RECOVERY');
  const outcome = await current.recoverSave({ mode: 'STANDARD' });
  assert.equal(outcome.outcome, 'FAILED');
  assert.equal(outcome.outcome === 'FAILED' ? outcome.reason : null, 'REVISION_REGRESSION_PENDING_RECOVERY');
  assert.deepEqual(await bytes(path), before);
  assert.equal((await repo(store).load()).kind, 'FROZEN');
});

test('FR-005-R3-01: a failed checkpoint clear publishes the freshly confirmed floor and backup', async t => {
  const { path, store } = await fixture(t);
  let failClear = true;
  const files: FilePort = {
    ...store.files,
    async remove(name) {
      if (failClear && name === transactionPath) throw new Error('clear failure after confirmed history');
      return store.files.remove(name);
    },
  };
  const first = app(store, () => start, files);
  const init = await first.initialize();
  assert.equal(init.ok, false);
  if (!init.ok) assert.equal(init.error.code, 'SAVE_UNCERTAIN');
  const reopening = app(store, () => start, files);
  await reopening.initialize();
  const initialView = reopening.read.persistence();
  assert.equal(initialView.status, 'FROZEN');
  if (initialView.status === 'FROZEN') assert.equal(initialView.confirmedFloor, '1');
  const recovery = await reopening.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovery.outcome, 'FAILED');
  const actual = await repo(store).load();
  assert.equal(actual.kind, 'FROZEN');
  if (actual.kind === 'FROZEN') {
    assert.equal(actual.confirmedFloor, '2');
    assert.equal(actual.backup?.revision, '2');
  }
  const view = reopening.read.persistence();
  assert.equal(view.status, 'FROZEN');
  if (view.status === 'FROZEN') {
    assert.equal(view.confirmedFloor, '2');
    assert.equal(view.backupRevision, '2');
  }
  failClear = false;
  const retry = await reopening.recoverSave({ mode: 'STANDARD' });
  assert.equal(retry.outcome, 'RECOVERED_VALID');
  assert.equal(reopening.read.persistence().status, 'READY');
  void path;
});
