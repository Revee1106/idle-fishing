/**
 * FE-002-R3 Verification Suite (NEW-03 Pending Retry Lifecycle + NEW-06 Build Failure Closure).
 *
 * Exercises:
 * - Real BE-008 engine & ApplicationApi (createIsolatedDevGameApplication)
 * - Controlled fault-injection preload harness for deterministic build/declaration CLI failures
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const compiledRoot = path.join(__dirname, '.compiled/apps/game-client/assets/scripts');

const take = (rel) => import(pathToFileURL(path.join(compiledRoot, rel)).href);
const { createIsolatedDevGameApplication } = await take('testing/DevRuntimePorts.js');
const { FormalAppController } = await take('app/FormalAppController.js');

const buyCmd = { type: 'BUY', offerId: 'offer.bait', quantity: '1' };

function wrapDispatchSpy(app) {
  let dispatchCalls = 0;
  const wrapped = {
    read: app.read,
    initialize: (...a) => app.initialize(...a),
    subscribe: (...a) => app.subscribe(...a),
    tick: (...a) => app.tick(...a),
    recoverSave: (...a) => app.recoverSave(...a),
    confirmCorruptMarkerRecovery: (...a) => app.confirmCorruptMarkerRecovery(...a),
    requestDelete: (...a) => app.requestDelete(...a),
    confirmDelete: (...a) => app.confirmDelete(...a),
    startNewGame: (...a) => app.startNewGame(...a),
    onHide: (...a) => app.onHide(...a),
    onShow: (...a) => app.onShow(...a),
    setSceneReady: (...a) => app.setSceneReady(...a),
    dispatch: (env) => {
      dispatchCalls += 1;
      return app.dispatch(env);
    },
  };
  return { wrapped, getDispatchCalls: () => dispatchCalls };
}

test('R3-01-01: Pending SAVE_UNCERTAIN context survives historical replays, failures & stale retries without external handle ref', async () => {
  const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
  const spy = wrapDispatchSpy(bundle.app);
  const controller = new FormalAppController(spy.wrapped, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
  assert.equal((await controller.initialize()).ok, true);

  // seq 1 succeeds
  const r1 = await controller.dispatchCommand(buyCmd);
  assert.equal(r1.ok, true);
  const historyHandle = controller.getState().lastCommand.retryHandle;
  assert.equal(historyHandle.seq, '1');
  const goldAfterSeq1 = bundle.app.read.player().gold;
  assert.equal(goldAfterSeq1, '290');

  // seq 2 hits SAVE_UNCERTAIN (caller intentionally drops external handle ref)
  bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'R3_WRITE_ACK_UNCERTAIN' });
  const r2 = await controller.dispatchCommand(buyCmd);
  assert.equal(r2.ok, false);
  if (!r2.ok) assert.equal(r2.error.code, 'SAVE_UNCERTAIN');
  assert.equal(controller.getState().pendingRetryCommand?.seq, '2');

  // Failing commands while FROZEN and stale/rejected commands after recovery must not evict pending seq 2
  const frozenReject = await controller.dispatchCommand(buyCmd);
  assert.equal(frozenReject.ok, false);
  assert.equal(controller.getState().pendingRetryCommand?.seq, '2');

  // Standard recovery restores seq 1 watermark (nextSeq=2)
  const rec = await controller.recoverStandard();
  assert.equal(rec.outcome, 'RECOVERED_VALID');
  assert.equal(bundle.app.read.player().gold, goldAfterSeq1);
  assert.equal(bundle.app.read.commandMetadata().nextSeq, '2');
  assert.equal(controller.getState().pendingRetryCommand?.seq, '2');

  // Replay historical seq 1 multiple times -> idempotent receipt, gold unchanged, pending seq 2 stays retained!
  for (let i = 0; i < 3; i += 1) {
    const replay = await controller.retryCommand(historyHandle);
    assert.equal(replay.ok, true);
    assert.equal(bundle.app.read.player().gold, goldAfterSeq1);
    assert.equal(controller.getState().lastCommand?.seq, '1');
    assert.equal(controller.getState().pendingRetryCommand?.seq, '2');
    const retained = Array.from(controller.activeRetryRecords);
    assert.ok(retained.some((recItem) => recItem.pendingUncertain && recItem.envelopeSnapshot.seq === '2'));
  }

  // Invalid / untrusted command replay after recovery must not evict pending seq 2
  const nakedReject = await controller.dispatchCommandWithEnvelope({
    seq: '1',
    expectedRevision: '1',
    command: buyCmd,
  });
  assert.equal(nakedReject.ok, false);
  assert.equal(controller.getState().pendingRetryCommand?.seq, '2');

  // Re-dispatching an uncertain failure without sequence progression leaves pending seq 2 intact; retryPendingCommand commits once
  const callsBeforePending = spy.getDispatchCalls();
  const retried = await controller.retryPendingCommand();
  assert.equal(retried.ok, true);
  assert.equal(spy.getDispatchCalls(), callsBeforePending + 1);
  assert.equal(bundle.app.read.player().gold, '280');
  assert.equal(bundle.app.read.commandMetadata().revision, '2');
  assert.equal(bundle.app.read.commandMetadata().nextSeq, '3');
  assert.equal(controller.getState().pendingRetryCommand, null);
  assert.equal(controller.getRetainedRetryRecordCount(), 1);
  assert.equal(Array.from(controller.activeRetryRecords).some((x) => x.pendingUncertain), false);

  // Separate check: if a failing business command DOES consume seq 2 cleanly on BE-008, pending stays until retried -> COMMAND_CONFLICT terminates it cleanly
  bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'R3_CONFLICT_CHECK' });
  const r3Unc = await controller.dispatchCommand(buyCmd);
  assert.equal(r3Unc.ok, false);
  assert.equal(controller.getState().pendingRetryCommand?.seq, '3');
  assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');
  const badBuy = await controller.dispatchCommand({ type: 'BUY', offerId: 'offer.nonexistent', quantity: '1' });
  assert.equal(badBuy.ok, false);
  assert.equal(controller.getState().pendingRetryCommand?.seq, '3');
  const conflictRetry = await controller.retryPendingCommand();
  assert.equal(conflictRetry.ok, false);
  assert.equal(conflictRetry.error.code, 'COMMAND_CONFLICT');
  assert.equal(controller.getState().pendingRetryCommand, null);
  assert.equal(controller.getRetainedRetryRecordCount(), 1);

  controller.destroy();
});

test('R3-01-02: Controller-held pendingRetryCommand immutable envelope retries safely & releases after settlement', async () => {
  const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
  const controller = new FormalAppController(bundle.app, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
  assert.equal((await controller.initialize()).ok, true);

  assert.equal((await controller.dispatchCommand(buyCmd)).ok, true);
  const seq1Env = controller.getState().lastCommand.envelope;

  bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'R3_ENV_UNCERTAIN' });
  const unc = await controller.dispatchCommand(buyCmd);
  assert.equal(unc.ok, false);
  assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');

  // Replay historical seq 1 via envelope
  assert.equal((await controller.dispatchCommandWithEnvelope(seq1Env)).ok, true);
  const pendingCtx = controller.getState().pendingRetryCommand;
  assert.ok(pendingCtx && pendingCtx.seq === '2');
  assert.equal(Object.isFrozen(pendingCtx.envelope), true);

  // Replay seq 2 via envelope from controller state
  const res = await controller.dispatchCommandWithEnvelope(pendingCtx.envelope);
  assert.equal(res.ok, true);
  assert.equal(bundle.app.read.player().gold, '280');
  assert.equal(controller.getState().pendingRetryCommand, null);
  assert.equal(controller.getRetainedRetryRecordCount(), 1);

  controller.destroy();
});

test('R3-01-03: Generation transition revokes pending & historical contexts (0 dispatch) and prevents late pollution', async () => {
  const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
  const spy = wrapDispatchSpy(bundle.app);
  const controller = new FormalAppController(spy.wrapped, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
  assert.equal((await controller.initialize()).ok, true);

  assert.equal((await controller.dispatchCommand(buyCmd)).ok, true);
  const oldHistHandle = controller.getState().lastCommand.retryHandle;

  bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'R3_GEN_UNCERTAIN' });
  assert.equal((await controller.dispatchCommand(buyCmd)).ok, false);
  const oldPendingHandle = controller.getState().pendingRetryCommand.retryHandle;
  assert.equal((await controller.recoverStandard()).outcome, 'RECOVERED_VALID');

  // Delete save + start new game
  const del = await controller.requestDelete();
  assert.equal(del.ok, true);
  await controller.confirmDelete(del.data.token);
  const newGame = await controller.startNewGame();
  assert.equal(newGame.ok, true);

  assert.equal(controller.getState().pendingRetryCommand, null);
  assert.equal(controller.getRetainedRetryRecordCount(), 0);
  assert.equal(bundle.app.read.player().gold, '300');

  const beforeCrossGen = spy.getDispatchCalls();
  const rOldPending = await controller.retryCommand(oldPendingHandle);
  const rOldHist = await controller.retryCommand(oldHistHandle);
  assert.equal(rOldPending.ok, false);
  assert.equal(rOldPending.error.code, 'STALE_COMMAND');
  assert.equal(rOldHist.ok, false);
  assert.equal(rOldHist.error.code, 'STALE_COMMAND');
  assert.equal(spy.getDispatchCalls(), beforeCrossGen);
  assert.equal(bundle.app.read.player().gold, '300');

  controller.destroy();
});

test('R3-01-04: 3000 continuous commands keep retained count=1 and allow GC reclamation of dropped handles', async () => {
  const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
  const controller = new FormalAppController(bundle.app, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
  assert.equal((await controller.initialize()).ok, true);

  const refs = [];
  let max = 0;
  for (let i = 0; i < 3000; i += 1) {
    await controller.dispatchCommand(buyCmd);
    const last = controller.getState().lastCommand;
    if (i % 51 === 0 && last?.retryHandle && last?.envelope) {
      refs.push(new WeakRef(last.retryHandle), new WeakRef(last.envelope));
    }
    max = Math.max(max, controller.getRetainedRetryRecordCount());
  }
  assert.equal(max, 1);
  assert.equal(controller.getState().pendingRetryCommand, null);

  await delay(0);
  if (typeof global.gc === 'function') {
    global.gc();
    global.gc();
    const collected = refs.filter((r) => r.deref() === undefined).length;
    assert.ok(collected > 0 && collected >= Math.floor(refs.length * 0.8), `collected=${collected}/${refs.length}`);
  }
  controller.destroy();
});

test('R3-02-01: Unified fail-closed cleanup across pre-build, build, audit & declaration failure boundaries', () => {
  const realBuild = path.join(repoRoot, 'apps/game-client/build/web-mobile');
  const realAudit = path.join(repoRoot, 'tests/frontend/fe-002-r1/audit-build-isolation.mjs');
  const realCli = 'C:\\ProgramData\\cocos\\editors\\Creator\\3.8.8\\CocosCreator.exe';
  assert.ok(fs.existsSync(path.join(realBuild, 'assets/main/index.js')), `Missing prerequisite build at ${realBuild}`);
  assert.ok(fs.existsSync(realAudit));
  assert.ok(fs.existsSync(realCli));
  assert.ok(fs.existsSync(path.join(repoRoot, 'packages/contracts/dist/index.d.ts')));

  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'fe002-r3-faults-'));
  try {
    // Write minimal child_process preload fixture for controlled Cocos CLI failures & marker injection
    const preloadPath = path.join(scratch, 'preload.mjs');
    fs.writeFileSync(
      preloadPath,
      `
import cp from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { syncBuiltinESMExports } from 'node:module';
const actual = cp.spawnSync;
cp.spawnSync = (cmd, args, opts) => {
  if (args?.[0] !== '--project') return actual(cmd, args, opts);
  const mode = process.env.FE_R3_NEG_MODE;
  const stage = args[1];
  if (mode === 'raw-cocos-failure' || mode === 'declaration-cli-failure') {
    if (mode === 'declaration-cli-failure') {
      const partial = path.join(stage, 'temp', 'declarations');
      fs.mkdirSync(partial, { recursive: true });
      fs.writeFileSync(path.join(partial, 'transient.txt'), 'partial declaration output');
    } else {
      fs.cpSync(process.env.FE_R3_NEG_BUILD, path.join(stage, 'build', 'web-mobile'), { recursive: true });
    }
    return { status: 9, stdout: 'controlled failure', stderr: 'controlled failure' };
  }
  const out = path.join(stage, 'build', 'web-mobile');
  fs.cpSync(process.env.FE_R3_NEG_BUILD, out, { recursive: true });
  if (mode === 'marker') fs.appendFileSync(path.join(out, 'assets/main/index.js'), '\\n/* DevRuntimePorts probe */');
  return { status: 36, stdout: 'controlled build handoff', stderr: '' };
};
syncBuiltinESMExports();
`,
      'utf8'
    );

    const makeFixture = (name, { sync = 'pass', audit = 'real', omitAsset = false, withOld = true, withSibling = true, withTypes = false } = {}) => {
      const root = path.join(scratch, name);
      const client = path.join(root, 'apps/game-client');
      for (const item of ['assets', 'scripts/build-cocos.mjs', 'scripts/prepare-cc-declarations.mjs', 'build-configs', 'package.json', 'tsconfig.json', 'settings', '.creator']) {
        const src = path.join(repoRoot, 'apps/game-client', item);
        if (fs.existsSync(src)) fs.cpSync(src, path.join(client, item), { recursive: true });
      }
      if (omitAsset) fs.unlinkSync(path.join(client, 'assets/scenes/MainGame.scene'));
      if (withOld) fs.cpSync(realBuild, path.join(client, 'build/web-mobile'), { recursive: true });
      if (withSibling) {
        fs.mkdirSync(path.join(client, 'build/wechatgame'), { recursive: true });
        fs.writeFileSync(path.join(client, 'build/wechatgame/sibling-sentinel.txt'), 'keep-me', 'utf8');
      }
      if (sync !== 'absent') {
        fs.writeFileSync(
          path.join(client, 'scripts/sync-be008-runtime.mjs'),
          sync === 'failure' ? 'console.error("controlled sync failure"); process.exit(7);\n' : 'process.exit(0);\n',
          'utf8'
        );
      }
      if (audit !== 'absent') {
        const dstAudit = path.join(root, 'tests/frontend/fe-002-r1/audit-build-isolation.mjs');
        fs.mkdirSync(path.dirname(dstAudit), { recursive: true });
        if (audit === 'failure') fs.writeFileSync(dstAudit, 'console.error("controlled audit failure"); process.exit(12);\n', 'utf8');
        else fs.copyFileSync(realAudit, dstAudit);
      }
      if (withTypes) {
        for (const pkg of ['contracts', 'game-core']) {
          const rel = path.join('packages', pkg, 'dist/index.d.ts');
          const src = path.join(repoRoot, rel);
          if (fs.existsSync(src)) {
            fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
            fs.copyFileSync(src, path.join(root, rel));
          }
        }
        // Provide dummy d.mts stubs inside runtime-dist so prepare-cc-declarations reaches Cocos step without building packages
        for (const rel of [
          'assets/scripts/runtime-dist/game-application/dist/cocos/index.d.mts',
          'assets/scripts/runtime-dist/game-core/dist/cocos/engine/index.d.mts',
          'assets/scripts/runtime-dist/game-config/dist/cocos/index.d.mts',
        ]) {
          const full = path.join(client, rel);
          fs.mkdirSync(path.dirname(full), { recursive: true });
          fs.writeFileSync(full, 'export {};\n', 'utf8');
        }
      }
      return { root, client, outDir: path.join(client, 'build/web-mobile'), siblingFile: path.join(client, 'build/wechatgame/sibling-sentinel.txt') };
    };

    // 1. Invalid target must reject BEFORE touching any build directory
    {
      const fx = makeFixture('invalid-target');
      const res = spawnSync(process.execPath, [path.join(fx.client, 'scripts/build-cocos.mjs'), '../escape'], { cwd: fx.root, encoding: 'utf8' });
      assert.equal(res.status, 2);
      assert.equal(fs.existsSync(fx.outDir), true, 'Invalid target must fail before clearing valid targets');
      assert.equal(fs.existsSync(fx.siblingFile), true);
    }

    // 2. All 7 build failure modes (pre-build + Cocos + audit) must exit non-zero, remove web-mobile, clean staging, preserve sibling, and fail standalone audit!
    const buildCases = [
      { name: 'sync-absent', opts: { sync: 'absent' }, exe: realCli, usePreload: false, expectedExit: 1 },
      { name: 'sync-fails', opts: { sync: 'failure' }, exe: realCli, usePreload: false, expectedExit: 7 },
      { name: 'cocos-tool-missing', opts: {}, exe: path.join(scratch, 'missing-CocosCreator.exe'), usePreload: false, expectedExit: 3 },
      { name: 'missing-asset', opts: { omitAsset: true }, exe: realCli, usePreload: true, expectedExit: 1 },
      { name: 'raw-cocos-failure', opts: {}, exe: realCli, usePreload: true, expectedExit: 9 },
      { name: 'audit-absent', opts: { audit: 'absent' }, exe: realCli, usePreload: true, expectedExit: 1 },
      { name: 'audit-failure', opts: { audit: 'failure' }, exe: realCli, usePreload: true, expectedExit: 1 },
      { name: 'marker', opts: {}, exe: realCli, usePreload: true, expectedExit: 1 },
    ];
    for (const c of buildCases) {
      const fx = makeFixture(c.name, c.opts);
      const args = [...(c.usePreload ? ['--import', pathToFileURL(preloadPath).href] : []), path.join(fx.client, 'scripts/build-cocos.mjs'), 'web-mobile'];
      const res = spawnSync(process.execPath, args, {
        cwd: fx.root,
        encoding: 'utf8',
        env: { ...process.env, COCOS_CREATOR_EXE: c.exe, FE_R3_NEG_MODE: c.name, FE_R3_NEG_BUILD: realBuild },
      });
      assert.equal(res.status, c.expectedExit, `${c.name}: expected exit ${c.expectedExit}, got ${res.status}`);
      assert.equal(fs.existsSync(fx.outDir), false, `${c.name}: previousOutputExists must be false`);
      assert.equal(fs.existsSync(path.join(fx.client, '.build-staging/web-mobile')), false, `${c.name}: staging dir must be cleaned`);
      assert.equal(fs.existsSync(fx.siblingFile), true, `${c.name}: sibling target must remain intact`);

      // Standalone formal isolation verifier must NOT report PASS after failed build
      const auditOut = path.join(fx.root, 'standalone-audit.json');
      const auditCheck = spawnSync(
        process.execPath,
        [realAudit, '--targets=web-mobile', `--build-root=${path.join(fx.client, 'build')}`, `--out=${auditOut}`],
        { cwd: repoRoot, encoding: 'utf8' }
      );
      assert.notEqual(auditCheck.status, 0, `${c.name}: standalone audit must fail when build failed`);
    }

    // 3. Both declaration failure modes must exit non-zero, clean staging, and publish NO incomplete declarations
    for (const c of [
      { name: 'declaration-tool-missing', exe: path.join(scratch, 'missing-CocosCreator.exe'), expectedExit: 1 },
      { name: 'declaration-cli-failure', exe: realCli, expectedExit: 9 },
    ]) {
      const fx = makeFixture(c.name, { withTypes: true, withOld: false, withSibling: false });
      const args = ['--import', pathToFileURL(preloadPath).href, path.join(fx.client, 'scripts/prepare-cc-declarations.mjs')];
      const res = spawnSync(process.execPath, args, {
        cwd: fx.root,
        encoding: 'utf8',
        env: { ...process.env, COCOS_CREATOR_EXE: c.exe, FE_R3_NEG_MODE: c.name, FE_R3_NEG_BUILD: realBuild },
      });
      assert.equal(res.status, c.expectedExit, `${c.name}: expected exit ${c.expectedExit}, got ${res.status}`);
      assert.equal(fs.existsSync(path.join(fx.client, '.build-staging/typecheck-decl')), false, `${c.name}: declaration staging must be cleaned`);
      assert.equal(fs.existsSync(path.join(fx.client, 'temp/declarations')), false, `${c.name}: no incomplete declarations may remain`);
    }
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});
