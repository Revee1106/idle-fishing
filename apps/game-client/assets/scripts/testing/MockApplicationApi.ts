/**
 * FE-001 Isolated Dev/Test Mock for ApplicationApi & ReadApi.
 *
 * STRICT ISOLATION RULES:
 * - Lives exclusively under assets/scripts/testing/.
 * - NEVER imported by production entry FormalAppEntry.ts or BootEntry.ts.
 * - Does NOT implement backend business algorithms or game rules; only simulates controlled
 *   contract responses, state transitions, notifications, recovery credentials, and failures
 *   for FE-001 UI shell & contract-wiring verification.
 */
import type {
  AdTarget,
  Aggregate,
  ApplicationApi,
  ApplicationNotice,
  ApplicationUpdate,
  ApplicationUpdateReason,
  CatchFilterView,
  CommandEnvelope,
  CommandReply,
  ControlledCorruptMarkerRecoveryConfirmation,
  CorruptMarkerRecoveryPreview,
  DeleteChallenge,
  ErrorCode,
  Id,
  Nat,
  OfflineReport,
  Page,
  PageRequest,
  PersistenceView,
  PlayerView,
  Policies,
  PublicFishing,
  ReadApi,
  RecoverSaveRequest,
  RecoveryResult,
  Result,
  RunState,
  SaveFailure,
  SaveIdentity,
  StartNewGameReply,
} from '@idle-fishing/contracts';
import { FormalAppController } from '../app/FormalAppController';
import { ShellRouter } from '../app/ShellNavigation';

export interface MockCallRecord {
  readonly method: string;
  readonly arg?: unknown;
}

export interface MockAppScenarioOptions {
  readonly initialRunState?: RunState;
  readonly initialPersistence?: PersistenceView;
  readonly initialRevision?: Nat;
  readonly initialGold?: Nat;
  readonly initialReports?: readonly OfflineReport[];
}

export interface ExplicitDevMockShellBundle {
  readonly controller: FormalAppController;
  readonly router: ShellRouter;
  readonly mock: MockApplicationApi;
  readonly bindingMode: 'EXPLICIT_DEV_MOCK';
}

export function createExplicitDevMockShell(
  options: { readonly explicitDevMock: true; readonly scenario?: MockAppScenarioOptions }
): ExplicitDevMockShellBundle {
  if (options.explicitDevMock !== true) {
    throw new Error('Explicit opt-in { explicitDevMock: true } is required to bind MockApplicationApi');
  }
  const mock = new MockApplicationApi(options.scenario);
  const controller = new FormalAppController(mock, { bindingMode: 'EXPLICIT_DEV_MOCK' });
  const router = new ShellRouter();
  return {
    controller,
    router,
    mock,
    bindingMode: 'EXPLICIT_DEV_MOCK',
  };
}

function createEmptyAggregate(): Aggregate {
  return {
    counts: {
      attempts: '0',
      successes: '0',
      failures: '0',
      empty: '0',
      cancelled: '0',
      caughtWeightG: '0',
      goldIn: '0',
      goldOut: '0',
      baitUsed: '0',
      fishingMs: '0',
      paidResets: '0',
    },
    failureCounts: {
      STRENGTH: '0',
      HOOK: '0',
      LINE_PHYSICAL: '0',
      ROD_PHYSICAL: '0',
      LINE_OPERATION: '0',
      ROD_OPERATION: '0',
    },
    bySpecies: {},
    byRegionSpecies: {},
    dimensions: {},
  };
}

