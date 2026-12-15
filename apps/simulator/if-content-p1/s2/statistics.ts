import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import type { AttemptSettlement, CatchArchive, GoldEntry } from '@idle-fishing/contracts';
import type { assets } from './observation.ts';
import { selectionKey } from './strategy.ts';
import type { Performance } from './strategy.ts';

export const quantiles = [0.10, 0.25, 0.50, 0.75, 0.90] as const;

export function nearestRank(values: readonly number[], probability: number) {
  assert(probability > 0 && probability <= 1);
  assert(values.every(Number.isFinite));
  return values.length ? [...values].sort((a, b) => a - b)[Math.ceil(probability * values.length) - 1] : null;
}

export function survivalQuantile(samples: readonly { at: number; event: boolean }[], probability: number) {
  assert(probability > 0 && probability <= 1);
  const times = new Map<number, { observed: number; censored: number }>();
  for (const item of samples) {
    assert(Number.isFinite(item.at) && item.at >= 0);
    const group = times.get(item.at) ?? { observed: 0, censored: 0 };
    if (item.event) group.observed++;
    else group.censored++;
    times.set(item.at, group);
  }
  let survivors = 1;
  let atRisk = samples.length;
  for (const [at, group] of [...times].sort(([a], [b]) => a - b)) {
    survivors *= (atRisk - group.observed) / atRisk;
    if (group.observed && (1 - survivors >= probability || Math.abs(1 - survivors - probability) <= Number.EPSILON)) return at;
    atRisk -= group.observed + group.censored;
  }
  return null;
}

type Assets = ReturnType<typeof assets>;
type Candidate = { kind: 'candidate'; event: number; origin: string; before: Assets; after: Assets;
  entries: GoldEntry[]; settlement?: AttemptSettlement; archive?: CatchArchive };
type Confirmed = { kind: 'confirmed'; afterEvent: number; through: number; revision: string; assets: Assets };
type Rollback = { kind: 'unconfirmed'; afterEvent: number; through: number };
type Row = Candidate | Confirmed | Rollback;

const bigintText = (_key: string, value: unknown) => typeof value === 'bigint' ? value.toString() : value;
export const json = (value: unknown) => JSON.stringify(value, bigintText);

export function aggregate() {
  const pending: Candidate[] = [];
  const byReason = new Map<string, bigint>();
  const pairs = new Map<string, Performance>();
  const outcomes = new Map<string, number>();
  const grades = new Map<string, number>();
  let final: Assets | undefined;
  let starting: Assets | undefined;
  let latestEvent = 0;
  let decidedEvent = 0;
  let confirmedBaitReference = 0n;
  let confirmedCashIn = 0n;
  let confirmedCashOut = 0n;
  let lastLogin = 0;
  let observedFish = 0;
  let firstCapture: number | null = null;
  let firstLevel: number | null = null;
  let firstPurchase: number | null = null;
  let reservoir: number | null = null;

  function account(row: Candidate) {
    const picked = selectionKey(row.archive?.cast.selection ?? row.before.selection);
    const value = pairs.get(picked) ?? { activeMs: 0n, terminals: 0, xp: 0n, cash: 0n, collection: 0n, lastLogin };
    value.activeMs += BigInt(row.after.activeMs) - BigInt(row.before.activeMs);
    value.xp += BigInt(row.after.xp) - BigInt(row.before.xp);
    value.lastLogin = lastLogin;
    for (const entry of row.entries) {
      const amount = BigInt(entry.delta);
      if (amount >= 0n) confirmedCashIn += amount;
      else confirmedCashOut -= amount;
      byReason.set(entry.reason, (byReason.get(entry.reason) ?? 0n) + amount);
      if (entry.reason !== 'ACHIEVEMENT' && entry.reason !== 'EVENT') value.cash += amount;
      if (entry.reason === 'EQUIPMENT_BUY') firstPurchase ??= entry.at;
      if (entry.reason === 'REGION_UNLOCK') reservoir ??= entry.at;
    }
    if (row.settlement) {
      const event = row.settlement;
      const key = event.failure ?? event.outcome;
      outcomes.set(key, (outcomes.get(key) ?? 0) + 1);
      if (event.outcome === 'SUCCESS' || event.outcome === 'FAILURE') value.terminals++;
      confirmedBaitReference += BigInt(event.referenceBaitGold);
      if (event.outcome === 'SUCCESS') { firstCapture ??= event.at; observedFish++; }
      if (row.archive) {
        const { flags, fish } = row.archive;
        value.collection += BigInt(Number(flags.firstSpecies) + Number(flags.firstColor) + Number(flags.newRecord));
        const id = [fish.speciesId, fish.grade, fish.colorId].join('|');
        grades.set(id, (grades.get(id) ?? 0) + 1);
      }
    }
    if (row.after.level !== row.before.level) firstLevel ??= row.settlement?.at ?? row.after.at;
    pairs.set(picked, value);
  }

  return {
    history: pairs,
    login(index: number) { lastLogin = index; },
    accept(event: object) {
      const row = event as Row;
      if (row.kind === 'candidate') {
        assert.equal(row.event, ++latestEvent);
        assert(pending.length < 50_000, 'too many unconfirmed observations');
        pending.push(row);
      } else if (row.kind === 'confirmed' || row.kind === 'unconfirmed') {
        assert.equal(row.afterEvent, decidedEvent);
        assert.equal(row.through, latestEvent);
        if (row.kind === 'confirmed') {
          if (!starting) starting = row.assets;
          for (const candidate of pending) account(candidate);
          final = row.assets;
          assert.equal(BigInt(starting.gold) + confirmedCashIn - confirmedCashOut, BigInt(final.gold));
        }
        pending.length = 0;
        decidedEvent = row.through;
      }
    },
    summary() {
      return { starting, final, unconfirmedCandidates: pending.length, latestEvent, decidedEvent, observedFish,
        confirmedBaitReference, confirmedCashIn, confirmedCashOut, byReason: Object.fromEntries(byReason),
        outcomes: Object.fromEntries(outcomes), grades: Object.fromEntries(grades),
        milestones: { firstCapture, firstLevel, firstPurchase, reservoir } };
    },
  };
}

export async function summarize(directory: string) {
  const trace = join(directory, 'trace.jsonl');
  const hash = createHash('sha256');
  const stream = createReadStream(trace);
  stream.on('data', row => hash.update(row));
  const lines = createInterface({ input: stream, crlfDelay: Infinity });
  const accumulator = aggregate();
  for await (const line of lines) accumulator.accept(JSON.parse(line));
  const actual = hash.digest('hex');
  const expected = JSON.parse(readFileSync(join(directory, 'summary.json'), 'utf8')).traceSha256;
  assert.equal(actual, expected, 'trace digest');
  return { sha256: actual, ...accumulator.summary() };
}
