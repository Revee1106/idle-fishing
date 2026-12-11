// RV6 CP3 verification: WP-E (business day on every confirmed advance, frozen rule
// expressions). Evidence: ../evidence/rv6-rework/cp3/.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { step } from './r4-model.ts';
import { CFG } from './scenarios.ts';
import { checkInvariants } from './invariants.ts';
import { initialState, businessDay, type Event, type ModelState } from './types.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, '..', '..', 'evidence', 'rv6-rework', 'cp3');

const DAY = 86_400_000;
const OFFSET_MS = 480 * 60_000;
const TZ_MIN = 480;
const dayStart = (d: number) => d * DAY - OFFSET_MS;

function run(seed: ModelState, events: Event[]) {
  let s = seed;
  const post: ModelState[] = [];
  const violations = [];
  for (const ev of events) {
    const r = step(s, ev, CFG, 'formal');
    violations.push(checkInvariants(r.s, CFG, s));
    s = r.s;
    post.push(s);
  }
  return { final: s, post, violations };
}

const results: { name: string; status: 'PASS' | 'FAIL'; detail?: unknown; error?: string }[] = [];
function scenario(name: string, fn: () => unknown) {
  try { results.push({ name, status: 'PASS', detail: fn() }); }
  catch (e) { results.push({ name, status: 'FAIL', error: (e as Error).message }); }
}

// ------------------------------------------------ CP3-DAYROLL-TICK
scenario('CP3-DAYROLL-TICK', () => {
  const c = dayStart(20_001) - 1_000;
  const seed = initialState({ cursor: c, highWater: c, mono: 0, wall: c });
  const r = run(seed, [{ k: 'TICK', m: 2000, w: c + 2000 }]);
  const fin = r.final;
  assert.equal(businessDay(fin.cursor, TZ_MIN), 20_001);
  assert.equal(fin.quota.day, 20_001, 'TICK must roll the business-day watermark');
  assert.ok(r.violations.every(v => v.length === 0));
  return { cursor: fin.cursor, quotaDay: fin.quota.day };
});

// ------------------------------------------------ CP3-DAYROLL-OFFLINE
scenario('CP3-DAYROLL-OFFLINE', () => {
  const c = dayStart(20_001) - 2_000;
  const seed = initialState({ cursor: c, highWater: c, mono: 0, wall: c });
  const ev: Event[] = [
    { k: 'HIDE', m: 1000, w: c + 1000 },
    { k: 'DEQUEUE_HIDE', m: 1000, w: c + 1000 },
    { k: 'SHOW', m: 2000, w: dayStart(20_001) + 500 },
    { k: 'DEQUEUE_SHOW', m: 2000, w: dayStart(20_001) + 1000 },
    { k: 'RESTORE_STEP', m: 2100, w: dayStart(20_001) + 1100 }, // START
    { k: 'RESTORE_STEP', m: 2200, w: dayStart(20_001) + 1200 }, // LOCK (target after midnight)
    { k: 'RESTORE_STEP', m: 2300, w: dayStart(20_001) + 1300 }, // ADV_OFFLINE crosses midnight
    { k: 'RESTORE_STEP', m: 2400, w: dayStart(20_001) + 1400 }, // ADV_WORLD
    { k: 'RESTORE_STEP', m: 2500, w: dayStart(20_001) + 1500 }, // FINAL
    { k: 'FINAL_IO', outcome: 'OK', m: 2600, w: dayStart(20_001) + 1600 },
    { k: 'RESTORE_STEP', m: 2700, w: dayStart(20_001) + 1700 },
    { k: 'RESTORE_STEP', m: 2800, w: dayStart(20_001) + 1800 },
    { k: 'RESTORE_STEP', m: 2900, w: dayStart(20_001) + 1900 },
  ];
  const r = run(seed, ev);
  const settled = r.post[6]!;
  assert.equal(businessDay(settled.cursor, TZ_MIN), 20_001);
  assert.equal(settled.quota.day, 20_001, 'OFFLINE settlement must roll the business day');
  assert.ok(r.violations.every(v => v.length === 0));
  return { afterOfflineCursor: settled.cursor, quotaDay: settled.quota.day, report: r.final.reports[0] };
});

