// RED F05/R2: the old search path reset the shared wall budget on every call and never charged
// probe/personal-event/rebuild words. Evidence by direct inspection of the old tree.
import { readFileSync } from 'node:fs';
const c06 = readFileSync('./apps/simulator/if-content-p1/s2/r1/cp1/c06.ts', 'utf8');
const run = readFileSync('./apps/simulator/if-content-p1/s2/r1/cp1/run.ts', 'utf8');
const reset = c06.includes('shared.wallStarted = wallStart');
const probeZero = run.includes("virtualMs: facts.virtualMs, replayVirtualMs: 0, shadowVirtualMs: 0, terminals: 0") &&
  run.includes('searchWords: 0');
const sharedPool = c06.includes('wallMsLeft') && c06.includes('SearchBudgetError');
console.log('old c06.ts resets wallStarted per call:', reset);
console.log('old probe reports searchWords 0:', probeZero);
console.log('old c06.ts has a shared shrinking pool:', sharedPool);
if (reset && probeZero && !sharedPool) {
  console.log('RED confirmed: old C06 units each started a fresh 60 s and probe/rebuild words were uncounted');
  process.exitCode = 1;
} else {
  console.log('UNEXPECTED: old tree already shared the allowance');
}
