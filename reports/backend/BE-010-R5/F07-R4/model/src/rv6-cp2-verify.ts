// RV6 CP2 verification: WP-C (time coordinates, frozen gates, ad evidence) and
// WP-D (async identity, orphan liveness, NEWGEN isolation). Independent assertions
// read recorded snapshots; evidence: ../evidence/rv6-rework/cp2/.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { step } from './r4-model.ts';
import { seedPF, seedUnproven, CFG } from './scenarios.ts';
import { checkInvariants, type Violation } from './invariants.ts';
import type { Event, ModelState, PortKind } from './types.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, '..', '..', 'evidence', 'rv6-rework', 'cp2');

function run(seed: ModelState, events: Event[], port: PortKind = 'formal') {
  let s = seed;
  const pre: ModelState[] = [];
  const post: ModelState[] = [];
  const violations: Violation[][] = [];
  const rejected: (string | undefined)[] = [];
  for (const ev of events) {
    pre.push(s);
    const r = step(s, ev, CFG, port);
    rejected.push(r.rejected);
    violations.push(checkInvariants(r.s, CFG, s));
    s = r.s;
    post.push(s);
  }
  return { final: s, pre, post, violations, rejected };
}

const results: { name: string; status: 'PASS' | 'FAIL'; detail?: unknown; error?: string }[] = [];
function scenario(name: string, fn: () => unknown) {
  try {
    results.push({ name, status: 'PASS', detail: fn() });
  } catch (e) {
    results.push({ name, status: 'FAIL', error: (e as Error).message });
  }
}

function restoreTail(m0: number): Event[] {
  return [
    { k: 'RESTORE_STEP', m: m0 + 100, w: m0 + 100 },
    { k: 'RESTORE_STEP', m: m0 + 200, w: m0 + 200 },
    { k: 'RESTORE_STEP', m: m0 + 300, w: m0 + 300 },
    { k: 'RESTORE_STEP', m: m0 + 400, w: m0 + 400 },
    { k: 'RESTORE_STEP', m: m0 + 500, w: m0 + 500 },
    { k: 'FINAL_IO', outcome: 'OK', m: m0 + 600, w: m0 + 600 },
    { k: 'RESTORE_STEP', m: m0 + 700, w: m0 + 700 },
    { k: 'RESTORE_STEP', m: m0 + 800, w: m0 + 800 },
    { k: 'RESTORE_STEP', m: m0 + 900, w: m0 + 900 },
  ];
}

// ------------------------------------------------ CP2-TARGET-SAMPLE-01/02
// RV2-P1-01: the first LOCK must reuse the restore-entry sample (gate base), not
// a later micro-step wall; a rollback or jump in the LOCK step must not change it.
for (const [label, lockWall] of [['ROLLBACK', 1999], ['JUMP', 9000]] as const) {
  scenario(`CP2-TARGET-${label}-01`, () => {
    const ev: Event[] = [
      { k: 'HIDE', m: 100, w: 1100 },
      { k: 'DEQUEUE_HIDE', m: 100, w: 1100 },
      { k: 'SHOW', m: 500, w: 3000 },
      { k: 'DEQUEUE_SHOW', m: 500, w: 3000 }, // entry sample = 3000
      { k: 'RESTORE_STEP', m: 600, w: 3100 },
      { k: 'RESTORE_STEP', m: 700, w: lockWall }, // LOCK step sample is irrelevant
      { k: 'RESTORE_STEP', m: 800, w: 3200 },
      { k: 'RESTORE_STEP', m: 900, w: 3300 },
      { k: 'RESTORE_STEP', m: 1000, w: 3400 },
      { k: 'FINAL_IO', outcome: 'OK', m: 1100, w: 3500 },
      { k: 'RESTORE_STEP', m: 1200, w: 3600 },
      { k: 'RESTORE_STEP', m: 1300, w: 3700 },
      { k: 'RESTORE_STEP', m: 1400, w: 3800 },
    ];
    const r = run(seedPF(), ev);
    const rep = r.final.reports[0]!;
    assert.equal(r.final.phase, 'RUNNING');
    assert.equal(rep.target, 3000, 'target must be the entry sample');
    assert.equal(rep.settledUntil, 3000);
    assert.ok(rep.target! >= rep.startedAt);
    assert.ok(r.violations.every(v => v.length === 0));
    return { target: rep.target, settledUntil: rep.settledUntil, endedAt: rep.endedAt };
  });
}

