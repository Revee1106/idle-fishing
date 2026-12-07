/**
 * BE-010-R2 / PRECHECK-03, M7, TG, R1-ISS-03: two legal configuration versions
 * over a real VersionResolver and real persistence. The commit order is
 * verified from the physical writes: old-config conclusion first, then the new
 * configuration migration, then ordinary commands. A missing old configuration
 * freezes instead of recomputing.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { AdTarget, Command, FilePort, GameState } from '@idle-fishing/contracts';
import { ThreeSlotSaveRepository, createPersistentGameApplication, type SaveDomainLock } from '../../../packages/game-application/src/index.ts';
import { applyAdReward } from '../../../packages/game-application/src/ad-reward.ts';
import { slots } from '../../../packages/game-application/src/save-format.ts';
import { createProductionFishingEngine, initializeState } from '../../../packages/game-core/src/engine/index.ts';
import { FakeAdProvider, FakeClock, FakeTimers, commandConfig } from '../be-008/fixtures.ts';
import { baseRaw } from '../be-007/fixtures.ts';
import { release } from '../be-003/fixtures.ts';
import { openNodeStore } from '../be-009/node-store.ts';
import {
  R2_DOMAIN, R2_EPOCH, R2_USAGE, adVerifier, attachReport, clone, flush, versionResolver,
} from './r2-fixtures.ts';

const oldCfg = commandConfig();
// A second legal version identity with the same formal content shape.
const newCfg = release(baseRaw(raw => { raw.version.configVersion = 'cfg.r2.next'; }));
const reportId = `${R2_EPOCH}:report:1`;
const start = oldCfg.world.anchorRealMs;

interface Trace { readonly version: string; readonly status: string }

function traced(base: FilePort, log: Trace[]): FilePort {
  return {
    read: (name) => base.read(name),
    list: (name) => base.list(name),
    remove: (name) => base.remove(name),
    async write(name, text) {
      await base.write(name, text);
      if (!slots.includes(name as typeof slots[number])) return;
      try {
        const envelope = JSON.parse(text) as { payload: string };
        const state = JSON.parse(envelope.payload) as GameState;
        log.push({ version: state.version.configVersion, status: state.ads.request?.status ?? 'NONE' });
      } catch { /* not a slot payload */ }
    },
  };
}

interface Seeded {
  readonly dir: string;
  readonly files: FilePort;
  readonly lock: SaveDomainLock;
  dispose(): Promise<void>;
}

async function seedChain(build: (state: GameState) => GameState[]): Promise<Seeded> {
  const dir = await mkdtemp(join(tmpdir(), 'idle-fishing-be010-r2-ver-'));
  const store = await openNodeStore(dir);
  const versions = versionResolver(oldCfg);
  const repo = new ThreeSlotSaveRepository({
    domain: R2_DOMAIN, files: store.files, lock: store.lock, versions,
    newId: randomUUID, usage: R2_USAGE, adRewardVerifier: adVerifier(versions),
  });
  assert.equal((await repo.beginEpoch(R2_EPOCH)).ok, true);
  const base = initializeState(oldCfg, { playerId: 'r2.player', saveEpoch: R2_EPOCH, rootSeed: 89, at: start });
  let revision: string | null = null;
  for (const state of build(base)) {
    const result = await repo.commit(state, revision);
    assert.equal(result.kind, 'COMMITTED', JSON.stringify(result));
    revision = result.kind === 'COMMITTED' ? result.revision : revision;
  }
  return { dir, files: store.files, lock: store.lock, dispose: async () => { await rm(dir, { recursive: true, force: true }); } };
}

function adStates(base: GameState, finalStatus: 'COMPLETED' | 'REWARDED' | 'SHOWING'): GameState[] {
  attachReport(base, oldCfg);
  const created = clone(base);
  created.ads.nextSeq = '2';
  created.ads.request = {
    id: `${R2_EPOCH}:ad:1`, seq: '1', expiresAt: created.cursorMs + 60_000,
    target: { kind: 'GOLD', reportId }, status: 'CREATED', createdAt: created.cursorMs,
    quotaDay: created.ads.quotaDay, quotaGroup: 'GOLD', configVersion: created.version.configVersion,
    reward: created.reports[reportId].adRewardGold,
  };
  created.stateRevision = '1';
  const showing = clone(created);
  showing.ads.request!.status = 'SHOWING';
  showing.stateRevision = '2';
  if (finalStatus === 'SHOWING') return [base, created, showing];
  const completed = clone(showing);
  completed.ads.request!.status = 'COMPLETED';
  completed.ads.request!.completedAt = completed.cursorMs + 100;
  completed.stateRevision = '3';
  if (finalStatus === 'COMPLETED') return [base, created, showing, completed];
  const rewarded = applyAdReward(completed, versionResolver(oldCfg), R2_USAGE);
  return [base, created, showing, completed, rewarded];
}

