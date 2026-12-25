/**
 * FE-UI-002 B4 Dedicated Behavioral & Safety Verification Suite (B4-T01 .. B4-T07).
 *
 * Covers B4-01 .. B4-09 presentation, financial precision, read-only invariants,
 * C-R1 real BE-009 multi-report reading stability, save safety & collapsible diagnostics,
 * isolated delete/new-game generation boundaries, PoliciesPanel draft/order/re-entrancy,
 * AdsPanel BE-010 paused honesty, shared ConfirmDialog hardening across ALL consumers,
 * and B4 art/UUID/isolation static audit.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { Button, Label, Node, SpriteFrame } from 'cc';
import type {
  FilePort,
  Id,
  OfflineReport,
  Page,
  PageRequest,
  Policies,
  Result,
} from '@idle-fishing/contracts';
import {
  createPersistentGameApplication,
  createProductionFishingEngine,
  type SaveDomainLock,
} from '../../../apps/game-client/assets/scripts/app/BusinessRuntimeBridge';
import {
  FormalAppController,
  type ShellViewState,
} from '../../../apps/game-client/assets/scripts/app/FormalAppController';
import { ShellRouter } from '../../../apps/game-client/assets/scripts/app/ShellNavigation';
import { MemoryFilePort } from '../../../apps/game-client/assets/scripts/platform/BrowserFilePort';
import type { UiAssets } from '../../../apps/game-client/assets/scripts/ui/CodeFirstFactory';
import { ConfirmDialog } from '../../../apps/game-client/assets/scripts/ui/ConfirmDialog';
import { registerDisplayLabels } from '../../../apps/game-client/assets/scripts/ui/GameTheme';
import { MainGameShellView } from '../../../apps/game-client/assets/scripts/ui/MainGameShellView';
import { AdsPanel } from '../../../apps/game-client/assets/scripts/ui/panels/AdsPanel';
import { AquariumPanel } from '../../../apps/game-client/assets/scripts/ui/panels/AquariumPanel';
import { CollectionPanel } from '../../../apps/game-client/assets/scripts/ui/panels/CollectionPanel';
import { PoliciesPanel } from '../../../apps/game-client/assets/scripts/ui/panels/PoliciesPanel';
import { SaveAndReportsPanel } from '../../../apps/game-client/assets/scripts/ui/panels/SaveAndReportsPanel';
import { StatsPanel } from '../../../apps/game-client/assets/scripts/ui/panels/StatsPanel';
import { WarehousePanel } from '../../../apps/game-client/assets/scripts/ui/panels/WarehousePanel';
import {
  buildRealHighlightsSummary,
  computeSignedNetGold,
  formatBaitOverflowSummary,
  WelcomeReportPromptTracker,
} from '../../../apps/game-client/assets/scripts/ui/panels/b4/B4ReportFormatters';
import {
  buildValidatedDevConfigPack,
  DEV_DISPLAY_LABELS,
} from '../../../apps/game-client/assets/scripts/testing/DevConfigFixture';
import {
  createDevCorruptMarkerPreview,
  createIsolatedDevGameApplication,
  createPrebuiltDevValidLoad,
  DevControllableClock,
  DevIdentityProvider,
} from '../../../apps/game-client/assets/scripts/testing/DevRuntimePorts';

registerDisplayLabels(DEV_DISPLAY_LABELS);

function findNode(root: Node, name: string): Node | null {
  if (root.name === name) return root;
  for (const child of root.children) {
    const f = findNode(child, name);
    if (f) return f;
  }
  return null;
}

function readLabel(root: Node, name: string): string {
  const n = findNode(root, name);
  assert.ok(n, `Missing node ${name}`);
  const lbl = n.getComponent(Label);
  assert.ok(lbl, `Missing Label on ${name}`);
  return lbl.string;
}

function getBtnInteractable(root: Node, name: string): boolean {
  const n = findNode(root, name);
  assert.ok(n, `Missing button ${name}`);
  const btn = n.getComponent(Button);
  assert.ok(btn, `Missing Button on ${name}`);
  return btn.interactable;
}

function clickBtn(root: Node, name: string): void {
  const n = findNode(root, name);
  assert.ok(n, `Missing button ${name}`);
  const btn = n.getComponent(Button);
  assert.ok(btn, `Missing Button on ${name}`);
  n.emit(Button.EventType.CLICK, btn);
}

function createMockUiAssets(): UiAssets {
  return { whiteFrame: new SpriteFrame('mock_white'), artLoader: null } as unknown as UiAssets;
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

function createRealPersistentBundle(domain: string) {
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
        throw new Error('INJECTED_B4_WRITE_FAULT');
      }
      return mem.write(p, text);
    },
  };
  const lock = createInProcessDomainLock();
  const clock = new DevControllableClock(config.world.anchorRealMs, { realtime: false });
  const identity = new DevIdentityProvider(404);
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

async function waitForIdle(controller: FormalAppController): Promise<void> {
  for (let i = 0; i < 60; i += 1) {
    const s = controller.getState();
    if (!s.commandInFlight && !s.recoveryInFlight && !s.deleteInFlight && !s.startNewGameInFlight) {
      await new Promise((r) => setTimeout(r, 4));
      const again = controller.getState();
      if (!again.commandInFlight && !again.recoveryInFlight && !again.deleteInFlight && !again.startNewGameInFlight) {
        return;
      }
    }
    await new Promise((r) => setTimeout(r, 4));
  }
}

async function generateRealReports(
  bundle: ReturnType<typeof createRealPersistentBundle>,
  count: number
): Promise<OfflineReport[]> {
  const curPol = bundle.controller.getState().policies!;
  if (curPol.overflow !== 'SELL_NEW') {
    const r = await bundle.controller.dispatchCommand({
      type: 'SET_POLICIES',
      policies: { ...curPol, overflow: 'SELL_NEW' },
    });
    assert.equal(r.ok, true);
  }
  for (let i = 0; i < count; i += 1) {
    if (!bundle.controller.getState().fishing?.enabled) {
      assert.equal((await bundle.controller.dispatchCommand({ type: 'START_FISHING' })).ok, true);
    }
    bundle.clock.advance(2000);
    await bundle.controller.tick();
    assert.equal((await bundle.controller.handlePlatformHide()).ok, true);
    bundle.clock.advance(10_000);
    assert.equal((await bundle.controller.handlePlatformShow()).ok, true);
  }
  if (bundle.controller.getState().fishing?.enabled) {
    await bundle.controller.dispatchCommand({ type: 'STOP_FISHING' });
  }
  await waitForIdle(bundle.controller);
  const all: OfflineReport[] = [];
  let cursor: Id | undefined;
  for (let i = 0; i < 20; i += 1) {
    const res = bundle.controller.queryReports({ limit: 3, ...(cursor ? { cursor } : {}) });
    assert.equal(res.ok, true);
    if (!res.ok) break;
    all.push(...res.data.items);
    if (!res.data.nextCursor) break;
    cursor = res.data.nextCursor;
  }
  assert.equal(all.length, count);
  return all;
}

async function catchIntoWarehouse(
  bundle: ReturnType<typeof createIsolatedDevGameApplication>,
  minCount = 2
): Promise<void> {
  assert.equal((await bundle.controller.dispatchCommand({ type: 'START_FISHING' })).ok, true);
  for (let i = 0; i < 80; i += 1) {
    bundle.clock.advance(2000);
    await bundle.controller.tick();
    if ((bundle.controller.getState().inventory?.count ?? 0) >= minCount) break;
  }
  await bundle.controller.dispatchCommand({ type: 'STOP_FISHING' });
  await waitForIdle(bundle.controller);
  assert.ok((bundle.controller.getState().inventory?.count ?? 0) >= minCount);
}

function makeReport(idx: number, overrides?: Partial<OfflineReport> & Partial<OfflineReport['acc']>): OfflineReport {
  return {
    id: overrides?.id ?? `rep.b4.${idx}`,
    sessionId: `sess.b4.${idx}`,
    startedAt: 1_700_000_000_000 + idx * 1000,
    endedAt: 1_700_003_600_000 + idx * 1000,
    deadline: 1_700_028_800_000,
    acc: {
      fishingMs: overrides?.fishingMs ?? 120_000,
      pausedMs: overrides?.pausedMs ?? 15_000,
      lostMs: overrides?.lostMs ?? 5_000,
      attempts: overrides?.attempts ?? '8',
      completedAttempts: '8',
      successes: overrides?.successes ?? '5',
      failures: {
        STRENGTH: '0',
        HOOK: '1',
        LINE_PHYSICAL: '0',
        ROD_PHYSICAL: '0',
        LINE_OPERATION: '0',
        ROD_OPERATION: '0',
      },
      empty: overrides?.empty ?? '2',
      replacement: overrides?.replacement ?? '1',
      xp: overrides?.xp ?? '120',
      levels: overrides?.levels ?? '1',
      goldIn: overrides?.goldIn ?? '100',
      goldOut: overrides?.goldOut ?? '30',
      newFishAutoSaleGold: overrides?.newFishAutoSaleGold ?? '40',
      consumedBaitReferenceGold: '10',
      fishValueGold: overrides?.fishValueGold ?? '250',
      baitUsed: overrides?.baitUsed ?? {},
      baitBought: overrides?.baitBought ?? {},
      baitOverflow: overrides?.baitOverflow ?? {},
      highlightArchiveIds: overrides?.highlightArchiveIds ?? [],
      discoveryIds: overrides?.discoveryIds ?? [],
      achievementIds: overrides?.achievementIds ?? [],
    },
    adEligibleGold: '70',
    adRewardGold: '35',
    claimExpiresAt: 1_700_090_000_000,
    adClaimed: overrides?.adClaimed ?? false,
    configVersion: 'cfg.b4',
  };
}

describe('FE-UI-002 B4 — Offline Reports, Save Safety, Policies, Ads, Dialogs & Art Audit', () => {
  it('B4-T01 (B4-02): exact BigInt signed net gold, real-only highlights, read-only acknowledge & once-per-save-per-report welcome tracker', async () => {
    // 1. BigInt precision, zero, negative net, and bait overflow
    const pos = computeSignedNetGold('9007199254740995', '2');
    assert.equal(pos.signedText, '+9007199254740993');
    assert.equal(pos.isNegative, false);
    const zero = computeSignedNetGold('50', '50');
    assert.equal(zero.signedText, '0');
    assert.equal(zero.isZero, true);
    const neg = computeSignedNetGold('20', '75');
    assert.equal(neg.signedText, '-55');
    assert.equal(neg.isNegative, true);

    assert.ok(formatBaitOverflowSummary({}).includes('无'));
    assert.ok(formatBaitOverflowSummary({ 'bait.worm': { granted: '3', overflow: '2' } }).includes('溢出2'));

    // 2. Real-only highlights never fabricate fake highlights
    const repEmpty = makeReport(1);
    const hlEmpty = buildRealHighlightsSummary(repEmpty.acc);
    assert.equal(hlEmpty.hasHighlights, false);
    assert.ok(hlEmpty.text.includes('无新增'));

    const repWithHl = makeReport(2, {
      discoveryIds: ['species.carp'],
      highlightArchiveIds: ['fish.1'],
      achievementIds: ['ach.1'],
    });
    const hlFull = buildRealHighlightsSummary(repWithHl.acc);
    assert.equal(hlFull.hasHighlights, true);
    assert.equal(hlFull.count, 3);
    assert.ok(hlFull.text.includes('新发现 1 项') && hlFull.text.includes('亮点鱼获 1 条') && hlFull.text.includes('新成就 1 项'));

    // 3. Negative net gold report display does NOT double-count autoSale or fishValueGold + read-only acknowledge dispatches 0 commands
    let cmdCount = 0;
    let ackEvents = 0;
    const stubReports = [
      makeReport(10, {
        goldIn: '40',
        goldOut: '95',
        newFishAutoSaleGold: '40',
        fishValueGold: '300',
        baitOverflow: { 'bait.worm': { granted: '2', overflow: '4' } },
      }),
    ];
    const stubState = {
      bindingMode: 'EXPLICIT_DEV_MOCK',
      bound: true,
      destroyed: false,
      initialized: true,
      runState: 'RUNNING',
      revision: '1',
      nextSeq: '1',
      persistence: { status: 'READY', identity: { generation: '1', epoch: 'ep1' }, revision: '1' },
      recommendedRoute: 'reports',
      canDispatchBusinessCommands: true,
      canStartNewGame: false,
      canConfirmCorruptMarker: false,
      canRecoverStandard: false,
      canRequestDelete: true,
      corruptMarkerPreview: null,
      activeReconfirmationPrompt: null,
      activeDeleteChallenge: null,
      player: { gold: '500' },
      reports: stubReports,
      lastError: null,
      lastRecovery: null,
      lastNewGame: null,
    } as unknown as ShellViewState;

    const root = new Node('B4RepRoot');
    const assets = createMockUiAssets();
    const dialog = new ConfirmDialog(root, 720, 1280, assets);
    const panel = new SaveAndReportsPanel(
      {
        assets,
        controller: {
          getState: () => stubState,
          queryReports: (): Result<Page<OfflineReport>> => ({
            ok: true,
            data: { items: stubReports, revision: '1', total: 1 },
          }),
          dispatchCommand: async () => {
            cmdCount += 1;
            throw new Error('Must not dispatch business commands');
          },
        } as unknown as FormalAppController,
        router: { navigate: () => true } as never,
        dialog,
        artLoader: null,
      },
      {
        onAcknowledgeReport: () => {
          ackEvents += 1;
        },
      }
    );
    root.addChild(panel.node);
    panel.render(stubState);

    const yield2 = readLabel(panel.node, 'RepYieldLbl_2');
    assert.ok(yield2.includes('净入账：-55 金'), yield2);
    assert.ok(yield2.includes('+40/-95'), yield2);
    assert.ok(yield2.includes('当前实时余额：500 金'), yield2);

    const yield3 = readLabel(panel.node, 'RepYieldLbl_3');
    assert.ok(yield3.includes('300 金'), yield3);
    assert.ok(yield3.includes('40 金'), yield3);

    const body = readLabel(panel.node, 'OfflineReportsCard_Body');
    assert.ok(body.includes('无新增'), body);
    assert.ok(body.includes('溢出4'), body);

    clickBtn(panel.node, 'BtnRepAcknowledge');
    assert.equal(ackEvents, 1);
    assert.equal(cmdCount, 0);
    assert.ok(readLabel(panel.node, 'BtnRepAcknowledge_Label').includes('已收下简报'));

    // 4. WelcomeReportPromptTracker: strictly once per save identity per report ID
    const tracker = new WelcomeReportPromptTracker();
    // Initial mount seeds existing report without hijacking
    assert.equal(
      tracker.evaluate({ identityKey: '1:ep1', topReportId: 'rep.1', allowInitialPrompt: false, isAfterShowReturn: false }),
      false
    );
    // Same report after ON_SHOW does NOT prompt (not newly arrived)
    tracker.markPrompted('1:ep1', 'rep.1');
    assert.equal(
      tracker.evaluate({ identityKey: '1:ep1', topReportId: 'rep.1', allowInitialPrompt: false, isAfterShowReturn: true }),
      false
    );
    // New report rep.2 arrives -> prompts ONCE
    assert.equal(
      tracker.evaluate({ identityKey: '1:ep1', topReportId: 'rep.2', allowInitialPrompt: false, isAfterShowReturn: true }),
      true
    );
    tracker.markPrompted('1:ep1', 'rep.2');
    assert.equal(
      tracker.evaluate({ identityKey: '1:ep1', topReportId: 'rep.2', allowInitialPrompt: false, isAfterShowReturn: true }),
      false
    );
    // New generation with same report ID is isolated cleanly
    assert.equal(
      tracker.evaluate({ identityKey: '2:ep2', topReportId: 'rep.2', allowInitialPrompt: true, isAfterShowReturn: false }),
      true
    );

    panel.dispose();
    dialog.dispose();
  });

  it('B4-T02 (B4-03): real BE-009 engine with 4 reports — >=10s stopped reading & active fishing ticks stay locked with zero commands', async () => {
    const bundle = createRealPersistentBundle('dev.b4.real4.reading');
    await bundle.controller.initialize();
    const real4 = await generateRealReports(bundle, 4);
    const fourthId = real4[3].id;

    let cmdCount = 0;
    const origDispatch = bundle.controller.dispatchCommand.bind(bundle.controller);
    bundle.controller.dispatchCommand = (async (cmd: Parameters<typeof origDispatch>[0]) => {
      cmdCount += 1;
      return origDispatch(cmd);
    }) as typeof bundle.controller.dispatchCommand;

    const root = new Node('B4Real4Root');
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
    assert.equal(panel.isReadingOlderReport(), false);

    // First click on "更早一页" lands directly on the 4th real report
    clickBtn(panel.node, 'BtnRepNext');
    assert.equal(panel.getSummarySnapshot().selectedReportId, fourthId);
    assert.equal(panel.isReadingOlderReport(), true);

    const rev0 = BigInt(bundle.controller.getState().revision);
    // Stopped fishing >= 12s clock advance with periodic ticks
    for (let i = 0; i < 6; i += 1) {
      bundle.clock.advance(2000);
      await bundle.controller.tick();
      panel.render(bundle.controller.getState());
      assert.equal(panel.getSummarySnapshot().selectedReportId, fourthId);
      assert.equal(panel.getSummarySnapshot().reportStaleResetCount, 0);
    }
    assert.equal(cmdCount, 0, 'Reading stopped-fishing reports must dispatch 0 commands');

    // Start fishing so revision actively advances while reading 4th report
    await origDispatch({ type: 'START_FISHING' });
    for (let i = 0; i < 6; i += 1) {
      bundle.clock.advance(2000);
      await bundle.controller.tick();
      panel.render(bundle.controller.getState());
      assert.equal(panel.getSummarySnapshot().selectedReportId, fourthId);
      assert.equal(panel.getSummarySnapshot().reportStaleResetCount, 0);
    }
    const revEnd = BigInt(bundle.controller.getState().revision);
    assert.ok(revEnd > rev0, `Expected real revision growth (${rev0} -> ${revEnd})`);

    // Detail modal shows exact signed net gold and stays bound to 4th real report
    clickBtn(panel.node, 'BtnRepInspectDetail');
    assert.equal(dialog.isVisible(), true);
    assert.ok(dialog.getSnapshot().title.includes(fourthId));
    assert.ok(dialog.getSnapshot().body.includes('实际净入账'));
    dialog.triggerConfirmForTest();
    assert.equal(panel.getSummarySnapshot().selectedReportId, fourthId);

    panel.dispose();
    dialog.dispose();
    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('B4-T03 (B4-04): collapsible diagnostics default collapsed, always-visible risk warnings, mandatory safety preemption & corrupt drift', async () => {
    const { config } = buildValidatedDevConfigPack();
    const validLoad = createPrebuiltDevValidLoad(config);
    const p1 = createDevCorruptMarkerPreview({
      domain: 'dev.b4.corrupt',
      epoch: validLoad.epoch,
      validRevision: validLoad.revision,
      token: 'tok-b4-1',
    });
    const p2 = createDevCorruptMarkerPreview({
      domain: 'dev.b4.corrupt',
      epoch: validLoad.epoch,
      validRevision: validLoad.revision,
      token: 'tok-b4-2',
    });
    const bundle = createIsolatedDevGameApplication({
      explicitDevAssembly: true,
      storageDomain: 'dev.b4.corrupt',
      initialLoad: {
        kind: 'FROZEN',
        reason: 'TX_STATE_CORRUPT',
        confirmedFloor: validLoad.revision,
        backup: { epoch: validLoad.epoch, revision: validLoad.revision },
        corruptMarkerPreview: p1,
      },
    });
    bundle.save.installCorruptMarkerPreview(p1, validLoad.state as never);
    await bundle.controller.initialize();

    const root = new Node('B4SafetyRoot');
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
    // Diagnostics collapsed by default while risk warning stays visible
    assert.equal(panel.getSummarySnapshot().isDiagnosticsExpanded, false);
    assert.ok(readLabel(panel.node, 'PersistSafetyNote').includes('高风险保护'));
    assert.ok(!readLabel(panel.node, 'PersistenceCard_Body').includes('[诊断]'));

    // Toggle diagnostics expanded -> reveals hashes & floor
    clickBtn(panel.node, 'BtnSaveToggleDiag');
    assert.equal(panel.getSummarySnapshot().isDiagnosticsExpanded, true);
    assert.ok(readLabel(panel.node, 'PersistenceCard_Body').includes('[诊断]'));

    // Corrupt confirmation opens with isSafety=true and danger=true
    clickBtn(panel.node, 'BtnSaveConfirmCorrupt');
    assert.equal(dialog.isVisible(), true);
    assert.equal(dialog.isSafetyDialog(), true);
    assert.equal(dialog.getSnapshot().danger, true);

    // Preview drift auto-hides stale dialog
    panel.render({ ...bundle.controller.getState(), corruptMarkerPreview: p2 });
    assert.equal(dialog.isVisible(), false);

    // Re-open and confirm valid preview -> READY
    panel.render(bundle.controller.getState());
    clickBtn(panel.node, 'BtnSaveConfirmCorrupt');
    assert.equal(dialog.triggerConfirmForTest(), true);
    await waitForIdle(bundle.controller);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().persistence.status, 'READY');

    // Mandatory safety route preemption on MainGameShellView closes non-safety modal
    const shellBundle = createRealPersistentBundle('dev.b4.shell.preempt');
    await shellBundle.controller.initialize();
    const shell = new MainGameShellView(assets, shellBundle.controller, shellBundle.router, {
      enableAutoTicker: false,
      initialViewport: { visibleWidth: 430, visibleHeight: 900 },
    });
    shell.dialog.showInfo('普通提示', '应该被安全页抢占关闭');
    assert.equal(shell.dialog.isVisible(), true);
    assert.equal(shell.dialog.isSafetyDialog(), false);

    shellBundle.setNextWriteFault(true);
    await shellBundle.controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(shellBundle.controller.getState().recommendedRoute, 'recovery');
    assert.equal(shell.dialog.isVisible(), false, 'Mandatory safety route MUST close non-safety modal');

    shell.dispose();
    shellBundle.controller.destroy();
    shellBundle.router.destroy();

    panel.dispose();
    dialog.dispose();
    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('B4-T04 (B4-05): isolated delete token flow, double-click <= 1, cancel clears challenge, DELETED never auto-creates, explicit new generation', async () => {
    const bundle = createRealPersistentBundle('dev.b4.delete.isolation');
    await bundle.controller.initialize();
    await generateRealReports(bundle, 2);
    const initPer = bundle.controller.getState().persistence;
    const oldGen = initPer.status === 'READY' ? initPer.identity.generation : '';

    const root = new Node('B4DelRoot');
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
    assert.equal(panel.getSummarySnapshot().reportCount, 2);

    // Double-click delete request -> only 1 challenge created
    let reqCount = 0;
    const origReq = bundle.controller.requestDelete.bind(bundle.controller);
    bundle.controller.requestDelete = (async () => {
      reqCount += 1;
      return origReq();
    }) as typeof bundle.controller.requestDelete;

    clickBtn(panel.node, 'BtnSaveRequestDelete');
    clickBtn(panel.node, 'BtnSaveRequestDelete');
    await waitForIdle(bundle.controller);
    assert.equal(reqCount, 1, 'Double-clicking BtnSaveRequestDelete must invoke requestDelete at most once');
    assert.equal(dialog.isVisible(), true);
    assert.equal(dialog.isSafetyDialog(), true);
    assert.ok(dialog.getSnapshot().body.includes('不可逆'));
    assert.ok(dialog.getSnapshot().body.includes('有效期截止时间戳'));

    // Cancel clears challenge and preserves reports
    assert.equal(dialog.triggerCancelForTest(), true);
    await waitForIdle(bundle.controller);
    assert.equal(bundle.controller.getState().activeDeleteChallenge, null);
    panel.render(bundle.controller.getState());
    assert.equal(panel.getSummarySnapshot().reportCount, 2);

    // Confirm delete -> enters DELETED without auto-creating
    clickBtn(panel.node, 'BtnSaveRequestDelete');
    await waitForIdle(bundle.controller);
    assert.equal(dialog.isVisible(), true);
    assert.equal(dialog.triggerConfirmForTest(), true);
    // Immediate second confirm MUST be ignored
    assert.equal(dialog.triggerConfirmForTest(), false);
    await waitForIdle(bundle.controller);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().runState, 'DELETED');
    assert.equal(bundle.controller.getState().persistence.status, 'DELETED');
    assert.equal(panel.getSummarySnapshot().reportCount, 0);

    // Explicit startNewGame creates brand-new generation with zero leaked old reports
    clickBtn(panel.node, 'BtnSaveStartNewGame');
    clickBtn(panel.node, 'BtnSaveStartNewGame');
    await waitForIdle(bundle.controller);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().runState, 'RUNNING');
    assert.equal(bundle.controller.getState().persistence.status, 'READY');
    const afterPer = bundle.controller.getState().persistence;
    const newGen = afterPer.status === 'READY' ? afterPer.identity.generation : '';
    assert.notEqual(newGen, oldGen);
    assert.equal(panel.getSummarySnapshot().reportCount, 0);

    panel.dispose();
    dialog.dispose();
    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('B4-T05 (B4-06): PoliciesPanel draft/order/re-entrancy/reject & AdsPanel BE-010 paused honesty', async () => {
    const { config } = buildValidatedDevConfigPack();
    const prebuilt = createPrebuiltDevValidLoad(config, (st: { fishing: { policies: Policies } }) => {
      st.fishing.policies = {
        retain: [
          { id: 'rule.retain.custom.a', enabled: true, predicate: { type: 'SPECIES', ids: ['species.carp'] } },
          { id: 'rule.retain.custom.b', enabled: true, predicate: { type: 'RARITY', values: ['RARE'] } },
        ],
        sell: [{ id: 'rule.sell.custom.x', enabled: false, predicate: { type: 'GRADE', values: ['TINY'] } }],
        overflow: 'STOP',
        replenish: { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'STOP' },
      };
    });
    const bundle = createIsolatedDevGameApplication({
      explicitDevAssembly: true,
      initialLoad: prebuilt,
      enableFakeAdCoordinator: false,
    });
    await bundle.controller.initialize();

    const root = new Node('B4PolAdsRoot');
    const assets = createMockUiAssets();
    const dialog = new ConfirmDialog(root, 720, 1280, assets);
    const polPanel = new PoliciesPanel({
      assets,
      controller: bundle.controller,
      router: bundle.router,
      dialog,
      artLoader: null,
    });
    root.addChild(polPanel.node);
    polPanel.render(bundle.controller.getState());

    let submitCalls = 0;
    const origDispatch = bundle.controller.dispatchCommand.bind(bundle.controller);
    bundle.controller.dispatchCommand = (async (cmd: Parameters<typeof origDispatch>[0]) => {
      if (cmd.type === 'SET_POLICIES') submitCalls += 1;
      return origDispatch(cmd);
    }) as typeof bundle.controller.dispatchCommand;

    clickBtn(polPanel.node, 'BtnPolOverflow');
    clickBtn(polPanel.node, 'BtnPolRetain');
    assert.equal(polPanel.getSummarySnapshot().hasUnsavedChanges, true);

    // Double-click submit dispatches AT MOST ONE SET_POLICIES
    clickBtn(polPanel.node, 'BtnPolSubmit');
    clickBtn(polPanel.node, 'BtnPolSubmit');
    await waitForIdle(bundle.controller);
    assert.equal(submitCalls, 1, 'Double-clicking BtnPolSubmit must dispatch at most once');
    assert.equal(
      bundle.controller.getState().lastCommand?.ok,
      true,
      `SET_POLICIES failed: ${JSON.stringify(bundle.controller.getState().lastCommand)}`
    );

    const livePol = bundle.controller.getState().policies as Policies;
    assert.deepEqual(
      livePol.retain.map((r) => r.id),
      ['rule.retain.custom.a', 'rule.retain.custom.b', 'rule.retain.newRecord'],
      'Custom retain rules and exact relative order MUST be preserved'
    );
    assert.deepEqual(livePol.sell.map((r) => r.id), ['rule.sell.custom.x']);
    assert.equal(polPanel.getSummarySnapshot().hasUnsavedChanges, false);

    // Rejection never fakes success & keeps draft intact
    bundle.controller.dispatchCommand = (async () => ({
      ok: false,
      error: { code: 'INVALID_ARGUMENT', retryable: false },
    })) as typeof bundle.controller.dispatchCommand;
    clickBtn(polPanel.node, 'BtnPolOverflow');
    assert.equal(polPanel.getSummarySnapshot().hasUnsavedChanges, true);
    clickBtn(polPanel.node, 'BtnPolSubmit');
    await waitForIdle(bundle.controller);
    assert.equal(polPanel.getSummarySnapshot().hasUnsavedChanges, true, 'Failed save must NOT clear unsaved draft');

    // AdsPanel BE-010 paused honesty & read-only tips
    const adsPanel = new AdsPanel({
      assets,
      controller: bundle.controller,
      router: bundle.router,
      dialog,
      artLoader: null,
    });
    root.addChild(adsPanel.node);
    adsPanel.render(bundle.controller.getState());
    for (const btnName of ['BtnAdSpeed', 'BtnAdExt', 'BtnAdReset', 'BtnAdGold', 'BtnAdBait']) {
      assert.equal(getBtnInteractable(adsPanel.node, btnName), false);
    }
    clickBtn(adsPanel.node, 'BtnGuideTips');
    assert.equal(dialog.isVisible(), true);
    assert.ok(dialog.getSnapshot().title.includes('垂钓小贴士'));
    assert.equal(dialog.triggerConfirmForTest(), true);

    adsPanel.dispose();
    polPanel.dispose();
    dialog.dispose();
    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('B4-T06 (B4-07): shared ConfirmDialog anti-double-click, replacement invalidation, destroy safety & ALL consumer flows', async () => {
    const root = new Node('B4DlgStressRoot');
    const assets = createMockUiAssets();
    const dialog = new ConfirmDialog(root, 720, 1280, assets);

    // 1. Rapid double-click on real BtnDialogConfirm executes callback AT MOST ONCE
    let confirmHits = 0;
    let cancelHits = 0;
    dialog.showConfirm({
      title: '压力确认',
      body: '双击仅触发一次',
      danger: true,
      onConfirm: () => {
        confirmHits += 1;
      },
      onCancel: () => {
        cancelHits += 1;
      },
    });
    clickBtn(dialog.overlay, 'BtnDialogConfirm');
    clickBtn(dialog.overlay, 'BtnDialogConfirm');
    assert.equal(confirmHits, 1);
    assert.equal(cancelHits, 0);
    assert.equal(dialog.isVisible(), false);

    // 2. Replacement modal inside callback keeps new modal live & invalidates old callbacks
    let oldFired = 0;
    let secondFired = 0;
    dialog.showConfirm({
      title: '弹窗 A',
      body: '确认后替换为弹窗 B',
      onConfirm: () => {
        dialog.showConfirm({
          title: '弹窗 B',
          body: '替换后应保持显示',
          onConfirm: () => {
            secondFired += 1;
          },
        });
      },
      onCancel: () => {
        oldFired += 1;
      },
    });
    clickBtn(dialog.overlay, 'BtnDialogConfirm');
    assert.equal(dialog.isVisible(), true);
    assert.equal(dialog.getSnapshot().title, '弹窗 B');
    clickBtn(dialog.overlay, 'BtnDialogCancel');
    assert.equal(oldFired, 0, 'Replaced modal A cancel must NEVER fire');
    clickBtn(dialog.overlay, 'BtnDialogConfirm');
    assert.equal(secondFired, 0);

    // 3. Direct overwrite invalidates modal A callbacks completely
    let overwrittenA = 0;
    let activeB = 0;
    dialog.showConfirm({
      title: '旧弹窗',
      body: '将被直接覆盖',
      onConfirm: () => {
        overwrittenA += 1;
      },
    });
    dialog.showConfirm({
      title: '新弹窗',
      body: '覆盖后仅新回调有效',
      onConfirm: () => {
        activeB += 1;
      },
    });
    clickBtn(dialog.overlay, 'BtnDialogConfirm');
    assert.equal(overwrittenA, 0);
    assert.equal(activeB, 1);

    // 4. Smoke-verify real consumers open ConfirmDialog cleanly without regressing
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    await catchIntoWarehouse(bundle, 2);
    const ctx = {
      assets,
      controller: bundle.controller,
      router: bundle.router,
      dialog,
      artLoader: null,
    };
    const wh = new WarehousePanel(ctx);
    const st = new StatsPanel(ctx);
    const aq = new AquariumPanel(ctx);
    const col = new CollectionPanel(ctx);
    const goldBefore = bundle.controller.getState().player!.gold;

    // Warehouse fish archive inspect, protected single sell confirm cancel, & batch sell confirm cancel -> 0 gold change
    wh.render(bundle.controller.getState());
    clickBtn(wh.node, 'BtnWhInspect');
    assert.equal(dialog.isVisible(), true);
    dialog.triggerConfirmForTest();
    // Lock selected fish so BtnWhSell opens protected confirmation modal
    clickBtn(wh.node, 'BtnWhLock');
    await waitForIdle(bundle.controller);
    wh.render(bundle.controller.getState());
    clickBtn(wh.node, 'BtnWhSell');
    assert.equal(dialog.isVisible(), true);
    assert.equal(dialog.getSnapshot().danger, true);
    dialog.triggerCancelForTest();
    assert.equal(bundle.controller.getState().player!.gold, goldBefore);
    // Unlock so state stays clean
    clickBtn(wh.node, 'BtnWhLock');
    await waitForIdle(bundle.controller);
    wh.render(bundle.controller.getState());
    // Batch select & sell cancel -> 0 gold change
    clickBtn(wh.node, 'BtnWhBatchSelectCommon');
    await waitForIdle(bundle.controller);
    wh.render(bundle.controller.getState());
    if (getBtnInteractable(wh.node, 'BtnWhBatchSell')) {
      clickBtn(wh.node, 'BtnWhBatchSell');
      assert.equal(dialog.isVisible(), true);
      dialog.triggerCancelForTest();
      assert.equal(bundle.controller.getState().player!.gold, goldBefore);
    }

    // Stats panel free reset & paid reset cancel
    st.render(bundle.controller.getState());
    clickBtn(st.node, 'BtnAlloc_strength');
    await waitForIdle(bundle.controller);
    st.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().player!.allocated.strength, '1');
    if (getBtnInteractable(st.node, 'BtnResetFree')) {
      clickBtn(st.node, 'BtnResetFree');
      await waitForIdle(bundle.controller);
      st.render(bundle.controller.getState());
      clickBtn(st.node, 'BtnAlloc_agility');
      await waitForIdle(bundle.controller);
      st.render(bundle.controller.getState());
    }
    if (getBtnInteractable(st.node, 'BtnResetGold')) {
      clickBtn(st.node, 'BtnResetGold');
      assert.equal(dialog.isVisible(), true);
      dialog.triggerCancelForTest();
      assert.equal(bundle.controller.getState().player!.gold, goldBefore);
    }

    // Collection panel encyclopedia/records detail + Aquarium panel render cleanly
    col.render(bundle.controller.getState());
    aq.render(bundle.controller.getState());

    wh.dispose();
    st.dispose();
    aq.dispose();
    col.dispose();
    dialog.dispose();
    // Disposed dialog ignores future calls
    dialog.showInfo('已销毁', '不应显示');
    assert.equal(dialog.isVisible(), false);
    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('B4-T07 (B4-01 / B4-09): B4 art resource manifest, global UUID uniqueness, byte budget & zero forbidden tokens', () => {
    const repoRoot = process.cwd();
    const assetsRoot = path.join(repoRoot, 'apps/game-client/assets');
    const b4ArtRoot = path.join(assetsRoot, 'resources/ui/b4');

    const expectedFiles = [
      'bg/b4_report_crest.png',
      'kit/b4_postcard_frame.png',
      'kit/b4_pill_well.png',
      'kit/b4_pill_highlight.png',
      'kit/b4_card_cream.png',
      'kit/b4_card_danger.png',
      'kit/b4_dialog_frame.png',
      'icons/b4_icon_fish.png',
      'icons/b4_icon_star.png',
      'icons/b4_icon_coin.png',
      'icons/b4_icon_basket.png',
      'icons/b4_icon_clock.png',
      'icons/b4_icon_sparkle.png',
      'icons/b4_icon_shield_ok.png',
      'icons/b4_icon_shield_warn.png',
      'icons/b4_icon_danger.png',
      'icons/b4_icon_ad_locked.png',
      'icons/b4_icon_tips.png',
      'icons/b4_icon_postcard.png',
    ];
    let totalBytes = 0;
    for (const rel of expectedFiles) {
      const full = path.join(b4ArtRoot, rel);
      assert.equal(fs.existsSync(full), true, `Missing B4 asset ${rel}`);
      assert.equal(fs.existsSync(`${full}.meta`), true, `Missing B4 asset meta ${rel}.meta`);
      totalBytes += fs.statSync(full).size;
    }
    assert.ok(totalBytes < 350 * 1024, `B4 art budget unexpectedly large: ${totalBytes} B`);

    // Global UUID uniqueness across all assets/**/*.meta
    const seen = new Map<string, string>();
    const duplicates: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) walk(full);
        else if (e.name.endsWith('.meta')) {
          const obj = JSON.parse(fs.readFileSync(full, 'utf8')) as { uuid?: string };
          if (obj.uuid) {
            const rel = path.relative(assetsRoot, full);
            if (seen.has(obj.uuid)) duplicates.push(`${obj.uuid}: ${seen.get(obj.uuid)} vs ${rel}`);
            else seen.set(obj.uuid, rel);
          }
        }
      }
    };
    walk(assetsRoot);
    assert.deepEqual(duplicates, [], `Duplicate .meta UUIDs found: ${duplicates.join('; ')}`);

    // Zero forbidden dev/hidden tokens in all B4 touched scripts
    const b4Scripts = [
      'apps/game-client/assets/scripts/ui/ConfirmDialog.ts',
      'apps/game-client/assets/scripts/ui/panels/SaveAndReportsPanel.ts',
      'apps/game-client/assets/scripts/ui/panels/PoliciesPanel.ts',
      'apps/game-client/assets/scripts/ui/panels/AdsPanel.ts',
      'apps/game-client/assets/scripts/ui/panels/b4/B4LayoutSpec.ts',
      'apps/game-client/assets/scripts/ui/panels/b4/B4ReportFormatters.ts',
      'apps/game-client/assets/scripts/ui/panels/b4/B4Components.ts',
    ];
    const forbidden = [
      'testing/',
      'DevConfigFixture',
      'MockApplicationApi',
      'DevMemorySaveRepository',
      'DevFakeAdCoordinator',
      'region.secret',
      'species.hidden',
      'achievement.hidden',
      'rod.special',
      'PlannedFish',
      'FightPlan',
    ];
    for (const rel of b4Scripts) {
      const raw = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
      const code = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      for (const tok of forbidden) {
        assert.equal(code.includes(tok), false, `${rel} contains forbidden token "${tok}"`);
      }
    }
  });
});
