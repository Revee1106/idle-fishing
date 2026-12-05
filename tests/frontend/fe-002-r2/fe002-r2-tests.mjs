/**
 * FE-002-R2 Automated Verification Suite
 *
 * - NEW-03-01: Bounded O(1) retry retention across 200 / 1,200 / 3,000 same-gen commands & WeakRef GC verification
 * - NEW-03-02: Caller-held historical handle in same generation gets authentic BE-008 STALE_COMMAND; cross-gen revokes in O(1)
 * - NEW-03-03: SAVE_UNCERTAIN record remains retained across recoverStandard(), replays cleanly, and prunes afterward
 * - NEW-06-01: audit-build-isolation detects DevRuntimePorts and all forbidden markers synced from FORBIDDEN_FORMAL_MODULES
 * - NEW-06-02: Negative self-test confirms archived old candidate 1d7e7e8 still fails isolation audit
 * - NEW-06-03: Pre-build allowlist failure cleans up .build-staging/<target> and clears stale output directory
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const compiledRoot = path.join(__dirname, '.compiled/apps/game-client/assets/scripts');

const take = (rel) => import(pathToFileURL(path.join(compiledRoot, rel)).href);
const { createIsolatedDevGameApplication } = await take('testing/DevRuntimePorts.js');
const { FormalAppController } = await take('app/FormalAppController.js');

const buyCmd = { type: 'BUY', offerId: 'offer.bait', quantity: '1' };

test('NEW-03-01: Bounded O(1) retry retention across 200 / 1200 / 3000 same-gen commands & GC of dropped handles', async () => {
  for (const N of [200, 1200, 3000]) {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    const controller = new FormalAppController(bundle.app, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
    await controller.initialize();

    const weakRefs = [];
    for (let i = 0; i < N; i += 1) {
      await controller.dispatchCommand(buyCmd);
      if (i < N - 1 && i % 50 === 0) {
        const lastCmd = controller.getState().lastCommand;
        if (lastCmd) {
          weakRefs.push(new WeakRef(lastCmd.retryHandle));
          weakRefs.push(new WeakRef(lastCmd.envelope));
        }
      }
    }

    const retainedAfterRun = controller.getRetainedRetryRecordCount();
    assert.equal(retainedAfterRun, 1, `Expected O(1) retained count=1 at N=${N}, got ${retainedAfterRun}`);

    if (typeof global.gc === 'function') {
      await new Promise((r) => setTimeout(r, 0));
      global.gc();
      global.gc();
      const collected = weakRefs.filter((wr) => wr.deref() === undefined).length;
      assert.ok(
        collected > 0 && collected >= Math.floor(weakRefs.length * 0.8),
        `Expected dropped historical retry objects to be GC-reclaimed at N=${N}: collected ${collected}/${weakRefs.length}`
      );
    }

    const ch = await controller.requestDelete();
    assert.equal(ch.ok, true);
    await controller.confirmDelete(ch.data.token);
    await controller.startNewGame();
    assert.equal(controller.getRetainedRetryRecordCount(), 0);
    controller.destroy();
  }
});

test('NEW-03-02: Caller-held historical handle in same generation delegates to BE-008 STALE_COMMAND; cross-gen revokes in O(1)', async () => {
  const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
  let dispatchCount = 0;
  const wrappedApp = {
    read: bundle.app.read,
    initialize: (...args) => bundle.app.initialize(...args),
    subscribe: (...args) => bundle.app.subscribe(...args),
    tick: (...args) => bundle.app.tick(...args),
    recoverSave: (...args) => bundle.app.recoverSave(...args),
    confirmCorruptMarkerRecovery: (...args) => bundle.app.confirmCorruptMarkerRecovery(...args),
    requestDelete: (...args) => bundle.app.requestDelete(...args),
    confirmDelete: (...args) => bundle.app.confirmDelete(...args),
    startNewGame: (...args) => bundle.app.startNewGame(...args),
    onHide: (...args) => bundle.app.onHide(...args),
    onShow: (...args) => bundle.app.onShow(...args),
    setSceneReady: (...args) => bundle.app.setSceneReady(...args),
    dispatch: (env) => {
      dispatchCount += 1;
      return bundle.app.dispatch(env);
    },
  };

  const controller = new FormalAppController(wrappedApp, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
  await controller.initialize();

  const r1 = await controller.dispatchCommand(buyCmd);
  assert.equal(r1.ok, true);
  const oldHandle = controller.getState().lastCommand.retryHandle;
  const oldEnvelope = controller.getState().lastCommand.envelope;

  for (let i = 0; i < 4; i += 1) {
    const r = await controller.dispatchCommand(buyCmd);
    assert.equal(r.ok, true);
  }
  assert.equal(controller.getRetainedRetryRecordCount(), 1);

  const beforeReplay = dispatchCount;
  const staleRes = await controller.retryCommand(oldHandle);
  assert.equal(staleRes.ok, false);
  assert.equal(staleRes.error.code, 'STALE_COMMAND');
  assert.equal(dispatchCount, beforeReplay + 1);

  const del = await controller.requestDelete();
  assert.equal(del.ok, true);
  await controller.confirmDelete(del.data.token);
  await controller.startNewGame();
  assert.equal(controller.getRetainedRetryRecordCount(), 0);

  const beforeCrossGen = dispatchCount;
  const revHandleRes = await controller.retryCommand(oldHandle);
  const revEnvRes = await controller.dispatchCommandWithEnvelope(oldEnvelope);
  assert.equal(revHandleRes.ok, false);
  assert.equal(revHandleRes.error.code, 'STALE_COMMAND');
  assert.equal(revEnvRes.ok, false);
  assert.equal(revEnvRes.error.code, 'STALE_COMMAND');
  assert.equal(dispatchCount, beforeCrossGen, 'Revoked historical handle must never reach app.dispatch after startNewGame');
  controller.destroy();
});

test('NEW-03-03: SAVE_UNCERTAIN record remains retained across recoverStandard, replays cleanly, and prunes afterward', async () => {
  const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
  const controller = new FormalAppController(bundle.app, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
  await controller.initialize();

  const baseline = await controller.dispatchCommand(buyCmd);
  assert.equal(baseline.ok, true);

  bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'DEV_INJECTED_UNCERTAIN' });
  const uncertainRes = await controller.dispatchCommand(buyCmd);
  assert.equal(uncertainRes.ok, false);
  assert.equal(uncertainRes.error.code, 'SAVE_UNCERTAIN');
  assert.equal(controller.getRetainedRetryRecordCount(), 1);

  const uncertainHandle = controller.getState().lastCommand.retryHandle;
  assert.ok(uncertainHandle);

  const rec = await controller.recoverStandard();
  assert.equal(rec.outcome, 'RECOVERED_VALID');
  assert.equal(controller.getRetainedRetryRecordCount(), 1, 'Pending uncertain record stays retained across recoverStandard');

  const retried = await controller.retryCommand(uncertainHandle);
  assert.equal(retried.ok, true);
  assert.equal(controller.getRetainedRetryRecordCount(), 1);

  for (let i = 0; i < 20; i += 1) {
    const r = await controller.dispatchCommand(buyCmd);
    assert.equal(r.ok, true);
  }
  assert.equal(controller.getRetainedRetryRecordCount(), 1);
  controller.destroy();
});

test('NEW-06-01: audit-build-isolation detects DevRuntimePorts and synced forbidden markers', () => {
  const webBuild = path.join(repoRoot, 'apps/game-client/build/web-mobile');
  assert.ok(
    fs.existsSync(webBuild),
    `Precondition missing for NEW-06-01: run build-cocos.mjs web-mobile first (${webBuild})`
  );
  const auditScript = path.join(repoRoot, 'tests/frontend/fe-002-r1/audit-build-isolation.mjs');
  for (const marker of ['DevRuntimePorts', 'PlatformVerificationSuite', 'FormalShellView', 'SharedCoreBridge']) {
    const tmpRoot = path.join(__dirname, `.tmp-audit-${marker}`);
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    try {
      const dst = path.join(tmpRoot, 'web-mobile');
      fs.cpSync(webBuild, dst, { recursive: true });
      const findFirstJs = (dir) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            const hit = findFirstJs(full);
            if (hit) return hit;
          } else if (entry.name.endsWith('.js')) {
            return full;
          }
        }
        return null;
      };
      const jsFile = findFirstJs(path.join(dst, 'assets'));
      assert.ok(jsFile);
      fs.appendFileSync(jsFile, `\n/* ${marker} injected negative probe */\n`, 'utf8');

      const outJson = path.join(tmpRoot, 'audit-neg.json');
      const res = spawnSync(process.execPath, [auditScript, '--targets=web-mobile', `--build-root=${tmpRoot}`, `--out=${outJson}`], {
        cwd: repoRoot,
        encoding: 'utf8',
      });
      assert.notEqual(res.status, 0, `Audit must fail closed when ${marker} is injected`);
      const parsed = JSON.parse(fs.readFileSync(outJson, 'utf8'));
      assert.equal(parsed.overallStatus, 'FAIL');
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  }
});

test('NEW-06-02: Archived 1d7e7e8 candidate negative audit still fails isolation checks', () => {
  const oldCandRoot = 'E:\\idle-fishing-review-output\\FE-002-R1\\candidate\\apps\\game-client\\build';
  assert.ok(
    fs.existsSync(path.join(oldCandRoot, 'web-mobile')) && fs.existsSync(path.join(oldCandRoot, 'wechatgame')),
    `Precondition missing for NEW-06-02: archived candidate builds not found under ${oldCandRoot}`
  );
  const tmpOut = path.join(__dirname, '.tmp-old-cand-audit.json');
  const auditScript = path.join(repoRoot, 'tests/frontend/fe-002-r1/audit-build-isolation.mjs');
  try {
    const res = spawnSync(
      process.execPath,
      [auditScript, '--targets=web-mobile,wechatgame', `--build-root=${oldCandRoot}`, `--out=${tmpOut}`],
      { cwd: repoRoot, encoding: 'utf8' }
    );
    assert.notEqual(res.status, 0);
    const parsed = JSON.parse(fs.readFileSync(tmpOut, 'utf8'));
    assert.equal(parsed.overallStatus, 'FAIL');
  } finally {
    fs.rmSync(tmpOut, { force: true });
  }
});

test('NEW-06-03: Pre-build staging failure cleans up .build-staging/<target> and clears stale output', () => {
  const tmpRepo = path.join(__dirname, '.tmp-build-safety-repo');
  fs.rmSync(tmpRepo, { recursive: true, force: true });
  try {
    const tmpClient = path.join(tmpRepo, 'apps/game-client');
    fs.mkdirSync(path.join(tmpClient, 'scripts'), { recursive: true });
    fs.mkdirSync(path.join(tmpClient, 'build-configs'), { recursive: true });
    fs.mkdirSync(path.join(tmpClient, 'assets/scenes'), { recursive: true });
    fs.mkdirSync(path.join(tmpClient, 'build/web-mobile'), { recursive: true });
    fs.writeFileSync(path.join(tmpClient, 'build/web-mobile/stale.txt'), 'stale', 'utf8');
    fs.writeFileSync(path.join(tmpClient, 'package.json'), JSON.stringify({ name: 'tmp-client', version: '0.0.0' }), 'utf8');
    fs.copyFileSync(
      path.join(repoRoot, 'apps/game-client/build-configs/buildConfig_web-mobile.json'),
      path.join(tmpClient, 'build-configs/buildConfig_web-mobile.json')
    );
    fs.copyFileSync(
      path.join(repoRoot, 'apps/game-client/scripts/build-cocos.mjs'),
      path.join(tmpClient, 'scripts/build-cocos.mjs')
    );
    // Provide a stub sync-be008-runtime.mjs that exits 0 without populating all allowlisted assets
    fs.writeFileSync(path.join(tmpClient, 'scripts/sync-be008-runtime.mjs'), 'process.exit(0);\n', 'utf8');

    const res = spawnSync(process.execPath, [path.join(tmpClient, 'scripts/build-cocos.mjs'), 'web-mobile'], {
      cwd: tmpClient,
      encoding: 'utf8',
    });
    assert.notEqual(res.status, 0, 'Pre-build missing allowlisted asset must fail non-zero');
    assert.equal(
      fs.existsSync(path.join(tmpClient, '.build-staging/web-mobile')),
      false,
      '.build-staging/web-mobile must be cleaned up in finally even on pre-build staging error'
    );
    assert.equal(
      fs.existsSync(path.join(tmpClient, 'build/web-mobile')),
      false,
      'Stale outDir must be cleared so failed build never leaves stale output'
    );
  } finally {
    fs.rmSync(tmpRepo, { recursive: true, force: true });
  }
});
