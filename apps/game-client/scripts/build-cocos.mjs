/**
 * Reproducible Cocos Creator 3.8.8 CLI build runner with build-time project staging isolation.
 * Usage: node scripts/build-cocos.mjs <web-mobile|web-mobile-fe003-dev|web-mobile-fe002-dev|web-mobile-fe001-dev|web-mobile-s0|wechatgame>
 *
 * Isolation guarantee (FE-002-R1-01 / FE-003-D):
 * - Every target builds inside a clean, freshly staged Cocos project directory under
 *   `.build-staging/<target>/` populated ONLY with that target's explicit asset allowlist.
 * - Formal targets (`web-mobile`, `wechatgame`) physically exclude ALL dev/test/mock,
 *   fault-injection, virtual-clock, and S0 spike scripts/scenes from `assets/` BEFORE Cocos compiles.
 * - Sequential builds never share `library/`, `temp/`, or `assets/` caches across targets.
 * - Post-build validation runs both structural checks and full-bundle isolation auditing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(clientRoot, '../..');
const buildRoot = path.resolve(clientRoot, 'build');
const target = process.argv[2] || 'web-mobile';
const isDirectCli = Boolean(
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
);

export const CONFIG_MAP = {
  'web-mobile': {
    configPath: path.join(clientRoot, 'build-configs', 'buildConfig_web-mobile.json'),
    outName: 'web-mobile',
  },
  'web-mobile-fe003-dev': {
    configPath: path.join(clientRoot, 'build-configs', 'buildConfig_web-mobile_fe003_dev.json'),
    outName: 'web-mobile-fe003-dev',
  },
  'web-mobile-fe002-dev': {
    configPath: path.join(clientRoot, 'build-configs', 'buildConfig_web-mobile_fe002_dev.json'),
    outName: 'web-mobile-fe002-dev',
  },
  'web-mobile-fe001-dev': {
    configPath: path.join(clientRoot, 'build-configs', 'buildConfig_web-mobile_fe001_dev.json'),
    outName: 'web-mobile-fe001-dev',
  },
  'web-mobile-s0': {
    configPath: path.join(clientRoot, 'build-configs', 'buildConfig_web-mobile_s0.json'),
    outName: 'web-mobile-s0',
  },
  wechatgame: {
    configPath: path.join(clientRoot, 'build-configs', 'buildConfig_wechatgame.json'),
    outName: 'wechatgame',
  },
};

if (isDirectCli && !CONFIG_MAP[target]) {
  console.error(
    `Unsupported target "${target}". Expected: web-mobile | web-mobile-fe003-dev | web-mobile-fe002-dev | web-mobile-fe001-dev | web-mobile-s0 | wechatgame`
  );
  process.exit(2);
}

const FORMAL_CORE_ASSETS = [
  'resources.meta',
  'resources/textures.meta',
  'resources/textures/white_pixel.png',
  'resources/textures/white_pixel.png.meta',
  'resources/ui.meta',
  'resources/ui',
  'scenes.meta',
  'scenes/MainGame.scene',
  'scenes/MainGame.scene.meta',
  'scripts.meta',
  'scripts/app.meta',
  'scripts/app',
  'scripts/bootstrap.meta',
  'scripts/bootstrap/FormalGameBootEntry.ts',
  'scripts/bootstrap/FormalGameBootEntry.ts.meta',
  'scripts/platform.meta',
  'scripts/platform/PlatformTypes.ts',
  'scripts/platform/PlatformTypes.ts.meta',
  'scripts/platform/RuntimeClockProvider.ts',
  'scripts/platform/RuntimeClockProvider.ts.meta',
  'scripts/platform/RuntimeIdentityProvider.ts',
  'scripts/platform/RuntimeIdentityProvider.ts.meta',
  'scripts/platform/WebIndexedDbFilePort.ts',
  'scripts/platform/WebIndexedDbFilePort.ts.meta',
  'scripts/platform/WeChatFsFilePort.ts',
  'scripts/platform/WeChatFsFilePort.ts.meta',
  'scripts/platform/WeChatLifecycleProvider.ts',
  'scripts/platform/WeChatLifecycleProvider.ts.meta',
  'scripts/runtime-dist.meta',
  'scripts/runtime-dist',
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
];

export const TARGET_ASSET_ALLOWLISTS = {
  'web-mobile': [...FORMAL_CORE_ASSETS],
  wechatgame: [
    ...FORMAL_CORE_ASSETS,
    'subpackages.meta',
    'subpackages/spike-pack.meta',
    'subpackages/spike-pack',
  ],
  'web-mobile-fe003-dev': [
    'resources.meta',
    'resources/textures.meta',
    'resources/textures/white_pixel.png',
    'resources/textures/white_pixel.png.meta',
    'resources/ui.meta',
    'resources/ui',
    'scenes.meta',
    'scenes/Fe003Dev.scene',
    'scenes/Fe003Dev.scene.meta',
    'scripts.meta',
    'scripts/app.meta',
    'scripts/app',
    'scripts/platform.meta',
    'scripts/platform/PlatformTypes.ts',
    'scripts/platform/PlatformTypes.ts.meta',
    'scripts/platform/RuntimeClockProvider.ts',
    'scripts/platform/RuntimeClockProvider.ts.meta',
    'scripts/platform/RuntimeIdentityProvider.ts',
    'scripts/platform/RuntimeIdentityProvider.ts.meta',
    'scripts/platform/WebIndexedDbFilePort.ts',
    'scripts/platform/WebIndexedDbFilePort.ts.meta',
    'scripts/platform/WeChatFsFilePort.ts',
    'scripts/platform/WeChatFsFilePort.ts.meta',
    'scripts/platform/WeChatLifecycleProvider.ts',
    'scripts/platform/WeChatLifecycleProvider.ts.meta',
    'scripts/runtime-dist.meta',
    'scripts/runtime-dist',
    'scripts/testing.meta',
    'scripts/testing/DevConfigFixture.ts',
    'scripts/testing/DevConfigFixture.ts.meta',
    'scripts/testing/Fe003DevBootEntry.ts',
    'scripts/testing/Fe003DevBootEntry.ts.meta',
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
  ],
  'web-mobile-fe002-dev': [
    'resources.meta',
    'resources/textures.meta',
    'resources/textures/white_pixel.png',
    'resources/textures/white_pixel.png.meta',
    'scenes.meta',
    'scenes/Fe002Dev.scene',
    'scenes/Fe002Dev.scene.meta',
    'scripts.meta',
    'scripts/app.meta',
    'scripts/app',
    'scripts/platform.meta',
    'scripts/platform/PlatformTypes.ts',
    'scripts/platform/PlatformTypes.ts.meta',
    'scripts/platform/RuntimeClockProvider.ts',
    'scripts/platform/RuntimeClockProvider.ts.meta',
    'scripts/platform/WeChatLifecycleProvider.ts',
    'scripts/platform/WeChatLifecycleProvider.ts.meta',
    'scripts/runtime-dist.meta',
    'scripts/runtime-dist',
    'scripts/testing.meta',
    'scripts/testing/DevConfigFixture.ts',
    'scripts/testing/DevConfigFixture.ts.meta',
    'scripts/testing/DevRuntimePorts.ts',
    'scripts/testing/DevRuntimePorts.ts.meta',
    'scripts/testing/Fe002DevBootEntry.ts',
    'scripts/testing/Fe002DevBootEntry.ts.meta',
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
  ],
  'web-mobile-s0': [
    'resources.meta',
    'resources',
    'scenes.meta',
    'scenes/Boot.scene',
    'scenes/Boot.scene.meta',
    'subpackages.meta',
    'subpackages/spike-pack.meta',
    'subpackages/spike-pack',
    'scripts.meta',
    'scripts/bootstrap.meta',
    'scripts/bootstrap/BootEntry.ts',
    'scripts/bootstrap/BootEntry.ts.meta',
    'scripts/platform.meta',
    'scripts/platform',
    'scripts/shared.meta',
    'scripts/shared',
    'scripts/ui.meta',
    'scripts/ui/CodeFirstFactory.ts',
    'scripts/ui/CodeFirstFactory.ts.meta',
    'scripts/ui/OverviewPage.ts',
    'scripts/ui/OverviewPage.ts.meta',
    'scripts/ui/PageRouter.ts',
    'scripts/ui/PageRouter.ts.meta',
    'scripts/ui/PlatformPage.ts',
    'scripts/ui/PlatformPage.ts.meta',
    'scripts/ui/ResponsiveCanvas.ts',
    'scripts/ui/ResponsiveCanvas.ts.meta',
  ],
  'web-mobile-fe001-dev': [
    'resources.meta',
    'resources',
    'scenes.meta',
    'scenes/Boot.scene',
    'scenes/Boot.scene.meta',
    'subpackages.meta',
    'subpackages/spike-pack.meta',
    'subpackages/spike-pack',
    'scripts.meta',
    'scripts/app.meta',
    'scripts/app',
    'scripts/bootstrap.meta',
    'scripts/bootstrap/BootEntry.ts',
    'scripts/bootstrap/BootEntry.ts.meta',
    'scripts/platform.meta',
    'scripts/platform',
    'scripts/runtime-dist.meta',
    'scripts/runtime-dist',
    'scripts/shared.meta',
    'scripts/shared',
    'scripts/testing.meta',
    'scripts/testing/MockApplicationApi.ts',
    'scripts/testing/MockApplicationApi.ts.meta',
    'scripts/ui.meta',
    'scripts/ui/CodeFirstFactory.ts',
    'scripts/ui/CodeFirstFactory.ts.meta',
    'scripts/ui/ConfirmDialog.ts',
    'scripts/ui/ConfirmDialog.ts.meta',
    'scripts/ui/FormalShellView.ts',
    'scripts/ui/FormalShellView.ts.meta',
    'scripts/ui/GameTheme.ts',
    'scripts/ui/GameTheme.ts.meta',
    'scripts/ui/OverviewPage.ts',
    'scripts/ui/OverviewPage.ts.meta',
    'scripts/ui/PageRouter.ts',
    'scripts/ui/PageRouter.ts.meta',
    'scripts/ui/PlatformPage.ts',
    'scripts/ui/PlatformPage.ts.meta',
    'scripts/ui/ResponsiveCanvas.ts',
    'scripts/ui/ResponsiveCanvas.ts.meta',
  ],
};

const FORBIDDEN_STAGED_FORMAL_PATTERNS = [
  /scripts\/testing\//i,
  /DevConfigFixture/i,
  /DevRuntimePorts/i,
  /Fe002DevBootEntry/i,
  /Fe003DevBootEntry/i,
  /MockApplicationApi/i,
  /\/BootEntry\.ts(?:\.meta)?$/i,
  /FaultInjectingFilePort/i,
  /ExperimentalAdProvider/i,
  /PlatformVerificationSuite/i,
  /BrowserFilePort/i,
  /WeChatClockProvider/i,
  /WeChatFilePort/i,
  /SingleWriterSaveCoordinator/i,
  /FormalShellView/i,
  /OverviewPage/i,
  /PlatformPage/i,
  /PageRouter/i,
  /ResponsiveCanvas/i,
  /SharedCoreBridge/i,
  /Fe002Dev\.scene/i,
  /Fe003Dev\.scene/i,
  /Boot\.scene/i,
  /spike_fixture\.json/i,
  /spike_badge\.png/i,
];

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

function listFilesRel(root, base = root) {
  const out = [];
  if (!fs.existsSync(root)) return out;
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) out.push(...listFilesRel(full, base));
    else out.push(path.relative(base, full).replace(/\\/g, '/'));
  }
  return out.sort();
}

function stageIsolatedProject(targetName, stagingDir) {
  fs.rmSync(stagingDir, { recursive: true, force: true });
  fs.mkdirSync(stagingDir, { recursive: true });

  // Copy project scaffolding (settings, tsconfig, package.json, .creator, profiles)
  for (const item of ['.creator', 'settings', 'profiles', 'tsconfig.json']) {
    const src = path.join(clientRoot, item);
    if (fs.existsSync(src)) {
      copyPathSync(src, path.join(stagingDir, item));
    }
  }
  const pkgJson = JSON.parse(fs.readFileSync(path.join(clientRoot, 'package.json'), 'utf8'));
  if (pkgJson.dependencies && pkgJson.dependencies['@idle-fishing/game-core']) {
    pkgJson.dependencies['@idle-fishing/game-core'] = 'file:../../../../packages/game-core';
  }
  fs.writeFileSync(path.join(stagingDir, 'package.json'), JSON.stringify(pkgJson, null, 2) + '\n', 'utf8');

  // Copy ONLY allowlisted assets
  const allowlist = TARGET_ASSET_ALLOWLISTS[targetName];
  const srcAssets = path.join(clientRoot, 'assets');
  const dstAssets = path.join(stagingDir, 'assets');
  fs.mkdirSync(dstAssets, { recursive: true });
  for (const rel of allowlist) {
    const src = path.join(srcAssets, rel);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing allowlisted asset for target=${targetName}: ${src}`);
    }
    copyPathSync(src, path.join(dstAssets, rel));
  }

  // Pre-build isolation guard on staged formal project
  const stagedFiles = listFilesRel(dstAssets);
  if (targetName === 'web-mobile' || targetName === 'wechatgame') {
    const violations = [];
    for (const f of stagedFiles) {
      for (const re of FORBIDDEN_STAGED_FORMAL_PATTERNS) {
        if (re.test(f)) violations.push({ file: f, pattern: re.source });
      }
      if (targetName === 'web-mobile' && /spike-pack/i.test(f)) {
        violations.push({ file: f, pattern: 'spike-pack' });
      }
    }
    if (violations.length > 0) {
      throw new Error(`Staged formal project ${targetName} contains forbidden assets: ${JSON.stringify(violations)}`);
    }
  }

  return { stagingDir, stagedAssetCount: stagedFiles.length };
}

function dirSize(dir) {
  if (!fs.existsSync(dir)) return { bytes: 0, files: 0 };
  let bytes = 0;
  let files = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = dirSize(full);
      bytes += sub.bytes;
      files += sub.files;
    } else {
      bytes += fs.statSync(full).size;
      files += 1;
    }
  }
  return { bytes, files };
}

function buildExitError(message, exitCode) {
  const err = new Error(message);
  err.exitCode = exitCode;
  return err;
}

async function runBuildCli() {
  const { configPath, outName } = CONFIG_MAP[target];
  if (!outName || /[\\/]|\.\./.test(outName)) {
    console.error(`[FE-002 Build] FAIL: Unsafe build output name "${outName}" for target "${target}"`);
    process.exit(2);
  }
  const outDir = path.resolve(buildRoot, outName);
  const outRel = path.relative(buildRoot, outDir);
  if (!outRel || outRel.startsWith('..') || path.isAbsolute(outRel)) {
    console.error(`[FE-002 Build] FAIL: Output path escapes build root: ${outDir}`);
    process.exit(2);
  }
  const artifactRecordPath = path.join(buildRoot, `fe003-artifact-provenance-${target}.json`);
  const stagingDir = path.join(clientRoot, '.build-staging', target);

  let stagedAssetCount = 0;
  let result;
  let elapsedMs = 0;
  let totalStats = { bytes: 0, files: 0 };
  let exists = false;

  // Invalidate ONLY this validated target's previous output and artifact record BEFORE config, sync, toolchain,
  // staging, or build checks so any failure cannot leave stale artifacts or reusable trusted build records.
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.rmSync(artifactRecordPath, { force: true });

  try {
    if (!fs.existsSync(configPath)) {
      throw buildExitError(`[FE-002 Build] FAIL: Missing Cocos build config: ${configPath}`, 2);
    }

    // Ensure formal BE-009 dist/cocos runtime artifacts are cleanly rebuilt from frozen source before Cocos build
    const syncScript = path.join(__dirname, 'sync-be009-runtime.mjs');
    if (!fs.existsSync(syncScript)) {
      throw buildExitError(`[FE-003 Build] FAIL: Missing BE-009 sync script: ${syncScript}`, 1);
    }
    const syncRes = spawnSync(process.execPath, [syncScript, '--build'], { cwd: clientRoot, stdio: 'inherit' });
    if (syncRes.status !== 0) {
      throw buildExitError(
        `[FE-003 Build] BE-009 runtime artifact sync failed with exit code ${syncRes.status}`,
        syncRes.status || 1
      );
    }

    const cocosExe =
      process.env.COCOS_CREATOR_EXE !== undefined
        ? process.env.COCOS_CREATOR_EXE
        : 'C:\\ProgramData\\cocos\\editors\\Creator\\3.8.8\\CocosCreator.exe';
    if (!cocosExe || !fs.existsSync(cocosExe)) {
      throw buildExitError(`CocosCreator.exe not found at: ${cocosExe || '<empty>'}`, 3);
    }

    const staged = stageIsolatedProject(target, stagingDir);
    stagedAssetCount = staged.stagedAssetCount;

    const args = ['--project', stagingDir, '--build', `configPath=${configPath}`];
    console.log(`[FE-002 Build] Target: ${target}`);
    console.log(`[FE-002 Build] Isolated Staging Project: ${stagingDir} (${stagedAssetCount} asset files)`);
    console.log(`[FE-002 Build] Exe: ${cocosExe}`);
    console.log(`[FE-002 Build] Args: ${JSON.stringify(args)}`);

    const t0 = Date.now();
    result = spawnSync(cocosExe, args, {
      cwd: stagingDir,
      encoding: 'utf8',
      windowsHide: true,
      maxBuffer: 50 * 1024 * 1024,
    });
    elapsedMs = Date.now() - t0;

    // Refresh Cocos-generated TypeScript engine declarations for clientRoot when produced by formal/dev builds
    const stagedDeclDir = path.join(stagingDir, 'temp', 'declarations');
    if (fs.existsSync(path.join(stagedDeclDir, 'cc.d.ts'))) {
      const clientDeclDir = path.join(clientRoot, 'temp', 'declarations');
      fs.rmSync(clientDeclDir, { recursive: true, force: true });
      copyPathSync(stagedDeclDir, clientDeclDir);
    }

    const stagedOutDir = path.join(stagingDir, 'build', outName);
    if (fs.existsSync(stagedOutDir)) {
      fs.rmSync(outDir, { recursive: true, force: true });
      copyPathSync(stagedOutDir, outDir);
    } else {
      fs.rmSync(outDir, { recursive: true, force: true });
    }
    exists = fs.existsSync(outDir);
    totalStats = dirSize(outDir);

    console.log(`[FE-000 Build] Raw Exit Code: ${result.status}`);
    console.log(`[FE-000 Build] Duration: ${elapsedMs} ms`);
    console.log(`[FE-000 Build] Output Exists: ${exists} (${outDir})`);
    console.log(
      `[FE-000 Build] Total Output: ${totalStats.files} files, ${(totalStats.bytes / 1024).toFixed(2)} KB (${totalStats.bytes} bytes)`
    );

    const combinedLog = `${result.stdout || ''}\n${result.stderr || ''}`;
    const workerExitWarn = /Workers failed to exit gracefully/i.test(combinedLog);
    const missingClassErr = /Missing class:|Script .+ is missing or invalid/i.test(combinedLog);
    if (workerExitWarn) {
      console.log('[FE-000 Build] Notice: Cocos CLI stderr contained "Workers failed to exit gracefully"');
    }
    if (missingClassErr) {
      console.error('[FE-000 Build] ERROR: Missing class / invalid scene script detected in Cocos log');
    }

    if (result.stdout) {
      const tail = result.stdout.split(/\r?\n/).slice(-25).join('\n');
      console.log('--- STDOUT TAIL ---\n' + tail);
    }
    if (result.stderr) {
      const tail = result.stderr.split(/\r?\n/).slice(-25).join('\n');
      console.log('--- STDERR TAIL ---\n' + tail);
    }

    const rawOk = (result.status === 36 || result.status === 0) && exists && totalStats.files > 0 && !missingClassErr;
    if (!rawOk) {
      throw buildExitError(
        `[FE-000 Build] FAILED (status=${result.status}, outputExists=${exists}, missingClass=${missingClassErr})`,
        result.status && result.status !== 36 ? result.status : 1
      );
    }

    // Strict artifact manifest & isolation validation (fail closed if any audit script is missing)
    const errors = [];
    let structuralIsolationAuditStatus = 'N/A';
    let wechatStaticAuditStatus = 'N/A';
    const postIsolationAuditJsonPath = path.join(stagingDir, 'post-build-isolation-audit.json');
    const postWechatAuditJsonPath = path.join(stagingDir, 'post-build-wechat-audit.json');
    if (target === 'web-mobile' || target === 'web-mobile-fe002-dev' || target === 'web-mobile-fe003-dev') {
      for (const rel of ['index.html', 'src/settings.json', 'assets/main', 'assets/resources']) {
        if (!fs.existsSync(path.join(outDir, rel))) {
          errors.push(`Missing required ${target} artifact: ${rel}`);
        }
      }
      const isoAudit = path.resolve(repoRoot, 'tests/frontend/fe-002-r1/audit-build-isolation.mjs');
      if (!fs.existsSync(isoAudit)) {
        errors.push(`Missing required isolation audit script: ${isoAudit}`);
        structuralIsolationAuditStatus = 'FAIL';
      } else {
        const check = spawnSync(
          process.execPath,
          [isoAudit, `--targets=${target}`, `--out=${postIsolationAuditJsonPath}`],
          { cwd: repoRoot, stdio: 'inherit' }
        );
        if (check.status !== 0 || !fs.existsSync(postIsolationAuditJsonPath)) {
          errors.push(`Isolation audit failed for ${target} with exit code ${check.status}`);
          structuralIsolationAuditStatus = 'FAIL';
        } else {
          const parsedIso = JSON.parse(fs.readFileSync(postIsolationAuditJsonPath, 'utf8'));
          if (parsedIso?.overallStatus !== 'PASS' || parsedIso?.targets?.[target]?.status !== 'PASS') {
            errors.push(`Isolation audit JSON did not report PASS for ${target}`);
            structuralIsolationAuditStatus = 'FAIL';
          } else {
            structuralIsolationAuditStatus = 'PASS';
          }
        }
      }
    } else if (target === 'web-mobile-s0' || target === 'web-mobile-fe001-dev') {
      for (const rel of ['index.html', 'src/settings.json', 'assets/main', 'assets/resources', 'assets/spike-pack']) {
        if (!fs.existsSync(path.join(outDir, rel))) {
          errors.push(`Missing required ${target} artifact: ${rel}`);
        }
      }
    } else if (target === 'wechatgame') {
      const verifier = path.resolve(repoRoot, 'tests/frontend/fe-000/verify-wechat-build.mjs');
      if (fs.existsSync(verifier)) {
        const check = spawnSync(process.execPath, [verifier, outDir, postWechatAuditJsonPath], {
          cwd: clientRoot,
          stdio: 'inherit',
        });
        if (check.status !== 0 || !fs.existsSync(postWechatAuditJsonPath)) {
          errors.push(`WeChat artifact verifier failed with exit code ${check.status}`);
          wechatStaticAuditStatus = 'FAIL';
        } else {
          const parsedWx = JSON.parse(fs.readFileSync(postWechatAuditJsonPath, 'utf8'));
          if (parsedWx?.status !== 'PASS') {
            errors.push('WeChat artifact verifier JSON did not report PASS');
            wechatStaticAuditStatus = 'FAIL';
          } else {
            wechatStaticAuditStatus = 'PASS';
          }
        }
      } else {
        errors.push(`Missing WeChat artifact verifier: ${verifier}`);
        wechatStaticAuditStatus = 'FAIL';
      }
      const isoAudit = path.resolve(repoRoot, 'tests/frontend/fe-002-r1/audit-build-isolation.mjs');
      if (!fs.existsSync(isoAudit)) {
        errors.push(`Missing required isolation audit script: ${isoAudit}`);
        structuralIsolationAuditStatus = 'FAIL';
      } else {
        const check = spawnSync(
          process.execPath,
          [isoAudit, '--targets=wechatgame', `--out=${postIsolationAuditJsonPath}`],
          { cwd: repoRoot, stdio: 'inherit' }
        );
        if (check.status !== 0 || !fs.existsSync(postIsolationAuditJsonPath)) {
          errors.push(`Isolation audit failed for wechatgame with exit code ${check.status}`);
          structuralIsolationAuditStatus = 'FAIL';
        } else {
          const parsedIso = JSON.parse(fs.readFileSync(postIsolationAuditJsonPath, 'utf8'));
          if (parsedIso?.overallStatus !== 'PASS' || parsedIso?.targets?.wechatgame?.status !== 'PASS') {
            errors.push('Isolation audit JSON did not report PASS for wechatgame');
            structuralIsolationAuditStatus = 'FAIL';
          } else {
            structuralIsolationAuditStatus = 'PASS';
          }
        }
      }
    }

    if (errors.length > 0) {
      throw buildExitError(errors.map((e) => `[FE-000 Build] ARTIFACT ERROR: ${e}`).join('\n'), 1);
    }

    // Private in-pipeline trusted artifact provenance emission (FE-003-R3-01):
    // Never exported as a callable helper; only reachable after sync, Cocos build, and post-build audits succeed.
    const provModPath = path.join(__dirname, 'build-artifact-provenance.mjs');
    const fpModPath = path.join(__dirname, 'be009-frozen-fingerprint.mjs');
    if (!fs.existsSync(provModPath) || !fs.existsSync(fpModPath)) {
      throw buildExitError('[FE-003 Build] FAIL: Missing provenance/fingerprint modules', 1);
    }
    const [
      {
        ARTIFACT_PROVENANCE_SCHEMA,
        TARGET_CONFIGS,
        auditStagedRuntimeDist,
        collectDirectoryInventory,
        computeFrontendBuildInputs,
        getArtifactProvenanceRecordPath,
        getFrontendGitInfo,
        sha256FileChunked,
        verifyFinalBuildArtifactProvenance,
      },
      {
        FROZEN_BE009_RUNTIME_FINGERPRINT,
        computeBe009InputDigest,
        getActualToolchainMetadata,
        sha256Text,
        verifyAgainstFrozenBe009Fingerprint,
        verifyBe009GitProvenance,
        verifyRuntimeDistDirectoryParity,
      },
    ] = await Promise.all([
      import(new URL(`file:///${provModPath.replace(/\\/g, '/')}`).href),
      import(new URL(`file:///${fpModPath.replace(/\\/g, '/')}`).href),
    ]);

    const cfgMeta = TARGET_CONFIGS[target];
    if (!cfgMeta) {
      throw buildExitError(`[FE-003 Build] FAIL: Unsupported target "${target}"`, 2);
    }
    if ((result.status !== 0 && result.status !== 36) || missingClassErr || !exists || totalStats.files === 0) {
      throw buildExitError('[FE-003 Build] FAIL: Cocos build outcome invalid for provenance emission', 1);
    }
    if (cfgMeta.runsStructuralAudit && structuralIsolationAuditStatus !== 'PASS') {
      throw buildExitError('[FE-003 Build] FAIL: Structural isolation audit did not pass', 1);
    }
    if (cfgMeta.runsWeChatAudit && wechatStaticAuditStatus !== 'PASS') {
      throw buildExitError('[FE-003 Build] FAIL: WeChat static audit did not pass', 1);
    }

    const gitRes = verifyBe009GitProvenance(repoRoot);
    if (!gitRes.ok) {
      throw buildExitError(`[FE-003 Build] FAIL: BE-009 git provenance check failed (${gitRes.reason})`, 1);
    }
    const frontendGit = getFrontendGitInfo(repoRoot);
    if (!frontendGit.ok) {
      throw buildExitError(`[FE-003 Build] FAIL: Frontend git check failed (${frontendGit.reason})`, 1);
    }
    const runtimeProvPath = path.join(buildRoot, 'fe003-runtime-provenance.json');
    if (!fs.existsSync(runtimeProvPath)) {
      throw buildExitError(`[FE-003 Build] FAIL: Missing runtime provenance (${runtimeProvPath})`, 1);
    }
    const runtimeProvRaw = fs.readFileSync(runtimeProvPath, 'utf8');
    const runtimeProvSha256 = sha256Text(runtimeProvRaw);
    const runtimeProv = JSON.parse(runtimeProvRaw);
    if (
      runtimeProv?.schema !== 'fe003-runtime-provenance-v1' ||
      runtimeProv?.provenanceSource !== 'CLEAN_SOURCE_BUILD' ||
      runtimeProv?.builtDuringSync !== true ||
      runtimeProv?.frozenFingerprintVerified !== true
    ) {
      throw buildExitError('[FE-003 Build] FAIL: Runtime provenance is not a verified CLEAN_SOURCE_BUILD', 1);
    }

    const toolchain = getActualToolchainMetadata(repoRoot);
    const cocosExeSha256 = sha256FileChunked(cocosExe);
    const be009Inputs = computeBe009InputDigest(repoRoot, gitRes.verifiedBe009Sha, toolchain);
    if (!be009Inputs.ok || be009Inputs.inputDigestSha256 !== runtimeProv.inputDigestSha256) {
      throw buildExitError('[FE-003 Build] FAIL: BE-009 inputDigest mismatch against runtime provenance', 1);
    }
    const rtParity = verifyRuntimeDistDirectoryParity(repoRoot);
    const fpErrors = rtParity.ok ? verifyAgainstFrozenBe009Fingerprint(rtParity, toolchain) : rtParity.errors;
    if (fpErrors.length > 0) {
      throw buildExitError(`[FE-003 Build] FAIL: runtime-dist fingerprint error: ${fpErrors.join('; ')}`, 1);
    }
    const frontendInputs = computeFrontendBuildInputs(
      repoRoot,
      target,
      TARGET_ASSET_ALLOWLISTS[target],
      toolchain,
      cocosExeSha256
    );
    if (!frontendInputs.ok) {
      throw buildExitError(`[FE-003 Build] FAIL: ${frontendInputs.reason}`, 1);
    }
    const stagingAssetsInv = collectDirectoryInventory(path.join(stagingDir, 'assets'));
    let stagingRtAudit = null;
    if (cfgMeta.includesRuntimeDist) {
      stagingRtAudit = auditStagedRuntimeDist(stagingDir);
      if (!stagingRtAudit.ok) {
        throw buildExitError('[FE-003 Build] FAIL: staging runtime-dist failed frozen BE-009 verification', 1);
      }
    }
    const outputInv = collectDirectoryInventory(outDir);
    if (outputInv.fileCount === 0) {
      throw buildExitError(`[FE-003 Build] FAIL: empty build output directory (${outDir})`, 1);
    }

    const record = {
      schema: ARTIFACT_PROVENANCE_SCHEMA,
      builtAtUtc: new Date().toISOString(),
      buildStatus: 'PASS',
      target,
      outName: cfgMeta.outName,
      platform: String(frontendInputs.parsedConfig.platform || cfgMeta.outName),
      isFormalTarget: cfgMeta.isFormal,
      outputDirectory: path.relative(repoRoot, outDir).replace(/\\/g, '/'),
      frontendCandidateSha: frontendGit.headSha,
      frontendBranch: frontendGit.branch,
      frontendBuildInputs: {
        cleanBuildInputs: frontendGit.cleanBuildInputs,
        dirtyBuildInputPaths: frontendGit.dirtyBuildInputPaths,
        inputFileCount: frontendInputs.fileCount,
        frontendBuildInputDigestSha256: frontendInputs.frontendBuildInputDigestSha256,
      },
      be009Runtime: {
        backendBaseline: 'BE-009',
        backendFrozenSha: FROZEN_BE009_RUNTIME_FINGERPRINT.backendFrozenSha,
        backendVerifiedSha: gitRes.verifiedBe009Sha,
        frozenFingerprintSchema: FROZEN_BE009_RUNTIME_FINGERPRINT.schema,
        frozenFingerprintVerified: true,
        be009InputDigestSha256: be009Inputs.inputDigestSha256,
        syncedFileCount: rtParity.fileCount,
        mjsModuleCount: rtParity.mjsCount,
        dmtsDeclarationCount: rtParity.dmtsCount,
        combinedManifestSha256: rtParity.combinedManifestSha256,
        contractsDistIndexDtsSha256: rtParity.contractsDistIndexDtsSha256,
      },
      buildConfig: {
        relativePath: frontendInputs.buildConfigRelPath,
        sha256: frontendInputs.buildConfigSha256,
        platform: String(frontendInputs.parsedConfig.platform || ''),
        outputName: String(frontendInputs.parsedConfig.outputName || ''),
        buildPath: String(frontendInputs.parsedConfig.buildPath || ''),
        startScene: String(frontendInputs.parsedConfig.startScene || ''),
        scenes: Array.isArray(frontendInputs.parsedConfig.scenes) ? frontendInputs.parsedConfig.scenes : [],
      },
      toolchain: {
        ...toolchain,
        cocosCreatorExePath: cocosExe,
        cocosCreatorExeSha256: cocosExeSha256,
      },
      stagingRuntimeSource: {
        stagingDirRelative: path.relative(repoRoot, stagingDir).replace(/\\/g, '/'),
        provenanceSource: runtimeProv.provenanceSource,
        runtimeProvenancePath: path.relative(repoRoot, runtimeProvPath).replace(/\\/g, '/'),
        runtimeProvenanceSha256: runtimeProvSha256,
        trustedCacheManifestSha256: runtimeProv.trustedCacheManifestSha256,
        stagingAssetsFileCount: stagingAssetsInv.fileCount,
        stagingAssetsTotalBytes: stagingAssetsInv.totalBytes,
        stagingAssetsManifestSha256: stagingAssetsInv.bundleDigestSha256,
        stagingRuntimeDistIncluded: cfgMeta.includesRuntimeDist,
        stagingRuntimeDistFileCount: stagingRtAudit ? stagingRtAudit.fileCount : 0,
        stagingRuntimeDistMjsCount: stagingRtAudit ? stagingRtAudit.mjsCount : 0,
        stagingRuntimeDistCombinedManifestSha256: stagingRtAudit ? stagingRtAudit.combinedManifestSha256 : null,
      },
      artifactFileCount: outputInv.fileCount,
      artifactTotalBytes: outputInv.totalBytes,
      bundleDigestSha256: outputInv.bundleDigestSha256,
      artifactFiles: outputInv.entries,
      verification: {
        cocosRawExitCode: result.status,
        missingClassDetected: false,
        buildDurationMs: elapsedMs,
        structuralIsolationAuditStatus,
        wechatStaticAuditStatus,
        runtimeProvenanceVerified: true,
      },
      trustBoundary: {
        protectsAgainst: [
          'build_errors',
          'stale_or_wrong_target_artifacts',
          'source_or_config_mismatch',
          'post_build_bundle_tampering_or_file_drift',
        ],
        doesNotProtectAgainst: [
          'simultaneous_malicious_forgery_of_bundle_and_local_record_or_scripts_without_external_PKI_signature',
        ],
      },
    };

    const writtenRecordPath = getArtifactProvenanceRecordPath(buildRoot, target);
    fs.mkdirSync(path.dirname(writtenRecordPath), { recursive: true });
    fs.writeFileSync(writtenRecordPath, JSON.stringify(record, null, 2) + '\n', 'utf8');

    const selfVerify = verifyFinalBuildArtifactProvenance({
      repoRoot,
      buildRoot,
      target,
      allowlistRelPaths: TARGET_ASSET_ALLOWLISTS[target],
      cocosExeOverride: cocosExe,
    });
    if (!selfVerify.ok) {
      throw buildExitError(
        `[FE-003 Build] FAIL: Post-build artifact provenance self-check failed: ${selfVerify.failures.join('; ')}`,
        1
      );
    }
    console.log(
      `[FE-003 Build] Trusted artifact provenance emitted & verified: ${writtenRecordPath} ` +
        `(files=${record.artifactFileCount}, bundleDigest=${record.bundleDigestSha256})`
    );
    console.log(`[FE-000 Build] SUCCESS (Cocos raw status=${result.status}, artifact, isolation & provenance checks PASSED)`);
  } catch (err) {
    fs.rmSync(outDir, { recursive: true, force: true });
    fs.rmSync(artifactRecordPath, { force: true });
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = typeof err?.exitCode === 'number' && err.exitCode !== 0 ? err.exitCode : 1;
  } finally {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
}

if (isDirectCli) {
  await runBuildCli();
}
