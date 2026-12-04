/**
 * Single FIFO application queue (doc 19 §6).
 *
 * Every entry point (commands, ticks, lifecycle, recovery, deletion) is
 * serialized here. Only consecutive not-yet-started ticks may be merged; asset
 * commands are never merged, reordered or executed concurrently. One failing
 * task never breaks the following ones. A listener that dispatches during an
 * update simply appends to this queue: no synchronous state re-entry.
 */
export type TaskKind =
  | 'initialize' | 'startNewGame' | 'dispatch' | 'tick' | 'hide' | 'show'
  | 'recoverSave' | 'requestDelete' | 'confirmDelete' | 'adCallback';

interface QueueEntry {
  readonly kind: TaskKind;
  readonly run: () => Promise<unknown>;
  readonly resolve: (value: unknown) => void;
  readonly reject: (reason: unknown) => void;
  readonly promise: Promise<unknown>;
  started: boolean;
}

export class SerialQueue {
  private readonly items: QueueEntry[] = [];
  private running = false;

  enqueue<T>(kind: TaskKind, run: () => Promise<T>, mergeable = false): Promise<T> {
    if (mergeable && this.items.length > 0) {
      const last = this.items[this.items.length - 1];
      if (last.kind === 'tick' && !last.started) return last.promise as Promise<T>;
    }
    let resolve!: (value: unknown) => void;
    let reject!: (reason: unknown) => void;
    const promise = new Promise<unknown>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    this.items.push({ kind, run: run as () => Promise<unknown>, resolve, reject, promise, started: false });
    this.pump();
    return promise as Promise<T>;
  }

  private pump(): void {
    if (this.running) return;
    this.running = true;
    void this.drain();
  }

  private async drain(): Promise<void> {
    while (this.items.length > 0) {
      const entry = this.items.shift()!;
      entry.started = true;
      try {
        entry.resolve(await entry.run());
      } catch (error) {
        entry.reject(error);
      }
    }
    this.running = false;
  }
}
