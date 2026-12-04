import assert from 'node:assert/strict';
import test from 'node:test';
import { initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { sha256HexCanonical, canonicalStringify } from '../../../packages/game-config/src/index.ts';
import { ThreeSlotSaveRepository, validateSaveState } from '../../../packages/game-application/src/index.ts';
import { commandConfig, versionsFor } from '../be-008/fixtures.ts';
import { makeEnvelope } from '../../../packages/game-application/src/save-format.ts';

const config = commandConfig();
const versions = versionsFor(config);
const create = () => initializeState(config, {
  playerId: 'player', saveEpoch: 'epoch', at: config.world.anchorRealMs, rootSeed: 89,
});
const setup = () => {
  const files = new Map<string, string>();
  const repo = () => new ThreeSlotSaveRepository({
    domain: 'be009-test', versions, newId: () => 'token',
    files: {
      read: async path => files.get(path) ?? null,
      write: async (path, text) => { files.set(path, text); },
      remove: async path => { files.delete(path); },
      list: async () => [...files.keys()],
    },
    lock: { run: async (_domain, task) => task() },
  });
  return { files, repo };
};

test('SAVE-T01: first commit and five rotations are read from a fresh repository', async () => {
  const { files, repo } = setup();
  const writer = repo();
  assert.deepEqual(await writer.load(), { kind: 'EMPTY' });
  assert.equal((await writer.beginEpoch('epoch')).ok, true);
  for (let step = 0; step < 6; step++) {
    const state = create();
    state.stateRevision = String(step);
    const revision = String(step + 1);
    assert.deepEqual(await writer.commit(state, step === 0 ? null : String(step)), { kind: 'COMMITTED', revision });
    const load = await repo().load();
    assert.equal(load.kind, 'VALID');
    assert.equal(load.revision, revision);
    assert.deepEqual(load.state, state);
  }
  assert.deepEqual([...files.keys()].filter(path => /save_slot_/.test(path)).sort(),
    ['save_slot_0.json', 'save_slot_1.json', 'save_slot_2.json']);
});

test('SAVE-T03: authenticated future schema in the highest slot blocks fallback', async () => {
  const { files, repo } = setup();
  const writer = repo();
  await writer.beginEpoch('epoch');
  assert.equal((await writer.commit(create(), null)).kind, 'COMMITTED');
  const payload = canonicalStringify({ ...create(), version: { ...config.version, schemaVersion: 2 } });
  files.set('save_slot_1.json', canonicalStringify({
    magic: 'IDLE_FISHING', format: 1, revision: '2', epoch: 'epoch', payload,
    sha256: sha256HexCanonical(['IDLE_FISHING', 1, '2', 'epoch', payload]),
  }));
  assert.equal((await repo().load()).kind, 'UNSUPPORTED');
});

test('negative schema and snapshot checks reject corrupt nested values', () => {
  assert.equal(validateSaveState(create(), versions).ok, true);
  const mutate: ((state: ReturnType<typeof create>) => void)[] = [
    state => { state.gold = '01'; },
    state => { state.level = '0'; },
    state => { state.cursorMs = Number.MAX_SAFE_INTEGER + 1; },
    state => { state.allocated.luck = '1'; },
    state => { state.clock.lastWallMs = state.clock.highWaterMs + 1; },
    state => { state.rng.streams.bad = [0, 0, 0, 0]; },
    state => { state.ownedRods.push(state.ownedRods[0]!); },
    state => { state.lastClientCommandSeq = '1'; },
    state => { state.fishing.phase = 'FIGHTING'; },
    state => { state.fishing.nextAttemptSeq = '0'; },
    state => { state.baitStock['bait.consumable'] = '99999999999999999'; },
    state => { state.ads.quotaDay = '0'; },
    state => { state.ads.nextSeq = '2'; },
    state => { state.warehouseTierId = 'missing.tier'; },
    state => { state.totalXp = '0'; state.xpInLevel = '1'; },
    state => { state.clock.highWaterMs = state.cursorMs - 1; },
    state => { state.fishing.selection.positionId = 'missing.position'; },
  ];
  for (const change of mutate) {
    const state = create();
    change(state);
    assert.equal(validateSaveState(state, versions).ok, false, change.toString());
  }
});

test('valid SHA-256 wrapping bad GameState cannot promote a higher slot', async () => {
  const { files, repo } = setup();
  const writer = repo();
  await writer.beginEpoch('epoch');
  assert.equal((await writer.commit(create(), null)).kind, 'COMMITTED');
  const invalid = { ...create(), level: '0' };
  files.set('save_slot_1.json', canonicalStringify(makeEnvelope(invalid, '2')));
  const loaded = await repo().load();
  assert.equal(loaded.kind, 'VALID');
  assert.equal(loaded.revision, '1');
  assert.deepEqual(loaded.state, create());
});

test('same physical revision with different valid payloads fails closed', async () => {
  const { files, repo } = setup();
  const writer = repo();
  await writer.beginEpoch('epoch');
  assert.equal((await writer.commit(create(), null)).kind, 'COMMITTED');
  files.set('save_slot_1.json', canonicalStringify(makeEnvelope({ ...create(), stateRevision: '2' }, '1')));
  assert.equal((await repo().load()).kind, 'CORRUPT');
});

test('physical order and CAS remain exact beyond Number.MAX_SAFE_INTEGER', async () => {
  const { files, repo } = setup();
  const writer = repo();
  await writer.beginEpoch('epoch');
  const revision = '9007199254740993';
  const current = makeEnvelope(create(), revision);
  files.set('save_slot_0.json', canonicalStringify(makeEnvelope(create(), '9007199254740992')));
  files.set('save_slot_1.json', canonicalStringify(current));
  const path = 'save_history_meta.json';
  const body = { generation: '1', epoch: 'epoch', revision, candidate: current.sha256 };
  files.set(path, canonicalStringify({ body, sha256: sha256HexCanonical([path, 'be009-test', body]) }));
  const loaded = await repo().load();
  assert.equal(loaded.kind, 'VALID');
  assert.equal(loaded.revision, revision);
  assert.deepEqual(await repo().commit(create(), revision), { kind: 'COMMITTED', revision: '9007199254740994' });
});
