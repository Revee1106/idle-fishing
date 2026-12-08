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



const { writeMetadata } = await import('file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/save-format.ts');
const { validateSaveTransition } = await import('file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/save-validation.ts');

async function metadata(store) {
  const values = await Promise.all([generationPath, historyPath, transactionPath, ...slots].map(name => store.files.read(name)));
  return Object.fromEntries([generationPath, historyPath, transactionPath, ...slots].map((name, i) => [name, JSON.parse(values[i])]));
}
function revision1(disk) { return slots.map(name => disk[name]).find(slot => slot?.revision === '1'); }

for (const mode of ['A', 'B', 'C']) {
  test('INITIAL ' + mode + ' exact physical checkpoint and business state', async t => {
    const { store } = await fixture(t, 'be009-r2-first-');
    let fail = true;
    let captured;
    const writes = [];
    const files = { ...store.files,
      async write(name, raw) {
        writes.push([name, JSON.parse(raw)]);
        if (mode === 'A' && fail && slots.includes(name)) {
          captured = JSON.parse(raw);
          throw new Error('slot write refused before any candidate reaches disk');
        }
        return store.files.write(name, raw);
      },
      async remove(name) {
        if (mode !== 'A' && fail && name === transactionPath) throw new Error('clear refused after history write');
        return store.files.remove(name);
      },
    };
    const originalApp = app({ ...store, files }, () => start);
    const first = await originalApp.initialize();
    assert.equal(first.error?.code, 'SAVE_UNCERTAIN');
    const before = await metadata(store);
    const original = captured ?? revision1(before);
    assert.equal(before[transactionPath].body.candidate, original.sha256);
    assert.equal(before[historyPath]?.body.revision ?? null, mode === 'A' ? null : '1');
    if (mode !== 'A') assert.equal(before[historyPath].body.candidate, original.sha256);
    fail = false;
    writes.length = 0;
    const recovery = mode === 'C' ? app({ ...store, files }, () => start) : originalApp;
    if (mode === 'C') assert.equal(unwrap(await recovery.initialize()).state, 'ERROR');
    const result = await recovery.recoverSave({ mode: 'STANDARD' });
    const after = await metadata(store);
    const read = await repo(store).load();
    const physicalWrites = writes.filter(([name]) => slots.includes(name)).map(([name, slot]) => [name, slot.revision, slot.sha256]);
    console.log('initial', JSON.stringify({ mode, beforeHistory: before[historyPath], beforeTx: before[transactionPath],
      afterHistory: after[historyPath], afterTx: after[transactionPath], physicalWrites,
      observedRevisions: slots.map(name => after[name]?.revision ?? null), result: result.outcome,
      revision: read.revision, stateEqual: JSON.stringify(read.state) === original.payload }));
    assert.equal(result.outcome, 'RECOVERED_VALID');
    assert.deepEqual(read.state, JSON.parse(original.payload), 'includes RNG, assets and command sequence');
    assert.deepEqual(result.save.state, JSON.parse(original.payload));
    assert.equal(after[transactionPath], null);
    const expected = mode === 'A' ? '1' : '2';
    assert.deepEqual(physicalWrites.map(([, rev]) => rev), [expected]);
    assert.equal(after[historyPath].body.revision, expected);
    assert.equal(read.revision, expected);
  });
}

test('DELETE observed in-window rollback between application and locked samples', async t => {
  const { store, dir } = await fixture(t, 'be009-r2-delete-clock-');
  let samples = [];
  const observed = [];
  const current = app(store, () => {
    const wall = samples.shift() ?? start;
    if (wall !== start) observed.push(wall);
    return wall;
  });
  unwrap(await current.initialize());
  const token = unwrap(await current.requestDelete());
  const before = await bytes(dir);
  samples = [token.expiresAt, start + 1];
  const outcome = await current.confirmDelete(token.token);
  const result = await repo(store).load();
  assert.deepEqual(observed, [token.expiresAt, start + 1]);
  console.log('delete observable rollback', JSON.stringify({ observed, issuedAt: start, expiresAt: token.expiresAt,
    outcome, read: result.kind, before, after: await bytes(dir) }));
  assert.equal(outcome.error?.code, 'CONFIRM_REQUIRED');
  assert.deepEqual(await bytes(dir), before);
});

