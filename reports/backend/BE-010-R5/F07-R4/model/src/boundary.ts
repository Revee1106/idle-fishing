// Time/behavior boundary matrix (TASK-F07-R4 §5.4 key points). Each case is a
// deterministic event script with an expected outcome derived from the design
// constants (tol/timeout/allowance), not from the transition internals.
import {
  DEFAULT_CONFIG, initialState, businessDay,
  type Config, type Event, type ModelState,
} from './types.ts';
import { step } from './r4-model.ts';
import { seedPF, seedUnproven, seedGoldReport, restoreFull } from './scenarios.ts';

const CFG = { ...DEFAULT_CONFIG };

export interface BoundaryCaseResult {
  id: string;
  name: string;
  expect: string;
  actual: string;
  pass: boolean;
  events: string;
}

function run(seed: ModelState, events: Event[], port: 'formal' | 'custom', cfg: Config = CFG): ModelState {
  let s = seed;
  for (const ev of events) s = step(s, ev, cfg, port).s;
  return s;
}

function runTrace(seed: ModelState, events: Event[], port: 'formal' | 'custom', cfg: Config = CFG): { final: ModelState; rejected: (string | undefined)[] } {
  let s = seed;
  const rejected: (string | undefined)[] = [];
  for (const ev of events) {
    const r = step(s, ev, cfg, port);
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
    const mk = (wGate: number) => {
      const s = seedPF();
      // The frozen restore samples at showTask execution (the DEQUEUE_SHOW sample).
      return run(s, [ev.hide(100, 1100), ev.deqH(100, 1100), ev.show(500, 1500), ev.deqS(600, wGate)], 'formal'); // highWater=1100
    };
    const a = run(mk(1099), [{ k: 'RESTORE_STEP', m: 600, w: 1099 }], 'formal'); // H-1
    push({ id: 'BND-02a', name: 'recovery gate w=H-1 freezes (strict wall>=highWater)', expect: 'ERROR+clockFrozen', actual: `${a.phase}${a.clockFrozen ? '+frozen' : ''}`, pass: a.phase === 'ERROR' && a.clockFrozen, events: 'DEQUEUE_SHOW(600,1099) H=1100' });
    const b = run(mk(1100), [{ k: 'RESTORE_STEP', m: 600, w: 1100 }], 'formal'); // H
    push({ id: 'BND-02b', name: 'recovery gate w=H accepted', expect: 'not ERROR', actual: b.phase, pass: b.phase !== 'ERROR' && !b.clockFrozen, events: 'DEQUEUE_SHOW(600,1100)' });
    const c = run(mk(1101), [{ k: 'RESTORE_STEP', m: 600, w: 1101 }], 'formal'); // H+1
    push({ id: 'BND-02c', name: 'recovery gate w=H+1 accepted', expect: 'not ERROR', actual: c.phase, pass: c.phase !== 'ERROR' && !c.clockFrozen, events: 'DEQUEUE_SHOW(600,1101)' });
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
    const show = (w: number) => [ev.show(32000, w), ev.deqS(32000, w), ...restoreFull(32100, w + 100), ev.tick(32200, w + 200)];
    const a = run(mk(), [ev.receipt(32000, 35000), ...show(35000)], 'formal'); // offset drift = 2000 = tol
    push({ id: 'BND-07a', name: 'away-wall drift = tol accepted and rewarded', expect: 'REWARDED/AWAY_WALL@35000', actual: `${a.request?.status}/${a.request?.mappingSource}@${a.request?.completedAt}`, pass: a.request?.status === 'REWARDED' && a.request?.mappingSource === 'AWAY_WALL' && a.request?.completedAt === 35000, events: 'HIDE DEQ RECEIPT(32000,35000) SHOW DEQ RESTORE×8 TICK' });
    const b = run(mk(), [ev.receipt(32000, 35001), ...show(35001)], 'formal'); // drift = tol+1
    push({ id: 'BND-07b', name: 'away-wall drift = tol+1 rejected AD_TIME_UNVERIFIED', expect: 'FAILED/AD_TIME_UNVERIFIED', actual: `${b.request?.status}/${b.request?.failureCode}`, pass: b.request?.status === 'FAILED' && b.request?.failureCode === 'AD_TIME_UNVERIFIED', events: 'HIDE DEQ RECEIPT(32000,35001) SHOW DEQ RESTORE×8 TICK' });
  }

  // BND-08: legal toolchain guard (SAFE integer boundary sample)
  {
    push({ id: 'BND-08', name: 'SAFE() rejects non-safe integers at the event boundary', expect: 'TICK(Number.MAX_SAFE_INTEGER+2) rejected CLOCK_ERROR', actual: (() => { const t = runTrace(seedPF(), [ev.tick(Number.MAX_SAFE_INTEGER + 2, 99999999999999999)], 'formal'); return t.rejected[0] ?? 'accepted'; })(), pass: (() => { const t = runTrace(seedPF(), [ev.tick(Number.MAX_SAFE_INTEGER + 2, 99999999999999999)], 'formal'); return t.rejected[0] === 'CLOCK_ERROR'; })(), events: 'TICK(unsafe,unsafe)' });
  }

  // ---------------------------------------- MR-P2-03 quotaDay / GOLD (frozen economy)
  // Business day: day = floor((C + 480*60000)/86400000) (UTC+8, docs/interfaces/19).
  // Day 20000 starts at B0; quota belongs to the initiation day, GOLD claims one
  // reportId exactly once and never consumes the daily quota, quotaDay never regresses.
  const B0 = 86_400_000 * 20_000 - 28_800_000;

  // BND-09: day formula boundaries + same-day SPEED limit + cross-day reopening
  {
    const dPrev = businessDay(B0 - 1, CFG.quotaTimezoneOffsetMinutes);
    const dStart = businessDay(B0, CFG.quotaTimezoneOffsetMinutes);
    const dEnd = businessDay(B0 + 86_399_999, CFG.quotaTimezoneOffsetMinutes);
    push({ id: 'BND-09a', name: 'business-day formula at UTC+8 midnight edges', expect: '19999/20000/20000', actual: `${dPrev}/${dStart}/${dEnd}`, pass: dPrev === 19_999 && dStart === 20_000 && dEnd === 20_000, events: 'businessDay(B0-1), businessDay(B0), businessDay(B0+86399999)' });

    const cfg = { ...CFG, speedDailyLimit: 1 };
    const seed = () => initialState({ cursor: B0 + 1000, highWater: B0 + 1000, mono: 0, wall: B0 + 1000 });
    const first = run(seed(), [
      ev.begin(100, B0 + 1100), ev.launch(150, B0 + 1150), ev.receipt(250, B0 + 1250), ev.tick(300, B0 + 1300),
    ], 'formal', cfg);
    push({
      id: 'BND-09b', name: 'SPEED reward counts into the initiation day', expect: 'REWARDED, usedByDay[20000].SPEED=1',
      actual: `${first.request?.status},${JSON.stringify(first.quota.usedByDay)}`,
      pass: first.request?.status === 'REWARDED' && first.quota.usedByDay['20000']?.SPEED === 1,
      events: 'BEGIN_AD/LAUNCH/RECEIPT/TICK at day 20000',
    });
    const t2 = runTrace(first, [ev.begin(400, B0 + 1400)], 'formal', cfg);
    push({ id: 'BND-09c', name: 'second same-day SPEED request rejected AD_LIMIT', expect: 'AD_LIMIT', actual: t2.rejected[0] ?? 'accepted', pass: t2.rejected[0] === 'AD_LIMIT', events: 'BEGIN_AD same day, limit=1' });
    const later = run(first, [ev.tick(300 + 86_400_000, B0 + 1300 + 86_400_000), ev.begin(300 + 86_400_100, B0 + 1300 + 86_400_100)], 'formal', cfg);
    push({
      id: 'BND-09d', name: 'next business day reopens the SPEED quota', expect: 'CREATED@quotaDay=20001',
      actual: `${later.request?.status}@${later.request?.quotaDay} used=${JSON.stringify(later.quota.usedByDay)}`,
      pass: later.request?.status === 'CREATED' && later.request?.quotaDay === 20_001 && later.quota.usedByDay['20000']?.SPEED === 1,
      events: 'TICK across midnight then BEGIN_AD',
    });
  }

  // BND-10: a request started before midnight and rewarded after midnight keeps the
  // initiation-day quota; the day watermark advances with the completion.
  {
    const seed = initialState({ cursor: B0 + 86_399_000, highWater: B0 + 86_399_000, mono: 0, wall: B0 + 86_399_000 });
    const s = run(seed, [
      ev.begin(100, B0 + 86_399_100), ev.launch(150, B0 + 86_399_150),
      ev.receipt(1_100, B0 + 86_400_100), ev.tick(1_150, B0 + 86_400_150),
    ], 'formal');
    push({
      id: 'BND-10', name: 'cross-midnight completion keeps the initiation-day quota', expect: 'usedByDay[20000]=1, quota.day=20001',
      actual: `${s.request?.status} used=${JSON.stringify(s.quota.usedByDay)} day=${s.quota.day}`,
      pass: s.request?.status === 'REWARDED' && s.quota.usedByDay['20000']?.SPEED === 1
        && s.quota.usedByDay['20001'] === undefined && s.quota.day === 20_001,
      events: 'BEGIN_AD 23:59:59+ / REWARD after midnight',
    });
  }

  // BND-11: GOLD one-time key — single reward, repeated claim rejected, expired report rejected
  {
    const seed = () => seedGoldReport(initialState({ cursor: B0 + 20_000, highWater: B0 + 20_000, mono: 0, wall: B0 + 20_000 }), B0 + 19_000, 'r-gold');
    const mk = (m: number, w: number): Event[] => [
      { k: 'BEGIN_AD', m, w, target: 'GOLD', reportId: 'r-gold' },
      { k: 'LAUNCH', m: m + 50, w: w + 50 },
      ev.receipt(m + 150, w + 150), ev.tick(m + 200, w + 200),
    ];
    const done = run(seed(), mk(100, B0 + 20_100), 'formal');
    push({
      id: 'BND-11a', name: 'GOLD pays the locked report once and consumes no daily quota', expect: 'REWARDED, gold=1, adClaimed, usedByDay empty',
      actual: `${done.request?.status} gold=${done.rewards.gold} claimed=${done.reports.find(r => r.id === 'r-gold')?.adClaimed} used=${JSON.stringify(done.quota.usedByDay)}`,
      pass: done.request?.status === 'REWARDED' && done.rewards.gold === 1
        && done.reports.find(r => r.id === 'r-gold')?.adClaimed === true && Object.keys(done.quota.usedByDay).length === 0,
      events: 'GOLD BEGIN_AD/LAUNCH/RECEIPT/TICK',
    });
    const again = runTrace(done, [{ k: 'BEGIN_AD', m: 10_000, w: B0 + 30_000, target: 'GOLD', reportId: 'r-gold' }], 'formal');
    push({ id: 'BND-11b', name: 'repeated GOLD claim on the same report rejected', expect: 'ALREADY_CLAIMED', actual: again.rejected[0] ?? 'accepted', pass: again.rejected[0] === 'ALREADY_CLAIMED', events: 'second BEGIN_AD reportId=r-gold' });

    const cfgExp = { ...CFG, goldClaimWindowMs: 1_000 };
    const seedExp = seedGoldReport(initialState({ cursor: B0 + 20_000, highWater: B0 + 20_000, mono: 0, wall: B0 + 20_000 }), B0 + 14_000, 'r-old', cfgExp);
    const expired = runTrace(seedExp, [{ k: 'BEGIN_AD', m: 50, w: B0 + 20_050, target: 'GOLD', reportId: 'r-old' }], 'formal', cfgExp);
    push({ id: 'BND-11c', name: 'GOLD on a report whose claim window already lapsed rejected', expect: 'AD_EXPIRED', actual: expired.rejected[0] ?? 'accepted', pass: expired.rejected[0] === 'AD_EXPIRED', events: 'claimExpiresAt < C at initiation' });
  }

  // BND-12: D-11 — a claim window that lapses during playback does not void the
  // locked value; only the request window (L axis) governs completion.
  {
    const cfg = { ...CFG, goldClaimWindowMs: 1_000 };
    const seed = seedGoldReport(initialState({ cursor: B0 + 20_000, highWater: B0 + 20_000, mono: 0, wall: B0 + 20_000 }), B0 + 19_500, 'r-lapse', cfg);
    const s = run(seed, [
      { k: 'BEGIN_AD', m: 100, w: B0 + 20_100, target: 'GOLD', reportId: 'r-lapse' },
      ev.launch(150, B0 + 20_150),
      ev.receipt(2_000, B0 + 22_000),
      ev.tick(2_100, B0 + 22_100),
    ], 'formal', cfg);
    push({
      id: 'BND-12', name: 'claim window lapses during playback: locked GOLD still paid once', expect: 'REWARDED, gold=1, adClaimed',
      actual: `${s.request?.status} gold=${s.rewards.gold} claimed=${s.reports.find(r => r.id === 'r-lapse')?.adClaimed}`,
      pass: s.request?.status === 'REWARDED' && s.rewards.gold === 1 && s.reports.find(r => r.id === 'r-lapse')?.adClaimed === true,
      events: 'BEGIN_AD eligible at initiation; receipt at +2000 > claimExpiresAt (endedAt+1000)',
    });
  }

  // BND-13: NEWGEN isolation — only a confirmed DELETE may start a new epoch; the
  // new save starts with a fresh quota/report/identity surface, while a same-save
  // clock generation change (CRASH) must keep quota usage.
  {
    const cfg = { ...CFG, speedDailyLimit: 1 };
    const seed = () => initialState({ cursor: B0 + 1000, highWater: B0 + 1000, mono: 0, wall: B0 + 1000 });
    const done = run(seed(), [ev.begin(100, B0 + 1100), ev.launch(150, B0 + 1150), ev.receipt(250, B0 + 1250), ev.tick(300, B0 + 1300)], 'formal', cfg);
    const deleted = run(done, [{ k: 'DELETE', m: 350, w: B0 + 1350 }], 'formal', cfg);
    const afterGen = run(deleted, [{ k: 'NEWGEN', m: 400, w: B0 + 30_000 }], 'formal', cfg);
    const t = runTrace(afterGen, [ev.begin(500, B0 + 30_100)], 'formal', cfg);
    push({
      id: 'BND-13a', name: 'confirmed DELETE + NEWGEN starts a fresh SPEED quota', expect: 'CREATED, usedByDay empty',
      actual: `${t.rejected[0] ?? t.final.request?.status} used=${JSON.stringify(t.final.quota.usedByDay)}`,
      pass: t.rejected[0] === undefined && t.final.request?.status === 'CREATED' && Object.keys(t.final.quota.usedByDay).length === 0,
      events: 'SPEED reward, DELETE, NEWGEN(same day), BEGIN_AD',
    });
    const illegal = runTrace(done, [{ k: 'NEWGEN', m: 400, w: B0 + 30_000 }], 'formal', cfg);
    push({
      id: 'BND-13b', name: 'NEWGEN without a confirmed DELETE is rejected', expect: 'NOT_DELETED',
      actual: illegal.rejected[0] ?? 'accepted', pass: illegal.rejected[0] === 'NOT_DELETED',
      events: 'NEWGEN without DELETE',
    });
    const crashed = run(done, [{ k: 'CRASH', m: 400, w: B0 + 1400 }], 'formal', cfg);
    push({
      id: 'BND-13c', name: 'same-save clock generation change keeps quota usage', expect: 'usedByDay[20000].SPEED=1',
      actual: JSON.stringify(crashed.quota.usedByDay),
      pass: crashed.quota.usedByDay['20000']?.SPEED === 1 && crashed.epoch === 1,
      events: 'SPEED reward then CRASH (same save)',
    });
  }

  return out;
}
