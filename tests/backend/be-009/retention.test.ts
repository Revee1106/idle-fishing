import assert from 'node:assert/strict';
import test from 'node:test';
import { initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { trimSaveHistory } from '../../../packages/game-application/src/save-retention.ts';
import { commandConfig, offlineReport, versionsFor } from '../be-008/fixtures.ts';
import type { CatchArchive, GameState } from '@idle-fishing/contracts';

test('SAVE-T08: protect historical and live references while dropping ordinary archives and closed reports', () => {
  const config = commandConfig(raw => { raw.inventory.maxClosedReports = 1; });
  const state = initializeState(config, {
    rootSeed: 89, at: config.world.anchorRealMs, playerId: 'player', saveEpoch: 'epoch',
  });
  const at = state.cursorMs - 10000;
  const original = offlineReport(state);
  const archive = (id: string, flags: CatchArchive['flags']): CatchArchive => ({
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
  });
  const ordinary = { firstSpecies: false, firstRegion: false, firstColor: false, newRecord: false };
  state.archives = {
    first: archive('first', { ...ordinary, firstSpecies: true }),
    ordinary: archive('ordinary', ordinary), reported: archive('reported', ordinary), recorded: archive('recorded', ordinary),
  };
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
  trimSaveHistory(state, config, versionsFor(config));
  assert.deepEqual(Object.keys(state.archives).sort(), ['first', 'recorded', 'reported']);
  assert.deepEqual(Object.keys(state.reports).sort(), ['active', 'open', 'retained']);
  assert.deepEqual(state.claims, ['unique.claim']);
  assert.equal(state.fishing.lastTerminalAttemptSeq, '10');
});
