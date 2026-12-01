/**
 * FE-001 Formal Application Shell Controller.
 *
 * Consumes @idle-fishing/contracts STRICTLY via `import type` — zero copied contract definitions,
 * zero backend business rules, zero optimistic asset mutations, and zero direct save-slot access.
 *
 * Covers:
 * - ApplicationApi & ReadApi integration (initialize, dispatch, recoverSave, startNewGame, subscribe, onHide, onShow)
 * - Single in-flight command & lifecycle serialization with exception-safe gate release (R1-01, R1-04)
 * - Live ReadApi projection authority without stale CommandReply revision regression (R1-03)
 * - ApplicationUpdate subscription handling business-revision-unchanged runState/persistence refreshes (APP-T01)
 * - Online BAIT_REWARD_OVERFLOW & CommandReply notices without re-granting rewards or deduping distinct events (APP-T02)
 * - OfflineReport.acc.baitOverflow summary projection (APP-T03)
 * - Idempotent unsubscribe, listener exception isolation, destroy & late-callback protection (APP-T04)
 * - Controlled corrupt-marker recovery live-state & full-binding validation + stale reconfirmation clearing (R1-02, R1-13, SAVE-T13, SAVE-T14)
 * - Standard recovery gate for non-corrupt-marker freezes without bypassing TX_STATE_CORRUPT confirmation (R1-05)
 * - Explicit startNewGame gated strictly to live DELETED+DELETED with clean retryable failure reset (R1-04, R1-08, CMD-T22..T24, SAVE-T15)
 * - Pre-initial-commit & in-flight operation command gates (CMD-T20, R1-04)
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

export interface ActiveReconfirmationPrompt {
  readonly reason: 'CONCURRENT_RECOVERY_STATE_CHANGED';
  readonly previewKey: string;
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
  readonly canRecoverStandard: boolean;
  readonly corruptMarkerPreview: CorruptMarkerRecoveryPreview | null;
  readonly activeReconfirmationPrompt: ActiveReconfirmationPrompt | null;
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
  readonly initInFlight: boolean;
  readonly commandInFlight: boolean;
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

function extractActiveCorruptPreview(persistence: PersistenceView): CorruptMarkerRecoveryPreview | null {
  if (persistence.status !== 'FROZEN' || persistence.reason !== 'TX_STATE_CORRUPT') {
    return null;
  }
  return persistence.corruptMarkerPreview ?? null;
}

function isStandardRecoveryEligible(persistence: PersistenceView): boolean {
  return persistence.status === 'FROZEN' && persistence.reason !== 'TX_STATE_CORRUPT';
}

export function computeCorruptPreviewKey(preview: CorruptMarkerRecoveryPreview | null): string | null {
  if (!preview) return null;
  if (preview.canConfirmRecovery) {
    return JSON.stringify([
      'CONFIRMABLE',
      preview.domain,
      preview.identity.generation,
      preview.identity.epoch,
      preview.corruptMarkerSha256,
      preview.verifiedRevision,
      preview.slotsSnapshotSha256,
      preview.confirmation.token,
      preview.confirmation.binding.domain,
      preview.confirmation.binding.identity.generation,
      preview.confirmation.binding.identity.epoch,
      preview.confirmation.binding.expectedCorruptMarkerSha256,
      preview.confirmation.binding.expectedValidRevision,
      preview.confirmation.binding.expectedSlotsSnapshotSha256,
    ]);
  }
  return JSON.stringify([
    'UNCONFIRMABLE',
    preview.domain,
    preview.identity?.generation ?? '',
    preview.identity?.epoch ?? '',
    preview.corruptMarkerSha256,
    preview.verifiedRevision ?? '',
    preview.slotsSnapshotSha256 ?? '',
  ]);
}

function confirmationsMatch(
  a: ControlledCorruptMarkerRecoveryConfirmation,
  b: ControlledCorruptMarkerRecoveryConfirmation
): boolean {
  return (
    a.token === b.token &&
    a.binding.domain === b.binding.domain &&
    a.binding.identity.generation === b.binding.identity.generation &&
    a.binding.identity.epoch === b.binding.identity.epoch &&
    a.binding.expectedCorruptMarkerSha256 === b.binding.expectedCorruptMarkerSha256 &&
    a.binding.expectedValidRevision === b.binding.expectedValidRevision &&
    a.binding.expectedSlotsSnapshotSha256 === b.binding.expectedSlotsSnapshotSha256
  );
}

function previewsExactlyMatch(
  a: CorruptMarkerRecoveryPreview,
  b: CorruptMarkerRecoveryPreview
): boolean {
  if (a.canConfirmRecovery !== b.canConfirmRecovery) return false;
  if (
    a.domain !== b.domain ||
    a.corruptMarkerSha256 !== b.corruptMarkerSha256 ||
    a.verifiedRevision !== b.verifiedRevision ||
    a.slotsSnapshotSha256 !== b.slotsSnapshotSha256
  ) {
    return false;
  }
  if (a.canConfirmRecovery && b.canConfirmRecovery) {
    return (
      a.identity.generation === b.identity.generation &&
      a.identity.epoch === b.identity.epoch &&
      confirmationsMatch(a.confirmation, b.confirmation)
    );
  }
  return (
    (a.identity?.generation ?? null) === (b.identity?.generation ?? null) &&
    (a.identity?.epoch ?? null) === (b.identity?.epoch ?? null)
  );
}

function resolveActiveReconfirmationKey(
  liveAfter: PersistenceView,
  result: RecoveryResult
): string | null {
  if (result.outcome !== 'FAILED' || result.reason !== 'CONCURRENT_RECOVERY_STATE_CHANGED') {
    return null;
  }
  if (liveAfter.status !== 'FROZEN' || liveAfter.reason !== 'TX_STATE_CORRUPT') {
    return null;
  }
  const livePreview = extractActiveCorruptPreview(liveAfter);
  if (!livePreview || !livePreview.canConfirmRecovery) {
    return null;
  }
  if (!result.corruptMarkerPreview) {
    return null;
  }
  if (!previewsExactlyMatch(result.corruptMarkerPreview, livePreview)) {
    return null;
  }
  return computeCorruptPreviewKey(livePreview);
}

type OperationKind = 'INIT' | 'COMMAND' | 'RECOVERY' | 'NEW_GAME';

interface ActiveOperationOwner {
  readonly token: number;
  readonly kind: OperationKind;
}

interface SyncOverrides {
  readonly overrideRunState?: RunState;
  readonly overridePersistence?: PersistenceView;
  readonly lastError?: ShellViewState['lastError'];
  readonly appendedNotices?: readonly ShellNoticeEntry[];
  readonly lastCommand?: LastCommandFeedback;
  readonly lastRecovery?: LastRecoveryFeedback | null;
  readonly lastNewGame?: LastNewGameFeedback | null;
  readonly initialized?: boolean;
  readonly updateReasons?: readonly ApplicationUpdateReason[];
}

export class FormalAppController {
  private readonly app: ApplicationApi | null;
  private readonly bindingMode: ShellBindingMode;
  private readonly reportPageLimit: number;
  private readonly onListenerError?: (error: unknown) => void;
  private readonly viewListeners = new Set<(state: ShellViewState) => void>();
  private appUnsubscribe: UnsubscribeFn | null = null;
  private nextOpToken = 0;
  private activeOp: ActiveOperationOwner | null = null;
  private activeInitPromise: {
    readonly token: number;
    readonly promise: Promise<Result<{ state: RunState; revision: Nat; reportIds: Id[] }>>;
  } | null = null;
  private lastCommandOwnerToken = 0;
  private activeReconfirmationPreviewKey: string | null = null;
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
      canRecoverStandard: false,
      corruptMarkerPreview: null,
      activeReconfirmationPrompt: null,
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
      initInFlight: false,
      commandInFlight: false,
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

  private isInitInFlight(): boolean {
    return this.activeOp?.kind === 'INIT';
  }

  private isCommandInFlight(): boolean {
    return this.activeOp?.kind === 'COMMAND';
  }

  private isRecoveryInFlight(): boolean {
    return this.activeOp?.kind === 'RECOVERY';
  }

  private isStartNewGameInFlight(): boolean {
    return this.activeOp?.kind === 'NEW_GAME';
  }

  private hasActiveOperation(): boolean {
    return this.activeOp !== null;
  }

  private getActiveOperationDetail(): string {
    switch (this.activeOp?.kind) {
      case 'COMMAND':
        return 'COMMAND_IN_FLIGHT';
      case 'INIT':
        return 'INITIALIZE_IN_FLIGHT';
      case 'NEW_GAME':
        return 'NEW_GAME_IN_FLIGHT';
      case 'RECOVERY':
        return 'RECOVERY_IN_FLIGHT';
      default:
        return 'SHELL_OPERATION_IN_FLIGHT';
    }
  }

  private acquireOperation(kind: OperationKind): number {
    const token = ++this.nextOpToken;
    this.activeOp = { token, kind };
    return token;
  }

  private isOperationOwner(token: number): boolean {
    return this.activeOp !== null && this.activeOp.token === token;
  }

  private releaseOperation(token: number): boolean {
    let released = false;
    if (this.activeOp !== null && this.activeOp.token === token) {
      this.activeOp = null;
      released = true;
    }
    if (this.activeInitPromise !== null && this.activeInitPromise.token === token) {
      this.activeInitPromise = null;
    }
    return released;
  }

  private publishOperationStarted(kind: OperationKind): void {
    this.updateState({
      initInFlight: kind === 'INIT',
      commandInFlight: kind === 'COMMAND',
      startNewGameInFlight: kind === 'NEW_GAME',
      recoveryInFlight: kind === 'RECOVERY',
      canDispatchBusinessCommands: false,
      canStartNewGame: false,
      canConfirmCorruptMarker: false,
      canRecoverStandard: false,
    });
  }

  async initialize(): Promise<Result<{ state: RunState; revision: Nat; reportIds: Id[] }>> {
    if (this.destroyed) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }
    if (!this.app) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'REAL_APPLICATION_API_NOT_YET_BOUND', retryable: false } };
    }
    if (this.activeInitPromise && this.activeOp?.kind === 'INIT' && this.activeInitPromise.token === this.activeOp.token) {
      return this.activeInitPromise.promise;
    }
    if (this.hasActiveOperation()) {
      return {
        ok: false,
        error: {
          code: 'BUSY',
          detail: this.getActiveOperationDetail(),
          retryable: true,
        },
      };
    }

    // Subscribe BEFORE initialize resolves so intermediate runState/persistence transitions arrive.
    if (!this.appUnsubscribe) {
      this.appUnsubscribe = this.app.subscribe((update: ApplicationUpdate) => {
        this.handleApplicationUpdate(update);
      });
    }

    const opToken = this.acquireOperation('INIT');
    this.publishOperationStarted('INIT');
    if (this.destroyed || !this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }

    const appRef = this.app;
    const runInit = async (): Promise<Result<{ state: RunState; revision: Nat; reportIds: Id[] }>> => {
      try {
        const res = await appRef.initialize();
        if (this.destroyed || !this.isOperationOwner(opToken)) {
          this.releaseOperation(opToken);
          return this.destroyed
            ? { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } }
            : res;
        }
        // Release ownership BEFORE publishing state so synchronous re-entry inside subscribers acquires a fresh token.
        this.releaseOperation(opToken);
        if (res.ok === true) {
          this.syncFromReadApi({
            overrideRunState: res.data.state,
            lastError: null,
            initialized: true,
          });
        } else if ('error' in res) {
          this.syncFromReadApi({
            lastError: res.error,
            initialized: true,
          });
        }
        return res;
      } catch (err) {
        const wasOwner = this.releaseOperation(opToken);
        const fail: Result<{ state: RunState; revision: Nat; reportIds: Id[] }> = {
          ok: false,
          error: {
            code: 'NOT_RUNNING',
            detail: `INIT_EXCEPTION:${err instanceof Error ? err.message : String(err)}`,
            retryable: true,
          },
        };
        if (!this.destroyed && wasOwner) {
          this.syncFromReadApi({ lastError: fail.error });
        }
        return fail;
      } finally {
        this.releaseOperation(opToken);
      }
    };

    const promise = runInit();
    if (this.isOperationOwner(opToken)) {
      this.activeInitPromise = { token: opToken, promise };
    }
    return promise;
  }

  async dispatchCommand(command: Command): Promise<Result<CommandReply>> {
    if (this.destroyed) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }
    if (!this.app) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'REAL_APPLICATION_API_NOT_YET_BOUND', retryable: false } };
    }

    // Synchronous single-flight & lifecycle gate (R1-01, R1-04, R2-01): owned per-operation mutual exclusion.
    if (this.hasActiveOperation()) {
      return {
        ok: false,
        error: {
          code: 'BUSY',
          detail: this.getActiveOperationDetail(),
          retryable: true,
        },
      };
    }

    // Always re-verify LIVE ReadApi metadata & persistence immediately before dispatch (R1-04, N18, CMD-T20).
    const liveMeta = this.app.read.commandMetadata();
    const livePersistence = this.app.read.persistence();
    if (liveMeta.runState !== 'RUNNING' || livePersistence.status !== 'READY') {
      const blocked: Result<CommandReply> = {
        ok: false,
        error: {
          code: 'NOT_RUNNING',
          detail: `COMMAND_GATE_BLOCKED:${liveMeta.runState}:${livePersistence.status}`,
          retryable: false,
        },
      };
      this.syncFromReadApi({
        lastError: blocked.error,
        lastCommand: {
          seq: liveMeta.nextSeq,
          expectedRevision: liveMeta.revision,
          commandType: command.type,
          ok: false,
          errorCode: blocked.error.code,
          errorDetail: blocked.error.detail,
          retryable: blocked.error.retryable,
        },
      });
      return blocked;
    }

    const envelope: CommandEnvelope = {
      seq: liveMeta.nextSeq,
      expectedRevision: liveMeta.revision,
      command,
    };

    const opToken = this.acquireOperation('COMMAND');
    this.lastCommandOwnerToken = opToken;
    this.publishOperationStarted('COMMAND');
    if (this.destroyed || !this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }

    try {
      const res = await this.app.dispatch(envelope);
      if (this.destroyed || !this.isOperationOwner(opToken)) {
        this.releaseOperation(opToken);
        return this.destroyed
          ? { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } }
          : res;
      }

      const isLatestOp = opToken === this.lastCommandOwnerToken;
      if (res.ok === true) {
        const commandNotices = this.convertCommandReplyNotices(res.data);
        // R2-01: Release ONLY this operation's token immediately before publishing completion state.
        this.releaseOperation(opToken);
        // R1-03: Never override live ReadApi revision with res.data.revision so newer projections cannot regress.
        this.syncFromReadApi({
          lastError: null,
          appendedNotices: commandNotices,
          lastCommand: isLatestOp
            ? {
                seq: envelope.seq,
                expectedRevision: envelope.expectedRevision,
                commandType: command.type,
                ok: true,
                reply: res.data,
              }
            : undefined,
        });
      } else if ('error' in res) {
        this.releaseOperation(opToken);
        // On STALE_REVISION / BUSY / SAVE_UNCERTAIN / etc., refresh ReadApi projection cleanly without optimistic asset mutation.
        this.syncFromReadApi({
          lastError: res.error,
          lastCommand: isLatestOp
            ? {
                seq: envelope.seq,
                expectedRevision: envelope.expectedRevision,
                commandType: command.type,
                ok: false,
                errorCode: res.error.code,
                errorDetail: res.error.detail,
                retryable: res.error.retryable,
              }
            : undefined,
        });
      } else {
        this.releaseOperation(opToken);
      }
      return res;
    } catch (err) {
      const wasOwner = this.releaseOperation(opToken);
      const failed: Result<CommandReply> = {
        ok: false,
        error: {
          code: 'BUSY',
          detail: `DISPATCH_EXCEPTION:${err instanceof Error ? err.message : String(err)}`,
          retryable: true,
        },
      };
      if (!this.destroyed && wasOwner) {
        this.syncFromReadApi({
          lastError: failed.error,
          lastCommand:
            opToken === this.lastCommandOwnerToken
              ? {
                  seq: envelope.seq,
                  expectedRevision: envelope.expectedRevision,
                  commandType: command.type,
                  ok: false,
                  errorCode: failed.error.code,
                  errorDetail: failed.error.detail,
                  retryable: failed.error.retryable,
                }
              : undefined,
        });
      }
      return failed;
    } finally {
      // Only releases if opToken is STILL the active owner; never clobbers a successor operation started during notification.
      this.releaseOperation(opToken);
    }
  }

  async recoverStandard(): Promise<RecoveryResult> {
    if (this.destroyed) {
      return { outcome: 'CANCELLED_DESTROYED', mutationStarted: false };
    }
    if (!this.app) {
      return { outcome: 'FAILED', reason: 'IO_UNAVAILABLE' };
    }
    if (this.hasActiveOperation()) {
      return { outcome: 'FAILED', reason: 'PENDING_RECOVERY_REQUIRED' };
    }

    // R2-03 / R1-05: Always re-verify LIVE ReadApi persistence & exact standard-recovery eligibility before sending.
    const livePersistence = this.app.read.persistence();
    if (!isStandardRecoveryEligible(livePersistence)) {
      this.syncFromReadApi();
      if (livePersistence.status === 'FROZEN' && livePersistence.reason === 'TX_STATE_CORRUPT') {
        return {
          outcome: 'FAILED',
          reason: 'TX_STATE_CORRUPT',
          corruptMarkerPreview: livePersistence.corruptMarkerPreview,
        };
      }
      return { outcome: 'FAILED', reason: 'PENDING_RECOVERY_REQUIRED' };
    }

    const opToken = this.acquireOperation('RECOVERY');
    this.publishOperationStarted('RECOVERY');
    if (this.destroyed || !this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      return { outcome: 'CANCELLED_DESTROYED', mutationStarted: false };
    }

    try {
      const result = await this.app.recoverSave({ mode: 'STANDARD' });
      if (this.destroyed || !this.isOperationOwner(opToken)) {
        this.releaseOperation(opToken);
        return result;
      }

      // R2-04 / R1-13: Read live ReadApi BEFORE releasing ownership so any read fault enters catch while still owner.
      const liveAfter = this.app.read.persistence();
      const reconfirmKey = resolveActiveReconfirmationKey(liveAfter, result);
      this.activeReconfirmationPreviewKey = reconfirmKey;
      this.releaseOperation(opToken);

      this.syncFromReadApi({
        lastError: null,
        lastRecovery: {
          mode: 'STANDARD',
          outcome: result.outcome,
          reason: result.outcome === 'FAILED' ? result.reason : undefined,
          requiresReconfirmation: reconfirmKey !== null,
        },
      });
      return result;
    } catch {
      const wasOwner = this.releaseOperation(opToken);
      const fail: RecoveryResult = { outcome: 'FAILED', reason: 'IO_UNAVAILABLE' };
      if (!this.destroyed && wasOwner) {
        this.syncFromReadApi({
          lastRecovery: {
            mode: 'STANDARD',
            outcome: 'FAILED',
            reason: 'IO_UNAVAILABLE',
            requiresReconfirmation: false,
          },
        });
      }
      return fail;
    } finally {
      this.releaseOperation(opToken);
    }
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
    if (this.hasActiveOperation()) {
      return { outcome: 'FAILED', reason: 'PENDING_RECOVERY_REQUIRED' };
    }

    // R1-02 (N07, N08, N10, N20): Always verify LIVE ReadApi state & full confirmation binding before sending.
    const livePersistence = this.app.read.persistence();
    if (livePersistence.status !== 'FROZEN' || livePersistence.reason !== 'TX_STATE_CORRUPT') {
      this.activeReconfirmationPreviewKey = null;
      const failRes: RecoveryResult = {
        outcome: 'FAILED',
        reason: 'CORRUPT_MARKER_NO_VALID_SAVE',
      };
      this.syncFromReadApi({
        lastRecovery: {
          mode: 'CONFIRM_CORRUPT_MARKER',
          outcome: 'FAILED',
          reason: failRes.reason,
          requiresReconfirmation: false,
        },
      });
      return failRes;
    }

    const livePreview = livePersistence.corruptMarkerPreview ?? null;
    if (!livePreview || !livePreview.canConfirmRecovery) {
      this.activeReconfirmationPreviewKey = null;
      const failRes: RecoveryResult = {
        outcome: 'FAILED',
        reason: 'CORRUPT_MARKER_NO_VALID_SAVE',
        corruptMarkerPreview: livePreview ?? undefined,
      };
      this.syncFromReadApi({
        lastRecovery: {
          mode: 'CONFIRM_CORRUPT_MARKER',
          outcome: 'FAILED',
          reason: failRes.reason,
          requiresReconfirmation: false,
        },
      });
      return failRes;
    }

    const shownPreview = this.state.corruptMarkerPreview;
    const candidate =
      explicitConfirmation ?? (shownPreview && shownPreview.canConfirmRecovery ? shownPreview.confirmation : null);
    if (!candidate) {
      this.activeReconfirmationPreviewKey = null;
      const failRes: RecoveryResult = {
        outcome: 'FAILED',
        reason: 'CORRUPT_MARKER_NO_VALID_SAVE',
        corruptMarkerPreview: livePreview,
      };
      this.syncFromReadApi({
        lastRecovery: {
          mode: 'CONFIRM_CORRUPT_MARKER',
          outcome: 'FAILED',
          reason: failRes.reason,
          requiresReconfirmation: false,
        },
      });
      return failRes;
    }

    // Refuse stale/unreviewed confirmation whenever live preview differs from what the user confirmed.
    if (!confirmationsMatch(candidate, livePreview.confirmation)) {
      this.activeReconfirmationPreviewKey = computeCorruptPreviewKey(livePreview);
      const driftRes: RecoveryResult = {
        outcome: 'FAILED',
        reason: 'CONCURRENT_RECOVERY_STATE_CHANGED',
        corruptMarkerPreview: livePreview,
      };
      this.syncFromReadApi({
        lastRecovery: {
          mode: 'CONFIRM_CORRUPT_MARKER',
          outcome: 'FAILED',
          reason: 'CONCURRENT_RECOVERY_STATE_CHANGED',
          requiresReconfirmation: true,
        },
      });
      return driftRes;
    }

    const opToken = this.acquireOperation('RECOVERY');
    this.publishOperationStarted('RECOVERY');
    if (this.destroyed || !this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      return { outcome: 'CANCELLED_DESTROYED', mutationStarted: false };
    }

    try {
      const result = await this.app.recoverSave({
        mode: 'CONFIRM_CORRUPT_MARKER',
        confirmation: candidate,
      });
      if (this.destroyed || !this.isOperationOwner(opToken)) {
        this.releaseOperation(opToken);
        return result;
      }

      // R2-04 / R1-13: Read live ReadApi BEFORE releasing ownership so any read fault enters catch while still owner.
      const liveAfter = this.app.read.persistence();
      const reconfirmKey = resolveActiveReconfirmationKey(liveAfter, result);
      this.activeReconfirmationPreviewKey = reconfirmKey;
      this.releaseOperation(opToken);

      this.syncFromReadApi({
        lastError: null,
        lastRecovery: {
          mode: 'CONFIRM_CORRUPT_MARKER',
          outcome: result.outcome,
          reason: result.outcome === 'FAILED' ? result.reason : undefined,
          requiresReconfirmation: reconfirmKey !== null,
        },
      });
      return result;
    } catch {
      const wasOwner = this.releaseOperation(opToken);
      const fail: RecoveryResult = { outcome: 'FAILED', reason: 'IO_UNAVAILABLE' };
      if (!this.destroyed && wasOwner) {
        this.syncFromReadApi({
          lastRecovery: {
            mode: 'CONFIRM_CORRUPT_MARKER',
            outcome: 'FAILED',
            reason: 'IO_UNAVAILABLE',
            requiresReconfirmation: false,
          },
        });
      }
      return fail;
    } finally {
      this.releaseOperation(opToken);
    }
  }

  async startNewGame(): Promise<Result<StartNewGameReply>> {
    if (this.destroyed) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }
    if (!this.app) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'REAL_APPLICATION_API_NOT_YET_BOUND', retryable: false } };
    }
    if (this.isStartNewGameInFlight()) {
      return { ok: false, error: { code: 'BUSY', detail: 'NEW_GAME_IN_PROGRESS', retryable: true } };
    }
    if (this.hasActiveOperation()) {
      return { ok: false, error: { code: 'BUSY', detail: 'SHELL_OPERATION_IN_FLIGHT', retryable: true } };
    }

    // Strict P2-01 & R1-04 (N19) live precondition: ONLY live DELETED && DELETED may invoke startNewGame.
    const liveMeta = this.app.read.commandMetadata();
    const livePersistence = this.app.read.persistence();
    if (liveMeta.runState !== 'DELETED' || livePersistence.status !== 'DELETED') {
      const code: ErrorCode =
        livePersistence.status === 'FROZEN'
          ? 'SAVE_IO'
          : liveMeta.runState === 'RUNNING' && livePersistence.status === 'READY'
            ? 'NO_CHANGE'
            : 'NOT_RUNNING';
      const rejected: Result<StartNewGameReply> = {
        ok: false,
        error: {
          code,
          detail: `START_NEW_GAME_FORBIDDEN_IN_STATE:${liveMeta.runState}:${livePersistence.status}`,
          retryable: false,
        },
      };
      this.syncFromReadApi({
        lastError: rejected.error,
        lastNewGame: {
          ok: false,
          errorCode: rejected.error.code,
          errorDetail: rejected.error.detail,
        },
      });
      return rejected;
    }

    const opToken = this.acquireOperation('NEW_GAME');
    this.publishOperationStarted('NEW_GAME');
    if (this.destroyed || !this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }

    try {
      const res = await this.app.startNewGame();
      if (this.destroyed || !this.isOperationOwner(opToken)) {
        this.releaseOperation(opToken);
        return this.destroyed
          ? { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } }
          : res;
      }

      // R1-08 & R2-01: Release ONLY this operation's token BEFORE syncFromReadApi so retryable state & subscriber re-entry are atomic.
      this.releaseOperation(opToken);
      if (res.ok === true) {
        this.activeReconfirmationPreviewKey = null;
        this.syncFromReadApi({
          overrideRunState: res.data.state,
          lastError: null,
          lastNewGame: { ok: true, reply: res.data },
        });
      } else if ('error' in res) {
        this.syncFromReadApi({
          lastError: res.error,
          lastNewGame: {
            ok: false,
            errorCode: res.error.code,
            errorDetail: res.error.detail,
          },
        });
      }
      return res;
    } catch (err) {
      const wasOwner = this.releaseOperation(opToken);
      const failed: Result<StartNewGameReply> = {
        ok: false,
        error: {
          code: 'BUSY',
          detail: `START_NEW_GAME_EXCEPTION:${err instanceof Error ? err.message : String(err)}`,
          retryable: true,
        },
      };
      if (!this.destroyed && wasOwner) {
        this.syncFromReadApi({
          lastError: failed.error,
          lastNewGame: {
            ok: false,
            errorCode: failed.error.code,
            errorDetail: failed.error.detail,
          },
        });
      }
      return failed;
    } finally {
      this.releaseOperation(opToken);
    }
  }

  async handlePlatformHide(): Promise<Result<void>> {
    if (this.destroyed || !this.app) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_UNAVAILABLE', retryable: false } };
    }
    try {
      return await this.app.onHide();
    } catch (err) {
      return {
        ok: false,
        error: {
          code: 'NOT_RUNNING',
          detail: `ON_HIDE_EXCEPTION:${err instanceof Error ? err.message : String(err)}`,
          retryable: true,
        },
      };
    }
  }

  async handlePlatformShow(): Promise<Result<void>> {
    if (this.destroyed || !this.app) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_UNAVAILABLE', retryable: false } };
    }
    try {
      return await this.app.onShow();
    } catch (err) {
      return {
        ok: false,
        error: {
          code: 'NOT_RUNNING',
          detail: `ON_SHOW_EXCEPTION:${err instanceof Error ? err.message : String(err)}`,
          retryable: true,
        },
      };
    }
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
    this.activeOp = null;
    this.activeInitPromise = null;
    this.activeReconfirmationPreviewKey = null;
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
      canRecoverStandard: false,
      activeReconfirmationPrompt: null,
      initInFlight: false,
      commandInFlight: false,
      startNewGameInFlight: false,
      recoveryInFlight: false,
    };
    this.viewListeners.clear();
  }

  private handleApplicationUpdate(update: ApplicationUpdate): void {
    if (this.destroyed || !this.app) return;

    const incomingNotices = this.convertSubscriptionNotices(update.notices ?? []);
    this.syncFromReadApi({
      overrideRunState: update.runState,
      overridePersistence: update.persistence,
      lastError: this.state.lastError,
      appendedNotices: incomingNotices,
      updateReasons: update.reasons,
    });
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

  private syncFromReadApi(overrides: SyncOverrides = {}): void {
    if (this.destroyed || !this.app) return;

    const read = this.app.read;
    const meta = read.commandMetadata();
    const persistence = overrides.overridePersistence ?? read.persistence();
    const runState = overrides.overrideRunState ?? meta.runState;
    // R1-03: Always source revision from live ReadApi commandMetadata so projections stay atomic and support legal rev 0 new epochs.
    const revision = meta.revision;
    // R2-04 / R1-13: Active recovery target ALWAYS comes from the authoritative ReadApi persistence view.
    const corruptMarkerPreview = extractActiveCorruptPreview(persistence);

    // R1-13 / R2-04: Clear stale reconfirmation instruction whenever leaving confirmable TX_STATE_CORRUPT or changing preview target.
    const previewKey = computeCorruptPreviewKey(corruptMarkerPreview);
    if (
      persistence.status !== 'FROZEN' ||
      persistence.reason !== 'TX_STATE_CORRUPT' ||
      !corruptMarkerPreview?.canConfirmRecovery ||
      !previewKey ||
      (this.activeReconfirmationPreviewKey !== null && this.activeReconfirmationPreviewKey !== previewKey)
    ) {
      this.activeReconfirmationPreviewKey = null;
    }
    const activeReconfirmationPrompt: ActiveReconfirmationPrompt | null = this.activeReconfirmationPreviewKey
      ? {
          reason: 'CONCURRENT_RECOVERY_STATE_CHANGED',
          previewKey: this.activeReconfirmationPreviewKey,
        }
      : null;

    let player: PlayerView | null = null;
    let fishing: PublicFishing | null = null;
    let policies: Policies | null = null;
    let inventory: ShellInventorySummary | null = null;
    let reports: readonly OfflineReport[] = [];

    if (
      persistence.status === 'READY' ||
      runState === 'RUNNING' ||
      runState === 'BACKGROUND' ||
      runState === 'OFFLINE_SETTLING'
    ) {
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

    const anyInFlight = this.hasActiveOperation();

    const canDispatchBusinessCommands =
      !this.destroyed && !anyInFlight && runState === 'RUNNING' && persistence.status === 'READY';
    const canStartNewGame =
      !this.destroyed && !anyInFlight && runState === 'DELETED' && persistence.status === 'DELETED';
    const canConfirmCorruptMarker =
      !this.destroyed &&
      !anyInFlight &&
      persistence.status === 'FROZEN' &&
      persistence.reason === 'TX_STATE_CORRUPT' &&
      Boolean(corruptMarkerPreview?.canConfirmRecovery);
    const canRecoverStandard =
      !this.destroyed && !anyInFlight && isStandardRecoveryEligible(persistence);

    const appended = overrides.appendedNotices ?? [];
    const mergedNotices =
      appended.length > 0 ? [...this.state.notices, ...appended].slice(-50) : this.state.notices;

    let nextLastRecovery =
      overrides.lastRecovery !== undefined ? overrides.lastRecovery : this.state.lastRecovery;
    if (nextLastRecovery && nextLastRecovery.requiresReconfirmation && activeReconfirmationPrompt === null) {
      nextLastRecovery = {
        ...nextLastRecovery,
        requiresReconfirmation: false,
      };
    }

    this.updateState({
      initialized: overrides.initialized ?? this.state.initialized,
      runState,
      revision,
      nextSeq: meta.nextSeq,
      persistence,
      recommendedRoute: deriveRecommendedRoute(runState, persistence),
      canDispatchBusinessCommands,
      canStartNewGame,
      canConfirmCorruptMarker,
      canRecoverStandard,
      corruptMarkerPreview,
      activeReconfirmationPrompt,
      player,
      fishing,
      policies,
      inventory,
      reports,
      offlineOverflowSummary: buildOfflineOverflowSummary(reports),
      notices: mergedNotices,
      updateCount: overrides.updateReasons ? this.state.updateCount + 1 : this.state.updateCount,
      lastUpdateReasons: overrides.updateReasons ? [...overrides.updateReasons] : this.state.lastUpdateReasons,
      lastError: overrides.lastError === undefined ? this.state.lastError : overrides.lastError,
      lastCommand: overrides.lastCommand === undefined ? this.state.lastCommand : overrides.lastCommand,
      lastRecovery: nextLastRecovery,
      lastNewGame: overrides.lastNewGame === undefined ? this.state.lastNewGame : overrides.lastNewGame,
      initInFlight: this.isInitInFlight(),
      commandInFlight: this.isCommandInFlight(),
      startNewGameInFlight: this.isStartNewGameInFlight(),
      recoveryInFlight: this.isRecoveryInFlight(),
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
      if (this.destroyed) break;
      try {
        listener(snapshot);
      } catch (err) {
        this.listenerErrors += 1;
        this.onListenerError?.(err);
      }
    }
  }
}
