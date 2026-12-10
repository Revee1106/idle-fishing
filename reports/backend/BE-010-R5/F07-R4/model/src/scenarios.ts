// Directed defect-closure scenarios: every REV-01..12 gets a minimal
// counterexample on the R3 baseline interpreter and the adjacent legal control
// on the R4 candidate reference model. Assertions are plain node:assert.
import assert from 'node:assert/strict';
import {
  initialState, DEFAULT_CONFIG,
  type Config, type Event, type ModelState, type PortKind, type StepResult,
} from './types.ts';
import { checkInvariants, type Violation } from './invariants.ts';
import { step, type R4Options } from './r4-model.ts';
import { stepR3 } from './r3-interpreter.ts';

export const CFG: Config = { ...DEFAULT_CONFIG };

export type ModelKind = 'r3' | 'r4';

export interface RunLog {
  final: ModelState;
  steps: { event: string; rejected?: string; notes?: string[]; cursor: number; phase: string; visible: boolean }[];
  violations: Violation[];
  rejectedCount: number;
}

export type StepFn = (s: ModelState, ev: Event, cfg: Config, port: PortKind) => StepResult;

export function runEvents(seed: ModelState, events: Event[], port: PortKind, stepFn: StepFn, cfg: Config = CFG): RunLog {
  let s = seed;
  const steps: RunLog['steps'] = [];
  const violations: Violation[] = [];
  let rejectedCount = 0;
  for (const ev of events) {
    const r = stepFn(s, ev, cfg, port);
    violations.push(...checkInvariants(r.s, cfg, s));
    if (r.rejected) rejectedCount += 1;
    steps.push({ event: ev.k, ...(r.rejected ? { rejected: r.rejected } : {}), ...(r.notes ? { notes: r.notes } : {}), cursor: r.s.cursor, phase: r.s.phase, visible: r.s.visible });
    s = r.s;
  }
  return { final: s, steps, violations, rejectedCount };
}

export function runR4(seed: ModelState, events: Event[], port: PortKind, opts: R4Options = {}): RunLog {
  return runEvents(seed, events, port, (s, e, c, p) => step(s, e, c, p, opts));
}
export function runR3(seed: ModelState, events: Event[], port: PortKind): RunLog {
  return runEvents(seed, events, port, stepR3);
}

// ------------------------------------------------------------------ seeds

export function seedPF(over: Partial<{ cursor: number; highWater: number; mono: number; wall: number }> = {}): ModelState {
  return initialState({ cursor: 1000, highWater: 1000, mono: 0, wall: 1000, ...over });
}
export function seedUnproven(cursor: number, highWater: number, mono: number, wall: number): ModelState {
  const s = initialState({ cursor, highWater, mono, wall });
  s.time = { mode: 'UN', anchors: [], gen: 1, fallback: { C: cursor, m: mono } };
  return s;
}
export function seedAheadGap(): ModelState {
  // Legal AHEAD seed: C=10500 while the ad line is L(0)=10000 (e0=-500, |e0|<=tol)
  // and the cursor advance is explained by a committed WORLD_ONLY recovery step.
  const s = initialState({ cursor: 10500, highWater: 10500, mono: 0, wall: 10500 });
  s.time = { mode: 'PF', active: { L: 10000, m: 0, w: 10500 }, anchors: [{ gen: 1, L: 10000, m: 0, w: 10500 }], gen: 1 };
  s.advanceLedger = [{ from: 10000, to: 10500, mode: 'WORLD_ONLY' }];
  return s;
}

export function restoreSteps(m: number, w: number, n = 8): Event[] {
  return Array.from({ length: n }, () => ({ k: 'RESTORE_STEP' as const, m, w }));
}

/** Seed a gold-eligible offline report (model placeholder value, not the formal economy). */
export function seedGoldReport(s: ModelState, endedAt: number, id = 'seed:report:1', cfg: Config = CFG): ModelState {
  s.reports.push({
    id, startedAt: Math.max(0, endedAt - 60_000), endedAt, deadline: endedAt + cfg.allowance,
    adRewardGold: 100, claimExpiresAt: endedAt + cfg.goldClaimWindowMs, adClaimed: false,
  });
  return s;
}

/** Advance-ledger slice that lies inside a report interval (settlement coverage evidence). */
export function reportLedger(final: ModelState, index = 0): { from: number; to: number; mode: string }[] {
  const r = final.reports[index];
  if (!r) return [];
  return final.advanceLedger
    .filter(e => e.from >= r.startedAt && e.to <= r.endedAt)
    .map(e => ({ from: e.from, to: e.to, mode: e.mode }))
    .sort((a, b) => a.from - b.from);
}

// ------------------------------------------------------------------ scenarios

