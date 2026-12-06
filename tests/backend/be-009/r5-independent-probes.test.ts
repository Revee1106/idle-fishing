/**
 * BE-009-R5: the independent R4 review counterexamples, reused verbatim
 * (samples and assertions unchanged; only module paths and the R1 comparator
 * provenance import are adapted to this workspace).
 *
 * The R1 `trimLedger` control below is the exact implementation of the frozen
 * real R1 writer commit 7dbb21b13ec333242cce7400554e3ebe568b568b
 * (`packages/game-core/src/engine/gold.ts`): sort by timestamp, then
 * lexicographic entry id, then keep the last `limit` entries.
 */
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { ConfigSnapshot, GameState } from '@idle-fishing/contracts';
import { ThreeSlotSaveRepository, createPersistentGameApplication } from '../../../packages/game-application/src/index.ts';
import {
  generationPath, historyPath, makeEnvelope, slots, writeMetadata, writeReadBack,
} from '../../../packages/game-application/src/save-format.ts';
import {
  validateSaveState, validateSaveStateCompat, validateSaveTransition,
} from '../../../packages/game-application/src/save-validation.ts';
import { canonicalStringify } from '../../../packages/game-config/src/index.ts';
import { createProductionFishingEngine, initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { recordGold } from '../../../packages/game-core/src/engine/gold.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const domain = 'independent-r4-retention';

function config(limit: number, version = 'fixture.review.capacity'): ConfigSnapshot {
  return commandConfig(raw => {
    raw.inventory.maxLedgerEntries = limit;
    raw.version.configVersion = version;
  });
}

function stateFor(cfg: ConfigSnapshot): GameState {
  return initializeState(cfg, { playerId: 'review', saveEpoch: 'review.epoch', rootSeed: 89, at: cfg.world.anchorRealMs });
}

function add(state: GameState, cfg: ConfigSnapshot, ...deltas: bigint[]): GameState {
  for (const delta of deltas) {
    recordGold(state, { config: cfg, reason: delta < 0n ? 'BAIT_BUY' : 'EVENT', delta });
  }
  return state;
}

/** Frozen R1 writer trim (7dbb21b), used only to construct the legacy shape. */
function trimWithR1(state: GameState, cfg: ConfigSnapshot): void {
  const limit = cfg.inventory.maxLedgerEntries;
  if (state.ledger.length > limit) {
    state.ledger.sort((a, b) => a.at - b.at || (a.id === b.id ? 0 : a.id < b.id ? -1 : 1));
    state.ledger.splice(0, state.ledger.length - limit);
  }
}

interface LoadedLike { kind: string; revision?: string; detail?: string; state?: GameState }
const loadedLike = (value: unknown): LoadedLike => value as LoadedLike;

async function storageFor(t: test.TestContext, versions: ReturnType<typeof versionsFor>) {
  const directory = await mkdtemp(join(tmpdir(), 'be009-r5-independent-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const storage = await openNodeStore(directory);
  const repo = () => new ThreeSlotSaveRepository({ ...storage, domain, versions, newId: randomUUID });
  const files = async (): Promise<[string, string][]> => Promise.all((await readdir(directory)).sort().map(async (name): Promise<[string, string]> =>
    [name, createHash('sha256').update(await readFile(join(directory, name))).digest('hex')]));
  return { storage, repo, files };
}

async function confirmBase(repo: () => ThreeSlotSaveRepository, before: GameState): Promise<void> {
  const writer = repo();
  unwrap(await writer.beginEpoch(before.saveEpoch));
  assert.equal((await writer.commit(before, null)).kind, 'COMMITTED');
}

function trace(result: { kind: string; detail?: string }, loaded: LoadedLike) {
  return {
    result: result.kind, detail: result.detail, loaded: loaded.kind, revision: loaded.revision,
    gold: loaded.state?.gold, goldIn: loaded.state?.stats.counts.goldIn, goldOut: loaded.state?.stats.counts.goldOut,
    nextObjectSeq: loaded.state?.nextObjectSeq, ledger: loaded.state?.ledger.map(e => [e.id, e.delta, e.balanceAfter]),
  };
}

async function inspectCommit(
  harness: Awaited<ReturnType<typeof storageFor>>, candidate: GameState, label: string,
) {
  const earlierFiles = await harness.files();
  const result = await harness.repo().commit(candidate, '1');
  const loaded = await harness.repo().load();
  const sameFiles = JSON.stringify(earlierFiles) === JSON.stringify(await harness.files());
  console.log(label, JSON.stringify({ ...trace(result, loadedLike(loaded)), sameFiles }));
  return { result, loaded: loadedLike(loaded), sameFiles };
}

for (const limit of [3, 1]) {
  test('Controlled legal control: normal engine retention succeeds at capacity ' + limit, async t => {
    const cfg = config(limit);
    const versions = versionsFor(cfg);
    const harness = await storageFor(t, versions);
    const before = add(stateFor(cfg), cfg, 5n);
    await confirmBase(harness.repo, before);
    const candidate = add(structuredClone(before), cfg, 11n, 13n);
    assert.deepEqual(candidate.ledger.map(e => e.delta), limit === 3 ? ['5', '11', '13'] : ['13']);
    assert.equal(validateSaveState(candidate, versions).ok, true);
    const { result, loaded } = await inspectCommit(harness, candidate, 'LEGAL_CAPACITY_' + limit);
    assert.equal(result.kind, 'COMMITTED');
    assert.equal(loaded.kind, 'VALID');
    assert.equal(loaded.revision, '2');
    assert.equal(loaded.state!.gold, '129');
    assert.equal(loaded.state!.stats.counts.goldIn, '29');
    assert.deepEqual(loaded.state!.ledger, candidate.ledger);
  });
}

test('R4-LEDGER-05 control: original deletion fails at the goldIn watermark', () => {
  const cfg = config(3);
  const before = add(stateFor(cfg), cfg, 50n, -30n);
  const after = structuredClone(before);
  after.ledger.shift();
  after.stats.counts.goldIn = '0';
  assert.equal(validateSaveState(after, versionsFor(cfg)).ok, true);
  assert.throws(() => validateSaveTransition(before, after), /stats\.counts\.goldIn/);
});

for (const [label, append, omittedIndex] of [
  ['DELETE_OLD_NO_APPEND', [], 0],
  ['DELETE_OLD_WITH_APPEND_ROOM', [13n], 0],
  ['DELETE_NEW_WITH_ROOM', [11n, 13n], 0],
] as const) {
  test(label + ' must reject the unsupported omission at the repository boundary', async t => {
    const cfg = config(3);
    const versions = versionsFor(cfg);
    const harness = await storageFor(t, versions);
    const before = label === 'DELETE_NEW_WITH_ROOM' ? stateFor(cfg) : add(stateFor(cfg), cfg, 50n, -30n);
    await confirmBase(harness.repo, before);
    const good = add(structuredClone(before), cfg, ...append);
    const candidate = structuredClone(good);
    candidate.ledger.splice(omittedIndex, 1);
    assert.deepEqual({ ...candidate, ledger: good.ledger }, good, 'only retained detail has changed');
    assert.equal(validateSaveState(candidate, versions).ok, true);
    const { result, sameFiles } = await inspectCommit(harness, candidate, label);
    assert.deepEqual({ kind: result.kind, sameFiles }, { kind: 'FAILED', sameFiles: true });
  });
}

test('Application-level configuration migration from capacity 3 to 1 clips only the old prefix', async t => {
  const old = config(3, 'fixture.review.old');
  const current = config(1, 'fixture.review.current');
  const versions = versionsFor(current, old);
  const { repo, storage } = await storageFor(t, versions);
  const application = (resolver: ReturnType<typeof versionsFor>) => createPersistentGameApplication({
    storageDomain: domain, storage, versions: resolver, engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => old.world.anchorRealMs, monotonicNowMs: () => 0 },
  });
  const oldApp = application(versionsFor(old));
  assert.equal(unwrap(await oldApp.initialize()).state, 'RUNNING');
  for (let index = 0; index < 3; index += 1) {
    const { nextSeq, revision } = oldApp.read.commandMetadata();
    unwrap(await oldApp.dispatch({
      seq: nextSeq, expectedRevision: revision,
      command: { type: 'BUY', offerId: 'offer.bait', quantity: '1' },
    }));
  }
  const before = loadedLike(await repo().load());
  assert.equal(before.kind, 'VALID');
  assert.deepEqual(before.state!.ledger.map(e => e.delta), ['-10', '-10', '-10']);
  const migratedApp = application(versions);
  assert.equal(unwrap(await migratedApp.initialize()).state, 'RUNNING');
  const after = loadedLike(await repo().load());
  console.log('CONFIG_SHRINK', JSON.stringify({ before: trace({ kind: 'CONTROL' }, before), after: trace({ kind: 'MIGRATED' }, after) }));
  assert.equal(after.kind, 'VALID');
  assert.equal(BigInt(after.revision!), BigInt(before.revision!) + 1n);
  assert.deepEqual(after.state!.version, current.version);
  assert.deepEqual(after.state!.ledger, before.state!.ledger.slice(-1));
  assert.equal(after.state!.gold, before.state!.gold);
  assert.deepEqual(after.state!.stats.counts, before.state!.stats.counts);
  assert.equal(after.state!.nextObjectSeq, before.state!.nextObjectSeq);
  assert.equal(after.state!.lastClientCommandSeq, before.state!.lastClientCommandSeq);
  assert.equal(unwrap(await application(versions).initialize()).state, 'RUNNING');
  assert.equal(loadedLike(await repo().load()).revision, after.revision);
});

test('A valid mixed income and expense batch may lose its prefix at capacity 1', async t => {
  const cfg = config(1);
  const versions = versionsFor(cfg);
  const harness = await storageFor(t, versions);
  const before = stateFor(cfg);
  await confirmBase(harness.repo, before);
  const candidate = add(structuredClone(before), cfg, 10n, -4n);
  const { result, loaded } = await inspectCommit(harness, candidate, 'MIXED_CAPACITY_1');
  assert.equal(result.kind, 'COMMITTED');
  assert.equal(loaded.state!.gold, '106');
  assert.equal(loaded.state!.stats.counts.goldIn, '10');
  assert.equal(loaded.state!.stats.counts.goldOut, '4');
  assert.deepEqual(loaded.state!.ledger.map(e => e.delta), ['-4']);
});

test('D04 must freeze a wrong current balance when the only missing gold ID precedes the last retained entry', async t => {
  const cfg = config(2);
  const versions = versionsFor(cfg);
  const generation = config(30);
  const original = stateFor(cfg);
  for (let index = 1; index <= 8; index += 1) {
    const entry = recordGold(original, { config: generation, reason: 'EVENT', delta: 5n });
    entry.at -= 1;
  }
  add(original, generation, 5n, 0n, 5n);
  assert.equal(validateSaveState(original, versions).ok, true);
  assert.equal(original.nextObjectSeq, '12');
  assert.equal(original.ledger[original.ledger.length - 1].id, 'review.epoch:gold:11');
  assert.equal(original.ledger[original.ledger.length - 1].balanceAfter, original.gold);
  const retained = structuredClone(original);
  trimWithR1(retained, cfg);
  assert.deepEqual(retained.ledger.map(e => e.id), ['review.epoch:gold:11', 'review.epoch:gold:9']);
  const control = validateSaveStateCompat(retained, versions);
  assert.equal(control.ok, true);
  if (!control.ok) return;
  assert.deepEqual(control.data.ledger.map(e => e.id), ['review.epoch:gold:9', 'review.epoch:gold:11']);
  const broken = structuredClone(retained);
  broken.gold = (BigInt(broken.gold) + 1n).toString();
  assert.equal(validateSaveState(broken, versions).ok, false);
  const { storage, repo, files } = await storageFor(t, versions);
  await writeMetadata(storage.files, domain, generationPath, { generation: '1', epoch: broken.saveEpoch, retired: [] });
  const envelope = makeEnvelope(broken, '1');
  await writeReadBack(storage.files, slots[0], canonicalStringify(envelope));
  await writeMetadata(storage.files, domain, historyPath,
    { generation: '1', epoch: broken.saveEpoch, revision: '1', candidate: envelope.sha256 });
  const before = await files();
  const result = await repo().load();
  const sameFiles = JSON.stringify(before) === JSON.stringify(await files());
  console.log('D04_INTERIOR_ONLY', JSON.stringify({
    ...trace({ kind: 'LOAD' }, loadedLike(result)),
    retained: broken.ledger.map(e => [e.id, e.delta, e.balanceAfter]),
    onlyMissingSequenceAfter9: '10', nextObjectSeq: broken.nextObjectSeq, controlGold: retained.gold,
    brokenGold: broken.gold, sameFiles,
  }));
  assert.deepEqual({ kind: result.kind, sameFiles }, { kind: 'CORRUPT', sameFiles: true });
});
