import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Condition, GameConfig, GameState } from '@idle-fishing/contracts';
import { createProductionFishingEngine, settleAttempt } from '../../../packages/game-core/src/engine/index.ts';
import { settleWithTrace } from '../../../packages/game-core/src/engine/settle.ts';
import { evaluateSettlementCondition } from '../../../packages/game-core/src/models/conditions.ts';
import { baitId, focusedEventConfig, gameState, nextTerminal, runSettlement, scenarioConfig, terminalState, unwrap, versionsFor } from './fixtures.ts';

const never: Condition = { type: 'ANY', children: [] };
const always: Condition = { type: 'ALL', children: [] };
const hook: Condition = { type: 'OUTCOME', value: 'FAILURE' };
const isFish: Condition = { type: 'FISH_SPECIES', id: 'species.carp' };

function extra(raw: GameConfig, id: string, eligibility: Condition, items: GameConfig['rewards'][string]['items'], pityId?: string) {
  raw.rewards[id] = { id, items };
  raw.events[id] = { id, category: 'EXTRA', trigger: 'AFTER_SETTLEMENT', eligibility, chance: 1,
    rewardId: id, ...(pityId ? { pityId } : {}) };
}

function runEngine(cfg: ReturnType<typeof scenarioConfig>, initial = gameState(cfg), ms = 3000) {
  const engine = createProductionFishingEngine();
  const versions = versionsFor(cfg);
  initial.fishing.enabled = true;
  let state = unwrap(engine.tryStart(initial, versions, true));
  const target = cfg.world.anchorRealMs + ms;
  for (;;) {
    const step = unwrap(engine.advanceUntil(state, target, { mode: 'ONLINE', versions, maxNodes: 1000, allowStartAtTarget: false }));
    state = step.state;
    if (step.reachedTarget) return state;
  }
}

test('R1-01 failed planned fish cannot meet EXTRA, discovery, achievement or pity capture predicates', () => {
  for (const fail of [true, false]) {
    const cfg = focusedEventConfig([], (raw) => {
      raw.species['species.carp'].combat.baseHookRisk = fail ? 1 : 0;
      raw.capture.hookSkill.maxEffect = 0;
      raw.capture.hookControlExponent = 0;
      raw.probability.extraCap = 1;
      extra(raw, 'event.fish', { type: 'ANY', children: [isFish, always] }, [{ type: 'GOLD', amount: '10' }], 'pity.fish');
      extra(raw, 'event.failure', hook, [{ type: 'GOLD', amount: '25' }]);
      raw.pity['pity.fish'] = { id: 'pity.fish', eligible: isFish, targetEquipmentId: 'rod.special',
        curve: { points: [{ x: 0, y: 1 }] }, maxMultiplier: 1 };
      raw.discoveries['discovery.fish'] = { id: 'discovery.fish', hidden: true, condition: isFish,
        logKey: 'log.fish', unlockPositionIds: [], unlockRegionIds: [] };
      raw.achievements['achievement.fish'] = { id: 'achievement.fish', nameKey: 'name.fish',
        visibility: 'NORMAL', condition: isFish, rewardId: 'event.fish' };
      raw.achievements['achievement.failure'] = { id: 'achievement.failure', nameKey: 'name.failure',
        visibility: 'NORMAL', condition: { type: 'STAT', key: 'failures', cmp: 'GTE', value: '1' }, rewardId: 'event.failure' };
    });
    const result = runEngine(cfg, gameState(cfg), 2250);
    assert.equal(result.recentSettlements[0].outcome, fail ? 'FAILURE' : 'SUCCESS');
    assert.equal(result.recentSettlements[0].eventIds.includes('event.fish'), !fail);
    assert.equal(result.recentSettlements[0].eventIds.includes('event.failure'), fail);
    assert.equal(result.discoveries.includes('discovery.fish'), !fail);
    assert.equal(result.achievements.includes('achievement.fish'), !fail);
    assert.equal(result.achievements.includes('achievement.failure'), fail);
    assert.equal(result.pity['pity.fish'], fail ? undefined : '1');
  }
});

test('R1-01 condition API rejects a smuggled failed fish under NOT/ALL/ANY', () => {
  const cfg = scenarioConfig();
  const state = terminalState(cfg, { outcome: 'FAILURE', failure: 'HOOK' });
  const attempt = state.fishing.attempt!;
  for (const expr of [isFish, { type: 'NOT', child: isFish },
    { type: 'ALL', children: [never, isFish] }, { type: 'ANY', children: [always, isFish] }] satisfies Condition[]) {
    assert.throws(() => evaluateSettlementCondition(expr, attempt.cast, attempt.fish!.environment,
      state, cfg, 'FAILURE', attempt.fish), { code: 'CONFIG_INVALID' });
  }
});

