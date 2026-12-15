/**
 * CP2-B-R1 independent harness (does not import the CP2-B helpers; no import-time
 * directory side effects beyond the explicit exclusive R1_RUN diag root).
 * All engine/config symbols are the real fixed packages.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateConfig, ConfigVersionResolver } from '@idle-fishing/game-config';
import {
  initializeState, settleAttempt, applyCommand, tryStart, createProductionFishingEngine,
} from '../../../../../../packages/game-core/src/engine/index.ts';
import { coreModels } from '../../../../../../packages/game-core/src/models/index.ts';
import { randomApi } from '../../../../../../packages/game-core/src/random/index.ts';
import { projectEnvironment } from '../../../../../../packages/game-core/src/environment/index.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, '..', '..', '..', '..', '..', '..');
export const FIX_DIR = join(ROOT, 'config', 'scenarios', 'if-content-p1');
export const R1_ROOT = join(ROOT, 'reports', 'content', 'IF-CONTENT-P1-CONFIG', 'evidence', 'cp2-b', 'r1');

const runName = process.env.R1_RUN;
if (!runName || !/^run[0-9]{2}$/.test(runName)) throw new Error(`R1_RUN must be set to runNN (got ${String(runName)})`);
export const R1_RUN = runName;
export const RUN_DIR = join(R1_ROOT, R1_RUN);
if (existsSync(RUN_DIR) && statSync(RUN_DIR).isDirectory()) {
  const existing = readFileSync; // no-op reference to keep imports used
  void existing;
  // A previous run may leave the directory; only refuse when it already holds a log.
  if (existsSync(join(RUN_DIR, 'r1c1-node-test.txt')) || existsSync(join(RUN_DIR, 'final-node-test.txt'))) {
    throw new Error(`R1 run directory already holds evidence: ${RUN_DIR}`);
  }
}
export const DIAG_DIR = join(RUN_DIR, 'diags');
mkdirSync(DIAG_DIR, { recursive: true });

export const FIXED = Object.freeze({
  configSha256: '7b81ee77a016adf051f2d2fa18ce0678ebbd97917e1c69b6ada2ee8cf974d2b3',
  manifestSha256: '327448fb4482cb93b13e1a28fab7f6d118d19a35238dffc44cebc60c75699c7d',
  contentHash: 'c0c27879ecc365633dbc1fe62927a82f2a9f74cf9d518b39114e5bf9d793b6ab',
  configVersion: 'ifp1.config.0.1.0',
  engineVersion: 'engine.v0.3',
  contentPackId: 'pack.ifp1.core',
});

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');
export const plain = (value) => JSON.parse(JSON.stringify(value));

export function writeDiag(id, payload) {
  const path = join(DIAG_DIR, `${id}.json`);
  if (existsSync(path)) throw new Error(`refusing to overwrite diagnosis ${path}`);
  writeFileSync(path, JSON.stringify(payload, null, 2) + '\n', { flag: 'wx' });
  return path;
}

export function readFixedRaw() {
  return {
    configJson: readFileSync(join(FIX_DIR, 'config.json'), 'utf8'),
    manifestJson: readFileSync(join(FIX_DIR, 'manifest.json'), 'utf8'),
  };
}

export function createSimEnvironment() {
  const { configJson, manifestJson } = readFixedRaw();
  assert.equal(sha256(configJson), FIXED.configSha256);
  assert.equal(sha256(manifestJson), FIXED.manifestSha256);
  const validation = validateConfig({ format: 'JSON_TEXT', manifestJson, configJson }, 'SIMULATOR');
  assert.equal(validation.ok, true, 'fixed pack must validate under SIMULATOR');
  const resolver = new ConfigVersionResolver('SIMULATOR');
  assert.equal(resolver.register(validation.data).ok, true);
  assert.equal(resolver.activate(validation.data.manifest.version).ok, true);
  return { resolver, config: resolver.current(), engine: createProductionFishingEngine() };
}

export function unwrap(result, label = 'result') {
  assert.equal(result.ok, true, `${label} failed: ${JSON.stringify(result.ok ? null : result.error)}`);
  return result.data;
}

export const SEED = 89;
export const PLAYER_ID = 'cp2b.r1.player';
export const SAVE_EPOCH = 'cp2b.r1.epoch';

export function initState(config, { at = 60000, seed = SEED, epoch = SAVE_EPOCH } = {}) {
  return initializeState(config, { playerId: PLAYER_ID, saveEpoch: epoch, rootSeed: seed, at });
}

export function command(engine, resolver, state, cmd) {
  return unwrap(engine.applyCommand(state, cmd, resolver), `command ${cmd.type}`);
}

export function advance(engine, resolver, state, ms, { maxNodes = 20000 } = {}) {
  return unwrap(engine.advanceUntil(state, state.cursorMs + ms, { mode: 'ONLINE', versions: resolver, maxNodes }), 'advanceUntil');
}

export function enableFishing(env, state) {
  return command(env.engine, env.resolver, state, { type: 'START_FISHING' }).state;
}

export function advanceReal(env, state, totalMs, stepMs = 30 * 1000) {
  let current = state;
  const target = state.cursorMs + totalMs;
  while (current.cursorMs < target) {
    const step = Math.min(stepMs, target - current.cursorMs);
    current = advance(env.engine, env.resolver, current, step).state;
  }
  return current;
}

/** Deterministic real E2E first catch (seed 89 in the fixed pack). */
export function runFirstCatch(env) {
  let state = enableFishing(env, initState(env.config));
  for (let step = 0; step < 60; step += 1) {
    state = advance(env.engine, env.resolver, state, 30 * 1000).state;
    const hit = state.recentSettlements.find((entry) => entry.outcome === 'SUCCESS');
    if (hit) return { state, settlement: hit };
  }
  throw new Error('no first SUCCESS within the deterministic budget');
}

