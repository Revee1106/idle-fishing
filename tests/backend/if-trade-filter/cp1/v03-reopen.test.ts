/**
 * V03 · every unretired trusted unsupported slot blocks the WHOLE domain —
 * V1-in-V2, V2-in-V1, unknown versions at higher AND lower revisions, missing
 * packs and valid-signature identity conflicts. Pending transactions, trusted
 * confirmation and post-write verification paths never write first; a PURE
 * pending transaction keeps its original recovery classification; tombstones
 * never auto-revive; V2 never enters the V1 D04 rewrite; the frozen V1
 * behaviour stays intact.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { FilePort, GameState } from '@idle-fishing/contracts';
import { canonicalStringify, sha256HexCanonical } from '../../../../packages/game-config/src/index.ts';
import { initializeState } from '../../../../packages/game-core/src/engine/index.ts';
import { createProductionFishingEngine } from '../../../../packages/game-core/src/engine/index.ts';
import {
  createFilterBoundPersistentApplication, createFilterSaveBinding, resetFilterSaveBindingRegistry,
} from '../../../../packages/game-application/src/filter-save-binding.ts';
import { ThreeSlotSaveRepository } from '../../../../packages/game-application/src/index.ts';
import { decodeSlot, transactionPath, writeMetadata } from '../../../../packages/game-application/src/save-format.ts';
import { validateSaveStateCompat } from '../../../../packages/game-application/src/save-validation.ts';
import {
  V2_VERSION, clockAt, identityProvider, makeBoundRepo, memoryLock, memoryStore, unboundRepo, unwrap,
  v1Initial, v2Initial, v2Pack, versionsMixed, versionsV1, versionsV2,
} from './fixtures.ts';

function envelopeFor(state: GameState, revision: string): string {
  const magic = 'IDLE_FISHING';
  const format = 1;
  const epoch = state.saveEpoch;
  const payload = canonicalStringify(state);
  return canonicalStringify({
    magic, format, revision, epoch, payload,
    sha256: sha256HexCanonical([magic, format, revision, epoch, payload]),
  });
}

function pendingMarker(): object {
  return {
    generation: '1', epoch: 'epoch.cp1', expectedRevision: '1', targetRevision: '2',
    slot: 2, candidate: 'e'.repeat(64), requiresWriteVerification: true,
  };
}

test('V03-1: V1 domain meets unregistered V2 and unknown-schema slots — no silent adoption at any revision', async () => {
  const store = memoryStore();
  const writer = unboundRepo(store, { domain: 'cp1-legacy', versions: versionsV1('SIMULATOR') });
  assert.equal((await writer.beginEpoch('epoch.cp1')).ok, true);
  assert.equal((await writer.commit(v1Initial(), null)).kind, 'COMMITTED');

  // Authenticated V2 payload at a higher physical revision (V2 pack absent here).
  store.data.set('save_slot_1.json', envelopeFor(v2Initial(), '2'));
  const higher = await unboundRepo(store, { domain: 'cp1-legacy', versions: versionsV1('SIMULATOR') }).load();
  assert.equal(higher.kind, 'UNSUPPORTED', 'a higher V2 slot must block the V1 domain');

  // Unknown schema at a HIGHER revision.
  const storeHigh = memoryStore();
  const writerHigh = unboundRepo(storeHigh, { domain: 'cp1-legacy', versions: versionsV1('SIMULATOR') });
  assert.equal((await writerHigh.beginEpoch('epoch.cp1')).ok, true);
  assert.equal((await writerHigh.commit(v1Initial(), null)).kind, 'COMMITTED');
  const future = structuredClone(v1Initial());
  (future.version as { schemaVersion: number }).schemaVersion = 3;
  storeHigh.data.set('save_slot_1.json', envelopeFor(future, '2'));
  assert.equal((await unboundRepo(storeHigh, { domain: 'cp1-legacy', versions: versionsV1('SIMULATOR') }).load()).kind,
    'UNSUPPORTED', 'a higher unknown-version slot must block');

  // Unknown schema at a LOWER revision than a legal slot.
  const storeLow = memoryStore();
  const writerLow = unboundRepo(storeLow, { domain: 'cp1-legacy', versions: versionsV1('SIMULATOR') });
  assert.equal((await writerLow.beginEpoch('epoch.cp1')).ok, true);
  assert.equal((await writerLow.commit(v1Initial(), null)).kind, 'COMMITTED');
  assert.equal((await writerLow.commit({ ...v1Initial(), stateRevision: '1' }, '1')).kind, 'COMMITTED');
  const futureLow = structuredClone(v1Initial());
  (futureLow.version as { schemaVersion: number }).schemaVersion = 3;
  storeLow.data.set('save_slot_0.json', envelopeFor(futureLow, '1'));
  assert.equal((await unboundRepo(storeLow, { domain: 'cp1-legacy', versions: versionsV1('SIMULATOR') }).load()).kind,
    'UNSUPPORTED', 'a lower unknown-version slot must block instead of falling back');
});

test('V03-2: V2 domain meets V1 slots — unsupported at higher AND lower revision rejects the domain', async () => {
  // V1 at revision 1 (real commit), V2 at revision 2: the V1 slot sits LOWER.
  const lower = memoryStore();
  const mixedWriter = unboundRepo(lower, { domain: 'cp1-mixed', versions: versionsMixed(), usage: 'AUTOMATED_TEST' });
  assert.equal((await mixedWriter.beginEpoch('epoch.cp1')).ok, true);
  assert.equal((await mixedWriter.commit(v1Initial(), null)).kind, 'COMMITTED');
  lower.data.set('save_slot_1.json', envelopeFor(v2Initial(), '2'));
  const lowerLoad = await makeBoundRepo(lower, { domain: 'cp1-mixed', versions: versionsMixed() }).load();
  assert.equal(lowerLoad.kind, 'UNSUPPORTED', 'a lower V1 slot must reject the whole V2 domain');

  // V2 at revision 1 (real bound commit), V1 at revision 2: the V1 slot sits HIGHER.
  const higher = memoryStore();
  const writer2 = makeBoundRepo(higher, { domain: 'cp1-mixed', versions: versionsMixed() });
  assert.equal((await writer2.beginEpoch('epoch.cp1')).ok, true);
  assert.equal((await writer2.commit(v2Initial(), null)).kind, 'COMMITTED');
  higher.data.set('save_slot_1.json', envelopeFor(v1Initial(), '2'));
  const higherLoad = await makeBoundRepo(higher, { domain: 'cp1-mixed', versions: versionsMixed() }).load();
  assert.equal(higherLoad.kind, 'UNSUPPORTED', 'a higher V1 slot must reject the whole V2 domain');

  // The original pack missing: the V1 slot decodes UNSUPPORTED and still blocks.
  const absent = memoryStore(lower.data);
  const absentLoad = await makeBoundRepo(absent, { domain: 'cp1-mixed', versions: versionsV2() }).load();
  assert.equal(absentLoad.kind, 'UNSUPPORTED', 'a slot of a missing pack must reject the domain');

  // A V2 slot in a legacy (unbound) domain blocks even when the V2 pack is
  // registered and the slot sits at a LOWER revision than the legal V1 slot.
  const legacyMixed = memoryStore();
  const legacyWriter = unboundRepo(legacyMixed, { domain: 'cp1-legacy-mixed', versions: versionsMixed(), usage: 'AUTOMATED_TEST' });
  assert.equal((await legacyWriter.beginEpoch('epoch.cp1')).ok, true);
  assert.equal((await legacyWriter.commit(v1Initial(), null)).kind, 'COMMITTED');
  assert.equal((await legacyWriter.commit({ ...v1Initial(), stateRevision: '1' }, '1')).kind, 'COMMITTED');
  legacyMixed.data.set('save_slot_0.json', envelopeFor(v2Initial(), '1'));
  const legacyLoad = await unboundRepo(legacyMixed, { domain: 'cp1-legacy-mixed', versions: versionsMixed(), usage: 'AUTOMATED_TEST' }).load();
  assert.equal(legacyLoad.kind, 'UNSUPPORTED', 'a V2-bearing slot must block a legacy domain without a bound entry');
});

test('V03-3: unknown future schema mixed with a legal V2 slot rejects at any revision', async () => {
  const store = memoryStore();
  const writer = makeBoundRepo(store, { domain: 'cp1-future' });
  assert.equal((await writer.beginEpoch('epoch.cp1')).ok, true);
  assert.equal((await writer.commit(v2Initial(), null)).kind, 'COMMITTED');
  assert.equal((await writer.commit(v2Initial(), '1')).kind, 'COMMITTED');
  const unknown = structuredClone(v2Initial());
  (unknown.version as { schemaVersion: number }).schemaVersion = 4;
  store.data.set('save_slot_0.json', envelopeFor(unknown, '1'));
  const load = await makeBoundRepo(store, { domain: 'cp1-future' }).load();
  assert.equal(load.kind, 'UNSUPPORTED', 'an unknown-version slot below the valid one must not be bypassed');
});

test('V03-4: pending transactions, valid-signature conflicts and tombstones classify without writes', async () => {
  // Pure pending transaction: the original recovery classification is kept.
  const pstore = memoryStore();
  const pwriter = makeBoundRepo(pstore, { domain: 'cp1-pending' });
  assert.equal((await pwriter.beginEpoch('epoch.cp1')).ok, true);
  assert.equal((await pwriter.commit(v2Initial(), null)).kind, 'COMMITTED');
  await writeMetadata(pstore.files, 'cp1-pending', transactionPath, pendingMarker());
  const pending = await makeBoundRepo(pstore, { domain: 'cp1-pending' }).load();
  assert.equal(pending.kind, 'FROZEN', 'a pure pending transaction stays on the original recovery path');
  if (pending.kind === 'FROZEN') assert.equal(pending.reason, 'PENDING_RECOVERY_REQUIRED');

  // Pending transaction + a mixed-version slot: the whole domain blocks first,
  // and the recovery entry never writes.
  const mstore = memoryStore();
  const mwriter = makeBoundRepo(mstore, { domain: 'cp1-pending-mixed' });
  assert.equal((await mwriter.beginEpoch('epoch.cp1')).ok, true);
  assert.equal((await mwriter.commit(v2Initial(), null)).kind, 'COMMITTED');
  mstore.data.set('save_slot_1.json', envelopeFor(v1Initial(), '2'));
  await writeMetadata(mstore.files, 'cp1-pending-mixed', transactionPath, pendingMarker());
  const mixedRepo = makeBoundRepo(mstore, { domain: 'cp1-pending-mixed' });
  const mixed = await mixedRepo.load();
  assert.equal(mixed.kind, 'UNSUPPORTED', 'a pending transaction must not mask the version block');
  const recovery = await mixedRepo.recover({ owner: { isDestroyed: () => false }, mode: 'STANDARD' });
  assert.equal(recovery.outcome, 'FAILED', 'recovery never writes in an unsupported domain');

  // Valid-signature identity conflict: two authenticated slots at revision 1
  // with different payloads (never an illegal JSON substitute).
  const cstore = memoryStore();
  const cwriter = makeBoundRepo(cstore, { domain: 'cp1-conflict' });
  assert.equal((await cwriter.beginEpoch('epoch.cp1')).ok, true);
  const state = v2Initial();
  assert.equal((await cwriter.commit(state, null)).kind, 'COMMITTED');
  const twin = structuredClone(state);
  twin.playerId = 'player.twin';
  cstore.data.set('save_slot_1.json', envelopeFor(twin, '1'));
  const conflicted = await makeBoundRepo(cstore, { domain: 'cp1-conflict' }).load();
  assert.equal(conflicted.kind, 'CORRUPT', 'a valid-signature identity conflict is untrusted evidence');

  // Tombstone: retired epochs never re-authorize; a fresh epoch recreates explicitly.
  const tstore = memoryStore();
  const tdomain = 'cp1-tomb';
  const twriter = makeBoundRepo(tstore, { domain: tdomain });
  assert.equal((await twriter.beginEpoch('epoch.cp1')).ok, true);
  assert.equal((await twriter.commit(v2Initial(), null)).kind, 'COMMITTED');
  const observed = unwrap(await twriter.observe());
  assert.equal((await twriter.clear({ domain: tdomain, ...observed })).ok, true);
  assert.equal((await makeBoundRepo(tstore, { domain: tdomain }).load()).kind, 'DELETED');
  assert.equal((await makeBoundRepo(tstore, { domain: tdomain }).beginEpoch('epoch.cp1')).ok, false);
  const fresh = makeBoundRepo(tstore, { domain: tdomain });
  assert.equal((await fresh.beginEpoch('epoch.next')).ok, true);
  assert.equal((await fresh.commit(v2Initial('epoch.next'), null)).kind, 'COMMITTED');
  assert.equal((await makeBoundRepo(tstore, { domain: tdomain }).load()).kind, 'VALID');

  // History anomaly still freezes with the history classification.
  const hstore = memoryStore(new Map(pstore.data));
  hstore.data.delete(transactionPath);
  const historyRaw = hstore.data.get('save_history_meta.json')!;
  hstore.data.set('save_history_meta.json', historyRaw.replace(/"revision":"1"/, '"revision":"2"'));
  const historyLoad = await makeBoundRepo(hstore, { domain: 'cp1-pending' }).load();
  assert.equal(historyLoad.kind === 'FROZEN' || historyLoad.kind === 'CORRUPT', true);
});

test('V03-9: post-write verification never bypasses the mixed-version block', async () => {
  const store = memoryStore();
  let failSlotWrite = true;
  const failingFiles: FilePort = {
    read: store.files.read,
    write: async (path, text) => {
      if (failSlotWrite && path === 'save_slot_0.json') {
        failSlotWrite = false;
        throw new Error('injected slot write failure');
      }
      return store.files.write(path, text);
    },
    remove: store.files.remove,
    list: store.files.list,
  };
  const lock = memoryLock();
  const root = 'E:\\synthetic-host\\cp1-verify';
  resetFilterSaveBindingRegistry();
  const bound = createFilterSaveBinding(
    { physicalRoot: root, files: failingFiles, domain: 'cp1-verify', lock },
    { newRoot: root }, { ...V2_VERSION }, 'AUTOMATED_TEST',
  );
  assert.equal(bound.ok, true);
  if (!bound.ok) throw new Error(JSON.stringify(bound.error));
  const repo = new ThreeSlotSaveRepository({
    domain: 'cp1-verify', files: failingFiles, lock, versions: versionsV2(),
    newId: () => 'token', usage: 'AUTOMATED_TEST', binding: bound.data.credential,
  });
  assert.equal((await repo.beginEpoch('epoch.cp1')).ok, true);
  const commit = await repo.commit(v2Initial(), null);
  assert.equal(commit.kind, 'UNCERTAIN', 'the injected slot write failure leaves the write unverified');
  // An unretired unsupported slot appears while the instance is still in its
  // post-write-verification mode; the whole domain must block first.
  store.data.set('save_slot_1.json', envelopeFor(v1Initial(), '2'));
  const load = await repo.load();
  assert.equal(load.kind, 'UNSUPPORTED', 'mixed slots block before the write-verification path');
  resetFilterSaveBindingRegistry();
});

test('V03-5: V2 never enters the V1 D04 compatibility rewrite', async () => {
  const state = v2Initial();
  const validDecoded = decodeSlot(1, envelopeFor(state, '1'), versionsV2(), 'AUTOMATED_TEST');
  assert.equal(validDecoded.kind, 'VALID');
  const compat = validateSaveStateCompat(state, versionsV2(), 'AUTOMATED_TEST');
  assert.equal(compat.ok, false, 'the D04 compatibility path is closed for V2');
  const broken = structuredClone(state);
  broken.clock.lastWallMs = broken.clock.highWaterMs + 1;
  const brokenCompat = validateSaveStateCompat(broken, versionsV2(), 'AUTOMATED_TEST');
  assert.equal(brokenCompat.ok, false, 'an invalid V2 candidate is never admitted through D04');
  const decoded = decodeSlot(1, envelopeFor(broken, '1'), versionsV2(), 'AUTOMATED_TEST');
  assert.equal(decoded.kind, 'CORRUPT', 'an authenticated but invalid V2 slot is CORRUPT, never compat-VALID');
});

test('V03-6: V1 freeze regression — real V1 domain create/reopen still healthy', async () => {
  const store = memoryStore();
  const versions = versionsV1('SIMULATOR');
  const writer = unboundRepo(store, { domain: 'cp1-legacy', versions, usage: 'SIMULATOR' });
  assert.deepEqual(await writer.load(), { kind: 'EMPTY' });
  assert.equal((await writer.beginEpoch('epoch.v1')).ok, true);
  const state = v1Initial('epoch.v1');
  assert.equal((await writer.commit(state, null)).kind, 'COMMITTED');
  const loaded = await unboundRepo(store, { domain: 'cp1-legacy', versions, usage: 'SIMULATOR' }).load();
  assert.equal(loaded.kind, 'VALID');
  if (loaded.kind === 'VALID') {
    assert.equal((loaded.state as GameState).fishing.catchFilter, undefined, 'V1 stays without filter state');
    assert.deepEqual(loaded.state, state);
  }
  assert.equal((await writer.commit({ ...state, stateRevision: '1' }, '1')).kind, 'COMMITTED');
  assert.equal((await unboundRepo(store, { domain: 'cp1-legacy', versions, usage: 'SIMULATOR' }).load()).revision, '2');
});

test('V03-7: bound V2 entry refuses to boot on a mixed domain and reads nothing as running', async () => {
  const store = memoryStore();
  const v1writer = unboundRepo(store, { domain: 'cp1-bound-mixed', versions: versionsMixed(), usage: 'AUTOMATED_TEST' });
  assert.equal((await v1writer.beginEpoch('epoch.cp1')).ok, true);
  assert.equal((await v1writer.commit(v1Initial(), null)).kind, 'COMMITTED');
  store.data.set('save_slot_1.json', envelopeFor(v2Initial(), '2'));
  resetFilterSaveBindingRegistry();
  const pack = v2Pack('AUTOMATED_TEST');
  const created = createFilterBoundPersistentApplication({
    versions: versionsMixed(),
    engine: createProductionFishingEngine(),
    storageDomain: 'cp1-bound-mixed',
    usage: 'AUTOMATED_TEST',
    clock: clockAt(pack.config.world.anchorRealMs),
    identity: identityProvider,
    adapter: { physicalRoot: 'E:\\synthetic-host\\bound-v2', files: store.files, domain: 'cp1-bound-mixed', lock: memoryLock() },
    controlled: { newRoot: 'E:\\synthetic-host\\bound-v2' },
    expectedVersion: { ...V2_VERSION },
  });
  assert.equal(created.ok, true);
  if (created.ok) {
    const initialized = unwrap(await created.data.app.initialize());
    assert.equal(initialized.state, 'ERROR', 'a mixed-version domain must not enter RUNNING');
    assert.equal(created.data.app.read.persistence().status, 'FROZEN');
    const read = created.data.app.read.catchFilter();
    assert.equal(read.ok, false, 'no filter view without an adopted V2 state');
    if (!read.ok) assert.equal(read.error.code, 'NOT_RUNNING');
  }
  resetFilterSaveBindingRegistry();
});

test('V03-8: V1 save read through the real read API answers UNSUPPORTED_FEATURE', async () => {
  const store = memoryStore();
  const versions = versionsV1('SIMULATOR');
  const writer = unboundRepo(store, { domain: 'cp1-legacy', versions, usage: 'SIMULATOR' });
  assert.equal((await writer.beginEpoch('epoch.v1')).ok, true);
  const state = initializeState(versions.current(), {
    playerId: 'player.cp1', saveEpoch: 'epoch.v1', rootSeed: 89,
    at: versions.current().world.anchorRealMs,
  });
  assert.equal((await writer.commit(state, null)).kind, 'COMMITTED');
  const { createPersistentGameApplication } = await import('../../../../packages/game-application/src/index.ts');
  const app = createPersistentGameApplication({
    versions: versionsV1('SIMULATOR'),
    engine: createProductionFishingEngine(),
    storage: { files: store.files, lock: memoryLock() },
    storageDomain: 'cp1-legacy',
    usage: 'SIMULATOR',
    clock: clockAt(state.cursorMs),
    identity: identityProvider,
  });
  unwrap(await app.initialize());
  const read = app.read.catchFilter();
  assert.equal(read.ok, false);
  if (!read.ok) assert.equal(read.error.code, 'UNSUPPORTED_FEATURE');
});
