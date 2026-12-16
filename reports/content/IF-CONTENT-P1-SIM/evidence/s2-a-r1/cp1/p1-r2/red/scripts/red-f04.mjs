// RED F04/R2 (a): old replay silently returned matched=true with zero settlements when the
// only checkpoint id (7) had no settlement rows because the settlement ids were off by one (6).
// RED F04/R2 (b): old replay chained settlements (input = previous output), so a legal slice with
// intermediate progression between two settlements was falsely rejected.
import assert from 'node:assert/strict';
import { canonicalHash } from './apps/simulator/if-content-p1/s2/r1/cp1/hash.ts';
import { replaySettlements } from './apps/simulator/if-content-p1/s2/r1/cp1/replay.ts';
const identity = { runId: 'r', side: 'OBS', domainKey: 'k' };
const st = (marker, seq) => ({ marker, cursorMs: seq, stateRevision: '0',
  recentSettlements: [], ledger: [], fishing: { lastTerminalAttemptSeq: String(seq) } });
const in0 = st('s0', 0);
const out1 = st('out1', 1);
const in2 = st('in2-intermediate-change', 1);
const out2 = st('out2', 2);
const settlementRow = (attemptId, at, before, after) => ({
  kind: 'candidate', runId: 'r', side: 'OBS', domainKey: 'k', engineCallId: (at === 1 ? 6 : 6), event: at,
  settlement: { attemptId, at, outcome: 'SUCCESS', xp: '0', goldDelta: '0', referenceBaitGold: '0' },
  mustCommit: true, beforeStateSha256: canonicalHash(before), afterStateSha256: canonicalHash(after),
});
(a => {
  const rows = [
    { kind: 'advance-checkpoint', runId: 'r', side: 'OBS', domainKey: 'k', engineCallId: 7,
      inputHash: canonicalHash(in0), inputStateJson: JSON.stringify(in0) },
    settlementRow('a:attempt:1', 1, in0, out1),
    settlementRow('a:attempt:2', 2, in2, out2),
  ];
  const stub = { settleAttempt: (state, attemptId) => ({ ok: true, data: {
    state: attemptId === 'a:attempt:1' ? out1 : out2,
    settlement: { attemptId, at: attemptId === 'a:attempt:1' ? 1 : 2, outcome: 'SUCCESS', xp: '0', goldDelta: '0', referenceBaitGold: '0' },
    mustCommit: true } }) };
  try {
    const result = replaySettlements(stub, {}, { identity, rows }, { wallMs: 5000 });
    console.log('(a) old replay result: matched=' + result.matched + ' settlements=' + result.settlements
      + ' (checkpoint id 7, settlement id 6)');
    if (result.settlements === 0 && result.matched === true) {
      console.log('RED confirmed: old replay accepted an id-mismatched trace as fully matched');
      process.exitCode = 1;
    }
  } catch (error) {
    console.log('UNEXPECTED throw:', error.message);
  }
})();
(b => {
  const rows = [
    { kind: 'advance-checkpoint', runId: 'r', side: 'OBS', domainKey: 'k', engineCallId: 1,
      inputHash: canonicalHash(in0), inputStateJson: JSON.stringify(in0) },
    settlementRow('b:attempt:1', 1, in0, out1),
    settlementRow('b:attempt:2', 2, in2, out2),
  ];
  rows[1].engineCallId = 1; rows[2].engineCallId = 1;
  const stub = { settleAttempt: (state, attemptId) => ({ ok: true, data: {
    state: attemptId === 'b:attempt:1' ? out1 : out2,
    settlement: { attemptId, at: attemptId === 'b:attempt:1' ? 1 : 2, outcome: 'SUCCESS', xp: '0', goldDelta: '0', referenceBaitGold: '0' },
    mustCommit: true } }) };
  try {
    replaySettlements(stub, {}, { identity, rows }, { wallMs: 5000 });
    console.log('(b) old replay accepted the intermediate-change slice');
  } catch (error) {
    console.log('(b) old replay THROWN:', error.message.split('\n')[0]);
    console.log('RED confirmed: a legal multi-settle slice with intermediate state change was falsely rejected by output-chaining');
    process.exitCode = 1;
  }
})();