test('CLOCK a non-adoptable higher same-epoch slot cannot decide a rollback diagnosis', async t => {
  const { store, dir } = await fixture(t, 'be009-r2-orphan-');
  unwrap(await app(store, () => start).initialize());
  const { state } = await repo(store).load();
  const orphan = structuredClone(state);
  orphan.clock.highWaterMs += 10000;
  await store.files.write(slots[1], canonicalStringify(makeEnvelope(orphan, '2')));
  const before = await bytes(dir);
  const current = app(store, () => start);
  await current.initialize();
  const view = current.read.persistence();
  assert.equal(view.reason, 'REVISION_REGRESSION_PENDING_RECOVERY');
  const outcome = await current.recoverSave({ mode: 'STANDARD' });
  console.log('unconfirmed slot as clock authority', JSON.stringify({ view, outcome, actualWall: start,
    confirmedHighWater: state.clock.highWaterMs, unconfirmedHighWater: orphan.clock.highWaterMs }));
  assert.deepEqual(await bytes(dir), before);
  assert.equal(outcome.reason, 'REVISION_REGRESSION_PENDING_RECOVERY');
});

test('CLOCK highest complete unsupported slot keeps its version diagnosis', async t => {
  const { store, dir } = await fixture(t, 'be009-r2-unsupported-');
  unwrap(await app(store, () => start).initialize());
  const { state } = await repo(store).load();
  const future = structuredClone(state);
  future.version.schemaVersion = 2;
  future.clock.highWaterMs += 10000;
  await store.files.write(slots[1], canonicalStringify(makeEnvelope(future, '2')));
  const before = await bytes(dir);
  const writer = repo(store, cfg, () => start - 1);
  const loaded = await writer.load();
  assert.equal(loaded.kind, 'UNSUPPORTED');
  const recovery = await writer.recover({ owner, mode: 'STANDARD' });
  assert.equal(recovery.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');
  assert.deepEqual(await bytes(dir), before);
});

test('DIAG checkpoint clear failure must expose the newly confirmed floor', async t => {
  const { store, dir } = await fixture(t, 'be009-r2-diagnostic-');
  let fail = true;
  const files = { ...store.files, async remove(name) {
    if (fail && name === transactionPath) throw new Error('clear failure');
    return store.files.remove(name);
  } };
  const current = app({ ...store, files }, () => start);
  assert.equal((await current.initialize()).error?.code, 'SAVE_UNCERTAIN');
  const reopening = app({ ...store, files }, () => start);
  await reopening.initialize();
  assert.equal(reopening.read.persistence().confirmedFloor, '1');
  const recovery = await reopening.recoverSave({ mode: 'STANDARD' });
  const actual = await repo(store).load();
  const view = reopening.read.persistence();
  assert.equal(recovery.outcome, 'FAILED');
  assert.equal(actual.confirmedFloor, '2');
  assert.equal(actual.backup.revision, '2');
  console.log('after successful history write and failed clear', JSON.stringify({ recovery, actual, view, bytes: await bytes(dir) }));
  fail = false;
  const retry = await reopening.recoverSave({ mode: 'STANDARD' });
  assert.equal(retry.outcome, 'RECOVERED_VALID');
  assert.equal(view.confirmedFloor, '2');
  assert.equal(view.backupRevision, '2');
});

test('D02 achievement grant, sell, real write/read, two-field trim and public projection', async t => {
  const { store } = await fixture(t, 'be009-r2-rods-');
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
  const archive = Object.values(second.archives).find(archive => Object.values(archive.flags).every(flag => !flag));
  assert.ok(archive);
  assert.deepEqual(archive.importantEventIds, []);
  assert.deepEqual(archive.acquiredSpecialRodIds, ['rod.special']);
  const sold = expectCommand(second, config, { type: 'SELL_FISH', fishIds: [archive.fish.id], confirmProtected: false }).state;
  sold.recentSettlements = sold.recentSettlements.filter(item => item.fishId !== archive.fish.id);
  assert.ok(!sold.fish[archive.fish.id]);
  assert.ok(!sold.recordHistory.some(entry => entry.archiveId === archive.id));
  assert.ok(!Object.values(sold.discoveryLog).some(entry => entry.archiveId === archive.id));
  assert.ok(Object.keys(sold.reports).length === 0 && !sold.offline);
  const writer = repo(store, config);
  unwrap(await writer.beginEpoch(sold.saveEpoch));
  assert.equal((await writer.commit(sold, null)).kind, 'COMMITTED');
  const saved = await repo(store, config).load();
  trimSaveHistory(saved.state, config);
  assert.deepEqual(saved.state.archives[archive.id].acquiredSpecialRodIds, ['rod.special']);
  assert.equal((await repo(store, config).commit(saved.state, '1')).kind, 'COMMITTED');
  const newApplication = createPersistentGameApplication({ storage: store, storageDomain: 'review-domain',
    versions: versionsFor(config), engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 }, clock: { wallNowMs: () => start, monotonicNowMs: () => 0 } });
  assert.equal(unwrap(await newApplication.initialize()).state, 'RUNNING');
  const projection = unwrap(newApplication.read.fishArchive(archive.id));
  assert.equal(Object.hasOwn(projection, 'importantEventIds'), false);
  assert.equal(Object.hasOwn(projection, 'acquiredSpecialRodIds'), false);
});

