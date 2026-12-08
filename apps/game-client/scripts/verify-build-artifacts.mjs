/**
 * FE-003-R3 Layer 3 Final Build Artifact Integrity & Provenance Gate.
 *
 * Distinct from:
 * - Layer 1 (`sync-be009-runtime.mjs --strict-cache`): verifies BE-009 dist & runtime-dist sync cache.
 * - Layer 2 (`audit-build-isolation.mjs`): verifies structural isolation / forbidden modules & markers.
 *
 * Layer 3 verifies that each target's final build output directory (`build/<target>/`) matches
 * its trusted build artifact provenance record (`fe003-artifact-provenance-<target>.json`), AND
 * re-verifies the structural/WeChat audits, frontend candidate SHA & workspace build inputs,
 * BE-009 frozen git & runtime fingerprint, toolchain metadata, and 1:1 per-file SHA-256 + bundle digest.
 *
 * Usage:
 *   node apps/game-client/scripts/verify-build-artifacts.mjs
 *     [--targets=web-mobile,wechatgame,...]
 *     [--build-root=...]
 *     [--record=...] (only with single target)
 *     [--out=...]
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TARGET_ASSET_ALLOWLISTS } from './build-cocos.mjs';
import {
  ARTIFACT_PROVENANCE_SCHEMA,
  TARGET_CONFIGS,
  verifyFinalBuildArtifactProvenance,
} from './build-artifact-provenance.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');
const defaultRepoRoot = path.resolve(clientRoot, '../..');

function getArg(prefix) {
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : null;
}

const repoRootArg = getArg('--repo-root=');
const repoRoot = repoRootArg ? path.resolve(repoRootArg) : defaultRepoRoot;
const buildRootArg = getArg('--build-root=');
const buildRoot = buildRootArg ? path.resolve(buildRootArg) : path.join(repoRoot, 'apps/game-client/build');
const targetsArg = getArg('--targets=');
const targets = targetsArg
  ? targetsArg.split(',').map((s) => s.trim()).filter(Boolean)
  : Object.keys(TARGET_CONFIGS);
const recordOverride = getArg('--record=');
const outArg = getArg('--out=');

if (recordOverride && targets.length !== 1) {
  console.error('[FE-003 Artifact Gate] ERROR: --record= can only be used with a single target.');
  process.exit(2);
}

const report = {
  schema: 'fe003-r3-final-artifact-gate-v1',
  provenanceSchema: ARTIFACT_PROVENANCE_SCHEMA,
  verificationScope: 'FULL_FINAL_ARTIFACT_INTEGRITY_AND_PROVENANCE',
  verifiedAtUtc: new Date().toISOString(),
  repoRoot,
  buildRoot,
  overallStatus: 'PASS',
  targets: {},
};

const auditScript = path.join(repoRoot, 'tests/frontend/fe-002-r1/audit-build-isolation.mjs');
const wechatScript = path.join(repoRoot, 'tests/frontend/fe-000/verify-wechat-build.mjs');

for (const target of targets) {
  const cfgMeta = TARGET_CONFIGS[target];
  const allowlist = TARGET_ASSET_ALLOWLISTS[target] ?? [];

  const provRes = verifyFinalBuildArtifactProvenance({
    repoRoot,
    buildRoot,
    target,
    allowlistRelPaths: allowlist,
    recordPathOverride: recordOverride,
  });

  const checks = [...provRes.checks];
  const failures = [...provRes.failures];

  if (cfgMeta?.runsStructuralAudit) {
    if (!fs.existsSync(auditScript)) {
      checks.push({ name: 'structural_isolation_audit', status: 'FAIL', detail: `Missing ${auditScript}` });
      failures.push(`structural_isolation_audit: Missing ${auditScript}`);
    } else {
      const isoRes = spawnSync(
        process.execPath,
        [auditScript, `--targets=${target}`, `--build-root=${buildRoot}`],
        { cwd: repoRoot, encoding: 'utf8' }
      );
      const ok = isoRes.status === 0;
      checks.push({
        name: 'structural_isolation_audit',
        status: ok ? 'PASS' : 'FAIL',
        detail: ok ? 'PASS' : `exit=${isoRes.status} ${(isoRes.stderr || isoRes.stdout || '').trim().slice(0, 300)}`,
      });
      if (!ok) {
        failures.push(`structural_isolation_audit: exit=${isoRes.status}`);
      }
    }
  }

  if (cfgMeta?.runsWeChatAudit) {
    const wxOutDir = path.join(buildRoot, cfgMeta.outName);
    if (!fs.existsSync(wechatScript)) {
      checks.push({ name: 'wechat_static_audit', status: 'FAIL', detail: `Missing ${wechatScript}` });
      failures.push(`wechat_static_audit: Missing ${wechatScript}`);
    } else {
      const wxRes = spawnSync(process.execPath, [wechatScript, wxOutDir], { cwd: clientRoot, encoding: 'utf8' });
      const ok = wxRes.status === 0;
      checks.push({
        name: 'wechat_static_audit',
        status: ok ? 'PASS' : 'FAIL',
        detail: ok ? 'PASS' : `exit=${wxRes.status} ${(wxRes.stderr || wxRes.stdout || '').trim().slice(0, 300)}`,
      });
      if (!ok) {
        failures.push(`wechat_static_audit: exit=${wxRes.status}`);
      }
    }
  }

  const targetStatus = failures.length === 0 ? 'PASS' : 'FAIL';
  if (targetStatus !== 'PASS') report.overallStatus = 'FAIL';

  report.targets[target] = {
    status: targetStatus,
    recordPath: provRes.recordPath,
    actualFileCount: provRes.actualFileCount,
    actualTotalBytes: provRes.actualTotalBytes,
    actualBundleDigestSha256: provRes.actualBundleDigestSha256,
    checks,
    failures,
  };
}

if (outArg) {
  const outPath = path.resolve(outArg);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
}

for (const [target, info] of Object.entries(report.targets)) {
  console.log(
    `[FE-003 Artifact Gate] ${target}: status=${info.status} files=${info.actualFileCount} bytes=${info.actualTotalBytes} digest=${info.actualBundleDigestSha256 ?? '-'}`
  );
  for (const f of info.failures) {
    console.error(`  FAIL -> ${f}`);
  }
}
console.log(`[FE-003 Artifact Gate] OVERALL: ${report.overallStatus} (scope=${report.verificationScope})`);

if (report.overallStatus !== 'PASS') {
  process.exit(1);
}
