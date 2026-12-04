/**
 * BE-008 application ports and dependency boundary (docs 17 §6, 19 §6).
 *
 * The application never fabricates persistence, advertising or deletion
 * evidence. Advertising request creation/locking and the physical three-slot
 * protocol belong to IF-010 / IF-009; IF-008 only owns the coordination
 * entries, the serial queue and the honest failure surfaces.
 */
import type {
  AdTarget, ClockProvider, ConfigUsage, EngineApi, ErrorCode, Id, IdentityProvider, LifecycleProvider,
  MigrationApi, RecoveryOwner, Result, SaveIdentity, SaveRepository, TelemetryProvider, VersionResolver, Nat,
} from '@idle-fishing/contracts';

/**
 * Advertising coordinator boundary (IF-010 fills the real implementation).
 * `isAvailable` is a synchronous, side-effect-free capability projection: it
 * must not touch the SDK, clock, network, RNG, save or quota. When absent or
 * false, the application reports `AD_UNAVAILABLE` instead of pretending the
 * target is executable. `beginAd` validates availability and hands the request
 * to the platform; it must never report success without a real request id.
 */
export interface AdCoordinator {
  isAvailable?(target: AdTarget): boolean;
  beginAd(target: AdTarget): Promise<Result<{ adRequestId: Id }>>;
}

/**
 * Delete-evidence boundary (IF-009 fills the real lock-scoped scan). The
 * application cannot observe the three slots itself; without this port
 * `requestDelete()` is rejected rather than inventing an evidence hash.
 */
export interface DeleteEvidencePort {
  observe(): Promise<Result<{ identity: SaveIdentity | null; revision: Nat | null; evidenceHash: Id }>>;
}

export interface GameApplicationOptions {
  /** Must contain the active configuration and every version a save can reference. */
  readonly versions: VersionResolver;
  /** Full formal engine (IF-006/IF-007/IF-008). */
  readonly engine: EngineApi;
  /** Physical save protocol; IF-009 provides the real three-slot implementation. */
  readonly save: SaveRepository;
  readonly clock: ClockProvider;
  readonly identity: IdentityProvider;
  /** Storage-domain identity for delete challenge bindings. */
  readonly storageDomain: Id;
  readonly ad?: AdCoordinator;
  readonly deleteEvidence?: DeleteEvidencePort;
  readonly lifecycle?: LifecycleProvider;
  readonly recoveryOwner?: RecoveryOwner;
  readonly migration?: MigrationApi;
  readonly telemetry?: TelemetryProvider;
  readonly usage?: ConfigUsage;
}

export type CommandError = { code: ErrorCode; field?: string; detail?: string; retryable: boolean };
export type Failure<T = never> = { ok: false; error: CommandError };

export function fail(code: ErrorCode, detail?: string, retryable = false): Failure {
  return { ok: false, error: { code, retryable, ...(detail === undefined ? {} : { detail }) } };
}

export function storageErrorFor(reason: string): ErrorCode {
  switch (reason) {
    case 'SAVE_CORRUPT':
    case 'TX_STATE_CORRUPT':
    case 'HISTORY_STATE_CORRUPT':
      return 'SAVE_CORRUPT';
    case 'VERSION_UNSUPPORTED':
      return 'VERSION_UNSUPPORTED';
    case 'MIGRATION_FAILED':
      return 'MIGRATION_FAILED';
    case 'SAVE_UNCERTAIN':
    case 'PENDING_RECOVERY_REQUIRED':
    case 'CONCURRENT_RECOVERY_STATE_CHANGED':
      return 'SAVE_UNCERTAIN';
    default:
      return 'SAVE_IO';
  }
}

export function deepCopy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
