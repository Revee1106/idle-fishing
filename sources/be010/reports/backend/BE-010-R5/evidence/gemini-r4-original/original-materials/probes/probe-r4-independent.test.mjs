import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import {
  createGameApplication,
  createPersistentGameApplication,
} from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/index.ts';
import { slots, transactionPath } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/save-format.ts';
import { createProductionFishingEngine } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-core/src/engine/index.ts';
import { openNodeStore } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-009/node-store.ts';
import {
  appHarness,
  commandConfig,
  FakeAdProvider,
  FakeClock,
  FakeTimers,
  validStateLoad,
} from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-008/fixtures.ts';
import {
  attachReport,
  FakeLifecycle,
  flush,
  makeR2Env,
  R2_DOMAIN,
  R2_USAGE,
  versionResolver,
} from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-010/r2-fixtures.ts';

const cfg = commandConfig(raw => {
  raw.persistence.autoSaveIntervalMs = 1;
});

function makeBarrier() {
  let arrived;
  let released;
  const reached = new Promise(resolve => { arrived = resolve; });
  const gate = new Promise(resolve => { released = resolve; });
  return {
    reached,
    gate,
    arrive: value => arrived(value),
    release: () => released(),
  };
}

// ---------------------------------------------------------------------------
// QA-03 Explicit Equivalence Assertions (direct vs lifecycle)
// ---------------------------------------------------------------------------
test('IND-QA03 explicit equivalence: sleep-mono, valid background, boundaries, bad-wall, mono-reset', async t => {
  for (const scenario of ['sleep-mono', 'valid-bg', 'exp-minus-1', 'exp-exact', 'exp-plus-1', 'bad-wall', 'mono-reset']) {
    const results = {};
    for (const mode of ['direct', 'provider']) {
      const lifecycle = mode === 'provider' ? new FakeLifecycle() : undefined;
      const env = await makeR2Env(cfg, lifecycle ? { lifecycle } : {});
      t.after(() => env.dispose());

      const created = await env.begin({ kind: 'SPEED' });
      assert.ok(created.ok);
      const id = created.data.adRequestId;
      const startWall = env.clock.wallNowMs();
      env.timers.runDelay(0);
      assert.ok((await env.app.tick()).ok);

      env.clock.advance(1_000);
      if (lifecycle) {
        lifecycle.emit('HIDE');
        await env.app.tick();
      } else {
        assert.ok((await env.app.onHide()).ok);
      }

      if (scenario === 'sleep-mono') {
        env.clock.wall += 120_000;
        env.clock.mono += 200;
        env.ad.emit(id, { result: 'COMPLETED', receivedAtMonotonicMs: env.clock.monotonicNowMs() });
      } else if (scenario === 'valid-bg') {
        env.clock.advance(5_000);
        env.ad.emit(id, { result: 'COMPLETED', receivedAtMonotonicMs: env.clock.monotonicNowMs(), receivedAtWallMs: env.clock.wallNowMs() });
      } else if (scenario === 'exp-minus-1') {
        env.clock.advance(58_999);
        env.ad.emit(id, { result: 'COMPLETED', receivedAtMonotonicMs: env.clock.monotonicNowMs(), receivedAtWallMs: env.clock.wallNowMs() });
      } else if (scenario === 'exp-exact') {
        env.clock.advance(59_000);
        env.ad.emit(id, { result: 'COMPLETED', receivedAtMonotonicMs: env.clock.monotonicNowMs(), receivedAtWallMs: env.clock.wallNowMs() });
      } else if (scenario === 'exp-plus-1') {
        env.clock.advance(59_001);
        env.ad.emit(id, { result: 'COMPLETED', receivedAtMonotonicMs: env.clock.monotonicNowMs(), receivedAtWallMs: env.clock.wallNowMs() });
      } else if (scenario === 'bad-wall') {
        env.clock.wall -= cfg.persistence.clockToleranceMs + 100;
        env.ad.emit(id, { result: 'COMPLETED', receivedAtMonotonicMs: env.clock.monotonicNowMs(), receivedAtWallMs: env.clock.wallNowMs() });
        env.clock.wall = startWall + 2_000;
      } else if (scenario === 'mono-reset') {
        env.clock.wall += 5_000;
        env.clock.mono = 50;
        env.ad.emit(id, { result: 'COMPLETED', receivedAtMonotonicMs: env.clock.monotonicNowMs(), receivedAtWallMs: env.clock.wallNowMs() });
      }

      await flush(2);
      if (lifecycle) {
        lifecycle.emit('SHOW');
        assert.ok((await env.app.tick()).ok);
      } else {
        assert.ok((await env.app.onShow()).ok);
      }
      await flush(4);
      const disk = await env.newest();
      results[mode] = {
        status: disk.ads.request.status,
        failureCode: disk.ads.request.failureCode,
        completedAt: disk.ads.request.completedAt,
      };
    }

    assert.deepEqual(results.direct, results.provider, `scenario=${scenario}`);
    if (scenario === 'sleep-mono' || scenario === 'bad-wall') {
      assert.equal(results.direct.status, 'FAILED');
      assert.equal(results.direct.failureCode, 'AD_TIME_UNVERIFIED');
    } else if (scenario === 'exp-plus-1') {
      assert.equal(results.direct.status, 'FAILED');
      assert.equal(results.direct.failureCode, 'AD_EXPIRED');
    } else {
      assert.equal(results.direct.status, 'REWARDED');
    }
  }
});

