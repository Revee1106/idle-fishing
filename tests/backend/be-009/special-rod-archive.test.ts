import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { GameConfig, GameState } from '@idle-fishing/contracts';
import {
  focusedEventConfig, nextTerminal, runSettlement, terminalState, versionsFor as engineVersions,
} from '../be-007/fixtures.ts';
import { commandConfig, expectCommand, unwrap, versionsFor } from '../be-008/fixtures.ts';
import {
  ThreeSlotSaveRepository, createPersistentGameApplication, createReadApi, validateSaveState,
} from '../../../packages/game-application/src/index.ts';
import { createProductionFishingEngine } from '../../../packages/game-core/src/engine/index.ts';
import { trimSaveHistory } from '../../../packages/game-application/src/save-retention.ts';
import { migrateConfiguration } from '../../../packages/game-application/src/save-migration.ts';
import { openNodeStore } from './node-store.ts';

function achievementRodConfig(extra?: (raw: GameConfig) => void) {
  return focusedEventConfig([], raw => {
    raw.achievements['achievement.capture2-rod'] = {
      id: 'achievement.capture2-rod', nameKey: 'name.achievement.capture2-rod', visibility: 'NORMAL',
      condition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '2' }, rewardId: 'reward.specialRod',
    };
    extra?.(raw);
  });
}

function soldSecond(cfg: ReturnType<typeof achievementRodConfig>) {
  const first = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg).state;
  const second = runSettlement(nextTerminal(cfg, first, { outcome: 'SUCCESS', weightG: 100 }), cfg).state;
  assert.ok(second.ownedRods.includes('rod.special'));
  assert.ok(second.achievements.includes('achievement.capture2-rod'));
  const archive = Object.values(second.archives).find(value => !Object.values(value.flags).some(Boolean));
  assert.ok(archive);
  const sold = expectCommand(second, cfg, {
    type: 'SELL_FISH', fishIds: [archive.fish.id], confirmProtected: false,
  }).state;
  sold.recentSettlements = sold.recentSettlements.filter(entry => entry.fishId !== archive.fish.id);
  return { sold, archiveId: archive.id };
}

