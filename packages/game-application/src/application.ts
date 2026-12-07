/**
 * BE-008 IF-008: formal ApplicationApi coordinator.
 *
 * One instance owns one storage-domain session. All entry points run on a
 * single FIFO queue; every player write is validated, advanced to "now",
 * transformed by the pure engine, and persisted before its success reply is
 * published. Persistence failures, uncertainty and epoch changes freeze
 * business writes honestly instead of pretending success.
 */
import type {
  ApplicationApi, ApplicationNotice, ApplicationUpdate, ApplicationUpdateReason, AdPlaybackResult, AdTarget, Command,
  CommandEnvelope, CommandReply, ConfigSnapshot, DeleteChallenge, ErrorCode, GameState, Id, LoadResult, Ms, Nat,
  OfflineAccumulator, PersistenceView, ReadApi, RecoverSaveRequest, RecoveryResult, Result, RunState, SaveFailure,
  SaveIdentity, StartNewGameReply,
} from '@idle-fishing/contracts';
import { initializeState, resumeFishing, sameVersion, validateCommand } from '@idle-fishing/game-core/engine';
import { CoreFault } from '@idle-fishing/game-core/faults';
import { isNat, natFromBigInt, natToBigInt } from '@idle-fishing/game-core/math';
import { canonicalStringify, sha256HexCanonical } from '@idle-fishing/game-config';
import { coreModels } from '@idle-fishing/game-core/models';
import { createReadApi } from './views.ts';
import { adBusinessQualification, baitAdCapacity, offlineAllowanceMs } from './ad-policy.ts';
import { applyAdReward } from './ad-reward.ts';
import { mapAdReceipt, type AdAnchorSample, type AdOfflineEvidence, type AdTimeMapping } from './ad-time.ts';
import { SerialQueue } from './queue.ts';
import { deepCopy, fail, storageErrorFor, type AdTimers, type Failure, type GameApplicationOptions } from './ports.ts';
import { ThreeSlotSaveRepository, type ThreeSlotSaveOptions } from './save-repository.ts';
import { trimSaveHistory } from './save-retention.ts';
import { migrateConfiguration } from './save-migration.ts';
import { validateSaveStateWithIdentity } from './save-validation.ts';

