import assert from 'node:assert/strict';
import { createGameApplication } from '@idle-fishing/game-application';
import type { GameApplication, SaveDomainLock } from '@idle-fishing/game-application';
import { createProductionFishingEngine } from '@idle-fishing/game-core/engine';
import type {
  AdvanceContext, Command, CommandReply, EngineApi, FilePort, GameState, LoadResult, Nat, ReadApi, Result,
} from '@idle-fishing/contracts';
import { Clock, Identity, loadPack } from '../../domain.ts';
import type { Pack } from '../../domain.ts';
import { monitor } from '../../observation.ts';
import type { SettleInputFacts } from '../../observation.ts';
import { Cp1Repository } from './repository.ts';
import { canonicalHash, firstDifference } from './hash.ts';

export type Side = 'REF' | 'OBS';
export type EngineName = 'tryStart' | 'applyCommand' | 'advanceUntil' | 'settleAttempt';

/** Serialized advance context: the resolver function is never serialized, its config fingerprint is. */
export interface SerializedContext {
  mode: 'ONLINE' | 'OFFLINE' | 'WORLD_ONLY';
  maxNodes: number;
  hasDeadline: boolean;
  deadline?: number;
  hasAllowStartAtTarget: boolean;
  allowStartAtTarget?: boolean;
}

/** Actual arguments of one engine call, keyed by function: presence is tracked explicitly. */
export interface CallArgs {
  versionsFingerprint: string;
  permit?: boolean;
  command?: Command;
  target?: number;
  context?: SerializedContext;
  attemptId?: string;
}

export interface CallRecord {
  seq: number;
  fn: EngineName;
  side: Side;
  inputHashBefore: string;
  inputHashAfter: string;
  /** Canonical JSON of the pre-call state, streamed for advance calls when enabled. */
  inputSnapshotJson?: string;
  args: CallArgs;
  eventsBefore?: number;
  eventsAfter?: number;
  result: Result<unknown>;
}

export interface CommitRecord {
  expected: Nat | null;
  kind: string;
  detail?: string;
  revision?: Nat;
  stateHash: string;
}

export interface LoadRecord {
  kind: LoadResult['kind'];
  revision?: Nat;
  epoch?: string;
  stateHash?: string;
  result: LoadResult;
}

export interface AdvanceLogEntry {
  seq: number;
  side: Side;
  mode: 'ONLINE' | 'OFFLINE' | 'WORLD_ONLY';
  context: SerializedContext;
  target: number;
  fromCursor: number;
  toCursor: number;
  deltaTerminals: number;
  inputState?: Readonly<GameState>;
  outputState?: Readonly<GameState>;
  eventsBefore?: number;
  eventsAfter?: number;
  /** REF only: raw cash window of this top-level call and whether the boundary survived retention. */
  cash?: { entries: import('@idle-fishing/contracts').GoldEntry[]; recoverable: boolean };
}

export interface Runtime {
  side: Side;
  pack: Pack;
  clock: Clock;
  identity: Identity;
  repo: Cp1Repository;
  observer?: ReturnType<typeof monitor>;
  app: GameApplication;
  factory: () => GameApplication;
  calls: CallRecord[];
  commits: CommitRecord[];
  loads: LoadRecord[];
  advanceLog: AdvanceLogEntry[];
  versionsFingerprint: string;
  domainKey: string;
}

/** R2: raw cash window of one top-level REF call and whether its anchor survived ledger retention. */
export function cashWindow(input: Readonly<GameState>, output: Readonly<GameState>):
  { entries: import('@idle-fishing/contracts').GoldEntry[]; recoverable: boolean } {
  const priorIds = new Set(input.ledger.map(entry => entry.id));
  const entries = output.ledger.filter(entry => !priorIds.has(entry.id));
  const anchor = input.ledger.length === 0 ? undefined : input.ledger[input.ledger.length - 1].id;
  const recoverable = anchor === undefined || output.ledger.some(entry => entry.id === anchor);
  return { entries, recoverable };
}

