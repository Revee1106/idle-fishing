/**
 * BE-002-B B-D06 frozen configuration-side work quantizer.
 *
 * Package-private: this module is imported by semantics.ts only and is NOT
 * re-exported from the package index. It must stay independent of game-core
 * (no import) and reproduces the runtime `roundMicro` channel exactly:
 *
 *   1. legal min/max clamp
 *   2. finite, non-negative check
 *   3. binary64 multiply by 1e6 followed by Math.round (two-step rounding,
 *      half-up via Math.round — never replaced by exact rational quantization)
 *   4. safe-integer check
 *   5. positive values that round to zero are promoted to 1 micro (±0 stays 0)
 *   6. exact BigInt conversion
 *
 * The input must already be a certified finite WorkBound base (B-D04); the
 * stage gate rejects uncertified bounds before this function is called. The
 * null result maps to the `unquantizable` stage-work diagnostic.
 */

export interface WorkQuantizationBounds {
  readonly minWorkMs: number;
  readonly maxWorkMs: number;
}

export function quantizeCertifiedWork(
  certifiedBaseMs: number,
  bounds: WorkQuantizationBounds
): bigint | null {
  const clamped = Math.min(bounds.maxWorkMs, Math.max(bounds.minWorkMs, certifiedBaseMs));
  if (!Number.isFinite(clamped) || clamped < 0) return null;
  const rounded = Math.round(clamped * 1_000_000);
  if (!Number.isSafeInteger(rounded)) return null;
  const micro = rounded === 0 && clamped > 0 ? 1 : rounded;
  return BigInt(micro);
}
