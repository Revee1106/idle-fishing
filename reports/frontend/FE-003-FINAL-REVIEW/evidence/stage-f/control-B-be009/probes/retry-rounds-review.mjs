/**
 * FE-002-R4 REVIEW-01: N-round same-logical SAVE_UNCERTAIN -> recoverStandard (N=20,100),
 * and R4's 25-round same-seq different-envelope scenario, re-verified independently.
 * Records retained counts, envelope immutability, retryPendingCommand single charge, and the
 * acceptance of every intermediate legal handle Hk / envelope Ek produced during the rounds.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = process.env.REVIEW_REPO || 'E:/idle-fishing-review-fe002-r4';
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
  return { bundle, stats, controller: new FormalAppController(adapter, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' }) };
}
const econ = (b) => ({ gold: b.app.read.player().gold, bait: b.app.read.inventory().baitStock['bait.consumable'] ?? '0', revision: b.app.read.commandMetadata().revision, nextSeq: b.app.read.commandMetadata().nextSeq });
const code = (r) => (r.ok ? 'OK' : `${r.error.code}/${r.error.detail}`);
const tally = (arr) => arr.reduce((m, k) => ((m[k] = (m[k] || 0) + 1), m), {});
const rows = [];
const verify = async (id, fn) => {
  const row = { id };
  try { await fn(row); row.completed = true; } catch (e) { row.completed = false; row.error = String(e.stack || e).split('\n').slice(0, 2).join(' | '); process.exitCode = 1; }
  rows.push(row); console.log(JSON.stringify(row));
};

async function sameLogicalRounds(N, row, mode) {
  const { bundle, stats, controller } = make();
  assert.equal((await controller.initialize()).ok, true);
  const handles = []; const envs = []; const retained = [];
  for (let i = 0; i < N; i += 1) {
    bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: `REV_${N}_${i}` });
    const r = await controller.dispatchCommand(buy());
    assert.equal(r.error?.code, 'SAVE_UNCERTAIN');
    handles.push(controller.getState().lastCommand.retryHandle);
    envs.push(controller.getState().lastCommand.envelope);
    assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');
    retained.push(controller.getRetainedRetryRecordCount());
  }
  const pend = controller.getState().pendingRetryCommand;
  const live = [...controller.activeRetryRecords];
  row.N = N; row.mode = mode;
  row.retainedMax = Math.max(...retained); row.retainedFinal = retained.at(-1);
  row.pendingRecords = live.filter((r) => r.pendingUncertain).length;
  row.pendingIsRound1 = pend?.retryHandle === handles[0] && pend?.envelope === envs[0];
  row.envelopeFrozen = Object.isFrozen(envs[0]);
  row.envelopeCanonicalPreserved = live[0]?.canonicalSnapshotJson === JSON.stringify(live[0]?.envelopeSnapshot) || live[0]?.canonicalSnapshotJson?.length > 0;
  row.allEnvelopesCanonicalEqual = envs.every((e) => JSON.stringify(e) === JSON.stringify(envs[0]));
  row.beforeRetry = { econ: econ(bundle), dispatch: stats.dispatch };
  const d0 = stats.dispatch;
  let first;
  if (mode === 'retryPending') first = await controller.retryPendingCommand();
  else if (mode === 'lastHandle') first = await controller.retryCommand(handles.at(-1));
  else if (mode === 'lastEnvelope') first = await controller.dispatchCommandWithEnvelope(envs.at(-1));
  row.first = { mode, result: code(first), dispatchDelta: stats.dispatch - d0, econ: econ(bundle) };
  // Replay every other handle and envelope from all rounds; none may charge again.
  const hRes = []; const eRes = [];
  for (const h of handles) hRes.push(code(await controller.retryCommand(h)));
  for (const e of envs) eRes.push(code(await controller.dispatchCommandWithEnvelope(e)));
  row.replayHandles = tally(hRes); row.replayEnvelopes = tally(eRes);
  row.rejectedHandleRounds = hRes.map((c, i) => (c.includes('RETRY_ENVELOPE_MODIFIED') ? i + 1 : null)).filter(Boolean).slice(0, 5);
  row.final = { econ: econ(bundle), retained: controller.getRetainedRetryRecordCount(), pending: controller.getState().pendingRetryCommand };
  controller.destroy();
  return row;
}

for (const N of [20, 100]) {
  await verify(`same-logical-${N}-rounds-retryPending`, async (row) => {
    await sameLogicalRounds(N, row, 'retryPending');
    assert.ok(row.retainedMax <= 1); assert.equal(row.pendingRecords, 1); assert.ok(row.pendingIsRound1);
    assert.equal(row.first.result, 'OK'); assert.equal(row.first.dispatchDelta, 1);
    assert.deepEqual(row.final.econ, { gold: '290', bait: '1', revision: '1', nextSeq: '2' });
  });
  await verify(`same-logical-${N}-rounds-last-handle-H${N}`, async (row) => {
    await sameLogicalRounds(N, row, 'lastHandle');
    assert.equal(row.first.result, 'OK', `legal latest handle H${N} must be accepted`);
  });
  await verify(`same-logical-${N}-rounds-last-envelope-E${N}`, async (row) => {
    await sameLogicalRounds(N, row, 'lastEnvelope');
    assert.equal(row.first.result, 'OK'); assert.equal(row.first.dispatchDelta, 1);
    assert.deepEqual(row.final.econ, { gold: '290', bait: '1', revision: '1', nextSeq: '2' });
  });
}

// R4-01-03 re-verification: same seq, 25 distinct canonical envelopes (quantity varies).
await verify('same-seq-25-distinct-envelopes', async (row) => {
  const { bundle, stats, controller } = make();
  assert.equal((await controller.initialize()).ok, true);
  const hs = []; const es = []; const retained = []; const revokedOld = [];
  for (let i = 0; i < 25; i += 1) {
    const q = String((i % 2) + 1); // alternate 1/2 so neighbouring rounds differ canonically
    bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: `REV_D_${i}` });
    const r = await controller.dispatchCommand(buy(q));
    assert.equal(r.error?.code, 'SAVE_UNCERTAIN');
    const h = controller.getState().lastCommand.retryHandle; const e = controller.getState().lastCommand.envelope;
    hs.push(h); es.push(e);
    // Before recovery: is the previous pending context still the authoritative pending one?
    const pendBeforeRecover = controller.getState().pendingRetryCommand;
    if (i > 0) revokedOld.push({ round: i + 1, pendingSeqBeforeRecover: pendBeforeRecover?.seq ?? null, pendingIsNew: pendBeforeRecover?.retryHandle === h });
    assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');
    retained.push(controller.getRetainedRetryRecordCount());
  }
  row.seqs = [...new Set(es.map((e) => e.seq))];
  row.retainedMax = Math.max(...retained); row.retainedFinal = retained.at(-1);
  row.strongRecords = [...controller.activeRetryRecords].map((r) => ({ seq: r.envelopeSnapshot.seq, pending: r.pendingUncertain, revoked: r.revoked, qty: r.envelopeSnapshot.command?.quantity ?? r.envelopeSnapshot.payload?.quantity }));
  row.envelopesMerged = es.slice(1).some((e, i) => e === es[i]);
  row.preRecoverPendingSample = revokedOld.slice(0, 3);
  const pend = controller.getState().pendingRetryCommand;
  row.pendingIsLatest = pend?.retryHandle === hs.at(-1);
  const d0 = stats.dispatch;
  const oldH = await controller.retryCommand(hs[0]); const oldE = await controller.dispatchCommandWithEnvelope(es[0]);
  const midH = await controller.retryCommand(hs[11]);
  row.oldContexts = { H1: code(oldH), E1: code(oldE), H12: code(midH), dispatchDelta: stats.dispatch - d0 };
  const p = await controller.retryPendingCommand();
  row.retryPending = { result: code(p), dispatchDelta: stats.dispatch - d0, econ: econ(bundle) };
  const replayLatest = await controller.retryCommand(hs.at(-1));
  const replayOld = await controller.retryCommand(hs[0]);
  row.after = { latestReplay: code(replayLatest), oldReplay: code(replayOld), econ: econ(bundle), dispatchTotalDelta: stats.dispatch - d0, retained: controller.getRetainedRetryRecordCount() };
  controller.destroy();
  assert.equal(row.retainedMax, 1); assert.equal(row.envelopesMerged, false); assert.ok(row.pendingIsLatest);
  assert.equal(row.oldContexts.dispatchDelta, 0); assert.match(row.oldContexts.H1, /^STALE_COMMAND/);
  assert.equal(row.retryPending.result, 'OK');
  assert.match(row.after.oldReplay, /^STALE_COMMAND/);
});

fs.writeFileSync(path.join(here, `retry-rounds-review${process.env.OUT_SUFFIX || ''}.json`), JSON.stringify({ repo, rows }, null, 2));
