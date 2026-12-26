/**
 * FE-UI-002 B4-R1 Remediation Dedicated Suite (B4-R1-T01 .. B4-R1-T04).
 *
 * - B4-R1-T01 (B4-DEFECT-01 + B4-02): Tracker & real MainGameShellView welcome prompt
 *   guarantees — existing unacked report A never false-prompts across ON_SHOW,
 *   unreadable->ready recovery, rollback, save switch, or cross-generation same-ID;
 *   genuinely new report B prompts ONCE; repeat ack & errata behavior verified.
 * - B4-R1-T02 (B4-VIS-01): Full-screen UI-001 06 WelcomePostcardOverlay exact BigInt
 *   accounting, zero fabricated 8h quota, real-only highlights, read-only CTA guards,
 *   safety preemption, manual reopen via BtnRepOpenPostcard, short ID formatting,
 *   22 B4/B4-R1 art PNGs, global UUID uniqueness, lean budget & zero forbidden tokens.
 * - B4-R1-T03 (B4-GAP-02): Exhaustive isolated disposable-save delete negative paths
 *   (cancel replay, expiration, strict wall-clock rollback < issuedAt -> CONFIRM_REQUIRED,
 *   replaced, cross-gen, post-delete replay, double-confirm <=1, legal control -> DELETED
 *   never auto-creates -> explicit new generation).
 * - B4-R1-T04 (B4-GAP-03): Exhaustive shared ConfirmDialog consumer matrix with ZERO
 *   conditional skips and exact command/param/target/BigInt asset assertions (Warehouse
 *   inspect/protected-sell/batch-sell, Stats free/gold reset, Aquarium buy & upgrade via
 *   BtnNextTankCat -> BtnUpgradeTank, Collection enc/records history, Ads tips,
 *   SaveAndReports delete cancel, scrim blocking & dispose).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { BlockInputEvents, Button, Label, Node, SpriteFrame } from 'cc';
import type {
  Command,
  FilePort,
  Id,
  OfflineReport,
  Policies,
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
import { SaveAndReportsPanel } from '../../../apps/game-client/assets/scripts/ui/panels/SaveAndReportsPanel';
import { StatsPanel } from '../../../apps/game-client/assets/scripts/ui/panels/StatsPanel';
import { WarehousePanel } from '../../../apps/game-client/assets/scripts/ui/panels/WarehousePanel';
import {
  formatShortReportId,
  WelcomeReportPromptTracker,
} from '../../../apps/game-client/assets/scripts/ui/panels/b4/B4ReportFormatters';
import { WelcomePostcardOverlay } from '../../../apps/game-client/assets/scripts/ui/panels/b4/WelcomePostcardOverlay';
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
  assert.equal(btn.interactable, true, `Button ${name} is unexpectedly disabled`);
  n.emit(Button.EventType.CLICK, btn);
}

function createMockUiAssets(): UiAssets {
  return { whiteFrame: new SpriteFrame('mock_white'), artLoader: null } as unknown as UiAssets;
}

function createLock(): SaveDomainLock {
  const queues = new Map<string, Promise<unknown>>();
  return {
    async run(domain, task) {
      const prev = queues.get(domain) ?? Promise.resolve();
      let release!: () => void;
      const cur = new Promise<void>((r) => {
        release = r;
      });
      queues.set(domain, prev.then(() => cur));
      await prev;
      try {
        return await task();
      } finally {
        release();
      }
    },
  };
}

function createPersistentBundle(domain: string, sharedMem?: MemoryFilePort, sharedClock?: DevControllableClock) {
  const { config, versions } = buildValidatedDevConfigPack();
  const mem = sharedMem ?? new MemoryFilePort(10 * 1024 * 1024, domain);
  let failNextWrite = false;
  const files: FilePort = {
    read: (p) => mem.read(p),
    list: (p) => mem.list(p),
    remove: (p) => mem.remove(p),
    write: async (p, text) => {
      if (failNextWrite) {
        failNextWrite = false;
        throw new Error('INJECTED_B4R1_WRITE_FAULT');
      }
      return mem.write(p, text);
    },
  };
  const clock = sharedClock ?? new DevControllableClock(config.world.anchorRealMs, { realtime: false });
  const app = createPersistentGameApplication({
    versions,
    engine: createProductionFishingEngine(),
    storage: { files, lock: createLock() },
    clock,
    identity: new DevIdentityProvider(707),
    storageDomain: domain,
    usage: 'RELEASE',
  });
  const controller = new FormalAppController(app, {
    bindingMode: 'EXPLICIT_DEV_REAL_ENGINE',
    storageDomain: domain,
  });
  const router = new ShellRouter();
  return {
    mem,
    clock,
    controller,
    router,
    setNextWriteFault: (v: boolean) => {
      failNextWrite = v;
    },
  };
}

async function waitForIdle(controller: FormalAppController): Promise<void> {
  for (let i = 0; i < 80; i += 1) {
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

async function fishUntil(
  bundle: { controller: FormalAppController; clock: DevControllableClock },
  predicate: () => boolean,
  maxSteps = 120
): Promise<void> {
  if (!bundle.controller.getState().fishing?.enabled) {
    assert.equal((await bundle.controller.dispatchCommand({ type: 'START_FISHING' })).ok, true);
  }
  for (let i = 0; i < maxSteps; i += 1) {
    if (predicate()) break;
    bundle.clock.advance(2000);
    await bundle.controller.tick();
  }
  if (bundle.controller.getState().fishing?.enabled) {
    await bundle.controller.dispatchCommand({ type: 'STOP_FISHING' });
  }
  await waitForIdle(bundle.controller);
  assert.equal(predicate(), true, 'Failed to reach natural fishing precondition');
}

async function produceOneRealReport(bundle: { controller: FormalAppController; clock: DevControllableClock }): Promise<Id> {
  const curPol = bundle.controller.getState().policies as Policies;
  if (curPol.overflow !== 'SELL_NEW') {
    assert.equal((await bundle.controller.dispatchCommand({ type: 'SET_POLICIES', policies: { ...curPol, overflow: 'SELL_NEW' } })).ok, true);
  }
  if (!bundle.controller.getState().fishing?.enabled) {
    assert.equal((await bundle.controller.dispatchCommand({ type: 'START_FISHING' })).ok, true);
  }
  bundle.clock.advance(2000);
  await bundle.controller.tick();
  assert.equal((await bundle.controller.handlePlatformHide()).ok, true);
  bundle.clock.advance(10_000);
  assert.equal((await bundle.controller.handlePlatformShow()).ok, true);
  await bundle.controller.dispatchCommand({ type: 'STOP_FISHING' });
  await waitForIdle(bundle.controller);
  const top = bundle.controller.getState().reports[0]?.id;
  assert.ok(top, 'Expected newly produced real report');
  return top;
}

function makeReport(id: Id, overrides?: Partial<OfflineReport['acc']>): OfflineReport {
  return {
    id,
    sessionId: `sess.${id}`,
    startedAt: 1_700_000_000_000,
    endedAt: 1_700_003_600_000,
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
    adClaimed: false,
    configVersion: 'cfg.b4r1',
  };
}

describe('FE-UI-002 B4-R1 — Remediation Suite (DEFECT-01, VIS-01, GAP-02, GAP-03)', () => {
  it('B4-R1-T01 (B4-DEFECT-01 + B4-02): tracker + real MainGameShellView never false-prompt existing reports & prompt strictly once per new report', async () => {
    // Part A: Tracker unit invariants (zero pre-marking!)
    const tr = new WelcomeReportPromptTracker();
    // 1. First observation seeds existing report A WITHOUT markPrompted
    assert.equal(tr.evaluate({ identityKey: '1:ep1', topReportId: 'rep.A', reportIds: ['rep.A'], allowInitialPrompt: false, isAfterShowReturn: false }), false);
    // 2. Repeat ON_SHOW with same unacked report A -> MUST remain false!
    assert.equal(tr.evaluate({ identityKey: '1:ep1', topReportId: 'rep.A', reportIds: ['rep.A'], allowInitialPrompt: false, isAfterShowReturn: true }), false);
    // 3. Temporary unreadable (BACKGROUND / INITIALIZING / FROZEN) -> back to READY with same report A -> MUST remain false!
    assert.equal(tr.evaluate({ identityKey: null, topReportId: null, allowInitialPrompt: false, isAfterShowReturn: false }), false);
    assert.equal(tr.evaluate({ identityKey: '1:ep1', topReportId: 'rep.A', reportIds: ['rep.A'], allowInitialPrompt: false, isAfterShowReturn: true }), false);
    // 4. New report B arrives -> prompts ONCE
    assert.equal(tr.evaluate({ identityKey: '1:ep1', topReportId: 'rep.B', reportIds: ['rep.B', 'rep.A'], allowInitialPrompt: false, isAfterShowReturn: true }), true);
    tr.markPrompted('1:ep1', 'rep.B');
    // 5. Repeat ON_SHOW & list rollback to already-known rep.A -> MUST remain false!
    assert.equal(tr.evaluate({ identityKey: '1:ep1', topReportId: 'rep.B', reportIds: ['rep.B', 'rep.A'], allowInitialPrompt: false, isAfterShowReturn: true }), false);
    assert.equal(tr.evaluate({ identityKey: '1:ep1', topReportId: 'rep.A', reportIds: ['rep.A'], allowInitialPrompt: false, isAfterShowReturn: true }), false);
    // 6. Cross-generation same-ID isolation: new generation seeds silently on mount (allowInitialPrompt=false)
    assert.equal(tr.evaluate({ identityKey: '2:ep2', topReportId: 'rep.A', reportIds: ['rep.A'], allowInitialPrompt: false, isAfterShowReturn: false }), false);
    assert.equal(tr.evaluate({ identityKey: '2:ep2', topReportId: 'rep.A', reportIds: ['rep.A'], allowInitialPrompt: false, isAfterShowReturn: true }), false);
    // And truly new report B in generation 2 still prompts once!
    assert.equal(tr.evaluate({ identityKey: '2:ep2', topReportId: 'rep.B', reportIds: ['rep.B', 'rep.A'], allowInitialPrompt: false, isAfterShowReturn: true }), true);

    // Part B: Real MainGameShellView wiring across reload + HIDE/SHOW + real new report B & C + reading older report
    const domain = 'dev.b4r1.defect01.wiring';
    const b1 = createPersistentBundle(domain);
    await b1.controller.initialize();
    const repA = await produceOneRealReport(b1);
    const savedMem = b1.mem;
    const savedClock = b1.clock;
    b1.controller.destroy();
    b1.router.destroy();

    const b2 = createPersistentBundle(domain, savedMem, savedClock);
    await b2.controller.initialize();
    assert.equal(b2.controller.getState().reports[0]?.id, repA);

    let cmdsAfterMount = 0;
    const origDispatch = b2.controller.dispatchCommand.bind(b2.controller);
    b2.controller.dispatchCommand = (async (cmd: Parameters<typeof origDispatch>[0]) => {
      cmdsAfterMount += 1;
      return origDispatch(cmd);
    }) as typeof b2.controller.dispatchCommand;

    const assets = createMockUiAssets();
    const shell = new MainGameShellView(assets, b2.controller, b2.router, {
      enableAutoTicker: false,
      initialViewport: { visibleWidth: 430, visibleHeight: 900 },
    });
    assert.equal(shell.welcomePostcard.isVisible(), false, 'Reopening save with existing unacked report A MUST NOT auto-prompt');
    assert.equal((shell.getSnapshot() as { route: string }).route, 'home');

    // Genuine new report B arrives -> WelcomePostcardOverlay pops ONCE while staying on 'home'
    await origDispatch({ type: 'START_FISHING' });
    b2.clock.advance(2000);
    await b2.controller.tick();
    await b2.controller.handlePlatformHide();
    b2.clock.advance(10_000);
    await b2.controller.handlePlatformShow();
    const repB = b2.controller.getState().reports[0]?.id;
    assert.notEqual(repB, repA);
    assert.equal(shell.welcomePostcard.isVisible(), true, 'Genuinely new report B must open WelcomePostcardOverlay');
    assert.equal(shell.welcomePostcard.getSnapshot().reportId, repB);
    assert.equal((shell.getSnapshot() as { route: string }).route, 'home', 'Overlay must not force route away from home');

    // Dismissing via BtnWelcomeAck dispatches ZERO commands & double-click safe
    const beforeAckCmds = cmdsAfterMount;
    assert.equal(shell.welcomePostcard.triggerAckForTest(), true);
    assert.equal(shell.welcomePostcard.triggerAckForTest(), false);
    assert.equal(shell.welcomePostcard.isVisible(), false);
    assert.equal(cmdsAfterMount, beforeAckCmds, 'BtnWelcomeAck must dispatch 0 commands');

    // Repeat HIDE/SHOW with NO new report (0ms elapsed) does NOT re-pop repB
    await b2.controller.handlePlatformHide();
    await b2.controller.handlePlatformShow();
    assert.equal(shell.welcomePostcard.isVisible(), false);

    // Mandatory safety route preempts WelcomePostcardOverlay
    await origDispatch({ type: 'START_FISHING' });
    b2.clock.advance(2000);
    await b2.controller.tick();
    await b2.controller.handlePlatformHide();
    b2.clock.advance(10_000);
    await b2.controller.handlePlatformShow();
    assert.equal(shell.welcomePostcard.isVisible(), true, 'Next new report C should pop once');
    b2.setNextWriteFault(true);
    await b2.controller.dispatchCommand({ type: 'STOP_FISHING' });
    assert.equal(b2.controller.getState().recommendedRoute, 'recovery');
    assert.equal(shell.welcomePostcard.isVisible(), false, 'Mandatory safety route MUST hide WelcomePostcardOverlay');

    shell.dispose();
    b2.controller.destroy();
    b2.router.destroy();
  });

  it('B4-R1-T02 (B4-VIS-01): WelcomePostcardOverlay real data, short ID, errata ack wording, art manifest (22 PNGs), UUID uniqueness & zero forbidden tokens', () => {
    assert.equal(formatShortReportId('622efa24-90d8-412e-8961-516fb6bea1b5:report:26'), '…:report:26');
    assert.equal(formatShortReportId('rep.1'), 'rep.1');

    const root = new Node('B4R1VisRoot');
    const assets = createMockUiAssets();
    let ackCount = 0;
    let detailTitle = '';
    let historyClicks = 0;
    const overlay = new WelcomePostcardOverlay(root, 720, 1280, assets, null, {
      onAcknowledge: () => {
        ackCount += 1;
      },
      onOpenDetail: (t) => {
        detailTitle = t;
      },
      onOpenHistory: () => {
        historyClicks += 1;
      },
    });

    const repNeg = makeReport('622efa24-90d8-412e-8961-516fb6bea1b5:report:99', {
      goldIn: '40',
      goldOut: '95',
      newFishAutoSaleGold: '40',
      fishValueGold: '300',
      baitOverflow: { 'bait.worm': { granted: '2', overflow: '4' } },
      discoveryIds: ['species.carp'],
      highlightArchiveIds: ['fish.1'],
    });
    const stubState = {
      player: { gold: '500' },
      persistence: { status: 'READY', identity: { generation: '1', epoch: 'ep1' }, revision: '1' },
      runState: 'RUNNING',
      bindingMode: 'EXPLICIT_DEV_REAL_ENGINE',
      bound: true,
      destroyed: false,
      initialized: true,
      revision: '1',
      reports: [repNeg],
    } as unknown as ShellViewState;

    overlay.show(repNeg, stubState, '1:ep1');
    assert.equal(overlay.isVisible(), true);
    assert.equal(readLabel(overlay.overlay, 'WelcomeHeadline'), '欢迎回来');
    assert.ok(readLabel(overlay.overlay, 'WelcomeDurLbl_2').includes('超限弃置'), 'Must NOT fake 额度 8小时');
    assert.ok(!readLabel(overlay.overlay, 'WelcomeDurLbl_2').includes('8小时'));
    assert.ok(readLabel(overlay.overlay, 'WelcomeYieldLbl_2').includes('-55 金'));
    assert.ok(readLabel(overlay.overlay, 'WelcomeYieldLbl_3').includes('300 金'));
    assert.ok(readLabel(overlay.overlay, 'WelcomeHlLbl_0').includes('新发现'));
    assert.ok(readLabel(overlay.overlay, 'WelcomeHlLbl_1').includes('亮点鱼获'));
    assert.ok(readLabel(overlay.overlay, 'WelcomeFootnote').includes('激励视频加成暂未开放'));
    assert.ok(readLabel(overlay.overlay, 'WelcomeOverflowNote').includes('溢出4'));

    // Detail keeps full verbatim ID
    clickBtn(overlay.overlay, 'BtnWelcomeDetail');
    assert.ok(detailTitle.includes('622efa24-90d8-412e-8961-516fb6bea1b5:report:99'));

    // History callback closes overlay
    clickBtn(overlay.overlay, 'BtnWelcomeHistory');
    assert.equal(historyClicks, 1);
    assert.equal(overlay.isVisible(), false);

    // Reopen & ack double-click safe
    overlay.show(repNeg, stubState, '1:ep1');
    clickBtn(overlay.overlay, 'BtnWelcomeAck');
    assert.equal(overlay.isVisible(), false);
    assert.equal(ackCount, 1);
    overlay.dispose();

    // SaveAndReportsPanel errata check: acked button stays truthfully interactive as read-only return-to-home
    const pRoot = new Node('B4R1PanelErrata');
    const dlg = new ConfirmDialog(pRoot, 720, 1280, assets);
    let openPostcardHits = 0;
    let ackPanelHits = 0;
    const panel = new SaveAndReportsPanel(
      {
        assets,
        controller: {
          getState: () => stubState,
          queryReports: () => ({ ok: true as const, data: { items: [repNeg], revision: '1', total: 1 } }),
        } as unknown as FormalAppController,
        router: { navigate: () => true } as never,
        dialog: dlg,
        artLoader: null,
      },
      {
        onAcknowledgeReport: () => { ackPanelHits += 1; },
        onOpenWelcomePostcard: () => { openPostcardHits += 1; },
      }
    );
    panel.render(stubState);
    assert.equal(readLabel(panel.node, 'RepSubSummary').includes('…:report:99'), true);
    clickBtn(panel.node, 'BtnRepOpenPostcard');
    assert.equal(openPostcardHits, 1);
    clickBtn(panel.node, 'BtnRepAcknowledge');
    assert.equal(ackPanelHits, 1);
    assert.equal(getBtnInteractable(panel.node, 'BtnRepAcknowledge'), true);
    assert.equal(readLabel(panel.node, 'BtnRepAcknowledge_Label'), '已收下简报 · 返回垂钓');
    panel.dispose();
    dlg.dispose();

    // Art inventory (22 PNGs total: 19 original B4 + 3 new B4-R1) & global UUID uniqueness
    const repoRoot = process.cwd();
    const assetsRoot = path.join(repoRoot, 'apps/game-client/assets');
    const b4ArtRoot = path.join(assetsRoot, 'resources/ui/b4');
    const expectedNew = [
      'bg/b4_welcome_backdrop.png',
      'icons/b4_leaf_sprig.png',
      'kit/b4_inner_dotted_box.png',
    ];
    let totalPng = 0;
    let totalBytes = 0;
    const walkArt = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, e.name);
        if (e.isDirectory()) walkArt(full);
        else if (e.name.endsWith('.png')) {
          assert.equal(fs.existsSync(`${full}.meta`), true);
          totalPng += 1;
          totalBytes += fs.statSync(full).size;
        }
      }
    };
    walkArt(b4ArtRoot);
    for (const rel of expectedNew) {
      assert.equal(fs.existsSync(path.join(b4ArtRoot, rel)), true, `Missing B4-R1 asset ${rel}`);
    }
    assert.equal(totalPng, 22);
    assert.ok(totalBytes < 550 * 1024, `B4/B4-R1 art total exceeds lean budget: ${totalBytes}`);

    const seenUuids = new Map<string, string>();
    const dupes: string[] = [];
    const walkMeta = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, e.name);
        if (e.isDirectory()) walkMeta(full);
        else if (e.name.endsWith('.meta')) {
          const obj = JSON.parse(fs.readFileSync(full, 'utf8')) as { uuid?: string };
          if (obj.uuid) {
            const rel = path.relative(assetsRoot, full);
            if (seenUuids.has(obj.uuid)) dupes.push(`${obj.uuid}: ${seenUuids.get(obj.uuid)} vs ${rel}`);
            else seenUuids.set(obj.uuid, rel);
          }
        }
      }
    };
    walkMeta(assetsRoot);
    assert.deepEqual(dupes, []);

    const checkedScripts = [
      'apps/game-client/assets/scripts/ui/panels/b4/WelcomePostcardOverlay.ts',
      'apps/game-client/assets/scripts/ui/panels/b4/B4ReportFormatters.ts',
      'apps/game-client/assets/scripts/ui/panels/SaveAndReportsPanel.ts',
    ];
    for (const rel of checkedScripts) {
      const code = fs.readFileSync(path.join(repoRoot, rel), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      for (const tok of ['testing/', 'DevConfigFixture', 'MockApplicationApi', 'PlannedFish', 'FightPlan']) {
        assert.equal(code.includes(tok), false, `${rel} contains forbidden token ${tok}`);
      }
    }
  });

  it('B4-R1-T03 (B4-GAP-02): isolated delete negative paths (cancel replay, expired, clock anomaly, replaced, cross-gen, post-delete replay, reject, double-confirm)', async () => {
    const bundle = createPersistentBundle('dev.b4r1.delete.neg');
    await bundle.controller.initialize();
    await produceOneRealReport(bundle);
    const p0 = bundle.controller.getState().persistence;
    assert.equal(p0.status, 'READY');
    const gen1 = p0.identity.generation;
    const gold0 = bundle.controller.getState().player!.gold;

    // 1. UI Cancel via real SaveAndReportsPanel + ConfirmDialog clears activeDeleteChallenge & prevents replay (0 confirmDelete calls)
    const rRoot = new Node('B4R1DelPanelRoot');
    const assets = createMockUiAssets();
    const dialog = new ConfirmDialog(rRoot, 720, 1280, assets);
    const panel = new SaveAndReportsPanel({
      assets,
      controller: bundle.controller,
      router: bundle.router,
      dialog,
      artLoader: null,
    });
    panel.render(bundle.controller.getState());
    let confirmCalls = 0;
    const origConfirm = bundle.controller.confirmDelete.bind(bundle.controller);
    bundle.controller.confirmDelete = (async (tok: Id) => {
      confirmCalls += 1;
      return origConfirm(tok);
    }) as typeof bundle.controller.confirmDelete;

    clickBtn(panel.node, 'BtnSaveRequestDelete');
    await waitForIdle(bundle.controller);
    assert.equal(dialog.isVisible(), true);
    assert.equal(dialog.isSafetyDialog(), true);
    assert.ok(bundle.controller.getState().activeDeleteChallenge?.token);
    assert.equal(dialog.triggerCancelForTest(), true);
    await waitForIdle(bundle.controller);
    assert.equal(bundle.controller.getState().activeDeleteChallenge, null);
    // Attempting to trigger confirm on canceled dialog MUST return false & dispatch 0 confirmDelete calls
    assert.equal(dialog.triggerConfirmForTest(), false);
    assert.equal(confirmCalls, 0);
    assert.equal(bundle.controller.getState().persistence.status, 'READY');
    assert.equal(bundle.controller.getState().player!.gold, gold0);

    // 2. Expired token MUST be rejected (CONFIRM_REQUIRED)
    const r2 = await bundle.controller.requestDelete();
    assert.equal(r2.ok, true);
    if (!r2.ok) throw new Error('expected ok');
    const expiredToken = r2.data.token;
    const expiresAt = r2.data.expiresAt;
    bundle.clock.advance(Math.max(10_000, expiresAt - bundle.clock.wallNowMs() + 5_000));
    const replayExpired = await origConfirm(expiredToken);
    assert.equal(replayExpired.ok, false);
    assert.equal(bundle.controller.getState().persistence.status, 'READY');
    bundle.controller.clearDeleteChallenge();

    // 3. Challenge replacement invalidates prior token
    const r3a = await bundle.controller.requestDelete();
    assert.equal(r3a.ok, true);
    if (!r3a.ok) throw new Error('expected ok');
    const oldToken = r3a.data.token;
    const r3b = await bundle.controller.requestDelete();
    assert.equal(r3b.ok, true);
    if (!r3b.ok) throw new Error('expected ok');
    assert.notEqual(r3b.data.token, oldToken);
    const replayReplaced = await origConfirm(oldToken);
    assert.equal(replayReplaced.ok, false);
    assert.equal(bundle.controller.getState().persistence.status, 'READY');

    // 4. Strict clock anomaly: roll wall clock strictly BEFORE challenge issuedAt -> MUST reject with CONFIRM_REQUIRED
    const r4 = await bundle.controller.requestDelete();
    assert.equal(r4.ok, true);
    if (!r4.ok) throw new Error('expected ok');
    const clockToken = r4.data.token;
    const preRollbackGold = bundle.controller.getState().player!.gold;
    const preRollbackReports = panel.getSummarySnapshot().reportCount;
    const preRollbackPer = bundle.controller.getState().persistence;
    assert.equal(preRollbackPer.status, 'READY');
    const preRollbackGen = preRollbackPer.identity.generation;
    const wallAtIssue = bundle.clock.wallNowMs();
    bundle.clock.rollbackWall(60_000);
    assert.ok(bundle.clock.wallNowMs() < wallAtIssue, 'Wall clock must be strictly earlier than challenge issue time');
    const replayClockAnomaly = await origConfirm(clockToken);
    assert.equal(replayClockAnomaly.ok, false, 'Clock rollback before challenge issuedAt MUST reject delete');
    if (!replayClockAnomaly.ok) {
      assert.equal(replayClockAnomaly.error.code, 'CONFIRM_REQUIRED');
    }
    const postRollbackPer = bundle.controller.getState().persistence;
    assert.equal(postRollbackPer.status, 'READY');
    assert.equal(postRollbackPer.identity.generation, preRollbackGen);
    assert.equal(bundle.controller.getState().player!.gold, preRollbackGold);
    panel.render(bundle.controller.getState());
    assert.equal(panel.getSummarySnapshot().reportCount, preRollbackReports);

    // Restore wall clock forward and prove the invalidated old clockToken CANNOT be reused
    bundle.clock.advance(60_000);
    const replayOldClockToken = await origConfirm(clockToken);
    assert.equal(replayOldClockToken.ok, false, 'Old challenge invalidated by clock rollback must stay unusable');
    if (!replayOldClockToken.ok) {
      assert.equal(replayOldClockToken.error.code, 'CONFIRM_REQUIRED');
    }
    assert.equal(bundle.controller.getState().persistence.status, 'READY');
    bundle.controller.clearDeleteChallenge();

    // 5. Legal control via real SaveAndReportsPanel + ConfirmDialog (double-confirm <= 1)
    panel.render(bundle.controller.getState());
    confirmCalls = 0;

    clickBtn(panel.node, 'BtnSaveRequestDelete');
    await waitForIdle(bundle.controller);
    assert.equal(dialog.isVisible(), true);
    assert.equal(dialog.isSafetyDialog(), true);
    const liveToken = bundle.controller.getState().activeDeleteChallenge!.token;
    assert.equal(dialog.triggerConfirmForTest(), true);
    assert.equal(dialog.triggerConfirmForTest(), false);
    await waitForIdle(bundle.controller);
    assert.equal(confirmCalls, 1);
    assert.equal(bundle.controller.getState().runState, 'DELETED');
    assert.equal(bundle.controller.getState().persistence.status, 'DELETED');

    // 6. Post-delete replay MUST be rejected
    const replayPostDel = await origConfirm(liveToken);
    assert.equal(replayPostDel.ok, false);
    assert.equal(bundle.controller.getState().persistence.status, 'DELETED');

    // 7. Explicit startNewGame creates brand-new generation; cross-gen old token replay MUST fail
    clickBtn(panel.node, 'BtnSaveStartNewGame');
    await waitForIdle(bundle.controller);
    panel.render(bundle.controller.getState());
    const pNew = bundle.controller.getState().persistence;
    assert.equal(pNew.status, 'READY');
    assert.notEqual(pNew.identity.generation, gen1);
    const crossGenReplay = await origConfirm(liveToken);
    assert.equal(crossGenReplay.ok, false);
    assert.equal(bundle.controller.getState().persistence.status, 'READY');
    assert.equal(panel.getSummarySnapshot().reportCount, 0);

    // 8. Disposing panel ignores late async safety calls safely
    panel.dispose();
    dialog.dispose();
    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('B4-R1-T04 (B4-GAP-03): exhaustive shared ConfirmDialog consumers with ZERO conditional skips', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    await fishUntil(bundle, () => (bundle.controller.getState().inventory?.count ?? 0) >= 3);

    const root = new Node('B4R1AllConsumers');
    const assets = createMockUiAssets();
    const dialog = new ConfirmDialog(root, 720, 1280, assets);
    assert.ok(dialog.overlay.getComponent(BlockInputEvents), 'Overlay must carry BlockInputEvents to prevent click-through');

    const ctx = { assets, controller: bundle.controller, router: bundle.router, dialog, artLoader: null };
    const wh = new WarehousePanel(ctx);
    const st = new StatsPanel(ctx);
    const aq = new AquariumPanel(ctx);
    const col = new CollectionPanel(ctx);
    const ads = new AdsPanel(ctx);
    const rep = new SaveAndReportsPanel(ctx);

    const dispatched: Command[] = [];
    const origDispatch = bundle.controller.dispatchCommand.bind(bundle.controller);
    bundle.controller.dispatchCommand = (async (cmd: Command) => {
      dispatched.push(cmd);
      return origDispatch(cmd);
    }) as typeof bundle.controller.dispatchCommand;

    // 1. Warehouse: inspect (info modal, 0 commands)
    wh.render(bundle.controller.getState());
    const d0 = dispatched.length;
    clickBtn(wh.node, 'BtnWhInspect');
    assert.equal(dialog.isVisible(), true);
    assert.ok(dialog.getSnapshot().title.includes('鱼获档案'));
    clickBtn(dialog.overlay, 'BtnDialogConfirm');
    assert.equal(dispatched.length, d0);

    // 2. Warehouse: lock -> protected single sell cancel (0 cmds, 0n gold delta) -> unlock
    const goldBeforeSell = BigInt(bundle.controller.getState().player!.gold);
    const invCountBefore = bundle.controller.getState().inventory!.count;
    clickBtn(wh.node, 'BtnWhLock');
    await waitForIdle(bundle.controller);
    wh.render(bundle.controller.getState());
    const dLockCancel = dispatched.length;
    clickBtn(wh.node, 'BtnWhSell');
    assert.equal(dialog.isVisible(), true);
    assert.equal(dialog.getSnapshot().danger, true);
    clickBtn(dialog.overlay, 'BtnDialogCancel');
    assert.equal(dispatched.length, dLockCancel);
    assert.equal(BigInt(bundle.controller.getState().player!.gold), goldBeforeSell);
    clickBtn(wh.node, 'BtnWhLock');
    await waitForIdle(bundle.controller);
    wh.render(bundle.controller.getState());

    // 3. Warehouse: batch select common -> compute exact eligible fish IDs & sale sum -> cancel (0 cmds) -> confirm (exact 1 SELL_FISH)
    const fishPageRes = bundle.controller.queryFish({
      owner: { kind: 'WAREHOUSE' },
      rarity: 'COMMON',
      sort: 'TIME_DESC',
      limit: 50,
    });
    assert.equal(fishPageRes.ok, true);
    if (!fishPageRes.ok) throw new Error('queryFish failed');
    const eligibleCommon = fishPageRes.data.items.filter(
      (f) => f.owner.kind === 'WAREHOUSE' && !f.manualLocked && !f.protected && f.colorId === 'normal'
    );
    assert.ok(eligibleCommon.length >= 1, 'Expected at least 1 eligible common fish');
    const expectedSoldIds = eligibleCommon.map((f) => f.id).sort();
    const expectedBatchSum = eligibleCommon.reduce((acc, f) => acc + BigInt(f.saleGold), 0n);

    clickBtn(wh.node, 'BtnWhBatchSelectCommon');
    await waitForIdle(bundle.controller);
    wh.render(bundle.controller.getState());
    assert.equal(getBtnInteractable(wh.node, 'BtnWhBatchSell'), true, 'Batch sell MUST be reachable with >=3 natural fish');
    const dBeforeBatchCancel = dispatched.length;
    clickBtn(wh.node, 'BtnWhBatchSell');
    assert.equal(dialog.isVisible(), true);
    assert.ok(dialog.getSnapshot().body.includes(expectedBatchSum.toString()), 'Batch sell modal must quote exact total gold');
    clickBtn(dialog.overlay, 'BtnDialogCancel');
    assert.equal(dispatched.length, dBeforeBatchCancel, 'Canceling batch sell must dispatch 0 commands');
    assert.equal(BigInt(bundle.controller.getState().player!.gold), goldBeforeSell);

    const dBeforeBatchConfirm = dispatched.length;
    clickBtn(wh.node, 'BtnWhBatchSell');
    assert.equal(dialog.isVisible(), true);
    clickBtn(dialog.overlay, 'BtnDialogConfirm');
    await waitForIdle(bundle.controller);
    const batchCmds = dispatched.slice(dBeforeBatchConfirm);
    assert.equal(batchCmds.length, 1, 'Batch sell confirm must dispatch exactly 1 command');
    assert.equal(batchCmds[0].type, 'SELL_FISH');
    if (batchCmds[0].type === 'SELL_FISH') {
      assert.deepEqual([...batchCmds[0].fishIds].sort(), expectedSoldIds);
      assert.equal(batchCmds[0].confirmProtected, false);
    }
    assert.equal(BigInt(bundle.controller.getState().player!.gold), goldBeforeSell + expectedBatchSum);
    assert.equal(bundle.controller.getState().inventory!.count, invCountBefore - expectedSoldIds.length);

    // 4. StatsPanel: free reset (direct, no dialog, exact 1 RESET FREE) + gold reset (cancel 0 cmds -> confirm exact 1 RESET GOLD)
    st.render(bundle.controller.getState());
    clickBtn(st.node, 'BtnAlloc_strength');
    await waitForIdle(bundle.controller);
    st.render(bundle.controller.getState());
    assert.equal(getBtnInteractable(st.node, 'BtnResetFree'), true, 'Free reset MUST be reachable');
    const gPreFree = BigInt(bundle.controller.getState().player!.gold);
    const dBeforeFree = dispatched.length;
    clickBtn(st.node, 'BtnResetFree');
    await waitForIdle(bundle.controller);
    const freeCmds = dispatched.slice(dBeforeFree);
    assert.equal(freeCmds.length, 1);
    assert.deepEqual(freeCmds[0], { type: 'RESET', method: 'FREE' });
    assert.equal(BigInt(bundle.controller.getState().player!.gold), gPreFree);
    st.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().player!.allocated.strength, '0');

    clickBtn(st.node, 'BtnAlloc_agility');
    await waitForIdle(bundle.controller);
    st.render(bundle.controller.getState());
    assert.equal(getBtnInteractable(st.node, 'BtnResetGold'), true, 'Gold reset MUST be reachable after consuming free reset');
    const paidResetCost = BigInt(bundle.controller.getState().player!.paidResetCost);
    const gPreReset = BigInt(bundle.controller.getState().player!.gold);
    const dBeforeResetCancel = dispatched.length;
    clickBtn(st.node, 'BtnResetGold');
    assert.equal(dialog.isVisible(), true);
    assert.equal(dialog.getSnapshot().title, '金币洗点重置确认');
    assert.ok(dialog.getSnapshot().body.includes(paidResetCost.toString()), 'Gold reset modal must quote exact backend cost');
    clickBtn(dialog.overlay, 'BtnDialogCancel');
    assert.equal(dispatched.length, dBeforeResetCancel);
    assert.equal(BigInt(bundle.controller.getState().player!.gold), gPreReset);

    const dBeforeResetConfirm = dispatched.length;
    clickBtn(st.node, 'BtnResetGold');
    assert.equal(dialog.isVisible(), true);
    clickBtn(dialog.overlay, 'BtnDialogConfirm');
    await waitForIdle(bundle.controller);
    const resetCmds = dispatched.slice(dBeforeResetConfirm);
    assert.equal(resetCmds.length, 1);
    assert.deepEqual(resetCmds[0], { type: 'RESET', method: 'GOLD' });
    assert.equal(BigInt(bundle.controller.getState().player!.gold), gPreReset - paidResetCost);
    assert.equal(bundle.controller.getState().player!.allocated.agility, '0');

    // 5. AquariumPanel: BUY_TANK (tank.basic, 30g) cancel & confirm, then UPGRADE_TANK (tank.premium, 100g) cancel & confirm
    aq.render(bundle.controller.getState());
    const gPreTank = BigInt(bundle.controller.getState().player!.gold);
    assert.ok(gPreTank >= 130n, `Need >=130g for buy+upgrade (got ${gPreTank})`);
    const dBeforeBuyCancel = dispatched.length;
    clickBtn(aq.node, 'BtnBuyTank');
    assert.equal(dialog.isVisible(), true);
    assert.ok(dialog.getSnapshot().body.includes('基础淡水缸') && dialog.getSnapshot().body.includes('30'));
    clickBtn(dialog.overlay, 'BtnDialogCancel');
    assert.equal(dispatched.length, dBeforeBuyCancel);
    assert.equal(BigInt(bundle.controller.getState().player!.gold), gPreTank);
    assert.equal(bundle.controller.getState().tanks.length, 0);

    const dBeforeBuyConfirm = dispatched.length;
    clickBtn(aq.node, 'BtnBuyTank');
    assert.equal(dialog.isVisible(), true);
    clickBtn(dialog.overlay, 'BtnDialogConfirm');
    await waitForIdle(bundle.controller);
    const buyCmds = dispatched.slice(dBeforeBuyConfirm);
    assert.equal(buyCmds.length, 1);
    assert.deepEqual(buyCmds[0], { type: 'BUY_TANK', typeId: 'tank.basic', slot: 0 });
    assert.equal(BigInt(bundle.controller.getState().player!.gold), gPreTank - 30n);
    assert.equal(bundle.controller.getState().tanks.length, 1);
    const ownedTank = bundle.controller.getState().tanks[0];
    assert.equal(ownedTank.typeId, 'tank.basic');
    const ownedTankId = ownedTank.id;

    // Step catalog to tank.premium ('豪华淡水缸', upgradeFromIds=['tank.basic'], price=100)
    aq.render(bundle.controller.getState());
    let steppedToPremium = false;
    for (let i = 0; i < 6; i += 1) {
      if (readLabel(aq.node, 'AquariumCatalogCard_Title').includes('豪华淡水缸')) {
        steppedToPremium = true;
        break;
      }
      clickBtn(aq.node, 'BtnNextTankCat');
    }
    assert.equal(steppedToPremium, true, 'Must reach tank.premium (豪华淡水缸) in catalog');
    assert.equal(getBtnInteractable(aq.node, 'BtnUpgradeTank'), true, 'BtnUpgradeTank MUST be interactable for owned tank.basic -> tank.premium');

    const gPreUpgrade = BigInt(bundle.controller.getState().player!.gold);
    const dBeforeUpgCancel = dispatched.length;
    clickBtn(aq.node, 'BtnUpgradeTank');
    assert.equal(dialog.isVisible(), true);
    const upgSnap = dialog.getSnapshot();
    assert.ok(
      upgSnap.body.includes('豪华淡水缸') && upgSnap.body.includes('100'),
      `Upgrade modal must quote target tank & exact price (got: ${upgSnap.body})`
    );
    clickBtn(dialog.overlay, 'BtnDialogCancel');
    assert.equal(dispatched.length, dBeforeUpgCancel, 'Canceling upgrade must dispatch 0 commands');
    assert.equal(BigInt(bundle.controller.getState().player!.gold), gPreUpgrade);
    assert.equal(bundle.controller.getState().tanks[0].typeId, 'tank.basic');

    const dBeforeUpgConfirm = dispatched.length;
    clickBtn(aq.node, 'BtnUpgradeTank');
    assert.equal(dialog.isVisible(), true);
    clickBtn(dialog.overlay, 'BtnDialogConfirm');
    await waitForIdle(bundle.controller);
    const upgCmds = dispatched.slice(dBeforeUpgConfirm);
    assert.equal(upgCmds.length, 1, 'Upgrade confirm must dispatch exactly 1 command');
    assert.deepEqual(upgCmds[0], {
      type: 'UPGRADE_TANK',
      tankId: ownedTankId,
      typeId: 'tank.premium',
    });
    assert.equal(BigInt(bundle.controller.getState().player!.gold), gPreUpgrade - 100n);
    assert.equal(bundle.controller.getState().tanks[0].id, ownedTankId);
    assert.equal(bundle.controller.getState().tanks[0].typeId, 'tank.premium');
    assert.equal(bundle.controller.getState().tanks[0].totalSpace, '20');

    // 6. CollectionPanel: encyclopedia card info (0 cmds) + records history Chinese titles zero JSON (0 cmds)
    col.render(bundle.controller.getState());
    const dCol0 = dispatched.length;
    clickBtn(col.node, 'ColEncCard_0');
    assert.equal(dialog.isVisible(), true);
    clickBtn(dialog.overlay, 'BtnDialogConfirm');
    clickBtn(col.node, 'BtnColRec');
    await waitForIdle(bundle.controller);
    col.render(bundle.controller.getState());
    clickBtn(col.node, 'BtnColRecHistory');
    await waitForIdle(bundle.controller);
    assert.equal(dialog.isVisible(), true);
    assert.ok(!dialog.getSnapshot().body.includes('{"'), 'Record history must not leak raw JSON');
    clickBtn(dialog.overlay, 'BtnDialogConfirm');
    assert.equal(dispatched.length, dCol0);

    // 7. AdsPanel: beginner tips info (0 cmds)
    ads.render(bundle.controller.getState());
    const dTips = dispatched.length;
    clickBtn(ads.node, 'BtnGuideTips');
    assert.equal(dialog.isVisible(), true);
    clickBtn(dialog.overlay, 'BtnDialogConfirm');
    assert.equal(dispatched.length, dTips);

    // 8. SaveAndReportsPanel: delete cancel clears challenge safely (0 cmds)
    rep.render(bundle.controller.getState());
    const dDel = dispatched.length;
    clickBtn(rep.node, 'BtnSaveRequestDelete');
    await waitForIdle(bundle.controller);
    assert.equal(dialog.isVisible(), true);
    assert.equal(dialog.isSafetyDialog(), true);
    clickBtn(dialog.overlay, 'BtnDialogCancel');
    await waitForIdle(bundle.controller);
    assert.equal(bundle.controller.getState().activeDeleteChallenge, null);
    assert.equal(dispatched.length, dDel);

    // 9. Clean teardown & disposed safety
    wh.dispose();
    st.dispose();
    aq.dispose();
    col.dispose();
    ads.dispose();
    rep.dispose();
    dialog.dispose();
    dialog.showInfo('已销毁', '不应弹出');
    assert.equal(dialog.isVisible(), false);
    bundle.controller.destroy();
    bundle.router.destroy();
  });
});
