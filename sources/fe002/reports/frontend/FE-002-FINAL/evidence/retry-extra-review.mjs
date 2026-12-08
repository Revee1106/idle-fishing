
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout } from 'node:timers/promises';
const audit = process.env.AUDIT_DIR || 'E:/idle-fishing-review-output/FE-002-R5-REVIEW/evidence';
const repo = process.env.REVIEW_REPO || 'E:/idle-fishing-review-fe002-r5';
const base = path.join(repo, 'tests/frontend/fe-002/.compiled/apps/game-client/assets/scripts');
const take = file => import(pathToFileURL(path.join(base, file)));
const { createIsolatedDevGameApplication } = await take('testing/DevRuntimePorts.js');
const { FormalAppController } = await take('app/FormalAppController.js');
const buy = { type: 'BUY', offerId: 'offer.bait', quantity: '1' };
function retained(controller) {
  return Array.from(controller.activeRetryRecords).map(r => ({ seq: r.envelopeSnapshot.seq,
    pending: r.pendingUncertain, sessionRevoked: r.session.revoked }));
}
function init() {
  const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
  const controller = new FormalAppController(bundle.app, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
  return { bundle, controller };
}
const rows = [];
for (const iterations of [1200, 3000]) {
  const { bundle, controller } = init();
  assert.equal((await controller.initialize()).ok, true);
  const refs = [];
  let passed = 0, failed = 0, max = 0;
  for (let i = 0; i < iterations; i++) {
    const result = await controller.dispatchCommand(buy);
    if (result.ok) passed++;
    else failed++;
    const last = controller.getState().lastCommand;
    if (i % 51 === 0 && last?.retryHandle && last?.envelope) refs.push(new WeakRef(last.retryHandle), new WeakRef(last.envelope));
    max = Math.max(max, controller.getRetainedRetryRecordCount());
  }
  await setTimeout(0);
  global.gc();
  global.gc();
  const regaining = refs.filter(r => r.deref() === undefined).length;
  rows.push({ iterations, passed, failed, refs: refs.length, collected: regaining,
    max, final: retained(controller), gold: bundle.app.read.player().gold });
  assert.ok(passed > 0 && failed > 0);
  assert.equal(max, 1);
  assert.ok(regaining > 0);
  controller.destroy();
}
console.log(JSON.stringify({ kind: 'growth', rows }));
const { bundle, controller } = init();
assert.equal((await controller.initialize()).ok, true);
assert.equal((await controller.dispatchCommand(buy)).ok, true);
const history = controller.getState().lastCommand.retryHandle;
const oldGold = bundle.app.read.player().gold;
bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'REVIEW_WRITE_ACK_UNCERTAIN' });
const uncertain = await controller.dispatchCommand(buy);
assert.equal(uncertain.error?.code, 'SAVE_UNCERTAIN');
const pending = controller.getState().lastCommand.retryHandle;
const whileFrozen = await controller.dispatchCommand(buy);
assert.equal(whileFrozen.ok, false);
assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');
assert.equal(bundle.app.read.player().gold, oldGold);
const beforeReplay = retained(controller);
const replayed = await controller.retryCommand(history);
const afterReplay = retained(controller);
assert.equal(replayed.ok, true, 'the immediately preceding transaction is a real idempotent receipt');
assert.equal(bundle.app.read.player().gold, oldGold);
const result = await controller.retryCommand(pending);
const final = retained(controller);
assert.equal(result.ok, true, 'an external caller that still holds the WeakMap key can retry');
assert.equal(BigInt(bundle.app.read.player().gold), BigInt(oldGold) - 10n);
const lifecycle = { beforeReplay, afterReplay, final, replayed: replayed.data, retried: result.data };
console.log(JSON.stringify({ kind: 'historical-retry', ...lifecycle }));
fs.writeFileSync(path.join(audit, 'retry-extra.json'), JSON.stringify({ rows, lifecycle }, null, 2));
assert.ok(afterReplay.some(r => r.pending && r.seq === pending.seq),
  'idempotent replay of the older success must keep the newer unresolved retry record');

