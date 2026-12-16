import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';
import { canonicalHash, firstDifference, stableStringify } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/hash.ts';
import { auditDomain } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/trace.ts';
import type { AssetsLike, CandidateRow } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/trace.ts';
import {
  assertBudgetProjection, assertEvidenceDir, assertFreshDirectory, assertTempBase, claimRun, findRepoRoot,
  ledgerTotals, parseArguments, reserveUnit,
} from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/run.ts';
import type { LedgerEntry } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/run.ts';
import { budgets, registeredManifest, unitIds, unitPlan } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/manifest.ts';
import { compareCallRecords } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/pair.ts';
import type { CallRecord } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/pair.ts';
import { replaySettlements } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/replay.ts';
import { runShadow } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/shadow.ts';
import { searchStreamWindow, terminalState, verifyStoredProbe, C06Blocked } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/c06.ts';
import type { ProbeFacts, ProbeDerivation } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/c06.ts';
import { randomApi, STREAM_SPECIES, STREAM_INDIVIDUAL, STREAM_CAPTURE } from '@idle-fishing/game-core/random';
import { weightDraw } from '@idle-fishing/game-core/math';
import type { EngineApi, GameState, RngState } from '@idle-fishing/contracts';

const repoRoot = fileURLToPath(new URL('../../../../../', import.meta.url));
const identity = { runId: 't1', side: 'OBS', domainKey: 't1.obs' };

function assets(gold: string, goldIn: string, goldOut: string, xp: string, terminal: string): AssetsLike {
  return { gold, goldIn, goldOut, xp, terminal, points: '0', unspent: '0', claims: 0 };
}

function entry(id: string, at: number, delta: string, balanceAfter: string, reason = 'SALE') {
  return { id, at, delta, balanceAfter, reason };
}

function candidate(domainId: string, event: number, before: AssetsLike, after: AssetsLike,
  entries: CandidateRow['entries'], settlement?: CandidateRow['settlement'], extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { kind: 'candidate', runId: 't1', side: 'OBS', domainKey: domainId, domainId, epoch: 'e1',
    event, origin: settlement ? 'SETTLEMENT' : 'COMMAND', before, after, entries,
    ...(settlement === undefined ? {} : { settlement }), ...extra };
}

function confirmed(domainKey: string, afterEvent: number, through: number, state: AssetsLike,
  expected: string | null = null) {
  return { kind: 'confirmed', runId: 't1', side: 'OBS', domainKey, domainId: domainKey, epoch: 'e1',
    afterEvent, through, revision: String(BigInt(expected ?? '0') + 1n), expected, assets: state };
}

function unconfirmed(domainKey: string, afterEvent: number, through: number, kind = 'FAILED') {
  return { kind: 'unconfirmed', runId: 't1', side: 'OBS', domainKey, domainId: domainKey, epoch: 'e1',
    afterEvent, through, result: { kind } };
}

function settlement(attemptId: string, at: number, xp: string, goldDelta: string) {
  return { attemptId, at, outcome: 'SUCCESS', xp, goldDelta, referenceBaitGold: '0' };
}

function idOf(domainKey: string) {
  return { runId: 't1', side: 'OBS', domainKey };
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
    confirmed('d1', 0, 0, start),
    candidate('d1', 1, start, afterCandidate, [entry('d1:gold:1', 10, '5', '15')], settlement('d1:attempt:1', 10, '3', '5')),
    confirmed('d1', 0, 1, afterCandidate, '1'),
  ];
  const audit = auditDomain(idOf('d1'), rows);
  assert.equal(audit.confirmedIntervals, 2);
  assert.equal(audit.confirmedTerminals, 1);
  assert.equal(audit.cashEntries, 1);
  assert.equal(audit.goldIn, '5');
  assert.equal(audit.complete, true);

  const rejectedRows = [
    confirmed('d1', 0, 0, start),
    candidate('d1', 1, start, afterCandidate, [entry('d1:gold:1', 10, '5', '15')], settlement('d1:attempt:1', 10, '3', '5')),
    unconfirmed('d1', 0, 1),
    confirmed('d1', 1, 1, start, '1'),
  ];
  const rejected = auditDomain(idOf('d1'), rejectedRows);
  assert.equal(rejected.confirmedIntervals, 2);
  assert.equal(rejected.confirmedTerminals, 0);
  assert.equal(rejected.cashEntries, 0);
  assert.equal(rejected.rejectedIntervals, 1);
});

test('audit rejects duplicate, missing and unbalanced cash entries inside a domain', () => {
  const start = assets('10', '0', '0', '0', '0');
  const after = assets('15', '5', '0', '0', '0');
  const duplicate = [
    confirmed('d1', 0, 0, start),
    candidate('d1', 1, start, after, [entry('d1:gold:1', 10, '5', '15')]),
    candidate('d1', 2, after, after, [entry('d1:gold:1', 11, '0', '15')]),
    confirmed('d1', 0, 2, after, '1'),
  ];
  assert.throws(() => auditDomain(idOf('d1'), duplicate), /duplicate cash entry/);

  const netZero = [
    confirmed('d1', 0, 0, start),
    candidate('d1', 1, start, start, []),
    confirmed('d1', 0, 1, start, '1'),
  ];
  const tampered = JSON.parse(JSON.stringify(netZero));
  tampered[1].after.goldIn = '5';
  tampered[1].after.goldOut = '5';
  assert.throws(() => auditDomain(idOf('d1'), tampered), /incoming gold accounting|balance continuity|interval cash closure/);

  const badBalance = [
    confirmed('d1', 0, 0, start),
    candidate('d1', 1, start, after, [entry('d1:gold:1', 10, '5', '99')]),
    confirmed('d1', 0, 1, after, '1'),
  ];
  assert.throws(() => auditDomain(idOf('d1'), badBalance), /cash entry balance continuity/);
});

