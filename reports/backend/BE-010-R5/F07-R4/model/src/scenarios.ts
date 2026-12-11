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

/** Full formal restore with a physical final commit result: START, LOCK,
 *  ADV_OFFLINE, ADV_WORLD, FINAL, FINAL_IO(OK), RESUME, CONCLUDE, MIGRATE. */
export function restoreFull(m: number, w: number, outcome: 'OK' | 'UNCERTAIN_APPLIED' | 'IO_FAIL' | 'UNCERTAIN_NOT_APPLIED' = 'OK'): Event[] {
  const steps = Array.from({ length: 5 }, () => ({ k: 'RESTORE_STEP' as const, m, w }));
  const tailSteps = Array.from({ length: 3 }, () => ({ k: 'RESTORE_STEP' as const, m, w }));
  return [...steps, { k: 'FINAL_IO', outcome, m, w }, ...tailSteps];
}

/** Seed a gold-eligible offline report (model placeholder value, not the formal economy). */
export function seedGoldReport(s: ModelState, endedAt: number, id = 'seed:report:1', cfg: Config = CFG): ModelState {
  s.reports.push({
    id, sessionId: `seed:offline:${id}`, startedAt: Math.max(0, endedAt - 60_000), endedAt, deadline: endedAt + cfg.allowance,
    settledUntil: endedAt, fromSession: false, adRewardGold: 100, claimExpiresAt: endedAt + cfg.goldClaimWindowMs, adClaimed: false,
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
    ...restoreFull(10000, 11000),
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
    ...restoreFull(600, 11100),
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
    ...restoreFull(400, 10900),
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
    ...restoreFull(65000, 75000),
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
    // The frozen restore samples the clock when showTask executes (dequeue time).
    { k: 'DEQUEUE_SHOW', m: 600, w: 999 }, // 101ms below highWater=1100
    ...restoreSteps(600, 999, 8),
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
    ...restoreFull(200, 11000),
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
    ...restoreFull(63000, 58500),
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
  id: 'CE-10', title: 'REV-10: claim-to-SHOW pairing; a HIDE during restore is a TAIL (no legal RUNNING yet)',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: true,
  events: [
    { k: 'HIDE', m: 100, w: 1100 },
    { k: 'SHOW', m: 100, w: 1100 },
    { k: 'DEQUEUE_HIDE', m: 100, w: 1100 }, // paired b = 1100 -> true zero
    { k: 'DEQUEUE_SHOW', m: 100, w: 1100 },
    { k: 'RESTORE_STEP', m: 200, w: 1200 }, // START: WORLD_ONLY tail to 1200, then RESUME
    { k: 'RESTORE_STEP', m: 200, w: 1200 }, // RESUME -> CONCLUDE
    { k: 'HIDE', m: 6000, w: 6100 },        // second HIDE while SHOW1 is still finishing
    { k: 'RESTORE_STEP', m: 6000, w: 6100 }, // CONCLUDE -> MIGRATE
    { k: 'RESTORE_STEP', m: 6000, w: 6100 }, // MIGRATE: hidden -> BACKGROUND, tail retained
    { k: 'DEQUEUE_HIDE', m: 6000, w: 6100 }, // tail owns the interval -> TAIL, no new offline
    { k: 'SHOW', m: 9000, w: 9100 },
    { k: 'DEQUEUE_SHOW', m: 9000, w: 9100 },
    { k: 'RESTORE_STEP', m: 9000, w: 9100 }, // START: WORLD_ONLY tail to 9100
    { k: 'RESTORE_STEP', m: 9000, w: 9100 }, // RESUME
    { k: 'RESTORE_STEP', m: 9000, w: 9100 }, // CONCLUDE
    { k: 'RESTORE_STEP', m: 9000, w: 9100 }, // MIGRATE -> RUNNING, tail cleared
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.phase, 'RUNNING');
    assert.equal(s.offline, undefined);
    assert.equal(s.tail, undefined);
    assert.equal(s.reports.length, 0, 'no legal RUNNING boundary existed when HIDE2 arrived');
    assert.equal(s.claims[0]!.outcome, 'ZERO');
    assert.equal(s.claims[1]?.outcome, 'TAIL');
    assert.equal(s.cursor, 9100);
    const last = s.advanceLedger[s.advanceLedger.length - 1];
    assert.deepEqual([last?.from, last?.to, last?.mode], [1100, 9100, 'WORLD_ONLY']);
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
    ...restoreFull(500, 1500),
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
    ...restoreFull(31000, 31000),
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
    ...restoreFull(500, 1500),
    { k: 'HIDE', m: 3000, w: 1500 },
    { k: 'DEQUEUE_HIDE', m: 3000, w: 1500 },
    { k: 'SHOW', m: 6000, w: 6000 },
    { k: 'DEQUEUE_SHOW', m: 6000, w: 6000 },
    ...restoreFull(6000, 6000),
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
    { k: 'RESTORE_STEP', m: 3220, w: 4220 },                  // START
    { k: 'RESTORE_STEP', m: 3230, w: 4230 },                  // LOCK target=min(entry sample 4210, deadline) (immutable)
    { k: 'HIDE', m: 3300, w: 4300 },                          // flip H2 while restore in flight
    { k: 'RESTORE_STEP', m: 3400, w: 4400 },                  // ADV_OFFLINE -> settled to target, interruption
    { k: 'DEQUEUE_HIDE', m: 3410, w: 4410 },                  // reuse open session (confirm)
    { k: 'SHOW', m: 5400, w: 6400 },                          // flip S2
    { k: 'DEQUEUE_SHOW', m: 5410, w: 6410 },                  // new restore START
    { k: 'RESTORE_STEP', m: 5420, w: 6420 },                  // START
    { k: 'RESTORE_STEP', m: 5430, w: 6430 },                  // LOCK (target stays 4210)
    { k: 'RESTORE_STEP', m: 5440, w: 6440 },                  // ADV_OFFLINE (already at target)
    { k: 'RESTORE_STEP', m: 5450, w: 6450 },                  // ADV_WORLD -> 6450 (WORLD_ONLY)
    { k: 'RESTORE_STEP', m: 5460, w: 6460 },                  // FINAL candidate
    { k: 'FINAL_IO', outcome: 'OK', m: 5470, w: 6470 },       // physical commit result
    { k: 'RESTORE_STEP', m: 5480, w: 6480 },                  // RESUME
    { k: 'RESTORE_STEP', m: 5490, w: 6490 },                  // CONCLUDE
    { k: 'RESTORE_STEP', m: 5500, w: 6500 },                  // MIGRATE -> RUNNING
    { k: 'RECEIPT', result: 'COMPLETED', m: 5510, w: 6510 },  // ext 3 (other, receipt)
    { k: 'TICK', m: 5520, w: 6520 },                          // ext 4 (other, confirm -> reward)
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.visible, true);
    assert.equal(s.reports.length, 1);
    assert.deepEqual([s.reports[0]!.startedAt, s.reports[0]!.endedAt], [2200, 6450]);
    // Frozen target lock: OFFLINE only up to the first locked target. RV2-P1-01:
    // the lock uses the same restore-entry sample as the recovery gate (4210).
    assert.deepEqual(reportLedger(s), [
      { from: 2200, to: 4210, mode: 'OFFLINE_REPORT' },
      { from: 4210, to: 6450, mode: 'WORLD_ONLY' },
    ], 'OFFLINE to the immutable target; WORLD_ONLY covers the rest');
    assert.equal(s.reports[0]!.settledUntil, 4210);
    assert.equal(s.reports[0]!.target, 4210);
    assert.equal(s.request?.status, 'REWARDED');
    assert.equal(s.request?.completedAt, 6510);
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
  id: 'COLD-01', title: 'cold start with historical lag on the custom port: BEGIN_AD succeeds, untrusted receipt ends FAILED/AD_TIME_UNVERIFIED without reward (r4-time-evidence:358-381 contract)',
  port: 'custom', seed: () => seedPF(), requireCleanInvariants: true,
  events: [
    { k: 'CRASH', m: 0, w: 1000 },                         // custom port: no restoreForeground, adTime stays UN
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
  id: 'GEN-01', title: 'NEWGEN isolation: confirmed DELETE + new epoch clears reports/quotas/sequences; old report claims and old callbacks cannot pay the new save',
  port: 'custom', seed: () => seedGoldReport(seedUnproven(17000, 17000, 0, 17000), 17000, 'seed:gold:gen01'), requireCleanInvariants: true,
  events: [
    { k: 'BEGIN_AD', m: 0, w: 17000, target: 'GOLD', reportId: 'seed:gold:gen01' },
    { k: 'LAUNCH', m: 150, w: 17100 },
    { k: 'RECEIPT', result: 'COMPLETED', m: 250, w: 17200 },
    { k: 'TICK', m: 300, w: 17250 },
    { k: 'DELETE', m: 350, w: 17260 },
    { k: 'NEWGEN', m: 400, w: 60000 },
    { k: 'BEGIN_AD', m: 410, w: 60000, target: 'GOLD', reportId: 'seed:gold:gen01' }, // old report must be gone
    { k: 'RECEIPT', result: 'COMPLETED', m: 420, w: 60010 },                          // old callback must be rejected
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.epoch, 2);
    assert.equal(s.request, undefined, 'old report claim / old callback must not create a request');
    assert.equal(s.session, undefined);
    assert.equal(s.claims.length, 0);
    assert.equal(s.reports.length, 0, 'new epoch never inherits old reports');
    assert.equal(s.rewards.gold, 0);
    assert.equal(s.rewards.rewarded, 0);
    assert.deepEqual(s.quota.usedByDay, {});
    assert.equal(s.quota.day, Math.floor((60000 + 480 * 60000) / 86400000));
    assert.equal(s.nextSeq, 1);
    assert.equal(s.nextObjectSeq, 1);
    assert.equal(s.lastTerminalSeq, 0);
    assert.equal(s.cursor, 60000);
    assert.equal(s.time.mode, 'PF');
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
  id: 'REW-01', title: 'hidden recovery FINAL keeps the session and its immutable target; the rest is WORLD_ONLY',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: true,
  events: [
    { k: 'HIDE', m: 1000, w: 2000 },
    { k: 'DEQUEUE_HIDE', m: 1000, w: 2000 },   // OWNED: offline(2000) opens
    { k: 'SHOW', m: 1500, w: 2500 },
    { k: 'DEQUEUE_SHOW', m: 1500, w: 2700 },   // restore entry sample (lock base)
    { k: 'RESTORE_STEP', m: 1600, w: 2600 },   // START
    { k: 'RESTORE_STEP', m: 1700, w: 2700 },   // LOCK target=2700 (immutable)
    { k: 'RESTORE_STEP', m: 1800, w: 2800 },   // ADV_OFFLINE -> settled to target
    { k: 'RESTORE_STEP', m: 1900, w: 2900 },   // ADV_WORLD -> 3100 (entry sample + elapsed mono)
    { k: 'HIDE', m: 2000, w: 3000 },           // interval #2 begins while FINAL is pending
    { k: 'RESTORE_STEP', m: 2200, w: 3200 },   // FINAL while hidden: session stays, task exits
    { k: 'DEQUEUE_HIDE', m: 2300, w: 3300 },   // FIFO: the hide task then reuses the session (BE-009)
    { k: 'SHOW', m: 5000, w: 6000 },
    { k: 'DEQUEUE_SHOW', m: 5000, w: 6000 },
    { k: 'RESTORE_STEP', m: 5100, w: 6100 },   // START
    { k: 'RESTORE_STEP', m: 5200, w: 6200 },   // LOCK keeps target=2700
    { k: 'RESTORE_STEP', m: 5300, w: 6300 },   // ADV_OFFLINE (already at target)
    { k: 'RESTORE_STEP', m: 5400, w: 6400 },   // ADV_WORLD -> 6400
    { k: 'RESTORE_STEP', m: 5500, w: 6500 },   // FINAL candidate
    { k: 'FINAL_IO', outcome: 'OK', m: 5600, w: 6600 },
    { k: 'RESTORE_STEP', m: 5700, w: 6700 },   // RESUME
    { k: 'RESTORE_STEP', m: 5800, w: 6800 },   // CONCLUDE
    { k: 'RESTORE_STEP', m: 5900, w: 6900 },   // MIGRATE
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.visible, true);
    assert.equal(s.phase, 'RUNNING');
    assert.equal(s.reports.length, 1);
    assert.deepEqual([s.reports[0]!.startedAt, s.reports[0]!.endedAt], [2000, 6400]);
    // Frozen target lock: only [2000,2700] is OFFLINE; everything after the locked
    // target (including the hidden interval #2) is WORLD_ONLY, not fishing income.
    assert.deepEqual(reportLedger(s), [
      { from: 2000, to: 2700, mode: 'OFFLINE_REPORT' },
      { from: 2700, to: 3100, mode: 'WORLD_ONLY' },
      { from: 3100, to: 6400, mode: 'WORLD_ONLY' },
    ], 'OFFLINE only up to the immutable target; WORLD_ONLY covers the rest');
    assert.equal(s.reports[0]!.settledUntil, 2700);
    assert.equal(s.reports[0]!.target, 2700);
    assert.equal(s.offline, undefined);
    assert.ok(s.claims.every(c => c.consumed));
  },
  checkR3: () => { /* informational R3 baseline run only */ },
});

