// RV6 CP1 verification: WP-A (lifecycle/FIFO/recovery responsibility) and WP-B
// (physical transactions). Runs the fixed candidate model plus the RV6 changes.
// The oracle here reads recorded snapshots independently; it never calls a
// transition to derive an expectation. Evidence: ../evidence/rv6-rework/cp1/.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { step, type R4Options } from './r4-model.ts';
import { seedPF, CFG, MR3_UNCERTAIN, MR3_COMMITTED } from './scenarios.ts';
import { checkInvariants, type Violation } from './invariants.ts';
import type { Event, ModelState, PortKind } from './types.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, '..', '..', 'evidence', 'rv6-rework', 'cp1');

interface StepRec {
  event: Event; rejected?: string; cursor: number; phase: string; visible: boolean; version: number;
  restore?: string; offline?: string; tail?: string; pendingTx?: string; exec?: string;
  claims: string[]; taskOrder: string[]; txLog: string[]; violations: Violation[];
}

function snap(ev: Event, s: ModelState, rejected?: string, violations: Violation[] = []): StepRec {
  return {
    event: ev, ...(rejected === undefined ? {} : { rejected }), cursor: s.cursor, phase: s.phase, visible: s.visible,
    version: s.version, ...(s.restore ? { restore: s.restore.step } : {}),
    ...(s.offline ? { offline: s.offline.id } : {}), ...(s.tail ? { tail: s.tail.reason } : {}),
    ...(s.pendingTx ? { pendingTx: s.pendingTx.kind } : {}), ...(s.exec ? { exec: `${s.exec.kind}${s.exec.version}` } : {}),
    claims: s.claims.map(c => `${c.version}:${c.consumed ? c.outcome ?? 'DONE' : 'OPEN'}`),
    taskOrder: s.taskOrder.map(t => `${t.kind}${t.version}`),
    txLog: s.txLog.map(t => `${t.kind}:${t.outcome}`),
    violations,
  };
}

function run(seed: ModelState, events: Event[], port: PortKind, opts: R4Options = {}) {
  let s = seed;
  const recs: StepRec[] = [];
  const pre: ModelState[] = [];
  const post: ModelState[] = [];
  let rejected = 0;
  for (const ev of events) {
    pre.push(s);
    const r = step(s, ev, CFG, port, opts);
    const v = checkInvariants(r.s, CFG, s);
    recs.push(snap(ev, r.s, r.rejected, v));
    if (r.rejected) rejected += 1;
    s = r.s;
    post.push(s);
  }
  return { final: s, recs, pre, post, rejected };
}

const results: { name: string; status: 'PASS' | 'FAIL'; detail?: unknown; error?: string; recs?: StepRec[] }[] = [];
function scenario(name: string, fn: () => unknown) {
  try {
    const detail = fn();
    results.push({ name, status: 'PASS', detail });
  } catch (e) {
    results.push({ name, status: 'FAIL', error: (e as Error).message });
  }
}

// ---------------------------------------------------------------- RV1-FIFO-01
// Same input as the CP0 RED counterexample. A stale restore must NOT clear the
// tail or publish RUNNING; the queued HIDE claim must become TAIL; the next SHOW
// restore may legally persist the world tail and publish RUNNING.
const RV1_EVENTS: Event[] = [
  ...MR3_COMMITTED().events.slice(0, 14),  // through DEQUEUE_SHOW (restore START pending, v4)
  { k: 'HIDE', m: 1250, w: 4950 },
  { k: 'SHOW', m: 1275, w: 4975 },
  { k: 'RESTORE_STEP', m: 1300, w: 5000 }, // START: stale restore persists world tail
  { k: 'RESTORE_STEP', m: 1400, w: 5100 }, // stale RESUME
  { k: 'RESTORE_STEP', m: 1500, w: 5200 }, // CONCLUDE
  { k: 'RESTORE_STEP', m: 1600, w: 5300 }, // stale MIGRATE must defer
  { k: 'DEQUEUE_HIDE', m: 1650, w: 5350 }, // HIDE claim -> TAIL (tail still owns)
  { k: 'DEQUEUE_SHOW', m: 1700, w: 5400 }, // new restore for v6
  { k: 'RESTORE_STEP', m: 1800, w: 5500 }, // START: world tail persists
  { k: 'RESTORE_STEP', m: 1900, w: 5600 }, // RESUME
  { k: 'RESTORE_STEP', m: 2000, w: 5700 }, // CONCLUDE
  { k: 'RESTORE_STEP', m: 2100, w: 5800 }, // MIGRATE -> legal RUNNING
];

