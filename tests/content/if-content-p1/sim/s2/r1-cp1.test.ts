import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canonicalHash, firstDifference, stableStringify } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/hash.ts';
import { auditDomain } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/trace.ts';
import type { AssetsLike, CandidateRow } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/trace.ts';
import { assertBudgetProjection, ledgerTotals, parseArguments } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/run.ts';
import type { LedgerEntry } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/run.ts';
import { budgets, registeredManifest, unitIds, unitPlan } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/manifest.ts';

function assets(gold: string, goldIn: string, goldOut: string, xp: string, terminal: string): AssetsLike {
  return { gold, goldIn, goldOut, xp, terminal, points: '0', unspent: '0', claims: 0 };
}

function entry(id: string, at: number, delta: string, balanceAfter: string, reason = 'SALE') {
  return { id, at, delta, balanceAfter, reason };
}

function candidate(domainId: string, event: number, before: AssetsLike, after: AssetsLike,
  entries: CandidateRow['entries'], settlement?: CandidateRow['settlement']): CandidateRow {
  return { kind: 'candidate', domainId, event, origin: settlement ? 'SETTLEMENT' : 'COMMAND', before, after, entries, ...(settlement === undefined ? {} : { settlement }) };
}

function confirmed(domainId: string, afterEvent: number, through: number, state: AssetsLike) {
  return { kind: 'confirmed', domainId, afterEvent, through, revision: String(afterEvent + 1), expected: String(afterEvent), assets: state };
}

function settlement(attemptId: string, at: number, xp: string, goldDelta: string) {
  return { attemptId, at, outcome: 'SUCCESS', xp, goldDelta, referenceBaitGold: '0' };
}

test('canonical hash is key-order stable and firstDifference reports the first path', () => {
  assert.equal(stableStringify({ b: 1, a: { d: [1, 2], c: 'x' } }), '{"a":{"c":"x","d":[1,2]},"b":1}');
  assert.equal(canonicalHash({ a: 1, b: 2 }), canonicalHash({ b: 2, a: 1 }));
  assert.notEqual(canonicalHash({ a: 1 }), canonicalHash({ a: 2 }));
  const diff = firstDifference({ a: { b: [1, 2] }, c: 3 }, { a: { b: [1, 9] }, c: 3 });
  assert.equal(diff?.path, '$.a.b[1]');
});

test('audit rebuilds confirmed intervals and rejects unconfirmed profit', () => {
  const start = assets('10', '0', '0', '0', '0');
  const afterCandidate = assets('15', '5', '0', '3', '1');
  const rows = [
    candidate('d1', 1, start, afterCandidate, [entry('d1:gold:1', 10, '5', '15')], settlement('d1:attempt:1', 10, '3', '5')),
    confirmed('d1', 0, 1, afterCandidate),
  ];
  const audit = auditDomain('d1', rows as never);
  assert.equal(audit.confirmedIntervals, 1);
  assert.equal(audit.confirmedTerminals, 1);
  assert.equal(audit.cashEntries, 1);
  assert.equal(audit.goldIn, '5');

  const rejectedRows = [
    candidate('d1', 1, start, afterCandidate, [entry('d1:gold:1', 10, '5', '15')], settlement('d1:attempt:1', 10, '3', '5')),
    { kind: 'unconfirmed', domainId: 'd1', afterEvent: 0, through: 1 },
    confirmed('d1', 1, 1, start),
  ];
  const rejected = auditDomain('d1', rejectedRows as never);
  assert.equal(rejected.confirmedIntervals, 1);
  assert.equal(rejected.confirmedTerminals, 0);
  assert.equal(rejected.cashEntries, 0);
  assert.equal(rejected.rejectedIntervals, 1);
});

test('audit rejects duplicate, missing and unbalanced cash entries inside a domain', () => {
  const start = assets('10', '0', '0', '0', '0');
  const after = assets('15', '5', '0', '0', '0');
  const duplicate = [
    candidate('d1', 1, start, after, [entry('d1:gold:1', 10, '5', '15')]),
    candidate('d1', 2, after, after, [entry('d1:gold:1', 11, '0', '15')]),
    confirmed('d1', 0, 2, after),
  ];
  assert.throws(() => auditDomain('d1', duplicate as never), /duplicate cash entry/);

  // A missing +5/-5 pair nets to zero: only the goldIn/goldOut accounting can expose it.
  const netZero = [
    candidate('d1', 1, start, start, []),
    confirmed('d1', 0, 1, start),
  ];
  const tampered = JSON.parse(JSON.stringify(netZero));
  tampered[0].after.goldIn = '5';
  tampered[0].after.goldOut = '5';
  assert.throws(() => auditDomain('d1', tampered as never), /incoming gold accounting|balance continuity|interval cash closure/);

  const badBalance = [
    candidate('d1', 1, start, after, [entry('d1:gold:1', 10, '5', '99')]),
    confirmed('d1', 0, 1, after),
  ];
  assert.throws(() => auditDomain('d1', badBalance as never), /cash entry balance continuity/);
});

