// Full model verification entry point. Prints machine-readable results; the
// shell redirects stdout to the rework evidence directory (raw evidence).
// PC-01 note: the printed environment identity is process.version of the actual
// executing shell node — not the IDE/agent host banner.
import { ALL_SCENARIOS, runR3, runR4, CFG, type Scenario } from './scenarios.ts';
import { runMutations, runProbes, runPositives, runLegalControls } from './negative-controls.ts';
import { enumerate } from './enumerator.ts';
import { runBoundary } from './boundary.ts';
import { runDedupProof } from './dedup-proof.ts';

const out: Record<string, unknown> = {};
let failures = 0;

function runScenarioPair(sc: Scenario) {
  const r4 = runR4(sc.seed(), sc.events, sc.port);
  let r4ok = true; let r4err = '';
  try {
    sc.checkR4(r4.final);
    if (sc.requireCleanInvariants && r4.violations.length > 0) {
      r4ok = false; r4err = `invariants: ${JSON.stringify(r4.violations.slice(0, 3))}`;
    }
  } catch (error) { r4ok = false; r4err = (error as Error).message.split('\n')[0] ?? 'assert'; }
  const r3 = runR3(sc.seed(), sc.events, sc.port);
  let r3ok = true; let r3err = '';
  try { sc.checkR3(r3.final); } catch (error) { r3ok = false; r3err = (error as Error).message.split('\n')[0] ?? 'assert'; }
  if (!r4ok) failures += 1;
  if (!r3ok) failures += 1;
  return {
    id: sc.id, title: sc.title, port: sc.port,
    r4: { ok: r4ok, ...(r4ok ? {} : { error: r4err }), phase: r4.final.phase, persistence: r4.final.persistence, cursor: r4.final.cursor, reports: r4.final.reports.length, diag: r4.final.diag, request: r4.final.request?.status ?? null, invariantViolations: r4.violations.length },
    r3: { ok: r3ok, ...(r3ok ? {} : { error: r3err }), phase: r3.final.phase, persistence: r3.final.persistence, cursor: r3.final.cursor, reports: r3.final.reports.length, diag: r3.final.diag, request: r3.final.request?.status ?? null },
  };
}

console.log('== BE-010-R5-A2-F07-R4 reference model verification (PC-01..04 rework) ==');
console.log(JSON.stringify({ config: CFG, node: process.version, platform: process.platform, arch: process.arch, execPath: process.execPath }));
console.log('\n== directed scenarios (REV closure + PC-02/REW contracts) ==');
const scenarioResults = ALL_SCENARIOS.map(runScenarioPair);
for (const r of scenarioResults) {
  console.log(`${r.r4.ok ? 'PASS' : 'FAIL'} ${r.id} [R4] ${JSON.stringify(r.r4)}`);
  console.log(`${r.r3.ok ? 'PASS' : 'FAIL'} ${r.id} [R3-baseline] ${JSON.stringify(r.r3)}`);
}
out.scenarios = scenarioResults;

console.log('\n== negative controls (mutations must be rejected) ==');
const mutations = runMutations();
for (const m of mutations) {
  if (!m.detected) failures += 1;
  console.log(`${m.detected ? 'DETECTED' : 'MISSED'} ${m.id} ${m.rev}: ${m.detail}`);
}
out.mutations = mutations;

console.log('\n== invariant violation probes (INV-T01..T14, incl. PC-04 strengthened transitions) ==');
const probes = runProbes();
for (const p of probes) {
  if (!p.detected) failures += 1;
  console.log(`${p.detected ? 'DETECTED' : 'MISSED'} ${p.inv} (legacy:${p.legacyDetected ? 'yes' : 'no'}) ${p.detail}`);
}
out.probes = probes;

console.log('\n== invariant positive triggers ==');
const positives = runPositives();
for (const p of positives) {
  if (!p.ok) failures += 1;
  console.log(`${p.ok ? 'PASS' : 'FAIL'} ${p.inv}`);
}
out.positives = positives;

console.log('\n== legal controls (no false rejection of legal terminals) ==');
const legal = runLegalControls();
for (const l of legal) {
  if (!l.ok) failures += 1;
  console.log(`${l.ok ? 'PASS' : 'FAIL'} ${l.id}${l.ok ? '' : ` violations=${l.violations.join(' | ')}`}`);
}
out.legalControls = legal;

console.log('\n== time/behavior boundary matrix (§5.4 key points) ==');
const boundary = runBoundary();
for (const b of boundary) {
  if (!b.pass) failures += 1;
  console.log(`${b.pass ? 'PASS' : 'FAIL'} ${b.id} ${b.name}: expect=${b.expect} actual=${b.actual}`);
}
out.boundary = boundary;

