/**
 * IF-WX-PLAYABLE-V1 monotonic clock with real elapsed-time unit cross-check.
 *
 * - Uses wx.getPerformance().now() (or performance.now()) ONLY as the monotonic source.
 * - Calibrates milliseconds vs microseconds by comparing perf delta against actual elapsed
 *   wall time across multiple real sleeps, and rejects non-monotonic or ambiguous counters.
 * - Never falls back to Date.now() as a monotonic clock: if calibration fails, the clock is
 *   marked unusable (monotonicSupported=false) so the app's monotonic timeline guard stops
 *   progression with CLOCK_ERROR (fail closed).
 * - Runtime perf regressions/errors permanently mark the clock unusable.
 */

export type SessionClockStatus =
  | 'CALIBRATED'
  | 'PERF_UNAVAILABLE'
  | 'PERF_INVALID'
  | 'NON_MONOTONIC'
  | 'WALL_INVALID'
  | 'ELAPSED_TOO_SHORT'
  | 'UNIT_UNCERTAIN'
  | 'ELAPSED_MISMATCH';

export interface SessionClockPerfSource {
  readonly name: 'wx.getPerformance' | 'performance.now';
  now(): number;
}

export interface SessionClockOptions {
  readonly wallNow?: () => number;
  /** undefined = auto-detect runtime; null = explicitly unavailable (tests). */
  readonly perfSource?: SessionClockPerfSource | null;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly samples?: number;
  readonly sampleIntervalMs?: number;
  readonly toleranceRatio?: number;
  readonly minElapsedWallMs?: number;
}

export interface SessionClockCalibrationReport {
  readonly ok: boolean;
  readonly status: SessionClockStatus;
  readonly reason: string | null;
  readonly source: string | null;
  readonly unit: 'ms' | 'us' | null;
  readonly divider: number;
  readonly samples: number;
  readonly elapsedWallMs: number;
  readonly elapsedPerfRaw: number;
  readonly elapsedPerfNormalizedMs: number;
  readonly monotonic: boolean;
  readonly toleranceRatio: number;
  readonly calibratedAtWallMs: number | null;
}

export interface SessionClockRuntimeAnomaly {
  readonly code: string;
  readonly detail: string;
  readonly atWallMs: number;
}

