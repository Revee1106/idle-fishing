/**
 * V02 · location/domain/lock/activation binding proven before file access,
 * two disposable real three-slot domains EACH running the full create → reopen
 * → delete → explicit-recreate loop, rejection comparisons with zero business
 * file calls, and the legacy domain byte-identical with a zero-operation
 * counter on its own port (verifier reads go through the filesystem instead).
 */
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { FilePort } from '@idle-fishing/contracts';
import { createProductionFishingEngine } from '../../../../packages/game-core/src/engine/index.ts';
import { ThreeSlotSaveRepository } from '../../../../packages/game-application/src/index.ts';
import {
  canonicalDomainLocation, createFilterBoundPersistentApplication, createFilterSaveBinding,
  resetFilterSaveBindingRegistry,
} from '../../../../packages/game-application/src/filter-save-binding.ts';
import {
  SIX_DOMAIN_FILES, V2_VERSION, clockAt, countingFiles, disposeDirectory, identityProvider, memoryLock, memoryStore,
  openDirectoryStore, snapshotDirectory, unwrap, v1Initial, v2Pack, versionsV1, versionsV2, versionsV2RegisteredV1Active,
} from './fixtures.ts';

const base = () => mkdtemp(join(process.env.IFTF_CP1_WORKDIR ?? tmpdir(), 'iftf-cp1r1-'));

function throwingPort(): FilePort {
  const boom = () => { throw new Error('binding must reject before any file access'); };
  return { read: async () => boom(), write: async () => boom(), remove: async () => boom(), list: async () => boom() };
}

test('V02-1: canonical locations unify aliases and refuse unprovable forms', () => {
  assert.equal(canonicalDomainLocation('E:\\A\\b\\'), canonicalDomainLocation('e:/a/B'));
  assert.equal(canonicalDomainLocation('E:\\A\\.\\b'), canonicalDomainLocation('E:\\A\\b'));
  assert.equal(canonicalDomainLocation('E:\\A\\b\\..\\c'), null, 'parent escapes are unprovable');
  assert.equal(canonicalDomainLocation('relative\\dir'), null);
  assert.equal(canonicalDomainLocation('E:relative'), null, 'drive-relative paths are unprovable');
  assert.equal(canonicalDomainLocation('\\rooted-only'), null, 'drive-less rooted paths are unprovable');
  assert.equal(canonicalDomainLocation(''), null);
  assert.equal(canonicalDomainLocation(42), null);
  assert.notEqual(canonicalDomainLocation('E:\\A\\b'), canonicalDomainLocation('E:\\A\\bc'), 'segment boundary matters');
});

