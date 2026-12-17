#!/usr/bin/env node
/**
 * CP1 artifact consumer smoke: the SAME approved V2 workflow runs twice on the
 * actual built outputs — the Node dist artifacts and the Cocos ESM dist
 * artifacts. Resolution paths and artifact hashes are printed for evidence.
 * Cocos ESM consumed inside Node is NOT a real-device claim.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, unlink, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(here, '..', '..', '..', '..');

const configText = await readFile(join(repoRoot, 'config/scenarios/if-trade-filter/config.json'), 'utf8');
const manifestText = await readFile(join(repoRoot, 'config/scenarios/if-trade-filter/manifest.json'), 'utf8');

const sha256File = async (path) => createHash('sha256').update(await readFile(path)).digest('hex');
const artifactFacts = async (label, path) => {
  const absolute = resolve(repoRoot, path);
  assert.equal(existsSync(absolute), true, `${label} artifact missing: ${path}`);
  console.log(`ARTIFACT ${label} ${path} sha256=${await sha256File(absolute)}`);
};

function openMemoryDirectory() {
  return mkdtemp(join(tmpdir(), 'iftf-cp1-dist-'));
}

function filePortFor(directory) {
  const entry = (name) => {
    if (!name || name === '.' || name === '..' || name.includes('/') || name.includes('\\') || name.includes(':')) {
      throw new Error('invalid save file name');
    }
    return join(directory, name);
  };
  return {
    async read(name) {
      try { return await readFile(entry(name), 'utf8'); }
      catch (error) { if (error?.code === 'ENOENT') return null; throw error; }
    },
    async write(name, text) {
      await mkdir(directory, { recursive: true });
      const tmp = entry(`.save-${process.pid}-${Math.random().toString(16).slice(2)}.tmp`);
      try {
        await writeFile(tmp, text, 'utf8');
        await rename(tmp, entry(name));
      } finally {
        await rm(tmp, { force: true });
      }
    },
    async remove(name) {
      try { await unlink(entry(name)); }
      catch (error) { if (error?.code !== 'ENOENT') throw error; }
    },
    async list(name) { return readdir(name === '' ? directory : entry(name)); },
  };
}

function serialLock() {
  let tail = Promise.resolve();
  return {
    async run(_domain, task) {
      const previous = tail;
      let release;
      tail = new Promise((resolved) => { release = resolved; });
      await previous;
      try { return await task(); }
      finally { release(); }
    },
  };
}

async function runFlavor(flavor, sdk, binding, gameConfigModule, engineModule) {
  const validated = gameConfigModule.validateConfig(
    { format: 'JSON_TEXT', manifestJson: manifestText, configJson: configText }, 'AUTOMATED_TEST',
  );
  assert.equal(validated.ok, true, `${flavor}: the real V2 package must validate`);
  const resolver = new gameConfigModule.ConfigVersionResolver('AUTOMATED_TEST');
  assert.equal(resolver.register(validated.data).ok, true);
  assert.equal(resolver.activate(validated.data.config.version).ok, true);
  const version = validated.data.config.version;
  const at = validated.data.config.world.anchorRealMs;

  const directory = await openMemoryDirectory();
  try {
    const created = binding.createFilterBoundPersistentApplication({
      versions: resolver,
      engine: engineModule.createProductionFishingEngine(),
      storageDomain: `dist-${flavor}`,
      usage: 'AUTOMATED_TEST',
      clock: { wallNowMs: () => at, monotonicNowMs: () => 0 },
      identity: { newId: () => `id-${flavor}-${Math.random().toString(16).slice(2)}`, seed32: () => 42 },
      adapter: {
        physicalRoot: directory, files: filePortFor(directory), domain: `dist-${flavor}`, lock: serialLock(),
      },
      controlled: { newRoot: directory },
      expectedVersion: { ...version },
    });
    assert.equal(created.ok, true, `${flavor}: binding must accept the disposable domain`);
    const { app, binding: bound } = created.data;
    assert.equal(bound.physicalRoot, directory.toLowerCase());
    const initialized = await app.initialize();
    assert.equal(initialized.ok, true);
    assert.equal(initialized.data.state, 'RUNNING');
    const read = app.read.catchFilter();
    assert.equal(read.ok, true, `${flavor}: the real read API must project the V2 filter`);
    assert.deepEqual(read.data.active, { mode: 'OFF' });
    assert.deepEqual(read.data.limits, { maxPresets: 6, maxRules: 8, maxBodyBytes: 4096 });
    assert.equal(read.data.revision, '0');

    const reopened = binding.createFilterBoundPersistentApplication({
      versions: resolver,
      engine: engineModule.createProductionFishingEngine(),
      storageDomain: `dist-${flavor}`,
      usage: 'AUTOMATED_TEST',
      clock: { wallNowMs: () => at, monotonicNowMs: () => 0 },
      identity: { newId: () => `id2-${flavor}`, seed32: () => 42 },
      adapter: {
        physicalRoot: directory, files: filePortFor(directory), domain: `dist-${flavor}`, lock: serialLock(),
      },
      controlled: { newRoot: directory },
      expectedVersion: { ...version },
    });
    assert.equal(reopened.ok, true);
    await reopened.data.app.initialize();
    assert.deepEqual(reopened.data.app.read.persistence(), app.read.persistence(), `${flavor}: reopen equality`);
    const reopenedRead = reopened.data.app.read.catchFilter();
    assert.equal(reopenedRead.ok, true, `${flavor}: the reopened domain must serve the real read`);
    assert.deepEqual(reopenedRead.data, read.data, `${flavor}: reopen equality for the filter projection`);
    const files = (await readdir(directory)).sort();
    assert.deepEqual(files, ['save_generation.json', 'save_history_meta.json', 'save_slot_0.json'],
      `${flavor}: the real domain files exist after the first confirmed commit`);
    console.log(`PASS flavor=${flavor} initialize=RUNNING read=OK reopen=OK files=${files.join(',')}`);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

// Node artifacts via the real package entry points.
const nodeSdk = await import('@idle-fishing/game-application');
const nodeConfig = await import('@idle-fishing/game-config');
const nodeEngine = await import('@idle-fishing/game-core/engine');
const nodeBinding = await import(pathToFileURL(join(repoRoot, 'packages/game-application/dist/filter-save-binding.js')).href);
for (const specifier of ['@idle-fishing/game-application', '@idle-fishing/game-config', '@idle-fishing/game-core/engine']) {
  console.log(`RESOLUTION flavor=node spec=${specifier} path=${import.meta.resolve(specifier)}`);
}
await artifactFacts('node-application', 'packages/game-application/dist/index.js');
await artifactFacts('node-binding', 'packages/game-application/dist/filter-save-binding.js');
await artifactFacts('node-config', 'packages/game-config/dist/index.js');
await artifactFacts('node-engine', 'packages/game-core/dist/engine/index.js');
await artifactFacts('node-contracts', 'packages/contracts/dist/index.js');
await runFlavor('node', nodeSdk, nodeBinding, nodeConfig, nodeEngine);

// Cocos ESM artifacts consumed by explicit file paths (no bare specifiers).
const cocosSdk = await import(pathToFileURL(join(repoRoot, 'packages/game-application/dist/cocos/index.mjs')).href);
const cocosBinding = await import(pathToFileURL(join(repoRoot, 'packages/game-application/dist/cocos/filter-save-binding.mjs')).href);
const cocosConfig = await import(pathToFileURL(join(repoRoot, 'packages/game-config/dist/cocos/index.mjs')).href);
const cocosEngine = await import(pathToFileURL(join(repoRoot, 'packages/game-core/dist/cocos/engine/index.mjs')).href);
console.log(`RESOLUTION flavor=cocos spec=relative-artifact root=${pathToFileURL(join(repoRoot, 'packages')).href}`);
await artifactFacts('cocos-application', 'packages/game-application/dist/cocos/index.mjs');
await artifactFacts('cocos-binding', 'packages/game-application/dist/cocos/filter-save-binding.mjs');
await artifactFacts('cocos-config', 'packages/game-config/dist/cocos/index.mjs');
await artifactFacts('cocos-engine', 'packages/game-core/dist/cocos/engine/index.mjs');
await runFlavor('cocos-esm', cocosSdk, cocosBinding, cocosConfig, cocosEngine);

console.log('DIST_CONSUMER_PASS node=1 cocos_esm=1');
