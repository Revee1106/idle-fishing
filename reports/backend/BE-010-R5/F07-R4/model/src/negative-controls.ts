// Negative controls and invariant probes.
// 1) Mutation controls: inject one known-wrong rule (the R3-era defect, plus the
//    PC-04 rework corruptions) into the R4 candidate and require the directed
//    scenario assertions to reject it.
// 2) Violation probes: hand-built corrupted states must be detected by the
//    independent invariant checker (INV-T01..T14; several INV have extra probes
//    for the PC-04 strengthened transitions).
// 3) legacyDetected on each probe: whether the PRE-REWORK checker (kept verbatim
//    below) would have caught the same corruption — evidence for PC-04.
import { initialState, clone, type ModelState, type Event } from './types.ts';
import { checkInvariants } from './invariants.ts';
import { runR4, CE01, CE02B, CE03, CE04, CE05, CE06, CE11, IL01, REW01, GEN01, MR2_TARGET, MR3_UNCERTAIN, MR3_COMMITTED, MR2_IDENTITY, MR2_SAMEGEN, CFG, type Scenario } from './scenarios.ts';
import type { R4Options } from './r4-model.ts';

export interface MutationCase { id: string; rev: string; opts: R4Options; scenario: () => Scenario }
export interface MutationResult { id: string; rev: string; detected: boolean; detail: string }

export const MUTATIONS: MutationCase[] = [
  { id: 'MUT-01', rev: 'REV-01', opts: { showDoneOnShowTask: true }, scenario: CE01 },
  { id: 'MUT-02', rev: 'REV-03', opts: { wallFallbackStart: true }, scenario: CE03 },
  { id: 'MUT-03', rev: 'REV-02', opts: { crossAxisCheck: true }, scenario: CE02B },
  { id: 'MUT-04', rev: 'REV-04', opts: { evidenceLostBlocking: true }, scenario: CE04 },
  { id: 'MUT-05', rev: 'REV-05', opts: { birthCursorOnly: true }, scenario: CE05 },
  { id: 'MUT-06', rev: 'REV-06', opts: { recoveryTolGate: true }, scenario: CE06 },
  { id: 'MUT-07', rev: 'PC-04/T14', opts: { migrateIgnoreGates: true }, scenario: CE11 },
  { id: 'MUT-08', rev: 'PC-04/T08', opts: { receiptDoubleWrite: true }, scenario: IL01 },
  { id: 'MUT-09', rev: 'REW-01/T06', opts: { finalClearsSession: true }, scenario: REW01 },
  { id: 'MUT-10', rev: 'MR2-P1-01/T10', opts: { lockExtendsTarget: true }, scenario: MR2_TARGET },
  { id: 'MUT-11', rev: 'MR3-P1-01/T16', opts: { recoverSynthesizesOffline: true }, scenario: MR3_UNCERTAIN },
  { id: 'MUT-12', rev: 'MR3-P2-01/T16', opts: { skipWorldTail: true }, scenario: MR3_COMMITTED },
  { id: 'MUT-13', rev: 'MR2-P1-02/T15', opts: { newgenInheritsOld: true }, scenario: GEN01 },
  { id: 'MUT-14', rev: 'MR2-P1-03/T15', opts: { reuseObjectSeq: true }, scenario: MR2_IDENTITY },
  { id: 'MUT-15', rev: 'MR2-P1-02/T15', opts: { genChangeClearsQuota: true }, scenario: MR2_SAMEGEN },
];

export function runMutations(): MutationResult[] {
  const out: MutationResult[] = [];
  for (const mut of MUTATIONS) {
    const sc = mut.scenario();
    const log = runR4(sc.seed(), sc.events, sc.port, mut.opts);
    let detected = false;
    let detail = 'scenario assertions still passed';
    try {
      sc.checkR4(log.final);
    } catch (error) {
      detected = true;
      detail = (error as Error).message.split('\n')[0] ?? 'rejected';
    }
    if (!detected && log.violations.length > 0) {
      detected = true;
      detail = `invariants: ${log.violations.map(x => x.inv).join(',')}`;
    }
    out.push({ id: mut.id, rev: mut.rev, detected, detail });
  }
  return out;
}

