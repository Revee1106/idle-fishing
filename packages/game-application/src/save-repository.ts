import type {
  CommitResult, ConfigUsage, ControlledCorruptMarkerRecoveryConfirmation, CorruptMarkerRecoveryPreview,
  DeleteBinding, FilePort, GameState, Id, LoadResult, MigrationApi, Ms, Nat, RecoveryFailureReason,
  RepositoryRecoverOptions, RecoveryResult, Result, SaveFailure, SaveIdentity, SaveRepository, Version, VersionResolver,
} from '@idle-fishing/contracts';
import { canonicalStringify, sha256HexCanonical, sha256HexUtf8 } from '@idle-fishing/game-config';
import { fail } from './ports.ts';
import {
  compareRevision, decodeSlot, generationPath, historyPath, isId, isRevision, makeEnvelope, nextRevision,
  parseGeneration, parseHistory, parseTransaction, removeReadBack, slots, transactionPath, writeMetadata, writeReadBack,
  type CompleteSlot, type Generation, type History, type Slot, type Transaction,
} from './save-format.ts';
import { validateSaveStateCompat, validateSaveStateWithIdentity, validateSaveTransition } from './save-validation.ts';

/** Must cover every cooperating execution context that can access the same files. */
export interface SaveDomainLock {
  run<T>(domain: Id, task: () => Promise<T>): Promise<T>;
}

const BINDING_BRAND: unique symbol = Symbol('if-trade-filter-binding');

/**
 * CP1-R1/R2: the inseparable V2 domain binding. Only `createDomainBinding`,
 * which proves the controlled locations, the one-to-one registry, the lock and
 * the usage label, can mint it; a bare `expectedVersion` parameter is NOT a
 * credential. The credential carries the exact file port, lock and usage it was
 * proven against, so a swapped port, a swapped lock or a switched usage label
 * is refused at construction.
 */
export interface DomainBinding {
  readonly [BINDING_BRAND]: true;
  readonly physicalRoot: string;
  readonly legacyRoot: string | null;
  readonly domain: Id;
  readonly lockKey: Id;
  readonly expectedVersion: Version;
  readonly files: FilePort;
  readonly lock: SaveDomainLock;
  readonly usage: ConfigUsage;
}

export interface DomainBindingInput {
  readonly physicalRoot: Id;
  readonly controlledNewRoot: Id;
  readonly controlledOldRoot?: Id;
  readonly domain: Id;
  readonly files: FilePort;
  readonly lock?: SaveDomainLock;
  readonly expectedVersion: Version;
  readonly usage?: ConfigUsage;
}

const boundByRoot = new Map<string, Id>();
const rootByDomain = new Map<string, string>();

