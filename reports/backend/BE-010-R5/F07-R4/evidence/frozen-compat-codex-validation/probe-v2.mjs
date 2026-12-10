// Run: node --test ./output/probe.mjs (from isolated root).
import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, cp } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createProductionFishingEngine } from '../be010-r4/packages/game-core/src/engine/index.ts';
import { createPersistentGameApplication, ThreeSlotSaveRepository } from '../be010-r4/packages/game-application/src/index.ts';
import { slots, generationPath, historyPath, transactionPath, parseHistory, parseTransaction, decodeSlot } from '../be010-r4/packages/game-application/src/save-format.ts';
import { FakeClock, FakeAdProvider, FakeTimers, commandConfig, adSupplyConfig } from '../be010-r4/tests/backend/be-008/fixtures.ts';
import { openNodeStore } from '../be010-r4/tests/backend/be-009/node-store.ts';
import { FakeLifecycle, versionResolver, flush, adVerifier } from '../be010-r4/tests/backend/be-010/r2-fixtures.ts';
import { release } from '../be010-r4/tests/backend/be-003/fixtures.ts';
import { baseRaw } from '../be010-r4/tests/backend/be-007/fixtures.ts';

const output = fileURLToPath(new URL('./run-02/', import.meta.url));
const config = commandConfig();
const start = config.world.anchorRealMs;
const domain = 'fc-probe';
const usage = 'AUTOMATED_TEST';
const core = createProductionFishingEngine();
const names = [generationPath, historyPath, transactionPath, ...slots];

function ok(result) {
  assert.ok(result.ok, JSON.stringify(result));
  return result.data;
}

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

