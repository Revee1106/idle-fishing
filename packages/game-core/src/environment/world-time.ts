import type { ConfigSnapshot, DayPhase, Ms } from '@idle-fishing/contracts';
import { CoreFault, invalidArgument, numericLimit } from '../faults.ts';
import { isContentId } from '../random/streams.ts';

type World = ConfigSnapshot['world'];
const SPEED = 12n;
const MINUTE_MS = 60_000;
const DAY_MS = 1440 * MINUTE_MS;
export const MAX_MS = BigInt(Number.MAX_SAFE_INTEGER);

export function isMs(value: unknown): value is Ms {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function configFault(message: string): CoreFault {
  return new CoreFault('CONFIG_INVALID', message);
}

export function checkedMs(value: bigint, label: string): Ms {
  if (value < 0n || value > MAX_MS) throw numericLimit(`${label} is outside the Ms range`);
  return Number(value);
}

export function worldTimeAt(world: World, realMs: Ms): Ms {
  if (!isMs(realMs)) throw invalidArgument('logical time must be a nonnegative safe integer');
  if (!world || world.speed !== Number(SPEED) || !isMs(world.anchorRealMs) || !isMs(world.anchorGameMs)) {
    throw configFault('invalid world clock configuration');
  }
  const elapsed = BigInt(realMs) - BigInt(world.anchorRealMs);
  return checkedMs(BigInt(world.anchorGameMs) + elapsed * SPEED, 'world time');
}

export function validateDayPhases(phases: readonly Readonly<DayPhase>[]): void {
  if (!Array.isArray(phases)) throw configFault('missing day phases');
  let start = 0;
  const ids = new Set<string>();
  for (const phase of phases) {
    if (!phase || !isContentId(phase.id) || ids.has(phase.id) || phase.startMinute !== start ||
        !Number.isInteger(phase.endMinute) || phase.endMinute <= start || phase.endMinute > 1440) {
      throw configFault('day phases must have unique IDs and cover one day contiguously');
    }
    ids.add(phase.id);
    start = phase.endMinute;
  }
  if (start !== 1440) throw configFault('day phases must cover the full game day');
}

export function phaseAtGameTime(phases: readonly Readonly<DayPhase>[], gameMs: Ms): Readonly<DayPhase> {
  const offset = gameMs % DAY_MS;
  const phase = phases.find(({ startMinute, endMinute }) =>
    offset >= startMinute * MINUTE_MS && offset < endMinute * MINUTE_MS);
  if (!phase) throw configFault('no day phase covers the current game time');
  return phase;
}

function positiveRealDuration(gameMs: bigint): bigint {
  return (gameMs + SPEED - 1n) / SPEED;
}

export function durationInRealMs(gameMs: Ms): Ms {
  if (!isMs(gameMs) || gameMs === 0) throw configFault('game duration must be a positive safe integer');
  return Number(positiveRealDuration(BigInt(gameMs)));
}

export function futureAt(at: Ms, positiveDuration: Ms, label: string): Ms {
  return checkedMs(BigInt(at) + BigInt(positiveDuration), label);
}

export function phaseBoundary(world: World, at: Ms, gameMs = worldTimeAt(world, at)): bigint {
  const phase = phaseAtGameTime(world.dayPhases, gameMs);
  const delta = phase.endMinute * MINUTE_MS - gameMs % DAY_MS;
  return BigInt(at) + positiveRealDuration(BigInt(delta));
}

/** The first discrete real millisecond at or after the next game-time phase boundary. */
export function nextDayPhaseAt(world: World, at: Ms): Ms {
  const gameMs = worldTimeAt(world, at);
  validateDayPhases(world.dayPhases);
  const next = checkedMs(phaseBoundary(world, at, gameMs), 'next day phase boundary');
  worldTimeAt(world, next);
  return next;
}