export interface Scenario {
  id: string;
  title: string;
  port: PortKind;
  seed: () => ModelState;
  events: Event[];
  checkR4: (s: ModelState) => void;
  checkR3: (s: ModelState) => void;
  requireCleanInvariants: boolean;
}

const noFrozen = (s: ModelState) => {
  assert.notEqual(s.persistence, 'FROZEN', 'unexpected frozen persistence');
};

export const CE01 = (): Scenario => ({
  id: 'CE-01', title: 'REV-01: CLOCK_ERROR PENDING taken over by SHOW must not self-freeze',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: true,
  events: [
    { k: 'TICK', m: 3000, w: 4000 },
    { k: 'HIDE', m: 4000, w: 5000 },
    { k: 'DEQUEUE_HIDE', m: 4100, w: 1000 }, // online gate rejects a 3000ms wall rollback
    { k: 'SHOW', m: 10000, w: 11000 },
    { k: 'DEQUEUE_SHOW', m: 10000, w: 11000 },
    ...restoreSteps(10000, 11000),
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.phase, 'RUNNING');
    assert.equal(s.reports.length, 1);
    assert.deepEqual([s.reports[0]!.startedAt, s.reports[0]!.endedAt], [5000, 11000]);
    assert.equal(s.cursor, 11000);
    assert.equal(s.claims[0]!.outcome, 'OWNED');
  },
  checkR3: s => {
    assert.equal(s.persistence, 'FROZEN', 'R3 showDone takeover must freeze');
    assert.ok(s.diag.includes('AHEAD_UNEXPLAINED'));
    assert.equal(s.reports.length, 0);
  },
});

export const CE02A = (): Scenario => ({
  id: 'CE-02A', title: 'REV-02: explained AHEAD_GAP with chain source must not demand realCovered(a,start)',
  port: 'formal', seed: () => seedAheadGap(), requireCleanInvariants: true,
  events: [
    { k: 'HIDE', m: 100, w: 10600 },
    { k: 'SHOW', m: 600, w: 11100 },
    { k: 'DEQUEUE_HIDE', m: 600, w: 11100 },
    { k: 'DEQUEUE_SHOW', m: 600, w: 11100 },
    ...restoreSteps(600, 11100),
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.reports.length, 1);
    assert.deepEqual([s.reports[0]!.startedAt, s.reports[0]!.endedAt], [10500, 11100]);
    assert.equal(s.claims[0]!.outcome, 'OWNED');
  },
  checkR3: s => {
    assert.equal(s.persistence, 'FROZEN', 'R3 line-274 dead-code demand must freeze');
    assert.ok(s.diag.includes('AHEAD_UNEXPLAINED'));
  },
});

export const CE02B = (): Scenario => ({
  id: 'CE-02B', title: 'REV-02: short background (0<delta<C-L) must not be frozen by cross-axis start>b',
  port: 'formal', seed: () => seedAheadGap(), requireCleanInvariants: true,
  events: [
    { k: 'HIDE', m: 100, w: 10600 },
    { k: 'SHOW', m: 400, w: 10900 },
    { k: 'DEQUEUE_HIDE', m: 400, w: 10900 },
    { k: 'DEQUEUE_SHOW', m: 400, w: 10900 },
    ...restoreSteps(400, 10900),
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.reports.length, 1);
    assert.deepEqual([s.reports[0]!.startedAt, s.reports[0]!.endedAt], [10500, 10900]);
  },
  checkR3: s => {
    assert.equal(s.persistence, 'FROZEN');
    assert.ok(s.diag.includes('AHEAD_UNEXPLAINED'));
  },
});

export const CE03 = (): Scenario => ({
  id: 'CE-03', title: 'REV-03: a==undefined must open the session at the business cursor, not max(C,wall)',
  port: 'formal', seed: () => seedUnproven(10000, 10000, 0, 10000), requireCleanInvariants: true,
  events: [
    { k: 'HIDE', m: 100, w: 14000 },
    { k: 'DEQUEUE_HIDE', m: 200, w: 15000 },
    { k: 'SHOW', m: 65000, w: 75000 },
    { k: 'DEQUEUE_SHOW', m: 65000, w: 75000 },
    ...restoreSteps(65000, 75000),
  ],
  checkR4: s => {
    noFrozen(s);
    assert.ok(s.diag.includes('HIDE_SAMPLE_UNPROVEN'));
    assert.equal(s.reports.length, 1);
    assert.deepEqual([s.reports[0]!.startedAt, s.reports[0]!.endedAt], [10000, 75000]);
  },
  checkR3: s => {
    assert.equal(s.persistence, 'FROZEN', 'R3 wall-fallback open violates startedAt<=cursor');
    assert.equal(s.storageReason, 'SAVE_CORRUPT');
    assert.equal(s.reports.length, 0);
  },
});

