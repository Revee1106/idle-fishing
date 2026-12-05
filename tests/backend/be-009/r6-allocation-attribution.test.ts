/**
 * BE-009-R6-03: trusted allocation attribution. A transaction may advance
 * `nextObjectSeq` only by the gold entries it really created plus the tanks and
 * the offline session it really opened. New objects must carry their formal
 * identity inside that span; unattributable objects are rejected instead of
 * being folded into trimmed gold.
 */
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { ConfigSnapshot, GameState, LoadResult } from '@idle-fishing/contracts';
import {
  ThreeSlotSaveRepository, createPersistentGameApplication, validateSaveStateWithIdentity,
} from '../../../packages/game-application/src/index.ts';
import { validateSaveState, validateSaveTransition } from '../../../packages/game-application/src/save-validation.ts';
import { initializeState, createProductionFishingEngine } from '../../../packages/game-core/src/engine/index.ts';
import { recordGold } from '../../../packages/game-core/src/engine/gold.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const domain = 'r6-allocation';
const start = commandConfig().world.anchorRealMs;

type ValidLoad = Extract<LoadResult, { kind: 'VALID' }> & { state: GameState };

function validLoad(result: LoadResult): ValidLoad {
  assert.equal(result.kind, 'VALID');
  return result as ValidLoad;
}

function config(limit = 3, alter?: Parameters<typeof commandConfig>[0]): ConfigSnapshot {
  return commandConfig(raw => {
    raw.inventory.maxLedgerEntries = limit;
    alter?.(raw);
  });
}

function fresh(cfg: ConfigSnapshot, epoch = 'r6.alloc'): GameState {
  return initializeState(cfg, { playerId: 'r6', saveEpoch: epoch, rootSeed: 42, at: cfg.world.anchorRealMs });
}

function add(state: GameState, cfg: ConfigSnapshot, ...deltas: bigint[]): void {
  for (const delta of deltas) {
    recordGold(state, { config: cfg, reason: delta < 0n ? 'BAIT_BUY' : 'EVENT', delta });
  }
}

async function storage(t: test.TestContext) {
  const directory = await mkdtemp(join(tmpdir(), 'be009-r6-alloc-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const store = await openNodeStore(directory);
  return {
    directory, store,
    bytes: async (): Promise<string> => JSON.stringify(await Promise.all(
      (await readdir(directory)).sort().map(async name =>
        [name, createHash('sha256').update(await readFile(join(directory, name))).digest('hex')]))),
  };
}

async function appFor(
  store: Awaited<ReturnType<typeof storage>>['store'], cfg: ConfigSnapshot, wall: () => number,
  storageDomain = domain,
) {
  return createPersistentGameApplication({
    storage: store, storageDomain, versions: versionsFor(cfg), engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: wall, monotonicNowMs: () => 0 },
  });
}

function repository(store: Awaited<ReturnType<typeof storage>>['store'], cfg: ConfigSnapshot, storageDomain = domain) {
  return new ThreeSlotSaveRepository({ ...store, domain: storageDomain, versions: versionsFor(cfg), newId: randomUUID });
}

async function confirmed(
  t: test.TestContext, cfg: ConfigSnapshot, state: GameState,
): Promise<{ store: Awaited<ReturnType<typeof storage>>['store']; repo: () => ThreeSlotSaveRepository; bytes: () => Promise<string> }> {
  const h = await storage(t);
  const writer = repository(h.store, cfg);
  unwrap(await writer.beginEpoch(state.saveEpoch));
  assert.equal((await writer.commit(state, null)).kind, 'COMMITTED');
  return { store: h.store, repo: () => repository(h.store, cfg), bytes: h.bytes };
}

test('R6-AL-01: a tank purchase charges gold and allocates both objects in one transaction', async t => {
  const cfg = config(3, raw => { raw.initial.gold = '500'; });
  const h = await storage(t);
  const app = await appFor(h.store, cfg, () => start);
  unwrap(await app.initialize());
  const meta = app.read.commandMetadata();
  unwrap(await app.dispatch({
    seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'BUY_TANK', typeId: 'tank.basic', slot: 1 },
  }));
  const state = validLoad(await repository(h.store, cfg).load()).state;
  const epoch = state.saveEpoch;
  assert.equal(state.gold, '470');
  assert.equal(state.nextObjectSeq, '3');
  assert.deepEqual(state.ledger.map(entry => [entry.id, entry.delta]), [[`${epoch}:gold:1`, '-30']]);
  assert.deepEqual(Object.keys(state.tanks), [`${epoch}:tank:2`]);
  assert.equal(state.tanks[`${epoch}:tank:2`].slot, 1);
});

