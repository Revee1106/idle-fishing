/**
 * FE-002-A Reproducible BE-008 Formal Runtime Artifact Sync & Provenance Audit Script.
 *
 * Syncs unmodified BE-008 `dist/cocos/` ESM artifacts for:
 * - packages/game-config/dist/cocos/
 * - packages/game-core/dist/cocos/ (EXCLUDING legacy spike/)
 * - packages/game-application/dist/cocos/
 *
 * Preserves the exact 3-workspace sibling directory structure under gitignored
 * `apps/game-client/assets/scripts/runtime-dist/` so relative ESM imports inside
 * `packages/game-application/dist/cocos/application.mjs` resolve identically in
 * Node.js, Cocos Web, and WeChat Mini Game with ZERO bare workspace specifiers,
 * ZERO Node-only dependencies, ZERO modified build outputs, and ZERO copied TS source.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(clientRoot, '../..');

const EXPECTED_BE008_SHA = '90fb179b029bbe3a894118bfe2fd93d53eacec3d';
const COCOS_VERSION = '3.8.8';

const shouldBuild = process.argv.includes('--build');
const outArg = process.argv.find((a) => a.startsWith('--out='));

const destRoot = path.join(clientRoot, 'assets/scripts/runtime-dist');
const defaultProvenancePath = path.join(clientRoot, 'build/fe002-runtime-provenance.json');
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
    // Explicitly exclude legacy S0 spike & BE-002 acceptance harness from formal FE-002 runtime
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
  const missingAny =
    !fs.existsSync(path.join(repoRoot, 'packages/contracts/dist/index.d.ts')) ||
    WORKSPACES.some((w) => !fs.existsSync(w.srcDir) || walkFiles(w.srcDir).length === 0);

  if (!shouldBuild && !missingAny) return false;

  console.log('[FE-002 Sync] Building BE-008 workspace packages...');
  for (const cmd of BUILD_COMMANDS) {
    console.log(`[FE-002 Sync] > ${cmd}`);
    const res = spawnSync(cmd, { cwd: repoRoot, shell: true, stdio: 'inherit' });
    if (res.status !== 0) {
      console.error(`[FE-002 Sync] FAIL: build command failed (${cmd}) with status ${res.status}`);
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

const builtDuringSync = runWorkspaceBuildsIfNeeded();

// Clean destination strictly before copying so no stale file can remain
if (fs.existsSync(destRoot)) {
  fs.rmSync(destRoot, { recursive: true, force: true });
}
fs.mkdirSync(destRoot, { recursive: true });

const artifacts = [];
const mjsTargets = [];
const importGraph = {};
const auditErrors = [];
let excludedCount = 0;

// Pass 1: Copy all formal files unmodified and verify byte-for-byte SHA-256 parity
for (const ws of WORKSPACES) {
  if (!fs.existsSync(ws.srcDir)) {
    console.error(`[FE-002 Sync] FAIL: missing source dist/cocos directory: ${ws.srcDir}`);
    process.exit(1);
  }
  const files = walkFiles(ws.srcDir);
  if (files.length === 0) {
    console.error(`[FE-002 Sync] FAIL: empty source dist/cocos directory: ${ws.srcDir}`);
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
      console.error(`[FE-002 Sync] FAIL: SHA-256 mismatch after copy on ${ws.name}/${rel}`);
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

// Pass 2: Audit all copied .mjs modules and verify every relative import resolves within runtime-dist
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
  console.error('[FE-002 Sync] FAIL: Runtime artifact audit violations detected:');
  console.error(JSON.stringify(auditErrors, null, 2));
  process.exit(1);
}

// Also record contracts d.ts digest for provenance
const contractsDtsPath = path.join(repoRoot, 'packages/contracts/dist/index.d.ts');
const contractsDtsHash = fs.existsSync(contractsDtsPath) ? sha256Buffer(fs.readFileSync(contractsDtsPath)) : null;

artifacts.sort((a, b) => (a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0));
const manifestLines = artifacts.map((a) => `${a.sha256}  ${a.relativePath}`).join('\n') + '\n';
const combinedManifestSha256 = sha256Text(manifestLines);

let headSha = 'unknown';
let be008VerifiedSha = 'unknown';
let tsVersion = 'unknown';
try {
  headSha = execSync('git rev-parse HEAD', { cwd: repoRoot, encoding: 'utf8' }).trim();
  be008VerifiedSha = execSync(`git rev-parse ${EXPECTED_BE008_SHA}`, { cwd: repoRoot, encoding: 'utf8' }).trim();
} catch {
  // ignore
}
try {
  const tsPkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'node_modules/typescript/package.json'), 'utf8'));
  tsVersion = tsPkg.version;
} catch {
  // ignore
}

const provenance = {
  schema: 'fe002-runtime-provenance-v1',
  generatedAtUtc: new Date().toISOString(),
  builtDuringSync,
  backendFrozenSha: EXPECTED_BE008_SHA,
  backendVerifiedSha: be008VerifiedSha,
  workspaceHeadSha: headSha,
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
  `[FE-002 Sync] PASS: synced ${artifacts.length} unmodified BE-008 dist/cocos files ` +
    `(${Object.keys(importGraph).length} .mjs modules, excluded ${excludedCount} legacy spike files)`
);
console.log(`[FE-002 Sync] combinedManifestSha256=${combinedManifestSha256}`);
console.log(`[FE-002 Sync] provenance -> ${provenancePath}`);