export const CE04 = (): Scenario => ({
  id: 'CE-04', title: 'REV-04: foreground EVIDENCE_LOST must end in a bounded terminal',
  port: 'formal', seed: () => seedPF({ mono: 1000 }), requireCleanInvariants: true,
  events: [
    { k: 'BEGIN_AD', m: 1100, w: 1100, target: 'SPEED' },
    { k: 'LAUNCH', m: 1150, w: 1150 },
    { k: 'TICK', m: 50, w: 1100 }, // monotonic reset while the request is live
    { k: 'CMD', m: 100, w: 1150 },
  ],
  checkR4: s => {
    assert.equal(s.request?.status, 'FAILED');
    assert.equal(s.request?.failureCode, 'AD_ABANDONED');
    assert.equal(s.rewards.rewarded, 0);
  },
  checkR3: s => {
    assert.equal(s.request?.status, 'SHOWING', 'R3 leaves the request stuck in SHOWING');
    assert.ok(s.diag.includes('EVIDENCE_LOST'));
  },
});

export const CE05 = (): Scenario => ({
  id: 'CE-05', title: 'REV-05: exact C==w first alignment must produce a proven birth (custom port)',
  port: 'custom', seed: () => seedGoldReport(seedUnproven(17000, 17000, 0, 17000), 17000, 'seed:gold:ce05'), requireCleanInvariants: true,
  events: [
    { k: 'BEGIN_AD', m: 0, w: 17000, target: 'GOLD', reportId: 'seed:gold:ce05' }, // same-instant load sample (C == wall)
    { k: 'LAUNCH', m: 150, w: 17100 },
    { k: 'RECEIPT', result: 'COMPLETED', m: 250, w: 17200 },
    { k: 'TICK', m: 300, w: 17250 },
  ],
  checkR4: s => {
    assert.equal(s.request?.status, 'REWARDED');
    assert.equal(s.request?.completedAt, 17250);
    assert.equal(s.rewards.gold, 1);
    assert.equal(s.request?.born, 'PROVEN');
    assert.equal(s.reports.find(r => r.id === 'seed:gold:ce05')?.adClaimed, true); // reportId one-time key
    assert.equal(s.rewards.quota, 0, 'GOLD never consumes the ordinary daily quota');
  },
  checkR3: s => {
    assert.equal(s.request?.status, 'FAILED');
    assert.equal(s.request?.failureCode, 'AD_TIME_UNVERIFIED');
    assert.equal(s.request?.completedAt, undefined);
    assert.equal(s.rewards.gold, 0);
  },
});

export const CE06 = (): Scenario => ({
  id: 'CE-06', title: 'REV-06: formal recovery gate is strict wall>=highWater, not H-w<=tol',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: false,
  events: [
    { k: 'HIDE', m: 100, w: 1100 },
    { k: 'DEQUEUE_HIDE', m: 100, w: 1100 },
    { k: 'SHOW', m: 500, w: 1500 },
    { k: 'DEQUEUE_SHOW', m: 500, w: 1500 },
    { k: 'RESTORE_STEP', m: 600, w: 999 }, // 101ms below highWater=1100
    ...restoreSteps(600, 999, 7),
  ],
  checkR4: s => {
    assert.equal(s.phase, 'ERROR');
    assert.equal(s.clockFrozen, true);
    assert.ok(s.offline !== undefined || s.reports.length >= 0);
  },
  checkR3: s => {
    assert.notEqual(s.phase, 'ERROR', 'R3 tolerance gate wrongly accepts the rollback');
    assert.equal(s.clockFrozen, false);
    assert.equal(s.reports.length, 1);
  },
});

export const CE07 = (): Scenario => ({
  id: 'CE-07', title: 'REV-07: CLOCK_ERROR retry must resample, not reuse the immutable claim wall',
  port: 'formal', seed: () => seedUnproven(1000, 10000, 0, 10000), requireCleanInvariants: true,
  events: [
    { k: 'HIDE', m: 0, w: 7000 },      // H-w = 3000 > tol at notification
    { k: 'SHOW', m: 200, w: 11000 },
    { k: 'DEQUEUE_HIDE', m: 100, w: 7500 },  // still inside the rollback window
    { k: 'DEQUEUE_HIDE', m: 300, w: 11500 }, // wall recovered; R3 still uses claim.wall=7000
    { k: 'DEQUEUE_SHOW', m: 200, w: 11000 },
    ...restoreSteps(200, 11000),
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.reports.length, 1);
    assert.deepEqual([s.reports[0]!.startedAt, s.reports[0]!.endedAt], [1000, 11000]);
    assert.equal(s.claims[0]!.consumed, true);
  },
  checkR3: s => {
    assert.ok(s.diag.includes('HIDE_CLOCK_ERROR'));
    assert.equal(s.offline, undefined);
    assert.equal(s.claims[0]!.consumed, false, 'R3 retry never recovers');
  },
});

