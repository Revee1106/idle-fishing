
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { ThreeSlotSaveRepository, createGameApplication } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/index.ts';
import { generationPath, historyPath, makeEnvelope, slots, writeMetadata, writeReadBack } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/save-format.ts';
import { validateSaveState, validateSaveTransition } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/save-validation.ts';
import { canonicalStringify } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-config/src/index.ts';
import { initializeState, createProductionFishingEngine } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-core/src/engine/index.ts';
import { recordGold } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-core/src/engine/gold.ts';
import { focusedEventConfig, terminalState, runSettlement, unwrap, versionsFor } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-007/fixtures.ts';
import { commandConfig } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-008/fixtures.ts';
import { openNodeStore } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-009/node-store.ts';

const domain = 'independent-r3-quality';
async function fixture(t, cfg) {
  const directory = await mkdtemp(join(tmpdir(), 'be009-r3-quality-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const store = await openNodeStore(directory);
  const repo = () => new ThreeSlotSaveRepository({ ...store, domain, versions: versionsFor(cfg), newId: randomUUID });
  return { directory, store, repo };
}

async function fileDigests(directory) {
  return Promise.all((await readdir(directory)).sort().map(async file => [
    file, createHash('sha256').update(await readFile(join(directory, file))).digest('hex'),
  ]));
}


for (const ledgerLimit of [2]) {
  test('A legal fishing settlement commits with ledger retention ' + ledgerLimit, async t => {
    const cfg = focusedEventConfig(['event.extra.gold'], raw => {
      raw.inventory.maxLedgerEntries = ledgerLimit;
      raw.probability.extraCap = 1;
      raw.rewards['reward.gold'].items = [
        { type: 'GOLD', amount: '11' }, { type: 'GOLD', amount: '13' },
      ];
    });
    const versions = versionsFor(cfg);
    const { repo, store, directory } = await fixture(t, cfg);
    let wall = cfg.world.anchorRealMs;
    const observed = [];
    class ObservedRepository extends ThreeSlotSaveRepository {
      async commit(candidate, revision) {
        const result = await super.commit(candidate, revision);
        observed.push({ candidate: structuredClone(candidate), revision, result });
        return result;
      }
    }
    const save = new ObservedRepository({ ...store, domain, versions, newId: randomUUID });
    const app = createGameApplication({
      versions, engine: createProductionFishingEngine(), save, storageDomain: domain,
      identity: { newId: randomUUID, seed32: () => 89 },
      clock: { wallNowMs: () => wall, monotonicNowMs: () => 0 },
    });
    unwrap(await app.initialize());
    const { nextSeq, revision } = app.read.commandMetadata();
    unwrap(await app.dispatch({ seq: nextSeq, expectedRevision: revision, command: { type: 'START_FISHING' } }));
    unwrap(await app.onHide());
    const before = await repo().load();
    assert.equal(before.kind, 'VALID');
    const beforeFiles = await fileDigests(directory);
    wall += 6000;
    const appResult = await app.onShow();
    const reopened = await repo().load();
    const afterFiles = await fileDigests(directory);
    const { candidate, result } = observed.findLast(({ candidate }) =>
      BigInt(candidate.stats.counts.goldIn) > BigInt(before.state.stats.counts.goldIn),
    ) ?? {};
    assert.ok(candidate, 'real fishing must produce a reward before this probe can assert');
    assert.equal(validateSaveState(candidate, versions).ok, true);
    const delta = BigInt(candidate.stats.counts.goldIn) - BigInt(before.state.stats.counts.goldIn);
    assert.equal(delta, 24n);
    assert.equal(candidate.ledger.length, Math.min(2, ledgerLimit));
    console.log('SETTLEMENT', JSON.stringify({ ledgerLimit, beforeGold: before.state.gold, afterGold: candidate.gold,
      beforeGoldIn: before.state.stats.counts.goldIn, afterGoldIn: candidate.stats.counts.goldIn,
      priorLedger: before.state.ledger, retained: candidate.ledger, result, appResult,
      previousRevision: before.revision, storedKind: reopened.kind, storedRevision: reopened.revision,
      storedGold: reopened.state?.gold, unchangedFiles: JSON.stringify(beforeFiles) === JSON.stringify(afterFiles) }));
    assert.deepEqual(candidate.ledger.map(entry => entry.delta), ['11', '13']);
    assert.equal(before.state.gold, '100');
    assert.equal(candidate.gold, '124');
    assert.equal(result.kind, 'COMMITTED');
    assert.equal(appResult.ok, true);
    assert.equal(reopened.state.gold, candidate.gold);
  });
}

test('Different-timestamp ledger corruption is not an R1 compatibility checkpoint', async t => {
  const cfg = commandConfig(raw => { raw.inventory.maxLedgerEntries = 3; });
  const start = cfg.world.anchorRealMs;
  const state = initializeState(cfg, { playerId: 'review', saveEpoch: 'review.epoch', rootSeed: 42, at: start });
  for (let i = 0; i < 3; i++) {
    const entry = recordGold(state, { config: cfg, reason: 'EVENT', delta: 5n });
    entry.at = start - 2 + i;
  }
  const versions = versionsFor(cfg);
  assert.equal(validateSaveState(state, versions).ok, true);
  const { repo, store, directory } = await fixture(t, cfg);
  const writer = repo();
  unwrap(await writer.beginEpoch(state.saveEpoch));
  assert.equal((await writer.commit(state, null)).kind, 'COMMITTED');
  const valid = await repo().load();
  assert.equal(valid.kind, 'VALID');
  assert.equal(valid.revision, '1');

  const broken = structuredClone(state);
  broken.ledger.at(-1).balanceAfter = String(BigInt(broken.gold) + 1n);
  assert.equal(validateSaveState(broken, versions).ok, false);
  const envelope = makeEnvelope(broken, '1');
  const slot = valid.slot ?? 0;
  await writeReadBack(store.files, slots[slot], canonicalStringify(envelope));
  await writeMetadata(store.files, domain, historyPath, {
    generation: '1', epoch: broken.saveEpoch, revision: '1', candidate: envelope.sha256,
  });
  const original = await fileDigests(directory);
  const loaded = await repo().load();
  const later = await fileDigests(directory);
  console.log('UNRELATED_DAMAGE', JSON.stringify({ strict: validateSaveState(broken, versions),
    fromRevision: '1', rawGold: broken.gold, rawLedger: broken.ledger, resultKind: loaded.kind,
    resultRevision: loaded.revision, resultGold: loaded.state?.gold, resultLedger: loaded.state?.ledger,
    unchangedFiles: JSON.stringify(original) === JSON.stringify(later) }));
  assert.deepEqual({ kind: loaded.kind, files: later }, { kind: 'CORRUPT', files: original });
});


