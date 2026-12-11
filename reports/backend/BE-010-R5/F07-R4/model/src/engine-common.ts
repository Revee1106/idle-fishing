// Shared world/container operations for the executable design models.
// These are neutral mechanics (BE-009 offline session, ledger, projection);
// policy differences (R3 baseline vs R4 candidate) live in their own modules.
import {
  SAFE, clone, businessDay, DEFAULT_CONFIG,
  type Basis, type Config, type ModelState, type Notification, type OfflineSession, type ReceiptState,
} from './types.ts';

export function advanceTo(s: ModelState, target: number, mode: 'ONLINE' | 'OFFLINE_REPORT' | 'WORLD_ONLY' | 'AD_MAPPING'): void {
  if (!SAFE(target)) return;
  const from = s.cursor;
  if (target < from) return;
  if (target !== from) {
    s.advanceLedger.push({ from, to: target, mode });
    if (s.advanceLedger.length > 32) s.advanceLedger.splice(0, s.advanceLedger.length - 32);
  }
  s.cursor = target;
  if (s.highWater < s.cursor) s.highWater = s.cursor;
}

export function pushBasis(s: ModelState, source: string, oldL: number | undefined, newL: number, atMono: number): void {
  s.basisLedger.push({ gen: ++s.time.gen, source, oldL, newL, atMono, C: s.cursor });
  if (s.basisLedger.length > 16) s.basisLedger.splice(0, s.basisLedger.length - 16);
}

export function closeActive(s: ModelState, m: number): void {
  const active = s.time.active;
  if (!active) return;
  const idx = s.time.anchors.length - 1;
  const anchor = s.time.anchors[idx];
  s.time.active = undefined;
  if (!anchor) return;
  if (!SAFE(m) || m < anchor.m) {
    s.time.anchors.pop();
    return;
  }
  s.time.anchors[idx] = { ...anchor, endM: m };
  if (s.time.anchors.length > 8) s.time.anchors.splice(0, s.time.anchors.length - 8);
}

/** BE-010 mapping projection: same-line, wall cross-check, high-water gate. */
export function projectBasis(basis: Basis | undefined, m: number, w: number, cfg: Config, highWater: number): number | undefined {
  if (!basis) return undefined;
  if (!SAFE(basis.m) || !SAFE(basis.w) || !SAFE(m) || !SAFE(w) || m < basis.m) return undefined;
  if (highWater - w > cfg.tol) return undefined;
  if (Math.abs((m - basis.m) - (w - basis.w)) > cfg.tol) return undefined;
  const L = basis.L + (m - basis.m);
  return SAFE(L) ? L : undefined;
}

export function openOffline(s: ModelState, start: number, cfg: Config, validators: 'be009' | 'r3', reuseSeq = false): boolean {
  if (validators === 'be009' && start > s.cursor) return false; // frozen save-validation: startedAt <= cursorMs
  const allowance = cfg.allowance;
  const deadline = start + allowance;
  if (!SAFE(deadline)) return false;
  const seq = reuseSeq ? s.nextSeq : s.nextObjectSeq;
  const session: OfflineSession = {
    id: `${s.epoch}:offline:${seq}`, startedAt: start, allowance, deadline, settledUntil: start,
    acc: { fishingMs: 0, pausedMs: 0, lostMs: 0 },
  };
  s.offline = session;
  if (!reuseSeq) s.nextObjectSeq = seq + 1; // independent identity sequence (MR2-P1-03)
  return true;
}

/** Report identity derives from the session identity (frozen application.ts:1492-1508). */
export function reportIdFor(sessionId: string): string {
  return sessionId.replace(':offline:', ':report:');
}

/**
 * Frozen OFFLINE settlement: advance only up to the locked target (never beyond),
 * accrue the settled time into the model accumulator and move settledUntil.
 * `advance.ts:25-30` forbids advancing past a target below the deadline.
 */
export function settleOffline(s: ModelState, target: number): void {
  const o = s.offline;
  if (!o) return;
  const horizon = Math.min(target, o.deadline, o.target ?? o.deadline);
  if (!SAFE(horizon) || horizon <= s.cursor) return;
  const elapsed = horizon - s.cursor;
  o.acc.pausedMs += elapsed;
  o.settledUntil = horizon;
  advanceTo(s, horizon, 'OFFLINE_REPORT');
}

/**
 * Frozen WORLD_ONLY advance: world time only, no fishing gains. Time beyond the
 * deadline is recorded as lostMs (save-validation offline.timeline).
 */
