import assert from 'node:assert/strict';
import * as node from '@idle-fishing/game-core/models';
import * as cocos from '../../../packages/game-core/dist/cocos/models/index.mjs';
import { cast, distribution, release, state, stats } from './fixtures.ts';

const config = release();
const snapshot = cast(config);
const player = state(config);
for (const [name, api] of [['Node package', node], ['Cocos ESM loaded by Node', cocos]]) {
  const { coreModels: models } = api;
  assert.equal(models.effectiveStats(stats('1'), stats('1'), stats('1')).strength, '3', name);
  assert.equal(models.admission(player, snapshot.selection, config).allowed, true, name);
  assert.equal(api.hasStructuralCandidate(snapshot.selection, config), true, name);
  assert.equal(models.castWork(snapshot, config), '1040000000', name);
  assert.equal(models.waitDemand(0, config), '300000000', name);
  assert.equal(models.waitRate(snapshot, distribution(), config, 1), '1000000', name);
  assert.equal(models.prepareWork(snapshot, 'SUCCESS', undefined, config), '2000000000', name);
  console.log(`${name}: BE-003 models OK`);
}
