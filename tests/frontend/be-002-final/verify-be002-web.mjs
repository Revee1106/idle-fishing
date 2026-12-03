/**
 * BE-002 FINAL-02 Target A (Cocos Web) Real Browser Verification & Evidence Collector.
 *
 * Launches real installed Chrome via CDP against the REAL Cocos Creator 3.8.8 web-mobile build
 * at apps/game-client/build/be002-project/build/be002-web-mobile/.
 *
 * Collects:
 * - runtime-metadata.json
 * - target-raw.json (full untruncated UTF-8 JSON from real browser execution)
 * - environment-performance.json (full untruncated UTF-8 JSON from real browser execution)
 * - target-gates.json & official-compare.log (via official frozen Node comparator)
 * - supplementary-comparison.json (exact RNG-02/03 & 24h perf full-state comparison vs FINAL-01 Node)
 * - console.log & error-log.json
 * - web-boot.png, web-correctness-done.png, web-perf-done.png
 * - evidence-sha256.txt
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const stagingRoot = path.join(repoRoot, 'apps/game-client/build/be002-project');
const webBuildDir = path.join(stagingRoot, 'build/be002-web-mobile');
const buildManifestPath = path.join(stagingRoot, 'build-web-mobile-manifest.json');
const outDirArg = process.argv.find((a) => a.startsWith('--out-dir='));
const evidenceDir = outDirArg
  ? path.resolve(repoRoot, outDirArg.slice('--out-dir='.length))
  : path.join(repoRoot, 'reports/frontend/BE-002-FINAL/evidence/web');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.bin': 'application/octet-stream',
  '.cconb': 'application/octet-stream',
};

function findChrome() {
  const candidates = [
    process.env.CHROME_EXE,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('No Chrome/Edge executable found');
}

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = path.resolve(rootDir, rel);
      if (!full.startsWith(rootDir) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(full).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.consoleMessages = [];
    this.exceptions = [];
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject, timer } = this.pending.get(msg.id);
        clearTimeout(timer);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.consoleAPICalled') {
        const type = msg.params?.type || 'log';
        const text = (msg.params?.args || [])
          .map((a) => (a.value !== undefined ? String(a.value) : a.description || a.type || ''))
          .join(' ');
        this.consoleMessages.push({ type, text, ts: new Date().toISOString() });
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params?.exceptionDetails;
        this.exceptions.push({
          text: d?.text || 'Exception',
          description: d?.exception?.description || null,
          lineNumber: d?.lineNumber ?? null,
          url: d?.url ?? null,
          ts: new Date().toISOString(),
        });
      }
    });
    this.ws.addEventListener('close', () => {
      for (const [, { reject, timer }] of this.pending) {
        clearTimeout(timer);
        reject(new Error('CDP WebSocket closed unexpectedly'));
      }
      this.pending.clear();
    });
  }
  async waitOpen() {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
  }
  send(method, params = {}, timeoutMs = 120000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout (${timeoutMs}ms) waiting for ${method}`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evalJson(expression, timeoutMs = 120000) {
    const res = await this.send(
      'Runtime.evaluate',
      {
        expression,
        awaitPromise: true,
        returnByValue: true,
      },
      timeoutMs
    );
    if (res.exceptionDetails) {
      throw new Error(`Runtime exception: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result?.value;
  }
  async screenshot(outFile) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, Buffer.from(data, 'base64'));
  }
  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

async function waitForDebugEndpoint(port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (r.ok) {
        const list = await r.json();
        const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) return page;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Timed out waiting for Chrome DevTools endpoint');
}

async function waitUntil(fn, timeoutMs = 30000, label = 'condition') {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const val = await fn();
    if (val) return val;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

if (!fs.existsSync(path.join(webBuildDir, 'index.html'))) {
  console.error(`[BE002 Web] Missing Cocos web-mobile build at ${webBuildDir}`);
  process.exit(1);
}

fs.mkdirSync(evidenceDir, { recursive: true });
const buildManifest = fs.existsSync(buildManifestPath)
  ? JSON.parse(fs.readFileSync(buildManifestPath, 'utf8'))
  : null;

const chromeExe = findChrome();
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'be002-web-chrome-'));
const debugPort = 9322 + Math.floor(Math.random() * 400);
const { server, port } = await startStaticServer(webBuildDir);
const baseUrl = `http://127.0.0.1:${port}/`;

const chrome = spawn(
  chromeExe,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--enable-precise-memory-info',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ],
  { stdio: 'ignore', windowsHide: true }
);

let cdp = null;
try {
  const target = await waitForDebugEndpoint(debugPort);
  const browserVersion = await (await fetch(`http://127.0.0.1:${debugPort}/json/version`)).json();

  cdp = new CdpClient(target.webSocketDebuggerUrl);
  await cdp.waitOpen();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });

  await cdp.send('Page.navigate', { url: baseUrl });
  await waitUntil(
    () => cdp.evalJson(`Boolean(globalThis.__BE002_ACCEPTANCE__ && globalThis.__BE002_ACCEPTANCE__.ready)`),
    30000,
    'Be002AcceptanceEntry ready'
  );
  await new Promise((r) => setTimeout(r, 600));

  const metadata = await cdp.evalJson(`globalThis.__BE002_ACCEPTANCE__.getRuntimeMetadata()`);
  metadata.cdpBrowserVersion = {
    browser: browserVersion.Browser ?? null,
    protocolVersion: browserVersion['Protocol-Version'] ?? null,
    userAgent: browserVersion['User-Agent'] ?? null,
    v8Version: browserVersion['V8-Version'] ?? null,
    webKitVersion: browserVersion['WebKit-Version'] ?? null,
  };
  metadata.bundleIdentitySha256 = buildManifest?.bundleIdentitySha256 ?? null;
  if (buildManifest && metadata.buildId !== buildManifest.buildId) {
    throw new Error(`Stale build detected! Browser buildId=${metadata.buildId} !== manifest buildId=${buildManifest.buildId}`);
  }
  await cdp.screenshot(path.join(evidenceDir, 'web-boot.png'));

  // 1. Run Correctness inside real Chrome browser
  console.log('[BE002 Web] Running runTargetAcceptance inside real Chrome...');
  const corrRes = await cdp.evalJson(`globalThis.__BE002_ACCEPTANCE__.runCorrectness()`, 120000);
  await new Promise((r) => setTimeout(r, 400));
  await cdp.screenshot(path.join(evidenceDir, 'web-correctness-done.png'));

  const targetRawText = await cdp.evalJson(`globalThis.__BE002_ACCEPTANCE__.getTargetRawJson()`, 60000);
  if (!corrRes?.ok || typeof targetRawText !== 'string' || targetRawText.length < 1000) {
    throw new Error(`Correctness run failed: ${JSON.stringify(corrRes)}`);
  }
  const parsedRaw = JSON.parse(targetRawText);
  if (parsedRaw.schema !== 'be002-final-target-report-v1') {
    throw new Error(`Unexpected schema: ${parsedRaw.schema}`);
  }
  fs.writeFileSync(path.join(evidenceDir, 'target-raw.json'), targetRawText, 'utf8');
  console.log(`[BE002 Web] Saved target-raw.json (${Buffer.byteLength(targetRawText, 'utf8')} UTF-8 bytes)`);

  // Verify Web download export path works without throwing
  const exportRawRes = await cdp.evalJson(`globalThis.__BE002_ACCEPTANCE__.exportTargetRaw()`);

  // 2. Run 24h Environment Performance independently inside real Chrome browser
  console.log('[BE002 Web] Running 24h runEnvironmentPerformance inside real Chrome...');
  const perfRes = await cdp.evalJson(`globalThis.__BE002_ACCEPTANCE__.runPerformance()`, 120000);
  await new Promise((r) => setTimeout(r, 400));
  await cdp.screenshot(path.join(evidenceDir, 'web-perf-done.png'));

  const perfText = await cdp.evalJson(`globalThis.__BE002_ACCEPTANCE__.getPerformanceJson()`, 60000);
  if (!perfRes?.ok || typeof perfText !== 'string' || perfText.length < 1000) {
    throw new Error(`Performance run failed: ${JSON.stringify(perfRes)}`);
  }
  const parsedPerf = JSON.parse(perfText);
  if (parsedPerf.schema !== 'be002-environment-performance-v1') {
    throw new Error(`Unexpected perf schema: ${parsedPerf.schema}`);
  }
  fs.writeFileSync(path.join(evidenceDir, 'environment-performance.json'), perfText, 'utf8');
  console.log(`[BE002 Web] Saved environment-performance.json (${Buffer.byteLength(perfText, 'utf8')} UTF-8 bytes)`);

  const exportPerfRes = await cdp.evalJson(`globalThis.__BE002_ACCEPTANCE__.exportPerformance()`);
  const errorLogText = await cdp.evalJson(`globalThis.__BE002_ACCEPTANCE__.getErrorLogJson()`);
  const finalStatus = await cdp.evalJson(`globalThis.__BE002_ACCEPTANCE__.getStatus()`);

  fs.writeFileSync(path.join(evidenceDir, 'runtime-metadata.json'), JSON.stringify(metadata, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(evidenceDir, 'error-log.json'), errorLogText, 'utf8');

  const consoleErrors = cdp.consoleMessages.filter((m) => m.type === 'error');
  const consoleLogText = [
    `# Cocos Web Console Log (${baseUrl})`,
    `ConsoleMessageCount: ${cdp.consoleMessages.length}`,
    `ConsoleErrorCount: ${consoleErrors.length}`,
    `UncaughtExceptionCount: ${cdp.exceptions.length}`,
    ``,
    ...cdp.consoleMessages.map((m) => `[${m.ts}] [${m.type.toUpperCase()}] ${m.text}`),
    ...(cdp.exceptions.length > 0 ? ['', '=== UNCAUGHT EXCEPTIONS ===', JSON.stringify(cdp.exceptions, null, 2)] : []),
  ].join('\n');
  fs.writeFileSync(path.join(evidenceDir, 'console.log'), consoleLogText + '\n', 'utf8');

  // 3. Copy build log & manifest summary into evidence/web
  const srcBuildLog = path.join(stagingRoot, 'build-web-mobile.log');
  if (fs.existsSync(srcBuildLog)) {
    fs.copyFileSync(srcBuildLog, path.join(evidenceDir, 'build-web-mobile.log'));
  }
  if (buildManifest) {
    fs.writeFileSync(
      path.join(evidenceDir, 'build-identity.json'),
      JSON.stringify(
        {
          target: buildManifest.target,
          buildId: buildManifest.buildId,
          startedAtUtc: buildManifest.startedAtUtc,
          finishedAtUtc: buildManifest.finishedAtUtc,
          durationMs: buildManifest.durationMs,
          command: buildManifest.command,
          cocosRawExitCode: buildManifest.cocosRawExitCode,
          bundleIdentitySha256: buildManifest.bundleIdentitySha256,
          fileCount: buildManifest.fileCount,
          totalBytes: buildManifest.totalBytes,
          totalKB: buildManifest.totalKB,
          syncManifestSummary: buildManifest.syncManifestSummary,
          checks: buildManifest.checks,
          bundleScriptFiles: buildManifest.bundleScriptFiles,
        },
        null,
        2
      ) + '\n',
      'utf8'
    );
  }

  // 4. Execute official frozen Node comparator + supplementary exact state comparison
  const compScript = path.join(__dirname, 'compare-supplementary.mjs');
  const compRun = spawnSync(process.execPath, [compScript, evidenceDir], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  if (compRun.stdout) process.stdout.write(compRun.stdout);
  if (compRun.stderr) process.stderr.write(compRun.stderr);

  const webSummary = {
    schema: 'be002-final-web-run-summary-v1',
    chromeExe,
    cdpBrowserVersion: metadata.cdpBrowserVersion,
    buildId: metadata.buildId,
    bundleIdentitySha256: metadata.bundleIdentitySha256,
    runtimeLabel: metadata.runtimeLabel,
    correctnessRun: corrRes,
    performanceRun: perfRes,
    exportChecks: { exportRawRes, exportPerfRes },
    finalStatus,
    consoleErrorCount: consoleErrors.length,
    uncaughtExceptionCount: cdp.exceptions.length,
    compareExitCode: compRun.status,
  };
  fs.writeFileSync(path.join(evidenceDir, 'web-run-summary.json'), JSON.stringify(webSummary, null, 2) + '\n', 'utf8');

  // 5. Write SHA-256 manifest for all files in evidence/web
  const evFiles = fs
    .readdirSync(evidenceDir)
    .filter((name) => name !== 'evidence-sha256.txt' && fs.statSync(path.join(evidenceDir, name)).isFile())
    .sort();
  const shaLines = evFiles.map((name) => {
    const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(evidenceDir, name))).digest('hex');
    return `${hash}  ${name}`;
  });
  fs.writeFileSync(path.join(evidenceDir, 'evidence-sha256.txt'), shaLines.join('\n') + '\n', 'utf8');

  console.log(`[BE002 Web] Evidence archived to ${evidenceDir}`);
  if (consoleErrors.length > 0 || cdp.exceptions.length > 0) {
    console.error(`[BE002 Web] Browser had ${consoleErrors.length} console errors and ${cdp.exceptions.length} exceptions!`);
    process.exit(1);
  }
  process.exit(compRun.status ?? 1);
} finally {
  cdp?.close();
  server.close();
  try {
    chrome.kill();
  } catch {}
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  } catch {}
}
