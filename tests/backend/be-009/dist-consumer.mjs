import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as node from '@idle-fishing/game-application';
import * as cocos from '../../../packages/game-application/dist/cocos/index.mjs';
import { createProductionFishingEngine } from '@idle-fishing/game-core/engine';
import { createProductionFishingEngine as cocosEngine } from '../../../packages/game-core/dist/cocos/engine/index.mjs';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const config = commandConfig();
for (const [name, api, engine] of [['Node', node, createProductionFishingEngine], ['Cocos ESM in Node', cocos, cocosEngine]]) {
  const dir = await mkdtemp(join(tmpdir(), 'be009-dist-'));
  try {
    const storage = await openNodeStore(dir);
    const options = {
      storage, storageDomain: 'dist', versions: versionsFor(config), engine: engine(),
      identity: { newId: randomUUID, seed32: () => 89 },
      clock: { wallNowMs: () => config.world.anchorRealMs, monotonicNowMs: () => 0 },
    };
    const app = api.createPersistentGameApplication(options);
    assert.equal(unwrap(await app.initialize()).state, 'RUNNING');
    const reopen = api.createPersistentGameApplication(options);
    assert.equal(unwrap(await reopen.initialize()).state, 'RUNNING');
    assert.deepEqual(reopen.read.persistence(), app.read.persistence());
    console.log(`${name}: emitted API first commit and real file reopen PASS`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
