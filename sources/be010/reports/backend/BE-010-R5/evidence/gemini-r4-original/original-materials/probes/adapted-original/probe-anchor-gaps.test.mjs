import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPersistentGameApplication } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/index.ts';
import { createProductionFishingEngine } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-core/src/engine/index.ts';
import { slots } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/save-format.ts';
import { openNodeStore } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-009/node-store.ts';
import { baseRaw } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-007/fixtures.ts';
import { release } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-003/fixtures.ts';
import { FakeAdProvider, FakeClock, FakeTimers, commandConfig } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-008/fixtures.ts';
import { FakeLifecycle, R2_DOMAIN, R2_USAGE, flush, makeR2Env, versionResolver } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-010/r2-fixtures.ts';

test('P2 failed HIDE on CLOCK_ERROR followed by SHOW leaves adAnchors closed and rejects valid receipt', async t => {
  const cfg = commandConfig();
  const lifecycle = new FakeLifecycle();
  const env = await makeR2Env(cfg, { lifecycle });
  t.after(() => env.dispose());

  const created = await env.begin({ kind: 'SPEED' });
  assert.ok(created.ok);
  const id = created.data.adRequestId;
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'SHOWING');

  // Wall jumps backward beyond tolerance right when HIDE notification fires.
  const savedWall = env.clock.wall;
  env.clock.wall = savedWall - cfg.persistence.clockToleranceMs - 500;
  lifecycle.emit('HIDE');
  await flush(4);
  // HIDE task failed CLOCK_ERROR; persistence stays READY, offline is still undefined.
  assert.equal(env.app.read.persistence().status, 'READY');
  assert.equal((await env.newest()).offline, undefined);

  // Clock recovers; SHOW fires and tick runs.
  env.clock.wall = savedWall + 5_000;
  env.clock.mono += 5_000;
  lifecycle.emit('SHOW');
  assert.ok((await env.app.tick()).ok);

  // Valid foreground ad completion arrives.
  env.clock.advance(1_000);
  env.ad.emit(id, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: env.clock.monotonicNowMs(),
    receivedAtWallMs: env.clock.wallNowMs(),
  });
  assert.ok((await env.app.tick()).ok);
  const status = env.app.read.adStatus();
  console.log('P2', JSON.stringify(status));
  assert.equal(status?.status, 'REWARDED');
});

test('P3 recovery upgradeSaveConfiguration window: adAnchors closed and adOfflineStart cleared before resetAnchors', { timeout: 10000 }, async t => {
  const oldCfg = commandConfig();
  const newCfg = commandConfig(raw => { raw.version.configVersion = 'cfg.r3.probe'; });
  const dir = await mkdtemp(join(tmpdir(), 'gemini-be010-p3-'));
  const store = await openNodeStore(dir);
  let holdMigratedWrite = false;
  let arrive;
  let releaseGate;
  const reached = new Promise(resolve => { arrive = resolve; });
  const gate = new Promise(resolve => { releaseGate = resolve; });
  const files = {
    read: name => store.files.read(name),
    list: name => store.files.list(name),
    remove: name => store.files.remove(name),
    async write(name, text) {
      if (holdMigratedWrite && slots.includes(name)) {
        const state = JSON.parse(JSON.parse(text).payload);
        if (state.version?.configVersion === newCfg.version.configVersion) {
          holdMigratedWrite = false;
          arrive(state);
          await gate;
        }
      }
      await store.files.write(name, text);
    },
  };
  const clock = new FakeClock(oldCfg.world.anchorRealMs);
  const ad = new FakeAdProvider();
  const timers = new FakeTimers();
  const lifecycle = new FakeLifecycle();
  const versions = versionResolver(oldCfg, [oldCfg, newCfg]);
  const app = createPersistentGameApplication({
    versions, engine: createProductionFishingEngine(), storage: { files, lock: store.lock },
    storageDomain: R2_DOMAIN, identity: { newId: randomUUID, seed32: () => 89 },
    clock, ad, timers, lifecycle, usage: R2_USAGE,
  });
  t.after(async () => { releaseGate?.(); await rm(dir, { recursive: true, force: true }); });

  assert.ok((await app.initialize()).ok);
  const meta = app.read.commandMetadata();
  const created = await app.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'BEGIN_AD', target: { kind: 'SPEED' } } });
  assert.ok(created.ok);
  const id = created.data.adRequestId;
  timers.runDelay(0);
  assert.ok((await app.tick()).ok);

  clock.advance(1_000);
  lifecycle.emit('HIDE');
  await app.tick();

  // New config activates while in background; SHOW concludes recovery then migrates.
  versions.setCurrent(newCfg);
  clock.advance(5_000);
  holdMigratedWrite = true;
  lifecycle.emit('SHOW');
  const tickPromise = app.tick();
  await Promise.race([
    reached,
    tickPromise.then(r => { throw new Error(`tick resolved before migration write: ${JSON.stringify(r)} persistence=${JSON.stringify(app.read.persistence())}`); }),
  ]);

  // Ad finishes legitimately while upgradeSaveConfiguration is committing.
  clock.advance(1_000);
  ad.emit(id, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: clock.monotonicNowMs(),
    receivedAtWallMs: clock.wallNowMs(),
  });
  releaseGate();
  assert.ok((await tickPromise).ok);
  await flush(4);
  assert.ok((await app.tick()).ok);
  const status = app.read.adStatus();
  console.log('P3', JSON.stringify(status));
  assert.equal(status?.status, 'REWARDED');
});
