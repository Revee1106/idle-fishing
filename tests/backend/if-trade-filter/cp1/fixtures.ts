/**
 * IF-TRADE-FILTER CP1-R1 fixtures.
 *
 * Loads the REAL committed configuration packs (V1 if-content-p1 and V2
 * if-trade-filter) from this checkout, builds version resolvers for the
 * approved usages, and provides disposable memory/file adapters for the real
 * ThreeSlotSaveRepository. Bound repositories are minted only through the
 * validated binding entry; unbound ones model the legacy V1 domain.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, readFile, readdir, realpath, rename, rm, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  ConfigRawInput, ConfigUsage, FilePort, GameState, Id, Version, VersionResolver,
} from '@idle-fishing/contracts';
import {
  canonicalStringify, ConfigVersionResolver, validateConfig,
} from '../../../../packages/game-config/src/index.ts';
import { initializeState } from '../../../../packages/game-core/src/engine/index.ts';
import { ThreeSlotSaveRepository, type SaveDomainLock } from '../../../../packages/game-application/src/index.ts';
import {
  createFilterSaveBinding, resetFilterSaveBindingRegistry,
} from '../../../../packages/game-application/src/filter-save-binding.ts';

const here = dirname(fileURLToPath(import.meta.url));
export const repoRoot = resolve(here, '..', '..', '..', '..');

export function readText(relative: string): string {
  return readFileSync(join(repoRoot, relative), 'utf8');
}

export function readJson<T = unknown>(relative: string): T {
  return JSON.parse(readText(relative)) as T;
}

export const V1_PATHS = Object.freeze({
  identity: 'config/rules/if-content-p1/identity.json',
  rules: 'config/rules/if-content-p1/rules.json',
  content: 'config/content/if-content-p1/content.json',
  tool: 'tools/if-content-p1/pack/build-pack.mjs',
  config: 'config/scenarios/if-content-p1/config.json',
  manifest: 'config/scenarios/if-content-p1/manifest.json',
  report: 'config/scenarios/if-content-p1/validation-report.json',
});

export const V2_PATHS = Object.freeze({
  identity: 'config/rules/if-trade-filter/identity.json',
  rules: 'config/rules/if-trade-filter/rules.json',
  tool: 'tools/if-trade-filter/pack/build-pack.mjs',
  config: 'config/scenarios/if-trade-filter/config.json',
  manifest: 'config/scenarios/if-trade-filter/manifest.json',
  report: 'config/scenarios/if-trade-filter/validation-report.json',
});

export const V2_VERSION: Version = Object.freeze({
  schemaVersion: 2, configVersion: 'if.filter.0.1.0', engineVersion: 'engine.filter.0.1',
});

export function memoPack(relative: { config: string; manifest: string }): ConfigRawInput {
  return { format: 'JSON_TEXT', manifestJson: readText(relative.manifest), configJson: readText(relative.config) };
}

export function validateRealPack(
  which: 'v1' | 'v2', usage: ConfigUsage,
): ReturnType<typeof validateConfig> {
  return validateConfig(memoPack(which === 'v1' ? V1_PATHS : V2_PATHS), usage);
}

export function v2Pack(usage: ConfigUsage = 'AUTOMATED_TEST') {
  const result = validateRealPack('v2', usage);
  if (!result.ok) throw new Error(`V2 pack rejected for ${usage}: ${JSON.stringify(result.error.issues.slice(0, 3))}`);
  return result.data;
}

export function v1Pack(usage: ConfigUsage = 'SIMULATOR') {
  const result = validateRealPack('v1', usage);
  if (!result.ok) throw new Error(`V1 pack rejected for ${usage}: ${JSON.stringify(result.error.issues.slice(0, 3))}`);
  return result.data;
}

function resolverOf(
  usage: ConfigUsage,
  packs: Array<ReturnType<typeof v2Pack>>,
  activate: number,
): ConfigVersionResolver {
  const resolver = new ConfigVersionResolver(usage);
  for (const pack of packs) {
    const registered = resolver.register(pack);
    assert.equal(registered.ok, true, 'fixture pack must register');
  }
  const target = packs[activate]!;
  const activated = resolver.activate(target.config.version);
  assert.equal(activated.ok, true, 'fixture pack must activate');
  return resolver;
}

/** V2-only resolver (AUTOMATED_TEST, V2 activated). */
export function versionsV2(): ConfigVersionResolver {
  return resolverOf('AUTOMATED_TEST', [v2Pack('AUTOMATED_TEST')], 0);
}

