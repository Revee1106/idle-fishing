import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { FilePort, GameConfig, GameState } from '@idle-fishing/contracts';
import { createProductionFishingEngine, initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { recordGold } from '../../../packages/game-core/src/engine/gold.ts';
import {
  ThreeSlotSaveRepository, createPersistentGameApplication, validateSaveState,
} from '../../../packages/game-application/src/index.ts';
import {
  generationPath, historyPath, makeEnvelope, slots, writeMetadata, writeReadBack,
} from '../../../packages/game-application/src/save-format.ts';
import { canonicalStringify } from '../../../packages/game-config/src/index.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const update = (raw: GameConfig) => {
  raw.initial.gold = '10000';
  raw.inventory.maxLedgerEntries = 3;
  raw.inventory.baitStockLimit = '100';
};
const config = commandConfig(update);
const versions = versionsFor(config);
const domain = 'review-domain';
const fixtureDir = fileURLToPath(new URL('./fixtures/r1-real-12-buy/', import.meta.url));
const saveFiles = ['save_generation.json', 'save_history_meta.json', ...slots];
const start = config.world.anchorRealMs;

async function digest(path: string, name: string): Promise<string> {
  return createHash('sha256').update(await readFile(join(path, name))).digest('hex');
}

async function copyFixture(t: test.TestContext) {
  const path = await mkdtemp(join(tmpdir(), 'be009-r4-legacy-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  for (const name of saveFiles) await writeFile(join(path, name), await readFile(join(fixtureDir, name)));
  return { path, store: await openNodeStore(path) };
}

function repo(store: Awaited<ReturnType<typeof openNodeStore>>, files: FilePort = store.files) {
  return new ThreeSlotSaveRepository({ ...store, files, domain, versions, newId: randomUUID });
}

function app(store: Awaited<ReturnType<typeof openNodeStore>>, wall: () => number) {
  return createPersistentGameApplication({
    storageDomain: domain, versions, engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: wall, monotonicNowMs: () => 0 },
    storage: store,
  });
}

async function bytes(path: string): Promise<[string, string][]> {
  const names = (await readdir(path)).sort();
  return Promise.all(names.map(async name => [name, await digest(path, name)] as [string, string]));
}

async function writeState(store: Awaited<ReturnType<typeof openNodeStore>>, state: GameState): Promise<void> {
  await writeMetadata(store.files, domain, generationPath, { generation: '1', epoch: state.saveEpoch, retired: [] });
  const envelope = makeEnvelope(state, '1');
  await writeReadBack(store.files, slots[0], canonicalStringify(envelope));
  await writeMetadata(store.files, domain, historyPath, {
    generation: '1', epoch: state.saveEpoch, revision: '1', candidate: envelope.sha256,
  });
}

test('R4-D04-T01: the real R1 fixture is recognized, checkpointed once and can continue business', async t => {
  const provenance = JSON.parse(await readFile(join(fixtureDir, 'provenance.json'), 'utf8')) as {
    writerCommit: string; files: Record<string, string>; result: { saveEpoch: string; gold: string; lastClientCommandSeq: string };
  };
  assert.equal(provenance.writerCommit, '7dbb21b13ec333242cce7400554e3ebe568b568b');
  for (const name of saveFiles) assert.equal(await digest(fixtureDir, name), provenance.files[name]);
  const { path, store } = await copyFixture(t);
  const slot = JSON.parse(await readFile(join(path, 'save_slot_0.json'), 'utf8')) as { payload: string };
  const original = JSON.parse(slot.payload) as GameState;
  assert.equal(original.gold, '9880');
  assert.equal(original.ledger.length, 3);
  assert.equal(validateSaveState(original, versions).ok, false);

  const first = await repo(store).load();
  assert.equal(first.kind, 'VALID');
  if (first.kind !== 'VALID') return;
  assert.equal(first.revision, '14');
  const adjusted = first.state as GameState;
  assert.deepEqual(adjusted.ledger, []);
  assert.equal(adjusted.gold, '9880');
  assert.equal(adjusted.lastClientCommandSeq, '12');
  const adjustedRecord = adjusted as unknown as Record<string, unknown>;
  const originalRecord = original as unknown as Record<string, unknown>;
  for (const key of Object.keys(original).filter(key => key !== 'ledger')) {
    assert.deepEqual(adjustedRecord[key], originalRecord[key], 'compatibility must preserve ' + key);
  }
  assert.equal(validateSaveState(adjusted, versions).ok, true);
  const afterFirst = await bytes(path);
  const second = await repo(store).load();
  assert.equal(second.kind, 'VALID');
  if (second.kind === 'VALID') assert.equal(second.revision, '14');
  assert.deepEqual(await bytes(path), afterFirst, 'a repeated load must not write again');

  const current = app(store, () => start);
  assert.equal(unwrap(await current.initialize()).state, 'RUNNING');
  assert.equal(current.read.player().gold, '9880');
  const meta = current.read.commandMetadata();
  assert.equal(meta.nextSeq, '13');
  const purchased = unwrap(await current.dispatch({
    seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'BUY', offerId: 'offer.bait', quantity: '1' },
  }));
  assert.equal(purchased.goldDelta, '-10');
  const afterBuy = await repo(store).load();
  assert.equal(afterBuy.kind, 'VALID');
  if (afterBuy.kind === 'VALID') {
    assert.equal(afterBuy.revision, '15');
    assert.equal((afterBuy.state as GameState).gold, '9870');
    assert.equal((afterBuy.state as GameState).lastClientCommandSeq, '13');
  }
  let wall = start;
  const fishing = app(store, () => wall);
  assert.equal(unwrap(await fishing.initialize()).state, 'RUNNING');
  const fishingMeta = fishing.read.commandMetadata();
  unwrap(await fishing.dispatch({
    seq: fishingMeta.nextSeq, expectedRevision: fishingMeta.revision, command: { type: 'START_FISHING' },
  }));
  unwrap(await fishing.onHide());
  wall += 6000;
  unwrap(await fishing.onShow());
  const fished = await repo(store).load();
  assert.equal(fished.kind, 'VALID');
  if (fished.kind === 'VALID') {
    const state = fished.state as GameState;
    assert.ok(BigInt(state.stats.counts.attempts) > 0n);
    assert.ok(Object.keys(state.reports).length > 0);
    const reopened = app(store, () => wall);
    assert.equal(unwrap(await reopened.initialize()).state, 'RUNNING');
    assert.equal(reopened.read.player().gold, state.gold);
  }
});

