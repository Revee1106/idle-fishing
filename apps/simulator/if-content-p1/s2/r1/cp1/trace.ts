import assert from 'node:assert/strict';
import { closeSync, openSync, writeSync } from 'node:fs';
import { createHash } from 'node:crypto';

export interface CandidateRow {
  kind: 'candidate';
  domainId: string;
  event: number;
  origin: string;
  before: AssetsLike;
  after: AssetsLike;
  entries: GoldEntryLike[];
  settlement?: SettlementLike;
  settleInput?: unknown;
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
  domainId: string;
  afterEvent: number;
  through: number;
  revision?: string;
  expected?: string | null;
  assets?: AssetsLike;
  [key: string]: unknown;
}

const nat = (value: string) => BigInt(value);

/** Streaming JSONL evidence writer with a single-file byte ceiling. */
export class EvidenceWriter {
  readonly bytesLimit: number;
  #fd: number;
  #hash = createHash('sha256');
  #closed = false;
  bytes = 0;
  rows = 0;
  records: Record<string, unknown>[] = [];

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
    this.records.push(event as Record<string, unknown>);
  }

  close(): { sha256: string; bytes: number; rows: number } {
    assert(!this.#closed, 'evidence writer closed twice');
    this.#closed = true;
    closeSync(this.#fd);
    return { sha256: this.#hash.digest('hex'), bytes: this.bytes, rows: this.rows };
  }
}

export interface AuditSummary {
  domainId: string;
  confirmedIntervals: number;
  rejectedIntervals: number;
  confirmedTerminals: number;
  cashEntries: number;
  goldIn: string;
  goldOut: string;
  finalAssets?: AssetsLike;
}

/**
 * Independent read-only audit of one domain trace: rebuilds the candidate/decision
 * intervals from the monitor rows and re-proves cash closure, uniqueness and the
 * confirmation watermark without trusting the writer's own bookkeeping.
 */
export function auditDomain(domainId: string, rows: readonly (CandidateRow | DecisionRow | { kind: string })[]): AuditSummary {
  const domainRows = rows.filter(row => (row as { domainId?: string }).domainId === domainId);
  let pending: CandidateRow[] = [];
  let latestEvent = 0;
  let decidedEvent = 0;
  let intervals = 0;
  let rejected = 0;
  let terminals = 0;
  let goldIn = 0n;
  let goldOut = 0n;
  let finalAssets: AssetsLike | undefined;
  const cashIds = new Set<string>();
  const attemptIds = new Set<string>();
  const settlementSeq = new Map<number, number>();

  for (const row of domainRows) {
    const kind = (row as { kind: string }).kind;
    if (kind === 'candidate') {
      const candidate = row as CandidateRow;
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
        const seq = Number(candidate.settlement.at);
        assert(Number.isFinite(seq), 'settlement time');
        pending.push(candidate);
      } else {
        assert(delta === 0n || delta === 1n, 'non-settlement terminal drift');
        if (candidate.entries.length || candidate.settlement === undefined) pending.push(candidate);
      }
      continue;
    }
    if (kind === 'unconfirmed') {
      const decision = row as DecisionRow;
      assert.equal(decision.afterEvent, decidedEvent, 'unconfirmed decision chain');
      assert.equal(decision.through, latestEvent, 'unconfirmed coverage gap');
      rejected++;
      pending = [];
      decidedEvent = decision.through;
      continue;
    }
    if (kind === 'confirmed') {
      const decision = row as DecisionRow;
      assert.equal(decision.afterEvent, decidedEvent, 'confirmed decision chain');
      assert.equal(decision.through, latestEvent, 'confirmed coverage gap');
      const assets = decision.assets;
      assert(assets, 'confirmed row has no assets');
      if (finalAssets) {
        assert(nat(assets!.terminal) >= nat(finalAssets.terminal), 'confirmed terminal regression');
        assert(nat(assets!.xp) >= nat(finalAssets.xp), 'confirmed XP regression');
        assert(nat(assets!.points) >= nat(finalAssets.points), 'confirmed points regression');
        assert.equal(
          nat(finalAssets.gold) + (nat(assets!.goldIn) - nat(finalAssets.goldIn)) - (nat(assets!.goldOut) - nat(finalAssets.goldOut)),
          nat(assets!.gold), 'confirmed cash continuity');
      }
      for (const candidate of pending) {
        for (const entry of candidate.entries) {
          const key = domainId + '\u0000' + entry.id;
          assert(!cashIds.has(key), 'duplicate cash entry across the domain');
          cashIds.add(key);
        }
        goldIn += candidate.entries.filter(entry => nat(entry.delta) >= 0n)
          .reduce((sum, entry) => sum + nat(entry.delta), 0n);
        goldOut -= candidate.entries.filter(entry => nat(entry.delta) < 0n)
          .reduce((sum, entry) => sum + nat(entry.delta), 0n);
        terminals += candidate.settlement ? 1 : 0;
        if (candidate.settlement?.attemptId) {
          assert(!attemptIds.has(candidate.settlement.attemptId), 'duplicate settlement attempt id');
          attemptIds.add(candidate.settlement.attemptId);
          assert(!settlementSeq.has(candidate.settlement.at), 'duplicate settlement time in domain');
          settlementSeq.set(candidate.settlement.at, 1);
        }
      }
      intervals++;
      pending = [];
      decidedEvent = decision.through;
      finalAssets = assets;
      continue;
    }
  }
  assert.equal(pending.length === 0 || pending.every(row => row.kind === 'candidate'), true,
    'audit ended with undecided candidate rows');
  return {
    domainId, confirmedIntervals: intervals, rejectedIntervals: rejected, confirmedTerminals: terminals,
    cashEntries: cashIds.size, goldIn: goldIn.toString(), goldOut: goldOut.toString(),
    ...(finalAssets === undefined ? {} : { finalAssets }),
  };
}

/** Settlement sequence of one domain in event order (used for replay comparison). */
export function settleLog(rows: readonly (CandidateRow | { kind: string })[]): SettlementLike[] {
  return rows.flatMap(row => row.kind === 'candidate' && (row as CandidateRow).settlement
    ? [(row as CandidateRow).settlement!] : []);
}

/** Cash entry sequence of one domain in event order (used for shadow comparison). */
export function cashLog(rows: readonly (CandidateRow | { kind: string })[]): GoldEntryLike[] {
  return rows.flatMap(row => row.kind === 'candidate' ? (row as CandidateRow).entries : []);
}
