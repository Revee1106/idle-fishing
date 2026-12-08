import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const outDir = path.join(repoRoot, 'reports/frontend/FE-003-R3/evidence/red');
fs.mkdirSync(outDir, { recursive: true });

const realWebBuild = path.join(repoRoot, 'apps/game-client/build/web-mobile');
const auditScript = path.join(repoRoot, 'tests/frontend/fe-002-r1/audit-build-isolation.mjs');
const artifactRecordPath = path.join(repoRoot, 'apps/game-client/build/fe003-artifact-provenance-web-mobile.json');

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-r3-01-red-'));
try {
  const copyRoot = path.join(tmpRoot, 'build');
  const copyWeb = path.join(copyRoot, 'web-mobile');
  fs.cpSync(realWebBuild, copyWeb, { recursive: true });

  // Replicate OBS-04 B2: preserve all required formal symbols, mutate embedded runtime save_slot_ -> save_slotX_
  let rewrittenFiles = 0;
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(?:m?js)$/i.test(entry.name)) {
        const text = fs.readFileSync(full, 'utf8');
        if (text.includes('save_slot_')) {
          fs.writeFileSync(full, text.replaceAll('save_slot_', 'save_slotX_'), 'utf8');
          rewrittenFiles += 1;
        }
      }
    }
  };
  walk(copyWeb);

  const auditJsonPath = path.join(outDir, 'r3-01-red-obs04-b2-audit.json');
  const auditRes = spawnSync(
    process.execPath,
    [auditScript, '--targets=web-mobile', `--build-root=${copyRoot}`, `--out=${auditJsonPath}`],
    { cwd: repoRoot, encoding: 'utf8' }
  );

  const parsedAudit = fs.existsSync(auditJsonPath) ? JSON.parse(fs.readFileSync(auditJsonPath, 'utf8')) : null;
  const summary = {
    schema: 'fe003-r3-01-red-baseline-v1',
    executedAtUtc: new Date().toISOString(),
    baselineHeadSha: spawnSync('git', ['-C', repoRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim(),
    artifactProvenanceRecordExistsBeforeFix: fs.existsSync(artifactRecordPath),
    rewrittenEmbeddedRuntimeFiles: rewrittenFiles,
    auditExitCodeOnTamperedCopy: auditRes.status,
    auditOverallStatusOnTamperedCopy: parsedAudit?.overallStatus ?? null,
    auditStdout: auditRes.stdout,
    auditStderr: auditRes.stderr,
    redConfirmed:
      rewrittenFiles > 0 &&
      auditRes.status === 0 &&
      parsedAudit?.overallStatus === 'PASS' &&
      !fs.existsSync(artifactRecordPath),
  };

  fs.writeFileSync(path.join(outDir, 'r3-01-red-baseline.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');
  console.log(`[R3-01 RED] rewrittenFiles=${rewrittenFiles} auditExit=${auditRes.status} overall=${summary.auditOverallStatusOnTamperedCopy} recordExists=${summary.artifactProvenanceRecordExistsBeforeFix} redConfirmed=${summary.redConfirmed}`);
  if (!summary.redConfirmed) process.exitCode = 1;
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
