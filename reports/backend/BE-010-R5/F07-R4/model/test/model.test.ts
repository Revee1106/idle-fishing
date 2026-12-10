import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_SCENARIOS, runR3, runR4 } from '../src/scenarios.ts';
import { runMutations, runProbes, runPositives, MUTATIONS, PROBES } from '../src/negative-controls.ts';
import { enumerate } from '../src/enumerator.ts';
import { runBoundary } from '../src/boundary.ts';
import { runDedupProof } from '../src/dedup-proof.ts';

test('directed defect-closure scenarios: R3 baseline and R4 candidate expectations', () => {
  for (const sc of ALL_SCENARIOS) {
    const r4 = runR4(sc.seed(), sc.events, sc.port);
    assert.doesNotThrow(() => sc.checkR4(r4.final), `${sc.id} R4 expectations`);
    if (sc.requireCleanInvariants) {
      assert.deepEqual(r4.violations, [], `${sc.id} R4 invariant violations`);
    }
    const r3 = runR3(sc.seed(), sc.events, sc.port);
    assert.doesNotThrow(() => sc.checkR3(r3.final), `${sc.id} R3 baseline expectations`);
  }
});

test('negative controls: every injected mutation is rejected by the scenario oracle', () => {
  const results = runMutations();
  assert.equal(results.length, MUTATIONS.length);
  for (const r of results) assert.ok(r.detected, `${r.id} ${r.rev} must be detected`);
});

test('invariant probes: every INV-T01..T14 is detected, PC-04 strengthened probes beat the legacy checker', () => {
  const results = runProbes();
  assert.equal(results.length, PROBES.length);
  for (const r of results) assert.ok(r.detected, `${r.inv} probe must be detected`);
  const covered = new Set(results.map(r => r.inv));
  for (let i = 1; i <= 14; i += 1) assert.ok(covered.has(`INV-T${String(i).padStart(2, '0')}`), `INV-T${i} must have a probe`);
  // the PC-04 double-write and migration-gate probes are NOT caught by the legacy checks
  const t08 = results.filter(r => r.inv === 'INV-T08');
  const t14 = results.filter(r => r.inv === 'INV-T14');
  assert.ok(t08.some(r => !r.legacyDetected), 'T08 double-write probe must exceed the legacy same-state comparison');
  assert.ok(t14.some(r => !r.legacyDetected), 'T14 migration-gate probes must exceed the legacy MIGRATION_FAILED check');
});

test('invariant positive triggers: every INV has a passing legal scenario', () => {
  const results = runPositives();
  assert.equal(results.length, 14);
  for (const r of results) assert.ok(r.ok, `${r.inv} positive trigger must pass`);
});

test('time/behavior boundary matrix (§5.4) passes', () => {
  const results = runBoundary();
  assert.ok(results.length >= 15);
  for (const r of results) assert.ok(r.pass, `${r.id} ${r.name}: expect=${r.expect} actual=${r.actual}`);
});

test('PC-03 dedup proof: every audited field separates old-key collisions and changes behavior or verdicts', () => {
  const { pairs, summary } = runDedupProof();
  assert.ok(pairs.length >= 11);
  for (const p of pairs) {
    assert.ok(p.oldKeyEqual, `${p.id} must reproduce the v1 collision`);
    assert.ok(p.newKeyDistinct, `${p.id} must be distinguished by the v2 key`);
    if (p.kind !== 'allowance' && p.kind !== 'conservative') assert.ok(p.differs, `${p.id} must show a behavior/verdict difference`);
  }
  assert.ok(summary.oldKeyCollisions >= 11);
});

test('bounded enumeration: real HIDE1->SHOW1->HIDE2->SHOW2 interleaving samples on both ports', { timeout: 300000 }, () => {
  const e = enumerate('formal', 7, 24, 250000, 2);
  assert.ok(e.maxExternalDepth >= 6, `formal depth ${e.maxExternalDepth} < 6`);
  assert.equal(e.invariantFailures, 0, 'formal candidate model must not violate invariants');
  assert.ok(e.deepSamples.length >= 1, 'formal interleaved deep sample required');
  for (const d of e.deepSamples) {
    assert.ok(d.flipSeq.includes('H'), 'real HIDE flip recorded');
    assert.ok(/H.*S.*H.*S/.test(d.flipSeq), 'flip sequence must contain H,S,H,S');
    assert.ok(d.nonFlipExternal >= 2, 'at least two other external events');
    assert.ok(d.external >= 6, 'at least six external events');
  }
  const c = enumerate('custom', 7, 24, 120000, 2);
  assert.ok(c.maxExternalDepth >= 6);
  assert.equal(c.invariantFailures, 0);
  assert.ok(c.deepSamples.length >= 1, 'custom interleaved deep sample required');
  for (const d of c.deepSamples) assert.ok(/H.*S.*H.*S/.test(d.flipSeq));
});

test('bounded enumeration: lifecycle sub-model reaches micro-step depth without violations', { timeout: 300000 }, () => {
  const life = enumerate('formal', 8, 30, 120000, { keyVersion: 2, mode: 'dfs', eventMask: new Set(['TICK', 'HIDE', 'SHOW', 'DEQUEUE_HIDE', 'DEQUEUE_SHOW', 'RESTORE_STEP']) });
  assert.ok(life.maxSteps >= 20, `micro-step depth ${life.maxSteps} < 20`);
  assert.equal(life.invariantFailures, 0, 'lifecycle sub-model must not violate invariants');
  assert.ok(life.deepSamples.length >= 1, 'lifecycle interleaved sample required');
});