const MAX_ADVANCE_SLICES = 10_000;
const COMMAND_ABORT_ERRORS = new Set<ErrorCode>([
  'NOT_RUNNING', 'BUSY', 'CLOCK_ERROR', 'CONFIG_INVALID', 'VERSION_UNSUPPORTED', 'MIGRATION_FAILED',
  'SAVE_CORRUPT', 'SAVE_IO', 'SAVE_UNCERTAIN', 'NUMERIC_LIMIT', 'EVENT_LIMIT', 'INVARIANT_VIOLATION',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isLoadableState(value: unknown): value is GameState {
  if (!isRecord(value)) return false;
  const version = value.version;
  const clock = value.clock;
  return typeof value.playerId === 'string' && value.playerId.length > 0 &&
    typeof value.saveEpoch === 'string' && value.saveEpoch.length > 0 &&
    isRecord(version) && typeof version.schemaVersion === 'number' &&
    typeof version.configVersion === 'string' && typeof version.engineVersion === 'string' &&
    isNat(value.stateRevision) && isRecord(value.fishing) && isRecord(clock) &&
    isRecord(value.ads) && isRecord(value.rng) &&
    typeof value.cursorMs === 'number' && Number.isSafeInteger(value.cursorMs) && value.cursorMs >= 0 &&
    typeof clock.lastWallMs === 'number' && typeof clock.highWaterMs === 'number';
}

function zeroOfflineAcc(): OfflineAccumulator {
  return {
    fishingMs: 0, pausedMs: 0, lostMs: 0, attempts: '0', completedAttempts: '0', successes: '0',
    failures: {
      STRENGTH: '0', HOOK: '0', LINE_PHYSICAL: '0', ROD_PHYSICAL: '0', LINE_OPERATION: '0', ROD_OPERATION: '0',
    },
    empty: '0', replacement: '0', xp: '0', levels: '0', goldIn: '0', goldOut: '0',
    newFishAutoSaleGold: '0', consumedBaitReferenceGold: '0', fishValueGold: '0',
    baitUsed: {}, baitBought: {}, baitOverflow: {}, highlightArchiveIds: [], discoveryIds: [], achievementIds: [],
  };
}

function mapFault(error: unknown): Failure {
  if (error instanceof CoreFault) {
    return { ok: false, error: { code: error.code, retryable: false, ...(error.detail === undefined ? {} : { detail: error.detail }) } };
  }
  return fail('INVARIANT_VIOLATION', 'application task failed to produce a safe result');
}

interface PreparedCommand {
  readonly seq: Nat;
  readonly expectedRevision: Nat;
  readonly command: Command;
  readonly requestHash: string;
}

interface CreateGameOutcome {
  readonly identity: SaveIdentity;
  readonly physicalRevision: Nat;
}

export class GameApplication implements ApplicationApi {
  readonly read: ReadApi;

  private readonly options: GameApplicationOptions;
  private readonly queue = new SerialQueue();
  private readonly listeners = new Set<(update: ApplicationUpdate) => void>();

  private state: GameState | null = null;
  private confirmed: GameState | null = null;
  private runStateValue: RunState = 'INITIALIZING';
  private persistenceValue: PersistenceView = { status: 'INITIALIZING' };
  private identityValue: SaveIdentity | null = null;
  private physicalRevision: Nat = '0';
  private generationBig = 0n;
  private currentEpoch: Id | null = null;
  private pendingInitial: { epoch: Id; state: GameState } | null = null;

  private initPromise: Promise<Result<{ state: RunState; revision: Nat; reportIds: Id[] }>> | null = null;
  private newGameInFlight = false;

  private anchorLogicalMs: Ms | null = null;
  private anchorMonoMs: Ms | null = null;
  private lastCommitMonoMs: Ms | null = null;
  private dirty = false;

  private activeChallenge: DeleteChallenge | null = null;
  private activeChallengeIssuedAt: Ms | null = null;
  private deleteConsumed = false;
  private readonly formalSave: ThreeSlotSaveRepository | null;
  private foreground = true;
  private clockFrozen = false;
  private structurePending = false;

  private readonly adAnchors: AdAnchorSample[] = [];
  private adAnchorGeneration = 0;
  private adSession: {
    requestId: Id; target: AdTarget; createdAt: Ms; expiresAt: Ms;
    startedMono: Ms; startedWall: Ms; settled: boolean; receipt?: AdPlaybackResult;
  } | null = null;
  private pendingAdReceipt: { requestId: Id; result: AdPlaybackResult; highWaterMs: Ms; mapping: AdTimeMapping } | null = null;
  private adWatchdog: unknown = null;
  private adWatchdogRequestId: Id | null = null;
  private adOfflineStart: AdOfflineEvidence | null = null;
  private pendingHideSample: {
    mono: Ms; wall: Ms; logical: Ms; allowanceMs: Ms; trusted: boolean;
  } | null = null;
  private readonly adCreatedMono = new Map<Id, Ms>();
  private adProcessing = false;
  private readonly timers: AdTimers;
  private static readonly AD_WATCHDOG_GRACE_MS = 5000;

  constructor(options: GameApplicationOptions) {
    this.options = options;
    this.formalSave = options?.save instanceof ThreeSlotSaveRepository ? options.save : null;
    this.timers = options?.timers ?? {
      setTimeout: (task, delayMs) => {
        const host = globalThis as { setTimeout?: (fn: () => void, ms: number) => unknown };
        return typeof host.setTimeout === 'function' ? host.setTimeout(task, delayMs) : null;
      },
      clearTimeout: (handle) => {
        if (handle === null) return;
        const host = globalThis as { clearTimeout?: (h: unknown) => void };
        if (typeof host.clearTimeout === 'function') host.clearTimeout(handle);
      },
    };
    if (!options || typeof options !== 'object') throw new Error('application options are required');
    for (const name of ['versions', 'engine', 'save', 'clock', 'identity'] as const) {
      if (!options[name] || typeof options[name] !== 'object') throw new Error(`missing required dependency: ${name}`);
    }
    if (typeof (options.engine as { applyCommand?: unknown }).applyCommand !== 'function' ||
        typeof (options.engine as { advanceUntil?: unknown }).advanceUntil !== 'function' ||
        typeof (options.engine as { tryStart?: unknown }).tryStart !== 'function') {
      throw new Error('the formal engine API is required');
    }
    for (const name of ['beginEpoch', 'load', 'commit', 'recover', 'clear'] as const) {
      if (typeof (options.save as unknown as Record<string, unknown>)[name] !== 'function') {
        throw new Error(`the save repository port is incomplete: ${name}`);
      }
    }
    if (typeof options.clock.wallNowMs !== 'function' || typeof options.clock.monotonicNowMs !== 'function') {
      throw new Error('the clock provider is incomplete');
    }
    if (typeof options.identity.newId !== 'function' || typeof options.identity.seed32 !== 'function') {
      throw new Error('the identity provider is incomplete');
    }
    if (typeof options.storageDomain !== 'string' || options.storageDomain.length === 0) {
      throw new Error('the storage domain identity is required');
    }
    if (options.lifecycle) {
      options.lifecycle.subscribe((event) => {
        if (event === 'HIDE') {
          if (!this.foreground) {
            // A repeated HIDE notification never replaces the evidence of the
            // first real background transition.
            void this.onHide();
            return;
          }
          const mono = this.options.clock.monotonicNowMs();
          const wall = this.options.clock.wallNowMs();
          const state = this.state;
          const config = this.configForState();
          const allowance = state && config
            ? Math.min(offlineAllowanceMs(state.level, config) + state.ads.nextOfflineExtensionMs, config.offline.maxMs)
            : 0;
          // The logical time of this notification comes from the same anchor
          // generation as the sampled monotonic/wall pair; the published cursor
          // may still lag behind a queued advance and is never substituted.
          const logical = this.notificationLogical(mono, wall, config);
          this.closeCurrentAnchor(Number.isSafeInteger(mono) && mono >= 0 ? mono : 0);
          this.pendingHideSample = {
            mono: Number.isSafeInteger(mono) && mono >= 0 ? mono : 0,
            wall: Number.isSafeInteger(wall) && wall >= 0 ? wall : 0,
            logical: logical ?? 0,
            allowanceMs: allowance,
            trusted: logical !== null,
          };
          void this.onHide();
        } else {
          // Keep the HIDE evidence until the offline recovery actually completes.
          void this.onShow();
        }
      });
    }
    this.read = createReadApi({
      state: () => this.state,
      config: () => this.configForState(),
      runState: () => this.runStateValue,
      persistence: () => this.persistenceValue,
      nextSeq: () => this.nextSeq(),
      adCapability: (target) => this.adCapability(target),
    });
  }

  // ---------------------------------------------------------------- accessors

  /** Side-effect-free platform capability projection for a single ad target. */
  private adCapability(target: AdTarget): boolean {
    const coordinator = this.options.ad;
    if (!coordinator || typeof coordinator.isAvailable !== 'function') return false;
    try {
      return coordinator.isAvailable(target) === true;
    } catch {
      return false;
    }
  }

  private allowsConfiguration(config: ConfigSnapshot): boolean {
    return (this.options.usage ?? 'RELEASE') !== 'RELEASE' || !config.experiment;
  }

  private activeConfiguration(): Result<ConfigSnapshot> {
    try {
      const config = this.options.versions.current();
      if (this.allowsConfiguration(config)) return { ok: true, data: config };
      return fail('CONFIG_INVALID', 'experimental configuration is disabled in RELEASE');
    } catch {
      return fail('CONFIG_INVALID', 'no configuration has been activated');
    }
  }

  private configForState(): ConfigSnapshot | null {
    const state = this.state;
    if (!state) return null;
    const config = this.options.versions.get(state.version);
    return config && this.allowsConfiguration(config) ? config : null;
  }

  private nextSeq(): Nat {
    const state = this.state;
    return state ? natFromBigInt(natToBigInt(state.lastClientCommandSeq) + 1n) : '1';
  }

  private currentIdentity(): SaveIdentity | null {
    return this.identityValue ? { ...this.identityValue } : null;
  }

  private persistenceGate(): Failure | null {
    const persistence = this.persistenceValue;
    if (persistence.status === 'READY') return null;
    if (persistence.status === 'FROZEN') return fail(storageErrorFor(persistence.reason), 'persistence is frozen');
    if (persistence.status === 'DELETED') return fail('NOT_RUNNING', 'the save has been deleted');
    return fail('NOT_RUNNING', 'the application is initializing');
  }

  private closeCurrentAnchor(mono: Ms): void {
    const last = this.adAnchors[this.adAnchors.length - 1];
    if (last !== undefined && last.endMono === undefined && mono >= last.anchorMono) {
      this.adAnchors[this.adAnchors.length - 1] = { ...last, endMono: mono };
    }
  }

  /**
   * Logical time of a lifecycle notification on the same base as its sampled
   * monotonic/wall pair. Requires exactly one covering anchor generation and a
   * consistent wall clock; nothing is clamped or taken from the published
   * cursor. Returns null when the instant cannot be proven.
   */
  private notificationLogical(mono: Ms, wall: Ms, config: ConfigSnapshot | null): Ms | null {
    if (config === null || !Number.isSafeInteger(mono) || mono < 0 ||
        !Number.isSafeInteger(wall) || wall < 0) return null;
    const tolerance = config.persistence.clockToleranceMs;
    if (!Number.isSafeInteger(tolerance) || tolerance < 0) return null;
    const highWater = this.state?.clock.highWaterMs;
    if (highWater !== undefined && highWater - wall > tolerance) return null;
    const matches = this.adAnchors.filter(anchor =>
      anchor.anchorMono <= mono && (anchor.endMono === undefined || mono < anchor.endMono));
    if (matches.length !== 1) return null;
    const anchor = matches[0];
    if (Math.abs((mono - anchor.anchorMono) - (wall - anchor.wall)) > tolerance) return null;
    const logical = anchor.anchorLogical + (mono - anchor.anchorMono);
    return Number.isSafeInteger(logical) && logical >= 0 ? logical : null;
  }

  private resetAnchors(mono?: Ms): void {
    const sample = mono ?? this.options.clock.monotonicNowMs();
    const monoValue = Number.isSafeInteger(sample) && sample >= 0 ? sample : 0;
    this.closeCurrentAnchor(monoValue);
    this.anchorLogicalMs = this.state ? this.state.cursorMs : 0;
    this.anchorMonoMs = monoValue;
    const wall = this.options.clock.wallNowMs();
    this.adAnchors.push({
      generation: ++this.adAnchorGeneration,
      anchorLogical: this.anchorLogicalMs,
      anchorMono: this.anchorMonoMs,
      wall: Number.isSafeInteger(wall) && wall >= 0 ? wall : this.anchorMonoMs,
    });
    if (this.adAnchors.length > 64) this.adAnchors.shift();
  }

  private sampleClock(): { ok: true; target: Ms; wall: Ms; mono: Ms } | Failure {
    const state = this.state;
    const config = this.configForState();
    if (!state) return fail('NOT_RUNNING', 'no committed state');
    if (!config) return fail('VERSION_UNSUPPORTED', 'the state version has no registered configuration');
    const mono = this.options.clock.monotonicNowMs();
    const wall = this.options.clock.wallNowMs();
    if (!Number.isSafeInteger(mono) || mono < 0 || !Number.isSafeInteger(wall) || wall < 0) {
      return fail('CLOCK_ERROR', 'the clock provider returned an invalid time');
    }
    const tolerance = config.persistence.clockToleranceMs;
    if (!Number.isSafeInteger(tolerance) || tolerance < 0) return fail('CONFIG_INVALID', 'clockToleranceMs is invalid');
    if (state.clock.highWaterMs - wall > tolerance) {
      return fail('CLOCK_ERROR', 'the device wall clock moved before the stored high-water mark');
    }
    if (this.anchorMonoMs === null || this.anchorLogicalMs === null || mono < this.anchorMonoMs) {
      this.resetAnchors(mono);
    }
    const target = this.anchorLogicalMs! + (mono - this.anchorMonoMs!);
    if (!Number.isSafeInteger(target) || target < 0) return fail('NUMERIC_LIMIT', 'the clock target exceeded the safe range');
    return { ok: true, target: Math.max(target, state.cursorMs), wall, mono };
  }

  // ----------------------------------------------------------------- publish

  private publish(reasons: ApplicationUpdateReason[], notices: readonly ApplicationNotice[] = []): void {
    if (reasons.length === 0 && notices.length === 0) return;
    const state = this.state;
    const base: ApplicationUpdate = {
      revision: state ? state.stateRevision : '0',
      runState: this.runStateValue,
      persistence: deepCopy(this.persistenceValue),
      reasons: [...reasons],
      ...(notices.length === 0 ? {} : { notices: notices.map((notice) => ({ ...notice })) }),
    };
    for (const listener of [...this.listeners]) {
      try {
        listener(deepCopy(base));
      } catch (error) {
        try {
          this.options.telemetry?.record({
            code: 'LISTENER_ERROR', at: this.state ? this.state.cursorMs : 0,
            fields: { message: error instanceof Error ? error.message : 'unknown' },
          });
        } catch {
          // telemetry must never affect committed state
        }
      }
    }
  }

  subscribe(listener: (update: ApplicationUpdate) => void): () => void {
    if (typeof listener !== 'function') return () => undefined;
    this.listeners.add(listener);
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.listeners.delete(listener);
    };
  }

  // ------------------------------------------------------------ persistence

  private freezePersistence(reason: SaveFailure | 'SAVE_CORRUPT' | 'VERSION_UNSUPPORTED' | 'SAVE_UNCERTAIN' | 'MIGRATION_FAILED',
    floor: Nat | null = this.physicalRevision === '0' ? null : this.physicalRevision): void {
    this.state = this.confirmed;
    this.dirty = false;
    this.persistenceValue = { status: 'FROZEN', reason, confirmedFloor: floor };
    this.publish(['PERSISTENCE_CHANGED']);
  }

  private async commitCandidate(candidate: GameState): Promise<{ ok: true; revision: Nat } | Failure> {
    if (this.currentEpoch === null || candidate.saveEpoch !== this.currentEpoch) {
      return fail('NOT_RUNNING', 'SAVE_EPOCH_CHANGED');
    }
    let result;
    try {
      if (this.formalSave) {
        const config = this.options.versions.get(candidate.version);
        if (!config) return fail('VERSION_UNSUPPORTED', candidate.version.configVersion);
        trimSaveHistory(candidate, config);
      }
      result = await this.options.save.commit(deepCopy(candidate), this.physicalRevision);
    } catch {
      this.freezePersistence('IO_UNAVAILABLE');
      return fail('SAVE_IO', 'the save commit threw unexpectedly');
    }
    switch (result.kind) {
      case 'COMMITTED': {
        this.confirmed = deepCopy(candidate);
        this.state = candidate;
        this.dirty = false;
        this.physicalRevision = result.revision;
        this.lastCommitMonoMs = this.options.clock.monotonicNowMs();
        const identity = this.currentIdentity();
        if (identity) this.persistenceValue = { status: 'READY', identity, revision: result.revision };
        return { ok: true, revision: result.revision };
      }
      case 'CONFLICT': {
        this.freezePersistence('SAVE_UNCERTAIN');
        return fail('SAVE_UNCERTAIN', 'SAVE_CONFLICT');
      }
      case 'FAILED': {
        this.freezePersistence('IO_UNAVAILABLE');
        return fail('SAVE_IO', result.detail);
      }
      case 'UNCERTAIN': {
        this.freezePersistence('SAVE_UNCERTAIN');
        return fail('SAVE_UNCERTAIN', result.detail);
      }
      case 'FROZEN': {
        this.freezePersistence(result.reason);
        return fail(storageErrorFor(result.reason), 'persistence is frozen');
      }
    }
  }

  // ------------------------------------------------------------ initialization

  initialize(): Promise<Result<{ state: RunState; revision: Nat; reportIds: Id[] }>> {
    if (!this.initPromise) {
      const task = this.queue.enqueue('initialize', () => this.initializeTask());
      this.initPromise = task;
      void task.finally(() => {
        if (this.initPromise === task) this.initPromise = null;
      });
    }
    return this.initPromise;
  }

  private async initializeTask(): Promise<Result<{ state: RunState; revision: Nat; reportIds: Id[] }>> {
    try {
      // A live published state must never be replaced by a repository re-read:
      // only unconfirmed private candidates may go through the recovery path
      // (doc 19 §6; R1-01). Repeated initialize() is an idempotent status read.
      if (this.state !== null && this.currentEpoch !== null) {
        if (this.clockFrozen) return fail('CLOCK_ERROR', 'the wall clock is below the accepted high-water mark');
        return { ok: true, data: { state: this.runStateValue, revision: this.state.stateRevision, reportIds: [] } };
      }
      if (this.pendingInitial !== null) {
        // The first authorized generation is waiting for its confirmed commit.
        // Never clear it or authorize another generation here.
        return { ok: true, data: { state: this.runStateValue, revision: '0', reportIds: [] } };
      }
      if (this.runStateValue === 'DELETED' && this.persistenceValue.status === 'DELETED') {
        // A deleted domain is never re-read or auto-created here; startNewGame()
        // is the only explicit way to authorize a new generation.
        return { ok: true, data: { state: 'DELETED', revision: '0', reportIds: [] } };
      }
      if (this.persistenceValue.status === 'FROZEN') {
        // A stateless frozen initialization (state=null, pendingInitial=null)
        // keeps every diagnostic and is only recovered through recoverSave().
        // The frontend reads the full reason/floor/preview via persistence().
        return { ok: true, data: { state: this.runStateValue, revision: '0', reportIds: [] } };
      }
      this.runStateValue = 'INITIALIZING';
      this.persistenceValue = { status: 'INITIALIZING' };
      this.publish(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
      const active = this.activeConfiguration();
      if (!active.ok) {
        this.runStateValue = 'ERROR';
        this.publish(['RUN_STATE_CHANGED']);
        return active;
      }
      let load: LoadResult;
      try {
        load = await this.options.save.load();
      } catch {
        this.runStateValue = 'ERROR';
        this.freezePersistence('IO_UNAVAILABLE', null);
        return fail('SAVE_IO', 'the save load threw unexpectedly');
      }
      this.identityValue = this.formalSave?.identityFor(load) ?? this.identityValue;
      switch (load.kind) {
        case 'EMPTY': {
          const created = await this.createGameRecord('INITIALIZING');
          if (!created.ok) return created;
          return { ok: true, data: { state: 'RUNNING', revision: '0', reportIds: [] } };
        }
        case 'DELETED': {
          this.state = null;
          this.confirmed = null;
          this.currentEpoch = null;
          this.identityValue = null;
          this.physicalRevision = '0';
          this.runStateValue = 'DELETED';
          this.persistenceValue = { status: 'DELETED' };
          this.clearAdState();
          this.publish(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
          return { ok: true, data: { state: 'DELETED', revision: '0', reportIds: [] } };
        }
        case 'VALID': {
          const adopted = this.adoptLoaded(load);
          if (!adopted.ok) {
            return { ok: true, data: { state: 'ERROR', revision: '0', reportIds: [] } };
          }
          if (this.formalSave) {
            const restored = await this.restoreForeground(true);
            if (!restored.ok) return restored;
            this.publish(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
            return { ok: true, data: { state: this.runStateValue, revision: this.state!.stateRevision, reportIds: restored.data } };
          }
          this.publish(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
          return {
            ok: true,
            data: { state: this.runStateValue, revision: this.state ? this.state.stateRevision : '0', reportIds: [] },
          };
        }
        case 'FROZEN': {
          this.state = null;
          this.confirmed = null;
          this.runStateValue = 'ERROR';
          this.persistenceValue = {
            status: 'FROZEN',
            reason: load.reason,
            confirmedFloor: load.confirmedFloor,
            ...(load.backup === undefined ? {} : { backupRevision: load.backup.revision }),
            ...(load.corruptMarkerPreview === undefined ? {} : { corruptMarkerPreview: deepCopy(load.corruptMarkerPreview) }),
          };
          this.publish(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
          return { ok: true, data: { state: 'ERROR', revision: '0', reportIds: [] } };
        }
        case 'CORRUPT':
        case 'UNSUPPORTED': {
          this.state = null;
          this.confirmed = null;
          this.runStateValue = 'ERROR';
          this.persistenceValue = {
            status: 'FROZEN',
            reason: load.kind === 'CORRUPT' ? 'SAVE_CORRUPT'
              : load.detail === 'MIGRATION_FAILED' ? 'MIGRATION_FAILED' : 'VERSION_UNSUPPORTED',
            confirmedFloor: null,
          };
          this.publish(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
          return { ok: true, data: { state: 'ERROR', revision: '0', reportIds: [] } };
        }
        default:
          return fail('INVARIANT_VIOLATION', 'the save repository returned an unknown load result');
      }
    } catch (error) {
      return mapFault(error);
    }
  }

  private adoptLoaded(load: Extract<LoadResult, { kind: 'VALID' }>): Result<void> {
    let raw = load.state;
    const migration = this.options.migration;
    this.structurePending = false;
    if (this.formalSave && migration && load.schemaVersion < 1) {
      const result = migration.migrate(raw, load.schemaVersion, 1);
      if (!result.ok) {
        this.runStateValue = 'ERROR';
        this.freezePersistence('MIGRATION_FAILED', load.revision);
        return result;
      }
      raw = result.data;
      this.structurePending = true;
    }
    if (!isLoadableState(raw)) {
      this.runStateValue = 'ERROR';
      this.persistenceValue = { status: 'FROZEN', reason: 'SAVE_CORRUPT', confirmedFloor: load.revision };
      this.publish(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
      return fail('SAVE_CORRUPT', 'the loaded payload is not a valid game state');
    }
    const state = raw;
    if (this.formalSave) {
      const verified = validateSaveStateWithIdentity(raw, this.options.versions, this.options.usage);
      if (!verified.ok) {
        this.runStateValue = 'ERROR';
        this.freezePersistence(verified.error.code === 'VERSION_UNSUPPORTED' ? 'VERSION_UNSUPPORTED' : 'SAVE_CORRUPT', load.revision);
        return verified;
      }
    }
    if (state.saveEpoch !== load.epoch) {
      this.runStateValue = 'ERROR';
      this.persistenceValue = { status: 'FROZEN', reason: 'SAVE_CORRUPT', confirmedFloor: load.revision };
      this.publish(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
      return fail('SAVE_CORRUPT', 'the payload epoch does not match the loaded epoch');
    }
    const config = this.options.versions.get(state.version);
    if (!config || !this.allowsConfiguration(config)) {
      this.runStateValue = 'ERROR';
      this.persistenceValue = { status: 'FROZEN', reason: 'VERSION_UNSUPPORTED', confirmedFloor: load.revision };
      this.publish(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
      return fail('VERSION_UNSUPPORTED', 'the save version has no registered configuration');
    }
    this.currentEpoch = load.epoch;
    this.physicalRevision = load.revision;
    if (this.adSession !== null && !this.adSession.requestId.startsWith(`${load.epoch}:`)) {
      // A different generation was adopted: no live advertising task may leak
      // across the identity boundary.
      this.clearAdState();
    }
    const identity = this.formalSave?.identityFor(load);
    if (this.formalSave && !identity) return fail('SAVE_CORRUPT', 'the load has no authoritative generation');
    if (!this.formalSave && this.generationBig === 0n) this.generationBig = 1n;
    this.identityValue = identity ?? { generation: natFromBigInt(this.generationBig), epoch: load.epoch };
    this.state = deepCopy(state);
    this.confirmed = deepCopy(state);
    this.dirty = false;
    this.pendingInitial = null;
    this.runStateValue = state.offline !== undefined ? 'OFFLINE_SETTLING' : 'RUNNING';
    this.persistenceValue = { status: 'READY', identity: this.currentIdentity()!, revision: load.revision };
    this.resetAnchors();
    return { ok: true, data: undefined };
  }

  private async createGameRecord(mode: 'INITIALIZING' | 'DELETED'): Promise<Result<CreateGameOutcome>> {
    const active = this.activeConfiguration();
    if (!active.ok) return active;
    // A brand-new generation owns no advertising session, watchdog or receipt.
    this.clearAdState();
    const config = active.data;
    const playerId = this.options.identity.newId();
    const epoch = this.options.identity.newId();
    const seed = this.options.identity.seed32();
    if (typeof playerId !== 'string' || playerId.length === 0 ||
        typeof epoch !== 'string' || epoch.length === 0 ||
        !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
      return fail('INVALID_ARGUMENT', 'the identity provider returned an invalid identity');
    }
    const at = this.options.clock.wallNowMs();
    if (!Number.isSafeInteger(at) || at < 0) return fail('CLOCK_ERROR', 'the wall clock is invalid');
    let begin;
    try {
      begin = await this.options.save.beginEpoch(epoch);
    } catch {
      this.runStateValue = 'ERROR';
      this.freezePersistence('IO_UNAVAILABLE', null);
      return fail('SAVE_IO', 'beginEpoch threw unexpectedly');
    }
    if (!begin.ok) {
      const code = storageErrorFor(begin.error.code);
      this.runStateValue = mode === 'DELETED' ? 'ERROR' : this.runStateValue;
      this.freezePersistence(code === 'SAVE_IO' ? 'IO_UNAVAILABLE' : code === 'SAVE_CORRUPT' ? 'SAVE_CORRUPT'
        : code === 'VERSION_UNSUPPORTED' ? 'VERSION_UNSUPPORTED' : 'SAVE_UNCERTAIN', null);
      return { ok: false, error: begin.error };
    }
    if (!this.formalSave) this.generationBig += 1n;
    this.currentEpoch = epoch;
    this.physicalRevision = '0';
    const initial = initializeState(config, { playerId, saveEpoch: epoch, rootSeed: seed, at });
    this.pendingInitial = { epoch, state: deepCopy(initial) };
    let commit;
    try {
      commit = await this.options.save.commit(deepCopy(initial), null);
    } catch {
      this.runStateValue = 'ERROR';
      this.freezePersistence('IO_UNAVAILABLE', null);
      return fail('SAVE_IO', 'the initial commit threw unexpectedly');
    }
    if (commit.kind !== 'COMMITTED') {
      const reason: SaveFailure | 'SAVE_UNCERTAIN' = commit.kind === 'UNCERTAIN' ? 'SAVE_UNCERTAIN'
        : commit.kind === 'CONFLICT' ? 'SAVE_UNCERTAIN'
          : commit.kind === 'FROZEN' ? commit.reason : 'IO_UNAVAILABLE';
      this.runStateValue = 'ERROR';
      this.freezePersistence(reason, null);
      return fail(storageErrorFor(reason), 'the initial commit was not confirmed');
    }
    this.pendingInitial = null;
    this.physicalRevision = commit.revision;
    this.state = initial;
    this.confirmed = deepCopy(initial);
    this.dirty = false;
    const generation = this.formalSave?.identityFor(commit);
    if (this.formalSave && !generation) {
      this.runStateValue = 'ERROR';
      this.freezePersistence('SAVE_UNCERTAIN');
      return fail('SAVE_UNCERTAIN', 'the committed save has no authoritative generation');
    }
    this.identityValue = generation ?? { generation: natFromBigInt(this.generationBig), epoch };
    this.persistenceValue = { status: 'READY', identity: this.currentIdentity()!, revision: commit.revision };
    this.runStateValue = 'RUNNING';
    this.lastCommitMonoMs = this.options.clock.monotonicNowMs();
    this.resetAnchors();
    this.publish(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED', 'STATE_CHANGED']);
    return { ok: true, data: { identity: this.currentIdentity()!, physicalRevision: commit.revision } };
  }

  startNewGame(): Promise<Result<StartNewGameReply>> {
    if (this.newGameInFlight) return Promise.resolve(fail('BUSY', 'NEW_GAME_IN_PROGRESS', true));
    this.newGameInFlight = true;
    const task = this.queue.enqueue('startNewGame', () => this.startNewGameTask());
    return task.finally(() => {
      this.newGameInFlight = false;
    });
  }

  private async startNewGameTask(): Promise<Result<StartNewGameReply>> {
    try {
      const persistence = this.persistenceValue;
      if (persistence.status === 'FROZEN') {
        return fail(storageErrorFor(persistence.reason), 'persistence is frozen; startNewGame cannot bypass it');
      }
      if (this.runStateValue === 'DELETED' && persistence.status === 'DELETED') {
        const created = await this.createGameRecord('DELETED');
        if (!created.ok) return created;
        return {
          ok: true,
          data: {
            state: 'RUNNING',
            identity: deepCopy(created.data.identity),
            revision: '0',
            physicalRevision: created.data.physicalRevision,
          },
        };
      }
      if (this.runStateValue === 'RUNNING' && persistence.status === 'READY') {
        return fail('NO_CHANGE', 'SAVE_ALREADY_ACTIVE');
      }
      if (this.runStateValue === 'INITIALIZING' || this.runStateValue === 'MIGRATING' ||
          this.runStateValue === 'OFFLINE_SETTLING' || this.runStateValue === 'BACKGROUND') {
        return fail('NOT_RUNNING', `run state is ${this.runStateValue}`);
      }
      return fail('NOT_RUNNING', 'startNewGame requires the confirmed DELETED state');
    } catch (error) {
      return mapFault(error);
    }
  }

  // ------------------------------------------------------------------ advance

  private async runAdvance(
    target: Ms, wall: Ms, allowStartAtTarget: boolean,
  ): Promise<Result<GameState>> {
    const pending = await this.processPendingAdReceipt();
    if (!pending.ok) return pending;
    let candidate = this.state;
    if (!candidate) return fail('NOT_RUNNING', 'no committed state');
    const config = this.configForState();
    if (!config) return fail('VERSION_UNSUPPORTED', 'the state version has no registered configuration');
    const maxNodes = config.persistence.checkpointMaxNodes;
    if (!Number.isSafeInteger(maxNodes) || maxNodes < 1) return fail('CONFIG_INVALID', 'checkpointMaxNodes is invalid');

    for (let slice = 0; slice < MAX_ADVANCE_SLICES; slice += 1) {
      const result = this.options.engine.advanceUntil(candidate, target, {
        mode: 'ONLINE', versions: this.options.versions, maxNodes, allowStartAtTarget,
      });
      if (!result.ok) return result;
      const data = result.data;
      candidate = data.state;
      const prior = candidate.clock.highWaterMs;
      candidate.clock.highWaterMs = Math.max(prior, candidate.cursorMs);
      if (wall >= prior && (!this.formalSave || wall <= candidate.clock.highWaterMs)) {
        candidate.clock.lastWallMs = wall;
      }
      const notices: ApplicationNotice[] = (data.baitOverflow ?? []).map((notice) => ({ kind: 'BAIT_OVERFLOW', ...notice }));
      if (data.mustCommit || notices.length > 0) {
        const committed = await this.commitCandidate(candidate);
        if (!committed.ok) return committed;
        this.publish(notices.length > 0
          ? ['STATE_CHANGED', 'PERSISTENCE_CHANGED', 'NOTICE_PUBLISHED'] : ['STATE_CHANGED', 'PERSISTENCE_CHANGED'], notices);
      }
      if (data.reachedTarget) return { ok: true, data: candidate };
    }
    return fail('INVARIANT_VIOLATION', 'advance did not reach its target');
  }

  // ----------------------------------------------------------------- dispatch

  private prepareCommand(envelope: CommandEnvelope): Result<PreparedCommand> {
    if (this.runStateValue !== 'RUNNING') return fail('NOT_RUNNING', 'the application is not running');
    const gate = this.persistenceGate();
    if (gate) return gate;
    const raw: unknown = envelope;
    if (!isRecord(raw) || Object.keys(raw).sort().join(',') !== 'command,expectedRevision,seq') {
      return fail('INVALID_ARGUMENT', 'the command envelope has undefined or missing fields');
    }
    if (!isNat(raw.seq) || raw.seq === '0' || !isNat(raw.expectedRevision)) {
      return fail('INVALID_ARGUMENT', 'seq must be a positive Nat and expectedRevision a canonical Nat');
    }
    const { seq, expectedRevision } = raw;
    try {
      const command = validateCommand(raw.command);
      return { ok: true, data: { seq, expectedRevision, command, requestHash: sha256HexCanonical({ seq, expectedRevision, command }) } };
    } catch (error) {
      return mapFault(error);
    }
  }

  dispatch(envelope: CommandEnvelope): Promise<Result<CommandReply>> {
    const sessionEpoch = this.currentEpoch;
    const prepared = this.prepareCommand(envelope);
    return this.queue.enqueue('dispatch', () => this.dispatchTask(prepared, sessionEpoch));
  }

  private async dispatchTask(prepared: Result<PreparedCommand>, sessionEpoch: Id | null): Promise<Result<CommandReply>> {
    try {
      if (this.runStateValue !== 'RUNNING') return fail('NOT_RUNNING', 'the application is not running');
      const gate = this.persistenceGate();
      if (gate) return gate;
      const state = this.state;
      if (!state || this.currentEpoch === null) return fail('NOT_RUNNING', 'no active save');
      if (sessionEpoch !== this.currentEpoch) return fail('NOT_RUNNING', 'SAVE_EPOCH_CHANGED');
      if (!prepared.ok) return prepared;
      const { seq, expectedRevision, command, requestHash } = prepared.data;

      const seqBig = natToBigInt(seq);
      const lastBig = natToBigInt(state.lastClientCommandSeq);
      if (seqBig < lastBig) return fail('STALE_COMMAND', 'the command sequence was already processed');
      if (seqBig === lastBig) {
        const receipt = state.lastCommandReceipt;
        if (!receipt || receipt.seq !== seq) {
          return fail('INVARIANT_VIOLATION', 'the stored command receipt does not match the last sequence');
        }
        if (receipt.requestHash === requestHash) {
          if (this.formalSave) {
            const observed = await this.formalSave.load();
            const identity = this.formalSave.identityFor(observed);
            if (identity?.epoch !== this.currentEpoch || identity?.generation !== this.identityValue?.generation) {
              this.freezePersistence('SAVE_UNCERTAIN');
              return fail('NOT_RUNNING', 'SAVE_EPOCH_CHANGED');
            }
            if (observed.kind !== 'VALID' || observed.revision !== this.physicalRevision) {
              this.freezePersistence('SAVE_UNCERTAIN');
              return fail('SAVE_UNCERTAIN', 'the confirmed command receipt is no longer current');
            }
          }
          return deepCopy(receipt.reply);
        }
        return fail('COMMAND_CONFLICT', 'the same sequence was used with a different request');
      }
      if (seqBig !== lastBig + 1n) return fail('INVALID_ARGUMENT', 'the command sequence must be contiguous');
      if (expectedRevision !== state.stateRevision) {
        return fail('STALE_REVISION', 'expectedRevision does not match the current business revision');
      }

      const clock = this.sampleClock();
      if (!clock.ok) return clock;
      const advanced = await this.runAdvance(clock.target, clock.wall, false);
      if (!advanced.ok) return advanced;
      let next = advanced.data;
      let adStart: { requestId: Id; target: AdTarget } | null = null;
      let outcome: Result<Omit<CommandReply, 'revision'>>;
      if (this.adActivityActive(next)) {
        outcome = fail('AD_IN_PROGRESS', 'an advertising request is active');
      } else if (command.type === 'BEGIN_AD') {
        const created = this.createAdRequest(next, command.target);
        if (created.ok) {
          adStart = created.data.start;
          outcome = { ok: true, data: created.data.reply };
        } else {
          outcome = created;
        }
      } else {
        const applied = this.options.engine.applyCommand(next, command, this.options.versions);
        outcome = applied.ok ? { ok: true, data: applied.data.reply } : applied;
        if (applied.ok) next = applied.data.state;
      }

      if (!outcome.ok && COMMAND_ABORT_ERRORS.has(outcome.error.code)) return outcome;
      if (next.fishing.enabled && next.fishing.phase === 'IDLE') {
        const started = this.options.engine.tryStart(next, this.options.versions, true);
        if (!started.ok) return started;
        next = started.data;
      }

      // advanceUntil may have returned the exact state from a just-confirmed
      // checkpoint. The receipt belongs only to the next physical commit.
      if (next === this.state) next = deepCopy(next);
      const reply: Result<CommandReply> = outcome.ok
        ? { ok: true, data: { ...outcome.data, revision: next.stateRevision } } : outcome;
      next.lastClientCommandSeq = seq;
      next.lastCommandReceipt = { seq, requestHash, reply: deepCopy(reply) };
      const committed = await this.commitCandidate(next);
      if (!committed.ok) return committed;
      const timeout = await this.adTimeoutAfterAdvance();
      if (!timeout.ok) return timeout;
      if (adStart !== null) this.scheduleAdLaunch(adStart);
      this.publish(['STATE_CHANGED', 'PERSISTENCE_CHANGED']);
      return deepCopy(reply);
    } catch (error) {
      return mapFault(error);
    }
  }

  private adActivityActive(state: GameState): boolean {
    const request = state.ads.request;
    return request !== undefined &&
      (request.status === 'CREATED' || request.status === 'SHOWING' || request.status === 'COMPLETED');
  }

  private createAdRequest(
    state: GameState, target: AdTarget,
  ): Result<{ reply: Omit<CommandReply, 'revision'>; start: { requestId: Id; target: AdTarget } }> {
    const config = this.options.versions.get(state.version);
    if (!config) return fail('VERSION_UNSUPPORTED', 'the state version has no registered configuration');
    const provider = this.options.ad;
    if (!provider || typeof provider.isAvailable !== 'function' || typeof provider.show !== 'function') {
      return fail('AD_UNAVAILABLE', 'no advertising capability is configured');
    }
    if (!this.adCapability(target)) {
      return fail('AD_UNAVAILABLE', 'the advertising target is unavailable on this platform');
    }
    if (this.adActivityActive(state)) return fail('AD_IN_PROGRESS', 'an advertising request is already active');
    this.clearAdWatchdog();
    this.adSession = null;
    this.pendingAdReceipt = null;
    const qualification = adBusinessQualification(state, config, target);
    if (!qualification.available) {
      return fail(qualification.reason ?? 'AD_UNAVAILABLE', 'advertising prerequisites are not met');
    }
    const seq = state.ads.nextSeq;
    const id = `${state.saveEpoch}:ad:${seq}`;
    const createdAt = state.cursorMs;
    const expiresAt = createdAt + config.ads.requestTimeoutMs;
    if (!Number.isSafeInteger(expiresAt)) return fail('NUMERIC_LIMIT', 'the ad expiry exceeds the safe range');
    let quotaGroup: Id = target.kind;
    let reward: Nat | undefined;
    let durationMs: Ms | undefined;
    switch (target.kind) {
      case 'SPEED':
        durationMs = config.ads.speedDurationMs;
        break;
      case 'EXTENSION': {
        const room = Math.max(0, config.offline.maxMs -
          offlineAllowanceMs(state.level, config) - state.ads.nextOfflineExtensionMs);
        durationMs = Math.min(config.ads.extensionMs, room);
        break;
      }
      case 'RESET':
        break;
      case 'GOLD': {
        const report = state.reports[target.reportId];
        if (!report) return fail('NOT_FOUND', 'the report does not exist');
        reward = report.adRewardGold;
        quotaGroup = 'GOLD';
        break;
      }
      case 'BAIT': {
        const supply = config.ads.baitSupply[target.baitId];
        if (!supply) return fail('AD_UNAVAILABLE', 'the bait advertising supply is not configured');
        reward = baitAdCapacity(state, config, target.baitId).granted;
        quotaGroup = supply.quotaGroup;
        break;
      }
    }
    if ((target.kind === 'SPEED' || target.kind === 'EXTENSION') &&
        (durationMs === undefined || !Number.isSafeInteger(durationMs) || durationMs <= 0)) {
      return fail('AD_UNAVAILABLE', 'the advertising duration is not executable');
    }
    state.ads.request = {
      id, seq, expiresAt, target, status: 'CREATED', createdAt,
      quotaDay: state.ads.quotaDay, quotaGroup, configVersion: state.version.configVersion,
      ...(reward === undefined ? {} : { reward }),
      ...(durationMs === undefined ? {} : { durationMs }),
    };
    state.ads.nextSeq = natFromBigInt(natToBigInt(seq) + 1n);
    state.stateRevision = natFromBigInt(natToBigInt(state.stateRevision) + 1n);
    const createdMono = this.options.clock.monotonicNowMs();
    this.adCreatedMono.set(id, Number.isSafeInteger(createdMono) && createdMono >= 0 ? createdMono : 0);
    return {
      ok: true,
      data: {
        reply: { changed: false, goldDelta: '0', fishIds: [], objectIds: [], notices: [], adRequestId: id },
        start: { requestId: id, target },
      },
    };
  }

  /** Schedules the real platform call after the dispatching queue task is released. */
  private scheduleAdLaunch(start: { requestId: Id; target: AdTarget }): void {
    const epoch = this.currentEpoch;
    const generation = this.identityValue?.generation;
    this.timers.setTimeout(() => {
      if (this.currentEpoch === null || this.currentEpoch !== epoch) return;
      if (generation !== undefined && this.identityValue?.generation !== generation) return;
      this.launchAdPlayback(start);
    }, 0);
  }

  private launchAdPlayback(start: { requestId: Id; target: AdTarget }): void {
    const request = this.state?.ads.request;
    if (!request || request.id !== start.requestId || request.status !== 'CREATED') return;
    if (this.currentEpoch === null) return;
    const mono = this.options.clock.monotonicNowMs();
    const wall = this.options.clock.wallNowMs();
    this.adSession = {
      requestId: start.requestId, target: start.target, createdAt: request.createdAt, expiresAt: request.expiresAt,
      startedMono: Number.isSafeInteger(mono) && mono >= 0 ? mono : 0,
      startedWall: Number.isSafeInteger(wall) && wall >= 0 ? wall : 0,
      settled: false,
    };
    const provider = this.options.ad!;
    try {
      provider.show(start.requestId, start.target, (result) => this.registerAdResult(start.requestId, result));
    } catch {
      this.registerAdResult(start.requestId, { result: 'FAILED', errorCode: 'AD_UNAVAILABLE' });
    }
    void this.queue.enqueue('adCallback', () => this.persistAdShowing(start.requestId));
    this.armAdWatchdog(start.requestId, request);
  }

  private armAdWatchdog(requestId: Id, request: NonNullable<GameState['ads']['request']>): void {
    this.clearAdWatchdog();
    const total = Math.max(0, request.expiresAt - request.createdAt);
    const nowMono = this.options.clock.monotonicNowMs();
    const createdMono = this.adCreatedMono.get(requestId);
    const elapsed = createdMono !== undefined && Number.isSafeInteger(nowMono) && nowMono >= createdMono
      ? nowMono - createdMono
      : Math.max(0, total - Math.max(0, request.expiresAt - (this.state?.cursorMs ?? request.createdAt)));
    const delay = Math.max(0, total - elapsed) + GameApplication.AD_WATCHDOG_GRACE_MS;
    this.adWatchdog = this.timers.setTimeout(() => {
      void this.queue.enqueue('adCallback', () => this.adWatchdogTask(requestId));
    }, delay);
    this.adWatchdogRequestId = requestId;
  }

  private registerAdResult(requestId: Id, result: AdPlaybackResult): void {
    const session = this.adSession;
    if (!session || session.requestId !== requestId || session.settled) return;
    const copy: AdPlaybackResult = {
      result: result.result,
      ...(result.receivedAtMonotonicMs === undefined ? {} : { receivedAtMonotonicMs: result.receivedAtMonotonicMs }),
      ...(result.receivedAtWallMs === undefined ? {} : { receivedAtWallMs: result.receivedAtWallMs }),
      ...(result.errorCode === undefined ? {} : { errorCode: result.errorCode }),
    };
    session.settled = true;
    session.receipt = copy;
    // Capture the accepted high-water and the exact mapping evidence at receipt
    // time. A later anchor rebuild, synthesized offline session or recovery
    // must never replace evidence that was already trustworthy.
    const highWaterMs = this.state?.clock.highWaterMs ?? 0;
    this.pendingAdReceipt = { requestId, result: copy, highWaterMs, mapping: this.mapReceipt(copy, highWaterMs) };
    this.clearAdWatchdog();
    void this.queue.enqueue('adCallback', () => this.adResultTask(requestId));
  }

  /** Maps a delivery to the accepted timeline using the evidence valid at that instant. */
  private mapReceipt(result: AdPlaybackResult, highWaterMs: Ms): AdTimeMapping {
    const config = this.configForState();
    if (!config) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
    const tolerance = config.persistence.clockToleranceMs;
    if (!Number.isSafeInteger(tolerance) || tolerance < 0) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
    return mapAdReceipt(result, [...this.adAnchors], this.offlineEvidence(), tolerance, highWaterMs);
  }

  private async persistAdShowing(requestId: Id): Promise<Result<void>> {
    const state = this.state;
    if (!state) return { ok: true, data: undefined };
    const request = state.ads.request;
    if (!request || request.id !== requestId || request.status !== 'CREATED') return { ok: true, data: undefined };
    const candidate = deepCopy(state);
    candidate.ads.request!.status = 'SHOWING';
    candidate.stateRevision = natFromBigInt(natToBigInt(candidate.stateRevision) + 1n);
    const saved = await this.commitCandidate(candidate);
    if (!saved.ok) return saved;
    this.publish(['STATE_CHANGED', 'PERSISTENCE_CHANGED']);
    return { ok: true, data: undefined };
  }

  private offlineEvidence(): AdOfflineEvidence | undefined {
    if (this.adOfflineStart !== null) return this.adOfflineStart;
    if (this.pendingHideSample === null || !this.pendingHideSample.trusted) return undefined;
    // Values captured at HIDE notification on one consistent base, never
    // inferred from processing-time state.
    return {
      sessionId: 'pending-hide',
      startedAt: this.pendingHideSample.logical,
      allowanceMs: this.pendingHideSample.allowanceMs,
      startWall: this.pendingHideSample.wall,
      startMono: this.pendingHideSample.mono,
    };
  }

  private async advanceConfirmedTo(target: Ms): Promise<Result<void>> {
    const state = this.state;
    if (!state) return fail('NOT_RUNNING', 'no committed state');
    // A background interval is never advanced as ordinary ONLINE fishing.
    if (state.offline !== undefined || !this.foreground) return { ok: true, data: undefined };
    if (state.cursorMs >= target) return { ok: true, data: undefined };
    const wall = this.options.clock.wallNowMs();
    const advanced = await this.runAdvance(target, wall, false);
    if (!advanced.ok) return advanced;
    const candidate = advanced.data;
    if (candidate.cursorMs !== this.state!.cursorMs || candidate.stateRevision !== this.state!.stateRevision) {
      const saved = await this.commitCandidate(candidate);
      if (!saved.ok) return saved;
    }
    return { ok: true, data: undefined };
  }

  private clearAdWatchdog(): void {
    if (this.adWatchdog !== null) {
      this.timers.clearTimeout(this.adWatchdog);
      this.adWatchdog = null;
    }
    this.adWatchdogRequestId = null;
  }

  private async finishAdFailure(requestId: Id, code: Id): Promise<Result<void>> {
    this.clearAdWatchdog();
    const state = this.state;
    if (!state) return { ok: true, data: undefined };
    const request = state.ads.request;
    if (!request || request.id !== requestId) return { ok: true, data: undefined };
    // A reliably confirmed COMPLETED is never downgraded to FAILED.
    if (request.status === 'COMPLETED' || request.status === 'FAILED' ||
        request.status === 'CANCELLED' || request.status === 'REWARDED') {
      return { ok: true, data: undefined };
    }
    const candidate = deepCopy(state);
    const target = candidate.ads.request!;
    target.status = code === 'AD_CANCELLED' ? 'CANCELLED' : 'FAILED';
    target.failureCode = code;
    candidate.ads.lastTerminalSeq = target.seq;
    candidate.stateRevision = natFromBigInt(natToBigInt(candidate.stateRevision) + 1n);
    const saved = await this.commitCandidate(candidate);
    if (!saved.ok) return saved;
    this.pendingAdReceipt = null;
    this.adSession = null;
    this.adCreatedMono.delete(requestId);
    this.publish(['STATE_CHANGED', 'PERSISTENCE_CHANGED']);
    return { ok: true, data: undefined };
  }

  private async adWatchdogTask(requestId: Id): Promise<Result<void>> {
    // A delayed task for an older request must never clear the live watchdog of
    // the current request: verify identity before touching the timer.
    if (this.adWatchdogRequestId !== requestId) return { ok: true, data: undefined };
    this.clearAdWatchdog();
    if (this.clockFrozen || this.persistenceValue.status !== 'READY') {
      // Never write an unverified terminal while the clock/storage is frozen.
      return { ok: true, data: undefined };
    }
    if (!this.adSession || this.adSession.requestId !== requestId || this.adSession.settled) {
      return { ok: true, data: undefined };
    }
    const request = this.state?.ads.request;
    if (!request || request.id !== requestId) return { ok: true, data: undefined };
    return this.finishAdFailure(requestId, 'AD_ABANDONED');
  }

  private async processPendingAdReceipt(): Promise<Result<void>> {
    if (this.pendingAdReceipt === null) return { ok: true, data: undefined };
    if (this.state?.offline !== undefined || !this.foreground) return { ok: true, data: undefined };
    return this.adResultTask(this.pendingAdReceipt.requestId);
  }

  private async adResultTask(requestId: Id): Promise<Result<void>> {
    const receipt = this.pendingAdReceipt;
    if (receipt === null || receipt.requestId !== requestId) return { ok: true, data: undefined };
    if (this.adProcessing) return { ok: true, data: undefined };
    const state = this.state;
    if (!state) return { ok: true, data: undefined };
    // Background receipts are processed only after BE-009 offline/world catch-up.
    if (state.offline !== undefined || !this.foreground) return { ok: true, data: undefined };
    const request = state.ads.request;
    if (!request || request.id !== requestId) {
      this.pendingAdReceipt = null;
      return { ok: true, data: undefined };
    }
    if (request.status === 'FAILED' || request.status === 'CANCELLED' || request.status === 'REWARDED') {
      this.pendingAdReceipt = null;
      this.adCreatedMono.delete(requestId);
      return { ok: true, data: undefined };
    }
    const config = this.configForState();
    if (!config) return fail('VERSION_UNSUPPORTED', 'the state version has no registered configuration');
    const result = receipt.result;
    this.adProcessing = true;
    try {
      if (result.result !== 'COMPLETED') {
        const code = result.errorCode ?? (result.result === 'CANCELLED' ? 'AD_CANCELLED' : 'AD_UNAVAILABLE');
        return await this.finishAdFailure(requestId, code);
      }
      // The mapping was fixed when the platform delivered this receipt; a later
      // rebuild or recovery cannot invalidate or replace it.
      const mapping = receipt.mapping;
      if (!mapping.ok) return await this.finishAdFailure(requestId, mapping.reason);
      if (mapping.logical < request.createdAt || mapping.logical > request.expiresAt) {
        return await this.finishAdFailure(requestId, 'AD_EXPIRED');
      }
      const advanced = await this.advanceConfirmedTo(mapping.logical);
      if (!advanced.ok) return advanced;
      const completed = deepCopy(this.state!);
      const completedRequest = completed.ads.request!;
      if (completedRequest.id !== requestId) {
        this.pendingAdReceipt = null;
        return { ok: true, data: undefined };
      }
      completedRequest.status = 'COMPLETED';
      completedRequest.completedAt = mapping.logical;
      completed.stateRevision = natFromBigInt(natToBigInt(completed.stateRevision) + 1n);
      const completedSaved = await this.commitCandidate(completed);
      if (!completedSaved.ok) {
        // Keep the trusted receipt for a same-process recovery retry.
        return completedSaved;
      }
      let rewarded: GameState;
      try {
        rewarded = applyAdReward(this.state!, this.options.versions, this.options.usage ?? 'RELEASE');
      } catch (error) {
        const detail = error instanceof Error ? error.message : 'advertising reward failed';
        this.freezePersistence('PROBE_FAILED');
        return fail('INVARIANT_VIOLATION', detail);
      }
      const rewardedSaved = await this.commitCandidate(rewarded);
      if (!rewardedSaved.ok) return rewardedSaved;
      this.clearAdWatchdog();
      this.adSession = null;
      this.pendingAdReceipt = null;
      this.adCreatedMono.delete(requestId);
      this.publish(['STATE_CHANGED', 'PERSISTENCE_CHANGED']);
      return { ok: true, data: undefined };
    } finally {
      this.adProcessing = false;
    }
  }

  private async adTimeoutAfterAdvance(): Promise<Result<void>> {
    const state = this.state;
    const request = state?.ads.request;
    if (!state || !request) return { ok: true, data: undefined };
    if (state.offline !== undefined || !this.foreground) return { ok: true, data: undefined };
    if (request.status !== 'CREATED' && request.status !== 'SHOWING') return { ok: true, data: undefined };
    if (this.pendingAdReceipt !== null) return this.processPendingAdReceipt();
    if (state.cursorMs > request.expiresAt) return this.finishAdFailure(request.id, 'AD_EXPIRED');
    return { ok: true, data: undefined };
  }

  private async concludeAdsOnRecovery(): Promise<Result<void>> {
    if (this.pendingAdReceipt !== null) {
      const processed = await this.adResultTask(this.pendingAdReceipt.requestId);
      if (!processed.ok) return processed;
    }
    const current = this.state?.ads.request;
    if (!current) return { ok: true, data: undefined };
    if (current.status === 'COMPLETED') {
      let rewarded: GameState;
      try {
        rewarded = applyAdReward(this.state!, this.options.versions, this.options.usage ?? 'RELEASE');
      } catch {
        this.freezePersistence('PROBE_FAILED');
        return fail('VERSION_UNSUPPORTED', 'the completed advertising reward cannot be replayed');
      }
      const saved = await this.commitCandidate(rewarded);
      if (!saved.ok) return saved;
      this.clearAdWatchdog();
      this.adSession = null;
      this.pendingAdReceipt = null;
      this.adCreatedMono.delete(current.id);
      this.publish(['STATE_CHANGED', 'PERSISTENCE_CHANGED']);
      return { ok: true, data: undefined };
    }
    if (current.status === 'CREATED' || current.status === 'SHOWING') {
      const session = this.adSession;
      if (session !== null && session.requestId === current.id && !session.settled) {
        // Same-process playback is still alive: do not close a valid request on SHOW.
        if (this.state!.cursorMs > current.expiresAt) {
          return this.finishAdFailure(current.id, 'AD_EXPIRED');
        }
        return { ok: true, data: undefined };
      }
      return this.finishAdFailure(current.id, 'AD_ABANDONED');
    }
    return { ok: true, data: undefined };
  }

  private clearAdState(): void {
    this.clearAdWatchdog();
    this.adSession = null;
    this.pendingAdReceipt = null;
    this.adOfflineStart = null;
    this.pendingHideSample = null;
    this.adCreatedMono.clear();
    this.adProcessing = false;
  }

  // --------------------------------------------------------------------- tick

  tick(): Promise<Result<void>> {
    return this.queue.enqueue('tick', () => this.tickTask(), true);
  }

  private async tickTask(): Promise<Result<void>> {
    try {
      if (this.runStateValue !== 'RUNNING') return fail('NOT_RUNNING', `run state is ${this.runStateValue}`);
      const gate = this.persistenceGate();
      if (gate) return gate;
      const state = this.state;
      const config = this.configForState();
      if (!state) return fail('NOT_RUNNING', 'no committed state');
      if (!config) return fail('VERSION_UNSUPPORTED', 'the state version has no registered configuration');
      const clock = this.sampleClock();
      if (!clock.ok) return clock;
      const advanced = await this.runAdvance(clock.target, clock.wall, true);
      if (!advanced.ok) return advanced;
      const candidate = advanced.data;
      const interval = config.persistence.autoSaveIntervalMs;
      if (!Number.isSafeInteger(interval) || interval < 0) return fail('CONFIG_INVALID', 'autoSaveIntervalMs is invalid');
      const changed = candidate.stateRevision !== this.state!.stateRevision;
      const clockChanged = candidate.clock.lastWallMs !== this.state!.clock.lastWallMs ||
        candidate.clock.highWaterMs !== this.state!.clock.highWaterMs;
      if (this.dirty || changed || clockChanged) {
        const mono = this.options.clock.monotonicNowMs();
        const elapsed = this.lastCommitMonoMs === null ? Number.POSITIVE_INFINITY : mono - this.lastCommitMonoMs;
        if (elapsed >= interval) {
          const committed = await this.commitCandidate(candidate);
          if (!committed.ok) return committed;
          this.publish(changed ? ['STATE_CHANGED', 'PERSISTENCE_CHANGED'] : ['PERSISTENCE_CHANGED']);
        } else {
          this.state = candidate;
          this.dirty = true;
          if (changed) this.publish(['STATE_CHANGED']);
        }
      }
      const timeout = await this.adTimeoutAfterAdvance();
      if (!timeout.ok) return timeout;
      return { ok: true, data: undefined };
    } catch (error) {
      return mapFault(error);
    }
  }

  // -------------------------------------------------------------- lifecycle

  onHide(): Promise<Result<void>> {
    if (this.formalSave) {
      this.foreground = false;
      if (this.runStateValue === 'OFFLINE_SETTLING') {
        return this.queue.enqueue('hide', async () => ({ ok: true, data: undefined }));
      }
    }
    return this.queue.enqueue('hide', () => this.hideTask());
  }

  private async hideTask(): Promise<Result<void>> {
    try {
      if (this.runStateValue !== 'RUNNING') return fail('NO_CHANGE', `run state is ${this.runStateValue}`);
      const gate = this.persistenceGate();
      if (gate) return gate;
      const config = this.configForState();
      const state = this.state;
      if (!config || !state) return fail('NOT_RUNNING', 'no committed state');
      const clock = this.sampleClock();
      if (!clock.ok) return clock;
      const advanced = await this.runAdvance(clock.target, clock.wall, false);
      if (!advanced.ok) return advanced;
      const current = advanced.data === this.state ? deepCopy(advanced.data) : advanced.data;
      if (current.offline !== undefined) {
        this.runStateValue = 'BACKGROUND';
        this.publish(['RUN_STATE_CHANGED']);
        return { ok: true, data: undefined };
      }
      const session = this.openOffline(current, config, { mono: clock.mono, wall: clock.wall });
      if (!session.ok) return session;
      const committed = await this.commitCandidate(session.data);
      if (!committed.ok) return committed;
      this.runStateValue = 'BACKGROUND';
      this.publish(['STATE_CHANGED', 'RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
      return { ok: true, data: undefined };
    } catch (error) {
      return mapFault(error);
    }
  }

  private openOffline(
    current: GameState, config: ConfigSnapshot, sample: { mono: Ms; wall: Ms },
  ): Result<GameState> {
    if (!Number.isSafeInteger(sample.mono) || sample.mono < 0 ||
        !Number.isSafeInteger(sample.wall) || sample.wall < 0) {
      return fail('CLOCK_ERROR', 'the offline session sample is invalid');
    }
    let permanent = 0;
    for (const tier of config.offline.tiers) {
      if (natToBigInt(tier.minLevel) <= natToBigInt(current.level)) {
        permanent = Math.max(permanent, tier.allowanceMs);
      }
    }
    if (!Number.isSafeInteger(permanent) || permanent <= 0) {
      return fail('CONFIG_INVALID', 'no offline allowance tier matches the player level');
    }
    const extension = current.ads.nextOfflineExtensionMs;
    if (!Number.isSafeInteger(extension) || extension < 0) return fail('CONFIG_INVALID', 'nextOfflineExtensionMs is invalid');
    const allowance = Math.min(permanent + extension, config.offline.maxMs);
    if (!Number.isSafeInteger(allowance) || allowance <= 0) return fail('CONFIG_INVALID', 'the offline allowance is invalid');
    const startedAt = current.cursorMs;
    const deadline = startedAt + allowance;
    if (!Number.isSafeInteger(deadline)) return fail('NUMERIC_LIMIT', 'the offline deadline exceeds the safe range');
    const sessionId = `${current.saveEpoch}:offline:${current.nextObjectSeq}`;
    current.nextObjectSeq = natFromBigInt(natToBigInt(current.nextObjectSeq) + 1n);
    current.offline = {
      id: sessionId, startedAt, allowanceMs: allowance, deadline, settledUntil: startedAt,
      extensionMs: extension, acc: zeroOfflineAcc(),
    };
    current.ads.nextOfflineExtensionMs = 0;
    current.stateRevision = natFromBigInt(natToBigInt(current.stateRevision) + 1n);
    // Keep the monotonic/wall pair that was sampled together; a later resample
    // after storage IO must never mix different instants.
    this.adOfflineStart = {
      sessionId, startedAt, allowanceMs: allowance, startWall: sample.wall, startMono: sample.mono,
    };
    this.pendingHideSample = null;
    return { ok: true, data: current };
  }

  onShow(): Promise<Result<void>> {
    if (this.formalSave) this.foreground = true;
    return this.queue.enqueue('show', () => this.showTask());
  }

  private async showTask(): Promise<Result<void>> {
    try {
      if (this.formalSave && this.state && this.persistenceValue.status === 'READY') {
        const restore = await this.restoreForeground(this.clockFrozen);
        return restore.ok ? { ok: true, data: undefined } : restore;
      }
      if (this.runStateValue === 'RUNNING') {
        if (this.state?.offline === undefined) {
          this.resetAnchors();
          this.pendingHideSample = null;
          return { ok: true, data: undefined };
        }
      }
      if (this.runStateValue === 'OFFLINE_SETTLING') {
        // The full offline settlement, report generation and checkpoint
        // recovery belong to IF-009; repeated onShow stays gated.
        return { ok: true, data: undefined };
      }
      if (this.runStateValue !== 'BACKGROUND') return fail('NO_CHANGE', `run state is ${this.runStateValue}`);
      const gate = this.persistenceGate();
      if (gate) return gate;
      const state = this.state;
      if (!state) return fail('NOT_RUNNING', 'no committed state');
      const session = state.offline;
      if (!session) {
        this.runStateValue = 'RUNNING';
        this.resetAnchors();
        this.publish(['RUN_STATE_CHANGED']);
        return { ok: true, data: undefined };
      }
      const wall = this.options.clock.wallNowMs();
      if (!Number.isSafeInteger(wall) || wall < Math.max(state.clock.highWaterMs, session.startedAt)) {
        return fail('CLOCK_ERROR', 'the wall clock is below the accepted offline boundary');
      }
      let changed = false;
      if (session.target === undefined) {
        const candidate = deepCopy(state);
        candidate.offline!.target = Math.min(wall, session.deadline);
        candidate.stateRevision = natFromBigInt(natToBigInt(state.stateRevision) + 1n);
        const committed = await this.commitCandidate(candidate);
        if (!committed.ok) return committed;
        changed = true;
      }
      this.runStateValue = 'OFFLINE_SETTLING';
      this.publish(changed ? ['STATE_CHANGED', 'RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED'] : ['RUN_STATE_CHANGED']);
      return { ok: true, data: undefined };
    } catch (error) {
      return mapFault(error);
    }
  }

  private async restoreForeground(synthesize: boolean): Promise<Result<Id[]>> {
    const state = this.state;
    const config = this.configForState();
    if (!state || !config) return fail('NOT_RUNNING', 'no committed state');
    const wall = this.options.clock.wallNowMs();
    const mono = this.options.clock.monotonicNowMs();
    // A duplicate SHOW on a running application must leave its monotonic anchor intact.
    if (!synthesize && !state.offline && this.runStateValue === 'RUNNING') return { ok: true, data: [] };
    if (!Number.isSafeInteger(wall) || wall < state.clock.highWaterMs ||
        !Number.isSafeInteger(mono) || mono < 0) {
      this.clockFrozen = true;
      this.runStateValue = 'ERROR';
      this.publish(['RUN_STATE_CHANGED']);
      return fail('CLOCK_ERROR', 'the wall clock is below the accepted high-water mark or a clock sample is invalid', true);
    }
    this.clockFrozen = false;
    const active = this.activeConfiguration();
    if (!active.ok) return active;
    // R2: advertising recovery/conclusion happens before version migration.
    if (!state.offline && synthesize && wall > state.cursorMs) {
      const opened = this.openOffline(deepCopy(state), config, { mono, wall });
      if (!opened.ok) return opened;
      const saved = await this.commitCandidate(opened.data);
      if (!saved.ok) return saved;
    }
    if (!this.state!.offline) {
      const concluded = await this.concludeAdsOnRecovery();
      if (!concluded.ok) return concluded;
      this.adOfflineStart = null;
      this.pendingHideSample = null;
      const upgraded = await this.upgradeSaveConfiguration(active.data);
      if (!upgraded.ok) return upgraded;
      this.runStateValue = 'RUNNING';
      this.resetAnchors(mono);
      return { ok: true, data: [] };
    }
    this.runStateValue = 'OFFLINE_SETTLING';
    const offline = this.state!.offline;
    if (offline.target === undefined) {
      const locked = deepCopy(this.state!);
      locked.offline!.target = Math.min(wall, offline.deadline);
      locked.clock.highWaterMs = Math.max(locked.clock.highWaterMs, wall);
      locked.clock.lastWallMs = Math.max(locked.clock.lastWallMs, wall);
      locked.stateRevision = natFromBigInt(natToBigInt(locked.stateRevision) + 1n);
      const saved = await this.commitCandidate(locked);
      if (!saved.ok) return saved;
    }
    this.publish(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
    const target = this.state!.offline!.target!;
    const fishing = await this.advanceOffline('OFFLINE', target, config);
    if (!fishing.ok) return fishing;
    if (!this.foreground) {
      this.runStateValue = 'BACKGROUND';
      this.publish(['RUN_STATE_CHANGED']);
      return { ok: true, data: [] };
    }
    const finishedMono = this.options.clock.monotonicNowMs();
    const worldTarget = Math.max(this.state!.cursorMs, wall + Math.max(0, finishedMono - mono));
    if (!Number.isSafeInteger(worldTarget)) return fail('NUMERIC_LIMIT', 'invalid recovery world target');
    const world = await this.advanceOffline('WORLD_ONLY', worldTarget, config);
    if (!world.ok) return world;
    if (!this.foreground) {
      this.runStateValue = 'BACKGROUND';
      this.publish(['RUN_STATE_CHANGED']);
      return { ok: true, data: [] };
    }
    let final = deepCopy(this.state!);
    const session = final.offline!;
    const seq = session.id.slice(`${final.saveEpoch}:offline:`.length);
    const id = `${final.saveEpoch}:report:${seq}`;
    const { eligible, reward } = coreModels.offlineGold(session.acc, config);
    const claimExpiresAt = final.cursorMs + config.ads.goldClaimWindowMs;
    if (!Number.isSafeInteger(claimExpiresAt)) return fail('NUMERIC_LIMIT', 'report expiry is outside the safe time range');
    final.reports[id] = {
      id, sessionId: session.id, startedAt: session.startedAt, endedAt: final.cursorMs, deadline: session.deadline,
      acc: session.acc, adEligibleGold: eligible, adRewardGold: reward, claimExpiresAt,
      adClaimed: false, configVersion: config.version.configVersion,
    };
    delete final.offline;
    if (final.fishing.pauseReason === 'OFFLINE_LIMIT') final = resumeFishing(final, true, this.options.versions);
    final.stateRevision = natFromBigInt(natToBigInt(final.stateRevision) + 1n);
    final.clock.lastWallMs = Math.max(final.clock.lastWallMs, wall);
    const saved = await this.commitCandidate(final);
    if (!saved.ok) return saved;
    const concluded = await this.concludeAdsOnRecovery();
    if (!concluded.ok) return concluded;
    this.adOfflineStart = null;
    this.pendingHideSample = null;
    const upgraded = await this.upgradeSaveConfiguration(active.data);
    if (!upgraded.ok) return upgraded;
    this.runStateValue = this.foreground ? 'RUNNING' : 'BACKGROUND';
    this.resetAnchors();
    this.publish(['STATE_CHANGED', 'RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
    return { ok: true, data: [id] };
  }

  private async upgradeSaveConfiguration(active: ConfigSnapshot): Promise<Result<void>> {
    const state = this.state!;
    if (sameVersion(state.version, active.version) && !this.structurePending) return { ok: true, data: undefined };
    this.runStateValue = 'MIGRATING';
    this.publish(['RUN_STATE_CHANGED']);
    const migrated = migrateConfiguration(state, active, this.options.versions, this.options.usage ?? 'RELEASE');
    if (!migrated.ok) {
      this.runStateValue = 'ERROR';
      this.freezePersistence(migrated.error.code === 'VERSION_UNSUPPORTED' ? 'VERSION_UNSUPPORTED' : 'MIGRATION_FAILED');
      return migrated;
    }
    const result = await this.commitCandidate(migrated.data);
    if (!result.ok) return result;
    this.structurePending = false;
    return { ok: true, data: undefined };
  }

  private async advanceOffline(mode: 'OFFLINE' | 'WORLD_ONLY', target: Ms, config: ConfigSnapshot): Promise<Result<void>> {
    // Background advertising evidence is concluded only after this BE-009 catch-up.
    // If an earlier checkpoint has already advanced world time beyond the fishing target,
    // the original fishing interval is complete and must never be replayed.
    while (this.state!.cursorMs < target) {
      const state = this.state!;
      const advanced = this.options.engine.advanceUntil(state, target, {
        mode, versions: this.options.versions, maxNodes: config.persistence.checkpointMaxNodes,
        ...(mode === 'OFFLINE' ? { deadline: state.offline!.deadline } : {}), allowStartAtTarget: false,
      });
      if (!advanced.ok) return advanced;
      const candidate = advanced.data.state;
      if (candidate.cursorMs === state.cursorMs && candidate.stateRevision === state.stateRevision) {
        return fail('INVARIANT_VIOLATION', 'offline advancement made no progress');
      }
      candidate.clock.highWaterMs = Math.max(candidate.cursorMs, state.clock.highWaterMs);
      const saved = await this.commitCandidate(candidate);
      if (!saved.ok) return saved;
      if (!this.foreground) break;
    }
    return { ok: true, data: undefined };
  }

  // ------------------------------------------------------------- recoverSave

  recoverSave(request: RecoverSaveRequest): Promise<RecoveryResult> {
    return this.queue.enqueue('recoverSave', () => this.recoverTask(request));
  }

  private async recoverTask(request: RecoverSaveRequest): Promise<RecoveryResult> {
    try {
      // Recovery is only admissible from a genuinely frozen persistence state
      // (including the unconfirmed first commit). A healthy RUNNING/READY or
      // DELETED/BACKGROUND instance must not re-read an older slot over the
      // published state (R1-01).
      if (this.persistenceValue.status !== 'FROZEN') {
        return { outcome: 'FAILED', reason: 'CONCURRENT_RECOVERY_STATE_CHANGED' };
      }
      if (request.mode === 'CONFIRM_CORRUPT_MARKER') {
        const persistence = this.persistenceValue;
        const preview = persistence.status === 'FROZEN' ? persistence.corruptMarkerPreview : undefined;
        if (!preview || preview.confirmation === undefined) {
          return { outcome: 'FAILED', reason: 'CORRUPT_MARKER_NO_VALID_SAVE' };
        }
        // A valid local preview with a stale, foreign or forged token is a
        // concurrent-state change, not the absence of a recoverable save.
        if (preview.confirmation.token !== request.confirmation.token ||
            (this.formalSave && canonicalStringify(preview.confirmation) !== canonicalStringify(request.confirmation))) {
          return { outcome: 'FAILED', reason: 'CONCURRENT_RECOVERY_STATE_CHANGED' };
        }
      }
      const owner = this.options.recoveryOwner ?? { isDestroyed: () => false };
      let result: RecoveryResult;
      try {
        if (request.mode === 'STANDARD') {
          const initial = this.pendingInitial && this.pendingInitial.epoch === this.currentEpoch
            ? deepCopy(this.pendingInitial.state) : undefined;
          result = await this.options.save.recover({
            owner, mode: 'STANDARD',
            ...(initial === undefined ? {} : { initialCommitState: initial }),
          });
        } else {
          result = await this.options.save.recover({
            owner, mode: 'CONFIRM_CORRUPT_MARKER', confirmation: request.confirmation,
          });
        }
      } catch {
        result = { outcome: 'FAILED', reason: 'IO_UNAVAILABLE' };
      }
      if (result.outcome === 'RECOVERED_VALID') {
        const adopted = this.adoptLoaded(result.save);
        if (!adopted.ok) {
          return { outcome: 'FAILED', reason: 'TX_STATE_CORRUPT' };
        }
        this.pendingInitial = null;
        if (this.formalSave) {
          const restored = await this.restoreForeground(true);
          if (!restored.ok) {
            // A clock rejection after a physically confirmed recovery keeps the
            // real committed state and persistence view; only the business gate
            // stays closed until the wall clock is acceptable again.
            if (restored.error.code === 'CLOCK_ERROR') {
              return { outcome: 'FAILED', reason: 'CLOCK_ERROR' };
            }
            return { outcome: 'FAILED', reason: 'PENDING_RECOVERY_REQUIRED' };
          }
        }
        this.publish(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
        return result;
      }
      if (result.outcome === 'FAILED') {
        if (result.reason === 'CLOCK_ERROR') {
          // The clock is the failure cause of this attempt, not a replacement
          // diagnosis: keep the confirmed floor, backup preview and the active
          // confirmation context so a corrected clock can retry the same
          // legal recovery (BE-009-D01 C02).
          this.clockFrozen = true;
          return result;
        }
        const diagnostic = this.formalSave?.recoveryDiagnostic(result) ?? null;
        const current = this.persistenceValue;
        if (result.reason === 'CONCURRENT_RECOVERY_STATE_CHANGED' &&
            result.corruptMarkerPreview === undefined &&
            !(current.status === 'FROZEN' && current.corruptMarkerPreview !== undefined)) {
          // The repository could not prove an identity at all and produced no
          // refreshed preview. Never degrade an existing frozen/corrupt
          // diagnosis into a less specific one (BE-009-D01 C04); only replace
          // values that the same locked scan could still verify.
          if (diagnostic !== null) {
            this.persistenceValue = {
              status: 'FROZEN',
              reason: current.status === 'FROZEN' ? current.reason : 'CONCURRENT_RECOVERY_STATE_CHANGED',
              confirmedFloor: diagnostic.confirmedFloor,
              ...(diagnostic.backupRevision === undefined ? {} : { backupRevision: diagnostic.backupRevision }),
            };
            this.publish(['PERSISTENCE_CHANGED']);
          }
          return result;
        }
        this.persistenceValue = {
          status: 'FROZEN',
          reason: result.reason,
          confirmedFloor: diagnostic !== null ? diagnostic.confirmedFloor
            : this.physicalRevision === '0' ? null : this.physicalRevision,
          ...(diagnostic?.backupRevision === undefined ? {} : { backupRevision: diagnostic.backupRevision }),
          ...(result.corruptMarkerPreview === undefined ? {} : { corruptMarkerPreview: deepCopy(result.corruptMarkerPreview) }),
        };
        this.publish(['PERSISTENCE_CHANGED']);
      }
      return result;
    } catch (error) {
      return { outcome: 'FAILED', reason: 'IO_UNAVAILABLE' };
    }
  }

  // ------------------------------------------------------------------ delete

  requestDelete(): Promise<Result<DeleteChallenge>> {
    return this.queue.enqueue('requestDelete', () => this.requestDeleteTask());
  }

  private async requestDeleteTask(): Promise<Result<DeleteChallenge>> {
    try {
      if (this.runStateValue === 'DELETED' && this.persistenceValue.status === 'DELETED') {
        return fail('NO_CHANGE', 'the save is already deleted');
      }
      const frozen = this.formalSave !== null && this.persistenceValue.status === 'FROZEN';
      if (!frozen && this.runStateValue !== 'RUNNING') return fail('NOT_RUNNING', `run state is ${this.runStateValue}`);
      if (!frozen) {
        const gate = this.persistenceGate();
        if (gate) return gate;
      }
      const evidencePort = this.options.deleteEvidence;
      if (!evidencePort) return fail('SAVE_IO', 'DELETE_EVIDENCE_UNAVAILABLE');
      let observed;
      try {
        observed = await evidencePort.observe();
      } catch {
        return fail('SAVE_IO', 'delete evidence observation failed');
      }
      if (!observed.ok) return observed;
      const observedData = observed.data;
      if (typeof observedData.evidenceHash !== 'string' || observedData.evidenceHash.length === 0) {
        return fail('SAVE_IO', 'delete evidence is unavailable');
      }
      const identity = this.currentIdentity();
      if (!identity && !frozen) return fail('NOT_RUNNING', 'no active save identity');
      if ((identity && (observedData.identity?.epoch !== identity.epoch || observedData.identity.generation !== identity.generation)) ||
          (!frozen && observedData.revision !== this.physicalRevision)) {
        return fail('CONFIRM_REQUIRED', 'delete evidence no longer matches the active save');
      }
      const active = this.activeConfiguration();
      const config = this.configForState() ?? (frozen && active.ok ? active.data : null);
      if (!config) return fail('VERSION_UNSUPPORTED', 'the state version has no registered configuration');
      const window = config.persistence.deleteConfirmMs;
      if (!Number.isSafeInteger(window) || window <= 0) return fail('CONFIG_INVALID', 'deleteConfirmMs is invalid');
      const wall = this.options.clock.wallNowMs();
      if (!Number.isSafeInteger(wall) || wall < 0) return fail('CLOCK_ERROR', 'the wall clock is invalid');
      if (this.state !== null && wall < this.state.clock.highWaterMs) {
        return fail('CLOCK_ERROR', 'the wall clock moved before the stored high-water mark');
      }
      const expiresAt = wall + window;
      if (!Number.isSafeInteger(expiresAt)) return fail('NUMERIC_LIMIT', 'the delete deadline exceeds the safe range');
      const token = this.options.identity.newId();
      if (typeof token !== 'string' || token.length === 0) return fail('INVALID_ARGUMENT', 'the identity provider returned no token');
      const challenge: DeleteChallenge = {
        token,
        expiresAt,
        binding: {
          domain: this.options.storageDomain,
          identity: deepCopy(observedData.identity),
          revision: observedData.revision,
          evidenceHash: observedData.evidenceHash,
        },
      };
      this.activeChallenge = deepCopy(challenge);
      this.activeChallengeIssuedAt = wall;
      this.deleteConsumed = false;
      return { ok: true, data: deepCopy(challenge) };
    } catch (error) {
      return mapFault(error);
    }
  }

  confirmDelete(token: Id): Promise<Result<void>> {
    return this.queue.enqueue('confirmDelete', () => this.confirmDeleteTask(token));
  }

  private async confirmDeleteTask(token: Id): Promise<Result<void>> {
    try {
      const challenge = this.activeChallenge;
      if (!challenge || typeof token !== 'string' || challenge.token !== token) {
        return fail('CONFIRM_REQUIRED', 'a valid delete challenge is required');
      }
      if (this.deleteConsumed) return fail('CONFIRM_REQUIRED', 'the delete challenge was already consumed');
      this.deleteConsumed = true;
      const wall = this.options.clock.wallNowMs();
      if (!Number.isSafeInteger(wall) || wall < 0) return fail('CONFIRM_REQUIRED', 'the wall clock is invalid');
      if (wall > challenge.expiresAt) return fail('CONFIRM_REQUIRED', 'the delete challenge expired');
      if (this.state !== null && wall < this.state.clock.highWaterMs) {
        return fail('CONFIRM_REQUIRED', 'the wall clock moved before the stored high-water mark');
      }
      if (this.activeChallengeIssuedAt === null || wall < this.activeChallengeIssuedAt) {
        return fail('CONFIRM_REQUIRED', 'the delete challenge was issued under a later wall clock');
      }
      const frozen = this.formalSave !== null && this.persistenceValue.status === 'FROZEN';
      if (!frozen && (this.runStateValue !== 'RUNNING' || this.persistenceValue.status !== 'READY')) {
        return fail('CONFIRM_REQUIRED', 'the save is no longer deletable');
      }
      const identity = this.currentIdentity();
      if ((!identity && !frozen) || (identity && (challenge.binding.identity?.epoch !== identity.epoch ||
          challenge.binding.identity.generation !== identity.generation))) {
        return fail('CONFIRM_REQUIRED', 'the save identity changed; request a new challenge');
      }
      if (!frozen && challenge.binding.revision !== this.physicalRevision) {
        return fail('CONFIRM_REQUIRED', 'the save revision changed; request a new challenge');
      }
      let cleared;
      try {
        // The confirmation-stage sample and the trusted high-water form the
        // lower bound the lock-time sample must respect (BE009-R2-F03).
        const highWater = this.state === null ? 0 : this.state.clock.highWaterMs;
        const trustedFloorMs = Math.max(wall, Number.isSafeInteger(highWater) ? highWater : 0);
        const monotonicAtConfirm = this.options.clock.monotonicNowMs();
        const authorization = {
          token,
          issuedAt: this.activeChallengeIssuedAt,
          expiresAt: challenge.expiresAt,
          trustedFloorMs,
          ...(Number.isSafeInteger(monotonicAtConfirm) ? { monotonicAtConfirm } : {}),
          now: () => this.options.clock.wallNowMs(),
          monotonicNow: () => this.options.clock.monotonicNowMs(),
        };
        if (this.formalSave) {
          cleared = await this.formalSave.clearAuthorized(deepCopy(challenge.binding), authorization);
        } else {
          // Compatibility boundary: a structurally compatible repository that
          // exposes the authorized delete entry is still called through it.
          // Plain createGameApplication callers with a custom SaveRepository
          // remain on the frozen legacy entry and are not the formal platform
          // delete path; formal entry points must use createPersistentGameApplication.
          const compatible = this.options.save as { clearAuthorized?: ThreeSlotSaveRepository['clearAuthorized'] };
          cleared = typeof compatible.clearAuthorized === 'function'
            ? await compatible.clearAuthorized.call(this.options.save, deepCopy(challenge.binding), authorization)
            : await this.options.save.clear(deepCopy(challenge.binding));
        }
      } catch {
        this.freezePersistence('SAVE_UNCERTAIN');
        return fail('SAVE_UNCERTAIN', 'the delete marker write threw unexpectedly');
      }
      if (!cleared.ok) {
        if (cleared.error.code === 'SAVE_UNCERTAIN') this.freezePersistence('SAVE_UNCERTAIN');
        return cleared;
      }
      this.state = null;
      this.confirmed = null;
      this.currentEpoch = null;
      this.identityValue = null;
      this.physicalRevision = '0';
      this.activeChallenge = null;
      this.activeChallengeIssuedAt = null;
      this.runStateValue = 'DELETED';
      this.persistenceValue = { status: 'DELETED' };
      this.clearAdState();
      this.publish(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
      return { ok: true, data: undefined };
    } catch (error) {
      return mapFault(error);
    }
  }
}

/** Fail-fast constructor validating the required dependency boundary (doc 19 §6). */
export function createGameApplication(options: GameApplicationOptions): GameApplication {
  return new GameApplication(options);
}

export interface PersistentGameApplicationOptions extends Omit<GameApplicationOptions, 'save' | 'deleteEvidence'> {
  readonly storage: Pick<ThreeSlotSaveOptions, 'files' | 'lock'>;
}

export function createPersistentGameApplication(options: PersistentGameApplicationOptions): GameApplication {
  const save = new ThreeSlotSaveRepository({
    ...options.storage, versions: options.versions, domain: options.storageDomain,
    newId: () => options.identity.newId(), usage: options.usage, migration: options.migration,
    recoveryWall: () => options.clock.wallNowMs(),
    adRewardVerifier: (before, after) => {
      const config = options.versions.get(before.version);
      if (!config) return false;
      try {
        const expected = applyAdReward(before, options.versions, options.usage ?? 'RELEASE');
        return canonicalStringify(expected) === canonicalStringify(after);
      } catch {
        return false;
      }
    },
  });
  return createGameApplication({ ...options, save, deleteEvidence: save });
}
