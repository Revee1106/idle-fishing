/**
 * FE-002-B Strictly Isolated Development & Internal Acceptance Ports.
 *
 * ISOLATION RULES:
 * - Lives exclusively under `assets/scripts/testing/`.
 * - NEVER imported by `FormalAppEntry.ts`, `FormalGameBootEntry.ts`, or production builds.
 * - Wires REAL BE-008 `createGameApplication` + REAL `createProductionFishingEngine()`
 *   with in-memory `DevMemorySaveRepository`, `DevControllableClock`, `DevIdentityProvider`,
 *   `DevDeleteEvidencePort`, and OPTIONAL isolated `DevFakeAdCoordinator` (default OFF).
 * - NEVER fabricates `REWARDED` ads, NEVER grants gold/bait/points/speed/extension outside
 *   the formal engine, and NEVER masquerades as real BE-009 persistence or BE-010 ad payout.
 */
import type {
  AdTarget,
  ClockProvider,
  CommitResult,
  ConfigSnapshot,
  CorruptMarkerRecoveryPreview,
  DeleteBinding,
  GameState,
  Id,
  IdentityProvider,
  LoadResult,
  Ms,
  Nat,
  OfflineReport,
  RecoveryResult,
  RepositoryRecoverOptions,
  Result,
  SaveFailure,
  SaveIdentity,
  SaveRepository,
  VersionResolver,
} from '@idle-fishing/contracts';
import {
  createGameApplication,
  createProductionFishingEngine,
  initializeState,
  type AdCoordinator,
  type DeleteEvidencePort,
  type GameApplication,
} from '../app/BusinessRuntimeBridge';
import { FormalAppController } from '../app/FormalAppController';
import { ShellRouter } from '../app/ShellNavigation';
import { buildValidatedDevConfigPack, type DevConfigBuildOptions } from './DevConfigFixture';

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export class DevControllableClock implements ClockProvider {
  private readonly realtime: boolean;
  private baseWallMs: Ms;
  private baseRealWallMs: Ms;
  private baseMonoMs: Ms;
  private manualOffsetMs = 0;

  constructor(startWallMs: Ms, options: { readonly realtime?: boolean } = {}) {
    this.realtime = options.realtime ?? false;
    this.baseWallMs = startWallMs;
    this.baseRealWallMs = Date.now();
    this.baseMonoMs = typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? Math.floor(performance.now())
      : 0;
  }

  private realElapsed(): Ms {
    if (!this.realtime) return 0;
    const nowMono = typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? Math.floor(performance.now())
      : Date.now() - this.baseRealWallMs;
    return Math.max(0, nowMono - this.baseMonoMs);
  }

  wallNowMs(): Ms {
    return this.baseWallMs + this.realElapsed() + this.manualOffsetMs;
  }

  monotonicNowMs(): Ms {
    return this.realElapsed() + Math.max(0, this.manualOffsetMs);
  }

  advance(ms: Ms): void {
    this.manualOffsetMs += ms;
  }

  rollbackWall(ms: Ms): void {
    this.baseWallMs = Math.max(0, this.baseWallMs - ms);
  }
}

export class DevIdentityProvider implements IdentityProvider {
  private counter = 0;
  private readonly seed: number;

  constructor(seed = 89) {
    this.seed = seed >>> 0;
  }

  newId(): Id {
    this.counter += 1;
    return `dev.id.${this.counter}`;
  }

  seed32(): number {
    return this.seed;
  }
}

export type DevCommitFault =
  | { readonly kind: 'FAILED'; readonly detail: string }
  | { readonly kind: 'UNCERTAIN'; readonly detail: string }
  | { readonly kind: 'CONFLICT'; readonly detail: string }
  | { readonly kind: 'FROZEN'; readonly reason: SaveFailure };

export class DevMemorySaveRepository implements SaveRepository {
  readonly domain: Id;
  private loadResult: LoadResult;
  private generation = 0n;
  private activeEpoch: Id | null = null;
  private physicalRev = 0n;
  private committed: { epoch: Id; generation: Nat; revision: Nat; state: GameState } | null = null;
  private nextCommitFault: DevCommitFault | null = null;
  private activeCorruptPreview: CorruptMarkerRecoveryPreview | null = null;
  private consumedCorruptTokens = new Set<Id>();
  private clearShouldFailUncertain = false;
  commitCount = 0;
  recoverCount = 0;
  clearCount = 0;