test('audit keeps identical raw ids distinct across runs and domains', () => {
  const start = assets('0', '0', '0', '0', '0');
  const after = assets('5', '5', '0', '0', '0');
  const mk = (runId: string, domainKey: string) => [
    { kind: 'confirmed', runId, side: 'OBS', domainKey, domainId: domainKey, epoch: 'e1',
      afterEvent: 0, through: 0, revision: '1', expected: null, assets: start },
    { kind: 'candidate', runId, side: 'OBS', domainKey, domainId: domainKey, epoch: 'e1', event: 1,
      origin: 'COMMAND', before: start, after, entries: [entry('gold:1', 10, '5', '5')] },
    { kind: 'confirmed', runId, side: 'OBS', domainKey, domainId: domainKey, epoch: 'e1',
      afterEvent: 0, through: 1, revision: '2', expected: '1', assets: after },
  ];
  const rows = [...mk('t1', 'd1'), ...mk('t2', 'd1'), ...mk('t1', 'd2')];
  const a = auditDomain({ runId: 't1', side: 'OBS', domainKey: 'd1' }, rows);
  const b = auditDomain({ runId: 't2', side: 'OBS', domainKey: 'd1' }, rows);
  const c = auditDomain({ runId: 't1', side: 'OBS', domainKey: 'd2' }, rows);
  assert.equal(a.cashEntries + b.cashEntries + c.cashEntries, 3);
  assert.equal(a.complete && b.complete && c.complete, true);
});

test('audit rejects decision-chain gaps, duplicate attempts, epoch mixing and keeps same-time legal', () => {
  const start = assets('0', '0', '0', '0', '0');
  const first = assets('1', '1', '0', '1', '1');
  const second = assets('2', '2', '0', '2', '2');
  const gap = [
    candidate('d1', 1, start, first, [entry('g1', 1, '1', '1')], settlement('d1:attempt:1', 1, '1', '1')),
    { kind: 'confirmed', runId: 't1', side: 'OBS', domainKey: 'd1', domainId: 'd1', epoch: 'e1',
      afterEvent: 5, through: 1, revision: '1', expected: null, assets: first },
  ];
  assert.throws(() => auditDomain(idOf('d1'), gap), /confirmed decision chain/);

  const duplicateAttempt = [
    confirmed('d1', 0, 0, start),
    candidate('d1', 1, start, first, [entry('g1', 1, '1', '1')], settlement('d1:attempt:1', 1, '1', '1')),
    unconfirmed('d1', 0, 1),
    candidate('d1', 2, first, second, [entry('g2', 2, '1', '2')], settlement('d1:attempt:1', 2, '1', '1')),
    confirmed('d1', 1, 2, second, '1'),
  ];
  assert.throws(() => auditDomain(idOf('d1'), duplicateAttempt), /duplicate settlement attempt id/);

  const sameTimeDifferentAttempts = [
    confirmed('d1', 0, 0, start),
    candidate('d1', 1, start, first, [entry('g1', 5, '1', '1')], settlement('d1:attempt:1', 5, '1', '1')),
    confirmed('d1', 0, 1, first, '1'),
    candidate('d1', 2, first, second, [entry('g2', 5, '1', '2')], settlement('d1:attempt:2', 5, '1', '1')),
    confirmed('d1', 1, 2, second, '2'),
  ];
  const allowed = auditDomain(idOf('d1'), sameTimeDifferentAttempts);
  assert.equal(allowed.confirmedTerminals, 2);
  assert.equal(allowed.complete, true);

  const epochMix = [
    confirmed('d1', 0, 0, start),
    { ...candidate('d1', 1, start, first, [entry('g1', 1, '1', '1')]) as Record<string, unknown>, epoch: 'e2' },
    confirmed('d1', 0, 1, first, '1'),
  ];
  assert.throws(() => auditDomain(idOf('d1'), epochMix), /mix save epochs/);
});

test('audit enforces automatic-sale provenance and manual-sale purity', () => {
  const start = assets('0', '0', '0', '0', '0');
  const after = assets('2', '2', '0', '0', '0');
  const badAuto = [
    confirmed('d1', 0, 0, start),
    candidate('d1', 1, start, after, [entry('g1', 1, '2', '2', 'AUTO_SALE')]),
    confirmed('d1', 0, 1, after),
  ];
  assert.throws(() => auditDomain(idOf('d1'), badAuto), /automatic sale entry requires its fish origin/);
  const badManual = [
    confirmed('d1', 0, 0, start),
    candidate('d1', 1, start, after, [
      { id: 'g1', at: 1, delta: '2', balanceAfter: '2', reason: 'SALE', autoSale: { origin: 'NEW_CATCH', fishId: 'f1' } },
    ]),
    confirmed('d1', 0, 1, after),
  ];
  assert.throws(() => auditDomain(idOf('d1'), badManual), /must not claim a fish origin/);
});

