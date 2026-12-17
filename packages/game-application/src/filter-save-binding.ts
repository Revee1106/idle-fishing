/**
 * IF-TRADE-FILTER CP1 · V2 storage-domain binding entry (doc 24 §6).
 *
 * Before any business file access the V2 assembly entry proves that the
 * adapter-served physical root, the controlled configuration's expected
 * location, the storage-domain identity and the domain lock form one
 * inseparable, non-overlapping binding. Legacy and new locations both come
 * from the controlled configuration; the adapter must present the same
 * canonical root it actually serves. Same-address aliases, parent/child
 * coverage, path escapes, unprovable non-overlap or an unavailable lock
 * reject the open before a single file is touched. The old domain is never
 * scanned to guess its location.
 */
import type {
  ConfigUsage, FilePort, Id, Result, Version,
} from '@idle-fishing/contracts';
import { fail, type CommandError, type GameApplicationOptions } from './ports.ts';
import type { PersistentGameApplicationOptions } from './application.ts';
import { createGameApplication, type GameApplication } from './application.ts';
import { ThreeSlotSaveRepository, type SaveDomainLock } from './save-repository.ts';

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

export type FilterSaveBindingResult =
  | { ok: true; data: FilterSaveBinding }
  | { ok: false; error: CommandError };

export interface FilterBoundApplicationOptions extends Omit<PersistentGameApplicationOptions, 'storage'> {
  readonly adapter: FilterStorageAdapter;
  readonly controlled: ControlledDomainLocations;
  readonly expectedVersion: Version;
}

const boundByRoot = new Map<string, Id>();
const rootByDomain = new Map<string, string>();

/** Clears the in-process one-to-one registry (scoped assemblies and tests). */
export function resetFilterSaveBindingRegistry(): void {
  boundByRoot.clear();
  rootByDomain.clear();
}

function segmentsOf(rest: string): string[] | null {
  const parts = rest.split(/[\\/]+/).filter(part => part !== '' && part !== '.');
  return parts.some(part => part === '..') ? null : parts;
}

/** Canonical identity of a declared location, or null when it cannot be proven absolute. */
export function canonicalDomainLocation(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length === 0) return null;
  if (raw.startsWith('\\\\') || raw.startsWith('//')) {
    const match = /^[\\/]{2}([^\\/]+)[\\/]+([^\\/]+)(.*)$/.exec(raw);
    if (!match) return null;
    const rest = segmentsOf(match[3]!);
    if (rest === null) return null;
    return `\\\\${match[1]!.toLowerCase()}\\${match[2]!.toLowerCase()}` +
      (rest.length === 0 ? '' : `\\${rest.map(segment => segment.toLowerCase()).join('\\')}`);
  }
  const drive = /^([A-Za-z]):(.*)$/.exec(raw);
  if (drive) {
    const restRaw = drive[2]!;
    if (restRaw !== '' && !restRaw.startsWith('\\') && !restRaw.startsWith('/')) return null;
    const rest = segmentsOf(restRaw);
    if (rest === null) return null;
    return `${drive[1]!.toLowerCase()}:\\${rest.map(segment => segment.toLowerCase()).join('\\')}`;
  }
  if (raw.startsWith('\\')) return null;
  if (raw.startsWith('/')) {
    const rest = segmentsOf(raw);
    if (rest === null || rest.length === 0) return null;
    return `/${rest.join('/')}`;
  }
  return null;
}

function overlapsOrAdjacent(a: string, b: string): boolean {
  if (a === b) return true;
  const sa = a.split(/[\\/]/).filter(segment => segment !== '');
  const sb = b.split(/[\\/]/).filter(segment => segment !== '');
  const short = sa.length <= sb.length ? sa : sb;
  const long = sa.length <= sb.length ? sb : sa;
  return short.length > 0 && short.every((segment, index) => segment === long[index]);
}

