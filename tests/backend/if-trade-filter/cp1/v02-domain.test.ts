/**
 * V02 · location/domain/lock binding proven before file access, two disposable
 * real three-slot domains, new/reopen/delete/explicit-recreate, and the legacy
 * domain byte-for-byte untouched with zero app-side access.
 */
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { FilePort } from '@idle-fishing/contracts';
import { createProductionFishingEngine } from '../../../../packages/game-core/src/engine/index.ts';
import { ThreeSlotSaveRepository, type GameApplication } from '../../../../packages/game-application/src/index.ts';
import {
  canonicalDomainLocation, createFilterBoundPersistentApplication, createFilterSaveBinding,
  resetFilterSaveBindingRegistry,
} from '../../../../packages/game-application/src/filter-save-binding.ts';
import {
  SIX_DOMAIN_FILES, V2_VERSION, clockAt, countingFiles, disposeDirectory, identityProvider, openDirectoryStore,
  snapshotDirectory, unwrap, v1Initial, v2Pack, versionsV1, versionsV2,
} from './fixtures.ts';

const base = () => mkdtemp(join(process.env.IFTF_CP1_WORKDIR ?? tmpdir(), 'iftf-cp1-'));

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

test('V02-2: binding matrix — mismatches, aliases, overlaps, escapes and lock absence reject before file access', async () => {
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
  } finally {
    resetFilterSaveBindingRegistry();
    await disposeDirectory(dir);
  }
});

test('V02-3: two disposable domains — first-empty create, reopen, delete and explicit recreate on real files', async () => {
  const dir = await base();
  const domains = [join(dir, 'd1'), join(dir, 'd2')];
  resetFilterSaveBindingRegistry();
  const pack = v2Pack('AUTOMATED_TEST');
  try {
    const opened: Array<{
      store: Awaited<ReturnType<typeof openDirectoryStore>>;
      app: GameApplication;
      counts: ReturnType<typeof countingFiles>;
    }> = [];
    for (const [index, location] of domains.entries()) {
      const store = await openDirectoryStore(location);
      assert.deepEqual(await store.files.list(''), [], 'first use is a genuinely empty directory');
      const counts = countingFiles(store.files);
      const created = createFilterBoundPersistentApplication({
        versions: versionsV2(),
        engine: createProductionFishingEngine(),
        storageDomain: `cp1-dom-${index}`,
        usage: 'AUTOMATED_TEST',
        clock: clockAt(pack.config.world.anchorRealMs),
        identity: identityProvider,
        adapter: { physicalRoot: store.directory, files: counts.files, domain: `cp1-dom-${index}`, lock: store.lock },
        controlled: { newRoot: store.directory },
        expectedVersion: { ...V2_VERSION },
      });
      assert.equal(created.ok, true);
      if (!created.ok) continue;
      const { app, binding } = created.data;
      assert.equal(binding.physicalRoot, store.directory.toLowerCase());
      const initialized = unwrap(await app.initialize());
      assert.equal(initialized.state, 'RUNNING');
      const first = app.read.catchFilter();
      assert.equal(first.ok, true, 'V2 read after real creation');
      const files = (await store.files.list('')).sort();
      assert.equal(files.every(name => SIX_DOMAIN_FILES.includes(name)), true, 'only whitelisted file names');
      assert.deepEqual(files, ['save_generation.json', 'save_history_meta.json', 'save_slot_0.json'],
        'a first confirmed commit leaves generation, history and the first slot (the tx marker is cleared)');
      const nonFile = counts.calls.filter(call => !SIX_DOMAIN_FILES.includes(call.path));
      assert.deepEqual(nonFile, [], 'the app touches only the six domain files');
      opened.push({ store, app, counts });
    }

    // Reopen the first domain with a fresh application instance.
    const [first] = opened;
    const reopen = createFilterBoundPersistentApplication({
      versions: versionsV2(),
      engine: createProductionFishingEngine(),
      storageDomain: 'cp1-dom-0',
      usage: 'AUTOMATED_TEST',
      clock: clockAt(pack.config.world.anchorRealMs),
      identity: identityProvider,
      adapter: { physicalRoot: first.store.directory, files: first.store.files, domain: 'cp1-dom-0', lock: first.store.lock },
      controlled: { newRoot: first.store.directory },
      expectedVersion: { ...V2_VERSION },
    });
    assert.equal(reopen.ok, true, 'same root and domain re-open idempotently');
    if (reopen.ok) {
      unwrap(await reopen.data.app.initialize());
      assert.deepEqual(reopen.data.app.read.persistence(), first.app.read.persistence());
    }

    // Delete, then explicit recreate — the tombstone never revives on its own.
    const challenge = unwrap(await first.app.requestDelete());
    unwrap(await first.app.confirmDelete(challenge.token));
    const tombstoneFiles = (await first.store.files.list('')).sort();
    assert.deepEqual(tombstoneFiles, ['save_generation.json'], 'delete leaves only the generation tombstone');
    const afterDelete = createFilterBoundPersistentApplication({
      versions: versionsV2(),
      engine: createProductionFishingEngine(),
      storageDomain: 'cp1-dom-0',
      usage: 'AUTOMATED_TEST',
      clock: clockAt(pack.config.world.anchorRealMs),
      identity: identityProvider,
      adapter: { physicalRoot: first.store.directory, files: first.store.files, domain: 'cp1-dom-0', lock: first.store.lock },
      controlled: { newRoot: first.store.directory },
      expectedVersion: { ...V2_VERSION },
    });
    assert.equal(afterDelete.ok, true);
    if (afterDelete.ok) {
      const initialized = unwrap(await afterDelete.data.app.initialize());
      assert.equal(initialized.state, 'DELETED', 'a tombstoned domain must load as DELETED, not auto-revive');
      const recreated = unwrap(await afterDelete.data.app.startNewGame());
      assert.equal(recreated.state, 'RUNNING');
      const files = (await first.store.files.list('')).sort();
      assert.equal(files.every(name => SIX_DOMAIN_FILES.includes(name)), true, 'only whitelisted file names after recreate');
      assert.deepEqual(files, ['save_generation.json', 'save_history_meta.json', 'save_slot_0.json'],
        'explicit recreate rebuilds the real domain files');
    }
  } finally {
    resetFilterSaveBindingRegistry();
    for (const location of domains) await disposeDirectory(location);
    await disposeDirectory(dir);
  }
});

test('V02-4: legacy domain is byte-identical afterwards and the app never reaches it', async () => {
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
    const before = await snapshotDirectory(v1store.directory);
    assert.equal(Object.keys(before.files).length > 0, true);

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
    if (created.ok) {
      unwrap(await created.data.app.initialize());
      assert.equal(created.data.app.read.catchFilter().ok, true);
    }

    // Verifier-side independent snapshot: legacy domain unchanged in bytes and listing.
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
