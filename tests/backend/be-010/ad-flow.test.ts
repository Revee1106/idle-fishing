import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FakeAdProvider, adSupplyConfig, appHarness, commandConfig, offlineReport, validStateLoad, versionsFor,
  type AppHarness,
} from '../be-008/fixtures.ts';
import { applyAdReward } from '../../../packages/game-application/src/ad-reward.ts';
import type { Command, GameState } from '@idle-fishing/contracts';
import { initializeState } from '../../../packages/game-core/src/engine/index.ts';

function meta(h: AppHarness) {
  return h.app.read.commandMetadata();
}

async function dispatch(h: AppHarness, command: Command) {
  const current = meta(h);
  return h.app.dispatch({ seq: current.nextSeq, expectedRevision: current.revision, command });
}

async function ready(
  cfg: ReturnType<typeof commandConfig>, ad: FakeAdProvider, mutate?: (state: GameState) => void,
): Promise<AppHarness> {
  const load = mutate === undefined ? undefined : validStateLoad(cfg, mutate);
  const h = appHarness(cfg, { ad, ...(load === undefined ? {} : { load }) });
  const init = await h.app.initialize();
  assert.ok(init.ok, JSON.stringify(init));
  return h;
}

function complete(h: AppHarness, ad: FakeAdProvider, id: string, offset = 100): void {
  h.timers.runDelay(0);
  h.clock.advance(offset);
  ad.emit(id, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: h.clock.monotonicNowMs(),
    receivedAtWallMs: h.clock.wallNowMs(),
  });
}

test('BE-010 CREATE: BEGIN_AD persists CREATED, starts playback once and blocks player writes', async () => {
  const ad = new FakeAdProvider();
  const h = await ready(commandConfig(), ad);
  const revision = meta(h).revision;
  const created = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'SPEED' } });
  assert.ok(created.ok, JSON.stringify(created));
  h.timers.runDelay(0);
  assert.ok((await h.app.tick()).ok);
  const id = created.data.adRequestId!;
  assert.equal(id, ad.requestIds[0]);
  assert.equal(ad.targets.length, 1);
  assert.ok(['CREATED', 'SHOWING'].includes(h.app.read.adStatus()?.status ?? ''));
  assert.ok(BigInt(meta(h).revision) > BigInt(revision), 'request creation is a real commit');

  const blocked = await dispatch(h, { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.equal(blocked.error.code, 'AD_IN_PROGRESS');
  assert.ok(h.app.read.player(), 'read-only projection stays available');

  ad.cancel(id);
  assert.ok((await h.app.tick()).ok);
  assert.equal(h.app.read.adStatus()?.status, 'CANCELLED');
  const reopened = await dispatch(h, { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' });
  if (!reopened.ok) assert.notEqual(reopened.error.code, 'AD_IN_PROGRESS');
});

test('BE-010 SPEED: trustworthy completion rewards once and consumes the initiation-day quota', async () => {
  const ad = new FakeAdProvider();
  const h = await ready(commandConfig(), ad);
  const created = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'SPEED' } });
  assert.ok(created.ok);
  complete(h, ad, created.data.adRequestId!);
  assert.ok((await h.app.tick()).ok);
  assert.equal(h.app.read.adStatus()?.status, 'REWARDED');
  const committed = h.save.committed!.state;
  const request = committed.ads.request!;
  assert.equal(request.status, 'REWARDED');
  assert.ok(request.completedAt !== undefined);
  assert.equal(committed.ads.usedByDay[request.quotaDay]?.['SPEED'], 1);
  assert.ok(committed.ads.speedUntil > committed.cursorMs);
});

test('BE-010 TIME: a completion without trustworthy evidence fails as AD_TIME_UNVERIFIED', async () => {
  const ad = new FakeAdProvider();
  const h = await ready(commandConfig(), ad);
  const created = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'SPEED' } });
  assert.ok(created.ok);
  h.timers.runDelay(0);
  ad.emit(created.data.adRequestId!, { result: 'COMPLETED' });
  assert.ok((await h.app.tick()).ok);
  assert.equal(h.app.read.adStatus()?.status, 'FAILED');
  assert.equal(h.app.read.adStatus()?.failureCode, 'AD_TIME_UNVERIFIED');
});

