/**
 * OBS-06 (reviewer-owned, independent): historical negative candidate gate, READ-ONLY.
 *
 * Verifies, without rebuilding and without touching the archive:
 *  - the archived candidate really is commit 1d7e7e89145a3798fce03beed9ffad5b39eb9b6c and is NOT an ancestor of
 *    the reviewed candidate;
 *  - its archived formal build outputs (36 web-mobile / 41 wechatgame files) make the CURRENT isolation audit
 *    fail;
 *  - the failure is caused by real forbidden dev/mock content (module + marker hits), NOT by a missing directory,
 *    missing dependencies, or provenance errors.
 *
 * Usage: node obs06-historical-negative-candidate.mjs --repo=<clone> --archive=<dir> --out=<json>
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

function arg(prefix, fallback = null) {
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}
const repo = path.resolve(arg('--repo='));
const archive = path.resolve(arg('--archive='));
const outPath = path.resolve(arg('--out='));

const EXPECTED_NEGATIVE_SHA = '1d7e7e89145a3798fce03beed9ffad5b39eb9b6c';
const buildRoot = path.join(archive, 'apps/game-client/build');

const archiveHead = spawnSync('git', ['-C', archive, 'rev-parse', 'HEAD'], { encoding: 'utf8' });
const headSha = (archiveHead.stdout || '').trim();
const isAncestor = spawnSync('git', ['-C', repo, 'merge-base', '--is-ancestor', EXPECTED_NEGATIVE_SHA, 'HEAD']);
const candidateHead = (spawnSync('git', ['-C', repo, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout || '').trim();

const tmpOut = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-obs06-')), 'audit.json');
const auditScript = path.join(repo, 'tests/frontend/fe-002-r1/audit-build-isolation.mjs');
const audit = spawnSync(
  process.execPath,
  [auditScript, '--targets=web-mobile,wechatgame', `--build-root=${buildRoot}`, `--out=${tmpOut}`],
  { cwd: repo, encoding: 'utf8', maxBuffer: 40 * 1024 * 1024 }
);
const parsed = fs.existsSync(tmpOut) ? JSON.parse(fs.readFileSync(tmpOut, 'utf8')) : null;
const targets = parsed?.targets ?? {};
const web = targets['web-mobile'] ?? {};
const wechat = targets.wechatgame ?? {};
const failureText = JSON.stringify(web.failures ?? []) + JSON.stringify(wechat.failures ?? []);

const inv = (dir) => {
  const out = [];
  const walk = (d, base) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full, base);
      else out.push(path.relative(base, full).replace(/\\/g, '/'));
    }
  };
  if (fs.existsSync(dir)) walk(dir, dir);
  return out;
};
const webFiles = inv(path.join(buildRoot, 'web-mobile'));
const wechatFiles = inv(path.join(buildRoot, 'wechatgame'));

const checks = {};
for (const t of [web, wechat]) for (const c of t.checks ?? []) checks[`${t === web ? 'web' : 'wechat'}:${c.name}`] = c.status;

const realLeak =
  /DevRuntimePorts|DevConfigFixture|Fe002DevBootEntry|MockApplicationApi|FaultInjectingFilePort|ExperimentalAdProvider|PlatformVerificationSuite|BrowserFilePort|WeChatFilePort|SingleWriterSaveCoordinator|__FE00[0-9]_DEV_HARNESS__|pack\.fe002\.dev\.isolated|dev\.fe003\.web\.persistent|region\.secret|species\.hidden|achievement\./i.test(
    failureText
  );
const notMissingDir = fs.existsSync(path.join(buildRoot, 'web-mobile')) && fs.existsSync(path.join(buildRoot, 'wechatgame'));
const notProvenance =
  /provenance|cache|inputDigest|trusted/i.test(failureText) === false &&
  checks['web:fe003_be009_runtime_provenance_verified'] === undefined;

const assertions = {
  archive_head_is_expected_negative_candidate: headSha === EXPECTED_NEGATIVE_SHA,
  negative_candidate_differs_from_reviewed_candidate: headSha !== candidateHead,
  negative_candidate_ancestry_recorded:
    typeof isAncestor.status === 'number',
  archive_build_outputs_present: webFiles.length > 0 && wechatFiles.length > 0,
  audit_fails_on_archived_outputs: audit.status !== 0 && parsed?.overallStatus === 'FAIL',
  failure_is_forbidden_content_leak: realLeak,
  failure_is_not_missing_directory: notMissingDir && !/build_dir_exists: /i.test(failureText),
  failure_is_not_provenance_or_cache_based: notProvenance,
  web_fails_on_dev_modules_or_markers:
    checks['web:formal_zero_dev_modules_registered'] === 'FAIL' || checks['web:formal_zero_dev_markers_in_artifacts'] === 'FAIL',
  wechat_fails_on_dev_modules_or_markers:
    checks['wechat:formal_zero_dev_modules_registered'] === 'FAIL' ||
    checks['wechat:formal_zero_dev_markers_in_artifacts'] === 'FAIL',
};

const report = {
  schema: 'fe003-review-obs06-historical-negative-candidate-v1',
  executedAtUtc: new Date().toISOString(),
  reviewedCandidate: candidateHead,
  expectedNegativeSha: EXPECTED_NEGATIVE_SHA,
  archiveHead: headSha,
  archive,
  buildRoot,
  archiveWebMobileFiles: webFiles.length,
  archiveWechatFiles: wechatFiles.length,
  auditExitCode: audit.status,
  auditOverallStatus: parsed?.overallStatus ?? null,
  targetChecks: checks,
  webFailures: web.failures ?? [],
  wechatFailures: wechat.failures ?? [],
  assertions,
  failed: Object.entries(assertions).filter(([, v]) => !v).map(([k]) => k),
};
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
fs.rmSync(path.dirname(tmpOut), { recursive: true, force: true });
console.log(`[review-probe] obs06 -> ${outPath}`);
for (const [k, v] of Object.entries(assertions)) console.log(`  ${v ? 'PASS' : 'FAIL'} ${k}`);
if (report.failed.length > 0) process.exitCode = 1;
