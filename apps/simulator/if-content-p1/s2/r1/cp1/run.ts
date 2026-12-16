import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statfsSync, statSync, writeFileSync,
} from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { createProductionFishingEngine } from '@idle-fishing/game-core/engine';
import type { Command, CommandReply, GameState, LoadResult, Result } from '@idle-fishing/contracts';
import { diskFiles, loadPack, memoryFiles } from '../../domain.ts';
import { Pair } from './pair.ts';
import type { AdvanceLogEntry, CallRecord, Side } from './pair.ts';
import type { Driver } from './cases.ts';
import { runCase } from './cases.ts';
import { C06Blocked, SearchBudgetError, deriveProbe, modelEndpoints, probeFacts, runTerminal, searchStreams, verifyStoredProbe } from './c06.ts';
import type { ProbeFacts, StoredProbe, StreamFindings } from './c06.ts';
import { AuditAccumulator, EvidenceWriter, forEachJsonlRow } from './trace.ts';
import type { AuditIdentity, GoldEntryLike } from './trace.ts';
import { replaySettlements } from './replay.ts';
import { runShadow, shadowSliceOf } from './shadow.ts';
import { budgets, manifestPath, readManifest, registeredManifest, unitIds, unitPlan } from './manifest.ts';
import type { UnitId, UnitPlan } from './manifest.ts';
import { canonicalHash } from './hash.ts';

const here = fileURLToPath(new URL('./', import.meta.url));

/** F02: locate the repository root by fixed markers and cross-check realpath, Git root and package identity. */
export function findRepoRoot(startDir: string): string {
  let dir = resolve(startDir);
  for (let level = 0; level < 10; level++) {
    const pkgPath = join(dir, 'package.json');
    const simMarker = join(dir, 'apps/simulator/if-content-p1/fixed.ts');
    if (existsSync(pkgPath) && existsSync(simMarker)) {
      const real = realpathSync(dir);
      assert(existsSync(join(real, '.git')), 'repo root must contain a .git entry');
      const pkg = JSON.parse(readFileSync(join(real, 'package.json'), 'utf8')) as { name?: string };
      assert.equal(pkg.name, 'idle-fishing', 'repo package identity must be idle-fishing');
      return real;
    }
    const parent = dirname(dir);
    assert.notEqual(parent, dir, 'repo root marker not found');
    dir = parent;
  }
  throw new Error('repo root marker not found');
}

export const root = findRepoRoot(here);
const evidenceRelative = join('reports', 'content', 'IF-CONTENT-P1-SIM', 'evidence', 's2-a-r1', 'cp1');
export const evidenceRoot = join(root, evidenceRelative);
export const tempRoot = join(resolve(root, '..'), 'idle-fishing-sim-tmp', 'cp1');

function isInside(parent: string, candidate: string): boolean {
  const normalizedParent = parent.toLowerCase().endsWith(sep) ? parent.toLowerCase() : parent.toLowerCase() + sep;
  return (candidate.toLowerCase() + sep).startsWith(normalizedParent);
}

/** F02: the evidence tree must be the fixed in-repo CP1 directory, never a symlinked or out-of-tree path. */
export function assertEvidenceDir(base: string): void {
  const real = realpathSync(base);
  assert.equal(real.toLowerCase(), realpathSync(evidenceRoot).toLowerCase(), 'evidence root must be the fixed CP1 evidence directory');
  assert(isInside(realpathSync(root), real), 'evidence root must stay inside the repository');
}

/** F02: the temporary domain base must be a same-drive directory outside the repository. */
export function assertTempBase(base: string): void {
  const real = realpathSync(base);
  assert(!isInside(realpathSync(root), real), 'temp root must stay outside the repository');
  assert.equal(real.slice(0, 2).toLowerCase(), realpathSync(root).slice(0, 2).toLowerCase(),
    'temp root must be on the same drive as the repository');
}

/** F02: a fresh per-run directory may not exist yet; an existing unknown one is rejected. */
export function assertFreshDirectory(path: string): void {
  assert(!existsSync(path), 'refusing to reuse an existing directory: ' + path);
}

/**
 * R2/F02: verify the ACTUAL write path layer by layer before creating or writing it:
 * every existing ancestor must realpath to its own lexical path (no junction/symlink
 * redirection), and the final path must stay inside the expected root.
 */
export function assertWritePath(expectedRoot: string, target: string): void {
  const lexicalRoot = resolve(expectedRoot);
  const lexicalTarget = resolve(target);
  assert(isInside(lexicalRoot, lexicalTarget), 'write target escapes its expected root: ' + lexicalTarget);
  let cursor = lexicalTarget;
  while (!existsSync(cursor)) {
    const parent = dirname(cursor);
    assert.notEqual(parent, cursor, 'write target has no existing ancestor');
    cursor = parent;
  }
  let probe = lexicalTarget;
  const ancestors: string[] = [];
  while (probe.length >= lexicalRoot.length) {
    ancestors.push(probe);
    if (probe === lexicalRoot) break;
    probe = dirname(probe);
  }
  for (const ancestor of ancestors) {
    if (!existsSync(ancestor)) continue;
    assert.equal(realpathSync(ancestor).toLowerCase(), ancestor.toLowerCase(),
      'write path layer is redirected (junction/symlink): ' + ancestor);
  }
}

