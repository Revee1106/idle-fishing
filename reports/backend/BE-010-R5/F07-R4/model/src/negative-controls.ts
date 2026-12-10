// Negative controls and invariant probes.
// 1) Mutation controls: inject one known-wrong rule (the R3-era defect) into the
//    R4 candidate and require the directed scenario assertions to reject it.
// 2) Violation probes: hand-built corrupted states must be detected by the
//    independent invariant checker (one probe per INV-T01..T14).
import { initialState, type ModelState } from './types.ts';
import { checkInvariants } from './invariants.ts';
import { runR4, CE01, CE02B, CE03, CE04, CE05, CE06, type Scenario } from './scenarios.ts';
import type { R4Options } from './r4-model.ts';

export interface MutationCase { id: string; rev: string; opts: R4Options; scenario: () => Scenario }
export interface MutationResult { id: string; rev: string; detected: boolean; detail: string }

export const MUTATIONS: MutationCase[] = [
  { id: 'MUT-01', rev: 'REV-01', opts: { showDoneOnShowTask: true }, scenario: CE01 },
  { id: 'MUT-02', rev: 'REV-03', opts: { wallFallbackStart: true }, scenario: CE03 },
  { id: 'MUT-03', rev: 'REV-02', opts: { crossAxisCheck: true }, scenario: CE02B },
  { id: 'MUT-04', rev: 'REV-04', opts: { evidenceLostBlocking: true }, scenario: CE04 },
  { id: 'MUT-05', rev: 'REV-05', opts: { birthCursorOnly: true }, scenario: CE05 },
  { id: 'MUT-06', rev: 'REV-06', opts: { recoveryTolGate: true }, scenario: CE06 },
];

export function runMutations(): MutationResult[] {
  const out: MutationResult[] = [];
  for (const mut of MUTATIONS) {
    const sc = mut.scenario();
    const log = runR4(sc.seed(), sc.events, sc.port, mut.opts);
    let detected = false;
    let detail = 'scenario assertions still passed';
    try {
      sc.checkR4(log.final);
    } catch (error) {
      detected = true;
      detail = (error as Error).message.split('\n')[0] ?? 'rejected';
    }
    out.push({ id: mut.id, rev: mut.rev, detected, detail });
  }
  return out;
}

// ---------------------------------------------------------------- probes

function base(): ModelState {
  return initialState({ cursor: 1000, highWater: 1000, mono: 0, wall: 1000 });
}
function withRequest(): ModelState {
  const s = base();
  s.request = {
    id: '1:ad:1', seq: 1, status: 'SHOWING', createdAt: 1000, expiresAt: 61000,
    born: 'PROVEN', anchor: { L: 1000, m: 0, w: 1000 }, createdMono: 0, targetKind: 'SPEED', quotaDay: 0,
  };
  return s;
}

export interface ProbeCase { inv: string; make: () => { state: ModelState; prev?: ModelState } }

export const PROBES: ProbeCase[] = [
  {
    inv: 'INV-T01', make: () => {
      const s = withRequest();
      s.request!.status = 'REWARDED';
      s.request!.completedAt = 70000; // outside [createdAt, expiresAt]
      return { state: s };
    },
  },
  {
    inv: 'INV-T02', make: () => {
      const prev = base();
      prev.cursor = 2000;
      const s = base();
      s.cursor = 1000; // regressed
      return { state: s, prev };
    },
  },
  {
    inv: 'INV-T03', make: () => {
      const s = base();
      s.time.active = { L: 999, m: 0, w: 1000 }; // no matching anchor generation
      return { state: s };
    },
  },
  {
    inv: 'INV-T04', make: () => {
      const s = base();
      s.diag.push('AHEAD_UNEXPLAINED');
      return { state: s };
    },
  },
  {
    inv: 'INV-T05', make: () => {
      const s = base();
      s.claims = [
        { version: 1, wall: 1000, mono: 0, consumed: false },
        { version: 1, wall: 1000, mono: 0, consumed: false },
      ];
      return { state: s };
    },
  },
  {
    inv: 'INV-T06', make: () => {
      const s = base();
      s.visible = false;
      s.phase = 'BACKGROUND'; // no offline, no claim, no queue
      return { state: s };
    },
  },
  {
    inv: 'INV-T07', make: () => {
      const s = withRequest();
      return { state: s }; // SHOWING with no session / receipt / restore
    },
  },
  {
    inv: 'INV-T08', make: () => {
      const s = withRequest();
      s.receipt = { requestId: '1:ad:1', result: 'COMPLETED', mapping: { ok: true, logical: 5000, source: 'FRONT_LINEAR' }, highWater: 1000 };
      s.pendingReceipt = { requestId: '1:ad:1', result: 'COMPLETED', mapping: { ok: false, reason: 'AD_TIME_UNVERIFIED' }, highWater: 1000 };
      return { state: s };
    },
  },
  {
    inv: 'INV-T09', make: () => {
      const s = withRequest();
      s.request!.expiresAt = 100000; // widened window
      return { state: s };
    },
  },
  {
    inv: 'INV-T10', make: () => {
      const s = base();
      s.offline = { id: '1:offline:1', startedAt: 2000, allowance: 1000, deadline: 3000, settledUntil: 1500 };
      return { state: s };
    },
  },
  {
    inv: 'INV-T11', make: () => {
      const s = withRequest();
      const req = s.request!;
      req.createdAt = 999; // != anchor.L
      return { state: s };
    },
  },
  {
    inv: 'INV-T12', make: () => {
      const s = base();
      s.claims = [{ version: 1, wall: 1000, mono: 0, consumed: true, outcome: 'FORGOTTEN' }];
      return { state: s };
    },
  },
  {
    inv: 'INV-T13', make: () => {
      const s = base();
      s.request = undefined;
      s.rewards = { gold: 0, quota: 1, completed: 0, rewarded: 1 }; // REWARDED without COMPLETED
      return { state: s };
    },
  },
  {
    inv: 'INV-T14', make: () => {
      const prev = base();
      const s = base();
      s.diag.push('MIGRATED');
      s.persistence = 'FROZEN';
      s.storageReason = 'MIGRATION_FAILED';
      return { state: s, prev };
    },
  },
];