// ---------------------------------------------------------------- probes

function base(): ModelState {
  return initialState({ cursor: 1000, highWater: 1000, mono: 0, wall: 1000 });
}
function withRequest(): ModelState {
  const s = base();
  s.request = {
    id: '1:ad:1', seq: 1, status: 'SHOWING', createdAt: 1000, expiresAt: 61000,
    born: 'PROVEN', anchor: { L: 1000, m: 0, w: 1000 }, createdMono: 0, targetKind: 'SPEED', quotaDay: 0,
  };
  return s;
}

function replay(seed: ModelState, events: Event[], port: 'formal' | 'custom'): ModelState {
  let s = seed;
  for (const ev of events) s = runR4(s, [ev], port).final;
  return s;
}

const EV = {
  hide: (m: number, w: number): Event => ({ k: 'HIDE', m, w }),
  show: (m: number, w: number): Event => ({ k: 'SHOW', m, w }),
  deqH: (m: number, w: number): Event => ({ k: 'DEQUEUE_HIDE', m, w }),
  deqS: (m: number, w: number): Event => ({ k: 'DEQUEUE_SHOW', m, w }),
  rs: (m: number, w: number): Event => ({ k: 'RESTORE_STEP', m, w }),
  begin: (m: number, w: number): Event => ({ k: 'BEGIN_AD', m, w, target: 'SPEED' }),
  launch: (m: number, w: number): Event => ({ k: 'LAUNCH', m, w }),
};

/** PRE-REWORK invariant checker, kept verbatim for legacyDetected comparison. */
function legacyCheck(s: ModelState, prev?: ModelState): string[] {
  const v: string[] = [];
  if (s.receipt && s.pendingReceipt && s.receipt.requestId === s.pendingReceipt.requestId) {
    if (JSON.stringify(s.receipt.mapping) !== JSON.stringify(s.pendingReceipt.mapping)) v.push('INV-T08');
  }
  if (prev && s.diag.includes('MIGRATED') && !prev.diag.includes('MIGRATED') &&
      s.persistence === 'FROZEN' && s.storageReason === 'MIGRATION_FAILED') v.push('INV-T14');
  const req = s.request;
  if (req && req.born === 'CURSOR' && req.completedAt !== undefined) v.push('INV-T08');
  return v;
}

export interface ProbeCase {
  inv: string;
  make: () => { state: ModelState; prev?: ModelState };
}

/** Move a hand-built state's business clock forward so the sample line stays consistent. */
function atCursor(s: ModelState, c: number): ModelState {
  s.cursor = c;
  s.highWater = c;
  s.time.active = { L: c, m: 0, w: c };
  s.time.anchors = [{ gen: 1, L: c, m: 0, w: c }];
  return s;
}

