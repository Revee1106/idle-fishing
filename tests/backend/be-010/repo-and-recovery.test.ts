import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { Command, GameState } from '@idle-fishing/contracts';
import { createProductionFishingEngine, initializeState } from '../../../packages/game-core/src/engine/index.ts';
import {
  ThreeSlotSaveRepository, createPersistentGameApplication,
} from '../../../packages/game-application/src/index.ts';
import { canonicalStringify } from '../../../packages/game-config/src/index.ts';
import { applyAdReward } from '../../../packages/game-application/src/ad-reward.ts';
import { FakeAdProvider, commandConfig, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from '../be-009/node-store.ts';

const config = commandConfig();
const usage = 'AUTOMATED_TEST';

function completedState(cfg = config): GameState {
  const epoch = 'ad.epoch';
  const state = initializeState(cfg, {
    playerId: 'ad.player', saveEpoch: epoch, rootSeed: 89, at: cfg.world.anchorRealMs,
  });
  state.ads.nextSeq = '2';
  // COMPLETED is still a non-terminal request: lastTerminalSeq advances only
  // when the reward/failure terminal is committed.
  state.ads.lastTerminalSeq = '0';
  state.ads.request = {
    id: `${epoch}:ad:1`, seq: '1', expiresAt: state.cursorMs + 60_000, target: { kind: 'SPEED' },
    status: 'COMPLETED', createdAt: state.cursorMs, completedAt: state.cursorMs + 100,
    quotaDay: state.ads.quotaDay, quotaGroup: 'SPEED', configVersion: cfg.version.configVersion,
    durationMs: cfg.ads.speedDurationMs,
  };
  state.stateRevision = '1';
  return state;
}

function createdState(cfg = config): GameState {
  const epoch = 'ad.epoch';
  const state = initializeState(cfg, {
    playerId: 'ad.player', saveEpoch: epoch, rootSeed: 89, at: cfg.world.anchorRealMs,
  });
  state.ads.nextSeq = '2';
  state.ads.request = {
    id: `${epoch}:ad:1`, seq: '1', expiresAt: state.cursorMs + 60_000, target: { kind: 'SPEED' },
    status: 'CREATED', createdAt: state.cursorMs,
    quotaDay: state.ads.quotaDay, quotaGroup: 'SPEED', configVersion: cfg.version.configVersion,
    durationMs: cfg.ads.speedDurationMs,
  };
  state.stateRevision = '1';
  return state;
}

async function send(app: ReturnType<typeof createPersistentGameApplication>, command: Command) {
  const current = app.read.commandMetadata();
  return app.dispatch({ seq: current.nextSeq, expectedRevision: current.revision, command });
}

function repoFor(storage: Awaited<ReturnType<typeof openNodeStore>>, versions: ReturnType<typeof versionsFor>) {
  return new ThreeSlotSaveRepository({
    domain: 'ad-repo-tests', files: storage.files, lock: storage.lock, versions,
    newId: randomUUID, usage,
    adRewardVerifier: (before, after) => {
      try {
        return canonicalStringify(applyAdReward(before, versions, usage)) === canonicalStringify(after);
      } catch {
        return false;
      }
    },
  });
}

test('BE-010 REPO: a forged REWARDED candidate is rejected; the exact transform is accepted', async t => {
  const path = await mkdtemp(join(tmpdir(), 'idle-fishing-be010-repo-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const storage = await openNodeStore(path);
  const versions = versionsFor(config);
  const repo = new ThreeSlotSaveRepository({
    domain: 'ad-repo-tests', files: storage.files, lock: storage.lock, versions,
    newId: randomUUID, usage,
    adRewardVerifier: (before, after) => {
      try {
        return canonicalStringify(applyAdReward(before, versions, usage)) === canonicalStringify(after);
      } catch {
        return false;
      }
    },
  });
  assert.equal((await repo.beginEpoch('ad.epoch')).ok, true);
  const initial = initializeState(config, {
    playerId: 'ad.player', saveEpoch: 'ad.epoch', rootSeed: 89, at: config.world.anchorRealMs,
  });
  const first = await repo.commit(initial, null);
  assert.equal(first.kind, 'COMMITTED', JSON.stringify(first));
  const completed = completedState();
  const second = await repo.commit(completed, '1');
  assert.equal(second.kind, 'COMMITTED', JSON.stringify(second));

  const forged: GameState = JSON.parse(JSON.stringify(completed));
  forged.ads.request!.status = 'REWARDED';
  forged.ads.lastTerminalSeq = '1';
  forged.ads.speedUntil = completed.cursorMs + config.ads.speedDurationMs + 1;
  forged.stateRevision = '2';
  const rejected = await repo.commit(forged, '2');
  assert.equal(rejected.kind, 'FAILED');
  if (rejected.kind === 'FAILED') assert.match(rejected.detail, /advertising reward/i);

  const exact = applyAdReward(completed, versions, usage);
  const accepted = await repo.commit(exact, '2');
  assert.equal(accepted.kind, 'COMMITTED');
});

test('BE-010 RECOVERY: a persisted COMPLETED request is rewarded once before commands reopen', async t => {
  const path = await mkdtemp(join(tmpdir(), 'idle-fishing-be010-recovery-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const storage = await openNodeStore(path);
  const versions = versionsFor(config);
  const repo = new ThreeSlotSaveRepository({
    domain: 'ad-recovery-tests', files: storage.files, lock: storage.lock, versions,
    newId: randomUUID, usage,
    adRewardVerifier: (before, after) => {
      try {
        return canonicalStringify(applyAdReward(before, versions, usage)) === canonicalStringify(after);
      } catch {
        return false;
      }
    },
  });
  assert.equal((await repo.beginEpoch('ad.epoch')).ok, true);
  const initial = initializeState(config, {
    playerId: 'ad.player', saveEpoch: 'ad.epoch', rootSeed: 89, at: config.world.anchorRealMs,
  });
  const first = await repo.commit(initial, null);
  assert.equal(first.kind, 'COMMITTED', JSON.stringify(first));
  const second = await repo.commit(completedState(), '1');
  assert.equal(second.kind, 'COMMITTED', JSON.stringify(second));

  const storage2 = await openNodeStore(path);
  const ad = new FakeAdProvider();
  const app = createPersistentGameApplication({
    versions, engine: createProductionFishingEngine(), storage: storage2, storageDomain: 'ad-recovery-tests',
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => config.world.anchorRealMs, monotonicNowMs: () => 0 },
    ad, usage,
  });
  const init = await app.initialize();
  assert.ok(init.ok, JSON.stringify(init));
  assert.equal(app.read.adStatus()?.status, 'REWARDED');
  const after = app.read.commandMetadata();
  const rewarded = app.read.player().gold;
  assert.deepEqual(await app.initialize(), { ok: true, data: { state: 'RUNNING', revision: after.revision, reportIds: [] } });
  assert.equal(app.read.player().gold, rewarded, 'recovery never pays the same request twice');
});

test('BE-010 TIMEOUT-REPO: a real ApplicationApi with the three-slot store fails at expiresAt+1', async t => {
  const path = await mkdtemp(join(tmpdir(), 'idle-fishing-be010-timeout-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const storage = await openNodeStore(path);
  const versions = versionsFor(config);
  let wall = config.world.anchorRealMs;
  let mono = 0;
  const ad = new FakeAdProvider();
  const app = createPersistentGameApplication({
    versions, engine: createProductionFishingEngine(), storage, storageDomain: 'ad-timeout-tests',
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => wall, monotonicNowMs: () => mono },
    ad, usage,
  });
  const init = await app.initialize();
  assert.ok(init.ok, JSON.stringify(init));
  const created = await send(app, { type: 'BEGIN_AD', target: { kind: 'SPEED' } });
  assert.ok(created.ok, JSON.stringify(created));
  wall += 60_001;
  mono += 60_001;
  assert.ok((await app.tick()).ok);
  assert.equal(app.read.adStatus()?.status, 'FAILED');
  assert.equal(app.read.adStatus()?.failureCode, 'AD_EXPIRED');
});

test('BE-010 COLD: a persisted CREATED request is legally terminated without replay', async t => {
  const path = await mkdtemp(join(tmpdir(), 'idle-fishing-be010-cold-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const storage = await openNodeStore(path);
  const versions = versionsFor(config);
  const repo = repoFor(storage, versions);
  assert.equal((await repo.beginEpoch('ad.epoch')).ok, true);
  const initial = initializeState(config, {
    playerId: 'ad.player', saveEpoch: 'ad.epoch', rootSeed: 89, at: config.world.anchorRealMs,
  });
  const first = await repo.commit(initial, null);
  assert.equal(first.kind, 'COMMITTED', JSON.stringify(first));
  const second = await repo.commit(createdState(), '1');
  assert.equal(second.kind, 'COMMITTED', JSON.stringify(second));

  const storage2 = await openNodeStore(path);
  const ad = new FakeAdProvider();
  const app = createPersistentGameApplication({
    versions, engine: createProductionFishingEngine(), storage: storage2, storageDomain: 'ad-repo-tests',
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: () => config.world.anchorRealMs, monotonicNowMs: () => 0 },
    ad, usage,
  });
  const init = await app.initialize();
  assert.ok(init.ok, JSON.stringify(init));
  assert.equal(app.read.adStatus()?.status, 'FAILED');
  assert.equal(app.read.adStatus()?.failureCode, 'AD_ABANDONED');
  assert.equal(ad.targets.length, 0, 'cold start never replays the platform');
});
