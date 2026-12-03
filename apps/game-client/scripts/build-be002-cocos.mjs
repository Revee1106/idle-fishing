/**
 * Reproducible Cocos Creator 3.8.8 CLI builder for the isolated BE-002 FINAL-02 acceptance harness.
 * Usage:
 *   node apps/game-client/scripts/build-be002-cocos.mjs <web-mobile|wechatgame> [--log=<path>] [--manifest=<path>]
 *
 * Guarantees:
 * - Always runs sync-be002-artifacts.mjs first (strict 69/69 SHA-256 verification vs FINAL-01 handoff).
 * - Cleans prior target build directory completely before building (zero stale residue).
 * - Runs real Cocos Creator 3.8.8 CLI against the isolated staging project.
 * - Saves full stdout/stderr log, exit code, duration, and output file SHA-256 manifest.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(clientRoot, '../..');
const stagingRoot = path.join(clientRoot, 'build/be002-project');

const target = process.argv[2] || 'web-mobile';
const logArg = process.argv.find((a) => a.startsWith('--log='));
const manifestArg = process.argv.find((a) => a.startsWith('--manifest='));
const outNameArg = process.argv.find((a) => a.startsWith('--out-name='));
const collectorUrlArg = process.argv.find((a) => a.startsWith('--collector-url='));

const CONFIG_MAP = {
  'web-mobile': {
    configPath: path.join(clientRoot, 'build-configs', 'buildConfig_web-mobile_be002.json'),
    outName: 'be002-web-mobile',
  },
  wechatgame: {
    configPath: path.join(clientRoot, 'build-configs', 'buildConfig_wechatgame_be002.json'),
    outName: 'be002-wechatgame',
  },
};

if (!CONFIG_MAP[target]) {
  console.error(`[BE002 Build] Unsupported target "${target}". Expected: web-mobile | wechatgame`);
  process.exit(2);
}

const cocosExe =
  process.env.COCOS_CREATOR_EXE ||
  'C:\\ProgramData\\cocos\\editors\\Creator\\3.8.8\\CocosCreator.exe';

if (!fs.existsSync(cocosExe)) {
  console.error(`[BE002 Build] CocosCreator.exe not found at: ${cocosExe}`);
  process.exit(3);
}

const buildId = `be002-${target}-${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}`;

// Step 1: Sync & verify formal artifacts
const syncScript = path.join(__dirname, 'sync-be002-artifacts.mjs');
const syncArgs = [syncScript, target, `--build-id=${buildId}`];
if (collectorUrlArg) syncArgs.push(collectorUrlArg);
const syncRes = spawnSync(process.execPath, syncArgs, {
  cwd: repoRoot,
  encoding: 'utf8',
});
if (syncRes.stdout) process.stdout.write(syncRes.stdout);
if (syncRes.stderr) process.stderr.write(syncRes.stderr);
if (syncRes.status !== 0) {
  console.error(`[BE002 Build] Artifact sync failed with code ${syncRes.status}`);
  process.exit(syncRes.status || 1);
}

// Step 2: Clean previous build output so zero stale build residue can survive
const { configPath: baseConfigPath, outName: defaultOutName } = CONFIG_MAP[target];
const outName = outNameArg ? outNameArg.slice('--out-name='.length) : defaultOutName;
let configPath = baseConfigPath;
if (outName !== defaultOutName) {
  const cfgObj = JSON.parse(fs.readFileSync(baseConfigPath, 'utf8'));
  cfgObj.outputName = outName;
  cfgObj.taskName = outName;
  configPath = path.join(stagingRoot, `buildConfig_${outName}.json`);
  fs.writeFileSync(configPath, JSON.stringify(cfgObj, null, 2) + '\n', 'utf8');
}
const outDir = path.join(stagingRoot, 'build', outName);
if (fs.existsSync(outDir)) {
  fs.rmSync(outDir, { recursive: true, force: true });
}

const args = ['--project', stagingRoot, '--build', `configPath=${configPath}`];
const commandString = `"${cocosExe}" ${args.map((a) => (a.includes(' ') ? `"${a}"` : a)).join(' ')}`;

console.log(`[BE002 Build] Target: ${target}`);
console.log(`[BE002 Build] BuildId: ${buildId}`);
console.log(`[BE002 Build] Command: ${commandString}`);

const startedAtUtc = new Date().toISOString();
const t0 = Date.now();
const result = spawnSync(cocosExe, args, {
  cwd: stagingRoot,
  encoding: 'utf8',
  windowsHide: true,
  maxBuffer: 50 * 1024 * 1024,
});
const elapsedMs = Date.now() - t0;
const finishedAtUtc = new Date().toISOString();

const fullLog = [
  `# BE-002 FINAL-02 Cocos Build Log`,
  `Target: ${target}`,
  `BuildId: ${buildId}`,
  `StartedAtUtc: ${startedAtUtc}`,
  `FinishedAtUtc: ${finishedAtUtc}`,
  `DurationMs: ${elapsedMs}`,
  `Command: ${commandString}`,
  `RawExitCode: ${result.status}`,
  `Signal: ${result.signal ?? 'none'}`,
  ``,
  `=== STDOUT ===`,
  result.stdout || '',
  ``,
  `=== STDERR ===`,
  result.stderr || '',
].join('\n');

const defaultLogPath = path.join(stagingRoot, `build-${target}.log`);
fs.writeFileSync(defaultLogPath, fullLog, 'utf8');
if (logArg) {
  const customLog = path.resolve(repoRoot, logArg.slice('--log='.length));
  fs.mkdirSync(path.dirname(customLog), { recursive: true });
  fs.writeFileSync(customLog, fullLog, 'utf8');
}

function walkFiles(dir, base = dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, base));
    else {
      const rel = path.relative(base, full).replace(/\\/g, '/');
      const buf = fs.readFileSync(full);
      out.push({
        rel,
        bytes: buf.length,
        sha256: crypto.createHash('sha256').update(buf).digest('hex'),
      });
    }
  }
  return out.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
}

const combinedLog = `${result.stdout || ''}\n${result.stderr || ''}`;
const missingClassErr = /Missing class:|Script .+ is missing or invalid/i.test(combinedLog);
const buildFailedPattern = /Build Failed|SyntaxError:|BigInt.*not supported|Transform failed|Error:.*be002/i.test(combinedLog);
const exists = fs.existsSync(outDir);
const builtFiles = exists ? walkFiles(outDir) : [];
const totalBytes = builtFiles.reduce((s, f) => s + f.bytes, 0);

// Inspect bundled JS files for formal BE-002 markers, buildId, BigInt literals, and absence of spike
let foundBuildId = false;
let foundFormalSchema = false;
let foundBigIntLiteralInBundle = false;
let foundBigIntCallInBundle = false;
let foundSpikeMarker = false;
const bundleScriptFiles = [];

for (const f of builtFiles) {
  if (!/\.(js|mjs)$/i.test(f.rel)) continue;
  const text = fs.readFileSync(path.join(outDir, f.rel), 'utf8');
  if (text.includes(buildId)) foundBuildId = true;
  if (text.includes('be002-final-target-report-v1')) foundFormalSchema = true;
  if (/\b1000000n\b|\b999999n\b|\b500000n\b/.test(text)) foundBigIntLiteralInBundle = true;
  if (/\bBigInt\s*\(/.test(text)) foundBigIntCallInBundle = true;
  if (text.includes('epoch.be000') || text.includes('SharedCoreBridge')) foundSpikeMarker = true;
  if (f.rel.startsWith('assets/main/')) {
    bundleScriptFiles.push({ rel: f.rel, bytes: f.bytes, sha256: f.sha256 });
  }
}

const syncManifest = JSON.parse(fs.readFileSync(path.join(stagingRoot, 'be002-sync-manifest.json'), 'utf8'));
const bundleHashInput = builtFiles.map((f) => `${f.sha256}  ${f.rel}`).join('\n') + '\n';
const bundleIdentitySha256 = crypto.createHash('sha256').update(bundleHashInput, 'utf8').digest('hex');

const rawOk = (result.status === 36 || result.status === 0) && exists && builtFiles.length > 0 && !missingClassErr;
const requiredFiles =
  target === 'web-mobile'
    ? ['index.html', 'src/settings.json', 'assets/main/index.js']
    : ['game.js', 'game.json', 'project.config.json', 'src/settings.json', 'assets/main/index.js'];
const missingRequired = requiredFiles.filter((rel) => !fs.existsSync(path.join(outDir, rel)));

const buildManifest = {
  schema: 'be002-final-build-manifest-v1',
  target,
  buildId,
  startedAtUtc,
  finishedAtUtc,
  durationMs: elapsedMs,
  command: commandString,
  cocosRawExitCode: result.status,
  outDir,
  bundleIdentitySha256,
  fileCount: builtFiles.length,
  totalBytes,
  totalKB: Number((totalBytes / 1024).toFixed(2)),
  syncManifestSummary: {
    final01CandidateSha: syncManifest.final01CandidateSha,
    frozenCoreSha: syncManifest.frozenCoreSha,
    consumedFormalArtifactCount: syncManifest.consumedFormalArtifactCount,
    artifactManifestSha256: syncManifest.artifactManifestSha256,
  },
  checks: {
    rawOk,
    missingClassErr,
    buildFailedPattern,
    missingRequired,
    foundBuildId,
    foundFormalSchema,
    foundBigIntLiteralInBundle,
    foundBigIntCallInBundle,
    foundSpikeMarker,
  },
  bundleScriptFiles,
  files: builtFiles,
};

const defaultManifestPath = path.join(stagingRoot, `build-${target}-manifest.json`);
fs.writeFileSync(defaultManifestPath, JSON.stringify(buildManifest, null, 2) + '\n', 'utf8');
if (manifestArg) {
  const customManifest = path.resolve(repoRoot, manifestArg.slice('--manifest='.length));
  fs.mkdirSync(path.dirname(customManifest), { recursive: true });
  fs.writeFileSync(customManifest, JSON.stringify(buildManifest, null, 2) + '\n', 'utf8');
}

console.log(`[BE002 Build] RawExitCode=${result.status} Duration=${elapsedMs}ms Files=${builtFiles.length} Size=${buildManifest.totalKB}KB`);
console.log(`[BE002 Build] BundleIdentitySHA256=${bundleIdentitySha256}`);
console.log(`[BE002 Build] Checks=${JSON.stringify(buildManifest.checks)}`);

if (!rawOk || missingRequired.length > 0 || !foundBuildId || !foundFormalSchema || foundSpikeMarker) {
  const tail = combinedLog.split(/\r?\n/).slice(-40).join('\n');
  console.error('--- BUILD LOG TAIL ---\n' + tail);
  console.error('[BE002 Build] FAILED');
  process.exit(1);
}

console.log(`[BE002 Build] SUCCESS -> ${outDir}`);
process.exit(0);
