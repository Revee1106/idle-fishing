// B-D02: R2-N07 recompute and static vectors for the fight work bound (current / scheme A / scheme B).
// Usage (single line): node reports/design/BE-002-B/company/B-D02/evidence/run-fight.ts
// Run once, then python ref_fight.py, then run again to compare with the independent reference.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Condition, ConfigValidation, GameConfig } from '@idle-fishing/contracts';
import { cloneJson, mutatePack, rawParsed } from '../../../../../../tests/backend/be-001/config-fixtures.ts';
import { validateConfig } from '../../../../../../packages/game-config/src/index.ts';
import { checkStageWork, maxFightBaseMs, physicsOk } from './shadow/semantics.ts';
import { MICRO, fightBoundB, maxFightBaseMsA, pathBoundBrute, rejectsA, rejectsB } from './proto-fight.ts';

const OUT = new URL('./', import.meta.url);
const lines: string[] = [];
const say = (s: string) => { lines.push(s); console.log(s); };
let failures = 0;
let findings = 0;

const FORMAL = { experiment: false } as const;
const all = (): Condition => ({ type: 'ALL', children: [] });
const dead = (): Condition => ({ type: 'NOT', child: all() });
const STAGE = '/config/timing/fight';
const msOf = (micro: bigint | null): string => (micro === null ? 'null' : (Number(micro) / 1e6).toString());

type Pts = Array<{ x: number; y: number }>;
const flat = (y: number): Pts => [{ x: 50, y }, { x: 199, y }];

/** R2-N07 addHeavy, verbatim semantics; plus optional combat overrides. */
function addHeavy(config: GameConfig, eligibility: Condition, combat: Partial<GameConfig['species'][string]['combat']> = {}, points: Pts = flat(500_000)): void {
  const species = cloneJson(config.species['species.carp']!);
  config.timing.fight.maxWorkMs = 200_000;
  config.species['species.heavy'] = {
    ...species,
    id: 'species.heavy',
    nameKey: 'name.species.heavy',
    combat: { ...species.combat, fightBaseMs: { points }, ...combat },
  };
  config.populations['population.pond.heavy'] = {
    ...cloneJson(config.populations['population.pond.carp']!),
    id: 'population.pond.heavy',
    speciesId: 'species.heavy',
    eligibility,
  };
}

/** Heavy species reachable only through an ENVIRONMENT TEMP_POPULATION modifier. */
function addTempHeavy(config: GameConfig, eligibility: Condition, combat: Partial<GameConfig['species'][string]['combat']>, points: Pts): void {
  addHeavy(config, all(), combat, points);
  const pop = config.populations['population.pond.heavy']!;
  delete config.populations['population.pond.heavy'];
  const event = config.events['event.env'] as Extract<GameConfig['events'][string], { category: 'ENVIRONMENT' }>;
  event.modifiers.push({ channel: 'TEMP_POPULATION', population: { ...pop, id: 'population.temp.heavy', eligibility }, regionId: 'region.pond' } as never);
}

const OVER = { sustainN: 10_000 };
const BURST_ONLY = { sustainN: 90, burstExtraN: 30, sustainExponent: 0, burstExponent: 0 };

interface Vec {
  id: string;
  axis: string;
  desc: string;
  mutate: (c: GameConfig) => void;
  expect: { cur: boolean; A: boolean; B: boolean }; // hand-derived: true = CFG04_STAGE_WORK@/config/timing/fight
}

