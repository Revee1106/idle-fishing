import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { EngineApi, GameState } from '@idle-fishing/contracts';
import { createFishingEngine, initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { initializeEnvironment } from '../../../packages/game-core/src/environment/index.ts';
import { coreModels } from '../../../packages/game-core/src/models/index.ts';
import { randomApi, STREAM_WAIT } from '../../../packages/game-core/src/random/index.ts';
import { actionRateMicro, completionTimeMs } from '../../../packages/game-core/src/time/index.ts';
import { combatConfig, emptyRng, release, seed } from '../be-004/fixtures.ts';
import { offlineSession, settlementAdapter, unwrap, versionsFor } from './fixtures.ts';

function scenario(alter?: (raw: ReturnType<typeof combatConfig>) => void) {
  const raw = combatConfig();
  raw.capture.strengthMaxRisk = 0;
  raw.species['species.carp'].combat.baseHookRisk = 0;
  raw.species['species.carp'].combat.baseErrorRisk = 0;
  alter?.(raw);
  const cfg = release(raw);
  const at = cfg.world.anchorRealMs;
  const init = { at, rootSeed: seed, playerId: 'test.player', saveEpoch: 'test.epoch' };
  const state = initializeState(cfg, init);
  state.fishing.enabled = true;
  return { cfg, state, at, init };
}

function advanceFor(state: GameState, cfg: ReturnType<typeof release>, settle: EngineApi['settleAttempt']) {
  const engine = createFishingEngine(settle);
  const versions = versionsFor(cfg);
  const started = unwrap(engine.tryStart(state, versions, true));
  return { engine, started, context: { mode: 'ONLINE', versions, maxNodes: 1000, allowStartAtTarget: false } as const };
}

test('settlement rejection returns its exact error without leaking interval, RNG or candidate mutations', () => {
  const { cfg, state, at } = scenario();
  const rejected = { ok: false, error: { code: 'SAVE_IO', field: 'commit', detail: 'fixture rejection', retryable: true } } as const;
  let calls = 0;
  const settle: EngineApi['settleAttempt'] = (candidate, id) => {
    calls++;
    assert.equal(candidate.fishing.phase, 'SETTLING');
    assert.equal(candidate.fishing.attempt?.id, id);
    assert.equal(candidate.fishing.attempt?.outcome, 'SUCCESS');
    candidate.fishing.selection.baitId = 'fixture.bogus';
    candidate.rng.streams.wait[0] ^= 1;
    candidate.stats.counts.goldIn = '99999';
    return rejected;
  };
  const { engine, started, context } = advanceFor(state, cfg, settle);
  const before = structuredClone(started);
  assert.deepEqual(engine.advanceUntil(started, at + 40_000, context), rejected);
  assert.deepEqual(started, before);
  assert.equal(calls, 1);
});

test('a settlement result with inconsistent clock, locked cast or preparation is rejected atomically', () => {
  const { cfg, state, at } = scenario();
  const adapter = settlementAdapter(coreModels.prepareWork);
  for (const corrupt of [
    (candidate: GameState) => { candidate.cursorMs++; },
    (candidate: GameState) => { if (candidate.fishing.prepare) candidate.fishing.prepare.work.required = '0'; },
    (candidate: GameState) => { if (candidate.fishing.prepare) candidate.fishing.prepare.cast.stats.luck = '888'; },
  ]) {
    const { engine, started, context } = advanceFor(state, cfg, (input, id, versions) => {
      const result = adapter.settle(input, id, versions);
      if (result.ok) corrupt(result.data.state);
      return result;
    });
    const before = structuredClone(started);
    const result = engine.advanceUntil(started, at + 40_000, context);
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'INVARIANT_VIOLATION');
    assert.deepEqual(started, before);
  }
});