export function createSampleOfflineReport(
  id: Id,
  baitOverflow: Record<Id, { granted: Nat; overflow: Nat }>
): OfflineReport {
  return {
    id,
    sessionId: `sess:${id}`,
    startedAt: 1_700_000_000_000,
    endedAt: 1_700_003_600_000,
    deadline: 1_700_028_800_000,
    acc: {
      fishingMs: 3_600_000,
      pausedMs: 0,
      lostMs: 0,
      attempts: '12',
      completedAttempts: '12',
      successes: '10',
      failures: {
        STRENGTH: '1',
        HOOK: '1',
        LINE_PHYSICAL: '0',
        ROD_PHYSICAL: '0',
        LINE_OPERATION: '0',
        ROD_OPERATION: '0',
      },
      empty: '0',
      replacement: '0',
      xp: '240',
      levels: '0',
      goldIn: '120',
      goldOut: '0',
      newFishAutoSaleGold: '120',
      consumedBaitReferenceGold: '0',
      fishValueGold: '120',
      baitUsed: { 'bait.worm': '10' },
      baitBought: {},
      baitOverflow: { ...baitOverflow },
      highlightArchiveIds: [],
      discoveryIds: [],
      achievementIds: [],
    },
    adEligibleGold: '120',
    adRewardGold: '60',
    claimExpiresAt: 1_700_090_000_000,
    adClaimed: false,
    configVersion: 'cfg.test.1',
  };
}

export class MockApplicationApi implements ApplicationApi {
  readonly calls: MockCallRecord[] = [];
  private runState: RunState;
  private persistence: PersistenceView;
  private revision: Nat;
  private nextSeqNum = 1;
  private generationNum = 1;
  private epoch: Id = 'epoch.mock.1';
  private physicalRevNum = 1;
  private gold: Nat;
  private fishingEnabled = false;
  private reports: OfflineReport[];
  private readonly subscribers = new Set<(update: ApplicationUpdate) => void>();
  private unsubscribeCalls = 0;
  private listenerErrorsCaught = 0;
  private rewardGrantCount = 0;
  private startNewGameCreatedEpochs: Id[] = [];
  private activeConfirmToken: Id | null = null;
  private consumedTokens = new Set<Id>();
  private activeCorruptPreview: CorruptMarkerRecoveryPreview | null = null;
  private nextDispatchHandler: ((env: CommandEnvelope) => Promise<Result<CommandReply>>) | null = null;
  private nextStartNewGameHandler: (() => Promise<Result<StartNewGameReply>>) | null = null;
  private nextRecoverHandler: ((req: RecoverSaveRequest) => Promise<RecoveryResult>) | null = null;
  private startNewGameBusy = false;

  readonly read: ReadApi;