test('BE-010 TIMEOUT: the application arbiter fails at expiresAt+1 and releases the request', async () => {
  const ad = new FakeAdProvider();
  const h = await ready(adSupplyConfig(), ad);
  const created = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'SPEED' } });
  assert.ok(created.ok);
  h.timers.runDelay(0);
  const committed = h.save.committed!.state;
  const timeout = committed.ads.request!.expiresAt - committed.cursorMs;
  h.clock.advance(timeout + 1);
  assert.ok((await h.app.tick()).ok);
  assert.equal(h.app.read.adStatus()?.status, 'FAILED');
  assert.equal(h.app.read.adStatus()?.failureCode, 'AD_EXPIRED');
});

test('BE-010 GOLD: the locked report value is paid once, an AD ledger entry is written and the report is claimed', async () => {
  const ad = new FakeAdProvider();
  const cfg = commandConfig();
  const h = await ready(cfg, ad, state => {
    const report = offlineReport(state);
    state.reports[report.id] = report;
  });
  const before = BigInt(h.app.read.player().gold);
  const created = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'GOLD', reportId: 'loaded.epoch:report:1' } });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  complete(h, ad, id);
  ad.emit(id, { result: 'COMPLETED', receivedAtMonotonicMs: h.clock.monotonicNowMs(), receivedAtWallMs: h.clock.wallNowMs() });
  assert.ok((await h.app.tick()).ok);
  assert.equal(h.app.read.adStatus()?.status, 'REWARDED');
  const committed = h.save.committed!.state;
  assert.ok(BigInt(committed.gold) >= before + 5n);
  assert.equal(committed.reports['loaded.epoch:report:1'].adClaimed, true);
  const adEntries = committed.ledger.filter(entry => entry.reason === 'AD');
  assert.equal(adEntries.length, 1);
  assert.equal(adEntries[0].delta, '5');
  assert.equal(committed.ads.request!.status, 'REWARDED');
});

test('BE-010 BAIT: the locked reservation is fulfilled atomically without exceeding the stock limit', async () => {
  const ad = new FakeAdProvider();
  const cfg = adSupplyConfig(raw => {
    raw.ads.baitSupply['bait.consumable'] = { count: '2', quotaGroup: 'ad.premium', dailyLimit: 1 };
    raw.inventory.baitStockLimit = '10';
  });
  const h = await ready(cfg, ad, state => {
    state.baitStock['bait.consumable'] = '8';
    state.gold = '1000';
  });
  const created = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'BAIT', baitId: 'bait.consumable' } });
  assert.ok(created.ok, JSON.stringify(created));
  complete(h, ad, created.data.adRequestId!);
  assert.ok((await h.app.tick()).ok);
  assert.equal(h.app.read.adStatus()?.status, 'REWARDED');
  assert.equal(h.app.read.inventory().baitStock['bait.consumable'], '10');
  const committed = h.save.committed!.state;
  assert.equal(committed.ads.usedByDay[committed.ads.request!.quotaDay]?.['ad.premium'], 1);
});

test('BE-010 RESET: the reward returns allocated points without changing paid/free reset counters', async () => {
  const ad = new FakeAdProvider();
  const h = await ready(commandConfig(), ad, state => {
    state.allocated.strength = '3';
    state.unspentPoints = '0';
  });
  const created = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'RESET' } });
  assert.ok(created.ok, JSON.stringify(created));
  complete(h, ad, created.data.adRequestId!);
  assert.ok((await h.app.tick()).ok);
  assert.equal(h.app.read.adStatus()?.status, 'REWARDED');
  const committed = h.save.committed!.state;
  assert.equal(committed.allocated.strength, '0');
  assert.equal(committed.unspentPoints, '3');
  assert.equal(committed.paidResets, '0');
  assert.equal(committed.freeResetsUsed, 0);
});

