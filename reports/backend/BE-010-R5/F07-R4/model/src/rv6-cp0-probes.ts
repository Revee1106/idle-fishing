// RV6 CP0 probes: dynamically reproduce reviewed counterexamples against the fixed
// b1531e9 candidate model (this file is NOT part of the candidate evidence; it is a
// new RV6 RED baseline). The oracle below is an independent observation of the
// recorded transition/state snapshots; it never calls a transition function to
// derive its expectation.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { step } from './r4-model.ts';
import { seedPF, seedUnproven, CFG, MR3_COMMITTED } from './scenarios.ts';
import { checkInvariants, type Violation } from './invariants.ts';
import type { Event, ModelState } from './types.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, '..', '..', 'evidence', 'rv6-rework', 'cp0');

interface Snapshot {
  index: number;
  event: string;
  rejected?: string;
  cursor: number;
  highWater: number;
  visible: boolean;
  version: number;
  phase: string;
  restore?: { step: string; showVersion: number; synth: string };
  offline?: { id: string; startedAt: number; target?: number };
  tail?: { reason: string; originCursor: number; persistedThrough: number };
  pendingFinal?: string;
  claims: { version: number; a?: number; consumed: boolean; outcome?: string }[];
  hideQueue: number;
  showTasks: number[];
  reports: { id: string; startedAt: number; endedAt: number; settledUntil: number; target?: number }[];
  rewards: { gold: number; quota: number; completed: number; rewarded: number };
  diag: string[];
  invariantViolations: Violation[];
}

function snap(index: number, ev: Event, s: ModelState): Snapshot {
  return {
    index, event: ev.k, cursor: s.cursor, highWater: s.highWater, visible: s.visible,
    version: s.version, phase: s.phase,
    ...(s.restore ? { restore: { step: s.restore.step, showVersion: s.restore.showVersion, synth: s.restore.synth } } : {}),
    ...(s.offline ? { offline: { id: s.offline.id, startedAt: s.offline.startedAt, ...(s.offline.target === undefined ? {} : { target: s.offline.target }) } } : {}),
    ...(s.tail ? { tail: { reason: s.tail.reason, originCursor: s.tail.originCursor, persistedThrough: s.tail.persistedThrough } } : {}),
    ...(s.pendingFinal ? { pendingFinal: s.pendingFinal.reportId } : {}),
    claims: s.claims.map(c => ({ version: c.version, ...(c.a === undefined ? {} : { a: c.a }), consumed: c.consumed, ...(c.outcome === undefined ? {} : { outcome: c.outcome }) })),
    hideQueue: s.hideQueue, showTasks: [...s.showTasks],
    reports: s.reports.map(r => ({ id: r.id, startedAt: r.startedAt, endedAt: r.endedAt, settledUntil: r.settledUntil, ...(r.target === undefined ? {} : { target: r.target }) })),
    rewards: { ...s.rewards }, diag: [...s.diag],
    invariantViolations: [],
  };
}

function run(seed: ModelState, events: Event[]) {
  let s = seed;
  const snaps: Snapshot[] = [];
  const pre: ModelState[] = [];
  const post: ModelState[] = [];
  events.forEach((ev, i) => {
    pre.push(s);
    const r = step(s, ev, CFG, 'formal');
    const violations = checkInvariants(r.s, CFG, s);
    const item = snap(i, ev, r.s);
    if (r.rejected) item.rejected = r.rejected;
    item.invariantViolations = violations;
    snaps.push(item);
    s = r.s;
    post.push(s);
  });
  return { final: s, snaps, pre, post };
}

// ---------------------------------------------------------------- Probe A: RV1-P1-01
// Prefix: MR3-COMMITTED events 1..14 (ends at the first RESTORE_STEP/START).
// The appended HIDE/SHOW occur while that stale restore is still active; the old
// restore then completes RESUME/CONCLUDE/MIGRATE even though its showVersion is
// outdated, releases the tail, publishes RUNNING, and the pending HIDE claim then
// opens a brand-new offline session/allowance without a legal RUNNING boundary.
function probeA() {
  const committed = MR3_COMMITTED();
  const prefix: Event[] = committed.events.slice(0, 14);
  const attack: Event[] = [
    { k: 'HIDE', m: 1250, w: 4950 },
    { k: 'SHOW', m: 1275, w: 4975 },
    { k: 'RESTORE_STEP', m: 1300, w: 5000 }, // RESUME with stale showVersion
    { k: 'RESTORE_STEP', m: 1400, w: 5100 }, // CONCLUDE
    { k: 'RESTORE_STEP', m: 1500, w: 5200 }, // MIGRATE: tail cleared, RUNNING
    { k: 'DEQUEUE_HIDE', m: 1550, w: 5250 }, // new offline without legal boundary
  ];
  const res = run(seedPF(), [...prefix, ...attack]);
  const n = prefix.length;
  const migratePre = res.pre[n + 4]!;
  const migratePost = res.post[n + 4]!;
  const hidePost = res.post[n + 5]!;

  // Independent oracle: a tail release / RUNNING publication is legal only when the
  // completing restore matches the current visibility version, every claim created
  // up to that version is consumed, and no notification task is still queued.
  const staleRestore = migratePre.restore !== undefined && migratePre.restore.showVersion !== migratePre.version;
  const pendingClaims = migratePre.claims.filter(c => !c.consumed && c.version <= migratePre.version);
  const queuedShow = migratePre.showTasks.length > 0;
  const illegalRunPublication = migratePre.restore?.step === 'MIGRATE' &&
    migratePre.tail !== undefined &&
    migratePost.phase === 'RUNNING' && migratePost.visible && migratePost.tail === undefined &&
    (staleRestore || pendingClaims.length > 0 || queuedShow);
  const illegalNewOffline = hidePost.offline !== undefined && !migratePre.offline &&
    migratePre.restore?.showVersion !== migratePre.version;
  return {
    id: 'RV1-P1-01', title: 'stale restore releases tail, publishes RUNNING and a pending claim opens a new offline',
    reproduced: illegalRunPublication && illegalNewOffline,
    oracle: {
      illegalRunPublication, illegalNewOffline, staleRestore,
      pendingClaimVersions: pendingClaims.map(c => c.version),
      queuedShowTasks: migratePre.showTasks,
      migratePreVersion: migratePre.version, migratePreRestoreShowVersion: migratePre.restore?.showVersion,
      newOfflineId: hidePost.offline?.id, newOfflineStartedAt: hidePost.offline?.startedAt,
      newOfflineCursor: hidePost.cursor,
    },
    candidateInvariantViolations: res.snaps.flatMap(x => x.invariantViolations),
    steps: res.snaps,
  };
}

