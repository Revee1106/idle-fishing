/**
 * EVIDENCE_TYPE: NEW_DESIGN_PROBE
 * NOTE: Independently authored design-level probes for BE-010-R5-A1.
 *       NOT GEMINI_ORIGINAL_PROBE. Does not replace R5-A2 re-execution of
 *       Gemini's original probe-r4-independent.test.mjs.
 *
 * Fixed R4 baseline candidate: 1f45ee0294db8131a9160644ef4409f6498b8119
 * (R4 source commit: 5d380120cdb4b39801c2265f0858feb801f1a508)
 */
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import type { FilePort, GameState } from '@idle-fishing/contracts';
import { slots, transactionPath } from '../../../packages/game-application/src/save-format.ts';
import { appHarness, commandConfig, FakeAdProvider } from '../be-008/fixtures.ts';
import { openNodeStore } from '../be-009/node-store.ts';
import { FakeLifecycle, makeR2Env, versionResolver, type R2Env } from './r2-fixtures.ts';

const CANDIDATE_SHA = '1f45ee0294db8131a9160644ef4409f6498b8119';
const cfg = commandConfig(raw => { raw.persistence.autoSaveIntervalMs = 1; });
const cfgNext = commandConfig(raw => {
  raw.persistence.autoSaveIntervalMs = 1;
  raw.version.configVersion = 'cfg.r5a1.next';
});

type Entry = 'direct' | 'provider';

async function setupPersistent(
  t: TestContext,
  probeId: string,
  entry: Entry,
  options?: { init?: boolean; customVersions?: ReturnType<typeof versionResolver> },
) {
  const dir = await mkdtemp(join(tmpdir(), `idle-fishing-r5a1-${probeId.toLowerCase()}-`));
  const store = await openNodeStore(dir);
  const lifecycle = entry === 'provider' ? new FakeLifecycle() : undefined;
  let failMarker = false;
  let pause: ((state: GameState, revision: string) => Promise<void>) | undefined;
  const files: FilePort = {
    ...store.files,
    async write(name, text) {
      if (failMarker && name === transactionPath) {
        failMarker = false;
        throw new Error(`R5-A1 injected marker write failure (${probeId})`);
      }
      let state: GameState | undefined;
      let revision = '';
      if (slots.some(slot => name === slot)) {
        const env = JSON.parse(text) as { revision: string; payload: string };
        revision = env.revision;
        state = JSON.parse(env.payload) as GameState;
      }
      if (state) await pause?.(state, revision);
      await store.files.write(name, text);
    },
  };
  const env = await makeR2Env(cfg, {
    dir,
    files,
    ...(options?.customVersions ? { versions: options.customVersions } : {}),
    ...(lifecycle ? { lifecycle } : {}),
    ...(options?.init === false ? { init: false } : {}),
  });
  t.after(() => env.dispose());

  function notify(event: 'HIDE' | 'SHOW') {
    if (!lifecycle) return event === 'HIDE' ? env.app.onHide() : env.app.onShow();
    lifecycle.emit(event);
    return env.app.tick();
  }

  function hold(when: (state: GameState, revision: string) => boolean) {
    let arrived!: (state: GameState) => void;
    let release!: () => void;
    const reached = new Promise<GameState>(resolve => { arrived = resolve; });
    const gate = new Promise<void>(resolve => { release = resolve; });
    pause = async (state, revision) => {
      if (!when(state, revision)) return;
      pause = undefined;
      arrived(state);
      await gate;
    };
    t.after(release);
    return { reached, release };
  }

  function failNextWrite() {
    failMarker = true;
  }

  return { env, lifecycle, notify, hold, failNextWrite };
}

function logEvidence(probeId: string, payload: Record<string, unknown>) {
  console.log(JSON.stringify({
    evidenceType: 'NEW_DESIGN_PROBE',
    candidateSha: CANDIDATE_SHA,
    probeId,
    ...payload,
  }));
}

