import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { GameState, VersionResolver } from '@idle-fishing/contracts';
import { canonicalStringify, sha256HexCanonical } from '../../../packages/game-config/src/index.ts';
import { createProductionFishingEngine, initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { coreModels } from '../../../packages/game-core/src/models/index.ts';
import { createPersistentGameApplication, createSaveMigration, loadPersistentVersions, ThreeSlotSaveRepository } from '../../../packages/game-application/src/index.ts';
import { migrateConfiguration } from '../../../packages/game-application/src/save-migration.ts';
import { historyPath, slots, writeMetadata } from '../../../packages/game-application/src/save-format.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { rawJson, sealConfig } from '../be-001/config-fixtures.ts';
import { openNodeStore } from './node-store.ts';

const v1 = commandConfig(raw => {
  raw.version.configVersion = 'fixture.be009.old';
  raw.growth.nextLevelA = 1000;
});
const v2 = commandConfig(raw => {
  raw.version.configVersion = 'fixture.be009.new';
  raw.growth.nextLevelA = 50;
  raw.growth.nextLevelB = 1;
  raw.species['species.carp'].price.baseGold = '200';
  raw.rewards['reward.migration'] = { id: 'reward.migration', items: [{ type: 'GOLD', amount: '7' }] };
  raw.achievements['achievement.migration.persistent'] = {
    id: 'achievement.migration.persistent', nameKey: 'name.migration.persistent', visibility: 'NORMAL',
    condition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '1' }, rewardId: 'reward.migration',
  };
  raw.achievements['achievement.migration.context'] = {
    id: 'achievement.migration.context', nameKey: 'name.migration.context', visibility: 'NORMAL',
    condition: { type: 'OUTCOME', value: 'SUCCESS' }, rewardId: 'reward.migration',
  };
});
const start = v1.world.anchorRealMs;
const current = versionsFor(v2, v1);
const memory = () => initializeState(v1, { at: start, playerId: 'player', saveEpoch: 'epoch', rootSeed: 89 });

test('VER-T02: RELEASE validates both packs and rejects missing or experimental compatibility inputs', async () => {
  const release = rawJson(sealConfig(JSON.parse(JSON.stringify(v2))));
  const compatibility = rawJson(sealConfig(JSON.parse(JSON.stringify(v1))));
  const experiment = rawJson(sealConfig({ ...JSON.parse(JSON.stringify(v1)), experiment: true }));
  const valid = unwrap(await loadPersistentVersions({ load: async version => version ? compatibility : release }, [v1.version]));
  assert.deepEqual(valid.current().version, v2.version);
  assert.deepEqual(valid.get(v1.version)?.version, v1.version);
  const rejected = await loadPersistentVersions({ load: async version => version ? experiment : release }, [v1.version]);
  assert.equal(rejected.ok, false);
  if (!rejected.ok) assert.equal(rejected.error.code, 'VERSION_UNSUPPORTED');
  const missing = await loadPersistentVersions({ load: async () => release }, [v1.version]);
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.equal(missing.error.code, 'VERSION_UNSUPPORTED');
});