test('F06 audit: tail pending is a partial trace, UNCERTAIN freezes, interval income must close', () => {
  const start = assets('0', '0', '0', '0', '0');
  const moved = assets('5', '5', '0', '0', '0');
  const tail = [
    confirmed('d1', 0, 0, start),
    candidate('d1', 1, start, moved, [entry('g1', 1, '5', '5')]),
  ];
  const partial = auditDomain(idOf('d1'), tail);
  assert.equal(partial.complete, false, 'undecided trailing candidates must report a partial trace');

  const uncertain = [
    confirmed('d1', 0, 0, start),
    candidate('d1', 1, start, moved, [entry('g1', 1, '5', '5')]),
    unconfirmed('d1', 0, 1, 'UNCERTAIN'),
    { kind: 'confirmed', runId: 't1', side: 'OBS', domainKey: 'd1', domainId: 'd1', epoch: 'e1',
      afterEvent: 1, through: 1, revision: '2', expected: '1', assets: moved },
  ];
  assert.throws(() => auditDomain(idOf('d1'), uncertain), /frozen/);
  const frozenTail = auditDomain(idOf('d1'), uncertain.slice(0, 3));
  assert.equal(frozenTail.frozen, true);

  const missingIncome = [
    confirmed('d1', 0, 0, start),
    { kind: 'confirmed', runId: 't1', side: 'OBS', domainKey: 'd1', domainId: 'd1', epoch: 'e1',
      afterEvent: 0, through: 0, revision: '2', expected: '1', assets: moved },
  ];
  assert.throws(() => auditDomain(idOf('d1'), missingIncome), /confirmed interval incoming gold/);
});

test('budget ledger projections enforce every approved cap', () => {
  const base: LedgerEntry = {
    unit: 'E01', runId: 'cp1-e01', domains: 2, virtualMs: 1, replayVirtualMs: 1, shadowVirtualMs: 0,
    terminals: 1, replayTerminals: 1, shadowTerminals: 0, wallMs: 1_000, evidenceBytes: 10, searchWords: 0,
  };
  const totals = ledgerTotals([base, base]);
  assert.equal(totals.domains, 4);
  assert.equal(totals.terminals, 2);
  assert.equal(totals.replayTerminals, 2);
  assertBudgetProjection([base], { domains: 2, virtualMs: 10, terminals: 10, wallMs: 1_000, evidenceBytes: 10 });
  assert.throws(() => assertBudgetProjection([{ ...base, domains: 16 }], { domains: 2, wallMs: 1 }), /domain cap/);
  assert.throws(() => assertBudgetProjection([{ ...base, wallMs: budgets.wallMs }], { domains: 1, wallMs: 1 }), /wall cap/);
  assert.throws(() => assertBudgetProjection([{ ...base, terminals: budgets.terminals }],
    { domains: 1, wallMs: 1, terminals: 1 }), /terminal cap/);
  assert.throws(() => assertBudgetProjection([{ ...base, virtualMs: budgets.virtualMs }],
    { domains: 1, wallMs: 1, virtualMs: 1 }), /virtual time cap/);
  assert.throws(() => assertBudgetProjection([{ ...base, evidenceBytes: budgets.evidenceBytes }],
    { domains: 1, wallMs: 1, evidenceBytes: 1 }), /evidence byte cap/);
  assert.throws(() => assertBudgetProjection([{ ...base, searchWords: budgets.c06Search.words }],
    { domains: 1, wallMs: 1, searchWords: 1 }), /model-word cap/);
  // Replay/shadow terminals are tracked separately and never consume the natural terminal cap.
  const replayHeavy = { ...base, terminals: 0, replayTerminals: 5_000, shadowTerminals: 5_000 };
  assertBudgetProjection([replayHeavy], { domains: 1, wallMs: 1, terminals: 1 });
});