scenario('RV1-FIFO-01', () => {
  const r = run(seedPF(), RV1_EVENTS, 'formal');
  const migPre = r.pre[19]!; const migPost = r.post[19]!;
  // stale MIGRATE (event index 17) must not release the tail or publish RUNNING
  assert.equal(migPre.tail?.reason, 'POST_FINAL_COMMITTED');
  assert.equal(migPost.tail?.reason, 'POST_FINAL_COMMITTED');
  assert.equal(migPost.phase, 'BACKGROUND');
  assert.equal(migPost.offline, undefined);
  const hidePost = r.post[20]!;
  assert.equal(hidePost.offline, undefined, 'TAIL claim must not open a new offline session');
  assert.equal(hidePost.claims[2]?.outcome, 'TAIL');
  const fin = r.final;
  assert.equal(fin.phase, 'RUNNING');
  assert.equal(fin.visible, true);
  assert.equal(fin.tail, undefined);
  assert.equal(fin.offline, undefined);
  assert.equal(fin.reports.length, 1, 'no second report');
  assert.equal(fin.nextObjectSeq, 2, 'exactly one offline identity was ever allocated');
  assert.equal(fin.cursor, 5500);
  assert.ok(r.recs.every(x => x.violations.length === 0), 'oracle must stay clean');
  return { cursor: fin.cursor, reports: fin.reports.length, nextObjectSeq: fin.nextObjectSeq };
});

// Negative control: the withdrawn stale-restore behavior must be detected.
scenario('RV1-FIFO-MUT-STALE', () => {
  const r = run(seedPF(), RV1_EVENTS, 'formal', { staleRestoreCompletes: true });
  const migrated = r.post[19]!;
  assert.equal(migrated.phase, 'RUNNING', 'mutation publishes RUNNING from the stale restore');
  const afterHide = r.post[20]!;
  assert.ok(afterHide.offline, 'mutation opens an illegal new offline');
  assert.ok(r.recs.some(x => x.violations.some(v => v.inv === 'INV-T16')), 'oracle must detect the illegal tail release');
  return { mutationOffline: afterHide.offline?.id, detected: true };
});

// ---------------------------------------------------------------- FRZ-E-01
// Frozen analog of r4-time-evidence.test.ts:213-232: a real HIDE whose offline
// create failed is taken over by the surviving claim after recovery; exactly one
// session/report is produced, with no second allowance.
scenario('FRZ-E-01', () => {
  const ev: Event[] = [
    { k: 'HIDE', m: 1000, w: 2000 },
    { k: 'DEQUEUE_HIDE', m: 1050, w: 2050 },
    { k: 'TX_IO', tx: 'OFFLINE_CREATE', outcome: 'IO_FAIL', m: 1100, w: 2100 },
    { k: 'SHOW', m: 1150, w: 2150 },
    { k: 'RECOVER', recovered: 'VALID', m: 3000, w: 3000 },
    { k: 'RESTORE_STEP', m: 3100, w: 3100 }, // START: claim takeover staged
    { k: 'TX_IO', tx: 'OFFLINE_CREATE', outcome: 'OK', m: 3200, w: 3200 },
    { k: 'RESTORE_STEP', m: 3300, w: 3300 }, // LOCK
    { k: 'TX_IO', tx: 'LOCK', outcome: 'OK', m: 3400, w: 3400 },
    { k: 'RESTORE_STEP', m: 3500, w: 3500 }, // ADV_OFFLINE
    { k: 'TX_IO', tx: 'OFFLINE_ADVANCE', outcome: 'OK', m: 3600, w: 3600 },
    { k: 'RESTORE_STEP', m: 3700, w: 3700 }, // ADV_WORLD
    { k: 'TX_IO', tx: 'WORLD_TAIL', outcome: 'OK', m: 3800, w: 3800 },
    { k: 'RESTORE_STEP', m: 3900, w: 3900 }, // FINAL
    { k: 'FINAL_IO', outcome: 'OK', m: 4000, w: 4000 },
    { k: 'RESTORE_STEP', m: 4100, w: 4100 }, // RESUME
    { k: 'RESTORE_STEP', m: 4200, w: 4200 }, // CONCLUDE
    { k: 'RESTORE_STEP', m: 4300, w: 4300 }, // MIGRATE
  ];
  const r = run(seedPF(), ev, 'formal', { stagedTx: true });
  const failed = r.post[2]!;
  assert.equal(failed.persistence, 'FROZEN');
  assert.equal(failed.offline, undefined);
  assert.equal(failed.claims[0]?.consumed, false);
  const takeover = r.post[6]!;
  assert.equal(takeover.offline?.id, '1:offline:1', 'the failed create is rebuilt with the same identity');
  assert.equal(takeover.claims[0]?.outcome, 'OWNED');
  const fin = r.final;
  assert.equal(fin.phase, 'RUNNING');
  assert.equal(fin.reports.length, 1);
  assert.deepEqual([fin.reports[0]!.startedAt, fin.reports[0]!.endedAt], [2000, 3700]);
  assert.equal(fin.offline, undefined);
  assert.equal(fin.nextObjectSeq, 2);
  assert.ok(r.recs.every(x => x.violations.length === 0));
  return { report: fin.reports[0], tx: fin.txLog };
});

