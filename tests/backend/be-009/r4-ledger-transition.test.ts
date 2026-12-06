import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { GameState } from '@idle-fishing/contracts';
import { initializeState, createProductionFishingEngine } from '../../../packages/game-core/src/engine/index.ts';
import { recordGold } from '../../../packages/game-core/src/engine/gold.ts';
import {
  ThreeSlotSaveRepository, createPersistentGameApplication, validateSaveState,
} from '../../../packages/game-application/src/index.ts';
import { validateSaveTransition } from '../../../packages/game-application/src/save-validation.ts';
import { trimSaveHistory } from '../../../packages/game-application/src/save-retention.ts';
import { focusedEventConfig, versionsFor as engineVersions } from '../be-007/fixtures.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

function settlementConfig(limit: number) {
  return focusedEventConfig(['event.extra.gold'], raw => {
    raw.inventory.maxLedgerEntries = limit;
    raw.probability.extraCap = 1;
    raw.rewards['reward.gold'].items = [{ type: 'GOLD', amount: '11' }, { type: 'GOLD', amount: '13' }];
  });
}

async function setup(t: test.TestContext, cfg: ReturnType<typeof settlementConfig>) {
  const path = await mkdtemp(join(tmpdir(), 'be009-r4-ledger-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const storage = await openNodeStore(path);
  let wall = cfg.world.anchorRealMs;
  const app = createPersistentGameApplication({
    storageDomain: 'r4-ledger', versions: versionsFor(cfg), engine: createProductionFishingEngine(),
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => wall, monotonicNowMs: () => 0 },
    storage,
  });
  const repo = () => new ThreeSlotSaveRepository({ ...storage, domain: 'r4-ledger', versions: versionsFor(cfg), newId: randomUUID });
  return { path, storage, app, repo, get wall() { return wall; }, advance(ms: number) { wall += ms; } };
}

for (const limit of [3, 2, 1]) {
  test(`R4-LEDGER-01: a legal settlement commits when the batch exceeds capacity ${limit}`, async t => {
    const cfg = settlementConfig(limit);
    const { app, storage, repo, advance } = await setup(t, cfg);
    unwrap(await app.initialize());
    const meta = app.read.commandMetadata();
    unwrap(await app.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'START_FISHING' } }));
    unwrap(await app.onHide());
    advance(6000);
    const result = await app.onShow();
    assert.equal(result.ok, true, JSON.stringify(result));
    const saved = await repo().load();
    assert.equal(saved.kind, 'VALID');
    const state = saved.state as GameState;
    assert.equal(state.gold, '124');
    assert.equal(state.stats.counts.goldIn, '24');
    assert.equal(state.ledger.length, Math.min(2, limit));
    assert.equal(state.ledger[state.ledger.length - 1].balanceAfter, '124');
    assert.equal(validateSaveState(state, versionsFor(cfg)).ok, true);
    assert.equal(app.read.player().gold, '124');
    const reopened = createPersistentGameApplication({
      storageDomain: 'r4-ledger', versions: versionsFor(cfg), engine: createProductionFishingEngine(),
      identity: { newId: randomUUID, seed32: () => 89 },
      clock: { wallNowMs: () => cfg.world.anchorRealMs + 6000, monotonicNowMs: () => 0 },
      storage,
    });
    unwrap(await reopened.initialize());
    assert.equal(reopened.read.player().gold, '124');
  });
}

test('R4-LEDGER-02: an existing old ledger plus a larger new batch trims as one transaction', async t => {
  const cfg = settlementConfig(1);
  const { app, repo, advance } = await setup(t, cfg);
  unwrap(await app.initialize());
  const before = app.read.commandMetadata();
  unwrap(await app.dispatch({
    seq: before.nextSeq, expectedRevision: before.revision, command: { type: 'BUY', offerId: 'offer.bait', quantity: '1' },
  }));
  const afterBuy = await repo().load();
  assert.equal(afterBuy.kind, 'VALID');
  assert.equal((afterBuy.state as GameState).gold, '90');
  const meta = app.read.commandMetadata();
  unwrap(await app.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'START_FISHING' } }));
  unwrap(await app.onHide());
  advance(6000);
  unwrap(await app.onShow());
  const saved = await repo().load();
  assert.equal(saved.kind, 'VALID');
  const state = saved.state as GameState;
  assert.equal(state.gold, '114');
  assert.equal(state.ledger.length, 1);
  assert.equal(state.ledger[0].balanceAfter, '114');
  assert.equal(validateSaveState(state, versionsFor(cfg)).ok, true);
});

