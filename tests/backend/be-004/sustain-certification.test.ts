import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConfigSnapshot, GameConfig } from '@idle-fishing/contracts';
import { coreModels } from '../../../packages/game-core/src/models/index.ts';
import { cast, combatConfig, configFixture, context, draws, fault, release, risks, state, stats, twoSpeciesConfig } from './fixtures.ts';
import { invalidPack, usages } from './release-validation.ts';

const { distribution, individual, combat, capture } = coreModels;
const carp = 'species.carp';
const powReason = 'SUSTAIN_POW_UNREPRESENTABLE';
const forceReason = 'SUSTAIN_FORCE_UNREPRESENTABLE';
const refReason = 'STRENGTH_REFERENCE_UNREPRESENTABLE';
const difficultyReason = 'STRENGTH_DIFFICULTY_UNREPRESENTABLE';

function difficultyIssue(config: GameConfig, reason: string, end: 'min' | 'max', usage?: (typeof usages)[number]) {
  const issues = invalidPack(config, usage);
  const issue = issues.find(({ path, code, message, severity }) => path.startsWith('/config/species/species.carp/combat') &&
    code === 'CFG04_PHYSICAL' && severity === 'ERROR' && message.startsWith(reason + ' '));
  assert.ok(issue, JSON.stringify(issues));
  assert.match(issue.message, new RegExp('endpoint=' + end + ' '));
  return issue;
}

function sampled(config: ConfigSnapshot, top = false) {
  const snap = cast(config);
  snap.stats = stats('0');
  const ctx = context(config);
  const [candidate] = distribution(snap, ctx, state(config)).candidates;
  const u = top ? 1 - 2 ** -53 : 0;
  const fish = individual(candidate, { grade: u, weight: u, color: 0 }, 'fixture.fish', snap.startedAt, ctx);
  return { fish, snap };
}

function nearZero(): GameConfig {
  const config = configFixture();
  const species = config.species[carp];
  species.referenceG = 200;
  species.combat.sustainExponent = 537;
  species.combat.sustainN = 1;
  config.capture.forceReferenceN = 1;
  config.rods['rod.special'].control = 1;
  return config;
}

test('F01 original one-field exponent=2000 RELEASE pack is rejected', () => {
  const config = configFixture();
  config.species[carp].combat.sustainExponent = 2000;
  const issue = difficultyIssue(config, powReason, 'min');
  assert.match(issue.message, /weightG=50 .*wRef=100 .*sustainExponent=2000 .*pow=0/);
  assert.equal(config.contentHash, '79303552131d3b58f86816dd57fbef8670f980bbeaa4883ddf6b46f0718e1568');
});

test('F02 normal exponent and full weight interval reach both production endpoints', () => {
  const config = release();
  const a = sampled(config);
  const b = sampled(config, true);
  assert.deepEqual([a.fish.weightG, b.fish.weightG], [50, 199]);
  assert.equal(combat(a.fish, config).sustainN, 10);
  assert.equal(combat(b.fish, config).sustainN, 39.8);
});

test('F03 exponent zero gives constant sustain, with legal zero burst', () => {
  const raw = configFixture();
  raw.species[carp].combat.sustainExponent = raw.species[carp].combat.burstExtraN = 0;
  const config = release(raw);
  const a = sampled(config);
  const b = sampled(config, true);
  assert.deepEqual([a, b].map(({ fish }) => {
    const output = combat(fish, config);
    return [output.sustainN, output.burstExtraN];
  }), [[20, 0], [20, 0]]);
});

test('F04 combat.referenceG overrides the species reference at certification and in combat', () => {
  const raw = nearZero();
  const species = raw.species[carp];
  species.referenceG = 400;
  species.combat.referenceG = 200;
  const config = release(raw);
  assert.equal(combat(sampled(config).fish, config).sustainN, Number.MIN_VALUE);
  delete species.combat.referenceG;
  assert.match(difficultyIssue(raw, powReason, 'min').message, /wRef=400 /);
});

test('F05 pow zero rejects even when the exact result could be scaled back into binary64 range', () => {
  const raw = nearZero();
  const profile = raw.species[carp].combat;
  profile.sustainExponent = 538;
  profile.sustainN = 4;
  // The exact power is 2^-1076 and the exact product with 4 is 2^-1074.
  assert.equal(Math.pow(0.25, 538), 0);
  assert.match(difficultyIssue(raw, powReason, 'min').message, /pow=0/);
});

test('F06 a positive power multiplied by sustainN can underflow', () => {
  const raw = nearZero();
  raw.species[carp].combat.sustainN = 0.5;
  assert.equal(Math.pow(0.25, 537), Number.MIN_VALUE);
  assert.equal(Number.MIN_VALUE * 0.5, 0);
  assert.match(difficultyIssue(raw, forceReason, 'min').message, /pow=5e-324 Fs=0/);
});

test('F07 the first difficulty division can underflow while sustain is positive', () => {
  const raw = nearZero();
  raw.capture.forceReferenceN = 2;
  assert.equal(Number.MIN_VALUE / 2, 0);
  assert.match(difficultyIssue(raw, refReason, 'min').message, /Fs=5e-324 Q=0/);
});

test('F08 the second difficulty division can underflow while the first is positive', () => {
  const raw = nearZero();
  raw.rods['rod.special'].control = 2;
  assert.match(difficultyIssue(raw, difficultyReason, 'min').message, /C_max=2 .*Fs=5e-324 Q=5e-324 Ds=0/);
});

