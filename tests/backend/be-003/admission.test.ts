import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { EventDef } from '@idle-fishing/contracts';
import { admission, hasStructuralCandidate } from '../../../packages/game-core/src/models/index.ts';
import { configFixture, fault, release, selection, state, stats } from './fixtures.ts';

test('M02-01 enabled visible position and exact geometry pass through a real RELEASE snapshot', () => {
  const cfg = release(), player = state(cfg), pick = selection(cfg);
  const initial = structuredClone([player, pick]);
  assert.deepEqual(admission(player, pick, cfg), { allowed: true, reasons: [], requiredLineM: 5, effectiveLineM: 5 });
  assert.equal(hasStructuralCandidate(pick, cfg), true);
  assert.deepEqual([player, pick], initial);
});

test('M02-02 line reserve and M02-03 ordered rod limits ignore allocated attributes', () => {
  const cfg = configFixture(), player = state(cfg), pick = selection(cfg);
  cfg.admission.lineReserve = 0.1;
  player.allocated = stats('999999999999999999999');
  const before = structuredClone([cfg, player, pick]);
  assert.deepEqual(admission(player, pick, cfg), { allowed: false, reasons: ['LINE_TOO_SHORT'], requiredLineM: 5, effectiveLineM: 4.5 });
  assert.deepEqual([cfg, player, pick], before);
  cfg.positions[pick.positionId].distanceM = 3.0001;
  cfg.positions[pick.positionId].depthM = 4.0001;
  assert.deepEqual(admission(player, pick, cfg).reasons, ['CAST_TOO_FAR', 'DEPTH_TOO_DEEP', 'LINE_TOO_SHORT']);
});

test('M02-04 permanent tackle, automatically owned free bait, and consumable unlocks are distinct', () => {
  const cfg = configFixture(), player = state(cfg), pick = selection(cfg);
  const reusable = { ...pick, baitId: 'bait.reusable' }, consumable = { ...pick, baitId: 'bait.consumable' };
  assert.deepEqual(admission(player, reusable, cfg).reasons, ['NOT_OWNED']);
  player.ownedReusableBaits.push(reusable.baitId);
  assert.equal(admission(player, reusable, cfg).allowed, true);
  assert.equal(admission(player, pick, cfg).allowed, true);
  assert.equal(admission(player, consumable, cfg).allowed, true);
  cfg.baits[consumable.baitId].useCondition = { type: 'LEVEL', min: '2' };
  assert.deepEqual(admission(player, consumable, cfg).reasons, ['LOCKED']);
  cfg.positions[pick.positionId].hidden = true;
  player.unlockedRegions.length = 0;
  assert.deepEqual(admission(player, pick, cfg).reasons, ['LOCKED']);
  player.unlockedRegions.push(pick.regionId);
  assert.deepEqual(admission(player, pick, cfg).reasons, ['LOCKED']);
  player.discoveredPositions.push(pick.positionId);
  assert.equal(admission(player, pick, cfg).allowed, true);
});

test('missing references, disabled and wrong-region positions, and all determinable failures stay ordered', () => {
  const cfg = configFixture(), player = state(cfg), pick = selection(cfg);
  const impossible = { regionId: 'missing', positionId: 'missing', rodId: 'missing', lineId: 'missing', baitId: 'missing' };
  assert.deepEqual(admission(player, impossible, cfg), { allowed: false, reasons: ['NOT_FOUND'], requiredLineM: 0, effectiveLineM: 0 });
  const position = cfg.positions[pick.positionId];
  position.enabled = false;
  position.regionId = 'region.other';
  position.hidden = true;
  position.distanceM = 6;
  position.depthM = 7;
  player.ownedRods.length = 0;
  player.ownedLines.length = 0;
  cfg.rods[pick.rodId].useCondition = { type: 'ANY', children: [] };
  const expected = ['INVALID_SELECTION', 'LOCKED', 'NOT_OWNED', 'CAST_TOO_FAR', 'DEPTH_TOO_DEEP', 'LINE_TOO_SHORT'];
  const before = structuredClone([cfg, player, pick]);
  assert.deepEqual(admission(player, pick, cfg).reasons, expected);
  assert.deepEqual([cfg, player, pick], before);
});

