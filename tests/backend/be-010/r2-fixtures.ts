/**
 * BE-010-R2 shared fixtures: real persistent ApplicationApi over the BE-009
 * Node FilePort adapter, deterministic clock/timers, physical slot inspection
 * and legal pre-state builders. Test content only.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type {
  AdTarget, Command, CommandReply, ConfigSnapshot, ConfigUsage, FilePort, GameState, LifecycleProvider,
  Result, VersionResolver,
} from '@idle-fishing/contracts';
import { createProductionFishingEngine, initializeState } from '../../../packages/game-core/src/engine/index.ts';
import {
  ThreeSlotSaveRepository, createPersistentGameApplication, type AdTimers, type GameApplication, type SaveDomainLock,
} from '../../../packages/game-application/src/index.ts';
import { slots } from '../../../packages/game-application/src/save-format.ts';
import { canonicalStringify } from '../../../packages/game-config/src/index.ts';
import { applyAdReward } from '../../../packages/game-application/src/ad-reward.ts';
import { FakeAdProvider, FakeClock, FakeTimers } from '../be-008/fixtures.ts';
import { openNodeStore } from '../be-009/node-store.ts';

export const R2_DOMAIN = 'be010-r2';
export const R2_USAGE: ConfigUsage = 'AUTOMATED_TEST';
export const R2_EPOCH = 'r2.epoch';

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function flush(times = 3): Promise<void> {
  let chain = Promise.resolve();
  for (let index = 0; index < times; index += 1) chain = chain.then(() => new Promise<void>(resolve => setImmediate(resolve)));
  return chain;
}

export function initialFor(cfg: ConfigSnapshot, at = cfg.world.anchorRealMs): GameState {
  return initializeState(cfg, { playerId: 'r2.player', saveEpoch: R2_EPOCH, rootSeed: 89, at });
}

export function adVerifier(versions: VersionResolver, usage: ConfigUsage = R2_USAGE) {
  return (before: Readonly<GameState>, after: Readonly<GameState>): boolean => {
    try {
      return canonicalStringify(applyAdReward(before, versions, usage)) === canonicalStringify(after);
    } catch {
      return false;
    }
  };
}

/** Immutable-on-write wrapper: the injected failure runs before the real write. */
export function failingFiles(base: FilePort, fail: (name: string, text: string) => Error | null): FilePort {
  return {
    read: (name) => base.read(name),
    list: (name) => base.list(name),
    remove: (name) => base.remove(name),
    async write(name, text) {
      const error = fail(name, text);
      if (error) throw error;
      await base.write(name, text);
    },
  };
}

/** Wrapper that performs the real write and then reports a synthetic failure. */
export function uncertainFiles(base: FilePort, after: (name: string, text: string) => Error | null): FilePort {
  return {
    read: (name) => base.read(name),
    list: (name) => base.list(name),
    remove: (name) => base.remove(name),
    async write(name, text) {
      await base.write(name, text);
      const error = after(name, text);
      if (error) throw error;
    },
  };
}

export class FakeLifecycle implements LifecycleProvider {
  private readonly listeners = new Set<(event: 'SHOW' | 'HIDE') => void>();

