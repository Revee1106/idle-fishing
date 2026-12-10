// BE-010-R5-A2-F07-R3 baseline behavior interpreter (design-level).
// Faithfully transcribes the R3 candidate algorithms in
// reports/backend/BE-010-R5 (as archived at 71fd393) including their defects:
// showTask(showDone=true), cross-axis start>b and realCovered(a,start),
// a==undefined => start=max(C,sampledWall), immutable claim.wall retry,
// foreground EVIDENCE_LOST without terminal, createAdRequest birth binding,
// unified H-w<=tol recovery gate, conclude-before-resume ordering, and the
// merged migration gate. It must NOT be read as production behavior.
import {
  SAFE, clone,
  type Config, type Event, type ModelState, type PortKind, type StepResult, type Mapping,
} from './types.ts';
import {
  advanceTo, closeActive, projectBasis, freeze, markAhead, pushDiag,
  findNotifications, showNotification, showLogicalAt, explainAhead, commitCompletedReward,
} from './engine-common.ts';

const ACTIVE = new Set(['CREATED', 'SHOWING', 'COMPLETED']);
const TERMINAL = new Set(['REWARDED', 'FAILED', 'CANCELLED']);

function adActive(s: ModelState): boolean { return !!s.request && ACTIVE.has(s.request.status); }
function fifoBusy(s: ModelState): boolean { return s.hideQueue > 0 || s.showTasks.length > 0 || s.restore !== undefined; }

function enqueueHideR3(s: ModelState, m: number, w: number, cfg: Config): void {
  if (!SAFE(m) || !SAFE(w)) return;
  if (s.visible) {
    s.visible = false;
    s.version += 1;
    const nv = s.version;
    const t = s.time;
    let a: number | undefined;
    if (t.mode === 'PF' && t.active) {
      const base = t.active;
      if (m >= base.m && (s.highWater - w) <= cfg.tol && Math.abs((m - base.m) - (w - base.w)) <= cfg.tol) {
        a = base.L + (m - base.m);
        t.suspended = { ...base };
        t.away = { startedAt: a, startWall: w, startMono: m, claimVersion: nv };
        closeActive(s, m);
        t.mode = 'BA';
      } else {
        t.suspended = { ...base };
        closeActive(s, m);
        t.mode = 'BA';
        t.away = undefined;
      }
    }
    s.notifications.push({ version: nv, kind: 'HIDE', mono: m, wall: w, ...(a === undefined ? {} : { logical: a }) });
    s.claims.push({ version: nv, ...(a === undefined ? {} : { a }), wall: w, mono: m, consumed: false });
  }
  s.hideQueue += 1;
}

function enqueueShowR3(s: ModelState, m: number, w: number, cfg: Config): void {
  if (!SAFE(m) || !SAFE(w)) return;
  if (!s.visible) {
    s.visible = true;
    s.version += 1;
    const nv = s.version;
    const b = showLogicalAt(s, m, w, cfg);
    s.notifications.push({ version: nv, kind: 'SHOW', mono: m, wall: w, ...(b === undefined ? {} : { logical: b }) });
    s.showTasks.push(nv);
  }
}

function sampleClockR3(s: ModelState, m: number, w: number, cfg: Config): { target: number } | { err: string } {
  if (!SAFE(m) || !SAFE(w)) return { err: 'CLOCK_ERROR' };
  if (s.highWater - w > cfg.tol) return { err: 'CLOCK_ERROR' };
  const t = s.time;
  if (t.mode === 'PF' && t.active && m < t.active.m) invalidateR3(s, m);
  if (t.mode === 'PF' && t.active) {
    const L = t.active.L + (m - t.active.m);
    if (!SAFE(L)) return { err: 'NUMERIC_LIMIT' };
    return { target: Math.max(L, s.cursor) };
  }
  if (!t.fallback || m < t.fallback.m) t.fallback = { C: s.cursor, m };
  const target = t.fallback.C + (m - t.fallback.m);
  if (!SAFE(target)) return { err: 'NUMERIC_LIMIT' };
  return { target: Math.max(target, s.cursor) };
}