test('VER-T01/T03: old-version offline settlement, one persistent achievement grant and a locked cast', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'be009-versions-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const storage = await openNodeStore(dir);
  let wall = start;
  const make = (versions: VersionResolver) => createPersistentGameApplication({
    versions, engine: createProductionFishingEngine(), storage, storageDomain: 'migration',
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => wall, monotonicNowMs: () => wall - start },
  });
  const oldApp = make(versionsFor(v1));
  unwrap(await oldApp.initialize());
  unwrap(await oldApp.dispatch({ seq: '1', expectedRevision: '0', command: { type: 'START_FISHING' } }));
  unwrap(await oldApp.onHide());
  wall += 5000;
  const next = make(current);
  assert.equal(unwrap(await next.initialize()).reportIds.length, 1);
  const repo = new ThreeSlotSaveRepository({ ...storage, domain: 'migration', versions: current, newId: randomUUID });
  const load = await repo.load();
  assert.equal(load.kind, 'VALID');
  const state = load.state as GameState;
  assert.deepEqual(state.version, v2.version);
  const report = Object.values(state.reports)[0];
  assert.equal(report.configVersion, v1.version.configVersion);
  assert.ok(BigInt(report.acc.successes) >= 1n);
  assert.ok(Object.values(state.archives).every(value => value.cast.version.configVersion === v1.version.configVersion));
  assert.equal((state.fishing.attempt?.cast ?? state.fishing.prepare?.cast)?.version.configVersion, v1.version.configVersion);
  assert.deepEqual(state.achievements, ['achievement.migration.persistent']);
  assert.equal(state.gold, '107');

  const reopen = make(current);
  assert.deepEqual(unwrap(await reopen.initialize()).reportIds, []);
  assert.equal(reopen.read.player().gold, '107');
  const fish = unwrap(reopen.read.fish({ sort: 'TIME_DESC', limit: 10 })).items[0];
  assert.equal(fish.saleGold, coreModels.salePrice(fish, v2));
  assert.notEqual(fish.saleGold, coreModels.salePrice(fish, v1));
  wall += 13000;
  const command = reopen.read.commandMetadata();
  unwrap(await reopen.dispatch({ seq: command.nextSeq, expectedRevision: command.revision, command: { type: 'STOP_FISHING' } }));
  const finished = await repo.load();
  assert.equal(finished.kind, 'VALID');
  const maintained = finished.state as GameState;
  for (const [id, archive] of Object.entries(state.archives)) assert.deepEqual(maintained.archives[id], archive);
  assert.ok(Object.values(maintained.archives).some(archive => archive.cast.version.configVersion === v2.version.configVersion));
  const missing = make(versionsFor(v1));
  assert.equal(unwrap(await missing.initialize()).state, 'ERROR');
  assert.equal(missing.read.persistence().status, 'FROZEN');
});

test('VER-T04: real owned tank and equipment prevent incompatible config activation', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'be009-compat-assets-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const storage = await openNodeStore(dir);
  const create = (versions: VersionResolver) => createPersistentGameApplication({
    versions, engine: createProductionFishingEngine(), storage, storageDomain: 'compat-assets',
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => start, monotonicNowMs: () => 0 },
  });
  const initial = create(versionsFor(v1));
  unwrap(await initial.initialize());
  const slot = v1.slots[v1.initial.slotTierId].capacity;
  unwrap(await initial.dispatch({ seq: '1', expectedRevision: '0', command: { type: 'BUY_TANK', typeId: 'tank.basic', slot } }));
  const command = initial.read.commandMetadata();
  unwrap(await initial.dispatch({ seq: command.nextSeq, expectedRevision: command.revision,
    command: { type: 'BUY', offerId: 'offer.line.plus', quantity: '1' } }));
  // A separate incompatible pack can retain the tank price while dropping the owned tank definition.
  const removedTank = commandConfig(raw => {
    raw.version.configVersion = 'fixture.be009.no-tank';
    delete raw.tanks['tank.basic'];
    for (const tank of Object.values(raw.tanks)) tank.upgradeFromIds = tank.upgradeFromIds.filter(id => id !== 'tank.basic');
  });
  const reopened = create(versionsFor(removedTank, v1));
  const result = await reopened.initialize();
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'MIGRATION_FAILED');
  assert.equal(reopened.read.persistence().status, 'FROZEN');
  const removedLine = commandConfig(raw => {
    raw.version.configVersion = 'fixture.be009.no-owned-line';
    delete raw.lines['line.plus'];
    delete raw.offers['offer.line.plus'];
  });
  const line = await create(versionsFor(removedLine, v1)).initialize();
  assert.equal(line.ok, false);
  if (!line.ok) assert.equal(line.error.code, 'MIGRATION_FAILED');
  const intact = create(versionsFor(v1));
  assert.equal(unwrap(await intact.initialize()).state, 'RUNNING');
  assert.equal(intact.read.tanks().length, 1);
  assert.ok(intact.read.inventory().lines.includes('line.plus'));
});