test('F09 a finite maximum-end pow can still overflow the sustain product', () => {
  const raw = configFixture();
  const species = raw.species[carp];
  species.maxWeightG = species.bands[species.bands.length - 1].maxG = 200;
  species.combat.sustainExponent = 1020;
  assert.ok(Number.isFinite(Math.pow(2, 1020)));
  assert.equal(20 * Math.pow(2, 1020), Infinity);
  assert.match(difficultyIssue(raw, forceReason, 'max').message, /Fs=Infinity/);
});

test('F10 maximum difficulty overflows although sustain and the first division remain finite', () => {
  const raw = configFixture();
  raw.capture.forceReferenceN = 1;
  raw.rods['rod.special'].control = 1.5e-307;
  assert.ok(Number.isFinite(10 / 1.5e-307));
  assert.match(difficultyIssue(raw, difficultyReason, 'max').message, /Fs=39.8 Q=39.8 Ds=Infinity/);
});

test('F11 a physically impossible fish still yields a complete plan and conserved work', () => {
  const raw = combatConfig();
  raw.species[carp].combat.referenceG = 50;
  raw.species[carp].combat.sustainExponent = 1;
  raw.rods[raw.initial.rodId].capacityN = 75;
  const config = release(raw);
  const { fish, snap } = sampled(config, true);
  const plan = capture(fish, snap, risks, config);
  assert.equal(plan.physicalPass, false);
  assert.equal(plan.successProbability, 0);
  assert.equal(plan.nodes.find(({ kind }) => kind === 'SUSTAIN')!.failure, 'LINE_PHYSICAL');
  assert.equal(plan.nodes.length, 6);
  assert.equal(plan.nodes[plan.nodes.length - 1]?.kind, 'COMPLETE');
  assert.equal(BigInt(plan.baseWork) + BigInt(plan.extraWork), BigInt(plan.totalWork));
});

test('F12 high-control unowned rods and unmounted species with zero-weight end bands are included', () => {
  const raw = nearZero();
  raw.rods['rod.special'].control = 2;
  assert.ok(!state(release()).ownedRods.includes('rod.special'));
  difficultyIssue(raw, difficultyReason, 'min');
  delete raw.rods['rod.special'];
  release(raw);

  const isolated = configFixture();
  const species = structuredClone(isolated.species[carp]);
  species.id = 'species.unmounted';
  species.bands[0].baseWeight = 0;
  isolated.species[species.id] = species;
  release(isolated);
  species.combat.sustainExponent = 2000;
  const issues = invalidPack(isolated);
  assert.ok(issues.some(({ path, code, message }) => path.startsWith('/config/species/species.unmounted/combat') &&
    code === 'CFG04_PHYSICAL' && message.startsWith(powReason + ' ')));
});

test('F13 all four ConfigApi uses enforce the same sustain and difficulty hard errors', () => {
  const raw = nearZero();
  raw.rods['rod.special'].control = 2;
  const expected = invalidPack(raw);
  for (const usage of usages) assert.deepEqual(invalidPack(raw, usage), expected);
});

test('F14 dictionary insertion order leaves complete ordering and parameter evidence stable', () => {
  const raw = twoSpeciesConfig();
  raw.species[carp].combat.sustainExponent = 2000;
  raw.species['species.tench'].combat.sustainExponent = 2020;
  const expected = invalidPack(raw);
  assert.equal(expected.filter(({ message }) => message.startsWith(powReason + ' ')).length, 2);
  raw.species = Object.fromEntries(Object.entries(raw.species).reverse());
  raw.rods = Object.fromEntries(Object.entries(raw.rods).reverse());
  assert.deepEqual(invalidPack(raw), expected);
});

test('F15 runtime nominal inputs remain unchanged when a bypassed bad pack fails at pow, sustain, or Ds', () => {
  const config = release();
  const { fish, snap } = sampled(config);
  assert.equal(fish.weightG, 50);
  assert.equal(capture(fish, snap, risks, config).physicalPass, true);
  const powder = configFixture();
  powder.species[carp].combat.sustainExponent = 2000;
  const force = nearZero();
  force.species[carp].combat.sustainN = 0.5;
  const ds = nearZero();
  ds.capture.forceReferenceN = 2;
  const inputs = [fish, snap, risks, powder, force, ds];
  const before = structuredClone(inputs);
  assert.throws(() => combat(fish, powder), fault('NUMERIC_LIMIT'));
  assert.throws(() => combat(fish, force), fault('NUMERIC_LIMIT'));
  assert.equal(combat(fish, ds).sustainN, Number.MIN_VALUE);
  assert.throws(() => capture(fish, snap, risks, ds), fault('NUMERIC_LIMIT'));
  assert.deepEqual(inputs, before);
});

test('F16 the smallest positive binary64 endpoint passes; the next power crossing zero does not', () => {
  const raw = nearZero();
  const config = release(raw);
  const { fish, snap } = sampled(config);
  assert.equal(combat(fish, config).sustainN, Number.MIN_VALUE);
  const plan = capture(fish, snap, risks, config);
  assert.equal(plan.physicalPass, true);
  assert.equal(plan.nodes.find(({ kind }) => kind === 'SUSTAIN')!.loadN, Number.MIN_VALUE);
  raw.species[carp].combat.sustainExponent = 538;
  difficultyIssue(raw, powReason, 'min');
});