interface AppKit {
  readonly app: ReturnType<typeof createPersistentGameApplication>;
  readonly clock: FakeClock;
  readonly ad: FakeAdProvider;
  readonly timers: FakeTimers;
  readonly resolver: ReturnType<typeof versionResolver>;
  readonly log: Trace[];
  send(command: Command): Promise<{ ok: boolean }>;
  begin(target: AdTarget): Promise<{ ok: boolean; data?: { adRequestId?: string } } & Record<string, unknown>>;
  physical(): Promise<GameState | undefined>;
}

function openApp(seeded: Seeded, options: { oldRegistered: boolean; current?: typeof oldCfg; files?: FilePort }): AppKit {
  const log: Trace[] = [];
  const files = traced(options.files ?? seeded.files, log);
  const clock = new FakeClock(start);
  const ad = new FakeAdProvider();
  const resolver = versionResolver(options.current ?? newCfg, options.oldRegistered ? [newCfg, oldCfg] : []);
  const timers = new FakeTimers();
  const app = createPersistentGameApplication({
    versions: resolver, engine: createProductionFishingEngine(), storage: { files, lock: seeded.lock },
    storageDomain: R2_DOMAIN, identity: { newId: randomUUID, seed32: () => 89 },
    clock, ad, timers, usage: R2_USAGE,
  });
  const send = async (command: Command): Promise<{ ok: boolean }> => {
    const meta = app.read.commandMetadata();
    return app.dispatch({ seq: meta.nextSeq, expectedRevision: meta.revision, command });
  };
  return {
    app, clock, ad, timers, resolver, log, send,
    begin: (target) => send({ type: 'BEGIN_AD', target }) as Promise<{ ok: boolean; data?: { adRequestId?: string } }>,
    physical: async () => {
      const dir = seeded.dir;
      const store = await openNodeStore(dir);
      const records = await Promise.all(slots.map(async (name, slot) => {
        const raw = await store.files.read(name);
        if (raw === null) return undefined;
        const envelope = JSON.parse(raw) as { revision: string; payload: string };
        return { revision: BigInt(envelope.revision), state: JSON.parse(envelope.payload) as GameState };
      }));
      return records.filter((entry): entry is { revision: bigint; state: GameState } => entry !== undefined)
        .sort((a, b) => (a.revision < b.revision ? 1 : -1))[0]?.state;
    },
  };
}

test('R2-04 ORDER: an old COMPLETED pays the old locked reward, then migrates, then commands open', async t => {
  assert.notEqual(newCfg.version.configVersion, oldCfg.version.configVersion);
  const seeded = await seedChain(base => adStates(base, 'COMPLETED'));
  const kit = openApp(seeded, { oldRegistered: true });
  t.after(() => seeded.dispose());
  assert.ok((await kit.app.initialize()).ok);
  assert.equal(kit.app.read.adStatus()?.status, 'REWARDED');
  assert.equal(kit.app.read.player().gold, '101', 'the old locked report value is paid once');
  const newest = (await kit.physical())!;
  assert.equal(newest.version.configVersion, newCfg.version.configVersion, 'migrated to the current version');
  assert.equal(newest.ads.request!.status, 'REWARDED');
  assert.equal(newest.reports[reportId].adClaimed, true);
  assert.equal(newest.ledger.filter(entry => entry.reason === 'AD').length, 1);
  const sequence = kit.log.map(entry => `${entry.version}:${entry.status}`);
  const rewardAt = sequence.indexOf(`${oldCfg.version.configVersion}:REWARDED`);
  const migrateAt = sequence.findIndex((entry, index) =>
    index > rewardAt && entry === `${newCfg.version.configVersion}:REWARDED`);
  assert.ok(rewardAt >= 0, sequence.join(' -> '));
  assert.ok(migrateAt > rewardAt, sequence.join(' -> '));
  assert.ok((await kit.send({ type: 'START_FISHING' })).ok);
  assert.ok(kit.log.filter(entry => entry.version === newCfg.version.configVersion).length >= 2,
    'the command committed under the new version after migration');
  console.log('R2-04 ORDER', JSON.stringify({ sequence }));
});

test('R2-04 SHOWING: an old SHOWING request is legally terminated before migration', async t => {
  const seeded = await seedChain(base => adStates(base, 'SHOWING'));
  const kit = openApp(seeded, { oldRegistered: true });
  t.after(() => seeded.dispose());
  assert.ok((await kit.app.initialize()).ok);
  assert.equal(kit.app.read.adStatus()?.status, 'FAILED');
  assert.equal(kit.app.read.adStatus()?.failureCode, 'AD_ABANDONED');
  assert.equal(kit.app.read.player().gold, '100', 'a cold SHOWING request is never paid');
  assert.equal((await kit.physical())!.version.configVersion, newCfg.version.configVersion);
  const sequence = kit.log.map(entry => `${entry.version}:${entry.status}`);
  assert.ok(sequence.includes(`${oldCfg.version.configVersion}:FAILED`), sequence.join(' -> '));
  assert.ok(sequence.includes(`${newCfg.version.configVersion}:FAILED`), sequence.join(' -> '));
});

