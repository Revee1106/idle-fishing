/** Original BE-010 candidate 3f3a2b1: adjacent advertising invariants. */
import assert from 'node:assert/strict';
import { initializeState } from '../packages/game-core/src/engine/index.ts';
import { applyAdReward } from '../packages/game-application/src/ad-reward.ts';
import { validateSaveTransition } from '../packages/game-application/src/save-validation.ts';
import { commandConfig, versionsFor } from '../tests/backend/be-008/fixtures.ts';

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const cfg = commandConfig();
const base = initializeState(cfg, { playerId: 'red.player', saveEpoch: 'red.epoch', rootSeed: 89, at: cfg.world.anchorRealMs });
const created = clone(base);
created.ads.nextSeq = '2';
created.ads.request = {
  id: 'red.epoch:ad:1', seq: '1', expiresAt: created.cursorMs + 60_000, target: { kind: 'SPEED' },
  status: 'CREATED', createdAt: created.cursorMs, quotaDay: created.ads.quotaDay, quotaGroup: 'SPEED',
  configVersion: created.version.configVersion, durationMs: 1_800_000,
};
created.stateRevision = '1';
const completed = clone(created);
completed.ads.request!.status = 'COMPLETED';
completed.ads.request!.completedAt = completed.cursorMs + 100;
completed.stateRevision = '2';
const rewarded = applyAdReward(completed, versionsFor(cfg), 'AUTOMATED_TEST');
const ordinary = clone(rewarded);
ordinary.cursorMs += 1_000;
ordinary.clock.highWaterMs = ordinary.cursorMs;
ordinary.clock.lastWallMs = ordinary.cursorMs;
ordinary.stateRevision = '4';
let ordinaryError = '';
try { validateSaveTransition(rewarded, ordinary); } catch (error) { ordinaryError = error instanceof Error ? error.message : String(error); }
console.log(`RED-01 original has no adjacent ad invariant: ordinary-after-REWARDED rejected=${ordinaryError !== ''}`);

const downgraded = clone(completed);
downgraded.ads.request!.status = 'FAILED';
downgraded.ads.request!.failureCode = 'AD_EXPIRED';
downgraded.ads.lastTerminalSeq = '1';
downgraded.stateRevision = '3';
let downgradeAccepted = true;
try { validateSaveTransition(completed, downgraded); } catch { downgradeAccepted = false; }
console.log(`RED-02 COMPLETED->FAILED accepted=${downgradeAccepted}`);

const relocked = clone(completed);
relocked.ads.request!.status = 'SHOWING';
relocked.ads.request!.expiresAt += 1;
relocked.stateRevision = '3';
let lockAccepted = true;
try { validateSaveTransition(completed, relocked); } catch { lockAccepted = false; }
console.log(`RED-03 lock-rewrite accepted=${lockAccepted}`);

assert.equal(ordinaryError, '', 'defect: the original candidate applies no adjacent advertising invariant at all');
assert.equal(downgradeAccepted, true, 'defect: a COMPLETED downgrade is accepted');
assert.equal(lockAccepted, true, 'defect: a locked field rewrite is accepted');
console.log('ORIGINAL RED CONFIRMED: no lock/terminal/quota adjacent invariant (the over-strict REWARDED check is R1-specific)');
