// Time/behavior boundary matrix (TASK-F07-R4 §5.4 key points). Each case is a
// deterministic event script with an expected outcome derived from the design
// constants (tol/timeout/allowance), not from the transition internals.
import {
  DEFAULT_CONFIG, initialState,
  type Event, type ModelState,
} from './types.ts';
import { step } from './r4-model.ts';
import { seedPF, seedUnproven, restoreSteps } from './scenarios.ts';

const CFG = { ...DEFAULT_CONFIG };

export interface BoundaryCaseResult {
  id: string;
  name: string;
  expect: string;
  actual: string;
  pass: boolean;
  events: string;
}

function run(seed: ModelState, events: Event[], port: 'formal' | 'custom'): ModelState {
  let s = seed;
  for (const ev of events) s = step(s, ev, CFG, port).s;
  return s;
}

function runTrace(seed: ModelState, events: Event[], port: 'formal' | 'custom'): { final: ModelState; rejected: (string | undefined)[] } {
  let s = seed;
  const rejected: (string | undefined)[] = [];
  for (const ev of events) {
    const r = step(s, ev, CFG, port);
    rejected.push(r.rejected);
    s = r.s;
  }
  return { final: s, rejected };
}

const ev = {
  tick: (m: number, w: number): Event => ({ k: 'TICK', m, w }),
  hide: (m: number, w: number): Event => ({ k: 'HIDE', m, w }),
  show: (m: number, w: number): Event => ({ k: 'SHOW', m, w }),
  deqH: (m: number, w: number): Event => ({ k: 'DEQUEUE_HIDE', m, w }),
  deqS: (m: number, w: number): Event => ({ k: 'DEQUEUE_SHOW', m, w }),
  begin: (m: number, w: number): Event => ({ k: 'BEGIN_AD', m, w, target: 'SPEED' }),
  launch: (m: number, w: number): Event => ({ k: 'LAUNCH', m, w }),
  receipt: (m: number, w: number): Event => ({ k: 'RECEIPT', result: 'COMPLETED', m, w }),
  watchdog: (m: number, w: number): Event => ({ k: 'WATCHDOG', m, w }),
};

