import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConfigSnapshot, FightPlan, GameConfig } from '@idle-fishing/contracts';
import { validateConfig } from '../../../packages/game-config/src/index.ts';
import { coreModels } from '../../../packages/game-core/src/models/index.ts';
import { rawJson, sealConfig } from '../be-001/config-fixtures.ts';
import { cast, combatConfig, configFixture, context, draws, fault, release, risks, state, stats } from './fixtures.ts';

const { distribution, individual, combat, capture } = coreModels;
function scenario(config: ConfigSnapshot, maximumNormal = false) {
  const snap = cast(config);
  snap.stats = stats('0');
  const ctx = context(config);
  const [candidate] = distribution(snap, ctx, state(config)).candidates;
  const selected = maximumNormal ? { ...candidate, grades: candidate.grades.filter(({ grade }) => grade === 'NORMAL') } : candidate;
  const fish = individual(selected, maximumNormal ? { ...draws, weight: 1 - 2 ** -53 } : draws,
    'fixture.fish.capture', snap.startedAt, ctx);
  return { config, snap, fish };
}
function at(plan: FightPlan, kind: FightPlan['nodes'][number]['kind']) {
  return plan.nodes.find((node) => node.kind === kind);
}

test('M06-03 sustain overload is ROD_PHYSICAL and preserves all subsequent nodes', () => {
  const raw = combatConfig();
  raw.species['species.carp'].combat.sustainExponent = 1;
  raw.species['species.carp'].combat.referenceG = 50;
  raw.rods[raw.initial.rodId].capacityN = 75;
  raw.lines[raw.initial.lineId].capacityN = 100;
  const { config, fish, snap } = scenario(release(raw), true);
  const plan = capture(fish, snap, risks, config);
  assert.equal(at(plan, 'SUSTAIN')?.loadN, 80);
  assert.equal(at(plan, 'SUSTAIN')?.failure, 'ROD_PHYSICAL');
  assert.equal(plan.physicalPass, false);
  assert.equal(plan.successProbability, 0);
  assert.equal(plan.nodes.length, 6);
  assert.equal(at(plan, 'COMPLETE')?.work, plan.totalWork);
});

test('M06-04, M06-06 and M06-07 preserve the tie rule, earlier random failures, and the mandatory burst', () => {
  const raw = combatConfig();
  const profile = raw.species['species.carp'].combat;
  profile.burstExtraN = 45;
  profile.burstExponent = 1;
  profile.fightBaseMs = { points: [{ x: 50, y: 0 }] };
  raw.lines[raw.initial.lineId].capacityN = 80;
  raw.lines[raw.initial.lineId].burstBuffer = 0;
  raw.positions[raw.initial.positionId].distanceM = 0;
  raw.positions[raw.initial.positionId].depthM = 0;
  raw.timing.reelOperationMs = 100;
  raw.timing.fight.minWorkMs = 0;
  raw.attributes.reelAgility.maxEffect = 0;
  raw.capture.sustainProgress = 0;
  raw.capture.burstProgress = 0.4;
  raw.capture.hookNodeRange = [0.2, 0.2];
  raw.capture.strengthNodeRange = [0.3, 0.3];
  const { config, fish, snap } = scenario(release(raw), true);
  snap.requiredLineM = 0;
  const original = structuredClone([fish, snap, config, risks]);
  const plan = capture(fish, snap, risks, config);
  assert.equal(plan.cursor, 0);
  assert.equal(plan.totalWork, '100000000');
  assert.equal(plan.baseWork, '100000000');
  assert.equal(plan.extraWork, '0');
  assert.deepEqual(plan.nodes.map(({ kind, work }) => [kind, work]), [
    ['SUSTAIN', '0'], ['HOOK', '20000000'], ['STRENGTH', '30000000'],
    ['BURST', '40000000'], ['OPERATION', '40000000'], ['COMPLETE', '100000000'],
  ]);
  assert.equal(at(plan, 'BURST')?.loadN, 85);
  assert.equal(at(plan, 'BURST')?.failure, 'LINE_PHYSICAL');
  assert.equal(at(plan, 'OPERATION')?.failure, 'LINE_OPERATION');
  assert.deepEqual([fish, snap, config, risks], original);
  const savedPlan = structuredClone(plan);
  snap.stats.strength = '1000000';
  fish.environment.activeEvents.push('fixture.invalid');
  assert.deepEqual(plan, savedPlan);
});

