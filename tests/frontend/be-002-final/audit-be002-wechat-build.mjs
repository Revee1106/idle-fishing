/**
 * Audits the real Cocos Creator 3.8.8 wechatgame build for BE-002 FINAL-02.
 * Verifies package structure, entry scripts, formal ESM core bundling, BigInt preservation
 * (no BigInt polyfill / Number downgrade), absence of legacy BE-000 spike code, and SHA-256 identity.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const stagingRoot = path.join(repoRoot, 'apps/game-client/build/be002-project');
const buildDir = process.argv[2] ? path.resolve(process.argv[2]) : path.join(stagingRoot, 'build/be002-wechatgame');
const outReportPath = process.argv[3] ? path.resolve(process.argv[3]) : null;

function walk(dir, base = dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full, base));
    else {
      const buf = fs.readFileSync(full);
      out.push({
        rel: path.relative(base, full).replace(/\\/g, '/'),
        bytes: buf.length,
        sha256: crypto.createHash('sha256').update(buf).digest('hex'),
      });
    }
  }
  return out.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
}

const checks = [];
const errors = [];
const add = (name, ok, detail) => {
  checks.push({ name, status: ok ? 'PASS' : 'FAIL', detail });
  if (!ok) errors.push(`${name}: ${detail}`);
};

add('wechat_build_dir_exists', fs.existsSync(buildDir), buildDir);
if (!fs.existsSync(buildDir)) {
  console.error(`[BE002 WeChat Audit] Missing build dir: ${buildDir}`);
  process.exit(1);
}

for (const rel of ['game.js', 'game.json', 'project.config.json', 'src/settings.json', 'assets/main/index.js']) {
  add(`required_file_${rel}`, fs.existsSync(path.join(buildDir, rel)), rel);
}

let projCfg = null;
if (fs.existsSync(path.join(buildDir, 'project.config.json'))) {
  projCfg = JSON.parse(fs.readFileSync(path.join(buildDir, 'project.config.json'), 'utf8'));
  add(
    'project_config_compileType_game',
    projCfg.compileType === 'game',
    `compileType=${projCfg.compileType}, appid=${projCfg.appid}`
  );
}

let gameJson = null;
if (fs.existsSync(path.join(buildDir, 'game.json'))) {
  gameJson = JSON.parse(fs.readFileSync(path.join(buildDir, 'game.json'), 'utf8'));
  add('game_json_valid', typeof gameJson === 'object' && gameJson !== null, JSON.stringify(gameJson));
}

const files = walk(buildDir);
const totalBytes = files.reduce((s, f) => s + f.bytes, 0);
const bundleIdentitySha256 = crypto
  .createHash('sha256')
  .update(files.map((f) => `${f.sha256}  ${f.rel}`).join('\n') + '\n', 'utf8')
  .digest('hex');

const mainJsPath = path.join(buildDir, 'assets/main/index.js');
let mainJsAnalysis = null;
if (fs.existsSync(mainJsPath)) {
  const code = fs.readFileSync(mainJsPath, 'utf8');
  const hasBe002Entry = code.includes('Be002AcceptanceEntry');
  const hasFormalReportSchema = code.includes('be002-final-target-report-v1');
  const hasEnvPerfSchema = code.includes('be002-environment-performance-v1');
  const hasBigIntCall = /\bBigInt\s*\(/.test(code);
  const hasBigIntLiteral = /\b1000000n\b|\b999999n\b|\b500000n\b|\b12n\b|\b53n\b/.test(code);
  const hasJsbiOrBigIntPolyfill = /\bJSBI\b|big-integer|BigIntPolyfill/i.test(code);
  const hasLegacySpike = code.includes('epoch.be000') || code.includes('SharedCoreBridge');

  mainJsAnalysis = {
    bytes: Buffer.byteLength(code, 'utf8'),
    sha256: crypto.createHash('sha256').update(code, 'utf8').digest('hex'),
    hasBe002Entry,
    hasFormalReportSchema,
    hasEnvPerfSchema,
    hasBigIntCall,
    hasBigIntLiteral,
    hasJsbiOrBigIntPolyfill,
    hasLegacySpike,
  };

  add('bundle_has_Be002AcceptanceEntry', hasBe002Entry, String(hasBe002Entry));
  add('bundle_has_formal_target_schema', hasFormalReportSchema, String(hasFormalReportSchema));
  add('bundle_has_env_perf_schema', hasEnvPerfSchema, String(hasEnvPerfSchema));
  add('bundle_preserves_BigInt', hasBigIntCall && hasBigIntLiteral, `call=${hasBigIntCall}, literal=${hasBigIntLiteral}`);
  add('bundle_no_BigInt_polyfill', !hasJsbiOrBigIntPolyfill, `polyfill=${hasJsbiOrBigIntPolyfill}`);
  add('bundle_no_legacy_spike', !hasLegacySpike, `legacySpike=${hasLegacySpike}`);
}

const summary = {
  schema: 'be002-final-wechat-audit-v1',
  status: errors.length === 0 ? 'PASS' : 'FAIL',
  buildDir,
  bundleIdentitySha256,
  fileCount: files.length,
  totalBytes,
  totalKB: Number((totalBytes / 1024).toFixed(2)),
  appid: projCfg?.appid ?? null,
  compileType: projCfg?.compileType ?? null,
  gameJson,
  mainJsAnalysis,
  checks,
  errors,
};

if (outReportPath) {
  fs.mkdirSync(path.dirname(outReportPath), { recursive: true });
  fs.writeFileSync(outReportPath, JSON.stringify(summary, null, 2) + '\n', 'utf8');
}
console.log(JSON.stringify(summary, null, 2));
process.exit(errors.length === 0 ? 0 : 1);
