/**
 * FE-003-R2-01 Real Chrome IndexedDB Probe Database Isolation Verifier (Red & Green).
 *
 * Covers all 10 mandatory R2-01 scenarios in an isolated Chrome user-data-dir profile:
 * 1. Pre-seeded S0 legacy DB (`idle_fishing_fs_v1`) with sentinel data: attempt targeting via `probeDatabaseName`.
 * 2. Pre-seeded FE-003 dev DB (`idle_fishing_fe003_dev_v1`) with sentinel data: attempt targeting from ANOTHER FilePort.
 * 3. Attempt targeting formal production DB (`idle_fishing_prod_v1`).
 * 4. Attempt targeting FilePort's own `this.databaseName`.
 * 5. Pre-existing DB matching the temporary probe prefix (`__idle_fishing_idb_probe__existing_foreign`): must NOT open/write/delete.
 * 6. Two concurrent `VERIFY_READ_WRITE` probes: unique names, no mutual interference, both cleaned up.
 * 7. Normal single `VERIFY_READ_WRITE` probe: creates, writes, closes, awaits real `deleteDatabase` completion, reports `createdDatabase=true`, `wroteData=true`, `cleanupSucceeded=true`.
 * 8. Blocked / errored / late `deleteDatabase`: reports `available=false`, `cleanupSucceeded=false` (never fakes success).
 * 9. Default `NO_CREATE` against both non-existent and existing DBs: zero DB creation, zero store creation, zero writes.
 * 10. Final audit of ALL pre-existing DBs, objectStores, sentinel keys, and save payloads: 100% preserved, zero residual probe DBs.
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const compiledRoot = path.join(repoRoot, 'tests/frontend/fe-003-r1/.compiled');

function getArg(prefix) {
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : null;
}

const outArg = getArg('--out=');
const defaultOut = path.join(repoRoot, 'reports/frontend/FE-003-R2/evidence/r2-01-green-chrome.json');
const outFile = outArg ? path.resolve(repoRoot, outArg) : defaultOut;
const label = getArg('--label=') || 'R2_01_CHROME';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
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
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject, timer } = this.pending.get(msg.id);
        clearTimeout(timer);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
        else resolve(msg.result);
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
    const err = new Error(`CDP timeout waiting for ${method}`);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(err);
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

if (!fs.existsSync(path.join(compiledRoot, 'apps/game-client/assets/scripts/platform/WebIndexedDbFilePort.js'))) {
  throw new Error(`Missing compiled WebIndexedDbFilePort.js under ${compiledRoot}`);
}

const esmServer = await startStaticServer(compiledRoot, '<!doctype html><html><body>fe003-r2-chrome</body></html>');
const debugPort = 9940 + Math.floor(Math.random() * 100);
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fe003-r2-chrome-'));

const chrome = spawn(
  findChrome(),
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ],
  { stdio: 'ignore', windowsHide: true }
);

let cdp = null;
try {
  const firstPage = await waitForDebugEndpoint(debugPort);
  cdp = new CdpClient(firstPage.webSocketDebuggerUrl);
  await cdp.waitOpen();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${esmServer.port}/` });
  await new Promise((r) => setTimeout(r, 400));

  const raw = await cdp.evalJson(`(async () => {
    const { WebIndexedDbFilePort } = await import('/apps/game-client/assets/scripts/platform/WebIndexedDbFilePort.js');

    const seedDb = (name, storeName, entries) => new Promise((resolve, reject) => {
      const del = indexedDB.deleteDatabase(name);
      const runOpen = () => {
        const req = indexedDB.open(name, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(storeName)) db.createObjectStore(storeName);
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(storeName, 'readwrite');
          const st = tx.objectStore(storeName);
          for (const [k, v] of entries) st.put(v, k);
          tx.oncomplete = () => { db.close(); resolve(); };
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      };
      del.onsuccess = del.onerror = del.onblocked = runOpen;
    });

    const readDbSnapshot = async (name) => {
      const list = await indexedDB.databases();
      if (!list.some((d) => d.name === name)) return { exists: false };
      return new Promise((resolve) => {
        const req = indexedDB.open(name, 1);
        req.onupgradeneeded = () => { try { req.transaction.abort(); } catch {} };
        req.onsuccess = () => {
          const db = req.result;
          const stores = Array.from(db.objectStoreNames);
          const data = {};
          if (stores.length === 0) {
            db.close();
            resolve({ exists: true, stores, data });
            return;
          }
          const tx = db.transaction(stores[0], 'readonly');
          const st = tx.objectStore(stores[0]);
          const keysReq = st.getAllKeys();
          const valsReq = st.getAll();
          tx.oncomplete = () => {
            const ks = keysReq.result || [];
            const vs = valsReq.result || [];
            for (let i = 0; i < ks.length; i += 1) data[String(ks[i])] = vs[i];
            db.close();
            resolve({ exists: true, stores, data });
          };
          tx.onerror = () => { db.close(); resolve({ exists: true, stores, error: true }); };
        };
        req.onerror = () => resolve({ exists: true, openError: true });
      });
    };

    // Pre-seed 5 target DBs with sentinels
    await seedDb('idle_fishing_fs_v1', 'files', [
      ['save_slot_0.json', 'S0_FLAT_SENTINEL'],
      ['legacy.s0/save_slot_0.json', 'S0_DOMAIN_SENTINEL'],
    ]);
    await seedDb('idle_fishing_fe003_dev_v1', 'files', [
      ['dev.fe003.web.persistent/save_slot_0.json', 'FE003_DEV_SENTINEL'],
    ]);
    await seedDb('idle_fishing_prod_v1', 'files', [
      ['prod.web.main/save_slot_0.json', 'PROD_SENTINEL'],
    ]);
    await seedDb('idle_fishing_other_port_db', 'files', [
      ['other.domain/save_slot_0.json', 'OTHER_PORT_SENTINEL'],
    ]);
    await seedDb('__idle_fishing_idb_probe__existing_foreign', 'files', [
      ['foreign_key', 'FOREIGN_PROBE_SENTINEL'],
    ]);

    const otherPort = new WebIndexedDbFilePort({
      databaseName: 'idle_fishing_other_port_db',
      storageDomain: 'other.domain',
    });
    const noCreatePort = new WebIndexedDbFilePort({
      databaseName: 'idle_fishing_absent_formal_check',
      storageDomain: 'prod.web.main',
    });

    // 1. Attempt targeting S0 legacy DB
    const c1 = await otherPort.probeAvailability({
      mode: 'VERIFY_READ_WRITE',
      probeDatabaseName: 'idle_fishing_fs_v1',
    });
    const s0AfterC1 = await readDbSnapshot('idle_fishing_fs_v1');

    // 2. Attempt targeting FE-003 dev DB from another FilePort
    const c2 = await otherPort.probeAvailability({
      mode: 'VERIFY_READ_WRITE',
      probeDatabaseName: 'idle_fishing_fe003_dev_v1',
    });
    const devAfterC2 = await readDbSnapshot('idle_fishing_fe003_dev_v1');

    // 3. Attempt targeting formal prod DB
    const c3 = await otherPort.probeAvailability({
      mode: 'VERIFY_READ_WRITE',
      probeDatabaseName: 'idle_fishing_prod_v1',
    });
    const prodAfterC3 = await readDbSnapshot('idle_fishing_prod_v1');

    // 4. Attempt targeting own databaseName
    const c4 = await otherPort.probeAvailability({
      mode: 'VERIFY_READ_WRITE',
      probeDatabaseName: 'idle_fishing_other_port_db',
    });
    const ownAfterC4 = await readDbSnapshot('idle_fishing_other_port_db');

    // 5. Pre-existing DB matching temporary probe prefix
    const c5 = await otherPort.probeAvailability({
      mode: 'VERIFY_READ_WRITE',
      probeDatabaseName: '__idle_fishing_idb_probe__existing_foreign',
    });
    const foreignAfterC5 = await readDbSnapshot('__idle_fishing_idb_probe__existing_foreign');

    // 6. Concurrent VERIFY_READ_WRITE probes (default internal unique names)
    const [c6a, c6b] = await Promise.all([
      otherPort.probeAvailability({ mode: 'VERIFY_READ_WRITE' }),
      noCreatePort.probeAvailability({ mode: 'VERIFY_READ_WRITE' }),
    ]);
    const dbsAfterC6 = (await indexedDB.databases()).map((d) => d.name);

    // 7. Normal single VERIFY_READ_WRITE probe + real deleteDatabase completion check
    const c7 = await noCreatePort.probeAvailability({ mode: 'VERIFY_READ_WRITE' });
    const dbsAfterC7Immediate = (await indexedDB.databases()).map((d) => d.name);

    // 8. Delete blocked & error & late callback simulation (must NOT fake available=true or cleanupSucceeded=true)
    const origDelete = indexedDB.deleteDatabase.bind(indexedDB);
    const createdBlockedNames = [];
    let blockedReport = null;
    indexedDB.deleteDatabase = (name) => {
      createdBlockedNames.push(name);
      const fakeReq = {};
      setTimeout(() => {
        fakeReq.onblocked?.(new Event('blocked'));
        setTimeout(() => {
          fakeReq.onsuccess?.(new Event('success'));
        }, 600);
      }, 10);
      return fakeReq;
    };
    try {
      blockedReport = await noCreatePort.probeAvailability({ mode: 'VERIFY_READ_WRITE' });
    } finally {
      indexedDB.deleteDatabase = origDelete;
    }
    // Wait for late onsuccess timer to fire and then clean up the real temp DB cleanly
    await new Promise((r) => setTimeout(r, 700));
    for (const n of createdBlockedNames) {
      await new Promise((r) => { const rq = indexedDB.deleteDatabase(n); rq.onsuccess = rq.onerror = rq.onblocked = () => r(); });
    }

    let deleteErrorReport = null;
    const createdErrorNames = [];
    indexedDB.deleteDatabase = (name) => {
      createdErrorNames.push(name);
      const fakeReq = {};
      setTimeout(() => {
        fakeReq.error = new DOMException('Injected deleteDatabase failure', 'UnknownError');
        fakeReq.onerror?.(new Event('error'));
      }, 10);
      return fakeReq;
    };
    try {
      deleteErrorReport = await noCreatePort.probeAvailability({ mode: 'VERIFY_READ_WRITE' });
    } finally {
      indexedDB.deleteDatabase = origDelete;
    }
    for (const n of createdErrorNames) {
      await new Promise((r) => { const rq = indexedDB.deleteDatabase(n); rq.onsuccess = rq.onerror = rq.onblocked = () => r(); });
    }

    // 9. Default NO_CREATE against absent and existing DBs
    const c9Absent = await noCreatePort.probeAvailability();
    const absentSnap = await readDbSnapshot('idle_fishing_absent_formal_check');
    const c9Existing = await otherPort.probeAvailability({ mode: 'NO_CREATE' });

    // 10. Final preservation & zero stray probe DB audit
    const allFinalDbs = (await indexedDB.databases()).map((d) => d.name).sort();
    const s0Final = await readDbSnapshot('idle_fishing_fs_v1');
    const devFinal = await readDbSnapshot('idle_fishing_fe003_dev_v1');
    const prodFinal = await readDbSnapshot('idle_fishing_prod_v1');
    const ownFinal = await readDbSnapshot('idle_fishing_other_port_db');
    const foreignFinal = await readDbSnapshot('__idle_fishing_idb_probe__existing_foreign');

    return {
      c1, s0AfterC1,
      c2, devAfterC2,
      c3, prodAfterC3,
      c4, ownAfterC4,
      c5, foreignAfterC5,
      c6a, c6b, dbsAfterC6,
      c7, dbsAfterC7Immediate,
      c8Blocked: blockedReport,
      c8Error: deleteErrorReport,
      c9Absent, absentSnap, c9Existing,
      allFinalDbs, s0Final, devFinal, prodFinal, ownFinal, foreignFinal,
    };
  })()`);

  const assertions = {
    '1_reject_s0_legacy_db':
      raw.c1.available === false &&
      raw.c1.writable === false &&
      raw.c1.createdDatabase === false &&
      raw.c1.wroteData === false &&
      raw.s0AfterC1.exists === true &&
      raw.s0AfterC1.data?.['save_slot_0.json'] === 'S0_FLAT_SENTINEL' &&
      raw.s0AfterC1.data?.['legacy.s0/save_slot_0.json'] === 'S0_DOMAIN_SENTINEL',
    '2_reject_fe003_dev_db_from_other_port':
      raw.c2.available === false &&
      raw.c2.writable === false &&
      raw.c2.createdDatabase === false &&
      raw.c2.wroteData === false &&
      raw.devAfterC2.exists === true &&
      raw.devAfterC2.data?.['dev.fe003.web.persistent/save_slot_0.json'] === 'FE003_DEV_SENTINEL',
    '3_reject_formal_prod_db':
      raw.c3.available === false &&
      raw.c3.writable === false &&
      raw.c3.createdDatabase === false &&
      raw.c3.wroteData === false &&
      raw.prodAfterC3.exists === true &&
      raw.prodAfterC3.data?.['prod.web.main/save_slot_0.json'] === 'PROD_SENTINEL',
    '4_reject_own_port_db':
      raw.c4.available === false &&
      raw.c4.writable === false &&
      raw.c4.createdDatabase === false &&
      raw.c4.wroteData === false &&
      raw.ownAfterC4.exists === true &&
      raw.ownAfterC4.data?.['other.domain/save_slot_0.json'] === 'OTHER_PORT_SENTINEL',
    '5_reject_preexisting_probe_prefix_db':
      raw.c5.available === false &&
      raw.c5.writable === false &&
      raw.c5.createdDatabase === false &&
      raw.c5.wroteData === false &&
      raw.foreignAfterC5.exists === true &&
      raw.foreignAfterC5.data?.foreign_key === 'FOREIGN_PROBE_SENTINEL',
    '6_concurrent_probes_isolated_and_cleaned':
      raw.c6a.available === true &&
      raw.c6b.available === true &&
      raw.c6a.createdDatabase === true &&
      raw.c6b.createdDatabase === true &&
      raw.c6a.wroteData === true &&
      raw.c6b.wroteData === true &&
      raw.c6a.cleanupSucceeded === true &&
      raw.c6b.cleanupSucceeded === true &&
      typeof raw.c6a.probeDatabaseName === 'string' &&
      typeof raw.c6b.probeDatabaseName === 'string' &&
      raw.c6a.probeDatabaseName !== raw.c6b.probeDatabaseName &&
      !raw.dbsAfterC6.includes(raw.c6a.probeDatabaseName) &&
      !raw.dbsAfterC6.includes(raw.c6b.probeDatabaseName),
    '7_normal_probe_reports_actual_side_effects_and_awaits_delete':
      raw.c7.available === true &&
      raw.c7.writable === true &&
      raw.c7.createdDatabase === true &&
      raw.c7.wroteData === true &&
      raw.c7.cleanupSucceeded === true &&
      raw.c7.cleanupStatus === 'DELETED' &&
      typeof raw.c7.probeDatabaseName === 'string' &&
      raw.c7.probeDatabaseName.startsWith('__idle_fishing_idb_probe__') &&
      !raw.dbsAfterC7Immediate.includes(raw.c7.probeDatabaseName),
    '8_blocked_and_error_delete_never_fake_success':
      raw.c8Blocked?.available === false &&
      raw.c8Blocked?.createdDatabase === true &&
      raw.c8Blocked?.wroteData === true &&
      raw.c8Blocked?.cleanupSucceeded === false &&
      raw.c8Blocked?.cleanupStatus === 'BLOCKED' &&
      raw.c8Error?.available === false &&
      raw.c8Error?.createdDatabase === true &&
      raw.c8Error?.wroteData === true &&
      raw.c8Error?.cleanupSucceeded === false &&
      raw.c8Error?.cleanupStatus === 'ERROR',
    '9_default_no_create_zero_side_effects':
      raw.c9Absent.available === true &&
      raw.c9Absent.databaseExists === false &&
      raw.c9Absent.createdDatabase === false &&
      raw.c9Absent.wroteData === false &&
      raw.c9Absent.writable === 'NOT_PROBED' &&
      raw.absentSnap.exists === false &&
      raw.c9Existing.available === true &&
      raw.c9Existing.databaseExists === true &&
      raw.c9Existing.createdDatabase === false &&
      raw.c9Existing.wroteData === false,
    '10_all_business_dbs_preserved_and_zero_residual_probes':
      JSON.stringify(raw.allFinalDbs) ===
        JSON.stringify([
          '__idle_fishing_idb_probe__existing_foreign',
          'idle_fishing_fe003_dev_v1',
          'idle_fishing_fs_v1',
          'idle_fishing_other_port_db',
          'idle_fishing_prod_v1',
        ]) &&
      raw.s0Final.data?.['save_slot_0.json'] === 'S0_FLAT_SENTINEL' &&
      raw.devFinal.data?.['dev.fe003.web.persistent/save_slot_0.json'] === 'FE003_DEV_SENTINEL' &&
      raw.prodFinal.data?.['prod.web.main/save_slot_0.json'] === 'PROD_SENTINEL' &&
      raw.ownFinal.data?.['other.domain/save_slot_0.json'] === 'OTHER_PORT_SENTINEL' &&
      raw.foreignFinal.data?.foreign_key === 'FOREIGN_PROBE_SENTINEL',
  };

  const passCount = Object.values(assertions).filter(Boolean).length;
  const failCount = Object.keys(assertions).length - passCount;
  const report = {
    schema: 'fe003-r2-01-chrome-v1',
    label,
    executedAtUtc: new Date().toISOString(),
    overallStatus: failCount === 0 ? 'PASS' : 'FAIL',
    passCount,
    failCount,
    assertions,
    raw,
  };

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(`[FE-003-R2-01 Chrome] (${label}) ${passCount}/${Object.keys(assertions).length} assertions passed -> ${outFile}`);
  for (const [k, ok] of Object.entries(assertions)) {
    console.log(`  ${ok ? 'PASS' : 'FAIL'} ${k}`);
  }
  if (failCount > 0) process.exitCode = 1;
} finally {
  if (cdp) cdp.close();
  try { chrome.kill(); } catch {}
  await new Promise((r) => esmServer.server.close(() => r()));
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 120 });
  } catch {}
}
