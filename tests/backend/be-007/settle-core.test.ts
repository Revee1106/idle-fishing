import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConfigSnapshot, GameState } from '@idle-fishing/contracts';
import { settleAttempt } from '../../../packages/game-core/src/engine/index.ts';
import { natToBigInt } from '../../../packages/game-core/src/math/nat.ts';
import {
  claimScopeKeys, scenarioConfig, terminalState, unwrap, versionsFor,
} from './fixtures.ts';

function settle(state: GameState, cfg: ConfigSnapshot) {
  return unwrap(settleAttempt(state, state.fishing.attempt!.id, versionsFor(cfg)));
}

test('SUCCESS settlement writes archive, five record scopes, statistics and first/milestone XP once', () => {
  const cfg = scenarioConfig();
  const input = terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 });
  const before = structuredClone(input);
  const data = settle(input, cfg);
  const state = data.state;

  assert.equal(state.fishing.phase, 'PREPARING');
  assert.equal(state.fishing.attempt, undefined);
  assert.equal(state.fishing.lastTerminalAttemptSeq, '1');
  assert.equal(state.fishing.prepare?.outcome, 'SUCCESS');
  assert.equal(state.fishing.prepare?.work.done, '0');

  assert.equal(Object.keys(state.archives).length, 1);
  const archive = Object.values(state.archives)[0];
  assert.equal(archive.fish.weightG, 100);
  assert.deepEqual(archive.flags, {
    firstSpecies: true, firstRegion: true, firstColor: false, newRecord: true,
  });
  assert.ok(state.fish[archive.fish.id]);
  assert.equal(state.fish[archive.fish.id].owner.kind, 'WAREHOUSE');

  for (const scope of claimScopeKeys(cfg, archive.fish)) assert.ok(state.records[scope], scope);
  assert.equal(state.records[JSON.stringify(['global'])].maxG, 100);
  assert.equal(state.stats.counts.successes, '1');
  assert.equal(state.stats.counts.caughtWeightG, '100');
  assert.equal(state.stats.bySpecies['species.carp'].count, '1');
  assert.deepEqual(state.stats.bySpecies['species.carp'].colors, ['normal']);

  assert.ok(natToBigInt(data.settlement.xp) > 0n);
  assert.equal(data.settlement.outcome, 'SUCCESS');
  assert.equal(data.settlement.fishId, archive.fish.id);
  assert.equal(data.settlement.progress, 1);
  assert.equal(data.mustCommit, true);
  assert.ok(state.claims.includes(JSON.stringify(['firstSpecies', 'species.carp'])));
  assert.ok(state.claims.includes(JSON.stringify(['firstRegion', 'region.pond', 'species.carp'])));

  assert.deepEqual(input, before, 'settlement must not mutate its input');
});

test('FAILURE settlement uses the real first-failure work and grants only failure XP', () => {
  const cfg = scenarioConfig();
  const data = settle(terminalState(cfg, { outcome: 'FAILURE', failure: 'HOOK', weightG: 100 }), cfg);
  const state = data.state;
  assert.equal(state.stats.counts.failures, '1');
  assert.equal(state.stats.failureCounts.HOOK, '1');
  assert.equal(Object.keys(state.archives).length, 0);
  assert.equal(Object.keys(state.fish).length, 0);
  assert.equal(state.fishing.phase, 'PREPARING');
  assert.equal(data.settlement.xp, '8');
  assert.equal(data.mustCommit, false);
  assert.equal(state.level, '1');
  assert.equal(state.xpInLevel, '8');
});

test('EMPTY settlement keeps zero XP and no capture facts', () => {
  const cfg = scenarioConfig();
  const data = settle(terminalState(cfg, { outcome: 'EMPTY' }), cfg);
  assert.equal(data.settlement.xp, '0');
  assert.equal(data.state.stats.counts.empty, '1');
  assert.equal(data.state.stats.counts.successes, '0');
  assert.equal(Object.keys(data.state.records).length, 0);
  assert.equal(data.state.fishing.phase, 'PREPARING');
});

test('repeat settlement is rejected by the terminal watermark without changes', () => {
  const cfg = scenarioConfig();
  const first = settle(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  const versions = versionsFor(cfg);
  const before = structuredClone(first.state);
  const repeat = settleAttempt(first.state, 'test.epoch:attempt:1', versions);
  assert.equal(repeat.ok, false);
  assert.equal(repeat.ok ? '' : repeat.error.code, 'STALE_COMMAND');
  assert.deepEqual(first.state, before);
  const unknown = settleAttempt(first.state, 'test.epoch:attempt:99', versions);
  assert.equal(unknown.ok, false);
  assert.equal(unknown.ok ? '' : unknown.error.code, 'NOT_FOUND');
});

test('inconsistent terminal fight facts are rejected as invariant violations', () => {
  const cfg = scenarioConfig();
  const state = terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 });
  state.fishing.attempt!.fight!.cursor = 0;
  const result = settleAttempt(state, state.fishing.attempt!.id, versionsFor(cfg));
  assert.equal(result.ok, false);
  assert.equal(result.ok ? '' : result.error.code, 'INVARIANT_VIOLATION');
});
