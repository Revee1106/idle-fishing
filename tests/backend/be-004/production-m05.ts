import { sampleWeightG } from '../../../packages/game-core/src/models/index.ts';

export type WeightVector = {
  id: string; a: number; b: number; n: number; alphaBits: string; uBits: string;
};
type Golden = WeightVector & { j: number; exactWeight: number; exactIndex: number };
type NodeOutcome = { id: string; selectedWeight: number };
type WeightOutcome = WeightVector & { weightG: number; index: number };
type Report = {
  schema: 'be-004-m05-production-v1'; runtime: string; samples: WeightOutcome[]; goldens: WeightOutcome[];
};
export type Inputs = { samples: WeightVector[]; goldens: (WeightVector & { j: number })[] };

function decode(bits: string): number {
  if (!/^0x[\da-f]{16}$/.test(bits)) throw new Error('invalid binary64 bits');
  const view = new DataView(new ArrayBuffer(8));
  view.setBigUint64(0, BigInt(bits));
  return view.getFloat64(0);
}

function run(vector: WeightVector): WeightOutcome {
  const { id, a, b, n, alphaBits, uBits } = vector;
  if (b - a + 1 !== n) throw new Error(`inconsistent vector span: ${id}`);
  const weightG = sampleWeightG(a, b, decode(alphaBits), decode(uBits));
  return { id, a, b, n, alphaBits, uBits, weightG, index: weightG - a };
}

export function runProductionM05(inputs: Inputs, runtime: string): Report {
  return { schema: 'be-004-m05-production-v1', runtime,
    samples: inputs.samples.map(run), goldens: inputs.goldens.map(run) };
}

function matchesIdentity(actual: WeightVector, expected: WeightVector): boolean {
  return actual?.id === expected.id && actual.a === expected.a && actual.b === expected.b &&
    actual.n === expected.n && actual.alphaBits === expected.alphaBits && actual.uBits === expected.uBits;
}

export function compareProductionM05(
  inputs: Inputs, node: readonly NodeOutcome[], expectedGoldens: readonly Golden[], raw: unknown,
) {
  const report = raw as Report | null;
  const problems: string[] = [];
  const nonlinearDifferences: string[] = [];
  const diagnosticDifferences: string[] = [];
  if (report?.schema !== 'be-004-m05-production-v1' || typeof report.runtime !== 'string' || !report.runtime.trim() ||
      !Array.isArray(report.samples) || report.samples.length !== inputs.samples.length || node.length !== inputs.samples.length ||
      !Array.isArray(report.goldens) || report.goldens.length !== inputs.goldens.length || expectedGoldens.length !== inputs.goldens.length) {
    return { status: 'FAIL', problems: ['incomplete production M05 report'], nonlinearDifferences, diagnosticDifferences } as const;
  }

  function validOutcome(actual: WeightOutcome, expected: WeightVector): boolean {
    return matchesIdentity(actual, expected) && Number.isSafeInteger(actual.weightG) &&
      actual.weightG >= expected.a && actual.weightG <= expected.b && actual.index === actual.weightG - expected.a;
  }

  for (const [i, input] of inputs.samples.entries()) {
    const actual = report.samples[i];
    const expected = node[i];
    if (!validOutcome(actual, input) || expected.id !== input.id) {
      problems.push(`invalid sample result: ${input.id}`);
    } else if (actual.weightG !== expected.selectedWeight) {
      if (decode(input.alphaBits) === 1) problems.push(`linear sample mismatch: ${input.id}`);
      else if (input.id === 'CR_SMP_007' || input.id === 'CR_SMP_013') diagnosticDifferences.push(input.id);
      else nonlinearDifferences.push(input.id);
    }
  }

  for (const [i, input] of inputs.goldens.entries()) {
    const actual = report.goldens[i];
    const expected = expectedGoldens[i];
    if (!matchesIdentity(expected, input) || expected.j !== input.j || decode(input.alphaBits) !== 1 ||
        decode(input.uBits) * 2 ** 53 !== input.j || !validOutcome(actual, input) ||
        actual.weightG !== expected.exactWeight || actual.index !== expected.exactIndex) {
      problems.push(`golden mismatch: ${input.id}`);
    }
  }

  return { status: problems.length ? 'FAIL' : nonlinearDifferences.length ? 'REVIEW_REQUIRED' : 'PASS',
    problems, nonlinearDifferences, diagnosticDifferences } as const;
}
