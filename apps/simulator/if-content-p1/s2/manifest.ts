import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contentHash, fixedCandidate } from '../fixed.ts';
import { DAY, FOREGROUND } from './calendar.ts';
import type { LoginRate } from './calendar.ts';
import { attributes, strategyNames, strategyVersion } from './strategy.ts';
import type { Overflow, Strategy, Warehouse } from './strategy.ts';

const directory = fileURLToPath(new URL('./', import.meta.url));
export const manifestPath = join(directory, 's2a-manifest.json');
export const matrix = ([1, 2, 4] as const).flatMap(rate =>
  (['STOP', 'SELL'] as const).flatMap(overflow => (['W30', 'WUP'] as const).map(warehouse =>
    ({ id: `B-H-L${rate}-${overflow}-${warehouse}`, rate, overflow, warehouse }))));

export interface Scenario {
  id: string;
  cell: string;
  seed: number;
  mode: 'B' | 'A' | 'REFERENCE';
  rate: LoginRate;
  strategy: Strategy;
  overflow: Overflow;
  warehouse: Warehouse;
  duration: number;
  wall: number;
  terminals: number;
}

function daily(id: string, rate: LoginRate, overflow: Overflow, warehouse: Warehouse, duration = DAY): Scenario {
  return { id, cell: `B-H-L${rate}-${overflow}-${warehouse}`, seed: 1, mode: 'B', rate,
    strategy: 'balanced', overflow, warehouse, duration, wall: 1_800_000, terminals: 20_000 };
}

const scenarios: Scenario[] = [
  daily('H01', 1, 'STOP', 'W30'), daily('H02', 2, 'STOP', 'W30'), daily('H03', 4, 'STOP', 'W30'),
  daily('H04', 2, 'SELL', 'W30'), daily('H05', 2, 'SELL', 'WUP'), daily('H06', 2, 'STOP', 'WUP'),
  daily('H07', 2, 'SELL', 'WUP', 7 * DAY),
  ...['D01', 'D02', 'D03'].map((id): Scenario => ({
    id, cell: id, seed: 89, mode: 'REFERENCE', rate: 1, strategy: 'balanced', overflow: 'STOP', warehouse: 'W30',
    duration: FOREGROUND, wall: 1_800_000, terminals: 20_000,
  })),
  ...[...attributes, 'balanced' as const].map((strategy, index): Scenario => ({
    id: 'F0' + (index + 1), cell: 'B-F-P1-' + strategy, seed: 1, mode: 'A', rate: 1, strategy,
    overflow: 'STOP', warehouse: 'W30', duration: FOREGROUND, wall: 300_000, terminals: 40,
  })),
];
const limits = { ordinary: 12, naturalMs: 14 * DAY, attributes: 6, diagnosticDomains: 16,
  totalWallMs: 7_200_000, evidenceBytes: 1_073_741_824, rssBytes: 2_147_483_648 };

export function codeFingerprint() {
  const hash = createHash('sha256');
  for (const name of readdirSync(directory).filter(name => name.endsWith('.ts') || name === 'diagnostics.json').sort()) {
    const bytes = readFileSync(join(directory, name));
    hash.update(name + '\0' + bytes.length + '\0').update(bytes);
  }
  return hash.digest('hex');
}

export function registeredManifest() {
  const commands = scenarios.map(run => [
    'node', 'apps/simulator/if-content-p1/s2/run.ts', 'run', '--manifest', 'apps/simulator/if-content-p1/s2/s2a-manifest.json',
    '--cell', run.id, '--seed', String(run.seed), '--run-id', 'a3-' + run.id.toLowerCase(),
  ]);
  return { stage: 'S2A', contentHash, fixedCandidate, codeFingerprint: codeFingerprint(), strategyVersion,
    calendar: { foregroundMs: FOREGROUND, stepMs: 1000, stopObserveMs: 60_000, dayMs: DAY }, limits, scenarios, commands };
}

export function readManifest(path: string) {
  const actual: unknown = JSON.parse(readFileSync(path, 'utf8'));
  const expected = registeredManifest();
  assert.deepEqual(actual, expected, 'manifest is not the exact S2A registered input');
  assert.equal(new Set(expected.scenarios.map(row => row.id)).size, expected.scenarios.length);
  const ordinary = expected.scenarios.filter(row => row.mode !== 'A');
  assert(ordinary.length <= limits.ordinary);
  assert(ordinary.reduce((sum, row) => sum + row.duration + (row.mode === 'REFERENCE' ? 60_000 : 0), 0) <= limits.naturalMs);
  return expected;
}

export function candidatePlan(count: number) {
  assert(Number.isInteger(count) && count >= 1 && count <= 100);
  const groups = {
    'B-H': matrix.map(item => item.id),
    'B-G': strategyNames.filter(name => name !== 'balanced').map(name => 'B-G-L2-SELL-WUP-' + name),
    'B-F': ['P1', 'R1'].flatMap(location => [...attributes, 'balanced'].map(name => 'B-F-' + location + '-' + name))
      .concat([30, 60, 120, 240].flatMap(capacity => ['STOP', 'SELL'].map(policy => 'B-F-W' + capacity + '-' + policy))),
    'B-C': ['FREE', 'WORM', 'CORN', 'SHRIMP'].map(bait => 'B-C-BAIT-' + bait),
  };
  const cells = Object.entries(groups).flatMap(([group, names]) => names.map(cell => ({ group, cell })));
  const rows = cells.flatMap(({ group, cell }) => Array.from({ length: count }, (_, index) =>
    ({ group, cell, seed32: index + 1, status: 'NOT_RUN' })));
  assert.equal(new Set(rows.map(row => row.cell + ':' + row.seed32)).size, rows.length);
  return { stage: count === 1 ? 'B0' : count <= 10 ? 'B1' : 'B2', executionAuthorized: false,
    codeFingerprint: codeFingerprint(), fixedCandidate, contentHash, strategyVersion,
    reuseCandidate: { 'B-G-balanced': 'B-H-L2-SELL-WUP' },
    ceilings: { batchInstances: 10, batchWallMs: 7_200_000, batchEvidenceBytes: 1_073_741_824 }, rows };
}
