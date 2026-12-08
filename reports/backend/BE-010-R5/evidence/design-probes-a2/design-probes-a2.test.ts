import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import type { FilePort } from '@idle-fishing/contracts';
import { slots } from 'file:///E:/idle-fishing-r5a2-r4/packages/game-application/src/save-format.ts';
import { openNodeStore } from 'file:///E:/idle-fishing-r5a2-r4/tests/backend/be-009/node-store.ts';
import {
  appHarness,
  commandConfig,
  FakeAdProvider,
} from 'file:///E:/idle-fishing-r5a2-r4/tests/backend/be-008/fixtures.ts';
import {
  flush,
  makeR2Env,
  versionResolver,
} from 'file:///E:/idle-fishing-r5a2-r4/tests/backend/be-010/r2-fixtures.ts';

// Evidence type: NEW_DESIGN_PROBE (R5-A2 audit verification) on fixed R4 source.
const cfg = commandConfig(raw => { raw.persistence.autoSaveIntervalMs = 1; });
const nextCfg = commandConfig(raw => { raw.version.configVersion = 'cfg.r5a2.next'; });

function makeBarrier() {
  let arrive!: (value: unknown) => void;
  let release!: () => void;
  const reached = new Promise(resolve => { arrive = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  return { reached, gate, arrive, release };
}

function holdFinalReportWrite(base: FilePort, barrier: ReturnType<typeof makeBarrier>) {
  const holder = { active: false };
  const files: FilePort = {
    read: (name) => base.read(name),
    list: (name) => base.list(name),
    remove: (name) => base.remove(name),
    async write(name, text) {
      if (holder.active && slots.includes(name as typeof slots[number])) {
        const state = JSON.parse(JSON.parse(text).payload);
        if (!state.offline && Object.keys(state.reports).length > 0) {
          holder.active = false;
          barrier.arrive(state);
          await barrier.gate;
        }
      }
      await base.write(name, text);
    },
  };
  return { files, holder };
}

// ---------------------------------------------------------------------------
// R5-AUDIT-02: formal cold-start configuration upgrade + HIDE during the final
// report commit while an old-config SHOWING ad is still live. The missing
// foreground guard before upgradeSaveConfiguration must not migrate a live ad.
// ---------------------------------------------------------------------------
test('DP-A2-AUDIT02 old-config cold start upgrade: HIDE during final report commit', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'r5a2-audit02-'));
  const resolver = versionResolver(cfg, [nextCfg]);
  const env = await makeR2Env(cfg, { dir, versions: resolver });
  t.after(async () => { await rm(dir, { recursive: true, force: true }); });

  const begun = await env.begin({ kind: 'SPEED' });
  assert.ok(begun.ok, JSON.stringify(begun));
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  assert.equal((await env.newest())!.ads.request!.status, 'SHOWING');

  env.clock.advance(1_000);
  resolver.setCurrent(nextCfg);

  const barrier = makeBarrier();
  const held = holdFinalReportWrite(env.files, barrier);
  const reopened = await env.reopen({ files: held.files, init: false });
  held.holder.active = true;
  const initPromise = reopened.app.initialize();
  await barrier.reached;
  env.clock.advance(500);
  const hide = reopened.app.onHide();
  barrier.release();
  await hide;
  const init = await initPromise;

  const persistence = reopened.app.read.persistence();
  const newest = await reopened.newest();
  console.log('DP-A2-AUDIT02', JSON.stringify({
    initOk: init.ok,
    runState: reopened.app.read.commandMetadata().runState,
    persistence,
    version: newest?.version.configVersion,
    adStatus: newest?.ads.request?.status,
    cursorMs: newest?.cursorMs,
    wallMs: env.clock.wallNowMs(),
  }));
  assert.notEqual(persistence.status, 'FROZEN',
    'a report-window HIDE must defer the upgrade instead of freezing as MIGRATION_FAILED');
  assert.equal(newest?.version.configVersion, cfg.version.configVersion,
    'the old configuration must stay in force while the ad transaction is unfinished');
  assert.ok(newest?.offline, 'the new background interval must be owned by a new offline session');
});

