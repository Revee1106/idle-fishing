import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { ConfigSnapshot, GameConfig, GameState, Nat, Result, Reward } from '@idle-fishing/contracts';
import { createProductionFishingEngine } from '../../../packages/game-core/src/engine/index.ts';
import { settleWithTrace } from '../../../packages/game-core/src/engine/settle.ts';
import { validateConfig } from '../../../packages/game-config/src/index.ts';
import { rawJson, sealConfig } from '../be-001/config-fixtures.ts';
import { baitId, focusedEventConfig, gameState, speciesId, terminalState, unwrap, versionsFor } from './fixtures.ts';

const engine = createProductionFishingEngine();
const replacement = { outcome: 'REPLACEMENT', replacementEventId: 'event.replacement' } as const;

function growthLimit(raw: GameConfig, limit: number) {
  Object.assign(raw.growth, { nextLevelA: 10, nextLevelB: 1, maxLevelUpsPerTransaction: limit });
  raw.inventory.maxEventSteps = 100;
}

function writeEvidence(filename: string, data: unknown) {
  const directory = process.env.BE007_R2_EVIDENCE_DIR;
  if (directory) writeFileSync(join(directory, filename), JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function replacementConfig(limit: number, xp: readonly Nat[], once = true, recordPack = false) {
  return focusedEventConfig(['event.replacement'], (raw) => {
    growthLimit(raw, limit);
    const event = raw.events[replacement.replacementEventId];
    assert.equal(event.category, 'REPLACEMENT');
    if (!once) {
      delete event.claimKey;
      raw.probability.replacementCap = 1;
    }
    raw.rewards[event.rewardId].items = xp.map((amount): Reward => ({ type: 'XP', amount }));

    if (recordPack) {
      const pack = sealConfig(raw);
      const validated = validateConfig(rawJson(pack), 'RELEASE');
      writeEvidence('release-pack.json', pack);
      writeEvidence('release-validation.json', validated.ok
        ? { usage: 'RELEASE', ok: true, manifest: validated.data.manifest, issues: validated.data.issues }
        : { usage: 'RELEASE', ...validated });
      assert.ok(validated.ok, JSON.stringify(validated));
      assert.equal(validated.data.config.contentHash, pack.manifest.contentHash);
    }
  });
}

function catchConfig(limit: number) {
  return focusedEventConfig(['event.extra.gold', 'event.extra.pity'], (raw) => {
    growthLimit(raw, limit);
    raw.probability.extraCap = 1;
    raw.growth.recordRewardXp = '0';
    raw.species[speciesId].xp = {
      ...raw.species[speciesId].xp, baseXp: '10', weightExponent: 0,
      firstSpeciesXp: '0', firstRegionXp: '0', firstColorXp: {}, milestoneXp: {},
    };
    for (const color of raw.species[speciesId].colors) color.xpBonusRate = 0;
    raw.achievements['achievement.level2'] = {
      id: 'achievement.level2', nameKey: 'name.achievement.level2', visibility: 'NORMAL',
      condition: { type: 'LEVEL', min: '2' }, rewardId: 'reward.xp',
    };
    raw.rewards['reward.xp'].items = [{ type: 'XP', amount: '20' }];
    raw.rewards['reward.gold'].items = [{ type: 'GOLD', amount: '7' }, { type: 'BAIT', baitId, count: '2' }];
    raw.pity['pity.discovery'] = {
      id: 'pity.discovery', eligible: { type: 'ALL', children: [] }, targetDiscoveryId: 'discovery.pity',
      curve: { points: [{ x: 0, y: 1 }] }, maxMultiplier: 1,
    };
  });
}

function advancement(cfg: ConfigSnapshot, state: GameState, ms: number) {
  return engine.advanceUntil(state, cfg.world.anchorRealMs + ms, {
    mode: 'ONLINE', versions: versionsFor(cfg), maxNodes: 1000, allowStartAtTarget: false,
  });
}

function expectAtomicLimit(result: Result<unknown>, state: GameState, before: GameState) {
  assert.deepEqual(state, before);
  assert.equal(result.ok, false, 'the whole transaction must reject cumulative level-up overflow');
  if (!result.ok) assert.equal(result.error.code, 'NUMERIC_LIMIT');
  assert.equal('data' in result, false);
}

function xpState(state: GameState) {
  const { level, xpInLevel, totalXp, unspentPoints, totalPointsGranted } = state;
  return { level, xpInLevel, totalXp, unspentPoints, totalPointsGranted };
}

test('R2-01A real RELEASE replacement rejects two separate level-ups above the transaction cap', (t) => {
  const cfg = replacementConfig(1, ['10', '20'], true, true);
  const state = terminalState(cfg, replacement);
  const before = structuredClone(state);
  assert.deepEqual(xpState(state), { level: '1', xpInLevel: '0', totalXp: '0', unspentPoints: '0', totalPointsGranted: '0' });
  const result = engine.settleAttempt(state, state.fishing.attempt!.id, versionsFor(cfg));
  const trace = result.ok ? settleWithTrace(state, state.fishing.attempt!.id, versionsFor(cfg)).trace : undefined;
  writeEvidence('settlement.json', { input: before, result, trace });
  t.diagnostic(JSON.stringify(result.ok
    ? { output: xpState(result.data.state), xp: result.data.settlement.xp, trace: trace?.map(({ kind, id, level }) => [kind, id, level]) }
    : result));
  expectAtomicLimit(result, state, before);
});

test('R2-01B two level-ups exactly at the budget preserve points, XP and ordered events', (t) => {
  const cfg = replacementConfig(2, ['10', '20']);
  const input = terminalState(cfg, replacement);
  const { state, trace, settlement } = settleWithTrace(input, input.fishing.attempt!.id, versionsFor(cfg));
  const expected = { level: '3', xpInLevel: '0', totalXp: '30', unspentPoints: '10', totalPointsGranted: '10' };
  const xpEvents = trace.filter(({ kind }) => kind === 'XP_GRANTED' || kind === 'LEVEL_UP')
    .map(({ kind, id, level }) => [kind, id, level]);
  assert.deepEqual(xpState(state), expected);
  assert.deepEqual(xpEvents, [['XP_GRANTED', '10', '1'], ['LEVEL_UP', '2', '2'], ['XP_GRANTED', '20', '2'], ['LEVEL_UP', '3', '3']]);
  assert.equal(settlement.xp, '30');
  assert.deepEqual(state.rng, input.rng);
  t.diagnostic(JSON.stringify({ final: expected, xpEvents }));
});

test('R2-01C a positive XP reward that cannot level up still applies after reaching the cap', (t) => {
  const cfg = replacementConfig(1, ['10', '9']);
  const input = terminalState(cfg, replacement);
  const { state, trace, settlement } = settleWithTrace(input, input.fishing.attempt!.id, versionsFor(cfg));
  assert.deepEqual(xpState(state), { level: '2', xpInLevel: '9', totalXp: '19', unspentPoints: '5', totalPointsGranted: '5' });
  assert.deepEqual(trace.filter(({ kind }) => kind === 'LEVEL_UP').map(({ id }) => id), ['2']);
  assert.deepEqual(trace.filter(({ kind }) => kind === 'XP_GRANTED').map(({ id }) => id), ['10', '9']);
  assert.equal(settlement.xp, '19');
  t.diagnostic(JSON.stringify(xpState(state)));
});

test('R2-01D capture XP and the level-triggered achievement share a single budget', (t) => {
  const cfg = catchConfig(1);
  const allowed = catchConfig(2);
  const input = terminalState(cfg, { outcome: 'SUCCESS' });
  const before = structuredClone(input);
  const attemptId = input.fishing.attempt!.id;
  const control = settleWithTrace(input, attemptId, versionsFor(allowed));
  const xp = control.trace.filter(({ kind }) => kind === 'XP_GRANTED').map(({ id }) => id);
  assert.deepEqual(xp, ['10', '20']);
  assert.deepEqual(control.state.achievements, ['achievement.level2']);
  assert.deepEqual(control.trace.filter(({ kind }) => kind === 'LEVEL_UP').map(({ id }) => id), ['2', '3']);
  const result = engine.settleAttempt(input, attemptId, versionsFor(cfg));
  t.diagnostic(JSON.stringify({ xp, achievement: control.state.achievements, result: result.ok ? xpState(result.data.state) : result.error }));
  expectAtomicLimit(result, input, before);
});

test('R2-01E real advanceUntil discards time, RNG and all candidate rewards when the cap is exceeded', (t) => {
  const cfg = catchConfig(1);
  const allowed = catchConfig(2);
  const initial = gameState(cfg);
  initial.fishing.enabled = true;
  const input = unwrap(engine.tryStart(initial, versionsFor(cfg), true));
  assert.equal(input.fishing.phase, 'CASTING');
  const before = structuredClone(input);
  const control = unwrap(advancement(allowed, input, 2100)).state;
  assert.equal(control.recentSettlements[0].outcome, 'SUCCESS');
  assert.equal(control.level, '3');
  assert.ok(control.cursorMs > before.cursorMs);
  assert.notDeepEqual(control.rng, before.rng);
  assert.equal(BigInt(control.gold) - BigInt(before.gold), 7n);
  assert.equal(control.baitStock[baitId], '2');
  assert.ok(control.claims.includes(JSON.stringify(['event', 'claim.extra.gold'])));
  assert.ok(control.claims.includes(JSON.stringify(['achievement', 'achievement.level2'])));
  assert.equal(Object.keys(control.archives).length, 1);
  assert.equal(Object.keys(control.records).length, 5);
  assert.equal(control.pity['pity.discovery'], '1');
  const result = advancement(cfg, input, 2100);
  t.diagnostic(JSON.stringify({
    beforeCursor: before.cursorMs, controlCursor: control.cursorMs, controlGold: control.gold, controlClaims: control.claims,
    controlRngChanged: true, controlBait: control.baitStock[baitId], controlPity: control.pity,
    controlArchives: Object.keys(control.archives), controlRecordCount: Object.keys(control.records).length,
    result: result.ok ? { cursor: result.data.state.cursorMs, ...xpState(result.data.state) } : result.error,
  }));
  expectAtomicLimit(result, input, before);
});

test('R2-01F two successive production transactions each receive a new budget', (t) => {
  const cfg = replacementConfig(1, ['20'], false);
  const initial = gameState(cfg);
  initial.fishing.enabled = true;
  const input = unwrap(engine.tryStart(initial, versionsFor(cfg), true));
  const first = unwrap(advancement(cfg, input, 2100)).state;
  assert.equal(first.fishing.lastTerminalAttemptSeq, '1');
  assert.equal(first.level, '2');
  assert.equal(first.xpInLevel, '10');
  const second = unwrap(advancement(cfg, first, 4400)).state;
  assert.equal(second.fishing.lastTerminalAttemptSeq, '2');
  assert.deepEqual(second.recentSettlements.map(({ outcome, xp }) => [outcome, xp]), [['REPLACEMENT', '20'], ['REPLACEMENT', '20']]);
  assert.deepEqual(xpState(second), { level: '3', xpInLevel: '10', totalXp: '40', unspentPoints: '10', totalPointsGranted: '10' });
  t.diagnostic(JSON.stringify({ first: xpState(first), second: xpState(second) }));
});
