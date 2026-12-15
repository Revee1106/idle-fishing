import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Clock } from '../../../../../apps/simulator/if-content-p1/s2/domain.ts';
import { DAY, loginIntervals } from '../../../../../apps/simulator/if-content-p1/s2/calendar.ts';
import { parseArguments, runId, seed32 } from '../../../../../apps/simulator/if-content-p1/s2/run.ts';

test('daily calendars retain the terminal login without a new session', () => {
  for (const rate of [1, 2, 4] as const) {
    const schedule = loginIntervals(rate, 7 * DAY);
    assert.equal(schedule.length, 7 * rate + 1);
    assert.deepEqual(schedule.at(-1), { login: 7 * DAY, hide: 7 * DAY, terminal: true });
    for (const [index, item] of schedule.slice(0, -1).entries()) {
      assert.equal(item.login, index * DAY / rate);
      assert.equal(item.hide, item.login + 600_000);
    }
  }
});

test('clock requires a safe nondecreasing target', () => {
  const clock = new Clock();
  clock.advanceTo(6_000);
  assert.equal(clock.wallNowMs(), 6_000);
  assert.equal(clock.monotonicNowMs(), 6_000);
  assert.throws(() => clock.advanceTo(5_999));
  assert.throws(() => clock.advanceTo(Number.MAX_SAFE_INTEGER + 1));
});

test('A1 excludes any unregistered execution', () => {
  assert.equal(seed32('1'), 1);
  assert.equal(seed32('100'), 100);
  for (const seed of ['0', '101', '1.0', '001', '9e1']) assert.throws(() => seed32(seed));
  for (const id of ['../x', 'a/b', 'C:\\a', '.x']) assert.throws(() => runId(id));
  assert.throws(() => parseArguments(['run', '--seed', '1']), /locked/);
  assert.throws(() => parseArguments(['diagnose', '--case', 'C03', '--seed', '89', '--run-id', 'c03']), /unauthorized/);
  assert.throws(() => parseArguments(['diagnose', '--case', 'C01', '--seed', '89', '--seed', '89']), /duplicate/);
});