// ------------------------------------------------ CP2-HIDEGATE-01
// RV4-P1-01: the first DEQUEUE_HIDE outside the frozen business sample gate must
// write nothing and keep the claim; the clock-corrected retry completes.
scenario('CP2-HIDEGATE-01', () => {
  const ev: Event[] = [
    { k: 'HIDE', m: 0, w: 7000 },
    { k: 'SHOW', m: 200, w: 11000 },
    { k: 'DEQUEUE_HIDE', m: 100, w: 7500 },  // H-w = 2500 > tol(2000): zero writes
    { k: 'DEQUEUE_SHOW', m: 200, w: 11000 }, // FIFO: SHOW takes over the claim (corrected sample)
    { k: 'RESTORE_STEP', m: 300, w: 11100 },
    { k: 'RESTORE_STEP', m: 400, w: 11200 },
    { k: 'RESTORE_STEP', m: 500, w: 11300 },
    { k: 'RESTORE_STEP', m: 600, w: 11400 },
    { k: 'RESTORE_STEP', m: 700, w: 11500 },
    { k: 'FINAL_IO', outcome: 'OK', m: 800, w: 11600 },
    { k: 'RESTORE_STEP', m: 900, w: 11700 },
    { k: 'RESTORE_STEP', m: 1000, w: 11800 },
    { k: 'RESTORE_STEP', m: 1100, w: 11900 },
  ];
  const r = run(seedUnproven(1000, 10000, 0, 10000), ev);
  const first = r.post[2]!;
  assert.equal(first.offline, undefined, 'first dequeue must not create a session');
  assert.equal(first.claims[0]?.consumed, false, 'claim preserved');
  assert.equal(first.cursor, 1000, 'zero illegal writes');
  assert.ok(first.diag.includes('HIDE_CLOCK_ERROR'));
  const retry = r.post[3]!;
  assert.equal(retry.offline?.startedAt, 1000);
  assert.equal(retry.claims[0]?.outcome, 'OWNED');
  const fin = r.final;
  assert.equal(fin.phase, 'RUNNING');
  assert.equal(fin.reports.length, 1);
  assert.deepEqual([fin.reports[0]!.startedAt, fin.reports[0]!.endedAt], [1000, 11400]);
  assert.ok(r.violations.every(v => v.length === 0));
  return { firstAttempt: { cursor: first.cursor, offline: null }, report: fin.reports[0] };
});

// ------------------------------------------------ CP2-EVID-DEGRADE-01
// RV4-P1-02: an observed cross-axis deviation beyond tolerance degrades the ad
// evidence only; business continues and the in-flight request gets a bounded end.
scenario('CP2-EVID-DEGRADE-01', () => {
  const ev: Event[] = [
    { k: 'BEGIN_AD', m: 100, w: 1100, target: 'SPEED' },
    { k: 'LAUNCH', m: 150, w: 1150 },
    { k: 'TICK', m: 1000, w: 100_000 }, // 98s cross-axis deviation
    { k: 'RECEIPT', result: 'COMPLETED', m: 1100, w: 100_100 },
  ];
  const r = run(seedPF(), ev);
  const degraded = r.post[2]!;
  assert.equal(degraded.request?.broken, true);
  assert.equal(degraded.request?.status, 'FAILED');
  assert.equal(degraded.request?.failureCode, 'AD_ABANDONED');
  assert.equal(degraded.rewards.rewarded, 0);
  assert.ok(degraded.diag.includes('CLOCK_CROSS_DEGRADED'));
  assert.equal(r.rejected[3], 'NO_SESSION', 'late callback after the bounded terminal is rejected');
  assert.ok(r.violations.every(v => v.length === 0));
  return { status: degraded.request?.status, failureCode: degraded.request?.failureCode, diag: degraded.diag };
});

scenario('CP2-EVID-LEGAL-01', () => {
  const ev: Event[] = [
    { k: 'BEGIN_AD', m: 100, w: 1100, target: 'SPEED' },
    { k: 'LAUNCH', m: 150, w: 1150 },
    { k: 'TICK', m: 1000, w: 1150 }, // deviation 750 <= tol
    { k: 'RECEIPT', result: 'COMPLETED', m: 1100, w: 1200 },
    { k: 'TICK', m: 1200, w: 1250 },
  ];
  const r = run(seedPF(), ev);
  const fin = r.final;
  assert.equal(fin.request?.status, 'REWARDED');
  assert.equal(fin.request?.completedAt, 2100);
  assert.equal(fin.rewards.rewarded, 1);
  assert.ok(r.violations.every(v => v.length === 0));
  return { status: fin.request?.status, completedAt: fin.request?.completedAt };
});

