/**
 * BE-008 R2 remediation tests (red-first).
 *
 * R2-01: BeginAd must use the exact same business qualification as
 *        ReadApi.adOptions for SPEED/EXTENSION/RESET/GOLD/BAIT.
 * R2-02: A stateless FROZEN initialization (state=null, pendingInitial=null)
 *        must stay frozen across repeated initialize() calls and only recover
 *        through the repository recovery port.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type {
  AdTarget, ApplicationUpdate, CommandReply, ConfigSnapshot, CorruptMarkerRecoveryPreview, GameState,
  LoadResult, ReadApi, RecoveryResult, RepositoryRecoverOptions, Result,
} from '@idle-fishing/contracts';
import {
  adSupplyConfig, appHarness, commandConfig, FakeAdProvider, offlineReport, validStateLoad,
} from './fixtures.ts';

type CommandResult = Result<CommandReply>;

function deep<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function loads(h: { save: { calls: string[] } }): number {
  return h.save.calls.filter((call) => call === 'load').length;
}

async function readyApp(cfg: ConfigSnapshot, ad: FakeAdProvider) {
  const h = appHarness(cfg, { ad });
  const init = await h.app.initialize();
  assert.ok(init.ok, JSON.stringify(init));
  return h;
}

async function loadedApp(
  cfg: ConfigSnapshot, mutate?: (state: GameState) => void, ad = new FakeAdProvider(),
) {
  const h = appHarness(cfg, { ad });
  h.save.loadResult = validStateLoad(cfg, mutate);
  const init = await h.app.initialize();
  assert.ok(init.ok, JSON.stringify(init));
  assert.equal(init.data.state, 'RUNNING');
  return { h, ad };
}

async function beginAd(h: ReturnType<typeof appHarness>, target: AdTarget): Promise<CommandResult> {
  const current = h.app.read.commandMetadata();
  return h.app.dispatch({
    seq: current.nextSeq, expectedRevision: current.revision, command: { type: 'BEGIN_AD', target },
  });
}

function adRow(
  h: ReturnType<typeof appHarness>, kind: string,
): ReturnType<ReadApi['adOptions']>[number] | undefined {
  return h.app.read.adOptions().find((option) => option.target.kind === kind);
}

// ---------------------------------------------------------------------------
// R2-01: one shared business qualification for queries and commands
// ---------------------------------------------------------------------------

test('R2-01A RESET with no allocated points is rejected by both preview and command', async () => {
  const ad = new FakeAdProvider();
  const h = await readyApp(commandConfig(), ad);
  const reset = adRow(h, 'RESET')!;
  assert.equal(reset.available, false);
  assert.equal(reset.reason, 'AD_UNAVAILABLE');
  const result = await beginAd(h, { kind: 'RESET' });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'AD_UNAVAILABLE');
  assert.equal(ad.targets.length, 0, 'the command never reached beginAd');
});

test('R2-01B SPEED with a full daily quota is AD_LIMIT in both preview and command', async () => {
  const { h, ad } = await loadedApp(commandConfig(), (state) => {
    state.ads.usedByDay[state.ads.quotaDay] = { SPEED: 6 };
  });
  const row = adRow(h, 'SPEED')!;
  assert.equal(row.available, false);
  assert.equal(row.reason, 'AD_LIMIT');
  const result = await beginAd(h, { kind: 'SPEED' });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'AD_LIMIT');
  assert.equal(ad.targets.length, 0, 'the command never reached beginAd');
});

test('R2-01C EXTENSION without remaining room is rejected by both preview and command', async () => {
  let full = '';
  const { h, ad } = await loadedApp(commandConfig(), (state) => {
    // Level 1 permanent allowance is 8h of the 24h maximum.
    state.ads.nextOfflineExtensionMs = 86_400_000 - 28_800_000;
    full = String(state.ads.nextOfflineExtensionMs);
  });
  assert.ok(full.length > 0);
  const row = adRow(h, 'EXTENSION')!;
  assert.equal(row.available, false);
  assert.equal(row.reason, 'AD_UNAVAILABLE');
  const result = await beginAd(h, { kind: 'EXTENSION' });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'AD_UNAVAILABLE');
  assert.equal(ad.targets.length, 0);
});

test('R2-01D BAIT with a full shared daily quota is AD_LIMIT in both preview and command', async () => {
  const { h, ad } = await loadedApp(adSupplyConfig(), (state) => {
    state.ads.usedByDay[state.ads.quotaDay] = { 'ad.premium': 1 };
  });
  const row = adRow(h, 'BAIT')!;
  assert.equal(row.available, false);
  assert.equal(row.reason, 'AD_LIMIT');
  const result = await beginAd(h, { kind: 'BAIT', baitId: 'bait.consumable' });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'AD_LIMIT');
  assert.equal(ad.targets.length, 0);
});

test('R2-01E GOLD with a zero locked reward never reaches beginAd', async () => {
  const { h, ad } = await loadedApp(commandConfig(), (state) => {
    const report = offlineReport(state, { adRewardGold: '0' });
    state.reports[report.id] = report;
  });
  assert.equal(adRow(h, 'GOLD'), undefined, 'closed/zero reports stay unpublished');
  const result = await beginAd(h, { kind: 'GOLD', reportId: 'loaded.epoch:report:1' });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'AD_UNAVAILABLE');
  assert.equal(ad.targets.length, 0);
});

test('R2-01F claimed, expired and unknown GOLD reports keep their formal reasons', async () => {
  const claimed = await loadedApp(commandConfig(), (state) => {
    const report = offlineReport(state, { adClaimed: true });
    state.reports[report.id] = report;
  });
  const claimedResult = await beginAd(claimed.h, { kind: 'GOLD', reportId: 'loaded.epoch:report:1' });
  assert.equal(claimedResult.ok, false);
  if (!claimedResult.ok) assert.equal(claimedResult.error.code, 'ALREADY_CLAIMED');

  const expired = await loadedApp(commandConfig(), (state) => {
    const report = offlineReport(state, { claimExpiresAt: state.cursorMs - 1 });
    state.reports[report.id] = report;
  });
  const expiredResult = await beginAd(expired.h, { kind: 'GOLD', reportId: 'loaded.epoch:report:1' });
  assert.equal(expiredResult.ok, false);
  if (!expiredResult.ok) assert.equal(expiredResult.error.code, 'AD_EXPIRED');

  const unknown = await readyApp(commandConfig(), new FakeAdProvider());
  const unknownResult = await beginAd(unknown, { kind: 'GOLD', reportId: 'report.missing' });
  assert.equal(unknownResult.ok, false);
  if (!unknownResult.ok) assert.equal(unknownResult.error.code, 'NOT_FOUND');
});

test('R2-01G all five legally qualified targets still hand off through the protocol', async () => {
  const cfg = adSupplyConfig();
  const { h, ad } = await loadedApp(cfg, (state) => {
    state.unspentPoints = '0';
    state.totalPointsGranted = '3';
    state.allocated.strength = '3';
    const report = offlineReport(state);
    state.reports[report.id] = report;
  });
  const preview = h.app.read.adOptions();
  for (const kind of ['SPEED', 'EXTENSION', 'RESET', 'GOLD', 'BAIT'] as const) {
    assert.equal(preview.find((option) => option.target.kind === kind)?.available, true, `${kind} is available`);
  }
  const targets: AdTarget[] = [
    { kind: 'SPEED' }, { kind: 'EXTENSION' }, { kind: 'RESET' },
    { kind: 'GOLD', reportId: 'loaded.epoch:report:1' },
    { kind: 'BAIT', baitId: 'bait.consumable' },
  ];
  const ids: string[] = [];
  for (const target of targets) {
    const result = await beginAd(h, target);
    assert.ok(result.ok, JSON.stringify(result));
    assert.ok(result.data.adRequestId);
    ids.push(result.data.adRequestId!);
    h.timers.runDelay(0);
    ad.cancel(result.data.adRequestId!);
    assert.ok((await h.app.tick()).ok);
  }
  assert.equal(ad.targets.length, 5);
  assert.deepEqual(ad.targets, targets);
  assert.equal(new Set(ids).size, 5, 'each protocol handoff reports a distinct request id');
});

test('R2-01H a business rejection keeps the normal receipt protocol and idempotency', async () => {
  const { h, ad } = await loadedApp(commandConfig(), (state) => {
    state.ads.usedByDay[state.ads.quotaDay] = { SPEED: 6 };
  });
  const current = h.app.read.commandMetadata();
  const envelope = {
    seq: current.nextSeq, expectedRevision: current.revision,
    command: { type: 'BEGIN_AD' as const, target: { kind: 'SPEED' as const } },
  };
  const revisionBefore = current.revision;
  const first = await h.app.dispatch(deep(envelope));
  assert.equal(first.ok, false);
  if (!first.ok) assert.equal(first.error.code, 'AD_LIMIT');
  const after = h.app.read.commandMetadata();
  assert.equal(after.revision, revisionBefore, 'a business rejection never changes the business revision');
  assert.equal(after.nextSeq, String(Number(current.nextSeq) + 1), 'the new legal sequence is consumed');
  const replay = await h.app.dispatch(deep(envelope));
  assert.deepEqual(replay, first, 'the stored rejection receipt is replayed');
  assert.equal(ad.targets.length, 0);
  assert.equal(h.app.read.adStatus(), undefined, 'no advertising request was fabricated');
});

test('R2-01I an active advertising request keeps the AD_IN_PROGRESS boundary', async () => {
  const { h, ad } = await loadedApp(commandConfig(), (state) => {
    state.ads.request = {
      id: `${state.saveEpoch}:ad:1`, seq: '1', status: 'SHOWING', createdAt: state.cursorMs,
      expiresAt: state.cursorMs + 60_000, target: { kind: 'SPEED' },
      quotaDay: state.ads.quotaDay, quotaGroup: 'SPEED', configVersion: state.version.configVersion,
    };
    state.ads.nextSeq = '2';
  });
  assert.equal(adRow(h, 'SPEED')!.reason, 'AD_IN_PROGRESS');
  const result = await beginAd(h, { kind: 'SPEED' });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'AD_IN_PROGRESS');
  assert.equal(ad.targets.length, 0);
});

// ---------------------------------------------------------------------------
// R2-02: stateless FROZEN initialization gate
// ---------------------------------------------------------------------------

function corruptPreview(): CorruptMarkerRecoveryPreview {
  return {
    canConfirmRecovery: true,
    domain: 'test.domain',
    identity: { generation: '4', epoch: 'epoch.old' },
    corruptMarkerSha256: 'a'.repeat(64),
    verifiedRevision: '7',
    slotsSnapshotSha256: 'b'.repeat(64),
    warning: '受控恢复预览',
    confirmation: {
      token: 'confirm.token',
      binding: {
        domain: 'test.domain',
        identity: { generation: '4', epoch: 'epoch.old' },
        expectedCorruptMarkerSha256: 'a'.repeat(64),
        expectedValidRevision: '7',
        expectedSlotsSnapshotSha256: 'b'.repeat(64),
      },
    },
  };
}

function frozenLoad(): LoadResult {
  return {
    kind: 'FROZEN',
    reason: 'TX_STATE_CORRUPT',
    confirmedFloor: '7',
    backup: { epoch: 'epoch.old', revision: '6' },
    corruptMarkerPreview: corruptPreview(),
  };
}

test('R2-02A/B a stateless FROZEN keeps its diagnostics and never reads an older VALID or EMPTY slot', async () => {
  const cfg = commandConfig();
  const h = appHarness(cfg);
  h.save.loadResult = frozenLoad();
  const init = await h.app.initialize();
  assert.ok(init.ok);
  assert.equal(init.data.state, 'ERROR');
  const frozenPersistence = deep(h.app.read.persistence());
  assert.equal(frozenPersistence.status, 'FROZEN');
  const loadCount = loads(h);
  const begun = h.save.begunEpochs.length;
  const updates: ApplicationUpdate[] = [];
  h.app.subscribe((update) => updates.push(update));

  h.save.loadResult = validStateLoad(cfg);
  const again = await h.app.initialize();
  assert.ok(again.ok);
  assert.equal(again.data.state, 'ERROR', 'the frozen gate stays visible');
  assert.equal(h.app.read.commandMetadata().runState, 'ERROR');
  assert.deepEqual(h.app.read.persistence(), frozenPersistence, 'floor, backup and preview are preserved');
  assert.equal(loads(h), loadCount, 'a frozen initialize never re-reads the repository');
  assert.equal(h.save.begunEpochs.length, begun);
  assert.equal(updates.length, 0, 'a no-op frozen initialize publishes nothing');

  h.save.loadResult = { kind: 'EMPTY' };
  const third = await h.app.initialize();
  assert.ok(third.ok);
  assert.equal(third.data.state, 'ERROR');
  assert.equal(h.save.begunEpochs.length, begun, 'an EMPTY result never authorizes a new generation');
  assert.deepEqual(h.app.read.persistence(), frozenPersistence);
});

test('R2-02C CORRUPT, UNSUPPORTED and a throwing first load stay frozen afterwards', async () => {
  const cfg = commandConfig();
  const corrupt = appHarness(cfg, { load: { kind: 'CORRUPT' } });
  assert.ok((await corrupt.app.initialize()).ok);
  const corruptPersistence = deep(corrupt.app.read.persistence());
  assert.equal(corruptPersistence.status, 'FROZEN');
  corrupt.save.loadResult = validStateLoad(cfg);
  const corruptAgain = await corrupt.app.initialize();
  assert.ok(corruptAgain.ok);
  assert.equal(corruptAgain.data.state, 'ERROR');
  assert.deepEqual(corrupt.app.read.persistence(), corruptPersistence);
  assert.equal(corrupt.save.begunEpochs.length, 0);

  const unsupported = appHarness(cfg, { load: { kind: 'UNSUPPORTED' } });
  assert.ok((await unsupported.app.initialize()).ok);
  const unsupportedPersistence = deep(unsupported.app.read.persistence());
  unsupported.save.loadResult = { kind: 'EMPTY' };
  const unsupportedAgain = await unsupported.app.initialize();
  assert.ok(unsupportedAgain.ok);
  assert.equal(unsupportedAgain.data.state, 'ERROR');
  assert.deepEqual(unsupported.app.read.persistence(), unsupportedPersistence);
  assert.equal(unsupported.save.begunEpochs.length, 0);

  const io = appHarness(cfg);
  io.save.loadThrows = true;
  const ioInit = await io.app.initialize();
  assert.equal(ioInit.ok, false);
  if (!ioInit.ok) assert.equal(ioInit.error.code, 'SAVE_IO');
  const ioPersistence = deep(io.app.read.persistence());
  assert.equal(ioPersistence.status, 'FROZEN');
  const ioLoads = loads(io);
  io.save.loadThrows = false;
  io.save.loadResult = validStateLoad(cfg);
  const ioAgain = await io.app.initialize();
  assert.ok(ioAgain.ok);
  assert.equal(ioAgain.data.state, 'ERROR');
  assert.equal(loads(io), ioLoads, 'a failed first load is not retried by initialize');
  assert.deepEqual(io.app.read.persistence(), ioPersistence);
});

test('R2-02D/E frozen diagnostics survive, corrupt-marker confirmation is gated and recovery opens writes', async () => {
  const cfg = commandConfig();
  const h = appHarness(cfg);
  h.save.loadResult = frozenLoad();
  assert.ok((await h.app.initialize()).ok);
  const preview = corruptPreview();

  const observed: { options?: RepositoryRecoverOptions } = {};
  h.save.recoverWith = (options): RecoveryResult => {
    observed.options = options;
    return { outcome: 'FAILED', reason: 'CORRUPT_MARKER_NO_VALID_SAVE' };
  };
  const wrongToken = await h.app.recoverSave({
    mode: 'CONFIRM_CORRUPT_MARKER',
    confirmation: { token: 'wrong.token', binding: preview.confirmation!.binding },
  });
  assert.equal(wrongToken.outcome, 'FAILED');
  // A valid local preview with a stale/foreign token is a concurrent-state
  // change; only the absence of any recoverable preview is NO_VALID_SAVE (FR-005).
  if (wrongToken.outcome === 'FAILED') assert.equal(wrongToken.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');
  const rejectedSubmit = observed.options as RepositoryRecoverOptions | undefined;
  assert.equal(rejectedSubmit, undefined, 'a mismatched preview token never reaches the repository');

  const rightToken = await h.app.recoverSave({ mode: 'CONFIRM_CORRUPT_MARKER', confirmation: preview.confirmation! });
  assert.equal(rightToken.outcome, 'FAILED');
  const submitted = observed.options as RepositoryRecoverOptions | undefined;
  if (submitted === undefined) assert.fail('a matching preview token must reach the repository');
  assert.equal(submitted.mode, 'CONFIRM_CORRUPT_MARKER');

  const valid = validStateLoad(cfg);
  h.save.recoverWith = (): RecoveryResult => ({ outcome: 'RECOVERED_VALID', save: valid });
  const recovered = await h.app.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'RECOVERED_VALID');
  assert.equal(h.app.read.persistence().status, 'READY');
  assert.equal(h.app.read.commandMetadata().runState, 'RUNNING');
  const current = h.app.read.commandMetadata();
  const start = await h.app.dispatch({
    seq: current.nextSeq, expectedRevision: current.revision, command: { type: 'START_FISHING' },
  });
  assert.ok(start.ok, JSON.stringify(start));
});
