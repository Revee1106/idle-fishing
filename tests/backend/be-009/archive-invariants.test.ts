import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import type { GameState } from '@idle-fishing/contracts';
import {
  focusedEventConfig, nextTerminal, runSettlement, terminalState,
} from '../be-007/fixtures.ts';
import { expectCommand, versionsFor } from '../be-008/fixtures.ts';
import {
  ThreeSlotSaveRepository, validateSaveState,
} from '../../../packages/game-application/src/index.ts';
import { makeEnvelope, slots, transactionPath, writeMetadata } from '../../../packages/game-application/src/save-format.ts';
import { openNodeStore } from './node-store.ts';

type Store = Awaited<ReturnType<typeof openNodeStore>>;
const owner = { isDestroyed: () => false };

async function bytes(dir: string): Promise<[string, string][]> {
  const names = (await readdir(dir)).sort();
  return Promise.all(names.map(async name => [name, createHash('sha256').update(await readFile(join(dir, name))).digest('hex')] as [string, string]));
}

async function fixture(t: TestContext) {
  const path = await mkdtemp(join(tmpdir(), 'be009-archive-invariants-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  return { path, store: await openNodeStore(path) };
}

function repository(store: Store, cfg: ReturnType<typeof focusedEventConfig>, domain = 'archive-invariants') {
  return new ThreeSlotSaveRepository({ ...store, domain, versions: versionsFor(cfg), newId: randomUUID });
}

function soldImportantState(cfg: ReturnType<typeof focusedEventConfig>) {
  const first = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg).state;
  const second = runSettlement(nextTerminal(cfg, first, { outcome: 'SUCCESS', weightG: 100 }), cfg).state;
  const archive = Object.values(second.archives).find(value => !Object.values(value.flags).some(Boolean));
  assert.ok(archive);
  const sold = expectCommand(second, cfg, {
    type: 'SELL_FISH', fishIds: [archive.fish.id], confirmProtected: false,
  }).state;
  sold.recentSettlements = sold.recentSettlements.filter(entry => entry.fishId !== archive.fish.id);
  sold.archives[archive.id].importantEventIds = ['event.extra.gold'];
  sold.archives[archive.id].acquiredSpecialRodIds = [];
  return { state: sold, archive: sold.archives[archive.id] };
}

async function bootstrap(t: TestContext, cfg: ReturnType<typeof focusedEventConfig>, mutate?: (state: GameState) => void) {
  const { path, store } = await fixture(t);
  const { state, archive } = soldImportantState(cfg);
  mutate?.(state);
  const writer = repository(store, cfg);
  assert.equal((await writer.beginEpoch(state.saveEpoch)).ok, true);
  assert.equal((await writer.commit(state, null)).kind, 'COMMITTED');
  return { path, store, archiveId: archive.id, original: state };
}

const cfg = focusedEventConfig(['event.extra.gold'], raw => { raw.probability.extraCap = 1; });

const illegal: [string, (state: GameState, id: string) => void][] = [
  ['clear important links', (state, id) => { state.archives[id].importantEventIds = []; }],
  ['replace important event ID', (state, id) => { state.archives[id].importantEventIds = ['event.extra.dup']; }],
  ['drop important association field', (state, id) => { delete state.archives[id].importantEventIds; }],
  ['drop acquired rod association', (state, id) => { delete state.archives[id].acquiredSpecialRodIds; }],
  ['replace acquired rod association', (state, id) => { state.archives[id].acquiredSpecialRodIds = ['rod.special']; }],
  ['drop permanent archive', (state, id) => { delete state.archives[id]; }],
  ['rewrite immutable cast fact', (state, id) => { state.archives[id].cast.requiredLineM += 1; }],
  ['rewrite immutable archive fact', (state, id) => { state.archives[id].rarityAtCatch = 'RARE'; }],
];

for (const [label, change] of illegal) {
  test(`ARCHIVE-INV-T01 adjacent transaction rejects: ${label}`, async t => {
    const { path, store, archiveId } = await bootstrap(t, cfg);
    const loaded = await repository(store, cfg).load();
    assert.equal(loaded.kind, 'VALID');
    const candidate = structuredClone(loaded.state as GameState);
    change(candidate, archiveId);
    assert.equal(validateSaveState(candidate, versionsFor(cfg)).ok, true, 'the illegal candidate is structurally valid');
    const before = await bytes(path);
    const result = await repository(store, cfg).commit(candidate, loaded.revision);
    assert.equal(result.kind, 'FAILED');
    assert.deepEqual(await bytes(path), before);
    const reopened = await repository(store, cfg).load();
    assert.equal(reopened.kind, 'VALID');
    assert.equal(reopened.revision, '1');
    assert.equal((reopened.state as GameState).archives[archiveId].importantEventIds?.[0], 'event.extra.gold');
  });
}

test('ARCHIVE-INV-T02 the permanent first/record archive cannot be deleted by dropping its references', async t => {
  const { path, store } = await bootstrap(t, cfg);
  const loaded = await repository(store, cfg).load();
  assert.equal(loaded.kind, 'VALID');
  const state = loaded.state as GameState;
  const firstArchive = Object.entries(state.archives)
    .find(([, archive]) => archive.flags.firstSpecies)?.[0];
  assert.ok(firstArchive);
  const soldFirst = expectCommand(state, cfg, {
    type: 'SELL_FISH', fishIds: [state.archives[firstArchive].fish.id], confirmProtected: true,
  }).state;
  const candidate = structuredClone(soldFirst);
  delete candidate.archives[firstArchive];
  candidate.recordHistory = candidate.recordHistory.filter(entry => entry.archiveId !== firstArchive);
  candidate.stats.bySpecies = {};
  candidate.stats.byRegionSpecies = {};
  candidate.records = {};
  assert.equal(validateSaveState(candidate, versionsFor(cfg)).ok, true);
  const before = await bytes(path);
  assert.equal((await repository(store, cfg).commit(candidate, loaded.revision)).kind, 'FAILED');
  assert.deepEqual(await bytes(path), before);
});

test('ARCHIVE-INV-T03 an UNKNOWN archive cannot be filled with empty arrays and then deleted', async t => {
  const { store, archiveId } = await bootstrap(t, cfg, state => {
    delete state.archives[archiveIdFor(state)].importantEventIds;
    delete state.archives[archiveIdFor(state)].acquiredSpecialRodIds;
  });
  const loaded = await repository(store, cfg).load();
  assert.equal(loaded.kind, 'VALID');
  const candidate = structuredClone(loaded.state) as GameState;
  candidate.archives[archiveId].importantEventIds = [];
  candidate.archives[archiveId].acquiredSpecialRodIds = [];
  delete candidate.archives[archiveId];
  assert.equal(validateSaveState(candidate, versionsFor(cfg)).ok, true);
  assert.equal((await repository(store, cfg).commit(candidate, loaded.revision)).kind, 'FAILED');
});

function archiveIdFor(state: GameState): string {
  return Object.keys(state.archives).find(key => key.endsWith(':archive:2'))!;
}

test('ARCHIVE-INV-T04 a discovery reference is append-only and cannot be removed to free its archive', async t => {
  const discoveryConfig = focusedEventConfig([], raw => {
    raw.discoveries['discovery.auto'] = {
      id: 'discovery.auto', hidden: false, condition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '2' },
      unlockRegionIds: [], unlockPositionIds: [], logKey: 'log.auto',
    };
  });
  const first = runSettlement(terminalState(discoveryConfig, { outcome: 'SUCCESS', weightG: 100 }), discoveryConfig).state;
  const second = runSettlement(nextTerminal(discoveryConfig, first, { outcome: 'SUCCESS', weightG: 100 }), discoveryConfig).state;
  assert.ok(second.discoveries.includes('discovery.auto'));
  const archive = Object.values(second.archives).find(value => second.discoveryLog['discovery.auto'].archiveId === value.id);
  assert.ok(archive);
  assert.deepEqual(archive.importantEventIds, []);
  assert.deepEqual(archive.acquiredSpecialRodIds, []);
  const sold = expectCommand(second, discoveryConfig, {
    type: 'SELL_FISH', fishIds: [archive.fish.id], confirmProtected: false,
  }).state;
  sold.recentSettlements = sold.recentSettlements.filter(entry => entry.fishId !== archive.fish.id);
  const { path, store } = await fixture(t);
  const writer = repository(store, discoveryConfig, 'discovery-inv');
  assert.equal((await writer.beginEpoch(sold.saveEpoch)).ok, true);
  assert.equal((await writer.commit(sold, null)).kind, 'COMMITTED');
  const loaded = await repository(store, discoveryConfig, 'discovery-inv').load();
  assert.equal(loaded.kind, 'VALID');
  const candidate = structuredClone(loaded.state) as GameState;
  delete candidate.discoveryLog['discovery.auto'];
  delete candidate.archives[archive.id];
  candidate.discoveries = candidate.discoveries.filter(id => id !== 'discovery.auto');
  candidate.claims = candidate.claims.filter(key => key !== JSON.stringify(['discovery', 'discovery.auto']));
  assert.equal(validateSaveState(candidate, versionsFor(discoveryConfig)).ok, true);
  const before = await bytes(path);
  assert.equal((await repository(store, discoveryConfig, 'discovery-inv').commit(candidate, loaded.revision)).kind, 'FAILED');
  assert.deepEqual(await bytes(path), before);
});

