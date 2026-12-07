/**
 * FE-003-R1-06 Independent Historical Control (A: FE-002 Frozen + BE-008 vs B: FE-003 + BE-009).
 *
 * Enforces strict dependency & build isolation:
 * - Clones `66b702425a41a7cd64be2f7a09eac131fb845e39` (FE-002 frozen code) into a fresh temp directory.
 * - Runs independent `npm ci` inside the temp clone (NO workspace Junction to parent BE-009 repo).
 * - Verifies `node_modules/@idle-fishing/*` resolves strictly inside the temp clone's `packages/*`.
 * - Runs `sync-be008-runtime.mjs --build` to verify BE-008 runtime provenance (146 files / 73 .mjs).
 * - Runs FE-002 Node suites, builds `web-mobile` & `web-mobile-fe002-dev` in the isolated clone,
 *   runs `verify-fe002-web.mjs` (14/14), `probe-real-ui-player-ops.mjs` (5/5), and build failure closure tests.
 * - Runs the exact unmodified `FE-002-FINAL` original review probe scripts on BOTH A (BE-008) and B (BE-009),
 *   recording both sets separately without mixing statistics.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const fe002FinalEvidence = path.join(repoRoot, 'reports/frontend/FE-002-FINAL/evidence');
const outRootArg = process.argv.find((a) => a.startsWith('--out-root='))?.slice('--out-root='.length);
const outRoot = outRootArg
  ? path.resolve(repoRoot, outRootArg)
  : path.join(repoRoot, 'reports/frontend/FE-003-R1/evidence');
const outA = path.join(outRoot, 'control-A-be008');
const outB = path.join(outRoot, 'control-B-be009');

const FE002_FROZEN_CODE_SHA = '66b702425a41a7cd64be2f7a09eac131fb845e39';
const EXPECTED_BE008_SHA = '90fb179b029bbe3a894118bfe2fd93d53eacec3d';
const EXPECTED_BE009_SHA = '03c64fc6e1057c9cee8c813450d1b43b447384f4';

const PROBE_SCRIPTS = [
  { file: 'retry-equivalent-handle-review.mjs', json: 'retry-equivalent-handle-review.json', gc: false },
  { file: 'retry-rounds-review.mjs', json: 'retry-rounds-review.json', gc: false },
  { file: 'replay-probe-review.mjs', json: 'probe-p1-02-review.json', gc: false },
  { file: 'r5-extra-review.mjs', json: 'r5-extra-review.json', gc: true },
  { file: 'retry-extra-review.mjs', json: 'retry-extra.json', gc: true },
  { file: 'retry-boundaries-review.mjs', json: 'retry-boundaries-review.json', gc: false },
  { file: 'retry-replace-gate-review.mjs', json: 'retry-replace-gate-review.json', gc: false },
];

function runChecked(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024, ...opts });
  if (res.status !== 0) {
    throw new Error(`Command failed (${cmd} ${args.join(' ')}): exit=${res.status}\n${res.stdout}\n${res.stderr}`);
  }
  return res;
}

function runProbes(targetRepo, probeOutDir, label) {
  const probeDir = path.join(probeOutDir, 'probes');
  fs.mkdirSync(probeDir, { recursive: true });
  const summary = {};
  for (const p of PROBE_SCRIPTS) {
    const src = path.join(fe002FinalEvidence, p.file);
    const dst = path.join(probeDir, p.file);
    fs.copyFileSync(src, dst);
    const nodeArgs = p.gc ? ['--expose-gc', dst] : [dst];
    const res = runChecked(process.execPath, nodeArgs, {
      cwd: targetRepo,
      env: { ...process.env, REVIEW_REPO: targetRepo, AUDIT_DIR: probeDir },
    });
    fs.writeFileSync(path.join(probeDir, `${p.file}.log`), `${res.stdout}\n${res.stderr}`, 'utf8');
    const jsonPath = path.join(probeDir, p.json);
    assert.ok(fs.existsSync(jsonPath), `${label} missing probe JSON: ${jsonPath}`);
    summary[p.file] = { exitCode: res.status, jsonFile: path.relative(repoRoot, jsonPath).replace(/\\/g, '/') };
    console.log(`[R1-06 ${label}] PASS ${p.file}`);
  }
  return summary;
}

fs.mkdirSync(outA, { recursive: true });
fs.mkdirSync(outB, { recursive: true });

const report = {
  schema: 'fe003-r1-historical-control-v1',
  executedAtUtc: new Date().toISOString(),
  controlA_FE002_BE008: {},
  controlB_FE003_BE009: {},
};

// ===========================================================================
// PART A: Independent Clone of FE-002 Frozen (66b70242) + BE-008 (90fb179b)
// ===========================================================================
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-r1-06-be008-'));
try {
  const cloneA = path.join(scratch, 'fe002-clone');
  execFileSync('git', ['clone', '--quiet', repoRoot, cloneA], { stdio: 'inherit' });
  execFileSync('git', ['-C', cloneA, 'checkout', '--quiet', FE002_FROZEN_CODE_SHA], { stdio: 'inherit' });
  execFileSync('npm', ['ci', '--ignore-scripts', '--silent'], { cwd: cloneA, shell: true, stdio: 'inherit' });

  // Verify zero shared workspace junction to parent BE-009 repo
  const resolvedContracts = fs.realpathSync(path.join(cloneA, 'node_modules/@idle-fishing/contracts'));
  const expectedContractsDir = fs.realpathSync(path.join(cloneA, 'packages/contracts'));
  assert.equal(resolvedContracts, expectedContractsDir, `Dependency leaked outside cloneA: ${resolvedContracts}`);
  const headA = execFileSync('git', ['-C', cloneA, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  assert.equal(headA, FE002_FROZEN_CODE_SHA);
  const be008Ancestor = spawnSync('git', ['-C', cloneA, 'merge-base', '--is-ancestor', EXPECTED_BE008_SHA, headA]);
  assert.equal(be008Ancestor.status, 0);
  const be009InA = spawnSync('git', ['-C', cloneA, 'merge-base', '--is-ancestor', EXPECTED_BE009_SHA, headA]);
  assert.notEqual(be009InA.status, 0, 'FE-002 clone must NOT contain BE-009 commit');

  // Build & sync BE-008 runtime cleanly inside cloneA
  const syncARes = runChecked(process.execPath, [path.join(cloneA, 'apps/game-client/scripts/sync-be008-runtime.mjs'), '--build'], {
    cwd: cloneA,
  });
  fs.writeFileSync(path.join(outA, '01-sync-be008.log'), `${syncARes.stdout}\n${syncARes.stderr}`, 'utf8');
  const provA = JSON.parse(fs.readFileSync(path.join(cloneA, 'apps/game-client/build/fe002-runtime-provenance.json'), 'utf8'));
  assert.equal(provA.backendFrozenSha, EXPECTED_BE008_SHA);
  assert.equal(provA.syncedFileCount, 146);
  assert.equal(provA.mjsModuleCount, 73);
  fs.copyFileSync(
    path.join(cloneA, 'apps/game-client/build/fe002-runtime-provenance.json'),
    path.join(outA, 'fe002-runtime-provenance.json')
  );

  // Build isolated Cocos web-mobile & web-mobile-fe002-dev in cloneA (for R2/R3/R4 & Chrome mouse ops)
  const cleanEnv = { ...process.env };
  delete cleanEnv.ELECTRON_RUN_AS_NODE;
  const buildWebA = runChecked(process.execPath, [path.join(cloneA, 'apps/game-client/scripts/build-cocos.mjs'), 'web-mobile'], {
    cwd: cloneA,
    env: cleanEnv,
  });
  fs.writeFileSync(path.join(outA, '02-build-web-mobile.log'), `${buildWebA.stdout}\n${buildWebA.stderr}`, 'utf8');
  const buildDevA = runChecked(process.execPath, [path.join(cloneA, 'apps/game-client/scripts/build-cocos.mjs'), 'web-mobile-fe002-dev'], {
    cwd: cloneA,
    env: cleanEnv,
  });
  fs.writeFileSync(path.join(outA, '03-build-fe002-dev.log'), `${buildDevA.stdout}\n${buildDevA.stderr}`, 'utf8');

  // Run FE-002 Node suites in cloneA (fe-000..fe-002-r5)
  const nodeSuitesA = [
    ['fe-000', 'tests/frontend/fe-000/run-node-tests.mjs'],
    ['fe-001', 'tests/frontend/fe-001/run-fe001-tests.mjs'],
    ['fe-002', 'tests/frontend/fe-002/run-fe002-tests.mjs'],
    ['fe-002-r1', 'tests/frontend/fe-002-r1/run-fe002-r1-tests.mjs'],
    ['fe-002-r2', 'tests/frontend/fe-002-r2/run-fe002-r2-tests.mjs'],
    ['fe-002-r3', 'tests/frontend/fe-002-r3/run-fe002-r3-tests.mjs'],
    ['fe-002-r4', 'tests/frontend/fe-002-r4/run-fe002-r4-tests.mjs'],
    ['fe-002-r5', 'tests/frontend/fe-002-r5/run-fe002-r5-tests.mjs'],
  ];
  const nodeResultsA = {};
  for (const [k, rel] of nodeSuitesA) {
    const r = spawnSync(process.execPath, [path.join(cloneA, rel)], {
      cwd: cloneA,
      encoding: 'utf8',
      maxBuffer: 50 * 1024 * 1024,
    });
    const combined = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
    fs.writeFileSync(path.join(outA, `node-${k}.log`), combined, 'utf8');
    if (r.status === 0) {
      nodeResultsA[k] = { status: 'PASS' };
      console.log(`[R1-06 A-BE008] Node ${k} PASS`);
      continue;
    }
    if (
      k === 'fe-002-r2' &&
      combined.includes('Precondition missing for NEW-06-02') &&
      /pass\s+5\b/.test(combined) &&
      /fail\s+1\b/.test(combined)
    ) {
      nodeResultsA[k] = {
        status: 'PARTIAL_PRECONDITION_MISSING',
        passed: 5,
        failed: 1,
        reason: 'External archived 1d7e7e8 build directory E:\\idle-fishing-review-output\\FE-002-R1\\candidate\\apps\\game-client\\build does not exist on host',
      };
      console.warn(`[R1-06 A-BE008] Node ${k} PARTIAL (5/6 pass; NEW-06-02 missing external host archive)`);
      continue;
    }
    throw new Error(`Command failed (node ${rel}): exit=${r.status}\n${combined}`);
  }

  // Run Chrome FE-002 E2E (14/14) & real mouse ops in cloneA
  const web14A = runChecked(process.execPath, [path.join(cloneA, 'tests/frontend/fe-002/verify-fe002-web.mjs')], { cwd: cloneA });
  fs.writeFileSync(path.join(outA, '04-verify-fe002-web.log'), `${web14A.stdout}\n${web14A.stderr}`, 'utf8');
  const mouseA = runChecked(process.execPath, [path.join(cloneA, 'tests/frontend/fe-002-r1/probe-real-ui-player-ops.mjs')], { cwd: cloneA });
  fs.writeFileSync(path.join(outA, '05-probe-real-ui-player-ops.log'), `${mouseA.stdout}\n${mouseA.stderr}`, 'utf8');

  // Run all 7 original FE-002-FINAL review probes against cloneA (BE-008)
  const probesA = runProbes(cloneA, outA, 'A-BE008');

  report.controlA_FE002_BE008 = {
    codeSha: headA,
    be008Sha: EXPECTED_BE008_SHA,
    resolvedContractsPath: resolvedContracts,
    containsBe009: false,
    runtimeProvenance: {
      syncedFileCount: provA.syncedFileCount,
      mjsModuleCount: provA.mjsModuleCount,
      combinedManifestSha256: provA.combinedManifestSha256,
      contractsDistIndexDtsSha256: provA.contractsDistIndexDtsSha256,
    },
    nodeSuites: nodeResultsA,
    chromeFe002Web14: 'PASS',
    chromeRealMouseOps: 'PASS',
    originalProbes: probesA,
  };
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}

// ===========================================================================
// PART B: FE-003 Candidate (dev/fe-003) + BE-009 (03c64fc6)
// ===========================================================================
{
  const resolvedContractsB = fs.realpathSync(path.join(repoRoot, 'node_modules/@idle-fishing/contracts'));
  const expectedContractsB = fs.realpathSync(path.join(repoRoot, 'packages/contracts'));
  assert.equal(resolvedContractsB, expectedContractsB);

  const headB = execFileSync('git', ['-C', repoRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const provBPath = path.join(repoRoot, 'apps/game-client/build/fe003-runtime-provenance.json');
  const provB = JSON.parse(fs.readFileSync(provBPath, 'utf8'));
  assert.equal(provB.backendFrozenSha, EXPECTED_BE009_SHA);
  assert.equal(provB.syncedFileCount, 160);
  assert.equal(provB.mjsModuleCount, 80);

  // Ensure fe-002 compiled tests exist in repoRoot on BE-009 runtime before running probes
  runChecked(process.execPath, [path.join(repoRoot, 'tests/frontend/fe-002/run-fe002-tests.mjs')], { cwd: repoRoot });

  const probesB = runProbes(repoRoot, outB, 'B-BE009');

  report.controlB_FE003_BE009 = {
    codeSha: headB,
    be009Sha: EXPECTED_BE009_SHA,
    resolvedContractsPath: resolvedContractsB,
    runtimeProvenance: {
      provenanceSource: provB.provenanceSource,
      syncedFileCount: provB.syncedFileCount,
      mjsModuleCount: provB.mjsModuleCount,
      combinedManifestSha256: provB.combinedManifestSha256,
      contractsDistIndexDtsSha256: provB.contractsDistIndexDtsSha256,
    },
    originalProbes: probesB,
  };
}

fs.writeFileSync(path.join(outRoot, 'r1-06-historical-control-report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log('[R1-06] PASS: Independent A (BE-008) vs B (BE-009) control verification complete.');
