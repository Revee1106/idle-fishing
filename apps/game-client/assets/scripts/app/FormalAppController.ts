/**
 * FE-001 Formal Application Shell Controller.
 *
 * Consumes @idle-fishing/contracts STRICTLY via `import type` — zero copied contract definitions,
 * zero backend business rules, zero optimistic asset mutations, and zero direct save-slot access.
 *
 * Covers:
 * - ApplicationApi & ReadApi integration (initialize, dispatch, recoverSave, startNewGame, subscribe)
 * - ApplicationUpdate subscription handling business-revision-unchanged runState/persistence refreshes (APP-T01)
 * - Online BAIT_REWARD_OVERFLOW & CommandReply notices without re-granting rewards (APP-T02)
 * - OfflineReport.acc.baitOverflow summary projection (APP-T03)
 * - Idempotent unsubscribe, listener exception isolation, destroy & late-callback protection (APP-T04)
 * - Controlled corrupt-marker recovery confirmation & CONCURRENT_RECOVERY_STATE_CHANGED re-preview (SAVE-T13, SAVE-T14)
 * - Explicit startNewGame gated strictly to DELETED state, forbidding freeze bypass & duplicate epochs (CMD-T22..T24, SAVE-T15)
 * - Pre-initial-commit command gate (CMD-T20)
 */
import type {
  ApplicationApi,
  ApplicationNotice,
  ApplicationUpdate,
  ApplicationUpdateReason,
  BaitOverflowNotice,
  Command,
  CommandEnvelope,
  CommandReply,
  ControlledCorruptMarkerRecoveryConfirmation,
  CorruptMarkerRecoveryPreview,
  ErrorCode,
  Id,
  Nat,
  OfflineReport,
  PersistenceView,
  PlayerView,
  Policies,
  PublicFishing,
  RecoveryResult,
  Result,
  RunState,
  SaveFailure,
  StartNewGameReply,
} from '@idle-fishing/contracts';
import type { ShellPageId, UnsubscribeFn } from './ShellNavigation';

export type ShellBindingMode = 'PRODUCTION_REAL' | 'PRODUCTION_UNBOUND' | 'EXPLICIT_DEV_MOCK';

export interface ShellNoticeEntry {
  readonly id: string;
  readonly source: 'SUBSCRIPTION' | 'COMMAND_REPLY';
  readonly kind: 'BAIT_OVERFLOW' | 'INFO';
  readonly code: Id;
  readonly baitId?: Id;
  readonly granted?: Nat;
  readonly overflow?: Nat;
  readonly detail?: Id;
}

export interface OfflineOverflowRow {
  readonly reportId: Id;
  readonly baitId: Id;
  readonly granted: Nat;
  readonly overflow: Nat;
  readonly adClaimed: boolean;
}

export interface LastCommandFeedback {
  readonly seq: Nat;
  readonly expectedRevision: Nat;
  readonly commandType: Command['type'];
  readonly ok: boolean;
  readonly reply?: CommandReply;
  readonly errorCode?: ErrorCode;
  readonly errorDetail?: string;
  readonly retryable?: boolean;
}

export interface LastRecoveryFeedback {
  readonly mode: 'STANDARD' | 'CONFIRM_CORRUPT_MARKER';
  readonly outcome: RecoveryResult['outcome'];
  readonly reason?: SaveFailure;
  readonly requiresReconfirmation: boolean;
}

export interface LastNewGameFeedback {
  readonly ok: boolean;
  readonly reply?: StartNewGameReply;
  readonly errorCode?: ErrorCode;
  readonly errorDetail?: string;
}

export interface ShellInventorySummary {
  readonly rods: readonly Id[];
  readonly lines: readonly Id[];
  readonly reusableBaits: readonly Id[];
  readonly baitStock: Readonly<Record<Id, Nat>>;
  readonly warehouseTierId: Id;
  readonly capacity: number;
  readonly count: number;
}

