import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('./', import.meta.url));
export const manifestPath = join(here, 'manifest.json');

const fingerprintFiles = [
  '../../domain.ts', '../../observation.ts',
  './cases.ts', './c06.ts', './hash.ts', './manifest.ts', './pair.ts', './replay.ts', './repository.ts',
  './run.ts', './shadow.ts', './trace.ts',
];

export function codeFingerprint(): string {
  const hash = createHash('sha256');
  for (const name of [...fingerprintFiles].sort()) {
    const bytes = readFileSync(join(here, name));
    hash.update(name + '\0' + bytes.length + '\0').update(bytes);
  }
  return hash.digest('hex');
}

export const budgets = {
  realDomains: 17,
  virtualMs: 122_400_000,
  terminals: 8_300,
  wallMs: 1_800_000,
  evidenceBytes: 268_435_456,
  rssBytes: 2_147_483_648,
  short: { virtualMs: 1_800_000, terminals: 20, wallMs: 120_000 },
  long: { virtualMs: 28_800_000, terminals: 2_000, wallMs: 300_000 },
  probe: { virtualMs: 1_800_000, terminals: 20, wallMs: 300_000 },
  shadow: { virtualMs: 28_800_000, nodes: 10_000 },
  c06Search: { streamOffsets: 10_000, words: 200_000, wallMs: 60_000 },
} as const;

export type UnitId = 'E01' | 'E02' | 'E03' | 'E04' | 'E05' | 'E06' | 'C06-probe' | 'C06-overload' | 'C06-legal';
export const unitIds: readonly UnitId[] = ['E01', 'E02', 'E03', 'E04', 'E05', 'E06', 'C06-probe', 'C06-overload', 'C06-legal'];

export interface UnitPlan {
  id: UnitId;
  kind: 'disk' | 'memory' | 'c06-probe' | 'c06-terminal';
  domains: number;
  virtualMs: number;
  terminals: number;
  wallMs: number;
  runId: string;
  argv: string[];
  superviseArgv: string[];
}

function runIdOf(id: UnitId): string {
  return id === 'E01' ? 'cp1-e01-attempt2' : 'cp1-' + id.toLowerCase();
}

export function unitPlan(id: UnitId): UnitPlan {
  const runId = runIdOf(id);
  const argv = [
    'node', 'apps/simulator/if-content-p1/s2/r1/cp1/run.ts', 'run',
    '--manifest', 'apps/simulator/if-content-p1/s2/r1/cp1/manifest.json',
    '--case', id, '--run-id', runId, '--claim-token', '<claim-token>',
  ];
  const base = { id, runId, argv, superviseArgv: [argv[0], argv[1], 'supervise', '--case', id, '--run-id', runId] };
  switch (id) {
    case 'E01': return { ...base, kind: 'disk', domains: 2, virtualMs: 210_000, terminals: 20, wallMs: budgets.short.wallMs };
    case 'E02': return { ...base, kind: 'memory', domains: 2, virtualMs: 70_000, terminals: 20, wallMs: budgets.short.wallMs };
    case 'E03': return { ...base, kind: 'memory', domains: 2, virtualMs: 240_000, terminals: 20, wallMs: budgets.short.wallMs };
    case 'E04': return { ...base, kind: 'memory', domains: 2, virtualMs: budgets.long.virtualMs, terminals: budgets.long.terminals, wallMs: budgets.long.wallMs };
    case 'E05': return { ...base, kind: 'memory', domains: 2, virtualMs: budgets.long.virtualMs, terminals: budgets.long.terminals, wallMs: budgets.long.wallMs };
    case 'E06': return { ...base, kind: 'disk', domains: 2, virtualMs: 60_000, terminals: 20, wallMs: budgets.short.wallMs };
    case 'C06-probe': return { ...base, kind: 'c06-probe', domains: 1, virtualMs: budgets.probe.virtualMs, terminals: budgets.probe.terminals, wallMs: budgets.probe.wallMs };
    case 'C06-overload': return { ...base, kind: 'c06-terminal', domains: 1, virtualMs: budgets.short.virtualMs, terminals: budgets.short.terminals, wallMs: budgets.short.wallMs };
    case 'C06-legal': return { ...base, kind: 'c06-terminal', domains: 1, virtualMs: budgets.short.virtualMs, terminals: budgets.short.terminals, wallMs: budgets.short.wallMs };
  }
}

export function registeredManifest() {
  return {
    stage: 'S2A_R1_CP1',
    manifestVersion: 2,
    seed: 89,
    fixed: {
      tool: '7559ca1df2c577699af3ae05d47dfefefb863d4c',
      a3Delivery: '65fc2e4fe901739bf8ef17c0a24c842d57aaef05',
      cp0Delivery: 'e6f448ee43e95b7d5638c53d0c8c08682b8bf917',
      cp0Candidate: 'bafe0c7b93dbdc20985984a50aa85a90fb17bf29',
      spec: 'ee17b5969c55b585f598ac80430b9125952514e2',
      specBlob: 'c40dccb61a08fbf471812c6972c05e9e4f50b15c',
      main: '0aa69bb6def04c666a94092d2dec12091864bca7',
    },
    previous: {
      manifestSha256: 'ba66ddb2a4f8e061bc88ea8e6315a6264fbca8a636eea64066f5412e680264cb',
      codeFingerprint: 'b0ca759ee2fd466028cafcc5f6fde148fb2a5f8c0b867bbf992e5498e6de50e7',
      toolCommit: '29169b399b3cd25ca19949f3887698a685490d7b',
      abortDelivery: 'df58878a7375155e07654f7a3740dff4bcdbfc5e',
      abortedUnit: 'E01',
      abortedRunId: 'cp1-e01',
      abortedDomains: 2,
      bannedRunKeys: ['cp1-e01'],
    },
    budgets,
    units: unitIds.map(unitPlan),
    release: {
      p1R1Candidate: 'P1_R1_REVIEW_READY_PENDING_MAIN_CONTROL_PRE_REVIEW',
      e01Attempt2: 'MAIN_CONTROL_RELEASE_PENDING',
      note: 'The manifest never authorizes execution by itself; a supervisor run additionally needs the archived main-control release event.',
    },
    codeFingerprint: codeFingerprint(),
  };
}

export function readManifest(path: string) {
  const actual: unknown = JSON.parse(readFileSync(path, 'utf8'));
  const expected = registeredManifest();
  assert.deepEqual(actual, expected, 'manifest is not the exact CP1 registered input');
  return expected;
}
