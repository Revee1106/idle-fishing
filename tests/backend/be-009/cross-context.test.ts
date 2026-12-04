import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { isMainThread, locks, parentPort, Worker, workerData } from 'node:worker_threads';
import { createWebSaveDomainLock, ThreeSlotSaveRepository } from '../../../packages/game-application/src/index.ts';
import { initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const config = commandConfig();
const state = () => initializeState(config, {
  at: config.world.anchorRealMs, rootSeed: 89, playerId: 'worker-test', saveEpoch: 'one.epoch',
});

async function repo(path: string) {
  const { files } = await openNodeStore(path);
  return new ThreeSlotSaveRepository({
    domain: 'cross-worker', files, lock: createWebSaveDomainLock(locks),
    newId: randomUUID, versions: versionsFor(config),
  });
}

if (isMainThread) {
  test('LIFE-T04: independent Worker contexts share exclusive lock across real file CAS', { timeout: 15000 }, async t => {
    const path = await mkdtemp(join(tmpdir(), 'be009-workers-'));
    const workers: Worker[] = [];
    t.after(async () => {
      await Promise.all(workers.map(worker => worker.terminate()));
      await rm(path, { recursive: true, force: true });
    });
    const main = await repo(path);
    unwrap(await main.beginEpoch(state().saveEpoch));
    assert.equal((await main.commit(state(), null)).kind, 'COMMITTED');
    for (let index = 0; index < 2; index++) workers.push(new Worker(new URL(import.meta.url), { workerData: path }));
    const ready = await Promise.all(workers.map(worker => once(worker, 'message')));
    assert.deepEqual(ready.flat(), ['READY', 'READY']);
    const replies = Promise.all(workers.map(worker => once(worker, 'message')));
    workers.forEach(worker => worker.postMessage('COMMIT'));
    assert.deepEqual((await replies).flat().sort(), ['COMMITTED', 'CONFLICT']);
    const loaded = await main.load();
    assert.equal(loaded.kind, 'VALID');
    assert.equal(loaded.revision, '2');
  });
} else {
  const other = await repo(workerData);
  const port = parentPort!;
  const start = once(port, 'message');
  port.postMessage('READY');
  await start;
  port.ref();
  port.postMessage((await other.commit(state(), '1')).kind);
  port.close();
}