export interface ShellViewState {
  readonly bindingMode: ShellBindingMode;
  readonly bound: boolean;
  readonly destroyed: boolean;
  readonly initialized: boolean;
  readonly runState: RunState;
  readonly revision: Nat;
  readonly nextSeq: Nat;
  readonly persistence: PersistenceView;
  readonly recommendedRoute: ShellPageId;
  readonly canDispatchBusinessCommands: boolean;
  readonly canStartNewGame: boolean;
  readonly canConfirmCorruptMarker: boolean;
  readonly corruptMarkerPreview: CorruptMarkerRecoveryPreview | null;
  readonly player: PlayerView | null;
  readonly fishing: PublicFishing | null;
  readonly policies: Policies | null;
  readonly inventory: ShellInventorySummary | null;
  readonly reports: readonly OfflineReport[];
  readonly offlineOverflowSummary: readonly OfflineOverflowRow[];
  readonly notices: readonly ShellNoticeEntry[];
  readonly updateCount: number;
  readonly lastUpdateReasons: readonly ApplicationUpdateReason[];
  readonly lastError: { readonly code: ErrorCode | 'APP_UNBOUND'; readonly detail?: string; readonly retryable: boolean } | null;
  readonly lastCommand: LastCommandFeedback | null;
  readonly lastRecovery: LastRecoveryFeedback | null;
  readonly lastNewGame: LastNewGameFeedback | null;
  readonly startNewGameInFlight: boolean;
  readonly recoveryInFlight: boolean;
}

export interface FormalAppControllerOptions {
  readonly bindingMode: ShellBindingMode;
  readonly reportPageLimit?: number;
  readonly onListenerError?: (error: unknown) => void;
}

function deriveRecommendedRoute(runState: RunState, persistence: PersistenceView): ShellPageId {
  if (persistence.status === 'FROZEN' || runState === 'ERROR' || runState === 'RECOVERING') {
    return 'recovery';
  }
  if (persistence.status === 'DELETED' || runState === 'DELETED') {
    return 'deleted';
  }
  if (runState === 'INITIALIZING' || runState === 'MIGRATING' || runState === 'OFFLINE_SETTLING') {
    return 'boot';
  }
  return 'home';
}

function buildOfflineOverflowSummary(reports: readonly OfflineReport[]): readonly OfflineOverflowRow[] {
  const rows: OfflineOverflowRow[] = [];
  for (const report of reports) {
    const map = report.acc.baitOverflow;
    const baitIds = Object.keys(map).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    for (const baitId of baitIds) {
      const entry = map[baitId];
      if (!entry) continue;
      rows.push({
        reportId: report.id,
        baitId,
        granted: entry.granted,
        overflow: entry.overflow,
        adClaimed: report.adClaimed,
      });
    }
  }
  return rows;
}

function extractCorruptPreview(persistence: PersistenceView): CorruptMarkerRecoveryPreview | null {
  return persistence.status === 'FROZEN' ? (persistence.corruptMarkerPreview ?? null) : null;
}

export class FormalAppController {
  private readonly app: ApplicationApi | null;
  private readonly bindingMode: ShellBindingMode;
  private readonly reportPageLimit: number;
  private readonly onListenerError?: (error: unknown) => void;
  private readonly viewListeners = new Set<(state: ShellViewState) => void>();
  private appUnsubscribe: UnsubscribeFn | null = null;
  private initPromise: Promise<Result<{ state: RunState; revision: Nat; reportIds: Id[] }>> | null = null;
  private noticeSeq = 1;
  private destroyed = false;
  private listenerErrors = 0;

  private state: ShellViewState;

  constructor(app: ApplicationApi | null, options: FormalAppControllerOptions) {
    this.app = app;
    this.bindingMode = options.bindingMode;
    this.reportPageLimit = options.reportPageLimit ?? 20;
    this.onListenerError = options.onListenerError;

    const initialPersistence: PersistenceView = { status: 'INITIALIZING' };
    this.state = {
      bindingMode: this.bindingMode,
      bound: app !== null,
      destroyed: false,
      initialized: false,
      runState: 'INITIALIZING',
      revision: '0',
      nextSeq: '1',
      persistence: initialPersistence,
      recommendedRoute: 'boot',
      canDispatchBusinessCommands: false,
      canStartNewGame: false,
      canConfirmCorruptMarker: false,
      corruptMarkerPreview: null,
      player: null,
      fishing: null,
      policies: null,
      inventory: null,
      reports: [],
      offlineOverflowSummary: [],
      notices: [],
      updateCount: 0,
      lastUpdateReasons: [],
      lastError:
        app === null
          ? {
              code: 'APP_UNBOUND',
              detail: 'REAL_APPLICATION_API_NOT_YET_BOUND',
              retryable: false,
            }
          : null,
      lastCommand: null,
      lastRecovery: null,
      lastNewGame: null,
      startNewGameInFlight: false,
      recoveryInFlight: false,
    };
  }

