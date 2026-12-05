import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { ThreeSlotSaveRepository } from '../../../packages/game-application/src/index.ts';
import { initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';
import {
  awaitTwoPartyBarrier, createSharedWorkerLock, createUnsafeLock, createWorkerLockState, resetRound,
  type WorkerLockState,
} from './worker-lock.ts';

const config = commandConfig();
const state = () => initializeState(config, {
  at: config.world.anchorRealMs, rootSeed: 89, playerId: 'worker-test', saveEpoch: 'one.epoch',
});

async function repository(path: string, lock: ReturnType<typeof createSharedWorkerLock>) {
  const { files } = await openNodeStore(path);
  return new ThreeSlotSaveRepository({
    domain: 'cross-worker', files, lock, newId: randomUUID, versions: versionsFor(config),
  });
}

if (isMainThread) {
  test('LIFE-T04: verified shared-memory lock serializes two Worker commits over real files', { timeout: 120_000 }, async t => {
    const path = await mkdtemp(join(tmpdir(), 'be009-workers-'));
    const stateView = createWorkerLockState();
    const workers: Worker[] = [];
    t.after(async () => {
      await Promise.all(workers.map(worker => worker.terminate()));
      await rm(path, { recursive: true, force: true });
    });
    const main = await repository(path, createSharedWorkerLock(stateView));
    unwrap(await main.beginEpoch(state().saveEpoch));
    assert.equal((await main.commit(state(), null)).kind, 'COMMITTED');
    for (let index = 0; index < 2; index++) {
      workers.push(new Worker(new URL(import.meta.url), {
        workerData: { path, buffer: stateView.buffer },
      }));
    }
    const initials = await Promise.all(workers.map(worker => once(worker, 'message')));
    assert.deepEqual(initials.flat(), ['READY', 'READY']);
    let revision = 1;
    for (let round = 0; round < 20; round++) {
      resetRound(stateView);
      const replies = Promise.all(workers.map(worker => once(worker, 'message')));
      for (const worker of workers) worker.postMessage({ mode: 'COMMIT', expected: String(revision) });
      while (Atomics.load(stateView.ready, 0) < 2) await new Promise(resolve => setTimeout(resolve, 2));
      Atomics.store(stateView.go, 0, 1);
      const [left, right] = (await replies).flat() as string[];
      const pair = [left, right].sort();
      assert.deepEqual(pair, ['COMMITTED', 'CONFLICT'], `round ${round}`);
      assert.equal(Atomics.load(stateView.overlap, 0), 0, `exclusive interval overlapped in round ${round}`);
      revision += 1;
    }
    const loaded = await main.load();
    assert.equal(loaded.kind, 'VALID');
    assert.equal(loaded.revision, String(revision));
  });

  test('LIFE-T04-DETECT: the harness detects a broken provider overlapping exclusive sections', { timeout: 60_000 }, async t => {
    const stateView = createWorkerLockState();
    const workers: Worker[] = [];
    t.after(async () => {
      await Promise.all(workers.map(worker => worker.terminate()));
    });
    for (let index = 0; index < 2; index++) {
      workers.push(new Worker(new URL(import.meta.url), {
        workerData: { sectionOnly: true, buffer: stateView.buffer },
      }));
    }
    await Promise.all(workers.map(worker => once(worker, 'message')));
    resetRound(stateView);
    const replies = Promise.all(workers.map(worker => once(worker, 'message')));
    for (const worker of workers) worker.postMessage({ mode: 'SECTION' });
    while (Atomics.load(stateView.ready, 0) < 2) await new Promise(resolve => setTimeout(resolve, 2));
    Atomics.store(stateView.go, 0, 1);
    await replies;
    assert.equal(Atomics.load(stateView.overlap, 0), 1, 'the overlap detector must observe concurrent exclusive sections');
  });

  test('LIFE-T04-DOUBLE-COMMIT-DETECT: broken provider can double-commit and the harness sees it', { timeout: 60_000 }, async t => {
    const path = await mkdtemp(join(tmpdir(), 'be009-workers-broken-'));
    const stateView = createWorkerLockState();
    const workers: Worker[] = [];
    t.after(async () => {
      await Promise.all(workers.map(worker => worker.terminate()));
      await rm(path, { recursive: true, force: true });
    });
    const main = await repository(path, createSharedWorkerLock(stateView));
    unwrap(await main.beginEpoch(state().saveEpoch));
    assert.equal((await main.commit(state(), null)).kind, 'COMMITTED');
    for (let index = 0; index < 2; index++) {
      workers.push(new Worker(new URL(import.meta.url), {
        workerData: { path, buffer: stateView.buffer, unsafe: true, barrierInWrite: true },
      }));
    }
    await Promise.all(workers.map(worker => once(worker, 'message')));
    resetRound(stateView);
    const replies = Promise.all(workers.map(worker => once(worker, 'message')));
    for (const worker of workers) worker.postMessage({ mode: 'COMMIT', expected: '1' });
    while (Atomics.load(stateView.ready, 0) < 2) await new Promise(resolve => setTimeout(resolve, 2));
    Atomics.store(stateView.go, 0, 1);
    const [left, right] = (await replies).flat() as string[];
    const committed = [left, right].filter(kind => kind === 'COMMITTED').length;
    const overlap = Atomics.load(stateView.overlap, 0);
    assert.ok(committed === 2 || overlap === 1,
      `the harness must expose the broken provider (committed=${committed}, overlap=${overlap})`);
  });

  test('LIFE-T04-INPROCESS: the in-process directory lock stays exclusive within one process', async t => {
    const path = await mkdtemp(join(tmpdir(), 'be009-inprocess-'));
    t.after(() => rm(path, { recursive: true, force: true }));
    const first = await openNodeStore(path);
    const second = await openNodeStore(path);
    const make = (store: Awaited<ReturnType<typeof openNodeStore>>) => new ThreeSlotSaveRepository({
      ...store, domain: 'cross-worker', versions: versionsFor(config), newId: randomUUID,
    });
    const main = make(first);
    unwrap(await main.beginEpoch(state().saveEpoch));
    assert.equal((await main.commit(state(), null)).kind, 'COMMITTED');
    const [left, right] = await Promise.all([
      make(first).commit(state(), '1'),
      make(second).commit(state(), '1'),
    ]);
    assert.deepEqual([left.kind, right.kind].sort(), ['COMMITTED', 'CONFLICT']);
    const loaded = await make(first).load();
    assert.equal(loaded.kind, 'VALID');
    if (loaded.kind === 'VALID') assert.equal(loaded.revision, '2');
  });
} else {
  const { path, buffer, sectionOnly, unsafe, barrierInWrite } = workerData as {
    path?: string; buffer: SharedArrayBuffer; sectionOnly?: boolean; unsafe?: boolean; barrierInWrite?: boolean;
  };
  const stateView = (() => {
    const view = (index: number) => new Int32Array(buffer, index * Int32Array.BYTES_PER_ELEMENT, 1);
    return { buffer, lock: view(0), active: view(1), overlap: view(2), ready: view(3),
      go: view(4), done: view(5), commits: view(6) } satisfies WorkerLockState;
  })();
  const port = parentPort!;
  if (sectionOnly) {
    port.postMessage('READY');
    port.on('message', async message => {
      const { mode } = message as { mode: string };
      if (mode !== 'SECTION') return;
      await createUnsafeLock(stateView).run('cross-worker', async () => {
        await awaitTwoPartyBarrier(stateView);
      });
      port.postMessage('DONE');
    });
  } else {
    const store = await openNodeStore(path!);
    let barrierConsumed = false;
    const files = barrierInWrite ? {
      ...store.files,
      async write(name: string, text: string) {
        if (!barrierConsumed) {
          barrierConsumed = true;
          await awaitTwoPartyBarrier(stateView);
        }
        return store.files.write(name, text);
      },
    } : store.files;
    const repo = new ThreeSlotSaveRepository({
      ...store, files, domain: 'cross-worker', versions: versionsFor(config), newId: randomUUID,
      lock: unsafe ? createUnsafeLock(stateView) : createSharedWorkerLock(stateView),
    });
    port.postMessage('READY');
    port.on('message', async message => {
      try {
        const { mode, expected } = message as { mode: 'COMMIT' | 'SECTION'; expected?: string };
        if (mode === 'SECTION') {
          await createUnsafeLock(stateView).run('cross-worker', async () => {
            await awaitTwoPartyBarrier(stateView);
          });
          port.postMessage('DONE');
          return;
        }
        await awaitTwoPartyBarrier(stateView);
        const result = await repo.commit(state(), expected ?? null);
        port.postMessage(result.kind);
      } catch (error) {
        port.postMessage(`ERROR:${error instanceof Error ? error.message : String(error)}`);
      }
    });
  }
}
