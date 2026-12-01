/**
 * Minimal dependency-free UTF-8 encoder for stream-name hashing.
 *
 * The formal module must not depend on Node/DOM (`TextEncoder`) so the same
 * source runs on Cocos and WeChat. Lone surrogates are rejected as invalid
 * input (they have no valid UTF-8 encoding).
 */
import { invalidArgument } from '../faults.ts';

export function utf8Encode(text: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < text.length ? text.charCodeAt(i + 1) : 0;
      if (next < 0xdc00 || next > 0xdfff) throw invalidArgument('lone high surrogate in stream name');
      const cp = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
      i++;
      bytes.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f)
      );
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      throw invalidArgument('lone low surrogate in stream name');
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return bytes;
}
