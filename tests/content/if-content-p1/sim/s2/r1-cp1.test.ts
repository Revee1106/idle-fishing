import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';
import { canonicalHash, firstDifference, stableStringify } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/hash.ts';
import {
  AuditAccumulator, EvidenceWriter, auditDomain, auditDomainFromFile, forEachJsonlRow,
} from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/trace.ts';
import type { AssetsLike, CandidateRow } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/trace.ts';
import {
  assertBudgetProjection, assertWritePath, claimRun, findRepoRoot,
  ledgerTotals, parseArguments, reservationTotals, reserveUnit, superviseUnit, verifyRelease,
} from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/run.ts';
import type { LedgerEntry, ReleaseRecord } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/run.ts';
import { budgets, manifestPath, registeredManifest, unitIds, unitPlan } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/manifest.ts';
import { compareArgsPresence, compareCallRecords, comparePages, createRecordingEngine } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/pair.ts';
import type { CallRecord } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/pair.ts';
import { replaySettlements } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/replay.ts';
import { runShadow } from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/shadow.ts';
import {
  C06Blocked, SearchBudgetError, makeSearchBudget, searchStreamWindow, terminalState,
} from '../../../../../apps/simulator/if-content-p1/s2/r1/cp1/c06.ts';
import { monitor } from '../../../../../apps/simulator/if-content-p1/s2/observation.ts';
import { randomApi, STREAM_INDIVIDUAL, STREAM_SPECIES } from '@idle-fishing/game-core/random';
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
    engineCallId: 1, event, origin: settlement ? 'SETTLEMENT' : 'COMMAND', before, after, entries,
    ...(settlement === undefined ? {} : { settlement }), ...extra };
}

function confirmed(domainKey: string, afterEvent: number, through: number, state: AssetsLike,
  expected: string | null = null, extra: Record<string, unknown> = {}) {
  return { kind: 'confirmed', runId: 't1', side: 'OBS', domainKey, domainId: domainKey, epoch: 'e1',
    commitId: 'e1:commit:' + (BigInt(expected ?? '0') + 1n).toString(),
    afterEvent, through, revision: String(BigInt(expected ?? '0') + 1n), expected, assets: state, ...extra };
}

function unconfirmed(domainKey: string, afterEvent: number, through: number, kind = 'FAILED') {
  return { kind: 'unconfirmed', runId: 't1', side: 'OBS', domainKey, domainId: domainKey, epoch: 'e1',
    commitId: 'e1:rejected:' + afterEvent + ':' + through,
    afterEvent, through, result: { kind } };
}

function settlement(attemptId: string, at: number, xp: string, goldDelta: string) {
  return { attemptId, at, outcome: 'SUCCESS', xp, goldDelta, referenceBaitGold: '0' };
}

function idOf(domainKey: string) {
  return { runId: 't1', side: 'OBS', domainKey };
}

/* ------------------------------ previously accepted assertions (ported) ------------------------------ */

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
  assert.equal(audit.settlementRows, 1);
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
    { kind: 'confirmed', runId, side: 'OBS', domainKey, domainId: domainKey, epoch: 'e1', commitId: 'c1',
      afterEvent: 0, through: 0, revision: '1', expected: null, assets: start },
    { kind: 'candidate', runId, side: 'OBS', domainKey, domainId: domainKey, epoch: 'e1', engineCallId: 1, event: 1,
      origin: 'COMMAND', before: start, after, entries: [entry('gold:1', 10, '5', '5')] },
    { kind: 'confirmed', runId, side: 'OBS', domainKey, domainId: domainKey, epoch: 'e1', commitId: 'c2',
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
    { kind: 'confirmed', runId: 't1', side: 'OBS', domainKey: 'd1', domainId: 'd1', epoch: 'e1', commitId: 'c1',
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
    confirmed('d1', 0, 1, after, '1'),
  ];
  assert.throws(() => auditDomain(idOf('d1'), badAuto), /automatic sale entry requires its fish origin/);
  const badManual = [
    confirmed('d1', 0, 0, start),
    candidate('d1', 1, start, after, [
      { id: 'g1', at: 1, delta: '2', balanceAfter: '2', reason: 'SALE', autoSale: { origin: 'NEW_CATCH', fishId: 'f1' } },
    ]),
    confirmed('d1', 0, 1, after, '1'),
  ];
  assert.throws(() => auditDomain(idOf('d1'), badManual), /must not claim a fish origin/);
});

test('audit tail pending is a partial trace, UNCERTAIN freezes, interval income must close', () => {
  const start = assets('0', '0', '0', '0', '0');
  const moved = assets('5', '5', '0', '0', '0');
  const tail = [
    confirmed('d1', 0, 0, start),
    candidate('d1', 1, start, moved, [entry('g1', 1, '5', '5')]),
  ];
  assert.equal(auditDomain(idOf('d1'), tail).complete, false);

  const uncertain = [
    confirmed('d1', 0, 0, start),
    candidate('d1', 1, start, moved, [entry('g1', 1, '5', '5')]),
    unconfirmed('d1', 0, 1, 'UNCERTAIN'),
    { kind: 'confirmed', runId: 't1', side: 'OBS', domainKey: 'd1', domainId: 'd1', epoch: 'e1', commitId: 'c2',
      afterEvent: 1, through: 1, revision: '2', expected: '1', assets: moved },
  ];
  assert.throws(() => auditDomain(idOf('d1'), uncertain), /frozen/);
  assert.equal(auditDomain(idOf('d1'), uncertain.slice(0, 3)).frozen, true);

  const missingIncome = [
    confirmed('d1', 0, 0, start),
    { kind: 'confirmed', runId: 't1', side: 'OBS', domainKey: 'd1', domainId: 'd1', epoch: 'e1', commitId: 'c2',
      afterEvent: 0, through: 0, revision: '2', expected: '1', assets: moved },
  ];
  assert.throws(() => auditDomain(idOf('d1'), missingIncome), /confirmed interval incoming gold/);
});

