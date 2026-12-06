import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { Command } from '@idle-fishing/contracts';
import { createProductionFishingEngine } from '../../../packages/game-core/src/engine/index.ts';
import { createPersistentGameApplication } from '../../../packages/game-application/src/index.ts';
import {
  FakeAdProvider, FakeTimers, appHarness, commandConfig, versionsFor, type AppHarness,
} from '../be-008/fixtures.ts';
import { openNodeStore } from '../be-009/node-store.ts';

function meta(h: AppHarness) {
  return h.app.read.commandMetadata();
}

async function dispatch(h: AppHarness, command: Command) {
  const current = meta(h);
  return h.app.dispatch({ seq: current.nextSeq, expectedRevision: current.revision, command });
}

async function ready(ad: FakeAdProvider): Promise<AppHarness> {
  const h = appHarness(commandConfig(), { ad });
  const init = await h.app.initialize();
  assert.ok(init.ok, JSON.stringify(init));
  return h;
}

function validResult(h: AppHarness, offset = 100) {
  h.clock.advance(offset);
  return {
    result: 'COMPLETED' as const,
    receivedAtMonotonicMs: h.clock.monotonicNowMs(),
    receivedAtWallMs: h.clock.wallNowMs(),
  };
}

test('R1-06: show is not called inside the dispatch task; it runs after the queue releases', async () => {
  const ad = new FakeAdProvider();
  const h = await ready(ad);
  const created = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'SPEED' } });
  assert.ok(created.ok, JSON.stringify(created));
  assert.equal(ad.targets.length, 0, 'the platform call is deferred outside the queue');
  h.timers.runDelay(0);
  assert.equal(ad.targets.length, 1);
  assert.equal(ad.requestIds[0], created.data.adRequestId);
  assert.ok((await h.app.tick()).ok);
});

test('R1-06: a replay never launches a second playback', async () => {
  const ad = new FakeAdProvider();
  const h = await ready(ad);
  const current = meta(h);
  const envelope = {
    seq: current.nextSeq, expectedRevision: current.revision,
    command: { type: 'BEGIN_AD' as const, target: { kind: 'SPEED' as const } },
  };
  const first = await h.app.dispatch(structuredClone(envelope));
  assert.ok(first.ok, JSON.stringify(first));
  h.timers.runDelay(0);
  assert.equal(ad.targets.length, 1);
  const replay = await h.app.dispatch(structuredClone(envelope));
  assert.deepEqual(replay, first);
  h.timers.runDelay(0);
  assert.equal(ad.targets.length, 1, 'a replay never calls show again');
});

test('R1-06: a fast synchronous result is registered and processed, not lost', async () => {
  const ad = new FakeAdProvider();
  const h = await ready(ad);
  ad.autoResult = { result: 'COMPLETED', receivedAtMonotonicMs: 0, receivedAtWallMs: h.clock.wallNowMs() };
  const created = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'SPEED' } });
  assert.ok(created.ok, JSON.stringify(created));
  h.timers.runDelay(0);
  assert.ok((await h.app.tick()).ok);
  assert.equal(h.app.read.adStatus()?.status, 'REWARDED');
});

test('R1-06: a synchronous show throw becomes a terminal failure', async () => {
  const ad = new FakeAdProvider();
  ad.mode = 'THROW';
  const h = await ready(ad);
  const created = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'SPEED' } });
  assert.ok(created.ok, JSON.stringify(created));
  h.timers.runDelay(0);
  assert.ok((await h.app.tick()).ok);
  assert.equal(h.app.read.adStatus()?.status, 'FAILED');
  assert.equal(h.app.read.adStatus()?.failureCode, 'AD_UNAVAILABLE');
});

test('R1-01: the watchdog uses the original expiry plus grace, not five seconds from start', async () => {
  const ad = new FakeAdProvider();
  const h = await ready(ad);
  const created = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'SPEED' } });
  assert.ok(created.ok);
  h.timers.runDelay(0);
  assert.ok((await h.app.tick()).ok);
  h.timers.runDelay(5_000);
  assert.equal(h.app.read.adStatus()?.status, 'SHOWING', 'five seconds never ends a valid ad');
  assert.ok((await h.app.tick()).ok);
  h.timers.runDelay(200_000);
  assert.ok((await h.app.tick()).ok);
  assert.equal(h.app.read.adStatus()?.status, 'FAILED');
  assert.equal(h.app.read.adStatus()?.failureCode, 'AD_ABANDONED');
});

