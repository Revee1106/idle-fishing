import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { GameState } from '@idle-fishing/contracts';
import { initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { ThreeSlotSaveRepository } from '../../../packages/game-application/src/index.ts';
import { canonicalStringify } from '../../../packages/game-config/src/index.ts';
import { applyAdReward } from '../../../packages/game-application/src/ad-reward.ts';
import { commandConfig, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from '../be-009/node-store.ts';

const config = commandConfig();
const usage = 'AUTOMATED_TEST';

function createdState(): GameState {
  const state = initializeState(config, {
    playerId: 'ad.player', saveEpoch: 'ad.epoch', rootSeed: 89, at: config.world.anchorRealMs,
  });
  state.ads.nextSeq = '2';
  state.ads.request = {
    id: 'ad.epoch:ad:1', seq: '1', expiresAt: state.cursorMs + 60_000, target: { kind: 'SPEED' },
    status: 'CREATED', createdAt: state.cursorMs,
    quotaDay: state.ads.quotaDay, quotaGroup: 'SPEED', configVersion: config.version.configVersion,
    durationMs: config.ads.speedDurationMs,
  };
  state.stateRevision = '1';
  return state;
}

function clone(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

test('R1-05: locked fields, active replacement, COMPLETED downgrade and missing quota are rejected', async t => {
  const path = await mkdtemp(join(tmpdir(), 'idle-fishing-be010-inv-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const storage = await openNodeStore(path);
  const versions = versionsFor(config);
  const repo = new ThreeSlotSaveRepository({
    domain: 'ad-invariant-tests', files: storage.files, lock: storage.lock, versions,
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
  assert.equal((await repo.commit(initial, null)).kind, 'COMMITTED');
  const created = createdState();
  assert.equal((await repo.commit(created, '1')).kind, 'COMMITTED');

  const lockChange = clone(created);
  lockChange.ads.request!.status = 'SHOWING';
  lockChange.ads.request!.expiresAt += 1;
  lockChange.stateRevision = '2';
  const lockResult = await repo.commit(lockChange, '2');
  assert.equal(lockResult.kind, 'FAILED');
  if (lockResult.kind === 'FAILED') assert.match(lockResult.detail, /ads\.lock/);

  const replacement = clone(created);
  replacement.ads.request = {
    id: 'ad.epoch:ad:2', seq: '2', expiresAt: replacement.cursorMs + 60_000, target: { kind: 'SPEED' },
    status: 'CREATED', createdAt: replacement.cursorMs,
    quotaDay: replacement.ads.quotaDay, quotaGroup: 'SPEED', configVersion: config.version.configVersion,
    durationMs: config.ads.speedDurationMs,
  };
  replacement.ads.nextSeq = '3';
  replacement.stateRevision = '2';
  const replaceResult = await repo.commit(replacement, '2');
  assert.equal(replaceResult.kind, 'FAILED');
  // The single-state rule already rejects a second non-terminal request; the
  // adjacent rule is the second line of defence for the same invariant.
  if (replaceResult.kind === 'FAILED') assert.match(replaceResult.detail, /ads\.(activeReplacement|request)/);

  const completed = clone(created);
  completed.ads.request!.status = 'COMPLETED';
  completed.ads.request!.completedAt = completed.cursorMs + 100;
  completed.stateRevision = '2';
  assert.equal((await repo.commit(completed, '2')).kind, 'COMMITTED');

  const downgrade = clone(completed);
  downgrade.ads.request!.status = 'FAILED';
  downgrade.ads.request!.failureCode = 'AD_EXPIRED';
  downgrade.ads.lastTerminalSeq = '1';
  downgrade.stateRevision = '3';
  const downgradeResult = await repo.commit(downgrade, '3');
  assert.equal(downgradeResult.kind, 'FAILED');
  if (downgradeResult.kind === 'FAILED') assert.match(downgradeResult.detail, /ads\.status/);

  const exact = applyAdReward(completed, versions, usage);
  const withoutQuota = clone(exact);
  const day = withoutQuota.ads.usedByDay[withoutQuota.ads.request!.quotaDay] ?? {};
  day[withoutQuota.ads.request!.quotaGroup] = 0;
  withoutQuota.ads.usedByDay[withoutQuota.ads.request!.quotaDay] = day;
  const quotaResult = await repo.commit(withoutQuota, '3');
  assert.equal(quotaResult.kind, 'FAILED');
  if (quotaResult.kind === 'FAILED') assert.match(quotaResult.detail, /ads\.quota/);

  assert.equal((await repo.commit(exact, '3')).kind, 'COMMITTED');
});
