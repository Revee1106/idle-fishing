/**
 * BE-008 application protocol acceptance: sequence/revision protocol,
 * idempotency, run-state gates, commit failure/uncertainty, delete/new-game
 * coordination and the BEGIN_AD boundary (CMD-T12/13/20/22/23/24).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Command, Result, CommandReply } from '@idle-fishing/contracts';
import {
  appHarness, commandConfig, FakeAdProvider, type AppHarness,
} from './fixtures.ts';

function deep<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function metadata(h: AppHarness) {
  return h.app.read.commandMetadata();
}

async function dispatch(h: AppHarness, command: Command, expectedRevision?: string): Promise<Result<CommandReply>> {
  const meta = metadata(h);
  return h.app.dispatch({ seq: meta.nextSeq, expectedRevision: expectedRevision ?? meta.revision, command });
}

async function readyApp(options?: Parameters<typeof appHarness>[1]): Promise<AppHarness> {
  const h = appHarness(commandConfig(), options);
  const init = await h.app.initialize();
  assert.ok(init.ok, JSON.stringify(init));
  assert.equal(init.data.state, 'RUNNING');
  return h;
}

test('CMD-T20 commands before the initial commit are rejected with zero asset changes', async () => {
  const h = appHarness(commandConfig());
  const early = await dispatch(h, { type: 'START_FISHING' }, '0');
  assert.equal(early.ok, false);
  if (!early.ok) assert.equal(early.error.code, 'NOT_RUNNING');
  assert.equal(h.app.read.player().gold, '0', 'no state exists yet');
  assert.equal(h.app.read.fishing().enabled, false);
  assert.equal(h.save.commitCount, 0);

  const init = await h.app.initialize();
  assert.ok(init.ok);
  assert.equal(h.save.commitCount, 1, 'the initial commit was confirmed before RUNNING');
  const fishing = h.app.read.fishing();
  assert.equal(fishing.phase, 'IDLE');
  assert.equal(fishing.enabled, false);
  const policies = h.app.read.policies();
  assert.deepEqual(policies.retain, []);
  assert.deepEqual(policies.sell, []);
  assert.equal(policies.overflow, 'STOP');
  assert.equal(policies.replenish.enabled, false);
  assert.equal(policies.replenish.batch, 1);
  assert.equal(policies.replenish.reserveGold, '0');
  assert.equal(policies.replenish.onInsufficient, 'STOP');

  const start = await dispatch(h, { type: 'START_FISHING' });
  assert.ok(start.ok, JSON.stringify(start));
  assert.equal(start.data.changed, true);
  assert.equal(h.app.read.fishing().enabled, true);
  assert.equal(h.app.read.fishing().phase, 'CASTING');
});

test('CMD-T12 duplicate seq+hash returns the stored receipt; conflicts and stale sequences are rejected', async () => {
  const h = await readyApp();
  const meta = metadata(h);
  const envelope = {
    seq: meta.nextSeq,
    expectedRevision: meta.revision,
    command: { type: 'BUY' as const, offerId: 'offer.rod.plus', quantity: '1' },
  };
  const first = await h.app.dispatch(deep(envelope));
  assert.ok(first.ok, JSON.stringify(first));
  assert.equal(h.app.read.player().gold, '20');
  const revisionAfter = metadata(h).revision;
  const commitsAfter = h.save.commitCount;

  const replay = await h.app.dispatch(deep(envelope));
  assert.ok(replay.ok);
  assert.deepEqual(replay.data, first.data, 'the original receipt is returned unchanged');
  assert.equal(h.app.read.player().gold, '20', 'no second charge');
  assert.equal(metadata(h).revision, revisionAfter, 'no time advance and no revision change');
  assert.equal(h.save.commitCount, commitsAfter, 'no additional commit');

  const conflict = await h.app.dispatch({
    seq: envelope.seq, expectedRevision: envelope.expectedRevision,
    command: { type: 'BUY', offerId: 'offer.line.plus', quantity: '1' },
  });
  assert.equal(conflict.ok, false);
  if (!conflict.ok) assert.equal(conflict.error.code, 'COMMAND_CONFLICT');
  assert.equal(h.app.read.player().gold, '20');

  const second = await dispatch(h, { type: 'BUY', offerId: 'offer.bait', quantity: '1' });
  assert.ok(second.ok, JSON.stringify(second));
  assert.equal(h.app.read.player().gold, '10');
  const stale = await h.app.dispatch(deep(envelope));
  assert.equal(stale.ok, false);
  if (!stale.ok) assert.equal(stale.error.code, 'STALE_COMMAND');
});

test('a failure receipt is idempotent and consumes its sequence exactly once', async () => {
  const h = await readyApp();
  const meta = metadata(h);
  const envelope = {
    seq: meta.nextSeq, expectedRevision: meta.revision,
    command: { type: 'BUY' as const, offerId: 'offer.unknown', quantity: '1' },
  };
  const first = await h.app.dispatch(deep(envelope));
  assert.equal(first.ok, false);
  if (!first.ok) assert.equal(first.error.code, 'NOT_FOUND');
  assert.equal(metadata(h).nextSeq, '2', 'the rejected sequence was consumed');
  const replay = await h.app.dispatch(deep(envelope));
  assert.deepEqual(replay, first, 'the stored rejection receipt is replayed');
  assert.equal(h.app.read.player().gold, '100');
});

test('CMD-T13 a stale expectedRevision is rejected without consuming the sequence or charging', async () => {
  const h = await readyApp();
  h.clock.advance(300);
  const tick = await h.app.tick();
  assert.ok(tick.ok, JSON.stringify(tick));
  const meta = metadata(h);
  assert.notEqual(meta.revision, '0', 'time advancement moved the business revision');

  const stale = await h.app.dispatch({
    seq: meta.nextSeq, expectedRevision: '0',
    command: { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' },
  });
  assert.equal(stale.ok, false);
  if (!stale.ok) assert.equal(stale.error.code, 'STALE_REVISION');
  assert.equal(metadata(h).nextSeq, meta.nextSeq, 'the sequence was not consumed');
  assert.equal(h.app.read.player().gold, '100');

  const retry = await dispatch(h, { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' });
  assert.ok(retry.ok, JSON.stringify(retry));
  assert.equal(h.app.read.player().gold, '20');
});

test('structural envelope errors and gaps never consume a sequence', async () => {
  const h = await readyApp();
  const base = metadata(h);
  const bad = await h.app.dispatch({ seq: '01', expectedRevision: base.revision, command: { type: 'STOP_FISHING' } });
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.equal(bad.error.code, 'INVALID_ARGUMENT');

  const gap = await h.app.dispatch({
    seq: '2', expectedRevision: base.revision, command: { type: 'STOP_FISHING' },
  });
  assert.equal(gap.ok, false);
  if (!gap.ok) assert.equal(gap.error.code, 'INVALID_ARGUMENT');

  const extra = await h.app.dispatch({
    seq: base.nextSeq, expectedRevision: base.revision,
    command: { type: 'STOP_FISHING', extra: true } as never,
  });
  assert.equal(extra.ok, false);
  if (!extra.ok) assert.equal(extra.error.code, 'INVALID_ARGUMENT');
  assert.equal(metadata(h).nextSeq, '1');
});

test('concurrent commands execute strictly FIFO on one queue', async () => {
  const h = await readyApp();
  const base = metadata(h);
  const first = h.app.dispatch({ seq: '1', expectedRevision: base.revision, command: { type: 'START_FISHING' } });
  const second = h.app.dispatch({
    seq: '2', expectedRevision: (BigInt(base.revision) + 1n).toString(), command: { type: 'STOP_FISHING' },
  });
  const [started, stopped] = await Promise.all([first, second]);
  assert.ok(started.ok, JSON.stringify(started));
  assert.ok(stopped.ok, JSON.stringify(stopped));
  assert.equal(stopped.data.changed, true, 'the stop ran after the start');
  assert.equal(h.app.read.fishing().phase, 'IDLE');
  assert.equal(h.app.read.fishing().enabled, false);
});

test('consecutive queued ticks merge and never merge across commands', async () => {
  const ad = new FakeAdProvider();
  const h = await readyApp({ ad });
  const gateCommand = dispatch(h, { type: 'BEGIN_AD', target: { kind: 'SPEED' } });
  const tickA = h.app.tick();
  const tickB = h.app.tick();
  assert.equal(tickA, tickB, 'unstarted ticks share one queued task');
  const gateResult = await gateCommand;
  assert.ok(gateResult.ok, JSON.stringify(gateResult));
  h.timers.runDelay(0);
  assert.ok((await tickA).ok);
  ad.cancel(gateResult.data.adRequestId!);
  assert.ok((await h.app.tick()).ok);
  const command = await dispatch(h, { type: 'START_FISHING' });
  assert.ok(command.ok);
  const tickC = h.app.tick();
  assert.notEqual(tickC, tickA);
  assert.ok((await tickC).ok);
});

test('COMMIT failure freezes writes, keeps the confirmed state and recovers via the repository port', async () => {
  const h = await readyApp();
  const revision = metadata(h).revision;
  h.save.nextCommit = 'FAILED';
  const failed = await dispatch(h, { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' });
  assert.equal(failed.ok, false);
  if (!failed.ok) assert.equal(failed.error.code, 'SAVE_IO');
  assert.equal(h.app.read.persistence().status, 'FROZEN');
  assert.equal(h.app.read.player().gold, '100', 'the failed candidate was not published');
  assert.equal(metadata(h).revision, revision);

  const blocked = await dispatch(h, { type: 'START_FISHING' });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.equal(blocked.error.code, 'SAVE_IO');

  const recovered = await h.app.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'RECOVERED_VALID');
  assert.equal(h.app.read.persistence().status, 'READY');
  assert.equal(h.app.read.player().gold, '100');
  const resumed = await dispatch(h, { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' });
  assert.ok(resumed.ok, JSON.stringify(resumed));
});

test('COMMIT uncertainty freezes writes and never pretends the command succeeded', async () => {
  const h = await readyApp();
  h.save.nextCommit = 'UNCERTAIN';
  const result = await dispatch(h, { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'SAVE_UNCERTAIN');
  const persistence = h.app.read.persistence();
  assert.equal(persistence.status, 'FROZEN');
  if (persistence.status === 'FROZEN') assert.equal(persistence.reason, 'SAVE_UNCERTAIN');
  const blocked = await dispatch(h, { type: 'START_FISHING' });
  assert.equal(blocked.ok, false);
});

test('a changed wall clock beyond tolerance blocks commands until it recovers', async () => {
  const h = await readyApp();
  h.clock.jumpWall(-1_000_000);
  const blocked = await dispatch(h, { type: 'START_FISHING' });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.equal(blocked.error.code, 'CLOCK_ERROR');
  assert.equal(metadata(h).nextSeq, '1');
  h.clock.jumpWall(1_000_000);
  const ok = await dispatch(h, { type: 'START_FISHING' });
  assert.ok(ok.ok);
});

test('CMD-T22 after deletion initialize reports DELETED and startNewGame creates exactly one new epoch', async () => {
  const h = await readyApp();
  const before = h.app.read.persistence();
  assert.equal(before.status, 'READY');
  const oldEpoch = before.status === 'READY' ? before.identity.epoch : '';
  const challenge = await h.app.requestDelete();
  assert.ok(challenge.ok, JSON.stringify(challenge));
  const confirmed = await h.app.confirmDelete(challenge.data.token);
  assert.ok(confirmed.ok, JSON.stringify(confirmed));
  assert.equal(h.app.read.commandMetadata().runState, 'DELETED');
  assert.deepEqual(h.app.read.persistence(), { status: 'DELETED' });
  h.save.loadResult = { kind: 'DELETED' };
  const begunBefore = h.save.begunEpochs.length;

  const reinit = await h.app.initialize();
  assert.ok(reinit.ok);
  assert.equal(reinit.data.state, 'DELETED');
  assert.equal(h.save.begunEpochs.length, begunBefore, 'initialize never auto-creates after deletion');

  const created = await h.app.startNewGame();
  assert.ok(created.ok, JSON.stringify(created));
  assert.equal(created.data.state, 'RUNNING');
  assert.equal(created.data.revision, '0');
  assert.equal(created.data.physicalRevision, '1');
  assert.equal(h.save.begunEpochs.length, begunBefore + 1);
  assert.equal(created.data.identity.epoch, h.save.committed!.epoch);
  assert.notEqual(created.data.identity.epoch, oldEpoch, 'a fresh unique epoch was allocated');
  assert.equal(h.app.read.commandMetadata().runState, 'RUNNING');
  assert.equal(h.app.read.persistence().status, 'READY');
  const start = await dispatch(h, { type: 'START_FISHING' });
  assert.ok(start.ok, JSON.stringify(start));
});

test('CMD-T23 concurrent startNewGame calls create one generation; later calls are NO_CHANGE', async () => {
  const h = await readyApp();
  const challenge = await h.app.requestDelete();
  assert.ok(challenge.ok);
  await h.app.confirmDelete(challenge.data.token);
  h.save.loadResult = { kind: 'DELETED' };
  await h.app.initialize();
  const EPOCHS = h.save.begunEpochs.length;

  const first = h.app.startNewGame();
  const second = h.app.startNewGame();
  const [one, two] = await Promise.all([first, second]);
  assert.ok(one.ok, JSON.stringify(one));
  assert.equal(two.ok, false);
  if (!two.ok) assert.equal(two.error.code, 'BUSY');
  assert.equal(h.save.begunEpochs.length, EPOCHS + 1, 'only one new epoch was begun');

  const third = await h.app.startNewGame();
  assert.equal(third.ok, false);
  if (!third.ok) {
    assert.equal(third.error.code, 'NO_CHANGE');
    assert.equal(third.error.detail, 'SAVE_ALREADY_ACTIVE');
  }
  assert.equal(h.save.begunEpochs.length, EPOCHS + 1);
});

test('CMD-T24 startNewGame never bypasses storage, run-state or initial-commit gates', async () => {
  const early = appHarness(commandConfig());
  const earlyResult = await early.app.startNewGame();
  assert.equal(earlyResult.ok, false);
  if (!earlyResult.ok) assert.equal(earlyResult.error.code, 'NOT_RUNNING');

  const corrupt = appHarness(commandConfig(), { load: { kind: 'CORRUPT' } });
  const corruptInit = await corrupt.app.initialize();
  assert.ok(corruptInit.ok);
  assert.equal(corruptInit.data.state, 'ERROR');
  const corruptStart = await corrupt.app.startNewGame();
  assert.equal(corruptStart.ok, false);
  if (!corruptStart.ok) assert.equal(corruptStart.error.code, 'SAVE_CORRUPT');

  const unsupported = appHarness(commandConfig(), { load: { kind: 'UNSUPPORTED' } });
  await unsupported.app.initialize();
  const unsupportedStart = await unsupported.app.startNewGame();
  assert.equal(unsupportedStart.ok, false);
  if (!unsupportedStart.ok) assert.equal(unsupportedStart.error.code, 'VERSION_UNSUPPORTED');

  const frozen = appHarness(commandConfig(), { load: { kind: 'FROZEN', reason: 'WRITE_CAPABILITY_UNAVAILABLE', confirmedFloor: null } });
  await frozen.app.initialize();
  const frozenStart = await frozen.app.startNewGame();
  assert.equal(frozenStart.ok, false);
  if (!frozenStart.ok) assert.equal(frozenStart.error.code, 'SAVE_IO');

  const background = await readyApp();
  const hide = await background.app.onHide();
  assert.ok(hide.ok, JSON.stringify(hide));
  const backgroundStart = await background.app.startNewGame();
  assert.equal(backgroundStart.ok, false);
  if (!backgroundStart.ok) assert.equal(backgroundStart.error.code, 'NOT_RUNNING');

  const settling = await readyApp();
  assert.ok((await settling.app.onHide()).ok);
  assert.ok((await settling.app.onShow()).ok);
  assert.equal(settling.app.read.commandMetadata().runState, 'OFFLINE_SETTLING');
  const settlingStart = await settling.app.startNewGame();
  assert.equal(settlingStart.ok, false);
  if (!settlingStart.ok) assert.equal(settlingStart.error.code, 'NOT_RUNNING');

  const uncertain = appHarness(commandConfig());
  uncertain.save.nextCommit = 'UNCERTAIN';
  const uncertainInit = await uncertain.app.initialize();
  assert.equal(uncertainInit.ok, false);
  if (!uncertainInit.ok) assert.equal(uncertainInit.error.code, 'SAVE_UNCERTAIN');
  assert.equal(uncertain.app.read.persistence().status, 'FROZEN');
  const uncertainStart = await uncertain.app.startNewGame();
  assert.equal(uncertainStart.ok, false);
  if (!uncertainStart.ok) assert.equal(uncertainStart.error.code, 'SAVE_UNCERTAIN');
});

test('an old-generation queued command never pollutes the new epoch', async () => {
  const h = await readyApp();
  const challenge = await h.app.requestDelete();
  assert.ok(challenge.ok);
  await h.app.confirmDelete(challenge.data.token);
  const newGame = h.app.startNewGame();
  const stale = h.app.dispatch({
    seq: '1', expectedRevision: '0', command: { type: 'START_FISHING' },
  });
  const [created, staleResult] = await Promise.all([newGame, stale]);
  assert.ok(created.ok, JSON.stringify(created));
  assert.equal(staleResult.ok, false);
  if (!staleResult.ok) {
    assert.equal(staleResult.error.code, 'NOT_RUNNING');
    assert.equal(staleResult.error.detail, 'SAVE_EPOCH_CHANGED');
  }
  assert.equal(h.app.read.fishing().enabled, false, 'the new generation stayed untouched');
  assert.equal(h.app.read.fishing().phase, 'IDLE');
});

test('delete challenges are one-time, expiring and bound to the current revision', async () => {
  const h = await readyApp();
  const challenge = await h.app.requestDelete();
  assert.ok(challenge.ok);
  const wrong = await h.app.confirmDelete('wrong-token');
  assert.equal(wrong.ok, false);
  if (!wrong.ok) assert.equal(wrong.error.code, 'CONFIRM_REQUIRED');

  const expiredHarness = await readyApp();
  const expiring = await expiredHarness.app.requestDelete();
  assert.ok(expiring.ok);
  expiredHarness.clock.jumpWall(expiring.data.expiresAt - expiredHarness.clock.wall + 1);
  const expired = await expiredHarness.app.confirmDelete(expiring.data.token);
  assert.equal(expired.ok, false);
  if (!expired.ok) assert.equal(expired.error.code, 'CONFIRM_REQUIRED');

  const revisionHarness = await readyApp();
  const bound = await revisionHarness.app.requestDelete();
  assert.ok(bound.ok);
  const buy = await dispatch(revisionHarness, { type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' });
  assert.ok(buy.ok, JSON.stringify(buy));
  const drifted = await revisionHarness.app.confirmDelete(bound.data.token);
  assert.equal(drifted.ok, false);
  if (drifted.ok) return;
  assert.equal(drifted.error.code, 'CONFIRM_REQUIRED');

  const replay = await h.app.confirmDelete(challenge.data.token);
  assert.ok(replay.ok, JSON.stringify(replay));
  const again = await h.app.confirmDelete(challenge.data.token);
  assert.equal(again.ok, false);
  if (!again.ok) assert.equal(again.error.code, 'CONFIRM_REQUIRED');
});

test('requestDelete requires an evidence port instead of inventing one', async () => {
  const h = await readyApp({ withEvidence: false });
  const result = await h.app.requestDelete();
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'SAVE_IO');
  assert.equal(h.save.calls.includes('clear'), false);
});

test('BEGIN_AD without an advertising capability is rejected without fabricating a request id', async () => {
  const h = await readyApp();
  const meta = metadata(h);
  const envelope = {
    seq: meta.nextSeq, expectedRevision: meta.revision,
    command: { type: 'BEGIN_AD' as const, target: { kind: 'SPEED' as const } },
  };
  const result = await h.app.dispatch(deep(envelope));
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.error.code, 'AD_UNAVAILABLE');
    assert.equal(result.error.detail?.includes('adRequestId'), false);
  }
  assert.equal(metadata(h).nextSeq, '2', 'the sequence is consumed by the business rejection');
  const replay = await h.app.dispatch(deep(envelope));
  assert.deepEqual(replay, result, 'the rejection receipt is idempotent');
  assert.equal(h.app.read.player().gold, '100');
});

test('BEGIN_AD hands the validated target to the injected coordinator and returns its request id', async () => {
  const ad = new FakeAdProvider();
  const h = await readyApp({ ad });
  const meta = metadata(h);
  const result = await h.app.dispatch({
    seq: meta.nextSeq, expectedRevision: meta.revision,
    command: { type: 'BEGIN_AD', target: { kind: 'SPEED' } },
  });
  assert.ok(result.ok, JSON.stringify(result));
  h.timers.runDelay(0);
  assert.ok(result.data.adRequestId);
  assert.equal(result.data.adRequestId, ad.requestIds[0]);
  assert.equal(result.data.changed, false);
  assert.deepEqual(ad.targets, [{ kind: 'SPEED' }]);
  assert.ok(Number(metadata(h).revision) > Number(meta.revision), 'the created request is a real commit');

  ad.cancel(result.data.adRequestId!);
  assert.ok((await h.app.tick()).ok);

  const unknownGold = await dispatch(h, { type: 'BEGIN_AD', target: { kind: 'GOLD', reportId: 'report.unknown' } });
  assert.equal(unknownGold.ok, false);
  if (!unknownGold.ok) assert.equal(unknownGold.error.code, 'NOT_FOUND');
  const badTarget = await h.app.dispatch({
    seq: metadata(h).nextSeq, expectedRevision: metadata(h).revision,
    command: { type: 'BEGIN_AD', target: { kind: 'SPEED', reward: '999' } } as never,
  });
  assert.equal(badTarget.ok, false);
  if (!badTarget.ok) assert.equal(badTarget.error.code, 'INVALID_ARGUMENT');
});
