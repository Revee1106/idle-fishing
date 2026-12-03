import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AdvanceContext, ConfigSnapshot, GameConfig, GameState } from '@idle-fishing/contracts';
import {
  cancelAttempt, createFishingEngine, initializeState, pauseFishing, resumeFishing,
} from '../../../packages/game-core/src/engine/index.ts';
import { coreModels } from '../../../packages/game-core/src/models/index.ts';
import { BUSINESS_STREAMS, randomApi } from '../../../packages/game-core/src/random/index.ts';
import { configFixture, release } from '../be-003/fixtures.ts';
import { noFlags } from '../be-005/fixtures.ts';
import { offlineSession, settlementAdapter, unwrap, versionsFor } from './fixtures.ts';

const baitId = 'bait.consumable';

function timingConfig(alter?: (raw: GameConfig) => void) {
  const raw = configFixture();
  raw.weather['weather.pond'].durationGameMs.clear = { min: 720_000, max: 720_000 };
  raw.timing.cast = { ...raw.timing.cast, minWorkMs: 100, maxWorkMs: 100 };
  raw.timing.fight = { ...raw.timing.fight, minWorkMs: 1000, maxWorkMs: 1000 };
  raw.timing.prepare = { ...raw.timing.prepare, minWorkMs: 200, maxWorkMs: 200 };
  raw.timing.triangle = { a: 1, mode: 1, b: 1 };
  raw.attributes.initial.strength = '0';
  raw.capture.strengthMaxRisk = 0;
  raw.species['species.carp'].combat.baseHookRisk = 0;
  raw.species['species.carp'].combat.baseErrorRisk = 0;
  alter?.(raw);
  return release(raw);
}

function rig(cfg = timingConfig(), mustCommit = false) {
  const adapter = settlementAdapter(coreModels.prepareWork, { mustCommit });
  const engine = createFishingEngine(adapter.settle);
  const versions = versionsFor(cfg);
  const zero = cfg.world.anchorRealMs;
  const initial = initializeState(cfg, { playerId: 'test.player', saveEpoch: 'test.epoch', rootSeed: 89, at: zero });
  initial.fishing.enabled = true;
  initial.fishing.selection.baitId = initial.fishing.preferredBaitId = baitId;
  initial.baitStock[baitId] = '3';
  const start = (state = initial) => unwrap(engine.tryStart(state, versions, true));
  const advance = (state: GameState, ms: number, options: Partial<AdvanceContext> = {}) => unwrap(engine.advanceUntil(
    state, zero + ms, { mode: 'ONLINE', versions, maxNodes: 1000, allowStartAtTarget: true, ...options },
  ));
  return { cfg, zero, initial, engine, versions, start, advance, terminal: adapter.terminal };
}

function attemptOf(state: GameState, phase: 'CASTING' | 'WAITING' | 'FIGHTING') {
  assert.equal(state.fishing.phase, phase);
  assert.ok(state.fishing.attempt);
  assert.equal(state.fishing.attempt.phase, phase);
  assert.equal(state.fishing.prepare, undefined);
  return state.fishing.attempt;
}

function personalRng(state: GameState) {
  return Object.fromEntries(BUSINESS_STREAMS.map((stream) => [stream, state.rng.streams[stream]]));
}

function completeAt(fightState: GameState): number {
  const attempt = attemptOf(fightState, 'FIGHTING');
  assert.ok(attempt.fight);
  return fightState.cursorMs + Math.ceil(Number(attempt.fight.totalWork) / 1_000_000);
}

