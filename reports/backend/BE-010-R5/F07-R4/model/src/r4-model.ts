// BE-010-R5-A2-F07-R4 candidate reference model (design-level, NOT production).
// Implements the F07-R4 rules: two-axis separation (business C / ad L), three-stage
// responsibility handover, request-line ad evidence, bounded EVIDENCE_LOST exit,
// exact first-alignment birth, split clock gates, and split migration gates.
import {
  SAFE, clone, businessDay,
  type Config, type Event, type ModelState, type PortKind, type StepResult, type Mapping,
  type PendingTx, type TxKind, type TxOutcome, type TxResume,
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
  /** RV6 WP-B: stage every key physical commit and wait for TX_IO. Default false
   *  keeps the prior atomic-equivalent behavior, whose two ad commits are still
   *  recorded as two separate txLog entries (never a single atomic reward bump). */
  stagedTx?: boolean;
  /** RV6 WP-A negative control: legacy stale restore completes despite newer tasks. */
  staleRestoreCompletes?: boolean;
}
const NO_OPTIONS: R4Options = {};

function adActive(s: ModelState): boolean {
  return !!s.request && ACTIVE.has(s.request.status);
}

function fifoBusy(s: ModelState): boolean {
  return s.hideQueue > 0 || s.showTasks.length > 0 || s.taskOrder.length > 0 ||
    s.exec !== undefined || s.restore !== undefined || s.pendingTx !== undefined;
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
  s.taskSeq += 1;
  s.taskOrder.push({ kind: 'HIDE', version: s.version, seq: s.taskSeq });
}

function enqueueShow(s: ModelState, m: number, w: number, cfg: Config): void {
  if (!SAFE(m) || !SAFE(w)) return;
  if (!s.visible) {
    s.visible = true;
    s.version += 1;
    const nv = s.version;
    const b = showLogicalAt(s, m, w, cfg);
    s.notifications.push({ version: nv, kind: 'SHOW', mono: m, wall: w, ...(b === undefined ? {} : { logical: b }) });
  }
  // RV4-P2-01 / RV6 WP-A: every SHOW notification enqueues an attempt, including a
  // duplicate SHOW after a clock-corrected failure (notification dedupe != task dedupe).
  s.showTasks.push(s.version);
  s.taskSeq += 1;
  s.taskOrder.push({ kind: 'SHOW', version: s.version, seq: s.taskSeq });
}

/** RV4-P1-02: an observed cross-axis deviation beyond tolerance degrades the ad
 *  evidence lineage only; the ordinary business clock keeps advancing. */
function degradeAdEvidence(s: ModelState, tag: string): void {
  if (s.request && s.request.born === 'PROVEN' && ACTIVE.has(s.request.status)) s.request.broken = true;
  pushDiag(s, tag);
}

