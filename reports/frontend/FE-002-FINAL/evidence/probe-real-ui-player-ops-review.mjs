/**
 * FE-002-R1 independent review: formal PRODUCTION_UNBOUND + real-mouse player operations.
 * Part A: formal web-mobile must stay fail-closed, contain no dev harness, and reject
 *         imports of unregistered dev modules.
 * Part B: dev build real CDP mouse clicks (no bridge dispatch/navigation) for fishing
 *         start/stop, shop purchase, plus re-checks of P2 slot-tier and dialog-pass-through.
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = process.env.REVIEW_REPO || 'E:\\idle-fishing-review-fe002-r1';
const outDir = path.join(here, 'ui-player-ops-review');
fs.mkdirSync(outDir, { recursive: true });
const prodDir = path.join(repo, 'apps/game-client/build/web-mobile');
const devDir = path.join(repo, 'apps/game-client/build/web-mobile-fe002-dev');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.bin': 'application/octet-stream', '.cconb': 'application/octet-stream' };
function findChrome() {
  const candidates = [process.env.CHROME_EXE, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
  for (const c of candidates) if (fs.existsSync(c)) return c;
  throw new Error('No Chrome/Edge executable found');
}
function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = path.resolve(rootDir, rel);
      if (!full.startsWith(rootDir) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) { res.writeHead(404); res.end('Not Found'); return; }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(full).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}
class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl); this.nextId = 1; this.pending = new Map(); this.events = [];
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) { const { resolve, reject, timer } = this.pending.get(msg.id); clearTimeout(timer); this.pending.delete(msg.id); if (msg.error) reject(new Error(`CDP ${msg.error.code}: ${msg.error.message}`)); else resolve(msg.result); }
      else if (msg.method) this.events.push(msg);
    });
  }
  async waitOpen() { if (this.ws.readyState === WebSocket.OPEN) return; await new Promise((res, rej) => { this.ws.addEventListener('open', res, { once: true }); this.ws.addEventListener('error', rej, { once: true }); }); }
  send(method, params = {}, timeoutMs = 60000) { const id = this.nextId++; return new Promise((resolve, reject) => { const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('CDP timeout ' + method)); }, timeoutMs); this.pending.set(id, { resolve, reject, timer }); this.ws.send(JSON.stringify({ id, method, params })); }); }
  async evalJson(expression) { const res = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (res.exceptionDetails) throw new Error('Runtime exception: ' + JSON.stringify(res.exceptionDetails).slice(0, 600)); return res.result?.value; }
  async screenshot(file) { const { data } = await this.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(data, 'base64')); }
  close() { try { this.ws.close(); } catch {} }
}
async function waitForDebugEndpoint(port, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) { try { const r = await fetch(`http://127.0.0.1:${port}/json/list`); if (r.ok) { const page = (await r.json()).find((t) => t.type === 'page' && t.webSocketDebuggerUrl); if (page) return page; } } catch {} await new Promise((r) => setTimeout(r, 200)); }
  throw new Error('Timed out waiting for Chrome');
}
async function waitUntil(fn, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 150)); }
  throw new Error('Timed out: ' + label);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (ok, cause) => { if (!ok) throw new Error(cause); };

const debugPort = 9970 + Math.floor(Math.random() * 90);
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fe002-ops-review-'));
const prod = await startStaticServer(prodDir);
const devSrv = await startStaticServer(devDir);
const chrome = spawn(findChrome(), ['--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=' + debugPort, '--user-data-dir=' + userDataDir, 'about:blank'], { stdio: 'ignore', windowsHide: true });
const results = [];
let cdp;
let steps = [];
const inspect = (name) => cdp.evalJson(String.raw`(async()=>{
  const cc = await System.import('cc');
  const root = cc.director.getScene();
  const all = [root];
  for (let i=0;i<all.length;i++) all.push(...all[i].children);
  const canvas = document.querySelector('canvas');
  const rect = canvas.getBoundingClientRect();
  const geom = (node) => {
    const box = node.getComponent(cc.UITransform);
    const camera = cc.director.root.batcher2D.getFirstRenderCamera(node);
    const map = (point) => { const world = box.convertToWorldSpaceAR(point); const screen = camera.worldToScreen(new cc.Vec3(), world); return [rect.left + screen.x/canvas.width*rect.width, rect.bottom-screen.y/canvas.height*rect.height]; };
    const w = box.width, h = box.height, ax = box.anchorX, ay = box.anchorY;
    return { center: map(new cc.Vec3(w*(0.5-ax), h*(0.5-ay), 0)), w, h };
  };
  if (${JSON.stringify(name)}) {
    const n = all.find((x) => x.name === ${JSON.stringify(name)} && x.activeInHierarchy && x.getComponent(cc.Button));
    if (!n) return null;
    return { name: n.name, text: n.getComponentInChildren(cc.Label)?.string, enabled: n.getComponent(cc.Button).interactable, ...geom(n) };
  }
  return { labels: all.filter((x) => x.activeInHierarchy && x.getComponent(cc.Label)).map((x) => ({ name: x.name, text: x.getComponent(cc.Label).string })) };
})()`);
const devState = () => cdp.evalJson(`(() => {
  const h = globalThis.__FE002_DEV_HARNESS__;
  if (!h) return null;
  const s = h.getControllerState();
  const v = h.getSnapshot();
  return { route: v.route, run: s.runState, storage: s.persistence.status, gold: v.player?.gold ?? s.player?.gold,
    phase: v.fishing?.phase ?? s.fishing?.phase, fishingEnabled: v.fishing?.enabled ?? s.fishing?.enabled,
    canCmd: s.canDispatchBusinessCommands, updates: s.updateCount,
    lastCommand: s.lastCommand ? { type: s.lastCommand.commandType, ok: s.lastCommand.ok, errorCode: s.lastCommand.errorCode } : null,
    inv: s.inventory, dialog: v.dialog };
})()`);
async function click(name, opts = {}) {
  const b = await inspect(name);
  check(b, 'No active button ' + name);
  if (!opts.allowDisabled) check(b.enabled, 'Disabled button ' + name + ' ' + JSON.stringify(b));
  const [x, y] = b.center;
  check(x >= 1 && x < 389 && y >= 1 && y < 843, 'Offscreen button ' + JSON.stringify(b));
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(opts.settle ?? 150);
  steps.push({ name, x: Math.round(x), y: Math.round(y), enabled: b.enabled, text: b.text });
  return b;
}
async function test(name, action) {
  steps = [];
  let row;
  try { row = { name, status: 'PASS', detail: await action() }; }
  catch (e) { row = { name, status: 'FAIL', error: e.stack, detail: await devState().catch(() => null) }; }
  row.steps = steps;
  await cdp.screenshot(path.join(outDir, name + '.png')).catch(() => {});
  results.push(row);
  console.log(name, row.status, row.error?.split('\n')[0] ?? '');
  fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(results, null, 2));
}
const waitForCanCmd = () => waitUntil(async () => { const s = await devState(); return s?.canCmd === true && s; }, 15000, 'canDispatchBusinessCommands');

try {
  const target = await waitForDebugEndpoint(debugPort);
  cdp = new Cdp(target.webSocketDebuggerUrl);
  await cdp.waitOpen();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

  await test('formal-web-production-unbound-fail-closed', async () => {
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + prod.port + '/' });
    const st = await waitUntil(() => cdp.evalJson('globalThis.__FORMAL_GAME_STATUS__?.ready && (() => { const g = globalThis.__FORMAL_GAME_STATUS__; return { mode: g.bindingMode, blocked: [...g.blockedReasons] }; })()'), 25000, 'formal status');
    const globals = await cdp.evalJson('({ dev: Boolean(globalThis.__FE002_DEV_HARNESS__), spike: Boolean(globalThis.__SPIKE_HARNESS__) })');
    const devImport = await cdp.evalJson(`(async()=>{ try { await System.import('chunks:///_virtual/Fe002DevBootEntry.ts'); return 'IMPORTED'; } catch (e) { return 'REJECTED:' + String(e && e.message || e).slice(0, 80); } })()`);
    const bootImport = await cdp.evalJson(`(async()=>{ try { const m = await System.import('chunks:///_virtual/FormalGameBootEntry.ts'); return m && m.FormalGameBootEntry ? 'OK' : 'NO_EXPORT'; } catch (e) { return 'REJECTED'; } })()`);
    check(st.mode === 'PRODUCTION_UNBOUND', 'formal bindingMode unexpected: ' + st.mode);
    check(st.blocked.length === 4, 'expected 4 blocked reasons, got ' + JSON.stringify(st.blocked));
    check(globals.dev === false && globals.spike === false, 'dev/spike globals present in formal build');
    check(devImport.startsWith('REJECTED'), 'dev module importable in formal build: ' + devImport);
    check(bootImport === 'OK', 'formal boot entry not importable: ' + bootImport);
    const texts = await cdp.evalJson(`(() => { const out = []; const cc = window.cc; return document.body.innerText.slice(0, 200); })()`).catch(() => '');
    return { mode: st.mode, blocked: st.blocked, globals, devImport, bootImport };
  });

  await test('dev-real-clicks-fishing-start-stop', async () => {
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + devSrv.port + '/' });
    await waitUntil(() => cdp.evalJson('globalThis.__FE002_DEV_HARNESS__?.ready === true'), 25000, 'dev harness');
    await sleep(600);
    const before = await devState();
    check(before.route === 'home', 'expected home route, got ' + before.route);
    await click('BtnStartFishing');
    const started = await waitUntil(async () => { const s = await devState(); return s && s.fishingEnabled === true && s.phase !== 'IDLE' && s; }, 12000, 'fishing started');
    const advanced = await waitUntil(async () => { const s = await devState(); return s && s.updates > started.updates && s; }, 8000, 'ticker update');
    await waitForCanCmd();
    await click('BtnStopFishing');
    const stopped = await waitUntil(async () => { const s = await devState(); return s && s.fishingEnabled === false && s; }, 12000, 'fishing stopped');
    return { before: { route: before.route, phase: before.phase, gold: before.gold }, started: { phase: started.phase, enabled: started.fishingEnabled }, advancedUpdates: advanced.updates - started.updates, stoppedEnabled: stopped.fishingEnabled };
  });

  await test('dev-real-clicks-shop-buy', async () => {
    await waitForCanCmd();
    await click('NavBtn_shop');
    await waitUntil(async () => { const s = await devState(); return s?.route === 'shop' && s; }, 8000, 'shop route');
    const before = await devState();
    await click('BtnBuyOne', { settle: 200 });
    const after = await waitUntil(async () => { const s = await devState(); return s && s.lastCommand?.type === 'BUY' && s; }, 12000, 'BUY receipt');
    check(after.gold !== before.gold, 'gold did not change after real Buy click: ' + before.gold);
    return { goldBefore: before.gold, goldAfter: after.gold, buyOk: after.lastCommand.ok, invBefore: before.inv?.baitStock ?? null, invAfter: after.inv?.baitStock ?? null };
  });

  await test('dev-real-clicks-tank-slot-second-upgrade-P2', async () => {
    const s0 = await waitForCanCmd();
    const before = await devState();
    await click('BtnExpandSlot', { settle: 200 });
    const first = await waitUntil(async () => { const s = await devState(); return s && s.lastCommand && s.canCmd && s; }, 12000, 'first slot receipt');
    await click('BtnExpandSlot', { settle: 200 });
    const second = await waitUntil(async () => { const s = await devState(); return s && s.lastCommand?.errorCode === 'NOT_NEXT_TIER' && s; }, 12000, 'second slot NOT_NEXT_TIER');
    return { goldBefore: before.gold, firstReceipt: first.lastCommand, secondReceipt: second.lastCommand, goldAfter: second.gold, reproducedStaleTier: second.lastCommand.errorCode === 'NOT_NEXT_TIER' };
  });

  await test('dev-real-clicks-dialog-background-navigation-P2', async () => {
    await waitForCanCmd();
    await click('NavBtn_reports');
    await waitUntil(async () => { const s = await devState(); return s?.route === 'reports' && s; }, 8000, 'reports route');
    await click('BtnSaveRequestDelete', { settle: 300 });
    const opened = await waitUntil(async () => { const s = await devState(); return s?.dialog?.visible === true && s; }, 8000, 'delete dialog');
    await click('NavBtn_shop', { settle: 300 });
    const navigated = await waitUntil(async () => { const s = await devState(); return s?.route === 'shop' && s; }, 8000, 'background nav to shop');
    const penetration = navigated.dialog?.visible === true;
    if (penetration) { try { await click('BtnDialogCancel'); } catch {} }
    return { dialogOpened: opened.dialog?.title, routeAfterNav: navigated.route, dialogStillVisible: navigated.dialog?.visible, reproducedBackgroundNav: penetration };
  });
} finally {
  if (cdp) {
    fs.writeFileSync(path.join(outDir, 'chrome-errors.json'), JSON.stringify(cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error')), null, 2));
    cdp.close();
  }
  chrome.kill(); prod.server.close(); devSrv.server.close();
}
if (results.some((r) => r.status === 'FAIL')) process.exitCode = 1;