test('a mustCommit PENDING handoff forwards bait overflow and preserves prepare until the pause clears', (t) => {
  const { cfg, state, at } = scenario();
  const adapter = settlementAdapter(coreModels.prepareWork, { mustCommit: true });
  const baitOverflow = [{ code: 'BAIT_REWARD_OVERFLOW', baitId: 'bait.consumable', granted: '0', overflow: '1' }] as const;
  const { engine, started, context } = advanceFor(state, cfg, (input, id, versions) => {
    const result = adapter.settle(input, id, versions);
    if (!result.ok) return result;
    const terminal = input.fishing.attempt;
    assert.ok(terminal?.fish);
    const { fish } = terminal;
    const candidate = result.data.state;
    candidate.fish[fish.id] = {
      id: fish.id, archiveId: 'fixture.archive', rarityAtCatch: 'COMMON', speciesId: fish.speciesId, weightG: fish.weightG,
      grade: fish.grade, colorId: fish.colorId, catchAt: candidate.cursorMs, owner: { kind: 'PENDING' }, manualLocked: false,
      flags: { firstSpecies: false, firstRegion: false, firstColor: false, newRecord: false },
    };
    candidate.fishing.phase = 'PAUSED';
    candidate.fishing.pausedFrom = 'PREPARING';
    candidate.fishing.pauseReason = 'PENDING_FISH';
    return { ok: true, data: { ...result.data, baitOverflow } };
  });
  const result = unwrap(engine.advanceUntil(started, at + 40_000, context));
  assert.equal(result.reachedTarget, false);
  assert.equal(result.mustCommit, true);
  assert.equal(result.state.fishing.phase, 'PAUSED');
  assert.equal(result.state.fishing.pausedFrom, 'PREPARING');
  assert.equal(result.state.fishing.attempt, undefined);
  assert.equal(result.state.fishing.prepare?.work.done, '0');
  assert.deepEqual(result.baitOverflow, baitOverflow);
  const later = unwrap(engine.advanceUntil(result.state, at + 40_000, context));
  assert.deepEqual(later.state.fishing.prepare, result.state.fishing.prepare);
  assert.equal(adapter.terminal.length, 1);
  t.diagnostic(JSON.stringify({ terminal: adapter.terminal[0], prepare: later.state.fishing.prepare, mustCommit: result.mustCommit, baitOverflow }));
});

test('WORLD_ONLY drains simultaneous speed expiry and UTC+8 rollover even at maxNodes=1', () => {
  const { cfg, init } = scenario();
  const dayMs = 86_400_000;
  const offsetMs = 28_800_000;
  const midnight = (Math.floor((init.at + offsetMs) / dayMs) + 1) * dayMs - offsetMs;
  const state = initializeState(cfg, { ...init, at: midnight - 100 });
  const previous = state.ads.quotaDay;
  const stale = (BigInt(previous) - 1n).toString();
  const version = cfg.version.configVersion;
  state.ads = { ...state.ads, speedUntil: midnight, speedMultiplier: 2, nextSeq: '2',
    usedByDay: { [stale]: { bait: 1 }, [previous]: { bait: 1 } },
    request: { id: 'test.epoch:ad:1', seq: '1', expiresAt: midnight - 1, createdAt: midnight - 100,
      target: { kind: 'BAIT', baitId: 'bait.consumable' }, status: 'SHOWING',
      quotaDay: previous, quotaGroup: 'bait', configVersion: version, reward: '2' } };
  state.fishing.enabled = true;
  const adapter = settlementAdapter(coreModels.prepareWork);
  const engine = createFishingEngine(adapter.settle);
  const initial = unwrap(engine.tryStart(state, versionsFor(cfg), true));
  const before = structuredClone(initial);
  const args = { versions: versionsFor(cfg), mode: 'WORLD_ONLY', allowStartAtTarget: true, maxNodes: 1 } as const;
  const lastValid = unwrap(engine.advanceUntil(initial, midnight - 1, args));
  assert.equal(lastValid.state.ads.request?.status, 'SHOWING');
  assert.equal(lastValid.mustCommit, false);
  const result = unwrap(engine.advanceUntil(initial, midnight + 1, args));
  assert.equal(result.state.cursorMs, midnight);
  // BE-010-R2: the core no longer owns the formal advertising timeout, so the
  // same-time group only drains SPEED expiry and the UTC+8 rollover.
  assert.equal(result.processedNodes, 2);
  assert.equal(result.mustCommit, false);
  assert.equal(result.reachedTarget, false);
  assert.equal(result.state.ads.speedMultiplier, 1);
  assert.equal(result.state.ads.request?.status, 'SHOWING');
  assert.equal(result.state.ads.request?.failureCode, undefined);
  assert.equal(result.state.ads.lastTerminalSeq, '0');
  assert.deepEqual(result.state.ads.usedByDay, { [previous]: { bait: 1 } });
  assert.deepEqual(result.state.fishing, before.fishing);
  assert.deepEqual(result.state.rng, before.rng);
  assert.deepEqual(initial, before);
});

