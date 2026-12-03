import { assembleCoreMathInput, type AcceptanceData } from '../cross-runtime/assemble.ts';
import { compareCoreMathReport, evaluateD05Gates } from '../cross-runtime/compare.ts';
import { buildCoreMathReport, runCrossRuntimeSuite } from '../cross-runtime/runner.ts';
import { compareEnvironment, runEnvironment, type EnvironmentCase, type EnvironmentOracle } from './environment.ts';
import { compareFoundation, runFoundation } from './foundation.ts';

export { runEnvironmentPerformance, type PerformanceInput } from './performance.ts';
export { exitCodeFor } from '../cross-runtime/harness.ts';

export interface TargetInputs {
  d05: Omit<AcceptanceData, 'runtimeLabel'>;
  environment: EnvironmentCase[];
}

const SCHEMA = 'be002-final-target-report-v1';

/** Execute all target correctness suites. IO, timer and platform metadata collection belong to the caller. */
export function runTargetAcceptance(inputs: TargetInputs, runtimeLabel: string) {
  if (!runtimeLabel.trim()) throw new Error('runtime label is required');
  const data = { ...inputs.d05, runtimeLabel };
  return {
    schema: SCHEMA, runtimeLabel,
    foundation: runFoundation(),
    d05: runCrossRuntimeSuite(data.vectors, data.goldensIn.vectors, runtimeLabel),
    coreMath: buildCoreMathReport(assembleCoreMathInput(data), runtimeLabel),
    environment: runEnvironment(inputs.environment, runtimeLabel),
  };
}

interface ReportEnvelope {
  schema: unknown;
  runtimeLabel: unknown;
  d05: unknown;
  coreMath: unknown;
  environment: unknown;
  foundation: unknown;
}

/** Evaluate target evidence only. The comparison host never runs the target algorithms. */
export function compareTargetAcceptance(inputs: TargetInputs, oracle: EnvironmentOracle, raw: unknown) {
  const report = raw as ReportEnvelope | null;
  if (!report || typeof report !== 'object' || Array.isArray(report) || report.schema !== SCHEMA ||
      typeof report.runtimeLabel !== 'string' || !report.runtimeLabel.trim() ||
      Object.keys(report).length !== 6) {
    return { status: 'FAIL' as const, issues: ['invalid target report envelope'] };
  }
  const runtimeLabel = report.runtimeLabel;
  const d05 = evaluateD05Gates({
    pack: inputs.d05.vectors, baseline: inputs.d05.baseline, candidate: report.d05,
    goldens: inputs.d05.goldensIn.vectors, goldenExpectations: inputs.d05.goldensExact.results,
  });
  const coreMath = compareCoreMathReport(report.coreMath, assembleCoreMathInput({ ...inputs.d05, runtimeLabel }));
  const envIssue = compareEnvironment(report.environment, inputs.environment, oracle, runtimeLabel);
  const foundationIssue = compareFoundation(report.foundation);
  const issues = [foundationIssue, envIssue].filter((issue) => issue !== null);
  for (const body of [report.d05, report.coreMath]) {
    if (!body || typeof body !== 'object' || (body as {runtimeLabel?: unknown}).runtimeLabel !== runtimeLabel) {
      issues.push('target runtime labels differ');
    }
  }
  return {
    status: issues.length || !coreMath.valid ? 'FAIL' as const : d05.overallStatus,
    issues, d05, coreMath, environmentCases: inputs.environment.length,
  };
}
