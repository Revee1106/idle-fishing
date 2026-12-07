/**
 * Authoritative, independent frozen BE-009 runtime fingerprint and shared verification primitives.
 *
 * Used by BOTH `sync-be009-runtime.mjs` and `audit-build-isolation.mjs` so that neither build sync nor
 * isolation audit ever trusts self-reported cache/provenance digests as the sole source of truth.
 *
 * If a legitimately supported Node/TypeScript toolchain ever produces non-byte-identical output
 * against the frozen BE-009 baseline, operators MUST escalate to the design authority rather than
 * silently mutating these frozen reference hashes or accepting arbitrary digests.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

export const EXPECTED_BE009_SHA = '03c64fc6e1057c9cee8c813450d1b43b447384f4';
export const COCOS_VERSION = '3.8.8';

export const FROZEN_BE009_RUNTIME_FINGERPRINT = Object.freeze({
  schema: 'fe003-frozen-be009-fingerprint-v1',
  backendBaseline: 'BE-009',
  backendFrozenSha: EXPECTED_BE009_SHA,
  expectedSyncedFileCount: 160,
  expectedMjsModuleCount: 80,
  expectedDmtsDeclarationCount: 80,
  expectedCombinedManifestSha256: '3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9',
  expectedContractsDistIndexDtsSha256: 'cfa162f62ee73fe429cb97a256ccf1b9c38a73dc08140822ef54c39abc928781',
  expectedTypeScriptVersion: '5.9.3',
  cocosCreatorVersion: COCOS_VERSION,
});

export const PROTECTED_BE009_PATHS = Object.freeze([
  'packages/',
  'docs/',
  'config/',
  'package.json',
  'package-lock.json',
  'tsconfig.base.json',
  'tsconfig.test.json',
  'tsconfig.cocos-consumer.json',
  'tests/backend/',
]);

export const BE009_PACKAGE_NAMES = Object.freeze([
  'contracts',
  'game-config',
  'game-core',
  'game-application',
]);

export const BE009_RUNTIME_WORKSPACES = Object.freeze([
  { name: 'game-config', excludePrefixes: [] },
  { name: 'game-core', excludePrefixes: ['spike/', 'acceptance/'] },
  { name: 'game-application', excludePrefixes: [] },
]);

export function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function sha256Text(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

export function walkRelativeFiles(dir, base = dir, ignoreDirs = []) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (ignoreDirs.includes(entry.name)) continue;
      out.push(...walkRelativeFiles(full, base, ignoreDirs));
    } else {
      out.push(path.relative(base, full).replace(/\\/g, '/'));
    }
  }
  return out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export function verifyBe009GitProvenance(repoRoot) {
  if (!fs.existsSync(path.join(repoRoot, '.git'))) {
    return { ok: false, reason: `${repoRoot} is not a git repository` };
  }
  let headSha;
  let verifiedBe009Sha;
  try {
    headSha = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    verifiedBe009Sha = execFileSync('git', ['rev-parse', `${EXPECTED_BE009_SHA}^{commit}`], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch (err) {
    return { ok: false, reason: `Unable to resolve HEAD or BE-009 commit: ${err.message}` };
  }

  const ancestorCheck = spawnSync('git', ['merge-base', '--is-ancestor', verifiedBe009Sha, headSha], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  if (ancestorCheck.status !== 0) {
    return { ok: false, reason: `Fixed BE-009 commit ${verifiedBe009Sha} is NOT an ancestor of HEAD (${headSha})` };
  }

  const diffCheck = spawnSync(
    'git',
    ['diff', '--name-only', verifiedBe009Sha, 'HEAD', '--', ...PROTECTED_BE009_PATHS],
    { cwd: repoRoot, encoding: 'utf8' }
  );
  if (diffCheck.status !== 0 || diffCheck.stdout.trim().length > 0) {
    return { ok: false, reason: `Protected BE-009 paths differ from frozen baseline: ${diffCheck.stdout || diffCheck.stderr}` };
  }

  const dirtyCheck = spawnSync(
    'git',
    ['status', '--porcelain', '--untracked-files=all', '--', ...PROTECTED_BE009_PATHS],
    { cwd: repoRoot, encoding: 'utf8' }
  );
  if (dirtyCheck.status !== 0 || dirtyCheck.stdout.trim().length > 0) {
    return { ok: false, reason: `Uncommitted changes in protected BE-009 paths: ${dirtyCheck.stdout || dirtyCheck.stderr}` };
  }

  return { ok: true, headSha, verifiedBe009Sha };
}

export function getActualToolchainMetadata(repoRoot) {
  let tsVersion = 'unknown';
  try {
    const tsPkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'node_modules/typescript/package.json'), 'utf8'));
    tsVersion = String(tsPkg.version || 'unknown');
  } catch {
    tsVersion = 'unknown';
  }

  let tsLockVersion = 'unknown';
  try {
    const lock = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package-lock.json'), 'utf8'));
    tsLockVersion = String(lock?.packages?.['node_modules/typescript']?.version || 'unknown');
  } catch {
    tsLockVersion = 'unknown';
  }

  const tscPath = path.join(repoRoot, 'node_modules/typescript/lib/tsc.js');
  const typescriptCompilerSha256 = fs.existsSync(tscPath) ? sha256Buffer(fs.readFileSync(tscPath)) : null;

  const tsconfigHashes = {};
  for (const rel of ['tsconfig.base.json', 'tsconfig.test.json', 'tsconfig.cocos-consumer.json']) {
    const p = path.join(repoRoot, rel);
    tsconfigHashes[rel] = fs.existsSync(p) ? sha256Buffer(fs.readFileSync(p)) : null;
  }

  return {
    node: process.version,
    v8: process.versions.v8,
    platform: process.platform,
    arch: process.arch,
    typescript: tsVersion,
    typescriptLockResolved: tsLockVersion,
    typescriptCompilerSha256,
    cocosCreator: COCOS_VERSION,
    tsconfigHashes,
  };
}

export function computeBe009InputDigest(repoRoot, verifiedBe009Sha, toolchain) {
  const inputFiles = [
    'package.json',
    'package-lock.json',
    'tsconfig.base.json',
    'tsconfig.test.json',
    'tsconfig.cocos-consumer.json',
    'apps/game-client/scripts/sync-be009-runtime.mjs',
    'apps/game-client/scripts/be009-frozen-fingerprint.mjs',
  ];
  for (const pkg of BE009_PACKAGE_NAMES) {
    const pkgRoot = path.join(repoRoot, 'packages', pkg);
    const rels = walkRelativeFiles(pkgRoot, pkgRoot, ['dist', 'node_modules', '.git']);
    for (const rel of rels) {
      inputFiles.push(`packages/${pkg}/${rel}`);
    }
  }
  inputFiles.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const lines = [
    `be009=${verifiedBe009Sha}`,
    `node=${toolchain.node}`,
    `ts=${toolchain.typescript}`,
    `tscSha256=${toolchain.typescriptCompilerSha256 ?? 'missing'}`,
    `cocos=${toolchain.cocosCreator}`,
  ];
  for (const rel of inputFiles) {
    const full = path.join(repoRoot, rel);
    if (!fs.existsSync(full)) {
      return { ok: false, missingInput: rel, inputFileCount: inputFiles.length, inputDigestSha256: null };
    }
    lines.push(`${sha256Buffer(fs.readFileSync(full))}  ${rel}`);
  }
  return {
    ok: true,
    inputFileCount: inputFiles.length,
    inputDigestSha256: sha256Text(lines.join('\n') + '\n'),
  };
}

export function collectAllPackageDistInventory(repoRoot) {
  const entries = [];
  for (const pkg of BE009_PACKAGE_NAMES) {
    const distDir = path.join(repoRoot, 'packages', pkg, 'dist');
    if (!fs.existsSync(distDir)) continue;
    for (const rel of walkRelativeFiles(distDir, distDir)) {
      const full = path.join(distDir, rel);
      const buf = fs.readFileSync(full);
      entries.push({
        relativePath: `packages/${pkg}/dist/${rel}`,
        bytes: buf.length,
        sha256: sha256Buffer(buf),
      });
    }
  }
  entries.sort((a, b) => (a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0));
  const manifestText = entries.map((e) => `${e.sha256}  ${e.relativePath}`).join('\n') + '\n';
  return {
    entries,
    manifestSha256: sha256Text(manifestText),
  };
}

export function auditFilteredCocosRuntimeAndDeclarations(repoRoot) {
  const entries = [];
  let mjsCount = 0;
  let dmtsCount = 0;
  const pairingErrors = [];

  for (const ws of BE009_RUNTIME_WORKSPACES) {
    const srcDir = path.join(repoRoot, 'packages', ws.name, 'dist/cocos');
    if (!fs.existsSync(srcDir)) {
      pairingErrors.push(`Missing workspace dist/cocos: ${ws.name}`);
      continue;
    }
    const rels = walkRelativeFiles(srcDir, srcDir);
    const mjsStems = new Set();
    const dmtsStems = new Set();
    for (const rel of rels) {
      if (ws.excludePrefixes.some((p) => rel.startsWith(p))) continue;
      if (rel.endsWith('.mjs')) {
        mjsCount += 1;
        mjsStems.add(rel.slice(0, -4));
      } else if (rel.endsWith('.d.mts')) {
        dmtsCount += 1;
        dmtsStems.add(rel.slice(0, -6));
      } else {
        pairingErrors.push(`Unexpected file in ${ws.name}/dist/cocos: ${rel}`);
      }
      const buf = fs.readFileSync(path.join(srcDir, rel));
      entries.push({
        relativePath: `${ws.name}/dist/cocos/${rel}`,
        bytes: buf.length,
        sha256: sha256Buffer(buf),
      });
    }
    for (const s of mjsStems) {
      if (!dmtsStems.has(s)) pairingErrors.push(`Missing .d.mts for ${ws.name}/dist/cocos/${s}.mjs`);
    }
    for (const s of dmtsStems) {
      if (!mjsStems.has(s)) pairingErrors.push(`Orphan .d.mts without .mjs for ${ws.name}/dist/cocos/${s}.d.mts`);
    }
  }

  entries.sort((a, b) => (a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0));
  const combinedManifestSha256 = sha256Text(entries.map((e) => `${e.sha256}  ${e.relativePath}`).join('\n') + '\n');
  const contractsDtsPath = path.join(repoRoot, 'packages/contracts/dist/index.d.ts');
  const contractsDistIndexDtsSha256 = fs.existsSync(contractsDtsPath)
    ? sha256Buffer(fs.readFileSync(contractsDtsPath))
    : null;

  return {
    entries,
    fileCount: entries.length,
    mjsCount,
    dmtsCount,
    pairingErrors,
    combinedManifestSha256,
    contractsDistIndexDtsSha256,
  };
}

export function verifyAgainstFrozenBe009Fingerprint(metrics, toolchain) {
  const errors = [];
  if (metrics.pairingErrors?.length > 0) {
    errors.push(...metrics.pairingErrors);
  }
  if (metrics.fileCount !== FROZEN_BE009_RUNTIME_FINGERPRINT.expectedSyncedFileCount) {
    errors.push(
      `Synced runtime file count ${metrics.fileCount} !== expected ${FROZEN_BE009_RUNTIME_FINGERPRINT.expectedSyncedFileCount}`
    );
  }
  if (metrics.mjsCount !== FROZEN_BE009_RUNTIME_FINGERPRINT.expectedMjsModuleCount) {
    errors.push(
      `Runtime .mjs module count ${metrics.mjsCount} !== expected ${FROZEN_BE009_RUNTIME_FINGERPRINT.expectedMjsModuleCount}`
    );
  }
  if (metrics.dmtsCount !== FROZEN_BE009_RUNTIME_FINGERPRINT.expectedDmtsDeclarationCount) {
    errors.push(
      `Runtime .d.mts declaration count ${metrics.dmtsCount} !== expected ${FROZEN_BE009_RUNTIME_FINGERPRINT.expectedDmtsDeclarationCount}`
    );
  }
  if (metrics.contractsDistIndexDtsSha256 !== FROZEN_BE009_RUNTIME_FINGERPRINT.expectedContractsDistIndexDtsSha256) {
    errors.push(
      `contracts/dist/index.d.ts SHA-256 ${metrics.contractsDistIndexDtsSha256} !== frozen BE-009 ${FROZEN_BE009_RUNTIME_FINGERPRINT.expectedContractsDistIndexDtsSha256} (node=${toolchain.node}, ts=${toolchain.typescript})`
    );
  }
  if (metrics.combinedManifestSha256 !== FROZEN_BE009_RUNTIME_FINGERPRINT.expectedCombinedManifestSha256) {
    errors.push(
      `Combined runtime manifest SHA-256 ${metrics.combinedManifestSha256} !== frozen BE-009 ${FROZEN_BE009_RUNTIME_FINGERPRINT.expectedCombinedManifestSha256} (node=${toolchain.node}, ts=${toolchain.typescript})`
    );
  }
  return errors;
}

export function verifyRuntimeDistDirectoryParity(repoRoot) {
  const runtimeDistRoot = path.join(repoRoot, 'apps/game-client/assets/scripts/runtime-dist');
  if (!fs.existsSync(runtimeDistRoot)) {
    return { ok: false, errors: ['runtime-dist directory missing'] };
  }
  const actualFiles = walkRelativeFiles(runtimeDistRoot, runtimeDistRoot).filter((f) => !f.endsWith('.meta'));
  const rtEntries = actualFiles.map((rel) => {
    const buf = fs.readFileSync(path.join(runtimeDistRoot, rel));
    return { relativePath: rel, bytes: buf.length, sha256: sha256Buffer(buf) };
  });
  let mjsCount = 0;
  let dmtsCount = 0;
  const mjsStems = new Set();
  const dmtsStems = new Set();
  const errors = [];
  for (const e of rtEntries) {
    if (e.relativePath.endsWith('.mjs')) {
      mjsCount += 1;
      mjsStems.add(e.relativePath.slice(0, -4));
    } else if (e.relativePath.endsWith('.d.mts')) {
      dmtsCount += 1;
      dmtsStems.add(e.relativePath.slice(0, -6));
    } else {
      errors.push(`Unexpected file in runtime-dist: ${e.relativePath}`);
    }
  }
  for (const s of mjsStems) {
    if (!dmtsStems.has(s)) errors.push(`Missing .d.mts in runtime-dist for ${s}.mjs`);
  }
  for (const s of dmtsStems) {
    if (!mjsStems.has(s)) errors.push(`Orphan .d.mts in runtime-dist without ${s}.mjs`);
  }
  const combinedManifestSha256 = sha256Text(rtEntries.map((e) => `${e.sha256}  ${e.relativePath}`).join('\n') + '\n');
  const contractsDtsPath = path.join(repoRoot, 'packages/contracts/dist/index.d.ts');
  const contractsDistIndexDtsSha256 = fs.existsSync(contractsDtsPath)
    ? sha256Buffer(fs.readFileSync(contractsDtsPath))
    : null;

  const pkgFiltered = auditFilteredCocosRuntimeAndDeclarations(repoRoot);
  if (pkgFiltered.entries.length !== rtEntries.length) {
    errors.push(`runtime-dist file count ${rtEntries.length} !== packages/*/dist/cocos filtered count ${pkgFiltered.entries.length}`);
  } else {
    for (let i = 0; i < rtEntries.length; i += 1) {
      if (
        rtEntries[i].relativePath !== pkgFiltered.entries[i].relativePath ||
        rtEntries[i].sha256 !== pkgFiltered.entries[i].sha256 ||
        rtEntries[i].bytes !== pkgFiltered.entries[i].bytes
      ) {
        errors.push(`runtime-dist <-> packages/*/dist parity mismatch on ${rtEntries[i].relativePath}`);
        break;
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    fileCount: rtEntries.length,
    mjsCount,
    dmtsCount,
    combinedManifestSha256,
    contractsDistIndexDtsSha256,
  };
}
