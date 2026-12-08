import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { ThreeSlotSaveRepository, createGameApplication, createPersistentGameApplication } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/index.ts';
import { createProductionFishingEngine } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-core/src/engine/index.ts';
import { focusedEventConfig, unwrap, versionsFor } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-007/fixtures.ts';
import { openNodeStore } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-009/node-store.ts';

async function settle(t, keepEvents, alter, { sale = false, ms = 30_000 } = {}) {
  const config = focusedEventConfig(keepEvents, alter);
  const versions = versionsFor(config);
  const dir = await mkdtemp(join(tmpdir(), 'be009-r4-business-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const storage = await openNodeStore(dir);
  const domain = 'independent-r4-business';
  const repositoryOptions = { ...storage, domain, versions, newId: randomUUID };
  const read = () => new ThreeSlotSaveRepository(repositoryOptions).load();
  let wall = config.world.anchorRealMs;
  const commits = [];
  class Observed extends ThreeSlotSaveRepository {
    async commit(state, revision) {
      const result = await super.commit(state, revision);
      commits.push({ state: structuredClone(state), result });
      return result;
    }
  }
  const ports = {
    versions, engine: createProductionFishingEngine(), storageDomain: domain,
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => wall, monotonicNowMs: () => 0 },
  };
  const app = createGameApplication({ ...ports, save: new Observed(repositoryOptions) });
  assert.equal(unwrap(await app.initialize()).state, 'RUNNING');
  const dispatch = async command => {
    const meta = app.read.commandMetadata();
    return unwrap(await app.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command }));
  };
  if (sale) {
    await dispatch({ type: 'SET_POLICIES', policies: { ...app.read.policies(), overflow: 'SELL_NEW' } });
  }
  await dispatch({ type: 'START_FISHING' });
  unwrap(await app.onHide());
  const before = await read();
  assert.equal(before.kind, 'VALID');
  commits.length = 0;
  wall += ms;
  const shown = await app.onShow();
  assert.equal(shown.ok, true, JSON.stringify(shown));
  assert.ok(commits.length > 0);
  assert.ok(commits.every(commit => commit.result.kind === 'COMMITTED'));
  const after = await read();
  assert.equal(after.kind, 'VALID');
  assert.equal(BigInt(after.revision), BigInt(before.revision) + BigInt(commits.length));
  const reopened = createPersistentGameApplication({ ...ports, storage });
  assert.equal(unwrap(await reopened.initialize()).state, 'RUNNING');
  assert.equal(reopened.read.player().gold, after.state.gold);
  const ledger = after.state.ledger.map(e => [e.reason, e.delta, e.balanceAfter]);
  const report = Object.values(after.state.reports)[0];
  assert.ok(report, 'one actual offline report must be created');
  console.log('BUSINESS', JSON.stringify({ capacity: config.inventory.maxLedgerEntries,
    checkpointMaxNodes: config.persistence.checkpointMaxNodes, checkpointCommits: commits.length,
    revisions: [before.revision, after.revision], gold: [before.state.gold, after.state.gold],
    goldIn: after.state.stats.counts.goldIn, sales: report.acc.newFishAutoSaleGold, ledger }));
  return { before, after, commits, report, ledger };
}

test('Actual offline auto-sales exceed capacity both in a single checkpoint and across checkpoints', async t => {
  function scenario(limit, nodes) {
    return settle(t, [], raw => {
      raw.inventory.maxLedgerEntries = limit;
      raw.warehouse[raw.initial.warehouseTierId].capacity = 1;
      raw.persistence.checkpointMaxNodes = nodes;
      raw.probability.extraCap = 1;
    }, { sale: true });
  }
  const full = await scenario(100, 100_000);
  const batched = await scenario(1, 100_000);
  const incremental = await scenario(1, 1);
  assert.ok(full.ledger.filter(([reason]) => reason === 'AUTO_SALE').length > 1);
  let sequence = BigInt(batched.before.state.nextObjectSeq);
  let maxAllocations = 0n;
  for (const { state } of batched.commits) {
    const next = BigInt(state.nextObjectSeq);
    if (next - sequence > maxAllocations) maxAllocations = next - sequence;
    sequence = next;
  }
  assert.ok(maxAllocations > 1n, 'a checkpoint must include more allocations than capacity');
  assert.ok(incremental.commits.length > batched.commits.length);
  for (const current of [batched, incremental]) {
    assert.deepEqual(current.ledger, full.ledger.slice(-1));
    assert.equal(current.report.acc.newFishAutoSaleGold, full.report.acc.newFishAutoSaleGold);
    assert.ok(BigInt(current.report.acc.newFishAutoSaleGold) > 0n);
    assert.equal(current.after.state.stats.counts.goldIn, full.after.state.stats.counts.goldIn);
    assert.equal(current.after.state.gold, full.after.state.gold);
  }
});

test('An actual duplicate-rod reward cascade records two incomes despite capacity 1', async t => {
  const { after, ledger } = await settle(t, ['event.extra.dup'], raw => {
    raw.inventory.maxLedgerEntries = 1;
    raw.probability.extraCap = 1;
    raw.events['event.extra.dup'].claimKey = 'claim.review.duplicate';
    raw.rewards['reward.specialRod'].items = [
      { type: 'EQUIPMENT', equipmentId: 'rod.special', duplicateRewardId: 'reward.gold' },
      { type: 'EQUIPMENT', equipmentId: 'rod.special', duplicateRewardId: 'reward.gold' },
    ];
    raw.rewards['reward.gold'].items = [{ type: 'GOLD', amount: '11' }, { type: 'GOLD', amount: '13' }];
  }, { ms: 6000 });
  assert.ok(after.state.ownedRods.includes('rod.special'));
  assert.equal(after.state.gold, '124');
  assert.equal(after.state.stats.counts.goldIn, '24');
  assert.deepEqual(ledger, [['EVENT', '13', '124']]);
});

