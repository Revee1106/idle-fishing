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
  AchievementView,
  AdmissionResult,
  Aggregate,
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
  DeleteChallenge,
  EquipmentView,
  ErrorCode,
  Id,
  Nat,
  OfferView,
  OfflineReport,
  Page,
  PageRequest,
  PersistenceView,
  PlayerView,
  Policies,
  PublicCatchArchive,
  PublicFish,
  PublicFishing,
  PublicRecordEntry,
  ReadApi,
  RecoveryFailureReason,
  RecoveryResult,
  RegionView,
  Result,
  RunState,
  SaveFailure,
  SaveIdentity,
  Selection,
  SpeciesView,
  StartNewGameReply,
  TankView,
} from '@idle-fishing/contracts';
import type { ShellPageId, UnsubscribeFn } from './ShellNavigation';

export type ShellBindingMode =
  | 'PRODUCTION_REAL'
  | 'PRODUCTION_UNBOUND'
  | 'EXPLICIT_DEV_MOCK'
  | 'EXPLICIT_DEV_REAL_ENGINE';

export interface CommandRetryHandle {
  readonly kind: 'COMMAND_RETRY_HANDLE';
  readonly seq: Nat;
  readonly expectedRevision: Nat;
  readonly commandType: Command['type'];
}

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

export interface PendingRetryCommandContext {
  readonly seq: Nat;
  readonly expectedRevision: Nat;
  readonly commandType: Command['type'];
  readonly envelope: CommandEnvelope;
  readonly retryHandle: CommandRetryHandle;
}

export interface LastCommandFeedback {
  readonly seq: Nat;
  readonly expectedRevision: Nat;
  readonly commandType: Command['type'];
  readonly envelope?: CommandEnvelope;
  readonly retryHandle?: CommandRetryHandle;
  readonly ok: boolean;
  readonly reply?: CommandReply;
  readonly errorCode?: ErrorCode;
  readonly errorDetail?: string;
  readonly retryable?: boolean;
}

export interface LastRecoveryFeedback {
  readonly mode: 'STANDARD' | 'CONFIRM_CORRUPT_MARKER';
  readonly outcome: RecoveryResult['outcome'];
  readonly reason?: RecoveryFailureReason;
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
  readonly pending?: PublicFish;
}

export type ShellTankCatalogItem = ReturnType<ReadApi['tankCatalog']>[number];
export type ShellDiscoveryItem = ReturnType<ReadApi['discoveries']>[number];
export type ShellAdOptionItem = ReturnType<ReadApi['adOptions']>[number];
export type ShellAdStatus = ReturnType<ReadApi['adStatus']>;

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
  readonly canRequestDelete: boolean;
  readonly corruptMarkerPreview: CorruptMarkerRecoveryPreview | null;
  readonly activeReconfirmationPrompt: ActiveReconfirmationPrompt | null;
  readonly activeDeleteChallenge: DeleteChallenge | null;
  readonly player: PlayerView | null;
  readonly fishing: PublicFishing | null;
  readonly policies: Policies | null;
  readonly inventory: ShellInventorySummary | null;
  readonly regions: readonly RegionView[];
  readonly offers: readonly OfferView[];
  readonly equipmentCatalog: readonly EquipmentView[];
  readonly tanks: readonly TankView[];
  readonly tankCatalog: readonly ShellTankCatalogItem[];
  readonly achievements: readonly AchievementView[];
  readonly discoveries: readonly ShellDiscoveryItem[];
  readonly statistics: Aggregate | null;
  readonly adOptions: readonly ShellAdOptionItem[];
  readonly adStatus: ShellAdStatus;
  readonly reports: readonly OfflineReport[];
  readonly offlineOverflowSummary: readonly OfflineOverflowRow[];
  readonly notices: readonly ShellNoticeEntry[];
  readonly updateCount: number;
  readonly lastUpdateReasons: readonly ApplicationUpdateReason[];
  readonly lastError: { readonly code: ErrorCode | 'APP_UNBOUND'; readonly detail?: string; readonly retryable: boolean } | null;
  readonly lastCommand: LastCommandFeedback | null;
  readonly pendingRetryCommand: PendingRetryCommandContext | null;
  readonly lastRecovery: LastRecoveryFeedback | null;
  readonly lastNewGame: LastNewGameFeedback | null;
  readonly initInFlight: boolean;
  readonly commandInFlight: boolean;
  readonly startNewGameInFlight: boolean;
  readonly recoveryInFlight: boolean;
  readonly deleteInFlight: boolean;
}

export interface FormalAppControllerOptions {
  readonly bindingMode: ShellBindingMode;
  readonly reportPageLimit?: number;
  readonly storageDomain?: Id;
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

function deepCloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      deepFreeze(value[i]);
    }
  } else {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record);
    for (let i = 0; i < keys.length; i += 1) {
      deepFreeze(record[keys[i]]);
    }
  }
  return Object.freeze(value);
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

function extractActiveCorruptPreview(persistence: PersistenceView): CorruptMarkerRecoveryPreview | null {
  if (persistence.status !== 'FROZEN') {
    return null;
  }
  if (
    persistence.reason !== 'TX_STATE_CORRUPT' &&
    persistence.reason !== 'CONCURRENT_RECOVERY_STATE_CHANGED'
  ) {
    return null;
  }
  return persistence.corruptMarkerPreview ?? null;
}

function isValidConfirmableCorruptPreview(
  preview: CorruptMarkerRecoveryPreview | null | undefined
): preview is Extract<CorruptMarkerRecoveryPreview, { canConfirmRecovery: true }> {
  if (!preview || preview.canConfirmRecovery !== true) return false;
  if (typeof preview.domain !== 'string' || preview.domain.length === 0) return false;
  if (
    !preview.identity ||
    typeof preview.identity.generation !== 'string' ||
    preview.identity.generation.length === 0 ||
    typeof preview.identity.epoch !== 'string' ||
    preview.identity.epoch.length === 0
  ) {
    return false;
  }
  if (
    typeof preview.corruptMarkerSha256 !== 'string' ||
    preview.corruptMarkerSha256.length === 0 ||
    typeof preview.verifiedRevision !== 'string' ||
    preview.verifiedRevision.length === 0 ||
    typeof preview.slotsSnapshotSha256 !== 'string' ||
    preview.slotsSnapshotSha256.length === 0
  ) {
    return false;
  }
  const conf = preview.confirmation;
  if (!conf || typeof conf.token !== 'string' || conf.token.length === 0 || !conf.binding) {
    return false;
  }
  return (
    conf.binding.domain === preview.domain &&
    conf.binding.identity?.generation === preview.identity.generation &&
    conf.binding.identity?.epoch === preview.identity.epoch &&
    conf.binding.expectedCorruptMarkerSha256 === preview.corruptMarkerSha256 &&
    conf.binding.expectedValidRevision === preview.verifiedRevision &&
    conf.binding.expectedSlotsSnapshotSha256 === preview.slotsSnapshotSha256
  );
}