async function runNewAdAndAssert(
  probeId: string,
  env: R2Env,
  completeAfterMs: number,
  extra: Record<string, unknown>,
) {
  const trueLogicalAtBegin = env.clock.wall;
  const trueMonoAtBegin = env.clock.mono;
  const begin = await env.begin({ kind: 'SPEED' });
  assert.ok(begin.ok, JSON.stringify(begin));
  const afterBegin = (await env.newest())!;
  const createdReq = afterBegin.ads.request!;
  const lagMs = trueLogicalAtBegin - createdReq.createdAt;

  env.complete(createdReq.id, completeAfterMs);
  assert.ok((await env.app.tick()).ok);

  const records = await env.physical();
  const finalState = records[0]!.state;
  const finalReq = finalState.ads.request!;
  const uses = finalState.ads.usedByDay[finalReq.quotaDay]?.[finalReq.quotaGroup] ?? 0;
  const cont = await env.send({ type: 'START_FISHING' });

  logEvidence(probeId, {
    ...extra,
    trueLogicalAtBegin,
    trueMonoAtBegin,
    createdAt: createdReq.createdAt,
    expiresAt: createdReq.expiresAt,
    lagMs,
    completeAfterMs,
    receiptMono: env.clock.mono,
    receiptWall: env.clock.wall,
    finalPhysicalRevision: records[0]!.revision,
    finalCursorMs: finalState.cursorMs,
    adRequestId: finalReq.id,
    adStatus: finalReq.status,
    completedAt: finalReq.completedAt ?? null,
    failureCode: finalReq.failureCode ?? null,
    adUses: uses,
    reportsCount: Object.keys(finalState.reports).length,
    offlinePresentAfterEnd: finalState.offline !== undefined,
    startFishingAfterOk: cont.ok,
  });

  assert.equal(createdReq.createdAt, trueLogicalAtBegin,
    `${probeId}: new ad createdAt (${createdReq.createdAt}) lagged behind true logical time (${trueLogicalAtBegin}) by ${lagMs}ms`);
  assert.equal(finalReq.status, 'REWARDED',
    `${probeId}: expected REWARDED, got ${finalReq.status} (${finalReq.failureCode ?? 'none'})`);
  assert.equal(finalReq.completedAt, trueLogicalAtBegin + completeAfterMs);
  assert.equal(uses, 1);
  assert.equal(cont.ok, true);
}

test('DP-CTRL-1 [NEW_DESIGN_PROBE] control: normal HIDE -> SHOW with 0ms IO delay -> new ad REWARDED', { timeout: 15000 }, async t => {
  const { env, notify } = await setupPersistent(t, 'DP-CTRL-1', 'direct');
  env.clock.advance(1_000);
  assert.ok((await notify('HIDE')).ok);
  env.clock.advance(1_000);
  assert.ok((await notify('SHOW')).ok);
  await runNewAdAndAssert('DP-CTRL-1', env, 100, { path: 'control-0ms-io-delay' });
});

test('DP-A1 [NEW_DESIGN_PROBE] QA-01: recoverSave final report commit advances 3000ms -> new ad createdAt lags 3000ms and expires prematurely', { timeout: 15000 }, async t => {
  const { env, notify, hold, failNextWrite } = await setupPersistent(t, 'DP-A1', 'direct');
  env.clock.advance(1_000);
  assert.ok((await notify('HIDE')).ok);
  env.clock.advance(1_000);
  failNextWrite();
  const failedShow = await notify('SHOW');
  assert.equal(failedShow.ok, false);
  assert.equal(env.app.read.persistence().status, 'FROZEN');

  env.clock.advance(1_000);
  const gate = hold(state => state.offline === undefined && Object.keys(state.reports).length > 0);
  const recovering = env.app.recoverSave({ mode: 'STANDARD' });
  await gate.reached;
  env.clock.advance(3_000);
  gate.release();
  const rec = await recovering;
  assert.equal(rec.outcome, 'RECOVERED_VALID');

  await runNewAdAndAssert('DP-A1', env, 58_000, {
    path: 'recoverSave-final-report-barrier-3000ms',
    barrierAdvanceMs: 3_000,
    postRecoveryRunState: env.app.read.commandMetadata().runState,
  });
});

