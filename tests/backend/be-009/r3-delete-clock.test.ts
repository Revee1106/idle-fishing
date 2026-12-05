import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { Id } from '@idle-fishing/contracts';
import { createProductionFishingEngine } from '../../../packages/game-core/src/engine/index.ts';
import {
  ThreeSlotSaveRepository, createPersistentGameApplication,
} from '../../../packages/game-application/src/index.ts';
import { generationPath, historyPath, slots, transactionPath } from '../../../packages/game-application/src/save-format.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const config = commandConfig();
const versions = versionsFor(config);
const start = config.world.anchorRealMs;
const domain = 'delete-clock-r3';
const evidencePaths = [...slots, generationPath, historyPath, transactionPath];

async function bytes(dir: string): Promise<[string, string][]> {
  const names = (await readdir(dir)).sort();
  return Promise.all(names.map(async name =>
    [name, createHash('sha256').update(await readFile(join(dir, name))).digest('hex')] as [string, string]));
}

async function fixture(t: test.TestContext) {
  const path = await mkdtemp(join(tmpdir(), 'be009-delete-r3-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return { path, store: await openNodeStore(path) };
}

function application(store: Awaited<ReturnType<typeof openNodeStore>>, clock: {
  wallNowMs(): number; monotonicNowMs(): number;
}, cfg = config) {
  return createPersistentGameApplication({
    storageDomain: domain, versions: versionsFor(cfg), engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock, storage: store,
  });
}

test('DELETE-R3-01: an observable rollback between the confirmation sample and the locked sample is refused', async t => {
  const { path, store } = await fixture(t);
  let samples: number[] = [];
  const observed: number[] = [];
  const app = application(store, {
    wallNowMs: () => {
      const value = samples.shift() ?? start;
      if (value !== start) observed.push(value);
      return value;
    },
    monotonicNowMs: () => 0,
  });
  unwrap(await app.initialize());
  const token = unwrap(await app.requestDelete());
  const before = await bytes(path);
  samples = [token.expiresAt, start + 1];
  const outcome = await app.confirmDelete(token.token);
  assert.deepEqual(observed, [token.expiresAt, start + 1]);
  assert.equal(outcome.ok, false);
  assert.equal(outcome.ok === false ? outcome.error.code : null, 'CONFIRM_REQUIRED');
  assert.deepEqual(await bytes(path), before);
  assert.equal((await new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID }).load()).kind, 'VALID');
});

test('DELETE-R3-02: the locked sample cannot fall below the application accepted high-water', async t => {
  const { path, store } = await fixture(t);
  let mono = 0;
  let wall = start;
  let samples: number[] | null = null;
  const cfg = commandConfig(raw => { raw.persistence.autoSaveIntervalMs = 60_000; });
  const app = application(store, {
    wallNowMs: () => samples?.shift() ?? wall,
    monotonicNowMs: () => mono,
  }, cfg);
  unwrap(await app.initialize());
  const token = unwrap(await app.requestDelete());
  const before = await bytes(path);
  mono = 1000;
  wall = start + mono;
  unwrap(await app.tick());
  assert.deepEqual(await bytes(path), before, 'clock accepted but the autosave interval has not elapsed');
  samples = [start + 999];
  const first = await app.confirmDelete(token.token);
  assert.equal(first.ok === false ? first.error.code : null, 'CONFIRM_REQUIRED');
  assert.deepEqual(await bytes(path), before);
  samples = null;
  const challenge = unwrap(await app.requestDelete());
  mono = 2000;
  wall = start + mono;
  unwrap(await app.tick());
  assert.deepEqual(await bytes(path), before);
  samples = [start + 2000, start + 1001];
  const result = await app.confirmDelete(challenge.token);
  assert.equal(result.ok === false ? result.error.code : null, 'CONFIRM_REQUIRED');
  assert.deepEqual(await bytes(path), before);
  assert.equal((await new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID }).load()).kind, 'VALID');
});

test('DELETE-R3-03: repository authorization reconstructs the confirmation floor, boundary and monotonic guard', async t => {
  const { path, store } = await fixture(t);
  const app = application(store, { wallNowMs: () => start, monotonicNowMs: () => 0 });
  unwrap(await app.initialize());
  const repo = new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID });
  const binding = unwrap(await repo.observe());
  const before = await bytes(path);
  const token = randomUUID();
  const rejectFloor = await repo.clearAuthorized(
    { ...binding, domain }, { token, issuedAt: start, expiresAt: start + 60_000, trustedFloorMs: start + 10, now: () => start + 9 });
  assert.equal(rejectFloor.ok, false);
  assert.equal(rejectFloor.ok === false ? rejectFloor.error.code : null, 'CONFIRM_REQUIRED');
  const rejectMonotonic = await repo.clearAuthorized(
    { ...binding, domain }, {
      token, issuedAt: start, expiresAt: start + 60_000, trustedFloorMs: start,
      monotonicAtConfirm: 100, monotonicNow: () => 99, now: () => start + 1,
    });
  assert.equal(rejectMonotonic.ok, false);
  const rejectClock = await repo.clearAuthorized(
    { ...binding, domain }, { token, issuedAt: start, expiresAt: start + 60_000, trustedFloorMs: start, now: () => Number.NaN });
  assert.equal(rejectClock.ok, false);
  assert.deepEqual(await bytes(path), before);
  const exact = await repo.clearAuthorized(
    { ...binding, domain }, {
      token, issuedAt: start, expiresAt: start + 5, trustedFloorMs: start + 5,
      monotonicAtConfirm: 100, monotonicNow: () => 100, now: () => start + 5,
    });
  assert.equal(exact.ok, true);
  assert.equal((await new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID }).load()).kind, 'DELETED');
});
