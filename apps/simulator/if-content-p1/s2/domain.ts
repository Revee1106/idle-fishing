import assert from 'node:assert/strict';
import { lstat, mkdtemp, open, readFile, readdir, realpath, rename, rmdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { createGameApplication, ThreeSlotSaveRepository } from '@idle-fishing/game-application';
import type { SaveDomainLock, GameApplicationOptions } from '@idle-fishing/game-application';
import type { ClockProvider, Command, FilePort, GameState, IdentityProvider, Nat, Result } from '@idle-fishing/contracts';
import { loadPack, sha256, unwrap } from '../fixed.ts';
import { assets, monitor } from './observation.ts';
import type { Evidence } from './observation.ts';

export { loadPack };
export type Pack = ReturnType<typeof loadPack>;

export class Clock implements ClockProvider {
  #time = 0;
  wallNowMs() { return this.#time; }
  monotonicNowMs() { return this.#time; }
  advanceTo(at: number) {
    assert(Number.isSafeInteger(at) && at >= this.#time, 'virtual clock cannot move backwards');
    this.#time = at;
  }
}

export class Identity implements IdentityProvider {
  #next = 0;
  readonly #seed: number;
  constructor(seed: number) { this.#seed = seed; }
  seed32() { return this.#seed; }
  newId() { return 's2.id.' + ++this.#next; }
}

export function memoryFiles(): FilePort {
  const files = new Map<string, string>();
  return {
    async read(path) { return files.get(path) ?? null; },
    async write(path, data) { files.set(path, data); },
    async remove(path) { files.delete(path); },
    async list() { return [...files.keys()].sort(); },
  };
}

const missing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT';

export async function diskFiles(write: Evidence, base: string = tmpdir()) {
  const parent = await realpath(base);
  const root = await realpath(await mkdtemp(join(parent, 'ifp1-s2-')));
  assert.equal(dirname(root), parent);
  assert(basename(root).startsWith('ifp1-s2-'));
  const owned = new Set<string>();
  const path = (name: string) => {
    assert(/^[a-z0-9][a-z0-9_.-]*$/i.test(name) && basename(name) === name, 'unsafe slot name');
    return join(root, name);
  };
  const files: FilePort = {
    async read(name) {
      try { return new TextDecoder('utf8', { fatal: true }).decode(await readFile(path(name))); }
      catch (error) { if (missing(error)) return null; throw error; }
    },
    async write(name, data) {
      const temporary = name + '.tmp';
      const file = await open(path(temporary), 'wx');
      owned.add(temporary);
      try { await file.writeFile(data, 'utf8'); await file.sync(); }
      finally { await file.close(); }
      await rename(path(temporary), path(name));
      owned.add(name);
    },
    async remove(name) {
      assert(owned.has(name) || await lstat(path(name)).then(() => false, missing), 'unexpected slot');
      try { await unlink(path(name)); }
      catch (error) { if (!missing(error)) throw error; }
    },
    async list(name) { return readdir(name === '' ? root : path(name)); },
  };
  return {
    files,
    async close() {
      assert.equal(await realpath(root), root);
      const listed = await readdir(root, { withFileTypes: true });
      for (const file of listed) {
        assert(owned.has(file.name) && file.isFile() && !file.isSymbolicLink(), 'unexpected file in new save domain');
        const bytes = await readFile(path(file.name));
        write({ kind: 'disk-slot', name: file.name, bytes: bytes.length, sha256: sha256(bytes) });
      }
      for (const file of listed) await unlink(path(file.name));
      await rmdir(root);
    },
  };
}

export function domain(pack: Pack, seed: number, key: string, write: Evidence, files = memoryFiles()) {
  assert(Number.isInteger(seed) && seed >= 1 && seed <= 100);
  const clock = new Clock();
  const identity = new Identity(seed);
  const observer = monitor(write);
  let lockTail: Promise<unknown> = Promise.resolve();
  const lock: SaveDomainLock = {
    run(_key, task) {
      const result = lockTail.then(task);
      lockTail = result.catch(() => undefined);
      return result;
    },
  };
  let failNext = false;
  const options = { files, lock, domain: key, versions: pack.resolver, usage: 'SIMULATOR' as const,
    newId: () => identity.newId(), recoveryWall: () => clock.wallNowMs() };
  class ObservedRepository extends ThreeSlotSaveRepository {
    override async commit(state: Readonly<GameState>, expectedRevision: Nat | null) {
      if (failNext) {
        failNext = false;
        const failed = { kind: 'FAILED' as const, detail: 'S2A_C02_CONTROLLED_FAILURE' };
        observer.committed(state, expectedRevision, failed);
        return failed;
      }
      const result = await super.commit(state, expectedRevision);
      observer.committed(state, expectedRevision, result);
      return result;
    }
  }
  const repository: ThreeSlotSaveRepository = new ObservedRepository(options);
  async function start(engine: GameApplicationOptions['engine'] = observer.engine) {
    const app = createGameApplication({ versions: pack.resolver, engine, save: repository,
      deleteEvidence: repository, clock, identity, storageDomain: key, usage: 'SIMULATOR' });
    const result = unwrap(await app.initialize(), 'initialize');
    assert.equal(result.state, 'RUNNING');
    write({ kind: 'initialize', at: clock.wallNowMs(), result });
    return {
      app,
      async dispatch(command: Command) {
        const { revision, nextSeq, runState } = app.read.commandMetadata();
        assert.equal(runState, 'RUNNING', 'player commands require foreground');
        const envelope = { command, expectedRevision: revision, seq: nextSeq };
        const result = await app.dispatch(envelope);
        write({ kind: 'dispatch', at: clock.wallNowMs(), envelope, result });
        return result;
      },
    };
  }
  return {
    start, clock, observer, repository,
    failNextCommit() { failNext = true; },
    async loaded() {
      const result = await repository.load();
      assert(result.kind === 'VALID');
      return { epoch: result.epoch, revision: result.revision, assets: assets(result.state as GameState) };
    },
  };
}

export function verifyNewGame(pack: Pack, player: Awaited<ReturnType<ReturnType<typeof domain>['start']>>) {
  const view = player.app.read;
  assert.equal(view.player().level, '1');
  assert.equal(view.player().gold, '0');
  assert.deepEqual(view.fishing().selection, {
    regionId: pack.config.initial.regionId, positionId: 'pos.p1',
    rodId: pack.config.initial.rodId, lineId: pack.config.initial.lineId, baitId: pack.config.initial.freeBaitId,
  });
  assert.equal(view.inventory().capacity, 30);
  assert.equal(view.inventory().count, 0);
  assert.equal(view.policies().overflow, 'STOP');
  assert.equal(view.policies().replenish.enabled, false);
}

export function requireResult<T>(result: Result<T>, operation: string) {
  return unwrap(result, operation);
}

export type Domain = ReturnType<typeof domain>;
export type Player = Awaited<ReturnType<Domain['start']>>;
