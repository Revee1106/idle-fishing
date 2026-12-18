/**
 * IF-WX-PLAYABLE-V1 independent wechatgame-v1-dev build runner (WX-01).
 *
 * - Stages a fresh, isolated Cocos project inside a NEW directory OUTSIDE the repo
 *   (never touches historical builds, other workspaces, or formal outputs).
 * - Reuses the existing frozen BE-009 runtime sync (CLEAN_SOURCE_BUILD), the existing
 *   DevConfigFixture / app / UI assets, and a COPY of Fe003Dev.scene whose ONLY change
 *   is replacing the boot component binding with WxV1DevBootEntry.
 * - Stages the five wx-v1-dev entry modules from apps/game-client/wx-v1-dev into the
 *   staged project (deterministic import-prefix rewrite for the boot entry only).
 * - Emits an external build provenance record with per-file SHA-256 for inputs and
 *   outputs plus overall digests, and refuses dirty working trees.
 *
 * Usage (from repo root): node apps/game-client/scripts/wx-v1-dev/build.mjs
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  COCOS_VERSION,
  EXPECTED_BE009_SHA,
  FROZEN_BE009_RUNTIME_FINGERPRINT,
  computeBe009InputDigest,
  getActualToolchainMetadata,
  sha256Buffer,
  sha256Text,
  verifyAgainstFrozenBe009Fingerprint,
  verifyBe009GitProvenance,
  verifyRuntimeDistDirectoryParity,
  walkRelativeFiles,
} from '../be009-frozen-fingerprint.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const CLIENT_ROOT = path.resolve(__dirname, '../..');
export const REPO_ROOT = path.resolve(CLIENT_ROOT, '../..');
export const TARGET = 'wechatgame-v1-dev';
export const BUILD_CONFIG_REL = 'apps/game-client/scripts/wx-v1-dev/buildConfig_wechatgame_v1_dev.json';
export const BUILD_CONFIG_PATH = path.join(REPO_ROOT, BUILD_CONFIG_REL);
export const BUILD_PROVENANCE_SCHEMA = 'wx-v1-dev-build-provenance-v1';
export const DEFAULT_COCOS_CREATOR_EXE = 'C:\\ProgramData\\cocos\\editors\\Creator\\3.8.8\\CocosCreator.exe';
export const BOOT_ENTRY_FILE = 'WxV1DevBootEntry.ts';
export const SESSION_MODULE_FILES = ['SessionFilePort.ts', 'SessionLock.ts', 'SessionIdentity.ts', 'SessionClock.ts'];
export const DEV_SOURCE_FILES = [BOOT_ENTRY_FILE, ...SESSION_MODULE_FILES];
export const SCENE_ASSET_REL = 'scenes/Fe003Dev.scene';
export const EXPECTED_BOOT_COMPONENT_ID = 'fe003-dev-boot-comp';
export const SOURCE_BOOT_COMPONENT_TYPE = 'fe003ACShtMLY4/ZlVEMyIR';
export const EXPECTED_APPID = 'touristappid';
export const RUNS_BASE_DIR = path.resolve(REPO_ROOT, '..', 'idle-fishing-wx-v1-dev-runs');

export const ASSET_ALLOWLIST = Object.freeze([
  'resources.meta',
  'resources/textures.meta',
  'resources/textures/white_pixel.png',
  'resources/textures/white_pixel.png.meta',
  'resources/ui.meta',
  'resources/ui',
  'scenes.meta',
  SCENE_ASSET_REL,
  `${SCENE_ASSET_REL}.meta`,
  'scripts.meta',
  'scripts/app.meta',
  'scripts/app',
  'scripts/platform.meta',
  'scripts/platform/PlatformTypes.ts',
  'scripts/platform/PlatformTypes.ts.meta',
  'scripts/platform/WeChatLifecycleProvider.ts',
  'scripts/platform/WeChatLifecycleProvider.ts.meta',
  'scripts/runtime-dist.meta',
  'scripts/runtime-dist',
  'scripts/testing.meta',
  'scripts/testing/DevConfigFixture.ts',
  'scripts/testing/DevConfigFixture.ts.meta',
  'scripts/ui.meta',
  'scripts/ui/CodeFirstFactory.ts',
  'scripts/ui/CodeFirstFactory.ts.meta',
  'scripts/ui/ConfirmDialog.ts',
  'scripts/ui/ConfirmDialog.ts.meta',
  'scripts/ui/GameTheme.ts',
  'scripts/ui/GameTheme.ts.meta',
  'scripts/ui/MainGameShellView.ts',
  'scripts/ui/MainGameShellView.ts.meta',
  'scripts/ui/panels.meta',
  'scripts/ui/panels',
]);

export const FORBIDDEN_STAGED_PATTERNS = Object.freeze([
  /Fe002DevBootEntry/i,
  /Fe003DevBootEntry/i,
  /DevRuntimePorts/i,
  /FaultInjectingFilePort/i,
  /ExperimentalAdProvider/i,
  /MockApplicationApi/i,
  /PlatformVerificationSuite/i,
  /BrowserFilePort/i,
  /WeChatClockProvider/i,
  /WeChatFilePort/i,
  /WebIndexedDbFilePort/i,
  /WeChatFsFilePort/i,
  /SingleWriterSaveCoordinator/i,
  /\/BootEntry\.ts(?:\.meta)?$/i,
  /FormalShellView/i,
  /OverviewPage/i,
  /PlatformPage/i,
  /PageRouter/i,
  /ResponsiveCanvas/i,
  /SharedCoreBridge/i,
  /Fe002Dev\.scene/i,
  /Boot\.scene/i,
  /spike_fixture\.json/i,
  /spike_badge\.png/i,
]);

const FORBIDDEN_OUTPUT_MARKERS = Object.freeze([
  'Fe003DevBootEntry',
  'Fe002DevBootEntry',
  '__FE003_DEV_HARNESS__',
  '__FE002_DEV_HARNESS__',
  '__SPIKE_HARNESS__',
  'armNextFileFault',
  'setClockOffsets',
  'inspectDomainFiles',
  'writeRawDomainFile',
  'createSecondaryInstance',
  'triggerPlatformHide',
  'confirmDialog',
  'FaultInjectingFilePort',
  'ExperimentalAdProvider',
  'ExperimentalAdStubCoordinator',
  'MockApplicationApi',
  'DevRuntimePorts',
  'DevMemorySaveRepository',
  'DevFakeAdCoordinator',
  'DevControllableClock',
  'VirtualClockProvider',
  'MemoryFilePort',
  'PlatformVerificationSuite',
  'BrowserFilePort',
  'createControlledOfflineReportFixture',
  'createIsolatedDevGameApplication',
  'createExplicitDevMockShell',
]);

const FORBIDDEN_MAIN_BUNDLE_IO = Object.freeze([
  'getFileSystemManager',
  'USER_DATA_PATH',
  'WeChatFsFilePort',
  'WebIndexedDbFilePort',
  'wx.setStorage',
  'wx.getStorage',
  'localStorage',
  'indexedDB',
  'wx.login',
]);

export const REQUIRED_BOOT_SYMBOLS = Object.freeze([
  'WxV1DevBootEntry',
  'SessionFilePort',
  'SessionLock',
  'SessionIdentity',
  'SessionClock',
  'createPersistentGameApplication',
  'createProductionFishingEngine',
  'ThreeSlotSaveRepository',
  'buildValidatedDevConfigPack',
]);

const COCOS_BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function sha256FileChunked(filePath) {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.allocUnsafe(64 * 1024);
    let bytesRead;
    while ((bytesRead = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(bytesRead === buf.length ? buf : buf.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

export function compressCocosUuid(uuid) {
  const hex = String(uuid).replace(/-/g, '').toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(hex)) {
    throw new Error(`Invalid Cocos UUID: ${uuid}`);
  }
  let out = hex.slice(0, 5);
  for (let i = 5; i < 32; i += 3) {
    const value = parseInt(hex.slice(i, i + 3), 16);
    out += COCOS_BASE64[value >> 6] + COCOS_BASE64[value & 63];
  }
  return out;
}

export function readBootMetaUuid() {
  const metaPath = path.join(CLIENT_ROOT, 'wx-v1-dev', `${BOOT_ENTRY_FILE}.meta`);
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  if (!meta || meta.importer !== 'typescript' || typeof meta.uuid !== 'string') {
    throw new Error(`Invalid boot entry meta: ${metaPath}`);
  }
  return meta.uuid;
}

export function buildStagedSceneText(sourceText) {
  const original = JSON.parse(sourceText);
  if (!Array.isArray(original)) throw new Error('Fe003Dev.scene is not a JSON array');
  const matches = [];
  for (let i = 0; i < original.length; i += 1) {
    const obj = original[i];
    if (obj && typeof obj === 'object' && obj._id === EXPECTED_BOOT_COMPONENT_ID) matches.push(i);
  }
  if (matches.length !== 1) {
    throw new Error(`Expected exactly one boot component (${EXPECTED_BOOT_COMPONENT_ID}), found ${matches.length}`);
  }
  const index = matches[0];
  const sourceType = original[index].__type__;
  if (sourceType !== SOURCE_BOOT_COMPONENT_TYPE) {
    throw new Error(`Unexpected source boot component type: ${sourceType}`);
  }
  const newType = compressCocosUuid(readBootMetaUuid());
  const staged = JSON.parse(sourceText);
  staged[index].__type__ = newType;
  const stagedText = JSON.stringify(staged, null, 2) + '\n';

  const reparsed = JSON.parse(stagedText);
  reparsed[index].__type__ = sourceType;
  if (JSON.stringify(reparsed) !== JSON.stringify(original)) {
    throw new Error('Staged scene changed more than the boot component binding');
  }
  return { stagedText, sourceBootType: sourceType, stagedBootType: newType };
}

export function transformBootEntrySource(source) {
  let rewrites = 0;
  const staged = source.replace(/from\s+(['"])\.\.\/assets\/scripts\//g, (match, quote) => {
    rewrites += 1;
    return `from ${quote}../`;
  });
  if (rewrites === 0) throw new Error('Boot entry import rewrite matched zero imports');
  if (/\.\.\/assets\/scripts\//.test(staged)) {
    throw new Error('Boot entry still contains unstaged ../assets/scripts/ import after rewrite');
  }
  return { staged, rewrites };
}

export function isPathInside(parent, child) {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function walkRel(baseDir, dir) {
  return walkRelativeFiles(dir, baseDir);
}

export function listRepoInputRelPaths() {
  const paths = [];
  for (const name of DEV_SOURCE_FILES) {
    paths.push(`apps/game-client/wx-v1-dev/${name}`);
    paths.push(`apps/game-client/wx-v1-dev/${name}.meta`);
  }
  paths.push('apps/game-client/scripts/wx-v1-dev/build.mjs');
  paths.push('apps/game-client/scripts/wx-v1-dev/verify.mjs');
  paths.push(BUILD_CONFIG_REL);
  paths.push('apps/game-client/scripts/sync-be009-runtime.mjs');
  paths.push('apps/game-client/scripts/be009-frozen-fingerprint.mjs');
  paths.push('apps/game-client/package.json');
  paths.push('apps/game-client/tsconfig.json');
  paths.push('package.json');
  paths.push('package-lock.json');
  paths.push('tsconfig.base.json');
  paths.push('tsconfig.test.json');
  paths.push('tsconfig.cocos-consumer.json');

  for (const rel of ['apps/game-client/.creator', 'apps/game-client/settings', 'apps/game-client/profiles']) {
    const abs = path.join(REPO_ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    for (const sub of walkRel(REPO_ROOT, abs)) paths.push(sub);
  }

  const assetsRoot = path.join(CLIENT_ROOT, 'assets');
  for (const rel of ASSET_ALLOWLIST) {
    const abs = path.join(assetsRoot, rel);
    if (!fs.existsSync(abs)) {
      throw new Error(`Missing allowlisted asset: apps/game-client/assets/${rel}`);
    }
    const stat = fs.statSync(abs);
    if (stat.isDirectory()) {
      for (const sub of walkRel(assetsRoot, abs)) paths.push(`apps/game-client/assets/${sub}`);
    } else {
      paths.push(`apps/game-client/assets/${rel}`);
    }
  }
  return Array.from(new Set(paths)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export function collectRepoInputs() {
  const rels = listRepoInputRelPaths();
  const files = rels.map((relativePath) => {
    const full = path.join(REPO_ROOT, relativePath);
    if (!fs.existsSync(full)) throw new Error(`Missing repo input file: ${relativePath}`);
    const buf = fs.readFileSync(full);
    return { relativePath, bytes: buf.length, sha256: sha256Buffer(buf) };
  });
  return files;
}

export function computeInputDigest(inputFiles, toolchain) {
  const lines = [
    `target=${TARGET}`,
    `node=${toolchain.node}`,
    `ts=${toolchain.typescript}`,
    `tscSha256=${toolchain.typescriptCompilerSha256 ?? 'missing'}`,
    `cocos=${toolchain.cocosCreator}`,
    `cocosExeSha256=${toolchain.cocosCreatorExeSha256 ?? 'missing'}`,
  ];
  for (const f of inputFiles) lines.push(`${f.sha256}  ${f.relativePath}`);
  return sha256Text(lines.join('\n') + '\n');
}

export function collectDirInventory(dir) {
  const rels = walkRelativeFiles(dir, dir);
  const entries = rels.map((relativePath) => {
    const full = path.join(dir, relativePath);
    return { relativePath, bytes: fs.statSync(full).size, sha256: sha256FileChunked(full) };
  });
  entries.sort((a, b) => (a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0));
  const totalBytes = entries.reduce((sum, e) => sum + e.bytes, 0);
  const bundleDigestSha256 = sha256Text(entries.map((e) => `${e.sha256}  ${e.relativePath}`).join('\n') + '\n');
  return { entries, fileCount: entries.length, totalBytes, bundleDigestSha256 };
}

/**
 * Deterministic staged assets manifest: every file the staged Cocos assets/ tree
 * must contain (before Cocos runs), with exact bytes/sha256.
 */
