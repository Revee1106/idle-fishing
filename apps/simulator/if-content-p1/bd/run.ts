import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { closeSync, mkdirSync, openSync, readFileSync, realpathSync, writeFileSync, writeSync } from 'node:fs';
import { mkdtemp, open, readdir, readFile, realpath, rename, rmdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { createGameApplication, ThreeSlotSaveRepository } from '@idle-fishing/game-application';
import type { SaveDomainLock } from '@idle-fishing/game-application';
import { createProductionFishingEngine } from '@idle-fishing/game-core/engine';
import type { ClockProvider, Command, IdentityProvider, Nat, OfflineReport, PublicFish, ReadApi, Stats } from '@idle-fishing/contracts';
import { loadPack, root, sha256, unwrap } from '../fixed.ts';

// Fixed first-day B/D comparison. One entry point, one input manifest, no
// framework: the runner drives the formal ApplicationApi with a virtual clock,
// a deterministic identity and an isolated temporary save domain.

export const attributes = ['strength', 'skill', 'agility', 'perception', 'luck'] as const;
const streamRod = 'rod.stream';
const reservoir = 'region.reservoir';

export interface CaseManifest {
  runId: string;
  seed32: number;
  durationMs: number;
  logins: readonly { at: number; foregroundMs: number }[];
  policyMode: 'DEFAULT' | 'SELL_NEW_FIRST_COLOR';
  retain?: readonly { id: string; enabled: boolean; predicate: { type: 'FIRST_COLOR' } }[];
  warehouse: 'W30';
  allocation: 'BALANCED';
  bd05: 'REPEAT_SHOW_AND_REOPEN' | 'READBACK_ONLY';
}

export interface Manifest {
  task: 'IF-CONTENT-P1-SIM';
  subtask: 'BD';
  version: 'bd.1';
  authorizationEvent: string;
  contentHash: string;
  fixedCandidate: string;
  taskBook: string;
  evidenceRoot: string;
  limits: { wallMsPerRun: number; bytesPerRun: number };
  cases: { B: CaseManifest; D: CaseManifest };
}

export function parseBdArguments(args: readonly string[]): { caseName: 'B' | 'D' } {
  assert.equal(args.length, 2, 'usage: run.ts --case <B|D>');
  assert.equal(args[0], '--case', 'only --case is accepted');
  assert(args[1] === 'B' || args[1] === 'D', 'case must be B or D');
  return { caseName: args[1] };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const exactKeys = (value: Record<string, unknown>, keys: readonly string[], label: string) => {
  assert.deepEqual(Object.keys(value).sort(), [...keys].sort(), label + ' has undefined or missing fields');
};

function assertNat(value: unknown, label: string): asserts value is string {
  assert(typeof value === 'string', label + ' must be a string Nat');
  assert.match(value, /^(0|[1-9][0-9]*)$/, label + ' must be a canonical Nat');
}

export function validateManifest(raw: unknown, eventsText: string): Manifest {
  assert(isRecord(raw), 'manifest must be an object');
  exactKeys(raw, ['task', 'subtask', 'version', 'authorizationEvent', 'contentHash', 'fixedCandidate',
    'taskBook', 'evidenceRoot', 'limits', 'cases'], 'manifest');
  assert.equal(raw.task, 'IF-CONTENT-P1-SIM');
  assert.equal(raw.subtask, 'BD');
  assert.equal(raw.version, 'bd.1');
  assert(typeof raw.authorizationEvent === 'string', 'authorizationEvent must be a string');
  assert.match(raw.authorizationEvent, /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/);
  assert(eventsText.includes('\n## ' + raw.authorizationEvent + ' '), 'authorization event missing from EVENTS.md');
  assert.equal(raw.contentHash, 'c0c27879ecc365633dbc1fe62927a82f2a9f74cf9d518b39114e5bf9d793b6ab');
  assert.equal(raw.fixedCandidate, '699846174aff8d575a96938cb094cefbbf226137');
  assert.equal(raw.taskBook, 'reports/content/IF-CONTENT-P1-SIM/TASK-BD.md');
  assert.equal(raw.evidenceRoot, 'reports/content/IF-CONTENT-P1-SIM/evidence/bd');
  assert(isRecord(raw.limits), 'limits must be an object');
  exactKeys(raw.limits, ['wallMsPerRun', 'bytesPerRun'], 'limits');
  assert(Number.isSafeInteger(raw.limits.wallMsPerRun) && raw.limits.wallMsPerRun === 300_000);
  assert(Number.isSafeInteger(raw.limits.bytesPerRun) && raw.limits.bytesPerRun === 25_165_824);
  assert(isRecord(raw.cases), 'cases must be an object');
  exactKeys(raw.cases, ['B', 'D'], 'cases');
  const fixedLogins = [
    { at: 0, foregroundMs: 360_000 },
    { at: 43_200_000, foregroundMs: 360_000 },
  ];
  function readCase(value: unknown, name: 'B' | 'D'): CaseManifest {
    assert(isRecord(value), name + ' case must be an object');
    const keys = ['runId', 'seed32', 'durationMs', 'logins', 'policyMode', 'warehouse', 'allocation', 'bd05'];
    if (value.policyMode === 'SELL_NEW_FIRST_COLOR') keys.push('retain');
    exactKeys(value, keys, name + ' case');
    assert.equal(value.runId, name === 'B' ? 'bd-b-01' : 'bd-d-01');
    assert.equal(value.seed32, 1);
    assert.equal(value.durationMs, 86_400_000);
    assert.deepEqual(value.logins, fixedLogins, name + ' login calendar changed');
    assert(value.policyMode === 'DEFAULT' || value.policyMode === 'SELL_NEW_FIRST_COLOR');
    if (name === 'B') {
      assert.equal(value.policyMode, 'DEFAULT');
      assert(!('retain' in value), 'B keeps the default protection policy');
    } else {
      assert.equal(value.policyMode, 'SELL_NEW_FIRST_COLOR');
      assert.deepEqual(value.retain, [{ id: 'bd.first-color', enabled: true, predicate: { type: 'FIRST_COLOR' } }]);
    }
    assert.equal(value.warehouse, 'W30');
    assert.equal(value.allocation, 'BALANCED');
    assert.equal(value.bd05, name === 'B' ? 'REPEAT_SHOW_AND_REOPEN' : 'READBACK_ONLY');
    return value as unknown as CaseManifest;
  }
  const cases = { B: readCase(raw.cases.B, 'B'), D: readCase(raw.cases.D, 'D') };
  return { ...(raw as unknown as Manifest), cases };
}

/** Balanced point rotation continuing the already granted total (TASK-S2A §4). */
export function allocation(amount: string, previous: Stats): Stats {
  assertNat(amount, 'allocation amount');
  const points: Stats = { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' };
  const current = attributes.reduce((sum, name) => sum + BigInt(previous[name]), 0n);
  const total = BigInt(amount);
  for (const [index, name] of attributes.entries()) {
    const offset = (BigInt(index) - current % 5n + 5n) % 5n;
    points[name] = (total / 5n + (offset < total % 5n ? 1n : 0n)).toString();
  }
  return points;
}

const lexical = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Canonical Nat difference for evidence rows: always a decimal string, never a raw BigInt. */
export function deltaNat(left: string, right: string): string {
  return String(BigInt(left) - BigInt(right));
}

/** Evidence serialization replacer: BigInt values must never reach JSON.stringify raw. */
export const bigintText = (_key: string, value: unknown): unknown =>
  typeof value === 'bigint' ? value.toString() : value;
const byCatch = (a: PublicFish, b: PublicFish) => a.catchAt - b.catchAt || lexical(a.id, b.id);

/** Sellable ordinary fish in catch order; manual-locked and protected fish never enter a batch. */
export function saleBatches(fish: readonly PublicFish[], maxBatch = 20): PublicFish[][] {
  const eligible = [...fish].sort(byCatch)
    .filter(item => !item.manualLocked && !item.protected && BigInt(item.saleGold) > 0n);
  const batches: PublicFish[][] = [];
  for (let index = 0; index < eligible.length; index += maxBatch) batches.push(eligible.slice(index, index + maxBatch));
  return batches;
}

/** Protected or pending fish that need an explicit foreground decision; manual locks are skipped. */
export function protectedTargets(fish: readonly PublicFish[], pending: PublicFish | undefined): PublicFish[] {
  const targets = fish.filter(item => !item.manualLocked && item.protected);
  if (pending && !pending.manualLocked) targets.push(pending);
  return targets.sort(byCatch);
}

export type PurchaseDecision =
  | { buy: true; offerId: string }
  | { buy: false; reason: 'NOT_FOUND' | 'OWNED' | 'INELIGIBLE' | 'UNAFFORDABLE' };

/** Only a legal, affordable, not-yet-owned offer may produce a BUY command. */
export function purchaseDecision(
  offers: readonly { id: string; item: { id: string }; owned: boolean; eligible: boolean; canAfford: boolean }[],
  itemId: string,
): PurchaseDecision {
  const offer = offers.find(entry => entry.item.id === itemId);
  if (!offer) return { buy: false, reason: 'NOT_FOUND' };
  if (offer.owned) return { buy: false, reason: 'OWNED' };
  if (!offer.eligible) return { buy: false, reason: 'INELIGIBLE' };
  if (!offer.canAfford) return { buy: false, reason: 'UNAFFORDABLE' };
  return { buy: true, offerId: offer.id };
}

/** Every offline gap must conserve its full length across fishing, paused and lost time. */
export function checkTimeConservation(
  gaps: readonly { expected: number; fishingMs: number; pausedMs: number; lostMs: number }[],
  expectedGaps: readonly number[], durationMs: number, foregroundMs: number,
): void {
  assert.equal(gaps.length, expectedGaps.length, 'offline gap count mismatch (missing or duplicate report)');
  let background = 0;
  for (const [index, gap] of gaps.entries()) {
    assert.equal(gap.expected, expectedGaps[index], 'offline gap boundaries do not pair with the calendar');
    assert.equal(gap.fishingMs + gap.pausedMs + gap.lostMs, gap.expected,
      'offline time does not conserve fishing + paused + lost');
    background += gap.expected;
  }
  assert.equal(foregroundMs + background, durationMs, 'day does not conserve foreground + background time');
}

/** Opening gold plus confirmed inflow minus confirmed outflow must equal the closing gold exactly. */
export function reconcileCash(opening: bigint, goldIn: bigint, goldOut: bigint, closing: bigint, label: string): void {
  assert.equal(opening + goldIn - goldOut, closing, label + ': gold does not close');
}

// ---------------------------------------------------------------------------
// Runtime support

export class Clock implements ClockProvider {
  #time = 0;
  wallNowMs() { return this.#time; }
  monotonicNowMs() { return this.#time; }
  advanceTo(at: number) {
    assert(Number.isSafeInteger(at) && at >= this.#time, 'virtual clock cannot move backwards');
    this.#time = at;
  }
}

export class Identity implements IdentityProvider {
  #next = 0;
  readonly #seed: number;
  constructor(seed: number) { this.#seed = seed; }
  seed32() { return this.#seed; }
  newId() { return 'bd.id.' + ++this.#next; }
}

export type Evidence = (row: object) => void;

export interface TempDomain {
  files: {
    read(name: string): Promise<string | null>;
    write(name: string, data: string): Promise<void>;
    remove(name: string): Promise<void>;
    list(name: string): Promise<string[]>;
  };
  dir: string;
  describe(write: Evidence): Promise<string[]>;
  cleanup(): Promise<void>;
}

/** Isolated temporary save domain: exclusive directory, path-checked slot access, describable and removable. */
export async function tempDomain(): Promise<TempDomain> {
  const parent = await realpath(tmpdir());
  const dir = await realpath(await mkdtemp(join(parent, 'ifp1-bd-')));
  assert.equal(dirname(dir), parent);
  const pathOf = (name: string) => {
    assert(/^[a-z0-9][a-z0-9_.-]*$/i.test(name) && basename(name) === name, 'unsafe slot name');
    return join(dir, name);
  };
  const files = {
    async read(name: string) {
      try { return new TextDecoder('utf8', { fatal: true }).decode(await readFile(pathOf(name))); }
      catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error; }
    },
    async write(name: string, data: string) {
      const temporary = name + '.tmp';
      const handle = await open(pathOf(temporary), 'wx');
      try { await handle.writeFile(data, 'utf8'); await handle.sync(); }
      finally { await handle.close(); }
      await rename(pathOf(temporary), pathOf(name));
    },
    async remove(name: string) {
      try { await unlink(pathOf(name)); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    },
    async list(name: string) { return readdir(name === '' ? dir : pathOf(name)); },
  };
  return {
    files, dir,
    async describe(write) {
      const listed = await readdir(dir, { withFileTypes: true });
      for (const entry of listed) {
        assert(entry.isFile() && !entry.isSymbolicLink(), 'unexpected entry in temporary save domain');
        const bytes = await readFile(pathOf(entry.name));
        write({ kind: 'save-file', name: entry.name, bytes: bytes.length, sha256: sha256(bytes) });
      }
      return listed.map(entry => entry.name).sort();
    },
    async cleanup() {
      for (const name of await readdir(dir)) await unlink(pathOf(name));
      await rmdir(dir);
    },
  };
}

function makeLock(): SaveDomainLock {
  let tail: Promise<unknown> = Promise.resolve();
  return {
    run(_key, task) {
      const result = tail.then(task);
      tail = result.catch(() => undefined);
      return result;
    },
  };
}

type Pack = ReturnType<typeof loadPack>;

function makeStack(pack: Pack, storageKey: string, files: TempDomain['files'], clock: Clock, identity: Identity) {
  const repository: ThreeSlotSaveRepository = new ThreeSlotSaveRepository({
    files, lock: makeLock(), domain: storageKey, versions: pack.resolver, usage: 'SIMULATOR',
    newId: () => identity.newId(), recoveryWall: () => clock.wallNowMs(),
  });
  const makeApp = () => createGameApplication({
    versions: pack.resolver, engine: createProductionFishingEngine(), save: repository,
    deleteEvidence: repository, clock, identity, storageDomain: storageKey, usage: 'SIMULATOR',
  });
  return { repository, makeApp };
}

function viewSnapshot(read: ReadApi, label: string, at: number, login: number | 'final' | 'bd05') {
  const player = read.player();
  const inventory = read.inventory();
  const fishing = read.fishing();
  const persistence = read.persistence();
  return {
    kind: 'snapshot', label, at, login,
    runState: read.commandMetadata().runState,
    persistence: persistence.status === 'READY'
      ? { status: persistence.status, identity: persistence.identity, revision: persistence.revision }
      : { status: persistence.status },
    player: {
      level: player.level, xpInLevel: player.xpInLevel, nextXp: player.nextXp,
      unspent: player.unspent, allocated: player.allocated, gold: player.gold,
      offlineAllowanceMs: player.offlineAllowanceMs,
    },
    inventory: {
      warehouseTierId: inventory.warehouseTierId, capacity: inventory.capacity, count: inventory.count,
      rods: inventory.rods, lines: inventory.lines, pending: inventory.pending ?? null,
    },
    fishing: {
      phase: fishing.phase, pauseReason: fishing.pauseReason ?? null, enabled: fishing.enabled,
      selection: fishing.selection, progress: fishing.progress,
    },
    policies: read.policies(),
    counts: { ...read.statistics().counts },
  };
}

export async function warehousePages(read: ReadApi, pageSize = 10) {
  const items: PublicFish[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const page = unwrap(read.fish({ owner: { kind: 'WAREHOUSE' }, limit: pageSize, sort: 'TIME_DESC',
      ...(cursor === undefined ? {} : { cursor }) }), 'warehouse page');
    pages += 1;
    assert(pages <= 64, 'warehouse pagination did not terminate');
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor !== undefined);
  const ids = new Set(items.map(item => item.id));
  assert.equal(ids.size, items.length, 'warehouse pages contain duplicate fish ids');
  assert.equal(items.length, read.inventory().count, 'warehouse pages do not cover the warehouse count');
  return { items: items.sort(byCatch), pages };
}

function reportFor(read: ReadApi, startedAt: number, endedAt: number): OfflineReport {
  const page = unwrap(read.reports({ limit: 10 }), 'offline reports');
  const report = page.items.find(item => item.startedAt === startedAt && item.endedAt === endedAt);
  assert(report, `expected a genuine offline report for [${startedAt}, ${endedAt})`);
  return report;
}

interface Counters {
  sells: number; sellRejections: number; protectedSales: number; protectedMoves: number;
  starts: number; resumes: number; allocations: number; buys: number; unlocks: number;
  policySets: number; selectionChanges: number; regionChanges: number; otherRejections: Record<string, number>;
}

const zeroCounters = (): Counters => ({
  sells: 0, sellRejections: 0, protectedSales: 0, protectedMoves: 0, starts: 0, resumes: 0,
  allocations: 0, buys: 0, unlocks: 0, policySets: 0, selectionChanges: 0, regionChanges: 0, otherRejections: {},
});

interface Milestones {
  firstCatchAt: number | null;
  firstLevelAt: number | null;
  streamAffordableAt: number | null;
  streamBoughtAt: number | null;
  level8At: number | null;
  unlockedAt: number | null;
  reservoirCatchAt: number | null;
}

const zeroMilestones = (): Milestones => ({
  firstCatchAt: null, firstLevelAt: null, streamAffordableAt: null, streamBoughtAt: null,
  level8At: null, unlockedAt: null, reservoirCatchAt: null,
});

interface RunContext {
  caseName: 'B' | 'D';
  config: CaseManifest;
  write: Evidence;
  guard: () => void;
}

// ---------------------------------------------------------------------------
// One case: fresh isolated domain, formal application, fixed calendar.

async function runCase(pack: Pack, ctx: RunContext) {
  const { config, write, guard } = ctx;
  const clock = new Clock();
  const identity = new Identity(config.seed32);
  const saveDomain = await tempDomain();
  write({ kind: 'save-domain', dir: saveDomain.dir, storageKey: 'ifp1.bd.' + config.runId });
  const { repository, makeApp } = makeStack(pack, 'ifp1.bd.' + config.runId, saveDomain.files, clock, identity);
  const app = makeApp();
  const read = app.read;
  const counters = zeroCounters();
  const milestones = zeroMilestones();
  let loginsDone = 0;
  let previousVisible = '';

  async function dispatch(command: Command) {
    const { revision, nextSeq, runState } = read.commandMetadata();
    assert.equal(runState, 'RUNNING', 'player commands require the foreground');
    const envelope = { seq: nextSeq, expectedRevision: revision, command };
    const result = await app.dispatch(envelope);
    write({ kind: 'dispatch', at: clock.wallNowMs(), login: loginsDone, envelope, result });
    return result;
  }

  function milestone(name: string, field: keyof Milestones) {
    if (milestones[field] !== null) return;
    (milestones as unknown as Record<string, number | null>)[field] = clock.wallNowMs();
    write({ kind: 'milestone', name, at: clock.wallNowMs(), fishingMs: read.statistics().counts.fishingMs,
      login: loginsDone });
  }

  function recordMilestones() {
    const counts = read.statistics().counts;
    if (BigInt(counts.successes) > 0n) milestone('FIRST_CATCH', 'firstCatchAt');
    const level = BigInt(read.player().level);
    if (level >= 2n) milestone('FIRST_LEVEL_2', 'firstLevelAt');
    const stream = read.offers().find(offer => offer.item.id === streamRod);
    if (stream && !stream.owned && stream.eligible && stream.canAfford) milestone('STREAM_ROD_AFFORDABLE', 'streamAffordableAt');
    if (level >= 8n) milestone('LEVEL_8', 'level8At');
    const region = read.regions().find(entry => entry.id === reservoir);
    if (region?.unlocked) milestone('RESERVOIR_UNLOCKED', 'unlockedAt');
    if (read.fishing().selection.regionId === reservoir) {
      const caught = Object.entries(read.statistics().byRegionSpecies)
        .some(([key, value]) => key.includes(reservoir) && BigInt(value.count) > 0n);
      if (caught) milestone('RESERVOIR_FIRST_CATCH', 'reservoirCatchAt');
    }
  }

  function visibleKey() {
    const player = read.player();
    const inventory = read.inventory();
    const fishing = read.fishing();
    return [player.gold, player.level, player.unspent, inventory.count, inventory.pending?.id ?? '',
      fishing.phase, fishing.pauseReason ?? '', fishing.selection.rodId, fishing.selection.regionId,
      fishing.enabled].join('|');
  }

  async function act(login: number, first: boolean) {
    assert.equal(read.commandMetadata().runState, 'RUNNING');
    if (!first && visibleKey() === previousVisible) return;
    write(viewSnapshot(read, 'pre-clean', clock.wallNowMs(), login));

    if (first && login === 0 && config.policyMode === 'SELL_NEW_FIRST_COLOR') {
      const policies = read.policies();
      const next = { ...policies, overflow: 'SELL_NEW' as const, retain: config.retain!.map(rule => ({ ...rule })) };
      unwrap(await dispatch({ type: 'SET_POLICIES', policies: next }), 'SET_POLICIES');
      counters.policySets += 1;
      const readBack = read.policies();
      assert.equal(readBack.overflow, 'SELL_NEW', 'overflow policy readback');
      assert.deepEqual(readBack.retain, next.retain, 'retain rule readback');
      write({ kind: 'policies-readback', at: clock.wallNowMs(), login, policies: readBack });
    }

    const warehouse = await warehousePages(read);
    write({ kind: 'warehouse-read', at: clock.wallNowMs(), login, pages: warehouse.pages,
      count: warehouse.items.length, pending: read.inventory().pending ?? null,
      items: warehouse.items.map(item => ({ id: item.id, speciesId: item.speciesId, catchAt: item.catchAt,
        saleGold: item.saleGold, protected: item.protected, manualLocked: item.manualLocked })) });

    for (const batch of saleBatches(warehouse.items)) {
      const result = await dispatch({ type: 'SELL_FISH', fishIds: batch.map(item => item.id), confirmProtected: false });
      if (!result.ok) {
        counters.sellRejections += 1;
        write({ kind: 'sale-rejected', at: clock.wallNowMs(), login, code: result.error.code,
          fishIds: batch.map(item => item.id) });
        break;
      }
      counters.sells += 1;
    }

    for (const item of protectedTargets(warehouse.items, read.inventory().pending)) {
      let handled = false;
      for (const tank of read.tanks().sort((a, b) => a.slot - b.slot || lexical(a.id, b.id))) {
        if (BigInt(tank.usedSpace) >= BigInt(tank.totalSpace)) continue;
        const moved = await dispatch({ type: 'MOVE_FISH', fishId: item.id, destination: { kind: 'TANK', tankId: tank.id } });
        if (moved.ok) { handled = true; counters.protectedMoves += 1; break; }
        if (moved.error.code !== 'TANK_FULL' && moved.error.code !== 'TANK_INCOMPATIBLE') break;
      }
      if (!handled) {
        const sold = await dispatch({ type: 'SELL_FISH', fishIds: [item.id], confirmProtected: true });
        if (sold.ok) {
          counters.protectedSales += 1;
          write({ kind: 'protected-sale', at: clock.wallNowMs(), login, id: item.id, owner: item.owner,
            saleGold: item.saleGold });
        } else {
          write({ kind: 'protected-blocked', at: clock.wallNowMs(), login, id: item.id, code: sold.error.code });
        }
      }
    }

    const player = read.player();
    if (player.unspent !== '0') {
      unwrap(await dispatch({ type: 'ALLOCATE', points: allocation(player.unspent, player.allocated) }), 'ALLOCATE');
      counters.allocations += 1;
    }

    const rodDecision = purchaseDecision(read.offers(), streamRod);
    if (rodDecision.buy) {
      unwrap(await dispatch({ type: 'BUY', offerId: rodDecision.offerId, quantity: '1' }), 'BUY rod.stream');
      counters.buys += 1;
      milestone('STREAM_ROD_BOUGHT', 'streamBoughtAt');
      const pick = { ...read.fishing().selection, rodId: streamRod };
      if (read.admission(pick).allowed) {
        const equipped = await dispatch({ type: 'CHANGE_SELECTION', selection: pick });
        if (equipped.ok) counters.selectionChanges += 1;
      }
    }

    const region = read.regions().find(entry => entry.id === reservoir);
    if (region && !region.unlocked && region.eligible && read.inventory().rods.includes(streamRod) &&
        BigInt(read.player().level) >= 8n && BigInt(read.player().gold) >= BigInt(region.cost)) {
      unwrap(await dispatch({ type: 'UNLOCK_REGION', regionId: reservoir }), 'UNLOCK_REGION');
      counters.unlocks += 1;
    }
    const unlockedRegion = read.regions().find(entry => entry.id === reservoir);
    if (unlockedRegion?.unlocked && read.fishing().selection.regionId !== reservoir) {
      const current = read.fishing().selection;
      const pick = { regionId: reservoir, positionId: 'pos.r1', rodId: current.rodId,
        lineId: current.lineId, baitId: 'bait.free' };
      if (read.admission(pick).allowed) {
        const moved = await dispatch({ type: 'CHANGE_REGION', regionId: reservoir, selection: pick });
        if (moved.ok) counters.regionChanges += 1;
      }
    }

    const state = read.fishing();
    const inventory = read.inventory();
    if (state.phase === 'PAUSED') {
      const stillBlocked = (state.pauseReason === 'PENDING_FISH' && inventory.pending !== undefined) ||
        (state.pauseReason === 'WAREHOUSE_FULL' && inventory.count >= inventory.capacity);
      if (!stillBlocked) {
        const result = await dispatch({ type: 'RESUME_FISHING' });
        if (result.ok) counters.resumes += 1;
        else write({ kind: 'resume-rejected', at: clock.wallNowMs(), login, code: result.error.code });
      }
    } else if (state.phase === 'IDLE' && !state.enabled) {
      unwrap(await dispatch({ type: 'START_FISHING' }), 'START_FISHING');
      counters.starts += 1;
    }

    write(viewSnapshot(read, 'post-clean', clock.wallNowMs(), login));
    previousVisible = visibleKey();
  }

  async function foregroundLoop(login: number, end: number) {
    while (clock.wallNowMs() + 1_000 < end) {
      guard();
      clock.advanceTo(clock.wallNowMs() + 1_000);
      unwrap(await app.tick(), 'foreground tick');
      recordMilestones();
      await act(login, false);
    }
    clock.advanceTo(end);
    recordMilestones();
  }

  function cashState() {
    const counts = read.statistics().counts;
    return { at: clock.wallNowMs(), gold: read.player().gold, goldIn: counts.goldIn, goldOut: counts.goldOut };
  }

  function allowanceForLevel(level: bigint) {
    let allowance = 0;
    for (const tier of pack.config.offline.tiers) {
      if (BigInt(tier.minLevel) <= level) allowance = Math.max(allowance, tier.allowanceMs);
    }
    assert(allowance > 0, 'no offline allowance tier matches the player level');
    return allowance;
  }

  const gaps: { expected: number; fishingMs: number; pausedMs: number; lostMs: number; reportId: string;
    sessionId: string; deadline: number; startedAt: number; endedAt: number }[] = [];
  const expectedGaps = config.logins.slice(1)
    .map((entry, index) => entry.at - (config.logins[index].at + config.logins[index].foregroundMs));
  expectedGaps.push(config.durationMs -
    (config.logins[config.logins.length - 1].at + config.logins[config.logins.length - 1].foregroundMs));

  const initial = unwrap(await app.initialize(), 'initialize');
  assert.equal(initial.state, 'RUNNING', 'fresh initialize must run');
  const opened = read.player();
  assert.equal(opened.level, '1');
  assert.equal(opened.gold, '0');
  assert.equal(read.inventory().capacity, 30);
  assert.equal(read.inventory().count, 0);
  assert.equal(read.policies().overflow, 'STOP');
  assert.equal(read.policies().replenish.enabled, false);
  assert.equal(read.fishing().phase, 'IDLE');
  write({ kind: 'initialize', at: clock.wallNowMs(), result: initial,
    fingerprint: { contentHash: pack.manifest.contentHash, packId: pack.manifest.contentPackId,
      experiment: pack.manifest.experiment, version: pack.manifest.version, fingerprints: pack.fingerprints,
      releaseRejected: pack.releaseDiagnostics.map(issue => issue.code) } });
  write(viewSnapshot(read, 'new-game', 0, 0));
  const opening = cashState();
  const cashTimeline: object[] = [{ kind: 'cash-open', ...opening }];
  let foregroundTotal = 0;
  const returns: object[] = [];

  for (const [index, entry] of config.logins.entries()) {
    guard();
    if (index > 0) {
      const previous = config.logins[index - 1];
      const hide = previous.at + previous.foregroundMs;
      const leave = cashState();
      const leaveCounts = read.statistics().counts;
      const leaveLevel = BigInt(read.player().level);
      clock.advanceTo(entry.at);
      unwrap(await app.onShow(), 'onShow');
      const report = reportFor(read, hide, entry.at);
      assert.equal(report.startedAt, hide, 'report start boundary');
      assert.equal(report.endedAt, entry.at, 'report end boundary');
      assert.equal(report.deadline - report.startedAt, allowanceForLevel(leaveLevel),
        'offline allowance tier of the leaving level');
      gaps.push({ expected: entry.at - hide, fishingMs: report.acc.fishingMs, pausedMs: report.acc.pausedMs,
        lostMs: report.acc.lostMs, reportId: report.id, sessionId: report.sessionId,
        deadline: report.deadline, startedAt: report.startedAt, endedAt: report.endedAt });
      const ret = cashState();
      reconcileCash(BigInt(leave.gold), BigInt(ret.goldIn) - BigInt(leave.goldIn),
        BigInt(ret.goldOut) - BigInt(leave.goldOut), BigInt(ret.gold), 'offline gap ' + index);
      cashTimeline.push({ kind: 'cash-after-offline', login: index, leave, ret });
      const countsAfter = read.statistics().counts;
      write({ kind: 'offline-report', login: index, report,
        cross: { statsFishingDelta: deltaNat(countsAfter.fishingMs, leaveCounts.fishingMs),
          reportFishingMs: report.acc.fishingMs,
          statsGoldInDelta: deltaNat(ret.goldIn, leave.goldIn), reportGoldIn: report.acc.goldIn,
          statsGoldOutDelta: deltaNat(ret.goldOut, leave.goldOut), reportGoldOut: report.acc.goldOut,
          statsSuccessDelta: deltaNat(countsAfter.successes, leaveCounts.successes) } });
      const view = viewSnapshot(read, 'return-before-actions', clock.wallNowMs(), index);
      returns.push(view);
      write(view);
    }
    loginsDone = index + 1;
    await act(index, true);
    const end = entry.at + entry.foregroundMs;
    await foregroundLoop(index, end);
    foregroundTotal += entry.foregroundMs;
    recordMilestones();
    write(viewSnapshot(read, 'leave', end, index));
    assert.equal(clock.wallNowMs(), end, 'exit boundary');
    unwrap(await app.onHide(), 'onHide');
    write({ kind: 'hide', at: end, gapStartedAt: end });
  }

  // Final return: settle only, record the player-visible state, no further actions.
  const last = config.logins[config.logins.length - 1];
  const lastHide = last.at + last.foregroundMs;
  assert.equal(clock.wallNowMs(), lastHide, 'final hide boundary');
  const leave = cashState();
  const leaveCounts = read.statistics().counts;
  const leaveLevel = BigInt(read.player().level);
  clock.advanceTo(config.durationMs);
  unwrap(await app.onShow(), 'final onShow');
  const report = reportFor(read, lastHide, config.durationMs);
  assert.equal(report.deadline - report.startedAt, allowanceForLevel(leaveLevel),
    'offline allowance tier of the final leaving level');
  gaps.push({ expected: config.durationMs - lastHide, fishingMs: report.acc.fishingMs,
    pausedMs: report.acc.pausedMs, lostMs: report.acc.lostMs, reportId: report.id, sessionId: report.sessionId,
    deadline: report.deadline, startedAt: report.startedAt, endedAt: report.endedAt });
  const ret = cashState();
  reconcileCash(BigInt(leave.gold), BigInt(ret.goldIn) - BigInt(leave.goldIn),
    BigInt(ret.goldOut) - BigInt(leave.goldOut), BigInt(ret.gold), 'offline gap final');
  cashTimeline.push({ kind: 'cash-after-offline', login: 'final', leave, ret });
  {
    const countsAfter = read.statistics().counts;
    write({ kind: 'offline-report', login: 'final', report,
      cross: { statsFishingDelta: deltaNat(countsAfter.fishingMs, leaveCounts.fishingMs),
        reportFishingMs: report.acc.fishingMs,
        statsGoldInDelta: deltaNat(ret.goldIn, leave.goldIn), reportGoldIn: report.acc.goldIn,
        statsGoldOutDelta: deltaNat(ret.goldOut, leave.goldOut), reportGoldOut: report.acc.goldOut,
        statsSuccessDelta: deltaNat(countsAfter.successes, leaveCounts.successes) } });
  }
  const terminal = viewSnapshot(read, 'terminal-before-actions', clock.wallNowMs(), 'final');
  returns.push(terminal);
  write(terminal);
  checkTimeConservation(gaps, expectedGaps, config.durationMs, foregroundTotal);
  reconcileCash(BigInt(opening.gold), BigInt(ret.goldIn), BigInt(ret.goldOut), BigInt(ret.gold), 'full day');
  write({ kind: 'terminal-sealed', at: clock.wallNowMs(), gold: terminal.player.gold });

  // BD05: both cases read the terminal save back VALID; B additionally repeats onShow and reopens
  // the same domain with a fresh application at the same wall clock, without advancing or dispatching.
  const loaded = await repository.load();
  if (loaded.kind !== 'VALID') throw new Error('terminal save must read back VALID, got ' + loaded.kind);
  const saveReadback = {
    epoch: loaded.epoch, revision: loaded.revision,
    gold: (loaded.state as { gold: string }).gold,
    level: (loaded.state as { level: string }).level,
    xpInLevel: (loaded.state as { xpInLevel: string }).xpInLevel,
    cursorMs: (loaded.state as { cursorMs: number }).cursorMs,
    stateRevision: (loaded.state as { stateRevision: string }).stateRevision,
  };
  write({ kind: 'save-readback', loaded: saveReadback });
  assert.equal(saveReadback.gold, terminal.player.gold, 'save readback gold');
  assert.equal(saveReadback.level, terminal.player.level, 'save readback level');
  assert.equal(saveReadback.xpInLevel, terminal.player.xpInLevel, 'save readback xp');
  assert.equal(saveReadback.cursorMs, clock.wallNowMs(), 'save readback cursor');

  let bd05: object | undefined;
  if (config.bd05 === 'REPEAT_SHOW_AND_REOPEN') {
    const beforeRepeat = viewSnapshot(read, 'bd05-before-repeat', clock.wallNowMs(), 'bd05');
    unwrap(await app.onShow(), 'repeat onShow');
    const afterRepeat = viewSnapshot(read, 'bd05-after-repeat', clock.wallNowMs(), 'bd05');
    assert.deepEqual(afterRepeat.counts, beforeRepeat.counts, 'repeat onShow changed statistics');
    assert.deepEqual(afterRepeat.player, beforeRepeat.player, 'repeat onShow changed the player');
    assert.deepEqual(afterRepeat.inventory, beforeRepeat.inventory, 'repeat onShow changed the warehouse');
    assert.deepEqual(afterRepeat.persistence, beforeRepeat.persistence, 'repeat onShow changed persistence');
    assert.equal(read.commandMetadata().runState, 'RUNNING', 'repeat onShow run state');

    const reopenedApp = makeApp();
    const reopened = unwrap(await reopenedApp.initialize(), 'reopen initialize');
    assert.equal(reopened.state, 'RUNNING', 'reopened save must run');
    const persistence = reopenedApp.read.persistence();
    assert.equal(persistence.status, 'READY', 'reopened persistence must be READY');
    const reopenedView = viewSnapshot(reopenedApp.read, 'bd05-reopened', clock.wallNowMs(), 'bd05');
    assert.equal(reopenedView.player.gold, beforeRepeat.player.gold, 'reopen changed gold');
    assert.equal(reopenedView.player.level, beforeRepeat.player.level, 'reopen changed level');
    assert.deepEqual(reopenedView.counts, beforeRepeat.counts, 'reopen changed statistics');
    assert.deepEqual(reopenedView.inventory, beforeRepeat.inventory, 'reopen changed the warehouse');
    assert.deepEqual(reopenedView.persistence, beforeRepeat.persistence, 'reopen changed the save identity');
    const reports = unwrap(reopenedApp.read.reports({ limit: 10 }), 'reopened reports');
    const expectedReportIds = gaps.map(gap => gap.reportId).sort();
    const actualReportIds = reports.items.map(item => item.id).sort();
    for (const id of expectedReportIds) assert(actualReportIds.includes(id), 'reopen lost offline report ' + id);
    bd05 = { kind: 'bd05-reopen', reopened, persistence, counts: reopenedView.counts,
      inventory: reopenedView.inventory, reportIds: actualReportIds, repeatShowEqual: true };
    write(bd05);
  }

  const saveFiles = await saveDomain.describe(write);
  await saveDomain.cleanup();
  return { runId: config.runId, case: ctx.caseName, seed32: config.seed32, durationMs: config.durationMs,
    logins: config.logins, policyMode: config.policyMode, warehouse: config.warehouse,
    foregroundMs: foregroundTotal, gaps, expectedGaps, counters, milestones, terminal: returns[returns.length - 1],
    returns, cashTimeline, saveReadback, saveFiles, bd05 };
}

// ---------------------------------------------------------------------------
// CLI

function safeEvidenceRoot(path: string) {
  const real = realpathSync(path);
  assert.equal(real.toLowerCase(), resolve(path).toLowerCase(), 'evidence root was redirected');
  return real;
}

/** Exclusive creation: an existing output directory must fail the run before any save exists. */
export function claimRunDirectory(path: string): void {
  mkdirSync(path);
}

export async function main(args: string[]) {
  const { caseName } = parseBdArguments(args);
  const here = fileURLToPath(new URL('./', import.meta.url));
  const manifestPath = join(here, 'manifest.json');
  const eventsText = readFileSync(join(root, 'reports/content/IF-CONTENT-P1-SIM/EVENTS.md'), 'utf8');
  const manifest = validateManifest(JSON.parse(readFileSync(manifestPath, 'utf8')), eventsText);
  const config = manifest.cases[caseName];

  const pack = loadPack();
  assert.equal(pack.manifest.contentHash, manifest.contentHash, 'runtime contentHash mismatch');
  const evidenceRoot = safeEvidenceRoot(join(root, manifest.evidenceRoot));
  const appDir = join(evidenceRoot, config.runId);
  assert.equal(dirname(appDir), evidenceRoot, 'run directory must be a direct child of the evidence root');
  claimRunDirectory(appDir);
  writeFileSync(join(appDir, 'reservation.json'),
    JSON.stringify({ runId: config.runId, case: caseName, seed32: config.seed32,
      manifestSha256: sha256(readFileSync(manifestPath)), authorizationEvent: manifest.authorizationEvent }) + '\n',
    { flag: 'wx' });

  const fd = openSync(join(appDir, 'trace.jsonl'), 'wx');
  const hash = createHash('sha256');
  const started = performance.now();
  let bytes = 0;
  const write: Evidence = row => {
    const line = Buffer.from(JSON.stringify(row) + '\n');
    assert(bytes + line.length <= manifest.limits.bytesPerRun, 'EVIDENCE_LIMIT_EXCEEDED');
    assert.equal(writeSync(fd, line), line.length, 'trace write incomplete');
    bytes += line.length;
    hash.update(line);
  };
  const guard = () => {
    assert(performance.now() - started <= manifest.limits.wallMsPerRun, 'WALL_LIMIT_EXCEEDED');
  };
  try {
    const result = await runCase(pack, { caseName, config, write, guard });
    const summary = { ...result, status: 'COMPLETE', elapsedMs: Math.round(performance.now() - started),
      bytes, traceSha256: hash.digest('hex'),
      pack: { contentHash: pack.manifest.contentHash, version: pack.manifest.version,
        experiment: pack.manifest.experiment } };
    closeSync(fd);
    writeFileSync(join(appDir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
    process.stdout.write(JSON.stringify({ runId: config.runId, status: 'COMPLETE',
      elapsedMs: summary.elapsedMs, bytes, traceSha256: summary.traceSha256 }) + '\n');
  } catch (error) {
    const status = error instanceof Error && error.message.includes('LIMIT_EXCEEDED') ? 'BUDGET_EXCEEDED' : 'FAIL';
    const summary = { runId: config.runId, case: caseName, status,
      elapsedMs: Math.round(performance.now() - started), bytes,
      error: error instanceof Error ? error.stack : String(error) };
    try { write({ kind: 'anomaly', at: performance.now(), status, error: summary.error }); }
    catch { /* trace may already be over budget */ }
    closeSync(fd);
    writeFileSync(join(appDir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
    process.stdout.write(JSON.stringify({ runId: config.runId, status,
      elapsedMs: summary.elapsedMs, bytes }) + '\n');
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
