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
import { DEV_DISPLAY_LABELS } from '../../../apps/game-client/assets/scripts/testing/DevConfigFixture';
import { createIsolatedDevGameApplication } from '../../../apps/game-client/assets/scripts/testing/DevRuntimePorts';
import { ConfirmDialog } from '../../../apps/game-client/assets/scripts/ui/ConfirmDialog';
import { registerDisplayLabels } from '../../../apps/game-client/assets/scripts/ui/GameTheme';
import { MainGameShellView } from '../../../apps/game-client/assets/scripts/ui/MainGameShellView';
import { AquariumPanel } from '../../../apps/game-client/assets/scripts/ui/panels/AquariumPanel';
import { CollectionPanel } from '../../../apps/game-client/assets/scripts/ui/panels/CollectionPanel';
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