export function computeExpectedStagingAssets() {
  const assetsRoot = path.join(CLIENT_ROOT, 'assets');
  const entries = [];
  const sceneSourceText = fs.readFileSync(path.join(assetsRoot, SCENE_ASSET_REL), 'utf8');
  const scene = buildStagedSceneText(sceneSourceText);

  for (const rel of ASSET_ALLOWLIST) {
    const abs = path.join(assetsRoot, rel);
    const stat = fs.statSync(abs);
    if (stat.isDirectory()) {
      for (const sub of walkRel(assetsRoot, abs)) {
        const buf = fs.readFileSync(path.join(assetsRoot, sub));
        entries.push({ relativePath: sub, bytes: buf.length, sha256: sha256Buffer(buf) });
      }
    } else {
      let buf;
      if (rel === SCENE_ASSET_REL) {
        buf = Buffer.from(scene.stagedText, 'utf8');
      } else {
        buf = fs.readFileSync(abs);
      }
      entries.push({ relativePath: rel, bytes: buf.length, sha256: sha256Buffer(buf) });
    }
  }

  for (const name of DEV_SOURCE_FILES) {
    const sourcePath = path.join(CLIENT_ROOT, 'wx-v1-dev', name);
    let buf;
    if (name === BOOT_ENTRY_FILE) {
      const transformed = transformBootEntrySource(fs.readFileSync(sourcePath, 'utf8'));
      buf = Buffer.from(transformed.staged, 'utf8');
    } else {
      buf = fs.readFileSync(sourcePath);
    }
    entries.push({
      relativePath: `scripts/wx-v1-dev/${name}`,
      bytes: buf.length,
      sha256: sha256Buffer(buf),
    });
    const metaBuf = fs.readFileSync(path.join(CLIENT_ROOT, 'wx-v1-dev', `${name}.meta`));
    entries.push({
      relativePath: `scripts/wx-v1-dev/${name}.meta`,
      bytes: metaBuf.length,
      sha256: sha256Buffer(metaBuf),
    });
  }

  entries.sort((a, b) => (a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0));
  const totalBytes = entries.reduce((sum, e) => sum + e.bytes, 0);
  const digest = sha256Text(entries.map((e) => `${e.sha256}  ${e.relativePath}`).join('\n') + '\n');
  return { entries, fileCount: entries.length, totalBytes, bundleDigestSha256: digest, scene, sceneSourceText };
}

