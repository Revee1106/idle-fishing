import assert from 'node:assert/strict';
import { unwrap } from '../fixed.ts';
import { assets } from './observation.ts';
import type { Evidence } from './observation.ts';
import type { Domain, Player } from './domain.ts';

export const DAY = 86_400_000;
export const FOREGROUND = 600_000;
export const BOUNDARIES = [FOREGROUND, 3_600_000, 28_800_000, DAY, 7 * DAY];
export type LoginRate = 1 | 2 | 4;

export function loginIntervals(rate: LoginRate, end: number) {
  assert([1, 2, 4].includes(rate));
  assert(Number.isSafeInteger(end) && end > 0 && end <= 7 * DAY);
  const cadence = DAY / rate;
  return Array.from({ length: Math.floor(end / cadence) + 1 }, (_, index) => {
    const login = index * cadence;
    return { login, hide: Math.min(login + FOREGROUND, end), terminal: login === end };
  });
}

export async function foreground(
  environment: Domain, player: Player, end: number, act: () => Promise<void>, guard: () => void,
) {
  assert(end >= environment.clock.wallNowMs());
  while (environment.clock.wallNowMs() + 1_000 < end) {
    guard();
    environment.clock.advanceTo(environment.clock.wallNowMs() + 1_000);
    unwrap(await player.app.tick(), 'foreground tick');
    await act();
  }
}

export async function calendar(environment: Domain, player: Player, rate: LoginRate, end: number,
  act: (login: number, first: boolean) => Promise<void>, write: Evidence, guard: () => void) {
  const { app } = player;
  const intervals = loginIntervals(rate, end);
  let frontMs = 0;
  let backMs = 0;
  let offlineActiveMs = 0;
  let offlinePauseMs = 0;
  let offlineLimitMs = 0;
  for (const [index, current] of intervals.entries()) {
    guard();
    if (index > 0) {
      const previous = intervals[index - 1];
      for (const at of BOUNDARIES.filter(at => previous.hide < at && at < current.login)) {
        write({ kind: 'milestone', naturalAt: at, confirmedAt: environment.observer.confirmed?.at,
          status: 'PENDING_CONFIRMATION', intervalStartedAt: previous.hide, lastConfirmed: environment.observer.confirmed,
          stateAtBoundary: 'NOT_OBSERVED' });
      }
      backMs += current.login - previous.hide;
      environment.clock.advanceTo(current.login);
      unwrap(await app.onShow(), 'login');
      const report = unwrap(app.read.reports({ limit: 10 }), 'offline reports').items
        .find(item => item.startedAt === previous.hide && item.endedAt === current.login);
      assert(report, 'expected genuine report for the latest login interval');
      assert.equal(report.acc.fishingMs + report.acc.pausedMs + report.acc.lostMs, current.login - previous.hide);
      offlineActiveMs += report.acc.fishingMs;
      offlinePauseMs += report.acc.pausedMs;
      offlineLimitMs += report.acc.lostMs;
      write({ kind: 'offline-confirmed', naturalAt: current.login, confirmedAt: environment.observer.confirmed?.at, report });
    }
    write({ kind: 'login', at: current.login, final: current.terminal, confirmed: environment.observer.confirmed });
    if (current.terminal) break;
    await act(index, true);
    await foreground(environment, player, current.hide, async () => act(index, false), guard);
    environment.clock.advanceTo(current.hide);
    if (current.hide === current.login + FOREGROUND) {
      // onHide advances to the boundary with allowStartAtTarget=false. The real
      // online advance supplies the boundary before the offline session opens.
      environment.observer.beforeHide(current.hide);
      unwrap(await app.onHide(), 'leave foreground');
      write({ kind: 'hide', at: current.hide, confirmed: environment.observer.confirmed,
        lastEngineState: environment.observer.latest ? assets(environment.observer.latest) : undefined });
    } else {
      unwrap(await app.tick(), 'end within foreground');
    }
    frontMs += current.hide - current.login;
  }
  const final = intervals[intervals.length - 1];
  if (final.hide < end) {
    for (const at of [...new Set([...BOUNDARIES, end])].filter(at => final.hide < at && at <= end)) {
      write({ kind: 'milestone', naturalAt: at, confirmedAt: environment.observer.confirmed?.at,
        status: 'PENDING_CONFIRMATION', intervalStartedAt: final.hide, lastConfirmed: environment.observer.confirmed,
        stateAtBoundary: 'NOT_OBSERVED' });
    }
    environment.clock.advanceTo(end);
    backMs += end - final.hide;
  }
  assert.equal(frontMs + backMs, end, 'calendar time conservation');
  const unconfirmedBackMs = backMs - offlineActiveMs - offlinePauseMs - offlineLimitMs;
  assert(unconfirmedBackMs >= 0);
  return { naturalMs: end, frontMs, backMs, logins: intervals.length, offlineActiveMs, offlinePauseMs,
    offlineLimitMs, unconfirmedBackMs };
}
