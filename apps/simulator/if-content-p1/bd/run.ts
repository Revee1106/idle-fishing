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
import type { ClockProvider, Command, IdentityProvider, OfflineReport, PublicFish, ReadApi, Stats } from '@idle-fishing/contracts';
import { loadPack, root, sha256, unwrap } from '../fixed.ts';

// Fixed first-day B/D comparison (BD-R1). One entry point, one input manifest,
// no framework: the runner drives the formal ApplicationApi with a virtual
// clock, a deterministic identity and an isolated temporary save domain.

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
  version: 'bd.r1';
  authorizationEvent: string;
  contentHash: string;
  fixedCandidate: string;
  taskBook: string;
  evidenceRoot: string;
  limits: { wallMsPerRun: number; bytesPerRun: number };
  cases: { B: CaseManifest; D: CaseManifest };
}

// ---------------------------------------------------------------------------
// Evidence serialization: the single BigInt-safe path used by the real trace
// writer and by every summary write, so no raw BigInt can reach JSON.stringify.

export const bigintText = (_key: string, value: unknown): unknown =>
  typeof value === 'bigint' ? value.toString() : value;

/** One serialization path for trace lines and summaries; always ends with a newline. */
export function stringifyEvidence(value: unknown): string {
  return JSON.stringify(value, bigintText) + '\n';
}

export interface EvidenceSink {
  write(row: object): void;
  close(): { bytes: number; sha256: string };
}

/** Real evidence writer: exclusive file, bounded bytes, SHA-256 over exactly the written bytes. */
export function openEvidenceSink(path: string, limitBytes: number): EvidenceSink {
  assert(Number.isSafeInteger(limitBytes) && limitBytes > 0, 'evidence limit must be a positive integer');
  const fd = openSync(path, 'wx');
  const hash = createHash('sha256');
  let bytes = 0;
  let closed = false;
  return {
    write(row: object) {
      assert(!closed, 'evidence sink already closed');
      const line = Buffer.from(stringifyEvidence(row));
      assert(bytes + line.length <= limitBytes, 'EVIDENCE_LIMIT_EXCEEDED');
      assert.equal(writeSync(fd, line), line.length, 'trace write incomplete');
      bytes += line.length;
      hash.update(line);
    },
    close() {
      assert(!closed, 'evidence sink closed twice');
      closed = true;
      closeSync(fd);
      return { bytes, sha256: hash.digest('hex') };
    },
  };
}

/** Success and failure summaries use the same BigInt-safe serialization. */
export function writeSummaryFile(path: string, summary: unknown): void {
  writeFileSync(path, stringifyEvidence(summary), { flag: 'wx' });
}

// ---------------------------------------------------------------------------
// Input validation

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
  assert.equal(raw.version, 'bd.r1', 'manifest version must be bd.r1');
  assert.equal(raw.authorizationEvent, 'IF-CONTENT-P1-SIM-OWNER-BD-R1-EXEC-AUTH-01',
    'authorization event must be the R1 event');
  const headings = eventsText.match(new RegExp('^## ' + raw.authorizationEvent + ' ', 'gm')) ?? [];
  assert.equal(headings.length, 1, 'authorization event heading must appear exactly once in EVENTS.md');
  assert.equal(raw.contentHash, 'c0c27879ecc365633dbc1fe62927a82f2a9f74cf9d518b39114e5bf9d793b6ab');
  assert.equal(raw.fixedCandidate, '699846174aff8d575a96938cb094cefbbf226137');
  assert.equal(raw.taskBook, 'reports/content/IF-CONTENT-P1-SIM/TASK-BD-R1.md', 'task book must be TASK-BD-R1.md');
  assert.equal(raw.evidenceRoot, 'reports/content/IF-CONTENT-P1-SIM/evidence/bd-r1',
    'evidence root must be evidence/bd-r1');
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
    assert.equal(value.runId, name === 'B' ? 'bd-r1-b-01' : 'bd-r1-d-01', 'run id must be the fresh R1 key');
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

