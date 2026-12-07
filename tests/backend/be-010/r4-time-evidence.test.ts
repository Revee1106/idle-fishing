import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import type { FilePort, GameState } from '@idle-fishing/contracts';
import { slots, transactionPath } from '../../../packages/game-application/src/save-format.ts';
import { appHarness, commandConfig, FakeAdProvider, validStateLoad } from '../be-008/fixtures.ts';
import { openNodeStore } from '../be-009/node-store.ts';
import { attachReport, FakeLifecycle, makeR2Env, type R2Env } from './r2-fixtures.ts';

const cfg = commandConfig(raw => { raw.persistence.autoSaveIntervalMs = 1; });
type Entry = 'direct' | 'provider';

async function setup(t: TestContext, entry: Entry, gold = false) {
  const dir = await mkdtemp(join(tmpdir(), 'idle-fishing-be010-r4-'));
  const store = await openNodeStore(dir);
  const lifecycle = entry === 'provider' ? new FakeLifecycle() : undefined;
  let failMarker = false;
  let pause: ((state: GameState) => Promise<void>) | undefined;
  const physicalWrites: { status?: string; completedAt?: number; cursor: number; offline?: string }[] = [];
  const files: FilePort = {
    ...store.files,
    async write(name, text) {
      if (failMarker && name === transactionPath) {
        failMarker = false;
        throw new Error('R4 injected marker write failure');
      }
      const state: GameState | undefined = slots.some(slot => name === slot) ? JSON.parse(JSON.parse(text).payload) : undefined;
      if (state) await pause?.(state);
      await store.files.write(name, text);
      if (state) physicalWrites.push({
        status: state.ads.request?.status, completedAt: state.ads.request?.completedAt,
        cursor: state.cursorMs, offline: state.offline?.id,
      });
    },
  };
  let reportId = '';
  const env = await makeR2Env(cfg, {
    dir, files, ...(lifecycle ? { lifecycle } : {}),
    ...(gold ? { seed: { mutate: (state: GameState) => { reportId = attachReport(state, cfg).id; } } } : {}),
  });
  t.after(() => env.dispose());
  const begin = await env.begin(gold ? { kind: 'GOLD', reportId } : { kind: 'SPEED' });
  assert.ok(begin.ok, JSON.stringify(begin));
  env.timers.runDelay(0);
  assert.ok((await env.app.tick()).ok);
  const initial = (await env.newest())!;
  const request = initial.ads.request!;
  assert.equal(request.status, 'SHOWING');

  return {
    env, request, initial, physicalWrites,
    notify(event: 'HIDE' | 'SHOW') {
      console.log(JSON.stringify({ event, entry, mono: env.clock.mono, wall: env.clock.wall, request: request.id }));
      if (!lifecycle) return event === 'HIDE' ? env.app.onHide() : env.app.onShow();
      lifecycle.emit(event);
      return env.app.tick();
    },
    failWrite() { failMarker = true; },
    hold(when: (state: GameState) => boolean) {
      let arrived!: (state: GameState) => void;
      let release!: () => void;
      const reached = new Promise<GameState>(resolve => { arrived = resolve; });
      const gate = new Promise<void>(resolve => { release = resolve; });
      pause = async state => {
        if (!when(state)) return;
        pause = undefined;
        arrived(state);
        await gate;
      };
      t.after(release);
      return { reached, release };
    },
    deliver(kind: 'both' | 'mono' | 'wall' = 'both') {
      console.log(JSON.stringify({ event: 'RECEIPT', kind, mono: env.clock.mono, wall: env.clock.wall, request: request.id }));
      env.ad.emit(request.id, {
        result: 'COMPLETED',
        ...(kind === 'wall' ? {} : { receivedAtMonotonicMs: env.clock.mono }),
        ...(kind === 'mono' ? {} : { receivedAtWallMs: env.clock.wall }),
      });
    },
  };
}

