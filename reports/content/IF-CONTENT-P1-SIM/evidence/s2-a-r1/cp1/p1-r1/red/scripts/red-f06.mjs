// RED F06: old auditDomain had no completion signal and keyed settlement uniqueness by timestamp.
import { auditDomain } from './apps/simulator/if-content-p1/s2/r1/cp1/trace.ts';
const assets = (gold, goldIn, goldOut, xp, terminal) => ({ gold, goldIn, goldOut, xp, terminal, points: '0', unspent: '0', claims: 0 });
const start = assets('0', '0', '0', '0', '0');
const moved = assets('5', '5', '0', '0', '0');
const tail = [
  { kind: 'candidate', domainId: 'obs', event: 1, origin: 'COMMAND', before: start, after: moved,
    entries: [{ id: 'g1', at: 1, delta: '5', balanceAfter: '5', reason: 'SALE' }] },
];
const auditTail = auditDomain('obs', tail);
console.log('(a) old audit of a trailing undecided candidate: complete =', auditTail.complete);
if (auditTail.complete !== false) {
  console.log('RED confirmed: the old audit silently accepted a partial trace (no completion signal)');
  process.exitCode = 1;
}
const twoAttempts = [
  { kind: 'candidate', domainId: 'obs', event: 1, origin: 'SETTLEMENT', before: start, after: { ...start, gold: '5', goldIn: '5', terminal: '1' },
    entries: [{ id: 'g1', at: 5, delta: '5', balanceAfter: '5', reason: 'SALE' }],
    settlement: { attemptId: 'e:attempt:1', at: 5, outcome: 'SUCCESS', xp: '0', goldDelta: '5', referenceBaitGold: '0' } },
  { kind: 'confirmed', domainId: 'obs', afterEvent: 0, through: 1, assets: { ...start, gold: '5', goldIn: '5', terminal: '1' } },
  { kind: 'candidate', domainId: 'obs', event: 2, origin: 'SETTLEMENT', before: { ...start, gold: '5', goldIn: '5', terminal: '1' },
    after: { ...start, gold: '5', goldIn: '5', terminal: '2' },
    entries: [], settlement: { attemptId: 'e:attempt:2', at: 5, outcome: 'SUCCESS', xp: '0', goldDelta: '0', referenceBaitGold: '0' } },
  { kind: 'confirmed', domainId: 'obs', afterEvent: 1, through: 2, assets: { ...start, gold: '5', goldIn: '5', terminal: '2' } },
];
try {
  auditDomain('obs', twoAttempts);
  console.log('(b) same-time different attempts accepted');
} catch (error) {
  console.log('(b) THROWN:', error.message);
  console.log('RED confirmed: the old audit rejected legal same-timestamp different attempts');
  process.exitCode = 1;
}