export function resolveCocosExe() {
  const exe =
    process.env.COCOS_CREATOR_EXE !== undefined ? process.env.COCOS_CREATOR_EXE : DEFAULT_COCOS_CREATOR_EXE;
  if (!exe || !fs.existsSync(exe)) {
    throw new Error(`CocosCreator.exe not found at: ${exe || '<empty>'}`);
  }
  return exe;
}

export function getToolchainRecord() {
  const base = getActualToolchainMetadata(REPO_ROOT);
  const cocosExe = resolveCocosExe();
  const cocosExeSha256 = sha256FileChunked(cocosExe);
  let npm = 'unknown';
  try {
    const res = spawnSync('npm', ['--version'], { cwd: REPO_ROOT, shell: true, encoding: 'utf8' });
    if (res.status === 0 && res.stdout) npm = res.stdout.trim();
  } catch {
    npm = 'unknown';
  }
  return { ...base, npm, cocosCreatorExeSha256: cocosExeSha256 };
}

export function getGitCleanState() {
  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' });
  const branch = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' });
  const status = spawnSync('git', ['status', '--porcelain', '--untracked-files=all'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  if (head.status !== 0 || branch.status !== 0 || status.status !== 0) {
    throw new Error('Failed to inspect git state');
  }
  const dirtyPaths = status.stdout
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter(Boolean);
  return {
    headSha: head.stdout.trim(),
    branch: branch.stdout.trim(),
    clean: dirtyPaths.length === 0,
    dirtyPaths,
  };
}

function copyPathSync(src, dst) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
      copyPathSync(path.join(src, entry.name), path.join(dst, entry.name));
    }
  } else {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
}

