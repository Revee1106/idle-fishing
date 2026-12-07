import type { AdPlaybackResult, Ms } from '@idle-fishing/contracts';

/** One immutable logical↔monotonic anchor generation with its exact validity interval. */
export interface AdAnchorSample {
  readonly generation: number;
  readonly anchorLogical: Ms;
  readonly anchorMono: Ms;
  readonly wall: Ms;
  /** Exclusive end of this anchor generation; undefined means still open. */
  readonly endMono?: Ms;
}

/** In-memory evidence for a background interval (never persisted). */
export interface AdOfflineEvidence {
  readonly sessionId: string;
  readonly startedAt: Ms;
  readonly allowanceMs: Ms;
  readonly startWall: Ms;
  readonly startMono: Ms;
}

export type AdTimeMapping =
  | { readonly ok: true; readonly logical: Ms }
  | { readonly ok: false; readonly reason: 'AD_TIME_UNVERIFIED' };

const UNVERIFIED: AdTimeMapping = { ok: false, reason: 'AD_TIME_UNVERIFIED' };

function safe(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/**
 * Maps a platform-sampled receipt to the accepted logical timeline.
 * Foreground: the unique anchor generation whose [anchorMono,endMono) contains
 * the receipt. Background: the exact offline interval (the offline fishing
 * allowance is NOT an ad-validity bound). Anything unprovable is unverified;
 * there is no clamp and no processing-time substitution.
 */
export function mapAdReceipt(
  result: AdPlaybackResult,
  anchors: readonly AdAnchorSample[],
  offline: AdOfflineEvidence | undefined,
  tolerance: Ms,
  highWaterMs: Ms,
): AdTimeMapping {
  const mono = result.receivedAtMonotonicMs;
  const wall = result.receivedAtWallMs;

  if (safe(mono)) {
    // A receipt must fall into exactly one recorded anchor generation. Two
    // covering generations (for example after a monotonic reset) leave the
    // interval ambiguous: reject instead of preferring the newer anchor.
    const matches = anchors.filter(anchor =>
      anchor.anchorMono <= mono && (anchor.endMono === undefined || mono < anchor.endMono));
    if (matches.length > 1) return UNVERIFIED;
    const match = matches[0];
    if (match !== undefined) {
      const logical = match.anchorLogical + (mono - match.anchorMono);
      if (!safe(logical)) return UNVERIFIED;
      if (wall !== undefined) {
        if (!safe(wall)) return UNVERIFIED;
        if (highWaterMs - wall > tolerance) return UNVERIFIED;
        if (Math.abs((mono - match.anchorMono) - (wall - match.wall)) > tolerance) return UNVERIFIED;
      }
      return { ok: true, logical };
    }
  }

  if (offline !== undefined && safe(wall)) {
    if (highWaterMs - wall > tolerance) return UNVERIFIED;
    const offset = wall - offline.startWall;
    if (offset < 0) return UNVERIFIED;
    if (safe(mono) && mono >= offline.startMono) {
      // A monotonic reset makes the old base incomparable; the wall/high-water
      // evidence remains the formal offline basis in that case.
      if (Math.abs(offset - (mono - offline.startMono)) > tolerance) return UNVERIFIED;
    }
    const logical = offline.startedAt + offset;
    return safe(logical) ? { ok: true, logical } : UNVERIFIED;
  }

  return UNVERIFIED;
}

export interface AdTimeBasis {
  readonly logical: Ms;
  readonly mono: Ms;
  readonly wall: Ms;
}

function project(
  basis: AdTimeBasis, mono: Ms, wall: Ms, tolerance: Ms, highWater: Ms,
): Ms | undefined {
  if (!safe(basis.mono) || !safe(basis.wall) || !safe(mono) || !safe(wall) ||
      !safe(tolerance) || mono < basis.mono || highWater - wall > tolerance) return undefined;
  const elapsed = mono - basis.mono;
  if (Math.abs(elapsed - (wall - basis.wall)) > tolerance) return undefined;
  const logical = basis.logical + elapsed;
  return safe(logical) ? logical : undefined;
}

/** Receipt evidence owned by one save identity, independent of the world cursor. */
export class AdTimeEvidence {
  private readonly anchors: AdAnchorSample[] = [];
  private active: AdTimeBasis | undefined;
  private suspended: AdTimeBasis | undefined;
  private away: AdOfflineEvidence | undefined;
  private generation = 0;
  private visibleValue = true;
  private versionValue = 0;

  get visible(): boolean { return this.visibleValue; }
  get version(): number { return this.versionValue; }
  get hasEstablishedAnchor(): boolean { return this.generation > 0; }

  hide(mono: Ms, wall: Ms, tolerance: Ms | undefined, highWater: Ms, allowanceMs: Ms): void {
    if (!this.visibleValue) return;
    this.visibleValue = false;
    this.versionValue += 1;
    const active = this.active;
    if (active === undefined) return;
    this.suspended = active;
    const logical = tolerance === undefined ? UNVERIFIED :
      mapAdReceipt({ result: 'COMPLETED', receivedAtMonotonicMs: mono, receivedAtWallMs: wall },
        this.anchors, undefined, tolerance, highWater);
    this.close(mono);
    this.away = logical.ok ? {
      sessionId: `hide:${this.versionValue}`, startedAt: logical.logical, allowanceMs, startWall: wall, startMono: mono,
    } : undefined;
  }

  show(): number {
    if (!this.visibleValue) {
      this.visibleValue = true;
      this.versionValue += 1;
    }
    return this.versionValue;
  }

  resume(
    version: number, mono: Ms, wall: Ms, tolerance: Ms, highWater: Ms, basis?: AdTimeBasis | null,
  ): void {
    if (!this.visibleValue || version !== this.versionValue) return;
    // A matching SHOW has completed the business transition. Even when its
    // foreground clock is unusable, the old background interval ends here.
    this.away = undefined;
    const source = basis === undefined ? this.active ?? this.suspended : basis;
    const logical = source == null ? undefined : project(source, mono, wall, tolerance, highWater);
    if (logical === undefined) {
      this.suspended = source ?? undefined;
      this.close(mono);
      return;
    }
    if (basis === undefined && this.active !== undefined) return;

    this.close(mono);
    this.active = { logical, mono, wall };
    this.anchors.push({ generation: ++this.generation, anchorLogical: logical, anchorMono: mono, wall });
    if (this.anchors.length > 64) this.anchors.shift();
    this.suspended = undefined;
  }

  invalidateForeground(mono: Ms): void {
    if (this.active === undefined) return;
    this.suspended = undefined;
    this.close(mono);
  }

  map(result: AdPlaybackResult, tolerance: Ms, highWater: Ms): AdTimeMapping {
    if (this.active === undefined) return mapAdReceipt(result, [], this.away, tolerance, highWater);
    const mono = result.receivedAtMonotonicMs;
    if (!safe(mono) || mono < this.active.mono) return UNVERIFIED;
    return mapAdReceipt(result, this.anchors, undefined, tolerance, highWater);
  }

  clear(): void {
    this.anchors.length = 0;
    this.generation = 0;
    this.active = undefined;
    this.suspended = undefined;
    this.away = undefined;
    this.versionValue += 1;
  }

  private close(mono: Ms): void {
    if (this.active === undefined) return;
    const anchor = this.anchors[this.anchors.length - 1]!;
    this.active = undefined;
    if (!safe(mono) || mono < anchor.anchorMono) {
      this.anchors.pop();
      return;
    }
    this.anchors[this.anchors.length - 1] = { ...anchor, endMono: mono };
  }
}
