/**
 * FE-UI-001 Checkpoint B-R1 Executable Behavioral Verification Suite (BR1-T01 .. BR1-T08).
 *
 * Strictly exercises real `WarehousePanel` & `ConfirmDialog` UI clicks and state transitions:
 * - Group 1 (BR1-T01 .. BR1-T07): Controlled isolated paginated ReadApi / dispatch test doubles
 *   proving pagination cursor traversal, STALE_REVISION handling, anomaly rejection, zero partial
 *   dispatch, confirmation-window re-verification, and exact command parameters/IDs across
 *   0 / 1 / 20 / 21 / 25 / 50 / 51 / 60 / 65 counts & page-limit boundaries.
 * - Group 2 (BR1-T08): Real unmodified BE-009 engine + FormalAppController + DevConfigFixture E2E
 *   through legal 25-slot & 60-slot warehouse expansion, real catches, tank move, lock & batch sell.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Button, Node, SpriteFrame } from 'cc';
import type {
  Command,
  CommandReply,
  ErrorCode,
  FishInstance,
  Id,
  Nat,
  Owner,
  Page,
  PageRequest,
  PublicFish,
  Rarity,
  RegionView,
  Result,
  Selection,
  SpeciesView,
  TankView,
} from '@idle-fishing/contracts';
import type { FormalAppController, ShellViewState } from '../../../apps/game-client/assets/scripts/app/FormalAppController';
import { ShellRouter } from '../../../apps/game-client/assets/scripts/app/ShellNavigation';
import type { UiAssets } from '../../../apps/game-client/assets/scripts/ui/CodeFirstFactory';
import { ConfirmDialog } from '../../../apps/game-client/assets/scripts/ui/ConfirmDialog';
import { registerDisplayLabels } from '../../../apps/game-client/assets/scripts/ui/GameTheme';
import { WarehousePanel } from '../../../apps/game-client/assets/scripts/ui/panels/WarehousePanel';
import {
  buildValidatedDevConfigPack,
  DEV_DISPLAY_LABELS,
} from '../../../apps/game-client/assets/scripts/testing/DevConfigFixture';
import {
  createIsolatedDevGameApplication,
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

interface QueryFishReq extends PageRequest {
  owner?: Owner;
  speciesId?: Id;
  rarity?: Rarity;
  colorId?: Id;
  sort: 'TIME_DESC' | 'WEIGHT_DESC' | 'PRICE_DESC';
}

class PaginatedBatchTestStub {
  revision = 10;
  canDispatchBusinessCommands = true;
  destroyed = false;
  capacity = 60;
  warehouseTierId = 'warehouse.2';
  fishStore: PublicFish[] = [];
  tanks: TankView[] = [
    { id: 'tank.1', typeId: 'tank.basic', slot: 1, usedSpace: '0', totalSpace: '5', fishCount: 0 },
  ];
  readonly queryCalls: QueryFishReq[] = [];
  readonly dispatchedCommands: Command[] = [];
  readonly encyclopedia: SpeciesView[] = [
    { id: 'species.carp', nameKey: 'name.species.carp', rarity: 'COMMON', discovered: true, hintKeys: [] },
    { id: 'species.perch', nameKey: 'name.species.perch', rarity: 'UNCOMMON', discovered: true, hintKeys: [] },
    { id: 'species.abyss', nameKey: 'name.species.abyss', rarity: 'RARE', discovered: true, hintKeys: [] },
    { id: 'species.epic', nameKey: 'name.species.carp', rarity: 'EPIC', discovered: true, hintKeys: [] },
    { id: 'species.legend', nameKey: 'name.species.carp', rarity: 'LEGENDARY', discovered: true, hintKeys: [] },
  ];
  private readonly speciesRarity = new Map<Id, Rarity>([
    ['species.carp', 'COMMON'],
    ['species.perch', 'UNCOMMON'],
    ['species.abyss', 'RARE'],
    ['species.epic', 'EPIC'],
    ['species.legend', 'LEGENDARY'],
  ]);
  private readonly maxPageSize: number;
  private queryCallCount = 0;
  private queryInterceptor:
    | ((req: QueryFishReq, callIndex: number, defaultExec: () => Result<Page<PublicFish>>) => Result<Page<PublicFish>>)
    | null = null;
  private onAfterConfirmDispatch: ((cmd: Command) => Result<CommandReply>) | null = null;
  private nextSeq = 1;
  private lastCommand: ShellViewState['lastCommand'] = null;

  constructor(maxPageSize = 20) {
    this.maxPageSize = maxPageSize;
  }

  setQueryInterceptor(
    fn:
      | ((req: QueryFishReq, callIndex: number, defaultExec: () => Result<Page<PublicFish>>) => Result<Page<PublicFish>>)
      | null
  ): void {
    this.queryInterceptor = fn;
  }

  setDispatchInterceptor(fn: ((cmd: Command) => Result<CommandReply>) | null): void {
    this.onAfterConfirmDispatch = fn;
  }

  makeCursor(rev: number, offset: number): Id {
    // Opaque token format distinct from any array index assumption if modified
    return `opaque:rev=${rev}:next=${offset}`;
  }

  defaultQueryFish(req: QueryFishReq): Result<Page<PublicFish>> {
    if (!Number.isSafeInteger(req.limit) || req.limit < 1 || req.limit > this.maxPageSize) {
      return {
        ok: false,
        error: { code: 'INVALID_ARGUMENT', detail: `LIMIT_EXCEEDS_MAX_${this.maxPageSize}`, retryable: false },
      };
    }
    let filtered = this.fishStore.filter((f) => {
      if (req.owner !== undefined) {
        if (f.owner.kind !== req.owner.kind) return false;
        if (req.owner.kind === 'TANK' && f.owner.kind === 'TANK' && req.owner.tankId !== f.owner.tankId) return false;
      }
      if (req.speciesId !== undefined && f.speciesId !== req.speciesId) return false;
      if (req.rarity !== undefined && this.speciesRarity.get(f.speciesId) !== req.rarity) return false;
      if (req.colorId !== undefined && f.colorId !== req.colorId) return false;
      return true;
    });

    if (req.sort === 'TIME_DESC') {
      filtered = [...filtered].sort((a, b) => b.catchAt - a.catchAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    } else if (req.sort === 'WEIGHT_DESC') {
      filtered = [...filtered].sort(
        (a, b) => b.weightG - a.weightG || b.catchAt - a.catchAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
      );
    } else {
      filtered = [...filtered].sort((a, b) => {
        const diff = BigInt(b.saleGold) - BigInt(a.saleGold);
        if (diff !== 0n) return diff > 0n ? 1 : -1;
        return b.catchAt - a.catchAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
      });
    }

    let start = 0;
    if (req.cursor !== undefined) {
      const m = /^opaque:rev=(\d+):next=(\d+)$/.exec(req.cursor);
      if (!m) {
        return { ok: false, error: { code: 'INVALID_ARGUMENT', detail: 'INVALID_CURSOR', retryable: false } };
      }
      const cursorRev = Number(m[1]);
      if (cursorRev !== this.revision) {
        return { ok: false, error: { code: 'STALE_REVISION', retryable: true } };
      }
      start = Number(m[2]);
    }

    const end = Math.min(filtered.length, start + req.limit);
    const items = filtered.slice(start, end).map((f) => ({ ...f, owner: { ...f.owner } }));
    const page: Page<PublicFish> = {
      items,
      revision: String(this.revision),
      total: filtered.length,
      ...(end < filtered.length && items.length > 0 ? { nextCursor: this.makeCursor(this.revision, end) } : {}),
    };
    return { ok: true, data: page };
  }

  getState(): ShellViewState {
    const warehouseCount = this.fishStore.filter((f) => f.owner.kind === 'WAREHOUSE').length;
    const regions: RegionView[] = [
      {
        id: 'region.pond',
        nameKey: 'name.region.pond',
        unlocked: true,
        eligible: false,
        cost: '0',
        positions: [{ id: 'position.pond.shore', distanceM: 3, depthM: 4, admitted: true, reasons: [] }],
      },
    ];
    const sel: Selection = {
      regionId: 'region.pond',
      positionId: 'position.pond.shore',
      rodId: 'rod.basic',
      lineId: 'line.basic',
      baitId: 'bait.free',
    };
    return {
      bindingMode: 'EXPLICIT_DEV_MOCK',
      bound: true,
      destroyed: this.destroyed,
      initialized: true,
      runState: 'RUNNING',
      revision: String(this.revision),
      nextSeq: String(this.nextSeq),
      persistence: { status: 'READY', identity: { generation: '1', epoch: 'epoch-stub' }, revision: String(this.revision) },
      recommendedRoute: 'warehouse',
      canDispatchBusinessCommands: this.canDispatchBusinessCommands,
      canStartNewGame: false,
      canConfirmCorruptMarker: false,
      canRecoverStandard: false,
      canRequestDelete: false,
      corruptMarkerPreview: null,
      activeReconfirmationPrompt: null,
      activeDeleteChallenge: null,
      player: {
        revision: String(this.revision),
        level: '1',
        xpInLevel: '0',
        nextXp: '50',
        unspent: '0',
        allocated: { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' },
        effectiveStats: { strength: '0', skill: '10', agility: '10', perception: '10', luck: '10' },
        gold: '1000',
        offlineAllowanceMs: 28800000,
        nextOfflineExtensionMs: 0,
        speedUntil: 0,
        paidResetCost: '50',
        freeResetAvailable: false,
      },
      fishing: {
        phase: 'IDLE',
        selection: sel,
        preferredBaitId: 'bait.free',
        progress: 0,
        enabled: false,
      },
      policies: {
        retain: [],
        sell: [],
        overflow: 'STOP',
        replenish: { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'STOP' },
      },
      inventory: {
        rods: ['rod.basic'],
        lines: ['line.basic'],
        reusableBaits: [],
        baitStock: {},
        warehouseTierId: this.warehouseTierId,
        capacity: this.capacity,
        count: warehouseCount,
      },
      regions,
      offers: [],
      equipmentCatalog: [],
      tanks: this.tanks,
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
      lastCommand: this.lastCommand,
      pendingRetryCommand: null,
      lastRecovery: null,
      lastNewGame: null,
      initInFlight: false,
      commandInFlight: false,
      startNewGameInFlight: false,
      recoveryInFlight: false,
      deleteInFlight: false,
    };
  }

  queryFish(req: QueryFishReq): Result<Page<PublicFish>> {
    this.queryCalls.push(req);
    const callIdx = (this.queryCallCount += 1);
    if (this.queryInterceptor) {
      return this.queryInterceptor(req, callIdx, () => this.defaultQueryFish(req));
    }
    return this.defaultQueryFish(req);
  }

  queryEncyclopedia(_req: PageRequest): Result<Page<SpeciesView>> {
    return {
      ok: true,
      data: {
        items: this.encyclopedia,
        revision: String(this.revision),
        total: this.encyclopedia.length,
      },
    };
  }

  queryFishArchive(_id: Id): Result<never> {
    return { ok: false, error: { code: 'NOT_FOUND', retryable: false } };
  }

  async dispatchCommand(command: Command): Promise<Result<CommandReply>> {
    this.dispatchedCommands.push(command);
    if (this.onAfterConfirmDispatch) {
      return this.onAfterConfirmDispatch(command);
    }
    if (command.type === 'SELL_FISH') {
      const idSet = new Set(command.fishIds);
      let goldSum = 0n;
      const soldIds: Id[] = [];
      this.fishStore = this.fishStore.filter((f) => {
        if (!idSet.has(f.id)) return true;
        goldSum += BigInt(f.saleGold);
        soldIds.push(f.id);
        return false;
      });
      this.revision += 1;
      const reply: CommandReply = {
        changed: true,
        revision: String(this.revision),
        goldDelta: goldSum.toString(),
        fishIds: soldIds,
        objectIds: [],
        notices: [],
      };
      this.lastCommand = {
        seq: String(this.nextSeq++),
        expectedRevision: String(this.revision - 1),
        commandType: 'SELL_FISH',
        ok: true,
        reply,
      };
      return { ok: true, data: reply };
    }
    return {
      ok: false,
      error: { code: 'INVALID_ARGUMENT', detail: `UNEXPECTED_${command.type}`, retryable: false },
    };
  }
}

function makeWarehouseHarness(maxPageSize = 20): {
  stub: PaginatedBatchTestStub;
  panel: WarehousePanel;
  dialog: ConfirmDialog;
} {
  const stub = new PaginatedBatchTestStub(maxPageSize);
  const root = new Node('TestShellRoot');
  const assets = createMockUiAssets();
  const router = new ShellRouter();
  router.register({ id: 'warehouse', onEnter: () => {} });
  router.register({ id: 'home', onEnter: () => {} });
  router.register({ id: 'shop', onEnter: () => {} });
  router.navigate('warehouse');
  const dialog = new ConfirmDialog(root, 720, 1280, assets);
  const panel = new WarehousePanel({
    assets,
    controller: stub as unknown as FormalAppController,
    router,
    dialog,
    artLoader: null,
  });
  root.addChild(panel.node);
  return { stub, panel, dialog };
}

function makeFish(idx: number, overrides: Partial<PublicFish> = {}): PublicFish {
  const num = String(idx + 1).padStart(3, '0');
  return {
    id: `fish.${num}`,
    speciesId: 'species.carp',
    nameKey: 'name.species.carp',
    weightG: 90 + (idx % 40),
    grade: 'NORMAL',
    colorId: 'normal',
    catchAt: 1_700_000_000_000 + idx * 1000,
    owner: { kind: 'WAREHOUSE' },
    manualLocked: false,
    protected: false,
    saleGold: String(15 + (idx % 10)),
    ...overrides,
  };
}

async function catchIntoWarehouseUntilCount(bundle: IsolatedDevAppBundle, targetWarehouseCount: number): Promise<void> {
  if (!bundle.controller.getState().fishing?.enabled) {
    if (bundle.controller.getState().fishing?.phase === 'PAUSED') {
      const res = await bundle.controller.dispatchCommand({ type: 'RESUME_FISHING' });
      assert.equal(res.ok, true, JSON.stringify(res));
    } else {
      const start = await bundle.controller.dispatchCommand({ type: 'START_FISHING' });
      assert.equal(start.ok, true, JSON.stringify(start));
    }
  }
  for (let i = 0; i < 600; i += 1) {
    const inv = bundle.controller.getState().inventory;
    if (inv && inv.count >= targetWarehouseCount) return;
    if (bundle.controller.getState().fishing?.phase === 'PAUSED') {
      throw new Error(`Unexpected PAUSED before warehouse count ${targetWarehouseCount}: ${bundle.controller.getState().fishing?.pauseReason}`);
    }
    bundle.clock.advance(1500);
    const t = await bundle.controller.tick();
    assert.equal(t.ok, true, JSON.stringify(t));
  }
  throw new Error(`Timed out reaching warehouse count ${targetWarehouseCount}`);
}

describe('FE-UI-001 Checkpoint B-R1 — Group 1: Isolated Behavioral Tests (BR1-01..07)', () => {
  it('BR1-T01: Count boundaries 0/1/20/21/25/50/51/60/65 with strict limit <= 20 enforcement', () => {
    for (const total of [0, 1, 20, 21, 25, 50, 51, 60, 65]) {
      const { stub, panel, dialog } = makeWarehouseHarness(20);
      stub.capacity = Math.max(25, total);
      stub.fishStore = Array.from({ length: total }, (_, i) => makeFish(i));
      panel.render(stub.getState());

      clickPanelButton(panel.node, 'BtnWhBatchSelectCommon');

      if (total === 0) {
        assert.equal(panel.getSummarySnapshot().batchSelectedCount, 0);
        assert.equal(dialog.isVisible(), true);
        assert.equal(dialog.getSnapshot().title, '暂无可批售普通鱼');
        assert.equal(stub.dispatchedCommands.length, 0);
        continue;
      }

      const expectedIds = stub.fishStore.map((f) => f.id).sort();
      const expectedGold = stub.fishStore.reduce((acc, f) => acc + BigInt(f.saleGold), 0n);

      assert.equal(
        panel.getSummarySnapshot().batchSelectedCount,
        total,
        `Count ${total}: full cross-page batch select must include all ${total} eligible fish`
      );
      assert.ok(
        stub.queryCalls.every((q) => q.limit <= 20),
        `Count ${total}: must paginate cleanly within limit <= 20 without enlarging page limit`
      );

      clickPanelButton(panel.node, 'BtnWhBatchSell');
      assert.equal(dialog.isVisible(), true);
      const dlgSnap = dialog.getSnapshot();
      assert.equal(dlgSnap.title, '批量出售普通鱼确认');
      assert.ok(dlgSnap.body.includes(`即将出售 ${total} 条普通未锁定鱼获`));
      assert.ok(dlgSnap.body.includes(`合计：${expectedGold.toString()} 金币`));

      assert.equal(dialog.triggerConfirmForTest(), true);
      assert.equal(stub.dispatchedCommands.length, 1, `Count ${total}: must send exactly 1 SELL_FISH command`);
      const cmd = stub.dispatchedCommands[0];
      assert.equal(cmd.type, 'SELL_FISH');
      if (cmd.type === 'SELL_FISH') {
        assert.equal(cmd.confirmProtected, false);
        assert.equal(new Set(cmd.fishIds).size, total);
        assert.deepEqual([...cmd.fishIds].sort(), expectedIds);
      }
      assert.equal(stub.fishStore.length, 0, `Count ${total}: all eligible fish sold`);
    }
  });

  it('BR1-T02: Public single-page upper limit boundary (maxPageSize=50) & real BE-009 ReadApi limit boundary', async () => {
    // 1. Isolated 60-fish check under maxPageSize = 50 (plus verify helper/panel respects 20 or <= 50)
    const { stub, panel, dialog } = makeWarehouseHarness(50);
    stub.capacity = 60;
    stub.fishStore = Array.from({ length: 60 }, (_, i) => makeFish(i));
    panel.render(stub.getState());

    clickPanelButton(panel.node, 'BtnWhBatchSelectCommon');
    assert.equal(panel.getSummarySnapshot().batchSelectedCount, 60);
    clickPanelButton(panel.node, 'BtnWhBatchSell');
    assert.equal(dialog.triggerConfirmForTest(), true);
    assert.equal(stub.dispatchedCommands.length, 1);
    const cmd = stub.dispatchedCommands[0];
    assert.equal(cmd.type, 'SELL_FISH');
    if (cmd.type === 'SELL_FISH') {
      assert.equal(cmd.fishIds.length, 60);
      assert.equal(cmd.confirmProtected, false);
    }

    // 2. Real BE-009 ReadApi.fish() maxPageSize boundary check (limit: 51 rejected, limit: 50 and limit: 20 accepted)
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    const invalidLimit = bundle.controller.queryFish({ limit: 51, sort: 'TIME_DESC' });
    assert.equal(invalidLimit.ok, false);
    if (!invalidLimit.ok) assert.equal(invalidLimit.error.code, 'INVALID_ARGUMENT');
    assert.equal(bundle.controller.queryFish({ limit: 50, sort: 'TIME_DESC' }).ok, true);
    assert.equal(bundle.controller.queryFish({ limit: 20, sort: 'TIME_DESC' }).ok, true);
    bundle.controller.destroy();
    routerDestroySafe(bundle);
  });

  it('BR1-T03: Selects & sells eligible fish appearing ONLY on page 2+ (after 20 ineligible page-1 fish)', () => {
    const { stub, panel, dialog } = makeWarehouseHarness(20);
    stub.capacity = 25;
    // Newer 20 fish (higher catchAt -> all on page 1 under TIME_DESC) are ALL ineligible
    const ineligiblePage1 = Array.from({ length: 20 }, (_, i) =>
      makeFish(100 + i, {
        catchAt: 2_000_000_000_000 + i * 1000,
        manualLocked: i % 3 === 0,
        protected: i % 3 !== 0,
        colorId: i % 2 === 1 ? 'gold' : 'normal',
      })
    );
    // Older 3 fish (lower catchAt -> appear ONLY on page 2) are eligible
    const eligiblePage2 = [
      makeFish(1, { id: 'fish.page2.a', catchAt: 1_000_000_001_000, saleGold: '21' }),
      makeFish(2, { id: 'fish.page2.b', catchAt: 1_000_000_002_000, saleGold: '22' }),
      makeFish(3, { id: 'fish.page2.c', catchAt: 1_000_000_003_000, saleGold: '23' }),
    ];
    stub.fishStore = [...ineligiblePage1, ...eligiblePage2];
    panel.render(stub.getState());

    clickPanelButton(panel.node, 'BtnWhBatchSelectCommon');
    assert.equal(panel.getSummarySnapshot().batchSelectedCount, 3);

    clickPanelButton(panel.node, 'BtnWhBatchSell');
    assert.equal(dialog.isVisible(), true);
    assert.ok(dialog.getSnapshot().body.includes('即将出售 3 条普通未锁定鱼获'));
    assert.ok(dialog.getSnapshot().body.includes('66 金币'));
    assert.equal(dialog.triggerConfirmForTest(), true);

    assert.equal(stub.dispatchedCommands.length, 1);
    const cmd = stub.dispatchedCommands[0];
    assert.equal(cmd.type, 'SELL_FISH');
    if (cmd.type === 'SELL_FISH') {
      assert.deepEqual([...cmd.fishIds].sort(), ['fish.page2.a', 'fish.page2.b', 'fish.page2.c']);
      assert.equal(cmd.confirmProtected, false);
    }
    assert.equal(stub.fishStore.length, 20);
  });

  it('BR1-T04: Excludes cross-page locked/protected/gold/non-common/tank fish regardless of display filters & UI-R03 weight grade', () => {
    const { stub, panel, dialog } = makeWarehouseHarness(20);
    stub.capacity = 45;
    const expectedIds: Id[] = [];

    for (let i = 0; i < 45; i += 1) {
      if (i === 5 || i === 29) {
        // Locked
        stub.fishStore.push(makeFish(i, { manualLocked: true }));
      } else if (i === 12 || i === 33) {
        // Policy protected
        stub.fishStore.push(makeFish(i, { protected: true }));
      } else if (i === 17 || i === 38) {
        // Variant color
        stub.fishStore.push(makeFish(i, { colorId: 'gold' }));
      } else if (i === 24 || i === 41) {
        // Non-common species
        stub.fishStore.push(makeFish(i, { speciesId: 'species.perch' }));
      } else if (i === 3 || i === 44) {
        // Aquarium tank fish
        stub.fishStore.push(makeFish(i, { owner: { kind: 'TANK', tankId: 'tank.1' } }));
      } else if (i === 26) {
        // Common species with RECORD weight grade (UI-R03: grade MUST NOT confuse rarity; still batch-eligible if unprotected normal)
        const f = makeFish(i, { grade: 'RECORD', weightG: 195, saleGold: '77' });
        stub.fishStore.push(f);
        expectedIds.push(f.id);
      } else {
        const f = makeFish(i);
        stub.fishStore.push(f);
        expectedIds.push(f.id);
      }
    }
    assert.ok(expectedIds.length > 20);

    // Switch display filters/sort away from WAREHOUSE/COMMON/TIME_DESC -> batch select must stay independent
    panel.render(stub.getState());
    clickPanelButton(panel.node, 'BtnWhOwner'); // -> WAREHOUSE
    clickPanelButton(panel.node, 'BtnWhOwner'); // -> TANK
    clickPanelButton(panel.node, 'BtnWhRarity'); // -> COMMON
    clickPanelButton(panel.node, 'BtnWhRarity'); // -> UNCOMMON
    clickPanelButton(panel.node, 'BtnWhSort'); // -> WEIGHT_DESC

    clickPanelButton(panel.node, 'BtnWhBatchSelectCommon');
    assert.equal(panel.getSummarySnapshot().batchSelectedCount, expectedIds.length);

    clickPanelButton(panel.node, 'BtnWhBatchSell');
    assert.equal(dialog.triggerConfirmForTest(), true);
    assert.equal(stub.dispatchedCommands.length, 1);
    const cmd = stub.dispatchedCommands[0];
    assert.equal(cmd.type, 'SELL_FISH');
    if (cmd.type === 'SELL_FISH') {
      assert.deepEqual([...cmd.fishIds].sort(), [...expectedIds].sort());
      assert.equal(cmd.fishIds.includes('fish.027'), true, 'COMMON RECORD-grade unlocked normal fish stays eligible');
    }
  });

  it('BR1-T05: STALE_REVISION discards temporary pages, prevents revision mixing, and retries cleanly from page 1', () => {
    // (a) Mid-scan STALE_REVISION after page 1 -> removes rev10-only fish and restarts page 1 under rev11
    {
      const { stub, panel, dialog } = makeWarehouseHarness(20);
      stub.capacity = 30;
      const staleOnly = makeFish(999, { id: 'fish.stale.sold', catchAt: 9_999_999_999_999 });
      const baseFish = Array.from({ length: 24 }, (_, i) => makeFish(i));
      stub.fishStore = [staleOnly, ...baseFish];
      panel.render(stub.getState());

      let injected = false;
      stub.setQueryInterceptor((req, _callIdx, defaultExec) => {
        if (req.owner?.kind === 'WAREHOUSE' && req.rarity === 'COMMON' && req.cursor !== undefined && !injected) {
          injected = true;
          stub.fishStore = stub.fishStore.filter((f) => f.id !== 'fish.stale.sold');
          stub.fishStore.push(makeFish(25, { id: 'fish.new.rev11', catchAt: 1_700_000_999_000 }));
          stub.revision += 1;
          return { ok: false, error: { code: 'STALE_REVISION', retryable: true } };
        }
        return defaultExec();
      });

      clickPanelButton(panel.node, 'BtnWhBatchSelectCommon');
      assert.equal(panel.getSummarySnapshot().batchSelectedCount, 25);

      clickPanelButton(panel.node, 'BtnWhBatchSell');
      assert.equal(dialog.triggerConfirmForTest(), true);
      const cmd = stub.dispatchedCommands[0];
      assert.equal(cmd.type, 'SELL_FISH');
      if (cmd.type === 'SELL_FISH') {
        assert.equal(cmd.fishIds.includes('fish.stale.sold'), false, 'Must NEVER mix old-revision temp fish');
        assert.equal(cmd.fishIds.includes('fish.new.rev11'), true, 'Must include new-revision complete scan');
        assert.equal(cmd.fishIds.length, 25);
      }
    }

    // (b) Cross-page revision mismatch (page 2 returns mismatched revision without explicit STALE_REVISION error)
    {
      const { stub, panel } = makeWarehouseHarness(20);
      stub.capacity = 30;
      stub.fishStore = Array.from({ length: 24 }, (_, i) => makeFish(i));
      panel.render(stub.getState());

      let injectedMismatch = false;
      stub.setQueryInterceptor((req, _callIdx, defaultExec) => {
        const res = defaultExec();
        if (
          res.ok &&
          req.owner?.kind === 'WAREHOUSE' &&
          req.rarity === 'COMMON' &&
          req.cursor !== undefined &&
          !injectedMismatch
        ) {
          injectedMismatch = true;
          return { ok: true, data: { ...res.data, revision: '9999' } };
        }
        return res;
      });

      clickPanelButton(panel.node, 'BtnWhBatchSelectCommon');
      assert.equal(panel.getSummarySnapshot().batchSelectedCount, 24);
      assert.equal(stub.dispatchedCommands.length, 0);
    }
  });

  it('BR1-T06: Fail-closed on query error, persistent STALE_REVISION, cyclic cursor, empty page w/ cursor, duplicate ID, & incomplete total', () => {
    const scenarios: Array<{
      label: string;
      setup: (stub: PaginatedBatchTestStub) => void;
    }> = [
      {
        label: 'mid-pagination query error (NOT_RUNNING on page 2)',
        setup: (stub) => {
          stub.setQueryInterceptor((req, _idx, def) => {
            if (req.owner?.kind === 'WAREHOUSE' && req.rarity === 'COMMON' && req.cursor !== undefined) {
              return { ok: false, error: { code: 'NOT_RUNNING', retryable: false } };
            }
            return def();
          });
        },
      },
      {
        label: 'persistent STALE_REVISION beyond retry budget',
        setup: (stub) => {
          stub.setQueryInterceptor((req, _idx, def) => {
            if (req.owner?.kind === 'WAREHOUSE' && req.rarity === 'COMMON' && req.cursor !== undefined) {
              stub.revision += 1;
              return { ok: false, error: { code: 'STALE_REVISION', retryable: true } };
            }
            return def();
          });
        },
      },
      {
        label: 'duplicate / cyclic nextCursor',
        setup: (stub) => {
          let page1Cursor = '';
          stub.setQueryInterceptor((req, _idx, def) => {
            const res = def();
            if (res.ok && req.owner?.kind === 'WAREHOUSE' && req.rarity === 'COMMON') {
              if (!req.cursor) page1Cursor = res.data.nextCursor ?? '';
              else return { ok: true, data: { ...res.data, nextCursor: page1Cursor } };
            }
            return res;
          });
        },
      },
      {
        label: 'empty page while returning non-empty nextCursor',
        setup: (stub) => {
          stub.setQueryInterceptor((req, _idx, def) => {
            const res = def();
            if (res.ok && req.owner?.kind === 'WAREHOUSE' && req.rarity === 'COMMON' && req.cursor !== undefined) {
              return { ok: true, data: { items: [], nextCursor: 'opaque:rev=10:next=999', revision: res.data.revision, total: 25 } };
            }
            return res;
          });
        },
      },
      {
        label: 'incomplete pagination (total=25, stops at 20 without nextCursor)',
        setup: (stub) => {
          stub.setQueryInterceptor((req, _idx, def) => {
            const res = def();
            if (res.ok && req.owner?.kind === 'WAREHOUSE' && req.rarity === 'COMMON' && !req.cursor) {
              return { ok: true, data: { items: res.data.items, revision: res.data.revision, total: 25 } };
            }
            return res;
          });
        },
      },
      {
        label: 'duplicate fish ID across pages',
        setup: (stub) => {
          let firstIdFish: PublicFish | null = null;
          stub.setQueryInterceptor((req, _idx, def) => {
            const res = def();
            if (res.ok && req.owner?.kind === 'WAREHOUSE' && req.rarity === 'COMMON') {
              if (!req.cursor) {
                firstIdFish = res.data.items[0];
              } else if (firstIdFish) {
                return {
                  ok: true,
                  data: {
                    ...res.data,
                    items: [firstIdFish, ...res.data.items.slice(1)],
                  },
                };
              }
            }
            return res;
          });
        },
      },
    ];

    for (const sc of scenarios) {
      // Phase A: failure during toggleBatchSelectCommon()
      {
        const { stub, panel, dialog } = makeWarehouseHarness(20);
        stub.capacity = 30;
        stub.fishStore = Array.from({ length: 25 }, (_, i) => makeFish(i));
        panel.render(stub.getState());
        sc.setup(stub);

        clickPanelButton(panel.node, 'BtnWhBatchSelectCommon');
        assert.equal(panel.getSummarySnapshot().batchSelectedCount, 0, `${sc.label}: must not leave partial selection`);
        assert.equal(dialog.isVisible(), true, `${sc.label}: must show explicit error dialog`);
        assert.equal(stub.dispatchedCommands.length, 0);
      }

      // Phase B: failure during final Confirm re-check -> 0 SELL_FISH dispatched
      {
        const { stub, panel, dialog } = makeWarehouseHarness(20);
        stub.capacity = 30;
        stub.fishStore = Array.from({ length: 25 }, (_, i) => makeFish(i));
        panel.render(stub.getState());

        clickPanelButton(panel.node, 'BtnWhBatchSelectCommon');
        assert.equal(panel.getSummarySnapshot().batchSelectedCount, 25);
        clickPanelButton(panel.node, 'BtnWhBatchSell');
        assert.equal(dialog.isVisible(), true);

        sc.setup(stub);
        assert.equal(dialog.triggerConfirmForTest(), true);
        assert.equal(stub.dispatchedCommands.length, 0, `${sc.label}: must dispatch 0 SELL_FISH on confirm-check failure`);
        assert.equal(dialog.isVisible(), true);
        assert.equal(dialog.getSnapshot().title, '确认前复核失败');
      }
    }
  });

  it('BR1-T07: Confirmation window isolation (new catches excluded, unrelated rev succeeds, status/price changes re-confirm, cancel safe)', () => {
    // (a) Cancel keeps everything unchanged
    {
      const { stub, panel, dialog } = makeWarehouseHarness(20);
      stub.capacity = 30;
      stub.fishStore = Array.from({ length: 25 }, (_, i) => makeFish(i));
      panel.render(stub.getState());

      clickPanelButton(panel.node, 'BtnWhBatchSelectCommon');
      clickPanelButton(panel.node, 'BtnWhBatchSell');
      assert.equal(dialog.isVisible(), true);
      assert.equal(dialog.triggerCancelForTest(), true);
      assert.equal(stub.dispatchedCommands.length, 0);
      assert.equal(stub.fishStore.length, 25);
    }

    // (b) New fish arrives AFTER batch selection and AGAIN while ConfirmDialog is open (+ unrelated revision advance)
    {
      const { stub, panel, dialog } = makeWarehouseHarness(20);
      stub.capacity = 35;
      stub.fishStore = Array.from({ length: 25 }, (_, i) => makeFish(i));
      panel.render(stub.getState());

      clickPanelButton(panel.node, 'BtnWhBatchSelectCommon');
      assert.equal(panel.getSummarySnapshot().batchSelectedCount, 25);
      const selectedBefore = Array.isArray(panel.getSummarySnapshot().batchSelectedIds)
        ? [...(panel.getSummarySnapshot().batchSelectedIds as Id[])].sort()
        : stub.fishStore.map((f) => f.id).sort();

      // Catch arrives BEFORE pressing BtnWhBatchSell
      stub.fishStore.push(makeFish(25, { id: 'fish.new.before.dialog', catchAt: 2_000_000_001_000 }));
      stub.revision += 1;

      clickPanelButton(panel.node, 'BtnWhBatchSell');
      assert.equal(dialog.isVisible(), true);
      assert.ok(dialog.getSnapshot().body.includes('即将出售 25 条'), 'Pre-confirm review must NOT auto-add new fish');

      // Another catch arrives WHILE ConfirmDialog is open (unrelated revision +1)
      stub.fishStore.push(makeFish(26, { id: 'fish.new.during.dialog', catchAt: 2_000_000_002_000 }));
      stub.revision += 1;

      assert.equal(dialog.triggerConfirmForTest(), true);
      assert.equal(stub.dispatchedCommands.length, 1);
      const cmd = stub.dispatchedCommands[0];
      assert.equal(cmd.type, 'SELL_FISH');
      if (cmd.type === 'SELL_FISH') {
        assert.deepEqual([...cmd.fishIds].sort(), selectedBefore);
        assert.equal(cmd.fishIds.includes('fish.new.before.dialog'), false);
        assert.equal(cmd.fishIds.includes('fish.new.during.dialog'), false);
      }
      assert.deepEqual(
        stub.fishStore.map((f) => f.id).sort(),
        ['fish.new.before.dialog', 'fish.new.during.dialog']
      );
    }

    // (c) Fish becomes locked / moved to tank while ConfirmDialog is open -> BLOCKS stale confirm, opens re-confirm dialog
    {
      const { stub, panel, dialog } = makeWarehouseHarness(20);
      stub.capacity = 35;
      stub.fishStore = Array.from({ length: 25 }, (_, i) => makeFish(i));
      panel.render(stub.getState());

      clickPanelButton(panel.node, 'BtnWhBatchSelectCommon');
      clickPanelButton(panel.node, 'BtnWhBatchSell');
      assert.equal(dialog.isVisible(), true);

      // Page-2 fish #24 gets manually locked, page-1 fish #0 gets moved to tank, and a new fish arrives
      stub.fishStore[0] = { ...stub.fishStore[0], owner: { kind: 'TANK', tankId: 'tank.1' } };
      stub.fishStore[23] = { ...stub.fishStore[23], manualLocked: true };
      stub.fishStore.push(makeFish(99, { id: 'fish.new.excluded', catchAt: 3_000_000_000_000 }));
      stub.revision += 1;

      // Confirming the old dialog MUST NOT dispatch SELL_FISH, and MUST prompt re-confirmation for 23 remaining fish
      assert.equal(dialog.triggerConfirmForTest(), true);
      assert.equal(stub.dispatchedCommands.length, 0, 'Must block stale batch dispatch when eligibility changes');
      assert.equal(dialog.isVisible(), true);
      assert.equal(dialog.getSnapshot().title, '批售内容已变化，请重新确认');
      assert.ok(dialog.getSnapshot().body.includes('即将出售 23 条'));

      // Confirming the updated dialog sells ONLY the 23 verified original fish
      assert.equal(dialog.triggerConfirmForTest(), true);
      assert.equal(stub.dispatchedCommands.length, 1);
      const cmd = stub.dispatchedCommands[0];
      assert.equal(cmd.type, 'SELL_FISH');
      if (cmd.type === 'SELL_FISH') {
        assert.equal(cmd.fishIds.length, 23);
        assert.equal(cmd.fishIds.includes('fish.001'), false);
        assert.equal(cmd.fishIds.includes('fish.024'), false);
        assert.equal(cmd.fishIds.includes('fish.new.excluded'), false);
      }
      assert.deepEqual(
        stub.fishStore.map((f) => f.id).sort(),
        ['fish.001', 'fish.024', 'fish.new.excluded']
      );
    }

    // (d) Confirmed fish saleGold changes while dialog is open -> blocks old confirm, prompts re-confirmation with new quote
    {
      const { stub, panel, dialog } = makeWarehouseHarness(20);
      stub.capacity = 30;
      stub.fishStore = Array.from({ length: 22 }, (_, i) => makeFish(i, { saleGold: '10' }));
      panel.render(stub.getState());

      clickPanelButton(panel.node, 'BtnWhBatchSelectCommon');
      clickPanelButton(panel.node, 'BtnWhBatchSell');
      assert.ok(dialog.getSnapshot().body.includes('220 金币'));

      stub.fishStore[21] = { ...stub.fishStore[21], saleGold: '25' };
      stub.revision += 1;

      assert.equal(dialog.triggerConfirmForTest(), true);
      assert.equal(stub.dispatchedCommands.length, 0);
      assert.equal(dialog.isVisible(), true);
      assert.equal(dialog.getSnapshot().title, '批售内容已变化，请重新确认');
      assert.ok(dialog.getSnapshot().body.includes('235 金币'));

      assert.equal(dialog.triggerConfirmForTest(), true);
      assert.equal(stub.dispatchedCommands.length, 1);
    }

    // (e) All confirmed fish become ineligible while dialog is open -> blocks & cancels safely
    {
      const { stub, panel, dialog } = makeWarehouseHarness(20);
      stub.capacity = 10;
      stub.fishStore = [makeFish(0), makeFish(1)];
      panel.render(stub.getState());

      clickPanelButton(panel.node, 'BtnWhBatchSelectCommon');
      clickPanelButton(panel.node, 'BtnWhBatchSell');
      stub.fishStore = [makeFish(0, { manualLocked: true }), makeFish(1, { protected: true })];
      stub.revision += 1;

      assert.equal(dialog.triggerConfirmForTest(), true);
      assert.equal(stub.dispatchedCommands.length, 0);
      assert.equal(panel.getSummarySnapshot().batchSelectedCount, 0);
      assert.equal(dialog.isVisible(), true);
      assert.equal(dialog.getSnapshot().title, '批量出售已取消');
    }

    // (f) canDispatchBusinessCommands turns false while dialog is open -> blocks SELL_FISH
    {
      const { stub, panel, dialog } = makeWarehouseHarness(20);
      stub.capacity = 10;
      stub.fishStore = [makeFish(0)];
      panel.render(stub.getState());

      clickPanelButton(panel.node, 'BtnWhBatchSelectCommon');
      clickPanelButton(panel.node, 'BtnWhBatchSell');
      stub.canDispatchBusinessCommands = false;

      assert.equal(dialog.triggerConfirmForTest(), true);
      assert.equal(stub.dispatchedCommands.length, 0);
      assert.equal(dialog.isVisible(), true);
      assert.equal(dialog.getSnapshot().title, '暂不可执行批量出售');
    }
  });
});

function routerDestroySafe(bundle: IsolatedDevAppBundle): void {
  try {
    bundle.router.destroy();
  } catch {
    // Ignore cleanup errors.
  }
}

describe('FE-UI-001 Checkpoint B-R1 — Group 2: Real BE-009 Frozen Engine E2E (25-Slot & 60-Slot)', () => {
  it('BR1-T08: Real BE-009 engine + WarehousePanel across 25-slot & 60-slot tiers, tank/locked exclusions, live catch during confirm, and exact SELL_FISH receipt', async () => {
    const bundle = createIsolatedDevGameApplication({ explicitDevAssembly: true });
    await bundle.controller.initialize();
    const root = new Node('RealE2ERoot');
    const assets = createMockUiAssets();
    const dialog = new ConfirmDialog(root, 720, 1280, assets);
    const panel = new WarehousePanel({
      assets,
      controller: bundle.controller,
      router: bundle.router,
      dialog,
      artLoader: null,
    });
    root.addChild(panel.node);

    const unsubscribe = bundle.controller.subscribe((s) => {
      if (bundle.controller.isDestroyed()) return;
      panel.render(s);
    });
    panel.render(bundle.controller.getState());

    // Helper: synchronously scan every page via public ReadApi to get authoritative expected eligible warehouse IDs
    const scanAllPublicEligibleIds = (): PublicFish[] => {
      const all: PublicFish[] = [];
      let cursor: Id | undefined = undefined;
      for (let guard = 0; guard < 20; guard += 1) {
        const res = bundle.controller.queryFish({
          owner: { kind: 'WAREHOUSE' },
          rarity: 'COMMON',
          limit: 20,
          sort: 'TIME_DESC',
          ...(cursor ? { cursor } : {}),
        });
        assert.equal(res.ok, true);
        if (!res.ok) break;
        all.push(...res.data.items);
        if (!res.data.nextCursor) break;
        cursor = res.data.nextCursor;
      }
      return all.filter((f) => f.owner.kind === 'WAREHOUSE' && !f.manualLocked && !f.protected && f.colorId === 'normal');
    };

    // 1. Earn initial gold legitimately via clock+tick catches and selling, buy warehouse.1 (25 slots) & tank.basic
    while (BigInt(bundle.controller.getState().player!.gold) < 300n) {
      await catchIntoWarehouseUntilCount(bundle, 8);
      await bundle.controller.dispatchCommand({ type: 'STOP_FISHING' });
      panel.render(bundle.controller.getState());
      clickPanelButton(panel.node, 'BtnWhBatchSelectCommon');
      if ((panel.getSummarySnapshot().batchSelectedCount as number) > 0) {
        clickPanelButton(panel.node, 'BtnWhBatchSell');
        assert.equal(dialog.triggerConfirmForTest(), true);
        while (bundle.controller.getState().commandInFlight) {
          await new Promise((r) => setTimeout(r, 5));
        }
      }
      // If any non-batch-eligible (e.g. gold variant) fish remained in the 8-slot keep, sell them individually so space opens
      const leftovers = bundle.controller.queryFish({ owner: { kind: 'WAREHOUSE' }, limit: 20, sort: 'TIME_DESC' });
      if (leftovers.ok && leftovers.data.items.length > 0) {
        await bundle.controller.dispatchCommand({
          type: 'SELL_FISH',
          fishIds: leftovers.data.items.map((f) => f.id),
          confirmProtected: false,
        });
      }
    }

    // Buy tank.basic + expand warehouse.0 -> warehouse.1 (25 capacity)
    const buyTank = await bundle.controller.dispatchCommand({ type: 'BUY_TANK', typeId: 'tank.basic', slot: 1 });
    assert.equal(buyTank.ok, true, JSON.stringify(buyTank));
    const exp1 = await bundle.controller.dispatchCommand({ type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.1' });
    assert.equal(exp1.ok, true, JSON.stringify(exp1));
    assert.equal(bundle.controller.getState().inventory?.capacity, 25);

    // 2. Fill 25-slot warehouse legitimately + move 1 fish to tank + lock 1 page-1 fish & 1 beyond-20 fish
    await catchIntoWarehouseUntilCount(bundle, 25);
    await bundle.controller.dispatchCommand({ type: 'STOP_FISHING' });
    assert.equal(bundle.controller.getState().inventory?.count, 25);

    const tankFishPage = bundle.controller.queryFish({ owner: { kind: 'WAREHOUSE' }, limit: 20, sort: 'TIME_DESC' });
    assert.equal(tankFishPage.ok, true);
    if (!tankFishPage.ok) throw new Error('tankFishPage failed');
    const fishToTank = tankFishPage.data.items[0];
    const lockPage1 = tankFishPage.data.items[1];
    const moved = await bundle.controller.dispatchCommand({
      type: 'MOVE_FISH',
      fishId: fishToTank.id,
      destination: { kind: 'TANK', tankId: bundle.controller.getState().tanks[0].id },
    });
    assert.equal(moved.ok, true);

    // Replace that 1 moved warehouse slot so count returns to 25
    await catchIntoWarehouseUntilCount(bundle, 25);
    await bundle.controller.dispatchCommand({ type: 'STOP_FISHING' });
    assert.equal(bundle.controller.getState().inventory?.count, 25);

    // Lock lockPage1 and a page-2 fish (> 20th)
    const p1 = bundle.controller.queryFish({ owner: { kind: 'WAREHOUSE' }, limit: 20, sort: 'TIME_DESC' });
    assert.equal(p1.ok, true);
    if (!p1.ok || !p1.data.nextCursor) throw new Error('Expected nextCursor on 25-slot warehouse');
    const p2 = bundle.controller.queryFish({
      owner: { kind: 'WAREHOUSE' },
      limit: 20,
      sort: 'TIME_DESC',
      cursor: p1.data.nextCursor,
    });
    assert.equal(p2.ok, true);
    if (!p2.ok) throw new Error('p2 failed');
    const lockPage2 = p2.data.items[0];

    await bundle.controller.dispatchCommand({ type: 'SET_FISH_LOCK', fishId: lockPage1.id, locked: true });
    await bundle.controller.dispatchCommand({ type: 'SET_FISH_LOCK', fishId: lockPage2.id, locked: true });

    const expected25 = scanAllPublicEligibleIds();
    assert.ok(expected25.length >= 21, `Expected >20 real eligible fish in 25-slot keep, got ${expected25.length}`);
    const expected25Ids = expected25.map((f) => f.id).sort();

    panel.render(bundle.controller.getState());
    clickPanelButton(panel.node, 'BtnWhBatchSelectCommon');
    assert.equal(panel.getSummarySnapshot().batchSelectedCount, expected25.length);
    if (Array.isArray(panel.getSummarySnapshot().batchSelectedIds)) {
      assert.deepEqual([...(panel.getSummarySnapshot().batchSelectedIds as Id[])].sort(), expected25Ids);
    }

    // Test Cancel leaves gold & 25 fish unchanged
    clickPanelButton(panel.node, 'BtnWhBatchSell');
    assert.equal(dialog.isVisible(), true);
    const goldBeforeCancel = bundle.controller.getState().player!.gold;
    assert.equal(dialog.triggerCancelForTest(), true);
    assert.equal(bundle.controller.getState().player!.gold, goldBeforeCancel);
    assert.equal(bundle.controller.getState().inventory!.count, 25);

    // Re-open ConfirmDialog and confirm 25-slot cross-page batch sell via real SELL_FISH
    clickPanelButton(panel.node, 'BtnWhBatchSell');
    assert.equal(dialog.triggerConfirmForTest(), true);
    while (bundle.controller.getState().commandInFlight) {
      await new Promise((r) => setTimeout(r, 5));
    }
    const after25Cmd = bundle.controller.getState().lastCommand!;
    assert.equal(after25Cmd.ok, true);
    assert.equal(after25Cmd.commandType, 'SELL_FISH');
    assert.deepEqual([...(after25Cmd.reply?.fishIds ?? [])].sort(), expected25Ids);
    assert.ok(BigInt(after25Cmd.reply?.goldDelta ?? '0') > 0n);

    // Verify locked fish and tank fish survived
    const remainingAfter25 = bundle.controller.queryFish({ limit: 50, sort: 'TIME_DESC' });
    assert.equal(remainingAfter25.ok, true);
    if (remainingAfter25.ok) {
      const remIds = new Set(remainingAfter25.data.items.map((f) => f.id));
      assert.equal(remIds.has(fishToTank.id), true);
      assert.equal(remIds.has(lockPage1.id), true);
      assert.equal(remIds.has(lockPage2.id), true);
    }

    // 3. Expand legally to warehouse.2 (60 capacity) and test > 50 catches + live catch during ConfirmDialog
    if (BigInt(bundle.controller.getState().player!.gold) < 250n) {
      await catchIntoWarehouseUntilCount(bundle, 14);
      await bundle.controller.dispatchCommand({ type: 'STOP_FISHING' });
      panel.render(bundle.controller.getState());
      clickPanelButton(panel.node, 'BtnWhBatchSelectCommon');
      if ((panel.getSummarySnapshot().batchSelectedCount as number) > 0) {
        clickPanelButton(panel.node, 'BtnWhBatchSell');
        dialog.triggerConfirmForTest();
        while (bundle.controller.getState().commandInFlight) {
          await new Promise((r) => setTimeout(r, 5));
        }
      }
    }
    const exp2 = await bundle.controller.dispatchCommand({ type: 'EXPAND_WAREHOUSE', tierId: 'warehouse.2' });
    assert.equal(exp2.ok, true, JSON.stringify(exp2));
    assert.equal(bundle.controller.getState().inventory?.capacity, 60);

    // Catch until warehouse has 54 fish (spanning 3 pages at limit=20 AND > maxPageSize=50, leaving 6 free slots for live catch)
    await catchIntoWarehouseUntilCount(bundle, 54);
    await bundle.controller.dispatchCommand({ type: 'STOP_FISHING' });

    const expected60 = scanAllPublicEligibleIds();
    assert.ok(expected60.length >= 42, `Expected large cross-page eligible batch in 60-slot tier, got ${expected60.length}`);
    const expected60Ids = expected60.map((f) => f.id).sort();

    panel.render(bundle.controller.getState());
    clickPanelButton(panel.node, 'BtnWhBatchSelectCommon');
    assert.equal(panel.getSummarySnapshot().batchSelectedCount, expected60.length);

    // Open confirm dialog, then catch ONE more fish in real engine while dialog is open!
    clickPanelButton(panel.node, 'BtnWhBatchSell');
    assert.equal(dialog.isVisible(), true);
    const revAtOpen = bundle.controller.getState().revision;
    const countBeforeExtraCatch = bundle.controller.getState().inventory!.count;
    await catchIntoWarehouseUntilCount(bundle, countBeforeExtraCatch + 1);
    await bundle.controller.dispatchCommand({ type: 'STOP_FISHING' });
    assert.equal(bundle.controller.getState().inventory!.count, countBeforeExtraCatch + 1);
    assert.notEqual(bundle.controller.getState().revision, revAtOpen);

    // Confirm original batch: must succeed without pulling in the newly caught fish!
    const goldBefore60Sell = BigInt(bundle.controller.getState().player!.gold);
    assert.equal(dialog.triggerConfirmForTest(), true);
    while (bundle.controller.getState().commandInFlight) {
      await new Promise((r) => setTimeout(r, 5));
    }
    const sell60Cmd = bundle.controller.getState().lastCommand!;
    assert.equal(sell60Cmd.ok, true, JSON.stringify(sell60Cmd));
    assert.deepEqual([...(sell60Cmd.reply?.fishIds ?? [])].sort(), expected60Ids);
    assert.equal(
      BigInt(bundle.controller.getState().player!.gold),
      goldBefore60Sell + BigInt(sell60Cmd.reply!.goldDelta)
    );
    // At least the newly caught fish + the 2 earlier locked fish remain in warehouse
    assert.ok((bundle.controller.getState().inventory?.count ?? 0) >= 3);

    unsubscribe();
    panel.dispose();
    bundle.controller.destroy();
    routerDestroySafe(bundle);
  });
});