  constructor(domain: Id = 'dev.memory.domain', initialLoad: LoadResult = { kind: 'EMPTY' }) {
    this.domain = domain;
    this.loadResult = cloneJson(initialLoad);
    if (initialLoad.kind === 'VALID') {
      this.generation = 1n;
      this.activeEpoch = initialLoad.epoch;
      this.physicalRev = BigInt(initialLoad.revision);
      this.committed = {
        epoch: initialLoad.epoch,
        generation: '1',
        revision: initialLoad.revision,
        state: cloneJson(initialLoad.state as GameState),
      };
    } else if (initialLoad.kind === 'FROZEN' && initialLoad.corruptMarkerPreview) {
      this.activeCorruptPreview = cloneJson(initialLoad.corruptMarkerPreview);
    }
  }

  setNextCommitFault(fault: DevCommitFault | null): void {
    this.nextCommitFault = fault;
  }

  setClearUncertainFault(enabled: boolean): void {
    this.clearShouldFailUncertain = enabled;
  }

  installCorruptMarkerPreview(preview: CorruptMarkerRecoveryPreview, validState?: GameState): void {
    this.activeCorruptPreview = cloneJson(preview);
    if (validState && preview.identity && preview.verifiedRevision) {
      this.committed = {
        epoch: preview.identity.epoch,
        generation: preview.identity.generation,
        revision: preview.verifiedRevision,
        state: cloneJson(validState),
      };
    }
    this.loadResult = {
      kind: 'FROZEN',
      reason: 'TX_STATE_CORRUPT',
      confirmedFloor: preview.verifiedRevision ?? null,
      ...(preview.verifiedRevision && preview.identity
        ? { backup: { epoch: preview.identity.epoch, revision: preview.verifiedRevision } }
        : {}),
      corruptMarkerPreview: cloneJson(preview),
    };
  }

  getActiveObservation(): { identity: SaveIdentity | null; revision: Nat | null; evidenceHash: Id } {
    if (!this.committed) {
      return {
        identity: this.activeEpoch ? { generation: this.generation.toString(), epoch: this.activeEpoch } : null,
        revision: this.physicalRev > 0n ? this.physicalRev.toString() : null,
        evidenceHash: `dev-evidence-${this.domain}-empty-${this.generation.toString()}`,
      };
    }
    return {
      identity: { generation: this.committed.generation, epoch: this.committed.epoch },
      revision: this.committed.revision,
      evidenceHash: `dev-evidence-${this.domain}-${this.committed.epoch}-rev-${this.committed.revision}`,
    };
  }

  getCommittedSnapshot(): GameState | null {
    return this.committed ? cloneJson(this.committed.state) : null;
  }

  private getCommittedEntry(): { epoch: Id; generation: Nat; revision: Nat; state: GameState } | null {
    return this.committed;
  }

  async beginEpoch(epoch: Id): Promise<Result<void>> {
    this.generation += 1n;
    this.activeEpoch = epoch;
    this.physicalRev = 0n;
    this.committed = null;
    return { ok: true, data: undefined };
  }

  async load(): Promise<LoadResult> {
    return cloneJson(this.loadResult);
  }

  async commit(state: Readonly<GameState>, expectedRevision: Nat | null): Promise<CommitResult> {
    if (this.nextCommitFault) {
      const fault = this.nextCommitFault;
      this.nextCommitFault = null;
      return fault;
    }
    const currentRevStr = this.physicalRev === 0n ? null : this.physicalRev.toString();
    if (expectedRevision !== currentRevStr) {
      return { kind: 'CONFLICT', detail: `EXPECTED_${String(expectedRevision)}_ACTUAL_${String(currentRevStr)}` };
    }
    this.commitCount += 1;
    this.physicalRev += 1n;
    const revStr = this.physicalRev.toString();
    const genStr = this.generation === 0n ? '1' : this.generation.toString();
    this.committed = {
      epoch: state.saveEpoch,
      generation: genStr,
      revision: revStr,
      state: cloneJson(state as GameState),
    };
    this.loadResult = {
      kind: 'VALID',
      state: cloneJson(state as GameState),
      schemaVersion: state.version.schemaVersion,
      epoch: state.saveEpoch,
      revision: revStr,
      recovered: false,
    };
    return { kind: 'COMMITTED', revision: revStr };
  }

