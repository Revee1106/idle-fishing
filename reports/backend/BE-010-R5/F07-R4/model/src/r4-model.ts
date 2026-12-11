// BE-010-R5-A2-F07-R4 candidate reference model (design-level, NOT production).
// Implements the F07-R4 rules: two-axis separation (business C / ad L), three-stage
// responsibility handover, request-line ad evidence, bounded EVIDENCE_LOST exit,
// exact first-alignment birth, split clock gates, and split migration gates.
import {
  SAFE, clone, businessDay,
  type Config, type Event, type ModelState, type PortKind, type StepResult, type Mapping,
} from './types.ts';
import {
  advanceTo, closeActive, projectBasis, openOffline, freeze, markAhead, pushDiag,
  findNotifications, showNotification, showLogicalAt, explainAhead, commitCompletedReward,
  settleOffline, advanceWorldOnly, reportIdFor,
} from './engine-common.ts';

const ACTIVE = new Set(['CREATED', 'SHOWING', 'COMPLETED']);
const TERMINAL = new Set(['REWARDED', 'FAILED', 'CANCELLED']);

/** NEGATIVE_CONTROL-only mutations. Defaults are all false (candidate behavior). */
export interface R4Options {
  showDoneOnShowTask?: boolean;   // MUT-01: R3 showTask(showDone=true) shortcut
  wallFallbackStart?: boolean;    // MUT-02: R3 start=max(C,sampledWall) on a==undefined
  crossAxisCheck?: boolean;       // MUT-03: R3 start>b and realCovered(a,start) demands
  evidenceLostBlocking?: boolean; // MUT-04: R3 foreground EVIDENCE_LOST without terminal
  birthCursorOnly?: boolean;      // MUT-05: R3 createAdRequest birth binding without exact C==w
  recoveryTolGate?: boolean;      // MUT-06: R3 unified H-w<=tol recovery gate
  migrateIgnoreGates?: boolean;   // MUT-07: wrong migration despite open responsibility
  receiptDoubleWrite?: boolean;   // MUT-08: consistent corruption of receipt AND pendingReceipt
  finalClearsSession?: boolean;   // MUT-09: REW-01 legacy behavior — FINAL while hidden closes
                                  // the session and leaves the hidden interval unowned (INV-T06)
  lockExtendsTarget?: boolean;    // MUT-10: withdrawn R4 candidate — the locked target is
                                  // extended by a later SHOW (frozen target must stay immutable)
  recoverSynthesizesOffline?: boolean; // MUT-11: MR3-P1-01 legacy — same-process RECOVER
                                  // synthesizes a new offline in the background (forbidden)
  skipWorldTail?: boolean;        // MUT-12: MR3-P2-01 legacy — post-final SHOW skips the
                                  // WORLD_ONLY tail persistence (forbidden)
  newgenInheritsOld?: boolean;    // MUT-13: MR2-P1-02 legacy — NEWGEN keeps old reports/quota
  reuseObjectSeq?: boolean;       // MUT-14: MR2-P1-03 legacy — offline/report reuse ad nextSeq
  genChangeClearsQuota?: boolean; // MUT-15: same-save clock generation change wipes quota
}
const NO_OPTIONS: R4Options = {};

function adActive(s: ModelState): boolean {
  return !!s.request && ACTIVE.has(s.request.status);
}

function fifoBusy(s: ModelState): boolean {
  return s.hideQueue > 0 || s.showTasks.length > 0 || s.restore !== undefined;
}

