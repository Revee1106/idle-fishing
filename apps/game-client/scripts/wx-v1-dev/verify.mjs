/**
 * IF-WX-PLAYABLE-V1 independent build provenance verifier (WX-01).
 *
 * Verifies the wechatgame-v1-dev external build record against the current repository
 * inputs and the actual on-disk output:
 * - digest & per-file SHA-256 of inputs (config, scene, runtime-dist, staged entries)
 * - staging transforms (scene boot binding replacement + boot import rewrite)
 * - frozen BE-009 runtime provenance / fingerprint / runtime-dist parity
 * - output per-file SHA-256 + overall bundle digest vs trusted build record
 * - static artifact checks (boot symbols, launch scene, appid, no dev control markers)
 * - negative controls on isolated copies: tampered output copy and wrong target MUST be rejected
 *
 * Usage (from repo root): node apps/game-client/scripts/wx-v1-dev/verify.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  ASSET_ALLOWLIST,
  BOOT_ENTRY_FILE,
  BUILD_CONFIG_PATH,
  BUILD_CONFIG_REL,
  BUILD_PROVENANCE_SCHEMA,
  CLIENT_ROOT,
  DEV_SOURCE_FILES,
  EXPECTED_BOOT_COMPONENT_ID,
  REPO_ROOT,
  RUNS_BASE_DIR,
  SESSION_MODULE_FILES,
  TARGET,
  collectDirInventory,
  collectRepoInputs,
  computeExpectedStagingAssets,
  computeInputDigest,
  getToolchainRecord,
  isPathInside,
  runStaticArtifactChecks,
  sha256FileChunked,
} from './build.mjs';
import {
  COCOS_VERSION,
  EXPECTED_BE009_SHA,
  computeBe009InputDigest,
  sha256Buffer,
  sha256Text,
  verifyAgainstFrozenBe009Fingerprint,
  verifyBe009GitProvenance,
  verifyRuntimeDistDirectoryParity,
} from '../be009-frozen-fingerprint.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function getArg(prefix) {
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : null;
}

function listChangedPaths() {
  const res = spawnSync('git', ['status', '--porcelain', '--untracked-files=all'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  if (res.status !== 0) return { ok: false, paths: [], error: res.stderr || 'git status failed' };
  const paths = res.stdout
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => line.replace(/^[ MADRCU?!]{2}\s+/, '').replace(/^"|"$/g, ''));
  return { ok: true, paths };
}

function resolveLatestRun(runsBase) {
  const latestPath = path.join(runsBase, 'latest.json');
  if (!fs.existsSync(latestPath)) throw new Error(`latest.json not found in ${runsBase}`);
  const latest = JSON.parse(fs.readFileSync(latestPath, 'utf8'));
  if (!latest.runDir || !fs.existsSync(latest.runDir)) {
    throw new Error(`latest.json points to missing runDir: ${latest.runDir}`);
  }
  return latest;
}

export function verifyRun({ runDir, expectedTarget = TARGET, outputOverrideDir = null, skipStaticOnOverride = false }) {
  const checks = [];
  const failures = [];
  const add = (name, ok, detail) => {
    checks.push({ name, status: ok ? 'PASS' : 'FAIL', detail });
    if (!ok) failures.push(`${name}: ${detail}`);
  };

  const recordPath = path.join(runDir, 'records', 'build-record.json');
  let record = null;
  if (!fs.existsSync(recordPath)) {
    add('record_exists', false, recordPath);
    return { ok: false, checks, failures, recordPath, record: null };
  }
  try {
    record = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    add('record_schema_valid', record?.schema === BUILD_PROVENANCE_SCHEMA && record?.buildStatus === 'PASS', `schema=${record?.schema} buildStatus=${record?.buildStatus}`);
  } catch (err) {
    add('record_schema_valid', false, `record parse error: ${err.message}`);
    return { ok: false, checks, failures, recordPath, record: null };
  }

  add('record_target_match', record.target === expectedTarget, `record.target=${record.target} expected=${expectedTarget}`);
  add('record_is_dedicated_dev_target', record.target === TARGET && record.isFormalTarget === false && record.platform === 'wechatgame', `target=${record.target} isFormalTarget=${record.isFormalTarget} platform=${record.platform}`);

  const outputDir = outputOverrideDir ?? path.join(runDir, record.output?.relativeDir ?? `output/${TARGET}`);
  add('output_dir_exists', fs.existsSync(outputDir), outputDir);
  add('run_dir_outside_repo', !isPathInside(REPO_ROOT, runDir), 'external run directory');
  add('output_dir_outside_repo', !isPathInside(REPO_ROOT, outputDir), 'external output directory');

  // Repository source & cleanliness.
  const headRes = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' });
  const branchRes = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' });
  const currentHead = headRes.status === 0 ? headRes.stdout.trim() : '';
  const recordedHead = record.repo?.headSha ?? '';
  let headRelationOk = false;
  let headRelationDetail = '';
  if (currentHead === recordedHead) {
    headRelationOk = true;
    headRelationDetail = `exact HEAD match ${currentHead}`;
  } else if (recordedHead) {
    const anc = spawnSync('git', ['merge-base', '--is-ancestor', recordedHead, currentHead], { cwd: REPO_ROOT });
    const diff = spawnSync('git', ['diff', '--name-only', recordedHead, currentHead], { cwd: REPO_ROOT, encoding: 'utf8' });
    const changed = diff.status === 0 ? diff.stdout.split(/\r?\n/).filter(Boolean) : ['<diff-error>'];
    const nonReport = changed.filter((p) => !p.startsWith('reports/frontend/IF-WX-PLAYABLE-V1/'));
    headRelationOk = anc.status === 0 && diff.status === 0 && nonReport.length === 0;
    headRelationDetail = headRelationOk
      ? `descendant with only reports/frontend/IF-WX-PLAYABLE-V1 changes (${changed.length})`
      : `recorded=${recordedHead} current=${currentHead} nonReport=${JSON.stringify(nonReport.slice(0, 10))}`;
  }
  add('source_commit_is_fixed_clean_candidate', headRelationOk, headRelationDetail);

  const status = listChangedPaths();
  const dirtyNonReport = status.paths.filter((p) => !p.startsWith('reports/frontend/IF-WX-PLAYABLE-V1/'));
  add(
    'workspace_clean_for_build_inputs',
    status.ok && dirtyNonReport.length === 0,
    status.ok ? (dirtyNonReport.length === 0 ? 'clean (outside report path)' : `dirty=${JSON.stringify(dirtyNonReport.slice(0, 10))}`) : status.error
  );

  // Toolchain lock.
  let toolchain = null;
  try {
    toolchain = getToolchainRecord();
    const rec = record.toolchain ?? {};
    const ok =
      rec.node === toolchain.node &&
      rec.typescript === toolchain.typescript &&
      rec.typescriptCompilerSha256 === toolchain.typescriptCompilerSha256 &&
      rec.cocosCreator === COCOS_VERSION &&
      rec.cocosCreatorExeSha256 === toolchain.cocosCreatorExeSha256 &&
      JSON.stringify(rec.tsconfigHashes ?? null) === JSON.stringify(toolchain.tsconfigHashes ?? null);
    add('toolchain_locked_match', ok, `node=${toolchain.node} ts=${toolchain.typescript} cocos=${COCOS_VERSION} exeShaMatch=${rec.cocosCreatorExeSha256 === toolchain.cocosCreatorExeSha256}`);
  } catch (err) {
    add('toolchain_locked_match', false, `toolchain inspection failed: ${err.message}`);
  }

  // BE-009 frozen runtime verification.
  if (toolchain) {
    try {
      const gitRes = verifyBe009GitProvenance(REPO_ROOT);
      const rtParity = verifyRuntimeDistDirectoryParity(REPO_ROOT);
      const fpErrors = rtParity.ok ? verifyAgainstFrozenBe009Fingerprint(rtParity, toolchain) : rtParity.errors;
      const inputDigest = gitRes.ok ? computeBe009InputDigest(REPO_ROOT, gitRes.verifiedBe009Sha, toolchain) : { ok: false };
      const provPath = path.join(CLIENT_ROOT, 'build', 'fe003-runtime-provenance.json');
      let prov = null;
      try {
        prov = fs.existsSync(provPath) ? JSON.parse(fs.readFileSync(provPath, 'utf8')) : null;
      } catch {
        prov = null;
      }
      // The runtime provenance file is regenerated by every clean sync (fresh generatedAtUtc /
      // workspaceHeadSha), so bind to its semantic fields instead of its raw file digest.
      const provSemanticOk =
        prov?.schema === 'fe003-runtime-provenance-v1' &&
        prov?.provenanceSource === 'CLEAN_SOURCE_BUILD' &&
        prov?.builtDuringSync === true &&
        prov?.frozenFingerprintVerified === true &&
        prov?.backendFrozenSha === EXPECTED_BE009_SHA &&
        prov?.backendVerifiedSha === record.be009Runtime?.verifiedBe009Sha &&
        prov?.inputDigestSha256 === inputDigest.inputDigestSha256 &&
        prov?.combinedManifestSha256 === rtParity.combinedManifestSha256 &&
        prov?.trustedCacheManifestSha256 === record.be009Runtime?.trustedCacheManifestSha256;
      const ok =
        gitRes.ok &&
        rtParity.ok &&
        fpErrors.length === 0 &&
        inputDigest.ok &&
        gitRes.verifiedBe009Sha === EXPECTED_BE009_SHA &&
        record.be009Runtime?.backendFrozenSha === EXPECTED_BE009_SHA &&
        record.be009Runtime?.verifiedBe009Sha === gitRes.verifiedBe009Sha &&
        record.be009Runtime?.combinedManifestSha256 === rtParity.combinedManifestSha256 &&
        record.be009Runtime?.fileCount === rtParity.fileCount &&
        record.be009Runtime?.mjsCount === rtParity.mjsCount &&
        record.be009Runtime?.dmtsCount === rtParity.dmtsCount &&
        record.be009Runtime?.be009InputDigestSha256 === inputDigest.inputDigestSha256 &&
        provSemanticOk;
      add(
        'be009_frozen_runtime_verified',
        ok,
        ok
          ? `BE-009 ${gitRes.verifiedBe009Sha} combined=${rtParity.combinedManifestSha256}`
          : `git=${gitRes.ok} parity=${rtParity.ok} fpErrors=${fpErrors.length} digest=${inputDigest.ok} provSemantic=${provSemanticOk}`
      );
    } catch (err) {
      add('be009_frozen_runtime_verified', false, `BE-009 re-verification threw: ${err.message}`);
    }
  } else {
    add('be009_frozen_runtime_verified', false, 'toolchain unavailable');
  }

  // Input manifest and digest from current repository.
  let currentInputFiles = null;
  if (toolchain) {
    try {
      currentInputFiles = collectRepoInputs();
      const digest = computeInputDigest(currentInputFiles, toolchain);
      const recordedFiles = record.inputs?.files ?? [];
      let filesMatch = currentInputFiles.length === recordedFiles.length;
      let mismatchDetail = 'exact match';
      if (filesMatch) {
        for (let i = 0; i < currentInputFiles.length; i += 1) {
          const a = currentInputFiles[i];
          const b = recordedFiles[i];
          if (!b || a.relativePath !== b.relativePath || a.bytes !== b.bytes || a.sha256 !== b.sha256) {
            filesMatch = false;
            mismatchDetail = `mismatch at ${a.relativePath} (recorded=${b?.relativePath ?? 'missing'})`;
            break;
          }
        }
      } else {
        mismatchDetail = `count current=${currentInputFiles.length} recorded=${recordedFiles.length}`;
      }
      const ok = filesMatch && digest === record.inputs?.combinedInputDigestSha256;
      add(
        'repo_inputs_match_build_record',
        ok,
        ok ? `files=${currentInputFiles.length} digest=${digest}` : `${mismatchDetail}; digestMatch=${digest === record.inputs?.combinedInputDigestSha256}`
      );

      const configSha = sha256FileChunked(BUILD_CONFIG_PATH);
      add('build_config_sha_match', configSha === record.buildConfig?.sha256 && record.buildConfig?.relativePath === BUILD_CONFIG_REL, `shaMatch=${configSha === record.buildConfig?.sha256}`);
    } catch (err) {
      add('repo_inputs_match_build_record', false, `input collection failed: ${err.message}`);
    }
  } else {
    add('repo_inputs_match_build_record', false, 'toolchain unavailable');
  }

  // Deterministic staging transforms.
  try {
    const expected = computeExpectedStagingAssets();
    const st = record.staging ?? {};
    const sceneOk =
      st.scene?.sourceSha256 === sha256Buffer(Buffer.from(expected.sceneSourceText, 'utf8')) &&
      st.scene?.stagedSha256 === sha256Buffer(Buffer.from(expected.scene.stagedText, 'utf8')) &&
      st.scene?.bootComponentId === EXPECTED_BOOT_COMPONENT_ID &&
      st.scene?.replacedTypeTo === expected.scene.stagedBootType &&
      st.scene?.onlyBootBindingChanged === true;
    add('staging_scene_transform_verified', sceneOk, `bootType=${expected.scene.stagedBootType}`);

    const stagedBootText = fs.readFileSync(path.join(CLIENT_ROOT, 'wx-v1-dev', BOOT_ENTRY_FILE), 'utf8');
    // Recompute boot transform through the same shared helper without importing private state.
    const expectedBootEntry = expected.entries.find((e) => e.relativePath === `scripts/wx-v1-dev/${BOOT_ENTRY_FILE}`);
    const sessionOk = SESSION_MODULE_FILES.every((name) => {
      const mod = (st.sessionModules ?? []).find((m) => m.relativePath === `apps/game-client/wx-v1-dev/${name}`);
      const buf = fs.readFileSync(path.join(CLIENT_ROOT, 'wx-v1-dev', name));
      return mod && mod.sha256 === sha256Buffer(buf) && mod.bytes === buf.length;
    });
    add(
      'staging_boot_and_session_transform_verified',
      Boolean(expectedBootEntry) && st.bootEntry?.stagedSha256 === expectedBootEntry.sha256 && sessionOk,
      `bootStagedShaMatch=${st.bootEntry?.stagedSha256 === expectedBootEntry?.sha256} sessionModulesMatch=${sessionOk}`
    );

    const stagedOk =
      st.stagedAssetsFileCount === expected.fileCount &&
      st.stagedAssetsTotalBytes === expected.totalBytes &&
      st.stagedAssetsBundleDigestSha256 === expected.bundleDigestSha256;
    add(
      'staging_assets_manifest_verified',
      stagedOk,
      `files=${expected.fileCount} digest=${expected.bundleDigestSha256}`
    );
    void stagedBootText;
  } catch (err) {
    add('staging_scene_transform_verified', false, `staging recomputation failed: ${err.message}`);
  }

  // Output inventory verification.
  let outputOk = false;
  if (fs.existsSync(outputDir)) {
    const inv = collectDirInventory(outputDir);
    const recordedFiles = record.output?.files ?? [];
    let filesMatch = inv.fileCount === recordedFiles.length && inv.fileCount === (record.output?.fileCount ?? -1);
    let detail = 'exact 1:1 path/size/sha256 match';
    if (filesMatch) {
      for (let i = 0; i < inv.entries.length; i += 1) {
        const a = inv.entries[i];
        const r = recordedFiles[i];
        if (!r || a.relativePath !== r.relativePath || a.bytes !== r.bytes || a.sha256 !== r.sha256) {
          filesMatch = false;
          detail = `mismatch at ${a.relativePath}: actual=(${a.bytes}, ${a.sha256}) record=(${r?.bytes}, ${r?.sha256})`;
          break;
        }
      }
    } else {
      detail = `fileCount actual=${inv.fileCount} recorded=${recordedFiles.length}/${record.output?.fileCount}`;
    }
    outputOk =
      filesMatch &&
      inv.totalBytes === record.output?.totalBytes &&
      inv.bundleDigestSha256 === record.output?.bundleDigestSha256;
    add(
      'output_inventory_and_bundle_digest_match',
      outputOk,
      outputOk
        ? `files=${inv.fileCount} bytes=${inv.totalBytes} digest=${inv.bundleDigestSha256}`
        : `${detail}; totalBytesMatch=${inv.totalBytes === record.output?.totalBytes}; digestMatch=${inv.bundleDigestSha256 === record.output?.bundleDigestSha256}`
    );

    if (!skipStaticOnOverride || !outputOverrideDir) {
      const staticChecks = runStaticArtifactChecks(outputDir);
      add(
        'static_artifact_checks',
        staticChecks.ok,
        staticChecks.ok ? `${staticChecks.checks.length}/${staticChecks.checks.length} checks passed` : staticChecks.failures.join('; ')
      );
    }
  } else {
    add('output_inventory_and_bundle_digest_match', false, 'output dir missing');
  }

  return { ok: failures.length === 0, checks, failures, recordPath, record, outputDir };
}

function runNegativeControls(runDir) {
  const results = [];
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'wx-v1-dev-verify-negative-'));
  try {
    const recordPath = path.join(runDir, 'records', 'build-record.json');
    const record = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    const realOutputDir = path.join(runDir, record.output?.relativeDir ?? `output/${TARGET}`);

    // Control 1: tamper an isolated copy of the output artifact (append bytes to game.js).
    const tamperedDir = path.join(tmpRoot, 'tampered-output');
    fs.cpSync(realOutputDir, tamperedDir, { recursive: true });
    const targetFile = path.join(tamperedDir, 'game.js');
    fs.appendFileSync(targetFile, '\n/* WX-V1 TAMPER CONTROL */\n', 'utf8');
    const tamperedRes = verifyRun({ runDir, expectedTarget: TARGET, outputOverrideDir: tamperedDir, skipStaticOnOverride: true });
    results.push({
      id: 'NEG-01-tampered-output-copy',
      expected: 'REJECTED',
      rejected: tamperedRes.ok === false,
      failureCount: tamperedRes.failures.length,
      failures: tamperedRes.failures.slice(0, 5),
    });

    // Control 2: wrong target requested against the real record/output.
    const wrongTargetRes = verifyRun({ runDir, expectedTarget: 'wechatgame' });
    results.push({
      id: 'NEG-02-wrong-target-wechatgame',
      expected: 'REJECTED',
      rejected: wrongTargetRes.ok === false,
      failureCount: wrongTargetRes.failures.length,
      failures: wrongTargetRes.failures.slice(0, 5),
    });

    // Control 3: tampered record copy (bundle digest altered) on isolated copy of record.
    const tamperedRunDir = path.join(tmpRoot, 'tampered-run');
    fs.mkdirSync(path.join(tamperedRunDir, 'records'), { recursive: true });
    fs.mkdirSync(path.join(tamperedRunDir, 'output'), { recursive: true });
    fs.cpSync(realOutputDir, path.join(tamperedRunDir, 'output', TARGET), { recursive: true });
    const recordCopy = JSON.parse(JSON.stringify(record));
    recordCopy.output.bundleDigestSha256 = '0'.repeat(64);
    fs.writeFileSync(path.join(tamperedRunDir, 'records', 'build-record.json'), JSON.stringify(recordCopy, null, 2) + '\n', 'utf8');
    const tamperedRecordRes = verifyRun({ runDir: tamperedRunDir, expectedTarget: TARGET });
    results.push({
      id: 'NEG-03-tampered-record-digest',
      expected: 'REJECTED',
      rejected: tamperedRecordRes.ok === false,
      failureCount: tamperedRecordRes.failures.length,
      failures: tamperedRecordRes.failures.slice(0, 5),
    });
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
  return results;
}

