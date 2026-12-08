import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { ThreeSlotSaveRepository, createPersistentGameApplication } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/index.ts';
import { generationPath, historyPath, makeEnvelope, slots, writeMetadata, writeReadBack } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/save-format.ts';
import { validateSaveState } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/save-validation.ts';
import { canonicalStringify } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-config/src/index.ts';
import { createProductionFishingEngine, initializeState } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-core/src/engine/index.ts';
import { recordGold } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-core/src/engine/gold.ts';
import { trimLedger as r1Trim } from 'file:///E:/idle-fishing-review-be010-gemini-r1/packages/game-core/src/engine/gold.ts';
import { commandConfig, unwrap, versionsFor } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-008/fixtures.ts';
import { openNodeStore } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-009/node-store.ts';

const domain = 'r5-independent-pending';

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

test('D04 must freeze a R1-sorted ledger containing an ID not yet allocated by its own watermark', async t => {
  const cfg = config(2);
  const wide = config(30);
  const versions = versionsFor(cfg);
  const normal = initial(cfg);
  for (let i = 0; i < 8; i += 1) record(normal, wide, 5n).at -= 1;
  for (const value of [5n, 0n, 5n]) record(normal, wide, value);
  r1Trim(normal, cfg);
  assert.equal(normal.nextObjectSeq, '12');
  assert.deepEqual(normal.ledger.map(e => [e.id, e.balanceAfter]),
    [['r5.review:gold:11', '150'], ['r5.review:gold:9', '145']]);

  // Controls: the same legitimate retained entries reorder and normal business
  // can append the next ID. Only the persisted allocation watermark is damaged.
  for (const bad of [false, true]) {
    const raw = structuredClone(normal);
    if (bad) raw.nextObjectSeq = '11';
    assert.equal(validateSaveState(raw, versions).ok, false);
    const context = await harness(t, versions);
    await writeConfirmedLegacy(context.store, raw);
    const snapshot = await context.hashes();
    const opened = await context.repository().load();
    const stable = JSON.stringify(await context.hashes()) === JSON.stringify(snapshot);
    const history = await context.history();
    let business;
    if (opened.kind === 'VALID') {
      const app = createPersistentGameApplication({
        storage: context.store, storageDomain: domain, versions, engine: createProductionFishingEngine(),
        identity: { newId: randomUUID, seed32: () => 89 },
        clock: { wallNowMs: () => cfg.world.anchorRealMs, monotonicNowMs: () => 0 },
      });
      assert.equal(unwrap(await app.initialize()).state, 'RUNNING');
      const { nextSeq, revision } = app.read.commandMetadata();
      business = await app.dispatch({ seq: nextSeq, expectedRevision: revision,
        command: { type: 'BUY', offerId: 'offer.bait', quantity: '1' } });
    }
    console.log(bad ? 'D04_UNALLOCATED_GOLD_ID' : 'D04_VALID_GOLD_ID', JSON.stringify({
      result: opened.kind, adjustedRevision: opened.revision, historyRevision: history.revision,
      nextObjectSeq: raw.nextObjectSeq, retained: opened.state?.ledger.map(e => e.id), sameFiles: stable, business,
    }));
    if (bad) {
      assert.deepEqual({ result: opened.kind, stable, revision: history.revision },
        { result: 'CORRUPT', stable: true, revision: '1' });
    } else {
      assert.equal(opened.kind, 'VALID');
      assert.equal(opened.revision, '2');
      assert.equal(business.ok, true);
    }
  }
});