// ---------------------------------------------------------------------------
// Deterministic personal-event words (same frozen inversion as CP2-B helpers).
// Previews always go through the REAL randomApi.next.
// ---------------------------------------------------------------------------
const M32 = 1n << 32n;
function modInv(a) {
  let t = 0n;
  let newT = 1n;
  let r = M32;
  let newR = ((BigInt(a) % M32) + M32) % M32;
  while (newR !== 0n) {
    const q = r / newR;
    [t, newT] = [newT, t - q * newT];
    [r, newR] = [newR, r - q * newR];
  }
  if (r !== 1n) throw new Error(`not invertible: ${a}`);
  return ((t % M32) + M32) % M32;
}
const INV9 = modInv(9n);
const INV5 = modInv(5n);
const rotl = (x, k) => ((x << k) | (x >>> (32 - k))) >>> 0;

export function s1ForOutput(y) {
  const u = (BigInt(y >>> 0) * INV9) % M32;
  const r = Number(((u >> 7n) | (u << 25n)) & 0xffffffffn);
  return Number((BigInt(r) * INV5) % M32);
}

export function wordForFirstDrawU(u) {
  const hi = Math.min(Math.floor(u * 2 ** 27), 2 ** 27 - 1);
  const target = hi << 5;
  const s1 = s1ForOutput(target);
  return [0x9e3779b9, s1, 0x85ebca6b, 0xc2b2ae35];
}

/** Real randomApi.next preview on an input RNG copy (never advances the input). */
export function previewStream(rng, rootSeed, stream) {
  const copy = { algorithm: rng.algorithm, streams: plain(rng.streams) };
  const sample = randomApi.next(copy, rootSeed, stream);
  return { u: sample.u, rng: sample.state, words: [...sample.state.streams[stream]] };
}

export function withStream(state, stream, words) {
  const next = structuredClone(state);
  next.rng.streams[stream] = [...words];
  return next;
}

// ---------------------------------------------------------------------------
// Geometry / whitebox terminal helpers.
// ---------------------------------------------------------------------------
export function pondSelection(baitId = 'bait.free', rodId = 'rod.bamboo', positionId = 'pos.p1') {
  return { regionId: 'region.pond', positionId, rodId, lineId: 'line.nylon', baitId };
}

