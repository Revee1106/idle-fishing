/**
 * BE-010-R2 / BE10-R1-PRECHECK-01: the terminal advertising request survives
 * ordinary commits. Only a real COMPLETED -> REWARDED transform pays, consumes
 * quota and claims a GOLD report. REWARDED -> REWARDED must behave like any
 * other confirmed business fact, while legal history trimming stays allowed.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { AdTarget, GameState } from '@idle-fishing/contracts';
import { ThreeSlotSaveRepository } from '../../../packages/game-application/src/index.ts';
import { applyAdReward } from '../../../packages/game-application/src/ad-reward.ts';
import { adSupplyConfig, commandConfig } from '../be-008/fixtures.ts';
import { openNodeStore } from '../be-009/node-store.ts';
import {
  R2_EPOCH, adVerifier, attachReport, clone, engineAdvance, initialFor, makeR2Env, ordinaryStep, versionResolver,
} from './r2-fixtures.ts';

const cfgBase = commandConfig();
const cfgSupply = adSupplyConfig();

interface RepoKit {
  readonly repo: ThreeSlotSaveRepository;
  readonly files: Awaited<ReturnType<typeof openNodeStore>>['files'];
  readonly initial: GameState;
  commit(state: GameState): Promise<string>;
  close(): Promise<void>;
}

async function repoKit(cfg = cfgBase, prepare?: (state: GameState) => void): Promise<RepoKit> {
  const dir = await mkdtemp(join(tmpdir(), 'idle-fishing-be010-r2-repo-'));
  const store = await openNodeStore(dir);
  const versions = versionResolver(cfg);
  const repo = new ThreeSlotSaveRepository({
    domain: 'be010-r2-repo', files: store.files, lock: store.lock, versions,
    newId: randomUUID, usage: 'AUTOMATED_TEST', adRewardVerifier: adVerifier(versions),
  });
  assert.equal((await repo.beginEpoch(R2_EPOCH)).ok, true);
  let revision: string | null = null;
  const commit = async (state: GameState): Promise<string> => {
    const result = await repo.commit(state, revision);
    if (result.kind !== 'COMMITTED') throw new Error(JSON.stringify(result));
    revision = result.revision;
    return revision;
  };
  const initial = initialFor(cfg);
  prepare?.(initial);
  await commit(initial);
  return {
    repo, files: store.files, initial, commit,
    close: async () => { await rm(dir, { recursive: true, force: true }); },
  };
}

async function expectRejected(kit: RepoKit, state: GameState): Promise<string> {
  const result = await kit.repo.commit(state, await currentRevision(kit));
  assert.equal(result.kind, 'FAILED', JSON.stringify(result));
  return result.kind === 'FAILED' ? result.detail : '';
}

async function currentRevision(kit: RepoKit): Promise<string> {
  const load = await kit.repo.load();
  assert.equal(load.kind, 'VALID');
  return load.kind === 'VALID' ? load.revision : '0';
}

function createdFor(base: GameState, target: AdTarget, quotaGroup = target.kind): GameState {
  const next = clone(base);
  next.ads.nextSeq = '2';
  next.ads.request = {
    id: `${next.saveEpoch}:ad:1`, seq: '1', expiresAt: next.cursorMs + 60_000, target,
    status: 'CREATED', createdAt: next.cursorMs, quotaDay: next.ads.quotaDay, quotaGroup,
    configVersion: next.version.configVersion,
    ...(target.kind === 'SPEED' || target.kind === 'EXTENSION' ? { durationMs: 1_800_000 } : {}),
    ...(target.kind === 'GOLD' ? { reward: next.reports[target.reportId].adRewardGold } : {}),
  };
  next.stateRevision = (BigInt(next.stateRevision) + 1n).toString();
  return next;
}

function advanceStatus(created: GameState, status: 'CREATED' | 'SHOWING' | 'COMPLETED' |
'FAILED' | 'CANCELLED'): GameState {
  const next = clone(created);
  const request = next.ads.request!;
  request.status = status;
  if (status === 'COMPLETED') request.completedAt = next.cursorMs + 100;
  if (status === 'FAILED' || status === 'CANCELLED') {
    request.failureCode = status === 'FAILED' ? 'AD_EXPIRED' : 'AD_CANCELLED';
    next.ads.lastTerminalSeq = request.seq;
  }
  next.stateRevision = (BigInt(next.stateRevision) + 1n).toString();
  return next;
}

test('R2-01 REPO: an ordinary commit after REWARDED succeeds for SPEED and GOLD', async () => {
  const kit = await repoKit();
  try {
    const created = createdFor(kit.initial, { kind: 'SPEED' });
    await kit.commit(created);
    const completed = advanceStatus(created, 'COMPLETED');
    await kit.commit(completed);
    const rewarded = applyAdReward(completed, versionResolver(cfgBase), 'AUTOMATED_TEST');
    await kit.commit(rewarded);
    assert.equal(rewarded.ads.request!.status, 'REWARDED');
    assert.equal(rewarded.ads.usedByDay[rewarded.ads.request!.quotaDay]?.SPEED, 1);
    // The exact regression: a plain business advance must not demand a second reward.
    await kit.commit(ordinaryStep(rewarded, 1_000));
    await kit.commit(ordinaryStep(rewarded, 2_000));
  } finally {
    await kit.close();
  }
  const goldKit = await repoKit(cfgBase, state => { attachReport(state, cfgBase); state.gold = '100'; });
  try {
    const reportId = `${R2_EPOCH}:report:1`;
    const goldCreated = createdFor(goldKit.initial, { kind: 'GOLD', reportId });
    await goldKit.commit(goldCreated);
    const goldCompleted = advanceStatus(goldCreated, 'COMPLETED');
    await goldKit.commit(goldCompleted);
    const goldRewarded = applyAdReward(goldCompleted, versionResolver(cfgBase), 'AUTOMATED_TEST');
    assert.equal(goldRewarded.reports[reportId].adClaimed, true);
    await goldKit.commit(goldRewarded);
    // REWARDED -> REWARDED keeps the claimed report and allows ordinary work.
    await goldKit.commit(ordinaryStep(goldRewarded, 1_000));
    // A claimed report is closed history: its legal trim is not a re-claim.
    const trimmed = ordinaryStep(goldRewarded, 1_000);
    delete trimmed.reports[reportId];
    await goldKit.commit(trimmed);
  } finally {
    await goldKit.close();
  }
});

test('R2-01 REPO: an ordinary commit cannot rewrite REWARDED terminal facts or quota', async () => {
  const kit = await repoKit();
  try {
    const created = createdFor(kit.initial, { kind: 'SPEED' });
    await kit.commit(created);
    const completed = advanceStatus(created, 'COMPLETED');
    await kit.commit(completed);
    const rewarded = applyAdReward(completed, versionResolver(cfgBase), 'AUTOMATED_TEST');
    await kit.commit(rewarded);

    const rewritten = ordinaryStep(rewarded, 1_000);
    rewritten.ads.request!.completedAt = rewarded.ads.request!.completedAt! + 1;
    assert.match(await expectRejected(kit, rewritten), /ads\.completedAt/);

    const extraQuota = ordinaryStep(rewarded, 1_000);
    const day = extraQuota.ads.request!.quotaDay;
    extraQuota.ads.usedByDay[day] = { ...(extraQuota.ads.usedByDay[day] ?? {}), SPEED: 2 };
    assert.match(await expectRejected(kit, extraQuota), /ads\.quota/);

    const foreignGroup = ordinaryStep(rewarded, 1_000);
    foreignGroup.ads.usedByDay[day] = { ...(foreignGroup.ads.usedByDay[day] ?? {}), EXTENSION: 1 };
    assert.match(await expectRejected(kit, foreignGroup), /ads\.quota/);

    const relocked = ordinaryStep(rewarded, 1_000);
    relocked.ads.request!.expiresAt = rewarded.ads.request!.expiresAt + 1;
    assert.match(await expectRejected(kit, relocked), /ads\.lock/);
  } finally {
    await kit.close();
  }
  const goldKit = await repoKit(cfgBase, state => { attachReport(state, cfgBase); });
  try {
    const reportId = `${R2_EPOCH}:report:1`;
    const goldCreated = createdFor(goldKit.initial, { kind: 'GOLD', reportId });
    await goldKit.commit(goldCreated);
    const goldCompleted = advanceStatus(goldCreated, 'COMPLETED');
    await goldKit.commit(goldCompleted);
    const goldRewarded = applyAdReward(goldCompleted, versionResolver(cfgBase), 'AUTOMATED_TEST');
    await goldKit.commit(goldRewarded);
    const unclaim = ordinaryStep(goldRewarded, 1_000);
    unclaim.reports[reportId].adClaimed = false;
    assert.match(await expectRejected(goldKit, unclaim), /ads\.goldClaim/);
  } finally {
    await goldKit.close();
  }
  const cancelKit = await repoKit(cfgBase, state => { attachReport(state, cfgBase); });
  try {
    const reportId = `${R2_EPOCH}:report:1`;
    const created = createdFor(cancelKit.initial, { kind: 'GOLD', reportId });
    await cancelKit.commit(created);
    const cancelled = advanceStatus(created, 'CANCELLED');
    await cancelKit.commit(cancelled);
    // A cancelled request leaves an unclaimed, still-claimable report that may
    // not be dropped as if it were closed history.
    const dropped = ordinaryStep(cancelled, 1_000);
    delete dropped.reports[reportId];
    assert.match(await expectRejected(cancelKit, dropped), /ads\.goldClaim\.trim/);
  } finally {
    await cancelKit.close();
  }
});

test('R2-01 REPO: day-rollover trims pass, retained-day quota deletion is rejected', async () => {
  const kit = await repoKit();
  try {
    const created = createdFor(kit.initial, { kind: 'SPEED' });
    await kit.commit(created);
    const completed = advanceStatus(created, 'COMPLETED');
    await kit.commit(completed);
    const rewarded = applyAdReward(completed, versionResolver(cfgBase), 'AUTOMATED_TEST');
    await kit.commit(rewarded);
    const day = BigInt(rewarded.ads.quotaDay);
    const dayStart = (offset: bigint): number => Number((day + offset) * 86_400_000n - 28_800_000n + 1_000n);
    // Move inside the next business day: the old day stays as the previous day.
    const nextDay = engineAdvance(cfgBase, rewarded, dayStart(1n));
    nextDay.stateRevision = (BigInt(nextDay.stateRevision) + 1n).toString();
    assert.equal(nextDay.ads.quotaDay, (day + 1n).toString());
    assert.equal(nextDay.ads.usedByDay[day.toString()]?.SPEED, 1);
    await kit.commit(nextDay);
    // Deleting the still-retained previous day is an illegal quota bypass.
    const tampered = ordinaryStep(nextDay, 1_000);
    tampered.ads.usedByDay = {};
    assert.match(await expectRejected(kit, tampered), /ads\.quota\.trim/);
    // Two days later the old day is legal history and may be gone.
    const later = engineAdvance(cfgBase, nextDay, dayStart(3n));
    later.stateRevision = (BigInt(later.stateRevision) + 1n).toString();
    assert.equal(later.ads.quotaDay, (day + 3n).toString());
    assert.deepEqual(later.ads.usedByDay, {});
    await kit.commit(later);
  } finally {
    await kit.close();
  }
});

test('R2-01 REPO: a new CREATED request replaces a terminal one without quota changes', async () => {
  const kit = await repoKit();
  try {
    const created = createdFor(kit.initial, { kind: 'SPEED' });
    await kit.commit(created);
    const completed = advanceStatus(created, 'COMPLETED');
    await kit.commit(completed);
    const rewarded = applyAdReward(completed, versionResolver(cfgBase), 'AUTOMATED_TEST');
    await kit.commit(rewarded);
    const next = clone(rewarded);
    next.cursorMs += 1_000;
    next.clock.highWaterMs = next.cursorMs;
    next.clock.lastWallMs = next.cursorMs;
    next.stateRevision = (BigInt(next.stateRevision) + 1n).toString();
    next.ads.request = {
      id: `${next.saveEpoch}:ad:2`, seq: '2', expiresAt: next.cursorMs + 60_000, target: { kind: 'SPEED' },
      status: 'CREATED', createdAt: next.cursorMs, quotaDay: next.ads.quotaDay, quotaGroup: 'SPEED',
      configVersion: next.version.configVersion, durationMs: 1_800_000,
    };
    next.ads.nextSeq = '3';
    await kit.commit(next);

    const forged = clone(next);
    forged.cursorMs += 1_000;
    forged.clock.highWaterMs = forged.cursorMs;
    forged.stateRevision = (BigInt(forged.stateRevision) + 1n).toString();
    forged.ads.usedByDay[forged.ads.request!.quotaDay] = { SPEED: 2 };
    assert.match(await expectRejected(kit, forged), /ads\.quota/);

    const kit2 = await repoKit();
    try {
      const created2 = createdFor(kit2.initial, { kind: 'SPEED' });
      await kit2.commit(created2);
      const showing = advanceStatus(created2, 'SHOWING');
      await kit2.commit(showing);
      const replaced = ordinaryStep(showing, 1_000);
      replaced.ads.request = {
        id: `${replaced.saveEpoch}:ad:2`, seq: '2', expiresAt: replaced.cursorMs + 60_000,
        target: { kind: 'SPEED' }, status: 'CREATED', createdAt: replaced.cursorMs,
        quotaDay: replaced.ads.quotaDay, quotaGroup: 'SPEED', configVersion: replaced.version.configVersion,
        durationMs: 1_800_000,
      };
      replaced.ads.nextSeq = '3';
      assert.match(await expectRejected(kit2, replaced), /ads\.(activeReplacement|request)/);
    } finally {
      await kit2.close();
    }
  } finally {
    await kit.close();
  }
});

test('R2-01 REPO: every unchanged request status survives an ordinary commit', async () => {
  const statuses = ['CREATED', 'SHOWING', 'COMPLETED', 'FAILED', 'CANCELLED'] as const;
  for (const status of statuses) {
    const kit = await repoKit();
    try {
      const created = createdFor(kit.initial, { kind: 'SPEED' });
      await kit.commit(created);
      const base = status === 'CREATED' ? created : advanceStatus(created, status);
      if (status !== 'CREATED') await kit.commit(base);
      await kit.commit(ordinaryStep(base, 1_000));
      await kit.commit(ordinaryStep(base, 2_000));
    } finally {
      await kit.close();
    }
  }
  const kit = await repoKit();
  try {
    const created = createdFor(kit.initial, { kind: 'SPEED' });
    await kit.commit(created);
    const completed = advanceStatus(created, 'COMPLETED');
    await kit.commit(completed);
    const rewarded = applyAdReward(completed, versionResolver(cfgBase), 'AUTOMATED_TEST');
    await kit.commit(rewarded);
    await kit.commit(ordinaryStep(rewarded, 1_000));
  } finally {
    await kit.close();
  }
});

// ---------------------------------------------------------------------------
// End-to-end cycles over the real three-slot store and physical files.
// ---------------------------------------------------------------------------

interface Cycle {
  readonly name: string;
  readonly cfg: ReturnType<typeof adSupplyConfig>;
  readonly target: AdTarget;
  readonly prepare?: (state: GameState) => void;
  readonly expectedReward: (state: GameState) => void;
}

const cycles: Cycle[] = [
  {
    name: 'SPEED', cfg: cfgSupply, target: { kind: 'SPEED' },
    expectedReward: state => {
      assert.ok(state.ads.speedUntil > state.cursorMs);
      assert.equal(state.ads.speedMultiplier, 2);
    },
  },
  {
    name: 'EXTENSION', cfg: cfgSupply, target: { kind: 'EXTENSION' },
    expectedReward: state => {
      assert.equal(state.ads.nextOfflineExtensionMs, 1_800_000);
    },
  },
  {
    name: 'GOLD', cfg: cfgSupply, target: { kind: 'GOLD', reportId: `${R2_EPOCH}:report:1` },
    prepare: state => { attachReport(state, cfgSupply); },
    expectedReward: state => {
      assert.equal(state.reports[`${R2_EPOCH}:report:1`].adClaimed, true);
      assert.equal(state.ledger.filter(entry => entry.reason === 'AD').length, 1);
    },
  },
  {
    name: 'BAIT', cfg: cfgSupply, target: { kind: 'BAIT', baitId: 'bait.consumable' },
    prepare: state => { state.baitStock['bait.consumable'] = '0'; state.gold = '1000'; },
    expectedReward: state => {
      assert.equal(state.baitStock['bait.consumable'], '5');
    },
  },
  {
    name: 'RESET', cfg: cfgSupply, target: { kind: 'RESET' },
    prepare: state => { state.allocated.strength = '3'; state.totalPointsGranted = '3'; state.unspentPoints = '0'; },
    expectedReward: state => {
      assert.equal(state.allocated.strength, '0');
      assert.equal(state.unspentPoints, '3');
    },
  },
];

for (const cycle of cycles) {
  test(`R2-01 E2E ${cycle.name}: reward, ordinary business, recovery, reopen, next ad and no duplicate`, async t => {
    const env = await makeR2Env(cycle.cfg, cycle.prepare === undefined ? {} : { seed: { mutate: cycle.prepare } });
    t.after(() => env.dispose());
    const created = await env.begin(cycle.target);
    assert.ok(created.ok, JSON.stringify(created));
    const id = created.data.adRequestId!;
    env.complete(id);
    assert.ok((await env.app.tick()).ok);
    assert.equal(env.app.read.adStatus()?.status, 'REWARDED');
    const first = (await env.physical())[0]!;
    assert.equal(first.state.ads.request!.status, 'REWARDED');
    assert.equal(first.state.ads.request!.id, id);
    assert.ok(first.state.ads.request!.completedAt !== undefined);
    cycle.expectedReward(first.state);
    const goldAfterReward = first.state.gold;
    const adLedgerAfterReward = first.state.ledger.filter(entry => entry.reason === 'AD').length;
    const quotaGroup = first.state.ads.request!.target.kind === 'GOLD'
      ? 'GOLD' : first.state.ads.request!.quotaGroup;
    const quotaAfterReward = first.state.ads.usedByDay[first.state.ads.request!.quotaDay]?.[quotaGroup] ?? 0;
    console.log(`R2-01 ${cycle.name} reward`, JSON.stringify({
      physicalRevision: first.revision, gold: goldAfterReward, quota: { day: first.state.ads.request!.quotaDay, group: quotaGroup, used: quotaAfterReward },
      status: first.state.ads.request!.status, completedAt: first.state.ads.request!.completedAt, calls: env.ad.targets.length,
    }));

    // 1. Legal ordinary asset command (the exact regression).
    const bought = await env.send({ type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' });
    assert.ok(bought.ok, JSON.stringify(bought));
    // 2. Real fishing progress with persistence.
    assert.ok((await env.send({ type: 'START_FISHING' })).ok);
    env.clock.advance(3_500);
    assert.ok((await env.app.tick()).ok);
    assert.ok((await env.app.tick()).ok);
    const progressed = (await env.physical())[0]!;
    assert.ok(BigInt(progressed.state.stats.counts.attempts) > 0n, 'fishing advanced and was persisted');
    // 3. Background and foreground recovery.
    assert.ok((await env.app.onHide()).ok);
    env.clock.advance(60_000);
    assert.ok((await env.app.onShow()).ok);
    const recovered = (await env.physical())[0]!;
    assert.equal(recovered.state.ads.request!.status, 'REWARDED');
    assert.equal(recovered.state.ads.request!.id, id);
    // 4. Reopen the real save.
    const reopened = await env.reopen();
    assert.equal(reopened.app.read.adStatus()?.status, 'REWARDED');
    assert.equal(reopened.app.read.player().gold, recovered.state.gold);
    // 5. Start the next legal advertising request.
    const next = await reopened.begin({ kind: 'SPEED' });
    assert.ok(next.ok, JSON.stringify(next));
    reopened.timers.runDelay(0);
    assert.ok((await reopened.app.tick()).ok);
    const nextId = next.data.adRequestId!;
    assert.notEqual(nextId, id);
    // 6. A cancelled second request pays nothing.
    reopened.ad.cancel(nextId);
    assert.ok((await reopened.app.tick()).ok);
    assert.equal(reopened.app.read.adStatus()?.status, 'CANCELLED');
    const settled = (await reopened.physical())[0]!;
    assert.equal(settled.state.gold, recovered.state.gold, 'the first reward is never repeated');
    assert.equal(
      settled.state.ledger.filter(entry => entry.reason === 'AD').length, adLedgerAfterReward,
      'no duplicate advertising ledger entry',
    );
    // 7. Quota and terminal state stay exactly once.
    assert.deepEqual(settled.state.ads.usedByDay, first.state.ads.usedByDay, 'success quota is not consumed twice');
    assert.equal(settled.state.ads.request!.status, 'CANCELLED', 'the second request is the only active terminal');
    // 8. No illegal persistence freeze; business continues.
    assert.equal(reopened.app.read.persistence().status, 'READY');
    assert.ok((await reopened.send({ type: 'STOP_FISHING' })).ok);
    console.log(`R2-01 ${cycle.name} closed`, JSON.stringify({
      physicalRevision: settled.revision, gold: settled.state.gold, status: settled.state.ads.request!.status,
      quota: settled.state.ads.usedByDay, calls: env.ad.targets.length + reopened.ad.targets.length,
    }));
  });
}