function isStandardRecoveryEligible(persistence: PersistenceView): boolean {
  if (persistence.status !== 'FROZEN') return false;
  if (persistence.reason === 'TX_STATE_CORRUPT' || persistence.reason === 'CORRUPT_MARKER_NO_VALID_SAVE') {
    return false;
  }
  if (persistence.reason === 'CONCURRENT_RECOVERY_STATE_CHANGED' && persistence.corruptMarkerPreview !== undefined) {
    return false;
  }
  return true;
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
  const livePreview = extractActiveCorruptPreview(liveAfter);
  if (!isValidConfirmableCorruptPreview(livePreview)) {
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

function sameReadyIdentity(a: PersistenceView, b: PersistenceView): boolean {
  if (a.status !== 'READY' || b.status !== 'READY') return false;
  return a.identity.generation === b.identity.generation && a.identity.epoch === b.identity.epoch;
}

function sameRetryCommandScope(a: InternalRetryRecord, b: InternalRetryRecord): boolean {
  return (
    a.controller === b.controller &&
    a.app === b.app &&
    a.session === b.session &&
    !a.revoked &&
    !b.revoked &&
    !a.session.revoked &&
    !b.session.revoked &&
    a.generation === b.generation &&
    a.epoch === b.epoch &&
    a.storageDomain === b.storageDomain &&
    a.envelopeSnapshot.seq === b.envelopeSnapshot.seq
  );
}

function sameLogicalRetryCommand(a: InternalRetryRecord, b: InternalRetryRecord): boolean {
  return sameRetryCommandScope(a, b) && a.canonicalSnapshotJson === b.canonicalSnapshotJson;
}

interface RetrySessionToken {
  revoked: boolean;
}

type RetryContextKind = 'HANDLE' | 'ENVELOPE';

interface RetryContextBinding {
  readonly record: InternalRetryRecord;
  readonly kind: RetryContextKind;
}

interface InternalRetryRecord {
  readonly controller: FormalAppController;
  readonly app: ApplicationApi;
  readonly session: RetrySessionToken;
  readonly generation: Nat;
  readonly epoch: Id;
  readonly storageDomain: Id | null;
  readonly envelopeSnapshot: CommandEnvelope;
  readonly canonicalSnapshotJson: string;
  readonly handle: CommandRetryHandle;
  readonly canonicalHandleJson: string;
  pendingUncertain: boolean;
  revoked: boolean;
}

type OperationKind = 'INIT' | 'COMMAND' | 'RECOVERY' | 'NEW_GAME' | 'DELETE';

interface ActiveOperationOwner {
  readonly token: number;
  readonly kind: OperationKind;
}

type LiveCoreSnapshot =
  | {
      readonly ok: true;
      readonly meta: { readonly revision: Nat; readonly nextSeq: Nat; readonly runState: RunState };
      readonly persistence: PersistenceView;
      readonly errorMessage?: undefined;
    }
  | {
      readonly ok: false;
      readonly meta?: undefined;
      readonly persistence?: undefined;
      readonly errorMessage: string;
    };

const MAX_LIVE_READ_ATTEMPTS = 2;

interface SyncOverrides {
  readonly overrideRunState?: RunState;
  readonly overridePersistence?: PersistenceView;
  readonly lastError?: ShellViewState['lastError'];
  readonly appendedNotices?: readonly ShellNoticeEntry[];
  readonly lastCommand?: LastCommandFeedback | null;
  readonly lastRecovery?: LastRecoveryFeedback | null;
  readonly lastNewGame?: LastNewGameFeedback | null;
  readonly activeDeleteChallenge?: DeleteChallenge | null;
  readonly initialized?: boolean;
  readonly updateReasons?: readonly ApplicationUpdateReason[];
}

export class FormalAppController {
  private readonly app: ApplicationApi | null;
  private readonly bindingMode: ShellBindingMode;
  private readonly reportPageLimit: number;
  private readonly boundStorageDomain: Id | null;
  private readonly onListenerError?: (error: unknown) => void;
  private readonly viewListeners = new Set<(state: ShellViewState) => void>();
  private readonly retryContexts = new WeakMap<object, RetryContextBinding>();
  private readonly activeRetryRecords = new Set<InternalRetryRecord>();
  private currentRetrySession: RetrySessionToken = { revoked: false };
  private appUnsubscribe: UnsubscribeFn | null = null;
  private nextOpToken = 0;
  private activeOp: ActiveOperationOwner | null = null;
  private activeInitPromise: {
    readonly token: number;
    readonly promise: Promise<Result<{ state: RunState; revision: Nat; reportIds: Id[] }>>;
  } | null = null;
  private activeReadyIdentity: SaveIdentity | null = null;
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
    this.boundStorageDomain = options.storageDomain ?? null;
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
      canRequestDelete: false,
      corruptMarkerPreview: null,
      activeReconfirmationPrompt: null,
      activeDeleteChallenge: null,
      player: null,
      fishing: null,
      policies: null,
      inventory: null,
      regions: [],
      offers: [],
      equipmentCatalog: [],
      tanks: [],
      tankCatalog: [],
      achievements: [],
      discoveries: [],
      statistics: null,
      adOptions: [],
      adStatus: undefined,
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
      pendingRetryCommand: null,
      lastRecovery: null,
      lastNewGame: null,
      initInFlight: false,
      commandInFlight: false,
      startNewGameInFlight: false,
      recoveryInFlight: false,
      deleteInFlight: false,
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

  private isDeleteInFlight(): boolean {
    return this.activeOp?.kind === 'DELETE';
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
      case 'DELETE':
        return 'DELETE_IN_FLIGHT';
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

  private revokeAllRetryContexts(): void {
    this.currentRetrySession.revoked = true;
    this.currentRetrySession = { revoked: false };
    for (const rec of this.activeRetryRecords) {
      rec.revoked = true;
    }
    this.activeRetryRecords.clear();
  }

  private isUncertainCommandOutcome(res: Result<CommandReply>, snap: LiveCoreSnapshot): boolean {
    if (res.ok === true) return false;
    if (res.error.code === 'SAVE_UNCERTAIN') return true;
    if (res.error.detail?.startsWith('DISPATCH_EXCEPTION:')) return true;
    return snap.ok && snap.persistence.status === 'FROZEN';
  }

  private retainAndPruneRetryRecord(
    record: InternalRetryRecord,
    snap: LiveCoreSnapshot,
    res: Result<CommandReply>
  ): void {
    if (record.revoked || record.session.revoked || record.session !== this.currentRetrySession) {
      this.activeRetryRecords.delete(record);
      return;
    }

    const uncertain = this.isUncertainCommandOutcome(res, snap);
    const isTransientBlock = res.ok === false && (res.error.code === 'BUSY' || res.error.code === 'NOT_RUNNING');
    if (uncertain) {
      record.pendingUncertain = true;
    } else if (record.pendingUncertain && !isTransientBlock) {
      // Only a definitive non-transient outcome on this same record resolves its own pending uncertain state.
      record.pendingUncertain = false;
    }

    const recordSeq = BigInt(record.envelopeSnapshot.seq);
    const readyNextSeq =
      res.ok === true && snap.ok && snap.persistence.status === 'READY' ? BigInt(snap.meta.nextSeq) : null;

    let canonicalPendingReuse: InternalRetryRecord | null = null;
    // Preserve unresolved pendingUncertain records across historical replays, failures, and stale retries,
    // while keeping same-seq pending contexts strictly bounded without merging distinct commands.
    for (const existing of Array.from(this.activeRetryRecords)) {
      if (existing === record) continue;
      if (!existing.pendingUncertain) {
        this.activeRetryRecords.delete(existing);
        continue;
      }
      const existingSeq = BigInt(existing.envelopeSnapshot.seq);
      const supersededByNewerCommit =
        readyNextSeq !== null && recordSeq >= existingSeq && readyNextSeq > existingSeq;
      if (supersededByNewerCommit) {
        existing.pendingUncertain = false;
        this.activeRetryRecords.delete(existing);
        continue;
      }
      if (record.pendingUncertain && sameRetryCommandScope(existing, record)) {
        if (sameLogicalRetryCommand(existing, record)) {
          // Equivalent logical command repeated under SAVE_UNCERTAIN: retain the single canonical record
          // with its original immutable envelope and alias the new handle/envelope keys to it.
          canonicalPendingReuse = existing;
        } else {
          // Distinct canonical command at the same seq entered SAVE_UNCERTAIN: never merge distinct envelopes
          // and never grow unbounded; authoritatively revoke the older pending context.
          existing.pendingUncertain = false;
          existing.revoked = true;
          this.activeRetryRecords.delete(existing);
        }
      }
    }

    if (canonicalPendingReuse !== null) {
      record.pendingUncertain = false;
      record.revoked = true;
      this.activeRetryRecords.delete(record);
      this.retryContexts.set(record.handle, { record: canonicalPendingReuse, kind: 'HANDLE' });
      this.retryContexts.set(record.envelopeSnapshot, { record: canonicalPendingReuse, kind: 'ENVELOPE' });
      return;
    }

    this.activeRetryRecords.add(record);
  }

  private getActivePendingRetryRecord(): InternalRetryRecord | null {
    for (const rec of this.activeRetryRecords) {
      if (rec.pendingUncertain && !rec.revoked && !rec.session.revoked && rec.session === this.currentRetrySession) {
        return rec;
      }
    }
    return null;
  }

  private buildPendingRetryCommandView(): PendingRetryCommandContext | null {
    const pending = this.getActivePendingRetryRecord();
    if (!pending) return null;
    return {
      seq: pending.envelopeSnapshot.seq,
      expectedRevision: pending.envelopeSnapshot.expectedRevision,
      commandType: pending.envelopeSnapshot.command.type,
      envelope: pending.envelopeSnapshot,
      retryHandle: pending.handle,
    };
  }

  getRetainedRetryRecordCount(): number {
    return this.activeRetryRecords.size;
  }

  private publishOperationStarted(kind: OperationKind): void {
    this.updateState({
      initInFlight: kind === 'INIT',
      commandInFlight: kind === 'COMMAND',
      startNewGameInFlight: kind === 'NEW_GAME',
      recoveryInFlight: kind === 'RECOVERY',
      deleteInFlight: kind === 'DELETE',
      canDispatchBusinessCommands: false,
      canStartNewGame: false,
      canConfirmCorruptMarker: false,
      canRecoverStandard: false,
      canRequestDelete: false,
    });
  }

  async initialize(): Promise<Result<{ state: RunState; revision: Nat; reportIds: Id[] }>> {
    type InitReply = Result<{ state: RunState; revision: Nat; reportIds: Id[] }>;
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
    let resolveShared!: (value: InitReply) => void;
    const sharedPromise = new Promise<InitReply>((resolve) => {
      resolveShared = resolve;
    });
    // R3-03 / Z06: Register shared pending promise BEFORE publishing INIT start so sync subscriber re-entry shares it.
    this.activeInitPromise = { token: opToken, promise: sharedPromise };

    this.publishOperationStarted('INIT');
    if (this.destroyed || !this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      const cancelled: InitReply = {
        ok: false,
        error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false },
      };
      resolveShared(cancelled);
      return sharedPromise;
    }

    const appRef = this.app;
    void (async () => {
      let finalResult: InitReply;
      let isException = false;
      try {
        finalResult = await appRef.initialize();
      } catch (err) {
        isException = true;
        finalResult = {
          ok: false,
          error: {
            code: 'NOT_RUNNING',
            detail: `INIT_EXCEPTION:${err instanceof Error ? err.message : String(err)}`,
            retryable: true,
          },
        };
      }

      if (this.destroyed) {
        this.releaseOperation(opToken);
        resolveShared({ ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } });
        return;
      }
      if (!this.isOperationOwner(opToken)) {
        this.releaseOperation(opToken);
        resolveShared(finalResult);
        return;
      }

      this.settleOperationAndPublish(opToken, () => {
        if (finalResult.ok === true) {
          return {
            overrideRunState: finalResult.data.state,
            lastError: null,
            initialized: true,
          };
        }
        return {
          lastError: finalResult.error,
          initialized: isException ? undefined : true,
        };
      });
      resolveShared(finalResult);
    })();

    return sharedPromise;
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

    // Phase 1: Pre-publish live ReadApi verification.
    const initialSnap = this.readLiveCoreSnapshot();
    if (!initialSnap.ok) {
      const blocked: Result<CommandReply> = {
        ok: false,
        error: {
          code: 'NOT_RUNNING',
          detail: `COMMAND_READ_UNAVAILABLE:${initialSnap.errorMessage}`,
          retryable: true,
        },
      };
      this.publishDegradedProjection({ lastError: blocked.error }, initialSnap.errorMessage);
      return blocked;
    }

    const liveMeta = initialSnap.meta;
    const livePersistence = initialSnap.persistence;
    if (liveMeta.runState !== 'RUNNING' || livePersistence.status !== 'READY') {
      const blocked: Result<CommandReply> = {
        ok: false,
        error: {
          code: 'NOT_RUNNING',
          detail: `COMMAND_GATE_BLOCKED:${liveMeta.runState}:${livePersistence.status}`,
          retryable: false,
        },
      };
      this.publishProjectionFromSnapshot(initialSnap, {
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

    const frozenCommand = deepFreeze(deepCloneJson(command));
    const envelope: CommandEnvelope = deepFreeze({
      seq: liveMeta.nextSeq,
      expectedRevision: liveMeta.revision,
      command: frozenCommand,
    });

    // Phase 2: Acquire ownership & publish start notification.
    const opToken = this.acquireOperation('COMMAND');
    this.lastCommandOwnerToken = opToken;
    this.publishOperationStarted('COMMAND');

    // Phase 3 (R3-01 / Z02): Re-verify ownership, live RunState/Persistence, seq/revision & identity AFTER sync publish.
    if (this.destroyed || !this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }

    const postSnap = this.readLiveCoreSnapshot(undefined, 1);
    if (!postSnap.ok) {
      const blocked: Result<CommandReply> = {
        ok: false,
        error: {
          code: 'NOT_RUNNING',
          detail: `COMMAND_POST_PUBLISH_READ_FAILED:${postSnap.errorMessage}`,
          retryable: true,
        },
      };
      this.settleOperationAndPublish(opToken, () => ({ lastError: blocked.error }));
      return blocked;
    }

    const stateValid =
      postSnap.meta.runState === 'RUNNING' &&
      postSnap.persistence.status === 'READY' &&
      sameReadyIdentity(livePersistence, postSnap.persistence);
    const metaMatches =
      postSnap.meta.nextSeq === envelope.seq && postSnap.meta.revision === envelope.expectedRevision;
    if (!stateValid || !metaMatches || postSnap.persistence.status !== 'READY') {
      const code: ErrorCode = !stateValid ? 'NOT_RUNNING' : 'STALE_REVISION';
      const detail = !stateValid
        ? `COMMAND_GATE_CHANGED_DURING_PUBLISH:${postSnap.meta.runState}:${postSnap.persistence.status}`
        : `COMMAND_METADATA_CHANGED_DURING_PUBLISH:${envelope.seq}/${envelope.expectedRevision}->${postSnap.meta.nextSeq}/${postSnap.meta.revision}`;
      const cancelled: Result<CommandReply> = {
        ok: false,
        error: {
          code,
          detail,
          retryable: code === 'STALE_REVISION',
        },
      };
      this.settleOperationAndPublish(opToken, () => ({
        lastError: cancelled.error,
        lastCommand:
          opToken === this.lastCommandOwnerToken
            ? {
                seq: envelope.seq,
                expectedRevision: envelope.expectedRevision,
                commandType: frozenCommand.type,
                ok: false,
                errorCode: cancelled.error.code,
                errorDetail: cancelled.error.detail,
                retryable: cancelled.error.retryable,
              }
            : undefined,
      }));
      return cancelled;
    }

    const submittedIdentity = postSnap.persistence.identity;
    const retryHandle: CommandRetryHandle = deepFreeze({
      kind: 'COMMAND_RETRY_HANDLE',
      seq: envelope.seq,
      expectedRevision: envelope.expectedRevision,
      commandType: frozenCommand.type,
    });
    const retryRecord: InternalRetryRecord = {
      controller: this,
      app: this.app,
      session: this.currentRetrySession,
      generation: submittedIdentity.generation,
      epoch: submittedIdentity.epoch,
      storageDomain: this.boundStorageDomain,
      envelopeSnapshot: envelope,
      canonicalSnapshotJson: canonicalJson(envelope),
      handle: retryHandle,
      canonicalHandleJson: canonicalJson(retryHandle),
      pendingUncertain: false,
      revoked: false,
    };
    this.retryContexts.set(retryHandle, { record: retryRecord, kind: 'HANDLE' });
    this.retryContexts.set(envelope, { record: retryRecord, kind: 'ENVELOPE' });

    // Zero synchronous notifications between final live verification above and app.dispatch below.
    let res: Result<CommandReply>;
    try {
      res = await this.app.dispatch(deepCloneJson(envelope));
    } catch (err) {
      res = {
        ok: false,
        error: {
          code: 'BUSY',
          detail: `DISPATCH_EXCEPTION:${err instanceof Error ? err.message : String(err)}`,
          retryable: true,
        },
      };
    } finally {
      // Safety net only; normal settlement below releases opToken BEFORE notifying subscribers.
      if (this.destroyed) {
        this.releaseOperation(opToken);
      }
    }

    if (this.destroyed) {
      retryRecord.revoked = true;
      this.releaseOperation(opToken);
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }
    if (!this.isOperationOwner(opToken)) {
      retryRecord.revoked = true;
      this.releaseOperation(opToken);
      return res;
    }

    // Phase 4 (R3-02 / Z03): Preserve real receipt; separate ReadApi projection reads from API outcome.
    const isLatestOp = opToken === this.lastCommandOwnerToken;
    let commandNotices: ShellNoticeEntry[] = [];
    if (res.ok === true) {
      try {
        commandNotices = this.convertCommandReplyNotices(res.data);
      } catch {
        commandNotices = [];
      }
    }

    this.settleOperationAndPublish(opToken, (snap) => {
      const generationChangedDuringAwait =
        snap.ok &&
        (snap.persistence.status === 'DELETED' ||
          (snap.persistence.status === 'READY' &&
            (snap.persistence.identity.generation !== submittedIdentity.generation ||
              snap.persistence.identity.epoch !== submittedIdentity.epoch)));
      if (generationChangedDuringAwait) {
        this.revokeAllRetryContexts();
        return { lastCommand: null };
      }
      this.retainAndPruneRetryRecord(retryRecord, snap, res);
      if (res.ok === true) {
        return {
          lastError: null,
          appendedNotices: commandNotices,
          lastCommand: isLatestOp
            ? {
                seq: envelope.seq,
                expectedRevision: envelope.expectedRevision,
                commandType: frozenCommand.type,
                envelope,
                retryHandle,
                ok: true,
                reply: res.data,
              }
            : undefined,
        };
      }
      return {
        lastError: res.error,
        lastCommand: isLatestOp
          ? {
              seq: envelope.seq,
              expectedRevision: envelope.expectedRevision,
              commandType: frozenCommand.type,
              envelope,
              retryHandle,
              ok: false,
              errorCode: res.error.code,
              errorDetail: res.error.detail,
              retryable: res.error.retryable,
            }
          : undefined,
      };
    });
    return res;
  }

  /**
   * Legal idempotent retry via an opaque controller-bound CommandRetryHandle.
   */
  async retryCommand(handle: CommandRetryHandle): Promise<Result<CommandReply>> {
    return this.dispatchCommandWithEnvelope(handle);
  }

  /**
   * Retries the controller-retained pending SAVE_UNCERTAIN command context without requiring
   * callers to retain an external handle reference across intermediate historical operations.
   */
  async retryPendingCommand(): Promise<Result<CommandReply>> {
    const pending = this.getActivePendingRetryRecord();
    if (!pending) {
      return {
        ok: false,
        error: {
          code: 'INVALID_ARGUMENT',
          detail: 'NO_PENDING_RETRY_COMMAND',
          retryable: false,
        },
      };
    }
    return this.dispatchCommandWithEnvelope(pending.handle);
  }

  /**
   * Legal idempotent retry of a controller-originated CommandEnvelope or CommandRetryHandle (FE-002-R1-02).
   * Rejects naked/unknown-origin, tampered, cross-instance, cross-generation, and revoked contexts
   * WITHOUT forwarding to app.dispatch.
   */
  async dispatchCommandWithEnvelope(target: CommandEnvelope | CommandRetryHandle): Promise<Result<CommandReply>> {
    if (this.destroyed) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }
    if (!this.app) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'REAL_APPLICATION_API_NOT_YET_BOUND', retryable: false } };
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

    const binding =
      typeof target === 'object' && target !== null ? this.retryContexts.get(target as object) : undefined;
    const record = binding?.record;
    const isRevoked = Boolean(record && (record.revoked || record.session.revoked));
    if (!binding || !record || record.controller !== this || record.app !== this.app || isRevoked) {
      const code: ErrorCode = isRevoked ? 'STALE_COMMAND' : 'INVALID_ARGUMENT';
      const detail = isRevoked ? 'RETRY_CONTEXT_REVOKED' : 'UNTRUSTED_OR_UNKNOWN_RETRY_CONTEXT';
      return { ok: false, error: { code, detail, retryable: false } };
    }
    let targetCanonical = '';
    try {
      targetCanonical = canonicalJson(target);
    } catch {
      targetCanonical = '';
    }
    const expectedCanonical =
      binding.kind === 'HANDLE' ? record.canonicalHandleJson : record.canonicalSnapshotJson;
    if (targetCanonical !== expectedCanonical) {
      return {
        ok: false,
        error: { code: 'INVALID_ARGUMENT', detail: 'RETRY_ENVELOPE_MODIFIED', retryable: false },
      };
    }

    // Phase 1: Pre-publish live ReadApi + generation/epoch/domain verification.
    const initialSnap = this.readLiveCoreSnapshot();
    if (!initialSnap.ok) {
      const blocked: Result<CommandReply> = {
        ok: false,
        error: { code: 'NOT_RUNNING', detail: `COMMAND_READ_UNAVAILABLE:${initialSnap.errorMessage}`, retryable: true },
      };
      this.publishDegradedProjection({ lastError: blocked.error }, initialSnap.errorMessage);
      return blocked;
    }
    if (initialSnap.meta.runState !== 'RUNNING' || initialSnap.persistence.status !== 'READY') {
      const blocked: Result<CommandReply> = {
        ok: false,
        error: {
          code: 'NOT_RUNNING',
          detail: `COMMAND_GATE_BLOCKED:${initialSnap.meta.runState}:${initialSnap.persistence.status}`,
          retryable: false,
        },
      };
      this.publishProjectionFromSnapshot(initialSnap, { lastError: blocked.error });
      return blocked;
    }
    const initIdentity = initialSnap.persistence.identity;
    const domainMismatch =
      this.boundStorageDomain !== null &&
      record.storageDomain !== null &&
      this.boundStorageDomain !== record.storageDomain;
    if (initIdentity.generation !== record.generation || initIdentity.epoch !== record.epoch || domainMismatch) {
      record.revoked = true;
      this.activeRetryRecords.delete(record);
      const rejected: Result<CommandReply> = {
        ok: false,
        error: {
          code: 'STALE_COMMAND',
          detail: domainMismatch ? 'RETRY_STORAGE_DOMAIN_MISMATCH' : 'RETRY_CONTEXT_GENERATION_MISMATCH',
          retryable: false,
        },
      };
      this.publishProjectionFromSnapshot(initialSnap, { lastError: rejected.error });
      return rejected;
    }

    // Phase 2: Acquire ownership & publish start notification.
    const opToken = this.acquireOperation('COMMAND');
    this.lastCommandOwnerToken = opToken;
    this.publishOperationStarted('COMMAND');

    // Phase 3: Re-verify ownership, live RunState/Persistence, generation/epoch & record validity AFTER sync publish.
    if (this.destroyed || !this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }
    const postSnap = this.readLiveCoreSnapshot(undefined, 1);
    if (!postSnap.ok) {
      const blocked: Result<CommandReply> = {
        ok: false,
        error: {
          code: 'NOT_RUNNING',
          detail: `COMMAND_POST_PUBLISH_READ_FAILED:${postSnap.errorMessage}`,
          retryable: true,
        },
      };
      this.settleOperationAndPublish(opToken, () => ({ lastError: blocked.error }));
      return blocked;
    }
    const postIdentityOk =
      postSnap.persistence.status === 'READY' &&
      postSnap.persistence.identity.generation === record.generation &&
      postSnap.persistence.identity.epoch === record.epoch &&
      sameReadyIdentity(initialSnap.persistence, postSnap.persistence);
    const contextValid =
      !record.revoked &&
      !record.session.revoked &&
      record.controller === this &&
      record.app === this.app &&
      postSnap.meta.runState === 'RUNNING' &&
      postIdentityOk;
    if (!contextValid) {
      const isGenDrift =
        record.revoked || record.session.revoked || (postSnap.persistence.status === 'READY' && !postIdentityOk);
      if (isGenDrift) {
        record.revoked = true;
        this.activeRetryRecords.delete(record);
      }
      const cancelled: Result<CommandReply> = {
        ok: false,
        error: {
          code: isGenDrift ? 'STALE_COMMAND' : 'NOT_RUNNING',
          detail: isGenDrift
            ? 'RETRY_CONTEXT_GENERATION_CHANGED_DURING_PUBLISH'
            : `COMMAND_GATE_CHANGED_DURING_PUBLISH:${postSnap.meta.runState}:${postSnap.persistence.status}`,
          retryable: false,
        },
      };
      this.settleOperationAndPublish(opToken, () => ({ lastError: cancelled.error }));
      return cancelled;
    }

    // Zero synchronous notifications between final live verification above and app.dispatch below.
    let res: Result<CommandReply>;
    try {
      res = await this.app.dispatch(deepCloneJson(record.envelopeSnapshot));
    } catch (err) {
      res = {
        ok: false,
        error: {
          code: 'BUSY',
          detail: `DISPATCH_EXCEPTION:${err instanceof Error ? err.message : String(err)}`,
          retryable: true,
        },
      };
    } finally {
      if (this.destroyed) {
        this.releaseOperation(opToken);
      }
    }

    if (this.destroyed) {
      this.releaseOperation(opToken);
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }
    if (!this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      return res;
    }

    const isLatestOp = opToken === this.lastCommandOwnerToken;
    this.settleOperationAndPublish(opToken, (snap) => {
      const generationChangedDuringAwait =
        snap.ok &&
        (snap.persistence.status === 'DELETED' ||
          (snap.persistence.status === 'READY' &&
            (snap.persistence.identity.generation !== record.generation ||
              snap.persistence.identity.epoch !== record.epoch)));
      if (generationChangedDuringAwait) {
        this.revokeAllRetryContexts();
        return { lastCommand: null };
      }
      this.retainAndPruneRetryRecord(record, snap, res);
      if (res.ok === true) {
        return {
          lastError: null,
          lastCommand: isLatestOp
            ? {
                seq: record.envelopeSnapshot.seq,
                expectedRevision: record.envelopeSnapshot.expectedRevision,
                commandType: record.envelopeSnapshot.command.type,
                envelope: record.envelopeSnapshot,
                retryHandle: record.handle,
                ok: true,
                reply: res.data,
              }
            : undefined,
        };
      }
      return {
        lastError: res.error,
        lastCommand: isLatestOp
          ? {
              seq: record.envelopeSnapshot.seq,
              expectedRevision: record.envelopeSnapshot.expectedRevision,
              commandType: record.envelopeSnapshot.command.type,
              envelope: record.envelopeSnapshot,
              retryHandle: record.handle,
              ok: false,
              errorCode: res.error.code,
              errorDetail: res.error.detail,
              retryable: res.error.retryable,
            }
          : undefined,
      };
    });
    return res;
  }

  /**
   * Drives formal ApplicationApi.tick() while in RUNNING + READY without fabricating
   * business rewards or mutating state on the frontend.
   */
  async tick(): Promise<Result<void>> {
    if (this.destroyed) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }
    if (!this.app) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'REAL_APPLICATION_API_NOT_YET_BOUND', retryable: false } };
    }
    if (this.hasActiveOperation()) {
      return { ok: false, error: { code: 'BUSY', detail: this.getActiveOperationDetail(), retryable: true } };
    }
    const snap = this.readLiveCoreSnapshot(undefined, 1);
    if (!snap.ok) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: snap.errorMessage, retryable: true } };
    }
    if (snap.meta.runState !== 'RUNNING' || snap.persistence.status !== 'READY') {
      return {
        ok: false,
        error: { code: 'NOT_RUNNING', detail: `TICK_GATE_BLOCKED:${snap.meta.runState}:${snap.persistence.status}`, retryable: false },
      };
    }

    let res: Result<void>;
    try {
      res = await this.app.tick();
    } catch (err) {
      res = {
        ok: false,
        error: {
          code: 'BUSY',
          detail: `TICK_EXCEPTION:${err instanceof Error ? err.message : String(err)}`,
          retryable: true,
        },
      };
    }
    if (this.destroyed) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }
    this.syncFromReadApi(res.ok === true ? {} : { lastError: res.error });
    return res;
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

    // Phase 1: Pre-publish live ReadApi verification.
    const initialSnap = this.readLiveCoreSnapshot();
    if (!initialSnap.ok) {
      this.publishDegradedProjection({}, initialSnap.errorMessage);
      return { outcome: 'FAILED', reason: 'IO_UNAVAILABLE' };
    }
    const livePersistence = initialSnap.persistence;
    if (!isStandardRecoveryEligible(livePersistence)) {
      this.publishProjectionFromSnapshot(initialSnap, {});
      if (
        livePersistence.status === 'FROZEN' &&
        (livePersistence.reason === 'TX_STATE_CORRUPT' ||
          livePersistence.reason === 'CONCURRENT_RECOVERY_STATE_CHANGED' ||
          livePersistence.reason === 'CORRUPT_MARKER_NO_VALID_SAVE')
      ) {
        return {
          outcome: 'FAILED',
          reason: livePersistence.reason,
          ...(livePersistence.corruptMarkerPreview
            ? { corruptMarkerPreview: livePersistence.corruptMarkerPreview }
            : {}),
        };
      }
      return { outcome: 'FAILED', reason: 'PENDING_RECOVERY_REQUIRED' };
    }

    // Phase 2: Acquire ownership & publish start notification.
    const opToken = this.acquireOperation('RECOVERY');
    this.publishOperationStarted('RECOVERY');

    // Phase 3 (R3-01 / Z01): Re-verify live persistence eligibility AFTER sync publish before calling recoverSave.
    if (this.destroyed || !this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      return { outcome: 'CANCELLED_DESTROYED', mutationStarted: false };
    }

    const postSnap = this.readLiveCoreSnapshot(undefined, 1);
    if (!postSnap.ok) {
      this.settleOperationAndPublish(opToken, () => ({}));
      return { outcome: 'FAILED', reason: 'IO_UNAVAILABLE' };
    }
    if (!isStandardRecoveryEligible(postSnap.persistence)) {
      const postPersistence = postSnap.persistence;
      const cancelled: RecoveryResult =
        postPersistence.status === 'FROZEN' &&
        (postPersistence.reason === 'TX_STATE_CORRUPT' ||
          postPersistence.reason === 'CONCURRENT_RECOVERY_STATE_CHANGED' ||
          postPersistence.reason === 'CORRUPT_MARKER_NO_VALID_SAVE')
          ? {
              outcome: 'FAILED',
              reason: postPersistence.reason,
              ...(postPersistence.corruptMarkerPreview
                ? { corruptMarkerPreview: postPersistence.corruptMarkerPreview }
                : {}),
            }
          : { outcome: 'FAILED', reason: 'PENDING_RECOVERY_REQUIRED' };
      this.settleOperationAndPublish(opToken, () => ({}));
      return cancelled;
    }

    // Zero synchronous notifications between final live verification above and app.recoverSave below.
    let result: RecoveryResult;
    try {
      result = await this.app.recoverSave({ mode: 'STANDARD' });
    } catch {
      result = { outcome: 'FAILED', reason: 'IO_UNAVAILABLE' };
    } finally {
      if (this.destroyed) {
        this.releaseOperation(opToken);
      }
    }

    if (this.destroyed || !this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      return result;
    }

    // Phase 4 (R3-02 / Z09 & R2-04): Single bounded snapshot read for both reconfirm evaluation and UI projection.
    this.settleOperationAndPublish(opToken, (snap) => {
      const reconfirmKey = snap.ok ? resolveActiveReconfirmationKey(snap.persistence, result) : null;
      this.activeReconfirmationPreviewKey = reconfirmKey;
      return {
        lastError: null,
        lastRecovery: {
          mode: 'STANDARD',
          outcome: result.outcome,
          reason: result.outcome === 'FAILED' ? result.reason : undefined,
          requiresReconfirmation: reconfirmKey !== null,
        },
      };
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
    if (this.hasActiveOperation()) {
      return { outcome: 'FAILED', reason: 'PENDING_RECOVERY_REQUIRED' };
    }

    // Phase 1: Pre-publish live ReadApi verification & full 7-field confirmation binding check.
    const initialSnap = this.readLiveCoreSnapshot();
    if (!initialSnap.ok) {
      this.publishDegradedProjection({}, initialSnap.errorMessage);
      return { outcome: 'FAILED', reason: 'IO_UNAVAILABLE' };
    }

    const livePersistence = initialSnap.persistence;
    const livePreview = extractActiveCorruptPreview(livePersistence);
    if (!isValidConfirmableCorruptPreview(livePreview)) {
      this.activeReconfirmationPreviewKey = null;
      const failRes: RecoveryResult = {
        outcome: 'FAILED',
        reason: 'CORRUPT_MARKER_NO_VALID_SAVE',
        ...(livePreview ? { corruptMarkerPreview: livePreview } : {}),
      };
      this.publishProjectionFromSnapshot(initialSnap, {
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
    const rawCandidate =
      explicitConfirmation ?? (shownPreview && shownPreview.canConfirmRecovery ? shownPreview.confirmation : null);
    if (!rawCandidate) {
      this.activeReconfirmationPreviewKey = null;
      const failRes: RecoveryResult = {
        outcome: 'FAILED',
        reason: 'CORRUPT_MARKER_NO_VALID_SAVE',
        corruptMarkerPreview: livePreview,
      };
      this.publishProjectionFromSnapshot(initialSnap, {
        lastRecovery: {
          mode: 'CONFIRM_CORRUPT_MARKER',
          outcome: 'FAILED',
          reason: failRes.reason,
          requiresReconfirmation: false,
        },
      });
      return failRes;
    }
    const candidate = deepCloneJson(rawCandidate);

    // Refuse stale/unreviewed confirmation whenever live preview differs from what the user confirmed.
    if (!confirmationsMatch(candidate, livePreview.confirmation)) {
      this.activeReconfirmationPreviewKey = computeCorruptPreviewKey(livePreview);
      const driftRes: RecoveryResult = {
        outcome: 'FAILED',
        reason: 'CONCURRENT_RECOVERY_STATE_CHANGED',
        corruptMarkerPreview: livePreview,
      };
      this.publishProjectionFromSnapshot(initialSnap, {
        lastRecovery: {
          mode: 'CONFIRM_CORRUPT_MARKER',
          outcome: 'FAILED',
          reason: 'CONCURRENT_RECOVERY_STATE_CHANGED',
          requiresReconfirmation: true,
        },
      });
      return driftRes;
    }

    // Phase 2: Acquire ownership & publish start notification.
    const opToken = this.acquireOperation('RECOVERY');
    this.publishOperationStarted('RECOVERY');

    // Phase 3 (R3-01 / Z08): Re-verify live persistence, confirmability & exact full preview/confirmation identity AFTER sync publish.
    if (this.destroyed || !this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      return { outcome: 'CANCELLED_DESTROYED', mutationStarted: false };
    }

    const postSnap = this.readLiveCoreSnapshot(undefined, 1);
    if (!postSnap.ok) {
      this.settleOperationAndPublish(opToken, () => ({
        lastRecovery: {
          mode: 'CONFIRM_CORRUPT_MARKER',
          outcome: 'FAILED',
          reason: 'IO_UNAVAILABLE',
          requiresReconfirmation: false,
        },
      }));
      return { outcome: 'FAILED', reason: 'IO_UNAVAILABLE' };
    }

    const postPersistence = postSnap.persistence;
    const postPreview = extractActiveCorruptPreview(postPersistence);
    const stillConfirmable = isValidConfirmableCorruptPreview(postPreview);
    if (
      !stillConfirmable ||
      !postPreview ||
      !previewsExactlyMatch(livePreview, postPreview) ||
      !confirmationsMatch(candidate, postPreview.confirmation)
    ) {
      if (stillConfirmable && postPreview) {
        const driftRes: RecoveryResult = {
          outcome: 'FAILED',
          reason: 'CONCURRENT_RECOVERY_STATE_CHANGED',
          corruptMarkerPreview: postPreview,
        };
        this.settleOperationAndPublish(opToken, (snap) => {
          const latestPreview = snap.ok ? extractActiveCorruptPreview(snap.persistence) : null;
          const key = isValidConfirmableCorruptPreview(latestPreview)
            ? computeCorruptPreviewKey(latestPreview)
            : null;
          this.activeReconfirmationPreviewKey = key;
          return {
            lastRecovery: {
              mode: 'CONFIRM_CORRUPT_MARKER',
              outcome: 'FAILED',
              reason: 'CONCURRENT_RECOVERY_STATE_CHANGED',
              requiresReconfirmation: key !== null,
            },
          };
        });
        return driftRes;
      }
      const failRes: RecoveryResult = {
        outcome: 'FAILED',
        reason: 'CORRUPT_MARKER_NO_VALID_SAVE',
        corruptMarkerPreview: postPreview ?? undefined,
      };
      this.settleOperationAndPublish(opToken, () => {
        this.activeReconfirmationPreviewKey = null;
        return {
          lastRecovery: {
            mode: 'CONFIRM_CORRUPT_MARKER',
            outcome: 'FAILED',
            reason: 'CORRUPT_MARKER_NO_VALID_SAVE',
            requiresReconfirmation: false,
          },
        };
      });
      return failRes;
    }

    // Zero synchronous notifications between final live verification above and app.recoverSave below.
    let result: RecoveryResult;
    try {
      result = await this.app.recoverSave({
        mode: 'CONFIRM_CORRUPT_MARKER',
        confirmation: candidate,
      });
    } catch {
      result = { outcome: 'FAILED', reason: 'IO_UNAVAILABLE' };
    } finally {
      if (this.destroyed) {
        this.releaseOperation(opToken);
      }
    }

    if (this.destroyed || !this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      return result;
    }

    // Phase 4 (R3-02 & R2-04): Single bounded snapshot read for both reconfirm evaluation and UI projection.
    this.settleOperationAndPublish(opToken, (snap) => {
      const reconfirmKey = snap.ok ? resolveActiveReconfirmationKey(snap.persistence, result) : null;
      this.activeReconfirmationPreviewKey = reconfirmKey;
      return {
        lastError: null,
        lastRecovery: {
          mode: 'CONFIRM_CORRUPT_MARKER',
          outcome: result.outcome,
          reason: result.outcome === 'FAILED' ? result.reason : undefined,
          requiresReconfirmation: reconfirmKey !== null,
        },
      };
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
    if (this.isStartNewGameInFlight()) {
      return { ok: false, error: { code: 'BUSY', detail: 'NEW_GAME_IN_PROGRESS', retryable: true } };
    }
    if (this.hasActiveOperation()) {
      return { ok: false, error: { code: 'BUSY', detail: 'SHELL_OPERATION_IN_FLIGHT', retryable: true } };
    }

    // Phase 1: Pre-publish strict DELETED && DELETED verification.
    const initialSnap = this.readLiveCoreSnapshot();
    if (!initialSnap.ok) {
      const blocked: Result<StartNewGameReply> = {
        ok: false,
        error: {
          code: 'NOT_RUNNING',
          detail: `START_NEW_GAME_READ_UNAVAILABLE:${initialSnap.errorMessage}`,
          retryable: true,
        },
      };
      this.publishDegradedProjection({ lastError: blocked.error }, initialSnap.errorMessage);
      return blocked;
    }

    const liveMeta = initialSnap.meta;
    const livePersistence = initialSnap.persistence;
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
      this.publishProjectionFromSnapshot(initialSnap, {
        lastError: rejected.error,
        lastNewGame: {
          ok: false,
          errorCode: rejected.error.code,
          errorDetail: rejected.error.detail,
        },
      });
      return rejected;
    }

    // Phase 2: Acquire ownership & publish start notification.
    const opToken = this.acquireOperation('NEW_GAME');
    this.publishOperationStarted('NEW_GAME');

    // Phase 3 (R3-01 / Z07): Re-verify live DELETED && DELETED AFTER sync publish before calling startNewGame.
    if (this.destroyed || !this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }

    const postSnap = this.readLiveCoreSnapshot(undefined, 1);
    if (!postSnap.ok) {
      const blocked: Result<StartNewGameReply> = {
        ok: false,
        error: {
          code: 'NOT_RUNNING',
          detail: `START_NEW_GAME_POST_PUBLISH_READ_FAILED:${postSnap.errorMessage}`,
          retryable: true,
        },
      };
      this.settleOperationAndPublish(opToken, () => ({
        lastError: blocked.error,
        lastNewGame: {
          ok: false,
          errorCode: blocked.error.code,
          errorDetail: blocked.error.detail,
        },
      }));
      return blocked;
    }
    if (postSnap.meta.runState !== 'DELETED' || postSnap.persistence.status !== 'DELETED') {
      const code: ErrorCode =
        postSnap.persistence.status === 'FROZEN'
          ? 'SAVE_IO'
          : postSnap.meta.runState === 'RUNNING' && postSnap.persistence.status === 'READY'
            ? 'NO_CHANGE'
            : 'NOT_RUNNING';
      const rejected: Result<StartNewGameReply> = {
        ok: false,
        error: {
          code,
          detail: `START_NEW_GAME_FORBIDDEN_DURING_PUBLISH:${postSnap.meta.runState}:${postSnap.persistence.status}`,
          retryable: false,
        },
      };
      this.settleOperationAndPublish(opToken, () => ({
        lastError: rejected.error,
        lastNewGame: {
          ok: false,
          errorCode: rejected.error.code,
          errorDetail: rejected.error.detail,
        },
      }));
      return rejected;
    }

    // Zero synchronous notifications between final live verification above and app.startNewGame below.
    let res: Result<StartNewGameReply>;
    try {
      res = await this.app.startNewGame();
    } catch (err) {
      res = {
        ok: false,
        error: {
          code: 'BUSY',
          detail: `START_NEW_GAME_EXCEPTION:${err instanceof Error ? err.message : String(err)}`,
          retryable: true,
        },
      };
    } finally {
      if (this.destroyed) {
        this.releaseOperation(opToken);
      }
    }

    if (this.destroyed) {
      this.releaseOperation(opToken);
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }
    if (!this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      return res;
    }

    // Phase 4 (R1-08, R2-01, R3-02): Release owned token atomically before publishing settled projection.
    this.settleOperationAndPublish(opToken, () => {
      if (res.ok === true) {
        this.activeReconfirmationPreviewKey = null;
        this.revokeAllRetryContexts();
        return {
          overrideRunState: res.data.state,
          lastError: null,
          lastCommand: null,
          lastNewGame: { ok: true, reply: res.data },
        };
      }
      return {
        lastError: res.error,
        lastNewGame: {
          ok: false,
          errorCode: res.error.code,
          errorDetail: res.error.detail,
        },
      };
    });
    return res;
  }

  async requestDelete(): Promise<Result<DeleteChallenge>> {
    if (this.destroyed) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }
    if (!this.app) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'REAL_APPLICATION_API_NOT_YET_BOUND', retryable: false } };
    }
    if (this.hasActiveOperation()) {
      return { ok: false, error: { code: 'BUSY', detail: this.getActiveOperationDetail(), retryable: true } };
    }

    const opToken = this.acquireOperation('DELETE');
    this.publishOperationStarted('DELETE');
    if (this.destroyed || !this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }

    let res: Result<DeleteChallenge>;
    try {
      res = await this.app.requestDelete();
    } catch (err) {
      res = {
        ok: false,
        error: {
          code: 'SAVE_IO',
          detail: `REQUEST_DELETE_EXCEPTION:${err instanceof Error ? err.message : String(err)}`,
          retryable: true,
        },
      };
    } finally {
      if (this.destroyed) {
        this.releaseOperation(opToken);
      }
    }

    if (this.destroyed || !this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      return this.destroyed
        ? { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } }
        : res;
    }

    this.settleOperationAndPublish(opToken, () => {
      if (res.ok === true) {
        return { lastError: null, activeDeleteChallenge: res.data };
      }
      return { lastError: res.error, activeDeleteChallenge: null };
    });
    return res;
  }

  async confirmDelete(token: Id): Promise<Result<void>> {
    if (this.destroyed) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }
    if (!this.app) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'REAL_APPLICATION_API_NOT_YET_BOUND', retryable: false } };
    }
    if (this.hasActiveOperation()) {
      return { ok: false, error: { code: 'BUSY', detail: this.getActiveOperationDetail(), retryable: true } };
    }

    const activeChallenge = this.state.activeDeleteChallenge;
    if (!activeChallenge || typeof token !== 'string' || token.length === 0 || activeChallenge.token !== token) {
      const rejected: Result<void> = {
        ok: false,
        error: {
          code: 'CONFIRM_REQUIRED',
          detail: !activeChallenge
            ? 'DELETE_CHALLENGE_NOT_ACTIVE'
            : 'DELETE_CHALLENGE_TOKEN_MISMATCH',
          retryable: false,
        },
      };
      this.updateState({ lastError: rejected.error });
      return rejected;
    }

    const opToken = this.acquireOperation('DELETE');
    this.publishOperationStarted('DELETE');
    if (this.destroyed || !this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } };
    }

    const liveChallenge = this.state.activeDeleteChallenge;
    if (!liveChallenge || liveChallenge.token !== token) {
      const rejected: Result<void> = {
        ok: false,
        error: {
          code: 'CONFIRM_REQUIRED',
          detail: !liveChallenge
            ? 'DELETE_CHALLENGE_CANCELLED_DURING_PUBLISH'
            : 'DELETE_CHALLENGE_CHANGED_DURING_PUBLISH',
          retryable: false,
        },
      };
      this.settleOperationAndPublish(opToken, () => ({
        lastError: rejected.error,
      }));
      return rejected;
    }

    let res: Result<void>;
    try {
      res = await this.app.confirmDelete(token);
    } catch (err) {
      res = {
        ok: false,
        error: {
          code: 'SAVE_UNCERTAIN',
          detail: `CONFIRM_DELETE_EXCEPTION:${err instanceof Error ? err.message : String(err)}`,
          retryable: false,
        },
      };
    } finally {
      if (this.destroyed) {
        this.releaseOperation(opToken);
      }
    }

    if (this.destroyed || !this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      return this.destroyed
        ? { ok: false, error: { code: 'NOT_RUNNING', detail: 'SHELL_DESTROYED', retryable: false } }
        : res;
    }

    this.settleOperationAndPublish(opToken, () => {
      if (res.ok === true) {
        this.revokeAllRetryContexts();
        this.activeReconfirmationPreviewKey = null;
      }
      return {
        lastError: res.ok === true ? null : res.error,
        activeDeleteChallenge: null,
        ...(res.ok === true ? { lastCommand: null } : {}),
      };
    });
    return res;
  }

  clearDeleteChallenge(): void {
    if (this.destroyed) return;
    if (this.state.activeDeleteChallenge !== null) {
      this.updateState({ activeDeleteChallenge: null });
    }
  }

  // --- Synchronous pure ReadApi query pass-throughs (opaque cursor preserved verbatim) ---

  queryFish(
    req: Parameters<ReadApi['fish']>[0]
  ): Result<Page<PublicFish>> {
    if (this.destroyed || !this.app) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'APP_UNAVAILABLE', retryable: false } };
    }
    return this.app.read.fish(req);
  }

  queryFishArchive(id: Id): Result<PublicCatchArchive> {
    if (this.destroyed || !this.app) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'APP_UNAVAILABLE', retryable: false } };
    }
    return this.app.read.fishArchive(id);
  }

  queryEncyclopedia(
    req: Parameters<ReadApi['encyclopedia']>[0]
  ): Result<Page<SpeciesView>> {
    if (this.destroyed || !this.app) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'APP_UNAVAILABLE', retryable: false } };
    }
    return this.app.read.encyclopedia(req);
  }

  queryRecords(
    req: Parameters<ReadApi['records']>[0]
  ): Result<Page<PublicRecordEntry>> {
    if (this.destroyed || !this.app) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'APP_UNAVAILABLE', retryable: false } };
    }
    return this.app.read.records(req);
  }

  queryRecordHistory(
    req: Parameters<ReadApi['recordHistory']>[0]
  ): ReturnType<ReadApi['recordHistory']> {
    if (this.destroyed || !this.app) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'APP_UNAVAILABLE', retryable: false } };
    }
    return this.app.read.recordHistory(req);
  }

  queryReports(req: PageRequest): Result<Page<OfflineReport>> {
    if (this.destroyed || !this.app) {
      return { ok: false, error: { code: 'NOT_RUNNING', detail: 'APP_UNAVAILABLE', retryable: false } };
    }
    return this.app.read.reports(req);
  }

  queryAdmission(selection: Selection): AdmissionResult {
    if (this.destroyed || !this.app) {
      return { allowed: false, reasons: ['NOT_RUNNING'], requiredLineM: 0, effectiveLineM: 0 };
    }
    return this.app.read.admission(selection);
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
      const res = await this.app.onShow();
      if (!this.destroyed) {
        this.syncFromReadApi(res.ok === true ? { lastError: null } : { lastError: res.error });
      }
      return res;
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
    this.activeReadyIdentity = null;
    this.revokeAllRetryContexts();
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
      canRequestDelete: false,
      activeReconfirmationPrompt: null,
      activeDeleteChallenge: null,
      lastCommand: null,
      pendingRetryCommand: null,
      initInFlight: false,
      commandInFlight: false,
      startNewGameInFlight: false,
      recoveryInFlight: false,
      deleteInFlight: false,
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

  private readLiveCoreSnapshot(
    overridePersistence?: PersistenceView,
    maxAttempts: number = MAX_LIVE_READ_ATTEMPTS
  ): LiveCoreSnapshot {
    if (!this.app) {
      return { ok: false, errorMessage: 'REAL_APPLICATION_API_NOT_YET_BOUND' };
    }
    const attempts = Math.max(1, Math.min(maxAttempts, MAX_LIVE_READ_ATTEMPTS));
    let lastErr: unknown = null;
    for (let i = 0; i < attempts; i += 1) {
      try {
        const read = this.app.read;
        const meta = read.commandMetadata();
        const persistence = overridePersistence ?? read.persistence();
        return { ok: true, meta, persistence };
      } catch (err) {
        lastErr = err;
      }
    }
    return {
      ok: false,
      errorMessage: lastErr instanceof Error ? lastErr.message : String(lastErr),
    };
  }

  private settleOperationAndPublish(
    opToken: number,
    buildOverrides: (snap: LiveCoreSnapshot) => SyncOverrides
  ): void {
    if (this.destroyed || !this.app || !this.isOperationOwner(opToken)) {
      this.releaseOperation(opToken);
      return;
    }
    // 1. Perform bounded live ReadApi reads BEFORE releasing opToken so no concurrent op interleaves.
    const snap = this.readLiveCoreSnapshot(undefined, MAX_LIVE_READ_ATTEMPTS);
    let overrides: SyncOverrides;
    try {
      overrides = buildOverrides(snap);
    } catch {
      overrides = {};
    }
    // 2. Release ONLY this opToken BEFORE publishing so synchronous subscriber re-entry acquires a fresh token.
    this.releaseOperation(opToken);
    if (this.destroyed) return;
    // 3. Publish settled projection (full live projection on read success, fail-closed unlocked degraded projection on persistent read fault).
    if (snap.ok) {
      this.publishProjectionFromSnapshot(snap, overrides);
    } else {
      this.publishDegradedProjection(overrides, snap.errorMessage);
    }
  }

  private syncFromReadApi(overrides: SyncOverrides = {}): void {
    if (this.destroyed || !this.app) return;
    const snap = this.readLiveCoreSnapshot(overrides.overridePersistence, MAX_LIVE_READ_ATTEMPTS);
    if (snap.ok) {
      this.publishProjectionFromSnapshot(snap, overrides);
    } else {
      this.publishDegradedProjection(overrides, snap.errorMessage);
    }
  }

  private publishDegradedProjection(overrides: SyncOverrides, errorMessage: string): void {
    if (this.destroyed) return;
    const appended = overrides.appendedNotices ?? [];
    const mergedNotices =
      appended.length > 0 ? [...this.state.notices, ...appended].slice(-50) : this.state.notices;
    let nextLastRecovery =
      overrides.lastRecovery !== undefined ? overrides.lastRecovery : this.state.lastRecovery;
    if (nextLastRecovery && nextLastRecovery.requiresReconfirmation) {
      nextLastRecovery = {
        ...nextLastRecovery,
        requiresReconfirmation: false,
      };
    }
    this.activeReconfirmationPreviewKey = null;

    // R3-02: Persistent ReadApi failure NEVER retains finished operation locks, and NEVER enables writes from stale untrusted state.
    this.updateState({
      initialized: overrides.initialized ?? this.state.initialized,
      canDispatchBusinessCommands: false,
      canStartNewGame: false,
      canConfirmCorruptMarker: false,
      canRecoverStandard: false,
      canRequestDelete: false,
      activeReconfirmationPrompt: null,
      activeDeleteChallenge: overrides.activeDeleteChallenge === undefined ? null : overrides.activeDeleteChallenge,
      notices: mergedNotices,
      updateCount: overrides.updateReasons ? this.state.updateCount + 1 : this.state.updateCount,
      lastUpdateReasons: overrides.updateReasons ? [...overrides.updateReasons] : this.state.lastUpdateReasons,
      lastError: {
        code: 'NOT_RUNNING',
        detail: `READ_PROJECTION_UNAVAILABLE:${errorMessage}`,
        retryable: true,
      },
      lastCommand: overrides.lastCommand === undefined ? this.state.lastCommand : overrides.lastCommand,
      pendingRetryCommand: this.buildPendingRetryCommandView(),
      lastRecovery: nextLastRecovery,
      lastNewGame: overrides.lastNewGame === undefined ? this.state.lastNewGame : overrides.lastNewGame,
      initInFlight: this.isInitInFlight(),
      commandInFlight: this.isCommandInFlight(),
      startNewGameInFlight: this.isStartNewGameInFlight(),
      recoveryInFlight: this.isRecoveryInFlight(),
      deleteInFlight: this.isDeleteInFlight(),
    });
  }

  private publishProjectionFromSnapshot(
    snap: Extract<LiveCoreSnapshot, { ok: true }>,
    overrides: SyncOverrides = {}
  ): void {
    if (this.destroyed || !this.app) return;

    const read = this.app.read;
    const meta = snap.meta;
    const persistence = snap.persistence;
    const runState = overrides.overrideRunState ?? meta.runState;
    // R1-03: Always source revision from live ReadApi commandMetadata so projections stay atomic and support legal rev 0 new epochs.
    const revision = meta.revision;

    // FE-002-R1-02: Revoke retry contexts on DELETED or generation/epoch transition.
    let identityChanged = false;
    if (persistence.status === 'DELETED' || runState === 'DELETED') {
      if (this.activeReadyIdentity !== null || this.activeRetryRecords.size > 0) {
        identityChanged = true;
      }
      this.revokeAllRetryContexts();
      this.activeReadyIdentity = null;
    } else if (persistence.status === 'READY') {
      if (
        this.activeReadyIdentity !== null &&
        (this.activeReadyIdentity.generation !== persistence.identity.generation ||
          this.activeReadyIdentity.epoch !== persistence.identity.epoch)
      ) {
        identityChanged = true;
        this.revokeAllRetryContexts();
      }
      this.activeReadyIdentity = {
        generation: persistence.identity.generation,
        epoch: persistence.identity.epoch,
      };
    }

    // R2-04 / R1-13 / FE-002-R1-03: Active recovery target ALWAYS comes from the authoritative ReadApi persistence view.
    const corruptMarkerPreview = extractActiveCorruptPreview(persistence);

    // R1-13 / R2-04 / FE-002-R1-03: Clear stale reconfirmation instruction whenever leaving confirmable corrupt-marker freeze or changing preview target.
    const previewKey = computeCorruptPreviewKey(corruptMarkerPreview);
    if (
      persistence.status !== 'FROZEN' ||
      !isValidConfirmableCorruptPreview(corruptMarkerPreview) ||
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
    let regions: readonly RegionView[] = [];
    let offers: readonly OfferView[] = [];
    let equipmentCatalog: readonly EquipmentView[] = [];
    let tanks: readonly TankView[] = [];
    let tankCatalog: readonly ShellTankCatalogItem[] = [];
    let achievements: readonly AchievementView[] = [];
    let discoveries: readonly ShellDiscoveryItem[] = [];
    let statistics: Aggregate | null = null;
    let adOptions: readonly ShellAdOptionItem[] = [];
    let adStatus: ShellAdStatus = undefined;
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
          ...(inv.pending ? { pending: { ...inv.pending, owner: { ...inv.pending.owner } } } : {}),
        };
        regions = read.regions();
        offers = read.offers();
        equipmentCatalog = read.equipmentCatalog();
        tanks = read.tanks();
        tankCatalog = read.tankCatalog();
        achievements = read.achievements();
        discoveries = read.discoveries();
        statistics = read.statistics();
        adOptions = read.adOptions();
        adStatus = read.adStatus();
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
      isValidConfirmableCorruptPreview(corruptMarkerPreview);
    const canRecoverStandard =
      !this.destroyed && !anyInFlight && isStandardRecoveryEligible(persistence);
    const canRequestDelete =
      !this.destroyed &&
      !anyInFlight &&
      ((runState === 'RUNNING' && persistence.status === 'READY') || persistence.status === 'FROZEN');

    const nextDeleteChallenge =
      overrides.activeDeleteChallenge !== undefined
        ? overrides.activeDeleteChallenge
        : (runState === 'RUNNING' && persistence.status === 'READY') || persistence.status === 'FROZEN'
          ? this.state.activeDeleteChallenge
          : null;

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
      canRequestDelete,
      corruptMarkerPreview,
      activeReconfirmationPrompt,
      activeDeleteChallenge: nextDeleteChallenge,
      player,
      fishing,
      policies,
      inventory,
      regions,
      offers,
      equipmentCatalog,
      tanks,
      tankCatalog,
      achievements,
      discoveries,
      statistics,
      adOptions,
      adStatus,
      reports,
      offlineOverflowSummary: buildOfflineOverflowSummary(reports),
      notices: mergedNotices,
      updateCount: overrides.updateReasons ? this.state.updateCount + 1 : this.state.updateCount,
      lastUpdateReasons: overrides.updateReasons ? [...overrides.updateReasons] : this.state.lastUpdateReasons,
      lastError: overrides.lastError === undefined ? this.state.lastError : overrides.lastError,
      lastCommand:
        overrides.lastCommand !== undefined
          ? overrides.lastCommand
          : identityChanged
            ? null
            : this.state.lastCommand,
      pendingRetryCommand: this.buildPendingRetryCommandView(),
      lastRecovery: nextLastRecovery,
      lastNewGame: overrides.lastNewGame === undefined ? this.state.lastNewGame : overrides.lastNewGame,
      initInFlight: this.isInitInFlight(),
      commandInFlight: this.isCommandInFlight(),
      startNewGameInFlight: this.isStartNewGameInFlight(),
      recoveryInFlight: this.isRecoveryInFlight(),
      deleteInFlight: this.isDeleteInFlight(),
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
