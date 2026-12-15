import { createHash } from 'node:crypto';

/** Deterministic canonical serialization: object keys sorted, arrays in order. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('non-finite number in canonical JSON');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return '[' + value.map(item => stableStringify(item)).join(',') + ']';
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return '{' + keys.map(key => JSON.stringify(key) + ':' + stableStringify(record[key])).join(',') + '}';
  }
  throw new TypeError('unsupported canonical JSON value: ' + typeof value);
}

export function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export function canonicalHash(value: unknown): string {
  return sha256Text(stableStringify(value));
}

export interface Difference {
  path: string;
  left: unknown;
  right: unknown;
}

/** First structural difference in stable key order, for evidence messages. */
export function firstDifference(left: unknown, right: unknown, path = '$'): Difference | undefined {
  if (Object.is(left, right)) return undefined;
  if (Array.isArray(left) && Array.isArray(right)) {
    if (left.length !== right.length) return { path: path + '.length', left: left.length, right: right.length };
    for (let index = 0; index < left.length; index++) {
      const found = firstDifference(left[index], right[index], path + '[' + index + ']');
      if (found) return found;
    }
    return undefined;
  }
  if (left !== null && right !== null && typeof left === 'object' && typeof right === 'object' &&
      !Array.isArray(left) && !Array.isArray(right)) {
    const a = left as Record<string, unknown>;
    const b = right as Record<string, unknown>;
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
    for (const key of keys) {
      if (!(key in a)) return { path: path + '.' + key, left: '<missing>', right: b[key] };
      if (!(key in b)) return { path: path + '.' + key, left: a[key], right: '<missing>' };
      const found = firstDifference(a[key], b[key], path + '.' + key);
      if (found) return found;
    }
    return undefined;
  }
  return { path, left, right };
}
