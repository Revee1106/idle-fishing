/**
 * Controllable virtual ClockProvider for deterministic tests and simulation
 * (docs/interfaces/19 §1-§2, contracts.ts ClockProvider).
 *
 * It reads no real Date.now / performance.now: every sample is whatever the test
 * set. The wall clock and the monotonic clock can be set and advanced
 * independently, so a test can reproduce a device wall-clock rollback, a forward
 * jump, or a monotonic reset. Full application clock semantics (high-water,
 * offline sessions, persistence, foreground/background lifecycle) are NOT
 * implemented here; those belong to IF-009.
 */
import type { ClockProvider, Ms } from '@idle-fishing/contracts';
import { invalidArgument, numericLimit } from '../faults.ts';

function assertClockMs(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw invalidArgument(`${label} must be a non-negative safe integer ms: ${String(value)}`);
  }
}

export class VirtualClock implements ClockProvider {
  private wallMs: number;
  private monoMs: number;

  constructor(wallMs: number = 0, monoMs: number = 0) {
    assertClockMs(wallMs, 'wallMs');
    assertClockMs(monoMs, 'monotonicMs');
    this.wallMs = wallMs;
    this.monoMs = monoMs;
  }

  wallNowMs(): Ms {
    return this.wallMs;
  }

  monotonicNowMs(): Ms {
    return this.monoMs;
  }

  /** Set the absolute device wall time (allows rollback or forward jump). */
  setWallMs(value: number): void {
    assertClockMs(value, 'wallMs');
    this.wallMs = value;
  }

  /** Set the absolute monotonic sample (allows a timer reset). */
  setMonotonicMs(value: number): void {
    assertClockMs(value, 'monotonicMs');
    this.monoMs = value;
  }

  /** Advance both clocks by the same real duration (normal foreground progress). */
  advance(realMs: number): void {
    assertClockMs(realMs, 'advance');
    const wall = this.wallMs + realMs;
    const mono = this.monoMs + realMs;
    if (!Number.isSafeInteger(wall) || !Number.isSafeInteger(mono)) {
      throw numericLimit('clock advance exceeds the safe millisecond range');
    }
    this.wallMs = wall;
    this.monoMs = mono;
  }

  /** Advance only the wall clock (device time moved independently). */
  advanceWallMs(realMs: number): void {
    assertClockMs(realMs, 'advanceWall');
    const wall = this.wallMs + realMs;
    if (!Number.isSafeInteger(wall)) throw numericLimit('wall advance exceeds the safe millisecond range');
    this.wallMs = wall;
  }

  /** Advance only the monotonic clock. */
  advanceMonotonicMs(realMs: number): void {
    assertClockMs(realMs, 'advanceMonotonic');
    const mono = this.monoMs + realMs;
    if (!Number.isSafeInteger(mono)) throw numericLimit('monotonic advance exceeds the safe millisecond range');
    this.monoMs = mono;
  }

  /** Reset the monotonic clock to a (possibly lower) absolute sample. */
  resetMonotonic(value: number): void {
    assertClockMs(value, 'monotonicMs');
    this.monoMs = value;
  }
}