const vectors: Vec[] = [
  { id: 'V01', axis: 'baseline', desc: 'fixture as-is (carp passes physics)', mutate: () => {}, expect: { cur: false, A: false, B: false } },
  { id: 'V02', axis: 'R2-N07 dead', desc: 'heavy 500000 ms, eligibility NOT(ALL)', mutate: (c) => addHeavy(c, dead()), expect: { cur: false, A: false, B: false } },
  { id: 'V03', axis: 'R2-N07 live', desc: 'heavy 500000 ms, eligibility ALL', mutate: (c) => addHeavy(c, all()), expect: { cur: true, A: true, B: true } },
  { id: 'V04', axis: 'R2-N07 overloaded', desc: 'heavy 500000 ms, sustainN 10000 (SUSTAIN fails at every gram)', mutate: (c) => addHeavy(c, all(), OVER), expect: { cur: false, A: true, B: true } },
  { id: 'V05', axis: 'SUSTAIN node == maxActiveMs', desc: 'overloaded, fightBaseMs 114000 -> total 120000, node 60000 (equality legal)', mutate: (c) => addHeavy(c, all(), OVER, flat(114_000)), expect: { cur: false, A: true, B: false } },
  { id: 'V06', axis: 'SUSTAIN node > maxActiveMs', desc: 'overloaded, fightBaseMs 114001 -> node 60000.5', mutate: (c) => addHeavy(c, all(), OVER, flat(114_001)), expect: { cur: false, A: true, B: true } },
  { id: 'V07', axis: 'BURST-only fail, equality', desc: 'Fs 90, Fpeak 105 > 100; fightBaseMs 69000 -> total 75000, node 60000', mutate: (c) => addHeavy(c, all(), BURST_ONLY, flat(69_000)), expect: { cur: false, A: true, B: false } },
  { id: 'V08', axis: 'BURST-only fail, over', desc: 'same with fightBaseMs 69001 -> node 60000.8', mutate: (c) => addHeavy(c, all(), BURST_ONLY, flat(69_001)), expect: { cur: false, A: true, B: true } },
  { id: 'V09', axis: 'tie load == cap passes', desc: 'Fs = Fpeak = 100 = cap -> COMPLETE 106000', mutate: (c) => addHeavy(c, all(), { sustainN: 100, burstExtraN: 0, sustainExponent: 0, burstExponent: 0 }, flat(100_000)), expect: { cur: true, A: true, B: true } },
  { id: 'V10', axis: 'just over cap', desc: 'Fs = 100.5 > cap -> SUSTAIN node 53000', mutate: (c) => addHeavy(c, all(), { sustainN: 100.5, burstExtraN: 0, sustainExponent: 0, burstExponent: 0 }, flat(100_000)), expect: { cur: false, A: true, B: false } },
  { id: 'V11', axis: 'ROD binding / ROD tie', desc: 'line capacity 200; Fs 150: rod.basic(100) SUSTAIN fails, rod.special(150) tie passes', mutate: (c) => { c.lines['line.basic']!.capacityN = 200; addHeavy(c, all(), { sustainN: 150, burstExtraN: 0, sustainExponent: 0, burstExponent: 0 }); }, expect: { cur: true, A: true, B: true } },
  { id: 'V12', axis: 'weight-dependent classes, all at limit', desc: 'Fs 0.6w, Fpeak 0.8w: COMPLETE[50,125] BURST[126,166] SUSTAIN[167,199], each class node == 60000', mutate: (c) => addHeavy(c, all(), { sustainN: 60, burstExtraN: 40 }, [{ x: 50, y: 0 }, { x: 125, y: 54_000 }, { x: 126, y: 69_000 }, { x: 166, y: 69_000 }, { x: 167, y: 114_000 }, { x: 199, y: 114_000 }]), expect: { cur: true, A: true, B: false } },
  { id: 'V13', axis: 'weight-dependent classes, BURST over', desc: 'V12 with x=126 raised to 69001 (BURST class min-weight endpoint)', mutate: (c) => addHeavy(c, all(), { sustainN: 60, burstExtraN: 40 }, [{ x: 50, y: 0 }, { x: 125, y: 54_000 }, { x: 126, y: 69_001 }, { x: 166, y: 69_000 }, { x: 167, y: 114_000 }, { x: 199, y: 114_000 }]), expect: { cur: true, A: true, B: true } },
  { id: 'V14', axis: 'interior peak', desc: 'COMPLETE class [50,125] peak at x=100 y=54000, other classes low', mutate: (c) => addHeavy(c, all(), { sustainN: 60, burstExtraN: 40 }, [{ x: 50, y: 0 }, { x: 100, y: 54_000 }, { x: 125, y: 0 }, { x: 199, y: 0 }]), expect: { cur: false, A: false, B: false } },
  { id: 'V15', axis: 'interior peak over', desc: 'V14 with peak 54001', mutate: (c) => addHeavy(c, all(), { sustainN: 60, burstExtraN: 40 }, [{ x: 50, y: 0 }, { x: 100, y: 54_001 }, { x: 125, y: 0 }, { x: 199, y: 0 }]), expect: { cur: true, A: true, B: true } },
  { id: 'V16', axis: 'maxWorkMs clamp', desc: 'overloaded 500000 ms, maxWorkMs 120000 -> total 120000, node 60000', mutate: (c) => { addHeavy(c, all(), OVER); c.timing.fight.maxWorkMs = 120_000; }, expect: { cur: false, A: true, B: false } },
  { id: 'V17', axis: 'progress 0', desc: 'sustainProgress 0, overloaded -> node 0 (terminates at 0 ms)', mutate: (c) => { addHeavy(c, all(), OVER); c.capture.sustainProgress = 0; }, expect: { cur: false, A: true, B: false } },
  { id: 'V18', axis: 'progress 1', desc: 'sustainProgress = burstProgress = 1, overloaded -> node = totalWork', mutate: (c) => { addHeavy(c, all(), OVER); c.capture.sustainProgress = 1; c.capture.burstProgress = 1; }, expect: { cur: false, A: true, B: true } },
  { id: 'V19', axis: 'progress quantization', desc: 'sustainProgress 1/3 (q=333333), total 180000.18 ms: quantized node <= 60000, exact 1/3 would exceed', mutate: (c) => { addHeavy(c, all(), OVER, flat(174_000.18)); c.capture.sustainProgress = 1 / 3; }, expect: { cur: false, A: true, B: false } },
  { id: 'V20', axis: 'M06-03 ROD_PHYSICAL', desc: 'rod.basic cap 75, line 100, Fs 80: basic SUSTAIN fails (ROD), special passes', mutate: (c) => { c.rods['rod.basic']!.capacityN = 75; addHeavy(c, all(), { sustainN: 80, burstExtraN: 30, sustainExponent: 0, burstExponent: 0 }); }, expect: { cur: true, A: true, B: true } },
  { id: 'V21', axis: 'M06-04 LINE tie priority', desc: 'rod.basic = line = 80, Fpeak 85 -> BURST fails, binding LINE; fightBaseMs 69000', mutate: (c) => { c.rods['rod.basic']!.capacityN = 80; c.lines['line.basic']!.capacityN = 80; addHeavy(c, all(), { sustainN: 70, burstExtraN: 30, sustainExponent: 0, burstExponent: 0 }, flat(69_000)); }, expect: { cur: false, A: true, B: false } },
  { id: 'V22', axis: 'M06-07 extraWork 0, burst fails', desc: 'BURST-only heavy with fightBaseMs 0 -> node = floor(basic*0.8) > 0', mutate: (c) => addHeavy(c, all(), BURST_ONLY, flat(0)), expect: { cur: false, A: false, B: false } },
  { id: 'V23', axis: 'TEMP_POPULATION live', desc: 'overloaded heavy only via event.env TEMP_POPULATION', mutate: (c) => addTempHeavy(c, all(), OVER, flat(500_000)), expect: { cur: false, A: true, B: true } },
  { id: 'V24', axis: 'TEMP_POPULATION dead', desc: 'same with eligibility NOT(ALL)', mutate: (c) => addTempHeavy(c, dead(), OVER, flat(500_000)), expect: { cur: false, A: false, B: false } },
  { id: 'V25', axis: 'non-finite load', desc: 'sustainExponent 2000: COMPLETE[50,100] SUSTAIN[101,w) NONFINITE[w,199]; y 60000 above 100 g', mutate: (c) => addHeavy(c, all(), { sustainExponent: 2000, burstExtraN: 0, burstExponent: 0 }, [{ x: 50, y: 0 }, { x: 100, y: 0 }, { x: 101, y: 60_000 }, { x: 199, y: 60_000 }]), expect: { cur: true, A: true, B: true } },
  { id: 'V26', axis: 'node order invalid', desc: 'sustainProgress 0.9 > burstProgress 0.8 (NODE_ORDER), overloaded', mutate: (c) => { addHeavy(c, all(), OVER); c.capture.sustainProgress = 0.9; }, expect: { cur: false, A: true, B: true } },
  { id: 'V27', axis: 'unreachable position', desc: 'overloaded heavy on a position at distance 20 (beyond every rod)', mutate: (c) => { addHeavy(c, all(), OVER); const p = cloneJson(c.positions['position.pond.shore']!); c.positions['position.pond.far'] = { ...p, id: 'position.pond.far', distanceM: 20 }; c.populations['population.pond.heavy']!.positionId = 'position.pond.far'; }, expect: { cur: false, A: false, B: false } },
];

