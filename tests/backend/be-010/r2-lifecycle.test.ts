/**
 * BE-010-R2 / PRECHECK-02, R1-ISS-02: the receipt evidence is bound at delivery
 * time. Later anchor rebuilds, synthesized offline sessions and recoveries may
 * not replace evidence that was already trustworthy; ambiguous anchor coverage
 * is rejected instead of guessed. Both lifecycle entries are exercised:
 * A. options.lifecycle subscription; B. direct ApplicationApi.onHide/onShow.
 */
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { FilePort } from '@idle-fishing/contracts';
import { mapAdReceipt } from '../../../packages/game-application/src/ad-time.ts';
import { openNodeStore } from '../be-009/node-store.ts';
import { adSupplyConfig, commandConfig } from '../be-008/fixtures.ts';
import { FakeLifecycle, makeR2Env, flush } from './r2-fixtures.ts';

const wall = 1_700_000_000_000;
const anchor = { generation: 1, anchorLogical: 1_000, anchorMono: 10_000, wall };

test('R2-03 TIME: two covering anchor generations are ambiguous and rejected', () => {
  const newer = { generation: 2, anchorLogical: 2_000, anchorMono: 5_000, wall };
  assert.deepEqual(
    mapAdReceipt(
      { result: 'COMPLETED', receivedAtMonotonicMs: 12_000, receivedAtWallMs: wall + 2_000 },
      [anchor, newer], undefined, 50, 0,
    ),
    { ok: false, reason: 'AD_TIME_UNVERIFIED' },
  );
  // A closed generation and its successor share exactly one boundary, not an overlap.
  const closed = { ...anchor, endMono: 15_000 };
  const successor = { generation: 2, anchorLogical: 2_000, anchorMono: 15_000, wall };
  assert.deepEqual(
    mapAdReceipt(
      { result: 'COMPLETED', receivedAtMonotonicMs: 12_000, receivedAtWallMs: wall + 2_000 },
      [closed, successor], undefined, 50, 0,
    ),
    { ok: true, logical: anchor.anchorLogical + 2_000 },
  );
});

function gated(base: FilePort) {
  let pending: Promise<void> | null = null;
  let release!: () => void;
  const files: FilePort = {
    read: (name) => base.read(name),
    list: (name) => base.list(name),
    remove: (name) => base.remove(name),
    async write(name, text) {
      if (pending !== null) await pending;
      await base.write(name, text);
    },
  };
  return {
    files,
    hold(): void { pending = new Promise<void>(resolve => { release = resolve; }); },
    release(): void { pending = null; release(); },
  };
}

async function gatedEnv(cfg: ReturnType<typeof commandConfig>, lifecycle?: FakeLifecycle) {
  const dir = await mkdtemp(join(tmpdir(), 'idle-fishing-be010-r2-gate-'));
  const store = await openNodeStore(dir);
  const gate = gated(store.files);
  const env = await makeR2Env(cfg, {
    dir, files: gate.files, ...(lifecycle === undefined ? {} : { lifecycle }),
  });
  return { env, gate };
}

test('R2-03 A: a receipt delivered while the HIDE task is still queued keeps its evidence', async t => {
  const lifecycle = new FakeLifecycle();
  const { env, gate } = await gatedEnv(commandConfig(raw => { raw.persistence.autoSaveIntervalMs = 1; }), lifecycle);
  t.after(() => env.dispose());
  const cursor0 = env.clock.wallNowMs();
  const created = await env.begin({ kind: 'SPEED' });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);

  gate.hold();
  env.clock.advance(2_000);
  const busy = env.app.tick();
  await flush();
  env.deliver(id, 0);
  assert.equal(env.app.read.adStatus()?.status, 'SHOWING', 'registration alone never writes state');
  env.clock.advance(1_000);
  lifecycle.emit('HIDE');
  gate.release();
  const busyResult = await busy;
  assert.ok(busyResult.ok, JSON.stringify(busyResult));
  await env.app.tick();
  await flush(4);
  assert.equal(env.app.read.adStatus()?.status, 'SHOWING', `the background result is deferred, not failed: ${JSON.stringify(env.app.read.adStatus())}`);
  const background = (await env.physical())[0]!;
  assert.ok(background.state.offline, 'the HIDE task has opened its offline session');
  assert.ok(env.app.read.adStatus() !== undefined);

  assert.ok((await env.app.onShow()).ok);
  await flush(8);
  assert.equal(env.app.read.adStatus()?.status, 'REWARDED');
  const newest = (await env.physical())[0]!;
  assert.equal(newest.state.ads.request!.completedAt, cursor0 + 2_000,
    'completedAt is the receipt-time mapping, not the later hide/rebuild time');
  assert.ok(newest.state.ads.speedUntil > newest.state.cursorMs);
});

