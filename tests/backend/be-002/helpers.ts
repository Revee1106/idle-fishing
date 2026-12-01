import assert from 'node:assert/strict';
import type { RngState } from '@idle-fishing/contracts';

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) deepFreeze(record[key]);
    Object.freeze(value);
  }
  return value;
}

export function emptyRng(): RngState {
  return { algorithm: 'XOSHIRO128SS_V1', streams: {} };
}

export function rngWith(stream: string, words: [number, number, number, number]): RngState {
  return { algorithm: 'XOSHIRO128SS_V1', streams: { [stream]: [words[0], words[1], words[2], words[3]] } };
}

export function expectFault(fn: () => unknown, code: string): void {
  assert.throws(
    fn,
    (error: unknown) => error instanceof Error && (error as { code?: string }).code === code,
    `expected a CoreFault with code ${code}`
  );
}
