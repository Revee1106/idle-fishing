/**
 * Splits a combined Remote Debug export bundle JSON ({ meta, raw, perf, errors? })
 * into individual UTF-8 files (runtime-metadata.json, target-raw.json, environment-performance.json, error-log.json)
 * and runs collect-target-evidence.mjs for <android|ios|wechat-devtools>.
 *
 * Usage:
 *   node tests/frontend/be-002-final/import-bundle-json.mjs <android|ios|wechat-devtools> <bundle.json>
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');

const [target, bundlePath] = process.argv.slice(2);
if (!target || !bundlePath) {
  console.error('Usage: node import-bundle-json.mjs <android|ios|wechat-devtools> <bundle.json>');
  process.exit(2);
}

let text = fs.readFileSync(path.resolve(bundlePath), 'utf8').trim();
let parsed = JSON.parse(text);
if (typeof parsed === 'string') parsed = JSON.parse(parsed);

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `be002-${target}-`));
try {
  const toText = (v) => (typeof v === 'string' ? v : JSON.stringify(v, null, 2) + '\n');
  if (!parsed.raw) throw new Error('Bundle missing "raw" field');
  JSON.parse(toText(parsed.raw));
  fs.writeFileSync(path.join(tmpDir, 'target-raw.json'), toText(parsed.raw), 'utf8');

  if (parsed.perf) {
    JSON.parse(toText(parsed.perf));
    fs.writeFileSync(path.join(tmpDir, 'environment-performance.json'), toText(parsed.perf), 'utf8');
  }
  if (parsed.meta) {
    fs.writeFileSync(path.join(tmpDir, 'runtime-metadata.json'), toText(parsed.meta), 'utf8');
  }
  if (parsed.errors !== undefined) {
    fs.writeFileSync(path.join(tmpDir, 'error-log.json'), toText(parsed.errors), 'utf8');
  }

  const res = spawnSync(process.execPath, [path.join(__dirname, 'collect-target-evidence.mjs'), target, tmpDir], {
    cwd: repoRoot,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 1);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
