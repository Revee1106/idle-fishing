// Smoke runner: executes every directed scenario on R3 and R4 and reports failures.
import { ALL_SCENARIOS, runR3, runR4, CFG } from './scenarios.ts';

let failed = 0;
for (const sc of ALL_SCENARIOS) {
  for (const model of ['r3', 'r4'] as const) {
    const log = model === 'r3' ? runR3(sc.seed(), sc.events, sc.port) : runR4(sc.seed(), sc.events, sc.port);
    try {
      if (model === 'r3') sc.checkR3(log.final);
      else sc.checkR4(log.final);
      if (model === 'r4' && sc.requireCleanInvariants && log.violations.length > 0) {
        throw new Error(`invariant violations: ${JSON.stringify(log.violations)}`);
      }
      console.log(`PASS ${sc.id} [${model}]`);
    } catch (error) {
      failed += 1;
      console.log(`FAIL ${sc.id} [${model}] ${(error as Error).message}`);
      console.log(JSON.stringify({ phase: log.final.phase, cursor: log.final.cursor, persistence: log.final.persistence, diag: log.final.diag, reports: log.final.reports, request: log.final.request, claims: log.final.claims, steps: log.steps.slice(-6) }, null, 0));
    }
  }
}
console.log(`SUMMARY scenarios=${ALL_SCENARIOS.length} failed=${failed} cfg=${JSON.stringify(CFG)}`);
process.exit(failed === 0 ? 0 : 1);
