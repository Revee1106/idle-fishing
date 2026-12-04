import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createProductionFishingEngine } from '../../../packages/game-core/src/engine/index.ts';
import { createPersistentGameApplication } from '../../../packages/game-application/src/index.ts';
import { commandConfig, unwrap, versionsFor } from '../be-008/fixtures.ts';
import { openNodeStore } from './node-store.ts';

const config = commandConfig();
const start = config.world.anchorRealMs;

async function setup(path: string, wall: () => number) {
  const storage = await openNodeStore(path);
  return createPersistentGameApplication({
    versions: versionsFor(config), engine: createProductionFishingEngine(), storage, storageDomain: 'app-tests',
    identity: { newId: randomUUID, seed32: () => 89 },
    clock: { wallNowMs: wall, monotonicNowMs: () => 0 },
  });
}

test('LIFE-T02: file reopen synthesizes a single offline session and initializes with the committed report', async t => {
  const path = await mkdtemp(join(tmpdir(), 'idle-fishing-be009-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  let wall = start;
  const first = await setup(path, () => wall);
  unwrap(await first.initialize());
  const { revision, nextSeq } = first.read.commandMetadata();
  unwrap(await first.dispatch({ seq: nextSeq, expectedRevision: revision, command: { type: 'START_FISHING' } }));
  wall += 10000;
  const second = await setup(path, () => wall);
  const resumed = unwrap(await second.initialize());
  assert.equal(resumed.state, 'RUNNING');
  assert.equal(resumed.reportIds.length, 1);
  const report = unwrap(second.read.reports({ limit: 10 })).items[0];
  assert.equal(report.id, resumed.reportIds[0]);
  assert.equal(report.acc.fishingMs, 10000);
  assert.deepEqual(unwrap(await second.initialize()).reportIds, []);
  assert.equal(unwrap((await setup(path, () => wall)).read.reports({ limit: 10 })).items.length, 0);
});

test('CLOCK-T03: startup rejects a backward wall even one millisecond within online tolerance', async t => {
  const path = await mkdtemp(join(tmpdir(), 'idle-fishing-be009-'));
  t.after(() => rm(path, { force: true, recursive: true }));
  const first = await setup(path, () => start);
  unwrap(await first.initialize());
  let wall = start - 1;
  const second = await setup(path, () => wall);
  const init = await second.initialize();
  assert.equal(init.ok, false);
  if (!init.ok) assert.equal(init.error.code, 'CLOCK_ERROR');
  assert.equal(second.read.commandMetadata().runState, 'ERROR');
  wall = start;
  unwrap(await second.onShow());
  assert.equal(second.read.commandMetadata().runState, 'RUNNING');
});
