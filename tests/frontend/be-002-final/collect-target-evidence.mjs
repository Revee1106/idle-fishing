/**
 * Imports exported BE-002 FINAL-02 evidence files from WeChat DevTools, Android, or iOS
 * into reports/frontend/BE-002-FINAL/evidence/<target>/, runs the official frozen backend
 * comparator + supplementary full-state comparison, and computes SHA-256 checksums.
 *
 * Usage:
 *   node tests/frontend/be-002-final/collect-target-evidence.mjs <wechat-devtools|android|ios> <source-dir>
 *
 * Source directory may contain:
 *   - target-raw.json (required)
 *   - environment-performance.json (optional but expected)
 *   - runtime-metadata.json (optional)
 *   - error-log.json (optional)
 *   - any .png / .jpg / .log files (copied as evidence)
 *   - OR console-dump.log containing [BE002_EXPORT_BEGIN|...] chunks (auto-reconstructed!)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');

const [target, srcDirArg] = process.argv.slice(2);
const ALLOWED = new Set(['wechat-devtools', 'android', 'ios']);
if (!ALLOWED.has(target) || !srcDirArg) {
  console.error('Usage: node collect-target-evidence.mjs <wechat-devtools|android|ios> <source-dir>');
  process.exit(2);
}

const srcDir = path.resolve(srcDirArg);
if (!fs.existsSync(srcDir)) {
  console.error(`[BE002 Collect] Source directory does not exist: ${srcDir}`);
  process.exit(1);
}

const dstDir = path.join(repoRoot, 'reports/frontend/BE-002-FINAL/evidence', target);
fs.mkdirSync(dstDir, { recursive: true });

// If console-dump.log exists and target-raw.json does not, reconstruct from chunks
const chunkDump = path.join(srcDir, 'console-dump.log');
if (fs.existsSync(chunkDump) && !fs.existsSync(path.join(srcDir, 'target-raw.json'))) {
  const recon = spawnSync(process.execPath, [path.join(__dirname, 'reconstruct-chunks.mjs'), chunkDump, dstDir], {
    cwd: repoRoot,
    stdio: 'inherit',
  });
  if (recon.status !== 0) process.exit(recon.status || 1);
}

for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const name = entry.name;
  if (
    name === 'target-raw.json' ||
    name === 'environment-performance.json' ||
    name === 'runtime-metadata.json' ||
    name === 'error-log.json' ||
    /\.(png|jpg|jpeg|log|txt)$/i.test(name)
  ) {
    fs.copyFileSync(path.join(srcDir, name), path.join(dstDir, name));
    console.log(`[BE002 Collect] Copied ${name} -> ${dstDir}`);
  }
}

const comp = spawnSync(process.execPath, [path.join(__dirname, 'compare-supplementary.mjs'), dstDir], {
  cwd: repoRoot,
  stdio: 'inherit',
});

const evFiles = fs
  .readdirSync(dstDir)
  .filter((n) => n !== 'evidence-sha256.txt' && fs.statSync(path.join(dstDir, n)).isFile())
  .sort();
const shaLines = evFiles.map((n) => {
  const h = crypto.createHash('sha256').update(fs.readFileSync(path.join(dstDir, n))).digest('hex');
  return `${h}  ${n}`;
});
fs.writeFileSync(path.join(dstDir, 'evidence-sha256.txt'), shaLines.join('\n') + '\n', 'utf8');
console.log(`[BE002 Collect] Updated ${path.join(dstDir, 'evidence-sha256.txt')} (${evFiles.length} files)`);

process.exit(comp.status ?? 1);