test('registered manifest and CLI pin the approved units, banned key and claim token', () => {
  const manifest = registeredManifest();
  assert.equal(manifest.stage, 'S2A_R1_CP1');
  assert.equal(manifest.manifestVersion, 2);
  assert.equal(manifest.units.length, 9);
  assert.deepEqual(unitIds, ['E01', 'E02', 'E03', 'E04', 'E05', 'E06', 'C06-probe', 'C06-overload', 'C06-legal']);
  assert.equal(manifest.budgets.realDomains, 17);
  assert.equal(manifest.budgets.virtualMs, 122_400_000);
  assert.equal(manifest.budgets.terminals, 8_300);
  assert.equal(manifest.budgets.wallMs, 1_800_000);
  assert.equal(manifest.budgets.evidenceBytes, 268_435_456);
  assert.equal(manifest.budgets.rssBytes, 2_147_483_648);
  assert.equal(manifest.previous.manifestSha256, 'ba66ddb2a4f8e061bc88ea8e6315a6264fbca8a636eea64066f5412e680264cb');
  assert.equal(manifest.previous.codeFingerprint, 'b0ca759ee2fd466028cafcc5f6fde148fb2a5f8c0b867bbf992e5498e6de50e7');
  assert.deepEqual(manifest.previous.bannedRunKeys, ['cp1-e01']);
  assert.match(manifest.codeFingerprint, /^[0-9a-f]{64}$/);
  assert.equal(unitPlan('E01').runId, 'cp1-e01-attempt2');
  for (const unit of manifest.units) {
    const argv = unitPlan(unit.id);
    assert.equal(argv.runId, unit.id === 'E01' ? 'cp1-e01-attempt2' : 'cp1-' + unit.id.toLowerCase());
    assert.deepEqual(parseArguments(['run', '--manifest', 'apps/simulator/if-content-p1/s2/r1/cp1/manifest.json',
      '--case', unit.id, '--run-id', argv.runId, '--claim-token', '0123456789abcdef0123456789abcdef']).verb, 'run');
  }
  assert.throws(() => parseArguments(['run', '--manifest', 'x', '--case', 'E07', '--run-id', 'cp1-e07',
    '--claim-token', '0123456789abcdef0123456789abcdef']), /unauthorized/);
  assert.throws(() => parseArguments(['run', '--manifest', 'x', '--case', 'E01', '--run-id', 'a3-e01',
    '--claim-token', '0123456789abcdef0123456789abcdef']), /unregistered run id/);
  assert.throws(() => parseArguments(['run', '--manifest', 'x', '--case', 'E01', '--run-id', 'cp1-e01',
    '--claim-token', '0123456789abcdef0123456789abcdef']), /unregistered run id|permanently banned/);
  assert.throws(() => parseArguments(['run', '--manifest', 'x', '--case', 'E02', '--run-id', 'cp1-e02']), /invalid options/);
  assert.throws(() => parseArguments(['run', '--manifest', 'x', '--case', 'E02', '--run-id', 'cp1-e02',
    '--claim-token', 'not-a-token']), /invalid claim token/);
  assert.throws(() => parseArguments(['supervise', '--case', 'E01', '--run-id', 'cp1-e01']),
    /unregistered run id|permanently banned/);
  assert.throws(() => parseArguments(['diagnose']), /unknown subcommand/);
});

/* ---------------------------- F01 comparator tests ---------------------------- */

function callRecord(fn: CallRecord['fn'], extra: Partial<CallRecord> = {}, args: Partial<CallRecord['args']> = {}): CallRecord {
  return {
    seq: 1, fn, side: 'REF', inputHashBefore: 'h1', inputHashAfter: 'h1',
    args: { versionsFingerprint: 'vf', ...(fn === 'tryStart' ? { permit: true } : {}),
      ...(fn === 'applyCommand' ? { command: { type: 'START_FISHING' } } : {}),
      ...(fn === 'advanceUntil' ? { target: 1000, context: { mode: 'ONLINE', maxNodes: 500,
        hasDeadline: false, hasAllowStartAtTarget: false } } : {}),
      ...(fn === 'settleAttempt' ? { attemptId: 'a:attempt:1' } : {}), ...args },
    result: { ok: true, data: { state: 'S' } },
    ...extra,
  };
}

test('F01 comparator: both-missing optional context is legal for non-advance calls (old crash fixed)', () => {
  for (const fn of ['tryStart', 'applyCommand', 'settleAttempt'] as const) {
    const ref = callRecord(fn);
    const obs = { ...callRecord(fn), side: 'OBS' as const };
    compareCallRecords('both-missing ' + fn, [ref], [obs]);
  }
});

test('F01 comparator: permit, command, context and attemptId are compared field by field', () => {
  const base = callRecord('tryStart');
  assert.throws(() => compareCallRecords('permit value', [base], [{ ...base, side: 'OBS', args: { ...base.args, permit: false } }]),
    /permit differs/);
  const oneSided = { ...base, side: 'OBS' as const, args: { versionsFingerprint: 'vf' } as CallRecord['args'] };
  assert.throws(() => compareCallRecords('permit presence', [base], [oneSided]), /permit presence differs/);

  const command = callRecord('applyCommand');
  assert.throws(() => compareCallRecords('command', [command], [{ ...command, side: 'OBS',
    args: { ...command.args, command: { type: 'TICK' } as never } }]), /command differs/);
  assert.throws(() => compareCallRecords('command null', [command], [{ ...command, side: 'OBS',
    args: { ...command.args, command: null as never } }]), /command differs/);
  assert.throws(() => compareCallRecords('command presence', [command], [{ ...command, side: 'OBS',
    args: { versionsFingerprint: 'vf' } as CallRecord['args'] }]), /command presence differs/);

  const advance = callRecord('advanceUntil');
  assert.throws(() => compareCallRecords('target', [advance], [{ ...advance, side: 'OBS',
    args: { ...advance.args, target: 2000 } }]), /target differs/);
  assert.throws(() => compareCallRecords('deadline presence', [advance], [{ ...advance, side: 'OBS',
    args: { ...advance.args, context: { mode: 'ONLINE', maxNodes: 500, hasDeadline: true, deadline: 5,
      hasAllowStartAtTarget: false } } }]), /context differs/);
  assert.throws(() => compareCallRecords('maxNodes', [advance], [{ ...advance, side: 'OBS',
    args: { ...advance.args, context: { mode: 'ONLINE', maxNodes: 1, hasDeadline: false,
      hasAllowStartAtTarget: false } } }]), /context differs/);

  const settle = callRecord('settleAttempt');
  assert.throws(() => compareCallRecords('attemptId', [settle], [{ ...settle, side: 'OBS',
    args: { ...settle.args, attemptId: 'a:attempt:2' } }]), /attemptId differs/);
});

