// Deterministic bounded breadth-first enumeration over the R4 candidate model.
// External events are counted toward the depth bound; internal micro steps
// (queue dequeue, restore sub-steps, watchdog fire) are explicit but do not
// consume external depth.
//
// PC-02 (F07-R4 rework): deep-sample selection distinguishes repeated HIDE/SHOW
// notifications from real visibility flips and requires the interleaving pattern
//   HIDE1 -> SHOW1 -> HIDE2 -> SHOW2  plus >=2 other external events
// (>=6 external depth). Per-event traces annotate flip vs repeat.
//
// PC-03 (F07-R4 rework): stateKey v2 includes every field a future transition or
// invariant can read: full restore/offline/request/session/receipt/pendingReceipt,
// full notification/claim/report/advanceLedger/basisLedger histories, clockFrozen,
// time.gen, nextSeq/lastTerminalSeq, plus node-level remaining step budget, crash
// allowance and the one-shot MIGRATE restriction. stateKeyV1 is kept verbatim for
// before/after dedup comparison (keyVersion option).
import {
  initialState, DEFAULT_CONFIG, type Config, type Event, type ModelState,
} from './types.ts';
import { step } from './r4-model.ts';
import { checkInvariants } from './invariants.ts';

const CFG: Config = { ...DEFAULT_CONFIG };
const EXTERNAL = new Set(['TICK', 'CMD', 'BEGIN_AD', 'HIDE', 'SHOW', 'RECEIPT', 'LAUNCH', 'MIGRATE', 'RECOVER', 'CRASH', 'NEWGEN', 'DELETE']);

export interface Node {
  s: ModelState; m: number; w: number; external: number; steps: number;
  trace: Event[]; hides: number; shows: number; crashes: number;
  realHides: number; realShows: number; flipSeq: string; nonFlipExt: number; migrateUsed: boolean;
}

function seedPF(mono = 0): Node {
  return { s: initialState({ cursor: 1000, highWater: 1000, mono, wall: 1000 }), m: mono, w: 1000, external: 0, steps: 0, trace: [], hides: 0, shows: 0, crashes: 0, realHides: 0, realShows: 0, flipSeq: '', nonFlipExt: 0, migrateUsed: false };
}
function seedUnproven(): Node {
  const s = initialState({ cursor: 10000, highWater: 10000, mono: 0, wall: 10000 });
  s.time = { mode: 'UN', anchors: [], gen: 1, fallback: { C: 10000, m: 0 } };
  return { s, m: 0, w: 10000, external: 0, steps: 0, trace: [], hides: 0, shows: 0, crashes: 0, realHides: 0, realShows: 0, flipSeq: '', nonFlipExt: 0, migrateUsed: false };
}
function seedAhead(): Node {
  const s = initialState({ cursor: 10500, highWater: 10500, mono: 0, wall: 10500 });
  s.time = { mode: 'PF', active: { L: 10000, m: 0, w: 10500 }, anchors: [{ gen: 1, L: 10000, m: 0, w: 10500 }], gen: 1 };
  s.advanceLedger = [{ from: 10000, to: 10500, mode: 'WORLD_ONLY' }];
  return { s, m: 0, w: 10500, external: 0, steps: 0, trace: [], hides: 0, shows: 0, crashes: 0, realHides: 0, realShows: 0, flipSeq: '', nonFlipExt: 0, migrateUsed: false };
}

function fifoBusy(s: ModelState): boolean {
  return s.hideQueue > 0 || s.showTasks.length > 0 || s.taskOrder.length > 0 ||
    s.exec !== undefined || s.restore !== undefined || s.pendingTx !== undefined;
}
function adActive(s: ModelState): boolean {
  return !!s.request && ['CREATED', 'SHOWING', 'COMPLETED'].includes(s.request.status);
}

