import assert from 'node:assert/strict';
import * as node from '@idle-fishing/game-core/engine';
import { coreModels as nodeModels } from '@idle-fishing/game-core/models';
import * as cocos from '../../../packages/game-core/dist/cocos/engine/index.mjs';
import { coreModels as cocosModels } from '../../../packages/game-core/dist/cocos/models/index.mjs';
import { combatConfig, release, seed, stats } from '../be-004/fixtures.ts';
import { settlementAdapter, versionsFor, unwrap } from './fixtures.ts';

const raw = combatConfig();
raw.capture.strengthMaxRisk = 0;
raw.species['species.carp'].combat.baseHookRisk = 0;
raw.species['species.carp'].combat.baseErrorRisk = 0;
raw.attributes.initial = stats();
const cfg = release(raw);
const versions = versionsFor(cfg);
function run(runtime, models) {
  const adapter = settlementAdapter(models.prepareWork, { mustCommit: true });
  const engine = runtime.createFishingEngine(adapter.settle);
  const at = cfg.world.anchorRealMs;
  const initial = runtime.initializeState(cfg, { playerId: 'fixture.player', saveEpoch: 'fixture.epoch', rootSeed: seed, at });
  assert.equal(initial.fishing.enabled, false);
  assert.equal(initial.fishing.phase, 'IDLE');
  const input = structuredClone(initial);
  input.fishing.enabled = true;
  input.fishing.selection.baitId = 'bait.consumable';
  input.fishing.preferredBaitId = 'bait.consumable';
  input.baitStock['bait.consumable'] = '2';
  let state = unwrap(engine.tryStart(input, versions, true));
  assert.equal(state.baitStock['bait.consumable'], '1');
  const castState = structuredClone(state);
  const target = at + 60000;
  const records = [];
  for (let slice = 0; slice < 1000; slice++) {
    const advance = unwrap(engine.advanceUntil(state, target, { versions, mode: 'ONLINE', maxNodes: 1, allowStartAtTarget: false }));
    state = advance.state;
    records.push({ at: state.cursorMs, phase: state.fishing.phase, nodes: advance.processedNodes, mustCommit: advance.mustCommit });
    if (advance.mustCommit) break;
    assert.equal(advance.reachedTarget, false);
  }
  assert.equal(records[records.length - 1].mustCommit, true);
  assert.equal(adapter.terminal.length, 1);
  assert.equal(adapter.terminal[0].attempt.outcome, 'SUCCESS');
  assert.equal(state.fishing.phase, 'PREPARING');
  assert.equal(state.fishing.attempt, undefined);
  assert.equal(state.baitStock['bait.consumable'], '1');
  assert.equal(input.baitStock['bait.consumable'], '2');
  return { initial, castState, records, terminal: adapter.terminal, state };
}
const nodeResult = run(node, nodeModels);
const cocosResult = run(cocos, cocosModels);
assert.deepEqual(cocosResult, nodeResult);
console.log(JSON.stringify({ nodeDist: 'PASS', cocosEsmLoadedByNode: 'PASS', settlement: 'TEST_ADAPTER_ONLY', result: nodeResult }, null, 2));