test('F01 comparator: input hashes, resolver fingerprint and full result (RNG included) are compared', () => {
  const base = callRecord('advanceUntil');
  assert.throws(() => compareCallRecords('input hash', [base], [{ ...base, side: 'OBS', inputHashBefore: 'h2' }]),
    /input state hash/);
  assert.throws(() => compareCallRecords('post-call input', [base], [{ ...base, side: 'OBS', inputHashAfter: 'h2' }]),
    /post-call input hash/);
  assert.throws(() => compareCallRecords('resolver', [base], [{ ...base, side: 'OBS',
    args: { ...base.args, versionsFingerprint: 'vf2' } }]), /version resolver fingerprint/);
  const rngTamper = { ...base, side: 'OBS' as const,
    result: { ok: true, data: { state: 'S', rng: { streams: { species: [1, 2, 3, 4] } } } } as CallRecord['result'] };
  assert.throws(() => compareCallRecords('rng', [base], [rngTamper]), /result differs/);
  assert.throws(() => compareCallRecords('count', [base], []), /engine call count/);
  assert.throws(() => compareCallRecords('fn', [base], [{ ...callRecord('tryStart'), side: 'OBS' }]), /function/);
});

/* ---------------------------- F02 path tests ---------------------------- */

test('F02 root resolution and evidence/temp path validation reject escapes', () => {
  const found = findRepoRoot(join(repoRoot, 'apps/simulator/if-content-p1/s2/r1/cp1'));
  assert.equal(found.toLowerCase(), realpathSync(repoRoot).toLowerCase());
  const stray = mkdtempSync(join(tmpdir(), 'cp1-stray-'));
  try {
    assert.throws(() => findRepoRoot(stray), /marker not found/);
  } finally {
    rmSync(stray, { recursive: true, force: true });
  }
  const runModule = join(repoRoot, 'apps/simulator/if-content-p1/s2/r1/cp1/run.ts');
  assert(readFileSync(runModule, 'utf8').includes('findRepoRoot(here)'), 'run.ts must derive the root from markers');
  assertEvidenceDir(join(repoRoot, 'reports/content/IF-CONTENT-P1-SIM/evidence/s2-a-r1/cp1'));
  assert.throws(() => assertEvidenceDir(join(repoRoot, 'apps')), /fixed CP1 evidence directory/);

  const outer = mkdtempSync(join(repoRoot, '..', 'cp1-paths-'));
  try {
    assertTempBase(outer);
    assert.throws(() => assertTempBase(repoRoot), /outside the repository/);
    const fresh = join(outer, 'fresh');
    assertFreshDirectory(fresh);
    mkdirSync(fresh);
    assert.throws(() => assertFreshDirectory(fresh), /refusing to reuse/);
    // Junction escape: a link inside the evidence area that points elsewhere must be rejected by realpath.
    const link = join(outer, 'junction-to-repo');
    let junctionCreated = false;
    try {
      symlinkSync(repoRoot, link, 'junction');
      junctionCreated = true;
    } catch {
      junctionCreated = false;
    }
    if (junctionCreated) {
      assert.throws(() => assertTempBase(link), /outside the repository/,
        'a junction into the repo must not pass as an outside temp base');
    }
  } finally {
    rmSync(outer, { recursive: true, force: true });
  }
});

