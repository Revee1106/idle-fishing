/**
 * FE-003-R3-02 Real Chrome Dev Entry (`Fe003DevBootEntry`) RecoveryOwner Lifecycle Verifier.
 *
 * Modes:
 * - `--mode=red`: Verifies the pre-fix defect on the real `web-mobile-fe003-dev` build using existing
 *   `__FE003_DEV_HARNESS__` APIs (destroying secondary controller while component stays alive does NOT cancel
 *   BE-009 recovery before mutation).
 * - `--mode=green` (default): Verifies all R3-02 acceptance criteria against the fixed `Fe003DevBootEntry`:
 *   1. Controller destroyed while scene component stays alive (both primary & secondary).
 *   2. Controller destroyed while waiting for formal SaveDomainLock (Web Locks) -> CANCELLED_DESTROYED,
 *      mutationStarted=false, zero writes/removes, identical disk snapshot, zero late UI updates.
 *   3. Controller destroyed after recoverSave scan finishes and before first persistent mutation ->
 *      CANCELLED_DESTROYED, mutationStarted=false, zero writes/removes, identical disk snapshot, zero late UI updates,
 *      followed by fresh same-domain instance takeover & valid BUY.
 *   4. Controller destroyed after first persistent mutation started -> COMPLETED_AFTER_DESTROY, mutationStarted=true,
 *      safe completion, zero late UI updates, clean tx state & takeover.
 *   5. One secondary controller destroyed does NOT affect primary or other living secondary controllers.
 *   6. Zero console/page errors.
 */
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const devBuildDir = path.join(repoRoot, 'apps/game-client/build/web-mobile-fe003-dev');

function arg(prefix, fallback = null) {
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const mode = arg('--mode=', 'green');
const outPath = path.resolve(
  repoRoot,
  arg(
    '--out=',
    mode === 'red'
      ? 'reports/frontend/FE-003-R3/evidence/red/r3-02-red-chrome.json'
      : 'reports/frontend/FE-003-R3/evidence/green/r3-02-green-chrome.json'
  )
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
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitDevReady(cdp) {
  await waitUntil(() => cdp.evalJson('Boolean(globalThis.__FE003_DEV_HARNESS__?.ready)'), 25000, 'Fe003DevBootEntry ready');
  await sleep(200);
}

if (!fs.existsSync(path.join(devBuildDir, 'index.html'))) {
  throw new Error(`Missing required Cocos build at ${devBuildDir}`);
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = addr.port;
      srv.close(() => resolve(port));
    });
  });
}

const devServer = await startStaticServer(devBuildDir);
const debugPort = await getFreePort();
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), `fe003-r3-02-${mode}-`));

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
  { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true }
);
let chromeStderr = '';
chrome.stderr?.on('data', (chunk) => {
  if (chromeStderr.length < 4000) chromeStderr += String(chunk);
});

const report = {
  schema: 'fe003-r3-02-dev-recovery-owner-v1',
  mode,
  executedAtUtc: new Date().toISOString(),
  status: 'PASS',
  scenarios: {},
  assertions: {},
  failures: [],
};

function assertCheck(id, ok, detail) {
  report.assertions[id] = { status: ok ? 'PASS' : 'FAIL', detail };
  if (!ok) {
    report.status = 'FAIL';
    report.failures.push(`${id}: ${JSON.stringify(detail)}`);
    console.log(`[R3-02 ${mode.toUpperCase()}] FAIL ${id} -> ${JSON.stringify(detail)}`);
  } else {
    console.log(`[R3-02 ${mode.toUpperCase()}] PASS ${id}`);
  }
}