test('R6-AL-02: a zero-price tank allocates only the tank', async t => {
  const cfg = config(3, raw => { raw.tanks['tank.basic'].priceGold = '0'; raw.initial.gold = '100'; });
  const h = await storage(t);
  const app = await appFor(h.store, cfg, () => start);
  unwrap(await app.initialize());
  const meta = app.read.commandMetadata();
  unwrap(await app.dispatch({
    seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'BUY_TANK', typeId: 'tank.basic', slot: 1 },
  }));
  const state = validLoad(await repository(h.store, cfg).load()).state;
  assert.equal(state.gold, '100');
  assert.deepEqual(state.ledger, []);
  assert.equal(state.nextObjectSeq, '2');
  assert.deepEqual(Object.keys(state.tanks), [`${state.saveEpoch}:tank:1`]);
});

test('R6-AL-03: upgrading an existing tank creates no new allocation', async t => {
  const cfg = config(3, raw => { raw.initial.gold = '500'; });
  const h = await storage(t);
  const app = await appFor(h.store, cfg, () => start);
  unwrap(await app.initialize());
  const buy = app.read.commandMetadata();
  unwrap(await app.dispatch({
    seq: buy.nextSeq, expectedRevision: buy.revision, command: { type: 'BUY_TANK', typeId: 'tank.basic', slot: 1 },
  }));
  const before = validLoad(await repository(h.store, cfg).load());
  const epoch = before.state.saveEpoch;
  const tankId = `${epoch}:tank:2`;
  const upgrade = app.read.commandMetadata();
  unwrap(await app.dispatch({
    seq: upgrade.nextSeq, expectedRevision: upgrade.revision, command: { type: 'UPGRADE_TANK', tankId, typeId: 'tank.premium' },
  }));
  const after = validLoad(await repository(h.store, cfg).load()).state;
  assert.deepEqual(Object.keys(after.tanks), [tankId]);
  assert.equal(after.tanks[tankId].typeId, 'tank.premium');
  assert.equal(after.tanks[tankId].slot, 1);
  assert.equal(after.nextObjectSeq, '4');
  assert.deepEqual(after.ledger.map(entry => entry.id), [`${epoch}:gold:1`, `${epoch}:gold:3`]);
});

test('R6-AL-04: an unattributable new tank is rejected without touching files', async t => {
  const cfg = config(1);
  const base = fresh(cfg);
  const context = await confirmed(t, cfg, base);
  const canonical = structuredClone(base);
  const tankId = `${base.saveEpoch}:tank:1`;
  canonical.tanks[tankId] = { id: tankId, typeId: 'tank.basic', slot: 1 };
  canonical.nextObjectSeq = '2';
  add(canonical, cfg, 13n);
  assert.equal(validateSaveState(canonical, versionsFor(cfg)).ok, true);
  const candidate = structuredClone(canonical);
  const malformed = 'fixture.new-tank-without-allocation';
  candidate.tanks[malformed] = { ...candidate.tanks[tankId], id: malformed };
  delete candidate.tanks[tankId];
  assert.equal(validateSaveState(candidate, versionsFor(cfg)).ok, true, 'the R5 input is structurally valid');
  const before = await context.bytes();
  const result = await context.repo().commit(candidate, '1');
  assert.equal(result.kind, 'FAILED');
  assert.match((result as { detail?: string }).detail ?? '', /tanks\.identity/);
  assert.equal(await context.bytes(), before);
  assert.equal(validLoad(await context.repo().load()).revision, '1');
});

