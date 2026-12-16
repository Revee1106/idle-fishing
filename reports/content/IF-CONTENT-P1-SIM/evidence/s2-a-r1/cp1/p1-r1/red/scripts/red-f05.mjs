// RED F05: (a) old terminalState wrote undefined for an offset-0 stream that did not exist yet;
// (b) old searchStream advanced 3/5 words per candidate window (offsets 0,3,6,...), so a target at
//     offset 1 or 2 was silently skipped. (b) replicates the old loop verbatim from c06.ts@29169b3.
import { canonicalHash } from './apps/simulator/if-content-p1/s2/r1/cp1/hash.ts';
import { terminalState } from './apps/simulator/if-content-p1/s2/r1/cp1/c06.ts';
import { randomApi, STREAM_INDIVIDUAL } from '@idle-fishing/game-core/random';
const probe = { startState: { rng: { algorithm: 'XOSHIRO128SS_V1', streams: {} } } };
const findings = {
  species: { offset: 0, word: 0, populationId: 'p' },
  individual: { offset: 0, words: [0, 0, 0], grade: 'NORMAL', weightG: 1, colorId: 'normal' },
  capture: { offset: 0, words: [0, 0, 0, 0, 0], firstFailure: null, physicalPass: true }, words: 0, wallMs: 0,
};
try {
  const built = terminalState(probe, findings);
  canonicalHash(built);
  console.log('UNEXPECTED: old terminalState/canonicalHash survived');
} catch (error) {
  console.log('(a) THROWN:', error.message);
  console.log('RED confirmed: offset-0 streams became undefined entries and canonicalHash crashed');
  process.exitCode = 1;
}
const oldSearch = (state, rootSeed, stream, wordsPerTest, test) => {
  let current = state; let offset = 0;
  for (;;) {
    const words = []; let cursor = current;
    for (let index = 0; index < wordsPerTest; index++) {
      const sample = randomApi.next(cursor, rootSeed, stream);
      words.push(sample.u); cursor = sample.state;
    }
    if (test(words)) return { offset, words };
    current = cursor; offset++;
    if (offset > 9999) return undefined;
  }
};
let cursor = { algorithm: 'XOSHIRO128SS_V1', streams: {} };
const w = [];
for (let i = 0; i < 6; i++) { const s = randomApi.next(cursor, 89, STREAM_INDIVIDUAL); w.push(s.u); cursor = s.state; }
const hit = oldSearch({ algorithm: 'XOSHIRO128SS_V1', streams: {} }, 89, STREAM_INDIVIDUAL, 3,
  words => words[0] === w[1] && words[1] === w[2] && words[2] === w[3]);
console.log('(b) old stride-3 search for the window starting at offset 1 (words[1..3]):',
  hit === undefined ? 'NOT FOUND' : 'found at ' + hit.offset);
if (hit === undefined) {
  console.log('RED confirmed: the old stride-3 search skipped offsets 1 and 2');
  process.exitCode = 1;
}