function issuesOf(r: ConfigValidation): ReadonlyArray<{ path: string; code: string; severity: string }> {
  return r.ok ? r.data.issues : r.error.issues;
}

const rows: unknown[] = [];
const refIn: unknown[] = [];
say('# B-D02 fight work bound: current vs A vs B (true = CFG04_STAGE_WORK@/config/timing/fight)');
for (const v of vectors) {
  const pack = mutatePack(v.mutate, FORMAL);
  const config = pack.config;
  const result = validateConfig(rawParsed(pack), 'RELEASE');
  const issues = issuesOf(result);
  const errors = issues.filter((i) => i.severity === 'ERROR').map((i) => `${i.code}@${i.path}`);
  const prodStage = issues.some((i) => i.code === 'CFG04_STAGE_WORK' && i.path === STAGE);
  const curMs = maxFightBaseMs(config);
  const shadowIssues: never[] = [];
  checkStageWork(curMs, config.timing.fight, 'fight', STAGE, shadowIssues as never);
  const shadowStage = shadowIssues.length > 0;
  const aMs = maxFightBaseMsA(config);
  const A = rejectsA(config);
  const bRes = fightBoundB(config);
  const B = rejectsB(config);
  if (prodStage !== shadowStage) { failures++; say(`  FAIL ${v.id}: production STAGE_WORK=${prodStage} but shadow=${shadowStage}`); }
  // B <= A: every path bound must be <= requiredWorkMicro(A)
  const aMicro = BigInt(Math.round(Math.min(config.timing.fight.maxWorkMs, Math.max(config.timing.fight.minWorkMs, aMs)) * 1e6));
  if (bRes.boundMicro !== null && Number.isFinite(aMs) && bRes.boundMicro > aMicro) { failures++; say(`  FAIL ${v.id}: B ${bRes.boundMicro} > A ${aMicro}`); }
  if (B && !A) { failures++; say(`  FAIL ${v.id}: B rejects but A accepts`); }
  const pathRows = bRes.paths.map((p) => {
    const brute = pathBoundBrute(p.input);
    const agree = brute.boundMicro === p.bound.boundMicro;
    if (!agree) { failures++; say(`  FAIL ${v.id} ${p.rodId}/${p.speciesId}: binary ${p.bound.boundMicro} != brute ${brute.boundMicro}`); }
    const sp = config.species[p.speciesId]!;
    const curFilterPass = physicsOk(sp, sp.minWeightG, config.rods[p.rodId]!, config.lines[p.lineId]!);
    refIn.push({ vector: v.id, rodId: p.rodId, lineId: p.lineId, positionId: p.positionId, speciesId: p.speciesId, input: p.input });
    return {
      rodId: p.rodId, lineId: p.lineId, positionId: p.positionId, speciesId: p.speciesId,
      curFilterPass, basicMs: p.bound.basicMs, cap: p.bound.cap, binding: p.bound.binding,
      wB: p.bound.wB, wS: p.bound.wS, wInf: p.bound.wInf, loadEvals: p.bound.loadEvals,
      classes: p.bound.classes.map((c) => ({ kind: c.kind, w: [c.minW, c.maxW], extraMs: c.extraMs, totalMicro: c.totalMicro?.toString() ?? null, nodeMicro: c.nodeMicro?.toString() ?? null, nodeMs: msOf(c.nodeMicro) })),
      boundMicro: p.bound.boundMicro?.toString() ?? null, boundKind: p.bound.boundKind,
      brute: { boundMicro: brute.boundMicro?.toString() ?? null, kind: brute.kind, argW: brute.argW }, binaryEqBrute: agree,
    };
  });
  const got = { cur: prodStage, A, B };
  const mism = (['cur', 'A', 'B'] as const).filter((k) => got[k] !== v.expect[k]);
  if (mism.length > 0) { findings++; say(`  FINDING ${v.id}: hand expectation differs on ${mism.join(',')}`); }
  say(`${v.id} [${v.axis}] cur=${prodStage} A=${A} B=${B} | curMs=${curMs} AMs=${aMs} Bms=${msOf(bRes.boundMicro)} | errors=${errors.join(';') || '-'}`);
  for (const p of pathRows) {
    if (p.speciesId === 'species.carp' && v.id !== 'V01') continue;
    say(`   ${p.rodId} ${p.speciesId}: filter=${p.curFilterPass} cap=${p.cap}(${p.binding}) basic=${p.basicMs} wB=${p.wB} wS=${p.wS} wInf=${p.wInf} evals=${p.loadEvals} -> ${p.boundKind} ${msOf(p.boundMicro === null ? null : BigInt(p.boundMicro))} ms; ` +
      p.classes.map((c) => `${c.kind}[${c.w[0]},${c.w[1]}] extra=${c.extraMs} total=${msOf(c.totalMicro === null ? null : BigInt(c.totalMicro))} node=${c.nodeMs}`).join(' | '));
  }
  rows.push({ id: v.id, axis: v.axis, desc: v.desc, expect: v.expect, got, errors, curMaxFightBaseMs: curMs, aMaxFightBaseMs: aMs, bBoundMicro: bRes.boundMicro?.toString() ?? null, maxActiveMicro: (BigInt(config.timing.fight.maxActiveMs) * MICRO).toString(), paths: pathRows });
}
writeFileSync(new URL('fight-vectors-in.json', OUT), JSON.stringify(refIn, null, 1));
writeFileSync(new URL('fight-vectors-out.json', OUT), JSON.stringify(rows, null, 1));

