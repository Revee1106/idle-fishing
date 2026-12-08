import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createPersistentGameApplication, ThreeSlotSaveRepository, validateSaveState } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/index.ts';
import { historyPath, generationPath, slots, transactionPath, makeEnvelope } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/save-format.ts';
import { trimSaveHistory } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/save-retention.ts';
import { createProductionFishingEngine } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-core/src/engine/index.ts';
import { canonicalStringify } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-config/src/index.ts';
import { focusedEventConfig, nextTerminal, runSettlement, terminalState, unwrap, versionsFor } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-007/fixtures.ts';
import { commandConfig, expectCommand } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-008/fixtures.ts';
import { openNodeStore } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-009/node-store.ts';

async function fixture(t, prefix) {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  t.after(() => rm(dir, { force: true, recursive: true }));
  return { dir, store: await openNodeStore(dir) };
}
async function bytes(dir) {
  const names = (await readdir(dir)).sort();
  return Promise.all(names.map(async name => [name, createHash('sha256').update(await readFile(join(dir, name))).digest('hex')]));
}
const cfg = commandConfig();
const start = cfg.world.anchorRealMs;
function repo(store, config = cfg, wall) {
  return new ThreeSlotSaveRepository({ ...store, domain: 'review-domain', versions: versionsFor(config),
    newId: randomUUID, ...(wall ? { recoveryWall: wall } : {}) });
}
function app(store, wall) {
  return createPersistentGameApplication({
    storage: store, storageDomain: 'review-domain', versions: versionsFor(cfg), engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 }, clock: { wallNowMs: wall, monotonicNowMs: () => 0 },
  });
}
function confirm(confirmation) { return { mode: 'CONFIRM_CORRUPT_MARKER', confirmation }; }
const owner = { isDestroyed: () => false };

