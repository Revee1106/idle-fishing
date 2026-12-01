/**
 * Formal `RandomApi.next` implementation (docs/interfaces/contracts.ts, doc 19 §3).
 *
 * Contract:
 *   next(state: Readonly<RngState>, rootSeed: number, stream: Id) -> { u, state }
 *
 * Guarantees:
 *  - rootSeed is validated on every call, including when the stream already exists;
 *  - the algorithm id, the streams container, every stored stream's four dense
 *    uint32 words (non all-zero) are validated; only own keys are read, so an
 *    inherited property is never mistaken for an existing stream;
 *  - the input state is never mutated; the returned state is fully independent
 *    from the input and each stream owns its own array (no shared mutable array);
 *  - a previously-absent stream is lazily derived from (rootSeed, name) without
 *    consuming any other stream; each logical sample consumes exactly two next32;
 *  - a failed validation throws before any candidate is produced, so the input
 *    is never polluted, which keeps candidate-RNG copy / rollback semantics safe.
 */
import type { RandomApi, RngState } from '@idle-fishing/contracts';
import { invalidArgument } from '../faults.ts';
import { assertStreamKey } from './streams.ts';
import {
  PRNG_ALGORITHM,
  assertValidWords,
  deriveStreamWords,
  nextU53,
  type MutableRngWords,
} from './xoshiro.ts';

function assertRootSeed(rootSeed: number): void {
  if (!Number.isInteger(rootSeed) || rootSeed < 0 || rootSeed > 0xffffffff) {
    throw invalidArgument(`rootSeed must be a uint32: ${String(rootSeed)}`);
  }
}

function assertStreamsContainer(state: Readonly<RngState>): Record<string, unknown> {
  if (state === null || typeof state !== 'object') throw invalidArgument('rng state must be an object');
  if (state.algorithm !== PRNG_ALGORITHM) {
    throw invalidArgument(`unsupported rng algorithm: ${String((state as { algorithm?: unknown }).algorithm)}`);
  }
  const streams: unknown = state.streams;
  if (streams === null || typeof streams !== 'object' || Array.isArray(streams)) {
    throw invalidArgument('rng streams must be an object');
  }
  const record = streams as Record<string, unknown>;
  for (const name of Object.keys(record)) {
    assertStreamKey(name);
    assertValidWords(record[name], name);
  }
  return record;
}

function copyWords(words: readonly number[]): MutableRngWords {
  return [words[0], words[1], words[2], words[3]];
}

/** Draw one U53 from `stream`; pure and allocation-safe for candidate states. */
export function drawU53(state: Readonly<RngState>, rootSeed: number, stream: string): { u: number; state: RngState } {
  assertRootSeed(rootSeed);
  assertStreamKey(stream);
  const streams = assertStreamsContainer(state);

  const hasOwn = Object.prototype.hasOwnProperty.call(streams, stream);
  const currentWords: MutableRngWords = hasOwn
    ? (streams[stream] as MutableRngWords)
    : deriveStreamWords(rootSeed, stream);
  const { u, state: advanced } = nextU53(currentWords);

  const nextStreams: Record<string, MutableRngWords> = {};
  for (const name of Object.keys(streams)) {
    if (name === stream) continue;
    nextStreams[name] = copyWords(streams[name] as number[]);
  }
  nextStreams[stream] = [advanced[0], advanced[1], advanced[2], advanced[3]];

  return { u, state: { algorithm: PRNG_ALGORITHM, streams: nextStreams } };
}

export const randomApi: RandomApi = { next: drawU53 };
