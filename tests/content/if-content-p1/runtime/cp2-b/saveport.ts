/**
 * CP2-B isolated Node file store for ThreeSlotSaveRepository.
 * Adapted from the BE-009 acceptance adapter; test-only, real fs, in-process lock.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, readdir, realpath, rename, rm, unlink } from 'node:fs/promises';
import { basename, join } from 'node:path';

const tails = new Map();
const isMissing = (error) => error && error.code === 'ENOENT';

export async function openNodeStore(path) {
  await mkdir(path, { recursive: true });
  const directory = await realpath(path);
  const entry = (name) => {
    if (!name || name === '.' || name === '..' || basename(name) !== name || /[\\/:]/.test(name)) {
      throw new Error('invalid save file name');
    }
    return join(directory, name);
  };
  return {
    directory,
    files: {
      async read(name) {
        try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await readFile(entry(name))); }
        catch (error) { if (isMissing(error)) return null; throw error; }
      },
      async write(name, text) {
        const target = entry(name);
        const tmp = entry(`.save-${randomUUID()}.tmp`);
        try {
          const handle = await open(tmp, 'wx');
          try {
            await handle.writeFile(text, 'utf8');
            await handle.sync();
          } finally {
            await handle.close();
          }
          await rename(tmp, target);
        } finally {
          await rm(tmp, { force: true });
        }
      },
      async remove(name) {
        try { await unlink(entry(name)); }
        catch (error) { if (!isMissing(error)) throw error; }
      },
      async list(name) {
        return readdir(name === '' ? directory : entry(name));
      },
    },
    lock: {
      async run(_domain, task) {
        const previous = tails.get(directory) ?? Promise.resolve();
        let release;
        const owned = new Promise((resolve) => { release = resolve; });
        tails.set(directory, owned);
        await previous;
        try { return await task(); }
        finally {
          release();
          if (tails.get(directory) === owned) tails.delete(directory);
        }
      },
    },
  };
}
