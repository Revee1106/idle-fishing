import { randomUUID } from 'node:crypto';
import { createProductionFishingEngine } from '../../../packages/game-core/src/engine/index.ts';
import { createPersistentGameApplication } from '../../../packages/game-application/src/index.ts';
import { transactionPath } from '../../../packages/game-application/src/save-format.ts';
import { commandConfig, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const directory = process.argv[2];
if (!directory) process.exit(79);
const config = commandConfig();
const storage = await openNodeStore(directory);
const app = createPersistentGameApplication({
  storageDomain: 'first-recovery', versions: versionsFor(config), engine: createProductionFishingEngine(),
  identity: { newId: randomUUID, seed32: () => 89 },
  clock: { wallNowMs: () => config.world.anchorRealMs, monotonicNowMs: () => 0 },
  storage: {
    ...storage,
    files: {
      ...storage.files,
      remove: async (name: string) => {
        if (name === transactionPath) throw new Error('injected clear failure after history confirmation');
        await storage.files.remove(name);
      },
    },
  },
});
const result = await app.initialize();
if (result.ok) process.exit(78);
console.log(JSON.stringify({ code: result.error.code, persistence: app.read.persistence() }));
process.exit(76);
