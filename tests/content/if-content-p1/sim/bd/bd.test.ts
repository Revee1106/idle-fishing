import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { PublicFish, ReadApi } from '@idle-fishing/contracts';
import {
  affordableNow, allFishPages, allocation, assertSameStash, checkDistinctSessions, checkGapConservation,
  claimRunDirectory, deltaNat, openEvidenceSink, parseBdArguments, protectedTargets, purchaseDecision,
  reconcileCash, saleBatches, stashFishFromView, stashSummary, stringifyEvidence, validateManifest,
  writeSummaryFile,
} from '../../../../../apps/simulator/if-content-p1/bd/run.ts';

const fixedManifest = () => ({
  task: 'IF-CONTENT-P1-SIM',
  subtask: 'BD',
  version: 'bd.r1',
  authorizationEvent: 'IF-CONTENT-P1-SIM-OWNER-BD-R1-EXEC-AUTH-01',
  contentHash: 'c0c27879ecc365633dbc1fe62927a82f2a9f74cf9d518b39114e5bf9d793b6ab',
  fixedCandidate: '699846174aff8d575a96938cb094cefbbf226137',
  taskBook: 'reports/content/IF-CONTENT-P1-SIM/TASK-BD-R1.md',
  evidenceRoot: 'reports/content/IF-CONTENT-P1-SIM/evidence/bd-r1',
  limits: { wallMsPerRun: 300_000, bytesPerRun: 25_165_824 },
  cases: {
    B: {
      runId: 'bd-r1-b-01', seed32: 1, durationMs: 86_400_000,
      logins: [{ at: 0, foregroundMs: 360_000 }, { at: 43_200_000, foregroundMs: 360_000 }],
      policyMode: 'DEFAULT', warehouse: 'W30', allocation: 'BALANCED', bd05: 'REPEAT_SHOW_AND_REOPEN',
    },
    D: {
      runId: 'bd-r1-d-01', seed32: 1, durationMs: 86_400_000,
      logins: [{ at: 0, foregroundMs: 360_000 }, { at: 43_200_000, foregroundMs: 360_000 }],
      policyMode: 'SELL_NEW_FIRST_COLOR',
      retain: [{ id: 'bd.first-color', enabled: true, predicate: { type: 'FIRST_COLOR' } }],
      warehouse: 'W30', allocation: 'BALANCED', bd05: 'READBACK_ONLY',
    },
  },
});

const events = '\n## IF-CONTENT-P1-SIM-OWNER-BD-R1-EXEC-AUTH-01 · 2026-12-16 Asia/Taipei\n\nrecorded\n';

function fish(id: string, overrides: Partial<PublicFish> = {}): PublicFish {
  return {
    id, speciesId: 'species.fish', nameKey: 'name.fish', weightG: 100, grade: 'NORMAL', colorId: 'color.normal',
    catchAt: Number(id.slice(1)) * 1000, owner: { kind: 'WAREHOUSE' }, manualLocked: false, protected: false,
    saleGold: '5', ...overrides,
  };
}

