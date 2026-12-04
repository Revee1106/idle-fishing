import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { CatchArchive, GameState, VersionResolver } from '@idle-fishing/contracts';
import {
  focusedEventConfig, nextTerminal, runSettlement, terminalState, unwrap as engineUnwrap, versionsFor as engineVersions,
} from '../be-007/fixtures.ts';
import { migrateConfiguration } from '../../../packages/game-application/src/save-migration.ts';
import { trimSaveHistory } from '../../../packages/game-application/src/save-retention.ts';
import { ThreeSlotSaveRepository, createReadApi, validateSaveState } from '../../../packages/game-application/src/index.ts';
import { createPersistentGameApplication } from '../../../packages/game-application/src/index.ts';
import { createProductionFishingEngine } from '../../../packages/game-core/src/engine/index.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

function onlyArchive(state: GameState): CatchArchive {
  const archives = Object.values(state.archives);
  assert.equal(archives.length, 1);
  return archives[0];
}

test('ARCHIVE-T01: a fresh one-time EXTRA event records its stable id in the same settlement candidate', () => {
  const cfg = focusedEventConfig(['event.extra.gold'], raw => { raw.probability.extraCap = 1; });
  const data = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  const archive = onlyArchive(data.state);
  assert.deepEqual(archive.importantEventIds, ['event.extra.gold']);
  assert.deepEqual(data.settlement.eventIds, ['event.extra.gold']);
  assert.ok(data.state.claims.includes(JSON.stringify(['event', 'claim.extra.gold'])));

  const second = runSettlement(nextTerminal(cfg, data.state, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  const archives = Object.values(second.state.archives)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  assert.equal(archives.length, 2);
  assert.deepEqual(archives[1].importantEventIds, [], 'a consumed one-time event is not an important fact again');
  assert.deepEqual(second.settlement.eventIds, []);
});

test('ARCHIVE-T02: repeatable gold/bait events alone leave a confirmed empty association', () => {
  const cfg = focusedEventConfig([], raw => {
    raw.probability.extraCap = 1;
    raw.events['event.extra.repeat'] = {
      id: 'event.extra.repeat', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
      eligibility: { type: 'ALL', children: [] }, chance: 1, rewardId: 'reward.gold',
    };
  });
  const data = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  assert.deepEqual(data.settlement.eventIds, ['event.extra.repeat']);
  assert.deepEqual(onlyArchive(data.state).importantEventIds, []);
});

test('ARCHIVE-T03: a special rod actually granted by an event marks it; a duplicate conversion does not', () => {
  const cfg = focusedEventConfig(['event.extra.dup'], raw => { raw.probability.extraCap = 1; });
  const first = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  assert.ok(first.state.ownedRods.includes('rod.special'));
  assert.deepEqual(onlyArchive(first.state).importantEventIds, ['event.extra.dup']);

  const second = runSettlement(nextTerminal(cfg, first.state, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  const archives = Object.values(second.state.archives).sort((a, b) => (a.id < b.id ? -1 : 1));
  assert.deepEqual(archives[1].importantEventIds, [], 'the duplicate conversion is not a special rod acquisition');
});

test('ARCHIVE-T04: discoveries keep both the authoritative log reference and the real event attribution', () => {
  const cfg = focusedEventConfig([], raw => {
    raw.probability.extraCap = 1;
    raw.rewards['reward.hidden'] = { id: 'reward.hidden', items: [{ type: 'DISCOVERY', discoveryId: 'discovery.hidden' }] };
    raw.discoveries['discovery.hidden'] = {
      id: 'discovery.hidden', hidden: true, condition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '999' },
      unlockRegionIds: [], unlockPositionIds: ['position.pond.shore'], logKey: 'log.hidden',
    };
    raw.events['event.extra.hidden'] = {
      id: 'event.extra.hidden', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
      eligibility: { type: 'ALL', children: [] }, chance: 1, rewardId: 'reward.hidden',
    };
  });
  const data = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  const archive = onlyArchive(data.state);
  assert.ok(data.state.discoveries.includes('discovery.hidden'));
  assert.equal(data.state.discoveryLog['discovery.hidden'].archiveId, archive.id);
  assert.deepEqual(archive.importantEventIds, ['event.extra.hidden']);
  assert.ok(data.state.discoveredPositions.includes('position.pond.shore'));
});

test('ARCHIVE-T05: repeated and non-capture outcomes never create false capture archives', () => {
  const cfg = focusedEventConfig(['event.extra.gold', 'event.replacement'], raw => { raw.probability.extraCap = 1; });
  const replacement = runSettlement(terminalState(cfg, { outcome: 'REPLACEMENT', replacementEventId: 'event.replacement' }), cfg);
  assert.deepEqual(Object.keys(replacement.state.archives), []);
  const failure = runSettlement(terminalState(cfg, { outcome: 'FAILURE', failure: 'HOOK' }), cfg);
  assert.deepEqual(Object.keys(failure.state.archives), []);
  const empty = runSettlement(terminalState(cfg, { outcome: 'EMPTY' }), cfg);
  assert.deepEqual(Object.keys(empty.state.archives), []);
});

test('ARCHIVE-T06: multiple important events are de-duplicated and stably sorted', () => {
  const cfg = focusedEventConfig([], raw => {
    raw.probability.extraCap = 1;
    for (const id of ['event.extra.zed', 'event.extra.alpha']) {
      raw.events[id] = {
        id, category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
        eligibility: { type: 'ALL', children: [] }, chance: 1, rewardId: 'reward.gold', claimKey: `claim.${id}`,
      };
    }
  });
  const state = terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 });
  state.rng = { algorithm: 'XOSHIRO128SS_V1', streams: { ...state.rng.streams, 'personal-event': [1, 2, 3, 4] } };
  const data = runSettlement(state, cfg);
  assert.deepEqual(data.settlement.eventIds, ['event.extra.alpha', 'event.extra.zed']);
  assert.deepEqual(onlyArchive(data.state).importantEventIds, ['event.extra.alpha', 'event.extra.zed']);
});

test('ARCHIVE-T07: historical archives with a missing field stay UNKNOWN while invalid associations are rejected', () => {
  const cfg = focusedEventConfig(['event.extra.gold'], raw => { raw.probability.extraCap = 1; });
  const data = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  const versions = engineVersions(cfg);
  assert.equal(validateSaveState(data.state, versions).ok, true);
  const archive = onlyArchive(data.state);
  delete archive.importantEventIds;
  assert.equal(validateSaveState(data.state, versions).ok, true, 'missing field remains a valid old archive');
  for (const invalid of [[''], ['a', 'a'], ['ok', '']]) {
    const broken = structuredClone(data.state);
    Object.values(broken.archives)[0].importantEventIds = invalid;
    assert.equal(validateSaveState(broken, versions).ok, false, JSON.stringify(invalid));
  }
  const textual = structuredClone(data.state) as unknown as { archives: Record<string, Record<string, unknown>> };
  textual.archives[archive.id].importantEventIds = 'event.extra.gold';
  assert.equal(validateSaveState(textual as unknown as GameState, versions).ok, false);
});

test('ARCHIVE-T08: old-file load and save keep the missing field and conservative retention', async () => {
  const cfg = focusedEventConfig(['event.extra.gold'], raw => { raw.probability.extraCap = 1; });
  const data = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  const state = data.state;
  delete onlyArchive(state).importantEventIds;
  const versions = engineVersions(cfg);
  const files = new Map<string, string>();
  const repo = (domain = 'archive-old') => new ThreeSlotSaveRepository({
    domain, versions, newId: randomUUID,
    files: {
      read: async path => files.get(path) ?? null,
      write: async (path, text) => { files.set(path, text); },
      remove: async path => { files.delete(path); },
      list: async () => [...files.keys()],
    },
    lock: { run: async (_domain, task) => task() },
  });
  const writer = repo();
  engineUnwrap(await writer.beginEpoch(state.saveEpoch));
  assert.equal((await writer.commit(state, null)).kind, 'COMMITTED');
  const loaded = await repo().load();
  assert.equal(loaded.kind, 'VALID');
  const reloaded = loaded.state as GameState;
  assert.equal(Object.values(reloaded.archives)[0].importantEventIds, undefined);
  // A real save of the loaded old snapshot keeps the UNKNOWN semantics.
  assert.equal((await repo().commit({ ...reloaded, stateRevision: '1' }, '1')).kind, 'COMMITTED');
  const loadedAgain = await repo().load();
  assert.equal(loadedAgain.kind, 'VALID');
  const again = loadedAgain.state as GameState;
  assert.equal(Object.values(again.archives)[0].importantEventIds, undefined);
  // The archive is not a live/report/record/reference holder, yet UNKNOWN keeps it.
  for (const fish of Object.values(again.fish)) delete again.fish[fish.id];
  trimSaveHistory(again, cfg);
  assert.equal(Object.keys(again.archives).length, 1);
  assert.equal(validateSaveState(again, versions).ok, true);
});

test('ARCHIVE-T09: ordinary sold archives stay bounded across many captures while important history survives', () => {
  const cfg = focusedEventConfig(['event.extra.gold'], raw => {
    raw.probability.extraCap = 1;
    raw.inventory.maxRecentSettlements = 2;
    raw.inventory.maxLedgerEntries = 2;
    raw.warehouse[raw.initial.warehouseTierId].capacity = 1;
    raw.events['event.extra.late'] = {
      id: 'event.extra.late', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
      eligibility: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '3' },
      chance: 1, rewardId: 'reward.gold', claimKey: 'claim.late',
    };
  });
  let state = terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 });
  state.fishing.policies.overflow = 'SELL_NEW';
  for (let step = 0; step < 10; step += 1) {
    state = runSettlement(state, cfg).state;
    trimSaveHistory(state, cfg);
    if (step < 9) state = nextTerminal(cfg, state, { outcome: 'SUCCESS', weightG: 100 });
  }
  assert.ok(Object.keys(state.archives).length <= 6, JSON.stringify(Object.keys(state.archives)));
  assert.ok(state.archives['test.epoch:archive:1'], 'the held first capture remains');
  assert.deepEqual(state.archives['test.epoch:archive:1'].importantEventIds, ['event.extra.gold']);
  assert.ok(state.archives['test.epoch:archive:4'], 'the one-time late event archive survives trimming');
  assert.deepEqual(state.archives['test.epoch:archive:4'].importantEventIds, ['event.extra.late']);
  assert.equal(state.archives['test.epoch:archive:2'], undefined);
  assert.equal(state.archives['test.epoch:archive:3'], undefined);
  assert.ok(state.recentSettlements.every(entry => entry.fishId !== 'test.epoch:fish:4'),
    'the settlement evidence for the important capture is trimmed');
  assert.ok(state.ledger.every(entry => entry.reason !== 'AUTO_SALE' || entry.autoSale.fishId !== 'test.epoch:fish:4'),
    'the ledger evidence for the important capture is trimmed');
});

