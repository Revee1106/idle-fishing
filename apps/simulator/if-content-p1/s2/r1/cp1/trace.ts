import assert from 'node:assert/strict';
import { closeSync, openSync, readFileSync, writeSync } from 'node:fs';
import { createHash } from 'node:crypto';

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
  settleInput?: unknown;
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
  afterEvent: number;
  through: number;
  revision?: string;
  expected?: string | null;
  commitId?: string;
  assets?: AssetsLike;
  result?: { kind?: string; detail?: string };
  [key: string]: unknown;
}

const nat = (value: string) => BigInt(value);

/** Streaming JSONL evidence writer with a single-file byte ceiling. Rows are never retained in memory. */
export class EvidenceWriter {
  readonly bytesLimit: number;
  #fd: number;
  #hash = createHash('sha256');
  #closed = false;
  bytes = 0;
  rows = 0;

  constructor(path: string, bytesLimit = 1_073_741_824) {
    this.bytesLimit = bytesLimit;
    this.#fd = openSync(path, 'wx');
  }

  write(event: object): void {
    assert(!this.#closed, 'evidence writer is closed');
    const line = Buffer.from(JSON.stringify(event) + '\n');
    assert(this.bytes + line.length <= this.bytesLimit, 'evidence byte ceiling exceeded');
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

/** Reads a finished JSONL evidence file from disk (the only audit input; writer memory is not trusted). */
export function readJsonl(path: string): Record<string, unknown>[] {
  const text = readFileSync(path, 'utf8');
  const rows: Record<string, unknown>[] = [];
  for (const line of text.split('\n')) {
    if (line.length === 0) continue;
    rows.push(JSON.parse(line) as Record<string, unknown>);
  }
  return rows;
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
  cashEntries: number;
  goldIn: string;
  goldOut: string;
  initialAssets?: AssetsLike;
  finalAssets?: AssetsLike;
}

function rowIdentityMatches(row: Record<string, unknown>, identity: AuditIdentity): boolean {
  const runId = row.runId as string | undefined;
  const side = row.side as string | undefined;
  const domainKey = (row.domainKey as string | undefined) ?? (row as { domainId?: string }).domainId;
  if (runId !== identity.runId || side !== identity.side || domainKey !== identity.domainKey) return false;
  const kind = row.kind as string;
  return kind === 'candidate' || kind === 'confirmed' || kind === 'unconfirmed';
}

/**
 * Independent read-only audit of one domain trace read from disk.
 * Identity is (runId, side, domainKey): the same raw business id in another run or
 * domain is a different stream and can never be deduplicated across that boundary.
 */
export function auditDomain(identity: AuditIdentity, rows: readonly Record<string, unknown>[]): AuditSummary {
  const domainRows = rows.filter(row => rowIdentityMatches(row, identity));
  let pending: CandidateRow[] = [];
  let latestEvent = 0;
  let decidedEvent = 0;
  let intervals = 0;
  let rejected = 0;
  let terminals = 0;
  let goldIn = 0n;
  let goldOut = 0n;
  let epoch: string | undefined;
  let frozen = false;
  let previous: AssetsLike | undefined;
  let initialAssets: AssetsLike | undefined;
  let previousRevision: string | null | undefined;
  const cashIds = new Set<string>();
  const attemptIds = new Set<string>();

  const recordEpoch = (value: unknown) => {
    if (typeof value !== 'string' || value.length === 0) return;
    if (epoch === undefined) epoch = value;
    else assert.equal(value, epoch, 'rows mix save epochs inside one domain audit');
  };

  for (const raw of domainRows) {
    const kind = raw.kind as string;
    if (kind === 'candidate') {
      const candidate = raw as unknown as CandidateRow;
      assert(!frozen, 'candidate after an UNCERTAIN decision in a frozen domain');
      recordEpoch(candidate.epoch);
      assert.equal(candidate.event, latestEvent + 1, 'candidate event sequence gap');
      latestEvent++;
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
      if (candidate.settlement) {
        assert.equal(delta, 1n, 'settlement must advance the terminal watermark by one');
        assert.equal(nat(candidate.settlement.xp), nat(candidate.after.xp) - nat(before.xp), 'settlement XP');
        assert(!attemptIds.has(candidate.settlement.attemptId), 'duplicate settlement attempt id inside the domain');
        attemptIds.add(candidate.settlement.attemptId);
      } else {
        assert(delta === 0n || delta === 1n, 'non-settlement terminal drift');
      }
      pending.push(candidate);
      continue;
    }
    if (kind === 'unconfirmed') {
      const decision = raw as unknown as DecisionRow;
      recordEpoch(decision.epoch);
      assert(!frozen, 'decision after an UNCERTAIN decision in a frozen domain');
      assert.equal(decision.afterEvent, decidedEvent, 'unconfirmed decision chain');
      assert.equal(decision.through, latestEvent, 'unconfirmed coverage gap');
      rejected++;
      pending = [];
      decidedEvent = decision.through;
      if (decision.result?.kind === 'UNCERTAIN') frozen = true;
      continue;
    }
    if (kind === 'confirmed') {
      const decision = raw as unknown as DecisionRow;
      assert(!frozen, 'confirmation after an UNCERTAIN decision in a frozen domain');
      recordEpoch(decision.epoch);
      assert.equal(decision.afterEvent, decidedEvent, 'confirmed decision chain');
      assert.equal(decision.through, latestEvent, 'confirmed coverage gap');
      const assets = decision.assets;
      assert(assets, 'confirmed row has no assets');
      if (previousRevision !== undefined) {
        assert.equal(nat(decision.expected ?? '-1').toString(), previousRevision, 'physical commit chain');
      }
      if (decision.revision !== undefined) {
        assert.equal(BigInt(decision.revision), nat(decision.expected ?? '0') + 1n, 'physical revision increment');
      }
      // Interval closure: the pending candidates since the previous decision must exactly
      // explain the confirmed asset movement; a missing entry or a netting pair fails here.
      let pendingIn = 0n;
      let pendingOut = 0n;
      let pendingXp = 0n;
      let pendingTerminals = 0;
      for (const candidate of pending) {
        for (const entry of candidate.entries) {
          if (nat(entry.delta) >= 0n) pendingIn += nat(entry.delta);
          else pendingOut -= nat(entry.delta);
          assert(!cashIds.has(entry.id), 'duplicate cash entry across the domain');
          cashIds.add(entry.id);
        }
        if (candidate.settlement) {
          pendingTerminals++;
          pendingXp += nat(candidate.settlement.xp);
        }
      }
      if (previous === undefined) {
        initialAssets = assets;
        goldIn += pendingIn;
        goldOut += pendingOut;
        terminals += pendingTerminals;
      } else {
        assert.equal(nat(assets.goldIn) - nat(previous.goldIn), pendingIn, 'confirmed interval incoming gold');
        assert.equal(nat(assets.goldOut) - nat(previous.goldOut), pendingOut, 'confirmed interval outgoing gold');
        assert.equal(nat(assets.gold) - nat(previous.gold), pendingIn - pendingOut, 'confirmed interval net gold');
        assert.equal(nat(assets.terminal) - nat(previous.terminal), BigInt(pendingTerminals), 'confirmed interval terminals');
        assert.equal(nat(assets.xp) - nat(previous.xp), pendingXp, 'confirmed interval XP');
        assert(nat(assets.terminal) >= nat(previous.terminal), 'confirmed terminal regression');
        assert(nat(assets.xp) >= nat(previous.xp), 'confirmed XP regression');
        assert(nat(assets.points) >= nat(previous.points), 'confirmed points regression');
        assert(nat(assets.gold) >= 0n, 'confirmed negative gold');
        goldIn += pendingIn;
        goldOut += pendingOut;
        terminals += pendingTerminals;
      }
      intervals++;
      pending = [];
      decidedEvent = decision.through;
      previous = assets;
      if (decision.revision !== undefined) previousRevision = decision.revision;
      continue;
    }
  }
  return {
    domainKey: identity.domainKey,
    ...(epoch === undefined ? {} : { epoch }),
    complete: pending.length === 0,
    frozen,
    confirmedIntervals: intervals,
    rejectedIntervals: rejected,
    confirmedTerminals: terminals,
    cashEntries: cashIds.size,
    goldIn: goldIn.toString(),
    goldOut: goldOut.toString(),
    ...(initialAssets === undefined ? {} : { initialAssets }),
    ...(previous === undefined ? {} : { finalAssets: previous }),
  };
}

/** Settlement sequence of one domain in event order (used for replay comparison). */
export function settleLog(identity: AuditIdentity, rows: readonly Record<string, unknown>[]): SettlementLike[] {
  return rows.filter(row => rowIdentityMatches(row, identity) && row.kind === 'candidate' && (row as CandidateRow).settlement)
    .map(row => (row as CandidateRow).settlement!);
}

/** Cash entry sequence of one domain in event order (used for shadow comparison). */
export function cashLog(identity: AuditIdentity, rows: readonly Record<string, unknown>[]): GoldEntryLike[] {
  return rows.filter(row => rowIdentityMatches(row, identity) && row.kind === 'candidate')
    .flatMap(row => (row as CandidateRow).entries);
}
