/**
 * FE-003-R1 Real Chrome IndexedDB, FilePort Contract, Domain Isolation, & Real In-Flight Transaction Close Verifier.
 *
 * Covers:
 * - R1-02: Real Chrome IndexedDB `WebIndexedDbFilePort.read` missing vs empty vs null/invalid types,
 *          tx.abort, open failure & blocked late-connection cleanup, full replacement, idempotent remove,
 *          BE-009 illegal-payload handling (never EMPTY/new-gen), and `probeAvailability` (NO_CREATE vs VERIFY_READ_WRITE).
 * - R1-03: Real Chrome domain isolation (distinct, prefix-similar, delimiter/whitespace rejection,
 *          path non-aliasing, multi-instance same-domain & cross-domain Web Locks).
 * - R1-04: Real in-flight BE-009 ThreeSlotSaveRepository transaction close across dual Chrome tabs:
 *          (1) Pause BEFORE `save_slot_` write, Tab B waits on real Web Lock, close Tab A -> Tab B recovers.
 *          (2) Pause AFTER `save_slot_` write / BEFORE `save_history_meta.json` write, close Tab A -> Tab B adopts & recovers.
 *          (3) Pause AFTER `save_history_meta.json` / BEFORE `remove('save_tx_state.json')`, close Tab A -> Tab B clears & recovers.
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
const compiledRoot = path.join(__dirname, '.compiled');
const outDirArg = process.argv.find((a) => a.startsWith('--out-dir='))?.slice('--out-dir='.length);
const evidenceDir = outDirArg
  ? path.resolve(repoRoot, outDirArg)
  : path.join(repoRoot, 'reports/frontend/FE-003-R1/evidence/chrome');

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

function startStaticServer(rootDir, customIndexHtml = null) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      if (customIndexHtml && (urlPath === '/' || urlPath === '/index.html')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(customIndexHtml);
        return;
      }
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
      resolve({ server, port: server.address().port });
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
    const callSite = new Error(`CDP timeout waiting for ${method}`);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(callSite);
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evalJson(expression, timeoutMs = 45000) {
    const res = await this.send(
      'Runtime.evaluate',
      { expression, awaitPromise: true, returnByValue: true },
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
if (!fs.existsSync(path.join(compiledRoot, 'apps/game-client/assets/scripts/platform/WebIndexedDbFilePort.js'))) {
  throw new Error('Missing compiled fe-003-r1 ESM artifacts. Run run-fe003-r1-tests.mjs first.');
}

fs.mkdirSync(evidenceDir, { recursive: true });
const prodServer = await startStaticServer(prodBuildDir);
const devServer = await startStaticServer(devBuildDir);
const esmServer = await startStaticServer(compiledRoot, '<!doctype html><html><body>fe003-r1-esm</body></html>');

const debugPort = 9820 + Math.floor(Math.random() * 120);
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-r1-chrome-'));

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
  schema: 'fe003-r1-chrome-v1',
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
    console.log(`[FE-003-R1 Chrome] FAIL ${id} -> ${JSON.stringify(detail)}`);
  } else {
    console.log(`[FE-003-R1 Chrome] PASS ${id}`);
  }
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
  // PART 1: R1-02 & R1-03 Real Chrome IndexedDB FilePort & Domain Contracts
  // =========================================================================
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${esmServer.port}/` });
  await waitUntil(() => cdp.evalJson(`document.readyState === 'complete'`), 10000, 'esm page load');

  const r102 = await cdp.evalJson(`(async () => {
    const { WebIndexedDbFilePort } = await import('/apps/game-client/assets/scripts/platform/WebIndexedDbFilePort.js');
    const { PlatformFileIoError } = await import('/apps/game-client/assets/scripts/platform/PlatformTypes.js');
    const { RuntimeIdentityProvider } = await import('/apps/game-client/assets/scripts/platform/RuntimeIdentityProvider.js');
    const { createPersistentGameApplication, createProductionFishingEngine, createWebSaveDomainLock } =
      await import('/apps/game-client/assets/scripts/app/BusinessRuntimeBridge.js');
    const { buildValidatedDevConfigPack } = await import('/apps/game-client/assets/scripts/testing/DevConfigFixture.js');

    const dbName = 'idle_fishing_r1_02_test';
    await new Promise((res) => { const r = indexedDB.deleteDatabase(dbName); r.onsuccess = r.onerror = r.onblocked = () => res(); });

    const port = new WebIndexedDbFilePort({ databaseName: dbName, storageDomain: 'r1.02.main' });

    // 1. Missing key -> null
    const missingVal = await port.read('save_slot_0.json');

    // 2. Empty string & non-empty string
    await port.write('empty.json', '');
    const emptyVal = await port.read('empty.json');
    await port.write('nonempty.json', '{"v":1}');
    const nonemptyVal = await port.read('nonempty.json');

    // 3. Write & full replacement
    await port.write('replace.json', '{"long":"payload-1234567890"}');
    await port.write('replace.json', '{"s":2}');
    const replacedVal = await port.read('replace.json');

    // 4. Idempotent remove of missing file
    await port.remove('never_created.json');
    await port.remove('never_created.json');

    // 5. Raw IndexedDB injection of null, undefined, number, object, boolean, Uint8Array
    await new Promise((resolve, reject) => {
      const req = indexedDB.open(dbName, 1);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('files', 'readwrite');
        const st = tx.objectStore('files');
        st.put(null, 'r1.02.main/bad_null.json');
        st.put(undefined, 'r1.02.main/bad_undef.json');
        st.put(42, 'r1.02.main/bad_num.json');
        st.put({ bad: true }, 'r1.02.main/bad_obj.json');
        st.put(false, 'r1.02.main/bad_bool.json');
        st.put(new Uint8Array([1, 2, 3]), 'r1.02.main/bad_bytes.json');
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });

    const invalidTypeResults = {};
    for (const f of ['bad_null.json', 'bad_undef.json', 'bad_num.json', 'bad_obj.json', 'bad_bool.json', 'bad_bytes.json']) {
      try {
        const v = await port.read(f);
        invalidTypeResults[f] = { threw: false, value: v };
      } catch (e) {
        invalidTypeResults[f] = { threw: true, name: e?.name, code: e?.code, message: e?.message };
      }
    }

    // 6. Transaction abort -> READ_IO_ERROR
    let txAbortResult = null;
    const origTx = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args) {
      const tx = origTx.apply(this, args);
      queueMicrotask(() => { try { tx.abort(); } catch {} });
      return tx;
    };
    try {
      await port.read('nonempty.json');
      txAbortResult = { threw: false };
    } catch (e) {
      txAbortResult = { threw: true, code: e?.code };
    } finally {
      IDBDatabase.prototype.transaction = origTx;
    }

    // 7. Open failure + blocked with late onsuccess connection cleanup
    const origOpen = indexedDB.open.bind(indexedDB);
    let openErrorResult = null;
    indexedDB.open = () => {
      const fakeReq = {};
      queueMicrotask(() => {
        fakeReq.error = new DOMException('Simulated open failure', 'UnknownError');
        fakeReq.onerror?.();
      });
      return fakeReq;
    };
    try {
      await port.read('nonempty.json');
      openErrorResult = { threw: false };
    } catch (e) {
      openErrorResult = { threw: true, code: e?.code };
    } finally {
      indexedDB.open = origOpen;
    }

    let blockedResult = null;
    let lateDbClosed = false;
    indexedDB.open = () => {
      const fakeReq = {};
      queueMicrotask(() => {
        fakeReq.onblocked?.();
        queueMicrotask(() => {
          fakeReq.result = {
            close: () => { lateDbClosed = true; },
          };
          fakeReq.onsuccess?.();
        });
      });
      return fakeReq;
    };
    try {
      await port.read('nonempty.json');
      blockedResult = { threw: false };
    } catch (e) {
      await new Promise((r) => setTimeout(r, 30));
      blockedResult = { threw: true, code: e?.code, lateDbClosed };
    } finally {
      indexedDB.open = origOpen;
    }

    // 8. Illegal stored data entering BE-009 createPersistentGameApplication -> FROZEN, never EMPTY / never new generation
    const { versions } = buildValidatedDevConfigPack();
    const lock = createWebSaveDomainLock(navigator.locks);
    const beGenNullDb = 'idle_fishing_r1_02_be_gen_null';
    await new Promise((res) => { const r = indexedDB.deleteDatabase(beGenNullDb); r.onsuccess = r.onerror = r.onblocked = () => res(); });
    await new Promise((resolve, reject) => {
      const req = indexedDB.open(beGenNullDb, 1);
      req.onupgradeneeded = () => { req.result.createObjectStore('files'); };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').put(null, 'be.null.gen/save_generation.json');
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    });
    const nullGenPort = new WebIndexedDbFilePort({ databaseName: beGenNullDb, storageDomain: 'be.null.gen' });
    const appNullGen = createPersistentGameApplication({
      versions,
      engine: createProductionFishingEngine(),
      storage: { files: nullGenPort, lock },
      clock: { wallNowMs: () => Date.now(), monotonicNowMs: () => Math.trunc(performance.now()) },
      identity: new RuntimeIdentityProvider(),
      storageDomain: 'be.null.gen',
      usage: 'RELEASE',
    });
    const initNullGen = await appNullGen.initialize();
    const persNullGen = appNullGen.read.persistence();
    const filesNullGen = await nullGenPort.list('');

    const beSlotObjDb = 'idle_fishing_r1_02_be_slot_obj';
    await new Promise((res) => { const r = indexedDB.deleteDatabase(beSlotObjDb); r.onsuccess = r.onerror = r.onblocked = () => res(); });
    await new Promise((resolve, reject) => {
      const req = indexedDB.open(beSlotObjDb, 1);
      req.onupgradeneeded = () => { req.result.createObjectStore('files'); };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').put({ corrupted: 1 }, 'be.obj.slot/save_slot_0.json');
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    });
    const objSlotPort = new WebIndexedDbFilePort({ databaseName: beSlotObjDb, storageDomain: 'be.obj.slot' });
    const appObjSlot = createPersistentGameApplication({
      versions,
      engine: createProductionFishingEngine(),
      storage: { files: objSlotPort, lock },
      clock: { wallNowMs: () => Date.now(), monotonicNowMs: () => Math.trunc(performance.now()) },
      identity: new RuntimeIdentityProvider(),
      storageDomain: 'be.obj.slot',
      usage: 'RELEASE',
    });
    const initObjSlot = await appObjSlot.initialize();
    const persObjSlot = appObjSlot.read.persistence();
    const filesObjSlot = await objSlotPort.list('');

    // 9. probeAvailability NO_CREATE vs VERIFY_READ_WRITE
    const nonExistentProbeDb = 'idle_fishing_prod_probe_absent';
    await new Promise((res) => { const r = indexedDB.deleteDatabase(nonExistentProbeDb); r.onsuccess = r.onerror = r.onblocked = () => res(); });
    const noCreatePort = new WebIndexedDbFilePort({ databaseName: nonExistentProbeDb, storageDomain: 'prod.web.main' });
    const probeNoCreate = await noCreatePort.probeAvailability();
    const dbsAfterNoCreate = (await indexedDB.databases()).map((d) => d.name);

    const probeExisting = await port.probeAvailability();
    const probeRw = await noCreatePort.probeAvailability({
      mode: 'VERIFY_READ_WRITE',
    });
    const dbsAfterRw = (await indexedDB.databases()).map((d) => d.name);

    return {
      missingVal,
      emptyVal,
      nonemptyVal,
      replacedVal,
      invalidTypeResults,
      txAbortResult,
      openErrorResult,
      blockedResult,
      beNullGen: { init: initNullGen, persistence: persNullGen, files: filesNullGen },
      beObjSlot: { init: initObjSlot, persistence: persObjSlot, files: filesObjSlot },
      probeNoCreate,
      noCreateDidNotCreateDb: !dbsAfterNoCreate.includes(nonExistentProbeDb),
      probeExisting,
      probeRw,
      rwDidNotCreateFormalDb: !dbsAfterRw.includes(nonExistentProbeDb),
    };
  })()`);

  record(
    'R1_02_idb_contracts_and_probe',
    r102.missingVal === null &&
      r102.emptyVal === '' &&
      r102.nonemptyVal === '{"v":1}' &&
      r102.replacedVal === '{"s":2}' &&
      Object.values(r102.invalidTypeResults).every((r) => r.threw === true && r.code === 'READ_TYPE_ERROR') &&
      r102.txAbortResult?.threw === true &&
      r102.txAbortResult?.code === 'READ_IO_ERROR' &&
      r102.openErrorResult?.threw === true &&
      r102.openErrorResult?.code === 'STORAGE_UNAVAILABLE' &&
      r102.blockedResult?.threw === true &&
      r102.blockedResult?.code === 'STORAGE_UNAVAILABLE' &&
      r102.blockedResult?.lateDbClosed === true &&
      r102.beNullGen.persistence?.status === 'FROZEN' &&
      r102.beNullGen.persistence?.reason === 'IO_UNAVAILABLE' &&
      r102.beNullGen.files.length === 1 &&
      r102.beObjSlot.persistence?.status === 'FROZEN' &&
      r102.beObjSlot.persistence?.reason === 'PARTIAL_IO_UNAVAILABLE' &&
      r102.beObjSlot.files.length === 1 &&
      r102.probeNoCreate.available === true &&
      r102.probeNoCreate.databaseExists === false &&
      r102.probeNoCreate.createdDatabase === false &&
      r102.probeNoCreate.wroteData === false &&
      r102.probeNoCreate.writable === 'NOT_PROBED' &&
      r102.noCreateDidNotCreateDb === true &&
      r102.probeExisting.databaseExists === true &&
      r102.probeExisting.createdDatabase === false &&
      r102.probeRw.writable === true &&
      r102.rwDidNotCreateFormalDb === true,
    r102
  );

  const r103 = await cdp.evalJson(`(async () => {
    const { WebIndexedDbFilePort } = await import('/apps/game-client/assets/scripts/platform/WebIndexedDbFilePort.js');
    const { createWebSaveDomainLock, createPersistentGameApplication, createProductionFishingEngine } =
      await import('/apps/game-client/assets/scripts/app/BusinessRuntimeBridge.js');
    const { RuntimeIdentityProvider } = await import('/apps/game-client/assets/scripts/platform/RuntimeIdentityProvider.js');
    const { buildValidatedDevConfigPack } = await import('/apps/game-client/assets/scripts/testing/DevConfigFixture.js');

    const dbName = 'idle_fishing_r1_03_domain_iso';
    await new Promise((res) => { const r = indexedDB.deleteDatabase(dbName); r.onsuccess = r.onerror = r.onblocked = () => res(); });

    const pAlpha = new WebIndexedDbFilePort({ databaseName: dbName, storageDomain: 'alpha' });
    const pAlpha1 = new WebIndexedDbFilePort({ databaseName: dbName, storageDomain: 'alpha1' });
    const pAlphaSub = new WebIndexedDbFilePort({ databaseName: dbName, storageDomain: 'alpha.sub' });

    await pAlpha.write('save_slot_0.json', '{"d":"alpha"}');
    await pAlpha1.write('save_slot_0.json', '{"d":"alpha1"}');
    await pAlphaSub.write('save_slot_0.json', '{"d":"alpha.sub"}');
    await pAlpha.remove('save_slot_0.json');

    const listAlpha = await pAlpha.list('');
    const listAlpha1 = await pAlpha1.list('');
    const listAlphaSub = await pAlphaSub.list('.');
    const readAlpha1 = await pAlpha1.read('save_slot_0.json');

    const invalidDomainsRejected = [];
    for (const bad of ['a/b', 'a\\\\b', ' alpha', 'alpha ', 'a b', '', '.', '..', 'a%2Fb']) {
      try {
        new WebIndexedDbFilePort({ databaseName: dbName, storageDomain: bad });
        invalidDomainsRejected.push({ bad, threw: false });
      } catch (e) {
        invalidDomainsRejected.push({ bad, threw: true, code: e?.code });
      }
    }

    const invalidPathsRejected = [];
    for (const bad of [' save_slot_0.json ', 'a//b', 'save_slot_0.json/', '/save_slot_0.json', 'a/b.json', '../x', '', '.']) {
      try {
        await pAlpha1.read(bad);
        invalidPathsRejected.push({ bad, threw: false });
      } catch (e) {
        invalidPathsRejected.push({ bad, threw: true, code: e?.code });
      }
    }
    const invalidDirsRejected = [];
    for (const bad of [' ', ' . ', './', '/', 'sub']) {
      try {
        await pAlpha1.list(bad);
        invalidDirsRejected.push({ bad, threw: false });
      } catch (e) {
        invalidDirsRejected.push({ bad, threw: true, code: e?.code });
      }
    }

    // Multi-instance same domain lock serialization vs distinct prefix-similar domain non-blocking
    const lock = createWebSaveDomainLock(navigator.locks);
    let activeSame = 0;
    let maxOverlapSame = 0;
    const sameTasks = [
      lock.run('alpha', async () => {
        activeSame += 1;
        maxOverlapSame = Math.max(maxOverlapSame, activeSame);
        await new Promise((r) => setTimeout(r, 80));
        activeSame -= 1;
        return 1;
      }),
      lock.run('alpha', async () => {
        activeSame += 1;
        maxOverlapSame = Math.max(maxOverlapSame, activeSame);
        await new Promise((r) => setTimeout(r, 20));
        activeSame -= 1;
        return 2;
      }),
    ];
    await Promise.all(sameTasks);

    let alpha1FinishedWhileAlphaHeld = false;
    let releaseAlphaHold;
    const holdDone = lock.run('alpha', () => new Promise((r) => { releaseAlphaHold = r; }));
    await new Promise((r) => setTimeout(r, 20));
    await lock.run('alpha1', async () => {
      alpha1FinishedWhileAlphaHeld = true;
    });
    releaseAlphaHold();
    await holdDone;

    // Two app instances on same domain serialize and protect against stale commit
    const { versions } = buildValidatedDevConfigPack();
    const clk = { wallNowMs: () => Date.now(), monotonicNowMs: () => Math.trunc(performance.now()) };
    const idp = new RuntimeIdentityProvider();
    const app1 = createPersistentGameApplication({
      versions, engine: createProductionFishingEngine(),
      storage: { files: new WebIndexedDbFilePort({ databaseName: dbName, storageDomain: 'multi.inst' }), lock },
      clock: clk, identity: idp, storageDomain: 'multi.inst', usage: 'RELEASE',
    });
    const app2 = createPersistentGameApplication({
      versions, engine: createProductionFishingEngine(),
      storage: { files: new WebIndexedDbFilePort({ databaseName: dbName, storageDomain: 'multi.inst' }), lock },
      clock: clk, identity: idp, storageDomain: 'multi.inst', usage: 'RELEASE',
    });
    await app1.initialize();
    await app2.initialize();
    const meta1 = app1.read.commandMetadata();
    const meta2 = app2.read.commandMetadata();
    const [d1, d2] = await Promise.all([
      app1.dispatch({ seq: meta1.nextSeq, expectedRevision: meta1.revision, command: { type: 'BUY', offerId: 'offer.bait', quantity: '1' } }),
      app2.dispatch({ seq: meta2.nextSeq, expectedRevision: meta2.revision, command: { type: 'BUY', offerId: 'offer.bait', quantity: '1' } }),
    ]);

    return {
      listAlpha,
      listAlpha1,
      listAlphaSub,
      readAlpha1,
      invalidDomainsOk: invalidDomainsRejected.every((x) => x.threw && x.code === 'INVALID_STORAGE_DOMAIN'),
      invalidPathsOk: invalidPathsRejected.every((x) => x.threw && x.code === 'INVALID_PATH'),
      invalidDirsOk: invalidDirsRejected.every((x) => x.threw && x.code === 'INVALID_PATH'),
      maxOverlapSame,
      alpha1FinishedWhileAlphaHeld,
      multiInstanceOkCount: (d1.ok ? 1 : 0) + (d2.ok ? 1 : 0),
    };
  })()`);

  record(
    'R1_03_chrome_domain_isolation_and_locks',
    r103.listAlpha.length === 0 &&
      JSON.stringify(r103.listAlpha1) === '["save_slot_0.json"]' &&
      JSON.stringify(r103.listAlphaSub) === '["save_slot_0.json"]' &&
      r103.readAlpha1 === '{"d":"alpha1"}' &&
      r103.invalidDomainsOk === true &&
      r103.invalidPathsOk === true &&
      r103.invalidDirsOk === true &&
      r103.maxOverlapSame === 1 &&
      r103.alpha1FinishedWhileAlphaHeld === true &&
      r103.multiInstanceOkCount === 1,
    r103
  );

  // =========================================================================
  // PART 2: Formal MainGame.scene zero prod DB side effect
  // =========================================================================
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${prodServer.port}/` });
  await waitFormalReady(cdp);
  const formalCheck = await cdp.evalJson(`(async () => {
    const dbs = typeof indexedDB.databases === 'function' ? await indexedDB.databases() : [];
    return {
      bindingMode: globalThis.__FORMAL_GAME_STATUS__.bindingMode,
      blockedReasons: globalThis.__FORMAL_GAME_STATUS__.blockedReasons,
      hasProdDb: dbs.some((d) => d.name === 'idle_fishing_prod_v1'),
    };
  })()`);
  record(
    'R1_02_formal_maingame_zero_prod_db',
    formalCheck.bindingMode === 'PRODUCTION_UNBOUND' &&
      formalCheck.blockedReasons.length === 1 &&
      formalCheck.blockedReasons[0].includes('FORMAL_CONTENT_CONFIG_MISSING') &&
      formalCheck.hasProdDb === false,
    formalCheck
  );

  // =========================================================================
  // PART 3: R1-04 Real In-Flight BE-009 Transaction Close Across Dual Chrome Tabs
  // =========================================================================
  // Helper for real in-flight pause + lock inspection + close Tab A + Tab B recovery
  async function runInFlightCloseCase({ id, domain, pauseRule, expectedGoldAfterRecover, expectedBaitAfterRecover, expectedMinRevAfterRecover, expectedNextSeqAfterRecover, expectedGoldAfterSecondBuy }) {
    console.log(`[FE-003-R1 Chrome] Starting ${id}...`);
    const tabA = await openNewTab(debugPort, `http://127.0.0.1:${devServer.port}/?autoTick=0&domain=${domain}`);
    const tabB = await openNewTab(debugPort, `http://127.0.0.1:${devServer.port}/?autoTick=0&deferInit=1&domain=${domain}`);
    try {
      await Promise.all([waitDevReady(tabA.client), waitDevReady(tabB.client)]);
      console.log(`[FE-003-R1 Chrome] ${id}: tabs ready`);
      const aBefore = await tabA.client.evalJson(`(() => {
        const s = globalThis.__FE003_DEV_HARNESS__.getControllerState();
        return {
          runState: s.runState,
          status: s.persistence.status,
          persistence: s.persistence,
          identity: s.persistence.status === 'READY' ? s.persistence.identity : null,
          gold: s.player?.gold,
        };
      })()`);
      console.log(`[FE-003-R1 Chrome] ${id}: aBefore =`, JSON.stringify(aBefore));

      // Arm pause inside Tab A's real BE-009 ThreeSlotSaveRepository transaction and fire BUY in-flight (do NOT await BUY completion)
      await tabA.client.evalJson(`(() => {
        const h = globalThis.__FE003_DEV_HARNESS__;
        h.armNextFileFault(${JSON.stringify(pauseRule)});
        globalThis.__INFLIGHT_BUY_PROMISE__ = h.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' });
      })()`);

      // Wait until Tab A actually reaches the exact FilePort pause breakpoint inside ThreeSlotSaveRepository while holding Web Lock!
      const pauseRace = await tabA.client.evalJson(`Promise.race([
        globalThis.__FE003_DEV_HARNESS__.waitForPausedFileOp().then((info) => ({ kind: 'PAUSED', info })),
        globalThis.__INFLIGHT_BUY_PROMISE__.then((res) => ({ kind: 'BUY_SETTLED_EARLY', res })),
      ])`);
      console.log(`[FE-003-R1 Chrome] ${id}: pauseRace =`, JSON.stringify(pauseRace));
      if (pauseRace.kind !== 'PAUSED') {
        throw new Error(`${id} BUY settled without pausing: ${JSON.stringify(pauseRace)}`);
      }
      const pausedInfo = pauseRace.info;
      const lockName = `idle-fishing:save:${domain}`;

      // Verify via navigator.locks.query() that Tab A holds the exclusive lock right now, then start Tab B initialize()
      const lockStateBeforeClose = await tabB.client.evalJson(`(async () => {
        const q1 = await navigator.locks.query();
        globalThis.__TAB_B_INIT_PROMISE__ = globalThis.__FE003_DEV_HARNESS__.initialize();
        await new Promise((r) => setTimeout(r, 200));
        const q2 = await navigator.locks.query();
        return {
          heldBeforeB: q1.held.filter((l) => l.name === ${JSON.stringify(lockName)}),
          heldWithBWaiting: q2.held.filter((l) => l.name === ${JSON.stringify(lockName)}),
          pendingB: q2.pending.filter((l) => l.name === ${JSON.stringify(lockName)}),
        };
      })()`);

      // Close Tab A via CDP WHILE its formal BUY transaction is STILL paused in-flight holding the real Web Lock!
      tabA.client.close();
      await closeTab(debugPort, tabA.targetId);

      // Tab B receives the released Web Lock, completes initialize() -> FROZEN (PENDING_RECOVERY_REQUIRED)
      const tabBInit = await tabB.client.evalJson(`globalThis.__TAB_B_INIT_PROMISE__`);
      const tabBFrozenState = await tabB.client.evalJson(`(async () => {
        const h = globalThis.__FE003_DEV_HARNESS__;
        const s = h.getControllerState();
        const files = await h.inspectDomainFiles();
        return { persistence: s.persistence, fileKeys: Object.keys(files) };
      })()`);

      const tabBRec = await tabB.client.evalJson(`globalThis.__FE003_DEV_HARNESS__.recoverStandard()`);
      const tabBAfterRec = await tabB.client.evalJson(`(async () => {
        const h = globalThis.__FE003_DEV_HARNESS__;
        const s = h.getControllerState();
        const files = await h.inspectDomainFiles();
        return {
          persistence: s.persistence,
          gold: s.player?.gold,
          bait: s.inventory?.baitStock['bait.consumable'] ?? '0',
          revision: s.revision,
          nextSeq: s.nextSeq,
          fileKeys: Object.keys(files),
        };
      })()`);

      // Tab B performs a subsequent normal BUY to prove clean continuation & zero duplicate deduction
      const buyAfter = await tabB.client.evalJson(`globalThis.__FE003_DEV_HARNESS__.dispatchCommand({ type: 'BUY', offerId: 'offer.bait', quantity: '1' })`);
      const tabBFinal = await tabB.client.evalJson(`(() => {
        const s = globalThis.__FE003_DEV_HARNESS__.getControllerState();
        return {
          persistence: s.persistence,
          gold: s.player?.gold,
          bait: s.inventory?.baitStock['bait.consumable'] ?? '0',
          revision: s.revision,
          nextSeq: s.nextSeq,
        };
      })()`);

      await tabB.client.screenshot(path.join(evidenceDir, `${id}.png`));

      const ok =
        aBefore.status === 'READY' &&
        pausedInfo?.mode === pauseRule.mode &&
        lockStateBeforeClose.heldBeforeB.length === 1 &&
        lockStateBeforeClose.heldWithBWaiting.length === 1 &&
        lockStateBeforeClose.pendingB.length === 1 &&
        tabBInit.ok === true &&
        tabBFrozenState.persistence.status === 'FROZEN' &&
        tabBFrozenState.persistence.reason === 'PENDING_RECOVERY_REQUIRED' &&
        tabBFrozenState.fileKeys.includes('save_tx_state.json') &&
        tabBRec.outcome === 'RECOVERED_VALID' &&
        tabBAfterRec.persistence.status === 'READY' &&
        tabBAfterRec.persistence.identity.generation === aBefore.identity.generation &&
        tabBAfterRec.persistence.identity.epoch === aBefore.identity.epoch &&
        !tabBAfterRec.fileKeys.includes('save_tx_state.json') &&
        tabBAfterRec.gold === expectedGoldAfterRecover &&
        tabBAfterRec.bait === expectedBaitAfterRecover &&
        BigInt(tabBAfterRec.revision) >= BigInt(expectedMinRevAfterRecover) &&
        BigInt(tabBAfterRec.persistence.revision) > BigInt(tabBFrozenState.persistence.confirmedFloor ?? '0') &&
        tabBAfterRec.nextSeq === expectedNextSeqAfterRecover &&
        buyAfter.ok === true &&
        tabBFinal.gold === expectedGoldAfterSecondBuy &&
        BigInt(tabBFinal.revision) > BigInt(tabBAfterRec.revision) &&
        BigInt(tabBFinal.persistence.revision) > BigInt(tabBAfterRec.persistence.revision) &&
        tabBFinal.persistence.identity.generation === aBefore.identity.generation;

      record(id, ok, {
        aBefore,
        pausedInfo,
        lockStateBeforeClose,
        tabBFrozenState,
        tabBRecOutcome: tabBRec.outcome,
        tabBAfterRec,
        buyAfterOk: buyAfter.ok,
        tabBFinal,
      });
    } finally {
      try { tabA.client.close(); } catch {}
      try { await closeTab(debugPort, tabA.targetId); } catch {}
      tabB.client.close();
      await closeTab(debugPort, tabB.targetId);
    }
  }

  // Clear any prior R1-04 test domains cleanly without creating a storeless v1 DB
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${devServer.port}/?autoTick=0&deferInit=1&domain=dev.fe003.r1.cleanup` });
  await waitDevReady(cdp);
  await cdp.evalJson(`(async () => {
    const dbs = typeof indexedDB.databases === 'function' ? await indexedDB.databases() : [];
    if (!dbs.some((d) => d.name === 'idle_fishing_fe003_dev_v1')) return;
    await new Promise((resolve) => {
      const req = indexedDB.open('idle_fishing_fe003_dev_v1', 1);
      req.onupgradeneeded = () => { try { req.transaction.abort(); } catch {} resolve(); };
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('files')) { db.close(); resolve(); return; }
        const tx = db.transaction('files', 'readwrite');
        const st = tx.objectStore('files');
        const keysReq = st.getAllKeys();
        keysReq.onsuccess = () => {
          for (const k of keysReq.result || []) {
            if (typeof k === 'string' && k.startsWith('dev.fe003.r1.')) st.delete(k);
          }
        };
        tx.oncomplete = () => { db.close(); resolve(); };
      };
      req.onerror = () => resolve();
    });
  })()`);

  await runInFlightCloseCase({
    id: 'R1_04_1_inflight_pause_before_slot_write',
    domain: 'dev.fe003.r1.tx.preslot',
    pauseRule: { op: 'write', pathPattern: 'save_slot_', mode: 'PAUSE_BEFORE' },
    expectedGoldAfterRecover: '300',
    expectedBaitAfterRecover: '0',
    expectedMinRevAfterRecover: '0',
    expectedNextSeqAfterRecover: '1',
    expectedGoldAfterSecondBuy: '290',
  });

  await runInFlightCloseCase({
    id: 'R1_04_2_inflight_pause_after_slot_before_history_confirm',
    domain: 'dev.fe003.r1.tx.afterslot',
    pauseRule: { op: 'write', pathPattern: 'save_history_meta.json', mode: 'PAUSE_BEFORE' },
    expectedGoldAfterRecover: '290',
    expectedBaitAfterRecover: '1',
    expectedMinRevAfterRecover: '1',
    expectedNextSeqAfterRecover: '2',
    expectedGoldAfterSecondBuy: '280',
  });

  await runInFlightCloseCase({
    id: 'R1_04_3_inflight_pause_after_history_before_tx_clear',
    domain: 'dev.fe003.r1.tx.beforeclear',
    pauseRule: { op: 'remove', pathPattern: 'save_tx_state.json', mode: 'PAUSE_BEFORE' },
    expectedGoldAfterRecover: '290',
    expectedBaitAfterRecover: '1',
    expectedMinRevAfterRecover: '1',
    expectedNextSeqAfterRecover: '2',
    expectedGoldAfterSecondBuy: '280',
  });

  const primaryErrors = cdp.drainErrors();
  record('zero_console_or_page_errors', primaryErrors.length === 0, { errorCount: primaryErrors.length, primaryErrors });
} finally {
  if (cdp) cdp.close();
  chrome.kill();
  prodServer.server.close();
  devServer.server.close();
  esmServer.server.close();
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  } catch {}
}

fs.writeFileSync(path.join(evidenceDir, 'fe003-r1-chrome-report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ status: report.status, totalChecks: Object.keys(report.checks).length, failures: report.failures }, null, 2));
if (report.status !== 'PASS') process.exit(1);
