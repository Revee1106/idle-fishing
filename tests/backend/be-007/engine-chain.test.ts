import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AdvanceContext, ConfigSnapshot, GameState } from '@idle-fishing/contracts';
import {
  createProductionFishingEngine, resumeFishing,
} from '../../../packages/game-core/src/engine/index.ts';
import { natToBigInt } from '../../../packages/game-core/src/math/nat.ts';
import { offlineSession } from '../be-006/fixtures.ts';
import {
  baitId, gameState, installArchivedFish, oldFish, runSettlement, scenarioConfig, speciesId, terminalState, unwrap, versionsFor,
} from './fixtures.ts';

function rig(cfg: ConfigSnapshot) {
  const engine = createProductionFishingEngine();
  const versions = versionsFor(cfg);
  const zero = cfg.world.anchorRealMs;
  const initial = gameState(cfg);
  initial.fishing.enabled = true;
  initial.fishing.selection.baitId = initial.fishing.preferredBaitId = baitId;
  initial.baitStock[baitId] = '2';
  const start = (state = initial) => unwrap(engine.tryStart(state, versions, true));
  const advance = (state: GameState, ms: number, options: Partial<AdvanceContext> = {}) => unwrap(engine.advanceUntil(
    state, zero + ms, { mode: 'ONLINE', versions, maxNodes: 1000, allowStartAtTarget: true, ...options },
  ));
  return { engine, versions, zero, initial, start, advance };
}

function advanceThrough(runtime: ReturnType<typeof rig>, state: GameState, ms: number): GameState {
  let current = state;
  for (;;) {
    const step = runtime.advance(current, ms);
    current = step.state;
    if (step.reachedTarget) return current;
  }
}

test('real createFishingEngine(settleAttempt) runs cast, capture, archive, preparation and the next debit once', () => {
  const cfg = scenarioConfig();
  const runtime = rig(cfg);
  const cast = runtime.start();
  assert.equal(cast.baitStock[baitId], '1');
  assert.equal(cast.fishing.attempt?.seq, '1');

  const settled = advanceThrough(runtime, cast, 2150);
  assert.equal(settled.fishing.attempt, undefined);
  assert.equal(settled.fishing.phase, 'PREPARING');
  assert.equal(settled.recentSettlements.length, 1);
  assert.equal(settled.recentSettlements[0].outcome, 'SUCCESS');
  assert.equal(Object.keys(settled.archives).length, 1);
  assert.equal(settled.stats.counts.successes, '1');
  assert.ok(natToBigInt(settled.totalXp) > 0n);

  const next = advanceThrough(runtime, settled, 2400);
  assert.equal(next.fishing.attempt?.seq, '2');
  assert.equal(next.baitStock[baitId], '0');
  assert.equal(next.recentSettlements.length, 1, 'the second attempt has not settled yet');
});

test('TX-T13 offline settlement attributes new-catch auto sale, XP and gold to the session only', () => {
  const cfg = scenarioConfig((raw) => {
    raw.warehouse['warehouse.0'].capacity = 1;
  });
  const zero = cfg.world.anchorRealMs;
  const state = terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 });
  installArchivedFish(state, cfg, oldFish(cfg, 'old.1', 100, zero));
  state.fishing.policies.overflow = 'SELL_NEW';
  state.offline = offlineSession(zero, zero + 8 * 60 * 60 * 1000);
  const data = runSettlement(state, cfg);
  const session = data.state.offline;
  assert.ok(session);
  assert.equal(session.acc.successes, '1');
  assert.equal(session.acc.completedAttempts, '1');
  assert.equal(session.acc.newFishAutoSaleGold, '100');
  assert.equal(session.acc.fishValueGold, '100');
  assert.equal(session.acc.goldIn, '100');
  assert.equal(session.acc.xp, data.settlement.xp);
  assert.equal(session.acc.levels, '1');
  assert.equal(data.state.gold, '200');
  const sale = data.state.ledger.find(({ reason }) => reason === 'AUTO_SALE');
  assert.ok(sale && sale.reason === 'AUTO_SALE');
  assert.equal(sale.autoSale.origin, 'NEW_CATCH');
  assert.equal(sale.sessionId, session.id);
  assert.ok(data.state.fish['old.1'], 'the old warehouse fish stays');
});

const eightHoursMs = 8 * 60 * 60 * 1000;

function consistencyConfig(): ConfigSnapshot {
  return scenarioConfig((raw) => {
    raw.initial.gold = '100000';
    raw.positions[raw.initial.positionId].biteBaseMs = 45_000;
    raw.timing.prepare.maxWorkMs = raw.timing.prepare.minWorkMs = 5000;
    raw.capture.strengthMaxRisk = 0.3;
    raw.warehouse['warehouse.0'].capacity = 5;
  });
}

