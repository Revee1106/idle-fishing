// RED F03: old assertBudgetProjection ignores virtual time, terminals and evidence in its plan.
import { assertBudgetProjection } from './apps/simulator/if-content-p1/s2/r1/cp1/run.ts';
const prior = [{ unit: 'x', runId: 'x', domains: 10, virtualMs: 122400000, replayVirtualMs: 0, shadowVirtualMs: 0,
  terminals: 8300, replayTerminals: 0, shadowTerminals: 0, wallMs: 0, evidenceBytes: 0, searchWords: 0 }];
try {
  assertBudgetProjection(prior, { domains: 2, wallMs: 1 });
  console.log('RED confirmed: projecting past the virtual/terminal caps did NOT throw in the old gate');
  process.exitCode = 1;
} catch (error) {
  console.log('UNEXPECTED throw:', error.message);
}
