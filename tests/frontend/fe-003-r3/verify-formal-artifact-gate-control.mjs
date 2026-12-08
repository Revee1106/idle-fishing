/**
 * FE-003-R3 Positive & Negative Control against the Real Formal Build Directory
 * (all mutations executed ONLY on an isolated temporary copy, never on `apps/game-client/build/`).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const buildRoot = path.join(repoRoot, 'apps/game-client/build');
const verifyScript = path.join(repoRoot, 'apps/game-client/scripts/verify-build-artifacts.mjs');
const auditScript = path.join(repoRoot, 'tests/frontend/fe-002-r1/audit-build-isolation.mjs');

const outPath = path.join(repoRoot, 'reports/frontend/FE-003-R3/evidence/green/formal-artifact-gate-control.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });

function run(script, args) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });
}

// 1. Positive control on real apps/game-client/build
const gateAllOut = path.join(repoRoot, 'reports/frontend/FE-003-R3/evidence/green/verify-build-artifacts-all6.json');
const posGateRes = run(verifyScript, [`--out=${gateAllOut}`]);

const auditFullOut = path.join(repoRoot, 'reports/frontend/FE-003-R3/evidence/green/audit-isolation-4targets-full.json');
const posAuditFullRes = run(auditScript, [
  '--targets=web-mobile,web-mobile-fe002-dev,wechatgame,web-mobile-fe003-dev',
  '--verify-artifact-provenance',
  `--out=${auditFullOut}`,
]);

const auditStructOut = path.join(repoRoot, 'reports/frontend/FE-003-R3/evidence/green/audit-isolation-4targets-structural.json');
const posAuditStructRes = run(auditScript, [
  '--targets=web-mobile,web-mobile-fe002-dev,wechatgame,web-mobile-fe003-dev',
  `--out=${auditStructOut}`,
]);
const structJson = fs.existsSync(auditStructOut) ? JSON.parse(fs.readFileSync(auditStructOut, 'utf8')) : null;
const fullJson = fs.existsSync(auditFullOut) ? JSON.parse(fs.readFileSync(auditFullOut, 'utf8')) : null;

// 2. Negative control on isolated copy of real formal web-mobile build (OBS-04 B2 + missing record)
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-r3-formal-ctrl-'));
let negB2StructExit = null;
let negB2StructVerified = null;
let negB2GateExit = null;
let negB2FullAuditExit = null;
let negMissingRecordExit = null;
let rewrittenFiles = 0;

try {
  const copyWeb = path.join(tmpRoot, 'web-mobile');
  const copyRecord = path.join(tmpRoot, 'fe003-artifact-provenance-web-mobile.json');
  fs.cpSync(path.join(buildRoot, 'web-mobile'), copyWeb, { recursive: true });
  fs.copyFileSync(path.join(buildRoot, 'fe003-artifact-provenance-web-mobile.json'), copyRecord);

  // Verify pristine copy passes Layer 3 first
  const pristineCopyRes = run(verifyScript, ['--targets=web-mobile', `--repo-root=${repoRoot}`, `--build-root=${tmpRoot}`]);
  assert.equal(pristineCopyRes.status, 0, `Pristine copy control failed: ${pristineCopyRes.stderr}`);

  // Apply OBS-04 B2 mutation on copy only
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (/\.(?:m?js)$/i.test(e.name)) {
        const text = fs.readFileSync(full, 'utf8');
        if (text.includes('save_slot_')) {
          fs.writeFileSync(full, text.replaceAll('save_slot_', 'save_slotX_'), 'utf8');
          rewrittenFiles += 1;
        }
      }
    }
  };
  walk(copyWeb);

  const negB2StructOut = path.join(tmpRoot, 'neg-struct.json');
  const rStruct = run(auditScript, ['--targets=web-mobile', `--build-root=${tmpRoot}`, `--out=${negB2StructOut}`]);
  negB2StructExit = rStruct.status;
  negB2StructVerified = JSON.parse(fs.readFileSync(negB2StructOut, 'utf8')).finalArtifactIntegrityVerified;

  const rGate = run(verifyScript, ['--targets=web-mobile', `--repo-root=${repoRoot}`, `--build-root=${tmpRoot}`]);
  negB2GateExit = rGate.status;

  const rFull = run(auditScript, [
    '--targets=web-mobile',
    `--repo-root=${repoRoot}`,
    `--build-root=${tmpRoot}`,
    '--verify-artifact-provenance',
  ]);
  negB2FullAuditExit = rFull.status;

  // Also test missing record on pristine copy
  const copyRootNoRec = path.join(tmpRoot, 'no-rec');
  fs.mkdirSync(copyRootNoRec, { recursive: true });
  fs.cpSync(path.join(buildRoot, 'web-mobile'), path.join(copyRootNoRec, 'web-mobile'), { recursive: true });
  const rNoRec = run(verifyScript, ['--targets=web-mobile', `--repo-root=${repoRoot}`, `--build-root=${copyRootNoRec}`]);
  negMissingRecordExit = rNoRec.status;
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}

const checks = {
  positive_verify_all6_targets_pass: posGateRes.status === 0,
  positive_audit_full_provenance_pass: posAuditFullRes.status === 0 && fullJson?.finalArtifactIntegrityVerified === true,
  positive_audit_structural_only_declares_false:
    posAuditStructRes.status === 0 && structJson?.finalArtifactIntegrityVerified === false,
  negative_b2_structural_only_passes_with_verified_false:
    rewrittenFiles > 0 && negB2StructExit === 0 && negB2StructVerified === false,
  negative_b2_layer3_gate_rejects: negB2GateExit !== 0,
  negative_b2_full_audit_rejects: negB2FullAuditExit !== 0,
  negative_missing_record_rejects: negMissingRecordExit !== 0,
};

const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k);
const result = {
  schema: 'fe003-r3-formal-artifact-gate-control-v1',
  executedAtUtc: new Date().toISOString(),
  overallStatus: failed.length === 0 ? 'PASS' : 'FAIL',
  rewrittenFilesInCopy: rewrittenFiles,
  exits: {
    posGateExit: posGateRes.status,
    posAuditFullExit: posAuditFullRes.status,
    posAuditStructExit: posAuditStructRes.status,
    negB2StructExit,
    negB2GateExit,
    negB2FullAuditExit,
    negMissingRecordExit,
  },
  checks,
  failed,
};

fs.writeFileSync(outPath, JSON.stringify(result, null, 2) + '\n', 'utf8');
for (const [k, ok] of Object.entries(checks)) {
  console.log(`[Formal Artifact Gate Control] ${ok ? 'PASS' : 'FAIL'} ${k}`);
}
if (failed.length > 0) process.exit(1);