export function candidates(n: Node, allowCrash: boolean): Event[] {
  const { s, m, w } = n;
  const out: Event[] = [];
  const push = (e: Event) => out.push(e);
  push({ k: 'TICK', m: m + 65000, w: w + 65000 });
  if (s.phase === 'RUNNING' && s.persistence === 'READY' && !fifoBusy(s)) {
    push({ k: 'CMD', m: m + 100, w: w + 100 });
    if (!adActive(s)) push({ k: 'BEGIN_AD', m: m + 100, w: w + 100, target: 'SPEED' });
  }
  for (const d of [0, 1000]) push({ k: 'HIDE', m: m + d, w: w + d });
  for (const d of [0, 1000]) push({ k: 'SHOW', m: m + d, w: w + d });
  if (s.request?.status === 'CREATED' && !s.session) push({ k: 'LAUNCH', m: m + 100, w: w + 100 });
  if (s.session && !s.session.settled) {
    push({ k: 'RECEIPT', result: 'COMPLETED', m: m + 100, w: w + 100 });
    push({ k: 'RECEIPT', result: 'FAILED', m: m + 100, w: w + 100 });
    push({ k: 'RECEIPT', result: 'CANCELLED', m: m + 100, w: w + 100 });
  }
  if (!s.exec && s.taskOrder[0]?.kind === 'HIDE') push({ k: 'DEQUEUE_HIDE', m: m + 50, w: w + 50 });
  if (!s.exec && s.taskOrder[0]?.kind === 'SHOW') push({ k: 'DEQUEUE_SHOW', m: m + 50, w: w + 50 });
  if (s.restore && s.restore.step !== 'FINAL_WAIT' && !s.pendingTx) push({ k: 'RESTORE_STEP', m: m + 100, w: w + 100 });
  if (s.pendingFinal) {
    for (const outcome of ['OK', 'UNCERTAIN_APPLIED', 'IO_FAIL', 'UNCERTAIN_NOT_APPLIED'] as const) {
      push({ k: 'FINAL_IO', outcome, m: m + 100, w: w + 100 });
    }
  }
  if (s.pendingTx) {
    for (const outcome of ['OK', 'UNCERTAIN_APPLIED', 'IO_FAIL', 'UNCERTAIN_NOT_APPLIED'] as const) {
      push({ k: 'TX_IO', tx: s.pendingTx.kind, outcome, m: m + 100, w: w + 100 });
    }
  }
  if (s.watchdog) push({ k: 'WATCHDOG', m: s.watchdog.dueMono, w: w + Math.max(0, s.watchdog.dueMono - m) });
  if (s.persistence === 'FROZEN') {
    push({ k: 'RECOVER', recovered: 'VALID', m: m + 100, w: w + 100 });
    push({ k: 'RECOVER', recovered: 'NONE', m: m + 100, w: w + 100 });
  }
  if (s.phase === 'RUNNING' && !fifoBusy(s) && !n.migrateUsed) push({ k: 'MIGRATE', m: m + 100, w: w + 100 });
  if (s.phase === 'RUNNING' && s.persistence === 'READY' && !s.deleted && !fifoBusy(s)) {
    push({ k: 'DELETE', m: m + 100, w: w + 100 });
  }
  if (s.deleted) push({ k: 'NEWGEN', m: m + 1000, w: w + 1000 });
  if (allowCrash) push({ k: 'CRASH', m: m + 100, w: w + 100 });
  return out;
}

/** PC-03: full-fidelity state key (v2). Every field a transition or invariant can
 *  read is included; only bookkeeping that no read site observes is omitted, and
 *  the omission is justified in DEDUP_PROOF (evidence/rework-mr-p1p2/dedup-proof.json).
 *  MR-P2-01: the deep-sample coverage automaton state (external depth, the real
 *  visibility-flip sequence and the non-flip external count) is part of the key,
 *  so two paths with the same business state but different coverage eligibility
 *  are never merged. */
