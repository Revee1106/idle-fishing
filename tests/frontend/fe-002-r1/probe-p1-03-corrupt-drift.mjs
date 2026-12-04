/**
 * FE-002-R1 P1-03 Real Cocos Web Chrome Probe: Corrupt Marker Drift Reconfirmation.
 *
 * Uses REAL Chrome CDP + REAL mouse clicks (Input.dispatchMouseEvent) against
 * `apps/game-client/build/web-mobile-fe002-dev` (REAL BE-008 createGameApplication +
 * createProductionFishingEngine + controlled DevMemorySaveRepository).
 *
 * Modes:
 *   --mode=red   : Captures pre-fix failure (CONCURRENT_RECOVERY_STATE_CHANGED disables BtnSaveConfirmCorrupt & enables BtnSaveRecoverStd)
 *   --mode=green : Verifies post-fix behavior (A -> drift B -> UI shows B & keeps BtnSaveConfirmCorrupt enabled & BtnSaveRecoverStd disabled -> drift C -> manual confirm C -> READY)
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const devBuildDir = path.join(repoRoot, 'apps/game-client/build/web-mobile-fe002-dev');
const modeArg = process.argv.find((a) => a.startsWith('--mode='));
const mode = modeArg ? modeArg.slice('--mode='.length) : 'green';
const outDirArg = process.argv.find((a) => a.startsWith('--out-dir='));
const outDir = outDirArg
  ? path.resolve(repoRoot, outDirArg.slice('--out-dir='.length))
  : path.join(
      repoRoot,
      mode === 'red'
        ? 'reports/frontend/FE-002-R1/evidence/red'
        : 'reports/frontend/FE-002-R1/evidence/green/ui-corrupt-drift'
    );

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
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (ok, cause) => {
  if (!ok) throw new Error(cause);
};

fs.mkdirSync(outDir, { recursive: true });
const debugPort = 9830 + Math.floor(Math.random() * 120);
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fe002-r1-corrupt-'));
const dev = await startStaticServer(devBuildDir);
const chrome = spawn(
  findChrome(),
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--remote-debugging-port=' + debugPort,
    '--user-data-dir=' + userDataDir,
    'about:blank',
  ],
  { stdio: 'ignore', windowsHide: true }
);

let cdp = null;
const results = { mode, executedAtUtc: new Date().toISOString(), steps: [] };
try {
  const target = await waitForDebugEndpoint(debugPort);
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
        return {
          center: map(new cc.Vec3(w * (0.5 - ax), h * (0.5 - ay), 0)),
          w, h
        };
      };
      const buttons = all.filter(n => n.activeInHierarchy && n.getComponent(cc.Button))
        .map(n => ({ name: n.name, text: n.getComponentInChildren(cc.Label)?.string, enabled: n.getComponent(cc.Button).interactable, ...geom(n) }));
      if (${JSON.stringify(name ?? null)}) return buttons.find(b => b.name === ${JSON.stringify(name ?? null)}) ?? null;
      const labels = all.filter(n => n.activeInHierarchy && n.getComponent(cc.Label))
        .map(n => ({ name: n.name, text: n.getComponent(cc.Label).string }));
      return { buttons, labels };
    })()`);

  const click = async (name) => {
    const b = await inspect(name);
    check(b, 'No active button ' + name);
    check(b.enabled, 'Disabled button ' + name + ' ' + JSON.stringify(b));
    const [x, y] = b.center;
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(150);
    results.steps.push({ clicked: name, x, y, enabled: b.enabled, text: b.text });
    return b;
  };

  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + dev.port + '/' });
  await waitUntil(() => cdp.evalJson('Boolean(globalThis.__FE002_DEV_HARNESS__?.ready)'), 25000, '__FE002_DEV_HARNESS__');

  await cdp.evalJson(`(async () => {
    const cc = await System.import('cc');
    const runtime = await System.import('chunks:///_virtual/DevRuntimePorts.ts');
    const { buildValidatedDevConfigPack } = await System.import('chunks:///_virtual/DevConfigFixture.ts');
    const { MainGameShellView } = await System.import('chunks:///_virtual/MainGameShellView.ts');
    const canvas = cc.director.getScene().getChildByName('Canvas');
    const entry = canvas.getComponent('Fe002DevBootEntry');
    const whiteFrame = await new Promise((resolve, reject) =>
      cc.resources.load('textures/white_pixel/spriteFrame', cc.SpriteFrame, (err, asset) => err ? reject(err) : resolve(asset)));
    entry.shellView.dispose();
    entry.shellView.node.active = false;

    const { config } = buildValidatedDevConfigPack();
    const valid = runtime.createPrebuiltDevValidLoad(config);
    const domain = 'dev.audit.corrupt-drift';
    const mkPreview = (token, markerChar, slotsChar) => runtime.createDevCorruptMarkerPreview({
      domain,
      epoch: valid.epoch,
      validRevision: valid.revision,
      token,
      markerSha256: markerChar.repeat(64),
      slotsSnapshotSha256: slotsChar.repeat(64),
    });
    const pA = mkPreview('audit-v1', '1', '3');
    const pB = mkPreview('audit-v2', '2', '4');
    const pC = mkPreview('audit-v3', '5', '6');

    const b = runtime.createIsolatedDevGameApplication({
      explicitDevAssembly: true,
      storageDomain: domain,
      initialLoad: {
        kind: 'FROZEN',
        reason: 'TX_STATE_CORRUPT',
        confirmedFloor: valid.revision,
        backup: { epoch: valid.epoch, revision: valid.revision },
        corruptMarkerPreview: pA,
      },
    });
    b.save.installCorruptMarkerPreview(pA, valid.state);
    const received = [];
    const originalRecover = b.save.recover.bind(b.save);
    b.save.recover = (opts) => {
      received.push({ mode: opts.mode, confirmation: opts.confirmation });
      return originalRecover(opts);
    };
    const shell = new MainGameShellView({ whiteFrame, badgeFrame: null }, b.controller, b.router, { enableAutoTicker: false });
    canvas.addChild(shell.node);
    await b.controller.initialize();
    globalThis.__R1_CORRUPT__ = {
      getSnapshot: () => shell.getSnapshot(),
      getControllerState: () => b.controller.getState(),
      driftToB: () => b.save.installCorruptMarkerPreview(pB, valid.state),
      driftToC: () => b.save.installCorruptMarkerPreview(pC, valid.state),
      received,
      pA, pB, pC,
    };
  })()`);

  await sleep(500);
  await click('BtnSaveConfirmCorrupt');
  await waitUntil(() => inspect('BtnDialogConfirm'), 8000, 'dialog A visible');
  await cdp.evalJson('__R1_CORRUPT__.driftToB()');
  await click('BtnDialogConfirm');

  const afterDriftB = await waitUntil(
    () =>
      cdp.evalJson(`(() => {
        const s = __R1_CORRUPT__.getControllerState();
        return s.lastRecovery?.reason === 'CONCURRENT_RECOVERY_STATE_CHANGED'
          ? {
              persistence: s.persistence,
              lastRecovery: s.lastRecovery,
              reconfirm: s.activeReconfirmationPrompt,
              canConfirm: s.canConfirmCorruptMarker,
              canStandard: s.canRecoverStandard,
              corruptMarkerPreview: s.corruptMarkerPreview,
              received: __R1_CORRUPT__.received,
            }
          : null;
      })()`),
    8000,
    'drift B recorded'
  );

  const btnConfirmB = await inspect('BtnSaveConfirmCorrupt');
  const btnStdB = await inspect('BtnSaveRecoverStd');
  const viewAfterB = await inspect();

  Object.assign(results, {
    afterDriftB,
    btnConfirmAfterDriftB: btnConfirmB,
    btnStdAfterDriftB: btnStdB,
    persistenceCardTextAfterB: viewAfterB.labels.find((l) => l.text.includes('存档状态'))?.text ?? null,
  });

  if (mode === 'red') {
    await cdp.screenshot(path.join(outDir, 'red-drift-disables-reconfirm.png'));
    results.reproducedFailure = !btnConfirmB.enabled && btnStdB.enabled;
  } else {
    check(btnConfirmB.enabled === true, 'BtnSaveConfirmCorrupt MUST stay enabled after drift B');
    check(btnStdB.enabled === false, 'BtnSaveRecoverStd MUST stay disabled when valid preview B exists');
    check(
      afterDriftB.corruptMarkerPreview?.confirmation?.token === 'audit-v2',
      'Preview B token must be audit-v2'
    );
    check(afterDriftB.reconfirm?.reason === 'CONCURRENT_RECOVERY_STATE_CHANGED', 'Reconfirmation prompt must be active');
    await cdp.screenshot(path.join(outDir, 'green-01-drift-B-reconfirm-ready.png'));

    // Second drift: B -> C while dialog for B is open
    await click('BtnSaveConfirmCorrupt');
    const dialogB = await inspect();
    const dialogBodyB = dialogB.labels.find((l) => l.text.includes('audit-v2') || l.text.includes('22222222'))?.text ?? '';
    check(dialogBodyB.includes('22222222'), 'Dialog B must show preview B marker hash 2222... Got: ' + dialogBodyB);
    await cdp.evalJson('__R1_CORRUPT__.driftToC()');
    await click('BtnDialogConfirm');

    const afterDriftC = await waitUntil(
      () =>
        cdp.evalJson(`(() => {
          const s = __R1_CORRUPT__.getControllerState();
          return s.corruptMarkerPreview?.confirmation?.token === 'audit-v3'
            ? {
                persistence: s.persistence,
                lastRecovery: s.lastRecovery,
                reconfirm: s.activeReconfirmationPrompt,
                canConfirm: s.canConfirmCorruptMarker,
                canStandard: s.canRecoverStandard,
                corruptMarkerPreview: s.corruptMarkerPreview,
                received: __R1_CORRUPT__.received,
              }
            : null;
        })()`),
      8000,
      'drift C recorded'
    );
    const btnConfirmC = await inspect('BtnSaveConfirmCorrupt');
    const btnStdC = await inspect('BtnSaveRecoverStd');
    check(btnConfirmC.enabled === true, 'BtnSaveConfirmCorrupt MUST stay enabled after drift C');
    check(btnStdC.enabled === false, 'BtnSaveRecoverStd MUST stay disabled after drift C');
    await cdp.screenshot(path.join(outDir, 'green-02-drift-C-reconfirm-ready.png'));

    // Player manually confirms C -> recovers to READY
    await click('BtnSaveConfirmCorrupt');
    const dialogC = await inspect();
    const dialogBodyC = dialogC.labels.find((l) => l.text.includes('55555555'))?.text ?? '';
    check(dialogBodyC.includes('55555555'), 'Dialog C must show preview C marker hash 5555...');
    await click('BtnDialogConfirm');

    const recovered = await waitUntil(
      () =>
        cdp.evalJson(`(() => {
          const s = __R1_CORRUPT__.getControllerState();
          return s.persistence.status === 'READY' && s.runState === 'RUNNING'
            ? {
                runState: s.runState,
                persistence: s.persistence,
                lastRecovery: s.lastRecovery,
                received: __R1_CORRUPT__.received,
              }
            : null;
        })()`),
      8000,
      'recovered READY after manual C confirmation'
    );
    await cdp.screenshot(path.join(outDir, 'green-03-recovered-READY.png'));
    Object.assign(results, { afterDriftC, recovered });
  }

  results.consoleErrors = cdp.events.filter(
    (e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Runtime.consoleAPICalled' && e.params?.type === 'error')
  );
  check(results.consoleErrors.length === 0, 'Zero console errors/exceptions required');
} finally {
  if (cdp) cdp.close();
  chrome.kill();
  dev.server.close();
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  } catch {}
}

const outJson = path.join(outDir, mode === 'red' ? 'red-corrupt-drift-ui.json' : 'green-corrupt-drift-ui.json');
fs.writeFileSync(outJson, JSON.stringify(results, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ mode, outJson, reproducedFailure: results.reproducedFailure, recovered: results.recovered?.runState }, null, 2));