export function sha256File(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

export type Cli =
  | { verb: 'registration' }
  | { verb: 'budget' }
  | { verb: 'validate'; path: string }
  | { verb: 'run'; path: string; case: UnitId; id: string; claimToken: string }
  | { verb: 'supervise'; case: UnitId; id: string };

export function parseArguments(args: string[]): Cli {
  const [verb, ...options] = args;
  assert(['registration', 'validate', 'run', 'supervise', 'budget'].includes(verb), 'unknown subcommand');
  assert.equal(options.length % 2, 0, 'expected option and value pairs');
  const parsed = new Map<string, string>();
  for (let index = 0; index < options.length; index += 2) {
    const name = options[index];
    assert(!parsed.has(name), 'duplicate option ' + name);
    assert(options[index + 1] && !options[index + 1].startsWith('--'), 'empty option');
    parsed.set(name, options[index + 1]);
  }
  const only = (names: string[]) => {
    assert.deepEqual([...parsed.keys()].sort(), names.sort(), 'invalid options');
  };
  if (verb === 'registration' || verb === 'budget') {
    only([]);
    return { verb: verb as 'registration' | 'budget' };
  }
  if (verb === 'validate') {
    only(['--manifest']);
    return { verb: 'validate', path: parsed.get('--manifest')! };
  }
  if (verb === 'run') {
    only(['--manifest', '--case', '--run-id', '--claim-token']);
    const name = parsed.get('--case')! as UnitId;
    assert(unitIds.includes(name), 'unauthorized CP1 unit');
    const runId = parsed.get('--run-id')!;
    assert.equal(runId, unitPlan(name).runId, 'unregistered run id');
    assert.notEqual(runId, 'cp1-e01', 'run key cp1-e01 is permanently banned');
    const token = parsed.get('--claim-token')!;
    assert.match(token, /^[0-9a-f]{32}$/, 'invalid claim token');
    return { verb: 'run', path: parsed.get('--manifest')!, case: name, id: runId, claimToken: token };
  }
  only(['--case', '--run-id']);
  const name = parsed.get('--case')! as UnitId;
  assert(unitIds.includes(name), 'unauthorized CP1 unit');
  assert.equal(parsed.get('--run-id')!, unitPlan(name).runId, 'unregistered run id');
  assert.notEqual(parsed.get('--run-id')!, 'cp1-e01', 'run key cp1-e01 is permanently banned');
  return { verb: 'supervise', case: name, id: unitPlan(name).runId };
}

function assertRegisteredPath(path: string): void {
  assert.equal(realpathSync(path).toLowerCase(), realpathSync(manifestPath).toLowerCase(),
    'only the P1-R2 manifest may be launched (historical manifests are for read-only comparison)');
}

export interface LedgerEntry {
  unit: string;
  runId: string;
  kind?: 'unit' | 'unit-start' | 'correction' | 'unknown-reservation';
  status?: string;
  note?: string;
  domains: number;
  virtualMs: number;
  replayVirtualMs: number;
  shadowVirtualMs: number;
  terminals: number;
  replayTerminals: number;
  shadowTerminals: number;
  wallMs: number;
  evidenceBytes: number;
  searchWords: number;
  searchWallMs?: number;
}

function ledgerPath(evidenceBase: string): string {
  return join(evidenceBase, 'budget-ledger.jsonl');
}

export function readLedger(evidenceBase: string = evidenceRoot): LedgerEntry[] {
  const path = ledgerPath(evidenceBase);
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line) as LedgerEntry);
}

export function ledgerTotals(entries: readonly LedgerEntry[]) {
  return entries.reduce((sum, entry) => ({
    domains: sum.domains + entry.domains,
    virtualMs: sum.virtualMs + entry.virtualMs,
    replayVirtualMs: sum.replayVirtualMs + entry.replayVirtualMs,
    shadowVirtualMs: sum.shadowVirtualMs + entry.shadowVirtualMs,
    terminals: sum.terminals + entry.terminals,
    replayTerminals: sum.replayTerminals + entry.replayTerminals,
    shadowTerminals: sum.shadowTerminals + entry.shadowTerminals,
    wallMs: sum.wallMs + entry.wallMs,
    evidenceBytes: sum.evidenceBytes + entry.evidenceBytes,
    searchWords: sum.searchWords + entry.searchWords,
    searchWallMs: sum.searchWallMs + (entry.searchWallMs ?? 0),
  }), {
    domains: 0, virtualMs: 0, replayVirtualMs: 0, shadowVirtualMs: 0, terminals: 0,
    replayTerminals: 0, shadowTerminals: 0, wallMs: 0, evidenceBytes: 0, searchWords: 0, searchWallMs: 0,
  });
}

/** R2: unknown-duration reservations counted in the consumed totals; shown separately for review. */
export function reservationTotals(entries: readonly LedgerEntry[]) {
  return entries.reduce((sum, entry) => entry.kind === 'unknown-reservation'
    ? { wallMs: sum.wallMs + entry.wallMs, evidenceBytes: sum.evidenceBytes + entry.evidenceBytes }
    : sum, { wallMs: 0, evidenceBytes: 0 });
}

export interface BudgetProjection {
  domains: number;
  virtualMs?: number;
  terminals?: number;
  wallMs: number;
  evidenceBytes?: number;
  searchWords?: number;
}

export function assertBudgetProjection(prior: readonly LedgerEntry[], plan: BudgetProjection): void {
  const totals = ledgerTotals(prior);
  assert(totals.domains + plan.domains <= budgets.realDomains, 'BUDGET: real domain cap would be exceeded');
  assert(totals.virtualMs + (plan.virtualMs ?? 0) <= budgets.virtualMs, 'BUDGET: natural virtual time cap would be exceeded');
  assert(totals.wallMs + plan.wallMs <= budgets.wallMs, 'BUDGET: wall cap would be exceeded');
  assert(totals.terminals + (plan.terminals ?? 0) <= budgets.terminals,
    'BUDGET: natural terminal cap would be exceeded');
  assert(totals.evidenceBytes + (plan.evidenceBytes ?? 0) <= budgets.evidenceBytes, 'BUDGET: evidence byte cap would be exceeded');
  if (plan.searchWords !== undefined) {
    assert(totals.searchWords + plan.searchWords <= budgets.c06Search.words, 'BUDGET: C06 model-word cap would be exceeded');
  }
}

function checkFreeSpace(): number {
  const stats = statfsSync(resolve(root));
  const free = Number(stats.bavail) * Number(stats.bsize);
  assert(free >= 2 * 1024 * 1024 * 1024, 'BUDGET: E: drive must keep at least 2 GiB free');
  return free;
}

function makeGuard(limits: { virtualMs: number; terminals: number; wallMs: number },
  snapshot: () => { virtualMs: number; terminals: number; bytes: number }, priorEvidenceBytes: number) {
  const start = performance.now();
  return () => {
    const wall = performance.now() - start;
    assert(wall <= limits.wallMs, 'BUDGET_EXCEEDED: unit wall ' + Math.round(wall));
    const state = snapshot();
    assert(state.virtualMs <= limits.virtualMs, 'BUDGET_EXCEEDED: virtual time ' + state.virtualMs);
    assert(state.terminals <= limits.terminals, 'BUDGET_EXCEEDED: terminals ' + state.terminals);
    assert(priorEvidenceBytes + state.bytes <= budgets.evidenceBytes, 'BUDGET_EXCEEDED: evidence bytes');
    assert(process.resourceUsage().maxRSS * 1024 <= budgets.rssBytes, 'BUDGET_EXCEEDED: RSS sample threshold');
  };
}

function validLoad(result: LoadResult): Extract<LoadResult, { kind: 'VALID' }> {
  assert.equal(result.kind, 'VALID', 'load must be VALID');
  return result as Extract<LoadResult, { kind: 'VALID' }>;
}