function pityConfig(eligible: Condition) {
  return focusedEventConfig(['event.replacement'], (raw) => {
    extra(raw, 'event.pity.a', never, [], 'pity.checked');
    extra(raw, 'event.pity.b', never, [], 'pity.checked');
    raw.pity['pity.checked'] = { id: 'pity.checked', eligible, targetEquipmentId: 'rod.special',
      curve: { points: [{ x: 0, y: 1 }] }, maxMultiplier: 1 };
  });
}

test('R1-02 default pity accumulates only success and needs a qualifying explicit outcome', () => {
  for (const [eligible, outcome, expected] of [
    [always, 'SUCCESS', '1'], [always, 'FAILURE', undefined], [always, 'REPLACEMENT', undefined],
    [{ type: 'LEVEL', min: '1' }, 'FAILURE', undefined],
    [hook, 'FAILURE', '1'], [{ type: 'OUTCOME', value: 'REPLACEMENT' }, 'REPLACEMENT', '1'],
    [{ type: 'ANY', children: [always, { type: 'ALL', children: [never, hook] }] }, 'FAILURE', undefined],
    [{ type: 'NOT', child: { type: 'OUTCOME', value: 'SUCCESS' } }, 'FAILURE', undefined],
    [always, 'EMPTY', undefined],
  ] as const) {
    const cfg = pityConfig(structuredClone(eligible) as Condition);
    const input = terminalState(cfg, { outcome,
      ...(outcome === 'FAILURE' ? { failure: 'HOOK' } : {}),
      ...(outcome === 'REPLACEMENT' ? { replacementEventId: 'event.replacement' } : {}) });
    assert.equal(runSettlement(input, cfg).state.pity['pity.checked'], expected, JSON.stringify([eligible, outcome]));
  }
  const cfg = pityConfig(always);
  const owned = terminalState(cfg, { outcome: 'SUCCESS' });
  owned.ownedRods.push('rod.special');
  owned.pity['pity.checked'] = '3';
  assert.equal(runSettlement(owned, cfg).state.pity['pity.checked'], '0');
});

function atomicReject(state: GameState, cfg: ReturnType<typeof scenarioConfig>, code: string, requested = state.fishing.attempt!.id) {
  const original = structuredClone(state);
  const result = settleAttempt(state, requested, versionsFor(cfg));
  assert.ok(!result.ok, 'invalid terminal facts produced a candidate');
  assert.equal(result.error.code, code, result.error.detail);
  assert.deepEqual(state, original);
}

test('R1-03 stale history has priority over a newer active attempt and does not need recent settlements', () => {
  const cfg = scenarioConfig();
  const previous = runSettlement(terminalState(cfg, { outcome: 'SUCCESS' }), cfg).state;
  const newer = nextTerminal(cfg, previous, { outcome: 'SUCCESS' });
  newer.recentSettlements = [];
  atomicReject(newer, cfg, 'STALE_COMMAND', 'test.epoch:attempt:1');
});

test('R1-03 malformed terminal facts cannot produce any asset or RNG candidate', () => {
  const cfg = scenarioConfig();
  const corruptions: ((s: GameState) => void)[] = [
    (s) => { s.fishing.attempt!.fish!.id = 'incorrect'; },
    (s) => { s.fishing.attempt!.failure = 'HOOK'; },
    (s) => { s.fishing.attempt!.fight!.nodes.splice(0, 1); s.fishing.attempt!.fight!.cursor--; },
    (s) => { s.fishing.attempt!.fight!.nodes[0].failure = 'HOOK'; },
    (s) => { s.fishing.attempt!.work.activeMs = 0; },
  ];
  for (const corrupt of corruptions) {
    const input = terminalState(cfg, { outcome: 'SUCCESS' });
    corrupt(input);
    atomicReject(input, cfg, 'INVARIANT_VIOLATION');
  }
});

test('R1-04 exact intermediate GOLD_CHANGED qualifies before later gold changes and XP chain', (t) => {
  const cfg = focusedEventConfig([], (raw) => {
    raw.initial.gold = '0';
    raw.probability.extraCap = 1;
    raw.growth.nextLevelA = 30;
    const xp = raw.species['species.carp'].xp;
    xp.baseXp = '0'; xp.firstSpeciesXp = xp.firstRegionXp = '0'; xp.firstColorXp = {}; xp.milestoneXp = {};
    raw.growth.recordRewardXp = '0';
    extra(raw, 'event.chain', always, [{ type: 'GOLD', amount: '100' }, { type: 'GOLD', amount: '50' }]);
    raw.rewards['reward.chain.xp'] = { id: 'reward.chain.xp', items: [{ type: 'XP', amount: '180' }] };
    raw.rewards['reward.chain.gold'] = { id: 'reward.chain.gold', items: [{ type: 'GOLD', amount: '25' }] };
    raw.achievements['achievement.at100'] = { id: 'achievement.at100', nameKey: 'name.at100', visibility: 'NORMAL',
      condition: { type: 'STAT', key: 'goldIn', cmp: 'EQ', value: '100' }, rewardId: 'reward.chain.xp' };
    raw.achievements['achievement.level3'] = { id: 'achievement.level3', nameKey: 'name.level3', visibility: 'NORMAL',
      condition: { type: 'LEVEL', min: '3' }, rewardId: 'reward.chain.gold' };
  });
  const state = terminalState(cfg, { outcome: 'SUCCESS' });
  const { state: result, trace } = settleWithTrace(state, state.fishing.attempt!.id, versionsFor(cfg));
  assert.deepEqual(trace.filter(({ kind }) => kind === 'GOLD_CHANGED').map(({ goldIn }) => goldIn), ['100', '150', '175']);
  assert.deepEqual(trace.filter(({ kind }) => kind === 'LEVEL_UP').map(({ level }) => level), ['2', '3', '4']);
  assert.deepEqual(result.achievements, ['achievement.at100', 'achievement.level3']);
  assert.equal(result.level, '4');
  assert.deepEqual(result.ledger.map(({ delta }) => delta), ['100', '50', '25']);
  t.diagnostic(JSON.stringify({ achievements: result.achievements, level: result.level, ledger: result.ledger, trace }));
});