function invalidateR3(s: ModelState, m: number): void {
  if (s.time.active) closeActive(s, m);
  s.time.suspended = undefined;
  s.time.mode = 'UN';
  s.time.fallback = { C: s.cursor, m: SAFE(m) ? m : 0 };
  if (s.request && s.request.born === 'PROVEN' && ACTIVE.has(s.request.status)) s.request.broken = true;
}

function projectR3(basis: { L: number; m: number; w: number } | undefined, m: number, w: number, cfg: Config, highWater: number): number | undefined {
  return projectBasis(basis, m, w, cfg, highWater);
}

function resumeR3(s: ModelState, version: number, m: number, w: number, basis: { L: number; m: number; w: number } | null, cfg: Config): void {
  if (!s.visible || version !== s.version) return;
  s.time.away = undefined;
  const source = basis ?? s.time.active ?? s.time.suspended;
  if (!source) { s.time.mode = 'UN'; s.time.fallback = { C: s.cursor, m }; return; }
  const L = projectR3(source, m, w, cfg, s.highWater);
  if (L === undefined) {
    s.time.suspended = source;
    if (s.time.active) closeActive(s, m);
    s.time.mode = 'UN';
    s.time.fallback = { C: s.cursor, m };
    return;
  }
  if (basis === null && s.time.active !== undefined) return;
  if (s.time.active) closeActive(s, m);
  s.time.active = { L, m, w };
  s.time.anchors.push({ gen: ++s.time.gen, L, m, w });
  if (s.time.anchors.length > 8) s.time.anchors.splice(0, s.time.anchors.length - 8);
  s.time.suspended = undefined;
  s.time.mode = 'PF';
  s.basisLedger.push({ gen: s.time.gen, source: basis === null ? 'resume' : 'resume-basis', oldL: source.L, newL: L, atMono: m, C: s.cursor });
  if (s.basisLedger.length > 16) s.basisLedger.splice(0, s.basisLedger.length - 16);
}

function realCovered(s: ModelState, x: number, y: number): boolean {
  if (s.reports.some(r => r.startedAt <= x && r.endedAt >= y)) return true;
  if (s.offline) {
    const end = s.offline.target === undefined ? s.offline.deadline : s.offline.target;
    if (s.offline.startedAt <= x && end >= y) return true;
  }
  return false;
}

function openOfflineR3(s: ModelState, start: number, cfg: Config): boolean {
  // R3 §5.5/§5.8 opens the session at max(C, sampledWall) while the frozen
  // save-validation keeps startedAt <= cursorMs; the model surfaces the same
  // physical rejection instead of silently repairing it.
  if (start > s.cursor) return false;
  const deadline = start + cfg.allowance;
  if (!SAFE(deadline)) return false;
  s.offline = { id: `${s.epoch}:offline:${s.nextSeq}`, startedAt: start, allowance: cfg.allowance, deadline, settledUntil: start };
  return true;
}

/** R3 §5.5 ensureOwnership verbatim (with its cross-axis and dead-code defects). */
function ensureOwnershipR3(s: ModelState, idx: number, b: number | undefined, showDone: boolean, mX: number, wX: number, cfg: Config): 'OWNED' | 'ZERO' | 'COVERED' | 'AHEAD' | 'CLOCK_ERROR' | 'FROZEN' | 'NOOP' {
  if (s.persistence === 'FROZEN') return 'FROZEN';
  const claim = s.claims[idx];
  if (!claim || claim.consumed) return 'NOOP';
  if (s.offline) {
    const aEff = claim.a !== undefined ? claim.a : s.cursor;
    if (s.offline.startedAt <= aEff) return 'OWNED';
    if (explainAhead(s, aEff, s.offline.startedAt) !== 'UNEXPLAINED' && realCovered(s, aEff, s.offline.startedAt)) return 'OWNED';
    return 'AHEAD';
  }
  let start: number;
  let aProven = claim.a !== undefined;
  if (claim.a === undefined) {
    // R3 §5.8: wall fallback start=max(C,sampledWall), no ONLINE advance
    if (s.highWater - claim.wall > cfg.tol) return 'CLOCK_ERROR'; // immutable claim.wall (REV-07)
    start = Math.max(s.cursor, claim.wall);
    pushDiag(s, 'HIDE_SAMPLE_UNPROVEN');
  } else if (claim.a > s.cursor) {
    if (s.highWater - wX > cfg.tol) return 'CLOCK_ERROR';
    advanceTo(s, claim.a, 'ONLINE');
    start = claim.a;
  } else {
    if (s.cursor > claim.a && explainAhead(s, claim.a, s.cursor) === 'UNEXPLAINED') return 'AHEAD';
    start = s.cursor;
  }
  if (aProven && b !== undefined && b <= claim.a!) return 'ZERO';
  if (showDone) {
    if (aProven && b !== undefined && realCovered(s, claim.a!, b)) return 'COVERED';
    return 'AHEAD'; // F07-R3-REV-01
  }
  if (b !== undefined && start > b) { // F07-R3-REV-02 cross-axis compare
    if (aProven && realCovered(s, claim.a!, b)) return 'COVERED';
    return 'AHEAD';
  }
  if (aProven && start > claim.a! && !realCovered(s, claim.a!, start)) return 'AHEAD'; // dead-code demand
  if (!openOfflineR3(s, start, cfg)) { freeze(s, 'SAVE_CORRUPT'); return 'FROZEN'; }
  return 'OWNED';
}

