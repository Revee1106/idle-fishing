import assert from 'node:assert/strict';
import { makeConfig, rawJson, sealConfig } from '../../../../../../tests/backend/be-001/config-fixtures.ts';
import { configApi, validateConfig, validateGameConfigShape } from '../../../../../../packages/game-config/src/index.ts';
import { ratio } from '../../../../../../packages/game-core/src/math/numeric.ts';
import { actionRateMicro, workFromMs } from '../../../../../../packages/game-core/src/time/work.ts';
import { maxFightBaseMsA } from '../../B-D02/evidence/proto-fight.ts';
import { assess, currentQuantize, observed, save, upstream } from './shadow.mjs';

const rows = [];
assert.equal(configApi.validate, validateConfig);
function check(id, edit, expected, inspect = () => ({})) {
  const c = makeConfig({ experiment: false });
  edit(c);
  const pack = expected === 'schema' ? { ...sealConfig(makeConfig({ experiment: false })), config: c } : sealConfig(c);
  const shape = validateGameConfigShape(c, '/config');
  const validation = configApi.validate(rawJson(pack), 'RELEASE');
  const issues = validation.ok ? validation.data.issues : validation.error.issues;
  const errors = issues.filter(i => i.severity === 'ERROR');
  assert.equal(validation.ok, expected === 'ok', id + ' ' + JSON.stringify(errors));
  if (expected === 'schema') assert.ok(shape.length > 0, id);
  else assert.equal(shape.length, 0, id);
  if (Array.isArray(expected)) {
    assert.deepEqual(errors.map(i => [i.code, i.path]), [expected], id);
  }
  rows.push({ id, hash: c.contentHash, shape, ok: validation.ok, issues, ...inspect(c) });
}
const large = 1e12;
const rods = c => Object.values(c.rods);
const carp = c => c.species['species.carp'];
function widen(c, stage) {
  Object.assign(c.timing[stage], { minWorkMs: 0, maxWorkMs: large, maxActiveMs: large });
}
function probe(c, stage, base, expectedCore, expectedReason) {
  const bounds = c.timing[stage];
  const clamped = Math.max(bounds.minWorkMs, Math.min(bounds.maxWorkMs, base));
  const runtime = observed(() => workFromMs(clamped));
  const previous = currentQuantize(base, bounds);
  const proposed = assess(upstream.maxCastBaseBound(base), bounds);
  assert.equal(runtime, expectedCore);
  assert.equal(proposed.reason, expectedReason);
  return { stage, base, bounds, clamped, previous, proposed, runtime };
}
check('control', () => {}, 'ok');
for (const stage of ['cast', 'prepare', 'fight']) {
  check(stage + '-unsafe', c => {
    widen(c, stage);
    if (stage === 'cast') {
      c.attributes.castAgility.maxEffect = 0;
      for (const rod of rods(c)) Object.assign(rod, { castBaseMs: large, castMsPerM: 0 });
    } else if (stage === 'prepare') {
      c.attributes.prepareAgility.maxEffect = 0;
      c.timing.prepareMs.SUCCESS = large;
    } else {
      c.attributes.reelAgility.maxEffect = c.attributes.fightStrength.maxEffect = 0;
      for (const pt of carp(c).combat.fightBaseMs.points) pt.y = large - 6000;
    }
  }, 'ok', c => {
    const base = stage === 'cast' ? rods(c)[0].castBaseMs :
      stage === 'prepare' ? c.timing.prepareMs.SUCCESS : maxFightBaseMsA(c);
    assert.equal(base, large);
    return probe(c, stage, base, 'NUMERIC_LIMIT', 'unquantizable');
  });
}
for (const stage of ['cast', 'prepare']) {
  check(stage + '-tiny-raw', c => {
    if (stage === 'cast') rods(c)[0].castBaseMs = 4e-7;
    else c.timing.prepareMs.SUCCESS = 4e-7;
  }, 'schema');
  check(stage + '-tiny-derived', c => {
    const channel = c.attributes[stage + 'Agility'];
    Object.assign(channel, { k: 1, maxEffect: 0.9999999 });
    c.attributes.initial.agility = '1000000000000';
    c.timing[stage].minWorkMs = 0;
    if (stage === 'cast') {
      for (const rod of rods(c)) Object.assign(rod, { castBaseMs: 1, castMsPerM: 0 });
    } else {
      for (const key of Object.keys(c.timing.prepareMs)) c.timing.prepareMs[key] = 1;
    }
  }, 'ok', c => {
    const channel = c.attributes[stage + 'Agility'];
    const rod = c.rods[c.initial.rodId];
    const agility = BigInt(c.attributes.initial.agility) + BigInt(rod.statBonus.agility);
    const raw = stage === 'cast' ? rod.castBaseMs : c.timing.prepareMs.SUCCESS;
    const derived = raw * (1 - channel.maxEffect * ratio(String(agility), channel.k));
    assert.ok(derived > 0 && derived < .5e-6);
    assert.equal(currentQuantize(derived, c.timing[stage]), 0n);
    return { staticUpper: raw, doc16FormulaProbe: probe(c, stage, derived, '1', 'ok') };
  });
}
check('fight-tiny-curve', c => {
  c.timing.fight.minWorkMs = 0;
  for (const pt of carp(c).combat.fightBaseMs.points) pt.y = 4e-7;
}, 'ok', c => {
  const upper = maxFightBaseMsA(c);
  assert.ok(upper >= 6000);
  return { curve: 4e-7, basicFloor: 1, upper };
});
check('finite-clamp', c => {
  c.attributes.reelAgility.maxEffect = 0;
  c.timing.reelBaseMps = 1e-301;
}, 'ok', c => {
  const base = maxFightBaseMsA(c);
  assert.ok(Number.isFinite(base) && !Number.isFinite(base * 1e6));
  return probe(c, 'fight', base, '60000000000', 'ok');
});
for (const stage of ['cast', 'wait', 'fight', 'prepare']) {
  check(stage + '-duration-order', c => {
    c.timing[stage].minRealMs = c.timing[stage].maxActiveMs + 1;
  }, ['CFG04_DURATION_ORDER', '/config/timing/' + stage + '/minRealMs']);
}
for (const [name, slope, expected] of [
  ['equal', 0, 'ok'], ['plus-micro', 1e-6/3, ['CFG04_STAGE_WORK', '/config/timing/cast']]
]) {
  check('limit-' + name, c => {
    c.timing.cast.maxActiveMs = 1000;
    for (const r of rods(c)) Object.assign(r, { castBaseMs: 1000, castMsPerM: slope });
  }, expected, c => probe(c, 'cast', 1000 + slope*3,
    slope ? '1000000001' : '1000000000', slope ? 'over-time' : 'ok'));
}
check('fractional-bound', c => { c.timing.fight.minWorkMs = 4e-7; }, 'schema');
check('unsafe-bound', c => { c.timing.prepare.maxActiveMs = 2**53; }, 'schema');
check('large-active-budget', c => { c.timing.cast.maxActiveMs = Number.MAX_SAFE_INTEGER; }, 'ok',
  c => ({ limit: BigInt(c.timing.cast.maxActiveMs) * 1000000n }));
