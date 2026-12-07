/**
 * Standalone reproduction of the R1-era ledger writer trim used by the
 * historical probes. The comparator is copied verbatim from the approved
 * BE-009 R1 source (gold.ts:58 at 7e97480):
 *   sort by timestamp, then lexicographic entry id; keep the last `max` entries.
 * Business assertions of the probes are unchanged.
 */
export function trimLedger(state, config) {
  const max = config.inventory.maxLedgerEntries;
  state.ledger.sort((a, b) => a.at - b.at || (a.id === b.id ? 0 : a.id < b.id ? -1 : 1));
  if (state.ledger.length > max) state.ledger.splice(0, state.ledger.length - max);
}
