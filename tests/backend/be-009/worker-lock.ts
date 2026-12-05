import type { SaveDomainLock } from '../../../packages/game-application/src/index.ts';

/**
 * Acceptance-only shared memory for same-process Worker mutual exclusion.
 * `worker_threads.locks` is NOT used here: independent review observed its
 * exclusive callbacks overlapping in the current Windows / Node runtime, so it
 * cannot be treated as a reliable production dependency (BE009-R2-F07).
 */
export interface WorkerLockState {
  readonly buffer: SharedArrayBuffer;
  readonly lock: Int32Array;
  readonly active: Int32Array;
  readonly overlap: Int32Array;
  readonly ready: Int32Array;
  readonly go: Int32Array;
  readonly done: Int32Array;
  readonly commits: Int32Array;
}

const OFFSETS = { lock: 0, active: 1, overlap: 2, ready: 3, go: 4, done: 5, commits: 6 } as const;

export function createWorkerLockState(): WorkerLockState {
  const buffer = new SharedArrayBuffer(7 * Int32Array.BYTES_PER_ELEMENT);
  const view = (index: number) => new Int32Array(buffer, index * Int32Array.BYTES_PER_ELEMENT, 1);
  return {
    buffer,
    lock: view(OFFSETS.lock),
    active: view(OFFSETS.active),
    overlap: view(OFFSETS.overlap),
    ready: view(OFFSETS.ready),
    go: view(OFFSETS.go),
    done: view(OFFSETS.done),
    commits: view(OFFSETS.commits),
  };
}

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

/** Verified exclusive lock for workers sharing the same SharedArrayBuffer. */
export function createSharedWorkerLock(state: WorkerLockState, timeoutMs = 30_000): SaveDomainLock {
  return {
    async run(_domain, task) {
      const deadline = Date.now() + timeoutMs;
      while (Atomics.compareExchange(state.lock, 0, 0, 1) !== 0) {
        if (Date.now() > deadline) throw new Error('shared worker lock timed out');
        await sleep(1);
      }
      try {
        const active = Atomics.add(state.active, 0, 1) + 1;
        if (active !== 1) Atomics.store(state.overlap, 0, 1);
        try {
          return await task();
        } finally {
          Atomics.sub(state.active, 0, 1);
        }
      } finally {
        Atomics.store(state.lock, 0, 0);
      }
    },
  };
}

/** Deliberately unsafe provider used only to prove the overlap detector can identify a broken lock. */
export function createUnsafeLock(state: WorkerLockState): SaveDomainLock {
  return {
    async run(_domain, task) {
      const active = Atomics.add(state.active, 0, 1) + 1;
      if (active !== 1) Atomics.store(state.overlap, 0, 1);
      try {
        return await task();
      } finally {
        Atomics.sub(state.active, 0, 1);
      }
    },
  };
}

export function resetRound(state: WorkerLockState): void {
  Atomics.store(state.ready, 0, 0);
  Atomics.store(state.go, 0, 0);
  Atomics.store(state.done, 0, 0);
  Atomics.store(state.active, 0, 0);
}

/** Deterministic two-party barrier: both workers must reach the commit point before either proceeds. */
export async function awaitTwoPartyBarrier(state: WorkerLockState, timeoutMs = 10_000): Promise<void> {
  Atomics.add(state.ready, 0, 1);
  const deadline = Date.now() + timeoutMs;
  while (Atomics.load(state.go, 0) === 0) {
    if (Date.now() > deadline) throw new Error('two-party barrier timed out');
    await sleep(1);
  }
}