test('R4-D04-T02: a failed compatibility checkpoint stays frozen and recovers without asset change', async t => {
  const { path, store } = await copyFixture(t);
  const originalSlot = await readFile(join(path, 'save_slot_0.json'), 'utf8');
  let armed = true;
  const files: FilePort = {
    ...store.files,
    async write(name, text) {
      if (armed && (slots as readonly string[]).includes(name)) {
        armed = false;
        throw new Error('injected compatibility slot write failure');
      }
      await store.files.write(name, text);
    },
  };
  const failed = await repo(store, files).load();
  assert.notEqual(failed.kind, 'VALID');
  assert.equal(await readFile(join(path, 'save_slot_0.json'), 'utf8'), originalSlot);
  const recovered = app(store, () => start);
  assert.equal(unwrap(await recovered.initialize()).state, 'ERROR');
  const result = await recovered.recoverSave({ mode: 'STANDARD' });
  assert.equal(result.outcome, 'RECOVERED_VALID');
  if (result.outcome === 'RECOVERED_VALID') {
    assert.equal(result.save.revision, '14');
    assert.equal((result.save.state as GameState).gold, '9880');
    assert.deepEqual((result.save.state as GameState).ledger, []);
  }
  assert.equal(recovered.read.commandMetadata().runState, 'RUNNING');
  assert.equal(recovered.read.player().gold, '9880');
});

async function negative(t: test.TestContext, limit: number, build: (cfg: ReturnType<typeof commandConfig>) => GameState) {
  const cfg = commandConfig(raw => { raw.inventory.maxLedgerEntries = limit; });
  const state = build(cfg);
  assert.equal(validateSaveState(state, versionsFor(cfg)).ok, false);
  const path = await mkdtemp(join(tmpdir(), 'be009-r4-negative-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const store = await openNodeStore(path);
  await writeState(store, state);
  const before = await bytes(path);
  const loaded = await new ThreeSlotSaveRepository({
    ...store, domain, versions: versionsFor(cfg), newId: randomUUID,
  }).load();
  assert.equal(loaded.kind, 'CORRUPT');
  assert.deepEqual(await bytes(path), before);
}

function recorded(cfg: ReturnType<typeof commandConfig>, count: number, delta: bigint): GameState {
  const state = initializeState(cfg, { playerId: 'review', saveEpoch: 'review.epoch', rootSeed: 42, at: cfg.world.anchorRealMs });
  for (let index = 0; index < count; index += 1) recordGold(state, { config: cfg, reason: 'EVENT', delta });
  return state;
}

test('R4-D04-T03: different-timestamp ledger corruption is not an R1 compatibility checkpoint', async t => {
  await negative(t, 3, cfg => {
    const state = recorded(cfg, 3, 5n);
    state.ledger.forEach((entry, index) => { entry.at = cfg.world.anchorRealMs - 2 + index; });
    state.ledger[2].balanceAfter = (BigInt(state.gold) + 1n).toString();
    return state;
  });
});

test('R4-D04-T04: a same-millisecond error without a dropped gold tail stays corrupt', async t => {
  await negative(t, 2, cfg => {
    const state = recorded(cfg, 2, 5n);
    state.gold = (BigInt(state.gold) + 1n).toString();
    return state;
  });
});

test('R4-D04-T05: a same-millisecond gap that the R1 selection cannot explain stays corrupt', async t => {
  await negative(t, 2, cfg => {
    const state = recorded(cfg, 2, 5n);
    state.gold = (BigInt(state.gold) + 1n).toString();
    state.nextObjectSeq = '4';
    return state;
  });
});

test('R4-D04-T06: a single-entry balance error with no history stays corrupt', async t => {
  await negative(t, 1, cfg => {
    const state = recorded(cfg, 1, 5n);
    state.gold = (BigInt(state.gold) + 1n).toString();
    return state;
  });
});

test('R4-D04-T07: tampering with a retained R1 entry is not accepted as the known trim defect', async t => {
  const { path } = await copyFixture(t);
  const store = await openNodeStore(path);
  const slot = JSON.parse(await readFile(join(path, 'save_slot_0.json'), 'utf8')) as { payload: string };
  const original = JSON.parse(slot.payload) as GameState;
  original.ledger[2].balanceAfter = (BigInt(original.ledger[2].balanceAfter) + 5n).toString();
  const envelope = makeEnvelope(original, '13');
  await writeReadBack(store.files, slots[0], canonicalStringify(envelope));
  await writeMetadata(store.files, domain, historyPath, {
    generation: '1', epoch: original.saveEpoch, revision: '13', candidate: envelope.sha256,
  });
  const before = await bytes(path);
  const loaded = await repo(store).load();
  assert.notEqual(loaded.kind, 'VALID');
  assert.ok(loaded.kind === 'CORRUPT' || loaded.kind === 'FROZEN', loaded.kind);
  assert.deepEqual(await bytes(path), before);
});
