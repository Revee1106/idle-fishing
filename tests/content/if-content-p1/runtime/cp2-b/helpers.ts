/**
 * IF-CONTENT-P1-CONFIG · CP2-B shared deterministic harness.
 *
 * Read-only against the fixed IF-P1 experimental pack. Nothing here modifies
 * game rules: config/resolver/engine/application models are imported from the
 * real fixed packages; whitebox helpers only CONSTRUCT legal states and RNG
 * streams and are labelled WHITEBOX at every call site.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  validateConfig, ConfigVersionResolver, computeCollectionDigests, computeContentHash, canonicalStringify,
  parseStrictJson,
} from '@idle-fishing/game-config';
import {
  initializeState, settleAttempt, applyCommand, tryStart, createProductionFishingEngine,
} from '../../../../../packages/game-core/src/engine/index.ts';
import { coreModels } from '../../../../../packages/game-core/src/models/index.ts';
import { randomApi, nextU53 } from '../../../../../packages/game-core/src/random/index.ts';
import { projectEnvironment } from '../../../../../packages/game-core/src/environment/index.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, '..', '..', '..', '..', '..');
export const FIX_DIR = join(ROOT, 'config', 'scenarios', 'if-content-p1');
export const EVIDENCE_DIR = join(ROOT, 'reports', 'content', 'IF-CONTENT-P1-CONFIG', 'evidence', 'cp2-b');
export const RUN_DIR = join(EVIDENCE_DIR, process.env.CP2B_RUN ?? 'run01');
export const DIAG_DIR = join(RUN_DIR, 'diags');
mkdirSync(DIAG_DIR, { recursive: true });
export const RUN_ID = process.env.CP2B_RUN ?? 'run01';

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

export function readFixedRaw() {
  return {
    configJson: readFileSync(join(FIX_DIR, 'config.json'), 'utf8'),
    manifestJson: readFileSync(join(FIX_DIR, 'manifest.json'), 'utf8'),
  };
}

export function strictParse(text, path) {
  const parsed = parseStrictJson(text, path);
  assert.equal(parsed.ok, true, `expected strict JSON for ${path}`);
  return parsed.value;
}

export function writeDiag(id, payload) {
  const path = join(DIAG_DIR, `${id}.json`);
  if (existsSync(path)) throw new Error(`refusing to overwrite diagnosis ${path}`);
  writeFileSync(path, JSON.stringify(payload, null, 2) + '\n');
  return path;
}

/** Real SIMULATOR pipeline: strict JSON_TEXT validate → real resolver register + activate. */
export function createSimEnvironment({ activate = true } = {}) {
  const { configJson, manifestJson } = readFixedRaw();
  assert.equal(sha256(configJson), FIXED.configSha256, 'fixed config.json bytes');
  assert.equal(sha256(manifestJson), FIXED.manifestSha256, 'fixed manifest.json bytes');
  const validation = validateConfig({ format: 'JSON_TEXT', manifestJson, configJson }, 'SIMULATOR');
  assert.equal(validation.ok, true, `fixed pack must validate: ${JSON.stringify(validation.ok ? [] : validation.error.issues)}`);
  const resolver = new ConfigVersionResolver('SIMULATOR');
  const registered = resolver.register(validation.data);
  assert.equal(registered.ok, true, 'SIMULATOR resolver must register the fixed experiment snapshot');
  if (activate) assert.equal(resolver.activate(validation.data.manifest.version).ok, true);
  return {
    configJson, manifestJson, validation, resolver,
    config: activate ? resolver.current() : validation.data.config,
    snapshot: validation.data,
    engine: createProductionFishingEngine(),
  };
}

export function unwrap(result, label = 'result') {
  assert.equal(result.ok, true, `${label} failed: ${JSON.stringify(result.ok ? null : result.error)}`);
  return result.data;
}

export const SEED = 89;
export const PLAYER_ID = 'cp2b.test.player';
export const SAVE_EPOCH = 'cp2b.test.epoch';

/** Real initialization at the fixed anchor time. */
export function initState(config, { seed = SEED, at = 0, epoch = SAVE_EPOCH, playerId = PLAYER_ID } = {}) {
  return initializeState(config, { playerId, saveEpoch: epoch, rootSeed: seed, at });
}

/** Apply a real command through the real engine. */
export function command(engine, resolver, state, cmd) {
  return unwrap(engine.applyCommand(state, cmd, resolver), `command ${cmd.type}`);
}

export function advance(engine, resolver, state, ms, { maxNodes = 20000, mode = 'ONLINE' } = {}) {
  const context = { mode, versions: resolver, maxNodes };
  return unwrap(engine.advanceUntil(state, state.cursorMs + ms, context), 'advanceUntil');
}

