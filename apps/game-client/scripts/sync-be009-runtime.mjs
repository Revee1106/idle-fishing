/**
 * FE-003-R1 Reproducible BE-009 Formal Runtime Artifact Sync & Provenance Audit Script.
 *
 * Syncs unmodified BE-009 (03c64fc6e1057c9cee8c813450d1b43b447384f4) `dist/cocos/` ESM
 * & declaration artifacts for:
 * - packages/game-config/dist/cocos/
 * - packages/game-core/dist/cocos/ (EXCLUDING legacy spike/ and acceptance/)
 * - packages/game-application/dist/cocos/
 *
 * Enforces FE-003-R1-01 provenance & build integrity rules:
 * 1. Fixed BE-009 Git ancestor check, 0 protected diff vs BE-009, 0 uncommitted changes (incl. untracked).
 * 2. Computes full input digest (`inputDigestSha256`) across all BE-009 package sources/configs/scripts
 *    and root manifest/tsconfig/toolchain versions.
 * 3. With `--build` (used by `build-cocos.mjs`), ALWAYS cleans `packages/<pkg>/dist` and performs a fresh
 *    build from frozen BE-009 source (`CLEAN_SOURCE_BUILD`).
 * 4. Without `--build`, ONLY reuses existing `dist/` when `fe003-trusted-build-cache.json` exists AND
 *    matches `inputDigestSha256`, every file in `packages/<pkg>/dist` (no missing, modified, or extra files),
 *    and 1:1 `.mjs` <-> `.d.mts` <-> `.js`/`.d.ts` declaration parity. Otherwise:
 *    - With `--strict-cache` / `--no-build`: fails closed and clears stale outputs.
 *    - Default mode: rejects untrusted/stale `dist/`, cleans `packages/<pkg>/dist`, and rebuilds cleanly.
 * 5. Cleans `assets/scripts/runtime-dist/`, verifies byte-for-byte SHA-256 parity and ESM import hygiene,
 *    and cleans up `runtime-dist/`, provenance, and cache manifests on any failure (fail-closed).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(clientRoot, '../..');

export const EXPECTED_BE009_SHA = '03c64fc6e1057c9cee8c813450d1b43b447384f4';
const COCOS_VERSION = '3.8.8';
const RUNTIME_DIST_ROOT_UUID = '0eb909ad-3d19-43bd-a75f-2202a3d27b4b';

const PROTECTED_BE009_PATHS = [
  'packages/',
  'docs/',
  'config/',
  'package.json',
  'package-lock.json',
  'tsconfig.base.json',
  'tsconfig.test.json',
  'tsconfig.cocos-consumer.json',
  'tests/backend/',
];

const PACKAGE_NAMES = ['contracts', 'game-config', 'game-core', 'game-application'];

const shouldBuild = process.argv.includes('--build');
const strictCache = process.argv.includes('--strict-cache') || process.argv.includes('--no-build');
const outArg = process.argv.find((a) => a.startsWith('--out='));

const destRoot = path.join(clientRoot, 'assets/scripts/runtime-dist');
const defaultProvenancePath = path.join(clientRoot, 'build/fe003-runtime-provenance.json');
const trustedCachePath = path.join(clientRoot, 'build/fe003-trusted-build-cache.json');
const provenancePath = outArg ? path.resolve(repoRoot, outArg.slice('--out='.length)) : defaultProvenancePath;

const BUILD_COMMANDS = [
  'npm run build:contracts',
  'npm run build:config',
  'npm run build:cocos',
  'npm run build:application',
  'npm run build:cocos:application',
];

const WORKSPACES = [
  {
    name: 'game-config',
    pkgDir: path.join(repoRoot, 'packages/game-config'),
    distDir: path.join(repoRoot, 'packages/game-config/dist'),
    srcDir: path.join(repoRoot, 'packages/game-config/dist/cocos'),
    dstDir: path.join(destRoot, 'game-config/dist/cocos'),
    excludePrefixes: [],
  },
  {
    name: 'game-core',
    pkgDir: path.join(repoRoot, 'packages/game-core'),
    distDir: path.join(repoRoot, 'packages/game-core/dist'),
    srcDir: path.join(repoRoot, 'packages/game-core/dist/cocos'),
    dstDir: path.join(destRoot, 'game-core/dist/cocos'),
    excludePrefixes: ['spike/', 'acceptance/'],
  },
  {
    name: 'game-application',
    pkgDir: path.join(repoRoot, 'packages/game-application'),
    distDir: path.join(repoRoot, 'packages/game-application/dist'),
    srcDir: path.join(repoRoot, 'packages/game-application/dist/cocos'),
    dstDir: path.join(destRoot, 'game-application/dist/cocos'),
    excludePrefixes: [],
  },
];

function syncError(message, exitCode = 1) {
  const err = new Error(message);
  err.exitCode = exitCode;
  return err;
}

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function sha256Text(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function runGit(args) {
  return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function verifyGitProvenance() {
  if (!fs.existsSync(path.join(repoRoot, '.git'))) {
    throw syncError(`[FE-003 Sync] FAIL: ${repoRoot} is not a git repository; cannot verify BE-009 provenance.`, 1);
  }

  let headSha;
  let verifiedBe009Sha;
  try {
    headSha = runGit(['rev-parse', 'HEAD']);
    verifiedBe009Sha = runGit(['rev-parse', `${EXPECTED_BE009_SHA}^{commit}`]);
  } catch (err) {
    throw syncError(
      `[FE-003 Sync] FAIL: Unable to resolve HEAD or BE-009 commit ${EXPECTED_BE009_SHA}: ${err.message}`,
      1
    );
  }

  const ancestorCheck = spawnSync('git', ['merge-base', '--is-ancestor', verifiedBe009Sha, headSha], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  if (ancestorCheck.status !== 0) {
    throw syncError(
      `[FE-003 Sync] FAIL: Fixed BE-009 commit ${verifiedBe009Sha} is NOT an ancestor of HEAD (${headSha}).`,
      1
    );
  }

  const diffCheck = spawnSync(
    'git',
    ['diff', '--name-only', verifiedBe009Sha, 'HEAD', '--', ...PROTECTED_BE009_PATHS],
    { cwd: repoRoot, encoding: 'utf8' }
  );
  if (diffCheck.status !== 0 || diffCheck.stdout.trim().length > 0) {
    throw syncError(
      `[FE-003 Sync] FAIL: Protected backend/contract/root files differ from frozen BE-009:\n${diffCheck.stdout || diffCheck.stderr}`,
      1
    );
  }

  const dirtyCheck = spawnSync(
    'git',
    ['status', '--porcelain', '--untracked-files=all', '--', ...PROTECTED_BE009_PATHS],
    { cwd: repoRoot, encoding: 'utf8' }
  );
  if (dirtyCheck.status !== 0 || dirtyCheck.stdout.trim().length > 0) {
    throw syncError(
      `[FE-003 Sync] FAIL: Uncommitted/untracked modifications detected in protected backend/shared paths:\n${dirtyCheck.stdout || dirtyCheck.stderr}`,
      1
    );
  }

  return { headSha, verifiedBe009Sha };
}

function deterministicUuid(seed) {
  const hex = sha256Text(`idle-fishing-cocos-meta:${seed}`);
  const b = Buffer.from(hex.slice(0, 32), 'hex');
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

function buildDirectoryMetaJson(uuid) {
  return (
    JSON.stringify(
      {
        ver: '1.2.0',
        importer: 'directory',
        imported: true,
        uuid,
        files: [],
        subMetas: {},
        userData: {},
      },
      null,
      2
    ) + '\n'
  );
}

function ensureRuntimeDistMetadata() {
  const rootMetaPath = path.join(clientRoot, 'assets/scripts/runtime-dist.meta');
  if (!fs.existsSync(rootMetaPath)) {
    fs.writeFileSync(rootMetaPath, buildDirectoryMetaJson(RUNTIME_DIST_ROOT_UUID), 'utf8');
  } else {
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(rootMetaPath, 'utf8'));
    } catch {
      throw syncError(`Invalid JSON in ${rootMetaPath}`, 1);
    }
    if (parsed.importer !== 'directory' || typeof parsed.uuid !== 'string' || !parsed.uuid) {
      throw syncError(`Invalid Cocos directory metadata schema in ${rootMetaPath}`, 1);
    }
  }

  const walkDirs = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const subDir = path.join(dir, entry.name);
      const rel = path.relative(destRoot, subDir).replace(/\\/g, '/');
      const metaFile = `${subDir}.meta`;
      if (!fs.existsSync(metaFile)) {
        fs.writeFileSync(metaFile, buildDirectoryMetaJson(deterministicUuid(`runtime-dist/${rel}`)), 'utf8');
      }
      walkDirs(subDir);
    }
  };
  walkDirs(destRoot);
}

function walkFiles(dir, base = dir, ignoreDirs = []) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (ignoreDirs.includes(entry.name)) continue;
      out.push(...walkFiles(full, base, ignoreDirs));
    } else {
      out.push(path.relative(base, full).replace(/\\/g, '/'));
    }
  }
  return out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

function getTypeScriptVersion() {
  try {
    const tsPkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'node_modules/typescript/package.json'), 'utf8'));
    return String(tsPkg.version || 'unknown');
  } catch {
    return 'unknown';
  }
}

function computeInputDigest(verifiedBe009Sha, tsVersion) {
  const inputFiles = [
    'package.json',
    'package-lock.json',
    'tsconfig.base.json',
    'tsconfig.test.json',
    'tsconfig.cocos-consumer.json',
    'apps/game-client/scripts/sync-be009-runtime.mjs',
  ];
  for (const pkg of PACKAGE_NAMES) {
    const pkgRoot = path.join(repoRoot, 'packages', pkg);
    const rels = walkFiles(pkgRoot, pkgRoot, ['dist', 'node_modules', '.git']);
    for (const rel of rels) {
      inputFiles.push(`packages/${pkg}/${rel}`);
    }
  }
  inputFiles.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const lines = [`be009=${verifiedBe009Sha}`, `ts=${tsVersion}`, `cocos=${COCOS_VERSION}`];
  for (const rel of inputFiles) {
    const full = path.join(repoRoot, rel);
    if (!fs.existsSync(full)) {
      throw syncError(`[FE-003 Sync] FAIL: Missing expected input file for provenance digest: ${rel}`, 1);
    }
    const hash = sha256Buffer(fs.readFileSync(full));
    lines.push(`${hash}  ${rel}`);
  }
  return {
    inputFileCount: inputFiles.length,
    inputDigestSha256: sha256Text(lines.join('\n') + '\n'),
  };
}

function collectPackageDistInventory() {
  const entries = [];
  for (const pkg of PACKAGE_NAMES) {
    const distDir = path.join(repoRoot, 'packages', pkg, 'dist');
    if (!fs.existsSync(distDir)) continue;
    for (const rel of walkFiles(distDir, distDir)) {
      const full = path.join(distDir, rel);
      const buf = fs.readFileSync(full);
      entries.push({
        relativePath: `packages/${pkg}/dist/${rel}`,
        bytes: buf.length,
        sha256: sha256Buffer(buf),
      });
    }
  }
  entries.sort((a, b) => (a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0));
  const manifestText = entries.map((e) => `${e.sha256}  ${e.relativePath}`).join('\n') + '\n';
  return {
    entries,
    manifestSha256: sha256Text(manifestText),
  };
}

function verifyDistPairingAndRequiredModules() {
  const requiredFiles = [
    'packages/contracts/dist/index.js',
    'packages/contracts/dist/index.d.ts',
    'packages/game-core/dist/faults.js',
    'packages/game-core/dist/faults.d.ts',
    'packages/game-config/dist/index.js',
    'packages/game-config/dist/index.d.ts',
    'packages/game-application/dist/index.js',
    'packages/game-application/dist/index.d.ts',
    'packages/game-application/dist/cocos/save-repository.mjs',
    'packages/game-application/dist/cocos/save-repository.d.mts',
    'packages/game-application/dist/cocos/save-domain-lock.mjs',
    'packages/game-application/dist/cocos/save-domain-lock.d.mts',
    'packages/game-application/dist/cocos/save-format.mjs',
    'packages/game-application/dist/cocos/save-format.d.mts',
    'packages/game-core/dist/cocos/engine/settlement-assets.mjs',
    'packages/game-core/dist/cocos/engine/settlement-assets.d.mts',
  ];
  for (const rel of requiredFiles) {
    const full = path.join(repoRoot, rel);
    if (!fs.existsSync(full) || fs.statSync(full).size === 0) {
      return `Missing or empty required BE-009 artifact: ${rel}`;
    }
  }

  // Verify exact 1:1 pairing between .mjs, .d.mts, and source .js / .d.ts in each workspace dist
  for (const ws of WORKSPACES) {
    if (!fs.existsSync(ws.srcDir)) {
      return `Missing dist/cocos directory: ${ws.name}`;
    }
    const cocosFiles = walkFiles(ws.srcDir, ws.srcDir);
    if (cocosFiles.length === 0) {
      return `Empty dist/cocos directory: ${ws.name}`;
    }
    const mjsSet = new Set();
    const dmtsSet = new Set();
    for (const rel of cocosFiles) {
      if (rel.endsWith('.mjs')) {
        const stem = rel.slice(0, -4);
        mjsSet.add(stem);
        const jsPath = path.join(ws.distDir, `${stem}.js`);
        const dtsPath = path.join(ws.distDir, `${stem}.d.ts`);
        if (!fs.existsSync(jsPath) || !fs.existsSync(dtsPath)) {
          return `Missing matching base JS/d.ts in ${ws.name}/dist for cocos module ${rel}`;
        }
      } else if (rel.endsWith('.d.mts')) {
        const stem = rel.slice(0, -6);
        dmtsSet.add(stem);
      } else {
        return `Unexpected non-ESM/non-declaration file in ${ws.name}/dist/cocos: ${rel}`;
      }
    }
    for (const stem of mjsSet) {
      if (!dmtsSet.has(stem)) {
        return `Missing matching .d.mts declaration for ${ws.name}/dist/cocos/${stem}.mjs`;
      }
    }
    for (const stem of dmtsSet) {
      if (!mjsSet.has(stem)) {
        return `Orphan .d.mts declaration without .mjs runtime in ${ws.name}/dist/cocos/${stem}.d.mts`;
      }
    }
  }

  return null;
}

function validateTrustedCache(verifiedBe009Sha, tsVersion, inputDigestSha256, currentDist) {
  if (!fs.existsSync(trustedCachePath)) {
    return { valid: false, reason: 'trusted build cache missing' };
  }
  let cache;
  try {
    cache = JSON.parse(fs.readFileSync(trustedCachePath, 'utf8'));
  } catch {
    return { valid: false, reason: 'trusted build cache unreadable JSON' };
  }
  if (cache?.schema !== 'fe003-trusted-build-cache-v1') {
    return { valid: false, reason: 'trusted build cache schema mismatch' };
  }
  if (cache.backendVerifiedSha !== verifiedBe009Sha) {
    return { valid: false, reason: 'trusted build cache backend SHA mismatch' };
  }
  if (cache.typescriptVersion !== tsVersion) {
    return { valid: false, reason: 'trusted build cache TypeScript version mismatch' };
  }
  if (cache.inputDigestSha256 !== inputDigestSha256) {
    return { valid: false, reason: 'trusted build cache input digest mismatch' };
  }
  const pairingErr = verifyDistPairingAndRequiredModules();
  if (pairingErr) {
    return { valid: false, reason: `dist pairing/module check failed: ${pairingErr}` };
  }
  if (cache.allDistManifestSha256 !== currentDist.manifestSha256) {
    return { valid: false, reason: 'packages/*/dist manifest SHA-256 mismatch (stale, modified, missing, or extra file)' };
  }
  if (!Array.isArray(cache.allDistFiles) || cache.allDistFiles.length !== currentDist.entries.length) {
    return { valid: false, reason: 'packages/*/dist file count mismatch' };
  }
  for (let i = 0; i < currentDist.entries.length; i += 1) {
    const cur = currentDist.entries[i];
    const cached = cache.allDistFiles[i];
    if (
      !cached ||
      cached.relativePath !== cur.relativePath ||
      cached.bytes !== cur.bytes ||
      cached.sha256 !== cur.sha256
    ) {
      return { valid: false, reason: `dist entry mismatch at ${cur.relativePath}` };
    }
  }
  // In strict-cache mode, if the default provenance manifest exists, ensure it is not stale/mismatched vs cache
  if (strictCache) {
    if (!fs.existsSync(defaultProvenancePath)) {
      return { valid: false, reason: 'runtime provenance manifest missing in strict-cache check' };
    }
    let prov;
    try {
      prov = JSON.parse(fs.readFileSync(defaultProvenancePath, 'utf8'));
    } catch {
      return { valid: false, reason: 'runtime provenance manifest unreadable JSON' };
    }
    if (
      prov?.schema !== 'fe003-runtime-provenance-v1' ||
      prov?.inputDigestSha256 !== inputDigestSha256 ||
      prov?.contractsDistIndexDtsSha256 !== cache.contractsDistIndexDtsSha256 ||
      prov?.trustedCacheManifestSha256 !== cache.allDistManifestSha256
    ) {
      return { valid: false, reason: 'runtime provenance manifest stale or mismatched against trusted build cache' };
    }
  }
  return { valid: true, cache };
}