/** Both packs registered under AUTOMATED_TEST with V2 activated. */
export function versionsMixed(): ConfigVersionResolver {
  return resolverOf('AUTOMATED_TEST', [v2Pack('AUTOMATED_TEST'), v1Pack('AUTOMATED_TEST')], 0);
}

/** Both packs registered under AUTOMATED_TEST with the V1 pack activated. */
export function versionsV2RegisteredV1Active(): ConfigVersionResolver {
  return resolverOf('AUTOMATED_TEST', [v2Pack('AUTOMATED_TEST'), v1Pack('AUTOMATED_TEST')], 1);
}

/** V1-only resolver (SIMULATOR) proving the legacy pack still works. */
export function versionsV1(usage: ConfigUsage = 'SIMULATOR'): ConfigVersionResolver {
  return resolverOf(usage, [v1Pack(usage)], 0);
}

export function v1Initial(saveEpoch = 'epoch.cp1'): GameState {
  const pack = v1Pack('AUTOMATED_TEST');
  return initializeState(pack.config, {
    playerId: 'player.cp1', saveEpoch, rootSeed: 89, at: pack.config.world.anchorRealMs,
  });
}

export function v2Initial(saveEpoch = 'epoch.cp1'): GameState {
  const pack = v2Pack('AUTOMATED_TEST');
  return initializeState(pack.config, {
    playerId: 'player.cp1', saveEpoch, rootSeed: 89, at: pack.config.world.anchorRealMs,
  });
}

export function clone<T>(value: T): T {
  return JSON.parse(canonicalStringify(value)) as T;
}

export interface MemoryStore {
  files: FilePort;
  data: Map<string, string>;
}

export function memoryStore(seed?: Map<string, string>): MemoryStore {
  const data = seed ?? new Map<string, string>();
  return {
    data,
    files: {
      read: async path => data.get(path) ?? null,
      write: async (path, text) => { data.set(path, text); },
      remove: async path => { data.delete(path); },
      list: async () => [...data.keys()],
    },
  };
}

export function memoryLock(): SaveDomainLock {
  return { run: async (_domain, task) => task() };
}

/** A bound V2 repository minted only through the validated binding entry. */
export function makeBoundRepo(
  store: { files: FilePort },
  options: { domain?: string; versions?: VersionResolver; usage?: ConfigUsage; physicalRoot?: string } = {},
): ThreeSlotSaveRepository {
  const domain = options.domain ?? 'cp1-bound';
  const versions = options.versions ?? versionsV2();
  const usage = (options.usage ?? 'AUTOMATED_TEST') as ConfigUsage;
  const physicalRoot = options.physicalRoot ?? `E:\\synthetic-host\\${domain}`;
  resetFilterSaveBindingRegistry();
  // R2: the credential binds the real objects, so the fixture proves the exact
  // lock instance it hands to the repository.
  const lock = memoryLock();
  const bound = createFilterSaveBinding(
    { physicalRoot, files: store.files, domain, lock },
    { newRoot: physicalRoot },
    { ...V2_VERSION },
    usage,
  );
  assert.equal(bound.ok, true, 'fixture domain binding must succeed');
  if (!bound.ok) throw new Error(`fixture binding failed: ${JSON.stringify(bound.error)}`);
  return new ThreeSlotSaveRepository({
    domain,
    files: store.files,
    lock,
    versions,
    newId: () => 'token',
    usage,
    binding: bound.data.credential,
  });
}