test('R4-LEDGER-03: an offline auto-sale batch across many checkpoints keeps committing', async t => {
  const cfg = focusedEventConfig([], raw => {
    raw.inventory.maxLedgerEntries = 1;
    raw.warehouse[raw.initial.warehouseTierId].capacity = 1;
    raw.persistence.checkpointMaxNodes = 1;
    raw.probability.extraCap = 1;
  });
  const { app, storage, repo, advance } = await setup(t, cfg);
  unwrap(await app.initialize());
  const policies = app.read.policies();
  const meta = app.read.commandMetadata();
  unwrap(await app.dispatch({
    seq: meta.nextSeq, expectedRevision: meta.revision,
    command: { type: 'SET_POLICIES', policies: { ...policies, overflow: 'SELL_NEW' } },
  }));
  const startMeta = app.read.commandMetadata();
  unwrap(await app.dispatch({ seq: startMeta.nextSeq, expectedRevision: startMeta.revision, command: { type: 'START_FISHING' } }));
  unwrap(await app.onHide());
  advance(30_000);
  const shown = await app.onShow();
  assert.equal(shown.ok, true, JSON.stringify(shown));
  const saved = await repo().load();
  assert.equal(saved.kind, 'VALID');
  const state = saved.state as GameState;
  assert.equal(state.ledger.length, 1);
  assert.equal(state.ledger[0].balanceAfter, state.gold);
  assert.ok(BigInt(state.stats.counts.successes) > 0n);
  assert.ok(Object.keys(state.reports).length > 0);
  void storage;
});

test('R4-LEDGER-04: a legal positive and negative batch is accepted; an equal-inflation forgery is not', () => {
  const cfg = commandConfig(raw => { raw.inventory.maxLedgerEntries = 10; });
  const versions = versionsFor(cfg);
  const state = initializeState(cfg, { playerId: 'ledger', saveEpoch: 'r4.epoch', rootSeed: 42, at: cfg.world.anchorRealMs });
  const first = structuredClone(state) as GameState;
  recordGold(first, { config: cfg, reason: 'EVENT', delta: 10n });
  recordGold(first, { config: cfg, reason: 'BAIT_BUY', delta: -4n });
  assert.equal(first.gold, '106');
  assert.equal(first.ledger.length, 2);
  assert.equal(first.nextObjectSeq, '3');
  validateSaveTransition(state, first);

  const forged = structuredClone(first) as GameState;
  forged.stats.counts.goldIn = (BigInt(first.stats.counts.goldIn) + 10n).toString();
  forged.stats.counts.goldOut = (BigInt(first.stats.counts.goldOut) + 10n).toString();
  // Gold balance still nets to +6, but no entry was trimmed to explain the
  // equal +10 inflation.
  assert.throws(() => validateSaveTransition(state, forged), /ledger aggregate mismatch/);
});

test('R4-LEDGER-05: retained detail rewrites, illegal drops and capacity abuse stay rejected', async t => {
  const cfg = commandConfig(raw => { raw.inventory.maxLedgerEntries = 3; });
  const versions = versionsFor(cfg);
  const base = initializeState(cfg, { playerId: 'ledger', saveEpoch: 'r4.files', rootSeed: 42, at: cfg.world.anchorRealMs });
  recordGold(base, { config: cfg, reason: 'EVENT', delta: 50n });
  recordGold(base, { config: cfg, reason: 'BAIT_BUY', delta: -30n });
  const path = await mkdtemp(join(tmpdir(), 'be009-r4-ledger-files-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const storage = await openNodeStore(path);
  const repo = () => new ThreeSlotSaveRepository({ ...storage, domain: 'r4-ledger-files', versions, newId: randomUUID });
  const initial = repo();
  unwrap(await initial.beginEpoch(base.saveEpoch));
  assert.equal((await initial.commit(base, null)).kind, 'COMMITTED');

  const rewrite = structuredClone(base) as GameState;
  rewrite.ledger[0].delta = '60';
  rewrite.ledger[0].balanceAfter = '160';
  assert.equal((await repo().commit(rewrite, '1')).kind, 'FAILED');

  const drop = structuredClone(base) as GameState;
  drop.ledger.splice(0, 1);
  drop.gold = base.ledger[1].balanceAfter;
  drop.stats.counts.goldIn = '0';
  drop.stats.counts.goldOut = '30';
  assert.equal((await repo().commit(drop, '1')).kind, 'FAILED');

  const over = structuredClone(base) as GameState;
  over.ledger.push(
    { ...base.ledger[1], id: `${base.saveEpoch}:gold:3`, delta: '1', balanceAfter: (BigInt(base.gold) + 1n).toString() },
    { ...base.ledger[1], id: `${base.saveEpoch}:gold:4`, delta: '1', balanceAfter: (BigInt(base.gold) + 2n).toString() },
  );
  over.gold = (BigInt(base.gold) + 2n).toString();
  over.stats.counts.goldIn = '52';
  over.nextObjectSeq = '5';
  assert.equal((await repo().commit(over, '1')).kind, 'FAILED');

  const badSeq = structuredClone(base) as GameState;
  badSeq.ledger.push({ ...base.ledger[1], id: 'not-a-gold-id', delta: '1', balanceAfter: (BigInt(base.gold) + 1n).toString() });
  badSeq.gold = (BigInt(base.gold) + 1n).toString();
  badSeq.stats.counts.goldIn = '51';
  badSeq.nextObjectSeq = '4';
  assert.equal((await repo().commit(badSeq, '1')).kind, 'FAILED');
  assert.equal((await repo().load()).kind, 'VALID');
});
