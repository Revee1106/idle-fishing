/**
 * Canonical JSON for configuration hashing (doc 16 §10.2):
 * - object keys recursively sorted by UTF-16 code unit
 * - arrays keep their order; sparse arrays and undefined elements are rejected
 * - no NaN / Infinity / undefined / bigint / -0 / non-plain objects
 * - integers beyond 2^53 must be Nat strings
 * - no Unicode normalization, no BOM
 * Hash input is UTF-8 bytes of the canonical string.
 */
import { isForbiddenKey, isPlainObject } from './util.ts';
import { sha256HexFromBytes } from './sha256.ts';

export class CanonicalJsonError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CanonicalJsonError';
  }
}

const MAX_DEPTH = 4096;

export function canonicalStringify(value: unknown): string {
  return write(value, 0, new Set<object>());
}

function write(value: unknown, depth: number, seen: Set<object>): string {
  if (depth > MAX_DEPTH) throw new CanonicalJsonError('canonical JSON nesting too deep');
  if (value === null) return 'null';
  switch (typeof value) {
    case 'string':
      return JSON.stringify(value);
    case 'boolean':
      return value ? 'true' : 'false';
    case 'number':
      if (!Number.isFinite(value)) throw new CanonicalJsonError('non-finite number');
      if (Object.is(value, -0)) throw new CanonicalJsonError('negative zero is not allowed');
      if (Number.isInteger(value) && !Number.isSafeInteger(value)) {
        throw new CanonicalJsonError(`unsafe integer must be encoded as Nat: ${value}`);
      }
      return JSON.stringify(value);
    case 'bigint':
      throw new CanonicalJsonError('raw bigint must be a Nat string');
    case 'undefined':
      throw new CanonicalJsonError('undefined is not allowed');
    case 'function':
    case 'symbol':
      throw new CanonicalJsonError(`${typeof value} is not allowed`);
    default:
      break;
  }
  if (typeof value !== 'object') throw new CanonicalJsonError('unsupported value');
  if (!Array.isArray(value) && !isPlainObject(value)) throw new CanonicalJsonError('non-plain object is not allowed');
  if (seen.has(value)) throw new CanonicalJsonError('circular reference');
  seen.add(value);
  let out: string;
  if (Array.isArray(value)) {
    const parts: string[] = [];
    for (let index = 0; index < value.length; index += 1) {
      if (!(index in value)) throw new CanonicalJsonError(`sparse array hole at ${index}`);
      if (value[index] === undefined) throw new CanonicalJsonError(`undefined array element at ${index}`);
      parts.push(write(value[index], depth + 1, seen));
    }
    out = `[${parts.join(',')}]`;
  } else {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record);
    for (const key of keys) {
      if (isForbiddenKey(key)) throw new CanonicalJsonError(`forbidden key: ${key}`);
    }
    keys.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    out = `{${keys.map((key) => `${JSON.stringify(key)}:${write(record[key], depth + 1, seen)}`).join(',')}}`;
  }
  seen.delete(value);
  return out;
}

/** UTF-8 encoder without TextEncoder (must run on Cocos/WeChat with no DOM). */
export function utf8Bytes(text: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < text.length ? text.charCodeAt(i + 1) : 0;
      if (next < 0xdc00 || next > 0xdfff) throw new CanonicalJsonError('lone high surrogate');
      const cp = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
      i += 1;
      bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      throw new CanonicalJsonError('lone low surrogate');
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return Uint8Array.from(bytes);
}

export function sha256HexUtf8(text: string): string {
  return sha256HexFromBytes(utf8Bytes(text));
}

export function sha256HexCanonical(value: unknown): string {
  return sha256HexUtf8(canonicalStringify(value));
}
