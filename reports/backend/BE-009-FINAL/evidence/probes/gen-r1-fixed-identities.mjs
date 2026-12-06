import { randomUUID } from 'node:crypto';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
const root = 'file:///E:/idle-fishing-review-be009-r6-opus-r1/';
const { createPersistentGameApplication, ThreeSlotSaveRepository } = await import(root + 'packages/game-application/src/index.ts');
const { createProductionFishingEngine } = await import(root + 'packages/game-core/src/engine/index.ts');
const { commandConfig, versionsFor } = await import(root + 'tests/backend/be-008/fixtures.ts');
const { openNodeStore } = await import(root + 'tests/backend/be-009/node-store.ts');
const out = process.argv[2];
const update = raw => {
  raw.initial.gold = '10000';
  raw.inventory.maxLedgerEntries = 3;
  raw.inventory.baitStockLimit = '100';
};
const cfg = commandConfig(update);
const start = cfg.world.anchorRealMs;
const store = await openNodeStore(out);
const savedIds = ['8769c8ee-b94b-41a0-b3c1-cd412bafd044', '2e5b3241-2ce1-4f26-abf3-fb207fd9273c'];
const app = createPersistentGameApplication({
  storage: store, storageDomain: 'review-domain', versions: versionsFor(cfg), engine: createProductionFishingEngine(),
  identity: { newId: () => savedIds.shift() ?? randomUUID(), seed32: () => 89 }, clock: { wallNowMs: () => start, monotonicNowMs: () => 0 },
});
const init = await app.initialize();
if (!init.ok) throw new Error('R1 initialize failed ' + JSON.stringify(init));
for (let i = 0; i < 12; i += 1) {
  const { nextSeq, revision } = app.read.commandMetadata();
  const reply = await app.dispatch({ seq: nextSeq, expectedRevision: revision, command: { type: 'BUY', offerId: 'offer.bait', quantity: '1' } });
  if (!reply.ok) throw new Error('BUY failed ' + JSON.stringify(reply));
}
const repo = new ThreeSlotSaveRepository({ ...store, domain: 'review-domain', versions: versionsFor(cfg), newId: randomUUID });
const loaded = await repo.load();
if (loaded.kind !== 'VALID') throw new Error('R1 reload ' + loaded.kind);
const names = (await readdir(out)).sort();
const hashes = [];
for (const name of names) hashes.push([name, createHash('sha256').update(await readFile(join(out, name))).digest('hex')]);
console.log(JSON.stringify({
  writer: 'E:/idle-fishing-review-be009-r6-opus-r1 @ 7dbb21b13ec333242cce7400554e3ebe568b568b',
  configVersion: cfg.version, revision: loaded.revision, gold: loaded.state.gold,
  commandSeq: loaded.state.lastClientCommandSeq, nextObjectSeq: loaded.state.nextObjectSeq,
  ledger: loaded.state.ledger.map(e => [e.id, e.at, e.delta, e.balanceAfter]),
  hashes,
}, null, 2));
