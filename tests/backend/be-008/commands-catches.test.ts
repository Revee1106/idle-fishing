/**
 * BE-008 CMD-T acceptance: fish locks, sales, tanks and moves (CMD14-18).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FishInstance, GameState } from '@idle-fishing/contracts';
import {
  advanceBy, advanceTo, commandConfig, expectCommand, expectCommandError, freshState, installFish,
  runCommand, setGold, startAt,
} from './fixtures.ts';

function deep<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function addTank(state: GameState, id: string, typeId: string, slot: number): void {
  state.tanks[id] = { id, typeId, slot };
}

function warehouseFish(state: GameState, cfg: ReturnType<typeof commandConfig>, count: number): void {
  for (let index = 0; index < count; index += 1) {
    installFish(state, cfg, { id: `wh.${index}`, weightG: 60, catchAt: cfg.world.anchorRealMs });
  }
}

// ---------------------------------------------------------------------------
// CMD14 SET_FISH_LOCK
// ---------------------------------------------------------------------------

test('CMD14 locking only flips manualLocked and protects the fish from automatic sales', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  installFish(state, cfg, { id: 'fish.lock', weightG: 60, catchAt: state.cursorMs });
  const locked = expectCommand(state, cfg, { type: 'SET_FISH_LOCK', fishId: 'fish.lock', locked: true });
  assert.equal(locked.state.fish['fish.lock'].manualLocked, true);
  assert.deepEqual(locked.reply.objectIds, ['fish.lock']);
  expectCommandError(locked.state, cfg, { type: 'SET_FISH_LOCK', fishId: 'fish.lock', locked: true }, 'NO_CHANGE');
  expectCommandError(state, cfg, { type: 'SET_FISH_LOCK', fishId: 'fish.missing', locked: true }, 'NOT_FOUND');

  const pendingState = freshState(cfg);
  installFish(pendingState, cfg, { id: 'fish.pending', weightG: 60, catchAt: pendingState.cursorMs, owner: { kind: 'PENDING' } });
  const pendingLocked = expectCommand(pendingState, cfg, {
    type: 'SET_FISH_LOCK', fishId: 'fish.pending', locked: true,
  });
  assert.equal(pendingLocked.state.fish['fish.pending'].manualLocked, true);
});

// ---------------------------------------------------------------------------
// CMD15 SELL_FISH
// ---------------------------------------------------------------------------

test('CMD-T08 a protected batch is rejected atomically; a confirmed resend sells each fish once', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  installFish(state, cfg, { id: 'fish.a', weightG: 60, catchAt: state.cursorMs });
  installFish(state, cfg, { id: 'fish.b', weightG: 80, catchAt: state.cursorMs, manualLocked: true });
  installFish(state, cfg, { id: 'fish.c', weightG: 100, catchAt: state.cursorMs });
  const successes = state.stats.counts.successes;
  const snapshot = deep(state);

  expectCommandError(state, cfg, { type: 'SELL_FISH', fishIds: ['fish.c', 'fish.a', 'fish.b'], confirmProtected: false }, 'FISH_PROTECTED');
  assert.deepEqual(state, snapshot, 'no partial sale happened');

  const { state: sold, reply } = expectCommand(state, cfg, {
    type: 'SELL_FISH', fishIds: ['fish.c', 'fish.a', 'fish.b'], confirmProtected: true,
  });
  assert.deepEqual(reply.fishIds, ['fish.a', 'fish.b', 'fish.c'], 'stable ID order');
  assert.deepEqual(Object.keys(sold.fish), []);
  assert.equal(Object.keys(sold.archives).length, 3, 'archives stay for history');
  assert.equal(sold.stats.counts.successes, successes, 'selling grants no capture XP');
  assert.equal(sold.totalXp, '0');
  const saleEntries = sold.ledger.filter((entry) => entry.reason === 'SALE');
  assert.deepEqual(saleEntries.map((entry) => entry.id), [...saleEntries.map((entry) => entry.id)].sort());
  assert.equal(reply.goldDelta, '24');
  assert.equal(sold.gold, '124');

  expectCommandError(sold, cfg, { type: 'SELL_FISH', fishIds: ['fish.a'], confirmProtected: true }, 'NOT_FOUND');
  expectCommandError(sold, cfg, { type: 'SELL_FISH', fishIds: [], confirmProtected: false }, 'INVALID_ARGUMENT');
  expectCommandError(sold, cfg, { type: 'SELL_FISH', fishIds: ['fish.b', 'fish.b'], confirmProtected: false }, 'INVALID_ARGUMENT');
});

test('CMD15 a retain rule protects fish until the rule set changes', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  installFish(state, cfg, { id: 'fish.keep', weightG: 120, catchAt: state.cursorMs });
  const retained = expectCommand(state, cfg, {
    type: 'SET_POLICIES',
    policies: {
      retain: [{ id: 'keep.big', enabled: true, predicate: { type: 'WEIGHT', minG: 100 } }],
      sell: [], overflow: 'STOP',
      replenish: { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'STOP' },
    },
  }).state;
  expectCommandError(retained, cfg, { type: 'SELL_FISH', fishIds: ['fish.keep'], confirmProtected: false }, 'FISH_PROTECTED');
  const sold = expectCommand(retained, cfg, { type: 'SELL_FISH', fishIds: ['fish.keep'], confirmProtected: true });
  assert.deepEqual(Object.keys(sold.state.fish), []);
});

// ---------------------------------------------------------------------------
// CMD16 BUY_TANK
// ---------------------------------------------------------------------------

test('CMD16 BUY_TANK validates slots, capacity, duplicates and balance; ids are stable', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  const bought = expectCommand(state, cfg, { type: 'BUY_TANK', typeId: 'tank.basic', slot: 1 });
  const tankId = Object.keys(bought.state.tanks)[0];
  assert.match(tankId, /^test\.epoch:tank:\d+$/, 'stable epoch-scoped tank identity');
  assert.equal(bought.state.tanks[tankId].slot, 1);
  assert.equal(bought.state.gold, '70');
  assert.deepEqual(bought.reply.objectIds, [tankId]);
  assert.equal(Object.keys(bought.state.fish).length, 0, 'no fish is migrated automatically');

  expectCommandError(bought.state, cfg, { type: 'BUY_TANK', typeId: 'tank.basic', slot: 1 }, 'NO_TANK_SLOT');
  expectCommandError(bought.state, cfg, { type: 'BUY_TANK', typeId: 'tank.basic', slot: 2 }, 'NO_TANK_SLOT');
  expectCommandError(bought.state, cfg, { type: 'BUY_TANK', typeId: 'tank.unknown', slot: 1 }, 'NOT_FOUND');
  const poor = freshState(cfg);
  setGold(poor, '10');
  expectCommandError(poor, cfg, { type: 'BUY_TANK', typeId: 'tank.basic', slot: 1 }, 'INSUFFICIENT_GOLD');

  setGold(bought.state, '500');
  const expanded = expectCommand(bought.state, cfg, { type: 'EXPAND_TANK_SLOTS', tierId: 'slot.1' }).state;
  const second = expectCommand(expanded, cfg, { type: 'BUY_TANK', typeId: 'tank.basic', slot: 2 });
  assert.equal(Object.keys(second.state.tanks).length, 2);
});

// ---------------------------------------------------------------------------
// CMD17 UPGRADE_TANK
// ---------------------------------------------------------------------------

test('CMD-T21 an upgrade needs the full target price (99 rejected, 100 charged) and keeps the tank', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  addTank(state, 'tank.one', 'tank.basic', 1);
  setGold(state, '99');
  expectCommandError(state, cfg, { type: 'UPGRADE_TANK', tankId: 'tank.one', typeId: 'tank.premium' }, 'INSUFFICIENT_GOLD');
  assert.equal(state.tanks['tank.one'].typeId, 'tank.basic');
  setGold(state, '100');
  const { state: upgraded, reply } = expectCommand(state, cfg, {
    type: 'UPGRADE_TANK', tankId: 'tank.one', typeId: 'tank.premium',
  });
  assert.equal(upgraded.gold, '0', 'the full target price is charged with no trade-in');
  assert.equal(reply.goldDelta, '-100');
  assert.equal(upgraded.tanks['tank.one'].typeId, 'tank.premium');
  assert.equal(upgraded.tanks['tank.one'].slot, 1);
  assert.equal(upgraded.tanks['tank.one'].id, 'tank.one');
  assert.equal(upgraded.ledger.filter((entry) => entry.reason === 'TANK').length, 1);

  expectCommandError(upgraded, cfg, { type: 'UPGRADE_TANK', tankId: 'tank.one', typeId: 'tank.salt' }, 'LOCKED');
  expectCommandError(upgraded, cfg, { type: 'UPGRADE_TANK', tankId: 'tank.missing', typeId: 'tank.premium' }, 'NOT_FOUND');
});

test('CMD17 upgrades validate every resident fish for space and keep ownership unchanged', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  addTank(state, 'tank.one', 'tank.basic', 1);
  installFish(state, cfg, { id: 'fish.big', weightG: 199, catchAt: state.cursorMs, owner: { kind: 'TANK', tankId: 'tank.one' } });
  setGold(state, '500');
  const ok = expectCommand(state, cfg, { type: 'UPGRADE_TANK', tankId: 'tank.one', typeId: 'tank.premium' });
  assert.equal(ok.state.fish['fish.big'].owner.kind, 'TANK');
  assert.deepEqual((ok.state.fish['fish.big'].owner as { tankId: string }).tankId, 'tank.one');

  const tight = deep(state);
  installFish(tight, cfg, { id: 'fish.big2', weightG: 199, catchAt: tight.cursorMs, owner: { kind: 'TANK', tankId: 'tank.one' } });
  setGold(tight, '500');
  expectCommandError(tight, cfg, { type: 'UPGRADE_TANK', tankId: 'tank.one', typeId: 'tank.cramped' }, 'TANK_FULL');
  assert.equal(tight.tanks['tank.one'].typeId, 'tank.basic');
  assert.equal(tight.gold, '500', 'a rejected upgrade charges nothing');
});

// ---------------------------------------------------------------------------
// CMD18 MOVE_FISH
// ---------------------------------------------------------------------------

test('CMD-T09/T10 moves enforce warehouse capacity, water, weight, space and single ownership', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  warehouseFish(state, cfg, 20);
  installFish(state, cfg, { id: 'fish.tank', weightG: 60, catchAt: state.cursorMs, owner: { kind: 'TANK', tankId: 'tank.one' } });
  addTank(state, 'tank.one', 'tank.basic', 1);
  addTank(state, 'tank.salt', 'tank.salt', 2);
  addTank(state, 'tank.small', 'tank.small', 3);
  expectCommandError(state, cfg, {
    type: 'MOVE_FISH', fishId: 'fish.tank', destination: { kind: 'WAREHOUSE' },
  }, 'WAREHOUSE_FULL');
  assert.deepEqual(state.fish['fish.tank'].owner, { kind: 'TANK', tankId: 'tank.one' });
  assert.equal(Object.keys(state.fish).length, 21, 'no old fish was auto-sold');

  expectCommandError(state, cfg, {
    type: 'MOVE_FISH', fishId: 'fish.tank', destination: { kind: 'PENDING' },
  }, 'INVALID_ARGUMENT');
  expectCommandError(state, cfg, {
    type: 'MOVE_FISH', fishId: 'fish.tank', destination: { kind: 'TANK', tankId: 'tank.one' },
  }, 'NO_CHANGE');
  expectCommandError(state, cfg, {
    type: 'MOVE_FISH', fishId: 'fish.tank', destination: { kind: 'TANK', tankId: 'tank.salt' },
  }, 'TANK_INCOMPATIBLE');

  installFish(state, cfg, { id: 'fish.heavy', weightG: 199, catchAt: state.cursorMs });
  expectCommandError(state, cfg, {
    type: 'MOVE_FISH', fishId: 'fish.heavy', destination: { kind: 'TANK', tankId: 'tank.small' },
  }, 'TANK_INCOMPATIBLE');

  addTank(state, 'tank.big', 'tank.premium', 4);
  const moved = expectCommand(state, cfg, {
    type: 'MOVE_FISH', fishId: 'fish.heavy', destination: { kind: 'TANK', tankId: 'tank.big' },
  });
  assert.deepEqual(moved.state.fish['fish.heavy'].owner, { kind: 'TANK', tankId: 'tank.big' });
  assert.equal(moved.state.totalXp, '0', 'moving grants no XP');
  assert.equal(Object.keys(moved.state.archives).length, 22, 'archives are unchanged');

  expectCommandError(moved.state, cfg, {
    type: 'MOVE_FISH', fishId: 'fish.heavy', destination: { kind: 'TANK', tankId: 'tank.small' },
  }, 'TANK_INCOMPATIBLE');
});

test('CMD18 SPECIAL fish require a compatibility-tag intersection with the target tank', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  addTank(state, 'tank.deep', 'tank.deep', 1);
  addTank(state, 'tank.deepB', 'tank.deepB', 2);
  installFish(state, cfg, {
    id: 'fish.abyss', speciesId: 'species.abyss', weightG: 60, catchAt: state.cursorMs,
  });
  expectCommandError(state, cfg, {
    type: 'MOVE_FISH', fishId: 'fish.abyss', destination: { kind: 'TANK', tankId: 'tank.deepB' },
  }, 'TANK_INCOMPATIBLE');
  const moved = expectCommand(state, cfg, {
    type: 'MOVE_FISH', fishId: 'fish.abyss', destination: { kind: 'TANK', tankId: 'tank.deep' },
  });
  assert.deepEqual(moved.state.fish['fish.abyss'].owner, { kind: 'TANK', tankId: 'tank.deep' });
  expectCommandError(moved.state, cfg, {
    type: 'MOVE_FISH', fishId: 'fish.abyss', destination: { kind: 'TANK', tankId: 'tank.deepB' },
  }, 'TANK_INCOMPATIBLE');
});

test('CMD18 fish full rejects the move while the space computation excludes the moving fish', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  addTank(state, 'tank.one', 'tank.basic', 1);
  installFish(state, cfg, { id: 'fish.a', weightG: 199, catchAt: state.cursorMs });
  installFish(state, cfg, { id: 'fish.b', weightG: 199, catchAt: state.cursorMs });
  const first = expectCommand(state, cfg, {
    type: 'MOVE_FISH', fishId: 'fish.a', destination: { kind: 'TANK', tankId: 'tank.one' },
  });
  expectCommandError(first.state, cfg, {
    type: 'MOVE_FISH', fishId: 'fish.b', destination: { kind: 'TANK', tankId: 'tank.one' },
  }, 'TANK_FULL');
});

// ---------------------------------------------------------------------------
// TX-T04: pending fish moved to a legal tank, then a legal resume continues
// ---------------------------------------------------------------------------

test('TX-T04 moving the pending fish into a tank allows resume without duplicated capture rewards', () => {
  const cfg = commandConfig();
  let state = startAt(cfg);
  warehouseFish(state, cfg, 19);
  state = advanceTo(cfg, state, cfg.world.anchorRealMs + 1500);
  installFish(state, cfg, { id: 'fill', weightG: 60, catchAt: cfg.world.anchorRealMs });
  state = advanceTo(cfg, state, cfg.world.anchorRealMs + 2150);
  assert.equal(state.fishing.pauseReason, 'PENDING_FISH');
  const pending = Object.values(state.fish).find((fish) => fish.owner.kind === 'PENDING')!;
  const successes = state.stats.counts.successes;
  const archives = Object.keys(state.archives).length;
  const xp = state.totalXp;

  addTank(state, 'tank.pending', 'tank.premium', 1);
  const moved = expectCommand(state, cfg, {
    type: 'MOVE_FISH', fishId: pending.id, destination: { kind: 'TANK', tankId: 'tank.pending' },
  });
  assert.deepEqual(moved.state.fish[pending.id].owner, { kind: 'TANK', tankId: 'tank.pending' });
  assert.equal(moved.state.totalXp, xp, 'moving grants no XP');
  assert.equal(moved.state.stats.counts.successes, successes);
  assert.equal(Object.keys(moved.state.archives).length, archives);
  assert.equal(moved.state.fishing.phase, 'PAUSED', 'the pause persists until a legal resume');

  const resumed = expectCommand(moved.state, cfg, { type: 'RESUME_FISHING' });
  assert.equal(resumed.state.fishing.phase, 'PREPARING');
  const after = advanceBy(cfg, resumed.state, 300);
  assert.equal(after.stats.counts.successes, successes);
  assert.equal(Object.keys(after.archives).length, archives);
  assert.equal(after.recentSettlements.length, 1);
});

test('CMD15 selling the pending fish keeps the pause and grants coins without capture rewards', () => {
  const cfg = commandConfig();
  let state = startAt(cfg);
  warehouseFish(state, cfg, 19);
  state = advanceTo(cfg, state, cfg.world.anchorRealMs + 1500);
  installFish(state, cfg, { id: 'fill', weightG: 60, catchAt: cfg.world.anchorRealMs });
  state = advanceTo(cfg, state, cfg.world.anchorRealMs + 2150);
  const pending = Object.values(state.fish).find((fish) => fish.owner.kind === 'PENDING')!;
  const expected = runCommand(state, cfg, { type: 'SELL_FISH', fishIds: [pending.id], confirmProtected: false });
  assert.ok(expected.ok);
  assert.equal(expected.data.state.fishing.phase, 'PAUSED');
  assert.equal(expected.data.state.stats.counts.successes, '1');
});
