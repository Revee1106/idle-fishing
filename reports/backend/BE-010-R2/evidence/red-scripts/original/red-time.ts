/** Original BE-010 candidate 3f3a2b1: allowance-bounded offline mapping and newest-anchor guess. */
import assert from 'node:assert/strict';
import { mapAdReceipt } from '../packages/game-application/src/ad-time.ts';

const wall = 1_700_000_000_000;
const anchors = [{ generation: 1, anchorLogical: 1_000, anchorMono: 10_000, wall }];
const newer = { generation: 2, anchorLogical: 2_000, anchorMono: 5_000, wall };
const offline = { sessionId: 's', startedAt: 1_000, allowanceMs: 100, startWall: wall, startMono: 10_000 };
const beyond = mapAdReceipt({ result: 'COMPLETED', receivedAtWallMs: wall + 5_000 }, [], offline, 50);
console.log(`RED-06 offline receipt 5s past a 100ms fishing allowance: ${JSON.stringify(beyond)}`);
assert.equal(beyond.ok, false, 'defect: the offline fishing allowance wrongly bounds ad validity');
const ambiguous = mapAdReceipt(
  { result: 'COMPLETED', receivedAtMonotonicMs: 12_000, receivedAtWallMs: wall + 2_000 },
  [anchors[0], newer], undefined, 50,
);
console.log(`RED-07 two covering anchor generations: ${JSON.stringify(ambiguous)}`);
assert.equal(ambiguous.ok, true, 'defect: overlapping anchors are silently resolved to the newest generation');
console.log('ORIGINAL TIME RED CONFIRMED');
