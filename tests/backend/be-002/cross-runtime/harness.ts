/**
 * Portable acceptance harness (R1-04).
 *
 * This is exactly the decision path the Node CLI runs: build the target v3
 * report, evaluate the B-D05 gates, assemble and run the portable core-math
 * goldens, compare them against the frozen expectations, and derive the
 * overall status. The harness has no IO, so tests can drive it with tampered
 * data to prove that false-pass paths are blocked by the same code the CLI
 * uses.
 */
import type { CoreMathReport, CrossRuntimeReport } from './runner.ts';
import { buildCoreMathReport, runCrossRuntimeSuite } from './runner.ts';
import type {
  CoreMathComparison,
  CrossRuntimeComparison,
  D05GateResult,
  GoldenExactCheck,
} from './compare.ts';
import { compareCoreMathReport, evaluateD05Gates } from './compare.ts';
import type { AcceptanceData } from './assemble.ts';
import { assembleCoreMathInput } from './assemble.ts';

export type AcceptanceStatus = 'PASS' | 'REVIEW_REQUIRED' | 'FAIL';

/** CLI exit-code mapping: PASS 0, REVIEW_REQUIRED 2 (never plain success), FAIL 1. */
export function exitCodeFor(status: AcceptanceStatus): 0 | 1 | 2 {
  if (status === 'PASS') return 0;
  if (status === 'REVIEW_REQUIRED') return 2;
  return 1;
}

export interface AcceptanceResult {
  report: CrossRuntimeReport;
  gates: D05GateResult;
  coreMathInput: ReturnType<typeof assembleCoreMathInput>;
  coreReport: CoreMathReport;
  coreMath: CoreMathComparison;
  overall: AcceptanceStatus;
}

export function runAcceptance(data: AcceptanceData): AcceptanceResult {
  const report = runCrossRuntimeSuite(data.vectors, data.goldensIn.vectors, data.runtimeLabel);
  const gates = evaluateD05Gates({
    pack: data.vectors,
    baseline: data.baseline,
    candidate: report,
    goldens: data.goldensIn.vectors,
    goldenExpectations: data.goldensExact.results,
  });
  const coreMathInput = assembleCoreMathInput(data);
  const coreReport = buildCoreMathReport(coreMathInput, data.runtimeLabel);
  const coreMath = compareCoreMathReport(coreReport, coreMathInput);
  let overall: AcceptanceStatus;
  if (!gates.hardGatesPassed || gates.overallStatus === 'FAIL' || !coreMath.valid) overall = 'FAIL';
  else overall = gates.overallStatus;
  return { report, gates, coreMathInput, coreReport, coreMath, overall };
}

export type { CoreMathComparison, CrossRuntimeComparison, D05GateResult, GoldenExactCheck };
