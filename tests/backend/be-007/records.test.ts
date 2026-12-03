import assert from 'node:assert/strict';
import { test } from 'node:test';
import { settleAttempt } from '../../../packages/game-core/src/engine/index.ts';
import { natToBigInt } from '../../../packages/game-core/src/math/nat.ts';
import {
  nextTerminal, runSettlement, scenarioConfig, speciesId, terminalState, versionsFor,
} from './fixtures.ts';

test('TX-T12 ties only increase tie counters; a strict record writes history without reaching the reward threshold', () => {
  const cfg = scenarioConfig((raw) => {
    raw.growth.recordRelativeThreshold = 0.1;
    raw.growth.recordAbsoluteThresholdG = 10;
    raw.species[speciesId].xp.milestoneXp = { LARGE: '50', GIANT: '150', RECORD: '500' };
  });
  const first = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  const speciesScope = JSON.stringify(['species', speciesId]);
  assert.equal(first.state.records[speciesScope].rewardBaselineG, 100);
  assert.equal(first.state.records[speciesScope].maxTies, '1');

  const tie = runSettlement(nextTerminal(cfg, first.state, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  assert.equal(tie.state.records[speciesScope].maxG, 100);
  assert.equal(tie.state.records[speciesScope].maxTies, '2');
  assert.equal(tie.state.recordHistory.filter(({ scopeKey }) => scopeKey === speciesScope).length, 2,
    'a tie adds no history entry beyond the initial MIN/MAX pair');
  assert.equal(tie.state.records[speciesScope].rewardBaselineG, 100);

  const higher = runSettlement(nextTerminal(cfg, tie.state, { outcome: 'SUCCESS', weightG: 101 }), cfg);
  const record = higher.state.records[speciesScope];
  assert.equal(record.maxG, 101);
  assert.equal(record.maxTies, '1');
  assert.equal(record.rewardBaselineG, 100, 'recording 101 g does not cross the 10 g reward threshold');
  const maxHistory = higher.state.recordHistory.filter(({ scopeKey, kind }) => scopeKey === speciesScope && kind === 'MAX');
  assert.equal(maxHistory.length, 2);
  assert.equal(maxHistory[1].archiveId, 'test.epoch:archive:3');
});

test('first RECORD catch claims all lower milestones and updates the species reward baseline once', () => {
  const cfg = scenarioConfig((raw) => {
    raw.species[speciesId].xp.milestoneXp = { LARGE: '50', GIANT: '150', RECORD: '500' };
  });
  const data = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 170 }), cfg);
  for (const grade of ['LARGE', 'GIANT', 'RECORD']) {
    assert.ok(data.state.claims.includes(JSON.stringify(['milestone', speciesId, grade])), grade);
  }
  const record = data.state.records[JSON.stringify(['species', speciesId])];
  assert.deepEqual(record.milestones, ['LARGE', 'GIANT', 'RECORD']);
  assert.equal(record.rewardBaselineG, 170);
  assert.equal(data.state.claims.filter((key) => key.startsWith('["milestone"')).length, 3);

  const second = runSettlement(nextTerminal(cfg, data.state, { outcome: 'SUCCESS', weightG: 170 }), cfg);
  assert.equal(second.state.claims.filter((key) => key.startsWith('["milestone"')).length, 3,
    'the same milestones never pay twice');
});

test('record history links each strict refresh to its actual archive and keeps MIN/MAX scopes', () => {
  const cfg = scenarioConfig();
  const first = runSettlement(terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 }), cfg);
  const second = runSettlement(nextTerminal(cfg, first.state, { outcome: 'SUCCESS', weightG: 60 }), cfg);
  const third = runSettlement(nextTerminal(cfg, second.state, { outcome: 'SUCCESS', weightG: 140 }), cfg);
  const global = JSON.stringify(['global']);
  const entries = third.state.recordHistory.filter(({ scopeKey }) => scopeKey === global);
  assert.deepEqual(entries.map(({ kind }) => kind), ['MIN', 'MAX', 'MIN', 'MAX']);
  const archiveIds = new Set(Object.keys(third.state.archives));
  for (const entry of entries) assert.ok(archiveIds.has(entry.archiveId));
  assert.equal(third.state.records[global].maxG, 140);
  assert.equal(third.state.records[global].minG, 60);
});

test('TX-T09 settlement trimming keeps the latest window while the terminal watermark still rejects old attempts', () => {
  const cfg = scenarioConfig((raw) => { raw.inventory.maxRecentSettlements = 1; });
  let state = terminalState(cfg, { outcome: 'SUCCESS', weightG: 100 });
  state = runSettlement(state, cfg).state;
  for (let i = 2; i <= 3; i++) {
    state = runSettlement(nextTerminal(cfg, state, { outcome: 'SUCCESS', weightG: 100 }), cfg).state;
  }
  assert.equal(state.recentSettlements.length, 1);
  assert.equal(state.recentSettlements[0].attemptId, 'test.epoch:attempt:3');
  const result = settleAttempt(state, 'test.epoch:attempt:1', versionsFor(cfg));
  assert.equal(result.ok, false);
  assert.equal(result.ok ? '' : result.error.code, 'STALE_COMMAND');
  assert.equal(natToBigInt(state.fishing.lastTerminalAttemptSeq), 3n);
});
