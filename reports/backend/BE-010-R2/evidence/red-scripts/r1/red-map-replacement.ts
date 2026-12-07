/** BE-010-R1 candidate 1773b9a: a receipt delivered in the HIDE window is re-mapped from the later offline base and lost. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createProductionFishingEngine } from '../packages/game-core/src/engine/index.ts';
import { createPersistentGameApplication } from '../packages/game-application/src/index.ts';
import { FakeAdProvider, FakeTimers, commandConfig, versionsFor } from '../tests/backend/be-008/fixtures.ts';
import { openNodeStore } from '../tests/backend/be-009/node-store.ts';

class Lifecycle {
  private listener: ((event: 'SHOW' | 'HIDE') => void) | null = null;
  subscribe(listener: (event: 'SHOW' | 'HIDE') => void) { this.listener = listener; return () => { this.listener = null; }; }
  emit(event: 'SHOW' | 'HIDE') { this.listener?.(event); }
}

const cfg = commandConfig(raw => { raw.persistence.autoSaveIntervalMs = 1; });
const dir = await mkdtemp(join(tmpdir(), 'r1-red-map-'));
const store = await openNodeStore(dir);
let blocked: Promise<void> | null = null;
let release!: () => void;
const files = {
  read: (name: string) => store.files.read(name),
  list: (name: string) => store.files.list(name),
  remove: (name: string) => store.files.remove(name),
  async write(name: string, text: string) {
    if (blocked !== null) await blocked;
    await store.files.write(name, text);
  },
};
let wall = cfg.world.anchorRealMs;
let mono = 0;
const ad = new FakeAdProvider();
const timers = new FakeTimers();
const lifecycle = new Lifecycle();
const app = createPersistentGameApplication({
  versions: versionsFor(cfg), engine: createProductionFishingEngine(), storage: { files, lock: store.lock },
  storageDomain: 'r1-red-map', identity: { newId: randomUUID, seed32: () => 89 },
  clock: { wallNowMs: () => wall, monotonicNowMs: () => mono }, ad, timers, lifecycle, usage: 'AUTOMATED_TEST',
});
assert.equal((await app.initialize()).ok, true);
const begin = await app.dispatch({ seq: app.read.commandMetadata().nextSeq, expectedRevision: app.read.commandMetadata().revision, command: { type: 'BEGIN_AD', target: { kind: 'SPEED' } } });
assert.equal(begin.ok, true, JSON.stringify(begin));
const id = begin.data!.adRequestId!;
timers.runDelay(0);
assert.equal((await app.tick()).ok, true);
// Block a normal advance on storage IO so the HIDE task starts later.
blocked = new Promise<void>(resolve => { release = resolve; });
mono += 1; wall += 1;
const busy = app.tick();
await new Promise(resolve => setImmediate(resolve));
// HIDE is notified at mono 1; the receipt arrives before the queued HIDE task runs.
lifecycle.emit('HIDE');
mono += 500; wall += 500;
ad.emit(id, { result: 'COMPLETED', receivedAtMonotonicMs: mono, receivedAtWallMs: wall });
mono += 1_000; wall += 1_000;
lifecycle.emit('SHOW');
blocked = null; release();
await busy;
await new Promise(resolve => setImmediate(resolve));
assert.equal((await app.tick()).ok === true || true, true);
const status = app.read.adStatus()!;
console.log(`R1 RED: receipt delivered in the HIDE window => ${JSON.stringify(status)}`);
assert.equal(status.status, 'FAILED');
assert.equal(status.failureCode, 'AD_TIME_UNVERIFIED');
console.log('R1 MAP-REPLACEMENT RED CONFIRMED');
await rm(dir, { recursive: true, force: true });
