/**
 * BE-008 application notification acceptance (APP-T01..T04): run-state and
 * persistence updates never inflate the business revision, online auto-farm
 * overflow is published only after commit, offline aggregation stays query
 * only, and subscriptions are isolated/idempotent.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ApplicationUpdate, ConfigSnapshot, GameState, OfflineReport } from '@idle-fishing/contracts';
import { createReadApi } from '../../../packages/game-application/src/index.ts';
import {
  appHarness, commandConfig, freshState, type AppHarness, type RawConfig,
} from './fixtures.ts';

function deep<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function overflowConfig(alter?: (raw: RawConfig) => void): ConfigSnapshot {
  return commandConfig((raw) => {
    raw.inventory.baitStockLimit = '10';
    raw.probability.extraCap = 1;
    raw.rewards['reward.bait.overflow'] = {
      id: 'reward.bait.overflow',
      items: [{ type: 'BAIT', baitId: 'bait.consumable', count: '5' }],
    };
    raw.events['event.extra.bait'] = {
      id: 'event.extra.bait', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
      eligibility: { type: 'ALL', children: [] }, chance: 1,
      rewardId: 'reward.bait.overflow', claimKey: 'claim.extra.bait.overflow',
    };
    alter?.(raw);
  });
}

function achievementSpendConfig(): ConfigSnapshot {
  return commandConfig((raw) => {
    raw.inventory.baitStockLimit = '10';
    raw.rewards['reward.bait.overflow'] = {
      id: 'reward.bait.overflow',
      items: [{ type: 'BAIT', baitId: 'bait.consumable', count: '5' }],
    };
    raw.achievements['achievement.spend'] = {
      id: 'achievement.spend', nameKey: 'name.achievement.spend', visibility: 'NORMAL',
      condition: { type: 'STAT', key: 'goldOut', cmp: 'GTE', value: '80' },
      rewardId: 'reward.bait.overflow',
    };
  });
}

async function readyApp(cfg: ConfigSnapshot): Promise<AppHarness> {
  const h = appHarness(cfg);
  const init = await h.app.initialize();
  assert.ok(init.ok, JSON.stringify(init));
  return h;
}

async function dispatch(h: AppHarness, command: Parameters<AppHarness['app']['dispatch']>[0]['command']) {
  const meta = h.app.read.commandMetadata();
  return h.app.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command });
}

test('APP-T01 run-state and persistence updates carry the real revision and never inflate it', async () => {
  const h = appHarness(commandConfig());
  const updates: ApplicationUpdate[] = [];
  h.app.subscribe((update) => updates.push(update));
  const init = await h.app.initialize();
  assert.ok(init.ok);
  const afterInit = h.app.read.commandMetadata();
  const initUpdate = updates[updates.length - 1];
  assert.equal(initUpdate.runState, 'RUNNING');
  assert.equal(initUpdate.persistence.status, 'READY');
  assert.equal(initUpdate.revision, afterInit.revision);
  assert.ok(initUpdate.reasons.includes('RUN_STATE_CHANGED'));

  const hide = await h.app.onHide();
  assert.ok(hide.ok, JSON.stringify(hide));
  const hidden = h.app.read.commandMetadata();
  const hideUpdate = updates[updates.length - 1];
  assert.equal(hideUpdate.runState, 'BACKGROUND');
  assert.equal(hideUpdate.revision, hidden.revision, 'the update mirrors the stored revision');
  assert.ok(hideUpdate.reasons.includes('RUN_STATE_CHANGED'));
  assert.ok(hideUpdate.reasons.includes('STATE_CHANGED'), 'offline session creation is a business change');

  const show = await h.app.onShow();
  assert.ok(show.ok, JSON.stringify(show));
  const settling = h.app.read.commandMetadata();
  assert.equal(settling.runState, 'OFFLINE_SETTLING');
  const showUpdate = updates[updates.length - 1];
  assert.equal(showUpdate.revision, settling.revision);
  const blocked = await dispatch(h, { type: 'START_FISHING' });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.equal(blocked.error.code, 'NOT_RUNNING');

  const freezeHarness = await readyApp(commandConfig());
  const freezeUpdates: ApplicationUpdate[] = [];
  freezeHarness.app.subscribe((update) => freezeUpdates.push(update));
  const baseRevision = freezeHarness.app.read.commandMetadata().revision;
  freezeHarness.save.nextCommit = 'FAILED';
  const failed = await dispatch(freezeHarness, { type: 'START_FISHING' });
  assert.equal(failed.ok, false);
  const frozenUpdate = freezeUpdates[freezeUpdates.length - 1];
  assert.equal(frozenUpdate.persistence.status, 'FROZEN');
  assert.equal(frozenUpdate.revision, baseRevision, 'freezing never bumps the business revision');
  assert.ok(frozenUpdate.reasons.includes('PERSISTENCE_CHANGED'));
  const recovered = await freezeHarness.app.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'RECOVERED_VALID');
  const readyUpdate = freezeUpdates[freezeUpdates.length - 1];
  assert.equal(readyUpdate.persistence.status, 'READY');
  assert.equal(readyUpdate.revision, baseRevision);

  const deleteHarness = await readyApp(commandConfig());
  const deleteUpdates: ApplicationUpdate[] = [];
  deleteHarness.app.subscribe((update) => deleteUpdates.push(update));
  const challenge = await deleteHarness.app.requestDelete();
  assert.ok(challenge.ok);
  assert.ok((await deleteHarness.app.confirmDelete(challenge.data.token)).ok);
  const deleted = deleteUpdates[deleteUpdates.length - 1];
  assert.equal(deleted.runState, 'DELETED');
  assert.deepEqual(deleted.persistence, { status: 'DELETED' });
  assert.equal(deleted.revision, '0');
});

test('APP-T02 online auto-farm overflow is published only after the confirmed commit', async () => {
  const h = await readyApp(overflowConfig());
  const buy = await dispatch(h, { type: 'BUY', offerId: 'offer.bait', quantity: '6' });
  assert.ok(buy.ok, JSON.stringify(buy));
  assert.equal(h.app.read.inventory().baitStock['bait.consumable'], '6');
  const start = await dispatch(h, { type: 'START_FISHING' });
  assert.ok(start.ok, JSON.stringify(start));

  const observations: { update: ApplicationUpdate; commitCount: number }[] = [];
  h.app.subscribe((update) => observations.push({ update, commitCount: h.save.commitCount }));
  const commitsBefore = h.save.commitCount;
  h.clock.advance(2500);
  const tick = await h.app.tick();
  assert.ok(tick.ok, JSON.stringify(tick));
  assert.ok(h.save.commitCount > commitsBefore, 'the reward slice was committed');

  const noticed = observations.find(({ update }) => (update.notices ?? []).length > 0);
  assert.ok(noticed, 'an overflow notice was published');
  assert.ok(noticed!.commitCount > commitsBefore, 'the notice arrived only after the commit');
  const notice = noticed!.update.notices![0];
  assert.equal(notice.kind, 'BAIT_OVERFLOW');
  if (notice.kind === 'BAIT_OVERFLOW') {
    assert.equal(notice.code, 'BAIT_REWARD_OVERFLOW');
    assert.equal(notice.baitId, 'bait.consumable');
    assert.equal(notice.granted, '4');
    assert.equal(notice.overflow, '1');
  }
  assert.equal(h.app.read.inventory().baitStock['bait.consumable'], '10');

  const secondObservations: ApplicationUpdate[] = [];
  h.app.subscribe((update) => secondObservations.push(update));
  h.clock.advance(2500);
  const second = await h.app.tick();
  assert.ok(second.ok, JSON.stringify(second));
  assert.equal(secondObservations.some((update) => (update.notices ?? []).length > 0), false,
    'the stored receipt and subscription never duplicate the reward notice');
  assert.equal(h.app.read.inventory().baitStock['bait.consumable'], '10');
});

test('APP-T02 player-command overflow rides on the CommandReply, not on the subscription', async () => {
  const h = await readyApp(achievementSpendConfig());
  const updates: ApplicationUpdate[] = [];
  h.app.subscribe((update) => updates.push(update));
  const buy = await dispatch(h, { type: 'BUY', offerId: 'offer.bait', quantity: '8' });
  assert.ok(buy.ok, JSON.stringify(buy));
  assert.equal(buy.data.baitOverflow?.length, 1);
  assert.equal(buy.data.baitOverflow![0].granted, '2');
  assert.equal(buy.data.baitOverflow![0].overflow, '3');
  assert.equal(h.app.read.inventory().baitStock['bait.consumable'], '10');
  const last = updates[updates.length - 1];
  assert.equal(last.notices, undefined, 'the subscription does not repeat the command notice');

  const meta = h.app.read.commandMetadata();
  const replay = await h.app.dispatch({
    seq: meta.nextSeq, expectedRevision: meta.revision,
    command: { type: 'START_FISHING' },
  });
  assert.ok(replay.ok);
  const replayUpdates = updates.slice(-1)[0];
  assert.equal(replayUpdates.notices, undefined);

  const failureHarness = await readyApp(achievementSpendConfig());
  const failureUpdates: ApplicationUpdate[] = [];
  failureHarness.app.subscribe((update) => failureUpdates.push(update));
  failureHarness.save.nextCommit = 'FAILED';
  const failed = await dispatch(failureHarness, { type: 'BUY', offerId: 'offer.bait', quantity: '8' });
  assert.equal(failed.ok, false);
  if (!failed.ok) assert.equal(failed.error.code, 'SAVE_IO');
  assert.equal(failureUpdates.some((update) => (update.notices ?? []).length > 0), false,
    'a failed commit never publishes a success notice');
  assert.equal(failureHarness.app.read.inventory().baitStock['bait.consumable'] ?? '0', '0');
});

test('APP-T03 offline bait overflow stays an aggregated report projection without re-crediting', () => {
  const cfg = commandConfig();
  const base = freshState(cfg);
  const report: OfflineReport = {
    id: `${base.saveEpoch}:report:1`,
    sessionId: `${base.saveEpoch}:offline:1`,
    startedAt: base.cursorMs,
    endedAt: base.cursorMs + 3_600_000,
    deadline: base.cursorMs + 7_200_000,
    acc: {
      fishingMs: 3_000_000, pausedMs: 0, lostMs: 0, attempts: '4', completedAttempts: '4', successes: '3',
      failures: { STRENGTH: '0', HOOK: '0', LINE_PHYSICAL: '0', ROD_PHYSICAL: '0', LINE_OPERATION: '0', ROD_OPERATION: '0' },
      empty: '1', replacement: '0', xp: '60', levels: '0', goldIn: '40', goldOut: '20',
      newFishAutoSaleGold: '30', consumedBaitReferenceGold: '10', fishValueGold: '25',
      baitUsed: { 'bait.free': '4' }, baitBought: {}, baitOverflow: { 'bait.consumable': { granted: '7', overflow: '3' } },
      highlightArchiveIds: [], discoveryIds: [], achievementIds: [],
    },
    adEligibleGold: '20', adRewardGold: '10', claimExpiresAt: base.cursorMs + 90_000_000, adClaimed: false,
    configVersion: cfg.version.configVersion,
  };
  const withReports = JSON.parse(JSON.stringify(base)) as GameState;
  withReports.reports[report.id] = report;
  const read = createReadApi({
    state: () => withReports,
    config: () => cfg,
    runState: () => 'RUNNING',
    persistence: () => ({ status: 'READY', identity: { generation: '1', epoch: base.saveEpoch }, revision: '1' }),
    nextSeq: () => '1',
  });
  const page = read.reports({ limit: 10 });
  assert.ok(page.ok);
  assert.equal(page.data.total, 1);
  assert.deepEqual(page.data.items[0].acc.baitOverflow, { 'bait.consumable': { granted: '7', overflow: '3' } });
  assert.equal(page.data.items[0].adEligibleGold, '20', 'the frozen claim values are not recomputed');
  assert.equal(page.data.items[0].adRewardGold, '10');
  assert.equal(withReports.gold, base.gold, 'reading reports never credits gold');
});

test('APP-T04 unsubscribe is idempotent, listener exceptions are isolated and callbacks dispatch asynchronously', async () => {
  const h = await readyApp(commandConfig());
  let calls = 0;
  const unsubscribe = h.app.subscribe(() => {
    calls += 1;
  });
  h.clock.advance(100);
  assert.ok((await h.app.tick()).ok);
  assert.ok(calls > 0);
  unsubscribe();
  unsubscribe();
  const frozenCalls = calls;
  h.clock.advance(100);
  assert.ok((await h.app.tick()).ok);
  assert.equal(calls, frozenCalls, 'an unsubscribed listener (destroyed component) receives nothing');

  const throwing: number[] = [];
  const receiving: number[] = [];
  let pendingDispatch: Promise<unknown> | null = null;
  h.app.subscribe(() => {
    throwing.push(1);
    throw new Error('listener boom');
  });
  h.app.subscribe((update) => {
    receiving.push(1);
    if (update.runState === 'RUNNING' && pendingDispatch === null) {
      const meta = h.app.read.commandMetadata();
      pendingDispatch = h.app.dispatch({
        seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'START_FISHING' },
      });
      assert.equal(h.app.read.commandMetadata().nextSeq, meta.nextSeq, 'no synchronous re-entry');
    }
  });
  h.clock.advance(100);
  const tick = await h.app.tick();
  assert.ok(tick.ok, JSON.stringify(tick));
  assert.ok(throwing.length > 0);
  assert.ok(receiving.length > 0, 'the throwing listener never blocks the others');
  assert.ok(pendingDispatch);
  const dispatched = await pendingDispatch as { ok: boolean };
  assert.equal(dispatched.ok, true, 'the listener-dispatched command ran later on the queue');
  assert.equal(h.app.read.fishing().enabled, true);
});
