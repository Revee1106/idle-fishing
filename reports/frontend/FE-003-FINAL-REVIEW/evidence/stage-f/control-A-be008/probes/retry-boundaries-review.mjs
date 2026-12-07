/**
 * FE-002-R3 independent review: pending retry lifecycle boundaries.
 * Uses the fixed candidate's compiled controller + real BE-008 runtime.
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
let current;
const verify = async (id, run) => {
  current = {};
  let row;
  try {
    await run(current);
    row = { id, completed: true, ...current };
  } catch (error) {
    row = { id, completed: false, error: error.stack, ...current };
    process.exitCode = 1;
  }
  rows.push(row);
  console.log(JSON.stringify({ id: row.id, completed: row.completed, ...(row.completed ? {} : { error: row.error.split('\n')[0] }) }));
};

function make(faults = true) {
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
    dispatch: async (env) => {
      stats.dispatch += 1;
      return bundle.app.dispatch(env);
    },
  };
  const controller = new FormalAppController(adapter, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
  return { bundle, controller, stats, adapter, faults };
}

const pendingView = (controller) => {
  const pending = controller.getState().pendingRetryCommand;
  return pending ? { seq: pending.seq, expectedRevision: pending.expectedRevision, frozen: Object.isFrozen(pending.envelope) } : null;
};
const records = (controller) => Array.from(controller.activeRetryRecords).map((record) => ({
  seq: record.envelopeSnapshot.seq, pending: record.pendingUncertain, revoked: record.revoked,
}));

// 1. Repeated SAVE_UNCERTAIN on the same sequence must not accumulate unbounded strong references.
await verify('same-seq-repeated-uncertainty-bounded', async (row) => {
  const { controller, bundle } = make();
  assert.equal((await controller.initialize()).ok, true);
  const counts = [];
  for (let cycle = 0; cycle < 20; cycle += 1) {
    bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: `REVIEW_REPEAT_${cycle}` });
    const result = await controller.dispatchCommand(buy);
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'SAVE_UNCERTAIN');
    const recovered = await controller.recoverStandard();
    assert.equal(recovered.outcome, 'RECOVERED_VALID');
    counts.push({ cycle, retained: controller.getRetainedRetryRecordCount(), pending: records(controller).filter((r) => r.pending).length });
  }
  Object.assign(row, { counts, maxRetained: Math.max(...counts.map((c) => c.retained)), pendingView: pendingView(controller) });
  const resolved = await controller.retryPendingCommand();
  assert.equal(resolved.ok, true);
  Object.assign(row, { afterResolveRetained: controller.getRetainedRetryRecordCount(), afterResolvePending: pendingView(controller) });
  controller.destroy();
  // The explicit acceptance boundary: repeated uncertainty for the same pending command
  // may not accumulate one strong record per failed attempt.
  assert.ok(Math.max(...counts.map((c) => c.retained)) <= 2,
    `pending retry records grew unbounded: ${JSON.stringify(counts)}`);
});

// 2. A transient BUSY / NOT_RUNNING must not resolve the pending context.
await verify('busy-does-not-clear-pending', async (row) => {
  const { controller, bundle } = make();
  assert.equal((await controller.initialize()).ok, true);
  assert.equal((await controller.dispatchCommand(buy)).ok, true);
  bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'REVIEW_BUSY_PENDING' });
  assert.equal((await controller.dispatchCommand(buy)).ok, false);
  assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');
  assert.equal(pendingView(controller)?.seq, '2');
  bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'REVIEW_BUSY_RETRY' });
  const retrying = controller.retryPendingCommand();
  const busy = await controller.dispatchCommand(buy);
  assert.equal(busy.ok, false);
  assert.equal(busy.error.code, 'BUSY');
  const retried = await retrying;
  assert.equal(retried.ok, false);
  assert.equal(retried.error.code, 'SAVE_UNCERTAIN');
  Object.assign(row, { pendingAfterBusy: pendingView(controller), recordsAfterBusy: records(controller) });
  assert.equal(pendingView(controller)?.seq, '2');
  assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');
  assert.equal(pendingView(controller)?.seq, '2');
  // While FROZEN, command attempts are NOT_RUNNING and must not touch the pending record.
  const notRunning = await controller.dispatchCommand(buy);
  Object.assign(row, { notRunning });
  controller.destroy();
});

// 3. Untrusted/stale replay rejections must not clear the pending record.
await verify('stale-untrusted-does-not-clear-pending', async (row) => {
  const { controller, bundle } = make();
  assert.equal((await controller.initialize()).ok, true);
  assert.equal((await controller.dispatchCommand(buy)).ok, true);
  const history = controller.getState().lastCommand.retryHandle;
  bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'REVIEW_STALE_PENDING' });
  assert.equal((await controller.dispatchCommand(buy)).ok, false);
  assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');
  const naked = await controller.dispatchCommandWithEnvelope({ seq: '1', expectedRevision: '1', command: buy });
  const clone = await controller.dispatchCommandWithEnvelope(JSON.parse(JSON.stringify(history)));
  Object.assign(row, { naked: naked.error?.code, clone: clone.error?.code, pending: pendingView(controller) });
  assert.equal(naked.ok, false);
  assert.equal(clone.ok, false);
  assert.equal(pendingView(controller)?.seq, '2');
  // The historical idempotent replay is legal and also must not clear it.
  assert.equal((await controller.retryCommand(history)).ok, true);
  assert.equal(pendingView(controller)?.seq, '2');
  controller.destroy();
});

// 4. A definitive termination of the same command releases the pending record.
await verify('definitive-termination-releases', async (row) => {
  const { controller, bundle } = make();
  assert.equal((await controller.initialize()).ok, true);
  assert.equal((await controller.dispatchCommand(buy)).ok, true);
  bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'REVIEW_RESOLVE_SEQ2' });
  assert.equal((await controller.dispatchCommand(buy)).ok, false);
  assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');
  assert.equal(pendingView(controller)?.seq, '2');
  const retry = await controller.retryPendingCommand();
  assert.equal(retry.ok, true);
  Object.assign(row, { retry, gold: bundle.app.read.player().gold, revision: bundle.app.read.commandMetadata().revision, nextSeq: bundle.app.read.commandMetadata().nextSeq, pending: pendingView(controller), retained: controller.getRetainedRetryRecordCount() });
  assert.equal(pendingView(controller), null);
  assert.equal(bundle.app.read.player().gold, '280');
  assert.equal(controller.getRetainedRetryRecordCount(), 1);
  controller.destroy();
});

// 5. A newer authoritative commit may legitimately resolve an older pending context.
await verify('new-authoritative-commit-resolves-old-pending', async (row) => {
  const { controller, bundle } = make();
  assert.equal((await controller.initialize()).ok, true);
  assert.equal((await controller.dispatchCommand(buy)).ok, true);
  bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'REVIEW_SUPERSEDE_SEQ2' });
  assert.equal((await controller.dispatchCommand(buy)).ok, false);
  assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');
  assert.equal(pendingView(controller)?.seq, '2');
  // A new valid command on the same BE-008 sequence commits deterministically and advances nextSeq.
  const committed = await controller.dispatchCommand(buy);
  Object.assign(row, { committed: { ok: committed.ok }, gold: bundle.app.read.player().gold,
    nextSeq: bundle.app.read.commandMetadata().nextSeq, pending: pendingView(controller), retained: records(controller) });
  assert.equal(committed.ok, true);
  assert.equal(bundle.app.read.commandMetadata().nextSeq, '3');
  assert.equal(pendingView(controller), null, 'an authoritative commit for the same sequence supersedes the pending retry');
  controller.destroy();
});

// 6. Generation transition and destroy invalidate the pending context with zero dispatch.
await verify('generation-and-destroy-invalidate', async (row) => {
  const { controller, bundle, stats } = make();
  assert.equal((await controller.initialize()).ok, true);
  assert.equal((await controller.dispatchCommand(buy)).ok, true);
  const history = controller.getState().lastCommand.retryHandle;
  bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'REVIEW_GEN_PENDING' });
  assert.equal((await controller.dispatchCommand(buy)).ok, false);
  const pendingHandle = controller.getState().pendingRetryCommand?.retryHandle;
  assert.ok(pendingHandle);
  assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');
  const challenge = await controller.requestDelete();
  assert.equal(challenge.ok, true);
  await controller.confirmDelete(challenge.data.token);
  const newGame = await controller.startNewGame();
  assert.equal(newGame.ok, true);
  const before = stats.dispatch;
  const oldPending = await controller.retryCommand(pendingHandle);
  const oldHistory = await controller.retryCommand(history);
  Object.assign(row, { pendingAfterNewGame: pendingView(controller), oldPending: oldPending.error?.code, oldHistory: oldHistory.error?.code, dispatchDelta: stats.dispatch - before, gold: bundle.app.read.player().gold });
  assert.equal(pendingView(controller), null);
  assert.equal(oldPending.ok, false);
  assert.equal(oldHistory.ok, false);
  assert.equal(stats.dispatch, before);
  assert.equal(bundle.app.read.player().gold, '300');
  controller.destroy();
  const afterDestroy = await controller.retryPendingCommand();
  Object.assign(row, { afterDestroy: afterDestroy.error?.code });
  assert.equal(afterDestroy.ok, false);
});

fs.writeFileSync(path.join(here, 'retry-boundaries-review.json'), JSON.stringify({ rows, generatedAt: new Date().toISOString() }, null, 2));
console.log('WROTE', path.join(here, 'retry-boundaries-review.json'));