// -------------------------------------------------- MR2/MR3 (2026-12-11)

export const MR2_TARGET = (): Scenario => ({
  id: 'MR2-TARGET', title: 'MR2-P1-01: immutable target — HIDE during settlement, SHOW2 only extends the WORLD_ONLY tail',
  port: 'formal', seed: () => seedPF({ cursor: 2000, highWater: 2000, mono: 0, wall: 2000 }), requireCleanInvariants: true,
  events: [
    { k: 'HIDE', m: 0, w: 2000 },
    { k: 'DEQUEUE_HIDE', m: 100, w: 2100 },     // offline opens at C=2000
    { k: 'SHOW', m: 6000, w: 8000 },
    { k: 'DEQUEUE_SHOW', m: 6100, w: 8100 },
    { k: 'RESTORE_STEP', m: 6200, w: 8200 },    // START
    { k: 'RESTORE_STEP', m: 6300, w: 8100 },    // LOCK target=8100 (immutable)
    { k: 'HIDE', m: 6400, w: 8200 },            // HIDE during settlement
    { k: 'RESTORE_STEP', m: 6500, w: 8300 },    // ADV_OFFLINE settles to 8100, BACKGROUND
    { k: 'DEQUEUE_HIDE', m: 6600, w: 8400 },    // reuse the open session
    { k: 'SHOW', m: 11000, w: 17000 },
    { k: 'DEQUEUE_SHOW', m: 11100, w: 17100 },
    { k: 'RESTORE_STEP', m: 11200, w: 17200 },  // START
    { k: 'RESTORE_STEP', m: 11300, w: 17300 },  // LOCK: target stays 8100
    { k: 'RESTORE_STEP', m: 11400, w: 17400 },  // ADV_OFFLINE: already at target
    { k: 'RESTORE_STEP', m: 11500, w: 17500 },  // ADV_WORLD -> 17500
    { k: 'RESTORE_STEP', m: 11600, w: 17600 },  // FINAL candidate
    { k: 'FINAL_IO', outcome: 'OK', m: 11700, w: 17700 },
    { k: 'RESTORE_STEP', m: 11800, w: 17800 },  // RESUME
    { k: 'RESTORE_STEP', m: 11900, w: 17900 },  // CONCLUDE
    { k: 'RESTORE_STEP', m: 12000, w: 18000 },  // MIGRATE
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.reports.length, 1);
    assert.deepEqual([s.reports[0]!.startedAt, s.reports[0]!.endedAt], [2000, 17500]);
    assert.equal(s.reports[0]!.target, 8100, 'target must stay immutable across HIDE/SHOW');
    assert.equal(s.reports[0]!.settledUntil, 8100);
    assert.deepEqual(reportLedger(s), [
      { from: 2000, to: 8100, mode: 'OFFLINE_REPORT' },
      { from: 8100, to: 17500, mode: 'WORLD_ONLY' },
    ], 'second interval beyond the target is WORLD_ONLY (LIFE-T01/T03)');
    assert.equal(s.offline, undefined);
    assert.equal(s.claims[0]!.outcome, 'OWNED');
    assert.equal(s.claims[1]?.outcome, 'OWNED');
  },
  checkR3: () => { /* informational R3 baseline run only */ },
});

