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
