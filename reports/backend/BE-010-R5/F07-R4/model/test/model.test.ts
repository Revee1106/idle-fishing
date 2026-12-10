import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_SCENARIOS, runR3, runR4 } from '../src/scenarios.ts';
import { runMutations, runProbes, runPositives, MUTATIONS } from '../src/negative-controls.ts';
import { enumerate } from '../src/enumerator.ts';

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

test('invariant probes: one violation probe per INV-T01..T14 is detected', () => {
  const results = runProbes();
  assert.equal(results.length, 14);
  for (const r of results) assert.ok(r.detected, `${r.inv} probe must be detected`);
});

test('invariant positive triggers: every INV has a passing legal scenario', () => {
  const results = runPositives();
  assert.equal(results.length, 14);
  for (const r of results) assert.ok(r.ok, `${r.inv} positive trigger must pass`);
});

test('bounded enumeration: depth >= 6 external events, no invariant violations', { timeout: 180000 }, () => {
  const e = enumerate('formal', 7, 18, 150000);
  assert.ok(e.maxExternalDepth >= 6, `depth ${e.maxExternalDepth} < 6`);
  assert.equal(e.invariantFailures, 0, 'candidate model must not violate invariants');
  assert.ok(e.deepSample !== null, 'a >=6-deep trace with >=4 HIDE/SHOW exists');
  const c = enumerate('custom', 7, 16, 60000);
  assert.ok(c.maxExternalDepth >= 6);
  assert.equal(c.invariantFailures, 0);
});