function consumeClaim(s: ModelState, i: number, outcome: string): void {
  const claim = s.claims[i];
  if (!claim) return;
  claim.consumed = true;
  claim.outcome = outcome;
}

function mapReceiptR3(s: ModelState, ev: Extract<Event, { k: 'RECEIPT' }>, cfg: Config): Mapping {
  const req = s.request;
  if (!req) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
  if (req.born === 'CURSOR') return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
  const m = ev.m;
  const w = ev.w;
  // R3 §6.4.2 branch 3: current PF generation is used directly (lineage is only
  // consulted by adClockNow); no request-line preference.
  if (s.visible && s.time.mode === 'PF' && s.time.active && SAFE(m) && m >= s.time.active.m) {
    if (w !== undefined) {
      if (!SAFE(w)) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
      if (s.highWater - w > cfg.tol) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
      if (Math.abs((m - s.time.active.m) - (w - s.time.active.w)) > cfg.tol) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
    }
    const L = s.time.active.L + (m - s.time.active.m);
    return SAFE(L) ? { ok: true, logical: L, source: 'GEN_LINEAR' } : { ok: false, reason: 'AD_TIME_UNVERIFIED' };
  }
  const aw = s.time.away;
  if (!s.visible && aw && SAFE(w)) {
    if (s.highWater - w > cfg.tol) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
    const offset = w - aw.startWall;
    if (offset < 0) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
    if (SAFE(m) && m >= aw.startMono && Math.abs(offset - (m - aw.startMono)) > cfg.tol) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
    const L = aw.startedAt + offset;
    return SAFE(L) ? { ok: true, logical: L, source: 'AWAY_WALL' } : { ok: false, reason: 'AD_TIME_UNVERIFIED' };
  }
  return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
}

function adClockNowR3(s: ModelState, m: number, w: number, cfg: Config): number | undefined {
  const req = s.request;
  if (!req || req.born !== 'PROVEN' || !req.anchor) return undefined;
  if (s.visible && s.time.mode === 'PF' && !req.broken && SAFE(m) && m >= req.anchor.m) {
    return req.anchor.L + (m - req.anchor.m);
  }
  const aw = s.time.away;
  if (!s.visible && aw && SAFE(w)) {
    if (s.highWater - w > cfg.tol) return undefined;
    const offset = w - aw.startWall;
    if (offset < 0) return undefined;
    if (SAFE(m) && m >= aw.startMono && Math.abs(offset - (m - aw.startMono)) > cfg.tol) return undefined;
    return aw.startedAt + offset;
  }
  return undefined;
}

function finishR3(s: ModelState, code: string): void {
  const req = s.request;
  if (!req) return;
  if (TERMINAL.has(req.status) || req.status === 'COMPLETED') return;
  req.status = code === 'AD_CANCELLED' ? 'CANCELLED' : 'FAILED';
  req.failureCode = code;
  s.lastTerminalSeq = req.seq;
  s.pendingReceipt = undefined;
  s.receipt = undefined;
  s.session = undefined;
  s.watchdog = undefined;
  pushDiag(s, code);
}