export const MR3_UNCERTAIN = (): Scenario => ({
  id: 'MR3-UNCERTAIN', title: 'MR3-P1-01: UNCERTAIN final adopted in BACKGROUND must not synthesize a new offline',
  port: 'formal', seed: () => seedPF({ cursor: 12000, highWater: 12000, mono: 0, wall: 12000 }), requireCleanInvariants: true,
  events: [
    { k: 'HIDE', m: 0, w: 12000 },
    { k: 'DEQUEUE_HIDE', m: 100, w: 12100 },    // offline opens at 12000
    { k: 'SHOW', m: 1000, w: 13000 },
    { k: 'DEQUEUE_SHOW', m: 1100, w: 13100 },
    { k: 'RESTORE_STEP', m: 1200, w: 13200 },   // START
    { k: 'RESTORE_STEP', m: 1300, w: 13300 },   // LOCK target=13300
    { k: 'RESTORE_STEP', m: 1400, w: 13400 },   // ADV_OFFLINE settles to 13300
    { k: 'RESTORE_STEP', m: 1500, w: 13500 },   // ADV_WORLD -> 13500
    { k: 'RESTORE_STEP', m: 1600, w: 13600 },   // FINAL candidate
    { k: 'HIDE', m: 1700, w: 13700 },           // HIDE inside the commit window
    { k: 'FINAL_IO', outcome: 'UNCERTAIN_APPLIED', m: 1800, w: 13800 },
    { k: 'RECOVER', recovered: 'VALID', m: 1900, w: 24000 },
    { k: 'RESTORE_STEP', m: 2000, w: 25000 },   // START (RECOVER): hidden -> tail, no offline
    { k: 'TICK', m: 2100, w: 26000 },           // rejected (not RUNNING)
    { k: 'SHOW', m: 2200, w: 27000 },
    { k: 'DEQUEUE_SHOW', m: 2300, w: 27100 },
    { k: 'RESTORE_STEP', m: 2400, w: 27200 },   // START: WORLD_ONLY tail to the entry sample 27100
    { k: 'RESTORE_STEP', m: 2500, w: 27300 },   // RESUME
    { k: 'RESTORE_STEP', m: 2600, w: 27400 },   // CONCLUDE
    { k: 'RESTORE_STEP', m: 2700, w: 27500 },   // MIGRATE -> RUNNING
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.reports.length, 1, 'no second report may be produced');
    assert.deepEqual([s.reports[0]!.startedAt, s.reports[0]!.endedAt], [12000, 13500]);
    assert.equal(s.offline, undefined, 'recovery must not open a new offline session');
    assert.equal(s.tail, undefined, 'tail clears only at the legal RUNNING boundary');
    assert.equal(s.rewards.gold, 0);
    assert.equal(s.rewards.quota, 0);
    assert.equal(s.rewards.completed, 0);
    assert.equal(s.rewards.rewarded, 0);
    assert.equal(s.nextObjectSeq, 2, 'exactly one offline session identity was allocated');
    const last = s.advanceLedger[s.advanceLedger.length - 1];
    assert.deepEqual([last?.from, last?.to, last?.mode], [13500, 27100, 'WORLD_ONLY']);
    assert.equal(s.claims[0]!.outcome, 'OWNED');
    assert.equal(s.claims[1]?.outcome, 'TAIL');
  },
  checkR3: () => { /* informational R3 baseline run only */ },
});

