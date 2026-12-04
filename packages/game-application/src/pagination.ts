/**
 * Uniform cursor pagination (doc 17 §5 "分页协议").
 *
 * Cursor = base64url(UTF-8(JSON)) of {v, q, f, r, k}:
 *   v  payload version (1)
 *   q  query type
 *   f  normalized-filter SHA-256 (canonical JSON)
 *   r  logical revision the page was produced from
 *   k  complete stable sort key of the last emitted item
 * No offset paging, no Node Buffer / btoa / TextEncoder dependency.
 */
import { sha256HexCanonical } from '@idle-fishing/game-config';
import { isNat, natToBigInt } from '@idle-fishing/game-core/math';
import type { Id, Result } from '@idle-fishing/contracts';
import { fail } from './ports.ts';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function utf8Encode(text: string): number[] {
  const bytes: number[] = [];
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff) {
      const next = index + 1 < text.length ? text.charCodeAt(index + 1) : 0;
      if (next < 0xdc00 || next > 0xdfff) throw new Error('lone high surrogate');
      const cp = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
      index += 1;
      bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      throw new Error('lone low surrogate');
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return bytes;
}

function utf8Decode(bytes: readonly number[]): string {
  let text = '';
  for (let index = 0; index < bytes.length; index += 1) {
    const lead = bytes[index];
    if (lead < 0x80) {
      text += String.fromCharCode(lead);
      continue;
    }
    let read = 0;
    let code = 0;
    if (lead >= 0xc2 && lead <= 0xdf) {
      read = 1;
      code = lead & 0x1f;
    } else if (lead >= 0xe0 && lead <= 0xef) {
      read = 2;
      code = lead & 0x0f;
    } else if (lead >= 0xf0 && lead <= 0xf4) {
      read = 3;
      code = lead & 0x07;
    } else {
      throw new Error('invalid UTF-8 lead byte');
    }
    if (index + read > bytes.length - 1) throw new Error('truncated UTF-8');
    for (let offset = 1; offset <= read; offset += 1) {
      const next = bytes[index + offset];
      if (next === undefined || (next & 0xc0) !== 0x80) throw new Error('invalid UTF-8 continuation');
      code = (code << 6) | (next & 0x3f);
    }
    index += read;
    if ((read === 2 && code < 0x800) || (read === 3 && (code < 0x10000 || code > 0x10ffff)) ||
        (code >= 0xd800 && code <= 0xdfff)) {
      throw new Error('invalid UTF-8 scalar');
    }
    if (code >= 0x10000) {
      const cp = code - 0x10000;
      text += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    } else {
      text += String.fromCharCode(code);
    }
  }
  return text;
}

export function base64urlEncode(text: string): string {
  const bytes = utf8Encode(text);
  let output = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index];
    const b = index + 1 < bytes.length ? bytes[index + 1] : undefined;
    const c = index + 2 < bytes.length ? bytes[index + 2] : undefined;
    output += ALPHABET[a >> 2];
    output += ALPHABET[((a & 0x03) << 4) | ((b ?? 0) >> 4)];
    if (b !== undefined) output += ALPHABET[((b & 0x0f) << 2) | ((c ?? 0) >> 6)];
    if (c !== undefined) output += ALPHABET[c & 0x3f];
  }
  return output;
}

export function base64urlDecode(text: string): string {
  if (typeof text !== 'string' || text.length === 0 || !/^[A-Za-z0-9_-]+$/.test(text)) {
    throw new Error('invalid base64url alphabet');
  }
  if (text.length % 4 === 1) throw new Error('invalid base64url length');
  const bits: number[] = [];
  for (const char of text) bits.push(ALPHABET.indexOf(char));
  const bytes: number[] = [];
  for (let index = 0; index < bits.length; index += 4) {
    const a = bits[index];
    const b = bits[index + 1];
    const c = bits[index + 2];
    const d = bits[index + 3];
    bytes.push((a << 2) | ((b ?? 0) >> 4));
    if (c !== undefined) bytes.push(((b! & 0x0f) << 4) | (c >> 2));
    if (d !== undefined) bytes.push(((c! & 0x03) << 6) | d);
  }
  return utf8Decode(bytes);
}

export interface CursorEnvelope {
  readonly v: 1;
  readonly q: string;
  readonly f: string;
  readonly r: string;
  readonly k: Record<string, unknown>;
}

export function filterHash(query: string, filter: unknown): string {
  return sha256HexCanonical({ query, filter });
}

export function encodeCursor(envelope: CursorEnvelope): Id {
  return base64urlEncode(JSON.stringify(envelope));
}

export function decodeCursor(cursor: unknown): Result<CursorEnvelope> {
  if (typeof cursor !== 'string' || cursor.length === 0 || cursor.length > 4096) {
    return fail('INVALID_ARGUMENT', 'cursor must be a non-empty encoded string');
  }
  let parsed: unknown;
  try {
    const text = base64urlDecode(cursor);
    if (base64urlEncode(text) !== cursor) return fail('INVALID_ARGUMENT', 'cursor is not canonical base64url');
    parsed = JSON.parse(text);
    if (JSON.stringify(parsed) !== text) return fail('INVALID_ARGUMENT', 'cursor is not canonical JSON');
  } catch {
    return fail('INVALID_ARGUMENT', 'cursor is not valid base64url JSON');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return fail('INVALID_ARGUMENT', 'cursor payload must be an object');
  }
  const record = parsed as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  if (keys.join(',') !== 'f,k,q,r,v') return fail('INVALID_ARGUMENT', 'cursor payload has an invalid shape');
  if (record.v !== 1) return fail('INVALID_ARGUMENT', 'unsupported cursor version');
  if (typeof record.q !== 'string' || typeof record.f !== 'string' ||
      typeof record.r !== 'string' || !isNat(record.r)) {
    return fail('INVALID_ARGUMENT', 'cursor payload has invalid fields');
  }
  if (record.k === null || typeof record.k !== 'object' || Array.isArray(record.k)) {
    return fail('INVALID_ARGUMENT', 'cursor sort key must be an object');
  }
  return {
    ok: true,
    data: {
      v: 1,
      q: record.q,
      f: record.f,
      r: record.r,
      k: record.k as Record<string, unknown>,
    },
  };
}

export interface PageOptions {
  readonly limit: number;
  readonly maxPageSize: number;
}

export function validateLimit(limit: unknown, maxPageSize: number): Result<number> {
  if (!Number.isSafeInteger(limit) || (limit as number) < 1) {
    return fail('INVALID_ARGUMENT', 'limit must be a positive integer');
  }
  if (!Number.isSafeInteger(maxPageSize) || maxPageSize < 1) {
    return fail('CONFIG_INVALID', 'maxPageSize is invalid');
  }
  if ((limit as number) > maxPageSize) return fail('INVALID_ARGUMENT', 'limit exceeds maxPageSize');
  return { ok: true, data: limit as number };
}

export function revisionOf(value: string): bigint {
  return natToBigInt(value);
}

export { utf8Decode as decodeUtf8, utf8Encode as encodeUtf8 };