test('V02-2: binding matrix — mismatches, aliases, overlaps, escapes, lock, domain and activation reject before file access', async () => {
  const dir = await base();
  const a = join(dir, 'domain-a');
  const b = join(dir, 'domain-b');
  const storeA = await openDirectoryStore(a);
  const storeB = await openDirectoryStore(b);
  try {
    resetFilterSaveBindingRegistry();
    // Accept: alias spellings of the same controlled root.
    const alias = createFilterSaveBinding(
      { physicalRoot: storeA.directory, files: throwingPort(), domain: 'dom-a', lock: storeA.lock },
      { newRoot: storeA.directory.toUpperCase() + '\\' },
      { ...V2_VERSION }, 'AUTOMATED_TEST',
    );
    assert.equal(alias.ok, true);

    // Same domain, different location.
    const sameName = createFilterSaveBinding(
      { physicalRoot: storeB.directory, files: throwingPort(), domain: 'dom-a', lock: storeB.lock },
      { newRoot: storeB.directory }, { ...V2_VERSION }, 'AUTOMATED_TEST',
    );
    assert.equal(sameName.ok, false);
    if (!sameName.ok) assert.equal(sameName.error.detail, 'DOMAIN_SAME_NAME_DIFFERENT_LOCATION');

    // Same location, different domain.
    const samePlace = createFilterSaveBinding(
      { physicalRoot: storeA.directory, files: throwingPort(), domain: 'dom-x', lock: storeA.lock },
      { newRoot: storeA.directory }, { ...V2_VERSION }, 'AUTOMATED_TEST',
    );
    assert.equal(samePlace.ok, false);
    if (!samePlace.ok) assert.equal(samePlace.error.detail, 'DOMAIN_SAME_LOCATION_DIFFERENT_NAME');

    // Adapter serves a different root than the controlled configuration.
    const mismatch = createFilterSaveBinding(
      { physicalRoot: storeB.directory, files: throwingPort(), domain: 'dom-m', lock: storeB.lock },
      { newRoot: a }, { ...V2_VERSION }, 'AUTOMATED_TEST',
    );
    assert.equal(mismatch.ok, false);
    if (!mismatch.ok) assert.equal(mismatch.error.detail, 'DOMAIN_LOCATION_MISMATCH');

    // Same address under two names, parent/child coverage in both directions.
    for (const [newRoot, oldRoot] of [
      [a, a.toUpperCase()],
      [join(a, 'nested'), a],
      [a, join(a, 'nested')],
    ] as const) {
      resetFilterSaveBindingRegistry();
      const overlap = createFilterSaveBinding(
        { physicalRoot: newRoot, files: throwingPort(), domain: 'dom-o', lock: storeA.lock },
        { newRoot, oldRoot }, { ...V2_VERSION }, 'AUTOMATED_TEST',
      );
      assert.equal(overlap.ok, false, `overlap ${newRoot} vs ${oldRoot} must reject`);
      if (!overlap.ok) assert.equal(overlap.error.detail, 'DOMAIN_OVERLAP_WITH_LEGACY');
    }

    // Escape and unprovable declarations.
    resetFilterSaveBindingRegistry();
    const escapeRoot = a + '\\..\\elsewhere';
    const escape = createFilterSaveBinding(
      { physicalRoot: escapeRoot, files: throwingPort(), domain: 'dom-e', lock: storeA.lock },
      { newRoot: escapeRoot }, { ...V2_VERSION }, 'AUTOMATED_TEST',
    );
    assert.equal(escape.ok, false);
    if (!escape.ok) assert.equal(escape.error.detail, 'DOMAIN_LOCATION_UNPROVABLE');

    // Unavailable lock, wrong usage, wrong version.
    const noLock = createFilterSaveBinding(
      { physicalRoot: storeA.directory, files: throwingPort(), domain: 'dom-l', lock: undefined as never },
      { newRoot: a }, { ...V2_VERSION }, 'AUTOMATED_TEST',
    );
    assert.equal(noLock.ok, false);
    if (!noLock.ok) assert.equal(noLock.error.detail, 'LOCK_UNAVAILABLE');
    const wrongUsage = createFilterSaveBinding(
      { physicalRoot: storeA.directory, files: throwingPort(), domain: 'dom-u', lock: storeA.lock },
      { newRoot: a }, { ...V2_VERSION }, 'SIMULATOR',
    );
    assert.equal(wrongUsage.ok, false);
    if (!wrongUsage.ok) assert.equal(wrongUsage.error.code, 'CONFIG_INVALID');
    const v1Version = createFilterSaveBinding(
      { physicalRoot: storeA.directory, files: throwingPort(), domain: 'dom-v', lock: storeA.lock },
      { newRoot: a }, { schemaVersion: 1, configVersion: 'ifp1.config.0.1.0', engineVersion: 'engine.v0.3' }, 'AUTOMATED_TEST',
    );
    assert.equal(v1Version.ok, false);
    if (!v1Version.ok) assert.equal(v1Version.error.code, 'VERSION_UNSUPPORTED');

    // R2: the credential binds the real objects — a swapped file port, a
    // swapped lock or a switched usage label is refused at construction, and
    // only the exact proven objects construct.
    resetFilterSaveBindingRegistry();
    const lockOne = memoryLock();
    const lockTwo = memoryLock();
    const swapFilesOne = memoryStore();
    const swapFilesTwo = memoryStore();
    const swapRoot = 'E:\\synthetic-host\\dom-swap';
    const minted = createFilterSaveBinding(
      { physicalRoot: swapRoot, files: swapFilesOne.files, domain: 'dom-swap', lock: lockOne },
      { newRoot: swapRoot }, { ...V2_VERSION }, 'AUTOMATED_TEST',
    );
    assert.equal(minted.ok, true);
    if (!minted.ok) throw new Error(JSON.stringify(minted.error));
    const construct = (files: FilePort, lock: ReturnType<typeof memoryLock>, usage: 'AUTOMATED_TEST' | 'DEVELOPMENT') =>
      new ThreeSlotSaveRepository({
        domain: 'dom-swap', files, lock, versions: versionsV2(), newId: () => 'token', usage,
        binding: minted.data.credential,
      });
    assert.throws(() => construct(swapFilesTwo.files, lockOne, 'AUTOMATED_TEST'), /proven file port/,
      'a replaced file port must be refused');
    assert.throws(() => construct(swapFilesOne.files, lockTwo, 'AUTOMATED_TEST'), /proven domain lock/,
      'a replaced lock must be refused');
    assert.throws(() => construct(swapFilesOne.files, lockOne, 'DEVELOPMENT'), /proven usage/,
      'a switched usage label must be refused');
    assert.doesNotThrow(() => construct(swapFilesOne.files, lockOne, 'AUTOMATED_TEST'),
      'the exact proven objects construct');

    // The application domain must equal the adapter/repository domain.
    const appDomainMismatch = createFilterBoundPersistentApplication({
      versions: versionsV2(),
      engine: createProductionFishingEngine(),
      storageDomain: 'dom-other',
      usage: 'AUTOMATED_TEST',
      clock: clockAt(0),
      identity: identityProvider,
      adapter: { physicalRoot: storeA.directory, files: throwingPort(), domain: 'dom-a', lock: storeA.lock },
      controlled: { newRoot: storeA.directory },
      expectedVersion: { ...V2_VERSION },
    });
    assert.equal(appDomainMismatch.ok, false);
    if (!appDomainMismatch.ok) assert.equal(appDomainMismatch.error.detail, 'DOMAIN_APP_REPOSITORY_MISMATCH');

    // The activated version must equal the bound version.
    const wrongActive = createFilterBoundPersistentApplication({
      versions: versionsV2RegisteredV1Active(),
      engine: createProductionFishingEngine(),
      storageDomain: 'dom-a',
      usage: 'AUTOMATED_TEST',
      clock: clockAt(0),
      identity: identityProvider,
      adapter: { physicalRoot: storeA.directory, files: throwingPort(), domain: 'dom-a', lock: storeA.lock },
      controlled: { newRoot: storeA.directory },
      expectedVersion: { ...V2_VERSION },
    });
    assert.equal(wrongActive.ok, false);
    if (!wrongActive.ok) assert.equal(wrongActive.error.code, 'VERSION_UNSUPPORTED');
  } finally {
    resetFilterSaveBindingRegistry();
    await disposeDirectory(dir);
  }
});

