/**
 * FE-002-R4 REVIEW-01 supplement: a different same-seq command must not replace the pending record
 * without legal recovery + admission; the new command's own SAVE_UNCERTAIN cannot prove old termination.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = process.env.REVIEW_REPO || 'E:/idle-fishing-review-fe002-r4';
const base = path.join(repo, 'tests/frontend/fe-002/.compiled/apps/game-client/assets/scripts');
const take = (f) => import(pathToFileURL(path.join(base, f)).href);
const { createIsolatedDevGameApplication } = await take('testing/DevRuntimePorts.js');
const { FormalAppController } = await take('app/FormalAppController.js');
const buy = (q) => ({ type: 'BUY', offerId: 'offer.bait', quantity: q });
const code = (r) => (r.ok ? 'OK' : `${r.error.code}/${r.error.detail}`);

const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
let n = 0; const a = bundle.app;
const adapter = {
  read: a.read, initialize: () => a.initialize(), subscribe: (f) => a.subscribe(f), tick: () => a.tick(),
  recoverSave: (o) => a.recoverSave(o), confirmCorruptMarkerRecovery: (o) => a.confirmCorruptMarkerRecovery(o),
  requestDelete: () => a.requestDelete(), confirmDelete: (t) => a.confirmDelete(t), startNewGame: () => a.startNewGame(),
  onHide: () => a.onHide(), onShow: () => a.onShow(), setSceneReady: (...x) => a.setSceneReady(...x),
  dispatch: (e) => { n += 1; return a.dispatch(e); },
};
const c = new FormalAppController(adapter, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
const econ = () => ({ gold: a.read.player().gold, revision: a.read.commandMetadata().revision, nextSeq: a.read.commandMetadata().nextSeq });
const out = {};
await c.initialize();
bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'GATE_1' });
out.first = code(await c.dispatchCommand(buy('1')));
const H1 = c.getState().lastCommand.retryHandle;
const pend1 = c.getState().pendingRetryCommand;
// No recoverStandard: attempt a different command immediately.
const d0 = n;
out.differentWithoutRecover = code(await c.dispatchCommand(buy('2')));
out.differentWithoutRecoverDispatchDelta = n - d0;
const pend2 = c.getState().pendingRetryCommand;
out.pendingUnchangedWithoutRecover = pend2?.retryHandle === pend1?.retryHandle;
out.H1StillAcceptedAfterRejectedDifferent = null; // filled after recovery below
out.retained = c.getRetainedRetryRecordCount();
out.econNoRecover = econ();
// Legal recovery; then H1 still valid (not revoked by the refused different command).
out.recover = (await c.recoverStandard()).outcome;
out.pendingAfterRecoverIsH1 = c.getState().pendingRetryCommand?.retryHandle === H1;
const r = await c.retryCommand(H1);
out.H1StillAcceptedAfterRejectedDifferent = code(r);
out.econFinal = econ(); out.retainedFinal = c.getRetainedRetryRecordCount();
c.destroy();
console.log(JSON.stringify(out));
fs.writeFileSync(path.join(here, `retry-replace-gate-review${process.env.OUT_SUFFIX || ''}.json`), JSON.stringify(out, null, 2));