test('R1-05 archive links and nested prepare/archive values are independently owned', () => {
  const cfg = focusedEventConfig(['event.extra.discovery'], (raw) => { raw.probability.extraCap = 1; });
  const input = terminalState(cfg, { outcome: 'SUCCESS' });
  const data = runSettlement(input, cfg);
  const archive = Object.values(data.state.archives)[0];
  const prepare = data.state.fishing.prepare!;
  assert.equal(data.state.discoveryLog['discovery.first'].archiveId, archive.id);
  const original = input.fishing.attempt!.cast;
  prepare.cast.selection.rodId = 'result.changed';
  archive.cast.stats.strength = '999';
  assert.notEqual(original.selection.rodId, 'result.changed');
  assert.notEqual(original.stats.strength, '999');
  original.version.configVersion = 'original.changed';
  assert.notEqual(prepare.cast.version.configVersion, 'original.changed');
  assert.notEqual(archive.cast.version.configVersion, 'original.changed');
  assert.notEqual(cfg.version.configVersion, 'original.changed');
});

test('R1-05 malformed ownership, points and overflow cannot settle', () => {
  const cfg = scenarioConfig();
  for (const alter of [
    (s: GameState) => { s.totalPointsGranted = '1'; },
    (s: GameState) => { s.fishing.policies.overflow = 'bad' as GameState['fishing']['policies']['overflow']; },
    (s: GameState) => { s.ownedRods.push(s.ownedRods[0]); },
  ]) {
    const state = terminalState(cfg, { outcome: 'SUCCESS' });
    alter(state);
    atomicReject(state, cfg, 'INVARIANT_VIOLATION');
  }
});

test('R1-06 TX-T10 intermediate achievement gold funds a real next replenishment', () => {
  const cfg = focusedEventConfig([], (raw) => {
    raw.initial.gold = '0';
    raw.probability.extraCap = 1;
    extra(raw, 'event.seed', always, [{ type: 'GOLD', amount: '1' }, { type: 'GOLD', amount: '1' }]);
    raw.growth.nextLevelA = 10;
    const xp = raw.species['species.carp'].xp;
    xp.baseXp = '0'; xp.firstSpeciesXp = xp.firstRegionXp = '0'; xp.firstColorXp = {}; xp.milestoneXp = {};
    raw.growth.recordRewardXp = '0';
    raw.rewards['reward.supply.xp'] = { id: 'reward.supply.xp', items: [{ type: 'XP', amount: '10' }] };
    raw.rewards['reward.supply'] = { id: 'reward.supply', items: [{ type: 'GOLD', amount: '38' }] };
    raw.achievements['achievement.supplies'] = { id: 'achievement.supplies', nameKey: 'name.supplies',
      visibility: 'NORMAL', condition: { type: 'STAT', key: 'goldIn', cmp: 'EQ', value: '1' }, rewardId: 'reward.supply.xp' };
    raw.achievements['achievement.supply.level'] = { id: 'achievement.supply.level', nameKey: 'name.supply.level',
      visibility: 'NORMAL', condition: { type: 'LEVEL', min: '2' }, rewardId: 'reward.supply' };
  });
  const initial = gameState(cfg);
  initial.fishing.selection.baitId = initial.fishing.preferredBaitId = baitId;
  initial.baitStock[baitId] = '1';
  initial.fishing.policies.replenish = { enabled: true, batch: 4, reserveGold: '0', onInsufficient: 'STOP' };
  const result = runEngine(cfg, initial, 2400);
  assert.deepEqual(result.achievements, ['achievement.supplies', 'achievement.supply.level']);
  assert.equal(result.level, '2');
  assert.deepEqual(result.ledger.map(({ reason, delta }) => [reason, delta]),
    [['EVENT', '1'], ['EVENT', '1'], ['ACHIEVEMENT', '38'], ['BAIT_BUY', '-40']]);
  assert.equal(result.fishing.attempt?.seq, '2');
  assert.equal(result.gold, '0');
  assert.equal(result.baitStock[baitId], '3');
});