export const PROBES: ProbeCase[] = [
  {
    inv: 'INV-T01', make: () => {
      const s = withRequest();
      s.request!.status = 'REWARDED';
      s.request!.completedAt = 70000; // outside [createdAt, expiresAt]
      return { state: s };
    },
  },
  {
    // MR-P2-05: the first transition that sets completedAt must consume a
    // registered pending receipt; here the pre-state has none.
    inv: 'INV-T01', make: () => {
      const prev = atCursor(withRequest(), 5000); // SHOWING, pendingReceipt undefined
      const s = clone(prev);
      s.request!.status = 'REWARDED';
      s.request!.completedAt = 5000;
      s.request!.mappingSource = 'FRONT_LINEAR';
      s.rewards = { gold: 0, quota: 1, completed: 1, rewarded: 1 };
      return { state: s, prev };
    },
  },
  {
    // MR-P2-05: a birth outside {PROVEN, CURSOR} can never complete with evidence.
    inv: 'INV-T01', make: () => {
      const s = atCursor(withRequest(), 5000);
      (s.request as unknown as { born: string }).born = 'LEGACY';
      s.request!.status = 'REWARDED';
      s.request!.completedAt = 5000;
      s.request!.mappingSource = 'FRONT_LINEAR';
      s.rewards = { gold: 0, quota: 1, completed: 1, rewarded: 1 };
      return { state: s };
    },
  },
  {
    inv: 'INV-T02', make: () => {
      const prev = base();
      prev.cursor = 2000;
      const s = base();
      s.cursor = 1000; // regressed
      return { state: s, prev };
    },
  },
  {
    inv: 'INV-T03', make: () => {
      const s = base();
      s.time.active = { L: 999, m: 0, w: 1000 }; // no matching anchor generation
      return { state: s };
    },
  },
  {
    inv: 'INV-T03', make: () => {
      // PC-04: same L/m/w basis as the last anchor but a different generation
      const s = base();
      s.time.gen = 2; // last anchor gen stays 1
      return { state: s };
    },
  },
  {
    inv: 'INV-T04', make: () => {
      const s = base();
      s.diag.push('AHEAD_UNEXPLAINED');
      return { state: s };
    },
  },
  {
    inv: 'INV-T05', make: () => {
      const s = base();
      s.claims = [
        { version: 1, wall: 1000, mono: 0, consumed: false },
        { version: 1, wall: 1000, mono: 0, consumed: false },
      ];
      return { state: s };
    },
  },
  {
    inv: 'INV-T06', make: () => {
      const s = base();
      s.visible = false;
      s.phase = 'BACKGROUND'; // no offline, no claim, no queue
      return { state: s };
    },
  },
  {
    inv: 'INV-T07', make: () => {
      const s = withRequest();
      return { state: s }; // SHOWING with no session / receipt / restore
    },
  },
  {
    inv: 'INV-T08', make: () => {
      const s = withRequest();
      s.receipt = { requestId: '1:ad:1', result: 'COMPLETED', mapping: { ok: true, logical: 5000, source: 'FRONT_LINEAR' }, highWater: 1000 };
      s.pendingReceipt = { requestId: '1:ad:1', result: 'COMPLETED', mapping: { ok: false, reason: 'AD_TIME_UNVERIFIED' }, highWater: 1000 };
      return { state: s };
    },
  },
  {
    inv: 'INV-T08', make: () => {
      // PC-04: BOTH copies rewritten consistently — a same-state comparison passes,
      // the registration-time recompute must reject it.
      const prev = replay(base(), [
        EV.begin(1100, 2100), EV.launch(1150, 2150),
        EV.hide(1200, 2200), EV.deqH(1210, 2210),
        EV.show(3200, 4200), EV.deqS(3210, 4210),
        EV.rs(3220, 4220), EV.rs(3230, 4230), EV.rs(3240, 4240), EV.rs(3250, 4250),
        EV.rs(3260, 4260), EV.rs(3270, 4270), EV.rs(3280, 4280), EV.rs(3290, 4290),
        EV.rs(3300, 4300),
      ], 'formal');
      const legal = runR4(prev, [{ k: 'RECEIPT', result: 'COMPLETED', m: 5500, w: 6500 }], 'formal').final;
      const corrupt = clone(legal);
      const wrong = { ok: true as const, logical: 7500, source: 'FRONT_LINEAR' as const };
      corrupt.receipt = { ...corrupt.receipt!, mapping: wrong };
      corrupt.pendingReceipt = { ...corrupt.pendingReceipt!, mapping: { ...wrong } };
      return { state: corrupt, prev };
    },
  },
  {
    inv: 'INV-T09', make: () => {
      const s = withRequest();
      s.request!.expiresAt = 100000; // widened window
      return { state: s };
    },
  },
  {
    inv: 'INV-T10', make: () => {
      const s = base();
      s.offline = { id: '1:offline:1', startedAt: 2000, allowance: 1000, deadline: 3000, settledUntil: 1500, acc: { fishingMs: 0, pausedMs: 0, lostMs: 0 } };
      return { state: s };
    },
  },
  {
    // MR-P1-01/MR2: the locked target may never exceed the allowance deadline.
    inv: 'INV-T10', make: () => {
      const s = base();
      s.offline = { id: '1:offline:9', startedAt: 500, allowance: 1000, deadline: 1500, settledUntil: 500, target: 2000, acc: { fishingMs: 0, pausedMs: 0, lostMs: 0 } };
      return { state: s };
    },
  },
  {
    // MR2-P1-01: a confirmed target is immutable for the whole session.
    inv: 'INV-T10', make: () => {
      const prev = base();
      prev.offline = { id: '1:offline:9', startedAt: 500, allowance: 1000, deadline: 1500, settledUntil: 500, target: 1200, acc: { fishingMs: 0, pausedMs: 0, lostMs: 0 } };
      const s = clone(prev);
      s.offline = { ...prev.offline, target: 1300, acc: { fishingMs: 0, pausedMs: 0, lostMs: 0 } };
      return { state: s, prev };
    },
  },
  {
    // MR2-P2-01: the accumulator must equal the settled interval.
    inv: 'INV-T10', make: () => {
      const s = base();
      s.cursor = 1500;
      s.highWater = 1500;
      s.offline = { id: '1:offline:9', startedAt: 500, allowance: 2000, deadline: 2500, settledUntil: 1500, target: 1500, acc: { fishingMs: 0, pausedMs: 100, lostMs: 0 } };
      return { state: s };
    },
  },
  {
    // MR2-P2-01: a report cannot claim a settledUntil the OFFLINE ledger never reached.
    inv: 'INV-T10', make: () => {
      const s = base();
      s.cursor = 6400;
      s.highWater = 6400;
      s.reports = [{
        id: '1:report:1', sessionId: '1:offline:1', startedAt: 2000, endedAt: 6400, deadline: 9000,
        settledUntil: 6000, target: 6000, fromSession: true, adRewardGold: 100,
        claimExpiresAt: 6400 + CFG.goldClaimWindowMs, adClaimed: false,
      }];
      s.advanceLedger = [
        { from: 2000, to: 2700, mode: 'OFFLINE_REPORT' },
        { from: 2700, to: 6400, mode: 'WORLD_ONLY' },
      ];
      return { state: s };
    },
  },
  {
    inv: 'INV-T11', make: () => {
      const s = withRequest();
      const req = s.request!;
      req.createdAt = 999; // != anchor.L
      return { state: s };
    },
  },
  {
    inv: 'INV-T12', make: () => {
      const s = base();
      s.claims = [{ version: 1, wall: 1000, mono: 0, consumed: true, outcome: 'FORGOTTEN' }];
      return { state: s };
    },
  },
  {
    inv: 'INV-T13', make: () => {
      const s = base();
      s.request = undefined;
      s.rewards = { gold: 0, quota: 1, completed: 0, rewarded: 1 }; // REWARDED without COMPLETED
      return { state: s };
    },
  },
  {
    inv: 'INV-T13', make: () => {
      // PC-04: terminal request rewarded a second time (per-transition delta check)
      const prev = base();
      prev.cursor = 6000;
      prev.highWater = 6000;
      prev.request = {
        id: '1:ad:9', seq: 9, status: 'REWARDED', createdAt: 1000, expiresAt: 61000,
        born: 'PROVEN', anchor: { L: 1000, m: 0, w: 1000 }, createdMono: 0, targetKind: 'SPEED', quotaDay: 0,
        completedAt: 5000, mappingSource: 'FRONT_LINEAR',
      };
      prev.rewards = { gold: 0, quota: 1, completed: 1, rewarded: 1 };
      const s = clone(prev);
      s.rewards = { gold: 0, quota: 2, completed: 2, rewarded: 2 };
      return { state: s, prev };
    },
  },
  {
    // MR-P2-03: a GOLD reward must flip exactly one report claim (one-time key);
    // paying while the locked report stays unclaimed is rejected.
    inv: 'INV-T13', make: () => {
      const prev = atCursor(withRequest(), 4000);
      prev.request!.targetKind = 'GOLD';
      prev.request!.reportRef = 'r1';
      prev.request!.goldReward = 100;
      prev.request!.status = 'COMPLETED';
      prev.request!.completedAt = 4000;
      prev.request!.mappingSource = 'FRONT_LINEAR';
      prev.reports = [{ id: 'r1', sessionId: 'seed:offline:r1', startedAt: 0, endedAt: 900, deadline: 900 + CFG.allowance, settledUntil: 900, fromSession: false, adRewardGold: 100, claimExpiresAt: 900 + CFG.goldClaimWindowMs, adClaimed: false }];
      prev.rewards = { gold: 0, quota: 0, completed: 1, rewarded: 0 };
      const s = clone(prev);
      s.request!.status = 'REWARDED';
      s.rewards = { gold: 1, quota: 0, completed: 1, rewarded: 1 };
      return { state: s, prev };
    },
  },
  {
    // MR-P2-03: a SPEED reward must count into usedByDay[initiation day]; a
    // reward commit that skips the quota attribution is rejected.
    inv: 'INV-T13', make: () => {
      const prev = atCursor(withRequest(), 4000);
      prev.request!.status = 'COMPLETED';
      prev.request!.completedAt = 4000;
      prev.request!.mappingSource = 'FRONT_LINEAR';
      prev.rewards = { gold: 0, quota: 0, completed: 1, rewarded: 0 };
      const s = clone(prev);
      s.request!.status = 'REWARDED';
      s.rewards = { gold: 0, quota: 1, completed: 1, rewarded: 1 };
      return { state: s, prev };
    },
  },
  {
    // MR-P2-03: the business-day high-water must never regress.
    inv: 'INV-T13', make: () => {
      const prev = base();
      prev.quota.day = 5;
      const s = clone(prev);
      s.quota.day = 4;
      return { state: s, prev };
    },
  },
  {
    inv: 'INV-T14', make: () => {
      const prev = base();
      const s = base();
      s.diag.push('MIGRATED');
      s.persistence = 'FROZEN';
      s.storageReason = 'MIGRATION_FAILED';
      return { state: s, prev };
    },
  },
  {
    inv: 'INV-T14', make: () => {
      // PC-04: migration while an ad is active (the MUT-07 behavior must be rejected)
      const prev = replay(base(), [EV.begin(1100, 2100), EV.launch(1150, 2150)], 'formal');
      const s = clone(prev);
      s.configVersion += 1;
      s.diag.push('MIGRATED');
      return { state: s, prev };
    },
  },
  {
    inv: 'INV-T14', make: () => {
      // PC-04: migration with an unconsumed claim / hidden background duty
      const prevState = replay(base(), [EV.hide(100, 1100)], 'formal');
      const s = clone(prevState);
      s.configVersion += 1;
      s.diag.push('MIGRATED');
      return { state: s, prev: prevState };
    },
  },
  {
    // MR2-P1-03: duplicate report/session identities collide in the same epoch.
    inv: 'INV-T15', make: () => {
      const s = atCursor(base(), 2000);
      const r = {
        id: '1:report:1', sessionId: '1:offline:1', startedAt: 0, endedAt: 1000, deadline: 9000,
        settledUntil: 1000, target: 1000, fromSession: true, adRewardGold: 100,
        claimExpiresAt: 1000 + CFG.goldClaimWindowMs, adClaimed: false,
      };
      s.reports = [r, { ...r, endedAt: 2000, claimExpiresAt: 2000 + CFG.goldClaimWindowMs }];
      s.nextObjectSeq = 2;
      return { state: s };
    },
  },
  {
    // MR2-P1-02: a new epoch may not inherit old-save reports.
    inv: 'INV-T15', make: () => {
      const prev = atCursor(base(), 2000);
      prev.reports = [{
        id: '1:report:1', sessionId: '1:offline:1', startedAt: 0, endedAt: 1000, deadline: 9000,
        settledUntil: 1000, target: 1000, fromSession: true, adRewardGold: 100,
        claimExpiresAt: 1000 + CFG.goldClaimWindowMs, adClaimed: false,
      }];
      prev.nextObjectSeq = 2;
      const s = clone(prev);
      s.epoch = 2;
      return { state: s, prev };
    },
  },
  {
    // MR2-P1-02: a same-save generation change may not clear quota usage.
    inv: 'INV-T15', make: () => {
      const prev = atCursor(base(), 2000);
      prev.quota.usedByDay = { '1': { SPEED: 1 } };
      const s = clone(prev);
      s.quota.usedByDay = {};
      return { state: s, prev };
    },
  },
  {
    // MR3: the recovery tail owns the interval; it must never coexist with offline.
    inv: 'INV-T16', make: () => {
      const s = base();
      s.visible = false;
      s.phase = 'BACKGROUND';
      s.tail = { reason: 'POST_FINAL_COMMITTED', originCursor: 1000, persistedThrough: 1000 };
      s.offline = { id: '1:offline:1', startedAt: 1000, allowance: 1000, deadline: 2000, settledUntil: 1000, acc: { fishingMs: 0, pausedMs: 0, lostMs: 0 } };
      return { state: s };
    },
  },
  {
    // MR3: a tail may only be cleared at a legal visible RUNNING boundary.
    inv: 'INV-T16', make: () => {
      const prev = base();
      prev.visible = false;
      prev.phase = 'BACKGROUND';
      prev.tail = { reason: 'POST_FINAL_COMMITTED', originCursor: 1000, persistedThrough: 1000 };
      const s = clone(prev);
      s.tail = undefined;
      return { state: s, prev };
    },
  },
  {
    // MR3: the tail only advances world time (WORLD_ONLY), never OFFLINE income.
    inv: 'INV-T16', make: () => {
      const prev = base();
      prev.tail = { reason: 'POST_FINAL_COMMITTED', originCursor: 1000, persistedThrough: 1000 };
      const s = clone(prev);
      s.cursor = 2000;
      s.highWater = 2000;
      s.advanceLedger = [{ from: 1000, to: 2000, mode: 'OFFLINE_REPORT' }];
      return { state: s, prev };
    },
  },
];