export function stateKeyV2(n: Node): string {
  const s = n.s;
  return JSON.stringify([
    s.cursor, s.highWater, s.visible, s.version, s.lastCompletedShowVersion,
    s.phase, s.persistence, s.storageReason ?? null, s.clockFrozen,
    s.time, // mode/active/suspended/away/full anchors/gen/fallback
    s.notifications, // full history: findNotifications/showNotification scan the whole array
    s.claims,
    s.hideQueue, s.showTasks,
    s.taskOrder, s.exec ?? null, s.pendingTx ?? null, s.txLog,
    s.restore ?? null,
    s.offline ?? null,
    s.tail ?? null,
    s.pendingFinal ?? null,
    s.reports,
    s.request ?? null,
    s.session ?? null,
    s.receipt ?? null,
    s.pendingReceipt ?? null,
    s.watchdog ?? null,
    s.nextSeq, s.nextObjectSeq, s.lastTerminalSeq,
    s.epoch, s.deleted, s.migrateRequested ?? false, s.configVersion, s.rewards, s.quota,
    s.diag,
    s.advanceLedger, // explainAhead walks the full chain (bounded 32 at push site)
    s.basisLedger,   // explanation projection reads the last entry; full for safety
    // node-level continuation budgets and one-shot event allowances
    n.steps, n.crashes, n.migrateUsed,
    // MR-P2-01 coverage automaton (deep-sample eligibility)
    n.external, n.flipSeq, n.nonFlipExt,
    n.m, n.w,
  ]);
}

/** Exported for the executable dedup proof: the exact continuation-budget rule the
 *  enumerator applies to a child node (MR-P2-02). */
export function budgetAllows(n: { external: number; steps: number }, maxExternal: number, maxSteps: number): boolean {
  return !(n.external > maxExternal || n.steps > maxSteps);
}

/** Verbatim copy of the pre-rework key (v1) for before/after comparison evidence. */
export function stateKeyV1(n: Node): string {
  const s = n.s;
  return JSON.stringify([
    s.cursor, s.highWater, s.visible, s.version, s.phase, s.persistence, s.storageReason ?? null,
    s.time.mode, s.time.active ?? null, s.time.suspended ?? null, s.time.away ?? null,
    s.time.anchors.slice(-3), s.time.fallback ?? null,
    s.notifications.slice(-3), s.claims.map(c => [c.version, c.a ?? null, c.consumed, c.outcome ?? null]),
    s.hideQueue, s.showTasks, s.restore ? [s.restore.step, s.restore.synth] : null,
    s.offline ? [s.offline.startedAt, s.offline.target ?? null] : null,
    s.reports.length, s.reports.slice(-2).map(r => [r.startedAt, r.endedAt]),
    s.request ? [s.request.id, s.request.status, s.request.createdAt, s.request.expiresAt, s.request.born, s.request.broken ?? false] : null,
    s.session ? [s.session.requestId, s.session.settled] : null,
    s.pendingReceipt ? JSON.stringify(s.pendingReceipt.mapping) : null,
    s.watchdog ?? null, s.diag, s.configVersion, s.migrateRequested ?? false, s.epoch, s.deleted,
    s.rewards, s.advanceLedger.slice(-6), s.basisLedger.slice(-3).map(b => [b.oldL ?? null, b.newL, b.C]),
    n.m, n.w,
  ]);
}

export interface DeepSample {
  trace: string[];
  external: number;
  flipSeq: string;
  realHides: number;
  realShows: number;
  nonFlipExternal: number;
  steps: number;
}

export interface DedupPairSample {
  oldKey: string;
  newKeyA: string;
  newKeyB: string;
  event: string;
  externalA: number;
  stepsA: number;
  stepsB: number;
}

export interface EnumStats {
  keyVersion: 1 | 2;
  mode: 'bfs' | 'dfs';
  seeds: number;
  generated: number;
  executed: number;
  dedup: number;
  pruned: number;
  rejected: number;
  invariantFailures: number;
  uniqueStates: number;
  maxExternalDepth: number;
  maxSteps: number;
  maxStepsBudget: number;
  elapsedMs: number;
  coverage: Record<string, number>;
  repeatHide: number;
  repeatShow: number;
  realFlips: number;
  deepSample: string[] | null;
  deepSampleDetail: DeepSample | null;
  deepSamples: DeepSample[];
  keySplitSamples: DedupPairSample[];
  keySplitCount: number;
  invariantFailureSample: { trace: string[]; violations: string[] } | null;
  nodeLimitHit: boolean;
}