function processReceiptR3(s: ModelState): void {
  const pr = s.pendingReceipt;
  if (!pr) return;
  if (!s.visible || s.offline) return;
  const req = s.request;
  if (!req || req.id !== pr.requestId) { s.pendingReceipt = undefined; return; }
  if (TERMINAL.has(req.status)) { s.pendingReceipt = undefined; s.receipt = undefined; return; }
  if (pr.result !== 'COMPLETED') { finishR3(s, pr.result === 'CANCELLED' ? 'AD_CANCELLED' : 'AD_UNAVAILABLE'); return; }
  const mp = pr.mapping;
  if (!mp.ok) { finishR3(s, mp.reason); return; }
  if (mp.logical < req.createdAt || mp.logical > req.expiresAt) { finishR3(s, 'AD_EXPIRED'); return; }
  if (s.cursor < mp.logical) advanceTo(s, mp.logical, 'AD_MAPPING');
  req.status = 'COMPLETED';
  req.completedAt = mp.logical;
  req.mappingSource = mp.source;
  req.status = 'REWARDED';
  commitCompletedReward(s);
  s.pendingReceipt = undefined;
  s.receipt = undefined;
  s.session = undefined;
  s.watchdog = undefined;
}

/** R3 arbitrate: markEvidenceLost without a terminal (F07-R3-REV-04 deadlock). */
function arbitrateR3(s: ModelState, m: number, w: number, cfg: Config, port: PortKind): void {
  if (s.pendingReceipt) processReceiptR3(s);
  const req = s.request;
  if (!req || s.offline || !s.visible) return;
  if (req.status === 'COMPLETED') {
    req.status = 'REWARDED';
    commitCompletedReward(s);
    s.pendingReceipt = undefined;
    s.session = undefined;
    s.watchdog = undefined;
    return;
  }
  if (req.status !== 'CREATED' && req.status !== 'SHOWING') return;
  const alive = s.session !== undefined && s.session.requestId === req.id && !s.session.settled;
  if (alive) {
    if (req.born === 'CURSOR') {
      if (s.cursor > req.expiresAt) finishR3(s, 'AD_EXPIRED');
      return;
    }
    const now = adClockNowR3(s, m, w, cfg);
    if (now === undefined) { pushDiag(s, 'EVIDENCE_LOST'); return; } // never terminates in foreground
    if (now > req.expiresAt) finishR3(s, 'AD_EXPIRED');
    return;
  }
  if (req.born === 'CURSOR') {
    if (s.cursor > req.expiresAt) finishR3(s, 'AD_EXPIRED');
    return;
  }
  if (port === 'formal' && req.status === 'SHOWING') finishR3(s, 'AD_ABANDONED');
}

/** R3 §9 migration gate: deferral and the OBS-A guard share one else branch. */
function migrateR3(s: ModelState): void {
  if (!s.migrateRequested) return;
  if (!s.visible || s.hideQueue > 0 || s.claims.some(c => !c.consumed)) { pushDiag(s, 'MIGRATION_DEFERRED'); return; }
  if (s.offline) { pushDiag(s, 'MIGRATION_DEFERRED'); return; }
  if (adActive(s)) { pushDiag(s, 'MIGRATION_DEFERRED'); return; } // guard bypass (F07-R3-REV-11)
  s.configVersion += 1;
  s.migrateRequested = false;
  pushDiag(s, 'MIGRATED');
}