type Scenario = Awaited<ReturnType<typeof setup>>;
async function check(w: Scenario, expected: number | 'AD_EXPIRED' | 'AD_TIME_UNVERIFIED' | 'AD_ABANDONED', app = w.env) {
  assert.ok((await app.app.tick()).ok);
  const records = await app.physical();
  const final = records[0]!.state;
  const request = final.ads.request!;
  const rewarded = typeof expected === 'number';
  const uses = final.ads.usedByDay[request.quotaDay]?.[request.quotaGroup] ?? 0;
  const awards = w.physicalWrites.filter((write, index, writes) =>
    write.status === 'REWARDED' && writes[index - 1]?.status !== 'REWARDED').length;
  const ledger = final.ledger.filter(entry => entry.reason === 'AD');
  console.log(JSON.stringify({
    request: request.id, expected, actual: request.completedAt ?? request.failureCode,
    cursor: final.cursorMs, status: request.status, uses, awards, ledger, records: records.map(({ slot, revision, epoch, state }) =>
      ({ slot, revision, epoch, cursor: state.cursorMs, request: state.ads.request, offline: state.offline?.id })),
  }));
  assert.equal(request.id, w.request.id);
  assert.equal(request.status, rewarded ? 'REWARDED' : 'FAILED');
  assert.equal(request.completedAt, rewarded ? expected : undefined);
  assert.equal(request.failureCode, rewarded ? undefined : expected);
  const gold = request.target.kind === 'GOLD';
  assert.equal(uses, rewarded && !gold ? 1 : 0);
  if (request.target.kind === 'GOLD') {
    assert.equal(final.reports[request.target.reportId]?.adClaimed, rewarded);
  }
  assert.equal(ledger.length, rewarded && gold ? 1 : 0);
  assert.equal(awards, rewarded ? 1 : 0);
  if (rewarded) {
    const completions = w.physicalWrites.filter(write => write.status === 'COMPLETED');
    assert.deepEqual(completions.map(write => write.completedAt), [expected]);
  }
  assert.equal(app.ad.targets.length, app === w.env ? 1 : 0);
  assert.equal(final.offline, undefined);
  const continued = await app.send({ type: 'START_FISHING' });
  assert.ok(continued.ok, JSON.stringify(continued));
  console.log(JSON.stringify({ event: 'BUSINESS_RESUMED', cursor: (await app.newest())!.cursorMs }));
}

for (const entry of ['direct', 'provider'] as const) {
  for (const caseName of ['sleep-mono', 'normal', 'bad-wall', 'reset', 'minus-one', 'exact', 'plus-one'] as const) {
    test(`R4 ${entry} backend ${caseName}`, { timeout: 15000 }, async t => {
      const w = await setup(t, entry);
      const { clock } = w.env;
      clock.advance(1_000);
      await w.notify('HIDE');
      const hidden = (await w.env.newest())!;
      assert.ok(hidden.offline);
      assert.equal(hidden.offline.startedAt, w.request.createdAt + 1_000);
      let expected: number | 'AD_TIME_UNVERIFIED' | 'AD_EXPIRED';
      switch (caseName) {
        case 'sleep-mono':
          clock.wall += 120_000;
          clock.mono += 200;
          w.deliver('mono');
          expected = 'AD_TIME_UNVERIFIED';
          break;
        case 'bad-wall':
          clock.wall -= cfg.persistence.clockToleranceMs + 1;
          w.deliver();
          clock.wall = w.request.createdAt + 1_000;
          expected = 'AD_TIME_UNVERIFIED';
          break;
        case 'reset':
          clock.wall += 5_000;
          clock.mono = 100;
          w.deliver();
          expected = w.request.createdAt + 6_000;
          break;
        default: {
          const elapsed = caseName === 'normal' ? 5_000 : 59_000 + (caseName === 'minus-one' ? -1 : caseName === 'plus-one' ? 1 : 0);
          clock.advance(elapsed);
          w.deliver();
          expected = caseName === 'plus-one' ? 'AD_EXPIRED' : clock.wall;
        }
      }
      await w.notify('SHOW');
      await check(w, expected);
    });
  }

  for (const badReceipt of [false, true]) {
    test(`R4 ${entry} failed HIDE, invalid and duplicate SHOW, badReceipt=${badReceipt}`, { timeout: 15000 }, async t => {
      const w = await setup(t, entry);
      const { clock } = w.env;
      const start = clock.wall;
      clock.wall -= cfg.persistence.clockToleranceMs + 1;
      await w.notify('HIDE');
      assert.equal((await w.env.newest())!.offline, undefined);
      await w.notify('SHOW');
      if (badReceipt) w.deliver('mono');
      clock.wall = start;
      clock.advance(5_000);
      await w.notify('SHOW');
      await w.notify('SHOW');
      clock.advance(500);
      if (!badReceipt) w.deliver();
      await check(w, badReceipt ? 'AD_TIME_UNVERIFIED' : clock.wall);
    });
  }

  test(`R4 ${entry} HIDE → SHOW → HIDE holds evidence across the interrupted restore`, { timeout: 15000 }, async t => {
    const w = await setup(t, entry);
    const { clock } = w.env;
    clock.advance(1_000);
    await w.notify('HIDE');
    clock.advance(500);
    await w.notify('HIDE');
    const hidden = (await w.env.newest())!;
    clock.advance(3_500);
    const gate = w.hold(state => state.offline?.target !== undefined);
    const showing = w.notify('SHOW');
    await gate.reached;
    clock.advance(1_000);
    const hiddenAgain = w.notify('HIDE');
    clock.advance(500);
    w.deliver();
    assert.equal((await w.env.newest())!.stateRevision, hidden.stateRevision);
    gate.release();
    await showing;
    await hiddenAgain;
    assert.equal((await w.env.newest())!.offline?.id, hidden.offline!.id);
    const resume = w.notify('SHOW');
    const duplicate = w.notify('SHOW');
    await Promise.all([resume, duplicate]);
    await check(w, clock.wall);
  });

  test(`R4 ${entry} failed HIDE write, SHOW, storage recovery and new receipt`, { timeout: 15000 }, async t => {
    const w = await setup(t, entry);
    const { clock } = w.env;
    clock.advance(1_000);
    w.failWrite();
    await w.notify('HIDE');
    assert.equal(w.env.app.read.persistence().status, 'FROZEN');
    assert.equal((await w.env.newest())!.offline, undefined);
    await w.notify('SHOW');
    const gate = w.hold(state => state.offline !== undefined);
    clock.advance(5_000);
    const recovery = w.env.app.recoverSave({ mode: 'STANDARD' });
    const candidate = await gate.reached;
    console.log(JSON.stringify({ event: 'SYNTHETIC_CANDIDATE', cursor: candidate.cursorMs, offline: candidate.offline }));
    clock.advance(500);
    w.deliver();
    gate.release();
    assert.equal((await recovery).outcome, 'RECOVERED_VALID');
    await check(w, clock.wall);
  });
}