/** R2: same-call order-sensitive cash comparison between the REF window and the OBS rows. */
export function assertSameCashWindow(label: string, ref: { entries: readonly { id: string; [key: string]: unknown }[]; recoverable: boolean },
  obs: readonly { id: string; [key: string]: unknown }[]): void {
  if (!ref.recoverable) return;
  assert.equal(obs.length, ref.entries.length, label + ': observed cash entry count differs');
  for (let index = 0; index < ref.entries.length; index++) {
    const diff = firstDifference(ref.entries[index], obs[index]);
    assert.equal(diff, undefined, label + ': cash entry #' + index + ' differs at ' + JSON.stringify(diff));
  }
}

export interface PagedView { ok: boolean; data?: { nextCursor?: string; [key: string]: unknown } }

/** R2: bounded page-following comparison; identical first page with different later pages is detected. */
export function comparePages(label: string, fetchLeft: (cursor?: string) => unknown, fetchRight: (cursor?: string) => unknown,
  maxPages = 4): void {
  let cursorLeft: string | undefined;
  let cursorRight: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    const l = fetchLeft(cursorLeft) as PagedView;
    const r = fetchRight(cursorRight) as PagedView;
    const diff = firstDifference(l, r);
    assert.equal(diff, undefined, label + ' page ' + page + ' differs at ' + JSON.stringify(diff));
    if (!l.ok || !l.data) return;
    cursorLeft = l.data.nextCursor;
    cursorRight = r.ok && r.data ? r.data.nextCursor : undefined;
    assert.equal(cursorLeft, cursorRight, label + ' page ' + page + ' next cursor differs');
    if (cursorLeft === undefined) return;
  }
}

function fieldState(bag: Record<string, unknown>, name: string): 'absent' | 'undefined' | 'null' | 'value' {
  if (!Object.hasOwn(bag, name)) return 'absent';
  const value = bag[name];
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  return 'value';
}

function serializeLock(): SaveDomainLock {
  let tail: Promise<unknown> = Promise.resolve();
  return {
    run(_key, task) {
      const result = tail.then(task);
      tail = result.catch(() => undefined);
      return result;
    },
  };
}

function serializeContext(context: AdvanceContext): SerializedContext {
  const serialized: SerializedContext = {
    mode: context.mode,
    maxNodes: context.maxNodes,
    hasDeadline: context.deadline !== undefined,
    hasAllowStartAtTarget: context.allowStartAtTarget !== undefined,
  };
  if (context.deadline !== undefined) serialized.deadline = context.deadline;
  if (context.allowStartAtTarget !== undefined) serialized.allowStartAtTarget = context.allowStartAtTarget;
  return serialized;
}