function pairDriver(pair: Pair, guard: () => void): Driver {
  const run = async <T>(task: () => Promise<T>): Promise<T> => {
    const result = await task();
    guard();
    return result;
  };
  return {
    get read() { return pair.read; },
    get pack() { return pair.pack; },
    prime: state => run(() => pair.prime(state)),
    clockTo(ms) { pair.clockTo(ms); guard(); },
    initialize: () => run(() => pair.initialize()),
    dispatch: (command: Command) => run(() => pair.dispatch(command)),
    tick: () => run(() => pair.tick()),
    onHide: () => run(() => pair.onHide()),
    onShow: () => run(() => pair.onShow()),
    reopen: () => run(() => pair.reopen()),
    failNext() { pair.failNext(); },
    load: () => run(() => pair.load()),
  };
}

export interface Reservation {
  unit: string;
  runId: string;
  argvTemplate: string[];
  manifestHash: string;
  codeFingerprint: string;
  token: string;
  startedUtc: string;
}

/**
 * F03: atomic single-owner reservation. The unit directory is created with a
 * non-recursive mkdir (the atomic gate) and the reservation file is exclusive.
 * Returns the unit directory; throws on any pre-existing state or concurrent claim.
 */
export function reserveUnit(options: { evidenceBase: string; unit: string; runId: string; argvTemplate: string[];
  manifestHash: string; codeFingerprint: string; token: string }): { unitDir: string; reservation: Reservation } {
  assert.match(options.runId, /^cp1-[a-z0-9-]+$/);
  assert.notEqual(options.runId, 'cp1-e01', 'run key cp1-e01 is permanently banned');
  const runsDir = join(options.evidenceBase, 'runs');
  mkdirSync(runsDir, { recursive: true });
  assertWritePath(options.evidenceBase, runsDir);
  const unitDir = join(runsDir, options.runId);
  assertWritePath(options.evidenceBase, unitDir);
  mkdirSync(unitDir); // atomic: EEXIST throws, so two concurrent claimants cannot both win
  const reservation: Reservation = {
    unit: options.unit, runId: options.runId, argvTemplate: options.argvTemplate,
    manifestHash: options.manifestHash, codeFingerprint: options.codeFingerprint,
    token: options.token, startedUtc: new Date().toISOString(),
  };
  writeFileSync(join(unitDir, 'reserved.json'), JSON.stringify(reservation) + '\n', { flag: 'wx' });
  return { unitDir, reservation };
}

/** F03: the worker may only run under a live single-claim reservation created by its supervisor. */
export function claimRun(unitDir: string, expected: { unit: string; runId: string; manifestHash: string;
  codeFingerprint: string; token: string }): Reservation {
  const reservationPath = join(unitDir, 'reserved.json');
  assert(existsSync(reservationPath), 'run rejected: no supervisor reservation for this key');
  const reservation = JSON.parse(readFileSync(reservationPath, 'utf8')) as Reservation;
  assert.equal(reservation.unit, expected.unit, 'run rejected: reservation unit mismatch');
  assert.equal(reservation.runId, expected.runId, 'run rejected: reservation run id mismatch');
  assert.equal(reservation.manifestHash, expected.manifestHash, 'run rejected: reservation manifest mismatch');
  assert.equal(reservation.codeFingerprint, expected.codeFingerprint, 'run rejected: reservation fingerprint mismatch');
  assert.equal(reservation.token, expected.token, 'run rejected: claim token mismatch');
  writeFileSync(join(unitDir, 'claimed.json'), JSON.stringify({
    tokenSha256: createHash('sha256').update(expected.token).digest('hex'), claimedUtc: new Date().toISOString(),
  }) + '\n', { flag: 'wx' }); // single consumption; a second run on the same reservation fails here
  return reservation;
}

export interface ReleaseRecord {
  event: string;
  authorizationCommit: string;
  candidateCommit?: string;
  stage: string;
  runKey: string;
  manifestSha256: string;
  codeFingerprint: string;
  issuedUtc: string;
  expiresUtc?: string;
  prerequisites: string[];
}

export function releasePathFor(evidenceBase: string, runId: string): string {
  return join(evidenceBase, 'releases', runId + '.json');
}

/**
 * R2/F03: the real start gate. A unit may start only with an ARCHIVED release record that binds
 * this stage, this exact manifest byte identity, this exact candidate fingerprint, this run key,
 * a valid authorization commit and event, unexpired validity, and completed prerequisites in the
 * ledger. There is no boolean override; the record itself cannot self-expand scope.
 */
export function verifyRelease(options: { evidenceBase: string; unit: UnitPlan; manifestSha256: string;
  codeFingerprint: string; ledger: readonly LedgerEntry[]; now?: Date }): ReleaseRecord {
  const path = releasePathFor(options.evidenceBase, options.unit.runId);
  assert(existsSync(path), 'RELEASE: no archived release record for run key ' + options.unit.runId);
  const release = JSON.parse(readFileSync(path, 'utf8')) as ReleaseRecord;
  assert.equal(release.stage, 'S2A_R1_CP1', 'RELEASE: release stage mismatch');
  assert.equal(release.runKey, options.unit.runId, 'RELEASE: release run key mismatch');
  assert.notEqual(release.runKey, 'cp1-e01', 'RELEASE: banned run key in release record');
  assert.equal(release.manifestSha256, options.manifestSha256, 'RELEASE: release is bound to a different manifest');
  assert.equal(release.codeFingerprint, options.codeFingerprint, 'RELEASE: release is bound to a different candidate');
  assert.equal(typeof release.event, 'string', 'RELEASE: release has no authorization event');
  assert(release.event.length > 8, 'RELEASE: release event id is too short');
  assert.match(String(release.authorizationCommit), /^[0-9a-f]{40}$/, 'RELEASE: release has no authorization commit');
  assert(!Number.isNaN(Date.parse(release.issuedUtc)), 'RELEASE: release issuedUtc is invalid');
  if (release.expiresUtc !== undefined) {
    assert(!Number.isNaN(Date.parse(release.expiresUtc)), 'RELEASE: release expiresUtc is invalid');
    assert((options.now ?? new Date()).getTime() < Date.parse(release.expiresUtc), 'RELEASE: release has expired');
  }
  assert(Array.isArray(release.prerequisites), 'RELEASE: release prerequisites missing');
  for (const prerequisite of release.prerequisites) {
    const done = options.ledger.some(entry => entry.runId === prerequisite && entry.status === 'COMPLETE');
    assert(done, 'RELEASE: prerequisite not complete: ' + prerequisite);
  }
  return release;
}