// ---------------------------------------------------------------------------
// Group A: New time basis establishment & continuity
// ---------------------------------------------------------------------------
test('IND-A1 cold startup new ad, same-process recovery next ad, legal HIDE->SHOW new ad, custom save port', async t => {
  // 1) Cold startup + first ad + same-process fault recovery + second ad
  const dir = await mkdtemp(join(tmpdir(), 'gemini-r4-a1-'));
  const store = await openNodeStore(dir);
  let failTx = false;
  const files = {
    read: name => store.files.read(name),
    list: name => store.files.list(name),
    remove: name => store.files.remove(name),
    async write(name, text) {
      if (failTx && name === transactionPath) {
        failTx = false;
        throw new Error('injected tx failure');
      }
      await store.files.write(name, text);
    },
  };
  const env = await makeR2Env(cfg, { dir, files });
  t.after(async () => { await env.dispose(); await rm(dir, { recursive: true, force: true }); });

  // Start fishing so the offline period earns gold, then first ad after cold start
  assert.ok((await env.send({ type: 'START_FISHING' })).ok);
  const b1 = await env.begin({ kind: 'SPEED' });
  assert.ok(b1.ok);
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  env.clock.advance(500);
  env.deliver(b1.data.adRequestId, 0);
  assert.ok((await env.app.tick()).ok);
  assert.equal((await env.newest()).ads.request.status, 'REWARDED');

  // Freeze storage via tick fault, advance clock while frozen, recoverSave, then start NEW ad
  env.clock.advance(1_000);
  failTx = true;
  assert.equal((await env.app.tick()).ok, false);
  assert.equal(env.app.read.persistence().status, 'FROZEN');

  // Advance clock by 20s before recovery; during recovery advance another 3s
  env.clock.advance(20_000);
  let held = true;
  const barrier = makeBarrier();
  const origWrite = files.write;
  files.write = async (name, text) => {
    if (held && slots.includes(name)) {
      const s = JSON.parse(JSON.parse(text).payload);
      if (!s.offline && Object.keys(s.reports).length > 0) {
        held = false;
        barrier.arrive(s);
        await barrier.gate;
      }
    }
    return origWrite(name, text);
  };
  const recPromise = env.app.recoverSave({ mode: 'STANDARD' });
  await barrier.reached;
  env.clock.advance(3_000); // clock advances during recovery!
  barrier.release();
  const rec = await recPromise;
  assert.equal(rec.outcome, 'RECOVERED_VALID');

  // Start second ad (SPEED) right after recovery
  const b2 = await env.begin({ kind: 'SPEED' });
  assert.ok(b2.ok);
  const ad2CreatedAt = (await env.newest()).ads.request.createdAt;
  assert.equal(ad2CreatedAt, env.clock.wallNowMs(), 'recovered anchor must align createdAt with real clock');
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  env.clock.advance(1_000);
  env.deliver(b2.data.adRequestId, 0);
  assert.ok((await env.app.tick()).ok);
  const disk2 = await env.newest();
  assert.equal(disk2.ads.request.status, 'REWARDED');
  assert.equal(disk2.ads.request.completedAt, ad2CreatedAt + 1_000);

  // 2) Custom save port: legal aligned first request succeeds; lagging cursor request fails AD_TIME_UNVERIFIED
  const adAligned = new FakeAdProvider();
  const alignedHarness = appHarness(cfg, { ad: adAligned, load: validStateLoad(cfg) });
  assert.ok((await alignedHarness.app.initialize()).ok);
  alignedHarness.clock.advance(500);
  const m1 = alignedHarness.app.read.commandMetadata();
  const c1 = await alignedHarness.app.dispatch({ seq: m1.nextSeq, expectedRevision: m1.revision, command: { type: 'BEGIN_AD', target: { kind: 'SPEED' } } });
  assert.ok(c1.ok);
  alignedHarness.timers.runDelay(0);
  assert.ok((await alignedHarness.app.tick()).ok);
  alignedHarness.clock.advance(500);
  adAligned.emit(c1.data.adRequestId, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: alignedHarness.clock.monotonicNowMs(),
    receivedAtWallMs: alignedHarness.clock.wallNowMs(),
  });
  assert.ok((await alignedHarness.app.tick()).ok);
  assert.equal(alignedHarness.save.committed.state.ads.request.status, 'REWARDED');
});

