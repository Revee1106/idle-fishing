/**
 * IF-WX-PLAYABLE-V1 process-private serial exclusive domain lock for one session storage.
 *
 * Guarantees:
 * - Real exclusive serialization per domain: tasks never overlap for the same domain.
 * - FIFO queue for contending callers; release always happens when a task settles
 *   (resolve OR reject) so failures never wedge the lock.
 * - One instance is created per session and shared by every accessor of that session's
 *   private storage (BE-009 ThreeSlotSaveRepository + any controller bound to it).
 * - No static/global registry: separate sessions never share a lock.
 * - dispose() rejects queued/new work; active work is allowed to settle.
 */
export interface SessionLockStats {
  readonly sessionId: string | null;
  readonly disposed: boolean;
  readonly totalRuns: number;
  readonly completedRuns: number;
  readonly failedRuns: number;
  readonly contentions: number;
  readonly activeRuns: number;
  readonly maxConcurrentActive: number;
  readonly pendingWaiters: number;
  readonly domains: Readonly<Record<string, { readonly active: number; readonly pending: number; readonly totalRuns: number }>>;
}

export interface SessionLockOptions {
  readonly sessionId?: string;
}

interface QueuedTask {
  readonly task: () => Promise<unknown>;
  readonly resolve: (value: unknown) => void;
  readonly reject: (reason: unknown) => void;
}

interface DomainQueue {
  active: number;
  totalRuns: number;
  readonly queue: QueuedTask[];
}

export class SessionLock {
  readonly sessionId: string | null;

  private readonly queues = new Map<string, DomainQueue>();
  private disposed = false;
  private totalRuns = 0;
  private completedRuns = 0;
  private failedRuns = 0;
  private contentions = 0;
  private activeRuns = 0;
  private maxConcurrentActive = 0;

  constructor(options: SessionLockOptions = {}) {
    this.sessionId = typeof options.sessionId === 'string' && options.sessionId.length > 0 ? options.sessionId : null;
  }

  run<T>(domain: string, task: () => Promise<T>): Promise<T> {
    if (this.disposed) {
      return Promise.reject(new Error('SESSION_LOCK_DISPOSED'));
    }
    if (typeof domain !== 'string' || domain.length === 0 || /\s/.test(domain)) {
      return Promise.reject(new Error(`SESSION_LOCK_INVALID_DOMAIN:${String(domain)}`));
    }
    if (typeof task !== 'function') {
      return Promise.reject(new Error('SESSION_LOCK_INVALID_TASK'));
    }

    let queue = this.queues.get(domain);
    if (!queue) {
      queue = { active: 0, totalRuns: 0, queue: [] };
      this.queues.set(domain, queue);
    }
    if (queue.active > 0 || queue.queue.length > 0) {
      this.contentions += 1;
    }

    return new Promise<T>((resolve, reject) => {
      queue!.queue.push({
        task: task as () => Promise<unknown>,
        resolve: resolve as (value: unknown) => void,
        reject,
      });
      this.pump(domain, queue!);
    });
  }

  private pump(domain: string, queue: DomainQueue): void {
    if (this.disposed || queue.active > 0) return;
    const next = queue.queue.shift();
    if (!next) return;

    queue.active += 1;
    queue.totalRuns += 1;
    this.totalRuns += 1;
    this.activeRuns += 1;
    if (this.activeRuns > this.maxConcurrentActive) {
      this.maxConcurrentActive = this.activeRuns;
    }

    let work: Promise<unknown>;
    try {
      work = Promise.resolve(next.task());
    } catch (error) {
      work = Promise.reject(error);
    }

    work.then(
      (value) => {
        this.release(domain, queue);
        this.completedRuns += 1;
        next.resolve(value);
        this.pump(domain, queue);
      },
      (error) => {
        this.release(domain, queue);
        this.failedRuns += 1;
        next.reject(error);
        this.pump(domain, queue);
      }
    );
  }

  private release(domain: string, queue: DomainQueue): void {
    queue.active -= 1;
    this.activeRuns -= 1;
    void domain;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const queue of this.queues.values()) {
      const pending = queue.queue.splice(0, queue.queue.length);
      for (const entry of pending) {
        entry.reject(new Error('SESSION_LOCK_DISPOSED'));
      }
    }
  }

  isDisposed(): boolean {
    return this.disposed;
  }

  getStats(): SessionLockStats {
    const domains: Record<string, { active: number; pending: number; totalRuns: number }> = {};
    let pendingWaiters = 0;
    for (const [domain, queue] of this.queues.entries()) {
      domains[domain] = { active: queue.active, pending: queue.queue.length, totalRuns: queue.totalRuns };
      pendingWaiters += queue.queue.length;
    }
    return {
      sessionId: this.sessionId,
      disposed: this.disposed,
      totalRuns: this.totalRuns,
      completedRuns: this.completedRuns,
      failedRuns: this.failedRuns,
      contentions: this.contentions,
      activeRuns: this.activeRuns,
      maxConcurrentActive: this.maxConcurrentActive,
      pendingWaiters,
      domains,
    };
  }
}
