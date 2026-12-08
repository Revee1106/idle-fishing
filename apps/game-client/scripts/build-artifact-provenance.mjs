/**
 * FE-003-R3 Final Build Artifact Integrity & Provenance Shared Primitives.
 *
 * Establishes Layer 3 verification (distinct from Layer 1 `sync-be009-runtime.mjs --strict-cache`
 * and Layer 2 `audit-build-isolation.mjs` structural isolation):
 * - Binds each final Cocos build output directory (`build/<target>/`) to a trusted build artifact
 *   record (`fe003-artifact-provenance-<target>.json`) emitted ONLY by a successful `build-cocos.mjs` run.
 * - Associates frontend candidate Git SHA, frontend workspace build inputs, BE-009 frozen SHA &
 *   fingerprint, build config, target & platform, Node/TypeScript/Cocos toolchain, staging runtime
 *   source, per-file paths/sizes/SHA-256s, overall bundle digest, and build/audit results.
 * - Verification recomputes all disk hashes independently and fails closed on missing/corrupt records,
 *   target/config/source mismatches, added/missing/modified bundle files, or stale bundles.
 *
 * Trust boundary: protects against build errors, stale artifacts, target/source misassociation, and
 * post-build bundle modification. Does NOT use asymmetric/PKI signatures or remote attestation and
 * therefore does NOT defend against an adversary with write access who simultaneously forges both the
 * bundle and the local provenance record/repository.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  BE009_RUNTIME_WORKSPACES,
  COCOS_VERSION,
  computeBe009InputDigest,
  FROZEN_BE009_RUNTIME_FINGERPRINT,
  getActualToolchainMetadata,
  sha256Buffer,
  sha256Text,
  verifyAgainstFrozenBe009Fingerprint,
  verifyBe009GitProvenance,
  verifyRuntimeDistDirectoryParity,
  walkRelativeFiles,
} from './be009-frozen-fingerprint.mjs';

export const ARTIFACT_PROVENANCE_SCHEMA = 'fe003-build-artifact-provenance-v1';

export const TARGET_CONFIGS = Object.freeze({
  'web-mobile': Object.freeze({
    configRelPath: 'apps/game-client/build-configs/buildConfig_web-mobile.json',
    outName: 'web-mobile',
    isFormal: true,
    runsStructuralAudit: true,
    runsWeChatAudit: false,
    includesRuntimeDist: true,
  }),
  wechatgame: Object.freeze({
    configRelPath: 'apps/game-client/build-configs/buildConfig_wechatgame.json',
    outName: 'wechatgame',
    isFormal: true,
    runsStructuralAudit: true,
    runsWeChatAudit: true,
    includesRuntimeDist: true,
  }),
  'web-mobile-fe003-dev': Object.freeze({
    configRelPath: 'apps/game-client/build-configs/buildConfig_web-mobile_fe003_dev.json',
    outName: 'web-mobile-fe003-dev',
    isFormal: false,
    runsStructuralAudit: true,
    runsWeChatAudit: false,
    includesRuntimeDist: true,
  }),
  'web-mobile-fe002-dev': Object.freeze({
    configRelPath: 'apps/game-client/build-configs/buildConfig_web-mobile_fe002_dev.json',
    outName: 'web-mobile-fe002-dev',
    isFormal: false,
    runsStructuralAudit: true,
    runsWeChatAudit: false,
    includesRuntimeDist: true,
  }),
  'web-mobile-fe001-dev': Object.freeze({
    configRelPath: 'apps/game-client/build-configs/buildConfig_web-mobile_fe001_dev.json',
    outName: 'web-mobile-fe001-dev',
    isFormal: false,
    runsStructuralAudit: false,
    runsWeChatAudit: false,
    includesRuntimeDist: true,
  }),
  'web-mobile-s0': Object.freeze({
    configRelPath: 'apps/game-client/build-configs/buildConfig_web-mobile_s0.json',
    outName: 'web-mobile-s0',
    isFormal: false,
    runsStructuralAudit: false,
    runsWeChatAudit: false,
    includesRuntimeDist: false,
  }),
});

export const DEFAULT_COCOS_CREATOR_EXE =
  'C:\\ProgramData\\cocos\\editors\\Creator\\3.8.8\\CocosCreator.exe';

export function getArtifactProvenanceRecordPath(buildRoot, target) {
  return path.join(buildRoot, `fe003-artifact-provenance-${target}.json`);
}

export function sha256FileChunked(filePath) {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.allocUnsafe(64 * 1024);
    let bytesRead;
    while ((bytesRead = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(bytesRead === buf.length ? buf : buf.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

export function collectDirectoryInventory(dir) {
  const rels = walkRelativeFiles(dir, dir);
  const entries = rels.map((relativePath) => {
    const full = path.join(dir, relativePath);
    const stat = fs.statSync(full);
    const sha256 = sha256FileChunked(full);
    return {
      relativePath,
      bytes: stat.size,
      sha256,
    };
  });
  entries.sort((a, b) => (a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0));
  const totalBytes = entries.reduce((sum, e) => sum + e.bytes, 0);
  const bundleDigestSha256 = sha256Text(entries.map((e) => `${e.sha256}  ${e.relativePath}`).join('\n') + '\n');
  return {
    entries,
    fileCount: entries.length,
    totalBytes,
    bundleDigestSha256,
  };
}

export function getFrontendGitInfo(repoRoot) {
  if (!fs.existsSync(path.join(repoRoot, '.git'))) {
    return { ok: false, reason: `${repoRoot} is not a git repository` };
  }
  try {
    const headSha = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    const branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    const dirtyRes = spawnSync(
      'git',
      [
        'status',
        '--porcelain',
        '--untracked-files=all',
        '--',
        'apps/game-client/assets',
        'apps/game-client/build-configs',
        'apps/game-client/scripts',
        'apps/game-client/settings',
        'apps/game-client/profiles',
        'apps/game-client/package.json',
        'apps/game-client/tsconfig.json',
      ],
      { cwd: repoRoot, encoding: 'utf8' }
    );
    const dirtyBuildInputPaths =
      dirtyRes.status === 0
        ? dirtyRes.stdout
            .split(/\r?\n/)
            .map((l) => l.trimEnd())
            .filter(Boolean)
        : ['<git-status-error>'];
    return {
      ok: true,
      headSha,
      branch,
      dirtyBuildInputPaths,
      cleanBuildInputs: dirtyBuildInputPaths.length === 0,
    };
  } catch (err) {
    return { ok: false, reason: `git inspection failed: ${err instanceof Error ? err.message : String(err)}` };
  }
}

export function computeFrontendBuildInputs(repoRoot, target, allowlistRelPaths, toolchain, cocosExeSha256) {
  const cfgMeta = TARGET_CONFIGS[target];
  if (!cfgMeta) {
    return { ok: false, reason: `Unknown target "${target}"` };
  }
  const configFull = path.join(repoRoot, cfgMeta.configRelPath);
  if (!fs.existsSync(configFull)) {
    return { ok: false, reason: `Missing build config: ${cfgMeta.configRelPath}` };
  }
  const configBuf = fs.readFileSync(configFull);
  const buildConfigSha256 = sha256Buffer(configBuf);
  let parsedConfig;
  try {
    parsedConfig = JSON.parse(configBuf.toString('utf8'));
  } catch (err) {
    return { ok: false, reason: `Invalid JSON in build config ${cfgMeta.configRelPath}: ${err.message}` };
  }

  const inputSet = new Set([
    'apps/game-client/package.json',
    'apps/game-client/tsconfig.json',
    cfgMeta.configRelPath,
    'apps/game-client/scripts/build-cocos.mjs',
    'apps/game-client/scripts/sync-be009-runtime.mjs',
    'apps/game-client/scripts/be009-frozen-fingerprint.mjs',
    'apps/game-client/scripts/build-artifact-provenance.mjs',
    'apps/game-client/scripts/verify-build-artifacts.mjs',
  ]);

  for (const dirRel of ['apps/game-client/settings', 'apps/game-client/profiles']) {
    const fullDir = path.join(repoRoot, dirRel);
    for (const rel of walkRelativeFiles(fullDir, fullDir)) {
      inputSet.add(`${dirRel}/${rel}`);
    }
  }

  const clientAssetsRoot = path.join(repoRoot, 'apps/game-client/assets');
  for (const rel of allowlistRelPaths) {
    const full = path.join(clientAssetsRoot, rel);
    if (!fs.existsSync(full)) {
      return { ok: false, reason: `Missing allowlisted asset for target=${target}: apps/game-client/assets/${rel}` };
    }
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      for (const subRel of walkRelativeFiles(full, clientAssetsRoot)) {
        inputSet.add(`apps/game-client/assets/${subRel}`);
      }
    } else {
      inputSet.add(`apps/game-client/assets/${rel}`);
    }
  }

  const sortedPaths = Array.from(inputSet).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const lines = [
    `target=${target}`,
    `node=${toolchain.node}`,
    `ts=${toolchain.typescript}`,
    `tscSha256=${toolchain.typescriptCompilerSha256 ?? 'missing'}`,
    `cocos=${toolchain.cocosCreator}`,
    `cocosExeSha256=${cocosExeSha256 ?? 'missing'}`,
  ];
  for (const rel of sortedPaths) {
    const full = path.join(repoRoot, rel);
    if (!fs.existsSync(full)) {
      return { ok: false, reason: `Missing frontend build input file: ${rel}` };
    }
    lines.push(`${sha256FileChunked(full)}  ${rel}`);
  }

  return {
    ok: true,
    fileCount: sortedPaths.length,
    frontendBuildInputDigestSha256: sha256Text(lines.join('\n') + '\n'),
    buildConfigRelPath: cfgMeta.configRelPath,
    buildConfigSha256,
    parsedConfig,
  };
}

export function auditStagedRuntimeDist(stagingDir) {
  const rtRoot = path.join(stagingDir, 'assets/scripts/runtime-dist');
  if (!fs.existsSync(rtRoot)) {
    return { ok: false, reason: 'staging runtime-dist missing' };
  }
  const rels = walkRelativeFiles(rtRoot, rtRoot).filter((f) => !f.endsWith('.meta'));
  const entries = rels.map((rel) => {
    const buf = fs.readFileSync(path.join(rtRoot, rel));
    return { relativePath: rel, bytes: buf.length, sha256: sha256Buffer(buf) };
  });
  let mjsCount = 0;
  let dmtsCount = 0;
  for (const e of entries) {
    if (e.relativePath.endsWith('.mjs')) mjsCount += 1;
    else if (e.relativePath.endsWith('.d.mts')) dmtsCount += 1;
  }
  const combinedManifestSha256 = sha256Text(entries.map((e) => `${e.sha256}  ${e.relativePath}`).join('\n') + '\n');
  return {
    ok:
      entries.length === FROZEN_BE009_RUNTIME_FINGERPRINT.expectedSyncedFileCount &&
      mjsCount === FROZEN_BE009_RUNTIME_FINGERPRINT.expectedMjsModuleCount &&
      dmtsCount === FROZEN_BE009_RUNTIME_FINGERPRINT.expectedDmtsDeclarationCount &&
      combinedManifestSha256 === FROZEN_BE009_RUNTIME_FINGERPRINT.expectedCombinedManifestSha256,
    fileCount: entries.length,
    mjsCount,
    dmtsCount,
    combinedManifestSha256,
  };
}

export function createTrustedBuildArtifactRecord({
  repoRoot,
  clientRoot,
  buildRoot,
  target,
  allowlistRelPaths,
  stagingDir,
  outDir,
  cocosExe,
  cocosRawExitCode,
  buildDurationMs,
  structuralIsolationAuditStatus,
  wechatStaticAuditStatus,
}) {
  const cfgMeta = TARGET_CONFIGS[target];
  if (!cfgMeta) {
    throw new Error(`Unsupported target "${target}"`);
  }
  const gitRes = verifyBe009GitProvenance(repoRoot);
  if (!gitRes.ok) {
    throw new Error(`Cannot emit artifact provenance: BE-009 git check failed (${gitRes.reason})`);
  }
  const frontendGit = getFrontendGitInfo(repoRoot);
  if (!frontendGit.ok) {
    throw new Error(`Cannot emit artifact provenance: frontend git check failed (${frontendGit.reason})`);
  }

  const runtimeProvPath = path.join(buildRoot, 'fe003-runtime-provenance.json');
  if (!fs.existsSync(runtimeProvPath)) {
    throw new Error(`Cannot emit artifact provenance: missing runtime provenance (${runtimeProvPath})`);
  }
  const runtimeProvRaw = fs.readFileSync(runtimeProvPath, 'utf8');
  const runtimeProvSha256 = sha256Text(runtimeProvRaw);
  const runtimeProv = JSON.parse(runtimeProvRaw);
  if (
    runtimeProv?.schema !== 'fe003-runtime-provenance-v1' ||
    runtimeProv?.provenanceSource !== 'CLEAN_SOURCE_BUILD' ||
    runtimeProv?.builtDuringSync !== true ||
    runtimeProv?.frozenFingerprintVerified !== true
  ) {
    throw new Error('Cannot emit artifact provenance: runtime provenance is not a verified CLEAN_SOURCE_BUILD');
  }

  const toolchain = getActualToolchainMetadata(repoRoot);
  const cocosExeSha256 = cocosExe && fs.existsSync(cocosExe) ? sha256FileChunked(cocosExe) : null;
  if (!cocosExeSha256) {
    throw new Error(`Cannot emit artifact provenance: missing CocosCreator executable (${cocosExe})`);
  }

  const be009Inputs = computeBe009InputDigest(repoRoot, gitRes.verifiedBe009Sha, toolchain);
  if (!be009Inputs.ok || be009Inputs.inputDigestSha256 !== runtimeProv.inputDigestSha256) {
    throw new Error('Cannot emit artifact provenance: BE-009 inputDigest mismatch against runtime provenance');
  }

  const rtParity = verifyRuntimeDistDirectoryParity(repoRoot);
  const fpErrors = rtParity.ok ? verifyAgainstFrozenBe009Fingerprint(rtParity, toolchain) : rtParity.errors;
  if (fpErrors.length > 0) {
    throw new Error(`Cannot emit artifact provenance: runtime-dist fingerprint error: ${fpErrors.join('; ')}`);
  }

  const frontendInputs = computeFrontendBuildInputs(
    repoRoot,
    target,
    allowlistRelPaths,
    toolchain,
    cocosExeSha256
  );
  if (!frontendInputs.ok) {
    throw new Error(`Cannot emit artifact provenance: ${frontendInputs.reason}`);
  }

  const stagingAssetsInv = collectDirectoryInventory(path.join(stagingDir, 'assets'));
  let stagingRtAudit = null;
  if (cfgMeta.includesRuntimeDist) {
    stagingRtAudit = auditStagedRuntimeDist(stagingDir);
    if (!stagingRtAudit.ok) {
      throw new Error(
        `Cannot emit artifact provenance: staging runtime-dist failed frozen BE-009 verification (${JSON.stringify(stagingRtAudit)})`
      );
    }
  }

  const outputInv = collectDirectoryInventory(outDir);
  if (outputInv.fileCount === 0) {
    throw new Error(`Cannot emit artifact provenance: empty build output directory (${outDir})`);
  }

  const record = {
    schema: ARTIFACT_PROVENANCE_SCHEMA,
    builtAtUtc: new Date().toISOString(),
    buildStatus: 'PASS',
    target,
    outName: cfgMeta.outName,
    platform: String(frontendInputs.parsedConfig.platform || cfgMeta.outName),
    isFormalTarget: cfgMeta.isFormal,
    outputDirectory: path.relative(repoRoot, outDir).replace(/\\/g, '/'),
    frontendCandidateSha: frontendGit.headSha,
    frontendBranch: frontendGit.branch,
    frontendBuildInputs: {
      cleanBuildInputs: frontendGit.cleanBuildInputs,
      dirtyBuildInputPaths: frontendGit.dirtyBuildInputPaths,
      inputFileCount: frontendInputs.fileCount,
      frontendBuildInputDigestSha256: frontendInputs.frontendBuildInputDigestSha256,
    },
    be009Runtime: {
      backendBaseline: 'BE-009',
      backendFrozenSha: FROZEN_BE009_RUNTIME_FINGERPRINT.backendFrozenSha,
      backendVerifiedSha: gitRes.verifiedBe009Sha,
      frozenFingerprintSchema: FROZEN_BE009_RUNTIME_FINGERPRINT.schema,
      frozenFingerprintVerified: true,
      be009InputDigestSha256: be009Inputs.inputDigestSha256,
      syncedFileCount: rtParity.fileCount,
      mjsModuleCount: rtParity.mjsCount,
      dmtsDeclarationCount: rtParity.dmtsCount,
      combinedManifestSha256: rtParity.combinedManifestSha256,
      contractsDistIndexDtsSha256: rtParity.contractsDistIndexDtsSha256,
    },
    buildConfig: {
      relativePath: frontendInputs.buildConfigRelPath,
      sha256: frontendInputs.buildConfigSha256,
      platform: String(frontendInputs.parsedConfig.platform || ''),
      outputName: String(frontendInputs.parsedConfig.outputName || ''),
      buildPath: String(frontendInputs.parsedConfig.buildPath || ''),
      startScene: String(frontendInputs.parsedConfig.startScene || ''),
      scenes: Array.isArray(frontendInputs.parsedConfig.scenes) ? frontendInputs.parsedConfig.scenes : [],
    },
    toolchain: {
      ...toolchain,
      cocosCreatorExePath: cocosExe,
      cocosCreatorExeSha256: cocosExeSha256,
    },
    stagingRuntimeSource: {
      stagingDirRelative: path.relative(repoRoot, stagingDir).replace(/\\/g, '/'),
      provenanceSource: runtimeProv.provenanceSource,
      runtimeProvenancePath: path.relative(repoRoot, runtimeProvPath).replace(/\\/g, '/'),
      runtimeProvenanceSha256: runtimeProvSha256,
      trustedCacheManifestSha256: runtimeProv.trustedCacheManifestSha256,
      stagingAssetsFileCount: stagingAssetsInv.fileCount,
      stagingAssetsTotalBytes: stagingAssetsInv.totalBytes,
      stagingAssetsManifestSha256: stagingAssetsInv.bundleDigestSha256,
      stagingRuntimeDistIncluded: cfgMeta.includesRuntimeDist,
      stagingRuntimeDistFileCount: stagingRtAudit ? stagingRtAudit.fileCount : 0,
      stagingRuntimeDistMjsCount: stagingRtAudit ? stagingRtAudit.mjsCount : 0,
      stagingRuntimeDistCombinedManifestSha256: stagingRtAudit ? stagingRtAudit.combinedManifestSha256 : null,
    },
    artifactFileCount: outputInv.fileCount,
    artifactTotalBytes: outputInv.totalBytes,
    bundleDigestSha256: outputInv.bundleDigestSha256,
    artifactFiles: outputInv.entries,
    verification: {
      cocosRawExitCode,
      missingClassDetected: false,
      buildDurationMs,
      structuralIsolationAuditStatus,
      wechatStaticAuditStatus,
      runtimeProvenanceVerified: true,
    },
    trustBoundary: {
      protectsAgainst: [
        'build_errors',
        'stale_or_wrong_target_artifacts',
        'source_or_config_mismatch',
        'post_build_bundle_tampering_or_file_drift',
      ],
      doesNotProtectAgainst: [
        'simultaneous_malicious_forgery_of_bundle_and_local_record_or_scripts_without_external_PKI_signature',
      ],
    },
  };

  const recordPath = getArtifactProvenanceRecordPath(buildRoot, target);
  fs.mkdirSync(path.dirname(recordPath), { recursive: true });
  fs.writeFileSync(recordPath, JSON.stringify(record, null, 2) + '\n', 'utf8');
  return { recordPath, record };
}

export function verifyFinalBuildArtifactProvenance({
  repoRoot,
  buildRoot,
  target,
  allowlistRelPaths,
  recordPathOverride = null,
  cocosExeOverride = null,
}) {
  const checks = [];
  const failures = [];
  const addCheck = (name, ok, detail) => {
    checks.push({ name, status: ok ? 'PASS' : 'FAIL', detail });
    if (!ok) failures.push(`${name}: ${detail}`);
  };

  const cfgMeta = TARGET_CONFIGS[target];
  if (!cfgMeta) {
    addCheck('target_supported', false, `Unknown target "${target}"`);
    return { ok: false, checks, failures, recordPath: null };
  }
  addCheck('target_supported', true, target);

  const outDir = path.join(buildRoot, cfgMeta.outName);
  const outExists = fs.existsSync(outDir) && fs.statSync(outDir).isDirectory();
  addCheck('build_output_dir_exists', outExists, outDir);

  const recordPath = recordPathOverride
    ? path.resolve(recordPathOverride)
    : getArtifactProvenanceRecordPath(buildRoot, target);
  let record = null;
  if (!fs.existsSync(recordPath)) {
    addCheck('trusted_artifact_record_exists', false, `Missing trusted artifact record: ${recordPath}`);
  } else {
    try {
      record = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
      addCheck(
        'trusted_artifact_record_valid_schema',
        record?.schema === ARTIFACT_PROVENANCE_SCHEMA && record?.buildStatus === 'PASS',
        `schema=${record?.schema ?? 'missing'} buildStatus=${record?.buildStatus ?? 'missing'}`
      );
    } catch (err) {
      addCheck(
        'trusted_artifact_record_valid_schema',
        false,
        `Unreadable/corrupt artifact record JSON (${recordPath}): ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  if (!outExists || !record || record?.schema !== ARTIFACT_PROVENANCE_SCHEMA || record?.buildStatus !== 'PASS') {
    return {
      ok: false,
      checks,
      failures,
      recordPath,
      actualBundleDigestSha256: null,
      actualFileCount: 0,
      actualTotalBytes: 0,
    };
  }

  // Target, platform & buildConfig match against current repo config
  const configFull = path.join(repoRoot, cfgMeta.configRelPath);
  const actualConfigBuf = fs.existsSync(configFull) ? fs.readFileSync(configFull) : null;
  const actualConfigSha = actualConfigBuf ? sha256Buffer(actualConfigBuf) : null;
  let actualParsedConfig = null;
  try {
    actualParsedConfig = actualConfigBuf ? JSON.parse(actualConfigBuf.toString('utf8')) : null;
  } catch {
    actualParsedConfig = null;
  }

  const targetMatch =
    record.target === target &&
    record.outName === cfgMeta.outName &&
    Boolean(actualParsedConfig) &&
    record.platform === String(actualParsedConfig.platform || '') &&
    record.buildConfig?.relativePath === cfgMeta.configRelPath &&
    record.buildConfig?.sha256 === actualConfigSha;
  addCheck(
    'target_platform_and_config_match',
    targetMatch,
    `record.target=${record.target} expected=${target} configShaMatch=${record.buildConfig?.sha256 === actualConfigSha}`
  );

  // BE-009 frozen git + runtime provenance + toolchain
  const gitRes = verifyBe009GitProvenance(repoRoot);
  addCheck('be009_git_provenance', gitRes.ok, gitRes.ok ? gitRes.verifiedBe009Sha : gitRes.reason);

  const toolchain = getActualToolchainMetadata(repoRoot);
  const cocosExePath = cocosExeOverride || process.env.COCOS_CREATOR_EXE || record.toolchain?.cocosCreatorExePath || DEFAULT_COCOS_CREATOR_EXE;
  const actualCocosExeSha = cocosExePath && fs.existsSync(cocosExePath) ? sha256FileChunked(cocosExePath) : null;

  const toolchainMatch =
    record.toolchain?.node === toolchain.node &&
    record.toolchain?.typescript === toolchain.typescript &&
    record.toolchain?.typescriptCompilerSha256 === toolchain.typescriptCompilerSha256 &&
    record.toolchain?.cocosCreator === COCOS_VERSION &&
    JSON.stringify(record.toolchain?.tsconfigHashes ?? null) === JSON.stringify(toolchain.tsconfigHashes) &&
    Boolean(actualCocosExeSha) &&
    record.toolchain?.cocosCreatorExeSha256 === actualCocosExeSha;
  addCheck(
    'toolchain_metadata_match',
    toolchainMatch,
    `node=${toolchain.node} ts=${toolchain.typescript} cocos=${toolchain.cocosCreator} cocosExeShaMatch=${record.toolchain?.cocosCreatorExeSha256 === actualCocosExeSha}`
  );

  const be009Inputs = gitRes.ok
    ? computeBe009InputDigest(repoRoot, gitRes.verifiedBe009Sha, toolchain)
    : { ok: false, inputDigestSha256: null };
  const rtParity = verifyRuntimeDistDirectoryParity(repoRoot);
  const fpErrors = rtParity.ok ? verifyAgainstFrozenBe009Fingerprint(rtParity, toolchain) : rtParity.errors;

  const be009Match =
    gitRes.ok &&
    be009Inputs.ok &&
    fpErrors.length === 0 &&
    record.be009Runtime?.backendFrozenSha === FROZEN_BE009_RUNTIME_FINGERPRINT.backendFrozenSha &&
    record.be009Runtime?.backendVerifiedSha === gitRes.verifiedBe009Sha &&
    record.be009Runtime?.be009InputDigestSha256 === be009Inputs.inputDigestSha256 &&
    record.be009Runtime?.combinedManifestSha256 === FROZEN_BE009_RUNTIME_FINGERPRINT.expectedCombinedManifestSha256 &&
    record.be009Runtime?.contractsDistIndexDtsSha256 === FROZEN_BE009_RUNTIME_FINGERPRINT.expectedContractsDistIndexDtsSha256 &&
    record.be009Runtime?.syncedFileCount === FROZEN_BE009_RUNTIME_FINGERPRINT.expectedSyncedFileCount &&
    record.be009Runtime?.mjsModuleCount === FROZEN_BE009_RUNTIME_FINGERPRINT.expectedMjsModuleCount;
  addCheck(
    'be009_frozen_runtime_and_input_match',
    be009Match,
    fpErrors.length > 0
      ? fpErrors.join('; ')
      : `combined=${rtParity.combinedManifestSha256} recordCombined=${record.be009Runtime?.combinedManifestSha256}`
  );

  // Frontend candidate SHA & workspace build inputs
  const frontendGit = getFrontendGitInfo(repoRoot);
  const frontendInputs = computeFrontendBuildInputs(
    repoRoot,
    target,
    allowlistRelPaths,
    toolchain,
    actualCocosExeSha
  );
  const frontendSourceMatch =
    frontendGit.ok &&
    frontendInputs.ok &&
    record.frontendCandidateSha === frontendGit.headSha &&
    record.frontendBuildInputs?.frontendBuildInputDigestSha256 === frontendInputs.frontendBuildInputDigestSha256;
  addCheck(
    'frontend_candidate_sha_and_inputs_match',
    frontendSourceMatch,
    frontendGit.ok && frontendInputs.ok
      ? `head=${frontendGit.headSha} recordHead=${record.frontendCandidateSha} inputMatch=${record.frontendBuildInputs?.frontendBuildInputDigestSha256 === frontendInputs.frontendBuildInputDigestSha256}`
      : frontendGit.reason || frontendInputs.reason
  );

  // Staging source check
  const stagingSourceValid =
    record.stagingRuntimeSource?.provenanceSource === 'CLEAN_SOURCE_BUILD' &&
    typeof record.stagingRuntimeSource?.stagingAssetsManifestSha256 === 'string' &&
    /^[0-9a-f]{64}$/.test(record.stagingRuntimeSource.stagingAssetsManifestSha256) &&
    (!cfgMeta.includesRuntimeDist ||
      (record.stagingRuntimeSource?.stagingRuntimeDistIncluded === true &&
        record.stagingRuntimeSource?.stagingRuntimeDistFileCount ===
          FROZEN_BE009_RUNTIME_FINGERPRINT.expectedSyncedFileCount &&
        record.stagingRuntimeSource?.stagingRuntimeDistCombinedManifestSha256 ===
          FROZEN_BE009_RUNTIME_FINGERPRINT.expectedCombinedManifestSha256));
  addCheck(
    'staging_runtime_source_verified',
    stagingSourceValid,
    `provenanceSource=${record.stagingRuntimeSource?.provenanceSource} stagingRtCombined=${record.stagingRuntimeSource?.stagingRuntimeDistCombinedManifestSha256}`
  );

  // Verification flags recorded at build time
  const buildFlagsValid =
    record.verification?.runtimeProvenanceVerified === true &&
    record.verification?.missingClassDetected === false &&
    (!cfgMeta.runsStructuralAudit || record.verification?.structuralIsolationAuditStatus === 'PASS') &&
    (!cfgMeta.runsWeChatAudit || record.verification?.wechatStaticAuditStatus === 'PASS');
  addCheck(
    'build_verification_flags_passed',
    buildFlagsValid,
    JSON.stringify(record.verification ?? null)
  );

  // Recompute EVERY file and overall bundle digest from actual disk directory!
  const actualInv = collectDirectoryInventory(outDir);
  const recordedFiles = Array.isArray(record.artifactFiles) ? record.artifactFiles : [];
  let fileDiffDetail = 'exact 1:1 file path, size, and SHA-256 match';
  let filesMatch =
    actualInv.fileCount === record.artifactFileCount &&
    actualInv.fileCount === recordedFiles.length &&
    actualInv.totalBytes === record.artifactTotalBytes &&
    actualInv.bundleDigestSha256 === record.bundleDigestSha256;

  if (!filesMatch || actualInv.fileCount !== recordedFiles.length) {
    const recMap = new Map(recordedFiles.map((f) => [f.relativePath, f]));
    const actMap = new Map(actualInv.entries.map((f) => [f.relativePath, f]));
    const missing = recordedFiles.filter((f) => !actMap.has(f.relativePath)).map((f) => f.relativePath);
    const extra = actualInv.entries.filter((f) => !recMap.has(f.relativePath)).map((f) => f.relativePath);
    const changed = actualInv.entries
      .filter((f) => {
        const r = recMap.get(f.relativePath);
        return r && (r.bytes !== f.bytes || r.sha256 !== f.sha256);
      })
      .map((f) => f.relativePath);
    filesMatch = false;
    fileDiffDetail = `digestMatch=${actualInv.bundleDigestSha256 === record.bundleDigestSha256} count=${actualInv.fileCount}/${record.artifactFileCount} missing=${JSON.stringify(missing.slice(0, 5))} extra=${JSON.stringify(extra.slice(0, 5))} changed=${JSON.stringify(changed.slice(0, 5))}`;
  } else {
    for (let i = 0; i < actualInv.entries.length; i += 1) {
      const a = actualInv.entries[i];
      const r = recordedFiles[i];
      if (!r || a.relativePath !== r.relativePath || a.bytes !== r.bytes || a.sha256 !== r.sha256) {
        filesMatch = false;
        fileDiffDetail = `mismatch on ${a.relativePath}: actual=(${a.bytes}B, ${a.sha256}) vs record=(${r?.bytes}B, ${r?.sha256})`;
        break;
      }
    }
  }
  addCheck('final_bundle_files_and_digest_match', filesMatch, fileDiffDetail);

  return {
    ok: failures.length === 0,
    checks,
    failures,
    recordPath,
    actualBundleDigestSha256: actualInv.bundleDigestSha256,
    actualFileCount: actualInv.fileCount,
    actualTotalBytes: actualInv.totalBytes,
  };
}