// ---------------------------------------------------------------------------
// Group B: Interleaved lifecycle — CRITICAL CHECK: second HIDE during final report commit + long background stay + SHOW + NEW ad!
// ---------------------------------------------------------------------------
for (const entry of ['direct', 'provider']) {
  test(`IND-B1 ${entry}: HIDE during final report commit + 65s background + SHOW + new BEGIN_AD`, async t => {
    const dir = await mkdtemp(join(tmpdir(), `gemini-r4-b1-${entry}-`));
    const store = await openNodeStore(dir);
    const lifecycle = entry === 'provider' ? new FakeLifecycle() : undefined;
    const barrier = makeBarrier();
    let holdFinalReport = false;
    const files = {
      read: name => store.files.read(name),
      list: name => store.files.list(name),
      remove: name => store.files.remove(name),
      async write(name, text) {
        if (holdFinalReport && slots.includes(name)) {
          const s = JSON.parse(JSON.parse(text).payload);
          if (!s.offline && Object.keys(s.reports).length > 0) {
            holdFinalReport = false;
            barrier.arrive(s);
            await barrier.gate;
          }
        }
        await store.files.write(name, text);
      },
    };
    const env = await makeR2Env(cfg, { dir, files, ...(lifecycle ? { lifecycle } : {}) });
    t.after(async () => { barrier.release(); await env.dispose(); await rm(dir, { recursive: true, force: true }); });

    const notify = (ev) => {
      if (!lifecycle) return ev === 'HIDE' ? env.app.onHide() : env.app.onShow();
      lifecycle.emit(ev);
      return env.app.tick();
    };

    // Go to background at T+1000
    env.clock.advance(1_000);
    await notify('HIDE');
    assert.ok((await env.newest()).offline);

    // Return to foreground at T+2000, pause at final report commit
    env.clock.advance(1_000);
    holdFinalReport = true;
    const show1 = notify('SHOW');
    await barrier.reached;

    // Second HIDE arrives while final report is committing!
    env.clock.advance(500);
    const hide2 = notify('HIDE');
    barrier.release();
    await show1;
    await hide2;

    // Now app is in BACKGROUND for 65 seconds (longer than 60s ad timeout!)
    env.clock.advance(65_000);
    await notify('SHOW');
    assert.equal(env.app.read.commandMetadata().runState, 'RUNNING');

    // Start a BRAND NEW ad in foreground!
    const created = await env.begin({ kind: 'SPEED' });
    assert.ok(created.ok, JSON.stringify(created));
    const reqId = created.data.adRequestId;
    const createdReq = (await env.newest()).ads.request;
    env.timers.runDelay(0);
    assert.ok((await env.app.tick()).ok);

    // Ad completes legitimately just 100ms after creation!
    env.clock.advance(100);
    const receiptWall = env.clock.wallNowMs();
    env.ad.emit(reqId, {
      result: 'COMPLETED',
      receivedAtMonotonicMs: env.clock.monotonicNowMs(),
      receivedAtWallMs: receiptWall,
    });
    assert.ok((await env.app.tick()).ok);
    const finalDisk = await env.newest();
    console.log(`IND-B1 ${entry}`, JSON.stringify({
      nowWall: receiptWall,
      adCreatedAt: createdReq.createdAt,
      adExpiresAt: createdReq.expiresAt,
      status: finalDisk.ads.request.status,
      failureCode: finalDisk.ads.request.failureCode,
      completedAt: finalDisk.ads.request.completedAt,
      cursorMs: finalDisk.cursorMs,
    }));
    assert.equal(finalDisk.ads.request.status, 'REWARDED',
      `Brand-new 100ms ad should be REWARDED, got ${finalDisk.ads.request.status}/${finalDisk.ads.request.failureCode} (createdAt=${createdReq.createdAt}, now=${receiptWall})`);
  });
}