test('offline target lock cannot be exceeded by active fishing, while the same session can advance the world', () => {
  const { cfg, state, at } = scenario();
  const adapter = settlementAdapter(coreModels.prepareWork);
  const engine = createFishingEngine(adapter.settle);
  const versions = versionsFor(cfg);
  const deadline = at + 1000;
  const target = at + 200;
  const started = unwrap(engine.tryStart(state, versions, true));
  started.offline = { ...offlineSession(at, deadline), target };
  const args = { mode: 'OFFLINE', deadline, versions, allowStartAtTarget: false, maxNodes: 100 } as const;
  const denied = engine.advanceUntil(started, target + 1, args);
  assert.equal(denied.ok, false);
  assert.equal(denied.error.code, 'INVALID_ARGUMENT');
  const accepted = unwrap(engine.advanceUntil(started, target, args));
  assert.equal(accepted.state.offline?.settledUntil, target);
  assert.equal(accepted.state.offline?.acc.fishingMs, 200);
  const world = unwrap(engine.advanceUntil(accepted.state, deadline + 200, { ...args, mode: 'WORLD_ONLY' }));
  assert.equal(world.state.cursorMs, deadline + 200);
  assert.equal(world.state.offline?.acc.lostMs, 200);
  assert.deepEqual(world.state.fishing, accepted.state.fishing);
});

test('an unrepresentable completion timestamp still advances other legitimate boundaries', () => {
  const { state, cfg, at } = scenario();
  const adapter = settlementAdapter(coreModels.prepareWork);
  const { engine, started, context } = advanceFor(state, cfg, adapter.settle);
  const attempt = started.fishing.attempt;
  assert.ok(attempt);
  attempt.work.required = '9'.repeat(45);
  assert.equal(completionTimeMs('0', attempt.work.required, at, actionRateMicro(1)), null);
  const result = unwrap(engine.advanceUntil(started, at + 1, context));
  assert.equal(result.reachedTarget, true);
  assert.equal(result.state.fishing.attempt?.work.done, '1000000');
  assert.equal(result.state.fishing.phase, 'CASTING');
  assert.equal(adapter.terminal.length, 0);
});

test('old cast work, wait demand and RNG use the locked config while latest and older worlds both advance', () => {
  const { cfg: old, state, at } = scenario();
  const { cfg: current } = scenario((raw) => {
    raw.version.configVersion = 'cfg.be006.next';
    raw.timing.triangle = { a: 1, mode: 1, b: 1 };
  });
  const adapter = settlementAdapter(coreModels.prepareWork);
  const engine = createFishingEngine(adapter.settle);
  const started = unwrap(engine.tryStart(state, versionsFor(old), true));
  const cast = started.fishing.attempt;
  assert.ok(cast);
  const both = initializeEnvironment([old, current], emptyRng, seed, at);
  const mixed = { ...started, ...both, version: current.version };
  const expectedDraw = randomApi.next(mixed.rng, seed, STREAM_WAIT);
  const expectedDemand = coreModels.waitDemand(expectedDraw.u, old);
  assert.notEqual(expectedDemand, coreModels.waitDemand(expectedDraw.u, current));
  const end = completionTimeMs('0', cast.work.required, at, actionRateMicro(1));
  assert.ok(end !== null);
  const args = { mode: 'ONLINE', allowStartAtTarget: false, maxNodes: 100, versions: versionsFor(current, old) } as const;
  const result = unwrap(engine.advanceUntil(mixed, end, args));
  assert.equal(result.state.fishing.phase, 'WAITING');
  assert.equal(result.state.fishing.attempt?.cast.version.configVersion, old.version.configVersion);
  assert.equal(result.state.fishing.attempt?.work.required, expectedDemand);
  assert.deepEqual(Object.values(result.state.environment).map(({ configVersion }) => configVersion).sort(),
    [current.version.configVersion, old.version.configVersion].sort());
  const invalid = engine.advanceUntil(mixed, end, { ...args, versions: versionsFor(current) });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.error.code, 'VERSION_UNSUPPORTED');
});