test('R2-04 REWARDED: a confirmed REWARDED migrates without paying twice', async t => {
  const seeded = await seedChain(base => adStates(base, 'REWARDED'));
  const kit = openApp(seeded, { oldRegistered: true });
  t.after(() => seeded.dispose());
  assert.ok((await kit.app.initialize()).ok);
  assert.equal(kit.app.read.adStatus()?.status, 'REWARDED');
  assert.equal(kit.app.read.player().gold, '101');
  const newest = (await kit.physical())!;
  assert.equal(newest.version.configVersion, newCfg.version.configVersion);
  assert.equal(newest.ledger.filter(entry => entry.reason === 'AD').length, 1, 'no duplicate reward on migration');
});

test('R2-04 MISSING: a missing old configuration freezes instead of recomputing', async t => {
  const seeded = await seedChain(base => adStates(base, 'COMPLETED'));
  const kit = openApp(seeded, { oldRegistered: false });
  t.after(() => seeded.dispose());
  assert.ok((await kit.app.initialize()).ok);
  const persistence = kit.app.read.persistence();
  assert.equal(persistence.status, 'FROZEN');
  assert.equal(persistence.status === 'FROZEN' ? persistence.reason : '', 'VERSION_UNSUPPORTED');
  assert.equal(kit.app.read.adStatus(), undefined, 'no business projection over a frozen save');
  assert.equal((await kit.physical())!.ads.request!.status, 'COMPLETED', 'the old version stays physically untouched');
});

test('R2-04 SAME-PROCESS: a frozen COMPLETED reward finishes in the old version then migrates', async t => {
  const seeded = await seedChain(base => { attachReport(base, oldCfg); return [base]; });
  // The next REWARDED candidate write is definitively rejected.
  let armed = true;
  const faulted: FilePort = {
    read: (name) => seeded.files.read(name),
    list: (name) => seeded.files.list(name),
    remove: (name) => seeded.files.remove(name),
    async write(name, text) {
      if (armed && slots.includes(name as typeof slots[number])) {
        const envelope = JSON.parse(text) as { payload: string };
        const state = JSON.parse(envelope.payload) as GameState;
        if (state.ads.request?.status === 'REWARDED') {
          armed = false;
          throw new Error('injected: reward candidate write rejected');
        }
      }
      await seeded.files.write(name, text);
    },
  };
  const kit = openApp(seeded, { oldRegistered: true, current: oldCfg, files: faulted });
  t.after(() => seeded.dispose());
  assert.ok((await kit.app.initialize()).ok);
  const created = await kit.begin({ kind: 'GOLD', reportId });
  assert.ok(created.ok, JSON.stringify(created));
  const id = created.data!.adRequestId!;
  kit.timers.runDelay(0);
  assert.ok((await kit.app.tick()).ok);
  kit.clock.advance(100);
  kit.ad.emit(id, { result: 'COMPLETED', receivedAtMonotonicMs: kit.clock.monotonicNowMs(), receivedAtWallMs: kit.clock.wallNowMs() });
  await kit.app.tick();
  await flush(4);
  const frozen = kit.app.read.persistence();
  assert.equal(frozen.status, 'FROZEN', JSON.stringify(frozen));
  assert.equal((await kit.physical())!.ads.request!.status, 'COMPLETED', 'the confirmed COMPLETED stays intact');
  assert.equal((await kit.physical())!.version.configVersion, oldCfg.version.configVersion);
  // The platform is not replayed and the old rights are kept.
  assert.equal(kit.ad.targets.length, 1);
  kit.resolver.setCurrent(newCfg);
  const recovered = await kit.app.recoverSave({ mode: 'STANDARD' });
  assert.equal(recovered.outcome, 'RECOVERED_VALID', JSON.stringify(recovered));
  assert.equal(kit.app.read.adStatus()?.status, 'REWARDED');
  assert.equal(kit.app.read.player().gold, '101');
  const newest = (await kit.physical())!;
  assert.equal(newest.version.configVersion, newCfg.version.configVersion);
  assert.equal(newest.ads.request!.status, 'REWARDED');
  assert.equal(newest.ledger.filter(entry => entry.reason === 'AD').length, 1);
  const sequence = kit.log.map(entry => `${entry.version}:${entry.status}`);
  const oldReward = sequence.indexOf(`${oldCfg.version.configVersion}:REWARDED`);
  const migrated = sequence.findIndex((entry, index) => index > oldReward && entry === `${newCfg.version.configVersion}:REWARDED`);
  assert.ok(oldReward >= 0 && migrated > oldReward, sequence.join(' -> '));
  assert.ok((await kit.send({ type: 'START_FISHING' })).ok);
  console.log('R2-04 SAME-PROCESS', JSON.stringify({ sequence, gold: newest.gold }));
});