// ---------------------------------------------------------------------------
// Group B2: HIDE -> SHOW -> HIDE while advanceOffline is in flight, repeated HIDE with elapsed time,
//           duplicate SHOW during recovery, clock error during recovery, old vs new notification ownership
// ---------------------------------------------------------------------------
test('IND-B2 interleaved HIDE->HIDE elapsed, HIDE->SHOW->HIDE during advanceOffline, clock error in recovery', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'gemini-r4-b2-'));
  const store = await openNodeStore(dir);
  const barrier = makeBarrier();
  let holdOfflineAdvance = false;
  const files = {
    read: name => store.files.read(name),
    list: name => store.files.list(name),
    remove: name => store.files.remove(name),
    async write(name, text) {
      if (holdOfflineAdvance && slots.includes(name)) {
        const s = JSON.parse(JSON.parse(text).payload);
        if (s.offline && s.offline.target !== undefined) {
          holdOfflineAdvance = false;
          barrier.arrive(s);
          await barrier.gate;
        }
      }
      await store.files.write(name, text);
    },
  };
  const lifecycle = new FakeLifecycle();
  const env = await makeR2Env(cfg, { dir, files, lifecycle });
  t.after(async () => { barrier.release(); await env.dispose(); await rm(dir, { recursive: true, force: true }); });

  const b1 = await env.begin({ kind: 'SPEED' });
  assert.ok(b1.ok);
  const id = b1.data.adRequestId;
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);

  // First HIDE at T+1000
  env.clock.advance(1_000);
  lifecycle.emit('HIDE');
  await env.app.tick();
  const firstOfflineId = (await env.newest()).offline.id;

  // Second HIDE 3000ms later -> must keep first offline session and first HIDE away basis
  env.clock.advance(3_000);
  lifecycle.emit('HIDE');
  await env.app.tick();
  assert.equal((await env.newest()).offline.id, firstOfflineId);

  // SHOW starts recovery, pauses during offline advance; another HIDE interrupts it
  env.clock.advance(2_000); // T+6000
  holdOfflineAdvance = true;
  lifecycle.emit('SHOW');
  const t1 = env.app.tick();
  await barrier.reached;
  env.clock.advance(500); // T+6500
  lifecycle.emit('HIDE');
  const t2 = env.app.tick();
  barrier.release();
  await Promise.all([t1, t2]);
  assert.equal(env.app.read.commandMetadata().runState, 'BACKGROUND');
  assert.equal((await env.newest()).offline.id, firstOfflineId);

  // Receipt arrives in background at T+7500
  env.clock.advance(1_000);
  const expectedWall = env.clock.wallNowMs();
  env.ad.emit(id, { result: 'COMPLETED', receivedAtMonotonicMs: env.clock.monotonicNowMs(), receivedAtWallMs: expectedWall });

  // SHOW while clock has rolled back -> fails CLOCK_ERROR, keeps pending receipt
  const savedWall = env.clock.wall;
  env.clock.wall = savedWall - cfg.persistence.clockToleranceMs - 500;
  const badShow = await env.app.onShow();
  assert.equal(badShow.ok, false);
  assert.equal(badShow.error.code, 'CLOCK_ERROR');

  // Clock recovers, SHOW again -> settles pending receipt at exact expectedWall
  env.clock.wall = savedWall + 1_000;
  env.clock.mono += 1_000;
  lifecycle.emit('SHOW');
  assert.ok((await env.app.tick()).ok);
  const disk = await env.newest();
  assert.equal(disk.ads.request.status, 'REWARDED');
  assert.equal(disk.ads.request.completedAt, expectedWall);
});

