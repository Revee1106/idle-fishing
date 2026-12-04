import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { GameState } from '@idle-fishing/contracts';
import { unwrap } from '../be-008/fixtures.ts';
import { hour, offlineApp, start } from './offline-fixture.ts';

test('SAVE-T06 / APP-T03: exit a separate process during hour 4, reopen checkpoint 3h and compare all state', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'be009-crash-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const crashed = join(temp, 'crashed');
  const clean = join(temp, 'uninterrupted');
  const initial = await offlineApp(crashed, () => start);
  unwrap(await initial.app.initialize());
  const meta = initial.app.read.commandMetadata();
  unwrap(await initial.app.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'START_FISHING' } }));
  unwrap(await initial.app.onHide());
  await cp(crashed, clean, { recursive: true });

  const child = spawnSync(process.execPath, [fileURLToPath(new URL('./offline-crash.ts', import.meta.url)), crashed],
    { encoding: 'utf8', timeout: 45000 });
  assert.equal(child.status, 76, child.stdout + child.stderr);
  const interrupted = JSON.parse(child.stdout.trim());
  assert.equal(interrupted.interruptedAt, start + 4 * hour);
  assert.equal(interrupted.checkpoint, start + 3 * hour);
  const resume = await offlineApp(crashed, () => start + 8 * hour);
  const stopped = await resume.repo.load();
  assert.equal(stopped.kind, 'VALID');
  const session = (stopped.state as GameState).offline;
  assert.ok(session);
  assert.equal(session.id, interrupted.id);
  assert.equal(session.settledUntil, start + 3 * hour);
  assert.equal(session.deadline, start + 8 * hour);
  assert.equal(session.target, session.deadline);
  assert.ok(BigInt(session.acc.successes) >= 2n);
  assert.deepEqual(session.acc.baitOverflow['bait.consumable'], {
    granted: '1', overflow: (BigInt(session.acc.successes) * 5n - 1n).toString(),
  });

  const uninterrupted = await offlineApp(clean, () => start + 8 * hour);
  const resumedInit = unwrap(await resume.app.initialize());
  const regularInit = unwrap(await uninterrupted.app.initialize());
  assert.deepEqual(resumedInit.reportIds, regularInit.reportIds);
  assert.equal(resumedInit.reportIds.length, 1);
  const final = await resume.repo.load();
  const comparison = await uninterrupted.repo.load();
  assert.equal(final.kind, 'VALID');
  assert.equal(comparison.kind, 'VALID');
  assert.deepEqual(final.state, comparison.state);
  const report = unwrap(resume.app.read.reports({ limit: 10 })).items[0];
  assert.equal(report.sessionId, session.id);
  assert.deepEqual(report.acc.baitOverflow, session.acc.baitOverflow);
  assert.equal(report.acc.fishingMs + report.acc.pausedMs, 8 * hour);
});

test('CLOCK-T02: 48-hour jump settles only the eight-hour allowance and advances the rest as world time', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'be009-clock-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const initial = await offlineApp(temp, () => start);
  unwrap(await initial.app.initialize());
  const resumed = await offlineApp(temp, () => start + 48 * hour);
  unwrap(await resumed.app.initialize());
  const report = unwrap(resumed.app.read.reports({ limit: 10 })).items[0];
  assert.equal(report.acc.fishingMs + report.acc.pausedMs, 8 * hour);
  assert.equal(report.acc.lostMs, 40 * hour);
  assert.equal(report.endedAt, start + 48 * hour);
  assert.equal(report.adRewardGold, '0');
});
