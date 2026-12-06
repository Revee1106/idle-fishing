import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import type { FilePort, GameState } from '@idle-fishing/contracts';
import { initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { ThreeSlotSaveRepository } from '../../../packages/game-application/src/index.ts';
import { generationPath, historyPath, slots, transactionPath } from '../../../packages/game-application/src/save-format.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const config = commandConfig();
const owner = { isDestroyed: () => false };
const domain = 'node-disk';

function candidate(): GameState {
  return initializeState(config, { playerId: 'player', saveEpoch: 'generation.one', at: config.world.anchorRealMs, rootSeed: 42 });
}

async function disk(t: TestContext) {
  const path = await mkdtemp(join(tmpdir(), 'idle-fishing-be009-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  const { files, lock } = await openNodeStore(path);
  const open = (port = files) => new ThreeSlotSaveRepository({
    domain, files: port, lock, versions: versionsFor(config), newId: randomUUID,
  });
  const seed = async (repo = open()) => {
    unwrap(await repo.beginEpoch(candidate().saveEpoch));
    assert.equal((await repo.commit(candidate(), null)).kind, 'COMMITTED');
    return repo;
  };
  return { files, lock, open, seed };
}

test('SAVE-T02/T09: unreadable then missing confirmed slot cannot revive lower slot across reopen', async t => {
  const { files, open, seed } = await disk(t);
  const repo = await seed();
  assert.equal((await repo.commit(candidate(), '1')).kind, 'COMMITTED');
  const broken = await open({ ...files, read: async path => {
    if (path === slots[1]) throw new Error('EACCES');
    return files.read(path);
  } }).load();
  assert.deepEqual(broken, {
    kind: 'FROZEN', reason: 'PARTIAL_IO_UNAVAILABLE', confirmedFloor: '2', backup: { epoch: candidate().saveEpoch, revision: '1' },
  });
  await files.remove(slots[1]);
  const lost = await open().load();
  assert.equal(lost.kind, 'FROZEN');
  assert.equal(lost.confirmedFloor, '2');
  assert.equal((await open().commit(candidate(), '1')).kind, 'FROZEN');
  await files.remove(historyPath);
  assert.equal((await open().load()).kind, 'FROZEN');
});

for (const failure of ['marker', 'truncated', 'written', 'readback', 'history', 'clear'] as const) {
  test(`SAVE-T04/T11: ${failure} deliberately interrupts a complete file commit`, async t => {
    const { files, open, seed } = await disk(t);
    await seed();
    let injection = true;
    let candidateStarted = false;
    const writer = open({
      ...files,
      write: async (path, raw) => {
        if (path === slots[1]) candidateStarted = true;
        if (injection && failure === 'marker' && path === transactionPath) {
          injection = false;
          throw new Error('marker before write');
        }
        if (injection && failure === 'truncated' && path === slots[1]) {
          await files.write(path, raw.slice(0, 30));
          throw new Error('partial slot replacement');
        }
        if (injection && failure === 'history' && path === historyPath) throw new Error('history rejected');
        await files.write(path, raw);
        if (injection && failure === 'written' && path === slots[1]) throw new Error('complete write, uncertain return');
      },
      read: async path => {
        if (injection && failure === 'readback' && candidateStarted && path === slots[1]) throw new Error('readback rejected');
        return files.read(path);
      },
      remove: async path => {
        if (injection && failure === 'clear' && path === transactionPath) throw new Error('clear rejected');
        await files.remove(path);
      },
    } satisfies FilePort);
    const next = { ...candidate(), stateRevision: '1' };
    assert.equal((await writer.commit(next, '1')).kind, failure === 'marker' ? 'FAILED' : 'UNCERTAIN');
    assert.equal((await open().load()).kind, 'FROZEN');
    assert.equal((await open().commit(next, '1')).kind, 'FROZEN');
    const recovered = await open().recover({ owner, mode: 'STANDARD' });
    assert.equal(recovered.outcome, 'RECOVERED_VALID');
    const fullSlot = !['marker', 'truncated'].includes(failure);
    assert.deepEqual(recovered.save.state, fullSlot ? next : candidate());
    assert.equal(recovered.save.revision, fullSlot ? '3' : '2');
    assert.equal(await files.read(transactionPath), null);
  });
}

test('SAVE-T10/T15: first-write recovery needs the exact same owner and initial candidate', async t => {
  const { files, open } = await disk(t);
  let failWrite = true;
  const writer = open({
    ...files, write: async (path, raw) => {
      if (failWrite && path === slots[0]) throw new Error('disk full');
      await files.write(path, raw);
    },
  });
  const state = candidate();
  unwrap(await writer.beginEpoch(state.saveEpoch));
  assert.equal((await writer.commit(state, null)).kind, 'UNCERTAIN');
  failWrite = false;
  const request = { owner, mode: 'STANDARD', initialCommitState: state } as const;
  const marker = await files.read(transactionPath);
  for (const result of [
    await open().recover(request),
    await writer.recover({ ...request, initialCommitState: { ...state, gold: '0' } }),
  ]) {
    assert.equal(result.outcome, 'FAILED');
    assert.equal(result.reason, 'INITIAL_COMMIT_STATE_UNAVAILABLE');
    assert.equal(await files.read(transactionPath), marker);
  }
  const recovered = await writer.recover(request);
  assert.equal(recovered.outcome, 'RECOVERED_VALID');
  assert.equal(recovered.save.revision, '1');
  assert.deepEqual(recovered.save.state, state);
});

test('SAVE-T07/T12: tombstone stays authoritative after cleanup failure and old writer is fenced', async t => {
  const { files, open, seed } = await disk(t);
  const original = await seed();
  const originalLoad = await original.load();
  const originalIdentity = original.identityFor(originalLoad);
  assert.equal(originalIdentity?.generation, '1');
  const remover = open({ ...files, remove: async () => { throw new Error('kill after tombstone'); } });
  const binding = { domain, ...unwrap(await remover.observe()) };
  unwrap(await remover.clear(binding));
  assert.notEqual(await files.read(slots[0]), null);
  assert.notEqual(await files.read(generationPath), null);
  assert.deepEqual(await open().load(), { kind: 'DELETED' });
  assert.equal((await remover.clear(binding)).ok, false);
  const replacement = open();
  unwrap(await replacement.beginEpoch('generation.two'));
  assert.equal((await replacement.commit({ ...candidate(), saveEpoch: 'generation.two' }, null)).kind, 'COMMITTED');
  const fresh = await open().load();
  assert.equal(fresh.kind, 'VALID');
  assert.equal(fresh.revision, '1');
  assert.equal((await original.commit(candidate(), '1')).kind, 'CONFLICT');
});

test('SAVE-T07/T12: damaged generation is frozen, and unconfirmed marker readback never deletes slots', async t => {
  const { files, open, seed } = await disk(t);
  await seed();
  await files.write(generationPath, 'bad-generation');
  assert.equal((await open().load()).kind, 'CORRUPT');
  let tombstoneWritten = false;
  const remover = open({
    ...files,
    async write(path, value) {
      await files.write(path, value);
      if (path === generationPath) tombstoneWritten = true;
    },
    async read(path) {
      if (path === generationPath && tombstoneWritten) throw new Error('tombstone cannot be read back');
      return files.read(path);
    },
  });
  const binding = { domain, ...unwrap(await remover.observe()) };
  const cleared = await remover.clear(binding);
  assert.equal(cleared.ok, false);
  assert.equal(cleared.error.code, 'SAVE_UNCERTAIN');
  assert.notEqual(await files.read(slots[0]), null);
  assert.deepEqual(await open().load(), { kind: 'DELETED' });
});

test('SAVE-T13/T14: confirmation rejects incorrect binding, cross-instance and snapshot drift', async t => {
  const { files, open, seed } = await disk(t);
  const repo = await seed();
  await files.write(transactionPath, 'bad-tx');
  const load = await repo.load();
  assert.equal(load.kind, 'FROZEN');
  const preview = load.corruptMarkerPreview;
  assert.equal(preview?.canConfirmRecovery, true);
  const confirmation = preview.confirmation;
  assert.deepEqual(confirmation.binding, {
    domain, identity: preview.identity, expectedCorruptMarkerSha256: preview.corruptMarkerSha256,
    expectedSlotsSnapshotSha256: preview.slotsSnapshotSha256, expectedValidRevision: '1',
  });
  const request = { owner, mode: 'CONFIRM_CORRUPT_MARKER', confirmation } as const;
  const mismatched = await repo.recover({ ...request, confirmation: { ...confirmation,
    binding: { ...confirmation.binding, expectedValidRevision: '2' } } });
  assert.equal(mismatched.outcome, 'FAILED');
  assert.equal((await open().recover(request)).outcome, 'FAILED');
  const original = await files.read(slots[0]);
  assert.ok(original);
  await files.write(slots[2], original);
  assert.equal((await repo.recover(request)).outcome, 'FAILED');
  assert.equal(await files.read(transactionPath), 'bad-tx');
  const rescanned = await repo.load();
  assert.equal(rescanned.kind, 'FROZEN');
  assert.ok(rescanned.corruptMarkerPreview?.canConfirmRecovery);
  assert.equal((await repo.recover({ ...request, confirmation: rescanned.corruptMarkerPreview.confirmation })).outcome, 'RECOVERED_VALID');
  assert.equal((await repo.recover(request)).outcome, 'FAILED');
  assert.equal(await files.read(transactionPath), null);
});

test('LIFE-T04: independent repositories contend for the same directory and missing lock freezes', async t => {
  const { files, open, seed } = await disk(t);
  const a = await seed();
  const both = await Promise.all([a.commit(candidate(), '1'), open().commit(candidate(), '1')]);
  assert.deepEqual(both.map(result => result.kind).sort(), ['COMMITTED', 'CONFLICT']);
  const unavailable = new ThreeSlotSaveRepository({ domain, files, versions: versionsFor(config), newId: randomUUID });
  assert.deepEqual(await unavailable.load(), { kind: 'FROZEN', reason: 'LOCK_UNAVAILABLE', confirmedFloor: null });
});

test('LIFE-T04: destroyed after scan cancels before write, destroyed during write keeps actual result', async t => {
  const { files, open, seed } = await disk(t);
  await seed();
  await files.write(transactionPath, 'bad-tx');
  let destroyed = false;
  let observed = false;
  const owner = { isDestroyed: () => destroyed };
  const writer = open({ ...files, read: async path => {
    if (observed) destroyed = true;
    return files.read(path);
  } });
  const load = await writer.load();
  assert.equal(load.kind, 'FROZEN');
  assert.ok(load.corruptMarkerPreview?.canConfirmRecovery);
  const options = { owner, mode: 'CONFIRM_CORRUPT_MARKER', confirmation: load.corruptMarkerPreview.confirmation } as const;
  observed = true;
  assert.deepEqual(await writer.recover(options), { outcome: 'CANCELLED_DESTROYED', mutationStarted: false });
  assert.equal(await files.read(transactionPath), 'bad-tx');
  destroyed = false;
  const finishing = open({ ...files, write: async (path, raw) => {
    destroyed = true;
    await files.write(path, raw);
  } });
  const again = await finishing.load();
  assert.equal(again.kind, 'FROZEN');
  assert.ok(again.corruptMarkerPreview?.canConfirmRecovery);
  const recovered = await finishing.recover({ ...options, confirmation: again.corruptMarkerPreview.confirmation });
  assert.equal(recovered.outcome, 'COMPLETED_AFTER_DESTROY');
  assert.equal(recovered.result.kind, 'VALID');
  assert.equal(await files.read(transactionPath), null);
});

test('LIFE-T04: destruction while waiting for the domain lock has no persistent effects', async t => {
  const { files, lock, seed } = await disk(t);
  const writer = await seed();
  await files.write(transactionPath, 'bad-tx');
  let release!: () => void;
  const claimed = new Promise<void>(resolve => { release = resolve; });
  const held = lock.run(domain, () => claimed);
  let destroyed = false;
  const waiting = writer.recover({ owner: { isDestroyed: () => destroyed }, mode: 'STANDARD' });
  destroyed = true;
  release();
  await held;
  assert.deepEqual(await waiting, { outcome: 'CANCELLED_DESTROYED', mutationStarted: false });
  assert.equal(await files.read(transactionPath), 'bad-tx');
});