// ---------- compare with the independent Fractions reference (if present) ----------
const refPath = new URL('ref-fight-out.json', OUT);
if (existsSync(refPath)) {
  const ref = JSON.parse(readFileSync(refPath, 'utf8')) as { meta: Record<string, unknown>; paths: Array<{ vector: string; rodId: string; lineId: string; positionId: string; speciesId: string; boundMicro: string | null; kind: string; argW: number | null; boundMicroExactProgress: string | null }> };
  say(`# compare with independent reference (${ref.paths.length} paths, ${JSON.stringify(ref.meta)})`);
  let eq = 0, diff = 0;
  for (const r of ref.paths) {
    const row = (rows as any[]).find((x) => x.id === r.vector);
    const p = row?.paths.find((x: any) => x.rodId === r.rodId && x.lineId === r.lineId && x.positionId === r.positionId && x.speciesId === r.speciesId);
    if (p === undefined) { diff++; say(`  MISSING ${r.vector} ${r.rodId} ${r.speciesId}`); continue; }
    if (p.boundMicro === r.boundMicro && p.boundKind === r.kind) eq++;
    else { diff++; say(`  DIFF ${r.vector} ${r.rodId} ${r.speciesId}: proto ${p.boundMicro} ${p.boundKind} vs ref ${r.boundMicro} ${r.kind} (argW ${r.argW})`); }
    if (r.boundMicroExactProgress !== r.boundMicro) say(`  note ${r.vector} ${r.rodId} ${r.speciesId}: exact-progress bound ${r.boundMicroExactProgress} vs quantized ${r.boundMicro}`);
  }
  say(`reference: equal=${eq} diff=${diff}`);
  if (diff > 0) findings++;
} else say('# reference output not found yet (run ref_fight.py, then rerun)');

say(`failures=${failures} findings=${findings}`);
writeFileSync(new URL('run-fight-out.txt', OUT), lines.join('\n') + '\n');
process.exitCode = failures === 0 ? 0 : 1;