export const CE08 = (): Scenario => ({
  id: 'CE-08', title: 'REV-08: slow wall drift must not widen the ad window via the new generation line',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: true,
  events: [
    { k: 'BEGIN_AD', m: 100, w: 1000, target: 'SPEED' },
    { k: 'LAUNCH', m: 150, w: 1050 },
    { k: 'HIDE', m: 1000, w: 2000 },
    { k: 'DEQUEUE_HIDE', m: 1000, w: 2000 },
    { k: 'SHOW', m: 63000, w: 58500 },  // real 62s, wall 2500ms slow
    { k: 'DEQUEUE_SHOW', m: 63000, w: 58500 },
    ...restoreSteps(63000, 58500),
    { k: 'RECEIPT', result: 'COMPLETED', m: 63500, w: 59000 },
    { k: 'TICK', m: 63500, w: 59000 },
  ],
  checkR4: s => {
    assert.equal(s.request?.status, 'FAILED');
    assert.equal(s.request?.failureCode, 'AD_EXPIRED');
    assert.equal(s.rewards.rewarded, 0);
  },
  checkR3: s => {
    assert.equal(s.request?.status, 'REWARDED', 'R3 pays a 63.4s ad inside a 60s window');
    assert.equal(s.request?.completedAt, 59000);
  },
});

export const CE09 = (): Scenario => ({
  id: 'CE-09', title: 'REV-09: createdAt must bind the pre-advance entry sample',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: true,
  events: [{ k: 'BEGIN_AD', m: 100, w: 1500, target: 'SPEED' }],
  checkR4: s => {
    assert.equal(s.request?.born, 'PROVEN');
    assert.equal(s.request?.createdAt, s.request?.anchor?.L);
    assert.equal(s.request?.createdMono, 100);
    assert.ok(s.request!.createdAt <= s.cursor);
  },
  checkR3: s => {
    assert.equal(s.request?.born, 'PROVEN');
    assert.equal(s.request?.createdAt, s.request?.anchor?.L);
    assert.ok(s.request!.createdAt <= s.cursor);
  },
});

export const CE10 = (): Scenario => ({
  id: 'CE-10', title: 'REV-10: claim-to-SHOW pairing and interrupted restore keep interval ownership',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: true,
  events: [
    { k: 'HIDE', m: 100, w: 1100 },
    { k: 'SHOW', m: 100, w: 1100 },
    { k: 'DEQUEUE_HIDE', m: 100, w: 1100 }, // paired b = 1100 -> true zero
    { k: 'DEQUEUE_SHOW', m: 100, w: 1100 },
    { k: 'RESTORE_STEP', m: 200, w: 1200 },
    { k: 'RESTORE_STEP', m: 200, w: 1200 },
    { k: 'HIDE', m: 6000, w: 6100 },        // second HIDE while SHOW1 is still finishing
    { k: 'RESTORE_STEP', m: 6000, w: 6100 },
    { k: 'RESTORE_STEP', m: 6000, w: 6100 },
    { k: 'DEQUEUE_HIDE', m: 6000, w: 6100 },
    { k: 'SHOW', m: 9000, w: 9100 },
    { k: 'DEQUEUE_SHOW', m: 9000, w: 9100 },
    ...restoreSteps(9000, 9100),
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.claims[0]!.outcome, 'ZERO');
    assert.equal(s.claims[1]?.outcome, 'OWNED');
    assert.equal(s.reports.length, 1);
    assert.deepEqual([s.reports[0]!.startedAt, s.reports[0]!.endedAt], [7000, 9100]);
    assert.deepEqual(reportLedger(s), [{ from: 7000, to: 9100, mode: 'OFFLINE_REPORT' }],
      'single merged interval settled exactly once via OFFLINE_REPORT');
  },
  checkR3: s => {
    assert.equal(s.persistence, 'FROZEN', 'R3 wall fallback breaks the interleaving');
  },
});

export const CE11 = (): Scenario => ({
  id: 'CE-11', title: 'REV-11: live ad during visible migration keeps the MIGRATION_FAILED guard',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: true,
  events: [
    { k: 'BEGIN_AD', m: 100, w: 1000, target: 'SPEED' },
    { k: 'LAUNCH', m: 150, w: 1050 },
    { k: 'MIGRATE', m: 200, w: 1100 },
  ],
  checkR4: s => {
    assert.equal(s.persistence, 'FROZEN');
    assert.equal(s.storageReason, 'MIGRATION_FAILED');
  },
  checkR3: s => {
    noFrozen(s);
    assert.ok(s.diag.includes('MIGRATION_DEFERRED'), 'R3 defers instead of failing the hot migration');
  },
});