// ------------------------------------------------ CP3-DAYROLL-AD
scenario('CP3-DAYROLL-AD', () => {
  const c = dayStart(20_001) - 10_000;
  const seed = initialState({ cursor: c, highWater: c, mono: 0, wall: c });
  const ev: Event[] = [
    { k: 'BEGIN_AD', m: 1000, w: c + 1000, target: 'SPEED' },
    { k: 'LAUNCH', m: 1100, w: c + 1100 },
    { k: 'RECEIPT', result: 'COMPLETED', m: 20_000, w: dayStart(20_001) + 10_000 },
    { k: 'TICK', m: 21_000, w: dayStart(20_001) + 11_000 },
  ];
  const r = run(seed, ev);
  const fin = r.final;
  assert.equal(fin.request?.status, 'REWARDED');
  assert.equal(businessDay(fin.cursor, TZ_MIN), 20_001);
  assert.equal(fin.quota.day, 20_001, 'ad mapping advance must roll the business day');
  assert.equal(fin.quota.usedByDay['20000']?.SPEED, 1, 'SPEED is attributed to the initiation day');
  assert.equal(fin.quota.usedByDay['20001']?.SPEED, undefined);
  assert.ok(r.violations.every(v => v.length === 0));
  return { quotaDay: fin.quota.day, usedByDay: fin.quota.usedByDay, completedAt: fin.request?.completedAt };
});

// ------------------------------------------------ CP3-FROZEN-INEQ
// Frozen relations: settledUntil <= min(target, deadline); cursor may legally pass
// the deadline; lostMs = max(0, cursor - deadline); target immutable.
scenario('CP3-FROZEN-INEQ', () => {
  const seed = initialState({ cursor: 1000, highWater: 1000, mono: 0, wall: 1000 });
  seed.offline = {
    id: '1:offline:1', startedAt: 1000, allowance: 1000, deadline: 2000, settledUntil: 1000,
    target: 2000, acc: { fishingMs: 0, pausedMs: 0, lostMs: 0 },
  };
  seed.nextObjectSeq = 2;
  const ev: Event[] = [
    { k: 'SHOW', m: 500, w: 3000 },
    { k: 'DEQUEUE_SHOW', m: 500, w: 3000 },
    { k: 'RESTORE_STEP', m: 600, w: 3100 }, // START
    { k: 'RESTORE_STEP', m: 700, w: 3200 }, // LOCK (target stays 2000)
    { k: 'RESTORE_STEP', m: 800, w: 3300 }, // ADV_OFFLINE -> settledUntil=2000
    { k: 'RESTORE_STEP', m: 900, w: 3400 }, // ADV_WORLD -> cursor 3400 > deadline 2000
    { k: 'RESTORE_STEP', m: 1000, w: 3500 }, // FINAL
    { k: 'FINAL_IO', outcome: 'OK', m: 1100, w: 3600 },
    { k: 'RESTORE_STEP', m: 1200, w: 3700 },
    { k: 'RESTORE_STEP', m: 1300, w: 3800 },
    { k: 'RESTORE_STEP', m: 1400, w: 3900 },
  ];
  const r = run(seed, ev);
  const world = r.post[5]!;
  assert.equal(world.offline?.target, 2000, 'target stays immutable');
  assert.equal(world.offline?.settledUntil, 2000);
  assert.ok(world.cursor > world.offline!.deadline, 'cursor may legally pass the deadline');
  assert.equal(world.offline?.acc.lostMs, 1400, 'lostMs = cursor - deadline');
  const rep = r.final.reports[0]!;
  assert.equal(rep.deadline, 2000);
  assert.equal(rep.endedAt, 3400);
  assert.ok(rep.settledUntil <= Math.min(rep.target!, rep.deadline));
  assert.ok(r.violations.every(v => v.length === 0));
  return { report: rep, lostMs: 1400 };
});

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(join(OUT_DIR, 'rv6-cp3-verify.json'), JSON.stringify({
  env: { node: process.version, platform: process.platform, arch: process.arch, generatedAtUtc: new Date().toISOString(), candidate: 'b1531e9 + RV6 CP1/CP2/CP3 model changes' },
  results: results.map(x => ({ name: x.name, status: x.status, ...(x.detail === undefined ? {} : { detail: x.detail }), ...(x.error ? { error: x.error } : {}) })),
}, null, 2) + '\n');
const failed = results.filter(x => x.status === 'FAIL');
for (const x of results) console.log(`${x.status} ${x.name}${x.error ? `: ${x.error}` : ''}`);
console.log(JSON.stringify({ total: results.length, failed: failed.length }));
if (failed.length > 0) process.exitCode = 1;
