/**
 * FE-UI-001 Checkpoint C-R1 Pure Frontend Offline Report Snapshot & Pagination Helper.
 *
 * Decouples offline report reading position (anchored by report ID) from backend
 * revision-bound opaque pagination cursors (`ReadApi.reports`):
 * - Traverses all report pages via `queryReports` with `limit <= 3` and verbatim opaque
 *   `nextCursor` tokens (never parses, synthesizes, or truncates to `ShellViewState.reports`).
 * - Verifies single-revision consistency, `total` consistency, unique report IDs,
 *   non-empty/non-cyclic cursors, and completeness before publishing a snapshot.
 * - Discards temporary partial results on `STALE_REVISION` or cross-page revision drift
 *   and retries cleanly from page 1 up to a bounded limit.
 * - Binds snapshot readability strictly to verified `persistence.identity` (`generation`/`epoch`)
 *   and safe `runState` so deleted, frozen, or cross-generation data is never exposed.
 */
import type { ErrorCode, Id, Nat, OfflineReport, Page, ReadApi, Result } from '@idle-fishing/contracts';
import { formatErrorCode } from '../../app/ErrorMessages';
import type { ShellViewState } from '../../app/FormalAppController';

export const DEFAULT_REPORT_QUERY_PAGE_LIMIT = 3;
export const DEFAULT_REPORT_DISPLAY_PAGE_SIZE = 3;
export const DEFAULT_REPORT_MAX_STALE_RETRIES = 3;
export const MAX_SAFE_REPORT_SCAN_PAGES = 1000;

export type QueryReportsFn = ReadApi['reports'];

export type ReportScanFailureReason =
  | 'QUERY_ERROR'
  | 'STALE_REVISION'
  | 'INVALID_CURSOR'
  | 'DUPLICATE_CURSOR'
  | 'EMPTY_PAGE_WITH_CURSOR'
  | 'DUPLICATE_ITEM_ID'
  | 'INCONSISTENT_PAGE_TOTAL'
  | 'INCOMPLETE_PAGE_DATA'
  | 'SCAN_PAGE_LIMIT_EXCEEDED';

export interface ReportScanSuccess {
  readonly ok: true;
  readonly revision: Nat;
  readonly total: number;
  readonly items: readonly OfflineReport[];
  readonly pagesRead: number;
  readonly staleRetries: number;
}

export interface ReportScanFailure {
  readonly ok: false;
  readonly reason: ReportScanFailureReason;
  readonly errorCode?: ErrorCode;
  readonly staleRetries: number;
}

export type ReportScanResult = ReportScanSuccess | ReportScanFailure;

export interface CollectReportsOptions {
  readonly pageLimit?: number;
  readonly maxStaleRetries?: number;
  readonly maxScanPages?: number;
  readonly initialFirstPage?: Page<OfflineReport>;
}

export type ReportReadability =
  | {
      readonly readable: true;
      readonly identityKey: string;
      readonly generation: Nat;
      readonly epoch: Id;
    }
  | {
      readonly readable: false;
      readonly reason:
        | 'DESTROYED'
        | 'UNBOUND'
        | 'PRODUCTION_UNBOUND'
        | 'NOT_INITIALIZED'
        | 'DELETED'
        | 'FROZEN'
        | 'INITIALIZING'
        | 'RUN_STATE_NOT_READY'
        | 'MISSING_IDENTITY';
      readonly message: string;
    };

export interface ReportReadingView {
  readonly pageIndex: number;
  readonly totalPages: number;
  readonly pageItems: readonly OfflineReport[];
  readonly itemInPageIndex: number;
  readonly selectedReport: OfflineReport | null;
  readonly selectedReportId: Id | null;
  readonly globalIndex: number;
  readonly wasEvictedFallback: boolean;
}

function isNonNegativeSafeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

export function fingerprintReportList(reports: readonly OfflineReport[]): string {
  return canonicalJson(reports);
}

/**
 * Verifies whether the current `ShellViewState` carries a valid, readable save identity.
 */