function wrapEngine(inner: EngineApi, side: Side, calls: CallRecord[], versionsFingerprint: string,
  options: { retainAdvanceStates?: boolean; streamAdvanceInputs?: boolean; events?: () => number; seqRef?: { value: number };
    onAdvance?: (entry: AdvanceLogEntry, record: CallRecord) => void } = {}): EngineApi {
  const counter = options.seqRef ?? { value: 0 };
  function record<T>(fn: EngineName, state: Readonly<GameState>, args: Omit<CallArgs, 'versionsFingerprint'>,
    run: () => Result<T>): Result<T> {
    // R2/F04: the id is allocated before the call runs so observation callbacks and the
    // checkpoint written by the caller see the same id as this call record.
    const seq = ++counter.value;
    const inputHashBefore = canonicalHash(state);
    const eventsBefore = options.events?.();
    const inputSnapshotJson = fn === 'advanceUntil' && options.streamAdvanceInputs
      ? JSON.stringify(state) : undefined;
    const result = run();
    const eventsAfter = options.events?.();
    const inputHashAfter = canonicalHash(state);
    assert.equal(inputHashAfter, inputHashBefore, side + ' ' + fn + ': engine call mutated its input state');
    const row: CallRecord = {
      seq, fn, side, inputHashBefore, inputHashAfter, args: { versionsFingerprint, ...args },
      ...(inputSnapshotJson === undefined ? {} : { inputSnapshotJson }),
      ...(eventsBefore === undefined ? {} : { eventsBefore }), ...(eventsAfter === undefined ? {} : { eventsAfter }),
      result: result as Result<unknown>,
    };
    calls.push(row);
    if (fn === 'advanceUntil' && result.ok) {
      const data = result.data as { state: GameState; processedNodes: number; reachedTarget: boolean; mustCommit: boolean };
      const deltaTerminals = Number(BigInt(data.state.fishing.lastTerminalAttemptSeq) -
        BigInt(state.fishing.lastTerminalAttemptSeq));
      const entry: AdvanceLogEntry = {
        seq, side, mode: (args.context as SerializedContext).mode, context: args.context as SerializedContext,
        target: args.target!, fromCursor: state.cursorMs, toCursor: data.state.cursorMs, deltaTerminals,
        ...(eventsBefore === undefined ? {} : { eventsBefore }), ...(eventsAfter === undefined ? {} : { eventsAfter }),
        ...(options.retainAdvanceStates ? { inputState: state, outputState: data.state } : {}),
        ...(side === 'REF' ? { cash: cashWindow(state, data.state) } : {}),
      };
      options.onAdvance?.(entry, row);
    }
    return result;
  }
  return {
    tryStart: (state, versions, permit) =>
      record('tryStart', state, { permit }, () => inner.tryStart(state, versions, permit)),
    applyCommand: (state, command, versions) =>
      record('applyCommand', state, { command }, () => inner.applyCommand(state, command, versions)),
    advanceUntil: (state, target, context) =>
      record('advanceUntil', state, { target, context: serializeContext(context) },
        () => inner.advanceUntil(state, target, context)),
    settleAttempt: (state, attemptId, versions) =>
      record('settleAttempt', state, { attemptId }, () => inner.settleAttempt(state, attemptId, versions)),
  };
}

/** The one comparator used by Pair: compares the complete recorded arguments, inputs and results of a call batch. */
export function compareCallRecords(label: string, refCalls: readonly CallRecord[], obsCalls: readonly CallRecord[]): void {
  assert.equal(refCalls.length, obsCalls.length, label + ': engine call count ' + refCalls.length + ' vs ' + obsCalls.length);
  for (let index = 0; index < refCalls.length; index++) {
    const x = refCalls[index];
    const y = obsCalls[index];
    const where = label + ': call #' + index + ' ' + x.fn;
    assert.equal(x.fn, y.fn, where + ' function');
    assert.equal(x.inputHashBefore, y.inputHashBefore, where + ' input state hash');
    assert.equal(x.inputHashAfter, y.inputHashAfter, where + ' post-call input hash');
    compareArgsPresence(where, x.args as unknown as Record<string, unknown>,
      y.args as unknown as Record<string, unknown>,
      ['versionsFingerprint', 'permit', 'command', 'target', 'context', 'attemptId']);
    const diff = firstDifference(x.result, y.result);
    assert.equal(diff, undefined, where + ' result differs at ' + JSON.stringify(diff));
  }
}

function compareOptional(where: string, name: string, left: unknown, right: unknown): void {
  const leftState = fieldState({ value: left }, 'value');
  const rightState = fieldState({ value: right }, 'value');
  assert.equal(leftState, rightState, where + ' ' + name + ' presence differs (left=' + leftState + ', right=' + rightState + ')');
  if (leftState !== 'value') return;
  const diff = firstDifference(left, right);
  assert.equal(diff, undefined, where + ' ' + name + ' differs at ' + JSON.stringify(diff));
}