test('ARCHIVE-INV-T05 the adjacent transition still allows a genuine ordinary sale and trim', async t => {
  const { store, archiveId } = await bootstrap(t, cfg, state => {
    state.archives[archiveIdFor(state)].importantEventIds = [];
  });
  const loaded = await repository(store, cfg).load();
  assert.equal(loaded.kind, 'VALID');
  const candidate = structuredClone(loaded.state) as GameState;
  delete candidate.archives[archiveId];
  assert.equal(validateSaveState(candidate, versionsFor(cfg)).ok, true);
  assert.equal((await repository(store, cfg).commit(candidate, loaded.revision)).kind, 'COMMITTED');
  const reopened = await repository(store, cfg).load();
  assert.equal(reopened.kind, 'VALID');
  assert.equal((reopened.state as GameState).archives[archiveId], undefined);
});

test('ARCHIVE-INV-T06 an illegal candidate inside a pending recovery is rejected without writes', async t => {
  const { path, store, archiveId } = await bootstrap(t, cfg);
  const loaded = await repository(store, cfg).load();
  assert.equal(loaded.kind, 'VALID');
  const state = loaded.state as GameState;
  const source = repository(store, cfg);
  const sourceLoad = await source.load();
  assert.equal(sourceLoad.kind, 'VALID');
  const identity = source.identityFor(sourceLoad);
  assert.ok(identity);
  const mutated = structuredClone(state);
  delete mutated.archives[archiveId];
  mutated.stateRevision = '1';
  const envelope = makeEnvelope(mutated, '2');
  await store.files.write(slots[1], JSON.stringify(envelope));
  await writeMetadata(store.files, 'archive-invariants', transactionPath, {
    ...identity, expectedRevision: '1', targetRevision: '2', slot: 1,
    candidate: envelope.sha256, requiresWriteVerification: true,
  });
  const before = await bytes(path);
  const frozen = await repository(store, cfg).load();
  assert.equal(frozen.kind, 'FROZEN');
  const recovered = await repository(store, cfg).recover({ owner, mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'FAILED');
  assert.deepEqual(await bytes(path), before);
});