export function resolveReadableSaveIdentity(s: ShellViewState): ReportReadability {
  if (s.destroyed) {
    return {
      readable: false,
      reason: 'DESTROYED',
      message: '页面实例已销毁，离线简报已安全停显。',
    };
  }
  if (!s.bound) {
    return {
      readable: false,
      reason: 'UNBOUND',
      message: '应用接口尚未就绪，暂不展示离线简报。',
    };
  }
  if (s.bindingMode === 'PRODUCTION_UNBOUND') {
    return {
      readable: false,
      reason: 'PRODUCTION_UNBOUND',
      message: '正式内容与持久化尚未绑定，离线简报已安全禁显。',
    };
  }
  if (!s.initialized) {
    return {
      readable: false,
      reason: 'NOT_INITIALIZED',
      message: '存档尚未完成初始化，请稍候。',
    };
  }
  if (s.persistence.status === 'DELETED' || s.runState === 'DELETED') {
    return {
      readable: false,
      reason: 'DELETED',
      message: '当前存档已永久删除，旧世代离线简报已清除；请先点击「开始新游戏」建立新世代存档。',
    };
  }
  if (s.persistence.status === 'FROZEN') {
    return {
      readable: false,
      reason: 'FROZEN',
      message: '存档处于异常冻结保护状态，恢复至 READY 前暂不展示离线简报。',
    };
  }
  if (s.persistence.status === 'INITIALIZING' || s.persistence.status !== 'READY') {
    return {
      readable: false,
      reason: 'INITIALIZING',
      message: '存档正在初始化核验中，暂不展示离线简报。',
    };
  }
  if (s.runState !== 'RUNNING') {
    return {
      readable: false,
      reason: 'RUN_STATE_NOT_READY',
      message: `当前运行态（${s.runState}）暂不可稳定读取离线简报，请稍候重试。`,
    };
  }
  const gen = typeof s.persistence.identity?.generation === 'string' ? s.persistence.identity.generation.trim() : '';
  const epoch = typeof s.persistence.identity?.epoch === 'string' ? s.persistence.identity.epoch.trim() : '';
  if (!gen || !epoch) {
    return {
      readable: false,
      reason: 'MISSING_IDENTITY',
      message: '存档世代身份信息不完整，为防跨档泄露已安全禁显离线简报。',
    };
  }
  return {
    readable: true,
    identityKey: JSON.stringify([s.bindingMode, gen, epoch]),
    generation: gen,
    epoch,
  };
}

/**
 * Traverses all pages of `ReadApi.reports` under a single consistent revision.
 * Rejects partial, mixed-revision, cyclic, or anomalous results fail-closed.
 */
export function collectAllOfflineReports(
  queryReports: QueryReportsFn,
  options: CollectReportsOptions = {}
): ReportScanResult {
  const pageLimit = options.pageLimit ?? DEFAULT_REPORT_QUERY_PAGE_LIMIT;
  const maxStaleRetries = options.maxStaleRetries ?? DEFAULT_REPORT_MAX_STALE_RETRIES;
  const maxScanPages = options.maxScanPages ?? MAX_SAFE_REPORT_SCAN_PAGES;

  if (!Number.isSafeInteger(pageLimit) || pageLimit < 1) {
    return {
      ok: false,
      reason: 'QUERY_ERROR',
      errorCode: 'INVALID_ARGUMENT',
      staleRetries: 0,
    };
  }

  let staleRetries = 0;
  let pendingInitialFirstPage = options.initialFirstPage;

  while (true) {
    let cursor: Id | undefined = undefined;
    let pagesRead = 0;
    let expectedRevision: Nat | null = null;
    let expectedTotal = 0;
    const seenCursors = new Set<Id>();
    const seenIds = new Set<Id>();
    const collected: OfflineReport[] = [];
    let restartForStale = false;

    while (true) {
      if (pagesRead >= maxScanPages) {
        return { ok: false, reason: 'SCAN_PAGE_LIMIT_EXCEEDED', staleRetries };
      }

      let res: Result<Page<OfflineReport>>;
      if (pagesRead === 0 && cursor === undefined && pendingInitialFirstPage !== undefined) {
        res = { ok: true, data: pendingInitialFirstPage };
        pendingInitialFirstPage = undefined;
      } else {
        try {
          res = queryReports({
            limit: pageLimit,
            ...(cursor !== undefined ? { cursor } : {}),
          });
        } catch {
          return {
            ok: false,
            reason: 'QUERY_ERROR',
            errorCode: 'NOT_RUNNING',
            staleRetries,
          };
        }
      }

      if (res.ok === false) {
        if (res.error.code === 'STALE_REVISION') {
          if (staleRetries < maxStaleRetries) {
            staleRetries += 1;
            restartForStale = true;
            break;
          }
          return {
            ok: false,
            reason: 'STALE_REVISION',
            errorCode: 'STALE_REVISION',
            staleRetries,
          };
        }
        return {
          ok: false,
          reason: 'QUERY_ERROR',
          errorCode: res.error.code,
          staleRetries,
        };
      }

      pagesRead += 1;
      const page = res.data;
      if (
        !page ||
        !Array.isArray(page.items) ||
        !isNonNegativeSafeInt(page.total) ||
        typeof page.revision !== 'string' ||
        page.revision.length === 0
      ) {
        return { ok: false, reason: 'INCOMPLETE_PAGE_DATA', staleRetries };
      }

      if (expectedRevision === null) {
        expectedRevision = page.revision;
        expectedTotal = page.total;
      } else {
        if (page.revision !== expectedRevision) {
          if (staleRetries < maxStaleRetries) {
            staleRetries += 1;
            restartForStale = true;
            break;
          }
          return {
            ok: false,
            reason: 'STALE_REVISION',
            errorCode: 'STALE_REVISION',
            staleRetries,
          };
        }
        if (page.total !== expectedTotal) {
          return { ok: false, reason: 'INCONSISTENT_PAGE_TOTAL', staleRetries };
        }
      }

      for (const item of page.items) {
        if (!item || typeof item.id !== 'string' || item.id.length === 0 || !item.acc || typeof item.acc !== 'object') {
          return { ok: false, reason: 'INCOMPLETE_PAGE_DATA', staleRetries };
        }
        if (seenIds.has(item.id)) {
          return { ok: false, reason: 'DUPLICATE_ITEM_ID', staleRetries };
        }
        seenIds.add(item.id);
        collected.push(item);
      }

      if (collected.length > expectedTotal) {
        return { ok: false, reason: 'INCONSISTENT_PAGE_TOTAL', staleRetries };
      }

      if (page.nextCursor !== undefined) {
        if (typeof page.nextCursor !== 'string' || page.nextCursor.length === 0) {
          return { ok: false, reason: 'INVALID_CURSOR', staleRetries };
        }
        if (page.items.length === 0) {
          return { ok: false, reason: 'EMPTY_PAGE_WITH_CURSOR', staleRetries };
        }
        if (seenCursors.has(page.nextCursor)) {
          return { ok: false, reason: 'DUPLICATE_CURSOR', staleRetries };
        }
        if (collected.length >= expectedTotal) {
          return { ok: false, reason: 'INCONSISTENT_PAGE_TOTAL', staleRetries };
        }
        seenCursors.add(page.nextCursor);
        cursor = page.nextCursor;
        continue;
      }

      if (collected.length !== expectedTotal) {
        return { ok: false, reason: 'INCOMPLETE_PAGE_DATA', staleRetries };
      }

      return {
        ok: true,
        revision: expectedRevision,
        total: expectedTotal,
        items: collected,
        pagesRead,
        staleRetries,
      };
    }

    if (!restartForStale) {
      return { ok: false, reason: 'INCOMPLETE_PAGE_DATA', staleRetries };
    }
  }
}