test('V02-3: two disposable domains — each runs create, reopen, delete and explicit recreate on real files', async () => {
  const dir = await base();
  const domains = [join(dir, 'd1'), join(dir, 'd2')];
  resetFilterSaveBindingRegistry();
  const pack = v2Pack('AUTOMATED_TEST');
  const opened: Array<{
    store: Awaited<ReturnType<typeof openDirectoryStore>>;
    counts: ReturnType<typeof countingFiles>;
  }> = [];
  const openApp = (store: Awaited<ReturnType<typeof openDirectoryStore>>, domainName: string, files: FilePort) =>
    createFilterBoundPersistentApplication({
      versions: versionsV2(),
      engine: createProductionFishingEngine(),
      storageDomain: domainName,
      usage: 'AUTOMATED_TEST',
      clock: clockAt(pack.config.world.anchorRealMs),
      identity: identityProvider,
      adapter: { physicalRoot: store.directory, files, domain: domainName, lock: store.lock },
      controlled: { newRoot: store.directory },
      expectedVersion: { ...V2_VERSION },
    });
  try {
    for (const [index, location] of domains.entries()) {
      const store = await openDirectoryStore(location);
      assert.deepEqual(await store.files.list(''), [], 'first use is a genuinely empty directory');
      const counts = countingFiles(store.files);
      const domainName = `cp1-dom-${index}`;

      // 1) Create on the first empty directory.
      const created = openApp(store, domainName, counts.files);
      assert.equal(created.ok, true);
      if (!created.ok) throw new Error(JSON.stringify(created.error));
      const initialized = unwrap(await created.data.app.initialize());
      assert.equal(initialized.state, 'RUNNING');
      assert.equal(created.data.app.read.catchFilter().ok, true, 'V2 read after real creation');
      assert.equal(created.data.binding.domain, domainName);
      assert.equal(created.data.binding.physicalRoot, store.directory.toLowerCase());
      const creationFiles = (await store.files.list('')).sort();
      assert.equal(creationFiles.every(name => SIX_DOMAIN_FILES.includes(name)), true, 'only whitelisted file names');
      assert.deepEqual(creationFiles, ['save_generation.json', 'save_history_meta.json', 'save_slot_0.json'],
        'a first confirmed commit leaves generation, history and the first slot (the tx marker is cleared)');
      const nonFile = counts.calls.filter(call => !SIX_DOMAIN_FILES.includes(call.path));
      assert.deepEqual(nonFile, [], 'the app touches only the six domain files');

      // 2) Reopen with a fresh application instance.
      const reopened = openApp(store, domainName, store.files);
      assert.equal(reopened.ok, true, 'same root and domain re-open idempotently');
      if (!reopened.ok) throw new Error(JSON.stringify(reopened.error));
      unwrap(await reopened.data.app.initialize());
      assert.deepEqual(reopened.data.app.read.persistence(), created.data.app.read.persistence());
      assert.equal(reopened.data.app.read.catchFilter().ok, true, 'real read after reopen');

      // 3) Delete — only the tombstone remains; no auto-revival.
      const challenge = unwrap(await reopened.data.app.requestDelete());
      unwrap(await reopened.data.app.confirmDelete(challenge.token));
      assert.deepEqual((await store.files.list('')).sort(), ['save_generation.json'],
        'delete leaves only the generation tombstone');

      // 4) Explicit recreate with a fresh generation.
      const afterDelete = openApp(store, domainName, store.files);
      assert.equal(afterDelete.ok, true);
      if (!afterDelete.ok) throw new Error(JSON.stringify(afterDelete.error));
      const deletedState = unwrap(await afterDelete.data.app.initialize());
      assert.equal(deletedState.state, 'DELETED', 'a tombstoned domain must load as DELETED, not auto-revive');
      const recreated = unwrap(await afterDelete.data.app.startNewGame());
      assert.equal(recreated.state, 'RUNNING');
      const recreatedFiles = (await store.files.list('')).sort();
      assert.equal(recreatedFiles.every(name => SIX_DOMAIN_FILES.includes(name)), true,
        'only whitelisted file names after recreate');
      assert.deepEqual(recreatedFiles, ['save_generation.json', 'save_history_meta.json', 'save_slot_0.json'],
        'explicit recreate rebuilds the real domain files');
      opened.push({ store, counts });
    }
    assert.equal(opened.length, 2, 'both disposable domains completed the full loop');
  } finally {
    resetFilterSaveBindingRegistry();
    for (const location of domains) await disposeDirectory(location);
    await disposeDirectory(dir);
  }
});