/** R2: presence-aware field comparator used on the actual argument bag of a call record. */
export function compareArgsPresence(label: string, refArgs: Record<string, unknown>, obsArgs: Record<string, unknown>,
  names: readonly string[]): void {
  for (const name of names) {
    const leftState = fieldState(refArgs, name);
    const rightState = fieldState(obsArgs, name);
    assert.equal(leftState, rightState, label + ' ' + name + ' presence differs (left=' + leftState + ', right=' + rightState + ')');
    if (leftState !== 'value') continue;
    const diff = firstDifference(refArgs[name], obsArgs[name]);
    assert.equal(diff, undefined, label + ' ' + name + ' differs at ' + JSON.stringify(diff));
  }
}

/** The real engine recorder used by every runtime; exported so the通 chain test drives the production wrapper. */
export function createRecordingEngine(inner: EngineApi, side: Side, versionsFingerprint: string,
  options: { retainAdvanceStates?: boolean; streamAdvanceInputs?: boolean; events?: () => number; seqRef?: { value: number };
    onAdvance?: (entry: AdvanceLogEntry, record: CallRecord) => void } = {}): { engine: EngineApi; calls: CallRecord[]; advanceLog: AdvanceLogEntry[] } {
  const calls: CallRecord[] = [];
  const advanceLog: AdvanceLogEntry[] = [];
  const engine = wrapEngine(inner, side, calls, versionsFingerprint, {
    ...options,
    onAdvance(entry, record) {
      advanceLog.push(entry);
      options.onAdvance?.(entry, record);
    },
  });
  return { engine, calls, advanceLog };
}

export interface RuntimeOptions {
  caseId: string;
  side: Side;
  seed: number;
  files: FilePort;
  write: (event: object) => void;
  retainAdvanceStates?: boolean;
  streamAdvanceInputs?: boolean;
  onAdvance?: (entry: AdvanceLogEntry) => void;
  onCall?: (call: CallRecord) => void;
  engineCallId?: () => number | undefined;
  seqRef?: { value: number };
}

export function createRuntime(options: RuntimeOptions): Runtime {
  const pack = loadPack();
  const clock = new Clock();
  const identity = new Identity(options.seed);
  const calls: CallRecord[] = [];
  const commits: CommitRecord[] = [];
  const loads: LoadRecord[] = [];
  const advanceLog: AdvanceLogEntry[] = [];
  const versionsFingerprint = canonicalHash(pack.config);
  const domainKey = options.caseId + '.' + options.side.toLowerCase();
  const observer = options.side === 'OBS' ? monitor(options.write, {
    hashStates: true, callId: options.engineCallId,
  }) : undefined;
  const repo = new Cp1Repository({
    domain: domainKey, files: options.files, lock: serializeLock(), versions: pack.resolver,
    usage: 'SIMULATOR', newId: () => identity.newId(), recoveryWall: () => clock.wallNowMs(),
  }, {
    onCommit(state, expected, result) {
      commits.push({
        expected, kind: result.kind,
        ...(result.kind === 'COMMITTED' ? { revision: result.revision } : {}),
        ...('detail' in result && result.detail !== undefined ? { detail: result.detail } : {}),
        stateHash: canonicalHash(state),
      });
      observer?.committed(state, expected, result);
    },
    onLoad(result) {
      loads.push({
        kind: result.kind,
        ...(result.kind === 'VALID' ? { revision: result.revision, epoch: result.epoch, stateHash: canonicalHash(result.state) } : {}),
        result,
      });
    },
  });
  const inner: EngineApi = observer === undefined ? createProductionFishingEngine() : observer.engine;
  const options_: Parameters<typeof wrapEngine>[4] = {
    events: observer === undefined ? undefined : () => observer.totals.candidateEvents,
    ...(options.retainAdvanceStates === undefined ? {} : { retainAdvanceStates: options.retainAdvanceStates }),
    ...(options.streamAdvanceInputs === undefined ? {} : { streamAdvanceInputs: options.streamAdvanceInputs }),
    ...(options.seqRef === undefined ? {} : { seqRef: options.seqRef }),
    onAdvance(entry, record) {
      advanceLog.push(entry);
      options.onAdvance?.(entry);
      options.onCall?.(record);
    },
  };
  const wrap = (side: Side) => wrapEngine(inner, side, calls, versionsFingerprint, options_);
  const app = createGameApplication({
    versions: pack.resolver, engine: wrap(options.side),
    save: repo, deleteEvidence: repo, clock, identity, storageDomain: domainKey, usage: 'SIMULATOR',
  });
  const runtime: Runtime = {
    side: options.side, pack, clock, identity, repo, app, calls, commits, loads, advanceLog, versionsFingerprint, domainKey,
    ...(observer === undefined ? {} : { observer }),
    factory() {
      return createGameApplication({
        versions: pack.resolver, engine: wrap(options.side),
        save: repo, deleteEvidence: repo, clock, identity, storageDomain: domainKey, usage: 'SIMULATOR',
      });
    },
  };
  return runtime;
}