/** An unbound legacy repository (V1 semantics, no V2 credential). */
export function unboundRepo(
  store: { files: FilePort },
  options: { domain?: string; versions?: VersionResolver; usage?: ConfigUsage } = {},
): ThreeSlotSaveRepository {
  return new ThreeSlotSaveRepository({
    domain: options.domain ?? 'cp1-legacy',
    files: store.files,
    lock: memoryLock(),
    versions: options.versions ?? versionsV1('SIMULATOR'),
    newId: () => 'token',
    usage: (options.usage ?? 'SIMULATOR') as ConfigUsage,
  });
}

export interface FileCall {
  op: 'read' | 'write' | 'remove' | 'list';
  path: string;
}

export function countingFiles(files: FilePort): { files: FilePort; calls: FileCall[] } {
  const calls: FileCall[] = [];
  return {
    calls,
    files: {
      read: async path => { calls.push({ op: 'read', path }); return files.read(path); },
      write: async (path, text) => { calls.push({ op: 'write', path }); return files.write(path, text); },
      remove: async path => { calls.push({ op: 'remove', path }); return files.remove(path); },
      list: async path => { calls.push({ op: 'list', path }); return files.list(path); },
    },
  };
}

const tails = new Map<string, Promise<void>>();

/** Directory-backed acceptance adapter (independent disposable domains only). */
export async function openDirectoryStore(path: string): Promise<{ files: FilePort; lock: SaveDomainLock; directory: string }> {
  await mkdir(path, { recursive: true });
  const directory = await realpath(path);
  const entry = (name: string) => {
    if (!name || name === '.' || name === '..' || name.includes('\\') || name.includes('/') || name.includes(':')) {
      throw new Error('invalid save file name');
    }
    return join(directory, name);
  };
  const filePort: FilePort = {
    async read(name) {
      try {
        return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await readFile(entry(name)));
      } catch (error) {
        if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return null;
        throw error;
      }
    },
    async write(name, text) {
      const target = entry(name);
      const tmp = entry(`.save-${randomUUID()}.tmp`);
      try {
        await writeFile(tmp, text, 'utf8');
        await rename(tmp, target);
      } finally {
        await rm(tmp, { force: true });
      }
    },
    async remove(name) {
      try { await unlink(entry(name)); }
      catch (error) { if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') throw error; }
    },
    async list(name) {
      return readdir(name === '' ? directory : entry(name));
    },
  };
  const lock: SaveDomainLock = {
    async run(_domain, task) {
      const previous = tails.get(directory) ?? Promise.resolve();
      let release!: () => void;
      const owned = new Promise<void>(resolved => { release = resolved; });
      tails.set(directory, owned);
      await previous;
      try { return await task(); }
      finally {
        release();
        if (tails.get(directory) === owned) tails.delete(directory);
      }
    },
  };
  return { files: filePort, lock, directory };
}

export interface Snapshot {
  files: Record<string, string>;
  listing: string[];
}

/** Independent read-only snapshot (verifier-side; never through the app port). */
export async function snapshotDirectory(path: string): Promise<Snapshot> {
  const listing = (await readdir(path)).sort();
  const files: Record<string, string> = {};
  for (const name of listing) {
    const target = join(path, name);
    if ((await stat(target)).isFile()) files[name] = await readFile(target, 'utf8');
  }
  return { files, listing };
}

export function disposeDirectory(path: string): Promise<void> {
  return rm(path, { recursive: true, force: true });
}

export const identityProvider = { newId: (): Id => randomUUID(), seed32: (): number => 89 };

export function clockAt(wallMs: number, monotonic = 0) {
  return { wallNowMs: () => wallMs, monotonicNowMs: () => monotonic };
}

export function unwrap<T>(result: { ok: true; data: T } | { ok: false; error: unknown }): T {
  if (!result.ok) throw new Error(`unexpected failure: ${JSON.stringify(result.error)}`);
  return result.data;
}

export const SIX_DOMAIN_FILES = Object.freeze([
  'save_slot_0.json', 'save_slot_1.json', 'save_slot_2.json',
  'save_generation.json', 'save_history_meta.json', 'save_tx_state.json',
]);
