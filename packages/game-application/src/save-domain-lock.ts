import type { SaveDomainLock } from './save-repository.ts';

/** Structural subset of the browser Web Locks API. */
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
