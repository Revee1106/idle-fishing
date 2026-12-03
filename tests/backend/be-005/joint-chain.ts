import assert from 'node:assert/strict';
import type { Attempt, CoreApi, RngState } from '@idle-fishing/contracts';
import { advanceEnvironment, initializeEnvironment } from '../../../packages/game-core/src/environment/index.ts';
import { weightDraw } from '../../../packages/game-core/src/math/draw.ts';
import { randomApi } from '../../../packages/game-core/src/random/index.ts';
import { actionRateMicro, completionTimeMs } from '../../../packages/game-core/src/time/index.ts';
import { cast, context, emptyRng, seed, state } from '../be-004/fixtures.ts';
import { allFlags, config, noFlags, offlineAccumulator, speciesId, terminal } from './fixtures.ts';

type Structural = typeof import('../../../packages/game-core/src/models/index.ts').hasStructuralCandidate;
type ChainCase = 'success' | 'feasibleFailure' | 'physicalFailure';

function runCase(models: CoreApi, structural: Structural, which: ChainCase) {
  const cfg = config((raw) => {
    raw.capture.strengthMaxRisk = which === 'success' ? 0 : 0.1;
    raw.capture.strengthNodeRange = [0.2, 0.2];
    raw.species[speciesId].combat.baseHookRisk = 0;
    raw.species[speciesId].combat.baseErrorRisk = 0;
    if (which === 'physicalFailure') raw.lines[raw.initial.lineId].capacityN = 21;
  });
  const player = state(cfg);
  player.xpInLevel = '90';
  player.totalXp = '90';
  const snap = cast(cfg);
  const admission = models.admission(player, snap.selection, cfg);
  assert.equal(admission.allowed, true);
  assert.equal(structural(snap.selection, cfg), true);
  snap.stats = models.effectiveStats(cfg.attributes.initial, player.allocated, cfg.rods[snap.selection.rodId].statBonus);
  snap.requiredLineM = admission.requiredLineM;
  const castWork = models.castWork(snap, cfg);

  let rng: RngState = emptyRng;
  const trace: { stream: string; u: number; words: readonly number[] }[] = [];
  function next(stream: string) {
    const draw = randomApi.next(rng, seed, stream);
    rng = draw.state;
    trace.push({ stream, u: draw.u, words: rng.streams[stream] });
    return draw.u;
  }
  const anchor = cfg.world.anchorRealMs;
  const environment = initializeEnvironment([cfg], emptyRng, seed, anchor);
  const castEnd = completionTimeMs('0', castWork, anchor, actionRateMicro(1));
  assert.ok(castEnd !== null);
  const waitStarts = Math.max(castEnd, anchor + cfg.timing.cast.minRealMs);
  const atWaitOpen = advanceEnvironment([cfg], environment, seed, waitStarts, 100);
  assert.equal(atWaitOpen.reachedTarget, true);
  const waitContext = context(cfg, cfg.initial.regionId, atWaitOpen.state);
  const demand = models.waitDemand(next('wait'), cfg);
  const atOpen = models.distribution(snap, waitContext, player);
  assert.ok(!atOpen.empty && atOpen.activity > 0);
  const rate = models.waitRate(snap, atOpen, cfg, 1);
  const waitEnd = completionTimeMs('0', demand, waitStarts, BigInt(rate));
  assert.ok(waitEnd !== null);
  const biteAt = Math.max(waitEnd, waitStarts + cfg.timing.wait.minRealMs);
  const atBite = advanceEnvironment([cfg], atWaitOpen.state, seed, biteAt, 100);
  assert.equal(atBite.reachedTarget, true);
  const ctx = context(cfg, cfg.initial.regionId, atBite.state);
  const distribution = models.distribution(snap, ctx, player);
  assert.deepEqual(distribution, atOpen);
  assert.deepEqual(ctx.regionModifiers, waitContext.regionModifiers);
  const draw = weightDraw(distribution.candidates.map((value) => ({ id: value.populationId, weight: value.weight, value })), next('species'));
  assert.ok(draw);
  const fish = models.individual(draw.value, { grade: next('individual'), weight: next('individual'), color: next('individual') },
    'fixture.joint-fish', biteAt, ctx);
  assert.equal(fish.weightG, 169);
  assert.equal(fish.colorId, 'gold');
  const physiology = models.combat(fish, cfg);
  const plan = models.capture(fish, snap, {
    strength: next('capture'), hook: next('capture'), error: next('capture'), strengthAt: next('capture'), hookAt: next('capture'),
  }, cfg);
  const finalRng = structuredClone(rng);
  assert.deepEqual(trace.map(({ stream }) => stream), [
    'wait', 'species', 'individual', 'individual', 'individual', 'capture', 'capture', 'capture', 'capture', 'capture',
  ]);

  // The test supplies terminal facts at the exact planned node, just as the
  // future FSM boundary must do. No transaction is applied.
  const firstFailure = plan.nodes.find(({ failure }) => failure !== undefined);
  const outcome = firstFailure ? 'FAILURE' : 'SUCCESS';
  const terminalWork = firstFailure?.work ?? plan.totalWork;
  const elapsed = completionTimeMs('0', terminalWork, biteAt, actionRateMicro(1));
  assert.ok(elapsed !== null);
  const facts: Attempt = {
    ...terminal(cfg, fish, outcome), cast: snap, activeElapsedMs: elapsed - anchor,
    fight: { ...plan, cursor: firstFailure ? plan.nodes.indexOf(firstFailure) + 1 : plan.nodes.length },
    failure: firstFailure?.failure,
    work: { done: terminalWork, required: plan.totalWork, activeMs: elapsed - biteAt, emptyMs: 0 },
  };
  const before = structuredClone({ player, facts });
  const prepare = models.prepareWork(snap, outcome, facts.failure, cfg);
  const normalXp = models.xpNormal(fish, cfg);
  const xp = models.xpSettlement(facts, outcome === 'SUCCESS' ? allFlags : noFlags, undefined, player.claims, cfg);
  const growth = models.grantXp(player, xp.total, cfg);
  const currentPricing = config((raw) => {
    raw.version.configVersion = 'cfg.v0.3.1';
    raw.species[speciesId].price.baseGold = '60';
  });
  const price = models.salePrice(fish, currentPricing);
  const reset = models.resetCost(player.paidResets, cfg);
  const replenish = models.replenishQuote('5000', '2000', '0', '20', cfg.inventory.maxBatch, '200');
  const offline = models.offlineGold(offlineAccumulator(), cfg);
  assert.deepEqual({ player, facts }, before);
  assert.deepEqual(rng, finalRng);
  assert.deepEqual(emptyRng.streams, {});
  assert.deepEqual({ price, reset, replenish, offline }, {
    price: '468', reset: '1000', replenish: { quantity: '150', cost: '3000' }, offline: { eligible: '3500', reward: '1000' },
  });
  assert.equal(normalXp, '260');
  if (which === 'success') {
    assert.equal(outcome, 'SUCCESS');
    assert.equal(plan.physicalPass, true);
    assert.equal(xp.total, '327');
    assert.equal(growth.levels, '2');
    assert.equal(growth.xpInLevel, '117');
  } else {
    assert.equal(firstFailure?.failure, 'STRENGTH');
    assert.equal(plan.physicalPass, which === 'feasibleFailure');
    assert.equal(xp.total, which === 'feasibleFailure' ? '9' : '0');
    assert.deepEqual(xp.newClaimKeys, []);
    if (which === 'physicalFailure') {
      assert.ok(plan.nodes.some(({ kind, failure }) => kind === 'SUSTAIN' && failure === 'LINE_PHYSICAL'));
    }
  }
  return { which, configHash: cfg.contentHash, pricingHash: currentPricing.contentHash, seed, admission, castWork,
    wait: { demand, rate, waitStarts, waitEnd, biteAt }, distribution, fish, physiology, plan, facts, prepare,
    normalXp, xp, growth, price, reset, replenish, offline, trace, finalRng };
}

export function jointChain(models: CoreApi, structural: Structural) {
  assert.equal(Object.keys(models).length, 17);
  return (['success', 'feasibleFailure', 'physicalFailure'] as const).map((which) => runCase(models, structural, which));
}
