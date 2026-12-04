import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { FilePort, GameState } from '@idle-fishing/contracts';
import { createProductionFishingEngine } from '../../../packages/game-core/src/engine/index.ts';
import {
  ThreeSlotSaveRepository, createPersistentGameApplication, type GameApplication,
} from '../../../packages/game-application/src/index.ts';
import {
  generationPath, historyPath, makeEnvelope, slots, transactionPath, writeMetadata,
} from '../../../packages/game-application/src/save-format.ts';
import { commandConfig, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const config = commandConfig();
const versions = versionsFor(config);
const start = config.world.anchorRealMs;
const domain = 'first-recovery';

type Store = Awaited<ReturnType<typeof openNodeStore>>;

async function pendingDirectory(t: TestContext): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), 'be009-first-recovery-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const child = spawnSync(process.execPath, [
    fileURLToPath(new URL('./first-commit-child.ts', import.meta.url)), path,
  ], { encoding: 'utf8', timeout: 90_000 });
  assert.equal(child.status, 76, child.stdout + child.stderr);
  return path;
}

async function originalState(store: Store): Promise<GameState> {
  for (const name of slots) {
    const raw = await store.files.read(name);
    if (raw === null) continue;
    const envelope = JSON.parse(raw) as { payload: string; revision: string };
    if (envelope.revision === '1') return JSON.parse(envelope.payload) as GameState;
  }
  throw new Error('no revision 1 slot');
}

function application(store: Store, wall: () => number, files: FilePort = store.files): GameApplication {
  return createPersistentGameApplication({
    storageDomain: domain, versions, engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: wall, monotonicNowMs: () => 0 },
    storage: { ...store, files },
  });
}

test('D03-T01: a first candidate confirmed by trusted history recovers after refresh at the next physical revision', async t => {
  const path = await pendingDirectory(t);
  const store = await openNodeStore(path);
  const original = await originalState(store);
  const app = application(store, () => start);
  assert.equal((await app.initialize()).ok, true);
  assert.equal(app.read.commandMetadata().runState, 'ERROR');
  const recovered = await app.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'RECOVERED_VALID');
  assert.equal(recovered.save.revision, '2');
  assert.deepEqual(recovered.save.state, original);
  assert.equal(app.read.commandMetadata().runState, 'RUNNING');
  assert.equal(app.read.player().gold, original.gold);
  assert.equal(app.read.player().level, original.level);
  assert.equal(await store.files.read(transactionPath), null);
  const repo = new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID });
  const load = await repo.load();
  assert.equal(load.kind, 'VALID');
  assert.equal(load.revision, '2');
  assert.deepEqual(load.state, original);
  // A second initialize is an idempotent status read; a second recovery is gated.
  assert.equal((await app.initialize()).ok, true);
  const again = await app.recoverSave({ mode: 'STANDARD' });
  assert.equal(again.outcome, 'FAILED');
  assert.equal(app.read.player().gold, original.gold);
});

async function negative(t: TestContext, corrupt: (path: string, store: Store) => Promise<void>, wall = () => start) {
  const path = await pendingDirectory(t);
  const store = await openNodeStore(path);
  const original = await originalState(store);
  await corrupt(path, store);
  const app = application(store, wall);
  await app.initialize();
  const result = await app.recoverSave({ mode: 'STANDARD' });
  assert.notEqual(result.outcome, 'RECOVERED_VALID');
  const load = await new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID }).load();
  if (load.kind === 'VALID') assert.deepEqual(load.state, original);
  return { result, path, store };
}

test('D03-T02: missing or damaged trusted history still rejects', async t => {
  const missing = await negative(t, async (_path, store) => { await store.files.remove(historyPath); });
  assert.equal(missing.result.outcome, 'FAILED');
  const damaged = await negative(t, async (_path, store) => { await store.files.write(historyPath, 'bad-history'); });
  assert.equal(damaged.result.outcome, 'FAILED');
});

