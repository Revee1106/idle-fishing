import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FishInstance, GameConfig } from '@idle-fishing/contracts';
import { resumeFishing, settleAttempt } from '../../../packages/game-core/src/engine/index.ts';
import { coreModels } from '../../../packages/game-core/src/models/index.ts';
import {
  config, gameState, installArchivedFish, oldFish, runSettlement, scenarioConfig, speciesId, terminalState, unwrap, versionsFor,
} from './fixtures.ts';

function price(fish: { speciesId: string; weightG: number; colorId: string }, cfg: Parameters<typeof coreModels.salePrice>[1]) {
  return coreModels.salePrice(fish, cfg);
}

function withWarehouse(capacity: number, alter?: (raw: GameConfig) => void) {
  return scenarioConfig((raw) => {
    raw.warehouse['warehouse.0'].capacity = capacity;
    alter?.(raw);
  });
}

function fillWarehouse(state: ReturnType<typeof gameState>, cfg: ReturnType<typeof config>, fish: FishInstance[]) {
  for (const item of fish) installArchivedFish(state, cfg, item);
}

test('TX-T03 retain wins over an explicit sell rule and no old fish is sold retroactively', () => {
  const cfg = withWarehouse(20);
  const state = terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 });
  state.fishing.policies.retain = [{ id: 'retain.normal', enabled: true, predicate: { type: 'COLOR', ids: ['normal'] } }];
  state.fishing.policies.sell = [{ id: 'sell.carp', enabled: true, predicate: { type: 'SPECIES', ids: [speciesId] } }];
  const data = runSettlement(state, cfg);
  const archive = data.state.archives["test.epoch:archive:1"];
  assert.equal(data.state.fish[archive.fish.id].owner.kind, 'WAREHOUSE');
  assert.equal(data.state.gold, '100');
  assert.equal(data.settlement.goldDelta, '0');
  assert.equal(data.state.ledger.length, 0);
});

test('TX-T01 full STOP warehouse creates exactly one pending fish, pauses on preparation and keeps rewards once', () => {
  const cfg = withWarehouse(1);
  const state = terminalState(cfg, { outcome: 'SUCCESS', weightG: 100, colorId: 'gold' });
  fillWarehouse(state, cfg, [oldFish(cfg, 'old.1', 100, state.cursorMs)]);
  state.fishing.policies.overflow = 'STOP';
  state.fishing.policies.retain = [{ id: 'retain.firstColor', enabled: true, predicate: { type: 'FIRST_COLOR' } }];
  const data = runSettlement(state, cfg);
  const pending = Object.values(data.state.fish).filter(({ owner }) => owner.kind === 'PENDING');
  assert.equal(pending.length, 1);
  assert.equal(data.state.fishing.phase, 'PAUSED');
  assert.equal(data.state.fishing.pausedFrom, 'PREPARING');
  assert.equal(data.state.fishing.pauseReason, 'PENDING_FISH');
  assert.equal(data.state.fishing.prepare?.outcome, 'SUCCESS');
  assert.equal(data.mustCommit, true);
  assert.equal(data.state.stats.bySpecies[speciesId].count, '1');
  assert.equal(Object.keys(data.state.records).length, 5);
  assert.ok(data.state.claims.includes(JSON.stringify(['firstColor', speciesId, 'gold'])));
});

test('TX-T02 SMART protected catch sells the lowest stable id unprotected old fish and stores the new one', () => {
  const cfg = withWarehouse(2);
  const state = terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 });
  const first = oldFish(cfg, 'fish.b', 100, state.cursorMs);
  const second = oldFish(cfg, 'fish.a', 100, state.cursorMs);
  fillWarehouse(state, cfg, [first, second]);
  state.fishing.policies.overflow = 'SMART_SELL';
  state.fishing.policies.retain = [{ id: 'retain.first', enabled: true, predicate: { type: 'FIRST_SPECIES' } }];
  const expected = price(first, cfg);
  const data = runSettlement(state, cfg);
  assert.equal(data.state.fish['fish.a'], undefined, 'stable id order sells fish.a first');
  assert.ok(data.state.fish['fish.b']);
  const archive = data.state.archives["test.epoch:archive:1"];
  assert.equal(data.state.fish[archive.fish.id].owner.kind, 'WAREHOUSE');
  assert.equal(data.state.gold, (100n + BigInt(expected)).toString());
  const sale = data.state.ledger.find(({ reason }) => reason === 'AUTO_SALE');
  assert.ok(sale && sale.reason === 'AUTO_SALE');
  assert.deepEqual(sale.autoSale, { origin: 'WAREHOUSE_CLEANUP', fishId: 'fish.a' });
});