  async recover(options: RepositoryRecoverOptions): Promise<RecoveryResult> {
    this.recoverCount += 1;
    if (options.owner.isDestroyed()) {
      return { outcome: 'CANCELLED_DESTROYED', mutationStarted: false };
    }
    if (options.mode === 'CONFIRM_CORRUPT_MARKER') {
      const preview = this.activeCorruptPreview;
      const conf = options.confirmation;
      if (!preview || !preview.canConfirmRecovery || !this.committed) {
        return {
          outcome: 'FAILED',
          reason: 'CORRUPT_MARKER_NO_VALID_SAVE',
          ...(preview ? { corruptMarkerPreview: cloneJson(preview) } : {}),
        };
      }
      const exp = preview.confirmation;
      const matches =
        !this.consumedCorruptTokens.has(conf.token) &&
        conf.token === exp.token &&
        conf.binding.domain === exp.binding.domain &&
        conf.binding.identity.generation === exp.binding.identity.generation &&
        conf.binding.identity.epoch === exp.binding.identity.epoch &&
        conf.binding.expectedCorruptMarkerSha256 === exp.binding.expectedCorruptMarkerSha256 &&
        conf.binding.expectedValidRevision === exp.binding.expectedValidRevision &&
        conf.binding.expectedSlotsSnapshotSha256 === exp.binding.expectedSlotsSnapshotSha256;
      if (!matches) {
        return {
          outcome: 'FAILED',
          reason: 'CONCURRENT_RECOVERY_STATE_CHANGED',
          corruptMarkerPreview: cloneJson(preview),
        };
      }
      this.consumedCorruptTokens.add(conf.token);
      this.activeCorruptPreview = null;
      this.activeEpoch = this.committed.epoch;
      this.physicalRev = BigInt(this.committed.revision);
      return {
        outcome: 'RECOVERED_VALID',
        save: {
          kind: 'VALID',
          state: cloneJson(this.committed.state),
          schemaVersion: this.committed.state.version.schemaVersion,
          epoch: this.committed.epoch,
          revision: this.committed.revision,
          recovered: true,
        },
      };
    }

    if (this.activeCorruptPreview) {
      return {
        outcome: 'FAILED',
        reason: 'TX_STATE_CORRUPT',
        corruptMarkerPreview: cloneJson(this.activeCorruptPreview),
      };
    }
    if (this.committed) {
      return {
        outcome: 'RECOVERED_VALID',
        save: {
          kind: 'VALID',
          state: cloneJson(this.committed.state),
          schemaVersion: this.committed.state.version.schemaVersion,
          epoch: this.committed.epoch,
          revision: this.committed.revision,
          recovered: true,
        },
      };
    }
    if (options.initialCommitState) {
      const committed = await this.commit(options.initialCommitState, null);
      const saved = this.getCommittedEntry();
      if (committed.kind === 'COMMITTED' && saved) {
        return {
          outcome: 'RECOVERED_VALID',
          save: {
            kind: 'VALID',
            state: cloneJson(saved.state),
            schemaVersion: saved.state.version.schemaVersion,
            epoch: saved.epoch,
            revision: saved.revision,
            recovered: true,
          },
        };
      }
      return { outcome: 'FAILED', reason: 'IO_UNAVAILABLE' };
    }
    return { outcome: 'FAILED', reason: 'INITIAL_COMMIT_STATE_UNAVAILABLE' };
  }

  async clear(binding: DeleteBinding): Promise<Result<void>> {
    this.clearCount += 1;
    if (this.clearShouldFailUncertain) {
      this.clearShouldFailUncertain = false;
      return { ok: false, error: { code: 'SAVE_UNCERTAIN', detail: 'DEV_CLEAR_UNCERTAIN', retryable: false } };
    }
    const obs = this.getActiveObservation();
    if (
      binding.domain !== this.domain ||
      binding.evidenceHash !== obs.evidenceHash ||
      binding.revision !== obs.revision ||
      binding.identity?.epoch !== obs.identity?.epoch ||
      binding.identity?.generation !== obs.identity?.generation
    ) {
      return { ok: false, error: { code: 'CONFIRM_REQUIRED', detail: 'DELETE_BINDING_MISMATCH', retryable: false } };
    }
    this.committed = null;
    this.activeEpoch = null;
    this.physicalRev = 0n;
    this.loadResult = { kind: 'DELETED' };
    return { ok: true, data: undefined };
  }
}

