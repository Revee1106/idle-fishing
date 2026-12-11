// BE-010-R5-A2-F07-R4 executable design model: coordinate, state and event domains.
// Pure erasable TypeScript (runs on Node >=22 type stripping); no production imports.

export const SAFE = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

export type TargetKind = 'SPEED' | 'GOLD' | 'BAIT' | 'RESET';
export type AdStatus = 'CREATED' | 'SHOWING' | 'COMPLETED' | 'REWARDED' | 'FAILED' | 'CANCELLED';
export type PortKind = 'formal' | 'custom';

export interface Basis { L: number; m: number; w: number }
export interface Anchor { gen: number; L: number; m: number; w: number; endM?: number }
export interface Away { startedAt: number; startWall: number; startMono: number; claimVersion: number }
export interface Notification { version: number; kind: 'HIDE' | 'SHOW'; mono: number; wall: number; logical?: number }
export interface Claim { version: number; a?: number; wall: number; mono: number; consumed: boolean; outcome?: string }
export interface OfflineSession {
  id: string; startedAt: number; allowance: number; deadline: number; settledUntil: number;
  target?: number;
  /** Model-minimal accumulator mirroring the frozen offline timeline invariants.
   *  The reference model does not simulate fishing attempts, so settled OFFLINE time
   *  accrues to pausedMs (fishingMs stays 0); the frozen equality
   *  fishingMs+pausedMs === settledUntil-startedAt is what the oracle checks. */
  acc: { fishingMs: number; pausedMs: number; lostMs: number };
}
export interface ReportRec {
  id: string; sessionId: string; startedAt: number; endedAt: number; deadline: number;
  /** Frozen settlement boundary carried into the report: OFFLINE covers
   *  [startedAt, settledUntil]; WORLD_ONLY covers [settledUntil, endedAt]. */
  settledUntil: number;
  /** The immutable locked target of the source session (evidence for INV-T10). */
  target?: number;
  /** True when created by the model FINAL/FINAL_IO path (not a fixture seed). */
  fromSession: boolean;
  /** Model placeholder for the frozen report lock value (not the formal economy). */
  adRewardGold: number;
  /** Frozen relation: claimExpiresAt === endedAt + cfg.ads.goldClaimWindowMs. */
  claimExpiresAt: number;
  /** Single-claim latch for GOLD (reportId one-time key, no daily quota). */
  adClaimed: boolean;
}
/** Same-process recovery-tail responsibility (MR3-P1-01 / MR3-P2-01). In-memory only. */
export interface RecoveryTail {
  reason: 'POST_FINAL_COMMITTED' | 'UNCERTAIN_ADOPTED' | 'RECOVERY_ONLY';
  reportId?: string;
  originCursor: number;
  claimVersion?: number;
  persistedThrough: number;
}
/** Final report candidate submitted to the physical store (commit/result separation). */
export interface PendingFinal {
  report: ReportRec;
  reportId: string;
}

/** Single FIFO execution task (RV6 WP-A): every platform notification enqueues one
 *  task; only the oldest task may start, and only one task may execute at a time. */
export interface TaskRec {
  kind: 'HIDE' | 'SHOW';
  version: number;
  seq: number;
}

/** Unified design-level physical transaction vocabulary (RV6 WP-B). FINAL remains
 *  carried by PendingFinal/FINAL_IO as the named instance of this abstraction. */
export type TxKind =
  | 'OFFLINE_CREATE' | 'LOCK' | 'OFFLINE_ADVANCE' | 'WORLD_TAIL' | 'FINAL'
  | 'AD_COMPLETED' | 'AD_REWARDED' | 'MIGRATE';
export type TxOutcome = 'OK' | 'IO_FAIL' | 'UNCERTAIN_APPLIED' | 'UNCERTAIN_NOT_APPLIED';
export type TxResume =
  | 'HIDE_TASK' | 'CLAIM_TAKEOVER' | 'SYNTH' | 'RESTORE_LOCK'
  | 'RESTORE_ADV_OFFLINE' | 'RESTORE_ADV_WORLD' | 'AD_COMPLETED' | 'AD_REWARDED' | 'MIGRATE';

