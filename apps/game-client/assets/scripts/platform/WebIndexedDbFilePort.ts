/**
 * FE-003-B Formal Web IndexedDB FilePort strictly conforming to BE-009 `@idle-fishing/contracts` FilePort.
 *
 * Guarantees:
 * - Zero `@idle-fishing/game-core` imports, zero `testing/` imports, zero `localStorage` fallback.
 * - Zero constructor-side writes or probes.
 * - Every read/write/remove/list runs inside a fresh W3C IndexedDB transaction waiting for
 *   `tx.oncomplete`, preserving cross-tab linearizability under `navigator.locks`.
 * - Returns `null` from `read()` ONLY when DB opened cleanly and key is absent; all open/tx/IO/type
 *   failures throw `PlatformFileIoError`.
 * - Strict storage domain prefixing (`${storageDomain}/${cleanPath}`) prevents cross-domain leakage.
 */
import type { FilePort, Id } from '@idle-fishing/contracts';
import {
  PlatformFileIoError,
  sanitizeRelativeListDir,
  sanitizeRelativeStoragePath,
} from './PlatformTypes';

export const DEFAULT_FORMAL_WEB_IDB_NAME = 'idle_fishing_prod_v1';
export const FORMAL_WEB_IDB_STORE = 'files';
export const FORMAL_WEB_IDB_VERSION = 1;

export interface WebIndexedDbFilePortOptions {
  readonly databaseName?: string;
  readonly storageDomain: Id;
}

function getIndexedDbFactory(): IDBFactory | null {
  const g = globalThis as { indexedDB?: IDBFactory };
  if (g.indexedDB && typeof g.indexedDB.open === 'function') {
    return g.indexedDB;
  }
  return null;
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object' && 'message' in err) {
    return String((err as { message?: unknown }).message);
  }
  return String(err);
}

function isQuotaError(err: unknown): boolean {
  const name = (err as { name?: string })?.name ?? '';
  return name === 'QuotaExceededError' || /quota/i.test(errorMessage(err));
}