test('BE-010 EXTENSION: the formal cap does not subtract the stored extension twice (AD-T04)', () => {
  const hour = 3_600_000;
  const cfg = commandConfig(raw => {
    raw.offline.maxMs = 24 * hour;
    raw.offline.tiers = [
      { minLevel: '1', allowanceMs: 8 * hour },
      { minLevel: '2', allowanceMs: 20 * hour },
      { minLevel: '3', allowanceMs: 24 * hour },
    ];
    raw.ads.extensionMs = 2 * hour;
  });
  const state = initializeState(cfg, {
    playerId: 'ad.player', saveEpoch: 'ad.epoch', rootSeed: 89, at: cfg.world.anchorRealMs,
  });
  state.level = '2';
  state.ads.nextOfflineExtensionMs = 3 * hour;
  state.ads.request = {
    id: 'ad.epoch:ad:1', seq: '1', expiresAt: state.cursorMs + 60_000, target: { kind: 'EXTENSION' },
    status: 'COMPLETED', createdAt: state.cursorMs, completedAt: state.cursorMs + 100,
    quotaDay: state.ads.quotaDay, quotaGroup: 'EXTENSION', configVersion: state.version.configVersion,
    durationMs: 2 * hour,
  };
  const rewarded = applyAdReward(state, versionsFor(cfg), 'AUTOMATED_TEST');
  assert.equal(rewarded.ads.nextOfflineExtensionMs, 4 * hour);
  assert.equal(rewarded.ads.request!.status, 'REWARDED');
});

test('BE-010 DUPLICATE: a repeated platform notification cannot reward twice', async () => {
  const ad = new FakeAdProvider();
  const cfg = commandConfig();
  const h = await ready(cfg, ad, state => {
    const report = offlineReport(state);
    state.reports[report.id] = report;
  });
  const created = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'GOLD', reportId: 'loaded.epoch:report:1' } });
  assert.ok(created.ok);
  const id = created.data.adRequestId!;
  complete(h, ad, id);
  ad.emit(id, { result: 'COMPLETED', receivedAtMonotonicMs: h.clock.monotonicNowMs(), receivedAtWallMs: h.clock.wallNowMs() });
  assert.ok((await h.app.tick()).ok);
  const first = h.save.committed!.state;
  const goldAfterFirst = first.gold;
  ad.emit(id, { result: 'COMPLETED', receivedAtMonotonicMs: h.clock.monotonicNowMs(), receivedAtWallMs: h.clock.wallNowMs() });
  assert.ok((await h.app.tick()).ok);
  const second = h.save.committed!.state;
  assert.equal(second.gold, goldAfterFirst);
  assert.equal(second.ledger.filter(entry => entry.reason === 'AD').length, 1);
});

test('BE-010 SPEED: an active speed keeps its multiplier and only appends duration', () => {
  const minute = 60_000;
  const cfg = commandConfig(raw => {
    raw.ads.speedDurationMs = 30 * minute;
    raw.ads.speedMultiplier = 2;
  });
  const state = initializeState(cfg, {
    playerId: 'ad.player', saveEpoch: 'ad.epoch', rootSeed: 89, at: cfg.world.anchorRealMs,
  });
  state.ads.nextSeq = '2';
  state.ads.speedUntil = state.cursorMs + 5 * minute;
  state.ads.speedMultiplier = 1.5;
  state.ads.request = {
    id: 'ad.epoch:ad:1', seq: '1', expiresAt: state.cursorMs + 60_000, target: { kind: 'SPEED' },
    status: 'COMPLETED', createdAt: state.cursorMs, completedAt: state.cursorMs + 100,
    quotaDay: state.ads.quotaDay, quotaGroup: 'SPEED', configVersion: state.version.configVersion,
    durationMs: 30 * minute,
  };
  const rewarded = applyAdReward(state, versionsFor(cfg), 'AUTOMATED_TEST');
  assert.equal(rewarded.ads.speedUntil, state.cursorMs + 35 * minute);
  assert.equal(rewarded.ads.speedMultiplier, 1.5, 'an active multiplier is never multiplied');
});

