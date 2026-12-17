/**
 * IF-TRADE-FILTER CP1-R1 · V2 storage-domain binding entry (doc 24 §6).
 *
 * Before any business file access the V2 assembly entry proves that the
 * adapter-served physical root, the controlled configuration's expected
 * location, the storage-domain identity, the domain lock and the activated
 * version form one inseparable, non-overlapping binding. Legacy and new
 * locations both come from the controlled configuration; the adapter must
 * present the same canonical root it actually serves. Same-address aliases,
 * parent/child coverage, path escapes, unprovable non-overlap, a missing lock,
 * a foreign domain or a mismatched activated version reject the open before a
 * single file is touched. The old domain is never scanned to guess its
 * location, and the credential that unlocks a V2 repository is minted only by
 * this validated entry — a plain version parameter is not a credential.
 */
import type { ConfigUsage, FilePort, Id, Result, Version } from '@idle-fishing/contracts';
import { fail, type CommandError, type GameApplicationOptions } from './ports.ts';
import type { PersistentGameApplicationOptions } from './application.ts';
import { createGameApplication, type GameApplication } from './application.ts';
import {
  createDomainBinding, ThreeSlotSaveRepository, type DomainBinding, type SaveDomainLock,
} from './save-repository.ts';

export {
  canonicalDomainLocation,
  resetDomainBindingRegistry as resetFilterSaveBindingRegistry,
} from './save-repository.ts';

export interface FilterStorageAdapter {
  /** Adapter-proven canonical absolute root of the V2 save domain (real path). */
  physicalRoot: Id;
  /** File port that only serves keys below `physicalRoot`. */
  files: FilePort;
  /** Storage-domain identity bound one-to-one with the root and the lock. */
  domain: Id;
  /** Cross-context domain lock; its key is the same metadata domain. */
  lock: SaveDomainLock;
}

export interface ControlledDomainLocations {
  /** Controlled configuration: expected V2 physical location. */
  newRoot: Id;
  /** Controlled configuration: legacy (V1) location, when the platform has one. */
  oldRoot?: Id;
}

export interface FilterSaveBinding {
  physicalRoot: string;
  legacyRoot: string | null;
  domain: Id;
  lockKey: Id;
  expectedVersion: Version;
}

/** Public projection plus the opaque repository credential of one proven binding. */
export interface FilterBindingGrant {
  readonly binding: FilterSaveBinding;
  readonly credential: DomainBinding;
}

export type FilterSaveBindingResult =
  | { ok: true; data: FilterBindingGrant }
  | { ok: false; error: CommandError };

function deny(detail: string, code: CommandError['code'] = 'SAVE_IO'): FilterSaveBindingResult {
  return { ok: false, error: { code, detail, retryable: false } };
}

/**
 * Proves one inseparable location/domain/lock binding. No adapter file call
 * happens here: rejection is decided purely from declarations and the
 * in-process one-to-one registry.
 */
export function createFilterSaveBinding(
  adapter: FilterStorageAdapter,
  controlled: ControlledDomainLocations,
  expectedVersion: Version,
  usage: ConfigUsage,
): FilterSaveBindingResult {
  if (adapter === null || typeof adapter !== 'object') return deny('DOMAIN_ADAPTER_REQUIRED');
  if (controlled === null || typeof controlled !== 'object') return deny('DOMAIN_LOCATIONS_REQUIRED');
  const { files, lock, domain } = adapter;
  if (files === null || typeof files !== 'object' ||
      typeof files.read !== 'function' || typeof files.write !== 'function' ||
      typeof files.remove !== 'function' || typeof files.list !== 'function') {
    return deny('DOMAIN_FILE_PORT_INVALID');
  }
  if (lock === null || lock === undefined || typeof lock !== 'object' || typeof lock.run !== 'function') {
    return deny('LOCK_UNAVAILABLE');
  }
  if (typeof domain !== 'string' || domain.length === 0) return deny('DOMAIN_IDENTITY_REQUIRED');
  const minted = createDomainBinding({
    physicalRoot: adapter.physicalRoot,
    controlledNewRoot: controlled.newRoot,
    ...(controlled.oldRoot === undefined ? {} : { controlledOldRoot: controlled.oldRoot }),
    domain,
    files,
    lock,
    expectedVersion,
    usage,
  });
  if (!minted.ok) return { ok: false, error: minted.error };
  const credential = minted.data;
  return {
    ok: true,
    data: {
      binding: {
        physicalRoot: credential.physicalRoot,
        legacyRoot: credential.legacyRoot,
        domain: credential.domain,
        lockKey: credential.lockKey,
        expectedVersion: { ...credential.expectedVersion },
      },
      credential,
    },
  };
}

