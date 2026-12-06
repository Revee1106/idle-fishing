import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import type { ControlledCorruptMarkerRecoveryConfirmation, GameState, RecoverSaveRequest } from '@idle-fishing/contracts';
import { createProductionFishingEngine, initializeState } from '../../../packages/game-core/src/engine/index.ts';
import {
  ThreeSlotSaveRepository, createPersistentGameApplication, type GameApplication,
} from '../../../packages/game-application/src/index.ts';
import {
  generationPath, historyPath, makeEnvelope, slots, transactionPath,
} from '../../../packages/game-application/src/save-format.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const config = commandConfig();
const versions = versionsFor(config);
const start = config.world.anchorRealMs;
const domain = 'recovery-diagnostics';
const owner = { isDestroyed: () => false };
type Store = Awaited<ReturnType<typeof openNodeStore>>;
const evidence = [...slots, generationPath, historyPath, transactionPath];

async function bytes(dir: string): Promise<[string, string][]> {
  const names = (await readdir(dir)).sort();
  return Promise.all(names.map(async name => [name, createHash('sha256').update(await readFile(join(dir, name))).digest('hex')] as [string, string]));
}

async function fixture(t: TestContext) {
  const path = await mkdtemp(join(tmpdir(), 'be009-recovery-diag-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const store = await openNodeStore(path);
  return { path, store };
}

function app(store: Store, wall: () => number): GameApplication {
  return createPersistentGameApplication({
    storageDomain: domain, versions, engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: wall, monotonicNowMs: () => 0 },
    storage: store,
  });
}

function repo(store: Store, wall: () => number = () => start) {
  return new ThreeSlotSaveRepository({
    ...store, domain, versions, newId: randomUUID, recoveryWall: wall,
  });
}

async function seeded(t: TestContext, wall: () => number) {
  const { path, store } = await fixture(t);
  const initial = initializeState(config, { playerId: 'player', saveEpoch: 'diag.epoch', at: start, rootSeed: 42 });
  const writer = repo(store, wall);
  unwrap(await writer.beginEpoch(initial.saveEpoch));
  assert.equal((await writer.commit(initial, null)).kind, 'COMMITTED');
  return { path, store };
}

const confirm = (confirmation: ControlledCorruptMarkerRecoveryConfirmation): RecoverSaveRequest =>
  ({ mode: 'CONFIRM_CORRUPT_MARKER', confirmation });

test('DIAG-T01: A→B drift keeps the authoritative floor/backup and never writes with the stale token', async t => {
  const { path, store } = await seeded(t, () => start);
  await store.files.write(transactionPath, 'marker-A');
  const current = app(store, () => start);
  await current.initialize();
  const first = current.read.persistence();
  assert.equal(first.status, 'FROZEN');
  if (first.status !== 'FROZEN') return;
  assert.equal(first.confirmedFloor, '1');
  assert.equal(first.backupRevision, '1');
  const previewA = first.corruptMarkerPreview;
  assert.ok(previewA?.canConfirmRecovery);
  await store.files.write(transactionPath, 'marker-B');
  const beforeB = await bytes(path);
  const result = await current.recoverSave(confirm(previewA.confirmation));
  assert.equal(result.outcome, 'FAILED');
  if (result.outcome === 'FAILED') {
    assert.equal(result.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');
    assert.ok(result.corruptMarkerPreview?.canConfirmRecovery);
    assert.notEqual(result.corruptMarkerPreview.confirmation.token, previewA.confirmation.token);
  }
  const view = current.read.persistence();
  assert.equal(view.status, 'FROZEN');
  if (view.status === 'FROZEN') {
    assert.equal(view.confirmedFloor, '1', 'the same scan still verifies revision 1');
    assert.equal(view.backupRevision, '1');
    if (result.outcome === 'FAILED') assert.deepEqual(view.corruptMarkerPreview, result.corruptMarkerPreview);
  }
  assert.deepEqual(await bytes(path), beforeB);
  const disk = await repo(store).load();
  assert.equal(disk.kind, 'FROZEN');
  if (disk.kind === 'FROZEN') assert.equal(disk.confirmedFloor, '1');
});

test('DIAG-T02: after a same-domain rev2 recovery the app shows the current floor and then completes on the new preview', async t => {
  const { store } = await seeded(t, () => start);
  await store.files.write(transactionPath, 'marker-A');
  const current = app(store, () => start);
  await current.initialize();
  const first = current.read.persistence();
  assert.equal(first.status, 'FROZEN');
  if (first.status !== 'FROZEN') return;
  const previewA = first.corruptMarkerPreview;
  assert.ok(previewA?.canConfirmRecovery);
  if (!previewA || !previewA.canConfirmRecovery) return;
  const writer = repo(store);
  const observed = await writer.load();
  assert.equal(observed.kind, 'FROZEN');
  if (observed.kind !== 'FROZEN') return;
  const observedPreview = observed.corruptMarkerPreview;
  assert.ok(observedPreview?.canConfirmRecovery);
  if (!observedPreview || !observedPreview.canConfirmRecovery) return;
  const completed = await writer.recover({ owner, ...confirm(observedPreview.confirmation) });
  assert.equal(completed.outcome, 'RECOVERED_VALID');
  if (completed.outcome === 'RECOVERED_VALID') assert.equal(completed.save.revision, '2');
  await store.files.write(transactionPath, 'marker-B');
  const result = await current.recoverSave(confirm(previewA.confirmation));
  assert.equal(result.outcome, 'FAILED');
  if (result.outcome === 'FAILED') assert.equal(result.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');
  const view = current.read.persistence();
  assert.equal(view.status, 'FROZEN');
  if (view.status === 'FROZEN') {
    assert.equal(view.confirmedFloor, '2');
    assert.equal(view.backupRevision, '2');
    assert.equal(view.corruptMarkerPreview?.verifiedRevision, '2');
  }
  const refreshed = result.outcome === 'FAILED' ? result.corruptMarkerPreview : undefined;
  assert.ok(refreshed?.canConfirmRecovery);
  if (!refreshed || !refreshed.canConfirmRecovery) return;
  assert.equal((await current.recoverSave(confirm(refreshed.confirmation))).outcome, 'RECOVERED_VALID');
  const final = await repo(store).load();
  assert.equal(final.kind, 'VALID');
  if (final.kind === 'VALID') assert.equal(final.revision, '3');
});

test('DIAG-T03: an unrelated generation cannot decide the recovery clock error', async t => {
  const { path, store } = await seeded(t, () => start);
  const original = await repo(store).load();
  assert.equal(original.kind, 'VALID');
  if (original.kind !== 'VALID') return;
  const unrelated = structuredClone(original.state) as GameState;
  unrelated.saveEpoch = 'other-generation';
  unrelated.clock.highWaterMs = start + 10_000;
  await store.files.write(slots[1], JSON.stringify(makeEnvelope(unrelated, '2')));
  assert.equal((await repo(store).load()).kind, 'CORRUPT');
  const before = await bytes(path);
  const instance = app(store, () => start);
  await instance.initialize();
  const outcome = await instance.recoverSave({ mode: 'STANDARD' });
  assert.deepEqual(outcome, { outcome: 'FAILED', reason: 'CONCURRENT_RECOVERY_STATE_CHANGED' });
  assert.deepEqual(await bytes(path), before);
});

test('DIAG-T04: a stale cross-instance token is a concurrent change, not a missing save', async t => {
  const { path, store } = await seeded(t, () => start);
  await store.files.write(transactionPath, 'damaged');
  const source = app(store, () => start);
  const other = app(store, () => start);
  await source.initialize();
  await other.initialize();
  const sourceView = source.read.persistence();
  const otherView = other.read.persistence();
  assert.equal(sourceView.status, 'FROZEN');
  assert.equal(otherView.status, 'FROZEN');
  if (sourceView.status !== 'FROZEN' || otherView.status !== 'FROZEN') return;
  const foreign = sourceView.corruptMarkerPreview?.confirmation;
  const local = otherView.corruptMarkerPreview?.confirmation;
  assert.ok(foreign);
  assert.ok(local);
  assert.notEqual(foreign.token, local.token);
  const before = await bytes(path);
  const actual = await other.recoverSave(confirm(foreign));
  assert.deepEqual(actual, { outcome: 'FAILED', reason: 'CONCURRENT_RECOVERY_STATE_CHANGED' });
  const after = other.read.persistence();
  assert.equal(after.status, 'FROZEN');
  if (after.status === 'FROZEN') assert.equal(after.corruptMarkerPreview?.confirmation?.token, local.token);
  assert.deepEqual(await bytes(path), before);
});

test('DIAG-T05: without any recoverable preview the confirmation reports NO_VALID_SAVE', async t => {
  const { store } = await seeded(t, () => start);
  await store.files.write(generationPath, 'bad-generation');
  await store.files.write(historyPath, 'bad-history');
  await store.files.write(transactionPath, 'bad-transaction');
  for (const slot of slots) await store.files.write(slot, 'bad-slot');
  const damaged = app(store, () => start);
  await damaged.initialize();
  const view = damaged.read.persistence();
  assert.equal(view.status, 'FROZEN');
  if (view.status === 'FROZEN') assert.equal(view.reason, 'SAVE_CORRUPT');
  assert.equal(view.status === 'FROZEN' && view.corruptMarkerPreview === undefined, true);
  const result = await damaged.recoverSave(confirm({
    token: 'forged',
    binding: {
      domain, identity: { generation: '1', epoch: 'unknown' },
      expectedCorruptMarkerSha256: '0'.repeat(64), expectedValidRevision: '1', expectedSlotsSnapshotSha256: '0'.repeat(64),
    },
  }));
  assert.deepEqual(result, { outcome: 'FAILED', reason: 'CORRUPT_MARKER_NO_VALID_SAVE' });
  const after = damaged.read.persistence();
  assert.equal(after.status, 'FROZEN');
  if (after.status === 'FROZEN') {
    assert.equal(after.reason, 'SAVE_CORRUPT');
    assert.equal(after.confirmedFloor, null);
    assert.equal(after.backupRevision, undefined);
  }
});
