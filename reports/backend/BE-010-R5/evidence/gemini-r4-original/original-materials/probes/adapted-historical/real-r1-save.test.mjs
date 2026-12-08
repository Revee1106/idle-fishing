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





// R3-D04 adaptation: the original probe asserted that the physical files stay
// unchanged (the R2 defect state). BE-009-D04 requires the opposite: a real
// locked compatibility checkpoint must commit before business opens. Only that
// assertion block is replaced; the R1 save generation and all business checks remain.
test('Twelve legitimate R1 BUY commands open through a real compatibility checkpoint', async t => {
  const { dir, store } = await fixture(t, 'be009-legacy-live-');
  const oldRoot = 'file:///E:/idle-fishing-review-be010-gemini-r1/';
  const { createPersistentGameApplication: oldApplication, ThreeSlotSaveRepository: OldRepo } =
    await import(oldRoot + 'packages/game-application/src/index.ts');
  const { createProductionFishingEngine: oldEngine } = await import(oldRoot + 'packages/game-core/src/engine/index.ts');
  const { commandConfig: oldCommandConfig } = await import(oldRoot + 'tests/backend/be-008/fixtures.ts');
  const update = raw => {
    raw.initial.gold = '10000';
    raw.inventory.maxLedgerEntries = 3;
    raw.inventory.baitStockLimit = '100';
  };
  const oldConfig = oldCommandConfig(update);
  const newConfig = commandConfig(update);
  const oldInput = {
    storage: store, storageDomain: 'review-domain', versions: versionsFor(oldConfig), engine: oldEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => start, monotonicNowMs: () => 0 },
  };
  const previous = oldApplication(oldInput);
  assert.equal(unwrap(await previous.initialize()).state, 'RUNNING');
  for (let i = 0; i < 12; i++) {
    const { nextSeq, revision } = previous.read.commandMetadata();
    const reply = unwrap(await previous.dispatch({ seq: nextSeq, expectedRevision: revision,
      command: { type: 'BUY', offerId: 'offer.bait', quantity: '1' } }));
    assert.ok(BigInt(reply.goldDelta) < 0n);
  }
  const oldRepo = new OldRepo({ ...store, domain: 'review-domain', versions: versionsFor(oldConfig), newId: randomUUID });
  const oldLoaded = await oldRepo.load();
  assert.equal(oldLoaded.kind, 'VALID');
  assert.equal(oldLoaded.revision, '13');
  assert.equal(oldLoaded.state.lastClientCommandSeq, '12');
  const original = await bytes(dir);
  const current = createPersistentGameApplication({ ...oldInput, engine: createProductionFishingEngine(), versions: versionsFor(newConfig) });
  const started = await current.initialize();
  const frozen = current.read.persistence();
  const upgradedBytes = await bytes(dir);
  assert.notDeepEqual(upgradedBytes, original, 'the compatibility checkpoint must be a real persistence transaction');
  const upgraded = await repo(store, newConfig).load();
  assert.equal(upgraded.kind, 'VALID');
  assert.equal(upgraded.revision, '14', 'the R1 revision 13 is checkpointed exactly once');
  assert.equal(upgraded.state.gold, oldLoaded.state.gold);
  assert.equal(upgraded.state.lastClientCommandSeq, oldLoaded.state.lastClientCommandSeq);
  assert.equal(validateSaveState(upgraded.state, versionsFor(newConfig)).ok, true);
  console.log('R3-D04 compat accounting', JSON.stringify({
    originalRevision: oldLoaded.revision, originalGold: oldLoaded.state.gold,
    originalLedger: oldLoaded.state.ledger.map(e => [e.id, e.delta, e.balanceAfter]),
    upgradedRevision: upgraded.revision, upgradedGold: upgraded.state.gold,
    upgradedLedger: upgraded.state.ledger.map(e => [e.id, e.delta, e.balanceAfter]),
    removedEntries: oldLoaded.state.ledger.length - upgraded.state.ledger.length,
    goldPreserved: upgraded.state.gold === oldLoaded.state.gold,
    commandSeqPreserved: upgraded.state.lastClientCommandSeq === oldLoaded.state.lastClientCommandSeq,
    strictValid: validateSaveState(upgraded.state, versionsFor(newConfig)).ok,
  }));
  console.log('R1 normal public commands into R2', JSON.stringify({ oldPhysical: oldLoaded.revision,
    oldGold: oldLoaded.state.gold, staleLedgerTail: oldLoaded.state.ledger.at(-1).balanceAfter,
    oldReceipt: oldLoaded.state.lastClientCommandSeq, started, frozen, unchangedFiles: original.length }));
  assert.equal(unwrap(started).state, 'RUNNING');

  const stable = await bytes(dir);
  const strictReopen = await repo(store, newConfig).load();
  assert.equal(strictReopen.revision, '14');
  assert.deepEqual(await bytes(dir), stable);
  for (const key of Object.keys(oldLoaded.state).filter(key => key !== 'ledger')) {
    assert.deepEqual(upgraded.state[key], oldLoaded.state[key], 'must preserve ' + key);
  }
  const { nextSeq, revision } = current.read.commandMetadata();
  const purchased = unwrap(await current.dispatch({ seq: nextSeq, expectedRevision: revision,
    command: { type: 'BUY', offerId: 'offer.bait', quantity: '1' } }));
  assert.equal(purchased.goldDelta, '-10');
  const final = await repo(store, newConfig).load();
  assert.equal(final.kind, 'VALID');
  assert.equal(final.revision, '15');
  assert.equal(final.state.gold, '9870');
  console.log('R1_CONTINUATION', JSON.stringify({ revision: final.revision, gold: final.state.gold, commandSeq: final.state.lastClientCommandSeq }));


  let fishingWall = start;
  const fishing = createPersistentGameApplication({
    ...oldInput, engine: createProductionFishingEngine(), versions: versionsFor(newConfig),
    clock: { wallNowMs: () => fishingWall, monotonicNowMs: () => 0 },
  });
  assert.equal(unwrap(await fishing.initialize()).state, 'RUNNING');
  const fishingMeta = fishing.read.commandMetadata();
  unwrap(await fishing.dispatch({ seq: fishingMeta.nextSeq, expectedRevision: fishingMeta.revision,
    command: { type: 'START_FISHING' } }));
  unwrap(await fishing.onHide());
  fishingWall += 6000;
  unwrap(await fishing.onShow());
  const fished = await repo(store, newConfig).load();
  assert.equal(fished.kind, 'VALID');
  assert.ok(BigInt(fished.state.stats.counts.attempts) > BigInt(final.state.stats.counts.attempts));
  assert.ok(fished.state.recentSettlements.length > final.state.recentSettlements.length);
  assert.ok(Object.keys(fished.state.reports).length > 0);
  const reopened = createPersistentGameApplication({
    ...oldInput, engine: createProductionFishingEngine(), versions: versionsFor(newConfig),
    clock: { wallNowMs: () => fishingWall, monotonicNowMs: () => 0 },
  });
  assert.equal(unwrap(await reopened.initialize()).state, 'RUNNING');
  assert.equal(reopened.read.player().gold, fished.state.gold);
  console.log('R1_FISHING_REOPEN', JSON.stringify({ revision: fished.revision, gold: fished.state.gold,
    attempts: fished.state.stats.counts.attempts, settlements: fished.state.recentSettlements.length,
    reports: Object.keys(fished.state.reports).length }));

});