test('ARCHIVE batch legal physical trim repeats reference scans', async t => {
  const { store } = await fixture(t, 'be009-r2-archive-perf-');
  const config = focusedEventConfig([], () => {});
  const v = versionsFor(config);
  const first = runSettlement(terminalState(config, { outcome: 'SUCCESS', weightG: 100 }), config).state;
  const sample = structuredClone(Object.values(first.archives)[0]);
  sample.flags = { firstSpecies: false, firstRegion: false, firstColor: false, newRecord: false };
  assert.deepEqual(sample.importantEventIds, []);
  assert.deepEqual(sample.acquiredSpecialRodIds, []);
  const before = structuredClone(first);
  const num = 1500;
  const added = [];
  for (let i = 0; i < num; i++) {
    const archive = structuredClone(sample);
    archive.id = 'historical.archive.' + i;
    archive.fish.id = 'historical.fish.' + i;
    before.archives[archive.id] = archive;
    added.push(archive.id);
  }
  const writer = repo(store, config);
  unwrap(await writer.beginEpoch(before.saveEpoch));
  assert.equal((await writer.commit(before, null)).kind, 'COMMITTED');
  const after = structuredClone(before);
  trimSaveHistory(after, config);
  assert.ok(added.every(id => !after.archives[id]));
  assert.equal(validateSaveState(after, v).ok, true);
  const reports = after.reports;
  let referenceBuilds = 0;
  // The transition only reads reports from archiveReferences, once per rebuild.
  Object.defineProperty(after, 'reports', { configurable: true, enumerable: true,
    get() { referenceBuilds++; return reports; } });
  const at = performance.now();
  validateSaveTransition(before, after);
  const observedMs = performance.now() - at;
  Object.defineProperty(after, 'reports', { value: reports, enumerable: true });
  const ioAt = performance.now();
  const result = await repo(store, config).commit(after, '1');
  const physicalMs = performance.now() - ioAt;
  assert.equal(result.kind, 'COMMITTED');
  assert.equal((await repo(store, config).load()).revision, '2');
  console.log('archive benchmark', JSON.stringify({ removed: num, referenceBuilds, observedMs, physicalMs, references: {
    held: Object.keys(after.fish).length, history: after.recordHistory.length,
    recordScopes: Object.keys(after.records).length, retainedReports: Object.keys(after.reports).length,
  } }));
});