// ---------------------------------------------------------------------------
// Pure planning helpers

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
const byCatch = (a: PublicFish, b: PublicFish) => a.catchAt - b.catchAt || lexical(a.id, b.id);

/** Canonical Nat difference for evidence rows: always a decimal string, never a raw BigInt. */
export function deltaNat(left: string, right: string): string {
  return String(BigInt(left) - BigInt(right));
}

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

/** True when the item is not owned, eligible and affordable right now (checked before any BUY). */
export function affordableNow(
  offers: readonly { item: { id: string }; owned: boolean; eligible: boolean; canAfford: boolean }[],
  itemId: string,
): boolean {
  const offer = offers.find(entry => entry.item.id === itemId);
  return !!offer && !offer.owned && offer.eligible && offer.canAfford;
}

export interface StashFish {
  id: string;
  owner: string;
  manualLocked: boolean;
  protected: boolean | null;
}

export function stashFishFromView(fish: readonly PublicFish[]): StashFish[] {
  return fish.map(item => ({
    id: item.id,
    owner: item.owner.kind === 'TANK' ? 'TANK:' + item.owner.tankId : item.owner.kind,
    manualLocked: item.manualLocked,
    protected: item.protected,
  })).sort((a, b) => lexical(a.id, b.id));
}

export function stashFishFromState(state: unknown): StashFish[] {
  const fish = (state as { fish: Record<string, { id: string; owner: { kind: string; tankId?: string };
    manualLocked: boolean }> }).fish;
  return Object.values(fish).map(item => ({
    id: item.id,
    owner: item.owner.kind === 'TANK' ? 'TANK:' + item.owner.tankId : item.owner.kind,
    manualLocked: item.manualLocked,
    protected: null,
  })).sort((a, b) => lexical(a.id, b.id));
}

/** Stash identity check: same ids, owners and lock flags; a single difference must fail. */
export function assertSameStash(expected: readonly StashFish[], actual: readonly StashFish[], label: string): void {
  assert.equal(actual.length, expected.length, label + ': stash fish count differs');
  for (const [index, item] of expected.entries()) {
    assert.equal(actual[index].id, item.id, label + ': stash fish id differs');
    assert.equal(actual[index].owner, item.owner, label + ': stash fish owner differs for ' + item.id);
    assert.equal(actual[index].manualLocked, item.manualLocked, label + ': stash lock differs for ' + item.id);
    if (item.protected !== null) {
      assert.equal(actual[index].protected, item.protected, label + ': stash protection differs for ' + item.id);
    }
  }
}

/** Sellable / protected / locked split without double counting; pending listed separately. */
export function stashSummary(fish: readonly PublicFish[]) {
  const warehouse = fish.filter(item => item.owner.kind === 'WAREHOUSE');
  const pending = fish.filter(item => item.owner.kind === 'PENDING');
  const tanks = fish.filter(item => item.owner.kind === 'TANK');
  const sellable = warehouse.filter(item => !item.manualLocked && !item.protected && BigInt(item.saleGold) > 0n);
  const locked = warehouse.filter(item => item.manualLocked);
  const protectedOpen = warehouse.filter(item => !item.manualLocked && item.protected);
  const value = (rows: readonly PublicFish[]) => rows.reduce((sum, item) => sum + BigInt(item.saleGold), 0n).toString();
  return {
    warehouseCount: warehouse.length,
    tankCount: tanks.length,
    pendingIds: pending.map(item => item.id),
    sellable: sellable.map(item => ({ id: item.id, saleGold: item.saleGold })),
    sellableValue: value(sellable),
    lockedIds: locked.map(item => item.id),
    lockedValue: value(locked),
    protectedIds: protectedOpen.map(item => item.id),
    protectedValue: value(protectedOpen),
  };
}

