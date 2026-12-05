/**
 * Automated Real-Toolchain Cocos Declaration & Runtime Preparation for Client Typecheck (NEW-02).
 *
 * Ensures on a clean checkout (after `npm ci` without prior manual editor use or builds):
 * 1. BE-008 contracts/core/config/application dist declarations and synced `assets/scripts/runtime-dist/` exist.
 * 2. Real Cocos Creator 3.8.8 `temp/declarations/` (`cc.d.ts`, `cc.env.d.ts`, `cc.custom-macro.d.ts`, `jsb.d.ts`)
 *    exist by running the real Cocos Creator CLI inside an isolated staging directory (never synthesizing fake `cc.d.ts`).
 *
 * Fails closed (non-zero exit) if the Cocos Creator CLI is unavailable or fails to generate valid declarations.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(clientRoot, '../..');

const REQUIRED_DECL_FILES = ['cc.d.ts', 'cc.env.d.ts', 'cc.custom-macro.d.ts', 'jsb.d.ts'];

function copyPathSync(src, dst) {
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
      copyPathSync(path.join(src, entry.name), path.join(dst, entry.name));
    }
  } else {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
}

function hasValidDeclarations(declDir) {
  for (const name of REQUIRED_DECL_FILES) {
    const file = path.join(declDir, name);
    if (!fs.existsSync(file) || fs.statSync(file).size === 0) return false;
  }
  const ccDts = fs.readFileSync(path.join(declDir, 'cc.d.ts'), 'utf8');
  const m = ccDts.match(/\/\/\/\s*<reference\s+path="([^"]+)"/);
  if (m && !fs.existsSync(m[1])) {
    return false;
  }
  return true;
}

function ensureBe008RuntimeAndDeclarations() {
  const requiredPaths = [
    path.join(repoRoot, 'packages/contracts/dist/index.d.ts'),
    path.join(repoRoot, 'packages/game-core/dist/index.d.ts'),
    path.join(clientRoot, 'assets/scripts/runtime-dist/game-application/dist/cocos/index.d.mts'),
    path.join(clientRoot, 'assets/scripts/runtime-dist/game-core/dist/cocos/engine/index.d.mts'),
    path.join(clientRoot, 'assets/scripts/runtime-dist/game-config/dist/cocos/index.d.mts'),
  ];
  if (requiredPaths.every((p) => fs.existsSync(p))) {
    return;
  }
  const syncScript = path.join(__dirname, 'sync-be008-runtime.mjs');
  if (!fs.existsSync(syncScript)) {
    console.error(`[FE-002 Typecheck Prep] FAIL: missing sync script: ${syncScript}`);
    process.exit(1);
  }
  console.log('[FE-002 Typecheck Prep] Preparing BE-008 workspace declarations and runtime-dist...');
  const res = spawnSync(process.execPath, [syncScript], { cwd: clientRoot, stdio: 'inherit' });
  if (res.status !== 0) {
    console.error(`[FE-002 Typecheck Prep] FAIL: BE-008 sync failed with exit code ${res.status}`);
    process.exit(res.status || 1);
  }
}

function resolveCocosExe() {
  const exe =
    process.env.COCOS_CREATOR_EXE !== undefined
      ? process.env.COCOS_CREATOR_EXE
      : 'C:\\ProgramData\\cocos\\editors\\Creator\\3.8.8\\CocosCreator.exe';
  if (!exe || !fs.existsSync(exe)) {
    console.error(
      `[FE-002 Typecheck Prep] FAIL: Real Cocos Creator 3.8.8 CLI not found (${exe || '<empty>'}). Cannot prepare real cc.d.ts declarations.`
    );
    process.exit(1);
  }
  return exe;
}

function generateRealCocosDeclarations(targetDeclDir) {
  const cocosExe = resolveCocosExe();
  const configPath = path.join(clientRoot, 'build-configs', 'buildConfig_web-mobile.json');
  if (!fs.existsSync(configPath)) {
    console.error(`[FE-002 Typecheck Prep] FAIL: Missing build config: ${configPath}`);
    process.exit(1);
  }

  const stagingDir = path.join(clientRoot, '.build-staging', 'typecheck-decl');
  fs.rmSync(stagingDir, { recursive: true, force: true });

  try {
    fs.mkdirSync(stagingDir, { recursive: true });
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

    // Stage minimal formal scene + metadata so real Cocos Creator 3.8.8 generates engine declarations cleanly
    for (const rel of [
      'resources.meta',
      'resources/textures.meta',
      'resources/textures/white_pixel.png',
      'resources/textures/white_pixel.png.meta',
      'scenes.meta',
      'scenes/MainGame.scene',
      'scenes/MainGame.scene.meta',
    ]) {
      const src = path.join(clientRoot, 'assets', rel);
      if (!fs.existsSync(src)) {
        throw new Error(`Missing required scene/resource input for declaration generation: ${src}`);
      }
      copyPathSync(src, path.join(stagingDir, 'assets', rel));
    }

    console.log(`[FE-002 Typecheck Prep] Generating real Cocos 3.8.8 declarations via ${cocosExe}...`);
    const args = ['--project', stagingDir, '--build', `configPath=${configPath}`];
    const result = spawnSync(cocosExe, args, {
      cwd: stagingDir,
      encoding: 'utf8',
      windowsHide: true,
      maxBuffer: 50 * 1024 * 1024,
    });

    const generatedDeclDir = path.join(stagingDir, 'temp', 'declarations');
    if ((result.status !== 0 && result.status !== 36) || !hasValidDeclarations(generatedDeclDir)) {
      const stderrTail = (result.stderr || '').split(/\r?\n/).slice(-15).join('\n');
      console.error(
        `[FE-002 Typecheck Prep] FAIL: Cocos declaration generation failed (status=${result.status}).\n${stderrTail}`
      );
      process.exit(result.status && result.status !== 36 ? result.status : 1);
    }

    fs.rmSync(targetDeclDir, { recursive: true, force: true });
    copyPathSync(generatedDeclDir, targetDeclDir);
    console.log(`[FE-002 Typecheck Prep] Real Cocos declarations ready at ${targetDeclDir}`);
  } finally {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
}

ensureBe008RuntimeAndDeclarations();

const clientDeclDir = path.join(clientRoot, 'temp', 'declarations');
if (!hasValidDeclarations(clientDeclDir)) {
  generateRealCocosDeclarations(clientDeclDir);
}
if (!hasValidDeclarations(clientDeclDir)) {
  console.error(`[FE-002 Typecheck Prep] FAIL: Declarations invalid after preparation: ${clientDeclDir}`);
  process.exit(1);
}
console.log(`[FE-002 Typecheck Prep] PASS (${clientDeclDir})`);
