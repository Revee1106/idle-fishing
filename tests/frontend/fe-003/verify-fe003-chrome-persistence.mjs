/**
 * FE-003-E Real Chrome IndexedDB, Real Mouse, & Real Same-Origin Dual-Tab Web Locks Verifier.
 *
 * Exercises compiled Cocos Creator 3.8.8 builds:
 * - `apps/game-client/build/web-mobile` (MainGame.scene)
 * - `apps/game-client/build/web-mobile-fe003-dev` (Fe003Dev.scene)
 *
 * Covers:
 * - DEC-05 / DEC-07: Formal MainGame.scene PRODUCTION_UNBOUND (only ISS-005 on capable host) +
 *   independent capability-rejection checks (missing locks, indexedDB, monotonic clock, crypto).
 * - P-01..P-17 real IndexedDB + real mouse player operations + fault injection + recovery + D03 + H02.
 * - Real same-origin dual-tab Chrome CDP tests (8 mandatory navigator.locks scenarios).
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
const devBuildDir = path.join(repoRoot, 'apps/game-client/build/web-mobile-fe003-dev');
const evidenceDir = path.join(repoRoot, 'reports/frontend/FE-003/evidence/chrome');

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
  drainErrors() {
    const errs = this.events.filter(
      (e) =>
        e.method === 'Runtime.exceptionThrown' ||
        (e.method === 'Runtime.consoleAPICalled' && e.params?.type === 'error')
    );
    this.events.length = 0;
    return errs;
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

async function openNewTab(debugPort, url) {
  const r = await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, { method: 'PUT' });
  const target = await r.json();
  const client = new CdpClient(target.webSocketDebuggerUrl);
  await client.waitOpen();
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await client.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
  if (url && url !== 'about:blank') {
    await client.send('Page.bringToFront').catch(() => {});
    await client.send('Page.navigate', { url });
  }
  return { targetId: target.id, client };
}

async function closeTab(debugPort, targetId) {
  await fetch(`http://127.0.0.1:${debugPort}/json/close/${targetId}`);
}

async function waitUntil(fn, timeoutMs = 25000, label = 'condition') {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const val = await fn();
    if (val) return val;
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (!fs.existsSync(path.join(prodBuildDir, 'index.html')) || !fs.existsSync(path.join(devBuildDir, 'index.html'))) {
  throw new Error('Missing required Cocos builds (web-mobile / web-mobile-fe003-dev). Run build-cocos.mjs first.');
}

fs.mkdirSync(evidenceDir, { recursive: true });
const prodServer = await startStaticServer(prodBuildDir);
const devServer = await startStaticServer(devBuildDir);
const debugPort = 9810 + Math.floor(Math.random() * 120);
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-chrome-'));

const chrome = spawn(
  findChrome(),
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ],
  { stdio: 'ignore', windowsHide: true }
);

const report = {
  schema: 'fe003-chrome-persistence-v1',
  executedAtUtc: new Date().toISOString(),
  status: 'PASS',
  checks: {},
  failures: [],
};

function record(id, ok, detail) {
  report.checks[id] = { status: ok ? 'PASS' : 'FAIL', detail };
  if (!ok) {
    report.status = 'FAIL';
    report.failures.push(`${id}: ${JSON.stringify(detail)}`);
    console.log(`[FE-003 Chrome] FAIL ${id} -> ${JSON.stringify(detail)}`);
  } else {
    console.log(`[FE-003 Chrome] PASS ${id}`);
  }
}

async function clickCocosButton(cdp, buttonName) {
  const b = await cdp.evalJson(String.raw`(async () => {
    const cc = await System.import('cc');
    const root = cc.director.getScene();
    const all = [root];
    for (let i = 0; i < all.length; i++) all.push(...all[i].children);
    const canvas = document.querySelector('canvas');
    const rect = canvas.getBoundingClientRect();
    const node = all.find(n => n.activeInHierarchy && n.name === ${JSON.stringify(buttonName)} && n.getComponent(cc.Button));
    if (!node) return null;
    const btn = node.getComponent(cc.Button);
    const box = node.getComponent(cc.UITransform);
    const camera = cc.director.root.batcher2D.getFirstRenderCamera(node);
    const world = box.convertToWorldSpaceAR(new cc.Vec3(box.width * (0.5 - box.anchorX), box.height * (0.5 - box.anchorY), 0));
    const screen = camera.worldToScreen(new cc.Vec3(), world);
    return {
      enabled: btn.interactable,
      x: rect.left + screen.x / canvas.width * rect.width,
      y: rect.bottom - screen.y / canvas.height * rect.height
    };
  })()`);
  if (!b || !b.enabled) {
    throw new Error(`Button ${buttonName} missing or disabled: ${JSON.stringify(b)}`);
  }
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: b.x, y: b.y, button: 'left', buttons: 1, clickCount: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: b.y, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(150);
}

async function waitDevReady(cdp) {
  await waitUntil(() => cdp.evalJson('Boolean(globalThis.__FE003_DEV_HARNESS__?.ready)'), 25000, 'Fe003DevBootEntry ready');
  await sleep(250);
}

async function waitFormalReady(cdp) {
  await waitUntil(() => cdp.evalJson('Boolean(globalThis.__FORMAL_GAME_STATUS__?.ready)'), 25000, 'FormalGameBootEntry ready');
  await sleep(250);
}

let cdp = null;
try {
  const firstPage = await waitForDebugEndpoint(debugPort);
  cdp = new CdpClient(firstPage.webSocketDebuggerUrl);
  await cdp.waitOpen();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

  // =========================================================================
  // PART 1: Formal MainGame.scene (DEC-05, DEC-07, P-17 S0/Dev Isolation)
  // =========================================================================
  // Pre-seed S0 legacy IndexedDB (`idle_fishing_fs_v1`) on dev origin & prod origin
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${prodServer.port}/` });
  await waitFormalReady(cdp);

  const formalCapable = await cdp.evalJson(`(async () => {
    const dbs = typeof indexedDB.databases === 'function' ? await indexedDB.databases() : [];
    return {
      entry: globalThis.__FORMAL_GAME_STATUS__.entry,
      bindingMode: globalThis.__FORMAL_GAME_STATUS__.bindingMode,
      blockedReasons: globalThis.__FORMAL_GAME_STATUS__.blockedReasons,
      dbNames: dbs.map(d => d.name),
      hasDevHarness: typeof globalThis.__FE003_DEV_HARNESS__ !== 'undefined',
    };
  })()`);
  await cdp.screenshot(path.join(evidenceDir, '01-formal-production-unbound.png'));
  record(
    'formal_capable_host_only_iss005',
    formalCapable.entry === 'FormalGameBootEntry' &&
      formalCapable.bindingMode === 'PRODUCTION_UNBOUND' &&
      formalCapable.blockedReasons.length === 1 &&
      formalCapable.blockedReasons[0].includes('FORMAL_CONTENT_CONFIG_MISSING') &&
      !formalCapable.dbNames.includes('idle_fishing_prod_v1') &&
      formalCapable.hasDevHarness === false,
    formalCapable
  );

  // Independent port-missing rejection probes on formal entry (DEC-07; monotonic clock tested in FE003-NODE-02 because Cocos engine itself requires performance.now to boot)
  const portProbes = [
    { id: 'formal_rejects_missing_locks', script: `Object.defineProperty(Navigator.prototype, 'locks', { get: () => undefined, configurable: true });`, expected: 'SAVE_DOMAIN_LOCK_UNAVAILABLE' },
    { id: 'formal_rejects_missing_indexeddb', script: `Object.defineProperty(window, 'indexedDB', { get: () => undefined, configurable: true });`, expected: 'REAL_PERSISTENCE_UNAVAILABLE' },
    { id: 'formal_rejects_missing_crypto', script: `Object.defineProperty(window, 'crypto', { get: () => undefined, configurable: true });`, expected: 'IDENTITY_PROVIDER_MISSING' },
  ];
  for (const pp of portProbes) {
    const tab = await openNewTab(debugPort, 'about:blank');
    try {
      await tab.client.send('Page.addScriptToEvaluateOnNewDocument', { source: pp.script });
      await tab.client.send('Page.navigate', { url: `http://127.0.0.1:${prodServer.port}/` });
      await waitFormalReady(tab.client);
      const st = await tab.client.evalJson(`({
        bindingMode: globalThis.__FORMAL_GAME_STATUS__.bindingMode,
        blockedReasons: globalThis.__FORMAL_GAME_STATUS__.blockedReasons
      })`);
      record(
        pp.id,
        st.bindingMode === 'PRODUCTION_UNBOUND' &&
          st.blockedReasons.some((r) => r.includes(pp.expected)) &&
          st.blockedReasons.some((r) => r.includes('FORMAL_CONTENT_CONFIG_MISSING')),
        st
      );
    } finally {
      tab.client.close();
      await closeTab(debugPort, tab.targetId);
    }
  }

  // =========================================================================
  // PART 2: Single-Tab Real IndexedDB + Real Mouse (P-01..P-12, P-14..P-17)
  // =========================================================================
  // Seed S0 legacy DB on dev origin to prove P-17 zero cross-contamination
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${devServer.port}/?autoTick=0&deferInit=1` });
  await waitDevReady(cdp);
  await cdp.evalJson(`(async () => {
    const del = (name) => new Promise((res) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => res(); });
    await del('idle_fishing_fe003_dev_v1');
    await del('idle_fishing_fs_v1');
    await new Promise((resolve, reject) => {
      const req = indexedDB.open('idle_fishing_fs_v1', 1);
      req.onupgradeneeded = () => { req.result.createObjectStore('files'); };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').put('{"legacy":"s0-sentinel"}', 'idle_fishing_spike_fs:save_slot_0.json');
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  })()`);

  // P-01: First boot & physical creation
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${devServer.port}/?autoTick=0` });
  await waitDevReady(cdp);
  const p01 = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE003_DEV_HARNESS__;
    const s = h.getControllerState();
    const files = await h.inspectDomainFiles();
    return { runState: s.runState, persistence: s.persistence, gold: s.player?.gold, rev: s.revision, nextSeq: s.nextSeq, fileKeys: Object.keys(files) };
  })()`);
  await cdp.screenshot(path.join(evidenceDir, '02-p01-first-boot.png'));
  record(
    'P01_first_boot_real_idb',
    p01.runState === 'RUNNING' &&
      p01.persistence.status === 'READY' &&
      p01.persistence.revision === '1' &&
      p01.gold === '300' &&
      p01.rev === '0' &&
      p01.fileKeys.includes('save_generation.json') &&
      p01.fileKeys.includes('save_slot_0.json') &&
      p01.fileKeys.includes('save_history_meta.json') &&
      !p01.fileKeys.includes('save_tx_state.json'),
    p01
  );

  // P-02: Reload preserves exact generation/epoch & assets
  await cdp.send('Page.reload', { ignoreCache: true });
  await waitDevReady(cdp);
  const p02 = await cdp.evalJson(`(() => {
    const s = globalThis.__FE003_DEV_HARNESS__.getControllerState();
    return { runState: s.runState, persistence: s.persistence, gold: s.player?.gold, rev: s.revision };
  })()`);
  record(
    'P02_reopen_preserves_identity',
    p02.runState === 'RUNNING' &&
      p02.persistence.status === 'READY' &&
      p02.persistence.identity.epoch === p01.persistence.identity.epoch &&
      p02.gold === '300',
    p02
  );

  // P-03: Real mouse click BUY bait -> gold=290, bait=1, rev=1, nextSeq=2 -> reload persists
  await clickCocosButton(cdp, 'NavBtn_shop');
  await waitUntil(() => cdp.evalJson(`globalThis.__FE003_DEV_HARNESS__.getSnapshot().route === 'shop'`), 8000, 'shop route');
  await clickCocosButton(cdp, 'BtnBuyOne');
  await waitUntil(() => cdp.evalJson(`globalThis.__FE003_DEV_HARNESS__.getControllerState().nextSeq === '2'`), 8000, 'buy persisted');
  await cdp.screenshot(path.join(evidenceDir, '03-p03-mouse-buy-290.png'));
  await cdp.send('Page.reload', { ignoreCache: true });
  await waitDevReady(cdp);
  const p03 = await cdp.evalJson(`(() => {
    const s = globalThis.__FE003_DEV_HARNESS__.getControllerState();
    return { gold: s.player?.gold, bait: s.inventory?.baitStock['bait.consumable'], rev: s.revision, nextSeq: s.nextSeq, persistence: s.persistence };
  })()`);
  record(
    'P03_mouse_buy_and_reload_persisted',
    p03.gold === '290' &&
      p03.bait === '1' &&
      BigInt(p03.rev) >= 1n &&
      p03.rev === p03.persistence.revision &&
      p03.nextSeq === '2' &&
      p03.persistence.status === 'READY',
    p03
  );

  // P-04 & P-05: Fishing catch + Hide/Show duplicate notifications + offline settlement persisted on reload
  // Run clock-accelerated simulation in dedicated IndexedDB/WebLock sub-domain `dev.fe003.web.offline`
  // so main `dev.fe003.web.persistent` keeps strictly real browser wall-clock high-water mark for P-06..P-17.
  const offlineDomain = 'dev.fe003.web.offline';
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${devServer.port}/?autoTick=0&domain=${offlineDomain}` });
  await waitDevReady(cdp);

  // P-04: Start fishing with real mouse -> tick to catch -> stop fishing -> reload persists
  await clickCocosButton(cdp, 'BtnStartFishing');
  await waitUntil(() => cdp.evalJson(`globalThis.__FE003_DEV_HARNESS__.getControllerState().fishing?.enabled === true`), 8000, 'fishing started');
  const fishingPreReload = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE003_DEV_HARNESS__;
    let off = 0;
    for (let i = 0; i < 20; i += 1) {
      off += 2500;
      h.setClockOffsets(off, off);
      await h.tickOnce();
      const s = h.getControllerState();
      if (BigInt(s.statistics?.counts.successes ?? '0') >= 1n) break;
    }
    await h.dispatchCommand({ type: 'STOP_FISHING' });
    const s = h.getControllerState();
    return {
      successes: s.statistics?.counts.successes,
      gold: s.player?.gold,
      rev: s.revision,
      fishCount: s.inventory?.count,
      pendingCount: s.inventory?.pending ? 1 : 0,
      xp: s.player?.totalXp,
      off,
    };
  })()`);
  await cdp.send('Page.navigate', {
    url: `http://127.0.0.1:${devServer.port}/?autoTick=0&domain=${offlineDomain}&wallOffsetMs=${fishingPreReload.off}&monoOffsetMs=${fishingPreReload.off}`,
  });
  await waitDevReady(cdp);
  const fishingPostReload = await cdp.evalJson(`(() => {
    const s = globalThis.__FE003_DEV_HARNESS__.getControllerState();
    return {
      runState: s.runState,
      successes: s.statistics?.counts.successes,
      gold: s.player?.gold,
      rev: s.revision,
      fishCount: s.inventory?.count,
      pendingCount: s.inventory?.pending ? 1 : 0,
      xp: s.player?.totalXp,
    };
  })()`);
  record(
    'P04_fishing_catch_and_reload_persisted',
    fishingPostReload.runState === 'RUNNING' &&
      BigInt(fishingPreReload.successes) >= 1n &&
      fishingPostReload.successes === fishingPreReload.successes &&
      fishingPostReload.gold === fishingPreReload.gold &&
      fishingPostReload.xp === fishingPreReload.xp,
    { fishingPreReload, fishingPostReload }
  );

  // P-05 & P-14: Hide/Show duplicate notifications + BE-009 offline settlement & report persisted
  const p05WallOffset = fishingPreReload.off + 60000;
  const p05 = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE003_DEV_HARNESS__;
    const reportsBefore = h.getControllerState().reports.length;
    await h.dispatchCommand({ type: 'START_FISHING' });
    const h1 = await h.triggerPlatformHide();
    const h2 = await h.triggerPlatformHide(); // duplicate HIDE
    h.setClockOffsets(${p05WallOffset}, ${p05WallOffset});
    const s1 = await h.triggerPlatformShow();
    const s2 = await h.triggerPlatformShow(); // duplicate SHOW
    await h.dispatchCommand({ type: 'STOP_FISHING' });
    const st = h.getControllerState();
    const goldBeforeRead = st.player?.gold;
    const reportsCount = st.reports.length;
    return { reportsBefore, h1Ok: h1.ok, h2Code: h2.ok ? 'OK' : h2.error.code, s1Ok: s1.ok, s2Ok: s2.ok, runState: st.runState, reportsCount, goldBeforeRead };
  })()`);
  await cdp.send('Page.navigate', {
    url: `http://127.0.0.1:${devServer.port}/?autoTick=0&domain=${offlineDomain}&wallOffsetMs=${p05WallOffset}&monoOffsetMs=${p05WallOffset}`,
  });
  await waitDevReady(cdp);
  await clickCocosButton(cdp, 'NavBtn_reports');
  await sleep(200);
  await cdp.screenshot(path.join(evidenceDir, '04-p05-offline-report-persisted.png'));
  const p05AfterReload = await cdp.evalJson(`(() => {
    const st = globalThis.__FE003_DEV_HARNESS__.getControllerState();
    return { runState: st.runState, reportsCount: st.reports.length, gold: st.player?.gold, reportId: st.reports[0]?.id ?? null };
  })()`);
  record(
    'P05_P14_offline_settlement_duplicate_lifecycle_and_reload',
    p05.h1Ok === true &&
      p05.h2Code === 'NO_CHANGE' &&
      p05.s1Ok === true &&
      p05.s2Ok === true &&
      p05.runState === 'RUNNING' &&
      p05.reportsCount > p05.reportsBefore &&
      p05AfterReload.runState === 'RUNNING' &&
      p05AfterReload.reportsCount >= p05.reportsCount &&
      p05AfterReload.gold === p05.goldBeforeRead,
    { p05, p05AfterReload }
  );

  // Switch back to primary `dev.fe003.web.persistent` domain (strict real browser time) for P-06..P-17
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${devServer.port}/?autoTick=0` });
  await waitDevReady(cdp);

  // P-06: Commit write failure -> FROZEN -> recoverStandard -> READY
  const p06 = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE003_DEV_HARNESS__;
    const goldBefore = h.getControllerState().player?.gold;
    h.armNextFileFault({ op: 'write', pathPattern: 'save_slot_', mode: 'THROW', message: 'INJECTED_QUOTA_WRITE_FAIL' });
    const buy = await h.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
    const frozenState = h.getControllerState();
    const rec = await h.recoverStandard();
    const afterRec = h.getControllerState();
    return {
      buyOk: buy.ok,
      buyCode: buy.ok ? null : buy.error.code,
      frozenStatus: frozenState.persistence.status,
      goldDuringFreeze: frozenState.player?.gold,
      goldBefore,
      recOutcome: rec.outcome,
      afterStatus: afterRec.persistence.status,
    };
  })()`);
  record(
    'P06_commit_write_failure_and_recover',
    p06.buyOk === false &&
      p06.buyCode === 'SAVE_UNCERTAIN' &&
      p06.frozenStatus === 'FROZEN' &&
      p06.goldDuringFreeze === p06.goldBefore &&
      p06.recOutcome === 'RECOVERED_VALID' &&
      p06.afterStatus === 'READY',
    p06
  );

  // P-07 / P-08 / P-09 (Real IndexedDB SAVE_UNCERTAIN -> recoverStandard -> retryPendingCommand -> single charge)
  const p07_09 = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE003_DEV_HARNESS__;
    const goldBefore = BigInt(h.getControllerState().player?.gold ?? '0');
    const baitBefore = BigInt(h.getControllerState().inventory?.baitStock['bait.consumable'] ?? '0');
    const revBefore = BigInt(h.getControllerState().revision);
    const seqBefore = BigInt(h.getControllerState().nextSeq);
    // Subcase A: uncertain on save_slot_ AFTER write landed in IndexedDB
    h.armNextFileFault({ op: 'write', pathPattern: 'save_slot_', mode: 'WRITE_THEN_THROW_UNCERTAIN', message: 'UNCERTAIN_AFTER_IDB_COMMIT' });
    const buyA = await h.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
    const handleA = h.getControllerState().pendingRetryCommand?.retryHandle ?? null;
    const recA = await h.recoverStandard();
    const retryA = await h.retryPendingCommand();
    const afterA = h.getControllerState();
    const replayA = handleA ? await h.retryCommand(handleA) : { ok: false };
    const afterReplayA = h.getControllerState();

    // Subcase B: uncertain BEFORE save_slot_ write lands in IndexedDB
    // BE-009 recoverStandard runs restoreForeground(true) which advances stateRevision;
    // FE-002-R5 immutable envelope detects STALE_REVISION safely (zero double charge), and fresh dispatch executes cleanly once.
    h.armNextFileFault({ op: 'write', pathPattern: 'save_slot_', mode: 'THROW', message: 'UNCERTAIN_BEFORE_SLOT_LANDED' });
    const buyB = await h.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
    const recB = await h.recoverStandard();
    const retryB = await h.retryPendingCommand();
    const freshAfterB = await h.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
    const afterB = h.getControllerState();

    return {
      buyACode: buyA.ok ? null : buyA.error.code,
      recA: recA.outcome,
      retryAOk: retryA.ok,
      replayAOk: replayA.ok,
      goldAfterA: afterA.player?.gold,
      expectedGoldA: (goldBefore - 10n).toString(),
      baitAfterA: afterA.inventory?.baitStock['bait.consumable'],
      expectedBaitA: (baitBefore + 1n).toString(),
      revBefore: revBefore.toString(),
      revAfterA: afterA.revision,
      seqAfterA: afterA.nextSeq,
      expectedSeqA: (seqBefore + 1n).toString(),
      replayRevMatches: afterReplayA.revision === afterA.revision,
      replayGoldMatches: afterReplayA.player?.gold === afterA.player?.gold,
      buyBCode: buyB.ok ? null : buyB.error.code,
      recB: recB.outcome,
      retryBCode: retryB.ok ? 'OK' : retryB.error.code,
      freshAfterBOk: freshAfterB.ok,
      goldAfterB: afterB.player?.gold,
      expectedGoldB: (goldBefore - 20n).toString(),
      baitAfterB: afterB.inventory?.baitStock['bait.consumable'],
      expectedBaitB: (baitBefore + 2n).toString(),
      seqAfterB: afterB.nextSeq,
      expectedSeqB: (seqBefore + 2n).toString(),
    };
  })()`);
  record(
    'P07_P08_P09_uncertain_recover_retry_idb',
    p07_09.buyACode === 'SAVE_UNCERTAIN' &&
      p07_09.recA === 'RECOVERED_VALID' &&
      p07_09.retryAOk === true &&
      p07_09.replayAOk === true &&
      p07_09.goldAfterA === p07_09.expectedGoldA &&
      p07_09.baitAfterA === p07_09.expectedBaitA &&
      BigInt(p07_09.revAfterA) > BigInt(p07_09.revBefore) &&
      p07_09.seqAfterA === p07_09.expectedSeqA &&
      p07_09.replayRevMatches === true &&
      p07_09.replayGoldMatches === true &&
      p07_09.buyBCode === 'SAVE_UNCERTAIN' &&
      p07_09.recB === 'RECOVERED_VALID' &&
      p07_09.retryBCode === 'STALE_REVISION' &&
      p07_09.freshAfterBOk === true &&
      p07_09.goldAfterB === p07_09.expectedGoldB &&
      p07_09.baitAfterB === p07_09.expectedBaitB &&
      p07_09.seqAfterB === p07_09.expectedSeqB,
    p07_09
  );

  // P-16 (CLOCK_ERROR rollback during FROZEN corrupt preview) + P-11 (corrupt confirm, FROZEN delete, startNewGame) + P-12 (multi-instance) + P-15 (destroy)
  const p12 = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE003_DEV_HARNESS__;
    const sec = await h.createSecondaryInstance();
    // sec initialized after primary and committed newer physical revision on restoreForeground;
    // primary holds stale physicalRevision so optimistic lock rejects primary (SAVE_CONFLICT/SAVE_UNCERTAIN) while sec writes cleanly.
    const buySec = await sec.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
    const buyPrimary = await h.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
    sec.destroy();
    const files = await h.inspectDomainFiles();
    return {
      secInitOk: sec.init.ok,
      buySecOk: buySec.ok,
      buyPrimaryOk: buyPrimary.ok,
      buyPrimaryCode: buyPrimary.ok ? null : buyPrimary.error.code,
      hasTxAfter: 'save_tx_state.json' in files,
    };
  })()`);
  record(
    'P12_same_domain_multi_instance_serialized',
    p12.secInitOk === true && p12.buySecOk === true && p12.buyPrimaryOk === false && p12.hasTxAfter === false,
    p12
  );

  // Corrupt marker + CLOCK_ERROR + restore + real mouse confirm + FROZEN delete + startNewGame
  await cdp.evalJson(`(async () => {
    await globalThis.__FE003_DEV_HARNESS__.writeRawDomainFile('save_tx_state.json', '{corrupt-chrome-e2e');
  })()`);
  await cdp.send('Page.reload', { ignoreCache: true });
  await waitDevReady(cdp);

  const p16Clock = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE003_DEV_HARNESS__;
    const before = h.getControllerState();
    h.setClockOffsets(-300_000_000, 0);
    const failed = await h.confirmCorruptMarkerRecovery();
    const duringErr = h.getControllerState();
    h.setClockOffsets(0, 0);
    return {
      frozenBefore: before.persistence.status,
      hasPreviewBefore: Boolean(before.corruptMarkerPreview?.canConfirmRecovery),
      failedOutcome: failed.outcome,
      failedReason: failed.outcome === 'FAILED' ? failed.reason : null,
      previewPreserved: Boolean(duringErr.corruptMarkerPreview?.canConfirmRecovery),
      canRequestDeleteInFrozen: duringErr.canRequestDelete,
    };
  })()`);
  record(
    'P16_clock_error_preserves_preview_and_frozen_delete_enabled',
    p16Clock.frozenBefore === 'FROZEN' &&
      p16Clock.hasPreviewBefore === true &&
      p16Clock.failedOutcome === 'FAILED' &&
      p16Clock.failedReason === 'CLOCK_ERROR' &&
      p16Clock.previewPreserved === true &&
      p16Clock.canRequestDeleteInFrozen === true,
    p16Clock
  );

  // Real mouse clicks: confirm corrupt recovery -> then corrupt again -> real mouse delete from FROZEN -> reload stays DELETED -> real mouse startNewGame
  await clickCocosButton(cdp, 'BtnSaveConfirmCorrupt');
  await clickCocosButton(cdp, 'BtnDialogConfirm');
  await waitUntil(() => cdp.evalJson(`globalThis.__FE003_DEV_HARNESS__.getControllerState().persistence.status === 'READY'`), 8000, 'corrupt recovered');

  await cdp.evalJson(`globalThis.__FE003_DEV_HARNESS__.writeRawDomainFile('save_tx_state.json', '{corrupt-before-delete')`);
  await cdp.send('Page.reload', { ignoreCache: true });
  await waitDevReady(cdp);
  await waitUntil(() => cdp.evalJson(`globalThis.__FE003_DEV_HARNESS__.getSnapshot().route === 'recovery'`), 8000, 'recovery route before delete');
  await clickCocosButton(cdp, 'BtnSaveRequestDelete');
  await waitUntil(() => cdp.evalJson(`Boolean(globalThis.__FE003_DEV_HARNESS__.getControllerState().activeDeleteChallenge)`), 8000, 'delete challenge issued');
  await cdp.screenshot(path.join(evidenceDir, '05-p11-frozen-delete-dialog.png'));
  await clickCocosButton(cdp, 'BtnDialogConfirm');
  await waitUntil(() => cdp.evalJson(`globalThis.__FE003_DEV_HARNESS__.getControllerState().persistence.status === 'DELETED'`), 8000, 'deleted');
  await cdp.send('Page.reload', { ignoreCache: true });
  await waitDevReady(cdp);
  const stayedDeleted = await cdp.evalJson(`globalThis.__FE003_DEV_HARNESS__.getControllerState().persistence.status === 'DELETED'`);
  await clickCocosButton(cdp, 'BtnSaveStartNewGame');
  await waitUntil(() => cdp.evalJson(`globalThis.__FE003_DEV_HARNESS__.getControllerState().persistence.status === 'READY'`), 8000, 'started new game');
  const p11Final = await cdp.evalJson(`(() => {
    const s = globalThis.__FE003_DEV_HARNESS__.getControllerState();
    return { stayedDeleted: ${JSON.stringify(stayedDeleted)}, runState: s.runState, persistence: s.persistence, gold: s.player?.gold };
  })()`);
  await cdp.screenshot(path.join(evidenceDir, '06-p11-new-game-ready.png'));
  record(
    'P11_corrupt_recover_frozen_delete_and_start_new_game',
    p11Final.stayedDeleted === true &&
      p11Final.runState === 'RUNNING' &&
      p11Final.persistence.status === 'READY' &&
      p11Final.persistence.identity.epoch !== p01.persistence.identity.epoch &&
      p11Final.gold === '300',
    p11Final
  );

  // P-15: Destroy primary entry & verify late calls fail cleanly without reactivation
  const p15 = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE003_DEV_HARNESS__;
    h.destroyPrimaryEntry();
    const cmd = await h.dispatchCommand({ type: 'START_FISHING' });
    const rec = await h.recoverStandard();
    return { cmdOk: cmd.ok, cmdCode: cmd.ok ? null : cmd.error.code, recOutcome: rec.outcome, snap: h.getSnapshot() };
  })()`);
  record(
    'P15_destroy_honors_boundary',
    p15.cmdOk === false && p15.cmdCode === 'NOT_RUNNING' && p15.recOutcome === 'CANCELLED_DESTROYED' && p15.snap.destroyed === true,
    p15
  );

  // P-17: Check S0 legacy DB was NEVER modified or deleted across entire run!
  const p17S0Intact = await cdp.evalJson(`(async () => {
    return new Promise((resolve) => {
      const req = indexedDB.open('idle_fishing_fs_v1', 1);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('files', 'readonly');
        const g = tx.objectStore('files').get('idle_fishing_spike_fs:save_slot_0.json');
        let val = null;
        g.onsuccess = () => { val = g.result; };
        tx.oncomplete = () => { db.close(); resolve(val); };
      };
      req.onerror = () => resolve(null);
    });
  })()`);
  record('P17_s0_legacy_save_untouched', p17S0Intact === '{"legacy":"s0-sentinel"}', { p17S0Intact });

  // P-10: IndexedDB unavailable in Fe003Dev -> never misclassified as EMPTY
  const p10Tab = await openNewTab(debugPort, 'about:blank');
  try {
    await p10Tab.client.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `Object.defineProperty(window, 'indexedDB', { get: () => undefined, configurable: true });`,
    });
    await p10Tab.client.send('Page.navigate', { url: `http://127.0.0.1:${devServer.port}/?autoTick=0` });
    await waitDevReady(p10Tab.client);
    const p10 = await p10Tab.client.evalJson(`(() => {
      const s = globalThis.__FE003_DEV_HARNESS__.getControllerState();
      const init = globalThis.__FE003_DEV_HARNESS__.getInitResult();
      return { initOk: init?.ok, initState: init?.ok ? init.data.state : null, runState: s.runState, persistence: s.persistence };
    })()`);
    record(
      'P10_idb_unavailable_never_empty',
      p10.initOk === true &&
        p10.initState === 'ERROR' &&
        p10.runState === 'ERROR' &&
        p10.persistence.status === 'FROZEN' &&
        p10.persistence.reason === 'IO_UNAVAILABLE',
      p10
    );
  } finally {
    p10Tab.client.close();
    await closeTab(debugPort, p10Tab.targetId);
  }

  // =========================================================================
  // PART 3: Real Same-Origin Dual-Tab Chrome Web Locks (`P-13`, 8 Scenarios)
  // =========================================================================
  // 2. Simultaneous empty-domain init race (`dev.fe003.web.dual2`):
  // Exactly one tab commits initial generation=1 without overwrite; reopening loads exact winner epoch.
  {
    const domain = 'dev.fe003.web.dual2';
    const tabA = await openNewTab(debugPort, `http://127.0.0.1:${devServer.port}/?autoTick=0&deferInit=1&domain=${domain}`);
    const tabB = await openNewTab(debugPort, `http://127.0.0.1:${devServer.port}/?autoTick=0&deferInit=1&domain=${domain}`);
    try {
      await Promise.all([waitDevReady(tabA.client), waitDevReady(tabB.client)]);
      const [initA, initB] = await Promise.all([
        tabA.client.evalJson(`globalThis.__FE003_DEV_HARNESS__.initialize()`),
        tabB.client.evalJson(`globalThis.__FE003_DEV_HARNESS__.initialize()`),
      ]);
      const stA0 = await tabA.client.evalJson(`globalThis.__FE003_DEV_HARNESS__.getControllerState().persistence`);
      const stB0 = await tabB.client.evalJson(`globalThis.__FE003_DEV_HARNESS__.getControllerState().persistence`);
      const winners = [stA0, stB0].filter((s) => s.status === 'READY');
      const losers = [stA0, stB0].filter((s) => s.status === 'FROZEN');
      // Verify domain only has generation=1 matching winner's epoch via fresh tab C
      const tabC = await openNewTab(debugPort, `http://127.0.0.1:${devServer.port}/?autoTick=0&domain=${domain}`);
      let stC = null;
      try {
        await waitDevReady(tabC.client);
        stC = await tabC.client.evalJson(`globalThis.__FE003_DEV_HARNESS__.getControllerState().persistence`);
      } finally {
        tabC.client.close();
        await closeTab(debugPort, tabC.targetId);
      }
      record(
        'P13_2_dual_tab_empty_domain_init_race',
        winners.length === 1 &&
          losers.length === 1 &&
          winners[0].identity.generation === '1' &&
          stC?.status === 'READY' &&
          stC?.identity?.generation === '1' &&
          stC?.identity?.epoch === winners[0].identity.epoch,
        { initA, initB, stA0, stB0, stC }
      );
    } finally {
      tabA.client.close();
      tabB.client.close();
      await closeTab(debugPort, tabA.targetId);
      await closeTab(debugPort, tabB.targetId);
    }
  }

  // 1. Both tabs initialized READY on same epoch -> concurrent writes serialized, at most 1 succeeds (`dev.fe003.web.dual1`)
  {
    const domain = 'dev.fe003.web.dual1';
    const tabA = await openNewTab(debugPort, `http://127.0.0.1:${devServer.port}/?autoTick=0&domain=${domain}`);
    let tabB = null;
    try {
      await waitDevReady(tabA.client);
      tabB = await openNewTab(debugPort, `http://127.0.0.1:${devServer.port}/?autoTick=0&domain=${domain}`);
      await waitDevReady(tabB.client);
      const stA0 = await tabA.client.evalJson(`globalThis.__FE003_DEV_HARNESS__.getControllerState().persistence`);
      const stB0 = await tabB.client.evalJson(`globalThis.__FE003_DEV_HARNESS__.getControllerState().persistence`);
      const [buyA, buyB] = await Promise.all([
        tabA.client.evalJson(`globalThis.__FE003_DEV_HARNESS__.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' })`),
        tabB.client.evalJson(`globalThis.__FE003_DEV_HARNESS__.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' })`),
      ]);
      const stA1 = await tabA.client.evalJson(`({ gold: globalThis.__FE003_DEV_HARNESS__.getControllerState().player?.gold, pers: globalThis.__FE003_DEV_HARNESS__.getControllerState().persistence })`);
      const stB1 = await tabB.client.evalJson(`({ gold: globalThis.__FE003_DEV_HARNESS__.getControllerState().player?.gold, pers: globalThis.__FE003_DEV_HARNESS__.getControllerState().persistence })`);
      const okCount = (buyA.ok ? 1 : 0) + (buyB.ok ? 1 : 0);
      record(
        'P13_1_dual_tab_concurrent_writes',
        stA0.status === 'READY' &&
          stB0.status === 'READY' &&
          stA0.identity.epoch === stB0.identity.epoch &&
          okCount === 1 &&
          ((buyA.ok && stA1.gold === '290') || (buyB.ok && stB1.gold === '290')),
        { stA0, stB0, buyA, buyB, stA1, stB1 }
      );
    } finally {
      tabA.client.close();
      await closeTab(debugPort, tabA.targetId);
      if (tabB) {
        tabB.client.close();
        await closeTab(debugPort, tabB.targetId);
      }
    }
  }

  // 3. Normal lock release across tabs (`dev.fe003.web.dual3`)
  {
    const domain = 'dev.fe003.web.dual3';
    const tabA = await openNewTab(debugPort, `http://127.0.0.1:${devServer.port}/?autoTick=0&domain=${domain}`);
    let tabB = null;
    try {
      await waitDevReady(tabA.client);
      tabB = await openNewTab(debugPort, `http://127.0.0.1:${devServer.port}/?autoTick=0&domain=${domain}`);
      await waitDevReady(tabB.client);
      await tabA.client.evalJson(`(() => {
        globalThis.__HOLD_DONE__ = false;
        navigator.locks.request('idle-fishing:save:' + ${JSON.stringify(domain)}, { mode: 'exclusive' }, () => new Promise((r) => {
          setTimeout(() => { globalThis.__HOLD_DONE__ = true; r(); }, 450);
        }));
      })()`);
      const t0 = Date.now();
      const buyB = await tabB.client.evalJson(`globalThis.__FE003_DEV_HARNESS__.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' })`);
      const elapsed = Date.now() - t0;
      const holdDone = await tabA.client.evalJson(`globalThis.__HOLD_DONE__`);
      record('P13_3_dual_tab_normal_lock_release', buyB.ok === true && holdDone === true && elapsed >= 350, { buyB, holdDone, elapsed });
    } finally {
      tabA.client.close();
      await closeTab(debugPort, tabA.targetId);
      if (tabB) {
        tabB.client.close();
        await closeTab(debugPort, tabB.targetId);
      }
    }
  }

  // 4 & 5. Abnormal close of lock-holding tab + recovery of incomplete tx (`dev.fe003.web.dual4`)
  {
    const domain = 'dev.fe003.web.dual4';
    const tabA = await openNewTab(debugPort, `http://127.0.0.1:${devServer.port}/?autoTick=0&domain=${domain}`);
    const tabB = await openNewTab(debugPort, `http://127.0.0.1:${devServer.port}/?autoTick=0&deferInit=1&domain=${domain}`);
    try {
      await Promise.all([waitDevReady(tabA.client), waitDevReady(tabB.client)]);
      // Tab A acquires exclusive Web Lock indefinitely AND leaves a valid pending tx marker in IndexedDB
      await tabA.client.evalJson(`(async () => {
        const h = globalThis.__FE003_DEV_HARNESS__;
        await h.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
        h.armNextFileFault({ op: 'write', pathPattern: 'save_slot_', mode: 'THROW', message: 'MID_TX_CRASH' });
        await h.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
        await new Promise((locked) => {
          navigator.locks.request('idle-fishing:save:' + ${JSON.stringify(domain)}, { mode: 'exclusive' }, () => {
            locked();
            return new Promise(() => {}); // held until tab abnormally closes!
          });
        });
      })()`);

      // Tab B starts initialize() -> blocks waiting on Tab A's Web Lock
      const tabBInitPromise = tabB.client.evalJson(`globalThis.__FE003_DEV_HARNESS__.initialize()`);
      await sleep(250);
      // Abnormally close Tab A while holding lock
      tabA.client.close();
      await closeTab(debugPort, tabA.targetId);

      // Browser releases Tab A's lock -> Tab B finishes initialize() and sees FROZEN pending recovery
      const tabBInit = await tabBInitPromise;
      const tabBState = await tabB.client.evalJson(`globalThis.__FE003_DEV_HARNESS__.getControllerState()`);
      const tabBRec = await tabB.client.evalJson(`globalThis.__FE003_DEV_HARNESS__.recoverStandard()`);
      const tabBAfter = await tabB.client.evalJson(`globalThis.__FE003_DEV_HARNESS__.getControllerState()`);
      record(
        'P13_4_5_abnormal_close_lock_takeover_and_tx_recovery',
        tabBInit.ok === true &&
          tabBState.persistence.status === 'FROZEN' &&
          tabBRec.outcome === 'RECOVERED_VALID' &&
          tabBAfter.persistence.status === 'READY' &&
          tabBAfter.player?.gold === '290',
        { tabBInit, tabBFreeze: tabBState.persistence, tabBRec: tabBRec.outcome, goldAfter: tabBAfter.player?.gold }
      );
    } finally {
      tabB.client.close();
      await closeTab(debugPort, tabB.targetId);
    }
  }

  // 6. Old-generation Tab A cannot overwrite New-generation Tab B (`dev.fe003.web.dual6`)
  {
    const domain = 'dev.fe003.web.dual6';
    const tabA = await openNewTab(debugPort, `http://127.0.0.1:${devServer.port}/?autoTick=0&domain=${domain}`);
    let tabB = null;
    try {
      await waitDevReady(tabA.client);
      tabB = await openNewTab(debugPort, `http://127.0.0.1:${devServer.port}/?autoTick=0&domain=${domain}`);
      await waitDevReady(tabB.client);
      const aPersBefore = await tabA.client.evalJson(`globalThis.__FE003_DEV_HARNESS__.getControllerState().persistence`);
      const bNewGen = await tabB.client.evalJson(`(async () => {
        const h = globalThis.__FE003_DEV_HARNESS__;
        const ch = await h.requestDelete();
        await h.confirmDelete(ch.data.token);
        const ng = await h.startNewGame();
        await h.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
        return { epoch: ng.data.identity.epoch, generation: ng.data.identity.generation, gold: h.getControllerState().player?.gold };
      })()`);
      // Stale Tab A tries to write to old generation
      const staleWrite = await tabA.client.evalJson(`globalThis.__FE003_DEV_HARNESS__.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' })`);
      const bVerify = await tabB.client.evalJson(`(async () => {
        const h = globalThis.__FE003_DEV_HARNESS__;
        const st = h.getControllerState();
        return { epoch: st.persistence.status === 'READY' ? st.persistence.identity.epoch : null, generation: st.persistence.status === 'READY' ? st.persistence.identity.generation : null, gold: st.player?.gold };
      })()`);
      record(
        'P13_6_old_generation_tab_cannot_overwrite_new',
        staleWrite.ok === false &&
          aPersBefore.status === 'READY' &&
          aPersBefore.identity.generation === '1' &&
          BigInt(bNewGen.generation) > BigInt(aPersBefore.identity.generation) &&
          bNewGen.epoch !== aPersBefore.identity.epoch &&
          bVerify.generation === bNewGen.generation &&
          bVerify.epoch === bNewGen.epoch &&
          bVerify.gold === '290',
        { aPersBefore, bNewGen, staleWrite, bVerify }
      );
    } finally {
      tabA.client.close();
      await closeTab(debugPort, tabA.targetId);
      if (tabB) {
        tabB.client.close();
        await closeTab(debugPort, tabB.targetId);
      }
    }
  }

  // 7. Distinct storage domains do not block each other (`domX` vs `domY`)
  {
    const tabA = await openNewTab(debugPort, `http://127.0.0.1:${devServer.port}/?autoTick=0&domain=dev.fe003.web.domX`);
    const tabB = await openNewTab(debugPort, `http://127.0.0.1:${devServer.port}/?autoTick=0&domain=dev.fe003.web.domY`);
    try {
      await Promise.all([waitDevReady(tabA.client), waitDevReady(tabB.client)]);
      await tabA.client.evalJson(`(() => {
        navigator.locks.request('idle-fishing:save:dev.fe003.web.domX', { mode: 'exclusive' }, () => new Promise(() => {}));
      })()`);
      const t0 = Date.now();
      const buyY = await tabB.client.evalJson(`globalThis.__FE003_DEV_HARNESS__.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' })`);
      const elapsed = Date.now() - t0;
      record('P13_7_distinct_domains_non_blocking', buyY.ok === true && elapsed < 2500, { buyY, elapsed });
    } finally {
      tabA.client.close();
      tabB.client.close();
      await closeTab(debugPort, tabA.targetId);
      await closeTab(debugPort, tabB.targetId);
    }
  }

  // 8. Missing Web Locks in Fe003Dev fails closed (FROZEN / LOCK_UNAVAILABLE) with 0 writes
  {
    const tabNoLock = await openNewTab(debugPort, 'about:blank');
    try {
      await tabNoLock.client.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `Object.defineProperty(Navigator.prototype, 'locks', { get: () => undefined, configurable: true });`,
      });
      await tabNoLock.client.send('Page.navigate', {
        url: `http://127.0.0.1:${devServer.port}/?autoTick=0&domain=dev.fe003.web.nolock`,
      });
      await waitDevReady(tabNoLock.client);
      const res = await tabNoLock.client.evalJson(`(async () => {
        const h = globalThis.__FE003_DEV_HARNESS__;
        const st = h.getControllerState();
        const files = await h.inspectDomainFiles();
        return { lockAvailable: h.lockAvailable, persistence: st.persistence, fileCount: Object.keys(files).length };
      })()`);
      record(
        'P13_8_missing_web_locks_fail_closed',
        res.lockAvailable === false &&
          res.persistence.status === 'FROZEN' &&
          res.persistence.reason === 'LOCK_UNAVAILABLE' &&
          res.fileCount === 0,
        res
      );
    } finally {
      tabNoLock.client.close();
      await closeTab(debugPort, tabNoLock.targetId);
    }
  }

  const primaryErrors = cdp.drainErrors();
  record('zero_console_or_page_errors', primaryErrors.length === 0, { errorCount: primaryErrors.length, primaryErrors });
} finally {
  if (cdp) cdp.close();
  chrome.kill();
  prodServer.server.close();
  devServer.server.close();
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  } catch {}
}

fs.writeFileSync(path.join(evidenceDir, 'fe003-chrome-persistence-report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ status: report.status, totalChecks: Object.keys(report.checks).length, failures: report.failures }, null, 2));
if (report.status !== 'PASS') process.exit(1);