function openIdb(databaseName: string, relPath: string): Promise<IDBDatabase> {
  const idb = getIndexedDbFactory();
  if (!idb) {
    return Promise.reject(
      new PlatformFileIoError('STORAGE_UNAVAILABLE', relPath, 'indexedDB is unavailable in current runtime')
    );
  }
  return new Promise<IDBDatabase>((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try {
      req = idb.open(databaseName, FORMAL_WEB_IDB_VERSION);
    } catch (err) {
      reject(new PlatformFileIoError('STORAGE_UNAVAILABLE', relPath, `indexedDB.open threw: ${errorMessage(err)}`));
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(FORMAL_WEB_IDB_STORE)) {
        db.createObjectStore(FORMAL_WEB_IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      const err = req.error ?? new Error('indexedDB.open failed');
      reject(new PlatformFileIoError('STORAGE_UNAVAILABLE', relPath, `indexedDB.open error: ${errorMessage(err)}`));
    };
    req.onblocked = () => {
      reject(new PlatformFileIoError('STORAGE_UNAVAILABLE', relPath, 'indexedDB.open blocked by another connection'));
    };
  });
}

async function withDatabase<T>(
  databaseName: string,
  relPath: string,
  fn: (db: IDBDatabase) => Promise<T>
): Promise<T> {
  const db = await openIdb(databaseName, relPath);
  try {
    return await fn(db);
  } finally {
    try {
      db.close();
    } catch {
      // ignore close fault
    }
  }
}

export class WebIndexedDbFilePort implements FilePort {
  readonly databaseName: string;
  readonly storageDomain: Id;
  private readonly domainPrefix: string;

  constructor(options: WebIndexedDbFilePortOptions) {
    if (typeof options.storageDomain !== 'string' || options.storageDomain.trim().length === 0) {
      throw new Error('WebIndexedDbFilePort requires a non-empty storageDomain');
    }
    this.databaseName = (options.databaseName ?? DEFAULT_FORMAL_WEB_IDB_NAME).trim();
    if (!this.databaseName) {
      throw new Error('WebIndexedDbFilePort requires a non-empty databaseName');
    }
    this.storageDomain = options.storageDomain.trim();
    this.domainPrefix = `${this.storageDomain}/`;
  }

  static isSupported(): boolean {
    return getIndexedDbFactory() !== null;
  }

  /**
   * Read-only IndexedDB open check with zero writes or store mutations.
   */
  async probeAvailability(): Promise<{ available: boolean; reason: string | null }> {
    if (!WebIndexedDbFilePort.isSupported()) {
      return { available: false, reason: 'INDEXED_DB_UNAVAILABLE' };
    }
    try {
      await withDatabase(this.databaseName, '.', async () => undefined);
      return { available: true, reason: null };
    } catch (err) {
      return { available: false, reason: errorMessage(err) };
    }
  }

  private fullKey(cleanPath: string): string {
    return `${this.domainPrefix}${cleanPath}`;
  }

  async read(relPath: Id): Promise<string | null> {
    const clean = sanitizeRelativeStoragePath(relPath);
    const key = this.fullKey(clean);
    return withDatabase(this.databaseName, clean, (db) => {
      return new Promise<string | null>((resolve, reject) => {
        let tx: IDBTransaction;
        try {
          tx = db.transaction(FORMAL_WEB_IDB_STORE, 'readonly');
        } catch (err) {
          reject(new PlatformFileIoError('READ_IO_ERROR', clean, errorMessage(err)));
          return;
        }
        const req = tx.objectStore(FORMAL_WEB_IDB_STORE).get(key);
        let value: unknown = undefined;
        req.onsuccess = () => {
          value = req.result;
        };
        req.onerror = () => reject(new PlatformFileIoError('READ_IO_ERROR', clean, errorMessage(req.error)));
        tx.onerror = () => reject(new PlatformFileIoError('READ_IO_ERROR', clean, errorMessage(tx.error)));
        tx.onabort = () => reject(new PlatformFileIoError('READ_IO_ERROR', clean, errorMessage(tx.error)));
        tx.oncomplete = () => {
          if (value === undefined || value === null) {
            resolve(null);
          } else if (typeof value === 'string') {
            resolve(value);
          } else {
            reject(new PlatformFileIoError('READ_TYPE_ERROR', clean, 'Expected string payload from IndexedDB'));
          }
        };
      });
    });
  }

  async write(relPath: Id, text: string): Promise<void> {
    const clean = sanitizeRelativeStoragePath(relPath);
    const key = this.fullKey(clean);
    if (typeof text !== 'string') {
      throw new PlatformFileIoError('INVALID_ARGUMENT', clean, 'FilePort.write requires string text');
    }
    await withDatabase(this.databaseName, clean, (db) => {
      return new Promise<void>((resolve, reject) => {
        let tx: IDBTransaction;
        try {
          tx = db.transaction(FORMAL_WEB_IDB_STORE, 'readwrite');
        } catch (err) {
          reject(new PlatformFileIoError('WRITE_IO_ERROR', clean, errorMessage(err)));
          return;
        }
        const req = tx.objectStore(FORMAL_WEB_IDB_STORE).put(text, key);
        req.onerror = () => {
          const err = req.error ?? new Error('IndexedDB put failed');
          reject(new PlatformFileIoError(isQuotaError(err) ? 'QUOTA_EXCEEDED' : 'WRITE_IO_ERROR', clean, errorMessage(err)));
        };
        tx.onerror = () => {
          const err = tx.error ?? new Error('IndexedDB write tx failed');
          reject(new PlatformFileIoError(isQuotaError(err) ? 'QUOTA_EXCEEDED' : 'WRITE_IO_ERROR', clean, errorMessage(err)));
        };
        tx.onabort = () => {
          const err = tx.error ?? new Error('IndexedDB write tx aborted');
          reject(new PlatformFileIoError(isQuotaError(err) ? 'QUOTA_EXCEEDED' : 'WRITE_IO_ERROR', clean, errorMessage(err)));
        };
        tx.oncomplete = () => resolve();
      });
    });
  }

  async remove(relPath: Id): Promise<void> {
    const clean = sanitizeRelativeStoragePath(relPath);
    const key = this.fullKey(clean);
    await withDatabase(this.databaseName, clean, (db) => {
      return new Promise<void>((resolve, reject) => {
        let tx: IDBTransaction;
        try {
          tx = db.transaction(FORMAL_WEB_IDB_STORE, 'readwrite');
        } catch (err) {
          reject(new PlatformFileIoError('REMOVE_IO_ERROR', clean, errorMessage(err)));
          return;
        }
        const req = tx.objectStore(FORMAL_WEB_IDB_STORE).delete(key);
        req.onerror = () => reject(new PlatformFileIoError('REMOVE_IO_ERROR', clean, errorMessage(req.error)));
        tx.onerror = () => reject(new PlatformFileIoError('REMOVE_IO_ERROR', clean, errorMessage(tx.error)));
        tx.onabort = () => reject(new PlatformFileIoError('REMOVE_IO_ERROR', clean, errorMessage(tx.error)));
        tx.oncomplete = () => resolve();
      });
    });
  }

  async list(dir: Id = ''): Promise<Id[]> {
    const cleanDir = sanitizeRelativeListDir(dir);
    const prefix = cleanDir ? `${this.domainPrefix}${cleanDir}/` : this.domainPrefix;
    return withDatabase(this.databaseName, cleanDir || '.', (db) => {
      return new Promise<Id[]>((resolve, reject) => {
        let tx: IDBTransaction;
        try {
          tx = db.transaction(FORMAL_WEB_IDB_STORE, 'readonly');
        } catch (err) {
          reject(new PlatformFileIoError('LIST_IO_ERROR', cleanDir || '.', errorMessage(err)));
          return;
        }
        const store = tx.objectStore(FORMAL_WEB_IDB_STORE);
        const req = store.getAllKeys();
        let rawKeys: IDBValidKey[] = [];
        req.onsuccess = () => {
          rawKeys = req.result ?? [];
        };
        req.onerror = () => reject(new PlatformFileIoError('LIST_IO_ERROR', cleanDir || '.', errorMessage(req.error)));
        tx.onerror = () => reject(new PlatformFileIoError('LIST_IO_ERROR', cleanDir || '.', errorMessage(tx.error)));
        tx.onabort = () => reject(new PlatformFileIoError('LIST_IO_ERROR', cleanDir || '.', errorMessage(tx.error)));
        tx.oncomplete = () => {
          const out: Id[] = [];
          for (const k of rawKeys) {
            if (typeof k !== 'string' || !k.startsWith(prefix)) continue;
            const rel = k.slice(this.domainPrefix.length);
            if (rel.length > 0) out.push(rel);
          }
          out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
          resolve(out);
        };
      });
    });
  }
}
