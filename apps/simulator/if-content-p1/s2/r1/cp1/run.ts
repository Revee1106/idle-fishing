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
import { C06Blocked, deriveProbe, modelEndpoints, probeFacts, runTerminal, searchStreams, verifyStoredProbe } from './c06.ts';
import type { ProbeFacts, StoredProbe, StreamFindings } from './c06.ts';
import { EvidenceWriter, auditDomain, readJsonl } from './trace.ts';
import type { AuditIdentity } from './trace.ts';
import { replaySettlements } from './replay.ts';
import { runShadow, shadowSliceOf } from './shadow.ts';
import { budgets, manifestPath, readManifest, registeredManifest, unitIds, unitPlan } from './manifest.ts';
import type { UnitId, UnitPlan } from './manifest.ts';
import { canonicalHash } from './hash.ts';

const here = fileURLToPath(new URL('./', import.meta.url));

export interface RepoIdentity {
  root: string;
  packageName: string;
}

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
  assert.equal(realpathSync(path).toLowerCase(), realpathSync(manifestPath).toLowerCase(), 'unregistered manifest path');
}

export interface LedgerEntry {
  unit: string;
  runId: string;
  kind?: 'unit' | 'correction';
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
}

function ledgerPath(): string {
  return join(evidenceRoot, 'budget-ledger.jsonl');
}

export function readLedger(): LedgerEntry[] {
  const path = ledgerPath();
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line) as LedgerEntry);
}

function appendLedger(entry: LedgerEntry): void {
  mkdirSync(evidenceRoot, { recursive: true });
  appendFileSync(ledgerPath(), JSON.stringify(entry) + '\n');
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
  }), {
    domains: 0, virtualMs: 0, replayVirtualMs: 0, shadowVirtualMs: 0, terminals: 0,
    replayTerminals: 0, shadowTerminals: 0, wallMs: 0, evidenceBytes: 0, searchWords: 0,
  });
}

export interface BudgetProjection {
  domains: number;
  virtualMs?: number;
  terminals?: number;
  wallMs: number;
  evidenceBytes?: number;
  searchWords?: number;
}

/** Startup gate: every cumulative cap is checked against the history plus this unit's worst case. */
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
  const unitDir = join(runsDir, options.runId);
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

function advanceRowsOf(unit: UnitPlan): void {
  void unit;
}