test('FSM-T01 test settlement adapter receives a single normal terminal attempt before preparation and the next debit', () => {
  const { zero, initial, start, advance, terminal } = rig();
  const cast = start();
  assert.equal(attemptOf(cast, 'CASTING').seq, '1');
  assert.equal(cast.baitStock[baitId], '2');
  assert.equal(initial.baitStock[baitId], '3');
  assert.deepEqual(personalRng(cast), personalRng(initial));

  const waiting = advance(cast, 100).state;
  const waitingAttempt = attemptOf(waiting, 'WAITING');
  assert.deepEqual(waitingAttempt.work, { done: '0', required: '1000000000', activeMs: 0, emptyMs: 0 });
  let expectedRng = randomApi.next(cast.rng, cast.rootSeed, 'wait').state;
  assert.deepEqual(personalRng(waiting), personalRng({ ...cast, rng: expectedRng }));
  const fighting = advance(waiting, 1100).state;
  const locked = attemptOf(fighting, 'FIGHTING');
  assert.equal(locked.id, waitingAttempt.id);
  assert.ok(locked.fish && locked.fight);
  assert.equal(locked.fish.id, 'test.epoch:fish:1');
  assert.equal(fighting.baitStock[baitId], '2');
  assert.equal(fighting.nextObjectSeq, '1');
  for (const [stream, count] of [['species', 1], ['individual', 3], ['capture', 5]] as const) {
    for (let i = 0; i < count; i++) expectedRng = randomApi.next(expectedRng, cast.rootSeed, stream).state;
  }
  assert.deepEqual(personalRng(fighting), personalRng({ ...cast, rng: expectedRng }));
  assert.equal(terminal.length, 0);

  const end = completeAt(fighting) - zero;
  const preparing = advance(fighting, end).state;
  assert.equal(preparing.fishing.phase, 'PREPARING');
  assert.equal(preparing.fishing.attempt, undefined);
  assert.equal(preparing.fishing.lastTerminalAttemptSeq, '1');
  assert.deepEqual(preparing.fishing.prepare?.cast, locked.cast);
  assert.equal(preparing.fishing.prepare?.work.done, '0');
  assert.equal(preparing.fishing.prepare?.work.required, '200000000');
  assert.equal(terminal.length, 1);
  assert.equal(terminal[0].attempt.outcome, 'SUCCESS');
  assert.deepEqual(terminal[0].attempt.fish, locked.fish);
  assert.equal(terminal[0].attempt.fight?.cursor, locked.fight.nodes.length);
  assert.equal(preparing.baitStock[baitId], '2');
  assert.equal(advance(preparing, end + 199).state.fishing.phase, 'PREPARING');
  const next = advance(preparing, end + 200).state;
  assert.equal(attemptOf(next, 'CASTING').seq, '2');
  assert.equal(next.baitStock[baitId], '1');
  assert.equal(next.stats.counts.baitUsed, '2');
  assert.equal(terminal.length, 1);
});

test('FSM-T02 WAITING pause, JSON round trip and resume preserve progress and exact wait RNG', () => {
  const cfg = timingConfig((raw) => { raw.timing.triangle = { a: 0.3, mode: 0.8, b: 1.9 }; });
  const { initial, start, advance, terminal, versions } = rig(cfg);
  const waiting = advance(start(), 400).state;
  const locked = attemptOf(waiting, 'WAITING');
  assert.equal(locked.work.done, '300000000');
  assert.equal(locked.work.required, coreModels.waitDemand(randomApi.next(initial.rng, initial.rootSeed, 'wait').u, cfg));
  const paused = pauseFishing(waiting, 'CLOCK_ERROR');
  assert.equal(paused.fishing.phase, 'PAUSED');
  assert.equal(paused.fishing.pausedFrom, 'WAITING');
  const roundTrip: GameState = JSON.parse(JSON.stringify(paused));
  assert.deepEqual(roundTrip.fishing.attempt, locked);
  assert.deepEqual(resumeFishing(roundTrip, false, versions), roundTrip);

  const elapsedWhilePaused = advance(roundTrip, 490).state;
  assert.deepEqual(elapsedWhilePaused.fishing.attempt, locked);
  assert.deepEqual(personalRng(elapsedWhilePaused), personalRng(waiting));
  const restored = resumeFishing(elapsedWhilePaused, true, versions);
  assert.deepEqual(attemptOf(restored, 'WAITING'), locked);
  const progress = advance(restored, 500).state;
  assert.equal(attemptOf(progress, 'WAITING').work.done, '310000000');
  assert.deepEqual(personalRng(progress), personalRng(waiting));
  assert.equal(progress.baitStock[baitId], '2');
  const biteAt = 100 + Math.ceil(Number(locked.work.required) / 1_000_000);
  const uninterrupted = advance(waiting, biteAt).state;
  const resumedBite = advance(progress, biteAt + 90).state;
  assert.deepEqual(attemptOf(resumedBite, 'FIGHTING').fight, attemptOf(uninterrupted, 'FIGHTING').fight);
  assert.deepEqual(personalRng(resumedBite), personalRng(uninterrupted));
  assert.equal(terminal.length, 0);
});

