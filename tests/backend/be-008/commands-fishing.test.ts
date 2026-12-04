/**
 * BE-008 CMD-T acceptance: fishing, selection, policies and resume (CMD01-07).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameState } from '@idle-fishing/contracts';
import { pauseFishing } from '../../../packages/game-core/src/engine/index.ts';
import {
  advanceBy, advanceTo, commandConfig, expectCommand, expectCommandError, fightingState, freshState,
  installFish, runCommand, selectionFor, setGold, startAt, waitingState,
} from './fixtures.ts';

function deep<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function fishCount(state: GameState): number {
  return Object.keys(state.fish).length;
}

function installWarehouseFish(state: GameState, cfg: ReturnType<typeof commandConfig>, count: number): void {
  for (let index = 0; index < count; index += 1) {
    installFish(state, cfg, {
      id: `fix.wh.${index}`, weightG: 60, catchAt: cfg.world.anchorRealMs,
    });
  }
}

// ---------------------------------------------------------------------------
// CMD01 START_FISHING
// ---------------------------------------------------------------------------

test('CMD01 START starts from IDLE, never double-starts and never pre-debits the free bait', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  const input = deep(state);
  const { state: started, reply } = expectCommand(state, cfg, { type: 'START_FISHING' });
  assert.deepEqual(state, input, 'the input state is immutable');
  assert.equal(started.fishing.enabled, true);
  assert.equal(started.fishing.phase, 'CASTING');
  assert.ok(started.fishing.attempt);
  assert.equal(started.fishing.attempt!.seq, '1');
  assert.equal(started.baitStock['bait.free'] ?? '0', '0', 'free bait is unlimited, not debited');
  assert.equal(reply.changed, true);
  assert.deepEqual(reply.fishIds, []);

  const again = runCommand(started, cfg, { type: 'START_FISHING' });
  assert.equal(again.ok, false);
  if (!again.ok) assert.equal(again.error.code, 'NO_CHANGE');

  const stopped = expectCommand(started, cfg, { type: 'STOP_FISHING' }).state;
  assert.equal(stopped.fishing.phase, 'IDLE');
  assert.equal(stopped.fishing.enabled, false);
  assert.equal(stopped.fishing.attempt, undefined);
  assert.equal(stopped.stats.counts.cancelled, '1');
  assert.equal(stopped.fishing.lastTerminalAttemptSeq, '1');
  const secondStop = runCommand(stopped, cfg, { type: 'STOP_FISHING' });
  assert.equal(secondStop.ok, false);
  if (!secondStop.ok) assert.equal(secondStop.error.code, 'NO_CHANGE');
});

test('CMD01 missing bait pauses with PAUSED/NO_BAIT and creates no attempt id', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  state.fishing.selection.baitId = 'bait.consumable';
  state.fishing.preferredBaitId = 'bait.consumable';
  const { state: paused, reply } = expectCommand(state, cfg, { type: 'START_FISHING' });
  assert.equal(paused.fishing.enabled, true);
  assert.equal(paused.fishing.phase, 'PAUSED');
  assert.equal(paused.fishing.pauseReason, 'NO_BAIT');
  assert.equal(paused.fishing.attempt, undefined);
  assert.equal(paused.fishing.nextAttemptSeq, '1', 'no attempt id was allocated');
  assert.equal(paused.baitStock['bait.consumable'] ?? '0', '0');
  assert.deepEqual(reply.notices, ['PAUSED:NO_BAIT']);
});

test('CMD01 free fallback keeps the preferred bait and only changes the effective selection', () => {
  const cfg = commandConfig();
  let state = freshState(cfg);
  state.fishing.selection.baitId = 'bait.consumable';
  state.fishing.preferredBaitId = 'bait.consumable';
  state.fishing.policies.replenish = { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'FREE' };
  const { state: out } = expectCommand(state, cfg, { type: 'START_FISHING' });
  assert.equal(out.fishing.phase, 'CASTING');
  assert.equal(out.fishing.selection.baitId, 'bait.free');
  assert.equal(out.fishing.preferredBaitId, 'bait.consumable');
  assert.ok(out.fishing.attempt);
});

test('CMD01 auto replenishment buys within the frozen quote and debits one unit atomically', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  state.fishing.selection.baitId = 'bait.consumable';
  state.fishing.preferredBaitId = 'bait.consumable';
  state.fishing.policies.replenish = { enabled: true, batch: 4, reserveGold: '20', onInsufficient: 'STOP' };
  const { state: out, reply } = expectCommand(state, cfg, { type: 'START_FISHING' });
  assert.equal(out.fishing.phase, 'CASTING');
  assert.equal(out.fishing.selection.baitId, 'bait.consumable');
  // available = 100 - 20 = 80 -> 4 units cost 40; then the attempt debits one.
  assert.equal(out.baitStock['bait.consumable'], '3');
  assert.equal(out.gold, '60');
  assert.equal(reply.goldDelta, '-40');
  assert.equal(out.ledger.filter((entry) => entry.reason === 'BAIT_BUY').length, 1);
});

// ---------------------------------------------------------------------------
// CMD06 RESTORE_PREFERRED_BAIT
// ---------------------------------------------------------------------------

test('CMD06 restore requires stock or a legal purchase and never cancels on failure', () => {
  const cfg = commandConfig();
  let state = freshState(cfg);
  state.fishing.selection.baitId = 'bait.consumable';
  state.fishing.preferredBaitId = 'bait.consumable';
  state.fishing.policies.replenish = { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'FREE' };
  state = expectCommand(state, cfg, { type: 'START_FISHING' }).state;
  assert.equal(state.fishing.selection.baitId, 'bait.free');
  const attemptId = state.fishing.attempt!.id;

  expectCommandError(state, cfg, { type: 'RESTORE_PREFERRED_BAIT' }, 'NO_BAIT');

  state.baitStock['bait.consumable'] = '1';
  const restored = expectCommand(state, cfg, { type: 'RESTORE_PREFERRED_BAIT' });
  assert.equal(restored.state.fishing.selection.baitId, 'bait.consumable');
  assert.equal(restored.state.fishing.preferredBaitId, 'bait.consumable');
  assert.equal(restored.state.baitStock['bait.consumable'], '0');
  assert.notEqual(restored.state.fishing.attempt!.id, attemptId, 'the old attempt was cancelled and restarted');
  assert.equal(restored.state.stats.counts.cancelled, '1');

  const again = runCommand(restored.state, cfg, { type: 'RESTORE_PREFERRED_BAIT' });
  assert.equal(again.ok, false);
  if (!again.ok) assert.equal(again.error.code, 'NO_CHANGE');
});

test('CMD06 disabled fishing cannot replenish through the restore command', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  state.fishing.selection.baitId = 'bait.free';
  state.fishing.preferredBaitId = 'bait.consumable';
  state.fishing.policies.replenish = { enabled: true, batch: 2, reserveGold: '0', onInsufficient: 'STOP' };
  expectCommandError(state, cfg, { type: 'RESTORE_PREFERRED_BAIT' }, 'NO_BAIT');
});

// ---------------------------------------------------------------------------
// CMD-T01 / CMD04 / CMD05 selection changes
// ---------------------------------------------------------------------------

test('CMD-T01 an illegal change is rejected and keeps work, RNG and the active attempt', () => {
  const cfg = commandConfig();
  const state = waitingState(cfg);
  const attemptId = state.fishing.attempt!.id;
  const work = deep(state.fishing.attempt!.work);
  const rng = deep(state.rng);
  const snapshot = deep(state);

  const illegal = selectionFor(cfg);
  illegal.rodId = 'rod.plus';
  const result = runCommand(state, cfg, { type: 'CHANGE_SELECTION', selection: illegal });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'NOT_OWNED');
  assert.deepEqual(state, snapshot, 'the failed command never mutates its input');
  assert.equal(state.fishing.attempt!.id, attemptId);
  assert.deepEqual(state.fishing.attempt!.work, work);
  assert.deepEqual(state.rng, rng);

  const progressed = advanceBy(cfg, state, 400);
  assert.equal(progressed.fishing.attempt!.id, attemptId, 'the original attempt continues');
});

test('CMD-T02/CMD04/CMD05 legal change cancels, saves lastSelectionByRegion and only debits the new bait', () => {
  const cfg = commandConfig();
  const state = fightingState(cfg);
  state.baitStock['bait.consumable'] = '2';
  const oldAttempt = state.fishing.attempt!.id;
  const oldSeq = state.fishing.attempt!.seq;
  const previousSelection = deep(state.fishing.selection);

  const { state: out } = expectCommand(state, cfg, {
    type: 'CHANGE_SELECTION', selection: { ...selectionFor(cfg), baitId: 'bait.consumable' },
  });
  assert.equal(out.fishing.selection.baitId, 'bait.consumable');
  assert.equal(out.fishing.preferredBaitId, 'bait.consumable');
  assert.deepEqual(out.fishing.lastSelectionByRegion[cfg.initial.regionId], previousSelection);
  assert.notEqual(out.fishing.attempt!.id, oldAttempt);
  assert.equal(out.fishing.lastTerminalAttemptSeq, oldSeq);
  assert.equal(out.stats.counts.cancelled, '1');
  assert.equal(out.baitStock['bait.consumable'], '1', 'exactly one new bait unit was debited');
  assert.equal(fishCount(out), 0, 'the cancelled fish never enters the warehouse');
  assert.deepEqual(out.archives, {});
  assert.equal(out.totalXp, '0');
  assert.equal(out.recentSettlements.length, 0);

  const noop = runCommand(out, cfg, {
    type: 'CHANGE_SELECTION', selection: { ...out.fishing.selection },
  });
  assert.equal(noop.ok, false);
  if (!noop.ok) assert.equal(noop.error.code, 'NO_CHANGE');

  const mismatch = runCommand(out, cfg, {
    type: 'CHANGE_REGION', regionId: 'region.pond', selection: { ...out.fishing.selection, regionId: 'region.river' },
  });
  assert.equal(mismatch.ok, false);
  if (!mismatch.ok) assert.equal(mismatch.error.code, 'INVALID_ARGUMENT');
});

test('CMD05 changing a disabled configuration updates the selection without starting', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  const { state: out } = expectCommand(state, cfg, {
    type: 'CHANGE_SELECTION', selection: { ...selectionFor(cfg), baitId: 'bait.consumable' },
  });
  assert.equal(out.fishing.phase, 'IDLE');
  assert.equal(out.fishing.enabled, false);
  assert.equal(out.fishing.attempt, undefined);
  assert.equal(out.fishing.selection.baitId, 'bait.consumable');
});

// ---------------------------------------------------------------------------
// CMD07 SET_POLICIES
// ---------------------------------------------------------------------------

test('CMD07 SET_POLICIES validates fully, keeps the active attempt and protects immediately', () => {
  const cfg = commandConfig();
  const state = waitingState(cfg);
  const attemptId = state.fishing.attempt!.id;
  const rng = deep(state.rng);

  const policies = {
    retain: [{
      id: 'rule.keep', enabled: true,
      predicate: { type: 'SPECIES' as const, ids: ['species.carp'] },
    }],
    sell: [],
    overflow: 'STOP' as const,
    replenish: { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'STOP' as const },
  };
  const { state: out, reply } = expectCommand(state, cfg, { type: 'SET_POLICIES', policies });
  assert.deepEqual(out.fishing.policies, policies as never);
  assert.equal(out.fishing.attempt!.id, attemptId);
  assert.deepEqual(out.rng, rng);
  assert.ok(reply.notices.length === 0);

  installFish(out, cfg, { id: 'fish.keep', weightG: 60, catchAt: out.cursorMs });
  const sell = runCommand(out, cfg, { type: 'SELL_FISH', fishIds: ['fish.keep'], confirmProtected: false });
  assert.equal(sell.ok, false);
  if (!sell.ok) assert.equal(sell.error.code, 'FISH_PROTECTED');
  assert.ok(out.fish['fish.keep'], 'the protected fish stays held');
});

test('CMD07 rejects complex predicates, duplicate rules, invalid weight ranges and bad batches', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  const base = {
    retain: [], sell: [], overflow: 'STOP' as const,
    replenish: { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'STOP' as const },
  };
  expectCommandError(state, cfg, {
    type: 'SET_POLICIES',
    policies: { ...base, retain: [{ id: 'r1', enabled: true, predicate: { type: 'AND', children: [] } }] },
  } as never, 'UNSUPPORTED_FEATURE');
  expectCommandError(state, cfg, {
    type: 'SET_POLICIES',
    policies: {
      ...base,
      retain: [
        { id: 'r1', enabled: true, predicate: { type: 'GRADE', values: ['LARGE'] } },
        { id: 'r1', enabled: false, predicate: { type: 'GRADE', values: ['GIANT'] } },
      ],
    },
  }, 'INVALID_ARGUMENT');
  expectCommandError(state, cfg, {
    type: 'SET_POLICIES',
    policies: { ...base, sell: [{ id: 'r2', enabled: true, predicate: { type: 'WEIGHT', minG: 10, maxG: 5 } }] },
  }, 'INVALID_ARGUMENT');
  expectCommandError(state, cfg, {
    type: 'SET_POLICIES',
    policies: { ...base, replenish: { ...base.replenish, batch: 0 } },
  }, 'INVALID_ARGUMENT');
  expectCommandError(state, cfg, {
    type: 'SET_POLICIES',
    policies: { ...base, replenish: { ...base.replenish, batch: cfg.inventory.maxBatch + 1 } },
  }, 'INVALID_ARGUMENT');
  expectCommandError(state, cfg, {
    type: 'SET_POLICIES',
    policies: { ...base, sell: [{ id: 'r3', enabled: true, predicate: { type: 'SPECIES', ids: ['species.unknown'] } }] },
  }, 'NOT_FOUND');
});

test('CMD07 identical policies return NO_CHANGE', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  expectCommandError(state, cfg, { type: 'SET_POLICIES', policies: deep(state.fishing.policies) }, 'NO_CHANGE');
});

// ---------------------------------------------------------------------------
// CMD03 RESUME_FISHING
// ---------------------------------------------------------------------------

test('CMD03 resume refuses unresolved causes and restores the original attempt without a new bait debit', () => {
  const cfg = commandConfig();
  let state = freshState(cfg);
  installWarehouseFish(state, cfg, 20);
  const { state: paused } = expectCommand(state, cfg, { type: 'START_FISHING' });
  assert.equal(paused.fishing.phase, 'PAUSED');
  assert.equal(paused.fishing.pauseReason, 'WAREHOUSE_FULL');
  expectCommandError(paused, cfg, { type: 'RESUME_FISHING' }, 'WAREHOUSE_FULL');

  const freed = expectCommand(paused, cfg, {
    type: 'SELL_FISH', fishIds: ['fix.wh.0'], confirmProtected: false,
  }).state;
  const resumed = expectCommand(freed, cfg, { type: 'RESUME_FISHING' });
  assert.equal(resumed.state.fishing.phase, 'CASTING');
  assert.equal(resumed.state.fishing.pauseReason, undefined);
});

test('CMD03 resume keeps the original attempt identity, work and RNG when paused mid-fight', () => {
  const cfg = commandConfig();
  const fighting = fightingState(cfg);
  const attemptId = fighting.fishing.attempt!.id;
  const work = deep(fighting.fishing.attempt!.work);
  const rng = deep(fighting.rng);
  const paused = pauseFishing(fighting, 'OFFLINE_LIMIT');
  const { state: resumed } = expectCommand(paused, cfg, { type: 'RESUME_FISHING' });
  assert.equal(resumed.fishing.phase, 'FIGHTING');
  assert.equal(resumed.fishing.attempt!.id, attemptId);
  assert.deepEqual(resumed.fishing.attempt!.work, work);
  assert.deepEqual(resumed.rng, rng);
  assert.equal(resumed.baitStock['bait.consumable'] ?? '0', '0', 'no second bait debit');
});

test('CMD03 OFFLINE_LIMIT resumes online, storage and clock causes stay blocked', () => {
  const cfg = commandConfig();
  const fighting = fightingState(cfg);
  const paused = pauseFishing(fighting, 'OFFLINE_LIMIT');
  const { state: resumed } = expectCommand(paused, cfg, { type: 'RESUME_FISHING' });
  assert.equal(resumed.fishing.phase, 'FIGHTING');
  assert.equal(resumed.fishing.attempt!.id, fighting.fishing.attempt!.id);
  assert.equal(resumed.baitStock['bait.consumable'] ?? '0', '0');

  expectCommandError(pauseFishing(fighting, 'STORAGE_ERROR'), cfg, { type: 'RESUME_FISHING' }, 'LOCKED');
  expectCommandError(pauseFishing(fighting, 'CLOCK_ERROR'), cfg, { type: 'RESUME_FISHING' }, 'CLOCK_ERROR');
});

test('CMD03 pending fish blocks resume until the pending catch is resolved, then prepares again', () => {
  const cfg = commandConfig();
  let state = startAt(cfg);
  installWarehouseFish(state, cfg, 19);
  state = advanceTo(cfg, state, cfg.world.anchorRealMs + 1500);
  assert.equal(state.fishing.phase, 'FIGHTING');
  installFish(state, cfg, { id: 'fix.fill', weightG: 60, catchAt: cfg.world.anchorRealMs });
  state = advanceTo(cfg, state, cfg.world.anchorRealMs + 2150);
  assert.equal(state.fishing.phase, 'PAUSED');
  assert.equal(state.fishing.pauseReason, 'PENDING_FISH');
  assert.equal(state.fishing.prepare?.outcome, 'SUCCESS');
  const successes = state.stats.counts.successes;
  const archiveCount = Object.keys(state.archives).length;

  expectCommandError(state, cfg, { type: 'RESUME_FISHING' }, 'PENDING_FISH');
  const pendingId = Object.values(state.fish).find((fish) => fish.owner.kind === 'PENDING')!.id;
  const sold = expectCommand(state, cfg, { type: 'SELL_FISH', fishIds: [pendingId], confirmProtected: false });
  assert.equal(sold.state.fishing.phase, 'PAUSED', 'the pause stays until a legal resume');
  const resumed = expectCommand(sold.state, cfg, { type: 'RESUME_FISHING' });
  assert.equal(resumed.state.fishing.phase, 'PREPARING');
  const after = advanceBy(cfg, resumed.state, 300);
  assert.equal(after.stats.counts.successes, successes, 'no second capture reward');
  assert.equal(Object.keys(after.archives).length, archiveCount);
  assert.equal(after.recentSettlements.length, 1);
});

test('CMD03 resume with no work runs the normal start flow', () => {
  const cfg = commandConfig();
  const state = pauseFishing(freshState(cfg), 'OFFLINE_LIMIT');
  state.fishing.enabled = true;
  const { state: out } = expectCommand(state, cfg, { type: 'RESUME_FISHING' });
  assert.equal(out.fishing.phase, 'CASTING');
});

// ---------------------------------------------------------------------------
// Immutability and hidden-reference validation
// ---------------------------------------------------------------------------

test('commands reject hidden or unknown content references without mutating the input', () => {
  const cfg = commandConfig();
  const state = freshState(cfg);
  const snapshot = deep(state);
  const unknown = selectionFor(cfg);
  unknown.positionId = 'position.unknown';
  const result = runCommand(state, cfg, { type: 'CHANGE_SELECTION', selection: unknown });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'NOT_FOUND');
  assert.deepEqual(state, snapshot);
});