export function makeCast(state, config) {
  const selection = state.fishing.selection;
  const rod = config.rods[selection.rodId];
  const admission = coreModels.admission(state, selection, config);
  assert.equal(admission.allowed, true, `whitebox selection must be admitted: ${JSON.stringify(admission.reasons)}`);
  return {
    selection: { ...selection },
    stats: coreModels.effectiveStats(config.attributes.initial, state.allocated, rod.statBonus),
    level: state.level,
    version: { ...config.version },
    requiredLineM: admission.requiredLineM,
    baitReferenceGold: config.baits[selection.baitId].kind === 'CONSUMABLE' ? config.baits[selection.baitId].referenceGold : '0',
    startedAt: 0,
  };
}

export function modelContext(config, state, regionId) {
  const projection = projectEnvironment(config, state, regionId);
  return { config, environment: projection.snapshot, regionModifiers: projection.modifiers.map(({ modifier }) => modifier) };
}

export function makeFish(config, state, { speciesId, populationId, weightG, colorId = 'normal', seq }) {
  const species = config.species[speciesId];
  const band = species.bands.find((entry) => entry.minG <= weightG && weightG <= entry.maxG);
  assert.ok(band, `weight ${weightG} must fall in a configured band for ${speciesId}`);
  const population = config.populations[populationId];
  assert.equal(population.speciesId, speciesId);
  const regionId = config.positions[population.positionId].regionId;
  const projection = projectEnvironment(config, state, regionId);
  return {
    id: `${state.saveEpoch}:fish:${seq}`,
    speciesId, populationId, weightG, grade: band.grade, colorId,
    biteAt: state.cursorMs,
    environment: { ...projection.snapshot },
  };
}

const SUCCESS_DRAWS = { strength: 1 - 2 ** -53, hook: 1 - 2 ** -53, error: 1 - 2 ** -53, strengthAt: 0, hookAt: 0 };
const HOOK_FAIL_DRAWS = { strength: 1 - 2 ** -53, hook: 0, error: 1 - 2 ** -53, strengthAt: 0, hookAt: 0 };

/**
 * Replace the state machine terminal facts of an EXISTING real attempt (same id,
 * seq, locked cast, baitDebitKey and debit facts). Used only where the task book
 * allows a single whitebox terminal on the real cast context.
 */
export function attachOntoExistingAttempt(state, config, spec) {
  const next = structuredClone(state);
  const attempt = next.fishing.attempt;
  assert.ok(attempt, 'an existing real attempt is required');
  assert.ok(['CASTING', 'WAITING', 'FIGHTING'].includes(attempt.phase), 'attempt must be active');
  assert.equal(attempt.fish, undefined, 'no bite may be locked yet');
  assert.equal(attempt.fight, undefined);
  assert.equal(next.fishing.prepare, undefined);
  const fish = makeFish(config, next, { ...spec, seq: attempt.seq });
  const draws = spec.outcome === 'FAILURE' ? HOOK_FAIL_DRAWS : SUCCESS_DRAWS;
  const plan = coreModels.capture(fish, attempt.cast, draws, config);
  const first = plan.nodes.findIndex((node) => node.failure !== undefined);
  if (spec.outcome === 'FAILURE') {
    assert.equal(plan.physicalPass, true, 'whitebox failure must stay physically passing');
    assert.ok(first >= 0);
    plan.cursor = first + 1;
    attempt.failure = plan.nodes[first].failure;
    attempt.work = { done: plan.nodes[first].work, required: plan.totalWork, activeMs: config.timing.fight.minRealMs, emptyMs: 0 };
  } else {
    assert.equal(plan.physicalPass, true, 'whitebox success must be physically admissible');
    assert.ok(plan.successProbability > 0);
    plan.cursor = plan.nodes.length;
    attempt.work = { done: plan.totalWork, required: plan.totalWork, activeMs: config.timing.fight.minRealMs, emptyMs: 0 };
  }
  attempt.fish = fish;
  attempt.fight = plan;
  attempt.phase = 'SETTLING';
  attempt.settled = false;
  attempt.outcome = spec.outcome;
  if (!(attempt.activeElapsedMs >= config.timing.fight.minRealMs)) attempt.activeElapsedMs = config.timing.fight.minRealMs;
  next.fishing.phase = 'SETTLING';
  return next;
}