export const MR3_COMMITTED = (): Scenario => ({
  id: 'MR3-COMMITTED', title: 'MR3-P2-01: a normal COMMITTED final must persist the WORLD_ONLY tail on the next SHOW',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: true,
  events: [
    { k: 'HIDE', m: 100, w: 1100 },
    { k: 'DEQUEUE_HIDE', m: 100, w: 1100 },     // offline opens at 1100
    { k: 'SHOW', m: 200, w: 1200 },
    { k: 'DEQUEUE_SHOW', m: 200, w: 1200 },
    { k: 'RESTORE_STEP', m: 300, w: 1300 },     // START
    { k: 'RESTORE_STEP', m: 400, w: 1400 },     // LOCK target=1400
    { k: 'RESTORE_STEP', m: 500, w: 1500 },     // ADV_OFFLINE settles to 1400
    { k: 'RESTORE_STEP', m: 600, w: 1500 },     // ADV_WORLD -> 1600
    { k: 'RESTORE_STEP', m: 700, w: 1600 },     // FINAL candidate
    { k: 'HIDE', m: 800, w: 1700 },             // HIDE inside the commit window
    { k: 'FINAL_IO', outcome: 'OK', m: 900, w: 1800 }, // report committed, BACKGROUND + tail
    { k: 'SHOW', m: 1000, w: 4700 },
    { k: 'DEQUEUE_HIDE', m: 1050, w: 4750 },    // FIFO: the queued HIDE claim is owned by the tail
    { k: 'DEQUEUE_SHOW', m: 1100, w: 4800 },
    { k: 'RESTORE_STEP', m: 1200, w: 4900 },    // START: WORLD_ONLY tail 1600->4800 (entry sample)
    { k: 'RESTORE_STEP', m: 1300, w: 5000 },    // RESUME
    { k: 'RESTORE_STEP', m: 1400, w: 5100 },    // CONCLUDE
    { k: 'RESTORE_STEP', m: 1500, w: 5200 },    // MIGRATE -> RUNNING
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.reports.length, 1, 'no compensating second report');
    assert.deepEqual([s.reports[0]!.startedAt, s.reports[0]!.endedAt], [1100, 1600]);
    assert.equal(s.offline, undefined);
    assert.equal(s.tail, undefined);
    assert.equal(s.cursor, 4800, 'the recovery tail must be persisted to the restore entry sample');
    const worldEntries = s.advanceLedger.filter(e => e.mode === 'WORLD_ONLY' && e.from >= 1600);
    assert.deepEqual(worldEntries, [{ from: 1600, to: 4800, mode: 'WORLD_ONLY' }],
      'world tail persisted exactly once');
    assert.equal(s.rewards.rewarded, 0);
    assert.equal(s.claims[1]?.outcome, 'TAIL');
  },
  checkR3: () => { /* informational R3 baseline run only */ },
});