test('audit keeps identical raw ids distinct across domains', () => {
  const start = assets('0', '0', '0', '0', '0');
  const after = assets('5', '5', '0', '0', '0');
  const rowsA = [candidate('A', 1, start, after, [entry('gold:1', 10, '5', '5')]), confirmed('A', 0, 1, after)];
  const rowsB = [candidate('B', 1, start, after, [entry('gold:1', 10, '5', '5')]), confirmed('B', 0, 1, after)];
  const a = auditDomain('A', rowsA as never);
  const b = auditDomain('B', rowsB as never);
  assert.equal(a.cashEntries + b.cashEntries, 2);
  const candidatesA = rowsA.filter(row => row.kind === 'candidate') as CandidateRow[];
  const candidatesB = rowsB.filter(row => row.kind === 'candidate') as CandidateRow[];
  const keys = new Set([...candidatesA, ...candidatesB].flatMap(row =>
    row.entries.map(item => row.domainId + '\u0000' + item.id)));
  assert.equal(keys.size, 2);
});

test('audit rejects decision-chain gaps and duplicate settlement identities', () => {
  const start = assets('0', '0', '0', '0', '0');
  const first = assets('1', '1', '0', '1', '1');
  const second = assets('2', '2', '0', '2', '2');
  const gap = [
    candidate('d1', 1, start, first, [entry('g1', 1, '1', '1')], settlement('d1:attempt:1', 1, '1', '1')),
    { kind: 'confirmed', domainId: 'd1', afterEvent: 5, through: 1, assets: first },
  ];
  assert.throws(() => auditDomain('d1', gap as never), /confirmed decision chain/);

  const duplicateAttempt = [
    candidate('d1', 1, start, first, [entry('g1', 1, '1', '1')], settlement('d1:attempt:1', 1, '1', '1')),
    confirmed('d1', 0, 1, first),
    candidate('d1', 2, first, second, [entry('g2', 2, '1', '2')], settlement('d1:attempt:1', 2, '1', '1')),
    confirmed('d1', 1, 2, second),
  ];
  assert.throws(() => auditDomain('d1', duplicateAttempt as never), /duplicate settlement attempt id/);
});

test('audit enforces automatic-sale provenance and manual-sale purity', () => {
  const start = assets('0', '0', '0', '0', '0');
  const after = assets('2', '2', '0', '0', '0');
  const badAuto = [candidate('d1', 1, start, after, [entry('g1', 1, '2', '2', 'AUTO_SALE')]), confirmed('d1', 0, 1, after)];
  assert.throws(() => auditDomain('d1', badAuto as never), /automatic sale entry requires its fish origin/);
  const badManual = [candidate('d1', 1, start, after, [
    { id: 'g1', at: 1, delta: '2', balanceAfter: '2', reason: 'SALE', autoSale: { origin: 'NEW_CATCH', fishId: 'f1' } },
  ]), confirmed('d1', 0, 1, after)];
  assert.throws(() => auditDomain('d1', badManual as never), /must not claim a fish origin/);
});

test('budget ledger projections enforce the approved caps', () => {
  const base: LedgerEntry = {
    unit: 'E01', runId: 'cp1-e01', domains: 2, virtualMs: 1, replayVirtualMs: 1, shadowVirtualMs: 0,
    terminals: 1, replayTerminals: 1, shadowTerminals: 0, wallMs: 1_000, evidenceBytes: 10, searchWords: 0,
  };
  const totals = ledgerTotals([base, base]);
  assert.equal(totals.domains, 4);
  assert.equal(totals.terminals + totals.replayTerminals, 4);
  assertBudgetProjection([base], { domains: 2, wallMs: 1_000 });
  assert.throws(() => assertBudgetProjection([{ ...base, domains: 14 }], { domains: 2, wallMs: 1 }), /domain cap/);
  assert.throws(() => assertBudgetProjection([{ ...base, wallMs: budgets.wallMs }], { domains: 1, wallMs: 1 }), /wall cap/);
  assert.throws(() => assertBudgetProjection([{ ...base, terminals: budgets.terminals }], { domains: 1, wallMs: 1 }), /terminal cap/);
});

test('registered manifest and CLI validation pin the approved units', () => {
  const manifest = registeredManifest();
  assert.equal(manifest.stage, 'S2A_R1_CP1');
  assert.equal(manifest.units.length, 9);
  assert.deepEqual(unitIds, ['E01', 'E02', 'E03', 'E04', 'E05', 'E06', 'C06-probe', 'C06-overload', 'C06-legal']);
  assert.equal(manifest.budgets.realDomains, 15);
  assert.equal(manifest.budgets.virtualMs, 122_400_000);
  assert.equal(manifest.budgets.terminals, 8_300);
  assert.equal(manifest.budgets.wallMs, 1_800_000);
  assert.equal(manifest.budgets.evidenceBytes, 268_435_456);
  assert.equal(manifest.budgets.rssBytes, 2_147_483_648);
  assert.match(manifest.codeFingerprint, /^[0-9a-f]{64}$/);
  for (const unit of manifest.units) {
    const argv = unitPlan(unit.id);
    assert.equal(argv.runId, 'cp1-' + unit.id.toLowerCase());
    assert.deepEqual(parseArguments(['run', '--manifest', 'apps/simulator/if-content-p1/s2/r1/cp1/manifest.json',
      '--case', unit.id, '--run-id', argv.runId]).verb, 'run');
  }
  assert.throws(() => parseArguments(['run', '--manifest', 'x', '--case', 'E07', '--run-id', 'cp1-e07']), /unauthorized/);
  assert.throws(() => parseArguments(['run', '--manifest', 'x', '--case', 'E01', '--run-id', 'a3-e01']), /unregistered run id/);
  assert.throws(() => parseArguments(['supervise', '--case', 'E01']), /invalid options/);
  assert.throws(() => parseArguments(['diagnose']), /unknown subcommand/);
});
