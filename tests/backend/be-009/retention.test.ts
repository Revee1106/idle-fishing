import assert from 'node:assert/strict';
import test from 'node:test';
import { initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { trimSaveHistory } from '../../../packages/game-application/src/save-retention.ts';
import { commandConfig, offlineReport } from '../be-008/fixtures.ts';
import type { CatchArchive, FishInstance, GameState } from '@idle-fishing/contracts';

test('SAVE-T08: protect historical, important and live references while dropping confirmed ordinary archives', () => {
  const config = commandConfig(raw => { raw.inventory.maxClosedReports = 1; });
  const state = initializeState(config, {
    rootSeed: 89, at: config.world.anchorRealMs, playerId: 'player', saveEpoch: 'epoch',
  });
  const at = state.cursorMs - 10000;
  const original = offlineReport(state);
  const archive = (
    id: string, flags: CatchArchive['flags'], important?: string[], acquired?: string[],
  ): CatchArchive => ({
    id, rarityAtCatch: 'COMMON', flags, catchAt: at,
    cast: {
      selection: state.fishing.selection, stats: state.allocated, level: '1',
      version: state.version, requiredLineM: 1, baitReferenceGold: '0', startedAt: at,
    },
    fish: {
      id: `fish.${id}`, speciesId: 'species.carp', populationId: 'population.pond.carp',
      weightG: 100, grade: 'NORMAL', colorId: 'normal', biteAt: at,
      environment: { regionId: 'region.pond', gameMs: 0, dayPhaseId: 'day', weatherId: 'clear', activeEvents: [] },
    },
    catchEnvironment: { regionId: 'region.pond', gameMs: 0, dayPhaseId: 'day', weatherId: 'clear', activeEvents: [] },
    ...(important === undefined ? {} : { importantEventIds: important }),
    ...(acquired === undefined ? {} : { acquiredSpecialRodIds: acquired }),
  });
  const ordinary = { firstSpecies: false, firstRegion: false, firstColor: false, newRecord: false };
  state.archives = {
    first: archive('first', { ...ordinary, firstSpecies: true }, [], []),
    ordinary: archive('ordinary', ordinary, [], []),
    unknown: archive('unknown', ordinary),
    important: archive('important', ordinary, ['event.extra.gold'], []),
    rod: archive('rod', ordinary, [], ['rod.special']),
    rodUnknown: archive('rodUnknown', ordinary, [], undefined),
    recorded: archive('recorded', ordinary, [], []),
    reported: archive('reported', ordinary, [], []),
    held: archive('held', ordinary, [], []),
  };
  const held: FishInstance = {
    id: 'fish.held', rarityAtCatch: 'COMMON', archiveId: 'held', speciesId: 'species.carp', weightG: 100,
    grade: 'NORMAL', colorId: 'normal', catchAt: at, owner: { kind: 'WAREHOUSE' }, manualLocked: false, flags: ordinary,
  };
  state.fish[held.id] = held;
  state.recordHistory = [{ scopeKey: 'species.carp', kind: 'MIN', archiveId: 'recorded', at }];
  const report = (id: string, overrides: Partial<GameState['reports'][string]> = {}) => ({
    ...original, id, sessionId: `session.${id}`, startedAt: at, endedAt: at, claimExpiresAt: at, ...overrides,
  });
  state.reports = {
    stale: report('stale'), retained: report('retained', { endedAt: at + 1 }),
    active: report('active'), open: report('open', { claimExpiresAt: state.cursorMs + 1,
      acc: { ...original.acc, highlightArchiveIds: ['reported'] } }),
  };
  state.ads.request = {
    id: 'ad', seq: '1', expiresAt: state.cursorMs + 100, target: { kind: 'GOLD', reportId: 'active' }, status: 'SHOWING',
    createdAt: state.cursorMs, quotaDay: state.ads.quotaDay, quotaGroup: 'report', configVersion: state.version.configVersion,
  };
  state.claims = ['unique.claim'];
  state.fishing.lastTerminalAttemptSeq = '10';
  state.fishing.nextAttemptSeq = '11';
  trimSaveHistory(state, config);
  assert.deepEqual(Object.keys(state.archives).sort(),
    ['first', 'held', 'important', 'recorded', 'reported', 'rod', 'rodUnknown', 'unknown']);
  assert.deepEqual(Object.keys(state.reports).sort(), ['active', 'open', 'retained']);
  assert.deepEqual(state.claims, ['unique.claim']);
  assert.equal(state.fishing.lastTerminalAttemptSeq, '10');
});
