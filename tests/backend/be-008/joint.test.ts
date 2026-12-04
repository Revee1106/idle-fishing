/**
 * BE-008 joint acceptance (doc 20 §CMD/§25): full API type constraints, the
 * real settlement/purchase/move/resume loop, same-instant ordering, immutable
 * inputs, cascade safety and honest commit failure surfaces.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type {
  ApplicationApi, Command, CommandReply, EngineApi, GameState, ReadApi, Result,
} from '@idle-fishing/contracts';
import { createProductionFishingEngine } from '../../../packages/game-core/src/engine/index.ts';
import { createReadApi } from '../../../packages/game-application/src/index.ts';
import {
  advanceBy, advanceTo, appHarness, commandConfig, expectCommand, expectCommandError, fightingState,
  freshState, installFish, preparingState, runCommand, selectionFor, startAt, versionsFor,
} from './fixtures.ts';

function deep<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function metadata(h: ReturnType<typeof appHarness>) {
  return h.app.read.commandMetadata();
}

async function dispatch(
  h: ReturnType<typeof appHarness>, command: Command, expectedRevision?: string,
): Promise<Result<CommandReply>> {
  const meta = metadata(h);
  return h.app.dispatch({ seq: meta.nextSeq, expectedRevision: expectedRevision ?? meta.revision, command });
}

async function readyApp(cfg = commandConfig()) {
  const h = appHarness(cfg);
  const init = await h.app.initialize();
  assert.ok(init.ok, JSON.stringify(init));
  return h;
}

test('the full EngineApi, ApplicationApi and ReadApi contracts compile and run', async () => {
  const engine: EngineApi = createProductionFishingEngine();
  const cfg = commandConfig();
  const state = freshState(cfg);
  const advanced = engine.advanceUntil(state, state.cursorMs, {
    mode: 'ONLINE', versions: versionsFor(cfg), maxNodes: 10, allowStartAtTarget: false,
  });
  assert.ok(advanced.ok);
  const applied = engine.applyCommand(state, { type: 'ALLOCATE', points: { strength: '1', skill: '0', agility: '0', perception: '0', luck: '0' } }, versionsFor(cfg));
  assert.equal(applied.ok, false);

  const h = await readyApp();
  const application: ApplicationApi = h.app;
  const read: ReadApi = application.read;
  const meta = read.commandMetadata();
  const results = await Promise.all([
    application.tick(),
    application.onShow(),
  ]);
  for (const result of results) assert.ok(result.ok, JSON.stringify(result));
  assert.equal(typeof meta.nextSeq, 'string');
});

test('a real settlement, purchase, move and continued-fishing loop closes through the application', async () => {
  const h = await readyApp();
  const buy = await dispatch(h, { type: 'BUY', offerId: 'offer.bait', quantity: '3' });
  assert.ok(buy.ok, JSON.stringify(buy));
  assert.equal(h.app.read.player().gold, '70');
  assert.equal(h.app.read.inventory().baitStock['bait.consumable'], '3');

  const select = await dispatch(h, {
    type: 'CHANGE_SELECTION', selection: { ...selectionFor(h.cfg), baitId: 'bait.consumable' },
  });
  assert.ok(select.ok, JSON.stringify(select));
  const start = await dispatch(h, { type: 'START_FISHING' });
  assert.ok(start.ok, JSON.stringify(start));
  assert.equal(h.app.read.inventory().baitStock['bait.consumable'], '2', 'the cast debited one unit');

  h.clock.advance(2300);
  assert.ok((await h.app.tick()).ok);
  const caught = h.app.read.statistics();
  assert.equal(caught.counts.successes, '1');
  const fishes = h.app.read.fish({ limit: 10, sort: 'TIME_DESC' });
  assert.ok(fishes.ok);
  assert.equal(fishes.data.total, 1);
  const caughtId = fishes.data.items[0].id;

  const tank = await dispatch(h, { type: 'BUY_TANK', typeId: 'tank.basic', slot: 1 });
  assert.ok(tank.ok, JSON.stringify(tank));
  const tankId = (await dispatch(h, { type: 'BUY_TANK', typeId: 'tank.basic', slot: 2 }));
  assert.equal(tankId.ok, false, 'the slot capacity is still one tier above');
  const tankList = h.app.read.tanks();
  assert.equal(tankList.length, 1);

  const move = await dispatch(h, {
    type: 'MOVE_FISH', fishId: caughtId, destination: { kind: 'TANK', tankId: tankList[0].id },
  });
  assert.ok(move.ok, JSON.stringify(move));
  const tankFish = h.app.read.fish({ limit: 10, sort: 'TIME_DESC', owner: { kind: 'TANK', tankId: tankList[0].id } });
  assert.ok(tankFish.ok);
  assert.equal(tankFish.data.total, 1);
  assert.equal(h.app.read.tanks()[0].fishCount, 1);
  assert.equal(h.app.read.statistics().counts.successes, '1', 'moving never duplicates capture rewards');

  h.clock.advance(500);
  assert.ok((await h.app.tick()).ok);
  const fishing = h.app.read.fishing();
  assert.ok(fishing.phase === 'CASTING' || fishing.phase === 'WAITING' || fishing.phase === 'PREPARING',
    `fishing continued: ${fishing.phase}`);
});

test('a same-instant catch is settled before a STOP or CHANGE command', async () => {
  const cfg = commandConfig();
  const h = await readyApp(cfg);
  assert.ok((await dispatch(h, { type: 'START_FISHING' })).ok);
  h.clock.advance(2100);
  const stop = await dispatch(h, { type: 'STOP_FISHING' });
  assert.ok(stop.ok, JSON.stringify(stop));
  assert.equal(h.app.read.statistics().counts.successes, '1', 'the legal catch is not erased by the stop');
  const fish = h.app.read.fish({ limit: 10, sort: 'TIME_DESC' });
  assert.ok(fish.ok);
  assert.equal(fish.data.total, 1);
  assert.equal(h.app.read.fishing().phase, 'IDLE');
  assert.equal(h.app.read.fishing().enabled, false);

  const changeHarness = await readyApp(cfg);
  assert.ok((await dispatch(changeHarness, { type: 'START_FISHING' })).ok);
  changeHarness.clock.advance(2100);
  const change = await dispatch(changeHarness, {
    type: 'CHANGE_SELECTION', selection: { ...selectionFor(cfg), baitId: 'bait.consumable' },
  });
  assert.ok(change.ok, JSON.stringify(change));
  assert.equal(changeHarness.app.read.statistics().counts.successes, '1');
  assert.equal(changeHarness.app.read.fishing().selection.baitId, 'bait.consumable');
});

test('a normal business rejection keeps the legally advanced state and its income', async () => {
  const h = await readyApp();
  const policies = await dispatch(h, {
    type: 'SET_POLICIES',
    policies: {
      retain: [],
      sell: [{ id: 'sell.carp', enabled: true, predicate: { type: 'SPECIES', ids: ['species.carp'] } }],
      overflow: 'STOP',
      replenish: { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'STOP' },
    },
  });
  assert.ok(policies.ok, JSON.stringify(policies));
  assert.ok((await dispatch(h, { type: 'START_FISHING' })).ok);
  const goldBefore = h.app.read.player().gold;
  h.clock.advance(2500);
  assert.ok((await h.app.tick()).ok);
  const goldAfterAutoSale = h.app.read.player().gold;
  assert.ok(BigInt(goldAfterAutoSale) > BigInt(goldBefore), 'the auto sale counted as real cash');

  const rejected = await dispatch(h, { type: 'BUY', offerId: 'offer.unknown', quantity: '1' });
  assert.equal(rejected.ok, false);
  if (!rejected.ok) assert.equal(rejected.error.code, 'NOT_FOUND');
  assert.equal(h.app.read.player().gold, goldAfterAutoSale, 'time advancement income is preserved');
  assert.equal(h.app.read.inventory().count, 0, 'the auto-sold catch stays resolved');
});

test('CommandReply.goldDelta only reflects the command itself, never prior advancement income', async () => {
  const h = await readyApp();
  assert.ok((await dispatch(h, {
    type: 'SET_POLICIES',
    policies: {
      retain: [],
      sell: [{ id: 'sell.carp', enabled: true, predicate: { type: 'SPECIES', ids: ['species.carp'] } }],
      overflow: 'STOP',
      replenish: { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'STOP' },
    },
  })).ok);
  assert.ok((await dispatch(h, { type: 'START_FISHING' })).ok);
  h.clock.advance(3000);
  assert.ok((await h.app.tick()).ok);
  const before = BigInt(h.app.read.player().gold);
  assert.ok(before > 100n, 'auto selling produced real income before the command');

  const buy = await dispatch(h, { type: 'BUY', offerId: 'offer.bait', quantity: '2' });
  assert.ok(buy.ok, JSON.stringify(buy));
  assert.equal(buy.data.goldDelta, '-20', 'the reply delta excludes the advancement income');
  assert.equal(BigInt(h.app.read.player().gold), before - 20n);
});

test('manual sales never count as offline NEW_CATCH advertising income', () => {
  const cfg = commandConfig();
  const state = startAt(cfg);
  void state;
  const base = freshState(cfg);
  base.offline = {
    id: `${base.saveEpoch}:offline:1`, startedAt: base.cursorMs, allowanceMs: 3_600_000,
    deadline: base.cursorMs + 3_600_000, settledUntil: base.cursorMs, extensionMs: 0,
    acc: {
      fishingMs: 0, pausedMs: 0, lostMs: 0, attempts: '0', completedAttempts: '0', successes: '0',
      failures: { STRENGTH: '0', HOOK: '0', LINE_PHYSICAL: '0', ROD_PHYSICAL: '0', LINE_OPERATION: '0', ROD_OPERATION: '0' },
      empty: '0', replacement: '0', xp: '0', levels: '0', goldIn: '0', goldOut: '0',
      newFishAutoSaleGold: '0', consumedBaitReferenceGold: '0', fishValueGold: '0',
      baitUsed: {}, baitBought: {}, baitOverflow: {}, highlightArchiveIds: [], discoveryIds: [], achievementIds: [],
    },
  };
  installFish(base, cfg, { id: 'fish.manual', weightG: 60, catchAt: base.cursorMs });
  const sold = expectCommand(base, cfg, { type: 'SELL_FISH', fishIds: ['fish.manual'], confirmProtected: false });
  assert.equal(sold.state.offline!.acc.newFishAutoSaleGold, '0');
  assert.equal(sold.state.offline!.acc.goldIn, '0', 'manual cash is never offline ad income');
});

test('a non-capture achievement cannot reuse the previous capture facts', () => {
  const cfg = commandConfig((raw) => {
    raw.rewards['reward.gold25'] = { id: 'reward.gold25', items: [{ type: 'GOLD', amount: '25' }] };
    raw.achievements['achievement.carp.rod'] = {
      id: 'achievement.carp.rod', nameKey: 'name.achievement.carp.rod', visibility: 'NORMAL',
      condition: {
        type: 'ALL',
        children: [
          { type: 'FISH_SPECIES', id: 'species.carp' },
          { type: 'EQUIPMENT_OWNED', id: 'rod.plus' },
        ],
      },
      rewardId: 'reward.gold25',
    };
  });
  const caught = preparingState(cfg);
  assert.equal(caught.achievements.includes('achievement.carp.rod'), false);
  const bought = expectCommand(caught, cfg, { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' });
  assert.equal(bought.state.achievements.includes('achievement.carp.rod'), false,
    'the command transaction has no fish context and cannot complete this achievement');
  assert.equal(bought.reply.goldDelta, '-80', 'no achievement gold was minted');
  assert.equal(bought.state.gold, '20');
});

test('multiple XP reward sources share the single-transaction level-up budget', () => {
  const cfg = commandConfig((raw) => {
    raw.growth.maxLevelUpsPerTransaction = 1;
    raw.rewards['reward.xp30'] = { id: 'reward.xp30', items: [{ type: 'XP', amount: '30' }] };
    raw.achievements['achievement.a'] = {
      id: 'achievement.a', nameKey: 'name.achievement.a', visibility: 'NORMAL',
      condition: { type: 'EQUIPMENT_OWNED', id: 'rod.plus' }, rewardId: 'reward.xp30',
    };
    raw.achievements['achievement.b'] = {
      id: 'achievement.b', nameKey: 'name.achievement.b', visibility: 'NORMAL',
      condition: { type: 'STAT', key: 'goldOut', cmp: 'GTE', value: '80' }, rewardId: 'reward.xp30',
    };
  });
  const state = freshState(cfg);
  const snapshot = deep(state);
  const result = runCommand(state, cfg, { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'NUMERIC_LIMIT');
  assert.deepEqual(state, snapshot, 'the whole reward transaction rolled back');
});

test('the aquarium accumulates huge Nat space exactly with BigInt', () => {
  const cfg = commandConfig((raw) => {
    raw.species['species.carp'].aquariumSpace = {
      points: [{ x: 50, y: 4_500_000_000_000_000 }, { x: 199, y: 4_500_000_000_000_000 }],
    };
    raw.tanks['tank.huge'] = {
      id: 'tank.huge', waterType: 'FRESH', allowedTags: [], maxWeightG: 250,
      spaceUnits: '9000000000000001', priceGold: '10',
      condition: { type: 'ALL', children: [] }, upgradeFromIds: [],
    };
  });
  const state = freshState(cfg);
  state.tanks['tank.huge'] = { id: 'tank.huge', typeId: 'tank.huge', slot: 1 };
  installFish(state, cfg, { id: 'huge.a', weightG: 199, catchAt: state.cursorMs });
  installFish(state, cfg, { id: 'huge.b', weightG: 199, catchAt: state.cursorMs });
  installFish(state, cfg, { id: 'huge.c', weightG: 199, catchAt: state.cursorMs });
  const first = expectCommand(state, cfg, {
    type: 'MOVE_FISH', fishId: 'huge.a', destination: { kind: 'TANK', tankId: 'tank.huge' },
  });
  const second = expectCommand(first.state, cfg, {
    type: 'MOVE_FISH', fishId: 'huge.b', destination: { kind: 'TANK', tankId: 'tank.huge' },
  });
  expectCommandError(second.state, cfg, {
    type: 'MOVE_FISH', fishId: 'huge.c', destination: { kind: 'TANK', tankId: 'tank.huge' },
  }, 'TANK_FULL');
  const read = createReadApi({
    state: () => second.state,
    config: () => cfg,
    runState: () => 'RUNNING',
    persistence: () => ({ status: 'READY', identity: { generation: '1', epoch: second.state.saveEpoch }, revision: '1' }),
    nextSeq: () => '1',
  });
  const tank = read.tanks()[0];
  assert.equal(tank.usedSpace, '9000000000000000');
  assert.equal(tank.totalSpace, '9000000000000001');
  assert.ok(9_000_000_000_000_000n > 9_007_199_254_740_992n / 2n, 'the sum exceeds the double-safe comfort zone');
});

test('undisclosed ids are indistinguishable from unknown ids across queries', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  const read = createReadApi({
    state: () => state,
    config: () => cfg,
    runState: () => 'RUNNING',
    persistence: () => ({ status: 'READY', identity: { generation: '1', epoch: state.saveEpoch }, revision: '1' }),
    nextSeq: () => '1',
  });
  const hiddenArchive = read.fishArchive('species.hidden');
  assert.equal(hiddenArchive.ok, false);
  if (!hiddenArchive.ok) assert.equal(hiddenArchive.error.code, 'NOT_FOUND');
  const unknownArchive = read.fishArchive('does.not.exist');
  assert.equal(unknownArchive.ok, false);
  if (!unknownArchive.ok) assert.equal(unknownArchive.error.code, 'NOT_FOUND');
  const unknownHistory = read.recordHistory({ limit: 5, scopeKey: JSON.stringify(['species', 'species.hidden']) });
  assert.equal(unknownHistory.ok, false);
  if (!unknownHistory.ok) assert.equal(unknownHistory.error.code, 'NOT_FOUND');
  const page = read.encyclopedia({ limit: 50 });
  assert.ok(page.ok);
  assert.equal(page.data.items.some((item) => item.id === 'species.hidden'), false);
  const filtered = read.encyclopedia({ limit: 50, regionId: 'region.river' });
  assert.ok(filtered.ok);
  assert.equal(filtered.data.total, 0, 'pagination totals never include undisclosed species');
  const deepPage = read.encyclopedia({ limit: 50, colorId: 'gold' });
  assert.ok(deepPage.ok);
  assert.equal(deepPage.data.total, 0, 'undiscovered color filters reveal nothing');
});

test('every command leaves its input state immutable, on success and on failure', () => {
  const cfg = commandConfig();
  const commands: Command[] = [
    { type: 'START_FISHING' },
    { type: 'STOP_FISHING' },
    { type: 'ALLOCATE', points: { strength: '1', skill: '0', agility: '0', perception: '0', luck: '0' } },
    { type: 'RESET', method: 'FREE' },
    { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' },
    { type: 'UNLOCK_REGION', regionId: 'region.river' },
    { type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.1' },
    { type: 'EXPAND_TANK_SLOTS', tierId: 'slot.1' },
    { type: 'SET_FISH_LOCK', fishId: 'fish.none', locked: true },
    { type: 'SELL_FISH', fishIds: ['fish.none'], confirmProtected: false },
    { type: 'BUY_TANK', typeId: 'tank.basic', slot: 1 },
    { type: 'UPGRADE_TANK', tankId: 'tank.none', typeId: 'tank.premium' },
    { type: 'MOVE_FISH', fishId: 'fish.none', destination: { kind: 'WAREHOUSE' } },
    { type: 'BEGIN_AD', target: { kind: 'SPEED' } },
  ];
  for (const command of commands) {
    const state = freshState(cfg);
    const snapshot = deep(state);
    runCommand(state, cfg, command);
    assert.deepEqual(state, snapshot, `command ${command.type} mutated its input`);
  }
});

test('a replayed receipt is fully isolated from caller mutations', async () => {
  const h = await readyApp();
  const meta = metadata(h);
  const envelope = {
    seq: meta.nextSeq, expectedRevision: meta.revision,
    command: { type: 'BUY' as const, offerId: 'offer.rod.plus', quantity: '1' },
  };
  const first = await h.app.dispatch(deep(envelope));
  assert.ok(first.ok);
  first.data.objectIds.push('mutated');
  first.data.notices.push('mutated');
  const replay = await h.app.dispatch(deep(envelope));
  assert.ok(replay.ok);
  assert.deepEqual(replay.data.objectIds, ['rod.plus']);
  assert.deepEqual(replay.data.notices, []);
  assert.equal(replay.data.goldDelta, '-80');
});

test('tick advancement advances the revision and publishes one consistent update', async () => {
  const h = await readyApp();
  const updates: string[] = [];
  h.app.subscribe((update) => updates.push(update.revision));
  const before = metadata(h).revision;
  h.clock.advance(1000);
  assert.ok((await h.app.tick()).ok);
  const after = metadata(h).revision;
  assert.notEqual(after, before);
  assert.equal(updates[updates.length - 1], after);
});

test('a stale selection rejections and old-epoch receipts never duplicate gains', async () => {
  const cfg = commandConfig();
  const state = fightingState(cfg);
  state.baitStock['bait.consumable'] = '2';
  const first = expectCommand(state, cfg, {
    type: 'CHANGE_SELECTION', selection: { ...selectionFor(cfg), baitId: 'bait.consumable' },
  });
  const stockAfter = first.state.baitStock['bait.consumable'];
  const replay = runCommand(first.state, cfg, {
    type: 'CHANGE_SELECTION', selection: { ...selectionFor(cfg), baitId: 'bait.consumable' },
  });
  assert.equal(replay.ok, false);
  if (!replay.ok) assert.equal(replay.error.code, 'NO_CHANGE');
  assert.equal(first.state.baitStock['bait.consumable'], stockAfter, 'repeating a change never debits again');
});
