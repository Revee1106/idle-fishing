/**
 * OBS-01 (reviewer-owned, independent): real `deleteDatabase` blocked by a real second IndexedDB connection
 * on a temporary probe database, plus an injected-synthetic-event control for contrast.
 *
 * Measures, separately:
 *  - real IDB `blocked` events (isTrusted === true) with a genuinely open second connection
 *  - injected/synthetic events (isTrusted === false) dispatched by the probe harness itself
 * Records the report status while blocked and after the blocker is released, asserts late completion does not
 * mutate the already-settled result, and asserts every business database stays byte-identical.
 *
 * Usage: node obs01-real-blocked-delete.mjs --compiled=<dir> --out=<json>
 */
import path from 'node:path';
import { withChrome, writeReport } from './chrome-harness.mjs';

function arg(prefix, fallback = null) {
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}
const compiledRoot = path.resolve(arg('--compiled='));
const outPath = path.resolve(arg('--out='));

const result = await withChrome({
  staticRoot: compiledRoot,
  tabs: 1,
  fn: async ({ tabs: [cdp] }) => {
    return cdp.eval(`(async () => {
      const { WebIndexedDbFilePort } = await import('/apps/game-client/assets/scripts/platform/WebIndexedDbFilePort.js');
      const obs = {
        realBlockedEvents: 0,
        realSuccessEvents: 0,
        realErrorEvents: 0,
        blockedEventTrusted: [],
        successEventTrusted: [],
        injectedSyntheticEvents: 0,
        blockerOpenedBeforeDelete: 0,
        deleteRequestsSeen: 0,
        realDeleteRequestInstances: 0,
      };

      const seedDb = (name, storeName, entries) => new Promise((resolve, reject) => {
        const del = indexedDB.deleteDatabase(name);
        del.onsuccess = del.onerror = del.onblocked = () => {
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
      });

      const snapshotAll = async () => {
        const names = (await indexedDB.databases()).map((d) => d.name).filter(Boolean).sort();
        const out = {};
        for (const name of names) {
          out[name] = await new Promise((resolve) => {
            const req = indexedDB.open(name);
            req.onupgradeneeded = () => { try { req.transaction.abort(); } catch {} };
            req.onerror = () => resolve({ openError: true });
            req.onsuccess = () => {
              const db = req.result;
              const stores = Array.from(db.objectStoreNames).sort();
              const data = {};
              if (stores.length === 0) { db.close(); resolve({ stores, data }); return; }
              const tx = db.transaction(stores, 'readonly');
              const pending = [];
              for (const s of stores) {
                const st = tx.objectStore(s);
                const keysReq = st.getAllKeys();
                const valsReq = st.getAll();
                pending.push([s, keysReq, valsReq]);
              }
              tx.oncomplete = () => {
                for (const [s, k, v] of pending) {
                  const ks = k.result || [];
                  const vs = v.result || [];
                  data[s] = {};
                  for (let i = 0; i < ks.length; i += 1) data[s][String(ks[i])] = vs[i];
                }
                db.close();
                resolve({ stores, data });
              };
              tx.onerror = () => { db.close(); resolve({ stores, error: true }); };
            };
          });
        }
        return out;
      };

      const realOpen = indexedDB.open.bind(indexedDB);
      const realDelete = indexedDB.deleteDatabase.bind(indexedDB);

      // Pre-seed business databases that must never be touched.
      await seedDb('idle_fishing_fs_v1', 'files', [['save_slot_0.json', 'OBS01_S0_SENTINEL']]);
      await seedDb('idle_fishing_fe003_dev_v1', 'files', [['dev.fe003.web.persistent/save_slot_0.json', 'OBS01_DEV_SENTINEL']]);
      await seedDb('idle_fishing_prod_v1', 'files', [['prod.web.main/save_slot_0.json', 'OBS01_PROD_SENTINEL']]);
      const before = await snapshotAll();

      // ---- Case A: REAL blocked delete (genuinely open second connection) ----
      const probeNameA = '__idle_fishing_idb_probe__obs01_real_block';
      const releaseAfterMs = 700;
      let blockerConn = null;
      const blockerState = { opened: false, closed: false };
      indexedDB.deleteDatabase = function (name) {
        if (typeof name !== 'string' || !name.startsWith('__idle_fishing_idb_probe__') || name !== probeNameA) {
          return realDelete(name);
        }
        obs.deleteRequestsSeen += 1;
        const proxy = { onsuccess: null, onerror: null, onblocked: null, _error: null };
        Object.defineProperty(proxy, 'error', { get() { return proxy._error; } });
        const openReq = realOpen(name, 1);
        openReq.onerror = () => {
          // Blocker could not be opened: issue the delete anyway so the probe is never left hanging.
          const req = realDelete(name);
          wire(req);
        };
        openReq.onsuccess = () => {
          blockerConn = openReq.result;
          blockerState.opened = true;
          obs.blockerOpenedBeforeDelete += 1;
          const req = realDelete(name);
          wire(req);
          setTimeout(() => {
            try { blockerConn.close(); } catch {}
            blockerState.closed = true;
          }, releaseAfterMs);
        };
        function wire(req) {
          if (req instanceof IDBOpenDBRequest) obs.realDeleteRequestInstances += 1;
          req.addEventListener('blocked', (ev) => {
            obs.realBlockedEvents += 1;
            obs.blockedEventTrusted.push(ev.isTrusted === true);
            proxy.onblocked?.(ev);
          });
          req.addEventListener('success', (ev) => {
            obs.realSuccessEvents += 1;
            obs.successEventTrusted.push(ev.isTrusted === true);
            proxy.onsuccess?.(ev);
          });
          req.addEventListener('error', () => {
            obs.realErrorEvents += 1;
            proxy._error = req.error;
            proxy.onerror?.(new Event('error'));
          });
        }
        return proxy;
      };

      const port = new WebIndexedDbFilePort({ databaseName: 'idle_fishing_prod_v1', storageDomain: 'prod.web.main' });
      const reportA = await port.probeAvailability({
        mode: 'VERIFY_READ_WRITE',
        probeDatabaseName: probeNameA,
        cleanupTimeoutMs: 150,
      });
      const reportAFrozen = JSON.parse(JSON.stringify(reportA));
      const dbsAtResolve = (await indexedDB.databases()).map((d) => d.name);
      const blockedWhileBlocked = dbsAtResolve.includes(probeNameA);
      const blockerReleaseState = { ...blockerState };

      // Wait past the blocker release so the real delete completes after the probe already settled.
      await new Promise((r) => setTimeout(r, releaseAfterMs + 400));
      const dbsAfterLateCompletion = (await indexedDB.databases()).map((d) => d.name);
      const reportAUnchanged = JSON.stringify(reportAFrozen) === JSON.stringify(reportA);
      indexedDB.deleteDatabase = realDelete;

      // ---- Case B: injected synthetic blocked event with NO real connection (contrast control) ----
      const probeNameB = '__idle_fishing_idb_probe__obs01_injected_block';
      let syntheticRequestsUsed = 0;
      indexedDB.deleteDatabase = function (name) {
        if (typeof name !== 'string' || name !== probeNameB) return realDelete(name);
        syntheticRequestsUsed += 1;
        const fakeReq = {};
        setTimeout(() => {
          const ev = new Event('blocked');
          obs.injectedSyntheticEvents += 1;
          obs.blockedEventTrusted.push(ev.isTrusted === true);
          fakeReq.onblocked?.(ev);
        }, 20);
        return fakeReq;
      };
      const reportB = await port.probeAvailability({
        mode: 'VERIFY_READ_WRITE',
        probeDatabaseName: probeNameB,
        cleanupTimeoutMs: 150,
      });
      const dbsAfterInjected = (await indexedDB.databases()).map((d) => d.name);
      const injectedResidualPresent = dbsAfterInjected.includes(probeNameB);
      indexedDB.deleteDatabase = realDelete;
      // Clean up the residual DB created by the injected-block case (real delete, awaited).
      await new Promise((resolve) => {
        const rq = realDelete(probeNameB);
        rq.onsuccess = rq.onerror = rq.onblocked = () => resolve();
      });

      const after = await snapshotAll();
      const businessBefore = JSON.stringify({
        s0: before['idle_fishing_fs_v1'],
        dev: before['idle_fishing_fe003_dev_v1'],
        prod: before['idle_fishing_prod_v1'],
      });
      const businessAfter = JSON.stringify({
        s0: after['idle_fishing_fs_v1'],
        dev: after['idle_fishing_fe003_dev_v1'],
        prod: after['idle_fishing_prod_v1'],
      });

      return {
        obs,
        reportA: reportAFrozen,
        dbsAtResolve,
        blockedWhileBlocked,
        blockerReleaseState,
        dbsAfterLateCompletion,
        reportAUnchanged,
        reportB,
        dbsAfterInjected,
        injectedResidualPresent,
        syntheticRequestsUsed,
        businessBefore,
        businessAfter,
        finalDbs: (await indexedDB.databases()).map((d) => d.name).sort(),
      };
    })()`);
  },
});

