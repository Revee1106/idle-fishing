/**
 * IF-WX-PLAYABLE-V1 process-private in-memory FilePort for the WeChat DevTools session.
 *
 * Isolation guarantee:
 * - Storage lives ONLY in a per-session in-memory Map owned by this instance.
 * - Never touches wx.* filesystem / storage, localStorage, IndexedDB, or any formal/legacy domain.
 * - Preserves FilePort read/write/remove/list semantics and read-back/error rejection semantics
 *   expected by the frozen BE-009 ThreeSlotSaveRepository (three-slot repository logic is reused,
 *   never reimplemented here).
 * - dispose() destroys all session data; any later operation is rejected (fail closed).
 */
import type { FilePort } from '@idle-fishing/contracts';

export interface SessionFilePortStats {
  readonly sessionId: string;
  readonly disposed: boolean;
  readonly fileCount: number;
  readonly reads: number;
  readonly writes: number;
  readonly removes: number;
  readonly lists: number;
}

export interface SessionFilePortOptions {
  readonly sessionId: string;
}

const SAFE_FLAT_NAME = /^[A-Za-z0-9._-]+$/;

function validateFlatFilePath(relPath: unknown): string {
  if (
    typeof relPath !== 'string' ||
    relPath.length === 0 ||
    relPath === '.' ||
    relPath === '..' ||
    relPath.includes('..') ||
    relPath.includes('/') ||
    relPath.includes('\\') ||
    /\s/.test(relPath) ||
    !SAFE_FLAT_NAME.test(relPath)
  ) {
    throw new Error(`SESSION_FILE_PORT_INVALID_PATH:${String(relPath)}`);
  }
  return relPath;
}

export class SessionFilePort implements FilePort {
  readonly kind = 'SESSION_PRIVATE_MEMORY' as const;
  readonly sessionId: string;

  private readonly files = new Map<string, string>();
  private disposed = false;
  private reads = 0;
  private writes = 0;
  private removes = 0;
  private lists = 0;

  constructor(options: SessionFilePortOptions) {
    if (!options || typeof options.sessionId !== 'string' || options.sessionId.length === 0) {
      throw new Error('SESSION_FILE_PORT_SESSION_ID_REQUIRED');
    }
    this.sessionId = options.sessionId;
  }

  private assertAlive(operation: string): void {
    if (this.disposed) {
      throw new Error(`SESSION_FILE_PORT_DISPOSED:${operation}`);
    }
  }

  async read(path: string): Promise<string | null> {
    this.assertAlive('read');
    const target = validateFlatFilePath(path);
    this.reads += 1;
    const value = this.files.get(target);
    return value === undefined ? null : value;
  }

  async write(path: string, text: string): Promise<void> {
    this.assertAlive('write');
    const target = validateFlatFilePath(path);
    if (typeof text !== 'string') {
      throw new Error(`SESSION_FILE_PORT_INVALID_TEXT:${target}`);
    }
    this.writes += 1;
    this.files.set(target, text);
  }

  async remove(path: string): Promise<void> {
    this.assertAlive('remove');
    const target = validateFlatFilePath(path);
    this.removes += 1;
    this.files.delete(target);
  }

  async list(dir = ''): Promise<string[]> {
    this.assertAlive('list');
    if (dir !== '' && dir !== '.') {
      throw new Error(`SESSION_FILE_PORT_INVALID_LIST_DIR:${String(dir)}`);
    }
    this.lists += 1;
    return Array.from(this.files.keys()).sort();
  }

  dispose(): void {
    if (this.disposed) return;
    this.files.clear();
    this.disposed = true;
  }

  isDisposed(): boolean {
    return this.disposed;
  }

  getStats(): SessionFilePortStats {
    return {
      sessionId: this.sessionId,
      disposed: this.disposed,
      fileCount: this.files.size,
      reads: this.reads,
      writes: this.writes,
      removes: this.removes,
      lists: this.lists,
    };
  }
}
