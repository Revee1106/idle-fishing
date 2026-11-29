/**
 * BE-001 work package B: shared small utilities.
 * No platform APIs; safe for Node, Cocos and WeChat runtimes.
 */
import type { ConfigIssue } from '@idle-fishing/contracts';

export const ID_PATTERN = /^[A-Za-z0-9_.:-]+$/;
export const NAT_PATTERN = /^(0|[1-9][0-9]*)$/;
/** Canonical signed decimal: no "+", no leading zeros, no "-0". */
export const SIGNED_PATTERN = /^(0|-?[1-9][0-9]*)$/;
export const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/;
export const FORBIDDEN_KEYS: ReadonlySet<string> = new Set(['__proto__', 'prototype', 'constructor']);

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidId(value: unknown): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value);
}

export function isNat(value: unknown): value is string {
  return typeof value === 'string' && NAT_PATTERN.test(value);
}

export function isSigned(value: unknown): value is string {
  return typeof value === 'string' && SIGNED_PATTERN.test(value);
}

export function isSafeNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function isSafePositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function isRatio(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0 && value <= 1;
}

export function isMultiplier(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

export function compareUtf16(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * JSON Pointer (RFC 6901 subset).
 * The first argument is an existing pointer prefix (usually '' or '/config');
 * remaining segments are escaped and appended. Escapes only `~` and `/`.
 */
export function pointer(...segments: Array<string | number>): string {
  if (segments.length === 0) return '';
  const [base, ...rest] = segments;
  return String(base) + rest.map((segment) => `/${String(segment).replace(/~/g, '~0').replace(/\//g, '~1')}`).join('');
}

export function makeIssue(
  path: string,
  code: string,
  message: string,
  severity: 'ERROR' | 'WARNING' = 'ERROR'
): ConfigIssue {
  return { path, code, message, severity };
}

/** Stable order: path (UTF-16), then code, then message. */
export function sortIssues(issues: readonly ConfigIssue[]): ConfigIssue[] {
  return [...issues].sort((a, b) => {
    const p = compareUtf16(a.path, b.path);
    if (p !== 0) return p;
    const c = compareUtf16(a.code, b.code);
    if (c !== 0) return c;
    return compareUtf16(a.message, b.message);
  });
}

export function hasOwn(target: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(target, key);
}

/**
 * Deep clone of plain JSON data. Throws on unsupported values so a snapshot is
 * never created from data that could not be serialized deterministically.
 */
export function deepCloneJson<T>(value: T): T {
  const seen = new Set<object>();
  const clone = (input: unknown): unknown => {
    if (input === null) return null;
    switch (typeof input) {
      case 'string':
      case 'boolean':
        return input;
      case 'number':
        if (!Number.isFinite(input)) throw new Error('non-finite number');
        return input;
      case 'object': {
        if (seen.has(input as object)) throw new Error('circular reference');
        seen.add(input as object);
        let out: unknown;
        if (Array.isArray(input)) {
          out = input.map((item) => clone(item));
        } else {
          const record = input as Record<string, unknown>;
          const copy: Record<string, unknown> = {};
          for (const key of Object.keys(record)) {
            if (FORBIDDEN_KEYS.has(key)) throw new Error(`forbidden key ${key}`);
            copy[key] = clone(record[key]);
          }
          out = copy;
        }
        seen.delete(input as object);
        return out;
      }
      default:
        throw new Error(`unsupported value type: ${typeof input}`);
    }
  };
  return clone(value) as T;
}

/** Recursively freeze a plain data graph (arrays and objects). */
export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) deepFreeze(record[key]);
  }
  return value;
}

export function natToBigInt(value: string): bigint {
  if (!isNat(value)) throw new Error(`invalid Nat: ${value}`);
  return BigInt(value);
}

export function natFromBigInt(value: bigint): string {
  if (value < 0n) throw new Error('Nat cannot be negative');
  return value.toString(10);
}
