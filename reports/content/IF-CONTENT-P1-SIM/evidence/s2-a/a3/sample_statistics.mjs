import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { nearestRank, quantiles, survivalQuantile } from '../../../../../../apps/simulator/if-content-p1/s2/statistics.ts';

const root = resolve(process.argv[2]);
const { runs } = JSON.parse(readFileSync(join(root, 'a3', 'trajectory-audit.stdout'), 'utf8'));
const scenarios = Object.values(runs).map(row => row.summary).filter(row => row.config?.mode === 'B');
const cells = new Map();
for (const sample of scenarios) {
  // The 24-hour and 7-day instances of the same cell use different horizons.
  const key = sample.config.cell + '@' + sample.config.duration;
  const group = cells.get(key) ?? [];
  group.push(sample);
  cells.set(key, group);
}
const report = {};
for (const [key, samples] of cells) {
  const valid = samples.filter(sample => sample.status === 'COMPLETE');
  const durations = valid.map(sample => Number(sample.business.final.activeMs));
  const censored = {};
  for (const name of ['firstCapture', 'firstLevel', 'firstPurchase', 'reservoir']) {
    const timings = valid.map(sample => {
      const found = sample.business.milestones[name];
      return { at: found ?? sample.virtualMs, event: found !== null };
    });
    censored[name] = {
      n: samples.length,
      usable: timings.length,
      reached: timings.filter(row => row.event).length,
      rightCensored: timings.filter(row => !row.event).length,
      missingOrFailed: samples.length - timings.length,
      quantileMs: Object.fromEntries(quantiles.map(p => [String(p), survivalQuantile(timings, p)])),
    };
  }
  report[key] = {
    n: samples.length,
    effectiveN: valid.length,
    failureOrMissing: samples.length - valid.length,
    activeTimeMs: {
      min: durations.length ? Math.min(...durations) : null,
      max: durations.length ? Math.max(...durations) : null,
      mean: durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null,
      quantile: Object.fromEntries(quantiles.map(p => [String(p), nearestRank(durations, p)])),
    },
    censored,
    exactBalances: valid.map(sample => ({ seed: sample.config.seed, gold: sample.business.final.gold,
      monetaryIn: sample.business.confirmedCashIn, monetaryOut: sample.business.confirmedCashOut,
      unsoldWarehouseEstimate: sample.warehouseUnprotectedValue, baitReference: sample.business.confirmedBaitReference,
      byReason: sample.business.byReason })),
  };
}
const contrasts = [['H01','H02'],['H02','H03'],['H04','H05'],['H02','H06']].map(([from, to]) => {
  const lhs = scenarios.find(sample => sample.config.id === from);
  const rhs = scenarios.find(sample => sample.config.id === to);
  if (lhs?.status !== 'COMPLETE' || rhs?.status !== 'COMPLETE') return { from, to, status: 'NOT_ESTIMABLE' };
  if (lhs.config.seed !== rhs.config.seed || lhs.virtualMs !== rhs.virtualMs) throw Error('invalid paired contrast');
  return { from, to, seed: lhs.config.seed, status:'OBSERVED_PAIRED_DELTA', deltaActiveMs: Number(rhs.business.final.activeMs) - Number(lhs.business.final.activeMs),
    deltaGold: (BigInt(rhs.business.final.gold) - BigInt(lhs.business.final.gold)).toString() };
});
console.log(JSON.stringify({ cells: report, contrasts }, null, 2));