/** Candidate submitted to the physical store; only the TX_IO result makes it a fact. */
export interface PendingTx {
  kind: TxKind;
  resume: TxResume;
  /** Design-level staged payload (session/lock/target/mapping/etc.). */
  payload: Record<string, number | string | undefined>;
  atVersion: number;
  seq: number;
}
export interface TxLogEntry {
  kind: TxKind;
  outcome: TxOutcome;
  confirmed: boolean;
  /** Logical commit time carried into the ledger (design-level). */
  logical?: number;
}
export interface AdRequestState {
  id: string; seq: number; status: AdStatus;
  createdAt: number; expiresAt: number;
  born: 'PROVEN' | 'CURSOR';
  anchor?: Basis;
  createdMono: number;
  targetKind: TargetKind;
  completedAt?: number; failureCode?: string;
  quotaDay: number;
  /** GOLD only: locked reportId (reportId one-time key) and locked gold value (D-11). */
  reportRef?: string;
  goldReward?: number;
  mappingSource?: 'FRONT_LINEAR' | 'AWAY_WALL' | 'GEN_LINEAR' | 'NONE';
  /** Set once a monotonic reset makes the request's creation generation incomparable. */
  broken?: boolean;
  /** RV4-P1-03: the request survived a cold start without its launch owner. */
  orphaned?: boolean;
}
export type Mapping =
  | { ok: true; logical: number; source: 'FRONT_LINEAR' | 'AWAY_WALL' | 'GEN_LINEAR' }
  | { ok: false; reason: 'AD_TIME_UNVERIFIED' };
export interface ReceiptState {
  requestId: string; result: 'COMPLETED' | 'FAILED' | 'CANCELLED';
  mono?: number; wall?: number; mapping: Mapping; highWater: number;
}
export interface LedgerEntry { from: number; to: number; mode: 'ONLINE' | 'OFFLINE_REPORT' | 'WORLD_ONLY' | 'AD_MAPPING' | 'ADOPT' | 'CREATE' }
export interface BasisEntry { gen: number; source: string; oldL?: number; newL: number; atMono: number; C: number }
export interface TimeState {
  mode: 'PF' | 'BA' | 'UN';
  active?: Basis; suspended?: Basis; away?: Away;
  anchors: Anchor[]; gen: number;
  fallback?: { C: number; m: number };
}
export type Phase = 'RUNNING' | 'BACKGROUND' | 'OFFLINE_SETTLING' | 'MIGRATING' | 'FROZEN' | 'ERROR' | 'INITIALIZING';
export type RestoreStep = 'NONE' | 'START' | 'LOCK' | 'ADV_OFFLINE' | 'ADV_WORLD' | 'FINAL' | 'FINAL_WAIT' | 'RESUME' | 'CONCLUDE' | 'MIGRATE';

export interface ModelState {
  phase: Phase;
  visible: boolean;
  version: number;
  notifications: Notification[];
  lastCompletedShowVersion: number;
  claims: Claim[];
  hideQueue: number;
  showTasks: number[];
  restore?: { step: RestoreStep; synth: 'NONE' | 'RECOVER' | 'COLD'; snapWall: number; snapMono: number; basis: Basis | null; showVersion: number };
  /** RV6 WP-A: single FIFO execution. Notifications are queued; one task executes. */
  taskSeq: number;
  taskOrder: TaskRec[];
  exec?: TaskRec;
  /** RV6 WP-B: staged physical transaction awaiting its TX_IO result. */
  pendingTx?: PendingTx;
  txLog: TxLogEntry[];
  cursor: number;
  highWater: number;
  offline?: OfflineSession;
  /** Same-process post-final recovery responsibility (never persisted). */
  tail?: RecoveryTail;
  /** Submitted final report candidate waiting for its commit result (MR3). */
  pendingFinal?: PendingFinal;
  reports: ReportRec[];
  time: TimeState;
  request?: AdRequestState;
  session?: { requestId: string; settled: boolean; startedMono: number; startedWall: number };
  receipt?: ReceiptState;
  pendingReceipt?: ReceiptState;
  watchdog?: { requestId: string; dueMono: number };
  nextSeq: number;
  /** Independent offline-session/report identity sequence (MR2-P1-03). */
  nextObjectSeq: number;
  lastTerminalSeq: number;
  persistence: 'READY' | 'FROZEN';
  storageReason?: string;
  clockFrozen: boolean;
  diag: string[];
  advanceLedger: LedgerEntry[];
  basisLedger: BasisEntry[];
  rewards: { gold: number; quota: number; completed: number; rewarded: number };
  /**
   * Minimal design-level eligibility state (frozen economy, docs/interfaces/19 §8):
   * - day: business-day high-water (quotaDay never regresses);
   * - usedByDay: SPEED counting by the request's initiation day (UTC+8);
   * - GOLD uses a per-report one-time key (ReportRec.adClaimed), never a daily count.
   */
  quota: { day: number; usedByDay: Record<string, { SPEED?: number }> };
  configVersion: number;
  migrateRequested?: boolean;
  epoch: number;
  deleted: boolean;
}

