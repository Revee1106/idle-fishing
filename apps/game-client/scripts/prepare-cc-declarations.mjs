/**
 * Automated Real-Toolchain Cocos Declaration & Runtime Preparation for Client Typecheck (NEW-02 / NEW-06).
 *
 * Ensures on a clean checkout (after `npm ci` without prior manual editor use or builds):
 * 1. BE-008 contracts/core/config/application dist declarations and synced `assets/scripts/runtime-dist/` exist.
 * 2. Real Cocos Creator 3.8.8 `temp/declarations/` (`cc.d.ts`, `cc.env.d.ts`, `cc.custom-macro.d.ts`, `jsb.d.ts`)
 *    exist by running the real Cocos Creator CLI inside an isolated staging directory (never synthesizing fake `cc.d.ts`).
 *
 * Exception-safe cleanup guarantee (FE-002-R3 / NEW-06):
 * - Internal steps throw errors rather than calling `process.exit` inside `try` blocks so `finally`
 *   cleanly removes `.build-staging/typecheck-decl` and any partial declaration outputs on failure.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(clientRoot, '../..');

const REQUIRED_DECL_FILES = ['cc.d.ts', 'cc.env.d.ts', 'cc.custom-macro.d.ts', 'jsb.d.ts'];

function prepError(message, exitCode = 1) {
  const err = new Error(message);
  err.exitCode = exitCode;
  return err;
}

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

function ensureBe009RuntimeAndDeclarations() {
  const syncScript = path.join(__dirname, 'sync-be009-runtime.mjs');
  if (!fs.existsSync(syncScript)) {
    throw prepError(`[FE-003 Typecheck Prep] FAIL: missing sync script: ${syncScript}`, 1);
  }
  // Always invoke sync-be009-runtime.mjs so provenance, trusted cache, and declaration parity are NEVER skipped.
  console.log('[FE-003 Typecheck Prep] Verifying BE-009 provenance, declarations, and runtime-dist...');
  const res = spawnSync(process.execPath, [syncScript], { cwd: clientRoot, stdio: 'inherit' });
  if (res.status !== 0) {
    throw prepError(
      `[FE-003 Typecheck Prep] FAIL: BE-009 sync failed with exit code ${res.status}`,
      res.status || 1
    );
  }

  const requiredPaths = [
    path.join(repoRoot, 'packages/contracts/dist/index.d.ts'),
    path.join(clientRoot, 'assets/scripts/runtime-dist/game-application/dist/cocos/index.d.mts'),
    path.join(clientRoot, 'assets/scripts/runtime-dist/game-core/dist/cocos/engine/index.d.mts'),
    path.join(clientRoot, 'assets/scripts/runtime-dist/game-config/dist/cocos/index.d.mts'),
  ];
  for (const p of requiredPaths) {
    if (!fs.existsSync(p)) {
      throw prepError(`[FE-003 Typecheck Prep] FAIL: Required declaration missing after sync: ${p}`, 1);
    }
  }
}

function resolveCocosExe() {
  const exe =
    process.env.COCOS_CREATOR_EXE !== undefined
      ? process.env.COCOS_CREATOR_EXE
      : 'C:\\ProgramData\\cocos\\editors\\Creator\\3.8.8\\CocosCreator.exe';
  if (!exe || !fs.existsSync(exe)) {
    throw prepError(
      `[FE-002 Typecheck Prep] FAIL: Real Cocos Creator 3.8.8 CLI not found (${exe || '<empty>'}). Cannot prepare real cc.d.ts declarations.`,
      1
    );
  }
  return exe;
}

function generateRealCocosDeclarations(targetDeclDir) {
  const cocosExe = resolveCocosExe();
  const configPath = path.join(clientRoot, 'build-configs', 'buildConfig_web-mobile.json');
  if (!fs.existsSync(configPath)) {
    throw prepError(`[FE-002 Typecheck Prep] FAIL: Missing build config: ${configPath}`, 1);
  }

  const stagingDir = path.join(clientRoot, '.build-staging', 'typecheck-decl');
  const tempDeclPublish = `${targetDeclDir}.staging`;
  fs.rmSync(stagingDir, { recursive: true, force: true });
  fs.rmSync(tempDeclPublish, { recursive: true, force: true });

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
        throw prepError(`Missing required scene/resource input for declaration generation: ${src}`, 1);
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
      throw prepError(
        `[FE-002 Typecheck Prep] FAIL: Cocos declaration generation failed (status=${result.status}).\n${stderrTail}`,
        result.status && result.status !== 36 ? result.status : 1
      );
    }

    copyPathSync(generatedDeclDir, tempDeclPublish);
    if (!hasValidDeclarations(tempDeclPublish)) {
      throw prepError(`[FE-002 Typecheck Prep] FAIL: Copied declarations failed validation`, 1);
    }
    fs.rmSync(targetDeclDir, { recursive: true, force: true });
    fs.renameSync(tempDeclPublish, targetDeclDir);
    console.log(`[FE-002 Typecheck Prep] Real Cocos declarations ready at ${targetDeclDir}`);
  } catch (err) {
    fs.rmSync(targetDeclDir, { recursive: true, force: true });
    throw err;
  } finally {
    fs.rmSync(tempDeclPublish, { recursive: true, force: true });
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
}

try {
  ensureBe009RuntimeAndDeclarations();

  const clientDeclDir = path.join(clientRoot, 'temp', 'declarations');
  if (!hasValidDeclarations(clientDeclDir)) {
    fs.rmSync(clientDeclDir, { recursive: true, force: true });
    generateRealCocosDeclarations(clientDeclDir);
  }
  if (!hasValidDeclarations(clientDeclDir)) {
    throw prepError(`[FE-002 Typecheck Prep] FAIL: Declarations invalid after preparation: ${clientDeclDir}`, 1);
  }
  console.log(`[FE-002 Typecheck Prep] PASS (${clientDeclDir})`);
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = typeof err?.exitCode === 'number' && err.exitCode !== 0 ? err.exitCode : 1;
}
