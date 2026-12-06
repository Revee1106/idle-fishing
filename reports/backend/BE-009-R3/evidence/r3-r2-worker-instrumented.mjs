
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isMainThread, workerData, Worker, parentPort, locks } from 'node:worker_threads';
const revision = isMainThread ? process.argv[2] : workerData.revision;
const root = revision === 'r1' ? 'file:///E:/idle-fishing-review-be009/' : 'file:///E:/idle-fishing-review-be009-r2/';
const { createWebSaveDomainLock, ThreeSlotSaveRepository } = await import(root + 'packages/game-application/src/index.ts');
const { initializeState } = await import(root + 'packages/game-core/src/engine/index.ts');
const { commandConfig, unwrap, versionsFor } = await import(root + 'tests/backend/be-008/fixtures.ts');
const { openNodeStore } = await import(root + 'tests/backend/be-009/node-store.ts');
const config = commandConfig();
const domain = 'instrumented-worker';
const state = value => ({ ...initializeState(config, {
  at: config.world.anchorRealMs, playerId: 'worker', saveEpoch: 'worker.epoch', rootSeed: 89,
}), stateRevision: String(value) });
async function open(path, shared) {
  const { files } = await openNodeStore(path);
  const underlying = createWebSaveDomainLock(locks);
  const lock = shared ? { run(domain, task) {
    return underlying.run(domain, async () => {
      const prior = Atomics.add(shared, 0, 1);
      if (prior !== 0) Atomics.add(shared, 1, 1);
      try { return await task(); }
      finally { Atomics.sub(shared, 0, 1); }
    });
  } } : underlying;
  return new ThreeSlotSaveRepository({ domain, files, lock, newId: randomUUID, versions: versionsFor(config) });
}
if (isMainThread) {
  const dir = await mkdtemp(join(tmpdir(), 'be009-r2-worker-instrumented-'));
  const storage = new SharedArrayBuffer(8);
  const shared = new Int32Array(storage);
  const workers = [1, 2].map(id => new Worker(new URL(import.meta.url), { workerData: { storage, dir, id, revision } }));
  try {
    await Promise.all(workers.map(worker => once(worker, 'message')));
    const repo = await open(dir);
    unwrap(await repo.beginEpoch('worker.epoch'));
    if ((await repo.commit(state(0), null)).kind !== 'COMMITTED') throw new Error('failed to seed worker store');
    let anomalies = 0;
    let rounds = 0;
    for (let i = 1; i <= 48; i++) {
      const before = await repo.load();
      if (before.kind !== 'VALID') { console.log(JSON.stringify({ kind: 'load anomaly', before })); break; }
      const replies = Promise.all(workers.map(worker => once(worker, 'message')));
      const overlapBefore = Atomics.load(shared, 1);
      workers.forEach(worker => worker.postMessage({ revision: before.revision, business: i * 2 }));
      const rs = (await replies).flat();
      const kinds = rs.map(a => a.reply.kind).sort();
      const after = await repo.load();
      rounds++;
      if (kinds.join() !== 'COMMITTED,CONFLICT' || Atomics.load(shared, 1) !== overlapBefore) {
        anomalies++;
        console.log(JSON.stringify({ revision, round: i, expected: before.revision, rs,
          lockOverlapsThisRound: Atomics.load(shared, 1) - overlapBefore, fileKind: after.kind,
          physical: after.revision, business: after.state?.stateRevision }));
      }
    }
    console.log(JSON.stringify({ revision, rounds, anomalies, workerExclusiveCallbackOverlaps: Atomics.load(shared, 1) }));
  } finally {
    await Promise.all(workers.map(worker => worker.terminate()));
    await rm(dir, { recursive: true, force: true });
  }
} else {
  const { id, dir, storage } = workerData;
  const repo = await open(dir, new Int32Array(storage));
  parentPort.on('message', async msg => {
    const candidate = state(msg.business + id);
    const reply = await repo.commit(candidate, msg.revision);
    parentPort.postMessage({ id, business: candidate.stateRevision, reply });
  });
  parentPort.postMessage('READY');
}