test('BE-010 FAILED: an explicit platform failure becomes a terminal failure', async () => {
  const ad = new FakeAdProvider();
  const h = await ready(adSupplyConfig(), ad);
  const created = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'BAIT', baitId: 'bait.consumable' } });
  assert.ok(created.ok, JSON.stringify(created));
  h.timers.runDelay(0);
  ad.emit(created.data.adRequestId!, { result: 'FAILED', errorCode: 'AD_UNAVAILABLE' });
  assert.ok((await h.app.tick()).ok);
  assert.equal(h.app.read.adStatus()?.status, 'FAILED');
  assert.equal(h.app.read.adStatus()?.failureCode, 'AD_UNAVAILABLE');
});

test('BE-010 GATE: every player write command is rejected during the active window', async () => {
  const ad = new FakeAdProvider();
  const h = await ready(commandConfig(), ad);
  const created = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'SPEED' } });
  assert.ok(created.ok, JSON.stringify(created));
  h.timers.runDelay(0);
  assert.ok((await h.app.tick()).ok);
  const selection = h.app.read.fishing().selection;
  const policies = h.app.read.policies();
  const zero = { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' } as const;
  const commands: Command[] = [
    { type: 'START_FISHING' }, { type: 'STOP_FISHING' }, { type: 'RESUME_FISHING' },
    { type: 'RESTORE_PREFERRED_BAIT' },
    { type: 'CHANGE_SELECTION', selection }, { type: 'CHANGE_REGION', regionId: selection.regionId, selection },
    { type: 'SET_POLICIES', policies }, { type: 'ALLOCATE', points: zero },
    { type: 'RESET', method: 'FREE' }, { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' },
    { type: 'UNLOCK_REGION', regionId: 'region.river' },
    { type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.1' },
    { type: 'SET_FISH_LOCK', fishId: 'fish.none', locked: true },
    { type: 'SELL_FISH', fishIds: ['fish.none'], confirmProtected: false },
    { type: 'BUY_TANK', typeId: 'tank.basic', slot: 1 },
    { type: 'EXPAND_TANK_SLOTS', tierId: 'slot.1' },
    { type: 'UPGRADE_TANK', tankId: 'tank.none', typeId: 'tank.premium' },
    { type: 'MOVE_FISH', fishId: 'fish.none', destination: { kind: 'WAREHOUSE' } },
    { type: 'BEGIN_AD', target: { kind: 'SPEED' } },
  ];
  for (const command of commands) {
    const result = await dispatch(h, command);
    assert.equal(result.ok, false, command.type);
    if (!result.ok) assert.equal(result.error.code, 'AD_IN_PROGRESS', command.type);
  }
  ad.cancel(created.data.adRequestId!);
  assert.ok((await h.app.tick()).ok);
  assert.equal(h.app.read.adStatus()?.status, 'CANCELLED');
});

test('BE-010 QUOTA: a cross-day completion consumes the initiation day', () => {
  const cfg = commandConfig();
  const state = initializeState(cfg, {
    playerId: 'ad.player', saveEpoch: 'ad.epoch', rootSeed: 89, at: cfg.world.anchorRealMs,
  });
  const initiationDay = state.ads.quotaDay;
  state.cursorMs += 86_400_000;
  state.ads.quotaDay = String(BigInt(initiationDay) + 1n);
  state.ads.nextSeq = '2';
  state.ads.request = {
    id: 'ad.epoch:ad:1', seq: '1', expiresAt: state.cursorMs + 60_000, target: { kind: 'SPEED' },
    status: 'COMPLETED', createdAt: state.cursorMs - 1_000, completedAt: state.cursorMs - 500,
    quotaDay: initiationDay, quotaGroup: 'SPEED', configVersion: state.version.configVersion,
    durationMs: cfg.ads.speedDurationMs,
  };
  const rewarded = applyAdReward(state, versionsFor(cfg), 'AUTOMATED_TEST');
  assert.equal(rewarded.ads.usedByDay[initiationDay]?.['SPEED'], 1);
  assert.equal(rewarded.ads.usedByDay[String(BigInt(initiationDay) + 1n)]?.['SPEED'], undefined);
});

test('BE-010 LEDGER: capacity 1 retains exactly one entry after an AD reward', () => {
  const cfg = commandConfig(raw => { raw.inventory.maxLedgerEntries = 1; });
  const state = initializeState(cfg, {
    playerId: 'ad.player', saveEpoch: 'ad.epoch', rootSeed: 89, at: cfg.world.anchorRealMs,
  });
  const report = offlineReport(state);
  state.reports[report.id] = report;
  state.ads.nextSeq = '2';
  state.ads.request = {
    id: 'ad.epoch:ad:1', seq: '1', expiresAt: state.cursorMs + 60_000,
    target: { kind: 'GOLD', reportId: report.id }, status: 'COMPLETED',
    createdAt: state.cursorMs, completedAt: state.cursorMs + 100,
    quotaDay: state.ads.quotaDay, quotaGroup: 'GOLD', configVersion: state.version.configVersion,
    reward: report.adRewardGold,
  };
  const rewarded = applyAdReward(state, versionsFor(cfg), 'AUTOMATED_TEST');
  assert.equal(rewarded.ledger.length, 1);
  assert.equal(rewarded.ledger[0].reason, 'AD');
  assert.equal(rewarded.ledger[0].delta, report.adRewardGold);
});

test('BE-010 CASCADE: a legal achievement gold reward follows the AD reward and can trim the AD ledger entry', () => {
  const cfg = commandConfig(raw => {
    raw.inventory.maxLedgerEntries = 1;
    raw.achievements['ach.ad.trigger'] = {
      id: 'ach.ad.trigger', nameKey: 'ach.ad.trigger', visibility: 'NORMAL',
      condition: { type: 'ALL', children: [] }, rewardId: 'reward.ad.gold',
    };
    raw.rewards['reward.ad.gold'] = {
      id: 'reward.ad.gold',
      items: [
        { type: 'GOLD', amount: '7' },
        { type: 'XP', amount: '10' },
        { type: 'BAIT', baitId: 'bait.consumable', count: '1' },
      ],
    };
  });
  const state = initializeState(cfg, {
    playerId: 'ad.player', saveEpoch: 'ad.epoch', rootSeed: 89, at: cfg.world.anchorRealMs,
  });
  const report = offlineReport(state);
  state.reports[report.id] = report;
  state.ads.nextSeq = '2';
  state.ads.request = {
    id: 'ad.epoch:ad:1', seq: '1', expiresAt: state.cursorMs + 60_000,
    target: { kind: 'GOLD', reportId: report.id }, status: 'COMPLETED',
    createdAt: state.cursorMs, completedAt: state.cursorMs + 100,
    quotaDay: state.ads.quotaDay, quotaGroup: 'GOLD', configVersion: state.version.configVersion,
    reward: report.adRewardGold,
  };
  const before = BigInt(state.gold);
  const beforeXp = BigInt(state.totalXp);
  const beforeBait = BigInt(state.baitStock['bait.consumable'] ?? '0');
  const rewarded = applyAdReward(state, versionsFor(cfg), 'AUTOMATED_TEST');
  assert.ok(rewarded.achievements.includes('ach.ad.trigger'));
  assert.ok(BigInt(rewarded.gold) >= before + 5n + 7n);
  assert.ok(BigInt(rewarded.totalXp) >= beforeXp + 10n);
  assert.ok(BigInt(rewarded.baitStock['bait.consumable'] ?? '0') >= beforeBait + 1n);
  assert.equal(rewarded.ledger.length, 1);
  assert.equal(rewarded.ledger[0].reason, 'ACHIEVEMENT');
});
