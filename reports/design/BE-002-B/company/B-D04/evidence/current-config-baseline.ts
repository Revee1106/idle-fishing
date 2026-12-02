/**
 * Verbatim baseline copy of the current config-side curve helpers.
 *
 * Source: packages/game-config/src/semantics.ts lines 1196-1229 at fixed HEAD
 * dab33a83a779386f3641a0deeb60531136cb03c3.  Kept as evidence so the known
 * defects can be reproduced without importing internals of game-config (the
 * helpers are module-private and the package ships compiled output only).
 *
 * run-lerp.ts verifies at runtime that this copy is character-identical
 * (line endings normalised) to the text between `function piecewiseYAt(` and
 * the `Upper bound of cast work` comment in the live source file.
 */

export const CURRENT_SOURCE_TEXT = `function piecewiseYAt(points: ReadonlyArray<{ x: number; y: number }>, x: number): number {
  if (points.length === 0) return 0;
  if (x <= points[0]!.x) return points[0]!.y;
  const last = points[points.length - 1]!;
  if (x >= last.x) return last.y;
  for (let index = 1; index < points.length; index += 1) {
    const left = points[index - 1]!;
    const right = points[index]!;
    if (x >= left.x && x <= right.x) {
      const span = right.x - left.x;
      return span > 0 ? left.y + ((right.y - left.y) * (x - left.x)) / span : Math.max(left.y, right.y);
    }
  }
  return last.y;
}

function maxPiecewiseYInRange(
  points: ReadonlyArray<{ x: number; y: number }>,
  minX: number,
  maxX: number
): number {
  if (points.length === 0) return 0;
  // lerpCurve clamps outside the control-point domain: x below the first point
  // takes the first y and x above the last point takes the last y. Evaluating
  // both range endpoints through piecewiseYAt therefore covers ranges entirely
  // left or right of the domain; a piecewise linear curve attains its maximum
  // at a range endpoint or a control point, so interior points complete the
  // exact maximum over the real weight interval.
  let best = Math.max(piecewiseYAt(points, minX), piecewiseYAt(points, maxX));
  for (const point of points) {
    if (point.x > minX && point.x < maxX && point.y > best) best = point.y;
  }
  return Number.isFinite(best) ? Math.max(0, best) : 0;
}`;

export function currentPiecewiseYAt(points: ReadonlyArray<{ x: number; y: number }>, x: number): number {
  if (points.length === 0) return 0;
  if (x <= points[0]!.x) return points[0]!.y;
  const last = points[points.length - 1]!;
  if (x >= last.x) return last.y;
  for (let index = 1; index < points.length; index += 1) {
    const left = points[index - 1]!;
    const right = points[index]!;
    if (x >= left.x && x <= right.x) {
      const span = right.x - left.x;
      return span > 0 ? left.y + ((right.y - left.y) * (x - left.x)) / span : Math.max(left.y, right.y);
    }
  }
  return last.y;
}

export function currentMaxPiecewiseYInRange(
  points: ReadonlyArray<{ x: number; y: number }>,
  minX: number,
  maxX: number
): number {
  if (points.length === 0) return 0;
  let best = Math.max(currentPiecewiseYAt(points, minX), currentPiecewiseYAt(points, maxX));
  for (const point of points) {
    if (point.x > minX && point.x < maxX && point.y > best) best = point.y;
  }
  return Number.isFinite(best) ? Math.max(0, best) : 0;
}