// ---------------------------------------------------------------- FRZ-F-01
// Ordinary online write failure (no HIDE, no claim): the frozen same-process
// synthesis path must still create the session on recovery.
scenario('FRZ-F-01', () => {
  const ev: Event[] = [
    { k: 'MIGRATE', m: 100, w: 1100 },
    { k: 'TX_IO', tx: 'MIGRATE', outcome: 'IO_FAIL', m: 200, w: 1200 },
    { k: 'RECOVER', recovered: 'VALID', m: 2000, w: 2000 },
    { k: 'RESTORE_STEP', m: 2100, w: 2100 }, // START: ordinary synthesis staged
    { k: 'TX_IO', tx: 'OFFLINE_CREATE', outcome: 'OK', m: 2200, w: 2200 },
    { k: 'RESTORE_STEP', m: 2300, w: 2300 }, // LOCK
    { k: 'TX_IO', tx: 'LOCK', outcome: 'OK', m: 2400, w: 2400 },
    { k: 'RESTORE_STEP', m: 2500, w: 2500 }, // ADV_OFFLINE
    { k: 'TX_IO', tx: 'OFFLINE_ADVANCE', outcome: 'OK', m: 2600, w: 2600 },
    { k: 'RESTORE_STEP', m: 2700, w: 2700 }, // ADV_WORLD
    { k: 'TX_IO', tx: 'WORLD_TAIL', outcome: 'OK', m: 2800, w: 2800 },
    { k: 'RESTORE_STEP', m: 2900, w: 2900 }, // FINAL
    { k: 'FINAL_IO', outcome: 'OK', m: 3000, w: 3000 },
    { k: 'RESTORE_STEP', m: 3100, w: 3100 },
    { k: 'RESTORE_STEP', m: 3200, w: 3200 },
    { k: 'RESTORE_STEP', m: 3300, w: 3300 },
    { k: 'TX_IO', tx: 'MIGRATE', outcome: 'OK', m: 3400, w: 3400 },
  ];
  const r = run(seedPF(), ev, 'formal', { stagedTx: true });
  const failed = r.post[1]!;
  assert.equal(failed.persistence, 'FROZEN');
  const synth = r.post[4]!;
  assert.equal(synth.offline?.id, '1:offline:1');
  const fin = r.final;
  assert.equal(fin.phase, 'RUNNING');
  assert.equal(fin.reports.length, 1);
  assert.deepEqual([fin.reports[0]!.startedAt, fin.reports[0]!.endedAt], [1000, 2700]);
  assert.equal(fin.claims.length, 0);
  assert.ok(r.recs.every(x => x.violations.length === 0));
  return { report: fin.reports[0], tx: fin.txLog };
});

