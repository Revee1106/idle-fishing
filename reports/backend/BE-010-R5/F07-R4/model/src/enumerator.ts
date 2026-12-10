// Deterministic bounded breadth-first enumeration over the R4 candidate model.
// External events are counted toward the depth bound; internal micro steps
// (queue dequeue, restore sub-steps, watchdog fire) are explicit but do not
// consume external depth. Duplicate states keep only the shortest external path.
import {
  initialState, DEFAULT_CONFIG, type Config, type Event, type ModelState,
} from './types.ts';
import { step } from './r4-model.ts';
import { checkInvariants } from './invariants.ts';

const CFG: Config = { ...DEFAULT_CONFIG };
const EXTERNAL = new Set(['TICK', 'CMD', 'BEGIN_AD', 'HIDE', 'SHOW', 'RECEIPT', 'LAUNCH', 'MIGRATE', 'RECOVER', 'CRASH']);

interface Node {
  s: ModelState; m: number; w: number; external: number; steps: number;
  trace: Event[]; hides: number; shows: number; crashes: number;
}

function seedPF(mono = 0): Node {
  return { s: initialState({ cursor: 1000, highWater: 1000, mono, wall: 1000 }), m: mono, w: 1000, external: 0, steps: 0, trace: [], hides: 0, shows: 0, crashes: 0 };
}
function seedUnproven(): Node {
  const s = initialState({ cursor: 10000, highWater: 10000, mono: 0, wall: 10000 });
  s.time = { mode: 'UN', anchors: [], gen: 1, fallback: { C: 10000, m: 0 } };
  return { s, m: 0, w: 10000, external: 0, steps: 0, trace: [], hides: 0, shows: 0, crashes: 0 };
}
function seedAhead(): Node {
  const s = initialState({ cursor: 10500, highWater: 10500, mono: 0, wall: 10500 });
  s.time = { mode: 'PF', active: { L: 10000, m: 0, w: 10500 }, anchors: [{ gen: 1, L: 10000, m: 0, w: 10500 }], gen: 1 };
  s.advanceLedger = [{ from: 10000, to: 10500, mode: 'WORLD_ONLY' }];
  return { s, m: 0, w: 10500, external: 0, steps: 0, trace: [], hides: 0, shows: 0, crashes: 0 };
}

function fifoBusy(s: ModelState): boolean {
  return s.hideQueue > 0 || s.showTasks.length > 0 || s.restore !== undefined;
}
function adActive(s: ModelState): boolean {
  return !!s.request && ['CREATED', 'SHOWING', 'COMPLETED'].includes(s.request.status);
}

function candidates(n: Node, allowCrash: boolean): Event[] {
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
  }
  if (s.hideQueue > 0) push({ k: 'DEQUEUE_HIDE', m: m + 50, w: w + 50 });
  if (s.showTasks.length > 0) push({ k: 'DEQUEUE_SHOW', m: m + 50, w: w + 50 });
  if (s.restore) push({ k: 'RESTORE_STEP', m: m + 100, w: w + 100 });
  if (s.watchdog) push({ k: 'WATCHDOG', m: s.watchdog.dueMono, w: w + Math.max(0, s.watchdog.dueMono - m) });
  if (s.persistence === 'FROZEN') push({ k: 'RECOVER', recovered: 'VALID', m: m + 100, w: w + 100 });
  if (s.phase === 'RUNNING' && !fifoBusy(s) && !n.trace.some(e => e.k === 'MIGRATE')) push({ k: 'MIGRATE', m: m + 100, w: w + 100 });
  if (allowCrash) push({ k: 'CRASH', m: m + 100, w: w + 100 });
  return out;
}

