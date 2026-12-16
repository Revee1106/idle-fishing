// RED F04: old whole-case replay compared structurally different shapes:
// replay.settled[i] = {attemptId, settlement, stateHash} vs observedSettlements[i] = {attemptId, settlement}
import { canonicalHash } from './apps/simulator/if-content-p1/s2/r1/cp1/hash.ts';
const settlement = { attemptId: 'cp1:attempt:1', at: 10, outcome: 'SUCCESS', xp: '3', goldDelta: '5', referenceBaitGold: '0' };
const replayShape = { attemptId: settlement.attemptId, settlement, stateHash: 'abc123' };
const observedShape = { attemptId: settlement.attemptId, settlement };
console.log('replay hash  =', canonicalHash(replayShape));
console.log('observed hash=', canonicalHash(observedShape));
if (canonicalHash(replayShape) !== canonicalHash(observedShape)) {
  console.log('RED confirmed: identical settlements never compare equal under the old replay schema');
  process.exitCode = 1;
}
