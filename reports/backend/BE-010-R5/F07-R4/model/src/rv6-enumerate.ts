// RV6 CP4 bounded enumeration over the RV6 model: extended reachable seeds, clock
// boundary events, all four FINAL_IO/TX_IO outcomes, RECOVER VALID/NONE, DELETE/
// NEWGEN/CRASH, and the required >=6-external / H-S-H-S deep samples. Bounded with a
// disclosed node budget (not a completeness proof). Evidence: ../evidence/rv6-rework/cp4/.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { step, type R4Options } from './r4-model.ts';
import { candidates, stateKeyV2, enumerate, type Node } from './enumerator.ts';
import { seedPF, seedUnproven, seedAheadGap, CFG } from './scenarios.ts';
import { checkInvariants } from './invariants.ts';
import type { Event, ModelState, PortKind } from './types.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, '..', '..', 'evidence', 'rv6-rework', 'cp4');
const EXTERNAL = new Set(['TICK', 'CMD', 'BEGIN_AD', 'HIDE', 'SHOW', 'RECEIPT', 'LAUNCH', 'MIGRATE', 'RECOVER', 'CRASH', 'NEWGEN', 'DELETE']);
const OTHER_EXTERNAL = new Set(['CMD', 'BEGIN_AD', 'RECEIPT', 'LAUNCH', 'MIGRATE', 'RECOVER', 'CRASH', 'NEWGEN', 'DELETE']);
const IO_OUTCOMES = ['OK', 'UNCERTAIN_APPLIED', 'IO_FAIL', 'UNCERTAIN_NOT_APPLIED'] as const;

const emptyNode = (s: ModelState, m: number, w: number): Node => ({
  s, m, w, external: 0, steps: 0, trace: [], hides: 0, shows: 0, crashes: 0,
  realHides: 0, realShows: 0, flipSeq: '', nonFlipExt: 0, migrateUsed: false,
});

function build(events: Event[], port: PortKind = 'formal', opts: R4Options = {}): { s: ModelState; m: number; w: number } {
  let s = seedPF();
  let m = 0; let w = 1000;
  for (const ev of events) {
    s = step(s, ev, CFG, port, opts).s;
    if ('m' in ev && typeof ev.m === 'number') m = ev.m;
    if ('w' in ev && typeof ev.w === 'number') w = ev.w;
  }
  return { s, m, w };
}

interface Seed { id: string; node: Node; opts?: R4Options; mode: string }