// ---------------------------------------------------------------------------
// R5-AUDIT-03: custom SaveRepository same-process recoverSave. adoptLoaded()
// always resets the world anchor, discarding the elapsed mono interval on the
// custom-port path that skips restoreForeground().
// ---------------------------------------------------------------------------
test('DP-A2-AUDIT03 custom save port: recoverSave after 65s keeps a lagging world anchor', async t => {
  const ad = new FakeAdProvider();
  const { app, clock, timers, save } = appHarness(cfg, { ad });
  t.after(() => undefined);

  assert.ok((await app.initialize()).ok);
  const meta0 = app.read.commandMetadata();
  assert.ok((await app.dispatch({
    seq: meta0.nextSeq, expectedRevision: meta0.revision, command: { type: 'START_FISHING' },
  })).ok);
  clock.advance(1_000);
  save.nextCommit = 'FAILED';
  assert.equal((await app.tick()).ok, false);
  assert.equal(app.read.persistence().status, 'FROZEN');

  clock.advance(65_000);
  const recovered = await app.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'RECOVERED_VALID');

  const meta = app.read.commandMetadata();
  const created = await app.dispatch({
    seq: meta.nextSeq, expectedRevision: meta.revision,
    command: { type: 'BEGIN_AD', target: { kind: 'SPEED' } },
  });
  assert.ok(created.ok, JSON.stringify(created));
  timers.runDelay(0);
  assert.ok((await app.tick()).ok);
  clock.advance(100);
  ad.emit(created.data.adRequestId, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: clock.monotonicNowMs(),
    receivedAtWallMs: clock.wallNowMs(),
  });
  assert.ok((await app.tick()).ok);

  const request = save.committed!.state.ads.request!;
  const lagMs = clock.wallNowMs() - request.createdAt;
  console.log('DP-A2-AUDIT03', JSON.stringify({
    nowWall: clock.wallNowMs(),
    adCreatedAt: request.createdAt,
    adExpiresAt: request.expiresAt,
    lagMs,
    status: request.status,
    failureCode: request.failureCode,
  }));
  assert.equal(request.status, 'REWARDED',
    `custom-port same-process recovery must keep the world coordinate (got ${request.status}/${request.failureCode}, lag=${lagMs}ms)`);
});

// ---------------------------------------------------------------------------
// R5-AUDIT-04: orphan BACKGROUND (report-window HIDE) plus a receipt registered
// while in background. The next SHOW takes the !offline branch: mono is sampled
// before concludeAdsOnRecovery, conclude advances the cursor to the receipt
// time, then resetWorldAnchor(mono) binds the advanced cursor to the stale
// sample while separately resuming the ad clock to the current wall time.
// ---------------------------------------------------------------------------
test('DP-A2-AUDIT04 orphan background: background receipt + SHOW must not split coordinates', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'r5a2-audit04-'));
  const store = await openNodeStore(dir);
  const barrier = makeBarrier();
  const held = holdFinalReportWrite(store.files, barrier);
  const env = await makeR2Env(cfg, { dir, files: held.files });
  t.after(async () => { barrier.release(); await rm(dir, { recursive: true, force: true }); });

  const begun = await env.begin({ kind: 'SPEED' });
  assert.ok(begun.ok, JSON.stringify(begun));
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);

  env.clock.advance(1_000);
  assert.ok((await env.app.onHide()).ok);
  assert.ok((await env.newest())!.offline, 'a legal offline session is created by the first HIDE');

  env.clock.advance(1_000);
  held.holder.active = true;
  const showing = env.app.onShow();
  await barrier.reached;
  env.clock.advance(500);
  const hide2 = env.app.onHide();
  barrier.release();
  await showing;
  await hide2;
  assert.equal(env.app.read.commandMetadata().runState, 'BACKGROUND');

  env.clock.advance(500);
  const receiptWall = env.clock.wallNowMs();
  env.ad.emit(begun.data.adRequestId, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: env.clock.monotonicNowMs(),
    receivedAtWallMs: receiptWall,
  });
  await flush(4);

  env.clock.advance(65_000);
  assert.ok((await env.app.onShow()).ok);
  assert.equal(env.app.read.commandMetadata().runState, 'RUNNING');

  const meta = env.app.read.commandMetadata();
  const created = await env.app.dispatch({
    seq: meta.nextSeq, expectedRevision: meta.revision,
    command: { type: 'BEGIN_AD', target: { kind: 'SPEED' } },
  });
  assert.ok(created.ok, JSON.stringify(created));
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  const request = (await env.newest())!.ads.request!;
  env.clock.advance(100);
  const nowWall = env.clock.wallNowMs();
  env.ad.emit(created.data.adRequestId, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: env.clock.monotonicNowMs(),
    receivedAtWallMs: nowWall,
  });
  assert.ok((await env.app.tick()).ok);
  const finalDisk = (await env.newest())!;
  console.log('DP-A2-AUDIT04', JSON.stringify({
    nowWall,
    adCreatedAt: request.createdAt,
    adExpiresAt: request.expiresAt,
    lagMs: nowWall - request.createdAt,
    receiptWall,
    status: finalDisk.ads.request!.status,
    failureCode: finalDisk.ads.request!.failureCode,
    cursorMs: finalDisk.cursorMs,
    completedAt: finalDisk.ads.request!.completedAt,
  }));
  assert.equal(finalDisk.ads.request!.status, 'REWARDED',
    `orphan background + background receipt must not split world/ad time (got ${finalDisk.ads.request!.status}/${finalDisk.ads.request!.failureCode})`);
});
