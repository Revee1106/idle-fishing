/**
 * IF-WX-PLAYABLE-V1 session module tests (WX-09 coverage for private port, lock,
 * identity, clock and real BE-009 three-slot readback/failure semantics).
 *
 * Run from repo root: node --test tests/frontend/if-wx-playable-v1/*.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { SessionFilePort } from '../../../apps/game-client/wx-v1-dev/SessionFilePort.ts';
import { SessionLock } from '../../../apps/game-client/wx-v1-dev/SessionLock.ts';
import { SessionIdentity, WX_V1_SESSION_DOMAIN_PREFIX } from '../../../apps/game-client/wx-v1-dev/SessionIdentity.ts';
import { SessionClock } from '../../../apps/game-client/wx-v1-dev/SessionClock.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// ---------------------------------------------------------------------------
// SessionFilePort
// ---------------------------------------------------------------------------

test('WX-09 SessionFilePort: real in-memory read/write/readback/remove/list semantics', async () => {
  const port = new SessionFilePort({ sessionId: 'session-alpha' });
  assert.equal(await port.read('save_slot_0.json'), null);
  assert.deepEqual(await port.list(''), []);
  assert.deepEqual(await port.list('.'), []);

  await port.write('save_slot_0.json', '{"a":1}');
  assert.equal(await port.read('save_slot_0.json'), '{"a":1}');
  await port.write('save_slot_1.json', '{"b":2}');
  await port.write('save_slot_0.json', '{"a":3}');
  assert.equal(await port.read('save_slot_0.json'), '{"a":3}');
  assert.deepEqual(await port.list(''), ['save_slot_0.json', 'save_slot_1.json']);

  await port.remove('save_slot_1.json');
  assert.equal(await port.read('save_slot_1.json'), null);
  await port.remove('does_not_exist.json');
  assert.deepEqual(await port.list(''), ['save_slot_0.json']);

  const stats = port.getStats();
  assert.equal(stats.sessionId, 'session-alpha');
  assert.equal(stats.disposed, false);
  assert.equal(stats.fileCount, 1);
  assert.ok(stats.writes >= 3);
  assert.ok(stats.reads >= 3);
  assert.ok(stats.removes >= 2);
  assert.ok(stats.lists >= 3);
});

test('WX-09 SessionFilePort: invalid paths/dirs/text and disposed operations are rejected', async () => {
  const port = new SessionFilePort({ sessionId: 'session-reject' });
  for (const bad of ['', '.', '..', '../x', 'a/b', 'a\\b', 'bad name', 'x..y', 'name/']) {
    await assert.rejects(() => port.read(bad), /SESSION_FILE_PORT_INVALID_PATH/);
    await assert.rejects(() => port.write(bad, 'x'), /SESSION_FILE_PORT_INVALID_PATH/);
    await assert.rejects(() => port.remove(bad), /SESSION_FILE_PORT_INVALID_PATH/);
  }
  await assert.rejects(() => port.write('ok.json', 123), /SESSION_FILE_PORT_INVALID_TEXT/);
  await assert.rejects(() => port.list('subdir'), /SESSION_FILE_PORT_INVALID_LIST_DIR/);
  assert.equal((await port.list('')).length, 0, 'rejected writes must not mutate storage');

  await port.write('save_slot_0.json', 'kept');
  assert.equal((await port.list('')).length, 1);
  port.dispose();
  assert.equal(port.isDisposed(), true);
  assert.equal(port.getStats().fileCount, 0);
  await assert.rejects(() => port.read('save_slot_0.json'), /SESSION_FILE_PORT_DISPOSED:read/);
  await assert.rejects(() => port.write('save_slot_0.json', 'x'), /SESSION_FILE_PORT_DISPOSED:write/);
  await assert.rejects(() => port.remove('save_slot_0.json'), /SESSION_FILE_PORT_DISPOSED:remove/);
  await assert.rejects(() => port.list(''), /SESSION_FILE_PORT_DISPOSED:list/);
});

test('WX-09 SessionFilePort: sessions are mutually invisible and never shared', async () => {
  const a = new SessionFilePort({ sessionId: 'session-A' });
  const b = new SessionFilePort({ sessionId: 'session-B' });
  await a.write('save_slot_0.json', 'secret-A');
  assert.equal(await b.read('save_slot_0.json'), null);
  assert.deepEqual(await b.list(''), []);
  await b.write('save_slot_0.json', 'secret-B');
  assert.equal(await a.read('save_slot_0.json'), 'secret-A');
  assert.equal(await b.read('save_slot_0.json'), 'secret-B');
  a.dispose();
  assert.equal(await b.read('save_slot_0.json'), 'secret-B', 'disposing one session must not affect another');
  assert.throws(() => new SessionFilePort({ sessionId: '' }), /SESSION_FILE_PORT_SESSION_ID_REQUIRED/);
});

// ---------------------------------------------------------------------------
// SessionLock
// ---------------------------------------------------------------------------

test('WX-09 SessionLock: true serial exclusive execution, FIFO queue, contention stats', async () => {
  const lock = new SessionLock({ sessionId: 'lock-session' });
  const events = [];
  const gate = deferred();

  const first = lock.run('wxv1dev.test', async () => {
    events.push('a-start');
    await gate.promise;
    events.push('a-end');
    return 'A';
  });
  const second = lock.run('wxv1dev.test', async () => {
    events.push('b-start');
    return 'B';
  });
  const third = lock.run('wxv1dev.test', async () => {
    events.push('c-start');
    return 'C';
  });

  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(events, ['a-start'], 'contenders must not enter before the exclusive holder finishes');
  const mid = lock.getStats();
  assert.equal(mid.activeRuns, 1);
  assert.equal(mid.maxConcurrentActive, 1);
  assert.equal(mid.pendingWaiters, 2);
  assert.ok(mid.contentions >= 2);

  gate.resolve();
  assert.deepEqual(await Promise.all([first, second, third]), ['A', 'B', 'C']);
  assert.deepEqual(events, ['a-start', 'a-end', 'b-start', 'c-start']);
  const end = lock.getStats();
  assert.equal(end.activeRuns, 0);
  assert.equal(end.maxConcurrentActive, 1);
  assert.equal(end.completedRuns, 3);
  assert.equal(end.failedRuns, 0);
  assert.equal(end.pendingWaiters, 0);
  assert.equal(end.domains['wxv1dev.test'].totalRuns, 3);
});

test('WX-09 SessionLock: rejection and synchronous throw release the lock', async () => {
  const lock = new SessionLock();
  const order = [];
  const failing = lock.run('d', async () => {
    order.push('fail-start');
    throw new Error('boom');
  });
  const syncThrow = lock.run('d', () => {
    order.push('sync-throw');
    throw new Error('sync-boom');
  });
  const after = lock.run('d', async () => {
    order.push('ok');
    return 42;
  });
  await assert.rejects(() => failing, /boom/);
  await assert.rejects(() => syncThrow, /sync-boom/);
  assert.equal(await after, 42);
  assert.deepEqual(order, ['fail-start', 'sync-throw', 'ok']);
  const stats = lock.getStats();
  assert.equal(stats.failedRuns, 2);
  assert.equal(stats.completedRuns, 1);
  assert.equal(stats.activeRuns, 0);
  await assert.rejects(() => lock.run('', async () => 1), /SESSION_LOCK_INVALID_DOMAIN/);
  await assert.rejects(() => lock.run('d', null), /SESSION_LOCK_INVALID_TASK/);
});

test('WX-09 SessionLock: separate sessions/locks never share exclusion and dispose rejects queued work', async () => {
  const lockA = new SessionLock({ sessionId: 'A' });
  const lockB = new SessionLock({ sessionId: 'B' });
  const gate = deferred();
  const held = lockA.run('shared-domain-name', async () => {
    await gate.promise;
    return 'held';
  });
  // Same domain name on another session lock must NOT be blocked by session A.
  assert.equal(await lockB.run('shared-domain-name', async () => 'independent'), 'independent');

  const queued = lockA.run('shared-domain-name', async () => 'queued');
  let queuedRejected = false;
  const queuedResult = queued.then(
    () => 'resolved',
    (err) => {
      queuedRejected = /SESSION_LOCK_DISPOSED/.test(String(err));
      return 'rejected';
    }
  );
  lockA.dispose();
  await assert.rejects(() => lockA.run('shared-domain-name', async () => 'late'), /SESSION_LOCK_DISPOSED/);
  gate.resolve();
  assert.equal(await held, 'held');
  assert.equal(await queuedResult, 'rejected');
  assert.equal(queuedRejected, true);
});

// ---------------------------------------------------------------------------
// SessionIdentity
// ---------------------------------------------------------------------------

test('WX-09 SessionIdentity: unique session domain, unique IDs and non-fixed normal random seeds', () => {
  const a = new SessionIdentity();
  const b = new SessionIdentity();
  assert.match(a.sessionId, UUID_RE);
  assert.match(b.sessionId, UUID_RE);
  assert.notEqual(a.sessionId, b.sessionId);
  assert.ok(a.sessionDomain.startsWith(WX_V1_SESSION_DOMAIN_PREFIX));
  assert.match(a.sessionDomain, /^[A-Za-z0-9._-]+$/);
  assert.notEqual(a.sessionDomain, b.sessionDomain);
  for (const oldDomain of ['prod.wechat.main', 'prod.web.main', 'dev.fe003.web.persistent', 'idle_fishing_fe003_dev_v1']) {
    assert.notEqual(a.sessionDomain, oldDomain);
  }
  assert.ok(['crypto.getRandomValues', 'wx.getRandomValues', 'math.random.fallback'].includes(a.entropySource));

  const ids = new Set();
  const seeds = new Set();
  for (let i = 0; i < 128; i += 1) {
    const id = a.newId();
    assert.match(id, UUID_RE);
    ids.add(id);
    const seed = a.seed32();
    assert.ok(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff);
    seeds.add(seed);
  }
  assert.equal(ids.size, 128, 'IDs must be unique');
  assert.ok(seeds.size > 1, 'seed32 must not be a fixed value');

  const injected = new SessionIdentity({ byteSource: (n) => new Uint8Array(n).fill(7) });
  assert.equal(injected.entropySource, 'injected');
  assert.equal(injected.seed32(), 0x07070707);
  assert.match(injected.newId(), UUID_RE);
  assert.throws(
    () => new SessionIdentity({ byteSource: () => new Uint8Array(2) }),
    /SESSION_IDENTITY_ENTROPY_UNAVAILABLE/
  );
});

// ---------------------------------------------------------------------------
// SessionClock
// ---------------------------------------------------------------------------

function makeClockHarness({ perfScale = 1, perfName = 'performance.now', startWall = 1_700_000_000_000, startPerf = 1000 } = {}) {
  let wall = startWall;
  let perf = startPerf;
  const perfSource = { name: perfName, now: () => perf };
  const sleep = async (ms) => {
    wall += ms;
    perf += ms * perfScale;
  };
  return {
    wallNow: () => wall,
    perfSource,
    sleep,
    advance(ms, perfScaleOverride = perfScale) {
      wall += ms;
      perf += ms * perfScaleOverride;
    },
    setPerf(v) {
      perf = v;
    },
    setWall(v) {
      wall = v;
    },
  };
}

test('WX-09 SessionClock: calibrates ms and us units by real elapsed-time cross-check', async () => {
  const hMs = makeClockHarness({ perfScale: 1 });
  const msClock = await SessionClock.calibrate({ wallNow: hMs.wallNow, perfSource: hMs.perfSource, sleep: hMs.sleep });
  const msReport = msClock.getCalibrationReport();
  assert.equal(msReport.ok, true);
  assert.equal(msReport.status, 'CALIBRATED');
  assert.equal(msReport.unit, 'ms');
  assert.equal(msReport.divider, 1);
  assert.equal(msClock.monotonicSupported, true);
  assert.equal(msReport.elapsedWallMs, 180);
  assert.equal(msReport.elapsedPerfNormalizedMs, 180);
  const m0 = msClock.monotonicNowMs();
  hMs.advance(50, 1);
  assert.equal(msClock.monotonicNowMs() - m0, 50);

  const hUs = makeClockHarness({ perfScale: 1000, perfName: 'wx.getPerformance' });
  const usClock = await SessionClock.calibrate({ wallNow: hUs.wallNow, perfSource: hUs.perfSource, sleep: hUs.sleep });
  const usReport = usClock.getCalibrationReport();
  assert.equal(usReport.ok, true);
  assert.equal(usReport.status, 'CALIBRATED');
  assert.equal(usReport.unit, 'us');
  assert.equal(usReport.divider, 1000);
  assert.equal(usReport.elapsedPerfNormalizedMs, 180);
  const u0 = usClock.monotonicNowMs();
  hUs.advance(80, 1000);
  assert.equal(usClock.monotonicNowMs() - u0, 80);
  assert.match(usClock.monotonicSource, /wx\.getPerformance:us->ms/);
});

test('WX-09 SessionClock: rejects unavailable/non-monotonic/ambiguous/static counters and never falls back to wall clock', async () => {
  const unavailable = await SessionClock.calibrate({ wallNow: () => 1000, perfSource: null, sleep: async () => {} });
  assert.equal(unavailable.getCalibrationReport().ok, false);
  assert.equal(unavailable.getCalibrationReport().status, 'PERF_UNAVAILABLE');
  assert.equal(unavailable.monotonicSupported, false);
  let wallNow = 1000;
  const unavailable2 = await SessionClock.calibrate({
    wallNow: () => (wallNow += 1000),
    perfSource: null,
    sleep: async () => {},
  });
  assert.equal(unavailable2.monotonicNowMs(), 0, 'must NOT return wall clock as monotonic');
  assert.equal(unavailable2.monotonicSupported, false);

  // Non-monotonic perf during calibration.
  let idx = 0;
  const seq = [500, 400, 900];
  let wall = 2000;
  const nonMono = await SessionClock.calibrate({
    wallNow: () => wall,
    perfSource: { name: 'performance.now', now: () => seq[Math.min(idx++, seq.length - 1)] },
    sleep: async () => {
      wall += 100;
    },
    samples: 3,
    sampleIntervalMs: 100,
  });
  assert.equal(nonMono.getCalibrationReport().ok, false);
  assert.equal(nonMono.getCalibrationReport().status, 'NON_MONOTONIC');
  assert.equal(nonMono.monotonicSupported, false);

  // Perf counter never advances.
  const staticPerf = await SessionClock.calibrate({
    wallNow: (() => {
      let w = 5000;
      return () => (w += 100);
    })(),
    perfSource: { name: 'performance.now', now: () => 1234 },
    sleep: async () => {},
    samples: 3,
    sampleIntervalMs: 100,
  });
  assert.equal(staticPerf.getCalibrationReport().ok, false);
  assert.equal(staticPerf.getCalibrationReport().status, 'PERF_INVALID');

  // Ambiguous unit ratio (neither ms nor us).
  const hAmbig = makeClockHarness({ perfScale: 10 });
  const ambiguous = await SessionClock.calibrate({ wallNow: hAmbig.wallNow, perfSource: hAmbig.perfSource, sleep: hAmbig.sleep });
  assert.equal(ambiguous.getCalibrationReport().ok, false);
  assert.equal(ambiguous.getCalibrationReport().status, 'UNIT_UNCERTAIN');

  // Sleep does not advance elapsed wall time.
  const tooShort = await SessionClock.calibrate({
    wallNow: () => 7777,
    perfSource: { name: 'performance.now', now: () => 7777 },
    sleep: async () => {},
    samples: 3,
    sampleIntervalMs: 50,
  });
  assert.equal(tooShort.getCalibrationReport().ok, false);
  assert.equal(tooShort.getCalibrationReport().status, 'ELAPSED_TOO_SHORT');
});

test('WX-09 SessionClock: runtime perf regression/throw disables monotonic clock (fail closed)', async () => {
  const h = makeClockHarness({ perfScale: 1 });
  const clock = await SessionClock.calibrate({ wallNow: h.wallNow, perfSource: h.perfSource, sleep: h.sleep });
  assert.equal(clock.monotonicSupported, true);
  const before = clock.monotonicNowMs();
  h.advance(100, 1);
  assert.equal(clock.monotonicNowMs(), before + 100);
  const lastGood = clock.monotonicNowMs();

  h.setPerf(h.perfSource.now() - 5);
  const duringRegression = clock.monotonicNowMs();
  assert.equal(duringRegression, lastGood, 'regressed perf reading must not advance or fall back to wall');
  assert.equal(clock.monotonicSupported, false);
  assert.equal(clock.getRuntimeAnomalies()[0].code, 'NON_MONOTONIC_RUNTIME');

  h.advance(10_000, 1);
  assert.equal(clock.monotonicNowMs(), lastGood, 'once anomalous, monotonic clock stays stopped');

  const h2 = makeClockHarness({ perfScale: 1 });
  const clock2 = await SessionClock.calibrate({ wallNow: h2.wallNow, perfSource: h2.perfSource, sleep: h2.sleep });
  assert.equal(clock2.monotonicSupported, true);
  h2.perfSource.now = () => {
    throw new Error('perf-failure');
  };
  clock2.monotonicNowMs();
  assert.equal(clock2.monotonicSupported, false);
  assert.equal(clock2.getRuntimeAnomalies()[0].code, 'PERF_THROW');
});

// ---------------------------------------------------------------------------
// Real BE-009 ThreeSlotSaveRepository integration (three-slot readback/failure semantics)
// ---------------------------------------------------------------------------

test('WX-09 real BE-009 ThreeSlotSaveRepository uses private port + shared lock with read-back and failure rejection', async () => {
  const runtimeEntry = path.join(
    repoRoot,
    'apps/game-client/assets/scripts/runtime-dist/game-application/dist/cocos/index.mjs'
  );
  assert.ok(
    fs.existsSync(runtimeEntry),
    'BE-009 runtime-dist missing; run apps/game-client/scripts/sync-be009-runtime.mjs before tests'
  );
  const runtime = await import(pathToFileURL(runtimeEntry).href);
  assert.equal(typeof runtime.ThreeSlotSaveRepository, 'function');

  const stubVersions = { current: () => ({}), get: () => undefined, getManifest: () => undefined };
  const port = new SessionFilePort({ sessionId: 'be009-session' });
  const lock = new SessionLock({ sessionId: 'be009-session' });
  let seq = 0;
  const repo = new runtime.ThreeSlotSaveRepository({
    domain: 'wxv1dev.test-domain',
    files: port,
    lock,
    versions: stubVersions,
    newId: () => `test-id-${(seq += 1)}`,
    usage: 'RELEASE',
  });

  const res = await repo.beginEpoch('epoch-test-1');
  assert.equal(res.ok, true);
  const names = await port.list('');
  assert.ok(names.includes('save_generation.json'), 'BE-009 generation metadata written through private port');
  const stats = port.getStats();
  assert.ok(stats.writes >= 1);
  assert.ok(stats.reads >= 2, 'read-back after write must have occurred');
  const lockStats = lock.getStats();
  assert.equal(lockStats.totalRuns, 1);
  assert.equal(lockStats.activeRuns, 0);
  assert.equal(lockStats.maxConcurrentActive, 1);

  // Failure semantics: a write that silently does not persist must fail BE-009 read-back.
  const badPort = new SessionFilePort({ sessionId: 'be009-session-fail' });
  badPort.write = async () => {};
  const badLock = new SessionLock({ sessionId: 'be009-session-fail' });
  const badRepo = new runtime.ThreeSlotSaveRepository({
    domain: 'wxv1dev.test-domain',
    files: badPort,
    lock: badLock,
    versions: stubVersions,
    newId: () => `test-id-bad-${(seq += 1)}`,
    usage: 'RELEASE',
  });
  const badRes = await badRepo.beginEpoch('epoch-test-2');
  assert.equal(badRes.ok, false, 'silent write loss must be rejected by read-back');
  assert.equal(badLock.getStats().activeRuns, 0, 'lock must be released after rejected operation');

  // Failure semantics: missing lock must fail closed (LOCK_UNAVAILABLE), never use an empty lock.
  const noLockRepo = new runtime.ThreeSlotSaveRepository({
    domain: 'wxv1dev.test-domain',
    files: new SessionFilePort({ sessionId: 'be009-session-nolock' }),
    versions: stubVersions,
    newId: () => `test-id-nolock-${(seq += 1)}`,
    usage: 'RELEASE',
  });
  const noLockRes = await noLockRepo.beginEpoch('epoch-test-3');
  assert.equal(noLockRes.ok, false);
});