test('DP-A2 [NEW_DESIGN_PROBE] QA-01: normal onShow final report commit advances 65000ms -> new ad 100ms fails AD_EXPIRED', { timeout: 15000 }, async t => {
  const { env, notify, hold } = await setupPersistent(t, 'DP-A2', 'direct');
  env.clock.advance(1_000);
  assert.ok((await notify('HIDE')).ok);
  env.clock.advance(1_000);
  const gate = hold(state => state.offline === undefined && Object.keys(state.reports).length > 0);
  const showing = notify('SHOW');
  await gate.reached;
  env.clock.advance(65_000);
  gate.release();
  assert.ok((await showing).ok);

  await runNewAdAndAssert('DP-A2', env, 100, {
    path: 'onShow-final-report-barrier-65000ms',
    barrierAdvanceMs: 65_000,
    postShowRunState: env.app.read.commandMetadata().runState,
  });
});

test('DP-A3 [NEW_DESIGN_PROBE] QA-01: custom save port HIDE fails -> 65000ms elapses -> SHOW -> new ad 100ms fails AD_EXPIRED', { timeout: 15000 }, async t => {
  const ad = new FakeAdProvider();
  const { app, clock, timers, save } = appHarness(cfg, { ad });
  const init = await app.initialize();
  assert.ok(init.ok, JSON.stringify(init));

  const t0 = clock.wall;
  clock.wall = t0 - cfg.persistence.clockToleranceMs - 1;
  const failedHide = await app.onHide();
  assert.equal(failedHide.ok, false);
  assert.equal(save.committed?.state.offline, undefined);

  clock.wall = t0;
  clock.advance(65_000);
  const showRes = await app.onShow();
  assert.ok(showRes.ok, JSON.stringify(showRes));

  const trueLogicalAtBegin = clock.wall;
  const trueMonoAtBegin = clock.mono;
  const meta = app.read.commandMetadata();
  const begin = await app.dispatch({
    seq: meta.nextSeq,
    expectedRevision: meta.revision,
    command: { type: 'BEGIN_AD', target: { kind: 'SPEED' } },
  });
  assert.ok(begin.ok, JSON.stringify(begin));
  const createdReq = save.committed!.state.ads.request!;
  const lagMs = trueLogicalAtBegin - createdReq.createdAt;

  timers.runDelay(0);
  clock.advance(100);
  ad.emit(createdReq.id, {
    result: 'COMPLETED',
    receivedAtMonotonicMs: clock.mono,
    receivedAtWallMs: clock.wall,
  });
  assert.ok((await app.tick()).ok);

  const finalState = save.committed!.state;
  const finalReq = finalState.ads.request!;
  const uses = finalState.ads.usedByDay[finalReq.quotaDay]?.[finalReq.quotaGroup] ?? 0;

  logEvidence('DP-A3', {
    path: 'custom-save-port-failed-HIDE-65000ms-SHOW',
    trueLogicalAtBegin,
    trueMonoAtBegin,
    createdAt: createdReq.createdAt,
    expiresAt: createdReq.expiresAt,
    lagMs,
    completeAfterMs: 100,
    receiptMono: clock.mono,
    receiptWall: clock.wall,
    finalPhysicalRevision: save.committed!.revision,
    finalCursorMs: finalState.cursorMs,
    adRequestId: finalReq.id,
    adStatus: finalReq.status,
    completedAt: finalReq.completedAt ?? null,
    failureCode: finalReq.failureCode ?? null,
    adUses: uses,
  });

  assert.equal(createdReq.createdAt, trueLogicalAtBegin,
    `DP-A3: new ad createdAt (${createdReq.createdAt}) lagged behind true logical time (${trueLogicalAtBegin}) by ${lagMs}ms`);
  assert.equal(finalReq.status, 'REWARDED',
    `DP-A3: expected REWARDED, got ${finalReq.status} (${finalReq.failureCode ?? 'none'})`);
});