test('TX-T16 SMART compares the new catch with legal old fish for both price orders', () => {
  const make = (newColor: string, oldColor: string) => {
    const cfg = withWarehouse(1, (raw) => {
      const species = raw.species[speciesId];
      species.price = { baseGold: '2', referenceG: 100, weightExponent: 1 };
      species.colors = species.colors.map((color) => color.id === 'gold'
        ? { ...color, priceMultiplier: 5 } : { ...color, priceMultiplier: 1 });
    });
    const state = terminalState(cfg, { outcome: 'SUCCESS', weightG: 100, colorId: newColor });
    fillWarehouse(state, cfg, [oldFish(cfg, 'old.1', 100, state.cursorMs, oldColor)]);
    state.fishing.policies.overflow = 'SMART_SELL';
    return runSettlement(state, cfg);
  };

  const cheapNew = make('normal', 'gold');
  assert.equal(cheapNew.state.fish['old.1'] !== undefined, true);
  const archiveCheap = cheapNew.state.archives["test.epoch:archive:1"];
  assert.equal(cheapNew.state.fish[archiveCheap.fish.id], undefined, 'cheap new catch is auto-sold');
  const cheapSale = cheapNew.state.ledger.find(({ reason }) => reason === 'AUTO_SALE');
  assert.ok(cheapSale && cheapSale.reason === 'AUTO_SALE');
  assert.equal(cheapSale.autoSale.origin, 'NEW_CATCH');

  const expensiveNew = make('gold', 'normal');
  assert.equal(expensiveNew.state.fish['old.1'], undefined, 'cheaper old fish is sold');
  const archiveExpensive = expensiveNew.state.archives["test.epoch:archive:1"];
  assert.equal(expensiveNew.state.fish[archiveExpensive.fish.id].owner.kind, 'WAREHOUSE');
  const expensiveSale = expensiveNew.state.ledger.find(({ reason }) => reason === 'AUTO_SALE');
  assert.ok(expensiveSale && expensiveSale.reason === 'AUTO_SALE');
  assert.equal(expensiveSale.autoSale.origin, 'WAREHOUSE_CLEANUP');
});

test('TX-T17 equal prices sell the earlier catch, then the smallest UTF-16 id for equal times', () => {
  const cfg = withWarehouse(1);
  const state = terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }, cfg.world.anchorRealMs + 1000);
  fillWarehouse(state, cfg, [oldFish(cfg, 'z.old', 100, state.cursorMs - 1000)]);
  state.fishing.policies.overflow = 'SMART_SELL';
  const earlier = runSettlement(state, cfg);
  assert.equal(earlier.state.fish['z.old'], undefined, 'earlier catch loses to the later catch');

  const cfg2 = withWarehouse(1);
  const state2 = terminalState(cfg2, { outcome: 'SUCCESS', weightG: 100 });
  fillWarehouse(state2, cfg2, [oldFish(cfg2, 'z.old', 100, state2.cursorMs)]);
  state2.fishing.policies.overflow = 'SMART_SELL';
  const byId = runSettlement(state2, cfg2);
  const archive = byId.state.archives["test.epoch:archive:1"];
  assert.equal(byId.state.fish['z.old'] !== undefined, true, 'new id sorts before z.old');
  assert.equal(byId.state.fish[archive.fish.id], undefined);
});

