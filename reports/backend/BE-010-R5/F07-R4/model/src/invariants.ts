// Independent invariant checker (oracle). Each check is derived from the frozen
// BE-009/BE-010 rules and the F07-R4 design text, NOT from the model transition
// functions: the expected relations are re-implemented here on purpose.
//
// PC-04 (F07-R4 rework): transition-level checks were added so that
//  - INV-T08 recomputes the registered receipt mapping from raw receipt samples and
//    the pre-registration coordinates (an independent re-implementation, not a call
//    into mapReceipt), catching receipt AND pendingReceipt being rewritten together;
//  - INV-T14 rejects a MIGRATED transition whose pre-state still holds open
//    responsibility (active ad / unconsumed claim / offline / queues / restore);
//  - INV-T01 verifies completion evidence at the transition where completedAt is set;
//  - INV-T13 checks single-reward-per-transition instead of a global gold cap;
//  - INV-T03 binds the active PF line to the anchor generation (gen + full basis).
import { SAFE, businessDay, type Basis, type Config, type Mapping, type ModelState } from './types.ts';

export interface Violation { inv: string; detail: string }

const ACTIVE = ['CREATED', 'SHOWING', 'COMPLETED'];

export function checkInvariants(s: ModelState, cfg: Config, prev?: ModelState): Violation[] {
  const v: Violation[] = [];
  const flag = (inv: string, detail: string) => { if (!v.some(x => x.inv === inv && x.detail === detail)) v.push({ inv, detail }); };

  // ---- INV-T10 (checked first: frozen offline timeline, immutable target and
  // per-transition settlement coverage)
  if (s.offline) {
    const o = s.offline;
    if (!(o.startedAt <= o.settledUntil)) flag('INV-T10', `offline.startedAt>settledUntil ${o.startedAt}>${o.settledUntil}`);
    if (!(o.settledUntil <= s.cursor)) flag('INV-T10', `offline.settledUntil>cursor ${o.settledUntil}>${s.cursor}`);
    if (!(o.deadline - o.startedAt === o.allowance)) flag('INV-T10', 'offline.deadline-startedAt!=allowance');
    if (o.settledUntil > o.deadline) flag('INV-T10', 'offline.settledUntil>deadline');
    // Frozen save-validation: target===undefined => settledUntil===startedAt;
    // target is write-once and settledUntil never exceeds it.
    if (o.target === undefined) {
      if (o.settledUntil !== o.startedAt) flag('INV-T10', 'untargeted session already settled');
    } else {
      if (!(o.target <= o.deadline)) flag('INV-T10', `offline.target>deadline ${o.target}>${o.deadline}`);
      if (!(o.settledUntil <= o.target)) flag('INV-T10', 'offline settlement beyond the locked target');
    }
    // Frozen accumulator equations (save-validation offline.timeline). R3 legacy
    // session objects carry no accumulator; the R4 candidate always does.
    if (o.acc) {
      if (!(o.acc.fishingMs + o.acc.pausedMs === o.settledUntil - o.startedAt)) flag('INV-T10', 'offline acc does not match settled time');
      if (!(o.acc.lostMs === Math.max(0, s.cursor - o.deadline))) flag('INV-T10', `offline lostMs ${o.acc.lostMs} != max(0,cursor-deadline)`);
    }
    if (prev && prev.offline && prev.offline.id === o.id) {
      if (prev.offline.target !== undefined && o.target !== prev.offline.target) {
        flag('INV-T10', `offline.target mutated ${prev.offline.target}->${o.target}`);
      }
      if (o.settledUntil < prev.offline.settledUntil) flag('INV-T10', `offline.settledUntil regressed ${prev.offline.settledUntil}->${o.settledUntil}`);
      if (o.acc && prev.offline.acc && o.acc.pausedMs < prev.offline.acc.pausedMs) flag('INV-T10', 'offline acc regressed');
    }
  }
  if (!(s.cursor <= s.highWater)) flag('INV-T10', `cursor>highWater ${s.cursor}>${s.highWater}`);
  for (const r of s.reports) {
    if (!(r.startedAt <= r.endedAt)) flag('INV-T10', `report.startedAt>endedAt ${r.id}`);
    if (!(r.endedAt <= s.cursor)) flag('INV-T10', `report.endedAt>cursor ${r.id}`);
    if (!(r.startedAt <= r.settledUntil && r.settledUntil <= r.endedAt)) flag('INV-T10', `report.settledUntil outside [startedAt,endedAt] ${r.id}`);
    if (!(r.settledUntil <= r.deadline)) flag('INV-T10', `report.settledUntil>deadline ${r.id}`);
    if (r.target !== undefined && !(r.settledUntil <= r.target)) flag('INV-T10', `report settled beyond target ${r.id}`);
    if (r.fromSession && r.target === undefined) flag('INV-T10', `session report without a locked target ${r.id}`);
    // frozen claim-window relation (docs/interfaces/19 §8; goldClaimWindowMs)
    if (!(r.claimExpiresAt - r.endedAt === cfg.goldClaimWindowMs)) flag('INV-T09', `report claim window != goldClaimWindowMs ${r.id}`);
  }
  // reports never overlap: no interval can be settled by two reports
  const byStart = [...s.reports].sort((x, y) => x.startedAt - y.startedAt);
  for (let i = 1; i < byStart.length; i += 1) {
    if (!(byStart[i].startedAt >= byStart[i - 1].endedAt)) flag('INV-T10', `reports overlap ${byStart[i - 1].id} / ${byStart[i].id}`);
  }
  // Creation-time coverage proof: the report must exactly carry the source
  // session's frozen fields (startedAt/deadline/settledUntil/target) and the
  // frozen accumulator equations. This does not depend on the (bounded) ledger,
  // so a later truncation cannot silently hide a wrong report.
  if (prev && prev.offline && s.reports.length > prev.reports.length) {
    const rep = s.reports[s.reports.length - 1]!;
    const o = prev.offline;
    if (rep.fromSession) {
      if (rep.sessionId !== o.id) flag('INV-T10', `report sessionId ${rep.sessionId} != session ${o.id}`);
      if (rep.startedAt !== o.startedAt) flag('INV-T10', 'report startedAt != session startedAt');
      if (rep.endedAt !== prev.cursor) flag('INV-T10', 'report endedAt != confirmed cursor');
      if (rep.deadline !== o.deadline) flag('INV-T10', 'report deadline != session deadline');
      if (rep.settledUntil !== o.settledUntil) flag('INV-T10', 'report settledUntil != session settledUntil');
      if (o.target !== undefined && rep.target !== o.target) flag('INV-T10', 'report target != locked target');
      if (!(o.acc.fishingMs + o.acc.pausedMs === o.settledUntil - o.startedAt)) flag('INV-T10', 'report source acc mismatch');
      if (!(o.acc.lostMs === Math.max(0, prev.cursor - o.deadline))) flag('INV-T10', 'report source lostMs mismatch');
    }
  }
  // Retained-ledger tiling (additional evidence inside the retention window):
  // OFFLINE entries must be the prefix ending at settledUntil; WORLD_ONLY the
  // suffix from settledUntil to endedAt; nothing may be settled twice.
  const sorted = [...s.advanceLedger].sort((x, y) => x.from - y.from);
  for (let i = 0; i < sorted.length; i += 1) {
    if (sorted[i].to < sorted[i].from) { flag('INV-T10', 'advanceLedger entry with to<from'); break; }
    if (i > 0 && sorted[i].from !== sorted[i - 1].to) { flag('INV-T10', 'advanceLedger discontinuous or overlapping'); break; }
  }
  for (const r of s.reports) {
    if (!r.fromSession) continue; // fixture report: creation check does not apply
    if (sorted.length === 0 || sorted[0].from > r.startedAt) continue; // window truncated: creation check already verified this report
    const inside = sorted.filter(e => e.from >= r.startedAt && e.to <= r.endedAt);
    let cur = r.startedAt;
    let sawWorld = false;
    let offlineEnd = r.startedAt;
    let tileOk = true;
    for (const e of inside) {
      if (e.from !== cur) { tileOk = false; break; }
      if (e.mode === 'OFFLINE_REPORT') {
        if (sawWorld) { flag('INV-T10', `report ${r.id}: OFFLINE after WORLD_ONLY`); tileOk = false; break; }
        if (e.to > r.settledUntil) { flag('INV-T10', `report ${r.id}: OFFLINE beyond settledUntil`); tileOk = false; break; }
        offlineEnd = e.to;
      } else if (e.mode === 'WORLD_ONLY') {
        if (e.from < r.settledUntil) { flag('INV-T10', `report ${r.id}: WORLD_ONLY before settledUntil`); tileOk = false; break; }
        sawWorld = true;
      }
      cur = e.to;
    }
    if (!tileOk) continue;
    if (cur !== r.endedAt) flag('INV-T10', `report ${r.id} not tiled by ledger [${r.startedAt},${r.endedAt}]`);
    if (r.settledUntil > r.startedAt && offlineEnd !== r.settledUntil) flag('INV-T10', `report ${r.id} OFFLINE prefix does not reach settledUntil`);
    if (r.endedAt > r.settledUntil && !sawWorld) flag('INV-T10', `report ${r.id} WORLD_ONLY tail missing`);
  }

  // ---- INV-T02 (monotonic business coordinates between adjacent states)
  if (prev) {
    if (s.epoch === prev.epoch && s.cursor < prev.cursor) flag('INV-T02', `cursor regressed ${prev.cursor}->${s.cursor}`);
    if (s.epoch === prev.epoch && s.highWater < prev.highWater) flag('INV-T02', `highWater regressed ${prev.highWater}->${s.highWater}`);
    const before = prev.request;
    const after = s.request;
    if (before && after && before.id === after.id) {
      const order = ['CREATED', 'SHOWING', 'COMPLETED', 'REWARDED'];
      const b = order.indexOf(before.status);
      const a = order.indexOf(after.status);
      if (after.status === 'FAILED' || after.status === 'CANCELLED') {
        if (before.status === 'COMPLETED' || before.status === 'REWARDED') flag('INV-T13', 'terminal downgrade');
      } else if (b >= 0 && a >= 0 && a < b) {
        flag('INV-T13', `status regressed ${before.status}->${after.status}`);
      }
      if (before.completedAt !== undefined && after.completedAt !== undefined && before.completedAt !== after.completedAt) {
        flag('INV-T08', 'completedAt changed after registration');
      }
    }
  }

  // ---- INV-T05 (notification identity + claim structure)
  const seen = new Set<number>();
  for (const c of s.claims) {
    if (seen.has(c.version)) flag('INV-T05', `duplicate claim version ${c.version}`);
    seen.add(c.version);
    if (c.a !== undefined && !SAFE(c.a)) flag('INV-T05', 'claim.a not safe');
    if (!SAFE(c.wall) || !SAFE(c.mono)) flag('INV-T05', 'claim sample invalid');
  }

  // ---- INV-T06 (background responsibility never evaporates)
  const phaseCounts = ['RUNNING', 'BACKGROUND', 'OFFLINE_SETTLING', 'MIGRATING'];
  if (!s.visible && phaseCounts.includes(s.phase) && s.persistence === 'READY' && !s.deleted) {
    const pendingClaim = s.claims.some(c => !c.consumed);
    const pendingTask = s.hideQueue > 0 || s.taskOrder.length > 0 || s.exec !== undefined || s.pendingTx !== undefined;
    if (!s.offline && !s.tail && !pendingClaim && !pendingTask && s.restore === undefined) {
      flag('INV-T06', 'hidden with no offline / tail / pending claim / queued task');
    }
  }

  // ---- INV-T01 / T09 / T11 (ad request coordinates)
  const req = s.request;
  if (req) {
    if (!(req.createdAt <= req.expiresAt)) flag('INV-T01', 'createdAt>expiresAt');
    if (req.expiresAt - req.createdAt !== cfg.timeout) flag('INV-T09', `expiresAt-createdAt=${req.expiresAt - req.createdAt} != timeout`);
    if (req.born === 'PROVEN') {
      if (!req.anchor) flag('INV-T11', 'PROVEN request without creation anchor');
      else {
        if (req.createdAt !== req.anchor.L) flag('INV-T11', 'createdAt != anchor.L');
        if (req.createdMono !== req.anchor.m) flag('INV-T11', 'createdMono != anchor.m');
      }
    } else if (req.createdAt > s.cursor) {
      flag('INV-T11', 'CURSOR createdAt beyond cursor');
    }
    if (req.completedAt !== undefined) {
      // MR-P2-05: completion evidence requires a PROVEN birth (a CURSOR or any
      // invalid birth can never complete with evidence).
      if (req.born !== 'PROVEN') flag('INV-T01', `completedAt on non-PROVEN birth ${String(req.born)}`);
      if (!(req.createdAt <= req.completedAt && req.completedAt <= req.expiresAt)) flag('INV-T01', 'completedAt outside window');
      if (req.completedAt > s.cursor) flag('INV-T01', 'completedAt beyond business cursor');
      if (req.status !== 'COMPLETED' && req.status !== 'REWARDED') flag('INV-T01', 'completedAt on non-completed status');
      const receiptMono = s.receipt?.mono ?? s.pendingReceipt?.mono;
      if (req.mappingSource === 'FRONT_LINEAR' && receiptMono !== undefined && req.born === 'PROVEN' && !req.broken && req.anchor) {
        const strict = req.anchor.L + (receiptMono - req.anchor.m);
        if (req.completedAt !== strict) flag('INV-T01', `front-linear completedAt ${req.completedAt} != ${strict}`);
      }
      if (req.mappingSource === 'AWAY_WALL' && receiptMono !== undefined) {
        const away = s.time.away;
        const receiptWall = s.receipt?.wall ?? s.pendingReceipt?.wall;
        if (away && receiptWall !== undefined) {
          const expected = away.startedAt + (receiptWall - away.startWall);
          if (req.completedAt !== expected) flag('INV-T01', `away-wall completedAt ${req.completedAt} != ${expected}`);
        }
      }
    }
    if ((req.status === 'FAILED' || req.status === 'CANCELLED') && req.completedAt !== undefined) {
      flag('INV-T01', 'failed request has completedAt');
    }
  }

  // ---- INV-T08 (registered mapping is fixed, evidence-consistent and never
  // re-judged; CURSOR births never map)
  if (req && req.born === 'CURSOR' && req.completedAt !== undefined) {
    flag('INV-T08', 'bornCursor request completed with evidence');
  }
  if (s.receipt && s.pendingReceipt && s.receipt.requestId === s.pendingReceipt.requestId) {
    const a = JSON.stringify(s.receipt.mapping);
    const b = JSON.stringify(s.pendingReceipt.mapping);
    if (a !== b) flag('INV-T08', 'pending mapping differs from registered mapping');
  }
  if (prev) {
    // registration-time recompute: an independent re-implementation of the two
    // legal evidence axes from the pre-registration state and the raw samples
    if (!prev.receipt && s.receipt && req && s.receipt.requestId === req.id) {
      const expected = expectedMapping(prev, req, s.receipt.mono, s.receipt.wall, cfg);
      if (JSON.stringify(expected) !== JSON.stringify(s.receipt.mapping)) {
        flag('INV-T08', `registered mapping ${JSON.stringify(s.receipt.mapping)} != independently recomputed ${JSON.stringify(expected)}`);
      }
    }
    // a registered mapping may be cleared but never rewritten in place
    if (prev.receipt && s.receipt && prev.receipt.requestId === s.receipt.requestId) {
      if (JSON.stringify(prev.receipt.mapping) !== JSON.stringify(s.receipt.mapping)) flag('INV-T08', 'receipt mapping rewritten after registration');
    }
    if (prev.pendingReceipt && s.pendingReceipt && prev.pendingReceipt.requestId === s.pendingReceipt.requestId) {
      if (JSON.stringify(prev.pendingReceipt.mapping) !== JSON.stringify(s.pendingReceipt.mapping)) flag('INV-T08', 'pendingReceipt mapping rewritten before consumption');
    }
    // consumption linkage (MR-P2-05, INV-T01): the very transition that first sets
    // completedAt must consume a registered pending receipt with a verified mapping
    // taken from the same request.
    if (req && prev.request && prev.request.id === req.id &&
        prev.request.completedAt === undefined && req.completedAt !== undefined) {
      if (req.born !== 'PROVEN') flag('INV-T01', `completedAt first set on non-PROVEN birth ${String(req.born)}`);
      const pr = prev.pendingReceipt;
      if (!pr || pr.requestId !== req.id) flag('INV-T01', 'completedAt first set without a registered pending receipt');
      else if (!pr.mapping.ok) flag('INV-T01', 'completedAt first set from an unverified mapping');
      else {
        if (req.completedAt !== pr.mapping.logical) flag('INV-T01', `completedAt ${req.completedAt} != registered mapping ${pr.mapping.logical}`);
        if (req.mappingSource !== pr.mapping.source) flag('INV-T01', `mappingSource ${req.mappingSource} != registered ${pr.mapping.source}`);
      }
    }
  }

  // ---- INV-T13 (two commits, single reward per transition)
  if (s.rewards.rewarded > s.rewards.completed) flag('INV-T13', 'REWARDED without COMPLETED');
  if (req && req.status === 'REWARDED' && req.completedAt === undefined) flag('INV-T13', 'REWARDED without completedAt');
  if (s.lastTerminalSeq >= s.nextSeq) flag('INV-T13', 'terminal watermark not below nextSeq');
  if (prev) {
    const dr = s.rewards.rewarded - prev.rewards.rewarded;
    const dc = s.rewards.completed - prev.rewards.completed;
    const dg = s.rewards.gold - prev.rewards.gold;
    const dq = s.rewards.quota - prev.rewards.quota;
    const sameEpoch = s.epoch === prev.epoch;
    if (sameEpoch && (dr < 0 || dc < 0 || dg < 0 || dq < 0)) flag('INV-T13', 'reward counters regressed');
    if (dr > 1 || dc > 1) flag('INV-T13', 'more than one reward committed in a single transition');
    // RV6 WP-B: dc=1,dr=0 and dc=0,dr=1 are legal intermediate states of the two
    // independent physical commits. A same-transition dc=1,dr=1 is only legal when
    // the transaction log records both commits (never one atomic reward bump).
    if (dc === 0 && dr === 0 && (dg > 0 || dq > 0)) flag('INV-T13', 'target reward without a reward commit');
    if (dc === 1 && dr === 1) {
      const newTx = s.txLog.slice(prev.txLog.length);
      const completed = newTx.some(t => t.kind === 'AD_COMPLETED' && t.confirmed);
      const rewarded = newTx.some(t => t.kind === 'AD_REWARDED' && t.confirmed);
      if (!completed || !rewarded) flag('INV-T13', 'collapsed reward without two separate physical commits');
    }
    if (dr === 1 && dc === 0) {
      if (!(prev.request && req && prev.request.id === req.id && prev.request.status === 'COMPLETED')) {
        flag('INV-T13', 'REWARDED commit without a confirmed COMPLETED predecessor');
      }
    }
    if (dg + dq > 1) flag('INV-T13', 'multiple target rewards in a single transition');
    if (dr === 1) {
      if (!(req && req.status === 'REWARDED')) flag('INV-T13', 'reward increment without REWARDED terminal');
      if (prev.request && prev.request.id === (req?.id ?? '') && prev.request.status === 'REWARDED') {
        flag('INV-T13', 'terminal request rewarded twice');
      }
      if (dg === 1 && req?.targetKind !== 'GOLD') flag('INV-T13', 'GOLD counter without GOLD request');
      if (dq === 1 && req?.targetKind === 'GOLD') flag('INV-T13', 'quota counter without non-GOLD request');
      // MR-P2-03: eligibility is consumed only by the actual reward commit and is
      // attributed to the request's initiation day; GOLD claims exactly one report
      // (reportId one-time key) and never touches the ordinary daily quota.
      if (req && req.targetKind === 'GOLD') {
        const before = prev.reports.find(x => x.id === req.reportRef);
        const after = s.reports.find(x => x.id === req.reportRef);
        if (!req.reportRef || !before || before.adClaimed || !after || !after.adClaimed) {
          flag('INV-T13', 'GOLD reward without a single report-claim transition');
        }
      } else if (req && req.targetKind === 'SPEED') {
        const key = String(req.quotaDay);
        const before = prev.quota.usedByDay[key]?.SPEED ?? 0;
        const after = s.quota.usedByDay[key]?.SPEED ?? 0;
        if (after !== before + 1) flag('INV-T13', 'SPEED reward not attributed to the initiation-day quota');
      }
    } else if (dg === 1 || dq === 1) {
      flag('INV-T13', 'target counter increment outside a reward transition');
    }
    if (s.epoch === prev.epoch && s.quota.day < prev.quota.day) flag('INV-T13', 'quota day watermark regressed');
    if (s.quota.day < businessDay(s.cursor, cfg.quotaTimezoneOffsetMinutes)) {
      flag('INV-T13', 'quota day watermark behind the confirmed cursor');
    }
  }
  for (const [key, slot] of Object.entries(s.quota.usedByDay)) {
    if ((slot.SPEED ?? 0) > cfg.speedDailyLimit) flag('INV-T13', `SPEED daily quota exceeded on day ${key}`);
  }

  // ---- INV-T04 (unexplained AHEAD must freeze; explained AHEAD needs a source)
  if (s.time.mode === 'PF' && s.time.active && s.diag.includes('AHEAD_UNEXPLAINED') && s.persistence !== 'FROZEN') {
    flag('INV-T04', 'AHEAD_UNEXPLAINED without frozen persistence');
  }

  // ---- INV-T03 (a PF line is backed by the same-generation anchor record)
  if (s.time.mode === 'PF' && s.time.active) {
    const last = s.time.anchors[s.time.anchors.length - 1];
    if (!last || last.L !== s.time.active.L || last.m !== s.time.active.m || last.w !== s.time.active.w || last.gen !== s.time.gen) {
      flag('INV-T03', 'active PF line has no matching anchor generation');
    }
  }

  // ---- INV-T12 (claim outcomes are an explicit responsibility vocabulary)
  const OUTCOMES = ['OWNED', 'ZERO', 'COVERED', 'TAIL'];
  for (const c of s.claims) {
    if (c.consumed && (!c.outcome || !OUTCOMES.includes(c.outcome))) {
      flag('INV-T12', `claim ${c.version} consumed with outcome ${c.outcome ?? 'NONE'}`);
    }
  }

  // ---- INV-T14 (migration only with a clean transaction surface; responsibility
  // gates are checked on the pre-transition state)
  if (prev && s.diag.includes('MIGRATED') && !prev.diag.includes('MIGRATED')) {
    // A staged MIGRATE commit was gated when it was submitted; a HIDE/SHOW that
    // arrives while the physical commit is in flight does not retroactively void it.
    const inFlight = prev.pendingTx?.kind === 'MIGRATE' && prev.pendingTx.payload.cleanAtSubmit === 1;
    if (!inFlight) {
      const open: string[] = [];
      if (!prev.visible) open.push('hidden');
      if (prev.hideQueue > 0) open.push('hideQueue');
      // NOTE: a queued SHOW task is deliberately NOT a gate term here: the frozen
      // migrateGate (visible/hideQueue/claims/offline/ad) does not include it and the
      // restore-pipeline MIGRATE step can legally run with a queued SHOW task; the
      // asymmetry against the direct MIGRATE event (fifoBusy rejects) is recorded as
      // OBS-03 in the rework report instead of being asserted as an invariant.
      if (prev.restore && prev.restore.step !== 'MIGRATE') open.push('restore');
      if (prev.offline) open.push('offline');
      if (prev.claims.some(c => !c.consumed)) open.push('pendingClaim');
      if (prev.request && ACTIVE.includes(prev.request.status)) open.push('activeAd');
      if (open.length > 0) flag('INV-T14', `MIGRATED with open responsibility: ${open.join(',')}`);
    }
  }
  if (prev && s.diag.includes('MIGRATED') && !prev.diag.includes('MIGRATED') &&
      s.persistence === 'FROZEN' && s.storageReason === 'MIGRATION_FAILED') {
    flag('INV-T14', 'migrated while frozen by MIGRATION_FAILED');
  }

  // ---- INV-T15 (identity uniqueness and generation isolation)
  const reportIds = new Set<string>();
  const sessionIds = new Set<string>();
  let maxObjectSeq = 0;
  for (const r of s.reports) {
    if (reportIds.has(r.id)) flag('INV-T15', `duplicate report id ${r.id}`);
    reportIds.add(r.id);
    if (sessionIds.has(r.sessionId)) flag('INV-T15', `duplicate session id ${r.sessionId}`);
    sessionIds.add(r.sessionId);
    if (r.fromSession) {
      if (r.id !== r.sessionId.replace(':offline:', ':report:')) flag('INV-T15', `report id not derived from session ${r.id}`);
      const mseq = /:report:(\d+)$/.exec(r.id);
      const mses = /:offline:(\d+)$/.exec(r.sessionId);
      if (!mseq || !mses || Number(mseq[1]) !== Number(mses[1])) flag('INV-T15', `report/session sequence mismatch ${r.id}`);
      else maxObjectSeq = Math.max(maxObjectSeq, Number(mseq[1]));
    }
  }
  const curOff = s.offline?.id.match(/:offline:(\d+)$/);
  if (curOff) maxObjectSeq = Math.max(maxObjectSeq, Number(curOff[1]));
  if (maxObjectSeq >= s.nextObjectSeq) flag('INV-T15', `nextObjectSeq ${s.nextObjectSeq} not ahead of used sequence ${maxObjectSeq}`);
  if (prev && s.epoch === prev.epoch && s.nextObjectSeq < prev.nextObjectSeq) flag('INV-T15', 'nextObjectSeq regressed in the same epoch');
  if (prev && s.epoch === prev.epoch && prev.reports.length > 0 && s.reports.length === 0) flag('INV-T15', 'reports cleared within the same epoch');
  if (prev && s.epoch === prev.epoch && Object.keys(prev.quota.usedByDay).length > 0 && Object.keys(s.quota.usedByDay).length === 0) flag('INV-T15', 'quota usage cleared within the same epoch');
  if (prev && s.epoch !== prev.epoch) {
    if (s.reports.length !== 0) flag('INV-T15', 'new epoch inherited old save reports');
    if (Object.keys(s.quota.usedByDay).length !== 0) flag('INV-T15', 'new epoch inherited old quota usage');
    if (s.quota.day !== businessDay(s.cursor, cfg.quotaTimezoneOffsetMinutes)) flag('INV-T15', 'new epoch quota day not initialized from the new save');
    if (s.claims.length !== 0 || s.request !== undefined || s.tail !== undefined) flag('INV-T15', 'new epoch inherited in-memory ad/claim/tail state');
    if (s.rewards.gold !== 0 || s.rewards.quota !== 0 || s.rewards.completed !== 0 || s.rewards.rewarded !== 0) flag('INV-T15', 'new epoch inherited reward counters');
  }

  // ---- INV-T16 (recovery tail: WORLD_ONLY only, no new session, legal termination)
  if (s.tail) {
    if (s.offline) flag('INV-T16', 'recovery tail coexists with an offline session');
    if (!s.visible && s.phase === 'RUNNING' && s.restore === undefined && s.hideQueue === 0) flag('INV-T16', 'RUNNING while hidden with an active tail');
    if (s.tail.reportId !== undefined && !s.reports.some(r => r.id === s.tail!.reportId)) flag('INV-T16', `tail report ${s.tail.reportId} missing`);
    if (prev && s.cursor > prev.cursor) {
      const last = s.advanceLedger[s.advanceLedger.length - 1];
      const adMapping = last !== undefined && last.mode === 'AD_MAPPING' &&
        s.request?.completedAt === last.to && prev.request?.completedAt === undefined;
      if (!last || last.from !== prev.cursor || last.to !== s.cursor || (last.mode !== 'WORLD_ONLY' && !adMapping)) {
        flag('INV-T16', 'tail advanced by a non-WORLD_ONLY mode');
      }
    }
    if (prev && prev.offline === undefined && prev.tail === undefined && prev.pendingFinal === undefined &&
        !prev.visible && s.tail.reason === 'POST_FINAL_COMMITTED') {
      const finalJustCommitted = s.reports.length > prev.reports.length;
      if (!finalJustCommitted) flag('INV-T16', 'POST_FINAL tail created while hidden without a confirmed final');
    }
  }
  if (s.tail && s.tail.persistedThrough > s.cursor) flag('INV-T16', 'tail persistedThrough beyond cursor');
  if (prev && prev.tail && !s.tail) {
    const coldStart = s.diag.includes('COLD_START') && s.time.gen !== prev.time.gen;
    const epochChange = s.epoch !== prev.epoch;
    // RV6 WP-A: a tail may only be released at a RUNNING boundary that covers the
    // current notification version, has an empty FIFO, all claims handled and a
    // physically confirmed world tail (persistedThrough covers the released cursor,
    // or the release transition itself persisted the extension as WORLD_ONLY).
    const lastLedger = s.advanceLedger[s.advanceLedger.length - 1];
    const sameTxWorldTail = s.cursor > prev.cursor && lastLedger !== undefined &&
      lastLedger.from === prev.cursor && lastLedger.to === s.cursor && lastLedger.mode === 'WORLD_ONLY';
    // Confirmed ad-mapping advances beyond the persisted world tail are not world
    // responsibility (RV5-P1-02); walk the ledger back to the tail coverage.
    let beyondCovered = prev.tail.persistedThrough >= s.cursor;
    if (!beyondCovered) {
      let cur = s.cursor;
      const local = [...s.advanceLedger];
      for (let used = 0; used < 64 && !beyondCovered; used += 1) {
        const idx = local.findLastIndex(e => e.to === cur);
        if (idx < 0) break;
        const e = local[idx];
        local.splice(idx, 1);
        if (e.mode !== 'AD_MAPPING') break;
        cur = e.from;
        if (cur <= prev.tail.persistedThrough) beyondCovered = true;
      }
    }
    const legalBoundary = s.visible && s.phase === 'RUNNING' && !s.offline &&
      s.taskOrder.length === 0 && s.exec === undefined &&
      s.claims.every(c => c.consumed) &&
      (beyondCovered || sameTxWorldTail);
    if (!legalBoundary && !coldStart && !epochChange && !s.deleted) {
      flag('INV-T16', 'tail cleared outside a legal RUNNING boundary');
    }
  }

  // ---- INV-T17 (single FIFO executor; RV6 WP-A)
  if (s.exec) {
    if (s.restore && s.restore.showVersion !== s.exec.version) flag('INV-T17', 'restore version differs from executing task');
    // A staged transaction keeps the identity of its submission time; newer
    // notifications may arrive while it is physical-in-flight (RV6 WP-B).
  }
  for (let i = 1; i < s.taskOrder.length; i += 1) {
    if (s.taskOrder[i]!.seq <= s.taskOrder[i - 1]!.seq) flag('INV-T17', 'notification FIFO order broken');
  }
  if (s.exec && s.taskOrder.some(t => t.seq < s.exec!.seq)) flag('INV-T17', 'queued task older than the executing task');

  // ---- INV-T18 (transaction confirmation separation; RV6 WP-B)
  if (s.pendingTx) {
    if (s.pendingTx.kind === 'AD_REWARDED' && (!s.request || s.request.status !== 'COMPLETED')) {
      flag('INV-T18', 'REWARDED staged without a confirmed COMPLETED request');
    }
    if (s.pendingTx.kind === 'OFFLINE_CREATE' && s.offline) {
      flag('INV-T18', 'staged offline create over an existing session');
    }
  }
  if (prev && s.epoch === prev.epoch) {
    const newTx = s.txLog.slice(prev.txLog.length);
    if (s.rewards.completed > prev.rewards.completed &&
        !newTx.some(t => t.kind === 'AD_COMPLETED')) {
      flag('INV-T18', 'completed counter without a COMPLETED transaction');
    }
    if (s.rewards.rewarded > prev.rewards.rewarded &&
        !newTx.some(t => t.kind === 'AD_REWARDED' && (t.confirmed || t.outcome === 'UNCERTAIN_APPLIED'))) {
      flag('INV-T18', 'rewarded counter without a confirmed REWARDED transaction');
    }
    if (prev.tail && s.tail && s.tail.persistedThrough < prev.tail.persistedThrough) {
      flag('INV-T18', 'tail persistedThrough regressed');
    }
  }

  // ---- INV-T07 (structural: an active request must have a live owner or a bounded
  // terminal path; a formal show-in-progress must not lose its queue task)
  if (req && ACTIVE.includes(req.status)) {
    if (s.phase === 'RUNNING' && s.visible && req.status === 'SHOWING' && !s.session && !s.receipt && !s.pendingReceipt) {
      const coldPending = s.restore !== undefined || s.diag.includes('COLD_START');
      if (!coldPending) flag('INV-T07', 'SHOWING without session/receipt evidence');
    }
  }

  return v;
}

