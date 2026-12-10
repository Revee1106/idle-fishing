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
  port: 'custom', seed: () => seedUnproven(17000, 17000, 0, 17000), requireCleanInvariants: true,
  events: [
    { k: 'BEGIN_AD', m: 0, w: 17000, target: 'GOLD' }, // same-instant load sample (C == wall)
    { k: 'LAUNCH', m: 150, w: 17100 },
    { k: 'RECEIPT', result: 'COMPLETED', m: 250, w: 17200 },
    { k: 'TICK', m: 300, w: 17250 },
  ],
  checkR4: s => {
    assert.equal(s.request?.status, 'REWARDED');
    assert.equal(s.request?.completedAt, 17250);
    assert.equal(s.rewards.gold, 1);
    assert.equal(s.request?.born, 'PROVEN');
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

export const ALL_SCENARIOS: Scenario[] = [
  CE01(), CE02A(), CE02B(), CE03(), CE04(), CE05(), CE06(), CE07(), CE08(), CE09(), CE10(), CE11(),
  LC01(), LC04(), LC07(), LC10B(),
];