function describeMismatch(label: string, what: string, left: unknown, right: unknown): never {
  const diff = firstDifference(left, right);
  throw new Error(label + ': ' + what + ' differs at ' + JSON.stringify(diff));
}

export interface PairOptions {
  caseId: string;
  seed: number;
  refFiles: FilePort;
  obsFiles: FilePort;
  obsWrite: (event: object) => void;
  retainRefAdvanceStates?: boolean;
  onAdvance?: (side: Side, entry: AdvanceLogEntry) => void;
  onCall?: (side: Side, call: CallRecord) => void;
  onCommand?: (event: { envelope: { command: Command; expectedRevision: Nat; seq: Nat }; reply: Result<CommandReply> }) => void;
  obsEngineCallId?: () => number | undefined;
  obsSeqRef?: { value: number };
}

export class Pair {
  readonly caseId: string;
  readonly ref: Runtime;
  readonly obs: Runtime;
  readonly steps: { label: string; refCalls: number; obsCalls: number }[] = [];
  #onCommand?: PairOptions['onCommand'];

  constructor(options: PairOptions) {
    this.caseId = options.caseId;
    this.ref = createRuntime({
      caseId: options.caseId, side: 'REF', seed: options.seed, files: options.refFiles, write: () => {},
      ...(options.retainRefAdvanceStates === undefined ? {} : { retainAdvanceStates: options.retainRefAdvanceStates }),
      ...(options.onAdvance === undefined ? {} : { onAdvance: entry => options.onAdvance!('REF', entry) }),
    });
    this.obs = createRuntime({
      caseId: options.caseId, side: 'OBS', seed: options.seed, files: options.obsFiles, write: options.obsWrite,
      retainAdvanceStates: false,
      streamAdvanceInputs: true,
      ...(options.onAdvance === undefined ? {} : { onAdvance: entry => options.onAdvance!('OBS', entry) }),
      ...(options.onCall === undefined ? {} : { onCall: call => options.onCall!('OBS', call) }),
      ...(options.obsEngineCallId === undefined ? {} : { engineCallId: options.obsEngineCallId }),
      ...(options.obsSeqRef === undefined ? {} : { seqRef: options.obsSeqRef }),
    });
    this.#onCommand = options.onCommand;
  }

  get read(): ReadApi { return this.ref.app.read; }
  get pack(): Pack { return this.ref.pack; }
  get observerTotals() { return this.obs.observer?.totals; }

  async prime(state: GameState): Promise<void> {
    for (const runtime of [this.ref, this.obs]) {
      const begun = await runtime.repo.beginEpoch(state.saveEpoch);
      assert(begun.ok, 'prime beginEpoch: ' + JSON.stringify(begun));
      const committed = await runtime.repo.commit(state, null);
      assert.equal(committed.kind, 'COMMITTED', 'prime initial commit');
    }
  }

  clockTo(ms: number): void {
    this.ref.clock.advanceTo(ms);
    this.obs.clock.advanceTo(ms);
  }