test('V02-4: legacy domain keeps zero operations and identical bytes while the bound domain works', async () => {
  const dir = await base();
  const oldDir = join(dir, 'legacy-v1');
  const newDir = join(dir, 'v2');
  resetFilterSaveBindingRegistry();
  try {
    // Populate the legacy domain with a REAL V1 save through the real repository.
    const v1store = await openDirectoryStore(oldDir);
    const v1repo = new ThreeSlotSaveRepository({
      domain: 'legacy-v1', files: v1store.files, lock: v1store.lock,
      versions: versionsV1('SIMULATOR'), newId: () => 'legacy-token', usage: 'SIMULATOR',
    });
    assert.equal((await v1repo.beginEpoch('epoch.legacy')).ok, true);
    assert.equal((await v1repo.commit(v1Initial('epoch.legacy'), null)).kind, 'COMMITTED');
    const before = await snapshotDirectory(v1store.directory); // verifier-side fs read, counted separately
    assert.equal(Object.keys(before.files).length > 0, true);
    const legacyCalls = countingFiles(v1store.files);

    // V2 application bound to the new root, with the legacy root declared.
    const store = await openDirectoryStore(newDir);
    const counts = countingFiles(store.files);
    const pack = v2Pack('AUTOMATED_TEST');
    const created = createFilterBoundPersistentApplication({
      versions: versionsV2(),
      engine: createProductionFishingEngine(),
      storageDomain: 'cp1-v2',
      usage: 'AUTOMATED_TEST',
      clock: clockAt(pack.config.world.anchorRealMs),
      identity: identityProvider,
      adapter: { physicalRoot: store.directory, files: counts.files, domain: 'cp1-v2', lock: store.lock },
      controlled: { newRoot: store.directory, oldRoot: v1store.directory },
      expectedVersion: { ...V2_VERSION },
    });
    assert.equal(created.ok, true);
    if (!created.ok) throw new Error(JSON.stringify(created.error));
    unwrap(await created.data.app.initialize());
    assert.equal(created.data.app.read.catchFilter().ok, true);

    // Zero operations on the legacy port: no read, enumerate, write or delete.
    assert.deepEqual(legacyCalls.calls, [], 'not one legacy-domain file operation in any direction');
    // Independent snapshot: legacy domain unchanged in bytes and listing.
    const after = await snapshotDirectory(v1store.directory);
    assert.deepEqual(after.listing, before.listing, 'legacy listing unchanged');
    assert.deepEqual(after.files, before.files, 'legacy bytes unchanged');
    const foreign = counts.calls.filter(call => !SIX_DOMAIN_FILES.includes(call.path));
    assert.deepEqual(foreign, [], 'not one app call left the six V2 domain file names');
  } finally {
    resetFilterSaveBindingRegistry();
    await disposeDirectory(dir);
  }
});
