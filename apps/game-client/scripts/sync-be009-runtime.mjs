/**
 * FE-003-A Reproducible BE-009 Formal Runtime Artifact Sync & Provenance Audit Script.
 *
 * Syncs unmodified BE-009 (03c64fc6e1057c9cee8c813450d1b43b447384f4) `dist/cocos/` ESM
 * & declaration artifacts for:
 * - packages/game-config/dist/cocos/
 * - packages/game-core/dist/cocos/ (EXCLUDING legacy spike/ and acceptance/)
 * - packages/game-application/dist/cocos/
 *
 * Enforces §4.5 provenance rules (DESIGN_DISPOSITION.md):
 * 1. Verifies fixed BE-009 frozen commit is a true ancestor of HEAD.
 * 2. Verifies protected backend/contracts/docs/root-config paths match BE-009 with 0 diff.
 * 3. Verifies 0 uncommitted modifications in protected backend/shared paths.
 * 4. Cleans destination strictly before sync so stale BE-008 files cannot remain.
 * 5. Verifies byte-for-byte SHA-256 parity between built ESM/d.mts and synced copies.
 * 6. Audits all .mjs relative imports & syntax and writes `fe003-runtime-provenance.json`.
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
  'tsconfig.json',
  'tsconfig.test.json',
  'tsconfig.cocos-consumer.json',
  'tests/backend/',
];

const shouldBuild = process.argv.includes('--build');
const outArg = process.argv.find((a) => a.startsWith('--out='));

const destRoot = path.join(clientRoot, 'assets/scripts/runtime-dist');
const defaultProvenancePath = path.join(clientRoot, 'build/fe003-runtime-provenance.json');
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
    srcDir: path.join(repoRoot, 'packages/game-config/dist/cocos'),
    dstDir: path.join(destRoot, 'game-config/dist/cocos'),
    excludePrefixes: [],
  },
  {
    name: 'game-core',
    srcDir: path.join(repoRoot, 'packages/game-core/dist/cocos'),
    dstDir: path.join(destRoot, 'game-core/dist/cocos'),
    excludePrefixes: ['spike/', 'acceptance/'],
  },
  {
    name: 'game-application',
    srcDir: path.join(repoRoot, 'packages/game-application/dist/cocos'),
    dstDir: path.join(destRoot, 'game-application/dist/cocos'),
    excludePrefixes: [],
  },
];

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
    console.error(`[FE-003 Sync] FAIL: ${repoRoot} is not a git repository; cannot verify BE-009 provenance.`);
    process.exit(1);
  }

  let headSha;
  let verifiedBe009Sha;
  try {
    headSha = runGit(['rev-parse', 'HEAD']);
    verifiedBe009Sha = runGit(['rev-parse', `${EXPECTED_BE009_SHA}^{commit}`]);
  } catch (err) {
    console.error(`[FE-003 Sync] FAIL: Unable to resolve HEAD or BE-009 commit ${EXPECTED_BE009_SHA}: ${err.message}`);
    process.exit(1);
  }

  const ancestorCheck = spawnSync('git', ['merge-base', '--is-ancestor', verifiedBe009Sha, headSha], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  if (ancestorCheck.status !== 0) {
    console.error(
      `[FE-003 Sync] FAIL: Fixed BE-009 commit ${verifiedBe009Sha} is NOT an ancestor of HEAD (${headSha}).`
    );
    process.exit(1);
  }

  const diffCheck = spawnSync(
    'git',
    ['diff', '--name-only', verifiedBe009Sha, 'HEAD', '--', ...PROTECTED_BE009_PATHS],
    { cwd: repoRoot, encoding: 'utf8' }
  );
  if (diffCheck.status !== 0 || diffCheck.stdout.trim().length > 0) {
    console.error('[FE-003 Sync] FAIL: Protected backend/contract/root files differ from frozen BE-009:');
    console.error(diffCheck.stdout || diffCheck.stderr);
    process.exit(1);
  }

  const dirtyCheck = spawnSync(
    'git',
    ['status', '--porcelain', '--', ...PROTECTED_BE009_PATHS],
    { cwd: repoRoot, encoding: 'utf8' }
  );
  if (dirtyCheck.status !== 0 || dirtyCheck.stdout.trim().length > 0) {
    console.error('[FE-003 Sync] FAIL: Uncommitted modifications detected in protected backend/shared paths:');
    console.error(dirtyCheck.stdout || dirtyCheck.stderr);
    process.exit(1);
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
      throw new Error(`Invalid JSON in ${rootMetaPath}`);
    }
    if (parsed.importer !== 'directory' || typeof parsed.uuid !== 'string' || !parsed.uuid) {
      throw new Error(`Invalid Cocos directory metadata schema in ${rootMetaPath}`);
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

function walkFiles(dir, base = dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, base));
    } else {
      out.push(path.relative(base, full).replace(/\\/g, '/'));
    }
  }
  return out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

function runWorkspaceBuildsIfNeeded() {
  const missingSaveRepoDist = !fs.existsSync(
    path.join(repoRoot, 'packages/game-application/dist/cocos/save-repository.mjs')
  );
  const missingAny =
    missingSaveRepoDist ||
    !fs.existsSync(path.join(repoRoot, 'packages/contracts/dist/index.d.ts')) ||
    WORKSPACES.some((w) => !fs.existsSync(w.srcDir) || walkFiles(w.srcDir).length === 0);

  if (!shouldBuild && !missingAny) return false;

  console.log('[FE-003 Sync] Building BE-009 workspace packages from clean frozen source...');
  for (const cmd of BUILD_COMMANDS) {
    console.log(`[FE-003 Sync] > ${cmd}`);
    const res = spawnSync(cmd, { cwd: repoRoot, shell: true, stdio: 'inherit' });
    if (res.status !== 0) {
      console.error(`[FE-003 Sync] FAIL: build command failed (${cmd}) with status ${res.status}`);
      process.exit(res.status || 1);
    }
  }
  return true;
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

const { headSha, verifiedBe009Sha } = verifyGitProvenance();
const builtDuringSync = runWorkspaceBuildsIfNeeded();

// Verify BE-009 key module exists in source dist before copying (prevents stale BE-008 dist mix-in)
const requiredBe009Files = [
  'packages/game-application/dist/cocos/save-repository.mjs',
  'packages/game-application/dist/cocos/save-domain-lock.mjs',
  'packages/game-application/dist/cocos/save-format.mjs',
  'packages/game-core/dist/cocos/engine/settlement-assets.mjs',
];
for (const rel of requiredBe009Files) {
  const full = path.join(repoRoot, rel);
  if (!fs.existsSync(full)) {
    console.error(`[FE-003 Sync] FAIL: Missing required BE-009 artifact (${rel}); stale/incomplete dist rejected.`);
    process.exit(1);
  }
}

// Clean destination strictly before copying so no stale BE-008 file can remain
if (fs.existsSync(destRoot)) {
  fs.rmSync(destRoot, { recursive: true, force: true });
}
fs.mkdirSync(destRoot, { recursive: true });

const artifacts = [];
const mjsTargets = [];
const importGraph = {};
const auditErrors = [];
let excludedCount = 0;

for (const ws of WORKSPACES) {
  if (!fs.existsSync(ws.srcDir)) {
    console.error(`[FE-003 Sync] FAIL: missing source dist/cocos directory: ${ws.srcDir}`);
    process.exit(1);
  }
  const files = walkFiles(ws.srcDir);
  if (files.length === 0) {
    console.error(`[FE-003 Sync] FAIL: empty source dist/cocos directory: ${ws.srcDir}`);
    process.exit(1);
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
      console.error(`[FE-003 Sync] FAIL: SHA-256 mismatch after copy on ${ws.name}/${rel}`);
      process.exit(1);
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
  console.error('[FE-003 Sync] FAIL: Runtime artifact audit violations detected:');
  console.error(JSON.stringify(auditErrors, null, 2));
  process.exit(1);
}

ensureRuntimeDistMetadata();

const contractsDtsPath = path.join(repoRoot, 'packages/contracts/dist/index.d.ts');
if (!fs.existsSync(contractsDtsPath)) {
  console.error('[FE-003 Sync] FAIL: Missing packages/contracts/dist/index.d.ts');
  process.exit(1);
}
const contractsDtsHash = sha256Buffer(fs.readFileSync(contractsDtsPath));

artifacts.sort((a, b) => (a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0));
const manifestLines = artifacts.map((a) => `${a.sha256}  ${a.relativePath}`).join('\n') + '\n';
const combinedManifestSha256 = sha256Text(manifestLines);

let tsVersion = 'unknown';
try {
  const tsPkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'node_modules/typescript/package.json'), 'utf8'));
  tsVersion = tsPkg.version;
} catch {
  // ignore
}

const provenance = {
  schema: 'fe003-runtime-provenance-v1',
  generatedAtUtc: new Date().toISOString(),
  builtDuringSync,
  backendBaseline: 'BE-009',
  backendFrozenSha: EXPECTED_BE009_SHA,
  backendVerifiedSha: verifiedBe009Sha,
  workspaceHeadSha: headSha,
  gitProvenanceVerified: true,
  protectedPathsZeroDiff: true,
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
  `[FE-003 Sync] PASS: synced ${artifacts.length} unmodified BE-009 dist/cocos files ` +
    `(${Object.keys(importGraph).length} .mjs modules, excluded ${excludedCount} legacy spike/acceptance files)`
);
console.log(`[FE-003 Sync] combinedManifestSha256=${combinedManifestSha256}`);
console.log(`[FE-003 Sync] contractsDistIndexDtsSha256=${contractsDtsHash}`);
console.log(`[FE-003 Sync] provenance -> ${provenancePath}`);