export function enableFishing(env, state) {
  return command(env.engine, env.resolver, state, { type: 'START_FISHING' }).state;
}

/**
 * E2E: real initialize + START_FISHING + tryStart + advance, deterministic seed
 * budget (≤20 seeds × ≤30 min simulated) until the first real SUCCESS.
 */
export function runFirstSuccessE2E(env, { seeds = [SEED, 1, 2, 3, 5, 7, 11, 13, 17, 19], maxAttemptsPerSeed = 10 } = {}) {
  const journal = [];
  for (const seed of seeds) {
    let state = initState(env.config, { seed });
    state = enableFishing(env, state);
    let attemptsSeen = 0;
    const startedAt = state.cursorMs;
    for (let step = 0; step < 60; step += 1) {
      if (state.cursorMs - startedAt > 30 * 60 * 1000) break;
      const segment = advance(env.engine, env.resolver, state, 30 * 1000);
      state = segment.state;
      attemptsSeen = Number(state.stats.counts.attempts);
      const settlements = state.recentSettlements;
      const hit = settlements.find((entry) => entry.outcome === 'SUCCESS');
      if (hit) {
        journal.push({ seed, attempts: attemptsSeen, simulatedMs: state.cursorMs - startedAt, attemptId: hit.attemptId, at: hit.at });
        return { state, settlement: hit, journal, seed };
      }
      if (attemptsSeen >= maxAttemptsPerSeed) break;
    }
    journal.push({ seed, attempts: attemptsSeen, simulatedMs: state.cursorMs - startedAt, outcome: 'NO_SUCCESS_IN_BUDGET' });
    if (state.recentSettlements.length > 0 && attemptsSeen === 0) break; // engine pause (config/full) — stop early
  }
  return { state: null, settlement: null, journal, seed: null };
}

// ---------------------------------------------------------------------------
// Deterministic personal-event stream crafting (WHITEBOX RNG inputs).
// xoshiro128** output depends only on s1: out = imul(rotl(imul(s1,5),7),9).
// Both transforms are invertible mod 2^32, so one chosen 27-bit cell of U53 is
// reachable exactly; the low 26 U53 bits stay free.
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

/** s1 producing the exact first next32 output `y` (uint32). */
export function s1ForOutput(y) {
  const u = (BigInt(y >>> 0) * INV9) % M32;
  const r = Number(((u >> 7n) | (u << 25n)) & 0xffffffffn); // rotr7
  return Number((BigInt(r) * INV5) % M32);
}

/** U53 cell [hi/2^27, (hi+1)/2^27) produced by the first draw. */
export function wordForFirstDrawU(u) {
  const hi = Math.floor(u * 2 ** 27);
  const target = Math.min(hi, 2 ** 27 - 1) << 5;
  const s1 = s1ForOutput(target);
  return [0x9e3779b9, s1, 0x85ebca6b, 0xc2b2ae35];
}

/** First draw yields `uFirst`'s cell; second draw yields `uSecond`'s cell. */
export function wordForTwoDrawsU(uFirst, uSecond) {
  const hi1 = Math.min(Math.floor(uFirst * 2 ** 27), 2 ** 27 - 1);
  const s1 = s1ForOutput(hi1 << 5);
  const hi2 = Math.min(Math.floor(uSecond * 2 ** 27), 2 ** 27 - 1);
  const n1Target = (hi2 << 5) >>> 0; // n1 = s1 ^ (s2 ^ s0)
  const z = s1ForOutput(n1Target);
  const s0 = 0x9e3779b9;
  const s2 = (s1 ^ s0 ^ z) >>> 0;
  return [s0, s1, s2, 0xc2b2ae35];
}

/** Read the real U53 of the first (and optionally second) draw without mutating input. */
export function peekUs(words, count = 1) {
  const state = { algorithm: 'XOSHIRO128SS_V1', streams: { probe: [...words] } };
  const us = [];
  let current = state;
  for (let i = 0; i < count; i += 1) {
    const sample = randomApi.next(current, SEED, 'probe');
    us.push(sample.u);
    current = sample.state;
  }
  return us;
}

/** Direct nextU53 preview on a word quartet (matches randomApi probe above). */
export function previewU53(words) {
  let current = [...words];
  const us = [];
  for (let i = 0; i < 2; i += 1) {
    const sample = nextU53(current);
    us.push(sample.u);
    current = sample.state;
  }
  return us;
}

/** WHITEBOX: set one stream's words on a cloned state (still a 4×uint32 legal word set). */
export function withStream(state, stream, words) {
  const next = structuredClone(state);
  next.rng.streams[stream] = [...words];
  return next;
}

export { coreModels, randomApi, projectEnvironment, settleAttempt, tryStart, applyCommand, canonicalStringify, computeCollectionDigests, computeContentHash, initializeState };