  getState(): ShellViewState {
    return this.state;
  }

  getListenerErrorCount(): number {
    return this.listenerErrors;
  }

  isDestroyed(): boolean {
    return this.destroyed;
  }

  subscribe(listener: (state: ShellViewState) => void): UnsubscribeFn {
    if (this.destroyed) {
      return () => {};
    }
    this.viewListeners.add(listener);
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.viewListeners.delete(listener);
    };
  }

  async initialize(): Promise<Result<{ state: RunState; revision: Nat; reportIds: Id[] }>> {
    if (this.destroyed) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }
    if (!this.app) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'REAL_APPLICATION_API_NOT_YET_BOUND', retryable: false } };
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    // Subscribe BEFORE initialize resolves so intermediate runState/persistence transitions (INITIALIZING -> OFFLINE_SETTLING -> RUNNING) arrive.
    if (!this.appUnsubscribe) {
      this.appUnsubscribe = this.app.subscribe((update: ApplicationUpdate) => {
        this.handleApplicationUpdate(update);
      });
    }

    const appRef = this.app;
    this.initPromise = appRef
      .initialize()
      .then((res) => {
        if (this.destroyed) {
          return { ok: false as const, error: { code: 'NOT_RUNNING' as const, detail: 'SHELL_DESTROYED', retryable: false } };
        }
        if (res.ok === true) {
          this.syncFromReadApi(res.data.state, res.data.revision, null);
        } else if ('error' in res) {
          this.syncFromReadApi(undefined, undefined, res.error);
        }
        this.updateState({ initialized: true });
        return res;
      })
      .finally(() => {
        this.initPromise = null;
      });

    return this.initPromise;
  }

  async dispatchCommand(command: Command): Promise<Result<CommandReply>> {
    if (this.destroyed) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }
    if (!this.app) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'REAL_APPLICATION_API_NOT_YET_BOUND', retryable: false } };
    }

    // Pre-initial-commit & non-RUNNING UI gate (CMD-T20): never allow business commands outside RUNNING+READY.
    if (!this.state.canDispatchBusinessCommands) {
      const blocked: Result<CommandReply> = {
        ok: false,
        error: {
          code: 'NOT_RUNNING',
          detail: `COMMAND_GATE_BLOCKED:${this.state.runState}:${this.state.persistence.status}`,
          retryable: false,
        },
      };
      this.updateState({
        lastError: blocked.error,
        lastCommand: {
          seq: this.state.nextSeq,
          expectedRevision: this.state.revision,
          commandType: command.type,
          ok: false,
          errorCode: blocked.error.code,
          errorDetail: blocked.error.detail,
          retryable: blocked.error.retryable,
        },
      });
      return blocked;
    }

    const meta = this.app.read.commandMetadata();
    const envelope: CommandEnvelope = {
      seq: meta.nextSeq,
      expectedRevision: meta.revision,
      command,
    };

    const res = await this.app.dispatch(envelope);
    if (this.destroyed) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }

    if (res.ok === true) {
      const commandNotices = this.convertCommandReplyNotices(res.data);
      this.syncFromReadApi(undefined, res.data.revision, null, commandNotices, {
        seq: envelope.seq,
        expectedRevision: envelope.expectedRevision,
        commandType: command.type,
        ok: true,
        reply: res.data,
      });
    } else if ('error' in res) {
      // On STALE_REVISION / BUSY / SAVE_UNCERTAIN / etc., refresh ReadApi projection cleanly without optimistic asset mutation.
      this.syncFromReadApi(undefined, undefined, res.error, [], {
        seq: envelope.seq,
        expectedRevision: envelope.expectedRevision,
        commandType: command.type,
        ok: false,
        errorCode: res.error.code,
        errorDetail: res.error.detail,
        retryable: res.error.retryable,
      });
    }

    return res;
  }

  async recoverStandard(): Promise<RecoveryResult> {
    if (this.destroyed) {
      return { outcome: 'CANCELLED_DESTROYED', mutationStarted: false };
    }
    if (!this.app) {
      return { outcome: 'FAILED', reason: 'IO_UNAVAILABLE' };
    }
    if (this.state.recoveryInFlight) {
      return { outcome: 'FAILED', reason: 'PENDING_RECOVERY_REQUIRED' };
    }

    this.updateState({ recoveryInFlight: true });
    const result = await this.app.recoverSave({ mode: 'STANDARD' });
    if (this.destroyed) {
      return result;
    }

    const refreshedPreview =
      result.outcome === 'FAILED' ? (result.corruptMarkerPreview ?? null) : null;
    this.syncFromReadApi(undefined, undefined, null);
    this.updateState({
      recoveryInFlight: false,
      corruptMarkerPreview: refreshedPreview ?? this.state.corruptMarkerPreview,
      canConfirmCorruptMarker: Boolean((refreshedPreview ?? this.state.corruptMarkerPreview)?.canConfirmRecovery),
      lastRecovery: {
        mode: 'STANDARD',
        outcome: result.outcome,
        reason: result.outcome === 'FAILED' ? result.reason : undefined,
        requiresReconfirmation:
          result.outcome === 'FAILED' && result.reason === 'CONCURRENT_RECOVERY_STATE_CHANGED',
      },
    });
    return result;
  }

  async confirmCorruptMarkerRecovery(
    explicitConfirmation?: ControlledCorruptMarkerRecoveryConfirmation
  ): Promise<RecoveryResult> {
    if (this.destroyed) {
      return { outcome: 'CANCELLED_DESTROYED', mutationStarted: false };
    }
    if (!this.app) {
      return { outcome: 'FAILED', reason: 'IO_UNAVAILABLE' };
    }
    if (this.state.recoveryInFlight) {
      return { outcome: 'FAILED', reason: 'PENDING_RECOVERY_REQUIRED' };
    }

    const preview = this.state.corruptMarkerPreview;
    const confirmation =
      explicitConfirmation ?? (preview && preview.canConfirmRecovery ? preview.confirmation : null);
    if (!confirmation) {
      const failRes: RecoveryResult = {
        outcome: 'FAILED',
        reason: 'CORRUPT_MARKER_NO_VALID_SAVE',
      };
      this.updateState({
        lastRecovery: {
          mode: 'CONFIRM_CORRUPT_MARKER',
          outcome: 'FAILED',
          reason: failRes.reason,
          requiresReconfirmation: false,
        },
      });
      return failRes;
    }

    this.updateState({ recoveryInFlight: true });
    const result = await this.app.recoverSave({
      mode: 'CONFIRM_CORRUPT_MARKER',
      confirmation,
    });
    if (this.destroyed) {
      return result;
    }

    if (result.outcome === 'FAILED' && result.reason === 'CONCURRENT_RECOVERY_STATE_CHANGED') {
      // Never reuse old user confirmation for changed state: refresh preview & require fresh confirmation.
      const nextPreview = result.corruptMarkerPreview ?? null;
      this.syncFromReadApi(undefined, undefined, null);
      this.updateState({
        recoveryInFlight: false,
        corruptMarkerPreview: nextPreview,
        canConfirmCorruptMarker: Boolean(nextPreview?.canConfirmRecovery),
        lastRecovery: {
          mode: 'CONFIRM_CORRUPT_MARKER',
          outcome: 'FAILED',
          reason: 'CONCURRENT_RECOVERY_STATE_CHANGED',
          requiresReconfirmation: true,
        },
      });
      return result;
    }

    this.syncFromReadApi(undefined, undefined, null);
    const nextPreview =
      result.outcome === 'FAILED'
        ? (result.corruptMarkerPreview ?? extractCorruptPreview(this.state.persistence))
        : null;
    this.updateState({
      recoveryInFlight: false,
      corruptMarkerPreview: nextPreview,
      canConfirmCorruptMarker: Boolean(nextPreview?.canConfirmRecovery),
      lastRecovery: {
        mode: 'CONFIRM_CORRUPT_MARKER',
        outcome: result.outcome,
        reason: result.outcome === 'FAILED' ? result.reason : undefined,
        requiresReconfirmation: false,
      },
    });
    return result;
  }

  async startNewGame(): Promise<Result<StartNewGameReply>> {
    if (this.destroyed) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }
    if (!this.app) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'REAL_APPLICATION_API_NOT_YET_BOUND', retryable: false } };
    }
    if (this.state.startNewGameInFlight) {
      return { ok: false, error: { code: 'BUSY', detail: 'NEW_GAME_IN_PROGRESS', retryable: true } };
    }

    // Strict P2-01 legal UI precondition: ONLY DELETED && DELETED may invoke startNewGame.
    if (this.state.runState !== 'DELETED' || this.state.persistence.status !== 'DELETED') {
      const code: ErrorCode =
        this.state.persistence.status === 'FROZEN'
          ? 'SAVE_IO'
          : this.state.runState === 'RUNNING' && this.state.persistence.status === 'READY'
            ? 'NO_CHANGE'
            : 'NOT_RUNNING';
      const rejected: Result<StartNewGameReply> = {
        ok: false,
        error: {
          code,
          detail: `START_NEW_GAME_FORBIDDEN_IN_STATE:${this.state.runState}:${this.state.persistence.status}`,
          retryable: false,
        },
      };
      this.updateState({
        lastError: rejected.error,
        lastNewGame: {
          ok: false,
          errorCode: rejected.error.code,
          errorDetail: rejected.error.detail,
        },
      });
      return rejected;
    }

    this.updateState({ startNewGameInFlight: true, canStartNewGame: false });
    const res = await this.app.startNewGame();
    if (this.destroyed) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }

    if (res.ok === true) {
      this.syncFromReadApi(res.data.state, res.data.revision, null);
      this.updateState({
        startNewGameInFlight: false,
        lastNewGame: { ok: true, reply: res.data },
      });
    } else if ('error' in res) {
      this.syncFromReadApi(undefined, undefined, res.error);
      this.updateState({
        startNewGameInFlight: false,
        lastNewGame: {
          ok: false,
          errorCode: res.error.code,
          errorDetail: res.error.detail,
        },
      });
    }
    return res;
  }

  dismissNotice(noticeId: string): void {
    if (this.destroyed) return;
    const filtered = this.state.notices.filter((n) => n.id !== noticeId);
    if (filtered.length !== this.state.notices.length) {
      this.updateState({ notices: filtered });
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    const unsub = this.appUnsubscribe;
    this.appUnsubscribe = null;
    if (unsub) {
      try {
        unsub();
      } catch {
        // Isolate unsubscribe fault on destroy.
      }
    }
    this.state = {
      ...this.state,
      destroyed: true,
      canDispatchBusinessCommands: false,
      canStartNewGame: false,
      canConfirmCorruptMarker: false,
      startNewGameInFlight: false,
      recoveryInFlight: false,
    };
    this.viewListeners.clear();
  }

  private handleApplicationUpdate(update: ApplicationUpdate): void {
    if (this.destroyed || !this.app) return;

    const incomingNotices = this.convertSubscriptionNotices(update.notices ?? []);
    this.syncFromReadApi(
      update.runState,
      update.revision,
      this.state.lastError,
      incomingNotices,
      undefined,
      update.persistence,
      update.reasons
    );
  }

  private convertSubscriptionNotices(notices: readonly ApplicationNotice[]): ShellNoticeEntry[] {
    const out: ShellNoticeEntry[] = [];
    for (const n of notices) {
      const id = `notice-sub-${this.noticeSeq++}`;
      if (n.kind === 'BAIT_OVERFLOW') {
        out.push({
          id,
          source: 'SUBSCRIPTION',
          kind: 'BAIT_OVERFLOW',
          code: n.code,
          baitId: n.baitId,
          granted: n.granted,
          overflow: n.overflow,
        });
      } else {
        out.push({
          id,
          source: 'SUBSCRIPTION',
          kind: 'INFO',
          code: n.code,
          detail: n.detail,
        });
      }
    }
    return out;
  }

  private convertCommandReplyNotices(reply: CommandReply): ShellNoticeEntry[] {
    const out: ShellNoticeEntry[] = [];
    const overflowList: readonly BaitOverflowNotice[] = reply.baitOverflow ?? [];
    for (const ov of overflowList) {
      out.push({
        id: `notice-cmd-${this.noticeSeq++}`,
        source: 'COMMAND_REPLY',
        kind: 'BAIT_OVERFLOW',
        code: ov.code,
        baitId: ov.baitId,
        granted: ov.granted,
        overflow: ov.overflow,
      });
    }
    for (const code of reply.notices) {
      if (code === 'BAIT_REWARD_OVERFLOW' && overflowList.length > 0) {
        continue;
      }
      out.push({
        id: `notice-cmd-${this.noticeSeq++}`,
        source: 'COMMAND_REPLY',
        kind: 'INFO',
        code,
      });
    }
    return out;
  }

  private syncFromReadApi(
    overrideRunState?: RunState,
    overrideRevision?: Nat,
    lastError?: ShellViewState['lastError'],
    appendedNotices: readonly ShellNoticeEntry[] = [],
    lastCommand?: LastCommandFeedback,
    overridePersistence?: PersistenceView,
    updateReasons?: readonly ApplicationUpdateReason[]
  ): void {
    if (this.destroyed || !this.app) return;

    const read = this.app.read;
    const meta = read.commandMetadata();
    const persistence = overridePersistence ?? read.persistence();
    const runState = overrideRunState ?? meta.runState;
    const revision = overrideRevision ?? meta.revision;
    const corruptMarkerPreview = extractCorruptPreview(persistence);

    let player: PlayerView | null = null;
    let fishing: PublicFishing | null = null;
    let policies: Policies | null = null;
    let inventory: ShellInventorySummary | null = null;
    let reports: readonly OfflineReport[] = [];

    if (persistence.status === 'READY' || runState === 'RUNNING' || runState === 'BACKGROUND' || runState === 'OFFLINE_SETTLING') {
      try {
        player = read.player();
        fishing = read.fishing();
        policies = read.policies();
        const inv = read.inventory();
        inventory = {
          rods: [...inv.rods],
          lines: [...inv.lines],
          reusableBaits: [...inv.reusableBaits],
          baitStock: { ...inv.baitStock },
          warehouseTierId: inv.warehouseTierId,
          capacity: inv.capacity,
          count: inv.count,
        };
        const repRes = read.reports({ limit: this.reportPageLimit });
        if (repRes.ok) {
          reports = [...repRes.data.items];
        }
      } catch {
        // Keep projection resilient if ReadApi throws while transitioning out of READY.
      }
    }

    const canDispatchBusinessCommands =
      !this.destroyed && runState === 'RUNNING' && persistence.status === 'READY';
    const canStartNewGame =
      !this.destroyed &&
      !this.state.startNewGameInFlight &&
      runState === 'DELETED' &&
      persistence.status === 'DELETED';
    const canConfirmCorruptMarker =
      !this.destroyed && Boolean(corruptMarkerPreview?.canConfirmRecovery);

    const mergedNotices =
      appendedNotices.length > 0
        ? [...this.state.notices, ...appendedNotices].slice(-50)
        : this.state.notices;

    this.updateState({
      runState,
      revision,
      nextSeq: meta.nextSeq,
      persistence,
      recommendedRoute: deriveRecommendedRoute(runState, persistence),
      canDispatchBusinessCommands,
      canStartNewGame,
      canConfirmCorruptMarker,
      corruptMarkerPreview,
      player,
      fishing,
      policies,
      inventory,
      reports,
      offlineOverflowSummary: buildOfflineOverflowSummary(reports),
      notices: mergedNotices,
      updateCount: updateReasons ? this.state.updateCount + 1 : this.state.updateCount,
      lastUpdateReasons: updateReasons ? [...updateReasons] : this.state.lastUpdateReasons,
      lastError: lastError === undefined ? this.state.lastError : lastError,
      lastCommand: lastCommand === undefined ? this.state.lastCommand : lastCommand,
    });
  }

  private updateState(patch: Partial<ShellViewState>): void {
    if (this.destroyed) return;
    this.state = {
      ...this.state,
      ...patch,
    };
    const snapshot = this.state;
    for (const listener of Array.from(this.viewListeners)) {
      try {
        listener(snapshot);
      } catch (err) {
        this.listenerErrors += 1;
        this.onListenerError?.(err);
      }
    }
  }
}