/** Clears the in-process one-to-one registry (scoped assemblies and tests). */
export function resetDomainBindingRegistry(): void {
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

/**
 * Proves one inseparable location/domain/lock binding. No file call happens
 * here: rejection is decided purely from declarations and the in-process
 * one-to-one registry, before any business file access.
 */
export function createDomainBinding(input: DomainBindingInput): Result<DomainBinding> {
  if (input === null || typeof input !== 'object') return fail('SAVE_IO', 'DOMAIN_BINDING_REQUIRED');
  const { physicalRoot, controlledNewRoot, controlledOldRoot, domain, files, lock, expectedVersion, usage } = input;
  if (files === null || files === undefined || typeof files !== 'object' ||
      typeof files.read !== 'function' || typeof files.write !== 'function' ||
      typeof files.remove !== 'function' || typeof files.list !== 'function') {
    return fail('SAVE_IO', 'DOMAIN_FILE_PORT_INVALID');
  }
  if (lock === null || lock === undefined || typeof lock !== 'object' || typeof lock.run !== 'function') {
    return fail('SAVE_IO', 'LOCK_UNAVAILABLE');
  }
  if (typeof domain !== 'string' || domain.length === 0) return fail('SAVE_IO', 'DOMAIN_IDENTITY_REQUIRED');
  if (usage !== 'DEVELOPMENT' && usage !== 'AUTOMATED_TEST') {
    return fail('CONFIG_INVALID', `V2 usage ${String(usage)} is not DEVELOPMENT or AUTOMATED_TEST`);
  }
  if (expectedVersion === null || typeof expectedVersion !== 'object' || expectedVersion.schemaVersion !== 2) {
    return fail('VERSION_UNSUPPORTED', 'V2 expectedVersion is required');
  }
  const actualNew = canonicalDomainLocation(physicalRoot);
  const expectedNew = canonicalDomainLocation(controlledNewRoot);
  if (actualNew === null || expectedNew === null) return fail('SAVE_IO', 'DOMAIN_LOCATION_UNPROVABLE');
  if (actualNew !== expectedNew) return fail('SAVE_IO', 'DOMAIN_LOCATION_MISMATCH');
  let legacyRoot: string | null = null;
  if (controlledOldRoot !== undefined) {
    legacyRoot = canonicalDomainLocation(controlledOldRoot);
    if (legacyRoot === null) return fail('SAVE_IO', 'DOMAIN_LEGACY_LOCATION_UNPROVABLE');
    if (overlapsOrAdjacent(actualNew, legacyRoot)) return fail('SAVE_IO', 'DOMAIN_OVERLAP_WITH_LEGACY');
  }
  const knownRoot = rootByDomain.get(domain);
  if (knownRoot !== undefined && knownRoot !== actualNew) return fail('SAVE_IO', 'DOMAIN_SAME_NAME_DIFFERENT_LOCATION');
  const knownDomain = boundByRoot.get(actualNew);
  if (knownDomain !== undefined && knownDomain !== domain) return fail('SAVE_IO', 'DOMAIN_SAME_LOCATION_DIFFERENT_NAME');
  boundByRoot.set(actualNew, domain);
  rootByDomain.set(domain, actualNew);
  return {
    ok: true,
    data: {
      [BINDING_BRAND]: true,
      physicalRoot: actualNew,
      legacyRoot,
      domain,
      lockKey: domain,
      expectedVersion: { ...expectedVersion },
      files,
      lock,
      usage,
    },
  };
}

export interface ThreeSlotSaveOptions {
  domain: Id;
  files: FilePort;
  lock?: SaveDomainLock;
  versions: VersionResolver;
  newId(): Id;
  usage?: ConfigUsage;
  migration?: MigrationApi;
  recoveryWall?(): number;
  /**
   * CP1-R1: the minted V2 domain binding. A bound repository serves exactly the
   * bound triple: any unretired unsupported slot, any slot of another triple and
   * any foreign candidate reject the WHOLE domain; a bare expectedVersion
   * parameter is never accepted as a credential.
   */
  binding?: DomainBinding;
}

/**
 * Application-owned delete authorization. The repository re-samples the
 * trusted wall clock inside the storage-domain lock immediately before the
 * first tombstone write, so a token that expired while waiting for the lock or
 * while evidence was being read cannot retire the generation (FR-001).
 * The caller also passes the confirmation-stage sample / trusted high-water and
 * optional monotonic samples so an observable rollback inside the same
 * operation cannot pass a stale window (BE009-R2-F03).
 */
export interface DeleteAuthorization {
  token: Id;
  issuedAt: Ms;
  expiresAt: Ms;
  /** max(application confirmation sample, trusted high-water) at challenge confirmation. */
  trustedFloorMs?: Ms;
  /** Monotonic clock value sampled with the confirmation-stage wall sample, when reliable. */
  monotonicAtConfirm?: number;
  now(): Ms;
  /** Optional monotonic sample taken inside the lock, when the platform provides one. */
  monotonicNow?(): number | undefined;
}

/** Lock-scoped diagnostic from the same authoritative scan that produced a failed recovery. */
export interface RecoveryFailureDiagnostic {
  confirmedFloor: Nat | null;
  backupRevision?: Nat;
}

type ValidSlot = Extract<Slot, { kind: 'VALID' }>;
type Valid = Extract<LoadResult, { kind: 'VALID' }>;
type Read = { raw: string | null } | { raw?: never; io: true };
type Mutation = () => void;
interface Scan {
  generation: Generation | null;
  history: History | null;
  transaction: Transaction | null;
  txCorrupt: boolean;
  complete: CompleteSlot[];
  all: Slot[];
  records: Read[];
  floor: Nat | null;
  issue?: SaveFailure | 'CORRUPT';
  conflict: boolean;
  versionConflict: boolean;
}

const ok = <T>(data: T): Result<T> => ({ ok: true, data });
const same = (a: unknown, b: unknown): boolean => canonicalStringify(a) === canonicalStringify(b);
const isComplete = (slot: Slot): slot is CompleteSlot => slot.kind === 'VALID' || slot.kind === 'UNSUPPORTED';
const isIO = (read: Read): read is Extract<Read, { io: true }> => 'io' in read;
const identityOf = (value: Generation | null): SaveIdentity | null =>
  value?.epoch == null ? null : { generation: value.generation, epoch: value.epoch };
const sameEpoch = (left: SaveIdentity, right: SaveIdentity | null): boolean =>
  left.epoch === right?.epoch && left.generation === right.generation;
const noMutation = () => {};
class OwnerDestroyed extends Error {}

export class ThreeSlotSaveRepository implements SaveRepository {
  private readonly identities = new WeakMap<object, SaveIdentity>();
  private readonly usage: ConfigUsage;
  private readonly options: ThreeSlotSaveOptions;
  private readonly domainBinding: DomainBinding | null;
  private initial: { epoch: string; hash?: string } | null = null;
  private preview: { confirmation: ControlledCorruptMarkerRecoveryConfirmation; evidence: string } | null = null;
  private verification = false;
  private readonly recoveryDiagnostics = new WeakMap<object, RecoveryFailureDiagnostic>();

  constructor(options: ThreeSlotSaveOptions) {
    if (!isId(options.domain)) throw new Error('A storage domain is required');
    this.options = options;
    this.usage = options.usage ?? 'RELEASE';
    const binding = options.binding;
    if (binding !== undefined) {
      if (binding[BINDING_BRAND] !== true || binding.domain !== options.domain || binding.lockKey !== binding.domain ||
          typeof binding.physicalRoot !== 'string' || binding.physicalRoot.length === 0 ||
          binding.expectedVersion === null || typeof binding.expectedVersion !== 'object' ||
          binding.expectedVersion.schemaVersion !== 2) {
        throw new Error('invalid domain binding credential');
      }
      // R2: the credential binds the real objects. A swapped file port, a
      // swapped lock or a switched usage label is not the proven domain.
      if (options.lock === undefined || options.lock !== binding.lock) {
        throw new Error('a bound domain requires its proven domain lock');
      }
      if (options.files !== binding.files) throw new Error('a bound domain requires its proven file port');
      if (this.usage !== binding.usage) throw new Error('a bound domain requires its proven usage');
    }
    this.domainBinding = binding ?? null;
  }

  /** The bound target triple when this repository serves a V2 domain; null for legacy domains. */
  boundVersion(): Version | null {
    return this.domainBinding === null ? null : { ...this.domainBinding.expectedVersion };
  }

  /** Identity observed in the same locked operation as the formal result. */
  identityFor(result: object): SaveIdentity | null {
    const identity = this.identities.get(result);
    return identity ? { ...identity } : null;
  }

  /** Same-scan diagnostic for a failed recovery result, when the scan could verify it. */
  recoveryDiagnostic(result: object): RecoveryFailureDiagnostic | null {
    const diagnostic = this.recoveryDiagnostics.get(result);
    return diagnostic ? { ...diagnostic } : null;
  }

  private attach<T extends object>(result: T, identity: SaveIdentity | null): T {
    if (identity) this.identities.set(result, identity);
    return result;
  }

  private async withLock<T>(task: () => Promise<T>, onFailure: (reason: SaveFailure) => T): Promise<T> {
    const lock = this.options.lock;
    if (!lock) return onFailure('LOCK_UNAVAILABLE');
    let entered = false;
    try {
      return await lock.run(this.options.domain, () => {
        entered = true;
        return task();
      });
    } catch {
      return onFailure(entered ? 'IO_UNAVAILABLE' : 'LOCK_UNAVAILABLE');
    }
  }

  private async scan(): Promise<Scan> {
    const { domain, files, versions } = this.options;
    const records = await Promise.all([generationPath, historyPath, transactionPath, ...slots].map(async (path): Promise<Read> => {
      try { return { raw: await files.read(path) }; } catch { return { io: true }; }
    }));
    const [generationRaw, historyRaw, txRaw] = records;
    const all: Slot[] = records.slice(3).map((read, i) => isIO(read) ? { kind: 'IO', slot: i }
      : decodeSlot(i, read.raw, versions, this.usage, this.options.migration));
    let generation: Generation | null = null;
    let history: History | null = null;
    let transaction: Transaction | null = null;
    let issue: Scan['issue'];
    let txCorrupt = false;
    try { generation = parseGeneration(generationRaw.raw ?? null, domain); } catch { issue = 'CORRUPT'; }
    try { history = parseHistory(historyRaw.raw ?? null, domain); } catch { issue ??= 'HISTORY_STATE_CORRUPT'; }
    try { transaction = parseTransaction(txRaw.raw ?? null, domain); } catch { txCorrupt = true; }
    if (isIO(generationRaw)) issue = 'IO_UNAVAILABLE';
    else if (isIO(historyRaw)) issue ??= 'HISTORY_STATE_UNREADABLE';
    else if (isIO(txRaw)) issue ??= 'TX_STATE_UNREADABLE';
    else if (all.some(slot => slot.kind === 'IO')) issue ??= 'PARTIAL_IO_UNAVAILABLE';

    const identity = identityOf(generation);
    const complete = all.filter(isComplete)
      .filter(slot => !generation?.retired.includes(slot.envelope.epoch))
      .sort((a, b) => compareRevision(b.envelope.revision, a.envelope.revision) || a.slot - b.slot);
    const binding = this.domainBinding;
    // CP1-R1/R2: every unretired trusted unsupported slot blocks the whole domain
    // — unsupported decodes always, V2-bearing slots in a legacy domain, and
    // triple mismatches in a bound domain. Physical revision ordering can
    // never bypass this.
    const versionConflict = complete.some(slot =>
      slot.kind === 'UNSUPPORTED' ||
      (binding === null
        ? slot.state.version.schemaVersion >= 2
        : slot.state.version.schemaVersion !== binding.expectedVersion.schemaVersion ||
          slot.state.version.configVersion !== binding.expectedVersion.configVersion ||
          slot.state.version.engineVersion !== binding.expectedVersion.engineVersion));
    let conflict = complete.some(slot => slot.envelope.epoch !== identity?.epoch) ||
      complete.some((slot, i) => i > 0 && complete[i - 1].envelope.revision === slot.envelope.revision &&
        complete[i - 1].envelope.sha256 !== slot.envelope.sha256);

    if (history && !sameEpoch(history, identity)) {
      if (!generation?.retired.includes(history.epoch)) conflict = true;
      history = null;
    }
    if (transaction && !sameEpoch(transaction, identity)) {
      if (!generation?.retired.includes(transaction.epoch)) conflict = true;
      transaction = null;
    }
    if (history && transaction) {
      if (history.revision !== transaction.expectedRevision && history.revision !== transaction.targetRevision) conflict = true;
      if (history.revision === transaction.targetRevision && history.candidate !== transaction.candidate) conflict = true;
    }
    const floor = history?.revision ?? transaction?.expectedRevision ?? null;
    if (history && complete.some(slot => slot.envelope.revision === history?.revision && slot.envelope.sha256 !== history.candidate)) {
      conflict = true;
    }
    return { generation, history, transaction, txCorrupt, complete, all, records, floor, issue, conflict, versionConflict };
  }

  private frozen(scan: Scan, reason: SaveFailure, corruptMarkerPreview?: CorruptMarkerRecoveryPreview): LoadResult {
    const backup = scan.complete.find(slot => slot.kind === 'VALID');
    return {
      kind: 'FROZEN', reason, confirmedFloor: scan.floor,
      ...(backup ? { backup: { epoch: backup.envelope.epoch, revision: backup.envelope.revision } } : {}),
      ...(corruptMarkerPreview ? { corruptMarkerPreview } : {}),
    };
  }

  private valid(scan: Scan, slot: ValidSlot, recovered: boolean): Valid {
    return this.attach({
      kind: 'VALID', state: slot.source ?? slot.state, schemaVersion: slot.schemaVersion, epoch: slot.envelope.epoch,
      revision: slot.envelope.revision, recovered,
    }, identityOf(scan.generation));
  }

  private evidence(scan: Scan): string {
    return sha256HexCanonical(scan.records.map(read => isIO(read) ? 'IO' : read.raw === null ? null : sha256HexUtf8(read.raw)));
  }

  private corruptPreview(scan: Scan): CorruptMarkerRecoveryPreview | undefined {
    const raw = scan.records[2].raw;
    if (!scan.txCorrupt || raw == null) return undefined;
    const { domain } = this.options;
    const identity = identityOf(scan.generation);
    const highest = scan.complete[0];
    const corruptMarkerSha256 = sha256HexUtf8(raw);
    const slotsSnapshotSha256 = scan.all.some(slot => slot.kind === 'IO') ? null :
      sha256HexCanonical(scan.records.slice(3).map(read => read.raw == null ? null : sha256HexUtf8(read.raw)));
    const verifiedRevision = highest?.kind === 'VALID' ? highest.envelope.revision : null;
    if (!identity || !verifiedRevision || !slotsSnapshotSha256 || scan.issue || scan.conflict ||
        !scan.history || scan.history.revision !== verifiedRevision) {
      this.preview = null;
      return { canConfirmRecovery: false, domain, identity, corruptMarkerSha256, verifiedRevision, slotsSnapshotSha256,
        warning: 'No completely verified save at the confirmed revision.' };
    }
    const binding = {
      domain, identity, expectedCorruptMarkerSha256: corruptMarkerSha256,
      expectedValidRevision: verifiedRevision, expectedSlotsSnapshotSha256: slotsSnapshotSha256,
    };
    const evidence = this.evidence(scan);
    if (this.preview?.evidence !== evidence) {
      this.preview = { evidence, confirmation: { token: this.options.newId(), binding } };
    }
    const confirmation = this.preview.confirmation;
    return { canConfirmRecovery: true, domain, identity, corruptMarkerSha256, verifiedRevision, slotsSnapshotSha256,
      warning: 'Confirm a full verification write of the current save.', confirmation: JSON.parse(canonicalStringify(confirmation)) };
  }

  private classify(scan: Scan, allowInitial = false): LoadResult {
    if (scan.records[0].raw === undefined) return this.frozen(scan, 'IO_UNAVAILABLE');
    if (scan.issue === 'CORRUPT' || scan.conflict) return { kind: 'CORRUPT', detail: 'untrusted save generation or conflicting evidence' };
    if (scan.versionConflict) {
      // Doc 24 §6 / CP1-R1: an unsupported or mixed-version domain is blocked
      // before tombstones, recovery previews, pending transactions and
      // post-write verification paths; nothing may be written first.
      return { kind: 'UNSUPPORTED', detail: 'VERSION_UNSUPPORTED' };
    }
    if (scan.generation?.epoch === null) return { kind: 'DELETED' };
    if (scan.issue) return this.frozen(scan, scan.issue, this.corruptPreview(scan));
    const highest = scan.complete[0];
    if (highest?.kind === 'UNSUPPORTED') return { kind: 'UNSUPPORTED', detail: highest.detail };
    if (scan.txCorrupt) return this.frozen(scan, 'TX_STATE_CORRUPT', this.corruptPreview(scan));
    if (scan.transaction) return this.frozen(scan, 'PENDING_RECOVERY_REQUIRED');
    if (this.verification) return this.frozen(scan, 'WRITE_CAPABILITY_UNAVAILABLE');
    if (!scan.generation) {
      if (scan.records.every(read => read.raw === null)) return { kind: 'EMPTY' };
      return { kind: 'CORRUPT', detail: 'files without save generation' };
    }
    if (!scan.history) {
      if (allowInitial && !highest && scan.all.every(slot => slot.kind === 'EMPTY')) return { kind: 'EMPTY' };
      return this.frozen(scan, highest ? 'HISTORY_STATE_CORRUPT' : 'INITIAL_COMMIT_STATE_UNAVAILABLE');
    }
    if (!highest) {
      return scan.all.some(slot => slot.kind === 'CORRUPT') ? { kind: 'CORRUPT', detail: 'all save slots are invalid' }
        : this.frozen(scan, 'SAVE_DISAPPEARED_PENDING_RECOVERY');
    }
    if (highest.envelope.revision !== scan.history.revision) return this.frozen(scan, 'REVISION_REGRESSION_PENDING_RECOVERY');
    return this.valid(scan, highest, scan.all.some(slot => slot.kind === 'CORRUPT'));
  }

  load(): Promise<LoadResult> {
    return this.withLock(async () => {
      const scan = await this.scan();
      const identity = identityOf(scan.generation);
      const result = this.classify(scan);
      const highest = scan.complete[0];
      if (result.kind === 'VALID' && !this.verification && identity &&
          highest?.kind === 'VALID' && highest.legacy !== undefined) {
        // BE-009-D04: a recognized legacy ledger is persisted through a real,
        // locked, zero-reward checkpoint before any business state is exposed.
        const commit = await this.writeCandidate(highest.state, scan, identity, highest.envelope.revision, noMutation);
        if (commit.kind !== 'COMMITTED') return this.attach(await this.failureAfterWrite(), identity);
        const fresh = await this.scan();
        return this.attach(this.classify(fresh), identityOf(fresh.generation));
      }
      return this.attach(result, identity);
    }, reason => ({ kind: 'FROZEN', reason, confirmedFloor: null }));
  }

  /** Truthful diagnosis from a fresh locked scan after a physical write attempt failed. */
  private async failureAfterWrite(): Promise<LoadResult> {
    try {
      const fresh = await this.scan();
      const classified = this.classify(fresh);
      if (classified.kind === 'FROZEN') return classified;
      return this.frozen(fresh, 'WRITE_CAPABILITY_UNAVAILABLE');
    } catch {
      return { kind: 'FROZEN', reason: 'WRITE_CAPABILITY_UNAVAILABLE', confirmedFloor: null };
    }
  }

  beginEpoch(epoch: Id): Promise<Result<void>> {
    return this.withLock(async () => {
      if (!isId(epoch)) return fail('INVALID_ARGUMENT');
      const scan = await this.scan();
      const previous = scan.generation;
      if (previous?.epoch === epoch && this.initial?.epoch === epoch && !scan.history && !scan.transaction &&
          !scan.issue && !scan.conflict) return ok(undefined);
      const load = this.classify(scan);
      if (scan.records.some(isIO)) return fail('SAVE_IO', 'incomplete generation evidence');
      if (load.kind !== 'EMPTY' && load.kind !== 'DELETED') return fail('SAVE_UNCERTAIN', 'storage already has an active generation');
      if (previous?.retired.includes(epoch)) return fail('SAVE_UNCERTAIN', 'epoch was already retired');
      const generation: Generation = { generation: nextRevision(previous?.generation ?? null), epoch, retired: previous?.retired ?? [] };
      this.initial = { epoch };
      try {
        if (load.kind === 'DELETED') await this.cleanup();
        await writeMetadata(this.options.files, this.options.domain, generationPath, generation);
        this.verification = false;
      } catch {
        return fail('SAVE_UNCERTAIN', 'generation authorization was not confirmed');
      }
      return this.attach(ok(undefined), { generation: generation.generation, epoch });
    }, reason => fail('SAVE_IO', reason));
  }

  private selectSlot(scan: Scan, highest?: CompleteSlot): number {
    const available = scan.all.find(slot => slot.kind === 'EMPTY' || slot.kind === 'CORRUPT');
    if (available) return available.slot;
    const replacement = scan.complete.filter(slot => slot.slot !== highest?.slot)
      .sort((a, b) => compareRevision(a.envelope.revision, b.envelope.revision) || a.slot - b.slot)[0];
    if (!replacement) throw new Error('no safe save slot');
    return replacement.slot;
  }

  private async writeCandidate(
    state: Readonly<GameState>, scan: Scan, identity: SaveIdentity, previous: Nat | null, mutate: Mutation,
  ): Promise<CommitResult> {
    const envelope = makeEnvelope(state, nextRevision(previous));
    // Confirmed-floor protection: a first-candidate write is only legal while the
    // locked scan proves that no trusted history exists and no complete slot has
    // reached a different revision. This stops every caller from reusing an
    // already-confirmed revision (BE009-R2-F01).
    if (previous === null) {
      const confirmedFloor = scan.history !== null ||
        (scan.transaction !== null && scan.transaction.expectedRevision !== null) ||
        scan.complete.some(slot => slot.envelope.epoch !== identity.epoch ||
          slot.envelope.revision !== '1' || slot.envelope.sha256 !== envelope.sha256);
      if (confirmedFloor) {
        return { kind: 'FAILED', detail: 'a confirmed revision already exists for this generation' };
      }
    }
    const slot = this.selectSlot(scan, scan.complete[0]);
    const marker: Transaction = {
      ...identity, expectedRevision: previous, targetRevision: envelope.revision, slot,
      candidate: envelope.sha256, requiresWriteVerification: true,
    };
    if (previous === null && this.initial?.epoch === identity.epoch) this.initial.hash = envelope.sha256;
    const { domain, files } = this.options;
    mutate();
    try {
      await writeMetadata(files, domain, transactionPath, marker);
    } catch {
      this.verification = true;
      try {
        const observed = await files.read(transactionPath);
        // Repair the intent if the write demonstrably left the marker absent.
        if (observed === null) await writeMetadata(files, domain, transactionPath, marker);
      } catch { /* The next scan treats unresolved marker evidence as frozen. */ }
      return { kind: 'FAILED', detail: 'write-ahead marker was not confirmed before the candidate write' };
    }
    try {
      await writeReadBack(files, slots[slot], canonicalStringify(envelope));
      await this.confirm(marker);
    } catch {
      this.verification = true;
      return { kind: 'UNCERTAIN', detail: 'candidate, history or transaction cleanup was not confirmed' };
    }
    this.verification = false;
    this.initial = null;
    return this.attach({ kind: 'COMMITTED', revision: envelope.revision }, identity);
  }

  private async confirm(marker: Transaction): Promise<void> {
    const { domain, files } = this.options;
    const history: History = {
      generation: marker.generation, epoch: marker.epoch, revision: marker.targetRevision, candidate: marker.candidate,
    };
    await writeMetadata(files, domain, historyPath, history);
    await removeReadBack(files, transactionPath);
  }

  commit(state: Readonly<GameState>, expectedRevision: Nat | null): Promise<CommitResult> {
    return this.withLock(async () => {
      const scan = await this.scan();
      const identity = identityOf(scan.generation);
      if (!identity || identity.epoch !== state?.saveEpoch) return { kind: 'CONFLICT', detail: 'save epoch changed' };
      const initial = expectedRevision === null && this.initial?.epoch === identity.epoch;
      const load = this.classify(scan, initial);
      if (load.kind === 'FROZEN') return { kind: 'FROZEN', reason: load.reason };
      if (!(initial && load.kind === 'EMPTY') && !(load.kind === 'VALID' && load.revision === expectedRevision)) {
        return { kind: 'CONFLICT', detail: 'save revision changed or is unavailable' };
      }
      try {
        const serialized = canonicalStringify(state);
        const candidate = validateSaveStateWithIdentity(JSON.parse(serialized), this.options.versions, this.usage);
        if (!candidate.ok) return { kind: 'FAILED', detail: candidate.error.detail ?? candidate.error.code };
        const binding = this.domainBinding;
        if (binding === null) {
          // A V2 candidate can never be written by an unbound (legacy) repository.
          if (candidate.data.version.schemaVersion >= 2) return { kind: 'FAILED', detail: 'DOMAIN_BINDING_REQUIRED' };
        } else if (candidate.data.version.schemaVersion !== binding.expectedVersion.schemaVersion ||
            candidate.data.version.configVersion !== binding.expectedVersion.configVersion ||
            candidate.data.version.engineVersion !== binding.expectedVersion.engineVersion) {
          // Bound domains carry exactly their V2 triple; V1 candidates are refused too.
          return { kind: 'FAILED', detail: 'VERSION_UNSUPPORTED' };
        }
        const versionConfig = this.options.versions.get(candidate.data.version);
        if (!versionConfig) return { kind: 'FAILED', detail: 'VERSION_UNSUPPORTED' };
        const maxEntries = versionConfig.inventory.maxLedgerEntries;
        if (!Number.isSafeInteger(maxEntries) || maxEntries < 1) {
          return { kind: 'FAILED', detail: 'invalid ledger limit' };
        }
        if (candidate.data.ledger.length > maxEntries) {
          return { kind: 'FAILED', detail: 'retained ledger exceeds capacity' };
        }
        const before = scan.complete[0];
        if (before?.kind === 'VALID') {
          validateSaveTransition(before.state, candidate.data, { ledgerCapacity: maxEntries });
        }
        return await this.writeCandidate(candidate.data, scan, identity, expectedRevision, noMutation);
      } catch (error) {
        return { kind: 'FAILED', detail: error instanceof Error ? error.message : 'invalid save candidate' };
      }
    }, reason => ({ kind: 'FROZEN', reason }));
  }

  recover(options: RepositoryRecoverOptions): Promise<RecoveryResult> {
    const failed = (reason: RecoveryFailureReason): RecoveryResult => ({ outcome: 'FAILED', reason });
    return this.withLock(async () => {
      let mutationStarted = false;
      const cancelled = (): RecoveryResult => ({ outcome: 'CANCELLED_DESTROYED', mutationStarted: false });
      const mutate = () => {
        if (!mutationStarted && options.owner.isDestroyed()) throw new OwnerDestroyed();
        mutationStarted = true;
      };
      let result: LoadResult;
      try {
        if (options.owner.isDestroyed()) return cancelled();
        const scan = await this.scan();
        if (options.owner.isDestroyed()) return cancelled();
        // An invalid wall sample is a clock failure for this recovery attempt,
        // independent of which recovery path would be selected (C02).
        const wallSample = this.options.recoveryWall?.();
        if (wallSample !== undefined && (!Number.isSafeInteger(wallSample) || wallSample < 0)) return failed('CLOCK_ERROR');
        // FR-004: gate only the candidate the locked path would actually adopt.
        // Slots that cannot be adopted keep their real diagnosis.
        const clockCandidate = this.recoveryClockCandidate(scan, options);
        if (clockCandidate !== null && !this.recoveryClockValid(clockCandidate, wallSample)) {
          return failed('CLOCK_ERROR');
        }
        result = await this.recoverScan(scan, options, mutate);
      } catch (error) {
        if (error instanceof OwnerDestroyed) return cancelled();
        if (!mutationStarted) return failed('IO_UNAVAILABLE');
        this.verification = true;
        result = await this.failureAfterWrite();
      }
      if (options.owner.isDestroyed()) {
        return mutationStarted ? { outcome: 'COMPLETED_AFTER_DESTROY', mutationStarted: true, result } : cancelled();
      }
      if (result.kind === 'VALID') return { outcome: 'RECOVERED_VALID', save: result };
      if (result.kind === 'FROZEN') {
        const failure: RecoveryResult = {
          outcome: 'FAILED', reason: result.reason, corruptMarkerPreview: result.corruptMarkerPreview,
        };
        this.recoveryDiagnostics.set(failure, {
          confirmedFloor: result.confirmedFloor,
          ...(result.backup === undefined ? {} : { backupRevision: result.backup.revision }),
        });
        return failure;
      }
      const conflicting = failed('CONCURRENT_RECOVERY_STATE_CHANGED');
      this.recoveryDiagnostics.set(conflicting, { confirmedFloor: null });
      return conflicting;
    }, reason => options.owner.isDestroyed() ? { outcome: 'CANCELLED_DESTROYED', mutationStarted: false } : failed(reason));
  }

  private firstCommitMemoryCandidate(
    scan: Scan, identity: SaveIdentity, options: RepositoryRecoverOptions,
  ): { state: Readonly<GameState>; conflict: boolean } | null {
    const candidate = options.initialCommitState;
    const tx = scan.transaction;
    const highest = scan.complete[0];
    if (this.initial?.epoch !== identity.epoch || !candidate || candidate.saveEpoch !== identity.epoch) return null;
    const envelope = makeEnvelope(candidate, '1');
    if (envelope.sha256 !== this.initial.hash || (tx && envelope.sha256 !== tx.candidate)) return null;
    return { state: candidate, conflict: highest !== undefined && highest.envelope.sha256 !== envelope.sha256 };
  }

  private corruptPreviewAuthorized(scan: Scan, options: RepositoryRecoverOptions): boolean {
    if (options.mode !== 'CONFIRM_CORRUPT_MARKER') return false;
    const active = this.preview;
    return Boolean(active && scan.txCorrupt && scan.issue === undefined && !scan.conflict &&
      same(options.confirmation, active.confirmation) && active.evidence === this.evidence(scan) &&
      identityOf(scan.generation) !== null && scan.complete[0]?.kind === 'VALID');
  }

  /** The state whose high-water mark the locked recovery path will adopt; null when no write is planned. */
  private recoveryClockCandidate(scan: Scan, options: RepositoryRecoverOptions): GameState | null {
    if (scan.versionConflict) return null;
    const identity = identityOf(scan.generation);
    const highest = scan.complete[0];
    if (options.mode === 'CONFIRM_CORRUPT_MARKER') {
      if (!this.corruptPreviewAuthorized(scan, options)) return null;
      return highest?.kind === 'VALID' ? highest.state : null;
    }
    const load = this.classify(scan);
    if (!identity || scan.issue || scan.conflict || scan.txCorrupt || load.kind === 'UNSUPPORTED') return null;
    const tx = scan.transaction;
    if (tx?.expectedRevision === null || (!tx && !scan.history && !highest)) {
      const trusted = this.trustedFirstCandidate(scan, identity, tx);
      if (trusted !== null) return trusted.state;
      if (scan.history !== null) return null;
      const memory = this.firstCommitMemoryCandidate(scan, identity, options);
      return memory !== null && !memory.conflict ? memory.state : null;
    }
    if (!tx && !this.verification) return null;
    if (highest?.kind !== 'VALID' || !scan.floor) return null;
    if (tx && highest.envelope.revision === tx.targetRevision) {
      if (highest.slot !== tx.slot || highest.envelope.sha256 !== tx.candidate) return null;
      const previous = scan.complete.find(slot => slot.envelope.revision === tx.expectedRevision);
      return previous?.kind === 'VALID' ? highest.state : null;
    }
    if (highest.envelope.revision !== scan.floor ||
        (tx && highest.envelope.revision !== tx.expectedRevision)) return null;
    return highest.state;
  }

  private recoveryClockValid(state: Readonly<GameState>, wall: number | undefined): boolean {
    return wall === undefined || (Number.isSafeInteger(wall) && wall >= state.clock.highWaterMs);
  }

  /**
   * The only additional first-commit recovery source: transaction, target slot
   * and trusted history all confirm the same revision-1 candidate. No other
   * complete revision may exist beyond identical duplicates of that candidate.
   */
  private trustedFirstCandidate(scan: Scan, identity: SaveIdentity, tx: Transaction | null): ValidSlot | null {
    if (!tx || tx.expectedRevision !== null || tx.targetRevision !== '1') return null;
    if (scan.issue !== undefined || scan.conflict || scan.txCorrupt) return null;
    const history = scan.history;
    if (!history || history.generation !== identity.generation || history.epoch !== identity.epoch ||
        history.revision !== '1' || history.candidate !== tx.candidate) return null;
    const target = scan.complete.find(slot => slot.slot === tx.slot);
    if (target?.kind !== 'VALID' || target.envelope.revision !== '1' ||
        target.envelope.epoch !== identity.epoch || target.envelope.sha256 !== tx.candidate) return null;
    const onlyConfirmedDuplicates = scan.complete.every(slot => slot.slot === tx.slot ||
      (slot.envelope.revision === '1' && slot.envelope.epoch === identity.epoch &&
        slot.envelope.sha256 === tx.candidate));
    return onlyConfirmedDuplicates ? target : null;
  }

  /**
   * BE-009-R6: a D04 compatibility checkpoint is the unique, zero-reward
   * adjustment of the trusted previous physical payload. Recompute it from the
   * raw bytes of the confirmed slot and require the pending candidate to equal
   * that exact result. Any legacy marker that cannot prove this identity is
   * not authorized to change ledger detail or any other field.
   */
  private authorizedCompatCheckpoint(previous: ValidSlot, candidate: ValidSlot): boolean {
    if (previous.legacy === undefined) return false;
    let payload: unknown;
    try {
      const envelope: unknown = JSON.parse(previous.raw);
      if (typeof envelope !== 'object' || envelope === null) return false;
      const { payload: text } = envelope as { payload?: unknown };
      if (typeof text !== 'string') return false;
      payload = JSON.parse(text);
    } catch {
      return false;
    }
    const allowed = validateSaveStateCompat(payload, this.options.versions, this.usage);
    return allowed.ok && allowed.legacy !== undefined && same(allowed.data, candidate.state);
  }

  private async recoverScan(scan: Scan, options: RepositoryRecoverOptions, mutate: Mutation): Promise<LoadResult> {
    // CP1-R1: an unsupported or mixed-version domain never enters any recovery
    // write path — trusted confirmation included; the pure pending-transaction
    // domain keeps its original recovery classification.
    if (scan.versionConflict) return { kind: 'UNSUPPORTED', detail: 'VERSION_UNSUPPORTED' };
    const identity = identityOf(scan.generation);
    const highest = scan.complete[0];
    if (options.mode === 'CONFIRM_CORRUPT_MARKER') {
      const active = this.preview;
      if (!active || !scan.txCorrupt || scan.issue || scan.conflict ||
          !same(options.confirmation, active.confirmation) || active.evidence !== this.evidence(scan) ||
          !identity || highest?.kind !== 'VALID') {
        return this.frozen(scan, 'CONCURRENT_RECOVERY_STATE_CHANGED', this.corruptPreview(scan));
      }
      this.preview = null;
      return this.checkpoint(scan, highest, identity, mutate);
    }
    const load = this.classify(scan);
    if (!identity || scan.issue || scan.conflict || scan.txCorrupt || load.kind === 'UNSUPPORTED') return load;
    const tx = scan.transaction;
    // A legacy-involved pending transaction is only recoverable as the exact
    // compatibility checkpoint or from an untouched predecessor slot. An
    // unverifiable file at the marked target is frozen instead of being
    // replaced by a floor checkpoint (BE-009-R6).
    if (tx !== null && tx.expectedRevision !== null &&
        scan.complete.some(slot => slot.kind === 'VALID' && slot.legacy !== undefined)) {
      const target = scan.all.find(slot => slot.slot === tx.slot);
      if (target !== undefined && target.kind !== 'EMPTY') {
        const valid = target.kind === 'VALID';
        const untouched = valid && compareRevision(target.envelope.revision, tx.expectedRevision) <= 0;
        const verified = valid && target.envelope.revision === tx.targetRevision &&
          target.envelope.sha256 === tx.candidate;
        if (!untouched && !verified) return this.frozen(scan, 'CONCURRENT_RECOVERY_STATE_CHANGED');
      }
    }
    if (tx?.expectedRevision === null || (!tx && !scan.history && !highest)) {
      // D03: trusted physical history decides first. A confirmed revision 1 is
      // always checkpointed at the next physical revision, whether or not the
      // original in-memory candidate still exists (BE009-R2-F01).
      const trusted = this.trustedFirstCandidate(scan, identity, tx);
      if (trusted !== null) return this.checkpoint(scan, trusted, identity, mutate);
      if (scan.history !== null) {
        // Confirmed history exists but does not satisfy the trusted exception;
        // never fall back to the unconfirmed first-candidate path.
        return this.frozen(scan, 'CONCURRENT_RECOVERY_STATE_CHANGED');
      }
      const memory = this.firstCommitMemoryCandidate(scan, identity, options);
      if (memory !== null) {
        if (memory.conflict) return this.frozen(scan, 'CONCURRENT_RECOVERY_STATE_CHANGED');
        const commit = await this.writeCandidate(memory.state, scan, identity, null, mutate);
        if (commit.kind !== 'COMMITTED') return this.frozen(scan, 'WRITE_CAPABILITY_UNAVAILABLE');
        return this.recoveredLoad();
      }
      return this.frozen(scan, 'INITIAL_COMMIT_STATE_UNAVAILABLE');
    }
    if (!tx && !this.verification) return load;
    if (highest?.kind !== 'VALID' || !scan.floor) return this.frozen(scan, 'SAVE_DISAPPEARED_PENDING_RECOVERY');
    if (tx && highest.envelope.revision === tx.targetRevision) {
      if (highest.slot !== tx.slot || highest.envelope.sha256 !== tx.candidate) {
        return this.frozen(scan, 'CONCURRENT_RECOVERY_STATE_CHANGED');
      }
      const previous = scan.complete.find(s => s.envelope.revision === tx.expectedRevision);
      if (previous?.kind !== 'VALID') return this.frozen(scan, 'REVISION_REGRESSION_PENDING_RECOVERY');
      if (previous.legacy !== undefined || highest.legacy !== undefined) {
        // Compatibility is authorized only as the exact deterministic
        // adjustment of the previous physical state; it never skips ordinary
        // ledger or business invariants for any other candidate (BE-009-R6).
        if (!this.authorizedCompatCheckpoint(previous, highest)) {
          return this.frozen(scan, 'CONCURRENT_RECOVERY_STATE_CHANGED');
        }
      } else {
        // The recovery path adopts the same candidate under the same retention
        // invariant as the commit path (FR-006 / BE-009-R5).
        const adoptedConfig = this.options.versions.get(highest.state.version);
        const ledgerCapacity = adoptedConfig?.inventory.maxLedgerEntries;
        validateSaveTransition(previous.state, highest.state, {
          ...(typeof ledgerCapacity === 'number' && Number.isSafeInteger(ledgerCapacity) && ledgerCapacity >= 1
            ? { ledgerCapacity } : {}),
        });
      }
      // The locked scan already verified the full candidate. Confirm it without
      // overwriting it, then prove further writes on a different slot.
      mutate();
      await writeMetadata(this.options.files, this.options.domain, historyPath, {
        ...identity, revision: tx.targetRevision, candidate: tx.candidate,
      } satisfies History);
    } else if (highest.envelope.revision !== scan.floor ||
        (tx && highest.envelope.revision !== tx.expectedRevision)) {
      return this.frozen(scan, 'REVISION_REGRESSION_PENDING_RECOVERY');
    }
    return this.checkpoint(scan, highest, identity, mutate);
  }

  private async checkpoint(scan: Scan, slot: ValidSlot, identity: SaveIdentity, mutate: Mutation): Promise<LoadResult> {
    const commit = await this.writeCandidate(slot.state, scan, identity, slot.envelope.revision, mutate);
    return commit.kind === 'COMMITTED' ? this.recoveredLoad() : this.failureAfterWrite();
  }

  private async recoveredLoad(): Promise<LoadResult> {
    const scan = await this.scan();
    const result = this.classify(scan);
    const highest = scan.complete[0];
    return result.kind === 'VALID' && highest?.kind === 'VALID' ? this.valid(scan, highest, true) : result;
  }

  private deletionIdentity(scan: Scan): SaveIdentity | null {
    if (scan.generation) return identityOf(scan.generation);
    // A damaged generation file may still have corroborating, domain-bound
    // history or transaction metadata. This identity is only for retirement.
    let history: History | null = null;
    let tx: Transaction | null = null;
    try { history = parseHistory(scan.records[1].raw ?? null, this.options.domain); } catch { /* no verified history */ }
    try { tx = parseTransaction(scan.records[2].raw ?? null, this.options.domain); } catch { /* no verified transaction */ }
    if (history && tx && !sameEpoch(history, tx)) return null;
    const known = history ?? tx;
    return known ? { generation: known.generation, epoch: known.epoch } : null;
  }

  private binding(scan: Scan): DeleteBinding {
    return {
      domain: this.options.domain, identity: this.deletionIdentity(scan),
      revision: scan.complete[0]?.envelope.revision ?? scan.floor, evidenceHash: this.evidence(scan),
    };
  }

  observe(): Promise<Result<Omit<DeleteBinding, 'domain'>>> {
    return this.withLock(async () => {
      const scan = await this.scan();
      if (scan.records.some(isIO)) return fail('SAVE_IO', 'DELETE_EVIDENCE_UNAVAILABLE');
      const { identity, revision, evidenceHash } = this.binding(scan);
      if (!identity) return fail('SAVE_CORRUPT', 'no verifiable generation to retire');
      return ok({ identity, revision, evidenceHash });
    }, reason => fail('SAVE_IO', reason));
  }

  private async cleanup(): Promise<void> {
    for (const path of [...slots, transactionPath, historyPath]) await removeReadBack(this.options.files, path);
  }

  clear(binding: DeleteBinding): Promise<Result<void>> {
    return this.clearTask(binding, null);
  }

  /** Formal application path: the same lock-scoped transaction plus the final validity gate. */
  clearAuthorized(binding: DeleteBinding, authorization: DeleteAuthorization): Promise<Result<void>> {
    return this.clearTask(binding, authorization);
  }

  /** Highest same-generation trusted clock evidence from the locked scan. */
  private clockEvidenceFloor(scan: Scan, identity: SaveIdentity | null): number {
    let floor = 0;
    for (const slot of scan.complete) {
      if (slot.kind !== 'VALID') continue;
      if (identity && slot.envelope.epoch !== identity.epoch) continue;
      const value = slot.state.clock.highWaterMs;
      if (Number.isSafeInteger(value)) floor = Math.max(floor, value);
    }
    return floor;
  }

  private authorizationValid(authorization: DeleteAuthorization, evidenceFloor: number): boolean {
    const wall = authorization.now();
    if (!isId(authorization.token) || !Number.isSafeInteger(authorization.issuedAt) ||
        !Number.isSafeInteger(authorization.expiresAt) || !Number.isSafeInteger(wall)) {
      return false;
    }
    // The lock-time sample must stay inside the original window and must not
    // fall below any trustworthy lower bound already observed by this operation
    // (confirmation sample, accepted high-water, locked evidence high-water).
    const trustedFloor = Math.max(
      authorization.issuedAt,
      Number.isSafeInteger(authorization.trustedFloorMs) ? authorization.trustedFloorMs! : authorization.issuedAt,
      evidenceFloor,
    );
    if (wall < trustedFloor || wall > authorization.expiresAt) return false;
    const monotonicAtConfirm = authorization.monotonicAtConfirm;
    const monotonicNow = authorization.monotonicNow?.();
    if (Number.isSafeInteger(monotonicAtConfirm) && Number.isSafeInteger(monotonicNow) &&
        monotonicNow! < monotonicAtConfirm!) {
      return false;
    }
    return true;
  }

  private clearTask(binding: DeleteBinding, authorization: DeleteAuthorization | null): Promise<Result<void>> {
    return this.withLock(async () => {
      const scan = await this.scan();
      if (scan.records.some(isIO)) return fail('SAVE_IO', 'DELETE_EVIDENCE_UNAVAILABLE');
      if (scan.generation?.epoch === null || scan.records.every(read => read.raw === null) ||
          !same(this.binding(scan), binding)) return fail('CONFIRM_REQUIRED', 'save evidence changed');
      const previous = this.deletionIdentity(scan);
      if (!previous) return fail('SAVE_CORRUPT', 'generation cannot be established');
      // The final authorization check must remain between the evidence scan and
      // the first possible persistent modification.
      if (authorization !== null &&
          !this.authorizationValid(authorization, this.clockEvidenceFloor(scan, previous))) {
        return fail('CONFIRM_REQUIRED', 'delete authorization is no longer valid');
      }
      const retired = new Set([...(scan.generation?.retired ?? []), previous.epoch]);
      for (const slot of scan.complete) retired.add(slot.envelope.epoch);
      const tombstone = { generation: nextRevision(previous.generation), epoch: null, retired: [...retired] };
      try {
        await writeMetadata(this.options.files, this.options.domain, generationPath, tombstone);
      } catch {
        return fail('SAVE_UNCERTAIN', 'delete tombstone was not confirmed');
      }
      this.preview = null;
      this.initial = null;
      this.verification = false;
      try { await this.cleanup(); } catch { /* The confirmed tombstone fences retired slots. */ }
      return ok(undefined);
    }, reason => fail('SAVE_IO', reason));
  }
}
