/**
 * Strict JSON parser for `ConfigRawInput.format === 'JSON_TEXT'`.
 *
 * It must reject duplicate object keys *before* a plain object is built
 * (doc 16 §10.2). Objects are constructed with a null prototype so keys such
 * as `__proto__` cannot pollute the prototype chain; schema/semantic checks
 * still report forbidden or malformed keys with JSON Pointer paths.
 */
import type { ConfigIssue } from '@idle-fishing/contracts';
import { makeIssue, pointer } from './util.ts';

export type StrictJsonResult =
  | { ok: true; value: unknown }
  | { ok: false; issues: ConfigIssue[] };

class ParseError extends Error {}

export function parseStrictJson(text: string, rootPath: string): StrictJsonResult {
  const issues: ConfigIssue[] = [];
  let index = 0;

  const fail = (message: string, path: string): never => {
    throw new ParseError(`${message} at ${path || '/'}`);
  };

  const skipWhitespace = (): void => {
    while (index < text.length) {
      const ch = text.charCodeAt(index);
      if (ch === 0x20 || ch === 0x09 || ch === 0x0a || ch === 0x0d) index += 1;
      else break;
    }
  };

  const parseString = (path: string): string => {
    if (text[index] !== '"') fail('expected string', path);
    index += 1;
    let out = '';
    while (index < text.length) {
      const ch = text[index]!;
      if (ch === '"') {
        index += 1;
        return out;
      }
      if (ch === '\\') {
        index += 1;
        const esc = text[index];
        if (esc === undefined) fail('unterminated escape', path);
        index += 1;
        switch (esc) {
          case '"': out += '"'; break;
          case '\\': out += '\\'; break;
          case '/': out += '/'; break;
          case 'b': out += '\b'; break;
          case 'f': out += '\f'; break;
          case 'n': out += '\n'; break;
          case 'r': out += '\r'; break;
          case 't': out += '\t'; break;
          case 'u': {
            const hex = text.slice(index, index + 4);
            if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail('invalid unicode escape', path);
            out += String.fromCharCode(parseInt(hex, 16));
            index += 4;
            break;
          }
          default:
            fail('invalid escape', path);
        }
        continue;
      }
      const code = ch.charCodeAt(0);
      if (code < 0x20) fail('unescaped control character', path);
      out += ch;
      index += 1;
    }
    return fail('unterminated string', path);
  };

  const parseNumber = (path: string): number => {
    const match = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/.exec(text.slice(index));
    if (match === null) return fail('invalid number', path);
    const token = match[0]!;
    index += token.length;
    const value = Number(token);
    if (!Number.isFinite(value)) fail('non-finite number', path);
    return value;
  };

  const parseLiteral = <T>(word: string, value: T, path: string): T => {
    if (text.slice(index, index + word.length) !== word) fail(`invalid literal`, path);
    index += word.length;
    return value;
  };

  const parseValue = (path: string): unknown => {
    skipWhitespace();
    const ch = text[index];
    if (ch === undefined) fail('unexpected end of input', path);
    if (ch === '{') return parseObject(path);
    if (ch === '[') return parseArray(path);
    if (ch === '"') return parseString(path);
    if (ch === 't') return parseLiteral('true', true, path);
    if (ch === 'f') return parseLiteral('false', false, path);
    if (ch === 'n') return parseLiteral('null', null, path);
    if (ch === '-' || (ch >= '0' && ch <= '9')) return parseNumber(path);
    return fail('unexpected token', path);
  };

  const parseArray = (path: string): unknown[] => {
    index += 1;
    const out: unknown[] = [];
    skipWhitespace();
    if (text[index] === ']') {
      index += 1;
      return out;
    }
    let item = 0;
    for (;;) {
      out.push(parseValue(pointer(path, item)));
      item += 1;
      skipWhitespace();
      const ch = text[index];
      if (ch === ',') {
        index += 1;
        continue;
      }
      if (ch === ']') {
        index += 1;
        return out;
      }
      fail('expected , or ]', path);
    }
  };

  const parseObject = (path: string): Record<string, unknown> => {
    index += 1;
    const out: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    const seen = new Set<string>();
    skipWhitespace();
    if (text[index] === '}') {
      index += 1;
      return out;
    }
    for (;;) {
      skipWhitespace();
      const keyPath = path;
      const key = parseString(keyPath);
      if (seen.has(key)) {
        issues.push(
          makeIssue(pointer(path, key), 'JSON_DUPLICATE_KEY', `duplicate object key ${JSON.stringify(key)}`)
        );
      } else {
        seen.add(key);
      }
      skipWhitespace();
      if (text[index] !== ':') fail('expected :', pointer(path, key));
      index += 1;
      out[key] = parseValue(pointer(path, key));
      skipWhitespace();
      const ch = text[index];
      if (ch === ',') {
        index += 1;
        continue;
      }
      if (ch === '}') {
        index += 1;
        return out;
      }
      fail('expected , or }', path);
    }
  };

  try {
    const value = parseValue(rootPath);
    skipWhitespace();
    if (index !== text.length) fail('unexpected trailing characters', rootPath);
    if (issues.length > 0) return { ok: false, issues };
    return { ok: true, value };
  } catch (error) {
    if (error instanceof ParseError) {
      return { ok: false, issues: [makeIssue(rootPath, 'JSON_PARSE', error.message)] };
    }
    throw error;
  }
}
