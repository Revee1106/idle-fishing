import assert from 'node:assert/strict';
import * as node from '@idle-fishing/game-core/engine';
import * as cocos from '../../../packages/game-core/dist/cocos/engine/index.mjs';
import { scenarioConfig, terminalState } from './fixtures.ts';

function unwrap(result) {
  assert.ok(result.ok, JSON.stringify(result));
  return result.data;
}

function versionsFor(config) {
  return {
    current: () => config,
    get: (requested) => requested.schemaVersion === config.version.schemaVersion &&
      requested.configVersion === config.version.configVersion &&
      requested.engineVersion === config.version.engineVersion ? config : undefined,
    getManifest: () => undefined,
  };
}

function directSettlement(runtime) {
  const config = scenarioConfig();
  const versions = versionsFor(config);
  const state = terminalState(config, { outcome: 'SUCCESS', weightG: 100 });
  const result = unwrap(runtime.settleAttempt(state, state.fishing.attempt.id, versions));
  assert.equal(result.state.fishing.phase, 'PREPARING');
  assert.equal(result.mustCommit, true);
  assert.equal(Object.keys(result.state.archives).length, 1);
  return result;
}

function engineLoop(runtime) {
  const config = scenarioConfig();
  const versions = versionsFor(config);
  const at = config.world.anchorRealMs;
  const engine = runtime.createProductionFishingEngine();
  const initial = runtime.initializeState(config, { playerId: 'dist.player', saveEpoch: 'dist.epoch', rootSeed: 89, at });
  initial.fishing.enabled = true;
  initial.fishing.selection.baitId = initial.fishing.preferredBaitId = 'bait.consumable';
  initial.baitStock['bait.consumable'] = '2';
  let state = unwrap(engine.tryStart(initial, versions, true));
  const target = at + 2150;
  for (let slice = 0; slice < 1000; slice++) {
    const step = unwrap(engine.advanceUntil(state, target, {
      mode: 'ONLINE', versions, maxNodes: 1000, allowStartAtTarget: true,
    }));
    state = step.state;
    if (step.reachedTarget) break;
  }
  assert.equal(state.fishing.phase, 'PREPARING');
  assert.equal(state.recentSettlements.length, 1);
  assert.equal(state.stats.counts.successes, '1');
  return state;
}

const nodeSettlement = directSettlement(node);
const cocosSettlement = directSettlement(cocos);
assert.deepEqual(cocosSettlement, nodeSettlement);

const nodeState = engineLoop(node);
const cocosState = engineLoop(cocos);
assert.deepEqual(cocosState, nodeState);

console.log(JSON.stringify({
  nodeDist: 'PASS',
  cocosEsmLoadedByNode: 'PASS',
  productionSettlement: 'REAL',
  outcome: nodeSettlement.settlement.outcome,
  xp: nodeSettlement.settlement.xp,
  gold: nodeSettlement.state.gold,
  archives: Object.keys(nodeSettlement.state.archives),
  engineOutcome: nodeState.recentSettlements[0].outcome,
}, null, 2));