function writeFileEnsured(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content);
}

export function assertStagedIsolation(stagingDir) {
  const assetsDir = path.join(stagingDir, 'assets');
  const files = walkRelativeFiles(assetsDir, assetsDir);
  const violations = [];
  for (const f of files) {
    for (const re of FORBIDDEN_STAGED_PATTERNS) {
      if (re.test(f)) violations.push({ file: f, pattern: re.source });
    }
  }
  const devDir = path.join(assetsDir, 'scripts', 'wx-v1-dev');
  const devFiles = fs.existsSync(devDir) ? walkRelativeFiles(devDir, devDir).sort() : [];
  const expectedDev = [...DEV_SOURCE_FILES.flatMap((n) => [n, `${n}.meta`])].sort();
  if (JSON.stringify(devFiles) !== JSON.stringify(expectedDev)) {
    violations.push({ file: 'assets/scripts/wx-v1-dev', pattern: `unexpected file set: ${JSON.stringify(devFiles)}` });
  }
  if (violations.length > 0) {
    throw new Error(`Staged project isolation violations: ${JSON.stringify(violations)}`);
  }
  return { assetFileCount: files.length };
}

export function runStaticArtifactChecks(outputDir) {
  const checks = [];
  const failures = [];
  const add = (name, ok, detail) => {
    checks.push({ name, status: ok ? 'PASS' : 'FAIL', detail });
    if (!ok) failures.push(`${name}: ${detail}`);
  };

  const required = ['game.js', 'game.json', 'project.config.json', 'src/settings.json', 'assets/main/index.js'];
  for (const rel of required) {
    const full = path.join(outputDir, rel);
    add(`required_file:${rel}`, fs.existsSync(full), fs.existsSync(full) ? 'present' : 'missing');
  }
  if (failures.length > 0) return { ok: false, checks, failures };

  let projectConfig = null;
  try {
    projectConfig = JSON.parse(fs.readFileSync(path.join(outputDir, 'project.config.json'), 'utf8'));
    add(
      'project_config_game_and_expected_appid',
      projectConfig.compileType === 'game' && projectConfig.appid === EXPECTED_APPID,
      `compileType=${projectConfig.compileType} appidMatchesExpected=${projectConfig.appid === EXPECTED_APPID}`
    );
  } catch (err) {
    add('project_config_game_and_expected_appid', false, `parse error: ${err.message}`);
  }

  let gameJson = null;
  try {
    gameJson = JSON.parse(fs.readFileSync(path.join(outputDir, 'game.json'), 'utf8'));
    const subpackages = gameJson.subpackages ?? gameJson.subPackages ?? [];
    const devSub = (Array.isArray(subpackages) ? subpackages : []).filter((s) => /fe002|fe003|spike|dev/i.test(JSON.stringify(s)));
    add('game_json_no_dev_subpackages', devSub.length === 0, JSON.stringify(subpackages));
  } catch (err) {
    add('game_json_no_dev_subpackages', false, `parse error: ${err.message}`);
  }

  let settings = null;
  try {
    settings = JSON.parse(fs.readFileSync(path.join(outputDir, 'src/settings.json'), 'utf8'));
    add(
      'launch_scene_is_fe003_dev_copy',
      settings?.launch?.launchScene === `db://assets/${SCENE_ASSET_REL}`,
      `launchScene=${settings?.launch?.launchScene}`
    );
  } catch (err) {
    add('launch_scene_is_fe003_dev_copy', false, `parse error: ${err.message}`);
  }

  const textFiles = [];
  const outFiles = walkRelativeFiles(outputDir, outputDir);
  for (const rel of outFiles) {
    if (!/\.(?:m?js|json|html)$/i.test(rel)) continue;
    if (/^(?:cocos-js|src\/chunks|src\/system\.bundle|src\/polyfills\.bundle|src\/import-map)/i.test(rel)) continue;
    textFiles.push({ rel, text: fs.readFileSync(path.join(outputDir, rel), 'utf8') });
  }
  const markerHits = [];
  for (const marker of FORBIDDEN_OUTPUT_MARKERS) {
    for (const tf of textFiles) {
      if (tf.text.includes(marker)) markerHits.push({ marker, file: tf.rel });
    }
  }
  add(
    'zero_forbidden_dev_control_markers',
    markerHits.length === 0,
    markerHits.length === 0 ? '0 forbidden markers' : JSON.stringify(markerHits.slice(0, 10))
  );

  const mainJs = fs.readFileSync(path.join(outputDir, 'assets/main/index.js'), 'utf8');
  const missingSymbols = REQUIRED_BOOT_SYMBOLS.filter((sym) => !mainJs.includes(sym));
  add(
    'required_boot_and_be009_symbols_present',
    missingSymbols.length === 0,
    missingSymbols.length === 0 ? 'all required symbols present' : `missing=${JSON.stringify(missingSymbols)}`
  );
  const ioHits = FORBIDDEN_MAIN_BUNDLE_IO.filter((token) => mainJs.includes(token));
  add(
    'main_bundle_zero_external_storage_io',
    ioHits.length === 0,
    ioHits.length === 0 ? '0 external storage/file IO tokens in assets/main/index.js' : `hits=${JSON.stringify(ioHits)}`
  );
  add('main_bundle_has_wx_v1_boot_entry', mainJs.includes('WxV1DevBootEntry'), 'WxV1DevBootEntry present in main bundle');

  return { ok: failures.length === 0, checks, failures };
}

