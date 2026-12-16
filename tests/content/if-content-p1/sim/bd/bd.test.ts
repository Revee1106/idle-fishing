import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { PublicFish, ReadApi } from '@idle-fishing/contracts';
import {
  allocation, bigintText, checkTimeConservation, claimRunDirectory, deltaNat, parseBdArguments, protectedTargets,
  purchaseDecision, reconcileCash, saleBatches, validateManifest, warehousePages,
} from '../../../../../apps/simulator/if-content-p1/bd/run.ts';

const fixedManifest = () => ({
  task: 'IF-CONTENT-P1-SIM',
  subtask: 'BD',
  version: 'bd.1',
  authorizationEvent: 'IF-CONTENT-P1-SIM-OWNER-BD-EXEC-AUTH-01',
  contentHash: 'c0c27879ecc365633dbc1fe62927a82f2a9f74cf9d518b39114e5bf9d793b6ab',
  fixedCandidate: '699846174aff8d575a96938cb094cefbbf226137',
  taskBook: 'reports/content/IF-CONTENT-P1-SIM/TASK-BD.md',
  evidenceRoot: 'reports/content/IF-CONTENT-P1-SIM/evidence/bd',
  limits: { wallMsPerRun: 300_000, bytesPerRun: 25_165_824 },
  cases: {
    B: {
      runId: 'bd-b-01', seed32: 1, durationMs: 86_400_000,
      logins: [{ at: 0, foregroundMs: 360_000 }, { at: 43_200_000, foregroundMs: 360_000 }],
      policyMode: 'DEFAULT', warehouse: 'W30', allocation: 'BALANCED', bd05: 'REPEAT_SHOW_AND_REOPEN',
    },
    D: {
      runId: 'bd-d-01', seed32: 1, durationMs: 86_400_000,
      logins: [{ at: 0, foregroundMs: 360_000 }, { at: 43_200_000, foregroundMs: 360_000 }],
      policyMode: 'SELL_NEW_FIRST_COLOR',
      retain: [{ id: 'bd.first-color', enabled: true, predicate: { type: 'FIRST_COLOR' } }],
      warehouse: 'W30', allocation: 'BALANCED', bd05: 'READBACK_ONLY',
    },
  },
});

const events = '\n## IF-CONTENT-P1-SIM-OWNER-BD-EXEC-AUTH-01 · 2026-12-16 Asia/Taipei\n\nrecorded\n';

function fish(id: string, overrides: Partial<PublicFish> = {}): PublicFish {
  return {
    id, speciesId: 'species.fish', nameKey: 'name.fish', weightG: 100, grade: 'NORMAL', colorId: 'color.normal',
    catchAt: Number(id.slice(1)) * 1000, owner: { kind: 'WAREHOUSE' }, manualLocked: false, protected: false,
    saleGold: '5', ...overrides,
  };
}

test('CLI accepts only the two manifest cases and rejects unknown or repeated input', () => {
  assert.deepEqual(parseBdArguments(['--case', 'B']), { caseName: 'B' });
  assert.deepEqual(parseBdArguments(['--case', 'D']), { caseName: 'D' });
  assert.throws(() => parseBdArguments(['--case', 'A']), /case must be B or D/);
  assert.throws(() => parseBdArguments(['--case', 'B', '--case', 'D']), /usage/);
  assert.throws(() => parseBdArguments(['--case']), /usage/);
  assert.throws(() => parseBdArguments(['--seed', '1', '--case', 'B']), /usage/);
});

