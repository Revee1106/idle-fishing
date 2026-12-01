/**
 * Stream-name rules for the deterministic PRNG (docs/interfaces/19 §3).
 *
 * Two distinct concerns are kept separate:
 *  - the low-level generic stream-key rules used for keys already present in
 *    `RngState.streams` (any non-empty string that is not a dangerous key — the
 *    environment stream name is a JSON combo key and is NOT a single content Id);
 *  - the business call sites, which use the fixed stream-name constants below.
 *
 * The environment stream key is the JSON array combo
 * `JSON.stringify(['environment', configVersion, regionId])`; each raw component
 * is validated against the frozen content-Id contract before combination. A
 * custom separator is never used (it could collide).
 */
import { invalidArgument } from '../faults.ts';

const CONTENT_ID = /^[a-zA-Z0-9_.-]+$/;
const FORBIDDEN_KEYS: ReadonlySet<string> = new Set(['__proto__', 'prototype', 'constructor']);

export const STREAM_WAIT = 'wait';
export const STREAM_SPECIES = 'species';
export const STREAM_INDIVIDUAL = 'individual';
export const STREAM_CAPTURE = 'capture';
export const STREAM_PERSONAL_EVENT = 'personal-event';

export const BUSINESS_STREAMS: readonly string[] = [
  STREAM_WAIT,
  STREAM_SPECIES,
  STREAM_INDIVIDUAL,
  STREAM_CAPTURE,
  STREAM_PERSONAL_EVENT,
];

export function isForbiddenKey(key: string): boolean {
  return FORBIDDEN_KEYS.has(key);
}

/** Frozen content-Id contract: /^[a-zA-Z0-9_.-]+$/ and not a dangerous key. */
export function isContentId(value: unknown): value is string {
  return typeof value === 'string' && CONTENT_ID.test(value) && !FORBIDDEN_KEYS.has(value);
}

/**
 * Low-level stream-key check for keys stored in `RngState.streams`. This is
 * deliberately NOT the content-Id regex: environment stream keys are JSON combo
 * strings. It only rejects empty/non-string names and dangerous dictionary keys.
 */
export function assertStreamKey(name: unknown): asserts name is string {
  if (typeof name !== 'string' || name.length === 0) {
    throw invalidArgument('stream name must be a non-empty string');
  }
  if (FORBIDDEN_KEYS.has(name)) {
    throw invalidArgument(`forbidden stream name key: ${name}`);
  }
}

/** `JSON.stringify(['environment', configVersion, regionId])`, each Id validated. */
export function environmentStreamName(configVersion: string, regionId: string): string {
  if (!isContentId(configVersion)) {
    throw invalidArgument(`configVersion is not a valid content Id: ${String(configVersion)}`);
  }
  if (!isContentId(regionId)) {
    throw invalidArgument(`regionId is not a valid content Id: ${String(regionId)}`);
  }
  return JSON.stringify(['environment', configVersion, regionId]);
}
