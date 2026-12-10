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

const output = fileURLToPath(new URL('./fc03-followup/', import.meta.url));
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
  const path = options.path ?? join(output, '..', '..', 'probe-saves-fc03', label);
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

  test('FC-T03: deadline minus one, exact deadline, plus one and 24-hour ceiling', {timeout:120_000}, async t => {
    for (const limit of [28_800_000, 86_400_000]) {
      for (const delta of limit === 28_800_000 ? [-1, 0, 1] : [1]) {
        const cfg = commandConfig(raw => {
          if (limit === 86_400_000) {
            raw.offline.tiers = [{minLevel:'1',allowanceMs:28_800_000},{minLevel:'2',allowanceMs:limit}];
            raw.growth.nextLevelA = 10;
            raw.species['species.carp'].xp.baseXp = '100';
          }
        });
        const kit = await record(t, 'deadline-' + limit + '-' + delta, {config:cfg});
        if (limit === 86_400_000) {
          await fishing(kit);
          await offlineReport(kit,120_000);
          assert.ok(BigInt(kit.app.read.player().level) >= 2n);
          ok(await kit.send({type:'STOP_FISHING'}));
        }
        await notifyAndWait(kit, 'HIDE');
        const initial = (await kit.snapshot('open')).state.offline;
        assert.equal(initial.allowanceMs, limit);
        const origin = initial.startedAt;
        const traceStart = kit.timeline.length;
        assert.equal(initial.deadline, origin + limit);
        kit.advance(limit + delta);
        await notifyAndWait(kit, 'SHOW');
        const done = (await kit.snapshot('closed')).state;
        const report = reports(done).find(x => x.sessionId === initial.id);
        const steps = kit.timeline.slice(traceStart).filter(e => e.type === 'advance');
        const lock = steps[0].inputs.offline;
        assert.equal(lock.target, origin + Math.min(limit, limit + delta));
        assert.equal(report.acc.pausedMs, Math.min(limit, limit + delta));
        assert.equal(report.acc.fishingMs, 0);
        assert.equal(report.acc.lostMs, Math.max(0, delta));
        assert.equal(report.endedAt, origin + limit + delta);
        assert.deepEqual(report.acc, assertSteps(steps, lock, done.cursorMs, initial.deadline).acc);
      }
    }
  });

  test('FC-T03: actual offline level-up changes the next allowance only', {timeout:60_000}, async t => {
    const cfg = commandConfig(raw => {
      raw.offline.tiers = [{minLevel:'1',allowanceMs:28_800_000},{minLevel:'2',allowanceMs:43_200_000},{minLevel:'100000',allowanceMs:86_400_000}];
      raw.growth.nextLevelA = 10;
      raw.species['species.carp'].xp.baseXp = '100';
    });
    const kit = await record(t, 'permanent-tier', {config:cfg});
    await fishing(kit);
    const [originalLevel, initialGold] = [kit.app.read.player().level, kit.app.read.player().gold];
    assert.equal(originalLevel, '1');
    const report = await offlineReport(kit, 120_000);
    const settled = (await kit.snapshot('level-in-locked-session')).state;
    assert.ok(BigInt(settled.level) >= 2n);
    assert.ok(BigInt(settled.gold) > BigInt(initialGold));
    assert.equal(report.deadline - report.startedAt, 28_800_000);
    await notifyAndWait(kit, 'HIDE');
    assert.equal((await kit.snapshot('higher-allowance')).state.offline.allowanceMs, 43_200_000);
  });

