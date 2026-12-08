/**
 * FE-002-R1 Build & Artifact Isolation Auditor (Positive + Negative Verifier).
 *
 * Audits all generated Cocos builds (`web-mobile`, `web-mobile-fe002-dev`, `wechatgame`)
 * across:
 * - Every file in the build output (file list, byte size, SHA-256, bundle digest)
 * - Scene & bundle configurations (`src/settings.json`, `assets/main/config.json`, `game.json`)
 * - All `System.register(...)` module declarations and `chunks:///_virtual/main` dependency graph
 * - All JS/MJS/JSON/HTML payloads for forbidden dev/test/mock/fault-injection/S0 symbols & fixtures
 * - Formal production symbols & real BE-008 engine presence
 *
 * Exits non-zero if ANY forbidden dev/test/mock/fault-injection module or marker appears
 * in formal `web-mobile` or `wechatgame`, or if `web-mobile-fe002-dev` lacks the dev engine harness.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  collectAllPackageDistInventory,
  computeBe009InputDigest,
  FROZEN_BE009_RUNTIME_FINGERPRINT,
  getActualToolchainMetadata,
  verifyAgainstFrozenBe009Fingerprint,
  verifyBe009GitProvenance,
  verifyRuntimeDistDirectoryParity,
} from '../../../apps/game-client/scripts/be009-frozen-fingerprint.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultRepoRoot = path.resolve(__dirname, '../../..');

function getArg(prefix) {
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : null;
}

const buildRootArg = getArg('--build-root=');
const repoRootArg = getArg('--repo-root=');
const outArg = getArg('--out=');
const targetsArg = getArg('--targets=');
const verifyArtifactProvenance = process.argv.includes('--verify-artifact-provenance');
const repoRootForProvenance = repoRootArg ? path.resolve(repoRootArg) : defaultRepoRoot;
const defaultBuildRoot = path.join(defaultRepoRoot, 'apps/game-client/build');
const buildRoot = buildRootArg ? path.resolve(buildRootArg) : defaultBuildRoot;
const isDefaultRepoBuildRoot = path.resolve(buildRoot) === path.resolve(defaultBuildRoot);
const targets = targetsArg
  ? targetsArg.split(',').map((s) => s.trim()).filter(Boolean)
  : ['web-mobile', 'web-mobile-fe002-dev', 'wechatgame'];

let artifactProvenanceApi = null;
if (verifyArtifactProvenance) {
  const provModUrl = new URL(
    `file:///${path.join(defaultRepoRoot, 'apps/game-client/scripts/build-artifact-provenance.mjs').replace(/\\/g, '/')}`
  ).href;
  const buildCocosUrl = new URL(
    `file:///${path.join(defaultRepoRoot, 'apps/game-client/scripts/build-cocos.mjs').replace(/\\/g, '/')}`
  ).href;
  const [{ verifyFinalBuildArtifactProvenance }, { TARGET_ASSET_ALLOWLISTS }] = await Promise.all([
    import(provModUrl),
    import(buildCocosUrl),
  ]);
  artifactProvenanceApi = { verifyFinalBuildArtifactProvenance, TARGET_ASSET_ALLOWLISTS };
}

const sha256 = (buf) => createHashSha256(buf);
function createHashSha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function walkFiles(dir, base = dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(parentDir(dir), entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, base));
    } else {
      const buf = fs.readFileSync(full);
      out.push({
        file: path.relative(base, full).replace(/\\/g, '/'),
        size: buf.length,
        sha256: sha256(buf),
      });
    }
  }
  return out;
}
function parentDir(d) {
  return d;
}

function extractRegisteredModules(text) {
  const mods = [];
  const re = /(?:System\.)?register\("([^"]+)",(\[[^\]]*\])/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    let deps = [];
    try {
      deps = JSON.parse(m[2]);
    } catch {
      deps = [];
    }
    mods.push({ module: m[1], deps });
  }
  return mods;
}

const FORBIDDEN_FORMAL_MODULES = [
  'DevConfigFixture.ts',
  'DevRuntimePorts.ts',
  'Fe002DevBootEntry.ts',
  'Fe003DevBootEntry.ts',
  'MockApplicationApi.ts',
  'BootEntry.ts',
  'FaultInjectingFilePort.ts',
  'ExperimentalAdProvider.ts',
  'PlatformVerificationSuite.ts',
  'BrowserFilePort.ts',
  'WeChatClockProvider.ts',
  'WeChatFilePort.ts',
  'SingleWriterSaveCoordinator.ts',
  'OverviewPage.ts',
  'PlatformPage.ts',
  'PageRouter.ts',
  'ResponsiveCanvas.ts',
  'FormalShellView.ts',
  'SharedCoreBridge.ts',
];

const FORBIDDEN_FORMAL_MARKERS = [
  'DevConfigFixture',
  'DevRuntimePorts',
  'DevMemorySaveRepository',
  'DevFakeAdCoordinator',
  'DevControllableClock',
  'DevIdentityProvider',
  'DevDeleteEvidencePort',
  'createControlledOfflineReportFixture',
  'createIsolatedDevGameApplication',
  'createExplicitDevMockShell',
  'Fe002DevBootEntry',
  'Fe003DevBootEntry',
  'MockApplicationApi',
  '/_virtual/BootEntry.ts',
  'chunks:///_virtual/BootEntry.ts',
  'FaultInjectingFilePort',
  'ExperimentalAdProvider',
  'ExperimentalAdStubCoordinator',
  'PlatformVerificationSuite',
  'BrowserFilePort',
  'WeChatClockProvider',
  'WeChatFilePort',
  'SingleWriterSaveCoordinator',
  'OverviewPage',
  'PlatformPage',
  'PageRouter',
  'ResponsiveCanvas',
  'FormalShellView',
  'SharedCoreBridge',
  'MemoryFilePort',
  'VirtualClockProvider',
  '__FE002_DEV_HARNESS__',
  '__FE003_DEV_HARNESS__',
  '__SPIKE_HARNESS__',
  'DEV_INJECTED_UNCERTAIN',
  'pack.fe002.dev.isolated',
  'dev.fe003.web.persistent',
  'idle_fishing_fe003_dev_v1',
  'region.secret',
  'species.hidden',
  'achievement.hidden',
  'achievement.complex',
  'rod.special',
];

const REQUIRED_FORMAL_SYMBOLS = [
  'FormalGameBootEntry',
  'assembleProductionApplication',
  'createProductionFishingEngine',
  'createPersistentGameApplication',
  'ThreeSlotSaveRepository',
  'createWebSaveDomainLock',
  'WebIndexedDbFilePort',
  'WeChatFsFilePort',
  'RuntimeIdentityProvider',
  'FormalAppController',
  'MainGameShellView',
  '__FORMAL_GAME_STATUS__',
];

const verificationScope = verifyArtifactProvenance
  ? 'FULL_STRUCTURAL_ISOLATION_AND_FINAL_ARTIFACT_PROVENANCE'
  : isDefaultRepoBuildRoot
    ? 'STRUCTURAL_ISOLATION_AND_RUNTIME_SYNC_ONLY'
    : 'STRUCTURAL_ISOLATION_ONLY';

const report = {
  schema: 'fe002-r1-build-isolation-audit-v1',
  auditedAtUtc: new Date().toISOString(),
  buildRoot,
  verificationScope,
  finalArtifactIntegrityVerified: false,
  overallStatus: 'PASS',
  targets: {},
};

for (const targetName of targets) {
  const dir = path.join(buildRoot, targetName);
  const checks = [];
  const failures = [];
  const addCheck = (name, ok, detail) => {
    checks.push({ name, status: ok ? 'PASS' : 'FAIL', detail });
    if (!ok) failures.push(`${name}: ${detail}`);
  };

  addCheck('build_dir_exists', fs.existsSync(dir), dir);
  if (!fs.existsSync(dir)) {
    report.targets[targetName] = { status: 'FAIL', checks, failures };
    report.overallStatus = 'FAIL';
    continue;
  }

  const files = walkFiles(dir);
  const totalBytes = files.reduce((s, f) => s + f.size, 0);
  const bundleDigestSha256 = sha256(
    Buffer.from(files.map((f) => `${f.sha256}  ${f.file}`).join('\n') + '\n', 'utf8')
  );

  const textFiles = files
    .filter((f) => /\.(?:m?js|json|html)$/i.test(f.file))
    .map((f) => ({
      file: f.file,
      text: fs.readFileSync(path.join(dir, f.file), 'utf8'),
    }));

  const declaredModules = textFiles.flatMap((tf) =>
    extractRegisteredModules(tf.text).map((m) => ({ file: tf.file, ...m }))
  );
  const mainVirtual = declaredModules.find((m) => m.module === 'chunks:///_virtual/main');
  const mainDeps = mainVirtual ? mainVirtual.deps : [];
  const allModuleNames = declaredModules.map((m) => m.module);

  const settingsFile = textFiles.find((t) => t.file === 'src/settings.json');
  const settingsJson = settingsFile ? JSON.parse(settingsFile.text) : null;
  const launchScene = settingsJson?.launch?.launchScene ?? null;
  const mainConfigFile = textFiles.find((t) => t.file === 'assets/main/config.json');
  const mainConfigJson = mainConfigFile ? JSON.parse(mainConfigFile.text) : null;
  const mainScenes = mainConfigJson?.scenes ?? [];

  const allConfigScenes = textFiles
    .filter((t) => /(?:^|\/)config\.json$/i.test(t.file))
    .map((t) => {
      try {
        const parsed = JSON.parse(t.text);
        return { file: t.file, name: parsed.name ?? null, scenes: parsed.scenes ?? [] };
      } catch {
        return { file: t.file, name: null, scenes: [] };
      }
    });

  const isFormalTarget = targetName === 'web-mobile' || targetName === 'wechatgame';

  if (isFormalTarget) {
    addCheck(
      'formal_launch_scene_main_game',
      launchScene === 'db://assets/scenes/MainGame.scene',
      `launchScene=${launchScene}`
    );
    const sceneUrls = allConfigScenes.flatMap((c) =>
      Array.isArray(c.scenes)
        ? c.scenes.map((s) => s.url)
        : c.scenes && typeof c.scenes === 'object'
          ? Object.keys(c.scenes)
          : []
    );
    addCheck(
      'formal_only_main_game_scene_in_configs',
      sceneUrls.length === 1 &&
        sceneUrls[0] === 'db://assets/scenes/MainGame.scene' &&
        !JSON.stringify(settingsJson).includes('Fe002Dev.scene') &&
        !JSON.stringify(settingsJson).includes('Fe003Dev.scene') &&
        !JSON.stringify(settingsJson).includes('Boot.scene'),
      `sceneUrls=${JSON.stringify(sceneUrls)}`
    );

    const moduleHits = [];
    for (const modName of FORBIDDEN_FORMAL_MODULES) {
      const hitInDeps = mainDeps.filter((d) => d === `./${modName}` || d.endsWith(`/${modName}`));
      const hitInDeclared = allModuleNames.filter((m) => m === modName || m.endsWith(`/${modName}`));
      if (hitInDeps.length > 0 || hitInDeclared.length > 0) {
        moduleHits.push({ modName, hitInDeps, hitInDeclared });
      }
    }
    addCheck(
      'formal_zero_dev_modules_registered',
      moduleHits.length === 0,
      moduleHits.length === 0 ? '0 forbidden modules in System.register/main deps' : JSON.stringify(moduleHits)
    );

    const markerHits = [];
    for (const marker of FORBIDDEN_FORMAL_MARKERS) {
      for (const tf of textFiles) {
        const idx = tf.text.indexOf(marker);
        if (idx >= 0) {
          markerHits.push({
            marker,
            file: tf.file,
            offset: idx,
            excerpt: tf.text.slice(Math.max(0, idx - 24), idx + marker.length + 32),
          });
        }
      }
    }
    addCheck(
      'formal_zero_dev_markers_in_artifacts',
      markerHits.length === 0,
      markerHits.length === 0 ? '0 forbidden markers across all JS/JSON/HTML artifacts' : JSON.stringify(markerHits)
    );

    const mainJs = textFiles.find((t) => t.file === 'assets/main/index.js')?.text ?? '';
    const missingFormal = REQUIRED_FORMAL_SYMBOLS.filter((sym) => !mainJs.includes(sym));
    addCheck(
      'formal_required_production_symbols_present',
      missingFormal.length === 0,
      missingFormal.length === 0 ? 'all formal symbols present' : `missing=${JSON.stringify(missingFormal)}`
    );

    const nodeBuiltins = [];
    const nodeRe = /['"]node:(fs|path|crypto|http|os|child_process|url|test)['"]/g;
    for (const tf of textFiles.filter((t) => /\.(?:m?js)$/.test(t.file))) {
      let m;
      while ((m = nodeRe.exec(tf.text)) !== null) {
        nodeBuiltins.push({ file: tf.file, spec: m[0] });
      }
    }
    addCheck(
      'formal_zero_node_builtins',
      nodeBuiltins.length === 0,
      nodeBuiltins.length === 0 ? '0 node:* imports' : JSON.stringify(nodeBuiltins)
    );

    if (targetName === 'web-mobile') {
      const spikeFiles = files.filter((f) => /spike-pack|spike_fixture|spike_badge/i.test(f.file));
      addCheck(
        'formal_web_zero_spike_assets',
        spikeFiles.length === 0,
        spikeFiles.length === 0 ? '0 spike assets in web-mobile' : JSON.stringify(spikeFiles)
      );
    }

    if (targetName === 'wechatgame') {
      const gameJson = textFiles.find((t) => t.file === 'game.json');
      addCheck('wechat_game_json_exists', Boolean(gameJson), gameJson ? 'present' : 'missing');
      const subpacks = gameJson ? JSON.parse(gameJson.text).subpackages ?? [] : [];
      const devSubpackHits = subpacks.filter((s) => /fe002|dev/i.test(String(s.name || s.root || '')));
      addCheck(
        'wechat_zero_dev_subpackages',
        devSubpackHits.length === 0,
        JSON.stringify(subpacks)
      );
    }
  } else if (targetName === 'web-mobile-fe002-dev') {
    addCheck(
      'dev_launch_scene_fe002_dev',
      launchScene === 'db://assets/scenes/Fe002Dev.scene',
      `launchScene=${launchScene}`
    );
    const mainJs = textFiles.find((t) => t.file === 'assets/main/index.js')?.text ?? '';
    const hasDevHarness =
      mainJs.includes('Fe002DevBootEntry') &&
      mainJs.includes('__FE002_DEV_HARNESS__') &&
      mainJs.includes('createProductionFishingEngine') &&
      mainJs.includes('createGameApplication');
    addCheck('dev_bundle_has_real_engine_and_harness', hasDevHarness, `hasDevHarness=${hasDevHarness}`);
  } else if (targetName === 'web-mobile-fe003-dev') {
    addCheck(
      'dev_launch_scene_fe003_dev',
      launchScene === 'db://assets/scenes/Fe003Dev.scene',
      `launchScene=${launchScene}`
    );
    const mainJs = textFiles.find((t) => t.file === 'assets/main/index.js')?.text ?? '';
    const hasPersistentHarness =
      mainJs.includes('Fe003DevBootEntry') &&
      mainJs.includes('__FE003_DEV_HARNESS__') &&
      mainJs.includes('createProductionFishingEngine') &&
      mainJs.includes('createPersistentGameApplication') &&
      mainJs.includes('ThreeSlotSaveRepository') &&
      mainJs.includes('WebIndexedDbFilePort') &&
      mainJs.includes('createWebSaveDomainLock');
    addCheck('fe003_dev_bundle_has_real_be009_persistence', hasPersistentHarness, `hasPersistentHarness=${hasPersistentHarness}`);
    const hasRamMockLeak =
      mainJs.includes('DevMemorySaveRepository') ||
      mainJs.includes('MockApplicationApi') ||
      mainJs.includes('DevFakeAdCoordinator');
    addCheck('fe003_dev_bundle_zero_ram_save_or_fake_ad', !hasRamMockLeak, `hasRamMockLeak=${hasRamMockLeak}`);
  }

  if (
    isDefaultRepoBuildRoot &&
    (targetName === 'web-mobile' || targetName === 'wechatgame' || targetName === 'web-mobile-fe003-dev')
  ) {
    const provPath = path.join(defaultBuildRoot, 'fe003-runtime-provenance.json');
    const cachePath = path.join(defaultBuildRoot, 'fe003-trusted-build-cache.json');
    const provenanceFailures = [];

    const gitRes = verifyBe009GitProvenance(defaultRepoRoot);
    if (!gitRes.ok) {
      provenanceFailures.push(`gitProvenance: ${gitRes.reason}`);
    }

    const toolchain = getActualToolchainMetadata(defaultRepoRoot);
    const inputInfo = gitRes.ok
      ? computeBe009InputDigest(defaultRepoRoot, gitRes.verifiedBe009Sha, toolchain)
      : { ok: false, inputDigestSha256: null, missingInput: 'git_failed' };
    if (!inputInfo.ok) {
      provenanceFailures.push(`inputDigest computation failed (${inputInfo.missingInput ?? 'unknown'})`);
    }

    const actualAllDist = collectAllPackageDistInventory(defaultRepoRoot);
    const rtCheck = verifyRuntimeDistDirectoryParity(defaultRepoRoot);
    if (!rtCheck.ok) {
      provenanceFailures.push(...rtCheck.errors);
    }
    const fingerprintErrors = verifyAgainstFrozenBe009Fingerprint(rtCheck, toolchain);
    if (fingerprintErrors.length > 0) {
      provenanceFailures.push(...fingerprintErrors);
    }

    if (!fs.existsSync(provPath) || !fs.existsSync(cachePath)) {
      provenanceFailures.push('missing fe003-runtime-provenance.json or fe003-trusted-build-cache.json');
    } else {
      try {
        const prov = JSON.parse(fs.readFileSync(provPath, 'utf8'));
        const cache = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
        if (prov.schema !== 'fe003-runtime-provenance-v1') provenanceFailures.push('invalid provenance schema');
        if (cache.schema !== 'fe003-trusted-build-cache-v1') provenanceFailures.push('invalid cache schema');
        if (prov.backendFrozenSha !== FROZEN_BE009_RUNTIME_FINGERPRINT.backendFrozenSha) {
          provenanceFailures.push('provenance backendFrozenSha mismatch');
        }
        if (prov.gitProvenanceVerified !== true || prov.protectedPathsZeroDiff !== true || prov.declarationEsmPairingVerified !== true) {
          provenanceFailures.push('provenance verification flags not true');
        }
        if (!inputInfo.ok || prov.inputDigestSha256 !== inputInfo.inputDigestSha256 || cache.inputDigestSha256 !== inputInfo.inputDigestSha256) {
          provenanceFailures.push('inputDigestSha256 mismatch against actual repository inputs on disk');
        }
        if (cache.allDistManifestSha256 !== actualAllDist.manifestSha256 || prov.trustedCacheManifestSha256 !== actualAllDist.manifestSha256) {
          provenanceFailures.push('allDistManifestSha256 mismatch against actual packages/*/dist files on disk');
        }
        if (prov.combinedManifestSha256 !== rtCheck.combinedManifestSha256 || prov.combinedManifestSha256 !== FROZEN_BE009_RUNTIME_FINGERPRINT.expectedCombinedManifestSha256) {
          provenanceFailures.push('combinedManifestSha256 mismatch against runtime-dist and/or frozen BE-009 fingerprint');
        }
        if (prov.contractsDistIndexDtsSha256 !== rtCheck.contractsDistIndexDtsSha256 || cache.contractsDistIndexDtsSha256 !== rtCheck.contractsDistIndexDtsSha256) {
          provenanceFailures.push('contractsDistIndexDtsSha256 mismatch against disk or frozen BE-009 fingerprint');
        }
        if (prov.syncedFileCount !== FROZEN_BE009_RUNTIME_FINGERPRINT.expectedSyncedFileCount || prov.mjsModuleCount !== FROZEN_BE009_RUNTIME_FINGERPRINT.expectedMjsModuleCount) {
          provenanceFailures.push('syncedFileCount / mjsModuleCount mismatch against frozen BE-009 baseline');
        }
        if (cache.nodeVersion !== toolchain.node || prov.versions?.node !== toolchain.node || cache.typescriptVersion !== toolchain.typescript || prov.versions?.typescript !== toolchain.typescript) {
          provenanceFailures.push('recorded Node.js / TypeScript toolchain metadata mismatch against actual host toolchain');
        }
      } catch (e) {
        provenanceFailures.push(`provenance/cache parse error: ${e instanceof Error ? e.message : String(e)}`);
      }
    }

    const provOk = provenanceFailures.length === 0;
    const provDetail = provOk
      ? `verified independent frozen BE-009 fingerprint combined=${rtCheck.combinedManifestSha256} node=${toolchain.node} ts=${toolchain.typescript}`
      : provenanceFailures.join('; ');
    addCheck('fe003_be009_runtime_provenance_verified', provOk, provDetail);
  }

  if (verifyArtifactProvenance && artifactProvenanceApi) {
    const allowlist = artifactProvenanceApi.TARGET_ASSET_ALLOWLISTS[targetName] ?? [];
    const artRes = artifactProvenanceApi.verifyFinalBuildArtifactProvenance({
      repoRoot: repoRootForProvenance,
      buildRoot,
      target: targetName,
      allowlistRelPaths: allowlist,
    });
    addCheck(
      'fe003_final_artifact_provenance_verified',
      artRes.ok,
      artRes.ok
        ? `verified final bundle against ${artRes.recordPath} (files=${artRes.actualFileCount}, digest=${artRes.actualBundleDigestSha256})`
        : artRes.failures.join('; ')
    );
  }

  const targetStatus = failures.length === 0 ? 'PASS' : 'FAIL';
  if (targetStatus === 'FAIL') report.overallStatus = 'FAIL';

  report.targets[targetName] = {
    status: targetStatus,
    fileCount: files.length,
    totalBytes,
    bundleDigestSha256,
    launchScene,
    mainScenes,
    mainModuleDepsCount: mainDeps.length,
    mainModuleDeps: mainDeps,
    registeredModulesCount: declaredModules.length,
    subpackages: settingsJson?.assets?.subpackages ?? [],
    checks,
    failures,
    files,
  };
}