test('budget ledger projections enforce every approved cap including C06 shared wall', () => {
  const base: LedgerEntry = {
    unit: 'E01', runId: 'cp1-e01', domains: 2, virtualMs: 1, replayVirtualMs: 1, shadowVirtualMs: 0,
    terminals: 1, replayTerminals: 1, shadowTerminals: 0, wallMs: 1_000, evidenceBytes: 10, searchWords: 0,
  };
  const totals = ledgerTotals([base, base]);
  assert.equal(totals.domains, 4);
  assert.equal(totals.terminals, 2);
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
  const replayHeavy = { ...base, terminals: 0, replayTerminals: 5_000, shadowTerminals: 5_000 };
  assertBudgetProjection([replayHeavy], { domains: 1, wallMs: 1, terminals: 1 });
  assert.deepEqual(reservationTotals([
    { ...base, kind: 'unknown-reservation', wallMs: 7, evidenceBytes: 3 },
    { ...base, wallMs: 99 },
  ]), { wallMs: 7, evidenceBytes: 3 });
});

test('registered manifest (v3) and CLI pin units, banned key, claim token and the R2 manifest file', async () => {
  const manifest = registeredManifest();
  assert.equal(manifest.stage, 'S2A_R1_CP1');
  assert.equal(manifest.manifestVersion, 3);
  assert.equal(manifest.units.length, 9);
  assert.deepEqual(unitIds, ['E01', 'E02', 'E03', 'E04', 'E05', 'E06', 'C06-probe', 'C06-overload', 'C06-legal']);
  assert.equal(manifest.budgets.realDomains, 17);
  assert.equal(manifest.history.originalManifestSha256, 'ba66ddb2a4f8e061bc88ea8e6315a6264fbca8a636eea64066f5412e680264cb');
  assert.equal(manifest.history.p1r1ManifestSha256, 'f974c4e2fead83cd2f92c9fa52b27446fce36fb22a695e3f71f3d60a217effb7');
  assert.deepEqual(manifest.history.bannedRunKeys, ['cp1-e01']);
  assert.match(manifest.codeFingerprint, /^[0-9a-f]{64}$/);
  assert.equal(unitPlan('E01').runId, 'cp1-e01-attempt2');
  assert(unitPlan('E01').argv.some(arg => arg.includes('manifest.p1-r2.json')));
  for (const unit of manifest.units) {
    const argv = unitPlan(unit.id);
    assert.equal(argv.runId, unit.id === 'E01' ? 'cp1-e01-attempt2' : 'cp1-' + unit.id.toLowerCase());
    assert.deepEqual(parseArguments(['run', '--manifest', argv.argv[2], '--case', unit.id, '--run-id', argv.runId,
      '--claim-token', '0123456789abcdef0123456789abcdef']).verb, 'run');
  }
  assert.throws(() => parseArguments(['run', '--manifest', 'x', '--case', 'E07', '--run-id', 'cp1-e07',
    '--claim-token', '0123456789abcdef0123456789abcdef']), /unauthorized/);
  assert.throws(() => parseArguments(['run', '--manifest', 'x', '--case', 'E01', '--run-id', 'cp1-e01',
    '--claim-token', '0123456789abcdef0123456789abcdef']), /unregistered run id|permanently banned/);
  assert.throws(() => parseArguments(['supervise', '--case', 'E01', '--run-id', 'cp1-e01']),
    /unregistered run id|permanently banned/);
  assert.throws(() => parseArguments(['diagnose']), /unknown subcommand/);
  // The registered file on disk equals the registration output; the historical manifest stays byte-exact.
  const registration = (await import('node:child_process')).execFileSync(process.execPath,
    [join(repoRoot, 'apps/simulator/if-content-p1/s2/r1/cp1/run.ts'), 'registration'], { cwd: repoRoot });
  const fileBytes = readFileSync(manifestPath);
  assert.equal(registration.toString('utf8'), fileBytes.toString('utf8'), 'manifest.p1-r2.json must equal the registration output');
  const oldBytes = readFileSync(join(repoRoot, 'apps/simulator/if-content-p1/s2/r1/cp1/manifest.json'));
  assert.equal((await import('node:crypto')).createHash('sha256').update(oldBytes).digest('hex'),
    'ba66ddb2a4f8e061bc88ea8e6315a6264fbca8a636eea64066f5412e680264cb',
    'historical manifest.json must keep its original bytes');
});

/* ------------------------------ F01 presence + pagination ------------------------------ */

function callRecord(fn: CallRecord['fn'], extra: Partial<CallRecord> = {}, args?: Record<string, unknown>): CallRecord {
  const baseArgs: Record<string, unknown> = {
    versionsFingerprint: 'vf',
    ...(fn === 'tryStart' ? { permit: true } : {}),
    ...(fn === 'applyCommand' ? { command: { type: 'START_FISHING' } } : {}),
    ...(fn === 'advanceUntil' ? { target: 1000, context: { mode: 'ONLINE', maxNodes: 500,
      hasDeadline: false, hasAllowStartAtTarget: false } } : {}),
    ...(fn === 'settleAttempt' ? { attemptId: 'a:attempt:1' } : {}),
    ...(args ?? {}),
  };
  return {
    seq: 1, fn, side: 'REF', inputHashBefore: 'h1', inputHashAfter: 'h1',
    args: baseArgs as unknown as CallRecord['args'],
    result: { ok: true, data: { state: 'S' } },
    ...extra,
  };
}

