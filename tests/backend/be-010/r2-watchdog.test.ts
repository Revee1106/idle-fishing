/**
 * BE-010-R2 / R2-07: the watchdog is bound to its request identity. A delayed
 * task for an older request never clears the live watchdog of the current one;
 * the formal deadline (expiry + finite grace) is measured on the business
 * clock; a valid receipt always wins; frozen storage and recovered instances
 * arbitrate normally; SDK launch after expiry never extends the window.
 */
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { FilePort } from '@idle-fishing/contracts';
import type { R2Timers } from './r2-fixtures.ts';
import { openNodeStore } from '../be-009/node-store.ts';
import { FakeClock, FakeTimers, commandConfig } from '../be-008/fixtures.ts';
import { makeR2Env, flush } from './r2-fixtures.ts';

class ReplayTimers implements R2Timers {
  private seq = 0;
  private readonly tasks = new Map<number, { fn: () => void; delay: number; active: boolean }>();

  setTimeout(fn: () => void, delay: number): unknown {
    const id = ++this.seq;
    this.tasks.set(id, { fn, delay, active: true });
    return id;
  }

  clearTimeout(handle: unknown): void {
    const task = this.tasks.get(handle as number);
    if (task) task.active = false;
  }

  runDelay(maxDelayMs: number): void {
    const due = [...this.tasks.entries()]
      .filter(([, task]) => task.active && task.delay <= maxDelayMs)
      .sort((a, b) => a[1].delay - b[1].delay);
    for (const [id, task] of due) {
      this.tasks.delete(id);
      task.fn();
    }
  }

  /** Simulates a host that invokes a long-cleared callback much later. */
  replay(handle: unknown): void {
    const task = this.tasks.get(handle as number);
    assert.ok(task, 'the captured timer still exists for replay');
    this.tasks.delete(handle as number);
    task.fn();
  }

  active(): { id: number; delay: number }[] {
    return [...this.tasks.entries()].filter(([, task]) => task.active).map(([id, task]) => ({ id, delay: task.delay }));
  }

  watchdog(): number {
    const long = this.active().filter(entry => entry.delay > 0).sort((a, b) => b.delay - a.delay);
    assert.equal(long.length, 1, JSON.stringify(this.active()));
    return long[0].id;
  }
}

async function appWith(timers: R2Timers, files?: (base: FilePort) => FilePort) {
  const cfg = commandConfig();
  const dir = await mkdtemp(join(tmpdir(), 'idle-fishing-be010-r2-wd-'));
  const store = await openNodeStore(dir);
  const env = await makeR2Env(cfg, { dir, files: files === undefined ? store.files : files(store.files), timers });
  const created = await env.begin({ kind: 'SPEED' });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data.adRequestId!;
  assert.equal(env.app.read.adStatus()?.status, 'CREATED');
  return { env, cfg, id };
}