console.log('\n== PC-03 dedup equivalence proof (stateKey v1 vs v2) ==');
const dedup = runDedupProof();
for (const p of dedup.pairs) {
  const ok = p.oldKeyEqual && p.newKeyDistinct && (p.kind === 'allowance' || p.kind === 'conservative' || p.differs);
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${p.id} ${p.field} [${p.kind}] oldKeyEqual=${p.oldKeyEqual} newKeyDistinct=${p.newKeyDistinct} differs=${p.differs}`);
}
console.log(JSON.stringify(dedup.summary));
out.dedupProof = dedup;

console.log('\n== bounded enumeration (formal port, BFS, stateKey v2) ==');
const enumFormal = enumerate('formal', 7, 24, 400000, 2);
console.log(JSON.stringify({ ...enumFormal, deepSamples: enumFormal.deepSamples.map(s => ({ trace: s.trace, flipSeq: s.flipSeq, external: s.external, nonFlipExternal: s.nonFlipExternal, steps: s.steps })) }, null, 1));
out.enumerationFormal = enumFormal;
if (enumFormal.invariantFailures > 0) failures += 1;
if (!enumFormal.deepSampleDetail) failures += 1;

console.log('\n== bounded enumeration (custom port, BFS, stateKey v2) ==');
const enumCustom = enumerate('custom', 7, 24, 150000, 2);
console.log(JSON.stringify({ ...enumCustom, deepSamples: enumCustom.deepSamples.map(s => ({ trace: s.trace, flipSeq: s.flipSeq, external: s.external, nonFlipExternal: s.nonFlipExternal, steps: s.steps })) }, null, 1));
out.enumerationCustom = enumCustom;
if (enumCustom.invariantFailures > 0) failures += 1;
if (!enumCustom.deepSampleDetail) failures += 1;

console.log('\n== bounded enumeration (formal lifecycle sub-model, DFS, micro-step depth) ==');
const enumLife = enumerate('formal', 8, 30, 150000, { keyVersion: 2, mode: 'dfs', eventMask: new Set(['TICK', 'HIDE', 'SHOW', 'DEQUEUE_HIDE', 'DEQUEUE_SHOW', 'RESTORE_STEP']) });
console.log(JSON.stringify({ ...enumLife, deepSamples: enumLife.deepSamples.map(s => ({ trace: s.trace, flipSeq: s.flipSeq, external: s.external, nonFlipExternal: s.nonFlipExternal, steps: s.steps })) }, null, 1));
out.enumerationLifecycleDfs = enumLife;
if (enumLife.invariantFailures > 0) failures += 1;
if (enumLife.maxSteps < 20) failures += 1;

console.log('\n== dedup before/after statistics (formal BFS, stateKey v1 with the same budget) ==');
const enumFormalV1 = enumerate('formal', 7, 24, 400000, 1);
console.log(JSON.stringify({ keyVersion: enumFormalV1.keyVersion, executed: enumFormalV1.executed, dedup: enumFormalV1.dedup, unique: enumFormalV1.uniqueStates, depth: enumFormalV1.maxExternalDepth, invFailures: enumFormalV1.invariantFailures, nodeLimitHit: enumFormalV1.nodeLimitHit, keySplitObservedInV2: enumFormal.keySplitCount }, null, 1));
out.enumerationFormalV1 = enumFormalV1;

console.log('\n== summary ==');
console.log(JSON.stringify({
  scenarios: scenarioResults.length,
  mutations: mutations.filter(m => m.detected).length + '/' + mutations.length,
  probes: probes.filter(p => p.detected).length + '/' + probes.length,
  positives: positives.filter(p => p.ok).length + '/' + positives.length,
  legalControls: legal.filter(l => l.ok).length + '/' + legal.length,
  boundary: boundary.filter(b => b.pass).length + '/' + boundary.length,
  dedupPairs: dedup.summary,
  enumFormal: { executed: enumFormal.executed, unique: enumFormal.uniqueStates, invFailures: enumFormal.invariantFailures, depth: enumFormal.maxExternalDepth, samples: enumFormal.deepSamples.length, nodeLimitHit: enumFormal.nodeLimitHit },
  enumCustom: { executed: enumCustom.executed, unique: enumCustom.uniqueStates, invFailures: enumCustom.invariantFailures, depth: enumCustom.maxExternalDepth, samples: enumCustom.deepSamples.length, nodeLimitHit: enumCustom.nodeLimitHit },
  enumLife: { executed: enumLife.executed, maxSteps: enumLife.maxSteps, invFailures: enumLife.invariantFailures, samples: enumLife.deepSamples.length, nodeLimitHit: enumLife.nodeLimitHit },
  enumFormalV1: { executed: enumFormalV1.executed, dedup: enumFormalV1.dedup, unique: enumFormalV1.uniqueStates },
  failures,
}, null, 1));
process.exit(failures === 0 ? 0 : 1);
