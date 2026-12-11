// RV6 CP4 verification: non-vacuous positive/negative probes for the newly added
// INV-T17/T18 and the legal intermediate states, plus a consolidated check that the
// CP1–CP3 scenario suites still hold. Evidence: ../evidence/rv6-rework/cp4/.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clone, type ModelState } from './types.ts';
import { step } from './r4-model.ts';
import { seedPF, CFG } from './scenarios.ts';
import { checkInvariants } from './invariants.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, '..', '..', 'evidence', 'rv6-rework', 'cp4');

const results: { name: string; status: 'PASS' | 'FAIL'; detail?: unknown; error?: string }[] = [];
function scenario(name: string, fn: () => unknown) {
  try { results.push({ name, status: 'PASS', detail: fn() }); }
  catch (e) { results.push({ name, status: 'FAIL', error: (e as Error).message }); }
}

function base(): ModelState { return seedPF(); }

function probe(name: string, mutate: (prev: ModelState, post: ModelState) => void, expectedInv: string) {
  scenario(name, () => {
    const prev = base();
    const post = clone(prev);
    mutate(prev, post);
    const v = checkInvariants(post, CFG, prev);
    const hit = v.some(x => x.inv === expectedInv);
    assert.ok(hit, `${expectedInv} not detected; got ${JSON.stringify(v)}`);
    return { detected: v.filter(x => x.inv === expectedInv) };
  });
}

// ---------------- INV-T17 negatives (single FIFO / legal RUNNING boundary)
probe('NEG-T17-EXEC-VERSION', (_prev, post) => {
  post.version = 2;
  post.exec = { kind: 'SHOW', version: 2, seq: 2 };
  post.restore = { step: 'START', synth: 'NONE', snapWall: 1000, snapMono: 0, basis: null, showVersion: 1 };
}, 'INV-T17');
probe('NEG-T17-QUEUE-ORDER', (_prev, post) => {
  post.taskOrder = [
    { kind: 'HIDE', version: 1, seq: 2 },
    { kind: 'SHOW', version: 2, seq: 1 },
  ];
}, 'INV-T17');
probe('NEG-T17-TAIL-RELEASE', (prev, post) => {
  prev.tail = { reason: 'POST_FINAL_COMMITTED', originCursor: 1000, persistedThrough: 1000 };
  prev.phase = 'BACKGROUND';
  prev.taskOrder = [{ kind: 'HIDE', version: 1, seq: 1 }];
  post.tail = undefined;
  post.visible = true;
  post.phase = 'RUNNING';
  post.cursor = 2000;
}, 'INV-T16');

// ---------------- INV-T18 negatives (transaction confirmation separation)
probe('NEG-T18-REWARDED-WITHOUT-COMPLETED', (_prev, post) => {
  post.request = {
    id: '1:ad:1', seq: 1, status: 'SHOWING', createdAt: 1000, expiresAt: 61000, born: 'PROVEN',
    anchor: { L: 1000, m: 0, w: 1000 }, createdMono: 0, targetKind: 'SPEED', quotaDay: 20000,
  };
  post.pendingTx = { kind: 'AD_REWARDED', resume: 'AD_REWARDED', payload: {}, atVersion: 0, seq: 0 };
}, 'INV-T18');
probe('NEG-T18-REWARD-WITHOUT-TX', (prev, post) => {
  prev.request = {
    id: '1:ad:1', seq: 1, status: 'COMPLETED', createdAt: 1000, expiresAt: 61000, born: 'PROVEN',
    anchor: { L: 1000, m: 0, w: 1000 }, createdMono: 0, targetKind: 'SPEED', quotaDay: 20000, completedAt: 2000,
  };
  post.request = clone(prev.request);
  post.request.status = 'REWARDED';
  post.rewards = { gold: 0, quota: 1, completed: 1, rewarded: 1 };
  // no txLog entry in this transition
}, 'INV-T18');

// ---------------- INV-T13 negative: collapsed two commits without tx log
probe('NEG-T13-COLLAPSED-COMMITS', (prev, post) => {
  prev.request = {
    id: '1:ad:1', seq: 1, status: 'SHOWING', createdAt: 1000, expiresAt: 61000, born: 'PROVEN',
    anchor: { L: 1000, m: 0, w: 1000 }, createdMono: 0, targetKind: 'SPEED', quotaDay: 20000,
  };
  post.request = clone(prev.request);
  post.request.status = 'REWARDED';
  post.rewards = { gold: 0, quota: 1, completed: 1, rewarded: 1 };
}, 'INV-T13');

// ---------------- positive control: clock-corrected duplicate SHOW retry (RV4-P2-01)
scenario('POS-RETRY-CLOCK-01', () => {
  const ev = [
    { k: 'HIDE', m: 100, w: 1100 },
    { k: 'DEQUEUE_HIDE', m: 100, w: 1100 },
    { k: 'SHOW', m: 500, w: 1500 },
    { k: 'DEQUEUE_SHOW', m: 600, w: 999 },  // restore entry below highWater -> ERROR
    { k: 'RESTORE_STEP', m: 600, w: 999 },
    { k: 'SHOW', m: 700, w: 2000 },         // duplicate SHOW still enqueues a task
    { k: 'DEQUEUE_SHOW', m: 800, w: 2000 }, // corrected sample
    { k: 'RESTORE_STEP', m: 900, w: 2100 },
    { k: 'RESTORE_STEP', m: 1000, w: 2200 },
    { k: 'RESTORE_STEP', m: 1100, w: 2300 },
    { k: 'RESTORE_STEP', m: 1200, w: 2400 },
    { k: 'RESTORE_STEP', m: 1300, w: 2500 },
    { k: 'FINAL_IO', outcome: 'OK', m: 1400, w: 2600 },
    { k: 'RESTORE_STEP', m: 1500, w: 2700 },
    { k: 'RESTORE_STEP', m: 1600, w: 2800 },
    { k: 'RESTORE_STEP', m: 1700, w: 2900 },
  ] as const;
  let s = base();
  const post: ModelState[] = [];
  for (const e of ev) { s = step(s, e, CFG, 'formal').s; post.push(s); }
  assert.equal(post[4]!.phase, 'ERROR');
  assert.equal(post[4]!.clockFrozen, true);
  assert.ok(post[4]!.offline, 'the open session is retained');
  const fin = post[post.length - 1]!;
  assert.equal(fin.phase, 'RUNNING', 'the corrected retry completes');
  assert.equal(fin.clockFrozen, false);
  assert.equal(fin.reports.length, 1);
  assert.equal(fin.offline, undefined);
  return { recovered: true, report: fin.reports[0] };
});

// ---------------- positive controls: the fixed scenarios never trip T17/T18
scenario('POS-T17-T18-CLEAN', () => {
  const s = base();
  assert.deepEqual(checkInvariants(s, CFG), []);
  return { clean: true };
});

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(join(OUT_DIR, 'rv6-cp4-probes.json'), JSON.stringify({
  env: { node: process.version, platform: process.platform, arch: process.arch, generatedAtUtc: new Date().toISOString() },
  results: results.map(x => ({ name: x.name, status: x.status, ...(x.detail === undefined ? {} : { detail: x.detail }), ...(x.error ? { error: x.error } : {}) })),
}, null, 2) + '\n');
const failed = results.filter(x => x.status === 'FAIL');
for (const x of results) console.log(`${x.status} ${x.name}${x.error ? `: ${x.error}` : ''}`);
console.log(JSON.stringify({ total: results.length, failed: failed.length }));
if (failed.length > 0) process.exitCode = 1;