interface UnitCosts {
  virtualMs?: number;
  terminals?: number;
  words?: number;
  searchWallMs?: number;
}

function readCosts(unitDir: string): UnitCosts | undefined {
  const path = join(unitDir, 'costs.json');
  if (!existsSync(path)) return undefined;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as UnitCosts;
  } catch {
    return undefined;
  }
}

function dirBytes(unitDir: string): number {
  return readdirSync(unitDir).reduce((sum, name) => {
    try {
      const stat = statSync(join(unitDir, name));
      return stat.isFile() ? sum + stat.size : sum;
    } catch {
      return sum;
    }
  }, 0);
}

function writeUnitSums(unitDir: string): void {
  const lines: string[] = [];
  for (const name of readdirSync(unitDir).sort()) {
    const path = join(unitDir, name);
    try {
      if (!statSync(path).isFile()) continue;
    } catch {
      continue;
    }
    if (name === 'SHA256SUMS') continue;
    lines.push(sha256File(path) + '  ' + name);
  }
  writeFileSync(join(unitDir, 'SHA256SUMS'), lines.join('\n') + '\n');
}

export function ledgerHasRun(entries: readonly LedgerEntry[], runId: string): boolean {
  return entries.some(entry => entry.runId === runId && (entry.kind ?? 'unit') === 'unit-start');
}

export interface SuperviseDeps {
  evidenceBase?: string;
  manifestFile?: string;
  spawnWorker?: (unit: UnitPlan, token: string) => {
    status: number | null; signal: string | null; error?: Error; stdout?: string; stderr?: string; pid?: number;
  };
  now?: () => number;
  skipFreeSpace?: boolean;
}

/**
 * F03/R2: pre-release-gated supervision. Release verification happens BEFORE any directory
 * creation, reservation or spawn. Ledger accounting is supervise-driven: a worst-case start
 * reservation is appended before spawn and a final correction line after, so every failure
 * window (crash between summary and ledger, timeout, interrupt, receipt failure) stays trackable.
 */
export function superviseUnit(unitId: UnitId, deps: SuperviseDeps = {}): number {
  const evidenceBase = deps.evidenceBase ?? evidenceRoot;
  const manifestFile = deps.manifestFile ?? manifestPath;
  const now = deps.now ?? (() => Date.now());
  const unit = unitPlan(unitId);
  readManifest(manifestFile);
  assert.notEqual(unit.runId, 'cp1-e01', 'run key cp1-e01 is permanently banned');
  const manifestHash = sha256File(manifestFile);
  const codeFingerprint = registeredManifest().codeFingerprint;
  const prior = readLedger(evidenceBase);
  verifyRelease({ evidenceBase, unit, manifestSha256: manifestHash, codeFingerprint, ledger: prior,
    now: new Date(now()) });
  assert(!ledgerHasRun(prior, unit.runId), 'run rejected: ledger already has this run key');
  const runsDir = join(evidenceBase, 'runs');
  const unitDir = join(runsDir, unit.runId);
  assertFreshDirectory(unitDir);
  assertFreshDirectory(join(tempRoot, unit.runId));
  if (!deps.skipFreeSpace) checkFreeSpace();
  assertBudgetProjection(prior, {
    domains: unit.domains,
    virtualMs: unit.virtualMs * unit.domains,
    terminals: unit.terminals * unit.domains,
    wallMs: unit.wallMs,
  });
  const token = randomBytes(16).toString('hex');
  const { unitDir: created } = reserveUnit({
    evidenceBase, unit: unit.id, runId: unit.runId, argvTemplate: unit.argv,
    manifestHash, codeFingerprint, token,
  });
  assert.equal(created, unitDir);
  appendLedgerLine(evidenceBase, {
    unit: unit.id + '#start', runId: unit.runId, kind: 'unit-start', status: 'RESERVED',
    domains: unit.domains, virtualMs: unit.virtualMs * unit.domains, replayVirtualMs: 0, shadowVirtualMs: 0,
    terminals: unit.terminals * unit.domains, replayTerminals: 0, shadowTerminals: 0,
    wallMs: unit.wallMs, evidenceBytes: 0, searchWords: 0, searchWallMs: 0,
    note: 'worst-case start reservation; the #final correction line replaces it with actuals',
  });
  const started = now();
  let result: ReturnType<NonNullable<SuperviseDeps['spawnWorker']>>;
  if (deps.spawnWorker) {
    result = deps.spawnWorker(unit, token);
  } else {
    const child = spawnSync(process.execPath, [join(here, 'run.ts'), 'run', '--manifest', manifestFile,
      '--case', unit.id, '--run-id', unit.runId, '--claim-token', token], {
      cwd: root, encoding: 'utf8', timeout: unit.wallMs, maxBuffer: 64 * 1024 * 1024,
    });
    result = {
      status: child.status, signal: child.signal,
      ...(child.error === undefined ? {} : { error: child.error }),
      stdout: child.stdout ?? '', stderr: child.stderr ?? '',
      ...(child.pid === undefined ? {} : { pid: child.pid }),
    };
  }
  const elapsed = now() - started;
  const timedOut = Boolean(result.error && (result.error as NodeJS.ErrnoException).code === 'ETIMEDOUT');
  if (timedOut && result.pid) {
    spawnSync('taskkill', ['/PID', String(result.pid), '/T', '/F'], { encoding: 'utf8', timeout: 15_000 });
  }
  writeFileSync(join(unitDir, 'supervisor.json'), JSON.stringify({
    unit: unit.id, runId: unit.runId, superviseArgv: unit.superviseArgv, workerArgvTemplate: unit.argv,
    startedUtc: new Date().toISOString(), elapsedMs: elapsed,
    exit: result.status, signal: result.signal, timedOut, error: result.error?.message,
    stdoutSha256: createHash('sha256').update(result.stdout ?? '').digest('hex'),
    stderrSha256: createHash('sha256').update(result.stderr ?? '').digest('hex'),
  }, null, 2) + '\n', { flag: 'wx' });
  writeFileSync(join(unitDir, 'worker.stdout'), result.stdout ?? '', { flag: 'wx' });
  writeFileSync(join(unitDir, 'worker.stderr'), result.stderr ?? '', { flag: 'wx' });
  const failed = timedOut || result.status !== 0;
  const summaryPath = join(unitDir, 'summary.json');
  const summary = existsSync(summaryPath)
    ? JSON.parse(readFileSync(summaryPath, 'utf8')) as { status?: string; resources?: UnitCosts & Record<string, unknown> }
    : undefined;
  if (failed) {
    writeFileSync(join(unitDir, 'failure.json'), JSON.stringify({
      unit: unit.id, runId: unit.runId, status: timedOut ? 'TIMED_OUT' : 'FAILED',
      exit: result.status, signal: result.signal, elapsedMs: elapsed,
      note: 'accounting below uses the worker costs.json actuals when present, else the worst-case reservation',
    }, null, 2) + '\n', { flag: 'wx' });
  }
  writeUnitSums(unitDir);
  const actual = summary?.resources ?? readCosts(unitDir);
  const actualVirtual = typeof actual?.virtualMs === 'number' ? actual.virtualMs : unit.virtualMs * unit.domains;
  const actualTerminals = typeof actual?.terminals === 'number' ? actual.terminals : unit.terminals * unit.domains;
  const actualWords = typeof actual?.words === 'number' ? actual.words : 0;
  const actualSearchWall = typeof actual?.searchWallMs === 'number' ? actual.searchWallMs : 0;
  const status = failed ? (timedOut ? 'TIMED_OUT' : 'FAILED') : 'COMPLETE';
  appendLedgerLine(evidenceBase, {
    unit: unit.id + '#final', runId: unit.runId, kind: 'correction',
    status,
    domains: 0,
    virtualMs: actualVirtual - unit.virtualMs * unit.domains,
    replayVirtualMs: 0,
    shadowVirtualMs: 0,
    terminals: actualTerminals - unit.terminals * unit.domains,
    replayTerminals: 0, shadowTerminals: 0,
    wallMs: elapsed - unit.wallMs,
    evidenceBytes: dirBytes(unitDir),
    searchWords: actualWords,
    searchWallMs: actualSearchWall,
    note: 'final accounting: deltas relative to the #start reservation of this run key; evidenceBytes is the measured unit directory total (includes logs, summary, indexes and disk evidence); status=' + status,
  });
  return timedOut ? 124 : (result.status ?? 1);
}

