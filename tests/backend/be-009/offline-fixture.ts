import { randomUUID } from 'node:crypto';
import type { EngineApi } from '@idle-fishing/contracts';
import { createPersistentGameApplication, ThreeSlotSaveRepository } from '../../../packages/game-application/src/index.ts';
import { createProductionFishingEngine } from '../../../packages/game-core/src/engine/index.ts';
import { commandConfig, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

export const hour = 3_600_000;
export const config = commandConfig(raw => {
  raw.offline.tiers = [{ minLevel: '1', allowanceMs: 8 * hour }, { minLevel: '99999', allowanceMs: 24 * hour }];
  raw.weather['weather.pond'].durationGameMs.clear = { min: 12 * hour, max: 12 * hour };
  const event = raw.events['event.env'];
  if (event.category !== 'ENVIRONMENT') throw new Error('expected a scheduled environmental event');
  event.checkEveryGameMs = 12 * hour;
  event.chance = 0;
  raw.persistence.checkpointMaxNodes = 1;
  const initialWarehouse = raw.warehouse[raw.initial.warehouseTierId];
  initialWarehouse.capacity = 2;
  if (initialWarehouse.previousId) raw.warehouse[initialWarehouse.previousId].capacity = 1;
  raw.inventory.baitStockLimit = '1';
  raw.probability.extraCap = 1;
  raw.rewards['reward.bait.offline'] = {
    id: 'reward.bait.offline', items: [{ type: 'BAIT', baitId: 'bait.consumable', count: '5' }],
  };
  raw.events['event.bait.offline'] = {
    id: 'event.bait.offline', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT',
    eligibility: { type: 'ALL', children: [] }, chance: 1, rewardId: 'reward.bait.offline',
  };
});
export const start = config.world.anchorRealMs;
export const offlineVersions = versionsFor(config);
export async function offlineApp(directory: string, wall: () => number, engine: EngineApi = createProductionFishingEngine()) {
  const storage = await openNodeStore(directory);
  const ports = {
    versions: offlineVersions, engine, storage, storageDomain: 'offline-evidence',
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: wall, monotonicNowMs: () => 0 },
  };
  return {
    app: createPersistentGameApplication(ports),
    repo: new ThreeSlotSaveRepository({ ...storage, domain: ports.storageDomain, versions: ports.versions, newId: randomUUID }),
  };
}