export interface ProbeResult { inv: string; detected: boolean; legacyDetected: boolean; detail: string }

export function runProbes(): ProbeResult[] {
  return PROBES.map(p => {
    const { state, prev } = p.make();
    const violations = checkInvariants(state, CFG, prev);
    const legacy = legacyCheck(state, prev);
    return {
      inv: p.inv,
      detected: violations.some(x => x.inv === p.inv),
      legacyDetected: legacy.includes(p.inv),
      detail: violations.map(x => `${x.inv}:${x.detail}`).join(' | ') || 'none',
    };
  });
}

// ------------------------------------ legal controls (no false rejection)
// MR-P2-05: the independent oracle must ACCEPT legal states right next to the
// negative controls — above all the legal terminal state where a consumed receipt
// has been cleared after the reward commit.
export interface LegalControlResult { id: string; ok: boolean; violations: string[] }

export function runLegalControls(): LegalControlResult[] {
  const out: LegalControlResult[] = [];
  // 1) IL-01 final: receipt/pendingReceipt cleared after the second commit.
  {
    const sc = IL01();
    const log = runR4(sc.seed(), sc.events, sc.port);
    const bad = log.violations.filter(v => v.inv === 'INV-T01' || v.inv === 'INV-T08');
    out.push({ id: 'LC-T01-il01-consumed-terminal', ok: bad.length === 0, violations: log.violations.map(v => `${v.inv}:${v.detail}`) });
  }
  // 2) constructed legal post-consumption state: REWARDED, evidence cleared, but
  //    completedAt remains and is fully backed by the historical completion.
  {
    const s = atCursor(withRequest(), 5000);
    s.request!.status = 'REWARDED';
    s.request!.completedAt = 5000;
    s.request!.mappingSource = 'FRONT_LINEAR';
    s.rewards = { gold: 0, quota: 1, completed: 1, rewarded: 1 };
    s.quota.usedByDay[String(s.request!.quotaDay)] = { SPEED: 1 };
    s.lastTerminalSeq = s.request!.seq;
    s.nextSeq = s.request!.seq + 1;
    const v = checkInvariants(s, CFG);
    const bad = v.filter(x => x.inv === 'INV-T01' || x.inv === 'INV-T08');
    out.push({ id: 'LC-T01-constructed-consumed-terminal', ok: bad.length === 0, violations: v.map(x => `${x.inv}:${x.detail}`) });
  }
  return out;
}