test('FSM-T03 offline deadline and WORLD_ONLY preserve locked fish and fight cursor for online resume', () => {
  const { zero, start, advance, terminal, versions } = rig();
  const fighting = advance(start(), 1100).state;
  const locked = attemptOf(fighting, 'FIGHTING');
  assert.ok(locked.fish && locked.fight);
  const deadline = zero + 1750;
  fighting.offline = offlineSession(fighting.cursorMs, deadline);
  const before = advance(fighting, 1749, { mode: 'OFFLINE', deadline }).state;
  assert.equal(attemptOf(before, 'FIGHTING').fight?.cursor, 1);
  assert.equal(terminal.length, 0);
  const frozen = advance(before, 1750, { mode: 'OFFLINE', deadline }).state;
  assert.equal(frozen.fishing.phase, 'PAUSED');
  assert.equal(frozen.fishing.pausedFrom, 'FIGHTING');
  assert.equal(frozen.fishing.pauseReason, 'OFFLINE_LIMIT');
  assert.equal(frozen.fishing.attempt?.work.done, '650000000');
  assert.deepEqual(frozen.fishing.attempt?.fish, locked.fish);
  assert.deepEqual(frozen.fishing.attempt?.fight, { ...locked.fight, cursor: 1 });
  assert.equal(frozen.offline?.acc.fishingMs, 650);
  assert.equal(terminal.length, 0);

  const world = advance(frozen, 61_950, { mode: 'WORLD_ONLY' }).state;
  assert.equal(world.offline?.acc.lostMs, 60_200);
  assert.deepEqual(world.fishing, frozen.fishing);
  assert.deepEqual(personalRng(world), personalRng(frozen));
  assert.notDeepEqual(world.environment, frozen.environment);
  assert.equal(terminal.length, 0);

  delete world.offline; // Simulated online handoff. Persistence is a later phase.
  const resumed = resumeFishing(world, true, versions);
  assert.deepEqual(attemptOf(resumed, 'FIGHTING'), frozen.fishing.attempt);
  const nextNode = advance(resumed, 62_100).state;
  assert.equal(attemptOf(nextNode, 'FIGHTING').fight?.cursor, 2);
  const finished = advance(nextNode, 62_300).state;
  assert.equal(finished.fishing.phase, 'PREPARING');
  assert.equal(terminal.length, 1);
  assert.equal(terminal[0].attempt.outcome, 'SUCCESS');
  assert.deepEqual(terminal[0].attempt.fish, locked.fish);
  assert.equal(terminal[0].attempt.activeElapsedMs, 2100);
  assert.equal(finished.baitStock[baitId], '2');
});

test('FSM-T04 budget-one event group expires ad and switches environment before locking the bite', () => {
  const cfg = timingConfig((raw) => {
    raw.weather['weather.pond'].transitions = { clear: { rain: 1 }, rain: { rain: 1 } };
    raw.weather['weather.pond'].durationGameMs = { clear: { min: 7200, max: 7200 }, rain: { min: 720_000, max: 720_000 } };
    const old = raw.populations['population.pond.carp'];
    old.eligibility = { type: 'WEATHER', id: 'clear' };
    raw.populations['population.pond.tench'] = {
      ...old, id: 'population.pond.tench', speciesId: 'species.tench', eligibility: { type: 'WEATHER', id: 'rain' },
    };
    raw.species['species.tench'] = { ...raw.species['species.carp'], id: 'species.tench' };
    raw.environment['env.pond'].byWeather.rain = { ...raw.environment['env.pond'].byWeather.clear, activity: 0.8 };
  });
  const { zero, initial, start, advance } = rig(cfg);
  initial.ads.speedUntil = zero + 600;
  initial.ads.speedMultiplier = 2;
  const before = advance(start(), 599).state;
  assert.equal(attemptOf(before, 'WAITING').work.done, '998000000');
  const result = advance(before, 610, { maxNodes: 1 });
  assert.equal(result.reachedTarget, false);
  assert.equal(result.state.cursorMs, zero + 600);
  assert.ok(result.processedNodes > 1);
  const locked = attemptOf(result.state, 'FIGHTING');
  assert.equal(result.state.ads.speedMultiplier, 1);
  assert.equal(result.state.ads.speedUntil, 0);
  assert.equal(locked.fish?.speciesId, 'species.tench');
  assert.equal(locked.fish.environment.weatherId, 'rain');
  assert.equal(locked.fish.biteAt, zero + 600);
  assert.equal(locked.work.done, '0');
  const next = advance(result.state, 601).state;
  assert.equal(attemptOf(next, 'FIGHTING').work.done, '1000000');
  assert.deepEqual(next.fishing.attempt?.fight, locked.fight);
});

