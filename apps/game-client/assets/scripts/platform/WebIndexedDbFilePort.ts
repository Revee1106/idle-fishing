/**
 * FE-003-R1 Formal Web IndexedDB FilePort strictly conforming to BE-009 `@idle-fishing/contracts` FilePort.
 *
 * Guarantees:
 * - Zero `@idle-fishing/game-core` imports, zero `testing/` imports, zero `localStorage` fallback.
 * - Zero constructor-side writes or probes.
 * - Strict unambiguous storageDomain & flat filename validation (no silent trimming or path aliasing).
 * - Every read/write/remove/list runs inside a fresh W3C IndexedDB transaction waiting for
 *   `tx.oncomplete`, preserving cross-tab linearizability under `navigator.locks`.
 * - `read()` checks `store.count(key)` + `store.get(key)` in the SAME transaction:
 *   - Returns `null` ONLY when DB opened cleanly and key does not exist (`count === 0`).
 *   - Returns `string` (including `""`) when key exists and value is a string.
 *   - Throws `PlatformFileIoError('READ_TYPE_ERROR', ...)` when key exists with `null`, `undefined`,
 *     or any non-string payload (never misclassified as EMPTY).
 * - `openIdb` handles `onerror`, `onblocked`, and closes any late `onsuccess` connections.
 * - `probeAvailability()` defaults to `NO_CREATE` mode: zero database/store creation and zero writes.
 */
import type { FilePort, Id } from '@idle-fishing/contracts';
import {
  PlatformFileIoError,
  sanitizeRelativeListDir,
  sanitizeRelativeStoragePath,
  sanitizeStorageDomain,
} from './PlatformTypes';

export const DEFAULT_FORMAL_WEB_IDB_NAME = 'idle_fishing_prod_v1';
export const FORMAL_WEB_IDB_STORE = 'files';
export const FORMAL_WEB_IDB_VERSION = 1;

export interface WebIndexedDbFilePortOptions {
  readonly databaseName?: string;
  readonly storageDomain: Id;
}

export interface WebIdbProbeOptions {
  readonly mode?: 'NO_CREATE' | 'VERIFY_READ_WRITE';
  readonly probeDatabaseName?: string;
}

export interface WebIdbAvailabilityReport {
  readonly available: boolean;
  readonly apiSupported: boolean;
  readonly accessible: boolean | 'UNKNOWN_WITHOUT_CREATE';
  readonly writable: boolean | 'NOT_PROBED';
  readonly databaseExists: boolean | 'UNKNOWN';
  readonly createdDatabase: boolean;
  readonly wroteData: boolean;
  readonly reason: string | null;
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

function sanitizeDatabaseName(name: string): string {
  if (typeof name !== 'string' || name.length === 0 || !/^[A-Za-z0-9._-]+$/.test(name)) {
    throw new PlatformFileIoError(
      'INVALID_DATABASE_NAME',
      String(name),
      'databaseName must match ^[A-Za-z0-9._-]+$ without whitespace or slashes'
    );
  }
  return name;
}

function openIdb(
  databaseName: string,
  relPath: string,
  options: { readonly createIfMissing?: boolean } = {}
): Promise<IDBDatabase> {
  const createIfMissing = options.createIfMissing !== false;
  const idb = getIndexedDbFactory();
  if (!idb) {
    return Promise.reject(
      new PlatformFileIoError('STORAGE_UNAVAILABLE', relPath, 'indexedDB is unavailable in current runtime')
    );
  }
  return new Promise<IDBDatabase>((resolve, reject) => {
    let settled = false;
    let req: IDBOpenDBRequest;
    try {
      req = idb.open(databaseName, FORMAL_WEB_IDB_VERSION);
    } catch (err) {
      reject(new PlatformFileIoError('STORAGE_UNAVAILABLE', relPath, `indexedDB.open threw: ${errorMessage(err)}`));
      return;
    }

    const rejectOnce = (err: PlatformFileIoError) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    req.onupgradeneeded = () => {
      if (!createIfMissing) {
        try {
          req.transaction?.abort();
        } catch {
          // ignore abort fault
        }
        rejectOnce(
          new PlatformFileIoError(
            'STORAGE_UNAVAILABLE',
            relPath,
            `Database ${databaseName} does not exist and createIfMissing=false`
          )
        );
        return;
      }
      const db = req.result;
      if (!db.objectStoreNames.contains(FORMAL_WEB_IDB_STORE)) {
        db.createObjectStore(FORMAL_WEB_IDB_STORE);
      }
    };

    req.onsuccess = () => {
      const db = req.result;
      if (settled) {
        // Late open success after onblocked / onerror / aborted upgrade: close immediately so no connection leaks.
        try {
          db.close();
        } catch {
          // ignore close fault
        }
        return;
      }
      settled = true;
      db.onversionchange = () => {
        try {
          db.close();
        } catch {
          // ignore close fault
        }
      };
      resolve(db);
    };

    req.onerror = () => {
      const err = req.error ?? new Error('indexedDB.open failed');
      rejectOnce(new PlatformFileIoError('STORAGE_UNAVAILABLE', relPath, `indexedDB.open error: ${errorMessage(err)}`));
    };

    req.onblocked = () => {
      rejectOnce(
        new PlatformFileIoError('STORAGE_UNAVAILABLE', relPath, 'indexedDB.open blocked by another connection')
      );
    };
  });
}

async function withDatabase<T>(
  databaseName: string,
  relPath: string,
  fn: (db: IDBDatabase) => Promise<T>,
  options: { readonly createIfMissing?: boolean } = {}
): Promise<T> {
  const db = await openIdb(databaseName, relPath, options);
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
    this.storageDomain = sanitizeStorageDomain(options.storageDomain);
    this.databaseName = sanitizeDatabaseName(options.databaseName ?? DEFAULT_FORMAL_WEB_IDB_NAME);
    this.domainPrefix = `${this.storageDomain}/`;
  }

