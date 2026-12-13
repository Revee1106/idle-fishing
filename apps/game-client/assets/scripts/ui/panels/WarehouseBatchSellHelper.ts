/**
 * FE-UI-001 Checkpoint B-R1 Pure Frontend Multi-Page Warehouse Batch Sell Helper.
 *
 * Strictly consumes public `ReadApi.fish()` pagination contracts using opaque `nextCursor`
 * strings verbatim:
 * - Traverses ALL `WAREHOUSE` + `COMMON` pages under a single consistent revision.
 * - Discards temporary page state and restarts from page 1 (bounded retries) on `STALE_REVISION`
 *   or cross-page revision drift without ever mixing revisions or returning partial results.
 * - Rejects anomalous/incomplete pagination (cyclic/duplicate/empty cursors, duplicate IDs,
 *   empty pages with cursor, mismatched or short totals) fail-closed.
 * - Preserves manual/policy/variant/location exclusions and snapshots confirmed batches for
 *   strict pre-dispatch re-verification.
 */
import type { ErrorCode, Id, Nat, Page, PublicFish, ReadApi, Result } from '@idle-fishing/contracts';
import { formatErrorCode } from '../../app/ErrorMessages';

export const DEFAULT_BATCH_QUERY_PAGE_LIMIT = 20;
export const DEFAULT_MAX_STALE_REVISION_RETRIES = 3;
const MAX_SAFE_SCAN_PAGES = 1000;

export type QueryFishFn = ReadApi['fish'];

export type BatchScanFailureReason =
  | 'QUERY_ERROR'
  | 'STALE_REVISION'
  | 'INVALID_CURSOR'
  | 'DUPLICATE_CURSOR'
  | 'EMPTY_PAGE_WITH_CURSOR'
  | 'DUPLICATE_ITEM_ID'
  | 'INCONSISTENT_PAGE_TOTAL'
  | 'INCOMPLETE_PAGE_DATA'
  | 'SCAN_PAGE_LIMIT_EXCEEDED';

export interface CommonWarehouseScanSuccess {
  readonly ok: true;
  readonly revision: Nat;
  readonly totalCommonWarehouse: number;
  readonly pagesRead: number;
  readonly staleRetries: number;
  readonly allById: ReadonlyMap<Id, PublicFish>;
  readonly eligibleById: ReadonlyMap<Id, PublicFish>;
  readonly eligibleList: readonly PublicFish[];
}

export interface CommonWarehouseScanFailure {
  readonly ok: false;
  readonly reason: BatchScanFailureReason;
  readonly errorCode?: ErrorCode;
  readonly staleRetries: number;
}

export type CommonWarehouseScanResult = CommonWarehouseScanSuccess | CommonWarehouseScanFailure;

export interface CollectCommonWarehouseOptions {
  readonly pageLimit?: number;
  readonly maxStaleRetries?: number;
}

export interface ConfirmedBatchSnapshot {
  readonly confirmedIds: readonly Id[];
  readonly confirmedPricesById: ReadonlyMap<Id, Nat>;
  readonly confirmedTotalGold: Nat;
}

export type ConfirmedBatchVerification =
  | {
      readonly status: 'MATCHED';
      readonly fishIds: readonly Id[];
      readonly totalGold: Nat;
    }
  | {
      readonly status: 'CHANGED';
      readonly remainingEligible: readonly PublicFish[];
      readonly removedCount: number;
      readonly priceChangedCount: number;
      readonly remainingTotalGold: Nat;
    };

/**
 * Pure public-field eligibility check (BR1-01 / BR1-04):
 * warehouse ownership, manually unlocked, not policy-protected, normal color.
 * Species rarity comes strictly from the public query filter (never weight grade).
 */
export function isBatchSellEligibleFish(fish: PublicFish): boolean {
  return fish.owner.kind === 'WAREHOUSE' && !fish.manualLocked && !fish.protected && fish.colorId === 'normal';
}

export function sumFishSaleGold(fishList: readonly PublicFish[]): Nat {
  let sum = 0n;
  for (const fish of fishList) {
    sum += BigInt(fish.saleGold);
  }
  return sum.toString();
}

function isNonNegativeSafeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function collectAllCommonWarehouseFish(
  queryFish: QueryFishFn,
  options: CollectCommonWarehouseOptions = {}
): CommonWarehouseScanResult {
  const pageLimit = options.pageLimit ?? DEFAULT_BATCH_QUERY_PAGE_LIMIT;
  const maxStaleRetries = options.maxStaleRetries ?? DEFAULT_MAX_STALE_REVISION_RETRIES;

  if (!Number.isSafeInteger(pageLimit) || pageLimit < 1) {
    return {
      ok: false,
      reason: 'QUERY_ERROR',
      errorCode: 'INVALID_ARGUMENT',
      staleRetries: 0,
    };
  }

  let staleRetries = 0;

  while (true) {
    let cursor: Id | undefined = undefined;
    let pagesRead = 0;
    let expectedRevision: Nat | null = null;
    let expectedTotal = 0;
    const seenCursors = new Set<Id>();
    const allById = new Map<Id, PublicFish>();
    const eligibleById = new Map<Id, PublicFish>();
    const eligibleList: PublicFish[] = [];
    let restartForStale = false;

    while (true) {
      if (pagesRead >= MAX_SAFE_SCAN_PAGES) {
        return { ok: false, reason: 'SCAN_PAGE_LIMIT_EXCEEDED', staleRetries };
      }

      const res: Result<Page<PublicFish>> = queryFish({
        owner: { kind: 'WAREHOUSE' },
        rarity: 'COMMON',
        limit: pageLimit,
        sort: 'TIME_DESC',
        ...(cursor !== undefined ? { cursor } : {}),
      });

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
          // Mixed revision across pages: discard all temporary results and restart cleanly from page 1.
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
        if (!item || typeof item.id !== 'string' || item.id.length === 0) {
          return { ok: false, reason: 'INCOMPLETE_PAGE_DATA', staleRetries };
        }
        if (allById.has(item.id)) {
          return { ok: false, reason: 'DUPLICATE_ITEM_ID', staleRetries };
        }
        allById.set(item.id, item);
        if (isBatchSellEligibleFish(item)) {
          eligibleById.set(item.id, item);
          eligibleList.push(item);
        }
      }

      if (allById.size > expectedTotal) {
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
        if (allById.size >= expectedTotal) {
          return { ok: false, reason: 'INCONSISTENT_PAGE_TOTAL', staleRetries };
        }
        seenCursors.add(page.nextCursor);
        cursor = page.nextCursor;
        continue;
      }

      if (allById.size !== expectedTotal) {
        return { ok: false, reason: 'INCOMPLETE_PAGE_DATA', staleRetries };
      }

      return {
        ok: true,
        revision: expectedRevision,
        totalCommonWarehouse: expectedTotal,
        pagesRead,
        staleRetries,
        allById,
        eligibleById,
        eligibleList,
      };
    }

    if (!restartForStale) {
      return { ok: false, reason: 'INCOMPLETE_PAGE_DATA', staleRetries };
    }
  }
}

/**
 * Intersects previously selected IDs with the latest complete warehouse scan.
 * Never auto-adds newly caught fish outside `selectedIds`.
 */
export function verifyBatchSelectionAgainstScan(
  selectedIds: readonly Id[],
  scan: CommonWarehouseScanSuccess
): {
  readonly verified: readonly PublicFish[];
  readonly removedCount: number;
  readonly totalGold: Nat;
} {
  const seen = new Set<Id>();
  const verified: PublicFish[] = [];
  let removedCount = 0;

  for (const id of selectedIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const live = scan.eligibleById.get(id);
    if (live) {
      verified.push(live);
    } else {
      removedCount += 1;
    }
  }

  return {
    verified,
    removedCount,
    totalGold: sumFishSaleGold(verified),
  };
}

export function createConfirmedBatchSnapshot(verified: readonly PublicFish[]): ConfirmedBatchSnapshot {
  const confirmedIds: Id[] = [];
  const confirmedPricesById = new Map<Id, Nat>();
  for (const fish of verified) {
    confirmedIds.push(fish.id);
    confirmedPricesById.set(fish.id, fish.saleGold);
  }
  return {
    confirmedIds,
    confirmedPricesById,
    confirmedTotalGold: sumFishSaleGold(verified),
  };
}

/**
 * Verifies just before `SELL_FISH` dispatch that every confirmed fish is still
 * eligible and carries the exact confirmed quote, without adding new fish.
 */
export function verifyConfirmedBatchSnapshot(
  snapshot: ConfirmedBatchSnapshot,
  finalScan: CommonWarehouseScanSuccess
): ConfirmedBatchVerification {
  const remainingEligible: PublicFish[] = [];
  let removedCount = 0;
  let priceChangedCount = 0;

  for (const id of snapshot.confirmedIds) {
    const live = finalScan.eligibleById.get(id);
    if (!live) {
      removedCount += 1;
      continue;
    }
    remainingEligible.push(live);
    if (live.saleGold !== snapshot.confirmedPricesById.get(id)) {
      priceChangedCount += 1;
    }
  }

  const remainingTotalGold = sumFishSaleGold(remainingEligible);
  if (
    removedCount > 0 ||
    priceChangedCount > 0 ||
    remainingEligible.length !== snapshot.confirmedIds.length ||
    remainingTotalGold !== snapshot.confirmedTotalGold
  ) {
    return {
      status: 'CHANGED',
      remainingEligible,
      removedCount,
      priceChangedCount,
      remainingTotalGold,
    };
  }

  return {
    status: 'MATCHED',
    fishIds: snapshot.confirmedIds,
    totalGold: remainingTotalGold,
  };
}

export function formatBatchScanFailure(failure: CommonWarehouseScanFailure): string {
  if (failure.errorCode) {
    return formatErrorCode(failure.errorCode);
  }
  switch (failure.reason) {
    case 'INVALID_CURSOR':
    case 'DUPLICATE_CURSOR':
    case 'EMPTY_PAGE_WITH_CURSOR':
      return '鱼护分页游标异常，为避免漏选或重复，已安全中止操作，请重试。';
    case 'DUPLICATE_ITEM_ID':
    case 'INCONSISTENT_PAGE_TOTAL':
    case 'INCOMPLETE_PAGE_DATA':
    case 'SCAN_PAGE_LIMIT_EXCEEDED':
      return '鱼护分页数据不完整或状态正在变化，已安全中止操作，请刷新后再试。';
    case 'STALE_REVISION':
      return formatErrorCode('STALE_REVISION');
    case 'QUERY_ERROR':
    default:
      return '暂无法读取完整鱼护分页数据，请稍后再试。';
  }
}
