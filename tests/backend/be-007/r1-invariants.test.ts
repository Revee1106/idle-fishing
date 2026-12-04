import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameState } from '@idle-fishing/contracts';
import { cancelAttempt, settleAttempt } from '../../../packages/game-core/src/engine/index.ts';
import { settleWithTrace } from '../../../packages/game-core/src/engine/settle.ts';
import { baitId, focusedEventConfig, nextTerminal, runSettlement, scenarioConfig, terminalState, versionsFor } from './fixtures.ts';

function reject(cfg: ReturnType<typeof scenarioConfig>, state: GameState, code: string) {
  const before = structuredClone(state);
  const result = settleAttempt(state, state.fishing.attempt!.id, versionsFor(cfg));
  assert.ok(!result.ok, 'a malformed settlement yielded a candidate');
  assert.equal(result.error.code, code, result.error.detail);
  assert.deepEqual(state, before);
}

test('R1-03 failure permits early termination but rejects a cursor beyond the first failure', () => {
  const cfg = scenarioConfig();
  const valid = terminalState(cfg, { outcome: 'FAILURE', failure: 'HOOK' });
  valid.fishing.attempt!.work.activeMs = 1;
  assert.equal(runSettlement(valid, cfg).settlement.outcome, 'FAILURE');
  for (const damage of [
    (s: GameState) => { s.fishing.attempt!.fight!.cursor++; },
    (s: GameState) => { s.fishing.attempt!.work.done = '401'; },
    (s: GameState) => { s.fishing.attempt!.replacementEventId = 'event.fake'; },
    (s: GameState) => { s.fishing.attempt!.failure = 'STRENGTH'; },
    (s: GameState) => { s.fishing.attempt!.work.required = '999'; },
  ]) {
    const input = structuredClone(valid);
    damage(input);
    reject(cfg, input, 'INVARIANT_VIOLATION');
  }
});

test('R1-03 rejects mismatched identity, unsupported outcome, bad node position, and unfinished time', () => {
  const cfg = scenarioConfig();
  for (const damage of [
    (s: GameState) => { s.fishing.attempt!.id = 'foreign:attempt:1'; },
    (s: GameState) => { s.fishing.attempt!.outcome = 'OTHER' as 'SUCCESS'; },
    (s: GameState) => { s.fishing.attempt!.fight!.nodes[0].work = '1'; },
    (s: GameState) => { s.fishing.attempt!.fight!.nodes[0].loadN = 1e6; },
    (s: GameState) => { s.fishing.attempt!.work.activeMs = cfg.timing.fight.maxActiveMs + 1; },
  ]) {
    const input = terminalState(cfg, { outcome: 'SUCCESS' });
    damage(input);
    reject(cfg, input, 'INVARIANT_VIOLATION');
  }
});

test('R1-03 EMPTY requires actual waiting timeout and REPLACEMENT requires selected work and fresh claim', () => {
  const cfg = focusedEventConfig(['event.replacement']);
  const empty = terminalState(cfg, { outcome: 'EMPTY' });
  empty.fishing.attempt!.work.emptyMs--;
  reject(cfg, empty, 'INVARIANT_VIOLATION');
  const replacement = terminalState(cfg, { outcome: 'REPLACEMENT', replacementEventId: 'event.replacement' });
  const incomplete = structuredClone(replacement);
  incomplete.fishing.attempt!.work.done = '1';
  reject(cfg, incomplete, 'INVARIANT_VIOLATION');
  const spoof = structuredClone(replacement);
  spoof.fishing.attempt!.replacementEventId = 'event.env';
  reject(cfg, spoof, 'INVARIANT_VIOLATION');
  const finished = runSettlement(replacement, cfg).state;
  reject(cfg, nextTerminal(cfg, finished, { outcome: 'REPLACEMENT', replacementEventId: 'event.replacement' }), 'INVARIANT_VIOLATION');
});

test('R1-04 FIFO evaluates sale money before unified XP and uses the common pre-settlement event snapshot', (t) => {
  const cfg = focusedEventConfig([], (raw) => {
    raw.initial.gold = '0';
    raw.probability.extraCap = 1;
    raw.rewards['reward.cash'] = { id: 'reward.cash', items: [{ type: 'GOLD', amount: '25' }] };
    for (const id of ['event.first', 'event.second']) {
      raw.events[id] = { id, category: 'EXTRA', trigger: 'AFTER_SETTLEMENT', chance: 1, rewardId: 'reward.cash',
        eligibility: { type: 'STAT', key: 'goldIn', cmp: 'EQ', value: '0' } };
    }
    raw.rewards['reward.sale'] = { id: 'reward.sale', items: [{ type: 'GOLD', amount: '5' }] };
    raw.achievements['achievement.after.sale'] = { id: 'achievement.after.sale', nameKey: 'name.sale', visibility: 'NORMAL',
      condition: { type: 'STAT', key: 'goldIn', cmp: 'GTE', value: '100' }, rewardId: 'reward.sale' };
  });
  const input = terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 });
  input.fishing.policies.sell = [{ id: 'sell.all', enabled: true, predicate: { type: 'SPECIES', ids: ['species.carp'] } }];
  // Seed words [0,0,0,1] yield two sub-half U53 draws under the shared aggregate cap.
  input.rng.streams['personal-event'] = [0, 0, 0, 1];
  const result = settleWithTrace(input, input.fishing.attempt!.id, versionsFor(cfg));
  assert.deepEqual(result.settlement.eventIds, ['event.first', 'event.second']);
  assert.deepEqual(result.state.ledger.map(({ reason, delta }) => [reason, delta]),
    [['EVENT', '25'], ['EVENT', '25'], ['AUTO_SALE', '100'], ['ACHIEVEMENT', '5']]);
  const sale = result.trace.findIndex(({ kind, goldIn }) => kind === 'GOLD_CHANGED' && goldIn === '150');
  const xp = result.trace.findIndex(({ kind }) => kind === 'XP_GRANTED');
  assert.ok(sale >= 0 && xp > sale);
  t.diagnostic(JSON.stringify(result.trace));
});

