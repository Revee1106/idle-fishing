import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { ApplicationUpdate, CommitResult, GameState, Nat } from '@idle-fishing/contracts';
import { createProductionFishingEngine } from '../../../packages/game-core/src/engine/index.ts';
import {
  ThreeSlotSaveRepository, createGameApplication, type GameApplication,
} from '../../../packages/game-application/src/index.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';
import { hour, offlineApp } from './offline-fixture.ts';

const config = commandConfig();
const versions = versionsFor(config);
const start = config.world.anchorRealMs;
const domain = 'report-contract';

class ObservableRepository extends ThreeSlotSaveRepository {
  readonly order: string[] = [];
  mode: 'NONE' | 'FAIL_REPORT' | 'UNCERTAIN_REPORT' = 'NONE';

  override async commit(state: Readonly<GameState>, expectedRevision: Nat | null): Promise<CommitResult> {
    const hasReport = Object.keys(state.reports).length > 0;
    if (hasReport && this.mode === 'FAIL_REPORT') {
      return { kind: 'FAILED', detail: 'INJECTED_REPORT_FAILURE' };
    }
    const result = await super.commit(state, expectedRevision);
    if (hasReport && result.kind === 'COMMITTED') {
      this.order.push('commit:report');
      if (this.mode === 'UNCERTAIN_REPORT') return { kind: 'UNCERTAIN', detail: 'INJECTED_REPORT_UNCERTAINTY' };
    }
    return result;
  }
}

async function setup(directory: string, wall: () => number) {
  const storage = await openNodeStore(directory);
  const repo = new ObservableRepository({ ...storage, domain, versions, newId: randomUUID });
  const app: GameApplication = createGameApplication({
    versions, engine: createProductionFishingEngine(), save: repo, storageDomain: domain,
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: wall, monotonicNowMs: () => 0 },
  });
  return { app, repo };
}

async function driveOffline(app: GameApplication, wall: { value: number }): Promise<void> {
  unwrap(await app.initialize());
  const meta = app.read.commandMetadata();
  unwrap(await app.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'START_FISHING' } }));
  unwrap(await app.onHide());
  wall.value += 6000;
}

async function persisted(repo: ThreeSlotSaveRepository): Promise<GameState> {
  const load = await repo.load();
  assert.equal(load.kind, 'VALID', JSON.stringify(load));
  return load.state as GameState;
}

function business(state: GameState) {
  const view = {
    gold: state.gold, level: state.level, totalXp: state.totalXp, successes: state.stats.counts.successes,
    archives: Object.keys(state.archives).length,
    reports: Object.values(state.reports).map(report => ({ id: report.id, acc: report.acc })),
  };
  // Independent runs own different random saveEpochs; normalize only that run identity.
  return JSON.parse(JSON.stringify(view).split(state.saveEpoch).join('<epoch>'));
}