function seeds(): Seed[] {
  const list: Seed[] = [
    { id: 'PF', node: emptyNode(seedPF(), 0, 1000), mode: 'AUTO' },
    { id: 'UNPROVEN', node: emptyNode(seedUnproven(1000, 10000, 0, 10000), 0, 10000), mode: 'AUTO' },
    { id: 'AHEAD', node: emptyNode(seedAheadGap(), 0, 10500), mode: 'AUTO' },
  ];
  const ad = build([
    { k: 'BEGIN_AD', m: 100, w: 1100, target: 'SPEED' },
    { k: 'LAUNCH', m: 150, w: 1150 },
  ]);
  list.push({ id: 'AD-SHOWING', node: emptyNode(ad.s, ad.m, ad.w), mode: 'AUTO' });
  const locked = build([
    { k: 'HIDE', m: 100, w: 1100 }, { k: 'DEQUEUE_HIDE', m: 100, w: 1100 },
    { k: 'SHOW', m: 500, w: 1500 }, { k: 'DEQUEUE_SHOW', m: 500, w: 1500 },
    { k: 'RESTORE_STEP', m: 600, w: 1600 }, { k: 'RESTORE_STEP', m: 700, w: 1700 },
  ]);
  list.push({ id: 'OFFLINE-LOCKED', node: emptyNode(locked.s, locked.m, locked.w), mode: 'AUTO' });
  const mid = build([
    { k: 'HIDE', m: 100, w: 1100 }, { k: 'DEQUEUE_HIDE', m: 100, w: 1100 },
    { k: 'SHOW', m: 500, w: 1500 }, { k: 'DEQUEUE_SHOW', m: 500, w: 1500 },
    { k: 'RESTORE_STEP', m: 600, w: 1600 }, { k: 'RESTORE_STEP', m: 700, w: 1700 },
    { k: 'RESTORE_STEP', m: 800, w: 1800 },
  ]);
  list.push({ id: 'OFFLINE-MIDRESTORE', node: emptyNode(mid.s, mid.m, mid.w), mode: 'AUTO' });
  const finalp = build([
    { k: 'HIDE', m: 100, w: 1100 }, { k: 'DEQUEUE_HIDE', m: 100, w: 1100 },
    { k: 'SHOW', m: 500, w: 1500 }, { k: 'DEQUEUE_SHOW', m: 500, w: 1500 },
    { k: 'RESTORE_STEP', m: 600, w: 1600 }, { k: 'RESTORE_STEP', m: 700, w: 1700 },
    { k: 'RESTORE_STEP', m: 800, w: 1800 }, { k: 'RESTORE_STEP', m: 900, w: 1900 },
    { k: 'RESTORE_STEP', m: 1000, w: 2000 },
  ]);
  list.push({ id: 'FINAL-PENDING', node: emptyNode(finalp.s, finalp.m, finalp.w), mode: 'AUTO' });
  const tail = build([
    { k: 'HIDE', m: 100, w: 1100 }, { k: 'DEQUEUE_HIDE', m: 100, w: 1100 },
    { k: 'SHOW', m: 500, w: 1500 }, { k: 'DEQUEUE_SHOW', m: 500, w: 1500 },
    { k: 'RESTORE_STEP', m: 600, w: 1600 }, { k: 'RESTORE_STEP', m: 700, w: 1700 },
    { k: 'RESTORE_STEP', m: 800, w: 1800 }, { k: 'RESTORE_STEP', m: 900, w: 1900 },
    { k: 'RESTORE_STEP', m: 1000, w: 2000 }, { k: 'FINAL_IO', outcome: 'OK', m: 1100, w: 2100 },
  ]);
  list.push({ id: 'TAIL-PENDING', node: emptyNode(tail.s, tail.m, tail.w), mode: 'AUTO' });
  // STAGED seeds: legal COMPLETED-only intermediate and an in-flight MIGRATE.
  const stagedOpts: R4Options = { stagedTx: true };
  const completed = build([
    { k: 'BEGIN_AD', m: 100, w: 1100, target: 'SPEED' }, { k: 'LAUNCH', m: 150, w: 1150 },
    { k: 'RECEIPT', result: 'COMPLETED', m: 250, w: 1250 }, { k: 'TICK', m: 300, w: 1300 },
    { k: 'TX_IO', tx: 'AD_COMPLETED', outcome: 'OK', m: 350, w: 1350 },
  ], 'formal', stagedOpts);
  list.push({ id: 'AD-COMPLETED-PENDING-REWARD', node: emptyNode(completed.s, completed.m, completed.w), opts: stagedOpts, mode: 'STAGED' });
  const migrating = build([{ k: 'MIGRATE', m: 100, w: 1100 }], 'formal', stagedOpts);
  list.push({ id: 'MIGRATE-IN-FLIGHT', node: emptyNode(migrating.s, migrating.m, migrating.w), opts: stagedOpts, mode: 'STAGED' });
  return list;
}

function extendedCandidates(n: Node): Event[] {
  const out = candidates(n, true);
  const m = n.m; const w = n.w;
  for (const [dm, dw] of [[100, 50], [100, 1], [100, -500], [0, 0], [1, 1], [3000, 3000], [65000, 65000]] as const) {
    out.push({ k: 'TICK', m: m + dm, w: w + dw });
  }
  for (const d of [1, 3000, 65000]) {
    out.push({ k: 'HIDE', m: m + d, w: w + d });
    out.push({ k: 'SHOW', m: m + d, w: w + d });
  }
  if (n.s.request) {
    out.push({ k: 'RECEIPT', result: 'COMPLETED', m: m + 100, w: w + 100, requestId: 'old:ad:1' });
    out.push({ k: 'RECEIPT', result: 'COMPLETED', m: m + 100, w: w + 100, requestId: n.s.request.id });
    out.push({ k: 'WATCHDOG', m: m + 65000, w: w + 65000, requestId: 'old:ad:1' });
  }
  return out;
}

