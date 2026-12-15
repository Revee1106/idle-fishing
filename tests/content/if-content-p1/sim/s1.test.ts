import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadPack } from '../../../../apps/simulator/if-content-p1/fixed.ts';
import { parseArguments } from '../../../../apps/simulator/if-content-p1/run.ts';
import { VirtualClock, SimIdentity } from '../../../../apps/simulator/if-content-p1/runtime.ts';
import { nextAllocation } from '../../../../apps/simulator/if-content-p1/opening.ts';

test('fixed bytes are accepted by SIMULATOR and rejected for RELEASE', () => {
  const pack = loadPack();
  assert.equal(pack.fingerprints.length, 7);
  assert.equal(pack.resolver.current(), pack.config);
  assert.equal(pack.releaseRegistration.ok, false);
});

test('virtual clock and identity start from an independent deterministic domain', () => {
  const a = new VirtualClock();
  const b = new VirtualClock();
  a.advance(37);
  assert.equal(a.wallNowMs(), 37);
  assert.equal(a.monotonicNowMs(), 37);
  assert.equal(b.wallNowMs(), 0);
  assert.throws(() => a.advance(-1));
  const x = new SimIdentity(89);
  const y = new SimIdentity(89);
  assert.equal(x.seed32(), 89);
  assert.equal(x.newId(), y.newId());
  assert.equal(x.newId(), 's1.id.2');
  assert.equal(y.newId(), 's1.id.2');
});

test('CLI rejects unapproved seed and traversal or reused flag syntax', () => {
  const args = ['--suite', 'm01', '--seed', '89', '--run-id', 'sample'];
  assert.deepEqual(parseArguments(args), { suite: 'm01', seed: 89, runId: 'sample' });
  assert.throws(() => parseArguments(args.map((word) => word === '89' ? '7' : word)));
  assert.throws(() => parseArguments(args.map((word) => word === 'sample' ? '../other' : word)));
});

test('balanced allocation resumes the fixed rotation from public allocated points', () => {
  assert.deepEqual(nextAllocation('3', {
    strength: '1', skill: '1', agility: '0', perception: '0', luck: '0',
  }), { strength: '0', skill: '0', agility: '1', perception: '1', luck: '1' });
});