function detectDefaultPerfSource(): SessionClockPerfSource | null {
  const g = globalThis as unknown as {
    wx?: { getPerformance?: () => { now?: () => number } };
    performance?: { now?: () => number };
  };
  if (g.wx && typeof g.wx.getPerformance === 'function') {
    try {
      const perf = g.wx.getPerformance();
      if (perf && typeof perf.now === 'function') {
        const fn = perf.now.bind(perf);
        return { name: 'wx.getPerformance', now: () => Number(fn()) };
      }
    } catch {
      // fall through to performance.now
    }
  }
  if (g.performance && typeof g.performance.now === 'function') {
    const fn = g.performance.now.bind(g.performance);
    return { name: 'performance.now', now: () => Number(fn()) };
  }
  return null;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function failedReport(
  status: SessionClockStatus,
  reason: string,
  base: Partial<SessionClockCalibrationReport>
): SessionClockCalibrationReport {
  return {
    ok: false,
    status,
    reason,
    source: base.source ?? null,
    unit: null,
    divider: 1,
    samples: base.samples ?? 0,
    elapsedWallMs: base.elapsedWallMs ?? 0,
    elapsedPerfRaw: base.elapsedPerfRaw ?? 0,
    elapsedPerfNormalizedMs: 0,
    monotonic: base.monotonic ?? false,
    toleranceRatio: base.toleranceRatio ?? 0,
    calibratedAtWallMs: null,
  };
}

export class SessionClock {
  private readonly wallFn: () => number;
  private readonly perf: SessionClockPerfSource | null;
  private readonly divider: number;
  private readonly calibration: SessionClockCalibrationReport;
  private usable: boolean;
  private lastRaw: number;
  private lastMono: number;
  private readonly anomalies: SessionClockRuntimeAnomaly[] = [];

  private constructor(
    wallFn: () => number,
    perf: SessionClockPerfSource | null,
    divider: number,
    calibration: SessionClockCalibrationReport,
    initialRaw: number
  ) {
    this.wallFn = wallFn;
    this.perf = perf;
    this.divider = divider;
    this.calibration = calibration;
    this.usable = calibration.ok && perf !== null;
    this.lastRaw = initialRaw;
    this.lastMono = Math.floor(initialRaw / divider);
  }

  static async calibrate(options: SessionClockOptions = {}): Promise<SessionClock> {
    const wallNow = options.wallNow ?? (() => Date.now());
    const sleep = options.sleep ?? defaultSleep;
    const sampleCount = Math.max(2, Math.trunc(options.samples ?? 3));
    const intervalMs = Math.max(10, Math.trunc(options.sampleIntervalMs ?? 90));
    const toleranceRatio = options.toleranceRatio ?? 0.4;
    const minElapsedWallMs = Math.max(1, options.minElapsedWallMs ?? 40);
    const perf = options.perfSource !== undefined ? options.perfSource : detectDefaultPerfSource();

    if (!perf) {
      return new SessionClock(
        wallNow,
        null,
        1,
        failedReport('PERF_UNAVAILABLE', 'No wx.getPerformance()/performance.now() monotonic source available', {
          toleranceRatio,
        }),
        0
      );
    }

    const walls: number[] = [];
    const raws: number[] = [];
    for (let i = 0; i < sampleCount; i += 1) {
      if (i > 0) await sleep(intervalMs);
      let wall = 0;
      let raw = 0;
      try {
        wall = wallNow();
        raw = perf.now();
      } catch (err) {
        return new SessionClock(
          wallNow,
          null,
          1,
          failedReport('WALL_INVALID', `clock sample threw: ${err instanceof Error ? err.message : String(err)}`, {
            source: perf.name,
            samples: i + 1,
            toleranceRatio,
          }),
          0
        );
      }
      if (typeof wall !== 'number' || !Number.isFinite(wall) || wall < 0 || !Number.isSafeInteger(Math.trunc(wall))) {
        return new SessionClock(
          wallNow,
          null,
          1,
          failedReport('WALL_INVALID', `invalid wall sample: ${String(wall)}`, {
            source: perf.name,
            samples: i + 1,
            toleranceRatio,
          }),
          0
        );
      }
      if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) {
        return new SessionClock(
          wallNow,
          null,
          1,
          failedReport('PERF_INVALID', `invalid perf sample: ${String(raw)}`, {
            source: perf.name,
            samples: i + 1,
            toleranceRatio,
          }),
          0
        );
      }
      if (i > 0 && raw < raws[i - 1]) {
        return new SessionClock(
          wallNow,
          null,
          1,
          failedReport('NON_MONOTONIC', `perf counter went backwards: ${raw} < ${raws[i - 1]}`, {
            source: perf.name,
            samples: i + 1,
            toleranceRatio,
            monotonic: false,
          }),
          0
        );
      }
      if (i > 0 && wall < walls[i - 1]) {
        return new SessionClock(
          wallNow,
          null,
          1,
          failedReport('WALL_INVALID', `wall clock went backwards during calibration: ${wall} < ${walls[i - 1]}`, {
            source: perf.name,
            samples: i + 1,
            toleranceRatio,
          }),
          0
        );
      }
      walls.push(wall);
      raws.push(raw);
    }

    const elapsedWallMs = walls[walls.length - 1] - walls[0];
    const elapsedPerfRaw = raws[raws.length - 1] - raws[0];
    const base = {
      source: perf.name,
      samples: sampleCount,
      elapsedWallMs,
      elapsedPerfRaw,
      toleranceRatio,
      monotonic: true,
    };

    if (elapsedWallMs < minElapsedWallMs) {
      return new SessionClock(
        wallNow,
        null,
        1,
        failedReport('ELAPSED_TOO_SHORT', `elapsed wall ${elapsedWallMs}ms < minimum ${minElapsedWallMs}ms`, base),
        0
      );
    }
    if (!(elapsedPerfRaw > 0)) {
      return new SessionClock(
        wallNow,
        null,
        1,
        failedReport('PERF_INVALID', `perf counter did not advance (delta=${elapsedPerfRaw})`, base),
        raws[raws.length - 1]
      );
    }

    const ratio = elapsedPerfRaw / elapsedWallMs;
    let unit: 'ms' | 'us';
    let divider: number;
    if (ratio >= 0.5 && ratio <= 2) {
      unit = 'ms';
      divider = 1;
    } else if (ratio >= 500 && ratio <= 2000) {
      unit = 'us';
      divider = 1000;
    } else {
      return new SessionClock(
        wallNow,
        null,
        1,
        failedReport('UNIT_UNCERTAIN', `perf/wall delta ratio ${ratio.toFixed(3)} is neither ms nor us`, base),
        raws[raws.length - 1]
      );
    }

    const elapsedPerfNormalizedMs = elapsedPerfRaw / divider;
    const errorRatio = Math.abs(elapsedPerfNormalizedMs - elapsedWallMs) / Math.max(1, elapsedWallMs);
    if (errorRatio > toleranceRatio) {
      return new SessionClock(
        wallNow,
        null,
        1,
        failedReport(
          'ELAPSED_MISMATCH',
          `normalized perf elapsed ${elapsedPerfNormalizedMs.toFixed(1)}ms differs from wall ${elapsedWallMs}ms (ratio ${errorRatio.toFixed(3)} > ${toleranceRatio})`,
          base
        ),
        raws[raws.length - 1]
      );
    }

    const report: SessionClockCalibrationReport = {
      ok: true,
      status: 'CALIBRATED',
      reason: null,
      source: perf.name,
      unit,
      divider,
      samples: sampleCount,
      elapsedWallMs,
      elapsedPerfRaw,
      elapsedPerfNormalizedMs,
      monotonic: true,
      toleranceRatio,
      calibratedAtWallMs: wallNow(),
    };
    return new SessionClock(wallNow, perf, divider, report, raws[raws.length - 1]);
  }

  get monotonicSupported(): boolean {
    return this.usable;
  }

  get monotonicSource(): string {
    if (!this.perf || !this.calibration.ok) return 'UNSUPPORTED';
    return `${this.perf.name}:${this.calibration.unit === 'us' ? 'us->ms' : 'ms'}`;
  }

  wallNowMs(): number {
    return this.wallFn();
  }

  monotonicNowMs(): number {
    if (!this.usable || !this.perf) return this.lastMono;
    try {
      const raw = this.perf.now();
      if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) {
        this.markAnomaly('PERF_INVALID', `invalid perf reading: ${String(raw)}`);
        return this.lastMono;
      }
      if (raw < this.lastRaw) {
        this.markAnomaly('NON_MONOTONIC_RUNTIME', `perf counter regressed: ${raw} < ${this.lastRaw}`);
        return this.lastMono;
      }
      const monoMs = Math.floor(raw / this.divider);
      if (monoMs < this.lastMono) {
        this.markAnomaly('NON_MONOTONIC_RUNTIME', `normalized monotonic ms regressed: ${monoMs} < ${this.lastMono}`);
        return this.lastMono;
      }
      this.lastRaw = raw;
      this.lastMono = monoMs;
      return monoMs;
    } catch (err) {
      this.markAnomaly('PERF_THROW', err instanceof Error ? err.message : String(err));
      return this.lastMono;
    }
  }

  private markAnomaly(code: string, detail: string): void {
    this.usable = false;
    let wall = 0;
    try {
      wall = Number(this.wallFn());
    } catch {
      wall = 0;
    }
    this.anomalies.push({ code, detail, atWallMs: Number.isFinite(wall) ? wall : 0 });
  }

  getCalibrationReport(): SessionClockCalibrationReport {
    return { ...this.calibration };
  }

  getRuntimeAnomalies(): SessionClockRuntimeAnomaly[] {
    return this.anomalies.map((a) => ({ ...a }));
  }

  isUsable(): boolean {
    return this.usable;
  }
}
