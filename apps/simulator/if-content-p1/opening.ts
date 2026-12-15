import assert from 'node:assert/strict';
import type { ReadApi, Stat, Stats } from '@idle-fishing/contracts';
import { unwrap } from './fixed.ts';
import { balances, newMemoryPlayer, openingMs, stepMs, timeLimits } from './runtime.ts';
import type { Seed, WriteEvent } from './runtime.ts';

export const statOrder: readonly Stat[] = ['strength', 'skill', 'agility', 'perception', 'luck'];

export function nextAllocation(unspent: string, previous: Stats): Stats {
  const points: Stats = { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' };
  const total = statOrder.reduce((sum, key) => sum + BigInt(previous[key]), 0n);
  for (let i = 0n; i < BigInt(unspent); ++i) {
    const key = statOrder[Number((total + i) % 5n)];
    points[key] = String(BigInt(points[key]) + 1n);
  }
  return points;
}

export function marketFish(read: ReadApi) {
  const fish = unwrap(read.fish({ owner: { kind: 'WAREHOUSE' }, limit: 50, sort: 'TIME_DESC' }), 'warehouse fish');
  return fish.items.filter((item) => !item.manualLocked && !item.protected && BigInt(item.saleGold) > 0n);
}

export function checkInitial(player: Awaited<ReturnType<typeof newMemoryPlayer>>, slotCapacity: number) {
  const { app, initial } = player;
  assert.equal(app.read.player().gold, '0');
  assert.equal(app.read.player().level, '1');
  assert.equal(initial.totalXp, '0');
  assert.deepEqual(app.read.fishing().selection, {
    regionId: 'region.pond', positionId: 'pos.p1', rodId: 'rod.bamboo', lineId: 'line.nylon', baitId: 'bait.free',
  });
  const inventory = app.read.inventory();
  assert.equal(inventory.capacity, 30);
  assert.equal(slotCapacity, 1);
  assert.equal(inventory.count, 0);
  assert.deepEqual(inventory.rods, ['rod.bamboo']);
  assert.deepEqual(inventory.lines, ['line.nylon']);
  assert.equal(app.read.policies().overflow, 'STOP');
  assert.equal(app.read.policies().replenish.enabled, false);
  assert.equal(app.read.fishing().enabled, false);
  assert.equal(initial.rootSeed, player.state.rootSeed);
  assert(app.read.adOptions().every(({ available }) => !available));
}

type Pack = ReturnType<typeof import('./fixed.ts').loadPack>;

export async function opening(pack: Pack, seed: Seed, domain: string, write: WriteEvent) {
  const wall = performance.now();
  const player = await newMemoryPlayer(pack.resolver, seed, domain, write);
  const { app, clock, observer } = player;
  assert.equal(player.initial.rootSeed, seed);
  const slotCapacity = pack.config.slots[player.initial.slotTierId].capacity;
  checkInitial(player, slotCapacity);
  write({ kind: 'initial', seed, mode: 'B', slotCapacity, state: player.initial });
  let seenFish = 0;
  let firstLevel: number | null = null;
  let firstSale: number | null = null;

  await player.dispatch({ type: 'START_FISHING' });
  while (clock.now < openingMs) {
    if (performance.now() - wall >= timeLimits.wallMs) throw new Error('Opening wall time budget');
    await player.tick(Math.min(stepMs, openingMs - clock.now));
    const view = app.read.player();
    if (BigInt(view.level) > 1n && firstLevel === null) firstLevel = clock.now;
    if (view.unspent !== '0') await player.dispatch({ type: 'ALLOCATE', points: nextAllocation(view.unspent, view.allocated) });
    const inventory = app.read.inventory();
    if (inventory.count === seenFish) continue;
    const allowed = marketFish(app.read);
    if (allowed.length > 0) {
      const reply = await player.dispatch({
        type: 'SELL_FISH', fishIds: allowed.map(({ id }) => id), confirmProtected: false,
      });
      assert(BigInt(reply.goldDelta) > 0n);
      firstSale ??= clock.now;
    }
    seenFish = app.read.inventory().count;
  }
  const beforeStop = balances(player.state);
  await player.dispatch({ type: 'STOP_FISHING' });
  const attemptsAfterStop = app.read.statistics().counts.attempts;
  await player.tick(60_000);
  assert.equal(app.read.fishing().enabled, false);
  assert.equal(app.read.statistics().counts.attempts, attemptsAfterStop);
  const initialStock = player.initial.baitStock;
  assert.deepEqual(app.read.inventory().baitStock, initialStock);
  assert.equal(app.read.statistics().counts.baitUsed, '0');
  assert(observer.ledger.every(({ reason }) => reason !== 'BAIT_BUY'));
  const first = observer.settlements.find(({ outcome }) => outcome === 'SUCCESS');
  const summary = {
    seed, firstCatchMs: first?.at ?? null, firstLevelMs: firstLevel, firstSaleMs: firstSale,
    firstCatchEntries: observer.ledger.filter(({ attemptId }) => first && attemptId === first.attemptId),
    beforeStop, afterStop: balances(player.state),
    settlements: observer.settlements, ledger: observer.ledger,
  };
  write({ kind: 'end', summary, state: player.state });
  return summary;
}
