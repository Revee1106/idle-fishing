/**
 * Formal weighted and probability draw helpers per docs/interfaces/16 §1.
 *
 * Both are pure: they consume a caller-supplied U in [0,1), never hold or advance
 * any RNG, and never add or skip a sample themselves. The sampling order is a
 * stable order (by UTF-16 Id, or an explicit given enumeration order) — never a
 * locale comparison and never object insertion order.
 */
import type { Id } from '@idle-fishing/contracts';
import { invalidArgument } from '../faults.ts';

export interface WeightedItem<T> {
  readonly id: Id;
  readonly weight: number;
  readonly value: T;
}

export type WeightOrder = 'BY_ID' | 'GIVEN';

function compareId(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Select one item from ordered non-negative weights.
 *  - only legal finite non-negative weights are accepted; zero weights are excluded;
 *  - all-zero / no positive weight returns null (no candidate);
 *  - weights are divided by the maximum weight before accumulation (overflow safety);
 *  - the first item whose running scaled sum is STRICTLY greater than U*total wins;
 *  - if rounding leaves the scan at the end, the last positive-weight item is taken;
 *  - U must be in [0,1).
 */
export function weightDraw<T>(
  items: ReadonlyArray<WeightedItem<T>>,
  u: number,
  order: WeightOrder = 'BY_ID'
): WeightedItem<T> | null {
  if (!Number.isFinite(u) || u < 0 || u >= 1) throw invalidArgument(`draw U must be in [0,1): ${String(u)}`);
  if (!Array.isArray(items)) throw invalidArgument('weight items must be an array');

  const positives: WeightedItem<T>[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw invalidArgument('weight item must be an object');
    if (typeof item.id !== 'string' || item.id.length === 0) throw invalidArgument('weight item id must be a non-empty string');
    const weight = item.weight;
    if (!Number.isFinite(weight) || weight < 0) throw invalidArgument(`weight must be finite non-negative: ${item.id}`);
    if (weight === 0) continue;
    if (seen.has(item.id)) throw invalidArgument(`duplicate weight id: ${item.id}`);
    seen.add(item.id);
    positives.push(item);
  }
  if (positives.length === 0) return null;

  if (order === 'BY_ID') positives.sort((a, b) => compareId(a.id, b.id));

  // U=0 must pick the first positive-weight candidate in the stable order.
  // Dividing by the maximum weight can underflow a tiny (but strictly positive)
  // weight such as Number.MIN_VALUE to 0, making the leading scaled cumulative sum
  // 0 and wrongly skipping it. Returning positives[0] here matches the normal scan
  // exactly whenever that weight stays positive, and only corrects the underflow
  // case. Zero weights are already excluded from `positives`, so they never win.
  if (u === 0) return positives[0];

  let maxWeight = 0;
  for (const item of positives) if (item.weight > maxWeight) maxWeight = item.weight;
  const scaled = positives.map((item) => item.weight / maxWeight);
  let total = 0;
  for (const s of scaled) total += s;
  if (!Number.isFinite(total) || total <= 0) throw invalidArgument('weight total must be positive finite');

  const target = u * total;
  let cumulative = 0;
  for (let i = 0; i < positives.length; i++) {
    cumulative += scaled[i];
    if (cumulative > target) return positives[i];
  }
  return positives[positives.length - 1];
}

/** Strict U < p in [0,1]; p=0 is never a hit, p=1 is always a hit (U<1). */
export function probabilityDraw(p: number, u: number): boolean {
  if (!Number.isFinite(p) || p < 0 || p > 1) throw invalidArgument(`probability must be in [0,1]: ${String(p)}`);
  if (!Number.isFinite(u) || u < 0 || u >= 1) throw invalidArgument(`draw U must be in [0,1): ${String(u)}`);
  return u < p;
}