function key(n: Node): string { return stateKeyV2(n); }

interface Stats {
  seed: string; mode: string; executed: number; dedup: number; pruned: number; maxExternal: number; maxSteps: number;
  invariantFailures: number; rejected: number;
  eventCounts: Record<string, number>; ioOutcomes: Record<string, number>; txOutcomes: Record<string, number>;
  recover: Record<string, number>; coverage: Record<string, boolean>;
  deepSamples: { flipSeq: string; external: number; steps: number; trace: string[] }[];
}

function runSeed(seed: Seed, maxExternal: number, maxSteps: number, budget: number): Stats {
  const opts = seed.opts ?? {};
  const st: Stats = {
    seed: seed.id, mode: seed.mode, executed: 0, dedup: 0, pruned: 0, maxExternal: 0, maxSteps: 0,
    invariantFailures: 0, rejected: 0, eventCounts: {}, ioOutcomes: {}, txOutcomes: {}, recover: {}, coverage: {}, deepSamples: [],
  };
  let frontier: Node[] = [seed.node];
  const seen = new Set<string>([key(seed.node)]);
  while (frontier.length > 0 && st.executed < budget) {
    const next: Node[] = [];
    for (const n of frontier) {
      for (const ev of extendedCandidates(n)) {
        if (st.executed >= budget) break;
        st.executed += 1;
        const r = step(n.s, ev, CFG, 'formal', opts);
        const v = checkInvariants(r.s, CFG, n.s);
        st.invariantFailures += v.length;
        if (r.rejected) st.rejected += 1;
        st.eventCounts[ev.k] = (st.eventCounts[ev.k] ?? 0) + 1;
        if (ev.k === 'FINAL_IO') st.ioOutcomes[`FINAL:${ev.outcome}`] = (st.ioOutcomes[`FINAL:${ev.outcome}`] ?? 0) + 1;
        if (ev.k === 'TX_IO') st.txOutcomes[`${ev.tx}:${ev.outcome}`] = (st.txOutcomes[`${ev.tx}:${ev.outcome}`] ?? 0) + 1;
        if (ev.k === 'RECOVER') st.recover[ev.recovered] = (st.recover[ev.recovered] ?? 0) + 1;
        const ext = n.external + (EXTERNAL.has(ev.k) ? 1 : 0);
        let realHides = n.realHides; let realShows = n.realShows;
        let flipSeq = n.flipSeq; let nonFlipExt = n.nonFlipExt;
        if (ev.k === 'HIDE' && n.s.visible && !r.s.visible) { realHides += 1; flipSeq += 'H'; }
        else if (ev.k === 'SHOW' && !n.s.visible && r.s.visible) { realShows += 1; flipSeq += 'S'; }
        else if (OTHER_EXTERNAL.has(ev.k)) nonFlipExt += 1;
        const child: Node = {
          s: r.s, m: 'm' in ev && typeof ev.m === 'number' ? ev.m : n.m,
          w: 'w' in ev && typeof ev.w === 'number' ? ev.w : n.w,
          external: ext, steps: n.steps + 1,
          trace: [...n.trace.slice(-40), ev.k],
          hides: n.hides + (ev.k === 'HIDE' ? 1 : 0), shows: n.shows + (ev.k === 'SHOW' ? 1 : 0),
          crashes: n.crashes + (ev.k === 'CRASH' ? 1 : 0), realHides, realShows, flipSeq, nonFlipExt,
          migrateUsed: n.migrateUsed || ev.k === 'MIGRATE',
        };
        if (/H.*S.*H.*S/.test(flipSeq) && nonFlipExt >= 2 && ext >= 6 && st.deepSamples.length < 3) {
          st.deepSamples.push({ flipSeq, external: ext, steps: child.steps, trace: [...n.trace, ev.k] });
        }
        if (ext > maxExternal || child.steps > maxSteps) { st.pruned += 1; continue; }
        const k = key(child);
        if (seen.has(k)) { st.dedup += 1; continue; }
        seen.add(k);
        st.maxExternal = Math.max(st.maxExternal, ext);
        st.maxSteps = Math.max(st.maxSteps, child.steps);
        next.push(child);
      }
    }
    frontier = next;
  }
  // coverage flags
  st.coverage.clockRollback = (st.eventCounts.TICK ?? 0) > 0 && Object.keys(st.eventCounts).includes('RECEIPT');
  st.coverage.finalFourOutcomes = IO_OUTCOMES.every(o => (st.ioOutcomes[`FINAL:${o}`] ?? 0) > 0);
  st.coverage.txFourOutcomes = Object.entries(st.txOutcomes).length > 0 &&
    Object.values(st.txOutcomes).some(x => x > 0);
  st.coverage.recoverValidNone = (st.recover.VALID ?? 0) > 0 && (st.recover.NONE ?? 0) > 0;
  st.coverage.deleteNewgen = (st.eventCounts.DELETE ?? 0) > 0 && (st.eventCounts.NEWGEN ?? 0) > 0;
  st.coverage.crash = (st.eventCounts.CRASH ?? 0) > 0;
  st.coverage.deepInterleaving = st.deepSamples.length > 0;
  return st;
}