async function main() {
  const runArg = getArg('--run=');
  const runsRootArg = getArg('--runs-root=');
  const outArg = getArg('--out=');
  const runsBase = runsRootArg ? path.resolve(runsRootArg) : RUNS_BASE_DIR;
  let runDir = runArg ? path.resolve(runArg) : null;
  if (!runDir) {
    runDir = resolveLatestRun(runsBase).runDir;
  }
  const started = Date.now();
  const positive = verifyRun({ runDir, expectedTarget: TARGET });
  const negativeControls = runNegativeControls(runDir);
  const negativesOk = negativeControls.every((n) => n.rejected === true);
  const overallStatus = positive.ok && negativesOk ? 'PASS' : 'FAIL';

  const report = {
    schema: 'wx-v1-dev-verify-v1',
    verifiedAtUtc: new Date().toISOString(),
    runDir,
    expectedTarget: TARGET,
    overallStatus,
    positiveStatus: positive.ok ? 'PASS' : 'FAIL',
    negativeControlsStatus: negativesOk ? 'PASS' : 'FAIL',
    checks: positive.checks,
    failures: positive.failures,
    negativeControls,
    durationMs: Date.now() - started,
  };
  const outPath = outArg ? path.resolve(outArg) : path.join(runDir, 'records', 'verify-report.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');

  for (const c of positive.checks) {
    console.log(`[WX-V1 Verify] ${c.status} ${c.name}: ${c.detail}`);
  }
  for (const n of negativeControls) {
    console.log(`[WX-V1 Verify] ${n.rejected ? 'PASS' : 'FAIL'} ${n.id}: expected=${n.expected} rejected=${n.rejected}`);
  }
  console.log(`[WX-V1 Verify] POSITIVE: ${report.positiveStatus}`);
  console.log(`[WX-V1 Verify] NEGATIVE CONTROLS: ${report.negativeControlsStatus}`);
  console.log(`[WX-V1 Verify] OVERALL: ${overallStatus} (report: ${outPath})`);
  if (overallStatus !== 'PASS') process.exitCode = 1;
}

const isDirectCli = Boolean(
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
);
if (isDirectCli) {
  await main();
}