test('LEDGER legal R1 writer at a single timestamp still opens at same schema and engine', async t => {
  const { dir, store } = await fixture(t, 'be009-r2-legacy-ledger-');
  const oldRoot = 'file:///E:/idle-fishing-review-be010-gemini-r1/';
  const oldApp = await import(oldRoot + 'packages/game-application/src/index.ts');
  const oldEngine = await import(oldRoot + 'packages/game-core/src/engine/index.ts');
  const { recordGold } = await import(oldRoot + 'packages/game-core/src/engine/gold.ts');
  const oldConfig = (await import(oldRoot + 'tests/backend/be-008/fixtures.ts')).commandConfig(raw => {
    raw.inventory.maxLedgerEntries = 3;
  });
  const activeConfig = commandConfig(raw => { raw.inventory.maxLedgerEntries = 3; });
  const state = oldEngine.initializeState(oldConfig, { playerId: 'legacy', saveEpoch: 'legacy', at: start, rootSeed: 42 });
  for (let i = 0; i < 12; i++) recordGold(state, { config: oldConfig, reason: 'EVENT', delta: 1n });
  const before = new oldApp.ThreeSlotSaveRepository({ ...store, domain: 'review-domain', versions: versionsFor(oldConfig), newId: randomUUID });
  unwrap(await before.beginEpoch(state.saveEpoch));
  assert.equal((await before.commit(state, null)).kind, 'COMMITTED');
  assert.equal((await before.load()).kind, 'VALID');
  const original = await bytes(dir);
  const after = await repo(store, activeConfig).load();
  const verified = validateSaveState(state, versionsFor(activeConfig));
  console.log('historical R1 ledger', JSON.stringify({ version: state.version, entries: state.ledger.map(e => [e.id, e.balanceAfter]),
    gold: state.gold, modern: after.kind, validation: verified.error, unchanged: JSON.stringify(await bytes(dir)) === JSON.stringify(original) }));
  assert.equal(after.kind, 'VALID');
  assert.equal(after.state.gold, state.gold);
});

test('LEDGER well-balanced rewrite of an already committed record is not a retained suffix', async t => {
  const { store, dir } = await fixture(t, 'be009-r2-ledger-rewrite-');
  const config = commandConfig();
  const { recordGold } = await import('file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-core/src/engine/gold.ts');
  const { initializeState } = await import('file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-core/src/engine/index.ts');
  const state = initializeState(config, { playerId: 'ledger', saveEpoch: 'ledger', at: start, rootSeed: 42 });
  recordGold(state, { config, reason: 'EVENT', delta: 50n });
  recordGold(state, { config, reason: 'BAIT_BUY', delta: -30n });
  const writer = repo(store, config);
  unwrap(await writer.beginEpoch(state.saveEpoch));
  assert.equal((await writer.commit(state, null)).kind, 'COMMITTED');
  const candidate = structuredClone(state);
  candidate.ledger[0].delta = '60';
  candidate.ledger[0].balanceAfter = (BigInt(candidate.ledger[0].balanceAfter) + 10n).toString();
  candidate.ledger[1].delta = '-40';
  assert.equal(validateSaveState(candidate, versionsFor(config)).ok, true);
  const original = await bytes(dir);
  const outcome = await writer.commit(candidate, '1');
  const reopened = await writer.load();
  console.log('ledger confirmed rewrite', JSON.stringify({ outcome, ledger: reopened.state.ledger,
    gold: reopened.state.gold, goldIn: reopened.state.stats.counts.goldIn, goldOut: reopened.state.stats.counts.goldOut }));
  assert.equal(outcome.kind, 'FAILED');
  assert.deepEqual(await bytes(dir), original);
});


