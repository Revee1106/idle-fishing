import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statfsSync, statSync, writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { createFishingEngine, createProductionFishingEngine } from '@idle-fishing/game-core/engine';
import type { Command, CommandReply, GameState, LoadResult, Result } from '@idle-fishing/contracts';
import { diskFiles, loadPack, memoryFiles } from '../../domain.ts';
import { Pair, Solo } from './pair.ts';
import type { Driver } from './cases.ts';
import { runCase } from './cases.ts';
import { C06Blocked, deriveProbe, modelEndpoints, probeFacts, runTerminal, searchStreams } from './c06.ts';
import type { ProbeFacts, StreamFindings } from './c06.ts';
import { EvidenceWriter, auditDomain } from './trace.ts';
import { budgets, manifestPath, readManifest, registeredManifest, unitIds, unitPlan } from './manifest.ts';
import type { UnitId, UnitPlan } from './manifest.ts';
import { canonicalHash } from './hash.ts';

const here = fileURLToPath(new URL('./', import.meta.url));
export const root = fileURLToPath(new URL('../../../../../', import.meta.url));
export const evidenceRoot = join(root, 'reports/content/IF-CONTENT-P1-SIM/evidence/s2-a-r1/cp1');
export const tempRoot = join(resolve(root), '..', 'idle-fishing-sim-tmp', 'cp1');

export function sha256File(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

export type Cli =
  | { verb: 'registration' }
  | { verb: 'budget' }
  | { verb: 'validate'; path: string }
  | { verb: 'run'; path: string; case: UnitId; id: string }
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
    only(['--manifest', '--case', '--run-id']);
    const name = parsed.get('--case')! as UnitId;
    assert(unitIds.includes(name), 'unauthorized CP1 unit');
    const runId = parsed.get('--run-id')!;
    assert.equal(runId, unitPlan(name).runId, 'unregistered run id');
    return { verb: 'run', path: parsed.get('--manifest')!, case: name, id: runId };
  }
  only(['--case', '--run-id']);
  const name = parsed.get('--case')! as UnitId;
  assert(unitIds.includes(name), 'unauthorized CP1 unit');
  assert.equal(parsed.get('--run-id')!, unitPlan(name).runId, 'unregistered run id');
  return { verb: 'supervise', case: name, id: unitPlan(name).runId };
}

function assertRegisteredPath(path: string): void {
  assert.equal(realpathSync(path).toLowerCase(), realpathSync(manifestPath).toLowerCase(), 'unregistered manifest path');
}

