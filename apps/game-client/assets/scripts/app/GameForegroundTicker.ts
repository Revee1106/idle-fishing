/**
 * FE-002-C Single Application-Level Foreground Ticker.
 *
 * Drives `FormalAppController.tick()` at a steady foreground cadence ONLY while:
 * - ticker is started and not disposed
 * - foreground is active (paused immediately on platform HIDE / BACKGROUND)
 * - controller is in RUNNING + READY
 *
 * Never computes gameplay progress, gold, fish, or XP on its own; never resets or
 * cancels active fishing when switching UI pages.
 */
import type { FormalAppController } from './FormalAppController';

export interface ForegroundTickerOptions {
  readonly intervalMs?: number;
}

export class GameForegroundTicker {
  private readonly controller: FormalAppController;
  private readonly intervalMs: number;
  private timerId: ReturnType<typeof setInterval> | null = null;
  private foreground = true;
  private ticking = false;
  private disposed = false;
  private tickCount = 0;

  constructor(controller: FormalAppController, options: ForegroundTickerOptions = {}) {
    this.controller = controller;
    this.intervalMs = Math.max(50, Math.round(options.intervalMs ?? 250));
  }

  start(): void {
    if (this.disposed || this.timerId !== null) return;
    this.timerId = setInterval(() => {
      void this.stepOnce();
    }, this.intervalMs);
  }

  stop(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  setForeground(isForeground: boolean): void {
    this.foreground = isForeground;
  }

  isRunning(): boolean {
    return !this.disposed && this.timerId !== null && this.foreground;
  }

  getTickCount(): number {
    return this.tickCount;
  }

  async stepOnce(): Promise<boolean> {
    if (this.disposed || !this.foreground || this.ticking || this.controller.isDestroyed()) {
      return false;
    }
    const s = this.controller.getState();
    if (!s.bound || s.runState !== 'RUNNING' || s.persistence.status !== 'READY') {
      return false;
    }
    if (s.initInFlight || s.commandInFlight || s.recoveryInFlight || s.startNewGameInFlight || s.deleteInFlight) {
      return false;
    }
    this.ticking = true;
    try {
      const res = await this.controller.tick();
      if (res.ok) {
        this.tickCount += 1;
        return true;
      }
      return false;
    } finally {
      this.ticking = false;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.foreground = false;
    this.stop();
  }
}