  #recordStep(label: string): void {
    // The comparator consumes the newly recorded batch, then the batch is dropped so memory
    // stays bounded by one step instead of the whole run.
    const refBatch = this.ref.calls.splice(0, this.ref.calls.length);
    const obsBatch = this.obs.calls.splice(0, this.obs.calls.length);
    compareCallRecords(label, refBatch, obsBatch);
    this.#compareCommits(label);
    this.#compareLoads(label);
    this.#compareViews(label);
    this.steps.push({ label, refCalls: refBatch.length, obsCalls: obsBatch.length });
  }

  #compareCommits(label: string): void {
    const a = this.ref.commits.splice(0, this.ref.commits.length);
    const b = this.obs.commits.splice(0, this.obs.commits.length);
    assert.equal(a.length, b.length, label + ': commit count');
    for (let index = 0; index < a.length; index++) {
      const x = a[index];
      const y = b[index];
      assert.equal(x.kind, y.kind, label + ': commit kind');
      assert.equal(x.revision ?? null, y.revision ?? null, label + ': physical revision');
      assert.equal(x.expected ?? null, y.expected ?? null, label + ': commit expected revision');
      assert.equal(x.stateHash, y.stateHash, label + ': commit state hash');
      assert.equal(x.detail ?? null, y.detail ?? null, label + ': commit detail');
    }
  }

  #compareLoads(label: string): void {
    const a = this.ref.loads.splice(0, this.ref.loads.length);
    const b = this.obs.loads.splice(0, this.obs.loads.length);
    assert.equal(a.length, b.length, label + ': load count');
    for (let index = 0; index < a.length; index++) {
      try {
        assert.deepStrictEqual(a[index].result, b[index].result);
      } catch {
        describeMismatch(label + ' load #' + index, 'load result', a[index].result, b[index].result);
      }
    }
  }

  #compareViews(label: string): void {
    const left = this.ref.app.read;
    const right = this.obs.app.read;
    const views: [string, () => unknown][] = [
      ['commandMetadata', () => left.commandMetadata()],
      ['player', () => left.player()], ['fishing', () => left.fishing()], ['policies', () => left.policies()],
      ['inventory', () => left.inventory()], ['statistics', () => left.statistics()],
      ['persistence', () => left.persistence()], ['equipmentCatalog', () => left.equipmentCatalog()],
      ['offers', () => left.offers()], ['regions', () => left.regions()], ['tanks', () => left.tanks()],
      ['tankCatalog', () => left.tankCatalog()], ['achievements', () => left.achievements()],
      ['discoveries', () => left.discoveries()],
    ];
    const mirrors: [string, () => unknown][] = [
      ['commandMetadata', () => right.commandMetadata()],
      ['player', () => right.player()], ['fishing', () => right.fishing()], ['policies', () => right.policies()],
      ['inventory', () => right.inventory()], ['statistics', () => right.statistics()],
      ['persistence', () => right.persistence()], ['equipmentCatalog', () => right.equipmentCatalog()],
      ['offers', () => right.offers()], ['regions', () => right.regions()], ['tanks', () => right.tanks()],
      ['tankCatalog', () => right.tankCatalog()], ['achievements', () => right.achievements()],
      ['discoveries', () => right.discoveries()],
    ];
    for (let index = 0; index < views.length; index++) {
      const [name, getLeft] = views[index];
      const [, getRight] = mirrors[index];
      const l = getLeft();
      const r = getRight();
      const diff = firstDifference(l, r);
      if (diff !== undefined) describeMismatch(label + ' view', name, l, r);
    }
    // R2: follow real paging cursors so identical first pages with different later pages are caught.
    const paged: [string, (cursor?: string) => unknown, (cursor?: string) => unknown][] = [
      ['fishPage', cursor => left.fish({ limit: 50, sort: 'TIME_DESC', ...(cursor === undefined ? {} : { cursor }) }),
        cursor => right.fish({ limit: 50, sort: 'TIME_DESC', ...(cursor === undefined ? {} : { cursor }) })],
      ['reports', cursor => left.reports({ limit: 20, ...(cursor === undefined ? {} : { cursor }) }),
        cursor => right.reports({ limit: 20, ...(cursor === undefined ? {} : { cursor }) })],
      ['records', cursor => left.records({ limit: 20, ...(cursor === undefined ? {} : { cursor }) }),
        cursor => right.records({ limit: 20, ...(cursor === undefined ? {} : { cursor }) })],
      ['encyclopedia', cursor => left.encyclopedia({ limit: 20, ...(cursor === undefined ? {} : { cursor }) }),
        cursor => right.encyclopedia({ limit: 20, ...(cursor === undefined ? {} : { cursor }) })],
    ];
    for (const [name, fetchLeft, fetchRight] of paged) {
      comparePages(label + ' view ' + name, cursor => fetchLeft(cursor), cursor => fetchRight(cursor));
    }
  }

  async initialize(): Promise<void> {
    const ref = await this.ref.app.initialize();
    const obs = await this.obs.app.initialize();
    try {
      assert.deepStrictEqual(ref, obs);
    } catch {
      describeMismatch('initialize', 'result', ref, obs);
    }
    this.#recordStep('initialize');
  }

  async dispatch(command: Command): Promise<Result<CommandReply>> {
    const m1 = this.ref.app.read.commandMetadata();
    const m2 = this.obs.app.read.commandMetadata();
    if (canonicalHash(m1) !== canonicalHash(m2)) describeMismatch('dispatch', 'metadata', m1, m2);
    const envelope = { command, expectedRevision: m1.revision, seq: m1.nextSeq };
    const refReply = await this.ref.app.dispatch({ command, expectedRevision: m1.revision, seq: m1.nextSeq });
    const obsReply = await this.obs.app.dispatch({ command, expectedRevision: m2.revision, seq: m2.nextSeq });
    try {
      assert.deepStrictEqual(refReply, obsReply);
    } catch {
      describeMismatch('dispatch ' + command.type, 'reply', refReply, obsReply);
    }
    this.#onCommand?.({ envelope, reply: refReply });
    this.#recordStep('dispatch:' + command.type);
    return refReply;
  }

  async tick(): Promise<void> {
    const ref = await this.ref.app.tick();
    const obs = await this.obs.app.tick();
    try {
      assert.deepStrictEqual(ref, obs);
    } catch {
      describeMismatch('tick', 'result', ref, obs);
    }
    this.#recordStep('tick');
  }

  async onHide(): Promise<void> {
    const ref = await this.ref.app.onHide();
    const obs = await this.obs.app.onHide();
    try {
      assert.deepStrictEqual(ref, obs);
    } catch {
      describeMismatch('onHide', 'result', ref, obs);
    }
    this.#recordStep('onHide');
  }

  async onShow(): Promise<void> {
    const ref = await this.ref.app.onShow();
    const obs = await this.obs.app.onShow();
    try {
      assert.deepStrictEqual(ref, obs);
    } catch {
      describeMismatch('onShow', 'result', ref, obs);
    }
    this.#recordStep('onShow');
  }

  async reopen(): Promise<void> {
    for (const runtime of [this.ref, this.obs]) {
      runtime.app = runtime.factory();
      const result = await runtime.app.initialize();
      assert(result.ok, 'reopen initialize failed: ' + JSON.stringify(result));
      assert.equal(result.data.state, 'RUNNING', 'reopen run state');
    }
    this.#recordStep('reopen');
  }

  failNext(): void {
    this.ref.repo.failNextCommit();
    this.obs.repo.failNextCommit();
  }

  async load(): Promise<LoadResult> {
    const ref = await this.ref.repo.load();
    const obs = await this.obs.repo.load();
    try {
      assert.deepStrictEqual(ref, obs);
    } catch {
      describeMismatch('load', 'load result', ref, obs);
    }
    assert.equal(ref.kind, 'VALID', 'load must be VALID for the paired domain');
    // Drop the load records produced by this explicit load; they were compared directly above.
    this.ref.loads.splice(0, this.ref.loads.length);
    this.obs.loads.splice(0, this.obs.loads.length);
    return ref;
  }
}

export interface SettleRow { attemptId: string; settlement: unknown }
export type { SettleInputFacts };
