import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as nodeApi from '@idle-fishing/game-application';
import * as cocosApi from '../../../packages/game-application/dist/cocos/index.mjs';
import { createProductionFishingEngine } from '@idle-fishing/game-core/engine';
import { createProductionFishingEngine as cocosEngine } from '../../../packages/game-core/dist/cocos/engine/index.mjs';
import { commandConfig, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from '../be-009/node-store.ts';

const config = commandConfig();

class FakeAdProvider {
  constructor() { this.targets = []; }
  isAvailable() { return true; }
  show(_requestId, target, onResult) {
    this.targets.push(target);
    onResult({
      result: 'COMPLETED',
      receivedAtMonotonicMs: 0,
      receivedAtWallMs: config.world.anchorRealMs,
    });
  }
}

for (const [name, api, engine] of [
  ['Node', nodeApi, createProductionFishingEngine],
  ['Cocos ESM in Node', cocosApi, cocosEngine],
]) {
  const dir = await mkdtemp(join(tmpdir(), 'be010-dist-'));
  try {
    const storage = await openNodeStore(dir);
    const ad = new FakeAdProvider();
    const app = api.createPersistentGameApplication({
      storage,
      storageDomain: 'dist',
      versions: versionsFor(config),
      engine: engine(),
      identity: { newId: randomUUID, seed32: () => 89 },
      clock: { wallNowMs: () => config.world.anchorRealMs, monotonicNowMs: () => 0 },
      ad,
    });
    assert.equal((await app.initialize()).ok, true);
    const meta = app.read.commandMetadata();
    const started = await app.dispatch({
      seq: meta.nextSeq,
      expectedRevision: meta.revision,
      command: { type: 'BEGIN_AD', target: { kind: 'SPEED' } },
    });
    assert.equal(started.ok, true, JSON.stringify(started));
    assert.equal(ad.targets.length, 0, 'the emitted API schedules the platform call outside the queue');
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(ad.targets.length, 1);
    assert.equal((await app.tick()).ok, true);
    assert.equal(app.read.adStatus()?.status, 'REWARDED');
    console.log(`${name}: emitted AdProvider synchronous result reward PASS`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