test('C01-T01: onShow publishes only after the report commit and repeated SHOW never creates a second report', async t => {
  const path = await mkdtemp(join(tmpdir(), 'be009-report-contract-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const wall = { value: start };
  const { app, repo } = await setup(path, () => wall.value);
  await driveOffline(app, wall);
  const updates: ApplicationUpdate[] = [];
  const unsubscribe = app.subscribe(update => {
    updates.push(update);
    if (update.runState === 'RUNNING' && update.reasons.includes('STATE_CHANGED')) repo.order.push('publish:running');
  });
  const shown = await app.onShow();
  unsubscribe();
  assert.deepEqual(shown, { ok: true, data: undefined });
  assert.ok(repo.order.includes('commit:report'));
  assert.ok(repo.order.indexOf('commit:report') < repo.order.indexOf('publish:running'),
    'the update is published only after the confirmed report commit');
  const allowed = new Set(['revision', 'runState', 'persistence', 'reasons', 'notices']);
  for (const update of updates) {
    assert.ok(Object.keys(update).every(key => allowed.has(key)), JSON.stringify(update));
  }
  assert.equal(unwrap(app.read.reports({ limit: 10 })).items.length, 1);
  const before = business(await persisted(repo));
  const gold = app.read.player().gold;
  assert.deepEqual(await app.onShow(), { ok: true, data: undefined });
  assert.deepEqual(await app.onShow(), { ok: true, data: undefined });
  assert.equal(unwrap(app.read.reports({ limit: 10 })).items.length, 1);
  assert.equal(app.read.player().gold, gold, 'report display and repeated SHOW never re-grant base income');
  assert.deepEqual(business(await persisted(repo)), before);
  assert.equal(repo.order.filter(entry => entry === 'commit:report').length, 1);
});

test('C01-T02: a persisted report survives a no-UI-read re-instantiation and stays queryable without new income', async t => {
  const path = await mkdtemp(join(tmpdir(), 'be009-report-crash-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const wall = { value: start };
  const first = await setup(path, () => wall.value);
  await driveOffline(first.app, wall);
  unwrap(await first.app.onShow());
  const gold = first.app.read.player().gold;
  // Read the persisted record through the repository, not through the UI API.
  const persisted = await first.repo.load();
  assert.equal(persisted.kind, 'VALID');
  const report = Object.values((persisted.state as GameState).reports)[0];
  assert.ok(report);
  // A fresh instance (same-process re-instantiation) loads the same files.
  const second = await setup(path, () => wall.value);
  const init = unwrap(await second.app.initialize());
  assert.equal(init.state, 'RUNNING');
  assert.deepEqual(init.reportIds, []);
  assert.deepEqual(unwrap(second.app.read.reports({ limit: 10 })).items, [report]);
  assert.equal(second.app.read.player().gold, gold);
  unwrap(await second.app.onShow());
  assert.equal(unwrap(second.app.read.reports({ limit: 10 })).items.length, 1);
  assert.equal(second.app.read.player().gold, gold);
});

test('C01-T02b: a real child process exits before the first report read and the report survives', async t => {
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const path = await mkdtemp(join(tmpdir(), 'be009-report-process-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const child = spawnSync(process.execPath, [
    fileURLToPath(new URL('./offline-report-child.ts', import.meta.url)), path,
  ], { encoding: 'utf8', timeout: 90_000 });
  assert.equal(child.status, 77, child.stdout + child.stderr);
  const reopened = await offlineApp(path, () => start + 8 * hour);
  const persisted = await reopened.repo.load();
  assert.equal(persisted.kind, 'VALID');
  const state = persisted.state as GameState;
  assert.equal(state.offline, undefined);
  const saved = Object.values(state.reports);
  assert.equal(saved.length, 1);
  const init = unwrap(await reopened.app.initialize());
  assert.equal(init.state, 'RUNNING');
  assert.deepEqual(unwrap(reopened.app.read.reports({ limit: 10 })).items, saved);
  unwrap(await reopened.app.onShow());
  assert.deepEqual(unwrap(reopened.app.read.reports({ limit: 10 })).items, saved);
  assert.equal(reopened.app.read.player().gold, state.gold);
});

test('C01-T03: a failed report commit publishes no report and recovery grants it exactly once', async t => {
  const crashedPath = await mkdtemp(join(tmpdir(), 'be009-report-fail-'));
  const cleanPath = await mkdtemp(join(tmpdir(), 'be009-report-clean-'));
  t.after(async () => {
    await rm(crashedPath, { force: true, recursive: true });
    await rm(cleanPath, { force: true, recursive: true });
  });
  const crashed = { value: start };
  const clean = { value: start };
  const failing = await setup(crashedPath, () => crashed.value);
  const passing = await setup(cleanPath, () => clean.value);
  await driveOffline(failing.app, crashed);
  await driveOffline(passing.app, clean);
  failing.repo.mode = 'FAIL_REPORT';
  const failed = await failing.app.onShow();
  assert.equal(failed.ok, false);
  if (!failed.ok) assert.equal(failed.error.code, 'SAVE_IO');
  assert.equal(failing.app.read.persistence().status, 'FROZEN');
  assert.deepEqual(unwrap(failing.app.read.reports({ limit: 10 })).items, []);
  unwrap(await passing.app.onShow());
  const expected = business(await persisted(passing.repo));
  // Same directory reopens after the injected failure; the offline session re-settles once.
  const resumed = await setup(crashedPath, () => crashed.value);
  unwrap(await resumed.app.initialize());
  assert.equal(unwrap(resumed.app.read.reports({ limit: 10 })).items.length, 1);
  assert.deepEqual(business(await persisted(resumed.repo)), expected);
});

test('C01-T04: an uncertain report commit stays unpublished until reopen, then appears exactly once', async t => {
  const uncertainPath = await mkdtemp(join(tmpdir(), 'be009-report-uncertain-'));
  const cleanPath = await mkdtemp(join(tmpdir(), 'be009-report-uncertain-clean-'));
  t.after(async () => {
    await rm(uncertainPath, { force: true, recursive: true });
    await rm(cleanPath, { force: true, recursive: true });
  });
  const uncertain = { value: start };
  const clean = { value: start };
  const first = await setup(uncertainPath, () => uncertain.value);
  const baseline = await setup(cleanPath, () => clean.value);
  await driveOffline(first.app, uncertain);
  await driveOffline(baseline.app, clean);
  first.repo.mode = 'UNCERTAIN_REPORT';
  const result = await first.app.onShow();
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'SAVE_UNCERTAIN');
  const persistence = first.app.read.persistence();
  assert.equal(persistence.status, 'FROZEN');
  if (persistence.status === 'FROZEN') assert.equal(persistence.reason, 'SAVE_UNCERTAIN');
  assert.deepEqual(unwrap(first.app.read.reports({ limit: 10 })).items, []);
  unwrap(await baseline.app.onShow());
  const expected = business(await persisted(baseline.repo));
  // The physical candidate actually landed; a reopened instance sees exactly one report.
  const reopened = await setup(uncertainPath, () => uncertain.value);
  unwrap(await reopened.app.initialize());
  assert.equal(unwrap(reopened.app.read.reports({ limit: 10 })).items.length, 1);
  assert.deepEqual(business(await persisted(reopened.repo)), expected);
});