test('F01/R2 comparator distinguishes absent key, explicit undefined and null', () => {
  const absent = { versionsFingerprint: 'vf', target: 1, context: { mode: 'ONLINE', maxNodes: 1,
    hasDeadline: false, hasAllowStartAtTarget: false } };
  const explicitUndefined = { ...absent, command: undefined };
  const nullValue = { ...absent, command: null };
  compareArgsPresence('same-absent', absent, { ...absent }, ['command', 'permit']);
  assert.throws(() => compareArgsPresence('absent-vs-undefined', absent, explicitUndefined, ['command']),
    /command presence differs \(left=absent, right=undefined\)/);
  assert.throws(() => compareArgsPresence('undefined-vs-null', explicitUndefined, nullValue, ['command']),
    /command presence differs/);
  assert.throws(() => compareArgsPresence('null-vs-value', nullValue, { ...absent, command: { type: 'TICK' } }, ['command']),
    /command presence differs/);
  const ref = callRecord('settleAttempt');
  const withUndefined = callRecord('settleAttempt', {}, { attemptId: undefined });
  assert.throws(() => compareCallRecords('record-level presence', [ref], [{ ...withUndefined, side: 'OBS' }]),
    /attemptId presence differs/);
});

test('F01/R2 pagination comparison follows cursors and catches later-page differences', () => {
  const page = (items: string[], next?: string) => ({ ok: true, data: { items, revision: '1', total: 3,
    ...(next === undefined ? {} : { nextCursor: next }) } });
  comparePages('identical', cursor => cursor === undefined ? page(['a'], 'c1') : page(['b']),
    cursor => cursor === undefined ? page(['a'], 'c1') : page(['b']));
  assert.throws(() => comparePages('second page differs', cursor => cursor === undefined ? page(['a'], 'c1') : page(['b']),
    cursor => cursor === undefined ? page(['a'], 'c1') : page(['DIFFERENT'])), /page 1 differs/);
  assert.throws(() => comparePages('cursor differs', () => page(['a'], 'c1'), () => page(['a'], 'c2')),
    /page 0 differs|next cursor differs/);
});

/* ------------------------------ F02 write-path redirection ------------------------------ */

test('F02 write-path verification rejects junction redirection before any write', () => {
  const outer = mkdtempSync(join(repoRoot, '..', 'cp1-r2-paths-'));
  try {
    const realBase = join(outer, 'evidence');
    mkdirSync(realBase);
    const target = join(outer, 'hijack');
    mkdirSync(target);
    const runs = join(realBase, 'runs');
    let junctionCreated = false;
    try {
      symlinkSync(target, runs, 'junction');
      junctionCreated = true;
    } catch {
      junctionCreated = false;
    }
    if (junctionCreated) {
      assert.throws(() => assertWritePath(realBase, join(runs, 'unit')), /redirected \(junction\/symlink\)/);
      assert.throws(() => reserveUnit({ evidenceBase: realBase, unit: 'E02', runId: 'cp1-e02-x',
        argvTemplate: ['node'], manifestHash: 'm', codeFingerprint: 'f', token: 'a'.repeat(32) }),
      /redirected \(junction\/symlink\)/);
      assert(!existsOrNot(join(target, 'cp1-e02-x')), 'rejected reservation must not write through the junction');
    }
    assert.throws(() => assertWritePath(realBase, join(outer, 'elsewhere')), /escapes its expected root/);
  } finally {
    rmSync(outer, { recursive: true, force: true });
  }
});

function existsOrNot(path: string): boolean {
  return existsSync(path);
}

/* ------------------------------ F03 release gate + supervision ------------------------------ */

function writeRelease(evidenceBase: string, runId: string, patch: Partial<ReleaseRecord> = {}): ReleaseRecord {
  mkdirSync(join(evidenceBase, 'releases'), { recursive: true });
  const record: ReleaseRecord = {
    event: 'TEST-SYNTHETIC-EVENT-01', authorizationCommit: 'a'.repeat(40), stage: 'S2A_R1_CP1',
    runKey: runId, manifestSha256: 'm'.repeat(64), codeFingerprint: 'f'.repeat(64),
    issuedUtc: new Date().toISOString(), prerequisites: [], ...patch,
  };
  writeFileSync(join(evidenceBase, 'releases', runId + '.json'), JSON.stringify(record));
  return record;
}