export class DevDeleteEvidencePort implements DeleteEvidencePort {
  private readonly save: DevMemorySaveRepository;

  constructor(save: DevMemorySaveRepository) {
    this.save = save;
  }

  async observe(): Promise<Result<{ identity: SaveIdentity | null; revision: Nat | null; evidenceHash: Id }>> {
    return { ok: true, data: this.save.getActiveObservation() };
  }
}

/**
 * Isolated dev-only AdCoordinator for FE-002-J protocol handoff testing.
 * Strictly NEVER grants rewards, NEVER sets REWARDED, NEVER mutates gold/bait/stats/quotas.
 */
export class DevFakeAdCoordinator implements AdCoordinator {
  available: boolean;
  private seq = 0;
  readonly handoffLog: { readonly adRequestId: Id; readonly target: AdTarget }[] = [];

  constructor(available = true) {
    this.available = available;
  }

  isAvailable(_target: AdTarget): boolean {
    return this.available;
  }

  async beginAd(target: AdTarget): Promise<Result<{ adRequestId: Id }>> {
    if (!this.available) {
      return { ok: false, error: { code: 'AD_UNAVAILABLE', detail: 'DEV_TEST_AD_DISABLED', retryable: false } };
    }
    this.seq += 1;
    const adRequestId = `dev.test.ad.handoff.${this.seq}`;
    this.handoffLog.push({ adRequestId, target: cloneJson(target) });
    return { ok: true, data: { adRequestId } };
  }
}

/**
 * Creates a clearly labeled controlled OfflineReport fixture for FE-002-I UI display testing
 * (does NOT claim BE-009 offline settlement is implemented).
 */
export function createControlledOfflineReportFixture(
  state: Readonly<GameState>,
  overrides: Partial<OfflineReport> = {}
): OfflineReport {
  const id = `${state.saveEpoch}:report:dev_fixture_1`;
  return {
    id,
    sessionId: `${state.saveEpoch}:offline:dev_fixture_1`,
    startedAt: state.cursorMs,
    endedAt: state.cursorMs + 3_600_000,
    deadline: state.cursorMs + 28_800_000,
    acc: {
      fishingMs: 3_540_000,
      pausedMs: 60_000,
      lostMs: 0,
      attempts: '18',
      completedAttempts: '18',
      successes: '15',
      failures: {
        STRENGTH: '2',
        HOOK: '1',
        LINE_PHYSICAL: '0',
        ROD_PHYSICAL: '0',
        LINE_OPERATION: '0',
        ROD_OPERATION: '0',
      },
      empty: '0',
      replacement: '0',
      xp: '320',
      levels: '1',
      goldIn: '420',
      goldOut: '80',
      newFishAutoSaleGold: '360',
      consumedBaitReferenceGold: '80',
      fishValueGold: '480',
      baitUsed: { 'bait.consumable': '8' },
      baitBought: { 'bait.consumable': '8' },
      baitOverflow: { 'bait.consumable': { granted: '3', overflow: '2' } },
      highlightArchiveIds: [],
      discoveryIds: [],
      achievementIds: ['achievement.catch1'],
    },
    adEligibleGold: '280',
    adRewardGold: '140',
    claimExpiresAt: state.cursorMs + 86_400_000,
    adClaimed: false,
    configVersion: state.version.configVersion,
    ...overrides,
  };
}

export function createPrebuiltDevValidLoad(
  config: ConfigSnapshot,
  mutate?: (state: GameState) => void
): Extract<LoadResult, { kind: 'VALID' }> {
  const state = initializeState(config, {
    playerId: 'dev.player.prebuilt',
    saveEpoch: 'dev.epoch.prebuilt',
    rootSeed: 89,
    at: config.world.anchorRealMs,
  });
  mutate?.(state);
  return {
    kind: 'VALID',
    state: cloneJson(state),
    schemaVersion: config.version.schemaVersion,
    epoch: state.saveEpoch,
    revision: '1',
    recovered: false,
  };
}