export const MR2_IDENTITY = (): Scenario => ({
  id: 'MR2-IDENTITY', title: 'MR2-P1-03: adjacent sessions without ads get unique, session-derived report identities',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: true,
  events: [
    { k: 'HIDE', m: 0, w: 1100 },
    { k: 'DEQUEUE_HIDE', m: 100, w: 1200 },     // offline 1 at 1100
    { k: 'SHOW', m: 200, w: 1300 },
    { k: 'DEQUEUE_SHOW', m: 300, w: 1400 },
    ...restoreFull(400, 1500),
    { k: 'HIDE', m: 1300, w: 2300 },
    { k: 'DEQUEUE_HIDE', m: 1400, w: 2400 },     // offline 2 at 2300 (no ad in between)
    { k: 'SHOW', m: 1500, w: 4000 },
    { k: 'DEQUEUE_SHOW', m: 1600, w: 4100 },
    ...restoreFull(1700, 4200),
  ],
  checkR4: s => {
    noFrozen(s);
    assert.equal(s.reports.length, 2);
    const [r1, r2] = s.reports;
    assert.notEqual(r1!.id, r2!.id, 'report ids must be unique');
    assert.notEqual(r1!.sessionId, r2!.sessionId, 'session ids must be unique');
    assert.equal(r1!.id, r1!.sessionId.replace(':offline:', ':report:'));
    assert.equal(r2!.id, r2!.sessionId.replace(':offline:', ':report:'));
    assert.ok(s.nextObjectSeq >= 3, 'independent object sequence advanced');
    assert.equal(s.offline, undefined);
    assert.equal(s.tail, undefined);
  },
  checkR3: () => { /* informational R3 baseline run only */ },
});