async function runPairUnit(unit: UnitPlan, manifestHash: string): Promise<Record<string, unknown>> {
  const unitDir = join(evidenceRoot, 'runs', unit.runId);
  assert(existsSync(unitDir), 'run rejected: supervisor must create the unit directory first');
  assertEvidenceDir(evidenceRoot);
  checkFreeSpace();
  const priorEvidence = ledgerTotals(readLedger()).evidenceBytes;
  const obsWriter = new EvidenceWriter(join(unitDir, 'obs-trace.jsonl'));
  const digestWriter = new EvidenceWriter(join(unitDir, 'pair-digest.jsonl'));
  const domainKey = unit.runId + '.obs';
  const identity: AuditIdentity = { runId: unit.runId, side: 'OBS', domainKey };
  const obsWrite = (event: object) => obsWriter.write({ unit: unit.id, runId: unit.runId, side: 'OBS',
    domainKey, ...event });
  const sideWrite = (side: string) => (event: object) => digestWriter.write({ unit: unit.id, runId: unit.runId, side, ...event });
  let refFiles;
  let obsFiles;
  let closeRef: (() => Promise<void>) | undefined;
  let closeObs: (() => Promise<void>) | undefined;
  let tempBase: string | undefined;
  if (unit.kind === 'disk') {
    mkdirSync(tempRoot, { recursive: true });
    assertTempBase(tempRoot);
    tempBase = join(tempRoot, unit.runId);
    assertFreshDirectory(tempBase);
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
        inputStateJson: call.inputSnapshotJson, to: data.state.cursorMs,
        reachedTarget: data.reachedTarget, processedNodes: data.processedNodes, mustCommit: data.mustCommit,
      });
    },
    onCommand(event) {
      obsWrite({ kind: 'command', envelope: event.envelope, reply: event.reply });
    },
  });
  const guard = makeGuard(
    { virtualMs: unit.virtualMs * 2, terminals: unit.terminals * 2, wallMs: unit.wallMs },
    () => ({ virtualMs: (pair.ref.clock.wallNowMs() + pair.obs.clock.wallNowMs()),
      terminals: (pair.observerTotals?.terminals ?? 0) * 2,
      bytes: obsWriter.bytes + digestWriter.bytes }),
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
  if (closeRef && closeObs) {
    await closeRef();
    await closeObs();
    assert(tempBase, 'disk domain base missing');
    const realTemp = realpathSync(tempBase);
    assertTempBase(tempRoot);
    assert(isInside(realpathSync(tempRoot), realTemp), 'disk domain escaped its temp root');
    rmSync(realTemp, { recursive: true, force: true });
  }
  const obsClose = obsWriter.close();
  const obsRows = readJsonl(join(unitDir, 'obs-trace.jsonl'));
  const audit = auditDomain(identity, obsRows);
  assert.equal(audit.complete, true, 'independent audit left undecided candidate rows (partial trace)');
  assert.equal(audit.frozen, false, 'independent audit saw an UNCERTAIN freeze in a COMPLETE unit');
  const production = createProductionFishingEngine();
  const replay = replaySettlements(production, pair.pack.resolver, { identity, rows: obsRows }, { wallMs: 300_000 });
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
      obsRows, identity, {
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
    assert(audit.cashEntries > 1000, 'E05 did not cross the 1000-entry cash window');
    assert(oldDiff < audit.cashEntries, 'E05 old-ledger-diff RED witness missing');
    sliceEvidence = { observedCashEntries: audit.cashEntries, legacyRetainedDiff: oldDiff,
      slices: offline.map(item => item.deltaTerminals) };
  }
  if (sliceEvidence) {
    digestWriter.write({ unit: unit.id, runId: unit.runId, side: 'SHADOW', ...sliceEvidence });
  }
  const digestClose = digestWriter.close();
  const wallMs = Math.round(performance.now() - wallStart);
  const virtualMs = refState.cursorMs + obsState.cursorMs;
  const terminals = Number(refState.fishing.lastTerminalAttemptSeq) + Number(obsState.fishing.lastTerminalAttemptSeq);
  const evidenceBytes = obsClose.bytes + digestClose.bytes;
  const summary = {
    unit: unit.id, runId: unit.runId, status: 'COMPLETE',
    argvTemplate: unit.argv, manifestHash, codeFingerprint: registeredManifest().codeFingerprint,
    identity, case: caseOutcome,
    pair: { refTerminals: Number(refState.fishing.lastTerminalAttemptSeq), obsTerminals: Number(obsState.fishing.lastTerminalAttemptSeq),
      finalRevision: refFinal.revision, finalStateHash: canonicalHash(refFinal.state) },
    audit,
    replay,
    ...(sliceEvidence === undefined ? {} : { sliceEvidence }),
    ...(shadow === undefined ? {} : { shadow }),
    resources: {
      virtualMs, terminals,
      replayVirtualMs: 0, replayTerminals: replay.settlements,
      shadowVirtualMs: shadow === undefined ? 0 : Number(shadow.virtualMs),
      shadowTerminals: shadow === undefined ? 0 : Number(shadow.settlements),
      wallMs, peakRss: process.resourceUsage().maxRSS * 1024,
      evidenceBytes,
      searchWords: 0,
    },
    finishedUtc: new Date().toISOString(),
  };
  writeFileSync(join(unitDir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
  writeUnitSums(unitDir);
  appendLedger({
    unit: unit.id, runId: unit.runId, kind: 'unit', status: 'COMPLETE',
    domains: unit.domains, virtualMs, replayVirtualMs: 0, shadowVirtualMs: summary.resources.shadowVirtualMs,
    terminals, replayTerminals: replay.settlements, shadowTerminals: summary.resources.shadowTerminals,
    wallMs, evidenceBytes, searchWords: 0,
  });
  return summary;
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
  const wallStart = performance.now();
  if (unit.kind === 'c06-probe') {
    const writer = new EvidenceWriter(join(unitDir, 'probe-trace.jsonl'));
    const probe = deriveProbe();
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
        evidenceBytes: close.bytes, searchWords: 0 },
      finishedUtc: new Date().toISOString(),
    };
    writeFileSync(join(unitDir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
    writeUnitSums(unitDir);
    appendLedger({ unit: unit.id, runId: unit.runId, kind: 'unit', status: 'COMPLETE',
      domains: unit.domains, virtualMs: facts.virtualMs, replayVirtualMs: 0, shadowVirtualMs: 0,
      terminals: 0, replayTerminals: 0, shadowTerminals: 0, wallMs, evidenceBytes: close.bytes, searchWords: 0 });
    return summary;
  }
  const probePath = join(evidenceRoot, 'runs', 'cp1-c06-probe', 'probe.json');
  assert(existsSync(probePath), 'C06 probe facts missing; run C06-probe first');
  const stored = JSON.parse(readFileSync(probePath, 'utf8')) as StoredProbe;
  const probe = verifyStoredProbe(stored);
  const derivedEndpoints = modelEndpoints(probe.derivation);
  assert.equal(derivedEndpoints.caoyuLarge.physicalPass, false, 'C06 static model negative regressed');
  const kind = unit.id === 'C06-overload' ? 'overload' : 'legal';
  const findings: StreamFindings = searchStreams(probe.derivation, kind);
  if (findings.wallMs > budgets.c06Search.wallMs) throw new C06Blocked('C06 search wall exceeded');
  const priorWords = ledgerTotals(readLedger()).searchWords;
  assert(priorWords + findings.words <= budgets.c06Search.words, 'BUDGET: C06 model-word cap exceeded');
  const writer = new EvidenceWriter(join(unitDir, 'obs-trace.jsonl'));
  const terminal = await runTerminal(kind, probe, findings, {
    caseId: unit.id,
    write: event => writer.write({ unit: unit.id, runId: unit.runId, side: 'OBS', domainKey: unit.id, ...event }),
  });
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
      evidenceBytes: close.bytes, searchWords: findings.words,
    },
    finishedUtc: new Date().toISOString(),
  };
  writeFileSync(join(unitDir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
  writeUnitSums(unitDir);
  appendLedger({ unit: unit.id, runId: unit.runId, kind: 'unit', status: 'COMPLETE',
    domains: unit.domains, virtualMs: terminal.virtualMs, replayVirtualMs: 0, shadowVirtualMs: 0,
    terminals: terminal.terminals, replayTerminals: 0, shadowTerminals: 0,
    wallMs, evidenceBytes: close.bytes, searchWords: findings.words });
  return summary;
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

function ledgerHasRun(runId: string): boolean {
  return readLedger().some(entry => entry.runId === runId && (entry.kind ?? 'unit') === 'unit');
}

/** F03: pre-spawn reservation, worker spawn with exact wall limit, conservative failure accounting. */
export function supervise(unitId: UnitId): number {
  const unit = unitPlan(unitId);
  assertRegisteredPath(manifestPath);
  readManifest(manifestPath);
  assertEvidenceDir(evidenceRoot);
  assert.notEqual(unit.runId, 'cp1-e01', 'run key cp1-e01 is permanently banned');
  checkFreeSpace();
  const prior = readLedger();
  assertBudgetProjection(prior, {
    domains: unit.domains,
    virtualMs: unit.virtualMs * unit.domains,
    terminals: unit.terminals * unit.domains,
    wallMs: unit.wallMs,
  });
  const manifestHash = sha256File(manifestPath);
  const token = randomBytes(16).toString('hex');
  const { unitDir } = reserveUnit({
    evidenceBase: evidenceRoot, unit: unit.id, runId: unit.runId, argvTemplate: unit.argv,
    manifestHash, codeFingerprint: registeredManifest().codeFingerprint, token,
  });
  const started = Date.now();
  const result = spawnSync(process.execPath, [join(here, 'run.ts'), 'run', '--manifest', manifestPath,
    '--case', unit.id, '--run-id', unit.runId, '--claim-token', token], {
    cwd: root, encoding: 'utf8', timeout: unit.wallMs, maxBuffer: 64 * 1024 * 1024,
  });
  const elapsed = Date.now() - started;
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
  const completed = existsSync(join(unitDir, 'summary.json'));
  if (failed && !completed && !ledgerHasRun(unit.runId)) {
    const evidenceBytes = readdirSync(unitDir).reduce((sum, name) => {
      try {
        const stat = statSync(join(unitDir, name));
        return stat.isFile() ? sum + stat.size : sum;
      } catch {
        return sum;
      }
    }, 0);
    writeFileSync(join(unitDir, 'failure.json'), JSON.stringify({
      unit: unit.id, runId: unit.runId, status: timedOut ? 'TIMED_OUT' : 'FAILED',
      exit: result.status, signal: result.signal, elapsedMs: elapsed,
      conservativeReserve: { domains: unit.domains, virtualMs: unit.virtualMs * unit.domains,
        terminals: unit.terminals * unit.domains },
      note: 'actual virtual/terminal consumption not derivable without a complete trace; the worst case is reserved',
    }, null, 2) + '\n', { flag: 'wx' });
    appendLedger({
      unit: unit.id + '#failed', runId: unit.runId, kind: 'unit', status: timedOut ? 'TIMED_OUT' : 'FAILED',
      domains: unit.domains, virtualMs: unit.virtualMs * unit.domains, replayVirtualMs: 0, shadowVirtualMs: 0,
      terminals: unit.terminals * unit.domains, replayTerminals: 0, shadowTerminals: 0,
      wallMs: elapsed, evidenceBytes, searchWords: 0,
    });
  }
  writeUnitSums(unitDir);
  return timedOut ? 124 : (result.status ?? 1);
}

export async function main(args: string[]): Promise<void> {
  const cli = parseArguments(args);
  if (cli.verb === 'registration') {
    process.stdout.write(JSON.stringify(registeredManifest()) + '\n');
    return;
  }
  if (cli.verb === 'budget') {
    const totals = ledgerTotals(readLedger());
    process.stdout.write(JSON.stringify({ totals, budgets }, null, 2) + '\n');
    assert(totals.domains <= budgets.realDomains && totals.virtualMs <= budgets.virtualMs &&
      totals.wallMs <= budgets.wallMs && totals.terminals <= budgets.terminals &&
      totals.evidenceBytes <= budgets.evidenceBytes && totals.searchWords <= budgets.c06Search.words,
      'BUDGET: ledger exceeds an approved cap');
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
    process.exitCode = supervise(cli.case);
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