// ---------------------------------------------- Probe B: RV3-P2-03 (two commits)
// The same transition performs the COMPLETED publication and the REWARDED commit:
// one physical step increments both counters, so no legal intermediate state
// (COMPLETED confirmed, REWARDED pending/failed) is expressible.
function probeB() {
  const seed = seedPF();
  const events: Event[] = [
    { k: 'BEGIN_AD', m: 100, w: 1100, target: 'SPEED' },
    { k: 'LAUNCH', m: 150, w: 1150 },
    { k: 'RECEIPT', result: 'COMPLETED', m: 250, w: 1250 },
    { k: 'TICK', m: 300, w: 1300 }, // receipt processing performs both commits
  ];
  const res = run(seed, events);
  const receiptPre = res.pre[3]!;
  const receiptPost = res.post[3]!;
  const dc = receiptPost.rewards.completed - receiptPre.rewards.completed;
  const dr = receiptPost.rewards.rewarded - receiptPre.rewards.rewarded;
  const combinedInOneTransition = dc === 1 && dr === 1;
  return {
    id: 'RV3-P2-03', title: 'COMPLETED and REWARDED increments occur in one transition; no legal intermediate state',
    reproduced: combinedInOneTransition,
    oracle: { completedDelta: dc, rewardedDelta: dr, transitionEvent: 'TICK after RECEIPT' },
    candidateInvariantViolations: res.snaps.flatMap(x => x.invariantViolations),
    steps: res.snaps,
  };
}

// ---------------------------------------------- Probe C: RV4-P1-01 (HIDE gate)
// Seed C=H=10000 (unproven baseline). The HIDE notification arrives at wall=7000
// (H-w=3000>tol). The first DEQUEUE_HIDE must fail per the frozen business sample
// gate and keep responsibility; the candidate instead consumes the claim, opens
// the offline session and continues, i.e. the frozen gate is skipped entirely.
function probeC() {
  const seed = seedUnproven(1000, 10000, 0, 10000);
  const events: Event[] = [
    { k: 'HIDE', m: 0, w: 7000 },
    { k: 'SHOW', m: 200, w: 11000 },
    { k: 'DEQUEUE_HIDE', m: 100, w: 7500 },
  ];
  const res = run(seed, events);
  const firstDequeue = res.post[2]!;
  const claim = firstDequeue.claims[0]!;
  const candidateConsumedWithOffline = claim.consumed && firstDequeue.offline !== undefined;
  const frozenGateViolated = candidateConsumedWithOffline && (seed.highWater - 7500 > CFG.tol || claim.a === undefined);
  return {
    id: 'RV4-P1-01', title: 'HIDE sample outside the frozen business gate still creates the offline session',
    reproduced: frozenGateViolated,
    oracle: {
      hideHighWaterMinusWall: seed.highWater - 7000, tol: CFG.tol,
      firstDequeueClaim: claim, offline: firstDequeue.offline ?? null,
      diag: firstDequeue.diag,
    },
    candidateInvariantViolations: res.snaps.flatMap(x => x.invariantViolations),
    steps: res.snaps,
  };
}

const probes = [probeA(), probeB(), probeC()];
mkdirSync(OUT_DIR, { recursive: true });
const env = {
  node: process.version, platform: process.platform, arch: process.arch,
  generatedAtUtc: new Date().toISOString(),
  sourceIdentity: 'reports/backend/BE-010-R5/F07-R4/model/src/{rv6-cp0-probes,r4-model,scenarios,engine-common,invariants,types}.ts',
  candidateModelTree: 'b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f + governance-only appends (7f260cd at handover)',
  method: 'deterministic step-by-step replay; independent oracle reads only recorded snapshots',
};
writeFileSync(join(OUT_DIR, 'rv6-cp0-probes.json'), JSON.stringify({ env, probes }, null, 2) + '\n');
for (const p of probes) {
  console.log(JSON.stringify({ probe: p.id, reproduced: p.reproduced, oracle: p.oracle, candidateInvariantViolationCount: p.candidateInvariantViolations.length }));
}
console.log(JSON.stringify({ written: 'evidence/rv6-rework/cp0/rv6-cp0-probes.json' }));