check('cap-domain', c => { c.timing.maxRateMicro = '7'; }, ['CFG04_RATE', '/config/timing/maxRateMicro']);
check('ad-speed-unsafe', c => { c.ads.speedMultiplier = 1e10; }, 'ok', c => {
  const runtime = observed(() => actionRateMicro(c.ads.speedMultiplier, c.timing.maxRateMicro));
  assert.equal(runtime, 'NUMERIC_LIMIT');
  return { multiplier: c.ads.speedMultiplier, cap: c.timing.maxRateMicro, runtime };
});
function replacement(c, ms) {
  c.rewards['reward.event'] = { id: 'reward.event', items: [{ type: 'GOLD', amount: '1' }] };
  c.events['event.replace'] = { id: 'event.replace', category: 'REPLACEMENT', trigger: 'BEFORE_DRAW',
    eligibility: { type: 'ALL', children: [] }, chance: 0.5, rewardId: 'reward.event',
    claimKey: 'claim.replace', recoveryMs: ms };
  // Personal replacements use their own trigger, outside region.environment eventIds.
}
check('recovery-exact-integer', c => {
  widen(c, 'fight');
  replacement(c, large);
}, 'ok', c => {
  const ms = c.events['event.replace'].recoveryMs;
  const scaled = BigInt(ms) * 1000000n;
  assert.equal(scaled, 10n**18n);
  assert.equal(observed(() => workFromMs(ms)), 'NUMERIC_LIMIT');
  return { recoveryMs: ms, doc18Work: scaled, hypotheticalNumberPath: 'NUMERIC_LIMIT' };
});
check('recovery-over-time', c => {
  widen(c, 'fight');
  c.timing.fight.maxActiveMs = large-1;
  replacement(c, large);
}, ['CFG04_RECOVERY_WORK', '/config/events/event.replace/recoveryMs']);
for (const dead of [false, true]) {
  check(dead ? 'permanently-ineligible' : 'physical-failure', c => {
    c.timing.fight.maxWorkMs = 200000;
    const heavy = structuredClone(carp(c));
    heavy.id = 'species.heavy';
    heavy.combat.sustainN = 10000;
    for (const pt of heavy.combat.fightBaseMs.points) pt.y = 500000;
    c.species[heavy.id] = heavy;
    const p = structuredClone(Object.values(c.populations)[0]);
    Object.assign(p, { id: 'population.heavy', speciesId: heavy.id });
    if (dead) p.eligibility = { type: 'NOT', child: { type: 'ALL', children: [] } };
    c.populations[p.id] = p;
  }, 'ok', c => {
    const base = maxFightBaseMsA(c);
    assert.equal(base, dead ? 26000 : 506000);
    return { fullBound: probe(c, 'fight', base, dead ? '26000000000' : '200000000000',
      dead ? 'ok' : 'over-time') };
  });
}
save('config-out.json', rows);
console.log(rows.length + ' RELEASE ConfigApi vectors passed');
