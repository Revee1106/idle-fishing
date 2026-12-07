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
export const ISOLATED_PROBE_DB_PREFIX = '__idle_fishing_idb_probe__';
export const FORMAL_WEB_IDB_STORE = 'files';
export const FORMAL_WEB_IDB_VERSION = 1;
const ISOLATED_PROBE_DB_PATTERN = /^__idle_fishing_idb_probe__[A-Za-z0-9._-]+$/;
let probeSequence = 0;

export interface WebIndexedDbFilePortOptions {
  readonly databaseName?: string;
  readonly storageDomain: Id;
}

export interface WebIdbProbeOptions {
  readonly mode?: 'NO_CREATE' | 'VERIFY_READ_WRITE';
  readonly probeDatabaseName?: string;
  readonly cleanupTimeoutMs?: number;
}

export type WebIdbProbeCleanupStatus =
  | 'NOT_APPLICABLE'
  | 'DELETED'
  | 'BLOCKED'
  | 'ERROR'
  | 'SKIPPED_NOT_OWNED';

export interface WebIdbAvailabilityReport {
  readonly available: boolean;
  readonly apiSupported: boolean;
  readonly accessible: boolean | 'UNKNOWN_WITHOUT_CREATE';
  readonly writable: boolean | 'NOT_PROBED';
  readonly databaseExists: boolean | 'UNKNOWN';
  readonly probeDatabaseName: string | null;
  readonly createdDatabase: boolean;
  readonly wroteData: boolean;
  readonly cleanupSucceeded: boolean | 'NOT_APPLICABLE';
  readonly cleanupStatus: WebIdbProbeCleanupStatus;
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

function generateUniqueProbeDatabaseName(): string {
  probeSequence += 1;
  const g = globalThis as { crypto?: { randomUUID?: () => string } };
  const entropy =
    typeof g.crypto?.randomUUID === 'function'
      ? g.crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${ISOLATED_PROBE_DB_PREFIX}${Date.now()}_${probeSequence}_${entropy}`;
}

async function openOwnedNewProbeDb(
  idb: IDBFactory,
  probeDbName: string
): Promise<{ readonly ok: true; readonly db: IDBDatabase } | { readonly ok: false; readonly ownedByProbe: false; readonly reason: string }> {
  return new Promise((resolve) => {
    let settled = false;
    let createdByThisProbe = false;
    let req: IDBOpenDBRequest;
    try {
      req = idb.open(probeDbName, FORMAL_WEB_IDB_VERSION);
    } catch (err) {
      resolve({ ok: false, ownedByProbe: false, reason: `PROBE_OPEN_THREW: ${errorMessage(err)}` });
      return;
    }

    const failOnce = (reason: string) => {
      if (settled) return;
      settled = true;
      resolve({ ok: false, ownedByProbe: false, reason });
    };

    req.onupgradeneeded = (ev: IDBVersionChangeEvent) => {
      if (ev.oldVersion === 0) {
        createdByThisProbe = true;
      }
      const db = req.result;
      if (!db.objectStoreNames.contains(FORMAL_WEB_IDB_STORE)) {
        db.createObjectStore(FORMAL_WEB_IDB_STORE);
      }
    };

    req.onsuccess = () => {
      const db = req.result;
      if (settled) {
        try {
          db.close();
        } catch {
          // ignore close fault
        }
        return;
      }
      if (!createdByThisProbe) {
        // Pre-existing database discovered at open time: never mutate and never delete.
        settled = true;
        try {
          db.close();
        } catch {
          // ignore close fault
        }
        resolve({
          ok: false,
          ownedByProbe: false,
          reason: `PROBE_TARGET_ALREADY_EXISTS_NOT_CREATED_BY_PROBE: ${probeDbName}`,
        });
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
      resolve({ ok: true, db });
    };

    req.onerror = () => {
      const err = req.error ?? new Error('indexedDB.open failed');
      failOnce(`PROBE_OPEN_ERROR: ${errorMessage(err)}`);
    };

    req.onblocked = () => {
      failOnce('PROBE_OPEN_BLOCKED: indexedDB.open blocked by another connection');
    };
  });
}

async function deleteOwnedProbeDatabase(
  idb: IDBFactory,
  probeDbName: string,
  cleanupTimeoutMs: number
): Promise<{
  readonly deleted: boolean;
  readonly status: 'DELETED' | 'BLOCKED' | 'ERROR';
  readonly reason: string | null;
}> {
  return new Promise((resolve) => {
    let settled = false;
    let sawBlocked = false;
    let blockedTimer: ReturnType<typeof setTimeout> | null = null;
    let hardTimer: ReturnType<typeof setTimeout> | null = null;

    const finish = (res: {
      readonly deleted: boolean;
      readonly status: 'DELETED' | 'BLOCKED' | 'ERROR';
      readonly reason: string | null;
    }) => {
      if (settled) return;
      settled = true;
      if (blockedTimer !== null) clearTimeout(blockedTimer);
      if (hardTimer !== null) clearTimeout(hardTimer);
      resolve(res);
    };

    let delReq: IDBOpenDBRequest;
    try {
      delReq = idb.deleteDatabase(probeDbName);
    } catch (err) {
      finish({ deleted: false, status: 'ERROR', reason: `PROBE_DELETE_THREW: ${errorMessage(err)}` });
      return;
    }

    const blockedGrace = Math.max(20, cleanupTimeoutMs);
    hardTimer = setTimeout(() => {
      finish({
        deleted: false,
        status: sawBlocked ? 'BLOCKED' : 'ERROR',
        reason: sawBlocked
          ? `PROBE_DELETE_BLOCKED: timed out after ${Math.max(blockedGrace, 2000)}ms`
          : 'PROBE_DELETE_TIMEOUT: deleteDatabase did not settle',
      });
    }, Math.max(blockedGrace, 2000));

    delReq.onsuccess = () => {
      // Late onsuccess after settled is safely ignored here so blocked failures are never overwritten.
      finish({ deleted: true, status: 'DELETED', reason: null });
    };

    delReq.onerror = () => {
      const err = delReq.error ?? new Error('indexedDB.deleteDatabase failed');
      finish({ deleted: false, status: 'ERROR', reason: `PROBE_DELETE_ERROR: ${errorMessage(err)}` });
    };

    delReq.onblocked = () => {
      sawBlocked = true;
      if (settled || blockedTimer !== null) return;
      blockedTimer = setTimeout(() => {
        finish({
          deleted: false,
          status: 'BLOCKED',
          reason: 'PROBE_DELETE_BLOCKED: deleteDatabase blocked by another open connection',
        });
      }, blockedGrace);
    };
  });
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
   * Probes IndexedDB capability honestly, distinguishing API presence, accessibility, writability, and cleanup.
   *
   * Default `'NO_CREATE'` mode NEVER creates `this.databaseName` or object stores and NEVER writes
   * generations, slots, transactions, or probe keys.
   * `'VERIFY_READ_WRITE'` mode uses an internally generated unique isolated probe database under
   * `__idle_fishing_idb_probe__`, strictly refuses arbitrary or pre-existing databases, waits for real
   * `deleteDatabase` completion, and never hides cleanup errors behind fake success.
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
        probeDatabaseName: null,
        createdDatabase: false,
        wroteData: false,
        cleanupSucceeded: 'NOT_APPLICABLE',
        cleanupStatus: 'NOT_APPLICABLE',
        reason: 'INDEXED_DB_UNAVAILABLE',
      };
    }

    let existingDbNames: string[] | null = null;
    let databaseExists: boolean | 'UNKNOWN' = 'UNKNOWN';
    if (typeof idb.databases === 'function') {
      try {
        const list = await idb.databases();
        if (Array.isArray(list)) {
          existingDbNames = list.map((d) => d.name).filter((n): n is string => typeof n === 'string');
          databaseExists = existingDbNames.includes(this.databaseName);
        } else {
          databaseExists = false;
        }
      } catch (err) {
        return {
          available: false,
          apiSupported: true,
          accessible: false,
          writable: 'NOT_PROBED',
          databaseExists: 'UNKNOWN',
          probeDatabaseName: null,
          createdDatabase: false,
          wroteData: false,
          cleanupSucceeded: 'NOT_APPLICABLE',
          cleanupStatus: 'NOT_APPLICABLE',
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
          probeDatabaseName: null,
          createdDatabase: false,
          wroteData: false,
          cleanupSucceeded: 'NOT_APPLICABLE',
          cleanupStatus: 'NOT_APPLICABLE',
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
            probeDatabaseName: null,
            createdDatabase: false,
            wroteData: false,
            cleanupSucceeded: 'NOT_APPLICABLE',
            cleanupStatus: 'NOT_APPLICABLE',
            reason: null,
          };
        } catch (err) {
          return {
            available: false,
            apiSupported: true,
            accessible: false,
            writable: 'NOT_PROBED',
            databaseExists: true,
            probeDatabaseName: null,
            createdDatabase: false,
            wroteData: false,
            cleanupSucceeded: 'NOT_APPLICABLE',
            cleanupStatus: 'NOT_APPLICABLE',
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
        probeDatabaseName: null,
        createdDatabase: false,
        wroteData: false,
        cleanupSucceeded: 'NOT_APPLICABLE',
        cleanupStatus: 'NOT_APPLICABLE',
        reason: null,
      };
    }

    // VERIFY_READ_WRITE mode: require strict isolated probe namespace and refuse pre-existing DBs.
    let probeDbName: string;
    if (options.probeDatabaseName !== undefined) {
      const requested = options.probeDatabaseName;
      if (
        typeof requested !== 'string' ||
        requested === DEFAULT_FORMAL_WEB_IDB_NAME ||
        requested === this.databaseName ||
        !ISOLATED_PROBE_DB_PATTERN.test(requested)
      ) {
        return {
          available: false,
          apiSupported: true,
          accessible: false,
          writable: false,
          databaseExists,
          probeDatabaseName: null,
          createdDatabase: false,
          wroteData: false,
          cleanupSucceeded: 'NOT_APPLICABLE',
          cleanupStatus: 'NOT_APPLICABLE',
          reason: `PROBE_DATABASE_REJECTED_NON_ISOLATED_TARGET: ${String(requested)}`,
        };
      }
      probeDbName = requested;
    } else {
      probeDbName = generateUniqueProbeDatabaseName();
    }

    if (existingDbNames && existingDbNames.includes(probeDbName)) {
      return {
        available: false,
        apiSupported: true,
        accessible: false,
        writable: false,
        databaseExists,
        probeDatabaseName: probeDbName,
        createdDatabase: false,
        wroteData: false,
        cleanupSucceeded: false,
        cleanupStatus: 'SKIPPED_NOT_OWNED',
        reason: `PROBE_TARGET_ALREADY_EXISTS: refusing to touch pre-existing database ${probeDbName}`,
      };
    }

    const opened = await openOwnedNewProbeDb(idb, probeDbName);
    if ('reason' in opened) {
      return {
        available: false,
        apiSupported: true,
        accessible: false,
        writable: false,
        databaseExists,
        probeDatabaseName: probeDbName,
        createdDatabase: false,
        wroteData: false,
        cleanupSucceeded: false,
        cleanupStatus: 'SKIPPED_NOT_OWNED',
        reason: opened.reason,
      };
    }
    const probeDb = (opened as { readonly ok: true; readonly db: IDBDatabase }).db;

    let wroteData = false;
    let rwError: string | null = null;
    try {
      await new Promise<void>((resolve, reject) => {
        let tx: IDBTransaction;
        try {
          tx = probeDb.transaction(FORMAL_WEB_IDB_STORE, 'readwrite');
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
      wroteData = true;
    } catch (err) {
      rwError = errorMessage(err);
    } finally {
      try {
        probeDb.close();
      } catch {
        // ignore close fault
      }
    }

    // Only delete if THIS probe actually created `probeDbName` (guaranteed by openOwnedNewProbeDb).
    const cleanup = await deleteOwnedProbeDatabase(idb, probeDbName, options.cleanupTimeoutMs ?? 250);
    if (rwError !== null) {
      return {
        available: false,
        apiSupported: true,
        accessible: true,
        writable: false,
        databaseExists,
        probeDatabaseName: probeDbName,
        createdDatabase: true,
        wroteData,
        cleanupSucceeded: cleanup.deleted,
        cleanupStatus: cleanup.status,
        reason: cleanup.deleted ? rwError : `${rwError}; cleanup failed: ${cleanup.reason}`,
      };
    }

    if (!cleanup.deleted) {
      return {
        available: false,
        apiSupported: true,
        accessible: true,
        writable: true,
        databaseExists,
        probeDatabaseName: probeDbName,
        createdDatabase: true,
        wroteData: true,
        cleanupSucceeded: false,
        cleanupStatus: cleanup.status,
        reason: cleanup.reason,
      };
    }

    return {
      available: true,
      apiSupported: true,
      accessible: true,
      writable: true,
      databaseExists,
      probeDatabaseName: probeDbName,
      createdDatabase: true,
      wroteData: true,
      cleanupSucceeded: true,
      cleanupStatus: 'DELETED',
      reason: null,
    };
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