test('F03 reservation: fresh keys only, banned key rejected, wrong token rejected, single claim', () => {
  const base = mkdtempSync(join(tmpdir(), 'cp1-reserve-'));
  try {
    const payload = { evidenceBase: base, unit: 'E01', runId: 'cp1-e01-attempt2',
      argvTemplate: ['node'], manifestHash: 'm1', codeFingerprint: 'f1', token: 'a'.repeat(32) };
    const { unitDir } = reserveUnit(payload);
    assert(readFileSync(join(unitDir, 'reserved.json'), 'utf8').includes('cp1-e01-attempt2'));
    assert.throws(() => reserveUnit(payload), /EEXIST|exist/i);
    assert.throws(() => reserveUnit({ ...payload, runId: 'cp1-e01', unit: 'E01' }), /permanently banned/);
    assert.throws(() => claimRun(unitDir, { unit: 'E01', runId: 'cp1-e01-attempt2',
      manifestHash: 'm1', codeFingerprint: 'f1', token: 'b'.repeat(32) }), /token mismatch/);
    claimRun(unitDir, { unit: 'E01', runId: 'cp1-e01-attempt2', manifestHash: 'm1', codeFingerprint: 'f1',
      token: 'a'.repeat(32) });
    assert.throws(() => claimRun(unitDir, { unit: 'E01', runId: 'cp1-e01-attempt2', manifestHash: 'm1',
      codeFingerprint: 'f1', token: 'a'.repeat(32) }), /EEXIST|exist/i);
    assert.throws(() => claimRun(join(base, 'missing'), { unit: 'E01', runId: 'cp1-e01-attempt2',
      manifestHash: 'm1', codeFingerprint: 'f1', token: 'a'.repeat(32) }), /no supervisor reservation/);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('F03 concurrent reservation: exactly one of two racing processes wins the same key', async () => {
  const base = mkdtempSync(join(tmpdir(), 'cp1-race-'));
  const runModule = join(repoRoot, 'apps/simulator/if-content-p1/s2/r1/cp1/run.ts');
  const moduleUrl = pathToFileURL(runModule).href;
  const script = `
    import { reserveUnit } from ${JSON.stringify(moduleUrl)};
    try {
      reserveUnit({ evidenceBase: ${JSON.stringify(base)}, unit: 'E02', runId: 'cp1-e02-race',
        argvTemplate: ['node'], manifestHash: 'm', codeFingerprint: 'f', token: 'c'.repeat(32) });
      process.stdout.write('WIN');
    } catch (error) {
      process.stdout.write('LOSE:' + String(error && error.code ? error.code : error));
    }
  `;
  const runChild = () => new Promise<string>((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', script]);
    let out = '';
    child.stdout.on('data', (chunk: Buffer) => { out += chunk.toString('utf8'); });
    child.on('error', reject);
    child.on('close', (code: number | null) => resolve(code + ':' + out));
  });
  try {
    const [a, b] = await Promise.all([runChild(), runChild()]);
    const wins = [a, b].filter(item => item.startsWith('0:WIN')).length;
    assert.equal(wins, 1, 'exactly one racing reservation may win: ' + a + ' | ' + b);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

/* ---------------------------- F04 replay/shadow tests ---------------------------- */

function fakeState(marker: string, extra: Record<string, unknown> = {}): GameState {
  return { cursorMs: 0, stateRevision: '0', recentSettlements: [], ledger: [],
    fishing: { lastTerminalAttemptSeq: '0' }, marker, ...extra } as unknown as GameState;
}

function stubEngine(options: { settlement?: unknown; state?: GameState; throwOn?: string }): EngineApi {
  const engine = {
    settleAttempt: (state: GameState) => {
      if (options.throwOn === 'settle') throw new Error('unexpected settle');
      const next = options.state ?? state;
      return { ok: true as const, data: { state: next, settlement: options.settlement,
        mustCommit: true, baitOverflow: undefined } };
    },
    tryStart: () => { throw new Error('unexpected tryStart'); },
    applyCommand: () => { throw new Error('unexpected applyCommand'); },
    advanceUntil: () => { throw new Error('unexpected advance'); },
  } as unknown as EngineApi;
  return engine;
}

test('F04 per-settlement replay matches full production results and rejects tampering', () => {
  const input = fakeState('in');
  const output = fakeState('out');
  const settlementValue = settlement('t1:attempt:1', 10, '3', '5');
  const rows = [
    { kind: 'advance-checkpoint', runId: 't1', side: 'OBS', domainKey: 't1.obs', engineCallId: 7,
      inputHash: canonicalHash(input), inputStateJson: JSON.stringify(input) },
    { kind: 'candidate', runId: 't1', side: 'OBS', domainKey: 't1.obs', engineCallId: 7, event: 1,
      settlement: settlementValue, mustCommit: true, beforeStateSha256: canonicalHash(input),
      afterStateSha256: canonicalHash(output), before: {}, after: {}, entries: [], origin: 'SETTLEMENT' },
  ];
  const ok = replaySettlements(stubEngine({ settlement: settlementValue, state: output }),
    { get: () => undefined, current: () => ({} as never) } as never, { identity, rows }, { wallMs: 5_000 });
  assert.equal(ok.matched, true);
  assert.equal(ok.settlements, 1);

  const tamperedSettlement = { ...settlementValue, xp: '9' };
  assert.throws(() => replaySettlements(stubEngine({ settlement: tamperedSettlement, state: output }),
    { get: () => undefined, current: () => ({} as never) } as never, { identity, rows }, { wallMs: 5_000 }),
    /replayed settlement #0 differs/);

  const tamperedState = fakeState('other');
  assert.throws(() => replaySettlements(stubEngine({ settlement: settlementValue, state: tamperedState }),
    { get: () => undefined, current: () => ({} as never) } as never, { identity, rows }, { wallMs: 5_000 }),
    /does not reproduce the observed output hash/);

  const badCheckpoint = [{ ...rows[0], inputHash: canonicalHash(fakeState('drifted')) }, rows[1]];
  assert.throws(() => replaySettlements(stubEngine({ settlement: settlementValue, state: output }),
    { get: () => undefined, current: () => ({} as never) } as never, { identity, rows: badCheckpoint }, { wallMs: 5_000 }),
    /does not reproduce its hash/);
});

function shadowState(cursorMs: number, gold: string, ledger: unknown[], settlements: unknown[], revision = '1') {
  return { cursorMs, stateRevision: revision, gold, ledger, recentSettlements: settlements,
    fishing: { lastTerminalAttemptSeq: '0' } } as unknown as GameState;
}

function advanceStub(steps: GameState[]): EngineApi {
  let index = 0;
  return {
    advanceUntil: () => {
      const state = steps[Math.min(index, steps.length - 1)];
      index++;
      return { ok: true as const, data: { state, reachedTarget: true, processedNodes: 1, mustCommit: false, notices: [] } };
    },
    settleAttempt: () => { throw new Error('unexpected settle'); },
    tryStart: () => { throw new Error('unexpected tryStart'); },
    applyCommand: () => { throw new Error('unexpected applyCommand'); },
  } as unknown as EngineApi;
}

test('F04 shadow micro-slice: matched hard-true, false must fail, no-progress and overshoot rejected', () => {
  const entry1 = entry('t1:gold:1', 1, '5', '5');
  const settle1 = settlement('t1:attempt:1', 1, '1', '5');
  const input = shadowState(0, '0', [], []);
  const middle = shadowState(1, '5', [entry1], [settle1]);
  const output = shadowState(2, '5', [entry1], [settle1]);
  const obsRows = [
    { kind: 'candidate', runId: 't1', side: 'OBS', domainKey: 't1.obs', event: 1, origin: 'SETTLEMENT',
      settlement: settle1, entries: [entry1], before: {}, after: {} },
  ];
  const slice = { inputState: input, target: 2, outputState: output,
    context: { mode: 'OFFLINE' as const, maxNodes: 500, hasDeadline: true, deadline: 2, hasAllowStartAtTarget: false },
    eventsBefore: 0, eventsAfter: 1 };
  const limits = { virtualMs: 28_800_000, nodes: 10_000, wallMs: 300_000, calls: 10_000 };
  const result = runShadow(advanceStub([middle, output]), { get: () => undefined, current: () => ({} as never) } as never,
    slice, obsRows, identity, limits);
  assert.equal(result.matched, true);
  assert.equal(result.settlements, 1);
  assert.equal(result.entries, 1);
  assert.equal(result.calls, 2);

  const tamperedRows = [{ ...obsRows[0], settlement: { ...settle1, xp: '9' } }];
  const falseResult = runShadow(advanceStub([middle, output]), { get: () => undefined, current: () => ({} as never) } as never,
    slice, tamperedRows, identity, limits);
  assert.equal(falseResult.matched, false, 'shadow mismatch must surface matched=false');
  assert.throws(() => assert.equal(falseResult.matched, true, 'shadow hard assertion'), /shadow hard assertion/);

  assert.throws(() => runShadow(advanceStub([input, input]), { get: () => undefined, current: () => ({} as never) } as never,
    slice, obsRows, identity, limits), /no legal progress/);

  const overshoot = shadowState(3, '5', [entry1], [settle1]);
  assert.throws(() => runShadow(advanceStub([middle, overshoot]), { get: () => undefined, current: () => ({} as never) } as never,
    slice, obsRows, identity, limits), /passed the original slice cursor/);
});

/* ---------------------------- F05 C06 search tests ---------------------------- */

function chainWords(seed: number, stream: string, count: number, from?: RngState): { words: number[]; rng: RngState } {
  let cursor: RngState = from ?? { algorithm: 'XOSHIRO128SS_V1', streams: {} };
  const words: number[] = [];
  for (let index = 0; index < count; index++) {
    const sample = randomApi.next(cursor, seed, stream);
    words.push(sample.u);
    cursor = sample.state;
  }
  return { words, rng: cursor };
}

test('F05 window search: consecutive offsets, earliest match, offset 0/1/9999 and out-of-range block', () => {
  const seed = 89;
  const { words } = chainWords(seed, STREAM_SPECIES, 10_001);
  const { words: individualWords } = chainWords(seed, STREAM_INDIVIDUAL, 3);
  // Match exactly the word at offset 2: only a consecutive slide finds it at 2 (a step-2 search would see 0,2,...).
  const found = searchStreamWindow({ algorithm: 'XOSHIRO128SS_V1', streams: {} }, seed, STREAM_SPECIES, 1,
    { wordsLeft: 200_000, wallStarted: Date.now(), wallMs: 60_000, maxOffset: 9_999 },
    window => (window[0] === words[2] ? { hit: 2 } : undefined));
  assert.equal(found.offset, 2);
  assert.deepEqual(found.words, [words[2]]);

  const found0 = searchStreamWindow({ algorithm: 'XOSHIRO128SS_V1', streams: {} }, seed, STREAM_SPECIES, 1,
    { wordsLeft: 200_000, wallStarted: Date.now(), wallMs: 60_000, maxOffset: 9_999 },
    window => (window[0] === words[0] ? { hit: 0 } : undefined));
  assert.equal(found0.offset, 0);

  const found1 = searchStreamWindow({ algorithm: 'XOSHIRO128SS_V1', streams: {} }, seed, STREAM_SPECIES, 1,
    { wordsLeft: 200_000, wallStarted: Date.now(), wallMs: 60_000, maxOffset: 9_999 },
    window => (window[0] === words[1] ? { hit: 1 } : undefined));
  assert.equal(found1.offset, 1);

  const multi = searchStreamWindow({ algorithm: 'XOSHIRO128SS_V1', streams: {} }, seed, STREAM_INDIVIDUAL, 3,
    { wordsLeft: 200_000, wallStarted: Date.now(), wallMs: 60_000, maxOffset: 9_999 },
    window => (window[0] === individualWords[0] && window[1] === individualWords[1] && window[2] === individualWords[2]
      ? { hit: true } : undefined));
  assert.equal(multi.offset, 0);
  assert.deepEqual(multi.words, [individualWords[0], individualWords[1], individualWords[2]]);

  const found9999 = searchStreamWindow({ algorithm: 'XOSHIRO128SS_V1', streams: {} }, seed, STREAM_SPECIES, 1,
    { wordsLeft: 200_000, wallStarted: Date.now(), wallMs: 60_000, maxOffset: 9_999 },
    window => (window[0] === words[9_999] ? { hit: 9999 } : undefined));
  assert.equal(found9999.offset, 9_999);

  assert.throws(() => searchStreamWindow({ algorithm: 'XOSHIRO128SS_V1', streams: {} }, seed, STREAM_SPECIES, 1,
    { wordsLeft: 200_000, wallStarted: Date.now(), wallMs: 60_000, maxOffset: 9_999 },
    window => (window[0] === words[10_000] ? { hit: 10_000 } : undefined)), C06Blocked);
  assert.throws(() => searchStreamWindow({ algorithm: 'XOSHIRO128SS_V1', streams: {} }, seed, STREAM_SPECIES, 1,
    { wordsLeft: 3, wallStarted: Date.now(), wallMs: 60_000, maxOffset: 9_999 }, () => undefined), /model-word cap/);
});

test('F05 terminalState: offset-0 absent stream stays absent and recorded words reproduce', () => {
  const seed = 89;
  const baseStreams: Record<string, [number, number, number, number]> = {};
  const probe = { startState: { rng: { algorithm: 'XOSHIRO128SS_V1', streams: baseStreams } } } as unknown as ProbeDerivation;
  const speciesChain = chainWords(seed, STREAM_SPECIES, 4);
  const individualChain = chainWords(seed, STREAM_INDIVIDUAL, 3);
  const captureChain = chainWords(seed, STREAM_CAPTURE, 5);
  const findings = {
    species: { offset: 0, word: speciesChain.words[0], populationId: 'p' },
    individual: { offset: 0, words: individualChain.words.slice(0, 3), grade: 'NORMAL', weightG: 100, colorId: 'normal' },
    capture: { offset: 0, words: captureChain.words, firstFailure: null, physicalPass: true },
    words: 9, wallMs: 0,
  };
  const built = terminalState(probe, findings);
  assert.deepEqual(Object.keys(built.rng.streams), [], 'offset-0 streams must stay absent, not become undefined entries');
  assert.equal(canonicalHash(built), canonicalHash({ rng: { algorithm: 'XOSHIRO128SS_V1', streams: {} } }));
});

test('F05 stored probe re-read: zero advancement, drift and tamper rejected', async () => {
  const fake = {
    generatedUtc: 'x', seed: 89, configFingerprint: 'wrong', personal: { offset: 0, consumed: [], chosen: 1 },
    biteAt: 0, virtualMs: 0, nodes: 0, wallMs: 0, stateHashes: { start: 's', bite: 'b' },
    startStateJson: '{}', biteStateJson: '{}', cast: {}, castHash: 'c', context: {}, distributionHash: 'd',
    endpointChecks: {}, checks: {},
  } as unknown as ProbeFacts;
  assert.throws(() => verifyStoredProbe(fake), /config fingerprint drifted/);
  const pack = (await import('../../../../../apps/simulator/if-content-p1/s2/domain.ts')).loadPack();
  const goodConfig = canonicalHash(pack.config);
  const tampered = { ...fake, configFingerprint: goodConfig };
  assert.throws(() => verifyStoredProbe(tampered), /start state does not reproduce its hash/);
});

test('F05 endpoint midpoint honours GIVEN grade order, BY_ID colour order and U53 lattice', () => {
  const grades = [{ id: 'NORMAL', weight: 0.7 }, { id: 'LARGE', weight: 0.3 }];
  // Official GRADE order puts NORMAL before LARGE, so the LARGE window starts above 0.7.
  const ordered = grades.slice().sort((a, b) => (a.id === b.id ? 0 : a.id === 'NORMAL' ? -1 : 1));
  const largeMid = 0.7 + 0.15;
  const picked = weightDraw(ordered.map(row => ({ id: row.id, weight: row.weight, value: row.id })), largeMid, 'GIVEN');
  assert.equal(picked?.id, 'LARGE');
  const colors = [{ id: 'normal', weight: 1000 }, { id: 'gold.crucian', weight: 5 }]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const goldMid = (5 / 2) / 1005;
  const colorPick = weightDraw(colors.map(row => ({ id: row.id, weight: row.weight, value: row.id })), goldMid, 'BY_ID');
  assert.equal(colorPick?.id, 'gold.crucian', 'BY_ID ordering must select gold.crucian from the first window');
  const raw = goldMid + 0.01234;
  const lattice = Math.floor(raw * 2 ** 53) / 2 ** 53;
  assert.equal(lattice * 2 ** 53, Math.trunc(lattice * 2 ** 53), 'midpoint must sit on the U53 lattice');
  assert.equal(Math.floor(0 * 2 ** 53) / 2 ** 53, 0, 'weight endpoint 0 is on the lattice');
  assert.equal((1 - 2 ** -53) * 2 ** 53, 2 ** 53 - 1, 'weight endpoint 1-2^-53 is on the lattice');
});