const r = result;
const assertions = {
  'A_real_second_connection_was_open_before_delete': r.obs.blockerOpenedBeforeDelete === 1 && r.blockerReleaseState.opened === true,
  'A_delete_request_is_a_real_IDBOpenDBRequest': r.obs.realDeleteRequestInstances === 1,
  'A_real_blocked_event_observed_and_trusted': r.obs.realBlockedEvents >= 1 && r.obs.blockedEventTrusted[0] === true,
  'A_report_while_blocked_is_BLOCKED_not_success':
    r.reportA.cleanupStatus === 'BLOCKED' &&
    r.reportA.cleanupSucceeded === false &&
    r.reportA.available === false &&
    r.reportA.createdDatabase === true &&
    r.reportA.wroteData === true,
  'A_probe_db_still_present_at_resolve_time': r.blockedWhileBlocked === true,
  'A_late_real_completion_does_not_change_reported_result': r.reportAUnchanged === true,
  'A_late_real_completion_actually_deleted_after_release':
    r.dbsAfterLateCompletion.includes('__idle_fishing_idb_probe__obs01_real_block') === false,
  'B_injected_synthetic_block_is_distinguishable_from_real':
    r.syntheticRequestsUsed === 1 && r.obs.injectedSyntheticEvents === 1 && r.reportB.cleanupStatus === 'BLOCKED',
  'B_injected_block_leaves_real_residual_db_unlike_real_failure':
    r.injectedResidualPresent === true,
  'business_databases_untouched': r.businessBefore === r.businessAfter,
  'no_residual_probe_dbs_left_by_real_case':
    r.finalDbs.filter((n) => n.startsWith('__idle_fishing_idb_probe__')).length === 0,
};

writeReport(outPath, {
  schema: 'fe003-review-obs01-real-blocked-delete-v1',
  executedAtUtc: new Date().toISOString(),
  compiledRoot,
  assertions,
  raw: r,
});