test('TX-T18 protected new fish only replaces an unprotected old candidate and otherwise stays pending', () => {
  const cfg = withWarehouse(2);
  const state = terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 });
  const locked = oldFish(cfg, 'old.locked', 100, state.cursorMs);
  locked.manualLocked = true;
  const open = oldFish(cfg, 'old.open', 100, state.cursorMs);
  fillWarehouse(state, cfg, [locked, open]);
  state.fishing.policies.overflow = 'SMART_SELL';
  state.fishing.policies.retain = [{ id: 'retain.newOnly', enabled: true, predicate: { type: 'FIRST_SPECIES' } }];
  const data = runSettlement(state, cfg);
  assert.ok(data.state.fish['old.locked'], 'manual lock protects old fish');
  assert.equal(data.state.fish['old.open'], undefined, 'only the unprotected old fish is sold');
  const archive = data.state.archives["test.epoch:archive:1"];
  assert.equal(data.state.fish[archive.fish.id].owner.kind, 'WAREHOUSE');

  const pendingCfg = withWarehouse(1);
  const pendingState = terminalState(pendingCfg, { outcome: 'SUCCESS', weightG: 100 });
  const onlyLocked = oldFish(pendingCfg, 'old.locked', 100, pendingState.cursorMs);
  onlyLocked.manualLocked = true;
  fillWarehouse(pendingState, pendingCfg, [onlyLocked]);
  pendingState.fishing.policies.overflow = 'SMART_SELL';
  pendingState.fishing.policies.retain = [{ id: 'retain.newOnly', enabled: true, predicate: { type: 'FIRST_SPECIES' } }];
  const pending = runSettlement(pendingState, pendingCfg);
  assert.equal(pending.state.fishing.pauseReason, 'PENDING_FISH');

  const sellNewCfg = withWarehouse(1);
  const sellNewState = terminalState(sellNewCfg, { outcome: 'SUCCESS', weightG: 100 });
  const protectedOld = oldFish(sellNewCfg, 'old.locked', 100, sellNewState.cursorMs);
  protectedOld.manualLocked = true;
  fillWarehouse(sellNewState, sellNewCfg, [protectedOld]);
  sellNewState.fishing.policies.overflow = 'SMART_SELL';
  const sellNew = runSettlement(sellNewState, sellNewCfg);
  const sellNewArchive = sellNew.state.archives["test.epoch:archive:1"];
  assert.equal(sellNew.state.fish[sellNewArchive.fish.id], undefined, 'unprotected new catch is sold when no old candidate exists');
});

test('TX-T04 a pending fish moved to a tank can resume the retained preparation without a second reward', () => {
  const cfg = withWarehouse(1);
  const state = terminalState(cfg, { outcome: 'SUCCESS', weightG: 100, colorId: 'gold' });
  fillWarehouse(state, cfg, [oldFish(cfg, 'old.1', 100, state.cursorMs)]);
  state.fishing.policies.overflow = 'STOP';
  state.fishing.policies.retain = [{ id: 'retain.firstColor', enabled: true, predicate: { type: 'FIRST_COLOR' } }];
  const settled = runSettlement(state, cfg);
  const pending = Object.values(settled.state.fish).find(({ owner }) => owner.kind === 'PENDING');
  assert.ok(pending);
  const before = structuredClone(settled.state);
  settled.state.tanks['tank.fixture'] = { id: 'tank.fixture', typeId: Object.keys(cfg.tanks)[0], slot: 0 };
  pending.owner = { kind: 'TANK', tankId: 'tank.fixture' };
  const resumed = resumeFishing(settled.state, true, versionsFor(cfg));
  assert.equal(resumed.fishing.phase, 'PREPARING');
  assert.equal(resumed.fishing.prepare?.outcome, 'SUCCESS');
  assert.equal(resumed.claims.length, before.claims.length);
  assert.equal(resumed.level, before.level);
  assert.equal(resumed.xpInLevel, before.xpInLevel);
});

test('actual sale uses the current effective pricing configuration, not the locked cast version', () => {
  const oldCfg = withWarehouse(1, (raw) => {
    raw.species[speciesId].price = { baseGold: '50', referenceG: 100, weightExponent: 1 };
  });
  const current = config((raw) => {
    raw.version = { ...raw.version, configVersion: 'cfg.v0.3.1' };
    raw.warehouse['warehouse.0'].capacity = 1;
    raw.species[speciesId].price = { baseGold: '100', referenceG: 100, weightExponent: 1 };
  });
  const state = terminalState(oldCfg, { outcome: 'SUCCESS', weightG: 100 });
  state.version = { ...current.version };
  fillWarehouse(state, oldCfg, [oldFish(oldCfg, 'old.1', 100, state.cursorMs)]);
  state.fishing.policies.overflow = 'SELL_NEW';
  const result = unwrap(settleAttempt(state, state.fishing.attempt!.id, versionsFor(current, oldCfg)));
  const sale = result.state.ledger.find(({ reason }) => reason === 'AUTO_SALE');
  assert.ok(sale && sale.reason === 'AUTO_SALE');
  assert.equal(sale.delta, '100', 'current baseGold 100, not the locked 50');
  assert.equal(result.state.gold, (100n + 100n).toString());
});
