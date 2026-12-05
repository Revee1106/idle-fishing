import type { CatchArchive, ConfigSnapshot, GameState, Id } from '@idle-fishing/contracts';
import { trimLedger, trimSettlements } from '@idle-fishing/game-core/engine';

export interface ArchiveReferences {
  /** Archive ids referenced by held fish, record history, discoveries, reports and offline sessions. */
  readonly keep: Set<Id>;
  /** Captured fish ids referenced by records, statistics, settlements, ledgers and receipts. */
  readonly fishReferences: Set<Id>;
}

/** Reference sets shared by trimming and the adjacent-transaction archive guard. */
export function archiveReferences(
  state: GameState, reports: GameState['reports'] = state.reports,
): ArchiveReferences {
  const keep = new Set([
    ...Object.values(state.fish).map(fish => fish.archiveId),
    ...state.recordHistory.map(record => record.archiveId),
    ...Object.values(state.discoveryLog).flatMap(log => log.archiveId === undefined ? [] : [log.archiveId]),
    ...Object.values(reports).flatMap(report => report.acc.highlightArchiveIds),
    ...(state.offline?.acc.highlightArchiveIds ?? []),
  ]);
  const fishReferences = new Set([
    ...Object.values(state.records).flatMap(record => [record.minFishId, record.maxFishId]),
    ...Object.values(state.stats.bySpecies).map(stats => stats.firstFishId),
    ...Object.values(state.stats.byRegionSpecies).map(stats => stats.firstFishId),
    ...state.recentSettlements.flatMap(settlement => settlement.fishId === undefined ? [] : [settlement.fishId]),
    ...state.ledger.flatMap(entry => entry.reason === 'AUTO_SALE' ? [entry.autoSale.fishId] : []),
    ...(state.lastCommandReceipt?.reply.ok ? state.lastCommandReceipt.reply.data.fishIds : []),
  ]);
  return { keep, fishReferences };
}

/**
 * A missing association field means the historical link is unknown and the
 * archive is preserved; only confirmed empty associations may be trimmed.
 */
export function archiveProtected(
  state: GameState, archive: CatchArchive, references: ArchiveReferences = archiveReferences(state),
): boolean {
  if (references.keep.has(archive.id) || references.fishReferences.has(archive.fish.id)) return true;
  if (Object.values(archive.flags).some(Boolean)) return true;
  if (archive.importantEventIds === undefined || archive.importantEventIds.length > 0) return true;
  if (archive.acquiredSpecialRodIds === undefined || archive.acquiredSpecialRodIds.length > 0) return true;
  return false;
}

export function trimSaveHistory(state: GameState, config: ConfigSnapshot): void {
  trimLedger(state, config);
  trimSettlements(state, config);

  const request = state.ads.request;
  const activeReport = request?.target.kind === 'GOLD' && ['CREATED', 'SHOWING', 'COMPLETED'].includes(request.status)
    ? request.target.reportId : undefined;
  const closed = Object.values(state.reports)
    .filter(report => report.id !== activeReport && (report.adClaimed || report.claimExpiresAt <= state.cursorMs))
    .sort((a, b) => b.endedAt - a.endedAt || (a.id < b.id ? 1 : a.id === b.id ? 0 : -1));
  for (const report of closed.slice(config.inventory.maxClosedReports)) delete state.reports[report.id];

  const references = archiveReferences(state);
  for (const [id, archive] of Object.entries(state.archives)) {
    if (!archiveProtected(state, archive, references)) delete state.archives[id];
  }
}