test('DELETE locked sample must respect the in-memory high-water precheck', async t => {
  const { store, dir } = await fixture(t, 'be009-r2-delete-high-water-');
  let mono = 0;
  let wall = start;
  let currentSamples = null;
  const config = commandConfig(raw => { raw.persistence.autoSaveIntervalMs = 60_000; });
  const current = createPersistentGameApplication({
    storage: store, storageDomain: 'review-domain', versions: versionsFor(config), engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => currentSamples?.shift() ?? wall, monotonicNowMs: () => mono },
  });
  unwrap(await current.initialize());
  const token = unwrap(await current.requestDelete());
  const before = await bytes(dir);
  mono = 1000;
  wall = start + mono;
  unwrap(await current.tick());
  assert.deepEqual(await bytes(dir), before, 'time was accepted but the autosave interval has not elapsed');
  currentSamples = [start + 999];
  const first = await current.confirmDelete(token.token);
  assert.equal(first.error?.code, 'CONFIRM_REQUIRED');
  assert.match(first.error.detail, /high-water/);
  assert.deepEqual(await bytes(dir), before);
  currentSamples = null;
  const challenge = unwrap(await current.requestDelete());
  // Compare lock sample under the newer high-water value for a challenge
  // whose first timestamp is held fixed across the queue delay.
  mono = 2000;
  wall = start + mono;
  unwrap(await current.tick());
  assert.deepEqual(await bytes(dir), before);
  currentSamples = [start + 2000, start + 1001];
  const result = await current.confirmDelete(challenge.token);
  console.log('delete highWater observed mismatch', JSON.stringify({ precheckRejection: first, outcome: result,
    authorizationIssuedAt: start + 1000, currentHighWater: start + 2000, lockSample: start + 1001,
    final: (await repo(store, config).load()).kind }));
  assert.equal(result.error?.code, 'CONFIRM_REQUIRED');
  assert.deepEqual(await bytes(dir), before);
});

test('ARCHIVE real manual lock, tank ownership changes and whole-generation deletion stay legal', async t => {
  const { store } = await fixture(t, 'be009-r2-archive-ownership-');
  const config = commandConfig(raw => { raw.initial.gold = '10000'; });
  const initial = runSettlement(terminalState(config, { outcome: 'SUCCESS', weightG: 100 }), config).state;
  const catchId = Object.keys(initial.fish)[0];
  const archiveId = initial.fish[catchId].archiveId;
  const initialArchive = structuredClone(initial.archives[archiveId]);
  const writer = repo(store, config);
  unwrap(await writer.beginEpoch(initial.saveEpoch));
  assert.equal((await writer.commit(initial, null)).kind, 'COMMITTED');
  const locked = expectCommand(initial, config, { type: 'SET_FISH_LOCK', fishId: catchId, locked: true }).state;
  assert.equal((await writer.commit(locked, '1')).kind, 'COMMITTED');
  const tankType = config.tanks['tank.basic'];
  assert.ok(tankType);
  const tanked = expectCommand(locked, config, { type: 'BUY_TANK', typeId: tankType.id, slot: 1 }).state;
  const tankId = Object.keys(tanked.tanks)[0];
  const moved = expectCommand(tanked, config, { type: 'MOVE_FISH', fishId: catchId,
    destination: { kind: 'TANK', tankId } }).state;
  assert.equal((await writer.commit(moved, '2')).kind, 'COMMITTED');
  const reopened = await writer.load();
  assert.deepEqual(reopened.state.archives[archiveId], initialArchive);
  assert.deepEqual(reopened.state.fish[catchId].owner, { kind: 'TANK', tankId });
  assert.equal(reopened.state.fish[catchId].manualLocked, true);
  const current = createPersistentGameApplication({
    storage: store, storageDomain: 'review-domain', versions: versionsFor(config), engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 }, clock: { wallNowMs: () => start, monotonicNowMs: () => 0 },
  });
  unwrap(await current.initialize());
  const challenge = unwrap(await current.requestDelete());
  unwrap(await current.confirmDelete(challenge.token));
  assert.equal((await writer.load()).kind, 'DELETED');
});