export function containsFlipPattern(flipSeq: string): boolean {
  // subsequence HIDE, SHOW, HIDE, SHOW over real visibility flips
  let need = 0;
  const pattern = 'HSHS';
  for (const ch of flipSeq) {
    if (ch === pattern[need]) need += 1;
    if (need === pattern.length) return true;
  }
  return false;
}

/** Deep-sample eligibility predicate; the dedup proof (DP-12..14) calls the same
 *  function the enumerator uses, so key-distinct nodes provably differ in coverage. */
export function isDeepEligible(n: { external: number; flipSeq: string; nonFlipExt: number }): boolean {
  return n.external >= 6 && containsFlipPattern(n.flipSeq) && n.nonFlipExt >= 2;
}

export interface EnumOptions {
  keyVersion?: 1 | 2;
  /** Deterministic exploration order. BFS gives breadth/invariant evidence; DFS
   *  (same state key, same budgets, same pruning) reaches the micro-step depth
   *  that BFS width cannot afford. The joint lifecycle interleaving is separately
   *  verified by the IL-01/IL-02 directed traces (TASK-F07-R4 §5.4 allows
   *  provable sub-model decomposition together with joint interleaving checks). */
  mode?: 'bfs' | 'dfs';
  /** Sub-model decomposition: restrict the offered external events. */
  eventMask?: ReadonlySet<string>;
}