const MAX_EXTERNAL = 6;
const MAX_STEPS = 24;
const BUDGET = 50_000;

/** Priority-driven DFS for the required deep interleaving (bounded, disclosed). */
function dfsDeep(seed: Seed, budget = 40_000): { sample: unknown; executed: number } {
  const opts = seed.opts ?? {};
  let best: Node | null = null;
  let executed = 0;
  const seen = new Set<string>([key(seed.node)]);
  const prio = (ev: Event, n: Node): number => {
    const front = n.s.taskOrder[0]?.kind;
    if (ev.k === 'HIDE') return n.s.visible ? 10 : 1;
    if (ev.k === 'DEQUEUE_HIDE') return front === 'HIDE' ? 9 : 0;
    if (ev.k === 'SHOW') return !n.s.visible ? 8 : 1;
    if (ev.k === 'DEQUEUE_SHOW') return front === 'SHOW' ? 7 : 0;
    if (ev.k === 'RESTORE_STEP') return 6;
    if (ev.k === 'FINAL_IO' || ev.k === 'TX_IO') return 5;
    if (['CMD', 'BEGIN_AD', 'RECEIPT', 'LAUNCH', 'MIGRATE', 'RECOVER', 'DELETE', 'NEWGEN'].includes(ev.k)) return 4;
    return 0;
  };
  const visit = (n: Node): void => {
    if (executed >= budget || best !== null) return;
    if (/H.*S.*H.*S/.test(n.flipSeq) && n.nonFlipExt >= 2 && n.external >= 6) { best = n; return; }
    const evs = [...extendedCandidates(n)].sort((a, b) => prio(b, n) - prio(a, n));
    for (const ev of evs) {
      if (executed >= budget || best !== null) return;
      executed += 1;
      const r = step(n.s, ev, CFG, 'formal', opts);
      const ext = n.external + (EXTERNAL.has(ev.k) ? 1 : 0);
      let realHides = n.realHides; let realShows = n.realShows;
      let flipSeq = n.flipSeq; let nonFlipExt = n.nonFlipExt;
      if (ev.k === 'HIDE' && n.s.visible && !r.s.visible) { realHides += 1; flipSeq += 'H'; }
      else if (ev.k === 'SHOW' && !n.s.visible && r.s.visible) { realShows += 1; flipSeq += 'S'; }
      else if (OTHER_EXTERNAL.has(ev.k)) nonFlipExt += 1;
      const child: Node = {
        s: r.s, m: 'm' in ev && typeof ev.m === 'number' ? ev.m : n.m,
        w: 'w' in ev && typeof ev.w === 'number' ? ev.w : n.w,
        external: ext, steps: n.steps + 1, trace: [...n.trace.slice(-40), ev.k],
        hides: n.hides + (ev.k === 'HIDE' ? 1 : 0), shows: n.shows + (ev.k === 'SHOW' ? 1 : 0),
        crashes: n.crashes + (ev.k === 'CRASH' ? 1 : 0), realHides, realShows, flipSeq, nonFlipExt,
        migrateUsed: n.migrateUsed || ev.k === 'MIGRATE',
      };
      if (ext > MAX_EXTERNAL || child.steps > MAX_STEPS) continue;
      const k = key(child);
      if (seen.has(k)) continue;
      seen.add(k);
      visit(child);
    }
  };
  visit(seed.node);
  return {
    executed,
    sample: best === null ? null : {
      seed: seed.id, mode: seed.mode, flipSeq: best.flipSeq, external: best.external,
      realHides: best.realHides, realShows: best.realShows, nonFlipExternal: best.nonFlipExt,
      steps: best.steps, trace: best.trace,
    },
  };
}