test('load equality passes each physical check; lower rod and equal caps choose the correct operation failure', () => {
  const raw = combatConfig();
  const profile = raw.species['species.carp'].combat;
  profile.errorExtraForceN.points[0].y = 15;
  for (const [rod, line, failure] of [[61, 61, 'LINE_OPERATION'], [61, 70, 'ROD_OPERATION']] as const) {
    raw.rods[raw.initial.rodId].capacityN = rod;
    raw.lines[raw.initial.lineId].capacityN = line;
    const { config, fish, snap } = scenario(release(raw));
    const plan = capture(fish, snap, risks, config);
    assert.equal(plan.physicalPass, true);
    assert.equal(at(plan, 'BURST')?.failure, undefined);
    assert.equal(at(plan, 'OPERATION')?.failure, failure);
    assert.equal(at(plan, 'OPERATION')?.loadN, 76);
  }
});

test('capture keeps five draws and orders every kind when all nodes share zero work', () => {
  const raw = combatConfig();
  raw.timing.fight.minWorkMs = raw.timing.fight.maxWorkMs = 0;
  raw.capture.sustainProgress = raw.capture.burstProgress = 0;
  raw.capture.strengthNodeRange = [0, 0];
  raw.capture.hookNodeRange = [0, 0];
  const { config, fish, snap } = scenario(release(raw));
  const plan = capture(fish, snap, risks, config);
  assert.equal(plan.totalWork, '0');
  assert.deepEqual(plan.nodes.map(({ kind, work }) => [kind, work]),
    ['SUSTAIN', 'BURST', 'OPERATION', 'STRENGTH', 'HOOK', 'COMPLETE'].map((kind) => [kind, '0']));
  for (const key of Object.keys(risks)) {
    const noRisks = { strength: 0.9, hook: 0.9, error: 0.9, strengthAt: 0, hookAt: 0 };
    assert.throws(() => capture(fish, snap, { ...noRisks, [key]: 1 }, config), fault('INVALID_ARGUMENT'));
  }
});

test('D02/D06 reject unsafe work via RELEASE and preserve allowed clamping before initial quantization', () => {
  const raw = combatConfig();
  raw.timing.fight.maxWorkMs = 60_000;
  raw.timing.reelBaseMps = 1e-301;
  const { config, fish, snap } = scenario(release(raw));
  const plan = capture(fish, snap, risks, config);
  assert.equal(plan.totalWork, '60000000000');
  assert.equal(BigInt(plan.baseWork) + BigInt(plan.extraWork), BigInt(plan.totalWork));
  assert.equal(plan.extraWork, '0');

  raw.timing.reelBaseMps = 1e-309;
  const result = validateConfig(rawJson(sealConfig(raw)), 'RELEASE');
  assert.equal(result.ok, false);
  assert.ok(result.error.issues.some(({ path, message }) => path === '/config/timing/fight' && message.includes('uncertified')));
  assert.throws(() => capture(fish, snap, risks, raw), fault('NUMERIC_LIMIT'));
});

test('D02 real RELEASE counts the curve of an eligible fish that is physically impossible at the heavy end', () => {
  const raw = combatConfig();
  const profile = raw.species['species.carp'].combat;
  profile.sustainExponent = 1;
  profile.referenceG = 50;
  raw.rods[raw.initial.rodId].capacityN = 75;
  raw.timing.fight.maxActiveMs = 60_000;
  raw.timing.fight.maxWorkMs = 60_001;
  profile.fightBaseMs = { points: [{ x: 50, y: 0 }, { x: 100, y: 60_001 }] };
  const result = validateConfig(rawJson(sealConfig(raw)), 'RELEASE');
  assert.equal(result.ok, false);
  assert.ok(result.error.issues.some(({ path, code, message }) =>
    path === '/config/timing/fight' && code === 'CFG04_STAGE_WORK' && message.includes('over-time')));
  raw.timing.fight.maxWorkMs = 60_000;
  const { config, fish, snap } = scenario(release(raw), true);
  const plan = capture(fish, snap, risks, config);
  assert.equal(plan.totalWork, '60000000000');
  assert.equal(plan.physicalPass, false);
  assert.ok(BigInt(plan.extraWork) > 0n);
});

