/** BE-010-R1 candidate 1773b9a: REWARDED -> REWARDED is over-strictly rejected. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createProductionFishingEngine } from '../packages/game-core/src/engine/index.ts';
import { createPersistentGameApplication } from '../packages/game-application/src/index.ts';
import { FakeAdProvider, FakeTimers, commandConfig, versionsFor } from '../tests/backend/be-008/fixtures.ts';
import { openNodeStore } from '../tests/backend/be-009/node-store.ts';

const cfg = commandConfig();
const dir = await mkdtemp(join(tmpdir(), 'r1-red-rewarded-'));
const store = await openNodeStore(dir);
let wall = cfg.world.anchorRealMs;
let mono = 0;
const ad = new FakeAdProvider();
const timers = new FakeTimers();
const app = createPersistentGameApplication({
  versions: versionsFor(cfg), engine: createProductionFishingEngine(), storage: store, storageDomain: 'r1-red',
  identity: { newId: randomUUID, seed32: () => 89 },
  clock: { wallNowMs: () => wall, monotonicNowMs: () => mono }, ad, timers, usage: 'AUTOMATED_TEST',
});
assert.equal((await app.initialize()).ok, true);
const send = () => app.dispatch({ seq: app.read.commandMetadata().nextSeq, expectedRevision: app.read.commandMetadata().revision, command: { type: 'START_FISHING' } });
const begin = await app.dispatch({ seq: app.read.commandMetadata().nextSeq, expectedRevision: app.read.commandMetadata().revision, command: { type: 'BEGIN_AD', target: { kind: 'SPEED' } } });
assert.equal(begin.ok, true, JSON.stringify(begin));
const id = begin.data!.adRequestId!;
timers.runDelay(0);
assert.equal((await app.tick()).ok, true);
wall += 100; mono += 100;
ad.emit(id, { result: 'COMPLETED', receivedAtMonotonicMs: mono, receivedAtWallMs: wall });
assert.equal((await app.tick()).ok, true);
assert.equal(app.read.adStatus()?.status, 'REWARDED');
const ordinary = await send();
console.log(`R1 RED: ordinary command after REWARDED => ${JSON.stringify(ordinary)}`);
console.log(`R1 RED: persistence => ${JSON.stringify(app.read.persistence())}`);
assert.equal(ordinary.ok, false);
assert.equal(ordinary.ok === false ? ordinary.error.code : '', 'SAVE_IO');
assert.equal(ordinary.ok === false ? ordinary.error.detail : '', 'ads.quota');
console.log('R1 REWARDED->REWARDED RED CONFIRMED');
await rm(dir, { recursive: true, force: true });