export interface FilterBoundApplicationOptions extends Omit<PersistentGameApplicationOptions, 'storage'> {
  readonly adapter: FilterStorageAdapter;
  readonly controlled: ControlledDomainLocations;
  readonly expectedVersion: Version;
}

function sameTriple(left: Version, right: Version): boolean {
  return left.schemaVersion === right.schemaVersion &&
    left.configVersion === right.configVersion && left.engineVersion === right.engineVersion;
}

/**
 * Stage 1 V2 assembly entry: proves usage, activated version, registration,
 * application/repository domain identity and the location/lock binding first,
 * then builds the real three-slot repository and application on the same
 * domain, files and lock. Every rejection happens before any file access.
 */
export function createFilterBoundPersistentApplication(
  options: FilterBoundApplicationOptions,
): Result<{ app: GameApplication; binding: FilterSaveBinding }> {
  if (options === null || typeof options !== 'object') {
    return fail('INVALID_ARGUMENT', 'filter-bound application options are required');
  }
  const usage = options.usage;
  if (usage !== 'DEVELOPMENT' && usage !== 'AUTOMATED_TEST') {
    return fail('CONFIG_INVALID', 'V2 assembly requires an explicit DEVELOPMENT or AUTOMATED_TEST usage');
  }
  const expectedVersion = options.expectedVersion;
  if (expectedVersion === null || typeof expectedVersion !== 'object' || expectedVersion.schemaVersion !== 2) {
    return fail('VERSION_UNSUPPORTED', 'V2 expectedVersion is required');
  }
  let active: Version | null = null;
  try {
    active = options.versions.current().version;
  } catch {
    active = null;
  }
  if (active === null || !sameTriple(active, expectedVersion)) {
    return fail('VERSION_UNSUPPORTED', 'the activated version does not match the bound version');
  }
  const registered = options.versions.get(expectedVersion);
  if (!registered || !sameTriple(registered.version, expectedVersion)) {
    return fail('VERSION_UNSUPPORTED', 'expectedVersion is not registered');
  }
  const adapter = options.adapter;
  if (adapter === null || typeof adapter !== 'object') return fail('SAVE_IO', 'DOMAIN_ADAPTER_REQUIRED');
  if (typeof options.storageDomain !== 'string' || options.storageDomain.length === 0 ||
      options.storageDomain !== adapter.domain) {
    return fail('SAVE_IO', 'DOMAIN_APP_REPOSITORY_MISMATCH');
  }
  const bound = createFilterSaveBinding(adapter, options.controlled, expectedVersion, usage);
  if (!bound.ok) return { ok: false, error: bound.error };
  const save = new ThreeSlotSaveRepository({
    domain: adapter.domain,
    files: adapter.files,
    lock: adapter.lock,
    versions: options.versions,
    newId: () => options.identity.newId(),
    usage,
    ...(options.migration === undefined ? {} : { migration: options.migration }),
    recoveryWall: () => options.clock.wallNowMs(),
    binding: bound.data.credential,
  });
  const appOptions: GameApplicationOptions = {
    versions: options.versions,
    engine: options.engine,
    save,
    clock: options.clock,
    identity: options.identity,
    storageDomain: adapter.domain,
    deleteEvidence: save,
    usage,
    ...(options.lifecycle === undefined ? {} : { lifecycle: options.lifecycle }),
    ...(options.recoveryOwner === undefined ? {} : { recoveryOwner: options.recoveryOwner }),
    ...(options.migration === undefined ? {} : { migration: options.migration }),
    ...(options.telemetry === undefined ? {} : { telemetry: options.telemetry }),
  };
  return { ok: true, data: { app: createGameApplication(appOptions), binding: bound.data.binding } };
}