export interface ProbeResult { inv: string; detected: boolean }

export function runProbes(): ProbeResult[] {
  return PROBES.map(p => {
    const { state, prev } = p.make();
    const violations = checkInvariants(state, { tol: 2000, timeout: 60000, allowance: 3600000, maxOffline: 86400000 }, prev);
    return { inv: p.inv, detected: violations.some(x => x.inv === p.inv) };
  });
}

// ------------------------------------------- positive triggers (INV coverage)

export interface PositiveCase { inv: string; scenario: () => Scenario; predicate: (s: ModelState) => boolean }

export const POSITIVES: PositiveCase[] = [
  { inv: 'INV-T01', scenario: () => CE05(), predicate: s => s.request?.status === 'REWARDED' && s.request.completedAt !== undefined },
  { inv: 'INV-T02', predicate: s => s.cursor > 1000 && s.highWater >= s.cursor, scenario: () => CE01() },
  { inv: 'INV-T03', predicate: s => s.time.mode === 'PF' && s.time.anchors.length > 0, scenario: () => CE05() },
  { inv: 'INV-T04', predicate: s => !s.diag.includes('AHEAD_UNEXPLAINED') && s.persistence === 'READY', scenario: () => CE01() },
  { inv: 'INV-T05', predicate: s => s.claims.every(c => c.consumed), scenario: () => CE01() },
  { inv: 'INV-T06', predicate: s => s.reports.length === 1, scenario: () => CE01() },
  { inv: 'INV-T07', predicate: s => s.request?.status === 'FAILED', scenario: () => CE04() },
  { inv: 'INV-T08', predicate: s => s.request?.completedAt !== undefined, scenario: () => CE05() },
  { inv: 'INV-T09', predicate: s => s.request !== undefined && s.request.expiresAt - s.request.createdAt === 60000, scenario: () => CE05() },
  { inv: 'INV-T10', predicate: s => s.reports.every(r => r.startedAt <= r.endedAt && r.endedAt <= s.cursor), scenario: () => CE01() },
  { inv: 'INV-T11', predicate: s => s.request?.born === 'PROVEN' && s.request.createdAt === s.request.anchor?.L, scenario: () => CE05() },
  { inv: 'INV-T12', predicate: s => s.claims.every(c => !c.consumed || ['OWNED', 'ZERO', 'COVERED'].includes(c.outcome ?? '')), scenario: () => CE10() },
  { inv: 'INV-T13', predicate: s => s.request?.status === 'REWARDED' && s.rewards.rewarded === s.rewards.completed, scenario: () => LC04() },
  { inv: 'INV-T14', predicate: s => s.storageReason === 'MIGRATION_FAILED', scenario: () => CE11() },
];

function CE10() { return requireScenario('CE-10'); }
function CE11() { return requireScenario('CE-11'); }
function LC04() { return requireScenario('LC-04'); }

import { ALL_SCENARIOS } from './scenarios.ts';
function requireScenario(id: string): Scenario {
  const sc = ALL_SCENARIOS.find(x => x.id === id);
  if (!sc) throw new Error(`missing scenario ${id}`);
  return sc;
}

export interface PositiveResult { inv: string; ok: boolean }

export function runPositives(): PositiveResult[] {
  return POSITIVES.map(p => {
    const sc = p.scenario();
    const log = runR4(sc.seed(), sc.events, sc.port);
    let scenarioOk = true;
    try { sc.checkR4(log.final); } catch { scenarioOk = false; }
    const invariantClean = log.violations.length === 0;
    return { inv: p.inv, ok: scenarioOk && invariantClean && p.predicate(log.final) };
  });
}
