/**
 * FE-UI-001 Checkpoint C Executable Behavioral Verification Suite (C-T01 .. C-T07).
 *
 * Strictly instantiates and drives the real Cocos TypeScript panel classes (`AquariumPanel`,
 * `CollectionPanel`, `StatsPanel`, `PoliciesPanel`, `SaveAndReportsPanel`, `AdsPanel`) and
 * `ConfirmDialog` via actual button click events over BOTH:
 * - Real unmodified BE-009 `ApplicationApi` + `FormalAppController` + `DevConfigFixture`
 * - Controlled isolated test doubles for multi-page cursor reset, rejection, and corrupt-drift edge cases.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { Button, Label, Node, SpriteFrame } from 'cc';
import type {
  Id,
  OfflineReport,
  Page,
  PageRequest,
  Policies,
  PublicCatchArchive,
  PublicRecordEntry,
  Result,
  SpeciesView,
} from '@idle-fishing/contracts';
import type { FormalAppController, ShellViewState } from '../../../apps/game-client/assets/scripts/app/FormalAppController';
import type { UiAssets } from '../../../apps/game-client/assets/scripts/ui/CodeFirstFactory';
import { ConfirmDialog } from '../../../apps/game-client/assets/scripts/ui/ConfirmDialog';
import { registerDisplayLabels } from '../../../apps/game-client/assets/scripts/ui/GameTheme';
import { AdsPanel } from '../../../apps/game-client/assets/scripts/ui/panels/AdsPanel';
import { AquariumPanel } from '../../../apps/game-client/assets/scripts/ui/panels/AquariumPanel';
import { CollectionPanel } from '../../../apps/game-client/assets/scripts/ui/panels/CollectionPanel';
import type { PanelHostContext } from '../../../apps/game-client/assets/scripts/ui/panels/PanelTypes';
import { PoliciesPanel } from '../../../apps/game-client/assets/scripts/ui/panels/PoliciesPanel';
import { SaveAndReportsPanel } from '../../../apps/game-client/assets/scripts/ui/panels/SaveAndReportsPanel';
import { StatsPanel } from '../../../apps/game-client/assets/scripts/ui/panels/StatsPanel';
import {
  buildValidatedDevConfigPack,
  DEV_DISPLAY_LABELS,
} from '../../../apps/game-client/assets/scripts/testing/DevConfigFixture';
import {
  createDevCorruptMarkerPreview,
  createIsolatedDevGameApplication,
  createPrebuiltDevValidLoad,
  type IsolatedDevAppBundle,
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

async function waitForIdleController(bundle: IsolatedDevAppBundle): Promise<void> {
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

async function catchIntoWarehouse(bundle: IsolatedDevAppBundle, minWarehouseCount: number): Promise<void> {
  if (!bundle.controller.getState().fishing?.enabled) {
    if (bundle.controller.getState().fishing?.phase === 'PAUSED') {
      const res = await bundle.controller.dispatchCommand({ type: 'RESUME_FISHING' });
      assert.equal(res.ok, true, JSON.stringify(res));
    } else {
      const start = await bundle.controller.dispatchCommand({ type: 'START_FISHING' });
      assert.equal(start.ok, true, JSON.stringify(start));
    }
  }
  for (let i = 0; i < 300; i += 1) {
    if ((bundle.controller.getState().inventory?.count ?? 0) >= minWarehouseCount) {
      await bundle.controller.dispatchCommand({ type: 'STOP_FISHING' });
      return;
    }
    bundle.clock.advance(1500);
    const t = await bundle.controller.tick();
    assert.equal(t.ok, true, JSON.stringify(t));
  }
  throw new Error(`Timed out catching ${minWarehouseCount} fish`);
}

function mountPanelHarness(bundle: IsolatedDevAppBundle): {
  root: Node;
  dialog: ConfirmDialog;
  ctx: PanelHostContext;
} {
  const root = new Node('CheckpointCTestRoot');
  const assets = createMockUiAssets();
  const dialog = new ConfirmDialog(root, 720, 1280, assets);
  const ctx: PanelHostContext = {
    assets,
    controller: bundle.controller,
    router: bundle.router,
    dialog,
    artLoader: null,
  };
  return { root, dialog, ctx };
}

describe('FE-UI-001 Checkpoint C — Full Functional Coverage Behavioral Suite (C-V01..C-V08)', () => {
  it('C-T01 (C-V01 AquariumPanel): tank buy confirm/cancel, move fish in/out, upgrade confirm, and illegal rejections', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    const { root, dialog, ctx } = mountPanelHarness(bundle);
    const panel = new AquariumPanel(ctx);
    root.addChild(panel.node);

    // Need >= 2 catches so we have real fish + enough gold after selling or testing insufficient gold
    await catchIntoWarehouse(bundle, 2);
    panel.render(bundle.controller.getState());

    // 1. Cancel buying basic tank -> 0 tanks, gold unchanged
    const goldBeforeCancel = bundle.controller.getState().player!.gold;
    clickPanelButton(panel.node, 'BtnBuyTank');
    assert.equal(dialog.isVisible(), true);
    assert.equal(dialog.getSnapshot().title, '购买观赏鱼缸确认');
    assert.equal(dialog.triggerCancelForTest(), true);
    assert.equal(bundle.controller.getState().tanks.length, 0);
    assert.equal(bundle.controller.getState().player!.gold, goldBeforeCancel);

    // 2. Confirm buying tank.basic (cost 30 gold) -> tank owned
    clickPanelButton(panel.node, 'BtnBuyTank');
    assert.equal(dialog.triggerConfirmForTest(), true);
    await waitForIdleController(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().tanks.length, 1);
    assert.equal(bundle.controller.getState().tanks[0].typeId, 'tank.basic');
    assert.equal(bundle.controller.getState().lastCommand?.reply?.goldDelta, '-30');

    // 3. Move 1 fish from warehouse into tank -> activeTankFishCount becomes 1; then move back to warehouse
    clickPanelButton(panel.node, 'BtnMoveWarehouseFishToTank');
    await waitForIdleController(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(panel.getSummarySnapshot().activeTankFishCount, 1);
    assert.ok(BigInt(bundle.controller.getState().tanks[0].usedSpace) >= 1n);

    clickPanelButton(panel.node, 'BtnMoveTankFishOut');
    await waitForIdleController(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(panel.getSummarySnapshot().activeTankFishCount, 0);
    assert.equal(bundle.controller.getState().tanks[0].usedSpace, '0');

    // 4. Attempting to buy a second tank with only 1 tank slot triggers NO_TANK_SLOT honest error feedback
    clickPanelButton(panel.node, 'BtnNextTankCat'); // tank.deep (cost 50)
    clickPanelButton(panel.node, 'BtnBuyTank');
    assert.equal(dialog.triggerConfirmForTest(), true);
    await waitForIdleController(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().lastCommand?.ok, false);
    assert.equal(bundle.controller.getState().lastCommand?.errorCode, 'NO_TANK_SLOT');
    assert.ok(readNodeLabel(panel.node, 'AqFeedbackBody').includes('槽位'));

    // 5. Cycle to tank.premium (upgradeFromIds: ['tank.basic']) and confirm legal UPGRADE_TANK
    clickPanelButton(panel.node, 'BtnNextTankCat'); // tank.premium
    clickPanelButton(panel.node, 'BtnUpgradeTank');
    assert.equal(dialog.isVisible(), true);
    assert.equal(dialog.getSnapshot().title, '升级鱼缸确认');
    assert.equal(dialog.triggerConfirmForTest(), true);
    await waitForIdleController(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().tanks[0].typeId, 'tank.premium');
    assert.equal(bundle.controller.getState().tanks[0].totalSpace, '20');

    // 6. Moving fish into incompatible SALT tank rejects with TANK_INCOMPATIBLE
    await bundle.controller.dispatchCommand({ type: 'EXPAND_TANK_SLOTS', tierId: 'slot.1' });
    // Navigate to tank.salt & buy in slot 2
    clickPanelButton(panel.node, 'BtnNextTankCat'); // tank.salt
    clickPanelButton(panel.node, 'BtnBuyTank');
    dialog.triggerConfirmForTest();
    await waitForIdleController(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().tanks.length, 2);
    clickPanelButton(panel.node, 'BtnAqSlot_1'); // Select slot #2 SALT tank
    clickPanelButton(panel.node, 'BtnMoveWarehouseFishToTank');
    await waitForIdleController(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().lastCommand?.ok, false);
    assert.equal(bundle.controller.getState().lastCommand?.errorCode, 'TANK_INCOMPATIBLE');
    assert.ok(readNodeLabel(panel.node, 'AqFeedbackBody').includes('不兼容'));

    panel.dispose();
    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('C-T02 (C-V02 CollectionPanel): hidden species/achievement exclusion, complex progress honesty, record history, and STALE_REVISION pagination reset', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    await catchIntoWarehouse(bundle, 2);
    const { root, dialog, ctx } = mountPanelHarness(bundle);
    const panel = new CollectionPanel(ctx);
    root.addChild(panel.node);

    // 1. Encyclopedia tab: hidden species NOT exposed; discovered carp shows real stats on click
    panel.render(bundle.controller.getState());
    const snapEnc = panel.getSummarySnapshot();
    const visibleEncIds = snapEnc.visibleEncyclopediaIds as string[];
    assert.equal(visibleEncIds.includes('species.hidden'), false);
    assert.equal(visibleEncIds.includes('species.carp'), true);

    clickPanelButton(panel.node, 'ColEncCard_0');
    assert.equal(dialog.isVisible(), true);
    assert.ok(dialog.getSnapshot().title.includes('图鉴档案'));
    assert.ok(dialog.getSnapshot().body.includes('稀有度：● 普通'));
    dialog.triggerConfirmForTest();

    // 2. Records tab: real record listed + recordHistory modal works
    clickPanelButton(panel.node, 'BtnColRec');
    assert.ok(panel.getSummarySnapshot().selectedRecordScopeKey !== null);
    clickPanelButton(panel.node, 'BtnColRecHistory');
    assert.equal(dialog.isVisible(), true);
    assert.ok(dialog.getSnapshot().title.includes('recordHistory'));
    dialog.triggerConfirmForTest();

    // 3. Achievements & Discoveries tab: hidden achievement excluded; complex achievement has NO fabricated numeric progress
    clickPanelButton(panel.node, 'BtnColAch');
    const achIds = panel.getSummarySnapshot().visibleAchievementIds as string[];
    assert.equal(achIds.includes('achievement.hidden'), false);
    assert.equal(achIds.includes('achievement.complex'), true);
    const achText = readNodeLabel(panel.node, 'ColAchBody');
    assert.ok(achText.includes('复合条件 · 达成后自动解锁'));
    assert.equal(achText.includes('隐藏大师成就'), false);

    // 4. Career stats tab: formatted duration & real totals
    clickPanelButton(panel.node, 'BtnColStats');
    const statsText = readNodeLabel(panel.node, 'CollectionBodyCard_Body');
    assert.ok(statsText.includes('成功上钩：2 条') || statsText.includes('总抛竿次数'));

    panel.dispose();
    bundle.controller.destroy();
    bundle.router.destroy();

    // 5. Controlled isolated pagination + STALE_REVISION reset test for BOTH Encyclopedia & Records
    let rev = 1;
    let triggerStaleEnc = false;
    let triggerStaleRec = false;
    const allSpecies: SpeciesView[] = Array.from({ length: 8 }, (_, i) => ({
      id: `sp.${i + 1}`,
      nameKey: 'name.species.carp',
      rarity: 'COMMON',
      discovered: i < 4,
      hintKeys: i < 4 ? [] : ['hint.carp.pond'],
    }));
    const allRecords: PublicRecordEntry[] = Array.from({ length: 7 }, (_, i) => ({
      scopeKey: `global:species.carp.${i + 1}`,
      maxG: 120 + i,
      maxFishId: `fish.${i + 1}`,
      minG: 60 + i,
      minFishId: `fish.${i + 1}`,
      maxTies: '0',
      minTies: '0',
    }));
    const stubState: ShellViewState = {
      bindingMode: 'EXPLICIT_DEV_MOCK',
      bound: true,
      destroyed: false,
      initialized: true,
      runState: 'RUNNING',
      revision: '1',
      nextSeq: '1',
      persistence: { status: 'READY', identity: { generation: '1', epoch: 'ep' }, revision: '1' },
      recommendedRoute: 'collection',
      canDispatchBusinessCommands: true,
      canStartNewGame: false,
      canConfirmCorruptMarker: false,
      canRecoverStandard: false,
      canRequestDelete: false,
      corruptMarkerPreview: null,
      activeReconfirmationPrompt: null,
      activeDeleteChallenge: null,
      player: null,
      fishing: null,
      policies: null,
      inventory: null,
      regions: [],
      offers: [],
      equipmentCatalog: [],
      tanks: [],
      tankCatalog: [],
      achievements: [],
      discoveries: [],
      statistics: null,
      adOptions: [],
      adStatus: undefined,
      reports: [],
      offlineOverflowSummary: [],
      notices: [],
      updateCount: 1,
      lastUpdateReasons: [],
      lastError: null,
      lastCommand: null,
      pendingRetryCommand: null,
      lastRecovery: null,
      lastNewGame: null,
      initInFlight: false,
      commandInFlight: false,
      startNewGameInFlight: false,
      recoveryInFlight: false,
      deleteInFlight: false,
    };
    const stubCtrl = {
      getState: () => stubState,
      queryEncyclopedia: (req: PageRequest): Result<Page<SpeciesView>> => {
        if (req.cursor === 'enc_cur_1' && triggerStaleEnc) {
          return { ok: false, error: { code: 'STALE_REVISION', retryable: true } };
        }
        const start = req.cursor === 'enc_cur_1' ? 6 : 0;
        const end = Math.min(allSpecies.length, start + req.limit);
        return {
          ok: true,
          data: {
            items: allSpecies.slice(start, end),
            revision: String(rev),
            total: allSpecies.length,
            ...(end < allSpecies.length ? { nextCursor: 'enc_cur_1' } : {}),
          },
        };
      },
      queryRecords: (req: PageRequest): Result<Page<PublicRecordEntry>> => {
        if (req.cursor === 'rec_cur_1' && triggerStaleRec) {
          return { ok: false, error: { code: 'STALE_REVISION', retryable: true } };
        }
        const start = req.cursor === 'rec_cur_1' ? 5 : 0;
        const end = Math.min(allRecords.length, start + req.limit);
        return {
          ok: true,
          data: {
            items: allRecords.slice(start, end),
            revision: String(rev),
            total: allRecords.length,
            ...(end < allRecords.length ? { nextCursor: 'rec_cur_1' } : {}),
          },
        };
      },
      queryRecordHistory: () => ({ ok: true, data: { items: [], revision: '1', total: 0 } }),
    };

    const pRoot = new Node('CollectionStubRoot');
    const pDialog = new ConfirmDialog(pRoot, 720, 1280, createMockUiAssets());
    const pPanel = new CollectionPanel({
      assets: createMockUiAssets(),
      controller: stubCtrl as unknown as FormalAppController,
      router: { navigate: () => true } as never,
      dialog: pDialog,
      artLoader: null,
    });
    pPanel.render(stubState);
    assert.equal((pPanel.getSummarySnapshot().visibleEncyclopediaIds as string[]).length, 6);
    clickPanelButton(pPanel.node, 'BtnColNext');
    assert.equal((pPanel.getSummarySnapshot().visibleEncyclopediaIds as string[]).length, 2);

    // Trigger STALE_REVISION -> cleanly resets encyclopedia cursor back to page 1 (6 items)
    triggerStaleEnc = true;
    rev += 1;
    pPanel.render(stubState);
    assert.equal(pPanel.getSummarySnapshot().encStaleResetCount, 1);
    assert.equal((pPanel.getSummarySnapshot().visibleEncyclopediaIds as string[]).length, 6);

    // Records pagination + STALE_REVISION reset
    clickPanelButton(pPanel.node, 'BtnColRec');
    clickPanelButton(pPanel.node, 'BtnColNext');
    triggerStaleRec = true;
    rev += 1;
    pPanel.render(stubState);
    assert.equal(pPanel.getSummarySnapshot().recStaleResetCount, 1);
    assert.equal(pPanel.getSummarySnapshot().selectedRecordScopeKey, 'global:species.carp.1');
    pPanel.dispose();
  });

  it('C-T03 (C-V03 StatsPanel): real ALLOCATE, FREE/GOLD RESET with ConfirmDialog cancel/confirm & unavailable ad reset', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    await catchIntoWarehouse(bundle, 2); // level >= 2 -> unspent >= 5
    const { root, dialog, ctx } = mountPanelHarness(bundle);
    const panel = new StatsPanel(ctx);
    root.addChild(panel.node);
    panel.render(bundle.controller.getState());

    const initUnspent = BigInt(bundle.controller.getState().player!.unspent);
    assert.ok(initUnspent >= 5n, `Expected unspent >= 5, got ${initUnspent}`);
    assert.equal(getButtonInteractable(panel.node, 'BtnResetAd'), false);

    // 1. Click Strength +1 -> dispatches ALLOCATE, unspent decrements by 1
    clickPanelButton(panel.node, 'BtnAlloc_strength');
    await waitForIdleController(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().player!.allocated.strength, '1');
    assert.equal(BigInt(bundle.controller.getState().player!.unspent), initUnspent - 1n);

    // 2. Click Free Reset -> restores points, consumes freeResetAvailable
    clickPanelButton(panel.node, 'BtnResetFree');
    await waitForIdleController(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().player!.allocated.strength, '0');
    assert.equal(bundle.controller.getState().player!.freeResetAvailable, false);
    assert.equal(getButtonInteractable(panel.node, 'BtnResetFree'), false);

    // 3. Allocate 1 Agility, test Gold Reset cancel (no spend) then confirm (deducts exact paidResetCost)
    clickPanelButton(panel.node, 'BtnAlloc_agility');
    await waitForIdleController(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().player!.allocated.agility, '1');

    const goldBefore = BigInt(bundle.controller.getState().player!.gold);
    const resetQuote = BigInt(bundle.controller.getState().player!.paidResetCost);

    clickPanelButton(panel.node, 'BtnResetGold');
    assert.equal(dialog.isVisible(), true);
    assert.equal(dialog.getSnapshot().title, '金币洗点重置确认');
    assert.ok(dialog.getSnapshot().body.includes(`${resetQuote.toString()} 金币`));
    assert.equal(dialog.triggerCancelForTest(), true);
    assert.equal(BigInt(bundle.controller.getState().player!.gold), goldBefore);
    assert.equal(bundle.controller.getState().player!.allocated.agility, '1');

    clickPanelButton(panel.node, 'BtnResetGold');
    assert.equal(dialog.triggerConfirmForTest(), true);
    await waitForIdleController(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().player!.allocated.agility, '0');
    assert.equal(BigInt(bundle.controller.getState().player!.gold), goldBefore - resetQuote);
    assert.equal(bundle.controller.getState().lastCommand?.reply?.goldDelta, `-${resetQuote.toString()}`);

    panel.dispose();
    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('C-T04 (C-V04 PoliciesPanel): draft vs live separation, discard, preserving untouched custom rules, and SET_POLICIES persistence', async () => {
    const { config } = buildValidatedDevConfigPack();
    const prebuilt = createPrebuiltDevValidLoad(config, (st) => {
      st.fishing.policies = {
        retain: [
          { id: 'rule.retain.custom.keep_carp', enabled: true, predicate: { type: 'SPECIES', ids: ['species.carp'] } },
        ],
        sell: [],
        overflow: 'STOP',
        replenish: { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'STOP' },
      };
    });
    const bundle = createIsolatedDevGameApplication({
      explicitDevAssembly: true,
      initialLoad: prebuilt,
    });
    await bundle.controller.initialize();
    const { root, ctx } = mountPanelHarness(bundle);
    const panel = new PoliciesPanel(ctx);
    root.addChild(panel.node);
    panel.render(bundle.controller.getState());

    assert.equal(panel.getSummarySnapshot().hasUnsavedChanges, false);

    // 1. Edit draft only -> livePolicies stays unchanged, hasUnsavedChanges becomes true
    clickPanelButton(panel.node, 'BtnPolOverflow'); // -> SELL_NEW
    clickPanelButton(panel.node, 'BtnPolRetain'); // toggles rule.retain.newRecord ON
    assert.equal(panel.getSummarySnapshot().hasUnsavedChanges, true);
    assert.equal(bundle.controller.getState().policies!.overflow, 'STOP');
    assert.ok(readNodeLabel(panel.node, 'PolDraftStateLabel').includes('草稿已修改'));

    // 2. Discard draft -> resets draft cleanly back to livePolicies without issuing SET_POLICIES
    clickPanelButton(panel.node, 'BtnPolDiscard');
    assert.equal(panel.getSummarySnapshot().hasUnsavedChanges, false);
    assert.equal((panel.getSummarySnapshot().draftPolicies as Policies).overflow, 'STOP');

    // 3. Edit overflow, retain, sell, replenish, batch, reserve, insufficient & submit
    clickPanelButton(panel.node, 'BtnPolOverflow'); // SELL_NEW
    clickPanelButton(panel.node, 'BtnPolOverflow'); // SMART_SELL
    clickPanelButton(panel.node, 'BtnPolRetain'); // + rule.retain.newRecord
    clickPanelButton(panel.node, 'BtnPolSell'); // + rule.sell.tiny
    clickPanelButton(panel.node, 'BtnPolReplenish'); // true
    clickPanelButton(panel.node, 'BtnPolBatch'); // 5
    clickPanelButton(panel.node, 'BtnPolReserve'); // 50
    clickPanelButton(panel.node, 'BtnPolInsuff'); // FREE

    clickPanelButton(panel.node, 'BtnPolSubmit');
    await waitForIdleController(bundle);
    panel.render(bundle.controller.getState());

    const liveAfter = bundle.controller.getState().policies!;
    assert.equal(liveAfter.overflow, 'SMART_SELL');
    assert.equal(liveAfter.replenish.enabled, true);
    assert.equal(liveAfter.replenish.batch, 5);
    assert.equal(liveAfter.replenish.reserveGold, '50');
    assert.equal(liveAfter.replenish.onInsufficient, 'FREE');
    // Crucial check: pre-existing custom retain rule MUST be preserved alongside rule.retain.newRecord!
    assert.equal(liveAfter.retain.some((r) => r.id === 'rule.retain.custom.keep_carp'), true);
    assert.equal(liveAfter.retain.some((r) => r.id === 'rule.retain.newRecord'), true);
    assert.equal(liveAfter.sell.some((r) => r.id === 'rule.sell.tiny'), true);
    assert.equal(panel.getSummarySnapshot().hasUnsavedChanges, false);

    panel.dispose();
    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('C-T05 (C-V05 SaveAndReportsPanel Offline Reports): empty state, read-only OfflineReport (no double reward), and revision-stable historical reading under STALE_REVISION retry', async () => {
    // 1. Real engine WITHOUT reports -> calm empty state
    {
      const emptyBundle = createIsolatedDevGameApplication({
        explicitDevAssembly: true,
        includeControlledReportFixture: false,
      });
      await emptyBundle.controller.initialize();
      const { root, ctx } = mountPanelHarness(emptyBundle);
      const panel = new SaveAndReportsPanel(ctx);
      root.addChild(panel.node);
      panel.render(emptyBundle.controller.getState());

      assert.equal(panel.getSummarySnapshot().reportCount, 0);
      assert.ok(readNodeLabel(panel.node, 'RepEmptyText').includes('暂无已完成离线报告'));
      assert.equal(getButtonInteractable(panel.node, 'BtnRepNext'), false);
      panel.dispose();
      emptyBundle.controller.destroy();
      emptyBundle.router.destroy();
    }

    // 2. Real engine WITH controlled persisted OfflineReport -> read-only display, repeated open NEVER alters gold
    {
      const repBundle = createIsolatedDevGameApplication({
        explicitDevAssembly: true,
        includeControlledReportFixture: true,
      });
      await repBundle.controller.initialize();
      const { root, dialog, ctx } = mountPanelHarness(repBundle);
      const panel = new SaveAndReportsPanel(ctx);
      root.addChild(panel.node);

      const goldBefore = repBundle.controller.getState().player!.gold;
      panel.render(repBundle.controller.getState());
      assert.equal(panel.getSummarySnapshot().reportCount, 1);
      assert.ok(readNodeLabel(panel.node, 'RepYieldLbl_0').includes('成功渔获：15 条'));
      assert.ok(readNodeLabel(panel.node, 'RepYieldLbl_2').includes(`当前实时余额：${goldBefore} 金`));

      clickPanelButton(panel.node, 'BtnRepInspectDetail');
      assert.equal(dialog.isVisible(), true);
      assert.ok(dialog.getSnapshot().body.includes('广告奖励锁值'));
      dialog.triggerConfirmForTest();

      panel.render(repBundle.controller.getState());
      assert.equal(repBundle.controller.getState().player!.gold, goldBefore, 'Viewing reports must NEVER alter player gold');
      panel.dispose();
      repBundle.controller.destroy();
      repBundle.router.destroy();
    }

    // 3. Controlled report pagination + revision-stable anchor under STALE_REVISION bounded retry
    {
      let staleTrigger = false;
      let rev = 1;
      const makeRep = (idx: number): OfflineReport => ({
        id: `rep.${idx + 1}`,
        sessionId: `sess.${idx + 1}`,
        startedAt: 1_700_000_000_000 + idx * 1000,
        endedAt: 1_700_003_600_000 + idx * 1000,
        deadline: 1_700_028_800_000,
        acc: {
          fishingMs: 120_000,
          pausedMs: 0,
          lostMs: 0,
          attempts: '5',
          completedAttempts: '5',
          successes: '4',
          failures: {
            STRENGTH: '0',
            HOOK: '1',
            LINE_PHYSICAL: '0',
            ROD_PHYSICAL: '0',
            LINE_OPERATION: '0',
            ROD_OPERATION: '0',
          },
          empty: '0',
          replacement: '0',
          xp: '100',
          levels: '1',
          goldIn: '40',
          goldOut: '0',
          newFishAutoSaleGold: '0',
          consumedBaitReferenceGold: '0',
          fishValueGold: '90',
          baitUsed: {},
          baitBought: {},
          baitOverflow: {},
          highlightArchiveIds: [],
          discoveryIds: [],
          achievementIds: [],
        },
        adEligibleGold: '40',
        adRewardGold: '20',
        claimExpiresAt: 1_700_090_000_000,
        adClaimed: false,
        configVersion: 'cfg.test',
      });
      const reports = Array.from({ length: 5 }, (_, i) => makeRep(i));
      const makeStubState = (currentRev: number) =>
        ({
          bindingMode: 'EXPLICIT_DEV_MOCK',
          bound: true,
          destroyed: false,
          initialized: true,
          runState: 'RUNNING',
          revision: String(currentRev),
          nextSeq: '1',
          persistence: { status: 'READY', identity: { generation: '1', epoch: 'ep' }, revision: String(currentRev) },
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
          reports,
          lastError: null,
          lastRecovery: null,
          lastNewGame: null,
        }) as unknown as ShellViewState;

      const stubCtrl = {
        getState: () => makeStubState(rev),
        queryReports: (req: PageRequest): Result<Page<OfflineReport>> => {
          const curPrefix = `rep_cur_r${rev}_`;
          if (req.cursor !== undefined) {
            if (!req.cursor.startsWith(curPrefix)) {
              return { ok: false, error: { code: 'STALE_REVISION', retryable: true } };
            }
          }
          if (req.cursor === `${curPrefix}3` && staleTrigger) {
            staleTrigger = false;
            rev += 1;
            return { ok: false, error: { code: 'STALE_REVISION', retryable: true } };
          }
          const start = req.cursor ? Number(req.cursor.slice(curPrefix.length)) : 0;
          const end = Math.min(reports.length, start + req.limit);
          return {
            ok: true,
            data: {
              items: reports.slice(start, end),
              revision: String(rev),
              total: reports.length,
              ...(end < reports.length ? { nextCursor: `${curPrefix}${end}` } : {}),
            },
          };
        },
      };

      const sRoot = new Node('ReportStubRoot');
      const sDialog = new ConfirmDialog(sRoot, 720, 1280, createMockUiAssets());
      const sPanel = new SaveAndReportsPanel({
        assets: createMockUiAssets(),
        controller: stubCtrl as unknown as FormalAppController,
        router: { navigate: () => true } as never,
        dialog: sDialog,
        artLoader: null,
      });
      sPanel.render(makeStubState(rev));
      assert.equal(sPanel.getSummarySnapshot().reportCount, 5);
      assert.equal(sPanel.getSummarySnapshot().selectedReportId, 'rep.1');
      clickPanelButton(sPanel.node, 'BtnRepNext');
      assert.equal(sPanel.getSummarySnapshot().selectedReportId, 'rep.4');
      clickPanelButton(sPanel.node, 'BtnRepNextItem');
      assert.equal(sPanel.getSummarySnapshot().selectedReportId, 'rep.5');
      clickPanelButton(sPanel.node, 'BtnRepPrevItem');
      assert.equal(sPanel.getSummarySnapshot().selectedReportId, 'rep.4');

      // Advance global revision AND trigger mid-scan STALE_REVISION -> bounded retry keeps reading position on rep.4!
      staleTrigger = true;
      rev += 1;
      sPanel.render(makeStubState(rev));
      assert.equal(sPanel.getSummarySnapshot().reportStaleResetCount, 0);
      assert.equal(sPanel.getSummarySnapshot().selectedReportId, 'rep.4');
      assert.equal(sPanel.getSummarySnapshot().reportSnapshotStatus, 'READY');
      assert.equal(sPanel.getSummarySnapshot().reportCount, 5);

      clickPanelButton(sPanel.node, 'BtnRepInspectDetail');
      assert.equal(sDialog.isVisible(), true);
      assert.ok(sDialog.getSnapshot().title.includes('rep.4'));
      sDialog.triggerConfirmForTest();
      assert.equal(sPanel.getSummarySnapshot().selectedReportId, 'rep.4');

      // Only an explicit user click on BtnRepFirst returns to page 1 (rep.1)
      clickPanelButton(sPanel.node, 'BtnRepFirst');
      assert.equal(sPanel.getSummarySnapshot().selectedReportId, 'rep.1');
      sPanel.dispose();
    }
  });

  it('C-T06 (C-V06 SaveAndReportsPanel Save Security): FROZEN standard recovery, TX_STATE_CORRUPT verbatim confirm & drift hide, two-step delete & startNewGame', async () => {
    // 1. Standard recovery from FROZEN -> READY + Delete cancel + Confirm -> DELETED -> explicit startNewGame
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    const { root, dialog, ctx } = mountPanelHarness(bundle);
    const panel = new SaveAndReportsPanel(ctx);
    root.addChild(panel.node);

    // Inject UNCERTAIN fault to freeze persistence legally
    bundle.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'DEV_TEST_FREEZE' });
    const unc = await bundle.controller.dispatchCommand({ type: 'START_FISHING' });
    assert.equal(unc.ok, false);
    panel.render(bundle.controller.getState());
    assert.equal(getButtonInteractable(panel.node, 'BtnSaveRecoverStd'), true);
    assert.equal(getButtonInteractable(panel.node, 'BtnSaveConfirmCorrupt'), false);

    clickPanelButton(panel.node, 'BtnSaveRecoverStd');
    await waitForIdleController(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().persistence.status, 'READY');
    assert.equal(getButtonInteractable(panel.node, 'BtnSaveRecoverStd'), false);

    // Two-step Delete: Cancel leaves READY and clears challenge
    clickPanelButton(panel.node, 'BtnSaveRequestDelete');
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(dialog.isVisible(), true);
    assert.ok(dialog.getSnapshot().title.includes('确认永久删除存档'));
    assert.equal(dialog.triggerCancelForTest(), true);
    await waitForIdleController(bundle);
    assert.equal(bundle.controller.getState().persistence.status, 'READY');
    assert.equal(bundle.controller.getState().activeDeleteChallenge, null);

    // Confirm Delete -> enters DELETED (never auto-creates), then click BtnSaveStartNewGame -> RUNNING + READY
    clickPanelButton(panel.node, 'BtnSaveRequestDelete');
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(dialog.triggerConfirmForTest(), true);
    await waitForIdleController(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().runState, 'DELETED');
    assert.equal(bundle.controller.getState().persistence.status, 'DELETED');
    assert.equal(getButtonInteractable(panel.node, 'BtnSaveStartNewGame'), true);

    clickPanelButton(panel.node, 'BtnSaveStartNewGame');
    await waitForIdleController(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().runState, 'RUNNING');
    assert.equal(bundle.controller.getState().persistence.status, 'READY');

    panel.dispose();
    bundle.controller.destroy();
    bundle.router.destroy();

    // 2. TX_STATE_CORRUPT verbatim confirmation + drift auto-hide
    const { config } = buildValidatedDevConfigPack();
    const validLoad = createPrebuiltDevValidLoad(config);
    const preview1 = createDevCorruptMarkerPreview({
      domain: 'dev.corrupt.c',
      epoch: validLoad.epoch,
      validRevision: validLoad.revision,
      token: 'tok-c-v1',
    });
    const preview2 = createDevCorruptMarkerPreview({
      domain: 'dev.corrupt.c',
      epoch: validLoad.epoch,
      validRevision: validLoad.revision,
      token: 'tok-c-v2',
    });
    const corruptBundle = createIsolatedDevGameApplication({
      explicitDevAssembly: true,
      storageDomain: 'dev.corrupt.c',
      initialLoad: {
        kind: 'FROZEN',
        reason: 'TX_STATE_CORRUPT',
        confirmedFloor: validLoad.revision,
        backup: { epoch: validLoad.epoch, revision: validLoad.revision },
        corruptMarkerPreview: preview1,
      },
    });
    corruptBundle.save.installCorruptMarkerPreview(preview1, validLoad.state as never);
    await corruptBundle.controller.initialize();
    const cHarness = mountPanelHarness(corruptBundle);
    const cPanel = new SaveAndReportsPanel(cHarness.ctx);
    cPanel.render(corruptBundle.controller.getState());

    assert.equal(getButtonInteractable(cPanel.node, 'BtnSaveRecoverStd'), false);
    assert.equal(getButtonInteractable(cPanel.node, 'BtnSaveConfirmCorrupt'), true);
    clickPanelButton(cPanel.node, 'BtnSaveConfirmCorrupt');
    assert.equal(cHarness.dialog.isVisible(), true);

    // Simulate concurrent preview drift -> SaveAndReportsPanel MUST auto-hide stale dialog!
    const driftedState: ShellViewState = {
      ...corruptBundle.controller.getState(),
      corruptMarkerPreview: preview2,
    };
    cPanel.render(driftedState);
    assert.equal(cHarness.dialog.isVisible(), false, 'Stale corrupt confirmation dialog MUST auto-hide on preview drift');

    // Re-open with valid preview1 and confirm recovery -> READY
    cPanel.render(corruptBundle.controller.getState());
    clickPanelButton(cPanel.node, 'BtnSaveConfirmCorrupt');
    assert.equal(cHarness.dialog.isVisible(), true);
    assert.equal(cHarness.dialog.triggerConfirmForTest(), true);
    await waitForIdleController(corruptBundle);
    cPanel.render(corruptBundle.controller.getState());
    assert.equal(corruptBundle.controller.getState().runState, 'RUNNING');
    assert.equal(corruptBundle.controller.getState().persistence.status, 'READY');

    cPanel.dispose();
    corruptBundle.controller.destroy();
    corruptBundle.router.destroy();
  });

  it('C-T07 (C-V07 AdsPanel & C-V08 Isolation): BE-010 disabled states, non-blocking beginner tips, FakeAd protocol handoff without reward, & zero forbidden tokens', async () => {
    // 1. Default BE-010 paused state -> all 5 ad buttons disabled + beginner tips modal read-only
    const bundle = createIsolatedDevGameApplication({
      explicitDevAssembly: true,
      enableFakeAdCoordinator: false,
    });
    await bundle.controller.initialize();
    const { root, dialog, ctx } = mountPanelHarness(bundle);
    const panel = new AdsPanel(ctx);
    root.addChild(panel.node);
    panel.render(bundle.controller.getState());

    for (const btnName of ['BtnAdSpeed', 'BtnAdExt', 'BtnAdReset', 'BtnAdGold', 'BtnAdBait']) {
      assert.equal(getButtonInteractable(panel.node, btnName), false, `${btnName} must remain disabled while BE-010 paused`);
    }
    assert.deepEqual(panel.getSummarySnapshot().availableKinds, []);

    const goldBeforeTips = bundle.controller.getState().player!.gold;
    clickPanelButton(panel.node, 'BtnGuideTips');
    assert.equal(dialog.isVisible(), true);
    assert.ok(dialog.getSnapshot().title.includes('垂钓小贴士'));
    dialog.triggerConfirmForTest();
    assert.equal(bundle.controller.getState().player!.gold, goldBeforeTips);

    panel.dispose();
    bundle.controller.destroy();
    bundle.router.destroy();

    // 2. Isolated FakeAdCoordinator enabled -> tests BEGIN_AD protocol handoff ONLY (never grants rewards)
    const adBundle = createIsolatedDevGameApplication({
      explicitDevAssembly: true,
      includeControlledReportFixture: true,
      enableFakeAdCoordinator: true,
    });
    await adBundle.controller.initialize();
    const adH = mountPanelHarness(adBundle);
    const adPanel = new AdsPanel(adH.ctx);
    adPanel.render(adBundle.controller.getState());
    assert.equal(getButtonInteractable(adPanel.node, 'BtnAdSpeed'), true);
    const goldBeforeAd = adBundle.controller.getState().player!.gold;
    clickPanelButton(adPanel.node, 'BtnAdSpeed');
    await waitForIdleController(adBundle);
    adPanel.render(adBundle.controller.getState());
    assert.equal(adBundle.controller.getState().lastCommand?.commandType, 'BEGIN_AD');
    assert.equal(adBundle.controller.getState().lastCommand?.ok, true);
    assert.equal(adBundle.controller.getState().player!.gold, goldBeforeAd);
    assert.equal(adBundle.controller.getState().player!.speedUntil, 0);

    adPanel.dispose();
    adBundle.controller.destroy();
    adBundle.router.destroy();

    // 3. Zero forbidden dev/hidden tokens in all 6 Checkpoint C panel files
    const cFiles = [
      'apps/game-client/assets/scripts/ui/panels/AquariumPanel.ts',
      'apps/game-client/assets/scripts/ui/panels/CollectionPanel.ts',
      'apps/game-client/assets/scripts/ui/panels/StatsPanel.ts',
      'apps/game-client/assets/scripts/ui/panels/PoliciesPanel.ts',
      'apps/game-client/assets/scripts/ui/panels/SaveAndReportsPanel.ts',
      'apps/game-client/assets/scripts/ui/panels/AdsPanel.ts',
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
    for (const rel of cFiles) {
      const raw = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
      const code = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      for (const token of forbidden) {
        assert.equal(code.includes(token), false, `${rel} must not contain forbidden token "${token}"`);
      }
    }
  });
});