function cleanAllPackageDists() {
  for (const pkg of PACKAGE_NAMES) {
    const distDir = path.join(repoRoot, 'packages', pkg, 'dist');
    fs.rmSync(distDir, { recursive: true, force: true });
  }
}

function runCleanWorkspaceBuilds() {
  console.log('[FE-003 Sync] Cleaning packages/*/dist and building BE-009 packages from verified frozen source...');
  cleanAllPackageDists();
  for (const cmd of BUILD_COMMANDS) {
    console.log(`[FE-003 Sync] > ${cmd}`);
    const res = spawnSync(cmd, { cwd: repoRoot, shell: true, stdio: 'inherit' });
    if (res.status !== 0) {
      throw syncError(`[FE-003 Sync] FAIL: build command failed (${cmd}) with status ${res.status}`, res.status || 1);
    }
  }
  const pairingErr = verifyDistPairingAndRequiredModules();
  if (pairingErr) {
    throw syncError(`[FE-003 Sync] FAIL: Clean build produced incomplete/mismatched dist: ${pairingErr}`, 1);
  }
}

function extractImports(mjsText) {
  const specs = [];
  const regex = /(?:from\s*["']|import\s*\(\s*["'])([^"']+)["']/g;
  let m;
  while ((m = regex.exec(mjsText)) !== null) {
    specs.push(m[1]);
  }
  return specs;
}

function auditMjsFile(relKey, text) {
  const violations = [];
  const imports = extractImports(text);
  for (const spec of imports) {
    if (spec.startsWith('@idle-fishing/')) {
      violations.push(`bare workspace specifier: ${spec}`);
    }
    if (spec.startsWith('node:')) {
      violations.push(`Node-only builtin import: ${spec}`);
    }
    if (/^\.{1,2}\//.test(spec) && spec.endsWith('.ts')) {
      violations.push(`unresolvable .ts import: ${spec}`);
    }
    if (/^\.{1,2}\//.test(spec) && spec.endsWith('.js')) {
      violations.push(`unconverted .js import: ${spec}`);
    }
    if (!/^\.{1,2}\//.test(spec)) {
      violations.push(`bare external module import: ${spec}`);
    }
  }
  if (/\brequire\s*\(|\bmodule\.exports\b/.test(text)) {
    violations.push('CommonJS syntax detected');
  }
  if (/\bprocess\.env\b|\bBuffer\.from\b/.test(text)) {
    violations.push('Node global API usage detected');
  }
  return { imports, violations };
}

function cleanOutputsOnFailure() {
  fs.rmSync(destRoot, { recursive: true, force: true });
  fs.rmSync(defaultProvenancePath, { force: true });
  fs.rmSync(provenancePath, { force: true });
  fs.rmSync(trustedCachePath, { force: true });
}

try {
  const { headSha, verifiedBe009Sha } = verifyGitProvenance();
  const tsVersion = getTypeScriptVersion();
  const { inputFileCount, inputDigestSha256 } = computeInputDigest(verifiedBe009Sha, tsVersion);

  let builtDuringSync = false;
  let provenanceSource = 'VERIFIED_TRUSTED_BUILD_CACHE';
  let currentDist = collectPackageDistInventory();

  if (shouldBuild) {
    runCleanWorkspaceBuilds();
    builtDuringSync = true;
    provenanceSource = 'CLEAN_SOURCE_BUILD';
    currentDist = collectPackageDistInventory();
  } else {
    const cacheCheck = validateTrustedCache(verifiedBe009Sha, tsVersion, inputDigestSha256, currentDist);
    if (!cacheCheck.valid) {
      if (strictCache) {
        throw syncError(`[FE-003 Sync] FAIL: Trusted build cache rejected (${cacheCheck.reason})`, 1);
      }
      console.log(`[FE-003 Sync] Cache check failed (${cacheCheck.reason}); rebuilding cleanly from frozen BE-009...`);
      runCleanWorkspaceBuilds();
      builtDuringSync = true;
      provenanceSource = 'CLEAN_SOURCE_BUILD';
      currentDist = collectPackageDistInventory();
    }
  }

  const contractsDtsPath = path.join(repoRoot, 'packages/contracts/dist/index.d.ts');
  const contractsDtsHash = sha256Buffer(fs.readFileSync(contractsDtsPath));

  if (builtDuringSync) {
    const cacheDoc = {
      schema: 'fe003-trusted-build-cache-v1',
      builtAtUtc: new Date().toISOString(),
      backendVerifiedSha: verifiedBe009Sha,
      typescriptVersion: tsVersion,
      nodeVersion: process.version,
      inputFileCount,
      inputDigestSha256,
      contractsDistIndexDtsSha256: contractsDtsHash,
      allDistManifestSha256: currentDist.manifestSha256,
      allDistFiles: currentDist.entries,
    };
    fs.mkdirSync(path.dirname(trustedCachePath), { recursive: true });
    fs.writeFileSync(trustedCachePath, JSON.stringify(cacheDoc, null, 2) + '\n', 'utf8');
  }

  // Clean destination strictly before copying so no stale file can remain
  fs.rmSync(destRoot, { recursive: true, force: true });
  fs.mkdirSync(destRoot, { recursive: true });

  const artifacts = [];
  const mjsTargets = [];
  const importGraph = {};
  const auditErrors = [];
  let excludedCount = 0;

  for (const ws of WORKSPACES) {
    const files = walkFiles(ws.srcDir);
    if (files.length === 0) {
      throw syncError(`[FE-003 Sync] FAIL: empty source dist/cocos directory: ${ws.srcDir}`, 1);
    }
    for (const rel of files) {
      if (ws.excludePrefixes.some((p) => rel.startsWith(p))) {
        excludedCount += 1;
        continue;
      }
      const src = path.join(ws.srcDir, rel);
      const dst = path.join(ws.dstDir, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(src, dst);

      const srcBuf = fs.readFileSync(src);
      const dstBuf = fs.readFileSync(dst);
      const srcHash = sha256Buffer(srcBuf);
      const dstHash = sha256Buffer(dstBuf);
      if (srcHash !== dstHash) {
        throw syncError(`[FE-003 Sync] FAIL: SHA-256 mismatch after copy on ${ws.name}/${rel}`, 1);
      }

      const logicalPath = `${ws.name}/dist/cocos/${rel}`;
      artifacts.push({
        workspace: ws.name,
        relativePath: logicalPath,
        bytes: dstBuf.length,
        sha256: dstHash,
      });

      if (rel.endsWith('.mjs')) {
        mjsTargets.push({ logicalPath, dst });
      }
    }
  }

  for (const { logicalPath, dst } of mjsTargets) {
    const text = fs.readFileSync(dst, 'utf8');
    const { imports, violations } = auditMjsFile(logicalPath, text);
    const resolvedImports = [];
    for (const spec of imports) {
      if (/^\.{1,2}\//.test(spec)) {
        const targetFull = path.resolve(path.dirname(dst), spec);
        if (!fs.existsSync(targetFull)) {
          violations.push(`broken relative import: ${spec} -> ${path.relative(destRoot, targetFull)}`);
        } else {
          resolvedImports.push(path.relative(destRoot, targetFull).replace(/\\/g, '/'));
        }
      }
    }
    importGraph[logicalPath] = resolvedImports;
    if (violations.length > 0) {
      auditErrors.push({ file: logicalPath, violations });
    }
  }

  if (auditErrors.length > 0) {
    throw syncError(
      `[FE-003 Sync] FAIL: Runtime artifact audit violations detected:\n${JSON.stringify(auditErrors, null, 2)}`,
      1
    );
  }

  ensureRuntimeDistMetadata();

  artifacts.sort((a, b) => (a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0));
  const manifestLines = artifacts.map((a) => `${a.sha256}  ${a.relativePath}`).join('\n') + '\n';
  const combinedManifestSha256 = sha256Text(manifestLines);

  const provenance = {
    schema: 'fe003-runtime-provenance-v1',
    generatedAtUtc: new Date().toISOString(),
    provenanceSource,
    builtDuringSync,
    cleanDistRemovedBeforeBuild: builtDuringSync,
    cacheVerified: !builtDuringSync,
    backendBaseline: 'BE-009',
    backendFrozenSha: EXPECTED_BE009_SHA,
    backendVerifiedSha: verifiedBe009Sha,
    workspaceHeadSha: headSha,
    gitProvenanceVerified: true,
    protectedPathsZeroDiff: true,
    declarationEsmPairingVerified: true,
    inputFileCount,
    inputDigestSha256,
    trustedCacheManifestSha256: currentDist.manifestSha256,
    versions: {
      node: process.version,
      typescript: tsVersion,
      cocosCreator: COCOS_VERSION,
    },
    buildCommands: BUILD_COMMANDS,
    contractsDistIndexDtsSha256: contractsDtsHash,
    syncedDestination: path.relative(repoRoot, destRoot).replace(/\\/g, '/'),
    syncedFileCount: artifacts.length,
    mjsModuleCount: Object.keys(importGraph).length,
    excludedLegacySpikeCount: excludedCount,
    combinedManifestSha256,
    audit: {
      status: 'PASS',
      bareWorkspaceImports: 0,
      nodeOnlyImports: 0,
      cjsSyntaxCount: 0,
      unresolvableTsImports: 0,
      brokenRelativeImports: 0,
    },
    importGraph,
    artifacts,
  };

  fs.mkdirSync(path.dirname(provenancePath), { recursive: true });
  fs.writeFileSync(provenancePath, JSON.stringify(provenance, null, 2) + '\n', 'utf8');

  console.log(
    `[FE-003 Sync] PASS (${provenanceSource}): synced ${artifacts.length} BE-009 dist/cocos files ` +
      `(${Object.keys(importGraph).length} .mjs modules, excluded ${excludedCount} legacy spike/acceptance files)`
  );
  console.log(`[FE-003 Sync] inputDigestSha256=${inputDigestSha256}`);
  console.log(`[FE-003 Sync] combinedManifestSha256=${combinedManifestSha256}`);
  console.log(`[FE-003 Sync] contractsDistIndexDtsSha256=${contractsDtsHash}`);
  console.log(`[FE-003 Sync] provenance -> ${provenancePath}`);
} catch (err) {
  cleanOutputsOnFailure();
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = typeof err?.exitCode === 'number' && err.exitCode !== 0 ? err.exitCode : 1;
}