function applyRestoreStepR3(s: ModelState, ev: Extract<Event, { k: 'RESTORE_STEP' }>, cfg: Config, port: PortKind): void {
  const r = s.restore;
  if (!r) return;
  const m = ev.m;
  const w = ev.w;
  switch (r.step) {
    case 'START': {
      // R3 PF-1a misstatement: H - w <= tol on the recovery path
      if (!SAFE(w) || !Number.isSafeInteger(m) || m < 0 || s.highWater - w > cfg.tol) {
        s.clockFrozen = true;
        s.phase = 'ERROR';
        s.restore = undefined;
        return;
      }
      if (!s.offline && r.synth && w > s.cursor) {
        if (!openOfflineR3(s, s.cursor, cfg)) { freeze(s, 'SAVE_CORRUPT'); s.restore = undefined; return; }
      }
      r.step = s.offline ? 'LOCK' : 'CONCLUDE';
      return;
    }
    case 'LOCK': {
      if (s.offline && s.offline.target === undefined) s.offline.target = Math.min(w, s.offline.deadline);
      r.step = 'ADV_OFFLINE';
      return;
    }
    case 'ADV_OFFLINE': {
      if (s.offline && s.offline.target !== undefined && s.cursor < s.offline.target) advanceTo(s, s.offline.target, 'OFFLINE_REPORT');
      if (!s.visible) { s.phase = 'BACKGROUND'; s.restore = undefined; return; }
      r.step = 'ADV_WORLD';
      return;
    }
    case 'ADV_WORLD': {
      const worldAtSample = r.snapWall + Math.max(0, m - r.snapMono);
      const worldTarget = Math.max(s.cursor, worldAtSample);
      if (Number.isSafeInteger(worldAtSample) && worldTarget === worldAtSample && Math.abs(w - worldAtSample) <= cfg.tol) {
        r.basis = { L: worldAtSample, m, w };
      } else r.basis = null;
      if (worldTarget > s.cursor) advanceTo(s, worldTarget, 'WORLD_ONLY');
      if (!s.visible) { s.phase = 'BACKGROUND'; s.restore = undefined; return; }
      r.step = 'FINAL';
      return;
    }
    case 'FINAL': {
      const session = s.offline;
      if (!session) { r.step = 'CONCLUDE'; return; }
      s.reports.push({ id: `${s.epoch}:report:${s.nextSeq}`, startedAt: session.startedAt, endedAt: s.cursor, deadline: session.deadline });
      s.offline = undefined;
      if (!s.visible) { s.phase = 'BACKGROUND'; s.restore = undefined; return; }
      r.step = 'CONCLUDE';
      return;
    }
    case 'CONCLUDE': {
      // R3 order: concludeAdsOnRecovery BEFORE resumeAdTime (F07-R3-REV-08)
      arbitrateR3(s, m, w, cfg, port);
      r.step = 'RESUME';
      return;
    }
    case 'RESUME': {
      resumeR3(s, r.showVersion, m, w, r.basis, cfg);
      r.step = 'MIGRATE';
      return;
    }
    case 'MIGRATE': {
      migrateR3(s);
      s.phase = s.visible ? 'RUNNING' : 'BACKGROUND';
      s.restore = undefined;
      return;
    }
    default:
      s.restore = undefined;
  }
}

