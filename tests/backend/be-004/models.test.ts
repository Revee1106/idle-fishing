import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateConfig } from '../../../packages/game-config/src/index.ts';
import { weightDraw } from '../../../packages/game-core/src/math/draw.ts';
import { coreModels } from '../../../packages/game-core/src/models/index.ts';
import { rawJson, sealConfig } from '../be-001/config-fixtures.ts';
import { cast, combatConfig, configFixture, context, draws, fault, oneSampledBand, release, risks, state, twoSpeciesConfig } from './fixtures.ts';

const { distribution, individual, combat, capture, waitRate } = coreModels;
test('M04-01 selects B at the cumulative boundary and leaves base-weighted activity unchanged', () => {
  const config = release(twoSpeciesConfig());
  const snapshot = cast(config);
  const ctx = context(config);
  const facts = state(config);
  const before = structuredClone([snapshot, ctx, facts]);
  const result = distribution(snapshot, ctx, facts);
  assert.deepEqual(result.candidates.map(({ weight, probability }) => [weight, probability]), [[2, 0.4], [3, 0.6]]);
  assert.equal(weightDraw(result.candidates.map((value) => ({ id: value.populationId, weight: value.weight, value })), 0.4)?.value.speciesId, 'species.tench');
  assert.equal(result.activity, 2.5);
  assert.equal(distribution({ ...snapshot, stats: { ...snapshot.stats, luck: '0' } }, ctx, facts).activity, 2.5);
  assert.deepEqual([snapshot, ctx, facts], before);
});

test('M04-02 explicit regional bait zero takes precedence; M04-03 zero grades yield an empty pool', () => {
  const raw = twoSpeciesConfig();
  const bait = raw.baits[raw.initial.freeBaitId];
  bait.speciesPreference.byRegionSpecies[raw.initial.regionId] = { 'species.tench': 0 };
  const config = release(raw);
  assert.deepEqual(distribution(cast(config), context(config), state(config)).candidates.map(({ speciesId }) => speciesId), ['species.carp']);
  for (const b of Object.values(raw.baits)) b.weightPreference.bySpeciesGrade['species.carp'] = { TINY: 0, SMALL: 0, NORMAL: 0, LARGE: 0, GIANT: 0, RECORD: 0 };
  // Intentional bypass of the CFG02 initial ecology guard, for the model's empty path.
  const result = distribution(cast(config), { ...context(config), config: raw }, state(config));
  assert.deepEqual(result, { empty: true, activity: 0, candidates: [] });
  assert.equal(waitRate(cast(config), result, config, 1), '0');
});

test('the former RELEASE day conflict is rejected both at the entrance and under runtime fault injection', () => {
  const raw = configFixture();
  raw.environment['env.pond'].byDay['phase.day'].color.normal = 0;
  const pack = validateConfig(rawJson(sealConfig(raw)), 'RELEASE');
  assert.equal(pack.ok, false);
  assert.equal('data' in pack, false);
  assert.ok(pack.error.issues.some(({ code, path }) =>
    code === 'CFG03_NORMAL_COLOR_WEIGHT' && path === '/config/environment/env.pond/byDay/phase.day/color/normal'));
  const legal = release();
  assert.throws(() => distribution(cast(legal), { ...context(legal), config: raw }, state(legal)), fault('CONFIG_INVALID'));
});

test('M05-01 first and last U53 coordinates flow through individual', () => {
  const config = release(oneSampledBand(50, 199, 1));
  const ctx = context(config);
  const snapshot = cast(config);
  const [candidate] = distribution(snapshot, ctx, state(config)).candidates;
  const first = individual(candidate, draws, 'fixture.fish.first', snapshot.startedAt, ctx);
  const last = individual(candidate, { ...draws, weight: 1 - 2 ** -53 }, 'fixture.fish.last', snapshot.startedAt, ctx);
  assert.equal(first.weightG, 50);
  assert.equal(last.weightG, 199);
  assert.equal(JSON.parse(JSON.stringify(last)).weightG, 199);
  const original = structuredClone(first.environment);
  ctx.environment.gameMs++;
  assert.deepEqual(first.environment, original);
});

test('M06-01/M06-02/M06-05 distinguish physical, operational and theoretical outcomes', () => {
  const raw = combatConfig();
  for (const extra of [0, 15]) {
    raw.species['species.carp'].combat.errorExtraForceN.points[0].y = extra;
    const config = release(raw);
    const ctx = context(config);
    const snapshot = cast(config);
    snapshot.stats = { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' };
    const [candidate] = distribution(snapshot, ctx, state(config)).candidates;
    const fish = individual(candidate, draws, 'fixture.fish', snapshot.startedAt, ctx);
    assert.deepEqual(combat(fish, config), { sustainN: 40, burstExtraN: 30, hookDifficulty: 1, errorDifficulty: 1 });
    const plan = capture(fish, snapshot, risks, config);
    assert.equal(plan.physicalPass, true);
    assert.equal(plan.nodes.find(({ kind }) => kind === 'BURST')?.loadN, 61);
    const operation = plan.nodes.find(({ kind }) => kind === 'OPERATION');
    assert.equal(operation?.loadN, 61 + extra);
    assert.equal(operation?.failure, extra === 0 ? undefined : 'LINE_OPERATION');
    assert.equal(plan.successProbability, (1 - 0.1) * (1 - 0.2) * (extra === 0 ? 1 : 1 - 0.25));
    assert.equal(BigInt(plan.baseWork) + BigInt(plan.extraWork), BigInt(plan.totalWork));
  }
});
