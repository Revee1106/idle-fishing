import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import type { EngineApi, GameState, VersionResolver } from '@idle-fishing/contracts';
import { canonicalHash, firstDifference } from './hash.ts';
import type { AdvanceLogEntry, SerializedContext } from './pair.ts';
import type { AuditIdentity, CandidateRow } from './trace.ts';

export interface ShadowSlice {
  inputState: GameState;
  target: number;
  outputState: GameState;
  context: SerializedContext;
  eventsBefore: number;
  eventsAfter: number;
}

export interface ShadowResult {
  matched: boolean;
  nodes: number;
  calls: number;
  settlements: number;
  entries: number;
  revisionDelta: number;
  wallMs: number;
  virtualMs: number;
  stateMatch: boolean;
  settlementMatch: boolean;
  entryMatch: boolean;
}

export interface ShadowLimits {
  virtualMs: number;
  nodes: number;
  wallMs: number;
  calls: number;
}

/**
 * F04: rebuild one real offline slice with the unwrapped production engine and
 * maxNodes=1 micro-advances. The loop never passes the original slice cursor and
 * never starts an extra attempt outside the original start semantics. Only the
 * logical stateRevision may differ; every settlement and every cash entry
 * (including non-settlement replenishment) must match in order.
 */
export function runShadow(production: EngineApi, versions: VersionResolver, slice: ShadowSlice,
  obsRows: readonly Record<string, unknown>[], identity: AuditIdentity, limits: ShadowLimits): ShadowResult {
  const started = Date.now();
  const settlements: unknown[] = [];
  const entries: unknown[] = [];
  let current = slice.inputState as GameState;
  let nodes = 0;
  let calls = 0;
  const expectedSettlements = obsRows.filter(row => row.runId === identity.runId && row.side === identity.side &&
    (row.domainKey ?? (row as { domainId?: string }).domainId) === identity.domainKey &&
    row.kind === 'candidate' && (row as CandidateRow).settlement &&
    typeof row.event === 'number' && row.event > slice.eventsBefore && row.event <= slice.eventsAfter)
    .map(row => ({ attemptId: (row as CandidateRow).settlement!.attemptId, settlement: (row as CandidateRow).settlement }));
  const expectedEntries = obsRows.filter(row => row.runId === identity.runId && row.side === identity.side &&
    (row.domainKey ?? (row as { domainId?: string }).domainId) === identity.domainKey &&
    row.kind === 'candidate' && typeof row.event === 'number' &&
    row.event > slice.eventsBefore && row.event <= slice.eventsAfter)
    .flatMap(row => (row as CandidateRow).entries);
  const context = {
    mode: slice.context.mode,
    versions,
    maxNodes: 1,
    allowStartAtTarget: slice.context.allowStartAtTarget ?? false,
    ...(slice.context.deadline === undefined ? {} : { deadline: slice.context.deadline }),
  };
  while (current.cursorMs < slice.outputState.cursorMs) {
    // R2: check the remaining call budget BEFORE invoking; at exactly the cap no further call runs.
    assert(calls < limits.calls, 'BUDGET_EXCEEDED: shadow node call budget');
    assert(nodes <= limits.nodes, 'BUDGET_EXCEEDED: shadow processed node budget');
    assert(performance.now() - started <= limits.wallMs, 'BUDGET_EXCEEDED: shadow wall budget');
    assert(slice.outputState.cursorMs - slice.inputState.cursorMs <= limits.virtualMs,
      'BUDGET_EXCEEDED: shadow virtual span budget');
    const before = current;
    const result = production.advanceUntil(before, slice.target, context);
    assert(result.ok, 'shadow advance failed: ' + JSON.stringify(result));
    if (!result.ok) break;
    calls++;
    nodes += result.data.processedNodes;
    const next = result.data.state as GameState;
    const progressed = next.cursorMs > before.cursorMs || canonicalHash(next) !== canonicalHash(before);
    assert(progressed, 'shadow micro-advance made no legal progress');
    assert(next.cursorMs <= slice.outputState.cursorMs, 'shadow micro-advance passed the original slice cursor');
    const priorSettlements = new Set(before.recentSettlements.map(row => row.attemptId));
    for (const row of next.recentSettlements) {
      if (!priorSettlements.has(row.attemptId)) settlements.push({ attemptId: row.attemptId, settlement: row });
    }
    const priorLedger = new Set(before.ledger.map(entry => entry.id));
    for (const entry of next.ledger) {
      if (!priorLedger.has(entry.id)) entries.push(entry);
    }
    current = next;
  }
  let settlementMatch = settlements.length === expectedSettlements.length;
  if (settlementMatch) {
    for (let index = 0; index < settlements.length; index++) {
      if (firstDifference(settlements[index], expectedSettlements[index]) !== undefined) {
        settlementMatch = false;
        break;
      }
    }
  }
  let entryMatch = entries.length === expectedEntries.length;
  if (entryMatch) {
    for (let index = 0; index < entries.length; index++) {
      if (firstDifference(entries[index], expectedEntries[index]) !== undefined) {
        entryMatch = false;
        break;
      }
    }
  }
  const originalRevision = slice.outputState.stateRevision;
  const normalized: GameState = { ...(current as GameState), stateRevision: originalRevision };
  const stateMatch = canonicalHash(normalized) === canonicalHash(slice.outputState);
  const revisionDelta = Number(BigInt((current as GameState).stateRevision) - BigInt(originalRevision));
  return {
    matched: settlementMatch && entryMatch && stateMatch,
    nodes, calls, settlements: settlements.length, entries: entries.length, revisionDelta,
    wallMs: Math.round(performance.now() - started),
    virtualMs: slice.outputState.cursorMs - slice.inputState.cursorMs,
    stateMatch, settlementMatch, entryMatch,
  };
}

export function shadowSliceOf(entry: AdvanceLogEntry): ShadowSlice {
  assert(entry.inputState && entry.outputState, 'shadow slice requires retained REF advance states');
  assert(entry.eventsBefore !== undefined && entry.eventsAfter !== undefined, 'shadow slice requires event counters');
  return {
    inputState: entry.inputState as GameState,
    target: entry.target,
    outputState: entry.outputState as GameState,
    context: entry.context,
    eventsBefore: entry.eventsBefore,
    eventsAfter: entry.eventsAfter,
  };
}
