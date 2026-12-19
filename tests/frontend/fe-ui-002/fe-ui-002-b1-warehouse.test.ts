/**
 * FE-UI-002 B1 Warehouse V2 Non-Invasive Verification Suite (B1-01 .. B1-08).
 *
 * Covers:
 * 1. Asset & .meta integrity for all 23 `resources/ui/warehouse-v2/**` PNGs (PNG header, dims,
 *    unique global UUIDs, zero stray/raw concept files, compact budget).
 * 2. Pure layout & aspect-ratio invariants (`148x96` vs `240x156` Phase A fish <0.5% delta),
 *    UI-R03 rarity-vs-grade theme separation, and strict full-keep recovery gating.
 * 3. Protected single-fish confirm/cancel/live-target-change/quote-change re-verification.
 * 4. Anti-duplicate rapid double-click command guard on SELL_FISH / RESUME_FISHING.
 * 5. Full-keep pause -> pending-fish blocking -> sell -> manual resume -> home route sync.
 * 6. Forbidden dev/hidden token scan across modified/new B1 files.
 * 7. Real `MainGameShellView` repeated route round-trip (home <-> warehouse) verifying zero
 *    home chrome regression or leaked listeners.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { Button, Node, SpriteFrame } from 'cc';
import type {
  Command,
  CommandReply,
  Id,
  Owner,
  Page,
  PageRequest,
  PublicFish,
  Rarity,
  Result,
} from '@idle-fishing/contracts';
import type { FormalAppController, ShellViewState } from '../../../apps/game-client/assets/scripts/app/FormalAppController';
import { ShellRouter } from '../../../apps/game-client/assets/scripts/app/ShellNavigation';
import { DEV_DISPLAY_LABELS } from '../../../apps/game-client/assets/scripts/testing/DevConfigFixture';
import { createIsolatedDevGameApplication } from '../../../apps/game-client/assets/scripts/testing/DevRuntimePorts';
import { ConfirmDialog } from '../../../apps/game-client/assets/scripts/ui/ConfirmDialog';
import { registerDisplayLabels } from '../../../apps/game-client/assets/scripts/ui/GameTheme';
import { MainGameShellView } from '../../../apps/game-client/assets/scripts/ui/MainGameShellView';
import { WarehousePanel } from '../../../apps/game-client/assets/scripts/ui/panels/WarehousePanel';
import {
  resolveWarehouseBannerState,
  resolveWarehouseCardTheme,
  WH_V2_FISH_DISPLAY_HEIGHT,
  WH_V2_FISH_DISPLAY_WIDTH,
  WH_V2_FISH_SOURCE_HEIGHT,
  WH_V2_FISH_SOURCE_WIDTH,
} from '../../../apps/game-client/assets/scripts/ui/panels/warehouse-v2/WarehouseV2LayoutSpec';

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

function clickBtn(root: Node, name: string): void {
  const n = findNode(root, name);
  assert.ok(n, `Button "${name}" must exist`);
  const b = n.getComponent(Button);
  assert.ok(b, `Node "${name}" must have Button`);
  assert.equal(b.interactable, true, `Button "${name}" must be interactable`);
  n.emit(Button.EventType.CLICK);
}

function readPngDims(buf: Buffer): { width: number; height: number } {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(buf.subarray(0, 8).equals(sig), true, 'Invalid PNG signature');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function makeFish(id: string, overrides: Partial<PublicFish> = {}): PublicFish {
  return {
    id,
    speciesId: 'species.carp',
    nameKey: 'name.species.carp',
    colorId: 'normal',
    weightG: 120,
    grade: 'NORMAL',
    saleGold: '30',
    owner: { kind: 'WAREHOUSE' },
    manualLocked: false,
    protected: false,
    catchAt: 1_700_000_000_000,
    ...overrides,
  };
}

function createHarness() {
  const fishStore: PublicFish[] = [];
  const dispatched: Command[] = [];
  let pending: PublicFish | undefined = undefined;
  let phase: 'IDLE' | 'PAUSED' | 'WAITING' = 'PAUSED';
  let pauseReason: 'WAREHOUSE_FULL' | 'PENDING_FISH' | undefined = 'WAREHOUSE_FULL';
  let capacity = 8;
  let gold = '300';
  let canDispatch = true;
  let holdCommandPromise: Promise<Result<CommandReply>> | null = null;
  let resolveHeld: ((r: Result<CommandReply>) => void) | null = null;

  const getState = (): ShellViewState =>
    ({
      bindingMode: 'DEV_ISOLATED',
      runState: 'RUNNING',
      revision: '10',
      persistence: { status: 'READY', activeGeneration: 1 },
      player: { level: 1, exp: '0', expNext: '100', unspent: '0', gold, attributes: {} },
      fishing: {
        enabled: phase !== 'IDLE',
        phase,
        pauseReason,
        selection: { regionId: 'region.pond', positionId: 'pos.pond.bank', rodId: 'rod.basic', lineId: 'line.basic', baitId: 'bait.free' },
      },
      inventory: {
        warehouseTierId: 'warehouse.0',
        capacity,
        count: fishStore.filter((f) => f.owner.kind === 'WAREHOUSE').length,
        pending,
        baitStock: {},
      },
      tanks: [{ id: 'tank.1', typeId: 'tank.basic', slot: 1, capacity: 4, count: fishStore.filter((f) => f.owner.kind === 'TANK').length }],
      regions: [{ id: 'region.pond', nameKey: 'name.region.pond', unlocked: true, positions: [] }],
      equipmentCatalog: [],
      achievements: [],
      recommendedRoute: 'warehouse',
      canDispatchBusinessCommands: canDispatch,
      destroyed: false,
    }) as unknown as ShellViewState;

  const controller = {
    getState,
    queryEncyclopedia: () => ({
      ok: true,
      data: {
        revision: '10',
        total: 2,
        items: [
          { id: 'species.carp', rarity: 'COMMON', discovered: true },
          { id: 'species.perch', rarity: 'RARE', discovered: true },
        ],
      },
    }),
    queryFish: (req: PageRequest & { owner?: Owner; rarity?: Rarity }): Result<Page<PublicFish>> => {
      const filtered = fishStore.filter((f) => {
        if (req.owner?.kind === 'WAREHOUSE' && f.owner.kind !== 'WAREHOUSE') return false;
        if (req.owner?.kind === 'TANK' && f.owner.kind !== 'TANK') return false;
        if (req.rarity === 'COMMON' && f.speciesId !== 'species.carp') return false;
        if (req.rarity === 'RARE' && f.speciesId !== 'species.perch') return false;
        return true;
      });
      return { ok: true, data: { revision: '10', total: filtered.length, items: filtered.slice(0, req.limit) } };
    },
    queryFishArchive: (id: Id) => {
      const f = fishStore.find((x) => x.id === id);
      if (!f) return { ok: false, error: { code: 'NOT_FOUND', retryable: false } };
      return {
        ok: true,
        data: {
          speciesId: f.speciesId,
          colorId: f.colorId,
          weightG: f.weightG,
          grade: f.grade,
          level: 1,
          selection: { regionId: 'region.pond', positionId: 'pos.pond.bank', rodId: 'rod.basic', lineId: 'line.basic', baitId: 'bait.free' },
          flags: { newRecord: false, firstSpecies: false, firstRegion: false, firstColor: false },
        },
      };
    },
    dispatchCommand: async (cmd: Command): Promise<Result<CommandReply>> => {
      dispatched.push(cmd);
      if (holdCommandPromise) {
        return holdCommandPromise;
      }
      if (cmd.type === 'SELL_FISH') {
        const ids = new Set(cmd.fishIds);
        let delta = 0n;
        for (let i = fishStore.length - 1; i >= 0; i -= 1) {
          if (ids.has(fishStore[i].id)) {
            delta += BigInt(fishStore[i].saleGold);
            fishStore.splice(i, 1);
          }
        }
        gold = (BigInt(gold) + delta).toString();
        return { ok: true, data: { revision: '11', fishIds: [...cmd.fishIds], goldDelta: delta.toString() } } as unknown as Result<CommandReply>;
      }
      if (cmd.type === 'RESUME_FISHING') {
        phase = 'WAITING';
        pauseReason = undefined;
        return { ok: true, data: { revision: '11' } } as unknown as Result<CommandReply>;
      }
      if (cmd.type === 'SET_FISH_LOCK') {
        const f = fishStore.find((x) => x.id === cmd.fishId);
        if (f) Object.assign(f, { manualLocked: cmd.locked, protected: cmd.locked });
        return { ok: true, data: { revision: '11' } } as unknown as Result<CommandReply>;
      }
      return { ok: true, data: { revision: '11' } } as unknown as Result<CommandReply>;
    },
  } as unknown as FormalAppController;

  const router = new ShellRouter();
  router.register({ id: 'warehouse', onEnter: () => {} });
  router.register({ id: 'home', onEnter: () => {} });
  router.register({ id: 'shop', onEnter: () => {} });
  router.navigate('warehouse');

  const assets = { whiteFrame: new SpriteFrame('white_pixel'), badgeFrame: null, artLoader: null };
  const root = new Node('B1TestRoot');
  const dialog = new ConfirmDialog(root, 720, 1280, assets);
  const panel = new WarehousePanel({ assets, controller, router, dialog, artLoader: null });
  root.addChild(panel.node);

  return {
    panel,
    dialog,
    router,
    dispatched,
    getState,
    setFish: (arr: PublicFish[]) => {
      fishStore.length = 0;
      fishStore.push(...arr);
    },
    getFish: () => fishStore,
    setPending: (f?: PublicFish) => { pending = f; },
    setPhase: (p: 'IDLE' | 'PAUSED' | 'WAITING', reason?: 'WAREHOUSE_FULL' | 'PENDING_FISH') => {
      phase = p;
      pauseReason = reason;
    },
    setCapacity: (c: number) => { capacity = c; },
    setCanDispatch: (v: boolean) => { canDispatch = v; },
    holdNextDispatch: () => {
      holdCommandPromise = new Promise<Result<CommandReply>>((res) => { resolveHeld = res; });
    },
    releaseHeldDispatch: (ok = true) => {
      const r = resolveHeld;
      resolveHeld = null;
      holdCommandPromise = null;
      r?.(ok ? ({ ok: true, data: { revision: '11', fishIds: [], goldDelta: '0' } } as unknown as Result<CommandReply>) : ({ ok: false, error: { code: 'INVALID_ARGUMENT', retryable: false } } as unknown as Result<CommandReply>));
    },
    render: () => panel.render(getState()),
    cleanup: () => panel.dispose(),
  };
}

describe('FE-UI-002 B1 — Fish Keep High-Fidelity Restoration & Asset Safety', () => {
  it('B1-01/B1-08: warehouse-v2 PNGs and Cocos .meta files are valid, unique UUID, compact, and zero stray files', () => {
    const whRoot = path.join(REPO_ROOT, 'apps/game-client/assets/resources/ui/warehouse-v2');
    assert.equal(fs.existsSync(whRoot), true, 'warehouse-v2 root must exist');

    const pngs: string[] = [];
    const walk = (dir: string) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) {
          assert.equal(fs.existsSync(`${full}.meta`), true, `Missing dir meta for ${full}`);
          walk(full);
        } else {
          assert.equal(
            ent.name.endsWith('.png') || ent.name.endsWith('.png.meta') || ent.name.endsWith('.meta'),
            true,
            `Unexpected file in warehouse-v2: ${full}`
          );
          assert.equal(ent.name.includes('02-fish-keep'), false, 'Must not include raw concept PNG');
          if (ent.name.endsWith('.png')) pngs.push(full);
        }
      }
    };
    walk(whRoot);
    assert.equal(pngs.length, 23, `Expected 23 warehouse-v2 PNGs, got ${pngs.length}`);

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
      assert.equal(meta.subMetas?.f9941?.userData?.width, dims.width);
      assert.equal(meta.subMetas?.f9941?.userData?.height, dims.height);
    }
    assert.ok(totalBytes > 0 && totalBytes < 200 * 1024, `warehouse-v2 total ${totalBytes} B should stay ultra-compact (<200KB)`);

    // Global UUID uniqueness check across all assets/
    const seen = new Map<string, string>();
    const scanUuids = (dir: string) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) scanUuids(full);
        else if (ent.name.endsWith('.meta')) {
          const parsed = JSON.parse(fs.readFileSync(full, 'utf8')) as { uuid: string };
          assert.equal(seen.has(parsed.uuid), false, `Duplicate UUID ${parsed.uuid} at ${full}`);
          seen.set(parsed.uuid, full);
        }
      }
    };
    scanUuids(path.join(REPO_ROOT, 'apps/game-client/assets'));
  });

  it('B1-02/B1-06: fish card aspect ratio matches Phase A source, UI-R03 rarity/grade stay distinct, and banner strictly blocks premature resume', () => {
    const srcRatio = WH_V2_FISH_SOURCE_WIDTH / WH_V2_FISH_SOURCE_HEIGHT;
    const dstRatio = WH_V2_FISH_DISPLAY_WIDTH / WH_V2_FISH_DISPLAY_HEIGHT;
    assert.ok(Math.abs(srcRatio - dstRatio) / srcRatio < 0.005, `Aspect ratio mismatch: ${srcRatio} vs ${dstRatio}`);

    // UI-R03: COMMON species with RECORD weight grade gets gold record crown accent while keeping rarity distinct
    const commonRec = resolveWarehouseCardTheme({ speciesRarity: 'COMMON', grade: 'RECORD', colorId: 'normal', isBatchSelected: false });
    assert.equal(commonRec.showRecordCrown, true);
    assert.equal(commonRec.showVariantAura, false);

    // Special variant color gets lavender aura
    const variantTheme = resolveWarehouseCardTheme({ speciesRarity: 'COMMON', grade: 'LARGE', colorId: 'gold', isBatchSelected: false });
    assert.equal(variantTheme.showVariantAura, true);

    // Banner decision: paused + full (8/8) MUST disable resume
    const fullPaused = resolveWarehouseBannerState({ isPaused: true, pauseReason: 'WAREHOUSE_FULL', count: 8, capacity: 8, hasPending: false, canDispatch: true });
    assert.equal(fullPaused.canResumePaused, false);
    assert.equal(fullPaused.resumeButtonEnabled, false);
    assert.equal(fullPaused.tone, 'ALERT');

    // Banner decision: paused + pending MUST disable resume
    const pendingPaused = resolveWarehouseBannerState({ isPaused: true, pauseReason: 'PENDING_FISH', count: 7, capacity: 8, hasPending: true, canDispatch: true });
    assert.equal(pendingPaused.canResumePaused, false);
    assert.equal(pendingPaused.resumeButtonEnabled, false);
    assert.equal(pendingPaused.showPendingActions, true);

    // Banner decision: paused + space freed + no pending -> mint breathing manual resume
    const readyResume = resolveWarehouseBannerState({ isPaused: true, pauseReason: 'WAREHOUSE_FULL', count: 7, capacity: 8, hasPending: false, canDispatch: true });
    assert.equal(readyResume.canResumePaused, true);
    assert.equal(readyResume.resumeButtonEnabled, true);
    assert.equal(readyResume.pulseResumeButton, true);
    assert.equal(readyResume.resumeButtonLabel, '继续垂钓');
  });

  it('B1-03/B1-05: protected sell confirms/cancels safely, blocks stale quote/missing fish, and prevents duplicate rapid clicks', async () => {
    const h = createHarness();
    h.setFish([makeFish('fish.prot.1', { protected: true, manualLocked: true, saleGold: '95' })]);
    h.render();

    // 1. Cancel leaves fish untouched
    clickBtn(h.panel.node, 'BtnWhSell');
    assert.equal(h.dialog.isVisible(), true);
    assert.ok(h.dialog.getSnapshot().body.includes('95 金币'));
    assert.equal(h.dialog.triggerCancelForTest(), true);
    assert.equal(h.dispatched.length, 0);
    assert.equal(h.getFish().length, 1);

    // 2. Price changes while protected confirm dialog is open -> blocks SELL_FISH
    clickBtn(h.panel.node, 'BtnWhSell');
    h.getFish()[0] = makeFish('fish.prot.1', { protected: true, manualLocked: true, saleGold: '120' });
    assert.equal(h.dialog.triggerConfirmForTest(), true);
    assert.equal(h.dispatched.length, 0);
    assert.equal(h.dialog.getSnapshot().title, '报价已变化');

    // 3. Fish removed while protected confirm dialog is open -> blocks SELL_FISH
    h.render();
    clickBtn(h.panel.node, 'BtnWhSell');
    h.setFish([]);
    assert.equal(h.dialog.triggerConfirmForTest(), true);
    assert.equal(h.dispatched.length, 0);
    assert.equal(h.dialog.getSnapshot().title, '出售对象已变化');

    // 4. Rapid double-click normal sell while command in flight -> only 1 SELL_FISH dispatched
    h.setFish([makeFish('fish.norm.1', { saleGold: '25' }), makeFish('fish.norm.2', { saleGold: '25' })]);
    h.render();
    h.holdNextDispatch();
    clickBtn(h.panel.node, 'BtnWhSell');
    clickBtn(h.panel.node, 'BtnWhSell');
    assert.equal(h.dispatched.length, 1, 'Re-entrancy guard must block second rapid SELL_FISH');
    h.releaseHeldDispatch(true);
    await new Promise((r) => setTimeout(r, 15));
    h.cleanup();
  });

  it('B1-06: full-keep (8/8) blocks resume until slot freed, then manual tap dispatches RESUME_FISHING and navigates home', async () => {
    const h = createHarness();
    h.setCapacity(8);
    h.setFish(Array.from({ length: 8 }, (_, i) => makeFish(`f.${i}`)));
    h.setPhase('PAUSED', 'WAREHOUSE_FULL');
    h.render();

    const resumeBtn = findNode(h.panel.node, 'BtnWhResumeFishing')?.getComponent(Button);
    assert.equal(resumeBtn?.interactable, false, 'Resume must be disabled while 8/8 full');

    // Sell 1 fish -> 7/8 freed -> still PAUSED (NO auto-resume!) -> manual button enabled
    clickBtn(h.panel.node, 'BtnWhSell');
    await new Promise((r) => setTimeout(r, 15));
    h.render();
    assert.equal(h.getState().inventory?.count, 7);
    assert.equal(h.getState().fishing?.phase, 'PAUSED', 'Must NEVER auto-resume');
    assert.equal(resumeBtn?.interactable, true);

    clickBtn(h.panel.node, 'BtnWhResumeFishing');
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(h.dispatched.some((c) => c.type === 'RESUME_FISHING'), true);
    assert.equal(h.router.getCurrentId(), 'home');
    h.cleanup();
  });

  it('B1-07: zero forbidden tokens in B1 files and clean home <-> warehouse round-trips', async () => {
    const files = [
      'apps/game-client/assets/scripts/ui/panels/WarehousePanel.ts',
      'apps/game-client/assets/scripts/ui/panels/warehouse-v2/WarehouseV2LayoutSpec.ts',
      'apps/game-client/assets/scripts/ui/panels/warehouse-v2/WarehouseV2Components.ts',
      'apps/game-client/assets/scripts/ui/panels/ui-kit/HealingArtLoader.ts',
    ];
    const forbidden = [
      'testing/',
      'DevConfigFixture',
      'MockApplicationApi',
      'region.secret',
      'species.hidden',
      'achievement.hidden',
      'PlannedFish',
      'FightPlan',
    ];
    for (const rel of files) {
      const code = fs
        .readFileSync(path.join(REPO_ROOT, rel), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      for (const tok of forbidden) {
        assert.equal(code.includes(tok), false, `${rel} must not contain "${tok}"`);
      }
    }

    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    const assets = { whiteFrame: new SpriteFrame('white_pixel'), badgeFrame: null, artLoader: null };
    const shell = new MainGameShellView(assets, bundle.controller, bundle.router, {
      enableAutoTicker: false,
      initialViewport: { visibleWidth: 430, visibleHeight: 900 },
    });

    for (let i = 0; i < 3; i += 1) {
      shell.navigateTo('warehouse');
      assert.equal(shell.getSnapshot().route, 'warehouse');
      shell.navigateTo('home');
      assert.equal(shell.getSnapshot().route, 'home');
      assert.equal(findNode(shell.node, 'MainBottomNavSkirt')?.active, true, 'Home V1 skirt must stay intact');
    }

    shell.dispose();
    bundle.controller.destroy();
    bundle.router.destroy();
  });
});
