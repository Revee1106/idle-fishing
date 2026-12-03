import assert from 'node:assert/strict';
import type { CoreApi } from '@idle-fishing/contracts';
import { weightDraw } from '../../../packages/game-core/src/math/draw.ts';
import { randomApi } from '../../../packages/game-core/src/random/index.ts';
import { cast, combatConfig, context, emptyRng, release, seed, state, stats } from './fixtures.ts';

type Methods = Pick<CoreApi, 'effectiveStats' | 'admission' | 'castWork' | 'waitDemand' | 'distribution' |
  'waitRate' | 'individual' | 'combat' | 'capture' | 'prepareWork'>;

const expected = [
  ['wait', 'demand', '3fc14cb703c5a0a8', [4274693434,3537967658,903955578,3801795740]],
  ['species', 'species', '3fdb9014cece4e86', [4183435010,2961065740,3640557868,2204026691]],
  ['individual', 'grade', '3febca90e479c7d8', [3330277023,1627925356,2169110168,2541523903]],
  ['individual', 'weight', '3fcbe881076d0eac', [3019109012,1096135968,457001035,3316040735]],
  ['individual', 'color', '3fa0d6a24839fb00', [1158836339,3711923851,45844340,2543764368]],
  ['capture', 'strength', '3fa78641b1c00360', [2295756258,896190675,707152128,3095566778]],
  ['capture', 'hook', '3fec54d17479d94b', [3492781269,3854912088,1203231849,2378364584]],
  ['capture', 'error', '3feae117c4b5d42c', [4153584001,3615087229,523311257,3561824893]],
  ['capture', 'strengthAt', '3fcad9febb270618', [1824275197,3496702460,1533530265,3546014912]],
  ['capture', 'hookAt', '3fdc6129902d66f2', [211145792,1761879613,4018376101,3420195608]],
] as const;

export function modelChain(models: Methods, structural: (selection: ReturnType<typeof cast>['selection'],
  config: ReturnType<typeof release>) => boolean, empty = false) {
  const raw = combatConfig();
  if (empty) raw.environment['env.pond'].byDay['phase.day'].speciesWeight = 0;
  const config = release(raw);
  const player = state(config);
  const snap = cast(config);
  const ctx = context(config);
  const admission = models.admission(player, snap.selection, config);
  assert.equal(admission.allowed, true);
  assert.equal(structural(snap.selection, config), true);
  snap.requiredLineM = admission.requiredLineM;
  snap.stats = models.effectiveStats(config.attributes.initial, stats(), config.rods[snap.selection.rodId].statBonus);
  const work = models.castWork(snap, config);

  let rng = emptyRng;
  const trace: { stream: string; step: string; bits: string; words: readonly number[] }[] = [];
  function next(stream: string, step: string): number {
    const before = rng;
    const { u, state: after } = randomApi.next(before, seed, stream);
    const data = new DataView(new ArrayBuffer(8));
    data.setFloat64(0, u);
    const record = { stream, step, bits: data.getBigUint64(0).toString(16).padStart(16, '0'), words: after.streams[stream] };
    const [expectedStream, expectedStep, bits, words] = expected[trace.length];
    assert.deepEqual(record, { stream: expectedStream, step: expectedStep, bits, words });
    for (const [key, prior] of Object.entries(before.streams)) {
      if (key !== stream) assert.deepEqual(after.streams[key], prior);
    }
    trace.push(record);
    rng = after;
    return u;
  }
  const demand = models.waitDemand(next('wait', 'demand'), config);
  const dist = models.distribution(snap, ctx, player);
  const rate = models.waitRate(snap, dist, config, 1);
  assert.equal(dist.empty, empty);
  if (dist.empty || dist.activity === 0) {
    assert.equal(rate, '0');
    assert.deepEqual(Object.keys(rng.streams), ['wait']);
    return { seed, configHash: config.contentHash, rate, trace };
  }

  const choice = weightDraw(dist.candidates.map((value) => ({ id: value.populationId, weight: value.weight, value })),
    next('species', 'species'));
  assert.ok(choice);
  const fish = models.individual(choice.value, {
    grade: next('individual', 'grade'), weight: next('individual', 'weight'), color: next('individual', 'color'),
  }, 'fixture.fish', snap.startedAt, ctx);
  const physiology = models.combat(fish, config);
  const plan = models.capture(fish, snap, {
    strength: next('capture', 'strength'), hook: next('capture', 'hook'), error: next('capture', 'error'),
    strengthAt: next('capture', 'strengthAt'), hookAt: next('capture', 'hookAt'),
  }, config);
  assert.equal(trace.length, 10);
  assert.deepEqual(rng.streams, {
    wait: expected[0][3], species: expected[1][3], individual: expected[4][3], capture: expected[9][3],
  });
  assert.deepEqual(emptyRng.streams, {});
  assert.equal(fish.weightG, 169);
  assert.equal(fish.grade, 'RECORD');
  assert.equal(physiology.sustainN, 40);
  assert.equal(plan.cursor, 0);
  assert.equal(plan.physicalPass, true);
  assert.equal(BigInt(plan.baseWork) + BigInt(plan.extraWork), BigInt(plan.totalWork));
  assert.equal(player.fishing.attempt, undefined);
  assert.deepEqual(player.fish, {});
  const prepare = models.prepareWork(snap, 'SUCCESS', undefined, config);
  return { seed, configHash: config.contentHash, work, demand, rate, fish, physiology, plan, prepare, trace, finalRng: rng };
}