test('R1-01: a valid result before the watchdog wins and the watchdog cannot overwrite it', async () => {
  const ad = new FakeAdProvider();
  const h = await ready(ad);
  const created = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'SPEED' } });
  assert.ok(created.ok);
  h.timers.runDelay(0);
  const id = created.data.adRequestId!;
  ad.emit(id, validResult(h));
  assert.ok((await h.app.tick()).ok);
  assert.equal(h.app.read.adStatus()?.status, 'REWARDED');
  h.timers.runDelay(200_000);
  assert.ok((await h.app.tick()).ok);
  assert.equal(h.app.read.adStatus()?.status, 'REWARDED', 'the terminal cannot be revoked');
});

test('R1-02: success at expiresAt is valid and expiresAt+1 is rejected', async () => {
  const ad = new FakeAdProvider();
  const h = await ready(ad);
  const created = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'SPEED' } });
  assert.ok(created.ok);
  h.timers.runDelay(0);
  const committed = h.save.committed!.state;
  const timeout = committed.ads.request!.expiresAt - committed.cursorMs;
  ad.emit(created.data.adRequestId!, validResult(h, timeout));
  assert.ok((await h.app.tick()).ok);
  assert.equal(h.app.read.adStatus()?.status, 'REWARDED');

  const second = new FakeAdProvider();
  const h2 = await ready(second);
  const created2 = await dispatch(h2, { type: 'BEGIN_AD', target: { kind: 'SPEED' } });
  assert.ok(created2.ok);
  h2.timers.runDelay(0);
  const committed2 = h2.save.committed!.state;
  const timeout2 = committed2.ads.request!.expiresAt - committed2.cursorMs;
  second.emit(created2.data.adRequestId!, validResult(h2, timeout2 + 1));
  assert.ok((await h2.app.tick()).ok);
  assert.equal(h2.app.read.adStatus()?.status, 'FAILED');
  assert.equal(h2.app.read.adStatus()?.failureCode, 'AD_EXPIRED');
});

test('R1-02: a wall rollback before the next tick makes the receipt unverifiable', async () => {
  const ad = new FakeAdProvider();
  const h = await ready(ad);
  const created = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'SPEED' } });
  assert.ok(created.ok);
  h.timers.runDelay(0);
  h.clock.advance(100);
  h.clock.wall -= h.cfg.persistence.clockToleranceMs + 1;
  ad.emit(created.data.adRequestId!, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: h.clock.monotonicNowMs(),
    receivedAtWallMs: h.clock.wallNowMs(),
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.app.read.adStatus()?.status, 'FAILED');
  assert.equal(h.app.read.adStatus()?.failureCode, 'AD_TIME_UNVERIFIED');
});

test('R1-03/R1-04: a background result survives offline catch-up and rewards once', async t => {
  const path = await mkdtemp(join(tmpdir(), 'idle-fishing-be010-bg-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const cfg = commandConfig();
  const storage = await openNodeStore(path);
  const timers = new FakeTimers();
  let wall = cfg.world.anchorRealMs;
  let mono = 0;
  const ad = new FakeAdProvider();
  const app = createPersistentGameApplication({
    versions: versionsFor(cfg), engine: createProductionFishingEngine(), storage, storageDomain: 'ad-bg-tests',
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => wall, monotonicNowMs: () => mono },
    ad, timers, usage: 'AUTOMATED_TEST',
  });
  const init = await app.initialize();
  assert.ok(init.ok, JSON.stringify(init));
  const send = async (command: Command) => {
    const current = app.read.commandMetadata();
    return app.dispatch({ seq: current.nextSeq, expectedRevision: current.revision, command });
  };
  const created = await send({ type: 'BEGIN_AD', target: { kind: 'SPEED' } });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  timers.runDelay(0);
  assert.ok((await app.tick()).ok);
  assert.equal(app.read.adStatus()?.status, 'SHOWING');

  assert.ok((await app.onHide()).ok);
  wall += 1_000;
  mono += 1_000;
  ad.emit(id, { result: 'COMPLETED', receivedAtMonotonicMs: mono, receivedAtWallMs: wall });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.read.adStatus()?.status, 'SHOWING', 'the background result is deferred, not failed');

  wall += 10_000;
  mono += 10_000;
  assert.ok((await app.onShow()).ok);
  assert.equal(app.read.adStatus()?.status, 'REWARDED');
  const player = app.read.player();
  assert.ok(BigInt(player.speedUntil) > 0n, 'the reward is applied at the actual reward time');
  assert.ok((await app.initialize()).ok);
  assert.equal(app.read.adStatus()?.status, 'REWARDED', 'recovery never pays twice');
});