test('R-A06 real files: A -> B -> C, clock gate, authoritative floor and backup', async t => {
  const { dir, store } = await fixture(t, 'be009-review-preview-');
  let wall = start;
  unwrap(await app(store, () => wall).initialize());
  await store.files.write(transactionPath, 'broken-A');
  const current = app(store, () => wall);
  await current.initialize();
  const first = current.read.persistence();
  assert.equal(first.confirmedFloor, '1');
  assert.equal(first.backupRevision, '1');
  const a = first.corruptMarkerPreview.confirmation;
  const stranger = app(store, () => wall);
  await stranger.initialize();
  const beforeClock = await bytes(dir);
  assert.equal((await stranger.recoverSave(confirm(a))).outcome, 'FAILED');
  const modified = structuredClone(a);
  modified.binding.expectedValidRevision = '2';
  assert.equal((await current.recoverSave(confirm(modified))).outcome, 'FAILED');
  wall--;
  assert.deepEqual(await current.recoverSave(confirm(a)), { outcome: 'FAILED', reason: 'CLOCK_ERROR' });
  assert.deepEqual(await bytes(dir), beforeClock);
  assert.deepEqual(current.read.persistence(), first);
  wall++;
  await store.files.write(transactionPath, 'broken-B');
  const beforeB = await bytes(dir);
  const rb = await current.recoverSave(confirm(a));
  const vb = current.read.persistence();
  const diskB = await repo(store).load();
  assert.equal(rb.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');
  assert.deepEqual(vb.corruptMarkerPreview, rb.corruptMarkerPreview);
  assert.notEqual(rb.corruptMarkerPreview.confirmation.token, a.token);
  assert.deepEqual(await bytes(dir), beforeB);
  console.log('A->B diagnostic', JSON.stringify({ first, app: vb, diskB }));
  await store.files.write(transactionPath, 'broken-C');
  const beforeC = await bytes(dir);
  const rc = await current.recoverSave(confirm(rb.corruptMarkerPreview.confirmation));
  assert.equal(rc.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');
  assert.deepEqual(await bytes(dir), beforeC);
  assert.equal((await current.recoverSave(confirm(rc.corruptMarkerPreview.confirmation))).outcome, 'RECOVERED_VALID');
  assert.equal(await store.files.read(transactionPath), null);
  assert.equal(current.read.persistence().status, 'READY');
  assert.equal(vb.confirmedFloor, diskB.confirmedFloor, 'the app must display the current authoritative floor');
  assert.equal(vb.backupRevision, diskB.backup.revision);
});

test('R-A06 direct refreshed confirmation and application view on changed confirmed revision', async t => {
  const { store, dir } = await fixture(t, 'be009-review-rev-');
  unwrap(await app(store, () => start).initialize());
  await store.files.write(transactionPath, 'marker-A');
  const current = app(store, () => start);
  await current.initialize();
  const a = current.read.persistence().corruptMarkerPreview.confirmation;
  const writer = repo(store);
  const observed = await writer.load();
  const completed = await writer.recover({ owner, ...confirm(observed.corruptMarkerPreview.confirmation) });
  assert.equal(completed.outcome, 'RECOVERED_VALID');
  assert.equal(completed.save.revision, '2');
  await store.files.write(transactionPath, 'marker-B');
  const state = await bytes(dir);
  const b = await current.recoverSave(confirm(a));
  assert.equal(b.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');
  assert.equal(b.corruptMarkerPreview.verifiedRevision, '2');
  const inApp = current.read.persistence();
  const onDisk = await repo(store).load();
  assert.deepEqual(await bytes(dir), state);
  assert.equal((await current.recoverSave(confirm(b.corruptMarkerPreview.confirmation))).outcome, 'RECOVERED_VALID');
  assert.equal((await repo(store).load()).revision, '3');
  console.log('A->B revision change', JSON.stringify({ inApp, diskFloor: onDisk.confirmedFloor }));
  assert.equal(inApp.confirmedFloor, '2');
});

const archiveConfig = focusedEventConfig(['event.extra.gold'], raw => { raw.probability.extraCap = 1; });
const archiveVersions = versionsFor(archiveConfig);
function soldFixture() {
  const first = runSettlement(terminalState(archiveConfig, { outcome: 'SUCCESS', weightG: 100 }), archiveConfig).state;
  const second = runSettlement(nextTerminal(archiveConfig, first, { outcome: 'SUCCESS', weightG: 100 }), archiveConfig).state;
  const archive = Object.values(second.archives).find(a => !Object.values(a.flags).some(Boolean));
  assert.ok(archive, JSON.stringify(second.archives));
  assert.deepEqual(archive.importantEventIds, []);
  assert.ok(second.fish[archive.fish.id]);
  const sold = expectCommand(second, archiveConfig, { type: 'SELL_FISH', fishIds: [archive.fish.id], confirmProtected: false }).state;
  assert.ok(!sold.fish[archive.fish.id]);
  // Build a historical snapshot after the recent settlement entry expired.
  sold.recentSettlements = sold.recentSettlements.filter(entry => entry.fishId !== archive.fish.id);
  assert.ok(sold.archives[archive.id]);
  assert.ok(!sold.recordHistory.some(x => x.archiveId === archive.id));
  assert.ok(!Object.values(sold.records).some(x => [x.minFishId, x.maxFishId].includes(archive.fish.id)));
  assert.ok(![...Object.values(sold.stats.bySpecies), ...Object.values(sold.stats.byRegionSpecies)].some(x => x.firstFishId === archive.fish.id));
  assert.ok(!Object.values(sold.discoveryLog).some(x => x.archiveId === archive.id));
  assert.ok(!Object.values(sold.reports).some(r => r.acc.highlightArchiveIds.includes(archive.id)));
  assert.ok(!sold.offline?.acc.highlightArchiveIds.includes(archive.id));
  assert.ok(!sold.ledger.some(x => x.autoSale?.fishId === archive.fish.id));
  assert.ok(!sold.lastCommandReceipt?.reply.data?.fishIds.includes(archive.fish.id));
  assert.equal(validateSaveState(sold, archiveVersions).ok, true);
  return { sold, id: archive.id };
}
async function bootstrap(t, important) {
  const fixtureData = await fixture(t, 'be009-review-archive-');
  const { store } = fixtureData;
  const { sold, id } = soldFixture();
  if (important === undefined) delete sold.archives[id].importantEventIds;
  else sold.archives[id].importantEventIds = important;
  const writer = repo(store, archiveConfig);
  unwrap(await writer.beginEpoch(sold.saveEpoch));
  assert.equal((await writer.commit(sold, null)).kind, 'COMMITTED');
  return { ...fixtureData, id };
}

for (const [label, links, retained] of [
  ['UNKNOWN', undefined, true], ['confirmed empty', [], false], ['permanent', ['event.extra.gold'], true],
]) {
  test('R-A10 real ordinary sold fish retention: ' + label, async t => {
    const { store, id } = await bootstrap(t, links);
    const loaded = await repo(store, archiveConfig).load();
    assert.equal(loaded.kind, 'VALID');
    assert.deepEqual(loaded.state.archives[id].importantEventIds, links);
    trimSaveHistory(loaded.state, archiveConfig);
    assert.equal(Object.hasOwn(loaded.state.archives, id), retained);
    assert.equal((await repo(store, archiveConfig).commit(loaded.state, '1')).kind, 'COMMITTED');
    const again = await repo(store, archiveConfig).load();
    assert.equal(again.kind, 'VALID');
    assert.equal(Object.hasOwn(again.state.archives, id), retained);
    assert.deepEqual(again.state.archives[id]?.importantEventIds, retained ? links : undefined);
  });
}

for (const [label, change] of [
  ['clear important links', (s, id) => { s.archives[id].importantEventIds = []; }],
  ['replace important event ID', (s, id) => { s.archives[id].importantEventIds = ['event.extra.dup']; }],
  ['drop association field', (s, id) => { delete s.archives[id].importantEventIds; }],
  ['drop permanent archive', (s, id) => { delete s.archives[id]; }],
  ['rewrite immutable cast fact', (s, id) => { s.archives[id].cast.requiredLineM++; }],
]) {
  test('R-A10 adjacent transaction must reject: ' + label, async t => {
    const { store, dir, id } = await bootstrap(t, ['event.extra.gold']);
    const loaded = await repo(store, archiveConfig).load();
    const candidate = structuredClone(loaded.state);
    change(candidate, id);
    assert.equal(validateSaveState(candidate, archiveVersions).ok, true);
    const before = await bytes(dir);
    const result = await repo(store, archiveConfig).commit(candidate, loaded.revision);
    const reopened = await repo(store, archiveConfig).load();
    const after = await bytes(dir);
    if (result.kind === 'COMMITTED') {
      const envelope = (await Promise.all(slots.map(name => store.files.read(name)))).filter(Boolean)
        .map(JSON.parse).find(value => value.revision === result.revision);
      assert.ok(envelope);
      assert.equal(envelope.sha256, createHash('sha256').update(JSON.stringify([
        envelope.magic, envelope.format, envelope.revision, envelope.epoch, envelope.payload,
      ])).digest('hex'));
    }
    console.log(JSON.stringify({ label, result, reopenedRevision: reopened.revision,
      actual: reopened.state?.archives[id] ?? null, changedFiles: after.filter(x => !before.some(y => y[0] === x[0] && y[1] === x[1])) }));
    assert.equal(result.kind, 'FAILED');
    assert.deepEqual(after, before);
  });
}




test('R-A05 queued confirmation expires before the exclusive lock is granted', async t => {
  const { store, dir } = await fixture(t, 'be009-review-delete-');
  let wall = start;
  let observedAttempt;
  const delay = new Promise(resolve => { observedAttempt = resolve; });
  let armed = false;
  const storage = { ...store, lock: {
    run(domain, task) {
      if (armed) observedAttempt();
      return store.lock.run(domain, task);
    },
  } };
  const current = app(storage, () => wall);
  unwrap(await current.initialize());
  const challenge = unwrap(await current.requestDelete());
  const before = await bytes(dir);
  let acquired;
  const inside = new Promise(resolve => { acquired = resolve; });
  let release;
  const held = new Promise(resolve => { release = resolve; });
  const blocking = store.lock.run('review-domain', async () => { acquired(); await held; });
  await inside;
  armed = true;
  const confirmation = current.confirmDelete(challenge.token);
  await delay;
  wall = challenge.expiresAt + 1;
  release();
  await blocking;
  const result = await confirmation;
  const reopened = await repo(store).load();
  console.log('queued deletion', JSON.stringify({ result, reopened: reopened.kind, at: wall, expiresAt: challenge.expiresAt }));
  assert.equal(result.error?.code, 'CONFIRM_REQUIRED');
  assert.deepEqual(await bytes(dir), before);
});

test('R-A07 unrelated generation cannot determine recovery CLOCK_ERROR', async t => {
  const { store, dir } = await fixture(t, 'be009-review-clock-');
  unwrap(await app(store, () => start).initialize());
  const original = await repo(store).load();
  const unrelated = structuredClone(original.state);
  unrelated.saveEpoch = 'other-generation';
  unrelated.clock.highWaterMs = start + 10_000;
  assert.equal(validateSaveState(unrelated, versionsFor(cfg)).ok, true);
  await store.files.write(slots[1], canonicalStringify(makeEnvelope(unrelated, '2')));
  const baseline = await repo(store).load();
  assert.equal(baseline.kind, 'CORRUPT');
  const before = await bytes(dir);
  const instance = app(store, () => start);
  await instance.initialize();
  const outcome = await instance.recoverSave({ mode: 'STANDARD' });
  assert.deepEqual(await bytes(dir), before);
  console.log('foreign slot clock', JSON.stringify({ baseline, outcome, wall: start, ownHighWater: original.state.clock.highWaterMs,
    foreignHighWater: unrelated.clock.highWaterMs }));
  assert.deepEqual(outcome, { outcome: 'FAILED', reason: 'CONCURRENT_RECOVERY_STATE_CHANGED' });
});

test('R-A11 physical commit must refuse an inconsistent tail ledger balance', async t => {
  const { store, dir, id } = await bootstrap(t, []);
  const loaded = await repo(store, archiveConfig).load();
  const candidate = structuredClone(loaded.state);
  const sale = candidate.ledger.at(-1);
  assert.equal(sale.reason, 'SALE');
  assert.equal(sale.balanceAfter, candidate.gold);
  sale.balanceAfter = (BigInt(candidate.gold) + 100n).toString();
  const before = await bytes(dir);
  const result = await repo(store, archiveConfig).commit(candidate, loaded.revision);
  const latest = await repo(store, archiveConfig).load();
  console.log('ledger tail', JSON.stringify({ result, gold: latest.state.gold, ledgerTail: latest.state.ledger.at(-1) }));
  assert.equal(result.kind, 'FAILED');
  assert.deepEqual(await bytes(dir), before);
});

test('R-A10 D02 achievement-only rod source has no permanent association today', () => {
  const config = focusedEventConfig([], raw => {
    raw.achievements['achievement.capture2-rod'] = {
      id: 'achievement.capture2-rod', nameKey: 'name.achievement.capture2-rod', visibility: 'NORMAL',
      condition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '2' }, rewardId: 'reward.specialRod',
    };
  });
  const first = runSettlement(terminalState(config, { outcome: 'SUCCESS', weightG: 100 }), config).state;
  assert.ok(!first.ownedRods.includes('rod.special'));
  const second = runSettlement(nextTerminal(config, first, { outcome: 'SUCCESS', weightG: 100 }), config).state;
  assert.ok(second.ownedRods.includes('rod.special'));
  assert.ok(second.achievements.includes('achievement.capture2-rod'));
  const archive = Object.values(second.archives).find(a => !Object.values(a.flags).some(Boolean));
  assert.ok(archive);
  assert.deepEqual(archive.importantEventIds, []);
  assert.equal(archive.acquiredSpecialRodIds, undefined);
  console.log('D02 pending', JSON.stringify({ archive: archive.id, importantEventIds: archive.importantEventIds,
    rod: 'rod.special', achievement: 'achievement.capture2-rod' }));
});

test('R-A03 restart after clear removed the marker but lost its return: command applied once', async t => {
  const { store } = await fixture(t, 'be009-review-ack-');
  const editor = app(store, () => start);
  unwrap(await editor.initialize());
  let armed = true;
  const files = { ...store.files, async remove(path) {
    await store.files.remove(path);
    if (path === transactionPath && armed) {
      armed = false;
      throw new Error('adapter interrupted after physical unlink');
    }
  } };
  const failing = app({ ...store, files }, () => start);
  unwrap(await failing.initialize());
  const metadata = failing.read.commandMetadata();
  const command = { seq: metadata.nextSeq, expectedRevision: metadata.revision,
    command: { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' } };
  const failed = await failing.dispatch(command);
  assert.equal(failed.error?.code, 'SAVE_UNCERTAIN');
  const latest = await repo(store).load();
  assert.equal(latest.kind, 'VALID');
  assert.equal(await store.files.read(transactionPath), null);
  const resumed = app(store, () => start);
  unwrap(await resumed.initialize());
  const before = resumed.read.player().gold;
  const replay = unwrap(await resumed.dispatch(command));
  assert.equal(replay.goldDelta, '-80');
  assert.equal(before, '20');
  assert.equal(resumed.read.player().gold, '20');
});

test('R-A02 sustained real-file rolling commits and periodic reopen, independent domains', async t => {
  const a = await fixture(t, 'be009-review-rotation-a-');
  const b = await fixture(t, 'be009-review-rotation-b-');
  unwrap(await app(a.store, () => start).initialize());
  unwrap(await app(b.store, () => start).initialize());
  const bBefore = await bytes(b.dir);
  const old = await repo(a.store).load();
  let writer = repo(a.store);
  for (let i = 1; i <= 90; i++) {
    assert.deepEqual(await writer.commit({ ...old.state, stateRevision: String(i) }, String(i)),
      { kind: 'COMMITTED', revision: String(i + 1) });
    if (i % 9 === 0) {
      writer = repo(a.store);
      const loaded = await writer.load();
      assert.equal(loaded.revision, String(i + 1));
      assert.equal(loaded.state.stateRevision, String(i));
    }
  }
  const revisions = (await Promise.all(slots.map(name => a.store.files.read(name)))).map(raw => JSON.parse(raw).revision).sort();
  assert.deepEqual(revisions, ['89', '90', '91']);
  assert.deepEqual(await bytes(b.dir), bBefore);
  assert.equal((await repo(a.store).commit(old.state, '1')).kind, 'CONFLICT');
});


test('R-A03 confirmed first candidate survives restart when the transaction marker cannot be cleared', async t => {
  const { store, dir } = await fixture(t, 'be009-review-first-');
  const files = { ...store.files, async remove(path) {
    if (path === transactionPath) throw new Error('cannot unlink first transaction marker');
    return store.files.remove(path);
  } };
  const initializing = app({ ...store, files }, () => start);
  const failed = await initializing.initialize();
  assert.equal(failed.error?.code, 'SAVE_UNCERTAIN');
  const history = JSON.parse(await store.files.read(historyPath));
  const marker = JSON.parse(await store.files.read(transactionPath));
  const persisted = JSON.parse(await store.files.read(slots[0]));
  assert.equal(marker.body.candidate, persisted.sha256);
  assert.equal(history.body.candidate, persisted.sha256);
  assert.equal(history.body.revision, '1');
  const before = await bytes(dir);
  const reopened = app(store, () => start);
  const init = await reopened.initialize();
  assert.equal(unwrap(init).state, 'ERROR');
  const outcome = await reopened.recoverSave({ mode: 'STANDARD' });
  console.log('confirmed first candidate', JSON.stringify({ history: history.body, marker: marker.body, outcome,
    before, after: await bytes(dir), displayed: reopened.read.persistence() }));
  assert.equal(outcome.outcome, 'RECOVERED_VALID');
  assert.equal(reopened.read.player().gold, JSON.parse(persisted.payload).gold);
  assert.equal(await store.files.read(transactionPath), null);
});

test('R-A08 separate process commits a report, exits before report read, and reopen sees it once', async t => {
  const { dir } = await fixture(t, 'be009-review-process-report-');
  const { spawnSync } = await import('node:child_process');
  const location = 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-009/offline-fixture.ts';
  const source = `
    import assert from 'node:assert/strict';
    import { offlineApp, start, hour } from '${location}';
    let wall = start;
    const { app } = await offlineApp(process.argv[1], () => wall);
    assert.equal((await app.initialize()).ok, true);
    const { nextSeq, revision } = app.read.commandMetadata();
    assert.equal((await app.dispatch({seq: nextSeq, expectedRevision: revision, command: {type: 'START_FISHING'}})).ok, true);
    assert.equal((await app.onHide()).ok, true);
    wall += 8 * hour;
    assert.deepEqual(await app.onShow(), { ok: true, data: undefined });
    process.exit(77);
  `;
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', source, dir], {
    encoding: 'utf8', timeout: 90_000,
  });
  assert.equal(child.status, 77, child.stderr + child.stdout);
  const { offlineApp, start: fixtureStart, hour } = await import(location);
  const reopened = await offlineApp(dir, () => fixtureStart + 8 * hour);
  const persisted = await reopened.repo.load();
  assert.equal(persisted.kind, 'VALID');
  assert.equal(persisted.state.offline, undefined);
  const saved = Object.values(persisted.state.reports);
  assert.equal(saved.length, 1);
  unwrap(await reopened.app.initialize());
  const before = unwrap(reopened.app.read.reports({ limit: 10 })).items;
  assert.deepEqual(before.map(x => x.id), saved.map(x => x.id));
  unwrap(await reopened.app.onShow());
  assert.deepEqual(unwrap(reopened.app.read.reports({ limit: 10 })).items, before);
  assert.equal(reopened.app.read.player().gold, persisted.state.gold);
  console.log('report child exit', child.status, 'report', saved[0].id, 'gold', persisted.state.gold);
});



test('R-A06 application must classify a cross-instance corrupt marker token as stale', async t => {
  const { store, dir } = await fixture(t, 'be009-review-cross-token-');
  unwrap(await app(store, () => start).initialize());
  await store.files.write(transactionPath, 'damaged');
  const source = app(store, () => start);
  const other = app(store, () => start);
  await source.initialize();
  await other.initialize();
  const foreignToken = source.read.persistence().corruptMarkerPreview.confirmation;
  const localToken = other.read.persistence().corruptMarkerPreview.confirmation;
  assert.notEqual(foreignToken.token, localToken.token);
  const before = await bytes(dir);
  const actual = await other.recoverSave(confirm(foreignToken));
  assert.deepEqual(await bytes(dir), before);
  assert.equal(other.read.persistence().corruptMarkerPreview.confirmation.token, localToken.token);
  console.log('cross-instance recovery token', JSON.stringify(actual));
  assert.equal(actual.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');
});