function sampleClock(s: ModelState, m: number, w: number, cfg: Config): { target: number } | { err: string } {
  if (!SAFE(m) || !SAFE(w)) return { err: 'CLOCK_ERROR' };
  if (s.highWater - w > cfg.tol) return { err: 'CLOCK_ERROR' }; // BE-009 online gate (tolerance on rollback)
  const t = s.time;
  if (t.mode === 'PF' && t.active) {
    if (m < t.active.m) invalidateForeground(s, m);
  }
  if (t.mode === 'PF' && t.active) {
    if (Math.abs((m - t.active.m) - (w - t.active.w)) > cfg.tol) degradeAdEvidence(s, 'CLOCK_CROSS_DEGRADED');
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

function ensureOwnership(s: ModelState, claimIndex: number, bShow: number | undefined, cfg: Config, opts: R4Options = NO_OPTIONS, showDone = false, mX = 0, wX = 0): 'OWNED' | 'ZERO' | 'AHEAD' | 'CLOCK_ERROR' | 'FROZEN' | 'NOOP' | 'TAIL' | 'TX_PENDING' {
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
    // RV4-P1-01: even without a provable HIDE logical time, the frozen business
    // sample gate still applies to the current dequeue sample (zero illegal writes).
    if (s.highWater - wX > cfg.tol) return 'CLOCK_ERROR';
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
  if (opts.stagedTx) {
    // RV6 WP-B: the offline create is a physical transaction; the claim is consumed
    // only when the store confirms the candidate (TX_IO).
    s.pendingTx = {
      kind: 'OFFLINE_CREATE',
      resume: showDone ? 'SHOW_TAKEOVER' : 'HIDE_TASK',
      payload: { start, claimIndex },
      atVersion: s.version,
      seq: s.taskSeq,
    };
    return 'TX_PENDING';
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

// ------------------------------------------------- RV6 WP-B transaction helpers

function stagePendingTx(s: ModelState, kind: TxKind, resume: TxResume, payload: PendingTx['payload']): void {
  s.pendingTx = { kind, resume, payload, atVersion: s.version, seq: s.taskSeq };
}

/** Apply a confirmed (or adopted) transaction candidate to the working state. */
function applyTxPayload(s: ModelState, tx: PendingTx, cfg: Config): void {
  switch (tx.kind) {
    case 'OFFLINE_CREATE': {
      const start = Number(tx.payload.start);
      openOffline(s, start, cfg, 'be009');
      const ci = Number(tx.payload.claimIndex ?? -1);
      if (ci >= 0) consumeClaim(s, ci, 'OWNED');
      return;
    }
    case 'LOCK': {
      if (s.offline) s.offline.target = Number(tx.payload.target);
      return;
    }
    case 'OFFLINE_ADVANCE': {
      settleOffline(s, Number(tx.payload.target));
      return;
    }
    case 'WORLD_TAIL': {
      advanceWorldOnly(s, Number(tx.payload.target));
      if (s.tail) s.tail.persistedThrough = Math.max(s.tail.persistedThrough, s.cursor);
      return;
    }
    case 'AD_COMPLETED': {
      commitAdCompleted(s, Number(tx.payload.logical), String(tx.payload.source ?? 'FRONT_LINEAR'));
      return;
    }
    case 'AD_REWARDED': {
      commitAdRewarded(s, cfg);
      return;
    }
    case 'MIGRATE': {
      s.configVersion += 1;
      s.migrateRequested = false;
      pushDiag(s, 'MIGRATED');
      return;
    }
    default:
      return;
  }
}

/** Continue the owning task/pipeline after an OK transaction. */
function resumeAfterTx(s: ModelState, tx: PendingTx, cfg: Config, port: PortKind, opts: R4Options): void {
  switch (tx.resume) {
    case 'HIDE_TASK': {
      s.exec = undefined;
      s.phase = 'BACKGROUND';
      return;
    }
    case 'SYNTH':
    case 'CLAIM_TAKEOVER': {
      if (s.restore) s.restore.step = s.offline ? 'LOCK' : 'RESUME';
      return;
    }
    case 'SHOW_TAKEOVER': {
      const vShow = Number(tx.payload.takeoverVShow ?? s.version);
      const next = Number(tx.payload.takeoverNext ?? 0);
      const pending = showTakeoverLoop(s, vShow, cfg, opts, next);
      if (pending === 'PENDING') return;
      s.restore = { step: 'START', synth: 'NONE', snapWall: Number(tx.payload.snapWall ?? 0), snapMono: Number(tx.payload.snapMono ?? 0), basis: null, showVersion: vShow };
      return;
    }
    case 'RESTORE_LOCK': {
      if (s.restore) s.restore.step = 'ADV_OFFLINE';
      return;
    }
    case 'RESTORE_ADV_OFFLINE': {
      if (!s.visible) { s.phase = 'BACKGROUND'; s.restore = undefined; s.exec = undefined; return; }
      if (s.restore) s.restore.step = 'ADV_WORLD';
      return;
    }
    case 'RESTORE_ADV_WORLD': {
      if (!s.visible) { s.phase = 'BACKGROUND'; s.restore = undefined; s.exec = undefined; return; }
      if (s.restore) s.restore.step = 'FINAL';
      return;
    }
    case 'AD_COMPLETED': {
      // stage the second physical commit; only its confirmation rewards the player
      stagePendingTx(s, 'AD_REWARDED', 'AD_REWARDED', {});
      return;
    }
    case 'AD_REWARDED': {
      if (s.restore && s.restore.step === 'MIGRATE') {
        s.phase = s.visible ? 'RUNNING' : 'BACKGROUND';
        s.restore = undefined;
        s.exec = undefined;
      }
      return;
    }
    case 'MIGRATE': {
      if (s.restore && s.restore.step === 'MIGRATE' && s.visible && !s.offline && s.tail) {
        if (!tailCovered(s)) {
          pushDiag(s, 'TAIL_UNCONFIRMED');
          s.phase = 'BACKGROUND';
          s.restore = undefined;
          s.exec = undefined;
          return;
        }
        s.tail = undefined;
      }
      s.phase = s.visible ? 'RUNNING' : 'BACKGROUND';
      s.restore = undefined;
      s.exec = undefined;
      return;
    }
    default:
      return;
  }
}

/** Process claims older than a SHOW in FIFO claim order (also used after a staged
 *  OFFLINE_CREATE confirmation). Returns 'PENDING' while a transaction is in flight. */
function showTakeoverLoop(s: ModelState, vShow: number, cfg: Config, opts: R4Options, startIdx = 0): 'PENDING' | 'DONE' {
  const notif = showNotification(s, vShow);
  const bShow = notif ? notif.logical : undefined;
  for (let i = startIdx; i < s.claims.length; i += 1) {
    const claim = s.claims[i]!;
    if (claim.consumed || claim.version >= vShow) continue;
    const r = ensureOwnership(s, i, bShow, cfg, opts, true, notif ? notif.mono : 0, notif ? notif.wall : 0);
    if (r === 'AHEAD') { markAhead(s); return 'DONE'; }
    if (r === 'CLOCK_ERROR') continue;
    if (r === 'FROZEN') return 'DONE';
    if (r === 'TX_PENDING') {
      s.pendingTx!.payload.takeoverNext = i + 1;
      s.pendingTx!.payload.takeoverVShow = vShow;
      return 'PENDING';
    }
    consumeClaim(s, i, r);
  }
  return 'DONE';
}

function commitAdCompleted(s: ModelState, logical: number, source: string): void {
  const req = s.request;
  if (!req) return;
  if (s.cursor < logical) advanceTo(s, logical, 'AD_MAPPING');
  req.status = 'COMPLETED';
  req.completedAt = logical;
  if (source === 'FRONT_LINEAR' || source === 'AWAY_WALL' || source === 'GEN_LINEAR') req.mappingSource = source;
  s.rewards.completed += 1;
}

function commitAdRewarded(s: ModelState, cfg: Config): void {
  const req = s.request;
  if (!req || req.status !== 'COMPLETED') return;
  req.status = 'REWARDED';
  s.rewards.rewarded += 1;
  if (req.targetKind === 'GOLD') {
    s.rewards.gold += 1;
    if (req.reportRef) {
      const rep = s.reports.find(r => r.id === req.reportRef);
      if (rep) rep.adClaimed = true;
    }
  } else {
    s.rewards.quota += 1;
    const key = String(req.quotaDay);
    const slot = s.quota.usedByDay[key] ?? {};
    slot.SPEED = (slot.SPEED ?? 0) + 1;
    s.quota.usedByDay[key] = slot;
  }
  s.quota.day = Math.max(s.quota.day, businessDay(s.cursor, cfg.quotaTimezoneOffsetMinutes));
  s.lastTerminalSeq = req.seq;
  s.pendingReceipt = undefined;
  s.receipt = undefined;
  s.session = undefined;
  s.watchdog = undefined;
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
  // 2) wall-axis evidence from the surviving away interval (BE-010 frozen semantics).
  // RV5-P1-02: a SHOW notification alone does not end the away responsibility; the
  // matching resume does. A callback during a visible restore is still mappable.
  const aw = s.time.away;
  if (aw && !req.broken && SAFE(w)) {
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
  if (aw && !req.broken && SAFE(w)) {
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

function processReceipt(s: ModelState, cfg: Config, opts: R4Options = NO_OPTIONS): void {
  const pr = s.pendingReceipt;
  if (!pr) return;
  if (!s.visible || s.offline) return; // BE-010: background receipts wait for SHOW catch-up
  const req = s.request;
  if (!req || req.id !== pr.requestId) { s.pendingReceipt = undefined; return; }
  if (TERMINAL.has(req.status)) { s.pendingReceipt = undefined; s.receipt = undefined; return; }
  if (req.status === 'COMPLETED') {
    // Commit #1 is already confirmed; the receipt must not re-run it. The REWARDED
    // commit is staged by foreground arbitration instead.
    s.pendingReceipt = undefined;
    return;
  }
  if (pr.result !== 'COMPLETED') {
    finishRequest(s, pr.result === 'CANCELLED' ? 'AD_CANCELLED' : 'AD_UNAVAILABLE');
    return;
  }
  const mp = pr.mapping;
  if (!mp.ok) { finishRequest(s, mp.reason); return; }
  if (mp.logical < req.createdAt || mp.logical > req.expiresAt) { finishRequest(s, 'AD_EXPIRED'); return; }
  if (opts.stagedTx) {
    // RV6 WP-B: commit #1 (COMPLETED) is staged; the REWARDED commit can only be
    // staged after COMPLETED is physically confirmed (legal intermediate state).
    if (!s.pendingTx) stagePendingTx(s, 'AD_COMPLETED', 'AD_COMPLETED', { logical: mp.logical, source: mp.source });
    return;
  }
  // Atomic-equivalent AUTO mode: still two separate physical commits in the log.
  commitAdCompleted(s, mp.logical, mp.source);
  s.txLog.push({ kind: 'AD_COMPLETED', outcome: 'OK', confirmed: true, logical: mp.logical });
  commitAdRewarded(s, cfg);
  s.txLog.push({ kind: 'AD_REWARDED', outcome: 'OK', confirmed: true, logical: mp.logical });
}

/** Foreground arbitration; includes the bounded EVIDENCE_LOST exit (REV-04). */
function arbitrate(s: ModelState, m: number, w: number, cfg: Config, port: PortKind, opts: R4Options = NO_OPTIONS): void {
  if (s.pendingReceipt) processReceipt(s, cfg, opts);
  const req = s.request;
  if (!req || s.offline || !s.visible) return;
  if (s.pendingReceipt || (s.pendingTx && (s.pendingTx.kind === 'AD_COMPLETED' || s.pendingTx.kind === 'AD_REWARDED'))) {
    // A registered receipt / in-flight physical commit is the evidence owner; the
    // request must not be abandoned while its commit chain is unresolved.
    return;
  }
  if (req.orphaned && port === 'formal' && !s.session) {
    // RV4-P1-03: the cold start lost the launch owner; bounded terminal.
    finishRequest(s, 'AD_ABANDONED');
    pushDiag(s, 'ORPHAN_CREATED_CLOSED');
    return;
  }
  if (req.status === 'COMPLETED') {
    // Commit #2 (REWARDED) is separate from the confirmed COMPLETED commit; a
    // recovery re-observing COMPLETED completes this commit exactly once.
    if (opts.stagedTx) {
      if (!s.pendingTx) stagePendingTx(s, 'AD_REWARDED', 'AD_REWARDED', {});
      return;
    }
    commitAdRewarded(s, cfg);
    s.txLog.push({ kind: 'AD_REWARDED', outcome: 'OK', confirmed: true, ...(req.completedAt === undefined ? {} : { logical: req.completedAt }) });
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

/** RV5-P1-02: a confirmed ad-mapping advance may extend the cursor beyond the
 *  persisted world tail; it is not world-tail responsibility. */
function beyondTailCoveredByAdMapping(s: ModelState): boolean {
  if (!s.tail) return false;
  let cur = s.cursor;
  const local = [...s.advanceLedger];
  for (let used = 0; used < 64; used += 1) {
    const idx = local.findLastIndex(e => e.to === cur);
    if (idx < 0) return false;
    const e = local[idx];
    local.splice(idx, 1);
    if (e.mode !== 'AD_MAPPING') return false;
    cur = e.from;
    if (cur <= s.tail.persistedThrough) return true;
  }
  return false;
}

function tailCovered(s: ModelState): boolean {
  return s.tail !== undefined && (s.tail.persistedThrough >= s.cursor || beyondTailCoveredByAdMapping(s));
}

function migrateGate(s: ModelState): 'OK' | 'DEFER' | 'FAILED' {
  if (!s.visible || s.hideQueue > 0 || s.taskOrder.length > 0 || s.exec !== undefined ||
      s.pendingTx !== undefined || s.claims.some(c => !c.consumed)) return 'DEFER';
  if (s.tail) return 'DEFER'; // a recovery tail owns an open interval (MR3)
  if (adActive(s)) return 'FAILED'; // BE10-OBS-A guard, kept as-is
  if (s.offline) return 'DEFER';
  return 'OK';
}

function runMigrate(s: ModelState, opts: R4Options = NO_OPTIONS): void {
  if (!s.migrateRequested) return; // no configuration change pending
  const gate = migrateGate(s);
  if (gate === 'OK') {
    if (opts.stagedTx) { stagePendingTx(s, 'MIGRATE', 'MIGRATE', { cleanAtSubmit: 1 }); return; }
    s.configVersion += 1;
    s.migrateRequested = false;
    pushDiag(s, 'MIGRATED');
    s.txLog.push({ kind: 'MIGRATE', outcome: 'OK', confirmed: true });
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
      // BE-009 formal recovery gate: strict wall >= highWater (zero rollback tolerance).
      // RV2-P1-01: the gate, synthesis and the first target lock all use the SAME
      // restore-entry sample (production restoreForeground samples once at entry).
      const entryW = r.snapWall;
      const entryM = r.snapMono;
      const gateFailed = opts.recoveryTolGate
        ? (!SAFE(entryW) || !Number.isSafeInteger(entryM) || entryM < 0 || s.highWater - entryW > cfg.tol) // MUT-06
        : (!SAFE(entryW) || !Number.isSafeInteger(entryM) || entryM < 0 || entryW < s.highWater);
      if (gateFailed) {
        s.clockFrozen = true;
        s.phase = 'ERROR';
        s.restore = undefined;
        s.exec = undefined;
        return;
      }
      s.clockFrozen = false; // a corrected, verified entry sample clears the clock gate
      if (!s.offline && r.synth === 'COLD' && entryW > s.cursor) {
        // Accepted cold-start synthesis (owner-accepted cross-restart limitation).
        if (opts.stagedTx) {
          stagePendingTx(s, 'OFFLINE_CREATE', 'SYNTH', { start: s.cursor });
          return; // resume sets LOCK after confirmation
        }
        if (!openOffline(s, s.cursor, cfg, 'be009', opts.reuseObjectSeq === true)) { freeze(s, 'SAVE_CORRUPT'); s.restore = undefined; return; }
        s.txLog.push({ kind: 'OFFLINE_CREATE', outcome: 'OK', confirmed: true });
      }
      if (!s.offline && s.tail) {
        // C/D + RECOVERY_ONLY: the surviving WORLD_ONLY tail owns the interval.
        if (opts.recoverSynthesizesOffline && r.synth === 'RECOVER') {
          // MUT-11 (negative control only): legacy bug — synthesize a new offline
          // instead of keeping the post-final WORLD_ONLY responsibility.
          if (opts.stagedTx) { stagePendingTx(s, 'OFFLINE_CREATE', 'CLAIM_TAKEOVER', { start: s.cursor }); return; }
          openOffline(s, s.cursor, cfg, 'be009', opts.reuseObjectSeq === true);
          r.step = 'LOCK';
          return;
        }
        if (s.visible) {
          const worldTarget = Math.max(s.cursor, entryW);
          if (opts.stagedTx) {
            stagePendingTx(s, 'WORLD_TAIL', 'SYNTH', { target: worldTarget });
            return;
          }
          if (!opts.skipWorldTail && worldTarget > s.cursor) advanceWorldOnly(s, worldTarget);
          s.tail.persistedThrough = Math.max(s.tail.persistedThrough, s.cursor);
          s.txLog.push({ kind: 'WORLD_TAIL', outcome: 'OK', confirmed: true, logical: worldTarget });
        } else {
          s.phase = 'BACKGROUND';
          s.restore = undefined;
          s.exec = undefined;
          return;
        }
      } else if (!s.offline && r.synth === 'RECOVER') {
        if (opts.recoverSynthesizesOffline) {
          // MUT-11 (negative control only): synthesizes while hidden.
          if (opts.stagedTx) { stagePendingTx(s, 'OFFLINE_CREATE', 'CLAIM_TAKEOVER', { start: s.cursor }); return; }
          openOffline(s, s.cursor, cfg, 'be009', opts.reuseObjectSeq === true);
        } else {
          // E/F (RV5-P1-01): no confirmed final tail -> the frozen same-process
          // synthesis is preserved; a surviving HIDE claim takes over the failed
          // offline creation (claim responsibility, no extra allowance). Ordinary
          // synthesis (no claim) only applies when time actually passed.
          const claimIdx = s.claims.findIndex(c => !c.consumed);
          const ordinary = claimIdx < 0 && entryW > s.cursor;
          if (claimIdx >= 0 || ordinary) {
            if (opts.stagedTx) {
              stagePendingTx(s, 'OFFLINE_CREATE', claimIdx >= 0 ? 'CLAIM_TAKEOVER' : 'SYNTH', { start: s.cursor, claimIndex: claimIdx });
              return;
            }
            if (!openOffline(s, s.cursor, cfg, 'be009', opts.reuseObjectSeq === true)) { freeze(s, 'SAVE_CORRUPT'); s.restore = undefined; return; }
            if (claimIdx >= 0) consumeClaim(s, claimIdx, 'OWNED');
            s.txLog.push({ kind: 'OFFLINE_CREATE', outcome: 'OK', confirmed: true });
          }
        }
      } else if (!s.offline && !s.tail && r.synth === 'NONE' && entryW > s.cursor) {
        // Ordinary visible restore with no offline and no confirmed-final tail:
        // a WORLD_ONLY catch-up tail owns the visible interval until RUNNING.
        s.tail = { reason: 'RECOVERY_ONLY', originCursor: s.cursor, persistedThrough: s.cursor };
        if (s.visible) {
          const worldTarget = Math.max(s.cursor, entryW);
          if (opts.stagedTx) {
            stagePendingTx(s, 'WORLD_TAIL', 'SYNTH', { target: worldTarget });
            return;
          }
          if (!opts.skipWorldTail && worldTarget > s.cursor) advanceWorldOnly(s, worldTarget);
          s.tail.persistedThrough = Math.max(s.tail.persistedThrough, s.cursor);
          s.txLog.push({ kind: 'WORLD_TAIL', outcome: 'OK', confirmed: true, logical: worldTarget });
        } else {
          s.phase = 'BACKGROUND';
          s.restore = undefined;
          s.exec = undefined;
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
        const limit = Math.min(r.snapWall, s.offline.deadline);
        if (s.offline.target === undefined) {
          if (opts.stagedTx) { stagePendingTx(s, 'LOCK', 'RESTORE_LOCK', { target: limit }); return; }
          s.offline.target = limit;
          s.txLog.push({ kind: 'LOCK', outcome: 'OK', confirmed: true });
        } else if (opts.lockExtendsTarget) s.offline.target = Math.max(s.offline.target, limit);
      }
      r.step = 'ADV_OFFLINE';
      return;
    }
    case 'ADV_OFFLINE': {
      // Frozen settlement: OFFLINE only up to the immutable locked target.
      if (s.offline && s.offline.target !== undefined) {
        if (opts.stagedTx) { stagePendingTx(s, 'OFFLINE_ADVANCE', 'RESTORE_ADV_OFFLINE', { target: s.offline.target }); return; }
        settleOffline(s, s.offline.target);
        s.txLog.push({ kind: 'OFFLINE_ADVANCE', outcome: 'OK', confirmed: true });
      }
      if (!s.visible) { s.phase = 'BACKGROUND'; s.restore = undefined; s.exec = undefined; return; } // interruption keeps the session
      r.step = 'ADV_WORLD';
      return;
    }
    case 'ADV_WORLD': {
      if (!s.visible) { s.phase = 'BACKGROUND'; s.restore = undefined; s.exec = undefined; return; }
      const worldAtSample = r.snapWall + Math.max(0, m - r.snapMono);
      const worldTarget = Math.max(s.cursor, worldAtSample);
      if (Number.isSafeInteger(worldAtSample) && worldTarget === worldAtSample &&
          Math.abs(w - worldAtSample) <= cfg.tol) {
        r.basis = { L: worldAtSample, m, w };
      } else r.basis = null;
      if (opts.stagedTx) { stagePendingTx(s, 'WORLD_TAIL', 'RESTORE_ADV_WORLD', { target: worldTarget }); return; }
      advanceWorldOnly(s, worldTarget); // no fishing gains; lostMs only beyond deadline
      s.txLog.push({ kind: 'WORLD_TAIL', outcome: 'OK', confirmed: true, logical: worldTarget });
      if (!s.visible) { s.phase = 'BACKGROUND'; s.restore = undefined; s.exec = undefined; return; }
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
        s.exec = undefined;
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
      // RV6 WP-A: RUNNING/tail release require the current visibility version, an
      // empty FIFO with no in-flight task, all claims handled, and a physically
      // confirmed world tail. A stale restore stops in BACKGROUND and keeps the tail.
      if (s.pendingTx && (s.pendingTx.kind === 'AD_COMPLETED' || s.pendingTx.kind === 'AD_REWARDED')) {
        // An ad physical commit inside the restore arbitration is still in flight;
        // the pipeline resumes at MIGRATE after its TX_IO result (RV6 WP-B).
        return;
      }
      const stale = r.showVersion !== s.version || s.taskOrder.length > 0;
      const pendingClaims = s.claims.some(c => !c.consumed);
      if (!opts.staleRestoreCompletes && (stale || pendingClaims || s.pendingTx !== undefined)) {
        pushDiag(s, 'TAIL_RELEASE_DEFERRED');
        s.phase = 'BACKGROUND';
        s.restore = undefined;
        s.exec = undefined;
        return;
      }
      runMigrate(s, opts);
      if (s.pendingTx) return; // staged migration waits; the tail is kept until confirmed
      if (s.visible && !s.offline) {
        if (s.tail && !tailCovered(s)) {
          pushDiag(s, 'TAIL_UNCONFIRMED');
          s.phase = 'BACKGROUND';
          s.restore = undefined;
          s.exec = undefined;
          return;
        }
        s.tail = undefined;
      }
      s.phase = s.visible ? 'RUNNING' : 'BACKGROUND';
      s.restore = undefined;
      s.exec = undefined;
      return;
    }
    default:
      s.restore = undefined;
  }
}

function stepImpl(sIn: ModelState, ev: Event, cfg: Config, port: PortKind, opts: R4Options = NO_OPTIONS): StepResult {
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
        if (s.exec) return { s: sIn, rejected: 'BUSY' };
        if (s.hideQueue <= 0) return { s: sIn, rejected: 'NO_TASK' };
        const frontH = s.taskOrder[0];
        if (!frontH || frontH.kind !== 'HIDE') return { s: sIn, rejected: 'FIFO_ORDER' };
        s.taskOrder.shift();
        s.hideQueue -= 1;
        s.exec = { ...frontH };
        const idx = s.claims.findIndex(c => !c.consumed && c.version === frontH.version);
        if (idx < 0) { s.exec = undefined; return { s }; } // duplicate HIDE: no claim to own
        const claim = s.claims[idx]!;
        const paired = findNotifications(s, 'SHOW', claim.version);
        const b = paired ? paired.logical : undefined;
        const r = ensureOwnership(s, idx, b, cfg, opts, false, ev.m, ev.w);
        if (r === 'AHEAD') { markAhead(s); s.exec = undefined; return { s }; }
        if (r === 'CLOCK_ERROR') { pushDiag(s, 'HIDE_CLOCK_ERROR'); s.exec = undefined; return { s }; }
        if (r === 'FROZEN') { s.exec = undefined; return { s }; }
        if (r === 'TX_PENDING') return { s }; // exec retained until TX_IO
        consumeClaim(s, idx, r);
        // The HIDE task completed: the app is (or has already come back as) hidden;
        // no foreground command may run until a SHOW restore reaches RUNNING.
        s.phase = 'BACKGROUND';
        s.exec = undefined;
        return { s };
      }
      case 'DEQUEUE_SHOW': {
        if (s.exec) return { s: sIn, rejected: 'BUSY' };
        if (s.showTasks.length === 0) return { s: sIn, rejected: 'NO_TASK' };
        const frontS = s.taskOrder[0];
        if (!frontS || frontS.kind !== 'SHOW') return { s: sIn, rejected: 'FIFO_ORDER' };
        s.taskOrder.shift();
        const vShow = s.showTasks.shift()!;
        s.exec = { ...frontS };
        // take over every pending claim strictly older than this SHOW (REV-01 fix:
        // same ownership semantics as hideTask; no showDone shortcut)
        const takeover = showTakeoverLoop(s, vShow, cfg, opts);
        if (takeover === 'PENDING') {
          s.pendingTx!.payload.snapWall = ev.w;
          s.pendingTx!.payload.snapMono = ev.m;
          return { s };
        }
        if (port === 'formal') {
          if (s.persistence !== 'READY') { s.exec = undefined; return { s }; }
          s.restore = { step: 'START', synth: 'NONE', snapWall: ev.w, snapMono: ev.m, basis: null, showVersion: vShow };
          return { s };
        }
        const notif = showNotification(s, vShow);
        const m = notif ? notif.mono : ev.m;
        const w = notif ? notif.wall : ev.w;
        if (s.tail && s.visible) {
          // Custom-port release is gated exactly like the formal MIGRATE step.
          const legal = s.taskOrder.length === 0 && s.claims.every(c => c.consumed) && vShow === s.version;
          if (!legal) { s.phase = 'BACKGROUND'; s.exec = undefined; return { s }; }
          advanceWorldOnly(s, Math.max(s.cursor, w));
          s.tail.persistedThrough = Math.max(s.tail.persistedThrough, s.cursor);
          s.tail = undefined;
        }
        if (!s.offline && s.persistence === 'READY') {
          // custom-port resume is synchronous (no restore pipeline): returning to a
          // visible, offline-free surface re-establishes RUNNING and the time line.
          s.phase = 'RUNNING';
          resumeAdTime(s, vShow, m, w, null, cfg);
          s.exec = undefined;
          return { s };
        }
        if (s.offline) { s.phase = 'OFFLINE_SETTLING'; s.exec = undefined; return { s }; } // custom-port settlement stays gated (IF-009)
        s.exec = undefined;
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
          s.txLog.push({ kind: 'FINAL', outcome: ev.outcome, confirmed: ev.outcome === 'OK', logical: pf.report.endedAt });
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
            s.exec = undefined;
            return { s };
          }
          if (s.restore?.step === 'FINAL_WAIT') s.restore.step = 'RESUME';
          return { s };
        }
        // IO_FAIL / UNCERTAIN_NOT_APPLIED: the report is not durable; keep the session.
        freeze(s, ev.outcome === 'IO_FAIL' ? 'SAVE_IO' : 'SAVE_UNCERTAIN');
        s.txLog.push({ kind: 'FINAL', outcome: ev.outcome, confirmed: false, logical: pf.report.endedAt });
        s.pendingFinal = undefined;
        s.restore = undefined;
        s.exec = undefined;
        s.phase = 'BACKGROUND';
        return { s };
      }
      case 'TX_IO': {
        const tx = s.pendingTx;
        if (!tx || tx.kind !== ev.tx) return { s: sIn, rejected: 'NO_PENDING_TX' };
        const applied = ev.outcome === 'OK' || ev.outcome === 'UNCERTAIN_APPLIED';
        if (applied) applyTxPayload(s, tx, cfg);
        s.txLog.push({ kind: tx.kind, outcome: ev.outcome, confirmed: ev.outcome === 'OK' });
        s.pendingTx = undefined;
        if (ev.outcome === 'UNCERTAIN_APPLIED') {
          freeze(s, 'SAVE_UNCERTAIN');
          s.restore = undefined;
          s.exec = undefined;
          s.phase = 'BACKGROUND';
          return { s };
        }
        if (ev.outcome !== 'OK') {
          freeze(s, ev.outcome === 'IO_FAIL' ? 'SAVE_IO' : 'SAVE_UNCERTAIN');
          s.restore = undefined;
          s.exec = undefined;
          s.phase = 'BACKGROUND';
          return { s };
        }
        resumeAfterTx(s, tx, cfg, port, opts);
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
        if (ev.requestId !== undefined && (!req || ev.requestId !== req.id)) return { s: sIn, rejected: 'STALE_ASYNC_EVENT' };
        if (!req || req.status !== 'CREATED') return { s: sIn, rejected: 'NO_REQUEST' };
        s.session = { requestId: req.id, settled: false, startedMono: ev.m, startedWall: ev.w };
        req.status = 'SHOWING';
        s.watchdog = { requestId: req.id, dueMono: req.createdMono + (req.expiresAt - req.createdAt) + 5000 };
        return { s };
      }
      case 'RECEIPT': {
        const req = s.request;
        if (ev.requestId !== undefined && (!req || ev.requestId !== req.id)) return { s: sIn, rejected: 'STALE_ASYNC_EVENT' };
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
        if (ev.requestId !== undefined && (!s.watchdog || ev.requestId !== s.watchdog.requestId)) return { s: sIn, rejected: 'STALE_ASYNC_EVENT' };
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
        // Recovery adopts the confirmed state and supersedes the notification tasks
        // that were queued around the frozen window; new notifications enqueue after.
        // A surviving claim (un-built HIDE) stays in the claim table for takeover.
        s.taskOrder = [];
        s.exec = undefined;
        s.pendingTx = undefined;
        s.hideQueue = 0;
        s.showTasks = [];
        if (port === 'formal') {
          // RV6 / RV5-P1-01: a surviving confirmed-final tail keeps WORLD_ONLY
          // responsibility; otherwise the frozen same-process synthesis path applies
          // (claim takeover for an un-built HIDE, ordinary recovery otherwise).
          s.taskSeq += 1;
          s.exec = { kind: 'SHOW', version: s.version, seq: s.taskSeq };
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
        s.taskOrder = [];
        s.exec = undefined;
        s.pendingTx = undefined;
        s.hideQueue = 0;
        s.showTasks = [];
        s.persistence = 'READY';
        s.clockFrozen = false;
        if (s.request && (s.request.status === 'CREATED' || s.request.status === 'SHOWING')) {
          // RV4-P1-03: the original launch/session owner did not survive the process.
          s.request.orphaned = true;
        }
        if (opts.genChangeClearsQuota) { s.quota = { day: businessDay(s.cursor, cfg.quotaTimezoneOffsetMinutes), usedByDay: {} }; s.reports = []; } // MUT-15
        pushDiag(s, 'COLD_START');
        if (port === 'formal') {
          // Accepted cold-start synthesis remains the sole frozen synthesize path.
          s.taskSeq += 1;
          s.exec = { kind: 'SHOW', version: s.version, seq: s.taskSeq };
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
        runMigrate(s, opts);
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
        s.taskOrder = [];
        s.exec = undefined;
        s.pendingTx = undefined;
        s.hideQueue = 0;
        s.showTasks = [];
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
        s.taskOrder = [];
        s.exec = undefined;
        s.pendingTx = undefined;
        if (!opts.newgenInheritsOld) {
          s.reports = [];
          s.quota = { day: businessDay(ev.w, cfg.quotaTimezoneOffsetMinutes), usedByDay: {} };
          s.rewards = { gold: 0, quota: 0, completed: 0, rewarded: 0 };
          s.nextSeq = 1;
          s.nextObjectSeq = 1;
          s.lastTerminalSeq = 0;
          // RV2-P2-01: no old-epoch run history may leak into the new save.
          s.advanceLedger = [];
          s.basisLedger = [];
          s.notifications = [];
          s.diag = [];
          s.txLog = [];
          s.lastCompletedShowVersion = 0;
          s.migrateRequested = false;
        }
        s.storageReason = undefined;
        s.clockFrozen = false;
        s.visible = true;
        s.hideQueue = 0;
        s.showTasks = [];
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

/**
 * RV4-P2-02 / RV6 WP-E: every confirmed cursor advance rolls the business-day
 * watermark (quotaDay = businessDay(cursor)); the frozen economy must never see a
 * day watermark behind the confirmed cursor. Rejected events are not normalized.
 */
export function step(sIn: ModelState, ev: Event, cfg: Config, port: PortKind, opts: R4Options = NO_OPTIONS): StepResult {
  const r = stepImpl(sIn, ev, cfg, port, opts);
  if (r.s !== sIn && SAFE(r.s.cursor)) {
    const day = businessDay(r.s.cursor, cfg.quotaTimezoneOffsetMinutes);
    if (day > r.s.quota.day) r.s.quota.day = day;
  }
  return r;
}
