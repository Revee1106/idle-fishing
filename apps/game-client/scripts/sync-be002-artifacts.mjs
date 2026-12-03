/**
 * Reproducible BE-002 FINAL-02 formal Cocos artifact sync & isolated project staging script.
 *
 * Guarantees:
 * 1. Verifies ALL 69 files in packages/game-core/dist/cocos/ against the FINAL-01 handoff
 *    SHA-256 manifest (reports/backend/BE-002-FINAL/evidence/cocos-artifacts.sha256).
 * 2. Copies ONLY the formal core + acceptance artifacts (random/, math/, time/, environment/,
 *    faults.mjs, faults.d.mts, acceptance/) — explicitly EXCLUDING legacy spike/ — preserving
 *    exact relative ESM layout and verifying post-copy SHA-256 byte-for-byte.
 * 3. Stages an isolated Cocos Creator 3.8.8 project under apps/game-client/build/be002-project/
 *    (gitignored) so acceptance assets, frozen inputs, and dist artifacts NEVER pollute
 *    apps/game-client/assets/ or future release packages.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(clientRoot, '../..');

const cocosDistDir = path.join(repoRoot, 'packages/game-core/dist/cocos');
const handoffShaPath = path.join(repoRoot, 'reports/backend/BE-002-FINAL/evidence/cocos-artifacts.sha256');
const stagingRoot = path.join(clientRoot, 'build/be002-project');

const target = process.argv[2] || 'web-mobile';
const buildIdArg = process.argv.find((a) => a.startsWith('--build-id='));
const collectorUrlArg = process.argv.find((a) => a.startsWith('--collector-url='));
const collectorUrl = collectorUrlArg ? collectorUrlArg.slice('--collector-url='.length) : null;
const buildId = buildIdArg
  ? buildIdArg.slice('--build-id='.length)
  : `be002-${target}-${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}`;

const FINAL01_CANDIDATE_SHA = 'b820d85c1b1b7d800cb8d0534ae088555aaba9c5';
const FROZEN_CORE_SHA = '6231b324bb6b2afbe94d3bd4af4dbeb46086f7d9';
const COCOS_VERSION = '3.8.8';

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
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

function copyFileExact(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

function copyDirRecursive(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDirRecursive(s, d);
    else fs.copyFileSync(s, d);
  }
}

// 1. Parse and strictly verify ALL 69 files in packages/game-core/dist/cocos/ against FINAL-01 SHA-256 manifest
if (!fs.existsSync(handoffShaPath)) {
  console.error(`[BE002 Sync] Missing handoff SHA-256 manifest: ${handoffShaPath}`);
  process.exit(1);
}
if (!fs.existsSync(cocosDistDir)) {
  console.error(`[BE002 Sync] Missing packages/game-core/dist/cocos. Run build:contracts, build:cocos, and portable/build.mjs first.`);
  process.exit(1);
}

const manifestText = fs.readFileSync(handoffShaPath, 'utf8');
const expectedHashes = new Map();
for (const line of manifestText.split(/\r?\n/)) {
  const trimmed = line.trim();
  if (!trimmed) continue;
  const m = trimmed.match(/^([0-9a-f]{64})\s+(.+)$/);
  if (!m) {
    console.error(`[BE002 Sync] Invalid SHA-256 manifest line: ${trimmed}`);
    process.exit(1);
  }
  expectedHashes.set(m[2].replace(/\\/g, '/'), m[1]);
}

const actualDistFiles = walkFiles(cocosDistDir);
const mismatches = [];
const missing = [];
const extra = [];

for (const [rel, expHash] of expectedHashes.entries()) {
  const full = path.join(cocosDistDir, rel);
  if (!fs.existsSync(full)) {
    missing.push(rel);
    continue;
  }
  const actualHash = sha256File(full);
  if (actualHash !== expHash) {
    mismatches.push({ rel, expected: expHash, actual: actualHash });
  }
}
for (const rel of actualDistFiles) {
  if (!expectedHashes.has(rel)) extra.push(rel);
}

if (mismatches.length || missing.length || extra.length) {
  console.error('[BE002 Sync] FAIL: packages/game-core/dist/cocos SHA-256 verification failed!');
  console.error(JSON.stringify({ expectedCount: expectedHashes.size, actualCount: actualDistFiles.length, mismatches, missing, extra }, null, 2));
  process.exit(1);
}

// 2. Stage isolated Cocos project (preserve library/temp across rebuilds if present, clean assets/scripts/be002)
fs.mkdirSync(stagingRoot, { recursive: true });
const stagingAssets = path.join(stagingRoot, 'assets');
const stagingBe002 = path.join(stagingAssets, 'scripts', 'be002');
if (fs.existsSync(stagingBe002)) {
  fs.rmSync(stagingBe002, { recursive: true, force: true });
}

// Copy Cocos project config/settings (no game assets or Boot.scene)
copyDirRecursive(path.join(clientRoot, '.creator'), path.join(stagingRoot, '.creator'));
copyDirRecursive(path.join(clientRoot, 'settings'), path.join(stagingRoot, 'settings'));
copyFileExact(path.join(clientRoot, 'tsconfig.json'), path.join(stagingRoot, 'tsconfig.json'));

// Write minimal isolated package.json for the staging Cocos project (no dependency on spike)
const stagingPkg = {
  name: 'idle-fishing-be002-acceptance',
  version: '0.0.0-be002-acceptance',
  private: true,
  description: 'Isolated BE-002 FINAL-02 cross-runtime acceptance harness project (gitignored staging)',
  creator: { version: COCOS_VERSION },
  uuid: 'b2002000-4f8c-4b91-9e2a-6c5d4e3f2a00',
};
fs.writeFileSync(path.join(stagingRoot, 'package.json'), JSON.stringify(stagingPkg, null, 2) + '\n', 'utf8');

// Copy ONLY white_pixel texture resource + required folder metas
for (const rel of [
  'assets/resources.meta',
  'assets/resources/textures.meta',
  'assets/resources/textures/white_pixel.png',
  'assets/resources/textures/white_pixel.png.meta',
  'assets/scenes.meta',
  'assets/scripts.meta',
]) {
  copyFileExact(path.join(clientRoot, rel), path.join(stagingRoot, rel));
}

// Copy isolated BE-002 acceptance scene & entry script
const srcHarness = path.join(clientRoot, 'be002-acceptance/assets');
copyFileExact(
  path.join(srcHarness, 'scenes/Be002Acceptance.scene'),
  path.join(stagingAssets, 'scenes/Be002Acceptance.scene')
);
copyFileExact(
  path.join(srcHarness, 'scenes/Be002Acceptance.scene.meta'),
  path.join(stagingAssets, 'scenes/Be002Acceptance.scene.meta')
);
copyFileExact(
  path.join(srcHarness, 'scripts/Be002AcceptanceEntry.ts'),
  path.join(stagingAssets, 'scripts/Be002AcceptanceEntry.ts')
);
copyFileExact(
  path.join(srcHarness, 'scripts/Be002AcceptanceEntry.ts.meta'),
  path.join(stagingAssets, 'scripts/Be002AcceptanceEntry.ts.meta')
);

// 3. Copy ONLY formal BE-002 core & acceptance artifacts (explicitly EXCLUDING spike/)
const FORMAL_PREFIXES = ['random/', 'math/', 'time/', 'environment/', 'acceptance/'];
const FORMAL_ROOT_FILES = new Set(['faults.mjs', 'faults.d.mts']);
const consumedArtifacts = [];

for (const [rel, expHash] of expectedHashes.entries()) {
  const isFormal = FORMAL_ROOT_FILES.has(rel) || FORMAL_PREFIXES.some((p) => rel.startsWith(p));
  if (!isFormal) continue;
  const src = path.join(cocosDistDir, rel);
  const dst = path.join(stagingBe002, rel);
  copyFileExact(src, dst);
  const copiedHash = sha256File(dst);
  if (copiedHash !== expHash) {
    console.error(`[BE002 Sync] Post-copy SHA-256 mismatch on ${rel}: expected=${expHash}, copied=${copiedHash}`);
    process.exit(1);
  }
  consumedArtifacts.push({
    relativePath: rel,
    sha256: copiedHash,
    bytes: fs.statSync(dst).size,
  });
}

consumedArtifacts.sort((a, b) => (a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0));
const consumedManifestLines = consumedArtifacts.map((a) => `${a.sha256}  ${a.relativePath}`).join('\n') + '\n';
const artifactManifestSha256 = sha256Text(consumedManifestLines);
const buildTimeUtc = new Date().toISOString();

let headSha = 'unknown';
try {
  headSha = execSync('git rev-parse HEAD', { cwd: repoRoot, encoding: 'utf8' }).trim();
} catch {
  // ignore
}

// Generate deterministic build metadata TS module for Be002AcceptanceEntry
const buildMetaTs = `// Auto-generated by apps/game-client/scripts/sync-be002-artifacts.mjs — do not edit manually.
export const BE002_BUILD_META = {
  final01CandidateSha: ${JSON.stringify(FINAL01_CANDIDATE_SHA)},
  frozenCoreSha: ${JSON.stringify(FROZEN_CORE_SHA)},
  workspaceHeadShaAtBuild: ${JSON.stringify(headSha)},
  buildId: ${JSON.stringify(buildId)},
  buildTimeUtc: ${JSON.stringify(buildTimeUtc)},
  buildTarget: ${JSON.stringify(target)},
  cocosCreatorVersion: ${JSON.stringify(COCOS_VERSION)},
  consumedArtifactCount: ${consumedArtifacts.length},
  artifactManifestSha256: ${JSON.stringify(artifactManifestSha256)},
  localCollectorUrl: ${JSON.stringify(collectorUrl)},
} as const;
`;
fs.writeFileSync(path.join(stagingAssets, 'scripts', 'be002-build-meta.ts'), buildMetaTs, 'utf8');

const syncManifest = {
  schema: 'be002-final-sync-manifest-v1',
  final01CandidateSha: FINAL01_CANDIDATE_SHA,
  frozenCoreSha: FROZEN_CORE_SHA,
  workspaceHeadShaAtBuild: headSha,
  buildId,
  buildTimeUtc,
  buildTarget: target,
  cocosCreatorVersion: COCOS_VERSION,
  handoffManifestTotalVerified: expectedHashes.size,
  consumedFormalArtifactCount: consumedArtifacts.length,
  excludedLegacySpikeCount: expectedHashes.size - consumedArtifacts.length,
  artifactManifestSha256,
  consumedArtifacts,
};
fs.writeFileSync(path.join(stagingRoot, 'be002-sync-manifest.json'), JSON.stringify(syncManifest, null, 2) + '\n', 'utf8');

console.log(
  `[BE002 Sync] PASS: Verified ${expectedHashes.size}/${expectedHashes.size} FINAL-01 dist/cocos hashes; ` +
    `staged ${consumedArtifacts.length} formal artifacts (excluded ${expectedHashes.size - consumedArtifacts.length} legacy spike files) -> ${stagingRoot}`
);
console.log(`[BE002 Sync] buildId=${buildId} artifactManifestSha256=${artifactManifestSha256}`);
