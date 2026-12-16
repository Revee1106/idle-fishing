import assert from 'node:assert/strict';
import { closeSync, openSync, writeSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

export interface CandidateRow {
  kind: 'candidate';
  runId?: string;
  side?: string;
  domainKey?: string;
  domainId?: string;
  epoch?: string;
  engineCallId?: number;
  event: number;
  origin: string;
  before: AssetsLike;
  after: AssetsLike;
  entries: GoldEntryLike[];
  settlement?: SettlementLike;
  settleInput?: { attemptId?: string; snapshotJson?: string; [key: string]: unknown };
  mustCommit?: boolean;
  baitOverflow?: unknown;
  [key: string]: unknown;
}

export interface AssetsLike {
  gold: string;
  goldIn: string;
  goldOut: string;
  xp: string;
  terminal: string;
  points: string;
  unspent: string;
  claims: number;
  [key: string]: unknown;
}

export interface GoldEntryLike {
  id: string;
  at: number;
  delta: string;
  balanceAfter: string;
  reason: string;
  autoSale?: { origin: string; fishId: string };
  [key: string]: unknown;
}

export interface SettlementLike {
  attemptId: string;
  at: number;
  outcome: string;
  failure?: string;
  fishId?: string;
  xp: string;
  goldDelta: string;
  referenceBaitGold: string;
  [key: string]: unknown;
}

interface DecisionRow {
  kind: 'confirmed' | 'unconfirmed';
  runId?: string;
  side?: string;
  domainKey?: string;
  domainId?: string;
  epoch?: string;
  commitId?: string;
  afterEvent: number;
  through: number;
  revision?: string;
  expected?: string | null;
  assets?: AssetsLike;
  result?: { kind?: string; detail?: string };
  [key: string]: unknown;
}

const nat = (value: string) => BigInt(value);

/** R2: shared byte budget; every writer decrements the same remaining pool before writing. */
export interface SharedByteBudget {
  remaining: number;
}

/** Streaming JSONL evidence writer with a shared byte pool and a per-file ceiling. Rows never stay in memory. */
export class EvidenceWriter {
  readonly bytesLimit: number;
  readonly shared?: SharedByteBudget;
  #fd: number;
  #hash = createHash('sha256');
  #closed = false;
  bytes = 0;
  rows = 0;

  constructor(path: string, options: { bytesLimit?: number; shared?: SharedByteBudget } = {}) {
    this.bytesLimit = options.bytesLimit ?? 1_073_741_824;
    this.shared = options.shared;
    this.#fd = openSync(path, 'wx');
  }

  write(event: object): void {
    assert(!this.#closed, 'evidence writer is closed');
    const line = Buffer.from(JSON.stringify(event) + '\n');
    assert(this.bytes + line.length <= this.bytesLimit, 'evidence byte ceiling exceeded');
    if (this.shared) {
      assert(line.length <= this.shared.remaining, 'BUDGET_EXCEEDED: shared evidence budget exceeded before write');
      this.shared.remaining -= line.length;
    }
    assert.equal(writeSync(this.#fd, line), line.length, 'evidence short write');
    this.#hash.update(line);
    this.bytes += line.length;
    this.rows++;
  }

  close(): { sha256: string; bytes: number; rows: number } {
    assert(!this.#closed, 'evidence writer closed twice');
    this.#closed = true;
    closeSync(this.#fd);
    return { sha256: this.#hash.digest('hex'), bytes: this.bytes, rows: this.rows };
  }
}

/** Bounded streaming JSONL reader: rows are yielded one at a time, never accumulated. */
export async function forEachJsonlRow(path: string, visit: (row: Record<string, unknown>, line: number) => void): Promise<number> {
  const stream = createReadStream(path, { encoding: 'utf8' });
  const lines = createInterface({ input: stream, crlfDelay: Infinity });
  let count = 0;
  for await (const line of lines) {
    if (line.length === 0) continue;
    count++;
    visit(JSON.parse(line) as Record<string, unknown>, count);
  }
  return count;
}

export interface AuditIdentity {
  runId: string;
  side: string;
  domainKey: string;
}

export interface AuditSummary {
  domainKey: string;
  epoch?: string;
  complete: boolean;
  frozen: boolean;
  confirmedIntervals: number;
  rejectedIntervals: number;
  confirmedTerminals: number;
  settlementRows: number;
  cancellations: number;
  cashEntries: number;
  goldIn: string;
  goldOut: string;
  initialAssets?: AssetsLike;
  finalAssets?: AssetsLike;
  lastRevision?: string;
}

/**
 * R2: incremental audit accumulator. The same state machine serves the array entry point and the
 * bounded disk-stream reader, so the tested path is the production path.
 */
export class AuditAccumulator {
  readonly identity: AuditIdentity;
  #pending: CandidateRow[] = [];
  #latestEvent = 0;
  #decidedEvent = 0;
  #intervals = 0;
  #rejected = 0;
  #terminals = 0;
  #settlementRows = 0;
  #cancellations = 0;
  #goldIn = 0n;
  #goldOut = 0n;
  #epoch: string | undefined;
  #frozen = false;
  #previous: AssetsLike | undefined;
  #initialAssets: AssetsLike | undefined;
  #previousRevision: string | null | undefined;
  #lastRevision: string | undefined;
  #rowsSeen = 0;
  #cashIds = new Set<string>();
  #attemptIds = new Set<string>();

  constructor(identity: AuditIdentity) {
    this.identity = identity;
  }

  matches(row: Record<string, unknown>): boolean {
    const runId = row.runId as string | undefined;
    const side = row.side as string | undefined;
    const domainKey = (row.domainKey as string | undefined) ?? (row as { domainId?: string }).domainId;
    if (runId !== this.identity.runId || side !== this.identity.side || domainKey !== this.identity.domainKey) return false;
    const kind = row.kind as string;
    return kind === 'candidate' || kind === 'confirmed' || kind === 'unconfirmed';
  }

  feed(raw: Record<string, unknown>): void {
    if (!this.matches(raw)) return;
    this.#rowsSeen++;
    const kind = raw.kind as string;
    if (kind === 'candidate') return this.#feedCandidate(raw as unknown as CandidateRow);
    if (kind === 'unconfirmed') return this.#feedUnconfirmed(raw as unknown as DecisionRow);
    return this.#feedConfirmed(raw as unknown as DecisionRow);
  }

  #recordEpoch(value: unknown): void {
    assert.equal(typeof value, 'string', 'audit rows require an epoch identity');
    assert((value as string).length > 0, 'audit rows require a non-empty epoch');
    if (this.#epoch === undefined) this.#epoch = value as string;
    else assert.equal(value, this.#epoch, 'rows mix save epochs inside one domain audit');
  }

  #feedCandidate(candidate: CandidateRow): void {
    assert(!this.#frozen, 'candidate after an UNCERTAIN decision in a frozen domain');
    this.#recordEpoch(candidate.epoch);
    assert.equal(candidate.event, this.#latestEvent + 1, 'candidate event sequence gap');
    this.#latestEvent++;
    const before = candidate.before;
    let gold = nat(before.gold);
    const seen = new Set<string>();
    for (const entry of candidate.entries) {
      assert(!seen.has(entry.id), 'duplicate cash entry inside interval');
      seen.add(entry.id);
      assert.equal(nat(entry.balanceAfter), gold + nat(entry.delta), 'cash entry balance continuity');
      gold += nat(entry.delta);
      if (entry.reason === 'AUTO_SALE') assert(entry.autoSale, 'automatic sale entry requires its fish origin');
      else assert(entry.autoSale === undefined, 'manual/other sale must not claim a fish origin');
    }
    assert.equal(gold, nat(candidate.after.gold), 'interval cash closure');
    const incoming = candidate.entries.filter(entry => nat(entry.delta) >= 0n)
      .reduce((sum, entry) => sum + nat(entry.delta), 0n);
    const outgoing = candidate.entries.filter(entry => nat(entry.delta) < 0n)
      .reduce((sum, entry) => sum - nat(entry.delta), 0n);
    assert.equal(nat(candidate.after.goldIn) - nat(before.goldIn), incoming, 'interval incoming gold accounting');
    assert.equal(nat(candidate.after.goldOut) - nat(before.goldOut), outgoing, 'interval outgoing gold accounting');
    const delta = nat(candidate.after.terminal) - nat(before.terminal);
    const cancelOrigin = ['STOP_FISHING', 'CHANGE_SELECTION', 'CHANGE_REGION'].includes(candidate.origin);
    if (candidate.settlement) {
      assert.equal(delta, 1n, 'settlement must advance the terminal watermark by one');
      assert.equal(nat(candidate.settlement.xp), nat(candidate.after.xp) - nat(before.xp), 'settlement XP');
      assert(!this.#attemptIds.has(candidate.settlement.attemptId), 'duplicate settlement attempt id inside the domain');
      this.#attemptIds.add(candidate.settlement.attemptId);
      this.#settlementRows++;
    } else {
      assert(delta === 0n || delta === 1n, 'non-settlement terminal drift');
      if (delta === 1n && cancelOrigin) this.#cancellations++;
    }
    this.#pending.push(candidate);
  }

  #feedUnconfirmed(decision: DecisionRow): void {
    this.#recordEpoch(decision.epoch);
    assert(!this.#frozen, 'decision after an UNCERTAIN decision in a frozen domain');
    assert.equal(decision.afterEvent, this.#decidedEvent, 'unconfirmed decision chain');
    assert.equal(decision.through, this.#latestEvent, 'unconfirmed coverage gap');
    this.#rejected++;
    this.#pending = [];
    this.#decidedEvent = decision.through;
    if (decision.result?.kind === 'UNCERTAIN') this.#frozen = true;
  }

  #feedConfirmed(decision: DecisionRow): void {
    assert(!this.#frozen, 'confirmation after an UNCERTAIN decision in a frozen domain');
    this.#recordEpoch(decision.epoch);
    assert.equal(typeof decision.commitId, 'string', 'confirmed rows require a commitId');
    assert.equal(decision.afterEvent, this.#decidedEvent, 'confirmed decision chain');
    assert.equal(decision.through, this.#latestEvent, 'confirmed coverage gap');
    const assets = decision.assets;
    assert(assets, 'confirmed row has no assets');
    if (this.#previousRevision !== undefined) {
      assert.equal(nat(decision.expected ?? '-1').toString(), this.#previousRevision, 'physical commit chain');
    }
    if (decision.revision !== undefined) {
      assert.equal(BigInt(decision.revision), nat(decision.expected ?? '0') + 1n, 'physical revision increment');
    }
    let pendingIn = 0n;
    let pendingOut = 0n;
    let pendingXp = 0n;
    let pendingTerminals = 0;
    let pendingCancellations = 0;
    for (const candidate of this.#pending) {
      for (const entry of candidate.entries) {
        if (nat(entry.delta) >= 0n) pendingIn += nat(entry.delta);
        else pendingOut -= nat(entry.delta);
        assert(!this.#cashIds.has(entry.id), 'duplicate cash entry across the domain');
        this.#cashIds.add(entry.id);
      }
      if (candidate.settlement) {
        pendingTerminals++;
        pendingXp += nat(candidate.settlement.xp);
      } else if (nat(candidate.after.terminal) - nat(candidate.before.terminal) === 1n) {
        pendingCancellations++;
      }
    }
    if (this.#previous === undefined) {
      this.#initialAssets = assets;
    } else {
      assert.equal(nat(assets.goldIn) - nat(this.#previous.goldIn), pendingIn, 'confirmed interval incoming gold');
      assert.equal(nat(assets.goldOut) - nat(this.#previous.goldOut), pendingOut, 'confirmed interval outgoing gold');
      assert.equal(nat(assets.gold) - nat(this.#previous.gold), pendingIn - pendingOut, 'confirmed interval net gold');
      assert.equal(nat(assets.terminal) - nat(this.#previous.terminal),
        BigInt(pendingTerminals + pendingCancellations), 'confirmed interval terminals');
      assert.equal(nat(assets.xp) - nat(this.#previous.xp), pendingXp, 'confirmed interval XP');
      assert(nat(assets.terminal) >= nat(this.#previous.terminal), 'confirmed terminal regression');
      assert(nat(assets.xp) >= nat(this.#previous.xp), 'confirmed XP regression');
      assert(nat(assets.points) >= nat(this.#previous.points), 'confirmed points regression');
      assert(nat(assets.gold) >= 0n, 'confirmed negative gold');
    }
    this.#goldIn += pendingIn;
    this.#goldOut += pendingOut;
    this.#terminals += pendingTerminals;
    this.#intervals++;
    this.#pending = [];
    this.#decidedEvent = decision.through;
    this.#previous = assets;
    if (decision.revision !== undefined) {
      this.#previousRevision = decision.revision;
      this.#lastRevision = decision.revision;
    }
  }

  finish(): AuditSummary {
    assert(this.#rowsSeen > 0, 'no audit rows matched the requested run/side/domain identity');
    assert(this.#intervals > 0, 'audit evidence contains no confirmed physical commit');
    return {
      domainKey: this.identity.domainKey,
      ...(this.#epoch === undefined ? {} : { epoch: this.#epoch }),
      complete: this.#pending.length === 0,
      frozen: this.#frozen,
      confirmedIntervals: this.#intervals,
      rejectedIntervals: this.#rejected,
      confirmedTerminals: this.#terminals,
      settlementRows: this.#settlementRows,
      cancellations: this.#cancellations,
      cashEntries: this.#cashIds.size,
      goldIn: this.#goldIn.toString(),
      goldOut: this.#goldOut.toString(),
      ...(this.#initialAssets === undefined ? {} : { initialAssets: this.#initialAssets }),
      ...(this.#previous === undefined ? {} : { finalAssets: this.#previous }),
      ...(this.#lastRevision === undefined ? {} : { lastRevision: this.#lastRevision }),
    };
  }
}

/** Array entry point used by unit tests; feeds the exact production state machine. */
export function auditDomain(identity: AuditIdentity, rows: readonly Record<string, unknown>[]): AuditSummary {
  const accumulator = new AuditAccumulator(identity);
  for (const row of rows) accumulator.feed(row);
  return accumulator.finish();
}

/** Bounded disk entry point used by the worker: streams the file, never loading it. */
export async function auditDomainFromFile(identity: AuditIdentity, path: string): Promise<AuditSummary> {
  const accumulator = new AuditAccumulator(identity);
  await forEachJsonlRow(path, row => accumulator.feed(row));
  return accumulator.finish();
}

/** Settlement sequence of one domain in event order (used for replay comparison). */
export function settleLog(identity: AuditIdentity, rows: readonly Record<string, unknown>[]): SettlementLike[] {
  return rows.filter(row => row.runId === identity.runId && row.side === identity.side &&
    ((row.domainKey as string | undefined) ?? (row as { domainId?: string }).domainId) === identity.domainKey &&
    row.kind === 'candidate' && (row as unknown as CandidateRow).settlement)
    .map(row => (row as unknown as CandidateRow).settlement!);
}

/** Cash entry sequence of one domain in event order (used for shadow comparison). */
export function cashLog(identity: AuditIdentity, rows: readonly Record<string, unknown>[]): GoldEntryLike[] {
  return rows.filter(row => row.runId === identity.runId && row.side === identity.side &&
    ((row.domainKey as string | undefined) ?? (row as { domainId?: string }).domainId) === identity.domainKey &&
    row.kind === 'candidate')
    .flatMap(row => (row as unknown as CandidateRow).entries);
}