function appendLedgerLine(evidenceBase: string, entry: LedgerEntry): void {
  mkdirSync(evidenceBase, { recursive: true });
  appendFileSync(ledgerPath(evidenceBase), JSON.stringify(entry) + '\n');
}

async function runPairUnit(unit: UnitPlan, manifestHash: string): Promise<Record<string, unknown>> {
  const unitDir = join(evidenceRoot, 'runs', unit.runId);
  assert(existsSync(unitDir), 'run rejected: supervisor must create the unit directory first');
  assertEvidenceDir(evidenceRoot);
  checkFreeSpace();
  const priorEvidence = ledgerTotals(readLedger()).evidenceBytes;
  const shared = { remaining: budgets.evidenceBytes - priorEvidence - 65_536 }; // reserve closing space
  assert(shared.remaining > 0, 'BUDGET_EXCEEDED: no shared evidence budget left');
  const obsWriter = new EvidenceWriter(join(unitDir, 'obs-trace.jsonl'), { shared });
  const digestWriter = new EvidenceWriter(join(unitDir, 'pair-digest.jsonl'), { shared });
  const domainKey = unit.runId + '.obs';
  const identity: AuditIdentity = { runId: unit.runId, side: 'OBS', domainKey };
  const obsPath = join(unitDir, 'obs-trace.jsonl');
  const obsWrite = (event: object) => obsWriter.write({ unit: unit.id, runId: unit.runId, side: 'OBS',
    domainKey, ...event });
  const sideWrite = (side: string) => (event: object) => digestWriter.write({ unit: unit.id, runId: unit.runId, side, ...event });
  let refFiles;
  let obsFiles;
  let closeRef: (() => Promise<void>) | undefined;
  let closeObs: (() => Promise<void>) | undefined;
  let tempBase: string | undefined;
  const progress = { refCursor: 0, obsCursor: 0, refTerminals: 0, obsTerminals: 0 };
  const costsPath = join(unitDir, 'costs.json');
  const writeCosts = (extra: Record<string, unknown> = {}) => {
    try {
      writeFileSync(costsPath, JSON.stringify({
        virtualMs: progress.refCursor + progress.obsCursor,
        terminals: progress.refTerminals + progress.obsTerminals,
        words: 0, searchWallMs: 0, ...extra,
      }) + '\n');
    } catch {
      // costs.json is best-effort bookkeeping; its absence falls back to the worst-case reservation
    }
  };
  try {
    if (unit.kind === 'disk') {
      mkdirSync(tempRoot, { recursive: true });
      assertTempBase(tempRoot);
      tempBase = join(tempRoot, unit.runId);
      assertFreshDirectory(tempBase);
      assertWritePath(tempRoot, tempBase);
      mkdirSync(tempBase, { recursive: true });
      mkdirSync(join(tempBase, 'ref'));
      mkdirSync(join(tempBase, 'obs'));
      const refDisk = await diskFiles(sideWrite('REF'), join(tempBase, 'ref'));
      const obsDisk = await diskFiles(sideWrite('OBS'), join(tempBase, 'obs'));
      refFiles = refDisk.files;
      obsFiles = obsDisk.files;
      closeRef = refDisk.close;
      closeObs = obsDisk.close;
    } else {
      refFiles = memoryFiles();
      obsFiles = memoryFiles();
    }
    const obsSeqRef = { value: 0 };
    const pair = new Pair({
      caseId: unit.id, seed: 89, refFiles, obsFiles, obsWrite,
      retainRefAdvanceStates: unit.id === 'E04' || unit.id === 'E05',
      obsSeqRef,
      obsEngineCallId: () => obsSeqRef.value,
      onCall(side: Side, call: CallRecord) {
        if (side !== 'OBS' || call.fn !== 'advanceUntil' || !call.result.ok) return;
        const data = call.result.data as { state: GameState; processedNodes: number; reachedTarget: boolean; mustCommit: boolean };
        assert(call.inputSnapshotJson, 'advance call did not stream its input state');
        obsWrite({
          kind: 'advance-checkpoint', engineCallId: call.seq, mode: call.args.context?.mode,
          target: call.args.target, inputHash: call.inputHashBefore,
          inputStateJson: call.inputSnapshotJson, outputHash: canonicalHash(data.state), to: data.state.cursorMs,
          reachedTarget: data.reachedTarget, processedNodes: data.processedNodes, mustCommit: data.mustCommit,
        });
      },
      onCommand(event) {
        obsWrite({ kind: 'command', envelope: event.envelope, reply: event.reply });
      },
    });
    const guard = makeGuard(
      { virtualMs: unit.virtualMs * 2, terminals: unit.terminals * 2, wallMs: unit.wallMs },
      () => {
        progress.refCursor = pair.ref.clock.wallNowMs();
        progress.obsCursor = pair.obs.clock.wallNowMs();
        progress.obsTerminals = pair.observerTotals?.terminals ?? 0;
        return { virtualMs: progress.refCursor + progress.obsCursor, terminals: progress.obsTerminals * 2,
          bytes: obsWriter.bytes + digestWriter.bytes };
      },
      priorEvidence);
    const driver = pairDriver(pair, guard);
    const wallStart = performance.now();
    const caseOutcome = await runCase(unit.id as 'E01' | 'E02' | 'E03' | 'E04' | 'E05' | 'E06', driver);
    validLoad(await pair.load());
    guard();
    const refFinal = validLoad(await pair.ref.repo.load());
    const obsFinal = validLoad(await pair.obs.repo.load());
    const refState = refFinal.state as GameState;
    const obsState = obsFinal.state as GameState;
    assert(canonicalHash(refState) === canonicalHash(obsState), 'final confirmed states must be identical');
    progress.refCursor = refState.cursorMs;
    progress.obsCursor = obsState.cursorMs;
    progress.refTerminals = Number(refState.fishing.lastTerminalAttemptSeq);
    progress.obsTerminals = Number(obsState.fishing.lastTerminalAttemptSeq);
    const obsClose = obsWriter.close();
    // Independent audit and settlement replay stream the closed disk trace; disk domains are
    // NOT removed until both complete.
    const audit = new AuditAccumulator(identity);
    await forEachJsonlRow(obsPath, row => audit.feed(row));
    const auditSummary = audit.finish();
    assert.equal(auditSummary.complete, true, 'independent audit left undecided candidate rows (partial trace)');
    assert.equal(auditSummary.frozen, false, 'independent audit saw an UNCERTAIN freeze in a COMPLETE unit');
    assert.equal(auditSummary.confirmedIntervals, Number(refFinal.revision),
      'audit confirmed-commit count does not match the final physical revision');
    assert.equal(auditSummary.confirmedTerminals, Number(refState.fishing.lastTerminalAttemptSeq),
      'audit confirmed terminals do not match the final terminal watermark');
    assert.equal(auditSummary.lastRevision, String(refFinal.revision), 'audit last revision mismatch');
    assert(auditSummary.finalAssets, 'audit final assets missing');
    assert.equal(String(auditSummary.finalAssets!.gold), refState.gold, 'audit final gold differs from final load');
    assert.equal(String(auditSummary.finalAssets!.xp), refState.totalXp, 'audit final XP differs from final load');
    const production = createProductionFishingEngine();
    const replay = await replaySettlements(production, pair.pack.resolver, { identity, path: obsPath }, { wallMs: 300_000 });
    assert.equal(replay.settlements, auditSummary.settlementRows,
      'settlement replay count does not equal the observed settlement rows');
    // R2: same-call REF cash windows vs OBS rows, order-sensitive.
    const obsCashByCall = new Map<number, GoldEntryLike[]>();
    let obsCandidateRows: Record<string, unknown>[] | undefined = unit.id === 'E04' ? [] : undefined;
    await forEachJsonlRow(obsPath, row => {
      if (row.kind === 'candidate' && typeof row.engineCallId === 'number') {
        const list = obsCashByCall.get(row.engineCallId) ?? [];
        list.push(...((row.entries as GoldEntryLike[] | undefined) ?? []));
        obsCashByCall.set(row.engineCallId, list);
        obsCandidateRows?.push(row);
      }
    });
    let cashChecked = 0;
    let cashLost = 0;
    for (const entry of pair.ref.advanceLog) {
      if (!entry.cash) continue;
      if (!entry.cash.recoverable) {
        cashLost++;
        continue;
      }
      assertSameCash(entry.seq, entry.cash.entries, obsCashByCall.get(entry.seq) ?? []);
      cashChecked++;
    }
    let shadow: Record<string, unknown> | undefined;
    let sliceEvidence: Record<string, unknown> | undefined;
    if (unit.id === 'E04') {
      const sliceEntry = pair.ref.advanceLog.find(item => item.deltaTerminals > 50 && item.inputState && item.outputState);
      assert(sliceEntry, 'E04 produced no single real offline slice above fifty terminals');
      const obsSeq = pair.obs.advanceLog.find(item => item.seq === sliceEntry.seq);
      assert(obsSeq && obsSeq.eventsBefore !== undefined && obsSeq.eventsAfter !== undefined,
        'E04 slice OBS event counters missing');
      const retained = retainedNewTerminals(sliceEntry.inputState as GameState, sliceEntry.outputState as GameState);
      assert(sliceEntry.deltaTerminals > retained, 'E04 old-terminal-diff RED witness missing');
      const shadowResult = runShadow(production, pair.pack.resolver,
        shadowSliceOf({ ...sliceEntry, eventsBefore: obsSeq.eventsBefore, eventsAfter: obsSeq.eventsAfter }),
        obsCandidateRows as Record<string, unknown>[], identity, {
          virtualMs: budgets.shadow.virtualMs, nodes: budgets.shadow.nodes, wallMs: 300_000, calls: budgets.shadow.nodes,
        });
      sliceEvidence = {
        sliceDelta: sliceEntry.deltaTerminals, retainedNewTerminals: retained,
        eventsBefore: obsSeq.eventsBefore, eventsAfter: obsSeq.eventsAfter,
        shadowSettlements: shadowResult.settlements, shadowEntries: shadowResult.entries,
        shadowNodes: shadowResult.nodes, shadowCalls: shadowResult.calls, shadowMatched: shadowResult.matched,
      };
      assert.equal(shadowResult.matched, true, 'E04 shadow micro-slice did not match: ' + JSON.stringify(shadowResult));
      shadow = { ...shadowResult };
    }
    if (unit.id === 'E05') {
      const offline = pair.ref.advanceLog.filter(item => item.mode === 'OFFLINE');
      assert(offline.length > 0, 'E05 has no offline advance slice');
      const first = offline[0];
      assert(first.inputState, 'E05 first offline input state was not retained');
      const pre = new Set((first.inputState as GameState).ledger.map(entry => entry.id));
      const finalLedger = (validLoad(await pair.ref.repo.load()).state as GameState).ledger;
      const oldDiff = finalLedger.filter(entry => !pre.has(entry.id)).length;
      assert(auditSummary.cashEntries > 1000, 'E05 did not cross the 1000-entry cash window');
      assert(oldDiff < auditSummary.cashEntries, 'E05 old-ledger-diff RED witness missing');
      sliceEvidence = { observedCashEntries: auditSummary.cashEntries, legacyRetainedDiff: oldDiff,
        slices: offline.map(item => item.deltaTerminals) };
    }
    if (sliceEvidence) {
      digestWriter.write({ unit: unit.id, runId: unit.runId, side: 'SHADOW', ...sliceEvidence });
    }
    digestWriter.write({ unit: unit.id, runId: unit.runId, side: 'CASH', cashWindowsChecked: cashChecked,
      cashWindowsLost: cashLost });
    // Disk domains may only be finalised after audit, replay, cash and shadow succeeded.
    if (closeRef && closeObs) {
      await closeRef();
      await closeObs();
      assert(tempBase, 'disk domain base missing');
      const realTemp = realpathSync(tempBase);
      assertTempBase(tempRoot);
      assert(isInside(realpathSync(tempRoot), realTemp), 'disk domain escaped its temp root');
      rmSync(realTemp, { recursive: true, force: true });
    }
    const digestClose = digestWriter.close();
    const wallMs = Math.round(performance.now() - wallStart);
    const virtualMs = refState.cursorMs + obsState.cursorMs;
    const terminals = Number(refState.fishing.lastTerminalAttemptSeq) + Number(obsState.fishing.lastTerminalAttemptSeq);
    const evidenceBytes = obsClose.bytes + digestClose.bytes;
    writeCosts();
    const summary = {
      unit: unit.id, runId: unit.runId, status: 'COMPLETE',
      argvTemplate: unit.argv, manifestHash, codeFingerprint: registeredManifest().codeFingerprint,
      identity, case: caseOutcome,
      pair: { refTerminals: Number(refState.fishing.lastTerminalAttemptSeq), obsTerminals: Number(obsState.fishing.lastTerminalAttemptSeq),
        finalRevision: refFinal.revision, finalStateHash: canonicalHash(refFinal.state) },
      audit: auditSummary,
      replay,
      cashWindows: { checked: cashChecked, lost: cashLost },
      ...(sliceEvidence === undefined ? {} : { sliceEvidence }),
      ...(shadow === undefined ? {} : { shadow }),
      resources: {
        virtualMs, terminals,
        replayVirtualMs: 0, replayTerminals: replay.settlements,
        shadowVirtualMs: shadow === undefined ? 0 : Number(shadow.virtualMs),
        shadowTerminals: shadow === undefined ? 0 : Number(shadow.settlements),
        wallMs, peakRss: process.resourceUsage().maxRSS * 1024,
        evidenceBytes,
        words: 0, searchWallMs: 0,
      },
      finishedUtc: new Date().toISOString(),
    };
    writeFileSync(join(unitDir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
    return summary;
  } finally {
    writeCosts();
  }
}

function assertSameCash(seq: number, ref: readonly { id: string; [key: string]: unknown }[],
  obs: readonly { id: string; [key: string]: unknown }[]): void {
  assert.equal(obs.length, ref.length, 'call #' + seq + ': observed cash entry count differs from REF window');
  for (let index = 0; index < ref.length; index++) {
    const l = JSON.stringify(ref[index]);
    const r = JSON.stringify(obs[index]);
    assert.equal(r, l, 'call #' + seq + ': cash entry #' + index + ' differs');
  }
}

function retainedNewTerminals(input: Readonly<GameState>, output: Readonly<GameState>): number {
  const prior = new Set(input.recentSettlements.map(row => row.attemptId));
  return output.recentSettlements.filter(row => !prior.has(row.attemptId)).length;
}

async function runC06Unit(unit: UnitPlan, manifestHash: string): Promise<Record<string, unknown>> {
  const unitDir = join(evidenceRoot, 'runs', unit.runId);
  assert(existsSync(unitDir), 'run rejected: supervisor must create the unit directory first');
  checkFreeSpace();
  const priorEvidence = ledgerTotals(readLedger()).evidenceBytes;
  const shared = { remaining: budgets.evidenceBytes - priorEvidence - 65_536 };
  assert(shared.remaining > 0, 'BUDGET_EXCEEDED: no shared evidence budget left');
  const priorTotals = ledgerTotals(readLedger());
  const priorWords = priorTotals.searchWords;
  const priorSearchWall = priorTotals.searchWallMs;
  const wordsLeft = budgets.c06Search.words - priorWords;
  const searchWallLeft = budgets.c06Search.wallMs - priorSearchWall;
  assert(wordsLeft >= 0 && searchWallLeft >= 0, 'BUDGET: C06 allowances already exhausted');
  let spentWords = 0;
  let spentSearchWall = 0;
  const costsPath = join(unitDir, 'costs.json');
  const wallStart = performance.now();
  try {
    if (unit.kind === 'c06-probe') {
      const writer = new EvidenceWriter(join(unitDir, 'probe-trace.jsonl'), { shared });
      const probe = deriveProbe();
      spentWords = probe.personal.offset;
      spentSearchWall = probe.personalWallMs;
      assert(spentWords <= wordsLeft, 'BUDGET: C06 probe personal-event words exceed the shared allowance');
      const endpoints = modelEndpoints(probe);
      const facts = probeFacts(probe, endpoints);
      writer.write({ unit: unit.id, runId: unit.runId, kind: 'probe', facts });
      writeFileSync(join(unitDir, 'probe.json'), JSON.stringify(facts, null, 2) + '\n', { flag: 'wx' });
      const close = writer.close();
      const wallMs = Math.round(performance.now() - wallStart);
      assert(priorEvidence + close.bytes <= budgets.evidenceBytes, 'BUDGET_EXCEEDED: evidence bytes');
      const summary = {
        unit: unit.id, runId: unit.runId, status: 'COMPLETE', argvTemplate: unit.argv, manifestHash,
        codeFingerprint: registeredManifest().codeFingerprint,
        probe: { biteAt: facts.biteAt, personalOffset: facts.personal.offset, checks: facts.checks },
        endpointChecks: facts.endpointChecks.checks,
        resources: { virtualMs: facts.virtualMs, replayVirtualMs: 0, shadowVirtualMs: 0, terminals: 0,
          replayTerminals: 0, shadowTerminals: 0, wallMs, peakRss: process.resourceUsage().maxRSS * 1024,
          evidenceBytes: close.bytes, words: spentWords, searchWallMs: spentSearchWall },
        finishedUtc: new Date().toISOString(),
      };
      writeFileSync(join(unitDir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
      writeFileSync(costsPath, JSON.stringify({ virtualMs: facts.virtualMs, terminals: 0,
        words: spentWords, searchWallMs: spentSearchWall }) + '\n');
      return summary;
    }
    const probePath = join(evidenceRoot, 'runs', 'cp1-c06-probe', 'probe.json');
    assert(existsSync(probePath), 'C06 probe facts missing; run C06-probe first');
    const stored = JSON.parse(readFileSync(probePath, 'utf8')) as StoredProbe;
    const probe = verifyStoredProbe(stored);
    const derivedEndpoints = modelEndpoints(probe.derivation);
    assert.equal(derivedEndpoints.caoyuLarge.physicalPass, false, 'C06 static model negative regressed');
    const kind = unit.id === 'C06-overload' ? 'overload' : 'legal';
    let findings: StreamFindings;
    try {
      findings = searchStreams(probe.derivation, kind, { words: wordsLeft, wallMs: searchWallLeft });
    } catch (error) {
      if (error instanceof SearchBudgetError) {
        spentWords = error.consumedWords;
        spentSearchWall = error.consumedWallMs;
        writeFileSync(costsPath, JSON.stringify({ virtualMs: 0, terminals: 0,
          words: spentWords, searchWallMs: spentSearchWall }) + '\n');
      }
      throw error;
    }
    spentWords = findings.words;
    spentSearchWall = findings.wallMs;
    const rebuildStart = Date.now();
    const rebuildAllowance = wordsLeft - findings.words;
    const rebuildWall = () => Date.now() - rebuildStart;
    const writer = new EvidenceWriter(join(unitDir, 'obs-trace.jsonl'), { shared });
    let terminal;
    try {
      terminal = await runTerminal(kind, probe, findings, {
        caseId: unit.id,
        write: event => writer.write({ unit: unit.id, runId: unit.runId, side: 'OBS', domainKey: unit.id, ...event }),
        wordAllowance: rebuildAllowance,
      });
    } catch (error) {
      if (error instanceof C06Blocked) {
        spentWords = Math.min(wordsLeft, findings.words + Math.max(0, rebuildAllowance - error.words));
        spentSearchWall = findings.wallMs + rebuildWall();
        writeFileSync(costsPath, JSON.stringify({ virtualMs: 0, terminals: 0,
          words: spentWords, searchWallMs: spentSearchWall }) + '\n');
      }
      throw error;
    }
    spentWords = terminal.words;
    spentSearchWall = findings.wallMs + rebuildWall();
    assert(spentWords <= wordsLeft, 'BUDGET: C06 rebuild words exceed the shared allowance');
    assert(priorSearchWall + spentSearchWall <= budgets.c06Search.wallMs, 'BUDGET: C06 shared search wall exceeded');
    const close = writer.close();
    const wallMs = Math.round(performance.now() - wallStart);
    assert(priorEvidence + close.bytes <= budgets.evidenceBytes, 'BUDGET_EXCEEDED: evidence bytes');
    const summary = {
      unit: unit.id, runId: unit.runId, status: 'COMPLETE', argvTemplate: unit.argv, manifestHash,
      codeFingerprint: registeredManifest().codeFingerprint,
      findings, terminal, probeCheck: { biteAt: stored.biteAt, personalOffset: stored.personal.offset },
      resources: {
        virtualMs: terminal.virtualMs, replayVirtualMs: 0, shadowVirtualMs: 0, terminals: terminal.terminals,
        replayTerminals: 0, shadowTerminals: 0, wallMs, peakRss: process.resourceUsage().maxRSS * 1024,
        evidenceBytes: close.bytes, words: spentWords, searchWallMs: spentSearchWall,
      },
      finishedUtc: new Date().toISOString(),
    };
    writeFileSync(join(unitDir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
    writeFileSync(costsPath, JSON.stringify({ virtualMs: terminal.virtualMs, terminals: terminal.terminals,
      words: spentWords, searchWallMs: spentSearchWall }) + '\n');
    return summary;
  } finally {
    if (!existsSync(costsPath)) {
      try {
        writeFileSync(costsPath, JSON.stringify({ virtualMs: 0, terminals: 0,
          words: spentWords, searchWallMs: spentSearchWall }) + '\n');
      } catch {
        // best effort only
      }
    }
  }
}

export async function main(args: string[]): Promise<void> {
  const cli = parseArguments(args);
  if (cli.verb === 'registration') {
    process.stdout.write(JSON.stringify(registeredManifest()) + '\n');
    return;
  }
  if (cli.verb === 'budget') {
    const entries = readLedger();
    const totals = ledgerTotals(entries);
    const reserved = reservationTotals(entries);
    process.stdout.write(JSON.stringify({ totals, reserved, budgets }, null, 2) + '\n');
    assert(totals.domains <= budgets.realDomains && totals.virtualMs <= budgets.virtualMs &&
      totals.wallMs <= budgets.wallMs && totals.terminals <= budgets.terminals &&
      totals.evidenceBytes <= budgets.evidenceBytes && totals.searchWords <= budgets.c06Search.words &&
      totals.searchWallMs <= budgets.c06Search.wallMs, 'BUDGET: ledger exceeds an approved cap');
    return;
  }
  if (cli.verb === 'validate') {
    assertRegisteredPath(cli.path);
    const manifest = readManifest(cli.path);
    process.stdout.write(JSON.stringify({ stage: manifest.stage, manifestVersion: manifest.manifestVersion,
      units: manifest.units.length, codeFingerprint: manifest.codeFingerprint }) + '\n');
    return;
  }
  if (cli.verb === 'supervise') {
    process.exitCode = superviseUnit(cli.case);
    return;
  }
  assertRegisteredPath(cli.path);
  const manifest = readManifest(cli.path);
  const unit = manifest.units.find(item => item.id === cli.case);
  assert(unit, 'unit missing from the registered manifest');
  const manifestHash = sha256File(cli.path);
  const unitDir = join(evidenceRoot, 'runs', unit.runId);
  claimRun(unitDir, {
    unit: unit.id, runId: unit.runId, manifestHash,
    codeFingerprint: registeredManifest().codeFingerprint, token: cli.claimToken,
  });
  verifyRelease({ evidenceBase: evidenceRoot, unit, manifestSha256: manifestHash,
    codeFingerprint: registeredManifest().codeFingerprint, ledger: readLedger() });
  assertEvidenceDir(evidenceRoot);
  if (unit.id.startsWith('C06-')) await runC06Unit(unit, manifestHash);
  else await runPairUnit(unit, manifestHash);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error);
    process.exitCode = error instanceof C06Blocked ? 3 : 1;
  });
}