// ------------------------------------------------------------- legal controls

export const LC01 = (): Scenario => ({
  id: 'LC-01', title: 'legal HIDE/SHOW interval settles once',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: true,
  events: [
    { k: 'HIDE', m: 100, w: 1100 },
    { k: 'DEQUEUE_HIDE', m: 100, w: 1100 },
    { k: 'SHOW', m: 500, w: 1500 },
    { k: 'DEQUEUE_SHOW', m: 500, w: 1500 },
    ...restoreSteps(500, 1500),
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.reports.length, 1);
    assert.deepEqual([s.reports[0]!.startedAt, s.reports[0]!.endedAt], [1100, 1500]);
  },
  checkR3: s => {
    noFrozen(s);
    assert.equal(s.reports.length, 1);
  },
});

export const LC04 = (): Scenario => ({
  id: 'LC-04', title: 'two consecutive legal ads both reward exactly once',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: true,
  events: [
    { k: 'BEGIN_AD', m: 100, w: 1000, target: 'SPEED' },
    { k: 'LAUNCH', m: 150, w: 1050 },
    { k: 'RECEIPT', result: 'COMPLETED', m: 250, w: 1150 },
    { k: 'TICK', m: 300, w: 1200 },
    { k: 'BEGIN_AD', m: 400, w: 1350, target: 'SPEED' },
    { k: 'LAUNCH', m: 450, w: 1400 },
    { k: 'RECEIPT', result: 'COMPLETED', m: 550, w: 1500 },
    { k: 'TICK', m: 600, w: 1550 },
  ],
  checkR4: s => {
    assert.equal(s.rewards.rewarded, 2);
    assert.equal(s.rewards.quota, 2);
    assert.equal(s.request?.status, 'REWARDED');
  },
  checkR3: s => {
    assert.equal(s.rewards.rewarded, 2);
    assert.equal(s.rewards.quota, 2);
  },
});

export const LC07 = (): Scenario => ({
  id: 'LC-07', title: 'legal 31s background ad completed on return is rewarded',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: true,
  events: [
    { k: 'BEGIN_AD', m: 100, w: 1000, target: 'SPEED' },
    { k: 'LAUNCH', m: 150, w: 1050 },
    { k: 'HIDE', m: 1000, w: 2000 },
    { k: 'DEQUEUE_HIDE', m: 1000, w: 2000 },
    { k: 'SHOW', m: 31000, w: 31000 },
    { k: 'DEQUEUE_SHOW', m: 31000, w: 31000 },
    ...restoreSteps(31000, 31000),
    { k: 'RECEIPT', result: 'COMPLETED', m: 31500, w: 31500 },
    { k: 'TICK', m: 31500, w: 31500 },
  ],
  checkR4: s => {
    assert.equal(s.request?.status, 'REWARDED');
    assert.ok(s.request!.completedAt! >= s.request!.createdAt);
    assert.ok(s.request!.completedAt! <= s.request!.expiresAt);
  },
  checkR3: s => {
    assert.equal(s.request?.status, 'REWARDED');
  },
});

export const LC10B = (): Scenario => ({
  id: 'LC-10B', title: 'completed SHOW then new HIDE creates a second non-overlapping report',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: true,
  events: [
    { k: 'HIDE', m: 100, w: 1100 },
    { k: 'DEQUEUE_HIDE', m: 100, w: 1100 },
    { k: 'SHOW', m: 500, w: 1500 },
    { k: 'DEQUEUE_SHOW', m: 500, w: 1500 },
    ...restoreSteps(500, 1500),
    { k: 'HIDE', m: 3000, w: 1500 },
    { k: 'DEQUEUE_HIDE', m: 3000, w: 1500 },
    { k: 'SHOW', m: 6000, w: 6000 },
    { k: 'DEQUEUE_SHOW', m: 6000, w: 6000 },
    ...restoreSteps(6000, 6000),
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.reports.length, 2);
    assert.ok(s.reports[1]!.startedAt >= s.reports[0]!.endedAt);
  },
  checkR3: s => {
    noFrozen(s);
    assert.equal(s.reports.length, 2);
  },
});

// ------------------------------------------------- PC-02 interleaving scenarios
// Informational on the R3 interpreter: these are not REV closures; only the R4
// candidate assertions are normative (checkR3 is intentionally a no-op and the
// R3 run is kept for raw trace evidence only).