/**
 * Resolves the active display page and selected report strictly by `selectedReportId`.
 * Keeps reading position stable when new reports are inserted, and falls back safely
 * if a previously selected report is evicted.
 */
export function resolveReportReadingView(
  items: readonly OfflineReport[],
  selectedReportId: Id | null,
  lastSelectedIndex: number,
  pageSize = DEFAULT_REPORT_DISPLAY_PAGE_SIZE
): ReportReadingView {
  if (items.length === 0) {
    return {
      pageIndex: 0,
      totalPages: 1,
      pageItems: [],
      itemInPageIndex: 0,
      selectedReport: null,
      selectedReportId: null,
      globalIndex: -1,
      wasEvictedFallback: false,
    };
  }

  const safePageSize = Math.max(1, Math.trunc(pageSize));
  const totalPages = Math.max(1, Math.ceil(items.length / safePageSize));

  let globalIndex = selectedReportId !== null ? items.findIndex((r) => r.id === selectedReportId) : -1;
  let wasEvictedFallback = false;
  if (globalIndex < 0) {
    wasEvictedFallback = selectedReportId !== null;
    const clamped = Number.isFinite(lastSelectedIndex) ? Math.trunc(lastSelectedIndex) : 0;
    globalIndex = Math.max(0, Math.min(clamped, items.length - 1));
  }

  const pageIndex = Math.floor(globalIndex / safePageSize);
  const pageStart = pageIndex * safePageSize;
  const pageItems = items.slice(pageStart, pageStart + safePageSize);
  const itemInPageIndex = globalIndex - pageStart;
  const selectedReport = items[globalIndex];

  return {
    pageIndex,
    totalPages,
    pageItems,
    itemInPageIndex,
    selectedReport,
    selectedReportId: selectedReport.id,
    globalIndex,
    wasEvictedFallback,
  };
}

export function formatReportScanFailure(failure: ReportScanFailure): string {
  if (failure.errorCode) {
    return formatErrorCode(failure.errorCode);
  }
  switch (failure.reason) {
    case 'INVALID_CURSOR':
    case 'DUPLICATE_CURSOR':
    case 'EMPTY_PAGE_WITH_CURSOR':
      return '离线报告分页游标异常，已安全中止读取，绝不使用残缺数据。';
    case 'DUPLICATE_ITEM_ID':
    case 'INCONSISTENT_PAGE_TOTAL':
    case 'INCOMPLETE_PAGE_DATA':
    case 'SCAN_PAGE_LIMIT_EXCEEDED':
      return '离线报告分页数据不一致或未读取完整，已安全拒绝部分结果。';
    case 'STALE_REVISION':
      return formatErrorCode('STALE_REVISION');
    case 'QUERY_ERROR':
    default:
      return '暂无法读取完整离线报告，请稍后重试。';
  }
}
