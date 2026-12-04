/**
 * FE-002-R1 P1-02 Red Reproduction Probe (run BEFORE fixing FormalAppController).
 * Reproduces Codex's retired-session-envelope (300 -> 290) and retry-live-post-publish-state (forwarded=1).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const compiledScripts = path.join(repoRoot, 'tests/frontend/fe-002/.compiled/apps/game-client/assets/scripts');
const outPath = path.join(repoRoot, 'reports/frontend/FE-002-R1/evidence/red/red-controller-replay-probe.json');

const take = (rel) => import(pathToFileURL(path.join(compiledScripts, rel)).href);
const { createIsolatedDevGameApplication } = await take('testing/DevRuntimePorts.js');
const { FormalAppController } = await take('app/FormalAppController.js');

const buy = { type: 'BUY', offerId: 'offer.bait', quantity: '1' };
const rows = [];

// 1. Retired session envelope accepted in new generation (300 -> 290)
{
  const { controller, app } = createIsolatedDevGameApplication({ explicitDevAssembly: true });
  await controller.initialize();
  const priorPersistence = app.read.persistence();
  const firstBuy = await controller.dispatchCommand(buy);
  assert.equal(firstBuy.ok, true);
  const oldEnvelope = controller.getState().lastCommand.envelope;

  const delReq = await controller.requestDelete();
  assert.equal(delReq.ok, true);
  const delConf = await controller.confirmDelete(delReq.data.token);
  assert.equal(delConf.ok, true);
  const newGame = await controller.startNewGame();
  assert.equal(newGame.ok, true);

  const newPersistence = app.read.persistence();
  const newMeta = app.read.commandMetadata();
  const goldBefore = app.read.player().gold;
  const replayResult = await controller.dispatchCommandWithEnvelope(oldEnvelope);
  const goldAfter = app.read.player().gold;

  rows.push({
    id: 'retired-session-envelope-red',
    priorPersistence,
    newPersistence,
    oldEnvelope,
    newMeta,
    goldBefore,
    replayResult,
    goldAfter,
    reproduced300To290: goldBefore === '300' && goldAfter === '290' && replayResult.ok === true,
  });
  controller.destroy();
}

// 2. Post-publish synchronous listener drift to ERROR still forwards dispatch
{
  const { app } = createIsolatedDevGameApplication({ explicitDevAssembly: true });
  let forcedRunState = null;
  let forwarded = 0;
  const read = {
    ...app.read,
    commandMetadata: () => {
      const meta = app.read.commandMetadata();
      return forcedRunState ? { ...meta, runState: forcedRunState } : meta;
    },
  };
  const adapter = {
    read,
    initialize: () => app.initialize(),
    startNewGame: () => app.startNewGame(),
    tick: () => app.tick(),
    onHide: () => app.onHide(),
    onShow: () => app.onShow(),
    subscribe: (fn) => app.subscribe(fn),
    recoverSave: (req) => app.recoverSave(req),
    requestDelete: () => app.requestDelete(),
    confirmDelete: (token) => app.confirmDelete(token),
    dispatch: async () => {
      forwarded += 1;
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'probe-port', retryable: false } };
    },
  };
  const controller = new FormalAppController(adapter, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
  await controller.initialize();
  controller.subscribe((s) => {
    if (s.commandInFlight) forcedRunState = 'ERROR';
  });
  const meta = app.read.commandMetadata();
  const res = await controller.dispatchCommandWithEnvelope({
    seq: meta.nextSeq,
    expectedRevision: meta.revision,
    command: buy,
  });
  rows.push({
    id: 'retry-live-post-publish-state-red',
    forcedRunState,
    forwarded,
    res,
    reproducedUnexpectedForward: forwarded === 1,
  });
  controller.destroy();
}

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(rows, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(rows, null, 2));
