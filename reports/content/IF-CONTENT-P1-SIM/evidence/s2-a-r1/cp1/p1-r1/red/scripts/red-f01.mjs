// RED F01: reproduce the pre-fix comparator crash that aborted E01 attempt-1.
// Old code: pair.ts #compareCalls unconditionally called canonicalHash(context) -> hash.ts stableStringify
import { canonicalHash } from './apps/simulator/if-content-p1/s2/r1/cp1/hash.ts';
console.log('$ node red-f01.mjs (old cp1 hash.ts @ a691a06 tree)');
try {
  canonicalHash(undefined);
  console.log('UNEXPECTED: no throw');
} catch (error) {
  console.log('THROWN:', error.constructor.name + ':', error.message);
  console.log('RED confirmed: the old comparator crashes on undefined context (the archived worker.stderr TypeError).');
  process.exitCode = 1;
}