export function enumerate(port: 'formal' | 'custom', maxExternal = 7, maxSteps = 24, maxNodes = 400000, options: EnumOptions | 1 | 2 = 2): EnumStats {
  const keyVersion: 1 | 2 = options === 1 || options === 2 ? options : (options.keyVersion ?? 2);
  const mask = typeof options === 'object' ? options.eventMask : undefined;
  const dfs = typeof options === 'object' ? options.mode === 'dfs' : false;
  const started = Date.now();
  const seeds = port === 'formal'
    ? [seedPF(0), seedPF(1000), seedUnproven(), seedAhead()]
    : [seedUnproven(), seedPF(0)];
  const key = keyVersion === 1 ? stateKeyV1 : stateKeyV2;
  const queue: Node[] = [];
  const seen = new Map<string, number>();
  const v1Seen = new Map<string, string>(); // v1 key -> representative v2 key (dedup proof sampling)
  for (const seed of seeds) {
    seen.set(key(seed), 0);
    queue.push(seed);
  }
  const stats: EnumStats = {
    keyVersion, mode: dfs ? 'dfs' : 'bfs', seeds: seeds.length, generated: 0, executed: 0, dedup: 0, pruned: 0, rejected: 0,
    invariantFailures: 0, uniqueStates: seen.size, maxExternalDepth: 0, maxSteps: 0, maxStepsBudget: maxSteps,
    elapsedMs: 0, coverage: {}, repeatHide: 0, repeatShow: 0, realFlips: 0,
    deepSample: null, deepSampleDetail: null, deepSamples: [], keySplitSamples: [], keySplitCount: 0,
    invariantFailureSample: null, nodeLimitHit: false,
  };
  const cover = (tag: string) => { stats.coverage[tag] = (stats.coverage[tag] ?? 0) + 1; };

  while (queue.length > 0) {
    if (stats.executed >= maxNodes) { stats.nodeLimitHit = true; break; }
    const n = dfs ? queue.pop()! : queue.shift()!;
    stats.maxExternalDepth = Math.max(stats.maxExternalDepth, n.external);
    stats.maxSteps = Math.max(stats.maxSteps, n.steps);
    if (n.external >= maxExternal) continue;
    const allowCrash = n.crashes === 0;
    const pending: Node[] = [];
    for (const ev of candidates(n, allowCrash)) {
      if (mask && !mask.has(ev.k)) continue;
      stats.generated += 1;
      const r = step(n.s, ev, CFG, port);
      if (r.rejected) { stats.rejected += 1; continue; }
      const external = EXTERNAL.has(ev.k) ? n.external + 1 : n.external;
      const steps = n.steps + 1;
      if (!budgetAllows({ external, steps }, maxExternal, maxSteps)) { stats.pruned += 1; continue; }
      const violations = checkInvariants(r.s, CFG, n.s);
      if (violations.length > 0) {
        stats.invariantFailures += 1;
        if (!stats.invariantFailureSample) {
          stats.invariantFailureSample = {
            trace: [...n.trace.map(e => e.k), ev.k],
            violations: violations.map(v => `${v.inv}:${v.detail}`),
          };
        }
      }
      const flipped = r.s.visible !== n.s.visible;
      if (ev.k === 'HIDE') { if (flipped) stats.realFlips += 1; else stats.repeatHide += 1; }
      if (ev.k === 'SHOW') { if (flipped) stats.realFlips += 1; else stats.repeatShow += 1; }
      const child: Node = {
        s: r.s, m: Math.max(n.m, ev.k === 'WATCHDOG' ? ev.m : ev.m), w: Math.max(n.w, ev.w),
        external, steps,
        trace: [...n.trace, ev],
        hides: n.hides + (ev.k === 'HIDE' ? 1 : 0),
        shows: n.shows + (ev.k === 'SHOW' ? 1 : 0),
        crashes: n.crashes + (ev.k === 'CRASH' ? 1 : 0),
        realHides: n.realHides + (ev.k === 'HIDE' && flipped ? 1 : 0),
        realShows: n.realShows + (ev.k === 'SHOW' && flipped ? 1 : 0),
        flipSeq: n.flipSeq + (flipped ? (ev.k === 'HIDE' ? 'H' : 'S') : ''),
        nonFlipExt: n.nonFlipExt + (EXTERNAL.has(ev.k) && ev.k !== 'HIDE' && ev.k !== 'SHOW' ? 1 : 0),
        migrateUsed: n.migrateUsed || ev.k === 'MIGRATE',
      };
      stats.maxExternalDepth = Math.max(stats.maxExternalDepth, external);
      stats.maxSteps = Math.max(stats.maxSteps, steps);
      const ck = key(child);
      const best = seen.get(ck);
      if (best !== undefined && best <= external) {
        stats.dedup += 1;
        // PC-03 sampling: the new node is dropped by v2 while v1 would have merged
        // it with a different state (key v1 collision across distinct v2 keys).
        if (keyVersion === 2) {
          const v1k = stateKeyV1(child);
          const rep = v1Seen.get(v1k);
          if (rep !== undefined && rep !== ck && stats.keySplitSamples.length < 12) {
            stats.keySplitCount += 1;
            stats.keySplitSamples.push({ oldKey: v1k, newKeyA: rep, newKeyB: ck, event: ev.k, externalA: external, stepsA: steps, stepsB: steps });
          } else if (rep === undefined) v1Seen.set(v1k, ck);
        }
        continue;
      }
      seen.set(ck, external);
      if (keyVersion === 2) {
        const v1k = stateKeyV1(child);
        const rep = v1Seen.get(v1k);
        if (rep !== undefined && rep !== ck && stats.keySplitSamples.length < 12) {
          stats.keySplitCount += 1;
          stats.keySplitSamples.push({ oldKey: v1k, newKeyA: rep, newKeyB: ck, event: ev.k, externalA: external, stepsA: steps, stepsB: steps });
        } else if (rep === undefined) v1Seen.set(v1k, ck);
      }
      stats.executed += 1;
      // state coverage markers
      if (r.s.persistence === 'FROZEN' && r.s.storageReason === 'MIGRATION_FAILED') cover('MIGRATION_FAILED');
      if (r.s.diag.includes('MIGRATION_DEFERRED')) cover('MIGRATION_DEFERRED');
      if (r.s.diag.includes('MIGRATED')) cover('MIGRATED');
      if (r.s.diag.includes('HIDE_SAMPLE_UNPROVEN')) cover('HIDE_SAMPLE_UNPROVEN');
      if (r.s.diag.includes('COLD_START')) cover('COLD_START');
      if (r.s.diag.includes('EXACT_ALIGN_BIRTH')) cover('EXACT_ALIGN_BIRTH');
      if (r.s.claims.some(c => c.outcome === 'ZERO')) cover('ZERO_SKIP');
      if (r.s.claims.some(c => c.outcome === 'OWNED')) cover('OWNED');
      if (r.s.request?.status === 'FAILED' && r.s.request.failureCode === 'AD_EXPIRED') cover('AD_EXPIRED');
      if (r.s.request?.status === 'FAILED' && r.s.request.failureCode === 'AD_ABANDONED') cover('AD_ABANDONED');
      if (r.s.request?.status === 'FAILED' && r.s.request.failureCode === 'AD_TIME_UNVERIFIED') cover('AD_TIME_UNVERIFIED');
      if (r.s.request?.status === 'REWARDED') cover('REWARDED');
      if (r.s.reports.length > 0) cover('REPORT');
      if (r.s.offline) cover('OFFLINE_OPEN');
      if (r.s.tail) cover('RECOVERY_TAIL');
      if (r.s.pendingFinal) cover('FINAL_PENDING');
      if (r.s.claims.some(c => c.outcome === 'TAIL')) cover('TAIL_CLAIM');
      if (r.s.phase === 'ERROR' && r.s.clockFrozen) cover('CLOCK_ERROR');
      if (r.s.diag.includes('AHEAD_UNEXPLAINED')) cover('AHEAD_UNEXPLAINED');
      if (r.s.deleted) cover('DELETED');
      if (r.s.time.mode === 'UN') cover('UNPROVEN');
      if (r.s.time.mode === 'PF') cover('PF');
      if (r.s.time.mode === 'BA') cover('BA');
      // PC-02 deep sample: real interleaving only (repeats do not qualify)
      if (isDeepEligible(child) && stats.deepSamples.length < 3) {
        const detail: DeepSample = {
          trace: child.trace.map(e => formatEvent(e)),
          external, flipSeq: child.flipSeq,
          realHides: child.realHides, realShows: child.realShows,
          nonFlipExternal: child.nonFlipExt, steps: child.steps,
        };
        stats.deepSamples.push(detail);
        if (!stats.deepSample) stats.deepSample = detail.trace;
        if (!stats.deepSampleDetail) stats.deepSampleDetail = detail;
      }
      pending.push(child);
    }
    if (dfs) for (let i = pending.length - 1; i >= 0; i -= 1) queue.push(pending[i]!);
    else queue.push(...pending);
  }
  stats.uniqueStates = seen.size;
  stats.elapsedMs = Date.now() - started;
  return stats;
}

function formatEvent(e: Event): string {
  switch (e.k) {
    case 'TICK': case 'CMD': return `${e.k}(${e.m})`;
    case 'HIDE': case 'SHOW': return `${e.k}(${e.m})`;
    case 'BEGIN_AD': return `BEGIN_AD(${e.m},${e.target})`;
    case 'RECEIPT': return `RECEIPT(${e.result})`;
    case 'LAUNCH': return 'LAUNCH';
    case 'RESTORE_STEP': return 'RESTORE_STEP';
    case 'FINAL_IO': return `FINAL_IO(${e.outcome})`;
    case 'DEQUEUE_HIDE': return 'DEQ_H';
    case 'DEQUEUE_SHOW': return 'DEQ_S';
    case 'WATCHDOG': return 'WATCHDOG';
    case 'MIGRATE': return 'MIGRATE';
    case 'RECOVER': return `RECOVER(${e.recovered})`;
    case 'CRASH': return 'CRASH';
    case 'NEWGEN': return 'NEWGEN';
    case 'DELETE': return 'DELETE';
    default: return String((e as { k: string }).k);
  }
}