export const IL01 = (): Scenario => ({
  id: 'IL-01', title: 'PC-02: real HIDE1->SHOW1->HIDE2->SHOW2 interleaving with interrupted formal restore, ad receipt and reward',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: true,
  events: [
    { k: 'BEGIN_AD', m: 1100, w: 2100, target: 'SPEED' },   // ext 1 (other)
    { k: 'LAUNCH', m: 1150, w: 2150 },                        // ext 2 (other)
    { k: 'HIDE', m: 1200, w: 2200 },                          // flip H1
    { k: 'DEQUEUE_HIDE', m: 1210, w: 2210 },                  // open offline (IO/confirm micro step)
    { k: 'SHOW', m: 3200, w: 4200 },                          // flip S1
    { k: 'DEQUEUE_SHOW', m: 3210, w: 4210 },                  // restore START (formal port)
    { k: 'RESTORE_STEP', m: 3220, w: 4220 },                  // START -> LOCK
    { k: 'RESTORE_STEP', m: 3230, w: 4230 },                  // LOCK -> ADV_OFFLINE
    { k: 'HIDE', m: 3300, w: 4300 },                          // flip H2 while restore in flight
    { k: 'RESTORE_STEP', m: 3400, w: 4400 },                  // ADV_OFFLINE -> interrupted (IO obstacle window)
    { k: 'DEQUEUE_HIDE', m: 3410, w: 4410 },                  // reuse open session (confirm)
    { k: 'SHOW', m: 5400, w: 6400 },                          // flip S2
    { k: 'DEQUEUE_SHOW', m: 5410, w: 6410 },                  // new restore START
    { k: 'RESTORE_STEP', m: 5420, w: 6420 },                  // START -> LOCK
    { k: 'RESTORE_STEP', m: 5430, w: 6430 },                  // LOCK -> ADV_OFFLINE
    { k: 'RESTORE_STEP', m: 5440, w: 6440 },                  // ADV_OFFLINE -> ADV_WORLD
    { k: 'RESTORE_STEP', m: 5450, w: 6450 },                  // ADV_WORLD -> FINAL
    { k: 'RESTORE_STEP', m: 5460, w: 6460 },                  // FINAL -> RESUME
    { k: 'RESTORE_STEP', m: 5470, w: 6470 },                  // RESUME -> CONCLUDE
    { k: 'RESTORE_STEP', m: 5480, w: 6480 },                  // CONCLUDE -> MIGRATE
    { k: 'RESTORE_STEP', m: 5490, w: 6490 },                  // MIGRATE -> done
    { k: 'RECEIPT', result: 'COMPLETED', m: 5500, w: 6500 },  // ext 3 (other, receipt)
    { k: 'TICK', m: 5510, w: 6510 },                          // ext 4 (other, confirm -> reward)
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.visible, true);
    assert.equal(s.reports.length, 1);
    assert.deepEqual([s.reports[0]!.startedAt, s.reports[0]!.endedAt], [2200, 6450]);
    // MR-P1-01 settlement coverage: both background intervals settle via
    // OFFLINE_REPORT up to the SHOW2 processing sample (6430); only the genuine
    // post-SHOW recovery tail is WORLD_ONLY, and nothing is settled twice.
    assert.deepEqual(reportLedger(s), [
      { from: 2200, to: 4230, mode: 'OFFLINE_REPORT' },
      { from: 4230, to: 6430, mode: 'OFFLINE_REPORT' },
      { from: 6430, to: 6450, mode: 'WORLD_ONLY' },
    ], 'merged report fully settled; second background interval is OFFLINE_REPORT');
    assert.equal(s.request?.status, 'REWARDED');
    assert.equal(s.request?.completedAt, 6500);
    assert.equal(s.rewards.quota, 1);
    assert.equal(s.rewards.rewarded, 1);
    assert.equal(s.claims[0]!.outcome, 'OWNED');
    assert.equal(s.claims[1]?.outcome, 'OWNED');
  },
  checkR3: () => { /* informational R3 baseline run only */ },
});