test('manifest is fixed: legal input passes, changed input and missing authorization are rejected', () => {
  const manifest = validateManifest(fixedManifest(), events);
  assert.equal(manifest.cases.B.runId, 'bd-b-01');
  const changedRun = fixedManifest();
  changedRun.cases.B.runId = 'bd-b-02';
  assert.throws(() => validateManifest(changedRun, events), /bd-b-01/);
  const changedCalendar = fixedManifest();
  changedCalendar.cases.D.logins[1] = { at: 43_200_000, foregroundMs: 600_000 };
  assert.throws(() => validateManifest(changedCalendar, events), /login calendar/);
  const changedDuration = fixedManifest();
  changedDuration.cases.B.durationMs = 43_200_000;
  assert.throws(() => validateManifest(changedDuration, events), /86400000/);
  const extraField = fixedManifest() as Record<string, unknown>;
  extraField.extra = true;
  assert.throws(() => validateManifest(extraField, events), /undefined or missing fields/);
  const bWithRetain = fixedManifest();
  (bWithRetain.cases.B as Record<string, unknown>).retain = [];
  assert.throws(() => validateManifest(bWithRetain, events), /undefined or missing fields/);
  const dWithoutRetain = fixedManifest();
  delete (dWithoutRetain.cases.D as Record<string, unknown>).retain;
  assert.throws(() => validateManifest(dWithoutRetain, events), /undefined or missing fields/);
  assert.throws(() => validateManifest(fixedManifest(), 'no events here'), /authorization event missing/);
  assert.throws(() => validateManifest(fixedManifest(), '\n## IF-OTHER-EVENT x\n'), /authorization event missing/);
});