test('R6-AL-05: a new tank below the transaction span is rejected by attribution', async t => {
  const cfg = config(1);
  const base = fresh(cfg);
  add(base, cfg, 5n, 5n, 5n);
  assert.equal(base.nextObjectSeq, '4');
  assert.deepEqual(base.ledger.map(entry => entry.id), [`${base.saveEpoch}:gold:3`]);
  const context = await confirmed(t, cfg, base);
  const candidate = structuredClone(base);
  const tankId = `${base.saveEpoch}:tank:1`;
  candidate.tanks[tankId] = { id: tankId, typeId: 'tank.basic', slot: 1 };
  assert.equal(validateSaveState(candidate, versionsFor(cfg)).ok, true);
  const before = await context.bytes();
  const result = await context.repo().commit(candidate, '1');
  assert.equal(result.kind, 'FAILED');
  assert.equal((result as { detail?: string }).detail, 'new tank allocation range');
  assert.equal(await context.bytes(), before);
});

test('R6-AL-06: a new object at or beyond the new water line is rejected', () => {
  const cfg = config(3);
  const base = fresh(cfg);
  const candidate = structuredClone(base);
  const tankId = `${base.saveEpoch}:tank:${base.nextObjectSeq}`;
  candidate.tanks[tankId] = { id: tankId, typeId: 'tank.basic', slot: 1 };
  assert.equal(validateSaveState(candidate, versionsFor(cfg)).ok, true);
  assert.equal(validateSaveStateWithIdentity(candidate, versionsFor(cfg)).ok, false);
  assert.throws(() => validateSaveTransition(base, candidate), /new tank allocation range/);
});

test('R6-AL-07: a tank and a gold entry may not share one sequence in a transaction', async t => {
  const cfg = config(1);
  const base = fresh(cfg);
  add(base, cfg, 5n, 5n, 5n);
  const context = await confirmed(t, cfg, base);
  const candidate = structuredClone(base);
  const tankId = `${base.saveEpoch}:tank:3`;
  candidate.tanks[tankId] = { id: tankId, typeId: 'tank.basic', slot: 1 };
  const before = await context.bytes();
  const result = await context.repo().commit(candidate, '1');
  assert.equal(result.kind, 'FAILED');
  assert.match((result as { detail?: string }).detail ?? '', /tanks\.identity\.conflict/);
  assert.equal(await context.bytes(), before);
});

test('R6-AL-08: an offline session and a gold entry may not share one sequence', async t => {
  const cfg = config(3);
  const h = await storage(t);
  const app = await appFor(h.store, cfg, () => start);
  unwrap(await app.initialize());
  unwrap(await app.onHide());
  const loaded = validLoad(await repository(h.store, cfg).load());
  const session = loaded.state.offline;
  assert.ok(session);
  const live = loaded.state.saveEpoch;
  const seq = session.id.slice(`${live}:offline:`.length);
  const candidate = structuredClone(loaded.state);
  candidate.ledger.push({
    id: `${live}:gold:${seq}`, at: candidate.cursorMs, delta: '0', balanceAfter: candidate.gold,
    reason: 'EVENT', configVersion: candidate.version.configVersion,
  });
  const before = await h.bytes();
  const result = await repository(h.store, cfg).commit(candidate, loaded.revision);
  assert.equal(result.kind, 'FAILED');
  assert.match((result as { detail?: string }).detail ?? '', /offline\.identity\.conflict/);
  assert.equal(await h.bytes(), before);
});

test('R6-AL-09/10: opening allocates one session and closing derives one report', async t => {
  const cfg = config(3);
  const h = await storage(t);
  let wall = start;
  const app = await appFor(h.store, cfg, () => wall);
  unwrap(await app.initialize());
  const initial = validLoad(await repository(h.store, cfg).load());
  const baseNext = BigInt(initial.state.nextObjectSeq);
  unwrap(await app.onHide());
  const open = validLoad(await repository(h.store, cfg).load());
  const session = open.state.offline;
  assert.ok(session);
  const live = open.state.saveEpoch;
  const seq = session.id.slice(`${live}:offline:`.length);
  assert.ok(BigInt(seq) >= baseNext);
  assert.equal(BigInt(open.state.nextObjectSeq), baseNext + 1n);
  assert.equal(Object.keys(open.state.reports).length, 0);

  wall += 6000;
  unwrap(await app.onShow());
  const closed = validLoad(await repository(h.store, cfg).load());
  assert.equal(closed.state.offline, undefined);
  const reports = Object.values(closed.state.reports);
  assert.equal(reports.length, 1);
  assert.equal(reports[0].sessionId, session.id);
  assert.equal(reports[0].id, `${live}:report:${seq}`);
  assert.equal(BigInt(closed.state.nextObjectSeq), BigInt(open.state.nextObjectSeq), 'a report is not a new allocation');
});

