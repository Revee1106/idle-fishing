import type { ConfigSnapshot, GameState } from '@idle-fishing/contracts';
import { trimLedger, trimSettlements } from '@idle-fishing/game-core/engine';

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

  const keep = new Set([
    ...Object.values(state.fish).map(fish => fish.archiveId),
    ...state.recordHistory.map(record => record.archiveId),
    ...Object.values(state.discoveryLog).flatMap(log => log.archiveId === undefined ? [] : [log.archiveId]),
    ...Object.values(state.reports).flatMap(report => report.acc.highlightArchiveIds),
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
  for (const [id, archive] of Object.entries(state.archives)) {
    if (keep.has(id) || fishReferences.has(archive.fish.id) || Object.values(archive.flags).some(Boolean)) continue;
    // A missing field means the historical association is unknown, so it is
    // preserved; only a confirmed empty association may be trimmed (C03).
    if (archive.importantEventIds === undefined || archive.importantEventIds.length > 0) continue;
    delete state.archives[id];
  }
}