function runSyncBe009(runDir) {
  const syncScript = path.join(CLIENT_ROOT, 'scripts', 'sync-be009-runtime.mjs');
  const t0 = Date.now();
  const res = spawnSync(process.execPath, [syncScript, '--build'], {
    cwd: CLIENT_ROOT,
    encoding: 'utf8',
    maxBuffer: 100 * 1024 * 1024,
  });
  const durationMs = Date.now() - t0;
  writeFileEnsured(path.join(runDir, 'logs', 'be009-sync.log'), `${res.stdout || ''}\n${res.stderr || ''}\n`);
  if (res.status !== 0) {
    throw new Error(`sync-be009-runtime.mjs --build failed with exit code ${res.status}`);
  }
  return { exitCode: res.status, durationMs };
}

function verifyBe009RuntimeProvenance(toolchain) {
  const gitRes = verifyBe009GitProvenance(REPO_ROOT);
  if (!gitRes.ok) throw new Error(`BE-009 git provenance failed: ${gitRes.reason}`);
  const rtParity = verifyRuntimeDistDirectoryParity(REPO_ROOT);
  if (!rtParity.ok) throw new Error(`runtime-dist parity failed: ${rtParity.errors.join('; ')}`);
  const fpErrors = verifyAgainstFrozenBe009Fingerprint(rtParity, toolchain);
  if (fpErrors.length > 0) throw new Error(`BE-009 frozen fingerprint failed: ${fpErrors.join('; ')}`);
  const inputDigest = computeBe009InputDigest(REPO_ROOT, gitRes.verifiedBe009Sha, toolchain);
  if (!inputDigest.ok) throw new Error(`BE-009 input digest failed: missing ${inputDigest.missingInput}`);

  const provPath = path.join(CLIENT_ROOT, 'build', 'fe003-runtime-provenance.json');
  const cachePath = path.join(CLIENT_ROOT, 'build', 'fe003-trusted-build-cache.json');
  if (!fs.existsSync(provPath) || !fs.existsSync(cachePath)) {
    throw new Error('Missing fe003-runtime-provenance.json or fe003-trusted-build-cache.json after sync');
  }
  const provRaw = fs.readFileSync(provPath, 'utf8');
  const prov = JSON.parse(provRaw);
  const cache = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
  if (
    prov.schema !== 'fe003-runtime-provenance-v1' ||
    prov.provenanceSource !== 'CLEAN_SOURCE_BUILD' ||
    prov.builtDuringSync !== true ||
    prov.frozenFingerprintVerified !== true ||
    prov.inputDigestSha256 !== inputDigest.inputDigestSha256 ||
    prov.combinedManifestSha256 !== rtParity.combinedManifestSha256 ||
    cache.inputDigestSha256 !== inputDigest.inputDigestSha256 ||
    cache.allDistManifestSha256 !== prov.trustedCacheManifestSha256
  ) {
    throw new Error('BE-009 runtime provenance/cache verification failed');
  }
  return {
    gitRes,
    rtParity,
    inputDigestSha256: inputDigest.inputDigestSha256,
    provenancePath: provPath,
    provenanceSha256: sha256Text(provRaw),
    trustedCacheManifestSha256: prov.trustedCacheManifestSha256,
  };
}