/**
 * Independent re-implementation of the two legal evidence axes (used by INV-T08
 * registration recompute). This mirrors the F07-R4 design rules — front request
 * line first, then the frozen away-wall axis — but is derived from the design
 * text, not by calling the model's mapReceipt.
 */
function expectedMapping(prev: ModelState, req: NonNullable<ModelState['request']>, mIn: number | undefined, wIn: number | undefined, cfg: Config): Mapping {
  const m = mIn;
  const w = wIn;
  if (req.born === 'CURSOR') return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
  // 1) front request line (strict same line on the creation generation)
  if (prev.visible && prev.time.mode === 'PF' && req.anchor && !req.broken && m !== undefined && SAFE(m) && m >= req.anchor.m) {
    if (w !== undefined) {
      if (!SAFE(w)) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
      if (prev.highWater - w > cfg.tol) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
      if (Math.abs((m - req.anchor.m) - (w - req.anchor.w)) > cfg.tol) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
    }
    const L = req.anchor.L + (m - req.anchor.m);
    if (!SAFE(L)) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
    return { ok: true, logical: L, source: 'FRONT_LINEAR' };
  }
  // 2) frozen wall axis from the surviving away interval (RV5-P1-02: a SHOW
  // notification alone does not end it; the matching resume does)
  const aw = prev.time.away;
  if (aw && !req.broken && w !== undefined && SAFE(w)) {
    if (prev.highWater - w > cfg.tol) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
    const offset = w - aw.startWall;
    if (offset < 0) return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
    if (m !== undefined && SAFE(m) && m >= aw.startMono && Math.abs(offset - (m - aw.startMono)) > cfg.tol) {
      return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
    }
    const L = aw.startedAt + offset;
    return SAFE(L) ? { ok: true, logical: L, source: 'AWAY_WALL' } : { ok: false, reason: 'AD_TIME_UNVERIFIED' };
  }
  return { ok: false, reason: 'AD_TIME_UNVERIFIED' };
}

// Exported for the PC-03 dedup-equivalence evidence: two states that only differ in
// behavior-irrelevant execution bookkeeping still share assertions on the frozen
// fields below (kept here so the proof table can reference the same list).
export const TRANSITION_READ_FIELDS = [
  'cursor', 'highWater', 'visible', 'version', 'phase', 'persistence', 'storageReason', 'clockFrozen',
  'time.mode', 'time.active', 'time.suspended', 'time.away', 'time.anchors', 'time.gen', 'time.fallback',
  'notifications', 'claims', 'hideQueue', 'showTasks', 'restore', 'offline', 'tail', 'pendingFinal', 'reports', 'request',
  'taskOrder', 'exec', 'pendingTx', 'txLog',
  'session', 'receipt', 'pendingReceipt', 'watchdog', 'nextSeq', 'nextObjectSeq', 'lastTerminalSeq', 'migrateRequested',
  'epoch', 'deleted', 'advanceLedger', 'basisLedger', 'diag', 'rewards', 'configVersion',
] as const;

export type { Basis };