test('D02-T01: an achievement-granted special rod is recorded on an otherwise ordinary sold capture', async t => {
  const cfg = achievementRodConfig();
  const { sold, archiveId } = soldSecond(cfg);
  const archive = sold.archives[archiveId];
  assert.deepEqual(archive.importantEventIds, [], 'the achievement is not faked as an event id');
  assert.deepEqual(archive.acquiredSpecialRodIds, ['rod.special']);
  trimSaveHistory(sold, cfg);
  assert.ok(sold.archives[archiveId], 'the acquisition keeps the archive without any other reference');
  const path = await mkdtemp(join(tmpdir(), 'be009-d02-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const storage = await openNodeStore(path);
  const repo = () => new ThreeSlotSaveRepository({ ...storage, domain: 'd02', versions: versionsFor(cfg), newId: randomUUID });
  const writer = repo();
  assert.equal((await writer.beginEpoch(sold.saveEpoch)).ok, true);
  assert.equal((await writer.commit(sold, null)).kind, 'COMMITTED');
  const loaded = await repo().load();
  assert.equal(loaded.kind, 'VALID');
  assert.deepEqual((loaded.state as GameState).archives[archiveId].acquiredSpecialRodIds, ['rod.special']);
  assert.equal((await repo().commit(loaded.state as GameState, '1')).kind, 'COMMITTED');
  const again = await repo().load();
  assert.equal(again.kind, 'VALID');
  assert.deepEqual((again.state as GameState).archives[archiveId].acquiredSpecialRodIds, ['rod.special']);
});

test('D02-T02: a random-event special rod records both the event and the acquired rod', () => {
  const cfg = focusedEventConfig(['event.extra.dup'], raw => { raw.probability.extraCap = 1; });
  const first = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  const archive = Object.values(first.state.archives)[0];
  assert.deepEqual(archive.importantEventIds, ['event.extra.dup']);
  assert.deepEqual(archive.acquiredSpecialRodIds, ['rod.special']);
  const second = runSettlement(nextTerminal(cfg, first.state, { outcome: 'SUCCESS', weightG: 100 }), cfg).state;
  const later = Object.values(second.archives).sort((a, b) => (a.id < b.id ? -1 : 1))[1];
  assert.deepEqual(later.acquiredSpecialRodIds, [], 'the owned-rod duplicate conversion is not a new acquisition');
});

test('D02-T03: a legal reward chain records multiple first special rods in stable order', () => {
  const cfg = focusedEventConfig([], raw => {
    raw.probability.extraCap = 1;
    raw.rods['rod.special2'] = {
      ...JSON.parse(JSON.stringify(raw.rods['rod.special'])),
      id: 'rod.special2', nameKey: 'name.rod.special2',
    };
    raw.rewards['reward.twoRods'] = {
      id: 'reward.twoRods',
      items: [
        { type: 'EQUIPMENT', equipmentId: 'rod.special' },
        { type: 'EQUIPMENT', equipmentId: 'rod.special2' },
      ],
    };
    raw.events['event.extra.rods'] = {
      id: 'event.extra.rods', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
      eligibility: { type: 'ALL', children: [] }, chance: 1, rewardId: 'reward.twoRods', claimKey: 'claim.rods',
    };
  });
  const data = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  const archive = Object.values(data.state.archives)[0];
  assert.deepEqual(archive.acquiredSpecialRodIds, ['rod.special', 'rod.special2']);
  assert.deepEqual(archive.importantEventIds, ['event.extra.rods']);
});

test('D02-T04: ordinary rods and non-capture outcomes create no special-rod association', () => {
  const cfg = focusedEventConfig([], raw => {
    raw.probability.extraCap = 1;
    raw.rods['rod.ordinary.reward'] = {
      ...JSON.parse(JSON.stringify(raw.rods['rod.basic'])),
      id: 'rod.ordinary.reward', nameKey: 'name.rod.ordinary.reward', isSpecial: false,
    };
    raw.rewards['reward.ordinaryRod'] = {
      id: 'reward.ordinaryRod', items: [{ type: 'EQUIPMENT', equipmentId: 'rod.ordinary.reward' }],
    };
    raw.events['event.extra.ordinaryRod'] = {
      id: 'event.extra.ordinaryRod', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
      eligibility: { type: 'ALL', children: [] }, chance: 1, rewardId: 'reward.ordinaryRod',
    };
  });
  const data = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  const archive = Object.values(data.state.archives)[0];
  assert.deepEqual(archive.acquiredSpecialRodIds, []);
  assert.deepEqual(archive.importantEventIds, []);
  const replacement = focusedEventConfig(['event.replacement'], raw => { raw.probability.extraCap = 1; });
  assert.deepEqual(Object.keys(runSettlement(
    terminalState(replacement, { outcome: 'REPLACEMENT', replacementEventId: 'event.replacement' }), replacement,
  ).state.archives), []);
  assert.deepEqual(Object.keys(runSettlement(terminalState(replacement, { outcome: 'FAILURE', failure: 'HOOK' }), replacement).state.archives), []);
});

test('D02-T05: both association fields stay UNKNOWN on old archives and follow conservative retention', () => {
  const cfg = achievementRodConfig();
  const { sold, archiveId } = soldSecond(cfg);
  delete sold.archives[archiveId].acquiredSpecialRodIds;
  assert.equal(validateSaveState(sold, versionsFor(cfg)).ok, true);
  trimSaveHistory(sold, cfg);
  assert.ok(sold.archives[archiveId], 'a missing special-rod association is UNKNOWN and preserved');
  const bothMissing = structuredClone(sold);
  delete bothMissing.archives[archiveId].importantEventIds;
  assert.equal(validateSaveState(bothMissing, versionsFor(cfg)).ok, true);
  trimSaveHistory(bothMissing, cfg);
  assert.ok(bothMissing.archives[archiveId]);
});

test('D02-T06: the acquisition survives settlement and ledger trimming in a long ordinary run', () => {
  const cfg = achievementRodConfig(raw => {
    raw.inventory.maxRecentSettlements = 1;
    raw.inventory.maxLedgerEntries = 1;
    raw.warehouse[raw.initial.warehouseTierId].capacity = 1;
  });
  let state = terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 });
  state.fishing.policies.overflow = 'SELL_NEW';
  for (let step = 0; step < 8; step += 1) {
    state = runSettlement(state, cfg).state;
    trimSaveHistory(state, cfg);
    if (step < 7) state = nextTerminal(cfg, state, { outcome: 'SUCCESS', weightG: 100 });
  }
  const acquired = Object.values(state.archives).filter(archive => (archive.acquiredSpecialRodIds?.length ?? 0) > 0);
  assert.equal(acquired.length, 1);
  assert.deepEqual(acquired[0].acquiredSpecialRodIds, ['rod.special']);
  assert.ok(state.recentSettlements.every(entry => entry.fishId !== acquired[0].fish.id));
  assert.ok(state.ledger.every(entry => entry.reason !== 'AUTO_SALE' || entry.autoSale.fishId !== acquired[0].fish.id));
});