// ------------------------------------------------ CP2-AWAY-01
// RV5-P1-02: a SHOW notification does not end the away responsibility; a callback
// registered during a visible restore still maps on the away wall axis. Window
// edges edgesAt-1 / expiresAt / expiresAt+1 are covered.
for (const [label, logical] of [['-1', 61_099], ['0', 61_100], ['+1', 61_101]] as const) {
  scenario(`CP2-AWAY-${label}`, () => {
    const ev: Event[] = [
      { k: 'BEGIN_AD', m: 100, w: 1100, target: 'SPEED' },
      { k: 'LAUNCH', m: 150, w: 1150 },
      { k: 'HIDE', m: 200, w: 1200 },
      { k: 'DEQUEUE_HIDE', m: 200, w: 1200 },
      { k: 'SHOW', m: 300, w: 1300 },
      { k: 'DEQUEUE_SHOW', m: 300, w: 1300 },
      { k: 'RESTORE_STEP', m: 400, w: 1400 },
      { k: 'RESTORE_STEP', m: 500, w: 1400 },
      { k: 'RESTORE_STEP', m: 600, w: 1400 },
      { k: 'RESTORE_STEP', m: 700, w: 1400 },
      { k: 'RESTORE_STEP', m: 800, w: 1400 },
      { k: 'RECEIPT', result: 'COMPLETED', w: logical }, // wall-only away evidence; logical == w
      { k: 'FINAL_IO', outcome: 'OK', m: 900, w: 1400 },
      { k: 'RESTORE_STEP', m: 1000, w: 1400 },
      { k: 'RESTORE_STEP', m: 1100, w: 1400 },
      { k: 'RESTORE_STEP', m: 1200, w: 1400 },
    ];
    const r = run(seedPF(), ev);
    const registered = r.post[11]!;
    assert.equal(registered.receipt?.mapping.ok, true);
    assert.equal((registered.receipt?.mapping as { source?: string }).source, 'AWAY_WALL');
    const fin = r.final;
    if (logical === 61_101) {
      assert.equal(fin.request?.status, 'FAILED');
      assert.equal(fin.request?.failureCode, 'AD_EXPIRED');
      assert.equal(fin.rewards.rewarded, 0);
    } else {
      assert.equal(fin.request?.status, 'REWARDED');
      assert.equal(fin.request?.completedAt, logical);
      assert.equal(fin.rewards.rewarded, 1);
    }
    assert.ok(r.violations.every(v => v.length === 0), JSON.stringify(r.violations.filter(v => v.length).slice(0, 2)));
    return { logical, status: fin.request?.status, failureCode: fin.request?.failureCode, source: 'AWAY_WALL' };
  });
}

// ------------------------------------------------ CP2-ASYNC-ID-01
// RV2-P1-02: async callbacks carry their source request; a delayed callback of the
// deleted old save must not touch the active new save's request.
scenario('CP2-ASYNC-ID-01', () => {
  const ev: Event[] = [
    { k: 'BEGIN_AD', m: 100, w: 1100, target: 'SPEED' },
    { k: 'LAUNCH', m: 150, w: 1150, requestId: '1:ad:1' },
    { k: 'DELETE', m: 200, w: 1200 },
    { k: 'NEWGEN', m: 300, w: 1300 },
    { k: 'BEGIN_AD', m: 400, w: 1400, target: 'SPEED' },
    { k: 'LAUNCH', m: 450, w: 1450, requestId: '2:ad:1' },
    { k: 'RECEIPT', result: 'COMPLETED', m: 500, w: 1500, requestId: '1:ad:1' },
    { k: 'WATCHDOG', m: 60_000, w: 60_000, requestId: '1:ad:1' },
    { k: 'RECEIPT', result: 'COMPLETED', m: 550, w: 1550, requestId: '2:ad:1' },
    { k: 'TICK', m: 600, w: 1600 },
  ];
  const r = run(seedPF(), ev);
  assert.equal(r.rejected[6], 'STALE_ASYNC_EVENT');
  assert.equal(r.rejected[7], 'STALE_ASYNC_EVENT');
  assert.equal(r.post[6]!.session?.settled, false, 'old callback must not settle B');
  assert.equal(r.post[6]!.request?.status, 'SHOWING');
  const fin = r.final;
  assert.equal(fin.request?.status, 'REWARDED');
  assert.equal(fin.rewards.rewarded, 1);
  assert.equal(fin.epoch, 2);
  assert.ok(r.violations.every(v => v.length === 0));
  return { rejected: r.rejected.filter(Boolean), final: fin.request?.status };
});

