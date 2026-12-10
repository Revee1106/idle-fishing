// Full model verification entry point. Prints machine-readable results; the
// shell redirects stdout to F07-R4/evidence/*.log (raw evidence).
import { ALL_SCENARIOS, runR3, runR4, CFG, type Scenario, type RunLog } from './scenarios.ts';
import { runMutations, runProbes, runPositives } from './negative-controls.ts';
import { enumerate } from './enumerator.ts';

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

console.log('== BE-010-R5-A2-F07-R4 reference model verification ==');
console.log(JSON.stringify({ config: CFG, node: process.version, platform: process.platform }));
console.log('\n== directed scenarios (REV closure) ==');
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

console.log('\n== invariant violation probes (one per INV-T01..T14) ==');
const probes = runProbes();
for (const p of probes) {
  if (!p.detected) failures += 1;
  console.log(`${p.detected ? 'DETECTED' : 'MISSED'} ${p.inv}`);
}
out.probes = probes;

console.log('\n== invariant positive triggers ==');
const positives = runPositives();
for (const p of positives) {
  if (!p.ok) failures += 1;
  console.log(`${p.ok ? 'PASS' : 'FAIL'} ${p.inv}`);
}
out.positives = positives;

console.log('\n== bounded enumeration (formal port) ==');
const enumFormal = enumerate('formal', 7, 18, 150000);
console.log(JSON.stringify(enumFormal, null, 1));
out.enumerationFormal = enumFormal;
if (enumFormal.invariantFailures > 0) failures += 1;
if (!enumFormal.deepSample) failures += 1;

console.log('\n== bounded enumeration (custom port) ==');
const enumCustom = enumerate('custom', 7, 16, 60000);
console.log(JSON.stringify(enumCustom, null, 1));
out.enumerationCustom = enumCustom;

console.log('\n== summary ==');
console.log(JSON.stringify({
  scenarios: scenarioResults.length,
  mutations: mutations.filter(m => m.detected).length + '/' + mutations.length,
  probes: probes.filter(p => p.detected).length + '/' + probes.length,
  positives: positives.filter(p => p.ok).length + '/' + positives.length,
  enumFormal: { executed: enumFormal.executed, unique: enumFormal.uniqueStates, invFailures: enumFormal.invariantFailures, depth: enumFormal.maxExternalDepth, deepSample: !!enumFormal.deepSample, nodeLimitHit: enumFormal.nodeLimitHit },
  enumCustom: { executed: enumCustom.executed, unique: enumCustom.uniqueStates, invFailures: enumCustom.invariantFailures, depth: enumCustom.maxExternalDepth, nodeLimitHit: enumCustom.nodeLimitHit },
  failures,
}, null, 1));
process.exit(failures === 0 ? 0 : 1);