// ------------------------------------------- positive triggers (INV coverage)

export interface PositiveCase { inv: string; scenario: () => Scenario; predicate: (s: ModelState) => boolean }

export const POSITIVES: PositiveCase[] = [
  { inv: 'INV-T01', scenario: () => CE05(), predicate: s => s.request?.status === 'REWARDED' && s.request.completedAt !== undefined },
  { inv: 'INV-T02', predicate: s => s.cursor > 1000 && s.highWater >= s.cursor, scenario: () => CE01() },
  { inv: 'INV-T03', predicate: s => s.time.mode === 'PF' && s.time.anchors.length > 0, scenario: () => CE05() },
  { inv: 'INV-T04', predicate: s => !s.diag.includes('AHEAD_UNEXPLAINED') && s.persistence === 'READY', scenario: () => CE01() },
  { inv: 'INV-T05', predicate: s => s.claims.every(c => c.consumed), scenario: () => CE01() },
  { inv: 'INV-T06', predicate: s => s.reports.length === 1, scenario: () => CE01() },
  { inv: 'INV-T07', predicate: s => s.request?.status === 'FAILED', scenario: () => CE04() },
  { inv: 'INV-T08', predicate: s => s.request?.completedAt !== undefined, scenario: () => CE05() },
  { inv: 'INV-T09', predicate: s => s.request !== undefined && s.request.expiresAt - s.request.createdAt === 60000, scenario: () => CE05() },
  { inv: 'INV-T10', predicate: s => s.reports.every(r => r.startedAt <= r.endedAt && r.endedAt <= s.cursor), scenario: () => CE01() },
  { inv: 'INV-T11', predicate: s => s.request?.born === 'PROVEN' && s.request.createdAt === s.request.anchor?.L, scenario: () => CE05() },
  { inv: 'INV-T12', predicate: s => s.claims.every(c => !c.consumed || ['OWNED', 'ZERO', 'COVERED', 'TAIL'].includes(c.outcome ?? '')), scenario: () => requireScenario('CE-10') },
  { inv: 'INV-T13', predicate: s => s.request?.status === 'REWARDED' && s.rewards.rewarded === s.rewards.completed && s.rewards.rewarded === 2, scenario: () => requireScenario('LC-04') },
  { inv: 'INV-T14', predicate: s => s.diag.includes('MIGRATED') && s.persistence === 'READY' && s.configVersion === 2, scenario: () => requireScenario('MRG-01') },
  { inv: 'INV-T15', predicate: s => s.epoch === 2 && s.reports.length === 0 && s.nextObjectSeq === 1 && Object.keys(s.quota.usedByDay).length === 0, scenario: () => requireScenario('GEN-01') },
  { inv: 'INV-T16', predicate: s => s.tail === undefined && s.offline === undefined && s.reports.length === 1, scenario: () => requireScenario('MR3-UNCERTAIN') },
];

import { ALL_SCENARIOS } from './scenarios.ts';
function requireScenario(id: string): Scenario {
  const sc = ALL_SCENARIOS.find(x => x.id === id);
  if (!sc) throw new Error(`missing scenario ${id}`);
  return sc;
}

export interface PositiveResult { inv: string; ok: boolean }

export function runPositives(): PositiveResult[] {
  return POSITIVES.map(p => {
    const sc = p.scenario();
    const log = runR4(sc.seed(), sc.events, sc.port);
    let scenarioOk = true;
    try { sc.checkR4(log.final); } catch { scenarioOk = false; }
    const invariantClean = log.violations.length === 0;
    return { inv: p.inv, ok: scenarioOk && invariantClean && p.predicate(log.final) };
  });
}
