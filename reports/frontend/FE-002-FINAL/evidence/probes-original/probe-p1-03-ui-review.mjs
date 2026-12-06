/**
 * FE-002-R1 independent review: P1-03 corrupt-marker drift reconfirmation.
 * Real Cocos dev web build + real BE-008 engine + controlled SaveRepository + real
 * CDP mouse clicks (Input.dispatchMouseEvent). Written independently from the
 * developer's probes; uses its own scenario driver and assertions.
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = process.env.REVIEW_REPO || 'E:\\idle-fishing-review-fe002-r1';
const devBuildDir = path.join(repo, 'apps/game-client/build/web-mobile-fe002-dev');
const outDir = path.join(here, 'ui-p1-03-review');
fs.mkdirSync(outDir, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.bin': 'application/octet-stream',
  '.cconb': 'application/octet-stream',
};
function findChrome() {
  const candidates = [process.env.CHROME_EXE,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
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
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject, timer } = this.pending.get(msg.id);
        clearTimeout(timer); this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`CDP ${msg.error.code}: ${msg.error.message}`)); else resolve(msg.result);
      } else if (msg.method) this.events.push(msg);
    });
  }
  async waitOpen() {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise((res, rej) => { this.ws.addEventListener('open', res, { once: true }); this.ws.addEventListener('error', rej, { once: true }); });
  }
  send(method, params = {}, timeoutMs = 60000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('CDP timeout ' + method)); }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evalJson(expression) {
    const res = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) throw new Error('Runtime exception: ' + JSON.stringify(res.exceptionDetails).slice(0, 800));
    return res.result?.value;
  }
  async screenshot(file) { const { data } = await this.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(data, 'base64')); }
  close() { try { this.ws.close(); } catch {} }
}
async function waitForDebugEndpoint(port, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try { const r = await fetch(`http://127.0.0.1:${port}/json/list`); if (r.ok) { const page = (await r.json()).find((t) => t.type === 'page' && t.webSocketDebuggerUrl); if (page) return page; } } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Timed out waiting for Chrome');
}
async function waitUntil(fn, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 150)); }
  throw new Error('Timed out: ' + label);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (ok, cause) => { if (!ok) throw new Error(cause); };

const debugPort = 9950 + Math.floor(Math.random() * 100);
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fe002-r1-review-chrome-'));
const dev = await startStaticServer(devBuildDir);
const chrome = spawn(findChrome(), ['--headless=new', '--disable-gpu', '--no-sandbox',
  '--remote-debugging-port=' + debugPort, '--user-data-dir=' + userDataDir, 'about:blank'], { stdio: 'ignore', windowsHide: true });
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
    const map = (point) => {
      const world = box.convertToWorldSpaceAR(point);
      const screen = camera.worldToScreen(new cc.Vec3(), world);
      return [rect.left + screen.x/canvas.width*rect.width, rect.bottom-screen.y/canvas.height*rect.height];
    };
    const w = box.width, h = box.height, ax = box.anchorX, ay = box.anchorY;
    return { center: map(new cc.Vec3(w*(0.5-ax), h*(0.5-ay), 0)), w, h };
  };
  if (${JSON.stringify(name)}) {
    const n = all.find((x) => x.name === ${JSON.stringify(name)} && x.activeInHierarchy && x.getComponent(cc.Button));
    if (!n) return null;
    return { name: n.name, text: n.getComponentInChildren(cc.Label)?.string, enabled: n.getComponent(cc.Button).interactable, ...geom(n) };
  }
  const labels = all.filter((x) => x.activeInHierarchy && x.getComponent(cc.Label)).map((x) => ({ name: x.name, text: x.getComponent(cc.Label).string }));
  return { labels };
})()`);
const status = () => cdp.evalJson(`(() => {
  const h = globalThis.__REVIEW_P103__;
  if (!h) return null;
  const s = h.controller.getState();
  return { run: s.runState, storage: s.persistence.status, reason: s.persistence.reason ?? null,
    previewToken: s.corruptMarkerPreview?.confirmation?.token ?? null,
    previewMarker: s.corruptMarkerPreview?.corruptMarkerSha256 ?? null,
    previewSlots: s.corruptMarkerPreview?.slotsSnapshotSha256 ?? null,
    canConfirm: s.canConfirmCorruptMarker, canStandard: s.canRecoverStandard,
    reconfirm: s.activeReconfirmationPrompt, lastRecovery: s.lastRecovery,
    recoverCalls: h.recoverCalls, dialogVisible: h.shell.dialog.isVisible(), dialogText: h.shell.dialog.getSnapshot() };
})()`);
async function click(name, { expectDisabled = false } = {}) {
  const b = await inspect(name);
  check(b, 'No active button ' + name);
  if (!expectDisabled) check(b.enabled, 'Disabled button ' + name + ' ' + JSON.stringify(b));
  const [x, y] = b.center;
  check(x >= 1 && x < 389 && y >= 1 && y < 843, 'Offscreen button ' + JSON.stringify(b));
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(150);
  steps.push({ name, x: Math.round(x), y: Math.round(y), enabled: b.enabled, text: b.text });
  return b;
}
async function test(name, action) {
  steps = [];
  let row;
  try { row = { name, status: 'PASS', detail: await action() }; }
  catch (e) { row = { name, status: 'FAIL', error: e.stack, detail: await status().catch(() => null) }; }
  row.steps = steps;
  await cdp.screenshot(path.join(outDir, name + '.png')).catch(() => {});
  results.push(row);
  console.log(name, row.status, row.error?.split('\n')[0] ?? '');
  fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(results, null, 2));
}

try {
  const target = await waitForDebugEndpoint(debugPort);
  cdp = new Cdp(target.webSocketDebuggerUrl);
  await cdp.waitOpen();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + dev.port + '/' });
  await waitUntil(() => cdp.evalJson('globalThis.__FE002_DEV_HARNESS__?.ready'), 25000, 'dev harness ready');
  await sleep(400);

  await test('A-drift-B-local-refusal-and-UI-updates', async () => {
    await cdp.evalJson(`(async()=>{
      const cc = await System.import('cc');
      const runtime = await System.import('chunks:///_virtual/DevRuntimePorts.ts');
      const { buildValidatedDevConfigPack } = await System.import('chunks:///_virtual/DevConfigFixture.ts');
      const { MainGameShellView } = await System.import('chunks:///_virtual/MainGameShellView.ts');
      const canvas = cc.director.getScene().getChildByName('Canvas');
      const entry = canvas.getComponent('Fe002DevBootEntry');
      entry.shellView.dispose(); entry.shellView.node.active = false;
      const whiteFrame = await new Promise((res, rej) => cc.resources.load('textures/white_pixel/spriteFrame', cc.SpriteFrame, (e, a) => e ? rej(e) : res(a)));
      const { config } = buildValidatedDevConfigPack();
      const valid = runtime.createPrebuiltDevValidLoad(config);
      const domain = 'dev.review.p103.' + Date.now();
      const mk = (token, marker, slots) => runtime.createDevCorruptMarkerPreview({ domain, epoch: valid.epoch, validRevision: valid.revision, token, markerSha256: marker.repeat(64), slotsSnapshotSha256: slots.repeat(64) });
      const pA = mk('reveal-A','1','3'), pB = mk('reveal-B','2','4'), pC = mk('reveal-C','5','6');
      const app = runtime.createIsolatedDevGameApplication({ explicitDevAssembly: true, storageDomain: domain,
        initialLoad: { kind: 'FROZEN', reason: 'TX_STATE_CORRUPT', confirmedFloor: valid.revision,
          backup: { epoch: valid.epoch, revision: valid.revision }, corruptMarkerPreview: pA } });
      app.save.installCorruptMarkerPreview(pA, valid.state);
      const received = [];
      let driftOnRecover = null;
      const original = app.save.recover.bind(app.save);
      app.save.recover = (opts) => {
        received.push({ mode: opts.mode, token: opts.confirmation?.token ?? null });
        if (driftOnRecover) { const p = driftOnRecover; driftOnRecover = null; app.save.installCorruptMarkerPreview(p, valid.state); }
        return original(opts);
      };
      const shell = new MainGameShellView({ whiteFrame, badgeFrame: null }, app.controller, app.router, { enableAutoTicker: false });
      canvas.addChild(shell.node);
      await app.controller.initialize();
      globalThis.__REVIEW_P103__ = {
        shell, controller: app.controller, save: app.save, valid, pA, pB, pC, received,
        get recoverCalls() { return received.length; },
        install: (p) => app.save.installCorruptMarkerPreview(p, valid.state),
        armDriftOnRecover: (p) => { driftOnRecover = p; },
      };
    })()`);
    await sleep(500);
    // 1) Player opens confirm for preview A.
    await click('BtnSaveConfirmCorrupt');
    const dialogA = await status();
    check(dialogA.dialogVisible === true, 'Confirm dialog A not visible');
    // 2) Drift A->B while the A dialog is open.
    await cdp.evalJson('__REVIEW_P103__.install(__REVIEW_P103__.pB)');
    // 3) Player clicks confirm on the stale A dialog.
    await click('BtnDialogConfirm');
    const afterB = await waitUntil(async () => { const s = await status(); return s && s.reason === 'CONCURRENT_RECOVERY_STATE_CHANGED' && s.previewToken === 'reveal-B' && s; }, 12000, 'B published');
    const confirmBtn = await inspect('BtnSaveConfirmCorrupt');
    const stdBtn = await inspect('BtnSaveRecoverStd');
    check(afterB.storage === 'FROZEN', 'storage not frozen after drift: ' + afterB.storage);
    check(afterB.dialogVisible === false, 'stale A dialog must be auto-closed after drift');
    check(confirmBtn.enabled === true, 'reconfirm button must be enabled for B');
    check(stdBtn.enabled === false, 'STANDARD must stay disabled after corrupt-marker drift');
    check(afterB.recoverCalls === 1, 'exactly one backend recover call expected for stale A (backend-side drift refusal), got ' + afterB.recoverCalls);
    return { afterB, confirmBtnEnabled: confirmBtn.enabled, stdEnabled: stdBtn.enabled, recoverCalls: afterB.recoverCalls };
  });

  await test('B-dialog-shows-B-summary-then-drift-C-on-recover', async () => {
    await click('BtnSaveConfirmCorrupt');
    const dialogB = await status();
    check(dialogB.dialogVisible === true, 'reconfirm dialog for B not visible');
    const snapText = JSON.stringify(dialogB.dialogText ?? {});
    check(snapText.includes('2222222222'), 'reconfirm dialog does not expose B marker summary: ' + snapText.slice(0, 400));
    // Arm backend-side drift: B confirmation reaches BE-008, marker switches to C inside recover.
    await cdp.evalJson('__REVIEW_P103__.armDriftOnRecover(__REVIEW_P103__.pC)');
    await click('BtnDialogConfirm');
    const afterC = await waitUntil(async () => { const s = await status(); return s && s.previewToken === 'reveal-C' && s; }, 12000, 'C published');
    const confirmBtn = await inspect('BtnSaveConfirmCorrupt');
    const stdBtn = await inspect('BtnSaveRecoverStd');
    check(afterC.reason === 'CONCURRENT_RECOVERY_STATE_CHANGED', 'C drift reason missing: ' + afterC.reason);
    check(afterC.dialogVisible === false, 'stale B dialog must be auto-closed after drift C');
    check(confirmBtn.enabled === true, 'reconfirm button must stay enabled for C');
    check(stdBtn.enabled === false, 'STANDARD must stay disabled while C preview active');
    check(afterC.recoverCalls === 2, 'exactly two backend recover calls expected (stale A + drifted B), got ' + afterC.recoverCalls);
    const modes = await cdp.evalJson('__REVIEW_P103__.received.map(r=>r.mode)');
    check(modes.every((m) => m === 'CONFIRM_CORRUPT_MARKER'), 'STANDARD bypass attempted: ' + JSON.stringify(modes));
    return { dialogBSummaryHasB: true, afterC, modes };
  });

  await test('old-A-and-STANDARD-attacks-blocked-without-recover-calls', async () => {
    const r = await cdp.evalJson(`(async()=>{
      const h = __REVIEW_P103__;
      const before = h.received.length;
      const oldA = await h.controller.confirmCorruptMarkerRecovery(h.pA.confirmation);
      const std = await h.controller.recoverStandard();
      return { before, after: h.received.length, oldA, std, modes: h.received.map(x=>x.mode) };
    })()`);
    check(r.oldA.outcome === 'FAILED' && r.oldA.reason === 'CONCURRENT_RECOVERY_STATE_CHANGED', 'old A not rejected');
    check(r.std.outcome === 'FAILED', 'STANDARD not rejected while corrupt preview active: ' + JSON.stringify(r.std));
    check(r.after === r.before, 'rejected attacks must not reach backend recover');
    return r;
  });

  await test('manual-C-confirm-recovers-to-running', async () => {
    await click('BtnSaveConfirmCorrupt');
    const dialogC = await status();
    check(dialogC.dialogVisible === true, 'dialog C not visible');
    const snapText = JSON.stringify(dialogC.dialogText ?? {});
    check(snapText.includes('5555555555'), 'dialog C does not show C marker summary');
    await click('BtnDialogConfirm');
    const done = await waitUntil(async () => { const s = await status(); return s && (s.storage === 'READY' || s.run === 'RUNNING') && s; }, 15000, 'READY after C confirm');
    check(done.run === 'RUNNING' && done.storage === 'READY', 'not RUNNING/READY after manual C confirm: ' + JSON.stringify(done));
    check(done.canConfirm === false, 'confirm must be disabled after recovery');
    check(done.lastRecovery?.outcome === 'RECOVERED_VALID', 'lastRecovery not RECOVERED_VALID: ' + JSON.stringify(done.lastRecovery));
    check(done.dialogVisible === false, 'dialog still visible after recovery');
    const modes = await cdp.evalJson('__REVIEW_P103__.received.map(r=>r.mode)');
    check(modes.every((m) => m === 'CONFIRM_CORRUPT_MARKER'), 'non-confirm mode reached backend: ' + JSON.stringify(modes));
    return { done, modes };
  });

  await test('non-corrupt-standard-recovery-still-works', async () => {
    await cdp.evalJson(`(async()=>{
      const h = __REVIEW_P103__;
      h.shell.dispose();
    })()`);
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + dev.port + '/' });
    await waitUntil(() => cdp.evalJson('globalThis.__FE002_DEV_HARNESS__?.ready'), 25000, 'dev harness reload');
    await sleep(300);
    await cdp.evalJson(`(async()=>{
      const cc = await System.import('cc');
      const runtime = await System.import('chunks:///_virtual/DevRuntimePorts.ts');
      const { MainGameShellView } = await System.import('chunks:///_virtual/MainGameShellView.ts');
      const canvas = cc.director.getScene().getChildByName('Canvas');
      const entry = canvas.getComponent('Fe002DevBootEntry');
      entry.shellView.dispose(); entry.shellView.node.active = false;
      const whiteFrame = await new Promise((res, rej) => cc.resources.load('textures/white_pixel/spriteFrame', cc.SpriteFrame, (e, a) => e ? rej(e) : res(a)));
      const app = runtime.createIsolatedDevGameApplication({ explicitDevAssembly: true, storageDomain: 'dev.review.p103.standard' });
      const received = [];
      const original = app.save.recover.bind(app.save);
      app.save.recover = (opts) => { received.push(opts.mode); return original(opts); };
      const shell = new MainGameShellView({ whiteFrame, badgeFrame: null }, app.controller, app.router, { enableAutoTicker: false });
      canvas.addChild(shell.node);
      await app.controller.initialize();
      app.save.setNextCommitFault({ kind: 'UNCERTAIN', detail: 'REVIEW_P103_NON_CORRUPT' });
      await app.controller.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
      // Snapshot after fault; UI button states are rendered through subscription.
      globalThis.__REVIEW_P103__ = { shell, controller: app.controller, save: app.save, received, get recoverCalls() { return received.length; },
        getSnapshot: () => shell.getSnapshot(), getControllerState: () => app.controller.getState() };
    })()`);
    await sleep(500);
    const s1 = await cdp.evalJson('(() => { const h = __REVIEW_P103__; const c = h.getControllerState(); return { storage: c.persistence.status, canStd: c.canRecoverStandard, canConfirm: c.canConfirmCorruptMarker }; })()');
    check(s1.storage === 'FROZEN', 'expected FROZEN after uncertain commit');
    check(s1.canStd === true && s1.canConfirm === false, 'non-corrupt freeze must allow STANDARD only: ' + JSON.stringify(s1));
    // Navigate to reports via real navigation button then click STANDARD.
    await click('NavBtn_reports');
    await waitUntil(async () => (await cdp.evalJson('__REVIEW_P103__.getSnapshot().route')) === 'reports', 8000, 'reports route');
    const stdBtn = await inspect('BtnSaveRecoverStd');
    check(stdBtn.enabled === true, 'STANDARD button must be enabled for non-corrupt freeze');
    await click('BtnSaveRecoverStd');
    const done = await waitUntil(async () => { const s = await cdp.evalJson('(() => { const c = __REVIEW_P103__.getControllerState(); return { run: c.runState, storage: c.persistence.status }; })()'); return s.storage === 'READY' && s; }, 15000, 'standard recovery READY');
    const modes = await cdp.evalJson('__REVIEW_P103__.received.slice()');
    check(modes.includes('STANDARD'), 'STANDARD recover not invoked: ' + JSON.stringify(modes));
    return { s1, done, modes };
  });
} finally {
  if (cdp) {
    fs.writeFileSync(path.join(outDir, 'chrome-errors.json'), JSON.stringify(cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error')), null, 2));
    cdp.close();
  }
  chrome.kill(); dev.server.close();
}
if (results.some((r) => r.status === 'FAIL')) process.exitCode = 1;
