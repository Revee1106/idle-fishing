/**
 * FE-003-B Formal WeChat Mini Game FilePort strictly conforming to BE-009 `@idle-fishing/contracts` FilePort.
 *
 * Guarantees:
 * - Zero `@idle-fishing/game-core` imports, zero `testing/` imports, zero S0 tx/history metadata helpers.
 * - Zero constructor-side disk writes or `mkdirSync` calls (avoids pre-lock / pre-init side effects).
 * - Sandboxed strictly inside `${wx.env.USER_DATA_PATH}/${namespaceDir}/` (isolated from S0 `idle_fishing/`).
 * - `read()` returns `null` ONLY when FS is confirmed healthy and target file does not exist (ENOENT).
 * - Missing `wx.getFileSystemManager` / `USER_DATA_PATH` / required FS methods or any IO/permission error
 *   throws `PlatformFileIoError`, never misclassifying storage unavailability as EMPTY.
 */
import type { FilePort, Id } from '@idle-fishing/contracts';
import {
  PlatformFileIoError,
  sanitizeRelativeListDir,
  sanitizeRelativeStoragePath,
  sanitizeStorageDomain,
} from './PlatformTypes';

export const DEFAULT_FORMAL_WECHAT_SAVE_DIR = 'idle_fishing_prod_v1';

interface WxFileSystemManager {
  accessSync(path: string): void;
  mkdirSync(dirPath: string, recursive?: boolean): void;
  readFileSync(filePath: string, encoding?: string): string | ArrayBuffer;
  writeFileSync(filePath: string, data: string, encoding?: string): void;
  unlinkSync(filePath: string): void;
  readdirSync(dirPath: string): string[];
}

interface WxMiniGameGlobal {
  env?: { USER_DATA_PATH?: string };
  getFileSystemManager?: () => WxFileSystemManager;
}

const REQUIRED_WX_FS_METHODS: readonly (keyof WxFileSystemManager)[] = [
  'accessSync',
  'mkdirSync',
  'readFileSync',
  'writeFileSync',
  'unlinkSync',
  'readdirSync',
];

function extractErrText(err: unknown): string {
  if (err && typeof err === 'object') {
    const obj = err as { errMsg?: unknown; message?: unknown };
    if (typeof obj.errMsg === 'string') return obj.errMsg;
    if (typeof obj.message === 'string') return obj.message;
  }
  return String(err);
}

function isTrustedTargetMissingError(err: unknown): boolean {
  if (err && typeof err === 'object') {
    const code = (err as { code?: unknown }).code;
    if (code === 'ENOENT') return true;
  }
  const text = extractErrText(err).trim();
  // Accept ONLY explicit POSIX/WeChat target-file-missing messages ("no such file or directory" / ENOENT),
  // never broad "not found" / "not exist" phrases that could swallow service/API/permission/device errors.
  return /^(?:(?:readFileSync|unlinkSync|accessSync|readdirSync|statSync):fail(?:\s*[:,]?\s*))?(?:ENOENT:\s*)?no such file or directory(?:$|[\s,:])/i.test(
    text
  );
}

function isQuotaError(err: unknown): boolean {
  return /quota|exceeded|maximum size|no space/i.test(extractErrText(err));
}

export interface WeChatFsFilePortOptions {
  readonly namespaceDir?: string;
}

export class WeChatFsFilePort implements FilePort {
  readonly namespaceDir: string;

  constructor(options: WeChatFsFilePortOptions = {}) {
    this.namespaceDir = sanitizeStorageDomain(options.namespaceDir ?? DEFAULT_FORMAL_WECHAT_SAVE_DIR);
  }

  static probeCapability(): { available: boolean; reason: string | null } {
    const wxObj = (globalThis as { wx?: WxMiniGameGlobal }).wx;
    if (!wxObj || typeof wxObj !== 'object') {
      return { available: false, reason: 'wx global is unavailable' };
    }
    if (typeof wxObj.getFileSystemManager !== 'function') {
      return { available: false, reason: 'wx.getFileSystemManager is missing' };
    }
    if (!wxObj.env?.USER_DATA_PATH || typeof wxObj.env.USER_DATA_PATH !== 'string') {
      return { available: false, reason: 'wx.env.USER_DATA_PATH is missing' };
    }
    let fsm: WxFileSystemManager;
    try {
      fsm = wxObj.getFileSystemManager();
    } catch (err) {
      return { available: false, reason: `wx.getFileSystemManager() threw: ${extractErrText(err)}` };
    }
    if (!fsm || typeof fsm !== 'object') {
      return { available: false, reason: 'wx.getFileSystemManager() returned invalid object' };
    }
    for (const method of REQUIRED_WX_FS_METHODS) {
      if (typeof fsm[method] !== 'function') {
        return { available: false, reason: `wx FileSystemManager missing method: ${method}` };
      }
    }
    try {
      fsm.accessSync(wxObj.env.USER_DATA_PATH);
    } catch (err) {
      return { available: false, reason: `USER_DATA_PATH inaccessible: ${extractErrText(err)}` };
    }
    return { available: true, reason: null };
  }

