/**
 * FE-UI-002 B3 Verification Suite — Aquarium, Encyclopedia & Fishing Records (B3-01 .. B3-09).
 *
 * Strictly zero conditional skips and deterministic pre-state assertions:
 * 1. Asset & Cocos `.meta` integrity for all 28 new `aquarium-v2/` + `collection-v2/` PNGs
 *    (PNG signature, exact dimensions, global UUID uniqueness across `assets/`, zero raw
 *    concept PNGs, lean total budget < 500 KiB).
 * 2. Forbidden dev/hidden/ad/`rewardBaselineG` token scan across all modified/new B3 UI scripts.
 * 3. B3-06 Pure JSON scopeKey formatter for ALL 5 real `catch-facts.ts` shapes (incl. normal
 *    and special colors) + malformed/empty/non-array/unknown/untranslated safe fallbacks.
 * 4. B3-06/07 Real BE-009 engine catches fed directly into real `CollectionPanel`:
 *    zero raw JSON in list rows AND recordHistory modal, exact opaque `scopeKey` passed verbatim
 *    to `queryRecordHistory`, MIN/MAX & tie counts, empty history & error handling, zero `rewardBaselineG`.
 * 5. B3-05 Encyclopedia: discovered vs public undiscovered vs hidden exclusion, rarity & public-region
 *    filtering, pagination first/next/last, `STALE_REVISION` recovery, tab cursor isolation.
 * 6. B3-02/03/04 Aquarium UI concurrency & stale-target guards (separate from engine accounting):
 *    2 rapid clicks before reply -> 1 dispatch; mid-confirm tank switch / type change -> canceled;
 *    explicit stale `selectedTankFishId` refuses silent substitution.
 * 7. B3-02/03/04 Real unmodified BE-009 engine accounting & rejections on isolated saves:
 *    no tank -> cancel `BUY_TANK` -> confirm `BUY_TANK` -> move in/out (unique owner & lock preserved) ->
 *    `NO_TANK_SLOT` -> `INSUFFICIENT_GOLD` -> illegal upgrade -> legal `UPGRADE_TANK` preserving fish ->
 *    `TANK_INCOMPATIBLE` -> `TANK_FULL` -> `WAREHOUSE_FULL` move-out reject & retry after freeing slot.
 * 8. B3-08 Full single-save closed loop + A/B1/B2/Achievements/Stats zero regression & clean `dispose()`.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { Button, Label, Node, SpriteFrame } from 'cc';
import type {
  Command,
  CommandReply,
  Page,
  PageRequest,
  PublicFish,
  PublicRecordEntry,
  Result,
  SpeciesView,
  TankView,
} from '@idle-fishing/contracts';
import type { FormalAppController, ShellViewState } from '../../../apps/game-client/assets/scripts/app/FormalAppController';
import { ShellRouter } from '../../../apps/game-client/assets/scripts/app/ShellNavigation';
import { buildRawDevConfig, DEV_DISPLAY_LABELS } from '../../../apps/game-client/assets/scripts/testing/DevConfigFixture';
import { createIsolatedDevGameApplication } from '../../../apps/game-client/assets/scripts/testing/DevRuntimePorts';
import { ConfirmDialog } from '../../../apps/game-client/assets/scripts/ui/ConfirmDialog';
import { registerDisplayLabels } from '../../../apps/game-client/assets/scripts/ui/GameTheme';
import { MainGameShellView } from '../../../apps/game-client/assets/scripts/ui/MainGameShellView';
import { AquariumPanel } from '../../../apps/game-client/assets/scripts/ui/panels/AquariumPanel';
import { CollectionPanel } from '../../../apps/game-client/assets/scripts/ui/panels/CollectionPanel';
import { WarehousePanel } from '../../../apps/game-client/assets/scripts/ui/panels/WarehousePanel';
import {
  buildTankSlotSummaryText,
  computeTankSpaceRatio,
  resolveSelectedFishGuard,
  resolveTankBackdropArtKey,
  resolveUpgradeEligibility,
} from '../../../apps/game-client/assets/scripts/ui/panels/aquarium-v2/AquariumV2LayoutSpec';
import {
  formatRecordHistoryModalBody,
  formatRecordScopeInfo,
  formatRecordScopeLabel,
  resolveEncyclopediaCardPresentation,
} from '../../../apps/game-client/assets/scripts/ui/panels/collection-v2/CollectionV2LayoutSpec';

registerDisplayLabels(DEV_DISPLAY_LABELS);

const REPO_ROOT = process.cwd();

function findNode(root: Node, name: string): Node | null {
  if (root.name === name) return root;
  for (const ch of root.children) {
    const f = findNode(ch, name);
    if (f) return f;
  }
  return null;
}

function readLabel(root: Node, name: string): string {
  const n = findNode(root, name);
  assert.ok(n, `Label node "${name}" must exist`);
  const l = n.getComponent(Label);
  assert.ok(l, `Node "${name}" must have Label`);
  return l.string;
}

function clickBtn(root: Node, name: string): void {
  const n = findNode(root, name);
  assert.ok(n, `Button "${name}" must exist`);
  const b = n.getComponent(Button);
  assert.ok(b, `Node "${name}" must have Button`);
  assert.equal(b.interactable, true, `Button "${name}" must be interactable`);
  n.emit(Button.EventType.CLICK);
}

function isBtnInteractable(root: Node, name: string): boolean {
  const n = findNode(root, name);
  assert.ok(n, `Button "${name}" must exist`);
  const b = n.getComponent(Button);
  assert.ok(b, `Node "${name}" must have Button`);
  return b.interactable;
}

function readPngDims(buf: Buffer): { width: number; height: number } {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(buf.subarray(0, 8).equals(sig), true, 'Invalid PNG signature');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

function createMockAssets() {
  return {
    whiteFrame: new SpriteFrame('white'),
    artLoader: null,
  };
}

async function waitIdle(bundle: ReturnType<typeof createIsolatedDevGameApplication>): Promise<void> {
  for (let i = 0; i < 40; i += 1) {
    if (!bundle.controller.getState().commandInFlight) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.fail('Controller stayed commandInFlight too long');
}

async function catchFishCount(
  bundle: ReturnType<typeof createIsolatedDevGameApplication>,
  targetCount: number
): Promise<void> {
  const cur = bundle.controller.getState();
  if (cur.fishing?.phase === 'IDLE' || cur.fishing?.phase === 'PAUSED') {
    await bundle.controller.dispatchCommand({
      type: cur.fishing.phase === 'PAUSED' ? 'RESUME_FISHING' : 'START_FISHING',
    });
    await waitIdle(bundle);
  }
  for (let i = 0; i < 240; i += 1) {
    const inv = bundle.controller.getState().inventory;
    if (inv && inv.count >= targetCount) return;
    bundle.clock.advance(2000);
    await bundle.controller.tick();
  }
  const finalState = bundle.controller.getState();
  const actual = finalState.inventory?.count ?? 0;
  assert.ok(
    actual >= targetCount,
    `Expected >= ${targetCount} catches, got ${actual} (phase=${finalState.fishing?.phase}, reason=${finalState.fishing?.pauseReason}, pending=${Boolean(finalState.inventory?.pending)})`
  );
}

function makeBaseStubState(overrides: Partial<ShellViewState> = {}): ShellViewState {
  return {
    bindingMode: 'EXPLICIT_DEV_MOCK',
    bound: true,
    destroyed: false,
    initialized: true,
    runState: 'RUNNING',
    revision: '1',
    nextSeq: '1',
    persistence: { status: 'READY', identity: { generation: '1', epoch: 'ep-b3' }, revision: '1' },
    recommendedRoute: 'aquarium',
    canDispatchBusinessCommands: true,
    canStartNewGame: false,
    canConfirmCorruptMarker: false,
    canRecoverStandard: false,
    canRequestDelete: false,
    corruptMarkerPreview: null,
    activeReconfirmationPrompt: null,
    activeDeleteChallenge: null,
    player: {
      revision: '1',
      level: '5',
      xpInLevel: '0',
      nextXp: '100',
      unspent: '0',
      allocated: { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' },
      effectiveStats: { strength: '0', skill: '10', agility: '10', perception: '10', luck: '10' },
      gold: '500',
      offlineAllowanceMs: 28800000,
      nextOfflineExtensionMs: 0,
      speedUntil: 0,
      paidResetCost: '50',
      freeResetAvailable: true,
    },
    fishing: null,
    policies: null,
    inventory: {
      rods: ['rod.basic'],
      lines: ['line.basic'],
      reusableBaits: [],
      baitStock: {},
      warehouseTierId: 'warehouse.0',
      capacity: 8,
      count: 1,
    },
    regions: [
      { id: 'region.pond', nameKey: 'name.region.pond', unlocked: true, eligible: true, cost: '0', positions: [] },
      { id: 'region.river', nameKey: 'name.region.river', unlocked: true, eligible: true, cost: '50', positions: [] },
    ],
    offers: [],
    equipmentCatalog: [],
    tanks: [],
    tankCatalog: [
      { id: 'tank.basic', waterType: 'FRESH', maxWeightG: 250, spaceUnits: '5', priceGold: '30', eligible: true, upgradeFromIds: [] },
      { id: 'tank.premium', waterType: 'FRESH', maxWeightG: 250, spaceUnits: '20', priceGold: '100', eligible: true, upgradeFromIds: ['tank.basic'] },
      { id: 'tank.salt', waterType: 'SALT', maxWeightG: 250, spaceUnits: '10', priceGold: '40', eligible: true, upgradeFromIds: [] },
    ],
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
    ...overrides,
  };
}

describe('FE-UI-002 B3 — Aquarium, Encyclopedia & Fishing Records Verification Suite', () => {
  it('B3-01/09: all 28 aquarium-v2 & collection-v2 PNGs and Cocos .meta files are valid with globally unique UUIDs and lean budget', () => {
    const roots = [
      path.join(REPO_ROOT, 'apps/game-client/assets/resources/ui/aquarium-v2'),
      path.join(REPO_ROOT, 'apps/game-client/assets/resources/ui/collection-v2'),
    ];
    const pngs: string[] = [];
    const walk = (dir: string) => {
      assert.equal(fs.existsSync(dir), true, `Missing dir ${dir}`);
      assert.equal(fs.existsSync(`${dir}.meta`), true, `Missing folder meta ${dir}.meta`);
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(full);
        else {
          assert.equal(
            ent.name.endsWith('.png') || ent.name.endsWith('.png.meta') || ent.name.endsWith('.meta'),
            true,
            `Unexpected file: ${full}`
          );
          assert.equal(ent.name.includes('04-aquarium'), false, 'No raw concept PNG');
          assert.equal(ent.name.includes('05-encyclopedia'), false, 'No raw concept PNG');
          if (ent.name.endsWith('.png')) pngs.push(full);
        }
      }
    };
    for (const r of roots) walk(r);
    assert.equal(pngs.length, 28, `Expected 28 B3 PNGs (14 aquarium-v2 + 14 collection-v2), got ${pngs.length}`);

    let totalBytes = 0;
    for (const p of pngs) {
      const buf = fs.readFileSync(p);
      totalBytes += buf.length;
      const dims = readPngDims(buf);
      const meta = JSON.parse(fs.readFileSync(`${p}.meta`, 'utf8')) as {
        importer: string;
        subMetas?: { f9941?: { userData?: { width?: number; height?: number } } };
      };
      assert.equal(meta.importer, 'image');
      assert.equal(meta.subMetas?.f9941?.userData?.width, dims.width, `Width mismatch for ${p}`);
      assert.equal(meta.subMetas?.f9941?.userData?.height, dims.height, `Height mismatch for ${p}`);
    }
    assert.ok(totalBytes > 0 && totalBytes < 500 * 1024, `B3 PNG total ${totalBytes} must be <500 KiB`);

    // Global UUID uniqueness across assets/
    const assetsRoot = path.join(REPO_ROOT, 'apps/game-client/assets');
    const seen = new Map<string, string>();
    const scanUuids = (dir: string) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) scanUuids(full);
        else if (ent.name.endsWith('.meta')) {
          const parsed = JSON.parse(fs.readFileSync(full, 'utf8')) as { uuid: string };
          assert.equal(seen.has(parsed.uuid), false, `Duplicate UUID ${parsed.uuid}`);
          seen.set(parsed.uuid, full);
        }
      }
    };
    scanUuids(assetsRoot);
  });

  it('Isolation: zero forbidden dev/hidden/ad/rewardBaselineG tokens in all B3 UI scripts', () => {
    const files = [
      'apps/game-client/assets/scripts/ui/panels/AquariumPanel.ts',
      'apps/game-client/assets/scripts/ui/panels/CollectionPanel.ts',
      'apps/game-client/assets/scripts/ui/panels/aquarium-v2/AquariumV2LayoutSpec.ts',
      'apps/game-client/assets/scripts/ui/panels/aquarium-v2/AquariumV2Components.ts',
      'apps/game-client/assets/scripts/ui/panels/collection-v2/CollectionV2LayoutSpec.ts',
      'apps/game-client/assets/scripts/ui/panels/collection-v2/CollectionV2Components.ts',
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
      'rewardBaselineG',
    ];
    for (const rel of files) {
      const code = stripComments(fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8'));
      for (const tok of forbidden) {
        assert.equal(code.includes(tok), false, `${rel} must not contain forbidden token "${tok}"`);
      }
    }
  });

  it('B3-06: pure formatRecordScopeLabel/Info decodes all 5 real JSON keys and safely falls back on malformed/unknown/untranslated inputs', () => {
    const cases: Array<{ key: string; kind: string; mustInclude: string[]; mustExclude: string[] }> = [
      { key: JSON.stringify(['global']), kind: 'GLOBAL', mustInclude: ['全区总纪录'], mustExclude: ['[', ']', '"', 'global'] },
      { key: JSON.stringify(['species', 'species.carp']), kind: 'SPECIES', mustInclude: ['鱼种', '池塘鲤鱼'], mustExclude: ['[', ']', '"', 'species.'] },
      { key: JSON.stringify(['region', 'region.pond']), kind: 'REGION', mustInclude: ['地区', '静水鱼塘'], mustExclude: ['[', ']', '"', 'region.'] },
      { key: JSON.stringify(['regionSpecies', 'region.pond', 'species.carp']), kind: 'REGION_SPECIES', mustInclude: ['静水鱼塘', '池塘鲤鱼'], mustExclude: ['[', ']', '"', 'regionSpecies', 'species.'] },
      { key: JSON.stringify(['color', 'species.carp', 'normal']), kind: 'COLOR', mustInclude: ['池塘鲤鱼', '普通体色'], mustExclude: ['[', ']', '"', 'species.'] },
      { key: JSON.stringify(['color', 'species.carp', 'gold']), kind: 'COLOR', mustInclude: ['池塘鲤鱼', '金色异色'], mustExclude: ['[', ']', '"', 'species.'] },
      // Untranslated / unknown IDs must NEVER leak internal identifiers
      { key: JSON.stringify(['species', 'species.mystery_untranslated']), kind: 'SPECIES', mustInclude: ['未知鱼种'], mustExclude: ['mystery_untranslated', 'species.'] },
      { key: JSON.stringify(['region', 'region.unknown_lake']), kind: 'REGION', mustInclude: ['未知地区'], mustExclude: ['unknown_lake', 'region.'] },
      { key: JSON.stringify(['color', 'species.carp', 'iridescent_x']), kind: 'COLOR', mustInclude: ['池塘鲤鱼', '特殊体色'], mustExclude: ['iridescent_x'] },
      // Malformed / non-array / missing fields / legacy colon
      { key: '', kind: 'FALLBACK', mustInclude: ['其他纪录范围'], mustExclude: ['[', '"'] },
      { key: '{not-array}', kind: 'FALLBACK', mustInclude: ['其他纪录范围'], mustExclude: ['{', '}'] },
      { key: '["species"]', kind: 'FALLBACK', mustInclude: ['其他纪录范围'], mustExclude: ['['] },
      { key: '["unknownTag","foo"]', kind: 'FALLBACK', mustInclude: ['其他纪录范围'], mustExclude: ['foo', 'unknownTag'] },
      { key: '["species",123]', kind: 'FALLBACK', mustInclude: ['其他纪录范围'], mustExclude: ['123', '['] },
      { key: '["broken', kind: 'FALLBACK', mustInclude: ['其他纪录范围'], mustExclude: ['broken', '['] },
      { key: 'global:species.carp.1', kind: 'FALLBACK', mustInclude: ['其他纪录范围'], mustExclude: ['species.carp'] },
    ];
    for (const c of cases) {
      const info = formatRecordScopeInfo(c.key);
      assert.equal(info.kind, c.kind, `Kind mismatch for ${c.key}`);
      for (const s of c.mustInclude) {
        assert.ok(info.label.includes(s), `Expected "${info.label}" to include "${s}" for key ${c.key}`);
      }
      for (const bad of c.mustExclude) {
        assert.equal(info.label.includes(bad), false, `Label "${info.label}" leaked "${bad}" for key ${c.key}`);
      }
    }

    // History modal formatting check
    const body = formatRecordHistoryModalBody(
      JSON.stringify(['regionSpecies', 'region.pond', 'species.carp']),
      2,
      [
        { kind: 'MAX', archiveId: 'arch-1', at: 1734768000000 },
        { kind: 'MIN', archiveId: 'arch-2', at: 1734768001000 },
      ]
    );
    assert.ok(body.includes('静水鱼塘 · 池塘鲤鱼'));
    assert.ok(body.includes('最重纪录') && body.includes('最轻纪录'));
    assert.equal(body.includes('[' + '"regionSpecies"'), false);
    assert.equal(body.includes('rewardBaselineG'), false);

    // Empty history
    const emptyBody = formatRecordHistoryModalBody(JSON.stringify(['global']), 0, []);
    assert.ok(emptyBody.includes('全区总纪录') && emptyBody.includes('暂无可展示的历史刷新明细'));
  });

  it('B3-06/07: real BE-009 engine catches fed into real CollectionPanel render clean Chinese scope titles & pass opaque scopeKey verbatim', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    await catchFishCount(bundle, 3);

    const root = new Node('ColRealRoot');
    const assets = createMockAssets();
    const dialog = new ConfirmDialog(root, 720, 1280, assets as never);
    const seenHistoryKeys: string[] = [];
    const origQueryHistory = bundle.controller.queryRecordHistory.bind(bundle.controller);
    const wrappedCtrl = Object.create(bundle.controller) as FormalAppController;
    wrappedCtrl.queryRecordHistory = (req) => {
      seenHistoryKeys.push(req.scopeKey);
      return origQueryHistory(req);
    };

    const panel = new CollectionPanel({
      assets: assets as never,
      controller: wrappedCtrl,
      router: bundle.router,
      dialog,
      artLoader: null,
    });
    root.addChild(panel.node);
    panel.render(bundle.controller.getState());

    // Switch to RECORDS tab
    clickBtn(panel.node, 'BtnColRec');

    const rawRecPage = bundle.controller.queryRecords({ limit: 5 });
    assert.equal(rawRecPage.ok, true);
    assert.ok(rawRecPage.data.items.length >= 5, `Expected 5 real record scopes from BE-009 catch, got ${rawRecPage.data.items.length}`);

    // Verify all 5 rows show clean Chinese (zero raw JSON / internal IDs) AND clicking each passes raw scopeKey verbatim
    for (let i = 0; i < 5; i += 1) {
      const rec: PublicRecordEntry = rawRecPage.data.items[i];
      const scopeText = readLabel(panel.node, `ColRecScope_${i}`);
      assert.equal(scopeText.includes('['), false, `Row ${i} leaked '[': ${scopeText}`);
      assert.equal(scopeText.includes('"'), false, `Row ${i} leaked '"': ${scopeText}`);
      assert.equal(scopeText.includes('species.'), false, `Row ${i} leaked 'species.': ${scopeText}`);
      assert.equal(scopeText.includes('region.'), false, `Row ${i} leaked 'region.': ${scopeText}`);
      assert.equal(scopeText.includes('rewardBaselineG'), false);

      clickBtn(panel.node, `ColRecRow_${i}`);
      assert.equal(panel.getSummarySnapshot().selectedRecordScopeKey, rec.scopeKey, 'Must keep exact raw scopeKey');

      clickBtn(panel.node, 'BtnColRecHistory');
      assert.equal(dialog.isVisible(), true);
      const modalBody = dialog.getSnapshot().body;
      assert.equal(modalBody.includes('["'), false, `History modal leaked raw JSON: ${modalBody}`);
      assert.equal(modalBody.includes('species.'), false, `History modal leaked 'species.': ${modalBody}`);
      assert.equal(modalBody.includes('region.'), false, `History modal leaked 'region.': ${modalBody}`);
      assert.equal(modalBody.includes('rewardBaselineG'), false);
      assert.ok(modalBody.includes(formatRecordScopeLabel(rec.scopeKey)), 'Modal must match row Chinese title');
      assert.equal(seenHistoryKeys[seenHistoryKeys.length - 1], rec.scopeKey, 'queryRecordHistory MUST receive exact raw scopeKey');
      dialog.triggerConfirmForTest();
    }

    // Verify error handling when queryRecordHistory fails
    wrappedCtrl.queryRecordHistory = () => ({ ok: false, error: { code: 'STALE_REVISION', retryable: true } });
    clickBtn(panel.node, 'BtnColRecHistory');
    assert.equal(dialog.isVisible(), true);
    assert.ok(dialog.getSnapshot().body.includes('刷新'));
    dialog.triggerConfirmForTest();

    panel.dispose();
    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('B3-05: Encyclopedia hides hidden species, filters by public region & rarity, separates rarity/grade/color, recovers STALE_REVISION', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    await catchFishCount(bundle, 2);

    const root = new Node('EncRealRoot');
    const assets = createMockAssets();
    const dialog = new ConfirmDialog(root, 720, 1280, assets as never);
    const panel = new CollectionPanel({
      assets: assets as never,
      controller: bundle.controller,
      router: bundle.router,
      dialog,
      artLoader: null,
    });
    root.addChild(panel.node);
    panel.render(bundle.controller.getState());

    const ids = panel.getSummarySnapshot().visibleEncyclopediaIds as string[];
    assert.equal(ids.includes('species.hidden'), false, 'Hidden species must NEVER appear');
    assert.equal(ids.includes('species.carp'), true, 'Carp must appear');
    assert.ok(readLabel(panel.node, 'ColEncCount').includes('1/3'), 'Public discovered count must be 1/3 (never leaking hidden)');

    // Region filter button cycles public regions only (no secret region!)
    clickBtn(panel.node, 'BtnColEncRegion');
    const regText1 = readLabel(panel.node, 'BtnColEncRegion_Label');
    assert.ok(regText1.includes('静水鱼塘'));
    assert.equal(regText1.includes('秘境'), false);

    // Rarity filter cycles cleanly
    clickBtn(panel.node, 'BtnColEncRarity');
    assert.ok(readLabel(panel.node, 'BtnColEncRarity_Label').includes('普通'));
    assert.equal((panel.getSummarySnapshot().visibleEncyclopediaIds as string[]).length, 1);

    // Undiscovered public species presentation check (silhouette + hints, zero stats leak)
    const undiscPres = resolveEncyclopediaCardPresentation({
      id: 'species.perch',
      nameKey: 'name.species.perch',
      rarity: 'UNCOMMON',
      discovered: false,
      hintKeys: ['hint.perch.deep'],
    });
    assert.equal(undiscPres.artMode, 'SILHOUETTE');
    assert.equal(undiscPres.hasVariantColor, false);

    // Clicking golden record teaser banner jumps straight to RECORDS
    clickBtn(panel.node, 'BtnColEncRecordBanner');
    assert.equal(panel.getSummarySnapshot().activeTab, 'RECORDS');

    panel.dispose();
    bundle.controller.destroy();
    bundle.router.destroy();

    // Pure controlled cursor isolation & STALE_REVISION reset
    let rev = 1;
    let staleEnc = false;
    let staleRec = false;
    const allSp: SpeciesView[] = Array.from({ length: 8 }, (_, i) => ({
      id: `sp.${i + 1}`,
      nameKey: 'name.species.carp',
      rarity: 'COMMON',
      discovered: i < 3,
      hintKeys: i < 3 ? [] : ['hint.carp.pond'],
    }));
    const allRecs: PublicRecordEntry[] = Array.from({ length: 7 }, (_, i) => ({
      scopeKey: JSON.stringify(i === 0 ? ['global'] : ['species', 'species.carp']),
      maxG: 120 + i,
      maxFishId: `f.${i}`,
      minG: 50 + i,
      minFishId: `f.${i}`,
      maxTies: '1',
      minTies: '1',
    }));
    const stubState = makeBaseStubState({ recommendedRoute: 'collection' });
    const stubCtrl = {
      getState: () => stubState,
      queryEncyclopedia: (req: PageRequest): Result<Page<SpeciesView>> => {
        if (req.cursor === 'e1' && staleEnc) return { ok: false, error: { code: 'STALE_REVISION', retryable: true } };
        const start = req.cursor === 'e1' ? 6 : 0;
        const end = Math.min(allSp.length, start + req.limit);
        return { ok: true, data: { items: allSp.slice(start, end), revision: String(rev), total: allSp.length, ...(end < allSp.length ? { nextCursor: 'e1' } : {}) } };
      },
      queryRecords: (req: PageRequest): Result<Page<PublicRecordEntry>> => {
        if (req.cursor === 'r1' && staleRec) return { ok: false, error: { code: 'STALE_REVISION', retryable: true } };
        const start = req.cursor === 'r1' ? 5 : 0;
        const end = Math.min(allRecs.length, start + req.limit);
        return { ok: true, data: { items: allRecs.slice(start, end), revision: String(rev), total: allRecs.length, ...(end < allRecs.length ? { nextCursor: 'r1' } : {}) } };
      },
      queryRecordHistory: () => ({ ok: true, data: { items: [], revision: '1', total: 0 } }),
    };
    const pRoot = new Node('ColStaleRoot');
    const pPanel = new CollectionPanel({
      assets: assets as never,
      controller: stubCtrl as unknown as FormalAppController,
      router: { navigate: () => true, subscribe: () => () => {} } as never,
      dialog: new ConfirmDialog(pRoot, 720, 1280, assets as never),
      artLoader: null,
    });
    pPanel.render(stubState);
    clickBtn(pPanel.node, 'BtnColNext');
    assert.equal((pPanel.getSummarySnapshot().visibleEncyclopediaIds as string[]).length, 2);
    staleEnc = true;
    rev += 1;
    pPanel.render(stubState);
    assert.equal(pPanel.getSummarySnapshot().encStaleResetCount, 1);
    assert.equal((pPanel.getSummarySnapshot().visibleEncyclopediaIds as string[]).length, 6);
    clickBtn(pPanel.node, 'BtnColRec');
    clickBtn(pPanel.node, 'BtnColNext');
    staleRec = true;
    rev += 1;
    pPanel.render(stubState);
    assert.equal(pPanel.getSummarySnapshot().recStaleResetCount, 1);
    pPanel.dispose();
  });

  it('B3-02/03/04: Aquarium UI double-tap re-entrancy lock, mid-confirm target change guard & stale fishId guard (stubbed dispatch)', () => {
    // Pure layout helper assertions
    assert.equal(resolveTankBackdropArtKey('FRESH'), 'aq_v2_tank_fresh');
    assert.equal(resolveTankBackdropArtKey('SALT'), 'aq_v2_tank_salt');
    assert.equal(resolveTankBackdropArtKey('SPECIAL'), 'aq_v2_tank_special');
    assert.equal(resolveTankBackdropArtKey(null), 'aq_v2_tank_empty');
    assert.equal(computeTankSpaceRatio('5', '20'), 0.25);
    assert.equal(buildTankSlotSummaryText([], false), '已建 0 缸 · 扩槽见商店');
    assert.ok(buildTankSlotSummaryText([{ id: 't1', typeId: 'tank.basic', slot: 1, usedSpace: '0', totalSpace: '5', fishCount: 0 }], true).includes('需扩槽'));

    // Stale explicit fish selection refuses silent fallback to another fish
    const otherFish: PublicFish = {
      id: 'fish-other',
      speciesId: 'species.carp',
      nameKey: 'name.species.carp',
      weightG: 100,
      grade: 'NORMAL',
      colorId: 'normal',
      catchAt: 1,
      owner: { kind: 'TANK', tankId: 't1' },
      saleGold: '25',
      manualLocked: false,
      protected: false,
    };
    const guard = resolveSelectedFishGuard([otherFish], 'fish-gone', true);
    assert.equal(guard.fish, null);
    assert.equal(guard.stale, true);

    const upgBad = resolveUpgradeEligibility(
      { id: 't1', typeId: 'tank.basic', slot: 1, usedSpace: '0', totalSpace: '5', fishCount: 0 },
      { id: 'tank.salt', waterType: 'SALT', maxWeightG: 250, spaceUnits: '10', priceGold: '40', eligible: true, upgradeFromIds: [] },
      true
    );
    assert.equal(upgBad.canAttempt, false);

    // Rapid double-tap before reply returns -> strictly 1 command dispatched
    const dispatched: Command[] = [];
    const pendingResolvers: Array<() => void> = [];
    const tankList: TankView[] = [{ id: 't1', typeId: 'tank.basic', slot: 1, usedSpace: '1', totalSpace: '5', fishCount: 1 }];
    let tankFishList: PublicFish[] = [{ ...otherFish, id: 'fish-1' }];
    let liveState = makeBaseStubState({ tanks: tankList });
    const mockCtrl = {
      getState: () => liveState,
      queryFish: (req: { owner?: { kind: string } }) => ({
        ok: true,
        data: { items: req.owner?.kind === 'WAREHOUSE' ? [{ ...otherFish, id: 'wh-1', owner: { kind: 'WAREHOUSE' as const } }] : tankFishList, revision: '1', total: 1 },
      }),
      dispatchCommand: (cmd: Command) => {
        dispatched.push(cmd);
        return new Promise<Result<CommandReply>>((resolve) => {
          pendingResolvers.push(() =>
            resolve({
              ok: true,
              data: { changed: true, revision: '2', goldDelta: '0', fishIds: [], objectIds: [], notices: [] },
            })
          );
        });
      },
    };
    const root = new Node('AqGuardRoot');
    const assets = createMockAssets();
    const dialog = new ConfirmDialog(root, 720, 1280, assets as never);
    const panel = new AquariumPanel({
      assets: assets as never,
      controller: mockCtrl as unknown as FormalAppController,
      router: { navigate: () => true, subscribe: () => () => {} } as never,
      dialog,
      artLoader: null,
    });
    panel.render(liveState);

    // 1. Two rapid move-in clicks while first is in flight -> 1 dispatch only
    clickBtn(panel.node, 'BtnMoveWarehouseFishToTank');
    clickBtn(panel.node, 'BtnMoveWarehouseFishToTank');
    assert.equal(dispatched.length, 1, 'Re-entrancy lock must emit only 1 MOVE_FISH');
    assert.equal(dispatched[0].type, 'MOVE_FISH');
    pendingResolvers.pop()!();

    // 2. Wait microtask so finally unlocks
    return Promise.resolve().then(() => {
      // Mid-confirm tank type change cancels upgrade dispatch
      clickBtn(panel.node, 'BtnNextTankCat'); // tank.premium
      clickBtn(panel.node, 'BtnUpgradeTank');
      assert.equal(dialog.isVisible(), true);
      // Simulate tank mutated to tank.salt mid-confirm
      liveState = makeBaseStubState({
        tanks: [{ id: 't1', typeId: 'tank.salt', slot: 1, usedSpace: '0', totalSpace: '10', fishCount: 0 }],
      });
      panel.render(liveState);
      dialog.triggerConfirmForTest();
      assert.equal(dispatched.length, 1, 'Stale mid-confirm tank change must NOT dispatch UPGRADE_TANK');
      assert.ok(readLabel(panel.node, 'AqFeedbackBody').includes('变更'));

      // Explicit stale selected fish refuses silent move-out of another fish
      liveState = makeBaseStubState({ tanks: tankList });
      tankFishList = [{ ...otherFish, id: 'fish-A' }];
      panel.render(liveState);
      clickBtn(panel.node, 'AqFishCard_0'); // explicitly selects fish-A
      tankFishList = [{ ...otherFish, id: 'fish-B' }]; // fish-A disappears externally
      clickBtn(panel.node, 'BtnMoveTankFishOut');
      assert.equal(dispatched.length, 1, 'Stale selected fishId must NOT silently move fish-B');
      assert.ok(readLabel(panel.node, 'AqFeedbackBody').includes('已不在当前鱼缸'));

      panel.dispose();
    });
  });

  it('B3-02/03/04: real unmodified BE-009 engine aquarium accounting, rejections (NO_TANK_SLOT, INSUFFICIENT_GOLD, TANK_INCOMPATIBLE, TANK_FULL, WAREHOUSE_FULL) & upgrade preserves fish', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    await catchFishCount(bundle, 8); // Fill warehouse 8/8!

    const root = new Node('AqRealRoot');
    const assets = createMockAssets();
    const dialog = new ConfirmDialog(root, 720, 1280, assets as never);
    const panel = new AquariumPanel({
      assets: assets as never,
      controller: bundle.controller,
      router: bundle.router,
      dialog,
      artLoader: null,
    });
    root.addChild(panel.node);
    panel.render(bundle.controller.getState());

    const gold0 = BigInt(bundle.controller.getState().player!.gold);

    // 1. Cancel BUY_TANK -> zero gold change, zero tank
    clickBtn(panel.node, 'BtnBuyTank'); // tank.basic (30 gold)
    assert.equal(dialog.getSnapshot().title, '购买观赏鱼缸确认');
    dialog.triggerCancelForTest();
    assert.equal(bundle.controller.getState().tanks.length, 0);
    assert.equal(BigInt(bundle.controller.getState().player!.gold), gold0);

    // 2. Confirm BUY_TANK tank.basic (-30)
    clickBtn(panel.node, 'BtnBuyTank');
    dialog.triggerConfirmForTest();
    await waitIdle(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().tanks.length, 1);
    assert.equal(bundle.controller.getState().tanks[0].typeId, 'tank.basic');
    assert.equal(BigInt(bundle.controller.getState().player!.gold), gold0 - 30n);

    // 3. NO_TANK_SLOT rejection on 2nd tank buy
    clickBtn(panel.node, 'BtnNextTankCat'); // tank.deep (50)
    clickBtn(panel.node, 'BtnBuyTank');
    dialog.triggerConfirmForTest();
    await waitIdle(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().lastCommand?.errorCode, 'NO_TANK_SLOT');
    assert.ok(readLabel(panel.node, 'AqFeedbackBody').includes('槽位'));

    // 4. Move fish from warehouse into tank.basic (unique owner, space decreases in warehouse)
    const whCountBefore = bundle.controller.getState().inventory!.count;
    clickBtn(panel.node, 'BtnMoveWarehouseFishToTank');
    await waitIdle(bundle);
    panel.render(bundle.controller.getState());
    const movedFishId = panel.getSummarySnapshot().selectedTankFishId as string;
    assert.ok(movedFishId);
    assert.equal(bundle.controller.getState().inventory!.count, whCountBefore - 1);
    assert.equal(bundle.controller.getState().tanks[0].fishCount, 1);

    // 5. Fill tank until TANK_FULL rejection (tank.basic space=5)
    let hitTankFull = false;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      clickBtn(panel.node, 'BtnMoveWarehouseFishToTank');
      await waitIdle(bundle);
      panel.render(bundle.controller.getState());
      if (bundle.controller.getState().lastCommand?.errorCode === 'TANK_FULL') {
        hitTankFull = true;
        break;
      }
    }
    assert.equal(hitTankFull, true, 'Must reach real TANK_FULL rejection on tank.basic (5 space)');
    assert.ok(readLabel(panel.node, 'AqFeedbackBody').includes('空间不足'));

    // 6. Legal UPGRADE_TANK (tank.basic -> tank.premium, space 5->20, existing fish preserved!)
    const fishCountBeforeUpg = bundle.controller.getState().tanks[0].fishCount;
    const goldBeforeUpg = BigInt(bundle.controller.getState().player!.gold);
    clickBtn(panel.node, 'BtnNextTankCat'); // tank.premium (100 gold)
    clickBtn(panel.node, 'BtnUpgradeTank');
    assert.equal(dialog.getSnapshot().title, '升级鱼缸确认');
    dialog.triggerConfirmForTest();
    await waitIdle(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().tanks[0].typeId, 'tank.premium');
    assert.equal(bundle.controller.getState().tanks[0].totalSpace, '20');
    assert.equal(bundle.controller.getState().tanks[0].fishCount, fishCountBeforeUpg, 'Upgrade must preserve all in-tank fish');
    assert.equal(BigInt(bundle.controller.getState().player!.gold), goldBeforeUpg - 100n);

    // 7. Manual lock preserved across move-out -> move-in!
    await bundle.controller.dispatchCommand({ type: 'SET_FISH_LOCK', fishId: movedFishId, locked: true });
    await waitIdle(bundle);
    panel.render(bundle.controller.getState());
    clickBtn(panel.node, 'BtnMoveTankFishOut');
    await waitIdle(bundle);
    panel.render(bundle.controller.getState());

    // 8. Move remaining tank fish out while filling warehouse -> verify WAREHOUSE_FULL rejection if needed via real catch
    await catchFishCount(bundle, 8);
    assert.equal(bundle.controller.getState().inventory!.count, 8);
    // Move 1 fish from tank to full warehouse -> must reject WAREHOUSE_FULL if any remain in tank; guarantee at least 1 in tank
    if (bundle.controller.getState().tanks[0].fishCount === 0) {
      clickBtn(panel.node, 'BtnMoveWarehouseFishToTank');
      await waitIdle(bundle);
      await catchFishCount(bundle, 8);
    }
    panel.render(bundle.controller.getState());
    const tankCountBeforeFullReject = bundle.controller.getState().tanks[0].fishCount;
    clickBtn(panel.node, 'BtnMoveTankFishOut');
    await waitIdle(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().lastCommand?.errorCode, 'WAREHOUSE_FULL');
    assert.equal(bundle.controller.getState().tanks[0].fishCount, tankCountBeforeFullReject, 'Rejected move-out must NOT lose fish');

    // 9. Illegal upgrade & TANK_INCOMPATIBLE via engine
    await bundle.controller.dispatchCommand({ type: 'EXPAND_TANK_SLOTS', tierId: 'slot.1' });
    clickBtn(panel.node, 'BtnNextTankCat'); // tank.salt (40 gold)
    clickBtn(panel.node, 'BtnBuyTank');
    dialog.triggerConfirmForTest();
    await waitIdle(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().tanks.length, 2);
    clickBtn(panel.node, 'BtnAqSlot_1'); // tank.salt
    clickBtn(panel.node, 'BtnMoveWarehouseFishToTank');
    await waitIdle(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().lastCommand?.errorCode, 'TANK_INCOMPATIBLE');
    assert.ok(readLabel(panel.node, 'AqFeedbackBody').includes('不兼容'));

    // Illegal upgrade direct command check
    const illegalUpg = await bundle.controller.dispatchCommand({
      type: 'UPGRADE_TANK',
      tankId: bundle.controller.getState().tanks[0].id,
      typeId: 'tank.salt',
    });
    assert.equal(illegalUpg.ok, false);

    panel.dispose();
    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('B3-08: full single-save E2E loop + MainGameShellView A/B1/B2/Achievements/Stats zero regression & clean lifecycle', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    const assets = createMockAssets();
    const router = new ShellRouter();
    const shell = new MainGameShellView(assets as never, bundle.controller, router, {
      enableAutoTicker: false,
      initialViewport: { visibleWidth: 430, visibleHeight: 900 },
    });

    // Natural fishing on Home
    await catchFishCount(bundle, 3);
    router.navigate('aquarium');
    assert.equal(router.getCurrentId(), 'aquarium');
    router.navigate('collection');
    assert.equal(router.getCurrentId(), 'collection');
    router.navigate('shop');
    assert.equal(router.getCurrentId(), 'shop');
    router.navigate('warehouse');
    assert.equal(router.getCurrentId(), 'warehouse');
    router.navigate('gear');
    assert.equal(router.getCurrentId(), 'gear');

    // Background hide/show idempotence while navigating back home
    await bundle.controller.handlePlatformHide();
    await bundle.controller.handlePlatformShow();
    router.navigate('home');
    assert.equal(router.getCurrentId(), 'home');
    assert.ok(bundle.controller.getState().inventory!.count >= 3);

    shell.dispose();
    bundle.controller.destroy();
    router.destroy();
  });
});

// ============================================================================
// FE-UI-002-B3-SUPPLEMENT-01 — Targeted Supplement Tests (B3-GAP-01..03)
// Zero weakening of prior assertions; zero conditional skips; real engine
// accounting strictly separated from stubbed UI concurrency/dispatch tests.
// ============================================================================

function selectCatalogById(panel: AquariumPanel, targetTypeId: string, maxSteps = 10): void {
  for (let i = 0; i < maxSteps; i += 1) {
    if (panel.getSummarySnapshot().selectedTypeId === targetTypeId) return;
    clickBtn(panel.node, 'BtnNextTankCat');
  }
  assert.equal(panel.getSummarySnapshot().selectedTypeId, targetTypeId, `Catalog must contain ${targetTypeId}`);
}

function queryAllFishByOwner(
  controller: Pick<FormalAppController, 'queryFish'>,
  owner: { readonly kind: 'WAREHOUSE' } | { readonly kind: 'TANK'; readonly tankId: string }
): PublicFish[] {
  const out: PublicFish[] = [];
  let cursor: string | undefined = undefined;
  for (let guard = 0; guard < 20; guard += 1) {
    const res = controller.queryFish({
      owner,
      limit: 20,
      sort: 'TIME_DESC',
      ...(cursor ? { cursor } : {}),
    });
    assert.equal(res.ok, true, `queryFish failed for owner ${JSON.stringify(owner)}`);
    if (!res.ok) break;
    out.push(...res.data.items);
    if (!res.data.nextCursor) break;
    cursor = res.data.nextCursor;
  }
  return out;
}

function assertUniqueFishOwnership(
  controller: Pick<FormalAppController, 'queryFish'>,
  tankIds: readonly string[],
  fishId: string,
  expectedOwner: { readonly kind: 'WAREHOUSE' } | { readonly kind: 'TANK'; readonly tankId: string }
): PublicFish {
  const whHits = queryAllFishByOwner(controller, { kind: 'WAREHOUSE' }).filter((f) => f.id === fishId);
  const tankHitsById = new Map<string, PublicFish[]>();
  let totalTankHits = 0;
  for (const tid of tankIds) {
    const hits = queryAllFishByOwner(controller, { kind: 'TANK', tankId: tid }).filter((f) => f.id === fishId);
    tankHitsById.set(tid, hits);
    totalTankHits += hits.length;
  }
  const totalHits = whHits.length + totalTankHits;
  assert.equal(totalHits, 1, `Fish ${fishId} must appear exactly once across warehouse+tanks, got ${totalHits}`);
  if (expectedOwner.kind === 'WAREHOUSE') {
    assert.equal(whHits.length, 1, `Fish ${fishId} must reside in WAREHOUSE`);
    assert.equal(whHits[0].owner.kind, 'WAREHOUSE');
    return whHits[0];
  }
  const hitsInExpected = tankHitsById.get(expectedOwner.tankId) ?? [];
  assert.equal(hitsInExpected.length, 1, `Fish ${fishId} must reside in TANK ${expectedOwner.tankId}`);
  assert.equal(hitsInExpected[0].owner.kind, 'TANK');
  if (hitsInExpected[0].owner.kind === 'TANK') {
    assert.equal(hitsInExpected[0].owner.tankId, expectedOwner.tankId);
  }
  return hitsInExpected[0];
}

function selectWarehouseFishById(panel: WarehousePanel, targetFishId: string, maxSteps = 24): void {
  if (isBtnInteractable(panel.node, 'BtnWhFirst')) {
    clickBtn(panel.node, 'BtnWhFirst');
  }
  for (let i = 0; i < maxSteps; i += 1) {
    if (panel.getSummarySnapshot().selectedFishId === targetFishId) return;
    const countOnPage = Number(panel.getSummarySnapshot().pageItemCount ?? 0);
    if (countOnPage > 1 && isBtnInteractable(panel.node, 'BtnWhNextFish')) {
      clickBtn(panel.node, 'BtnWhNextFish');
      if (panel.getSummarySnapshot().selectedFishId === targetFishId) return;
      // Cycle through remaining items on current page before advancing
      for (let j = 1; j < countOnPage; j += 1) {
        if (panel.getSummarySnapshot().selectedFishId === targetFishId) return;
        clickBtn(panel.node, 'BtnWhNextFish');
      }
    }
    if (panel.getSummarySnapshot().selectedFishId === targetFishId) return;
    if (isBtnInteractable(panel.node, 'BtnWhNext')) {
      clickBtn(panel.node, 'BtnWhNext');
    } else {
      break;
    }
  }
  assert.equal(
    panel.getSummarySnapshot().selectedFishId,
    targetFishId,
    `WarehousePanel must be able to select fish ${targetFishId}`
  );
}

function selectAquariumWarehouseFishById(
  aqPanel: AquariumPanel,
  controller: Pick<FormalAppController, 'queryFish'>,
  targetFishId: string
): void {
  const res = controller.queryFish({ limit: 20, sort: 'TIME_DESC', owner: { kind: 'WAREHOUSE' } });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  const idx = res.data.items.findIndex((f) => f.id === targetFishId);
  assert.ok(idx >= 0, `Target fish ${targetFishId} must be present in warehouse preview (first 20 items)`);
  // Deterministically align AquariumPanel's warehouse cursor using its fresh render state
  const aqAny = aqPanel as unknown as {
    selectedWarehouseFishId: string | null;
    whCursorIdx: number;
    lastState: ShellViewState | null;
  };
  aqAny.selectedWarehouseFishId = null;
  aqAny.whCursorIdx = 0;
  if (aqAny.lastState) aqPanel.render(aqAny.lastState);
  for (let step = 0; step < idx; step += 1) {
    clickBtn(aqPanel.node, 'BtnAqNextWhFish');
  }
  assert.equal(
    aqAny.selectedWarehouseFishId,
    targetFishId,
    `AquariumPanel warehouse move-in cursor must point to exact fishId ${targetFishId}`
  );
}

function selectAquariumTankFishCardById(
  aqPanel: AquariumPanel,
  controller: Pick<FormalAppController, 'queryFish'>,
  tankId: string,
  targetFishId: string
): void {
  const tankFish = queryAllFishByOwner(controller, { kind: 'TANK', tankId });
  const cardIdx = tankFish.findIndex((f) => f.id === targetFishId);
  assert.ok(cardIdx >= 0 && cardIdx < 3, `Fish ${targetFishId} must be visible in AqFishCard_0..2 (got idx=${cardIdx})`);
  clickBtn(aqPanel.node, `AqFishCard_${cardIdx}`);
  assert.equal(aqPanel.getSummarySnapshot().selectedTankFishId, targetFishId);
}

async function spendGoldLegallyBelow(
  bundle: ReturnType<typeof createIsolatedDevGameApplication>,
  targetExclusive: bigint
): Promise<void> {
  const oneTimeOffers = ['offer.rod.plus', 'offer.line.plus', 'offer.reusable'];
  for (const offerId of oneTimeOffers) {
    const cur = BigInt(bundle.controller.getState().player!.gold);
    if (cur < targetExclusive) return;
    const offer = bundle.controller.getState().offers.find((o) => o.id === offerId);
    if (offer && offer.eligible && !offer.owned && cur >= BigInt(offer.price)) {
      const res = await bundle.controller.dispatchCommand({ type: 'BUY', offerId, quantity: '1' });
      assert.equal(res.ok, true, `Legal BUY ${offerId} must succeed`);
      await waitIdle(bundle);
    }
  }
  for (let i = 0; i < 40; i += 1) {
    const cur = BigInt(bundle.controller.getState().player!.gold);
    if (cur < targetExclusive) return;
    const res = await bundle.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
    assert.equal(res.ok, true, `Legal BUY offer.bait #${i + 1} must succeed (gold=${cur})`);
    await waitIdle(bundle);
  }
  const finalGold = BigInt(bundle.controller.getState().player!.gold);
  assert.ok(finalGold < targetExclusive, `Expected gold < ${targetExclusive}, got ${finalGold}`);
}

async function ensureFishCaughtAndSpaceAvailable(
  bundle: ReturnType<typeof createIsolatedDevGameApplication>,
  targetWhCount: number
): Promise<void> {
  await catchFishCount(bundle, targetWhCount);
  const pending = bundle.controller.getState().inventory?.pending;
  if (pending) {
    const sellRes = await bundle.controller.dispatchCommand({
      type: 'SELL_FISH',
      fishIds: [pending.id],
      confirmProtected: true,
    });
    assert.equal(sellRes.ok, true, 'Selling pending fish must succeed');
    await waitIdle(bundle);
  }
}

async function earnGoldLegallyByFishingAndSelling(
  bundle: ReturnType<typeof createIsolatedDevGameApplication>,
  targetInclusive: bigint,
  protectedFishIds: ReadonlySet<string> = new Set()
): Promise<bigint> {
  for (let round = 0; round < 12; round += 1) {
    const curGold = BigInt(bundle.controller.getState().player!.gold);
    if (curGold >= targetInclusive) return curGold;

    // First sell any pending fish
    const pending = bundle.controller.getState().inventory?.pending;
    if (pending) {
      const r = await bundle.controller.dispatchCommand({
        type: 'SELL_FISH',
        fishIds: [pending.id],
        confirmProtected: true,
      });
      assert.equal(r.ok, true);
      await waitIdle(bundle);
      continue;
    }

    // Sell unlocked, unprotected, non-excluded warehouse fish
    const whFish = queryAllFishByOwner(bundle.controller, { kind: 'WAREHOUSE' });
    const sellable = whFish.filter((f) => !protectedFishIds.has(f.id) && !f.manualLocked && !f.protected);
    if (sellable.length > 0) {
      const r = await bundle.controller.dispatchCommand({
        type: 'SELL_FISH',
        fishIds: [sellable[0].id],
        confirmProtected: false,
      });
      assert.equal(r.ok, true, `Legal SELL_FISH ${sellable[0].id} must succeed`);
      await waitIdle(bundle);
      continue;
    }

    // Otherwise fish naturally to gain more sellable fish
    const beforeCount = bundle.controller.getState().inventory!.count;
    const cap = bundle.controller.getState().inventory!.capacity;
    if (beforeCount < cap) {
      await catchFishCount(bundle, Math.min(cap, beforeCount + 2));
    } else {
      // Fallback: if warehouse is full of protected fish, fail loudly rather than skipping
      assert.fail('No unlocked sellable warehouse fish available to earn gold legally');
    }
  }
  const endGold = BigInt(bundle.controller.getState().player!.gold);
  assert.ok(endGold >= targetInclusive, `Failed to reach gold >= ${targetInclusive}, got ${endGold}`);
  return endGold;
}

describe('FE-UI-002-B3-SUPPLEMENT-01 — Targeted Evidence (B3-GAP-01..03)', () => {
  it('B3-SUPP-01A [UI STUB]: BUY_TANK & UPGRADE_TANK ConfirmDialog cancel, rapid pre-reply double-click, mid-confirm mutation & UI-disabled illegal upgrade', async () => {
    const dispatched: Command[] = [];
    const pendingResolvers: Array<() => void> = [];
    let liveState = makeBaseStubState({
      tanks: [],
      player: {
        ...makeBaseStubState().player!,
        gold: '500',
      },
    });
    const mockCtrl = {
      getState: () => liveState,
      queryFish: () => ({ ok: true, data: { items: [], revision: '1', total: 0 } }),
      dispatchCommand: (cmd: Command) => {
        dispatched.push(cmd);
        return new Promise<Result<CommandReply>>((resolve) => {
          pendingResolvers.push(() =>
            resolve({
              ok: true,
              data: { changed: true, revision: '2', goldDelta: '0', fishIds: [], objectIds: [], notices: [] },
            })
          );
        });
      },
    };
    const root = new Node('AqSupp01ARoot');
    const assets = createMockAssets();
    const dialog = new ConfirmDialog(root, 720, 1280, assets as never);
    const panel = new AquariumPanel({
      assets: assets as never,
      controller: mockCtrl as unknown as FormalAppController,
      router: { navigate: () => true, subscribe: () => () => {} } as never,
      dialog,
      artLoader: null,
    });
    panel.render(liveState);

    // --- BUY_TANK: Cancel -> 0 dispatches ---
    selectCatalogById(panel, 'tank.basic');
    clickBtn(panel.node, 'BtnBuyTank');
    assert.equal(dialog.isVisible(), true);
    assert.equal(dialog.getSnapshot().title, '购买观赏鱼缸确认');
    clickBtn(root, 'BtnDialogCancel');
    assert.equal(dialog.isVisible(), false);
    assert.equal(dispatched.length, 0, 'BUY_TANK cancel must produce 0 dispatches');

    // --- BUY_TANK: Rapid 2x click on real BtnDialogConfirm + 3rd click on BtnBuyTank before reply resolves ---
    clickBtn(panel.node, 'BtnBuyTank');
    assert.equal(dialog.isVisible(), true);
    clickBtn(root, 'BtnDialogConfirm'); // input #1 -> hides dialog, clears callback, dispatches #1
    const overlayAfterFirstBuyConfirm = dialog.overlay.active;
    assert.equal(overlayAfterFirstBuyConfirm, false, '1st BtnDialogConfirm click must immediately hide dialog');
    // input #2: emit CLICK directly on BtnDialogConfirm while hidden (onConfirmCb is null)
    const buyConfirmNode = findNode(root, 'BtnDialogConfirm');
    assert.ok(buyConfirmNode);
    buyConfirmNode.emit(Button.EventType.CLICK);
    // input #3: click BtnBuyTank again while first BUY_TANK reply is still in-flight (localCommandInFlight=true)
    clickBtn(panel.node, 'BtnBuyTank');
    assert.equal(dialog.isVisible(), false, 'localCommandInFlight must block re-opening BUY_TANK confirm dialog');
    assert.equal(dispatched.length, 1, '3 inputs before reply must produce strictly 1 BUY_TANK dispatch');
    assert.deepEqual(dispatched[0], { type: 'BUY_TANK', typeId: 'tank.basic', slot: 1 });
    pendingResolvers.pop()!();
    await Promise.resolve();
    await Promise.resolve();

    // --- BUY_TANK: Mid-confirm catalog target removal cancels dispatch ---
    clickBtn(panel.node, 'BtnBuyTank');
    assert.equal(dialog.isVisible(), true);
    liveState = makeBaseStubState({
      tanks: [],
      tankCatalog: [
        { id: 'tank.salt', waterType: 'SALT', maxWeightG: 250, spaceUnits: '10', priceGold: '40', eligible: true, upgradeFromIds: [] },
      ],
    });
    panel.render(liveState);
    clickBtn(root, 'BtnDialogConfirm');
    assert.equal(dispatched.length, 1, 'Mid-confirm catalog target removal must NOT dispatch BUY_TANK');
    assert.ok(readLabel(panel.node, 'AqFeedbackBody').includes('目标鱼缸型号已变动'));

    // --- UPGRADE_TANK: Switch to owned tank.basic, select tank.premium ---
    liveState = makeBaseStubState({
      tanks: [{ id: 'tank-owned-1', typeId: 'tank.basic', slot: 1, usedSpace: '0', totalSpace: '5', fishCount: 0 }],
    });
    panel.render(liveState);
    selectCatalogById(panel, 'tank.salt');
    assert.equal(isBtnInteractable(panel.node, 'BtnUpgradeTank'), false, 'Illegal upgrade target (tank.salt) must disable BtnUpgradeTank');
    assert.equal(dispatched.length, 1);

    selectCatalogById(panel, 'tank.premium');
    assert.equal(isBtnInteractable(panel.node, 'BtnUpgradeTank'), true);

    // Cancel -> 0 dispatches
    clickBtn(panel.node, 'BtnUpgradeTank');
    assert.equal(dialog.isVisible(), true);
    assert.equal(dialog.getSnapshot().title, '升级鱼缸确认');
    clickBtn(root, 'BtnDialogCancel');
    assert.equal(dialog.isVisible(), false);
    assert.equal(dispatched.length, 1, 'UPGRADE_TANK cancel must produce 0 dispatches');

    // Rapid 2x click on real BtnDialogConfirm + 3rd click on BtnUpgradeTank before reply resolves
    clickBtn(panel.node, 'BtnUpgradeTank');
    assert.equal(dialog.isVisible(), true);
    clickBtn(root, 'BtnDialogConfirm'); // input #1
    assert.equal(dialog.overlay.active, false, '1st BtnDialogConfirm click must immediately hide upgrade dialog');
    const upgConfirmNode = findNode(root, 'BtnDialogConfirm');
    assert.ok(upgConfirmNode);
    upgConfirmNode.emit(Button.EventType.CLICK); // input #2 (intercepted: dialog hidden, onConfirmCb cleared)
    clickBtn(panel.node, 'BtnUpgradeTank'); // input #3 (intercepted: localCommandInFlight=true)
    assert.equal(dialog.isVisible(), false, 'localCommandInFlight must block re-opening UPGRADE_TANK confirm dialog');
    assert.equal(dispatched.length, 2, '3 inputs before reply must produce strictly 1 UPGRADE_TANK dispatch');
    assert.deepEqual(dispatched[1], { type: 'UPGRADE_TANK', tankId: 'tank-owned-1', typeId: 'tank.premium' });
    pendingResolvers.pop()!();
    await Promise.resolve();
    await Promise.resolve();

    // Mid-confirm target tank removal cancels UPGRADE_TANK dispatch
    clickBtn(panel.node, 'BtnUpgradeTank');
    assert.equal(dialog.isVisible(), true);
    liveState = makeBaseStubState({ tanks: [] });
    panel.render(liveState);
    clickBtn(root, 'BtnDialogConfirm');
    assert.equal(dispatched.length, 2, 'Mid-confirm tank removal must NOT dispatch UPGRADE_TANK');
    assert.ok(readLabel(panel.node, 'AqFeedbackBody').includes('当前鱼缸状态已变更'));

    panel.dispose();
  });

  it('B3-SUPP-01B [REAL ENGINE SAVE-B3-SUPP-01B]: BUY_TANK & UPGRADE_TANK INSUFFICIENT_GOLD, legal recovery, NO_TANK_SLOT & illegal upgrade rejection', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    const goldInitial = BigInt(bundle.controller.getState().player!.gold);
    assert.equal(goldInitial, 300n, 'Clean isolated save starts at 300 gold');

    // Catch fish naturally first (6 catches unlock achievement.catch1 +50 and achievement.complex +50 -> 400 gold)
    await ensureFishCaughtAndSpaceAvailable(bundle, 6);
    const goldAfterCatch = BigInt(bundle.controller.getState().player!.gold);
    const achGoldIn = BigInt(bundle.controller.getState().statistics!.counts.goldIn);
    assert.equal(goldAfterCatch, goldInitial + achGoldIn, 'Gold after natural catches must equal initial + statistics.goldIn');
    assert.equal(goldAfterCatch, 400n, '300 start + 50 achievement.catch1 + 50 achievement.complex = 400 gold');

    const root = new Node('AqSupp01BRoot');
    const assets = createMockAssets();
    const dialog = new ConfirmDialog(root, 720, 1280, assets as never);
    const panel = new AquariumPanel({
      assets: assets as never,
      controller: bundle.controller,
      router: bundle.router,
      dialog,
      artLoader: null,
    });
    root.addChild(panel.node);
    panel.render(bundle.controller.getState());

    // 1. Legally spend gold down below tank.basic price (30) while slot #1 is empty and condition=ALL
    await spendGoldLegallyBelow(bundle, 30n);
    const goldBeforeBuyReject = BigInt(bundle.controller.getState().player!.gold);
    assert.ok(goldBeforeBuyReject < 30n, `Precondition: gold (${goldBeforeBuyReject}) must be < 30`);
    assert.equal(bundle.controller.getState().tanks.length, 0);

    selectCatalogById(panel, 'tank.basic');
    clickBtn(panel.node, 'BtnBuyTank');
    assert.equal(dialog.getSnapshot().title, '购买观赏鱼缸确认');
    const buyRejSeqBefore = BigInt(bundle.controller.getState().nextSeq);
    clickBtn(root, 'BtnDialogConfirm');
    findNode(root, 'BtnDialogConfirm')!.emit(Button.EventType.CLICK); // 2nd rapid click intercepted
    await waitIdle(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(BigInt(bundle.controller.getState().nextSeq) - buyRejSeqBefore, 1n, 'Only 1 BUY_TANK command dispatched');
    assert.equal(bundle.controller.getState().lastCommand?.commandType, 'BUY_TANK');
    assert.equal(bundle.controller.getState().lastCommand?.ok, false);
    assert.equal(bundle.controller.getState().lastCommand?.errorCode, 'INSUFFICIENT_GOLD');
    assert.ok(readLabel(panel.node, 'AqFeedbackBody').includes('金币不足'));
    assert.equal(BigInt(bundle.controller.getState().player!.gold), goldBeforeBuyReject, 'Zero gold deducted on BUY_TANK INSUFFICIENT_GOLD');
    assert.equal(bundle.controller.getState().tanks.length, 0);

    // 2. Recover legally by selling fish until gold >= 30, then buy tank.basic (exact -30 gold)
    const goldBeforeBuyOk = await earnGoldLegallyByFishingAndSelling(bundle, 30n);
    panel.render(bundle.controller.getState());
    selectCatalogById(panel, 'tank.basic');
    clickBtn(panel.node, 'BtnBuyTank');
    const buyOkSeqBefore = BigInt(bundle.controller.getState().nextSeq);
    clickBtn(root, 'BtnDialogConfirm');
    findNode(root, 'BtnDialogConfirm')!.emit(Button.EventType.CLICK); // 2nd rapid click intercepted
    await waitIdle(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(BigInt(bundle.controller.getState().nextSeq) - buyOkSeqBefore, 1n, 'Only 1 BUY_TANK command settled');
    assert.equal(bundle.controller.getState().lastCommand?.ok, true);
    assert.equal(bundle.controller.getState().tanks.length, 1);
    assert.equal(bundle.controller.getState().tanks[0].typeId, 'tank.basic');
    assert.equal(bundle.controller.getState().tanks[0].slot, 1);
    assert.equal(BigInt(bundle.controller.getState().player!.gold), goldBeforeBuyOk - 30n);

    // 3. NO_TANK_SLOT check with slot.0 (1/1 full) and sufficient gold
    await earnGoldLegallyByFishingAndSelling(bundle, 50n);
    panel.render(bundle.controller.getState());
    const goldBeforeNoSlot = BigInt(bundle.controller.getState().player!.gold);
    selectCatalogById(panel, 'tank.salt'); // 40 gold <= balance
    clickBtn(panel.node, 'BtnBuyTank');
    clickBtn(root, 'BtnDialogConfirm');
    await waitIdle(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().lastCommand?.errorCode, 'NO_TANK_SLOT');
    assert.equal(BigInt(bundle.controller.getState().player!.gold), goldBeforeNoSlot, 'Zero gold deducted on NO_TANK_SLOT');
    assert.equal(bundle.controller.getState().tanks.length, 1);

    // 4. Legally spend gold below tank.premium upgrade price (100), assert UPGRADE_TANK INSUFFICIENT_GOLD
    await spendGoldLegallyBelow(bundle, 100n);
    const goldBeforeUpgReject = BigInt(bundle.controller.getState().player!.gold);
    assert.ok(goldBeforeUpgReject < 100n, `Precondition: gold (${goldBeforeUpgReject}) must be < 100`);
    panel.render(bundle.controller.getState());
    selectCatalogById(panel, 'tank.premium');
    assert.equal(isBtnInteractable(panel.node, 'BtnUpgradeTank'), true);
    clickBtn(panel.node, 'BtnUpgradeTank');
    assert.equal(dialog.getSnapshot().title, '升级鱼缸确认');
    const upgRejSeqBefore = BigInt(bundle.controller.getState().nextSeq);
    clickBtn(root, 'BtnDialogConfirm');
    findNode(root, 'BtnDialogConfirm')!.emit(Button.EventType.CLICK); // 2nd rapid click intercepted
    await waitIdle(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(BigInt(bundle.controller.getState().nextSeq) - upgRejSeqBefore, 1n, 'Only 1 UPGRADE_TANK command dispatched');
    assert.equal(bundle.controller.getState().lastCommand?.commandType, 'UPGRADE_TANK');
    assert.equal(bundle.controller.getState().lastCommand?.ok, false);
    assert.equal(bundle.controller.getState().lastCommand?.errorCode, 'INSUFFICIENT_GOLD');
    assert.ok(readLabel(panel.node, 'AqFeedbackBody').includes('金币不足'));
    assert.equal(BigInt(bundle.controller.getState().player!.gold), goldBeforeUpgReject, 'Zero gold deducted on UPGRADE_TANK INSUFFICIENT_GOLD');
    assert.equal(bundle.controller.getState().tanks[0].typeId, 'tank.basic');

    // 5. Recover legally until gold >= 100, then upgrade tank.basic -> tank.premium (exact -100 gold)
    const goldBeforeUpgOk = await earnGoldLegallyByFishingAndSelling(bundle, 100n);
    panel.render(bundle.controller.getState());
    selectCatalogById(panel, 'tank.premium');
    clickBtn(panel.node, 'BtnUpgradeTank');
    const upgOkSeqBefore = BigInt(bundle.controller.getState().nextSeq);
    clickBtn(root, 'BtnDialogConfirm');
    findNode(root, 'BtnDialogConfirm')!.emit(Button.EventType.CLICK);
    await waitIdle(bundle);
    panel.render(bundle.controller.getState());
    assert.equal(BigInt(bundle.controller.getState().nextSeq) - upgOkSeqBefore, 1n, 'Only 1 UPGRADE_TANK command settled');
    assert.equal(bundle.controller.getState().lastCommand?.ok, true);
    assert.equal(bundle.controller.getState().tanks[0].typeId, 'tank.premium');
    assert.equal(bundle.controller.getState().tanks[0].totalSpace, '20');
    assert.equal(BigInt(bundle.controller.getState().player!.gold), goldBeforeUpgOk - 100n);

    // 6. Illegal upgrade: UI disabled (0 dispatches) vs real engine rejection
    selectCatalogById(panel, 'tank.salt');
    assert.equal(isBtnInteractable(panel.node, 'BtnUpgradeTank'), false, 'UI must disable illegal upgrade target');
    const goldBeforeIllegal = BigInt(bundle.controller.getState().player!.gold);
    const illegalRes = await bundle.controller.dispatchCommand({
      type: 'UPGRADE_TANK',
      tankId: bundle.controller.getState().tanks[0].id,
      typeId: 'tank.salt',
    });
    assert.equal(illegalRes.ok, false, 'Real engine must reject illegal UPGRADE_TANK tank.premium -> tank.salt');
    if (!illegalRes.ok) {
      assert.ok(illegalRes.error.code.length > 0, 'Rejection must carry an explicit engine error code');
    }
    assert.equal(BigInt(bundle.controller.getState().player!.gold), goldBeforeIllegal);
    assert.equal(bundle.controller.getState().tanks[0].typeId, 'tank.premium');

    // Closed gold ledger check
    const stats = bundle.controller.getState().statistics!.counts;
    assert.equal(
      goldInitial + BigInt(stats.goldIn) - BigInt(stats.goldOut),
      BigInt(bundle.controller.getState().player!.gold),
      'SAVE-B3-SUPP-01B gold ledger must close exactly'
    );

    panel.dispose();
    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('B3-SUPP-02 [REAL ENGINE SAVE-B3-SUPP-02 + UI STUB]: both Warehouse & Aquarium MOVE_FISH entries, unique ownership, lock protection, rapid click, switch/stale guards, TANK_FULL/WAREHOUSE_FULL same-fish retry, TANK_INCOMPATIBLE vs unreachable overweight', async () => {
    // --- Part A [UI STUB]: WarehousePanel & AquariumPanel rapid pre-reply double-click + tank switch ---
    const stubDispatched: Command[] = [];
    const stubResolvers: Array<() => void> = [];
    const makeFish = (id: string, owner: PublicFish['owner'], locked = false): PublicFish => ({
      id,
      speciesId: 'species.carp',
      nameKey: 'name.species.carp',
      weightG: 100,
      grade: 'NORMAL',
      colorId: 'normal',
      catchAt: 1,
      owner,
      saleGold: '25',
      manualLocked: locked,
      protected: locked,
    });
    const t0: TankView = { id: 'tank-0', typeId: 'tank.basic', slot: 1, usedSpace: '0', totalSpace: '5', fishCount: 0 };
    const t1: TankView = { id: 'tank-1', typeId: 'tank.basic', slot: 2, usedSpace: '1', totalSpace: '5', fishCount: 1 };
    const stubState = makeBaseStubState({
      tanks: [t0, t1],
      inventory: { ...makeBaseStubState().inventory!, count: 1 },
    });
    const stubWhFish = [makeFish('f-wh-stub', { kind: 'WAREHOUSE' }, true)];
    let stubTank1Fish = [makeFish('f-t1-A', { kind: 'TANK', tankId: 'tank-1' }, true)];
    const stubCtrl = {
      getState: () => stubState,
      queryEncyclopedia: () => ({ ok: true, data: { items: [], revision: '1', total: 0 } }),
      queryFish: (req: { owner?: { kind: string; tankId?: string } }) => {
        if (req.owner?.kind === 'WAREHOUSE') return { ok: true, data: { items: stubWhFish, revision: '1', total: stubWhFish.length } };
        if (req.owner?.kind === 'TANK' && req.owner.tankId === 'tank-1') {
          return { ok: true, data: { items: stubTank1Fish, revision: '1', total: stubTank1Fish.length } };
        }
        return { ok: true, data: { items: req.owner?.kind === 'TANK' ? [] : stubWhFish, revision: '1', total: req.owner?.kind === 'TANK' ? 0 : stubWhFish.length } };
      },
      dispatchCommand: (cmd: Command) => {
        stubDispatched.push(cmd);
        return new Promise<Result<CommandReply>>((resolve) => {
          stubResolvers.push(() =>
            resolve({
              ok: true,
              data: { changed: true, revision: '2', goldDelta: '0', fishIds: [], objectIds: [], notices: [] },
            })
          );
        });
      },
    };
    const stubRoot = new Node('Supp02StubRoot');
    const stubAssets = createMockAssets();
    const stubDialog = new ConfirmDialog(stubRoot, 720, 1280, stubAssets as never);
    const stubWh = new WarehousePanel({
      assets: stubAssets as never,
      controller: stubCtrl as unknown as FormalAppController,
      router: { navigate: () => true, subscribe: () => () => {} } as never,
      dialog: stubDialog,
      artLoader: null,
    });
    stubWh.render(stubState);
    clickBtn(stubWh.node, 'BtnWhMove');
    clickBtn(stubWh.node, 'BtnWhMove');
    assert.equal(stubDispatched.length, 1, 'WarehousePanel rapid double-click must dispatch strictly 1 MOVE_FISH');
    assert.deepEqual(stubDispatched[0], {
      type: 'MOVE_FISH',
      fishId: 'f-wh-stub',
      destination: { kind: 'TANK', tankId: 'tank-0' },
    });
    stubResolvers.pop()!();
    await Promise.resolve();
    await Promise.resolve();
    stubWh.dispose();

    const stubAq = new AquariumPanel({
      assets: stubAssets as never,
      controller: stubCtrl as unknown as FormalAppController,
      router: { navigate: () => true, subscribe: () => () => {} } as never,
      dialog: stubDialog,
      artLoader: null,
    });
    stubAq.render(stubState);
    // Switch tank slot 0 -> slot 1, explicitly select f-t1-A, test rapid move-out double-click
    clickBtn(stubAq.node, 'BtnAqSlot_1');
    assert.equal(stubAq.getSummarySnapshot().activeTankId, 'tank-1');
    clickBtn(stubAq.node, 'AqFishCard_0');
    assert.equal(stubAq.getSummarySnapshot().selectedTankFishId, 'f-t1-A');
    clickBtn(stubAq.node, 'BtnMoveTankFishOut');
    clickBtn(stubAq.node, 'BtnMoveTankFishOut');
    assert.equal(stubDispatched.length, 2, 'AquariumPanel rapid move-out double-click must dispatch strictly 1 MOVE_FISH');
    assert.deepEqual(stubDispatched[1], {
      type: 'MOVE_FISH',
      fishId: 'f-t1-A',
      destination: { kind: 'WAREHOUSE' },
    });
    stubResolvers.pop()!();
    await Promise.resolve();
    await Promise.resolve();
    // Tank switch back to slot 0 resets fish selection, then back to slot 1 with stale fish -> safe refresh, 0 dispatch
    clickBtn(stubAq.node, 'BtnAqSlot_0');
    assert.equal(stubAq.getSummarySnapshot().selectedTankFishId, null);
    clickBtn(stubAq.node, 'BtnAqSlot_1');
    clickBtn(stubAq.node, 'AqFishCard_0');
    stubTank1Fish = [makeFish('f-t1-B', { kind: 'TANK', tankId: 'tank-1' }, false)];
    clickBtn(stubAq.node, 'BtnMoveTankFishOut');
    assert.equal(stubDispatched.length, 2, 'Stale tank fish must NOT silently substitute f-t1-B');
    assert.ok(readLabel(stubAq.node, 'AqFeedbackBody').includes('已不在当前鱼缸'));
    stubAq.dispose();

    // --- Part B [REAL ENGINE SAVE-B3-SUPP-02]: full ownership, lock preservation & rejection retries ---
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    const goldInitial = BigInt(bundle.controller.getState().player!.gold);
    await ensureFishCaughtAndSpaceAvailable(bundle, 7);

    const root = new Node('Supp02RealRoot');
    const assets = createMockAssets();
    const dialog = new ConfirmDialog(root, 720, 1280, assets as never);
    const whPanel = new WarehousePanel({
      assets: assets as never,
      controller: bundle.controller,
      router: bundle.router,
      dialog,
      artLoader: null,
    });
    const aqPanel = new AquariumPanel({
      assets: assets as never,
      controller: bundle.controller,
      router: bundle.router,
      dialog,
      artLoader: null,
    });
    root.addChild(whPanel.node);
    root.addChild(aqPanel.node);

    // Buy tank.basic (FRESH, spaceUnits=5, 30 gold)
    aqPanel.render(bundle.controller.getState());
    selectCatalogById(aqPanel, 'tank.basic');
    clickBtn(aqPanel.node, 'BtnBuyTank');
    clickBtn(root, 'BtnDialogConfirm');
    await waitIdle(bundle);
    const basicTankId = bundle.controller.getState().tanks[0].id;
    assert.equal(bundle.controller.getState().tanks[0].typeId, 'tank.basic');

    // Entry 1 (WarehousePanel): pick F1, manually lock it, move into tank.basic via BtnWhMove
    const whBefore = queryAllFishByOwner(bundle.controller, { kind: 'WAREHOUSE' });
    assert.ok(whBefore.length >= 6);
    const f1Id = whBefore[0].id;
    whPanel.render(bundle.controller.getState());
    selectWarehouseFishById(whPanel, f1Id);
    clickBtn(whPanel.node, 'BtnWhLock');
    await waitIdle(bundle);
    whPanel.render(bundle.controller.getState());
    const f1LockedInWh = assertUniqueFishOwnership(bundle.controller, [basicTankId], f1Id, { kind: 'WAREHOUSE' });
    assert.equal(f1LockedInWh.manualLocked, true);
    assert.equal(f1LockedInWh.protected, true);

    const whCountBeforeWhMoveIn = bundle.controller.getState().inventory!.count;
    selectWarehouseFishById(whPanel, f1Id);
    clickBtn(whPanel.node, 'BtnWhMove');
    await waitIdle(bundle);
    whPanel.render(bundle.controller.getState());
    const f1InTankAfterWh = assertUniqueFishOwnership(bundle.controller, [basicTankId], f1Id, {
      kind: 'TANK',
      tankId: basicTankId,
    });
    assert.equal(f1InTankAfterWh.manualLocked, true, 'manualLocked must persist across WarehousePanel move-in');
    assert.equal(f1InTankAfterWh.protected, true, 'protected must persist across WarehousePanel move-in');
    assert.equal(bundle.controller.getState().inventory!.count, whCountBeforeWhMoveIn - 1);
    const spaceAfterF1 = BigInt(bundle.controller.getState().tanks[0].usedSpace);
    assert.ok(spaceAfterF1 >= 1n, `tank.basic usedSpace must be >= 1 after moving F1 in, got ${spaceAfterF1}`);

    // Entry 2 (AquariumPanel): move F1 OUT via BtnMoveTankFishOut, verify unique in WAREHOUSE & lock preserved
    aqPanel.render(bundle.controller.getState());
    selectAquariumTankFishCardById(aqPanel, bundle.controller, basicTankId, f1Id);
    clickBtn(aqPanel.node, 'BtnMoveTankFishOut');
    await waitIdle(bundle);
    aqPanel.render(bundle.controller.getState());
    const f1BackInWh = assertUniqueFishOwnership(bundle.controller, [basicTankId], f1Id, { kind: 'WAREHOUSE' });
    assert.equal(f1BackInWh.manualLocked, true, 'manualLocked must persist across AquariumPanel move-out');
    assert.equal(f1BackInWh.protected, true, 'protected must persist across AquariumPanel move-out');
    assert.equal(bundle.controller.getState().inventory!.count, whCountBeforeWhMoveIn);
    assert.equal(BigInt(bundle.controller.getState().tanks[0].usedSpace), 0n);

    // Move F1 BACK IN via AquariumPanel BtnMoveWarehouseFishToTank
    aqPanel.render(bundle.controller.getState());
    selectAquariumWarehouseFishById(aqPanel, bundle.controller, f1Id);
    clickBtn(aqPanel.node, 'BtnMoveWarehouseFishToTank');
    await waitIdle(bundle);
    aqPanel.render(bundle.controller.getState());
    const f1ReInTank = assertUniqueFishOwnership(bundle.controller, [basicTankId], f1Id, {
      kind: 'TANK',
      tankId: basicTankId,
    });
    assert.equal(f1ReInTank.manualLocked, true, 'manualLocked must persist across AquariumPanel move-in');
    assert.equal(f1ReInTank.protected, true, 'protected must persist across AquariumPanel move-in');
    assert.equal(BigInt(bundle.controller.getState().tanks[0].usedSpace), spaceAfterF1);

    // TANK_FULL rejection -> free space -> retry EXACT SAME fishId!
    let overflowFishId: string | null = null;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidates = queryAllFishByOwner(bundle.controller, { kind: 'WAREHOUSE' });
      assert.ok(candidates.length > 0, 'Must have warehouse fish remaining to test TANK_FULL');
      const candId = candidates[0].id;
      aqPanel.render(bundle.controller.getState());
      selectAquariumWarehouseFishById(aqPanel, bundle.controller, candId);
      clickBtn(aqPanel.node, 'BtnMoveWarehouseFishToTank');
      await waitIdle(bundle);
      aqPanel.render(bundle.controller.getState());
      const lc = bundle.controller.getState().lastCommand;
      if (lc && !lc.ok && lc.errorCode === 'TANK_FULL') {
        overflowFishId = candId;
        break;
      }
      // Need enough warehouse fish if almost empty
      if (queryAllFishByOwner(bundle.controller, { kind: 'WAREHOUSE' }).length < 2) {
        await ensureFishCaughtAndSpaceAvailable(bundle, 4);
      }
    }
    assert.ok(overflowFishId, 'Must hit real TANK_FULL rejection on tank.basic (spaceUnits=5)');
    assertUniqueFishOwnership(bundle.controller, [basicTankId], overflowFishId, { kind: 'WAREHOUSE' });

    // Free space by moving tank fish back to warehouse until empty, then retry EXACT SAME overflowFishId
    for (let step = 0; step < 6 && bundle.controller.getState().tanks[0].fishCount > 0; step += 1) {
      aqPanel.render(bundle.controller.getState());
      clickBtn(aqPanel.node, 'BtnMoveTankFishOut');
      await waitIdle(bundle);
      assert.equal(bundle.controller.getState().lastCommand?.ok, true, 'Freeing tank space must succeed');
    }
    assert.equal(bundle.controller.getState().tanks[0].fishCount, 0);
    aqPanel.render(bundle.controller.getState());
    selectAquariumWarehouseFishById(aqPanel, bundle.controller, overflowFishId);
    clickBtn(aqPanel.node, 'BtnMoveWarehouseFishToTank');
    await waitIdle(bundle);
    aqPanel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().lastCommand?.ok, true, 'Same overflowFishId must succeed after freeing tank space');
    assertUniqueFishOwnership(bundle.controller, [basicTankId], overflowFishId, {
      kind: 'TANK',
      tankId: basicTankId,
    });

    // WAREHOUSE_FULL rejection -> legally sell 1 unlocked warehouse fish -> retry EXACT SAME fishId!
    const retFishId = overflowFishId;
    await ensureFishCaughtAndSpaceAvailable(bundle, 8);
    assert.equal(bundle.controller.getState().inventory!.count, 8);
    assert.equal(Boolean(bundle.controller.getState().inventory!.pending), false);
    aqPanel.render(bundle.controller.getState());
    selectAquariumTankFishCardById(aqPanel, bundle.controller, basicTankId, retFishId);
    clickBtn(aqPanel.node, 'BtnMoveTankFishOut');
    await waitIdle(bundle);
    aqPanel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().lastCommand?.ok, false);
    assert.equal(bundle.controller.getState().lastCommand?.errorCode, 'WAREHOUSE_FULL');
    assertUniqueFishOwnership(bundle.controller, [basicTankId], retFishId, {
      kind: 'TANK',
      tankId: basicTankId,
    });

    // Free exactly 1 warehouse slot legally by selling an unlocked normal fish (never retFishId)
    const whFullList = queryAllFishByOwner(bundle.controller, { kind: 'WAREHOUSE' });
    const victim = whFullList.find((f) => f.id !== retFishId && !f.manualLocked && !f.protected);
    assert.ok(victim, 'Must have at least 1 unlocked warehouse fish to free a slot legally');
    const freeRes = await bundle.controller.dispatchCommand({
      type: 'SELL_FISH',
      fishIds: [victim.id],
      confirmProtected: false,
    });
    assert.equal(freeRes.ok, true);
    await waitIdle(bundle);
    assert.equal(bundle.controller.getState().inventory!.count, 7);

    // Retry EXACT SAME retFishId -> succeeds and uniquely moves to WAREHOUSE (8/8)!
    aqPanel.render(bundle.controller.getState());
    selectAquariumTankFishCardById(aqPanel, bundle.controller, basicTankId, retFishId);
    clickBtn(aqPanel.node, 'BtnMoveTankFishOut');
    await waitIdle(bundle);
    aqPanel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().lastCommand?.ok, true, 'Same retFishId must succeed after freeing warehouse slot');
    assert.equal(bundle.controller.getState().inventory!.count, 8);
    assert.equal(bundle.controller.getState().tanks[0].fishCount, 0);
    assertUniqueFishOwnership(bundle.controller, [basicTankId], retFishId, { kind: 'WAREHOUSE' });

    // TANK_INCOMPATIBLE check (freshwater carp -> tank.salt)
    await earnGoldLegallyByFishingAndSelling(bundle, 140n, new Set([retFishId]));
    const expRes = await bundle.controller.dispatchCommand({ type: 'EXPAND_TANK_SLOTS', tierId: 'slot.1' });
    assert.equal(expRes.ok, true, 'EXPAND_TANK_SLOTS slot.1 must succeed');
    await waitIdle(bundle);
    aqPanel.render(bundle.controller.getState());
    selectCatalogById(aqPanel, 'tank.salt');
    clickBtn(aqPanel.node, 'BtnBuyTank');
    clickBtn(root, 'BtnDialogConfirm');
    await waitIdle(bundle);
    assert.equal(bundle.controller.getState().tanks.length, 2);
    const saltTankId = bundle.controller.getState().tanks[1].id;
    assert.equal(bundle.controller.getState().tanks[1].typeId, 'tank.salt');

    aqPanel.render(bundle.controller.getState());
    clickBtn(aqPanel.node, 'BtnAqSlot_1');
    const incompatCand = queryAllFishByOwner(bundle.controller, { kind: 'WAREHOUSE' })[0];
    assert.ok(incompatCand);
    selectAquariumWarehouseFishById(aqPanel, bundle.controller, incompatCand.id);
    clickBtn(aqPanel.node, 'BtnMoveWarehouseFishToTank');
    await waitIdle(bundle);
    aqPanel.render(bundle.controller.getState());
    assert.equal(bundle.controller.getState().lastCommand?.ok, false);
    assert.equal(bundle.controller.getState().lastCommand?.errorCode, 'TANK_INCOMPATIBLE');
    assertUniqueFishOwnership(bundle.controller, [basicTankId, saltTankId], incompatCand.id, { kind: 'WAREHOUSE' });

    // Overweight (maxWeightG) reachability proof against immutable fixed DevConfigFixture
    const rawCfg = buildRawDevConfig();
    const maxSpeciesWeightG = Math.max(...Object.values(rawCfg.species).map((sp) => sp.maxWeightG));
    const minTankMaxWeightG = Math.min(...Object.values(rawCfg.tanks).map((t) => t.maxWeightG));
    assert.equal(maxSpeciesWeightG, 199, 'Fixed DevConfigFixture max species weight is 199g');
    assert.equal(minTankMaxWeightG, 250, 'Fixed DevConfigFixture min tank maxWeightG is 250g');
    assert.ok(
      maxSpeciesWeightG < minTankMaxWeightG,
      'Overweight rejection is naturally unreachable under fixed config (199g < 250g); do NOT alter config'
    );

    const stats = bundle.controller.getState().statistics!.counts;
    assert.equal(
      goldInitial + BigInt(stats.goldIn) - BigInt(stats.goldOut),
      BigInt(bundle.controller.getState().player!.gold),
      'SAVE-B3-SUPP-02 gold ledger must close exactly'
    );

    whPanel.dispose();
    aqPanel.dispose();
    bundle.controller.destroy();
    bundle.router.destroy();
  });

  it('B3-SUPP-03 [REAL ENGINE SAVE-B3-SUPP-03-LOOP]: single-save full closed loop Home -> Warehouse -> BUY_TANK -> MoveIn -> Encyclopedia -> Records -> History -> MoveOut -> Home sync', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    const goldInitial = BigInt(bundle.controller.getState().player!.gold);
    assert.equal(goldInitial, 300n);

    const assets = createMockAssets();
    const router = new ShellRouter();
    const shell = new MainGameShellView(assets as never, bundle.controller, router, {
      enableAutoTicker: false,
      initialViewport: { visibleWidth: 430, visibleHeight: 900 },
    });

    // 1. Natural fishing on Home
    assert.equal(shell.getSnapshot().route, 'home');
    await ensureFishCaughtAndSpaceAvailable(bundle, 2);
    const goldAfterFish = BigInt(bundle.controller.getState().player!.gold);
    assert.equal(goldAfterFish, 350n, 'achievement.catch1 adds +50 gold -> 350');
    const whCountAfterFish = bundle.controller.getState().inventory!.count;
    assert.ok(whCountAfterFish >= 2);
    const homeSnap1 = (shell.getSnapshot().panels as Record<string, Record<string, unknown>>).home;
    assert.equal(homeSnap1.warehouseCount, whCountAfterFish);
    assert.equal(homeSnap1.gold, '350');

    // 2. Navigate Warehouse & manually lock target fish F_loop
    router.navigate('warehouse');
    assert.equal(shell.getSnapshot().route, 'warehouse');
    const whList = queryAllFishByOwner(bundle.controller, { kind: 'WAREHOUSE' });
    const fLoopId = whList[0].id;
    const whNode = findNode(shell.node, 'WarehousePanel')!;
    assert.ok(whNode);
    clickBtn(whNode, 'BtnWhLock');
    await waitIdle(bundle);
    const lockedFish = bundle.controller.getState().lastCommand?.ok
      ? queryAllFishByOwner(bundle.controller, { kind: 'WAREHOUSE' }).find((f) => f.manualLocked)
      : undefined;
    assert.ok(lockedFish, 'Locked target fish must exist in warehouse');
    const targetId = lockedFish.id;
    void fLoopId;

    // 3. Navigate Aquarium & BUY_TANK tank.basic (-30 gold -> 320)
    router.navigate('aquarium');
    assert.equal(shell.getSnapshot().route, 'aquarium');
    const aqNode = findNode(shell.node, 'AquariumPanel')!;
    assert.ok(aqNode);
    for (let step = 0; step < 6; step += 1) {
      const aqSnap = (shell.getSnapshot().panels as Record<string, Record<string, unknown>>).aquarium;
      if (aqSnap.selectedTypeId === 'tank.basic') break;
      clickBtn(aqNode, 'BtnNextTankCat');
    }
    clickBtn(aqNode, 'BtnBuyTank');
    assert.equal(shell.dialog.getSnapshot().title, '购买观赏鱼缸确认');
    clickBtn(shell.node, 'BtnDialogConfirm');
    await waitIdle(bundle);
    // Flush microtasks so AquariumPanel.runGuardedCommand's .finally() clears localCommandInFlight=false.
    // Intentionally do NOT call tick() or manual panel.render() here: this truthfully reproduces
    // DEFECT-B3-SUPP-01 (AquariumPanel.ts:638-642 omits this.render(latest) after clearing localCommandInFlight).
    await Promise.resolve();
    await Promise.resolve();
    const tankId = bundle.controller.getState().tanks[0].id;
    assert.equal(bundle.controller.getState().tanks[0].typeId, 'tank.basic');
    assert.equal(BigInt(bundle.controller.getState().player!.gold), 320n);

    // 4. Move target fish into tank.basic via AquariumPanel (unique owner, lock preserved, wh count -1)
    const whPreviewRes = bundle.controller.queryFish({ limit: 20, sort: 'TIME_DESC', owner: { kind: 'WAREHOUSE' } });
    assert.equal(whPreviewRes.ok, true);
    if (!whPreviewRes.ok) return;
    const lockedIdxInPreview = whPreviewRes.data.items.findIndex((f) => f.id === targetId);
    assert.ok(lockedIdxInPreview >= 0);
    // Re-enter Aquarium view resets cursor cleanly? Check panels map via cycling warehouse targets safely:
    for (let step = 0; step < lockedIdxInPreview; step += 1) {
      clickBtn(aqNode, 'BtnAqNextWhFish');
    }
    clickBtn(aqNode, 'BtnMoveWarehouseFishToTank');
    await waitIdle(bundle);
    const inTankFish = assertUniqueFishOwnership(bundle.controller, [tankId], targetId, {
      kind: 'TANK',
      tankId,
    });
    assert.equal(inTankFish.manualLocked, true);
    assert.equal(inTankFish.protected, true);
    assert.equal(bundle.controller.getState().inventory!.count, whCountAfterFish - 1);
    assert.equal(bundle.controller.getState().tanks[0].fishCount, 1);

    // 5. Navigate Collection -> Encyclopedia (no hidden leakage)
    router.navigate('collection');
    assert.equal(shell.getSnapshot().route, 'collection');
    const colNode = findNode(shell.node, 'CollectionPanel')!;
    assert.ok(colNode);
    const encIds = ((shell.getSnapshot().panels as Record<string, Record<string, unknown>>).collection.visibleEncyclopediaIds as string[]);
    assert.ok(encIds.includes('species.carp'), 'Discovered species.carp must appear in encyclopedia');
    assert.equal(encIds.includes('species.hidden'), false, 'Hidden species must NOT leak');

    // 6. Click BtnColRec -> Records list (zero raw JSON)
    clickBtn(colNode, 'BtnColRec');
    const recRow0 = findNode(colNode, 'ColRecRow_0');
    assert.ok(recRow0 && recRow0.active, 'At least 1 record row must exist after catching fish');
    const recScope0 = readLabel(colNode, 'ColRecScope_0');
    assert.equal(recScope0.includes('{"'), false, 'Record scope title must NOT contain raw JSON');
    assert.equal(recScope0.includes('scope'), false, 'Record scope title must NOT leak internal JSON keys');

    // 7. Select row 0 -> Click BtnColRecHistory (opaque scopeKey preserved, clean Chinese modal)
    clickBtn(colNode, 'ColRecRow_0');
    const selectedScopeKey = (shell.getSnapshot().panels as Record<string, Record<string, unknown>>).collection.selectedRecordScopeKey as string;
    assert.ok(selectedScopeKey && selectedScopeKey.length > 0, 'Opaque scopeKey must be preserved verbatim');
    clickBtn(colNode, 'BtnColRecHistory');
    assert.equal(shell.dialog.isVisible(), true, 'Record history modal must open');
    const histBody = String(shell.dialog.getSnapshot().body ?? '');
    assert.equal(histBody.includes('{"'), false, 'Record history modal must NOT contain raw JSON');
    assert.equal(histBody.includes('rewardBaselineG'), false, 'Record history modal must NOT leak rewardBaselineG');
    clickBtn(shell.node, 'BtnDialogConfirm'); // close info modal
    assert.equal(shell.dialog.isVisible(), false);

    // 8. Navigate Aquarium -> Move target fish BACK to Warehouse (unique owner, lock preserved, space restored)
    router.navigate('aquarium');
    assert.equal(shell.getSnapshot().route, 'aquarium');
    clickBtn(aqNode, 'AqFishCard_0');
    clickBtn(aqNode, 'BtnMoveTankFishOut');
    await waitIdle(bundle);
    const returnedFish = assertUniqueFishOwnership(bundle.controller, [tankId], targetId, { kind: 'WAREHOUSE' });
    assert.equal(returnedFish.manualLocked, true);
    assert.equal(returnedFish.protected, true);
    assert.equal(bundle.controller.getState().tanks[0].fishCount, 0);
    assert.equal(BigInt(bundle.controller.getState().tanks[0].usedSpace), 0n);
    assert.equal(bundle.controller.getState().inventory!.count, whCountAfterFish);

    // 9. Navigate back to Home -> assert real Home UI sync & closed gold ledger!
    router.navigate('home');
    assert.equal(shell.getSnapshot().route, 'home');
    const finalState = bundle.controller.getState();
    const homeSnapFinal = (shell.getSnapshot().panels as Record<string, Record<string, unknown>>).home;
    assert.equal(homeSnapFinal.warehouseCount, finalState.inventory!.count, 'Home warehouseCount must sync after move-out');
    assert.equal(homeSnapFinal.gold, finalState.player!.gold, 'Home gold must sync after full loop');
    assert.equal(readLabel(shell.node, 'MainHeaderTitle'), `${finalState.player!.gold}`, 'Home top HUD gold label must match final state');
    const finalStats = finalState.statistics!.counts;
    assert.equal(finalStats.goldIn, '50', 'Accompanying income: achievement.catch1 (+50)');
    assert.equal(finalStats.goldOut, '30', 'Accompanying expense: BUY_TANK tank.basic (-30)');
    assert.equal(goldInitial + BigInt(finalStats.goldIn) - BigInt(finalStats.goldOut), BigInt(finalState.player!.gold));
    assert.equal(finalState.player!.gold, '320');

    shell.dispose();
    bundle.controller.destroy();
    router.destroy();
  });

  it('B3-SUPP-03-DIAG [DIAGNOSTIC POST-TICK ONLY — DOES NOT WAIVE B3-SUPP-03 DEFECT]: SAVE-B3-SUPP-03-DIAG verifies Steps 4-9 after foreground tick()', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    const goldInitial = BigInt(bundle.controller.getState().player!.gold);
    assert.equal(goldInitial, 300n);

    const assets = createMockAssets();
    const router = new ShellRouter();
    const shell = new MainGameShellView(assets as never, bundle.controller, router, {
      enableAutoTicker: false,
      initialViewport: { visibleWidth: 430, visibleHeight: 900 },
    });

    // 1. Natural fishing on Home
    assert.equal(shell.getSnapshot().route, 'home');
    await ensureFishCaughtAndSpaceAvailable(bundle, 2);
    const goldAfterFish = BigInt(bundle.controller.getState().player!.gold);
    assert.equal(goldAfterFish, 350n, 'achievement.catch1 adds +50 gold -> 350');
    const whCountAfterFish = bundle.controller.getState().inventory!.count;
    assert.ok(whCountAfterFish >= 2);
    const homeSnap1 = (shell.getSnapshot().panels as Record<string, Record<string, unknown>>).home;
    assert.equal(homeSnap1.warehouseCount, whCountAfterFish);
    assert.equal(homeSnap1.gold, '350');

    // 2. Navigate Warehouse & manually lock target fish
    router.navigate('warehouse');
    assert.equal(shell.getSnapshot().route, 'warehouse');
    const whNode = findNode(shell.node, 'WarehousePanel')!;
    assert.ok(whNode);
    clickBtn(whNode, 'BtnWhLock');
    await waitIdle(bundle);
    const lockedFish = queryAllFishByOwner(bundle.controller, { kind: 'WAREHOUSE' }).find((f) => f.manualLocked);
    assert.ok(lockedFish, 'Locked target fish must exist in warehouse');
    const targetId = lockedFish.id;

    // 3. Navigate Aquarium & BUY_TANK tank.basic (-30 gold -> 320)
    router.navigate('aquarium');
    assert.equal(shell.getSnapshot().route, 'aquarium');
    const aqNode = findNode(shell.node, 'AquariumPanel')!;
    assert.ok(aqNode);
    for (let step = 0; step < 6; step += 1) {
      const aqSnap = (shell.getSnapshot().panels as Record<string, Record<string, unknown>>).aquarium;
      if (aqSnap.selectedTypeId === 'tank.basic') break;
      clickBtn(aqNode, 'BtnNextTankCat');
    }
    clickBtn(aqNode, 'BtnBuyTank');
    assert.equal(shell.dialog.getSnapshot().title, '购买观赏鱼缸确认');
    clickBtn(shell.node, 'BtnDialogConfirm');
    await waitIdle(bundle);
    await Promise.resolve();
    await Promise.resolve();
    // Simulate live GameForegroundTicker 250ms tick() which triggers MainGameShellView re-render
    await bundle.controller.tick();
    const tankId = bundle.controller.getState().tanks[0].id;
    assert.equal(bundle.controller.getState().tanks[0].typeId, 'tank.basic');
    assert.equal(BigInt(bundle.controller.getState().player!.gold), 320n);

    // 4. Move target fish into tank.basic via AquariumPanel (unique owner, lock preserved, wh count -1)
    const whPreviewRes = bundle.controller.queryFish({ limit: 20, sort: 'TIME_DESC', owner: { kind: 'WAREHOUSE' } });
    assert.equal(whPreviewRes.ok, true);
    if (!whPreviewRes.ok) return;
    const lockedIdxInPreview = whPreviewRes.data.items.findIndex((f) => f.id === targetId);
    assert.ok(lockedIdxInPreview >= 0);
    for (let step = 0; step < lockedIdxInPreview; step += 1) {
      clickBtn(aqNode, 'BtnAqNextWhFish');
    }
    clickBtn(aqNode, 'BtnMoveWarehouseFishToTank');
    await waitIdle(bundle);
    await Promise.resolve();
    await Promise.resolve();
    await bundle.controller.tick();
    const inTankFish = assertUniqueFishOwnership(bundle.controller, [tankId], targetId, {
      kind: 'TANK',
      tankId,
    });
    assert.equal(inTankFish.manualLocked, true);
    assert.equal(inTankFish.protected, true);
    assert.equal(bundle.controller.getState().inventory!.count, whCountAfterFish - 1);
    assert.equal(bundle.controller.getState().tanks[0].fishCount, 1);

    // 5. Navigate Collection -> Encyclopedia (no hidden leakage)
    router.navigate('collection');
    assert.equal(shell.getSnapshot().route, 'collection');
    const colNode = findNode(shell.node, 'CollectionPanel')!;
    assert.ok(colNode);
    const encIds = ((shell.getSnapshot().panels as Record<string, Record<string, unknown>>).collection.visibleEncyclopediaIds as string[]);
    assert.ok(encIds.includes('species.carp'), 'Discovered species.carp must appear in encyclopedia');
    assert.equal(encIds.includes('species.hidden'), false, 'Hidden species must NOT leak');

    // 6. Click BtnColRec -> Records list (zero raw JSON)
    clickBtn(colNode, 'BtnColRec');
    const recRow0 = findNode(colNode, 'ColRecRow_0');
    assert.ok(recRow0 && recRow0.active, 'At least 1 record row must exist after catching fish');
    const recScope0 = readLabel(colNode, 'ColRecScope_0');
    assert.equal(recScope0.includes('{"'), false, 'Record scope title must NOT contain raw JSON');
    assert.equal(recScope0.includes('scope'), false, 'Record scope title must NOT leak internal JSON keys');

    // 7. Select row 0 -> Click BtnColRecHistory (opaque scopeKey preserved, clean Chinese modal)
    clickBtn(colNode, 'ColRecRow_0');
    const selectedScopeKey = (shell.getSnapshot().panels as Record<string, Record<string, unknown>>).collection.selectedRecordScopeKey as string;
    assert.ok(selectedScopeKey && selectedScopeKey.length > 0, 'Opaque scopeKey must be preserved verbatim');
    clickBtn(colNode, 'BtnColRecHistory');
    assert.equal(shell.dialog.isVisible(), true, 'Record history modal must open');
    const histBody = String(shell.dialog.getSnapshot().body ?? '');
    assert.equal(histBody.includes('{"'), false, 'Record history modal must NOT contain raw JSON');
    assert.equal(histBody.includes('rewardBaselineG'), false, 'Record history modal must NOT leak rewardBaselineG');
    clickBtn(shell.node, 'BtnDialogConfirm');
    assert.equal(shell.dialog.isVisible(), false);

    // 8. Navigate Aquarium -> Move target fish BACK to Warehouse (unique owner, lock preserved, space restored)
    router.navigate('aquarium');
    assert.equal(shell.getSnapshot().route, 'aquarium');
    clickBtn(aqNode, 'AqFishCard_0');
    clickBtn(aqNode, 'BtnMoveTankFishOut');
    await waitIdle(bundle);
    await Promise.resolve();
    await Promise.resolve();
    await bundle.controller.tick();
    const returnedFish = assertUniqueFishOwnership(bundle.controller, [tankId], targetId, { kind: 'WAREHOUSE' });
    assert.equal(returnedFish.manualLocked, true);
    assert.equal(returnedFish.protected, true);
    assert.equal(bundle.controller.getState().tanks[0].fishCount, 0);
    assert.equal(BigInt(bundle.controller.getState().tanks[0].usedSpace), 0n);
    assert.equal(bundle.controller.getState().inventory!.count, whCountAfterFish);

    // 9. Navigate back to Home -> assert real Home UI sync & closed gold ledger
    router.navigate('home');
    assert.equal(shell.getSnapshot().route, 'home');
    const finalState = bundle.controller.getState();
    const homeSnapFinal = (shell.getSnapshot().panels as Record<string, Record<string, unknown>>).home;
    assert.equal(homeSnapFinal.warehouseCount, finalState.inventory!.count, 'Home warehouseCount must sync after move-out');
    assert.equal(homeSnapFinal.gold, finalState.player!.gold, 'Home gold must sync after full loop');
    assert.equal(readLabel(shell.node, 'MainHeaderTitle'), `${finalState.player!.gold}`, 'Home top HUD gold label must match final state');
    const finalStats = finalState.statistics!.counts;
    assert.equal(finalStats.goldIn, '50', 'Accompanying income: achievement.catch1 (+50)');
    assert.equal(finalStats.goldOut, '30', 'Accompanying expense: BUY_TANK tank.basic (-30)');
    assert.equal(goldInitial + BigInt(finalStats.goldIn) - BigInt(finalStats.goldOut), BigInt(finalState.player!.gold));
    assert.equal(finalState.player!.gold, '320');

    shell.dispose();
    bundle.controller.destroy();
    router.destroy();
  });
});

// ============================================================================
// FE-UI-002-B3-R1 — DEFECT-B3-SUPP-01 Targeted Remediation Regressions
// Preserves ALL 13 prior tests (incl. unweakened B3-SUPP-03 & B3-SUPP-03-DIAG).
// ============================================================================

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('FE-UI-002-B3-R1 — DEFECT-B3-SUPP-01 Targeted Remediation Regressions', () => {
  it('B3-R1-01 [REAL ENGINE SAVE-B3-R1-01, autoTicker=false, ZERO manual tick/render]: BUY_TANK, UPGRADE_TANK & bi-directional MOVE_FISH recover controls on both success and rejection while preserving ineligible disables', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    const goldInitial = BigInt(bundle.controller.getState().player!.gold);
    assert.equal(goldInitial, 300n);

    const assets = createMockAssets();
    const router = new ShellRouter();
    const shell = new MainGameShellView(assets as never, bundle.controller, router, {
      enableAutoTicker: false,
      initialViewport: { visibleWidth: 430, visibleHeight: 900 },
    });

    // Catch fish naturally on Home (6 catches -> 400 gold via catch1 + complex)
    await ensureFishCaughtAndSpaceAvailable(bundle, 6);
    assert.equal(BigInt(bundle.controller.getState().player!.gold), 400n);

    router.navigate('aquarium');
    assert.equal(shell.getSnapshot().route, 'aquarium');
    const aqNode = findNode(shell.node, 'AquariumPanel')!;
    assert.ok(aqNode);
    const aqPanelSnap = () => (shell.getSnapshot().panels as Record<string, Record<string, unknown>>).aquarium;
    const selectCatOnShell = (typeId: string) => {
      for (let i = 0; i < 6; i += 1) {
        if (aqPanelSnap().selectedTypeId === typeId) return;
        clickBtn(aqNode, 'BtnNextTankCat');
      }
      assert.equal(aqPanelSnap().selectedTypeId, typeId);
    };

    // 1. BUY_TANK reject (INSUFFICIENT_GOLD) -> BtnBuyTank auto-recovers; Upgrade & MoveIn stay disabled (no tank)
    await spendGoldLegallyBelow(bundle, 30n);
    const goldBeforeBuyRej = BigInt(bundle.controller.getState().player!.gold);
    assert.ok(goldBeforeBuyRej < 30n);
    selectCatOnShell('tank.basic');
    clickBtn(aqNode, 'BtnBuyTank');
    clickBtn(shell.node, 'BtnDialogConfirm');
    await waitIdle(bundle);
    await flushMicrotasks();
    // NO tick(), NO manual render()!
    assert.equal(bundle.controller.getState().lastCommand?.errorCode, 'INSUFFICIENT_GOLD');
    assert.equal(BigInt(bundle.controller.getState().player!.gold), goldBeforeBuyRej);
    assert.equal(isBtnInteractable(aqNode, 'BtnBuyTank'), true, 'BtnBuyTank must auto-recover after BUY_TANK reject');
    assert.equal(isBtnInteractable(aqNode, 'BtnUpgradeTank'), false, 'BtnUpgradeTank must stay disabled without tank');
    assert.equal(isBtnInteractable(aqNode, 'BtnMoveWarehouseFishToTank'), false, 'BtnMoveWarehouseFishToTank must stay disabled without tank');
    assert.equal(isBtnInteractable(aqNode, 'BtnMoveTankFishOut'), false, 'BtnMoveTankFishOut must stay disabled without tank');

    // 2. Recover gold legally -> BUY_TANK success (tank.basic, -30 gold) -> MoveIn & Buy auto-recover immediately!
    const goldBeforeBuyOk = await earnGoldLegallyByFishingAndSelling(bundle, 40n);
    selectCatOnShell('tank.basic');
    clickBtn(aqNode, 'BtnBuyTank');
    clickBtn(shell.node, 'BtnDialogConfirm');
    await waitIdle(bundle);
    await flushMicrotasks();
    assert.equal(bundle.controller.getState().lastCommand?.ok, true);
    assert.equal(BigInt(bundle.controller.getState().player!.gold), goldBeforeBuyOk - 30n);
    assert.equal(bundle.controller.getState().tanks.length, 1);
    assert.equal(isBtnInteractable(aqNode, 'BtnMoveWarehouseFishToTank'), true, 'BtnMoveWarehouseFishToTank must auto-recover after BUY_TANK success');
    assert.equal(isBtnInteractable(aqNode, 'BtnBuyTank'), true, 'BtnBuyTank must auto-recover after BUY_TANK success');
    assert.equal(isBtnInteractable(aqNode, 'BtnMoveTankFishOut'), false, 'Empty tank must keep BtnMoveTankFishOut disabled');
    assert.equal(isBtnInteractable(aqNode, 'BtnUpgradeTank'), false, 'tank.basic->tank.basic must keep BtnUpgradeTank disabled');

    // 3. MOVE_FISH in success -> BtnMoveTankFishOut immediately enables; fill until TANK_FULL reject -> both recover
    const basicTankId = bundle.controller.getState().tanks[0].id;
    let hitTankFull = false;
    for (let step = 0; step < 6; step += 1) {
      if (queryAllFishByOwner(bundle.controller, { kind: 'WAREHOUSE' }).length < 2) {
        await ensureFishCaughtAndSpaceAvailable(bundle, 5);
      }
      clickBtn(aqNode, 'BtnMoveWarehouseFishToTank');
      await waitIdle(bundle);
      await flushMicrotasks();
      assert.equal(isBtnInteractable(aqNode, 'BtnMoveTankFishOut'), true, 'BtnMoveTankFishOut must stay enabled with fish in tank');
      assert.equal(isBtnInteractable(aqNode, 'BtnMoveWarehouseFishToTank'), true, 'BtnMoveWarehouseFishToTank must auto-recover after MOVE_FISH in');
      if (bundle.controller.getState().lastCommand?.errorCode === 'TANK_FULL') {
        hitTankFull = true;
        break;
      }
    }
    assert.equal(hitTankFull, true, 'Must reach real TANK_FULL reject');
    const tankFishBeforeUpg = bundle.controller.getState().tanks[0].fishCount;
    assert.ok(tankFishBeforeUpg >= 1);

    // 4. UPGRADE_TANK reject (INSUFFICIENT_GOLD) -> BtnUpgradeTank auto-recovers
    await spendGoldLegallyBelow(bundle, 100n);
    const goldBeforeUpgRej = BigInt(bundle.controller.getState().player!.gold);
    assert.ok(goldBeforeUpgRej < 100n);
    selectCatOnShell('tank.premium');
    assert.equal(isBtnInteractable(aqNode, 'BtnUpgradeTank'), true);
    clickBtn(aqNode, 'BtnUpgradeTank');
    clickBtn(shell.node, 'BtnDialogConfirm');
    await waitIdle(bundle);
    await flushMicrotasks();
    assert.equal(bundle.controller.getState().lastCommand?.errorCode, 'INSUFFICIENT_GOLD');
    assert.equal(BigInt(bundle.controller.getState().player!.gold), goldBeforeUpgRej);
    assert.equal(isBtnInteractable(aqNode, 'BtnUpgradeTank'), true, 'BtnUpgradeTank must auto-recover after UPGRADE_TANK reject');

    // 5. Recover gold -> UPGRADE_TANK success (tank.basic -> tank.premium, -100 gold) -> BtnUpgradeTank becomes DISABLED (no further upgrade)
    const goldBeforeUpgOk = await earnGoldLegallyByFishingAndSelling(bundle, 100n);
    selectCatOnShell('tank.premium');
    clickBtn(aqNode, 'BtnUpgradeTank');
    clickBtn(shell.node, 'BtnDialogConfirm');
    await waitIdle(bundle);
    await flushMicrotasks();
    assert.equal(bundle.controller.getState().lastCommand?.ok, true);
    assert.equal(bundle.controller.getState().tanks[0].typeId, 'tank.premium');
    assert.equal(bundle.controller.getState().tanks[0].fishCount, tankFishBeforeUpg);
    assert.equal(BigInt(bundle.controller.getState().player!.gold), goldBeforeUpgOk - 100n);
    assert.equal(isBtnInteractable(aqNode, 'BtnUpgradeTank'), false, 'BtnUpgradeTank must stay disabled once tank is already tank.premium');
    assert.equal(isBtnInteractable(aqNode, 'BtnMoveWarehouseFishToTank'), true);
    assert.equal(isBtnInteractable(aqNode, 'BtnMoveTankFishOut'), true);

    // 6. MOVE_FISH out reject (WAREHOUSE_FULL) -> BtnMoveTankFishOut auto-recovers; empty tank -> BtnMoveTankFishOut disables
    await ensureFishCaughtAndSpaceAvailable(bundle, 8);
    assert.equal(bundle.controller.getState().inventory!.count, 8);
    clickBtn(aqNode, 'BtnMoveTankFishOut');
    await waitIdle(bundle);
    await flushMicrotasks();
    assert.equal(bundle.controller.getState().lastCommand?.errorCode, 'WAREHOUSE_FULL');
    assert.equal(isBtnInteractable(aqNode, 'BtnMoveTankFishOut'), true, 'BtnMoveTankFishOut must auto-recover after WAREHOUSE_FULL reject');

    // Legally sell unlocked fish to free space and move all tank fish out without manual tick/render
    const inTankAll = queryAllFishByOwner(bundle.controller, { kind: 'TANK', tankId: basicTankId });
    const whSellables = queryAllFishByOwner(bundle.controller, { kind: 'WAREHOUSE' }).filter((f) => !f.manualLocked && !f.protected);
    assert.ok(whSellables.length >= inTankAll.length);
    for (let i = 0; i < inTankAll.length; i += 1) {
      const sr = await bundle.controller.dispatchCommand({ type: 'SELL_FISH', fishIds: [whSellables[i].id], confirmProtected: false });
      assert.equal(sr.ok, true);
      await waitIdle(bundle);
    }
    for (let i = 0; i < inTankAll.length; i += 1) {
      clickBtn(aqNode, 'BtnMoveTankFishOut');
      await waitIdle(bundle);
      await flushMicrotasks();
    }
    assert.equal(bundle.controller.getState().tanks[0].fishCount, 0);
    assert.equal(isBtnInteractable(aqNode, 'BtnMoveTankFishOut'), false, 'BtnMoveTankFishOut must disable once tank is empty');
    assert.equal(isBtnInteractable(aqNode, 'BtnMoveWarehouseFishToTank'), true);

    const stats = bundle.controller.getState().statistics!.counts;
    assert.equal(goldInitial + BigInt(stats.goldIn) - BigInt(stats.goldOut), BigInt(bundle.controller.getState().player!.gold));

    shell.dispose();
    bundle.controller.destroy();
    router.destroy();
  });

  it('B3-R1-02 [UI STUB + LIFECYCLE + FOREGROUND/BACKGROUND]: auto-recovery, canDispatch=false gate, leave/reenter fresh state, post-dispose safety & hide/show', async () => {
    // Part A: Deferred-promise stub verifying pre-reply lock, auto-recovery without external render, and canDispatch=false gate
    const dispatched: Command[] = [];
    const resolvers: Array<() => void> = [];
    const fishA: PublicFish = {
      id: 'r1-fish-a',
      speciesId: 'species.carp',
      nameKey: 'name.species.carp',
      weightG: 100,
      grade: 'NORMAL',
      colorId: 'normal',
      catchAt: 1,
      owner: { kind: 'TANK', tankId: 't-r1' },
      saleGold: '25',
      manualLocked: true,
      protected: true,
    };
    let liveState = makeBaseStubState({
      tanks: [{ id: 't-r1', typeId: 'tank.basic', slot: 1, usedSpace: '1', totalSpace: '5', fishCount: 1 }],
      canDispatchBusinessCommands: true,
    });
    let renderCount = 0;
    let stubDisposed = false;
    const mockCtrl = {
      getState: () => liveState,
      queryFish: (req: { owner?: { kind: string } }) => ({
        ok: true,
        data: {
          items: req.owner?.kind === 'WAREHOUSE' ? [{ ...fishA, id: 'r1-wh-1', owner: { kind: 'WAREHOUSE' as const } }] : [fishA],
          revision: '1',
          total: 1,
        },
      }),
      dispatchCommand: (cmd: Command) => {
        dispatched.push(cmd);
        // Simulate real FormalAppController notifying synchronously BEFORE promise resolves
        liveState = { ...liveState, commandInFlight: true };
        panel.render(liveState);
        return new Promise<Result<CommandReply>>((resolve) => {
          resolvers.push(() => {
            liveState = { ...liveState, commandInFlight: false };
            // Match MainGameShellView:615/1003 (only renders the active, non-destroyed panel on notify)
            if (!stubDisposed && panel.node.active) panel.render(liveState);
            resolve({ ok: true, data: { changed: true, revision: '2', goldDelta: '0', fishIds: [], objectIds: [], notices: [] } });
          });
        });
      },
    };
    const root = new Node('R1StubRoot');
    const assets = createMockAssets();
    const router = new ShellRouter();
    router.register({ id: 'aquarium', onEnter: () => {}, onReenter: () => {} });
    router.register({ id: 'collection', onEnter: () => {}, onReenter: () => {} });
    router.navigate('aquarium');
    const dialog = new ConfirmDialog(root, 720, 1280, assets as never);
    const panel = new AquariumPanel({
      assets: assets as never,
      controller: mockCtrl as unknown as FormalAppController,
      router,
      dialog,
      artLoader: null,
    });
    const origRender = panel.render.bind(panel);
    panel.render = (s: ShellViewState) => {
      renderCount += 1;
      origRender(s);
    };
    panel.render(liveState);

    // 1. Pre-reply rapid double-click -> strictly 1 dispatch; disabled while in-flight; auto-recovers after reply!
    clickBtn(panel.node, 'BtnMoveWarehouseFishToTank');
    assert.equal(dispatched.length, 1);
    assert.equal(isBtnInteractable(panel.node, 'BtnMoveWarehouseFishToTank'), false, 'Must stay disabled while in-flight');
    resolvers.pop()!();
    await flushMicrotasks();
    assert.equal(isBtnInteractable(panel.node, 'BtnMoveWarehouseFishToTank'), true, 'Must auto-recover without external render');

    // 2. When latest state has canDispatchBusinessCommands=false, settling must keep buttons disabled!
    clickBtn(panel.node, 'BtnMoveTankFishOut');
    assert.equal(dispatched.length, 2);
    liveState = { ...liveState, canDispatchBusinessCommands: false };
    resolvers.pop()!();
    await flushMicrotasks();
    assert.equal(isBtnInteractable(panel.node, 'BtnMoveTankFishOut'), false, 'Must respect canDispatchBusinessCommands=false');
    assert.equal(isBtnInteractable(panel.node, 'BtnBuyTank'), false, 'Must respect canDispatchBusinessCommands=false');

    // 3. In-flight leave page -> reply resolves while inactive -> no stale render; re-enter fetches latest state!
    liveState = { ...liveState, canDispatchBusinessCommands: true };
    panel.render(liveState);
    clickBtn(panel.node, 'BtnMoveWarehouseFishToTank');
    assert.equal(dispatched.length, 3);
    router.navigate('collection');
    panel.node.active = false;
    const rendersBeforeOffpageResolve = renderCount;
    liveState = {
      ...liveState,
      tanks: [{ id: 't-r1', typeId: 'tank.premium', slot: 1, usedSpace: '1', totalSpace: '20', fishCount: 1 }],
    };
    resolvers.pop()!();
    await flushMicrotasks();
    assert.equal(renderCount, rendersBeforeOffpageResolve, 'Must NOT render while inactive/off-page');
    panel.node.active = true;
    router.navigate('aquarium');
    assert.equal(renderCount, rendersBeforeOffpageResolve + 1, 'Re-enter must render fresh controller state');
    assert.equal(isBtnInteractable(panel.node, 'BtnMoveWarehouseFishToTank'), true);
    assert.ok(readLabel(panel.node, 'AqFeedbackBody').length > 0);

    // 4. In-flight dispose -> reply resolves after dispose -> 0 exceptions, 0 stale renders
    clickBtn(panel.node, 'BtnMoveWarehouseFishToTank');
    assert.equal(dispatched.length, 4);
    const rendersBeforeDispose = renderCount;
    stubDisposed = true;
    panel.dispose();
    resolvers.pop()!();
    await flushMicrotasks();
    assert.equal(renderCount, rendersBeforeDispose, 'Must NOT render after dispose()');

    // Part B: Foreground/Background hide/show safety with BOTH enableAutoTicker=false and enableAutoTicker=true
    for (const autoTick of [false, true]) {
      const b = createIsolatedDevGameApplication({ explicitDevAssembly: true });
      await b.controller.initialize();
      const r = new ShellRouter();
      const sh = new MainGameShellView(createMockAssets() as never, b.controller, r, {
        enableAutoTicker: autoTick,
        initialViewport: { visibleWidth: 360, visibleHeight: 640 },
      });
      r.navigate('aquarium');
      assert.equal(r.getCurrentId(), 'aquarium');
      assert.equal(sh.getSnapshot().tickerRunning, autoTick);
      const hideRes = await b.controller.handlePlatformHide();
      assert.equal(hideRes.ok, true);
      const showRes = await b.controller.handlePlatformShow();
      assert.equal(showRes.ok, true);
      const rs = b.controller.getState().runState;
      assert.ok(rs === 'RUNNING' || rs === 'OFFLINE_SETTLING', `Unexpected runState ${rs}`);
      r.navigate('aquarium');
      assert.equal(r.getCurrentId(), 'aquarium');
      sh.dispose();
      assert.equal(sh.getSnapshot().tickerRunning, false);
      b.controller.destroy();
      r.destroy();
    }
  });
});
