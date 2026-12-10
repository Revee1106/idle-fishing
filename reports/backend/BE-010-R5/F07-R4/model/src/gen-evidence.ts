// Structured evidence generator: writes raw JSON artifacts under F07-R4/evidence/.
// The shell transcript (run-all.ts stdout) is stored separately as the raw log.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_SCENARIOS, runR3, runR4, CFG } from '../src/scenarios.ts';
import { runMutations, runProbes, runPositives } from '../src/negative-controls.ts';
import { enumerate } from '../src/enumerator.ts';

const here = dirname(fileURLToPath(import.meta.url));
const evidence = join(here, '..', '..', 'evidence');
mkdirSync(evidence, { recursive: true });

const traces: Record<string, unknown> = {};
for (const sc of ALL_SCENARIOS) {
  const r4 = runR4(sc.seed(), sc.events, sc.port);
  const r3 = runR3(sc.seed(), sc.events, sc.port);
  traces[sc.id] = {
    title: sc.title, port: sc.port,
    events: sc.events,
    r4: { steps: r4.steps, final: r4.final, invariantViolations: r4.violations },
    r3: { steps: r3.steps, final: r3.final },
  };
}
writeFileSync(join(evidence, 'scenario-traces.json'), JSON.stringify({ config: CFG, traces }, null, 1));

const enumFormal = enumerate('formal', 7, 18, 150000);
const enumCustom = enumerate('custom', 7, 16, 60000);
writeFileSync(join(evidence, 'enumeration.json'), JSON.stringify({ formal: enumFormal, custom: enumCustom }, null, 1));

writeFileSync(join(evidence, 'negative-controls.json'), JSON.stringify({
  mutations: runMutations(), probes: runProbes(), positives: runPositives(),
}, null, 1));

writeFileSync(join(evidence, 'environment.json'), JSON.stringify({
  node: process.version, platform: process.platform, arch: process.arch,
  config: CFG, generatedAtUtc: new Date().toISOString(),
}, null, 1));

console.log('evidence written to', evidence);
console.log(JSON.stringify({ formal: enumFormal, custom: enumCustom }, null, 1));
