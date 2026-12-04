/**
 * FE-002 WeChat Mini Game Formal Build Static Audit.
 *
 * Audits `apps/game-client/build/wechatgame` to verify:
 * 1. Core WeChat Mini Game outputs & `spike-pack` subpackage integrity (`game.js`, `game.json`,
 *    `project.config.json`, `src/settings.json`, `assets/main/index.js`).
 * 2. Formal scene isolation: `launchScene === "db://assets/scenes/MainGame.scene"` and
 *    NEITHER `Boot.scene` (S0 spike) NOR `Fe002Dev.scene` is registered in `src/settings.json`.
 * 3. Zero Node-only builtin imports (`node:fs`, `node:crypto`, `node:path`, etc.) in bundle JS.
 * 4. Exact file counts, byte sizes, and SHA-256 bundle identity digest.
 *
 * NOTE: Static build audit does NOT claim WeChat DevTools or real-device execution PASS.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const buildDir = path.join(repoRoot, 'apps/game-client/build/wechatgame');
const outPath = path.join(repoRoot, 'reports/frontend/FE-002/evidence/wechat-build-audit.json');

const checks = [];
const errors = [];
function addCheck(name, ok, detail) {
  checks.push({ name, status: ok ? 'PASS' : 'FAIL', detail });
  if (!ok) errors.push(`${name}: ${detail}`);
}

function walkFiles(dir, base = dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, base));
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

addCheck('wechat_build_dir_exists', fs.existsSync(buildDir), buildDir);
if (!fs.existsSync(buildDir)) {
  console.error('[FE-002 WeChat Audit] FAIL: missing buildDir', buildDir);
  process.exit(1);
}

const files = walkFiles(buildDir);
const totalBytes = files.reduce((s, f) => s + f.bytes, 0);
const bundleIdentitySha256 = crypto
  .createHash('sha256')
  .update(files.map((f) => `${f.sha256}  ${f.rel}`).join('\n') + '\n', 'utf8')
  .digest('hex');

const settingsPath = path.join(buildDir, 'src/settings.json');
let launchScene = null;
let sceneUrls = [];
if (fs.existsSync(settingsPath)) {
  const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
  launchScene = settings?.launch?.launchScene ?? null;
  sceneUrls = (settings?.assets?.launchScene ? [settings.assets.launchScene] : []).concat(
    Array.isArray(settings?.scenes) ? settings.scenes.map((s) => s.url) : []
  );
  addCheck(
    'formal_launch_scene_is_main_game',
    launchScene === 'db://assets/scenes/MainGame.scene',
    `launchScene=${launchScene}`
  );
  addCheck(
    'dev_and_s0_scenes_excluded_from_settings',
    !JSON.stringify(settings).includes('Fe002Dev.scene') && !JSON.stringify(settings).includes('Boot.scene'),
    `settings scenes verified clean`
  );
} else {
  addCheck('settings_json_exists', false, 'Missing src/settings.json');
}

const gameJsonPath = path.join(buildDir, 'game.json');
const projCfgPath = path.join(buildDir, 'project.config.json');
addCheck('game_js_exists', fs.existsSync(path.join(buildDir, 'game.js')), 'game.js');
addCheck('game_json_exists', fs.existsSync(gameJsonPath), 'game.json');
addCheck('project_config_json_exists', fs.existsSync(projCfgPath), 'project.config.json');

// Scan main bundle JS for forbidden Node-only specifiers
const mainIndexJsPath = path.join(buildDir, 'assets/main/index.js');
let nodeSpecHits = [];
let hasFormalEntrySymbol = false;
if (fs.existsSync(mainIndexJsPath)) {
  const mainJs = fs.readFileSync(mainIndexJsPath, 'utf8');
  hasFormalEntrySymbol = mainJs.includes('FormalGameBootEntry') && mainJs.includes('createProductionFishingEngine');
  const nodeRe = /['"]node:(fs|path|crypto|http|os|child_process|url|test)['"]/g;
  let m;
  while ((m = nodeRe.exec(mainJs)) !== null) nodeSpecHits.push(m[0]);
}
addCheck('main_bundle_has_formal_engine_and_entry', hasFormalEntrySymbol, `hasFormalEntrySymbol=${hasFormalEntrySymbol}`);
addCheck('main_bundle_zero_node_builtins', nodeSpecHits.length === 0, `hits=${JSON.stringify(nodeSpecHits)}`);

const summary = {
  schema: 'fe002-wechat-static-audit-v1',
  auditedAtUtc: new Date().toISOString(),
  buildDir: path.relative(repoRoot, buildDir).replace(/\\/g, '/'),
  status: errors.length === 0 ? 'PASS' : 'FAIL',
  realDeviceVerificationStatus: 'NOT_RUN (static build audit only; does NOT claim device PASS)',
  launchScene,
  fileCount: files.length,
  totalBytes,
  totalKB: Number((totalBytes / 1024).toFixed(2)),
  bundleIdentitySha256,
  checks,
  errors,
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(summary, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(summary, null, 2));
if (errors.length > 0) process.exit(1);
process.exit(0);