test('R6-AL-11: a mixed gold and tank transaction reconciles the whole span', async t => {
  const cfg = config(3, raw => { raw.initial.gold = '500'; });
  const h = await storage(t);
  const app = await appFor(h.store, cfg, () => start);
  unwrap(await app.initialize());
  const buy = app.read.commandMetadata();
  unwrap(await app.dispatch({
    seq: buy.nextSeq, expectedRevision: buy.revision, command: { type: 'BUY_TANK', typeId: 'tank.premium', slot: 1 },
  }));
  const state = validLoad(await repository(h.store, cfg).load()).state;
  const epoch = state.saveEpoch;
  assert.equal(state.nextObjectSeq, '3');
  assert.deepEqual(state.ledger.map(entry => entry.id), [`${epoch}:gold:1`]);
  assert.deepEqual(Object.keys(state.tanks), [`${epoch}:tank:2`]);
});

test('R6-AL-12: a zero-gain checkpoint advances revision without new allocation', async t => {
  const cfg = config(3);
  const base = fresh(cfg);
  add(base, cfg, 10n);
  const context = await confirmed(t, cfg, base);
  const result = await context.repo().commit(structuredClone(base), '1');
  assert.equal(result.kind, 'COMMITTED');
  const loaded = validLoad(await context.repo().load());
  assert.equal(loaded.revision, '2');
  assert.deepEqual(loaded.state.ledger, base.ledger);
  assert.equal(loaded.state.nextObjectSeq, base.nextObjectSeq);
});

test('R6-AL-13: normal capacity trimming keeps the exact suffix attribution', () => {
  const cfg = config(1);
  const base = fresh(cfg);
  add(base, cfg, 10n);
  const candidate = structuredClone(base);
  add(candidate, cfg, 11n);
  assert.equal(candidate.nextObjectSeq, '3');
  assert.deepEqual(candidate.ledger.map(entry => entry.id), [`${base.saveEpoch}:gold:2`]);
  validateSaveTransition(base, candidate, { ledgerCapacity: 1 });
  assert.equal(validateSaveStateWithIdentity(candidate, versionsFor(cfg)).ok, true);
});

test('R6-AL-14: an existing tank may not disappear from a transaction', async t => {
  const cfg = config(3, raw => { raw.initial.gold = '500'; });
  const h = await storage(t);
  const app = await appFor(h.store, cfg, () => start);
  unwrap(await app.initialize());
  const meta = app.read.commandMetadata();
  unwrap(await app.dispatch({
    seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'BUY_TANK', typeId: 'tank.basic', slot: 1 },
  }));
  const loaded = validLoad(await repository(h.store, cfg).load());
  const candidate = structuredClone(loaded.state);
  const tankId = Object.keys(candidate.tanks)[0];
  delete candidate.tanks[tankId];
  const before = await h.bytes();
  const result = await repository(h.store, cfg).commit(candidate, loaded.revision);
  assert.equal(result.kind, 'FAILED');
  assert.equal((result as { detail?: string }).detail, 'tank identity continuity');
  assert.equal(await h.bytes(), before);
});

test('R6-AL-15: an existing offline session may not be replaced by a new id', async t => {
  const cfg = config(3);
  const h = await storage(t);
  const app = await appFor(h.store, cfg, () => start);
  unwrap(await app.initialize());
  unwrap(await app.onHide());
  const loaded = validLoad(await repository(h.store, cfg).load());
  const session = loaded.state.offline;
  assert.ok(session);
  const epoch = loaded.state.saveEpoch;
  const seq = BigInt(session.id.slice(`${epoch}:offline:`.length));
  const candidate = structuredClone(loaded.state);
  candidate.offline!.id = `${epoch}:offline:${seq + 1n}`;
  candidate.nextObjectSeq = (seq + 2n).toString();
  const before = await h.bytes();
  const result = await repository(h.store, cfg).commit(candidate, loaded.revision);
  assert.equal(result.kind, 'FAILED');
  assert.equal(await h.bytes(), before);
});
