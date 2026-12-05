/**
 * FE-001 Real Cocos Web Build Chrome E2E & Two-Viewport Safe-Area Verifier.
 *
 * Launches isolated headless Chrome against the ACTUAL compiled apps/game-client/build/web-mobile
 * via Chrome DevTools Protocol (CDP, zero external dependencies).
 *
 * Verifies inside the compiled Cocos 3.8.8 Web bundle:
 * 1. Production entry (FormalAppEntry.ts) stays PRODUCTION_UNBOUND with zero silent mock fallback.
 * 2. Code-First FormalShellView mounts cleanly in live Cocos Canvas under explicit dev mock.
 * 3. Two viewports + safe-area checks with real screenshots:
 *    - Portrait mobile (390x844, safe-area top=47, bottom=34): Home + online BAIT_REWARD_OVERFLOW,
 *      Corrupt-marker CONCURRENT_RECOVERY_STATE_CHANGED re-preview, DELETED startNewGame gate.
 *    - Landscape mobile (844x390, safe-area left=44, right=44): Reports + OfflineReport.acc.baitOverflow summary.
 * 4. Zero console errors & zero uncaught exceptions.
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const buildDirArg = process.argv.find((a) => a.startsWith('--build-dir='));
const webBuildDir = buildDirArg
  ? path.resolve(repoRoot, buildDirArg.slice('--build-dir='.length))
  : process.env.VERIFY_FE001_BUILD_DIR
    ? path.resolve(repoRoot, process.env.VERIFY_FE001_BUILD_DIR)
    : path.join(repoRoot, 'apps/game-client/build/web-mobile-fe001-dev');
if (!fs.existsSync(webBuildDir) || !fs.existsSync(path.join(webBuildDir, 'src/settings.json'))) {
  console.error(
    `[FE-001 Web E2E] FAIL: FE-001 dev/historical Web build not found at ${webBuildDir}. ` +
      `Build it with: node apps/game-client/scripts/build-cocos.mjs web-mobile-fe001-dev ` +
      `(or pass --build-dir=<path>, e.g. historical FE-001 baseline 85964bb).`
  );
  process.exit(1);
}
{
  const settings = JSON.parse(fs.readFileSync(path.join(webBuildDir, 'src/settings.json'), 'utf8'));
  const launchScene = settings?.launch?.launchScene || '';
  if (!launchScene.includes('Boot.scene')) {
    console.error(
      `[FE-001 Web E2E] FAIL: Target ${webBuildDir} launchScene is "${launchScene}" instead of FE-001 Boot.scene. ` +
        `Formal apps/game-client/build/web-mobile uses MainGame.scene; use build/web-mobile-fe001-dev or --build-dir=...`
    );
    process.exit(1);
  }
}
const outDirArg = process.argv.find((a) => a.startsWith('--out-dir='));
const evidenceDir = outDirArg
  ? path.resolve(repoRoot, outDirArg.slice('--out-dir='.length))
  : path.join(repoRoot, 'reports/frontend/FE-001-REWORK-03/evidence/fe-web');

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

if (!fs.existsSync(path.join(webBuildDir, 'index.html'))) {
  console.error('[FE-001 Web E2E] FAIL: build/web-mobile/index.html missing:', webBuildDir);
  process.exit(1);
}

const assertions = [];
const failures = [];
function assertCheck(name, condition, detail) {
  assertions.push({ name, status: condition ? 'PASS' : 'FAIL', detail });
  if (!condition) failures.push(`${name}: ${detail}`);
}

const chromeExe = findChrome();
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fe001-web-chrome-'));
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
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ],
  { stdio: 'ignore', windowsHide: true }
);

let cdp = null;
const report = {
  host: { chromeExe, url: baseUrl, portrait: '390x844', landscape: '844x390' },
  consoleErrors: [],
  uncaughtExceptions: [],
  screenshots: [],
  checks: {},
  assertions: [],
  failures: [],
};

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

  await cdp.send('Page.navigate', { url: baseUrl });
  await waitUntil(() => cdp.evalJson(`Boolean(globalThis.__SPIKE_HARNESS__ && globalThis.__SPIKE_HARNESS__.ready)`), 25000, 'BootEntry ready');
  await new Promise((r) => setTimeout(r, 600));

  const collectErrors = () => {
    for (const ev of cdp.events) {
      if (ev.method === 'Runtime.exceptionThrown') {
        report.uncaughtExceptions.push(ev.params?.exceptionDetails?.text || JSON.stringify(ev.params));
      } else if (ev.method === 'Runtime.consoleAPICalled' && ev.params?.type === 'error') {
        const msg = (ev.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        report.consoleErrors.push(msg);
      }
    }
    cdp.events.length = 0;
  };

  // 1. Verify production entry stays PRODUCTION_UNBOUND inside real compiled Web bundle
  const prodCheck = await cdp.evalJson(`(async () => {
    const entryMod = await System.import('chunks:///_virtual/FormalAppEntry.ts');
    const prod = entryMod.createProductionAppShell(null);
    const initRes = await prod.controller.initialize();
    const cmdRes = await prod.controller.dispatchCommand({ type: 'START_FISHING' });
    const out = {
      bindingMode: prod.bindingMode,
      bound: prod.controller.getState().bound,
      initOk: initRes.ok,
      cmdOk: cmdRes.ok,
    };
    prod.controller.destroy();
    prod.router.destroy();
    return out;
  })()`);
  report.checks.productionEntry = prodCheck;
  assertCheck(
    'fe001_web_production_entry_unbound_no_mock_fallback',
    prodCheck.bindingMode === 'PRODUCTION_UNBOUND' &&
      prodCheck.bound === false &&
      prodCheck.initOk === false &&
      prodCheck.cmdOk === false,
    JSON.stringify(prodCheck)
  );

  // 2. Mount Code-First FormalShellView in live Cocos Canvas on Portrait (390x844, safe-area top=47, bottom=34)
  const portraitHome = await cdp.evalJson(`(async () => {
    const cc = globalThis.cc;
    const mockMod = await System.import('chunks:///_virtual/MockApplicationApi.ts');
    const viewMod = await System.import('chunks:///_virtual/FormalShellView.ts');
    const factoryMod = await System.import('chunks:///_virtual/CodeFirstFactory.ts');

    const canvas = cc.director.getScene().getChildByName('Canvas');
    // Hide S0 spike container cleanly so FE-001 FormalShellView renders without S0 bleed-through
    const spikeRoot = canvas.getChildByName('CodeFirstRoot') || canvas.getChildByName('SpikeRoot');
    if (spikeRoot) spikeRoot.active = false;

    const rep = mockMod.createSampleOfflineReport('epoch.mock.1:report:1', {
      'bait.worm': { granted: '2', overflow: '5' },
      'bait.shrimp': { granted: '0', overflow: '3' },
    });
    const shell = mockMod.createExplicitDevMockShell({
      explicitDevMock: true,
      scenario: { initialReports: [rep] },
    });

    const whiteFrame = factoryMod.createSolidSpriteFrame ? null : null;
    // Reuse white spriteFrame from loaded resources
    const loadedWhite = await new Promise((resolve) => {
      cc.resources.load('textures/white_pixel/spriteFrame', cc.SpriteFrame, (err, sf) => resolve(err ? null : sf));
    });
    const view = new viewMod.FormalShellView(
      { whiteFrame: loadedWhite, badgeFrame: null },
      shell.controller,
      shell.router,
      { visibleWidth: 390, visibleHeight: 844 },
      { top: 47, bottom: 34 }
    );
    canvas.addChild(view.node);
    globalThis.__FE001_WEB_TEST__ = { shell, view, mockMod };

    await shell.controller.initialize();
    await shell.controller.dispatchCommand({ type: 'START_FISHING' });
    shell.mock.simulateOnlineBaitOverflow('bait.worm', '1', '4', true);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return view.getSnapshot();
  })()`);
  report.checks.portraitHome = portraitHome;
  const shotPortraitHome = path.join(evidenceDir, 'fe001-web-portrait-home-overflow.png');
  await cdp.screenshot(shotPortraitHome);
  report.screenshots.push(path.relative(repoRoot, shotPortraitHome).replace(/\\/g, '/'));
  assertCheck(
    'fe001_web_portrait_home_and_online_overflow',
    portraitHome.route === 'home' &&
      portraitHome.layout.orientation === 'PORTRAIT' &&
      portraitHome.layout.buttonsReachable === true &&
      portraitHome.layout.bannerVisible === true &&
      portraitHome.startFishingEnabled === true &&
      portraitHome.noticeText.includes('BAIT_REWARD_OVERFLOW') &&
      portraitHome.noticeText.includes('overflow=4'),
    JSON.stringify(portraitHome)
  );

  // 3. Corrupt-marker preview + CONCURRENT_RECOVERY_STATE_CHANGED drift in real Web bundle
  const portraitRecovery = await cdp.evalJson(`(async () => {
    const { shell, view, mockMod } = globalThis.__FE001_WEB_TEST__;
    const p1 = mockMod.createMockCorruptMarkerPreview({
      markerSha256: 'sha256-m1',
      validRevision: '5',
      slotsSnapshotSha256: 'sha256-s5',
      token: 'tok-1',
    });
    const p2 = mockMod.createMockCorruptMarkerPreview({
      markerSha256: 'sha256-m1',
      validRevision: '6',
      slotsSnapshotSha256: 'sha256-s6',
      token: 'tok-2',
    });
    shell.mock.installCorruptMarkerFreeze(p1, '5');
    shell.mock.simulateConcurrentCorruptMarkerDrift(p2);
    const driftRes = await shell.controller.confirmCorruptMarkerRecovery();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { driftRes, snap: view.getSnapshot() };
  })()`);
  report.checks.portraitRecovery = portraitRecovery;
  const shotRecovery = path.join(evidenceDir, 'fe001-web-portrait-corrupt-drift.png');
  await cdp.screenshot(shotRecovery);
  report.screenshots.push(path.relative(repoRoot, shotRecovery).replace(/\\/g, '/'));
  assertCheck(
    'fe001_web_corrupt_marker_concurrent_drift_repreview',
    portraitRecovery.driftRes.outcome === 'FAILED' &&
      portraitRecovery.driftRes.reason === 'CONCURRENT_RECOVERY_STATE_CHANGED' &&
      portraitRecovery.snap.route === 'recovery' &&
      portraitRecovery.snap.startFishingEnabled === false &&
      portraitRecovery.snap.confirmCorruptEnabled === true &&
      portraitRecovery.snap.detailText.includes('CONCURRENT_RECOVERY_STATE_CHANGED'),
    JSON.stringify(portraitRecovery)
  );

  // 4. Confirm refreshed preview -> delete -> DELETED startNewGame gate -> startNewGame -> Landscape Reports view
  const deletedPart = await cdp.evalJson(`(async () => {
    const { shell, view } = globalThis.__FE001_WEB_TEST__;
    const rec2 = await shell.controller.confirmCorruptMarkerRecovery();
    const delChallenge = await shell.mock.requestDelete();
    await shell.mock.confirmDelete(delChallenge.data.token);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const deletedSnap = view.getSnapshot();

    const newGameRes = await shell.controller.startNewGame();
    shell.router.navigate('reports');
    return { rec2Outcome: rec2.outcome, deletedSnap, newGameOk: newGameRes.ok };
  })()`);

  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 844,
    height: 390,
    deviceScaleFactor: 2,
    mobile: true,
  });
  await new Promise((r) => setTimeout(r, 350));
  const autoLandscapeSnap = await cdp.evalJson(`(() => {
    const { view } = globalThis.__FE001_WEB_TEST__;
    return view.getSnapshot();
  })()`);
  const landscapeSnap = await cdp.evalJson(`(async () => {
    const { view } = globalThis.__FE001_WEB_TEST__;
    view.applyViewport({ visibleWidth: 844, visibleHeight: 390 }, { top: 0, bottom: 21, left: 44, right: 44 });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return view.getSnapshot();
  })()`);
  const backFromReports = await cdp.evalJson(`(async () => {
    const { shell, view } = globalThis.__FE001_WEB_TEST__;
    const before = { route: view.getSnapshot().route, backEnabled: view.getSnapshot().backEnabled };
    shell.router.back();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const after = { route: view.getSnapshot().route, backEnabled: view.getSnapshot().backEnabled };
    shell.router.navigate('reports');
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { before, after };
  })()`);
  const deletedAndLandscape = { ...deletedPart, autoLandscapeSnap, landscapeSnap, backFromReports };
  const shotLandscape = path.join(evidenceDir, 'fe001-web-landscape-reports-overflow.png');
  await cdp.screenshot(shotLandscape);
  report.screenshots.push(path.relative(repoRoot, shotLandscape).replace(/\\/g, '/'));

  // Clean teardown & destroy check (verifying direct view.node.destroy() auto-detaches view cleanly)
  const teardown = await cdp.evalJson(`(async () => {
    const { shell, view } = globalThis.__FE001_WEB_TEST__;
    view.node.destroy();
    await new Promise((r) => setTimeout(r, 150));
    const viewDestroyedByNode = view.getSnapshot().destroyed;
    shell.controller.destroy();
    shell.router.destroy();
    delete globalThis.__FE001_WEB_TEST__;
    return {
      viewDestroyed: viewDestroyedByNode,
      controllerDestroyed: shell.controller.isDestroyed(),
      routerDisposed: shell.router.isDisposed(),
      remainingAppSubs: shell.mock.getSubscriberCount(),
    };
  })()`);
  report.checks.deletedAndLandscape = deletedAndLandscape;
  report.checks.teardown = teardown;

  assertCheck(
    'fe001_web_deleted_start_new_game_and_landscape_reports',
    deletedAndLandscape.rec2Outcome === 'RECOVERED_VALID' &&
      deletedAndLandscape.deletedSnap.route === 'deleted' &&
      deletedAndLandscape.deletedSnap.startNewGameEnabled === true &&
      deletedAndLandscape.deletedSnap.startFishingEnabled === false &&
      deletedAndLandscape.newGameOk === true &&
      deletedAndLandscape.autoLandscapeSnap.layout.orientation === 'LANDSCAPE' &&
      deletedAndLandscape.backFromReports.before.route === 'reports' &&
      deletedAndLandscape.backFromReports.before.backEnabled === true &&
      deletedAndLandscape.backFromReports.after.route === 'home' &&
      deletedAndLandscape.backFromReports.after.backEnabled === false &&
      deletedAndLandscape.landscapeSnap.route === 'reports' &&
      deletedAndLandscape.landscapeSnap.layout.orientation === 'LANDSCAPE' &&
      deletedAndLandscape.landscapeSnap.layout.buttonsReachable === true &&
      deletedAndLandscape.landscapeSnap.noticeText.includes('Offline Report Bait Overflow'),
    JSON.stringify({
      rec2: deletedAndLandscape.rec2Outcome,
      deletedRoute: deletedAndLandscape.deletedSnap.route,
      deletedNewGameBtn: deletedAndLandscape.deletedSnap.startNewGameEnabled,
      newGameOk: deletedAndLandscape.newGameOk,
      autoLandscapeOrient: deletedAndLandscape.autoLandscapeSnap.layout.orientation,
      backFromReports: deletedAndLandscape.backFromReports,
      landscapeOrient: deletedAndLandscape.landscapeSnap.layout.orientation,
    })
  );
  assertCheck(
    'fe001_web_destroy_teardown_zero_subscribers',
    teardown.viewDestroyed === true &&
      teardown.controllerDestroyed === true &&
      teardown.routerDisposed === true &&
      teardown.remainingAppSubs === 0,
    JSON.stringify(teardown)
  );

  // 5. REWORK-02 Real Chrome CDP Pointer & Touch Gesture Invariants (R2-02, R2-03) via zero-backend-gate ControlledApi
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await new Promise((r) => setTimeout(r, 250));
  const r2Setup = await cdp.evalJson(`(async () => {
    const cc = globalThis.cc;
    const entryMod = await System.import('chunks:///_virtual/FormalAppEntry.ts');
    const viewMod = await System.import('chunks:///_virtual/FormalShellView.ts');
    const mockMod = await System.import('chunks:///_virtual/MockApplicationApi.ts');
    const baseRead = new mockMod.MockApplicationApi().read;
    const ready = { status: 'READY', identity: { generation: '1', epoch: 'r2-web' }, revision: '1' };
    const state = { runState: 'RUNNING', persistence: ready, revision: '10', nextSeq: '4' };
    const listeners = new Set();
    const calls = [];
    const pending = [];
    function waiting(method, arg) {
      calls.push({ method, arg });
      return new Promise((resolve, reject) => pending.push({ method, arg, resolve, reject }));
    }
    function publish(patch) {
      Object.assign(state, patch);
      for (const fn of Array.from(listeners)) {
        fn({ ...state, reasons: ['RUN_STATE_CHANGED', 'PERSISTENCE_CHANGED'] });
      }
    }
    const api = {
      read: {
        ...baseRead,
        commandMetadata: () => ({ runState: state.runState, revision: state.revision, nextSeq: state.nextSeq }),
        player: () => ({ ...baseRead.player(), revision: state.revision }),
        persistence: () => state.persistence,
      },
      initialize: async () => ({ ok: true, data: { state: state.runState, revision: state.revision, reportIds: [] } }),
      subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
      dispatch: (arg) => waiting('dispatch', arg),
      recoverSave: (arg) => waiting('recoverSave', arg),
      startNewGame: () => waiting('startNewGame'),
      onHide: async () => { calls.push({ method: 'onHide' }); return { ok: true, data: undefined }; },
      onShow: async () => { calls.push({ method: 'onShow' }); return { ok: true, data: undefined }; },
      tick: () => waiting('tick'),
      requestDelete: () => waiting('requestDelete'),
      confirmDelete: (arg) => waiting('confirmDelete', arg),
    };
    const mkPreview = (letter, rev = '5') => {
      const identity = { generation: '1', epoch: 'web-' + letter };
      const marker = letter.repeat(64);
      const slots = (letter === 'a' ? 'c' : 'd').repeat(64);
      return {
        canConfirmRecovery: true,
        domain: 'idle_fishing_formal',
        identity,
        corruptMarkerSha256: marker,
        verifiedRevision: rev,
        slotsSnapshotSha256: slots,
        warning: 'Web checkpoint ' + letter,
        confirmation: {
          token: 'web-tok-' + letter,
          binding: {
            domain: 'idle_fishing_formal',
            identity,
            expectedCorruptMarkerSha256: marker,
            expectedValidRevision: rev,
            expectedSlotsSnapshotSha256: slots,
          },
        },
      };
    };
    const shell = entryMod.createProductionAppShell(api);
    const canvas = cc.director.getScene().getChildByName('Canvas');
    const whiteFrame = await new Promise((resolve) => {
      cc.resources.load('textures/white_pixel/spriteFrame', cc.SpriteFrame, (err, sf) => resolve(err ? null : sf));
    });
    const view = new viewMod.FormalShellView(
      { whiteFrame, badgeFrame: null },
      shell.controller,
      shell.router,
      { visibleWidth: 390, visibleHeight: 844 },
      { top: 47, bottom: 34 }
    );
    canvas.addChild(view.node);
    await shell.controller.initialize();
    const frozenOf = (p) => ({ status: 'FROZEN', reason: 'TX_STATE_CORRUPT', confirmedFloor: '2', backupRevision: p.verifiedRevision, corruptMarkerPreview: p });
    const pubPreview = (letter) => publish({ runState: 'RECOVERING', persistence: frozenOf(mkPreview(letter)) });
    const box = (name) => {
      const b = view.node.getComponentsInChildren(cc.Button).find((x) => x.node.name === 'BtnFormal' + name);
      const cam = canvas.getComponent(cc.Canvas).cameraComponent;
      const s = cam.worldToScreen(b.node.getWorldPosition());
      const rect = document.getElementById('GameCanvas').getBoundingClientRect();
      const d = cc.view.getDevicePixelRatio();
      return { x: rect.left + s.x / d, y: rect.top + rect.height - s.y / d, interactable: b.interactable };
    };
    pubPreview('a');
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    globalThis.__FE001_R2_WEB__ = { shell, view, state, calls, pending, publish, mkPreview, frozenOf, pubPreview, box };
    return { target: box('ConfirmCorrupt'), std: box('RecoverStandard') };
  })()`);

  const delay = (ms) => new Promise((r) => setTimeout(r, ms));
  const mouseEvt = (type, pt, extra = {}) =>
    cdp.send('Input.dispatchMouseEvent', { type, x: pt.x, y: pt.y, button: 'left', clickCount: 1, ...extra });
  const touchEvt = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const getRecoverCalls = () => cdp.evalJson(`globalThis.__FE001_R2_WEB__.calls.filter((c) => c.method === 'recoverSave')`);
  const settlePending = async () => {
    await cdp.evalJson(`(() => { for (const p of globalThis.__FE001_R2_WEB__.pending.splice(0)) p.resolve({ outcome: 'FAILED', reason: 'IO_UNAVAILABLE' }); })()`);
    await delay(50);
  };

  // 5a. Mouse press -> leave to (1,1) -> reenter -> release (0 calls); canvas mouseleave -> release (0 calls); valid normal mouse click (1 exact call)
  await mouseEvt('mousePressed', r2Setup.target);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1, buttons: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r2Setup.target.x, y: r2Setup.target.y, buttons: 1 });
  await mouseEvt('mouseReleased', r2Setup.target);
  await delay(80);
  const afterMouseLeaveReenter = await getRecoverCalls();

  await mouseEvt('mousePressed', r2Setup.target);
  await cdp.evalJson(`document.getElementById('GameCanvas').dispatchEvent(new MouseEvent('mouseleave'));`);
  await mouseEvt('mouseReleased', r2Setup.target);
  await delay(80);
  const afterCanvasLeave = await getRecoverCalls();

  await mouseEvt('mousePressed', r2Setup.target);
  await cdp.evalJson(`(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.visibilityState;
  })()`);
  await mouseEvt('mouseReleased', r2Setup.target);
  await delay(80);
  const afterMouseHide = await getRecoverCalls();

  await mouseEvt('mousePressed', r2Setup.target);
  await mouseEvt('mouseReleased', r2Setup.target);
  await delay(90);
  const afterValidMouseClick = await getRecoverCalls();
  const expectedCredA = await cdp.evalJson(`globalThis.__FE001_R2_WEB__.mkPreview('a').confirmation`);
  report.checks.rework02MouseGesture = {
    afterMouseLeaveReenterCount: afterMouseLeaveReenter.length,
    afterCanvasLeaveCount: afterCanvasLeave.length,
    afterMouseHideCount: afterMouseHide.length,
    afterValidMouseClickCount: afterValidMouseClick.length,
    credentialExactMatch:
      afterValidMouseClick.length === 1 &&
      JSON.stringify(afterValidMouseClick[0].arg.confirmation) === JSON.stringify(expectedCredA),
  };
  assertCheck(
    'fe001_web_rework02_r2_02_mouse_leave_reenter_and_valid_click',
    afterMouseLeaveReenter.length === 0 &&
      afterCanvasLeave.length === 0 &&
      afterMouseHide.length === 0 &&
      afterValidMouseClick.length === 1 &&
      JSON.stringify(afterValidMouseClick[0].arg.confirmation) === JSON.stringify(expectedCredA),
    JSON.stringify(report.checks.rework02MouseGesture)
  );
  await settlePending();

  // 5b. Real touch leave & reenter (0 new), touchCancel (0 new), platform HIDE during press (0 new), fresh touch (1 exact)
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  const baseTouchCount = (await getRecoverCalls()).length;
  await touchEvt('touchStart', [{ x: r2Setup.target.x, y: r2Setup.target.y, id: 1 }]);
  await touchEvt('touchMove', [{ x: 1, y: 1, id: 1 }]);
  await touchEvt('touchMove', [{ x: r2Setup.target.x, y: r2Setup.target.y, id: 1 }]);
  await touchEvt('touchEnd', []);
  await delay(90);
  const afterTouchLeaveReenter = (await getRecoverCalls()).length;

  await touchEvt('touchStart', [{ x: r2Setup.target.x, y: r2Setup.target.y, id: 2 }]);
  await touchEvt('touchCancel', []);
  await delay(90);
  const afterTouchCancel = (await getRecoverCalls()).length;

  await touchEvt('touchStart', [{ x: r2Setup.target.x, y: r2Setup.target.y, id: 3 }]);
  await cdp.evalJson(`(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.visibilityState;
  })()`);
  await touchEvt('touchEnd', []);
  await delay(90);
  const afterTouchHide = (await getRecoverCalls()).length;

  await touchEvt('touchStart', [{ x: r2Setup.target.x, y: r2Setup.target.y, id: 4 }]);
  await touchEvt('touchEnd', []);
  await delay(100);
  const afterFreshTouchCalls = await getRecoverCalls();
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });

  report.checks.rework02TouchGesture = {
    baseTouchCount,
    afterTouchLeaveReenter,
    afterTouchCancel,
    afterTouchHide,
    afterFreshTouchCount: afterFreshTouchCalls.length,
    credentialExactMatch:
      afterFreshTouchCalls.length === baseTouchCount + 1 &&
      JSON.stringify(afterFreshTouchCalls[afterFreshTouchCalls.length - 1].arg.confirmation) ===
        JSON.stringify(expectedCredA),
  };
  assertCheck(
    'fe001_web_rework02_r2_02_touch_leave_reenter_cancel_hide_and_fresh_touch',
    afterTouchLeaveReenter === baseTouchCount &&
      afterTouchCancel === baseTouchCount &&
      afterTouchHide === baseTouchCount &&
      afterFreshTouchCalls.length === baseTouchCount + 1 &&
      JSON.stringify(afterFreshTouchCalls[afterFreshTouchCalls.length - 1].arg.confirmation) ===
        JSON.stringify(expectedCredA),
    JSON.stringify(report.checks.rework02TouchGesture)
  );
  await settlePending();

  // 5c. R2-03 stale standard button press when live ReadApi silently mutates to TX_STATE_CORRUPT (0 calls) + valid STANDARD click (1 call)
  await cdp.evalJson(`globalThis.__FE001_R2_WEB__.publish({ runState: 'RECOVERING', persistence: { status: 'FROZEN', reason: 'IO_UNAVAILABLE', confirmedFloor: '1' } })`);
  await delay(60);
  const stdBox = await cdp.evalJson(`globalThis.__FE001_R2_WEB__.box('RecoverStandard')`);
  const beforeStaleStd = (await getRecoverCalls()).length;
  await mouseEvt('mousePressed', stdBox);
  await cdp.evalJson(`(() => { const r = globalThis.__FE001_R2_WEB__; r.state.persistence = r.frozenOf(r.mkPreview('b')); })()`);
  await mouseEvt('mouseReleased', stdBox);
  await delay(90);
  const afterStaleStd = (await getRecoverCalls()).length;
  const stdBoxAfterRefresh = await cdp.evalJson(`globalThis.__FE001_R2_WEB__.box('RecoverStandard')`);

  const shotR2Gesture = path.join(evidenceDir, 'fe001-web-rework02-gesture-and-gate.png');
  await cdp.screenshot(shotR2Gesture);
  report.screenshots.push(path.relative(repoRoot, shotR2Gesture).replace(/\\/g, '/'));

  await cdp.evalJson(`globalThis.__FE001_R2_WEB__.publish({ runState: 'RECOVERING', persistence: { status: 'FROZEN', reason: 'IO_UNAVAILABLE', confirmedFloor: '1' } })`);
  await delay(60);
  await mouseEvt('mousePressed', stdBox);
  await mouseEvt('mouseReleased', stdBox);
  await delay(90);
  const afterValidStdCalls = await getRecoverCalls();
  await settlePending();

  // 5d. REWORK-03 (R3-04): Cancelled touch WITHOUT compat click -> next 2 independent real mouse clicks each fire +1 exact confirmation;
  //     AND cancelled stationary touch WITH compat click -> 0 requests, followed by independent mouse (+1) and fresh touch (+1).
  await cdp.evalJson(`(() => {
    const r = globalThis.__FE001_R2_WEB__;
    r.pubPreview('a');
    globalThis.__R3_DOM_TRACE__ = [];
    for (const k of ['touchstart','touchmove','touchend','mousedown','mouseup']) {
      document.addEventListener(k, (ev) => {
        globalThis.__R3_DOM_TRACE__.push([k, ev.sourceCapabilities?.firesTouchEvents ?? null]);
      }, true);
    }
  })()`);
  await delay(80);
  const r3Base = (await getRecoverCalls()).length;
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  // Drift + touchMove out -> NO compat mouse synthesized by Chrome
  await touchEvt('touchStart', [{ x: r2Setup.target.x, y: r2Setup.target.y, id: 10 }]);
  await cdp.evalJson(`(() => { const r = globalThis.__FE001_R2_WEB__; r.pubPreview('b'); r.pubPreview('a'); })()`);
  await touchEvt('touchMove', [{ x: 1, y: 1, id: 10 }]);
  await touchEvt('touchEnd', []);
  await delay(120);
  const afterDriftNoCompat = (await getRecoverCalls()).length;

  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  // 1st independent real mouse click after cancelled touch without compat click -> +1
  await mouseEvt('mousePressed', r2Setup.target);
  await mouseEvt('mouseReleased', r2Setup.target);
  await delay(90);
  const afterIndMouse1Calls = await getRecoverCalls();
  await settlePending();

  // 2nd consecutive independent real mouse click -> +1
  await mouseEvt('mousePressed', r2Setup.target);
  await mouseEvt('mouseReleased', r2Setup.target);
  await delay(90);
  const afterIndMouse2Calls = await getRecoverCalls();
  const r3NoCompatTrace = await cdp.evalJson(`globalThis.__R3_DOM_TRACE__.splice(0)`);
  await settlePending();

  report.checks.rework03R304NoCompatMouse = {
    r3Base,
    afterDriftNoCompat,
    afterIndMouse1Count: afterIndMouse1Calls.length,
    afterIndMouse2Count: afterIndMouse2Calls.length,
    cred1Match:
      afterIndMouse1Calls.length === r3Base + 1 &&
      JSON.stringify(afterIndMouse1Calls[afterIndMouse1Calls.length - 1].arg.confirmation) ===
        JSON.stringify(expectedCredA),
    cred2Match:
      afterIndMouse2Calls.length === r3Base + 2 &&
      JSON.stringify(afterIndMouse2Calls[afterIndMouse2Calls.length - 1].arg.confirmation) ===
        JSON.stringify(expectedCredA),
    domTrace: r3NoCompatTrace,
  };
  assertCheck(
    'fe001_web_rework03_r3_04_cancelled_touch_without_compat_allows_next_two_mouse_clicks',
    afterDriftNoCompat === r3Base &&
      report.checks.rework03R304NoCompatMouse.cred1Match === true &&
      report.checks.rework03R304NoCompatMouse.cred2Match === true,
    JSON.stringify(report.checks.rework03R304NoCompatMouse)
  );

  // Stationary touch drift (no touchMove -> Chrome DOES emit derived compat mousedown with firesTouchEvents=true) -> 0 requests,
  // then independent mouse click (+1) and fresh touch click (+1).
  const r3StationaryBase = (await getRecoverCalls()).length;
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await touchEvt('touchStart', [{ x: r2Setup.target.x, y: r2Setup.target.y, id: 11 }]);
  await cdp.evalJson(`(() => { const r = globalThis.__FE001_R2_WEB__; r.pubPreview('b'); r.pubPreview('a'); })()`);
  await touchEvt('touchEnd', []);
  await delay(120);
  const afterStationaryCompat = (await getRecoverCalls()).length;
  const r3CompatTrace = await cdp.evalJson(`globalThis.__R3_DOM_TRACE__.splice(0)`);

  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await mouseEvt('mousePressed', r2Setup.target);
  await mouseEvt('mouseReleased', r2Setup.target);
  await delay(90);
  const afterMousePostCompatCalls = await getRecoverCalls();
  await settlePending();

  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await touchEvt('touchStart', [{ x: r2Setup.target.x, y: r2Setup.target.y, id: 12 }]);
  await touchEvt('touchEnd', []);
  await delay(100);
  const afterTouchPostCompatCalls = await getRecoverCalls();
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await settlePending();

  report.checks.rework03R304WithCompatSuppression = {
    r3StationaryBase,
    afterStationaryCompat,
    afterMousePostCompatCount: afterMousePostCompatCalls.length,
    afterTouchPostCompatCount: afterTouchPostCompatCalls.length,
    mouseCredMatch:
      afterMousePostCompatCalls.length === r3StationaryBase + 1 &&
      JSON.stringify(afterMousePostCompatCalls[afterMousePostCompatCalls.length - 1].arg.confirmation) ===
        JSON.stringify(expectedCredA),
    touchCredMatch:
      afterTouchPostCompatCalls.length === r3StationaryBase + 2 &&
      JSON.stringify(afterTouchPostCompatCalls[afterTouchPostCompatCalls.length - 1].arg.confirmation) ===
        JSON.stringify(expectedCredA),
    domTraceCompat: r3CompatTrace,
  };
  assertCheck(
    'fe001_web_rework03_r3_04_cancelled_stationary_touch_suppresses_compat_then_allows_mouse_and_touch',
    afterStationaryCompat === r3StationaryBase &&
      report.checks.rework03R304WithCompatSuppression.mouseCredMatch === true &&
      report.checks.rework03R304WithCompatSuppression.touchCredMatch === true,
    JSON.stringify(report.checks.rework03R304WithCompatSuppression)
  );

  await cdp.evalJson(`(() => {
    const { shell, view } = globalThis.__FE001_R2_WEB__;
    view.dispose();
    view.node.destroy();
    shell.controller.destroy();
    shell.router.destroy();
    delete globalThis.__FE001_R2_WEB__;
  })()`);

  report.checks.rework02StandardGate = {
    beforeStaleStd,
    afterStaleStd,
    stdInteractableBefore: stdBox.interactable,
    stdInteractableAfterRefresh: stdBoxAfterRefresh.interactable,
    afterValidStdCount: afterValidStdCalls.length,
    validStdMode: afterValidStdCalls[afterValidStdCalls.length - 1]?.arg?.mode ?? null,
  };
  assertCheck(
    'fe001_web_rework02_r2_03_stale_standard_blocked_and_valid_standard_dispatched',
    stdBox.interactable === true &&
      afterStaleStd === beforeStaleStd &&
      stdBoxAfterRefresh.interactable === false &&
      afterValidStdCalls.length === beforeStaleStd + 1 &&
      afterValidStdCalls[afterValidStdCalls.length - 1].arg.mode === 'STANDARD',
    JSON.stringify(report.checks.rework02StandardGate)
  );

  collectErrors();
  assertCheck(
    'fe001_web_zero_console_and_page_errors',
    report.consoleErrors.length === 0 && report.uncaughtExceptions.length === 0,
    `consoleErr=${report.consoleErrors.length}, pageErr=${report.uncaughtExceptions.length}`
  );
} catch (err) {
  failures.push(`UNCAUGHT_RUNNER_ERROR: ${err instanceof Error ? err.stack || err.message : String(err)}`);
} finally {
  if (cdp) cdp.close();
  try {
    chrome.kill('SIGKILL');
  } catch {}
  server.close();
  await new Promise((r) => setTimeout(r, 300));
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {}
}

report.assertions = assertions;
report.failures = failures;
fs.mkdirSync(evidenceDir, { recursive: true });
fs.writeFileSync(path.join(evidenceDir, 'fe001-web-e2e-results.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');

console.log(`[FE-001 Web E2E] Assertions: ${assertions.filter((a) => a.status === 'PASS').length}/${assertions.length} PASS`);
for (const a of assertions) {
  console.log(`  [${a.status}] ${a.name}: ${a.detail.slice(0, 160)}`);
}
if (failures.length > 0) {
  console.error('[FE-001 Web E2E] FAILURES:\n' + failures.join('\n'));
  process.exit(1);
}
process.exit(0);
