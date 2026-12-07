/**
 * BE-010-R3: real lifecycle intermediate windows.
 *
 * A FilePort barrier parks a queued storage commit inside the IO boundary, so
 * the tests can prove the actual ordering "transaction in flight -> HIDE
 * notified -> receipt delivered before the HIDE task runs" and "SHOW notified
 * -> recovery commit in flight -> receipt delivered". Every assertion reads the
 * physical slots; no sleeps or name-only claims.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { FilePort } from '@idle-fishing/contracts';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openNodeStore } from '../be-009/node-store.ts';
import { commandConfig } from '../be-008/fixtures.ts';
import { FakeLifecycle, flush, makeR2Env, type R2Env } from './r2-fixtures.ts';

const cfg = commandConfig(raw => { raw.persistence.autoSaveIntervalMs = 1; });

interface Barrier {
  readonly files: FilePort;
  hold(): void;
  waitParked(): Promise<void>;
  release(): void;
  readonly parked: number;
  readonly writes: number;
}

function barrier(base: FilePort): Barrier {
  let held = false;
  let parked = 0;
  let writes = 0;
  let gate: Promise<void> | null = null;
  let open: (() => void) | null = null;
  let signal: Promise<void> | null = null;
  let wake: (() => void) | null = null;
  const files: FilePort = {
    read: (name) => base.read(name),
    list: (name) => base.list(name),
    remove: (name) => base.remove(name),
    async write(name, text) {
      writes += 1;
      if (held) {
        parked += 1;
        wake?.();
        gate ??= new Promise<void>(resolve => { open = resolve; });
        await gate;
      }
      await base.write(name, text);
    },
  };
  return {
    files,
    hold() {
      held = true;
      parked = 0;
      gate = null;
      open = null;
      signal = new Promise<void>(resolve => { wake = resolve; });
    },
    waitParked() {
      if (parked > 0) return Promise.resolve();
      return signal ?? Promise.resolve();
    },
    release() {
      held = false;
      open?.();
      gate = null;
      open = null;
    },
    get parked() { return parked; },
    get writes() { return writes; },
  };
}

interface Window {
  readonly env: R2Env;
  readonly gate: Barrier;
  readonly lifecycle: FakeLifecycle | null;
  dispose(): Promise<void>;
}

async function window(entry: 'lifecycle' | 'direct'): Promise<Window> {
  const dir = await mkdtemp(join(tmpdir(), 'idle-fishing-be010-r3-'));
  const store = await openNodeStore(dir);
  const gate = barrier(store.files);
  const lifecycle = entry === 'lifecycle' ? new FakeLifecycle() : null;
  const env = await makeR2Env(cfg, {
    dir, files: gate.files, ...(lifecycle === null ? {} : { lifecycle }),
  });
  return {
    env, gate, lifecycle,
    dispose: async () => { await env.dispose(); },
  };
}

async function startAd(env: R2Env): Promise<string> {
  const created = await env.begin({ kind: 'SPEED' });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'SHOWING');
  return id;
}

function hide(w: Window): void {
  if (w.lifecycle !== null) {
    w.lifecycle.emit('HIDE');
    return;
  }
  void w.env.app.onHide();
}

async function show(w: Window): Promise<void> {
  if (w.lifecycle !== null) {
    w.lifecycle.emit('SHOW');
    await w.env.app.tick();
    return;
  }
  assert.ok((await w.env.app.onShow()).ok);
}

function emit(env: R2Env, id: string, mono: number, wall: number): void {
  env.ad.emit(id, { result: 'COMPLETED', receivedAtMonotonicMs: mono, receivedAtWallMs: wall });
}

interface WindowCase {
  readonly label: string;
  readonly delta: number;
  readonly expected: 'REWARDED' | 'AD_EXPIRED';
}

const cases: WindowCase[] = [
  { label: 'before expiry', delta: 999, expected: 'REWARDED' },
  { label: 'exactly expiresAt', delta: 1_000, expected: 'REWARDED' },
  { label: 'expiresAt+1', delta: 1_001, expected: 'AD_EXPIRED' },
];

for (const entry of ['lifecycle', 'direct'] as const) {
  for (const item of cases) {
    test(`R3-01 ${entry}: ${item.label} in the notified-HIDE window uses the notification base`, async t => {
      const w = await window(entry);
      t.after(() => w.dispose());
      const { env, gate } = w;
      const start = env.clock.wallNowMs();
      const id = await startAd(env);
      const request = (await env.newest())!.ads.request!;
      assert.equal(request.createdAt, start);
      assert.equal(request.expiresAt, start + 60_000);

      gate.hold();
      env.clock.advance(58_000);
      const busy = env.app.tick();
      await gate.waitParked();
      const publishedBefore = (await env.newest())!;
      assert.equal(publishedBefore.cursorMs, start, 'the published cursor is still far behind the notification');
      assert.equal(publishedBefore.offline, undefined);

      env.clock.advance(1_000);
      hide(w);
      await flush(1);
      const afterNotify = (await env.newest())!;
      assert.equal(afterNotify.cursorMs, start, 'HIDE notification did not publish the queued advance');
      assert.equal(afterNotify.offline, undefined);
      assert.equal(env.app.read.adStatus()?.status, 'SHOWING');

      const revisionBeforeReceipt = afterNotify.stateRevision;
      const writesBeforeReceipt = gate.writes;
      env.clock.advance(item.delta);
      const mono = env.clock.monotonicNowMs();
      const wall = env.clock.wallNowMs();
      emit(env, id, mono, wall);
      await flush(1);
      const afterReceipt = (await env.newest())!;
      assert.equal(afterReceipt.stateRevision, revisionBeforeReceipt, 'receipt registration never writes business state');
      assert.equal(gate.writes, writesBeforeReceipt, 'receipt registration performs no storage write');
      assert.equal(env.app.read.adStatus()?.status, 'SHOWING');

      gate.release();
      assert.ok((await busy).ok);
      await show(w);
      await flush(4);
      const newest = (await env.newest())!;
      const expectedLogical = start + 59_000 + item.delta;
      console.log(`R3-01 ${entry} ${item.label}`, JSON.stringify({
        cursorAtNotification: start, hideMono: 59_000, receiptMono: mono, receiptWall: wall,
        expectedLogical, completedAt: newest.ads.request!.completedAt, status: newest.ads.request!.status,
        failure: newest.ads.request!.failureCode, revision: newest.stateRevision,
      }));
      assert.equal(newest.ads.request!.status, item.expected === 'REWARDED' ? 'REWARDED' : 'FAILED');
      if (item.expected === 'REWARDED') {
        assert.equal(newest.ads.request!.completedAt, expectedLogical);
        assert.equal(newest.ads.usedByDay[newest.ads.request!.quotaDay]?.SPEED, 1);
        assert.ok(newest.ads.speedUntil > newest.cursorMs);
      } else {
        assert.equal(newest.ads.request!.failureCode, 'AD_EXPIRED');
        assert.equal(newest.ads.usedByDay[newest.ads.request!.quotaDay]?.SPEED, undefined);
        assert.equal(newest.ads.speedUntil, 0);
      }
    });
  }
}

for (const entry of ['lifecycle', 'direct'] as const) {
  test(`R3-02 ${entry}: a receipt delivered after the real HIDE notification is preserved exactly`, async t => {
    const w = await window(entry);
    t.after(() => w.dispose());
    const { env, gate } = w;
    const start = env.clock.wallNowMs();
    const id = await startAd(env);

    gate.hold();
    env.clock.advance(1_000);
    const busy = env.app.tick();
    await gate.waitParked();
    const parked = gate.parked;
    assert.ok(parked > 0, 'the in-flight transaction reached its storage IO boundary');
    const published = (await env.newest())!;
    assert.equal(published.cursorMs, start, 'the queued advance has not been published');

    hide(w);
    await flush(1);
    const beforeReceipt = (await env.newest())!;
    assert.equal(beforeReceipt.offline, undefined);
    assert.equal(beforeReceipt.cursorMs, start);
    const writesBefore = gate.writes;
    const revisionBefore = beforeReceipt.stateRevision;

    env.clock.advance(500);
    emit(env, id, env.clock.monotonicNowMs(), env.clock.wallNowMs());
    await flush(1);
    const afterReceipt = (await env.newest())!;
    assert.equal(afterReceipt.offline, undefined, 'the HIDE task has still not established the offline session');
    assert.equal(afterReceipt.cursorMs, start);
    assert.equal(afterReceipt.stateRevision, revisionBefore);
    assert.equal(gate.writes, writesBefore, 'the callback was registered without any out-of-order write');
    assert.equal(env.app.read.adStatus()?.status, 'SHOWING');

    gate.release();
    assert.ok((await busy).ok);
    await env.app.tick();
    const hidden = (await env.newest())!;
    assert.ok(hidden.offline, 'the released HIDE task established the offline session');
    assert.equal(hidden.offline!.startedAt, start + 1_500);
    assert.equal(hidden.ads.request!.status, 'SHOWING');
    await show(w);
    await flush(4);
    const newest = (await env.newest())!;
    console.log(`R3-02 ${entry}`, JSON.stringify({
      parked, publishedCursor: published.cursorMs, hiddenStartedAt: hidden.offline!.startedAt,
      completedAt: newest.ads.request!.completedAt, status: newest.ads.request!.status,
      offlineStatusCommitted: hidden.ads.request!.status, finalRevision: newest.stateRevision,
    }));
    assert.equal(newest.ads.request!.status, 'REWARDED');
    assert.equal(newest.ads.request!.completedAt, start + 1_500);
    assert.equal(newest.ads.usedByDay[newest.ads.request!.quotaDay]?.SPEED, 1);
    assert.equal(newest.ads.request!.id, id);
  });
}

for (const entry of ['lifecycle', 'direct'] as const) {
  test(`R3-03 ${entry}: a receipt during the real SHOW recovery is paid once with the exact time`, async t => {
    const w = await window(entry);
    t.after(() => w.dispose());
    const { env, gate } = w;
    const start = env.clock.wallNowMs();
    const id = await startAd(env);
    if (entry === 'lifecycle') {
      w.lifecycle!.emit('HIDE');
      await env.app.tick();
    } else {
      assert.ok((await env.app.onHide()).ok);
    }
    const hidden = (await env.newest())!;
    assert.ok(hidden.offline, 'a real offline session exists before SHOW');
    const sessionStart = hidden.offline!.startedAt;

    env.clock.advance(5_000);
    gate.hold();
    const showing = w.lifecycle !== null ? (w.lifecycle.emit('SHOW'), env.app.tick()) : env.app.onShow();
    await gate.waitParked();
    const paused = (await env.newest())!;
    assert.equal(paused.offline!.target, undefined, 'SHOW is notified and its recovery commit is still in flight');
    assert.equal(paused.ads.request!.status, 'SHOWING');
    const writesBefore = gate.writes;
    const revisionBefore = paused.stateRevision;

    emit(env, id, env.clock.monotonicNowMs(), env.clock.wallNowMs());
    await flush(1);
    const afterReceipt = (await env.newest())!;
    assert.equal(afterReceipt.stateRevision, revisionBefore, 'the receipt was queued behind the recovery task');
    assert.equal(gate.writes, writesBefore);
    assert.equal(env.app.read.adStatus()?.status, 'SHOWING', 'recovery and reward are not published yet');

    gate.release();
    assert.ok((await showing).ok);
    await flush(4);
    const newest = (await env.newest())!;
    const report = Object.values(newest.reports).sort((a, b) => b.endedAt - a.endedAt)[0];
    console.log(`R3-03 ${entry}`, JSON.stringify({
      sessionStart, receiptMono: env.clock.monotonicNowMs(), sessionEndedAt: report?.endedAt,
      completedAt: newest.ads.request!.completedAt, status: newest.ads.request!.status,
      speedUntil: newest.ads.speedUntil, cursor: newest.cursorMs, revision: newest.stateRevision,
    }));
    assert.equal(newest.ads.request!.status, 'REWARDED');
    assert.equal(newest.ads.request!.completedAt, sessionStart + 5_000);
    assert.equal(newest.ads.usedByDay[newest.ads.request!.quotaDay]?.SPEED, 1);
    assert.ok(report, 'the offline report was settled');
    const rewardCursor = newest.ads.speedUntil - 1_800_000;
    assert.ok(rewardCursor >= report.endedAt, 'the speed right never rewrites the already settled offline interval');
  });
}

test('R3-03 ANOMALY: an unverifiable clock during SHOW recovery never fabricates a completion', async t => {
  const w = await window('direct');
  t.after(() => w.dispose());
  const { env, gate } = w;
  await startAd(env);
  assert.ok((await env.app.onHide()).ok);
  env.clock.advance(5_000);
  gate.hold();
  const showing = env.app.onShow();
  await gate.waitParked();
  // The wall clock jumps backwards beyond tolerance during the recovery window.
  env.clock.wall -= env.cfg.persistence.clockToleranceMs + 1;
  env.ad.emit(env.app.read.adStatus()!.id, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: env.clock.monotonicNowMs(),
    receivedAtWallMs: env.clock.wallNowMs(),
  });
  gate.release();
  await showing;
  await flush(4);
  const newest = (await env.newest())!;
  console.log('R3-03 ANOMALY', JSON.stringify({ status: newest.ads.request!.status, failure: newest.ads.request!.failureCode }));
  assert.equal(newest.ads.request!.status, 'FAILED');
  assert.equal(newest.ads.request!.failureCode, 'AD_TIME_UNVERIFIED');
});

test('R3-01 RECOVERY: a same-process fault never remaps an already trusted receipt', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'idle-fishing-be010-r3-rec-'));
  const store = await openNodeStore(dir);
  const gate = barrier(store.files);
  let armed = true;
  const files: FilePort = {
    read: (name) => gate.files.read(name),
    list: (name) => gate.files.list(name),
    remove: (name) => gate.files.remove(name),
    async write(name, text) {
      if (armed && name.startsWith('save_slot_')) {
        const status = (() => {
          try {
            const envelope = JSON.parse(text) as { payload: string };
            return (JSON.parse(envelope.payload) as { ads?: { request?: { status?: string } } }).ads?.request?.status;
          } catch { return undefined; }
        })();
        if (status === 'COMPLETED') {
          armed = false;
          throw new Error('injected: COMPLETED candidate rejected');
        }
      }
      await gate.files.write(name, text);
    },
  };
  const env = await makeR2Env(cfg, { dir, files });
  t.after(() => env.dispose());
  const start = env.clock.wallNowMs();
  const id = await startAd(env);
  assert.ok((await env.app.onHide()).ok);
  const hidden = (await env.newest())!;
  const sessionStart = hidden.offline!.startedAt;
  env.clock.advance(5_000);
  env.ad.emit(id, {
    result: 'COMPLETED', receivedAtMonotonicMs: env.clock.monotonicNowMs(), receivedAtWallMs: env.clock.wallNowMs(),
  });
  await flush(1);
  const frozenRun = await env.app.onShow();
  assert.equal(frozenRun.ok, false, JSON.stringify(frozenRun));
  await flush(2);
  assert.equal(env.app.read.persistence().status, 'FROZEN');
  assert.equal((await env.newest())!.ads.request!.status, 'SHOWING', 'the failed COMPLETED candidate was never adopted');
  const recovered = await env.app.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'RECOVERED_VALID', JSON.stringify(recovered));
  await flush(4);
  const newest = (await env.newest())!;
  console.log('R3-01 RECOVERY', JSON.stringify({
    sessionStart, completedAt: newest.ads.request!.completedAt, status: newest.ads.request!.status,
    quota: newest.ads.usedByDay, calls: env.ad.targets.length,
  }));
  assert.equal(newest.ads.request!.status, 'REWARDED');
  assert.equal(newest.ads.request!.completedAt, sessionStart + 5_000, 'the retained mapping is never recomputed');
  assert.equal(newest.ads.usedByDay[newest.ads.request!.quotaDay]?.SPEED, 1);
  assert.equal(env.ad.targets.length, 1, 'the platform is never replayed');
  assert.equal(start, newest.ads.request!.createdAt);
});

test('R3-01 REPEAT: a repeated HIDE keeps the first trusted notification evidence', async t => {
  const w = await window('lifecycle');
  t.after(() => w.dispose());
  const { env, gate } = w;
  const start = env.clock.wallNowMs();
  const id = await startAd(env);
  gate.hold();
  env.clock.advance(1_000);
  const busy = env.app.tick();
  await gate.waitParked();
  env.clock.advance(1_000);
  w.lifecycle!.emit('HIDE');
  w.lifecycle!.emit('HIDE');
  env.clock.advance(1_000);
  emit(env, id, env.clock.monotonicNowMs(), env.clock.wallNowMs());
  gate.release();
  assert.ok((await busy).ok);
  await env.app.tick();
  w.lifecycle!.emit('SHOW');
  await env.app.tick();
  await flush(4);
  const newest = (await env.newest())!;
  console.log('R3-01 REPEAT', JSON.stringify({ completedAt: newest.ads.request!.completedAt, cursor: newest.cursorMs }));
  assert.equal(newest.ads.request!.status, 'REWARDED');
  assert.equal(newest.ads.request!.completedAt, start + 3_000);
});