test('FSM-T05 success on the deadline settles once and freezes preparation before buying or debiting bait', () => {
  const { zero, initial, start, advance, terminal } = rig();
  initial.baitStock[baitId] = '1';
  initial.fishing.policies.replenish = { enabled: true, batch: 10, reserveGold: '20', onInsufficient: 'STOP' };
  const fighting = advance(start(), 1100).state;
  const deadline = completeAt(fighting);
  fighting.offline = offlineSession(fighting.cursorMs, deadline);
  const finished = advance(fighting, deadline - zero + 100, { mode: 'OFFLINE', deadline }).state;
  assert.equal(terminal.length, 1);
  assert.equal(terminal[0].at, deadline);
  assert.equal(terminal[0].attempt.outcome, 'SUCCESS');
  assert.equal(finished.fishing.phase, 'PAUSED');
  assert.equal(finished.fishing.pausedFrom, 'PREPARING');
  assert.equal(finished.fishing.pauseReason, 'OFFLINE_LIMIT');
  assert.equal(finished.fishing.attempt, undefined);
  assert.equal(finished.fishing.prepare?.work.done, '0');
  assert.equal(finished.fishing.lastTerminalAttemptSeq, '1');
  assert.equal(finished.fishing.nextAttemptSeq, '2');
  assert.equal(finished.stats.counts.baitUsed, '1');
  assert.equal(finished.baitStock[baitId] ?? '0', '0');
  assert.equal(finished.gold, '100');
  assert.deepEqual(finished.ledger, []);
  assert.deepEqual(finished.offline?.acc.baitBought, {});
  assert.equal(finished.offline?.acc.lostMs, 100);
});

test('FSM-T06 six equal-work nodes respect type order and the first failure wins over COMPLETE', () => {
  const cfg = timingConfig((raw) => {
    raw.capture.sustainProgress = raw.capture.burstProgress = 1;
    raw.capture.strengthNodeRange = raw.capture.hookNodeRange = [1, 1];
    raw.capture.strengthMaxRisk = 1;
    raw.capture.hookSkill.maxEffect = raw.capture.errorSkill.maxEffect = 0;
    raw.species['species.carp'].combat.baseHookRisk = raw.species['species.carp'].combat.baseErrorRisk = 1;
  });
  const { zero, start, advance, terminal } = rig(cfg);
  const fighting = advance(start(), 1100).state;
  const plan = attemptOf(fighting, 'FIGHTING').fight;
  assert.deepEqual(plan?.nodes.map(({ kind }) => kind), ['SUSTAIN', 'BURST', 'OPERATION', 'STRENGTH', 'HOOK', 'COMPLETE']);
  assert.equal(new Set(plan?.nodes.map(({ work }) => work)).size, 1);
  const finished = advance(fighting, completeAt(fighting) - zero).state;
  assert.equal(finished.fishing.phase, 'PREPARING');
  assert.equal(terminal.length, 1);
  const failure = terminal[0].attempt;
  assert.equal(failure.outcome, 'FAILURE');
  assert.equal(failure.failure, 'STRENGTH');
  assert.equal(failure.work.done, failure.work.required);
  assert.equal(failure.fight?.cursor, 4);
  assert.deepEqual(finished.fish, {});
  assert.deepEqual(finished.archives, {});
  assert.equal(coreModels.xpSettlement(failure, noFlags, undefined, [], cfg).total, '0');
});

test('FSM-T07 empty 300ms, valid 100ms, empty 200ms retains work and settles EMPTY at the cumulative timeout', () => {
  const cfg = timingConfig((raw) => {
    raw.timing.emptyTimeoutMs = 500;
    raw.weather['weather.pond'].transitions = { clear: { rain: 1 }, rain: { storm: 1 }, storm: { storm: 1 } };
    raw.weather['weather.pond'].durationGameMs = {
      clear: { min: 4800, max: 4800 }, rain: { min: 1200, max: 1200 }, storm: { min: 720_000, max: 720_000 },
    };
    const weather = raw.environment['env.pond'].byWeather;
    weather.rain = { ...weather.clear };
    weather.clear.prohibited = true;
    weather.storm = { ...weather.clear };
  });
  const { zero, start, advance, terminal } = rig(cfg);
  const wet = advance(start(), 400).state;
  const first = attemptOf(wet, 'WAITING');
  assert.equal(first.work.emptyMs, 300);
  assert.equal(first.work.done, '0');
  const recovered = advance(wet, 500).state;
  const middle = attemptOf(recovered, 'WAITING');
  assert.equal(middle.work.emptyMs, 300);
  assert.equal(middle.work.done, '100000000');
  const justBefore = advance(recovered, 699).state;
  assert.equal(attemptOf(justBefore, 'WAITING').work.emptyMs, 499);
  assert.equal(attemptOf(justBefore, 'WAITING').work.done, middle.work.done);
  assert.equal(terminal.length, 0);

  const emptied = advance(justBefore, 700).state;
  assert.equal(emptied.fishing.phase, 'PREPARING');
  assert.equal(terminal.length, 1);
  assert.equal(terminal[0].at, zero + 700);
  const empty = terminal[0].attempt;
  assert.equal(empty.outcome, 'EMPTY');
  assert.equal(empty.work.emptyMs, 500);
  assert.equal(empty.work.done, '100000000');
  assert.equal(empty.fish, undefined);
  assert.equal(empty.fight, undefined);
  assert.deepEqual(personalRng(emptied), personalRng(wet));
  assert.equal(coreModels.xpSettlement(empty, noFlags, undefined, [], cfg).total, '0');
});