function sampleTargets(end: number): number[] {
  const targets: number[] = [];
  let cursor = 0;
  while (cursor < end) {
    // A deterministic irregular partition independent of any engine RNG stream.
    cursor = Math.min(end, cursor + 1 + ((cursor * 2654435761 + 97) >>> 0) % 271_000);
    targets.push(cursor);
  }
  return targets;
}

function replay(
  cfg: ConfigSnapshot, targets: readonly number[], maxNodes: number, mode: 'ONLINE' | 'OFFLINE',
): { state: GameState; slices: number } {
  const runtime = rig(cfg);
  runtime.initial.fishing.policies.replenish = { enabled: true, batch: 10, reserveGold: '20', onInsufficient: 'STOP' };
  runtime.initial.fishing.policies.overflow = 'SMART_SELL';
  runtime.initial.ads.speedMultiplier = 2;
  runtime.initial.ads.speedUntil = runtime.zero + 9007;
  const deadline = mode === 'OFFLINE' ? runtime.zero + eightHoursMs : undefined;
  if (deadline !== undefined) runtime.initial.offline = offlineSession(runtime.zero, deadline);
  let state = runtime.start(runtime.initial);
  let slices = 0;
  for (const ms of targets) {
    for (;;) {
      const step = runtime.advance(state, ms, {
        mode, ...(deadline === undefined ? {} : { deadline }), maxNodes, allowStartAtTarget: ms < eightHoursMs,
      });
      state = step.state;
      slices++;
      assert.ok(slices < 100_000, 'advance must terminate within a bounded number of slices');
      if (step.reachedTarget) break;
      assert.ok(state.cursorMs > 0 || step.processedNodes > 0);
    }
  }
  assert.equal(state.cursorMs, runtime.zero + eightHoursMs);
  return { state, slices };
}

function withoutRevision(state: GameState) {
  const { stateRevision: _, ...game } = state;
  return game;
}

test('CONS-T01 production settlement matches one-shot, minute, random and budget-1 partitions for eight hours', (t) => {
  const cfg = consistencyConfig();
  const baseline = replay(cfg, [eightHoursMs], Number.MAX_SAFE_INTEGER, 'ONLINE');
  const minutes = Array.from({ length: eightHoursMs / 60_000 }, (_, i) => (i + 1) * 60_000);
  const sliced = [
    replay(cfg, minutes, 73, 'ONLINE'),
    replay(cfg, sampleTargets(eightHoursMs), 11, 'ONLINE'),
    replay(cfg, [eightHoursMs], 1, 'ONLINE'),
  ];
  assert.ok(baseline.slices >= 1, 'critical settlements may force additional commit slices');
  assert.ok(Object.keys(baseline.state.archives).length > 100);
  assert.ok(Object.keys(baseline.state.records).length >= 5);
  assert.ok(baseline.state.records[JSON.stringify(['global'])]);
  assert.ok(baseline.state.recentSettlements.length > 0);
  for (const partition of sliced) {
    assert.deepEqual(withoutRevision(partition.state), withoutRevision(baseline.state));
  }
  t.diagnostic(`${Object.keys(baseline.state.archives).length} catches; ${sliced.map(({ slices }) => slices).join('/')} slices`);
});

test('CONS-T02 online and offline eight-hour settlement states match after explicit session attribution', (t) => {
  const cfg = consistencyConfig();
  const online = replay(cfg, [eightHoursMs], 317, 'ONLINE');
  const offline = replay(cfg, [eightHoursMs], 53, 'OFFLINE');
  const session = offline.state.offline;
  assert.ok(session);
  assert.equal(session.settledUntil, session.deadline);
  assert.equal(session.acc.fishingMs, eightHoursMs);
  assert.equal(session.acc.pausedMs, 0);
  assert.equal(session.acc.lostMs, 0);
  assert.equal(
    natToBigInt(session.acc.completedAttempts),
    natToBigInt(session.acc.successes) + natToBigInt(session.acc.empty) +
      natToBigInt(session.acc.replacement) +
      Object.values(session.acc.failures).reduce((sum, value) => sum + natToBigInt(value), 0n),
  );
  assert.ok(natToBigInt(session.acc.fishValueGold) > 0n);
  assert.ok(natToBigInt(session.acc.newFishAutoSaleGold) > 0n);
  assert.equal(session.acc.goldIn, online.state.stats.counts.goldIn);

  const handoff = resumeFishing(offline.state, true, versionsFor(cfg));
  delete handoff.offline;
  handoff.ledger = handoff.ledger.map(({ sessionId, ...entry }) => {
    assert.equal(sessionId, session.id);
    return entry;
  });
  assert.deepEqual(withoutRevision(handoff), withoutRevision(online.state));
  t.diagnostic(`${session.acc.successes} session successes; ${session.acc.newFishAutoSaleGold} auto-sale gold; ${offline.slices} slices`);
});
