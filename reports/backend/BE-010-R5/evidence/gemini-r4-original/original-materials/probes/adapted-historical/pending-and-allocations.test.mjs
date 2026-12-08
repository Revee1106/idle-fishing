import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { ThreeSlotSaveRepository } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/index.ts';
import { generationPath, historyPath, makeEnvelope, slots, transactionPath, writeMetadata, writeReadBack } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/save-format.ts';
import { validateSaveState, validateSaveStateCompat, validateSaveTransition } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/save-validation.ts';
import { canonicalStringify } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-config/src/index.ts';
import { migrateConfiguration } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/save-migration.ts';
import { initializeState } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-core/src/engine/index.ts';
import { recordGold, trimLedger } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-core/src/engine/gold.ts';
import { trimLedger as r1Trim } from 'file:///E:/idle-fishing-review-be010-gemini-r1/packages/game-core/src/engine/gold.ts';
import { commandConfig, unwrap, versionsFor } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-008/fixtures.ts';
import { openNodeStore } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-009/node-store.ts';

const domain = 'r5-independent-pending';
const recovery = { owner: { isDestroyed: () => false }, mode: 'STANDARD' };

function config(cap, version = 'review.r5.same') {
  return commandConfig(raw => {
    raw.inventory.maxLedgerEntries = cap;
    raw.version.configVersion = version;
  });
}

function initial(cfg) {
  return initializeState(cfg, { playerId: 'r5', saveEpoch: 'r5.review', rootSeed: 89, at: cfg.world.anchorRealMs });
}

function record(state, cfg, delta) {
  return recordGold(state, { config: cfg, reason: delta < 0n ? 'BAIT_BUY' : 'EVENT', delta });
}

