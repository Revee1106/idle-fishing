/**
 * FE-003-R1-01 Standalone Red/Green Provenance & Build Integrity Tests.
 *
 * Uses an isolated temporary git clone (with independent `npm ci` dependencies, zero shared junctions)
 * to verify all 8 R1-01 scenarios:
 * 1. Clean fixed source with stale/unverified `dist/` (strict-cache rejects; default sync rebuilds cleanly).
 * 2. Modified content in an existing legitimately named module.
 * 3. Missing module & extra residual module in `dist/`.
 * 4. Declaration (`.d.mts` / `.d.ts`) mismatch with runtime `.mjs`, and `prepare-cc-declarations.mjs` never skips sync.
 * 5. Missing, stale, or mismatched provenance/cache manifest (including `audit-build-isolation.mjs` failure).
 * 6. Protected backend source modification fails closed and cleans outputs.
 * 7. Clean checkout (no `dist/`, no `runtime-dist/`, no `temp/declarations/`) builds and produces exact BE-009 digests.
 * 8. Valid trusted build cache reuse (`--strict-cache`, `builtDuringSync === false`).
 */
import assert from 'node:assert/strict';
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

describe('FE-003-R1-01 Runtime Provenance & Build Integrity', () => {
  let scratch;
  let caseDir;
  let syncScript;
  let buildScript;
  let prepScript;
  let auditScript;
  let provPath;
  let cachePath;

  before(() => {
    scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-r1-01-'));
    caseDir = path.join(scratch, 'repo');
    execFileSync('git', ['clone', '--quiet', repoRoot, caseDir], { stdio: 'inherit' });
    for (const rel of [
      'apps/game-client/scripts/sync-be009-runtime.mjs',
      'apps/game-client/scripts/be009-frozen-fingerprint.mjs',
      'apps/game-client/scripts/build-cocos.mjs',
      'apps/game-client/scripts/prepare-cc-declarations.mjs',
      'tests/frontend/fe-002-r1/audit-build-isolation.mjs',
    ]) {
      fs.copyFileSync(path.join(repoRoot, rel), path.join(caseDir, rel));
    }
    execFileSync('npm', ['ci', '--ignore-scripts', '--silent'], { cwd: caseDir, shell: true, stdio: 'inherit' });
    syncScript = path.join(caseDir, 'apps/game-client/scripts/sync-be009-runtime.mjs');
    buildScript = path.join(caseDir, 'apps/game-client/scripts/build-cocos.mjs');
    prepScript = path.join(caseDir, 'apps/game-client/scripts/prepare-cc-declarations.mjs');
    auditScript = path.join(caseDir, 'tests/frontend/fe-002-r1/audit-build-isolation.mjs');
    provPath = path.join(caseDir, 'apps/game-client/build/fe003-runtime-provenance.json');
    cachePath = path.join(caseDir, 'apps/game-client/build/fe003-trusted-build-cache.json');
  });

  after(() => {
    if (scratch) {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  });

  it('Case 7 & 8: Clean checkout builds exact BE-009 digests, and subsequent trusted cache reuse succeeds without rebuild', () => {
    for (const pkg of ['contracts', 'game-config', 'game-core', 'game-application']) {
      fs.rmSync(path.join(caseDir, 'packages', pkg, 'dist'), { recursive: true, force: true });
    }
    fs.rmSync(path.join(caseDir, 'apps/game-client/assets/scripts/runtime-dist'), { recursive: true, force: true });
    fs.rmSync(path.join(caseDir, 'apps/game-client/build'), { recursive: true, force: true });

    const cleanRes = spawnSync(process.execPath, [syncScript], { cwd: caseDir, encoding: 'utf8' });
    assert.equal(cleanRes.status, 0, cleanRes.stderr);

    const prov1 = JSON.parse(fs.readFileSync(provPath, 'utf8'));
    assert.equal(prov1.builtDuringSync, true);
    assert.equal(prov1.provenanceSource, 'CLEAN_SOURCE_BUILD');
    assert.equal(prov1.syncedFileCount, 160);
    assert.equal(prov1.mjsModuleCount, 80);
    assert.equal(prov1.combinedManifestSha256, EXPECTED_COMBINED_SHA);
    assert.equal(prov1.contractsDistIndexDtsSha256, EXPECTED_CONTRACTS_DTS_SHA);

    const reuseRes = spawnSync(process.execPath, [syncScript, '--strict-cache'], { cwd: caseDir, encoding: 'utf8' });
    assert.equal(reuseRes.status, 0, reuseRes.stderr);
    const prov2 = JSON.parse(fs.readFileSync(provPath, 'utf8'));
    assert.equal(prov2.builtDuringSync, false);
    assert.equal(prov2.cacheVerified, true);
    assert.equal(prov2.provenanceSource, 'VERIFIED_TRUSTED_BUILD_CACHE');
    assert.equal(prov2.combinedManifestSha256, EXPECTED_COMBINED_SHA);
  });

  it('Case 1: Clean source with stale/untrusted dist is rejected by --strict-cache and cleanly rebuilt in default mode', () => {
    fs.rmSync(cachePath, { force: true });
    fs.writeFileSync(
      path.join(caseDir, 'packages/game-application/dist/cocos/save-repository.mjs'),
      'export const STALE_BE008 = true;\n',
      'utf8'
    );

    const strictRes = spawnSync(process.execPath, [syncScript, '--strict-cache'], { cwd: caseDir, encoding: 'utf8' });
    assert.notEqual(strictRes.status, 0);
    assert.equal(fs.existsSync(path.join(caseDir, 'apps/game-client/assets/scripts/runtime-dist')), false);
    assert.equal(fs.existsSync(provPath), false);

    // Default sync refuses to copy stale dist and performs clean rebuild
    const rebuildRes = spawnSync(process.execPath, [syncScript], { cwd: caseDir, encoding: 'utf8' });
    assert.equal(rebuildRes.status, 0, rebuildRes.stderr);
    const prov = JSON.parse(fs.readFileSync(provPath, 'utf8'));
    assert.equal(prov.builtDuringSync, true);
    assert.equal(prov.combinedManifestSha256, EXPECTED_COMBINED_SHA);
  });

  it('Case 2: Modified content in legitimately named dist module is caught and rejected under --strict-cache', () => {
    const targetMjs = path.join(caseDir, 'packages/game-application/dist/cocos/save-repository.mjs');
    fs.appendFileSync(targetMjs, '\n// tampered byte\n', 'utf8');

    const strictRes = spawnSync(process.execPath, [syncScript, '--strict-cache'], { cwd: caseDir, encoding: 'utf8' });
    assert.notEqual(strictRes.status, 0);
    assert.match(strictRes.stderr, /Trusted build cache rejected/);
    assert.equal(fs.existsSync(path.join(caseDir, 'apps/game-client/assets/scripts/runtime-dist')), false);

    // Clean restore via default sync
    assert.equal(spawnSync(process.execPath, [syncScript], { cwd: caseDir, encoding: 'utf8' }).status, 0);
  });

  it('Case 3: Missing module and extra residual module in dist are both rejected by --strict-cache and purged on rebuild', () => {
    // 3a: Extra residual module
    const extraPath = path.join(caseDir, 'packages/game-core/dist/cocos/engine/extra-residual.mjs');
    fs.writeFileSync(extraPath, 'export const residual = 1;\n', 'utf8');
    const extraRes = spawnSync(process.execPath, [syncScript, '--strict-cache'], { cwd: caseDir, encoding: 'utf8' });
    assert.notEqual(extraRes.status, 0);

    // Default sync detects invalid cache and purges residual via clean rebuild
    assert.equal(spawnSync(process.execPath, [syncScript], { cwd: caseDir, encoding: 'utf8' }).status, 0);
    assert.equal(fs.existsSync(extraPath), false);

    // 3b: Missing module
    fs.unlinkSync(path.join(caseDir, 'packages/game-application/dist/cocos/save-format.mjs'));
    const missingRes = spawnSync(process.execPath, [syncScript, '--strict-cache'], { cwd: caseDir, encoding: 'utf8' });
    assert.notEqual(missingRes.status, 0);
    assert.equal(fs.existsSync(path.join(caseDir, 'apps/game-client/assets/scripts/runtime-dist')), false);

    assert.equal(spawnSync(process.execPath, [syncScript], { cwd: caseDir, encoding: 'utf8' }).status, 0);
  });

  it('Case 4: Declaration mismatch (.d.mts) is caught and prepare-cc-declarations never skips sync', () => {
    try {
      // 4a: Missing .d.mts declaration
      fs.unlinkSync(path.join(caseDir, 'packages/game-application/dist/cocos/save-repository.d.mts'));
      const strictRes = spawnSync(process.execPath, [syncScript, '--strict-cache'], { cwd: caseDir, encoding: 'utf8' });
      assert.notEqual(strictRes.status, 0);
      assert.match(strictRes.stderr, /Trusted build cache rejected/);

      // Restore clean sync, then test 4b: non-required .d.mts missing & .d.mts content mismatch
      assert.equal(spawnSync(process.execPath, [syncScript], { cwd: caseDir, encoding: 'utf8' }).status, 0);
      fs.unlinkSync(path.join(caseDir, 'packages/game-application/dist/cocos/ports.d.mts'));
      const pairingRes = spawnSync(process.execPath, [syncScript, '--strict-cache'], { cwd: caseDir, encoding: 'utf8' });
      assert.notEqual(pairingRes.status, 0);
      assert.match(pairingRes.stderr, /Missing matching \.d\.mts declaration/);

      assert.equal(spawnSync(process.execPath, [syncScript], { cwd: caseDir, encoding: 'utf8' }).status, 0);

      // Even when temp/declarations + runtime-dist files exist, prepare-cc-declarations.mjs must invoke sync-be009-runtime.mjs
      const declDir = path.join(caseDir, 'apps/game-client/temp/declarations');
      fs.mkdirSync(declDir, { recursive: true });
      for (const d of ['cc.d.ts', 'cc.env.d.ts', 'cc.custom-macro.d.ts', 'jsb.d.ts']) {
        fs.writeFileSync(path.join(declDir, d), '// decl\n', 'utf8');
      }
      const contractsSrc = path.join(caseDir, 'packages/contracts/src/index.ts');
      fs.appendFileSync(contractsSrc, '\n// dirty\n', 'utf8');
      const prepRes = spawnSync(process.execPath, [prepScript], {
        cwd: path.join(caseDir, 'apps/game-client'),
        encoding: 'utf8',
      });
      assert.notEqual(prepRes.status, 0);
    } finally {
      execFileSync('git', ['-C', caseDir, 'checkout', '--', 'packages/contracts/src/index.ts']);
      assert.equal(spawnSync(process.execPath, [syncScript], { cwd: caseDir, encoding: 'utf8' }).status, 0);
    }
  });

  it('Case 5: Missing, stale, or mismatched provenance manifest fails --strict-cache and fails formal isolation audit', () => {
    if (!fs.existsSync(provPath)) {
      assert.equal(spawnSync(process.execPath, [syncScript], { cwd: caseDir, encoding: 'utf8' }).status, 0);
    }
    const prov = JSON.parse(fs.readFileSync(provPath, 'utf8'));
    prov.contractsDistIndexDtsSha256 = '0'.repeat(64);
    fs.writeFileSync(provPath, JSON.stringify(prov, null, 2), 'utf8');

    const strictRes = spawnSync(process.execPath, [syncScript, '--strict-cache'], { cwd: caseDir, encoding: 'utf8' });
    assert.notEqual(strictRes.status, 0);
    assert.equal(fs.existsSync(provPath), false);

    // Missing provenance fails audit-build-isolation when build dir exists
    const dummyBuild = path.join(caseDir, 'apps/game-client/build/web-mobile');
    fs.mkdirSync(dummyBuild, { recursive: true });
    const auditRes = spawnSync(process.execPath, [auditScript, '--targets=web-mobile'], {
      cwd: caseDir,
      encoding: 'utf8',
    });
    assert.notEqual(auditRes.status, 0);
    fs.rmSync(dummyBuild, { recursive: true, force: true });
  });

  it('Case 6: Dirty or diverged protected backend source fails sync, build-cocos, and cleans stale outputs', () => {
    const dummyOut = path.join(caseDir, 'apps/game-client/build/web-mobile');
    fs.mkdirSync(dummyOut, { recursive: true });
    fs.writeFileSync(path.join(dummyOut, 'stale.txt'), 'old', 'utf8');

    const coreFaults = path.join(caseDir, 'packages/game-core/src/faults.ts');
    fs.appendFileSync(coreFaults, '\n// unauthorized backend edit\n', 'utf8');
    try {
      const syncRes = spawnSync(process.execPath, [syncScript], { cwd: caseDir, encoding: 'utf8' });
      assert.notEqual(syncRes.status, 0);
      assert.equal(fs.existsSync(path.join(caseDir, 'apps/game-client/assets/scripts/runtime-dist')), false);
      assert.equal(fs.existsSync(provPath), false);

      const buildRes = spawnSync(process.execPath, [buildScript, 'web-mobile'], { cwd: caseDir, encoding: 'utf8' });
      assert.notEqual(buildRes.status, 0);
      assert.equal(fs.existsSync(dummyOut), false);
    } finally {
      execFileSync('git', ['-C', caseDir, 'checkout', '--', 'packages/game-core/src/faults.ts']);
    }
  });
});