/** Whole-attempt whitebox terminal used only for fresh-state capture controls. */
export function attachFreshAttempt(state, config, spec) {
  const next = structuredClone(state);
  delete next.fishing.prepare;
  delete next.fishing.pausedFrom;
  delete next.fishing.pauseReason;
  next.fishing.phase = 'IDLE';
  const seq = next.fishing.nextAttemptSeq;
  const id = `${next.saveEpoch}:attempt:${seq}`;
  const activeElapsedMs = spec.outcome === 'EMPTY' ? 30000 : 10000;
  const cast = makeCast(next, config);
  cast.startedAt = next.cursorMs - activeElapsedMs;
  let attempt;
  if (spec.outcome === 'SUCCESS' || spec.outcome === 'FAILURE') {
    const fish = makeFish(config, next, { ...spec, seq });
    const draws = spec.outcome === 'FAILURE' ? HOOK_FAIL_DRAWS : SUCCESS_DRAWS;
    const plan = coreModels.capture(fish, cast, draws, config);
    const first = plan.nodes.findIndex((node) => node.failure !== undefined);
    if (spec.outcome === 'SUCCESS') {
      assert.equal(plan.physicalPass, true);
      plan.cursor = plan.nodes.length;
      attempt = {
        id, seq, cast, phase: 'SETTLING', activeElapsedMs, settled: false,
        work: { done: plan.totalWork, required: plan.totalWork, activeMs: config.timing.fight.minRealMs, emptyMs: 0 },
        baitDebitKey: JSON.stringify(['bait', id]), fish, fight: plan, outcome: 'SUCCESS',
      };
    } else {
      assert.equal(plan.physicalPass, true);
      assert.ok(first >= 0);
      plan.cursor = first + 1;
      attempt = {
        id, seq, cast, phase: 'SETTLING', activeElapsedMs, settled: false,
        work: { done: plan.nodes[first].work, required: plan.totalWork, activeMs: config.timing.fight.minRealMs, emptyMs: 0 },
        baitDebitKey: JSON.stringify(['bait', id]), fish, fight: plan, outcome: 'FAILURE', failure: plan.nodes[first].failure,
      };
    }
  } else if (spec.outcome === 'EMPTY') {
    cast.startedAt = next.cursorMs - 30000;
    attempt = {
      id, seq, cast, phase: 'SETTLING', activeElapsedMs: 30000, settled: false,
      work: { done: '1', required: '1', activeMs: 30000, emptyMs: 30000 },
      baitDebitKey: JSON.stringify(['bait', id]), outcome: 'EMPTY',
    };
  } else {
    throw new Error(`unsupported outcome ${spec.outcome}`);
  }
  next.fishing.attempt = attempt;
  next.fishing.phase = 'SETTLING';
  next.fishing.nextAttemptSeq = (BigInt(seq) + 1n).toString();
  next.stats.counts.attempts = (BigInt(next.stats.counts.attempts) + 1n).toString();
  return next;
}

export function settleState(env, state) {
  assert.equal(state.fishing.phase, 'SETTLING');
  const attemptId = state.fishing.attempt.id;
  const result = unwrap(settleAttempt(state, attemptId, env.resolver), 'settleAttempt');
  return { ...result, attemptId };
}

export function curveAt(points, x) {
  if (x <= points[0].x) return points[0].y;
  const last = points[points.length - 1];
  if (x >= last.x) return last.y;
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1];
    const b = points[index];
    if (x === b.x) return b.y;
    if (x < b.x) return a.y + (b.y - a.y) * ((x - a.x) / (b.x - a.x));
  }
  return last.y;
}

export function sunkRodChance(config, cast, pityCount) {
  const event = config.events['event.loot.rod'];
  const luckStat = Number(cast.stats.luck);
  const luck = 1 + (event.luck.maxMultiplier - 1) * (luckStat / (luckStat + event.luck.k));
  const multiplier = Math.min(config.pity['pity.sunk.rod'].maxMultiplier, curveAt(config.pity['pity.sunk.rod'].curve.points, pityCount));
  return Math.min(1, event.chance * luck * multiplier);
}

export { coreModels, randomApi, projectEnvironment, settleAttempt, tryStart, applyCommand, initializeState };
