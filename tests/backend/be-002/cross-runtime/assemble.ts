/**
 * Portable acceptance data assembly (R1-04).
 *
 * Turns the frozen data files into the JSON contracts consumed by the pure
 * runner/comparator. This module performs no IO so the same assembly can run
 * in any target environment that can load JSON.
 */
import type {
  CoreMathGoldenInput,
  CrossRuntimeGoldenVector,
  CrossRuntimeVectorPack,
} from './runner.ts';
import type { GoldenExpectation } from './compare.ts';

export interface AcceptanceData {
  vectors: CrossRuntimeVectorPack;
  goldensIn: { vectors: CrossRuntimeGoldenVector[] };
  goldensExact: { results: GoldenExpectation[] };
  baseline: unknown;
  ratioGolden: {
    vectors: Array<{
      id: string;
      a: string;
      kBits: string;
      dBits: string;
      expect: { kind: 'value'; bits: string } | { kind: 'numericLimit' };
    }>;
  };
  curveGolden: {
    queries: Array<{
      id: string;
      points: Array<{ xBits: string; yBits: string }>;
      xBits: string;
      frozenExpect: { bits: string };
    }>;
    signZero: Array<{
      id: string;
      points: Array<{ xBits: string; yBits: string }>;
      xBits?: string;
      expect: 'minus0' | 'plus0';
    }>;
    nonFinite: Array<{
      id: string;
      points: Array<{ xBits: string; yBits: string }>;
      xBits?: string;
    }>;
  };
  d06Reference: {
    quant: Array<{ id: string; bits: string; result: string }>;
    times: Array<{
      id: string;
      done: string;
      required: string;
      start: number;
      end: number;
      rate: string;
      candidate: number | null | string;
      integration: unknown;
    }>;
    schedules: Array<{
      id: string;
      done: string;
      required: string;
      start: number;
      segments: Array<[number, string]>;
      expected: { done: string; first: number | null };
    }>;
  };
  coreMathCases: {
    ratioInvalid: CoreMathGoldenInput['ratioInvalid'];
    work: CoreMathGoldenInput['work'];
    actionRate: CoreMathGoldenInput['actionRate'];
    scheduleSlices: CoreMathGoldenInput['scheduleSlices'];
  };
  runtimeLabel: string;
}

export function assembleCoreMathInput(data: AcceptanceData): CoreMathGoldenInput {
  return {
    schema: 'be002-core-math-golden-input-v2',
    ratio: data.ratioGolden.vectors.map((vector) => ({
      id: vector.id,
      a: vector.a,
      kBits: vector.kBits,
      dBits: vector.dBits,
      expect:
        vector.expect.kind === 'numericLimit'
          ? { kind: 'fault', code: 'NUMERIC_LIMIT' }
          : { kind: 'value', bits: vector.expect.bits },
    })),
    ratioInvalid: data.coreMathCases.ratioInvalid,
    curveQueries: [
      ...data.curveGolden.queries.map((vector) => ({
        id: vector.id,
        points: vector.points,
        xBits: vector.xBits,
        expect: { kind: 'value' as const, bits: vector.frozenExpect.bits },
      })),
      // Independent signed-zero vectors: Z01/Z02/Z04/Z05 query forms.
      ...data.curveGolden.signZero
        .filter((vector) => vector.xBits !== undefined)
        .map((vector) => ({
          id: vector.id,
          points: vector.points,
          xBits: vector.xBits!,
          expect: {
            kind: 'value' as const,
            bits: vector.expect === 'minus0' ? '8000000000000000' : '0000000000000000',
          },
        })),
    ],
    curveInvalid: data.curveGolden.nonFinite
      .filter((vector) => vector.xBits !== undefined)
      .map((vector) => ({
        id: vector.id,
        points: vector.points,
        xBits: vector.xBits!,
        expect: { kind: 'fault' as const, code: 'INVALID_ARGUMENT' },
      })),
    quant: data.d06Reference.quant.map((vector) => ({
      id: vector.id,
      bits: vector.bits,
      expect:
        vector.result === 'INVALID_ARGUMENT' || vector.result === 'NUMERIC_LIMIT'
          ? { kind: 'fault' as const, code: vector.result }
          : { kind: 'value' as const, text: vector.result },
    })),
    work: data.coreMathCases.work,
    actionRate: data.coreMathCases.actionRate,
    completion: data.d06Reference.times.map((vector) => ({
      id: vector.id,
      done: vector.done,
      required: vector.required,
      start: vector.start,
      rate: vector.rate,
      expect:
        typeof vector.candidate === 'string'
          ? { kind: 'fault' as const, code: vector.candidate }
          : { kind: 'value' as const, value: vector.candidate },
    })),
    integrations: data.d06Reference.times.map((vector) => ({
      id: vector.id,
      done: vector.done,
      required: vector.required,
      start: vector.start,
      end: vector.end,
      rate: vector.rate,
      expect:
        typeof vector.integration === 'string'
          ? { kind: 'fault' as const, code: vector.integration }
          : { kind: 'value' as const, ...(vector.integration as { done: string; completedAtMs: number | null; reachedRequired: boolean }) },
    })),
    schedules: data.d06Reference.schedules.map((vector) => ({
      id: vector.id,
      done: vector.done,
      required: vector.required,
      start: vector.start,
      segments: vector.segments,
      expect: vector.expected,
    })),
    scheduleSlices: data.coreMathCases.scheduleSlices,
  };
}