  constructor(options: MockAppScenarioOptions = {}) {
    this.runState = options.initialRunState ?? 'INITIALIZING';
    this.persistence = options.initialPersistence ?? { status: 'INITIALIZING' };
    this.revision = options.initialRevision ?? '0';
    this.gold = options.initialGold ?? '100';
    this.reports = [...(options.initialReports ?? [])];
    if (this.persistence.status === 'FROZEN' && this.persistence.corruptMarkerPreview) {
      this.activeCorruptPreview = this.persistence.corruptMarkerPreview;
      if (this.activeCorruptPreview.canConfirmRecovery) {
        this.activeConfirmToken = this.activeCorruptPreview.confirmation.token;
      }
    }

    this.read = {
      persistence: () => this.clonePersistence(),
      equipmentCatalog: () => [],
      commandMetadata: () => ({
        revision: this.revision,
        nextSeq: String(this.nextSeqNum),
        runState: this.runState,
      }),
      player: (): PlayerView => ({
        revision: this.revision,
        level: '1',
        xpInLevel: '0',
        nextXp: '100',
        unspent: '0',
        allocated: { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' },
        effectiveStats: { strength: '10', skill: '10', agility: '10', perception: '10', luck: '10' },
        gold: this.gold,
        offlineAllowanceMs: 28_800_000,
        nextOfflineExtensionMs: 0,
        speedUntil: 0,
        paidResetCost: '1000',
        freeResetAvailable: true,
      }),
      fishing: (): PublicFishing => ({
        phase: this.fishingEnabled ? 'WAITING' : 'IDLE',
        selection: {
          regionId: 'region.pond',
          positionId: 'pos.pond.near',
          rodId: 'rod.basic',
          lineId: 'line.basic',
          baitId: 'bait.free',
        },
        preferredBaitId: 'bait.free',
        progress: 0,
        enabled: this.fishingEnabled,
      }),
      policies: (): Policies => ({
        retain: [],
        sell: [],
        overflow: 'STOP',
        replenish: { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'STOP' },
      }),
      inventory: () => ({
        rods: ['rod.basic'],
        lines: ['line.basic'],
        reusableBaits: [],
        baitStock: { 'bait.worm': '10' },
        warehouseTierId: 'wh.1',
        capacity: 20,
        count: 0,
      }),
      fish: () => ({ ok: true, data: { items: [], revision: this.revision, total: 0 } }),
      fishArchive: () => ({ ok: false, error: { code: 'NOT_FOUND', retryable: false } }),
      regions: () => [],
      offers: () => [],
      encyclopedia: () => ({ ok: true, data: { items: [], revision: this.revision, total: 0 } }),
      records: () => ({ ok: true, data: { items: [], revision: this.revision, total: 0 } }),
      recordHistory: () => ({ ok: true, data: { items: [], revision: this.revision, total: 0 } }),
      achievements: () => [],
      discoveries: () => [],
      tanks: () => [],
      tankCatalog: () => [],
      reports: (req: PageRequest): Result<Page<OfflineReport>> => {
        const limit = Math.max(1, req.limit);
        const items = this.reports.slice(0, limit).map((r) => ({
          ...r,
          acc: {
            ...r.acc,
            baitUsed: { ...r.acc.baitUsed },
            baitBought: { ...r.acc.baitBought },
            baitOverflow: Object.fromEntries(
              Object.entries(r.acc.baitOverflow).map(([k, v]) => [k, { ...v }])
            ),
          },
        }));
        return {
          ok: true,
          data: {
            items,
            revision: this.revision,
            total: this.reports.length,
          },
        };
      },
      statistics: () => createEmptyAggregate(),
      adOptions: () => [],
      adStatus: () => undefined,
      admission: () => ({ allowed: true, reasons: [], requiredLineM: 5, effectiveLineM: 10 }),
      catchFilter: (): Result<CatchFilterView> => {
        if (
          this.persistence.status !== 'READY' ||
          (this.runState !== 'RUNNING' && this.runState !== 'BACKGROUND')
        ) {
          return {
            ok: false,
            error: { code: 'NOT_RUNNING', detail: 'APP_NOT_RUNNING', retryable: false },
          };
        }
        return {
          ok: false,
          error: { code: 'UNSUPPORTED_FEATURE', detail: 'CATCH_FILTER_UNSUPPORTED_IN_V1', retryable: false },
        };
      },
    };
  }

  // --- Introspection helpers for tests ---
  getSubscriberCount(): number {
    return this.subscribers.size;
  }

  getUnsubscribeCount(): number {
    return this.unsubscribeCalls;
  }

  getListenerErrorsCaught(): number {
    return this.listenerErrorsCaught;
  }

  getRewardGrantCount(): number {
    return this.rewardGrantCount;
  }

  getCreatedEpochs(): readonly Id[] {
    return [...this.startNewGameCreatedEpochs];
  }

  // --- Controlled scenario drivers ---
  setNextDispatchHandler(fn: ((env: CommandEnvelope) => Promise<Result<CommandReply>>) | null): void {
    this.nextDispatchHandler = fn;
  }

  setNextStartNewGameHandler(fn: (() => Promise<Result<StartNewGameReply>>) | null): void {
    this.nextStartNewGameHandler = fn;
  }

  setNextRecoverHandler(fn: ((req: RecoverSaveRequest) => Promise<RecoveryResult>) | null): void {
    this.nextRecoverHandler = fn;
  }

  setReports(reports: readonly OfflineReport[]): void {
    this.reports = [...reports];
  }

  setPersistenceAndRunState(
    runState: RunState,
    persistence: PersistenceView,
    reasons: readonly ApplicationUpdateReason[]
  ): void {
    this.runState = runState;
    this.persistence = persistence;
    if (persistence.status === 'FROZEN' && persistence.corruptMarkerPreview) {
      this.activeCorruptPreview = persistence.corruptMarkerPreview;
      this.activeConfirmToken = persistence.corruptMarkerPreview.canConfirmRecovery
        ? persistence.corruptMarkerPreview.confirmation.token
        : null;
    }
    // Deliberately does NOT increment this.revision (APP-T01)!
    this.emitUpdate(reasons);
  }

  simulateOnlineBaitOverflow(
    baitId: Id,
    granted: Nat,
    overflow: Nat,
    commitSucceeded: boolean
  ): void {
    if (!commitSucceeded) {
      // Persistence gate (APP-T02): commit failed/uncertain MUST NOT publish formal success notice.
      this.runState = 'RECOVERING';
      this.persistence = {
        status: 'FROZEN',
        reason: 'PENDING_RECOVERY_REQUIRED',
        confirmedFloor: String(this.physicalRevNum),
      };
      this.emitUpdate(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
      return;
    }
    this.rewardGrantCount += 1;
    this.revision = String(BigInt(this.revision) + 1n);
    const notices: ApplicationNotice[] = [
      {
        kind: 'BAIT_OVERFLOW',
        code: 'BAIT_REWARD_OVERFLOW',
        baitId,
        granted,
        overflow,
      },
    ];
    this.emitUpdate(['STATE_CHANGED', 'NOTICE_PUBLISHED'], notices);
  }

  installCorruptMarkerFreeze(preview: CorruptMarkerRecoveryPreview, confirmedFloor: Nat | null = '2'): void {
    this.activeCorruptPreview = preview;
    this.activeConfirmToken = preview.canConfirmRecovery ? preview.confirmation.token : null;
    this.runState = 'RECOVERING';
    this.persistence = {
      status: 'FROZEN',
      reason: 'TX_STATE_CORRUPT',
      confirmedFloor,
      backupRevision: preview.verifiedRevision ?? undefined,
      corruptMarkerPreview: preview,
    };
    this.emitUpdate(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
  }

  simulateConcurrentCorruptMarkerDrift(refreshedPreview: CorruptMarkerRecoveryPreview): void {
    // Replaces the underlying storage snapshot / preview AFTER user saw the previous preview.
    this.activeCorruptPreview = refreshedPreview;
    this.activeConfirmToken = refreshedPreview.canConfirmRecovery ? refreshedPreview.confirmation.token : null;
    this.persistence = {
      status: 'FROZEN',
      reason: 'TX_STATE_CORRUPT',
      confirmedFloor: refreshedPreview.verifiedRevision ?? '2',
      backupRevision: refreshedPreview.verifiedRevision ?? undefined,
      corruptMarkerPreview: refreshedPreview,
    };
  }

  // --- ApplicationApi implementation ---
  async initialize(): Promise<Result<{ state: RunState; revision: Nat; reportIds: Id[] }>> {
    this.calls.push({ method: 'initialize' });

    if (this.persistence.status === 'DELETED') {
      this.runState = 'DELETED';
      this.emitUpdate(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
      return { ok: true, data: { state: 'DELETED', revision: '0', reportIds: [] } };
    }

    if (this.persistence.status === 'FROZEN') {
      this.runState = 'RECOVERING';
      this.emitUpdate(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
      return {
        ok: false,
        error: { code: 'SAVE_IO', detail: this.persistence.reason, retryable: true },
      };
    }

    // Emit realistic non-business boot transitions without incrementing business revision
    this.runState = 'OFFLINE_SETTLING';
    this.emitUpdate(['RUN_STATE_CHANGED']);

    this.runState = 'RUNNING';
    this.persistence = {
      status: 'READY',
      identity: { generation: String(this.generationNum), epoch: this.epoch },
      revision: String(this.physicalRevNum),
    };
    this.emitUpdate(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);

    return {
      ok: true,
      data: {
        state: 'RUNNING',
        revision: this.revision,
        reportIds: this.reports.map((r) => r.id),
      },
    };
  }

  async startNewGame(): Promise<Result<StartNewGameReply>> {
    this.calls.push({ method: 'startNewGame' });

    if (this.nextStartNewGameHandler) {
      const fn = this.nextStartNewGameHandler;
      this.nextStartNewGameHandler = null;
      return fn();
    }

    if (this.startNewGameBusy) {
      return { ok: false, error: { code: 'BUSY', detail: 'NEW_GAME_IN_PROGRESS', retryable: true } };
    }

    if (this.persistence.status === 'FROZEN') {
      return {
        ok: false,
        error: { code: 'SAVE_IO', detail: `FORBIDDEN_BYPASS_FROZEN:${this.persistence.reason}`, retryable: false },
      };
    }
    if (this.runState === 'RUNNING' && this.persistence.status === 'READY') {
      return { ok: false, error: { code: 'NO_CHANGE', detail: 'SAVE_ALREADY_ACTIVE', retryable: false } };
    }
    if (this.runState !== 'DELETED' || this.persistence.status !== 'DELETED') {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'NEW_GAME_NOT_ALLOWED_IN_STATE', retryable: false } };
    }

    this.startNewGameBusy = true;
    try {
      this.generationNum += 1;
      this.epoch = `epoch.mock.${this.generationNum}`;
      this.physicalRevNum = 1;
      this.revision = '0';
      this.nextSeqNum = 1;
      this.fishingEnabled = false;
      this.startNewGameCreatedEpochs.push(this.epoch);

      const identity: SaveIdentity = { generation: String(this.generationNum), epoch: this.epoch };
      this.runState = 'RUNNING';
      this.persistence = { status: 'READY', identity, revision: '1' };
      this.emitUpdate(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);

      return {
        ok: true,
        data: {
          state: 'RUNNING',
          identity,
          revision: '0',
          physicalRevision: '1',
        },
      };
    } finally {
      this.startNewGameBusy = false;
    }
  }

  async dispatch(command: CommandEnvelope): Promise<Result<CommandReply>> {
    this.calls.push({ method: 'dispatch', arg: command });

    if (this.nextDispatchHandler) {
      const fn = this.nextDispatchHandler;
      this.nextDispatchHandler = null;
      return fn(command);
    }

    if (this.runState !== 'RUNNING' || this.persistence.status !== 'READY') {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'APP_NOT_RUNNING', retryable: false } };
    }
    if (command.expectedRevision !== this.revision) {
      return { ok: false, error: { code: 'STALE_REVISION', detail: 'REVISION_MISMATCH', retryable: true } };
    }

    this.nextSeqNum += 1;
    this.revision = String(BigInt(this.revision) + 1n);

    if (command.command.type === 'START_FISHING') {
      this.fishingEnabled = true;
    } else if (command.command.type === 'STOP_FISHING') {
      this.fishingEnabled = false;
    }

    const reply: CommandReply = {
      changed: true,
      revision: this.revision,
      goldDelta: '0',
      fishIds: [],
      objectIds: [],
      notices: [`CMD_OK:${command.command.type}`],
    };
    this.emitUpdate(['STATE_CHANGED']);
    return { ok: true, data: reply };
  }

  async tick(): Promise<Result<void>> {
    this.calls.push({ method: 'tick' });
    return { ok: true, data: undefined };
  }

  async onHide(): Promise<Result<void>> {
    this.calls.push({ method: 'onHide' });
    if (this.runState === 'RUNNING') {
      this.runState = 'BACKGROUND';
      this.emitUpdate(['RUN_STATE_CHANGED']);
    }
    return { ok: true, data: undefined };
  }

  async onShow(): Promise<Result<void>> {
    this.calls.push({ method: 'onShow' });
    if (this.runState === 'BACKGROUND') {
      this.runState = 'RUNNING';
      this.emitUpdate(['RUN_STATE_CHANGED']);
    }
    return { ok: true, data: undefined };
  }

  subscribe(listener: (update: ApplicationUpdate) => void): () => void {
    this.calls.push({ method: 'subscribe' });
    this.subscribers.add(listener);
    let active = true;
    return () => {
      this.unsubscribeCalls += 1;
      if (!active) return;
      active = false;
      this.subscribers.delete(listener);
    };
  }

  async recoverSave(request: RecoverSaveRequest): Promise<RecoveryResult> {
    this.calls.push({ method: 'recoverSave', arg: request });

    if (this.nextRecoverHandler) {
      const fn = this.nextRecoverHandler;
      this.nextRecoverHandler = null;
      return fn(request);
    }

    if (request.mode === 'STANDARD') {
      if (this.persistence.status === 'FROZEN' && this.persistence.reason === 'TX_STATE_CORRUPT') {
        return {
          outcome: 'FAILED',
          reason: 'TX_STATE_CORRUPT',
          corruptMarkerPreview: this.activeCorruptPreview ?? undefined,
        };
      }
      if (
        this.persistence.status === 'FROZEN' &&
        this.persistence.reason === 'INITIAL_COMMIT_STATE_UNAVAILABLE'
      ) {
        return { outcome: 'FAILED', reason: 'INITIAL_COMMIT_STATE_UNAVAILABLE' };
      }
      const identity: SaveIdentity = { generation: String(this.generationNum), epoch: this.epoch };
      this.runState = 'RUNNING';
      this.persistence = { status: 'READY', identity, revision: String(this.physicalRevNum) };
      this.emitUpdate(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
      return {
        outcome: 'RECOVERED_VALID',
        save: {
          kind: 'VALID',
          state: {},
          schemaVersion: 2,
          epoch: this.epoch,
          revision: String(this.physicalRevNum),
          recovered: true,
        },
      };
    }

    // CONFIRM_CORRUPT_MARKER: enforce exact P1-01 binding & single-use token verification!
    const conf: ControlledCorruptMarkerRecoveryConfirmation = request.confirmation;
    const currentPreview = this.activeCorruptPreview;
    if (!currentPreview || !currentPreview.canConfirmRecovery) {
      return {
        outcome: 'FAILED',
        reason: 'CONCURRENT_RECOVERY_STATE_CHANGED',
        corruptMarkerPreview: currentPreview ?? undefined,
      };
    }

    const expected = currentPreview.confirmation;
    const tokenValid =
      this.activeConfirmToken === conf.token &&
      !this.consumedTokens.has(conf.token) &&
      expected.token === conf.token;
    const bindingValid =
      conf.binding.domain === expected.binding.domain &&
      conf.binding.identity.generation === expected.binding.identity.generation &&
      conf.binding.identity.epoch === expected.binding.identity.epoch &&
      conf.binding.expectedCorruptMarkerSha256 === expected.binding.expectedCorruptMarkerSha256 &&
      conf.binding.expectedValidRevision === expected.binding.expectedValidRevision &&
      conf.binding.expectedSlotsSnapshotSha256 === expected.binding.expectedSlotsSnapshotSha256;

    if (!tokenValid || !bindingValid) {
      return {
        outcome: 'FAILED',
        reason: 'CONCURRENT_RECOVERY_STATE_CHANGED',
        corruptMarkerPreview: currentPreview,
      };
    }

    this.consumedTokens.add(conf.token);
    this.activeConfirmToken = null;
    this.activeCorruptPreview = null;
    this.epoch = conf.binding.identity.epoch;
    this.generationNum = Number(conf.binding.identity.generation);
    this.physicalRevNum = Number(conf.binding.expectedValidRevision);
    this.runState = 'RUNNING';
    this.persistence = {
      status: 'READY',
      identity: { ...conf.binding.identity },
      revision: conf.binding.expectedValidRevision,
    };
    this.emitUpdate(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
    return {
      outcome: 'RECOVERED_VALID',
      save: {
        kind: 'VALID',
        state: {},
        schemaVersion: 2,
        epoch: conf.binding.identity.epoch,
        revision: conf.binding.expectedValidRevision,
        recovered: true,
      },
    };
  }

  async requestDelete(): Promise<Result<DeleteChallenge>> {
    this.calls.push({ method: 'requestDelete' });
    const identity = this.persistence.status === 'READY' ? this.persistence.identity : null;
    const revision = this.persistence.status === 'READY' ? this.persistence.revision : null;
    return {
      ok: true,
      data: {
        token: `del-token-${this.generationNum}`,
        expiresAt: 1_700_000_060_000,
        binding: {
          domain: 'idle_fishing_formal',
          identity,
          revision,
          evidenceHash: 'mock-evidence-sha256',
        },
      },
    };
  }

  async confirmDelete(token: Id): Promise<Result<void>> {
    this.calls.push({ method: 'confirmDelete', arg: token });
    if (token !== `del-token-${this.generationNum}`) {
      return { ok: false, error: { code: 'CONFIRM_REQUIRED', detail: 'TOKEN_INVALID', retryable: false } };
    }
    this.runState = 'DELETED';
    this.persistence = { status: 'DELETED' };
    this.emitUpdate(['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED']);
    return { ok: true, data: undefined };
  }

  // Helper to assert AdTarget typing compatibility without runtime side effects
  isValidAdTargetShape(target: AdTarget): boolean {
    return Boolean(target.kind);
  }

  private emitUpdate(
    reasons: readonly ApplicationUpdateReason[],
    notices?: readonly ApplicationNotice[]
  ): void {
    const update: ApplicationUpdate = {
      revision: this.revision,
      runState: this.runState,
      persistence: this.clonePersistence(),
      reasons: [...reasons],
      ...(notices && notices.length > 0 ? { notices: [...notices] } : {}),
    };
    for (const listener of Array.from(this.subscribers)) {
      try {
        listener(update);
      } catch {
        this.listenerErrorsCaught += 1;
      }
    }
  }

  private clonePersistence(): PersistenceView {
    if (this.persistence.status === 'READY') {
      return {
        status: 'READY',
        identity: { ...this.persistence.identity },
        revision: this.persistence.revision,
      };
    }
    if (this.persistence.status === 'FROZEN') {
      return {
        ...this.persistence,
      };
    }
    return { status: this.persistence.status };
  }
}

export function createMockCorruptMarkerPreview(params: {
  readonly domain?: Id;
  readonly generation?: Nat;
  readonly epoch?: Id;
  readonly markerSha256: Id;
  readonly validRevision: Nat;
  readonly slotsSnapshotSha256: Id;
  readonly token: Id;
  readonly canConfirm?: boolean;
}): CorruptMarkerRecoveryPreview {
  const domain = params.domain ?? 'idle_fishing_formal';
  const identity: SaveIdentity = {
    generation: params.generation ?? '1',
    epoch: params.epoch ?? 'epoch.mock.1',
  };
  if (params.canConfirm === false) {
    return {
      canConfirmRecovery: false,
      domain,
      identity: null,
      corruptMarkerSha256: params.markerSha256,
      verifiedRevision: null,
      slotsSnapshotSha256: null,
      warning: 'Corrupt marker cannot be confirmed because no verified valid save meets confirmed floor.',
    };
  }
  return {
    canConfirmRecovery: true,
    domain,
    identity,
    corruptMarkerSha256: params.markerSha256,
    verifiedRevision: params.validRevision,
    slotsSnapshotSha256: params.slotsSnapshotSha256,
    warning: `Verified save rev=${params.validRevision} in ${domain}; confirm to clear corrupt marker.`,
    confirmation: {
      token: params.token,
      binding: {
        domain,
        identity,
        expectedCorruptMarkerSha256: params.markerSha256,
        expectedValidRevision: params.validRevision,
        expectedSlotsSnapshotSha256: params.slotsSnapshotSha256,
      },
    },
  };
}