export type Event =
  | { k: 'TICK'; m: number; w: number }
  | { k: 'CMD'; m: number; w: number }
  | { k: 'BEGIN_AD'; m: number; w: number; target: TargetKind; reportId?: string }
  | { k: 'HIDE'; m: number; w: number }
  | { k: 'SHOW'; m: number; w: number }
  | { k: 'LAUNCH'; m: number; w: number; requestId?: string }
  | { k: 'RECEIPT'; result: 'COMPLETED' | 'FAILED' | 'CANCELLED'; m?: number; w?: number; requestId?: string }
  | { k: 'DEQUEUE_HIDE'; m: number; w: number }
  | { k: 'DEQUEUE_SHOW'; m: number; w: number }
  | { k: 'RESTORE_STEP'; m: number; w: number }
  | { k: 'FINAL_IO'; outcome: 'OK' | 'IO_FAIL' | 'UNCERTAIN_APPLIED' | 'UNCERTAIN_NOT_APPLIED'; m: number; w: number }
  | { k: 'TX_IO'; tx: TxKind; outcome: TxOutcome; m: number; w: number }
  | { k: 'WATCHDOG'; m: number; w: number; requestId?: string }
  | { k: 'RECOVER'; recovered: 'VALID' | 'NONE'; m: number; w: number }
  | { k: 'CRASH'; m: number; w: number }
  | { k: 'MIGRATE'; m: number; w: number }
  | { k: 'DELETE'; m: number; w: number }
  | { k: 'NEWGEN'; m: number; w: number };

export interface Config {
  tol: number;      // clockToleranceMs (fixture: 2000)
  timeout: number;  // ads.requestTimeoutMs (fixture: 60000)
  allowance: number;
  maxOffline: number;
  goldClaimWindowMs: number;        // fixture: 86400000 (24h claim window after report end)
  speedDailyLimit: number;          // fixture: 6 SPEED rewards per initiation business day
  quotaTimezoneOffsetMinutes: number; // frozen E10: 480 (UTC+8), never device-local
}

export const DEFAULT_CONFIG: Config = {
  tol: 2000, timeout: 60_000, allowance: 3_600_000, maxOffline: 86_400_000,
  goldClaimWindowMs: 86_400_000, speedDailyLimit: 6, quotaTimezoneOffsetMinutes: 480,
};

/** Frozen business-day formula (docs/interfaces/19 §"广告接口事务"): UTC+8, day only advances. */
export function businessDay(c: number, quotaTimezoneOffsetMinutes: number): number {
  return Math.floor((c + quotaTimezoneOffsetMinutes * 60_000) / 86_400_000);
}

export interface StepResult {
  s: ModelState;
  rejected?: string;
  notes?: string[];
}

let counter = 0;
export function nextId(prefix: string): string {
  counter += 1;
  return `${prefix}:${counter}`;
}
export function resetIds(): void { counter = 0; }

export function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export function deepFreeze<T>(v: T): T {
  if (v && typeof v === 'object') {
    for (const key of Object.keys(v as Record<string, unknown>)) deepFreeze((v as Record<string, unknown>)[key]);
    Object.freeze(v);
  }
  return v;
}

export function initialState(seed: Partial<ModelState> & { cursor: number; highWater: number; mono: number; wall: number }): ModelState {
  const base: ModelState = {
    phase: 'RUNNING',
    visible: true,
    version: 0,
    notifications: [],
    lastCompletedShowVersion: 0,
    claims: [],
    hideQueue: 0,
    showTasks: [],
    cursor: seed.cursor,
    highWater: seed.highWater,
    reports: [],
    taskSeq: 0,
    taskOrder: [],
    txLog: [],
    time: {
      mode: 'PF',
      active: { L: seed.cursor, m: seed.mono, w: seed.wall },
      anchors: [{ gen: 1, L: seed.cursor, m: seed.mono, w: seed.wall }],
      gen: 1,
    },
    nextSeq: 1,
    nextObjectSeq: 1,
    lastTerminalSeq: 0,
    persistence: 'READY',
    clockFrozen: false,
    diag: [],
    advanceLedger: [],
    basisLedger: [],
    rewards: { gold: 0, quota: 0, completed: 0, rewarded: 0 },
    quota: { day: businessDay(seed.cursor, DEFAULT_CONFIG.quotaTimezoneOffsetMinutes), usedByDay: {} },
    configVersion: 1,
    epoch: 1,
    deleted: false,
  };
  return { ...base, ...seed };
}
