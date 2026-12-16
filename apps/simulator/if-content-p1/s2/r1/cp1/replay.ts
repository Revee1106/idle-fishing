import assert from 'node:assert/strict';
import type { EngineApi, GameState, VersionResolver } from '@idle-fishing/contracts';
import { canonicalHash, firstDifference } from './hash.ts';
import { forEachJsonlRow } from './trace.ts';
import type { AuditIdentity, CandidateRow } from './trace.ts';

export interface ReplaySummary {
  settlements: number;
  checkpoints: number;
  wallMs: number;
  matched: true;
}

/**
 * R2/F04: replay every observed settlement independently, each from its OWN immutable pre-settle
 * input snapshot captured at the real settlement boundary. Intermediate progression between two
 * settlements (wait, fight, replenishment) is therefore irrelevant: the input is not reconstructed
 * from the previous output. The disk trace is streamed; nothing is accumulated in memory.
 */
export async function replaySettlements(production: EngineApi, versions: VersionResolver,
  source: { identity: AuditIdentity; path: string }, limits: { wallMs: number }): Promise<ReplaySummary> {
  const started = Date.now();
  let checkpoints = 0;
  let replayed = 0;
  const seenAttempts = new Set<string>();
  const matches = (raw: Record<string, unknown>) => {
    const runId = raw.runId as string | undefined;
    const side = raw.side as string | undefined;
    const domainKey = (raw.domainKey as string | undefined) ?? (raw as { domainId?: string }).domainId;
    return runId === source.identity.runId && side === source.identity.side && domainKey === source.identity.domainKey;
  };
  // First bounded pass: the set of real engine-call ids (advance checkpoints) of this domain.
  const checkpointIds = new Set<number>();
  await forEachJsonlRow(source.path, raw => {
    if (!matches(raw) || raw.kind !== 'advance-checkpoint') return;
    assert.equal(typeof raw.engineCallId, 'number', 'advance checkpoint has no engine call id');
    checkpointIds.add(raw.engineCallId as number);
    checkpoints++;
  });
  // Second pass: every settlement must belong to a real checkpoint id and its own input snapshot.
  await forEachJsonlRow(source.path, raw => {
    if (!matches(raw) || raw.kind !== 'candidate') return;
    const row = raw as unknown as CandidateRow;
    if (!row.settlement) return;
    assert(Date.now() - started <= limits.wallMs, 'BUDGET_EXCEEDED: settlement replay wall');
    const attemptId = row.settlement.attemptId;
    assert.equal(typeof row.engineCallId, 'number', 'settlement row has no engine call id');
    assert(checkpointIds.has(row.engineCallId as number),
      'orphan settlement: engine call id ' + row.engineCallId + ' has no advance checkpoint');
    assert(!seenAttempts.has(attemptId), 'duplicate settlement row for attempt ' + attemptId + ' in replay');
    seenAttempts.add(attemptId);
    const snapshotJson = row.settleInput?.snapshotJson;
    assert.equal(typeof snapshotJson, 'string', 'settlement row lacks its immutable input snapshot');
    const input = JSON.parse(snapshotJson as string) as GameState;
    const rowInputHash = row.beforeStateSha256 as string | undefined;
    const rowOutputHash = row.afterStateSha256 as string | undefined;
    assert.equal(typeof rowInputHash, 'string', 'settlement row lost its input hash');
    assert.equal(typeof rowOutputHash, 'string', 'settlement row lost its output hash');
    assert.equal(canonicalHash(input), rowInputHash, 'settlement snapshot does not reproduce the observed input hash');
    const copy = JSON.parse(JSON.stringify(input)) as GameState;
    const result = production.settleAttempt(copy, attemptId, versions);
    assert.equal(result.ok, true, 'independent production settle failed: ' + JSON.stringify(result));
    if (!result.ok) return;
    const observed = { settlement: row.settlement, mustCommit: row.mustCommit, baitOverflow: row.baitOverflow };
    const replayedData = {
      settlement: result.data.settlement, mustCommit: result.data.mustCommit, baitOverflow: result.data.baitOverflow,
    };
    const diff = firstDifference(replayedData, observed);
    assert.equal(diff, undefined, 'replayed settlement #' + replayed + ' differs at ' + JSON.stringify(diff));
    assert.equal(canonicalHash(result.data.state), rowOutputHash,
      'replayed settlement state does not reproduce the observed output hash');
    replayed++;
  });
  return { settlements: replayed, checkpoints, wallMs: Date.now() - started, matched: true };
}