test('D06 quantization at adjacent binary64 work magnitudes and conserved BigInt components', () => {
  const raw = combatConfig();
  raw.attributes.fightStrength.maxEffect = raw.attributes.reelAgility.maxEffect = 0;
  raw.timing.reelOperationMs = 1;
  raw.timing.reelBaseMps = 5000;
  raw.timing.fight.maxActiveMs = 9_007_199_255;
  raw.timing.fight.maxWorkMs = 9_007_199_255;
  const data = new DataView(new ArrayBuffer(8));
  data.setBigUint64(0, 0x4200c6f7a0b5ed8cn);
  const safe = data.getFloat64(0);
  data.setBigUint64(0, 0x4200c6f7a0b5ed8dn);
  const unsafe = data.getFloat64(0);
  assert.ok(Number.isSafeInteger(Math.round(safe * 1e6)));
  assert.ok(!Number.isSafeInteger(Math.round(unsafe * 1e6)));
  const profile = raw.species['species.carp'].combat;
  profile.fightBaseMs = { points: [{ x: 50, y: safe - 2 }] };
  const { config, fish, snap } = scenario(release(raw));
  const plan = capture(fish, snap, risks, config);
  assert.equal(plan.totalWork, String(Math.round(safe * 1e6)));
  assert.equal(plan.baseWork, '2000000');
  assert.equal(BigInt(plan.baseWork) + BigInt(plan.extraWork), BigInt(plan.totalWork));
  profile.fightBaseMs.points[0].y = unsafe - 2;
  const result = validateConfig(rawJson(sealConfig(raw)), 'RELEASE');
  assert.equal(result.ok, false);
  assert.ok(result.error.issues.some(({ path, message }) => path === '/config/timing/fight' && message.includes('unquantizable')));
  assert.throws(() => capture(fish, snap, risks, raw), fault('NUMERIC_LIMIT'));
});

test('fault-injected nonfinite load and mismatched locked fish are rejected', () => {
  const { config, fish, snap } = scenario(release(configFixture()));
  const raw: GameConfig = configFixture();
  raw.species['species.carp'].combat.referenceG = 1;
  raw.species['species.carp'].combat.sustainExponent = 1000;
  assert.throws(() => capture(fish, snap, risks, raw), fault('NUMERIC_LIMIT'));
  assert.throws(() => capture({ ...fish, grade: 'NORMAL' }, snap, risks, config), fault('CONFIG_INVALID'));
});

test('the former RELEASE exponent conflict rejects before sampling and under explicit runtime fault injection', () => {
  const raw = configFixture();
  raw.species['species.carp'].combat.sustainExponent = 2000;
  const result = validateConfig(rawJson(sealConfig(raw)), 'RELEASE');
  assert.equal(result.ok, false);
  assert.equal('data' in result, false);
  assert.ok(result.error.issues.some(({ path, code, message }) => path === '/config/species/species.carp/combat/sustainExponent' &&
    code === 'CFG04_PHYSICAL' && message.startsWith('SUSTAIN_POW_UNREPRESENTABLE ')));
  const { config, fish, snap } = scenario(release());
  assert.equal(fish.weightG, 50);
  assert.equal(capture(fish, snap, risks, config).physicalPass, true);
  assert.throws(() => combat(fish, raw), { ...fault('NUMERIC_LIMIT'), message: 'sustain power underflows binary64' });
  assert.throws(() => capture(fish, snap, risks, raw), fault('NUMERIC_LIMIT'));
});

test('node fraction uses the zero and upper endpoints and a BigInt floor on quantized millionths', () => {
  const raw = combatConfig();
  raw.capture.sustainProgress = 1 / 3;
  raw.capture.burstProgress = 1;
  raw.capture.hookNodeRange = raw.capture.strengthNodeRange = [0, 1];
  const { config, fish, snap } = scenario(release(raw));
  const plan = capture(fish, snap, { ...risks, hookAt: 1 - 2 ** -53 }, config);
  assert.equal(at(plan, 'STRENGTH')?.work, '0');
  assert.equal(at(plan, 'SUSTAIN')?.work, (BigInt(plan.totalWork) * 333333n / 1000000n).toString());
  assert.equal(at(plan, 'HOOK')?.work, plan.totalWork);
  assert.deepEqual(plan.nodes.filter(({ work }) => work === plan.totalWork).map(({ kind }) => kind),
    ['BURST', 'OPERATION', 'HOOK', 'COMPLETE']);
});