function withTempDir(run: (dir: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), 'bd-r1-test-'));
  try { run(dir); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

test('CLI accepts only the two manifest cases and rejects unknown or repeated input', () => {
  assert.deepEqual(parseBdArguments(['--case', 'B']), { caseName: 'B' });
  assert.deepEqual(parseBdArguments(['--case', 'D']), { caseName: 'D' });
  assert.throws(() => parseBdArguments(['--case', 'A']), /case must be B or D/);
  assert.throws(() => parseBdArguments(['--case', 'B', '--case', 'D']), /usage/);
  assert.throws(() => parseBdArguments(['--case']), /usage/);
  assert.throws(() => parseBdArguments(['--seed', '1', '--case', 'B']), /usage/);
});

test('manifest is bound to bd.r1: fresh keys, R1 event and R1 task book are mandatory', () => {
  const manifest = validateManifest(fixedManifest(), events);
  assert.equal(manifest.cases.B.runId, 'bd-r1-b-01');
  assert.equal(manifest.cases.D.runId, 'bd-r1-d-01');
  const oldKeys = fixedManifest();
  oldKeys.cases.B.runId = 'bd-b-01';
  assert.throws(() => validateManifest(oldKeys, events), /fresh R1 key/);
  const oldVersion = fixedManifest() as Record<string, unknown>;
  oldVersion.version = 'bd.1';
  assert.throws(() => validateManifest(oldVersion, events), /bd\.r1/);
  const oldEvent = fixedManifest();
  oldEvent.authorizationEvent = 'IF-CONTENT-P1-SIM-OWNER-BD-EXEC-AUTH-01';
  assert.throws(() => validateManifest(oldEvent, events), /R1 event/);
  const fakeEvent = fixedManifest();
  fakeEvent.authorizationEvent = 'IF-CONTENT-P1-SIM-OWNER-BD-R1-EXEC-AUTH-01-OLD';
  assert.throws(() => validateManifest(fakeEvent, events), /R1 event/);
  const oldBook = fixedManifest();
  oldBook.taskBook = 'reports/content/IF-CONTENT-P1-SIM/TASK-BD.md';
  assert.throws(() => validateManifest(oldBook, events), /TASK-BD-R1/);
  const oldRoot = fixedManifest();
  oldRoot.evidenceRoot = 'reports/content/IF-CONTENT-P1-SIM/evidence/bd';
  assert.throws(() => validateManifest(oldRoot, events), /evidence\/bd-r1/);
  const changedCalendar = fixedManifest();
  changedCalendar.cases.D.logins[1] = { at: 43_200_000, foregroundMs: 600_000 };
  assert.throws(() => validateManifest(changedCalendar, events), /login calendar/);
  const extraField = fixedManifest() as Record<string, unknown>;
  extraField.extra = true;
  assert.throws(() => validateManifest(extraField, events), /undefined or missing fields/);
  assert.throws(() => validateManifest(fixedManifest(), 'no events here'), /exactly once/);
  assert.throws(() => validateManifest(fixedManifest(), events + events), /exactly once/);
  assert.throws(() => validateManifest(fixedManifest(),
    '\n## IF-CONTENT-P1-SIM-OWNER-BD-EXEC-AUTH-01 · x\n'), /exactly once/);
});

test('an existing output directory refuses the run before any save is created', () => {
  withTempDir(dir => {
    const path = join(dir, 'bd-r1-b-01');
    claimRunDirectory(path);
    assert.throws(() => claimRunDirectory(path), /EEXIST/);
  });
});

test('balanced allocation continues the granted point total across attributes', () => {
  const zero = { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' };
  assert.deepEqual(allocation('5', zero),
    { strength: '1', skill: '1', agility: '1', perception: '1', luck: '1' });
  const current = { strength: '1', skill: '1', agility: '1', perception: '1', luck: '1' };
  assert.deepEqual(allocation('2', current),
    { strength: '1', skill: '1', agility: '0', perception: '0', luck: '0' });
  const third = allocation('3', { strength: '2', skill: '2', agility: '1', perception: '1', luck: '1' });
  assert.deepEqual(third, { strength: '0', skill: '0', agility: '1', perception: '1', luck: '1' });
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
});

test('protected targets skip manual locks and include the unprotected pending fish', () => {
  const warehouse = [fish('f01', { protected: true }), fish('f02'), fish('f03', { protected: true, manualLocked: true })];
  const pending = fish('f09', { owner: { kind: 'PENDING' } });
  assert.deepEqual(protectedTargets(warehouse, pending).map(item => item.id), ['f01', 'f09']);
  assert.deepEqual(protectedTargets([], undefined), []);
});

test('purchase decisions and same-tick affordability agree and require a legal offer', () => {
  const offer = { id: 'offer.rod.stream', item: { id: 'rod.stream' }, owned: false, eligible: true, canAfford: true };
  assert.equal(affordableNow([offer], 'rod.stream'), true);
  assert.deepEqual(purchaseDecision([offer], 'rod.stream'), { buy: true, offerId: 'offer.rod.stream' });
  for (const variant of [{ ...offer, owned: true }, { ...offer, eligible: false }, { ...offer, canAfford: false }]) {
    assert.equal(affordableNow([variant], 'rod.stream'), false);
    assert.notDeepEqual(purchaseDecision([variant], 'rod.stream'), { buy: true, offerId: 'offer.rod.stream' });
  }
  assert.deepEqual(purchaseDecision([{ ...offer, canAfford: false }], 'rod.stream'),
    { buy: false, reason: 'UNAFFORDABLE' });
  assert.deepEqual(purchaseDecision([], 'rod.stream'), { buy: false, reason: 'NOT_FOUND' });
});

test('stash summary never double counts locks with protection and lists pending separately', () => {
  const stash = [
    fish('f01'),
    fish('f02', { protected: true }),
    fish('f03', { manualLocked: true }),
    fish('f04', { manualLocked: true, protected: true, saleGold: '9' }),
    fish('f05', { saleGold: '0' }),
    fish('f09', { owner: { kind: 'PENDING' } }),
    fish('f10', { owner: { kind: 'TANK', tankId: 'tank.1' } }),
  ];
  const summary = stashSummary(stash);
  assert.equal(summary.warehouseCount, 5);
  assert.equal(summary.tankCount, 1);
  assert.deepEqual(summary.pendingIds, ['f09']);
  assert.deepEqual(summary.sellable.map(item => item.id), ['f01']);
  assert.equal(summary.sellableValue, '5');
  assert.deepEqual(summary.lockedIds, ['f03', 'f04']);
  assert.equal(summary.lockedValue, '14');
  assert.deepEqual(summary.protectedIds, ['f02']);
  assert.equal(summary.protectedValue, '5');
});

test('stash identity check detects a missing, extra or reassigned fish', () => {
  const base = stashFishFromView([fish('f01'), fish('f02', { protected: true })]);
  assertSameStash(base, stashFishFromView([fish('f01'), fish('f02', { protected: true })]), 'same');
  assert.throws(() => assertSameStash(base, stashFishFromView([fish('f01')]), 'fewer'), /count differs/);
  assert.throws(() => assertSameStash(base, stashFishFromView([fish('f01'), fish('f02'),
    fish('f03')]), 'more'), /count differs/);
  assert.throws(() => assertSameStash(base, stashFishFromView([fish('f01'),
    fish('f02', { protected: true, owner: { kind: 'TANK', tankId: 'tank.1' } })]), 'reassigned'), /owner differs/);
  assert.throws(() => assertSameStash(base, stashFishFromView([fish('f01'),
    fish('f02', { protected: false })]), 'protection'), /protection differs/);
});

test('time conservation detects a missing, duplicated or single-millisecond gap', () => {
  const gap = 42_840_000;
  const good = [
    { expected: gap, fishingMs: 1_000_000, pausedMs: 20_000_000, lostMs: gap - 21_000_000,
      reportId: 'r1', sessionId: 's1' },
    { expected: gap, fishingMs: 2_000_000, pausedMs: 10_000_000, lostMs: gap - 12_000_000,
      reportId: 'r2', sessionId: 's2' },
  ];
  checkGapConservation(good, [gap, gap]);
  assert.throws(() => checkGapConservation(good.slice(0, 1), [gap, gap]), /missing or duplicate/);
  // An extra same-length segment is a count mismatch here; identity is enforced by checkDistinctSessions.
  assert.throws(() => checkGapConservation([...good, good[0]], [gap, gap]), /missing or duplicate/);
  const short = [{ ...good[0], lostMs: good[0].lostMs - 1 }, good[1]];
  assert.throws(() => checkGapConservation(short, [gap, gap]), /conserve/);
  assert.throws(() => checkGapConservation(good, [gap, gap - 1]), /do not pair/);
});

test('two same-length offline reports must still be independent sessions', () => {
  const duplicated = [
    { sessionId: 'epoch:offline:1', reportId: 'epoch:report:1' },
    { sessionId: 'epoch:offline:1', reportId: 'epoch:report:1' },
  ];
  assert.throws(() => checkDistinctSessions(duplicated), /session ids must be distinct|report ids must be distinct/);
  assert.throws(() => checkDistinctSessions([
    { sessionId: 'a', reportId: 'r' }, { sessionId: 'b', reportId: 'r' }]), /report ids must be distinct/);
  checkDistinctSessions([{ sessionId: 'a', reportId: 'r1' }, { sessionId: 'b', reportId: 'r2' }]);
});

test('cash reconciliation detects a one-gold difference in either direction', () => {
  reconcileCash(0n, 100n, 40n, 60n, 'ok');
  assert.throws(() => reconcileCash(0n, 100n, 40n, 61n, 'off'), /does not close/);
  assert.throws(() => reconcileCash(0n, 100n, 40n, 59n, 'off'), /does not close/);
  assert.throws(() => reconcileCash(5n, 100n, 40n, 60n, 'off'), /does not close/);
});

test('fish paging folds ten-item pages across owners and rejects duplicates', async () => {
  const all = Array.from({ length: 30 }, (_, index) => fish('f' + String(index + 1).padStart(2, '0')));
  all[29] = fish('f30', { owner: { kind: 'PENDING' } });
  const makeRead = (items: PublicFish[], pageSize: number) => ({
    fish(request: { cursor?: string }) {
      const start = request.cursor === undefined ? 0 : Number(request.cursor);
      const slice = items.slice(start, start + pageSize);
      const next = start + pageSize < items.length ? String(start + pageSize) : undefined;
      return { ok: true as const, data: { items: slice, nextCursor: next, revision: '1', total: items.length } };
    },
    inventory() { return { rods: [], lines: [], reusableBaits: [], baitStock: {}, warehouseTierId: 'wh.30',
      capacity: 30, count: items.filter(item => item.owner.kind === 'WAREHOUSE').length }; },
  }) as unknown as ReadApi;
  const pages = await allFishPages(makeRead(all, 10));
  assert.equal(pages.pages, 3);
  assert.equal(pages.items.length, 30);
  const duplicated = [...all, all[0]];
  await assert.rejects(() => allFishPages(makeRead(duplicated, 10)), /duplicate ids/);
});

test('real evidence writer serializes BigInt offline lines into a temp file and reads them back', () => {
  withTempDir(dir => {
    const path = join(dir, 'trace.jsonl');
    const sink = openEvidenceSink(path, 1_048_576);
    const big = 9007199254740993n; // beyond Number.MAX_SAFE_INTEGER
    const row12 = {
      kind: 'offline-report', label: '1',
      report: { id: 'epoch:report:1', sessionId: 'epoch:offline:1', startedAt: 360_000, endedAt: 43_200_000,
        deadline: 29_160_000,
        acc: { fishingMs: 1_000, pausedMs: 2_000, lostMs: 42_837_000, goldIn: '17', goldOut: '0',
          newFishAutoSaleGold: '0', attempts: '33' } },
      cross: { statsFishingDelta: big, statsGoldInDelta: 12n, statsGoldOutDelta: 0n },
    };
    const row24 = { ...row12, label: 'final',
      report: { ...row12.report, id: 'epoch:report:2', sessionId: 'epoch:offline:2', endedAt: 86_400_000 },
      cross: { statsFishingDelta: big + 1n, statsGoldInDelta: 3n, statsGoldOutDelta: 0n } };
    sink.write(row12);
    sink.write(row24);
    const trace = sink.close();
    assert.equal(statSync(path).size, trace.bytes, 'byte count must match the written file');
    const fileBytes = readFileSync(path);
    assert.equal(createHash('sha256').update(fileBytes).digest('hex'), trace.sha256,
      'trace sha256 must cover exactly the written bytes');
    const lines = fileBytes.toString('utf8').trimEnd().split('\n');
    assert.equal(lines.length, 2);
    const back12 = JSON.parse(lines[0]);
    const back24 = JSON.parse(lines[1]);
    assert.equal(back12.kind, 'offline-report');
    assert.equal(back12.report.acc.fishingMs, 1_000);
    assert.equal(back12.cross.statsFishingDelta, '9007199254740993', 'beyond-safe BigInt must keep every digit');
    assert.equal(back24.cross.statsFishingDelta, '9007199254740994');
    assert.equal(back24.report.id, 'epoch:report:2');
    assert.equal(back12.report.sessionId !== back24.report.sessionId, true);
  });
});

test('success and failure summaries share the BigInt-safe writer and round-trip intact', () => {
  withTempDir(dir => {
    const successPath = join(dir, 'success.json');
    const failurePath = join(dir, 'failure.json');
    writeSummaryFile(successPath, {
      runId: 'bd-r1-b-01', status: 'COMPLETE', bytes: 123,
      milestones: { firstCatch: { at: 34_000, occurredAt: 33_954 } },
      totals: { fishValue: 12345678901234567890n, gold: '24' },
    });
    writeSummaryFile(failurePath, {
      runId: 'bd-r1-b-01', status: 'FAIL', bytes: 456,
      error: 'boom', detail: { nested: [{ delta: 42n }] },
    });
    const success = JSON.parse(readFileSync(successPath, 'utf8'));
    assert.equal(success.totals.fishValue, '12345678901234567890', 'decimal value must not lose precision');
    assert.equal(success.milestones.firstCatch.occurredAt, 33_954);
    const failure = JSON.parse(readFileSync(failurePath, 'utf8'));
    assert.equal(failure.status, 'FAIL');
    assert.equal(failure.detail.nested[0].delta, '42');
    assert.equal(readFileSync(successPath, 'utf8').endsWith('\n'), true);
  });
});

test('stringifyEvidence and deltaNat keep canonical decimal strings', () => {
  assert.equal(deltaNat('120', '35'), '85');
  assert.equal(deltaNat('35', '120'), '-85');
  assert.equal(typeof deltaNat('0', '0'), 'string');
  const line = stringifyEvidence({ a: 1n, nested: { b: [2n, '3'] } });
  assert(line.endsWith('\n'));
  const parsed = JSON.parse(line);
  assert.equal(parsed.a, '1');
  assert.deepEqual(parsed.nested.b, ['2', '3']);
});