// ---------------------------------------------------------------- FRZ-C-01
// Existing MR3-UNCERTAIN scenario: a confirmed/uncertain final never opens a new
// offline session on same-process recovery; the tail owns the interval.
scenario('FRZ-C-01', () => {
  const sc = MR3_UNCERTAIN();
  const r = run(sc.seed(), sc.events, 'formal');
  const fin = r.final;
  assert.equal(fin.phase, 'RUNNING');
  assert.equal(fin.reports.length, 1);
  assert.equal(fin.offline, undefined);
  assert.equal(fin.tail, undefined);
  assert.equal(fin.nextObjectSeq, 2);
  assert.equal(fin.rewards.gold + fin.rewards.quota, 0);
  assert.ok(r.recs.every(x => x.violations.length === 0));
  return { cursor: fin.cursor, reports: fin.reports.length };
});

// ---------------------------------------------------------------- TX-AD-01
// Two independent ad commits: COMPLETED confirmed, REWARDED failed, then recovery
// completes REWARDED exactly once.
scenario('TX-AD-01', () => {
  const ev: Event[] = [
    { k: 'BEGIN_AD', m: 100, w: 1100, target: 'SPEED' },
    { k: 'LAUNCH', m: 150, w: 1150 },
    { k: 'RECEIPT', result: 'COMPLETED', m: 250, w: 1250 },
    { k: 'TICK', m: 300, w: 1300 }, // stages AD_COMPLETED
    { k: 'TX_IO', tx: 'AD_COMPLETED', outcome: 'OK', m: 350, w: 1350 },
    { k: 'TX_IO', tx: 'AD_REWARDED', outcome: 'IO_FAIL', m: 400, w: 1400 },
    { k: 'RECOVER', recovered: 'VALID', m: 900, w: 1300 },
    { k: 'RESTORE_STEP', m: 1000, w: 1300 }, // START (no synthesis: w == cursor)
    { k: 'RESTORE_STEP', m: 1100, w: 1300 }, // RESUME -> CONCLUDE
    { k: 'RESTORE_STEP', m: 1200, w: 1300 }, // CONCLUDE stages AD_REWARDED
    { k: 'TX_IO', tx: 'AD_REWARDED', outcome: 'OK', m: 1300, w: 1300 },
    { k: 'TICK', m: 1400, w: 1400 },
  ];
  const r = run(seedPF(), ev, 'formal', { stagedTx: true });
  const completedOnly = r.post[4]!;
  assert.equal(completedOnly.request?.status, 'COMPLETED');
  assert.equal(completedOnly.rewards.completed, 1);
  assert.equal(completedOnly.rewards.rewarded, 0, 'legal COMPLETED-only intermediate state');
  assert.equal(completedOnly.pendingTx?.kind, 'AD_REWARDED', 'the second commit is separately staged');
  const failed = r.post[5]!;
  assert.equal(failed.persistence, 'FROZEN');
  assert.equal(failed.request?.status, 'COMPLETED');
  assert.equal(failed.rewards.rewarded, 0);
  const fin = r.final;
  assert.equal(fin.request?.status, 'REWARDED');
  assert.equal(fin.rewards.completed, 1);
  assert.equal(fin.rewards.rewarded, 1, 'exactly one reward');
  const day = String(Math.floor((fin.cursor + 480 * 60000) / 86400000));
  assert.equal(fin.quota.usedByDay[day]?.SPEED, 1);
  assert.ok(r.recs.every(x => x.violations.length === 0));
  return { status: fin.request?.status, completed: fin.rewards.completed, rewarded: fin.rewards.rewarded };
});

