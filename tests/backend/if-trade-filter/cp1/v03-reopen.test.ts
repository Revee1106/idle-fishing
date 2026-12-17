/**
 * V03 · mixed business versions in one domain reject the WHOLE domain (no
 * fallback to a surviving legal slot), unknown versions and anomalies block by
 * classification, tombstones never auto-revive, V2 never enters the V1 D04
 * compatibility rewrite, and the frozen V1 behaviour stays intact.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameState } from '@idle-fishing/contracts';
import { canonicalStringify, sha256HexCanonical } from '../../../../packages/game-config/src/index.ts';
import { initializeState } from '../../../../packages/game-core/src/engine/index.ts';
import {
  createFilterBoundPersistentApplication, resetFilterSaveBindingRegistry,
} from '../../../../packages/game-application/src/filter-save-binding.ts';
import { ThreeSlotSaveRepository } from '../../../../packages/game-application/src/index.ts';
import { decodeSlot, slots } from '../../../../packages/game-application/src/save-format.ts';
import { validateSaveStateCompat } from '../../../../packages/game-application/src/save-validation.ts';
import { createProductionFishingEngine } from '../../../../packages/game-core/src/engine/index.ts';
import {
  V2_VERSION, clockAt, identityProvider, memoryLock, memoryStore, unwrap, v1Initial, v2Initial, v2Pack,
  versionsMixed, versionsV1, versionsV2,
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

function repoAt(
  store: ReturnType<typeof memoryStore>,
  versions = versionsMixed(),
  expected?: typeof V2_VERSION,
  domain = 'cp1-mixed',
) {
  return new ThreeSlotSaveRepository({
    domain, files: store.files, lock: memoryLock(), versions,
    newId: () => 'token', usage: 'AUTOMATED_TEST',
    ...(expected === undefined ? {} : { expectedVersion: expected }),
  });
}

test('V03-1: V1 domain meets unregistered V2 / unknown schema slots — no silent adoption', async () => {
  const store = memoryStore();
  const writer = repoAt(store, versionsV1('SIMULATOR'));
  assert.equal((await writer.beginEpoch('epoch.cp1')).ok, true);
  assert.equal((await writer.commit(v1Initial(), null)).kind, 'COMMITTED');

  // Authenticated V2 payload at a higher physical revision (V2 pack absent here).
  const v2Payload = v2Initial();
  store.data.set('save_slot_1.json', envelopeFor(v2Payload, '2'));
  const load = await repoAt(store, versionsV1('SIMULATOR')).load();
  assert.equal(load.kind, 'UNSUPPORTED', 'highest unsupported slot must block fallback (V1 behaviour preserved)');

  // Authenticated unknown schema (3) payload keeps blocking identically.
  const store3 = memoryStore();
  const writer3 = repoAt(store3, versionsV1('SIMULATOR'));
  assert.equal((await writer3.beginEpoch('epoch.cp1')).ok, true);
  assert.equal((await writer3.commit(v1Initial(), null)).kind, 'COMMITTED');
  const future = structuredClone(v1Initial());
  (future.version as { schemaVersion: number }).schemaVersion = 3;
  store3.data.set('save_slot_1.json', envelopeFor(future, '2'));
  assert.equal((await repoAt(store3, versionsV1('SIMULATOR')).load()).kind, 'UNSUPPORTED');
});

test('V03-2: V2 domain meets V1 slots — unsupported at higher AND lower revision rejects the domain', async () => {
  // V1 at revision 1 (real commit), V2 at revision 2 (authenticated injection):
  // the unsupported slot sits LOWER than the legal one.
  const lower = memoryStore();
  const mixedWriter = repoAt(lower);
  assert.equal((await mixedWriter.beginEpoch('epoch.cp1')).ok, true);
  assert.equal((await mixedWriter.commit(v1Initial(), null)).kind, 'COMMITTED');
  lower.data.set('save_slot_1.json', envelopeFor(v2Initial(), '2'));
  const lowerLoad = await repoAt(lower, versionsMixed(), { ...V2_VERSION }).load();
  assert.equal(lowerLoad.kind, 'UNSUPPORTED', 'a lower V1 slot must reject the whole V2 domain');

  // V2 at revision 1 (real commit), V1 at revision 2 (authenticated injection):
  // the unsupported slot sits HIGHER than the legal one.
  const higher = memoryStore();
  const writer2 = repoAt(higher, versionsV2(), { ...V2_VERSION });
  assert.equal((await writer2.beginEpoch('epoch.cp1')).ok, true);
  assert.equal((await writer2.commit(v2Initial(), null)).kind, 'COMMITTED');
  higher.data.set('save_slot_1.json', envelopeFor(v1Initial(), '2'));
  const higherLoad = await repoAt(higher, versionsMixed(), { ...V2_VERSION }).load();
  assert.equal(higherLoad.kind, 'UNSUPPORTED', 'a higher V1 slot must reject the whole V2 domain');

  // Same content with the original pack missing: the V1 slot decodes UNSUPPORTED
  // and still rejects the domain.
  const absent = memoryStore(lower.data);
  const absentLoad = await repoAt(absent, versionsV2(), { ...V2_VERSION }).load();
  assert.equal(absentLoad.kind, 'UNSUPPORTED', 'a slot of a missing pack must reject the domain');
});

test('V03-3: unknown future schema mixed with a legal V2 slot rejects at any revision', async () => {
  const store = memoryStore();
  const writer = repoAt(store, versionsV2(), { ...V2_VERSION });
  assert.equal((await writer.beginEpoch('epoch.cp1')).ok, true);
  assert.equal((await writer.commit(v2Initial(), null)).kind, 'COMMITTED');
  assert.equal((await writer.commit(v2Initial(), '1')).kind, 'COMMITTED');
  const unknown = structuredClone(v2Initial());
  (unknown.version as { schemaVersion: number }).schemaVersion = 4;
  store.data.set('save_slot_0.json', envelopeFor(unknown, '1'));
  const load = await repoAt(store, versionsV2(), { ...V2_VERSION }).load();
  assert.equal(load.kind, 'UNSUPPORTED', 'an unknown-version slot below the valid one must not be bypassed');
});

test('V03-4: tombstone, generation conflict and history anomalies classify without clearing', async () => {
  const store = memoryStore();
  const versions = versionsV2();
  const writer = repoAt(store, versions, { ...V2_VERSION });
  assert.equal((await writer.beginEpoch('epoch.cp1')).ok, true);
  assert.equal((await writer.commit(v2Initial(), null)).kind, 'COMMITTED');
  const observed = unwrap(await writer.observe());
  const cleared = await writer.clear({ domain: 'cp1-mixed', ...observed });
  assert.equal(cleared.ok, true);
  assert.equal((await repoAt(store, versions, { ...V2_VERSION }).load()).kind, 'DELETED');
  // A retired epoch can never be re-authorized; a fresh epoch recreates explicitly.
  assert.equal((await repoAt(store, versions, { ...V2_VERSION }).beginEpoch('epoch.cp1')).ok, false);
  const fresh = repoAt(store, versions, { ...V2_VERSION });
  assert.equal((await fresh.beginEpoch('epoch.next')).ok, true);
  assert.equal((await fresh.commit(v2Initial('epoch.next'), null)).kind, 'COMMITTED');
  assert.equal((await repoAt(store, versions, { ...V2_VERSION }).load()).kind, 'VALID');

  // Conflicting generation evidence is CORRUPT, never silently replaced.
  const conflicted = memoryStore(new Map(store.data));
  conflicted.data.set('save_generation.json', '{"body":{"generation":"9","epoch":null,"retired":[]},"sha256":"f".repeat(64)}');
  const corrupt = await repoAt(conflicted, versions, { ...V2_VERSION }).load();
  assert.equal(corrupt.kind, 'CORRUPT');

  // History anomaly freezes with the history classification.
  const historyBroken = memoryStore(new Map(store.data));
  const historyRaw = historyBroken.data.get('save_history_meta.json')!;
  historyBroken.data.set('save_history_meta.json', historyRaw.replace(/"revision":"1"/, '"revision":"2"'));
  const frozen = await repoAt(historyBroken, versions, { ...V2_VERSION }).load();
  assert.equal(frozen.kind === 'FROZEN' || frozen.kind === 'CORRUPT', true);
});

test('V03-5: V2 never enters the V1 D04 compatibility rewrite', async () => {
  const state = v2Initial();
  // A strict-valid V2 slot loads through the normal path…
  const validDecoded = decodeSlot(1, envelopeFor(state, '1'), versionsV2(), 'AUTOMATED_TEST');
  assert.equal(validDecoded.kind, 'VALID');
  // …while the V1-only D04 boundary refuses every V2 candidate outright —
  // no ledger rewrite, no migration fallback, available only for V1.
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
  const writer = repoAt(store, versions);
  assert.deepEqual(await writer.load(), { kind: 'EMPTY' });
  assert.equal((await writer.beginEpoch('epoch.v1')).ok, true);
  const state = v1Initial('epoch.v1');
  assert.equal((await writer.commit(state, null)).kind, 'COMMITTED');
  const loaded = await repoAt(store, versions).load();
  assert.equal(loaded.kind, 'VALID');
  if (loaded.kind === 'VALID') {
    assert.equal((loaded.state as GameState).fishing.catchFilter, undefined, 'V1 stays without filter state');
    assert.deepEqual(loaded.state, state);
  }
  assert.equal((await writer.commit({ ...state, stateRevision: '1' }, '1')).kind, 'COMMITTED');
  assert.equal((await repoAt(store, versions).load()).revision, '2');
});

test('V03-7: bound V2 entry refuses to boot on a mixed domain and reads V1 as unsupported', async () => {
  // Real V1 save physically present in the bound V2 root must reject the open of business state.
  const store = memoryStore();
  const v1writer = repoAt(store, versionsMixed(), undefined, 'cp1-bound-mixed');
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
  const writer = repoAt(store, versions);
  assert.equal((await writer.beginEpoch('epoch.v1')).ok, true);
  const state = initializeState(versionsV1('SIMULATOR').current(), {
    playerId: 'player.cp1', saveEpoch: 'epoch.v1', rootSeed: 89,
    at: versionsV1('SIMULATOR').current().world.anchorRealMs,
  });
  assert.equal((await writer.commit(state, null)).kind, 'COMMITTED');
  const { createPersistentGameApplication } = await import('../../../../packages/game-application/src/index.ts');
  const app = createPersistentGameApplication({
    versions: versionsV1('SIMULATOR'),
    engine: createProductionFishingEngine(),
    storage: { files: store.files, lock: memoryLock() },
    storageDomain: 'cp1-mixed',
    usage: 'SIMULATOR',
    clock: clockAt(state.cursorMs),
    identity: identityProvider,
  });
  unwrap(await app.initialize());
  const read = app.read.catchFilter();
  assert.equal(read.ok, false);
  if (!read.ok) assert.equal(read.error.code, 'UNSUPPORTED_FEATURE');
});
