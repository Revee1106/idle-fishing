import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { transactionPath, slots } from 'file:///E:/idle-fishing-review-be010-gemini-r4/packages/game-application/src/save-format.ts';
import { openNodeStore } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-009/node-store.ts';
import { commandConfig } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-008/fixtures.ts';
import { FakeLifecycle, flush, makeR2Env } from 'file:///E:/idle-fishing-review-be010-gemini-r4/tests/backend/be-010/r2-fixtures.ts';

const cfg = commandConfig(raw => { raw.persistence.autoSaveIntervalMs = 1; });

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

for (const offset of [-1, 0, 1]) {
  test(`P1A synthetic recovery during openOffline write: expiresAt${offset >= 0 ? '+' : ''}${offset}`, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'gemini-be010-p1a-'));
    const store = await openNodeStore(dir);
    const barrier = makeBarrier();
    let failNextTx = false;
    let holdOpenOffline = false;
    const files = {
      read: name => store.files.read(name),
      list: name => store.files.list(name),
      remove: name => store.files.remove(name),
      async write(name, text) {
        if (name === transactionPath && failNextTx) {
          failNextTx = false;
          throw new Error('injected marker failure');
        }
        const state = slots.includes(name) ? JSON.parse(JSON.parse(text).payload) : undefined;
        if (holdOpenOffline && state?.offline) {
          holdOpenOffline = false;
          barrier.arrive(state);
          await barrier.gate;
        }
        await store.files.write(name, text);
      },
    };
    const env = await makeR2Env(cfg, { dir, files });
    t.after(async () => { barrier.release(); await env.dispose(); await rm(dir, { recursive: true, force: true }); });

    const created = await env.begin({ kind: 'SPEED' });
    assert.ok(created.ok);
    const id = created.data.adRequestId;
    env.timers.runDelay(0);
    assert.ok((await env.app.tick()).ok);
    const showing = await env.newest();
    assert.equal(showing.ads.request.status, 'SHOWING');
    const { createdAt, expiresAt } = showing.ads.request;

    env.clock.advance(2_000);
    failNextTx = true;
    const failedTick = await env.app.tick();
    assert.equal(failedTick.ok, false);
    assert.equal(env.app.read.persistence().status, 'FROZEN');

    env.clock.advance(57_000); // wall = createdAt + 59000, mono = 59000
    holdOpenOffline = true;
    const recovering = env.app.recoverSave({ mode: 'STANDARD' });
    await barrier.reached;

    const receiptAt = expiresAt + offset;
    env.clock.advance(receiptAt - env.clock.wallNowMs());
    env.ad.emit(id, {
      result: 'COMPLETED',
      receivedAtMonotonicMs: env.clock.monotonicNowMs(),
      receivedAtWallMs: env.clock.wallNowMs(),
    });
    barrier.release();
    const rec = await recovering;
    assert.equal(rec.outcome, 'RECOVERED_VALID', JSON.stringify(rec));
    await flush(4);
    const final = await env.newest();
    const req = final.ads.request;
    console.log(`P1A offset=${offset}`, JSON.stringify({
      createdAt, expiresAt, receiptAt, actualStatus: req.status,
      actualCompletedAt: req.completedAt, actualFailureCode: req.failureCode,
    }));
    assert.equal(req.status, offset > 0 ? 'FAILED' : 'REWARDED');
    if (offset > 0) {
      assert.equal(req.failureCode, 'AD_EXPIRED');
    } else {
      assert.equal(req.completedAt, receiptAt);
    }
  });
}

