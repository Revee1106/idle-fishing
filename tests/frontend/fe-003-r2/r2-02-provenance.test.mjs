/**
 * FE-003-R2-02 Closed-Loop Runtime Provenance & Frozen Fingerprint Verifier.
 *
 * Exercises an isolated temporary git clone with independent `npm ci` (zero shared workspace junctions)
 * across all 6 mandatory R2-02 scenarios:
 * 1. Tamper legitimately named `.mjs` + recompute matching entry & `allDistManifestSha256` in trusted build cache.
 * 2. Simultaneously forge BOTH trusted cache AND provenance manifest (and runtime-dist copy) to self-consistent tampered hashes.
 * 3. Tamper declaration file (`.d.ts` / `.d.mts`) + jointly update cache & provenance digests.
 * 4. Alter build input (`tsconfig.base.json` / script) while keeping old cache & provenance claiming valid self-reported hashes.
 * 5. Clean build (`--build`) & legitimate trusted cache reuse (`--strict-cache`) & isolation audit pass with exact BE-009 fingerprint & toolchain metadata.
 * 6. Invalid/corrupt cache rejected cleanly with fail-closed cleanup (including failure output cleanup).
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');

const EXPECTED_COMBINED_SHA = '3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9';
const EXPECTED_CONTRACTS_DTS_SHA = 'cfa162f62ee73fe429cb97a256ccf1b9c38a73dc08140822ef54c39abc928781';

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}
function sha256Text(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function recomputeCacheAndProvenance(caseDir, { updateRuntimeDist = false } = {}) {
  const cachePath = path.join(caseDir, 'apps/game-client/build/fe003-trusted-build-cache.json');
  const provPath = path.join(caseDir, 'apps/game-client/build/fe003-runtime-provenance.json');
  const cache = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
  const prov = fs.existsSync(provPath) ? JSON.parse(fs.readFileSync(provPath, 'utf8')) : null;

  const pkgDistEntries = [];
  for (const pkg of ['contracts', 'game-config', 'game-core', 'game-application']) {
    const distDir = path.join(caseDir, 'packages', pkg, 'dist');
    const walk = (d) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, e.name);
        if (e.isDirectory()) walk(full);
        else {
          const buf = fs.readFileSync(full);
          const rel = path.relative(path.join(caseDir, 'packages', pkg, 'dist'), full).replace(/\\/g, '/');
          pkgDistEntries.push({
            relativePath: `packages/${pkg}/dist/${rel}`,
            bytes: buf.length,
            sha256: sha256Buffer(buf),
          });
        }
      }
    };
    if (fs.existsSync(distDir)) walk(distDir);
  }
  pkgDistEntries.sort((a, b) => (a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0));
  const allDistManifestSha256 = sha256Text(pkgDistEntries.map((e) => `${e.sha256}  ${e.relativePath}`).join('\n') + '\n');
  const contractsDtsSha = sha256Buffer(fs.readFileSync(path.join(caseDir, 'packages/contracts/dist/index.d.ts')));

  cache.allDistFiles = pkgDistEntries;
  cache.allDistManifestSha256 = allDistManifestSha256;
  cache.contractsDistIndexDtsSha256 = contractsDtsSha;
  fs.writeFileSync(cachePath, JSON.stringify(cache, null, 2) + '\n', 'utf8');

  if (updateRuntimeDist) {
    for (const pkg of ['game-config', 'game-core', 'game-application']) {
      const srcCocos = path.join(caseDir, 'packages', pkg, 'dist/cocos');
      const dstCocos = path.join(caseDir, 'apps/game-client/assets/scripts/runtime-dist', pkg, 'dist/cocos');
      const walkCopy = (sd, dd) => {
        for (const e of fs.readdirSync(sd, { withFileTypes: true })) {
          const s = path.join(sd, e.name);
          const d = path.join(dd, e.name);
          if (e.isDirectory()) {
            if (pkg === 'game-core' && (e.name === 'spike' || e.name === 'acceptance')) continue;
            fs.mkdirSync(d, { recursive: true });
            walkCopy(s, d);
          } else if (fs.existsSync(dd)) {
            fs.copyFileSync(s, d);
          }
        }
      };
      walkCopy(srcCocos, dstCocos);
    }
  }

  if (prov) {
    const rtRoot = path.join(caseDir, 'apps/game-client/assets/scripts/runtime-dist');
    const rtFiles = [];
    const walkRt = (d) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, e.name);
        if (e.isDirectory()) walkRt(full);
        else if (!e.name.endsWith('.meta')) {
          const rel = path.relative(rtRoot, full).replace(/\\/g, '/');
          const buf = fs.readFileSync(full);
          rtFiles.push({ relativePath: rel, bytes: buf.length, sha256: sha256Buffer(buf) });
        }
      }
    };
    if (fs.existsSync(rtRoot)) walkRt(rtRoot);
    rtFiles.sort((a, b) => (a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0));
    const combinedManifestSha256 = sha256Text(rtFiles.map((f) => `${f.sha256}  ${f.relativePath}`).join('\n') + '\n');
    prov.trustedCacheManifestSha256 = allDistManifestSha256;
    prov.contractsDistIndexDtsSha256 = contractsDtsSha;
    prov.combinedManifestSha256 = combinedManifestSha256;
    prov.artifacts = rtFiles.map((f) => ({ workspace: f.relativePath.split('/')[0], ...f }));
    fs.writeFileSync(provPath, JSON.stringify(prov, null, 2) + '\n', 'utf8');
  }
}

describe('FE-003-R2-02 Closed-Loop Runtime Provenance & Frozen Fingerprint', () => {
  let scratch;
  let caseDir;
  let syncScript;
  let buildScript;
  let auditScript;
  let provPath;
  let cachePath;

  before(() => {
    scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-r2-02-'));
    caseDir = path.join(scratch, 'repo');
    execFileSync('git', ['clone', '--quiet', repoRoot, caseDir], { stdio: 'inherit' });
    for (const rel of [
      'apps/game-client/scripts/sync-be009-runtime.mjs',
      'apps/game-client/scripts/build-cocos.mjs',
      'apps/game-client/scripts/prepare-cc-declarations.mjs',
      'apps/game-client/scripts/be009-frozen-fingerprint.mjs',
      'tests/frontend/fe-002-r1/audit-build-isolation.mjs',
    ]) {
      const src = path.join(repoRoot, rel);
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(caseDir, rel));
      }
    }
    execFileSync('npm', ['ci', '--ignore-scripts', '--silent'], { cwd: caseDir, shell: true, stdio: 'inherit' });
    syncScript = path.join(caseDir, 'apps/game-client/scripts/sync-be009-runtime.mjs');
    buildScript = path.join(caseDir, 'apps/game-client/scripts/build-cocos.mjs');
    auditScript = path.join(caseDir, 'tests/frontend/fe-002-r1/audit-build-isolation.mjs');
    provPath = path.join(caseDir, 'apps/game-client/build/fe003-runtime-provenance.json');
    cachePath = path.join(caseDir, 'apps/game-client/build/fe003-trusted-build-cache.json');
  });

  after(() => {
    if (scratch) {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  });

  function setupCleanSeededSync() {
    assert.equal(spawnSync(process.execPath, [syncScript, '--build'], { cwd: caseDir, encoding: 'utf8' }).status, 0);
  }

  function setupFormalDummyBundle(target = 'web-mobile') {
    const dir = path.join(caseDir, 'apps/game-client/build', target);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'assets/main'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'src/settings.json'),
      JSON.stringify({ launch: { launchScene: 'db://assets/scenes/MainGame.scene' } }),
      'utf8'
    );
    fs.writeFileSync(
      path.join(dir, 'assets/main/config.json'),
      JSON.stringify({ name: 'main', scenes: [{ url: 'db://assets/scenes/MainGame.scene' }] }),
      'utf8'
    );
    fs.writeFileSync(
      path.join(dir, 'assets/main/index.js'),
      [
        'FormalGameBootEntry',
        'assembleProductionApplication',
        'createProductionFishingEngine',
        'createPersistentGameApplication',
        'ThreeSlotSaveRepository',
        'createWebSaveDomainLock',
        'WebIndexedDbFilePort',
        'WeChatFsFilePort',
        'RuntimeIdentityProvider',
        'FormalAppController',
        'MainGameShellView',
        '__FORMAL_GAME_STATUS__',
      ].join(' '),
      'utf8'
    );
    return dir;
  }

  it('Scenario 5: Clean --build and legitimate trusted cache reuse pass with exact BE-009 fingerprint & toolchain metadata', () => {
    setupCleanSeededSync();
    const prov1 = JSON.parse(fs.readFileSync(provPath, 'utf8'));
    assert.equal(prov1.syncedFileCount, 160);
    assert.equal(prov1.mjsModuleCount, 80);
    assert.equal(prov1.combinedManifestSha256, EXPECTED_COMBINED_SHA);
    assert.equal(prov1.contractsDistIndexDtsSha256, EXPECTED_CONTRACTS_DTS_SHA);
    assert.ok(prov1.versions?.node);
    assert.ok(prov1.versions?.typescript);

    const reuse = spawnSync(process.execPath, [syncScript, '--strict-cache'], { cwd: caseDir, encoding: 'utf8' });
    assert.equal(reuse.status, 0, reuse.stderr);
    const prov2 = JSON.parse(fs.readFileSync(provPath, 'utf8'));
    assert.equal(prov2.builtDuringSync, false);
    assert.equal(prov2.combinedManifestSha256, EXPECTED_COMBINED_SHA);
  });

  it('Scenario 1: Tampered .mjs with recomputed cache entry & allDistManifestSha256 MUST fail closed', () => {
    setupCleanSeededSync();
    const target = path.join(caseDir, 'packages/game-application/dist/cocos/save-repository.mjs');
    fs.appendFileSync(target, '\n// forged dist mjs without changing packages src\n', 'utf8');
    recomputeCacheAndProvenance(caseDir, { updateRuntimeDist: false });

    const res = spawnSync(process.execPath, [syncScript, '--strict-cache'], { cwd: caseDir, encoding: 'utf8' });
    assert.notEqual(res.status, 0, 'Self-recomputed forged cache must be rejected against independent BE-009 fingerprint');
    assert.equal(fs.existsSync(path.join(caseDir, 'apps/game-client/assets/scripts/runtime-dist')), false);
    assert.equal(fs.existsSync(provPath), false);
    assert.equal(fs.existsSync(cachePath), false);
  });

  it('Scenario 2: Jointly forged cache + provenance + runtime-dist MUST fail both sync --strict-cache and audit-build-isolation', () => {
    setupCleanSeededSync();
    setupFormalDummyBundle('web-mobile');
    const target = path.join(caseDir, 'packages/game-application/dist/cocos/save-repository.mjs');
    fs.appendFileSync(target, '\n// jointly forged mjs + cache + provenance\n', 'utf8');
    recomputeCacheAndProvenance(caseDir, { updateRuntimeDist: true });

    const auditRes = spawnSync(process.execPath, [auditScript, '--targets=web-mobile'], {
      cwd: caseDir,
      encoding: 'utf8',
    });
    assert.notEqual(
      auditRes.status,
      0,
      'audit-build-isolation must reject jointly forged provenance + cache + runtime-dist against frozen BE-009 fingerprint'
    );

    const strictRes = spawnSync(process.execPath, [syncScript, '--strict-cache'], { cwd: caseDir, encoding: 'utf8' });
    assert.notEqual(
      strictRes.status,
      0,
      'sync --strict-cache must reject jointly forged cache + provenance against frozen BE-009 fingerprint'
    );
    fs.rmSync(path.join(caseDir, 'apps/game-client/build/web-mobile'), { recursive: true, force: true });
  });

  it('Scenario 3: Tampered declaration (.d.ts / .d.mts) with jointly updated cache & provenance MUST fail closed', () => {
    setupCleanSeededSync();
    setupFormalDummyBundle('web-mobile');
    const dtsPath = path.join(caseDir, 'packages/contracts/dist/index.d.ts');
    fs.appendFileSync(dtsPath, '\n// forged contracts declaration\n', 'utf8');
    recomputeCacheAndProvenance(caseDir, { updateRuntimeDist: true });

    const auditRes = spawnSync(process.execPath, [auditScript, '--targets=web-mobile'], {
      cwd: caseDir,
      encoding: 'utf8',
    });
    assert.notEqual(auditRes.status, 0, 'audit-build-isolation must reject tampered contracts/dist/index.d.ts even if cache+prov updated');

    const strictRes = spawnSync(process.execPath, [syncScript, '--strict-cache'], { cwd: caseDir, encoding: 'utf8' });
    assert.notEqual(strictRes.status, 0, 'sync --strict-cache must reject tampered contracts/dist/index.d.ts');
    fs.rmSync(path.join(caseDir, 'apps/game-client/build/web-mobile'), { recursive: true, force: true });
  });

  it('Scenario 4: Build input changed while old provenance & cache still self-report valid MUST fail audit-build-isolation & sync', () => {
    setupCleanSeededSync();
    setupFormalDummyBundle('web-mobile');
    const tsconfigBase = path.join(caseDir, 'tsconfig.base.json');
    const original = fs.readFileSync(tsconfigBase, 'utf8');
    try {
      // Mutate compiler input file cleanly while leaving cache + provenance untouched claiming old inputDigestSha256
      fs.writeFileSync(tsconfigBase, original.replace('"strict": true', '"strict": true /* mutated-input */'), 'utf8');
      const strictRes = spawnSync(process.execPath, [syncScript, '--strict-cache'], { cwd: caseDir, encoding: 'utf8' });
      assert.notEqual(strictRes.status, 0);
      // Restore sync outputs first, keep modified tsconfig.base.json check in audit via independent input check
    } finally {
      fs.writeFileSync(tsconfigBase, original, 'utf8');
    }

    // Re-seed valid sync, then edit tsconfig.base.json and immediately invoke audit-build-isolation (keeping old cache+prov untouched)
    setupCleanSeededSync();
    setupFormalDummyBundle('web-mobile');
    try {
      fs.writeFileSync(tsconfigBase, original.replace('"strict": true', '"strict": true /* audit-check */'), 'utf8');
      const auditRes = spawnSync(process.execPath, [auditScript, '--targets=web-mobile'], {
        cwd: caseDir,
        encoding: 'utf8',
      });
      assert.notEqual(
        auditRes.status,
        0,
        'audit-build-isolation must independently recompute inputDigestSha256 from disk and reject stale self-reported manifests'
      );
    } finally {
      fs.writeFileSync(tsconfigBase, original, 'utf8');
      fs.rmSync(path.join(caseDir, 'apps/game-client/build/web-mobile'), { recursive: true, force: true });
    }
  });

  it('Scenario 6: Corrupt/invalid cache falls back to clean rebuild in default mode and cleans up on build failure', () => {
    setupCleanSeededSync();
    fs.writeFileSync(cachePath, '{"broken":true}\n', 'utf8');
    const defaultRes = spawnSync(process.execPath, [syncScript], { cwd: caseDir, encoding: 'utf8' });
    assert.equal(defaultRes.status, 0, defaultRes.stderr);
    const prov = JSON.parse(fs.readFileSync(provPath, 'utf8'));
    assert.equal(prov.builtDuringSync, true);
    assert.equal(prov.combinedManifestSha256, EXPECTED_COMBINED_SHA);

    // Dirty backend failure cleans runtime-dist, provenance, cache, and build output
    const dummyOut = setupFormalDummyBundle('web-mobile');
    const coreFaults = path.join(caseDir, 'packages/game-core/src/faults.ts');
    fs.appendFileSync(coreFaults, '\n// fail-closed check\n', 'utf8');
    try {
      const buildRes = spawnSync(process.execPath, [buildScript, 'web-mobile'], { cwd: caseDir, encoding: 'utf8' });
      assert.notEqual(buildRes.status, 0);
      assert.equal(fs.existsSync(dummyOut), false);
      assert.equal(fs.existsSync(path.join(caseDir, 'apps/game-client/assets/scripts/runtime-dist')), false);
      assert.equal(fs.existsSync(provPath), false);
      assert.equal(fs.existsSync(cachePath), false);
    } finally {
      execFileSync('git', ['-C', caseDir, 'checkout', '--', 'packages/game-core/src/faults.ts']);
    }
  });
});
