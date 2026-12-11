import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_SCENARIOS, runR3, runR4 } from '../src/scenarios.ts';
import { runMutations, runProbes, runPositives, runLegalControls, MUTATIONS, PROBES } from '../src/negative-controls.ts';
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

test('invariant probes: every INV-T01..T16 is detected, PC-04/MR strengthened probes beat the legacy checker', () => {
  const results = runProbes();
  assert.equal(results.length, PROBES.length);
  for (const r of results) assert.ok(r.detected, `${r.inv} probe must be detected`);
  const covered = new Set(results.map(r => r.inv));
  for (let i = 1; i <= 16; i += 1) assert.ok(covered.has(`INV-T${String(i).padStart(2, '0')}`), `INV-T${i} must have a probe`);
  // the PC-04 double-write and migration-gate probes are NOT caught by the legacy checks
  const t08 = results.filter(r => r.inv === 'INV-T08');
  const t14 = results.filter(r => r.inv === 'INV-T14');
  assert.ok(t08.some(r => !r.legacyDetected), 'T08 double-write probe must exceed the legacy same-state comparison');
  assert.ok(t14.some(r => !r.legacyDetected), 'T14 migration-gate probes must exceed the legacy MIGRATION_FAILED check');
  // MR-P2-05: the completedAt-without-pendingReceipt controls are T01 probes the
  // legacy checker cannot see (legacy only compared receipt copies).
  const t01 = results.filter(r => r.inv === 'INV-T01');
  assert.ok(t01.length >= 2, 'T01 must include the completion-evidence negative controls');
  assert.ok(t01.some(r => !r.legacyDetected && /pending receipt/.test(r.detail)), 'T01 completedAt-without-pendingReceipt probe must be a new capability');
  // MR-P2-03: quota attribution probes extend T13.
  const t13 = results.filter(r => r.inv === 'INV-T13');
  assert.ok(t13.some(r => /report-claim transition/.test(r.detail)), 'T13 GOLD claim-linkage probe required');
  assert.ok(t13.some(r => /initiation-day quota/.test(r.detail)), 'T13 SPEED attribution probe required');
});

test('legal controls: the oracle does not falsely reject legal consumed-receipt terminals', () => {
  const results = runLegalControls();
  assert.equal(results.length, 2);
  for (const r of results) assert.ok(r.ok, `${r.id} must be accepted; violations=${r.violations.join(' | ')}`);
});

test('invariant positive triggers: every INV has a passing legal scenario', () => {
  const results = runPositives();
  assert.equal(results.length, 16);
  for (const r of results) assert.ok(r.ok, `${r.inv} positive trigger must pass`);
});

test('time/behavior boundary matrix (§5.4) passes, including cross-day/GOLD eligibility', () => {
  const results = runBoundary();
  assert.ok(results.length >= 15);
  for (const r of results) assert.ok(r.pass, `${r.id} ${r.name}: expect=${r.expect} actual=${r.actual}`);
  const ids = new Set(results.map(r => r.id));
  for (const id of ['BND-09b', 'BND-09c', 'BND-09d', 'BND-10', 'BND-11a', 'BND-11b', 'BND-11c', 'BND-12', 'BND-13a', 'BND-13b', 'BND-13c']) {
    assert.ok(ids.has(id), `${id} (cross-day/GOLD) must be covered`);
  }
});

test('PC-03/MR-P2 dedup proof: real enumerator keys separate v1 collisions; budget and coverage proofs are executable', () => {
  const { pairs, summary } = runDedupProof();
  assert.ok(pairs.length >= 15);
  for (const p of pairs) {
    assert.ok(p.oldKeyEqual, `${p.id} must reproduce the v1 collision`);
    assert.ok(p.newKeyDistinct, `${p.id} must be distinguished by the v2 key`);
    if (p.kind !== 'allowance' && p.kind !== 'conservative') assert.ok(p.differs, `${p.id} must show a behavior/verdict/coverage difference`);
  }
  assert.ok(summary.oldKeyCollisions >= 15);
  const ids = new Set(pairs.map(p => p.id));
  for (const id of ['DP-09', 'DP-10', 'DP-12', 'DP-13', 'DP-14']) assert.ok(ids.has(id), `${id} must exist`);
  const dp09 = pairs.find(p => p.id === 'DP-09')!;
  const dp10 = pairs.find(p => p.id === 'DP-10')!;
  assert.match(dp09.detail, /budget/, 'DP-09 must derive remaining-budget evidence from budgetAllows');
  assert.match(dp10.detail, /CRASH|MIGRATE/, 'DP-10 must derive offered-event evidence from candidates()');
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
