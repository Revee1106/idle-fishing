/**
 * BE-010-R2 / R1-ISS-04, R1-ISS-05, AD-T06: GOLD claim window versus request
 * window, real offline reports, cross-business-day quota ownership, shared
 * premium-bait quota, exact SPEED reward time and EXTENSION one-shot semantics.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Command, GameState } from '@idle-fishing/contracts';
import { FakeClock, adSupplyConfig, commandConfig } from '../be-008/fixtures.ts';
import { makeR2Env, flush, type R2Env } from './r2-fixtures.ts';

const sellAll: Command = {
  type: 'SET_POLICIES',
  policies: {
    retain: [],
    sell: [{ id: 'sell.all', enabled: true, predicate: { type: 'WEIGHT', minG: 1 } }],
    overflow: 'STOP',
    replenish: { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'STOP' },
  },
} as Command;

async function fishing(env: R2Env): Promise<void> {
  assert.ok((await env.send({ type: 'START_FISHING' })).ok);
  const policies = await env.send(sellAll);
  assert.ok(policies.ok, JSON.stringify(policies));
}

async function offlineReport(env: R2Env, durationMs: number): Promise<{ reportId: string; endedAt: number }> {
  assert.ok((await env.app.onHide()).ok);
  env.clock.advance(durationMs);
  assert.ok((await env.app.onShow()).ok);
  await flush(4);
  const newest = (await env.newest())!;
  const report = Object.values(newest.reports).sort((a, b) => b.endedAt - a.endedAt)[0];
  assert.ok(report, 'the offline cycle produced a report');
  return { reportId: report.id, endedAt: report.endedAt };
}

function state(env: R2Env): GameState {
  const value = (env.app.read as unknown as { state?: () => GameState }).state;
  void value;
  return env.app.read.player() as unknown as GameState;
}

test('R2-05 GOLD: a report whose claim window expires during playback still pays the locked value once', async t => {
  const cfg = commandConfig(raw => {
    raw.ads.goldClaimWindowMs = 1_000;
    raw.inventory.maxClosedReports = 1;
  });
  const env = await makeR2Env(cfg);
  t.after(() => env.dispose());
  await fishing(env);
  const report = await offlineReport(env, 120_000);
  const before = Number(env.app.read.player().gold);
  const created = await env.begin({ kind: 'GOLD', reportId: report.reportId });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  env.timers.runDelay(0);
  await flush();
  const request = (await env.newest())!.ads.request!;
  // The claim window lapses during the playback; the request window is still open.
  env.clock.advance(2_000);
  assert.ok(env.clock.wallNowMs() > report.endedAt + 1_000);
  assert.ok(env.clock.wallNowMs() < request.expiresAt);
  env.deliver(id, 0);
  assert.ok((await env.app.tick()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'REWARDED');
  const newest = (await env.newest())!;
  const locked = newest.reports[report.reportId] ?? undefined;
  const reward = Number(newest.gold) - before;
  assert.ok(reward > 0, 'the locked report value was paid');
  if (locked) assert.equal(locked.adClaimed, true);
  assert.equal(newest.ads.request!.completedAt, newest.ads.request!.createdAt + 2_000);
  assert.equal(newest.ads.usedByDay[newest.ads.request!.quotaDay]?.GOLD, undefined,
    'GOLD never consumes the ordinary daily quota');
  assert.ok((await env.send({ type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' })).ok,
    'ordinary business continues after the claim');
  // A later closed report may be trimmed legally; the claimed ad report was preserved above.
  await offlineReport(env, 5_000);
  env.clock.advance(31_000);
  assert.ok((await env.app.tick()).ok);
  const trimmedState = (await env.newest())!;
  assert.equal(Object.keys(trimmedState.reports).length <= 1, true, 'closed history is trimmed to the capacity');
  assert.equal(trimmedState.ads.request!.status, 'REWARDED', 'trimming history never changes the terminal request');
});

test('R2-05 GOLD: an ad that outlives its request window fails without claiming the report', async t => {
  const cfg = commandConfig(raw => { raw.ads.requestTimeoutMs = 5_000; });
  const env = await makeR2Env(cfg);
  t.after(() => env.dispose());
  await fishing(env);
  const report = await offlineReport(env, 60_000);
  const before = Number(env.app.read.player().gold);
  const created = await env.begin({ kind: 'GOLD', reportId: report.reportId });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  env.timers.runDelay(0);
  await flush();
  env.clock.advance(6_000);
  env.deliver(id, 0);
  assert.ok((await env.app.tick()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'FAILED');
  assert.equal(env.app.read.adStatus()?.failureCode, 'AD_EXPIRED');
  const newest = (await env.newest())!;
  assert.equal(Number(newest.gold), before, 'an expired request pays nothing');
  assert.equal(newest.reports[report.reportId]?.adClaimed ?? false, false);
});

test('R2-05 GOLD: a report that already expired before initiation is rejected by the business gate', async t => {
  const cfg = commandConfig(raw => { raw.ads.goldClaimWindowMs = 1_000; });
  const env = await makeR2Env(cfg);
  t.after(() => env.dispose());
  await fishing(env);
  const report = await offlineReport(env, 60_000);
  env.clock.advance(1_500);
  const created = await env.begin({ kind: 'GOLD', reportId: report.reportId });
  assert.equal(created.ok, false);
  if (!created.ok) assert.equal(created.error.code, 'AD_EXPIRED');
  const newest = (await env.newest())!;
  assert.equal(newest.ads.request, undefined);
  assert.equal(newest.reports[report.reportId].adClaimed, false);
});

test('R2-05 CROSS-DAY: quota belongs to the initiation day and later history is trimmed legally', async t => {
  const cfg = commandConfig();
  const dayBoundary = 86_400_000n - 28_800_000n;
  const day = 19_676n;
  const nearMidnight = Number(day * 86_400_000n + dayBoundary - 1_000n);
  const env = await makeR2Env(cfg, { clock: new FakeClock(nearMidnight) });
  t.after(() => env.dispose());
  const created = await env.begin({ kind: 'SPEED' });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  env.timers.runDelay(0);
  await flush();
  env.clock.advance(2_000);
  env.deliver(id, 0);
  assert.ok((await env.app.tick()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'REWARDED');
  const newest = (await env.newest())!;
  assert.equal(newest.ads.request!.quotaDay, day.toString(), 'quota day is the initiation day');
  assert.equal(newest.ads.usedByDay[day.toString()]?.SPEED, 1);
  assert.equal(newest.ads.usedByDay[(day + 1n).toString()], undefined);
  assert.equal(newest.ads.quotaDay, (day + 1n).toString(), 'the business day advanced with the completion');
  // Two business days later the old day is legal history.
  env.clock.advance(2 * 86_400_000);
  assert.ok((await env.app.tick()).ok);
  const later = (await env.newest())!;
  assert.equal(later.ads.quotaDay, (day + 3n).toString());
  assert.deepEqual(later.ads.usedByDay, {});
  assert.ok((await env.send({ type: 'START_FISHING' })).ok, 'ordinary commits pass after the trim');
  // A new business day may start a fresh advertising request.
  const fresh = await env.begin({ kind: 'SPEED' });
  assert.ok(fresh.ok, JSON.stringify(fresh));
  const freshId = fresh.data.adRequestId!;
  env.timers.runDelay(0);
  await flush();
  env.complete(freshId, 0);
  assert.ok((await env.app.tick()).ok);
  const afterFresh = (await env.newest())!;
  assert.equal(afterFresh.ads.request!.quotaDay, (day + 3n).toString());
  assert.equal(afterFresh.ads.usedByDay[(day + 3n).toString()]?.SPEED, 1);
});

test('R2-05 SHARED BAIT: premium baits share one initiation-day quota group', async t => {
  const cfg = adSupplyConfig(raw => {
    raw.baits['bait.premium2'] = {
      ...raw.baits['bait.consumable'],
      id: 'bait.premium2', nameKey: 'name.bait.premium2', adSupplyTier: 'tier.premium',
    };
    raw.ads.baitSupply['bait.premium2'] = { count: '2', quotaGroup: 'ad.premium', dailyLimit: 1 };
    raw.offers['offer.premium2'] = {
      id: 'offer.premium2', item: { kind: 'BAIT', id: 'bait.premium2' }, priceGold: '10',
      condition: { type: 'ALL', children: [] }, enabled: true,
    };
  });
  const env = await makeR2Env(cfg);
  t.after(() => env.dispose());
  const first = await env.begin({ kind: 'BAIT', baitId: 'bait.consumable' });
  assert.ok(first.ok, JSON.stringify(first));
  const firstId = first.data.adRequestId!;
  env.timers.runDelay(0);
  await flush();
  env.complete(firstId, 0);
  assert.ok((await env.app.tick()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'REWARDED');
  const second = await env.begin({ kind: 'BAIT', baitId: 'bait.premium2' });
  assert.equal(second.ok, false, 'the shared group quota is already consumed');
  if (!second.ok) assert.equal(second.error.code, 'AD_LIMIT');
  // The next business day reopens both premium options.
  env.clock.advance(86_400_000);
  assert.ok((await env.app.tick()).ok);
  const reopened = await env.begin({ kind: 'BAIT', baitId: 'bait.premium2' });
  assert.ok(reopened.ok, JSON.stringify(reopened));
});

test('R2-05 SPEED: an already settled offline interval is never retroactively boosted', async t => {
  const cfg = commandConfig(raw => { raw.persistence.autoSaveIntervalMs = 1; });
  const control = await makeR2Env(cfg);
  t.after(() => control.dispose());
  await fishing(control);
  await offlineReport(control, 60_000);
  const controlSettled = (await control.newest())!;

  const env = await makeR2Env(cfg);
  t.after(() => env.dispose());
  await fishing(env);
  await offlineReport(env, 60_000);
  const settled = (await env.newest())!;
  assert.equal(settled.stats.counts.attempts, controlSettled.stats.counts.attempts, 'the settled interval is identical');
  assert.equal(settled.stats.counts.caughtWeightG, controlSettled.stats.counts.caughtWeightG);

  const created = await env.begin({ kind: 'SPEED' });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  env.timers.runDelay(0);
  await flush();
  env.complete(id, 0);
  assert.ok((await env.app.tick()).ok);
  const rewarded = (await env.newest())!;
  assert.equal(rewarded.ads.speedUntil, settled.cursorMs + cfg.ads.speedDurationMs,
    'speed starts exactly at the confirmed reward cursor');
  assert.equal(rewarded.stats.counts.attempts, settled.stats.counts.attempts, 'the reward itself captures nothing');
  assert.equal(rewarded.stats.counts.caughtWeightG, settled.stats.counts.caughtWeightG);

  control.clock.advance(10_000);
  assert.ok((await control.app.tick()).ok);
  env.clock.advance(10_000);
  assert.ok((await env.app.tick()).ok);
  const controlAfter = (await control.newest())!;
  const envAfter = (await env.newest())!;
  assert.ok(BigInt(envAfter.stats.counts.attempts) > BigInt(controlAfter.stats.counts.attempts),
    'only the post-reward interval is faster');
});

test('R2-05 SPEED: rewardAt is the confirmed pre-state cursor, not the receipt time', async t => {
  const cfg = commandConfig();
  const env = await makeR2Env(cfg);
  t.after(() => env.dispose());
  const created = await env.begin({ kind: 'SPEED' });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  env.timers.runDelay(0);
  await flush();
  assert.ok((await env.app.onHide()).ok);
  env.clock.advance(1_000);
  env.deliver(id, 0);
  env.clock.advance(5_000);
  assert.ok((await env.app.onShow()).ok);
  await flush(6);
  assert.equal(env.app.read.adStatus()?.status, 'REWARDED');
  const newest = (await env.newest())!;
  assert.equal(newest.ads.request!.completedAt, newest.ads.request!.createdAt + 1_000);
  assert.equal(newest.ads.speedUntil, newest.cursorMs + cfg.ads.speedDurationMs,
    'speed begins at the confirmed cursor after settlement, not at the receipt time');
  assert.ok(newest.ads.speedUntil > newest.ads.request!.completedAt! + cfg.ads.speedDurationMs);
});

test('R2-05 EXTENSION: the locked session keeps its allowance and only the next session grows once', async t => {
  const cfg = commandConfig();
  const permanent = 28_800_000;
  const env = await makeR2Env(cfg);
  t.after(() => env.dispose());
  const created = await env.begin({ kind: 'EXTENSION' });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  env.timers.runDelay(0);
  await flush();
  assert.ok((await env.app.onHide()).ok);
  env.clock.advance(60_000);
  env.deliver(id, 0);
  assert.ok((await env.app.onShow()).ok);
  await flush(6);
  assert.equal(env.app.read.adStatus()?.status, 'REWARDED');
  const rewarded = (await env.newest())!;
  assert.equal(rewarded.ads.nextOfflineExtensionMs, cfg.ads.extensionMs);
  const first = Object.values(rewarded.reports)[0];
  assert.equal(first.deadline - first.startedAt, permanent, 'the locked session was never extended retroactively');
  // The next session consumes the extension once and resets it.
  assert.ok((await env.app.onHide()).ok);
  env.clock.advance(1_000);
  const nextSession = (await env.newest())!;
  assert.equal(nextSession.offline!.allowanceMs, permanent + cfg.ads.extensionMs);
  assert.equal(nextSession.ads.nextOfflineExtensionMs, 0);
  assert.ok((await env.app.onShow()).ok);
  await flush(4);
  const second = Object.values((await env.newest())!.reports).sort((a, b) => b.endedAt - a.endedAt)[0];
  assert.equal(second.deadline - second.startedAt, permanent + cfg.ads.extensionMs);
  assert.equal((await env.newest())!.ads.nextOfflineExtensionMs, 0, 'the extension is consumed exactly once');
});

void state;