export function advanceWorldOnly(s: ModelState, target: number): void {
  const o = s.offline;
  if (!SAFE(target) || target <= s.cursor) return;
  if (o) {
    const lost = target - Math.max(s.cursor, o.deadline);
    if (lost > 0) o.acc.lostMs += lost;
  }
  advanceTo(s, target, 'WORLD_ONLY');
}

export function freeze(s: ModelState, reason: string): void {
  s.persistence = 'FROZEN';
  s.storageReason = reason;
}

export function markAhead(s: ModelState): void {
  if (!s.diag.includes('AHEAD_UNEXPLAINED')) s.diag.push('AHEAD_UNEXPLAINED');
  freeze(s, 'SAVE_UNCERTAIN');
}

export function pushDiag(s: ModelState, tag: string): void {
  if (!s.diag.includes(tag)) s.diag.push(tag);
  if (s.diag.length > 24) s.diag.splice(0, s.diag.length - 24);
}

export function findNotifications(s: ModelState, kind: 'HIDE' | 'SHOW', minVersionExclusive: number): Notification | undefined {
  return s.notifications.find(n => n.kind === kind && n.version > minVersionExclusive);
}

export function showNotification(s: ModelState, version: number): Notification | undefined {
  return s.notifications.find(n => n.kind === 'SHOW' && n.version === version);
}

/** In-axis SHOW logical sample (b) for zero-interval decisions; L axis only. */
export function showLogicalAt(s: ModelState, m: number, w: number, cfg: Config): number | undefined {
  const t = s.time;
  if (!SAFE(m) || !SAFE(w)) return undefined;
  if (t.mode === 'PF' && t.active) {
    if (s.highWater - w > cfg.tol) return undefined;
    if (m < t.active.m) return undefined;
    if (Math.abs((m - t.active.m) - (w - t.active.w)) > cfg.tol) return undefined;
    const L = t.active.L + (m - t.active.m);
    return SAFE(L) ? L : undefined;
  }
  if (t.mode === 'BA' && t.suspended) return projectBasis(t.suspended, m, w, cfg, s.highWater);
  return undefined;
}

/**
 * explainAhead(a, C): only committed reports, a contiguous advance ledger chain,
 * or a recorded legal basis projection can explain a business cursor ahead of the
 * HIDE logical sample. A numeric delta alone is NOT accepted.
 */
export function explainAhead(s: ModelState, a: number | undefined, target: number): 'NOT_AHEAD' | 'EXPLAINED_REPORT' | 'EXPLAINED_CHAIN' | 'EXPLAINED_PROJECTION' | 'UNEXPLAINED' {
  if (a === undefined || target <= a) return 'NOT_AHEAD';
  if (s.reports.some(r => r.startedAt <= a && r.endedAt >= target)) return 'EXPLAINED_REPORT';
  let cur = target;
  const local = [...s.advanceLedger];
  let used = 0;
  for (let guard = 0; guard < 64; guard += 1) {
    const idx = local.findLastIndex(e => e.to === cur);
    if (idx < 0) break;
    const e = local[idx];
    local.splice(idx, 1);
    used += 1;
    cur = e.from;
    if (cur <= a) break;
  }
  if (used > 0 && cur <= a) return 'EXPLAINED_CHAIN';
  const last = s.basisLedger[s.basisLedger.length - 1];
  if (last && last.oldL !== undefined && last.oldL >= target && last.newL < last.oldL && last.C === target) {
    return 'EXPLAINED_PROJECTION';
  }
  return 'UNEXPLAINED';
}

/**
 * Two independent physical commits are summarized in the model as ordered counts.
 * Eligibility bookkeeping follows the frozen economy (docs/interfaces/19 §8):
 * - SPEED counts into usedByDay[request.quotaDay] (the initiation day, never the
 *   completion day); GOLD marks the locked report adClaimed once and never touches
 *   the ordinary daily quota;
 * - the business-day high-water (quota.day) only advances with the completion C.
 */
export function commitCompletedReward(s: ModelState, cfg: Config = DEFAULT_CONFIG): void {
  const req = s.request;
  if (!req) return;
  s.rewards.completed += 1;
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
}

export function makeReceipt(requestId: string, result: 'COMPLETED' | 'FAILED' | 'CANCELLED',
  mapping: ReceiptState['mapping'], highWater: number, mono?: number, wall?: number): ReceiptState {
  return { requestId, result, mono, wall, mapping, highWater };
}

export function copyState(s: ModelState): ModelState {
  return clone(s);
}