test('VER-T04: deleting a captured species or its observed legacy color preserves the old file', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'be009-compat-species-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const storage = await openNodeStore(dir);
  const legacy = (keepColor: boolean) => commandConfig(raw => {
    raw.version.configVersion = keepColor ? 'fixture.archive.legacy' : 'fixture.archive.no-color';
    const species = structuredClone(raw.species['species.carp']);
    species.id = 'species.legacy';
    if (keepColor) species.colors.push({ ...species.colors[0], id: 'legacycolor', baseWeight: 1000 });
    raw.species[species.id] = species;
    raw.populations['population.pond.carp'].speciesId = species.id;
  });
  const old = legacy(true);
  let wall = start;
  const make = (versions: VersionResolver) => createPersistentGameApplication({
    versions, engine: createProductionFishingEngine(), storage, storageDomain: 'compat-species',
    identity: { newId: randomUUID, seed32: () => 43 },
    clock: { wallNowMs: () => wall, monotonicNowMs: () => wall - start },
  });
  const original = make(versionsFor(old));
  unwrap(await original.initialize());
  unwrap(await original.dispatch({ seq: '1', expectedRevision: '0', command: { type: 'START_FISHING' } }));
  wall += 5000;
  const meta = original.read.commandMetadata();
  unwrap(await original.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'STOP_FISHING' } }));
  const captured = unwrap(original.read.fish({ sort: 'TIME_DESC', limit: 10 })).items;
  assert.ok(captured.some(fish => fish.speciesId === 'species.legacy' && fish.colorId === 'legacycolor'));
  const disk = () => Promise.all(slots.map(path => storage.files.read(path)));
  const originals = await disk();
  for (const replacement of [v1, legacy(false)]) {
    const app = make(versionsFor(replacement, old));
    const resumed = await app.initialize();
    assert.equal(resumed.ok, false);
    if (!resumed.ok) assert.equal(resumed.error.code, 'MIGRATION_FAILED');
    assert.deepEqual(await disk(), originals);
  }
});

test('VER-T04/T05: reject incompatible inventory and grant only new points from carried XP', () => {
  const state = memory();
  state.totalXp = '195';
  state.xpInLevel = '195';
  state.baitStock['bait.consumable'] = '9';
  const lowLimit = commandConfig(raw => {
    raw.version.configVersion = 'fixture.be009.limit';
    raw.inventory.baitStockLimit = '8';
  });
  const rejected = migrateConfiguration(state, lowLimit, versionsFor(lowLimit, v1), 'RELEASE');
  assert.equal(rejected.ok, false);
  assert.equal(state.baitStock['bait.consumable'], '9');

  const upgraded = unwrap(migrateConfiguration(state, v2, current, 'RELEASE'));
  assert.equal(upgraded.level, '3');
  assert.equal(upgraded.xpInLevel, '45');
  assert.equal(upgraded.totalXp, '195');
  assert.equal(BigInt(upgraded.unspentPoints), BigInt(v2.attributes.pointsPerLevel) * 2n);
  assert.deepEqual(upgraded.allocated, state.allocated);
});

test('VER-T02: schema fixture validates the old shape first, rejects failure and persists successful migration on a new slot', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'be009-schema-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const domain = 'schema-fixture';
  const storage = await openNodeStore(dir);
  const versions = versionsFor(v1);
  const repo = new ThreeSlotSaveRepository({ ...storage, domain, versions, newId: randomUUID });
  const state = memory();
  unwrap(await repo.beginEpoch(state.saveEpoch));
  const { gold, ...rest } = state;
  const old = { ...rest, coins: gold, version: { ...state.version, schemaVersion: 0 } };
  const payload = canonicalStringify(old);
  const sha256 = sha256HexCanonical(['IDLE_FISHING', 1, '1', state.saveEpoch, payload]);
  const raw = canonicalStringify({ magic: 'IDLE_FISHING', format: 1, revision: '1', epoch: state.saveEpoch, payload, sha256 });
  await storage.files.write(slots[0], raw);
  await writeMetadata(storage.files, domain, historyPath, { generation: '1', epoch: state.saveEpoch, revision: '1', candidate: sha256 });
  const make = (migration: ReturnType<typeof createSaveMigration>) => createPersistentGameApplication({
    versions, engine: createProductionFishingEngine(), storage, storageDomain: domain, migration,
    identity: { newId: randomUUID, seed32: () => 89 }, clock: { wallNowMs: () => start, monotonicNowMs: () => 0 },
  });
  const failed = make(createSaveMigration(versions, [{ from: 0, validate: () => false, next: () => { throw new Error('unreachable'); } }]));
  assert.equal(unwrap(await failed.initialize()).state, 'ERROR');
  assert.equal(await storage.files.read(slots[0]), raw);
  assert.equal(await storage.files.read(slots[1]), null);
  const supported = make(createSaveMigration(versions, [{
    from: 0,
    validate: input => canonicalStringify(input) === payload,
    next: () => ({ ...rest, gold, version: state.version }),
  }]));
  assert.equal(unwrap(await supported.initialize()).state, 'RUNNING');
  const persisted = await repo.load();
  assert.equal(persisted.kind, 'VALID');
  assert.deepEqual(persisted.state, state);
  assert.equal(persisted.revision, '2');
  assert.equal(await storage.files.read(slots[0]), raw);
});