export function stepR3(sIn: ModelState, ev: Event, cfg: Config, port: PortKind): StepResult {
  const s = clone(sIn);
  try {
    switch (ev.k) {
      case 'HIDE': { enqueueHideR3(s, ev.m, ev.w, cfg); return { s }; }
      case 'SHOW': { enqueueShowR3(s, ev.m, ev.w, cfg); return { s }; }
      case 'DEQUEUE_HIDE': {
        if (s.hideQueue <= 0) return { s: sIn, rejected: 'NO_TASK' };
        s.hideQueue -= 1;
        const clock = sampleClockR3(s, ev.m, ev.w, cfg);
        if ('err' in clock) { pushDiag(s, 'HIDE_CLOCK_ERROR'); return { s }; } // claim kept, retry reuses immutable wall
        const idx = s.claims.findIndex(c => !c.consumed);
        if (idx < 0) return { s };
        const claim = s.claims[idx]!;
        // R3 §5.5 uses the single scalar `latestShow` (last SHOW notification),
        // not the claim-paired SHOW (F07-R3-REV-10).
        const shows = s.notifications.filter(n => n.kind === 'SHOW');
        const latestShow = shows.length > 0 ? shows[shows.length - 1] : undefined;
        const r = ensureOwnershipR3(s, idx, latestShow ? latestShow.logical : undefined, false, ev.m, ev.w, cfg);
        if (r === 'AHEAD') { markAhead(s); return { s }; }
        if (r === 'CLOCK_ERROR') { pushDiag(s, 'HIDE_CLOCK_ERROR'); return { s }; }
        if (r === 'FROZEN') return { s };
        consumeClaim(s, idx, r);
        return { s };
      }
      case 'DEQUEUE_SHOW': {
        if (s.showTasks.length === 0) return { s: sIn, rejected: 'NO_TASK' };
        const vShow = s.showTasks.shift()!;
        for (let i = 0; i < s.claims.length; i += 1) {
          const claim = s.claims[i]!;
          if (claim.consumed || claim.version >= vShow) continue;
          const notif = showNotification(s, vShow);
          const r = ensureOwnershipR3(s, i, notif ? notif.logical : undefined, true, ev.m, ev.w, cfg); // showDone=true (REV-01)
          if (r === 'AHEAD') { markAhead(s); return { s }; }
          if (r === 'CLOCK_ERROR') continue;
          if (r === 'FROZEN') return { s };
          consumeClaim(s, i, r);
        }
        // R3 version arbitration: a stale SHOW does not run the restore (REV-10).
        if (vShow !== s.version) return { s };
        if (port === 'formal') {
          if (s.persistence !== 'READY') return { s };
          s.restore = { step: 'START', synth: false, snapWall: ev.w, snapMono: ev.m, basis: null, showVersion: vShow };
          return { s };
        }
        const notif = showNotification(s, vShow);
        const m = notif ? notif.mono : ev.m;
        const w = notif ? notif.wall : ev.w;
        if (s.phase === 'RUNNING' && !s.offline) { resumeR3(s, vShow, m, w, null, cfg); return { s }; }
        if (s.offline) { s.phase = 'OFFLINE_SETTLING'; return { s }; }
        return { s };
      }
      case 'RESTORE_STEP': {
        if (!s.restore) return { s: sIn, rejected: 'NO_RESTORE' };
        applyRestoreStepR3(s, ev, cfg, port);
        return { s };
      }
      case 'TICK':
      case 'CMD':
      case 'BEGIN_AD': {
        if (s.phase !== 'RUNNING') return { s: sIn, rejected: 'NOT_RUNNING' };
        if (s.persistence !== 'READY') return { s: sIn, rejected: s.clockFrozen ? 'CLOCK_ERROR' : 'FROZEN' };
        if (s.deleted) return { s: sIn, rejected: 'DELETED' };
        if (fifoBusy(s)) return { s: sIn, rejected: 'BUSY' };
        if (ev.k === 'CMD' && adActive(s)) return { s: sIn, rejected: 'AD_IN_PROGRESS' };
        const entryM = ev.m;
        const entryW = ev.w;
        const clock = sampleClockR3(s, entryM, entryW, cfg);
        if ('err' in clock) return { s: sIn, rejected: clock.err };
        advanceTo(s, clock.target, 'ONLINE');
        if (ev.k === 'BEGIN_AD') {
          if (adActive(s)) return { s: sIn, rejected: 'AD_IN_PROGRESS' };
          let born: 'PROVEN' | 'CURSOR' = 'CURSOR';
          let anchor: { L: number; m: number; w: number } | undefined;
          const t = s.time;
          if (t.mode === 'PF' && t.active && entryM >= t.active.m &&
              (s.highWater - entryW) <= cfg.tol &&
              Math.abs((entryM - t.active.m) - (entryW - t.active.w)) <= cfg.tol) {
            born = 'PROVEN';
            anchor = { L: t.active.L + (entryM - t.active.m), m: entryM, w: entryW };
          }
          const createdAt = born === 'PROVEN' ? anchor!.L : s.cursor;
          const expiresAt = createdAt + cfg.timeout;
          if (!SAFE(expiresAt) || !SAFE(createdAt)) return { s: sIn, rejected: 'NUMERIC_LIMIT' };
          const seq = s.nextSeq;
          s.request = {
            id: `${s.epoch}:ad:${seq}`, seq, status: 'CREATED', createdAt, expiresAt,
            born, ...(anchor ? { anchor } : {}), createdMono: entryM, targetKind: ev.target, quotaDay: 0,
          };
          s.nextSeq += 1;
        }
        arbitrateR3(s, entryM, entryW, cfg, port);
        return { s };
      }
      case 'LAUNCH': {
        const req = s.request;
        if (!req || req.status !== 'CREATED') return { s: sIn, rejected: 'NO_REQUEST' };
        s.session = { requestId: req.id, settled: false, startedMono: ev.m, startedWall: ev.w };
        req.status = 'SHOWING';
        s.watchdog = { requestId: req.id, dueMono: req.createdMono + (req.expiresAt - req.createdAt) + 5000 };
        return { s };
      }
      case 'RECEIPT': {
        const req = s.request;
        if (!req || !s.session || s.session.requestId !== req.id || s.session.settled) return { s: sIn, rejected: 'NO_SESSION' };
        s.session.settled = true;
        const mapping = mapReceiptR3(s, ev, cfg);
        s.receipt = { requestId: req.id, result: ev.result, ...(ev.m === undefined ? {} : { mono: ev.m }), ...(ev.w === undefined ? {} : { wall: ev.w }), mapping, highWater: s.highWater };
        s.pendingReceipt = { ...s.receipt };
        s.watchdog = undefined;
        return { s };
      }
      case 'WATCHDOG': {
        if (!s.watchdog || !s.request || s.watchdog.requestId !== s.request.id) return { s: sIn, rejected: 'NO_WATCHDOG' };
        if (ev.m < s.watchdog.dueMono) return { s: sIn, rejected: 'NOT_DUE' };
        s.watchdog = undefined;
        if (s.clockFrozen || s.persistence !== 'READY') return { s };
        if (!s.session || s.session.settled) return { s };
        finishR3(s, 'AD_ABANDONED');
        return { s };
      }
      case 'RECOVER': {
        if (s.persistence !== 'FROZEN') return { s: sIn, rejected: 'CONCURRENT_RECOVERY_STATE_CHANGED' };
        if (s.diag.includes('AHEAD_UNEXPLAINED')) return { s, notes: ['PENDING_RECOVERY_REQUIRED'] };
        if (ev.recovered === 'NONE') return { s };
        s.persistence = 'READY';
        s.storageReason = undefined;
        s.clockFrozen = false;
        if (port === 'formal') {
          s.restore = { step: 'START', synth: true, snapWall: ev.w, snapMono: ev.m, basis: null, showVersion: s.version };
        } else {
          s.phase = s.offline ? 'OFFLINE_SETTLING' : 'RUNNING';
        }
        return { s };
      }
      case 'CRASH': {
        s.time = { mode: 'UN', anchors: [], gen: s.time.gen + 1, fallback: { C: s.cursor, m: ev.m } };
        s.session = undefined;
        s.receipt = undefined;
        s.pendingReceipt = undefined;
        s.watchdog = undefined;
        s.advanceLedger = [];
        s.basisLedger = [];
        s.restore = undefined;
        s.persistence = 'READY';
        s.clockFrozen = false;
        pushDiag(s, 'COLD_START');
        if (port === 'formal') {
          s.restore = { step: 'START', synth: true, snapWall: ev.w, snapMono: ev.m, basis: null, showVersion: s.version };
        } else {
          s.phase = s.offline ? 'OFFLINE_SETTLING' : 'RUNNING';
        }
        return { s };
      }
      case 'MIGRATE': {
        if (fifoBusy(s)) return { s: sIn, rejected: 'BUSY' };
        s.migrateRequested = true;
        migrateR3(s);
        return { s };
      }
      case 'DELETE': {
        if (s.phase !== 'RUNNING' || s.persistence !== 'READY') return { s: sIn, rejected: 'NOT_RUNNING' };
        s.deleted = true;
        s.request = undefined;
        s.session = undefined;
        s.receipt = undefined;
        s.pendingReceipt = undefined;
        s.watchdog = undefined;
        s.claims = [];
        s.time = { mode: 'UN', anchors: [], gen: s.time.gen + 1, fallback: { C: s.cursor, m: ev.m } };
        return { s };
      }
      case 'NEWGEN': {
        s.deleted = false;
        s.epoch += 1;
        s.cursor = ev.w;
        s.highWater = ev.w;
        s.offline = undefined;
        s.claims = [];
        s.request = undefined;
        s.session = undefined;
        s.receipt = undefined;
        s.pendingReceipt = undefined;
        s.watchdog = undefined;
        s.time = { mode: 'PF', anchors: [{ gen: ++s.time.gen, L: ev.w, m: ev.m, w: ev.w }], gen: s.time.gen, active: { L: ev.w, m: ev.m, w: ev.w } };
        s.phase = 'RUNNING';
        s.persistence = 'READY';
        return { s };
      }
      default:
        return { s: sIn, rejected: 'UNKNOWN_EVENT' };
    }
  } catch (error) {
    return { s: sIn, rejected: `FAULT:${(error as Error).message}` };
  }
}
