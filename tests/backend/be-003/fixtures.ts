import assert from 'node:assert/strict';
import type { CastSnapshot, ConfigSnapshot, GameConfig, GameState, Selection, Stats, Distribution } from '@idle-fishing/contracts';
import { validateConfig } from '../../../packages/game-config/src/index.ts';
import { makeConfig, rawJson, sealConfig } from '../be-001/config-fixtures.ts';

export const stats = (value = '0'): Stats => ({
  strength: value, skill: value, agility: value, perception: value, luck: value,
});

export function configFixture(): GameConfig {
  const config = makeConfig({ experiment: false });
  config.rods[config.initial.rodId].maxCastM = 3;
  config.rods[config.initial.rodId].maxDepthM = 4;
  config.lines[config.initial.lineId].lengthM = 5;
  config.admission.lineReserve = 0;
  config.positions[config.initial.positionId].biteBaseMs = 1000;
  config.attributes.castAgility = { k: 100, maxEffect: 0.4 };
  config.attributes.prepareAgility = { k: 100, maxEffect: 0.4 };
  config.attributes.bitePerception = { k: 100, maxEffect: 0 };
  config.timing.signalMaxReduction = 0;
  config.timing.triangle = { a: 0.3, mode: 0.8, b: 1.9 };
  return config;
}

export function release(config = configFixture()): ConfigSnapshot {
  const result = validateConfig(rawJson(sealConfig(config)), 'RELEASE');
  assert.ok(result.ok, JSON.stringify(result));
  return result.data.config;
}

export function selection(config: ConfigSnapshot): Selection {
  return { regionId: config.initial.regionId, positionId: config.initial.positionId, rodId: config.initial.rodId,
    lineId: config.initial.lineId, baitId: config.initial.freeBaitId };
}

export function cast(config: ConfigSnapshot): CastSnapshot {
  return { selection: selection(config), stats: stats('100'), level: '1', version: { ...config.version },
    requiredLineM: 5, baitReferenceGold: '0', startedAt: config.world.anchorRealMs };
}

export function state(config: ConfigSnapshot): GameState {
  return {
    version: { ...config.version }, rootSeed: 21, playerId: 'test.player', saveEpoch: 'test.epoch',
    cursorMs: config.world.anchorRealMs, stateRevision: '0', level: '1', xpInLevel: '0', totalXp: '0',
    unspentPoints: '9999999', totalPointsGranted: '9999999', allocated: stats(), paidResets: '0', freeResetsUsed: 0,
    gold: '0', ownedRods: [config.initial.rodId], ownedLines: [config.initial.lineId], ownedReusableBaits: [],
    baitStock: {}, unlockedRegions: [config.initial.regionId], discoveredPositions: [], discoveries: [], discoveryLog: {},
    achievements: [], cosmetics: [], claims: [], pity: {},
    fishing: { enabled: false, phase: 'IDLE', selection: selection(config), preferredBaitId: config.initial.freeBaitId,
      lastSelectionByRegion: {}, nextAttemptSeq: '1', lastTerminalAttemptSeq: '0',
      policies: { retain: [], sell: [], overflow: 'STOP', replenish: { enabled: false, batch: 1, reserveGold: '0', onInsufficient: 'STOP' } } },
    fish: {}, archives: {}, records: {}, recordHistory: [],
    stats: { counts: { attempts: '0', successes: '0', failures: '0', empty: '0', cancelled: '0', caughtWeightG: '0',
      goldIn: '0', goldOut: '0', baitUsed: '0', fishingMs: '0', paidResets: '0' },
    failureCounts: { STRENGTH: '0', HOOK: '0', LINE_PHYSICAL: '0', ROD_PHYSICAL: '0', LINE_OPERATION: '0', ROD_OPERATION: '0' },
    bySpecies: {}, byRegionSpecies: {}, dimensions: {} },
    ledger: [], recentSettlements: [], environment: {}, rng: { algorithm: 'XOSHIRO128SS_V1', streams: {} },
    warehouseTierId: config.initial.warehouseTierId, slotTierId: config.initial.slotTierId, tanks: {},
    reports: {}, ads: { speedUntil: 0, speedMultiplier: 1, nextOfflineExtensionMs: 0, quotaDay: 'test.day',
      usedByDay: {}, lastTerminalSeq: '0', nextSeq: '1' },
    clock: { lastWallMs: config.world.anchorRealMs, highWaterMs: config.world.anchorRealMs },
    nextObjectSeq: '1', lastClientCommandSeq: '0',
  };
}

export const distribution = (activity = 1): Distribution => ({
  empty: false, activity,
  candidates: [{ populationId: 'population.pond.carp', speciesId: 'species.carp', weight: 1, probability: 1,
    grades: [{ grade: 'NORMAL', weight: 1 }], colors: [{ id: 'normal', probability: 1 }] }],
});
export const fault = (code: string) => ({ name: 'CoreFault', code });