for (const before of [true, false]) {
  test(`R4 gold ledger recovery across physical fault, registered before HIDE=${before}`, { timeout: 15000 }, async t => {
    const w = await setup(t, 'direct', true);
    const { clock } = w.env;
    clock.advance(1_000);
    const busy = w.hold(state => state.cursorMs > w.initial.cursorMs);
    const ticking = w.env.app.tick();
    await busy.reached;
    clock.advance(1_000);
    if (before) w.deliver();
    const hide = w.notify('HIDE');
    clock.advance(1_000);
    if (!before) w.deliver();
    const completedAt = clock.wall - (before ? 1_000 : 0);
    busy.release();
    await ticking;
    await hide;
    clock.advance(1_000);
    w.failWrite();
    assert.equal((await w.notify('SHOW')).ok, false);
    assert.equal(w.env.app.read.persistence().status, 'FROZEN');
    clock.advance(1_000);
    assert.equal((await w.env.app.recoverSave({ mode: 'STANDARD' })).outcome, 'RECOVERED_VALID');
    await check(w, completedAt);
  });
}

test('R4 cold startup loses memory evidence and ends the old live request', { timeout: 15000 }, async t => {
  const w = await setup(t, 'direct');
  await w.notify('HIDE');
  w.env.clock.advance(1_000);
  const cold: R2Env = await w.env.reopen();
  await check(w, 'AD_ABANDONED', cold);
});

test('R4 deletion and new generation isolate the old request and time base', { timeout: 15000 }, async t => {
  const w = await setup(t, 'direct');
  const oldIdentity = w.env.app.read.persistence();
  assert.equal(oldIdentity.status, 'READY');
  const challenge = await w.env.app.requestDelete();
  assert.ok(challenge.ok);
  assert.ok((await w.env.app.confirmDelete(challenge.data.token)).ok);
  w.env.clock.advance(5_000);
  assert.ok((await w.env.app.startNewGame()).ok);
  const fresh = await w.env.begin({ kind: 'SPEED' });
  assert.ok(fresh.ok);
  w.env.timers.runDelay(0);
  assert.ok((await w.env.app.tick()).ok);
  w.deliver();
  assert.ok((await w.env.app.tick()).ok);
  assert.equal((await w.env.newest())!.ads.request!.status, 'SHOWING');
  w.env.deliver(fresh.data.adRequestId!, 500);
  assert.ok((await w.env.app.tick()).ok);
  const disk = (await w.env.newest())!;
  assert.notEqual(disk.saveEpoch, oldIdentity.identity.epoch);
  assert.equal(disk.ads.request!.completedAt, w.env.clock.wall);
  assert.equal(disk.ads.request!.status, 'REWARDED');
  assert.equal(disk.ads.usedByDay[disk.ads.request!.quotaDay]?.SPEED, 1);
  assert.ok((await w.env.send({ type: 'START_FISHING' })).ok);
});