test('R2-07 STALE: a late watchdog task of an old request never disarms the new one', async t => {
  const timers = new ReplayTimers();
  const env = await makeR2Env(commandConfig(), { timers });
  t.after(() => env.dispose());
  const first = await env.begin({ kind: 'SPEED' });
  assert.ok(first.ok, JSON.stringify(first));
  const firstId = first.data.adRequestId!;
  timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  const firstWatchdog = timers.watchdog();
  env.complete(firstId, 100);
  assert.ok((await env.app.tick()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'REWARDED');

  const second = await env.begin({ kind: 'SPEED' });
  assert.ok(second.ok, JSON.stringify(second));
  const secondId = second.data.adRequestId!;
  timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'SHOWING');
  assert.equal(timers.active().filter(entry => entry.delay > 0).length, 1, 'only the second watchdog is live');

  // The old host callback fires late; identity guard keeps the live timer.
  timers.replay(firstWatchdog);
  await flush(3);
  assert.equal(timers.active().filter(entry => entry.delay > 0).length, 1, 'the current watchdog survives the stale task');
  assert.equal(env.app.read.adStatus()?.status, 'SHOWING');
  // The stale platform result must not touch the new request either.
  env.ad.emit(firstId, { result: 'COMPLETED', receivedAtMonotonicMs: env.clock.monotonicNowMs(), receivedAtWallMs: env.clock.wallNowMs() });
  await flush(3);
  assert.equal(env.app.read.adStatus()?.status, 'SHOWING');
  // The live watchdog still terminates at its formal deadline.
  env.clock.advance(65_000);
  timers.runDelay(65_000);
  assert.ok((await env.app.tick()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'FAILED');
  assert.equal(env.app.read.adStatus()?.failureCode, 'AD_ABANDONED');
  console.log('R2-07 STALE', JSON.stringify({ firstId, secondId, calls: env.ad.targets.length }));
});

test('R2-07 DEADLINE: five seconds never ends a valid ad; the exact expiry+grace boundary does', async t => {
  const timers = new ReplayTimers();
  const { env, id } = await appWith(timers);
  t.after(() => env.dispose());
  timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  env.clock.advance(5_000);
  timers.runDelay(5_000);
  await flush(2);
  assert.equal(env.app.read.adStatus()?.status, 'SHOWING', 'five business seconds never terminate a valid ad');
  assert.ok((await env.app.tick()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'SHOWING');
  env.clock.advance(59_999);
  timers.runDelay(64_999);
  await flush(2);
  assert.equal(env.app.read.adStatus()?.status, 'SHOWING', 'one millisecond before the grace boundary stays active');
  env.clock.advance(1);
  timers.runDelay(65_000);
  assert.ok((await env.app.tick()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'FAILED');
  assert.equal(env.app.read.adStatus()?.failureCode, 'AD_ABANDONED');
  void id;
});

test('R2-07 NORMAL: the normal arbiter fails at expiresAt+1 with AD_EXPIRED, not the watchdog code', async t => {
  const timers = new ReplayTimers();
  const { env } = await appWith(timers);
  t.after(() => env.dispose());
  timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  const request = (await env.newest())!.ads.request!;
  env.clock.advance(request.expiresAt - env.clock.wallNowMs() + 1);
  assert.ok((await env.app.tick()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'FAILED');
  assert.equal(env.app.read.adStatus()?.failureCode, 'AD_EXPIRED');
  timers.runDelay(200_000);
  await flush(2);
  assert.equal(env.app.read.adStatus()?.failureCode, 'AD_EXPIRED', 'a late watchdog cannot rewrite a confirmed terminal');
});

test('R2-07 LATE: a delayed host timer and an anomalous clock still arbitrate honestly', async t => {
  const timers = new ReplayTimers();
  const { env } = await appWith(timers);
  t.after(() => env.dispose());
  timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  // The host runs the timer 10s late; the wall clock also jumped backwards.
  env.clock.mono += 70_000;
  env.clock.wall -= 10_000;
  timers.runDelay(65_000);
  // The queued watchdog terminates the request; the later tick only reports the
  // honest clock anomaly.
  await env.app.tick();
  assert.equal(env.app.read.adStatus()?.status, 'FAILED');
  assert.equal(env.app.read.adStatus()?.failureCode, 'AD_ABANDONED');
});

test('R2-07 RECEIPT: a valid registered receipt wins over a queued watchdog task', async t => {
  const timers = new ReplayTimers();
  const { env, id } = await appWith(timers);
  t.after(() => env.dispose());
  timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  env.clock.advance(65_000);
  // The platform sampled the receipt inside the window and delivered it just
  // before the due watchdog callback runs.
  env.ad.emit(id, {
    result: 'COMPLETED', receivedAtMonotonicMs: 30_000,
    receivedAtWallMs: env.clock.wallNowMs() - 35_000,
  });
  timers.runDelay(65_000);
  assert.ok((await env.app.tick()).ok);
  await flush(4);
  assert.equal(env.app.read.adStatus()?.status, 'REWARDED', 'trusted completion has priority over the watchdog');
});

test('R2-07 FROZEN: a frozen store suppresses the watchdog write and arbitrates after recovery', async t => {
  const timers = new ReplayTimers();
  let armed = false;
  const faulted = (base: FilePort): FilePort => ({
    read: (name) => base.read(name),
    list: (name) => base.list(name),
    remove: (name) => base.remove(name),
    async write(name, text) {
      if (armed && name === 'save_tx_state.json') {
        armed = false;
        throw new Error('injected: ordinary commit marker rejected');
      }
      await base.write(name, text);
    },
  });
  const { env } = await appWith(timers, faulted);
  t.after(() => env.dispose());
  timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  armed = true;
  // Freeze through a normal command commit.
  const blocked = await env.send({ type: 'START_FISHING' });
  assert.equal(blocked.ok, false, JSON.stringify(blocked));
  assert.equal(env.app.read.persistence().status, 'FROZEN');
  env.clock.advance(200_000);
  timers.runDelay(200_000);
  await flush(3);
  assert.equal(env.app.read.persistence().status, 'FROZEN', 'no terminal is written while storage is frozen');
  const recovered = await env.app.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'RECOVERED_VALID', JSON.stringify(recovered));
  assert.equal(env.app.read.adStatus()?.status, 'FAILED');
  assert.equal(env.app.read.adStatus()?.failureCode, 'AD_EXPIRED');
});

test('R2-07 LAUNCH: an SDK launch after the original expiry never reopens the window', async t => {
  const timers = new ReplayTimers();
  const { env } = await appWith(timers);
  t.after(() => env.dispose());
  const request = (await env.newest())!.ads.request!;
  // The launch task is delayed until after the request expired.
  env.clock.advance(request.expiresAt - env.clock.wallNowMs() + 1);
  timers.runDelay(0);
  await flush();
  assert.equal(env.ad.targets.length, 1, 'the delayed launch still reaches the platform once');
  const shown = (await env.newest())!.ads.request!;
  assert.equal(shown.expiresAt, request.expiresAt, 'the formal window is never extended');
  assert.ok((await env.app.tick()).ok);
  assert.equal(env.app.read.adStatus()?.status, 'FAILED');
  assert.equal(env.app.read.adStatus()?.failureCode, 'AD_EXPIRED');
});

test('R2-07 DELETE: a deleted and recreated generation ignores the old watchdog generation', async t => {
  const timers = new ReplayTimers();
  const { env } = await appWith(timers);
  t.after(() => env.dispose());
  timers.runDelay(0);
  await flush();
  const watchdog = timers.watchdog();
  const challenge = await env.app.requestDelete();
  assert.ok(challenge.ok, JSON.stringify(challenge));
  const confirmed = await env.app.confirmDelete(challenge.data.token);
  assert.ok(confirmed.ok, JSON.stringify(confirmed));
  assert.equal(env.app.read.persistence().status, 'DELETED');
  timers.replay(watchdog);
  await flush(3);
  assert.equal(env.app.read.adStatus(), undefined, 'the deleted generation has no advertising state');
  const recreated = await env.app.startNewGame();
  assert.ok(recreated.ok, JSON.stringify(recreated));
  assert.equal(env.app.read.adStatus(), undefined);
  timers.runDelay(0);
  await flush(2);
  assert.equal(env.app.read.persistence().status, 'READY');
  const fresh = await env.begin({ kind: 'SPEED' });
  assert.ok(fresh.ok, JSON.stringify(fresh));
  assert.notEqual(fresh.data.adRequestId, undefined);
  console.log('R2-07 DELETE', JSON.stringify({ status: env.app.read.adStatus()?.status }));
});

void FakeTimers;
void FakeClock;