test('ARCHIVE-T10: a version switch preserves the association and never rewrites catch facts', () => {
  const make = (configVersion: string) => focusedEventConfig(['event.extra.gold'], raw => {
    raw.probability.extraCap = 1;
    raw.version.configVersion = configVersion;
  });
  const v1 = make('fixture.c03.old');
  const v2 = make('fixture.c03.new');
  const data = runSettlement(terminalState(v1, { outcome: 'SUCCESS', weightG: 100 }), v1);
  const archive = onlyArchive(data.state);
  const migrated = unwrap(migrateConfiguration(structuredClone(data.state), v2, engineVersions(v2, v1), 'RELEASE'));
  const nextArchive = migrated.archives[archive.id];
  assert.ok(nextArchive);
  assert.deepEqual(nextArchive.importantEventIds, ['event.extra.gold']);
  assert.deepEqual(nextArchive.fish, archive.fish);
  for (const fish of Object.values(migrated.fish)) delete migrated.fish[fish.id];
  trimSaveHistory(migrated, v2);
  assert.ok(migrated.archives[archive.id], 'retention rules do not change after a version switch');
});

test('ARCHIVE-T11: the public archive projection never exposes internal event associations', () => {
  const cfg = focusedEventConfig(['event.extra.gold'], raw => { raw.probability.extraCap = 1; });
  const data = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  const archive = onlyArchive(data.state);
  const read = createReadApi({
    state: () => data.state, config: () => cfg, runState: () => 'RUNNING',
    persistence: () => ({ status: 'READY', identity: { generation: '1', epoch: data.state.saveEpoch }, revision: '1' }),
    nextSeq: () => '1',
  });
  const view = unwrap(read.fishArchive(archive.id));
  assert.equal(Object.prototype.hasOwnProperty.call(view, 'importantEventIds'), false);
  assert.equal(JSON.stringify(view).includes('event.extra.gold'), false);
});