test('D02-T07: a config version switch preserves the rod association and catch facts', () => {
  const make = (configVersion: string) => focusedEventConfig([], raw => {
    raw.version.configVersion = configVersion;
    raw.achievements['achievement.capture2-rod'] = {
      id: 'achievement.capture2-rod', nameKey: 'name.achievement.capture2-rod', visibility: 'NORMAL',
      condition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '2' }, rewardId: 'reward.specialRod',
    };
  });
  const v1 = make('fixture.d02.old');
  const v2 = make('fixture.d02.new');
  const { sold, archiveId } = soldSecond(v1);
  const migrated = unwrap(migrateConfiguration(structuredClone(sold), v2, engineVersions(v2, v1), 'RELEASE'));
  assert.deepEqual(migrated.archives[archiveId].acquiredSpecialRodIds, ['rod.special']);
  assert.deepEqual(migrated.archives[archiveId].fish, sold.archives[archiveId].fish);
});

test('D02-T08: the public archive projection never exposes the rod association', () => {
  const cfg = achievementRodConfig();
  const { sold, archiveId } = soldSecond(cfg);
  const read = createReadApi({
    state: () => sold, config: () => cfg, runState: () => 'RUNNING',
    persistence: () => ({ status: 'READY', identity: { generation: '1', epoch: sold.saveEpoch }, revision: '1' }),
    nextSeq: () => '1',
  });
  const view = unwrap(read.fishArchive(archiveId));
  assert.equal(Object.prototype.hasOwnProperty.call(view, 'acquiredSpecialRodIds'), false);
  assert.equal(JSON.stringify(view).includes('rod.special'), false);
});

test('D02-T09: real command replay and reopen keep exactly one rod association', async t => {
  const cfg = commandConfig(raw => {
    raw.probability.extraCap = 1;
    raw.achievements['achievement.capture1-rod'] = {
      id: 'achievement.capture1-rod', nameKey: 'name.achievement.capture1-rod', visibility: 'NORMAL',
      condition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '1' }, rewardId: 'reward.specialRod',
    };
    raw.rewards['reward.rod.dup'] = { id: 'reward.rod.dup', items: [{ type: 'GOLD', amount: '7' }] };
    raw.rewards['reward.specialRod'] = {
      id: 'reward.specialRod', items: [{ type: 'EQUIPMENT', equipmentId: 'rod.special', duplicateRewardId: 'reward.rod.dup' }],
    };
  });
  const path = await mkdtemp(join(tmpdir(), 'be009-d02-replay-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const storage = await openNodeStore(path);
  let wall = cfg.world.anchorRealMs;
  let mono = 0;
  const make = () => createPersistentGameApplication({
    versions: versionsFor(cfg), engine: createProductionFishingEngine(),
    storage, storageDomain: 'd02-replay',
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => wall, monotonicNowMs: () => mono },
  });
  const app = make();
  unwrap(await app.initialize());
  const meta = app.read.commandMetadata();
  const command = { seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'START_FISHING' } } as const;
  const receipt = unwrap(await app.dispatch(command));
  wall += 6000;
  mono += 6000;
  unwrap(await app.tick());
  const repo = new ThreeSlotSaveRepository({ ...storage, domain: 'd02-replay', versions: versionsFor(cfg), newId: randomUUID });
  const load = await repo.load();
  assert.equal(load.kind, 'VALID');
  const acquired = Object.values((load.state as GameState).archives)
    .filter(archive => (archive.acquiredSpecialRodIds?.length ?? 0) > 0);
  assert.equal(acquired.length, 1);
  assert.deepEqual(acquired[0].acquiredSpecialRodIds, ['rod.special']);
  const reopened = make();
  unwrap(await reopened.initialize());
  assert.deepEqual(unwrap(await reopened.dispatch(command)), receipt);
  const after = await repo.load();
  assert.equal(after.kind, 'VALID');
  assert.deepEqual(Object.values((after.state as GameState).archives)
    .filter(archive => (archive.acquiredSpecialRodIds?.length ?? 0) > 0)
    .map(archive => archive.acquiredSpecialRodIds), [['rod.special']]);
});
