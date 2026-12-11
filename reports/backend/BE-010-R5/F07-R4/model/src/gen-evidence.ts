// Structured evidence generator for the MR2/MR3 rework round (2026-12-11). Writes
// raw JSON artifacts under F07-R4/evidence/rework-mr2-mr3/ — the historical
// evidence directories (evidence/, rework-pc01-04/, rework-mr-p1p2/,
// frozen-compat-codex-validation/) MUST NOT be overwritten.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_SCENARIOS, runR3, runR4, CFG } from '../src/scenarios.ts';
import { runMutations, runProbes, runPositives, runLegalControls } from '../src/negative-controls.ts';
import { enumerate } from '../src/enumerator.ts';
import { runBoundary } from '../src/boundary.ts';
import { runDedupProof } from '../src/dedup-proof.ts';

const here = dirname(fileURLToPath(import.meta.url));
const evidence = join(here, '..', '..', 'evidence', 'rework-mr2-mr3');
mkdirSync(evidence, { recursive: true });

// recompute visibility transitions from the step log (visible = post-step value)
function annotate(steps: { event: string; visible: boolean }[]): { event: string; visible: boolean; flip: boolean }[] {
  const out: { event: string; visible: boolean; flip: boolean }[] = [];
  let prevVisible: boolean | undefined = undefined;
  for (const s of steps) {
    const isFlipEvent = s.event === 'HIDE' || s.event === 'SHOW';
    out.push({ ...s, flip: isFlipEvent && prevVisible !== undefined && prevVisible !== s.visible });
    prevVisible = s.visible;
  }
  // the first step's flip status depends on the seed visibility; recompute with
  // seed visibility supplied by the caller path below.
  return out;
}

const traces: Record<string, unknown> = {};
for (const sc of ALL_SCENARIOS) {
  const seed = sc.seed();
  let prevVisible = seed.visible;
  const r4 = runR4(sc.seed(), sc.events, sc.port);
  const r3 = runR3(sc.seed(), sc.events, sc.port);
  const r4steps = r4.steps.map((st) => {
    const isFlipEvent = st.event === 'HIDE' || st.event === 'SHOW';
    const flip = isFlipEvent && prevVisible !== st.visible;
    prevVisible = st.visible;
    return { ...st, flip };
  });
  traces[sc.id] = {
    title: sc.title, port: sc.port,
    events: sc.events,
    r4: { steps: r4steps, final: r4.final, invariantViolations: r4.violations },
    r3: { steps: annotate(r3.steps), final: r3.final },
  };
}
writeFileSync(join(evidence, 'scenario-traces.json'), JSON.stringify({ config: CFG, traces }, null, 1));

const enumFormal = enumerate('formal', 7, 24, 400000, 2);
const enumCustom = enumerate('custom', 7, 24, 150000, 2);
const enumLife = enumerate('formal', 8, 30, 150000, { keyVersion: 2, mode: 'dfs', eventMask: new Set(['TICK', 'HIDE', 'SHOW', 'DEQUEUE_HIDE', 'DEQUEUE_SHOW', 'RESTORE_STEP']) });
const enumFormalV1 = enumerate('formal', 7, 24, 400000, 1);
const enumCustomV1 = enumerate('custom', 7, 24, 150000, 1);
writeFileSync(join(evidence, 'enumeration.json'), JSON.stringify({
  formalV2: enumFormal, customV2: enumCustom, lifecycleDfsV2: enumLife,
  formalV1: enumFormalV1, customV1: enumCustomV1,
  comparison: {
    formal: { v1: { executed: enumFormalV1.executed, dedup: enumFormalV1.dedup, unique: enumFormalV1.uniqueStates }, v2: { executed: enumFormal.executed, dedup: enumFormal.dedup, unique: enumFormal.uniqueStates }, keySplitCountV2: enumFormal.keySplitCount },
    custom: { v1: { executed: enumCustomV1.executed, dedup: enumCustomV1.dedup, unique: enumCustomV1.uniqueStates }, v2: { executed: enumCustom.executed, dedup: enumCustom.dedup, unique: enumCustom.uniqueStates }, keySplitCountV2: enumCustom.keySplitCount },
  },
}, null, 1));

writeFileSync(join(evidence, 'negative-controls.json'), JSON.stringify({
  mutations: runMutations(), probes: runProbes(), positives: runPositives(), legalControls: runLegalControls(),
}, null, 1));

writeFileSync(join(evidence, 'boundary-matrix.json'), JSON.stringify({ cases: runBoundary() }, null, 1));

writeFileSync(join(evidence, 'dedup-proof.json'), JSON.stringify(runDedupProof(), null, 1));

writeFileSync(join(evidence, 'environment.json'), JSON.stringify({
  shellNode: process.version, platform: process.platform, arch: process.arch,
  execPath: process.execPath,
  note: 'process.version of the executing shell node; the QoderCN agent host banner (Node v24.22.1) is NOT the execution environment',
  config: CFG, generatedAtUtc: new Date().toISOString(),
}, null, 1));

console.log('evidence written to', evidence);
console.log(JSON.stringify({
  formal: enumFormal.executed, custom: enumCustom.executed, life: enumLife.executed,
  formalV1: enumFormalV1.executed, customV1: enumCustomV1.executed,
}, null, 1));
