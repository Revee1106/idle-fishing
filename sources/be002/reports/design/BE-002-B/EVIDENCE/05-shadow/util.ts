/**
 * BE-001 work package B: shared small utilities (rework 01).
 * No platform APIs; safe for Node, Cocos and WeChat runtimes.
 */
import type { ConfigIssue } from '@idle-fishing/contracts';

/** Static configuration ID (doc 15 §3): no colon; runtime IDs use prefixes elsewhere. */
export const ID_PATTERN = /^[A-Za-z0-9_.-]+$/;
export const NAT_PATTERN = /^(0|[1-9][0-9]*)$/;
/** Canonical signed decimal: no "+", no leading zeros, no "-0". */
export const SIGNED_PATTERN = /^(0|-?[1-9][0-9]*)$/;
export const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/;
/** Pattern for dictionary keys: safe static IDs except prototype-polluting names. */
export const CONFIG_KEY_PATTERN = /^(?!(?:__proto__|constructor|prototype)$)[A-Za-z0-9_.-]+$/;

const FORBIDDEN_KEYS: readonly string[] = Object.freeze(['__proto__', 'prototype', 'constructor']);

/** Pure query; the backing list cannot be reached or mutated by callers. */
export function isForbiddenKey(key: string): boolean {
  return FORBIDDEN_KEYS.includes(key);
}

/** Plain JSON object only: prototype must be Object.prototype or null. */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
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

/** Deep-freeze the issue list and every issue object (validation results are immutable). */
export function freezeIssues(issues: readonly ConfigIssue[]): readonly ConfigIssue[] {
  const frozen = issues.map((issue) => Object.freeze({ ...issue }));
  return Object.freeze(frozen) as readonly ConfigIssue[];
}

export function hasOwn(target: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(target, key);
}

/**
 * Deep clone of plain JSON data. Rejects non-JSON structures, sparse arrays,
 * undefined elements, unsafe integers and cycles.
 */
export function deepCloneJson<T>(value: T): T {
  const seen = new Set<object>();
  const clone = (input: unknown, path: string): unknown => {
    if (input === null) return null;
    switch (typeof input) {
      case 'string':
      case 'boolean':
        return input;
      case 'number':
        if (!Number.isFinite(input)) throw new Error(`non-finite number at ${path}`);
        if (Object.is(input, -0)) throw new Error(`negative zero at ${path}`);
        if (Number.isInteger(input) && !Number.isSafeInteger(input)) throw new Error(`unsafe integer at ${path}`);
        return input;
      case 'object': {
        if (seen.has(input as object)) throw new Error(`circular reference at ${path}`);
        if (!Array.isArray(input) && !isPlainObject(input)) throw new Error(`non-plain object at ${path}`);
        seen.add(input as object);
        let out: unknown;
        if (Array.isArray(input)) {
          const array: unknown[] = [];
          for (let index = 0; index < input.length; index += 1) {
            if (!(index in input)) throw new Error(`sparse array at ${pointer(path, index)}`);
            if (input[index] === undefined) throw new Error(`undefined array element at ${pointer(path, index)}`);
            array.push(clone(input[index], pointer(path, index)));
          }
          out = array;
        } else {
          const record = input as Record<string, unknown>;
          const copy: Record<string, unknown> = {};
          for (const key of Object.keys(record)) {
            if (isForbiddenKey(key)) throw new Error(`forbidden key ${key} at ${pointer(path, key)}`);
            copy[key] = clone(record[key], pointer(path, key));
          }
          out = copy;
        }
        seen.delete(input as object);
        return out;
      }
      default:
        throw new Error(`unsupported value type ${typeof input} at ${path}`);
    }
  };
  return clone(value, '') as T;
}

/** Recursively freeze a plain data graph (arrays and objects). */
export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    if (Array.isArray(value)) {
      for (let index = 0; index < value.length; index += 1) deepFreeze(value[index]);
    } else {
      for (const key of Object.keys(value)) deepFreeze((value as Record<string, unknown>)[key]);
    }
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