export function createDevCorruptMarkerPreview(params: {
  readonly domain?: Id;
  readonly generation?: Nat;
  readonly epoch?: Id;
  readonly validRevision: Nat;
  readonly token: Id;
  readonly markerSha256?: Id;
  readonly slotsSnapshotSha256?: Id;
  readonly canConfirm?: boolean;
}): CorruptMarkerRecoveryPreview {
  const domain = params.domain ?? 'dev.memory.domain';
  const markerSha = params.markerSha256 ?? 'a'.repeat(64);
  const slotsSha = params.slotsSnapshotSha256 ?? 'b'.repeat(64);
  const identity: SaveIdentity = {
    generation: params.generation ?? '1',
    epoch: params.epoch ?? 'dev.epoch.prebuilt',
  };
  if (params.canConfirm === false) {
    return {
      canConfirmRecovery: false,
      domain,
      identity: null,
      corruptMarkerSha256: markerSha,
      verifiedRevision: null,
      slotsSnapshotSha256: null,
      warning: '检测到损坏事务标记，但未找到可验证的有效备份，无法确认恢复。',
    };
  }
  return {
    canConfirmRecovery: true,
    domain,
    identity,
    corruptMarkerSha256: markerSha,
    verifiedRevision: params.validRevision,
    slotsSnapshotSha256: slotsSha,
    warning: `检测到损坏事务标记。已核验备份版本 rev=${params.validRevision}（世代 ${identity.generation}），确认后将放弃损坏标记并恢复该备份。`,
    confirmation: {
      token: params.token,
      binding: {
        domain,
        identity,
        expectedCorruptMarkerSha256: markerSha,
        expectedValidRevision: params.validRevision,
        expectedSlotsSnapshotSha256: slotsSha,
      },
    },
  };
}

export interface IsolatedDevAppOptions {
  readonly explicitDevAssembly: true;
  readonly realtimeClock?: boolean;
  readonly configOptions?: DevConfigBuildOptions;
  readonly initialLoad?: LoadResult;
  readonly includeControlledReportFixture?: boolean;
  readonly enableFakeAdCoordinator?: boolean;
  readonly storageDomain?: Id;
  readonly seed?: number;
}

export interface IsolatedDevAppBundle {
  readonly app: GameApplication;
  readonly controller: FormalAppController;
  readonly router: ShellRouter;
  readonly config: ConfigSnapshot;
  readonly versions: VersionResolver;
  readonly save: DevMemorySaveRepository;
  readonly clock: DevControllableClock;
  readonly identity: DevIdentityProvider;
  readonly deleteEvidence: DevDeleteEvidencePort;
  readonly fakeAd: DevFakeAdCoordinator | null;
  readonly bindingMode: 'EXPLICIT_DEV_REAL_ENGINE';
}

export function createIsolatedDevGameApplication(options: IsolatedDevAppOptions): IsolatedDevAppBundle {
  if (options.explicitDevAssembly !== true) {
    throw new Error('Explicit opt-in { explicitDevAssembly: true } is required for isolated dev assembly');
  }
  const { config, versions } = buildValidatedDevConfigPack(options.configOptions);
  const domain = options.storageDomain ?? 'dev.fe002.isolated';

  let initialLoad = options.initialLoad;
  if (!initialLoad && options.includeControlledReportFixture) {
    initialLoad = createPrebuiltDevValidLoad(config, (st) => {
      const rep = createControlledOfflineReportFixture(st);
      st.reports[rep.id] = rep;
    });
  }

  const save = new DevMemorySaveRepository(domain, initialLoad ?? { kind: 'EMPTY' });
  const clock = new DevControllableClock(config.world.anchorRealMs, { realtime: options.realtimeClock ?? false });
  const identity = new DevIdentityProvider(options.seed ?? 89);
  const deleteEvidence = new DevDeleteEvidencePort(save);
  const fakeAd = options.enableFakeAdCoordinator ? new DevFakeAdCoordinator(true) : null;

  const app = createGameApplication({
    versions,
    engine: createProductionFishingEngine(),
    save,
    clock,
    identity,
    storageDomain: domain,
    deleteEvidence,
    ...(fakeAd ? { ad: fakeAd } : {}),
    usage: 'RELEASE',
  });

  const controller = new FormalAppController(app, { bindingMode: 'EXPLICIT_DEV_REAL_ENGINE' });
  const router = new ShellRouter();

  return {
    app,
    controller,
    router,
    config,
    versions,
    save,
    clock,
    identity,
    deleteEvidence,
    fakeAd,
    bindingMode: 'EXPLICIT_DEV_REAL_ENGINE',
  };
}