test('DP-A4 [NEW_DESIGN_PROBE] QA-01: new game initial commit advances 65000ms -> new ad 100ms fails AD_EXPIRED', { timeout: 15000 }, async t => {
  const { env, hold } = await setupPersistent(t, 'DP-A4', 'direct', { init: false });
  const gate = hold((_state, revision) => revision === '1');
  const initPromise = env.app.initialize();
  await gate.reached;
  env.clock.advance(65_000);
  gate.release();
  const init = await initPromise;
  assert.ok(init.ok, JSON.stringify(init));

  await runNewAdAndAssert('DP-A4', env, 100, {
    path: 'new-game-initial-commit-barrier-65000ms',
    barrierAdvanceMs: 65_000,
  });
});

for (const entry of ['direct', 'provider'] as const) {
  test(`DP-B1-${entry} [NEW_DESIGN_PROBE] QA-02: HIDE during final report commit -> 65000ms background -> SHOW -> new ad 100ms fails AD_EXPIRED`, { timeout: 15000 }, async t => {
    const probeId = `DP-B1-${entry}`;
    const { env, notify, hold } = await setupPersistent(t, probeId, entry);
    env.clock.advance(1_000);
    const hide1Res = await notify('HIDE');
    if (entry === 'direct') assert.ok(hide1Res.ok, JSON.stringify(hide1Res));
    assert.equal(env.app.read.commandMetadata().runState, 'BACKGROUND');
    assert.ok((await env.newest())!.offline);
    env.clock.advance(1_000);

    const gate = hold(state => state.offline === undefined && Object.keys(state.reports).length > 0);
    const showing1 = notify('SHOW');
    await gate.reached;

    const hiding2 = notify('HIDE');
    env.clock.advance(500);
    gate.release();
    const show1Drain = await showing1;
    if (entry === 'direct') assert.ok(show1Drain.ok, JSON.stringify(show1Drain));
    const hide2Res = await hiding2;

    const midDisk = (await env.newest())!;
    const midMeta = env.app.read.commandMetadata();

    env.clock.advance(65_000);
    assert.ok((await notify('SHOW')).ok);

    await runNewAdAndAssert(probeId, env, 100, {
      path: `${entry}-hide-during-final-report-commit`,
      hide2DrainResult: hide2Res,
      midBackgroundRunState: midMeta.runState,
      midBackgroundOfflineId: midDisk.offline?.id ?? null,
      midBackgroundCursorMs: midDisk.cursorMs,
      midBackgroundReportsCount: Object.keys(midDisk.reports).length,
    });
  });
}

test('DP-B2 [NEW_DESIGN_PROBE] QA-02 extra: HIDE during MIGRATING tail of restoreForeground -> 65000ms background -> SHOW -> new ad 100ms', { timeout: 15000 }, async t => {
  const versions = versionResolver(cfg, [cfgNext]);
  const { env, notify, hold } = await setupPersistent(t, 'DP-B2', 'direct', { customVersions: versions });
  env.clock.advance(1_000);
  assert.ok((await notify('HIDE')).ok);
  env.clock.advance(1_000);

  versions.setCurrent(cfgNext);
  const gate = hold(state => state.version.configVersion === cfgNext.version.configVersion);
  const showing1 = notify('SHOW');
  await gate.reached;

  const hiding2 = notify('HIDE');
  env.clock.advance(500);
  gate.release();
  assert.ok((await showing1).ok);
  const hide2Res = await hiding2;

  const midDisk = (await env.newest())!;
  const midMeta = env.app.read.commandMetadata();

  env.clock.advance(65_000);
  assert.ok((await notify('SHOW')).ok);

  await runNewAdAndAssert('DP-B2', env, 100, {
    path: 'direct-hide-during-migrating-tail',
    hide2Ok: hide2Res.ok,
    hide2Error: hide2Res.ok ? null : hide2Res.error,
    midBackgroundRunState: midMeta.runState,
    midBackgroundOfflineId: midDisk.offline?.id ?? null,
    midBackgroundCursorMs: midDisk.cursorMs,
    midBackgroundReportsCount: Object.keys(midDisk.reports).length,
    migratedConfigVersion: midDisk.version.configVersion,
  });
});
