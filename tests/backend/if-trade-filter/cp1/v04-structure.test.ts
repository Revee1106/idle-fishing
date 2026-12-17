/**
 * V04 structure subset (CP1 window) · V2 filter structures accept the legal
 * shapes only: missing fields, duplicate slots, version/content ambiguity,
 * forged empty confirmation, mixed V1 fields and receipt leakage all reject
 * as SAVE_CORRUPT; legal in-flight copies reopen; the in-flight snapshot is
 * immutable across adjacent commits.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameState } from '@idle-fishing/contracts';
import { sha256HexCanonical } from '../../../../packages/game-config/src/index.ts';
import { validateSaveState, validateSaveTransition } from '../../../../packages/game-application/src/save-validation.ts';
import { ThreeSlotSaveRepository } from '../../../../packages/game-application/src/index.ts';
import {
  V2_VERSION, clone, makeBoundRepo, memoryLock, memoryStore, v1Initial, v2Initial, versionsMixed, versionsV1, versionsV2,
} from './fixtures.ts';

const BODY_KEEP = { protectSpecial: true, rules: [{ minG: 2000 }] } as const;

function liveBody(overrides: Record<string, unknown> = {}) {
  return { protectSpecial: true, rules: [{ minG: 2000 }], ...overrides } as never;
}

function stateWithFilter(overrides?: {
  nextVersion?: string;
  presets?: unknown[];
  active?: unknown;
  inFlight?: unknown;
  withAttempt?: boolean;
}): GameState {
  const state = clone(v2Initial());
  const presets = overrides?.presets ?? [{ slot: 1, version: '6', body: liveBody() }];
  const active = overrides?.active ?? { mode: 'KEEP', preset: { slot: 1, version: '5', body: BODY_KEEP }, confirmedEmpty: false };
  state.fishing.catchFilter = {
    nextVersion: overrides?.nextVersion ?? '9',
    presets,
    active,
  } as NonNullable<GameState['fishing']['catchFilter']>;
  if (overrides?.withAttempt === true) {
    const filterAtCast = overrides.inFlight ?? { mode: 'KEEP', preset: { slot: 2, version: '8', body: BODY_KEEP }, confirmedEmpty: false };
    state.fishing.phase = 'WAITING';
    state.fishing.nextAttemptSeq = '2';
    state.fishing.lastTerminalAttemptSeq = '0';
    state.fishing.attempt = {
      id: 'attempt.cp1.1', seq: '1', activeElapsedMs: 0,
      cast: {
        selection: { ...state.fishing.selection },
        stats: { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' },
        level: '1', version: { ...V2_VERSION }, requiredLineM: 0, baitReferenceGold: '0', startedAt: 0,
      },
      phase: 'WAITING',
      work: { done: '0', required: '1000', activeMs: 0, emptyMs: 0 },
      baitDebitKey: 'bait.debit.1',
      settled: false,
      filterAtCast,
    } as GameState['fishing']['attempt'];
  }
  return state;
}

function reject(state: GameState, label: string): void {
  const result = validateSaveState(state, versionsV2(), 'AUTOMATED_TEST');
  assert.equal(result.ok, false, `${label} must reject`);
  if (!result.ok) assert.equal(result.error.code, 'SAVE_CORRUPT', `${label} must classify as SAVE_CORRUPT`);
}

test('V04-1: legal V2 filter structures validate (drafts, active older than draft, in-flight copies)', () => {
  const base = validateSaveState(stateWithFilter(), versionsV2(), 'AUTOMATED_TEST');
  assert.equal(base.ok, true);
  // Deleted-draft in-flight copy: OFF active, no presets, attempt keeps its own copy.
  const deletedDraft = stateWithFilter({
    presets: [], active: { mode: 'OFF' },
    withAttempt: true,
    inFlight: { mode: 'KEEP', preset: { slot: 2, version: '5', body: BODY_KEEP }, confirmedEmpty: false },
  });
  const allowed = validateSaveState(deletedDraft, versionsV2(), 'AUTOMATED_TEST');
  assert.equal(allowed.ok, true, 'an in-flight copy may reference a since-deleted slot version');
});

test('V04-2: structural mutations reject as SAVE_CORRUPT', () => {
  const missingFilter = stateWithFilter();
  delete (missingFilter.fishing as { catchFilter?: unknown }).catchFilter;
  reject(missingFilter, 'missing catchFilter');

  reject(stateWithFilter({ presets: [
    { slot: 1, version: '6', body: BODY_KEEP },
    { slot: 1, version: '7', body: BODY_KEEP },
  ] }), 'duplicate slot');

  reject(stateWithFilter({ presets: [
    { slot: 2, version: '6', body: BODY_KEEP },
    { slot: 1, version: '7', body: BODY_KEEP },
  ] }), 'non-ascending slots');

  reject(stateWithFilter({ nextVersion: '6', presets: [{ slot: 1, version: '6', body: BODY_KEEP }] }),
    'preset version at the water line');

  reject(stateWithFilter({ nextVersion: '0' }), 'zero water line');

  reject(stateWithFilter({ presets: [
    { slot: 1, version: '5', body: BODY_KEEP },
    { slot: 2, version: '5', body: BODY_KEEP },
  ] }), 'one version on two slots');

  reject(stateWithFilter({
    active: { mode: 'KEEP', preset: { slot: 1, version: '5', body: BODY_KEEP }, confirmedEmpty: true },
  }), 'forged empty confirmation on a non-empty preset');

  reject(stateWithFilter({
    presets: [{ slot: 1, version: '6', body: { protectSpecial: true, rules: [] } }],
    active: { mode: 'KEEP', preset: { slot: 1, version: '5', body: { protectSpecial: true, rules: [] } }, confirmedEmpty: false },
  }), 'empty preset without confirmation');

  reject(stateWithFilter({
    active: { mode: 'KEEP', preset: { slot: 2, version: '5', body: BODY_KEEP }, confirmedEmpty: false },
  }), 'active slot no longer exists');

  const noSnapshot = stateWithFilter({ withAttempt: true });
  delete noSnapshot.fishing.attempt!.filterAtCast;
  reject(noSnapshot, 'V2 attempt without filter snapshot');

  reject(stateWithFilter({ presets: [1, 2, 3, 4, 5, 6, 7].map(slot => ({ slot, version: '6', body: BODY_KEEP })) }),
    'preset count above maxPresets');

  reject(stateWithFilter({
    presets: [{ slot: 1, version: '6', body: { protectSpecial: true, rules: Array.from({ length: 9 }, () => ({ minG: 2000 })) } }],
    active: { mode: 'OFF' },
  }), 'rule count above maxRules');

  reject(stateWithFilter({
    presets: [{ slot: 1, version: '6', body: { protectSpecial: true, rules: [{ speciesIds: ['x'.repeat(4200)] }] } }],
    active: { mode: 'OFF' },
  }), 'canonical body bytes above maxBodyBytes');

  reject(stateWithFilter({
    presets: [{ slot: 7, version: '6', body: BODY_KEEP }],
    active: { mode: 'OFF' },
  }), 'slot above maxPresets');
});

test('V04-3: V1 never carries V2 state, receipt field or error code', () => {
  const v1 = clone(v1Initial());
  const withFilter = clone(v1);
  withFilter.fishing.catchFilter = { nextVersion: '1', presets: [], active: { mode: 'OFF' } } as never;
  const v1versions = versionsMixed();
  const withFilterResult = validateSaveState(withFilter, v1versions, 'AUTOMATED_TEST');
  assert.equal(withFilterResult.ok, false, 'V1 with catchFilter state must reject');
  if (!withFilterResult.ok) assert.equal(withFilterResult.error.code, 'SAVE_CORRUPT');

  const withSnapshot = clone(v1);
  withSnapshot.fishing.attempt = {
    id: 'attempt.legacy', seq: '1', activeElapsedMs: 0,
    cast: { selection: { ...v1.fishing.selection }, stats: { ...v1.stats.counts } as never, level: '1', version: { ...v1.version }, requiredLineM: 0, baitReferenceGold: '0', startedAt: 0 },
    phase: 'WAITING', work: { done: '0', required: '1', activeMs: 0, emptyMs: 0 }, baitDebitKey: 'bait.debit.1', settled: false,
    filterAtCast: { mode: 'OFF' },
  } as never;
  const snapshotResult = validateSaveState(withSnapshot, v1versions, 'AUTOMATED_TEST');
  assert.equal(snapshotResult.ok, false, 'V1 with an in-flight filter snapshot must reject');
  if (!snapshotResult.ok) assert.equal(snapshotResult.error.code, 'SAVE_CORRUPT');

  const withReceipt = clone(v1);
  withReceipt.lastClientCommandSeq = '1';
  withReceipt.lastCommandReceipt = {
    seq: '1', requestHash: sha256HexCanonical({ probe: 1 }),
    reply: { ok: true, data: { changed: true, revision: '0', goldDelta: '0', fishIds: [], objectIds: [], notices: [], filter: { op: 'DISABLE', effect: 'DISABLED' } } },
  };
  const receiptResult = validateSaveState(withReceipt, v1versions, 'AUTOMATED_TEST');
  assert.equal(receiptResult.ok, false, 'V1 must not carry reply.data.filter');
  if (!receiptResult.ok) assert.equal(receiptResult.error.code, 'SAVE_CORRUPT');

  const withErrorCode = clone(v1);
  withErrorCode.lastClientCommandSeq = '1';
  withErrorCode.lastCommandReceipt = {
    seq: '1', requestHash: sha256HexCanonical({ probe: 2 }),
    reply: { ok: false, error: { code: 'FILTER_VERSION_CONFLICT', retryable: false } },
  };
  const errorResult = validateSaveState(withErrorCode, v1versions, 'AUTOMATED_TEST');
  assert.equal(errorResult.ok, false, 'V1 must not carry FILTER_VERSION_CONFLICT receipts');
});

test('V04-4: V2 accepts a filter receipt and keeps the last-receipt timeline intact', () => {
  const state = stateWithFilter();
  state.lastClientCommandSeq = '1';
  state.lastCommandReceipt = {
    seq: '1', requestHash: sha256HexCanonical({ probe: 3 }),
    reply: { ok: true, data: { changed: true, revision: state.stateRevision, goldDelta: '0', fishIds: [], objectIds: [], notices: [], filter: { op: 'DISABLE', effect: 'DISABLED' } } },
  };
  const ok = validateSaveState(state, versionsV2(), 'AUTOMATED_TEST');
  assert.equal(ok.ok, true, 'a well-formed V2 filter receipt is legal');
});

test('V04-5: adjacent transitions pin the snapshot, the water line and the allocations', () => {
  const before = stateWithFilter({ withAttempt: true });
  const after = clone(before);
  after.stateRevision = '1';
  validateSaveTransition(before, after);
  const mutated = clone(after);
  mutated.fishing.attempt!.filterAtCast = { mode: 'OFF' };
  assert.throws(() => validateSaveTransition(before, mutated), /locked filter snapshot/);
  const watermark = clone(after);
  watermark.fishing.catchFilter!.nextVersion = '8';
  assert.throws(() => validateSaveTransition(before, watermark), /nextVersion regression/);

  // A fresh allocation from the previous water line is legal.
  const allocated = clone(before);
  allocated.stateRevision = '1';
  allocated.fishing.catchFilter!.nextVersion = '10';
  allocated.fishing.catchFilter!.presets.push({ slot: 2, version: '9', body: BODY_KEEP as never });
  validateSaveTransition(before, allocated);

  // Squatting below the old water line, skipping ahead and skipping numbers reject.
  const squatted = clone(before);
  squatted.stateRevision = '1';
  squatted.fishing.catchFilter!.presets.push({ slot: 2, version: '3', body: BODY_KEEP as never });
  assert.throws(() => validateSaveTransition(before, squatted), /below the old water line/);
  const ahead = clone(before);
  ahead.stateRevision = '1';
  ahead.fishing.catchFilter!.nextVersion = '10';
  ahead.fishing.catchFilter!.presets.push({ slot: 2, version: '10', body: BODY_KEEP as never });
  assert.throws(() => validateSaveTransition(before, ahead), /at or above nextVersion/);
  const skipped = clone(before);
  skipped.stateRevision = '1';
  skipped.fishing.catchFilter!.nextVersion = '11';
  skipped.fishing.catchFilter!.presets.push({ slot: 2, version: '10', body: BODY_KEEP as never });
  assert.throws(() => validateSaveTransition(before, skipped), /allocation continuity/);

  // Reused versions keep slot and content across drafts, active copy and snapshot.
  const activeRewrite = clone(before);
  activeRewrite.stateRevision = '1';
  (activeRewrite.fishing.catchFilter!.active as { preset: { body: { rules: { minG: number }[] } } })
    .preset.body.rules[0]!.minG = 3000;
  assert.throws(() => validateSaveTransition(before, activeRewrite), /version rewritten/);
  const retried = clone(before);
  retried.stateRevision = '1';
  retried.fishing.attempt!.id = 'attempt.cp1.2';
  retried.fishing.attempt!.filterAtCast = {
    mode: 'KEEP', preset: { slot: 2, version: '8', body: { protectSpecial: false, rules: [] } }, confirmedEmpty: true,
  } as never;
  assert.throws(() => validateSaveTransition(before, retried), /version rewritten/);
});

test('V04-6: legal in-flight state survives a real bound commit + reopen', async () => {
  const store = memoryStore();
  const writer = makeBoundRepo(store, { domain: 'cp1-v04' });
  assert.equal((await writer.beginEpoch('epoch.cp1')).ok, true);
  const state = stateWithFilter({ withAttempt: true });
  const commit = await writer.commit(state, null);
  assert.equal(commit.kind, 'COMMITTED', 'a legal in-flight snapshot must persist');
  const loaded = await makeBoundRepo(store, { domain: 'cp1-v04' }).load();
  assert.equal(loaded.kind, 'VALID');
  if (loaded.kind === 'VALID') {
    const adopted = loaded.state as GameState;
    assert.deepEqual(adopted.fishing.attempt?.filterAtCast, state.fishing.attempt?.filterAtCast,
      'the in-flight copy reopens independently');
    assert.deepEqual(adopted.fishing.catchFilter, state.fishing.catchFilter);
  }
  // A second commit that rewrites the in-flight snapshot is refused by the
  // adoption path (transition check), keeping the first copy.
  const rewired = clone(state);
  rewired.stateRevision = '1';
  rewired.fishing.attempt!.filterAtCast = { mode: 'OFF' };
  const rewritten = await makeBoundRepo(store, { domain: 'cp1-v04' }).commit(rewired, '1');
  assert.equal(rewritten.kind, 'FAILED', 'an adjacent commit may not rewrite the in-flight snapshot');
});