  static isSupported(): boolean {
    return getIndexedDbFactory() !== null;
  }

  /**
   * Probes IndexedDB capability honestly, distinguishing API presence, accessibility, and writability.
   *
   * Default `'NO_CREATE'` mode NEVER creates `this.databaseName` or object stores and NEVER writes
   * generations, slots, transactions, or probe keys.
   * Optional `'VERIFY_READ_WRITE'` mode verifies read/write capability against an isolated probe
   * database (`probeDatabaseName`), never touching `idle_fishing_prod_v1` or formal save keys.
   */
  async probeAvailability(options: WebIdbProbeOptions = {}): Promise<WebIdbAvailabilityReport> {
    const mode = options.mode ?? 'NO_CREATE';
    const idb = getIndexedDbFactory();
    if (!idb) {
      return {
        available: false,
        apiSupported: false,
        accessible: false,
        writable: 'NOT_PROBED',
        databaseExists: 'UNKNOWN',
        createdDatabase: false,
        wroteData: false,
        reason: 'INDEXED_DB_UNAVAILABLE',
      };
    }

    let databaseExists: boolean | 'UNKNOWN' = 'UNKNOWN';
    if (typeof idb.databases === 'function') {
      try {
        const list = await idb.databases();
        databaseExists = Array.isArray(list) && list.some((d) => d.name === this.databaseName);
      } catch (err) {
        return {
          available: false,
          apiSupported: true,
          accessible: false,
          writable: 'NOT_PROBED',
          databaseExists: 'UNKNOWN',
          createdDatabase: false,
          wroteData: false,
          reason: `INDEXED_DB_INACCESSIBLE: ${errorMessage(err)}`,
        };
      }
    }

    if (mode === 'NO_CREATE') {
      if (databaseExists === false) {
        return {
          available: true,
          apiSupported: true,
          accessible: true,
          writable: 'NOT_PROBED',
          databaseExists: false,
          createdDatabase: false,
          wroteData: false,
          reason: null,
        };
      }
      if (databaseExists === true) {
        try {
          await withDatabase(
            this.databaseName,
            '.',
            async (db) => {
              if (!db.objectStoreNames.contains(FORMAL_WEB_IDB_STORE)) {
                return;
              }
              await new Promise<void>((resolve, reject) => {
                let tx: IDBTransaction;
                try {
                  tx = db.transaction(FORMAL_WEB_IDB_STORE, 'readonly');
                } catch (err) {
                  reject(err);
                  return;
                }
                const req = tx.objectStore(FORMAL_WEB_IDB_STORE).count();
                req.onerror = () => reject(req.error ?? new Error('count failed'));
                tx.onerror = () => reject(tx.error ?? new Error('readonly tx failed'));
                tx.onabort = () => reject(tx.error ?? new Error('readonly tx aborted'));
                tx.oncomplete = () => resolve();
              });
            },
            { createIfMissing: false }
          );
          return {
            available: true,
            apiSupported: true,
            accessible: true,
            writable: 'NOT_PROBED',
            databaseExists: true,
            createdDatabase: false,
            wroteData: false,
            reason: null,
          };
        } catch (err) {
          return {
            available: false,
            apiSupported: true,
            accessible: false,
            writable: 'NOT_PROBED',
            databaseExists: true,
            createdDatabase: false,
            wroteData: false,
            reason: errorMessage(err),
          };
        }
      }
      return {
        available: true,
        apiSupported: true,
        accessible: 'UNKNOWN_WITHOUT_CREATE',
        writable: 'NOT_PROBED',
        databaseExists: 'UNKNOWN',
        createdDatabase: false,
        wroteData: false,
        reason: null,
      };
    }

    // Explicit VERIFY_READ_WRITE mode on an isolated probe database (never creating/mutating formal DB)
    const probeDbName = sanitizeDatabaseName(options.probeDatabaseName ?? `${this.databaseName}__probe`);
    if (probeDbName === DEFAULT_FORMAL_WEB_IDB_NAME || probeDbName === this.databaseName) {
      return {
        available: false,
        apiSupported: true,
        accessible: false,
        writable: false,
        databaseExists,
        createdDatabase: false,
        wroteData: false,
        reason: 'PROBE_DATABASE_MUST_BE_ISOLATED_FROM_FORMAL_SAVE_DB',
      };
    }
    try {
      await withDatabase(probeDbName, '.', (db) => {
        return new Promise<void>((resolve, reject) => {
          let tx: IDBTransaction;
          try {
            tx = db.transaction(FORMAL_WEB_IDB_STORE, 'readwrite');
          } catch (err) {
            reject(err);
            return;
          }
          const store = tx.objectStore(FORMAL_WEB_IDB_STORE);
          store.put('1', '__probe_check__');
          store.delete('__probe_check__');
          tx.onerror = () => reject(tx.error ?? new Error('probe tx error'));
          tx.onabort = () => reject(tx.error ?? new Error('probe tx aborted'));
          tx.oncomplete = () => resolve();
        });
      });
      try {
        idb.deleteDatabase(probeDbName);
      } catch {
        // ignore cleanup error
      }
      return {
        available: true,
        apiSupported: true,
        accessible: true,
        writable: true,
        databaseExists,
        createdDatabase: false,
        wroteData: true,
        reason: null,
      };
    } catch (err) {
      return {
        available: false,
        apiSupported: true,
        accessible: false,
        writable: false,
        databaseExists,
        createdDatabase: false,
        wroteData: false,
        reason: errorMessage(err),
      };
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
        let settled = false;
        const rejectOnce = (err: PlatformFileIoError) => {
          if (settled) return;
          settled = true;
          reject(err);
        };
        let tx: IDBTransaction;
        try {
          tx = db.transaction(FORMAL_WEB_IDB_STORE, 'readonly');
        } catch (err) {
          rejectOnce(new PlatformFileIoError('READ_IO_ERROR', clean, errorMessage(err)));
          return;
        }
        const store = tx.objectStore(FORMAL_WEB_IDB_STORE);
        const countReq = store.count(key);
        const getReq = store.get(key);
        let keyCount = 0;
        let value: unknown = undefined;
        countReq.onsuccess = () => {
          keyCount = countReq.result;
        };
        getReq.onsuccess = () => {
          value = getReq.result;
        };
        countReq.onerror = () => rejectOnce(new PlatformFileIoError('READ_IO_ERROR', clean, errorMessage(countReq.error)));
        getReq.onerror = () => rejectOnce(new PlatformFileIoError('READ_IO_ERROR', clean, errorMessage(getReq.error)));
        tx.onerror = () => rejectOnce(new PlatformFileIoError('READ_IO_ERROR', clean, errorMessage(tx.error)));
        tx.onabort = () =>
          rejectOnce(
            new PlatformFileIoError('READ_IO_ERROR', clean, errorMessage(tx.error ?? new Error('read tx aborted')))
          );
        tx.oncomplete = () => {
          if (settled) return;
          settled = true;
          if (keyCount === 0) {
            resolve(null);
          } else if (typeof value === 'string') {
            resolve(value);
          } else {
            reject(
              new PlatformFileIoError(
                'READ_TYPE_ERROR',
                clean,
                `Expected string payload from IndexedDB for existing key, got ${value === null ? 'null' : typeof value}`
              )
            );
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
        let settled = false;
        const rejectOnce = (err: PlatformFileIoError) => {
          if (settled) return;
          settled = true;
          reject(err);
        };
        let tx: IDBTransaction;
        try {
          tx = db.transaction(FORMAL_WEB_IDB_STORE, 'readwrite');
        } catch (err) {
          rejectOnce(new PlatformFileIoError('WRITE_IO_ERROR', clean, errorMessage(err)));
          return;
        }
        const req = tx.objectStore(FORMAL_WEB_IDB_STORE).put(text, key);
        req.onerror = () => {
          const err = req.error ?? new Error('IndexedDB put failed');
          rejectOnce(
            new PlatformFileIoError(isQuotaError(err) ? 'QUOTA_EXCEEDED' : 'WRITE_IO_ERROR', clean, errorMessage(err))
          );
        };
        tx.onerror = () => {
          const err = tx.error ?? new Error('IndexedDB write tx failed');
          rejectOnce(
            new PlatformFileIoError(isQuotaError(err) ? 'QUOTA_EXCEEDED' : 'WRITE_IO_ERROR', clean, errorMessage(err))
          );
        };
        tx.onabort = () => {
          const err = tx.error ?? new Error('IndexedDB write tx aborted');
          rejectOnce(
            new PlatformFileIoError(isQuotaError(err) ? 'QUOTA_EXCEEDED' : 'WRITE_IO_ERROR', clean, errorMessage(err))
          );
        };
        tx.oncomplete = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
      });
    });
  }

  async remove(relPath: Id): Promise<void> {
    const clean = sanitizeRelativeStoragePath(relPath);
    const key = this.fullKey(clean);
    await withDatabase(this.databaseName, clean, (db) => {
      return new Promise<void>((resolve, reject) => {
        let settled = false;
        const rejectOnce = (err: PlatformFileIoError) => {
          if (settled) return;
          settled = true;
          reject(err);
        };
        let tx: IDBTransaction;
        try {
          tx = db.transaction(FORMAL_WEB_IDB_STORE, 'readwrite');
        } catch (err) {
          rejectOnce(new PlatformFileIoError('REMOVE_IO_ERROR', clean, errorMessage(err)));
          return;
        }
        const req = tx.objectStore(FORMAL_WEB_IDB_STORE).delete(key);
        req.onerror = () => rejectOnce(new PlatformFileIoError('REMOVE_IO_ERROR', clean, errorMessage(req.error)));
        tx.onerror = () => rejectOnce(new PlatformFileIoError('REMOVE_IO_ERROR', clean, errorMessage(tx.error)));
        tx.onabort = () =>
          rejectOnce(
            new PlatformFileIoError('REMOVE_IO_ERROR', clean, errorMessage(tx.error ?? new Error('remove tx aborted')))
          );
        tx.oncomplete = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
      });
    });
  }

  async list(dir: Id = ''): Promise<Id[]> {
    sanitizeRelativeListDir(dir);
    return withDatabase(this.databaseName, '.', (db) => {
      return new Promise<Id[]>((resolve, reject) => {
        let settled = false;
        const rejectOnce = (err: PlatformFileIoError) => {
          if (settled) return;
          settled = true;
          reject(err);
        };
        let tx: IDBTransaction;
        try {
          tx = db.transaction(FORMAL_WEB_IDB_STORE, 'readonly');
        } catch (err) {
          rejectOnce(new PlatformFileIoError('LIST_IO_ERROR', '.', errorMessage(err)));
          return;
        }
        const store = tx.objectStore(FORMAL_WEB_IDB_STORE);
        const req = store.getAllKeys();
        let rawKeys: IDBValidKey[] = [];
        req.onsuccess = () => {
          rawKeys = req.result ?? [];
        };
        req.onerror = () => rejectOnce(new PlatformFileIoError('LIST_IO_ERROR', '.', errorMessage(req.error)));
        tx.onerror = () => rejectOnce(new PlatformFileIoError('LIST_IO_ERROR', '.', errorMessage(tx.error)));
        tx.onabort = () =>
          rejectOnce(
            new PlatformFileIoError('LIST_IO_ERROR', '.', errorMessage(tx.error ?? new Error('list tx aborted')))
          );
        tx.oncomplete = () => {
          if (settled) return;
          settled = true;
          const out: Id[] = [];
          for (const k of rawKeys) {
            if (typeof k !== 'string' || !k.startsWith(this.domainPrefix)) continue;
            const rel = k.slice(this.domainPrefix.length);
            if (rel.length > 0 && !rel.includes('/')) out.push(rel);
          }
          out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
          resolve(out);
        };
      });
    });
  }
}