test('F03 release gate rejects missing, mismatched, expired, unproven or incomplete releases', () => {
  const base = mkdtempSync(join(tmpdir(), 'cp1-r2-release-'));
  try {
    const unit = unitPlan('E02');
    const manifestSha = 'm'.repeat(64);
    const fingerprint = 'f'.repeat(64);
    const options = { evidenceBase: base, unit, manifestSha256: manifestSha, codeFingerprint: fingerprint, ledger: [] as LedgerEntry[] };
    assert.throws(() => verifyRelease(options), /no archived release/);
    writeRelease(base, unit.runId, { manifestSha256: 'x'.repeat(64) });
    assert.throws(() => verifyRelease(options), /bound to a different manifest/);
    writeRelease(base, unit.runId, { codeFingerprint: 'x'.repeat(64) });
    assert.throws(() => verifyRelease(options), /bound to a different candidate/);
    writeRelease(base, unit.runId, { runKey: 'cp1-e02-other' });
    assert.throws(() => verifyRelease(options), /run key mismatch/);
    writeRelease(base, unit.runId, { stage: 'S2A_R2' });
    assert.throws(() => verifyRelease(options), /stage mismatch/);
    writeRelease(base, unit.runId, { authorizationCommit: 'not-a-commit' });
    assert.throws(() => verifyRelease(options), /authorization commit/);
    writeRelease(base, unit.runId, { expiresUtc: '2000-01-01T00:00:00Z' });
    assert.throws(() => verifyRelease(options), /expired/);
    writeRelease(base, unit.runId, { prerequisites: ['cp1-e01-attempt2'] });
    assert.throws(() => verifyRelease(options), /prerequisite not complete/);
    const completeLedger: LedgerEntry[] = [{ unit: 'E01#final', runId: 'cp1-e01-attempt2', kind: 'correction',
      status: 'COMPLETE', domains: 0, virtualMs: 0, replayVirtualMs: 0, shadowVirtualMs: 0, terminals: 0,
      replayTerminals: 0, shadowTerminals: 0, wallMs: 0, evidenceBytes: 0, searchWords: 0 }];
    const good = verifyRelease({ ...options, ledger: completeLedger });
    assert.equal(good.runKey, unit.runId);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('F03 supervision: no release means zero directories, zero spawn, zero ledger', () => {
  const base = mkdtempSync(join(tmpdir(), 'cp1-r2-gate-'));
  try {
    let spawned = 0;
    assert.throws(() => superviseUnit('E02', {
      evidenceBase: base, manifestFile: manifestPath, skipFreeSpace: true,
      spawnWorker: () => { spawned++; return { status: 0, signal: null }; },
    }), /no archived release/);
    assert.equal(spawned, 0);
    assert(!existsOrNot(join(base, 'runs')), 'rejected start must not create the runs directory');
    assert(!existsOrNot(join(base, 'budget-ledger.jsonl')), 'rejected start must not write the ledger');
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('F03 supervision success, failure, timeout and post-summary crash stay fully accounted', async () => {
  const base = mkdtempSync(join(tmpdir(), 'cp1-r2-sup-'));
  try {
    const manifestHash = (await import('node:crypto')).createHash('sha256').update(readFileSync(manifestPath)).digest('hex');
    const fingerprint = registeredManifest().codeFingerprint;
    writeRelease(base, 'cp1-e02', { manifestSha256: manifestHash, codeFingerprint: fingerprint });
    const readLines = () => readFileSync(join(base, 'budget-ledger.jsonl'), 'utf8').split('\n').filter(Boolean)
      .map(line => JSON.parse(line) as LedgerEntry);
    // Success: the fake worker writes its summary with actual costs.
    const code = superviseUnit('E02', {
      evidenceBase: base, manifestFile: manifestPath, skipFreeSpace: true,
      spawnWorker: (unit, token) => {
        const unitDir = join(base, 'runs', unit.runId);
        assert(token.length === 32, 'spawn receives the claim token');
        writeFileSync(join(unitDir, 'summary.json'), JSON.stringify({ status: 'COMPLETE',
          resources: { virtualMs: 140_000, terminals: 4, words: 0, searchWallMs: 0 } }));
        return { status: 0, signal: null, stdout: '', stderr: '' };
      },
    });
    assert.equal(code, 0);
    let lines = readLines();
    assert.equal(lines.length, 2, 'start reservation + final correction');
    assert.equal(lines[0].kind, 'unit-start');
    assert.equal(lines[1].kind, 'correction');
    const totals = ledgerTotals(lines);
    assert.equal(totals.domains, 2, 'domains counted once');
    assert.equal(totals.virtualMs, 140_000, 'final correction replaces the worst-case virtual');
    assert.equal(totals.terminals, 4);
    assert(totals.evidenceBytes > 0, 'measured unit directory bytes are recorded');
    assert.equal(lines[1].status, 'COMPLETE');
    assert.throws(() => assertBudgetProjection(lines, { domains: 16, wallMs: 1 }), /domain cap/);
    // Failure without summary or costs: the worst case stays reserved, exactly once.
    writeRelease(base, 'cp1-e03', { manifestSha256: manifestHash, codeFingerprint: fingerprint });
    const failCode = superviseUnit('E03', {
      evidenceBase: base, manifestFile: manifestPath, skipFreeSpace: true,
      spawnWorker: (unit) => {
        const unitDir = join(base, 'runs', unit.runId);
        void unitDir;
        return { status: 1, signal: null, stdout: '', stderr: 'boom', error: Object.assign(new Error('boom')) };
      },
    });
    assert.equal(failCode, 1);
    lines = readLines();
    const e03 = lines.filter(line => line.runId === 'cp1-e03');
    assert.equal(e03.length, 2);
    const e03Totals = ledgerTotals(e03);
    assert.equal(e03Totals.domains, 2);
    assert.equal(e03Totals.virtualMs, unitPlan('E03').virtualMs * 2, 'unproven failure keeps the worst-case reserve');
    assert.equal(e03[1].status, 'FAILED');
    // Timeout with costs.json actuals: the correction uses them.
    writeRelease(base, 'cp1-e06', { manifestSha256: manifestHash, codeFingerprint: fingerprint });
    const timeoutCode = superviseUnit('E06', {
      evidenceBase: base, manifestFile: manifestPath, skipFreeSpace: true,
      spawnWorker: (unit) => {
        const unitDir = join(base, 'runs', unit.runId);
        writeFileSync(join(unitDir, 'costs.json'), JSON.stringify({ virtualMs: 30_000, terminals: 2 }));
        const error = Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' });
        return { status: null, signal: 'SIGTERM', stdout: '', stderr: '', error };
      },
    });
    assert.equal(timeoutCode, 124);
    lines = readLines();
    const e06 = lines.filter(line => line.runId === 'cp1-e06');
    assert.equal(e06[1].status, 'TIMED_OUT');
    assert.equal(ledgerTotals(e06).virtualMs, 30_000, 'actuals from costs.json replace the worst case');
    // Crash after summary (receipt failure): still exactly one final line using the summary actuals.
    writeRelease(base, 'cp1-e04', { manifestSha256: manifestHash, codeFingerprint: fingerprint });
    superviseUnit('E04', {
      evidenceBase: base, manifestFile: manifestPath, skipFreeSpace: true,
      spawnWorker: (unit) => {
        const unitDir = join(base, 'runs', unit.runId);
        writeFileSync(join(unitDir, 'summary.json'), JSON.stringify({ status: 'COMPLETE',
          resources: { virtualMs: 28_800_000, terminals: 60, words: 0, searchWallMs: 0 } }));
        return { status: 1, signal: null, stdout: '', stderr: 'post-summary crash' };
      },
    });
    lines = readLines();
    const e04 = lines.filter(line => line.runId === 'cp1-e04');
    assert.equal(e04.length, 2, 'no double accounting for post-summary failure');
    assert.equal(ledgerTotals(e04).virtualMs, 28_800_000);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('F03 reservation: fresh keys only, banned key rejected, wrong token rejected, single claim', () => {
  const base = mkdtempSync(join(tmpdir(), 'cp1-r2-reserve-'));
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
  const base = mkdtempSync(join(tmpdir(), 'cp1-r2-race-'));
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

/* ------------------------------ F04 chain: wrapper -> callback -> disk -> replay ------------------------------ */

function fakeState(marker: string, extra: Record<string, unknown> = {}): GameState {
  return { cursorMs: 0, stateRevision: '0', lastClientCommandSeq: '0', recentSettlements: [], ledger: [],
    fishing: { lastTerminalAttemptSeq: '0', phase: 'FIGHTING', pauseReason: null,
      selection: { regionId: 'region.pond', positionId: 'pos.p1', rodId: 'rod.bamboo',
        lineId: 'line.nylon', baitId: 'bait.free' },
      attempt: { id: 'fake:attempt:1', seq: '1',
        cast: { level: '1' }, work: { done: '0', required: '1', activeMs: 0, emptyMs: 0 },
        activeElapsedMs: 0, baitDebitKey: 'k', settled: false, phase: 'FIGHTING' } },
    marker, rootSeed: 89, saveEpoch: 'fe', gold: '0', totalXp: '0', level: '1',
    totalPointsGranted: '0', unspentPoints: '0',
    allocated: { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' },
    claims: [], baitStock: {}, warehouseTierId: 'wh.30', fish: {},
    stats: { counts: { goldIn: '0', goldOut: '0', fishingMs: 0, attempts: 0, baitUsed: 0 } },
    ...extra } as unknown as GameState;
}

function stubSettleFactory(): { settle: (input: GameState, attemptId: string) => unknown; calls: number } {
  const factory = { calls: 0 } as { calls: number; settle: (input: GameState, attemptId: string) => unknown };
  factory.settle = (input: GameState, attemptId: string) => {
    factory.calls++;
    const next = JSON.parse(JSON.stringify(input)) as Record<string, unknown>;
    (next as { marker: string }).marker = (input as unknown as { marker: string }).marker + '->settled' + factory.calls;
    const fishing = (next as { fishing: { lastTerminalAttemptSeq: string } }).fishing;
    fishing.lastTerminalAttemptSeq = (BigInt(fishing.lastTerminalAttemptSeq) + 1n).toString();
    return { ok: true, data: {
      state: next,
      settlement: settlement(attemptId, input.cursorMs, '0', '0'),
      mustCommit: true,
    } };
  };
  return factory;
}

test('F04/R2 chain: zero-settle run produces a checkpoint with no settlement rows and replays clean', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cp1-r2-chain0-'));
  try {
    const tracePath = join(dir, 'trace.jsonl');
    const writer = new EvidenceWriter(tracePath);
    const settleFactory = stubSettleFactory();
    const seqRef = { value: 0 };
    const obs = monitor(event => writer.write({ runId: 'r', side: 'OBS', domainKey: 'k', ...event }), {
      hashStates: true, captureSettleInput: true, callId: () => seqRef.value,
      settle: (input, attemptId) => settleFactory.settle(input as GameState, attemptId) as never,
      advance: (input) => ({ ok: true, data: { state: input as GameState, reachedTarget: true,
        processedNodes: 0, mustCommit: false, notices: [] } }),
    });
    const recorder = createRecordingEngine(obs.engine, 'OBS', 'vf', { streamAdvanceInputs: true, seqRef,
      events: () => obs.totals.candidateEvents });
    const input = fakeState('s0');
    const result = recorder.engine.advanceUntil(input, 1000, { mode: 'ONLINE', versions: {} as never,
      maxNodes: 1, allowStartAtTarget: false });
    assert(result.ok);
    assert.equal(settleFactory.calls, 0);
    assert.equal(recorder.calls.length, 1);
    writer.write({ runId: 'r', side: 'OBS', domainKey: 'k', kind: 'advance-checkpoint',
      engineCallId: recorder.calls[0].seq, inputHash: recorder.calls[0].inputHashBefore,
      inputStateJson: recorder.calls[0].inputSnapshotJson, outputHash: canonicalHash((result as never as { data: { state: GameState } }).data.state) });
    writer.close();
    const rows = await forEachJsonlRow(tracePath, () => {});
    assert.equal(rows, 1, 'zero settlements still produce the complete call evidence');
    const replay = await replaySettlements({ settleAttempt: () => { throw new Error('must not run'); } } as never,
      {} as never, { identity: { runId: 'r', side: 'OBS', domainKey: 'k' }, path: tracePath }, { wallMs: 5_000 });
    assert.equal(replay.settlements, 0);
    assert.equal(replay.checkpoints, 1);
    assert.equal(replay.matched, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('F04/R2 chain: multi-settle with intermediate state changes replays per-settlement, rejects tampering', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cp1-r2-chain2-'));
  try {
    const tracePath = join(dir, 'trace.jsonl');
    const writer = new EvidenceWriter(tracePath);
    const settleFactory = stubSettleFactory();
    const seqRef = { value: 0 };
    const obs = monitor(event => writer.write({ runId: 'r', side: 'OBS', domainKey: 'k', ...event }), {
      hashStates: true, captureSettleInput: true, callId: () => seqRef.value,
      settle: (input, attemptId) => settleFactory.settle(input as GameState, attemptId) as never,
      advance: (input, _target, _ctx, settle) => {
        // Two settlements inside one call, with a real intermediate change between them that
        // is not produced by the first settlement (a purist chain reconstruction would fail).
        const first = settle(input, 'fake:attempt:1', {} as never);
        assert(first.ok);
        const intermediate = JSON.parse(JSON.stringify((first as { data: { state: GameState } }).data.state)) as Record<string, unknown>;
        intermediate.marker = intermediate.marker + '|intermediate-wait';
        const attempt = (intermediate as { fishing: { attempt: { id: string } } }).fishing.attempt;
        attempt.id = 'fake:attempt:2';
        const second = settle(intermediate as unknown as GameState, 'fake:attempt:2', {} as never);
        assert(second.ok);
        return { ok: true, data: { state: (second as { data: { state: GameState } }).data.state,
          reachedTarget: true, processedNodes: 2, mustCommit: true, notices: [] } };
      },
    });
    const recorder = createRecordingEngine(obs.engine, 'OBS', 'vf', { streamAdvanceInputs: true, seqRef,
      events: () => obs.totals.candidateEvents });
    const input = fakeState('s0');
    const result = recorder.engine.advanceUntil(input, 1000, { mode: 'ONLINE', versions: {} as never,
      maxNodes: 1, allowStartAtTarget: false });
    assert(result.ok);
    assert.equal(settleFactory.calls, 2);
    writer.write({ runId: 'r', side: 'OBS', domainKey: 'k', kind: 'advance-checkpoint',
      engineCallId: recorder.calls[0].seq, inputHash: recorder.calls[0].inputHashBefore,
      inputStateJson: recorder.calls[0].inputSnapshotJson });
    writer.close();
    const settleFactory2 = stubSettleFactory();
    settleFactory2.calls = 0;
    const replayProduction = { settleAttempt: (state: GameState, attemptId: string) => {
      settleFactory2.calls++;
      const next = JSON.parse(JSON.stringify(state)) as Record<string, unknown>;
      next.marker = (state as unknown as { marker: string }).marker + '->settled' + settleFactory2.calls;
      const fishing = (next as { fishing: { lastTerminalAttemptSeq: string } }).fishing;
      fishing.lastTerminalAttemptSeq = (BigInt(fishing.lastTerminalAttemptSeq) + 1n).toString();
      return { ok: true, data: { state: next, settlement: settlement(attemptId, state.cursorMs, '0', '0'),
        mustCommit: true } };
    } } as never;
    const replay = await replaySettlements(replayProduction as never, {} as never,
      { identity: { runId: 'r', side: 'OBS', domainKey: 'k' }, path: tracePath }, { wallMs: 5_000 });
    assert.equal(replay.settlements, 2, 'both settlements replayed exactly once');
    // Tamper: altering a stored settlement must be rejected.
    const tampered = mkdtempSync(join(tmpdir(), 'cp1-r2-chain2t-'));
    try {
      const tamperedPath = join(tampered, 'trace.jsonl');
      const lines = readFileSync(tracePath, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line));
      for (const line of lines) {
        if (line.kind === 'candidate' && line.settlement) line.settlement.xp = '9';
      }
      writeFileSync(tamperedPath, lines.map(line => JSON.stringify(line)).join('\n') + '\n');
      await assert.rejects(replaySettlements(replayProduction as never, {} as never,
        { identity: { runId: 'r', side: 'OBS', domainKey: 'k' }, path: tamperedPath }, { wallMs: 5_000 }),
      /differs/);
      // Checkpoint 7 / settlement 6 mismatch: the settlement becomes an orphan and is rejected.
      const orphanPath = join(tampered, 'orphan.jsonl');
      const orphanLines = readFileSync(tracePath, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line));
      for (const line of orphanLines) {
        if (line.kind === 'candidate' && line.settlement) line.engineCallId = 6;
        if (line.kind === 'advance-checkpoint') line.engineCallId = 7;
      }
      writeFileSync(orphanPath, orphanLines.map(line => JSON.stringify(line)).join('\n') + '\n');
      await assert.rejects(replaySettlements(replayProduction as never, {} as never,
        { identity: { runId: 'r', side: 'OBS', domainKey: 'k' }, path: orphanPath }, { wallMs: 5_000 }),
      /orphan settlement/);
      // Missing snapshot is rejected.
      const noSnapPath = join(tampered, 'nosnap.jsonl');
      const noSnap = orphanLines.map(line => {
        if (line.kind === 'advance-checkpoint') line.engineCallId = 1;
        if (line.kind === 'candidate' && line.settlement) { line.engineCallId = 1; delete line.settleInput.snapshotJson; }
        return line;
      });
      writeFileSync(noSnapPath, noSnap.map(line => JSON.stringify(line)).join('\n') + '\n');
      await assert.rejects(replaySettlements(replayProduction as never, {} as never,
        { identity: { runId: 'r', side: 'OBS', domainKey: 'k' }, path: noSnapPath }, { wallMs: 5_000 }),
      /immutable input snapshot/);
    } finally {
      rmSync(tampered, { recursive: true, force: true });
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/* ------------------------------ F04 shadow cap ------------------------------ */

function shadowState(cursorMs: number, gold: string, ledger: unknown[], settlements: unknown[], revision = '1') {
  return { cursorMs, stateRevision: revision, gold, ledger, recentSettlements: settlements,
    fishing: { lastTerminalAttemptSeq: '0' } } as unknown as GameState;
}

function advanceStub(steps: GameState[], counter?: { calls: number }): EngineApi {
  let index = 0;
  return {
    advanceUntil: () => {
      if (counter) counter.calls++;
      const state = steps[Math.min(index, steps.length - 1)];
      index++;
      return { ok: true as const, data: { state, reachedTarget: true, processedNodes: 1, mustCommit: false, notices: [] } };
    },
    settleAttempt: () => { throw new Error('unexpected settle'); },
    tryStart: () => { throw new Error('unexpected tryStart'); },
    applyCommand: () => { throw new Error('unexpected applyCommand'); },
  } as unknown as EngineApi;
}

test('F04/R2 shadow: exactly-at-cap succeeds without extra calls; cap+1 rejected before a further call', () => {
  const settle1 = settlement('t1:attempt:1', 1, '1', '5');
  const entry1 = entry('t1:gold:1', 1, '5', '5');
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
  const counter = { calls: 0 };
  const result = runShadow(advanceStub([middle, output], counter), { get: () => undefined, current: () => ({} as never) } as never,
    slice, obsRows, identity, { virtualMs: 28_800_000, nodes: 10_000, wallMs: 300_000, calls: 2 });
  assert.equal(result.matched, true);
  assert.equal(counter.calls, 2, 'exactly at cap: two calls ran');
  const counter2 = { calls: 0 };
  const longsSlice = { ...slice, outputState: shadowState(3, '5', [entry1], [settle1]) };
  assert.throws(() => runShadow(advanceStub([middle, shadowState(2, '5', [entry1], [settle1]),
    shadowState(3, '5', [entry1], [settle1])], counter2),
    { get: () => undefined, current: () => ({} as never) } as never, longsSlice, obsRows, identity,
    { virtualMs: 28_800_000, nodes: 10_000, wallMs: 300_000, calls: 2 }), /shadow node call budget/);
  assert.equal(counter2.calls, 2, 'the third call was never made');
  const tamperedRows = [{ ...obsRows[0], settlement: { ...settle1, xp: '9' } }];
  const falseResult = runShadow(advanceStub([middle, output]), { get: () => undefined, current: () => ({} as never) } as never,
    slice, tamperedRows, identity, { virtualMs: 28_800_000, nodes: 10_000, wallMs: 300_000, calls: 10_000 });
  assert.equal(falseResult.matched, false);
  assert.throws(() => runShadow(advanceStub([input, input]), { get: () => undefined, current: () => ({} as never) } as never,
    slice, obsRows, identity, { virtualMs: 28_800_000, nodes: 10_000, wallMs: 300_000, calls: 10_000 }),
  /no legal progress/);
});

/* ------------------------------ F05 shared C06 allowance ------------------------------ */

function chainWords(seed: number, stream: string, count: number): number[] {
  let cursor: RngState = { algorithm: 'XOSHIRO128SS_V1', streams: {} };
  const words: number[] = [];
  for (let index = 0; index < count; index++) {
    const sample = randomApi.next(cursor, seed, stream);
    words.push(sample.u);
    cursor = sample.state;
  }
  return words;
}

test('F05/R2 window search shares one word/wall pool across units and keeps counts on failure', async () => {
  const seed = 89;
  const words = chainWords(seed, STREAM_SPECIES, 50);
  const fakeNow = { value: 0 };
  // Unit 1: matches at offset 3, consuming 4 words from the shared pool of 10.
  const budget = makeSearchBudget(10, 60_000, () => fakeNow.value);
  const found = searchStreamWindow({ algorithm: 'XOSHIRO128SS_V1', streams: {} }, seed, STREAM_SPECIES, 1, budget,
    window => (window[0] === words[3] ? { hit: 3 } : undefined));
  assert.equal(found.offset, 3);
  assert.equal(budget.wordsLeft, 6, 'shared pool decremented by the first unit');
  // Unit 2: a fresh stream cursor matching an absolute word index lands at that offset (here 5),
  // consuming exactly the remaining six words of the shared pool.
  const next = searchStreamWindow({ algorithm: 'XOSHIRO128SS_V1', streams: {} }, seed, STREAM_SPECIES, 1, budget,
    (window) => (window[0] === words[5] ? { hit: 5 } : undefined));
  assert.equal(next.offset, 5);
  assert.equal(budget.wordsLeft, 0, 'the shared pool is fully consumed across units');
  // Unit 3: a match at offset 4 needs 5 words but only 5 remain minus... force exhaustion before excess.
  const tight = makeSearchBudget(3, 60_000, () => fakeNow.value);
  try {
    searchStreamWindow({ algorithm: 'XOSHIRO128SS_V1', streams: {} }, seed, STREAM_SPECIES, 1, tight,
      () => undefined);
    assert.fail('expected exhaustion');
  } catch (error) {
    assert(error instanceof SearchBudgetError, 'shared word pool exhausts with a budget error');
    assert.equal((error as SearchBudgetError).consumedWords, 3, 'consumed words are preserved on failure');
    assert.equal(tight.wordsLeft, 0);
  }
  // Wall: fake clock crossing the shared wall allowance stops before more consumption.
  const wallBudget = makeSearchBudget(100, 1_000, () => fakeNow.value);
  const firstWordPool = searchStreamWindow({ algorithm: 'XOSHIRO128SS_V1', streams: {} }, seed, STREAM_SPECIES, 1,
    makeSearchBudget(100, 1_000, () => 0), window => (window[0] === words[0] ? { hit: 0 } : undefined));
  assert.equal(firstWordPool.offset, 0);
  fakeNow.value = 2_000;
  assert.throws(() => searchStreamWindow({ algorithm: 'XOSHIRO128SS_V1', streams: {} }, seed, STREAM_SPECIES, 1,
    wallBudget, () => undefined), /wall allowance/);
  const search = readFileSync(join(repoRoot,
    'apps/simulator/if-content-p1/s2/r1/cp1/c06.ts'), 'utf8');
  assert(search.includes('shared'), 'C06 searches consume from a shared allowance object');
});

test('F05/R2 terminalState: rebuild words charged to the shared allowance and offset-0 streams stay absent', () => {
  const seed = 89;
  const probe = { startState: { rng: { algorithm: 'XOSHIRO128SS_V1', streams: {} } } } as never;
  const find = (stream: string, count: number) => chainWords(seed, stream, count);
  const findings = {
    species: { offset: 0, word: find(STREAM_SPECIES, 1)[0], populationId: 'p' },
    individual: { offset: 0, words: find(STREAM_INDIVIDUAL, 3), grade: 'NORMAL', weightG: 100, colorId: 'normal' },
    capture: { offset: 0, words: [0.1, 0.2, 0.3, 0.4, 0.5], firstFailure: null, physicalPass: true },
    words: 9, wallMs: 0,
  };
  // Capture words must be the real chain; rebuild verification catches fabricated ones.
  assert.throws(() => terminalState(probe, findings as never), /rebuilt capture words mismatch/);
  const captureWords = (() => {
    let cursor: RngState = { algorithm: 'XOSHIRO128SS_V1', streams: {} };
    const out: number[] = [];
    for (let index = 0; index < 5; index++) {
      const sample = randomApi.next(cursor, seed, 'capture');
      out.push(sample.u);
      cursor = sample.state;
    }
    return out;
  })();
  const valid = { ...findings, capture: { ...findings.capture, words: captureWords } };
  const rebuilt = terminalState(probe, valid as never, { words: 9 });
  assert.equal(rebuilt.rebuildWords, 9);
  assert.deepEqual(Object.keys((rebuilt.state.rng as unknown as { streams: Record<string, unknown> }).streams), [],
    'offset-0 streams stay absent');
  assert.throws(() => terminalState(probe, valid as never, { words: 8 }),
    /allowance exhausted during offset rebuild/);
});

test('F05/R2 shared budget maker is the single pool constructor used by all C06 units', () => {
  const budget = makeSearchBudget(200_000, 60_000, () => 0);
  assert.deepEqual({ w: budget.wordsLeft, t: budget.wallMsLeft, m: budget.maxOffset },
    { w: 200_000, t: 60_000, m: 9_999 });
  const source = readFileSync(join(repoRoot, 'apps/simulator/if-content-p1/s2/r1/cp1/run.ts'), 'utf8');
  assert(source.includes('budgets.c06Search.words - priorWords'), 'units derive the remaining word allowance from the ledger');
  assert(source.includes('budgets.c06Search.wallMs - priorSearchWall'), 'units derive the remaining search wall from the ledger');
});

/* ------------------------------ F06 bounded audit ------------------------------ */

test('F06/R2 streaming audit equals the array audit on a real writer file and rejects empty/mismatched input', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cp1-r2-audit-'));
  try {
    const path = join(dir, 'trace.jsonl');
    const writer = new EvidenceWriter(path);
    const start = assets('0', '0', '0', '0', '0');
    const moved = assets('5', '5', '0', '1', '1');
    writer.write(confirmed('d1', 0, 0, start));
    writer.write(candidate('d1', 1, start, moved, [entry('g1', 1, '5', '5')], settlement('d1:attempt:1', 1, '1', '5')));
    writer.write(confirmed('d1', 0, 1, moved, '1'));
    writer.close();
    const arrayRows = readFileSync(path, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line));
    const viaArray = auditDomain(idOf('d1'), arrayRows);
    const viaStream = await auditDomainFromFile(idOf('d1'), path);
    assert.deepEqual(viaStream, viaArray);
    assert.equal(viaStream.complete, true);
    assert.equal(viaStream.lastRevision, '2');
    emptyFile: {
      const empty = join(dir, 'empty.jsonl');
      writeFileSync(empty, '');
      await assert.rejects(auditDomainFromFile(idOf('d1'), empty), /no audit rows matched/);
    }
    wrongDomain: {
      await assert.rejects(auditDomainFromFile({ runId: 't1', side: 'OBS', domainKey: 'nope' }, path),
        /no audit rows matched/);
    }
    missingCommitId: {
      const path2 = join(dir, 'nocommit.jsonl');
      const rows = readFileSync(path, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line));
      delete rows[2].commitId;
      writeFileSync(path2, rows.map(row => JSON.stringify(row)).join('\n') + '\n');
      await assert.rejects(auditDomainFromFile(idOf('d1'), path2), /require a commitId/);
    }
    truncated: {
      const path3 = join(dir, 'truncated.jsonl');
      const lines = readFileSync(path, 'utf8').split('\n').filter(Boolean);
      writeFileSync(path3, lines.slice(0, 2).join('\n') + '\n');
      const cut = await auditDomainFromFile(idOf('d1'), path3);
      assert.equal(cut.complete, false, 'a truncated final interval is a partial trace');
      assert.equal(cut.confirmedTerminals, 0);
    }
    onlyBaselineNoBusiness: {
      const path4 = join(dir, 'baseline.jsonl');
      writeFileSync(path4, JSON.stringify(confirmed('d1', 0, 0, start)) + '\n');
      const baseline = await auditDomainFromFile(idOf('d1'), path4);
      assert.equal(baseline.complete, true, 'a complete empty business stream with its confirmed baseline is valid');
      assert.equal(baseline.cashEntries, 0);
    }
    missingEpoch: {
      const path5 = join(dir, 'noepoch.jsonl');
      const rows = readFileSync(path, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line));
      delete rows[1].epoch;
      writeFileSync(path5, rows.map(row => JSON.stringify(row)).join('\n') + '\n');
      await assert.rejects(auditDomainFromFile(idOf('d1'), path5), /require an epoch identity/);
    }
    cancellations: {
      const cancelRow = { kind: 'candidate', runId: 't1', side: 'OBS', domainKey: 'd2', domainId: 'd2', epoch: 'e1',
        engineCallId: 1, event: 1, origin: 'STOP_FISHING',
        before: assets('0', '0', '0', '0', '0'), after: assets('0', '0', '0', '0', '1'), entries: [] };
      const rows = [
        confirmed('d2', 0, 0, assets('0', '0', '0', '0', '0')),
        cancelRow,
        { kind: 'confirmed', runId: 't1', side: 'OBS', domainKey: 'd2', domainId: 'd2', epoch: 'e1',
          commitId: 'e1:commit:2', afterEvent: 0, through: 1, revision: '2', expected: '1',
          assets: assets('0', '0', '0', '0', '1') },
      ];
      const audit = auditDomain(idOf('d2'), rows);
      assert.equal(audit.cancellations, 1);
      assert.equal(audit.confirmedTerminals, 0, 'cancellations never credit terminal catches');
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/* ------------------------------ accepted F05 model-order assertion (kept) ------------------------------ */

test('F05 endpoint midpoint honours GIVEN grade order, BY_ID colour order and U53 lattice', () => {
  const grades = [{ id: 'NORMAL', weight: 0.7 }, { id: 'LARGE', weight: 0.3 }];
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