test('FSM-T08 replacement recovery resumes its existing event and cancels without rewards or a bait refund', () => {
  const cfg = timingConfig((raw) => {
    raw.probability.replacementCap = 1;
    raw.events['event.recovery'] = {
      id: 'event.recovery', category: 'REPLACEMENT', trigger: 'BEFORE_DRAW', eligibility: { type: 'ALL', children: [] },
      chance: 1, claimKey: 'fixture.claim', recoveryMs: 1000, rewardId: 'reward.fixture',
    };
    raw.rewards['reward.fixture'] = { id: 'reward.fixture', items: [{ type: 'GOLD', amount: '1' }] };
  });
  const { initial, start, advance, terminal, versions } = rig(cfg);
  const recovering = advance(start(), 1400).state;
  const locked = attemptOf(recovering, 'FIGHTING');
  assert.equal(locked.replacementEventId, 'event.recovery');
  assert.equal(locked.work.done, '300000000');
  assert.equal(locked.fish, undefined);
  assert.equal(locked.fight, undefined);
  assert.equal(recovering.rng.streams.species, undefined);
  assert.deepEqual(recovering.rng.streams['personal-event'], randomApi.next(initial.rng, initial.rootSeed, 'personal-event').state.streams['personal-event']);
  const paused = pauseFishing(recovering, 'CLOCK_ERROR');
  const rested = advance(paused, 1600).state;
  const resumed = resumeFishing(rested, true, versions);
  assert.deepEqual(attemptOf(resumed, 'FIGHTING'), locked);
  const progressed = advance(resumed, 1700).state;
  assert.equal(attemptOf(progressed, 'FIGHTING').work.done, '400000000');
  assert.deepEqual(personalRng(progressed), personalRng(recovering));
  const cancelled = cancelAttempt(progressed);
  assert.equal(cancelled.fishing.phase, 'IDLE');
  assert.equal(cancelled.fishing.attempt, undefined);
  assert.equal(cancelled.fishing.prepare, undefined);
  assert.equal(cancelled.fishing.lastTerminalAttemptSeq, '1');
  assert.equal(cancelled.stats.counts.cancelled, '1');
  assert.equal(cancelled.baitStock[baitId], '2');
  assert.equal(cancelled.gold, initial.gold);
  assert.deepEqual(cancelled.claims, []);
  assert.deepEqual(cancelled.pity, {});
  assert.deepEqual(cancelled.fish, {});
  assert.deepEqual(personalRng(cancelled), personalRng(progressed));
  assert.equal(terminal.length, 0);
});

test('FSM-T09 command-reserved target settles a due catch and withholds the next cast on a reserved target', () => {
  const { zero, start, advance, terminal } = rig();
  const fighting = advance(start(), 1100).state;
  const end = completeAt(fighting) - zero;
  const atCommand = advance(fighting, end, { allowStartAtTarget: false }).state;
  assert.equal(terminal.length, 1);
  assert.equal(terminal[0].at, zero + end);
  assert.equal(terminal[0].attempt.outcome, 'SUCCESS');
  assert.equal(atCommand.fishing.phase, 'PREPARING');
  const stopBoundary = cancelAttempt(atCommand);
  assert.equal(stopBoundary.fishing.prepare, undefined);
  assert.equal(stopBoundary.fishing.lastTerminalAttemptSeq, '1');
  assert.equal(stopBoundary.stats.counts.cancelled, '0');

  const preparedAtCommand = advance(atCommand, end + 200, { allowStartAtTarget: false }).state;
  assert.equal(preparedAtCommand.fishing.phase, 'IDLE');
  assert.equal(preparedAtCommand.fishing.attempt, undefined);
  assert.equal(preparedAtCommand.fishing.prepare, undefined);
  assert.equal(preparedAtCommand.fishing.nextAttemptSeq, '2');
  assert.equal(preparedAtCommand.baitStock[baitId], '2');
  assert.equal(terminal.length, 1);
});

function isolatePhysicalFailureCandidate(raw: GameConfig) {
  const carp = raw.species['species.carp'];
  raw.species['species.tench'] = { ...structuredClone(carp), id: 'species.tench' };
  raw.populations['population.pond.tench'] = {
    ...raw.populations['population.pond.carp'], id: 'population.pond.tench', speciesId: 'species.tench',
  };
  // Keep the basic-bait starter pool physically catchable, with a different
  // candidate for the consumable bait used by the failure regressions.
  raw.baits[raw.initial.freeBaitId].speciesPreference.bySpecies[carp.id] = 0;
  raw.baits[baitId].speciesPreference.bySpecies['species.tench'] = 0;
}

