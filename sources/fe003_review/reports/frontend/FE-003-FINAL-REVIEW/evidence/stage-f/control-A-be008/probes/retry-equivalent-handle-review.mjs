/**
 * FE-002-R4 independent review: equivalent-handle legal retry (H1/H2) on the real BE-008 app.
 * Round 1: SAVE_UNCERTAIN -> H1/E1 ; recoverStandard ; resubmit same canonical command -> H2/E2 SAVE_UNCERTAIN ; recoverStandard.
 * Scenario A: H2 commits first, then H1 replays. Scenario B: H1 commits first, then H2 replays.
 * Also: envelopes E1/E2, retryPendingCommand, and generation switch invalidation of all equivalent keys.
 * No production code is modified; uses compiled candidate controller.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = process.env.REVIEW_REPO || 'E:/idle-fishing-review-fe002-r4';
const base = path.join(repo, 'tests/frontend/fe-002/.compiled/apps/game-client/assets/scripts');
const take = (file) => import(pathToFileURL(path.join(base, file)).href);
const { createIsolatedDevGameApplication } = await take('testing/DevRuntimePorts.js');
const { FormalAppController } = await take('app/FormalAppController.js');
const buy = { type: 'BUY', offerId: 'offer.bait', quantity: '1' };

const rows = [];
const verify = async (id, run) => {
  const row = { id };
  try {
    await run(row);
    row.completed = true;
  } catch (error) {
    row.completed = false;
    row.error = String(error.stack || error).split('\n').slice(0, 3).join(' | ');
    process.exitCode = 1;
  }
  rows.push(row);
  console.log(JSON.stringify(row));
};

function make() {
  const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
  const stats = { dispatch: 0 };
  const adapter = {
    read: bundle.app.read,
    initialize: () => bundle.app.initialize(),
    subscribe: (fn) => bundle.app.subscribe(fn),
    tick: () => bundle.app.tick(),
    recoverSave: (opts) => bundle.app.recoverSave(opts),
    confirmCorruptMarkerRecovery: (opts) => bundle.app.confirmCorruptMarkerRecovery?.(opts),
    requestDelete: () => bundle.app.requestDelete(),
    confirmDelete: (t) => bundle.app.confirmDelete(t),
    startNewGame: () => bundle.app.startNewGame(),
    onHide: () => bundle.app.onHide(),
    onShow: () => bundle.app.onShow(),
    setSceneReady: () => bundle.app.setSceneReady?.(),
    dispatch: async (env) => { stats.dispatch += 1; return bundle.app.dispatch(env); },
  };
  const controller = new FormalAppController(adapter, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
  return { bundle, controller, stats };
}
const econ = (bundle) => ({
  gold: bundle.app.read.player().gold,
  bait: bundle.app.read.inventory().baitStock['bait.consumable'] ?? '0',
  revision: bundle.app.read.commandMetadata().revision,
  nextSeq: bundle.app.read.commandMetadata().nextSeq,
});
const brief = (r) => (r.ok ? { ok: true, seq: r.data?.seq ?? r.data?.receipt?.seq } : { ok: false, code: r.error.code, detail: r.error.detail });

async function setupH1H2(ctx) {
  const { controller, bundle } = ctx;
  assert.equal((await controller.initialize()).ok, true);
  ctx.initial = econ(bundle);
  bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'R4REV_EQ_R1' });
  const r1 = await controller.dispatchCommand(buy);
  assert.equal(r1.ok, false); assert.equal(r1.error.code, 'SAVE_UNCERTAIN');
  const H1 = controller.getState().lastCommand.retryHandle;
  const E1 = controller.getState().lastCommand.envelope;
  assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');
  bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'R4REV_EQ_R2' });
  const r2 = await controller.dispatchCommand(buy);
  assert.equal(r2.ok, false); assert.equal(r2.error.code, 'SAVE_UNCERTAIN');
  const H2 = controller.getState().lastCommand.retryHandle;
  const E2 = controller.getState().lastCommand.envelope;
  assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');
  const pending = controller.getState().pendingRetryCommand;
  return {
    H1, E1, H2, E2,
    facts: {
      distinctHandles: H1 !== H2, distinctEnvelopes: E1 !== E2,
      sameCanonicalEnvelope: JSON.stringify(E1) === JSON.stringify(E2),
      pendingHandleIsH1: pending?.retryHandle === H1, pendingEnvelopeIsE1: pending?.envelope === E1,
      pendingSeq: pending?.seq, retained: controller.getRetainedRetryRecordCount(),
      afterSetup: econ(bundle), dispatchAfterSetup: ctx.stats.dispatch,
    },
  };
}

// Scenario A: H2 commits first, then H1 replays.
await verify('scenario-A-H2-commits-then-H1-replays', async (row) => {
  const ctx = make();
  const { H1, H2, E1, E2, facts } = await setupH1H2(ctx);
  Object.assign(row, { setup: facts });
  const d0 = ctx.stats.dispatch;
  const rH2 = await ctx.controller.retryCommand(H2);
  row.H2 = { ...brief(rH2), dispatchDelta: ctx.stats.dispatch - d0, econ: econ(ctx.bundle), pending: ctx.controller.getState().pendingRetryCommand?.seq ?? null };
  const d1 = ctx.stats.dispatch;
  const rH1 = await ctx.controller.retryCommand(H1);
  row.H1 = { ...brief(rH1), dispatchDelta: ctx.stats.dispatch - d1, econ: econ(ctx.bundle), pending: ctx.controller.getState().pendingRetryCommand?.seq ?? null };
  const d2 = ctx.stats.dispatch;
  const rE2 = await ctx.controller.dispatchCommandWithEnvelope(E2);
  const rE1 = await ctx.controller.dispatchCommandWithEnvelope(E1);
  const rPending = await ctx.controller.retryPendingCommand();
  row.afterReplays = { E2: brief(rE2), E1: brief(rE1), retryPending: brief(rPending), dispatchDelta: ctx.stats.dispatch - d2, econ: econ(ctx.bundle), retained: ctx.controller.getRetainedRetryRecordCount() };
  ctx.controller.destroy();
  // Acceptance: legal equivalent handle H2 must be accepted (not RETRY_ENVELOPE_MODIFIED) and commit exactly once.
  assert.notEqual(rH2.ok === false && rH2.error.detail, 'RETRY_ENVELOPE_MODIFIED', 'legal equivalent handle H2 rejected as RETRY_ENVELOPE_MODIFIED');
  assert.equal(rH2.ok, true, 'H2 legal retry must succeed');
  assert.equal(row.H2.dispatchDelta, 1);
  assert.equal(rH1.ok, true, 'H1 replay must return idempotent receipt');
  assert.equal(row.H1.econ.gold, row.H2.econ.gold, 'no double charge on H1 replay');
});

// Scenario B: H1 commits first, then H2 replays.
await verify('scenario-B-H1-commits-then-H2-replays', async (row) => {
  const ctx = make();
  const { H1, H2, E1, E2, facts } = await setupH1H2(ctx);
  Object.assign(row, { setup: facts });
  const d0 = ctx.stats.dispatch;
  const rH1 = await ctx.controller.retryCommand(H1);
  row.H1 = { ...brief(rH1), dispatchDelta: ctx.stats.dispatch - d0, econ: econ(ctx.bundle), pending: ctx.controller.getState().pendingRetryCommand?.seq ?? null };
  const d1 = ctx.stats.dispatch;
  const rH2 = await ctx.controller.retryCommand(H2);
  row.H2 = { ...brief(rH2), dispatchDelta: ctx.stats.dispatch - d1, econ: econ(ctx.bundle) };
  const d2 = ctx.stats.dispatch;
  const rE2 = await ctx.controller.dispatchCommandWithEnvelope(E2);
  const rE1 = await ctx.controller.dispatchCommandWithEnvelope(E1);
  row.afterReplays = { E2: brief(rE2), E1: brief(rE1), dispatchDelta: ctx.stats.dispatch - d2, econ: econ(ctx.bundle), retained: ctx.controller.getRetainedRetryRecordCount() };
  ctx.controller.destroy();
  assert.equal(rH1.ok, true);
  assert.equal(row.H1.dispatchDelta, 1);
  assert.equal(row.H1.econ.gold, '290');
  assert.notEqual(rH2.ok === false && rH2.error.detail, 'RETRY_ENVELOPE_MODIFIED', 'legal equivalent handle H2 rejected as RETRY_ENVELOPE_MODIFIED');
  assert.equal(rH2.ok, true, 'H2 replay must return idempotent receipt');
  assert.equal(row.H2.econ.gold, '290', 'no double charge');
});

// Scenario C: retryPendingCommand (no handle) commits once; then H1/H2/E1/E2 replay.
await verify('scenario-C-retryPending-then-H1-H2-replay', async (row) => {
  const ctx = make();
  const { H1, H2, E1, E2, facts } = await setupH1H2(ctx);
  Object.assign(row, { setup: facts });
  const d0 = ctx.stats.dispatch;
  const rP = await ctx.controller.retryPendingCommand();
  row.retryPending = { ...brief(rP), dispatchDelta: ctx.stats.dispatch - d0, econ: econ(ctx.bundle), pending: ctx.controller.getState().pendingRetryCommand?.seq ?? null };
  const rH1 = await ctx.controller.retryCommand(H1);
  const rH2 = await ctx.controller.retryCommand(H2);
  const rE1 = await ctx.controller.dispatchCommandWithEnvelope(E1);
  const rE2 = await ctx.controller.dispatchCommandWithEnvelope(E2);
  row.replays = { H1: brief(rH1), H2: brief(rH2), E1: brief(rE1), E2: brief(rE2), econ: econ(ctx.bundle) };
  ctx.controller.destroy();
  assert.equal(rP.ok, true); assert.equal(row.retryPending.dispatchDelta, 1);
  assert.equal(row.retryPending.econ.gold, '290');
  assert.equal(rH1.ok, true);
  assert.equal(rH2.ok, true, `H2 replay after retryPending: ${JSON.stringify(brief(rH2))}`);
  assert.equal(row.replays.econ.gold, '290');
});

// Scenario D: envelope E2 (equivalent canonical) as the legal retry key.
await verify('scenario-D-E2-envelope-commits-then-H1', async (row) => {
  const ctx = make();
  const { H1, E2, facts } = await setupH1H2(ctx);
  Object.assign(row, { setup: facts });
  const d0 = ctx.stats.dispatch;
  const rE2 = await ctx.controller.dispatchCommandWithEnvelope(E2);
  row.E2 = { ...brief(rE2), dispatchDelta: ctx.stats.dispatch - d0, econ: econ(ctx.bundle) };
  const rH1 = await ctx.controller.retryCommand(H1);
  row.H1 = { ...brief(rH1), econ: econ(ctx.bundle) };
  ctx.controller.destroy();
  assert.equal(rE2.ok, true); assert.equal(row.E2.dispatchDelta, 1); assert.equal(row.H1.econ.gold, '290');
});

// Scenario E: generation switch invalidates all equivalent handles/envelopes with zero dispatch.
await verify('scenario-E-generation-switch-invalidates-all-equivalents', async (row) => {
  const ctx = make();
  const { H1, H2, E1, E2, facts } = await setupH1H2(ctx);
  Object.assign(row, { setup: facts });
  const challenge = await ctx.controller.requestDelete();
  assert.equal(challenge.ok, true);
  await ctx.controller.confirmDelete(challenge.data.token);
  assert.equal((await ctx.controller.startNewGame()).ok, true);
  const before = ctx.stats.dispatch;
  const res = {
    H1: brief(await ctx.controller.retryCommand(H1)),
    H2: brief(await ctx.controller.retryCommand(H2)),
    E1: brief(await ctx.controller.dispatchCommandWithEnvelope(E1)),
    E2: brief(await ctx.controller.dispatchCommandWithEnvelope(E2)),
    pending: brief(await ctx.controller.retryPendingCommand()),
  };
  Object.assign(row, { res, dispatchDelta: ctx.stats.dispatch - before, econ: econ(ctx.bundle), retained: ctx.controller.getRetainedRetryRecordCount(), pendingView: ctx.controller.getState().pendingRetryCommand });
  ctx.controller.destroy();
  for (const k of ['H1', 'H2', 'E1', 'E2', 'pending']) assert.equal(res[k].ok, false, k);
  assert.equal(row.dispatchDelta, 0);
});

fs.writeFileSync(path.join(here, 'retry-equivalent-handle-review.json'), JSON.stringify({ repo, rows }, null, 2));
