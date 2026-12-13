/**
 * FE-UI-001 Checkpoint C-R1 Behavioral Verification Suite (CR1-T01 .. CR1-T07).
 *
 * Drives the real `SaveAndReportsPanel` and `ConfirmDialog` via actual button clicks and
 * `render(state)` updates over BOTH:
 * - Controlled isolated `queryReports` / persistence test doubles covering pagination limits,
 *   revision-bound opaque cursors, bounded STALE_REVISION retries, partial/anomalous page rejection,
 *   report insertion/eviction/in-place updates, and save-identity isolation.
 * - Real unmodified BE-009 engine + `FormalAppController` + `DevConfigFixture` generating 4 real
 *   persisted `OfflineReport`s, verifying continuous global revision progression stability,
 *   zero business-command dispatch, read-only economy invariants, delete-cancel, delete -> DELETED,
 *   explicit startNewGame, and FROZEN -> standard recovery boundaries.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Button, Label, Node, SpriteFrame } from 'cc';
import type {
  ErrorCode,
  FilePort,
  Id,
  OfflineReport,
  Page,
  PageRequest,
  PersistenceView,
  Result,
  RunState,
} from '@idle-fishing/contracts';
import {
  createPersistentGameApplication,
  createProductionFishingEngine,
  type SaveDomainLock,
} from '../../../apps/game-client/assets/scripts/app/BusinessRuntimeBridge';
import {
  FormalAppController,
  type ShellBindingMode,
  type ShellViewState,
} from '../../../apps/game-client/assets/scripts/app/FormalAppController';
import { ShellRouter } from '../../../apps/game-client/assets/scripts/app/ShellNavigation';
import type { UiAssets } from '../../../apps/game-client/assets/scripts/ui/CodeFirstFactory';
import { ConfirmDialog } from '../../../apps/game-client/assets/scripts/ui/ConfirmDialog';
import { registerDisplayLabels } from '../../../apps/game-client/assets/scripts/ui/GameTheme';
import { SaveAndReportsPanel } from '../../../apps/game-client/assets/scripts/ui/panels/SaveAndReportsPanel';
import { MemoryFilePort } from '../../../apps/game-client/assets/scripts/platform/BrowserFilePort';
import {
  buildValidatedDevConfigPack,
  DEV_DISPLAY_LABELS,
} from '../../../apps/game-client/assets/scripts/testing/DevConfigFixture';
import {
  createIsolatedDevGameApplication,
  DevControllableClock,
  DevIdentityProvider,
} from '../../../apps/game-client/assets/scripts/testing/DevRuntimePorts';

registerDisplayLabels(DEV_DISPLAY_LABELS);

function findNodeByName(root: Node, targetName: string): Node | null {
  if (root.name === targetName) return root;
  for (const child of root.children) {
    const found = findNodeByName(child, targetName);
    if (found) return found;
  }
  return null;
}

function readNodeLabel(root: Node, nodeName: string): string {
  const node = findNodeByName(root, nodeName);
  assert.ok(node, `Expected label node "${nodeName}" to exist`);
  const lbl = node.getComponent(Label);
  assert.ok(lbl, `Expected node "${nodeName}" to have Label component`);
  return lbl.string;
}

function getButtonInteractable(root: Node, buttonName: string): boolean {
  const node = findNodeByName(root, buttonName);
  assert.ok(node, `Expected button node "${buttonName}" to exist`);
  const btn = node.getComponent(Button);
  assert.ok(btn, `Expected node "${buttonName}" to have Button component`);
  return btn.interactable;
}

function clickPanelButton(root: Node, buttonName: string): void {
  const node = findNodeByName(root, buttonName);
  assert.ok(node, `Expected button node "${buttonName}" to exist`);
  const btn = node.getComponent(Button);
  assert.ok(btn, `Expected node "${buttonName}" to have Button component`);
  assert.equal(btn.interactable, true, `Expected button "${buttonName}" to be interactable`);
  node.emit(Button.EventType.CLICK);
}

function createMockUiAssets(): UiAssets {
  return {
    whiteFrame: new SpriteFrame('white_pixel'),
    badgeFrame: null,
    artLoader: null,
  };
}

function makeStubReport(
  idx: number,
  overrides: Partial<OfflineReport> & {
    readonly xp?: string;
    readonly goldIn?: string;
    readonly fishValueGold?: string;
    readonly successes?: string;
  } = {}
): OfflineReport {
  const id = overrides.id ?? `rep.${idx}`;
  return {
    id,
    sessionId: overrides.sessionId ?? `sess.${idx}`,
    startedAt: overrides.startedAt ?? 1_700_000_000_000 - idx * 100_000,
    endedAt: overrides.endedAt ?? 1_700_003_600_000 - idx * 100_000,
    deadline: overrides.deadline ?? 1_700_028_800_000,
    acc: overrides.acc ?? {
      fishingMs: 120_000 + idx * 1000,
      pausedMs: 0,
      lostMs: 0,
      attempts: '8',
      completedAttempts: '8',
      successes: overrides.successes ?? String(2 + idx),
      failures: {
        STRENGTH: '0',
        HOOK: '1',
        LINE_PHYSICAL: '0',
        ROD_PHYSICAL: '0',
        LINE_OPERATION: '0',
        ROD_OPERATION: '0',
      },
      empty: '1',
      replacement: '0',
      xp: overrides.xp ?? String(100 + idx * 10),
      levels: '0',
      goldIn: overrides.goldIn ?? String(30 + idx * 5),
      goldOut: '0',
      newFishAutoSaleGold: '0',
      consumedBaitReferenceGold: '0',
      fishValueGold: overrides.fishValueGold ?? String(60 + idx * 10),
      baitUsed: { 'bait.free': '5' },
      baitBought: {},
      baitOverflow: {},
      highlightArchiveIds: [],
      discoveryIds: [],
      achievementIds: [],
    },
    adEligibleGold: overrides.adEligibleGold ?? String(30 + idx * 5),
    adRewardGold: overrides.adRewardGold ?? String(15 + idx * 2),
    claimExpiresAt: overrides.claimExpiresAt ?? 1_700_090_000_000,
    adClaimed: overrides.adClaimed ?? false,
    configVersion: overrides.configVersion ?? 'cfg.test',
  };
}

class RevisionBoundReportsHarness {
  revision = 1;
  gold = '500';
  runState: RunState = 'RUNNING';
  bound = true;
  destroyed = false;
  initialized = true;
  bindingMode: ShellBindingMode = 'EXPLICIT_DEV_MOCK';
  persistence: PersistenceView = {
    status: 'READY',
    identity: { generation: '1', epoch: 'ep-1' },
    revision: '1',
  };
  reports: OfflineReport[];
  shellReportsLimit = 20;
  maxPageSize = 50;
  lastCommand: ShellViewState['lastCommand'] = null;
  readonly queryCalls: PageRequest[] = [];
  queryInterceptor:
    | ((req: PageRequest, callIdx: number, defaultExec: () => Result<Page<OfflineReport>>) => Result<Page<OfflineReport>>)
    | null = null;
  readonly root = new Node('CR1HarnessRoot');
  readonly dialog: ConfirmDialog;
  readonly panel: SaveAndReportsPanel;
  private artListeners = new Set<() => void>();

  constructor(initialReports: OfflineReport[], withArtLoader = false) {
    this.reports = initialReports;
    const assets = createMockUiAssets();
    this.dialog = new ConfirmDialog(this.root, 720, 1280, assets);
    const artLoader = withArtLoader
      ? ({
          getFrame: () => null,
          getLoadedCount: () => 0,
          subscribe: (fn: () => void) => {
            this.artListeners.add(fn);
            return () => {
              this.artListeners.delete(fn);
            };
          },
        } as never)
      : null;

    const controller = {
      getState: () => this.buildState(),
      queryReports: (req: PageRequest): Result<Page<OfflineReport>> => {
        const callIdx = this.queryCalls.length + 1;
        this.queryCalls.push({ ...req });
        const exec = (): Result<Page<OfflineReport>> => {
          if (this.runState !== 'RUNNING' && this.persistence.status !== 'READY') {
            return { ok: false, error: { code: 'NOT_RUNNING', retryable: false } };
          }
          if (!Number.isSafeInteger(req.limit) || req.limit < 1 || req.limit > this.maxPageSize) {
            return { ok: false, error: { code: 'INVALID_ARGUMENT', detail: 'limit out of range', retryable: false } };
          }
          let start = 0;
          if (req.cursor !== undefined) {
            const match = /^cur:r(\d+):o(\d+)$/.exec(req.cursor);
            if (!match) {
              return { ok: false, error: { code: 'INVALID_ARGUMENT', retryable: false } };
            }
            if (match[1] !== String(this.revision)) {
              return { ok: false, error: { code: 'STALE_REVISION', retryable: true } };
            }
            start = Number(match[2]);
          }
          const end = Math.min(this.reports.length, start + req.limit);
          const items = this.reports.slice(start, end).map((r) => JSON.parse(JSON.stringify(r)) as OfflineReport);
          const page: Page<OfflineReport> = {
            items,
            revision: String(this.revision),
            total: this.reports.length,
            ...(end < this.reports.length && items.length > 0
              ? { nextCursor: `cur:r${this.revision}:o${end}` }
              : {}),
          };
          return { ok: true, data: page };
        };
        if (this.queryInterceptor) {
          return this.queryInterceptor(req, callIdx, exec);
        }
        return exec();
      },
      recoverStandard: async () => ({ outcome: 'FAILED', reason: 'IO_UNAVAILABLE' }),
      confirmCorruptMarkerRecovery: async () => ({ outcome: 'FAILED', reason: 'IO_UNAVAILABLE' }),
      requestDelete: async () => ({ ok: false, error: { code: 'NOT_RUNNING', retryable: false } }),
      confirmDelete: async () => ({ ok: false, error: { code: 'NOT_RUNNING', retryable: false } }),
      clearDeleteChallenge: () => {},
      startNewGame: async () => ({ ok: false, error: { code: 'NOT_RUNNING', retryable: false } }),
    } as unknown as FormalAppController;

    this.panel = new SaveAndReportsPanel({
      assets,
      controller,
      router: { navigate: () => true } as never,
      dialog: this.dialog,
      artLoader,
    });
    this.root.addChild(this.panel.node);
  }

  buildState(): ShellViewState {
    const canBusiness = !this.destroyed && this.runState === 'RUNNING' && this.persistence.status === 'READY';
    return {
      bindingMode: this.bindingMode,
      bound: this.bound,
      destroyed: this.destroyed,
      initialized: this.initialized,
      runState: this.runState,
      revision: String(this.revision),
      nextSeq: '1',
      persistence: this.persistence,
      recommendedRoute: 'reports',
      canDispatchBusinessCommands: canBusiness,
      canStartNewGame: this.runState === 'DELETED' && this.persistence.status === 'DELETED',
      canConfirmCorruptMarker: false,
      canRecoverStandard: this.persistence.status === 'FROZEN',
      canRequestDelete: canBusiness || this.persistence.status === 'FROZEN',
      corruptMarkerPreview: null,
      activeReconfirmationPrompt: null,
      activeDeleteChallenge: null,
      player: canBusiness ? ({ gold: this.gold } as ShellViewState['player']) : null,
      reports: canBusiness ? this.reports.slice(0, this.shellReportsLimit) : [],
      lastCommand: this.lastCommand,
      lastError: null,
      lastRecovery: null,
      lastNewGame: null,
    } as unknown as ShellViewState;
  }

  render(): void {
    this.panel.render(this.buildState());
  }

  triggerArtRefresh(): void {
    for (const fn of this.artListeners) fn();
  }

  dispose(): void {
    this.panel.dispose();
  }
}

interface RealPersistentBundle {
  readonly controller: FormalAppController;
  readonly router: ShellRouter;
  readonly clock: DevControllableClock;
  setNextWriteFault(failNext: boolean): void;
}

function createInProcessDomainLock(): SaveDomainLock {
  const queues = new Map<string, Promise<unknown>>();
  return {
    async run(domain, task) {
      const prev = queues.get(domain) ?? Promise.resolve();
      let release!: () => void;
      const current = new Promise<void>((r) => {
        release = r;
      });
      queues.set(domain, prev.then(() => current));
      await prev;
      try {
        return await task();
      } finally {
        release();
      }
    },
  };
}

function createRealPersistentBundle(domain = 'dev.cr1.persistent'): RealPersistentBundle {
  const { config, versions } = buildValidatedDevConfigPack();
  const mem = new MemoryFilePort(10 * 1024 * 1024, domain);
  let failNextWrite = false;
  const files: FilePort = {
    read: (p) => mem.read(p),
    list: (p) => mem.list(p),
    remove: (p) => mem.remove(p),
    write: async (p, text) => {
      if (failNextWrite) {
        failNextWrite = false;
        throw new Error('INJECTED_WRITE_FAULT');
      }
      return mem.write(p, text);
    },
  };
  const lock = createInProcessDomainLock();
  const clock = new DevControllableClock(config.world.anchorRealMs, { realtime: false });
  const identity = new DevIdentityProvider(91);
  const app = createPersistentGameApplication({
    versions,
    engine: createProductionFishingEngine(),
    storage: { files, lock },
    clock,
    identity,
    storageDomain: domain,
    usage: 'RELEASE',
  });
  const controller = new FormalAppController(app, {
    bindingMode: 'EXPLICIT_DEV_REAL_ENGINE',
    storageDomain: domain,
  });
  const router = new ShellRouter();
  return {
    controller,
    router,
    clock,
    setNextWriteFault: (v: boolean) => {
      failNextWrite = v;
    },
  };
}

function queryAllReportsThroughPublicApi(bundle: { controller: FormalAppController }, limit = 3): OfflineReport[] {
  const all: OfflineReport[] = [];
  let cursor: Id | undefined = undefined;
  for (let pageIdx = 0; pageIdx < 100; pageIdx += 1) {
    const res = bundle.controller.queryReports({ limit, ...(cursor !== undefined ? { cursor } : {}) });
    assert.equal(res.ok, true, JSON.stringify(res));
    if (!res.ok) break;
    all.push(...res.data.items);
    if (!res.data.nextCursor) {
      assert.equal(all.length, res.data.total);
      break;
    }
    cursor = res.data.nextCursor;
  }
  return all;
}

async function waitForIdleController(bundle: { controller: FormalAppController }): Promise<void> {
  for (let i = 0; i < 60; i += 1) {
    const s = bundle.controller.getState();
    if (!s.commandInFlight && !s.recoveryInFlight && !s.deleteInFlight && !s.startNewGameInFlight) {
      await new Promise((r) => setTimeout(r, 5));
      const again = bundle.controller.getState();
      if (!again.commandInFlight && !again.recoveryInFlight && !again.deleteInFlight && !again.startNewGameInFlight) {
        return;
      }
    }
    await new Promise((r) => setTimeout(r, 5));
  }
}

async function generateRealOfflineReports(bundle: RealPersistentBundle, targetCount: number): Promise<OfflineReport[]> {
  // Set overflow policy to SELL_NEW so fishing continues across multiple offline sessions without pausing on full warehouse
  const curPol = bundle.controller.getState().policies;
  assert.ok(curPol);
  if (curPol.overflow !== 'SELL_NEW') {
    const setRes = await bundle.controller.dispatchCommand({
      type: 'SET_POLICIES',
      policies: { ...curPol, overflow: 'SELL_NEW' },
    });
    assert.equal(setRes.ok, true, JSON.stringify(setRes));
  }

  for (let i = 0; i < targetCount; i += 1) {
    if (!bundle.controller.getState().fishing?.enabled) {
      const startRes = await bundle.controller.dispatchCommand({ type: 'START_FISHING' });
      assert.equal(startRes.ok, true, JSON.stringify(startRes));
    }
    bundle.clock.advance(2000);
    const t = await bundle.controller.tick();
    assert.equal(t.ok, true, JSON.stringify(t));
    const hideRes = await bundle.controller.handlePlatformHide();
    assert.equal(hideRes.ok, true, JSON.stringify(hideRes));
    bundle.clock.advance(8000);
    const showRes = await bundle.controller.handlePlatformShow();
    assert.equal(showRes.ok, true, JSON.stringify(showRes));
  }

  if (bundle.controller.getState().fishing?.enabled) {
    const stopRes = await bundle.controller.dispatchCommand({ type: 'STOP_FISHING' });
    assert.equal(stopRes.ok, true, JSON.stringify(stopRes));
  }
  await waitForIdleController(bundle);
  const all = queryAllReportsThroughPublicApi(bundle, 3);
  assert.equal(all.length, targetCount, `Expected ${targetCount} real offline reports, got ${all.length}`);
  return all;
}

describe('FE-UI-001 Checkpoint C-R1 — Offline Report Pagination & Reading Stability (CR1-01..CR1-08)', () => {
  it('CR1-T01 (CR1-01): complete pagination across 0/1/3/4/7/10/25/53 reports without ShellViewState truncation or exceeding page limit', async () => {
    for (const count of [0, 1, 3, 4, 7, 10]) {
      const items = Array.from({ length: count }, (_, i) => makeStubReport(i + 1));
      const h = new RevisionBoundReportsHarness(items);
      h.render();

      assert.equal(h.panel.getSummarySnapshot().reportCount, count, `count=${count}`);
      assert.ok(readNodeLabel(h.panel.node, 'OfflineReportsCard_Title').includes(`共 ${count} 份`));
      for (const call of h.queryCalls) {
        assert.ok(call.limit <= 3, `queryReports limit must stay <= 3, got ${call.limit}`);
      }

      if (count === 0) {
        assert.equal(h.panel.getSummarySnapshot().selectedReportId, null);
        assert.equal(getButtonInteractable(h.panel.node, 'BtnRepNext'), false);
        assert.equal(getButtonInteractable(h.panel.node, 'BtnRepFirst'), false);
        assert.equal(getButtonInteractable(h.panel.node, 'BtnRepInspectDetail'), false);
      } else {
        const seenIds: string[] = [];
        const totalPages = Math.ceil(count / 3);
        for (let p = 0; p < totalPages; p += 1) {
          const pageStart = p * 3;
          const pageCount = Math.min(3, count - pageStart);
          for (let itemIdx = 0; itemIdx < pageCount; itemIdx += 1) {
            const snap = h.panel.getSummarySnapshot();
            seenIds.push(String(snap.selectedReportId));
            assert.equal(snap.selectedReportId, items[pageStart + itemIdx].id);
            if (itemIdx < pageCount - 1) {
              clickPanelButton(h.panel.node, 'BtnRepNextItem');
            }
          }
          if (p < totalPages - 1) {
            assert.equal(getButtonInteractable(h.panel.node, 'BtnRepNext'), true);
            h.revision += 1; // Global revision advances naturally between clicks
            h.render();
            clickPanelButton(h.panel.node, 'BtnRepNext');
          } else {
            assert.equal(getButtonInteractable(h.panel.node, 'BtnRepNext'), false);
          }
        }
        assert.deepEqual(seenIds, items.map((x) => x.id));
      }
      h.dispose();
    }

    // 25 reports where ShellViewState.reports only exposes the first 20 items
    {
      const items = Array.from({ length: 25 }, (_, i) => makeStubReport(i + 1));
      const h = new RevisionBoundReportsHarness(items);
      h.shellReportsLimit = 20;
      h.render();

      assert.equal(h.panel.getSummarySnapshot().reportCount, 25, 'Must read all 25 reports, not ShellViewState 20 cap');
      assert.ok(readNodeLabel(h.panel.node, 'OfflineReportsCard_Title').includes('共 25 份'));
      for (let p = 0; p < 8; p += 1) {
        h.revision += 1;
        h.render();
        clickPanelButton(h.panel.node, 'BtnRepNext');
      }
      assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.25');
      assert.equal(getButtonInteractable(h.panel.node, 'BtnRepNext'), false);
      assert.ok(readNodeLabel(h.panel.node, 'RepYieldLbl_0').includes(`成功渔获：${items[24].acc.successes} 条`));
      h.dispose();
    }

    // Real BE-009 engine maxPageSize = 50 boundary + 53-item multi-page harness
    {
      const realBundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
      await realBundle.controller.initialize();
      const ok50 = realBundle.controller.queryReports({ limit: 50 });
      assert.equal(ok50.ok, true);
      const fail51 = realBundle.controller.queryReports({ limit: 51 });
      assert.equal(fail51.ok, false);
      if (!fail51.ok) assert.equal(fail51.error.code, 'INVALID_ARGUMENT');
      realBundle.controller.destroy();
      realBundle.router.destroy();

      const items53 = Array.from({ length: 53 }, (_, i) => makeStubReport(i + 1));
      const h53 = new RevisionBoundReportsHarness(items53);
      h53.maxPageSize = 50;
      h53.render();
      assert.equal(h53.panel.getSummarySnapshot().reportCount, 53);
      for (const call of h53.queryCalls) {
        assert.ok(call.limit >= 1 && call.limit <= 3);
      }
      for (let p = 0; p < 17; p += 1) {
        clickPanelButton(h53.panel.node, 'BtnRepNext');
      }
      assert.equal(h53.panel.getSummarySnapshot().selectedReportId, 'rep.52');
      clickPanelButton(h53.panel.node, 'BtnRepNextItem');
      assert.equal(h53.panel.getSummarySnapshot().selectedReportId, 'rep.53');
      h53.dispose();
    }
  });

  it('CR1-T02 (CR1-02): multi-page navigation, in-page prev/next, detail modal fidelity, and voluntary return to first page', () => {
    const items = Array.from({ length: 7 }, (_, i) => makeStubReport(i + 1, { xp: String(200 + i), goldIn: String(50 + i) }));
    const h = new RevisionBoundReportsHarness(items);
    h.render();
    assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.1');
    assert.equal(getButtonInteractable(h.panel.node, 'BtnRepFirst'), false);

    // Navigate to page 2 -> rep.4, step to rep.6, wrap back via BtnRepPrevItem, then page 3 -> rep.7
    clickPanelButton(h.panel.node, 'BtnRepNext');
    assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.4');
    assert.equal(getButtonInteractable(h.panel.node, 'BtnRepFirst'), true);

    clickPanelButton(h.panel.node, 'BtnRepNextItem');
    assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.5');
    clickPanelButton(h.panel.node, 'BtnRepNextItem');
    assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.6');
    clickPanelButton(h.panel.node, 'BtnRepPrevItem');
    assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.5');

    clickPanelButton(h.panel.node, 'BtnRepNext');
    assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.7');
    assert.equal(getButtonInteractable(h.panel.node, 'BtnRepNext'), false);

    // Inspect detail on rep.7 and verify exact fields + close preserves selection
    clickPanelButton(h.panel.node, 'BtnRepInspectDetail');
    assert.equal(h.dialog.isVisible(), true);
    const dSnap = h.dialog.getSnapshot();
    assert.ok(dSnap.title.includes('rep.7'), dSnap.title);
    assert.ok(dSnap.body.includes('+206 XP'), dSnap.body);
    assert.ok(dSnap.body.includes('+56 金'), dSnap.body);
    assert.equal(h.dialog.triggerConfirmForTest(), true);
    assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.7');

    // Voluntary return to first page shows newest rep.1
    clickPanelButton(h.panel.node, 'BtnRepFirst');
    assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.1');
    assert.equal(getButtonInteractable(h.panel.node, 'BtnRepFirst'), false);
    assert.equal(getButtonInteractable(h.panel.node, 'BtnRepNext'), true);
    h.dispose();
  });

  it('CR1-T03 (CR1-03): reading position stays locked on older report across continuous global revision, ticker ticks, art refreshes, and 4 real BE-009 reports', async () => {
    // Part A: Isolated revision-bound cursor harness + artLoader refresh + gold updates
    {
      const items = Array.from({ length: 4 }, (_, i) => makeStubReport(i + 1));
      const h = new RevisionBoundReportsHarness(items, true);
      h.render();
      clickPanelButton(h.panel.node, 'BtnRepNext');
      assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.4');

      const callsAfterPage2 = h.queryCalls.length;
      // Same revision repeat render + local item inspect must NOT trigger redundant full scans
      h.render();
      h.render();
      h.triggerArtRefresh();
      assert.equal(h.queryCalls.length, callsAfterPage2);

      // Advance global revision 15 times while gold keeps updating normally
      for (let step = 1; step <= 15; step += 1) {
        h.revision += 1;
        h.gold = String(500 + step * 10);
        h.render();
        assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.4', `Reset at rev step ${step}`);
        assert.equal(h.panel.getSummarySnapshot().reportStaleResetCount, 0);
        assert.ok(readNodeLabel(h.panel.node, 'RepYieldLbl_2').includes(`当前实时余额：${h.gold} 金`));
      }

      // Open detail and let revision keep advancing while modal is open
      clickPanelButton(h.panel.node, 'BtnRepInspectDetail');
      assert.equal(h.dialog.isVisible(), true);
      for (let step = 1; step <= 4; step += 1) {
        h.revision += 1;
        h.render();
        assert.equal(h.dialog.isVisible(), true);
        assert.ok(h.dialog.getSnapshot().title.includes('rep.4'));
      }
      assert.equal(h.dialog.triggerConfirmForTest(), true);
      assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.4');
      h.dispose();
    }

    // Part B: Real unmodified BE-009 engine with 4 real persisted OfflineReports
    {
      const bundle = createRealPersistentBundle('dev.cr1.real4.stability');
      await bundle.controller.initialize();
      const allReal = await generateRealOfflineReports(bundle, 4);
      const fourthId = allReal[3].id;

      const root = new Node('Real4Root');
      const assets = createMockUiAssets();
      const dialog = new ConfirmDialog(root, 720, 1280, assets);
      const panel = new SaveAndReportsPanel({
        assets,
        controller: bundle.controller,
        router: bundle.router,
        dialog,
        artLoader: null,
      });
      root.addChild(panel.node);

      panel.render(bundle.controller.getState());
      assert.equal(panel.getSummarySnapshot().reportCount, 4);
      assert.equal(panel.getSummarySnapshot().selectedReportId, allReal[0].id);

      // Navigate to page 2 -> 4th real report
      clickPanelButton(panel.node, 'BtnRepNext');
      assert.equal(panel.getSummarySnapshot().selectedReportId, fourthId);
      assert.equal(panel.getSummarySnapshot().reportStaleResetCount, 0);

      // Stopped fishing ticks (revision may still advance via world clock/ticker ticks) + active fishing ticks
      const revStart = BigInt(bundle.controller.getState().revision);
      for (let i = 0; i < 6; i += 1) {
        bundle.clock.advance(2000);
        await bundle.controller.tick();
        panel.render(bundle.controller.getState());
        assert.equal(panel.getSummarySnapshot().selectedReportId, fourthId);
      }

      // Start fishing so stateRevision actively advances every catch/attempt while reading 4th report
      await bundle.controller.dispatchCommand({ type: 'START_FISHING' });
      for (let i = 0; i < 8; i += 1) {
        bundle.clock.advance(1500);
        await bundle.controller.tick();
        panel.render(bundle.controller.getState());
        assert.equal(panel.getSummarySnapshot().selectedReportId, fourthId);
        assert.equal(panel.getSummarySnapshot().reportStaleResetCount, 0);
      }
      const revEnd = BigInt(bundle.controller.getState().revision);
      assert.ok(revEnd > revStart, `Expected real stateRevision to advance (${revStart} -> ${revEnd})`);

      // Inspect detail on 4th real report and verify fields match public report
      clickPanelButton(panel.node, 'BtnRepInspectDetail');
      assert.equal(dialog.isVisible(), true);
      assert.ok(dialog.getSnapshot().title.includes(fourthId));
      assert.ok(dialog.getSnapshot().body.includes(`+${allReal[3].acc.xp} XP`));
      dialog.triggerConfirmForTest();
      assert.equal(panel.getSummarySnapshot().selectedReportId, fourthId);

      panel.dispose();
      bundle.controller.destroy();
      bundle.router.destroy();
    }
  });

  it('CR1-T04 (CR1-04): bounded STALE_REVISION retry, mixed-revision rejection, anomalous/failed page fail-closed, and explicit stale-fallback labeling', () => {
    // 1. Transient STALE_REVISION on page 2 -> discards partial page 1, retries cleanly, keeps rep.4 selected
    {
      const items = Array.from({ length: 5 }, (_, i) => makeStubReport(i + 1));
      const h = new RevisionBoundReportsHarness(items);
      h.render();
      clickPanelButton(h.panel.node, 'BtnRepNext');
      assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.4');

      let staleInjected = false;
      h.queryInterceptor = (req, _callIdx, exec) => {
        if (req.cursor && !staleInjected) {
          staleInjected = true;
          h.revision += 1;
          return { ok: false, error: { code: 'STALE_REVISION', retryable: true } };
        }
        return exec();
      };
      h.revision += 1;
      h.render();
      assert.equal(staleInjected, true);
      assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.4');
      assert.equal(h.panel.getSummarySnapshot().reportCount, 5);
      assert.equal(h.panel.getSummarySnapshot().reportStaleResetCount, 0);
      h.dispose();
    }

    // 2. Cross-page revision drift without STALE_REVISION error -> discards mixed pages and retries cleanly
    {
      const items = Array.from({ length: 5 }, (_, i) => makeStubReport(i + 1));
      const h = new RevisionBoundReportsHarness(items);
      let driftedOnce = false;
      h.queryInterceptor = (req, _callIdx, exec) => {
        const res = exec();
        if (res.ok && req.cursor && !driftedOnce) {
          driftedOnce = true;
          return { ok: true, data: { ...res.data, revision: String(h.revision + 99) } };
        }
        return res;
      };
      h.render();
      assert.equal(driftedOnce, true);
      assert.equal(h.panel.getSummarySnapshot().reportCount, 5);
      assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.1');
      h.dispose();
    }

    // 3. Persistent STALE_REVISION exceeds retry bound -> bounded exit, no partial result on initial load, then recoverable
    {
      const items = Array.from({ length: 5 }, (_, i) => makeStubReport(i + 1));
      const h = new RevisionBoundReportsHarness(items);
      h.queryInterceptor = (req, _callIdx, exec) => {
        if (req.cursor) {
          return { ok: false, error: { code: 'STALE_REVISION', retryable: true } };
        }
        return exec();
      };
      h.render();
      assert.ok(h.queryCalls.length <= 10, `Retries must be bounded, got ${h.queryCalls.length} calls`);
      assert.equal(h.panel.getSummarySnapshot().reportCount, 0, 'Must NOT publish partial page 1 on initial failure');
      assert.equal(h.panel.getSummarySnapshot().selectedReportId, null);
      assert.ok(readNodeLabel(h.panel.node, 'OfflineReportsCard_Title').includes('不可用') || readNodeLabel(h.panel.node, 'OfflineReportsCard_Title').includes('失败'));

      // Recover when backend stabilizes
      h.queryInterceptor = null;
      clickPanelButton(h.panel.node, 'BtnRepFirst');
      assert.equal(h.panel.getSummarySnapshot().reportCount, 5);
      assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.1');
      h.dispose();
    }

    // 4. All pagination anomalies fail-closed on initial load AND preserve labeled stale fallback when refreshing an existing snapshot
    const anomalyFactories: {
      name: string;
      intercept: (req: PageRequest, callIdx: number, exec: () => Result<Page<OfflineReport>>) => Result<Page<OfflineReport>>;
    }[] = [
      {
        name: 'mid-page SAVE_IO error',
        intercept: (req, _c, exec) =>
          req.cursor ? { ok: false, error: { code: 'SAVE_IO' as ErrorCode, retryable: true } } : exec(),
      },
      {
        name: 'duplicate/cyclic nextCursor',
        intercept: (_req, _c, exec) => {
          const r = exec();
          return r.ok ? { ok: true, data: { ...r.data, nextCursor: 'loop-cursor' } } : r;
        },
      },
      {
        name: 'empty string nextCursor',
        intercept: (_req, _c, exec) => {
          const r = exec();
          return r.ok ? { ok: true, data: { ...r.data, nextCursor: '' } } : r;
        },
      },
      {
        name: 'empty page with nextCursor',
        intercept: (req, _c, exec) => {
          const r = exec();
          if (r.ok && req.cursor) {
            return { ok: true, data: { ...r.data, items: [], nextCursor: 'extra-cur' } };
          }
          return r;
        },
      },
      {
        name: 'duplicate report ID across pages',
        intercept: (req, _c, exec) => {
          const r = exec();
          if (r.ok && req.cursor && r.data.items.length > 0) {
            r.data.items[0] = makeStubReport(1);
          }
          return r;
        },
      },
      {
        name: 'total drift across pages',
        intercept: (req, _c, exec) => {
          const r = exec();
          if (r.ok && req.cursor) {
            return { ok: true, data: { ...r.data, total: r.data.total + 2 } };
          }
          return r;
        },
      },
      {
        name: 'premature termination (missing nextCursor before total)',
        intercept: (_req, _c, exec) => {
          const r = exec();
          if (r.ok) {
            return { ok: true, data: { items: r.data.items, revision: r.data.revision, total: 5 } };
          }
          return r;
        },
      },
    ];

    for (const anomaly of anomalyFactories) {
      // Case A: Initial load fails closed -> zero partial results
      const items = Array.from({ length: 5 }, (_, i) => makeStubReport(i + 1));
      const hInit = new RevisionBoundReportsHarness(items);
      hInit.queryInterceptor = anomaly.intercept;
      hInit.render();
      assert.equal(hInit.panel.getSummarySnapshot().reportCount, 0, `${anomaly.name}: initial load must fail closed`);
      assert.equal(hInit.panel.getSummarySnapshot().selectedReportId, null, `${anomaly.name}: no selectedReportId`);
      hInit.dispose();

      // Case B: Existing valid snapshot on rep.4 -> refresh failure keeps intact snapshot, marks stale clearly, never mixes partial
      const hExisting = new RevisionBoundReportsHarness(items);
      hExisting.render();
      clickPanelButton(hExisting.panel.node, 'BtnRepNext');
      assert.equal(hExisting.panel.getSummarySnapshot().selectedReportId, 'rep.4');

      hExisting.queryInterceptor = anomaly.intercept;
      hExisting.revision += 1;
      hExisting.render();
      const snap = hExisting.panel.getSummarySnapshot();
      assert.equal(snap.selectedReportId, 'rep.4', `${anomaly.name}: stale fallback preserves anchor`);
      assert.equal(snap.reportCount, 5, `${anomaly.name}: stale fallback preserves complete total`);
      assert.equal(snap.reportSnapshotIsStale, true, `${anomaly.name}: must explicitly mark snapshot stale`);
      assert.ok(
        readNodeLabel(hExisting.panel.node, 'OfflineReportsCard_Title').includes('非最新'),
        `${anomaly.name}: title must warn snapshot is not latest`
      );
      hExisting.dispose();
    }
  });

  it('CR1-T05 (CR1-05): handles report insertion, retention eviction with detail auto-close, and same-ID field updates', () => {
    const initial = [makeStubReport(1), makeStubReport(2), makeStubReport(3), makeStubReport(4)];
    const h = new RevisionBoundReportsHarness(initial);
    h.shellReportsLimit = 3; // Intentionally hide rep.4 from ShellViewState.reports
    h.render();
    clickPanelButton(h.panel.node, 'BtnRepNext');
    assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.4');

    // 1. Insert new report rep.0 at front -> rep.4 remains selected even though its global index shifted from 3 to 4!
    h.reports = [makeStubReport(0), ...h.reports];
    h.revision += 1;
    h.render();
    assert.equal(h.panel.getSummarySnapshot().reportCount, 5);
    assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.4');

    // 2. Same-ID public field change (adClaimed: false -> true) on rep.4 while it is NOT in ShellViewState.reports
    h.reports = h.reports.map((r) => (r.id === 'rep.4' ? makeStubReport(4, { adClaimed: true, xp: '777' }) : r));
    h.revision += 1;
    h.render();
    assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.4');
    assert.ok(readNodeLabel(h.panel.node, 'OfflineReportsCard_Body').includes('已领=true'));
    clickPanelButton(h.panel.node, 'BtnRepInspectDetail');
    assert.ok(h.dialog.getSnapshot().body.includes('+777 XP'));
    assert.ok(h.dialog.getSnapshot().body.includes('已领=true'));

    // 3. Evict rep.4 while detail modal is open -> detail modal auto-closes, selection moves safely to valid remaining report
    h.reports = h.reports.filter((r) => r.id !== 'rep.4');
    h.revision += 1;
    h.render();
    assert.equal(h.dialog.isVisible(), false, 'Evicted report detail modal MUST close automatically');
    const afterEvictId = h.panel.getSummarySnapshot().selectedReportId;
    assert.ok(afterEvictId !== null && afterEvictId !== 'rep.4');
    assert.equal(h.reports.some((r) => r.id === afterEvictId), true);
    assert.equal(h.panel.getSummarySnapshot().reportCount, 4);

    // 4. Voluntary return to latest first page shows newly inserted rep.0
    clickPanelButton(h.panel.node, 'BtnRepFirst');
    assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'rep.0');

    // 5. All reports evicted -> calm empty state
    h.reports = [];
    h.revision += 1;
    h.render();
    assert.equal(h.panel.getSummarySnapshot().reportCount, 0);
    assert.equal(h.panel.getSummarySnapshot().selectedReportId, null);
    h.dispose();
  });

  it('CR1-T06 (CR1-06): save identity isolation across real delete-cancel, FROZEN recovery, delete -> new generation, and unreadable states', async () => {
    // Part A: Real BE-009 engine with 4 real reports
    {
      const bundle = createRealPersistentBundle('dev.cr1.real4.save_isolation');
      await bundle.controller.initialize();
      const allReal = await generateRealOfflineReports(bundle, 4);
      const fourthId = allReal[3].id;

      const root = new Node('CR1SaveRoot');
      const assets = createMockUiAssets();
      const dialog = new ConfirmDialog(root, 720, 1280, assets);
      const panel = new SaveAndReportsPanel({
        assets,
        controller: bundle.controller,
        router: bundle.router,
        dialog,
        artLoader: null,
      });
      root.addChild(panel.node);

      panel.render(bundle.controller.getState());
      clickPanelButton(panel.node, 'BtnRepNext');
      assert.equal(panel.getSummarySnapshot().selectedReportId, fourthId);

      // 1. Delete cancel keeps identity, all 4 reports, and reading anchor
      clickPanelButton(panel.node, 'BtnSaveRequestDelete');
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(dialog.isVisible(), true);
      assert.equal(dialog.triggerCancelForTest(), true);
      await waitForIdleController(bundle);
      panel.render(bundle.controller.getState());
      assert.equal(panel.getSummarySnapshot().reportCount, 4);
      assert.equal(panel.getSummarySnapshot().selectedReportId, fourthId);

      // 2. Open report detail, then trigger FROZEN -> detail modal closes & reports hidden; recoverStandard restores 4 reports
      clickPanelButton(panel.node, 'BtnRepInspectDetail');
      assert.equal(dialog.isVisible(), true);
      bundle.setNextWriteFault(true);
      const cmdRes = await bundle.controller.dispatchCommand({ type: 'START_FISHING' });
      assert.equal(cmdRes.ok, false);
      panel.render(bundle.controller.getState());
      assert.equal(bundle.controller.getState().persistence.status, 'FROZEN');
      assert.equal(dialog.isVisible(), false, 'Old report detail must close when save becomes FROZEN');
      assert.equal(panel.getSummarySnapshot().reportCount, 0);
      assert.equal(panel.getSummarySnapshot().selectedReportId, null);

      clickPanelButton(panel.node, 'BtnSaveRecoverStd');
      await waitForIdleController(bundle);
      panel.render(bundle.controller.getState());
      assert.equal(bundle.controller.getState().persistence.status, 'READY');
      assert.equal(panel.getSummarySnapshot().reportCount, 4);

      // Navigate back to 4th report and open detail before full delete
      clickPanelButton(panel.node, 'BtnRepNext');
      assert.equal(panel.getSummarySnapshot().selectedReportId, fourthId);
      clickPanelButton(panel.node, 'BtnRepInspectDetail');
      assert.equal(dialog.isVisible(), true);

      // Close detail via confirm button, then confirm full delete -> DELETED hides old reports; startNewGame -> 0 reports
      dialog.triggerConfirmForTest();
      clickPanelButton(panel.node, 'BtnSaveRequestDelete');
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(dialog.triggerConfirmForTest(), true);
      await waitForIdleController(bundle);
      panel.render(bundle.controller.getState());
      assert.equal(bundle.controller.getState().persistence.status, 'DELETED');
      assert.equal(panel.getSummarySnapshot().reportCount, 0);
      assert.equal(panel.getSummarySnapshot().selectedReportId, null);

      clickPanelButton(panel.node, 'BtnSaveStartNewGame');
      await waitForIdleController(bundle);
      panel.render(bundle.controller.getState());
      assert.equal(bundle.controller.getState().persistence.status, 'READY');
      assert.equal(panel.getSummarySnapshot().reportCount, 0, 'New generation MUST NOT leak old generation reports');
      assert.equal(panel.getSummarySnapshot().selectedReportId, null);

      panel.dispose();
      bundle.controller.destroy();
      bundle.router.destroy();
    }

    // Part B: Isolated identity switch, missing identity, INITIALIZING, DELETED, destroyed, PRODUCTION_UNBOUND
    {
      const gen1Reports = [makeStubReport(1, { id: 'gen1.rep.1' }), makeStubReport(2, { id: 'gen1.rep.2' })];
      const gen2Reports = [makeStubReport(1, { id: 'gen2.rep.1' })];
      const h = new RevisionBoundReportsHarness(gen1Reports);
      h.render();
      assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'gen1.rep.1');
      clickPanelButton(h.panel.node, 'BtnRepInspectDetail');
      assert.equal(h.dialog.isVisible(), true);

      // Identity switches directly (gen 1 / ep-1 -> gen 2 / ep-2)
      h.reports = gen2Reports;
      h.persistence = { status: 'READY', identity: { generation: '2', epoch: 'ep-2' }, revision: '1' };
      h.revision = 1;
      h.render();
      assert.equal(h.dialog.isVisible(), false, 'Old generation detail modal MUST close on identity switch');
      assert.equal(h.panel.getSummarySnapshot().reportCount, 1);
      assert.equal(h.panel.getSummarySnapshot().selectedReportId, 'gen2.rep.1');

      // Missing identity fields / INITIALIZING / PRODUCTION_UNBOUND / destroyed -> hide safely
      const unreadableMutations: Array<() => void> = [
        () => {
          h.persistence = { status: 'READY', identity: { generation: '', epoch: 'ep-2' }, revision: '1' };
        },
        () => {
          h.persistence = { status: 'INITIALIZING' };
          h.runState = 'INITIALIZING';
        },
        () => {
          h.persistence = { status: 'READY', identity: { generation: '2', epoch: 'ep-2' }, revision: '1' };
          h.runState = 'OFFLINE_SETTLING';
        },
        () => {
          h.runState = 'RUNNING';
          h.bindingMode = 'PRODUCTION_UNBOUND';
        },
        () => {
          h.bindingMode = 'EXPLICIT_DEV_MOCK';
          h.destroyed = true;
        },
      ];
      for (const mutate of unreadableMutations) {
        h.persistence = { status: 'READY', identity: { generation: '2', epoch: 'ep-2' }, revision: '1' };
        h.runState = 'RUNNING';
        h.bindingMode = 'EXPLICIT_DEV_MOCK';
        h.destroyed = false;
        h.render();
        clickPanelButton(h.panel.node, 'BtnRepInspectDetail');
        assert.equal(h.dialog.isVisible(), true);

        mutate();
        h.render();
        assert.equal(h.dialog.isVisible(), false, 'Report detail modal must close in unreadable state');
        assert.equal(h.panel.getSummarySnapshot().reportCount, 0);
        assert.equal(h.panel.getSummarySnapshot().selectedReportId, null);
      }
      h.dispose();
    }
  });

  it('CR1-T07 (CR1-07): strict read-only guarantee — zero business commands and unchanged assets on 4 real reports', async () => {
    const bundle = createRealPersistentBundle('dev.cr1.real4.readonly');
    await bundle.controller.initialize();
    const allReal = await generateRealOfflineReports(bundle, 4);

    let commandDispatchCount = 0;
    const origDispatch = bundle.controller.dispatchCommand.bind(bundle.controller);
    bundle.controller.dispatchCommand = (async (cmd: Parameters<typeof origDispatch>[0]) => {
      commandDispatchCount += 1;
      return origDispatch(cmd);
    }) as typeof bundle.controller.dispatchCommand;

    const root = new Node('CR1ReadOnlyRoot');
    const assets = createMockUiAssets();
    const dialog = new ConfirmDialog(root, 720, 1280, assets);
    const panel = new SaveAndReportsPanel({
      assets,
      controller: bundle.controller,
      router: bundle.router,
      dialog,
      artLoader: null,
    });
    root.addChild(panel.node);

    const beforeState = bundle.controller.getState();
    const beforeGold = beforeState.player!.gold;
    const beforeXp = beforeState.player!.xpInLevel;
    const beforeLevel = beforeState.player!.level;
    const beforeNextSeq = beforeState.nextSeq;
    const beforeStats = JSON.stringify(beforeState.statistics);
    const beforeInvCount = beforeState.inventory!.count;
    const beforeAllocated = JSON.stringify(beforeState.player!.allocated);

    panel.render(beforeState);
    clickPanelButton(panel.node, 'BtnRepNext');
    assert.equal(panel.getSummarySnapshot().selectedReportId, allReal[3].id);
    clickPanelButton(panel.node, 'BtnRepInspectDetail');
    dialog.triggerConfirmForTest();
    clickPanelButton(panel.node, 'BtnRepFirst');
    clickPanelButton(panel.node, 'BtnRepNextItem');
    clickPanelButton(panel.node, 'BtnRepPrevItem');
    clickPanelButton(panel.node, 'BtnRepNext');
    panel.render(bundle.controller.getState());

    const afterState = bundle.controller.getState();
    assert.equal(commandDispatchCount, 0, 'Browsing/paginating/inspecting reports must dispatch 0 commands');
    assert.equal(afterState.nextSeq, beforeNextSeq);
    assert.equal(afterState.player!.gold, beforeGold);
    assert.equal(afterState.player!.xpInLevel, beforeXp);
    assert.equal(afterState.player!.level, beforeLevel);
    assert.equal(afterState.inventory!.count, beforeInvCount);
    assert.equal(JSON.stringify(afterState.statistics), beforeStats);
    assert.equal(JSON.stringify(afterState.player!.allocated), beforeAllocated);

    panel.dispose();
    bundle.controller.destroy();
    bundle.router.destroy();
  });
});