test('multiple distinct work nodes crossed in 1ms settle at the first failed node even when the fight is physically impossible', () => {
  const cfg = timingConfig((raw) => {
    isolatePhysicalFailureCandidate(raw);
    raw.capture.sustainProgress = 0;
    raw.capture.burstProgress = 0.000003;
    raw.capture.strengthNodeRange = [0.000001, 0.000001];
    raw.capture.hookNodeRange = [0.000002, 0.000002];
    raw.capture.strengthMaxRisk = 1;
    raw.capture.hookSkill.maxEffect = 0;
    const combat = raw.species['species.carp'].combat;
    combat.sustainN = 70;
    combat.sustainExponent = combat.burstExponent = 0;
    combat.burstExtraN = 120;
    combat.baseHookRisk = 1;
  });
  const { zero, start, advance, terminal } = rig(cfg);
  const fighting = advance(start(), 1100).state;
  const plan = attemptOf(fighting, 'FIGHTING').fight;
  assert.ok(plan);
  assert.equal(plan.physicalPass, false);
  assert.equal(plan.cursor, 1, 'the legal sustain check at work=0 runs on the bite millisecond');
  assert.deepEqual(plan.nodes.map(({ kind, work }) => [kind, work]), [
    ['SUSTAIN', '0'], ['STRENGTH', '1000'], ['HOOK', '2000'], ['BURST', '3000'], ['COMPLETE', '1000000000'],
  ]);
  const ended = advance(fighting, 1101).state;
  assert.equal(ended.fishing.phase, 'PREPARING');
  assert.equal(terminal.length, 1);
  assert.equal(terminal[0].at, zero + 1101);
  const { attempt } = terminal[0];
  assert.equal(attempt.failure, 'STRENGTH');
  assert.equal(attempt.work.activeMs, 1);
  assert.equal(attempt.work.done, '1000');
  assert.equal(attempt.fight?.cursor, 2);
  assert.equal(attempt.fight?.physicalPass, false);
  assert.equal(coreModels.xpSettlement(attempt, noFlags, undefined, [], cfg).total, '0');
});

test('work-zero physical failure settles on the bite millisecond with a zero-extra-work plan', () => {
  const cfg = timingConfig((raw) => {
    isolatePhysicalFailureCandidate(raw);
    raw.capture.sustainProgress = raw.capture.burstProgress = 0;
    const combat = raw.species['species.carp'].combat;
    combat.sustainN = 70;
    combat.sustainExponent = combat.burstExponent = 0;
    combat.burstExtraN = 120;
    combat.fightBaseMs = { points: [{ x: 100, y: 0 }] };
  });
  const { start, advance, terminal, zero } = rig(cfg);
  const finished = advance(start(), 1100).state;
  assert.equal(finished.fishing.phase, 'PREPARING');
  assert.equal(terminal.length, 1);
  assert.equal(terminal[0].at, zero + 1100);
  const { attempt } = terminal[0];
  assert.equal(attempt.outcome, 'FAILURE');
  assert.equal(attempt.failure, 'LINE_PHYSICAL');
  assert.equal(attempt.work.done, '0');
  assert.equal(attempt.work.activeMs, 0);
  assert.equal(attempt.fight?.extraWork, '0');
  assert.equal(attempt.fight?.cursor, 2, 'mandatory BURST remains due with zero extra work');
  assert.equal(coreModels.xpSettlement(attempt, noFlags, undefined, [], cfg).total, '0');
});

test('successful fight exhausts work and still waits for its minimum real time', () => {
  const cfg = timingConfig((raw) => { raw.timing.fight.minRealMs = 1400; });
  const { start, advance, terminal, zero } = rig(cfg);
  const atWork = advance(start(), 2100).state;
  const attempt = attemptOf(atWork, 'FIGHTING');
  assert.equal(attempt.work.done, attempt.work.required);
  assert.equal(attempt.work.activeMs, 1000);
  assert.equal(terminal.length, 0);
  const oneShort = advance(atWork, 2499).state;
  assert.equal(attemptOf(oneShort, 'FIGHTING').work.activeMs, 1399);
  assert.equal(terminal.length, 0);
  const atMin = advance(oneShort, 2500).state;
  assert.equal(atMin.fishing.phase, 'PREPARING');
  assert.equal(terminal.length, 1);
  assert.equal(terminal[0].at, zero + 2500);
  assert.equal(terminal[0].attempt.outcome, 'SUCCESS');
});

