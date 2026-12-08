/**
 * FE-003-R3-01 End-to-End Final Build Artifact Integrity & Provenance Test Suite.
 *
 * Exercises an isolated temporary git clone with independent `npm ci` and REAL Cocos Creator 3.8.8
 * builds across all 10 mandatory red/green scenarios from TASK.md §3.4:
 *  1. Clean build & full final artifact verification (web-mobile + wechatgame).
 *  2. OBS-04 B2 reproduction: embedded runtime payload mutated (`save_slot_` -> `save_slotX_`) while
 *     keeping all required formal symbols intact -> Layer 2 structural audit passes (with explicit
 *     TRUST_BOUNDARY notice), Layer 3 `verify-build-artifacts.mjs` and
 *     `audit-build-isolation.mjs --verify-artifact-provenance` FAIL.
 *  3. Final bundle file missing, added, or replaced -> Layer 3 FAIL.
 *  4. Old build artifacts paired with a newer trusted build record -> Layer 3 FAIL.
 *  5. Record from a different build target (`wechatgame` record applied to `web-mobile`) -> Layer 3 FAIL.
 *  6. Current build source (frontend input file, git HEAD SHA, or BE-009 protected file) diverges from
 *     record -> Layer 3 FAIL.
 *  7. Trusted build record missing or corrupted -> Layer 3 FAIL.
 *  8. Failed build leaves zero reusable output or trusted build record -> Layer 3 FAIL.
 *  9. Clean rebuild restores PASS.
 * 10. Historical 1d7e7e8 candidate negative isolation gate still fails specifically due to forbidden
 *     dev/spike content (NOT missing new record).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const HISTORICAL_1D7E7E8_BUILD_ROOT = 'E:\\idle-fishing-review-output\\FE-002-R1\\candidate\\apps\\game-client\\build';

function runNode(scriptPath, args, cwd, env = process.env) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd,
    env,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });
}

describe('FE-003-R3-01 Final Build Artifact Provenance & Integrity Gate', () => {
  let scratch;
  let caseDir;
  let buildScript;
  let verifyScript;
  let auditScript;
  let syncScript;
  let caseBuildRoot;
  let webRecordPath;
  let wxRecordPath;

  before(() => {
    scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-r3-01-'));
    caseDir = path.join(scratch, 'repo');
    execFileSync('git', ['clone', '--quiet', repoRoot, caseDir], { stdio: 'inherit' });
    execFileSync('git', ['-C', caseDir, 'config', 'user.email', 'fe003-r3-test@example.invalid']);
    execFileSync('git', ['-C', caseDir, 'config', 'user.name', 'FE003 R3 Test']);

    // Overlay working-tree scripts under test so test validates current workspace code in an isolated clone
    for (const rel of [
      'apps/game-client/scripts/be009-frozen-fingerprint.mjs',
      'apps/game-client/scripts/sync-be009-runtime.mjs',
      'apps/game-client/scripts/build-cocos.mjs',
      'apps/game-client/scripts/build-artifact-provenance.mjs',
      'apps/game-client/scripts/verify-build-artifacts.mjs',
      'tests/frontend/fe-002-r1/audit-build-isolation.mjs',
    ]) {
      const src = path.join(repoRoot, rel);
      const dst = path.join(caseDir, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(src, dst);
    }

    // Commit overlay cleanly in the temporary clone so git provenance & frontendCandidateSha are clean
    execFileSync('git', ['-C', caseDir, 'add', 'apps/game-client/scripts', 'tests/frontend/fe-002-r1/audit-build-isolation.mjs']);
    const statusOut = execFileSync('git', ['-C', caseDir, 'status', '--porcelain'], { encoding: 'utf8' }).trim();
    if (statusOut.length > 0) {
      execFileSync('git', ['-C', caseDir, 'commit', '--quiet', '-m', 'test(fe-003-r3): stage candidate build scripts']);
    }

    execFileSync('npm', ['ci', '--ignore-scripts', '--silent'], { cwd: caseDir, shell: true, stdio: 'inherit' });

    buildScript = path.join(caseDir, 'apps/game-client/scripts/build-cocos.mjs');
    verifyScript = path.join(caseDir, 'apps/game-client/scripts/verify-build-artifacts.mjs');
    auditScript = path.join(caseDir, 'tests/frontend/fe-002-r1/audit-build-isolation.mjs');
    syncScript = path.join(caseDir, 'apps/game-client/scripts/sync-be009-runtime.mjs');
    caseBuildRoot = path.join(caseDir, 'apps/game-client/build');
    webRecordPath = path.join(caseBuildRoot, 'fe003-artifact-provenance-web-mobile.json');
    wxRecordPath = path.join(caseBuildRoot, 'fe003-artifact-provenance-wechatgame.json');
  });

  after(() => {
    if (scratch) {
      fs.rmSync(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  });

  it('Scenario 1: Clean builds (web-mobile & wechatgame) emit trusted artifact records and pass full Layer 3 verification', () => {
    const webRes = runNode(buildScript, ['web-mobile'], caseDir);
    assert.equal(webRes.status, 0, `web-mobile build failed:\n${webRes.stdout}\n${webRes.stderr}`);

    const wxRes = runNode(buildScript, ['wechatgame'], caseDir);
    assert.equal(wxRes.status, 0, `wechatgame build failed:\n${wxRes.stdout}\n${wxRes.stderr}`);

    assert.equal(fs.existsSync(webRecordPath), true);
    assert.equal(fs.existsSync(wxRecordPath), true);

    const webRec = JSON.parse(fs.readFileSync(webRecordPath, 'utf8'));
    const cloneHead = execFileSync('git', ['-C', caseDir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    assert.equal(webRec.schema, 'fe003-build-artifact-provenance-v1');
    assert.equal(webRec.frontendCandidateSha, cloneHead);
    assert.equal(webRec.be009Runtime.backendFrozenSha, '03c64fc6e1057c9cee8c813450d1b43b447384f4');
    assert.equal(
      webRec.be009Runtime.combinedManifestSha256,
      '3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9'
    );
    assert.equal(webRec.be009Runtime.syncedFileCount, 160);
    assert.equal(webRec.be009Runtime.mjsModuleCount, 80);
    assert.equal(webRec.target, 'web-mobile');
    assert.equal(webRec.platform, 'web-mobile');
    assert.ok(webRec.artifactFiles.length === webRec.artifactFileCount && webRec.artifactFileCount > 0);
    assert.match(webRec.bundleDigestSha256, /^[0-9a-f]{64}$/);
    assert.equal(webRec.stagingRuntimeSource.provenanceSource, 'CLEAN_SOURCE_BUILD');

    const verifyRes = runNode(verifyScript, ['--targets=web-mobile,wechatgame'], caseDir);
    assert.equal(verifyRes.status, 0, `verify-build-artifacts failed:\n${verifyRes.stdout}\n${verifyRes.stderr}`);

    const auditFullRes = runNode(
      auditScript,
      ['--targets=web-mobile,wechatgame', '--verify-artifact-provenance'],
      caseDir
    );
    assert.equal(auditFullRes.status, 0, auditFullRes.stderr);

    const strictRes = runNode(syncScript, ['--strict-cache'], caseDir);
    assert.equal(strictRes.status, 0, strictRes.stderr);
  });

  it('Scenario 2 (OBS-04 B2): Embedded runtime rewrite preserving all formal symbols fails Layer 3 while structural audit shows non-authoritative scope', () => {
    const copyRoot = path.join(scratch, 's2-tampered-copy');
    fs.mkdirSync(copyRoot, { recursive: true });
    fs.cpSync(path.join(caseBuildRoot, 'web-mobile'), path.join(copyRoot, 'web-mobile'), { recursive: true });
    fs.copyFileSync(webRecordPath, path.join(copyRoot, 'fe003-artifact-provenance-web-mobile.json'));

    let touched = 0;
    const walk = (d) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, e.name);
        if (e.isDirectory()) walk(full);
        else if (/\.(?:m?js)$/i.test(e.name)) {
          const text = fs.readFileSync(full, 'utf8');
          if (text.includes('save_slot_')) {
            fs.writeFileSync(full, text.replaceAll('save_slot_', 'save_slotX_'), 'utf8');
            touched += 1;
          }
        }
      }
    };
    walk(path.join(copyRoot, 'web-mobile'));
    assert.ok(touched > 0, 'Expected at least 1 JS file containing save_slot_');

    // Layer 2 structural audit passes on symbols, but MUST clearly declare finalArtifactIntegrityVerified=false
    const structOut = path.join(scratch, 's2-struct-audit.json');
    const structRes = runNode(
      auditScript,
      ['--targets=web-mobile', `--build-root=${copyRoot}`, `--out=${structOut}`],
      caseDir
    );
    assert.equal(structRes.status, 0);
    const structJson = JSON.parse(fs.readFileSync(structOut, 'utf8'));
    assert.equal(structJson.finalArtifactIntegrityVerified, false);
    assert.match(structRes.stdout, /TRUST_BOUNDARY:.*finalArtifactIntegrityVerified=false/);

    // Layer 3 verifier MUST fail
    const gateRes = runNode(
      verifyScript,
      ['--targets=web-mobile', `--repo-root=${caseDir}`, `--build-root=${copyRoot}`],
      caseDir
    );
    assert.notEqual(gateRes.status, 0, 'verify-build-artifacts MUST detect embedded runtime byte change');
    assert.match(gateRes.stderr, /final_bundle_files_and_digest_match/);

    // Layer 2 + --verify-artifact-provenance MUST also fail
    const fullAuditRes = runNode(
      auditScript,
      [
        '--targets=web-mobile',
        `--repo-root=${caseDir}`,
        `--build-root=${copyRoot}`,
        '--verify-artifact-provenance',
      ],
      caseDir
    );
    assert.notEqual(fullAuditRes.status, 0);
  });

  it('Scenario 3: Missing, added, or replaced file in final bundle fails Layer 3 verification', () => {
    // 3a: Missing file
    {
      const copyRoot = path.join(scratch, 's3-missing');
      fs.mkdirSync(copyRoot, { recursive: true });
      fs.cpSync(path.join(caseBuildRoot, 'web-mobile'), path.join(copyRoot, 'web-mobile'), { recursive: true });
      fs.copyFileSync(webRecordPath, path.join(copyRoot, 'fe003-artifact-provenance-web-mobile.json'));
      fs.unlinkSync(path.join(copyRoot, 'web-mobile/index.html'));
      const res = runNode(verifyScript, ['--targets=web-mobile', `--repo-root=${caseDir}`, `--build-root=${copyRoot}`], caseDir);
      assert.notEqual(res.status, 0);
      assert.match(res.stderr, /final_bundle_files_and_digest_match/);
    }
    // 3b: Extra added file
    {
      const copyRoot = path.join(scratch, 's3-added');
      fs.mkdirSync(copyRoot, { recursive: true });
      fs.cpSync(path.join(caseBuildRoot, 'web-mobile'), path.join(copyRoot, 'web-mobile'), { recursive: true });
      fs.copyFileSync(webRecordPath, path.join(copyRoot, 'fe003-artifact-provenance-web-mobile.json'));
      fs.writeFileSync(path.join(copyRoot, 'web-mobile/extra-injected.js'), 'console.log("extra");\n', 'utf8');
      const res = runNode(verifyScript, ['--targets=web-mobile', `--repo-root=${caseDir}`, `--build-root=${copyRoot}`], caseDir);
      assert.notEqual(res.status, 0);
      assert.match(res.stderr, /final_bundle_files_and_digest_match/);
    }
    // 3c: Replaced file (same size or different content)
    {
      const copyRoot = path.join(scratch, 's3-replaced');
      fs.mkdirSync(copyRoot, { recursive: true });
      fs.cpSync(path.join(caseBuildRoot, 'web-mobile'), path.join(copyRoot, 'web-mobile'), { recursive: true });
      fs.copyFileSync(webRecordPath, path.join(copyRoot, 'fe003-artifact-provenance-web-mobile.json'));
      const htmlPath = path.join(copyRoot, 'web-mobile/index.html');
      const html = fs.readFileSync(htmlPath, 'utf8');
      // Same-length byte flip in index.html
      const mutated = html.includes('Cocos') ? html.replace('Cocos', 'CocoX') : html + ' ';
      fs.writeFileSync(htmlPath, mutated, 'utf8');
      const res = runNode(verifyScript, ['--targets=web-mobile', `--repo-root=${caseDir}`, `--build-root=${copyRoot}`], caseDir);
      assert.notEqual(res.status, 0);
      assert.match(res.stderr, /final_bundle_files_and_digest_match/);
    }
  });

  it('Scenario 4: Old build artifacts paired with a newer trusted build record fail Layer 3 verification', () => {
    const oldBundleBackup = path.join(scratch, 's4-old-web-mobile');
    fs.cpSync(path.join(caseBuildRoot, 'web-mobile'), oldBundleBackup, { recursive: true });

    const bootEntryPath = path.join(caseDir, 'apps/game-client/assets/scripts/bootstrap/FormalGameBootEntry.ts');
    const origBoot = fs.readFileSync(bootEntryPath, 'utf8');
    const originalHead = execFileSync('git', ['-C', caseDir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();

    try {
      // Make a clean second build from a real frontend change so the new record has a distinct bundle & inputs
      fs.writeFileSync(
        bootEntryPath,
        origBoot.replace("entry: 'FormalGameBootEntry',", "entry: 'FormalGameBootEntry', /* r3-s4-v2 */"),
        'utf8'
      );
      execFileSync('git', ['-C', caseDir, 'add', bootEntryPath]);
      execFileSync('git', ['-C', caseDir, 'commit', '--quiet', '-m', 'test(fe-003-r3): v2 bundle for stale-artifact test']);

      const v2Build = runNode(buildScript, ['web-mobile'], caseDir);
      assert.equal(v2Build.status, 0, v2Build.stderr);

      // Pair old v1 bundle with the v2 trusted record
      fs.rmSync(path.join(caseBuildRoot, 'web-mobile'), { recursive: true, force: true });
      fs.cpSync(oldBundleBackup, path.join(caseBuildRoot, 'web-mobile'), { recursive: true });

      const mismatchRes = runNode(verifyScript, ['--targets=web-mobile'], caseDir);
      assert.notEqual(mismatchRes.status, 0, 'Old bundle under new record MUST fail verification');
      assert.match(mismatchRes.stderr, /final_bundle_files_and_digest_match/);
    } finally {
      execFileSync('git', ['-C', caseDir, 'reset', '--hard', '--quiet', originalHead]);
    }
  });

  it('Scenario 5: Record from a different build target (wechatgame record used for web-mobile) fails Layer 3 verification', () => {
    const copyRoot = path.join(scratch, 's5-wrong-target-record');
    fs.mkdirSync(copyRoot, { recursive: true });
    fs.cpSync(path.join(caseBuildRoot, 'web-mobile'), path.join(copyRoot, 'web-mobile'), { recursive: true });
    fs.copyFileSync(wxRecordPath, path.join(copyRoot, 'fe003-artifact-provenance-web-mobile.json'));

    const res = runNode(verifyScript, ['--targets=web-mobile', `--repo-root=${caseDir}`, `--build-root=${copyRoot}`], caseDir);
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /target_platform_and_config_match/);
  });

  it('Scenario 6: Current build source (frontend input, git HEAD, or BE-009 protected file) diverging from record fails Layer 3', () => {
    // Re-seed valid v1 web-mobile build in caseDir first
    assert.equal(runNode(buildScript, ['web-mobile'], caseDir).status, 0);
    assert.equal(runNode(verifyScript, ['--targets=web-mobile'], caseDir).status, 0);

    // 6a: Uncommitted frontend input change after build
    const bootEntryPath = path.join(caseDir, 'apps/game-client/assets/scripts/bootstrap/FormalGameBootEntry.ts');
    const origBoot = fs.readFileSync(bootEntryPath, 'utf8');
    try {
      fs.appendFileSync(bootEntryPath, '\n// post-build frontend edit\n', 'utf8');
      const res6a = runNode(verifyScript, ['--targets=web-mobile'], caseDir);
      assert.notEqual(res6a.status, 0);
      assert.match(res6a.stderr, /frontend_candidate_sha_and_inputs_match/);
    } finally {
      fs.writeFileSync(bootEntryPath, origBoot, 'utf8');
    }

    // 6b: HEAD commit changed after build
    const originalHead = execFileSync('git', ['-C', caseDir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    try {
      execFileSync('git', ['-C', caseDir, 'commit', '--allow-empty', '--quiet', '-m', 'test(fe-003-r3): head drift']);
      const res6b = runNode(verifyScript, ['--targets=web-mobile'], caseDir);
      assert.notEqual(res6b.status, 0);
      assert.match(res6b.stderr, /frontend_candidate_sha_and_inputs_match/);
    } finally {
      execFileSync('git', ['-C', caseDir, 'reset', '--hard', '--quiet', originalHead]);
    }

    // 6c: BE-009 protected file modified after build
    const beFile = path.join(caseDir, 'packages/game-application/src/index.ts');
    try {
      fs.appendFileSync(beFile, '\n// post-build be009 edit\n', 'utf8');
      const res6c = runNode(verifyScript, ['--targets=web-mobile'], caseDir);
      assert.notEqual(res6c.status, 0);
      assert.match(res6c.stderr, /be009_git_provenance/);
    } finally {
      execFileSync('git', ['-C', caseDir, 'checkout', '--', 'packages/game-application/src/index.ts']);
    }

    // 6d: `.creator/` change (modified tracked file & untracked extra file) MUST be detected
    const creatorMetaPath = path.join(caseDir, 'apps/game-client/.creator/default-meta.json');
    const origCreatorMeta = fs.readFileSync(creatorMetaPath, 'utf8');
    const creatorExtraPath = path.join(caseDir, 'apps/game-client/.creator/extra-r3-test.json');
    try {
      fs.writeFileSync(creatorMetaPath, origCreatorMeta.replace('sprite-frame', 'texture'), 'utf8');
      const res6d1 = runNode(verifyScript, ['--targets=web-mobile'], caseDir);
      assert.notEqual(res6d1.status, 0, '.creator/default-meta.json modification MUST fail verification');
      assert.match(res6d1.stderr, /frontend_candidate_sha_and_inputs_match/);

      fs.writeFileSync(creatorMetaPath, origCreatorMeta, 'utf8');
      fs.writeFileSync(creatorExtraPath, '{"untracked":true}\n', 'utf8');
      const res6d2 = runNode(verifyScript, ['--targets=web-mobile'], caseDir);
      assert.notEqual(res6d2.status, 0, 'Untracked file under .creator/ MUST fail clean-inputs check');
      assert.match(res6d2.stderr, /frontend_candidate_sha_and_inputs_match/);
    } finally {
      fs.writeFileSync(creatorMetaPath, origCreatorMeta, 'utf8');
      fs.rmSync(creatorExtraPath, { force: true });
    }

    // 6e: Pure frontend-report archive descendant commit (reports/frontend/*) MUST PASS while keeping full input check
    const headBeforeDocs = execFileSync('git', ['-C', caseDir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    const docOnlyFile = path.join(caseDir, 'reports/frontend/FE-003-R3/PRE_REVIEW_DOC_DRIFT_TEST.md');
    try {
      fs.mkdirSync(path.dirname(docOnlyFile), { recursive: true });
      fs.writeFileSync(docOnlyFile, '# pure doc archive commit\n', 'utf8');
      execFileSync('git', ['-C', caseDir, 'add', docOnlyFile]);
      execFileSync('git', ['-C', caseDir, 'commit', '--quiet', '-m', 'docs(fe-003-r3): pure frontend report commit']);

      const docAuditOut = path.join(scratch, 's6e-pure-docs.json');
      const res6e = runNode(verifyScript, ['--targets=web-mobile', `--out=${docAuditOut}`], caseDir);
      assert.equal(res6e.status, 0, `Pure frontend doc commit should remain verifiable:\n${res6e.stderr}`);
      const docAudit = JSON.parse(fs.readFileSync(docAuditOut, 'utf8'));
      const shaCheck = docAudit.targets['web-mobile'].checks.find((c) => c.name === 'frontend_candidate_sha_and_inputs_match');
      assert.match(shaCheck?.detail ?? '', /PURE_DOCS_DESCENDANT/);

      // 6f: Non-report commit after pure-doc commit MUST FAIL
      const nonReportFile = path.join(caseDir, 'tests/frontend/fe-003-r3/non-report-drift.txt');
      fs.mkdirSync(path.dirname(nonReportFile), { recursive: true });
      fs.writeFileSync(nonReportFile, 'drift\n', 'utf8');
      execFileSync('git', ['-C', caseDir, 'add', nonReportFile]);
      execFileSync('git', ['-C', caseDir, 'commit', '--quiet', '-m', 'test: non-report drift after build']);
      const res6f = runNode(verifyScript, ['--targets=web-mobile'], caseDir);
      assert.notEqual(res6f.status, 0, 'Non-report commit after build MUST fail verification');
      assert.match(res6f.stderr, /NON_REPORT_CHANGES/);
    } finally {
      execFileSync('git', ['-C', caseDir, 'reset', '--hard', '--quiet', headBeforeDocs]);
    }

    // 6g: Rewound HEAD (recorded build SHA is NOT an ancestor of current HEAD) MUST FAIL
    const headAtBuild = execFileSync('git', ['-C', caseDir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    try {
      execFileSync('git', ['-C', caseDir, 'checkout', '--quiet', 'HEAD~1']);
      const res6g = runNode(verifyScript, ['--targets=web-mobile'], caseDir);
      assert.notEqual(res6g.status, 0, 'Rewound HEAD where build SHA is not ancestor MUST fail');
      assert.match(res6g.stderr, /NOT_ANCESTOR|frontend_candidate_sha_and_inputs_match/);
    } finally {
      execFileSync('git', ['-C', caseDir, 'checkout', '--quiet', headAtBuild]);
    }
  });

  it('Scenario 7: Missing or corrupted trusted build record fails Layer 3 verification', () => {
    // 7a: Missing record
    {
      const copyRoot = path.join(scratch, 's7-missing-record');
      fs.mkdirSync(copyRoot, { recursive: true });
      fs.cpSync(path.join(caseBuildRoot, 'web-mobile'), path.join(copyRoot, 'web-mobile'), { recursive: true });
      const res = runNode(verifyScript, ['--targets=web-mobile', `--repo-root=${caseDir}`, `--build-root=${copyRoot}`], caseDir);
      assert.notEqual(res.status, 0);
      assert.match(res.stderr, /trusted_artifact_record_exists/);
    }
    // 7b: Corrupt JSON record
    {
      const copyRoot = path.join(scratch, 's7-corrupt-record');
      fs.mkdirSync(copyRoot, { recursive: true });
      fs.cpSync(path.join(caseBuildRoot, 'web-mobile'), path.join(copyRoot, 'web-mobile'), { recursive: true });
      fs.writeFileSync(path.join(copyRoot, 'fe003-artifact-provenance-web-mobile.json'), '{corrupt-json', 'utf8');
      const res = runNode(verifyScript, ['--targets=web-mobile', `--repo-root=${caseDir}`, `--build-root=${copyRoot}`], caseDir);
      assert.notEqual(res.status, 0);
      assert.match(res.stderr, /trusted_artifact_record_valid_schema/);
    }
  });

  it('Scenario 8 & 9: Build failure leaves no reusable record, and clean rebuild restores PASS', () => {
    // Precondition: valid build + record currently present in caseDir
    assert.equal(fs.existsSync(path.join(caseBuildRoot, 'web-mobile/index.html')), true);
    assert.equal(fs.existsSync(webRecordPath), true);

    const faultsPath = path.join(caseDir, 'packages/game-core/src/faults.ts');
    try {
      fs.appendFileSync(faultsPath, '\n// fail-closed trigger\n', 'utf8');
      const failRes = runNode(buildScript, ['web-mobile'], caseDir);
      assert.notEqual(failRes.status, 0);
      assert.equal(fs.existsSync(path.join(caseBuildRoot, 'web-mobile')), false, 'failed build must delete outDir');
      assert.equal(fs.existsSync(webRecordPath), false, 'failed build must delete trusted artifact record');

      const verifyAfterFail = runNode(verifyScript, ['--targets=web-mobile'], caseDir);
      assert.notEqual(verifyAfterFail.status, 0);
    } finally {
      execFileSync('git', ['-C', caseDir, 'checkout', '--', 'packages/game-core/src/faults.ts']);
    }

    // Scenario 9: Clean rebuild restores PASS
    const rebuildRes = runNode(buildScript, ['web-mobile'], caseDir);
    assert.equal(rebuildRes.status, 0, rebuildRes.stderr);
    const verifyAfterRebuild = runNode(verifyScript, ['--targets=web-mobile'], caseDir);
    assert.equal(verifyAfterRebuild.status, 0, verifyAfterRebuild.stderr);
  });

  it('Scenario 10: Historical 1d7e7e8 candidate still fails structural audit specifically due to forbidden content leaks', () => {
    assert.equal(
      fs.existsSync(HISTORICAL_1D7E7E8_BUILD_ROOT),
      true,
      `Missing read-only historical negative control dir: ${HISTORICAL_1D7E7E8_BUILD_ROOT}`
    );
    const histOut = path.join(scratch, 's10-historical-1d7e7e8.json');
    const res = runNode(
      auditScript,
      ['--targets=web-mobile,wechatgame', `--build-root=${HISTORICAL_1D7E7E8_BUILD_ROOT}`, `--out=${histOut}`],
      caseDir
    );
    assert.notEqual(res.status, 0, 'Historical 1d7e7e8 candidate MUST fail isolation audit');
    const json = JSON.parse(fs.readFileSync(histOut, 'utf8'));
    assert.equal(json.verificationScope, 'STRUCTURAL_ISOLATION_ONLY');
    assert.equal(json.overallStatus, 'FAIL');
    const webFailures = json.targets['web-mobile']?.failures ?? [];
    assert.ok(
      webFailures.some((f) => f.includes('formal_zero_dev_modules_registered') || f.includes('formal_zero_dev_markers_in_artifacts')),
      `Expected forbidden dev leak failure, got: ${JSON.stringify(webFailures)}`
    );
  });

  it('Scenario 11: No public record-generation API is exported and importing build-cocos cannot forge records', async () => {
    const provMod = await import(pathToFileURL(path.join(caseDir, 'apps/game-client/scripts/build-artifact-provenance.mjs')).href);
    const buildMod = await import(pathToFileURL(path.join(caseDir, 'apps/game-client/scripts/build-cocos.mjs')).href);

    assert.equal(typeof provMod.createTrustedBuildArtifactRecord, 'undefined');
    assert.equal(typeof buildMod.createTrustedBuildArtifactRecord, 'undefined');

    const writerNameRe = /(create|write|emit|forge|save).*record/i;
    assert.deepEqual(Object.keys(provMod).filter((k) => writerNameRe.test(k)), []);
    assert.deepEqual(Object.keys(buildMod).filter((k) => writerNameRe.test(k)), []);

    // Even if an existing bundle directory is present, importing modules cannot emit a record
    const isolatedCopyRoot = path.join(scratch, 's11-no-writer');
    fs.mkdirSync(isolatedCopyRoot, { recursive: true });
    fs.cpSync(path.join(caseBuildRoot, 'web-mobile'), path.join(isolatedCopyRoot, 'web-mobile'), { recursive: true });
    assert.equal(fs.existsSync(path.join(isolatedCopyRoot, 'fe003-artifact-provenance-web-mobile.json')), false);
  });

  it('Scenario 12: Non-success Cocos status (exit!=0/36, Missing class, audit failure, forged exit code) never emits/passes a PASS record', () => {
    // Seed a valid baseline bundle & backup so each subcase starts with a pre-existing valid record and bundle
    const seedBuild = runNode(buildScript, ['web-mobile'], caseDir);
    assert.equal(seedBuild.status, 0, seedBuild.stderr);
    const validBundleBackup = path.join(scratch, 's12-valid-web-mobile-backup');
    fs.cpSync(path.join(caseBuildRoot, 'web-mobile'), validBundleBackup, { recursive: true });

    const preloadPath = path.join(scratch, 's12-cocos-fault-preload.mjs');
    fs.writeFileSync(
      preloadPath,
      `
import cp from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { syncBuiltinESMExports } from 'node:module';
const actual = cp.spawnSync;
cp.spawnSync = (cmd, args, opts) => {
  if (args?.[0] !== '--project') return actual(cmd, args, opts);
  const mode = process.env.FE_R3_COCOS_FAULT;
  const stage = args[1];
  const out = path.join(stage, 'build', 'web-mobile');
  fs.cpSync(process.env.FE_R3_SEED_BUILD, out, { recursive: true });
  if (mode === 'exit-1') {
    return { status: 1, stdout: 'simulated cocos exit 1', stderr: 'simulated error' };
  }
  if (mode === 'missing-class') {
    return { status: 0, stdout: 'Missing class: FakeBrokenComponent', stderr: '' };
  }
  if (mode === 'audit-fail') {
    fs.appendFileSync(path.join(out, 'assets/main/index.js'), '\\n/* DevRuntimePorts leaked */');
    return { status: 36, stdout: 'simulated build', stderr: '' };
  }
  return actual(cmd, args, opts);
};
syncBuiltinESMExports();
`,
      'utf8'
    );

    for (const mode of ['exit-1', 'missing-class', 'audit-fail']) {
      // Ensure record exists before failed build attempt
      if (!fs.existsSync(webRecordPath)) {
        assert.equal(runNode(buildScript, ['web-mobile'], caseDir).status, 0);
      }
      assert.equal(fs.existsSync(webRecordPath), true);

      const res = spawnSync(
        process.execPath,
        ['--import', pathToFileURL(preloadPath).href, buildScript, 'web-mobile'],
        {
          cwd: caseDir,
          encoding: 'utf8',
          env: {
            ...process.env,
            FE_R3_COCOS_FAULT: mode,
            FE_R3_SEED_BUILD: validBundleBackup,
          },
        }
      );
      assert.notEqual(res.status, 0, `${mode}: build-cocos MUST fail non-zero`);
      assert.equal(fs.existsSync(path.join(caseBuildRoot, 'web-mobile')), false, `${mode}: output MUST be cleaned`);
      assert.equal(fs.existsSync(webRecordPath), false, `${mode}: PASS record MUST NOT exist after failed build`);
    }

    // Restore clean valid build, then verify forged record with non-success cocosRawExitCode is rejected
    assert.equal(runNode(buildScript, ['web-mobile'], caseDir).status, 0);
    const copyRoot = path.join(scratch, 's12-forged-exit-code');
    fs.mkdirSync(copyRoot, { recursive: true });
    fs.cpSync(path.join(caseBuildRoot, 'web-mobile'), path.join(copyRoot, 'web-mobile'), { recursive: true });
    const rec = JSON.parse(fs.readFileSync(webRecordPath, 'utf8'));
    rec.verification.cocosRawExitCode = 1;
    fs.writeFileSync(path.join(copyRoot, 'fe003-artifact-provenance-web-mobile.json'), JSON.stringify(rec, null, 2) + '\n', 'utf8');
    const verifyForged = runNode(verifyScript, ['--targets=web-mobile', `--repo-root=${caseDir}`, `--build-root=${copyRoot}`], caseDir);
    assert.notEqual(verifyForged.status, 0, 'Record with cocosRawExitCode=1 MUST be rejected');
    assert.match(verifyForged.stderr, /build_verification_flags_passed/);
  });
});