test('D03-T03: a candidate hash mismatch or wrong target slot rejects', async t => {
  const mismatch = await negative(t, async (_path, store) => {
    const marker = JSON.parse((await store.files.read(transactionPath))!) as { body: Record<string, unknown> };
    await writeMetadata(store.files, domain, transactionPath, { ...marker.body, candidate: '0'.repeat(64) });
  });
  assert.equal(mismatch.result.outcome, 'FAILED');
  const wrongSlot = await negative(t, async (_path, store) => {
    const marker = JSON.parse((await store.files.read(transactionPath))!) as { body: Record<string, unknown> };
    await writeMetadata(store.files, domain, transactionPath, { ...marker.body, slot: 2 });
  });
  assert.equal(wrongSlot.result.outcome, 'FAILED');
});

test('D03-T04: a wrong generation or a damaged target slot rejects', async t => {
  const generation = await negative(t, async (_path, store) => {
    await writeMetadata(store.files, domain, generationPath, { generation: '1', epoch: 'other.epoch', retired: [] });
  });
  assert.equal(generation.result.outcome, 'FAILED');
  const damaged = await negative(t, async (_path, store) => {
    await store.files.write(slots[0], 'bad-slot');
  });
  assert.equal(damaged.result.outcome, 'FAILED');
});

test('D03-T05: an extra conflicting complete revision prevents the trusted-history exception', async t => {
  const result = await negative(t, async (_path, store) => {
    const original = await originalState(store);
    const conflicting = { ...original, stateRevision: '1' };
    await store.files.write(slots[2], JSON.stringify(makeEnvelope(conflicting, '2')));
  });
  assert.equal(result.result.outcome, 'FAILED');
  const load = await new ThreeSlotSaveRepository({ ...result.store, domain, versions, newId: randomUUID }).load();
  assert.notEqual(load.kind, 'VALID');
});

test('D03-T06: a rolled-back wall clock returns CLOCK_ERROR and performs no recovery write', async t => {
  const path = await pendingDirectory(t);
  const store = await openNodeStore(path);
  const before = await Promise.all([...slots, generationPath, historyPath, transactionPath].map(name => store.files.read(name)));
  const app = application(store, () => start - 1);
  await app.initialize();
  const result = await app.recoverSave({ mode: 'STANDARD' });
  assert.deepEqual(result, { outcome: 'FAILED', reason: 'CLOCK_ERROR' });
  assert.deepEqual(await Promise.all([...slots, generationPath, historyPath, transactionPath].map(name => store.files.read(name))), before);
});

for (const fault of ['slot', 'history', 'clear'] as const) {
  test(`D03-T07: a checkpoint ${fault} failure is frozen, retried safely and grants no extra assets`, async t => {
    const path = await pendingDirectory(t);
    const store = await openNodeStore(path);
    const original = await originalState(store);
    let fail = true;
    const files: FilePort = {
      ...store.files,
      async write(name, text) {
        if (fail && fault === 'slot' && name === slots[1]) throw new Error('checkpoint slot write failed');
        if (fail && fault === 'history' && name === historyPath) throw new Error('checkpoint history failed');
        await store.files.write(name, text);
      },
      async remove(name) {
        if (fail && fault === 'clear' && name === transactionPath) throw new Error('checkpoint clear failed');
        await store.files.remove(name);
      },
    };
    const failing = application(store, () => start, files);
    await failing.initialize();
    const first = await failing.recoverSave({ mode: 'STANDARD' });
    assert.equal(first.outcome, 'FAILED');
    assert.equal(failing.read.persistence().status, 'FROZEN');
    fail = false;
    const retry = await failing.recoverSave({ mode: 'STANDARD' });
    assert.equal(retry.outcome, 'RECOVERED_VALID');
    assert.deepEqual(retry.save.state, original);
    assert.equal(failing.read.player().gold, original.gold);
    assert.equal(failing.read.player().level, original.level);
  });
}
