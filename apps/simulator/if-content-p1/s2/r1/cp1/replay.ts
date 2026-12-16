import assert from 'node:assert/strict';
import type { EngineApi, GameState, VersionResolver } from '@idle-fishing/contracts';
import { canonicalHash, firstDifference } from './hash.ts';
import type { AuditIdentity, CandidateRow } from './trace.ts';

export interface ReplaySummary {
  settlements: number;
  checkpoints: number;
  wallMs: number;
  matched: true;
}

export interface ReplayRowSource {
  identity: AuditIdentity;
  rows: readonly Record<string, unknown>[];
}

function matchesIdentity(row: Record<string, unknown>, identity: AuditIdentity): boolean {
  return row.runId === identity.runId && row.side === identity.side &&
    (row.domainKey ?? (row as { domainId?: string }).domainId) === identity.domainKey;
}

/**
 * F04: replay every observed settlement independently with the unwrapped production engine,
 * one settle at a time, reconstructing the exact input from the streamed advance checkpoints.
 * No application, repository or clock is entered; the checkpoint state is re-validated
 * against its recorded canonical hash before every settle.
 */
export function replaySettlements(production: EngineApi, versions: VersionResolver, source: ReplayRowSource,
  limits: { wallMs: number }): ReplaySummary {
  const started = Date.now();
  const checkpoints = source.rows.filter(row => matchesIdentity(row, source.identity) &&
    row.kind === 'advance-checkpoint');
  const settlements = source.rows.filter(row => matchesIdentity(row, source.identity) &&
    row.kind === 'candidate' && (row as CandidateRow).settlement) as unknown as CandidateRow[];
  let replayed = 0;
  for (const checkpoint of checkpoints) {
    const engineCallId = checkpoint.engineCallId as number;
    const inputHash = checkpoint.inputHash as string;
    assert.equal(typeof engineCallId, 'number', 'advance checkpoint has no engine call id');
    assert.equal(typeof inputHash, 'string', 'advance checkpoint has no input hash');
    let state = JSON.parse(checkpoint.inputStateJson as string) as GameState;
    assert.equal(canonicalHash(state), inputHash, 'advance checkpoint state does not reproduce its hash');
    const own = settlements.filter(row => row.engineCallId === engineCallId);
    for (const row of own) {
      assert(Date.now() - started <= limits.wallMs, 'BUDGET_EXCEEDED: settlement replay wall');
      const rowInputHash = row.beforeStateSha256 as string | undefined;
      const rowOutputHash = row.afterStateSha256 as string | undefined;
      assert.equal(typeof rowInputHash, 'string', 'settlement row lost its input hash');
      assert.equal(typeof rowOutputHash, 'string', 'settlement row lost its output hash');
      assert.equal(canonicalHash(state), rowInputHash, 'replay input chain diverged from the observed state');
      const copy = JSON.parse(JSON.stringify(state)) as GameState;
      const result = production.settleAttempt(copy, row.settlement!.attemptId, versions);
      assert.equal(result.ok, true, 'independent production settle failed: ' + JSON.stringify(result));
      if (!result.ok) continue;
      const observed = {
        settlement: row.settlement,
        mustCommit: row.mustCommit,
        baitOverflow: row.baitOverflow,
      };
      const replayedData = {
        settlement: result.data.settlement,
        mustCommit: result.data.mustCommit,
        baitOverflow: result.data.baitOverflow,
      };
      const diff = firstDifference(replayedData, observed);
      assert.equal(diff, undefined, 'replayed settlement #' + replayed + ' differs at ' + JSON.stringify(diff));
      assert.equal(canonicalHash(result.data.state), rowOutputHash,
        'replayed settlement state does not reproduce the observed output hash');
      state = result.data.state as GameState;
      replayed++;
    }
  }
  return { settlements: replayed, checkpoints: checkpoints.length, wallMs: Date.now() - started, matched: true };
}
