import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Clock } from '../../../../../apps/simulator/if-content-p1/s2/domain.ts';
import { DAY, loginIntervals } from '../../../../../apps/simulator/if-content-p1/s2/calendar.ts';
import { allocation, strategyNames } from '../../../../../apps/simulator/if-content-p1/s2/strategy.ts';
import { nearestRank, survivalQuantile } from '../../../../../apps/simulator/if-content-p1/s2/statistics.ts';
import { candidatePlan, matrix } from '../../../../../apps/simulator/if-content-p1/s2/manifest.ts';
import { parseArguments, runId, seed32 } from '../../../../../apps/simulator/if-content-p1/s2/run.ts';

test('daily calendars retain the terminal login without a new session', () => {
  for (const rate of [1, 2, 4] as const) {
    const schedule = loginIntervals(rate, 7 * DAY);
    assert.equal(schedule.length, 7 * rate + 1);
    assert.deepEqual(schedule.at(-1), { login: 7 * DAY, hide: 7 * DAY, terminal: true });
    for (const [index, item] of schedule.slice(0, -1).entries()) {
      assert.equal(item.login, index * DAY / rate);
      assert.equal(item.hide, item.login + 600_000);
    }
  }
});

test('clock requires a safe nondecreasing target', () => {
  const clock = new Clock();
  clock.advanceTo(6_000);
  assert.equal(clock.wallNowMs(), 6_000);
  assert.equal(clock.monotonicNowMs(), 6_000);
  assert.throws(() => clock.advanceTo(5_999));
  assert.throws(() => clock.advanceTo(Number.MAX_SAFE_INTEGER + 1));
});

test('runner rejects malformed or unauthorized diagnostic input', () => {
  assert.equal(seed32('1'), 1);
  assert.equal(seed32('100'), 100);
  for (const seed of ['0', '101', '1.0', '001', '9e1']) assert.throws(() => seed32(seed));
  for (const id of ['../x', 'a/b', 'C:\\a', '.x']) assert.throws(() => runId(id));
  assert.throws(() => parseArguments(['run', '--seed', '1']), /invalid options/);
  assert.throws(() => parseArguments(['diagnose', '--case', 'C09', '--seed', '89', '--run-id', 'a3-c09-89']), /unauthorized/);
  assert.throws(() => parseArguments(['diagnose', '--case', 'C01', '--seed', '89', '--seed', '89']), /duplicate/);
});

test('exact nine strategy names and twelve daily cells', () => {
  assert.equal(strategyNames.length, 9);
  assert.equal(new Set(matrix.map(row => row.id)).size, 12);
  const empty = { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' };
  for (const strategy of strategyNames) {
    const points = allocation(strategy, '7', empty);
    assert.equal(Object.values(points).reduce((sum, value) => sum + Number(value), 0), 7);
    if (strategy in empty) assert.equal(points[strategy as keyof typeof empty], '7');
    else assert.deepEqual(points, { strength: '2', skill: '2', agility: '1', perception: '1', luck: '1' });
  }
  assert.equal(candidatePlan(1).executionAuthorized, false);
  assert.equal(candidatePlan(100).rows.length, candidatePlan(1).rows.length * 100);
  assert.throws(() => candidatePlan(0));
  assert.throws(() => candidatePlan(101));
});

test('nearest rank and survival quantiles retain right censoring', () => {
  assert.equal(nearestRank([], 0.5), null);
  assert.equal(nearestRank([20, 1, 1, 90], 0.5), 1);
  const points = [{ at: 10, event: true }, { at: 10, event: false }];
  assert.equal(survivalQuantile(points, 0.5), 10);
  assert.equal(survivalQuantile(points, 0.75), null);
  assert.equal(survivalQuantile([{ at: 1, event: false }, { at: 10, event: true }], 0.9), 10);
  assert.equal(survivalQuantile([{ at: 1, event: false }, { at: 10, event: false }], 0.1), null);
});

import type { PublicFish, ReadApi, Selection } from '@idle-fishing/contracts';
import { action, saleBatches, selectionKey, warehouseFish } from '../../../../../apps/simulator/if-content-p1/s2/strategy.ts';

test('warehouse decisions scan page 50, keep locks, and batch batches of twenty', () => {
  const fish: PublicFish[] = Array.from({ length: 55 }, (_, index) => ({
    id: 'fish.' + index, speciesId: 'test', nameKey: 'test', weightG: 1, grade: 'NORMAL', colorId: 'normal',
    catchAt: 55 - index, owner: { kind: 'WAREHOUSE' }, manualLocked: index === 0,
    protected: index === 54, saleGold: '1',
  }));
  const sizes: number[] = [];
  const read = { fish({ cursor, limit }: { cursor?: string; limit: number }) {
    sizes.push(limit);
    return cursor
      ? { ok: true, data: { items: fish.slice(50), revision: '1', total: 55 } }
      : { ok: true, data: { items: fish.slice(0,50), nextCursor: 'next', revision: '1', total: 55 } };
  } } as unknown as ReadApi;
  const scanned = warehouseFish(read);
  assert.deepEqual(sizes, [50,50]);
  assert.equal(scanned[0].id, 'fish.54');
  const batches = saleBatches(scanned);
  assert.deepEqual(batches.map(batch => batch.length), [20,20,13]);
  assert(!batches.flat().some(item => item.manualLocked || item.protected));
});

test('dynamic action rejects inadmissible moves and applies confirmed rates and stable ties', () => {
  const base: Selection = { positionId:'pos.p1', regionId:'region.pond', rodId:'rod.bamboo', lineId:'line.nylon', baitId:'bait.free' };
  const second = { ...base, positionId:'pos.p2' };
  const read = {
    fishing: () => ({ selection: base }),
    offers: () => [],
    equipmentCatalog: () => [
      { id:'rod.bamboo', kind:'ROD', owned:true, eligible:true },
      { id:'line.nylon', kind:'LINE', owned:true, eligible:true },
    ],
    regions: () => [{ id:'region.pond', unlocked:true, positions:[{ id:'pos.p1' }, { id:'pos.p2' }, { id:'pos.p3' }] }],
    admission: (pick: Selection) => ({ allowed: pick.positionId !== 'pos.p3' }),
  } as unknown as ReadApi;
  const experience = { activeMs: 120_000n, terminals: 3, cash: 5n, xp: 80n, collection: 2n, lastLogin: 1 };
  const history = new Map([[selectionKey(base), experience],
    [selectionKey(second), { ...experience, cash: 20n, xp: 25n, collection: 3n }]]);
  assert.equal(action(read, history, 'economy', 2).positionId, 'pos.p2');
  assert.equal(action(read, history, 'leveling', 2).positionId, 'pos.p1');
  assert.equal(action(read, history, 'collection', 2).positionId, 'pos.p2');
  history.set(selectionKey(second), experience);
  assert.equal(action(read, history, 'economy', 2).positionId, 'pos.p1');
});
