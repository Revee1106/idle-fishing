import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createProductionFishingEngine } from '../../../packages/game-core/src/engine/index.ts';
import { createGameApplication, createPersistentGameApplication, ThreeSlotSaveRepository } from '../../../packages/game-application/src/index.ts';
import type { RepositoryRecoverOptions } from '@idle-fishing/contracts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';
import { historyPath, slots, transactionPath } from '../../../packages/game-application/src/save-format.ts';

const config = commandConfig();
const start = config.world.anchorRealMs;

async function setup(path: string, wall: () => number, mono = () => 0, engine = createProductionFishingEngine()) {
  const storage = await openNodeStore(path);
  return createPersistentGameApplication({
    versions: versionsFor(config), engine, storage, storageDomain: 'app-tests',
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: wall, monotonicNowMs: mono },
  });
}

test('LIFE-T02: file reopen synthesizes a single offline session and initializes with the committed report', async t => {
  const path = await mkdtemp(join(tmpdir(), 'idle-fishing-be009-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  let wall = start;
  const first = await setup(path, () => wall);
  unwrap(await first.initialize());
  const { revision, nextSeq } = first.read.commandMetadata();
  unwrap(await first.dispatch({ seq: nextSeq, expectedRevision: revision, command: { type: 'START_FISHING' } }));
  wall += 10000;
  const second = await setup(path, () => wall);
  const resumed = unwrap(await second.initialize());
  assert.equal(resumed.state, 'RUNNING');
  assert.equal(resumed.reportIds.length, 1);
  const report = unwrap(second.read.reports({ limit: 10 })).items[0];
  assert.equal(report.id, resumed.reportIds[0]);
  assert.equal(report.acc.fishingMs, 10000);
  assert.deepEqual(unwrap(await second.initialize()).reportIds, []);
  const third = await setup(path, () => wall);
  assert.deepEqual(unwrap(await third.initialize()).reportIds, []);
  assert.deepEqual(unwrap(third.read.reports({ limit: 10 })).items, [report]);
});

test('CLOCK-T03: startup rejects a backward wall even one millisecond within online tolerance', async t => {
  const path = await mkdtemp(join(tmpdir(), 'idle-fishing-be009-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const first = await setup(path, () => start);
  unwrap(await first.initialize());
  let wall = start - 1;
  const second = await setup(path, () => wall);
  const init = await second.initialize();
  assert.equal(init.ok, false);
  if (!init.ok) assert.equal(init.error.code, 'CLOCK_ERROR');
  assert.equal(second.read.commandMetadata().runState, 'ERROR');
  wall = start;
  unwrap(await second.onShow());
  assert.equal(second.read.commandMetadata().runState, 'RUNNING');
});

test('SAVE-T05/T12: replay after reopen uses the saved receipt and an old instance cannot replay across deletion', async t => {
  const path = await mkdtemp(join(tmpdir(), 'idle-fishing-be009-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const first = await setup(path, () => start);
  unwrap(await first.initialize());
  const buy = { seq: '1', expectedRevision: '0',
    command: { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' } } as const;
  const paid = unwrap(await first.dispatch(buy));
  assert.equal(first.read.player().gold, '20');
  const reopened = await setup(path, () => start);
  unwrap(await reopened.initialize());
  assert.deepEqual(unwrap(await reopened.dispatch(buy)), paid);
  assert.equal(reopened.read.player().gold, '20');
  const { token } = unwrap(await reopened.requestDelete());
  unwrap(await reopened.confirmDelete(token));
  assert.deepEqual(unwrap(await reopened.initialize()), { state: 'DELETED', revision: '0', reportIds: [] });
  const opening = reopened.startNewGame();
  const oldQueued = reopened.dispatch(buy);
  const created = unwrap(await opening);
  assert.equal(created.physicalRevision, '1');
  assert.equal(created.identity.generation, '3');
  const queued = await oldQueued;
  assert.equal(queued.ok, false);
  if (!queued.ok) assert.equal(queued.error.detail, 'SAVE_EPOCH_CHANGED');
  assert.equal((await first.dispatch(buy)).ok, false);
  assert.equal((await reopened.confirmDelete(token)).ok, false);
  assert.equal(reopened.read.player().gold, '100');
});

test('LIFE-T01/T03: hide during a real settlement retains the original target across the next show', async t => {
  const path = await mkdtemp(join(tmpdir(), 'idle-fishing-be009-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  let wall = start;
  let hiddenDuringSettlement = false;
  const core = createProductionFishingEngine();
  const lifecycle = await setup(path, () => wall, () => 0, {
    ...core,
    advanceUntil(state, target, context) {
      if (context.mode === 'OFFLINE' && !hiddenDuringSettlement) {
        hiddenDuringSettlement = true;
        void lifecycle.onHide();
      }
      return core.advanceUntil(state, target, context);
    },
  });
  unwrap(await lifecycle.initialize());
  unwrap(await lifecycle.onHide());
  const duplicate = await lifecycle.onHide();
  assert.equal(duplicate.ok, false);
  if (!duplicate.ok) assert.equal(duplicate.error.code, 'NO_CHANGE');
  wall += 6000;
  unwrap(await lifecycle.onShow());
  assert.equal(lifecycle.read.commandMetadata().runState, 'BACKGROUND');
  assert.deepEqual(unwrap(lifecycle.read.reports({ limit: 10 })).items, []);
  wall += 9000;
  unwrap(await lifecycle.onShow());
  unwrap(await lifecycle.onShow());
  const reports = unwrap(lifecycle.read.reports({ limit: 10 })).items;
  assert.equal(reports.length, 1);
  assert.equal(reports[0].acc.pausedMs, 6000);
  assert.equal(reports[0].endedAt, start + 15000);
});

test('CLOCK-T01/T03: front tolerance is inclusive, backstep beyond it grants no extra time', async t => {
  const path = await mkdtemp(join(tmpdir(), 'idle-fishing-be009-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  let wall = start;
  let mono = 0;
  const app = await setup(path, () => wall, () => mono);
  unwrap(await app.initialize());
  const { revision, nextSeq } = app.read.commandMetadata();
  unwrap(await app.dispatch({ seq: nextSeq, expectedRevision: revision, command: { type: 'START_FISHING' } }));
  const tolerance = config.persistence.clockToleranceMs;
  wall = start - tolerance;
  mono = 1;
  unwrap(await app.tick());
  const accepted = app.read.fishing();
  const revisionAtAccepted = app.read.commandMetadata().revision;
  wall = start + 1 - tolerance - 1;
  mono = 2;
  const rejected = await app.tick();
  assert.equal(rejected.ok, false);
  if (!rejected.ok) assert.equal(rejected.error.code, 'CLOCK_ERROR');
  assert.deepEqual(app.read.fishing(), accepted);
  assert.equal(app.read.commandMetadata().revision, revisionAtAccepted);
  wall = start + 2;
  unwrap(await app.tick());
});

for (const fault of ['write', 'readback', 'history', 'clear'] as const) {
  test(`SAVE-T15: app startNewGame preserves its exact first candidate through ${fault} failure`, async t => {
    const path = await mkdtemp(join(tmpdir(), 'be009-start-new-'));
    t.after(() => rm(path, { recursive: true, force: true }));
    const storage = await openNodeStore(path);
    let failWrite = false;
    let started = false;
    const original = storage.files;
    const app = createPersistentGameApplication({
      storageDomain: 'app-tests', versions: versionsFor(config), engine: createProductionFishingEngine(),
      identity: { newId: randomUUID, seed32: () => 89 },
      clock: { wallNowMs: () => start, monotonicNowMs: () => 0 },
      storage: { ...storage, files: {
        ...original,
        async write(name, text) {
          if (failWrite && ((fault === 'write' && name === slots[0]) || (fault === 'history' && name === historyPath))) {
            throw new Error('injected first write failure');
          }
          await original.write(name, text);
          if (failWrite && name === slots[0]) started = true;
        },
        async read(name) {
          if (failWrite && started && fault === 'readback' && name === slots[0]) throw new Error('cannot verify first slot');
          return original.read(name);
        },
        async remove(name) {
          if (failWrite && started && fault === 'clear' && name === transactionPath) throw new Error('cannot clear first marker');
          await original.remove(name);
        },
      } },
    });
    unwrap(await app.initialize());
    unwrap(await app.confirmDelete(unwrap(await app.requestDelete()).token));
    failWrite = true;
    assert.equal((await app.startNewGame()).ok, false);
    failWrite = false;
    assert.equal((await app.startNewGame()).ok, false);
    if (fault !== 'clear') {
      const reopened = await setup(path, () => start);
      assert.equal(unwrap(await reopened.initialize()).state, 'ERROR');
      const failed = await reopened.recoverSave({ mode: 'STANDARD' });
      assert.equal(failed.outcome, 'FAILED');
      assert.equal(failed.reason, 'INITIAL_COMMIT_STATE_UNAVAILABLE');
    }
    // D03/BE009-R2-F01: when the first candidate was already confirmed by
    // trusted history and only the marker clear failed, recovery performs the
    // normal zero-reward checkpoint at revision 2. Partially written candidates
    // without trusted history remain the same-instance revision 1 path.
    const recovered = await app.recoverSave({ mode: 'STANDARD' });
    assert.equal(recovered.outcome, 'RECOVERED_VALID');
    assert.equal(recovered.save.revision, fault === 'clear' ? '2' : '1');
    assert.equal(app.read.commandMetadata().runState, 'RUNNING');
    assert.equal(app.read.player().gold, config.initial.gold);
  });
}

test('SAVE-T12: expired and cross-instance deletion challenges and changed revisions do not clear storage', async t => {
  const path = await mkdtemp(join(tmpdir(), 'be009-delete-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  let wall = start;
  const first = await setup(path, () => wall);
  const other = await setup(path, () => wall);
  unwrap(await first.initialize());
  unwrap(await other.initialize());
  const challenge = unwrap(await first.requestDelete());
  assert.equal((await other.confirmDelete(challenge.token)).ok, false);
  wall = challenge.expiresAt + 1;
  assert.equal((await first.confirmDelete(challenge.token)).ok, false);
  const second = unwrap(await first.requestDelete());
  unwrap(await other.dispatch({
    seq: '1', expectedRevision: '0', command: { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' },
  }));
  assert.equal((await first.confirmDelete(second.token)).ok, false);
  assert.equal(other.read.player().gold, '20');
});

test('SAVE-T13: ApplicationApi forwards the entire confirmation and binding to the physical repository', async t => {
  const path = await mkdtemp(join(tmpdir(), 'be009-confirm-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  const initial = await setup(path, () => start);
  unwrap(await initial.initialize());
  const storage = await openNodeStore(path);
  await storage.files.write(transactionPath, 'invalid');
  const versions = versionsFor(config);
  let sent: RepositoryRecoverOptions | undefined;
  class ObservedRepo extends ThreeSlotSaveRepository {
    override recover(options: RepositoryRecoverOptions) {
      sent = options;
      return super.recover(options);
    }
  }
  const repo = new ObservedRepo({ ...storage, domain: 'app-tests', versions, newId: randomUUID });
  const current = createGameApplication({
    storageDomain: 'app-tests', versions, save: repo, engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 }, clock: { wallNowMs: () => start, monotonicNowMs: () => 0 },
  });
  await current.initialize();
  const frozen = current.read.persistence();
  assert.equal(frozen.status, 'FROZEN');
  assert.ok(frozen.corruptMarkerPreview?.canConfirmRecovery);
  const { confirmation } = frozen.corruptMarkerPreview;
  const result = await current.recoverSave({ mode: 'CONFIRM_CORRUPT_MARKER', confirmation });
  assert.equal(result.outcome, 'RECOVERED_VALID');
  assert.deepEqual(sent?.confirmation, confirmation);
  assert.deepEqual(sent?.confirmation?.binding, confirmation.binding);
});

test('CLOCK-T03: strict recovery rejects even a one millisecond rollback before any storage write', async t => {
  const path = await mkdtemp(join(tmpdir(), 'be009-recovery-clock-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  const initial = await setup(path, () => start);
  unwrap(await initial.initialize());
  const store = await openNodeStore(path);
  await store.files.write(transactionPath, 'bad-marker');
  const paths = [...slots, historyPath, transactionPath];
  const before = await Promise.all(paths.map(file => store.files.read(file)));
  let wall = start - 1;
  const recovering = await setup(path, () => wall);
  await recovering.initialize();
  const view = recovering.read.persistence();
  assert.equal(view.status, 'FROZEN');
  assert.ok(view.corruptMarkerPreview?.canConfirmRecovery);
  const request = { mode: 'CONFIRM_CORRUPT_MARKER', confirmation: view.corruptMarkerPreview.confirmation } as const;
  assert.equal((await recovering.recoverSave(request)).outcome, 'FAILED');
  assert.deepEqual(await Promise.all(paths.map(file => store.files.read(file))), before);
  wall = start;
  const preview = await recovering.recoverSave({ mode: 'STANDARD' });
  assert.equal(preview.outcome, 'FAILED');
  assert.ok(preview.corruptMarkerPreview?.canConfirmRecovery);
  assert.equal((await recovering.recoverSave({ ...request, confirmation: preview.corruptMarkerPreview.confirmation })).outcome, 'RECOVERED_VALID');
});
