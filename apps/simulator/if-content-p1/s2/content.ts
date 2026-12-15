import assert from 'node:assert/strict';
import { initializeState } from '@idle-fishing/game-core/engine';
import { coreModels, evaluatePersistentCondition, nextLevelXp } from '@idle-fishing/game-core/models';
import { projectEnvironment } from '@idle-fishing/game-core/environment';
import { randomApi, STREAM_PERSONAL_EVENT } from '@idle-fishing/game-core/random';
import type { Attempt, Candidate, ConfigSnapshot, GameState, Grade, ModelContext, Selection } from '@idle-fishing/contracts';
import { unwrap } from '../fixed.ts';
import type { Domain, Pack, Player } from './domain.ts';
import type { Evidence } from './observation.ts';

export const grades: readonly Grade[] = ['TINY', 'SMALL', 'NORMAL', 'LARGE', 'GIANT', 'RECORD'];

export function contentInventory(config: ConfigSnapshot) {
  return Object.values(config.populations).flatMap(population => grades.map(grade => {
    const species = config.species[population.speciesId];
    const band = species.bands.find(row => row.grade === grade);
    return { population: population.id, species: species.id, position: population.positionId,
      rarity: species.rarity, grade, minG: band?.minG, maxG: band?.maxG,
      staticWeight: band && population.gradeMultipliers[grade] !== undefined
        ? { band: band.baseWeight, population: population.gradeMultipliers[grade], species: population.baseWeight }
        : null, runtimeAdmission: 'NOT_RUN' };
  }));
}

export function controlledState(pack: Pack, level: number, seed: number, gold: string): GameState {
  const config = pack.config;
  const state = initializeState(config, { playerId: 's2.controlled.player', saveEpoch: 's2.controlled.epoch', rootSeed: seed, at: 0 });
  let xp = 0n;
  for (let current = 1; current < level; current++) xp += BigInt(nextLevelXp(String(current), config));
  const growth = coreModels.grantXp(state, String(xp), config);
  assert.equal(growth.level, String(level));
  return { ...state, level: growth.level, xpInLevel: growth.xpInLevel, totalXp: growth.totalXp,
    totalPointsGranted: growth.totalPointsGranted, unspentPoints: growth.unspent, gold };
}

export async function prime(environment: Domain, state: GameState) {
  unwrap(await environment.repository.beginEpoch(state.saveEpoch), 'controlled epoch');
  assert.equal((await environment.repository.commit(state, null)).kind, 'COMMITTED');
  return environment.start();
}

export async function buy(player: Player, offerId: string, quantity = '1') {
  return unwrap(await player.dispatch({ type: 'BUY', offerId, quantity }), 'controlled purchase');
}

export async function fishWith(player: Player, pick: Partial<Selection>) {
  const old = player.app.read.fishing().selection;
  const selection = { ...old, ...pick };
  assert(player.app.read.admission(selection).allowed, 'controlled selection inadmissible');
  if (JSON.stringify(old) !== JSON.stringify(selection)) {
    if (old.regionId === selection.regionId) unwrap(await player.dispatch({ type: 'CHANGE_SELECTION', selection }), 'select');
    else unwrap(await player.dispatch({ type: 'CHANGE_REGION', regionId: selection.regionId, selection }), 'change region');
  }
  unwrap(await player.dispatch({ type: 'START_FISHING' }), 'controlled start');
}

export function contextFor(environment: Domain, config: ConfigSnapshot) {
  const state = environment.observer.latest;
  const attempt = state?.fishing.attempt;
  assert(state && attempt, 'no production locked cast');
  const projected = projectEnvironment(config, state, attempt.cast.selection.regionId);
  const ctx: ModelContext = { config, environment: projected.snapshot,
    regionModifiers: projected.modifiers.map(row => row.modifier) };
  assert(coreModels.admission(state, attempt.cast.selection, config).allowed);
  const dist = coreModels.distribution(attempt.cast, ctx, state);
  const candidates = new Map(dist.candidates.map(candidate => [candidate.populationId, candidate]));
  const cells = contentInventory(config).filter(row => row.position === attempt.cast.selection.positionId).map(row => {
    const candidate = candidates.get(row.population);
    const population = config.populations[row.population];
    return { ...row, runtimeAdmission: !evaluatePersistentCondition(population.eligibility, state, config)
      ? 'CONDITION_NOT_MET'
      : candidate?.grades.some(grade => grade.grade === row.grade && grade.weight > 0) ? 'POSITIVE_WEIGHT' : 'ZERO_WEIGHT' };
  });
  return { state, attempt, ctx, dist, cells, candidates };
}

function midpoint(rows: { id: string; weight: number }[], target: string) {
  const positive = rows.filter(row => row.weight > 0);
  const index = positive.findIndex(row => row.id === target);
  assert(index >= 0, 'requested conditional outcome has zero weight');
  const total = positive.reduce((sum, row) => sum + row.weight, 0);
  const before = positive.slice(0, index).reduce((sum, row) => sum + row.weight, 0);
  return (before + positive[index].weight / 2) / total;
}

export function endpoint(candidate: Candidate, grade: Grade, color: string, end: 'min' | 'max',
  attempt: Attempt, ctx: ModelContext) {
  const weights = grades.flatMap(id => {
    const row = candidate.grades.find(choice => choice.grade === id);
    return row ? [{ id, weight: row.weight }] : [];
  });
  const colors = candidate.colors.map(row => ({ id: row.id, weight: row.probability }));
  const draws = { grade: midpoint(weights, grade), weight: end === 'min' ? 0 : 1 - 2 ** -53,
    color: midpoint(colors, color) };
  const fish = coreModels.individual(candidate, draws, 's2.model.fish', attempt.cast.startedAt, ctx);
  assert.equal(fish.grade, grade);
  assert.equal(fish.colorId, color);
  const combat = coreModels.combat(fish, ctx.config);
  const captureDraws = { strength: 0.5, hook: 0.5, error: 0.5, strengthAt: 0.5, hookAt: 0.5 };
  const result = coreModels.capture(fish, attempt.cast, captureDraws, ctx.config);
  return { fish, draws, captureDraws, combat, result,
    inputs: { cast: attempt.cast, environment: ctx.environment, candidate } };
}

export function bagWord(state: GameState, pack: Pack, write: Evidence) {
  const event = pack.config.events['event.loot.bag'];
  assert.equal(event.category, 'REPLACEMENT');
  for (let index = 0; index < 10_000; index++) {
    const draw = randomApi.next(state.rng, state.rootSeed, STREAM_PERSONAL_EVENT);
    if (draw.u < event.chance) {
      write({ kind: 'controlled-rng', stream: STREAM_PERSONAL_EVENT, candidateIndex: index, word: draw.u,
        rngBefore: state.rng, event: event.id });
      return;
    }
    state.rng = draw.state;
  }
  assert.fail('controlled random search exhausted');
}
