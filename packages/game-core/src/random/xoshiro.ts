/**
 * Frozen deterministic PRNG core: xoshiro128** v1 with the project FNV-1a
 * stream-name seed derivation (docs/interfaces/19 §3, E09).
 *
 * This is a formal, production implementation. It does not read system time or
 * any system random source, and every logical sample consumes exactly two
 * next32 calls to form one U53 in [0, 1). No Math.random, no extra draws.
 */
import { invalidArgument } from '../faults.ts';
import { utf8Encode } from './utf8.ts';

export const PRNG_ALGORITHM = 'XOSHIRO128SS_V1' as const;
export type RngWords = readonly [number, number, number, number];
export type MutableRngWords = [number, number, number, number];

export function rotl32(x: number, k: number): number {
  return ((x << k) | (x >>> (32 - k))) >>> 0;
}

/** 32-bit FNV-1a over the UTF-8 bytes of the stream name (init 2166136261). */
export function fnv1a32(text: string): number {
  let hash = 0x811c9dc5;
  for (const byte of utf8Encode(text)) {
    hash = (hash ^ byte) >>> 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function mix32(value: number): number {
  let v = value >>> 0;
  v = Math.imul(v ^ (v >>> 16), 0x85ebca6b) >>> 0;
  v = Math.imul(v ^ (v >>> 13), 0xc2b2ae35) >>> 0;
  v = (v ^ (v >>> 16)) >>> 0;
  return v;
}

/**
 * Derive the four 32-bit words of one stream from the root seed and stream name.
 * Pure: it never touches any other stream and never advances anything.
 */
export function deriveStreamWords(rootSeed: number, streamName: string): MutableRngWords {
  if (!Number.isInteger(rootSeed) || rootSeed < 0 || rootSeed > 0xffffffff) {
    throw invalidArgument(`rootSeed must be a uint32: ${String(rootSeed)}`);
  }
  if (typeof streamName !== 'string' || streamName.length === 0) {
    throw invalidArgument('stream name must be a non-empty string');
  }
  let z = (rootSeed ^ fnv1a32(streamName)) >>> 0;
  const words: number[] = [];
  for (let i = 0; i < 4; i++) {
    z = (z + 0x9e3779b9) >>> 0;
    words.push(mix32(z));
  }
  const w0 = words[0];
  const w1 = words[1];
  const w2 = words[2];
  const w3 = words[3];
  if (w0 === 0 && w1 === 0 && w2 === 0 && w3 === 0) return [1, w1, w2, w3];
  return [w0, w1, w2, w3];
}

/** One xoshiro128** step. Returns the 32-bit output and the next four words. */
export function next32(words: RngWords): { value: number; state: MutableRngWords } {
  const s0 = words[0];
  const s1 = words[1];
  const s2 = words[2];
  const s3 = words[3];
  const result = Math.imul(rotl32(Math.imul(s1, 5) >>> 0, 7), 9) >>> 0;
  const t = (s1 << 9) >>> 0;
  const n2 = (s2 ^ s0) >>> 0;
  const n3 = (s3 ^ s1) >>> 0;
  const n1 = (s1 ^ n2) >>> 0;
  const n0 = (s0 ^ n3) >>> 0;
  const f2 = (n2 ^ t) >>> 0;
  const f3 = rotl32(n3, 11);
  return { value: result, state: [n0, n1, f2, f3] };
}

/**
 * Combine two 32-bit outputs into one U53 in [0, 1): first draw high 27 bits,
 * second draw high 26 bits, value = (a*2^26 + b) / 2^53.
 */
export function u53FromTwoNext32(first: number, second: number): number {
  const hi = (first >>> 0) >>> 5;
  const lo = (second >>> 0) >>> 6;
  return (hi * 67108864 + lo) / 9007199254740992;
}

/** One logical sample: exactly two next32 calls. Returns u and the advanced words. */
export function nextU53(words: RngWords): { u: number; state: MutableRngWords } {
  const a = next32(words);
  const b = next32(a.state);
  return { u: u53FromTwoNext32(a.value, b.value), state: b.state };
}

export function isUint32(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 0xffffffff;
}

/**
 * Validate one stream's four state words: dense length-4 array of uint32 that is
 * not all zero. Sparse arrays, holes and non-integers are rejected.
 */
export function assertValidWords(words: unknown, label: string): asserts words is MutableRngWords {
  if (!Array.isArray(words)) throw invalidArgument(`stream words must be an array: ${label}`);
  if (words.length !== 4) throw invalidArgument(`stream words must have length 4: ${label}`);
  for (let i = 0; i < 4; i++) {
    if (!Object.prototype.hasOwnProperty.call(words, i)) throw invalidArgument(`sparse stream words: ${label}`);
    if (!isUint32(words[i])) throw invalidArgument(`stream word must be a uint32: ${label}`);
  }
  if (words[0] === 0 && words[1] === 0 && words[2] === 0 && words[3] === 0) {
    throw invalidArgument(`all-zero stream words: ${label}`);
  }
}
