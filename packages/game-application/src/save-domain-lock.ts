import type { SaveDomainLock } from './save-repository.ts';

/**
 * Structural subset of the browser Web Locks API.
 *
 * Support boundary (BE009-R2-F07 / BE-009-R3):
 * - Browser multi-tab Web Locks: real two-tab verification remains NOT_RUN.
 * - Node `worker_threads.locks`: observed exclusive callbacks overlapping in
 *   the acceptance runtime (Windows / Node v24.20.0); it must NOT be used as a
 *   reliable same-process multi-Worker provider. The Node acceptance adapter
 *   uses a verified SharedArrayBuffer/Atomics lock instead (tests/backend/
 *   be-009/worker-lock.ts). Cross-process and WeChat contexts are UNSUPPORTED
 *   until a separately verified provider exists.
 */
export interface WebSaveLockManager {
  request<T>(name: string, options: { mode: 'exclusive' }, callback: (lock: object | null) => Promise<T>): Promise<T>;
}

/** The namespace is shared by tabs running in the same browser lock manager. */
export function createWebSaveDomainLock(manager: WebSaveLockManager | undefined): SaveDomainLock | undefined {
  if (typeof manager?.request !== 'function') return undefined;
  return {
    run(domain, task) {
      return manager.request(`idle-fishing:save:${domain}`, { mode: 'exclusive' }, lock => {
        if (!lock) return Promise.reject(new Error('Web Locks did not grant exclusive ownership'));
        return task();
      });
    },
  };
}
