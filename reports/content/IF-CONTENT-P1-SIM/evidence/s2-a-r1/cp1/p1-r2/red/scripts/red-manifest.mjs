// RED manifest protection: the P1-R1 tree replaced manifest.json in place (f974c4e2), losing the
// original bytes ba66ddb2 that the fixed task chain requires to remain recoverable.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const sha = createHash('sha256').update(readFileSync('./apps/simulator/if-content-p1/s2/r1/cp1/manifest.json')).digest('hex');
console.log('old tree manifest.json sha256 =', sha);
console.log('expected original            = ba66ddb2a4f8e061bc88ea8e6315a6264fbca8a636eea64066f5412e680264cb');
if (sha !== 'ba66ddb2a4f8e061bc88ea8e6315a6264fbca8a636eea64066f5412e680264cb') {
  console.log('RED confirmed: the original manifest bytes were overwritten in the P1-R1 tree');
  process.exitCode = 1;
}
