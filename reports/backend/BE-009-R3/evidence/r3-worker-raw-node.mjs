
import { once } from 'node:events';
import { setTimeout } from 'node:timers/promises';
import { isMainThread, workerData, parentPort, Worker, locks } from 'node:worker_threads';
if (isMainThread) {
  const shared = new SharedArrayBuffer(8);
  const workers = Array.from({ length: 2 }, () => new Worker(new URL(import.meta.url), { workerData: shared }));
  try {
    await Promise.all(workers.map(worker => once(worker, 'message')));
    for (let i = 0; i < 200; i++) {
      const waits = Promise.all(workers.map(worker => once(worker, 'message')));
      workers.forEach(worker => worker.postMessage(i));
      await waits;
    }
    const values = new Int32Array(shared);
    console.log(JSON.stringify({ node: process.version, rounds: 200, overlaps: Atomics.load(values, 1) }));
  } finally {
    await Promise.all(workers.map(worker => worker.terminate()));
  }
} else {
  const shared = new Int32Array(workerData);
  parentPort.on('message', async () => {
    await locks.request('raw-node-lock-test', { mode: 'exclusive' }, async lock => {
      if (lock === null) throw new Error('exclusive lock denied');
      const prior = Atomics.add(shared, 0, 1);
      if (prior !== 0) Atomics.add(shared, 1, 1);
      try { await setTimeout(2); }
      finally { Atomics.sub(shared, 0, 1); }
    });
    parentPort.postMessage('done');
  });
  parentPort.postMessage('ready');
}