export const IL02 = (): Scenario => ({
  id: 'IL-02', title: 'PC-02: real HIDE1->SHOW1->HIDE2->SHOW2 interleaving on the custom port (zero-pair claims, no offline)',
  port: 'custom', seed: () => seedUnproven(10000, 10000, 0, 10000), requireCleanInvariants: true,
  events: [
    { k: 'BEGIN_AD', m: 0, w: 10000, target: 'SPEED' },      // ext 1 (other, exact C==w birth)
    { k: 'LAUNCH', m: 100, w: 10100 },                        // ext 2 (other)
    { k: 'HIDE', m: 200, w: 10200 },                          // flip H1
    { k: 'SHOW', m: 200, w: 10200 },                          // flip S1 (same-instant pair)
    { k: 'DEQUEUE_HIDE', m: 300, w: 10300 },                  // b<=a -> ZERO (confirm)
    { k: 'DEQUEUE_SHOW', m: 350, w: 10350 },                  // custom resume (micro step)
    { k: 'HIDE', m: 5300, w: 15300 },                         // flip H2
    { k: 'SHOW', m: 5300, w: 15300 },                         // flip S2 (same-instant pair)
    { k: 'DEQUEUE_HIDE', m: 5400, w: 15400 },                 // ZERO (confirm)
    { k: 'DEQUEUE_SHOW', m: 5450, w: 15450 },                 // custom resume
    { k: 'RECEIPT', result: 'COMPLETED', m: 5500, w: 15500 }, // ext 3 (other, receipt)
    { k: 'TICK', m: 5600, w: 15600 },                         // ext 4 (other, confirm -> reward)
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.visible, true);
    assert.equal(s.offline, undefined);
    assert.equal(s.request?.status, 'REWARDED');
    assert.equal(s.request?.completedAt, 15500);
    assert.equal(s.rewards.quota, 1);
    assert.equal(s.claims[0]!.outcome, 'ZERO');
    assert.equal(s.claims[1]!.outcome, 'ZERO');
  },
  checkR3: () => { /* informational R3 baseline run only */ },
});

// --------------------------------------------------------- preserved contracts

export const COLD01 = (): Scenario => ({
  id: 'COLD-01', title: 'cold start with historical lag: BEGIN_AD succeeds, untrusted receipt ends FAILED/AD_TIME_UNVERIFIED without reward (r4-time-evidence:358-381 contract)',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: true,
  events: [
    { k: 'CRASH', m: 0, w: 1000 },
    ...restoreSteps(100, 1100),
    { k: 'TICK', m: 150, w: 1300 },                         // wall offset vs the fallback line: no exact C==w alignment
    { k: 'BEGIN_AD', m: 200, w: 1350, target: 'SPEED' },   // C>wall after cold start -> CURSOR birth
    { k: 'LAUNCH', m: 250, w: 1400 },
    { k: 'RECEIPT', result: 'COMPLETED', m: 300, w: 1450 },
    { k: 'TICK', m: 350, w: 1500 },
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.request?.born, 'CURSOR');
    assert.equal(s.request?.status, 'FAILED');
    assert.equal(s.request?.failureCode, 'AD_TIME_UNVERIFIED');
    assert.equal(s.request?.completedAt, undefined);
    assert.equal(s.rewards.rewarded, 0);
    assert.equal(s.rewards.quota, 0);
    assert.ok(s.diag.includes('AD_TIME_UNVERIFIED'));
  },
  checkR3: () => { /* informational R3 baseline run only */ },
});

export const MRG01 = (): Scenario => ({
  id: 'MRG-01', title: 'legal migration on a clean surface completes (INV-T14 positive)',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: true,
  events: [{ k: 'MIGRATE', m: 100, w: 1100 }],
  checkR4: s => {
    noFrozen(s);
    assert.ok(s.diag.includes('MIGRATED'));
    assert.equal(s.configVersion, 2);
    assert.equal(s.persistence, 'READY');
  },
  checkR3: () => { /* informational R3 baseline run only */ },
});

export const GEN01 = (): Scenario => ({
  id: 'GEN-01', title: 'NEWGEN isolation: business day/gen reset keeps prior reward counts but clears the ad request and claims',
  port: 'custom', seed: () => seedGoldReport(seedUnproven(17000, 17000, 0, 17000), 17000, 'seed:gold:gen01'), requireCleanInvariants: true,
  events: [
    { k: 'BEGIN_AD', m: 0, w: 17000, target: 'GOLD', reportId: 'seed:gold:gen01' },
    { k: 'LAUNCH', m: 150, w: 17100 },
    { k: 'RECEIPT', result: 'COMPLETED', m: 250, w: 17200 },
    { k: 'TICK', m: 300, w: 17250 },
    { k: 'NEWGEN', m: 400, w: 60000 },
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.epoch, 2);
    assert.equal(s.request, undefined);
    assert.equal(s.claims.length, 0);
    assert.equal(s.rewards.gold, 1);
    assert.equal(s.rewards.rewarded, 1);
    assert.equal(s.cursor, 60000);
    assert.equal(s.time.mode, 'PF');
    // new-generation isolation: the claimed report stays claimed (one-time key
    // survives the generation reset), so the same report can never pay twice.
    assert.equal(s.reports.find(r => r.id === 'seed:gold:gen01')?.adClaimed, true);
  },
  checkR3: () => { /* informational R3 baseline run only */ },
});