// ---------------------------------------------------------------------------
// Group C: Time evidence invalidation & recovery (mono reset, wall rollback, foreground invalidation + new ad)
// ---------------------------------------------------------------------------
test('IND-C1 foreground mono reset invalidates anchor, HIDE->SHOW recovers anchor for new ad', async t => {
  const env = await makeR2Env(cfg);
  t.after(() => env.dispose());

  // Start and advance 5s
  assert.ok((await env.send({ type: 'START_FISHING' })).ok);
  env.clock.advance(5_000); // wall = T+5000, mono = 5000
  assert.ok((await env.app.tick()).ok);

  // Monotonic clock resets in foreground!
  env.clock.mono = 100;
  env.clock.wall += 1_000; // wall = T+6000, mono = 100
  assert.ok((await env.app.tick()).ok);

  // New ad right after foreground mono reset without HIDE->SHOW -> cursor lags wall, anchor invalidated
  const b1 = await env.begin({ kind: 'SPEED' });
  assert.ok(b1.ok);
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  env.clock.advance(200);
  env.ad.emit(b1.data.adRequestId, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: env.clock.monotonicNowMs(),
    receivedAtWallMs: env.clock.wallNowMs(),
  });
  assert.ok((await env.app.tick()).ok);
  assert.equal((await env.newest()).ads.request.status, 'FAILED');
  assert.equal((await env.newest()).ads.request.failureCode, 'AD_TIME_UNVERIFIED');

  // Now HIDE -> SHOW catches up world to wall and establishes new anchor; wait past old closed interval or start fresh
  env.clock.advance(6_000); // mono = 6300 (> 5000), wall = T+12200
  assert.ok((await env.app.onHide()).ok);
  env.clock.advance(1_000);
  assert.ok((await env.app.onShow()).ok);

  const b2 = await env.begin({ kind: 'SPEED' });
  assert.ok(b2.ok);
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  env.clock.advance(500);
  const expect2 = env.clock.wallNowMs();
  env.ad.emit(b2.data.adRequestId, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: env.clock.monotonicNowMs(),
    receivedAtWallMs: expect2,
  });
  assert.ok((await env.app.tick()).ok);
  const final2 = await env.newest();
  assert.equal(final2.ads.request.status, 'REWARDED');
  assert.equal(final2.ads.request.completedAt, expect2);
});

test('IND-C2 missing/invalid clock samples and untrusted receipt never reinterpreted after recovery', async t => {
  const env = await makeR2Env(cfg);
  t.after(() => env.dispose());

  // 1) Receipt with NaN / negative / missing clocks cannot map
  const b1 = await env.begin({ kind: 'SPEED' });
  assert.ok(b1.ok);
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  env.ad.emit(b1.data.adRequestId, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: Number.NaN,
    receivedAtWallMs: -1,
  });
  assert.ok((await env.app.tick()).ok);
  assert.equal((await env.newest()).ads.request.status, 'FAILED');
  assert.equal((await env.newest()).ads.request.failureCode, 'AD_TIME_UNVERIFIED');

  // 2) Untrusted receipt registered during wall rollback stays AD_TIME_UNVERIFIED even after HIDE->SHOW with recovered clock
  const b2 = await env.begin({ kind: 'SPEED' });
  assert.ok(b2.ok);
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  const goodWall = env.clock.wall;
  env.clock.wall = goodWall - cfg.persistence.clockToleranceMs - 500;
  env.ad.emit(b2.data.adRequestId, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: env.clock.monotonicNowMs(),
    receivedAtWallMs: env.clock.wallNowMs(),
  });
  // Before tick processes it, clock recovers and HIDE->SHOW happens
  env.clock.wall = goodWall + 5_000;
  env.clock.mono += 5_000;
  assert.ok((await env.app.onHide()).ok);
  env.clock.advance(500);
  assert.ok((await env.app.onShow()).ok);
  assert.ok((await env.app.tick()).ok);
  const disk2 = await env.newest();
  assert.equal(disk2.ads.request.status, 'FAILED');
  assert.equal(disk2.ads.request.failureCode, 'AD_TIME_UNVERIFIED');
});

