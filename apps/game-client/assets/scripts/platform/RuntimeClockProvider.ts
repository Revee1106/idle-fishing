/**
 * Formal Production ClockProvider & MonotonicTimelineGuard aligned with docs/interfaces/19 §2.
 *
 * Strictly production-only (contains NO VirtualClockProvider or test doubles):
 * - Foreground advances strictly via monotonic delta; if monotonicSupported === false,
 *   foreground progression freezes with CLOCK_ERROR instead of trusting Date.now() jumps.
 * - Detects wall clock rollback beyond tolerance (foreground) or strict rollback on resume.
 * - Clamps offline resume target by locked session deadline.
 */
import type { ClockProvider } from './PlatformTypes';

interface WxPerf {
  now?: () => number;
}

export function detectWxPerfMicrosecondUnit(sample: number): boolean {
  return Number.isFinite(sample) && sample > 1e12;
}

export class RuntimeClockProvider implements ClockProvider {
  readonly monotonicSupported: boolean;
  readonly monotonicSource: string;
  readonly wxPerfDivider: number;
  private readonly monoFn: () => number;

  constructor() {
    const g = globalThis as unknown as {
      wx?: { getPerformance?: () => WxPerf };
      performance?: { now?: () => number };
    };
    if (g.wx && typeof g.wx.getPerformance === 'function') {
      const perf = g.wx.getPerformance();
      if (perf && typeof perf.now === 'function') {
        const sample = perf.now();
        this.wxPerfDivider = detectWxPerfMicrosecondUnit(sample) ? 1000 : 1;
        this.monoFn = () => Math.floor(perf.now!() / this.wxPerfDivider);
        this.monotonicSupported = true;
        this.monotonicSource =
          this.wxPerfDivider === 1000
            ? 'wx.getPerformance(heuristic:us->ms,unverified_on_device)'
            : 'wx.getPerformance(heuristic:ms,unverified_on_device)';
        return;
      }
    }
    if (g.performance && typeof g.performance.now === 'function') {
      this.monoFn = () => Math.floor(g.performance!.now!());
      this.monotonicSupported = true;
      this.monotonicSource = 'performance.now(ms)';
      this.wxPerfDivider = 1;
      return;
    }
    this.monoFn = () => Date.now();
    this.monotonicSupported = false;
    this.monotonicSource = 'UNSUPPORTED_WALL_FALLBACK';
    this.wxPerfDivider = 1;
  }

  wallNowMs(): number {
    return Date.now();
  }

  monotonicNowMs(): number {
    return this.monoFn();
  }
}

export interface TimelineTickOutcome {
  readonly ok: boolean;
  readonly code: 'OK' | 'CLOCK_ERROR';
  readonly cursorMs: number;
  readonly highWaterMs: number;
  readonly frozen: boolean;
  readonly detail: string;
}

export interface ResumeTargetOutcome {
  readonly ok: boolean;
  readonly code: 'OK' | 'CLOCK_ERROR';
  readonly lockedTargetMs: number | null;
  readonly clampedByDeadline: boolean;
  readonly detail: string;
}

export class MonotonicTimelineGuard {
  cursorMs: number;
  highWaterMs: number;
  lastWallMs: number;
  frozen = false;
  private anchorLogicalMs: number;
  private anchorMonoMs: number;
  private readonly toleranceMs: number;

  constructor(clock: ClockProvider, toleranceMs = 2000) {
    const wall = clock.wallNowMs();
    const mono = clock.monotonicNowMs();
    this.cursorMs = wall;
    this.highWaterMs = wall;
    this.lastWallMs = wall;
    this.anchorLogicalMs = wall;
    this.anchorMonoMs = mono;
    this.toleranceMs = toleranceMs;
  }

  tickForeground(clock: ClockProvider): TimelineTickOutcome {
    const wall = clock.wallNowMs();

    if (!clock.monotonicSupported) {
      this.frozen = true;
      return {
        ok: false,
        code: 'CLOCK_ERROR',
        cursorMs: this.cursorMs,
        highWaterMs: this.highWaterMs,
        frozen: true,
        detail: `MONOTONIC_UNSUPPORTED: foreground progression frozen (${clock.monotonicSource})`,
      };
    }

    const mono = clock.monotonicNowMs();

    if (wall + this.toleranceMs < this.highWaterMs) {
      this.frozen = true;
      return {
        ok: false,
        code: 'CLOCK_ERROR',
        cursorMs: this.cursorMs,
        highWaterMs: this.highWaterMs,
        frozen: true,
        detail: `Wall rollback detected: wall=${wall}, highWater=${this.highWaterMs}, tol=${this.toleranceMs}`,
      };
    }

    if (this.frozen) {
      if (wall < this.highWaterMs) {
        return {
          ok: false,
          code: 'CLOCK_ERROR',
          cursorMs: this.cursorMs,
          highWaterMs: this.highWaterMs,
          frozen: true,
          detail: 'Still frozen until wall >= highWaterMs',
        };
      }
      this.frozen = false;
      this.anchorLogicalMs = this.cursorMs;
      this.anchorMonoMs = mono;
      this.lastWallMs = wall;
      return {
        ok: true,
        code: 'OK',
        cursorMs: this.cursorMs,
        highWaterMs: this.highWaterMs,
        frozen: false,
        detail: `Recovered from freeze and re-anchored at cursor=${this.cursorMs}`,
      };
    }

    if (mono < this.anchorMonoMs) {
      this.anchorLogicalMs = this.cursorMs;
      this.anchorMonoMs = mono;
    }

    const deltaMono = mono - this.anchorMonoMs;
    const candidate = Math.max(this.cursorMs, this.anchorLogicalMs + deltaMono);
    this.cursorMs = candidate;
    if (candidate > this.highWaterMs) this.highWaterMs = candidate;
    if (wall >= this.highWaterMs) {
      this.lastWallMs = wall;
    }

    return {
      ok: true,
      code: 'OK',
      cursorMs: this.cursorMs,
      highWaterMs: this.highWaterMs,
      frozen: false,
      detail: `Advanced via mono delta=${deltaMono}ms`,
    };
  }

  lockOfflineResumeTarget(clock: ClockProvider, deadlineMs: number): ResumeTargetOutcome {
    const wall = clock.wallNowMs();
    const mono = clock.monotonicNowMs();
    if (wall < this.highWaterMs) {
      this.frozen = true;
      return {
        ok: false,
        code: 'CLOCK_ERROR',
        lockedTargetMs: null,
        clampedByDeadline: false,
        detail: `Strict resume rollback rejected: wall=${wall} < highWater=${this.highWaterMs}`,
      };
    }
    this.frozen = false;
    const locked = Math.min(wall, deadlineMs);
    const clampedByDeadline = wall > deadlineMs;
    this.cursorMs = Math.max(this.cursorMs, locked);
    this.highWaterMs = Math.max(this.highWaterMs, wall);
    this.lastWallMs = wall;
    this.anchorLogicalMs = this.cursorMs;
    this.anchorMonoMs = mono;
    return {
      ok: true,
      code: 'OK',
      lockedTargetMs: locked,
      clampedByDeadline,
      detail: clampedByDeadline
        ? `Target clamped to deadline=${deadlineMs} (wall=${wall})`
        : `Target locked at wall=${locked}`,
    };
  }
}
