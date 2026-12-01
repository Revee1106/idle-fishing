/**
 * FE-001 Formal Application Framework & Contract Integration Automated Test Suite.
 *
 * Covers:
 * - Work Package A: ShellRouter (register/enter/back/replace/reenter/paired cleanup/destroy)
 *   and ViewportSafeArea (narrow portrait, mobile notched portrait, landscape, scale bounds)
 * - Contract & Mock Isolation: import-type-only consumption of @idle-fishing/contracts,
 *   zero copied contract definitions, production entry zero mock imports & fail-closed unbound state
 * - CMD-T20 / Command feedback: pre-initial-commit gate, formal dispatch/CommandReply,
 *   BUSY, STALE_REVISION refresh without optimistic assets, SAVE_UNCERTAIN freeze
 * - APP-T01..T04: business-revision-unchanged updates, online BAIT_REWARD_OVERFLOW + commit gate,
 *   offline report baitOverflow summary + checkpoint idempotency, unsubscribe/error-isolation/destroy
 * - SAVE-T13..T14: controlled corrupt-marker preview & bound confirmation,
 *   CONCURRENT_RECOVERY_STATE_CHANGED re-preview, unconfirmable preview refusal
 * - CMD-T22..T24 & SAVE-T15: DELETED -> startNewGame happy path, concurrent/active duplicate guard,
 *   forbid freeze bypass, mid-creation interrupt recovery
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import type {
  ApplicationApi,
  ApplicationUpdate,
  CommandEnvelope,
  CommandReply,
  ControlledCorruptMarkerRecoveryConfirmation,
  CorruptMarkerRecoveryPreview,
  Id,
  Nat,
  PersistenceView,
  RecoverSaveRequest,
  RecoveryResult,
  Result,
  RunState,
  StartNewGameReply,
} from '@idle-fishing/contracts';
import { createProductionAppShell } from '../../../apps/game-client/assets/scripts/app/FormalAppEntry';
import { ShellRouter } from '../../../apps/game-client/assets/scripts/app/ShellNavigation';
import {
  computeCanvasSafeTransform,
  computeViewportSafeAreaLayout,
} from '../../../apps/game-client/assets/scripts/app/ViewportSafeArea';
import {
  createExplicitDevMockShell,
  createMockCorruptMarkerPreview,
  createSampleOfflineReport,
  MockApplicationApi,
} from '../../../apps/game-client/assets/scripts/testing/MockApplicationApi';

const REPO_ROOT = process.cwd();

describe('FE-001 Work Package A — Shell Navigation & Responsive Viewport/SafeArea', () => {
  it('FE001-NAV-01: register, navigate, back, replace, idempotent re-entry, paired cleanups & destroy', () => {
    const router = new ShellRouter();
    const events: string[] = [];
    let homeCleanups = 0;
    let reportsCleanups = 0;

    router.register({
      id: 'home',
      onEnter: (ctx) => {
        events.push('enter:home');
        ctx.trackCleanup(() => {
          homeCleanups += 1;
          events.push('cleanup:home');
        });
      },
      onReenter: () => events.push('reenter:home'),
      onExit: () => events.push('exit:home'),
      onDestroy: () => events.push('destroy:home'),
    });
    router.register({
      id: 'reports',
      onEnter: (ctx) => {
        events.push('enter:reports');
        ctx.trackCleanup(() => {
          reportsCleanups += 1;
          events.push('cleanup:reports');
        });
      },
      onExit: () => events.push('exit:reports'),
      onDestroy: () => events.push('destroy:reports'),
    });
    router.register({
      id: 'recovery',
      onEnter: () => events.push('enter:recovery'),
      onDestroy: () => events.push('destroy:recovery'),
    });

    assert.equal(router.navigate('home'), true);
    assert.equal(router.getCurrentId(), 'home');
    // Re-entering current page must NOT double-mount or run exit cleanup
    assert.equal(router.navigate('home'), true);
    assert.equal(homeCleanups, 0);
    assert.deepEqual(router.getStack(), ['home']);

    // Navigate forward -> home cleans up once
    assert.equal(router.navigate('reports'), true);
    assert.equal(homeCleanups, 1);
    assert.deepEqual(router.getStack(), ['home', 'reports']);

    // Back -> reports cleans up, home re-mounts
    assert.equal(router.back(), true);
    assert.equal(reportsCleanups, 1);
    assert.equal(router.getCurrentId(), 'home');

    // Replace -> replaces top without growing stack
    assert.equal(router.replace('recovery'), true);
    assert.equal(homeCleanups, 2);
    assert.deepEqual(router.getStack(), ['recovery']);

    // Destroy tears down all pages and blocks late navigation
    router.destroy();
    assert.equal(router.isDisposed(), true);
    assert.equal(router.navigate('home'), false);
    assert.ok(events.includes('reenter:home'));
    assert.ok(events.includes('destroy:home'));
    assert.ok(events.includes('destroy:reports'));
    assert.ok(events.includes('destroy:recovery'));
  });

  it('FE001-VP-01: narrow portrait, notched mobile portrait, and landscape safe-area layouts stay reachable', () => {
    const narrow = computeViewportSafeAreaLayout({ visibleWidth: 320, visibleHeight: 568 }, { top: 20, bottom: 16 });
    assert.equal(narrow.orientation, 'PORTRAIT');
    assert.equal(narrow.buttonsReachable, true);
    assert.equal(narrow.bannerVisible, true);
    assert.equal(narrow.safeInsets.top, 20);

    const notchedPortrait = computeViewportSafeAreaLayout(
      { visibleWidth: 390, visibleHeight: 844 },
      { top: 47, bottom: 34, left: 0, right: 0 }
    );
    assert.equal(notchedPortrait.orientation, 'PORTRAIT');
    assert.equal(notchedPortrait.buttonsReachable, true);
    assert.equal(notchedPortrait.bannerVisible, true);
    assert.equal(notchedPortrait.contentRect.y, 47);

    const landscape = computeViewportSafeAreaLayout(
      { visibleWidth: 844, visibleHeight: 390 },
      { top: 0, bottom: 21, left: 44, right: 44 }
    );
    assert.equal(landscape.orientation, 'LANDSCAPE');
    assert.equal(landscape.buttonsReachable, true);
    assert.equal(landscape.bannerVisible, true);
    assert.equal(landscape.contentRect.x, 44);
  });
});

describe('FE-001 Contract Hygiene & Production vs Mock Isolation', () => {
  it('FE001-CONTRACT-01: FE-001 scripts consume @idle-fishing/contracts strictly via import type with zero mock leaks in production entry', () => {
    const prodFiles = [
      'apps/game-client/assets/scripts/app/FormalAppController.ts',
      'apps/game-client/assets/scripts/app/FormalAppEntry.ts',
      'apps/game-client/assets/scripts/ui/FormalShellView.ts',
      'apps/game-client/assets/scripts/bootstrap/BootEntry.ts',
    ];
    for (const rel of prodFiles) {
      const src = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      assert.equal(
        /(?:import|from|require)\s*[\s\S]{0,80}(?:MockApplicationApi|assets\/scripts\/testing|\.\.\/testing\/)/.test(
          codeOnly
        ),
        false,
        `Production file ${rel} must NEVER import testing Mock`
      );
      if (codeOnly.includes('@idle-fishing/contracts')) {
        assert.equal(
          /import\s+(?!type\b)[^;]*['"]@idle-fishing\/contracts['"]/.test(codeOnly),
          false,
          `${rel} must consume @idle-fishing/contracts strictly via import type`
        );
      }
      // Ensure FE did not duplicate core contract type definitions locally
      assert.equal(
        /export\s+(?:interface|type)\s+(?:ApplicationApi|ReadApi|ApplicationUpdate|CorruptMarkerRecoveryPreview|ControlledCorruptMarkerRecoveryConfirmation|StartNewGameReply|GameState|CommandReply)\b/.test(
          codeOnly
        ),
        false,
        `${rel} must NOT duplicate contract types`
      );
    }
  });

  it('FE001-ISOLATION-01: production entry stays PRODUCTION_UNBOUND without silent mock fallback', async () => {
    const prod = createProductionAppShell(null);
    assert.equal(prod.bindingMode, 'PRODUCTION_UNBOUND');
    assert.equal(prod.controller.getState().bound, false);
    assert.equal(prod.controller.getState().canDispatchBusinessCommands, false);
    assert.equal(prod.controller.getState().canStartNewGame, false);

    const initRes = await prod.controller.initialize();
    assert.equal(initRes.ok, false);
    if (!initRes.ok) {
      assert.equal(initRes.error.code, 'NOT_RUNNING');
    }

    const cmdRes = await prod.controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(cmdRes.ok, false);
    const newGameRes = await prod.controller.startNewGame();
    assert.equal(newGameRes.ok, false);

    assert.throws(() => {
      createExplicitDevMockShell({ explicitDevMock: false as unknown as true });
    });

    prod.controller.destroy();
    prod.router.destroy();
  });
});

describe('FE-001 Pre-Initial-Commit Gate & Formal Command Receipts (CMD-T20)', () => {
  it('CMD-T20: blocks business commands before initial save confirmation, then dispatches with seq & expectedRevision', async () => {
    const { controller, mock } = createExplicitDevMockShell({ explicitDevMock: true });

    // Before initialize() completes (INITIALIZING), business commands must be blocked without invoking backend dispatch
    assert.equal(controller.getState().canDispatchBusinessCommands, false);
    const blocked = await controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) {
      assert.equal(blocked.error.code, 'NOT_RUNNING');
    }
    assert.equal(mock.calls.filter((c) => c.method === 'dispatch').length, 0);

    // Initialize -> RUNNING + READY
    const initRes = await controller.initialize();
    assert.equal(initRes.ok, true);
    assert.equal(controller.getState().runState, 'RUNNING');
    assert.equal(controller.getState().persistence.status, 'READY');
    assert.equal(controller.getState().canDispatchBusinessCommands, true);

    // Dispatch START_FISHING -> verifies exact seq=1, expectedRevision='0'
    const startRes = await controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(startRes.ok, true);
    const dispatchCalls = mock.calls.filter((c) => c.method === 'dispatch');
    assert.equal(dispatchCalls.length, 1);
    assert.deepEqual(dispatchCalls[0].arg, {
      seq: '1',
      expectedRevision: '0',
      command: { type: 'START_FISHING' },
    });
    assert.equal(controller.getState().revision, '1');
    assert.equal(controller.getState().fishing?.enabled, true);

    controller.destroy();
  });

  it('FE001-CMD-FEEDBACK-01: handles CommandReply baitOverflow, BUSY, STALE_REVISION refresh, and SAVE_UNCERTAIN without optimistic assets', async () => {
    const { controller, mock } = createExplicitDevMockShell({
      explicitDevMock: true,
      scenario: { initialGold: '500' },
    });
    await controller.initialize();

    // 1. Success CommandReply carrying baitOverflow & notice
    mock.setNextDispatchHandler(async () => ({
      ok: true,
      data: {
        changed: true,
        revision: '1',
        goldDelta: '0',
        fishIds: [],
        objectIds: ['reward:1'],
        notices: ['BAIT_REWARD_OVERFLOW', 'ACHIEVEMENT_DONE'],
        baitOverflow: [{ code: 'BAIT_REWARD_OVERFLOW', baitId: 'bait.worm', granted: '1', overflow: '4' }],
      },
    }));
    const okRes = await controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(okRes.ok, true);
    const cmdNotices = controller.getState().notices.filter((n) => n.source === 'COMMAND_REPLY');
    assert.equal(cmdNotices.some((n) => n.kind === 'BAIT_OVERFLOW' && n.baitId === 'bait.worm' && n.overflow === '4'), true);
    assert.equal(cmdNotices.some((n) => n.kind === 'INFO' && n.code === 'ACHIEVEMENT_DONE'), true);

    // 2. BUSY error -> gold unchanged, retryable=true
    mock.setNextDispatchHandler(async () => ({
      ok: false,
      error: { code: 'BUSY', detail: 'QUEUE_BUSY', retryable: true },
    }));
    const busyRes = await controller.dispatchCommand({ type: 'STOP_FISHING' });
    assert.equal(busyRes.ok, false);
    assert.equal(controller.getState().lastCommand?.errorCode, 'BUSY');
    assert.equal(controller.getState().lastCommand?.retryable, true);
    assert.equal(controller.getState().player?.gold, '500');

    // 3. STALE_REVISION -> refreshes projection from ReadApi without optimistic mutation
    mock.setNextDispatchHandler(async () => ({
      ok: false,
      error: { code: 'STALE_REVISION', detail: 'OUTDATED', retryable: true },
    }));
    const staleRes = await controller.dispatchCommand({ type: 'STOP_FISHING' });
    assert.equal(staleRes.ok, false);
    assert.equal(controller.getState().lastCommand?.errorCode, 'STALE_REVISION');
    assert.equal(controller.getState().player?.gold, '500');

    // 4. SAVE_UNCERTAIN -> persistence transitions to FROZEN and business commands lock immediately
    mock.setNextDispatchHandler(async () => {
      mock.setPersistenceAndRunState(
        'RECOVERING',
        { status: 'FROZEN', reason: 'PENDING_RECOVERY_REQUIRED', confirmedFloor: '1' },
        ['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']
      );
      return { ok: false, error: { code: 'SAVE_UNCERTAIN', detail: 'IO_AMBIGUOUS', retryable: false } };
    });
    const uncRes = await controller.dispatchCommand({ type: 'STOP_FISHING' });
    assert.equal(uncRes.ok, false);
    assert.equal(controller.getState().persistence.status, 'FROZEN');
    assert.equal(controller.getState().canDispatchBusinessCommands, false);
    assert.equal(controller.getState().recommendedRoute, 'recovery');

    controller.destroy();
  });
});

describe('FE-001 ApplicationUpdate Notifications & Offline Overflow (APP-T01..T04)', () => {
  it('APP-T01: refreshes runState & persistence when business revision stays strictly unchanged (never forged)', async () => {
    const { controller, mock } = createExplicitDevMockShell({ explicitDevMock: true });
    const observed: { runState: string; persistence: string; revision: string; reasons: readonly string[] }[] = [];
    controller.subscribe((s) => {
      observed.push({
        runState: s.runState,
        persistence: s.persistence.status,
        revision: s.revision,
        reasons: s.lastUpdateReasons,
      });
    });

    await controller.initialize();
    assert.equal(controller.getState().revision, '0');
    assert.equal(controller.getState().runState, 'RUNNING');
    assert.ok(observed.some((o) => o.runState === 'OFFLINE_SETTLING' && o.revision === '0'));

    // RUNNING -> BACKGROUND -> RUNNING (revision stays '0')
    await mock.onHide();
    assert.equal(controller.getState().runState, 'BACKGROUND');
    assert.equal(controller.getState().revision, '0');
    assert.equal(controller.getState().canDispatchBusinessCommands, false);

    await mock.onShow();
    assert.equal(controller.getState().runState, 'RUNNING');
    assert.equal(controller.getState().revision, '0');

    // READY -> FROZEN -> READY (revision stays '0')
    mock.setPersistenceAndRunState(
      'RECOVERING',
      { status: 'FROZEN', reason: 'IO_UNAVAILABLE', confirmedFloor: '1' },
      ['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']
    );
    assert.equal(controller.getState().persistence.status, 'FROZEN');
    assert.equal(controller.getState().revision, '0');

    mock.setPersistenceAndRunState(
      'RUNNING',
      { status: 'READY', identity: { generation: '1', epoch: 'epoch.mock.1' }, revision: '1' },
      ['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']
    );
    assert.equal(controller.getState().persistence.status, 'READY');
    assert.equal(controller.getState().revision, '0');

    // READY -> DELETED (revision stays '0')
    const delChallenge = await mock.requestDelete();
    assert.equal(delChallenge.ok, true);
    if (delChallenge.ok) {
      await mock.confirmDelete(delChallenge.data.token);
    }
    assert.equal(controller.getState().runState, 'DELETED');
    assert.equal(controller.getState().persistence.status, 'DELETED');
    assert.equal(controller.getState().revision, '0');
    assert.equal(controller.getState().recommendedRoute, 'deleted');

    controller.destroy();
  });

  it('APP-T02: delivers online BAIT_REWARD_OVERFLOW only after commit succeeds; UI consumption never re-grants rewards', async () => {
    const { controller, mock } = createExplicitDevMockShell({ explicitDevMock: true });
    await controller.initialize();

    // Commit fails/uncertain -> MUST NOT publish formal success notice
    mock.simulateOnlineBaitOverflow('bait.premium', '1', '3', false);
    assert.equal(controller.getState().notices.length, 0);
    assert.equal(controller.getState().persistence.status, 'FROZEN');
    assert.equal(mock.getRewardGrantCount(), 0);

    // Recover & simulate committed online BAIT_REWARD_OVERFLOW
    await controller.recoverStandard();
    mock.simulateOnlineBaitOverflow('bait.worm', '1', '4', true);
    assert.equal(mock.getRewardGrantCount(), 1);
    assert.equal(controller.getState().notices.length, 1);
    const notice = controller.getState().notices[0];
    assert.equal(notice.source, 'SUBSCRIPTION');
    assert.equal(notice.kind, 'BAIT_OVERFLOW');
    assert.equal(notice.code, 'BAIT_REWARD_OVERFLOW');
    assert.equal(notice.baitId, 'bait.worm');
    assert.equal(notice.granted, '1');
    assert.equal(notice.overflow, '4');

    // Dismissing notice in UI must NEVER re-trigger backend dispatch or reward grant
    const dispatchBefore = mock.calls.filter((c) => c.method === 'dispatch').length;
    controller.dismissNotice(notice.id);
    assert.equal(controller.getState().notices.length, 0);
    assert.equal(mock.calls.filter((c) => c.method === 'dispatch').length, dispatchBefore);
    assert.equal(mock.getRewardGrantCount(), 1);

    controller.destroy();
  });

  it('APP-T03: projects OfflineReport.acc.baitOverflow summary without double-counting across checkpoint recovery refreshes', async () => {
    const rep = createSampleOfflineReport('epoch.mock.1:report:1', {
      'bait.worm': { granted: '2', overflow: '5' },
      'bait.shrimp': { granted: '0', overflow: '3' },
    });
    const { controller, mock } = createExplicitDevMockShell({
      explicitDevMock: true,
      scenario: { initialReports: [rep] },
    });

    await controller.initialize();
    const summary1 = controller.getState().offlineOverflowSummary;
    assert.equal(summary1.length, 2);
    // Stable UTF-16 key sort: bait.shrimp before bait.worm
    assert.deepEqual(summary1[0], {
      reportId: 'epoch.mock.1:report:1',
      baitId: 'bait.shrimp',
      granted: '0',
      overflow: '3',
      adClaimed: false,
    });
    assert.deepEqual(summary1[1], {
      reportId: 'epoch.mock.1:report:1',
      baitId: 'bait.worm',
      granted: '2',
      overflow: '5',
      adClaimed: false,
    });

    // Simulate checkpoint recovery / repeated ReadApi refresh -> overflow summary stays identical (zero double-counting)
    mock.setPersistenceAndRunState(
      'RUNNING',
      { status: 'READY', identity: { generation: '1', epoch: 'epoch.mock.1' }, revision: '2' },
      ['PERSISTENCE_CHANGED']
    );
    assert.deepEqual(controller.getState().offlineOverflowSummary, summary1);

    controller.destroy();
  });

  it('APP-T04: enforces idempotent unsubscribe, listener exception isolation, destroy cleanup & late async callback protection', async () => {
    const { controller, mock } = createExplicitDevMockShell({ explicitDevMock: true });
    let siblingCalls = 0;

    const unsubBad = controller.subscribe(() => {
      throw new Error('view-listener-fault');
    });
    const unsubGood = controller.subscribe(() => {
      siblingCalls += 1;
    });

    await controller.initialize();
    assert.ok(siblingCalls > 0);
    assert.ok(controller.getListenerErrorCount() > 0);

    // Repeated unsubscribe is idempotent
    unsubBad();
    unsubBad();
    unsubGood();
    unsubGood();

    // Queue an in-flight async dispatch, then destroy BEFORE it resolves
    let resolveLate!: (v: Result<CommandReply>) => void;
    const latePromise = new Promise<Result<CommandReply>>((r) => {
      resolveLate = r;
    });
    mock.setNextDispatchHandler(() => latePromise);

    let postDestroyNotified = false;
    controller.subscribe(() => {
      if (controller.isDestroyed()) {
        postDestroyNotified = true;
      }
    });

    const inflight = controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(mock.getSubscriberCount(), 1);
    controller.destroy();
    assert.equal(mock.getSubscriberCount(), 0);
    assert.equal(controller.isDestroyed(), true);

    // Late resolution arrives AFTER destroy -> must be ignored cleanly
    resolveLate({
      ok: true,
      data: { changed: true, revision: '99', goldDelta: '100', fishIds: [], objectIds: [], notices: ['LATE'] },
    });
    const res = await inflight;
    assert.equal(res.ok, false);
    assert.equal(postDestroyNotified, false);
    assert.equal(controller.getState().revision, '0');
    assert.equal(controller.getState().notices.length, 0);
  });
});

describe('FE-001 Controlled Corrupt-Marker Recovery Confirmation (SAVE-T13, SAVE-T14)', () => {
  it('SAVE-T13: preview -> bound ControlledCorruptMarkerRecoveryConfirmation -> RECOVERED_VALID; token replay rejected', async () => {
    const preview = createMockCorruptMarkerPreview({
      domain: 'idle_fishing_formal',
      generation: '1',
      epoch: 'epoch.mock.1',
      markerSha256: 'sha256-corrupt-marker-v1',
      validRevision: '5',
      slotsSnapshotSha256: 'sha256-slots-v5',
      token: 'confirm-token-1',
    });
    const { controller, mock } = createExplicitDevMockShell({
      explicitDevMock: true,
      scenario: {
        initialRunState: 'RECOVERING',
        initialPersistence: {
          status: 'FROZEN',
          reason: 'TX_STATE_CORRUPT',
          confirmedFloor: '5',
          backupRevision: '5',
          corruptMarkerPreview: preview,
        },
      },
    });

    await controller.initialize();
    assert.equal(controller.getState().persistence.status, 'FROZEN');
    assert.equal(controller.getState().canConfirmCorruptMarker, true);
    assert.equal(controller.getState().canDispatchBusinessCommands, false);
    assert.equal(controller.getState().corruptMarkerPreview?.canConfirmRecovery, true);

    const savedConfirmation: ControlledCorruptMarkerRecoveryConfirmation =
      preview.canConfirmRecovery ? preview.confirmation : (null as never);

    const rec = await controller.confirmCorruptMarkerRecovery();
    assert.equal(rec.outcome, 'RECOVERED_VALID');
    assert.equal(controller.getState().persistence.status, 'READY');
    assert.equal(controller.getState().runState, 'RUNNING');
    assert.equal(controller.getState().canDispatchBusinessCommands, true);

    // Verify exact bound confirmation payload was sent to ApplicationApi.recoverSave
    const recoverCalls = mock.calls.filter((c) => c.method === 'recoverSave');
    assert.equal(recoverCalls.length, 1);
    assert.deepEqual(recoverCalls[0].arg, {
      mode: 'CONFIRM_CORRUPT_MARKER',
      confirmation: savedConfirmation,
    });

    // Replaying the consumed confirmation token directly against ApplicationApi must fail with CONCURRENT_RECOVERY_STATE_CHANGED
    const replay = await mock.recoverSave({
      mode: 'CONFIRM_CORRUPT_MARKER',
      confirmation: savedConfirmation,
    });
    assert.equal(replay.outcome, 'FAILED');
    if (replay.outcome === 'FAILED') {
      assert.equal(replay.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');
    }

    controller.destroy();
  });

  it('SAVE-T14: concurrent state drift returns CONCURRENT_RECOVERY_STATE_CHANGED, refreshes preview & refuses old confirmation', async () => {
    const preview1 = createMockCorruptMarkerPreview({
      markerSha256: 'sha256-corrupt-marker-v1',
      validRevision: '5',
      slotsSnapshotSha256: 'sha256-slots-v5',
      token: 'confirm-token-1',
    });
    const preview2 = createMockCorruptMarkerPreview({
      markerSha256: 'sha256-corrupt-marker-v1',
      validRevision: '6',
      slotsSnapshotSha256: 'sha256-slots-v6-different-valid-save',
      token: 'confirm-token-2',
    });

    const { controller, mock } = createExplicitDevMockShell({ explicitDevMock: true });
    await controller.initialize();
    mock.installCorruptMarkerFreeze(preview1, '5');
    assert.equal(controller.getState().canConfirmCorruptMarker, true);

    // Another tab/process replaces save slots with a DIFFERENT valid save (rev 6) BEFORE user clicks confirm!
    mock.simulateConcurrentCorruptMarkerDrift(preview2);

    const driftRes = await controller.confirmCorruptMarkerRecovery();
    assert.equal(driftRes.outcome, 'FAILED');
    if (driftRes.outcome === 'FAILED') {
      assert.equal(driftRes.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');
    }
    // Must stay FROZEN, forbid writes, set requiresReconfirmation=true, and show refreshed rev=6 preview
    assert.equal(controller.getState().persistence.status, 'FROZEN');
    assert.equal(controller.getState().canDispatchBusinessCommands, false);
    assert.equal(controller.getState().lastRecovery?.requiresReconfirmation, true);
    assert.equal(controller.getState().corruptMarkerPreview?.verifiedRevision, '6');

    // Only after user inspects the refreshed preview2 and explicitly confirms AGAIN can recovery succeed
    const secondConfirm = await controller.confirmCorruptMarkerRecovery();
    assert.equal(secondConfirm.outcome, 'RECOVERED_VALID');
    assert.equal(controller.getState().persistence.status, 'READY');
    assert.equal(controller.getState().runState, 'RUNNING');

    // Also verify unconfirmable preview (canConfirmRecovery=false) refuses confirmation cleanly
    const unconfirmable = createMockCorruptMarkerPreview({
      markerSha256: 'sha256-bad',
      validRevision: '6',
      slotsSnapshotSha256: 'sha256-none',
      token: 'unused',
      canConfirm: false,
    });
    mock.installCorruptMarkerFreeze(unconfirmable, '6');
    assert.equal(controller.getState().canConfirmCorruptMarker, false);
    const refused = await controller.confirmCorruptMarkerRecovery();
    assert.equal(refused.outcome, 'FAILED');
    if (refused.outcome === 'FAILED') {
      assert.equal(refused.reason, 'CORRUPT_MARKER_NO_VALID_SAVE');
    }

    controller.destroy();
  });
});

describe('FE-001 Explicit startNewGame Gate & Recovery Boundaries (CMD-T22..T24, SAVE-T15)', () => {
  it('CMD-T22: initialize() on DELETED stays DELETED; startNewGame() creates one new epoch and enters RUNNING', async () => {
    const { controller, mock } = createExplicitDevMockShell({
      explicitDevMock: true,
      scenario: {
        initialRunState: 'DELETED',
        initialPersistence: { status: 'DELETED' },
      },
    });

    const initRes = await controller.initialize();
    assert.equal(initRes.ok, true);
    if (initRes.ok) {
      assert.equal(initRes.data.state, 'DELETED');
    }
    assert.equal(controller.getState().runState, 'DELETED');
    assert.equal(controller.getState().persistence.status, 'DELETED');
    assert.equal(controller.getState().canStartNewGame, true);
    assert.equal(controller.getState().canDispatchBusinessCommands, false);
    assert.equal(mock.getCreatedEpochs().length, 0);

    const newRes = await controller.startNewGame();
    assert.equal(newRes.ok, true);
    if (newRes.ok) {
      assert.equal(newRes.data.state, 'RUNNING');
      assert.equal(newRes.data.physicalRevision, '1');
      assert.equal(newRes.data.revision, '0');
    }
    assert.equal(mock.getCreatedEpochs().length, 1);
    assert.equal(controller.getState().runState, 'RUNNING');
    assert.equal(controller.getState().persistence.status, 'READY');
    assert.equal(controller.getState().canStartNewGame, false);
    assert.equal(controller.getState().canDispatchBusinessCommands, true);

    controller.destroy();
  });

  it('CMD-T23: concurrent duplicate startNewGame and calling startNewGame after RUNNING never create multiple epochs', async () => {
    const { controller, mock } = createExplicitDevMockShell({
      explicitDevMock: true,
      scenario: {
        initialRunState: 'DELETED',
        initialPersistence: { status: 'DELETED' },
      },
    });
    await controller.initialize();

    let releaseFirst!: (v: Result<StartNewGameReply>) => void;
    const firstGate = new Promise<Result<StartNewGameReply>>((r) => {
      releaseFirst = r;
    });
    mock.setNextStartNewGameHandler(async () => {
      const res = await firstGate;
      if (res.ok) {
        mock.setPersistenceAndRunState(
          'RUNNING',
          { status: 'READY', identity: res.data.identity, revision: res.data.physicalRevision },
          ['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']
        );
      }
      return res;
    });

    const p1 = controller.startNewGame();
    // Concurrent second click while first is in-flight -> BUSY immediately without invoking backend twice
    const p2 = await controller.startNewGame();
    assert.equal(p2.ok, false);
    if (!p2.ok) {
      assert.equal(p2.error.code, 'BUSY');
    }

    releaseFirst({
      ok: true,
      data: {
        state: 'RUNNING',
        identity: { generation: '2', epoch: 'epoch.mock.2' },
        revision: '0',
        physicalRevision: '1',
      },
    });
    const r1 = await p1;
    assert.equal(r1.ok, true);

    // Calling startNewGame again after RUNNING -> NO_CHANGE, backend startNewGame call count remains 1
    const r3 = await controller.startNewGame();
    assert.equal(r3.ok, false);
    if (!r3.ok) {
      assert.equal(r3.error.code, 'NO_CHANGE');
    }
    assert.equal(mock.calls.filter((c) => c.method === 'startNewGame').length, 1);

    controller.destroy();
  });

  it('CMD-T24: forbids startNewGame from bypassing FROZEN, revision regression, INITIAL_COMMIT_STATE_UNAVAILABLE, or INITIALIZING', async () => {
    const freezeReasons = [
      'IO_UNAVAILABLE',
      'REVISION_REGRESSION_PENDING_RECOVERY',
      'INITIAL_COMMIT_STATE_UNAVAILABLE',
      'TX_STATE_CORRUPT',
    ] as const;

    for (const reason of freezeReasons) {
      const { controller, mock } = createExplicitDevMockShell({
        explicitDevMock: true,
        scenario: {
          initialRunState: 'RECOVERING',
          initialPersistence: { status: 'FROZEN', reason, confirmedFloor: '2' },
        },
      });
      await controller.initialize();
      assert.equal(controller.getState().canStartNewGame, false);
      const res = await controller.startNewGame();
      assert.equal(res.ok, false);
      if (!res.ok) {
        assert.equal(res.error.code, 'SAVE_IO');
      }
      assert.equal(mock.getCreatedEpochs().length, 0);
      assert.equal(controller.getState().persistence.status, 'FROZEN');
      controller.destroy();
    }
  });

  it('SAVE-T15: startNewGame interrupted mid-creation transitions to FROZEN and refuses creating a third epoch', async () => {
    const { controller, mock } = createExplicitDevMockShell({
      explicitDevMock: true,
      scenario: {
        initialRunState: 'DELETED',
        initialPersistence: { status: 'DELETED' },
      },
    });
    await controller.initialize();

    mock.setNextStartNewGameHandler(async () => {
      // Simulate interruption AFTER beginEpoch but BEFORE initial commit confirmation completes
      mock.setPersistenceAndRunState(
        'RECOVERING',
        { status: 'FROZEN', reason: 'INITIAL_COMMIT_STATE_UNAVAILABLE', confirmedFloor: null },
        ['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']
      );
      return {
        ok: false,
        error: { code: 'SAVE_UNCERTAIN', detail: 'INITIAL_COMMIT_STATE_UNAVAILABLE', retryable: false },
      };
    });

    const interrupted = await controller.startNewGame();
    assert.equal(interrupted.ok, false);
    assert.equal(controller.getState().persistence.status, 'FROZEN');
    assert.equal(controller.getState().canStartNewGame, false);
    assert.equal(controller.getState().recommendedRoute, 'recovery');

    // Retrying startNewGame must be refused (no third epoch!)
    const retryNew = await controller.startNewGame();
    assert.equal(retryNew.ok, false);

    // Standard recovery sees INITIAL_COMMIT_STATE_UNAVAILABLE and stays frozen without forging default save
    const rec = await controller.recoverStandard();
    assert.equal(rec.outcome, 'FAILED');
    if (rec.outcome === 'FAILED') {
      assert.equal(rec.reason, 'INITIAL_COMMIT_STATE_UNAVAILABLE');
    }
    assert.equal(controller.getState().persistence.status, 'FROZEN');

    controller.destroy();
  });
});

describe('FE-001-REWORK-01 Targeted Defect Regression Suite (R1-01..R1-13)', () => {
  it('R1-01 & Exception Safety: single in-flight command serialization, sync throw & async rejection release locks for retry', async () => {
    const { controller, mock } = createExplicitDevMockShell({ explicitDevMock: true });
    await controller.initialize();

    let releaseFirst!: (v: Result<CommandReply>) => void;
    mock.setNextDispatchHandler(
      () =>
        new Promise<Result<CommandReply>>((resolve) => {
          releaseFirst = resolve;
        })
    );

    const p1 = controller.dispatchCommand({ type: 'START_FISHING' });
    const p2 = await controller.dispatchCommand({ type: 'STOP_FISHING' });
    assert.equal(p2.ok, false);
    if (!p2.ok) {
      assert.equal(p2.error.code, 'BUSY');
      assert.equal(p2.error.detail, 'COMMAND_IN_FLIGHT');
    }
    assert.equal(mock.calls.filter((c) => c.method === 'dispatch').length, 1);
    assert.equal(controller.getState().commandInFlight, true);
    assert.equal(controller.getState().canDispatchBusinessCommands, false);

    releaseFirst({ ok: false, error: { code: 'BUSY', detail: 'SERVER_BUSY', retryable: true } });
    await p1;
    assert.equal(controller.getState().commandInFlight, false);
    assert.equal(controller.getState().canDispatchBusinessCommands, true);

    // Async rejection must release lock and allow immediate retry
    mock.setNextDispatchHandler(async () => {
      throw new Error('simulated-async-dispatch-reject');
    });
    const rejRes = await controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(rejRes.ok, false);
    assert.equal(controller.getState().commandInFlight, false);
    assert.equal(controller.getState().canDispatchBusinessCommands, true);

    // Synchronous throw must also release lock and allow immediate retry
    mock.setNextDispatchHandler(() => {
      throw new Error('simulated-sync-dispatch-throw');
    });
    const syncThrowRes = await controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(syncThrowRes.ok, false);
    assert.equal(controller.getState().commandInFlight, false);
    assert.equal(controller.getState().canDispatchBusinessCommands, true);

    // Subsequent normal retry succeeds cleanly
    const okRetry = await controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(okRetry.ok, true);
    assert.equal(controller.getState().revision, '1');

    controller.destroy();
  });

  it('R1-03: late successful CommandReply preserves fresher ReadApi revision AND legal new-epoch reset to revision 0 works', async () => {
    const { controller, mock } = createExplicitDevMockShell({
      explicitDevMock: true,
      scenario: { initialRevision: '10' },
    });
    await controller.initialize();
    assert.equal(controller.getState().revision, '10');

    let resolveCmd!: (v: Result<CommandReply>) => void;
    mock.setNextDispatchHandler(
      () =>
        new Promise<Result<CommandReply>>((resolve) => {
          resolveCmd = resolve;
        })
    );

    const inflight = controller.dispatchCommand({ type: 'START_FISHING' });
    // Background committed state advances ReadApi revision to 12 while command reply still reports 11
    mock.simulateOnlineBaitOverflow('bait.worm', '1', '2', true);
    mock.simulateOnlineBaitOverflow('bait.worm', '1', '3', true);
    assert.equal(controller.getState().revision, '12');

    resolveCmd({
      ok: true,
      data: { changed: true, revision: '11', goldDelta: '0', fishIds: [], objectIds: [], notices: [] },
    });
    await inflight;
    assert.equal(controller.getState().revision, '12');
    assert.equal(controller.getState().player?.revision, '12');

    // Legal new-epoch creation from DELETED must legitimately reset revision to '0' (never stuck at 12)
    const del = await mock.requestDelete();
    assert.equal(del.ok, true);
    if (del.ok) await mock.confirmDelete(del.data.token);
    const newGame = await controller.startNewGame();
    assert.equal(newGame.ok, true);
    assert.equal(controller.getState().revision, '0');
    assert.equal(controller.getState().player?.revision, '0');

    controller.destroy();
  });

  it('R1-08 & R1-05: retryable startNewGame failure restores canStartNewGame=true; standard recovery gated to non-TX_STATE_CORRUPT freeze', async () => {
    const { controller, mock } = createExplicitDevMockShell({
      explicitDevMock: true,
      scenario: { initialRunState: 'DELETED', initialPersistence: { status: 'DELETED' } },
    });
    await controller.initialize();

    mock.setNextStartNewGameHandler(async () => ({
      ok: false,
      error: { code: 'BUSY', detail: 'RETRY_LATER', retryable: true },
    }));
    const busy = await controller.startNewGame();
    assert.equal(busy.ok, false);
    assert.equal(controller.getState().startNewGameInFlight, false);
    assert.equal(controller.getState().canStartNewGame, true);

    // Exception during startNewGame also releases lock cleanly
    mock.setNextStartNewGameHandler(async () => {
      throw new Error('new-game-boom');
    });
    const ex = await controller.startNewGame();
    assert.equal(ex.ok, false);
    assert.equal(controller.getState().startNewGameInFlight, false);
    assert.equal(controller.getState().canStartNewGame, true);

    // Non-corrupt freeze enables canRecoverStandard and disables canConfirmCorruptMarker
    mock.setPersistenceAndRunState(
      'RECOVERING',
      { status: 'FROZEN', reason: 'PENDING_RECOVERY_REQUIRED', confirmedFloor: '1' },
      ['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']
    );
    assert.equal(controller.getState().canRecoverStandard, true);
    assert.equal(controller.getState().canConfirmCorruptMarker, false);

    // TX_STATE_CORRUPT freeze disables canRecoverStandard so corrupt confirmation cannot be bypassed
    const p = createMockCorruptMarkerPreview({
      markerSha256: 'sha-marker-1',
      validRevision: '3',
      slotsSnapshotSha256: 'sha-slots-3',
      token: 'tok-3',
    });
    mock.installCorruptMarkerFreeze(p, '3');
    assert.equal(controller.getState().canRecoverStandard, false);
    assert.equal(controller.getState().canConfirmCorruptMarker, true);

    controller.destroy();
  });

  it('R1-02 & R1-13: incompatible freeze reason & stale confirmation blocked locally; activeReconfirmationPrompt clears on recovery/DELETED', async () => {
    const { controller, mock } = createExplicitDevMockShell({ explicitDevMock: true });
    await controller.initialize();

    const p1 = createMockCorruptMarkerPreview({
      markerSha256: 'sha-m1',
      validRevision: '5',
      slotsSnapshotSha256: 'sha-s5',
      token: 'tok-1',
    });
    const p2 = createMockCorruptMarkerPreview({
      markerSha256: 'sha-m2',
      validRevision: '6',
      slotsSnapshotSha256: 'sha-s6',
      token: 'tok-2',
    });

    // Incompatible reason IO_UNAVAILABLE with attached preview must NOT authorize corrupt confirmation
    mock.setPersistenceAndRunState(
      'RECOVERING',
      { status: 'FROZEN', reason: 'IO_UNAVAILABLE', confirmedFloor: '2', corruptMarkerPreview: p1 },
      ['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']
    );
    assert.equal(controller.getState().canConfirmCorruptMarker, false);
    const badReasonRes = await controller.confirmCorruptMarkerRecovery(p1.canConfirmRecovery ? p1.confirmation : undefined);
    assert.equal(badReasonRes.outcome, 'FAILED');
    assert.equal(mock.calls.filter((c) => c.method === 'recoverSave').length, 0);

    // Install p1, publish p2, then pass stale p1 confirmation -> blocked locally without calling recoverSave
    mock.installCorruptMarkerFreeze(p1, '5');
    mock.installCorruptMarkerFreeze(p2, '6');
    const staleRes = await controller.confirmCorruptMarkerRecovery(p1.canConfirmRecovery ? p1.confirmation : undefined);
    assert.equal(staleRes.outcome, 'FAILED');
    if (staleRes.outcome === 'FAILED') {
      assert.equal(staleRes.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');
    }
    assert.equal(mock.calls.filter((c) => c.method === 'recoverSave').length, 0);
    assert.notEqual(controller.getState().activeReconfirmationPrompt, null);

    // Confirming current p2 clears activeReconfirmationPrompt upon returning to READY
    const okRec = await controller.confirmCorruptMarkerRecovery(p2.canConfirmRecovery ? p2.confirmation : undefined);
    assert.equal(okRec.outcome, 'RECOVERED_VALID');
    assert.equal(controller.getState().activeReconfirmationPrompt, null);
    assert.equal(controller.getState().lastRecovery?.requiresReconfirmation, false);

    controller.destroy();
  });

  it('R1-06: platform hide/show forwarding reaches ApplicationApi and stops cleanly after destroy', async () => {
    const { controller, mock } = createExplicitDevMockShell({ explicitDevMock: true });
    await controller.initialize();

    await controller.handlePlatformHide();
    assert.equal(controller.getState().runState, 'BACKGROUND');
    await controller.handlePlatformShow();
    assert.equal(controller.getState().runState, 'RUNNING');
    assert.deepEqual(
      mock.calls.filter((c) => c.method === 'onHide' || c.method === 'onShow').map((c) => c.method),
      ['onHide', 'onShow']
    );

    controller.destroy();
    const afterHide = await controller.handlePlatformHide();
    assert.equal(afterHide.ok, false);
    assert.equal(mock.calls.filter((c) => c.method === 'onHide').length, 1);
  });

  it('R1-12: ShellRouter mount context stays permanently disposed after returning to same pageId', () => {
    const router = new ShellRouter();
    const homeCtxs: { mountId: number; isDisposed: () => boolean; trackCleanup: (fn: () => void) => void }[] = [];
    router.register({
      id: 'home',
      onEnter: (ctx) => {
        homeCtxs.push(ctx);
      },
    });
    router.register({
      id: 'reports',
      onEnter: () => {},
    });

    router.navigate('home');
    router.navigate('reports');
    assert.equal(homeCtxs[0].isDisposed(), true);
    router.back();
    assert.equal(homeCtxs.length, 2);
    assert.notEqual(homeCtxs[0].mountId, homeCtxs[1].mountId);
    assert.equal(homeCtxs[0].isDisposed(), true);
    assert.equal(homeCtxs[1].isDisposed(), false);

    let lateCleanupExecuted = 0;
    homeCtxs[0].trackCleanup(() => {
      lateCleanupExecuted += 1;
    });
    assert.equal(lateCleanupExecuted, 1);

    router.destroy();
    assert.equal(homeCtxs[1].isDisposed(), true);
  });

  it('R1-10: computeCanvasSafeTransform places root strictly inside asymmetric narrow & landscape safe rectangles', () => {
    // Narrow asymmetric portrait: 320x568 with left=70, top=35, bottom=20
    const narrowT = computeCanvasSafeTransform({
      visibleCssWidth: 320,
      visibleCssHeight: 568,
      safeInsets: { left: 70, right: 0, top: 35, bottom: 20 },
      canvasVisibleWidth: 720,
      canvasVisibleHeight: 1278,
      contentWidth: 720,
      contentHeight: 860,
    });
    // Map root left/right/top/bottom back into CSS pixels to verify strict containment
    const rootCssLeft = (narrowT.offsetX - (720 * narrowT.scale) / 2 + 360) * (320 / 720);
    const rootCssRight = (narrowT.offsetX + (720 * narrowT.scale) / 2 + 360) * (320 / 720);
    const rootCssTop = (639 - (narrowT.offsetY + (860 * narrowT.scale) / 2)) * (568 / 1278);
    assert.ok(rootCssLeft >= 70, `expected rootCssLeft>=70, got ${rootCssLeft}`);
    assert.ok(rootCssRight <= 320, `expected rootCssRight<=320, got ${rootCssRight}`);
    assert.ok(rootCssTop >= 35, `expected rootCssTop>=35, got ${rootCssTop}`);

    // Landscape: 844x390 with left=44, right=44, bottom=21
    const landT = computeCanvasSafeTransform({
      visibleCssWidth: 844,
      visibleCssHeight: 390,
      safeInsets: { left: 44, right: 44, top: 0, bottom: 21 },
      canvasVisibleWidth: 1559,
      canvasVisibleHeight: 720,
      contentWidth: 720,
      contentHeight: 860,
    });
    const landCssLeft = (landT.offsetX - (720 * landT.scale) / 2 + 1559 / 2) * (844 / 1559);
    const landCssRight = (landT.offsetX + (720 * landT.scale) / 2 + 1559 / 2) * (844 / 1559);
    const landCssBottom = (360 - (landT.offsetY - (860 * landT.scale) / 2)) * (390 / 720);
    assert.ok(landCssLeft >= 44, `expected landCssLeft>=44, got ${landCssLeft}`);
    assert.ok(landCssRight <= 800, `expected landCssRight<=800, got ${landCssRight}`);
    assert.ok(landCssBottom <= 369, `expected landCssBottom<=369, got ${landCssBottom}`);
  });
});

interface RecordedCall {
  readonly method: string;
  readonly arg?: unknown;
}

interface PendingDeferred<T = unknown> {
  readonly method: string;
  readonly arg?: unknown;
  readonly resolve: (value: T) => void;
  readonly reject: (reason?: unknown) => void;
}

function createZeroGateControlledApi() {
  const baseRead = new MockApplicationApi().read;
  const ready: PersistenceView = { status: 'READY', identity: { generation: '1', epoch: 'r2-ctrl' }, revision: '1' };
  const state: {
    runState: RunState;
    persistence: PersistenceView;
    revision: Nat;
    nextSeq: Nat;
  } = {
    runState: 'RUNNING',
    persistence: ready,
    revision: '10',
    nextSeq: '4',
  };
  const listeners = new Set<(u: ApplicationUpdate) => void>();
  const calls: RecordedCall[] = [];
  const pending: PendingDeferred<unknown>[] = [];

  function waiting<T>(method: string, arg?: unknown): Promise<T> {
    calls.push({ method, arg });
    return new Promise<T>((resolve, reject) => {
      pending.push({
        method,
        arg,
        resolve: resolve as (v: unknown) => void,
        reject,
      });
    });
  }

  function publish(patch: Partial<typeof state>): void {
    Object.assign(state, patch);
    for (const listener of Array.from(listeners)) {
      listener({
        revision: state.revision,
        runState: state.runState,
        persistence: state.persistence,
        reasons: ['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED'],
      });
    }
  }

  const api: ApplicationApi = {
    read: {
      ...baseRead,
      commandMetadata: () => ({ runState: state.runState, revision: state.revision, nextSeq: state.nextSeq }),
      player: () => ({ ...baseRead.player(), revision: state.revision }),
      persistence: () => state.persistence,
    },
    initialize: async () => {
      calls.push({ method: 'initialize' });
      return { ok: true, data: { state: state.runState, revision: state.revision, reportIds: [] } };
    },
    subscribe: (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    dispatch: (env: CommandEnvelope) => waiting<Result<CommandReply>>('dispatch', env),
    recoverSave: (req: RecoverSaveRequest) => waiting<RecoveryResult>('recoverSave', req),
    startNewGame: () => waiting<Result<StartNewGameReply>>('startNewGame'),
    onHide: async () => {
      calls.push({ method: 'onHide' });
      return { ok: true, data: undefined };
    },
    onShow: async () => {
      calls.push({ method: 'onShow' });
      return { ok: true, data: undefined };
    },
    tick: () => waiting<Result<void>>('tick'),
    requestDelete: () => waiting('requestDelete'),
    confirmDelete: (token: Id) => waiting<Result<void>>('confirmDelete', token),
  };

  return { ready, state, api, calls, pending, publish, listeners, waiting };
}

function makeControlledPreview(letter: string, revision: Nat = '5', generation: Nat = '1'): Extract<CorruptMarkerRecoveryPreview, { canConfirmRecovery: true }> {
  const identity = { generation, epoch: `epoch-${letter}` };
  const marker = letter.repeat(64);
  const slots = (letter === 'a' ? 'c' : letter === 'b' ? 'd' : 'e').repeat(64);
  return {
    canConfirmRecovery: true,
    domain: 'idle_fishing_formal',
    identity,
    corruptMarkerSha256: marker,
    verifiedRevision: revision,
    slotsSnapshotSha256: slots,
    warning: `Preview ${letter}`,
    confirmation: {
      token: `token-${letter}-${generation}`,
      binding: {
        domain: 'idle_fishing_formal',
        identity,
        expectedCorruptMarkerSha256: marker,
        expectedValidRevision: revision,
        expectedSlotsSnapshotSha256: slots,
      },
    },
  };
}

describe('FE-001-REWORK-02 Targeted Invariants & Boundary Regression Suite (R2-01..R2-04)', () => {
  it('R2-01 / X01: sync subscriber re-entry on command success & failure preserves new operation owner lock', async () => {
    const f = createZeroGateControlledApi();
    const { controller } = createProductionAppShell(f.api);
    await controller.initialize();
    f.calls.length = 0;

    // 1. Success completion callback synchronously dispatches Command B (seq=5); old finally MUST NOT release B's lock.
    const cmdA = controller.dispatchCommand({ type: 'START_FISHING' });
    let reenteredSuccess = false;
    const unsub1 = controller.subscribe((s) => {
      if (!reenteredSuccess && s.lastCommand?.ok === true && !s.commandInFlight) {
        reenteredSuccess = true;
        void controller.dispatchCommand({ type: 'STOP_FISHING' });
      }
    });
    f.publish({ nextSeq: '5', revision: '11' });
    f.pending[0].resolve({
      ok: true,
      data: { revision: '11', changed: true, fishIds: [], objectIds: [], notices: [], goldDelta: '0' },
    });
    await cmdA;
    unsub1();

    // Command C while B is still in flight MUST be blocked locally -> recorded seqs strictly ['4', '5'].
    const blockedC = await controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(blockedC.ok, false);
    assert.deepEqual(
      f.calls.map((c) => (c.arg as CommandEnvelope).seq),
      ['4', '5']
    );

    // 2. Failure completion callback synchronously dispatches Command D (seq=6); old B finally MUST NOT release D's lock.
    let reenteredFail = false;
    const unsub2 = controller.subscribe((s) => {
      if (!reenteredFail && s.lastCommand?.errorCode === 'BUSY' && !s.commandInFlight) {
        reenteredFail = true;
        void controller.dispatchCommand({ type: 'START_FISHING' });
      }
    });
    f.publish({ nextSeq: '6', revision: '11' });
    f.pending[1].resolve({ ok: false, error: { code: 'BUSY', retryable: true } });
    // Flush microtasks for B completion
    await Promise.resolve();
    await Promise.resolve();
    unsub2();

    // Command E while D is in flight MUST be blocked locally -> recorded seqs strictly ['4', '5', '6'].
    const blockedE = await controller.dispatchCommand({ type: 'STOP_FISHING' });
    assert.equal(blockedE.ok, false);
    assert.deepEqual(
      f.calls.map((c) => (c.arg as CommandEnvelope).seq),
      ['4', '5', '6']
    );

    // Resolve D -> next legal user intent reads latest ReadApi nextSeq='7' with zero auto-replay.
    f.publish({ nextSeq: '7', revision: '12' });
    f.pending[2].resolve({
      ok: true,
      data: { revision: '12', changed: true, fishIds: [], objectIds: [], notices: [], goldDelta: '0' },
    });
    await Promise.resolve();
    await Promise.resolve();
    const cmdF = controller.dispatchCommand({ type: 'STOP_FISHING' });
    f.pending[3].resolve({
      ok: true,
      data: { revision: '13', changed: true, fishIds: [], objectIds: [], notices: [], goldDelta: '0' },
    });
    await cmdF;
    assert.deepEqual(
      f.calls.map((c) => (c.arg as CommandEnvelope).seq),
      ['4', '5', '6', '7']
    );

    controller.destroy();
  });

  it('R2-01 Adjacent: sync throw, async rejection, init/recovery/newGame sync re-entry & destroy safety', async () => {
    const f = createZeroGateControlledApi();
    const { controller } = createProductionAppShell(f.api);
    await controller.initialize();
    f.calls.length = 0;

    // 1. Sync throw inside app.dispatch releases ownership cleanly AND preserves subscriber re-entered op lock.
    const origDispatch = f.api.dispatch;
    let reenteredFromSyncThrow = false;
    const unsubSync = controller.subscribe((s) => {
      if (!reenteredFromSyncThrow && s.lastError?.detail?.startsWith('DISPATCH_EXCEPTION:') && !s.commandInFlight) {
        reenteredFromSyncThrow = true;
        f.api.dispatch = origDispatch;
        f.state.nextSeq = '5';
        void controller.dispatchCommand({ type: 'STOP_FISHING' });
      }
    });
    f.api.dispatch = () => {
      throw new Error('boom-sync');
    };
    const syncThrowRes = await controller.dispatchCommand({ type: 'START_FISHING' });
    unsubSync();
    assert.equal(syncThrowRes.ok, false);
    assert.equal(controller.getState().commandInFlight, true);
    // Attempting a third command while re-entered STOP_FISHING is in flight MUST be blocked.
    const blockedAfterThrow = await controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(blockedAfterThrow.ok, false);
    assert.equal(f.calls.length, 1);

    // 2. Async rejection releases ownership and preserves subscriber re-entry into recoverStandard.
    let reenteredRecovery = false;
    const unsubRec = controller.subscribe((s) => {
      if (!reenteredRecovery && s.lastError?.detail?.includes('boom-async') && !s.commandInFlight) {
        reenteredRecovery = true;
        void controller.recoverStandard();
      }
    });
    f.state.runState = 'RECOVERING';
    f.state.persistence = { status: 'FROZEN', reason: 'IO_UNAVAILABLE', confirmedFloor: '2' };
    f.pending[0].reject(new Error('boom-async'));
    await Promise.resolve();
    await Promise.resolve();
    unsubRec();
    assert.equal(controller.getState().recoveryInFlight, true);
    assert.equal(f.calls.filter((c) => c.method === 'recoverSave').length, 1);
    // Extra recoverStandard while in flight MUST be blocked.
    await controller.recoverStandard();
    assert.equal(f.calls.filter((c) => c.method === 'recoverSave').length, 1);

    // 3. Recovery completion callback synchronously dispatches legal business command -> recovery finally MUST NOT clear command lock.
    let reenteredCmdAfterRec = false;
    const unsubCmdAfterRec = controller.subscribe((s) => {
      if (!reenteredCmdAfterRec && !s.recoveryInFlight && s.canDispatchBusinessCommands) {
        reenteredCmdAfterRec = true;
        void controller.dispatchCommand({ type: 'START_FISHING' });
      }
    });
    f.state.runState = 'RUNNING';
    f.state.persistence = f.ready;
    f.state.nextSeq = '6';
    f.pending[1].resolve({
      outcome: 'RECOVERED_VALID',
      save: { kind: 'VALID', state: {}, schemaVersion: 1, epoch: 'r2-ctrl', revision: '2', recovered: true },
    });
    await Promise.resolve();
    await Promise.resolve();
    unsubCmdAfterRec();
    assert.equal(controller.getState().commandInFlight, true);
    await controller.dispatchCommand({ type: 'STOP_FISHING' });
    assert.deepEqual(
      f.calls.filter((c) => c.method === 'dispatch').map((c) => (c.arg as CommandEnvelope).seq),
      ['5', '6']
    );
    f.pending[2].resolve({
      ok: true,
      data: { revision: '11', changed: true, fishIds: [], objectIds: [], notices: [], goldDelta: '0' },
    });
    await Promise.resolve();
    await Promise.resolve();

    // 4. Double DELETED BUSY retry + subscriber re-entry on startNewGame failure preserves new startNewGame lock.
    f.publish({ runState: 'DELETED', persistence: { status: 'DELETED' } });
    const ng1 = controller.startNewGame();
    const ngDup = await controller.startNewGame();
    assert.equal(ngDup.ok, false);
    if (!ngDup.ok) assert.equal(ngDup.error.code, 'BUSY');

    let reenteredNg = false;
    const unsubNg = controller.subscribe((s) => {
      if (!reenteredNg && s.lastNewGame?.errorCode === 'BUSY' && !s.startNewGameInFlight && s.canStartNewGame) {
        reenteredNg = true;
        void controller.startNewGame();
      }
    });
    f.pending[3].resolve({ ok: false, error: { code: 'BUSY', retryable: true } });
    await ng1;
    unsubNg();
    assert.equal(controller.getState().startNewGameInFlight, true);
    assert.equal(f.calls.filter((c) => c.method === 'startNewGame').length, 2);
    // Extra startNewGame while retry is in flight MUST be blocked.
    await controller.startNewGame();
    assert.equal(f.calls.filter((c) => c.method === 'startNewGame').length, 2);

    // Resolve retry with success -> subscriber re-entry into command works cleanly.
    let reenteredCmdAfterNg = false;
    const unsubCmdAfterNg = controller.subscribe((s) => {
      if (!reenteredCmdAfterNg && s.lastNewGame?.ok === true && !s.startNewGameInFlight && s.canDispatchBusinessCommands) {
        reenteredCmdAfterNg = true;
        void controller.dispatchCommand({ type: 'START_FISHING' });
      }
    });
    f.state.runState = 'RUNNING';
    f.state.persistence = f.ready;
    f.state.revision = '0';
    f.state.nextSeq = '1';
    f.pending[4].resolve({
      ok: true,
      data: { state: 'RUNNING', identity: { generation: '2', epoch: 'epoch-2' }, revision: '0', physicalRevision: '1' },
    });
    await Promise.resolve();
    await Promise.resolve();
    unsubCmdAfterNg();
    assert.equal(controller.getState().commandInFlight, true);
    await controller.dispatchCommand({ type: 'STOP_FISHING' });
    assert.deepEqual(
      f.calls.filter((c) => c.method === 'dispatch').map((c) => (c.arg as CommandEnvelope).seq),
      ['5', '6', '1']
    );

    // 5. Destroy while command is pending -> settling receipt MUST NOT publish active state.
    let postDestroyUpdates = 0;
    controller.subscribe(() => {
      postDestroyUpdates += 1;
    });
    controller.destroy();
    const frozenState = controller.getState();
    f.pending[5].resolve({
      ok: true,
      data: { revision: '1', changed: true, fishIds: [], objectIds: [], notices: [], goldDelta: '0' },
    });
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(postDestroyUpdates, 0);
    assert.equal(controller.getState(), frozenState);
  });

  it('R2-01 Adjacent: initialize promise ownership & subscriber sync retry after init failure', async () => {
    const f = createZeroGateControlledApi();
    let initCalls = 0;
    f.api.initialize = () => {
      initCalls += 1;
      return f.waiting('initialize');
    };
    const { controller } = createProductionAppShell(f.api);

    const p1 = controller.initialize();
    // Concurrent initialize shares in-flight promise.
    const p1Shared = controller.initialize();
    assert.equal(initCalls, 1);

    let reenteredInit = false;
    const unsub = controller.subscribe((s) => {
      if (!reenteredInit && s.lastError?.code === 'NOT_RUNNING' && !s.initInFlight) {
        reenteredInit = true;
        void controller.initialize();
      }
    });
    f.pending[0].reject(new Error('init-transient-fail'));
    await Promise.all([p1, p1Shared]);
    unsub();

    // Re-entered initialize MUST remain active owner (old finally did NOT clear activeInitPromise or activeOp!).
    assert.equal(initCalls, 2);
    assert.equal(controller.getState().initInFlight, true);
    // Calling initialize() again MUST join the 2nd in-flight promise, NOT launch a 3rd!
    const p2Joined = controller.initialize();
    assert.equal(initCalls, 2);
    // Business command while 2nd init is active MUST be blocked.
    const blockedCmd = await controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(blockedCmd.ok, false);

    f.pending[1].resolve({ ok: true, data: { state: 'RUNNING', revision: '10', reportIds: [] } });
    const res2 = await p2Joined;
    assert.equal(res2.ok, true);
    assert.equal(controller.getState().initInFlight, false);
    assert.equal(controller.getState().canDispatchBusinessCommands, true);

    controller.destroy();
  });

  it('R2-03 / X02: recoverStandard re-reads live persistence and blocks TX_STATE_CORRUPT, READY, DELETED without sending', async () => {
    const f = createZeroGateControlledApi();
    const { controller } = createProductionAppShell(f.api);
    await controller.initialize();
    f.calls.length = 0;

    // 1. UI shows IO_UNAVAILABLE (canRecoverStandard=true), live ReadApi silently mutates to TX_STATE_CORRUPT.
    f.publish({ runState: 'RECOVERING', persistence: { status: 'FROZEN', reason: 'IO_UNAVAILABLE', confirmedFloor: '1' } });
    assert.equal(controller.getState().canRecoverStandard, true);
    const previewA = makeControlledPreview('a', '5');
    f.state.persistence = {
      status: 'FROZEN',
      reason: 'TX_STATE_CORRUPT',
      confirmedFloor: '2',
      corruptMarkerPreview: previewA,
    };
    const resCorrupt = await controller.recoverStandard();
    assert.equal(resCorrupt.outcome, 'FAILED');
    if (resCorrupt.outcome === 'FAILED') {
      assert.equal(resCorrupt.reason, 'TX_STATE_CORRUPT');
    }
    assert.equal(f.calls.length, 0);
    // Projection refreshed to latest ReadApi: TX_STATE_CORRUPT, previewA visible, standard disabled, no auto confirm!
    assert.equal(controller.getState().canRecoverStandard, false);
    assert.equal(controller.getState().canConfirmCorruptMarker, true);
    assert.equal(controller.getState().corruptMarkerPreview?.confirmation?.token, previewA.confirmation.token);

    // 2. UI shows IO_UNAVAILABLE, live ReadApi silently mutates to READY -> 0 calls, projection refreshes to READY.
    f.publish({ runState: 'RECOVERING', persistence: { status: 'FROZEN', reason: 'IO_UNAVAILABLE', confirmedFloor: '1' } });
    f.state.runState = 'RUNNING';
    f.state.persistence = f.ready;
    const resReady = await controller.recoverStandard();
    assert.equal(resReady.outcome, 'FAILED');
    assert.equal(f.calls.length, 0);
    assert.equal(controller.getState().persistence.status, 'READY');
    assert.equal(controller.getState().canRecoverStandard, false);

    // 3. UI shows IO_UNAVAILABLE, live ReadApi silently mutates to DELETED -> 0 calls, projection refreshes to DELETED.
    f.publish({ runState: 'RECOVERING', persistence: { status: 'FROZEN', reason: 'IO_UNAVAILABLE', confirmedFloor: '1' } });
    f.state.runState = 'DELETED';
    f.state.persistence = { status: 'DELETED' };
    const resDel = await controller.recoverStandard();
    assert.equal(resDel.outcome, 'FAILED');
    assert.equal(f.calls.length, 0);
    assert.equal(controller.getState().persistence.status, 'DELETED');
    assert.equal(controller.getState().canStartNewGame, true);

    // 4. Genuine non-TX_STATE_CORRUPT FROZEN sends exactly 1 STANDARD request.
    f.publish({ runState: 'RECOVERING', persistence: { status: 'FROZEN', reason: 'IO_UNAVAILABLE', confirmedFloor: '1' } });
    const pStd = controller.recoverStandard();
    assert.equal(f.calls.length, 1);
    assert.deepEqual(f.calls[0], { method: 'recoverSave', arg: { mode: 'STANDARD' } });
    f.state.runState = 'RUNNING';
    f.state.persistence = f.ready;
    f.pending[0].resolve({
      outcome: 'RECOVERED_VALID',
      save: { kind: 'VALID', state: {}, schemaVersion: 1, epoch: 'r2-ctrl', revision: '2', recovered: true },
    });
    await pStd;

    controller.destroy();
  });

  it('R2-04 / X04 & C1-C3: live ReadApi is sole recovery target authority across drift, non-drift, READY, DELETED & generation change', async () => {
    const f = createZeroGateControlledApi();
    const { controller } = createProductionAppShell(f.api);
    await controller.initialize();
    f.calls.length = 0;

    const a = makeControlledPreview('a', '5', '1');
    const b = makeControlledPreview('b', '5', '1');
    const c = makeControlledPreview('c', '5', '1');
    const cGen2 = makeControlledPreview('b', '5', '2'); // Same revision & letter, different generation!

    const frozenOf = (p: CorruptMarkerRecoveryPreview): PersistenceView => ({
      status: 'FROZEN',
      reason: 'TX_STATE_CORRUPT',
      confirmedFloor: '2',
      corruptMarkerPreview: p,
    });

    // C1 (X04): Confirm A -> live advances to C (same rev 5) -> late drift reply carries B -> keep C, NO prompt for B!
    f.publish({ runState: 'RECOVERING', persistence: frozenOf(a) });
    const req1 = controller.confirmCorruptMarkerRecovery(a.confirmation);
    f.publish({ persistence: frozenOf(c) });
    f.pending[0].resolve({
      outcome: 'FAILED',
      reason: 'CONCURRENT_RECOVERY_STATE_CHANGED',
      corruptMarkerPreview: b,
    });
    await req1;
    const s1 = controller.getState();
    assert.equal(s1.corruptMarkerPreview?.confirmation?.token, c.confirmation.token);
    assert.equal(s1.activeReconfirmationPrompt, null);
    assert.equal(s1.lastRecovery?.outcome, 'FAILED');
    assert.equal(s1.lastRecovery?.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');
    assert.equal(s1.lastRecovery?.requiresReconfirmation, false);
    assert.equal(f.calls.length, 1);

    // C2 (N09 preservation): Confirm C -> live advances to B -> drift reply carries exact matching B -> active reconfirmation prompt for B!
    const req2 = controller.confirmCorruptMarkerRecovery(c.confirmation);
    f.publish({ persistence: frozenOf(b) });
    f.pending[1].resolve({
      outcome: 'FAILED',
      reason: 'CONCURRENT_RECOVERY_STATE_CHANGED',
      corruptMarkerPreview: b,
    });
    await req2;
    const s2 = controller.getState();
    assert.equal(s2.corruptMarkerPreview?.confirmation?.token, b.confirmation.token);
    assert.notEqual(s2.activeReconfirmationPrompt, null);
    assert.ok(s2.activeReconfirmationPrompt?.previewKey.includes(b.confirmation.token));
    assert.equal(s2.lastRecovery?.requiresReconfirmation, true);
    assert.equal(f.calls.length, 2);

    // C3a: Same revision, different generation -> MUST NOT treat B(gen1) as matching B(gen2)!
    const req3 = controller.confirmCorruptMarkerRecovery(b.confirmation);
    f.publish({ persistence: frozenOf(cGen2) });
    f.pending[2].resolve({
      outcome: 'FAILED',
      reason: 'CONCURRENT_RECOVERY_STATE_CHANGED',
      corruptMarkerPreview: b,
    });
    await req3;
    const s3 = controller.getState();
    assert.equal(s3.corruptMarkerPreview?.identity?.generation, '2');
    assert.equal(s3.activeReconfirmationPrompt, null);

    // C3b: Non-drift failure (IO_UNAVAILABLE) carrying historical preview B while live is C -> keep C, no prompt!
    f.publish({ persistence: frozenOf(c) });
    const req4 = controller.confirmCorruptMarkerRecovery(c.confirmation);
    f.pending[3].resolve({
      outcome: 'FAILED',
      reason: 'IO_UNAVAILABLE',
      corruptMarkerPreview: b,
    });
    await req4;
    assert.equal(controller.getState().corruptMarkerPreview?.confirmation?.token, c.confirmation.token);
    assert.equal(controller.getState().activeReconfirmationPrompt, null);

    // C3c: Late corrupt preview when live has already reached READY -> stays home/READY, no revived recovery UI!
    const req5 = controller.confirmCorruptMarkerRecovery(c.confirmation);
    f.publish({ runState: 'RUNNING', persistence: f.ready });
    f.pending[4].resolve({
      outcome: 'FAILED',
      reason: 'CONCURRENT_RECOVERY_STATE_CHANGED',
      corruptMarkerPreview: b,
    });
    await req5;
    assert.equal(controller.getState().recommendedRoute, 'home');
    assert.equal(controller.getState().corruptMarkerPreview, null);
    assert.equal(controller.getState().activeReconfirmationPrompt, null);

    // C3d: Late recovery result when live has transitioned to DELETED -> stays deleted, no revived preview!
    f.publish({ runState: 'RECOVERING', persistence: frozenOf(a) });
    const req6 = controller.confirmCorruptMarkerRecovery(a.confirmation);
    f.publish({ runState: 'DELETED', persistence: { status: 'DELETED' } });
    f.pending[5].resolve({
      outcome: 'FAILED',
      reason: 'CONCURRENT_RECOVERY_STATE_CHANGED',
      corruptMarkerPreview: b,
    });
    await req6;
    assert.equal(controller.getState().recommendedRoute, 'deleted');
    assert.equal(controller.getState().corruptMarkerPreview, null);
    assert.equal(controller.getState().activeReconfirmationPrompt, null);

    // C3e: Standard recovery path obeys identical projection authority (live C, late reply carries B -> keeps C, no prompt for B).
    f.publish({ runState: 'RECOVERING', persistence: { status: 'FROZEN', reason: 'IO_UNAVAILABLE', confirmedFloor: '1' } });
    const reqStd = controller.recoverStandard();
    f.publish({ persistence: frozenOf(c) });
    f.pending[6].resolve({
      outcome: 'FAILED',
      reason: 'CONCURRENT_RECOVERY_STATE_CHANGED',
      corruptMarkerPreview: b,
    });
    await reqStd;
    assert.equal(controller.getState().corruptMarkerPreview?.confirmation?.token, c.confirmation.token);
    assert.equal(controller.getState().activeReconfirmationPrompt, null);

    controller.destroy();
  });
});

describe('FE-001-REWORK-03 Unified Operation Lifecycle Regression Suite (R3-01..R3-03)', () => {
  it('R3-01 / Z01, Z02, Z07, Z08: post-publish live re-verification cancels stale intents across all 4 entries and preserves valid single calls', async () => {
    const frozenOf = (p: CorruptMarkerRecoveryPreview): PersistenceView => ({
      status: 'FROZEN',
      reason: 'TX_STATE_CORRUPT',
      confirmedFloor: '2',
      corruptMarkerPreview: p,
    });

    // 1. Z01: recoverStandard -> start notification flips IO_UNAVAILABLE to TX_STATE_CORRUPT -> 0 recoverSave calls.
    {
      const f = createZeroGateControlledApi();
      const { controller } = createProductionAppShell(f.api);
      await controller.initialize();
      f.calls.length = 0;
      f.publish({ runState: 'RECOVERING', persistence: { status: 'FROZEN', reason: 'IO_UNAVAILABLE', confirmedFloor: '1' } });
      let changed = false;
      controller.subscribe((s) => {
        if (s.recoveryInFlight && !changed) {
          changed = true;
          f.publish({ persistence: frozenOf(makeControlledPreview('b', '5')) });
        }
      });
      const res = await controller.recoverStandard();
      assert.equal(changed, true);
      assert.equal(f.calls.length, 0);
      assert.equal(res.outcome, 'FAILED');
      if (res.outcome === 'FAILED') assert.equal(res.reason, 'TX_STATE_CORRUPT');
      assert.equal(controller.getState().recoveryInFlight, false);
      assert.equal(controller.getState().canRecoverStandard, false);
      assert.equal(controller.getState().canConfirmCorruptMarker, true);
      controller.destroy();
    }

    // 2. Z02 + seq/revision/identity change during publish -> 0 dispatch calls, no auto-rebind, no seq consumed.
    {
      const f = createZeroGateControlledApi();
      const { controller } = createProductionAppShell(f.api);
      await controller.initialize();
      f.calls.length = 0;

      // 2a. RUNNING -> BACKGROUND during publish
      let step = 0;
      const unsub = controller.subscribe((s) => {
        if (s.commandInFlight && step === 0) {
          step = 1;
          f.publish({ runState: 'BACKGROUND' });
        } else if (s.commandInFlight && step === 2) {
          step = 3;
          f.publish({ nextSeq: '5' }); // seq drifted during publish
        } else if (s.commandInFlight && step === 4) {
          step = 5;
          f.publish({ revision: '11' }); // revision drifted during publish
        } else if (s.commandInFlight && step === 6) {
          step = 7;
          f.publish({ persistence: { status: 'READY', identity: { generation: '2', epoch: 'new-epoch' }, revision: '1' } });
        }
      });

      const rBg = await controller.dispatchCommand({ type: 'START_FISHING' });
      assert.equal(rBg.ok, false);
      assert.equal(f.calls.length, 0);

      // 2b. seq changed during publish
      f.publish({ runState: 'RUNNING', persistence: f.ready, revision: '10', nextSeq: '4' });
      step = 2;
      const rSeq = await controller.dispatchCommand({ type: 'START_FISHING' });
      assert.equal(rSeq.ok, false);
      if (!rSeq.ok) assert.equal(rSeq.error.code, 'STALE_REVISION');
      assert.equal(f.calls.length, 0);

      // 2c. revision changed during publish
      step = 4;
      const rRev = await controller.dispatchCommand({ type: 'START_FISHING' });
      assert.equal(rRev.ok, false);
      if (!rRev.ok) assert.equal(rRev.error.code, 'STALE_REVISION');
      assert.equal(f.calls.length, 0);

      // 2d. save identity changed during publish
      step = 6;
      const rId = await controller.dispatchCommand({ type: 'START_FISHING' });
      assert.equal(rId.ok, false);
      if (!rId.ok) assert.equal(rId.error.code, 'NOT_RUNNING');
      assert.equal(f.calls.length, 0);

      // 2e. Positive control: unchanged authorization during publish -> exact 1 dispatch call!
      unsub();
      const okP = controller.dispatchCommand({ type: 'START_FISHING' });
      assert.equal(f.calls.length, 1);
      f.pending[0].resolve({
        ok: true,
        data: { revision: '12', changed: true, fishIds: [], objectIds: [], notices: [], goldDelta: '0' },
      });
      assert.equal((await okP).ok, true);
      controller.destroy();
    }

    // 3. Z07: startNewGame -> start notification flips DELETED to RECOVERING/FROZEN -> 0 startNewGame calls; positive control -> 1 call.
    {
      const f = createZeroGateControlledApi();
      const { controller } = createProductionAppShell(f.api);
      await controller.initialize();
      f.calls.length = 0;
      f.publish({ runState: 'DELETED', persistence: { status: 'DELETED' } });
      let changed = false;
      const unsub = controller.subscribe((s) => {
        if (s.startNewGameInFlight && !changed) {
          changed = true;
          f.publish({ runState: 'RECOVERING', persistence: frozenOf(makeControlledPreview('c', '5')) });
        }
      });
      const rNg = await controller.startNewGame();
      unsub();
      assert.equal(rNg.ok, false);
      assert.equal(f.calls.length, 0);
      assert.equal(controller.getState().startNewGameInFlight, false);

      // Positive control
      f.publish({ runState: 'DELETED', persistence: { status: 'DELETED' } });
      const okNg = controller.startNewGame();
      assert.equal(f.calls.length, 1);
      f.pending[0].resolve({
        ok: true,
        data: { state: 'RUNNING', identity: { generation: '2', epoch: 'epoch-2' }, revision: '0', physicalRevision: '1' },
      });
      assert.equal((await okNg).ok, true);
      controller.destroy();
    }

    // 4. Z08: confirmCorruptMarkerRecovery -> preview A swaps to same-revision B during publish -> 0 recoverSave calls; positive control -> 1 call.
    {
      const f = createZeroGateControlledApi();
      const { controller } = createProductionAppShell(f.api);
      await controller.initialize();
      f.calls.length = 0;
      const a = makeControlledPreview('a', '5', '1');
      const b = makeControlledPreview('b', '5', '1');
      f.publish({ runState: 'RECOVERING', persistence: frozenOf(a) });
      let changed = false;
      const unsub = controller.subscribe((s) => {
        if (s.recoveryInFlight && !changed) {
          changed = true;
          f.publish({ persistence: frozenOf(b) });
        }
      });
      const rConfirm = await controller.confirmCorruptMarkerRecovery(a.confirmation);
      unsub();
      assert.equal(f.calls.length, 0);
      assert.equal(rConfirm.outcome, 'FAILED');
      if (rConfirm.outcome === 'FAILED') assert.equal(rConfirm.reason, 'CONCURRENT_RECOVERY_STATE_CHANGED');
      assert.equal(controller.getState().corruptMarkerPreview?.confirmation?.token, b.confirmation.token);

      // Positive control on B
      const okConfirm = controller.confirmCorruptMarkerRecovery(b.confirmation);
      assert.equal(f.calls.length, 1);
      f.pending[0].resolve({
        outcome: 'RECOVERED_VALID',
        save: { kind: 'VALID', state: {}, schemaVersion: 1, epoch: 'epoch-b', revision: '6', recovered: true },
      });
      assert.equal((await okConfirm).outcome, 'RECOVERED_VALID');
      controller.destroy();
    }

    // 5. Destroy or post-publish ReadApi throw during start notification -> 0 API calls.
    {
      const f = createZeroGateControlledApi();
      const { controller } = createProductionAppShell(f.api);
      await controller.initialize();
      f.calls.length = 0;
      const origMeta = f.api.read.commandMetadata;
      let faultArmed = false;
      controller.subscribe((s) => {
        if (s.commandInFlight && !faultArmed) {
          faultArmed = true;
          f.api.read.commandMetadata = () => {
            throw new Error('post-publish-meta-fault');
          };
        }
      });
      const rFault = await controller.dispatchCommand({ type: 'START_FISHING' });
      assert.equal(rFault.ok, false);
      assert.equal(f.calls.length, 0);
      assert.equal(controller.getState().commandInFlight, false);
      f.api.read.commandMetadata = origMeta;
      f.publish({});
      assert.equal(controller.getState().canDispatchBusinessCommands, true);

      // Destroy inside start notification -> 0 calls.
      controller.subscribe((s) => {
        if (s.commandInFlight) controller.destroy();
      });
      const rDestroyed = await controller.dispatchCommand({ type: 'START_FISHING' });
      assert.equal(rDestroyed.ok, false);
      assert.equal(f.calls.length, 0);
    }
  });

  it('R3-02 / Z03 & Z09: single transient ReadApi throw recovers projection immediately while preserving real receipt', async () => {
    // 1. Z03: transient commandMetadata throw on command completion
    {
      const f = createZeroGateControlledApi();
      const { controller } = createProductionAppShell(f.api);
      await controller.initialize();
      f.calls.length = 0;

      const req = controller.dispatchCommand({ type: 'START_FISHING' });
      const origMeta = f.api.read.commandMetadata;
      let once = true;
      f.api.read.commandMetadata = () => {
        if (once) {
          once = false;
          throw new Error('transient-meta-read');
        }
        return origMeta();
      };
      f.pending[0].resolve({
        ok: true,
        data: { revision: '11', changed: true, fishIds: [], objectIds: [], notices: [], goldDelta: '0' },
      });
      const reply = await req;
      // Real succeeded receipt MUST be preserved!
      assert.equal(reply.ok, true);
      const s = controller.getState();
      assert.equal(s.commandInFlight, false);
      assert.equal(s.canDispatchBusinessCommands, true);
      assert.equal(s.lastCommand?.ok, true);
      assert.equal(f.calls.length, 1);
      controller.destroy();
    }

    // 2. Z09: transient persistence throw on post-recovery projection (both 1st-call and 2nd-call faults)
    for (const faultOnCall of [1, 2]) {
      const f = createZeroGateControlledApi();
      const { controller } = createProductionAppShell(f.api);
      await controller.initialize();
      f.calls.length = 0;
      f.publish({ runState: 'RECOVERING', persistence: { status: 'FROZEN', reason: 'IO_UNAVAILABLE', confirmedFloor: '1' } });
      const req = controller.recoverStandard();
      const origPers = f.api.read.persistence;
      let callsAfter = 0;
      f.api.read.persistence = () => {
        if (++callsAfter === faultOnCall) throw new Error('transient-persistence-read');
        return origPers();
      };
      f.pending[0].resolve({ outcome: 'FAILED', reason: 'IO_UNAVAILABLE' });
      const recRes = await req;
      assert.deepEqual(recRes, { outcome: 'FAILED', reason: 'IO_UNAVAILABLE' });
      const s = controller.getState();
      assert.equal(s.recoveryInFlight, false);
      assert.equal(s.canRecoverStandard, true);
      assert.equal(f.calls.length, 1);
      controller.destroy();
    }
  });

  it('R3-02 Persistent ReadApi Fault: releases lock, fails write gates closed, preserves real receipt, and recovers once reads heal', async () => {
    const f = createZeroGateControlledApi();
    const { controller } = createProductionAppShell(f.api);
    await controller.initialize();
    f.calls.length = 0;

    const req = controller.dispatchCommand({ type: 'START_FISHING' });
    const origMeta = f.api.read.commandMetadata;
    let readAttempts = 0;
    f.api.read.commandMetadata = () => {
      readAttempts += 1;
      throw new Error('persistent-read-failure');
    };
    f.pending[0].resolve({
      ok: true,
      data: { revision: '11', changed: true, fishIds: [], objectIds: [], notices: [], goldDelta: '0' },
    });
    const reply = await req;
    // 1. Real succeeded receipt is NOT misrepresented as command failure; bounded attempts (2), zero auto-resend!
    assert.equal(reply.ok, true);
    assert.equal(readAttempts, 2);
    assert.equal(f.calls.length, 1);

    // 2. Lock released (commandInFlight=false), write gates fail closed (can*=false), explicit error projection.
    const degraded = controller.getState();
    assert.equal(degraded.commandInFlight, false);
    assert.equal(degraded.canDispatchBusinessCommands, false);
    assert.equal(degraded.canRecoverStandard, false);
    assert.equal(degraded.canConfirmCorruptMarker, false);
    assert.equal(degraded.canStartNewGame, false);
    assert.equal(degraded.lastCommand?.ok, true);
    assert.ok(degraded.lastError?.detail?.includes('READ_PROJECTION_UNAVAILABLE'));

    // 3. Once ReadApi heals, normal update restores exact operable gates without auto-resending old command.
    f.api.read.commandMetadata = origMeta;
    f.publish({ revision: '11', nextSeq: '5' });
    assert.equal(controller.getState().canDispatchBusinessCommands, true);
    assert.equal(f.calls.length, 1);

    controller.destroy();
  });

  it('R3-03 / Z06 & C02: synchronous reentrant initialize shares pending result across success, failure, throw, and destroy', async () => {
    // 1. Z06: sync re-entry on success shares single underlying call & exact result.
    {
      const f = createZeroGateControlledApi();
      f.api.initialize = () => f.waiting('initialize');
      const { controller } = createProductionAppShell(f.api);
      let second: ReturnType<typeof controller.initialize> | null = null;
      controller.subscribe((s) => {
        if (s.initInFlight && !second) {
          second = controller.initialize();
        }
      });
      const first = controller.initialize();
      const third = controller.initialize();
      assert.equal(f.calls.length, 1);
      // Cross-op mutual exclusion during shared init remains intact.
      const blockedCmd = await controller.dispatchCommand({ type: 'START_FISHING' });
      assert.equal(blockedCmd.ok, false);
      assert.equal(f.calls.length, 1);

      f.pending[0].resolve({ ok: true, data: { state: 'RUNNING', revision: '10', reportIds: [] } });
      const [r1, r2, r3] = await Promise.all([first, second!, third]);
      assert.deepEqual(r2, r1);
      assert.deepEqual(r3, r1);
      assert.equal(r1.ok, true);
      controller.destroy();
    }

    // 2. Sync re-entry on business failure & async rejection both settle cleanly and allow subsequent legal initialize.
    {
      const f = createZeroGateControlledApi();
      let mode: 'FAIL' | 'THROW' | 'OK' = 'FAIL';
      f.api.initialize = () => {
        if (mode === 'THROW') {
          f.calls.push({ method: 'initialize' });
          throw new Error('sync-init-boom');
        }
        return f.waiting('initialize');
      };
      const { controller } = createProductionAppShell(f.api);

      let secondFail: ReturnType<typeof controller.initialize> | null = null;
      const unsubFail = controller.subscribe((s) => {
        if (s.initInFlight && !secondFail) secondFail = controller.initialize();
      });
      const firstFail = controller.initialize();
      f.pending[0].resolve({ ok: false, error: { code: 'SAVE_IO', retryable: true } });
      const [rf1, rf2] = await Promise.all([firstFail, secondFail!]);
      unsubFail();
      assert.deepEqual(rf2, rf1);
      assert.equal(rf1.ok, false);
      assert.equal(controller.getState().initInFlight, false);

      // Sync throw path settles both sync reentrant caller and first caller cleanly without dangling promise!
      mode = 'THROW';
      let secondThrow: ReturnType<typeof controller.initialize> | null = null;
      const unsubThrow = controller.subscribe((s) => {
        if (s.initInFlight && !secondThrow) secondThrow = controller.initialize();
      });
      const firstThrow = controller.initialize();
      const [rt1, rt2] = await Promise.all([firstThrow, secondThrow!]);
      unsubThrow();
      assert.deepEqual(rt2, rt1);
      assert.equal(rt1.ok, false);
      assert.equal(controller.getState().initInFlight, false);

      // Subsequent legal initialize is NOT blocked by settled old promise.
      mode = 'OK';
      const retryOk = controller.initialize();
      f.pending[1].resolve({ ok: true, data: { state: 'RUNNING', revision: '10', reportIds: [] } });
      assert.equal((await retryOk).ok, true);
      controller.destroy();
    }

    // 3. Destroy during sync init start notification resolves both waiters cleanly with 0 underlying initialize calls.
    {
      const f = createZeroGateControlledApi();
      f.api.initialize = () => f.waiting('initialize');
      const { controller } = createProductionAppShell(f.api);
      let second: ReturnType<typeof controller.initialize> | null = null;
      controller.subscribe((s) => {
        if (s.initInFlight && !second) {
          second = controller.initialize();
          controller.destroy();
        }
      });
      const first = controller.initialize();
      const [a, b] = await Promise.all([first, second!]);
      assert.deepEqual(b, a);
      assert.equal(a.ok, false);
      assert.equal(f.calls.length, 0);
    }
  });
});
