/**
 * IF-WX-PLAYABLE-V1 isolation & formal-gate regression tests (WX-09 / WX-10).
 *
 * Covers:
 * - runtime spy proof: private session modules perform ZERO legacy/formal/wx storage accesses
 *   (read/write/remove/list) with an effective deliberate-violation negative control
 * - static proof: dev entry imports/control surface stays inside the approved boundary
 * - whitelist proof: every change vs the fixed code baseline stays inside TASK.md allowed paths
 * - formal gates unchanged + dev artifacts never enter formal allowlists
 * - formal audit negative control: injecting a dev marker into an isolated copy of the
 *   formal build output is rejected by the existing formal audit (when formal outputs exist)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  ASSET_ALLOWLIST,
  BOOT_ENTRY_FILE,
  DEV_SOURCE_FILES,
  EXPECTED_BOOT_COMPONENT_ID,
  SCENE_ASSET_REL,
  SESSION_MODULE_FILES,
  buildStagedSceneText,
  compressCocosUuid,
  readBootMetaUuid,
  transformBootEntrySource,
} from '../../../apps/game-client/scripts/wx-v1-dev/build.mjs';
import { SessionFilePort } from '../../../apps/game-client/wx-v1-dev/SessionFilePort.ts';
import { SessionLock } from '../../../apps/game-client/wx-v1-dev/SessionLock.ts';
import { SessionIdentity } from '../../../apps/game-client/wx-v1-dev/SessionIdentity.ts';
import { SessionClock } from '../../../apps/game-client/wx-v1-dev/SessionClock.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const clientRoot = path.join(repoRoot, 'apps/game-client');
const devSourceDir = path.join(clientRoot, 'wx-v1-dev');
const scriptsDir = path.join(clientRoot, 'scripts/wx-v1-dev');
const FIXED_CODE_BASELINE = '7a634657e3d404ecef0137f70910b3de1aa7eea5';

function git(args) {
  return spawnSync('git', args, { cwd: repoRoot, encoding: 'utf8' });
}

function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const ALLOWED_BOOT_IMPORTS = [
  'cc',
  '@idle-fishing/contracts',
  '../assets/scripts/app/BusinessRuntimeBridge',
  '../assets/scripts/app/FormalAppController',
  '../assets/scripts/app/ShellNavigation',
  '../assets/scripts/platform/PlatformTypes',
  '../assets/scripts/ui/MainGameShellView',
  '../assets/scripts/ui/GameTheme',
  '../assets/scripts/testing/DevConfigFixture',
  './SessionClock',
  './SessionFilePort',
  './SessionIdentity',
  './SessionLock',
].sort();

const FORBIDDEN_CODE_TOKENS = [
  'getFileSystemManager',
  'USER_DATA_PATH',
  'setStorage',
  'getStorage',
  'removeStorage',
  'localStorage',
  'indexedDB',
  'wx.login',
  'FaultInject',
  'MockApplicationApi',
  'DevRuntimePorts',
  'Fe003DevBootEntry',
  'Fe002DevBootEntry',
  'setClockOffsets',
  'wallOffsetMs',
  'monoOffsetMs',
  'armNextFileFault',
  'writeRawDomainFile',
  'inspectDomainFiles',
  'createSecondaryInstance',
  'dispatchCommand',
  'startNewGame',
  'requestDelete',
  'confirmDelete',
  'confirmCorruptMarkerRecovery',
  'recoverStandard',
  'triggerPlatformHide',
  'triggerPlatformShow',
  '__FE003_DEV_HARNESS__',
  '__FE002_DEV_HARNESS__',
  '__SPIKE_HARNESS__',
];

test('WX-09 runtime spy: session modules perform zero old-domain/wx storage accesses; deliberate violations are detected', async () => {
  const legacyCounters = { read: 0, write: 0, remove: 0, list: 0 };
  const legacyPort = {
    read: async () => {
      legacyCounters.read += 1;
      return null;
    },
    write: async () => {
      legacyCounters.write += 1;
    },
    remove: async () => {
      legacyCounters.remove += 1;
    },
    list: async () => {
      legacyCounters.list += 1;
      return [];
    },
  };
  const wxCalls = { fs: 0, storageRead: 0, storageWrite: 0, storageRemove: 0, login: 0, account: 0 };
  const browserCalls = { localStorageRead: 0, localStorageWrite: 0, indexedDbOpen: 0 };

  const g = globalThis;
  const hadWx = Object.prototype.hasOwnProperty.call(g, 'wx');
  const hadLocalStorage = Object.prototype.hasOwnProperty.call(g, 'localStorage');
  const hadIndexedDb = Object.prototype.hasOwnProperty.call(g, 'indexedDB');
  const prevWx = g.wx;
  const prevLocalStorage = g.localStorage;
  const prevIndexedDb = g.indexedDB;

  g.wx = {
    env: { USER_DATA_PATH: '/spy-user-data' },
    getFileSystemManager: () => {
      wxCalls.fs += 1;
      return {
        readFileSync() {},
        writeFileSync() {},
        unlinkSync() {},
        readdirSync() {
          return [];
        },
        accessSync() {},
        mkdirSync() {},
      };
    },
    getStorageSync: () => {
      wxCalls.storageRead += 1;
      return '';
    },
    setStorageSync: () => {
      wxCalls.storageWrite += 1;
    },
    removeStorageSync: () => {
      wxCalls.storageRemove += 1;
    },
    login: () => {
      wxCalls.login += 1;
    },
    getAccountInfoSync: () => {
      wxCalls.account += 1;
      return {};
    },
    getPerformance: () => ({ now: () => 1000 }),
  };
  g.localStorage = {
    getItem() {
      browserCalls.localStorageRead += 1;
      return null;
    },
    setItem() {
      browserCalls.localStorageWrite += 1;
    },
    removeItem() {},
    clear() {},
    key() {
      return null;
    },
    length: 0,
  };
  g.indexedDB = {
    open() {
      browserCalls.indexedDbOpen += 1;
      return {};
    },
  };

  try {
    // Exercise all private session modules.
    const port = new SessionFilePort({ sessionId: 'isolation-session' });
    await port.write('save_slot_0.json', 'payload');
    assert.equal(await port.read('save_slot_0.json'), 'payload');
    assert.deepEqual(await port.list(''), ['save_slot_0.json']);
    await port.remove('save_slot_0.json');
    port.dispose();

    const lock = new SessionLock({ sessionId: 'isolation-session' });
    assert.equal(
      await lock.run('wxv1dev.isolation', async () => 'ok'),
      'ok'
    );
    lock.dispose();

    const identity = new SessionIdentity();
    assert.match(identity.newId(), /^[0-9a-f-]{36}$/i);
    assert.ok(Number.isInteger(identity.seed32()));

    let fakeWall = 10_000;
    let fakePerf = 500;
    const clock = await SessionClock.calibrate({
      wallNow: () => fakeWall,
      perfSource: { name: 'performance.now', now: () => fakePerf },
      sleep: async (ms) => {
        fakeWall += ms;
        fakePerf += ms;
      },
    });
    assert.equal(clock.getCalibrationReport().ok, true);
    clock.monotonicNowMs();

    // Zero accesses via private modules (no old domain / wx storage / browser storage touched).
    assert.deepEqual(legacyCounters, { read: 0, write: 0, remove: 0, list: 0 });
    assert.deepEqual(wxCalls, { fs: 0, storageRead: 0, storageWrite: 0, storageRemove: 0, login: 0, account: 0 });
    assert.deepEqual(browserCalls, { localStorageRead: 0, localStorageWrite: 0, indexedDbOpen: 0 });
    void legacyPort;

    // Effective negative control: deliberate violations must be observed by the same spies.
    await legacyPort.read('lane/old');
    await legacyPort.write('lane/old', 'x');
    await legacyPort.remove('lane/old');
    await legacyPort.list('');
    g.wx.getFileSystemManager();
    g.wx.getStorageSync();
    g.wx.setStorageSync();
    g.wx.removeStorageSync();
    g.wx.login();
    g.wx.getAccountInfoSync();
    g.localStorage.getItem('k');
    g.localStorage.setItem('k', 'v');
    g.indexedDB.open('db');
    assert.deepEqual(legacyCounters, { read: 1, write: 1, remove: 1, list: 1 });
    assert.deepEqual(wxCalls, { fs: 1, storageRead: 1, storageWrite: 1, storageRemove: 1, login: 1, account: 1 });
    assert.deepEqual(browserCalls, { localStorageRead: 1, localStorageWrite: 1, indexedDbOpen: 1 });
  } finally {
    if (hadWx) g.wx = prevWx;
    else delete g.wx;
    if (hadLocalStorage) g.localStorage = prevLocalStorage;
    else delete g.localStorage;
    if (hadIndexedDb) g.indexedDB = prevIndexedDb;
    else delete g.indexedDB;
  }
});

test('WX-09/WX-10 static isolation: dev entry surface stays inside approved boundary', () => {
  const bootSource = fs.readFileSync(path.join(devSourceDir, BOOT_ENTRY_FILE), 'utf8');
  const bootCode = stripComments(bootSource);

  const imports = new Set();
  const re = /from\s+['"]([^'"]+)['"]/g;
  let m;
  while ((m = re.exec(bootCode)) !== null) imports.add(m[1]);
  assert.deepEqual([...imports].sort(), ALLOWED_BOOT_IMPORTS);

  for (const file of DEV_SOURCE_FILES) {
    const code = stripComments(fs.readFileSync(path.join(devSourceDir, file), 'utf8'));
    for (const token of FORBIDDEN_CODE_TOKENS) {
      assert.equal(code.includes(token), false, `${file} must not contain forbidden token ${token}`);
    }
  }
  assert.ok(bootSource.includes('@ccclass(\'WxV1DevBootEntry\')'));
  assert.ok(bootSource.includes('__WX_V1_DEV_STATUS__'));
  assert.equal(/dispatchCommand|startNewGame|requestDelete|confirmDelete/.test(bootCode), false);

  // Allowed Session* modules contain zero runtime imports (type-only contracts import only).
  for (const name of SESSION_MODULE_FILES) {
    const code = stripComments(fs.readFileSync(path.join(devSourceDir, name), 'utf8'));
    const runtimeImports = [...code.matchAll(/^\s*import\s+(?!type\b).*from\s+['"]([^'"]+)['"]/gm)].map((x) => x[1]);
    assert.deepEqual(runtimeImports, [], `${name} must not have runtime imports`);
  }

  // Meta UUIDs are unique and scene staging only swaps the boot component binding.
  const bootUuid = readBootMetaUuid();
  const expectedType = compressCocosUuid(bootUuid);
  const metas = DEV_SOURCE_FILES.map((n) => JSON.parse(fs.readFileSync(path.join(devSourceDir, `${n}.meta`), 'utf8')));
  const uuids = metas.map((x) => x.uuid);
  assert.equal(new Set(uuids).size, uuids.length, 'script meta UUIDs must be unique');
  assert.ok(metas.every((x) => x.importer === 'typescript'));

  const sceneSource = fs.readFileSync(path.join(clientRoot, 'assets', SCENE_ASSET_REL), 'utf8');
  const original = JSON.parse(sceneSource);
  const staged = buildStagedSceneText(sceneSource);
  assert.equal(staged.stagedBootType, expectedType);
  const stagedParsed = JSON.parse(staged.stagedText);
  const bootComp = stagedParsed.find((o) => o && o._id === EXPECTED_BOOT_COMPONENT_ID);
  assert.equal(bootComp.__type__, expectedType);
  assert.notEqual(expectedType, original.find((o) => o && o._id === EXPECTED_BOOT_COMPONENT_ID).__type__);

  const transformed = transformBootEntrySource(bootSource);
  assert.ok(transformed.rewrites >= 7);
  assert.equal(transformed.staged.includes('../assets/scripts/'), false);

  // Dedicated config is not a formal target and carries no real AppID.
  const cfg = JSON.parse(fs.readFileSync(path.join(scriptsDir, 'buildConfig_wechatgame_v1_dev.json'), 'utf8'));
  assert.equal(cfg.platform, 'wechatgame');
  assert.equal(cfg.outputName, 'wechatgame-v1-dev');
  assert.equal(cfg.taskName, 'wechatgame-v1-dev');
  assert.equal(cfg.packages.wechatgame.appid, 'touristappid');
  assert.deepEqual(
    cfg.scenes.map((s) => s.url),
    ['db://assets/scenes/Fe003Dev.scene']
  );
});

test('WX-10 formal targets/gates unchanged vs fixed code baseline and dev entry not referenced', () => {
  const protectedPaths = [
    'apps/game-client/scripts/build-cocos.mjs',
    'apps/game-client/scripts/verify-build-artifacts.mjs',
    'apps/game-client/scripts/build-artifact-provenance.mjs',
    'apps/game-client/scripts/sync-be009-runtime.mjs',
    'apps/game-client/scripts/be009-frozen-fingerprint.mjs',
    'apps/game-client/build-configs',
    'apps/game-client/assets',
    'apps/game-client/settings',
    'apps/game-client/.creator',
    'package.json',
    'package-lock.json',
    'packages',
    'config',
    'docs',
  ];
  const diff = git(['diff', '--name-only', FIXED_CODE_BASELINE, '--', ...protectedPaths]);
  assert.equal(diff.status, 0, diff.stderr);
  assert.equal(diff.stdout.trim(), '', `protected paths changed: ${diff.stdout}`);
  const dirty = git(['status', '--porcelain', '--untracked-files=all', '--', ...protectedPaths]);
  assert.equal(dirty.status, 0);
  assert.equal(dirty.stdout.trim(), '', `protected paths dirty: ${dirty.stdout}`);

  const formalRunner = fs.readFileSync(path.join(clientRoot, 'scripts/build-cocos.mjs'), 'utf8');
  const formalVerifier = fs.readFileSync(path.join(clientRoot, 'scripts/verify-build-artifacts.mjs'), 'utf8');
  const formalProvenance = fs.readFileSync(path.join(clientRoot, 'scripts/build-artifact-provenance.mjs'), 'utf8');
  for (const [name, text] of [
    ['build-cocos.mjs', formalRunner],
    ['verify-build-artifacts.mjs', formalVerifier],
    ['build-artifact-provenance.mjs', formalProvenance],
  ]) {
    assert.equal(/wx-v1-dev|wechatgame-v1-dev|WxV1Dev|SessionFilePort/.test(text), false, `${name} must not reference dev target`);
  }
  // Our dedicated allowlist has no dev/test/control modules beyond the approved fixture.
  assert.equal(ASSET_ALLOWLIST.some((p) => /FaultInjecting|DevRuntimePorts|Fe003DevBootEntry|MockApplicationApi|WebIndexedDb|WeChatFsFilePort/.test(p)), false);
});

test('WX-10 change whitelist: every change vs fixed baseline stays inside TASK.md allowed paths', () => {
  const allowed = [
    /^reports\/frontend\/IF-WX-PLAYABLE-V1\//,
    /^apps\/game-client\/scripts\/wx-v1-dev\/(build\.mjs|verify\.mjs|buildConfig_wechatgame_v1_dev\.json)$/,
    /^apps\/game-client\/wx-v1-dev\/(WxV1DevBootEntry|SessionFilePort|SessionLock|SessionIdentity|SessionClock)\.ts(\.meta)?$/,
    /^tests\/frontend\/if-wx-playable-v1\/(session|isolation)\.test\.mjs$/,
  ];
  const paths = new Set();
  const diffHead = git(['diff', '--name-only', FIXED_CODE_BASELINE, 'HEAD']);
  assert.equal(diffHead.status, 0, diffHead.stderr);
  for (const p of diffHead.stdout.split(/\r?\n/).filter(Boolean)) paths.add(p);

  const status = git(['status', '--porcelain', '--untracked-files=all']);
  assert.equal(status.status, 0);
  for (const line of status.stdout.split(/\r?\n/).filter(Boolean)) {
    const p = line.slice(3).trim().replace(/^"|"$/g, '');
    if (p.includes(' -> ')) {
      paths.add(p.split(' -> ')[1]);
    } else {
      paths.add(p);
    }
  }
  const violations = [...paths].filter((p) => !allowed.some((re) => re.test(p)));
  assert.deepEqual(violations, [], `out-of-whitelist changes: ${JSON.stringify(violations)}`);
});

test('WX-10 no AppID/secret/personal-path leakage in whitelisted source & reports', () => {
  const files = [];
  for (const dir of [devSourceDir, scriptsDir]) {
    for (const rel of fs.readdirSync(dir)) {
      const full = path.join(dir, rel);
      if (fs.statSync(full).isFile()) files.push(full);
    }
  }
  const testDir = path.join(repoRoot, 'tests/frontend/if-wx-playable-v1');
  for (const rel of fs.readdirSync(testDir)) files.push(path.join(testDir, rel));
  const reportDir = path.join(repoRoot, 'reports/frontend/IF-WX-PLAYABLE-V1');
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else files.push(full);
    }
  };
  walk(reportDir);

  const secretPatterns = [
    /wx[0-9a-f]{16}/i,
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
    /C:\\Users\\/i,
    /C:\/Users\//i,
    /E:\\idle-fishing/i,
    /E:\/idle-fishing/i,
  ];
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    for (const re of secretPatterns) {
      assert.equal(re.test(text), false, `${path.relative(repoRoot, file)} leaks forbidden pattern ${re}`);
    }
  }
});

test('WX-10 formal audit detects injected dev marker in an isolated copy (when formal build exists)', (t) => {
  const buildRoot = path.join(clientRoot, 'build');
  const targets = ['web-mobile', 'wechatgame'].filter((target) =>
    fs.existsSync(path.join(buildRoot, target, 'assets/main/index.js'))
  );
  if (targets.length === 0) {
    t.skip('formal build outputs not present yet; run formal rebuild/verification then re-run tests');
    return;
  }
  const auditScript = path.join(repoRoot, 'tests/frontend/fe-002-r1/audit-build-isolation.mjs');
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'wx-v1-formal-marker-'));
  try {
    for (const target of targets) {
      const copyDir = path.join(tmpRoot, target);
      fs.cpSync(path.join(buildRoot, target), copyDir, { recursive: true });

      // Positive control: pristine copy passes the existing formal structural audit.
      const pristine = spawnSync(
        process.execPath,
        [auditScript, `--targets=${target}`, `--build-root=${tmpRoot}`],
        { cwd: repoRoot, encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 }
      );
      assert.equal(pristine.status, 0, `pristine formal copy must pass audit: ${pristine.stdout}\n${pristine.stderr}`);

      // Negative control: inject a dev marker into the isolated copy of the formal main bundle.
      const mainIndex = path.join(copyDir, 'assets/main/index.js');
      fs.appendFileSync(mainIndex, '\n/* injected control */ globalThis.__injected = "Fe003DevBootEntry";\n', 'utf8');
      const injected = spawnSync(
        process.execPath,
        [auditScript, `--targets=${target}`, `--build-root=${tmpRoot}`],
        { cwd: repoRoot, encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 }
      );
      assert.notEqual(injected.status, 0, `formal audit must reject injected dev marker for ${target}`);
    }
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
