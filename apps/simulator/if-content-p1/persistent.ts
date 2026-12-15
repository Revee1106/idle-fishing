import assert from 'node:assert/strict';
import { lstat, mkdtemp, open, readFile, readdir, realpath, rename, rmdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { createPersistentGameApplication, ThreeSlotSaveRepository } from '@idle-fishing/game-application';
import type { SaveDomainLock } from '@idle-fishing/game-application';
import type { FilePort, GameState, VersionResolver } from '@idle-fishing/contracts';
import { sha256, unwrap } from './fixed.ts';
import { observeEngine, SimIdentity, userControls, VirtualClock } from './runtime.ts';
import type { Seed, WriteEvent } from './runtime.ts';

const missing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT';

export async function persistentDomain(
  label: string, versions: VersionResolver, seed: Seed, write: WriteEvent,
) {
  const parent = await realpath(tmpdir());
  const root = await realpath(await mkdtemp(join(parent, 'ifp1-s1-')));
  assert.equal(dirname(root), parent);
  assert(basename(root).startsWith('ifp1-s1-'));
  const entry = (name: string) => {
    assert(/^[a-z0-9][a-z0-9_.-]*$/i.test(name) && basename(name) === name);
    return join(root, name);
  };
  const touched = new Set<string>();
  const files: FilePort = {
    async read(name) {
      try {
        return new TextDecoder('utf8', { fatal: true }).decode(await readFile(entry(name)));
      } catch (error) { if (missing(error)) return null; throw error; }
    },
    async write(name, text) {
      const staging = name + '.tmp';
      const handle = await open(entry(staging), 'wx');
      touched.add(staging);
      try {
        await handle.writeFile(text, 'utf8');
        await handle.sync();
      } finally { await handle.close(); }
      await rename(entry(staging), entry(name));
      touched.add(name);
    },
    async remove(name) {
      try { await unlink(entry(name)); }
      catch (error) { if (!missing(error)) throw error; }
    },
    async list(name) { return readdir(name === '' ? root : entry(name)); },
  };
  let tail: Promise<unknown> = Promise.resolve();
  const lock: SaveDomainLock = {
    run(_domain, task) {
      const next = tail.then(task);
      tail = next.catch(() => undefined);
      return next;
    },
  };
  const clock = new VirtualClock();
  const identity = new SimIdentity(seed);
  const storageDomain = 'ifp1.s1.' + label;
  const repository = new ThreeSlotSaveRepository({
    files, lock, domain: storageDomain, versions, usage: 'SIMULATOR',
    newId: () => identity.newId(), recoveryWall: () => clock.wallNowMs(),
  });
  write({ kind: 'persistent-domain', label, seed, temporaryDirectory: root, repository: 'ThreeSlotSaveRepository' });
  return {
    label, root, clock,
    async open() {
      const observer = observeEngine(write);
      const app = createPersistentGameApplication({
        storage: { files, lock }, versions, identity, clock, storageDomain, engine: observer.engine, usage: 'SIMULATOR',
      });
      const reply = unwrap(await app.initialize(), 'persistent initialize: ' + label);
      assert.equal(reply.state, 'RUNNING');
      write({ kind: 'persistent-init', at: clock.now, label, reply });
      return { app, clock, observer, ...userControls(app, clock, write) };
    },
    async confirmed() {
      const result = await repository.load();
      assert.equal(result.kind, 'VALID', label + ': ' + JSON.stringify(result));
      assert(result.kind === 'VALID');
      return { revision: result.revision, epoch: result.epoch, state: result.state as GameState };
    },
    async close() {
      assert.equal(await realpath(root), root);
      const entries = await readdir(root, { withFileTypes: true });
      const contents = [];
      for (const file of entries) {
        assert(touched.has(file.name) && file.isFile() && !file.isSymbolicLink(), 'Unexpected temporary file');
        const path = entry(file.name);
        assert((await lstat(path)).isFile());
        const bytes = await readFile(path);
        contents.push({ name: file.name, bytes: bytes.length, sha256: sha256(bytes) });
      }
      write({ kind: 'persistent-files', label, contents });
      for (const file of entries) await unlink(entry(file.name));
      await rmdir(root);
    },
  };
}

export type PersistentDomain = Awaited<ReturnType<typeof persistentDomain>>;
export type PersistentPlayer = Awaited<ReturnType<PersistentDomain['open']>>;