function writeStagingProject(stagingDir, expectedStaging) {
  for (const item of ['.creator', 'settings', 'profiles', 'tsconfig.json']) {
    const src = path.join(CLIENT_ROOT, item);
    if (fs.existsSync(src)) copyPathSync(src, path.join(stagingDir, item));
  }
  const pkgJson = JSON.parse(fs.readFileSync(path.join(CLIENT_ROOT, 'package.json'), 'utf8'));
  if (pkgJson.dependencies && pkgJson.dependencies['@idle-fishing/game-core']) {
    pkgJson.dependencies['@idle-fishing/game-core'] = `file:${REPO_ROOT.replace(/\\/g, '/')}/packages/game-core`;
  }
  writeFileEnsured(path.join(stagingDir, 'package.json'), JSON.stringify(pkgJson, null, 2) + '\n');

  const assetsDst = path.join(stagingDir, 'assets');
  const assetsSrc = path.join(CLIENT_ROOT, 'assets');
  fs.mkdirSync(assetsDst, { recursive: true });
  for (const rel of ASSET_ALLOWLIST) {
    const src = path.join(assetsSrc, rel);
    const dst = path.join(assetsDst, rel);
    if (!fs.existsSync(src)) throw new Error(`Missing allowlisted asset for staging: ${rel}`);
    if (fs.statSync(src).isDirectory()) {
      copyPathSync(src, dst);
    } else if (rel === SCENE_ASSET_REL) {
      writeFileEnsured(dst, expectedStaging.scene.stagedText);
    } else {
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(src, dst);
    }
  }
  const devDst = path.join(assetsDst, 'scripts', 'wx-v1-dev');
  fs.mkdirSync(devDst, { recursive: true });
  for (const name of DEV_SOURCE_FILES) {
    const sourcePath = path.join(CLIENT_ROOT, 'wx-v1-dev', name);
    if (name === BOOT_ENTRY_FILE) {
      const transformed = transformBootEntrySource(fs.readFileSync(sourcePath, 'utf8'));
      writeFileEnsured(path.join(devDst, name), transformed.staged);
    } else {
      fs.copyFileSync(sourcePath, path.join(devDst, name));
    }
    fs.copyFileSync(path.join(CLIENT_ROOT, 'wx-v1-dev', `${name}.meta`), path.join(devDst, `${name}.meta`));
  }

  // Confirm staged assets match the deterministic expected manifest before Cocos touches them.
  const actual = collectDirInventory(assetsDst);
  if (
    actual.fileCount !== expectedStaging.fileCount ||
    actual.bundleDigestSha256 !== expectedStaging.bundleDigestSha256
  ) {
    throw new Error(
      `Staged assets manifest mismatch: expected ${expectedStaging.fileCount} files/${expectedStaging.bundleDigestSha256}, got ${actual.fileCount}/${actual.bundleDigestSha256}`
    );
  }
  return actual;
}