test('ARCHIVE-T12: real-file reload, command replay and recovery keep exactly one association', async t => {
  const path = await mkdtemp(join(tmpdir(), 'be009-archive-replay-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const cfg = commandConfig(raw => {
    raw.probability.extraCap = 1;
    raw.rewards['reward.important'] = { id: 'reward.important', items: [{ type: 'GOLD', amount: '5' }] };
    raw.events['event.extra.important'] = {
      id: 'event.extra.important', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
      eligibility: { type: 'ALL', children: [] }, chance: 1, rewardId: 'reward.important', claimKey: 'claim.important',
    };
  });
  const versions = versionsFor(cfg);
  const start = cfg.world.anchorRealMs;
  const storage = await openNodeStore(path);
  let wall = start;
  const make = () => createPersistentGameApplication({
    versions, engine: createProductionFishingEngine(), storage, storageDomain: 'archive-replay',
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => wall, monotonicNowMs: () => 0 },
  });
  const app = make();
  unwrap(await app.initialize());
  const meta = app.read.commandMetadata();
  const startCommand = { seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'START_FISHING' } } as const;
  const receipt = unwrap(await app.dispatch(startCommand));
  wall += 6000;
  unwrap(await app.tick());
  const reloaded = make();
  unwrap(await reloaded.initialize());
  const persisted = new ThreeSlotSaveRepository({ ...storage, domain: 'archive-replay', versions, newId: randomUUID });
  const load = await persisted.load();
  assert.equal(load.kind, 'VALID');
  const state = load.state as GameState;
  const associated = Object.values(state.archives).filter(archive => (archive.importantEventIds?.length ?? 0) > 0);
  assert.equal(associated.length, 1);
  assert.deepEqual(associated[0].importantEventIds, ['event.extra.important']);
  assert.deepEqual(unwrap(await reloaded.dispatch(startCommand)), receipt);
  const afterReplay = await persisted.load();
  assert.equal(afterReplay.kind, 'VALID');
  const replayed = afterReplay.state as GameState;
  assert.deepEqual(Object.values(replayed.archives).filter(archive => (archive.importantEventIds?.length ?? 0) > 0),
    associated.map(archive => replayed.archives[archive.id]));
});