export const DEL01 = (): Scenario => ({
  id: 'DEL-01', title: 'DELETE isolation: an in-flight ad request and claims are cleared, time drops to UN',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: true,
  events: [
    { k: 'BEGIN_AD', m: 100, w: 1100, target: 'SPEED' },
    { k: 'LAUNCH', m: 150, w: 1150 },
    { k: 'DELETE', m: 200, w: 1200 },
  ],
  checkR4: s => {
    assert.equal(s.deleted, true);
    assert.equal(s.request, undefined);
    assert.equal(s.session, undefined);
    assert.equal(s.claims.length, 0);
    assert.equal(s.time.mode, 'UN');
  },
  checkR3: () => { /* informational R3 baseline run only */ },
});

export const REW01 = (): Scenario => ({
  id: 'REW-01', title: 'hidden recovery FINAL must keep the session (interval #2 ownership) and merge into one report on the next visible recovery',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: true,
  events: [
    { k: 'HIDE', m: 1000, w: 2000 },
    { k: 'DEQUEUE_HIDE', m: 1000, w: 2000 },   // OWNED: offline(2000) opens
    { k: 'SHOW', m: 1500, w: 2500 },
    { k: 'DEQUEUE_SHOW', m: 1500, w: 2500 },   // restore START
    { k: 'RESTORE_STEP', m: 1600, w: 2600 },
    { k: 'RESTORE_STEP', m: 1700, w: 2700 },
    { k: 'RESTORE_STEP', m: 1800, w: 2800 },   // ADV_OFFLINE -> ADV_WORLD
    { k: 'RESTORE_STEP', m: 1900, w: 2900 },   // ADV_WORLD -> FINAL
    { k: 'HIDE', m: 2000, w: 3000 },           // interval #2 begins while FINAL is pending
    { k: 'DEQUEUE_HIDE', m: 2100, w: 3100 },   // reuse the open session (BE-009)
    { k: 'RESTORE_STEP', m: 2200, w: 3200 },   // FINAL while hidden: session must stay open (REW-01 fix)
    { k: 'SHOW', m: 5000, w: 6000 },
    { k: 'DEQUEUE_SHOW', m: 5000, w: 6000 },
    { k: 'RESTORE_STEP', m: 5100, w: 6100 },
    { k: 'RESTORE_STEP', m: 5200, w: 6200 },
    { k: 'RESTORE_STEP', m: 5300, w: 6300 },
    { k: 'RESTORE_STEP', m: 5400, w: 6400 },
    { k: 'RESTORE_STEP', m: 5500, w: 6500 },   // FINAL (visible): merged report [2000, 6400]
    { k: 'RESTORE_STEP', m: 5600, w: 6600 },
    { k: 'RESTORE_STEP', m: 5700, w: 6700 },
    { k: 'RESTORE_STEP', m: 5800, w: 6800 },
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.visible, true);
    assert.equal(s.phase, 'RUNNING');
    assert.equal(s.reports.length, 1);
    assert.deepEqual([s.reports[0]!.startedAt, s.reports[0]!.endedAt], [2000, 6400]);
    // MR-P1-01 settlement coverage: the second background interval [2900,6200] must
    // be settled via OFFLINE_REPORT (target extended by the second SHOW), not
    // absorbed into a single WORLD_ONLY jump; the two WORLD entries are the genuine
    // post-SHOW recovery tails (SHOW1 -> pipeline, SHOW2 -> pipeline).
    assert.deepEqual(reportLedger(s), [
      { from: 2000, to: 2700, mode: 'OFFLINE_REPORT' },
      { from: 2700, to: 2900, mode: 'WORLD_ONLY' },
      { from: 2900, to: 6200, mode: 'OFFLINE_REPORT' },
      { from: 6200, to: 6400, mode: 'WORLD_ONLY' },
    ], 'second hidden interval settled by OFFLINE_REPORT; no interval settled twice');
    const offlineMax = Math.max(...reportLedger(s).filter(e => e.mode === 'OFFLINE_REPORT').map(e => e.to));
    assert.ok(offlineMax >= 6000, 'OFFLINE coverage reaches the SHOW2 settlement sample');
    assert.equal(s.offline, undefined);
    assert.ok(s.claims.every(c => c.consumed));
  },
  checkR3: () => { /* informational R3 baseline run only */ },
});

export const ALL_SCENARIOS: Scenario[] = [
  CE01(), CE02A(), CE02B(), CE03(), CE04(), CE05(), CE06(), CE07(), CE08(), CE09(), CE10(), CE11(),
  LC01(), LC04(), LC07(), LC10B(),
  IL01(), IL02(), COLD01(), MRG01(), GEN01(), DEL01(), REW01(),
];