// ---------------------------------------------------------------- TX-AD-02
// UNCERTAIN_APPLIED COMPLETED adoption + duplicate recovery must not double reward.
scenario('TX-AD-02', () => {
  const ev: Event[] = [
    { k: 'BEGIN_AD', m: 100, w: 1100, target: 'SPEED' },
    { k: 'LAUNCH', m: 150, w: 1150 },
    { k: 'RECEIPT', result: 'COMPLETED', m: 250, w: 1250 },
    { k: 'TICK', m: 300, w: 1300 },
    { k: 'TX_IO', tx: 'AD_COMPLETED', outcome: 'UNCERTAIN_APPLIED', m: 350, w: 1350 },
    { k: 'RECOVER', recovered: 'VALID', m: 900, w: 1300 },
    { k: 'RESTORE_STEP', m: 1000, w: 1300 },
    { k: 'RESTORE_STEP', m: 1100, w: 1300 },
    { k: 'RESTORE_STEP', m: 1200, w: 1300 }, // CONCLUDE stages AD_REWARDED
    { k: 'TX_IO', tx: 'AD_REWARDED', outcome: 'OK', m: 1300, w: 1300 },
    { k: 'TICK', m: 1400, w: 1400 },
  ];
  const r = run(seedPF(), ev, 'formal', { stagedTx: true });
  const adopted = r.post[4]!;
  assert.equal(adopted.persistence, 'FROZEN');
  assert.equal(adopted.request?.status, 'COMPLETED');
  assert.equal(adopted.rewards.completed, 1);
  assert.equal(adopted.rewards.rewarded, 0);
  const fin = r.final;
  assert.equal(fin.request?.status, 'REWARDED');
  assert.equal(fin.rewards.rewarded, 1);
  assert.equal(fin.rewards.completed, 1);
  assert.ok(r.recs.every(x => x.violations.length === 0));
  return { status: fin.request?.status, rewarded: fin.rewards.rewarded };
});

// ---------------------------------------------------------------- TX-TAIL-01
// A tail world commit may be lost/unconfirmed; RUNNING must not be published and
// the recovery must retry the WORLD_ONLY tail exactly once.
scenario('TX-TAIL-01', () => {
  const seed = seedPF();
  seed.cursor = 1600; seed.highWater = 1600; seed.nextObjectSeq = 2;
  seed.phase = 'BACKGROUND'; seed.visible = false;
  seed.reports.push({
    id: '1:report:1', sessionId: '1:offline:1', startedAt: 1100, endedAt: 1600, deadline: 3_601_100,
    settledUntil: 1400, target: 1400, fromSession: true, adRewardGold: 100,
    claimExpiresAt: 1600 + 86_400_000, adClaimed: false,
  });
  seed.advanceLedger.push({ from: 1100, to: 1400, mode: 'OFFLINE_REPORT' }, { from: 1400, to: 1600, mode: 'WORLD_ONLY' });
  seed.tail = { reason: 'POST_FINAL_COMMITTED', reportId: '1:report:1', originCursor: 1600, persistedThrough: 1600 };
  const ev: Event[] = [
    { k: 'SHOW', m: 2000, w: 3000 },
    { k: 'DEQUEUE_SHOW', m: 2100, w: 3100 },
    { k: 'RESTORE_STEP', m: 2200, w: 3200 }, // START stages WORLD_TAIL -> 3200
    { k: 'TX_IO', tx: 'WORLD_TAIL', outcome: 'UNCERTAIN_NOT_APPLIED', m: 2300, w: 3300 },
    { k: 'RECOVER', recovered: 'VALID', m: 2400, w: 3400 },
    { k: 'RESTORE_STEP', m: 2500, w: 3500 }, // START retries WORLD_TAIL -> 3500
    { k: 'TX_IO', tx: 'WORLD_TAIL', outcome: 'OK', m: 2600, w: 3600 },
    { k: 'RESTORE_STEP', m: 2700, w: 3700 }, // RESUME
    { k: 'RESTORE_STEP', m: 2800, w: 3800 }, // CONCLUDE
    { k: 'RESTORE_STEP', m: 2900, w: 3900 }, // MIGRATE
  ];
  const r = run(seed, ev, 'formal', { stagedTx: true });
  const failed = r.post[3]!;
  assert.equal(failed.persistence, 'FROZEN');
  assert.equal(failed.tail?.persistedThrough, 1600, 'failed tail commit must not advance persistedThrough');
  assert.equal(failed.cursor, 1600);
  const fin = r.final;
  assert.equal(fin.phase, 'RUNNING');
  assert.equal(fin.tail, undefined);
  assert.equal(fin.offline, undefined);
  assert.equal(fin.cursor, 3500);
  const world = fin.advanceLedger.filter(e => e.mode === 'WORLD_ONLY' && e.from >= 1600);
  assert.deepEqual(world, [{ from: 1600, to: 3500, mode: 'WORLD_ONLY' }], 'tail persisted exactly once');
  assert.ok(r.recs.every(x => x.violations.length === 0));
  return { cursor: fin.cursor, world };
});