test('R2-03 B: direct onHide/onShow preserves a receipt captured before the offline rebuild', async t => {
  const { env } = await gatedEnv(commandConfig());
  t.after(() => env.dispose());
  const cursor0 = env.clock.wallNowMs();
  const created = await env.begin({ kind: 'SPEED' });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  env.timers.runDelay(0);
  await flush();
  env.clock.advance(2_000);
  env.deliver(id, 0);
  env.clock.advance(1_000);
  assert.ok((await env.app.onHide()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'SHOWING');
  env.clock.advance(20_000);
  assert.ok((await env.app.onShow()).ok);
  await flush(6);
  assert.equal(env.app.read.adStatus()?.status, 'REWARDED');
  const newest = (await env.physical())[0]!;
  assert.equal(newest.state.ads.request!.completedAt, cursor0 + 2_000);
  assert.equal(newest.state.ads.request!.status, 'REWARDED');
});

test('R2-03 IO: a receipt registered while a real advance waits for storage is processed afterwards', async t => {
  const { env, gate } = await gatedEnv(commandConfig(raw => { raw.persistence.autoSaveIntervalMs = 1; }));
  t.after(() => env.dispose());
  const created = await env.begin({ kind: 'SPEED' });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  gate.hold();
  env.clock.advance(1_500);
  const busy = env.app.tick();
  await flush();
  env.deliver(id, 0);
  assert.equal(env.app.read.adStatus()?.status, 'SHOWING', 'registration alone never writes state');
  gate.release();
  assert.ok((await busy).ok);
  await flush(6);
  assert.equal(env.app.read.adStatus()?.status, 'REWARDED');
  const newest = (await env.physical())[0]!;
  assert.equal(newest.state.ads.request!.completedAt, newest.state.ads.request!.createdAt + 1_500);
});

test('R2-03 AMBIGUITY: a monotonic reset that overlaps generations never maps a receipt', async t => {
  const env = await makeR2Env(adSupplyConfig());
  t.after(() => env.dispose());
  // Open/close a real background cycle so a later generation exists.
  assert.ok((await env.app.onHide()).ok);
  env.clock.advance(5_000);
  assert.ok((await env.app.onShow()).ok);
  // Rewind the monotonic clock below the current anchor and let the application
  // rebuild: the older open generation now overlaps the new one.
  env.clock.mono = 500;
  env.clock.wall += 1_000;
  assert.ok((await env.app.tick()).ok);
  const created = await env.begin({ kind: 'SPEED' });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  env.timers.runDelay(0);
  await flush();
  env.clock.mono = 6_000;
  env.clock.wall += 1_000;
  env.ad.emit(id, { result: 'COMPLETED', receivedAtMonotonicMs: 6_000, receivedAtWallMs: env.clock.wallNowMs() });
  assert.ok((await env.app.tick()).ok);
  await flush();
  assert.equal(env.app.read.adStatus()?.status, 'FAILED');
  assert.equal(env.app.read.adStatus()?.failureCode, 'AD_TIME_UNVERIFIED');
});

test('R2-03 ALLOWANCE: the offline fishing allowance ending before the ad does not invalidate the receipt', async t => {
  const cfg = commandConfig(raw => { raw.ads.requestTimeoutMs = 72_000_000; });
  const env = await makeR2Env(cfg);
  t.after(() => env.dispose());
  const created = await env.begin({ kind: 'SPEED' });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  env.timers.runDelay(0);
  await flush();
  assert.ok((await env.app.onHide()).ok);
  env.clock.advance(32_400_000);
  env.deliver(id, 0);
  await flush();
  assert.equal(env.app.read.adStatus()?.status, 'SHOWING', 'background result is deferred');
  assert.ok((await env.app.onShow()).ok);
  await flush(8);
  assert.equal(env.app.read.adStatus()?.status, 'REWARDED', 'the ad window, not the fishing allowance, decides validity');
  const newest = (await env.physical())[0]!;
  const report = Object.values(newest.state.reports)[0];
  assert.ok(report, 'the offline report was still created');
  assert.equal(report.deadline - report.startedAt, 28_800_000, 'the fishing allowance is the formal eight hours');
  assert.ok(newest.state.ads.request!.completedAt! >= report.endedAt, 'the receipt is after the settled offline interval');
  assert.ok(newest.state.ads.request!.completedAt! > report.deadline - 1, 'the ad stayed valid past the fishing allowance');
});

test('R2-03 INVALID: unverifiable wall samples never fabricate a completion', async t => {
  const env = await makeR2Env(commandConfig());
  t.after(() => env.dispose());
  const created = await env.begin({ kind: 'SPEED' });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  env.timers.runDelay(0);
  await flush();
  env.ad.emit(id, { result: 'COMPLETED', receivedAtMonotonicMs: Number.NaN, receivedAtWallMs: env.clock.wallNowMs() });
  assert.ok((await env.app.tick()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'FAILED');
  assert.equal(env.app.read.adStatus()?.failureCode, 'AD_TIME_UNVERIFIED');
});

test('R2-03 CYCLES: repeated foreground/background switches keep the earned reward', async t => {
  const lifecycle = new FakeLifecycle();
  const env = await makeR2Env(commandConfig(), { lifecycle });
  t.after(() => env.dispose());
  const created = await env.begin({ kind: 'SPEED' });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  env.complete(id, 500);
  assert.ok((await env.app.tick()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'REWARDED');
  const earned = env.app.read.player().gold;
  for (let round = 0; round < 3; round += 1) {
    lifecycle.emit('HIDE');
    await env.app.tick();
    env.clock.advance(1_000);
    lifecycle.emit('SHOW');
    await env.app.tick();
    assert.equal(env.app.read.adStatus()?.status, 'REWARDED');
    assert.equal(env.app.read.player().gold, earned);
    assert.equal(env.app.read.persistence().status, 'READY');
  }
  const resumed = await env.send({ type: 'START_FISHING' });
  assert.ok(resumed.ok, JSON.stringify(resumed));
});