export function runBoundary(): BoundaryCaseResult[] {
  const out: BoundaryCaseResult[] = [];
  const push = (r: BoundaryCaseResult) => out.push(r);

  // BND-01: online gate H-w <= tol (business advance is not blocked beyond this)
  {
    const seed = () => initialState({ cursor: 5000, highWater: 5000, mono: 1000, wall: 5000 });
    const t1 = runTrace(seed(), [ev.tick(2000, 3000)], 'formal'); // H-w = 2000 = tol
    push({ id: 'BND-01a', name: 'online gate H-w=tol ms accepted', expect: 'accepted', actual: t1.rejected[0] ?? 'accepted', pass: t1.rejected[0] === undefined, events: 'TICK(2000,3000) H=5000 tol=2000' });
    const t2 = runTrace(seed(), [ev.tick(2000, 2999)], 'formal'); // H-w = 2001 = tol+1
    push({ id: 'BND-01b', name: 'online gate H-w=tol+1 rejected CLOCK_ERROR', expect: 'CLOCK_ERROR', actual: t2.rejected[0] ?? 'accepted', pass: t2.rejected[0] === 'CLOCK_ERROR', events: 'TICK(2000,2999) H=5000 tol=2000' });
    const t3 = runTrace(seed(), [ev.tick(2000, 5000)], 'formal'); // H-w = 0
    push({ id: 'BND-01c', name: 'online gate H-w=0 accepted', expect: 'accepted', actual: t3.rejected[0] ?? 'accepted', pass: t3.rejected[0] === undefined, events: 'TICK(2000,5000)' });
  }

  // BND-02: formal recovery gate is strict w >= highWater (zero rollback)
  {
    const mk = () => {
      const s = seedPF();
      return run(s, [ev.hide(100, 1100), ev.deqH(100, 1100), ev.show(500, 1500), ev.deqS(500, 1500)], 'formal'); // highWater=1100, restore START
    };
    const a = run(mk(), [{ k: 'RESTORE_STEP', m: 600, w: 1099 }], 'formal'); // H-1
    push({ id: 'BND-02a', name: 'recovery gate w=H-1 freezes (strict wall>=highWater)', expect: 'ERROR+clockFrozen', actual: `${a.phase}${a.clockFrozen ? '+frozen' : ''}`, pass: a.phase === 'ERROR' && a.clockFrozen, events: 'RESTORE_STEP(600,1099) H=1100' });
    const b = run(mk(), [{ k: 'RESTORE_STEP', m: 600, w: 1100 }], 'formal'); // H
    push({ id: 'BND-02b', name: 'recovery gate w=H accepted', expect: 'not ERROR', actual: b.phase, pass: b.phase !== 'ERROR' && !b.clockFrozen, events: 'RESTORE_STEP(600,1100)' });
    const c = run(mk(), [{ k: 'RESTORE_STEP', m: 600, w: 1101 }], 'formal'); // H+1
    push({ id: 'BND-02c', name: 'recovery gate w=H+1 accepted', expect: 'not ERROR', actual: c.phase, pass: c.phase !== 'ERROR' && !c.clockFrozen, events: 'RESTORE_STEP(600,1101)' });
  }

  // BND-03: ad window edges expiresAt-1 / expiresAt / expiresAt+1 (custom exact alignment)
  {
    const base = () => {
      const s = run(seedUnproven(17000, 17000, 0, 17000), [ev.begin(0, 17000), ev.launch(150, 17150)], 'custom');
      return s;
    };
    const finish = (m: number, w: number) => run(base(), [ev.receipt(m, w), ev.tick(m + 100, w + 100)], 'custom');
    const a = finish(59999, 76999); // logical 76999 = expiresAt-1
    push({ id: 'BND-03a', name: 'completedAt=expiresAt-1 rewarded', expect: 'REWARDED@76999', actual: `${a.request?.status}@${a.request?.completedAt}`, pass: a.request?.status === 'REWARDED' && a.request?.completedAt === 76999, events: 'BEGIN_AD(0,17000) LAUNCH RECEIPT(59999,76999) TICK' });
    const b = finish(60000, 77000); // logical = expiresAt
    push({ id: 'BND-03b', name: 'completedAt=expiresAt rewarded (inclusive edge)', expect: 'REWARDED@77000', actual: `${b.request?.status}@${b.request?.completedAt}`, pass: b.request?.status === 'REWARDED' && b.request?.completedAt === 77000, events: 'BEGIN_AD(0,17000) LAUNCH RECEIPT(60000,77000) TICK' });
    const c = finish(60001, 77001); // logical = expiresAt+1
    push({ id: 'BND-03c', name: 'completedAt=expiresAt+1 rejected AD_EXPIRED', expect: 'FAILED/AD_EXPIRED', actual: `${c.request?.status}/${c.request?.failureCode}`, pass: c.request?.status === 'FAILED' && c.request?.failureCode === 'AD_EXPIRED' && c.rewards.rewarded === 0, events: 'BEGIN_AD(0,17000) LAUNCH RECEIPT(60001,77001) TICK' });
  }

  // BND-04: front-line cross-axis consistency |dm-dw| <= tol (strict boundary)
  {
    const base = () => run(seedUnproven(17000, 17000, 0, 17000), [ev.begin(0, 17000), ev.launch(150, 17150)], 'custom');
    const a = run(base(), [ev.receipt(60000, 79000), ev.tick(60100, 79100)], 'custom'); // drift = tol
    push({ id: 'BND-04a', name: 'front drift = tol accepted (rewarded)', expect: 'REWARDED', actual: `${a.request?.status}`, pass: a.request?.status === 'REWARDED' && a.request?.completedAt === 77000, events: 'RECEIPT(60000,79000) TICK' });
    const b = run(base(), [ev.receipt(60000, 79001), ev.tick(60100, 79101)], 'custom'); // drift = tol+1
    push({ id: 'BND-04b', name: 'front drift = tol+1 rejected AD_TIME_UNVERIFIED', expect: 'FAILED/AD_TIME_UNVERIFIED', actual: `${b.request?.status}/${b.request?.failureCode}`, pass: b.request?.status === 'FAILED' && b.request?.failureCode === 'AD_TIME_UNVERIFIED' && b.request?.completedAt === undefined, events: 'RECEIPT(60000,79001) TICK' });
  }

  // BND-05: watchdog due-1 / due
  {
    const base = () => run(seedPF({ mono: 1000 }), [ev.begin(1100, 1100), ev.launch(1150, 1150)], 'formal'); // due = createdMono+timeout+5000 = 66100
    const t = runTrace(base(), [ev.watchdog(66099, 66099)], 'formal');
    push({ id: 'BND-05a', name: 'watchdog at due-1 rejected NOT_DUE', expect: 'NOT_DUE', actual: t.rejected[0] ?? 'accepted', pass: t.rejected[0] === 'NOT_DUE', events: 'WATCHDOG(66099) due=66100' });
    const f = run(base(), [ev.watchdog(66100, 66100)], 'formal');
    push({ id: 'BND-05b', name: 'watchdog at due ends AD_ABANDONED', expect: 'FAILED/AD_ABANDONED', actual: `${f.request?.status}/${f.request?.failureCode}`, pass: f.request?.status === 'FAILED' && f.request?.failureCode === 'AD_ABANDONED', events: 'WATCHDOG(66100)' });
  }

  // BND-06: nonzero initial logical/wall offsets (e0) do not distort the request line
  {
    const s0 = initialState({ cursor: 10500, highWater: 10500, mono: 0, wall: 10500 });
    s0.time = { mode: 'PF', active: { L: 10000, m: 0, w: 10500 }, anchors: [{ gen: 1, L: 10000, m: 0, w: 10500 }], gen: 1 };
    s0.advanceLedger = [{ from: 10000, to: 10500, mode: 'WORLD_ONLY' }];
    const a = run(s0, [ev.begin(100, 10600)], 'formal');
    push({ id: 'BND-06a', name: 'e0=-500: birth line keeps createdAt=L(m) below cursor', expect: 'createdAt=10100 < C=10500', actual: `createdAt=${a.request?.createdAt} C=${a.cursor}`, pass: a.request?.born === 'PROVEN' && a.request?.createdAt === 10100 && a.request?.createdAt === a.request?.anchor?.L && a.cursor === 10500, events: 'BEGIN_AD(100,10600) seed C=10500 L0=10000' });
    const s1 = initialState({ cursor: 12500, highWater: 12500, mono: 0, wall: 12600 });
    s1.time = { mode: 'PF', active: { L: 10000, m: 0, w: 10500 }, anchors: [{ gen: 1, L: 10000, m: 0, w: 10500 }], gen: 1 };
    s1.advanceLedger = [{ from: 10000, to: 12500, mode: 'WORLD_ONLY' }];
    const b = run(s1, [ev.begin(100, 12600)], 'formal');
    push({ id: 'BND-06b', name: 'e0=-2500: business AHEAD stays explained while ad line stays pure', expect: 'PROVEN, createdAt=10100, C-createdAt=2400>tol', actual: `born=${b.request?.born} createdAt=${b.request?.createdAt}`, pass: b.request?.born === 'PROVEN' && b.request?.createdAt === 10100 && b.cursor - (b.request?.createdAt ?? 0) === 2400, events: 'BEGIN_AD(100,12600) seed C=12500 chain 10000->12500' });
  }

  // BND-07: away-wall background axis drift boundary (mono/wall cross-check <= tol)
  {
    const mk = () => run(seedPF(), [
      ev.begin(100, 1000), ev.launch(150, 1050),
      ev.hide(1000, 2000), ev.deqH(1000, 2000), // away {startedAt 2000, startWall 2000, startMono 1000}
    ], 'formal');
    const show = (w: number) => [ev.show(32000, w), ev.deqS(32000, w), ...restoreSteps(32100, w + 100), ev.tick(32200, w + 200)];
    const a = run(mk(), [ev.receipt(32000, 35000), ...show(35000)], 'formal'); // offset drift = 2000 = tol
    push({ id: 'BND-07a', name: 'away-wall drift = tol accepted and rewarded', expect: 'REWARDED/AWAY_WALL@35000', actual: `${a.request?.status}/${a.request?.mappingSource}@${a.request?.completedAt}`, pass: a.request?.status === 'REWARDED' && a.request?.mappingSource === 'AWAY_WALL' && a.request?.completedAt === 35000, events: 'HIDE DEQ RECEIPT(32000,35000) SHOW DEQ RESTORE×8 TICK' });
    const b = run(mk(), [ev.receipt(32000, 35001), ...show(35001)], 'formal'); // drift = tol+1
    push({ id: 'BND-07b', name: 'away-wall drift = tol+1 rejected AD_TIME_UNVERIFIED', expect: 'FAILED/AD_TIME_UNVERIFIED', actual: `${b.request?.status}/${b.request?.failureCode}`, pass: b.request?.status === 'FAILED' && b.request?.failureCode === 'AD_TIME_UNVERIFIED', events: 'HIDE DEQ RECEIPT(32000,35001) SHOW DEQ RESTORE×8 TICK' });
  }

  // BND-08: legal toolchain guard (SAFE integer boundary sample)
  {
    push({ id: 'BND-08', name: 'SAFE() rejects non-safe integers at the event boundary', expect: 'TICK(Number.MAX_SAFE_INTEGER+2) rejected CLOCK_ERROR', actual: (() => { const t = runTrace(seedPF(), [ev.tick(Number.MAX_SAFE_INTEGER + 2, 99999999999999999)], 'formal'); return t.rejected[0] ?? 'accepted'; })(), pass: (() => { const t = runTrace(seedPF(), [ev.tick(Number.MAX_SAFE_INTEGER + 2, 99999999999999999)], 'formal'); return t.rejected[0] === 'CLOCK_ERROR'; })(), events: 'TICK(unsafe,unsafe)' });
  }

  return out;
}