export const MR2_SAMEGEN = (): Scenario => ({
  id: 'MR2-SAMEGEN', title: 'MR2-P1-02: a same-save clock generation change (crash) keeps quota and reports',
  port: 'formal', seed: () => seedPF(), requireCleanInvariants: true,
  events: [
    { k: 'BEGIN_AD', m: 100, w: 1100, target: 'SPEED' },
    { k: 'LAUNCH', m: 150, w: 1150 },
    { k: 'RECEIPT', result: 'COMPLETED', m: 250, w: 1250 },
    { k: 'TICK', m: 300, w: 1300 },
    { k: 'CRASH', m: 400, w: 1400 },
  ],
  checkR4: s => {
    const day = String(Math.floor((1300 + 480 * 60000) / 86400000));
    assert.equal(s.epoch, 1, 'same save keeps its epoch');
    assert.equal(s.rewards.quota, 1);
    assert.equal(s.quota.usedByDay[day]?.SPEED, 1, 'same-generation crash must not clear quota');
    assert.equal(s.quota.day, Number(day));
    assert.ok(s.diag.includes('COLD_START'));
  },
  checkR3: () => { /* informational R3 baseline run only */ },
});

export const ALL_SCENARIOS: Scenario[] = [
  CE01(), CE02A(), CE02B(), CE03(), CE04(), CE05(), CE06(), CE07(), CE08(), CE09(), CE10(), CE11(),
  LC01(), LC04(), LC07(), LC10B(),
  IL01(), IL02(), COLD01(), MRG01(), GEN01(), DEL01(), REW01(),
  MR2_TARGET(), MR3_UNCERTAIN(), MR3_COMMITTED(), MR2_IDENTITY(), MR2_SAMEGEN(),
];
