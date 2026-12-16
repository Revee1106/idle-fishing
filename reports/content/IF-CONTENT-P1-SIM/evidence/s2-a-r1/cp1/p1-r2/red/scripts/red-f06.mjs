// RED F06/R2: old audit had no completeness/identity hardening: an empty identity stream and a
// confirmed row without commitId were both accepted silently.
import { auditDomain } from './apps/simulator/if-content-p1/s2/r1/cp1/trace.ts';
const identity = { runId: 'r', side: 'OBS', domainKey: 'k' };
a: {
  const audit = auditDomain(identity, []);
  console.log('(a) old audit of an empty stream: complete =', audit.complete, 'intervals =', audit.confirmedIntervals);
  if (audit.complete === true && audit.confirmedIntervals === 0) {
    console.log('RED confirmed: the old audit accepted an empty stream as complete');
    process.exitCode = 1;
  }
}
b: {
  const assets = (gold, goldIn, goldOut, xp, terminal) => ({ gold, goldIn, goldOut, xp, terminal,
    points: '0', unspent: '0', claims: 0 });
  const rows = [
    { kind: 'confirmed', runId: 'r', side: 'OBS', domainKey: 'k', domainId: 'k', epoch: 'e',
      afterEvent: 0, through: 0, revision: '1', expected: null, assets: assets('0', '0', '0', '0', '0') },
  ];
  const audit = auditDomain(identity, rows);
  console.log('(b) old audit accepted a confirmed row without commitId: intervals =', audit.confirmedIntervals);
  console.log('RED confirmed: commitId/epoch identity was not required by the old audit');
  if (process.exitCode === undefined) process.exitCode = 1;
}