async function hit(signal) {
  let timer;
  try {
    await Promise.race([
      signal.promise,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('barrier not reached')), 30_000); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const reports = state => Object.values(state.reports);
const lockFields = off => [off.id, off.target, off.allowanceMs, off.deadline, off.startedAt, off.extensionMs];
const personal = s => ({ gold: s.gold, xp: s.xp, level: s.level, inventory: s.inventory, stats: s.stats,
  fishing: s.fishing, nextObjectSeq: s.nextObjectSeq, reports: s.reports });

async function createKit(label, options = {}) {
  const path = options.path ?? join(output, '..', '..', 'probe-saves-v2', label);
  const store = await openNodeStore(path);
  const cfg = options.config ?? config;
  const versions = options.versions ?? versionResolver(cfg);
  const clock = options.clock ?? new FakeClock(cfg.world.anchorRealMs);
  const ad = new FakeAdProvider();
  const timers = new FakeTimers();
  const hooks = {};
  const timeline = [];
  const files = {
    ...store.files,
    async write(name, raw) {
      const slot = slots.includes(name);
      const envelope = slot ? JSON.parse(raw) : null;
      const candidate = envelope ? JSON.parse(envelope.payload) : null;
      const entry = { type: 'write', name, revision: envelope?.revision, cursor: candidate?.cursorMs,
        offline: candidate?.offline, reportIds: candidate && Object.keys(candidate.reports),
        adStatus: candidate?.ads.request?.status, config: candidate?.version.configVersion };
      timeline.push({ ...entry, at: 'enter' });
      await hooks.beforeWrite?.(name, raw, candidate);
      await store.files.write(name, raw);
      timeline.push({ ...entry, at: 'written' });
      await hooks.afterWrite?.(name, raw, candidate);
    },
    async remove(name) {
      await store.files.remove(name);
      timeline.push({ type: 'remove', name });
    },
  };
  const engine = {
    ...core,
    advanceUntil(state, target, ctx) {
      hooks.beforeAdvance?.(state, target, ctx);
      const result = core.advanceUntil(state, target, ctx);
      if (result.ok && ctx.mode !== 'ONLINE') {
        timeline.push({ type: 'advance', mode: ctx.mode, from: state.cursorMs, to: result.data.state.cursorMs,
          target, inputs: { offline: state.offline, personal: personal(state), rng: state.rng },
          outputs: { offline: result.data.state.offline, personal: personal(result.data.state), rng: result.data.state.rng } });
      }
      return result;
    },
  };
  const lifecycle = options.provider ? new FakeLifecycle() : undefined;
  const app = createPersistentGameApplication({
    versions, engine, storage: { files, lock: store.lock }, storageDomain: domain,
    identity: { newId: randomUUID, seed32: () => 89 }, clock, ad, timers, usage,
    ...(lifecycle ? { lifecycle } : {}),
  });
  const kit = { label, path, app, ad, timers, cfg, versions, files, clock, hooks, timeline,
    repo: () => new ThreeSlotSaveRepository({ domain, files, lock: store.lock, versions, newId: randomUUID,
      usage, adRewardVerifier: adVerifier(versions, usage) }),
    advance(ms) { clock.advance(ms); timeline.push({type:'clock', wall:clock.wallNowMs(), mono:clock.monotonicNowMs()}); },
    notify(event) {
      timeline.push({ type: 'notify', event, wall: clock.wallNowMs(), state: app.read.commandMetadata().runState });
      if (lifecycle) { lifecycle.emit(event); return undefined; }
      return event === 'HIDE' ? app.onHide() : app.onShow();
    },
    async send(command) {
      const m = app.read.commandMetadata();
      return app.dispatch({ seq: m.nextSeq, expectedRevision: m.revision, command });
    },
    async snapshot(step, preserve = true) {
      const bytes = Object.fromEntries(await Promise.all(names.map(async name => {
        try { return [name, await readFile(join(path, name))]; }
        catch (e) { if (e.code !== 'ENOENT') throw e; return [name, null]; }
      })));
      const raw = name => bytes[name]?.toString('utf8') ?? null;
      const history = parseHistory(raw(historyPath), domain);
      const tx = parseTransaction(raw(transactionPath), domain);
      const records = slots.map((name, i) => decodeSlot(i, raw(name), versions, usage))
        .filter(s => s.kind === 'VALID');
      const confirmed = records.find(x => x.envelope.revision === history?.revision && x.envelope.sha256 === history.candidate);
      const candidate = records.find(x => x.envelope.revision === tx?.targetRevision && x.envelope.sha256 === tx.candidate);
      const digests = Object.fromEntries(names.map(n => [n, bytes[n] && hash(bytes[n])]));
      const summary = { history, tx, digests, candidateRevision: candidate?.envelope.revision,
        confirmedRevision: confirmed?.envelope.revision, runState: app.read.commandMetadata().runState };
      timeline.push({type:'snapshot',step,...summary});
      if (preserve) {
        const folder = join(output, 'physical', label, step);
        await mkdir(folder, { recursive: true });
        for (const [name, content] of Object.entries(bytes)) if (content) await writeFile(join(folder, name), content, { flag: 'wx' });
        await writeFile(join(folder, 'snapshot.json'), JSON.stringify(summary, null, 2), { flag: 'wx' });
      }
      return { ...summary, state: confirmed?.state, pending: candidate?.state };
    },
  };
  if (options.init !== false) ok(await app.initialize());
  return kit;
}

async function record(t, label, options) {
  const kit = await createKit(label, options);
  t.after(async () => {
    const folder = join(output, 'traces');
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, label + '.json'), JSON.stringify(kit.timeline, null, 2), {flag:'wx'});
  });
  return kit;
}

function finalCandidate(s) { return s && !s.offline && reports(s).length === 1; }
const mode = () => ({ mode: 'STANDARD' });

async function notifyAndWait(kit, event) {
  const pending = kit.notify(event);
  if (pending) ok(await pending);
  else {
    // tick is queued after the provider callback. An unchanged clock keeps it from advancing time.
    const sentinel = await kit.app.tick();
    if (event === 'SHOW') ok(sentinel);
    else assert.equal(sentinel.error?.code, 'NOT_RUNNING');
  }
}

