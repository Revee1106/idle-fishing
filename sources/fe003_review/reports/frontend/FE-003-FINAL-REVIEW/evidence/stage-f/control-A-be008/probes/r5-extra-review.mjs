/**
 * FE-002-R5 independent review: alias-key (H2..HN / E2..EN) lifecycle, rejection and GC probes.
 * Written by the reviewer; uses the compiled candidate controller and the real BE-008 ApplicationApi
 * (createIsolatedDevGameApplication). Does not modify production code.
 * Run with: node --expose-gc r5-extra-review.mjs   (REVIEW_REPO overrides the repo path)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = process.env.REVIEW_REPO || 'E:/idle-fishing-review-fe002-r5';
const base = path.join(repo, 'tests/frontend/fe-002/.compiled/apps/game-client/assets/scripts');
const take = (f) => import(pathToFileURL(path.join(base, f)).href);
const { createIsolatedDevGameApplication } = await take('testing/DevRuntimePorts.js');
const { FormalAppController } = await take('app/FormalAppController.js');
const buy = (q = '1') => ({ type: 'BUY', offerId: 'offer.bait', quantity: q });

function make() {
  const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
  const stats = { dispatch: 0 };
  const a = bundle.app;
  const adapter = {
    read: a.read, initialize: () => a.initialize(), subscribe: (f) => a.subscribe(f), tick: () => a.tick(),
    recoverSave: (o) => a.recoverSave(o), confirmCorruptMarkerRecovery: (o) => a.confirmCorruptMarkerRecovery(o),
    requestDelete: () => a.requestDelete(), confirmDelete: (t) => a.confirmDelete(t), startNewGame: () => a.startNewGame(),
    onHide: () => a.onHide(), onShow: () => a.onShow(), setSceneReady: (...x) => a.setSceneReady(...x),
    dispatch: (e) => { stats.dispatch += 1; return a.dispatch(e); },
  };
  return { bundle, stats, adapter, controller: new FormalAppController(adapter, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' }) };
}
const econ = (b) => ({ gold: b.app.read.player().gold, bait: b.app.read.inventory().baitStock['bait.consumable'] ?? '0', revision: b.app.read.commandMetadata().revision, nextSeq: b.app.read.commandMetadata().nextSeq });
const code = (r) => (r.ok ? 'OK' : `${r.error.code}/${r.error.detail}`);
const tally = (arr) => arr.reduce((m, k) => ((m[k] = (m[k] || 0) + 1), m), {});
const rows = [];
const verify = async (id, fn) => {
  const row = { id };
  try { await fn(row); row.completed = true; } catch (e) { row.completed = false; row.error = String(e.stack || e).split('\n').slice(0, 3).join(' | '); process.exitCode = 1; }
  rows.push(row); console.log(JSON.stringify(row));
};
async function rounds(ctx, n, tag, q = '1') {
  const hs = []; const es = [];
  for (let i = 0; i < n; i += 1) {
    ctx.bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: `R5REV_${tag}_${i}` });
    const r = await ctx.controller.dispatchCommand(buy(q));
    assert.equal(r.error?.code, 'SAVE_UNCERTAIN');
    hs.push(ctx.controller.getState().lastCommand.retryHandle);
    es.push(ctx.controller.getState().lastCommand.envelope);
    assert.equal((await ctx.controller.recoverStandard()).outcome, 'RECOVERED_VALID');
  }
  return { hs, es };
}

// L1: forged/cloned alias keys (H2/E2) are rejected without dispatch; pending kept.
await verify('L1-alias-clone-unregistered-rejected-no-dispatch', async (row) => {
  const ctx = make(); assert.equal((await ctx.controller.initialize()).ok, true);
  const { hs, es } = await rounds(ctx, 3, 'L1');
  const d0 = ctx.stats.dispatch;
  const res = {
    cloneH2: code(await ctx.controller.retryCommand(JSON.parse(JSON.stringify(hs[1])))),
    cloneE2: code(await ctx.controller.dispatchCommandWithEnvelope(JSON.parse(JSON.stringify(es[1])))),
    spreadH3: code(await ctx.controller.retryCommand({ ...hs[2] })),
    nakedEnv: code(await ctx.controller.dispatchCommandWithEnvelope({ seq: '1', expectedRevision: '0', command: buy() })),
    nullT: code(await ctx.controller.dispatchCommandWithEnvelope(null)),
    stringT: code(await ctx.controller.dispatchCommandWithEnvelope('x')),
  };
  Object.assign(row, { res, dispatchDelta: ctx.stats.dispatch - d0, econ: econ(ctx.bundle), pendingSeq: ctx.controller.getState().pendingRetryCommand?.seq ?? null });
  for (const k of Object.keys(res)) assert.match(res[k], /^INVALID_ARGUMENT\/UNTRUSTED_OR_UNKNOWN_RETRY_CONTEXT$/, k);
  assert.equal(row.dispatchDelta, 0); assert.equal(row.pendingSeq, '1');
  // cross-kind: an envelope-shaped object is not accepted under a handle binding and vice versa is impossible by identity.
  const ok = await ctx.controller.retryCommand(hs[2]);
  row.finalH3 = code(ok); row.finalEcon = econ(ctx.bundle);
  assert.equal(row.finalH3, 'OK'); assert.deepEqual(row.finalEcon, { gold: '290', bait: '1', revision: '1', nextSeq: '2' });
  ctx.controller.destroy();
});

// L2: alias keys from controller A are rejected by controller B (same app) and by controller C (different app).
await verify('L2-alias-cross-controller-cross-app-rejected', async (row) => {
  const ctx = make(); assert.equal((await ctx.controller.initialize()).ok, true);
  const { hs, es } = await rounds(ctx, 3, 'L2');
  const sameApp = new FormalAppController(ctx.adapter, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
  assert.equal((await sameApp.initialize()).ok, true);
  const other = make(); assert.equal((await other.controller.initialize()).ok, true);
  const d0 = ctx.stats.dispatch; const o0 = other.stats.dispatch;
  row.res = {
    sameAppH2: code(await sameApp.retryCommand(hs[1])), sameAppE3: code(await sameApp.dispatchCommandWithEnvelope(es[2])),
    otherAppH2: code(await other.controller.retryCommand(hs[1])), otherAppE3: code(await other.controller.dispatchCommandWithEnvelope(es[2])),
  };
  row.dispatchDelta = ctx.stats.dispatch - d0; row.otherDispatchDelta = other.stats.dispatch - o0;
  for (const k of Object.keys(row.res)) assert.match(row.res[k], /^INVALID_ARGUMENT\/UNTRUSTED_OR_UNKNOWN_RETRY_CONTEXT$/, k);
  assert.equal(row.dispatchDelta, 0); assert.equal(row.otherDispatchDelta, 0);
  row.owner = code(await ctx.controller.retryCommand(hs[1])); assert.equal(row.owner, 'OK');
  sameApp.destroy(); other.controller.destroy(); ctx.controller.destroy();
});

// L3: delete + new save, then all H1..H5/E1..E5 rejected STALE with zero dispatch; gold stays 300.
await verify('L3-alias-delete-newgame-generation-switch', async (row) => {
  const ctx = make(); assert.equal((await ctx.controller.initialize()).ok, true);
  const { hs, es } = await rounds(ctx, 5, 'L3');
  const ch = await ctx.controller.requestDelete(); assert.equal(ch.ok, true);
  assert.equal((await ctx.controller.confirmDelete(ch.data.token)).ok, true);
  assert.equal((await ctx.controller.startNewGame()).ok, true);
  const d0 = ctx.stats.dispatch;
  const out = [];
  for (const h of hs) out.push(code(await ctx.controller.retryCommand(h)));
  for (const e of es) out.push(code(await ctx.controller.dispatchCommandWithEnvelope(e)));
  out.push(code(await ctx.controller.retryPendingCommand()));
  Object.assign(row, { tally: tally(out), dispatchDelta: ctx.stats.dispatch - d0, econ: econ(ctx.bundle), retained: ctx.controller.getRetainedRetryRecordCount() });
  assert.equal(row.dispatchDelta, 0); assert.equal(row.econ.gold, '300');
  assert.ok(out.every((c) => !c.startsWith('OK') && !c.includes('RETRY_ENVELOPE_MODIFIED')));
  assert.equal(out.slice(0, 10).every((c) => c.startsWith('STALE_COMMAND')), true);
  ctx.controller.destroy();
});

// L4: destroy invalidates all alias keys and retryPendingCommand; no dispatch.
await verify('L4-alias-destroy', async (row) => {
  const ctx = make(); assert.equal((await ctx.controller.initialize()).ok, true);
  const { hs, es } = await rounds(ctx, 4, 'L4');
  ctx.controller.destroy();
  const d0 = ctx.stats.dispatch;
  const out = [];
  for (const h of hs) out.push(code(await ctx.controller.retryCommand(h)));
  for (const e of es) out.push(code(await ctx.controller.dispatchCommandWithEnvelope(e)));
  out.push(code(await ctx.controller.retryPendingCommand()));
  Object.assign(row, { tally: tally(out), dispatchDelta: ctx.stats.dispatch - d0, econ: econ(ctx.bundle) });
  assert.equal(row.dispatchDelta, 0); assert.equal(row.econ.gold, '300');
  // Reviewer correction after first run: destroy clears activeRetryRecords, so retryPendingCommand
  // reports NO_PENDING_RETRY_COMMAND (fail-closed, 0 dispatch) instead of SHELL_DESTROYED.
  assert.ok(out.slice(0, 8).every((c) => c.startsWith('NOT_RUNNING/SHELL_DESTROYED')));
  assert.match(out[8], /^(NOT_RUNNING\/SHELL_DESTROYED|INVALID_ARGUMENT\/NO_PENDING_RETRY_COMMAND)$/);
});

// L5: canonical record revoked by a distinct same-seq envelope => every alias of it becomes STALE (revocation propagates through aliasing).
await verify('L5-alias-of-revoked-canonical-is-stale', async (row) => {
  const ctx = make(); assert.equal((await ctx.controller.initialize()).ok, true);
  const A = await rounds(ctx, 3, 'L5A', '1');
  const B = await rounds(ctx, 1, 'L5B', '2');
  const d0 = ctx.stats.dispatch;
  const out = [];
  for (const h of A.hs) out.push(code(await ctx.controller.retryCommand(h)));
  for (const e of A.es) out.push(code(await ctx.controller.dispatchCommandWithEnvelope(e)));
  Object.assign(row, { oldAliases: tally(out), dispatchDelta: ctx.stats.dispatch - d0, pendingQty: ctx.controller.getState().pendingRetryCommand?.envelope?.command?.quantity ?? null, retained: ctx.controller.getRetainedRetryRecordCount() });
  assert.ok(out.every((c) => c === 'STALE_COMMAND/RETRY_CONTEXT_REVOKED'));
  assert.equal(row.dispatchDelta, 0); assert.equal(row.pendingQty, '2'); assert.equal(row.retained, 1);
  row.pendingRetry = code(await ctx.controller.retryPendingCommand());
  row.econ = econ(ctx.bundle);
  assert.equal(row.pendingRetry, 'OK'); assert.deepEqual(row.econ, { gold: '280', bait: '2', revision: '1', nextSeq: '2' });
  ctx.controller.destroy();
});

// L6: seq1 committed (history) + seq2 pending with aliases. Replay seq1 history, then retryPendingCommand completes seq2; seq2 aliases replay idempotently.
await verify('L6-seq1-history-seq2-pending-with-aliases', async (row) => {
  const ctx = make(); assert.equal((await ctx.controller.initialize()).ok, true);
  assert.equal((await ctx.controller.dispatchCommand(buy())).ok, true);
  const hist = ctx.controller.getState().lastCommand.retryHandle;
  const histE = ctx.controller.getState().lastCommand.envelope;
  const { hs, es } = await rounds(ctx, 4, 'L6');
  const d0 = ctx.stats.dispatch;
  row.histReplay = code(await ctx.controller.retryCommand(hist));
  row.histEnvReplay = code(await ctx.controller.dispatchCommandWithEnvelope(histE));
  row.pendingAfterHist = ctx.controller.getState().pendingRetryCommand?.seq ?? null;
  row.econAfterHist = econ(ctx.bundle);
  row.pendingRetry = code(await ctx.controller.retryPendingCommand());
  row.econAfterPending = econ(ctx.bundle);
  const out = [];
  for (const h of hs) out.push(code(await ctx.controller.retryCommand(h)));
  for (const e of es) out.push(code(await ctx.controller.dispatchCommandWithEnvelope(e)));
  Object.assign(row, { aliasReplays: tally(out), dispatchDelta: ctx.stats.dispatch - d0, econ: econ(ctx.bundle), pending: ctx.controller.getState().pendingRetryCommand?.seq ?? null });
  assert.equal(row.histReplay, 'OK'); assert.equal(row.histEnvReplay, 'OK'); assert.equal(row.pendingAfterHist, '2');
  assert.deepEqual(row.econAfterHist, { gold: '290', bait: '1', revision: '1', nextSeq: '2' });
  assert.equal(row.pendingRetry, 'OK');
  assert.deepEqual(row.econAfterPending, { gold: '280', bait: '2', revision: '2', nextSeq: '3' });
  assert.deepEqual(row.aliasReplays, { OK: 8 }); assert.deepEqual(row.econ, row.econAfterPending); assert.equal(row.pending, null);
  ctx.controller.destroy();
});

// L7: BUSY / NOT_RUNNING via an alias key do not clear pending nor dispatch.
await verify('L7-alias-busy-not-running-keep-pending', async (row) => {
  const ctx = make(); assert.equal((await ctx.controller.initialize()).ok, true);
  const { hs } = await rounds(ctx, 3, 'L7');
  ctx.bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'R5REV_L7_busy' });
  const inflight = ctx.controller.retryCommand(hs[0]);
  const busy = await ctx.controller.retryCommand(hs[2]);
  row.busy = code(busy);
  row.inflight = code(await inflight);
  row.pendingAfterBusy = ctx.controller.getState().pendingRetryCommand?.seq ?? null;
  // FROZEN after uncertain -> alias must be gate-blocked, not dispatched.
  const d0 = ctx.stats.dispatch;
  row.frozen = code(await ctx.controller.retryCommand(hs[1]));
  row.frozenDispatch = ctx.stats.dispatch - d0;
  row.pendingAfterFrozen = ctx.controller.getState().pendingRetryCommand?.seq ?? null;
  assert.equal((await ctx.controller.recoverStandard()).outcome, 'RECOVERED_VALID');
  row.final = code(await ctx.controller.retryCommand(hs[1])); row.econ = econ(ctx.bundle);
  assert.match(row.busy, /^BUSY\//); assert.match(row.inflight, /^SAVE_UNCERTAIN\//);
  assert.equal(row.pendingAfterBusy, '1');
  assert.match(row.frozen, /^NOT_RUNNING\/COMMAND_GATE_BLOCKED/); assert.equal(row.frozenDispatch, 0); assert.equal(row.pendingAfterFrozen, '1');
  assert.equal(row.final, 'OK'); assert.deepEqual(row.econ, { gold: '290', bait: '1', revision: '1', nextSeq: '2' });
  ctx.controller.destroy();
});

// M1/M2: GC evidence for alias keys after N rounds (N=20,100). Hold no strong refs to H2..HN/E2..EN, then gc.
const memory = [];
for (const N of [20, 100]) {
  await verify(`M-gc-alias-keys-${N}-rounds`, async (row) => {
    const ctx = make(); assert.equal((await ctx.controller.initialize()).ok, true);
    const weakH = []; const weakE = []; let first = null; let retainedMax = 0;
    if (global.gc) { global.gc(); global.gc(); }
    const heap0 = process.memoryUsage().heapUsed;
    for (let i = 0; i < N; i += 1) {
      ctx.bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: `R5REV_M${N}_${i}` });
      assert.equal((await ctx.controller.dispatchCommand(buy())).error?.code, 'SAVE_UNCERTAIN');
      const lc = ctx.controller.getState().lastCommand;
      if (i === 0) first = { h: lc.retryHandle, e: lc.envelope };
      else { weakH.push(new WeakRef(lc.retryHandle)); weakE.push(new WeakRef(lc.envelope)); }
      assert.equal((await ctx.controller.recoverStandard()).outcome, 'RECOVERED_VALID');
      retainedMax = Math.max(retainedMax, ctx.controller.getRetainedRetryRecordCount());
    }
    // lastCommand in state still references the last handle/envelope; drop it by recording one more harmless read state.
    await sleep(0);
    row.gcSupported = typeof global.gc === 'function';
    if (row.gcSupported) { global.gc(); await sleep(0); global.gc(); }
    const heap1 = process.memoryUsage().heapUsed;
    const collectedH = weakH.filter((w) => w.deref() === undefined).length;
    const collectedE = weakE.filter((w) => w.deref() === undefined).length;
    const lc = ctx.controller.getState().lastCommand;
    const stillLastHeld = weakH.at(-1)?.deref() !== undefined && (lc?.retryHandle === weakH.at(-1)?.deref() || ctx.controller.getState().pendingRetryCommand?.retryHandle === weakH.at(-1)?.deref());
    Object.assign(row, { N, aliasKeys: weakH.length, collectedH, collectedE, retainedMax, heapDeltaKB: Math.round((heap1 - heap0) / 1024), lastAliasHeldByState: stillLastHeld,
      pendingIsFirst: ctx.controller.getState().pendingRetryCommand?.retryHandle === first.h });
    // Commit through the canonical first handle; still single charge.
    row.commit = code(await ctx.controller.retryCommand(first.h)); row.econ = econ(ctx.bundle);
    memory.push({ N, aliasKeys: weakH.length, collectedH, collectedE, retainedMax, heapDeltaKB: row.heapDeltaKB });
    assert.ok(retainedMax <= 1); assert.equal(row.commit, 'OK'); assert.deepEqual(row.econ, { gold: '290', bait: '1', revision: '1', nextSeq: '2' });
    if (row.gcSupported) {
      // At most the latest alias may stay strongly reachable via the published lastCommand view state.
      assert.ok(collectedH >= weakH.length - 1, `alias handles collected ${collectedH}/${weakH.length}`);
      assert.ok(collectedE >= weakE.length - 1, `alias envelopes collected ${collectedE}/${weakE.length}`);
    }
    ctx.controller.destroy();
  });
}

fs.writeFileSync(path.join(here, `r5-extra-review${process.env.OUT_SUFFIX || ''}.json`), JSON.stringify({ repo, node: process.version, gc: typeof global.gc === 'function', rows, memory }, null, 2));