  subscribe(listener: (event: 'SHOW' | 'HIDE') => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  emit(event: 'SHOW' | 'HIDE'): void {
    for (const listener of [...this.listeners]) listener(event);
  }
}

export interface PhysicalRecord {
  readonly slot: number;
  readonly revision: string;
  readonly epoch: string;
  readonly state: GameState;
}

/** Every committed physical payload, newest first. */
export async function physicalRecords(files: FilePort): Promise<PhysicalRecord[]> {
  const records: PhysicalRecord[] = [];
  for (let slot = 0; slot < slots.length; slot += 1) {
    const raw = await files.read(slots[slot]!);
    if (raw === null) continue;
    const envelope = JSON.parse(raw) as { revision: string; epoch: string; payload: string };
    records.push({ slot, revision: envelope.revision, epoch: envelope.epoch, state: JSON.parse(envelope.payload) as GameState });
  }
  return records.sort((a, b) => (BigInt(a.revision) < BigInt(b.revision) ? 1 : BigInt(a.revision) > BigInt(b.revision) ? -1 : 0));
}

export async function newestPhysical(files: FilePort): Promise<GameState | undefined> {
  return (await physicalRecords(files))[0]?.state;
}

export interface R2Seed {
  /** Runs against the raw repository before any ApplicationApi opens the domain. */
  readonly mutate?: (state: GameState) => void;
  readonly clock?: FakeClock;
}

/** Test timer port: deterministic timers additionally expose a manual delay runner. */
export interface R2Timers extends AdTimers {
  runDelay(maxDelayMs: number): void;
}

export interface R2Options {
  readonly dir?: string;
  readonly files?: FilePort;
  readonly versions?: VersionResolver;
  readonly ad?: FakeAdProvider;
  readonly timers?: R2Timers;
  readonly clock?: FakeClock;
  readonly lifecycle?: LifecycleProvider;
  readonly usage?: ConfigUsage;
  readonly domain?: string;
  readonly seed?: R2Seed;
  readonly init?: boolean;
}

export interface R2Env {
  readonly app: GameApplication;
  readonly cfg: ConfigSnapshot;
  readonly versions: VersionResolver;
  readonly clock: FakeClock;
  readonly ad: FakeAdProvider;
  readonly timers: R2Timers;
  readonly files: FilePort;
  readonly lock: SaveDomainLock;
  readonly domain: string;
  readonly dir: string;
  send(command: Command): Promise<Result<CommandReply>>;
  begin(target: AdTarget): Promise<Result<CommandReply>>;
  complete(requestId: string, offsetMs?: number): void;
  deliver(requestId: string, offsetMs: number, result?: 'COMPLETED' | 'CANCELLED' | 'FAILED'): void;
  physical(): Promise<PhysicalRecord[]>;
  newest(): Promise<GameState | undefined>;
  reopen(overrides?: { files?: FilePort; ad?: FakeAdProvider; timers?: R2Timers; init?: boolean }): Promise<R2Env>;
  dispose(): Promise<void>;
}

async function seedDomain(
  cfg: ConfigSnapshot, files: FilePort, lock: SaveDomainLock, domain: string, versions: VersionResolver,
  mutate: ((state: GameState) => void) | undefined, clock: FakeClock,
): Promise<void> {
  const repo = new ThreeSlotSaveRepository({
    domain, files, lock, versions, newId: randomUUID, usage: R2_USAGE, adRewardVerifier: adVerifier(versions),
  });
  assert.equal((await repo.beginEpoch(R2_EPOCH)).ok, true);
  const state = initialFor(cfg, clock.wallNowMs());
  const seeded = mutate === undefined ? state : (() => { const copy = clone(state); mutate(copy); return copy; })();
  assert.equal((await repo.commit(seeded, null)).kind, 'COMMITTED');
}

function build(cfg: ConfigSnapshot, dir: string, files: FilePort, lock: SaveDomainLock, options: {
  versions: VersionResolver; clock: FakeClock; ad: FakeAdProvider; timers: R2Timers;
  lifecycle: LifecycleProvider | undefined; domain: string;
}): R2Env {
  const app = createPersistentGameApplication({
    versions: options.versions,
    engine: createProductionFishingEngine(),
    storage: { files, lock },
    storageDomain: options.domain,
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: options.clock,
    ad: options.ad,
    timers: options.timers,
    usage: R2_USAGE,
    ...(options.lifecycle === undefined ? {} : { lifecycle: options.lifecycle }),
  });
  const send = async (command: Command): Promise<Result<CommandReply>> => {
    const current = app.read.commandMetadata();
    return app.dispatch({ seq: current.nextSeq, expectedRevision: current.revision, command });
  };
  const env: R2Env = {
    app, cfg, versions: options.versions, clock: options.clock, ad: options.ad, timers: options.timers,
    files, lock, domain: options.domain, dir, send,
    begin: (target) => send({ type: 'BEGIN_AD', target }),
    complete: (requestId, offsetMs = 100) => {
      options.timers.runDelay(0);
      options.clock.advance(offsetMs);
      options.ad.emit(requestId, {
        result: 'COMPLETED',
        receivedAtMonotonicMs: options.clock.monotonicNowMs(),
        receivedAtWallMs: options.clock.wallNowMs(),
      });
    },
    deliver: (requestId, offsetMs, result = 'COMPLETED') => {
      options.clock.advance(offsetMs);
      options.ad.emit(requestId, {
        result,
        receivedAtMonotonicMs: options.clock.monotonicNowMs(),
        receivedAtWallMs: options.clock.wallNowMs(),
      });
    },
    physical: () => physicalRecords(files),
    newest: () => newestPhysical(files),
    reopen: async (overrides) => makeEnv(cfg, {
      dir, files: overrides?.files ?? files, lock, versions: options.versions, clock: options.clock,
      ad: overrides?.ad ?? new FakeAdProvider(), timers: overrides?.timers ?? new FakeTimers(),
      lifecycle: options.lifecycle, domain: options.domain, init: overrides?.init ?? true,
    }),
    dispose: async () => { await rm(dir, { recursive: true, force: true }); },
  };
  return env;
}

type OpenedEnv = R2Env;

async function makeEnv(cfg: ConfigSnapshot, input: {
  dir: string; files: FilePort; lock: SaveDomainLock; versions: VersionResolver; clock: FakeClock;
  ad: FakeAdProvider; timers: R2Timers; lifecycle: LifecycleProvider | undefined; domain: string;
  init: boolean;
}): Promise<OpenedEnv> {
  const env = build(cfg, input.dir, input.files, input.lock, {
    versions: input.versions, clock: input.clock, ad: input.ad, timers: input.timers,
    lifecycle: input.lifecycle, domain: input.domain,
  });
  if (input.init) {
    const init = await env.app.initialize();
    assert.ok(init.ok, JSON.stringify(init));
  }
  return env;
}

/** Opens a fresh temporary persistent domain (optionally seeded) and initializes it. */
export async function makeR2Env(cfg: ConfigSnapshot, options: R2Options = {}): Promise<R2Env> {
  const dir = options.dir ?? await mkdtemp(join(tmpdir(), 'idle-fishing-be010-r2-'));
  const store = await openNodeStore(dir);
  const clock = options.seed?.clock ?? options.clock ?? new FakeClock(cfg.world.anchorRealMs);
  const files = options.files ?? store.files;
  const versions = options.versions ?? versionsForLocal(cfg);
  const domain = options.domain ?? R2_DOMAIN;
  const ad = options.ad ?? new FakeAdProvider();
  const timers = options.timers ?? new FakeTimers();
  if (options.seed !== undefined) {
    await seedDomain(cfg, files, store.lock, domain, versions, options.seed.mutate, clock);
  }
  return makeEnv(cfg, {
    dir, files, lock: store.lock, versions, clock, ad, timers,
    lifecycle: options.lifecycle, domain, init: options.init ?? true,
  });
}

let versionCounter = 0;

/** Deterministic version resolver whose `current()` can be switched for migration tests. */
export function versionResolver(current: ConfigSnapshot, older: readonly ConfigSnapshot[] = []): VersionResolver & {
  setCurrent(next: ConfigSnapshot): void;
} {
  versionCounter += 1;
  let active = current;
  const registry = [current, ...older];
  return {
    current: () => active,
    get: (requested) => registry.find(({ version }) =>
      version.configVersion === requested.configVersion && version.schemaVersion === requested.schemaVersion &&
      version.engineVersion === requested.engineVersion),
    getManifest: () => undefined,
    setCurrent(next: ConfigSnapshot): void { active = next; },
  };
}

function versionsForLocal(cfg: ConfigSnapshot): VersionResolver {
  return versionResolver(cfg);
}

/** An ordinary confirmed commit: business time moves without any ad change. */
export function ordinaryStep(state: GameState, advanceMs = 1_000): GameState {
  const next = clone(state);
  next.cursorMs += advanceMs;
  next.clock.highWaterMs = Math.max(next.clock.highWaterMs, next.cursorMs);
  next.clock.lastWallMs = Math.max(next.clock.lastWallMs, Math.min(next.cursorMs, next.clock.highWaterMs));
  next.stateRevision = (BigInt(next.stateRevision) + 1n).toString();
  return next;
}

const engine = createProductionFishingEngine();

/** Advances through the real engine (environment, day rollover, quota trim). */
export function engineAdvance(cfg: ConfigSnapshot, state: GameState, target: number): GameState {
  let current = state;
  for (let slice = 0; slice < 64; slice += 1) {
    const step = engine.advanceUntil(current, target, {
      mode: 'ONLINE', versions: versionResolver(cfg), maxNodes: 10_000, allowStartAtTarget: false,
    });
    if (!step.ok) throw new Error(JSON.stringify(step.error));
    current = step.data.state;
    if (step.data.reachedTarget) break;
  }
  const next = clone(current);
  next.clock.highWaterMs = Math.max(next.clock.highWaterMs, next.cursorMs);
  next.clock.lastWallMs = Math.max(next.clock.lastWallMs, next.cursorMs);
  return next;
}

/** A legal closed/aggregate report with the formal claim window and locked values. */
export function legalReport(state: GameState, cfg: ConfigSnapshot, sequence = '1'): GameState['reports'][string] {
  const startedAt = state.cursorMs - 2_000;
  const endedAt = state.cursorMs - 1_000;
  return {
    id: `${state.saveEpoch}:report:${sequence}`,
    sessionId: `${state.saveEpoch}:offline:${sequence}`,
    startedAt, endedAt, deadline: state.cursorMs,
    acc: {
      fishingMs: 1_000, pausedMs: 0, lostMs: 0, attempts: '1', completedAttempts: '1', successes: '1',
      failures: {
        STRENGTH: '0', HOOK: '0', LINE_PHYSICAL: '0', ROD_PHYSICAL: '0', LINE_OPERATION: '0', ROD_OPERATION: '0',
      },
      empty: '0', replacement: '0', xp: '10', levels: '0', goldIn: '20', goldOut: '10',
      newFishAutoSaleGold: '20', consumedBaitReferenceGold: '10', fishValueGold: '20',
      baitUsed: {}, baitBought: {}, baitOverflow: {}, highlightArchiveIds: [], discoveryIds: [], achievementIds: [],
    },
    adEligibleGold: '10', adRewardGold: '1',
    claimExpiresAt: endedAt + cfg.ads.goldClaimWindowMs,
    adClaimed: false,
    configVersion: state.version.configVersion,
  };
}

/** Attaches a legal report and reserves its offline allocation sequence. */
export function attachReport(state: GameState, cfg: ConfigSnapshot, sequence = '1'): GameState['reports'][string] {
  const report = legalReport(state, cfg, sequence);
  state.reports[report.id] = report;
  if (BigInt(state.nextObjectSeq) <= BigInt(sequence)) state.nextObjectSeq = (BigInt(sequence) + 1n).toString();
  return report;
}

export function completedRequest(state: GameState, target: AdTarget, durationMs?: number): GameState {
  const next = clone(state);
  next.ads.nextSeq = '2';
  next.ads.request = {
    id: `${next.saveEpoch}:ad:1`, seq: '1', expiresAt: next.cursorMs + 60_000, target,
    status: 'COMPLETED', createdAt: next.cursorMs, completedAt: next.cursorMs + 100,
    quotaDay: next.ads.quotaDay, quotaGroup: target.kind, configVersion: next.version.configVersion,
    ...(durationMs === undefined ? {} : { durationMs }),
  };
  next.stateRevision = (BigInt(next.stateRevision) + 1n).toString();
  return next;
}