// ------------------------------------------------ CP2-NEWGEN-01
// RV2-P2-01: NEWGEN clears every old-epoch run-history fragment; a later TICK is a
// clean first advance of the new save.
scenario('CP2-NEWGEN-01', () => {
  const seed = seedPF();
  seed.reports.push({
    id: '1:report:1', sessionId: '1:offline:1', startedAt: 1100, endedAt: 1600, deadline: 3_601_100,
    settledUntil: 1400, target: 1400, fromSession: true, adRewardGold: 100,
    claimExpiresAt: 1600 + 86_400_000, adClaimed: false,
  });
  seed.advanceLedger.push({ from: 1100, to: 1400, mode: 'OFFLINE_REPORT' }, { from: 1400, to: 1600, mode: 'WORLD_ONLY' });
  seed.basisLedger.push({ gen: 2, source: 'resume', oldL: 1000, newL: 1600, atMono: 0, C: 1600 });
  seed.notifications.push({ version: 1, kind: 'HIDE', mono: 100, wall: 1100, logical: 1100 });
  seed.quota.usedByDay['100'] = { SPEED: 2 };
  seed.txLog.push({ kind: 'FINAL', outcome: 'OK', confirmed: true, logical: 1600 });
  seed.deleted = true;
  const ev: Event[] = [
    { k: 'NEWGEN', m: 2000, w: 3000 },
    { k: 'TICK', m: 2100, w: 3100 },
  ];
  const r = run(seed, ev);
  const fresh = r.post[0]!;
  assert.equal(fresh.epoch, 2);
  assert.equal(fresh.reports.length, 0);
  assert.deepEqual(fresh.quota.usedByDay, {});
  assert.equal(fresh.advanceLedger.length, 0);
  assert.equal(fresh.basisLedger.length, 0);
  assert.equal(fresh.notifications.length, 0);
  assert.equal(fresh.txLog.length, 0);
  assert.equal(fresh.taskOrder.length, 0);
  const fin = r.final;
  assert.deepEqual(fin.advanceLedger, [{ from: 3000, to: 3100, mode: 'ONLINE' }]);
  assert.ok(r.violations.every(v => v.length === 0));
  return { epoch: fin.epoch, ledger: fin.advanceLedger };
});

// ------------------------------------------------ CP2-ORPHAN-01
// RV4-P1-03: a CREATED request that survived a cold start has no launch owner; it
// gets a bounded terminal and does not block a later ad.
scenario('CP2-ORPHAN-01', () => {
  const ev: Event[] = [
    { k: 'BEGIN_AD', m: 100, w: 1100, target: 'SPEED' },
    { k: 'CRASH', m: 200, w: 1200 },
    ...restoreTail(300),
    { k: 'BEGIN_AD', m: 2000, w: 2200, target: 'SPEED' },
  ];
  const r = run(seedPF(), ev);
  const fin = r.final;
  assert.equal(fin.phase, 'RUNNING');
  assert.ok(fin.diag.includes('ORPHAN_CREATED_CLOSED'));
  assert.equal(r.post[9]!.request?.status, 'FAILED');
  assert.equal(r.post[9]!.request?.failureCode, 'AD_ABANDONED');
  assert.equal(fin.request?.status, 'CREATED', 'a new request can start after the bounded terminal');
  assert.equal(fin.request?.orphaned, undefined);
  return { diag: fin.diag.filter(d => d.startsWith('ORPHAN') || d.startsWith('COLD')), newStatus: fin.request?.status };
});

// ---------------------------------------------------------------- write evidence
mkdirSync(OUT_DIR, { recursive: true });
const evidence = {
  env: {
    node: process.version, platform: process.platform, arch: process.arch,
    generatedAtUtc: new Date().toISOString(),
    candidate: 'b1531e9 + RV6 CP1/CP2 model changes',
  },
  results: results.map(x => ({ name: x.name, status: x.status, ...(x.detail === undefined ? {} : { detail: x.detail }), ...(x.error ? { error: x.error } : {}) })),
};
writeFileSync(join(OUT_DIR, 'rv6-cp2-verify.json'), JSON.stringify(evidence, null, 2) + '\n');
const failed = results.filter(x => x.status === 'FAIL');
for (const x of results) console.log(`${x.status} ${x.name}${x.error ? `: ${x.error}` : ''}`);
console.log(JSON.stringify({ total: results.length, failed: failed.length, evidence: 'evidence/rv6-rework/cp2/rv6-cp2-verify.json' }));
if (failed.length > 0) process.exitCode = 1;