export interface OfflineGapView {
  expected: number;
  fishingMs: number;
  pausedMs: number;
  lostMs: number;
  reportId: string;
  sessionId: string;
}

/** Every offline gap must conserve its full length across fishing, paused and lost time. */
export function checkGapConservation(gaps: readonly OfflineGapView[], expectedGaps: readonly number[]): void {
  assert.equal(gaps.length, expectedGaps.length, 'offline gap count mismatch (missing or duplicate report)');
  for (const [index, gap] of gaps.entries()) {
    assert.equal(gap.expected, expectedGaps[index], 'offline gap boundaries do not pair with the calendar');
    assert.equal(gap.fishingMs + gap.pausedMs + gap.lostMs, gap.expected,
      'offline time does not conserve fishing + paused + lost');
  }
}

/** The two offline reports must be independent sessions with independent report ids. */
export function checkDistinctSessions(rows: readonly { sessionId: string; reportId: string }[]): void {
  assert.equal(new Set(rows.map(row => row.sessionId)).size, rows.length, 'offline session ids must be distinct');
  assert.equal(new Set(rows.map(row => row.reportId)).size, rows.length, 'offline report ids must be distinct');
}

/** Day-level conservation: foreground calendar plus both offline gaps is the full day. */
export function checkDayConservation(
  gaps: readonly OfflineGapView[], expectedGaps: readonly number[], durationMs: number, foregroundMs: number,
): void {
  checkGapConservation(gaps, expectedGaps);
  let background = 0;
  for (const gap of gaps) background += gap.expected;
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

/** Full-fish paging (all owners); ten items per page, unique ids, warehouse count reconciled. */
export async function allFishPages(read: ReadApi, pageSize = 10) {
  const items: PublicFish[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const page = unwrap(read.fish({ limit: pageSize, sort: 'TIME_DESC',
      ...(cursor === undefined ? {} : { cursor }) }), 'fish page');
    pages += 1;
    assert(pages <= 64, 'fish pagination did not terminate');
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor !== undefined);
  const ids = new Set(items.map(item => item.id));
  assert.equal(ids.size, items.length, 'fish pages contain duplicate ids');
  const warehouse = items.filter(item => item.owner.kind === 'WAREHOUSE');
  assert.equal(warehouse.length, read.inventory().count, 'warehouse pages do not cover the warehouse count');
  return { items: items.sort(byCatch), pages };
}

/** Evidence row with the per-fish stash list and the recomputable valuation split. */
function stashRow(read: ReadApi, fish: readonly PublicFish[], label: string, at: number,
  login: number | 'final' | 'bd05', pages: number) {
  return {
    kind: 'stash', label, at, login, pages,
    inventory: { tierId: read.inventory().warehouseTierId, capacity: read.inventory().capacity,
      count: read.inventory().count },
    summary: stashSummary(fish),
    pending: read.inventory().pending ?? null,
    fish: fish.map(item => ({ id: item.id, speciesId: item.speciesId, catchAt: item.catchAt,
      saleGold: item.saleGold, owner: item.owner, protected: item.protected, manualLocked: item.manualLocked })),
  };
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

interface MilestoneRecord {
  at: number;
  occurredAt: number | null;
}

interface Milestones {
  firstCatch: MilestoneRecord | null;
  firstLevel: MilestoneRecord | null;
  streamAffordable: MilestoneRecord | null;
  streamBought: MilestoneRecord | null;
  level8: MilestoneRecord | null;
  unlocked: MilestoneRecord | null;
  reservoirCatch: MilestoneRecord | null;
}

const zeroMilestones = (): Milestones => ({
  firstCatch: null, firstLevel: null, streamAffordable: null, streamBought: null,
  level8: null, unlocked: null, reservoirCatch: null,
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
  const soldIds = new Set<string>();

  async function dispatch(command: Command) {
    const { revision, nextSeq, runState } = read.commandMetadata();
    assert.equal(runState, 'RUNNING', 'player commands require the foreground');
    const envelope = { seq: nextSeq, expectedRevision: revision, command };
    const result = await app.dispatch(envelope);
    write({ kind: 'dispatch', at: clock.wallNowMs(), login: loginsDone, envelope, result });
    return result;
  }

  function milestone(name: string, field: keyof Milestones, occurredAt: number | null) {
    if (milestones[field] !== null) return;
    const record = { at: clock.wallNowMs(), occurredAt };
    (milestones as unknown as Record<string, MilestoneRecord | null>)[field] = record;
    write({ kind: 'milestone', name, at: record.at, occurredAt, fishingMs: read.statistics().counts.fishingMs,
      login: loginsDone });
  }

  function firstCatchOccurredAt(): number | null {
    let earliest: number | null = null;
    for (const species of Object.values(read.statistics().bySpecies)) {
      if (BigInt(species.count) === 0n) continue;
      if (earliest === null || species.firstAt < earliest) earliest = species.firstAt;
    }
    return earliest;
  }

  function reservoirCatchOccurredAt(): number | null {
    let earliest: number | null = null;
    for (const [key, value] of Object.entries(read.statistics().byRegionSpecies)) {
      if (!key.includes(reservoir) || BigInt(value.count) === 0n) continue;
      if (earliest === null || value.firstAt < earliest) earliest = value.firstAt;
    }
    return earliest;
  }

  function recordMilestones() {
    const counts = read.statistics().counts;
    if (BigInt(counts.successes) > 0n) milestone('FIRST_CATCH', 'firstCatch', firstCatchOccurredAt());
    const level = BigInt(read.player().level);
    if (level >= 2n) milestone('FIRST_LEVEL_2', 'firstLevel', null);
    if (affordableNow(read.offers(), streamRod)) milestone('STREAM_ROD_AFFORDABLE', 'streamAffordable', null);
    if (level >= 8n) milestone('LEVEL_8', 'level8', null);
    const region = read.regions().find(entry => entry.id === reservoir);
    if (region?.unlocked) milestone('RESERVOIR_UNLOCKED', 'unlocked', null);
    if (read.fishing().selection.regionId === reservoir) {
      milestone('RESERVOIR_FIRST_CATCH', 'reservoirCatch', reservoirCatchOccurredAt());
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

    const all = await allFishPages(read);
    const warehouse = all.items.filter(item => item.owner.kind === 'WAREHOUSE');
    for (const id of warehouse.map(item => item.id)) {
      assert(!soldIds.has(id), 'sold fish must not be held again: ' + id);
    }
    write(stashRow(read, all.items, 'pre-clean', clock.wallNowMs(), login, all.pages));

    for (const batch of saleBatches(warehouse)) {
      const result = await dispatch({ type: 'SELL_FISH', fishIds: batch.map(item => item.id), confirmProtected: false });
      if (!result.ok) {
        counters.sellRejections += 1;
        write({ kind: 'sale-rejected', at: clock.wallNowMs(), login, code: result.error.code,
          fishIds: batch.map(item => item.id) });
        break;
      }
      counters.sells += 1;
      for (const item of batch) soldIds.add(item.id);
    }

    for (const item of protectedTargets(warehouse, read.inventory().pending)) {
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
          soldIds.add(item.id);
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

    // First-affordability is checked before any purchase so a same-tick buy cannot hide it.
    recordMilestones();
    const rodDecision = purchaseDecision(read.offers(), streamRod);
    if (rodDecision.buy) {
      unwrap(await dispatch({ type: 'BUY', offerId: rodDecision.offerId, quantity: '1' }), 'BUY rod.stream');
      counters.buys += 1;
      milestone('STREAM_ROD_BOUGHT', 'streamBought', clock.wallNowMs());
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
      milestone('RESERVOIR_UNLOCKED', 'unlocked', clock.wallNowMs());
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

    const after = await allFishPages(read);
    write(stashRow(read, after.items, 'post-clean', clock.wallNowMs(), login, after.pages));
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
    // The last tick left the engine at end-1000; onHide advances it to the boundary.
    assert.equal(clock.wallNowMs(), end - 1_000, 'last foreground tick boundary');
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

  interface GapRecord extends OfflineGapView {
    deadline: number;
    startedAt: number;
    endedAt: number;
    allowanceMs: number;
  }
  const gaps: GapRecord[] = [];
  const expectedGaps = config.logins.slice(1)
    .map((entry, index) => entry.at - (config.logins[index].at + config.logins[index].foregroundMs));
  expectedGaps.push(config.durationMs -
    (config.logins[config.logins.length - 1].at + config.logins[config.logins.length - 1].foregroundMs));
  const cashTimeline: object[] = [];
  const returns: object[] = [];

  function confirmGap(label: string, hideBoundary: number, returnAt: number,
    leave: ReturnType<typeof cashState>, leaveCounts: Record<string, string>, leaveLevel: bigint) {
    const report = reportFor(read, hideBoundary, returnAt);
    assert.equal(report.startedAt, hideBoundary, label + ': report start boundary');
    assert.equal(report.endedAt, returnAt, label + ': report end boundary');
    const allowance = allowanceForLevel(leaveLevel);
    assert.equal(report.deadline - report.startedAt, allowance, label + ': offline allowance tier');
    assert.equal(report.deadline, report.startedAt + allowance, label + ': locked deadline');
    const gap = returnAt - hideBoundary;
    assert.equal(report.acc.fishingMs + report.acc.pausedMs + report.acc.lostMs, gap,
      label + ': offline time does not conserve fishing + paused + lost');
    const ret = cashState();
    reconcileCash(BigInt(leave.gold), BigInt(ret.goldIn) - BigInt(leave.goldIn),
      BigInt(ret.goldOut) - BigInt(leave.goldOut), BigInt(ret.gold), 'offline gap ' + label);
    const countsAfter = read.statistics().counts;
    assert.equal(deltaNat(countsAfter.goldIn, leaveCounts.goldIn), report.acc.goldIn,
      label + ': stats goldIn delta must equal the report');
    assert.equal(deltaNat(countsAfter.goldOut, leaveCounts.goldOut), report.acc.goldOut,
      label + ': stats goldOut delta must equal the report');
    assert.equal(deltaNat(countsAfter.fishingMs, leaveCounts.fishingMs), String(report.acc.fishingMs),
      label + ': stats fishing delta must equal the report');
    assert.equal(deltaNat(countsAfter.attempts, leaveCounts.attempts), report.acc.attempts,
      label + ': stats attempts delta must equal the report');
    gaps.push({ expected: gap, fishingMs: report.acc.fishingMs, pausedMs: report.acc.pausedMs,
      lostMs: report.acc.lostMs, reportId: report.id, sessionId: report.sessionId,
      deadline: report.deadline, startedAt: report.startedAt, endedAt: report.endedAt, allowanceMs: allowance });
    checkGapConservation(gaps, expectedGaps.slice(0, gaps.length));
    cashTimeline.push({ kind: 'cash-after-offline', label, leave, ret });
    write({ kind: 'offline-report', label, report,
      cross: { statsFishingDelta: deltaNat(countsAfter.fishingMs, leaveCounts.fishingMs),
        reportFishingMs: report.acc.fishingMs,
        statsGoldInDelta: deltaNat(ret.goldIn, leave.goldIn), reportGoldIn: report.acc.goldIn,
        statsGoldOutDelta: deltaNat(ret.goldOut, leave.goldOut), reportGoldOut: report.acc.goldOut,
        statsAttemptsDelta: deltaNat(countsAfter.attempts, leaveCounts.attempts), reportAttempts: report.acc.attempts } });
    const view = viewSnapshot(read, 'return-before-actions', clock.wallNowMs(), loginsDone);
    write(view);
    return view;
  }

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
  const openingCash = cashState();
  cashTimeline.push({ kind: 'cash-open', ...openingCash });
  let frontFishingTotal = 0;
  let foregroundTotal = 0;

  for (const [index, entry] of config.logins.entries()) {
    guard();
    loginsDone = index + 1;
    if (index > 0) {
      const previous = config.logins[index - 1];
      const hide = previous.at + previous.foregroundMs;
      const leave = cashState();
      const leaveCounts = read.statistics().counts;
      const leaveLevel = BigInt(read.player().level);
      clock.advanceTo(entry.at);
      unwrap(await app.onShow(), 'onShow');
      returns.push(confirmGap(String(index), hide, entry.at, leave, leaveCounts, leaveLevel));
      const all = await allFishPages(read);
      write(stashRow(read, all.items, 'return-before-actions', clock.wallNowMs(), loginsDone, all.pages));
      recordMilestones();
    }
    const foregroundFishingStart = read.statistics().counts.fishingMs;
    await act(index, true);
    const end = entry.at + entry.foregroundMs;
    await foregroundLoop(index, end);
    write(viewSnapshot(read, 'pre-leave-last-tick', end - 1_000, index));
    clock.advanceTo(end);
    unwrap(await app.onHide(), 'onHide');
    foregroundTotal += entry.foregroundMs;
    const leave = cashState();
    const leaveCounts = read.statistics().counts;
    const foregroundFishingMs = Number(BigInt(leaveCounts.fishingMs) - BigInt(foregroundFishingStart));
    assert(foregroundFishingMs >= 0 && foregroundFishingMs <= entry.foregroundMs,
      'foreground fishing time must stay within the session');
    frontFishingTotal += foregroundFishingMs;
    recordMilestones();
    write(viewSnapshot(read, 'leave-confirmed', end, index));
    const all = await allFishPages(read);
    write(stashRow(read, all.items, 'leave-confirmed', end, index, all.pages));
    write({ kind: 'leave', at: end, login: loginsDone, foregroundFishingMs, leave, leaveCounts });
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
  returns.push(confirmGap('final', lastHide, config.durationMs, leave, leaveCounts, leaveLevel));
  const terminalAll = await allFishPages(read);
  write(stashRow(read, terminalAll.items, 'terminal-before-actions', clock.wallNowMs(), 'final', terminalAll.pages));
  recordMilestones();
  const terminal = viewSnapshot(read, 'terminal-before-actions', clock.wallNowMs(), 'final');
  write(terminal);
  checkDistinctSessions(gaps);
  checkDayConservation(gaps, expectedGaps, config.durationMs, foregroundTotal);
  reconcileCash(BigInt(openingCash.gold), BigInt(cashState().goldIn), BigInt(cashState().goldOut),
    BigInt(cashState().gold), 'full day');
  assert(frontFishingTotal >= 0 && frontFishingTotal <= 720_000, 'whole-day foreground fishing must stay in 0..720000');
  write({ kind: 'terminal-sealed', at: clock.wallNowMs(), gold: terminal.player.gold,
    frontFishingTotal, foregroundTotal });

  // BD05: both cases read the terminal save back VALID; B additionally repeats onShow and reopens
  // the same domain with a fresh application at the same wall clock, without advancing or dispatching.
  const loaded = await repository.load();
  if (loaded.kind !== 'VALID') throw new Error('terminal save must read back VALID, got ' + loaded.kind);
  const stateView = loaded.state as unknown as {
    gold: string; level: string; xpInLevel: string; totalXp: string; cursorMs: number; stateRevision: string;
    reports: Record<string, { id: string; sessionId: string; startedAt: number; endedAt: number }>;
    stats: { counts: Record<string, string> };
  };
  const saveReadback = {
    epoch: loaded.epoch, revision: loaded.revision,
    gold: stateView.gold, level: stateView.level, xpInLevel: stateView.xpInLevel, totalXp: stateView.totalXp,
    cursorMs: stateView.cursorMs, stateRevision: stateView.stateRevision,
    reportIds: Object.keys(stateView.reports).sort(),
    reportSessions: Object.values(stateView.reports).map(item => item.sessionId).sort(),
    counts: stateView.stats.counts,
  };
  write({ kind: 'save-readback', loaded: saveReadback });
  assert.equal(saveReadback.gold, terminal.player.gold, 'save readback gold');
  assert.equal(saveReadback.level, terminal.player.level, 'save readback level');
  assert.equal(saveReadback.xpInLevel, terminal.player.xpInLevel, 'save readback xp');
  assert.equal(saveReadback.cursorMs, clock.wallNowMs(), 'save readback cursor');
  assert.deepEqual(saveReadback.counts.fishingMs, terminal.counts.fishingMs, 'save readback fishing stats');
  assert.deepEqual(saveReadback.reportIds, gaps.map(gap => gap.reportId).sort(), 'save readback report set');
  const stateStash = stashFishFromState(loaded.state);
  const viewStash = stashFishFromView(terminalAll.items);
  assert.equal(stateStash.length, viewStash.length, 'save stash count must match the view');
  for (const [index, item] of stateStash.entries()) {
    assert.equal(viewStash[index].id, item.id, 'save stash id must match the view');
    assert.equal(viewStash[index].owner, item.owner, 'save stash owner must match the view');
    assert.equal(viewStash[index].manualLocked, item.manualLocked, 'save stash lock must match the view');
  }

  let bd05: object | undefined;
  if (config.bd05 === 'REPEAT_SHOW_AND_REOPEN') {
    const beforeRepeat = viewSnapshot(read, 'bd05-before-repeat', clock.wallNowMs(), 'bd05');
    const beforeStash = await allFishPages(read);
    unwrap(await app.onShow(), 'repeat onShow');
    const afterRepeat = viewSnapshot(read, 'bd05-after-repeat', clock.wallNowMs(), 'bd05');
    const afterStash = await allFishPages(read);
    assert.deepEqual(afterRepeat.counts, beforeRepeat.counts, 'repeat onShow changed statistics');
    assert.deepEqual(afterRepeat.player, beforeRepeat.player, 'repeat onShow changed the player');
    assert.deepEqual(afterRepeat.inventory, beforeRepeat.inventory, 'repeat onShow changed the warehouse');
    assert.deepEqual(afterRepeat.persistence, beforeRepeat.persistence, 'repeat onShow changed persistence');
    assertSameStash(stashFishFromView(beforeStash.items), stashFishFromView(afterStash.items),
      'repeat onShow stash');
    assert.equal(read.commandMetadata().runState, 'RUNNING', 'repeat onShow run state');

    const reopenedApp = makeApp();
    const reopened = unwrap(await reopenedApp.initialize(), 'reopen initialize');
    assert.equal(reopened.state, 'RUNNING', 'reopened save must run');
    const persistence = reopenedApp.read.persistence();
    assert.equal(persistence.status, 'READY', 'reopened persistence must be READY');
    const reopenedView = viewSnapshot(reopenedApp.read, 'bd05-reopened', clock.wallNowMs(), 'bd05');
    assert.equal(reopenedView.player.gold, beforeRepeat.player.gold, 'reopen changed gold');
    assert.equal(reopenedView.player.level, beforeRepeat.player.level, 'reopen changed level');
    assert.equal(reopenedView.player.xpInLevel, beforeRepeat.player.xpInLevel, 'reopen changed xp');
    assert.deepEqual(reopenedView.counts, beforeRepeat.counts, 'reopen changed statistics');
    assert.deepEqual(reopenedView.inventory, beforeRepeat.inventory, 'reopen changed the warehouse');
    assert.deepEqual(reopenedView.persistence, beforeRepeat.persistence, 'reopen changed the save identity');
    const reopenedFish = await allFishPages(reopenedApp.read);
    assertSameStash(stashFishFromView(beforeStash.items), stashFishFromView(reopenedFish.items),
      'reopen stash');
    const reports = unwrap(reopenedApp.read.reports({ limit: 10 }), 'reopened reports');
    const actualReportIds = reports.items.map(item => item.id).sort();
    const expectedReportIds = gaps.map(gap => gap.reportId).sort();
    assert.deepEqual(actualReportIds, expectedReportIds, 'reopen report set');
    const actualSessions = reports.items.map(item => item.sessionId).sort();
    assert.deepEqual(actualSessions, gaps.map(gap => gap.sessionId).sort(), 'reopen session set');
    bd05 = { kind: 'bd05-reopen', reopened, persistence, counts: reopenedView.counts,
      inventory: reopenedView.inventory, fish: stashFishFromView(reopenedFish.items),
      reportIds: actualReportIds, sessionIds: actualSessions, repeatShowEqual: true };
    write(bd05);
  }

  const saveFiles = await saveDomain.describe(write);
  await saveDomain.cleanup();
  return { runId: config.runId, case: ctx.caseName, seed32: config.seed32, durationMs: config.durationMs,
    logins: config.logins, policyMode: config.policyMode, warehouse: config.warehouse,
    foregroundMs: foregroundTotal, frontFishingTotal, gaps, expectedGaps, counters, milestones,
    terminal, returns, cashTimeline, saveReadback, saveFiles, bd05,
    terminalStash: stashSummary(terminalAll.items) };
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
    stringifyEvidence({ runId: config.runId, case: caseName, seed32: config.seed32,
      manifestSha256: sha256(readFileSync(manifestPath)), authorizationEvent: manifest.authorizationEvent }),
    { flag: 'wx' });

  const sink = openEvidenceSink(join(appDir, 'trace.jsonl'), manifest.limits.bytesPerRun);
  const started = performance.now();
  const guard = () => {
    assert(performance.now() - started <= manifest.limits.wallMsPerRun, 'WALL_LIMIT_EXCEEDED');
  };
  try {
    const result = await runCase(pack, { caseName, config, write: sink.write, guard });
    const trace = sink.close();
    const summary = { ...result, status: 'COMPLETE', elapsedMs: Math.round(performance.now() - started),
      bytes: trace.bytes, traceSha256: trace.sha256,
      pack: { contentHash: pack.manifest.contentHash, version: pack.manifest.version,
        experiment: pack.manifest.experiment } };
    writeSummaryFile(join(appDir, 'summary.json'), summary);
    process.stdout.write(stringifyEvidence({ runId: config.runId, status: 'COMPLETE',
      elapsedMs: summary.elapsedMs, bytes: trace.bytes, traceSha256: trace.sha256 }));
  } catch (error) {
    const status = error instanceof Error && error.message.includes('LIMIT_EXCEEDED') ? 'BUDGET_EXCEEDED' : 'FAIL';
    try {
      sink.write({ kind: 'anomaly', at: performance.now(), status,
        error: error instanceof Error ? error.stack : String(error) });
    } catch { /* the trace may already be over its byte budget */ }
    const trace = sink.close();
    const summary = { runId: config.runId, case: caseName, status,
      elapsedMs: Math.round(performance.now() - started), bytes: trace.bytes, traceSha256: trace.sha256,
      error: error instanceof Error ? error.stack : String(error) };
    writeSummaryFile(join(appDir, 'summary.json'), summary);
    process.stdout.write(stringifyEvidence({ runId: config.runId, status, elapsedMs: summary.elapsedMs,
      bytes: trace.bytes, traceSha256: trace.sha256 }));
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