function stateKey(n: Node): string {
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

export interface EnumStats {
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
  elapsedMs: number;
  coverage: Record<string, number>;
  deepSample: string[] | null;
  invariantFailureSample: { trace: string[]; violations: string[] } | null;
  nodeLimitHit: boolean;
}

export function enumerate(port: 'formal' | 'custom', maxExternal = 7, maxSteps = 18, maxNodes = 60000): EnumStats {
  const started = Date.now();
  const seeds = port === 'formal'
    ? [seedPF(0), seedPF(1000), seedUnproven(), seedAhead()]
    : [seedUnproven(), seedPF(0)];
  const queue: Node[] = [];
  const seen = new Map<string, number>();
  for (const seed of seeds) {
    seen.set(stateKey(seed), 0);
    queue.push(seed);
  }
  const stats: EnumStats = {
    seeds: seeds.length, generated: 0, executed: 0, dedup: 0, pruned: 0, rejected: 0,
    invariantFailures: 0, uniqueStates: seen.size, maxExternalDepth: 0, maxSteps: 0,
    elapsedMs: 0, coverage: {}, deepSample: null, invariantFailureSample: null, nodeLimitHit: false,
  };
  const cover = (tag: string) => { stats.coverage[tag] = (stats.coverage[tag] ?? 0) + 1; };

  while (queue.length > 0) {
    if (stats.executed >= maxNodes) { stats.nodeLimitHit = true; break; }
    const n = queue.shift()!;
    stats.maxExternalDepth = Math.max(stats.maxExternalDepth, n.external);
    stats.maxSteps = Math.max(stats.maxSteps, n.steps);
    if (n.external >= maxExternal) continue;
    const allowCrash = n.crashes === 0;
    for (const ev of candidates(n, allowCrash)) {
      stats.generated += 1;
      const r = step(n.s, ev, CFG, port);
      if (r.rejected) { stats.rejected += 1; continue; }
      const external = EXTERNAL.has(ev.k) ? n.external + 1 : n.external;
      const steps = n.steps + 1;
      if (external > maxExternal || steps > maxSteps) { stats.pruned += 1; continue; }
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
      const child: Node = {
        s: r.s, m: Math.max(n.m, ev.k === 'WATCHDOG' ? ev.m : ev.m), w: Math.max(n.w, ev.w),
        external, steps,
        trace: [...n.trace, ev],
        hides: n.hides + (ev.k === 'HIDE' ? 1 : 0),
        shows: n.shows + (ev.k === 'SHOW' ? 1 : 0),
        crashes: n.crashes + (ev.k === 'CRASH' ? 1 : 0),
      };
      stats.maxExternalDepth = Math.max(stats.maxExternalDepth, external);
      stats.maxSteps = Math.max(stats.maxSteps, steps);
      const ck = stateKey(child);
      const best = seen.get(ck);
      if (best !== undefined && best <= external) { stats.dedup += 1; continue; }
      seen.set(ck, external);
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
      if (r.s.phase === 'ERROR' && r.s.clockFrozen) cover('CLOCK_ERROR');
      if (r.s.diag.includes('AHEAD_UNEXPLAINED')) cover('AHEAD_UNEXPLAINED');
      if (r.s.deleted) cover('DELETED');
      if (r.s.time.mode === 'UN') cover('UNPROVEN');
      if (r.s.time.mode === 'PF') cover('PF');
      if (r.s.time.mode === 'BA') cover('BA');
      if (!stats.deepSample && child.external >= 6 && child.hides + child.shows >= 4) {
        stats.deepSample = child.trace.map(e => {
          switch (e.k) {
            case 'TICK': case 'CMD': return `${e.k}(${e.m})`;
            case 'HIDE': case 'SHOW': return `${e.k}(${e.m})`;
            case 'BEGIN_AD': return `BEGIN_AD(${e.m})`;
            case 'RECEIPT': return `RECEIPT(${e.result})`;
            case 'LAUNCH': return 'LAUNCH';
            case 'RESTORE_STEP': return 'RESTORE_STEP';
            case 'DEQUEUE_HIDE': return 'DEQ_H';
            case 'DEQUEUE_SHOW': return 'DEQ_S';
            case 'WATCHDOG': return 'WATCHDOG';
            case 'MIGRATE': return 'MIGRATE';
            case 'RECOVER': return 'RECOVER';
            case 'CRASH': return 'CRASH';
            default: return String((e as { k: string }).k);
          }
        });
      }
      queue.push(child);
    }
  }
  stats.uniqueStates = seen.size;
  stats.elapsedMs = Date.now() - started;
  return stats;
}
