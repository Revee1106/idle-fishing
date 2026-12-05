import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { FilePort, GameState } from '@idle-fishing/contracts';
import { createProductionFishingEngine } from '../../../packages/game-core/src/engine/index.ts';
import {
  ThreeSlotSaveRepository, createPersistentGameApplication,
} from '../../../packages/game-application/src/index.ts';
import {
  historyPath, slots, transactionPath, writeMetadata,
} from '../../../packages/game-application/src/save-format.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const config = commandConfig();
const versions = versionsFor(config);
const start = config.world.anchorRealMs;
const domain = 'first-commit-r3';
type Store = Awaited<ReturnType<typeof openNodeStore>>;

async function fixture(t: test.TestContext) {
  const path = await mkdtemp(join(tmpdir(), 'be009-first-r3-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return { path, store: await openNodeStore(path) };
}

function application(store: Store, files: FilePort = store.files) {
  return createPersistentGameApplication({
    storageDomain: domain, versions, engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => start, monotonicNowMs: () => 0 },
    storage: { ...store, files },
  });
}

async function firstCandidateState(store: Store): Promise<GameState> {
  for (const name of slots) {
    const raw = await store.files.read(name);
    if (raw === null) continue;
    const envelope = JSON.parse(raw) as { payload: string; revision: string };
    if (envelope.revision === '1') return JSON.parse(envelope.payload) as GameState;
  }
  throw new Error('no revision 1 slot');
}

async function pending(mode: 'A' | 'B', t: test.TestContext) {
  const { path, store } = await fixture(t);
  let fail = true;
  const writes: [string, string][] = [];
  const files: FilePort = {
    ...store.files,
    async write(name, text) {
      if (mode === 'A' && fail && (slots as readonly string[]).includes(name)) {
        throw new Error('slot write refused before any candidate reaches disk');
      }
      await store.files.write(name, text);
      writes.push([name, (JSON.parse(text) as { revision?: string }).revision ?? '']);
    },
    async remove(name) {
      if (mode === 'B' && fail && name === transactionPath) throw new Error('clear refused after history write');
      return store.files.remove(name);
    },
  };
  const app = application(store, files);
  return { path, store, app, writes, enable: () => { fail = false; } };
}

test('D03-R3-01 (A): an unconfirmed same-instance first candidate still recovers at revision 1', async t => {
  const { store, app, writes, enable } = await pending('A', t);
  const init = await app.initialize();
  assert.equal(init.ok, false);
  if (!init.ok) assert.equal(init.error.code, 'SAVE_UNCERTAIN');
  enable();
  writes.length = 0;
  const recovered = await app.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'RECOVERED_VALID');
  if (recovered.outcome !== 'RECOVERED_VALID') return;
  assert.equal(recovered.save.revision, '1');
  assert.deepEqual(writes.filter(([name]) => (slots as readonly string[]).includes(name)).map(([, rev]) => rev), ['1']);
  const disk = await new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID }).load();
  assert.equal(disk.kind, 'VALID');
  assert.equal(disk.kind === 'VALID' ? disk.revision : null, '1');
});

test('D03-R3-02 (B): a confirmed first candidate recovers at revision 2 even with the original memory candidate', async t => {
  const { path, store, app, writes, enable } = await pending('B', t);
  const init = await app.initialize();
  assert.equal(init.ok, false);
  if (!init.ok) assert.equal(init.error.code, 'SAVE_UNCERTAIN');
  const original = await firstCandidateState(store);
  const history = JSON.parse((await store.files.read(historyPath))!) as { body: { revision: string } };
  assert.equal(history.body.revision, '1');
  enable();
  writes.length = 0;
  const recovered = await app.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'RECOVERED_VALID');
  if (recovered.outcome !== 'RECOVERED_VALID') return;
  assert.equal(recovered.save.revision, '2');
  assert.deepEqual(recovered.save.state, original, 'business state including assets, RNG and command watermarks');
  assert.deepEqual(writes.filter(([name]) => (slots as readonly string[]).includes(name)).map(([, rev]) => rev), ['2']);
  const finalHistory = JSON.parse((await store.files.read(historyPath))!) as { body: { revision: string } };
  assert.equal(finalHistory.body.revision, '2');
  const onDisk = await new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID }).load();
  assert.equal(onDisk.kind === 'VALID' ? onDisk.revision : onDisk.kind, '2');
  assert.deepEqual(onDisk.kind === 'VALID' ? onDisk.state : null, original);
  void path;
});

test('D03-R3-03 (C): a refreshed application checkpoints the confirmed candidate at revision 2', async t => {
  const { store, app, enable } = await pending('B', t);
  const init = await app.initialize();
  assert.equal(init.ok, false);
  if (!init.ok) assert.equal(init.error.code, 'SAVE_UNCERTAIN');
  const original = await firstCandidateState(store);
  enable();
  const reopening = application(store);
  await reopening.initialize();
  const recovered = await reopening.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'RECOVERED_VALID');
  if (recovered.outcome !== 'RECOVERED_VALID') return;
  assert.equal(recovered.save.revision, '2');
  assert.deepEqual(recovered.save.state, original);
});

test('D03-R3-04: confirmed history with conflicting evidence freezes without a new revision 1', async t => {
  const { store, app, writes, enable } = await pending('B', t);
  const init = await app.initialize();
  assert.equal(init.ok, false);
  if (!init.ok) assert.equal(init.error.code, 'SAVE_UNCERTAIN');
  const history = JSON.parse((await store.files.read(historyPath))!) as { body: Record<string, unknown> };
  await writeMetadata(store.files, domain, historyPath, { ...history.body, candidate: '0'.repeat(64) });
  enable();
  writes.length = 0;
  const result = await app.recoverSave({ mode: 'STANDARD' });
  assert.equal(result.outcome, 'FAILED');
  assert.deepEqual(writes, [], 'a conflicting confirmed history must never fall back to a first-candidate write');
  const disk = await new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID }).load();
  assert.notEqual(disk.kind, 'VALID');
});

test('D03-R3-05: confirmed history with a missing target slot also refuses the memory fallback', async t => {
  const { store, app, writes, enable } = await pending('B', t);
  const init = await app.initialize();
  assert.equal(init.ok, false);
  if (!init.ok) assert.equal(init.error.code, 'SAVE_UNCERTAIN');
  await store.files.remove(slots[0]);
  enable();
  writes.length = 0;
  const result = await app.recoverSave({ mode: 'STANDARD' });
  assert.equal(result.outcome, 'FAILED');
  assert.deepEqual(writes, []);
});