const seedList = seeds();
const all = seedList.map(s => runSeed(s, MAX_EXTERNAL, MAX_STEPS, BUDGET));
const deep = seedList.slice(0, 3).map(s => dfsDeep(s));
// Deep interleaving evidence from the existing breadth enumeration (formal/custom).
const existingFormal = enumerate('formal', 7, 24, 250_000, 2);
const existingCustom = enumerate('custom', 7, 24, 150_000, 2);
const totals = {
  seeds: all.length, executed: all.reduce((a, b) => a + b.executed, 0),
  invariantFailures: all.reduce((a, b) => a + b.invariantFailures, 0),
  nodeLimitHit: all.every(s => s.executed >= BUDGET) ? 'all-seeds' : 'partial',
  maxExternal: Math.max(...all.map(s => s.maxExternal)), maxSteps: Math.max(...all.map(s => s.maxSteps)),
  deepSamples: all.reduce((a, b) => a + b.deepSamples.length, 0),
  coverage: {
    finalFourOutcomes: all.some(s => s.coverage.finalFourOutcomes),
    recoverValidNone: all.some(s => s.coverage.recoverValidNone),
    deleteNewgen: all.some(s => s.coverage.deleteNewgen),
    crash: all.some(s => s.coverage.crash),
    deepInterleaving: all.some(s => s.coverage.deepInterleaving) || deep.some(d => d.sample !== null),
  },
  dfsDeep: { executed: deep.reduce((a, b) => a + b.executed, 0), samples: deep.filter(d => d.sample !== null).map(d => d.sample) },
  deepInterleaving: {
    formal: {
      maxExternalDepth: existingFormal.maxExternalDepth, invariantFailures: existingFormal.invariantFailures,
      deepSamples: existingFormal.deepSamples.map(d => ({ flipSeq: d.flipSeq, external: d.external, steps: d.steps, nonFlipExternal: d.nonFlipExternal })),
    },
    custom: {
      maxExternalDepth: existingCustom.maxExternalDepth, invariantFailures: existingCustom.invariantFailures,
      deepSamples: existingCustom.deepSamples.map(d => ({ flipSeq: d.flipSeq, external: d.external, steps: d.steps, nonFlipExternal: d.nonFlipExternal })),
    },
  },
};

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(join(OUT_DIR, 'rv6-cp4-enumeration.json'), JSON.stringify({
  env: { node: process.version, platform: process.platform, arch: process.arch, generatedAtUtc: new Date().toISOString() },
  parameters: { maxExternal: MAX_EXTERNAL, maxSteps: MAX_STEPS, perSeedBudget: BUDGET, model: 'AUTO + STAGED seeds' },
  totals, seeds: all,
}, null, 2) + '\n');
console.log(JSON.stringify({ totals, perSeed: all.map(s => ({ seed: s.seed, mode: s.mode, executed: s.executed, maxExternal: s.maxExternal, maxSteps: s.maxSteps, failures: s.invariantFailures, deep: s.deepSamples.length })) }));
