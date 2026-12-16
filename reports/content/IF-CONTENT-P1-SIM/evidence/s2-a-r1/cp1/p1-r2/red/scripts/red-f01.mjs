// RED F01/R2: the old comparator treated an explicit `undefined` field as missing (same as absent).
import { compareCallRecords } from './apps/simulator/if-content-p1/s2/r1/cp1/pair.ts';
const base = { seq: 1, fn: 'applyCommand', side: 'REF', inputHashBefore: 'h', inputHashAfter: 'h',
  args: { versionsFingerprint: 'vf' }, result: { ok: true, data: { state: 'S' } } };
const obs = { ...base, side: 'OBS', args: { versionsFingerprint: 'vf', command: undefined } };
try {
  compareCallRecords('absent-vs-explicit-undefined', [base], [obs]);
  console.log('RED confirmed: old comparator accepted absent-vs-explicit-undefined (presence not distinguished)');
  process.exitCode = 1;
} catch (error) {
  console.log('UNEXPECTED throw:', error.message);
}