// ---------------------------------------------------------------- TX-MIG-01
// A migration commit in flight while HIDE arrives: the commit lands, then the
// queued HIDE task opens the session; nothing is lost or double-committed.
scenario('TX-MIG-01', () => {
  const ev: Event[] = [
    { k: 'MIGRATE', m: 100, w: 1100 },
    { k: 'HIDE', m: 150, w: 1150 },
    { k: 'TX_IO', tx: 'MIGRATE', outcome: 'OK', m: 200, w: 1200 },
    { k: 'DEQUEUE_HIDE', m: 250, w: 1250 },
    { k: 'TX_IO', tx: 'OFFLINE_CREATE', outcome: 'OK', m: 300, w: 1300 },
  ];
  const r = run(seedPF(), ev, 'formal', { stagedTx: true });
  const fin = r.final;
  assert.equal(fin.configVersion, 2);
  assert.equal(fin.offline?.id, '1:offline:1');
  assert.equal(fin.claims[0]?.outcome, 'OWNED');
  assert.equal(fin.phase, 'BACKGROUND');
  assert.ok(r.recs.every(x => x.violations.length === 0));
  return { configVersion: fin.configVersion, offline: fin.offline?.id };
});

// ---------------------------------------------------------------- FIFO-ORDER-01
scenario('FIFO-ORDER-01', () => {
  const ev: Event[] = [
    { k: 'HIDE', m: 100, w: 1100 },
    { k: 'SHOW', m: 100, w: 1100 },
    { k: 'DEQUEUE_SHOW', m: 150, w: 1150 }, // out of order -> rejected
    { k: 'DEQUEUE_HIDE', m: 150, w: 1150 }, // ZERO
    { k: 'DEQUEUE_SHOW', m: 200, w: 1200 },
    { k: 'RESTORE_STEP', m: 300, w: 1300 },
    { k: 'RESTORE_STEP', m: 400, w: 1400 },
    { k: 'RESTORE_STEP', m: 500, w: 1500 },
    { k: 'RESTORE_STEP', m: 600, w: 1600 },
  ];
  const r = run(seedPF(), ev, 'formal');
  assert.equal(r.recs[2]!.rejected, 'FIFO_ORDER');
  assert.equal(r.final.claims[0]?.outcome, 'ZERO');
  assert.equal(r.final.offline, undefined);
  assert.equal(r.final.phase, 'RUNNING');
  assert.ok(r.recs.every(x => x.violations.length === 0));
  return { rejected: r.recs[2]!.rejected };
});

// ---------------------------------------------------------------- write evidence
mkdirSync(OUT_DIR, { recursive: true });
const evidence = {
  env: {
    node: process.version, platform: process.platform, arch: process.arch,
    generatedAtUtc: new Date().toISOString(),
    candidate: 'b1531e9117e9c9fbc6562c6eb09fb63b1f0fdd7f + RV6 WP-A/WP-B model changes',
    mode: 'AUTO for RV1/FIFO/C scenarios; STAGED (stagedTx) for FRZ/TX transaction scenarios',
  },
  results: results.map(x => ({ name: x.name, status: x.status, ...(x.detail === undefined ? {} : { detail: x.detail }), ...(x.error ? { error: x.error } : {}), ...(process.env.RV6_FULL_TRACE === '1' ? { recs: x.recs } : {}) })),
};
writeFileSync(join(OUT_DIR, 'rv6-cp1-verify.json'), JSON.stringify(evidence, null, 2) + '\n');
const failed = results.filter(x => x.status === 'FAIL');
for (const x of results) console.log(`${x.status} ${x.name}${x.error ? `: ${x.error}` : ''}`);
console.log(JSON.stringify({ total: results.length, failed: failed.length, evidence: 'evidence/rv6-rework/cp1/rv6-cp1-verify.json' }));
if (failed.length > 0) process.exitCode = 1;
