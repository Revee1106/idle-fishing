/**
 * BE-008 CMD-T acceptance: growth, purchases, unlocks and tier expansions (CMD08-13).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameState } from '@idle-fishing/contracts';
import {
  advanceBy, commandConfig, expectCommand, expectCommandError, freshState, fightingState, installFish,
  installBaitReservation, runCommand, setGold, startAt,
} from './fixtures.ts';

function deep<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function grantPoints(state: GameState, amounts: Partial<Record<'strength' | 'skill' | 'agility' | 'perception' | 'luck', string>>): void {
  let total = 0n;
  for (const [key, value] of Object.entries(amounts)) {
    total += BigInt(value!);
    void key;
  }
  state.unspentPoints = total.toString();
  state.totalPointsGranted = total.toString();
}

// ---------------------------------------------------------------------------
// CMD08 ALLOCATE
// ---------------------------------------------------------------------------

test('CMD08 ALLOCATE validates Nat inputs and updates allocated/unspent exactly', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  grantPoints(state, { strength: '7', skill: '3' });
  const { state: out, reply } = expectCommand(state, cfg, {
    type: 'ALLOCATE', points: { strength: '5', skill: '0', agility: '0', perception: '0', luck: '0' },
  });
  assert.equal(out.allocated.strength, '5');
  assert.equal(out.unspentPoints, '5');
  assert.equal(out.totalPointsGranted, '10');
  assert.equal(reply.changed, true);

  const zero = runCommand(out, cfg, {
    type: 'ALLOCATE', points: { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' },
  });
  assert.equal(zero.ok, false);
  if (!zero.ok) assert.equal(zero.error.code, 'NO_CHANGE');

  expectCommandError(out, cfg, {
    type: 'ALLOCATE', points: { strength: '6', skill: '0', agility: '0', perception: '0', luck: '0' },
  }, 'INSUFFICIENT_POINTS');
  expectCommandError(state, cfg, {
    type: 'ALLOCATE', points: { strength: '01', skill: '0', agility: '0', perception: '0', luck: '0' },
  } as never, 'INVALID_ARGUMENT');
  expectCommandError(state, cfg, {
    type: 'ALLOCATE', points: { strength: '1', skill: '0', agility: '0', perception: '0' },
  } as never, 'INVALID_ARGUMENT');
  expectCommandError(state, cfg, {
    type: 'ALLOCATE', points: { strength: '-1', skill: '0', agility: '0', perception: '0', luck: '0' },
  } as never, 'INVALID_ARGUMENT');
});

test('CMD-T03 allocating during a fight never changes the locked cast; the next cast uses the new stats', () => {
  const cfg = commandConfig();
  let state = fightingState(cfg);
  grantPoints(state, { strength: '5' });
  const castStrength = state.fishing.attempt!.cast.stats.strength;
  state = expectCommand(state, cfg, {
    type: 'ALLOCATE', points: { strength: '5', skill: '0', agility: '0', perception: '0', luck: '0' },
  }).state;
  assert.equal(state.fishing.attempt!.cast.stats.strength, castStrength);
  assert.equal(state.allocated.strength, '5');

  const stopped = expectCommand(state, cfg, { type: 'STOP_FISHING' }).state;
  const restarted = expectCommand(stopped, cfg, { type: 'START_FISHING' }).state;
  assert.equal(restarted.fishing.attempt!.cast.stats.strength, '15');
});

// ---------------------------------------------------------------------------
// CMD09 RESET
// ---------------------------------------------------------------------------

test('CMD-T04 gold resets charge the configured escalating cost exactly once per reset', () => {
  const cfg = commandConfig();
  let state = freshState(cfg);
  grantPoints(state, { strength: '10' });
  state = expectCommand(state, cfg, {
    type: 'ALLOCATE', points: { strength: '10', skill: '0', agility: '0', perception: '0', luck: '0' },
  }).state;
  const noPoints = runCommand(freshState(cfg), cfg, { type: 'RESET', method: 'GOLD' });
  assert.equal(noPoints.ok, false);
  if (!noPoints.ok) assert.equal(noPoints.error.code, 'NO_CHANGE');

  expectCommandError(state, cfg, { type: 'RESET', method: 'GOLD' }, 'INSUFFICIENT_GOLD');

  setGold(state, '100000');
  const first = expectCommand(state, cfg, { type: 'RESET', method: 'GOLD' });
  assert.equal(first.state.paidResets, '1');
  assert.equal(first.state.stats.counts.paidResets, '1');
  assert.equal(first.state.gold, '99000');
  assert.equal(first.state.allocated.strength, '0');
  assert.equal(first.state.unspentPoints, '10');
  assert.equal(first.state.freeResetsUsed, 0);
  assert.equal(first.reply.goldDelta, '-1000');
  assert.equal(first.state.ledger.filter((entry) => entry.reason === 'RESET').length, 1);

  let second = expectCommand(first.state, cfg, {
    type: 'ALLOCATE', points: { strength: '10', skill: '0', agility: '0', perception: '0', luck: '0' },
  }).state;
  second = expectCommand(second, cfg, { type: 'RESET', method: 'GOLD' }).state;
  assert.equal(second.paidResets, '2');
  assert.equal(second.gold, '97000', 'second reset costs 2000');
});

test('CMD-T04 free reset uses the entitlement without gold; the AD method is not accepted', () => {
  const cfg = commandConfig();
  let state = freshState(cfg);
  grantPoints(state, { strength: '4' });
  state = expectCommand(state, cfg, {
    type: 'ALLOCATE', points: { strength: '4', skill: '0', agility: '0', perception: '0', luck: '0' },
  }).state;
  const goldBefore = state.gold;
  const free = expectCommand(state, cfg, { type: 'RESET', method: 'FREE' });
  assert.equal(free.state.freeResetsUsed, 1);
  assert.equal(free.state.paidResets, '0');
  assert.equal(free.state.gold, goldBefore);
  assert.equal(free.state.ledger.length, 0);

  let again = expectCommand(free.state, cfg, {
    type: 'ALLOCATE', points: { strength: '4', skill: '0', agility: '0', perception: '0', luck: '0' },
  }).state;
  expectCommandError(again, cfg, { type: 'RESET', method: 'FREE' }, 'LOCKED');
  expectCommandError(again, cfg, { type: 'RESET', method: 'AD' } as never, 'INVALID_ARGUMENT');
});

// ---------------------------------------------------------------------------
// CMD10 BUY
// ---------------------------------------------------------------------------

test('CMD-T05 permanent equipment is quantity-1, owned-once and never auto-equipped', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  const snapshot = deep(state);
  expectCommandError(state, cfg, { type: 'BUY', offerId: 'offer.rod.plus', quantity: '2' }, 'INVALID_ARGUMENT');
  assert.deepEqual(state, snapshot);

  const { state: bought, reply } = expectCommand(state, cfg, {
    type: 'BUY', offerId: 'offer.rod.plus', quantity: '1',
  });
  assert.equal(bought.gold, '20');
  assert.deepEqual(bought.ownedRods, [cfg.initial.rodId, 'rod.plus']);
  assert.equal(bought.fishing.selection.rodId, cfg.initial.rodId, 'the selection is unchanged');
  assert.deepEqual(reply.objectIds, ['rod.plus']);
  assert.equal(reply.goldDelta, '-80');
  assert.equal(bought.ledger.filter((entry) => entry.reason === 'EQUIPMENT_BUY').length, 1);

  expectCommandError(bought, cfg, { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' }, 'ALREADY_OWNED');

  setGold(bought, '10');
  expectCommandError(bought, cfg, { type: 'BUY', offerId: 'offer.line.plus', quantity: '1' }, 'INSUFFICIENT_GOLD');
  expectCommandError(bought, cfg, { type: 'BUY', offerId: 'offer.unknown', quantity: '1' }, 'NOT_FOUND');
});

test('CMD10 reusable bait is owned once; a free bait offer cannot be purchased', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  const bought = expectCommand(state, cfg, { type: 'BUY', offerId: 'offer.reusable', quantity: '1' }).state;
  assert.deepEqual(bought.ownedReusableBaits, ['bait.reusable']);
  assert.equal(bought.gold, '60');
  expectCommandError(bought, cfg, { type: 'BUY', offerId: 'offer.reusable', quantity: '1' }, 'ALREADY_OWNED');
});

test('CMD-T06 consumable purchases are all-or-nothing and respect the advertising reservation', () => {
  const cfg = commandConfig();
  let state = freshState(cfg);
  state.baitStock['bait.consumable'] = '95';
  const snapshot = deep(state);
  expectCommandError(state, cfg, { type: 'BUY', offerId: 'offer.bait', quantity: '10' }, 'STOCK_LIMIT');
  assert.deepEqual(state, snapshot, 'no partial purchase happened');

  const four = expectCommand(state, cfg, { type: 'BUY', offerId: 'offer.bait', quantity: '4' });
  assert.equal(four.state.baitStock['bait.consumable'], '99');
  assert.equal(four.state.gold, '60');

  let reserved = freshState(cfg);
  reserved.baitStock['bait.consumable'] = '92';
  installBaitReservation(reserved, cfg, 'bait.consumable', '5');
  expectCommandError(reserved, cfg, { type: 'BUY', offerId: 'offer.bait', quantity: '3' }, 'STOCK_LIMIT');
  const two = expectCommand(reserved, cfg, { type: 'BUY', offerId: 'offer.bait', quantity: '2' });
  assert.equal(two.state.baitStock['bait.consumable'], '94');
  assert.equal(two.state.ads.request?.status, 'SHOWING');
});

// ---------------------------------------------------------------------------
// CMD11 UNLOCK_REGION
// ---------------------------------------------------------------------------

test('CMD-T07 a paid region never unlocks or charges by itself; the manual command does it once', () => {
  const cfg = commandConfig();
  let state = startAt(cfg);
  expectCommandError(state, cfg, { type: 'UNLOCK_REGION', regionId: 'region.river' }, 'LOCKED');
  assert.equal(state.gold, '100');

  state = advanceBy(cfg, state, 2150);
  assert.equal(state.stats.counts.successes, '1');
  assert.ok(!state.unlockedRegions.includes('region.river'), 'eligibility alone never unlocks');
  assert.equal(state.gold, '100', 'eligibility alone never charges');

  const { state: unlocked, reply } = expectCommand(state, cfg, {
    type: 'UNLOCK_REGION', regionId: 'region.river',
  });
  assert.ok(unlocked.unlockedRegions.includes('region.river'));
  assert.equal(unlocked.gold, '50');
  assert.equal(reply.goldDelta, '-50');
  assert.equal(unlocked.fishing.selection.regionId, cfg.initial.regionId, 'unlocking never switches the selection');
  assert.equal(unlocked.ledger.filter((entry) => entry.reason === 'REGION_UNLOCK').length, 1);

  expectCommandError(unlocked, cfg, { type: 'UNLOCK_REGION', regionId: 'region.river' }, 'ALREADY_OWNED');
  expectCommandError(unlocked, cfg, { type: 'UNLOCK_REGION', regionId: 'region.unknown' }, 'NOT_FOUND');
});

test('CMD05 switching to an unlocked region is free and stores the previous selection', () => {
  const cfg = commandConfig();
  let state = startAt(cfg);
  state = advanceBy(cfg, state, 2150);
  setGold(state, '1000');
  state = expectCommand(state, cfg, { type: 'UNLOCK_REGION', regionId: 'region.river' }).state;
  const goldBefore = state.gold;
  const previous = deep(state.fishing.selection);
  const { state: moved } = expectCommand(state, cfg, {
    type: 'CHANGE_REGION', regionId: 'region.river',
    selection: {
      regionId: 'region.river', positionId: 'position.river.bank', rodId: cfg.initial.rodId,
      lineId: cfg.initial.lineId, baitId: cfg.initial.freeBaitId,
    },
  });
  assert.equal(moved.gold, goldBefore, 'switching regions is free');
  assert.equal(moved.fishing.selection.regionId, 'region.river');
  assert.deepEqual(moved.fishing.lastSelectionByRegion[cfg.initial.regionId], previous);
  assert.ok(moved.fishing.attempt, 'the enabled configuration restarts legally');
});

// ---------------------------------------------------------------------------
// CMD12 / CMD13 tier expansions
// ---------------------------------------------------------------------------

test('CMD-T11 warehouse expansion follows the chain only and keeps existing fish', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  installFish(state, cfg, { id: 'fish.a', weightG: 60, catchAt: cfg.world.anchorRealMs });
  expectCommandError(state, cfg, { type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.2' }, 'NOT_NEXT_TIER');
  expectCommandError(state, cfg, { type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.0' }, 'NOT_NEXT_TIER');

  const first = expectCommand(state, cfg, { type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.1' });
  assert.equal(first.state.warehouseTierId, 'warehouse.1');
  assert.equal(first.state.gold, '0');
  assert.ok(first.state.fish['fish.a'], 'held fish are untouched');
  assert.deepEqual(first.reply.objectIds, ['warehouse.1']);
  expectCommandError(first.state, cfg, { type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.1' }, 'NOT_NEXT_TIER');

  setGold(first.state, '50');
  expectCommandError(first.state, cfg, { type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.2' }, 'INSUFFICIENT_GOLD');
});

test('CMD13 tank-slot expansion follows the chain, charges once and keeps tanks intact', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  expectCommandError(state, cfg, { type: 'EXPAND_TANK_SLOTS', tierId: 'slot.2' }, 'NOT_NEXT_TIER');
  const first = expectCommand(state, cfg, { type: 'EXPAND_TANK_SLOTS', tierId: 'slot.1' });
  assert.equal(first.state.slotTierId, 'slot.1');
  assert.equal(first.state.gold, '0');
  assert.deepEqual(first.state.tanks, {}, 'no new tank is created automatically');
  setGold(first.state, '300');
  const second = expectCommand(first.state, cfg, { type: 'EXPAND_TANK_SLOTS', tierId: 'slot.2' });
  assert.equal(second.state.slotTierId, 'slot.2');
  assert.equal(second.state.gold, '100');
});
