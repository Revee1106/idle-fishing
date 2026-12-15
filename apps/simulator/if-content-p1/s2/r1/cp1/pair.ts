import assert from 'node:assert/strict';
import { createGameApplication } from '@idle-fishing/game-application';
import type { GameApplication, SaveDomainLock } from '@idle-fishing/game-application';
import { createFishingEngine, createProductionFishingEngine } from '@idle-fishing/game-core/engine';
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

export interface CallRecord {
  seq: number;
  fn: EngineName;
  side: Side;
  inputHash: string;
  inputState?: Readonly<GameState>;
  target?: number;
  context?: { mode: string; maxNodes: number; deadline?: number; allowStartAtTarget?: boolean };
  rawContext?: AdvanceContext;
  command?: Command;
  attemptId?: string;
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
  domainKey: string;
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

function wrapEngine(inner: EngineApi, side: Side, calls: CallRecord[], retainInputs: boolean,
  events?: () => number): EngineApi {
  let seq = 0;
  function record<T>(fn: EngineName, state: Readonly<GameState>, extra: Partial<CallRecord>, run: () => Result<T>): Result<T> {
    const eventsBefore = events?.();
    const result = run();
    const eventsAfter = events?.();
    calls.push({
      seq: ++seq, fn, side, inputHash: canonicalHash(state),
      ...(retainInputs ? { inputState: state } : {}),
      ...extra, ...(eventsBefore === undefined ? {} : { eventsBefore }), ...(eventsAfter === undefined ? {} : { eventsAfter }),
      result: result as Result<unknown>,
    });
    return result;
  }
  return {
    tryStart: (state, versions, permit) => record('tryStart', state, {}, () => inner.tryStart(state, versions, permit)),
    applyCommand: (state, command, versions) =>
      record('applyCommand', state, { command }, () => inner.applyCommand(state, command, versions)),
    advanceUntil: (state, target, context) =>
      record('advanceUntil', state, {
        target,
        rawContext: context,
        context: { mode: context.mode, maxNodes: context.maxNodes,
          ...(context.deadline === undefined ? {} : { deadline: context.deadline }),
          ...(context.allowStartAtTarget === undefined ? {} : { allowStartAtTarget: context.allowStartAtTarget }) },
      }, () => inner.advanceUntil(state, target, context)),
    settleAttempt: (state, attemptId, versions) =>
      record('settleAttempt', state, { attemptId }, () => inner.settleAttempt(state, attemptId, versions)),
  };
}

export interface RuntimeOptions {
  caseId: string;
  side: Side;
  seed: number;
  files: FilePort;
  write: (event: object) => void;
  retainInputs: boolean;
}

export function createRuntime(options: RuntimeOptions): Runtime {
  const pack = loadPack();
  const clock = new Clock();
  const identity = new Identity(options.seed);
  const calls: CallRecord[] = [];
  const commits: CommitRecord[] = [];
  const loads: LoadRecord[] = [];
  const domainKey = options.caseId + '.' + options.side.toLowerCase();
  const observer = options.side === 'OBS' ? monitor(options.write, { hashStates: true }) : undefined;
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
  const app = createGameApplication({
    versions: pack.resolver, engine: wrapEngine(inner, options.side, calls, options.retainInputs,
      observer === undefined ? undefined : () => observer.totals.candidateEvents),
    save: repo, deleteEvidence: repo, clock, identity, storageDomain: domainKey, usage: 'SIMULATOR',
  });
  const runtime: Runtime = {
    side: options.side, pack, clock, identity, repo, app, calls, commits, loads, domainKey,
    ...(observer === undefined ? {} : { observer }),
    factory() {
      return createGameApplication({
        versions: pack.resolver, engine: wrapEngine(inner, options.side, calls, options.retainInputs,
          observer === undefined ? undefined : () => observer.totals.candidateEvents),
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

export class Pair {
  readonly caseId: string;
  readonly ref: Runtime;
  readonly obs: Runtime;
  #calls = { REF: 0, OBS: 0 };
  #commits = { REF: 0, OBS: 0 };
  #loads = { REF: 0, OBS: 0 };
  readonly steps: { label: string; refCalls: [number, number]; obsCalls: [number, number] }[] = [];

  constructor(options: { caseId: string; seed: number; refFiles: FilePort; obsFiles: FilePort; obsWrite: (event: object) => void }) {
    this.caseId = options.caseId;
    this.ref = createRuntime({ caseId: options.caseId, side: 'REF', seed: options.seed, files: options.refFiles, write: () => {}, retainInputs: true });
    this.obs = createRuntime({ caseId: options.caseId, side: 'OBS', seed: options.seed, files: options.obsFiles, write: options.obsWrite, retainInputs: false });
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
    const refFrom = this.#calls.REF, obsFrom = this.#calls.OBS;
    this.#compareCalls(label);
    this.#compareCommits(label);
    this.#compareLoads(label);
    this.#compareViews(label);
    this.steps.push({ label, refCalls: [refFrom, this.#calls.REF], obsCalls: [obsFrom, this.#calls.OBS] });
  }

  #compareCalls(label: string): void {
    const a = this.ref.calls.slice(this.#calls.REF);
    const b = this.obs.calls.slice(this.#calls.OBS);
    assert.equal(a.length, b.length, label + ': engine call count ' + a.length + ' vs ' + b.length);
    for (let index = 0; index < a.length; index++) {
      const x = a[index];
      const y = b[index];
      assert.equal(x.fn, y.fn, label + ': call #' + index + ' function');
      assert.equal(x.inputHash, y.inputHash, label + ': call #' + index + ' ' + x.fn + ' input state hash');
      if (x.target !== y.target) describeMismatch(label, 'advance target', x.target, y.target);
      if (x.command !== undefined || y.command !== undefined) {
        if (canonicalHash(x.command) !== canonicalHash(y.command)) describeMismatch(label, 'command', x.command, y.command);
      }
      if (x.attemptId !== y.attemptId) describeMismatch(label, 'attempt id', x.attemptId, y.attemptId);
      if (canonicalHash(x.context) !== canonicalHash(y.context)) describeMismatch(label, 'advance context', x.context, y.context);
      try {
        assert.deepStrictEqual(x.result, y.result);
      } catch {
        describeMismatch(label + ' call #' + index + ' ' + x.fn, 'result', x.result, y.result);
      }
    }
    this.#calls.REF += a.length;
    this.#calls.OBS += b.length;
  }

  #compareCommits(label: string): void {
    const a = this.ref.commits.slice(this.#commits.REF);
    const b = this.obs.commits.slice(this.#commits.OBS);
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
    this.#commits.REF += a.length;
    this.#commits.OBS += b.length;
  }

  #compareLoads(label: string): void {
    const a = this.ref.loads.slice(this.#loads.REF);
    const b = this.obs.loads.slice(this.#loads.OBS);
    assert.equal(a.length, b.length, label + ': load count');
    for (let index = 0; index < a.length; index++) {
      try {
        assert.deepStrictEqual(a[index].result, b[index].result);
      } catch {
        describeMismatch(label + ' load #' + index, 'load result', a[index].result, b[index].result);
      }
    }
    this.#loads.REF += a.length;
    this.#loads.OBS += b.length;
  }

  #compareViews(label: string): void {
    const left = this.ref.app.read;
    const right = this.obs.app.read;
    const pairs: [string, () => unknown][] = [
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
    for (let index = 0; index < pairs.length; index++) {
      const [name, getLeft] = pairs[index];
      const [, getRight] = mirrors[index];
      const l = getLeft();
      const r = getRight();
      if (canonicalHash(l) !== canonicalHash(r)) describeMismatch(label + ' view', name, l, r);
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
    const refReply = await this.ref.app.dispatch({ command, expectedRevision: m1.revision, seq: m1.nextSeq });
    const obsReply = await this.obs.app.dispatch({ command, expectedRevision: m2.revision, seq: m2.nextSeq });
    try {
      assert.deepStrictEqual(refReply, obsReply);
    } catch {
      describeMismatch('dispatch ' + command.type, 'reply', refReply, obsReply);
    }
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
    this.#recordStep('load');
    return ref;
  }
}

export interface SoloOptions {
  caseId: string;
  seed: number;
  files: FilePort;
  write?: (event: object) => void;
}

/** Replay/solo runtime: fresh domain on the unwrapped production engine with per-settlement double-run. */
export class Solo {
  readonly caseId: string;
  readonly rt: Runtime;
  readonly settled: { attemptId: string; settlement: unknown; stateHash: string }[] = [];

  constructor(options: SoloOptions) {
    const pack = loadPack();
    const clock = new Clock();
    const identity = new Identity(options.seed);
    const calls: CallRecord[] = [];
    const commits: CommitRecord[] = [];
    const loads: LoadRecord[] = [];
    const domainKey = options.caseId + '.replay';
    const production = createProductionFishingEngine();
    const replayed: { attemptId: string; settlement: unknown; stateHash: string }[] = [];
    const hook = createFishingEngine((input, attemptId, versions) => {
      const first = production.settleAttempt(input, attemptId, versions);
      const second = production.settleAttempt(JSON.parse(JSON.stringify(input)) as GameState, attemptId, versions);
      try {
        assert.deepStrictEqual(first, second);
      } catch {
        describeMismatch('settle replay ' + attemptId, 'independent production settle', first, second);
      }
      if (first.ok) {
        replayed.push({ attemptId, settlement: first.data.settlement, stateHash: canonicalHash(first.data.state) });
      }
      return first;
    });
    const engine: EngineApi = {
      tryStart: (state, versions, permit) => production.tryStart(state, versions, permit),
      applyCommand: (state, command, versions) => production.applyCommand(state, command, versions),
      advanceUntil: (state, target, context) => hook.advanceUntil(state, target, context),
      settleAttempt: (state, attemptId, versions) => production.settleAttempt(state, attemptId, versions),
    };
    const repo = new Cp1Repository({
      domain: domainKey, files: options.files, lock: serializeLock(), versions: pack.resolver,
      usage: 'SIMULATOR', newId: () => identity.newId(), recoveryWall: () => clock.wallNowMs(),
    }, {
      onCommit(state, expected, result) {
        commits.push({ expected, kind: result.kind,
          ...(result.kind === 'COMMITTED' ? { revision: result.revision } : {}),
          ...('detail' in result && result.detail !== undefined ? { detail: result.detail } : {}),
          stateHash: canonicalHash(state) });
      },
      onLoad(result) {
        loads.push({ kind: result.kind,
          ...(result.kind === 'VALID' ? { revision: result.revision, epoch: result.epoch, stateHash: canonicalHash(result.state) } : {}),
          result });
      },
    });
    const wrapped = wrapEngine(engine, 'REF', calls, false);
    const app = createGameApplication({
      versions: pack.resolver, engine: wrapped, save: repo, deleteEvidence: repo, clock, identity,
      storageDomain: domainKey, usage: 'SIMULATOR',
    });
    this.caseId = options.caseId;
    this.settled = replayed;
    this.rt = {
      side: 'REF', pack, clock, identity, repo, app, calls, commits, loads, domainKey,
      factory: () => createGameApplication({
        versions: pack.resolver, engine: wrapEngine(engine, 'REF', calls, false),
        save: repo, deleteEvidence: repo, clock, identity, storageDomain: domainKey, usage: 'SIMULATOR',
      }),
    };
  }

  get read(): ReadApi { return this.rt.app.read; }
  get pack(): Pack { return this.rt.pack; }
  async prime(state: GameState): Promise<void> {
    const begun = await this.rt.repo.beginEpoch(state.saveEpoch);
    assert(begun.ok, 'solo prime beginEpoch: ' + JSON.stringify(begun));
    const committed = await this.rt.repo.commit(state, null);
    assert.equal(committed.kind, 'COMMITTED', 'solo prime initial commit');
  }
  clockTo(ms: number): void { this.rt.clock.advanceTo(ms); }
  async initialize(): Promise<void> {
    const result = await this.rt.app.initialize();
    assert(result.ok, 'solo initialize failed: ' + JSON.stringify(result));
  }
  async dispatch(command: Command): Promise<Result<CommandReply>> {
    const meta = this.rt.app.read.commandMetadata();
    return this.rt.app.dispatch({ command, expectedRevision: meta.revision, seq: meta.nextSeq });
  }
  async tick(): Promise<void> {
    const result = await this.rt.app.tick();
    assert(result.ok, 'solo tick failed: ' + JSON.stringify(result));
  }
  async onHide(): Promise<void> {
    const result = await this.rt.app.onHide();
    assert(result.ok, 'solo onHide failed: ' + JSON.stringify(result));
  }
  async onShow(): Promise<void> {
    const result = await this.rt.app.onShow();
    assert(result.ok, 'solo onShow failed: ' + JSON.stringify(result));
  }
  async reopen(): Promise<void> {
    this.rt.app = this.rt.factory();
    const result = await this.rt.app.initialize();
    assert(result.ok && result.data.state === 'RUNNING', 'solo reopen');
  }
  failNext(): void { this.rt.repo.failNextCommit(); }
  async load(): Promise<LoadResult> {
    const result = await this.rt.repo.load();
    assert.equal(result.kind, 'VALID', 'solo load');
    return result;
  }
}

export interface SettleRow { attemptId: string; settlement: unknown }
export type { SettleInputFacts };