test('ARCHIVE expired report pruning remains legal and protects the most recent report', async t => {
  const { store } = await fixture(t, 'be009-r2-closed-reports-');
  let wall = start;
  const config = commandConfig(raw => { raw.inventory.maxClosedReports = 1; });
  const current = createPersistentGameApplication({
    storage: store, storageDomain: 'review-domain', versions: versionsFor(config), engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 }, clock: { wallNowMs: () => wall, monotonicNowMs: () => 0 },
  });
  unwrap(await current.initialize());
  const list = [];
  for (let i = 0; i < 3; i++) {
    unwrap(await current.onHide());
    wall += config.ads.goldClaimWindowMs + 1;
    unwrap(await current.onShow());
    const history = await repo(store, config).load();
    assert.equal(history.kind, 'VALID');
    const recent = Object.values(history.state.reports).sort((a,b) => b.endedAt - a.endedAt)[0];
    list.push(recent.id);
  }
  const { state } = await repo(store, config).load();
  assert.equal(new Set(list).size, 3);
  assert.deepEqual(Object.keys(state.reports).sort(), list.slice(1).sort());
  assert.ok(state.reports[list[1]].claimExpiresAt <= wall);
  assert.ok(state.reports[list[2]].claimExpiresAt > wall);
});

test('D02 candidate slot failure cannot publish special rod; real recovery and commit award it once', async t => {
  const { store } = await fixture(t, 'be009-r2-rod-recovery-');
  const config = focusedEventConfig([], raw => {
    raw.achievements['achievement.capture2-rod'] = {
      id: 'achievement.capture2-rod', nameKey: 'name.achievement.capture2-rod', visibility: 'NORMAL',
      condition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '2' }, rewardId: 'reward.specialRod',
    };
  });
  const previous = runSettlement(terminalState(config, { outcome: 'SUCCESS', weightG: 100 }), config).state;
  const candidate = runSettlement(nextTerminal(config, previous, { outcome: 'SUCCESS', weightG: 100 }), config).state;
  const stable = repo(store, config);
  unwrap(await stable.beginEpoch(previous.saveEpoch));
  assert.equal((await stable.commit(previous, null)).kind, 'COMMITTED');
  const files = { ...store.files, async write(name, raw) {
    if (name === slots[1]) throw new Error('candidate cannot reach disk');
    return store.files.write(name, raw);
  } };
  assert.equal((await repo({ ...store, files }, config).commit(candidate, '1')).kind, 'UNCERTAIN');
  assert.equal((await stable.load()).kind, 'FROZEN');
  const recovery = await stable.recover({ owner, mode: 'STANDARD' });
  assert.equal(recovery.outcome, 'RECOVERED_VALID');
  assert.deepEqual(recovery.save.state, previous);
  assert.ok(!recovery.save.state.ownedRods.includes('rod.special'));
  assert.equal((await stable.commit(candidate, recovery.save.revision)).kind, 'COMMITTED');
  const reopened = await repo(store, config).load();
  assert.deepEqual(reopened.state.ownedRods.filter(id => id === 'rod.special'), ['rod.special']);
  assert.equal(Object.values(reopened.state.archives).filter(a => a.acquiredSpecialRodIds?.includes('rod.special')).length, 1);
  assert.equal((await repo(store, config).commit(candidate, recovery.save.revision)).kind, 'CONFLICT');
});

test('D03 refresh with unreadable non-target slot cannot adopt a confirmed first candidate', async t => {
  const { store, dir } = await fixture(t, 'be009-r2-first-read-io-');
  const cantClear = { ...store.files, async remove(name) {
    if (name === transactionPath) throw new Error('first clear refused');
    return store.files.remove(name);
  } };
  const initial = app({ ...store, files: cantClear }, () => start);
  assert.equal((await initial.initialize()).error?.code, 'SAVE_UNCERTAIN');
  const before = await bytes(dir);
  const failedFiles = { ...store.files, async read(name) {
    if (name === slots[2]) throw new Error('slot unreadable');
    return store.files.read(name);
  } };
  const reopened = app({ ...store, files: failedFiles }, () => start);
  await reopened.initialize();
  const result = await reopened.recoverSave({ mode: 'STANDARD' });
  assert.equal(result.reason, 'PARTIAL_IO_UNAVAILABLE');
  assert.deepEqual(await bytes(dir), before);
  assert.equal((await repo(store).recover({ owner, mode: 'STANDARD' })).save.revision, '2');
});



