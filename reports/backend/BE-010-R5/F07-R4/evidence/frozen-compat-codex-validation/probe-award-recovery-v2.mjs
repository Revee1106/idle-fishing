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

const output = fileURLToPath(new URL('./award-recovery-v2/', import.meta.url));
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
const personal = s => ({ gold: s.gold, totalXp: s.totalXp, xpInLevel: s.xpInLevel, level: s.level, inventory: s.inventory, stats: s.stats,
  fishing: s.fishing, nextObjectSeq: s.nextObjectSeq, reports: s.reports });

async function createKit(label, options = {}) {
  const path = options.path ?? join(output, '..', '..', 'probe-saves-award-v2', label);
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


test('FC-T04/T06: final-write uncertainty without a slot cannot pay before recovery; two legitimate reports can then claim GOLD once', {timeout:90_000}, async t => {
  const kit = await record(t,'two-gold-after-uncertain-slot');
  await fishing(kit);
  const speed = await beginAd(kit,{kind:'SPEED'});
  await notifyAndWait(kit,'HIDE');
  kit.advance(1_000);
  emit(kit,speed);
  kit.advance(119_000);
  kit.hooks.beforeWrite = (_n,_r,s) => {
    if (finalCandidate(s)) throw new Error('injected before final candidate reaches disk');
  };
  const failure = await kit.notify('SHOW');
  assert.equal(failure.error?.code,'SAVE_UNCERTAIN');
  const blocked = await kit.snapshot('before-recovery');
  assert.ok(blocked.tx);
  assert.equal(blocked.pending,undefined);
  assert.deepEqual(reports(blocked.state),[]);
  assert.equal(blocked.state.ads.request.status,'SHOWING');
  assert.deepEqual(blocked.state.ads.usedByDay,{});
  assert.equal(blocked.state.offline.id.split(':').at(-1),'1');
  kit.hooks.beforeWrite = undefined;
  const recovered = await kit.app.recoverSave(mode());
  assert.equal(recovered.outcome,'RECOVERED_VALID');
  const first = await kit.snapshot('confirmed-after-recovery');
  assert.equal(first.runState,'RUNNING');
  const [one] = reports(first.state);
  assert.equal(one.sessionId,blocked.state.offline.id);
  assert.equal(BigInt(first.state.nextObjectSeq),BigInt(blocked.state.nextObjectSeq));
  assert.equal(first.state.ads.request.status,'REWARDED');
  assert.equal(first.state.ads.usedByDay[first.state.ads.quotaDay].SPEED,1);
  const two = await offlineReport(kit,120_000);
  assert.notEqual(one.id,two.id);
  for (const [idx,r] of [one,two].entries()) {
    assert.ok(BigInt(r.adRewardGold)>0n);
    const pre = await kit.snapshot('pre-gold-' + idx);
    const goldId = await pay(kit,{kind:'GOLD',reportId:r.id},0);
    const post = await kit.snapshot('post-gold-' + idx);
    assert.equal(BigInt(post.state.gold)-BigInt(pre.state.gold),BigInt(r.adRewardGold));
    assert.equal(BigInt(post.state.nextObjectSeq)-BigInt(pre.state.nextObjectSeq),1n);
    assert.deepEqual(post.state.ads.usedByDay,pre.state.ads.usedByDay);
    emit(kit,goldId);
    ok(await kit.app.tick());
    const duplicateCallback = await kit.snapshot('after-duplicate-callback-' + idx);
    assert.deepEqual(duplicateCallback.digests,post.digests);
    const duplicateClaim = await kit.send({type:'BEGIN_AD',target:{kind:'GOLD',reportId:r.id}});
    assert.equal(duplicateClaim.error?.code,'ALREADY_CLAIMED');
    const replay = await kit.snapshot('post-replay-' + idx);
    const {lastClientCommandSeq:preSeq,lastCommandReceipt:preReceipt,...preBusiness} = post.state;
    const {lastClientCommandSeq:postSeq,lastCommandReceipt:postReceipt,...postBusiness} = replay.state;
    assert.deepEqual(postBusiness,preBusiness);
    assert.equal(BigInt(postSeq),BigInt(preSeq)+1n);
    assert.equal(postReceipt.reply.error.code,'ALREADY_CLAIMED');
  }
});