test('admission exposes geometry overflow and invalid inputs as typed faults', () => {
  const cfg = configFixture(), player = state(cfg), pick = selection(cfg);
  cfg.positions[pick.positionId].distanceM = 1e200;
  assert.equal(admission(player, pick, cfg).requiredLineM, 1e200);
  cfg.positions[pick.positionId].distanceM = Number.MAX_VALUE;
  cfg.positions[pick.positionId].depthM = Number.MAX_VALUE;
  assert.throws(() => admission(player, pick, cfg), fault('NUMERIC_LIMIT'));
  cfg.positions[pick.positionId].depthM = -1;
  assert.throws(() => admission(player, pick, cfg), fault('CONFIG_INVALID'));
});

test('structural bait precedence and grade overrides retain explicitly present zero', () => {
  const cfg = configFixture(), pick = selection(cfg);
  const pref = cfg.baits[pick.baitId].speciesPreference;
  const carp = cfg.species['species.carp'];
  pref.byDiet[carp.diet] = 0;
  assert.equal(hasStructuralCandidate(pick, cfg), false);
  pref.bySpecies[carp.id] = 1;
  assert.equal(hasStructuralCandidate(pick, cfg), true);
  pref.byRegionSpecies[pick.regionId] = { [carp.id]: 0 };
  assert.equal(hasStructuralCandidate(pick, cfg), false);
  pref.byRegionSpecies[pick.regionId][carp.id] = 1;
  const weights = cfg.baits[pick.baitId].weightPreference;
  weights.bySpeciesGrade[carp.id] = Object.fromEntries(carp.bands.map(({ grade }) => [grade, 0]));
  assert.equal(hasStructuralCandidate(pick, cfg), false);
  weights.bySpeciesGrade[carp.id].NORMAL = 1;
  assert.equal(hasStructuralCandidate(pick, cfg), true);
  cfg.populations['population.pond.carp'].gradeMultipliers.NORMAL = 0;
  assert.equal(hasStructuralCandidate(pick, cfg), false);
});

test('structural analysis preserves unknown under NOT/ALL/ANY and admits potential temporary fish without any physical test', () => {
  const raw = configFixture(), pick = selection(raw);
  const regular = raw.populations['population.pond.carp'];
  const visitor = { ...structuredClone(raw.species[regular.speciesId]), id: 'species.visitor', nameKey: 'name.visitor' };
  visitor.combat.sustainN = 10000;
  raw.species[visitor.id] = visitor;
  const event = raw.events['event.env'] as Extract<EventDef, { category: 'ENVIRONMENT' }>;
  const profile = raw.weather[raw.regions[pick.regionId].weatherProfileId];
  profile.transitions.clear = { rain: 1 };
  profile.transitions.rain = { clear: 1 };
  profile.durationGameMs.rain = { min: 1000, max: 2000 };
  event.eligibility = { type: 'NOT', child: { type: 'WEATHER', id: 'clear' } };
  const temporary = { ...structuredClone(regular), id: 'pop.visitor', speciesId: visitor.id };
  event.modifiers = [{ channel: 'TEMP_POPULATION', regionId: pick.regionId, population: temporary }];
  const cfg = release(raw);
  const alternate = { ...pick, baitId: 'bait.consumable' };
  raw.baits[alternate.baitId].speciesPreference.bySpecies[regular.speciesId] = 0;
  const activeCfg = release(raw);
  assert.equal(hasStructuralCandidate(pick, cfg), true);
  assert.equal(hasStructuralCandidate(alternate, activeCfg), true);
  temporary.eligibility = { type: 'ALL', children: [{ type: 'ANY', children: [] }, { type: 'DAY_PHASE', id: 'phase.night' }] };
  assert.equal(hasStructuralCandidate(alternate, raw), false);
  temporary.eligibility = { type: 'ANY', children: [{ type: 'NOT', child: { type: 'DAY_PHASE', id: 'phase.night' } }] };
  assert.equal(hasStructuralCandidate(alternate, raw), true);
  temporary.eligibility = { type: 'NOT', child: { type: 'LEVEL', min: '1' } };
  assert.equal(hasStructuralCandidate(alternate, raw), false);
  temporary.eligibility = { type: 'ALL', children: [] };
  event.chance = 0;
  assert.equal(hasStructuralCandidate(alternate, raw), false);
});