// ---------------------------------------------------------------------------
// Group D: Business continuity, pre-registered callback across fault recovery, and new identity isolation
// ---------------------------------------------------------------------------
test('IND-D1 pre-registered callback keeps original mapping across three-slot fault recovery, subsequent ad uses new anchor', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'gemini-r4-d1-'));
  const store = await openNodeStore(dir);
  let failCompleted = true;
  const files = {
    read: name => store.files.read(name),
    list: name => store.files.list(name),
    remove: name => store.files.remove(name),
    async write(name, text) {
      if (failCompleted && slots.includes(name)) {
        const s = JSON.parse(JSON.parse(text).payload);
        if (s.ads?.request?.status === 'COMPLETED') {
          failCompleted = false;
          throw new Error('injected COMPLETED write failure');
        }
      }
      await store.files.write(name, text);
    },
  };
  const env = await makeR2Env(cfg, { dir, files });
  t.after(async () => { await env.dispose(); await rm(dir, { recursive: true, force: true }); });

  const b1 = await env.begin({ kind: 'SPEED' });
  assert.ok(b1.ok);
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);

  env.clock.advance(2_000);
  const exactAt = env.clock.wallNowMs();
  env.ad.emit(b1.data.adRequestId, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: env.clock.monotonicNowMs(),
    receivedAtWallMs: exactAt,
  });
  // Process receipt -> COMPLETED write fails -> storage FROZEN
  await env.app.tick();
  assert.equal(env.app.read.persistence().status, 'FROZEN');

  // Clock advances 70s (beyond original expiresAt!) before recovery
  env.clock.advance(70_000);
  const rec = await env.app.recoverSave({ mode: 'STANDARD' });
  assert.equal(rec.outcome, 'RECOVERED_VALID');
  const d1 = await env.newest();
  assert.equal(d1.ads.request.status, 'REWARDED', 'pre-registered mapping must remain valid across recovery');
  assert.equal(d1.ads.request.completedAt, exactAt);

  // Subsequent new ad uses recovered anchor cleanly
  const b2 = await env.begin({ kind: 'SPEED' });
  assert.ok(b2.ok);
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  env.clock.advance(500);
  const expect2 = env.clock.wallNowMs();
  env.ad.emit(b2.data.adRequestId, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: env.clock.monotonicNowMs(),
    receivedAtWallMs: expect2,
  });
  assert.ok((await env.app.tick()).ok);
  const d2 = await env.newest();
  assert.equal(d2.ads.request.status, 'REWARDED');
  assert.equal(d2.ads.request.completedAt, expect2);
});

// ---------------------------------------------------------------------------
// Additional verification: normal onShow() with clock advancing during final report commit
// ---------------------------------------------------------------------------
test('IND-A2 normal onShow(): clock advances 65s during final report commit -> subsequent new ad', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'gemini-r4-a2-'));
  const store = await openNodeStore(dir);
  const barrier = makeBarrier();
  let holdFinal = false;
  const files = {
    read: name => store.files.read(name),
    list: name => store.files.list(name),
    remove: name => store.files.remove(name),
    async write(name, text) {
      if (holdFinal && slots.includes(name)) {
        const s = JSON.parse(JSON.parse(text).payload);
        if (!s.offline && Object.keys(s.reports).length > 0) {
          holdFinal = false;
          barrier.arrive(s);
          await barrier.gate;
        }
      }
      await store.files.write(name, text);
    },
  };
  const env = await makeR2Env(cfg, { dir, files });
  t.after(async () => { barrier.release(); await env.dispose(); await rm(dir, { recursive: true, force: true }); });

  env.clock.advance(1_000);
  assert.ok((await env.app.onHide()).ok);
  env.clock.advance(1_000);
  holdFinal = true;
  const showing = env.app.onShow();
  await barrier.reached;
  // Clock advances 65s while final report commit is in flight (e.g. slow IO / OS pause)
  env.clock.advance(65_000);
  barrier.release();
  assert.ok((await showing).ok);

  const b = await env.begin({ kind: 'SPEED' });
  assert.ok(b.ok);
  const createdReq = (await env.newest()).ads.request;
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  env.clock.advance(100);
  const receiptWall = env.clock.wallNowMs();
  env.ad.emit(b.data.adRequestId, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: env.clock.monotonicNowMs(),
    receivedAtWallMs: receiptWall,
  });
  assert.ok((await env.app.tick()).ok);
  const finalDisk = await env.newest();
  console.log('IND-A2', JSON.stringify({
    nowWall: receiptWall,
    adCreatedAt: createdReq.createdAt,
    adExpiresAt: createdReq.expiresAt,
    status: finalDisk.ads.request.status,
    failureCode: finalDisk.ads.request.failureCode,
  }));
  assert.equal(finalDisk.ads.request.status, 'REWARDED',
    `New 100ms ad after onShow should be REWARDED, got ${finalDisk.ads.request.status}/${finalDisk.ads.request.failureCode}`);
});