try {
  await waitUntil(async () => {
    try {
      const r = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      return r.ok;
    } catch {
      return false;
    }
  }, 15000, 'Chrome DevTools endpoint');

  // Helper to seed a domain into FROZEN PENDING_RECOVERY_REQUIRED state with an in-flight uncertain BUY
  async function runScenarioInTab(domain, scriptBody) {
    const tab = await openNewTab(
      debugPort,
      `http://127.0.0.1:${devServer.port}/?autoTick=0&domain=${encodeURIComponent(domain)}`
    );
    try {
      await waitDevReady(tab.client);
      const data = await tab.client.evalJson(scriptBody);
      const errs = tab.client.drainErrors();
      return { data, consoleErrors: errs.length };
    } finally {
      tab.client.close();
      await closeTab(debugPort, tab.targetId);
    }
  }

  if (mode === 'red') {
    // RED-1: Secondary controller destroyed while waiting for lock -> in pre-fix code, does NOT cancel!
    const redLock = await runScenarioInTab(
      'dev.fe003.r3.red.lock',
      `(async () => {
        const h = globalThis.__FE003_DEV_HARNESS__;
        h.armNextFileFault({ op: 'write', pathPattern: 'save_slot_', mode: 'WRITE_THEN_THROW_UNCERTAIN' });
        const buyRes = await h.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
        const sec = await h.createSecondaryInstance();
        const beforeFiles = await h.inspectDomainFiles();

        let releaseLock;
        let lockHeldResolve;
        const lockHeld = new Promise((r) => { lockHeldResolve = r; });
        const lockDone = navigator.locks.request('idle-fishing:save:dev.fe003.r3.red.lock', { mode: 'exclusive' }, () => {
          lockHeldResolve();
          return new Promise((r) => { releaseLock = r; });
        });
        await lockHeld;

        const recP = sec.recoverStandard();
        await new Promise((r) => setTimeout(r, 60));
        sec.destroy();
        releaseLock();
        await lockDone;
        const recRes = await recP;
        const afterFiles = await h.inspectDomainFiles();
        return {
          buyCode: buyRes.ok ? null : buyRes.error.code,
          secInitState: sec.init?.ok ? sec.init.data.state : null,
          secDestroyedAfterDestroy: sec.getState().destroyed,
          recRes,
          hadTxBefore: 'save_tx_state.json' in beforeFiles,
          hasTxAfter: 'save_tx_state.json' in afterFiles,
          diskUnchanged: JSON.stringify(beforeFiles) === JSON.stringify(afterFiles),
        };
      })()`
    );
    report.scenarios.redLock = redLock;

    // RED-2: Secondary controller destroyed after scan finishes, before first mutation -> in pre-fix code, mutates disk!
    const redScan = await runScenarioInTab(
      'dev.fe003.r3.red.scan',
      `(async () => {
        const h = globalThis.__FE003_DEV_HARNESS__;
        h.armNextFileFault({ op: 'write', pathPattern: 'save_slot_', mode: 'WRITE_THEN_THROW_UNCERTAIN' });
        const buyRes = await h.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
        const sec = await h.createSecondaryInstance();
        const beforeFiles = await h.inspectDomainFiles();

        h.armNextFileFault({ op: 'read', pathPattern: 'save_slot_2.json', mode: 'PAUSE_AFTER' });
        const recP = sec.recoverStandard();
        const paused = await h.waitForPausedFileOp();
        sec.destroy();
        h.resumePausedFileOp();
        const recRes = await recP;
        const afterFiles = await h.inspectDomainFiles();
        return {
          buyCode: buyRes.ok ? null : buyRes.error.code,
          paused,
          recRes,
          hadTxBefore: 'save_tx_state.json' in beforeFiles,
          hasTxAfter: 'save_tx_state.json' in afterFiles,
          diskUnchanged: JSON.stringify(beforeFiles) === JSON.stringify(afterFiles),
        };
      })()`
    );
    report.scenarios.redScan = redScan;

    assertCheck(
      'red_lock_destroy_failed_to_cancel_in_pre_fix',
      redLock.data.hadTxBefore === true &&
        redLock.data.secDestroyedAfterDestroy === true &&
        redLock.data.recRes.outcome !== 'CANCELLED_DESTROYED' &&
        redLock.data.diskUnchanged === false,
      redLock.data
    );
    assertCheck(
      'red_scan_destroy_failed_to_cancel_in_pre_fix',
      redScan.data.hadTxBefore === true &&
        redScan.data.recRes.outcome !== 'CANCELLED_DESTROYED' &&
        redScan.data.diskUnchanged === false,
      redScan.data
    );
  } else {
    // GREEN-1: Primary controller destroyed (while component stays alive!) after scan, before first mutation
    const g1PrimaryPreMutation = await runScenarioInTab(
      'dev.fe003.r3.green.p1',
      `(async () => {
        const h = globalThis.__FE003_DEV_HARNESS__;
        h.armNextFileFault({ op: 'write', pathPattern: 'save_slot_', mode: 'WRITE_THEN_THROW_UNCERTAIN' });
        const buyRes = await h.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
        // Re-create primary-equivalent state via reload? Wait: after uncertain BUY, primary is already FROZEN!
        const beforeFiles = await h.inspectDomainFiles();
        let notificationsAfterDestroy = 0;
        let destroyedSeen = false;
        h.subscribePrimary(() => {
          if (destroyedSeen) notificationsAfterDestroy += 1;
        });

        h.armNextFileFault({ op: 'read', pathPattern: 'save_slot_2.json', mode: 'PAUSE_AFTER' });
        const recP = h.recoverStandard();
        const paused = await h.waitForPausedFileOp();
        const countsBefore = h.getFileIoCounts();
        destroyedSeen = true;
        h.destroyPrimaryControllerOnly();
        const componentAliveDuringDestroy = h.isComponentAlive();
        h.resumePausedFileOp();
        const recRes = await recP;
        const countsAfter = h.getFileIoCounts();
        const afterFiles = await h.inspectDomainFiles();

        // Takeover by fresh secondary instance on the same domain & subsequent BUY
        const fresh = await h.createSecondaryInstance();
        const freshPersistenceBeforeRec = fresh.getState().persistence.status;
        const recFresh = await fresh.recoverStandard();
        const freshPersistenceAfterRec = fresh.getState().persistence.status;
        const buyAfter = await fresh.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
        const freshState = fresh.getState();

        return {
          buyCode: buyRes.ok ? null : buyRes.error.code,
          paused,
          componentAliveDuringDestroy,
          primaryDestroyed: h.isPrimaryControllerDestroyed(),
          recRes,
          writeDelta: countsAfter.write - countsBefore.write,
          removeDelta: countsAfter.remove - countsBefore.remove,
          diskUnchanged: JSON.stringify(beforeFiles) === JSON.stringify(afterFiles),
          notificationsAfterDestroy,
          freshInitState: fresh.init?.ok ? fresh.init.data.state : null,
          freshPersistenceBeforeRec,
          freshPersistenceAfterRec,
          recFreshOutcome: recFresh.outcome,
          buyAfterOk: buyAfter.ok,
          goldAfterTakeoverBuy: freshState.player?.gold ?? null,
        };
      })()`
    );
    report.scenarios.greenPrimaryPreMutation = g1PrimaryPreMutation;

    // GREEN-2: Secondary controller destroyed while waiting for formal lock + component alive + sibling unaffected
    const g2LockAndSibling = await runScenarioInTab(
      'dev.fe003.r3.green.lock',
      `(async () => {
        const h = globalThis.__FE003_DEV_HARNESS__;
        h.armNextFileFault({ op: 'write', pathPattern: 'save_slot_', mode: 'WRITE_THEN_THROW_UNCERTAIN' });
        await h.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
        const sec1 = await h.createSecondaryInstance();
        const sec2 = await h.createSecondaryInstance();
        const beforeFiles = await h.inspectDomainFiles();
        let sec1LateNotifications = 0;
        let sec1Destroyed = false;
        sec1.subscribe(() => {
          if (sec1Destroyed) sec1LateNotifications += 1;
        });

        let releaseLock;
        let lockHeldResolve;
        const lockHeld = new Promise((r) => { lockHeldResolve = r; });
        const lockDone = navigator.locks.request('idle-fishing:save:dev.fe003.r3.green.lock', { mode: 'exclusive' }, () => {
          lockHeldResolve();
          return new Promise((r) => { releaseLock = r; });
        });
        await lockHeld;

        const countsBefore = h.getFileIoCounts();
        const recP = sec1.recoverStandard();
        await new Promise((r) => setTimeout(r, 60));
        sec1Destroyed = true;
        sec1.destroy();
        releaseLock();
        await lockDone;
        const recRes = await recP;
        const countsAfter = h.getFileIoCounts();
        const afterFiles = await h.inspectDomainFiles();

        // Living sibling sec2 and primary must NOT be affected by sec1.destroy()
        const primaryStillAlive = !h.isPrimaryControllerDestroyed();
        const sec2StillAlive = !sec2.getState().destroyed;
        const sec2Rec = await sec2.recoverStandard();
        const sec2Buy = await sec2.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });

        return {
          componentAlive: h.isComponentAlive(),
          recRes,
          writeDelta: countsAfter.write - countsBefore.write,
          removeDelta: countsAfter.remove - countsBefore.remove,
          diskUnchanged: JSON.stringify(beforeFiles) === JSON.stringify(afterFiles),
          sec1LateNotifications,
          primaryStillAlive,
          sec2StillAlive,
          sec2RecOutcome: sec2Rec.outcome,
          sec2BuyOk: sec2Buy.ok,
          sec2GoldAfter: sec2.getState().player?.gold ?? null,
        };
      })()`
    );
    report.scenarios.greenLockAndSibling = g2LockAndSibling;

    // GREEN-3: Secondary controller destroyed after scan, before first mutation + sibling & primary unaffected
    const g3ScanPreMutation = await runScenarioInTab(
      'dev.fe003.r3.green.scan',
      `(async () => {
        const h = globalThis.__FE003_DEV_HARNESS__;
        h.armNextFileFault({ op: 'write', pathPattern: 'save_slot_', mode: 'WRITE_THEN_THROW_UNCERTAIN' });
        await h.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
        const sec1 = await h.createSecondaryInstance();
        const sec2 = await h.createSecondaryInstance();
        const beforeFiles = await h.inspectDomainFiles();

        let sec1LateNotifications = 0;
        let sec1Destroyed = false;
        sec1.subscribe(() => {
          if (sec1Destroyed) sec1LateNotifications += 1;
        });

        h.armNextFileFault({ op: 'read', pathPattern: 'save_slot_2.json', mode: 'PAUSE_AFTER' });
        const countsBefore = h.getFileIoCounts();
        const recP = sec1.recoverStandard();
        const paused = await h.waitForPausedFileOp();
        sec1Destroyed = true;
        sec1.destroy();
        h.resumePausedFileOp();
        const recRes = await recP;
        const countsAfter = h.getFileIoCounts();
        const afterFiles = await h.inspectDomainFiles();

        // Now destroy primary entry while sec2 is STILL alive -> sec2 must still recover!
        h.destroyPrimaryEntry();
        const sec2AliveAfterPrimaryEntryDestroy = !sec2.getState().destroyed;
        const sec2Rec = await sec2.recoverStandard();
        const sec2Buy = await sec2.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });

        return {
          paused,
          recRes,
          writeDelta: countsAfter.write - countsBefore.write,
          removeDelta: countsAfter.remove - countsBefore.remove,
          diskUnchanged: JSON.stringify(beforeFiles) === JSON.stringify(afterFiles),
          sec1LateNotifications,
          sec2AliveAfterPrimaryEntryDestroy,
          sec2RecOutcome: sec2Rec.outcome,
          sec2BuyOk: sec2Buy.ok,
          sec2GoldAfter: sec2.getState().player?.gold ?? null,
        };
      })()`
    );
    report.scenarios.greenScanPreMutation = g3ScanPreMutation;

    // GREEN-4: Controller destroyed AFTER first persistent mutation started -> COMPLETED_AFTER_DESTROY, zero late notifications
    const g4PostMutation = await runScenarioInTab(
      'dev.fe003.r3.green.postmut',
      `(async () => {
        const h = globalThis.__FE003_DEV_HARNESS__;
        h.armNextFileFault({ op: 'write', pathPattern: 'save_slot_', mode: 'WRITE_THEN_THROW_UNCERTAIN' });
        await h.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
        const sec = await h.createSecondaryInstance();
        let lateNotifications = 0;
        let destroyed = false;
        sec.subscribe(() => {
          if (destroyed) lateNotifications += 1;
        });

        // Pause AFTER first persistent write during recovery (mutationStarted is already true!)
        h.armNextFileFault({ op: 'write', mode: 'PAUSE_AFTER' });
        const recP = sec.recoverStandard();
        const paused = await h.waitForPausedFileOp();
        destroyed = true;
        sec.destroy();
        h.resumePausedFileOp();
        const recRes = await recP;

        const afterFiles = await h.inspectDomainFiles();
        const fresh = await h.createSecondaryInstance();
        const freshBuy = await fresh.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
        return {
          paused,
          recRes,
          lateNotifications,
          txCleared: !('save_tx_state.json' in afterFiles),
          freshInitState: fresh.init?.ok ? fresh.init.data.state : null,
          freshPersistence: fresh.getState().persistence.status,
          freshBuyOk: freshBuy.ok,
          freshGoldAfter: fresh.getState().player?.gold ?? null,
        };
      })()`
    );
    report.scenarios.greenPostMutation = g4PostMutation;

    // Assertions for GREEN mode
    assertCheck(
      'g1_primary_destroy_while_component_alive_cancels_pre_mutation',
      g1PrimaryPreMutation.data.componentAliveDuringDestroy === true &&
        g1PrimaryPreMutation.data.primaryDestroyed === true &&
        g1PrimaryPreMutation.data.recRes.outcome === 'CANCELLED_DESTROYED' &&
        g1PrimaryPreMutation.data.recRes.mutationStarted === false &&
        g1PrimaryPreMutation.data.writeDelta === 0 &&
        g1PrimaryPreMutation.data.removeDelta === 0 &&
        g1PrimaryPreMutation.data.diskUnchanged === true &&
        g1PrimaryPreMutation.data.notificationsAfterDestroy === 0,
      g1PrimaryPreMutation.data
    );
    assertCheck(
      'g1_fresh_instance_takes_over_and_buys_after_primary_cancel',
      g1PrimaryPreMutation.data.freshInitState === 'ERROR' &&
        g1PrimaryPreMutation.data.freshPersistenceBeforeRec === 'FROZEN' &&
        g1PrimaryPreMutation.data.recFreshOutcome === 'RECOVERED_VALID' &&
        g1PrimaryPreMutation.data.freshPersistenceAfterRec === 'READY' &&
        g1PrimaryPreMutation.data.buyAfterOk === true &&
        g1PrimaryPreMutation.data.goldAfterTakeoverBuy === '280',
      g1PrimaryPreMutation.data
    );
    assertCheck(
      'g2_secondary_destroy_waiting_for_lock_cancels_with_zero_io',
      g2LockAndSibling.data.componentAlive === true &&
        g2LockAndSibling.data.recRes.outcome === 'CANCELLED_DESTROYED' &&
        g2LockAndSibling.data.recRes.mutationStarted === false &&
        g2LockAndSibling.data.writeDelta === 0 &&
        g2LockAndSibling.data.removeDelta === 0 &&
        g2LockAndSibling.data.diskUnchanged === true &&
        g2LockAndSibling.data.sec1LateNotifications === 0,
      g2LockAndSibling.data
    );
    assertCheck(
      'g2_sibling_and_primary_unaffected_by_secondary_destroy',
      g2LockAndSibling.data.primaryStillAlive === true &&
        g2LockAndSibling.data.sec2StillAlive === true &&
        g2LockAndSibling.data.sec2RecOutcome === 'RECOVERED_VALID' &&
        g2LockAndSibling.data.sec2BuyOk === true &&
        g2LockAndSibling.data.sec2GoldAfter === '280',
      g2LockAndSibling.data
    );
    assertCheck(
      'g3_secondary_destroy_after_scan_before_mutation_cancels_cleanly',
      g3ScanPreMutation.data.recRes.outcome === 'CANCELLED_DESTROYED' &&
        g3ScanPreMutation.data.recRes.mutationStarted === false &&
        g3ScanPreMutation.data.writeDelta === 0 &&
        g3ScanPreMutation.data.removeDelta === 0 &&
        g3ScanPreMutation.data.diskUnchanged === true &&
        g3ScanPreMutation.data.sec1LateNotifications === 0,
      g3ScanPreMutation.data
    );
    assertCheck(
      'g3_secondary_unaffected_by_primary_entry_destroy',
      g3ScanPreMutation.data.sec2AliveAfterPrimaryEntryDestroy === true &&
        g3ScanPreMutation.data.sec2RecOutcome === 'RECOVERED_VALID' &&
        g3ScanPreMutation.data.sec2BuyOk === true &&
        g3ScanPreMutation.data.sec2GoldAfter === '280',
      g3ScanPreMutation.data
    );
    assertCheck(
      'g4_destroy_after_first_mutation_completes_safely_with_zero_late_ui_updates',
      g4PostMutation.data.recRes.outcome === 'COMPLETED_AFTER_DESTROY' &&
        g4PostMutation.data.recRes.mutationStarted === true &&
        g4PostMutation.data.recRes.result?.kind === 'VALID' &&
        g4PostMutation.data.lateNotifications === 0 &&
        g4PostMutation.data.txCleared === true &&
        g4PostMutation.data.freshPersistence === 'READY' &&
        g4PostMutation.data.freshBuyOk === true &&
        g4PostMutation.data.freshGoldAfter === '280',
      g4PostMutation.data
    );
    const totalConsoleErrors =
      g1PrimaryPreMutation.consoleErrors +
      g2LockAndSibling.consoleErrors +
      g3ScanPreMutation.consoleErrors +
      g4PostMutation.consoleErrors;
    assertCheck('zero_chrome_console_or_page_errors', totalConsoleErrors === 0, { totalConsoleErrors });
  }
} finally {
  chrome.kill();
  devServer.server.close();
  await sleep(500);
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch {}
}

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(`[R3-02 ${mode.toUpperCase()}] OVERALL=${report.status} -> ${outPath}`);
if (report.status !== 'PASS') {
  process.exitCode = 1;
}