function newRunDir(runsBase) {
  const base = path.resolve(runsBase);
  if (isPathInside(REPO_ROOT, base)) {
    throw new Error(`Runs directory must be OUTSIDE the repository: ${base}`);
  }
  fs.mkdirSync(base, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
  const rand = crypto.randomBytes(3).toString('hex');
  const runId = `run-${stamp}-${rand}`;
  const runDir = path.join(base, runId);
  fs.mkdirSync(runDir, { recursive: false });
  return { runId, runDir, runsBase: base };
}

export async function runBuildCli() {
  const runsRootArg = process.argv.find((a) => a.startsWith('--runs-root='));
  const runsBase = runsRootArg ? path.resolve(runsRootArg.slice('--runs-root='.length)) : RUNS_BASE_DIR;
  const startedAt = new Date().toISOString();
  const tStart = Date.now();

  const clean = getGitCleanState();
  if (!clean.clean) {
    console.error('[WX-V1 Build] FAIL: working tree is not clean (WX-01 requires a fixed clean source commit):');
    for (const p of clean.dirtyPaths.slice(0, 40)) console.error(`  ${p}`);
    process.exitCode = 2;
    return;
  }
  if (isPathInside(REPO_ROOT, runsBase)) {
    console.error(`[WX-V1 Build] FAIL: runs root must be outside the repository: ${runsBase}`);
    process.exitCode = 2;
    return;
  }

  const { runId, runDir } = newRunDir(runsBase);
  const stagingDir = path.join(runDir, 'staging');
  const outputDir = path.join(runDir, 'output', TARGET);
  fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true });
  fs.mkdirSync(path.join(runDir, 'records'), { recursive: true });

  try {
    console.log(`[WX-V1 Build] Run dir: ${runDir}`);
    console.log(`[WX-V1 Build] Source: ${clean.branch} @ ${clean.headSha} (clean)`);

    console.log('[WX-V1 Build] Syncing frozen BE-009 runtime (CLEAN_SOURCE_BUILD)...');
    const syncResult = runSyncBe009(runDir);
    const toolchain = getToolchainRecord();
    const be009 = verifyBe009RuntimeProvenance(toolchain);
    console.log(
      `[WX-V1 Build] BE-009 runtime verified: combined=${be009.rtParity.combinedManifestSha256} files=${be009.rtParity.fileCount}`
    );

    const buildConfigBuf = fs.readFileSync(BUILD_CONFIG_PATH);
    const buildConfigSha = sha256Buffer(buildConfigBuf);
    const parsedConfig = JSON.parse(buildConfigBuf.toString('utf8'));
    if (
      parsedConfig.platform !== 'wechatgame' ||
      parsedConfig.outputName !== TARGET ||
      parsedConfig.taskName !== TARGET ||
      parsedConfig.startScene !== 'fe003102-4a1b-4c2d-8e3f-665544332211' ||
      parsedConfig.packages?.wechatgame?.appid !== EXPECTED_APPID
    ) {
      throw new Error('buildConfig_wechatgame_v1_dev.json does not match the expected dedicated target definition');
    }

    const inputFiles = collectRepoInputs();
    const inputDigestSha256 = computeInputDigest(inputFiles, toolchain);
    const expectedStaging = computeExpectedStagingAssets();
    const bootSource = fs.readFileSync(path.join(CLIENT_ROOT, 'wx-v1-dev', BOOT_ENTRY_FILE), 'utf8');
    const bootTransform = transformBootEntrySource(bootSource);
    const sessionModuleDigests = SESSION_MODULE_FILES.map((name) => {
      const buf = fs.readFileSync(path.join(CLIENT_ROOT, 'wx-v1-dev', name));
      return { relativePath: `apps/game-client/wx-v1-dev/${name}`, sha256: sha256Buffer(buf), bytes: buf.length };
    });

    console.log('[WX-V1 Build] Staging isolated Cocos project outside repo...');
    const stagingAssetsInv = writeStagingProject(stagingDir, expectedStaging);
    assertStagedIsolation(stagingDir);

    // Static staging assertions for scene binding and boot source transform.
    const stagedSceneText = fs.readFileSync(path.join(stagingDir, 'assets', SCENE_ASSET_REL), 'utf8');
    const stagedSceneParsed = JSON.parse(stagedSceneText);
    const bootComp = stagedSceneParsed.find((o) => o && o._id === EXPECTED_BOOT_COMPONENT_ID);
    if (!bootComp || bootComp.__type__ !== expectedStaging.scene.stagedBootType) {
      throw new Error('Staged scene boot component binding mismatch');
    }
    const stagedBootText = fs.readFileSync(path.join(stagingDir, 'assets', 'scripts', 'wx-v1-dev', BOOT_ENTRY_FILE), 'utf8');
    if (stagedBootText !== bootTransform.staged) {
      throw new Error('Staged boot entry transform mismatch');
    }

    const cocosExe = resolveCocosExe();
    const args = ['--project', stagingDir, '--build', `configPath=${BUILD_CONFIG_PATH}`];
    console.log(`[WX-V1 Build] Cocos: ${cocosExe}`);
    console.log(`[WX-V1 Build] Args: ${JSON.stringify(args)}`);
    const tBuild = Date.now();
    const res = spawnSync(cocosExe, args, {
      cwd: stagingDir,
      encoding: 'utf8',
      windowsHide: true,
      maxBuffer: 100 * 1024 * 1024,
    });
    const buildDurationMs = Date.now() - tBuild;
    writeFileEnsured(path.join(runDir, 'logs', 'cocos-build.stdout.log'), res.stdout || '');
    writeFileEnsured(path.join(runDir, 'logs', 'cocos-build.stderr.log'), res.stderr || '');

    const combinedLog = `${res.stdout || ''}\n${res.stderr || ''}`;
    const missingClassErr = /Missing class:|Script .+ is missing or invalid/i.test(combinedLog);
    if (res.stdout) {
      console.log('--- COCOS STDOUT TAIL ---\n' + res.stdout.split(/\r?\n/).slice(-20).join('\n'));
    }
    if (res.stderr) {
      console.error('--- COCOS STDERR TAIL ---\n' + res.stderr.split(/\r?\n/).slice(-20).join('\n'));
    }

    const stagedOutDir = path.join(stagingDir, 'build', TARGET);
    if (!fs.existsSync(stagedOutDir)) {
      throw new Error(`Cocos build produced no output directory (raw exit=${res.status}, missingClass=${missingClassErr})`);
    }
    if ((res.status !== 0 && res.status !== 36) || missingClassErr) {
      throw new Error(`Cocos build failed (raw exit=${res.status}, missingClass=${missingClassErr})`);
    }
    fs.mkdirSync(path.dirname(outputDir), { recursive: true });
    copyPathSync(stagedOutDir, outputDir);

    const outputInv = collectDirInventory(outputDir);
    if (outputInv.fileCount === 0) throw new Error('Empty build output');
    const staticChecks = runStaticArtifactChecks(outputDir);
    if (!staticChecks.ok) {
      throw new Error(`Static artifact checks failed: ${staticChecks.failures.join('; ')}`);
    }

    const postClean = getGitCleanState();
    if (!postClean.clean || postClean.headSha !== clean.headSha) {
      throw new Error(`Repository state changed during build: ${JSON.stringify(postClean.dirtyPaths.slice(0, 10))}`);
    }

    const finishedAt = new Date().toISOString();
    const record = {
      schema: BUILD_PROVENANCE_SCHEMA,
      task: 'IF-WX-PLAYABLE-V1',
      phase: 'WX-01',
      target: TARGET,
      platform: 'wechatgame',
      isFormalTarget: false,
      buildStatus: 'PASS',
      runId,
      startedAtUtc: startedAt,
      finishedAtUtc: finishedAt,
      repo: {
        branch: clean.branch,
        headSha: clean.headSha,
        clean: true,
      },
      buildConfig: {
        relativePath: BUILD_CONFIG_REL,
        sha256: buildConfigSha,
        outputName: parsedConfig.outputName,
        taskName: parsedConfig.taskName,
        platform: parsedConfig.platform,
        startScene: parsedConfig.startScene,
        scenes: parsedConfig.scenes,
        appid: parsedConfig.packages.wechatgame.appid,
      },
      toolchain: {
        node: toolchain.node,
        npm: toolchain.npm,
        typescript: toolchain.typescript,
        typescriptCompilerSha256: toolchain.typescriptCompilerSha256,
        cocosCreator: COCOS_VERSION,
        cocosCreatorExeSha256: toolchain.cocosCreatorExeSha256,
        tsconfigHashes: toolchain.tsconfigHashes,
      },
      be009Runtime: {
        backendBaseline: 'BE-009',
        backendFrozenSha: EXPECTED_BE009_SHA,
        verifiedBe009Sha: be009.gitRes.verifiedBe009Sha,
        frozenFingerprintSchema: FROZEN_BE009_RUNTIME_FINGERPRINT.schema,
        combinedManifestSha256: be009.rtParity.combinedManifestSha256,
        fileCount: be009.rtParity.fileCount,
        mjsCount: be009.rtParity.mjsCount,
        dmtsCount: be009.rtParity.dmtsCount,
        contractsDistIndexDtsSha256: be009.rtParity.contractsDistIndexDtsSha256,
        be009InputDigestSha256: be009.inputDigestSha256,
        runtimeProvenanceSha256: be009.provenanceSha256,
        trustedCacheManifestSha256: be009.trustedCacheManifestSha256,
      },
      inputs: {
        allowlist: [...ASSET_ALLOWLIST],
        fileCount: inputFiles.length,
        combinedInputDigestSha256: inputDigestSha256,
        files: inputFiles,
      },
      staging: {
        scene: {
          sourceRelativePath: `apps/game-client/assets/${SCENE_ASSET_REL}`,
          sourceSha256: sha256Buffer(Buffer.from(expectedStaging.sceneSourceText, 'utf8')),
          stagedRelativePath: SCENE_ASSET_REL,
          stagedSha256: sha256Buffer(Buffer.from(expectedStaging.scene.stagedText, 'utf8')),
          bootComponentId: EXPECTED_BOOT_COMPONENT_ID,
          replacedTypeFrom: expectedStaging.scene.sourceBootType,
          replacedTypeTo: expectedStaging.scene.stagedBootType,
          onlyBootBindingChanged: true,
        },
        bootEntry: {
          sourceRelativePath: `apps/game-client/wx-v1-dev/${BOOT_ENTRY_FILE}`,
          sourceSha256: sha256Buffer(Buffer.from(bootSource, 'utf8')),
          stagedRelativePath: `scripts/wx-v1-dev/${BOOT_ENTRY_FILE}`,
          stagedSha256: sha256Buffer(Buffer.from(bootTransform.staged, 'utf8')),
          importRewrites: bootTransform.rewrites,
          transform: "rewrite 'from ../assets/scripts/' -> 'from ../'",
        },
        sessionModules: sessionModuleDigests,
        stagedAssetsFileCount: stagingAssetsInv.fileCount,
        stagedAssetsTotalBytes: stagingAssetsInv.totalBytes,
        stagedAssetsBundleDigestSha256: stagingAssetsInv.bundleDigestSha256,
      },
      output: {
        relativeDir: `output/${TARGET}`,
        fileCount: outputInv.fileCount,
        totalBytes: outputInv.totalBytes,
        bundleDigestSha256: outputInv.bundleDigestSha256,
        files: outputInv.entries,
      },
      verification: {
        syncExitCode: syncResult.exitCode,
        syncDurationMs: syncResult.durationMs,
        cocosRawExitCode: res.status,
        cocosBuildDurationMs: buildDurationMs,
        missingClassDetected: missingClassErr,
        staticChecksPassed: staticChecks.ok,
        staticChecks,
      },
      security: {
        testAppIdInArtifact: false,
        originalArtifactAppId: EXPECTED_APPID,
        noFaultInjectionOrControlApis: true,
      },
      totalDurationMs: Date.now() - tStart,
    };

    const recordPath = path.join(runDir, 'records', 'build-record.json');
    fs.writeFileSync(recordPath, JSON.stringify(record, null, 2) + '\n', 'utf8');
    const latestPath = path.join(runsBase, 'latest.json');
    fs.writeFileSync(
      latestPath,
      JSON.stringify({ runId, runDir, outputDir, recordPath, updatedAtUtc: finishedAt }, null, 2) + '\n',
      'utf8'
    );

    console.log(
      `[WX-V1 Build] SUCCESS target=${TARGET} files=${outputInv.fileCount} bytes=${outputInv.totalBytes} bundleDigest=${outputInv.bundleDigestSha256}`
    );
    console.log(`[WX-V1 Build] Output: ${outputDir}`);
    console.log(`[WX-V1 Build] Record: ${recordPath}`);
    console.log(`[WX-V1 Build] Duration: ${Date.now() - tStart} ms`);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
}

const isDirectCli = Boolean(
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
);
if (isDirectCli) {
  await runBuildCli();
}