async function offlineReport(kit, millis) {
  await notifyAndWait(kit, 'HIDE');
  kit.advance(millis);
  await notifyAndWait(kit, 'SHOW');
  return reports((await kit.snapshot('report-at-' + kit.clock.wallNowMs())).state).at(-1);
}

function assertSteps(steps, locked, endpoint, deadline) {
  let cursor = locked.startedAt;
  let latest;
  for (const step of steps) {
    const off = step.outputs.offline;
    assert.equal(step.from, cursor, 'no gap or overlap in committed engine slices');
    cursor = step.to;
    assert.deepEqual(lockFields(off), lockFields(locked), 'immutable lock and allowance');
    if (step.mode === 'OFFLINE') {
      assert.ok(step.to <= locked.target);
      assert.equal(off.settledUntil, step.to);
    } else {
      assert.equal(step.inputs.offline.acc.fishingMs, off.acc.fishingMs);
      assert.equal(step.inputs.offline.acc.pausedMs, off.acc.pausedMs);
      assert.deepEqual(step.inputs.personal, step.outputs.personal);
    }
    assert.equal(off.acc.fishingMs + off.acc.pausedMs, Math.min(cursor, locked.target) - locked.startedAt);
    assert.equal(off.acc.lostMs, Math.max(0, cursor - deadline));
    latest = off;
  }
  assert.equal(cursor, endpoint);
  return latest;
}

async function fishing(kit) {
  ok(await kit.send({ type: 'START_FISHING' }));
  ok(await kit.send({ type: 'SET_POLICIES', policies: {
    retain: [], sell: [{ id: 'sell.all', enabled: true, predicate: { type: 'WEIGHT', minG: 1 } }],
    overflow: 'STOP', replenish: { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'STOP' },
  } }));
}

async function beginAd(kit, target) {
  const id = ok(await kit.send({type:'BEGIN_AD', target})).adRequestId;
  kit.timers.runDelay(0);
  await flush();
  ok(await kit.app.tick());
  assert.equal(kit.app.read.adStatus().status, 'SHOWING');
  return id;
}

function emit(kit, id) {
  kit.ad.emit(id, { result: 'COMPLETED', receivedAtMonotonicMs: kit.clock.monotonicNowMs(), receivedAtWallMs: kit.clock.wallNowMs() });
}

async function pay(kit, target, offset = 100) {
  const id = await beginAd(kit, target);
  kit.advance(offset);
  emit(kit, id);
  ok(await kit.app.tick());
  assert.equal(kit.app.read.adStatus().status, 'REWARDED');
  return id;
}

if (process.argv[2] === '--reopen') {
  const path = process.argv[3];
  const clock = new FakeClock(Number(process.argv[4]));
  const kit = await createKit('subprocess', { path, clock, init:false });
  const initialized = ok(await kit.app.initialize());
  const { state } = await kit.snapshot('child', false);
  console.log(JSON.stringify({ initialized, cursor: state.cursorMs, reports: reports(state).map(r => ({
    startedAt: r.startedAt, endedAt: r.endedAt, deadline: r.deadline, acc: r.acc,
  })), nextObjectSeq: state.nextObjectSeq }));
} else {
  await run();
}