function bindingError(detail: string, code: CommandError['code'] = 'SAVE_IO'): FilterSaveBindingResult {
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
  if (adapter === null || typeof adapter !== 'object') return bindingError('DOMAIN_ADAPTER_REQUIRED');
  if (controlled === null || typeof controlled !== 'object') return bindingError('DOMAIN_LOCATIONS_REQUIRED');
  const { files, lock, domain } = adapter;
  if (files === null || typeof files !== 'object' ||
      typeof files.read !== 'function' || typeof files.write !== 'function' ||
      typeof files.remove !== 'function' || typeof files.list !== 'function') {
    return bindingError('DOMAIN_FILE_PORT_INVALID');
  }
  if (lock === null || typeof lock !== 'object' || typeof lock.run !== 'function') {
    return bindingError('LOCK_UNAVAILABLE');
  }
  if (typeof domain !== 'string' || domain.length === 0) return bindingError('DOMAIN_IDENTITY_REQUIRED');
  if (usage !== 'DEVELOPMENT' && usage !== 'AUTOMATED_TEST') {
    return bindingError(`V2 usage ${String(usage)} is not DEVELOPMENT or AUTOMATED_TEST`, 'CONFIG_INVALID');
  }
  if (expectedVersion === null || typeof expectedVersion !== 'object' || expectedVersion.schemaVersion !== 2) {
    return bindingError('V2 expectedVersion is required', 'VERSION_UNSUPPORTED');
  }
  const actualNew = canonicalDomainLocation(adapter.physicalRoot);
  const expectedNew = canonicalDomainLocation(controlled.newRoot);
  if (actualNew === null || expectedNew === null) return bindingError('DOMAIN_LOCATION_UNPROVABLE');
  if (actualNew !== expectedNew) {
    // Same name at another address, or the adapter serves a different root.
    return bindingError('DOMAIN_LOCATION_MISMATCH');
  }
  let legacyRoot: string | null = null;
  if (controlled.oldRoot !== undefined) {
    legacyRoot = canonicalDomainLocation(controlled.oldRoot);
    if (legacyRoot === null) return bindingError('DOMAIN_LEGACY_LOCATION_UNPROVABLE');
    if (overlapsOrAdjacent(actualNew, legacyRoot)) {
      // Same-address aliases and parent/child coverage can never prove isolation.
      return bindingError('DOMAIN_OVERLAP_WITH_LEGACY');
    }
  }
  const knownRoot = rootByDomain.get(domain);
  if (knownRoot !== undefined && knownRoot !== actualNew) return bindingError('DOMAIN_SAME_NAME_DIFFERENT_LOCATION');
  const knownDomain = boundByRoot.get(actualNew);
  if (knownDomain !== undefined && knownDomain !== domain) return bindingError('DOMAIN_SAME_LOCATION_DIFFERENT_NAME');
  boundByRoot.set(actualNew, domain);
  rootByDomain.set(domain, actualNew);
  return {
    ok: true,
    data: {
      physicalRoot: actualNew,
      legacyRoot,
      domain,
      lockKey: domain,
      expectedVersion: { ...expectedVersion },
    },
  };
}

/**
 * Stage 1 V2 assembly entry: proves the binding first, then builds the real
 * three-slot repository and application on the same domain, files and lock.
 */
export function createFilterBoundPersistentApplication(
  options: FilterBoundApplicationOptions,
): Result<{ app: GameApplication; binding: FilterSaveBinding }> {
  if (options === null || typeof options !== 'object') {
    return fail('INVALID_ARGUMENT', 'filter-bound application options are required');
  }
  const usage = options.usage as ConfigUsage | undefined;
  if (usage === undefined) {
    return fail('CONFIG_INVALID', 'V2 assembly requires an explicit DEVELOPMENT or AUTOMATED_TEST usage');
  }
  const registered = options.versions?.get?.(options.expectedVersion);
  if (!registered || registered.version.schemaVersion !== options.expectedVersion.schemaVersion ||
      registered.version.configVersion !== options.expectedVersion.configVersion ||
      registered.version.engineVersion !== options.expectedVersion.engineVersion) {
    return fail('VERSION_UNSUPPORTED', 'expectedVersion is not registered');
  }
  const bound = createFilterSaveBinding(options.adapter, options.controlled, options.expectedVersion, usage);
  if (!bound.ok) return { ok: false, error: bound.error };
  const save = new ThreeSlotSaveRepository({
    domain: options.adapter.domain,
    files: options.adapter.files,
    lock: options.adapter.lock,
    versions: options.versions,
    newId: () => options.identity.newId(),
    usage,
    ...(options.migration === undefined ? {} : { migration: options.migration }),
    recoveryWall: () => options.clock.wallNowMs(),
    expectedVersion: options.expectedVersion,
  });
  const appOptions: GameApplicationOptions = {
    versions: options.versions,
    engine: options.engine,
    save,
    clock: options.clock,
    identity: options.identity,
    storageDomain: options.storageDomain,
    deleteEvidence: save,
    usage,
    ...(options.lifecycle === undefined ? {} : { lifecycle: options.lifecycle }),
    ...(options.recoveryOwner === undefined ? {} : { recoveryOwner: options.recoveryOwner }),
    ...(options.migration === undefined ? {} : { migration: options.migration }),
    ...(options.telemetry === undefined ? {} : { telemetry: options.telemetry }),
  };
  return { ok: true, data: { app: createGameApplication(appOptions), binding: bound.data } };
}