async function harness(t, versions) {
  const directory = await mkdtemp(join(tmpdir(), 'be009-r5-independent-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const store = await openNodeStore(directory);
  const repository = () => new ThreeSlotSaveRepository({ ...store, domain, versions, newId: randomUUID });
  const hashes = async () => Promise.all((await readdir(directory)).sort().map(async name =>
    [name, createHash('sha256').update(await readFile(join(directory, name))).digest('hex')]));
  const history = async () => JSON.parse(await store.files.read(historyPath)).body;
  return { store, repository, hashes, history };
}

async function writeConfirmedLegacy(store, legacy) {
  await writeMetadata(store.files, domain, generationPath, { generation: '1', epoch: legacy.saveEpoch, retired: [] });
  const envelope = makeEnvelope(legacy, '1');
  await writeReadBack(store.files, slots[0], canonicalStringify(envelope));
  await writeMetadata(store.files, domain, historyPath, {
    generation: '1', epoch: legacy.saveEpoch, revision: '1', candidate: envelope.sha256,
  });
}

async function preparePending(store, candidate) {
  const envelope = makeEnvelope(candidate, '2');
  await writeReadBack(store.files, slots[1], canonicalStringify(envelope));
  await writeMetadata(store.files, domain, transactionPath, {
    generation: '1', epoch: candidate.saveEpoch, expectedRevision: '1', targetRevision: '2',
    slot: 1, candidate: envelope.sha256, requiresWriteVerification: true,
  });
}

async function attemptPending(context, candidate, label) {
  const { store, repository, hashes, history } = context;
  await preparePending(store, candidate);
  const snapshot = await hashes();
  const load = await repository().load();
  assert.deepEqual({ kind: load.kind, reason: load.reason, floor: load.confirmedFloor },
    { kind: 'FROZEN', reason: 'PENDING_RECOVERY_REQUIRED', floor: '1' });
  const result = await repository().recover(recovery);
  const stable = JSON.stringify(await hashes()) === JSON.stringify(snapshot);
  const confirmed = await history();
  console.log(label, JSON.stringify({ initialLoad: load.kind, initialFloor: load.confirmedFloor,
    outcome: result.outcome, reason: result.reason, sameFiles: stable, confirmedRevision: confirmed.revision,
    recoveredRevision: result.save?.revision, ledger: result.save?.state.ledger.map(e => [e.id, e.delta]),
    gold: result.save?.state.gold }));
  return { result, stable, confirmed };
}

for (const cut of [false, true]) {
  test('Pending after D04 REORDER ' + (cut ? 'must not drop an additional old record' : 'recovers the exact adjusted state'), async t => {
    const cfg = config(2);
    const wide = config(30);
    const versions = versionsFor(cfg);
    const raw = initial(cfg);
    for (let i = 0; i < 8; i += 1) record(raw, wide, 5n).at -= 1;
    for (const value of [5n, 0n, 5n]) record(raw, wide, value);
    r1Trim(raw, cfg);
    assert.deepEqual(raw.ledger.map(e => e.id), ['r5.review:gold:11', 'r5.review:gold:9']);
    assert.equal(validateSaveState(raw, versions).ok, false);
    const assessed = validateSaveStateCompat(raw, versions);
    assert.equal(assessed.legacy?.mode, 'REORDER');
    assert.deepEqual(assessed.data.ledger.map(e => e.id), ['r5.review:gold:9', 'r5.review:gold:11']);
    const after = structuredClone(assessed.data);
    if (cut) {
      after.ledger.shift();
      assert.deepEqual({ ...after, ledger: assessed.data.ledger }, assessed.data);
      assert.throws(() => validateSaveTransition(assessed.data, after, { ledgerCapacity: 2 }), /ledger retention count/);
    }
    assert.equal(validateSaveState(after, versions).ok, true);
    const context = await harness(t, versions);
    await writeConfirmedLegacy(context.store, raw);
    const { result, stable, confirmed } = await attemptPending(context, after, cut ? 'D04_PENDING_EXTRA_DROP' : 'D04_PENDING_EXACT');
    if (cut) {
      assert.deepEqual({ outcome: result.outcome, stable, revision: confirmed.revision },
        { outcome: 'FAILED', stable: true, revision: '1' });
    } else {
      assert.equal(result.outcome, 'RECOVERED_VALID');
      assert.deepEqual(result.save.state, assessed.data);
    }
  });
}

for (const cut of [false, true]) {
  test('Normal pending migration uses capacity of the adopted version ' + (cut ? 'and rejects over-pruning' : 'and verifies the legal suffix'), async t => {
    const previous = config(3, 'review.r5.old');
    const adopted = config(2, 'review.r5.adopted');
    const active = config(1, 'review.r5.active');
    const versions = versionsFor(active, adopted, previous);
    const base = initial(previous);
    for (const value of [5n, 11n, 13n]) record(base, previous, value);
    const context = await harness(t, versions);
    const writer = context.repository();
    unwrap(await writer.beginEpoch(base.saveEpoch));
    assert.equal((await writer.commit(base, null)).kind, 'COMMITTED');
    const candidate = unwrap(migrateConfiguration(base, adopted, versions, 'RELEASE'));
    trimLedger(candidate, adopted);
    if (cut) candidate.ledger.shift();
    assert.equal(validateSaveState(candidate, versions).ok, true);
    const { result, stable, confirmed } = await attemptPending(context, candidate, cut ? 'PENDING_VERSION_OVERTRIM' : 'PENDING_VERSION_LEGAL_SHRINK');
    if (cut) {
      assert.deepEqual({ outcome: result.outcome, stable, revision: confirmed.revision },
        { outcome: 'FAILED', stable: true, revision: '1' });
    } else {
      assert.equal(result.outcome, 'RECOVERED_VALID');
      assert.deepEqual(result.save.state.ledger, base.ledger.slice(-2));
      assert.equal(result.save.state.gold, base.gold);
      assert.equal(result.save.state.version.configVersion, adopted.version.configVersion);
    }
  });
}

test('A newly observed tank with an invalid allocation identity is not proof of gold trimming', async t => {
  const cfg = config(1);
  const versions = versionsFor(cfg);
  const base = initial(cfg);
  const context = await harness(t, versions);
  const writer = context.repository();
  unwrap(await writer.beginEpoch(base.saveEpoch));
  assert.equal((await writer.commit(base, null)).kind, 'COMMITTED');
  const canonical = structuredClone(base);
  const tankId = canonical.saveEpoch + ':tank:1';
  canonical.tanks[tankId] = { id: tankId, typeId: 'tank.basic', slot: 1 };
  canonical.nextObjectSeq = '2';
  record(canonical, cfg, 13n);
  assert.equal(validateSaveState(canonical, versions).ok, true);
  validateSaveTransition(base, canonical, { ledgerCapacity: 1 });

  const candidate = structuredClone(canonical);
  const malformed = 'fixture.new-tank-without-allocation';
  candidate.tanks[malformed] = { ...candidate.tanks[tankId], id: malformed };
  delete candidate.tanks[tankId];
  assert.equal(candidate.nextObjectSeq, '3');
  assert.equal(validateSaveState(candidate, versions).ok, true);
  const snapshot = await context.hashes();
  const result = await context.repository().commit(candidate, '1');
  const loaded = await context.repository().load();
  const stable = JSON.stringify(await context.hashes()) === JSON.stringify(snapshot);
  console.log('MALFORMED_NEW_TANK', JSON.stringify({ result: result.kind, reason: result.detail,
    sameFiles: stable, revision: loaded.revision, nextObjectSeq: loaded.state?.nextObjectSeq,
    tanks: Object.keys(loaded.state?.tanks ?? {}), ledger: loaded.state?.ledger }));
  assert.deepEqual({ result: result.kind, stable, revision: loaded.revision },
    { result: 'FAILED', stable: true, revision: '1' });
});

