/**
 * FE-002 Category C Real Chrome E2E & Screenshot Verifier.
 *
 * Launches isolated headless Chrome (via CDP, zero external dependencies) against BOTH:
 * 1. Formal Production Web Build (`apps/game-client/build/web-mobile`, `MainGame.scene`):
 *    - Proves strict fail-closed `PRODUCTION_UNBOUND` with ZERO fallback to dev fixtures/MemorySave.
 * 2. Isolated Dev Web Build (`apps/game-client/build/web-mobile-fe002-dev`, `Fe002Dev.scene`):
 *    - Exercises the REAL BE-008 `createGameApplication` + `createProductionFishingEngine()`
 *      inside the compiled Cocos Creator 3.8.8 Web bundle across all 10 UI panels,
 *      complete fishing loop, shop, stats, warehouse, aquarium, policies, collection,
 *      ads, offline reports, FROZEN -> recovery, and DELETE -> DELETED -> startNewGame!
 *    - Captures real PNG screenshots & writes full JSON verification report.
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
const evidenceDir = process.env.FE002_WEB_EVIDENCE_DIR
  ? path.resolve(repoRoot, process.env.FE002_WEB_EVIDENCE_DIR)
  : path.join(repoRoot, 'reports/frontend/FE-002/evidence');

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

for (const dir of [prodBuildDir, devBuildDir]) {
  if (!fs.existsSync(path.join(dir, 'index.html'))) {
    console.error(`[FE-002 Web E2E] FAIL: index.html missing at ${dir}`);
    process.exit(1);
  }
}

const assertions = [];
const failures = [];
function assertCheck(name, condition, detail) {
  assertions.push({ name, status: condition ? 'PASS' : 'FAIL', detail });
  if (!condition) failures.push(`${name}: ${detail}`);
}

const chromeExe = findChrome();
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fe002-web-chrome-'));
const debugPort = 9422 + Math.floor(Math.random() * 300);
const prodServer = await startStaticServer(prodBuildDir);
const devServer = await startStaticServer(devBuildDir);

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

const report = {
  executedAtUtc: new Date().toISOString(),
  host: { chromeExe, viewport: '390x844@2x' },
  consoleErrors: [],
  uncaughtExceptions: [],
  screenshots: [],
  checks: {},
  assertions,
  failures,
};

let cdp = null;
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

  const drainErrors = (phase) => {
    for (const ev of cdp.events) {
      if (ev.method === 'Runtime.exceptionThrown') {
        report.uncaughtExceptions.push({ phase, text: ev.params?.exceptionDetails?.text || JSON.stringify(ev.params) });
      } else if (ev.method === 'Runtime.consoleAPICalled' && ev.params?.type === 'error') {
        const msg = (ev.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        report.consoleErrors.push({ phase, msg });
      }
    }
    cdp.events.length = 0;
  };

  const snapPng = async (filename) => {
    const out = path.join(evidenceDir, filename);
    await new Promise((r) => setTimeout(r, 250));
    await cdp.screenshot(out);
    report.screenshots.push(path.relative(repoRoot, out).replace(/\\/g, '/'));
  };

  // =========================================================================
  // PART 1: Formal Production Build (`MainGame.scene`) — Fail-Closed Audit
  // =========================================================================
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${prodServer.port}/` });
  await waitUntil(
    () => cdp.evalJson(`Boolean(globalThis.__FORMAL_GAME_STATUS__ && globalThis.__FORMAL_GAME_STATUS__.ready)`),
    25000,
    'FormalGameBootEntry ready'
  );
  await new Promise((r) => setTimeout(r, 400));
  const prodStatus = await cdp.evalJson(`({
    entry: globalThis.__FORMAL_GAME_STATUS__.entry,
    bindingMode: globalThis.__FORMAL_GAME_STATUS__.bindingMode,
    blockedReasons: globalThis.__FORMAL_GAME_STATUS__.blockedReasons,
    snapshot: globalThis.__FORMAL_GAME_STATUS__.getSnapshot(),
    hasDevHarness: typeof globalThis.__FE002_DEV_HARNESS__ !== 'undefined',
    hasSpikeHarness: typeof globalThis.__SPIKE_HARNESS__ !== 'undefined',
  })`);
  report.checks.productionEntry = prodStatus;
  await snapPng('web-prod-blocked.png');
  drainErrors('production');

  assertCheck(
    'fe002_web_prod_fail_closed_no_dev_fallback',
    prodStatus.entry === 'FormalGameBootEntry' &&
      prodStatus.bindingMode === 'PRODUCTION_UNBOUND' &&
      prodStatus.snapshot.bound === false &&
      prodStatus.snapshot.canDispatchBusinessCommands === false &&
      prodStatus.blockedReasons.length >= 1 &&
      prodStatus.blockedReasons.some((r) => r.includes('FORMAL_CONTENT_CONFIG_MISSING')) &&
      prodStatus.hasDevHarness === false &&
      prodStatus.hasSpikeHarness === false,
    JSON.stringify({ bindingMode: prodStatus.bindingMode, blockedReasons: prodStatus.blockedReasons })
  );

  // =========================================================================
  // PART 2: Isolated Dev Build (`Fe002Dev.scene`) — Real BE-008 Engine E2E
  // =========================================================================
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${devServer.port}/` });
  await waitUntil(
    () => cdp.evalJson(`Boolean(globalThis.__FE002_DEV_HARNESS__ && globalThis.__FE002_DEV_HARNESS__.ready)`),
    25000,
    'Fe002DevBootEntry ready'
  );
  await new Promise((r) => setTimeout(r, 400));

  const devBoot = await cdp.evalJson(`globalThis.__FE002_DEV_HARNESS__.getSnapshot()`);
  report.checks.devBoot = devBoot;
  await snapPng('web-dev-01-home-idle.png');
  assertCheck(
    'fe002_web_dev_boot_real_engine_running',
    devBoot.bindingMode === 'EXPLICIT_DEV_REAL_ENGINE' &&
      devBoot.runState === 'RUNNING' &&
      devBoot.persistenceStatus === 'READY' &&
      devBoot.canDispatchBusinessCommands === true,
    JSON.stringify({ runState: devBoot.runState, rev: devBoot.revision, mode: devBoot.bindingMode })
  );

  // 2. Real fishing loop: START_FISHING -> real clock advance & tick -> real settlement -> STOP_FISHING
  const fishingLoop = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE002_DEV_HARNESS__;
    const start = await h.dispatchCommand({ type: 'START_FISHING' });
    let catches = 0n;
    for (let i = 0; i < 15; i += 1) {
      await h.advanceClockAndTick(2500);
      const st = h.getControllerState();
      catches = BigInt(st.statistics?.counts.successes ?? '0');
      if (catches >= 3n) break;
    }
    const stop = await h.dispatchCommand({ type: 'STOP_FISHING' });
    return {
      startOk: start.ok,
      stopOk: stop.ok,
      catches: catches.toString(),
      snapshot: h.getSnapshot(),
      player: h.getControllerState().player,
    };
  })()`);
  report.checks.fishingLoop = fishingLoop;
  await snapPng('web-dev-02-home-caught.png');
  assertCheck(
    'fe002_web_dev_real_fishing_loop',
    fishingLoop.startOk === true &&
      fishingLoop.stopOk === true &&
      BigInt(fishingLoop.catches) >= 3n &&
      BigInt(fishingLoop.player.unspent) >= 5n,
    JSON.stringify({ catches: fishingLoop.catches, level: fishingLoop.player.level, unspent: fishingLoop.player.unspent })
  );

  // 3. Gear & Region panel + unlock river
  const gearCheck = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE002_DEV_HARNESS__;
    h.navigateTo('gear');
    const unlock = await h.dispatchCommand({ type: 'UNLOCK_REGION', regionId: 'region.river' });
    return { unlockOk: unlock.ok, snapshot: h.getSnapshot() };
  })()`);
  report.checks.gear = gearCheck;
  await snapPng('web-dev-03-gear.png');
  assertCheck('fe002_web_dev_gear_unlock_region', gearCheck.unlockOk === true && gearCheck.snapshot.route === 'gear', JSON.stringify(gearCheck.snapshot.panels.gear));

  // 4. Stats panel + ALLOCATE
  const statsCheck = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE002_DEV_HARNESS__;
    h.navigateTo('stats');
    const alloc = await h.dispatchCommand({
      type: 'ALLOCATE',
      points: { strength: '2', skill: '1', agility: '0', perception: '0', luck: '0' },
    });
    return { allocOk: alloc.ok, snapshot: h.getSnapshot() };
  })()`);
  report.checks.stats = statsCheck;
  await snapPng('web-dev-04-stats.png');
  assertCheck('fe002_web_dev_stats_allocate', statsCheck.allocOk === true && statsCheck.snapshot.route === 'stats', JSON.stringify(statsCheck.snapshot.panels.stats));

  // 5. Shop panel + BUY offer.rod.plus
  const shopCheck = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE002_DEV_HARNESS__;
    h.navigateTo('shop');
    const buy = await h.dispatchCommand({ type: 'BUY', offerId: 'offer.rod.plus', quantity: '1' });
    return { buyOk: buy.ok, goldDelta: buy.ok ? buy.data.goldDelta : null, snapshot: h.getSnapshot() };
  })()`);
  report.checks.shop = shopCheck;
  await snapPng('web-dev-05-shop.png');
  assertCheck('fe002_web_dev_shop_buy', shopCheck.buyOk === true && shopCheck.goldDelta === '-80', JSON.stringify(shopCheck.snapshot.panels.shop));

  // 6. Warehouse panel + lock + protected sell confirmation
  const whCheck = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE002_DEV_HARNESS__;
    h.navigateTo('warehouse');
    const page = h.queryFish({ limit: 5, sort: 'TIME_DESC' });
    const first = page.ok ? page.data.items[0] : null;
    const lock = first ? await h.dispatchCommand({ type: 'SET_FISH_LOCK', fishId: first.id, locked: true }) : { ok: false };
    const sellBlocked = first ? await h.dispatchCommand({ type: 'SELL_FISH', fishIds: [first.id], confirmProtected: false }) : { ok: false };
    return {
      totalFish: page.ok ? page.data.total : 0,
      lockOk: lock.ok,
      sellBlockedCode: !sellBlocked.ok ? sellBlocked.error.code : null,
      snapshot: h.getSnapshot(),
    };
  })()`);
  report.checks.warehouse = whCheck;
  await snapPng('web-dev-06-warehouse.png');
  assertCheck(
    'fe002_web_dev_warehouse_lock_and_protect',
    whCheck.totalFish >= 3 && whCheck.lockOk === true && whCheck.sellBlockedCode === 'FISH_PROTECTED',
    JSON.stringify({ totalFish: whCheck.totalFish, sellBlockedCode: whCheck.sellBlockedCode })
  );

  // 7. Aquarium panel + BUY_TANK + MOVE_FISH
  const aqCheck = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE002_DEV_HARNESS__;
    h.navigateTo('aquarium');
    const buyTank = await h.dispatchCommand({ type: 'BUY_TANK', typeId: 'tank.basic', slot: 1 });
    const st = h.getControllerState();
    const tank = st.tanks[0];
    const page = h.queryFish({ limit: 1, sort: 'TIME_DESC', owner: { kind: 'WAREHOUSE' } });
    const move = tank && page.ok && page.data.items[0]
      ? await h.dispatchCommand({ type: 'MOVE_FISH', fishId: page.data.items[0].id, destination: { kind: 'TANK', tankId: tank.id } })
      : { ok: false };
    return { buyTankOk: buyTank.ok, moveOk: move.ok, snapshot: h.getSnapshot() };
  })()`);
  report.checks.aquarium = aqCheck;
  await snapPng('web-dev-07-aquarium.png');
  assertCheck('fe002_web_dev_aquarium_buy_and_move', aqCheck.buyTankOk === true && aqCheck.moveOk === true, JSON.stringify(aqCheck.snapshot.panels.aquarium));

  // 8. Policies panel + SET_POLICIES
  const polCheck = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE002_DEV_HARNESS__;
    h.navigateTo('policies');
    const setPol = await h.dispatchCommand({
      type: 'SET_POLICIES',
      policies: {
        retain: [{ id: 'rule.retain.newRecord', enabled: true, predicate: { type: 'NEW_RECORD' } }],
        sell: [],
        overflow: 'SMART_SELL',
        replenish: { enabled: true, batch: 5, reserveGold: '50', onInsufficient: 'FREE' },
      },
    });
    return { setPolOk: setPol.ok, snapshot: h.getSnapshot() };
  })()`);
  report.checks.policies = polCheck;
  await snapPng('web-dev-08-policies.png');
  assertCheck('fe002_web_dev_policies_submit', polCheck.setPolOk === true, JSON.stringify(polCheck.snapshot.panels.policies));

  // 9. Collection panel + hidden whitelist check
  const colCheck = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE002_DEV_HARNESS__;
    h.navigateTo('collection');
    const enc = h.queryEncyclopedia({ limit: 50 });
    const rec = h.queryRecords({ limit: 50 });
    return {
      encIds: enc.ok ? enc.data.items.map((x) => x.id) : [],
      recordCount: rec.ok ? rec.data.total : 0,
      snapshot: h.getSnapshot(),
    };
  })()`);
  report.checks.collection = colCheck;
  await snapPng('web-dev-09-collection.png');
  assertCheck(
    'fe002_web_dev_collection_hidden_whitelist',
    !colCheck.encIds.includes('species.hidden') && colCheck.recordCount >= 1,
    JSON.stringify({ encIds: colCheck.encIds, recordCount: colCheck.recordCount })
  );

  // 10. Ads panel (AD_UNAVAILABLE without coordinator)
  const adsCheck = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE002_DEV_HARNESS__;
    h.navigateTo('ads');
    const adCmd = await h.dispatchCommand({ type: 'BEGIN_AD', target: { kind: 'SPEED' } });
    return {
      adErrorCode: !adCmd.ok ? adCmd.error.code : null,
      snapshot: h.getSnapshot(),
    };
  })()`);
  report.checks.ads = adsCheck;
  await snapPng('web-dev-10-ads.png');
  assertCheck('fe002_web_dev_ads_unavailable', adsCheck.adErrorCode === 'AD_UNAVAILABLE', JSON.stringify(adsCheck.snapshot.panels.ads));

  // 11. Reports, FROZEN -> Recovery, and DELETE -> DELETED -> startNewGame
  const reportsCheck = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE002_DEV_HARNESS__;
    h.navigateTo('reports');
    const goldBefore = h.getControllerState().player.gold;
    const reps = h.queryReports({ limit: 10 });
    const goldAfter = h.getControllerState().player.gold;
    return {
      reportCount: reps.ok ? reps.data.total : 0,
      goldUnchanged: goldBefore === goldAfter,
      snapshot: h.getSnapshot(),
    };
  })()`);
  report.checks.reports = reportsCheck;
  await snapPng('web-dev-11-reports.png');
  assertCheck('fe002_web_dev_reports_readonly', reportsCheck.reportCount === 1 && reportsCheck.goldUnchanged === true, JSON.stringify(reportsCheck));

  const frozenAndRecover = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE002_DEV_HARNESS__;
    const unc = await h.injectCommitUncertainAndDispatch({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
    const frozenSnap = h.getSnapshot();
    return { uncCode: !unc.ok ? unc.error.code : null, frozenSnap };
  })()`);
  await snapPng('web-dev-12-frozen.png');
  const recovered = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE002_DEV_HARNESS__;
    const rec = await h.recoverStandard();
    const delReq = await h.requestDelete();
    const delConf = delReq.ok ? await h.confirmDelete(delReq.data.token) : { ok: false };
    const deletedSnap = h.getSnapshot();
    return { recOutcome: rec.outcome, delOk: delConf.ok, deletedSnap };
  })()`);
  await snapPng('web-dev-13-deleted.png');
  const restarted = await cdp.evalJson(`(async () => {
    const h = globalThis.__FE002_DEV_HARNESS__;
    const ng = await h.startNewGame();
    return { newGameOk: ng.ok, finalSnap: h.getSnapshot() };
  })()`);
  report.checks.recoveryAndDelete = { frozenAndRecover, recovered, restarted };
  assertCheck(
    'fe002_web_dev_frozen_recover_delete_newgame',
    frozenAndRecover.uncCode === 'SAVE_UNCERTAIN' &&
      frozenAndRecover.frozenSnap.persistenceStatus === 'FROZEN' &&
      frozenAndRecover.frozenSnap.route === 'recovery' &&
      recovered.recOutcome === 'RECOVERED_VALID' &&
      recovered.delOk === true &&
      recovered.deletedSnap.runState === 'DELETED' &&
      recovered.deletedSnap.route === 'deleted' &&
      restarted.newGameOk === true &&
      restarted.finalSnap.runState === 'RUNNING',
    JSON.stringify({
      uncCode: frozenAndRecover.uncCode,
      recOutcome: recovered.recOutcome,
      deletedRoute: recovered.deletedSnap.route,
      restartedRunState: restarted.finalSnap.runState,
    })
  );

  drainErrors('dev');
  assertCheck(
    'fe002_web_zero_console_and_uncaught_errors',
    report.consoleErrors.length === 0 && report.uncaughtExceptions.length === 0,
    JSON.stringify({ consoleErrors: report.consoleErrors, uncaughtExceptions: report.uncaughtExceptions })
  );
} finally {
  if (cdp) cdp.close();
  chrome.kill();
  prodServer.server.close();
  devServer.server.close();
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  } catch {}
}

fs.mkdirSync(evidenceDir, { recursive: true });
const reportPath = path.join(evidenceDir, 'web-e2e-report.json');
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');

console.log(
  `[FE-002 Web E2E] ${assertions.filter((a) => a.status === 'PASS').length}/${assertions.length} assertions PASSED, ${report.screenshots.length} screenshots -> ${reportPath}`
);
if (failures.length > 0) {
  console.error('[FE-002 Web E2E] FAILURES:\n' + failures.join('\n'));
  process.exit(1);
}
process.exit(0);
