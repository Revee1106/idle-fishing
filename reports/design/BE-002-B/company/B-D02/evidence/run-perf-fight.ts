// B-D02: cost of current maxFightBaseMs vs scheme A vs scheme B (fixture and a scaled synthetic config).
// Usage (single line): node reports/design/BE-002-B/company/B-D02/evidence/run-perf-fight.ts
import { writeFileSync } from 'node:fs';
import os from 'node:os';
import type { GameConfig } from '@idle-fishing/contracts';
import { cloneJson, makeConfig } from '../../../../../../tests/backend/be-001/config-fixtures.ts';
import { maxFightBaseMs } from './shadow/semantics.ts';
import { fightBoundB, maxFightBaseMsA } from './proto-fight.ts';

const OUT = new URL('./', import.meta.url);
const lines: string[] = [];
const say = (s: string) => { lines.push(s); console.log(s); };

function scaled(nSpecies: number, nRods: number, nLines: number, nPositions: number, wideRange: boolean): GameConfig {
  const c = makeConfig({ experiment: false });
  const carp = c.species['species.carp']!;
  const pop = c.populations['population.pond.carp']!;
  const pos = c.positions['position.pond.shore']!;
  const rod = c.rods['rod.basic']!;
  const line = c.lines['line.basic']!;
  for (let i = 0; i < nRods; i++) c.rods[`rod.s${i}`] = { ...cloneJson(rod), id: `rod.s${i}`, capacityN: 60 + i * 7, reelEfficiency: 1 + i / 100 };
  for (let i = 0; i < nLines; i++) c.lines[`line.s${i}`] = { ...cloneJson(line), id: `line.s${i}`, capacityN: 55 + i * 9, burstBuffer: (i % 10) / 10 };
  for (let i = 0; i < nPositions; i++) c.positions[`position.s${i}`] = { ...cloneJson(pos), id: `position.s${i}`, distanceM: 1 + (i % 5), depthM: 1 + (i % 4) };
  for (let i = 0; i < nSpecies; i++) {
    const id = `species.s${i}`;
    const maxW = wideRange ? 1_000_000 : 199;
    const pts = Array.from({ length: 16 }, (_, k) => ({ x: 50 + Math.floor(((maxW - 50) * k) / 15), y: 1000 + ((i * 37 + k * 911) % 30_000) }));
    c.species[id] = { ...cloneJson(carp), id, nameKey: `name.${id}`, maxWeightG: maxW, combat: { ...cloneJson(carp.combat), sustainN: 5 + (i % 40) * 2, burstExtraN: i % 25, sustainExponent: 0.5 + (i % 4) * 0.25, burstExponent: 1 + (i % 3) * 0.5, fightBaseMs: { points: pts } } };
    const positionId = `position.s${i % Math.max(1, nPositions)}`;
    c.populations[`population.s${i}`] = { ...cloneJson(pop), id: `population.s${i}`, speciesId: id, positionId: nPositions > 0 ? positionId : pos.id };
  }
  return c;
}

function time(fn: () => unknown, minMs = 300): { perCallUs: number; calls: number } {
  for (let i = 0; i < 3; i++) fn();
  let calls = 0;
  const start = process.hrtime.bigint();
  let elapsed = 0n;
  while (elapsed < BigInt(minMs) * 1_000_000n) {
    fn();
    calls++;
    elapsed = process.hrtime.bigint() - start;
  }
  return { perCallUs: Number(elapsed) / 1000 / calls, calls };
}

const cases: Array<[string, GameConfig]> = [
  ['fixture', makeConfig({ experiment: false })],
  ['scaled 200 species x 10 rods x 10 lines x 20 positions, weight 50..199', scaled(200, 10, 10, 20, false)],
  ['scaled 200 species x 10 rods x 10 lines x 20 positions, weight 50..1e6', scaled(200, 10, 10, 20, true)],
];
say(`# env: node ${process.version}, ${os.cpus()[0]?.model ?? '?'}, ${os.type()} ${os.release()}`);
const rows: unknown[] = [];
for (const [name, c] of cases) {
  const b = fightBoundB(c);
  const paths = b.paths.length;
  const evals = b.paths.reduce((s, p) => s + p.bound.loadEvals, 0);
  const perPathMaxEvals = b.paths.reduce((m, p) => Math.max(m, p.bound.loadEvals), 0);
  const cur = time(() => maxFightBaseMs(c));
  const A = time(() => maxFightBaseMsA(c));
  const B = time(() => fightBoundB(c));
  say(`${name}: paths=${paths} loadEvals=${evals} (max/path ${perPathMaxEvals}) | current ${cur.perCallUs.toFixed(1)} us | A ${A.perCallUs.toFixed(1)} us | B ${B.perCallUs.toFixed(1)} us | values cur=${maxFightBaseMs(c)} A=${maxFightBaseMsA(c)} Bmicro=${b.boundMicro}`);
  rows.push({ name, paths, loadEvals: evals, perPathMaxEvals, currentUs: cur.perCallUs, aUs: A.perCallUs, bUs: B.perCallUs, current: maxFightBaseMs(c), a: maxFightBaseMsA(c), bMicro: b.boundMicro?.toString() ?? null });
}
writeFileSync(new URL('perf-fight-out.json', OUT), JSON.stringify(rows, null, 1));
writeFileSync(new URL('perf-fight-out.txt', OUT), lines.join('\n') + '\n');
