import assert from 'node:assert/strict';
import { test } from 'node:test';
import { settleAttempt } from '../../../packages/game-core/src/engine/index.ts';
import {
  nextTerminal, runSettlement, scenarioConfig, terminalState, versionsFor,
} from './fixtures.ts';

test('cancelled or missing terminal outcomes are rejected without a candidate', () => {
  const cfg = scenarioConfig();
  const cancelled = terminalState(cfg, { outcome: 'SUCCESS' });
  cancelled.fishing.attempt!.outcome = 'CANCELLED';
  const result = settleAttempt(cancelled, cancelled.fishing.attempt!.id, versionsFor(cfg));
  assert.equal(result.ok, false);
  assert.equal(result.ok ? '' : result.error.code, 'INVARIANT_VIOLATION');

  const missing = terminalState(cfg, { outcome: 'SUCCESS' });
  delete missing.fishing.attempt!.outcome;
  const absent = settleAttempt(missing, missing.fishing.attempt!.id, versionsFor(cfg));
  assert.equal(absent.ok, false);
  assert.equal(absent.ok ? '' : absent.error.code, 'INVARIANT_VIOLATION');
});

test('a self-declared success with a physically impossible plan is rejected', () => {
  const cfg = scenarioConfig();
  const state = terminalState(cfg, { outcome: 'SUCCESS' });
  state.fishing.attempt!.fight!.physicalPass = false;
  const result = settleAttempt(state, state.fishing.attempt!.id, versionsFor(cfg));
  assert.equal(result.ok, false);
  assert.equal(result.ok ? '' : result.error.code, 'INVARIANT_VIOLATION');
});

test('a mismatched attempt id is NOT_FOUND and an ordinary tie catch does not force a commit', () => {
  const cfg = scenarioConfig();
  const state = terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 });
  const mismatch = settleAttempt(state, 'test.epoch:attempt:42', versionsFor(cfg));
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.ok ? '' : mismatch.error.code, 'NOT_FOUND');

  const first = runSettlement(state, cfg);
  const tie = runSettlement(nextTerminal(cfg, first.state, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  assert.equal(tie.mustCommit, false, 'no first, record, claim, discovery, achievement or pending remains');
  assert.equal(tie.settlement.xp, '200');
  assert.equal(tie.state.records[JSON.stringify(['species', 'species.carp'])].maxTies, '2');
});
