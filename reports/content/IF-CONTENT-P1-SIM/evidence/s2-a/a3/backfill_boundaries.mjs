import { createReadStream } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';

const root = resolve(process.argv[2]);
const boundaries = [3_600_000, 28_800_000];
const output = {};
for (const id of ['h01', 'h02', 'h03', 'h04', 'h05', 'h06', 'h07']) {
  const trace = createInterface({ input: createReadStream(join(root, 'a3-' + id, 'trace.jsonl')), crlfDelay: Infinity });
  const checkpoints = boundaries.map(at => ({ at, confirmedAt: null, cash: 0n, earned: 0n, spent: 0n,
    xp: 0n, activeLower: 0, activeUpper: 0, stateAtBoundary: 'NOT_OBSERVED' }));
  const pending = [];
  for await (const line of trace) {
    const row = JSON.parse(line);
    if (row.kind === 'candidate') pending.push(row);
    else if (row.kind === 'unconfirmed') pending.length = 0;
    else if (row.kind === 'confirmed') {
      for (const event of pending) {
        for (const point of checkpoints) {
          for (const entry of event.entries) {
            if (entry.at > point.at) continue;
            const amount = BigInt(entry.delta);
            point.cash += amount;
            if (amount >= 0n) point.earned += amount;
            else point.spent -= amount;
          }
          if (event.settlement?.at <= point.at) point.xp += BigInt(event.settlement.xp);
          const elapsed = event.after.at - event.before.at;
          const fishing = Number(BigInt(event.after.activeMs) - BigInt(event.before.activeMs));
          if (point.at < event.before.at) continue;
          if (event.after.at <= point.at) {
            point.activeLower += fishing;
            point.activeUpper += fishing;
          } else {
            const left = point.at - event.before.at;
            point.activeLower += Math.max(0, fishing - (elapsed - left));
            point.activeUpper += Math.min(fishing, left);
          }
        }
      }
      pending.length = 0;
    } else if (row.kind === 'offline-confirmed') {
      for (const point of checkpoints) {
        if (row.report.startedAt < point.at && point.at < row.report.endedAt) point.confirmedAt = row.naturalAt;
      }
    }
  }
  output[id] = checkpoints.map(point => ({
    ...point,
    cash: point.confirmedAt === null ? 'PENDING_OR_UNAVAILABLE' : point.cash,
    earned: point.confirmedAt === null ? null : point.earned,
    spent: point.confirmedAt === null ? null : point.spent,
    xp: point.confirmedAt === null ? null : point.xp,
    activeMs: point.confirmedAt !== null && point.activeLower === point.activeUpper ? point.activeLower : null,
  }));
}
console.log(JSON.stringify(output, (_key, value) => typeof value === 'bigint' ? value.toString() : value, 2));
