import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { ConfigSnapshot, FilePort, GameState, GoldEntry } from '@idle-fishing/contracts';
import { canonicalStringify } from '@idle-fishing/game-config';
import { createProductionFishingEngine, initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { recordGold } from '../../../packages/game-core/src/engine/gold.ts';
import {
  ThreeSlotSaveRepository, createPersistentGameApplication,
} from '../../../packages/game-application/src/index.ts';
import {
  generationPath, historyPath, makeEnvelope, slots, transactionPath, writeMetadata, writeReadBack,
} from '../../../packages/game-application/src/save-format.ts';
import { validateSaveState } from '../../../packages/game-application/src/save-validation.ts';
import { commandConfig, expectCommand, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { focusedEventConfig, nextTerminal, runSettlement, terminalState } from '../be-007/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const domain = 'legacy-ledger-tests';
const start = commandConfig().world.anchorRealMs;
const owner = { isDestroyed: () => false };

function legacyConfig(limit = 3): ConfigSnapshot {
  return commandConfig(raw => { raw.inventory.maxLedgerEntries = limit; });
}

function legacyState(config: ConfigSnapshot, options: { entries?: number; nextSeq?: string } = {}): GameState {
  // Generate without trimming, then apply the exact R1 comparator once; the
  // R3-compliant recordGold would otherwise keep the true closing suffix.
  const generation = commandConfig(raw => { raw.inventory.maxLedgerEntries = 1000; });
  const state = initializeState(generation, { playerId: 'legacy', saveEpoch: 'legacy.epoch', rootSeed: 42, at: start });
  if (options.nextSeq !== undefined) state.nextObjectSeq = options.nextSeq;
  for (let index = 0; index < (options.entries ?? 12); index += 1) {
    recordGold(state, { config: generation, reason: 'EVENT', delta: 1n });
  }
  applyLegacyTrim(state, config);
  return state;
}

/** Exact R1 comparator: timestamp, then lexicographic entry id. */
function applyLegacyTrim(state: GameState, config: ConfigSnapshot): void {
  const limit = config.inventory.maxLedgerEntries;
  if (state.ledger.length > limit) {
    state.ledger.sort((a, b) => a.at - b.at || (a.id === b.id ? 0 : a.id < b.id ? -1 : 1));
    state.ledger.splice(0, state.ledger.length - limit);
  }
}

async function fixture(t: test.TestContext): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), 'be009-legacy-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}

function repository(store: Awaited<ReturnType<typeof openNodeStore>>, config: ConfigSnapshot,
  files: FilePort = store.files): ThreeSlotSaveRepository {
  return new ThreeSlotSaveRepository({
    ...store, files, domain, versions: versionsFor(config), newId: randomUUID,
  });
}

async function writeLegacySave(
  store: Awaited<ReturnType<typeof openNodeStore>>, state: GameState, revision = '1', slot = 0,
): Promise<string> {
  await writeMetadata(store.files, domain, generationPath, { generation: '1', epoch: state.saveEpoch, retired: [] });
  const envelope = makeEnvelope(state, revision);
  await writeReadBack(store.files, slots[slot], canonicalStringify(envelope));
  await writeMetadata(store.files, domain, historyPath, {
    generation: '1', epoch: state.saveEpoch, revision, candidate: envelope.sha256,
  });
  return envelope.sha256;
}

async function digestFiles(path: string): Promise<string> {
  const names = (await readdir(path)).sort();
  const lines: string[] = [];
  for (const name of names) {
    const hash = createHash('sha256').update(await readFile(join(path, name))).digest('hex');
    lines.push(`${hash}  ${name}`);
  }
  return lines.join('\n');
}

test('LEGACY-R3-01: original twelve same-millisecond buys load and persist a strict checkpoint', async t => {
  const path = await fixture(t);
  const store = await openNodeStore(path);
  const config = legacyConfig(3);
  const state = legacyState(config, { entries: 12 });
  assert.equal(state.ledger.length, 3);
  assert.equal(state.ledger[2].balanceAfter !== state.gold, true);
  await writeLegacySave(store, state);
  const repo = repository(store, config);
  const loaded = await repo.load();
  assert.equal(loaded.kind, 'VALID');
  if (loaded.kind !== 'VALID') return;
  const upgraded = loaded.state as GameState;
  assert.equal(loaded.revision, '2');
  assert.equal(upgraded.gold, state.gold);
  assert.equal(upgraded.ledger.length, 0);
  assert.equal(validateSaveState(upgraded, versionsFor(config)).ok, true);
  const stable = await digestFiles(path);
  const again = await repository(store, config).load();
  assert.equal(again.kind, 'VALID');
  assert.equal(again.kind === 'VALID' ? again.revision : null, '2');
  assert.equal(await digestFiles(path), stable, 'second load must not rewrite the compatible save');
});

test('LEGACY-R3-02: same-millisecond 9->10 keeps the verifiable closing suffix', async t => {
  const path = await fixture(t);
  const store = await openNodeStore(path);
  const config = legacyConfig(3);
  const state = legacyState(config, { entries: 5, nextSeq: '8' });
  assert.deepEqual(state.ledger.map(entry => entry.id), ['legacy.epoch:gold:12', 'legacy.epoch:gold:8', 'legacy.epoch:gold:9']);
  await writeLegacySave(store, state);
  const loaded = await repository(store, config).load();
  assert.equal(loaded.kind, 'VALID');
  if (loaded.kind !== 'VALID') return;
  assert.deepEqual((loaded.state as GameState).ledger.map(entry => entry.id), ['legacy.epoch:gold:12']);
  assert.equal((loaded.state as GameState).ledger[0].balanceAfter, state.gold);
});

test('LEGACY-R3-03: same-millisecond 99->100 keeps the verifiable closing suffix', async t => {
  const path = await fixture(t);
  const store = await openNodeStore(path);
  const config = legacyConfig(3);
  const state = legacyState(config, { entries: 5, nextSeq: '98' });
  assert.deepEqual(state.ledger.map(entry => entry.id), ['legacy.epoch:gold:102', 'legacy.epoch:gold:98', 'legacy.epoch:gold:99']);
  await writeLegacySave(store, state);
  const loaded = await repository(store, config).load();
  assert.equal(loaded.kind, 'VALID');
  if (loaded.kind !== 'VALID') return;
  assert.deepEqual((loaded.state as GameState).ledger.map(entry => entry.id), ['legacy.epoch:gold:102']);
  assert.equal((loaded.state as GameState).ledger[0].balanceAfter, state.gold);
});

test('LEGACY-R3-04: an R1-sorted same-millisecond order is rebuilt without dropping detail', async t => {
  const path = await fixture(t);
  const store = await openNodeStore(path);
  const config = legacyConfig(3);
  const generation = commandConfig(raw => { raw.inventory.maxLedgerEntries = 1000; });
  const state = initializeState(generation, { playerId: 'legacy', saveEpoch: 'legacy.epoch', rootSeed: 42, at: start });
  state.nextObjectSeq = '8';
  const older = recordGold(state, { config: generation, reason: 'EVENT', delta: 1n });
  older.at = start - 1;
  const sameMsIds: string[] = [];
  for (let index = 0; index < 3; index += 1) {
    sameMsIds.push(recordGold(state, { config: generation, reason: 'EVENT', delta: 1n }).id);
  }
  applyLegacyTrim(state, config);
  // The real R1 comparator keeps the same set but stores it in string order.
  assert.deepEqual(state.ledger.map(entry => entry.id), [sameMsIds[1], sameMsIds[2], sameMsIds[0]]);
  await writeLegacySave(store, state);
  const loaded = await repository(store, config).load();
  assert.equal(loaded.kind, 'VALID');
  if (loaded.kind !== 'VALID') return;
  assert.deepEqual((loaded.state as GameState).ledger.map(entry => entry.id), sameMsIds);
  assert.equal((loaded.state as GameState).ledger.length, 3);
  assert.equal((loaded.state as GameState).gold, state.gold);
});

test('LEGACY-R3-04b: an arbitrary hand-reversed order is not an R1 compatibility shape', async t => {
  const path = await fixture(t);
  const store = await openNodeStore(path);
  const config = legacyConfig(5);
  const state = legacyState(config, { entries: 5 });
  state.ledger.reverse();
  await writeLegacySave(store, state);
  const before = await digestFiles(path);
  const loaded = await repository(store, config).load();
  assert.equal(loaded.kind, 'CORRUPT');
  assert.equal(await digestFiles(path), before);
});

test('LEGACY-R3-05: a legal continuous save is never rewritten', async t => {
  const path = await fixture(t);
  const store = await openNodeStore(path);
  const config = legacyConfig(3);
  const state = legacyState(config, { entries: 3 });
  await writeLegacySave(store, state);
  const before = await digestFiles(path);
  const loaded = await repository(store, config).load();
  assert.equal(loaded.kind, 'VALID');
  assert.equal(loaded.kind === 'VALID' ? loaded.revision : null, '1');
  assert.equal(await digestFiles(path), before);
});

for (const fault of ['slot', 'history', 'clear'] as const) {
  test(`LEGACY-R3-06: compat ${fault} failure stays frozen and recovers without asset change`, async t => {
    const path = await fixture(t);
    const store = await openNodeStore(path);
    const config = legacyConfig(3);
    const state = legacyState(config, { entries: 12 });
    await writeLegacySave(store, state);
    let fail = true;
    const failing: FilePort = {
      ...store.files,
      async write(name, text) {
        if (fail && fault === 'slot' && (slots as readonly string[]).includes(name)) throw new Error('compat slot failure');
        if (fail && fault === 'history' && name === historyPath) throw new Error('compat history failure');
        await store.files.write(name, text);
      },
      async remove(name) {
        if (fail && fault === 'clear' && name === transactionPath) throw new Error('compat clear failure');
        await store.files.remove(name);
      },
    };
    const first = await repository(store, config, failing).load();
    assert.equal(first.kind, 'FROZEN');
    fail = false;
    const reopened = await repository(store, config).load();
    assert.equal(reopened.kind === 'FROZEN' ? reopened.reason : reopened.kind, 'PENDING_RECOVERY_REQUIRED');
    const recovered = await repository(store, config).recover({ owner, mode: 'STANDARD' });
    assert.equal(recovered.outcome, 'RECOVERED_VALID');
    if (recovered.outcome !== 'RECOVERED_VALID') return;
    assert.equal(recovered.save.kind, 'VALID');
    assert.equal((recovered.save.state as GameState).gold, state.gold);
    assert.equal(validateSaveState(recovered.save.state as GameState, versionsFor(config)).ok, true);
    assert.equal((recovered.save.state as GameState).ledger.length, 0);
    assert.equal(await store.files.read(transactionPath), null);
  });
}

test('LEGACY-R3-07: pending legacy candidate binds history hash and recovers strictly', async t => {
  const path = await fixture(t);
  const store = await openNodeStore(path);
  const config = legacyConfig(3);
  const state = legacyState(config, { entries: 12 });
  await writeLegacySave(store, state, '1', 0);
  const second = legacyState(config, { entries: 12 });
  const envelope = makeEnvelope(second, '2');
  await writeReadBack(store.files, slots[1], canonicalStringify(envelope));
  await writeMetadata(store.files, domain, transactionPath, {
    generation: '1', epoch: second.saveEpoch, expectedRevision: '1', targetRevision: '2',
    slot: 1, candidate: envelope.sha256, requiresWriteVerification: true,
  });
  const pending = await repository(store, config).load();
  assert.equal(pending.kind === 'FROZEN' ? pending.reason : pending.kind, 'PENDING_RECOVERY_REQUIRED');
  const recovered = await repository(store, config).recover({ owner, mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'RECOVERED_VALID');
  if (recovered.outcome !== 'RECOVERED_VALID') return;
  assert.equal((recovered.save.state as GameState).gold, state.gold);
  assert.equal(validateSaveState(recovered.save.state as GameState, versionsFor(config)).ok, true);
  assert.equal((recovered.save.state as GameState).ledger.length, 0);
});

test('LEGACY-R3-08: a fresh candidate with a broken ledger or tampered tail is rejected', async t => {
  const path = await fixture(t);
  const store = await openNodeStore(path);
  const config = legacyConfig(50);
  const state = initializeState(config, { playerId: 'new', saveEpoch: 'new.epoch', rootSeed: 42, at: start });
  recordGold(state, { config, reason: 'EVENT', delta: 5n });
  const repo = repository(store, config);
  unwrap(await repo.beginEpoch(state.saveEpoch));
  assert.equal((await repo.commit(state, null)).kind, 'COMMITTED');
  const before = await digestFiles(path);
  const broken = structuredClone(state);
  broken.ledger.push({ ...state.ledger[0], id: `${state.saveEpoch}:gold:99`, delta: '2', balanceAfter: '999' });
  assert.equal((await repository(store, config).commit(broken, '1')).kind, 'FAILED');
  const tampered = structuredClone(state);
  tampered.ledger[0].balanceAfter = (BigInt(tampered.ledger[0].balanceAfter) + 1n).toString();
  assert.equal((await repository(store, config).commit(tampered, '1')).kind, 'FAILED');
  assert.equal(await digestFiles(path), before);
});

test('LEGACY-R3-09: unrecognized illegal shapes never pass the compatibility entry', async t => {
  const path = await fixture(t);
  const store = await openNodeStore(path);
  const config = legacyConfig(3);
  const state = legacyState(config, { entries: 12 });
  const nonMonotonic = structuredClone(state);
  nonMonotonic.ledger = [state.ledger[1], state.ledger[0], state.ledger[2]];
  nonMonotonic.ledger[0].at += 10;
  await writeLegacySave(store, nonMonotonic);
  assert.equal((await repository(store, config).load()).kind, 'CORRUPT');

  const path2 = await fixture(t);
  const store2 = await openNodeStore(path2);
  const foreignId = structuredClone(state);
  foreignId.ledger[0].id = 'foreign-gold-entry';
  await writeLegacySave(store2, foreignId);
  assert.equal((await repository(store2, config).load()).kind, 'CORRUPT');
});

test('LEGACY-R3-10: dropped automatic-sale detail cannot silently unprotect an archive', async t => {
  const config = focusedEventConfig([], raw => { raw.inventory.maxLedgerEntries = 3; });
  const versions = versionsFor(config);
  const first = runSettlement(terminalState(config, { outcome: 'SUCCESS', weightG: 100 }), config).state;
  const second = runSettlement(nextTerminal(config, first, { outcome: 'SUCCESS', weightG: 100 }), config).state;
  const archive = Object.values(second.archives).find(item =>
    Object.values(item.flags).every(flag => !flag));
  assert.ok(archive);
  const sold = expectCommand(second, config, { type: 'SELL_FISH', fishIds: [archive.fish.id], confirmProtected: false }).state;
  sold.recentSettlements = sold.recentSettlements.filter(item => item.fishId !== archive.fish.id);
  sold.recordHistory = sold.recordHistory.filter(item => item.archiveId !== archive.id);
  for (const [id, entry] of Object.entries(sold.discoveryLog)) {
    if (entry.archiveId === archive.id) delete sold.discoveryLog[id];
  }
  assert.equal(validateSaveState(sold, versions).ok, true);
  const path = await fixture(t);
  const store = await openNodeStore(path);
  const crafted: GoldEntry[] = [1, 2, 3].map((balance, index) => index === 0
    ? {
        id: `${sold.saveEpoch}:gold:7`, at: sold.cursorMs, delta: '0', balanceAfter: String(balance),
        configVersion: config.version.configVersion, reason: 'AUTO_SALE' as const,
        autoSale: { origin: 'NEW_CATCH' as const, fishId: archive.fish.id },
      }
    : {
        id: `${sold.saveEpoch}:gold:${7 + index}`, at: sold.cursorMs, delta: '0', balanceAfter: String(balance),
        configVersion: config.version.configVersion, reason: 'EVENT' as const,
      });
  sold.ledger = crafted;
  await writeLegacySave(store, sold);
  assert.equal((await repository(store, config).load()).kind, 'CORRUPT',
    'clearing the only ledger reference to an otherwise unprotected archive must be refused');
});

test('LEGACY-R3-11: an application opens the compatible save and keeps buying, saving and reopening', async t => {
  const path = await fixture(t);
  const store = await openNodeStore(path);
  const config = legacyConfig(3);
  const state = legacyState(config, { entries: 12 });
  await writeLegacySave(store, state);
  const app = createPersistentGameApplication({
    storage: store, storageDomain: domain, versions: versionsFor(config), engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => start, monotonicNowMs: () => 0 },
  });
  assert.equal(unwrap(await app.initialize()).state, 'RUNNING');
  assert.equal(app.read.player().gold, state.gold);
  for (let index = 0; index < 5; index += 1) {
    const meta = app.read.commandMetadata();
    unwrap(await app.dispatch({
      seq: meta.nextSeq, expectedRevision: meta.revision,
      command: { type: 'BUY', offerId: 'offer.bait', quantity: '1' },
    }));
  }
  assert.ok(BigInt(app.read.player().gold) < BigInt(state.gold));
  const physical = await repository(store, config).load();
  assert.equal(physical.kind, 'VALID');
  if (physical.kind !== 'VALID') return;
  assert.equal(validateSaveState(physical.state as GameState, versionsFor(config)).ok, true);
  assert.equal((physical.state as GameState).ledger.length, 3);
  const reopened = createPersistentGameApplication({
    storage: store, storageDomain: domain, versions: versionsFor(config), engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => start, monotonicNowMs: () => 0 },
  });
  assert.equal(unwrap(await reopened.initialize()).state, 'RUNNING');
  assert.equal(reopened.read.player().gold, app.read.player().gold);
});