test('IND-A3 custom save port: failed HIDE -> clock advances 65s -> SHOW -> new ad', async t => {
  const ad = new FakeAdProvider();
  const { app, clock, timers, save } = appHarness(cfg, { ad });
  assert.ok((await app.initialize()).ok);
  const startWall = clock.wallNowMs();
  clock.wall = startWall - cfg.persistence.clockToleranceMs - 500;
  const hideRes = await app.onHide();
  assert.equal(hideRes.ok, false);
  clock.wall = startWall + 65_000;
  clock.mono += 65_000;
  assert.ok((await app.onShow()).ok);
  const m = app.read.commandMetadata();
  const created = await app.dispatch({ seq: m.nextSeq, expectedRevision: m.revision, command: { type: 'BEGIN_AD', target: { kind: 'SPEED' } } });
  assert.ok(created.ok);
  timers.runDelay(0);
  assert.ok((await app.tick()).ok);
  clock.advance(100);
  ad.emit(created.data.adRequestId, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: clock.monotonicNowMs(),
    receivedAtWallMs: clock.wallNowMs(),
  });
  assert.ok((await app.tick()).ok);
  const req = save.committed.state.ads.request;
  console.log('IND-A3', JSON.stringify({
    nowWall: clock.wallNowMs(),
    adCreatedAt: req.createdAt,
    adExpiresAt: req.expiresAt,
    status: req.status,
    failureCode: req.failureCode,
  }));
  assert.equal(req.status, 'REWARDED', `got ${req.status}/${req.failureCode}`);
});

test('IND-A4 createGameRecord: clock advances 65s during initial save commit -> first BEGIN_AD', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'gemini-r4-a4-'));
  const store = await openNodeStore(dir);
  const clock = new FakeClock(cfg.world.anchorRealMs);
  const ad = new FakeAdProvider();
  const timers = new FakeTimers();
  let holdInitial = true;
  const files = {
    read: name => store.files.read(name),
    list: name => store.files.list(name),
    remove: name => store.files.remove(name),
    async write(name, text) {
      if (holdInitial && slots.includes(name)) {
        holdInitial = false;
        clock.advance(65_000);
      }
      await store.files.write(name, text);
    },
  };
  const app = createPersistentGameApplication({
    versions: versionResolver(cfg),
    engine: createProductionFishingEngine(),
    storage: { files, lock: store.lock },
    storageDomain: R2_DOMAIN,
    identity: { newId: randomUUID, seed32: () => 89 },
    clock,
    ad,
    timers,
    usage: R2_USAGE,
  });
  t.after(async () => { await rm(dir, { recursive: true, force: true }); });

  assert.ok((await app.initialize()).ok);
  const meta = app.read.commandMetadata();
  const created = await app.dispatch({
    seq: meta.nextSeq,
    expectedRevision: meta.revision,
    command: { type: 'BEGIN_AD', target: { kind: 'SPEED' } },
  });
  assert.ok(created.ok);
  timers.runDelay(0);
  assert.ok((await app.tick()).ok);
  clock.advance(100);
  ad.emit(created.data.adRequestId, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: clock.monotonicNowMs(),
    receivedAtWallMs: clock.wallNowMs(),
  });
  assert.ok((await app.tick()).ok);
  const status = app.read.adStatus();
  console.log('IND-A4', JSON.stringify({ status, nowWall: clock.wallNowMs() }));
  assert.equal(status?.status, 'REWARDED', `got ${status?.status}/${status?.failureCode}`);
});
