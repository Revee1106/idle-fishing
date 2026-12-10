// Independent invariant checker (oracle). Each check is derived from the frozen
// BE-009/BE-010 rules and the F07-R4 design text, NOT from the model transition
// functions: the expected relations are re-implemented here on purpose.
import { SAFE, type Config, type ModelState } from './types.ts';

export interface Violation { inv: string; detail: string }

const ACTIVE = ['CREATED', 'SHOWING', 'COMPLETED'];

export function checkInvariants(s: ModelState, cfg: Config, prev?: ModelState): Violation[] {
  const v: Violation[] = [];
  const flag = (inv: string, detail: string) => { if (!v.some(x => x.inv === inv && x.detail === detail)) v.push({ inv, detail }); };

  // ---- INV-T10 (checked first: physical timeline of the frozen save)
  if (s.offline) {
    const o = s.offline;
    if (!(o.startedAt <= o.settledUntil)) flag('INV-T10', `offline.startedAt>settledUntil ${o.startedAt}>${o.settledUntil}`);
    if (!(o.settledUntil <= s.cursor)) flag('INV-T10', `offline.settledUntil>cursor ${o.settledUntil}>${s.cursor}`);
    if (!(o.deadline - o.startedAt === o.allowance)) flag('INV-T10', 'offline.deadline-startedAt!=allowance');
    if (o.settledUntil > o.deadline) flag('INV-T10', 'offline.settledUntil>deadline');
  }
  if (!(s.cursor <= s.highWater)) flag('INV-T10', `cursor>highWater ${s.cursor}>${s.highWater}`);
  for (const r of s.reports) {
    if (!(r.startedAt <= r.endedAt)) flag('INV-T10', `report.startedAt>endedAt ${r.id}`);
    if (!(r.endedAt <= s.cursor)) flag('INV-T10', `report.endedAt>cursor ${r.id}`);
  }

  // ---- INV-T02 (monotonic business coordinates between adjacent states)
  if (prev) {
    if (s.cursor < prev.cursor) flag('INV-T02', `cursor regressed ${prev.cursor}->${s.cursor}`);
    if (s.highWater < prev.highWater) flag('INV-T02', `highWater regressed ${prev.highWater}->${s.highWater}`);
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
    if (!s.offline && !pendingClaim && s.hideQueue === 0 && s.restore === undefined) {
      flag('INV-T06', 'hidden with no offline / pending claim / queued hide');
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
      if (!(req.createdAt <= req.completedAt && req.completedAt <= req.expiresAt)) flag('INV-T01', 'completedAt outside window');
      if (req.status !== 'COMPLETED' && req.status !== 'REWARDED') flag('INV-T01', 'completedAt on non-completed status');
      const receiptMono = s.receipt?.mono;
      if (req.mappingSource === 'FRONT_LINEAR' && receiptMono !== undefined && req.born === 'PROVEN' && !req.broken) {
        const strict = req.createdAt + (receiptMono - req.createdMono);
        if (req.completedAt !== strict) flag('INV-T01', `front-linear completedAt ${req.completedAt} != ${strict}`);
      }
      if (req.mappingSource === 'AWAY_WALL' && receiptMono !== undefined && receiptMono >= req.createdMono) {
        const line = req.createdAt + (receiptMono - req.createdMono);
        if (Math.abs(req.completedAt - line) > cfg.tol) flag('INV-T01', `away-wall completedAt deviates beyond tol`);
      }
    }
    if ((req.status === 'FAILED' || req.status === 'CANCELLED') && req.completedAt !== undefined) {
      flag('INV-T01', 'failed request has completedAt');
    }
  }

  // ---- INV-T08 (registered mapping is fixed; bornCursor never maps)
  if (req && req.born === 'CURSOR' && req.completedAt !== undefined) {
    flag('INV-T08', 'bornCursor request completed with evidence');
  }
  if (s.receipt && s.pendingReceipt && s.receipt.requestId === s.pendingReceipt.requestId) {
    const a = JSON.stringify(s.receipt.mapping);
    const b = JSON.stringify(s.pendingReceipt.mapping);
    if (a !== b) flag('INV-T08', 'pending mapping differs from registered mapping');
  }

  // ---- INV-T13 (two commits, single reward)
  if (s.rewards.rewarded > s.rewards.completed) flag('INV-T13', 'REWARDED without COMPLETED');
  if (s.rewards.gold > 1) flag('INV-T13', 'GOLD rewarded more than once');
  if (req && req.status === 'REWARDED' && req.completedAt === undefined) flag('INV-T13', 'REWARDED without completedAt');
  if (s.lastTerminalSeq >= s.nextSeq) flag('INV-T13', 'terminal watermark not below nextSeq');

  // ---- INV-T04 (unexplained AHEAD must freeze; explained AHEAD needs a source)
  if (s.time.mode === 'PF' && s.time.active && s.diag.includes('AHEAD_UNEXPLAINED') && s.persistence !== 'FROZEN') {
    flag('INV-T04', 'AHEAD_UNEXPLAINED without frozen persistence');
  }

  // ---- INV-T03 (a PF line is always backed by a recorded anchor generation)
  if (s.time.mode === 'PF' && s.time.active) {
    const last = s.time.anchors[s.time.anchors.length - 1];
    if (!last || last.L !== s.time.active.L || last.m !== s.time.active.m) {
      flag('INV-T03', 'active PF line has no matching anchor generation');
    }
  }

  // ---- INV-T12 (claim outcomes are an explicit responsibility vocabulary)
  const OUTCOMES = ['OWNED', 'ZERO', 'COVERED'];
  for (const c of s.claims) {
    if (c.consumed && (!c.outcome || !OUTCOMES.includes(c.outcome))) {
      flag('INV-T12', `claim ${c.version} consumed with outcome ${c.outcome ?? 'NONE'}`);
    }
  }

  // ---- INV-T14 (migration only with a clean transaction surface)
  if (prev && s.diag.includes('MIGRATED') && !prev.diag.includes('MIGRATED') &&
      s.persistence === 'FROZEN' && s.storageReason === 'MIGRATION_FAILED') {
    flag('INV-T14', 'migrated while frozen by MIGRATION_FAILED');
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