  private resolveHealthyFs(relPath: string): { fs: WxFileSystemManager; rootDir: string } {
    const wxObj = (globalThis as { wx?: WxMiniGameGlobal }).wx;
    const cap = WeChatFsFilePort.probeCapability();
    if (!cap.available || !wxObj?.getFileSystemManager || !wxObj.env?.USER_DATA_PATH) {
      throw new PlatformFileIoError('STORAGE_UNAVAILABLE', relPath, cap.reason ?? 'WeChat FileSystem unavailable');
    }
    const fs = wxObj.getFileSystemManager();
    const base = wxObj.env.USER_DATA_PATH.replace(/\/+$/, '');
    return { fs, rootDir: `${base}/${this.namespaceDir}` };
  }

  private ensureRootDir(fs: WxFileSystemManager, rootDir: string): void {
    try {
      fs.accessSync(rootDir);
    } catch (accessErr) {
      if (!isTrustedTargetMissingError(accessErr)) {
        throw new PlatformFileIoError('ACCESS_IO_ERROR', this.namespaceDir, extractErrText(accessErr));
      }
      try {
        fs.mkdirSync(rootDir, true);
      } catch (mkdirErr) {
        if (!/file already exists|eexist/i.test(extractErrText(mkdirErr))) {
          throw new PlatformFileIoError('MKDIR_FAILED', this.namespaceDir, extractErrText(mkdirErr));
        }
      }
    }
  }

  async read(relPath: Id): Promise<string | null> {
    const clean = sanitizeRelativeStoragePath(relPath);
    const { fs, rootDir } = this.resolveHealthyFs(clean);
    const full = `${rootDir}/${clean}`;
    try {
      const content = fs.readFileSync(full, 'utf8');
      if (typeof content !== 'string') {
        throw new PlatformFileIoError('READ_TYPE_ERROR', clean, 'Expected UTF-8 string from readFileSync');
      }
      return content;
    } catch (err) {
      if (err instanceof PlatformFileIoError) throw err;
      if (isTrustedTargetMissingError(err)) return null;
      throw new PlatformFileIoError('READ_IO_ERROR', clean, extractErrText(err));
    }
  }

  async write(relPath: Id, text: string): Promise<void> {
    const clean = sanitizeRelativeStoragePath(relPath);
    if (typeof text !== 'string') {
      throw new PlatformFileIoError('INVALID_ARGUMENT', clean, 'FilePort.write requires string text');
    }
    const { fs, rootDir } = this.resolveHealthyFs(clean);
    this.ensureRootDir(fs, rootDir);
    const full = `${rootDir}/${clean}`;
    try {
      fs.writeFileSync(full, text, 'utf8');
    } catch (err) {
      throw new PlatformFileIoError(
        isQuotaError(err) ? 'QUOTA_EXCEEDED' : 'WRITE_IO_ERROR',
        clean,
        extractErrText(err)
      );
    }
  }

  async remove(relPath: Id): Promise<void> {
    const clean = sanitizeRelativeStoragePath(relPath);
    const { fs, rootDir } = this.resolveHealthyFs(clean);
    const full = `${rootDir}/${clean}`;
    try {
      fs.unlinkSync(full);
    } catch (err) {
      if (isTrustedTargetMissingError(err)) return;
      throw new PlatformFileIoError('REMOVE_IO_ERROR', clean, extractErrText(err));
    }
  }

  async list(dir: Id = ''): Promise<Id[]> {
    sanitizeRelativeListDir(dir);
    const { fs, rootDir } = this.resolveHealthyFs('.');
    try {
      const entries = fs.readdirSync(rootDir);
      const out = entries.filter(
        (e) => typeof e === 'string' && e.length > 0 && e !== '.' && e !== '..' && !e.includes('/') && !e.includes('\\')
      );
      out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      return out;
    } catch (err) {
      if (isTrustedTargetMissingError(err)) return [];
      throw new PlatformFileIoError('LIST_IO_ERROR', '.', extractErrText(err));
    }
  }
}
