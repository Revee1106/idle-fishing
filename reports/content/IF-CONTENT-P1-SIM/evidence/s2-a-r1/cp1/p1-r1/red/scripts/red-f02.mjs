// RED F02: old five-level root resolves evidenceRoot to apps/reports, not the repo evidence tree.
import { root, evidenceRoot } from './apps/simulator/if-content-p1/s2/r1/cp1/run.ts';
const expected = 'E:\\idle-fishing-sim\\reports\\content\\IF-CONTENT-P1-SIM\\evidence\\s2-a-r1\\cp1';
console.log('old root          =', root);
console.log('old evidenceRoot  =', evidenceRoot);
console.log('expected evidence =', expected);
if (evidenceRoot.toLowerCase() !== expected.toLowerCase()) {
  console.log('RED confirmed: evidence root escapes to', evidenceRoot);
  process.exitCode = 1;
}