report.finalArtifactIntegrityVerified = Boolean(verifyArtifactProvenance && report.overallStatus === 'PASS');

const serialized = JSON.stringify(report, null, 2) + '\n';
if (outArg) {
  const outPath = path.resolve(outArg);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, serialized, 'utf8');
}

for (const [name, t] of Object.entries(report.targets)) {
  console.log(
    `[FE-002-R1 Build Audit] ${name}: status=${t.status} files=${t.fileCount ?? 0} bytes=${t.totalBytes ?? 0} digest=${t.bundleDigestSha256 ?? '-'} launch=${t.launchScene ?? '-'}`
  );
  for (const f of t.failures || []) {
    console.error(`  FAIL -> ${f}`);
  }
}
console.log(
  `[FE-002-R1 Build Audit] TRUST_BOUNDARY: scope=${report.verificationScope} finalArtifactIntegrityVerified=${report.finalArtifactIntegrityVerified}` +
    (verifyArtifactProvenance
      ? ''
      : ' (structural audit alone does NOT verify final bundle bytes against a trusted build record; run verify-build-artifacts.mjs or pass --verify-artifact-provenance)')
);
console.log(`[FE-002-R1 Build Audit] OVERALL: ${report.overallStatus}`);
if (report.overallStatus !== 'PASS') {
  process.exit(1);
}