test('R1-04 exact budget can finish an empty reward; excess work and equipment conversion cycles roll back', () => {
  for (const limit of [2, 1]) {
    const cfg = focusedEventConfig(['event.replacement'], (raw) => {
      raw.inventory.maxEventSteps = limit;
      raw.rewards['reward.gold'].items = [];
    });
    const input = terminalState(cfg, { outcome: 'REPLACEMENT', replacementEventId: 'event.replacement' });
    if (limit === 2) assert.ok(runSettlement(input, cfg).state.claims.includes('["event","claim.replacement"]'));
    else reject(cfg, input, 'EVENT_LIMIT');
  }
  const cfg = focusedEventConfig(['event.extra.dup'], (raw) => { raw.probability.extraCap = 1; });
  const input = terminalState(cfg, { outcome: 'SUCCESS' });
  input.ownedRods.push('rod.special');
  input.pity['pity.inject'] = '3';
  const damaged = structuredClone(cfg);
  const rewards = damaged.rewards as unknown as { 'reward.specialRod': { items: { duplicateRewardId: string }[] } };
  rewards['reward.specialRod'].items[0].duplicateRewardId = 'reward.specialRod';
  reject(damaged, input, 'EVENT_LIMIT');
});

test('EVENT-T02 cancellation never advances pity; failure in the cascade rolls back a candidate pity increment', () => {
  const cfg = focusedEventConfig([], (raw) => {
    raw.rewards['reward.duplicate'] = { id: 'reward.duplicate', items: [
      { type: 'EQUIPMENT', equipmentId: 'rod.special', duplicateRewardId: 'reward.gold' },
    ] };
    raw.achievements['achievement.cascade'] = { id: 'achievement.cascade', nameKey: 'name.cascade', visibility: 'NORMAL',
      condition: { type: 'STAT', key: 'successes', cmp: 'GTE', value: '1' }, rewardId: 'reward.duplicate' };
    raw.pity['pity.cascade'] = { id: 'pity.cascade', targetDiscoveryId: 'discovery.pity', eligible: { type: 'ALL', children: [] },
      maxMultiplier: 1, curve: { points: [{ x: 0, y: 1 }] } };
  });
  const input = terminalState(cfg, { outcome: 'SUCCESS' });
  input.pity['pity.cascade'] = '3';
  input.ownedRods.push('rod.special');
  assert.equal(runSettlement(input, cfg).state.pity['pity.cascade'], '4');
  const damaged = structuredClone(cfg);
  const rewards = damaged.rewards as unknown as { 'reward.duplicate': { items: { duplicateRewardId: string }[] } };
  rewards['reward.duplicate'].items[0].duplicateRewardId = 'reward.duplicate';
  reject(damaged, input, 'EVENT_LIMIT');

  const active = structuredClone(input);
  active.fishing.phase = 'FIGHTING';
  active.fishing.attempt!.phase = 'FIGHTING';
  delete active.fishing.attempt!.outcome;
  const cancelled = cancelAttempt(active);
  assert.equal(cancelled.pity['pity.cascade'], '3');
  assert.deepEqual(cancelled.rng, active.rng);
});

test('R1-05 invalid stock/reservation, missing history and archive aliases are rejected without mutation', () => {
  const cfg = scenarioConfig();
  for (const alter of [
    (s: GameState) => { s.baitStock[baitId] = '0001'; },
    (s: GameState) => { s.baitStock[baitId] = (BigInt(cfg.inventory.baitStockLimit) + 1n).toString(); },
    (s: GameState) => { s.recordHistory.push({ scopeKey: 'unknown', kind: 'MAX', at: s.cursorMs, archiveId: 'missing' }); },
  ]) {
    const input = terminalState(cfg, { outcome: 'SUCCESS' });
    alter(input);
    reject(cfg, input, 'INVARIANT_VIOLATION');
  }
  const old = runSettlement(terminalState(cfg, { outcome: 'SUCCESS' }), cfg).state;
  const next = nextTerminal(cfg, old, { outcome: 'SUCCESS' });
  const [fish] = Object.values(next.fish);
  next.fish['alias'] = fish;
  reject(cfg, next, 'INVARIANT_VIOLATION');
});