test('P1B synthetic recovery during final report write (after advanceOffline): expiresAt+1', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'gemini-be010-p1b-'));
  const store = await openNodeStore(dir);
  const barrier = makeBarrier();
  let failNextTx = false;
  let holdReportCommit = false;
  const files = {
    read: name => store.files.read(name),
    list: name => store.files.list(name),
    remove: name => store.files.remove(name),
    async write(name, text) {
      if (name === transactionPath && failNextTx) {
        failNextTx = false;
        throw new Error('injected marker failure');
      }
      const state = slots.includes(name) ? JSON.parse(JSON.parse(text).payload) : undefined;
      if (holdReportCommit && state && !state.offline && Object.keys(state.reports).length > 0) {
        holdReportCommit = false;
        barrier.arrive(state);
        await barrier.gate;
      }
      await store.files.write(name, text);
    },
  };
  const env = await makeR2Env(cfg, { dir, files });
  t.after(async () => { barrier.release(); await env.dispose(); await rm(dir, { recursive: true, force: true }); });

  const created = await env.begin({ kind: 'SPEED' });
  assert.ok(created.ok);
  const id = created.data.adRequestId;
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  const { expiresAt } = (await env.newest()).ads.request;

  env.clock.advance(2_000);
  failNextTx = true;
  assert.equal((await env.app.tick()).ok, false);

  env.clock.advance(57_000);
  holdReportCommit = true;
  const recovering = env.app.recoverSave({ mode: 'STANDARD' });
  await barrier.reached;

  const receiptAt = expiresAt + 1;
  env.clock.advance(receiptAt - env.clock.wallNowMs());
  env.ad.emit(id, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: env.clock.monotonicNowMs(),
    receivedAtWallMs: env.clock.wallNowMs(),
  });
  barrier.release();
  const rec = await recovering;
  assert.equal(rec.outcome, 'RECOVERED_VALID');
  await flush(4);
  const req = (await env.newest()).ads.request;
  console.log('P1B', JSON.stringify({ expiresAt, receiptAt, status: req.status, completedAt: req.completedAt, failureCode: req.failureCode }));
  assert.equal(req.status, 'FAILED');
  assert.equal(req.failureCode, 'AD_EXPIRED');
});

test('P1C real HIDE -> frozen onShow -> recoverSave: adoptLoaded resetAnchors poisons adAnchors for expiresAt+1', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'gemini-be010-p1c-'));
  const store = await openNodeStore(dir);
  const barrier = makeBarrier();
  let failNextTx = false;
  let holdReportCommit = false;
  const files = {
    read: name => store.files.read(name),
    list: name => store.files.list(name),
    remove: name => store.files.remove(name),
    async write(name, text) {
      if (name === transactionPath && failNextTx) {
        failNextTx = false;
        throw new Error('injected marker failure onShow');
      }
      const state = slots.includes(name) ? JSON.parse(JSON.parse(text).payload) : undefined;
      if (holdReportCommit && state && !state.offline && Object.keys(state.reports).length > 0) {
        holdReportCommit = false;
        barrier.arrive(state);
        await barrier.gate;
      }
      await store.files.write(name, text);
    },
  };
  const lifecycle = new FakeLifecycle();
  const env = await makeR2Env(cfg, { dir, files, lifecycle });
  t.after(async () => { barrier.release(); await env.dispose(); await rm(dir, { recursive: true, force: true }); });

  const created = await env.begin({ kind: 'SPEED' });
  assert.ok(created.ok);
  const id = created.data.adRequestId;
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  const { expiresAt } = (await env.newest()).ads.request;

  env.clock.advance(10_000);
  lifecycle.emit('HIDE');
  await env.app.tick();
  assert.ok((await env.newest()).offline);

  env.clock.advance(5_000);
  failNextTx = true;
  const showFailed = await env.app.onShow();
  assert.equal(showFailed.ok, false);
  assert.equal(env.app.read.persistence().status, 'FROZEN');

  env.clock.advance(44_000); // wall = createdAt + 59000, mono = 59000
  holdReportCommit = true;
  const recovering = env.app.recoverSave({ mode: 'STANDARD' });
  await barrier.reached;

  const receiptAt = expiresAt + 1; // createdAt + 60001
  env.clock.advance(receiptAt - env.clock.wallNowMs());
  env.ad.emit(id, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: env.clock.monotonicNowMs(),
    receivedAtWallMs: env.clock.wallNowMs(),
  });
  barrier.release();
  const rec = await recovering;
  assert.equal(rec.outcome, 'RECOVERED_VALID');
  await flush(4);
  const req = (await env.newest()).ads.request;
  console.log('P1C', JSON.stringify({ expiresAt, receiptAt, status: req.status, completedAt: req.completedAt, failureCode: req.failureCode }));
  assert.equal(req.status, 'FAILED');
  assert.equal(req.failureCode, 'AD_EXPIRED');
});
