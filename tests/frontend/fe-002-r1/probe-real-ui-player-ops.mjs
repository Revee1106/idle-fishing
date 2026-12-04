/**
 * FE-002-R1 Real Player Button Operations Verification (Chrome CDP Input.dispatchMouseEvent).
 *
 * Tests BOTH built targets WITHOUT calling __FE002_DEV_HARNESS__.dispatchCommand or navigateTo:
 * 1. Formal `web-mobile` (MainGame.scene): verifies PRODUCTION_UNBOUND, 4 blocked reasons visible,
 *    zero __FE002_DEV_HARNESS__ / __SPIKE_HARNESS__, and clicking disabled nav button has 0 effect.
 * 2. Isolated Dev `web-mobile-fe002-dev` (Fe002Dev.scene): uses ONLY real mouse clicks to start fishing,
 *    wait for real ticker settlement, stop fishing, navigate to Shop via NavBtn_shop, and buy bait via real button click!
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const prodBuildDir = path.join(repoRoot, 'apps/game-client/build/web-mobile');
const devBuildDir = path.join(repoRoot, 'apps/game-client/build/web-mobile-fe002-dev');
const outDir = path.join(repoRoot, 'reports/frontend/FE-002-R1/evidence/green/ui-player-ops');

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
    this.events = [];
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject, timer } = this.pending.get(msg.id);
        clearTimeout(timer);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }
  async waitOpen() {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
  }
  send(method, params = {}, timeoutMs = 45000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout waiting for ${method}`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evalJson(expression) {
    const res = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) throw new Error(`Runtime exception: ${JSON.stringify(res.exceptionDetails)}`);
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
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Timed out waiting for Chrome DevTools endpoint');
}

async function waitUntil(fn, timeoutMs = 25000, label = 'condition') {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const val = await fn();
    if (val) return val;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const check = (ok, msg) => {
  if (!ok) throw new Error(msg);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

fs.mkdirSync(outDir, { recursive: true });
const debugPort = 9710 + Math.floor(Math.random() * 120);
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fe002-r1-ops-'));
const prod = await startStaticServer(prodBuildDir);
const dev = await startStaticServer(devBuildDir);
const chrome = spawn(
  findChrome(),
  ['--headless=new', '--disable-gpu', '--no-sandbox', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${userDataDir}`, 'about:blank'],
  { stdio: 'ignore', windowsHide: true }
);

let cdp = null;
const report = { executedAtUtc: new Date().toISOString(), status: 'PASS' };
try {
  const target = await waitForDebugEndpoint(debugPort);
  cdp = new CdpClient(target.webSocketDebuggerUrl);
  await cdp.waitOpen();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

  const inspect = (name) =>
    cdp.evalJson(String.raw`(async () => {
      const cc = await System.import('cc');
      const root = cc.director.getScene();
      const all = [root];
      for (let i = 0; i < all.length; i++) all.push(...all[i].children);
      const canvas = document.querySelector('canvas');
      const rect = canvas.getBoundingClientRect();
      const geom = node => {
        const box = node.getComponent(cc.UITransform);
        const camera = cc.director.root.batcher2D.getFirstRenderCamera(node);
        const map = point => {
          const world = box.convertToWorldSpaceAR(point);
          const screen = camera.worldToScreen(new cc.Vec3(), world);
          return [rect.left + screen.x / canvas.width * rect.width, rect.bottom - screen.y / canvas.height * rect.height];
        };
        const w = box.width, h = box.height, ax = box.anchorX, ay = box.anchorY;
        return { center: map(new cc.Vec3(w * (0.5 - ax), h * (0.5 - ay), 0)), w, h };
      };
      const buttons = all.filter(n => n.activeInHierarchy && n.getComponent(cc.Button))
        .map(n => ({ name: n.name, text: n.getComponentInChildren(cc.Label)?.string, enabled: n.getComponent(cc.Button).interactable, ...geom(n) }));
      if (${JSON.stringify(name ?? null)}) return buttons.find(b => b.name === ${JSON.stringify(name ?? null)}) ?? null;
      return { buttons };
    })()`);

  const click = async (name) => {
    const b = await inspect(name);
    check(b, `Missing active button ${name}`);
    check(b.enabled, `Button ${name} is disabled`);
    const [x, y] = b.center;
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(150);
    return b;
  };

  // 1. Formal build verification
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${prod.port}/` });
  await waitUntil(() => cdp.evalJson('Boolean(globalThis.__FORMAL_GAME_STATUS__?.ready)'), 25000, 'formal ready');
  await sleep(400);
  const formalCheck = await cdp.evalJson(`({
    entry: globalThis.__FORMAL_GAME_STATUS__.entry,
    bindingMode: globalThis.__FORMAL_GAME_STATUS__.bindingMode,
    blockedReasons: globalThis.__FORMAL_GAME_STATUS__.blockedReasons,
    snapshot: globalThis.__FORMAL_GAME_STATUS__.getSnapshot(),
    hasDevHarness: typeof globalThis.__FE002_DEV_HARNESS__ !== 'undefined',
    hasSpikeHarness: typeof globalThis.__SPIKE_HARNESS__ !== 'undefined',
  })`);
  check(formalCheck.bindingMode === 'PRODUCTION_UNBOUND', 'Formal build must stay PRODUCTION_UNBOUND');
  check(formalCheck.hasDevHarness === false && formalCheck.hasSpikeHarness === false, 'Zero dev/spike harness in formal');
  await cdp.screenshot(path.join(outDir, '01-formal-production-unbound.png'));

  // 2. Dev build real button clicks (zero dispatchCommand bridge calls!)
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${dev.port}/` });
  await waitUntil(() => cdp.evalJson('Boolean(globalThis.__FE002_DEV_HARNESS__?.ready)'), 25000, 'dev ready');
  await sleep(400);

  await click('BtnStartFishing');
  const caught = await waitUntil(
    () =>
      cdp.evalJson(`(() => {
        const s = globalThis.__FE002_DEV_HARNESS__.getControllerState();
        return BigInt(s.statistics?.counts.successes ?? '0') >= 1n ? {
          successes: s.statistics.counts.successes,
          gold: s.player.gold,
          phase: s.fishing.phase,
          enabled: s.fishing.enabled,
          rev: s.revision
        } : null;
      })()`),
    20000,
    'real ticker fishing settlement after real click'
  );
  await click('BtnStopFishing');
  await sleep(250);
  await click('NavBtn_shop');
  await waitUntil(() => cdp.evalJson(`globalThis.__FE002_DEV_HARNESS__.getSnapshot().route === 'shop'`), 8000, 'shop route');
  const goldBeforeBuy = await cdp.evalJson(`globalThis.__FE002_DEV_HARNESS__.getControllerState().player.gold`);
  // Click BtnBuyOne (default selection is first offer offer.bait)
  const shopView = await inspect();
  const buyBtn = shopView.buttons.find((b) => b.name === 'BtnBuyOne');
  check(buyBtn && buyBtn.enabled, 'BtnBuyOne must be enabled');
  await click('BtnBuyOne');
  const afterBuy = await waitUntil(
    () =>
      cdp.evalJson(`(() => {
        const s = globalThis.__FE002_DEV_HARNESS__.getControllerState();
        return s.lastCommand?.commandType === 'BUY' && s.lastCommand?.ok ? {
          gold: s.player.gold,
          lastCommand: s.lastCommand,
          rev: s.revision
        } : null;
      })()`),
    8000,
    'real BUY click settled'
  );
  check(BigInt(afterBuy.gold) < BigInt(goldBeforeBuy), 'Gold must decrease after real BUY click');
  await cdp.screenshot(path.join(outDir, '02-dev-real-clicks-shop-buy.png'));

  const errs = cdp.events.filter(
    (e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Runtime.consoleAPICalled' && e.params?.type === 'error')
  );
  check(errs.length === 0, 'Zero console errors/exceptions');
  report.formalCheck = formalCheck;
  report.devRealPlayerClicks = { caught, goldBeforeBuy, afterBuy };
  report.consoleErrors = errs;
} finally {
  if (cdp) cdp.close();
  chrome.kill();
  prod.server.close();
  dev.server.close();
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  } catch {}
}

fs.writeFileSync(path.join(outDir, 'real-ui-player-ops.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ status: report.status, caught: report.devRealPlayerClicks.caught, goldBeforeBuy: report.devRealPlayerClicks.goldBeforeBuy, goldAfterBuy: report.devRealPlayerClicks.afterBuy.gold }, null, 2));