test('physically possible fight hands measured first-node progress to the official pure failure XP model', () => {
  const cfg = timingConfig((raw) => {
    raw.capture.strengthMaxRisk = 0.5;
    raw.capture.strengthNodeRange = [0.5, 0.5];
    raw.rods[raw.initial.rodId].statBonus.strength = '0';
    raw.growth.capabilityExponent = 1;
    raw.species['species.carp'].xp.baseXp = '100';
  });
  const { start, advance, terminal } = rig(cfg);
  const ended = advance(start(), 1600).state;
  assert.equal(ended.fishing.phase, 'PREPARING');
  assert.equal(terminal.length, 1);
  const { attempt } = terminal[0];
  assert.equal(attempt.outcome, 'FAILURE');
  assert.equal(attempt.failure, 'STRENGTH');
  assert.equal(attempt.work.done, '500000000');
  assert.equal(attempt.fight?.physicalPass, true);
  assert.equal(attempt.fight?.successProbability, 0.5);
  assert.ok(attempt.fish);
  const normal = coreModels.xpNormal(attempt.fish, cfg);
  const expected = (BigInt(normal) / 8n).toString(); // 0.5 fail ratio × 0.5 progress × 0.5 capability.
  assert.notEqual(expected, '0');
  assert.deepEqual(coreModels.xpSettlement(attempt, noFlags, undefined, [], cfg), {
    total: expected, parts: { failure: expected }, newClaimKeys: [],
  });
  assert.equal(ended.totalXp, '0');
});

test('a zero-activity pool retains full wait work; recovery on the hard timeout gives the valid bite precedence', () => {
  const cfg = timingConfig((raw) => {
    raw.timing.emptyTimeoutMs = 500;
    raw.timing.wait.maxActiveMs = 1100;
    raw.weather['weather.pond'].transitions = { clear: { rain: 1 }, rain: { storm: 1 }, storm: { storm: 1 } };
    raw.weather['weather.pond'].durationGameMs = {
      clear: { min: 13_200, max: 13_200 }, rain: { min: 1200, max: 1200 }, storm: { min: 720_000, max: 720_000 },
    };
    const weather = raw.environment['env.pond'].byWeather;
    weather.rain = { ...weather.clear, activity: 0 };
    weather.storm = { ...weather.clear };
  });
  const { zero, start, advance, terminal } = rig(cfg);
  const beforeFull = advance(start(), 1099).state;
  assert.equal(attemptOf(beforeFull, 'WAITING').work.done, '999000000');
  const stalled = advance(beforeFull, 1100).state;
  assert.deepEqual(attemptOf(stalled, 'WAITING').work, { done: '1000000000', required: '1000000000', activeMs: 1000, emptyMs: 0 });
  const sleeping = advance(stalled, 1199).state;
  assert.deepEqual(attemptOf(sleeping, 'WAITING').work, { done: '1000000000', required: '1000000000', activeMs: 1099, emptyMs: 99 });
  assert.deepEqual(personalRng(sleeping), personalRng(beforeFull));
  const woke = advance(sleeping, 1200).state;
  const locked = attemptOf(woke, 'FIGHTING');
  assert.equal(locked.fish?.biteAt, zero + 1200);
  assert.equal(locked.fish.environment.weatherId, 'storm');
  assert.equal(locked.work.done, '0');
  assert.equal(terminal.length, 0);
});

const eightHoursMs = 8 * 60 * 60 * 1000;

function consistencyConfig() {
  return timingConfig((raw) => {
    raw.initial.gold = '100000';
    raw.positions[raw.initial.positionId].biteBaseMs = 45_000;
    raw.timing.prepare.maxWorkMs = raw.timing.prepare.minWorkMs = 5000;
    raw.capture.strengthMaxRisk = 0.3;
  });
}

function sampleTargets(end: number): number[] {
  const targets: number[] = [];
  let rng: GameState['rng'] = { algorithm: 'XOSHIRO128SS_V1', streams: {} };
  let cursor = 0;
  while (cursor < end) {
    const draw = randomApi.next(rng, 0xb0006, 'fixture.slices');
    rng = draw.state;
    cursor = Math.min(end, cursor + 1 + Math.floor(draw.u * 271_000));
    targets.push(cursor);
  }
  return targets;
}

