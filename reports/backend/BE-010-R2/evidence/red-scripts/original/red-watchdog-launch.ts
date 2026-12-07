/** Original BE-010 candidate 3f3a2b1: fixed 5s watchdog + in-queue SDK launch. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createProductionFishingEngine } from '../packages/game-core/src/engine/index.ts';
import { createPersistentGameApplication } from '../packages/game-application/src/index.ts';
import { commandConfig, versionsFor } from '../tests/backend/be-008/fixtures.ts';
import { openNodeStore } from '../tests/backend/be-009/node-store.ts';

class Provider {
  targets: unknown[] = [];
  receivers = new Map<string, (result: unknown) => void>();
  isAvailable() { return true; }
  show(requestId: string, target: unknown, onResult: (result: unknown) => void) {
    this.targets.push(target);
    this.receivers.set(requestId, onResult);
  }
}

const cfg = commandConfig();
const dir = await mkdtemp(join(tmpdir(), 'orig-red-wd-'));
const store = await openNodeStore(dir);
const wall = cfg.world.anchorRealMs;
const ad = new Provider();
const app = createPersistentGameApplication({
  versions: versionsFor(cfg), engine: createProductionFishingEngine(), storage: store, storageDomain: 'orig-red',
  identity: { newId: randomUUID, seed32: () => 89 }, clock: { wallNowMs: () => wall, monotonicNowMs: () => 0 },
  ad: ad as never, usage: 'AUTOMATED_TEST',
});
assert.equal((await app.initialize()).ok, true);
const meta = app.read.commandMetadata();
const created = await app.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'BEGIN_AD', target: { kind: 'SPEED' } } });
assert.equal(created.ok, true, JSON.stringify(created));
await new Promise(resolve => setTimeout(resolve, 30));
console.log(`RED-04 launch inside the dispatch task: platform calls right after dispatch=${ad.targets.length}`);
const request = (await app.read.adStatus())!;
console.log(`request window ms=${60_000} status=${request.status}`);
await new Promise(resolve => setTimeout(resolve, 5_200));
assert.equal((await app.tick()).ok, true);
const after = app.read.adStatus()!;
console.log(`RED-05 after 5.2s of a 60s window status=${after.status} failure=${after.failureCode}`);
assert.equal(after.status, 'FAILED');
assert.equal(after.failureCode, 'AD_ABANDONED');
assert.equal(ad.targets.length, 1, 'defect: the SDK was called synchronously inside the queue');
console.log('ORIGINAL WATCHDOG/LAUNCH RED CONFIRMED');
await rm(dir, { recursive: true, force: true });
