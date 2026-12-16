// RED F03/R2: the old real entry had no archived-release binding at all (no release record type,
// no verifyRelease, no pre-spawn gate). Evidence by direct inspection of the old tree.
import { readFileSync } from 'node:fs';
const run = readFileSync('./apps/simulator/if-content-p1/s2/r1/cp1/run.ts', 'utf8');
const hasRelease = run.includes('verifyRelease') || run.includes('releases');
const grep = (s, needle) => s.split('\n').filter(line => line.includes(needle)).length;
console.log('old run.ts mentions releases/verifyRelease:', hasRelease);
console.log('old run.ts supervise flow lines:', grep(run, 'assertBudgetProjection(readLedger()'));
if (!hasRelease) {
  console.log('RED confirmed: the old supervisor could reserve and spawn with zero release authorization');
  process.exitCode = 1;
} else {
  console.log('UNEXPECTED: old tree already had a release gate');
}