for (const realHide of [false, true]) {
  for (const offset of [-1, 0, 1]) {
    test(`R4 recovery report write realHide=${realHide} offset=${offset}`, { timeout: 15000 }, async t => {
      const w = await setup(t, 'direct');
      const { clock } = w.env;
      clock.advance(1_000);
      if (realHide) {
        assert.ok((await w.notify('HIDE')).ok);
      }
      clock.advance(1_000);
      w.failWrite();
      const failed = await (realHide ? w.notify('SHOW') : w.env.app.tick());
      assert.equal(failed.ok, false);
      assert.equal(w.env.app.read.persistence().status, 'FROZEN');

      clock.advance(57_000);
      const gate = w.hold(state => state.offline === undefined && Object.keys(state.reports).length > 0);
      const recovery = w.env.app.recoverSave({ mode: 'STANDARD' });
      const candidate = await gate.reached;
      assert.equal(candidate.ads.request!.status, 'SHOWING');
      const persisted = (await w.env.newest())!;
      assert.ok(persisted.offline);
      clock.advance(w.request.expiresAt + offset - clock.wall);
      w.deliver();
      clock.advance(100);
      console.log(JSON.stringify({
        event: 'REPORT_COMMIT_BARRIER', candidateCursor: candidate.cursorMs, persistedCursor: persisted.cursorMs,
        offline: persisted.offline.id, startedAt: persisted.offline.startedAt, realHide, offset,
        receiptLogical: w.request.expiresAt + offset,
      }));
      gate.release();
      assert.equal((await recovery).outcome, 'RECOVERED_VALID');
      await check(w, offset > 0 ? 'AD_EXPIRED' : w.request.expiresAt + offset);
    });
  }
}
for (const entry of ['direct', 'provider'] as const) {
  test(`R4 ${entry} second HIDE at final report commit retains the registered receipt`, { timeout: 15000 }, async t => {
    const w = await setup(t, entry);
    const { clock } = w.env;
    clock.advance(1_000);
    await w.notify('HIDE');
    clock.advance(1_000);
    const gate = w.hold(state => state.offline === undefined && Object.keys(state.reports).length > 0);
    const showing = w.notify('SHOW');
    const candidate = await gate.reached;
    clock.advance(500);
    const hiding = w.notify('HIDE');
    clock.advance(500);
    w.deliver();
    const received = clock.wall;
    console.log(JSON.stringify({ event: 'SECOND_HIDE_AT_REPORT', candidateCursor: candidate.cursorMs, received }));
    gate.release();
    await showing;
    await hiding;
    assert.equal((await w.env.newest())!.ads.request!.status, 'SHOWING', 'a newer HIDE defers settlement');
    clock.advance(1_000);
    await w.notify('SHOW');
    await check(w, received);
  });
}

test('R4 custom save port: cold historical cursor cannot seed a new ad clock away from the real sample', async () => {
  const ad = new FakeAdProvider();
  const { app, clock, timers, save } = appHarness(cfg, { ad, load: validStateLoad(cfg) });
  clock.advance(59_000);
  assert.ok((await app.initialize()).ok);
  const meta = app.read.commandMetadata();
  const created = await app.dispatch({
    seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'BEGIN_AD', target: { kind: 'SPEED' } },
  });
  assert.ok(created.ok);
  timers.runDelay(0);
  assert.ok((await app.tick()).ok);
  const request = save.committed!.state.ads.request!;
  assert.equal(request.status, 'SHOWING');
  clock.advance(1_001);
  assert.equal(clock.wall, request.expiresAt + 1);
  ad.emit(request.id, { result: 'COMPLETED', receivedAtMonotonicMs: clock.mono, receivedAtWallMs: clock.wall });
  assert.ok((await app.tick()).ok);
  const final = save.committed!.state;
  assert.equal(final.ads.request!.status, 'FAILED');
  assert.equal(final.ads.request!.failureCode, 'AD_TIME_UNVERIFIED');
  assert.equal(final.ads.request!.completedAt, undefined);
  assert.equal(final.ads.usedByDay[request.quotaDay]?.SPEED, undefined);
});