test('an existing output directory refuses the run before any save is created', () => {
  const base = mkdtempSync(join(tmpdir(), 'bd-test-'));
  try {
    const path = join(base, 'bd-b-01');
    claimRunDirectory(path);
    assert.throws(() => claimRunDirectory(path), /EEXIST/);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('balanced allocation continues the granted point total across attributes', () => {
  const zero = { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' };
  const first = allocation('5', zero);
  assert.deepEqual(first, { strength: '1', skill: '1', agility: '1', perception: '1', luck: '1' });
  const current = { strength: '1', skill: '1', agility: '1', perception: '1', luck: '1' };
  const second = allocation('2', current);
  assert.deepEqual(second, { strength: '1', skill: '1', agility: '0', perception: '0', luck: '0' });
  const third = allocation('3', { strength: '2', skill: '2', agility: '1', perception: '1', luck: '1' });
  assert.deepEqual(third, { strength: '0', skill: '0', agility: '1', perception: '1', luck: '1' });
  const total = Object.values({ strength: '2', skill: '2', agility: '2', perception: '2', luck: '2' })
    .reduce((sum, value) => sum + BigInt(value), 0n);
  assert.equal(total, 10n);
});

test('sale batches never include manual-locked, protected or zero-price fish and split at 20', () => {
  const all = Array.from({ length: 30 }, (_, index) => fish('f' + String(index + 1).padStart(2, '0')));
  all[3] = fish('f04', { manualLocked: true });
  all[7] = fish('f08', { protected: true });
  all[11] = fish('f12', { saleGold: '0' });
  const batches = saleBatches(all);
  assert.deepEqual(batches.map(batch => batch.length), [20, 7]);
  const sold = batches.flat().map(item => item.id);
  assert(!sold.includes('f04'), 'manual-locked fish must never be sold');
  assert(!sold.includes('f08'), 'protected fish must never enter an ordinary batch');
  assert(!sold.includes('f12'), 'zero-price fish must never enter a batch');
  assert.equal(sold.length, 27);
  for (let index = 0; index < sold.length - 1; index += 1) {
    const left = batches.flat()[index];
    const right = batches.flat()[index + 1];
    assert(left.catchAt <= right.catchAt, 'batches keep catch order');
  }
});

test('protected targets skip manual locks and include the unprotected pending fish', () => {
  const warehouse = [fish('f01', { protected: true }), fish('f02'), fish('f03', { protected: true, manualLocked: true })];
  const pending = fish('f09', { owner: { kind: 'PENDING' } });
  const targets = protectedTargets(warehouse, pending);
  assert.deepEqual(targets.map(item => item.id), ['f01', 'f09']);
  assert.deepEqual(protectedTargets([], undefined), []);
});

test('purchase decisions require a legal, affordable, not-yet-owned offer', () => {
  const offer = { id: 'offer.rod.stream', item: { id: 'rod.stream' }, owned: false, eligible: true, canAfford: true };
  assert.deepEqual(purchaseDecision([offer], 'rod.stream'), { buy: true, offerId: 'offer.rod.stream' });
  assert.deepEqual(purchaseDecision([{ ...offer, owned: true }], 'rod.stream'), { buy: false, reason: 'OWNED' });
  assert.deepEqual(purchaseDecision([{ ...offer, eligible: false }], 'rod.stream'), { buy: false, reason: 'INELIGIBLE' });
  assert.deepEqual(purchaseDecision([{ ...offer, canAfford: false }], 'rod.stream'), { buy: false, reason: 'UNAFFORDABLE' });
  assert.deepEqual(purchaseDecision([], 'rod.stream'), { buy: false, reason: 'NOT_FOUND' });
});

test('time conservation detects a missing or duplicated offline segment and any lost millisecond', () => {
  const gap = 42_840_000;
  const good = [
    { expected: gap, fishingMs: 1_000_000, pausedMs: 20_000_000, lostMs: gap - 21_000_000 },
    { expected: gap, fishingMs: 2_000_000, pausedMs: 10_000_000, lostMs: gap - 12_000_000 },
  ];
  checkTimeConservation(good, [gap, gap], 86_400_000, 720_000);
  assert.throws(() => checkTimeConservation(good.slice(0, 1), [gap, gap], 86_400_000, 720_000), /missing or duplicate/);
  assert.throws(() => checkTimeConservation([...good, good[0]], [gap, gap], 86_400_000, 720_000), /missing or duplicate/);
  const short = [{ ...good[0], lostMs: good[0].lostMs - 1 }, good[1]];
  assert.throws(() => checkTimeConservation(short, [gap, gap], 86_400_000, 720_000), /conserve/);
  const overlapping = [{ ...good[0], expected: gap - 1 }, good[1]];
  assert.throws(() => checkTimeConservation(overlapping, [gap, gap], 86_400_000, 720_000), /boundaries/);
});

test('cash reconciliation detects a one-gold difference in either direction', () => {
  reconcileCash(0n, 100n, 40n, 60n, 'ok');
  assert.throws(() => reconcileCash(0n, 100n, 40n, 61n, 'off'), /does not close/);
  assert.throws(() => reconcileCash(0n, 100n, 40n, 59n, 'off'), /does not close/);
  assert.throws(() => reconcileCash(5n, 100n, 40n, 60n, 'off'), /does not close/);
});

test('evidence rows never fail serialization on Nat deltas or stray BigInt values', () => {
  assert.equal(deltaNat('120', '35'), '85');
  assert.equal(deltaNat('35', '120'), '-85');
  assert.equal(typeof deltaNat('0', '0'), 'string');
  const row = { cross: { delta: deltaNat('86', '1'), raw: 7n } };
  assert.doesNotThrow(() => JSON.stringify(row, bigintText));
  assert.equal(JSON.parse(JSON.stringify(row, bigintText)).cross.raw, '7');
});

test('warehouse paging folds 30 fish across ten-item pages and rejects duplicates', async () => {
  const all = Array.from({ length: 30 }, (_, index) => fish('f' + String(index + 1).padStart(2, '0')));
  const makeRead = (items: PublicFish[], pageSize: number) => ({
    fish(request: { cursor?: string }) {
      const start = request.cursor === undefined ? 0 : Number(request.cursor);
      const slice = items.slice(start, start + pageSize);
      const next = start + pageSize < items.length ? String(start + pageSize) : undefined;
      return { ok: true as const, data: { items: slice, nextCursor: next, revision: '1', total: items.length } };
    },
    inventory() { return { rods: [], lines: [], reusableBaits: [], baitStock: {}, warehouseTierId: 'wh.30',
      capacity: 30, count: items.length }; },
  }) as unknown as ReadApi;
  const pages = await warehousePages(makeRead(all, 10));
  assert.equal(pages.pages, 3);
  assert.equal(pages.items.length, 30);
  assert.deepEqual(pages.items.map(item => item.id), all.map(item => item.id).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))));
  const duplicated = [...all, all[0]];
  await assert.rejects(() => warehousePages(makeRead(duplicated, 10)), /duplicate fish ids/);
  const missing = all.slice(0, 25);
  const stub = makeRead(missing, 10) as unknown as { inventory(): { count: number } };
  stub.inventory = () => ({ rods: [], lines: [], reusableBaits: [], baitStock: {}, warehouseTierId: 'wh.30',
    capacity: 30, count: 30 });
  await assert.rejects(() => warehousePages(stub as unknown as ReadApi), /do not cover the warehouse count/);
});