function enqueueHide(s: ModelState, m: number, w: number, cfg: Config): void {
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

function enqueueShow(s: ModelState, m: number, w: number, cfg: Config): void {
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

function sampleClock(s: ModelState, m: number, w: number, cfg: Config): { target: number } | { err: string } {
  if (!SAFE(m) || !SAFE(w)) return { err: 'CLOCK_ERROR' };
  if (s.highWater - w > cfg.tol) return { err: 'CLOCK_ERROR' }; // BE-009 online gate (tolerance on rollback)
  const t = s.time;
  if (t.mode === 'PF' && t.active) {
    if (m < t.active.m) invalidateForeground(s, m);
  }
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

function invalidateForeground(s: ModelState, m: number): void {
  if (s.time.active) closeActive(s, m);
  s.time.suspended = undefined;
  s.time.mode = 'UN';
  s.time.fallback = { C: s.cursor, m: SAFE(m) ? m : 0 };
  if (s.request && s.request.born === 'PROVEN' && ACTIVE.has(s.request.status)) s.request.broken = true;
}

/** Apply a legal PF establishment (only five evidence sources reach here). */
function establishPF(s: ModelState, source: string, basis: { L: number; m: number; w: number }, m: number, w: number, cfg: Config): boolean {
  const L = projectBasis(basis, m, w, cfg, s.highWater);
  if (L === undefined) {
    s.time.suspended = basis === s.time.active ? undefined : { ...basis };
    s.time.mode = 'UN';
    s.time.fallback = { C: s.cursor, m };
    return false;
  }
  if (s.time.active) closeActive(s, m);
  s.time.active = { L, m, w };
  s.time.anchors.push({ gen: ++s.time.gen, L, m, w });
  if (s.time.anchors.length > 8) s.time.anchors.splice(0, s.time.anchors.length - 8);
  s.time.suspended = undefined;
  s.time.mode = 'PF';
  s.basisLedger.push({ gen: s.time.gen, source, oldL: basis.L, newL: L, atMono: m, C: s.cursor });
  if (s.basisLedger.length > 16) s.basisLedger.splice(0, s.basisLedger.length - 16);
  return true;
}

function resumeAdTime(s: ModelState, version: number, m: number, w: number, basis: { L: number; m: number; w: number } | null, cfg: Config): void {
  if (!s.visible || version !== s.version) return;
  s.time.away = undefined; // a matching SHOW ends the background interval
  const source = basis ?? s.time.active ?? s.time.suspended;
  if (!source) {
    s.time.mode = 'UN';
    s.time.fallback = { C: s.cursor, m };
    return;
  }
  const L = projectBasis(source, m, w, cfg, s.highWater);
  if (L === undefined) {
    s.time.suspended = source;
    if (s.time.active) closeActive(s, m);
    s.time.mode = 'UN';
    s.time.fallback = { C: s.cursor, m };
    return;
  }
  if (basis === null && s.time.active !== undefined) return; // keep the current line (BE-010 resume rule)
  if (s.time.active) closeActive(s, m);
  s.time.active = { L, m, w };
  s.time.anchors.push({ gen: ++s.time.gen, L, m, w });
  if (s.time.anchors.length > 8) s.time.anchors.splice(0, s.time.anchors.length - 8);
  s.time.suspended = undefined;
  s.time.mode = 'PF';
  s.basisLedger.push({ gen: s.time.gen, source: basis === null ? 'resume' : 'resume-basis', oldL: source.L, newL: L, atMono: m, C: s.cursor });
  if (s.basisLedger.length > 16) s.basisLedger.splice(0, s.basisLedger.length - 16);
}

/**
 * Three-stage responsibility handover (REV-01/02/03/07 fixed):
 * - business-axis start is always C (BE-009 openOffline); never max(C, wall);
 * - C > a needs explainAhead (ledger chain / report / projection), never a
 *   cross-axis realCovered(a, start) demand;
 * - real zero is b <= a on the L axis (both provable), not start vs b.
 */
function realCoveredReports(s: ModelState, x: number, y: number): boolean {
  return s.reports.some(r => r.startedAt <= x && r.endedAt >= y);
}

function ensureOwnership(s: ModelState, claimIndex: number, bShow: number | undefined, cfg: Config, opts: R4Options = NO_OPTIONS, showDone = false, mX = 0, wX = 0): 'OWNED' | 'ZERO' | 'AHEAD' | 'CLOCK_ERROR' | 'FROZEN' | 'NOOP' | 'TAIL' {
  if (s.persistence === 'FROZEN') return 'FROZEN';
  const claim = s.claims[claimIndex];
  if (!claim || claim.consumed) return 'NOOP';
  // MR3: a same-process recovery tail already owns the hidden interval; it must not
  // be converted into a new offline session or a new allowance.
  if (s.tail && !s.offline) return 'TAIL';
  if (s.offline) {
    if (s.offline.startedAt <= s.cursor) return 'OWNED';
    return explainAhead(s, s.cursor, s.offline.startedAt) === 'UNEXPLAINED' ? 'AHEAD' : 'OWNED';
  }
  if (claim.a !== undefined && bShow !== undefined && bShow <= claim.a) return 'ZERO';
  let start = s.cursor;
  if (claim.a !== undefined) {
    if (claim.a > s.cursor) {
      // BE-009 online gate on the *current* sample before any ONLINE advance
      if (s.highWater - wX > cfg.tol) return 'CLOCK_ERROR';
      advanceTo(s, claim.a, 'ONLINE');
      start = claim.a;
    } else if (claim.a < s.cursor) {
      if (explainAhead(s, claim.a, s.cursor) === 'UNEXPLAINED') return 'AHEAD';
    }
  } else {
    pushDiag(s, 'HIDE_SAMPLE_UNPROVEN');
    if (opts.wallFallbackStart) {
      start = Math.max(s.cursor, claim.wall); // MUT-02: R3 wall fallback start
      if (start > s.cursor) return 'CLOCK_ERROR';
    }
  }
  if (opts.showDoneOnShowTask && showDone) {
    // MUT-01: R3 showTask shortcut — any uncovered non-zero claim freezes
    if (showDone && !(claim.a !== undefined && bShow !== undefined && realCoveredReports(s, claim.a, bShow))) return 'AHEAD';
  }
  if (opts.crossAxisCheck) {
    // MUT-03: R3 cross-axis comparisons
    if (bShow !== undefined && start > bShow) {
      if (claim.a !== undefined && realCoveredReports(s, claim.a, bShow)) return 'ZERO';
      return 'AHEAD';
    }
    if (claim.a !== undefined && start > claim.a && !realCoveredReports(s, claim.a, start)) return 'AHEAD';
  }
  if (!openOffline(s, start, cfg, 'be009', opts.reuseObjectSeq === true)) return 'CLOCK_ERROR';
  return 'OWNED';
}

function consumeClaim(s: ModelState, i: number, outcome: string): void {
  const claim = s.claims[i];
  if (!claim) return;
  claim.consumed = true;
  claim.outcome = outcome;
}

function mapReceipt(s: ModelState, ev: Extract<Event, { k: 'RECEIPT' }>, cfg: Config): Mapping {
  const req = s.request;
  if (!req) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
  if (req.born === 'CURSOR') return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
  const m = ev.m;
  const w = ev.w;
  // 1) front linear on the request's own creation generation (strict same line)
  if (s.visible && s.time.mode === 'PF' && req.anchor && !req.broken && SAFE(m) && m >= req.anchor.m) {
    if (w !== undefined) {
      if (!SAFE(w)) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
      if (s.highWater - w > cfg.tol) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
      if (Math.abs((m - req.anchor.m) - (w - req.anchor.w)) > cfg.tol) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
    }
    const L = req.anchor.L + (m - req.anchor.m);
    if (!SAFE(L)) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
    return { ok: true, logical: L, source: 'FRONT_LINEAR' };
  }
  // 2) background wall-axis evidence (BE-010 frozen away semantics)
  const aw = s.time.away;
  if (!s.visible && aw && SAFE(w)) {
    if (s.highWater - w > cfg.tol) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
    const offset = w - aw.startWall;
    if (offset < 0) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
    if (SAFE(m) && m >= aw.startMono && Math.abs(offset - (m - aw.startMono)) > cfg.tol) {
      return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
    }
    const L = aw.startedAt + offset;
    return SAFE(L) ? { ok: true, logical: L, source: 'AWAY_WALL' } : { ok: false, reason: 'AD_TIME_UNVERIFIED' };
  }
  return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
}

function adClockNow(s: ModelState, m: number, w: number, cfg: Config): number | undefined {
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

function finishRequest(s: ModelState, code: string): void {
  const req = s.request;
  if (!req) return;
  if (TERMINAL.has(req.status) || req.status === 'COMPLETED') return; // COMPLETED is never downgraded
  req.status = code === 'AD_CANCELLED' ? 'CANCELLED' : 'FAILED';
  req.failureCode = code;
  s.lastTerminalSeq = req.seq;
  s.pendingReceipt = undefined;
  s.receipt = undefined;
  s.session = undefined;
  s.watchdog = undefined;
  if (code === 'AD_TIME_UNVERIFIED' || code === 'AD_ABANDONED' || code === 'AD_EXPIRED') pushDiag(s, code);
}

function processReceipt(s: ModelState, cfg: Config): void {
  const pr = s.pendingReceipt;
  if (!pr) return;
  if (!s.visible || s.offline) return; // BE-010: background receipts wait for SHOW catch-up
  const req = s.request;
  if (!req || req.id !== pr.requestId) { s.pendingReceipt = undefined; return; }
  if (TERMINAL.has(req.status)) { s.pendingReceipt = undefined; s.receipt = undefined; return; }
  if (pr.result !== 'COMPLETED') {
    finishRequest(s, pr.result === 'CANCELLED' ? 'AD_CANCELLED' : 'AD_UNAVAILABLE');
    return;
  }
  const mp = pr.mapping;
  if (!mp.ok) { finishRequest(s, mp.reason); return; }
  if (mp.logical < req.createdAt || mp.logical > req.expiresAt) { finishRequest(s, 'AD_EXPIRED'); return; }
  if (s.cursor < mp.logical) advanceTo(s, mp.logical, 'AD_MAPPING'); // advanceConfirmedTo
  req.status = 'COMPLETED';
  req.completedAt = mp.logical;
  req.mappingSource = mp.source;
  req.status = 'REWARDED'; // second physical commit, same FIFO task
  commitCompletedReward(s, cfg);
  s.pendingReceipt = undefined;
  s.receipt = undefined;
  s.session = undefined;
  s.watchdog = undefined;
}

/** Foreground arbitration; includes the bounded EVIDENCE_LOST exit (REV-04). */
function arbitrate(s: ModelState, m: number, w: number, cfg: Config, port: PortKind, opts: R4Options = NO_OPTIONS): void {
  if (s.pendingReceipt) processReceipt(s, cfg);
  const req = s.request;
  if (!req || s.offline || !s.visible) return;
  if (req.status === 'COMPLETED') {
    req.status = 'REWARDED';
    commitCompletedReward(s, cfg);
    s.pendingReceipt = undefined;
    s.session = undefined;
    s.watchdog = undefined;
    return;
  }
  if (req.status !== 'CREATED' && req.status !== 'SHOWING') return;
  const alive = s.session !== undefined && s.session.requestId === req.id && !s.session.settled;
  if (alive) {
    if (req.born === 'CURSOR') {
      if (s.cursor > req.expiresAt) finishRequest(s, 'AD_EXPIRED');
      return;
    }
    const now = adClockNow(s, m, w, cfg);
    if (now === undefined) {
      if (opts.evidenceLostBlocking) { pushDiag(s, 'EVIDENCE_LOST'); return; } // MUT-04: no bounded terminal
      finishRequest(s, 'AD_ABANDONED');
      return;
    }
    if (now > req.expiresAt) finishRequest(s, 'AD_EXPIRED');
    return;
  }
  if (req.born === 'CURSOR') {
    if (s.cursor > req.expiresAt) finishRequest(s, 'AD_EXPIRED');
    return;
  }
  // A visible CREATED request is waiting for its scheduled launch; only a
  // live-looking SHOWING request without any in-memory session is evidence-lost
  // (cold start / recovery tail). Never kill a pre-launch request here.
  if (port === 'formal' && req.status === 'SHOWING') finishRequest(s, 'AD_ABANDONED');
}

function migrateGate(s: ModelState): 'OK' | 'DEFER' | 'FAILED' {
  if (!s.visible || s.hideQueue > 0 || s.claims.some(c => !c.consumed)) return 'DEFER';
  if (s.tail) return 'DEFER'; // a recovery tail owns an open interval (MR3)
  if (adActive(s)) return 'FAILED'; // BE10-OBS-A guard, kept as-is
  if (s.offline) return 'DEFER';
  return 'OK';
}

function runMigrate(s: ModelState): void {
  if (!s.migrateRequested) return; // no configuration change pending
  const gate = migrateGate(s);
  if (gate === 'OK') {
    s.configVersion += 1;
    s.migrateRequested = false;
    pushDiag(s, 'MIGRATED');
  } else if (gate === 'FAILED') {
    freeze(s, 'MIGRATION_FAILED');
  } else {
    pushDiag(s, 'MIGRATION_DEFERRED');
  }
}

function applyRestoreStep(s: ModelState, ev: Extract<Event, { k: 'RESTORE_STEP' }>, cfg: Config, port: PortKind, opts: R4Options = NO_OPTIONS): void {
  const r = s.restore;
  if (!r) return;
  const m = ev.m;
  const w = ev.w;
  switch (r.step) {
    case 'START': {
      // BE-009 formal recovery gate: strict wall >= highWater (zero rollback tolerance)
      const gateFailed = opts.recoveryTolGate
        ? (!SAFE(w) || !Number.isSafeInteger(m) || m < 0 || s.highWater - w > cfg.tol) // MUT-06
        : (!SAFE(w) || !Number.isSafeInteger(m) || m < 0 || w < s.highWater);
      if (gateFailed) {
        s.clockFrozen = true;
        s.phase = 'ERROR';
        s.restore = undefined;
        return;
      }
      if (!s.offline && r.synth === 'COLD' && w > s.cursor) {
        // Accepted cold-start synthesis (owner-accepted cross-restart limitation).
        if (!openOffline(s, s.cursor, cfg, 'be009', opts.reuseObjectSeq === true)) { freeze(s, 'SAVE_CORRUPT'); s.restore = undefined; return; }
      }
      if (!s.offline && r.synth !== 'COLD' && (w > s.cursor || r.synth === 'RECOVER')) {
        // MR3: post-final / uncertain-adoption responsibility is a WORLD_ONLY tail.
        // A same-process RECOVER never synthesizes a new offline session.
        if (!s.tail) {
          const lastClaim = [...s.claims].reverse().find(c => !c.consumed || c.outcome === 'TAIL');
          s.tail = {
            reason: r.synth === 'RECOVER' ? 'UNCERTAIN_ADOPTED' : 'RECOVERY_ONLY',
            originCursor: s.cursor,
            ...(lastClaim ? { claimVersion: lastClaim.version } : {}),
            persistedThrough: s.cursor,
          };
        }
        if (s.visible) {
          const worldTarget = Math.max(s.cursor, w);
          if (!opts.skipWorldTail && worldTarget > s.cursor) advanceWorldOnly(s, worldTarget);
          s.tail.persistedThrough = Math.max(s.tail.persistedThrough, s.cursor);
        } else if (opts.recoverSynthesizesOffline && r.synth === 'RECOVER') {
          // MUT-11: legacy bug — synthesize an offline session while still hidden.
          if (!openOffline(s, s.cursor, cfg, 'be009', opts.reuseObjectSeq === true)) { freeze(s, 'SAVE_CORRUPT'); s.restore = undefined; return; }
        } else {
          s.phase = 'BACKGROUND';
          s.restore = undefined;
          return;
        }
      }
      r.step = s.offline ? 'LOCK' : 'RESUME';
      return;
    }
    case 'LOCK': {
      // Frozen one-shot lock: the first SHOW fixes target=min(w,deadline); later
      // SHOWs never change it (save-validation.ts:518-526, advance.ts:25-30).
      // MUT-10 keeps the withdrawn R4 candidate monotone extension for the control.
      if (s.offline) {
        const limit = Math.min(w, s.offline.deadline);
        if (s.offline.target === undefined) s.offline.target = limit;
        else if (opts.lockExtendsTarget) s.offline.target = Math.max(s.offline.target, limit);
      }
      r.step = 'ADV_OFFLINE';
      return;
    }
    case 'ADV_OFFLINE': {
      // Frozen settlement: OFFLINE only up to the immutable locked target.
      if (s.offline && s.offline.target !== undefined) {
        settleOffline(s, s.offline.target);
      }
      if (!s.visible) { s.phase = 'BACKGROUND'; s.restore = undefined; return; } // interruption keeps the session
      r.step = 'ADV_WORLD';
      return;
    }
    case 'ADV_WORLD': {
      const worldAtSample = r.snapWall + Math.max(0, m - r.snapMono);
      const worldTarget = Math.max(s.cursor, worldAtSample);
      if (Number.isSafeInteger(worldAtSample) && worldTarget === worldAtSample &&
          Math.abs(w - worldAtSample) <= cfg.tol) {
        r.basis = { L: worldAtSample, m, w };
      } else r.basis = null;
      advanceWorldOnly(s, worldTarget); // no fishing gains; lostMs only beyond deadline
      if (!s.visible) { s.phase = 'BACKGROUND'; s.restore = undefined; return; }
      r.step = 'FINAL';
      return;
    }
    case 'FINAL': {
      const session = s.offline;
      if (!session) { r.step = 'RESUME'; return; }
      if (!s.visible && !opts.finalClearsSession) {
        // A hidden app must not finalize the interval; the open session (with its
        // immutable target) stays owned and a later visible recovery continues it.
        s.phase = 'BACKGROUND';
        s.restore = undefined;
        return;
      }
      const reportId = reportIdFor(session.id);
      const report = {
        id: reportId, sessionId: session.id, startedAt: session.startedAt, endedAt: s.cursor,
        deadline: session.deadline, settledUntil: session.settledUntil,
        ...(session.target === undefined ? {} : { target: session.target }),
        fromSession: true, adRewardGold: 100,
        claimExpiresAt: s.cursor + cfg.goldClaimWindowMs, adClaimed: false,
      };
      if (!s.visible) {
        // MUT-09 legacy: hidden final closes the session and leaves interval #2 unowned.
        s.reports.push(report);
        s.offline = undefined;
        s.phase = 'BACKGROUND';
        s.restore = undefined;
        return;
      }
      // Physical commit/result separation (MR3): the candidate is submitted first;
      // FINAL_IO decides OK / IO_FAIL / UNCERTAIN_APPLIED / UNCERTAIN_NOT_APPLIED.
      s.pendingFinal = { report, reportId };
      r.step = 'FINAL_WAIT';
      return;
    }
    case 'FINAL_WAIT': {
      // The physical commit result has not arrived yet; stay in the wait state.
      return;
    }
    case 'RESUME': {
      resumeAdTime(s, r.showVersion, m, w, r.basis, cfg);
      r.step = 'CONCLUDE';
      return;
    }
    case 'CONCLUDE': {
      arbitrate(s, m, w, cfg, port, opts);
      r.step = 'MIGRATE';
      return;
    }
    case 'MIGRATE': {
      // A visible restore tail has just persisted the WORLD_ONLY remainder; it no
      // longer blocks the (already gated) migration step.
      if (s.visible && !s.offline) s.tail = undefined;
      runMigrate(s);
      s.phase = s.visible ? 'RUNNING' : 'BACKGROUND';
      s.restore = undefined;
      return;
    }
    default:
      s.restore = undefined;
  }
}

export function step(sIn: ModelState, ev: Event, cfg: Config, port: PortKind, opts: R4Options = NO_OPTIONS): StepResult {
  const s = clone(sIn);
  try {
    switch (ev.k) {
      case 'HIDE': {
        enqueueHide(s, ev.m, ev.w, cfg);
        return { s };
      }
      case 'SHOW': {
        enqueueShow(s, ev.m, ev.w, cfg);
        return { s };
      }
      case 'DEQUEUE_HIDE': {
        if (s.hideQueue <= 0) return { s: sIn, rejected: 'NO_TASK' };
        s.hideQueue -= 1;
        const idx = s.claims.findIndex(c => !c.consumed);
        if (idx < 0) return { s };
        const claim = s.claims[idx]!;
        const paired = findNotifications(s, 'SHOW', claim.version);
        const b = paired ? paired.logical : undefined;
        const r = ensureOwnership(s, idx, b, cfg, opts, false, ev.m, ev.w);
        if (r === 'AHEAD') { markAhead(s); return { s }; }
        if (r === 'CLOCK_ERROR') { pushDiag(s, 'HIDE_CLOCK_ERROR'); return { s }; }
        if (r === 'FROZEN') return { s };
        consumeClaim(s, idx, r);
        return { s };
      }
      case 'DEQUEUE_SHOW': {
        if (s.showTasks.length === 0) return { s: sIn, rejected: 'NO_TASK' };
        const vShow = s.showTasks.shift()!;
        // take over every pending claim strictly older than this SHOW (REV-01 fix:
        // same ownership semantics as hideTask; no showDone shortcut)
        for (let i = 0; i < s.claims.length; i += 1) {
          const claim = s.claims[i]!;
          if (claim.consumed || claim.version >= vShow) continue;
          const notif = showNotification(s, vShow);
          const b = notif ? notif.logical : undefined;
          const r = ensureOwnership(s, i, b, cfg, opts, true, ev.m, ev.w);
          if (r === 'AHEAD') { markAhead(s); return { s }; }
          if (r === 'CLOCK_ERROR') continue; // keep for the next SHOW; retry resamples
          if (r === 'FROZEN') return { s };
          consumeClaim(s, i, r);
        }
        if (port === 'formal') {
          if (s.persistence !== 'READY') return { s };
          s.restore = { step: 'START', synth: 'NONE', snapWall: ev.w, snapMono: ev.m, basis: null, showVersion: vShow };
          return { s };
        }
        const notif = showNotification(s, vShow);
        const m = notif ? notif.mono : ev.m;
        const w = notif ? notif.wall : ev.w;
        if (s.tail && s.visible) {
          advanceWorldOnly(s, Math.max(s.cursor, w));
          s.tail = undefined;
        }
        if (s.phase === 'RUNNING' && !s.offline) {
          resumeAdTime(s, vShow, m, w, null, cfg);
          return { s };
        }
        if (s.offline) { s.phase = 'OFFLINE_SETTLING'; return { s }; } // custom-port settlement stays gated (IF-009)
        return { s };
      }
      case 'RESTORE_STEP': {
        if (!s.restore) return { s: sIn, rejected: 'NO_RESTORE' };
        applyRestoreStep(s, ev, cfg, port, opts);
        return { s };
      }
      case 'FINAL_IO': {
        const pf = s.pendingFinal;
        if (!pf) return { s: sIn, rejected: 'NO_PENDING_FINAL' };
        if (ev.outcome === 'OK' || ev.outcome === 'UNCERTAIN_APPLIED') {
          // The physical candidate is on disk (history may still be unconfirmed).
          s.reports.push(pf.report);
          s.offline = undefined;
          s.pendingFinal = undefined;
          if (ev.outcome === 'UNCERTAIN_APPLIED') freeze(s, 'SAVE_UNCERTAIN');
          // The report is confirmed but no legal RUNNING boundary exists yet: the
          // remaining interval is a WORLD_ONLY tail (no offline/allowance/gains).
          s.tail = {
            reason: 'POST_FINAL_COMMITTED', reportId: pf.reportId,
            originCursor: pf.report.endedAt, persistedThrough: s.cursor,
          };
          if (ev.outcome === 'UNCERTAIN_APPLIED' || !s.visible) {
            s.phase = 'BACKGROUND';
            s.restore = undefined;
            return { s };
          }
          if (s.restore?.step === 'FINAL_WAIT') s.restore.step = 'RESUME';
          return { s };
        }
        // IO_FAIL / UNCERTAIN_NOT_APPLIED: the report is not durable; keep the session.
        freeze(s, ev.outcome === 'IO_FAIL' ? 'SAVE_IO' : 'SAVE_UNCERTAIN');
        s.pendingFinal = undefined;
        s.restore = undefined;
        s.phase = 'BACKGROUND';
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
        const clock = sampleClock(s, entryM, entryW, cfg);
        if ('err' in clock) return { s: sIn, rejected: clock.err };
        advanceTo(s, clock.target, 'ONLINE');
        if (ev.k === 'BEGIN_AD') {
          if (adActive(s)) return { s: sIn, rejected: 'AD_IN_PROGRESS' };
          // Minimal design-level eligibility (frozen economy, docs/interfaces/19 §8.1):
          // business day of the accepted sample, UTC+8; day watermark never regresses.
          const day = businessDay(s.cursor, cfg.quotaTimezoneOffsetMinutes);
          if (day < s.quota.day) return { s: sIn, rejected: 'CLOCK_ERROR' };
          let reportRef: string | undefined;
          let goldReward: number | undefined;
          if (ev.target === 'GOLD') {
            const rep = ev.reportId ? s.reports.find(x => x.id === ev.reportId) : undefined;
            if (!rep || !(rep.adRewardGold > 0)) return { s: sIn, rejected: 'AD_UNAVAILABLE' };
            if (rep.adClaimed) return { s: sIn, rejected: 'ALREADY_CLAIMED' };
            // D-11: eligibility is fixed at initiation on the business C; a claim
            // window that lapses during playback does not void the locked reward.
            if (!(rep.claimExpiresAt > s.cursor)) return { s: sIn, rejected: 'AD_EXPIRED' };
            reportRef = rep.id;
            goldReward = rep.adRewardGold;
          } else if (ev.target === 'SPEED') {
            if ((s.quota.usedByDay[String(day)]?.SPEED ?? 0) >= cfg.speedDailyLimit) return { s: sIn, rejected: 'AD_LIMIT' };
          }
          let born: 'PROVEN' | 'CURSOR' = 'CURSOR';
          let anchor: { L: number; m: number; w: number } | undefined;
          const t = s.time;
          if (t.mode === 'PF' && t.active && entryM >= t.active.m &&
              (s.highWater - entryW) <= cfg.tol &&
              Math.abs((entryM - t.active.m) - (entryW - t.active.w)) <= cfg.tol) {
            born = 'PROVEN';
            anchor = { L: t.active.L + (entryM - t.active.m), m: entryM, w: entryW };
          } else if (!opts.birthCursorOnly && clock.target === entryW && s.cursor === entryW) {
            // exact C == w same-instant proof (covers the custom-port first alignment)
            born = 'PROVEN';
            anchor = { L: entryW, m: entryM, w: entryW };
            pushDiag(s, 'EXACT_ALIGN_BIRTH');
          }
          const createdAt = born === 'PROVEN' ? anchor!.L : s.cursor;
          const expiresAt = createdAt + cfg.timeout;
          if (!SAFE(expiresAt) || !SAFE(createdAt)) return { s: sIn, rejected: 'NUMERIC_LIMIT' };
          const seq = s.nextSeq;
          s.request = {
            id: `${s.epoch}:ad:${seq}`, seq, status: 'CREATED', createdAt, expiresAt,
            born, ...(anchor ? { anchor } : {}), createdMono: entryM, targetKind: ev.target, quotaDay: day,
            ...(reportRef === undefined ? {} : { reportRef }),
            ...(goldReward === undefined ? {} : { goldReward }),
          };
          s.nextSeq += 1;
          s.quota.day = Math.max(s.quota.day, day);
          if (born === 'PROVEN' && s.time.mode !== 'PF' && anchor) {
            // first alignment shares the same frozen sample; commit already established the cursor
            establishPF(s, 'first-align', anchor, entryM, entryW, cfg);
          }
        }
        arbitrate(s, entryM, entryW, cfg, port, opts);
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
        let mapping = mapReceipt(s, ev, cfg);
        if (opts.receiptDoubleWrite && mapping.ok) {
          // MUT-08: corrupt both stored copies identically (a same-state comparison
          // of receipt vs pendingReceipt cannot detect this; the independent
          // registration-time recompute in invariants.ts must).
          mapping = { ok: true, logical: mapping.logical + 1000, source: mapping.source };
        }
        s.receipt = { requestId: req.id, result: ev.result, ...(ev.m === undefined ? {} : { mono: ev.m }), ...(ev.w === undefined ? {} : { wall: ev.w }), mapping, highWater: s.highWater };
        s.pendingReceipt = { ...s.receipt, mapping: { ...mapping } };
        s.watchdog = undefined;
        return { s };
      }
      case 'WATCHDOG': {
        if (!s.watchdog || !s.request || s.watchdog.requestId !== s.request.id) return { s: sIn, rejected: 'NO_WATCHDOG' };
        if (ev.m < s.watchdog.dueMono) return { s: sIn, rejected: 'NOT_DUE' };
        s.watchdog = undefined;
        if (s.clockFrozen || s.persistence !== 'READY') return { s };
        if (!s.session || s.session.settled) return { s };
        finishRequest(s, 'AD_ABANDONED');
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
          // Same-process recovery NEVER synthesizes an offline session (MR3-P1-01).
          s.restore = { step: 'START', synth: 'RECOVER', snapWall: ev.w, snapMono: ev.m, basis: null, showVersion: s.version };
        } else if (s.offline) {
          s.phase = 'OFFLINE_SETTLING';
        } else if (s.tail) {
          if (s.visible) {
            advanceWorldOnly(s, Math.max(s.cursor, ev.w));
            s.tail = undefined;
            s.phase = 'RUNNING';
          } else s.phase = 'BACKGROUND';
        } else {
          s.phase = 'RUNNING';
        }
        return { s };
      }
      case 'CRASH': {
        // cold start: memory evidence is gone, persistence survives
        s.time = { mode: 'UN', anchors: [], gen: s.time.gen + 1, fallback: { C: s.cursor, m: ev.m } };
        s.session = undefined;
        s.receipt = undefined;
        s.pendingReceipt = undefined;
        s.watchdog = undefined;
        s.advanceLedger = [];
        s.basisLedger = [];
        s.restore = undefined;
        s.tail = undefined;
        s.pendingFinal = undefined;
        s.persistence = 'READY';
        s.clockFrozen = false;
        if (opts.genChangeClearsQuota) { s.quota = { day: businessDay(s.cursor, cfg.quotaTimezoneOffsetMinutes), usedByDay: {} }; s.reports = []; } // MUT-15
        pushDiag(s, 'COLD_START');
        if (port === 'formal') {
          // Accepted cold-start synthesis remains the sole frozen synthesize path.
          s.restore = { step: 'START', synth: 'COLD', snapWall: ev.w, snapMono: ev.m, basis: null, showVersion: s.version };
        } else {
          s.phase = s.offline ? 'OFFLINE_SETTLING' : 'RUNNING';
        }
        return { s };
      }
      case 'MIGRATE': {
        if (opts.migrateIgnoreGates) {
          // MUT-07: migrate while responsibility is still open (wrong behavior)
          s.configVersion += 1;
          s.migrateRequested = false;
          pushDiag(s, 'MIGRATED');
          return { s };
        }
        if (fifoBusy(s)) return { s: sIn, rejected: 'BUSY' };
        s.migrateRequested = true;
        runMigrate(s);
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
        s.tail = undefined;
        s.pendingFinal = undefined;
        s.time = { mode: 'UN', anchors: [], gen: s.time.gen + 1, fallback: { C: s.cursor, m: ev.m } };
        return { s };
      }
      case 'NEWGEN': {
        // MR2-P1-02: only a confirmed DELETED save may start a new generation; the
        // new epoch clears reports, quota, identity sequences and every in-memory ad
        // artifact. Same-save clock generation changes (CRASH) do NOT clear them.
        if (!s.deleted && !opts.newgenInheritsOld) return { s: sIn, rejected: 'NOT_DELETED' };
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
        s.tail = undefined;
        s.pendingFinal = undefined;
        if (!opts.newgenInheritsOld) {
          s.reports = [];
          s.quota = { day: businessDay(ev.w, cfg.quotaTimezoneOffsetMinutes), usedByDay: {} };
          s.rewards = { gold: 0, quota: 0, completed: 0, rewarded: 0 };
          s.nextSeq = 1;
          s.nextObjectSeq = 1;
          s.lastTerminalSeq = 0;
        }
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
