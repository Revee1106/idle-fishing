/**
 * FE-003-R2-04 Historical Negative Candidate Recovery (`1d7e7e89145a3798fce03beed9ffad5b39eb9b6c`).
 *
 * Clones `1d7e7e89145a3798fce03beed9ffad5b39eb9b6c` cleanly into
 * `E:\idle-fishing-review-output\FE-002-R1\candidate` (refusing to overwrite any non-empty pre-existing archive
 * unless already checked out at exact `1d7e7e8`), installs independent `npm ci` dependencies (verifying zero
 * junctions pointing outside the clone), runs BE-008 sync + `web-mobile` + `wechatgame` Cocos builds,
 * audits the negative failure cause via `audit-build-isolation.mjs`, and archives provenance + exit codes.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const EXPECTED_CANDIDATE_SHA = '1d7e7e89145a3798fce03beed9ffad5b39eb9b6c';
const targetRoot = 'E:\\idle-fishing-review-output\\FE-002-R1\\candidate';
const outReportPath = path.join(repoRoot, 'reports/frontend/FE-003-R2/evidence/r2-04-historical-candidate-recovery.json');

function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}
function walkFiles(dir, base = dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkFiles(full, base));
    else {
      out.push({
        file: path.relative(base, full).replace(/\\/g, '/'),
        bytes: fs.statSync(full).size,
        sha256: sha256File(full),
      });
    }
  }
  return out;
}

if (fs.existsSync(targetRoot)) {
  const existingHead = fs.existsSync(path.join(targetRoot, '.git'))
    ? execFileSync('git', ['-C', targetRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
    : null;
  if (existingHead !== EXPECTED_CANDIDATE_SHA) {
    throw new Error(
      `Refusing to overwrite pre-existing path ${targetRoot} (HEAD=${existingHead}, expected=${EXPECTED_CANDIDATE_SHA})`
    );
  }
} else {
  fs.mkdirSync(path.dirname(targetRoot), { recursive: true });
  execFileSync('git', ['clone', '--quiet', repoRoot, targetRoot], { stdio: 'inherit' });
  execFileSync('git', ['-C', targetRoot, 'checkout', '--quiet', EXPECTED_CANDIDATE_SHA], { stdio: 'inherit' });
}

const verifiedHeadSha = execFileSync('git', ['-C', targetRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
if (verifiedHeadSha !== EXPECTED_CANDIDATE_SHA) {
  throw new Error(`Candidate SHA mismatch: ${verifiedHeadSha} !== ${EXPECTED_CANDIDATE_SHA}`);
}

const steps = [];
function runStep(name, cmd, args, cwd = targetRoot, useShell = false) {
  const res = spawnSync(cmd, args, { cwd, shell: useShell, encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });
  steps.push({
    name,
    command: `${cmd} ${args.join(' ')}`,
    cwd,
    exitCode: res.status,
    stdoutTail: (res.stdout || '').slice(-1500),
    stderrTail: (res.stderr || '').slice(-1000),
  });
  return res;
}

const npmRes = runStep('npm_ci', 'npm', ['ci', '--ignore-scripts', '--silent'], targetRoot, true);
if (npmRes.status !== 0) {
  throw new Error(`npm ci failed: ${npmRes.stderr}`);
}

// Verify zero external junctions inside candidate\node_modules
const externalJunctions = [];
const scopeDir = path.join(targetRoot, 'node_modules/@idle-fishing');
if (fs.existsSync(scopeDir)) {
  for (const e of fs.readdirSync(scopeDir)) {
    const p = path.join(scopeDir, e);
    const real = fs.realpathSync(p);
    if (!real.startsWith(targetRoot)) {
      externalJunctions.push({ link: p, target: real });
    }
  }
}
if (externalJunctions.length > 0) {
  throw new Error(`External junctions detected: ${JSON.stringify(externalJunctions)}`);
}

const syncRes = runStep('sync_be008_build', process.execPath, ['apps/game-client/scripts/sync-be008-runtime.mjs', '--build']);
if (syncRes.status !== 0) throw new Error(`sync-be008-runtime --build failed: ${syncRes.stderr}`);

const webRes = runStep('build_web_mobile', process.execPath, ['apps/game-client/scripts/build-cocos.mjs', 'web-mobile']);
if (webRes.status !== 0) throw new Error(`build-cocos web-mobile failed: ${webRes.stderr}`);

const wxRes = runStep('build_wechatgame', process.execPath, ['apps/game-client/scripts/build-cocos.mjs', 'wechatgame']);
if (wxRes.status !== 0) throw new Error(`build-cocos wechatgame failed: ${wxRes.stderr}`);

const provFile = path.join(targetRoot, 'apps/game-client/build/fe002-runtime-provenance.json');
const provenance = JSON.parse(fs.readFileSync(provFile, 'utf8'));

// Run current audit-build-isolation.mjs negatively to capture EXACT forbidden marker/module failure causes
const auditJsonOut = path.join(repoRoot, 'reports/frontend/FE-003-R2/evidence/r2-04-negative-audit-detail.json');
const auditScript = path.join(repoRoot, 'tests/frontend/fe-002-r1/audit-build-isolation.mjs');
const candBuildRoot = path.join(targetRoot, 'apps/game-client/build');
const negAuditRes = spawnSync(
  process.execPath,
  [auditScript, '--targets=web-mobile,wechatgame', `--build-root=${candBuildRoot}`, `--out=${auditJsonOut}`],
  { cwd: repoRoot, encoding: 'utf8' }
);
const negAuditParsed = JSON.parse(fs.readFileSync(auditJsonOut, 'utf8'));

const webFiles = walkFiles(path.join(candBuildRoot, 'web-mobile'));
const wxFiles = walkFiles(path.join(candBuildRoot, 'wechatgame'));

const recoveryReport = {
  schema: 'fe003-r2-04-historical-candidate-recovery-v1',
  recoveredAtUtc: new Date().toISOString(),
  expectedCandidateSha: EXPECTED_CANDIDATE_SHA,
  verifiedHeadSha,
  candidateRoot: targetRoot,
  candidateBuildRoot: candBuildRoot,
  externalJunctionCount: externalJunctions.length,
  be008Provenance: {
    backendBaseline: provenance.backendBaseline,
    backendFrozenSha: provenance.backendFrozenSha,
    backendVerifiedSha: provenance.backendVerifiedSha,
    combinedManifestSha256: provenance.combinedManifestSha256,
    syncedFileCount: provenance.syncedFileCount,
    mjsModuleCount: provenance.mjsModuleCount,
  },
  steps,
  negativeAudit: {
    exitCode: negAuditRes.status,
    overallStatus: negAuditParsed.overallStatus,
    webMobileFailures: negAuditParsed.targets['web-mobile']?.failures ?? [],
    wechatgameFailures: negAuditParsed.targets['wechatgame']?.failures ?? [],
  },
  artifacts: {
    webMobileFileCount: webFiles.length,
    webMobileBundleDigestSha256: negAuditParsed.targets['web-mobile']?.bundleDigestSha256 ?? null,
    wechatgameFileCount: wxFiles.length,
    wechatgameBundleDigestSha256: negAuditParsed.targets['wechatgame']?.bundleDigestSha256 ?? null,
    webMobileFiles: webFiles,
    wechatgameFiles: wxFiles,
  },
};

fs.mkdirSync(path.dirname(outReportPath), { recursive: true });
fs.writeFileSync(outReportPath, JSON.stringify(recoveryReport, null, 2) + '\n', 'utf8');
console.log(`[R2-04 Recovery] Recovered ${EXPECTED_CANDIDATE_SHA} cleanly -> negative audit exitCode=${negAuditRes.status}, overall=${negAuditParsed.overallStatus}`);
console.log(`  web-mobile failures: ${JSON.stringify(recoveryReport.negativeAudit.webMobileFailures)}`);
console.log(`  wechatgame failures: ${JSON.stringify(recoveryReport.negativeAudit.wechatgameFailures)}`);