function replayEightHours(
  cfg: ConfigSnapshot, targets: readonly number[], maxNodes: number, mode: 'ONLINE' | 'OFFLINE', mustCommit = false,
) {
  const { zero, initial, advance, terminal } = rig(cfg, mustCommit);
  initial.ads.speedMultiplier = 2;
  initial.ads.speedUntil = zero + 9007;
  initial.fishing.policies.replenish = { enabled: true, batch: 10, reserveGold: '20', onInsufficient: 'STOP' };
  const deadline = mode === 'OFFLINE' ? zero + eightHoursMs : undefined;
  if (deadline !== undefined) initial.offline = offlineSession(zero, deadline);
  let state = initial;
  let commits = 0;
  let slices = 0;
  for (const ms of targets) {
    for (;;) {
      const previous = state;
      const step = advance(state, ms, { mode, ...(deadline === undefined ? {} : { deadline }), maxNodes, allowStartAtTarget: ms < eightHoursMs });
      state = step.state;
      if (step.mustCommit) commits++;
      slices++;
      assert.ok(slices < 100_000, 'advance must terminate within a bounded number of slices');
      if (step.reachedTarget) break;
      assert.ok(state.cursorMs > previous.cursorMs || step.processedNodes > 0, 'each suspended slice must make progress');
    }
  }
  assert.equal(state.cursorMs, zero + eightHoursMs);
  return { state, terminal, commits, slices };
}

function withoutRevision(state: GameState) {
  const { stateRevision: _, ...game } = state;
  return game;
}

test('CONS-T01 full eight-hour implemented state and terminal facts match target, minute, random, budget, and mustCommit slices', (t) => {
  const cfg = consistencyConfig();
  const baseline = replayEightHours(cfg, [eightHoursMs], Number.MAX_SAFE_INTEGER, 'ONLINE');
  const minutes = Array.from({ length: eightHoursMs / 60_000 }, (_, i) => (i + 1) * 60_000);
  const sliced = [
    replayEightHours(cfg, minutes, 73, 'ONLINE'),
    replayEightHours(cfg, sampleTargets(eightHoursMs), 11, 'ONLINE'),
    replayEightHours(cfg, [eightHoursMs], 1, 'ONLINE', true),
  ];
  assert.equal(baseline.slices, 1);
  assert.ok(baseline.state.ledger.length > 10);
  assert.ok(baseline.terminal.some(({ attempt }) => attempt.outcome === 'SUCCESS'));
  assert.ok(baseline.terminal.some(({ attempt }) => attempt.outcome === 'FAILURE'));
  assert.equal(sliced[2].commits, baseline.terminal.length);
  for (const partition of sliced) {
    assert.deepEqual(withoutRevision(partition.state), withoutRevision(baseline.state));
    assert.deepEqual(partition.terminal, baseline.terminal);
  }
  t.diagnostic(`${baseline.terminal.length} terminal observations; ${sliced.map(({ slices }) => slices).join('/')} slices`);
});

test('CONS-T02 online and offline eight-hour implemented state and terminal facts match with explicit report attribution', (t) => {
  const cfg = consistencyConfig();
  const online = replayEightHours(cfg, [eightHoursMs], 317, 'ONLINE');
  const offline = replayEightHours(cfg, [eightHoursMs], 53, 'OFFLINE');
  const session = offline.state.offline;
  assert.ok(session);
  assert.equal(session.settledUntil, session.deadline);
  assert.equal(session.acc.fishingMs, eightHoursMs);
  assert.equal(session.acc.pausedMs, 0);
  assert.equal(session.acc.lostMs, 0);
  assert.equal(session.acc.attempts, online.state.stats.counts.attempts);
  assert.equal(session.acc.baitUsed[baitId], online.state.stats.counts.baitUsed);
  assert.equal(session.acc.consumedBaitReferenceGold, (BigInt(online.state.stats.counts.baitUsed) * 10n).toString());
  assert.equal(session.acc.goldOut, online.state.stats.counts.goldOut);
  assert.equal(session.acc.baitBought[baitId], (BigInt(session.acc.goldOut) / 10n).toString());
  assert.equal(offline.state.fishing.phase, 'PAUSED');
  assert.equal(offline.state.fishing.pauseReason, 'OFFLINE_LIMIT');
  assert.equal(offline.state.fishing.pausedFrom, online.state.fishing.phase);
  const afterOnlineHandoff = resumeFishing(offline.state, true, versionsFor(cfg));
  delete afterOnlineHandoff.offline; // The session and all attribution implemented in IF-006 were asserted above.
  afterOnlineHandoff.ledger = afterOnlineHandoff.ledger.map(({ sessionId, ...entry }) => {
    assert.equal(sessionId, session.id);
    return entry;
  });
  assert.deepEqual(withoutRevision(afterOnlineHandoff), withoutRevision(online.state));
  assert.deepEqual(offline.terminal, online.terminal);
  assert.ok(offline.terminal.length > 100);
  t.diagnostic(`${offline.terminal.length} terminal observations; ${session.acc.baitUsed[baitId]} baits used; ${session.acc.baitBought[baitId]} bought`);
});
