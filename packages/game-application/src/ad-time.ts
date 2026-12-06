import type { AdPlaybackResult, Ms } from '@idle-fishing/contracts';

/** One immutable logical↔monotonic anchor generation kept for ad receipt mapping. */
export interface AdAnchorSample {
  readonly generation: number;
  readonly anchorLogical: Ms;
  readonly anchorMono: Ms;
  readonly wall: Ms;
}

/** In-memory evidence for the current background interval (never persisted). */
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
 * Foreground: exact monotonic anchor generation. Background: exact offline
 * interval. No clamping, no processing-time substitution; unknown -> unverified.
 */
export function mapAdReceipt(
  result: AdPlaybackResult,
  anchors: readonly AdAnchorSample[],
  offline: AdOfflineEvidence | undefined,
  tolerance: Ms,
): AdTimeMapping {
  const mono = result.receivedAtMonotonicMs;
  const wall = result.receivedAtWallMs;

  if (safe(mono)) {
    let best: AdAnchorSample | undefined;
    for (const anchor of anchors) {
      if (anchor.anchorMono <= mono && (best === undefined || anchor.anchorMono >= best.anchorMono)) best = anchor;
    }
    if (best !== undefined) {
      const logical = best.anchorLogical + (mono - best.anchorMono);
      if (!safe(logical)) return UNVERIFIED;
      if (wall !== undefined) {
        if (!safe(wall)) return UNVERIFIED;
        if (Math.abs((mono - best.anchorMono) - (wall - best.wall)) > tolerance) return UNVERIFIED;
      }
      return { ok: true, logical };
    }
  }

  if (offline !== undefined && safe(wall)) {
    const offset = wall - offline.startWall;
    if (offset < 0 || offset > offline.allowanceMs) return UNVERIFIED;
    if (mono !== undefined) {
      if (!safe(mono)) return UNVERIFIED;
      if (Math.abs(offset - (mono - offline.startMono)) > tolerance) return UNVERIFIED;
    }
    const logical = offline.startedAt + offset;
    return safe(logical) ? { ok: true, logical } : UNVERIFIED;
  }

  return UNVERIFIED;
}
