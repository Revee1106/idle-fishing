/**
 * BE-009-R5 evidence: actual rejection reasons for the retention negatives and
 * the accepted windows for the core positive rows. Read-only checks against the
 * workspace sources; run from the repository root:
 *   node reports/backend/BE-009-R5/evidence/retention-rejections.mjs
 */
import { initializeState } from 'file:///E:/idle-fishing-backend/packages/game-core/src/engine/index.ts';
import { recordGold } from 'file:///E:/idle-fishing-backend/packages/game-core/src/engine/gold.ts';
import { validateSaveTransition } from 'file:///E:/idle-fishing-backend/packages/game-application/src/save-validation.ts';
import { commandConfig, versionsFor } from 'file:///E:/idle-fishing-backend/tests/backend/be-008/fixtures.ts';

const cfgFor = capacity => commandConfig(raw => { raw.inventory.maxLedgerEntries = capacity; });

function build(cfg, deltas) {
  const state = initializeState(cfg, { playerId: 'r5', saveEpoch: 'r5.ledger', rootSeed: 42, at: cfg.world.anchorRealMs });
  for (const delta of deltas) recordGold(state, { config: cfg, reason: delta < 0n ? 'BAIT_BUY' : 'EVENT', delta });
  return state;
}

function appended(before, cfg, deltas) {
  const state = structuredClone(before);
  for (const delta of deltas) recordGold(state, { config: cfg, reason: delta < 0n ? 'BAIT_BUY' : 'EVENT', delta });
  return state;
}

const report = [];
function reason(label, before, after, capacity) {
  try {
    validateSaveTransition(before, after, { ledgerCapacity: capacity });
    report.push({ label, capacity, accepted: true, ledger: after.ledger.map(entry => entry.delta) });
  } catch (error) {
    report.push({ label, capacity, accepted: false, reason: error.message });
  }
}

{
  const cfg = cfgFor(3);
  const before = build(cfg, [50n, -30n]);
  const dropped = structuredClone(before);
  dropped.ledger.splice(0, 1);
  reason('NEG drop old prefix, spare capacity, no append', before, dropped, 3);
}
{
  const cfg = cfgFor(3);
  const before = build(cfg, [50n, -30n]);
  const dropped = appended(before, cfg, [13n]);
  dropped.ledger.splice(0, 1);
  reason('NEG drop old prefix, spare capacity, with append', before, dropped, 3);
}
{
  const cfg = cfgFor(3);
  const before = build(cfg, []);
  const dropped = appended(before, cfg, [11n, 13n]);
  dropped.ledger.splice(0, 1);
  reason('NEG omit a new entry that fits', before, dropped, 3);
}
{
  const cfg = cfgFor(3);
  const before = build(cfg, []);
  const dropped = appended(before, cfg, [5n, 11n, 13n]);
  dropped.ledger.splice(1, 1);
  reason('NEG keep a non-suffix of the new sequence', before, dropped, 3);
}
{
  const cfg = cfgFor(1);
  const before = build(cfg, [50n, -30n]);
  const dropped = structuredClone(before);
  dropped.ledger.splice(0);
  reason('NEG over-trim at capacity 1', before, dropped, 1);
}
{
  const cfg = cfgFor(2);
  const before = build(cfg, [50n, -30n]);
  const legal = appended(before, cfg, [0n, 0n]);
  const forged = structuredClone(before);
  forged.ledger.splice(0, 1);
  forged.ledger.push(structuredClone(legal.ledger[1]));
  forged.nextObjectSeq = legal.nextObjectSeq;
  forged.gold = legal.gold;
  forged.stats = structuredClone(legal.stats);
  reason('NEG retain an old entry beyond the post-transaction window', before, forged, 2);
}
{
  const cfg = cfgFor(3);
  const before = build(cfg, [50n]);
  const candidate = appended(before, cfg, [11n]);
  candidate.nextObjectSeq = (BigInt(candidate.nextObjectSeq) + 1_000_001n).toString();
  reason('NEG unverifiable sequence span', before, candidate, 3);
}
for (const [capacity, beforeDeltas, added] of [
  [3, [50n, -30n], [11n, 13n]],
  [1, [50n, -30n], [7n, -2n]],
  [2, [], [5n, 11n, 13n]],
  [10, [50n], [11n, 13n]],
]) {
  const cfg = cfgFor(capacity);
  const before = build(cfg, beforeDeltas);
  const after = appended(before, cfg, added);
  reason(`POS C=${capacity} B=${beforeDeltas.length} N=${added.length}`, before, after, capacity);
}

for (const row of report) console.log(JSON.stringify(row));
