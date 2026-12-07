/** Original BE-010 candidate 3f3a2b1: a trusted receipt is dropped on a commit fault. */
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
  receivers = new Map<string, (result: unknown) => void>();
  targets: unknown[] = [];
  isAvailable() { return true; }
  show(id: string, target: unknown, onResult: (result: unknown) => void) { this.targets.push(target); this.receivers.set(id, onResult); }
}

const cfg = commandConfig();
const dir = await mkdtemp(join(tmpdir(), 'orig-red-ev-'));
const store = await openNodeStore(dir);
let armed = true;
const files = {
  read: (name: string) => store.files.read(name),
  list: (name: string) => store.files.list(name),
  remove: (name: string) => store.files.remove(name),
  async write(name: string, text: string) {
    if (armed && name.startsWith('save_slot_')) {
      const status = (() => {
        try { return (JSON.parse((JSON.parse(text) as { payload: string }).payload) as { ads: { request?: { status?: string } } }).ads.request?.status; }
        catch { return undefined; }
      })();
      if (status === 'COMPLETED') { armed = false; throw new Error('injected: COMPLETED candidate rejected'); }
    }
    await store.files.write(name, text);
  },
};
const wall = cfg.world.anchorRealMs;
const ad = new Provider();
const app = createPersistentGameApplication({
  versions: versionsFor(cfg), engine: createProductionFishingEngine(), storage: { files, lock: store.lock },
  storageDomain: 'orig-red-ev', identity: { newId: randomUUID, seed32: () => 89 },
  clock: { wallNowMs: () => wall, monotonicNowMs: () => 0 }, ad: ad as never, usage: 'AUTOMATED_TEST',
});
assert.equal((await app.initialize()).ok, true);
const meta = app.read.commandMetadata();
const created = await app.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'BEGIN_AD', target: { kind: 'SPEED' } } });
assert.equal(created.ok, true);
await new Promise(resolve => setTimeout(resolve, 30));
const id = created.data!.adRequestId!;
ad.receivers.get(id)!({ result: 'COMPLETED', receivedAtMonotonicMs: 0, receivedAtWallMs: wall });
await app.tick();
const frozen = app.read.persistence();
console.log(`RED-08 after a COMPLETED write fault persistence=${JSON.stringify(frozen)}`);
assert.equal(frozen.status, 'FROZEN');
const recovered = await app.recoverSave({ mode: 'STANDARD' });
console.log(`RED-08 recovery=${JSON.stringify(recovered)} status=${JSON.stringify(app.read.adStatus())} gold=${app.read.player().gold}`);
assert.notEqual(app.read.adStatus()?.status, 'REWARDED');
assert.equal(app.read.player().gold, '100');
console.log('ORIGINAL EVIDENCE-LIFECYCLE RED CONFIRMED');
await rm(dir, { recursive: true, force: true });