export interface LedgerEntry {
  unit: string;
  runId: string;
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

export function assertBudgetProjection(prior: LedgerEntry[], plan: { domains: number; wallMs: number; searchWords?: number }): void {
  const totals = ledgerTotals(prior);
  assert(totals.domains + plan.domains <= budgets.realDomains, 'BUDGET: real domain cap would be exceeded');
  assert(totals.wallMs + plan.wallMs <= budgets.wallMs, 'BUDGET: wall cap would be exceeded');
  assert(totals.terminals + totals.replayTerminals + totals.shadowTerminals
    <= budgets.terminals, 'BUDGET: terminal cap already exceeded');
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
  snapshot: () => { virtualMs: number; terminals: number; bytes: number }) {
  const start = performance.now();
  return () => {
    const wall = performance.now() - start;
    assert(wall <= limits.wallMs, 'BUDGET_EXCEEDED: unit wall ' + Math.round(wall));
    const state = snapshot();
    assert(state.virtualMs <= limits.virtualMs, 'BUDGET_EXCEEDED: virtual time ' + state.virtualMs);
    assert(state.terminals <= limits.terminals, 'BUDGET_EXCEEDED: terminals ' + state.terminals);
    assert(state.bytes <= budgets.evidenceBytes, 'BUDGET_EXCEEDED: evidence bytes');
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

function soloDriver(solo: Solo, guard: () => void): Driver {
  const run = async <T>(task: () => Promise<T>): Promise<T> => {
    const result = await task();
    guard();
    return result;
  };
  return {
    get read() { return solo.read; },
    get pack() { return solo.pack; },
    prime: state => run(() => solo.prime(state)),
    clockTo(ms) { solo.clockTo(ms); guard(); },
    initialize: () => run(() => solo.initialize()),
    dispatch: (command: Command) => run(() => solo.dispatch(command)),
    tick: () => run(() => solo.tick()),
    onHide: () => run(() => solo.onHide()),
    onShow: () => run(() => solo.onShow()),
    reopen: () => run(() => solo.reopen()),
    failNext() { solo.failNext(); },
    load: () => run(() => solo.load()),
  };
}

interface AdvanceFacts {
  index: number;
  delta: number;
  input: Readonly<GameState>;
  output: Readonly<GameState>;
  target: number;
  mode: string;
  rawContext: { mode: 'ONLINE' | 'OFFLINE' | 'WORLD_ONLY'; deadline?: number; allowStartAtTarget?: boolean };
  eventsBefore?: number;
  eventsAfter?: number;
}

function advanceFacts(pair: Pair): AdvanceFacts[] {
  const facts: AdvanceFacts[] = [];
  let advanceIndex = -1;
  for (const call of pair.ref.calls) {
    if (call.fn !== 'advanceUntil' || !call.result.ok) continue;
    advanceIndex++;
    const data = call.result.data as { state: GameState };
    const input = call.inputState;
    assert(input, 'REF advance call must retain its input state');
    const delta = Number(BigInt(data.state.fishing.lastTerminalAttemptSeq) - BigInt(input.fishing.lastTerminalAttemptSeq));
    const obsCall = pair.obs.calls.find(item => item.seq === call.seq);
    facts.push({
      index: advanceIndex, delta, input, output: data.state, target: call.target!,
      mode: call.rawContext!.mode,
      rawContext: {
        mode: call.rawContext!.mode,
        ...(call.rawContext!.deadline === undefined ? {} : { deadline: call.rawContext!.deadline }),
        ...(call.rawContext!.allowStartAtTarget === undefined ? {} : { allowStartAtTarget: call.rawContext!.allowStartAtTarget }),
      },
      ...(obsCall?.eventsBefore === undefined ? {} : { eventsBefore: obsCall.eventsBefore }),
      ...(obsCall?.eventsAfter === undefined ? {} : { eventsAfter: obsCall.eventsAfter }),
    });
  }
  return facts;
}

function retainedNewTerminals(input: Readonly<GameState>, output: Readonly<GameState>): number {
  const prior = new Set(input.recentSettlements.map(row => row.attemptId));
  return output.recentSettlements.filter(row => !prior.has(row.attemptId)).length;
}

interface ShadowResult {
  matched: boolean;
  nodes: number;
  settlements: number;
  entries: number;
  revisionDelta: number;
  wallMs: number;
  virtualMs: number;
  stateMatch: boolean;
  settlementMatch: boolean;
  entryMatch: boolean;
}

function runShadow(slice: AdvanceFacts, obsRows: readonly Record<string, unknown>[]): ShadowResult {
  const pack = loadPack();
  const production = createProductionFishingEngine();
  const settlements: { attemptId: string; settlement: unknown }[] = [];
  const entries: unknown[] = [];
  const engine = createFishingEngine((input, attemptId, versions) => {
    const result = production.settleAttempt(input, attemptId, versions);
    if (result.ok) {
      const beforeIds = new Set(input.ledger.map(entry => entry.id));
      settlements.push({ attemptId, settlement: result.data.settlement });
      for (const entry of result.data.state.ledger) {
        if (!beforeIds.has(entry.id)) entries.push(entry);
      }
    }
    return result;
  });
  const context = {
    mode: slice.rawContext.mode,
    versions: pack.resolver, maxNodes: 1,
    allowStartAtTarget: slice.rawContext.allowStartAtTarget ?? false,
    ...(slice.rawContext.deadline === undefined ? {} : { deadline: slice.rawContext.deadline }),
  };
  const wallStart = performance.now();
  let current = slice.input as GameState;
  let nodes = 0;
  while (current.cursorMs < slice.output.cursorMs) {
    assert(nodes <= budgets.shadow.nodes, 'BUDGET_EXCEEDED: shadow node calls');
    assert(performance.now() - wallStart <= 300_000, 'BUDGET_EXCEEDED: shadow wall');
    const advanced = engine.advanceUntil(current, slice.target, context);
    assert(advanced.ok, 'shadow advance failed: ' + JSON.stringify(advanced));
    nodes += advanced.data.processedNodes;
    const next = advanced.data.state;
    assert(next.cursorMs > current.cursorMs, 'shadow made no progress');
    current = next;
  }
  const sliceSettlements = obsRows.flatMap(row => row.kind === 'candidate' && row.settlement
    ? [{ attemptId: (row.settlement as { attemptId: string }).attemptId, settlement: row.settlement }] : []);
  const sliceEntries = obsRows.flatMap(row => row.kind === 'candidate' ? (row.entries as unknown[]) ?? [] : []);
  let settlementMatch = settlements.length === sliceSettlements.length;
  if (settlementMatch) {
    for (let index = 0; index < settlements.length; index++) {
      if (canonicalHash(settlements[index]) !== canonicalHash(sliceSettlements[index])) {
        settlementMatch = false;
        break;
      }
    }
  }
  let entryMatch = entries.length === sliceEntries.length;
  if (entryMatch) {
    for (let index = 0; index < entries.length; index++) {
      if (canonicalHash(entries[index]) !== canonicalHash(sliceEntries[index])) {
        entryMatch = false;
        break;
      }
    }
  }
  const originalRevision = slice.output.stateRevision;
  const normalized: GameState = { ...(current as GameState), stateRevision: originalRevision };
  const stateMatch = canonicalHash(normalized) === canonicalHash(slice.output);
  const revisionDelta = Number(BigInt((current as GameState).stateRevision) - BigInt(originalRevision));
  return {
    matched: settlementMatch && entryMatch && stateMatch,
    nodes, settlements: settlements.length, entries: entries.length, revisionDelta,
    wallMs: Math.round(performance.now() - wallStart), virtualMs: slice.output.cursorMs - slice.input.cursorMs,
    stateMatch, settlementMatch, entryMatch,
  };
}

async function runPairUnit(unit: UnitPlan, manifestHash: string): Promise<Record<string, unknown>> {
  const unitDir = join(evidenceRoot, 'runs', unit.runId);
  mkdirSync(unitDir, { recursive: true });
  writeFileSync(join(unitDir, 'reserved.json'), JSON.stringify({
    unit: unit.id, runId: unit.runId, argv: unit.argv, manifestHash,
    codeFingerprint: registeredManifest().codeFingerprint, startedUtc: new Date().toISOString(),
  }) + '\n', { flag: 'wx' });
  checkFreeSpace();
  const obsWriter = new EvidenceWriter(join(unitDir, 'obs-trace.jsonl'));
  const digestWriter = new EvidenceWriter(join(unitDir, 'pair-digest.jsonl'));
  const sideWrite = (side: string) => (event: object) => digestWriter.write({ unit: unit.id, runId: unit.runId, side, ...event });
  let refFiles;
  let obsFiles;
  let closeRef: (() => Promise<void>) | undefined;
  let closeObs: (() => Promise<void>) | undefined;
  if (unit.kind === 'disk') {
    const base = join(tempRoot, unit.runId);
    mkdirSync(join(base, 'ref'), { recursive: true });
    mkdirSync(join(base, 'obs'), { recursive: true });
    const refDisk = await diskFiles(sideWrite('REF'), join(base, 'ref'));
    const obsDisk = await diskFiles(sideWrite('OBS'), join(base, 'obs'));
    refFiles = refDisk.files;
    obsFiles = obsDisk.files;
    closeRef = refDisk.close;
    closeObs = obsDisk.close;
  } else {
    refFiles = memoryFiles();
    obsFiles = memoryFiles();
  }
  const pair = new Pair({
    caseId: unit.id, seed: 89, refFiles, obsFiles,
    obsWrite: event => obsWriter.write({ unit: unit.id, runId: unit.runId, side: 'OBS', domainId: 'obs', ...event }),
  });
  const guard = makeGuard(
    { virtualMs: unit.virtualMs, terminals: unit.terminals, wallMs: unit.wallMs },
    () => ({ virtualMs: pair.ref.clock.wallNowMs(), terminals: pair.observerTotals?.terminals ?? 0,
      bytes: obsWriter.bytes + digestWriter.bytes }));
  const driver = pairDriver(pair, guard);
  const wallStart = performance.now();
  const caseOutcome = await runCase(unit.id as 'E01' | 'E02' | 'E03' | 'E04' | 'E05' | 'E06', driver);
  const finalLoad = validLoad(await pair.load());
  guard();
  const refFinal = validLoad(await pair.ref.repo.load());
  const obsFinal = validLoad(await pair.obs.repo.load());
  const refState = refFinal.state as GameState;
  const obsState = obsFinal.state as GameState;
  assert(canonicalHash(refState) === canonicalHash(obsState), 'final confirmed states must be identical');

  const obsRows = obsWriter.records.filter(row => row.domainId === 'obs');
  const audit = auditDomain('obs', obsRows as never);
  const facts = advanceFacts(pair);

  let shadow: ShadowResult | undefined;
  let sliceEvidence: Record<string, unknown> | undefined;
  if (unit.id === 'E04') {
    const slice = facts.find(item => item.delta > 50);
    assert(slice, 'E04 produced no single real offline slice above fifty terminals');
    const retained = retainedNewTerminals(slice.input, slice.output);
    assert(slice.delta > retained, 'E04 old-terminal-diff RED witness missing');
    const sliceRows = obsRows.filter(row => typeof row.event === 'number' &&
      slice.eventsBefore !== undefined && slice.eventsAfter !== undefined &&
      (row.event as number) > slice.eventsBefore && (row.event as number) <= slice.eventsAfter);
    shadow = runShadow(slice, sliceRows);
    sliceEvidence = {
      sliceDelta: slice.delta, retainedNewTerminals: retained,
      eventsBefore: slice.eventsBefore, eventsAfter: slice.eventsAfter,
      shadowSettlements: shadow.settlements, shadowEntries: shadow.entries,
      shadowNodes: shadow.nodes, shadowMatched: shadow.matched,
    };
    digestWriter.write({ unit: unit.id, runId: unit.runId, side: 'SHADOW', ...sliceEvidence, shadow });
  }
  if (unit.id === 'E05') {
    const offline = facts.filter(item => item.mode === 'OFFLINE');
    assert(offline.length > 0, 'E05 has no offline advance slice');
    const pre = new Set(offline[0].input.ledger.map(entry => entry.id));
    const finalLedger = (validLoad(await pair.ref.repo.load()).state as GameState).ledger;
    const oldDiff = finalLedger.filter(entry => !pre.has(entry.id)).length;
    assert(audit.cashEntries > 1000, 'E05 did not cross the 1000-entry cash window');
    assert(oldDiff < audit.cashEntries, 'E05 old-ledger-diff RED witness missing');
    sliceEvidence = { observedCashEntries: audit.cashEntries, legacyRetainedDiff: oldDiff, slices: offline.map(item => item.delta) };
    digestWriter.write({ unit: unit.id, runId: unit.runId, side: 'LEDGER', ...sliceEvidence });
  }

  // Independent replay of the whole case on the unwrapped production engine.
  const replayDir = join(unitDir, 'replay');
  mkdirSync(replayDir, { recursive: true });
  const replay = new Solo({ caseId: unit.id, seed: 89, files: memoryFiles() });
  const replayGuard = makeGuard(
    { virtualMs: unit.virtualMs, terminals: unit.terminals, wallMs: unit.wallMs },
    () => ({ virtualMs: replay.rt.clock.wallNowMs(), terminals: replay.settled.length,
      bytes: obsWriter.bytes + digestWriter.bytes }));
  const solo = soloDriver(replay, replayGuard);
  const replayWallStart = performance.now();
  await runCase(unit.id as 'E01' | 'E02' | 'E03' | 'E04' | 'E05' | 'E06', solo);
  const replayLoad = validLoad(await replay.load());
  const replayWallMs = Math.round(performance.now() - replayWallStart);
  const observedSettlements = obsRows.flatMap(row => row.kind === 'candidate' && row.settlement
    ? [{ attemptId: (row.settlement as { attemptId: string }).attemptId, settlement: row.settlement }] : []);
  assert.equal(replay.settled.length, observedSettlements.length, 'replay settlement count differs');
  for (let index = 0; index < replay.settled.length; index++) {
    assert.equal(canonicalHash(replay.settled[index]), canonicalHash(observedSettlements[index]),
      'replay settlement #' + index + ' differs');
  }
  const replayState = replayLoad.state as GameState;
  assert.equal(canonicalHash(replayState), canonicalHash(obsState), 'replay final state differs');
  writeFileSync(join(replayDir, 'replay.json'), JSON.stringify({
    settlements: replay.settled.length, stateHash: canonicalHash(replayState), wallMs: replayWallMs,
  }, null, 2) + '\n', { flag: 'wx' });
  if (closeRef && closeObs) {
    await closeRef();
    await closeObs();
    rmSync(join(tempRoot, unit.runId), { recursive: true, force: true });
  }
  const obsClose = obsWriter.close();
  const digestClose = digestWriter.close();
  const wallMs = Math.round(performance.now() - wallStart);
  const summary = {
    unit: unit.id, runId: unit.runId, status: 'COMPLETE',
    argv: unit.argv, manifestHash, codeFingerprint: registeredManifest().codeFingerprint,
    case: caseOutcome,
    pair: {
      refTerminals: Number((finalLoad.state as GameState).fishing.lastTerminalAttemptSeq),
      finalRevision: finalLoad.revision,
      finalStateHash: canonicalHash(finalLoad.state),
    },
    audit,
    slices: facts.map(item => ({ index: item.index, mode: item.mode, delta: item.delta, target: item.target })),
    ...(sliceEvidence === undefined ? {} : { sliceEvidence }),
    ...(shadow === undefined ? {} : { shadow }),
    replay: { settlements: replay.settled.length, stateHash: canonicalHash(replayState), wallMs: replayWallMs },
    resources: {
      virtualMs: (finalLoad.state as GameState).cursorMs,
      replayVirtualMs: replay.rt.clock.wallNowMs(),
      shadowVirtualMs: shadow?.virtualMs ?? 0,
      terminals: Number((finalLoad.state as GameState).fishing.lastTerminalAttemptSeq),
      replayTerminals: replay.settled.length,
      shadowTerminals: shadow?.settlements ?? 0,
      wallMs, peakRss: process.resourceUsage().maxRSS * 1024,
      evidenceBytes: obsClose.bytes + digestClose.bytes,
      searchWords: 0,
    },
    finishedUtc: new Date().toISOString(),
  };
  writeFileSync(join(unitDir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
  writeUnitSums(unitDir);
  appendLedger({
    unit: unit.id, runId: unit.runId, domains: unit.domains,
    virtualMs: summary.resources.virtualMs, replayVirtualMs: summary.resources.replayVirtualMs,
    shadowVirtualMs: summary.resources.shadowVirtualMs, terminals: summary.resources.terminals,
    replayTerminals: summary.resources.replayTerminals, shadowTerminals: summary.resources.shadowTerminals,
    wallMs, evidenceBytes: summary.resources.evidenceBytes, searchWords: 0,
  });
  return summary;
}

async function runC06Unit(unit: UnitPlan, manifestHash: string): Promise<Record<string, unknown>> {
  const unitDir = join(evidenceRoot, 'runs', unit.runId);
  mkdirSync(unitDir, { recursive: true });
  writeFileSync(join(unitDir, 'reserved.json'), JSON.stringify({
    unit: unit.id, runId: unit.runId, argv: unit.argv, manifestHash,
    codeFingerprint: registeredManifest().codeFingerprint, startedUtc: new Date().toISOString(),
  }) + '\n', { flag: 'wx' });
  checkFreeSpace();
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
    const summary = {
      unit: unit.id, runId: unit.runId, status: 'COMPLETE', argv: unit.argv, manifestHash,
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
    appendLedger({ unit: unit.id, runId: unit.runId, domains: unit.domains, virtualMs: facts.virtualMs,
      replayVirtualMs: 0, shadowVirtualMs: 0, terminals: 0, replayTerminals: 0, shadowTerminals: 0,
      wallMs, evidenceBytes: close.bytes, searchWords: 0 });
    return summary;
  }
  const probePath = join(evidenceRoot, 'runs', 'cp1-c06-probe', 'probe.json');
  assert(existsSync(probePath), 'C06 probe facts missing; run C06-probe first');
  const stored = JSON.parse(readFileSync(probePath, 'utf8')) as ProbeFacts;
  const probe = deriveProbe();
  assert.equal(stored.biteAt, probe.biteAt, 'C06 probe bite time drifted');
  assert.equal(stored.stateHashes.bite, canonicalHash(probe.biteState), 'C06 probe state drifted');
  assert.equal(stored.stateHashes.start, canonicalHash(probe.startState), 'C06 probe start state drifted');
  const derivedEndpoints = modelEndpoints(probe);
  assert.equal(derivedEndpoints.caoyuLarge.physicalPass, false, 'C06 static model negative regressed');
  const kind = unit.kind === 'c06-terminal' && unit.id === 'C06-overload' ? 'overload' : 'legal';
  const findings: StreamFindings = searchStreams(probe, kind);
  if (findings.wallMs > budgets.c06Search.wallMs) throw new C06Blocked('C06 search wall exceeded');
  const priorWords = ledgerTotals(readLedger()).searchWords;
  assert(priorWords + findings.words <= budgets.c06Search.words, 'BUDGET: C06 model-word cap exceeded');
  const writer = new EvidenceWriter(join(unitDir, 'obs-trace.jsonl'));
  const terminal = await runTerminal(kind, probe, findings, {
    caseId: unit.id,
    write: event => writer.write({ unit: unit.id, runId: unit.runId, side: 'OBS', domainId: unit.id, ...event }),
  });
  const close = writer.close();
  const wallMs = Math.round(performance.now() - wallStart);
  const summary = {
    unit: unit.id, runId: unit.runId, status: 'COMPLETE', argv: unit.argv, manifestHash,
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
  appendLedger({ unit: unit.id, runId: unit.runId, domains: unit.domains, virtualMs: terminal.virtualMs,
    replayVirtualMs: 0, shadowVirtualMs: 0, terminals: terminal.terminals, replayTerminals: 0, shadowTerminals: 0,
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
    lines.push(sha256File(path) + '  ' + name);
  }
  writeFileSync(join(unitDir, 'SHA256SUMS'), lines.join('\n') + '\n');
}


function supervise(unitId: UnitId): number {
  const unit = unitPlan(unitId);
  const unitDir = join(evidenceRoot, 'runs', unit.runId);
  mkdirSync(unitDir, { recursive: true });
  checkFreeSpace();
  assertBudgetProjection(readLedger(), { domains: unit.domains, wallMs: unit.wallMs });
  const started = Date.now();
  const result = spawnSync(process.execPath, [join(here, 'run.ts'), 'run', '--manifest', manifestPath,
    '--case', unit.id, '--run-id', unit.runId], {
    cwd: root, encoding: 'utf8', timeout: unit.wallMs + 15_000, maxBuffer: 64 * 1024 * 1024,
  });
  const timedOut = Boolean(result.error && (result.error as NodeJS.ErrnoException).code === 'ETIMEDOUT');
  if (timedOut && result.pid) {
    // The worker is a single process without grandchildren; tree cleanup is still scoped to its own pid.
    spawnSync('taskkill', ['/PID', String(result.pid), '/T', '/F'], { encoding: 'utf8', timeout: 15_000 });
  }
  writeFileSync(join(unitDir, 'supervisor.json'), JSON.stringify({
    unit: unit.id, runId: unit.runId, superviseArgv: unit.superviseArgv, workerArgv: unit.argv,
    startedUtc: new Date().toISOString(), elapsedMs: Date.now() - started,
    exit: result.status, signal: result.signal, timedOut, error: result.error?.message,
    stdoutSha256: createHash('sha256').update(result.stdout ?? '').digest('hex'),
    stderrSha256: createHash('sha256').update(result.stderr ?? '').digest('hex'),
  }, null, 2) + '\n', { flag: 'wx' });
  writeFileSync(join(unitDir, 'worker.stdout'), result.stdout ?? '', { flag: 'wx' });
  writeFileSync(join(unitDir, 'worker.stderr'), result.stderr ?? '', { flag: 'wx' });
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
    assert(totals.domains <= budgets.realDomains && totals.wallMs <= budgets.wallMs &&
      totals.terminals + totals.replayTerminals + totals.shadowTerminals <= budgets.terminals &&
      totals.searchWords <= budgets.c06Search.words, 'BUDGET: ledger exceeds an approved cap');
    return;
  }
  if (cli.verb === 'validate') {
    assertRegisteredPath(cli.path);
    const manifest = readManifest(cli.path);
    process.stdout.write(JSON.stringify({ stage: manifest.stage, units: manifest.units.length,
      codeFingerprint: manifest.codeFingerprint }) + '\n');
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
  if (unit.id.startsWith('C06-')) await runC06Unit(unit, manifestHash);
  else await runPairUnit(unit, manifestHash);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error);
    process.exitCode = error instanceof C06Blocked ? 3 : 1;
  });
}