async function run() {
  test('FC-T02/T05/T08: first SHOW lock, intermediate checkpoint, WORLD_ONLY interruption and resumed report', {timeout:90_000}, async t => {
    const kit = await record(t, 'locked-tail', { config:commandConfig(raw => {raw.persistence.checkpointMaxNodes = 1;}) });
    await fishing(kit);
    await notifyAndWait(kit, 'HIDE');
    const initial = (await kit.snapshot('unlocked')).state.offline;
    assert.equal(initial.target, undefined);
    kit.advance(6_000);
    const entered = deferred();
    const release = deferred();
    kit.hooks.beforeWrite = async (_name, _raw, state) => {
      if (state?.offline?.settledUntil > initial.startedAt) { entered.resolve(); await release.promise; }
    };
    const show = kit.notify('SHOW');
    await hit(entered);
    const locked = (await kit.snapshot('locked-before-first-checkpoint')).state.offline;
    assert.deepEqual(lockFields(locked), [initial.id, start + 6_000, initial.allowanceMs, initial.deadline, initial.startedAt, initial.extensionMs]);
    assert.equal(locked.settledUntil, start);
    assert.ok(kit.timeline.find(e => e.type === 'advance' && e.to < locked.target));
    const hide = kit.notify('HIDE');
    release.resolve();
    ok(await show);
    ok(await hide);
    const partial = (await kit.snapshot('locked-incomplete')).state;
    assert.ok(partial.cursorMs > start && partial.cursorMs < locked.target);
    assert.deepEqual(lockFields(partial.offline), lockFields(locked));

    kit.advance(9_000);
    let hideInWorld;
    kit.hooks.beforeWrite = undefined;
    kit.hooks.beforeAdvance = (_state, _target, ctx) => {
      if (ctx.mode === 'WORLD_ONLY' && !hideInWorld) hideInWorld = kit.notify('HIDE');
    };
    ok(await kit.notify('SHOW'));
    ok(await hideInWorld);
    const world = (await kit.snapshot('world-checkpoint')).state;
    assert.deepEqual(lockFields(world.offline), lockFields(locked));
    assert.equal(world.offline.settledUntil, locked.target);
    assert.ok(world.cursorMs > locked.target);
    assert.deepEqual(reports(world), []);
    kit.hooks.beforeAdvance = undefined;
    kit.advance(5_000);
    ok(await kit.notify('SHOW'));
    const done = (await kit.snapshot('published')).state;
    const [report] = reports(done);
    assert.equal(reports(done).length, 1);
    assert.equal(report.sessionId, initial.id);
    assert.equal(report.endedAt, start + 20_000);
    assert.equal(done.nextObjectSeq, world.nextObjectSeq);
    const steps = kit.timeline.filter(e => e.type === 'advance');
    const last = assertSteps(steps, locked, done.cursorMs, locked.deadline);
    assert.deepEqual(report.acc, last.acc);
    const lastSlot = kit.timeline.filter(e => e.type === 'write' && e.at === 'written' && e.offline).at(-1);
    assert.deepEqual(lastSlot.offline, last);
    const finalWorldStep = steps.at(-1);
    const { fishing: ignored, ...physicalPersonal } = personal(done);
    const { fishing: ignored2, reports: priorReports, ...enginePersonal } = finalWorldStep.outputs.personal;
    assert.deepEqual({ ...physicalPersonal, reports: priorReports }, { ...enginePersonal, reports: priorReports });
    assert.deepEqual(done.rng, finalWorldStep.outputs.rng);
    const mutations = [
      ['lock', rows => { rows[0].outputs.offline.target++; }],
      ['missing slice', rows => { rows.shift(); }],
      ['WORLD_ONLY pay', rows => { rows.find(e => e.mode === 'WORLD_ONLY').outputs.personal.gold = '999999'; }],
      ['allowance', rows => { rows[0].outputs.offline.allowanceMs++; }],
      ['accumulator', rows => { rows[0].outputs.offline.acc.pausedMs++; }],
      ['truncation', rows => { rows.pop(); }],
    ];
    for (const [name, alter] of mutations) {
      const rows = structuredClone(steps);
      alter(rows);
      assert.throws(() => assertSteps(rows, locked, done.cursorMs, locked.deadline), undefined, name);
      kit.timeline.push({type:'negative-control',name,result:'detected'});
    }
  });

  for (const variant of ['before','committed','failed','uncertain-written','uncertain-unwritten','provider','ad-inflight','migration-inflight']) {
    test('FC-T04 final IO: ' + variant, {timeout:90_000}, async t => {
      const profile = variant === 'migration-inflight';
      const targetConfig = profile && release(baseRaw(raw => { raw.version.configVersion = 'cfg.fc.probe'; }));
      const kit = await record(t, 'final-' + variant, { provider: variant === 'provider',
        ...(profile ? {versions:versionResolver(config,[targetConfig])} : {}) });
      const adId = variant === 'ad-inflight' ? await beginAd(kit, {kind:'SPEED'}) : null;
      await notifyAndWait(kit, 'HIDE');
      kit.advance(6_000);
      if (adId) emit(kit, adId);
      if (profile) kit.versions.setCurrent(targetConfig);
      const entered = deferred();
      const unblock = deferred();
      let duringHide;
      let fired = false;
      let sawCheckpoint = false;
      const failure = variant === 'failed' || variant.startsWith('uncertain-');
      const final = state => finalCandidate(state) && (!profile || state.version.configVersion === targetConfig.version.configVersion)
        && (!adId || state.ads.request?.status === 'COMPLETED');
      kit.hooks.beforeWrite = async (name, _r, state) => {
        if (fired) return;
        if (variant === 'before' && state?.offline?.settledUntil === start + 6_000) {
          sawCheckpoint = true; fired = true;
          entered.resolve(); await unblock.promise; return;
        }
        if (variant === 'failed' && sawCheckpoint && name === transactionPath) {
          fired = true; entered.resolve(); await unblock.promise; throw new Error('injected final marker failure');
        }
        if (!final(state)) return;
        fired = true;
        entered.resolve();
        await unblock.promise;
        if (variant === 'uncertain-unwritten') throw new Error('injected before final slot write');
      };
      kit.hooks.afterWrite = async (name, _raw, state) => {
        if (state?.offline?.settledUntil === start + 6_000) sawCheckpoint = true;
        if (variant === 'uncertain-written' && slots.includes(name) && final(state)) throw new Error('injected after real final slot write');
      };
      const show = kit.notify('SHOW');
      await hit(entered);
      try {
        const parked = await kit.snapshot('parked');
        if (adId || profile) assert.equal(reports(parked.state).length, 1);
        else assert.deepEqual(reports(parked.state), []);
        kit.advance(1_000);
        duringHide = kit.notify('HIDE');
        if (variant === 'provider') {
          kit.notify('SHOW'); kit.notify('HIDE'); kit.notify('SHOW'); kit.notify('HIDE');
        }
      } finally {
        unblock.resolve();
      }
      if (show) {
        const result = await show;
        kit.timeline.push({type:'show-return', result});
        if (failure) {
          assert.equal(result.ok, false);
          assert.equal(result.error.code, variant === 'failed' ? 'SAVE_IO' : 'SAVE_UNCERTAIN');
        } else ok(result);
      } else {
        // A direct duplicate HIDE queues a sentinel while leaving visibility hidden.
        await kit.app.onHide();
      }
      if (duringHide) await duringHide;
      kit.hooks.beforeWrite = undefined;
      kit.hooks.afterWrite = undefined;
      const after = await kit.snapshot('after-hide');
      if (variant === 'uncertain-written') {
        assert.equal(reports(after.pending).length, 1);
        assert.equal(reports(after.state).length, 0);
      }
      if (variant === 'uncertain-unwritten') {
        assert.ok(after.tx);
        assert.equal(after.pending, undefined);
        assert.equal(reports(after.state).length, 0);
      }
      if (variant === 'failed') {
        assert.equal(after.tx, null);
        assert.equal(reports(after.state).length, 0);
      }
      if (variant === 'before') assert.equal(reports(after.state).length, 0);
      if (failure) {
        assert.deepEqual(after.state.ads.usedByDay, {});
        const recovery = await kit.app.recoverSave(mode());
        kit.timeline.push({type:'recover-result',recovery});
        assert.equal(recovery.outcome, 'RECOVERED_VALID');
        const recovered = await kit.snapshot('after-recover');
        if (variant === 'uncertain-written') {
          assert.equal(recovered.runState, 'BACKGROUND');
          assert.equal(recovered.state.offline.startedAt, start + 6_000);
          assert.equal(recovered.state.offline.target, start + 7_000);
          assert.ok(recovered.state.offline.allowanceMs > 0);
          assert.notEqual(recovered.state.offline.id, reports(recovered.state)[0].sessionId);
          assert.equal(reports(recovered.state)[0].endedAt, start + 6_000);
          kit.timeline.push({type:'requirement-violation',id:'FC-T05',detail:'Same-process recovery opened a fresh allowance before online.'});
        }
      }
      if (!failure && variant !== 'before') {
        assert.equal(reports(after.state).length, 1);
        assert.equal(after.state.offline, undefined);
      }
      kit.advance(2_000);
      await notifyAndWait(kit, 'SHOW');
      const running = await kit.snapshot('next-show');
      assert.equal(reports(running.state).length, variant === 'uncertain-written' ? 2 : 1);
      assert.equal(running.runState, 'RUNNING');
      const [report] = reports(running.state);
      assert.equal(report.acc.pausedMs, 6_000);
      if (adId) {
        assert.equal(running.state.ads.request.status, 'REWARDED');
        assert.equal(running.state.ads.usedByDay[running.state.ads.quotaDay].SPEED, 1);
        emit(kit, adId);
        ok(await kit.app.tick());
        const same = (await kit.snapshot('ad-duplicate')).state;
        assert.deepEqual(same.ads.usedByDay, running.state.ads.usedByDay);
      }
      if (profile) assert.equal(running.state.version.configVersion, targetConfig.version.configVersion);
      kit.advance(200);
      await notifyAndWait(kit, 'HIDE');
      const newSession = (await kit.snapshot('after-online-new-hide')).state;
      assert.notEqual(newSession.offline.id, report.sessionId);
      assert.equal(BigInt(newSession.nextObjectSeq), BigInt(running.state.nextObjectSeq) + 1n);
      assert.deepEqual(newSession.reports, running.state.reports);
      if (variant === 'committed') {
        // A: confirmed report followed by HIDE during commit, still BACKGROUND.
        // B: same SHOW at the same timestamp, making the app RUNNING without a commit.
        assert.equal(after.runState, 'BACKGROUND');
        assert.equal(after.state.cursorMs, start + 6_000);
        const coldA = join(output, '..', '..', 'probe-saves-v2', 'restart-a');
        const coldB = join(output, '..', '..', 'probe-saves-v2', 'restart-b');
        const copy = async path => {
          await mkdir(path, {recursive:true});
          const source = join(output, 'physical', 'final-committed', 'after-hide');
          for (const name of names) if (after.digests[name]) await cp(join(source, name), join(path, name), {force:false,errorOnExist:true});
        };
        // Prove bytes equality against the observed online state before using the copies.
        assert.deepEqual(running.digests, after.digests);
        assert.equal(running.state.cursorMs, start + 6_000);
        kit.timeline.push({type:'requirement-violation',id:'FC-T05',detail:'The later SHOW did not persist WORLD_ONLY catch-up from 6000 to 9000.'});
        await copy(coldA); await copy(coldB);
        const reboot = path => spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--reopen', path, String(start + 15_000)], {encoding:'utf8',timeout:45_000});
        const a = reboot(coldA); const b = reboot(coldB);
        assert.equal(a.status, 0, a.stderr);
        assert.equal(b.status, 0, b.stderr);
        assert.equal(a.stdout, b.stdout);
        const rebooted = JSON.parse(a.stdout);
        assert.equal(rebooted.reports.length, 2);
        assert.equal(rebooted.reports[1].startedAt, start + 6_000);
        kit.timeline.push({type:'cold-restart',A:'report confirmed while BACKGROUND',B:'RUNNING with no persistent write',
          equalRawDigests:after.digests, nextShowWall:start+9_000, rebootWall:start+15_000, result:rebooted});
      }
    });
  }
}
